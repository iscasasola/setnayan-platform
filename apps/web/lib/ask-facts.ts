/**
 * 🧾 WHAT A YES GIVES AND WHAT IT IS FOR, said on every short answer to a booking ask (the chat's blocker row, Today).
 *
 * The full panel shows the gift picker above Agree. The short rows post no `gift`, so the yes takes the pre-fill: the
 * smallest Papic pack (`agreeGiftCodesOrPrefill`). A shop is told that before the press, in the same words and from the
 * same basis as the picker, and it reads the price from the figure the fee line is counted on (`feeBaseTotalPhp`).
 */
import { AGREE_GIFT_NEEDED, agreeGiftItems, agreeGiftStart, askToAddTheGift, judgeAgreeGifts, type AgreeGiftBasis } from './agree-gifts';
import { formatPhp } from './php';

/** `totalPhp` null = no price on the booking, or it could not be read. `giftBasis` null = the gifts could not be read.
 *  `dayNotSet` = the shop's other bookings in that month whose day is not set yet, by name. */
export type AskFacts = { totalPhp: number | null; giftBasis: AgreeGiftBasis | null; bookedPhp?: number | null; dayNotSet?: string[] | null };

/**
 * THE YES IS TO THE PRICE THAT WAS SHOWN. Every Agree posts the booked price the page was drawn with (0 = none yet), and
 * the yes compares it with the row it locks (`vendor_agree_to_price`). Unread, or a page from before this field: nothing
 * is posted, and the yes goes on as it always did.
 */
export const PRICE_SEEN_FIELD = 'price_seen';
export function priceSeenOf(raw: unknown): number | null {
  if (typeof raw !== 'string' || !/^\d{1,10}(\.\d{1,2})?$/.test(raw.trim())) return null;
  return Number(raw.trim());
}
/** `?price_now=` back from the redirect: a price above nothing, or null. */
export const priceNowOf = (raw: unknown): number | null => priceSeenOf(raw) || null;

/** Null = say nothing here (the caller has no price fact at all). */
export function askPriceLine(totalPhp: number | null | undefined): string | null {
  if (totalPhp === undefined) return null;
  if (totalPhp === null || !(totalPhp > 0)) return 'No price to show here. Check your quote before you agree.';
  return `You agree to ${formatPhp(totalPhp)} in all.`;
}

/** The gift the yes gives when nothing else is picked. */
export function askGiftLine(basis: AgreeGiftBasis | null): string {
  // Unread stock is not an empty stock.
  if (!basis || basis.free === null) return `${AGREE_GIFT_NEEDED} Yours couldn’t be read just now.`;
  const verdict = judgeAgreeGifts(agreeGiftStart(basis), basis);
  const items = agreeGiftItems(verdict.lines);
  if (!items) return AGREE_GIFT_NEEDED;
  if (verdict.state !== 'ok') {
    const none = verdict.lines[0]!.pack.title;
    // Said before the press: somebody who may not buy for the shop reads whom to ask.
    return basis.managerBuys
      ? `${AGREE_GIFT_NEEDED} The shop has no ${none} left to give. ${askToAddTheGift(basis.buyers)}`
      : `${AGREE_GIFT_NEEDED} You have no ${none} left to give.`;
  }
  const from = verdict.lines.every((l) => l.source === 'stock') ? ', from your stock' : '';
  return `Your yes also gives the client ${items}${from}.`;
}
