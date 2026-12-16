// Minimal stand-ins for MediaRecorder, MediaStream and navigator.mediaDevices.

export class FakeTrack {
  stopped = false;
  stop() {
    this.stopped = true;
  }
}

export class FakeStream {
  tracks = [new FakeTrack()];
  getTracks() {
    return this.tracks;
  }
}

export class FakeMediaRecorder extends EventTarget {
  static supported = ["audio/webm;codecs=opus", "audio/webm"];
  static isTypeSupported(type: string) {
    return FakeMediaRecorder.supported.includes(type);
  }
  static last: FakeMediaRecorder | undefined;
  state: "inactive" | "recording" | "paused" = "inactive";
  mimeType: string;
  stream: unknown;
  options: { mimeType?: string } | undefined;
  constructor(stream: unknown, options?: { mimeType?: string }) {
    super();
    this.stream = stream;
    this.options = options;
    this.mimeType = options?.mimeType ?? "";
    FakeMediaRecorder.last = this;
  }
  start() {
    this.state = "recording";
  }
  pause() {
    this.state = "paused";
  }
  resume() {
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    const data = new Blob([new Uint8Array([1, 2, 3])], { type: this.mimeType });
    queueMicrotask(() => {
      const chunk = new Event("dataavailable") as Event & { data: Blob };
      chunk.data = data;
      this.dispatchEvent(chunk);
      this.dispatchEvent(new Event("stop"));
    });
  }
}

export interface FakeMediaDevices {
  constraints: unknown[];
  devices: { kind: string; deviceId: string; groupId: string; label: string }[];
  listeners: Set<() => void>;
}

/** Installs the fakes on globalThis and returns a function that removes them. */
export function installFakeMedia(): FakeMediaDevices & { restore: () => void } {
  const g = globalThis as Record<string, unknown>;
  const previousRecorder = g.MediaRecorder;
  const nav = (g.navigator ?? {}) as Record<string, unknown>;
  if (!g.navigator) g.navigator = nav;
  const previousDevices = Object.getOwnPropertyDescriptor(nav, "mediaDevices");
  const state: FakeMediaDevices = {
    constraints: [],
    devices: [
      { kind: "audioinput", deviceId: "mic-1", groupId: "g1", label: "" },
      { kind: "videoinput", deviceId: "cam-1", groupId: "g2", label: "" },
      { kind: "audioinput", deviceId: "mic-2", groupId: "g3", label: "" },
    ],
    listeners: new Set(),
  };
  g.MediaRecorder = FakeMediaRecorder;
  Object.defineProperty(nav, "mediaDevices", {
    configurable: true,
    value: {
      async getUserMedia(constraints: unknown) {
        state.constraints.push(constraints);
        return new FakeStream();
      },
      async enumerateDevices() {
        return state.devices;
      },
      addEventListener(_: string, fn: () => void) {
        state.listeners.add(fn);
      },
      removeEventListener(_: string, fn: () => void) {
        state.listeners.delete(fn);
      },
    },
  });
  return {
    ...state,
    restore() {
      g.MediaRecorder = previousRecorder;
      if (previousDevices) Object.defineProperty(nav, "mediaDevices", previousDevices);
      else delete nav.mediaDevices;
    },
  };
}
