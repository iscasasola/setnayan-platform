'use client';

import { useState } from 'react';
import { Camera, ChevronRight, ScanFace } from 'lucide-react';
import { DayOfFaceEnroll } from './day-of-face-enroll';
import { recordFaceTaggingWish } from '@/app/papic/face-enroll-actions';
import type { PapicFaceMode } from '@/lib/papic-face-mode';
import type { FaceTaggingWish } from '@/lib/face-tagging-wish';
import {
  SELFIE_UPDATE_KEEPS_BOTH,
  SELFIE_UPDATE_NO,
  SELFIE_UPDATE_PROMPT,
  SELFIE_UPDATE_YES,
} from '@/lib/face-selfie-update';

/**
 * ME → "FACE TAGGING" — the row from the approved design
 * (`prototypes/face_registration_2026-09-30_fable.html`, frame D):
 *
 *   · On  → "On · erased after the event"; tap → Retake selfie · Turn off;
 *   · Off, on the day → "Off" ; tap → the face screen;
 *   · before the day, after a Yes → "Selfie on the day", nothing to tap;
 *   · no Papic / face tagging off → the parent does not mount it at all
 *     (frame F — the guest never learns the feature exists).
 *
 * "Turn off" is the guest's own withdrawal — `withdrawFaceConsent`, the same
 * erasure as "Delete my face data" — handed in already bound. +0 actions.
 *
 * 📸 "LOOKING DIFFERENT TODAY?" (owner 13 Dec 2026, lib/face-selfie-update.ts): on the first event day a guest with
 * an early selfie sees one card on top of the row — "Update selfie" opens the face screen and ADDS the event-day
 * reference (the early one is kept); "Not now" closes it. Either is the answer, stored by `recordFaceTaggingWish`
 * so it never shows again. The loader decides whether it shows (`selfieUpdatePromptShows`); this only draws it.
 */
export function FaceTaggingRow({
  on,
  open,
  selfies = 0,
  updatePrompt = false,
  faceMode,
  wish,
  turnOff,
}: {
  /** The guest holds a face-tagging selfie. */
  on: boolean;
  /** The face screen may open now (askable + the day's capture window). */
  open: boolean;
  /** Live selfies held: an early and an event-day one at most. */
  selfies?: number;
  /** Show the one-time "Update your selfie" card (`selfieUpdatePromptShows`, decided by the loader). */
  updatePrompt?: boolean;
  faceMode: PapicFaceMode;
  wish: FaceTaggingWish;
  /** `withdrawFaceConsent`, bound to this event and guest. */
  turnOff: (formData: FormData) => Promise<void>;
}) {
  const [camera, setCamera] = useState(false);
  const [menu, setMenu] = useState(false);
  // The prompt goes the moment it is answered; a failed save says so and keeps it, with Try again.
  const [answered, setAnswered] = useState(false);
  const [answering, setAnswering] = useState(false);
  const [answerFailed, setAnswerFailed] = useState(false);
  const answerPrompt = async (update: boolean) => {
    setAnswering(true);
    setAnswerFailed(false);
    // "Update selfie" opens the face screen at once; the answer is stored alongside, so a guest who closes the camera
    // is not asked again (they can still Retake from the row).
    if (update) setCamera(true);
    try {
      const res = await recordFaceTaggingWish(true, true);
      if (res.ok || update) setAnswered(true);
      else setAnswerFailed(true);
    } catch {
      if (update) setAnswered(true);
      else setAnswerFailed(true);
    } finally {
      setAnswering(false);
    }
  };

  // A stored "No thanks" is never offered again here (never nagged); a Yes
  // before the day sees when; on the day the row opens the face screen.
  if (!on && (wish === false || (!open && wish !== true))) return null;

  const status = on ? (
    <>
      <span className="font-medium text-emerald-700">On</span>
      {selfies >= 2 ? ' · two selfies' : ''} · erased after the event
    </>
  ) : open ? (
    'Off'
  ) : (
    'Selfie on the day'
  );
  const tappable = on || open;

  return (
    /* 🃏 A SECTION OF ITS OWN: on Me it is one of the Hub's scene cards (`guest-me.tsx`, `.sn-hub-cards > section`),
       so the card gives the paper and the edge — the row draws no rules or gutter of its own (guest_page_fixes_2_4). */
    <section data-face-tagging-row="">
      {on && open && updatePrompt && !answered ? (
        <div data-selfie-update-prompt="" className="mb-3 border-b border-ink/10 pb-3">
          <p className="text-sm text-ink">{SELFIE_UPDATE_PROMPT}</p>
          <p className="mt-1 text-xs text-ink/70">{SELFIE_UPDATE_KEEPS_BOTH}</p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={answering}
              onClick={() => void answerPrompt(true)}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-ink px-4 text-sm font-medium text-cream"
            >
              <Camera aria-hidden className="h-4 w-4" strokeWidth={1.75} />
              {SELFIE_UPDATE_YES}
            </button>
            <button
              type="button"
              disabled={answering}
              onClick={() => void answerPrompt(false)}
              className="min-h-11 flex-1 rounded-full bg-ink/[0.06] px-4 text-sm font-medium text-ink"
            >
              {SELFIE_UPDATE_NO}
            </button>
          </div>
          {answerFailed ? (
            <p role="alert" className="mt-2 text-xs text-ink">
              Couldn&rsquo;t save your answer.{' '}
              <button type="button" onClick={() => void answerPrompt(false)} className="font-medium underline underline-offset-2">
                Try again
              </button>
            </p>
          ) : null}
        </div>
      ) : null}
      <button
        type="button"
        disabled={!tappable}
        onClick={() => (on ? setMenu((m) => !m) : setCamera(true))}
        className="flex min-h-14 w-full items-center gap-3 text-left"
      >
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink/[0.06]">
          <ScanFace aria-hidden className="h-4 w-4 text-ink/70" strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-ink/70">Face tagging</span>
          <span className="block text-sm text-ink">{status}</span>
        </span>
        {tappable ? <ChevronRight aria-hidden className="h-4 w-4 text-ink/70" strokeWidth={1.75} /> : null}
      </button>
      {on && menu ? (
        <div className="mt-3 flex gap-2 border-t border-ink/10 pt-3">
          {open ? (
            <button
              type="button"
              onClick={() => {
                setMenu(false);
                setCamera(true);
              }}
              className="min-h-11 flex-1 rounded-full bg-ink px-4 text-sm font-medium text-cream"
            >
              Retake selfie
            </button>
          ) : null}
          <form data-needs-internet="" action={turnOff} className="flex-1">
            <button type="submit" className="min-h-11 w-full rounded-full bg-ink/[0.06] px-4 text-sm font-medium text-ink">
              Turn off
            </button>
          </form>
        </div>
      ) : null}
      {camera ? (
        <DayOfFaceEnroll
          context={updatePrompt && answered ? 'selfie_update' : 'me'}
          faceMode={faceMode}
          wish={wish}
          onSkip={() => setCamera(false)}
          // ⚡ `enrollGuestFace` revalidates the guest's pages: the page behind was redrawn by the save's own answer.
          onDone={() => setCamera(false)}
        />
      ) : null}
    </section>
  );
}
