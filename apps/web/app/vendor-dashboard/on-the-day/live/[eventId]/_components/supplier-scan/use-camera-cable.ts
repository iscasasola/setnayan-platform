'use client';

import { useEffect, useRef, useState } from 'react';
import { cameraCable, type CableCamera, type CablePhoto, type CameraCable } from '@/lib/camera-cable';

const NONE: CableCamera = { state: 'none', name: '' };

/**
 * 📷 The camera on the cable while the scanner's camera is open. `hear` is told of every photo; `on` false lets the camera
 * go. Null cable = this phone's app cannot read one.
 */
export function useCameraCable({ on, hear }: { on: boolean; hear: (cable: CameraCable, p: CablePhoto) => void }) {
  const [camera, setCamera] = useState<CableCamera>(NONE);
  const [cable, setCable] = useState<CameraCable | null>(null);
  const ear = useRef(hear);
  ear.current = hear;
  useEffect(() => setCable(cameraCable()), []);
  useEffect(() => {
    if (!on || !cable) return;
    const stop = cable.start({ camera: setCamera, photo: (p) => ear.current(cable, p) });
    return () => {
      stop();
      setCamera(NONE);
    };
  }, [on, cable]);
  return { can: cable !== null, camera, connected: camera.state === 'ready', report: () => cable?.report() ?? Promise.resolve('') };
}
