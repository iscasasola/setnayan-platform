/**
 * 🧾 MAKE A QUOTE IN THE CHAT (owner-approved supplier cut 7, 2026-11-14 — DECISION_LOG "THE SEVEN SUPPLIER CUTS ARE
 * APPROVED"; prototype `prototypes/supplier_eleven_jobs_cuts_2026-11-14_fable.html` § 7). The words and arithmetic of
 * the short card the chat's ＋ drops before any quote is out: pick cards, the offer, Good until (filled, 14 days, never
 * hidden), a note. It lands as the quote card the chat already shows; "Full quotation" opens today's builder.
 *
 * Pure: no I/O, no clock of its own (today is handed in, Manila's, as the send path counts it).
 */
import type { cardCrewAndTravel } from '@/lib/package-line-pricing';
import { formatCount } from './format-number';
import { formatPhp } from './php';
import { flatPriceFor, twoPricesLine, type PriceBracket } from './price-brackets';
import { addDaysIso, validUntilRefusal } from './quote-valid-until';

/** How long a quote made here is good for unless the supplier changes it (owner's cut 7: "14 days"). */
export const MAKE_A_QUOTE_GOOD_FOR_DAYS = 14;

/**
 * How long the note above a quote may be. It was 500, and a long maker design (its words ARE the note) lost its end with
 * nothing said (23 Dec 2026). The column is unlimited text, the send keeps 20,000 (`proposal-send.ts`), and the quote page
 * and its print wrap and flow, so the form is the only limit. Makers hand the whole design in; ONLY the form clips it.
 */
export const QUOTE_NOTE_MAX = 4000;

/** The note the form opens with: whole when it fits, else its last whole line that fits, and `cut` so the form can say it. */
export function openingQuoteNote(text: string, max: number = QUOTE_NOTE_MAX): { note: string; cut: boolean } {
  if (text.length <= max) return { note: text, cut: false };
  const head = text.slice(0, max + 1);
  const at = head.lastIndexOf('\n');
  return { note: (at > 0 ? head.slice(0, at) : text.slice(0, max)).trimEnd(), cut: true };
}

/** A shop card as the short card lists it — its own name and its own "from" price. */
export type MakeQuoteCardOption = {
  id: string;
  name: string;
  fromCentavos: number | null;
  /** 👥 Its prices by guest count, when it is sold at one price (`flatPriceFor`). */
  brackets?: readonly PriceBracket[];
  /** 👥 Sold by the head: its rate, its least number, and whose heads (a crew meal is never counted by the guests). */
  each?: { pricePhp: number; min: number; of: 'guest' | 'meal' };
  /** 🍽🚚 What the card says of the crew's meal and the travel (`cardCrewAndTravel`): an itemised quote opens with it. */
  ways?: ReturnType<typeof cardCrewAndTravel>;
  /** Said under the card once it is picked: two prices fit the count, or the count is not known. */
  priceNote?: string;
};

/** What a card sold by the head costs, as its row reads: "₱650 / guest". */
export const headRate = (c: Pick<MakeQuoteCardOption, 'each'>): string => (c.each ? `${formatPhp(c.each.pricePhp)}${c.each.of === 'meal' ? ' / meal' : ' / guest'}` : '');

/** The event's guest count as the chat's page read it. null = nobody gave one yet. */
export type QuoteGuestCount = number | 'unread' | null;

/** 👥 Each card at the price of THIS guest count, by the full quotation's own reading. No count → its "from" price, and why. */
export function cardsForGuests(cards: readonly MakeQuoteCardOption[], guests: QuoteGuestCount): MakeQuoteCardOption[] {
  return cards.map((c) => {
    if (c.each) return byTheHead(c, c.each, guests);
    if (!c.brackets?.length) return c;
    const pax = typeof guests === 'number' ? guests : null;
    const { php, fits } = flatPriceFor(c.fromCentavos == null ? null : c.fromCentavos / 100, c.brackets, pax);
    const priceNote = fits.length > 0 ? twoPricesLine(pax!, fits) : pax == null ? (guests === 'unread' ? COUNT_UNREAD : NO_COUNT) : undefined;
    return { ...c, fromCentavos: php == null ? null : Math.round(php * 100), priceNote };
  });
}
/**
 * 👥 A card sold by the head, for THIS many guests, as the full quotation bills it: the rate × the guests, or × the card's
 * least number when that is more. Nobody to count and no least number → NO price (never one guest's price as the whole
 * offer): the supplier types it.
 */
function byTheHead(c: MakeQuoteCardOption, each: NonNullable<MakeQuoteCardOption['each']>, guests: QuoteGuestCount): MakeQuoteCardOption {
  const rate = formatPhp(each.pricePhp);
  const pax = each.of === 'guest' && typeof guests === 'number' && guests > 0 ? guests : null;
  const heads = Math.max(pax ?? 0, each.min);
  if (heads === 0) {
    const why = each.of === 'meal' ? '' : guests === 'unread' ? ', and we couldn’t read the guest count' : ', and there is no guest count yet';
    return { ...c, fromCentavos: null, priceNote: `Your price is ${rate} a ${each.of}${why}. Type the whole price.` };
  }
  const times = `${rate} × ${formatCount(heads)} ${each.of}${heads === 1 ? '' : 's'}`;
  const least = pax != null && pax >= each.min ? '.' : ', the least this card is sold for.';
  return { ...c, fromCentavos: Math.round(each.pricePhp * 100) * heads, priceNote: `${times}${least}` };
}

