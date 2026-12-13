'use client';

// `?lane=hub` — the Event Hub's one sending line (`PapicSendLine`) over a plain hub page, with the uploader registered
// the way the hub registers it: a sender, not a camera (`camera: false`). The lab hands it shots of the lab event, and
// `&fake=1&up=…` answers for the server (lab-fakes.ts): `hang` → "Sending 1 of 2" · `ok` → "All saved" · `fail` → the
// stuck words with Try again. Nothing reaches a real bucket or database.

import './lab-fakes';
import { useEffect } from 'react';
import { PapicSendLine } from '@/app/papic/_components/papic-send-line';
import { papicUploader, saveShot } from '@/lib/papic-upload/browser';
import { newClientCaptureId } from '@/lib/papic-client-capture-id';
import { LAB_EVENT_ID } from './lab-camera';

async function labPhoto(): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 480;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgb(122 31 43)';
  g.fillRect(0, 0, 640, 480);
  return await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.85));
}

export function LabHubLine({ shots }: { shots: number }) {
  useEffect(() => {
    const u = papicUploader();
    // The walk's probes reach the real uploader through this (lab only), as on the camera lab.
    (window as unknown as { __lab?: unknown }).__lab = { papicUploader };
    const off = u.register({ lane: 'guest', eventId: LAB_EVENT_ID, ownerTag: 'lab-guest', camera: false });
    void (async () => {
      for (let i = 0; i < shots; i++) {
        await saveShot({ id: newClientCaptureId(), lane: 'guest', eventId: LAB_EVENT_ID, media: 'photo', capturedAtMs: Date.now(), primary: await labPhoto(), ownerTag: 'lab-guest' });
      }
      u.wake();
    })();
    return off;
  }, [shots]);
  return (
    <div className="min-h-dvh bg-page px-4 py-6 text-ink">
      <p className="text-sn-2xl font-semibold">Lab Event</p>
      <p className="text-sn-md text-ink/60">The Event Hub, with this phone&rsquo;s shots still to send.</p>
      <PapicSendLine eventId={LAB_EVENT_ID} />
    </div>
  );
}
