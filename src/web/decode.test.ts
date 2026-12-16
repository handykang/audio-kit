import { afterEach, describe, expect, it } from "vitest";
import "../test-utils/mock/mockAudioBuffer.js";
import { MockAudioBuffer } from "../test-utils/mock/mockAudioBuffer.js";
import { decode, decodeToPcm } from "./decode.js";

const g = globalThis as { OfflineAudioContext?: unknown };
const original = g.OfflineAudioContext;

class FakeOfflineContext {
  static last: FakeOfflineContext | undefined;
  received: ArrayBuffer | undefined;
  sampleRate: number;
  constructor(_channels: number, _length: number, sampleRate: number) {
    this.sampleRate = sampleRate;
    FakeOfflineContext.last = this;
  }
  decodeAudioData(bytes: ArrayBuffer) {
    this.received = bytes;
    const buffer = new MockAudioBuffer({ length: 4, numberOfChannels: 1, sampleRate: this.sampleRate });
    buffer.getChannelData(0).set([0, 0.5, -0.5, 1]);
    return Promise.resolve(buffer);
  }
}

describe("decode", () => {
  afterEach(() => {
    g.OfflineAudioContext = original;
  });

  it("decodes a Blob at the chosen rate without detaching the caller's bytes", async () => {
    g.OfflineAudioContext = FakeOfflineContext;
    const bytes = new Uint8Array([1, 2, 3]).buffer;
    const buffer = await decode(bytes, { sampleRate: 16000 });
    expect(buffer.sampleRate).toBe(16000);
    expect(FakeOfflineContext.last?.received).not.toBe(bytes);
    const pcm = await decodeToPcm(new Blob([new Uint8Array([1])]));
    expect(pcm.sampleRate).toBe(48000);
    expect(Array.from(pcm.channels[0])).toEqual([0, 0.5, -0.5, 1]);
  });

  it("explains when no decoder is available", async () => {
    g.OfflineAudioContext = undefined;
    await expect(decode(new ArrayBuffer(1))).rejects.toThrow("OfflineAudioContext");
  });

  it("rejects unknown input", async () => {
    g.OfflineAudioContext = FakeOfflineContext;
    await expect(decode("nope" as never)).rejects.toThrow("input must be");
  });
});
