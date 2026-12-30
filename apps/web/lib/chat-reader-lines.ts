/**
 * 👁 THE LINES OF A CHAT FOR A SHOP ROLE WITHOUT `client_money` — what people typed, their files, and the lines about a
 * day (a meeting, a schedule change). Everything else the app wrote is left out: quotes, payments, changes, offers,
 * booking asks, designs with their prices.
 *
 * Told by the line's KIND (`chatKindOf`, the maker heads, `is_bot`), never by looking for words or figures in it: a
 * sentence somebody typed is theirs and stays. Closed: a kind nobody named here is left out.
 * 🔒 lib/the-team-role-decides-the-parts-of-a-client.test.ts
 */
import {
  isBagDesign,
  isBagInvite,
  isBouquetDesign,
  isBouquetInvite,
  isCakeInvite,
  isGownDesign,
  isGownInvite,
  isGownLook,
  isJewelInvite,
  isRingDesign,
  isRingInvite,
  isShoeDesign,
  isShoeInvite,
  CAKE_DESIGN_HEAD_WORDS,
  streamLineKind,
} from './chat-card-lines';
import { chatKindOf, type ChatKindRow } from './chat-kinds';

export type ReaderRow = ChatKindRow & { is_bot?: boolean | null; unsent_at?: string | null };

const MAKER_LINE = [
  isBagDesign,
  isBagInvite,
  isBouquetDesign,
  isBouquetInvite,
  isCakeInvite,
  isGownDesign,
  isGownInvite,
  isGownLook,
  isJewelInvite,
  isRingDesign,
  isRingInvite,
  isShoeDesign,
  isShoeInvite,
] as const;

/** Two lines the database writes about a day (`booking_changes`). The date line only as two dates: one that goes on to name a payment is not it. */
const DAY_LINE = /^(?:Schedule change · .+|Event date changed · [^·]+ → [^·]+)$/;

/** 'talk' = a person's own message · 'day' = a line about a day · null = left out. */
export function readerLineOf(m: ReaderRow): 'talk' | 'day' | null {
  const kind = chatKindOf(m);
  if (kind === 'dates' || (m.sender_role === 'system' && DAY_LINE.test((m.body ?? '').trim()))) return 'day';
  if (m.sender_role === 'system' || m.is_bot === true || m.unsent_at) return null;
  if (kind !== null && kind !== 'files') return null;
  const body = m.body ?? '';
  if (body.includes(CAKE_DESIGN_HEAD_WORDS) || streamLineKind(body) || MAKER_LINE.some((is) => is(body))) return null;
  return 'talk';
}

/** The rows such a reader gets, in the order given. */
export function readerLines<T extends ReaderRow>(rows: readonly T[]): (T & { line: 'talk' | 'day' })[] {
  return rows.flatMap((m) => {
    const line = readerLineOf(m);
    return line ? [{ ...m, line }] : [];
  });
}

/** May a file of this message be opened by a reader without `client_money`? A file on a quote's or a change's line may not. */
export function readerMayOpenFile(m: ReaderRow): boolean {
  return readerLineOf(m) !== null;
}
