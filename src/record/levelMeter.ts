import { createStore, type Store } from "./store.js";

export interface LiveLevel {
  /** Root mean square of the last frame, 0..1. */
  rms: number;
  /** Largest absolute sample of the last frame, 0..1. */
  peak: number;
  /** rms in dBFS, -Infinity for silence. */
  db: number;
}

export interface LevelMeter extends Store<LiveLevel> {
  stop(): void;
}

export interface LevelMeterOptions {
  /** Context to analyse in. A new one is created (and closed on stop) when omitted. */
  context?: AudioContext;
  /** Samples per reading. Default 2048. */
  fftSize?: number;
}

const SILENT: LiveLevel = { rms: 0, peak: 0, db: -Infinity };

/** Reads the live input level of a stream about 60 times a second. */
export function createLevelMeter(stream: MediaStream, options: LevelMeterOptions = {}): LevelMeter {
  const ownsContext = !options.context;
  const context = options.context ?? new AudioContext();
  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = options.fftSize ?? 2048;
  source.connect(analyser);
  const data = new Float32Array(analyser.fftSize);
  const store = createStore<LiveLevel>(SILENT);
  let running = true;
  let handle: number | ReturnType<typeof setTimeout> | undefined;

  const schedule = (fn: () => void) =>
    typeof requestAnimationFrame === "function" ? requestAnimationFrame(fn) : setTimeout(fn, 16);
  const cancel = () => {
    if (handle === undefined) return;
    if (typeof cancelAnimationFrame === "function" && typeof handle === "number") cancelAnimationFrame(handle);
    else clearTimeout(handle as ReturnType<typeof setTimeout>);
  };

  const tick = () => {
    if (!running) return;
    analyser.getFloatTimeDomainData(data);
    store.set(readLevel(data));
    handle = schedule(tick);
  };
  // A context created outside a user gesture may start suspended.
  if (context.state === "suspended") context.resume().catch(() => {});
  tick();

  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    stop() {
      if (!running) return;
      running = false;
      cancel();
      source.disconnect();
      analyser.disconnect();
      if (ownsContext) context.close().catch(() => {});
      store.set(SILENT);
    },
  };
}

/** Level of one block of samples. */
export function readLevel(samples: Float32Array): LiveLevel {
  let sum = 0;
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i];
    sum += v * v;
    const a = Math.abs(v);
    if (a > peak) peak = a;
  }
  const rms = samples.length ? Math.sqrt(sum / samples.length) : 0;
  return { rms, peak, db: rms > 0 ? 20 * Math.log10(rms) : -Infinity };
}
