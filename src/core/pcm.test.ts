import { describe, expect, it } from "vitest";
import { assertPcm, clonePcm, createPcm, pcmDuration, pcmLength, secondsToSamples } from "./pcm.js";

describe("pcm", () => {
  it("creates silent PCM", () => {
    const pcm = createPcm({ sampleRate: 8000, length: 16, numberOfChannels: 2 });
    expect(pcm.channels).toHaveLength(2);
    expect(pcmLength(pcm)).toBe(16);
    expect(pcmDuration(pcm)).toBe(0.002);
  });

  it("rounds seconds to whole samples", () => {
    expect(secondsToSamples(0.1234, 44100)).toBe(5442);
  });

  it("clones deeply", () => {
    const pcm = createPcm({ sampleRate: 10, length: 2 });
    const copy = clonePcm(pcm);
    copy.channels[0][0] = 1;
    expect(pcm.channels[0][0]).toBe(0);
  });

  it("rejects invalid input", () => {
    expect(() => assertPcm(null)).toThrow("pcm is required");
    expect(() => assertPcm({ sampleRate: 0, channels: [new Float32Array(1)] })).toThrow("sampleRate");
    expect(() => assertPcm({ sampleRate: 1, channels: [] })).toThrow("non-empty");
    expect(() =>
      assertPcm({ sampleRate: 1, channels: [new Float32Array(1), new Float32Array(2)] })
    ).toThrow("same length");
    expect(() => createPcm({ sampleRate: 1, length: 1.5 })).toThrow("length");
  });
});
