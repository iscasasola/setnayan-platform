/**
 * lib/saved-card-holder.ts: whose card keeps a shop's makers, and may it still be charged?
 *
 * A saved card is charged only while the person who added it is the shop's owner of today or one of its Shop Managers, not
 * paused. Anybody else's card is left alone: somebody who left, was given another role, or handed the shop over. The
 * question is asked of the database at each charge, so nothing has to happen when a person leaves.
 */

export type SavedCardSeat = { user_id: string | null; role: string | null; duty: string | null; deactivated_at: string | null; paused_by_plan_at: string | null };

/**
 * `ok` = may be charged · `gone` = the person no longer looks after the shop's payments · `unknown` = nobody is written on
 * the card · `unread` = it could not be read just now: not charged, nobody told, asked again at the next run.
 */
export type SavedCardStanding = 'ok' | 'gone' | 'unknown' | 'unread';
export type SavedCardHolder = { standing: SavedCardStanding; name: string | null };

export function savedCardStanding(input: { addedBy: string | null; ownerId: string | null; seats: readonly SavedCardSeat[] }): SavedCardStanding {
  if (!input.addedBy) return 'unknown';
  if (!input.ownerId) return 'unread';
  if (input.addedBy === input.ownerId) return 'ok';
  const manages = input.seats.some(
    (s) => s.user_id === input.addedBy && s.role === 'admin' && (s.duty === null || s.duty === 'shop_manager') && !s.deactivated_at && !s.paused_by_plan_at,
  );
  return manages ? 'ok' : 'gone';
}

/** Known not to be charged any more: the page asks for another card, and this one may be taken off while renewal is on. */
export function cardIsLeftAlone(h: SavedCardHolder | null | undefined): boolean {
  return h?.standing === 'gone' || h?.standing === 'unknown';
}

/** "Card added by Ana", on the card's own row. The name is there only for the owner and the Shop Managers. */
export function cardAddedByWords(h: SavedCardHolder | null | undefined): string | null {
  return h?.name && h.standing !== 'unknown' ? `Card added by ${h.name}` : null;
}

/** Why this card is not charged: on the page, in the bell and in the email. Never "declined": no bank was asked. */
export function cardNotChargedWords(h: SavedCardHolder, card: string): string {
  if (h.standing !== 'gone') return `We can’t tell who added ${card}, so we don’t charge it.`;
  const who = h.name ? `${h.name}, who` : 'somebody who';
  return `${card} was added by ${who} no longer looks after your shop’s payments, so we don’t charge it.`;
}
