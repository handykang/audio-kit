import { assertPcm, pcmLength, type Pcm } from "../core/pcm.js";
import { fromAudioBuffer, toAudioBuffer } from "./audioBuffer.js";

/** Resamples with the browser's own resampler (OfflineAudioContext). */
export async function resampleWithContext(pcm: Pcm, sampleRate: number): Promise<Pcm> {
  assertPcm(pcm);
  if (sampleRate === pcm.sampleRate) {
    return { sampleRate, channels: pcm.channels.map((c) => c.slice()) };
  }
  if (typeof OfflineAudioContext !== "function") {
    throw new TypeError("OfflineAudioContext is not available; use resample from the core");
  }
  const length = Math.max(1, Math.round((pcmLength(pcm) * sampleRate) / pcm.sampleRate));
  const ctx = new OfflineAudioContext(pcm.channels.length, length, sampleRate);
  const source = ctx.createBufferSource();
  source.buffer = toAudioBuffer(pcm, { context: ctx });
  source.connect(ctx.destination);
  source.start();
  return fromAudioBuffer(await ctx.startRendering());
}
