import { assertPcm, mapChannels, pcmLength, secondsToSamples, type Pcm } from "./pcm.js";

/** Returns the part between `start` and `end` seconds (end defaults to the end). */
export function slice(pcm: Pcm, start: number, end?: number): Pcm {
  assertPcm(pcm);
  const length = pcmLength(pcm);
  const from = clampSample(secondsToSamples(start, pcm.sampleRate), length);
  const to =
    end === undefined
      ? length
      : clampSample(secondsToSamples(end, pcm.sampleRate), length);
  if (to < from) throw new RangeError("end must not be before start");
  return mapChannels(pcm, (channel) => channel.slice(from, to));
}

/**
 * Splits into pieces of `duration` seconds. The last piece may be shorter.
 * Piece boundaries are rounded to whole samples, so no sample is lost.
 */
export function splitByDuration(pcm: Pcm, duration: number): Pcm[] {
  assertPcm(pcm);
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new RangeError("duration must be a positive number");
  }
  const length = pcmLength(pcm);
  const step = secondsToSamples(duration, pcm.sampleRate);
  if (step < 1) throw new RangeError("duration is shorter than one sample");
  if (length === 0) return [];
  const pieces: Pcm[] = [];
  for (let from = 0; from < length; from += step) {
    const to = Math.min(from + step, length);
    pieces.push(mapChannels(pcm, (channel) => channel.slice(from, to)));
  }
  return pieces;
}

/**
 * Splits at the given times (seconds). Times are sorted and de-duplicated;
 * times at 0 or at the end are ignored. Every sample ends up in exactly one piece.
 */
export function splitAt(pcm: Pcm, times: readonly number[]): Pcm[] {
  assertPcm(pcm);
  if (!Array.isArray(times)) throw new TypeError("times must be an array");
  const length = pcmLength(pcm);
  const duration = length / pcm.sampleRate;
  const points = new Set<number>();
  for (const time of times) {
    if (!Number.isFinite(time) || time < 0) {
      throw new RangeError("times must be non-negative numbers");
    }
    if (time > duration) {
      throw new RangeError(`time ${time} is after the end (${duration}s)`);
    }
    const sample = secondsToSamples(time, pcm.sampleRate);
    if (sample > 0 && sample < length) points.add(sample);
  }
  const bounds = [0, ...[...points].sort((a, b) => a - b), length];
  const pieces: Pcm[] = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    const from = bounds[i];
    const to = bounds[i + 1];
    pieces.push(mapChannels(pcm, (channel) => channel.slice(from, to)));
  }
  return pieces;
}

/** Joins pieces end to end. All pieces need the same sample rate and channel count. */
export function concat(pieces: readonly Pcm[]): Pcm {
  if (!Array.isArray(pieces) || pieces.length === 0) {
    throw new TypeError("pieces must be a non-empty array");
  }
  pieces.forEach((piece, i) => assertPcm(piece, `pieces[${i}]`));
  const { sampleRate } = pieces[0];
  const numberOfChannels = pieces[0].channels.length;
  let total = 0;
  for (const piece of pieces) {
    if (piece.sampleRate !== sampleRate) {
      throw new RangeError("all pieces need the same sampleRate");
    }
    if (piece.channels.length !== numberOfChannels) {
      throw new RangeError("all pieces need the same number of channels");
    }
    total += pcmLength(piece);
  }
  const channels: Float32Array[] = [];
  for (let c = 0; c < numberOfChannels; c++) {
    const out = new Float32Array(total);
    let offset = 0;
    for (const piece of pieces) {
      out.set(piece.channels[c], offset);
      offset += piece.channels[c].length;
    }
    channels.push(out);
  }
  return { sampleRate, channels };
}

export interface MixTrack {
  pcm: Pcm;
  /** Where the track starts, in seconds. Default 0. */
  offset?: number;
  /** Linear gain for this track. Default 1. */
  gain?: number;
}

/**
 * Mixes tracks by summing them. The result is as long as the longest track
 * (offset included). Mono tracks are spread to every channel. The sum can
 * go past ±1; run `normalize` or `gain(..., { clip: "limit" })` afterwards.
 */
export function mix(tracks: readonly (Pcm | MixTrack)[]): Pcm {
  if (!Array.isArray(tracks) || tracks.length === 0) {
    throw new TypeError("tracks must be a non-empty array");
  }
  const items: Required<MixTrack>[] = tracks.map((t) =>
    "pcm" in t
      ? { pcm: t.pcm, offset: t.offset ?? 0, gain: t.gain ?? 1 }
      : { pcm: t, offset: 0, gain: 1 }
  );
  items.forEach((t, i) => assertPcm(t.pcm, `tracks[${i}]`));
  const { sampleRate } = items[0].pcm;
  const numberOfChannels = Math.max(...items.map((t) => t.pcm.channels.length));
  let total = 0;
  for (const item of items) {
    if (item.pcm.sampleRate !== sampleRate) {
      throw new RangeError("all tracks need the same sampleRate");
    }
    const channels = item.pcm.channels.length;
    if (channels !== 1 && channels !== numberOfChannels) {
      throw new RangeError(
        "tracks must be mono or have the same number of channels"
      );
    }
    if (!Number.isFinite(item.offset) || item.offset < 0) {
      throw new RangeError("offset must be a non-negative number");
    }
    total = Math.max(
      total,
      secondsToSamples(item.offset, sampleRate) + pcmLength(item.pcm)
    );
  }
  const channels: Float32Array[] = [];
  for (let c = 0; c < numberOfChannels; c++) {
    channels.push(new Float32Array(total));
  }
  for (const item of items) {
    const start = secondsToSamples(item.offset, sampleRate);
    for (let c = 0; c < numberOfChannels; c++) {
      const source = item.pcm.channels[item.pcm.channels.length === 1 ? 0 : c];
      const out = channels[c];
      for (let i = 0; i < source.length; i++) {
        out[start + i] += source[i] * item.gain;
      }
    }
  }
  return { sampleRate, channels };
}

/** Averages all channels into one. */
export function toMono(pcm: Pcm): Pcm {
  assertPcm(pcm);
  if (pcm.channels.length === 1) {
    return { sampleRate: pcm.sampleRate, channels: [pcm.channels[0].slice()] };
  }
  const length = pcmLength(pcm);
  const out = new Float32Array(length);
  const n = pcm.channels.length;
  for (const channel of pcm.channels) {
    for (let i = 0; i < length; i++) out[i] += channel[i] / n;
  }
  return { sampleRate: pcm.sampleRate, channels: [out] };
}

/** Plays backwards. */
export function reverse(pcm: Pcm): Pcm {
  return mapChannels(pcm, (channel) => channel.slice().reverse());
}

function clampSample(sample: number, length: number): number {
  if (!Number.isFinite(sample)) throw new RangeError("time must be a number");
  return Math.min(Math.max(sample, 0), length);
}
