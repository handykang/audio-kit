import { describe, expect, it } from "vitest";
import { rampPcm } from "../test-utils/pcm.js";
import { concat, mix, reverse, slice, splitAt, splitByDuration, toMono } from "./edit.js";
import { pcmLength } from "./pcm.js";

describe("slice", () => {
  it("cuts by seconds", () => {
    const part = slice(rampPcm(100), 0.01, 0.02);
    expect(Array.from(part.channels[0])).toEqual([10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  });
  it("clamps to the clip and rejects reversed ranges", () => {
    expect(pcmLength(slice(rampPcm(10), 0, 99))).toBe(10);
    expect(() => slice(rampPcm(10), 0.005, 0.001)).toThrow("end");
  });
});

describe("splitByDuration", () => {
  it("keeps every sample when the duration is not a whole number of samples", () => {
    // 0.1234 s at 44100 Hz crashed the old function with "offset is out of bounds".
    const pcm = rampPcm(44100, 44100);
    const pieces = splitByDuration(pcm, 0.1234);
    expect(pieces).toHaveLength(9);
    expect(pcmLength(pieces[0])).toBe(5442);
    expect(pieces.reduce((n, p) => n + pcmLength(p), 0)).toBe(44100);
    expect(pieces[1].channels[0][0]).toBe(5442);
  });
  it("returns a shorter last piece", () => {
    const pieces = splitByDuration(rampPcm(25), 0.01);
    expect(pieces.map(pcmLength)).toEqual([10, 10, 5]);
  });
  it("rejects bad durations", () => {
    expect(() => splitByDuration(rampPcm(10), 0)).toThrow("duration");
    expect(() => splitByDuration(rampPcm(10), 0.0001)).toThrow("one sample");
  });
});

describe("splitAt", () => {
  it("splits at times and keeps every sample", () => {
    const pieces = splitAt(rampPcm(100), [0.05, 0.02, 0.02, 0, 0.1]);
    expect(pieces.map(pcmLength)).toEqual([20, 30, 50]);
    expect(pieces[1].channels[0][0]).toBe(20);
  });
  it("returns one piece without times", () => {
    expect(splitAt(rampPcm(10), [])).toHaveLength(1);
  });
  it("rejects times outside the clip", () => {
    expect(() => splitAt(rampPcm(10), [-1])).toThrow("non-negative");
    expect(() => splitAt(rampPcm(10), [1])).toThrow("after the end");
  });
});

describe("concat", () => {
  it("joins pieces back together", () => {
    const pcm = rampPcm(30, 1000, 2);
    const joined = concat(splitByDuration(pcm, 0.007));
    expect(Array.from(joined.channels[1])).toEqual(Array.from(pcm.channels[1]));
  });
  it("rejects mismatched pieces", () => {
    expect(() => concat([rampPcm(2, 1000), rampPcm(2, 2000)])).toThrow("sampleRate");
    expect(() => concat([rampPcm(2, 1000, 1), rampPcm(2, 1000, 2)])).toThrow("channels");
    expect(() => concat([])).toThrow("non-empty");
  });
});

describe("mix", () => {
  it("sums tracks with offset and gain, spreading mono", () => {
    const a = { sampleRate: 1000, channels: [new Float32Array([1, 1]), new Float32Array([2, 2])] };
    const b = { sampleRate: 1000, channels: [new Float32Array([1, 1])] };
    const out = mix([a, { pcm: b, offset: 0.001, gain: 0.5 }]);
    expect(Array.from(out.channels[0])).toEqual([1, 1.5, 0.5]);
    expect(Array.from(out.channels[1])).toEqual([2, 2.5, 0.5]);
  });
  it("rejects mismatched rates", () => {
    expect(() => mix([rampPcm(2, 1000), rampPcm(2, 8000)])).toThrow("sampleRate");
  });
});

describe("toMono and reverse", () => {
  it("averages channels", () => {
    const pcm = { sampleRate: 1, channels: [new Float32Array([1, 0]), new Float32Array([0, 1])] };
    expect(Array.from(toMono(pcm).channels[0])).toEqual([0.5, 0.5]);
  });
  it("reverses without changing the input", () => {
    const pcm = rampPcm(3);
    expect(Array.from(reverse(pcm).channels[0])).toEqual([2, 1, 0]);
    expect(Array.from(pcm.channels[0])).toEqual([0, 1, 2]);
  });
});
