import type { Pcm } from "../core/pcm.js";
import { fromAudioBuffer } from "./audioBuffer.js";

export interface DecodeOptions {
  /** Context to decode with. Its sample rate decides the output rate. */
  context?: BaseAudioContext;
  /**
   * Output sample rate when no context is given. Default 48000.
   * Browsers always resample to the decoding context's rate; use
   * `decodeWav` from `/wav` to keep a WAV file's own rate.
   */
  sampleRate?: number;
}

/** Decodes any format the browser supports (MP3, AAC, Opus, WAV, ...). */
export async function decode(
  input: ArrayBuffer | ArrayBufferView | Blob,
  { context, sampleRate = 48000 }: DecodeOptions = {}
): Promise<AudioBuffer> {
  const bytes = await toArrayBuffer(input);
  const ctx = context ?? createOfflineContext(sampleRate);
  // decodeAudioData detaches the buffer it gets, so it gets a copy.
  return decodeWith(ctx, bytes.slice(0));
}

/** Same as `decode`, returning plain PCM. */
export async function decodeToPcm(
  input: ArrayBuffer | ArrayBufferView | Blob,
  options: DecodeOptions = {}
): Promise<Pcm> {
  return fromAudioBuffer(await decode(input, options));
}

function decodeWith(ctx: BaseAudioContext, bytes: ArrayBuffer): Promise<AudioBuffer> {
  // Old Safari only supports the callback form.
  return new Promise((resolve, reject) => {
    const result = ctx.decodeAudioData(bytes, resolve, (error) =>
      reject(error ?? new Error("could not decode audio"))
    );
    if (result && typeof result.then === "function") result.then(resolve, reject);
  });
}

function createOfflineContext(sampleRate: number): OfflineAudioContext {
  if (typeof OfflineAudioContext !== "function") {
    throw new TypeError("OfflineAudioContext is not available; pass { context }");
  }
  return new OfflineAudioContext(1, 1, sampleRate);
}

async function toArrayBuffer(input: ArrayBuffer | ArrayBufferView | Blob): Promise<ArrayBuffer> {
  if (input instanceof ArrayBuffer) return input;
  if (ArrayBuffer.isView(input)) {
    const copy = new Uint8Array(input.byteLength);
    copy.set(new Uint8Array(input.buffer, input.byteOffset, input.byteLength));
    return copy.buffer;
  }
  if (input && typeof (input as Blob).arrayBuffer === "function") {
    return (input as Blob).arrayBuffer();
  }
  throw new TypeError("input must be an ArrayBuffer, a typed array, a Blob or a File");
}
