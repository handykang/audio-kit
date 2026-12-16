/**
 * Formats tried in order when none is given. Chrome, Edge and Firefox record
 * WebM/Opus; Safari records MP4/AAC.
 */
export const DEFAULT_RECORDING_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4;codecs=mp4a.40.2",
  "audio/mp4",
  "audio/ogg;codecs=opus",
] as const;

/** First type MediaRecorder supports here, or undefined to let the browser pick. */
export function pickRecordingType(prefer: readonly string[] = DEFAULT_RECORDING_TYPES): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return undefined;
  }
  return prefer.find((type) => MediaRecorder.isTypeSupported(type));
}

/** File extension for a recording type, for naming downloads. */
export function extensionForType(mimeType: string): string {
  const base = mimeType.split(";")[0].trim().toLowerCase();
  switch (base) {
    case "audio/webm":
      return "webm";
    case "audio/mp4":
    case "audio/x-m4a":
    case "audio/aac":
      return "m4a";
    case "audio/ogg":
      return "ogg";
    case "audio/wav":
    case "audio/wave":
    case "audio/x-wav":
      return "wav";
    case "audio/mpeg":
      return "mp3";
    default:
      return "bin";
  }
}
