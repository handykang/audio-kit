import { describe, expect, it } from "vitest";
import { constantPcm } from "../test-utils/pcm.js";
import { fadeIn, fadeOut } from "./fade.js";

describe("fade", () => {
  it("fades in linearly from silence to full", () => {
    const out = fadeIn(constantPcm(10, 1), 0.005);
    expect(Array.from(out.channels[0].slice(0, 6))).toEqual([0, 0.25, 0.5, 0.75, 1, 1]);
  });
  it("fades out to silence at the last sample", () => {
    const out = fadeOut(constantPcm(10, 1), 0.005);
    expect(out.channels[0][9]).toBe(0);
    expect(out.channels[0][5]).toBe(1);
    expect(out.channels[0][4]).toBe(1);
  });
  it("supports an equal-power curve", () => {
    const out = fadeIn(constantPcm(3, 1), 0.003, { curve: "equal-power" });
    expect(out.channels[0][1]).toBeCloseTo(Math.SQRT1_2, 6);
  });
  it("caps the fade at the clip length", () => {
    expect(fadeIn(constantPcm(2, 1), 10).channels[0][1]).toBe(1);
  });
});
