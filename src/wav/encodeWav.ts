import { assertPcm, pcmLength, type Pcm } from "../core/pcm.js";

export interface EncodeWavOptions {
  /** 16 and 24 are integer PCM, 32 is IEEE float. Default 16. */
  bitDepth?: 16 | 24 | 32;
}

/** Encodes to WAV bytes. Works anywhere, no Blob needed. */
export function encodeWavBuffer(pcm: Pcm, { bitDepth = 16 }: EncodeWavOptions = {}): ArrayBuffer {
  assertPcm(pcm);
  if (bitDepth !== 16 && bitDepth !== 24 && bitDepth !== 32) {
    throw new RangeError("bitDepth must be 16, 24 or 32");
  }
  const float = bitDepth === 32;
  const numberOfChannels = pcm.channels.length;
  const length = pcmLength(pcm);
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numberOfChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const sampleRate = Math.round(pcm.sampleRate);
  // A float WAV also has a 4-byte "fact" chunk.
  const headerSize = float ? 58 : 44;
  const buffer = new ArrayBuffer(headerSize + dataSize);
  const view = new DataView(buffer);

  let p = 0;
  const str = (s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(p++, s.charCodeAt(i));
  };
  const u32 = (v: number) => {
    view.setUint32(p, v, true);
    p += 4;
  };
  const u16 = (v: number) => {
    view.setUint16(p, v, true);
    p += 2;
  };

  str("RIFF");
  u32(buffer.byteLength - 8);
  str("WAVE");
  str("fmt ");
  u32(float ? 18 : 16);
  u16(float ? 3 : 1);
  u16(numberOfChannels);
  u32(sampleRate);
  u32(sampleRate * blockAlign);
  u16(blockAlign);
  u16(bitDepth);
  if (float) {
    u16(0); // cbSize
    str("fact");
    u32(4);
    u32(length);
  }
  str("data");
  u32(dataSize);

  const { channels } = pcm;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numberOfChannels; c++) {
      const v = channels[c][i];
      if (float) {
        view.setFloat32(p, v, true);
      } else {
        const s = v > 1 ? 1 : v < -1 ? -1 : v;
        if (bitDepth === 16) {
          view.setInt16(p, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        } else {
          const n = Math.round(s < 0 ? s * 0x800000 : s * 0x7fffff);
          view.setUint8(p, n & 0xff);
          view.setUint8(p + 1, (n >> 8) & 0xff);
          view.setUint8(p + 2, (n >> 16) & 0xff);
        }
      }
      p += bytesPerSample;
    }
  }
  return buffer;
}

/** Encodes to a WAV Blob (`audio/wav`). */
export function encodeWav(pcm: Pcm, options: EncodeWavOptions = {}): Blob {
  return new Blob([encodeWavBuffer(pcm, options)], { type: "audio/wav" });
}
