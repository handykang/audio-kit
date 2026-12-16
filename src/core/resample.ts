import { assertPcm, pcmLength, type Pcm } from "./pcm.js";

export interface ResampleOptions {
  /**
   * "linear" is fast and fine for previews and speech-to-text input.
   * "sinc" (default) uses a windowed-sinc filter that removes aliasing when
   * going down in rate. In the browser, `resampleWithContext` from `/web`
   * uses the browser's own resampler instead.
   */
  quality?: "linear" | "sinc";
}

/** Changes the sample rate without an AudioContext. */
export function resample(pcm: Pcm, sampleRate: number, options: ResampleOptions = {}): Pcm {
  assertPcm(pcm);
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new RangeError("sampleRate must be a positive number");
  }
  if (sampleRate === pcm.sampleRate) {
    return { sampleRate, channels: pcm.channels.map((c) => c.slice()) };
  }
  const quality = options.quality ?? "sinc";
  const ratio = sampleRate / pcm.sampleRate;
  const outLength = Math.round(pcmLength(pcm) * ratio);
  const channels = pcm.channels.map((channel) =>
    quality === "linear"
      ? linear(channel, ratio, outLength)
      : sinc(channel, ratio, outLength)
  );
  return { sampleRate, channels };
}

function linear(input: Float32Array, ratio: number, outLength: number): Float32Array {
  const out = new Float32Array(outLength);
  const last = input.length - 1;
  for (let i = 0; i < outLength; i++) {
    const pos = i / ratio;
    const i0 = Math.floor(pos);
    const frac = pos - i0;
    const a = input[Math.min(i0, last)] ?? 0;
    const b = input[Math.min(i0 + 1, last)] ?? 0;
    out[i] = a + (b - a) * frac;
  }
  return out;
}

const HALF_TAPS = 16;

// Windowed sinc (Blackman). When going down, the cutoff moves down with the
// new Nyquist frequency so higher tones do not fold back as noise.
function sinc(input: Float32Array, ratio: number, outLength: number): Float32Array {
  const out = new Float32Array(outLength);
  const cutoff = Math.min(1, ratio);
  const half = Math.ceil(HALF_TAPS / cutoff);
  for (let i = 0; i < outLength; i++) {
    const center = i / ratio;
    const start = Math.floor(center) - half + 1;
    let sum = 0;
    let weights = 0;
    for (let j = start; j < start + 2 * half; j++) {
      if (j < 0 || j >= input.length) continue;
      const x = center - j;
      const w = blackman(x, half) * cutoff * normalizedSinc(x * cutoff);
      sum += input[j] * w;
      weights += w;
    }
    out[i] = weights === 0 ? 0 : sum / weights;
  }
  return out;
}

function normalizedSinc(x: number): number {
  if (x === 0) return 1;
  const px = Math.PI * x;
  return Math.sin(px) / px;
}

function blackman(x: number, half: number): number {
  const n = (x + half) / (2 * half);
  if (n < 0 || n > 1) return 0;
  return 0.42 - 0.5 * Math.cos(2 * Math.PI * n) + 0.08 * Math.cos(4 * Math.PI * n);
}
