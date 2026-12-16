import { assertPcm, pcmLength, type Pcm } from "../core/pcm.js";

/** Copies an AudioBuffer into plain PCM. */
export function fromAudioBuffer(buffer: AudioBuffer): Pcm {
  if (!buffer) throw new TypeError("AudioBuffer is required");
  const channels: Float32Array[] = [];
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    channels.push(buffer.getChannelData(c).slice());
  }
  return { sampleRate: buffer.sampleRate, channels };
}

export interface ToAudioBufferOptions {
  /** Used when the browser lacks the AudioBuffer constructor (old Safari). */
  context?: BaseAudioContext;
}

/** Copies PCM into a new AudioBuffer for playback or other Web Audio APIs. */
export function toAudioBuffer(pcm: Pcm, { context }: ToAudioBufferOptions = {}): AudioBuffer {
  assertPcm(pcm);
  const length = pcmLength(pcm);
  if (length === 0) throw new RangeError("an AudioBuffer cannot be empty");
  const numberOfChannels = pcm.channels.length;
  const { sampleRate } = pcm;
  const buffer =
    typeof AudioBuffer === "function"
      ? new AudioBuffer({ length, numberOfChannels, sampleRate })
      : context
        ? context.createBuffer(numberOfChannels, length, sampleRate)
        : missingAudioBuffer();
  for (let c = 0; c < numberOfChannels; c++) {
    buffer.getChannelData(c).set(pcm.channels[c]);
  }
  return buffer;
}

function missingAudioBuffer(): never {
  throw new TypeError(
    "AudioBuffer is not available here; pass { context } or use plain PCM"
  );
}
