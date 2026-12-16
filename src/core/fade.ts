import { assertPcm, mapChannels, pcmLength, secondsToSamples, type Pcm } from "./pcm.js";

export type FadeCurve = "linear" | "equal-power";

export interface FadeOptions {
  /** Default "linear". "equal-power" sounds smoother for crossfades. */
  curve?: FadeCurve;
}

/** Fades in over the first `duration` seconds. */
export function fadeIn(pcm: Pcm, duration: number, options: FadeOptions = {}): Pcm {
  return fade(pcm, duration, options, "in");
}

/** Fades out over the last `duration` seconds. */
export function fadeOut(pcm: Pcm, duration: number, options: FadeOptions = {}): Pcm {
  return fade(pcm, duration, options, "out");
}

function fade(
  pcm: Pcm,
  duration: number,
  { curve = "linear" }: FadeOptions,
  direction: "in" | "out"
): Pcm {
  assertPcm(pcm);
  if (!Number.isFinite(duration) || duration < 0) {
    throw new RangeError("duration must be a non-negative number");
  }
  const length = pcmLength(pcm);
  const n = Math.min(secondsToSamples(duration, pcm.sampleRate), length);
  return mapChannels(pcm, (channel) => {
    const out = channel.slice();
    for (let i = 0; i < n; i++) {
      // t goes 0 → 1 over the fade; the last fade-in sample reaches full volume.
      const t = n === 1 ? 1 : i / (n - 1);
      const g = curve === "equal-power" ? Math.sin((t * Math.PI) / 2) : t;
      if (direction === "in") out[i] *= g;
      else out[length - 1 - i] *= g;
    }
    return out;
  });
}
