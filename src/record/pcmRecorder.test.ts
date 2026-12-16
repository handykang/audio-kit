import { describe, expect, it } from "vitest";
import { getAudioSessionType, setAudioSessionType } from "./audioSession.js";
import { createChunkCollector } from "./pcmChunks.js";
import { PCM_RECORDER_WORKLET } from "./pcmRecorder.js";

describe("createChunkCollector", () => {
  it("joins blocks per channel", () => {
    const collector = createChunkCollector(2);
    collector.push([new Float32Array([1, 2]), new Float32Array([3, 4])]);
    collector.push([new Float32Array([5])]); // mono block: repeated to both channels
    expect(collector.length).toBe(3);
    const pcm = collector.toPcm(48000);
    expect(Array.from(pcm.channels[0])).toEqual([1, 2, 5]);
    expect(Array.from(pcm.channels[1])).toEqual([3, 4, 5]);
    collector.clear();
    expect(collector.length).toBe(0);
  });
});

describe("PCM_RECORDER_WORKLET", () => {
  it("registers the processor and flushes on request", () => {
    // Run the worklet source with tiny stand-ins for the worklet scope.
    const posted: { type: string; channels?: Float32Array[] }[] = [];
    let Processor: new () => {
      port: { onmessage: (e: { data: unknown }) => void };
      process(inputs: Float32Array[][]): boolean;
    } = undefined as never;
    class Base {
      port = { onmessage: (_: { data: unknown }) => {}, postMessage: (m: { type: string }) => posted.push(m) };
    }
    new Function("AudioWorkletProcessor", "registerProcessor", PCM_RECORDER_WORKLET)(
      Base,
      (_name: string, ctor: typeof Processor) => (Processor = ctor)
    );
    const p = new Processor();
    p.process([[new Float32Array(128).fill(0.5)]]); // not started: ignored
    p.port.onmessage({ data: { type: "start" } });
    p.process([[new Float32Array(128).fill(0.25)]]);
    p.port.onmessage({ data: { type: "flush" } });
    expect(posted.map((m) => m.type)).toEqual(["data", "flushed"]);
    expect(posted[0].channels?.[0].length).toBe(128);
    expect(posted[0].channels?.[0][0]).toBe(0.25);
  });
});

describe("audioSession", () => {
  it("is a no-op where the API does not exist", () => {
    expect(setAudioSessionType("play-and-record")).toBe(false);
    expect(getAudioSessionType()).toBeUndefined();
  });
  it("sets the type where it exists", () => {
    const nav = globalThis.navigator as unknown as Record<string, unknown>;
    Object.defineProperty(nav, "audioSession", { configurable: true, value: { type: "auto" } });
    expect(setAudioSessionType("playback")).toBe(true);
    expect(getAudioSessionType()).toBe("playback");
    delete nav.audioSession;
  });
});
