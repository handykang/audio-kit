import { useEffect, useState } from "react";
import { listInputDevices, watchInputDevices, type InputDevice } from "../record/devices.js";

export interface UseInputDevicesResult {
  devices: InputDevice[];
  error: unknown;
  /** Lists again; pass true to ask for permission so labels are filled in. */
  refresh(requestPermission?: boolean): Promise<void>;
}

/** The microphones on this device, kept up to date as they are plugged in or out. */
export function useInputDevices(): UseInputDevicesResult {
  const [devices, setDevices] = useState<InputDevice[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [refresh] = useState(() => async (requestPermission = false) => {
    try {
      setDevices(await listInputDevices({ requestPermission }));
      setError(null);
    } catch (e) {
      setError(e);
    }
  });
  useEffect(() => {
    let off = () => {};
    try {
      off = watchInputDevices(setDevices);
    } catch (e) {
      setError(e);
      return;
    }
    void refresh();
    return off;
  }, [refresh]);
  return { devices, error, refresh };
}
