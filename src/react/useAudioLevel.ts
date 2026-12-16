import { useEffect, useState } from "react";
import { createLevelMeter, type LevelMeterOptions, type LiveLevel } from "../record/levelMeter.js";

/** Live input level of a stream, or null while there is no stream. */
export function useAudioLevel(
  stream: MediaStream | null | undefined,
  options: LevelMeterOptions = {}
): LiveLevel | null {
  const [level, setLevel] = useState<LiveLevel | null>(null);
  const { context, fftSize } = options;
  useEffect(() => {
    if (!stream) {
      setLevel(null);
      return;
    }
    const meter = createLevelMeter(stream, { context, fftSize });
    const off = meter.subscribe(() => setLevel(meter.getSnapshot()));
    return () => {
      off();
      meter.stop();
      setLevel(null);
    };
  }, [stream, context, fftSize]);
  return level;
}
