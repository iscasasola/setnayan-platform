/**
 * lib/guest-chapter-parts.ts — WHICH GUEST PARTS A SCHEDULE CHAPTER HOLDS (owner-approved mapping, 30 Nov 2026), so a
 * booked supplier's chapter list can show how many guests that chapter has. Kept apart from `guest-invited-to.ts`
 * because it reads the schedule's words, and the Guests list must not carry the schedule module.
 */
import { DEFAULT_CHAPTER_LABELS } from '@/lib/schedule';
import type { InvitedToBlock } from '@/lib/guests';

/**
 * The guest parts a SCHEDULE chapter holds (owner-approved mapping, 30 Nov). Ceremony → Ceremony; the default
 * "Cocktail + Reception" chapter → Cocktails or Reception; a chapter named plain "Reception" (cocktails off) →
 * Reception; After Party → After-party. Prep and any chapter the couple adds hold no guest part → `null`
 * (the count draws "—", never 0). Rehearsal dinner has no chapter.
 */
export function guestPartsOfChapter(c: { name: string; kind?: string | null }): readonly InvitedToBlock[] | null {
  switch (c.kind) {
    case 'ceremony':
      return ['ceremony'];
    case 'cocktails':
      return ['cocktails', 'reception'];
    case 'reception':
      return c.name === DEFAULT_CHAPTER_LABELS.cocktail_reception ? ['cocktails', 'reception'] : ['reception'];
    case 'after_party':
      return ['after_party'];
    default:
      return null;
  }
}
