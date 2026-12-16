import { describe, expect, it } from "vitest";
import { sinePcm } from "../test-utils/pcm.js";
import { concat } from "./edit.js";
import { detectSilence, getPeaks, measureLevel, trimSilence } from "./analysis.js";
import { createPcm, pcmDuration } from "./pcm.js";

const silence = (seconds: number) =>
  createPcm({ sampleRate: 44100, length: Math.round(seconds * 44100) });

describe("getPeaks", () => {
  it("returns min and max per bucket", () => {
    const pcm = { sampleRate: 1, channels: [new Float32Array([0.1, -0.5, 0.9, 0.2])] };
    const { min, max } = getPeaks(pcm, { buckets: 2 });
    expect(Array.from(min)).toEqual([-0.5, 0.2].map(Math.fround));
    expect(Array.from(max)).toEqual([0.1, 0.9].map(Math.fround));
  });
  it("handles more buckets than samples", () => {
    const pcm = { sampleRate: 1, channels: [new Float32Array([1])] };
    expect(getPeaks(pcm, { buckets: 3 }).max).toHaveLength(3);
  });
});

describe("measureLevel", () => {
  it("measures a full-scale sine", () => {
    const level = measureLevel(sinePcm(1, 1000));
    expect(level.peak).toBeCloseTo(1, 3);
    expect(level.rmsDb).toBeCloseTo(-3.01, 1);
  });
});

describe("silence", () => {
  const pcm = concat([silence(0.5), sinePcm(1, 440, 44100, 0.5), silence(0.5), sinePcm(0.5, 440, 44100, 0.5), silence(0.2)]);

  it("detects silent stretches", () => {
    const ranges = detectSilence(pcm, { minDuration: 0.3 });
    expect(ranges).toHaveLength(2);
    expect(ranges[0].start).toBe(0);
    expect(ranges[0].end).toBeCloseTo(0.5, 1);
    expect(ranges[1].start).toBeCloseTo(1.5, 1);
  });

  it("trims both ends", () => {
    expect(pcmDuration(trimSilence(pcm))).toBeCloseTo(2, 1);
    expect(pcmDuration(trimSilence(pcm, { padding: 0.1 }))).toBeCloseTo(2.2, 1);
  });

  it("returns empty PCM for all-silent input", () => {
    expect(pcmDuration(trimSilence(silence(0.1)))).toBe(0);
  });
});
