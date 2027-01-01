/**
 * record-save.ts — A SUPPLIER THE HOSTS ADDED THEMSELVES KEEPS BOTH HOSTS' CHANGES (31 Dec 2026; the owner's "two hosts
 * never overwrite", 18 Oct, `lib/merge-from-base.ts`).
 *
 * The record sheet has every fold on it at once, and its one Save wrote all of them. A sheet left open on one phone then
 * put its old price, contact and payment plan back over what the other host had just saved.
 *
 * Now the sheet says what it started from (`CardStart`: its own boxes, and the record as it was opened) and a save
 * writes only what was changed on it. Where both changed the same thing the later save stands and one line says what it
 * replaced; nothing records who, so no name.
 *
 *   · Name, contact person and number: one by one. The address and its pin are one thing.
 *   · The price on its own. When HOW it works changed (one price, per guest, per hour), the way, the count and the total
 *     go together: never half one way and half the other.
 *   · What's included, what they cover and how to pay them: line by line.
 *   · 💳 The payment plan whole, because its payments add up to the price. A price that moved re-splits the rows on the
 *     sheet by itself (and in the database, `plan_replot_on_own_price`): that alone is not a change to the plan.
 *   · A payment with money on it is never changed by a sheet that did not know of that money, or of that payment as it
 *     stands (`planLineAnOldSheetWouldChange`).
 *
 * Pure: no I/O.
 */
import { CARD_BASE_FIELD, CARD_OPENED_FIELD, type Boxes } from './card-merge-fields';
import { mergeFromBase, sameValue } from './merge-from-base';
import { formatPhp } from './php';
import { AGREED_COUNT_FIELD, PRICE_BASIS_FIELD, TOTAL_ROW_NAME, basisLabel, countRowName, type SelfAddedBasis } from './self-added-price-basis';

export const SHEET_RELOAD = 'This was open since before an update, so nothing was saved. Reload the page, then change it again.';
export const PLAN_HAS_NEW_MONEY = 'A payment on it was logged or changed on another screen. Open the record again, then change the plan.';
export const KEEPS_MOVING = 'Somebody else is changing this right now, so yours was not saved. Try again in a moment.';
/** Set to 1 by the plan's rows once somebody typed in them, added one or took one out. */
export const PLAN_EDITED_FIELD = 'plan_edited';
/** What a save of one part was based on (JSON), for the writers that work it out where they write. */
export const DETAILS_START_FIELD = 'details_start';
export const PAY_WAYS_START_FIELD = 'pay_ways_start';
export const PLAN_START_FIELD = 'plan_start';

const ELSEWHERE = 'on another screen a moment ago';

export type PlanLine = { seq: number; label?: unknown; amount_php?: unknown; due_date?: unknown };
/** The parts of the opened record a save is worked out from (`SelfAddedSupplierPrefill` holds them all). */
export type RecordAsOpened = {
  name: string;
  contactPerson: string;
  contactNumber: string;
  address: string;
  pin: { lat: number; lng: number } | null;
  covers: string[];
  inclusions: string;
  payWays?: ReadonlyArray<object> | null;
  price: string;
  basis?: SelfAddedBasis;
  agreedCount?: string;
  planSaved?: boolean;
  /** The plan as stored. */
  planStored?: unknown;
  settledSeqs?: number[];
  heldPhp?: Record<number, number>;
};
export type RecordStart = { base: Boxes; opened: RecordAsOpened };

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);
export function readJson(raw: unknown): unknown {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}
export const isBoxes = (v: unknown): v is Boxes => isRow(v) && Object.values(v).every((x) => Array.isArray(x) && x.every((y) => typeof y === 'string'));

/** What the sheet started from; null = it did not say (a page from before this change). */
export function recordStart(fd: { get(name: string): unknown }): RecordStart | null {
  const base = readJson(fd.get(CARD_BASE_FIELD));
  const opened = readJson(fd.get(CARD_OPENED_FIELD));
  if (!isBoxes(base) || Object.keys(base).length === 0) return null;
  if (!isRow(opened) || typeof opened.name !== 'string' || typeof opened.price !== 'string' || !Array.isArray(opened.covers)) return null;
  return { base, opened: opened as unknown as RecordAsOpened };
}

/** What was opened, as the sheet says it back. A picture's link changes with every read, so it stays out. */
export function openedJson(r: RecordAsOpened): string {
  return JSON.stringify({ ...r, payWays: r.payWays?.map((w) => ({ ...w, qrUrl: undefined })) });
}

