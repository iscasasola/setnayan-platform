/**
 * The lowest a booking's agreed total may become through a change — read, and said.
 *
 * The database decides (`change_floor_of`, asked again when a change is accepted). This file only says it: in the form
 * before anything is sent, and in words when a press is refused. The sentence with the amount is the quote sheet's own.
 */
import { floorRefusal } from './chat-cards';
import { formatCentavosPhp } from './php';

/** Who reads the sentence: the hosts paid ("you"), the shop was paid ("they"). */
export type FloorReader = 'hosts' | 'shop';
export type ChangeFloor = { agreedCentavos: number; lowestCentavos: number; isPaid: boolean };

const NO_TOTAL = 'No total is agreed yet, so nothing can be taken off.';
const paidFor = (reader: FloorReader) => (reader === 'hosts' ? 'what you paid for' : 'what they paid for');

/** Under the amount of a removal, before it is sent. */
export function lowestTotalLine(floor: ChangeFloor, reader: FloorReader): string {
  if (floor.agreedCentavos <= 0) return NO_TOTAL;
  const agreed = formatCentavosPhp(floor.agreedCentavos);
  if (!floor.isPaid) return `Agreed now: ${agreed}. A removal can’t take off more than that.`;
  if (floor.lowestCentavos >= floor.agreedCentavos) return `The total can’t go below ${agreed}, ${paidFor(reader)}. Add something to swap.`;
  return `Agreed now: ${agreed}. The lowest it can go is ${formatCentavosPhp(floor.lowestCentavos)}, ${paidFor(reader)}.`;
}

/** Why this removal would be refused, or null when it may go. */
export function removalRefusal(removedCentavos: number, floor: ChangeFloor | null, reader: FloorReader): string | null {
  if (!floor || !(removedCentavos > 0)) return null;
  const next = floor.agreedCentavos - removedCentavos;
  if (next >= floor.lowestCentavos) return null;
  if (floor.agreedCentavos <= 0) return NO_TOTAL;
  if (!floor.isPaid) return `That takes off more than the agreed ${formatCentavosPhp(floor.agreedCentavos)}.`;
  const said = floorRefusal(next, floor.lowestCentavos)!;
  return reader === 'hosts' ? said.replace('what they paid for', 'what you paid for') : said;
}

export type FloorFlag = 'floor' | 'zero';
/** Which floor the database refused on, or null for any other refusal. */
export function floorFlagOf(message: string | null | undefined): FloorFlag | null {
  if (message?.includes('CHANGE_BELOW_PAID_FLOOR')) return 'floor';
  if (message?.includes('CHANGE_BELOW_ZERO')) return 'zero';
  return null;
}

/** The refusal of the database in words, without an amount: it may be read from an address. */
export function floorFlagWords(flag: string | null | undefined, pressed: 'ask' | 'accept', reader: FloorReader): string | null {
  if (flag !== 'floor' && flag !== 'zero') return null;
  const why = flag === 'floor' ? `below ${paidFor(reader)}` : 'below zero';
  return pressed === 'ask'
    ? `Not sent: the total would go ${why}.${flag === 'floor' ? ' Add something to swap.' : ''}`
    : `This can’t be accepted now: the total would go ${why}. You can still decline it.`;
}
