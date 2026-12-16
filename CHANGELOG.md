# Changelog

## 0.1.0

Renamed from `handy-audio-utils` to `@handykang/audio-kit`. See [docs/migration.md](./docs/migration.md).

### Added

- PCM core at the package root: `createPcm`, `slice`, `splitAt`, `splitByDuration`, `concat`, `mix`, `toMono`, `reverse`, `gain`, `normalize`, `fadeIn`, `fadeOut`, `getPeaks`, `measureLevel`, `detectSilence`, `trimSilence`, `resample`.
- `/wav`: `encodeWav`, `encodeWavBuffer` (16, 24 and 32-bit float) and `decodeWav` (PCM, float and extensible headers).
- `/web`: `decode`, `decodeToPcm`, `fromAudioBuffer`, `toAudioBuffer`, `resampleWithContext`, `unlockAudioContext`.
- `/record`: `createRecorder` (MediaRecorder), `createPcmRecorder` (AudioWorklet), `createRecordingSession`, `createLevelMeter`, `listInputDevices`, `watchInputDevices`, `pickRecordingType`, `setAudioSessionType`.
- `/react`: `useRecorder`, `useAudioLevel`, `useInputDevices`.

### Changed

- ESM only, one file per module, `"sideEffects": false`. The UMD and CommonJS builds are gone.
- The three 0.0.x functions moved to `/web` and are deprecated. They will be removed in 0.2.

### Fixed

- `splitAudioBufferByDuration` no longer throws "offset is out of bounds" for durations like 0.1234 s, and no longer drops samples.
