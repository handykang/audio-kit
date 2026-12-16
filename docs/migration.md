# Upgrading from 0.0.x

## New package name

The package was renamed from `handy-audio-utils` to `@handykang/audio-kit` in 0.1.0. Swap the dependency and update import paths:

```bash
pnpm remove handy-audio-utils
pnpm add @handykang/audio-kit
```

`handy-audio-utils` stays on npm at 0.0.5 and gets no more releases.

## Moved functions

0.0.x exported three functions from the package root. In 0.1 the root holds the PCM core, and the old functions moved to `@handykang/audio-kit/web` as deprecated wrappers. They will be removed in 0.2.

| 0.0.x | 0.1 |
| --- | --- |
| `adjustAudioBufferVolume(buffer, 0.5)` | `gain(pcm, { ratio: 0.5 })` or `gain(pcm, { db: -6 })` |
| `await splitAudioBufferByDuration(buffer, 10)` | `splitByDuration(pcm, 10)` (synchronous) |
| `await splitAudioBufferAtTimePoints(buffer, [2, 5])` | `splitAt(pcm, [2, 5])` (synchronous) |

Convert at the edges with `fromAudioBuffer` and `toAudioBuffer` from `/web`:

```ts
import { fromAudioBuffer, toAudioBuffer } from "@handykang/audio-kit/web";
import { gain } from "@handykang/audio-kit";

const quieter = toAudioBuffer(gain(fromAudioBuffer(buffer), { ratio: 0.5 }));
```

## Behaviour changes

- `splitAudioBufferByDuration` no longer crashes when the duration is not a whole number of samples (for example 0.1234 s at 44.1 kHz). Piece lengths are rounded to whole samples.
- `splitAudioBufferAtTimePoints` used to drop the samples between two points closer than 1 ms. It now ignores the second point instead, so no audio is lost.
- `gain` accepts ratios above 1 and decibels. The old function stays limited to 0..1.
- The package is ESM only. The UMD/CommonJS build is gone.
