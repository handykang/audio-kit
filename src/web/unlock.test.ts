import { describe, expect, it } from "vitest";
import { unlockAudioContext } from "./unlock.js";

function fakeContext(initial: AudioContextState) {
  const ctx = {
    state: initial,
    sampleRate: 48000,
    destination: {},
    resumed: 0,
    resume() {
      ctx.resumed++;
      ctx.state = "running";
      return Promise.resolve();
    },
    createBuffer: () => ({}),
    createBufferSource: () => ({ connect() {}, start() {}, buffer: null }),
  };
  return ctx;
}

describe("unlockAudioContext", () => {
  it("resolves at once when already running", async () => {
    const ctx = fakeContext("running");
    await unlockAudioContext(ctx as unknown as AudioContext, new EventTarget());
    expect(ctx.resumed).toBe(0);
  });

  it("resumes on the first gesture and stops listening", async () => {
    const ctx = fakeContext("suspended");
    const target = new EventTarget();
    const done = unlockAudioContext(ctx as unknown as AudioContext, target);
    target.dispatchEvent(new Event("pointerdown"));
    await done;
    expect(ctx.state).toBe("running");
    target.dispatchEvent(new Event("keydown"));
    expect(ctx.resumed).toBe(1);
  });
});
