/**
 * lib/guest-invited-model.ts — THE "INVITED TO" FILTER'S MODEL, PER EVENT, MIRRORING THE GUEST CARD (owner 30 Nov 2026,
 * approved drawing v4 frame 3: "Reception · 61 going · 27 not replied").
 *
 * The guest card (`CardInvitedTo` and its chapter Pick) draws ONE of two models by the event:
 *   · the event has chapters ON ITS INVITATION → the chapter model: the options are the event's chapters; a guest is
 *     invited to a chapter unless a `guest_chapter_not_invited` row says otherwise (`guestInvitedTo`); their answer is a
 *     `guest_chapter_replies` row;
 *   · otherwise → the five fixed words of `guests.invited_to_blocks` (`lib/guest-invited-to.ts`), answered by the
 *     guest's overall RSVP.
 * The Guests filter reads the SAME model so the card and the filter cannot disagree on who is invited to what.
 * Pure: no React, no I/O. 🔒 lib/the-filter-and-the-card-agree.test.ts
 */
import { formatCount } from '@/lib/format-number';
import { INVITED_TO_BLOCKS, INVITED_TO_LABELS } from '@/lib/guests';
import { invitedToMatches, isInvitedToBlock, type InvitedToGuest } from '@/lib/guest-invited-to';

export type InvitedModel =
  | { kind: 'five' }
  | {
      kind: 'chapters';
      chapters: { block_id: string; label: string }[];
      /** guest_id → the chapter ids they were taken off (`guest_chapter_not_invited`). */
      notInvited: Record<string, string[]>;
      /** guest_id → chapter id → attending (`guest_chapter_replies`). No entry = not replied to that chapter. */
      replies: Record<string, Record<string, boolean>>;
    };

export const FIVE_WORD_MODEL: InvitedModel = { kind: 'five' };

export type InvitedGuest = InvitedToGuest & { guest_id: string; rsvp_status: string };

/** The dropdown's parts: the event's chapters, else the five words (Rehearsal dinner included, as the card has it). */
export function invitedOptions(model: InvitedModel): { key: string; label: string }[] {
  return model.kind === 'chapters'
    ? model.chapters.map((c) => ({ key: c.block_id, label: c.label }))
    : INVITED_TO_BLOCKS.map((b) => ({ key: b, label: INVITED_TO_LABELS[b] }));
}

/** A picked key only counts when it is one of THIS event's parts (a stale address never filters by a part that is gone). */
export function resolveInvitedKey(model: InvitedModel, key: string | null | undefined): string | null {
  if (!key) return null;
  return invitedOptions(model).some((o) => o.key === key) ? key : null;
}

/** Is this guest invited to the part? `null` = every part. */
export function invitedKeyMatches(g: InvitedGuest, key: string | null, model: InvitedModel): boolean {
  if (key == null) return true;
  if (model.kind === 'chapters') return !(model.notInvited[g.guest_id] ?? []).includes(key);
  return isInvitedToBlock(key) && invitedToMatches(g, key);
}

export type InvitedTally = { invited: number; going: number; notReplied: number };

/**
 * The people a part holds: invited · going (answered yes to THIS part — chapters; said yes overall — five words) ·
 * not replied (invited, no answer yet, and not a no). A guest who has not replied counts as invited.
 */
export function invitedTally(guests: readonly InvitedGuest[], key: string | null, model: InvitedModel): InvitedTally {
  let invited = 0;
  let going = 0;
  let notReplied = 0;
  for (const g of guests) {
    if (!invitedKeyMatches(g, key, model)) continue;
    invited += 1;
    const answer = model.kind === 'chapters' && key != null ? model.replies[g.guest_id]?.[key] : undefined;
    if (model.kind === 'chapters' && key != null) {
      if (answer === true) going += 1;
      else if (answer === undefined && g.rsvp_status !== 'declined') notReplied += 1;
    } else if (g.rsvp_status === 'attending') going += 1;
    else if (g.rsvp_status !== 'declined') notReplied += 1;
  }
  return { invited, going, notReplied };
}

/** "61 going · 27 not replied"; the whole list reads "96 invited". */
export function invitedTallyLine(t: InvitedTally, key: string | null): string {
  return key == null ? `${formatCount(t.invited)} invited` : `${formatCount(t.going)} going · ${formatCount(t.notReplied)} not replied`;
}
