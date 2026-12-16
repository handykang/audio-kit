import { ratioToDb } from "./gain.js";
import { assertPcm, mapChannels, pcmLength, secondsToSamples, type Pcm } from "./pcm.js";

export interface PeaksOptions {
  /** Number of buckets (for example the waveform width in pixels). */
  buckets: number;
  /** Which channel to read. Default "mix" takes the min and max across all channels. */
  channel?: number | "mix";
}

export interface Peaks {
  min: Float32Array;
  max: Float32Array;
}

/** Min and max per bucket, for drawing a waveform. */
export function getPeaks(pcm: Pcm, { buckets, channel = "mix" }: PeaksOptions): Peaks {
  assertPcm(pcm);
  if (!Number.isInteger(buckets) || buckets < 1) {
    throw new RangeError("buckets must be a positive integer");
  }
  const sources = pickChannels(pcm, channel);
  const length = pcmLength(pcm);
  const min = new Float32Array(buckets);
  const max = new Float32Array(buckets);
  for (let b = 0; b < buckets; b++) {
    const from = Math.floor((b * length) / buckets);
    const to = Math.max(from + 1, Math.floor(((b + 1) * length) / buckets));
    let lo = Infinity;
    let hi = -Infinity;
    for (const source of sources) {
      for (let i = from; i < to && i < length; i++) {
        const v = source[i];
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
    min[b] = lo === Infinity ? 0 : lo;
    max[b] = hi === -Infinity ? 0 : hi;
  }
  return { min, max };
}

export interface Level {
  /** Largest absolute sample, 0..1 (or more if the audio clips). */
  peak: number;
  /** Root mean square over all channels. */
  rms: number;
  peakDb: number;
  rmsDb: number;
}

/** Peak and RMS of the whole clip. */
export function measureLevel(pcm: Pcm): Level {
  assertPcm(pcm);
  let peak = 0;
  let sum = 0;
  let count = 0;
  for (const channel of pcm.channels) {
    for (let i = 0; i < channel.length; i++) {
      const v = channel[i];
      const a = Math.abs(v);
      if (a > peak) peak = a;
      sum += v * v;
    }
    count += channel.length;
  }
  const rms = count === 0 ? 0 : Math.sqrt(sum / count);
  return { peak, rms, peakDb: ratioToDb(peak), rmsDb: ratioToDb(rms) };
}

export interface SilenceOptions {
  /** Level below which audio counts as silence, in dBFS. Default -50. */
  thresholdDb?: number;
  /** Shortest silence to report, in seconds. Default 0.3. */
  minDuration?: number;
  /** Analysis window, in seconds. Default 0.01 (10 ms). */
  window?: number;
}

export interface TimeRange {
  start: number;
  end: number;
}

/** Finds silent stretches. Times are in seconds. */
export function detectSilence(pcm: Pcm, options: SilenceOptions = {}): TimeRange[] {
  assertPcm(pcm);
  const { thresholdDb = -50, minDuration = 0.3, window = 0.01 } = options;
  const loud = loudWindows(pcm, thresholdDb, window);
  const size = loud.size;
  const length = pcmLength(pcm);
  const ranges: TimeRange[] = [];
  let runStart = -1;
  for (let w = 0; w <= loud.flags.length; w++) {
    const silent = w < loud.flags.length && !loud.flags[w];
    if (silent && runStart < 0) runStart = w;
    if (!silent && runStart >= 0) {
      const start = (runStart * size) / pcm.sampleRate;
      const end = Math.min(w * size, length) / pcm.sampleRate;
      if (end - start >= minDuration) ranges.push({ start, end });
      runStart = -1;
    }
  }
  return ranges;
}

export interface TrimOptions {
  /** Default -50 dBFS. */
  thresholdDb?: number;
  /** Silence to keep before and after the sound, in seconds. Default 0. */
  padding?: number;
  /** Analysis window, in seconds. Default 0.01. */
  window?: number;
}

/** Cuts silence from the start and end. All-silent input gives empty PCM. */
export function trimSilence(pcm: Pcm, options: TrimOptions = {}): Pcm {
  assertPcm(pcm);
  const { thresholdDb = -50, padding = 0, window = 0.01 } = options;
  const loud = loudWindows(pcm, thresholdDb, window);
  const first = loud.flags.indexOf(true);
  const length = pcmLength(pcm);
  if (first < 0) return mapChannels(pcm, () => new Float32Array(0));
  const last = loud.flags.lastIndexOf(true);
  const pad = secondsToSamples(padding, pcm.sampleRate);
  const from = Math.max(0, first * loud.size - pad);
  const to = Math.min(length, (last + 1) * loud.size + pad);
  return mapChannels(pcm, (channel) => channel.slice(from, to));
}

function loudWindows(pcm: Pcm, thresholdDb: number, window: number) {
  if (!Number.isFinite(window) || window <= 0) {
    throw new RangeError("window must be a positive number");
  }
  const size = Math.max(1, secondsToSamples(window, pcm.sampleRate));
  const length = pcmLength(pcm);
  const count = Math.ceil(length / size);
  const threshold = Math.pow(10, thresholdDb / 20);
  const flags: boolean[] = new Array(count).fill(false);
  for (let w = 0; w < count; w++) {
    const from = w * size;
    const to = Math.min(from + size, length);
    let sum = 0;
    for (const channel of pcm.channels) {
      for (let i = from; i < to; i++) sum += channel[i] * channel[i];
    }
    const rms = Math.sqrt(sum / ((to - from) * pcm.channels.length));
    flags[w] = rms >= threshold;
  }
  return { size, flags };
}

function pickChannels(pcm: Pcm, channel: number | "mix"): Float32Array[] {
  if (channel === "mix") return pcm.channels;
  const source = pcm.channels[channel];
  if (!source) throw new RangeError(`channel ${channel} does not exist`);
  return [source];
}
