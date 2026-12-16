/**
 * Plain PCM audio: one Float32Array per channel, all the same length.
 * It needs no AudioContext, so it works in workers, Node and tests.
 */
export interface Pcm {
  readonly sampleRate: number;
  readonly channels: Float32Array[];
}

export interface CreatePcmOptions {
  sampleRate: number;
  length: number;
  numberOfChannels?: number;
}

/** Creates silent PCM of the given length (in samples). */
export function createPcm({
  sampleRate,
  length,
  numberOfChannels = 1,
}: CreatePcmOptions): Pcm {
  assertSampleRate(sampleRate);
  if (!Number.isInteger(length) || length < 0) {
    throw new RangeError("length must be a non-negative integer");
  }
  if (!Number.isInteger(numberOfChannels) || numberOfChannels < 1) {
    throw new RangeError("numberOfChannels must be a positive integer");
  }
  const channels: Float32Array[] = [];
  for (let c = 0; c < numberOfChannels; c++) {
    channels.push(new Float32Array(length));
  }
  return { sampleRate, channels };
}

/** Number of samples per channel. */
export function pcmLength(pcm: Pcm): number {
  return pcm.channels[0]?.length ?? 0;
}

/** Duration in seconds. */
export function pcmDuration(pcm: Pcm): number {
  return pcmLength(pcm) / pcm.sampleRate;
}

/** Converts seconds to a whole number of samples (rounded). */
export function secondsToSamples(seconds: number, sampleRate: number): number {
  return Math.round(seconds * sampleRate);
}

/** Deep copy. */
export function clonePcm(pcm: Pcm): Pcm {
  assertPcm(pcm);
  return {
    sampleRate: pcm.sampleRate,
    channels: pcm.channels.map((channel) => channel.slice()),
  };
}

/** Throws a TypeError or RangeError when the value is not valid PCM. */
export function assertPcm(pcm: unknown, name = "pcm"): asserts pcm is Pcm {
  if (!pcm || typeof pcm !== "object") {
    throw new TypeError(`${name} is required`);
  }
  const { sampleRate, channels } = pcm as Partial<Pcm>;
  assertSampleRate(sampleRate, `${name}.sampleRate`);
  if (!Array.isArray(channels) || channels.length === 0) {
    throw new TypeError(`${name}.channels must be a non-empty array`);
  }
  const length = channels[0].length;
  for (const channel of channels) {
    if (!(channel instanceof Float32Array)) {
      throw new TypeError(`${name}.channels must hold Float32Array values`);
    }
    if (channel.length !== length) {
      throw new RangeError(`${name}.channels must all have the same length`);
    }
  }
}

function assertSampleRate(
  sampleRate: unknown,
  name = "sampleRate"
): asserts sampleRate is number {
  if (
    typeof sampleRate !== "number" ||
    !Number.isFinite(sampleRate) ||
    sampleRate <= 0
  ) {
    throw new RangeError(`${name} must be a positive number`);
  }
}

/** Builds new PCM by mapping every channel. */
export function mapChannels(
  pcm: Pcm,
  fn: (channel: Float32Array, index: number) => Float32Array
): Pcm {
  assertPcm(pcm);
  return { sampleRate: pcm.sampleRate, channels: pcm.channels.map(fn) };
}
