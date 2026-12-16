import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeMediaRecorder, FakeStream, installFakeMedia } from "../test-utils/mock/mockMedia.js";
import { listInputDevices, watchInputDevices } from "./devices.js";
import { readLevel } from "./levelMeter.js";
import { extensionForType, pickRecordingType } from "./mimeType.js";
import { createRecorder } from "./recorder.js";
import { createStore } from "./store.js";

let media: ReturnType<typeof installFakeMedia>;
beforeEach(() => {
  media = installFakeMedia();
});
afterEach(() => {
  media.restore();
});

describe("store", () => {
  it("notifies only on change", () => {
    const store = createStore(1);
    let calls = 0;
    const off = store.subscribe(() => calls++);
    store.set(1);
    store.set((n) => n + 1);
    off();
    store.set(5);
    expect(calls).toBe(1);
    expect(store.getSnapshot()).toBe(5);
  });
});

describe("recording types", () => {
  it("picks the first supported type", () => {
    expect(pickRecordingType()).toBe("audio/webm;codecs=opus");
    FakeMediaRecorder.supported = ["audio/mp4"];
    expect(pickRecordingType()).toBe("audio/mp4");
    FakeMediaRecorder.supported = ["audio/webm;codecs=opus", "audio/webm"];
  });
  it("maps types to file extensions", () => {
    expect(extensionForType("audio/webm;codecs=opus")).toBe("webm");
    expect(extensionForType("audio/mp4")).toBe("m4a");
    expect(extensionForType("application/x-unknown")).toBe("bin");
  });
});

describe("devices", () => {
  it("lists only microphones", async () => {
    const devices = await listInputDevices();
    expect(devices.map((d) => d.deviceId)).toEqual(["mic-1", "mic-2"]);
  });
  it("asks for permission first when told to", async () => {
    await listInputDevices({ requestPermission: true });
    expect(media.constraints).toHaveLength(1);
  });
  it("watches for changes until unsubscribed", () => {
    const off = watchInputDevices(() => {});
    expect(media.listeners.size).toBe(1);
    off();
    expect(media.listeners.size).toBe(0);
  });
});

describe("readLevel", () => {
  it("measures a block", () => {
    const level = readLevel(new Float32Array([0.5, -0.5, 0.5, -0.5]));
    expect(level.rms).toBe(0.5);
    expect(level.peak).toBe(0.5);
    expect(level.db).toBeCloseTo(-6.02, 1);
    expect(readLevel(new Float32Array(4)).db).toBe(-Infinity);
  });
});

describe("createRecorder", () => {
  it("records, pauses and returns a typed blob", async () => {
    const recorder = await createRecorder({ deviceId: "mic-2" });
    expect(media.constraints[0]).toEqual({ audio: { deviceId: { exact: "mic-2" } } });
    expect(recorder.mimeType).toBe("audio/webm;codecs=opus");
    recorder.start();
    expect(recorder.getSnapshot().status).toBe("recording");
    recorder.pause();
    expect(recorder.getSnapshot().status).toBe("paused");
    expect(() => recorder.pause()).toThrow("cannot pause while paused");
    recorder.resume();
    const recording = await recorder.stop();
    expect(recording.mimeType).toBe("audio/webm;codecs=opus");
    expect(recording.blob.size).toBe(3);
    expect(recording.duration).toBeGreaterThanOrEqual(0);
    expect(recorder.getSnapshot().status).toBe("stopped");
    recorder.release();
    expect((recorder.stream as unknown as FakeStream).tracks[0].stopped).toBe(true);
  });

  it("does not stop a stream it was given", async () => {
    const stream = new FakeStream();
    const recorder = await createRecorder({ stream: stream as unknown as MediaStream });
    expect(media.constraints).toHaveLength(0);
    recorder.release();
    expect(stream.tracks[0].stopped).toBe(false);
  });

  it("lets the browser choose when no preferred type is supported", async () => {
    FakeMediaRecorder.supported = [];
    const recorder = await createRecorder();
    expect(FakeMediaRecorder.last?.options).toEqual({});
    FakeMediaRecorder.supported = ["audio/webm;codecs=opus", "audio/webm"];
    recorder.release();
  });
});
