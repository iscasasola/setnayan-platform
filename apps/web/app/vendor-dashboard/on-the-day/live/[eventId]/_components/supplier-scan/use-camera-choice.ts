'use client';

/**
 * 📷 CHOOSE CAMERA, the state (owner 30 Dec 2026). On a COMPUTER only: a phone keeps opening its back camera. `wanted`
 * goes into `useLiveQrScan`, which opens it; `watch` reads what the browser really opened.
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { deviceOs } from '@/lib/apple-device';
import { cameraDevices, cameraGoneWords, rememberCamera, rememberedCamera, type CameraDevice } from '@/lib/camera-choice';

export type CameraChoice = {
  /** Offered with two or more cameras on a computer (and it stays while a camera that went away is being said). */
  cameras: CameraDevice[];
  current: string | null;
  gone: { title: string; line: string } | null;
  mac: boolean;
  pick: (id: string) => void;
};

export function useCameraChoice() {
  const [os, setOs] = useState<'mac' | 'other' | null>(null);
  const [all, setAll] = useState<CameraDevice[]>([]);
  const [current, setCurrent] = useState<string | null>(null);
  const [gone, setGone] = useState<string | null>(null);
  const wanted = useRef<CameraDevice | null>(null);

  useEffect(() => {
    const on = deviceOs(navigator.userAgent, navigator.maxTouchPoints);
    if (on === 'mac') setOs('mac');
    else if (on === 'windows' || on === 'desktop') setOs('other');
  }, []);

  /** A fresh open of the scanner starts from this computer's last choice. */
  const begin = useCallback(() => {
    setGone(null);
    wanted.current = os ? rememberedCamera() : null;
  }, [os]);
  const wantedId = useCallback(() => wanted.current?.id ?? null, []);
  /** The chosen camera is not there. It stays remembered for next time, but this session never jumps back by itself. */
  const onGone = useCallback(() => {
    setGone(wanted.current?.label ?? null);
    wanted.current = null;
  }, []);
  const choose = useCallback((id: string, cameras: CameraDevice[]) => {
    const camera = cameras.find((c) => c.id === id);
    if (!camera) return false;
    wanted.current = camera;
    rememberCamera(camera);
    setGone(null);
    return true;
  }, []);

  const now = all.find((c) => c.id === current)?.label ?? null;
  return {
    begin,
    wantedId,
    onGone,
    choose,
    watching: os !== null,
    setAll,
    setCurrent,
    view: { cameras: os && (all.length > 1 || gone) ? all : [], current, gone: gone ? cameraGoneWords(gone, now) : null, mac: os === 'mac' },
  };
}

/** Names are readable once a camera is open; a camera that comes or goes refreshes the list. */
export function useWatchCameras({ watching, setAll, setCurrent }: ReturnType<typeof useCameraChoice>, scanning: boolean, videoRef: RefObject<HTMLVideoElement | null>) {
  useEffect(() => {
    const media = navigator.mediaDevices;
    if (!scanning || !watching || !media?.enumerateDevices) return;
    let live = true;
    const read = async () => {
      try {
        const found = cameraDevices(await media.enumerateDevices());
        if (!live) return;
        setAll(found);
        const stream = videoRef.current?.srcObject;
        setCurrent(stream instanceof MediaStream ? (stream.getVideoTracks()[0]?.getSettings().deviceId ?? null) : null);
      } catch {
        // No list: the scanner stays as it was, with no button.
      }
    };
    void read();
    media.addEventListener?.('devicechange', read);
    return () => {
      live = false;
      media.removeEventListener?.('devicechange', read);
    };
  }, [watching, setAll, setCurrent, scanning, videoRef]);
}
