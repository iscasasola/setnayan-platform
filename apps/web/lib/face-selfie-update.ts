/**
 * face-selfie-update.ts — "LOOKING DIFFERENT TODAY?" THE ONE EVENT-DAY SELFIE UPDATE.
 *
 * ⚖ Owner, 13 Dec 2026 (DECISION_LOG): *"Build the Update your selfie prompt."* On the event day, a guest who
 * registered a face-tagging selfie BEFORE the event day gets ONE gentle, optional prompt. It is never forced and never
 * repeated after an answer. BOTH selfies are kept (the early one and the event-day one) and photos are matched against
 * both. Both are erased at the same moment as today: Papic close (`papicCloseMs`, lib/face-selfie-lifetime.ts) or the
 * guest turning face tagging off.
 *
 * 🔑 ONE LIVE REFERENCE PER SLOT. `guest_face_enrollments.slot` is 'early' (taken before the event's first Manila day)
 * or 'event_day' (taken on any event day). The unique index `guest_face_enrollments_one_live_per_slot` allows one live
 * row per slot, so a Retake replaces only the reference of its own slot: a Retake on the event day replaces the
 * event-day selfie and keeps the early one.
 *
 * Pure, no I/O, isomorphic: the enrol action (`enrollGuestFace`), the Event Hub loader, the Me card and their tests read
 * the same arithmetic and the same words.
 */
import { manilaDate } from '@/lib/papic-window';
import { eventLastDay } from '@/lib/face-data-retention-core';

export type FaceReferenceSlot = 'early' | 'event_day';

/** The event's first Manila day, or null when the event carries no readable date. */
function firstDay(eventDate: string | null | undefined): string | null {
  const m = typeof eventDate === 'string' ? /^(\d{4}-\d{2}-\d{2})/.exec(eventDate.trim()) : null;
  return m?.[1] ?? null;
}

/** Today's Manila calendar day, or null for an unreadable clock. */
function manilaToday(nowMs: number): string | null {
  if (!Number.isFinite(nowMs)) return null;
  return manilaDate(new Date(nowMs).toISOString());
}

/**
 * WHICH SLOT A SELFIE TAKEN NOW FILLS. 'event_day' when today (Manila) is one of the event's days — from its date to
 * its last day — else 'early'. 🔒 An unreadable date is 'early': that is today's behaviour exactly (one reference,
 * replaced by a Retake), so a missing clock can never add a second reference.
 */
export function faceReferenceSlot(input: {
  eventDate: string | null | undefined;
  eventEndDate: string | null | undefined;
  nowMs?: number;
}): FaceReferenceSlot {
  const first = firstDay(input.eventDate);
  const last = eventLastDay(input.eventDate, input.eventEndDate);
  const today = manilaToday(input.nowMs ?? Date.now());
  if (!first || !last || !today) return 'early';
  return today >= first && today <= last ? 'event_day' : 'early';
}

/** Is today (Manila) the event's FIRST day? The prompt is shown on that day only (owner brief: "once, on the first event day"). */
export function isFirstEventDay(eventDate: string | null | undefined, nowMs: number = Date.now()): boolean {
  const first = firstDay(eventDate);
  const today = manilaToday(nowMs);
  return Boolean(first && today && first === today);
}

/**
 * DOES THE "UPDATE YOUR SELFIE" PROMPT SHOW? ALL must hold; any unreadable input is a no (fail toward SILENCE, the
 * day-of catch's posture: of the two ways to be wrong about asking for a face, asking is the worse one).
 *
 *   · face tagging may be asked on this event (`askable`: Papic active, mode_a, not closed) and the face screen can
 *     open now (`faceStepOpen`), because "Update selfie" opens it;
 *   · today is the event's first Manila day;
 *   · the guest holds a live EARLY reference and no event-day one (`liveSlots`; null = the read failed → no);
 *   · the guest has not answered the prompt (`answered`; null = the read failed → no);
 *   · the guest did not say "No thanks" to tagging.
 */
export function selfieUpdatePromptShows(input: {
  askable: boolean;
  faceStepOpen: boolean;
  eventDate: string | null | undefined;
  nowMs?: number;
  liveSlots: readonly FaceReferenceSlot[] | null;
  answered: boolean | null;
  wish: boolean | null | undefined;
}): boolean {
  if (!input.askable || !input.faceStepOpen) return false;
  if (input.wish === false) return false;
  if (input.liveSlots === null || input.answered === null) return false;
  if (input.answered) return false;
  if (!isFirstEventDay(input.eventDate, input.nowMs ?? Date.now())) return false;
  return input.liveSlots.includes('early') && !input.liveSlots.includes('event_day');
}

/** The prompt's words, once, so the card, the lab and the tests cannot drift. */
export const SELFIE_UPDATE_PROMPT = 'Looking different today? Update your selfie for better photo matches.';
export const SELFIE_UPDATE_YES = 'Update selfie';
export const SELFIE_UPDATE_NO = 'Not now';
/** What it costs, said plainly (consent copy, owner 13 Dec 2026): both selfies may be kept until the photos close. */
export const SELFIE_UPDATE_KEEPS_BOTH =
  "We keep both selfies until the event's photos close, then erase them. Turning face tagging off erases both.";
