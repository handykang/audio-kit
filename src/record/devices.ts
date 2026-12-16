export interface InputDevice {
  deviceId: string;
  groupId: string;
  /** Empty until the user has allowed microphone access once. */
  label: string;
}

export interface ListInputDevicesOptions {
  /**
   * Ask for microphone access first so the labels are filled in.
   * Opens the microphone for a moment, so call it from a user action.
   */
  requestPermission?: boolean;
}

/** Lists microphones. */
export async function listInputDevices({ requestPermission = false }: ListInputDevicesOptions = {}): Promise<InputDevice[]> {
  const media = mediaDevices();
  if (requestPermission) {
    const stream = await media.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
  }
  const devices = await media.enumerateDevices();
  return devices
    .filter((device) => device.kind === "audioinput")
    .map(({ deviceId, groupId, label }) => ({ deviceId, groupId, label }));
}

/** Calls `listener` with the new list whenever a microphone is plugged in or out. */
export function watchInputDevices(listener: (devices: InputDevice[]) => void): () => void {
  const media = mediaDevices();
  const onChange = () => {
    listInputDevices().then(listener, () => {});
  };
  media.addEventListener("devicechange", onChange);
  return () => media.removeEventListener("devicechange", onChange);
}

function mediaDevices(): MediaDevices {
  if (typeof navigator === "undefined" || !navigator.mediaDevices) {
    throw new TypeError("navigator.mediaDevices is not available (it needs HTTPS or localhost)");
  }
  return navigator.mediaDevices;
}
