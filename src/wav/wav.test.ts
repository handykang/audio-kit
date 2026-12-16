import { describe, expect, it } from "vitest";
import { sinePcm } from "../test-utils/pcm.js";
import { pcmLength } from "../core/pcm.js";
import { decodeWav } from "./decodeWav.js";
import { encodeWav, encodeWavBuffer } from "./encodeWav.js";

const stereo = () => {
  const left = sinePcm(0.05, 440, 22050, 0.8).channels[0];
  return { sampleRate: 22050, channels: [left, left.map((v) => -v)] };
};

const maxError = (a: Float32Array, b: Float32Array) =>
  a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i])), 0);

describe("WAV", () => {
  it("writes a standard 16-bit header", () => {
    const bytes = new Uint8Array(encodeWavBuffer(stereo()));
    const text = (from: number) => String.fromCharCode(...bytes.slice(from, from + 4));
    expect(text(0)).toBe("RIFF");
    expect(text(8)).toBe("WAVE");
    expect(text(36)).toBe("data");
    expect(bytes.length).toBe(44 + pcmLength(stereo()) * 2 * 2);
  });

  for (const bitDepth of [16, 24, 32] as const) {
    it(`round-trips ${bitDepth}-bit`, () => {
      const pcm = stereo();
      const back = decodeWav(encodeWavBuffer(pcm, { bitDepth }));
      expect(back.sampleRate).toBe(22050);
      expect(back.channels).toHaveLength(2);
      expect(pcmLength(back)).toBe(pcmLength(pcm));
      const tolerance = bitDepth === 16 ? 1 / 16384 : bitDepth === 24 ? 1 / 4_000_000 : 0;
      expect(maxError(back.channels[1], pcm.channels[1])).toBeLessThanOrEqual(tolerance);
    });
  }

  it("keeps samples past ±1 only in 32-bit float", () => {
    const loud = { sampleRate: 8000, channels: [new Float32Array([1.5, -2])] };
    expect(Array.from(decodeWav(encodeWavBuffer(loud, { bitDepth: 32 })).channels[0])).toEqual([1.5, -2]);
    const clipped = decodeWav(encodeWavBuffer(loud)).channels[0];
    expect(clipped[0]).toBeCloseTo(1, 3);
    expect(clipped[1]).toBe(-1);
  });

  it("returns a Blob with the WAV type", () => {
    const blob = encodeWav(stereo());
    expect(blob.type).toBe("audio/wav");
  });

  it("reads 8-bit files and typed-array input", () => {
    const header = new Uint8Array(encodeWavBuffer({ sampleRate: 8000, channels: [new Float32Array(2)] }));
    const view = new DataView(header.buffer);
    view.setUint16(32, 1, true); // block align
    view.setUint16(34, 8, true); // bits
    view.setUint32(40, 2, true); // data size
    const file = new Uint8Array(46);
    file.set(header.slice(0, 44));
    file.set([255, 0], 44);
    const pcm = decodeWav(file);
    expect(pcm.channels[0][0]).toBeCloseTo(0.992, 2);
    expect(pcm.channels[0][1]).toBe(-1);
  });

  it("rejects files that are not WAV", () => {
    expect(() => decodeWav(new ArrayBuffer(8))).toThrow("not a WAV file");
    expect(() => encodeWavBuffer(stereo(), { bitDepth: 8 as never })).toThrow("bitDepth");
  });
});
