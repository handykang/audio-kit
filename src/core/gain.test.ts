import { describe, expect, it } from "vitest";
import { constantPcm } from "../test-utils/pcm.js";
import { dbToRatio, gain, normalize, ratioToDb } from "./gain.js";

describe("gain", () => {
  it("scales by ratio and by decibels", () => {
    expect(gain(constantPcm(2, 0.5), { ratio: 0.5 }).channels[0][0]).toBe(0.25);
    expect(gain(constantPcm(2, 0.5), { db: -6 }).channels[0][0]).toBeCloseTo(0.2506, 3);
    expect(dbToRatio(20)).toBeCloseTo(10, 6);
    expect(ratioToDb(0)).toBe(-Infinity);
  });
  it("allows ratios above 1 (the old function stopped at 1)", () => {
    expect(gain(constantPcm(1, 0.25), { ratio: 2 }).channels[0][0]).toBe(0.5);
  });
  it("clips or limits loud samples", () => {
    expect(gain(constantPcm(1, 0.8), { ratio: 2, clip: "clip" }).channels[0][0]).toBe(1);
    const limited = gain(constantPcm(1, 0.8), { ratio: 2, clip: "limit" }).channels[0][0];
    expect(limited).toBeLessThan(1);
    expect(limited).toBeGreaterThan(0.9);
    expect(gain(constantPcm(1, 0.2), { ratio: 2, clip: "limit" }).channels[0][0]).toBeCloseTo(0.4, 6);
  });
  it("rejects bad options", () => {
    expect(() => gain(constantPcm(1, 0), { ratio: -1 })).toThrow("ratio");
    expect(() => gain(constantPcm(1, 0), {} as never)).toThrow("ratio");
  });
});

describe("normalize", () => {
  it("brings the peak to the target", () => {
    const pcm = { sampleRate: 1, channels: [new Float32Array([0.1, -0.25])] };
    const out = normalize(pcm, { peakDb: 0 });
    expect(out.channels[0][1]).toBeCloseTo(-1, 6);
    expect(out.channels[0][0]).toBeCloseTo(0.4, 6);
  });
  it("leaves silence alone", () => {
    expect(Array.from(normalize(constantPcm(3, 0)).channels[0])).toEqual([0, 0, 0]);
  });
});
