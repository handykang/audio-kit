import { createLevelMeter, type LevelMeter, type LiveLevel } from "./levelMeter.js";
import { createRecorder, type CreateRecorderOptions, type Recorder, type RecorderStatus, type Recording } from "./recorder.js";
import { createStore, type Store } from "./store.js";

export interface RecordingSessionState {
  status: RecorderStatus | "starting";
  /** Seconds recorded, refreshed on each status change and level reading. */
  duration: number;
  /** Live input level while recording, null otherwise. */
  level: LiveLevel | null;
  /** The last finished recording. */
  result: Recording | null;
  error: unknown;
}

export interface RecordingSessionOptions extends CreateRecorderOptions {
  /** Track the live input level. Default true. */
  meter?: boolean;
}

export interface RecordingSession extends Store<RecordingSessionState> {
  /** Opens the microphone if needed and starts. Call from a click or tap. */
  start(): Promise<void>;
  pause(): void;
  resume(): void;
  stop(): Promise<Recording | null>;
  cancel(): void;
  /**
   * Throws away a recording in progress, releases the microphone and stops
   * the meter. The session can be started again afterwards.
   */
  dispose(): void;
}

const INITIAL: RecordingSessionState = {
  status: "idle",
  duration: 0,
  level: null,
  result: null,
  error: null,
};

/**
 * Everything a record button needs in one observable object: it opens the
 * microphone on start, meters the level, and releases the microphone on stop.
 * `useRecorder` in `/react` is a thin wrapper around it.
 */
export function createRecordingSession(
  options: RecordingSessionOptions | (() => RecordingSessionOptions) = {},
  open: (o: CreateRecorderOptions) => Promise<Recorder> = createRecorder,
  meter: (stream: MediaStream) => LevelMeter = createLevelMeter
): RecordingSession {
  const store = createStore<RecordingSessionState>(INITIAL);
  let recorder: Recorder | undefined;
  let levelMeter: LevelMeter | undefined;
  let unsubscribers: (() => void)[] = [];
  // Bumped by cancel and dispose, so a microphone that opens late is released.
  let generation = 0;
  const currentOptions = () => (typeof options === "function" ? options() : options);

  const teardown = () => {
    unsubscribers.forEach((fn) => fn());
    unsubscribers = [];
    levelMeter?.stop();
    levelMeter = undefined;
    recorder?.release();
    recorder = undefined;
  };

  const fail = (error: unknown) => {
    teardown();
    store.set((s) => ({ ...s, status: "idle", level: null, error }));
  };

  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    async start() {
      const { status } = store.getSnapshot();
      if (status === "starting" || status === "recording" || status === "paused") return;
      const started = ++generation;
      const opts = currentOptions();
      store.set((s) => ({ ...s, status: "starting", error: null, duration: 0 }));
      try {
        const opened = await open(opts);
        if (started !== generation || store.getSnapshot().status !== "starting") {
          opened.release();
          return;
        }
        recorder = opened;
        unsubscribers.push(
          opened.subscribe(() => {
            const r = opened.getSnapshot();
            if (r.status === "stopped") return; // stop() reports the end itself
            store.set((s) => ({ ...s, status: r.status, duration: r.duration }));
          })
        );
        if (opts.meter !== false) {
          levelMeter = meter(opened.stream);
          const lm = levelMeter;
          unsubscribers.push(
            lm.subscribe(() =>
              store.set((s) => ({ ...s, level: lm.getSnapshot(), duration: opened.elapsed }))
            )
          );
        }
        opened.start();
      } catch (error) {
        if (started === generation) fail(error);
      }
    },
    pause() {
      recorder?.pause();
    },
    resume() {
      recorder?.resume();
    },
    async stop() {
      const active = recorder;
      if (!active) return null;
      try {
        const result = await active.stop();
        teardown();
        store.set((s) => ({ ...s, status: "stopped", duration: result.duration, level: null, result }));
        return result;
      } catch (error) {
        fail(error);
        return null;
      }
    },
    cancel() {
      generation++;
      const wasStarting = store.getSnapshot().status === "starting";
      recorder?.cancel();
      teardown();
      if (wasStarting || store.getSnapshot().status !== "idle") {
        store.set((s) => ({ ...s, status: "idle", level: null }));
      }
    },
    dispose() {
      generation++;
      recorder?.cancel();
      teardown();
      const { status } = store.getSnapshot();
      if (status === "starting" || status === "recording" || status === "paused") {
        store.set((s) => ({ ...s, status: "idle", level: null }));
      }
    },
  };
}
