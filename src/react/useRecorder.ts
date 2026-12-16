import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Recording } from "../record/recorder.js";
import {
  createRecordingSession,
  type RecordingSessionOptions,
  type RecordingSessionState,
} from "../record/session.js";

export interface UseRecorderResult extends RecordingSessionState {
  /** Opens the microphone and starts. Call from a click or tap. */
  start(): Promise<void>;
  pause(): void;
  resume(): void;
  stop(): Promise<Recording | null>;
  cancel(): void;
}

/**
 * Record from the microphone in a component.
 * Option changes (like `deviceId`) apply on the next `start`.
 * The microphone is released on stop and on unmount.
 */
export function useRecorder(options: RecordingSessionOptions = {}): UseRecorderResult {
  const latest = useRef(options);
  latest.current = options;
  const [session] = useState(() => createRecordingSession(() => latest.current));
  useEffect(() => () => session.dispose(), [session]);
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot);
  return {
    ...state,
    start: session.start,
    pause: session.pause,
    resume: session.resume,
    stop: session.stop,
    cancel: session.cancel,
  };
}
