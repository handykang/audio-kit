import type { Pcm } from "../core/pcm.js";

const WAVE_FORMAT_PCM = 1;
const WAVE_FORMAT_IEEE_FLOAT = 3;
const WAVE_FORMAT_EXTENSIBLE = 0xfffe;

/**
 * Decodes a WAV file without the browser's decoder.
 * Supports integer PCM (8, 16, 24, 32 bit) and float (32, 64 bit).
 */
export function decodeWav(input: ArrayBuffer | ArrayBufferView): Pcm {
  const view = toDataView(input);
  if (view.byteLength < 12 || ascii(view, 0, 4) !== "RIFF" || ascii(view, 8, 4) !== "WAVE") {
    throw new TypeError("not a WAV file (missing RIFF/WAVE header)");
  }
  let format = 0;
  let numberOfChannels = 0;
  let sampleRate = 0;
  let bitDepth = 0;
  let dataOffset = -1;
  let dataSize = 0;

  let p = 12;
  while (p + 8 <= view.byteLength) {
    const id = ascii(view, p, 4);
    const size = view.getUint32(p + 4, true);
    const body = p + 8;
    if (id === "fmt ") {
      format = view.getUint16(body, true);
      numberOfChannels = view.getUint16(body + 2, true);
      sampleRate = view.getUint32(body + 4, true);
      bitDepth = view.getUint16(body + 14, true);
      if (format === WAVE_FORMAT_EXTENSIBLE && size >= 40) {
        format = view.getUint16(body + 24, true);
      }
    } else if (id === "data") {
      dataOffset = body;
      // Some recorders write 0 or a too-large size while streaming.
      dataSize = Math.min(size === 0 ? Infinity : size, view.byteLength - body);
      break;
    }
    p = body + size + (size % 2);
  }

  if (!numberOfChannels || !sampleRate) throw new TypeError("WAV file has no fmt chunk");
  if (dataOffset < 0) throw new TypeError("WAV file has no data chunk");
  const isFloat = format === WAVE_FORMAT_IEEE_FLOAT;
  if (!isFloat && format !== WAVE_FORMAT_PCM) {
    throw new TypeError(`unsupported WAV format ${format} (only PCM and float)`);
  }
  if (isFloat ? bitDepth !== 32 && bitDepth !== 64 : ![8, 16, 24, 32].includes(bitDepth)) {
    throw new TypeError(`unsupported bit depth ${bitDepth}`);
  }

  const bytesPerSample = bitDepth / 8;
  const length = Math.floor(dataSize / (bytesPerSample * numberOfChannels));
  const channels: Float32Array[] = [];
  for (let c = 0; c < numberOfChannels; c++) channels.push(new Float32Array(length));

  let q = dataOffset;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numberOfChannels; c++) {
      channels[c][i] = readSample(view, q, bitDepth, isFloat);
      q += bytesPerSample;
    }
  }
  return { sampleRate, channels };
}

function readSample(view: DataView, p: number, bitDepth: number, isFloat: boolean): number {
  if (isFloat) return bitDepth === 32 ? view.getFloat32(p, true) : view.getFloat64(p, true);
  switch (bitDepth) {
    case 8:
      return (view.getUint8(p) - 128) / 128;
    case 16:
      return view.getInt16(p, true) / 0x8000;
    case 24: {
      let n = view.getUint8(p) | (view.getUint8(p + 1) << 8) | (view.getUint8(p + 2) << 16);
      if (n & 0x800000) n -= 0x1000000;
      return n / 0x800000;
    }
    default:
      return view.getInt32(p, true) / 0x80000000;
  }
}

function toDataView(input: ArrayBuffer | ArrayBufferView): DataView {
  if (Object.prototype.toString.call(input) === "[object ArrayBuffer]") {
    return new DataView(input as ArrayBuffer);
  }
  if (ArrayBuffer.isView(input)) {
    return new DataView(input.buffer, input.byteOffset, input.byteLength);
  }
  throw new TypeError("input must be an ArrayBuffer or a typed array");
}

function ascii(view: DataView, offset: number, length: number): string {
  let s = "";
  for (let i = 0; i < length; i++) s += String.fromCharCode(view.getUint8(offset + i));
  return s;
}
