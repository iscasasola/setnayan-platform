/**
 * lib/guest-chapter-parts.ts — WHICH GUEST PARTS A SCHEDULE CHAPTER HOLDS (owner-approved mapping, 30 Nov 2026), so a
 * booked supplier's chapter list can show how many guests that chapter has. Kept apart from `guest-invited-to.ts`
 * because it reads the schedule's words, and the Guests list must not carry the schedule module.
 */
import { DEFAULT_CHAPTER_LABELS } from '@/lib/schedule';
import type { InvitedToBlock } from '@/lib/guests';
import { invitedHeadcount, isInvitedToBlock, type InvitedToGuest } from '@/lib/guest-invited-to';

/**
 * The guest parts a SCHEDULE chapter holds (owner-approved mapping, 30 Nov). Ceremony → Ceremony; the default
 * "Cocktail + Reception" chapter → Cocktails or Reception; a chapter named plain "Reception" (cocktails off) →
 * Reception; After Party → After-party. Prep and any chapter the couple adds hold no guest part → `null`
 * (the count draws "—", never 0). Rehearsal dinner has no chapter.
 */
export function guestPartsOfChapter(c: { name: string; kind?: string | null; guestPart?: string | null }): readonly InvitedToBlock[] | null {
  switch (c.kind) {
    case 'ceremony':
      return ['ceremony'];
    case 'cocktails':
      return ['cocktails', 'reception'];
    case 'reception':
      return c.name === DEFAULT_CHAPTER_LABELS.cocktail_reception ? ['cocktails', 'reception'] : ['reception'];
    case 'after_party':
      return ['after_party'];
    case 'custom':
      // A chapter the couple added: the part the host picked on it (migration 20271370448938), else none (shows —).
      return isInvitedToBlock(c.guestPart) && c.guestPart !== 'rehearsal_dinner' ? [c.guestPart] : null;
    default:
      return null;
  }
}

type CountRow = InvitedToGuest & { rsvp_status: string; entry_source?: string | null; passed_away?: boolean | null; represented_by_guest_id?: string | null };

/**
 * The booked list's chapters with each one's guest count. A chapter with no guest part, or a guest read that did not
 * answer, carries `guestCount: null` / the chapters unchanged — the list draws "—", never 0. `undefined` / `null`
 * (no schedule shared / unread) pass straight through.
 */
export function chaptersWithGuestCounts<C extends { name: string; kind?: string | null; guestPart?: string | null }>(
  schedule: { chapters: C[] } | null | undefined,
  guestRead: { measured: boolean; rows: readonly CountRow[] } | null | undefined,
) {
  if (schedule === undefined) return undefined;
  if (schedule === null) return null;
  if (!guestRead?.measured) return schedule.chapters;
  return schedule.chapters.map((c) => {
    const parts = guestPartsOfChapter(c);
    return { ...c, guestCount: parts ? invitedHeadcount(guestRead.rows, parts) : null };
  });
}
