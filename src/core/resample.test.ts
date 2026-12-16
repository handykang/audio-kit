import { describe, expect, it } from "vitest";
import { sinePcm } from "../test-utils/pcm.js";
import { measureLevel } from "./analysis.js";
import { pcmLength } from "./pcm.js";
import { resample } from "./resample.js";

describe("resample", () => {
  it("changes the length to match the new rate", () => {
    const out = resample(sinePcm(0.5, 440, 48000), 16000);
    expect(out.sampleRate).toBe(16000);
    expect(pcmLength(out)).toBe(8000);
  });

  it("keeps a tone below the new Nyquist frequency", () => {
    const out = resample(sinePcm(0.5, 440, 44100), 16000);
    expect(measureLevel(out).rmsDb).toBeCloseTo(-3.01, 0);
  });

  it("removes a tone above the new Nyquist frequency with sinc", () => {
    // 12 kHz cannot exist at 16 kHz; linear folds it back, sinc filters it out.
    const tone = sinePcm(0.2, 12000, 48000, 0.5);
    const sinc = measureLevel(resample(tone, 16000)).rmsDb;
    const linear = measureLevel(resample(tone, 16000, { quality: "linear" })).rmsDb;
    expect(sinc).toBeLessThan(-30);
    expect(linear).toBeGreaterThan(sinc + 20);
  });

  it("copies when the rate is the same", () => {
    const pcm = sinePcm(0.01);
    const out = resample(pcm, pcm.sampleRate);
    expect(out.channels[0]).not.toBe(pcm.channels[0]);
  });
});
