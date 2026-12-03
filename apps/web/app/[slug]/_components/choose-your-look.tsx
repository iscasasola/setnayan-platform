'use client';

/**
 * 🪑👗 CHOOSE YOUR LOOK — the guest's door to their look in the seat plan (seat plan step E, approved drawing v8:
 * the guest card's "Choose your look"). Drawn on Invitation › Me under What to wear, for a guest on the list, from
 * their own Event Hub link: no login.
 *
 * It shows their look in words, and opens the look sheet (`SeatLookSheet`). Save look hands the pick to
 * `saveMySeatLook`, which takes the guest from their session and narrows the pick to their role's dress code; the
 * line here shows what was SAVED (the server's answer), never the draft. A failure keeps the sheet open with the
 * reason, and Save look is the Try again.
 *
 * The sheet carries the 3D preview, so it is loaded only when the guest first taps the door (the page's bundle stays
 * as it was for everyone who never does).
 */
import { useState, useTransition } from 'react';
import dynamic from 'next/dynamic';
import { Shirt } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { seatLookWords, type SeatDressCode, type SeatLook } from '@/lib/seat-plan-look';
import { saveMySeatLook } from '../actions';

const SeatLookSheet = dynamic(() => import('./seat-look-sheet').then((m) => m.SeatLookSheet), { ssr: false });

export function ChooseYourLook({
  eventId,
  look: savedLook,
  code,
  codeLabel,
}: {
  eventId: string;
  /** Their saved look, or their role's default until they pick (`seatLookOf`). */
  look: SeatLook;
  code: SeatDressCode | null;
  codeLabel: string | null;
}) {
  const [look, setLook] = useState(savedLook);
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();

  const save = (picked: SeatLook) =>
    start(async () => {
      setError(null);
      const res = await saveMySeatLook(eventId, picked);
      if (!res.ok) {
        setError(res.message);
        return;
      }
      setLook(res.look);
      setOpen(false);
    });

  return (
    <section className="space-y-3" data-me-part="look">
      <p className="pahina-eyebrow">
        <span>Your look in the seat plan</span>
      </p>
      <p className="font-pahina text-xl font-light leading-snug text-ink" data-seat-look-words="" aria-live="polite">
        {seatLookWords(look)}
      </p>
      <ActionButton
        tone="neutral"
        icon={Shirt}
        label={look.picked ? 'Change your look' : 'Choose your look'}
        onClick={() => {
          setError(null);
          setMounted(true);
          setOpen(true);
        }}
      />
      {mounted ? (
        <SeatLookSheet
          open={open}
          look={look}
          code={code}
          codeLabel={codeLabel}
          saving={saving}
          error={error}
          onCancel={() => setOpen(false)}
          onSave={save}
        />
      ) : null}
    </section>
  );
}
