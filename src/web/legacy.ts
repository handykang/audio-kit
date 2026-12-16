// Old handy-audio-utils functions, kept so existing code keeps working.
// They now run on the PCM core. Each is deprecated and will be removed in 0.2.
import { gain } from "../core/gain.js";
import { splitAt, splitByDuration } from "../core/edit.js";
import { fromAudioBuffer, toAudioBuffer } from "./audioBuffer.js";

/**
 * @deprecated Use `gain(pcm, { ratio })` from the root entry with
 * `fromAudioBuffer` / `toAudioBuffer`.
 */
export function adjustAudioBufferVolume(audioBuffer: AudioBuffer, ratio: number): AudioBuffer {
  if (!audioBuffer) throw new Error("AudioBuffer is required");
  if (!(ratio >= 0 && ratio <= 1)) throw new Error("Volume ratio must be between 0 and 1");
  return toAudioBuffer(gain(fromAudioBuffer(audioBuffer), { ratio }));
}

const MIN_SPLIT_DURATION = 0.1;

/**
 * @deprecated Use `splitByDuration(pcm, seconds)`, which is synchronous.
 * Since 0.1 the piece length is rounded to whole samples, which fixes the
 * crash with durations like 0.1234 s.
 */
export async function splitAudioBufferByDuration(
  audioBuffer: AudioBuffer,
  splitTime: number
): Promise<AudioBuffer[]> {
  if (!audioBuffer) throw new Error("AudioBuffer is required");
  if (!(splitTime >= MIN_SPLIT_DURATION)) {
    throw new Error(`Split time must be at least ${MIN_SPLIT_DURATION} seconds`);
  }
  if (Math.round(splitTime * audioBuffer.sampleRate) > audioBuffer.length) {
    throw new Error("Split time is greater than the total duration of the audio buffer");
  }
  return splitByDuration(fromAudioBuffer(audioBuffer), splitTime).map((pcm) =>
    toAudioBuffer(pcm)
  );
}

const MIN_GAP = 0.001;

/**
 * @deprecated Use `splitAt(pcm, times)`, which is synchronous.
 * Since 0.1 a point closer than 1 ms to the previous one is ignored instead
 * of dropping the samples between them, so no audio is lost.
 */
export async function splitAudioBufferAtTimePoints(
  audioBuffer: AudioBuffer,
  timePoints: number[]
): Promise<AudioBuffer[]> {
  if (!audioBuffer) throw new Error("AudioBuffer is required");
  if (!Array.isArray(timePoints)) throw new Error("timePoints must be an array");
  if (timePoints.length === 0) return [audioBuffer];
  const { duration } = audioBuffer;
  const sorted = [...timePoints].sort((a, b) => a - b);
  for (const point of sorted) {
    if (point < 0) throw new Error("Time points must be positive");
    if (point > duration) {
      throw new Error(`Time point ${point} exceeds audio duration ${duration}`);
    }
  }
  const kept: number[] = [];
  let previous = 0;
  for (const point of sorted) {
    if (point - previous >= MIN_GAP && duration - point >= MIN_GAP) {
      kept.push(point);
      previous = point;
    }
  }
  return splitAt(fromAudioBuffer(audioBuffer), kept).map((pcm) => toAudioBuffer(pcm));
}
