import { assertPcm, mapChannels, type Pcm } from "./pcm.js";

/** Converts decibels to a linear ratio. */
export function dbToRatio(db: number): number {
  return Math.pow(10, db / 20);
}

/** Converts a linear ratio to decibels (-Infinity for 0). */
export function ratioToDb(ratio: number): number {
  return ratio <= 0 ? -Infinity : 20 * Math.log10(ratio);
}

/**
 * What to do with samples that end up past ±1.
 * - "none": leave them (default; WAV 32-bit float keeps them).
 * - "clip": cut them to ±1.
 * - "limit": soft-limit with tanh so loud parts bend instead of cut.
 */
export type ClipMode = "none" | "clip" | "limit";

export type GainOptions =
  | { ratio: number; db?: never; clip?: ClipMode }
  | { db: number; ratio?: never; clip?: ClipMode };

/** Changes loudness by a ratio (`{ ratio: 0.5 }`) or in decibels (`{ db: -6 }`). */
export function gain(pcm: Pcm, options: GainOptions): Pcm {
  assertPcm(pcm);
  const ratio = resolveRatio(options);
  const clip = options.clip ?? "none";
  return mapChannels(pcm, (channel) => {
    const out = new Float32Array(channel.length);
    for (let i = 0; i < channel.length; i++) {
      out[i] = shape(channel[i] * ratio, clip);
    }
    return out;
  });
}

export interface NormalizeOptions {
  /** Target peak in dBFS. Default -1. */
  peakDb?: number;
}

/** Scales so the loudest sample reaches `peakDb`. Silence is returned unchanged. */
export function normalize(pcm: Pcm, options: NormalizeOptions = {}): Pcm {
  assertPcm(pcm);
  const target = dbToRatio(options.peakDb ?? -1);
  let peak = 0;
  for (const channel of pcm.channels) {
    for (let i = 0; i < channel.length; i++) {
      const v = Math.abs(channel[i]);
      if (v > peak) peak = v;
    }
  }
  if (peak === 0) return mapChannels(pcm, (channel) => channel.slice());
  return gain(pcm, { ratio: target / peak });
}

function resolveRatio(options: GainOptions): number {
  if (!options || typeof options !== "object") {
    throw new TypeError("options must be { ratio } or { db }");
  }
  if (typeof options.ratio === "number") {
    if (!Number.isFinite(options.ratio) || options.ratio < 0) {
      throw new RangeError("ratio must be a non-negative number");
    }
    return options.ratio;
  }
  if (typeof options.db === "number") {
    if (Number.isNaN(options.db) || options.db === Infinity) {
      throw new RangeError("db must be a number below Infinity");
    }
    return dbToRatio(options.db);
  }
  throw new TypeError("options must be { ratio } or { db }");
}

function shape(value: number, clip: ClipMode): number {
  if (clip === "clip") return value > 1 ? 1 : value < -1 ? -1 : value;
  if (clip === "limit") return Math.abs(value) <= 0.5 ? value : softLimit(value);
  return value;
}

// Linear below 0.5, then bends smoothly toward ±1 and never reaches it.
function softLimit(value: number): number {
  const sign = value < 0 ? -1 : 1;
  const excess = Math.abs(value) - 0.5;
  return sign * (0.5 + 0.5 * Math.tanh(excess / 0.5));
}
