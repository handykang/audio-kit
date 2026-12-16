import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { installFakeMedia } from "../test-utils/mock/mockMedia.js";
import type { LevelMeter, LiveLevel } from "./levelMeter.js";
import { createRecorder } from "./recorder.js";
import { createRecordingSession } from "./session.js";
import { createStore } from "./store.js";

let media: ReturnType<typeof installFakeMedia>;
beforeEach(() => {
  media = installFakeMedia();
});
afterEach(() => {
  media.restore();
});

function fakeMeter() {
  const store = createStore<LiveLevel>({ rms: 0, peak: 0, db: -Infinity });
  const meter: LevelMeter & { stopped: boolean; push(v: number): void } = {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    stopped: false,
    stop() {
      meter.stopped = true;
    },
    push(v) {
      store.set({ rms: v, peak: v, db: 20 * Math.log10(v) });
    },
  };
  return meter;
}

describe("createRecordingSession", () => {
  it("opens, meters, stops and releases", async () => {
    const meter = fakeMeter();
    const session = createRecordingSession({}, createRecorder, () => meter);
    const seen: string[] = [];
    session.subscribe(() => seen.push(session.getSnapshot().status));
    await session.start();
    expect(session.getSnapshot().status).toBe("recording");
    meter.push(0.5);
    expect(session.getSnapshot().level?.rms).toBe(0.5);
    const result = await session.stop();
    expect(result?.blob.size).toBe(3);
    expect(session.getSnapshot().status).toBe("stopped");
    expect(session.getSnapshot().level).toBeNull();
    expect(meter.stopped).toBe(true);
    expect(seen[0]).toBe("starting");
  });

  it("reports a refused microphone and returns to idle", async () => {
    const denied = new Error("Permission denied");
    const session = createRecordingSession({ meter: false }, () => Promise.reject(denied));
    await session.start();
    expect(session.getSnapshot().status).toBe("idle");
    expect(session.getSnapshot().error).toBe(denied);
  });

  it("cancel throws the recording away", async () => {
    const session = createRecordingSession({ meter: false });
    await session.start();
    session.cancel();
    expect(session.getSnapshot().status).toBe("idle");
    expect(session.getSnapshot().result).toBeNull();
    expect(await session.stop()).toBeNull();
  });

  it("releases a microphone that opens after dispose", async () => {
    let release = 0;
    let resolveOpen: (r: Awaited<ReturnType<typeof createRecorder>>) => void = () => {};
    const session = createRecordingSession({ meter: false }, () => new Promise((r) => (resolveOpen = r)));
    const starting = session.start();
    session.dispose();
    const recorder = await createRecorder();
    const originalRelease = recorder.release;
    recorder.release = () => {
      release++;
      originalRelease();
    };
    resolveOpen(recorder);
    await starting;
    expect(release).toBe(1);
  });
});

describe("createRecordingSession reuse", () => {
  it("can start again after dispose (React StrictMode remounts)", async () => {
    let deviceId = "mic-1";
    const session = createRecordingSession(() => ({ meter: false, deviceId }));
    session.dispose();
    deviceId = "mic-2";
    await session.start();
    expect(session.getSnapshot().status).toBe("recording");
    expect(media.constraints[0]).toEqual({ audio: { deviceId: { exact: "mic-2" } } });
    session.dispose();
    expect(session.getSnapshot().status).toBe("idle");
  });
});
