/**
 * add-your-own.ts — THE WORDS AND THE RULES OF "ADD YOUR OWN SUPPLIER"
 * (owner-approved 2026-10-10, approval 10; the contract is
 * `prototypes/suppliers_add_your_own_2026-10-10.html`, cases A1–A5).
 *
 * The first add is a FOUR-STEP WALK on a phone — Name · What they do · Contact
 * · Their link — and editing is the one form that already ships
 * (`NewManualVendorModal` in edit mode). Owner, same day: price and "already
 * booked?" are NOT steps in the first walk ("out").
 *
 * PURE and client-safe: the walk (`add-your-own-walk.tsx`), the connect panel
 * and the tests all read this one file, so the sentences cannot drift between
 * the sheet, the record and the guard.
 */
import { formatCount } from './format-number';
import { VENDOR_CATEGORY_LABEL, type VendorCategory } from './vendors';

/** The four steps, in the order drawn. Their names are the progress line's. */
export const ADD_OWN_STEPS = ['Name', 'What they do', 'Contact', 'Their link'] as const;
export type AddOwnStep = 1 | 2 | 3 | 4;

/** "Step 2 of 4 · What they do" */
export function addOwnStepLine(step: AddOwnStep): string {
  return `Step ${formatCount(step)} of ${formatCount(ADD_OWN_STEPS.length)} · ${ADD_OWN_STEPS[step - 1]}`;
}

export const ADD_OWN_TITLE = 'Add your own supplier';
export const ADD_OWN_SUB = 'Someone you already talk to outside Setnayan.';

/** The heading over the name matches — the shop already exists here. */
export const ADD_OWN_MATCH_HEAD = 'Is it one of these?';
export const ADD_OWN_MATCH_TAIL = 'already on Setnayan';

/** A typed name shorter than this is not searched — the shipped search's own floor. */
export const ADD_OWN_SEARCH_MIN = 2;

/** "Nobody called “Tita Baby's Catering” in Catering yet — add them as your own." */
export function addOwnNobodyLine(name: string, categoryLabel: string | null): string {
  return `Nobody called “${name.trim()}”${categoryLabel ? ` in ${categoryLabel}` : ''} yet — add them as your own.`;
}

/** Step 2 with nothing picked: opened from no category, the list starts on none. */
export const ADD_OWN_WHAT_ERROR = 'Pick what they do first.';

/** Step 1 with no name typed. */
export const ADD_OWN_NAME_ERROR = 'Type their name first.';

/**
 * Step 3: who they talk to, OR their mobile — one is enough (the prototype's
 * rule; `event_manual_vendors` has allowed either to be empty since
 * 20271259075750). Null = fine.
 */
export function addOwnContactError(who: string, mobile: string): string | null {
  return who.trim().length === 0 && mobile.trim().length === 0
    ? 'Add who you talk to, or their mobile.'
    : null;
}

/** The note under the link: the record is the hosts', and a payment they log books the supplier (owner, 20 Oct 2026); so
 *  does their Approve once the supplier joined from the link (owner, 13 Dec 2026). */
export function addOwnRecordNote(name: string): { lead: string; strong: string; tail: string } {
  return { lead: `Until they join, what you write about ${name} is `, strong: 'your record', tail: '. A payment you log books them, and so does your Approve when they join.' };
}
export function addOwnDoneLine(name: string): string {
  return `You added ${name} — your record, not a booking`;
}
/**
 * Where "Yes — Inquire" files a shop. `rows` is the event's categories when NOBODY chose one (Find's "add yourself" row,
 * opened with no category: the walk then starts on the list's first), else null. A shop that does something else goes
 * under what it does — a band is never filed as a venue. A category the hosts chose always stands.
 */
export function addOwnAskAt<C extends string>(
  shop: { categories: readonly C[]; serves_current_category: boolean },
  at: { category: string; tile: string | null; label: string },
  rows: ReadonlyArray<{ category: string; label: string; tile?: string }> | null,
): { category: string; tile: string | null; label: string } {
  const own = shop.categories[0];
  if (!rows || !own || shop.serves_current_category) return at;
  const row = rows.find((r) => shop.categories.includes(r.category as C));
  return row
    ? { category: row.category, tile: row.tile ?? null, label: row.label }
    : { category: own, tile: null, label: VENDOR_CATEGORY_LABEL[own as unknown as VendorCategory] ?? own };
}

/** After "Yes — Inquire": the real shop was asked; no hand-made twin exists. */
export function addOwnAskedLine(name: string): string {
  return `Asked ${name} — now under Yours`;
}

/** The pill on the record sheet (edit mode). */
export const OWN_RECORD_PILL = 'Your record, not a booking';
/** The same once they are booked: a status the hosts set, or a payment they logged. */
export const OWN_RECORD_BOOKED_PILL = 'Your record · booked by hand';

/**
 * "Their claim link" — the words over the QR, wherever the link is shown (the
 * walk's last step, the record sheet, the card's Connect).
 */
export function claimLinkWords(vendorName: string): { heading: string; how: string; fileBase: string } {
  const name = vendorName.trim() || 'them';
  return {
    heading: 'Their claim link',
    how: `Show ${name} this or send the link. They sign up, fill in their own card and price, and it starts from what you wrote.`,
    // A file name a phone's gallery can show: letters, digits and dashes only.
    fileBase:
      `${(vendorName || 'supplier').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'supplier'}-setnayan-link`,
  };
}

/**
 * STEP 2's DROPDOWN — ONE ENTRY PER SUPPLIERS-PAGE ROW (owner 2026-10-20: *"We
 * want them to be designated to their category"*).
 *
 * Until 2026-10-20 the bench collapsed rows that share a stored category ("the
 * first one names it"), so Food Truck and Mocktail — both stored as `misc` —
 * were ONE entry, and a supplier added under either was filed by whichever
 * came first. Each row now keeps its own entry, keyed on the row (`tile`), and
 * the add posts that row as `category_key`. Pure, so the bench and the guard
 * (`an-added-supplier-is-filed-under-its-row.test.ts`) build the same list.
 */
export function addOwnCategoriesFromRows(
  rows: ReadonlyArray<{ t: { tile: string; category: string; label: string }; group?: string }>,
): Array<{ category: string; tile: string; label: string; group?: string }> {
  const seen = new Set<string>();
  const out: Array<{ category: string; tile: string; label: string; group?: string }> = [];
  for (const { t, group } of rows) {
    if (seen.has(t.tile)) continue;
    seen.add(t.tile);
    out.push({ category: t.category, tile: t.tile, label: t.label, ...(group !== undefined ? { group } : {}) });
  }
  return out;
}
