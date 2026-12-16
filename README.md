# audio-kit

<div align="center">
  <img src="./public/logo.png" alt="audio-kit logo" width="150" />
</div>

<div align="center">
  <a href="https://www.npmjs.com/package/@handykang/audio-kit">
    <img src="https://img.shields.io/npm/v/@handykang/audio-kit.svg" alt="npm version" />
  </a>
  <a href="https://bundlephobia.com/package/@handykang/audio-kit">
    <img src="https://img.shields.io/bundlephobia/minzip/@handykang/audio-kit" alt="bundle size" />
  </a>
  <a href="https://github.com/handykang/audio-kit/actions">
    <img src="https://img.shields.io/endpoint?url=https://gist.githubusercontent.com/gyeongseokKang/dbb8025d3d6b67d74782a2b5db994ce9/raw/coverage.json" alt="Test Coverage" />
  </a>
</div>

Small, tree-shakable audio utilities for the browser: edit, analyse, encode and record audio. Formerly `handy-audio-utils`. From 0.1.0 it is published as `@handykang/audio-kit`.

- **Plain data.** Audio is `{ sampleRate, channels: Float32Array[] }` (`Pcm`). The core needs no `AudioContext`, so it runs in workers and Node too.
- **Pay for what you import.** ESM only, one file per module, `"sideEffects": false`, and separate entries for the browser-only parts.
- **No dependencies.** React is optional and only used by `/react`.

## Installation

```bash
pnpm add @handykang/audio-kit
```

## Entries

| Import | What it has | Runs in |
| --- | --- | --- |
| `@handykang/audio-kit` | `slice`, `splitAt`, `splitByDuration`, `concat`, `mix`, `toMono`, `reverse`, `gain`, `normalize`, `fadeIn`, `fadeOut`, `getPeaks`, `measureLevel`, `detectSilence`, `trimSilence`, `resample`, `createPcm`, `dbToRatio`, `ratioToDb` | Anywhere |
| `@handykang/audio-kit/wav` | `encodeWav` (Blob), `encodeWavBuffer` (ArrayBuffer), `decodeWav` | Anywhere |
| `@handykang/audio-kit/web` | `decode`, `decodeToPcm`, `fromAudioBuffer`, `toAudioBuffer`, `resampleWithContext`, `unlockAudioContext`, and the deprecated 0.0.x functions | Browser |
| `@handykang/audio-kit/record` | `createRecorder` (MediaRecorder), `createPcmRecorder` (AudioWorklet), `createRecordingSession`, `createLevelMeter`, `listInputDevices`, `watchInputDevices`, `pickRecordingType`, `setAudioSessionType` | Browser |
| `@handykang/audio-kit/react` | `useRecorder`, `useAudioLevel`, `useInputDevices` | React 18+ |

## Edit and analyse

```ts
import { decodeToPcm, toAudioBuffer } from "@handykang/audio-kit/web";
import { gain, getPeaks, normalize, splitAt, trimSilence } from "@handykang/audio-kit";
import { encodeWav } from "@handykang/audio-kit/wav";

const pcm = await decodeToPcm(file);                       // File, Blob or ArrayBuffer
const clean = normalize(trimSilence(pcm, { thresholdDb: -50 }), { peakDb: -1 });
const [intro, rest] = splitAt(clean, [3.5]);                // seconds, synchronous
const louder = gain(rest, { db: 6, clip: "limit" });

const { min, max } = getPeaks(louder, { buckets: 800 });    // for drawing a waveform
const wav = encodeWav(louder, { bitDepth: 16 });            // Blob (audio/wav)
const buffer = toAudioBuffer(louder);                       // for playback or wavesurfer.js
```

Browsers decode to the decoding context's sample rate (48 kHz by default here). To keep a WAV file's own rate, use `decodeWav` from `/wav`.

## Record

```ts
import { createRecorder, listInputDevices } from "@handykang/audio-kit/record";

const [mic] = await listInputDevices({ requestPermission: true });
const recorder = await createRecorder({ deviceId: mic.deviceId }); // call from a click
recorder.start();
// ...
const recording = await recorder.stop();   // { blob, mimeType, duration }: WebM/Opus, or MP4/AAC on Safari
const pcm = await recording.toPcm();         // when you need the samples
recorder.release();                          // turns the microphone off
```

`createPcmRecorder` records raw samples with an AudioWorklet instead, which gives the same result on every browser and suits WAV export and speech-to-text. See [docs/recording.md](./docs/recording.md) for browser notes.

### React

```tsx
import { useRecorder } from "@handykang/audio-kit/react";

function RecordButton() {
  const { status, duration, level, result, start, stop } = useRecorder();
  return status === "recording" ? (
    <button onClick={stop}>Stop {duration.toFixed(1)}s ({level?.db.toFixed(0)} dB)</button>
  ) : (
    <>
      <button onClick={start}>Record</button>
      {result && <audio controls src={URL.createObjectURL(result.blob)} />}
    </>
  );
}
```

## Upgrading from 0.0.x

The three original functions still work from `@handykang/audio-kit/web` and will be removed in 0.2. See [docs/migration.md](./docs/migration.md).

## License

MIT. See [LICENSE](./LICENSE).
