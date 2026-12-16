import { describe, expect, it } from "vitest";
import "../test-utils/mock/mockAudioBuffer.js";
import { createTestAudioBuffer } from "../test-utils/createTestAudioBuffer.js";
import { fromAudioBuffer, toAudioBuffer } from "./audioBuffer.js";

describe("AudioBuffer adapter", () => {
  it("copies an AudioBuffer to PCM and back", () => {
    const buffer = createTestAudioBuffer(0.01, 8000, 2);
    const pcm = fromAudioBuffer(buffer);
    expect(pcm.sampleRate).toBe(8000);
    expect(pcm.channels).toHaveLength(2);
    pcm.channels[0][1] = 9;
    expect(buffer.getChannelData(0)[1]).not.toBe(9);
    const back = toAudioBuffer(pcm);
    expect(back.getChannelData(0)[1]).toBe(9);
    expect(back.numberOfChannels).toBe(2);
  });

  it("refuses empty PCM", () => {
    expect(() => toAudioBuffer({ sampleRate: 1, channels: [new Float32Array(0)] })).toThrow("empty");
  });
});
