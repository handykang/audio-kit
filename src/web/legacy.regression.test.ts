import { describe, expect, it } from "vitest";
import { createTestAudioBuffer } from "../test-utils/createTestAudioBuffer.js";
import { splitAudioBufferAtTimePoints, splitAudioBufferByDuration } from "./legacy.js";

describe("legacy fixes", () => {
  it("splitAudioBufferByDuration no longer crashes on 0.1234 s", async () => {
    const buffer = createTestAudioBuffer(1, 44100, 1);
    const pieces = await splitAudioBufferByDuration(buffer, 0.1234);
    expect(pieces.reduce((n, p) => n + p.length, 0)).toBe(44100);
  });

  it("splitAudioBufferAtTimePoints keeps samples between close points", async () => {
    const buffer = createTestAudioBuffer(1, 44100, 1);
    const pieces = await splitAudioBufferAtTimePoints(buffer, [0.5, 0.5005]);
    expect(pieces).toHaveLength(2);
    expect(pieces.reduce((n, p) => n + p.length, 0)).toBe(44100);
  });
});
