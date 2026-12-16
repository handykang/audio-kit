# Recording in the browser

## Which recorder

- **`createRecorder`** uses MediaRecorder. Files are small (Opus or AAC), and it is the right choice for voice notes and uploads. The format depends on the browser: Chrome, Edge and Firefox give `audio/webm;codecs=opus`, Safari gives `audio/mp4`. Read `mimeType` from the result, and use `extensionForType` for file names.
- **`createPcmRecorder`** uses an AudioWorklet and returns raw `Pcm`. Use it for WAV export, editing right after recording, or speech-to-text. It returns samples at the context's rate (often 48 kHz); run `resample(pcm, 16000)` for most speech models.
- **`createRecordingSession`** (and `useRecorder` in React) wraps `createRecorder` with a level meter and opens and closes the microphone for you.

## Things that trip people up

- **Permission prompts need a user action.** Call `createRecorder`, `createPcmRecorder` or `session.start()` from a click or tap.
- **HTTPS only.** `navigator.mediaDevices` and AudioWorklet need HTTPS or `localhost`.
- **Device labels are empty** until the user has allowed the microphone once. Pass `{ requestPermission: true }` to `listInputDevices`.
- **iOS Safari keeps audio silent until a gesture.** `unlockAudioContext(context)` from `/web` resumes a context on the next tap. While recording, `setAudioSessionType("play-and-record")` keeps playback working; it does nothing outside Safari.
- **Content-Security-Policy.** `createPcmRecorder` loads its worklet from a `blob:` URL. If your CSP blocks that, serve the `PCM_RECORDER_WORKLET` string as a file and pass its URL as `workletUrl`.
- **Release the microphone.** Call `release()` (or `stop()` on a session) when done, or the browser keeps showing the recording indicator.
