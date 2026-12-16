import type { Pcm } from "../core/pcm.js";
import { decodeToPcm } from "../web/decode.js";
import { pickRecordingType } from "./mimeType.js";
import { createStore, type Store } from "./store.js";

export type RecorderStatus = "idle" | "recording" | "paused" | "stopped";

export interface RecorderState {
  status: RecorderStatus;
  /** Seconds recorded so far, pauses excluded. Updated on each status change. */
  duration: number;
}

export interface Recording {
  blob: Blob;
  mimeType: string;
  /** Seconds recorded, pauses excluded. */
  duration: number;
  /** Decodes the recording to PCM (needs OfflineAudioContext). */
  toPcm(options?: { sampleRate?: number }): Promise<Pcm>;
}

export interface CreateRecorderOptions {
  /** Microphone to use, from `listInputDevices`. */
  deviceId?: string;
  /** Record this stream instead of opening the microphone. It is not stopped on release. */
  stream?: MediaStream;
  /** Formats to try in order. See DEFAULT_RECORDING_TYPES. */
  prefer?: readonly string[];
  /** Extra audio constraints, for example { echoCancellation: false }. */
  constraints?: MediaTrackConstraints;
  /** Ask MediaRecorder for data every N ms (useful for long recordings). */
  timeslice?: number;
  audioBitsPerSecond?: number;
}

export interface Recorder extends Store<RecorderState> {
  readonly stream: MediaStream;
  /** The format the browser is recording in. */
  readonly mimeType: string;
  /** Seconds recorded right now, pauses excluded. */
  readonly elapsed: number;
  start(): void;
  pause(): void;
  resume(): void;
  /** Stops and resolves with the recording. */
  stop(): Promise<Recording>;
  /** Stops and throws the recording away. */
  cancel(): void;
  /** Releases the microphone. Call when done with this recorder. */
  release(): void;
}

/**
 * Opens the microphone (or takes a stream) and returns a recorder.
 * Call it from a click or tap: browsers ask for permission here.
 */
export async function createRecorder(options: CreateRecorderOptions = {}): Promise<Recorder> {
  if (typeof MediaRecorder === "undefined") {
    throw new TypeError("MediaRecorder is not available in this browser");
  }
  const ownsStream = !options.stream;
  const stream =
    options.stream ??
    (await navigator.mediaDevices.getUserMedia({
      audio: {
        ...options.constraints,
        ...(options.deviceId ? { deviceId: { exact: options.deviceId } } : {}),
      },
    }));
  const requested = pickRecordingType(options.prefer);
  const recorder = new MediaRecorder(stream, {
    ...(requested ? { mimeType: requested } : {}),
    ...(options.audioBitsPerSecond ? { audioBitsPerSecond: options.audioBitsPerSecond } : {}),
  });
  const store = createStore<RecorderState>({ status: "idle", duration: 0 });
  let chunks: Blob[] = [];
  let elapsed = 0;
  let resumedAt = 0;
  let running = false;
  let pendingStop: ((recording: Recording) => void) | undefined;
  let pendingError: ((error: unknown) => void) | undefined;
  let discard = false;

  const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
  const duration = () => (elapsed + (running ? now() - resumedAt : 0)) / 1000;
  const halt = () => {
    if (running) elapsed += now() - resumedAt;
    running = false;
  };

  recorder.addEventListener("dataavailable", (event) => {
    if (event.data && event.data.size > 0) chunks.push(event.data);
  });
  recorder.addEventListener("stop", () => {
    const total = duration();
    store.set({ status: "stopped", duration: total });
    if (discard) {
      chunks = [];
      discard = false;
      return;
    }
    const mimeType = recorder.mimeType || requested || chunks[0]?.type || "audio/webm";
    const blob = new Blob(chunks, { type: mimeType });
    chunks = [];
    pendingStop?.({
      blob,
      mimeType,
      duration: total,
      toPcm: (o) => decodeToPcm(blob, o),
    });
    pendingStop = pendingError = undefined;
  });
  recorder.addEventListener("error", (event) => {
    pendingError?.((event as Event & { error?: unknown }).error ?? new Error("recording failed"));
    pendingStop = pendingError = undefined;
  });

  const assertStatus = (allowed: RecorderStatus[], action: string) => {
    const { status } = store.getSnapshot();
    if (!allowed.includes(status)) throw new Error(`cannot ${action} while ${status}`);
  };

  return {
    stream,
    get mimeType() {
      return recorder.mimeType || requested || "";
    },
    get elapsed() {
      return duration();
    },
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    start() {
      assertStatus(["idle", "stopped"], "start");
      chunks = [];
      elapsed = 0;
      resumedAt = now();
      running = true;
      recorder.start(options.timeslice);
      store.set({ status: "recording", duration: 0 });
    },
    pause() {
      assertStatus(["recording"], "pause");
      halt();
      recorder.pause();
      store.set({ status: "paused", duration: elapsed / 1000 });
    },
    resume() {
      assertStatus(["paused"], "resume");
      resumedAt = now();
      running = true;
      recorder.resume();
      store.set({ status: "recording", duration: elapsed / 1000 });
    },
    stop() {
      assertStatus(["recording", "paused"], "stop");
      const result = new Promise<Recording>((resolve, reject) => {
        pendingStop = resolve;
        pendingError = reject;
      });
      halt();
      recorder.stop();
      return result;
    },
    cancel() {
      const { status } = store.getSnapshot();
      if (status !== "recording" && status !== "paused") return;
      discard = true;
      halt();
      recorder.stop();
    },
    release() {
      if (recorder.state !== "inactive") {
        discard = true;
        halt();
        recorder.stop();
      }
      if (ownsStream) stream.getTracks().forEach((track) => track.stop());
    },
  };
}
