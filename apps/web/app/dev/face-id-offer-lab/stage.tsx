'use client';

import { useState } from 'react';
import { ScanFace } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { FaceIdOfferSheet } from '@/app/_components/face-id-offer-sheet';
import type { PasskeyApi } from '@/lib/auth/passkey';

/** A stand-in: the device can, the account has none, adding takes a moment and works. Lab only. */
const LAB_API: PasskeyApi = {
  available: async () => true,
  signIn: async () => 'ok',
  add: async () => {
    await new Promise((r) => setTimeout(r, 800));
    return 'ok';
  },
  list: async () => ({ ok: true, items: [] }),
  remove: async () => 'ok',
};

export function FaceIdOfferLabStage() {
  const [round, setRound] = useState(1);
  const [open, setOpen] = useState(true);
  return (
    <main className="mx-auto max-w-md space-y-sn-4 p-sn-4">
      <h1 className="text-sn-xl font-semibold text-ink">Face ID offer lab</h1>
      <p className="text-sn-md text-ink/70">The page a person lands on after signing in. The sheet rises over it.</p>
      <ActionButton
        type="button"
        tone="neutral"
        icon={ScanFace}
        label="Show it again"
        onClick={() => {
          setRound((n) => n + 1);
          setOpen(true);
        }}
      />
      {open ? <FaceIdOfferSheet key={round} api={LAB_API} onDone={() => setOpen(false)} /> : null}
    </main>
  );
}
