/** Values of navigator.audioSession.type (Safari 16.4+). */
export type AudioSessionType =
  | "auto"
  | "playback"
  | "transient"
  | "transient-solo"
  | "ambient"
  | "play-and-record";

interface AudioSessionLike {
  type: AudioSessionType;
}

/**
 * Tells iOS Safari how the page uses audio, for example "play-and-record"
 * while recording so playback keeps working, or "playback" so audio plays
 * with the silent switch on. Returns false where the API does not exist
 * (every browser but Safari, today), so it is safe to call everywhere.
 */
export function setAudioSessionType(type: AudioSessionType): boolean {
  const session = getSession();
  if (!session) return false;
  session.type = type;
  return true;
}

/** The current type, or undefined where the API does not exist. */
export function getAudioSessionType(): AudioSessionType | undefined {
  return getSession()?.type;
}

function getSession(): AudioSessionLike | undefined {
  if (typeof navigator === "undefined") return undefined;
  return (navigator as Navigator & { audioSession?: AudioSessionLike }).audioSession;
}
