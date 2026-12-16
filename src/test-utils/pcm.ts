import type { Pcm } from "../core/pcm.js";

/** PCM whose sample values are their own index, handy for checking cuts. */
export function rampPcm(length: number, sampleRate = 1000, channels = 1): Pcm {
  return {
    sampleRate,
    channels: Array.from({ length: channels }, (_, c) =>
      Float32Array.from({ length }, (_, i) => i + c * 0.5)
    ),
  };
}

export function sinePcm(seconds: number, frequency = 440, sampleRate = 44100, amplitude = 1): Pcm {
  const length = Math.round(seconds * sampleRate);
  const channel = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    channel[i] = amplitude * Math.sin((2 * Math.PI * frequency * i) / sampleRate);
  }
  return { sampleRate, channels: [channel] };
}

export function constantPcm(length: number, value: number, sampleRate = 1000, channels = 1): Pcm {
  return {
    sampleRate,
    channels: Array.from({ length: channels }, () => new Float32Array(length).fill(value)),
  };
}
