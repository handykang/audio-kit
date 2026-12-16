const GESTURES = ["pointerdown", "touchend", "keydown", "click"] as const;

/**
 * Resumes a suspended AudioContext on the user's next tap, click or key press.
 * Browsers (iOS Safari above all) keep audio silent until a gesture.
 * Resolves once the context is running. Call the returned promise's
 * `cancel` to stop listening.
 */
export function unlockAudioContext(
  context: AudioContext,
  target: EventTarget = typeof document !== "undefined" ? document : (undefined as never)
): Promise<void> & { cancel: () => void } {
  let cleanup = () => {};
  const promise = new Promise<void>((resolve, reject) => {
    if (context.state === "running") return resolve();
    if (!target) return reject(new TypeError("no document to listen on; pass a target"));
    const handler = () => {
      // A silent one-sample buffer wakes older iOS versions.
      try {
        const buffer = context.createBuffer(1, 1, context.sampleRate);
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(context.destination);
        source.start(0);
      } catch {
        // Not needed where resume() alone is enough.
      }
      context.resume().then(() => {
        if (context.state === "running") {
          cleanup();
          resolve();
        }
      }, reject);
    };
    cleanup = () => {
      for (const type of GESTURES) target.removeEventListener(type, handler, { capture: true });
    };
    for (const type of GESTURES) target.addEventListener(type, handler, { capture: true });
  });
  return Object.assign(promise, { cancel: () => cleanup() });
}