/** After a save the sheet stays open: what was saved is now what it started from, and what was not still counts as changed. */
export function nextRecordStart(start: RecordStart, posted: { getAll(name: string): unknown[]; keys(): Iterable<string> }, unsaved: readonly string[], now: RecordAsOpened): { base: string; opened: string } {
  const base: Boxes = {};
  for (const k of new Set([...Object.keys(start.base), ...posted.keys()])) {
    if (k === CARD_BASE_FIELD || k === CARD_OPENED_FIELD) continue;
    const sent = posted.getAll(k).filter((v): v is string => typeof v === 'string');
    const from = unsaved.includes(k) ? start.base[k] : sent;
    if (from && from.length > 0) base[k] = from;
  }
  // A plan that was refused is still the one this sheet was opened with.
  const { planStored, planSaved, settledSeqs, heldPhp } = start.opened;
  return { base: JSON.stringify(base), opened: openedJson(unsaved.includes('plan_label') ? { ...now, planStored, planSaved, settledSeqs, heldPhp } : now) };
}

/** What a save of the services and inclusions started from: as stored then, and as the form had them. */
export function detailsStart(was: { inclusions: readonly string[]; covers: readonly string[] }, base: Boxes): string {
  return JSON.stringify({ was, base: { inclusions: typedLines(base.inclusions?.[0] ?? ''), covers: base.covers ?? [] } });
}
/** One line each, as the save reads them. */
export const typedLines = (text: string): string[] => [...new Set(text.split('\n').map((l) => l.trim()).filter(Boolean))];

export const PLACE_BOXES = ['address', 'address_latitude', 'address_longitude'] as const;
export const DETAIL_BOXES = ['inclusions', 'covers'] as const;
export const PAY_WAY_BOXES = ['pay_way_method', 'pay_way_provider', 'pay_way_qr', 'pay_way_details', 'pay_way_account_name', 'pay_way_account_number'] as const;
export const PLAN_BOXES = ['plan_label', 'plan_value', 'plan_kind', 'plan_anchor', 'plan_days', 'plan_seq'] as const;

export type RecordWork = {
  /** What this save writes. A part that is false is left as it stands. */
  write: { name: boolean; price: boolean; details: boolean; plan: boolean };
  /** How the price works and its count, when this save writes them. */
  basis: { way: string; count: string } | null;
  /** One line for each thing both hosts changed. */
  lines: string[];
};

const money = (v: string | undefined): string => {
  const n = Number((v ?? '').replace(/,/g, ''));
  return (v ?? '').trim() !== '' && Number.isFinite(n) ? formatPhp(n) : 'no price';
};
const sameMoney = (a: string | undefined, b: string | undefined) => money(a) === money(b);

/** Which parts of a posted sheet are this save's to write, over what stands `now`. */
export function recordWork(start: RecordStart, posted: { get(name: string): unknown; getAll(name: string): unknown[] }, now: RecordAsOpened): RecordWork {
  const { base, opened } = start;
  const all = (name: string) => posted.getAll(name).map((v) => (typeof v === 'string' ? v : ''));
  const box = (name: string) => (all(name)[0] ?? '').trim();
  const touched = (...names: readonly string[]) => names.some((n) => !sameValue(base[n] ?? [], all(n)));
  const lines: string[] = [];

  const word = (name: string, label: string, was: string, theirs: string) => {
    if (!touched(name) || theirs === was || theirs === box(name)) return;
    lines.push(`${label} was changed to ${theirs || 'empty'} ${ELSEWHERE}. It now says ${box(name) || 'empty'}.`);
  };
  word('business_name', 'Supplier name', opened.name, now.name);
  word('contact_person', 'Contact person', opened.contactPerson, now.contactPerson);
  word('contact_number', 'Contact number', opened.contactNumber, now.contactNumber);
  const place = (r: RecordAsOpened) => [r.address, r.pin];
  if (touched(...PLACE_BOXES) && !sameValue(place(opened), place(now)) && now.address !== box('address')) {
    lines.push(`The address was changed ${ELSEWHERE}. It now has yours.`);
  }

  // 💰 The price: one thing with its way and its count only when the way itself changed.
  const wayNow = now.basis ?? 'fixed';
  const wayMoved = (opened.basis ?? 'fixed') !== wayNow;
  const mine = { price: touched('total_cost_php'), way: touched(PRICE_BASIS_FIELD), count: touched(AGREED_COUNT_FIELD) };
  const together = (mine.price || mine.way || mine.count) && (mine.way || wayMoved);
  const priceMoved = !sameMoney(opened.price, now.price);
  const countMoved = (opened.agreedCount ?? '') !== (now.agreedCount ?? '');
  if (together && (wayMoved || priceMoved || countMoved)) {
    lines.push(`The price was changed to ${money(now.price)}, ${basisLabel(wayNow).toLowerCase()}, ${ELSEWHERE}. It now has yours.`);
  } else {
    if (mine.price && priceMoved && !sameMoney(now.price, box('total_cost_php'))) {
      const label = wayNow === 'fixed' ? 'Price' : TOTAL_ROW_NAME;
      lines.push(`${label} was changed to ${money(now.price)} ${ELSEWHERE}. It now says ${money(box('total_cost_php'))}.`);
    }
    if (mine.count && countMoved && wayNow !== 'fixed') word(AGREED_COUNT_FIELD, countRowName(wayNow), opened.agreedCount ?? '', now.agreedCount ?? '');
  }

  // 💳 The plan, whole.
  const planTyped = box(PLAN_EDITED_FIELD) === '1';
  const planMoved = !sameValue(opened.planStored ?? null, now.planStored ?? null) || Boolean(opened.planSaved) !== Boolean(now.planSaved);
  // The two starting lines nobody typed in, still without an amount, are no plan: a price typed on its own saves alone.
  const planBlank = !planTyped && !now.planSaved && all('plan_value').every((v) => !(Number(v.replace(/[₱,\s]/g, '')) > 0));
  const plan = planBlank ? false : planMoved ? planTyped && touched(...PLAN_BOXES) : !now.planSaved || touched(...PLAN_BOXES);
  if (plan && planMoved) lines.push(`The payment plan was changed ${ELSEWHERE}. It now has yours.`);

  return {
    write: {
      name: touched('business_name'),
      price: together ? !sameMoney(now.price, box('total_cost_php')) : mine.price,
      details: touched(...DETAIL_BOXES),
      plan,
    },
    // A new total starts the guest count over (`updateVendorCosts`), so the guests agreed are written after it, as they stand.
    basis: together
      ? { way: box(PRICE_BASIS_FIELD), count: box(AGREED_COUNT_FIELD) }
      : mine.count || (mine.price && wayNow === 'per_pax')
        ? { way: wayNow, count: mine.count ? box(AGREED_COUNT_FIELD) : (now.agreedCount ?? '') }
        : null,
    lines,
  };
}

