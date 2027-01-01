/**
 * The lowest a booking's agreed total may become through a change — read, and said.
 *
 * The database decides (`change_floor_of`, asked again when a change is accepted). This file only says it: in the form
 * before anything is sent, and in words when a press is refused. The sentence with the amount is the quote sheet's own.
 */
import { AGREED_AND_PAID, floorRefusal } from './chat-cards';
import { formatCentavosPhp } from './php';

export type ChangeFloor = { agreedCentavos: number; lowestCentavos: number; isPaid: boolean };

const NO_TOTAL = 'No total is agreed yet, so nothing can be taken off.';

/** Under the amount of a removal, before it is sent. */
export function lowestTotalLine(floor: ChangeFloor): string {
  if (floor.agreedCentavos <= 0) return NO_TOTAL;
  const agreed = formatCentavosPhp(floor.agreedCentavos);
  if (!floor.isPaid) return `Agreed now: ${agreed}. A removal can’t take off more than that.`;
  if (floor.lowestCentavos >= floor.agreedCentavos) return `The total can’t go below ${agreed}, ${AGREED_AND_PAID}. Add something to swap.`;
  return `Agreed now: ${agreed}. The lowest it can go is ${formatCentavosPhp(floor.lowestCentavos)}, ${AGREED_AND_PAID}.`;
}

/** Why this removal would be refused, or null when it may go. */
export function removalRefusal(removedCentavos: number, floor: ChangeFloor | null): string | null {
  if (!floor || !(removedCentavos > 0)) return null;
  const next = floor.agreedCentavos - removedCentavos;
  if (next >= floor.lowestCentavos) return null;
  if (floor.agreedCentavos <= 0) return NO_TOTAL;
  if (!floor.isPaid) return `That takes off more than the agreed ${formatCentavosPhp(floor.agreedCentavos)}.`;
  return floorRefusal(next, floor.lowestCentavos);
}

export type FloorFlag = 'floor' | 'zero';
/** Which floor the database refused on, or null for any other refusal. */
export function floorFlagOf(message: string | null | undefined): FloorFlag | null {
  if (message?.includes('CHANGE_BELOW_PAID_FLOOR')) return 'floor';
  if (message?.includes('CHANGE_BELOW_ZERO')) return 'zero';
  return null;
}

/** The refusal of the database in words, without an amount: it may be read from an address. */
export function floorFlagWords(flag: string | null | undefined, pressed: 'ask' | 'accept'): string | null {
  if (flag !== 'floor' && flag !== 'zero') return null;
  const why = flag === 'floor' ? 'below the price you agreed, and a payment is already confirmed' : 'below zero';
  return pressed === 'ask'
    ? `Not sent: the total would go ${why}.${flag === 'floor' ? ' Add something to swap.' : ''}`
    : `This can’t be accepted now: the total would go ${why}. You can still decline it.`;
}
