import type { Pcm } from "../core/pcm.js";
import { createChunkCollector } from "./pcmChunks.js";
import type { RecorderState, RecorderStatus } from "./recorder.js";
import { createStore, type Store } from "./store.js";

/**
 * AudioWorklet processor source. It copies its input in blocks of about
 * 4096 frames and posts them to the main thread.
 */
export const PCM_RECORDER_WORKLET = `
class AudioKitPcmRecorder extends AudioWorkletProcessor {
  constructor() {
    super();
    this.active = false;
    this.size = 4096;
    this.blocks = [];
    this.filled = 0;
    this.port.onmessage = (e) => {
      const t = e.data && e.data.type;
      if (t === "start" || t === "resume") this.active = true;
      else if (t === "pause") this.active = false;
      else if (t === "flush") { this.active = false; this.post(); this.port.postMessage({ type: "flushed" }); }
    };
  }
  post() {
    if (this.filled === 0) return;
    const channels = this.blocks[0].length;
    const out = [];
    for (let c = 0; c < channels; c++) {
      const joined = new Float32Array(this.filled);
      let o = 0;
      for (const b of this.blocks) { joined.set(b[c], o); o += b[c].length; }
      out.push(joined);
    }
    this.blocks = [];
    this.filled = 0;
    this.port.postMessage({ type: "data", channels: out }, out.map((a) => a.buffer));
  }
  process(inputs) {
    const input = inputs[0];
    if (this.active && input && input.length > 0 && input[0].length > 0) {
      this.blocks.push(input.map((ch) => ch.slice()));
      this.filled += input[0].length;
      if (this.filled >= this.size) this.post();
    }
    return true;
  }
}
registerProcessor("audio-kit-pcm-recorder", AudioKitPcmRecorder);
`;

export interface PcmRecorderOptions {
  deviceId?: string;
  /** Record this stream instead of opening the microphone. It is not stopped on release. */
  stream?: MediaStream;
  constraints?: MediaTrackConstraints;
  /** Context to record in. One is created (and closed on release) when omitted. */
  context?: AudioContext;
  /** 1 (default) or 2. */
  channels?: 1 | 2;
  /**
   * URL of the worklet file, for sites whose Content-Security-Policy blocks
   * blob: URLs. Serve PCM_RECORDER_WORKLET as that file.
   */
  workletUrl?: string;
}

export interface PcmRecorder extends Store<RecorderState> {
  readonly stream: MediaStream;
  /** The context's rate; the recording comes back at this rate. */
  readonly sampleRate: number;
  readonly elapsed: number;
  start(): void;
  pause(): void;
  resume(): void;
  /** Stops and resolves with the raw samples. */
  stop(): Promise<Pcm>;
  cancel(): void;
  release(): void;
}

/**
 * Records raw PCM with an AudioWorklet instead of MediaRecorder. Use it when
 * you need exact samples (WAV export, speech-to-text) or the same result on
 * every browser. Call it from a click or tap.
 */
export async function createPcmRecorder(options: PcmRecorderOptions = {}): Promise<PcmRecorder> {
  const numberOfChannels = options.channels ?? 1;
  const ownsStream = !options.stream;
  const stream =
    options.stream ??
    (await navigator.mediaDevices.getUserMedia({
      audio: {
        ...options.constraints,
        channelCount: numberOfChannels,
        ...(options.deviceId ? { deviceId: { exact: options.deviceId } } : {}),
      },
    }));
  const ownsContext = !options.context;
  const context = options.context ?? new AudioContext();
  try {
    await loadWorklet(context, options.workletUrl);
  } catch (error) {
    if (ownsStream) stream.getTracks().forEach((t) => t.stop());
    if (ownsContext) context.close().catch(() => {});
    throw error;
  }
  const source = context.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(context, "audio-kit-pcm-recorder", {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    channelCount: numberOfChannels,
    channelCountMode: "explicit",
  });
  // The node only runs while connected to the output; a muted gain keeps it silent.
  const mute = context.createGain();
  mute.gain.value = 0;
  source.connect(node).connect(mute).connect(context.destination);

  const collector = createChunkCollector(numberOfChannels);
  const store = createStore<RecorderState>({ status: "idle", duration: 0 });
  let onFlushed: (() => void) | undefined;
  node.port.onmessage = (event: MessageEvent) => {
    const data = event.data as { type: string; channels?: Float32Array[] };
    if (data.type === "data" && data.channels) collector.push(data.channels);
    if (data.type === "flushed") onFlushed?.();
  };

  const elapsed = () => collector.length / context.sampleRate;
  const assertStatus = (allowed: RecorderStatus[], action: string) => {
    const { status } = store.getSnapshot();
    if (!allowed.includes(status)) throw new Error(`cannot ${action} while ${status}`);
  };
  const flush = () =>
    new Promise<void>((resolve) => {
      onFlushed = () => {
        onFlushed = undefined;
        resolve();
      };
      node.port.postMessage({ type: "flush" });
    });

  return {
    stream,
    sampleRate: context.sampleRate,
    get elapsed() {
      return elapsed();
    },
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    start() {
      assertStatus(["idle", "stopped"], "start");
      collector.clear();
      if (context.state === "suspended") context.resume().catch(() => {});
      node.port.postMessage({ type: "start" });
      store.set({ status: "recording", duration: 0 });
    },
    pause() {
      assertStatus(["recording"], "pause");
      node.port.postMessage({ type: "pause" });
      store.set({ status: "paused", duration: elapsed() });
    },
    resume() {
      assertStatus(["paused"], "resume");
      node.port.postMessage({ type: "resume" });
      store.set({ status: "recording", duration: elapsed() });
    },
    async stop() {
      assertStatus(["recording", "paused"], "stop");
      await flush();
      const pcm = collector.toPcm(context.sampleRate);
      collector.clear();
      store.set({ status: "stopped", duration: pcm.channels[0].length / pcm.sampleRate });
      return pcm;
    },
    cancel() {
      node.port.postMessage({ type: "pause" });
      collector.clear();
      store.set({ status: "idle", duration: 0 });
    },
    release() {
      node.port.postMessage({ type: "pause" });
      source.disconnect();
      node.disconnect();
      mute.disconnect();
      if (ownsStream) stream.getTracks().forEach((t) => t.stop());
      if (ownsContext) context.close().catch(() => {});
    },
  };
}

const loaded = new WeakSet<BaseAudioContext>();

async function loadWorklet(context: AudioContext, url?: string): Promise<void> {
  if (loaded.has(context)) return;
  if (!context.audioWorklet) {
    throw new TypeError("AudioWorklet is not available (it needs HTTPS or localhost)");
  }
  if (url) {
    await context.audioWorklet.addModule(url);
  } else {
    const blobUrl = URL.createObjectURL(new Blob([PCM_RECORDER_WORKLET], { type: "text/javascript" }));
    try {
      await context.audioWorklet.addModule(blobUrl);
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
  }
  loaded.add(context);
}