/**
 * "₱650 × 120 guests." explains the price the card filled in. Once the supplier types their own (the offer, or that card's
 * line on the receipt) it explains a number that isn't there, so it goes. Any other note stays.
 */
export function headNoteStands(
  c: MakeQuoteCardOption,
  now: { offerCentavos: number; startCentavos: number; lines: readonly { cardId: string | null; pricePhp: number; qty: number }[] | null },
): boolean {
  if (!c.each) return true;
  if (!now.lines) return now.offerCentavos === now.startCentavos;
  const line = now.lines.find((l) => l.cardId === c.id);
  return !!line && Math.round(line.pricePhp * 100) * Math.max(1, line.qty) === (c.fromCentavos ?? 0);
}

const NO_COUNT = 'No guest count yet, so this is the card’s starting price.';
const COUNT_UNREAD = 'We couldn’t read the guest count, so this is the card’s starting price.';

/**
 * The Good until the card opens on: 14 days from today — or the event day, when that comes sooner (a quote is good
 * until the event day at the latest). Null when no day after today is allowed (the event is today or past): the
 * supplier then picks, and the send refuses with the shipped sentence.
 */
export function makeQuoteGoodUntil(todayIso: string, eventDate: string | null): string | null {
  const in14 = addDaysIso(todayIso, MAKE_A_QUOTE_GOOD_FOR_DAYS);
  const pick = eventDate && /^\d{4}-\d{2}-\d{2}$/.test(eventDate) && eventDate < in14 ? eventDate : in14;
  return validUntilRefusal(pick, todayIso, eventDate) ? null : pick;
}

/** "Dec 26 · 14 days" — the date and how many days that is, so the default is SEEN, never hidden. */
export function goodUntilWords(validUntil: string, todayIso: string): string {
  const day = new Intl.DateTimeFormat('en-PH', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(Date.parse(`${validUntil}T00:00:00Z`));
  const n = Math.round((Date.parse(`${validUntil}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / 86_400_000);
  return `${day} · ${n} ${n === 1 ? 'day' : 'days'}`;
}

/**
 * What the offer starts at: the picked cards' own "from" prices added up (a card with none adds nothing). One sold by the
 * head with nobody to count leaves it empty: a sum without that card would read as the whole price.
 */
export function makeQuoteOfferStart(picked: readonly MakeQuoteCardOption[]): number {
  if (picked.some((c) => c.each && c.fromCentavos == null)) return 0;
  return picked.reduce((sum, c) => sum + Math.max(0, c.fromCentavos ?? 0), 0);
}

/** A priced line a design adds after the card's own line (🎂 a cake design: one line per priced pick). */
export type MakeQuoteExtraLine = { label: string; centavos: number };

/**
 * The quote the card sends: ONE line at the offer, named for the picked cards (the server re-sums the total from the
 * lines, so the lines ARE the offer). A single card is named as the line's card, so a revision re-opens it from it.
 *
 * 🎂 With `extras` (a cake design's priced picks, Cake Maker v6 §03): the card's line is the offer LESS the extras, then
 * one line per extra — so the total is still exactly the offer the supplier typed.
 */
export function makeQuoteLines(
  picked: readonly MakeQuoteCardOption[],
  offerCentavos: number,
  extras: readonly MakeQuoteExtraLine[] = [],
): { label: string; detail: null; amount_centavos: number; card_id?: string }[] {
  const label = picked.map((c) => c.name.trim()).filter(Boolean).join(' · ').slice(0, 160) || 'Your offer';
  const extra = extras.filter((x) => x.centavos > 0).map((x) => ({ label: x.label.slice(0, 160), detail: null, amount_centavos: Math.round(x.centavos) }));
  const rest = extra.reduce((a, x) => a + x.amount_centavos, 0);
  const line = { label, detail: null, amount_centavos: Math.max(0, Math.round(offerCentavos) - rest) };
  return [picked.length === 1 ? { ...line, card_id: picked[0]!.id } : line, ...extra];
}

/** The extras alone — what the offer can't go below. */
export const makeQuoteExtrasCentavos = (extras: readonly MakeQuoteExtraLine[]) => extras.reduce((a, x) => a + Math.max(0, Math.round(x.centavos)), 0);

/** Null = it may be sent. Otherwise the one sentence the card shows (the shipped Good-until words for the date). */
export function makeQuoteRefusal(input: { picked: number; offerCentavos: number; validUntil: string | null; todayIso: string; eventDate: string | null; extrasCentavos?: number }): string | null {
  if (input.picked === 0) return 'Pick at least one of your cards.';
  if (!(input.offerCentavos > 0)) return 'Type your offer.';
  if (input.extrasCentavos && input.offerCentavos < input.extrasCentavos) return 'Your offer can’t be less than the extras listed.';
  return validUntilRefusal(input.validUntil, input.todayIso, input.eventDate);
}