/** A list where a line is itself or not there (services covered, what's included, ways to pay): what either side added stays, what either took out goes. */
export function mergedLines(base: readonly string[], mine: readonly string[], theirs: readonly string[]): string[] {
  return mergeFromBase([...base], [...mine], [...theirs], { setKeys: [''] }).value;
}

/** Ways to pay, merged way by way: each is itself or not there. `was` = as stored when the sheet was opened. */
export function mergedWays<T extends object>(was: readonly object[], base: readonly T[], mine: readonly T[], theirs: readonly T[]): T[] {
  const spelled = (w: object): string => {
    const r = w as Row;
    return JSON.stringify(['method', 'provider', 'account_name', 'account_number', 'details', 'qr'].map((k) => r[k] || null));
  };
  if (sameValue(was.map(spelled), theirs.map(spelled))) return [...mine]; // nobody else moved them
  const known = new Map([...base, ...mine, ...theirs].map((w) => [spelled(w), w]));
  return mergedLines(base.map(spelled), mine.map(spelled), theirs.map(spelled)).map((k) => known.get(k)!);
}

/** What a plan's save was based on: the payments as the sheet opened them, and the money it knew was on each. */
export type PlanStart = { stored: PlanLine[]; settledSeqs: number[]; heldPhp: Record<number, number> };
export function planStartOf(r: RecordAsOpened): PlanStart {
  return { stored: (Array.isArray(r.planStored) ? r.planStored : []) as PlanLine[], settledSeqs: r.settledSeqs ?? [], heldPhp: r.heldPhp ?? {} };
}
export function readPlanStart(raw: unknown): PlanStart | null {
  const v = readJson(raw);
  if (!isRow(v) || !Array.isArray(v.stored) || !Array.isArray(v.settledSeqs) || !isRow(v.heldPhp)) return null;
  return v as unknown as PlanStart;
}

const sameLine = (a: PlanLine | undefined, b: PlanLine | undefined): boolean =>
  !!a && !!b && a.label === b.label && Math.abs(Number(a.amount_php ?? 0) - Number(b.amount_php ?? 0)) < 0.005 && (a.due_date ?? null) === (b.due_date ?? null);

/**
 * 🔒 Would this save change, move or remove a payment that has money on it, without having known? A sheet that was opened
 * with that payment as it stands, and with that money already on it, may (as today).
 */
export function planLineAnOldSheetWouldChange(next: readonly PlanLine[], start: PlanStart, now: PlanStart): boolean {
  const held = (p: PlanStart, seq: number) => [p.settledSeqs.includes(seq), p.heldPhp[seq] ?? 0];
  const withMoney = now.stored.filter((l) => now.settledSeqs.includes(l.seq) || (now.heldPhp[l.seq] ?? 0) > 0);
  return withMoney.some((l) => {
    if (sameLine(next.find((n) => n.seq === l.seq), l)) return false;
    const knew = sameLine(start.stored.find((s) => s.seq === l.seq), l) && sameValue(held(start, l.seq), held(now, l.seq));
    return !knew;
  });
}
