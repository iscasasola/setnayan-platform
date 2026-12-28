/**
 * 🧾 WHAT A YES GIVES AND WHAT IT IS FOR, said on every short answer to a booking ask (the chat's blocker row, Today).
 *
 * The full panel shows the gift picker above Agree. The short rows post no `gift`, so the yes takes the pre-fill: the
 * smallest Papic pack (`agreeGiftCodesOrPrefill`). A shop is told that before the press, in the same words and from the
 * same basis as the picker, and it reads the price from the figure the fee line is counted on (`feeBaseTotalPhp`).
 */
import { AGREE_GIFT_NEEDED, agreeGiftItems, agreeGiftStart, judgeAgreeGifts, type AgreeGiftBasis } from './agree-gifts';
import { formatPhp } from './php';

/** `totalPhp` null = no price on the booking, or it could not be read. `giftBasis` null = the gifts could not be read. */
export type AskFacts = { totalPhp: number | null; giftBasis: AgreeGiftBasis | null };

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
  if (verdict.state !== 'ok') return `${AGREE_GIFT_NEEDED} You have no ${verdict.lines[0]!.pack.title} left to give.`;
  const from = verdict.lines.every((l) => l.source === 'stock') ? ', from your stock' : '';
  return `Your yes also gives the couple ${items}${from}.`;
}
