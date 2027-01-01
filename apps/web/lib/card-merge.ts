/**
 * card-merge.ts — A SERVICE CARD KEEPS BOTH PEOPLE'S CHANGES (31 Dec 2026; the owner's "two hosts never overwrite",
 * 18 Oct, `lib/merge-from-base.ts`, for two people of one shop).
 *
 * The maker saves the WHOLE card: every box it draws, touched or not. A card left open while somebody else changed it
 * wrote every old value back, the price with it.
 *
 * Now the maker posts, beside its boxes:
 *   · `card_base`   — the same boxes as they stood when the card was opened (what this person started from), and
 *   · `card_opened` — the card as the server held it then (`vendor_card_as_it_stands`).
 * The save reads the card once more and works out what to write: a box nobody touched here keeps what stands on the
 * server; a box only this person touched is theirs; a box both changed takes this, the later save, and a line says what
 * it replaced. The result is a plain form again, so every check of the save runs on the MERGED card, and the database
 * writes it only if nothing moved since that last look (`save_vendor_card`, migration …485).
 *
 *   · THE PRICE merges box by box. Only when the WAY of pricing changed (fixed, per guest, per hour, per unit) do its
 *     boxes and brackets go together: a card is never half one way and half the other.
 *   · LISTS merge line by line: what's included, extras, discounts, brackets, comes with, photos.
 *   · ONE THING OF SEVERAL BOXES goes whole: the gift, transport with its fee, the payment plan (its parts add up to 100).
 *   · Time slots are added and taken out one by one; they never overwrite, so they are not here.
 *
 * A part that did not move on the server is left exactly as posted. Pure: no I/O.
 */
import { CARD_BASE_FIELD, CARD_OPENED_FIELD, boxesOf, type Boxes } from './card-merge-fields';
import { mergeFromBase, sameValue } from './merge-from-base';
import { formatCount } from './format-number';
import { formatPhp } from './php';
import { rowToDraft, type PaymentScheduleItemRow } from './vendor-service-payment-schedules';

/** What an edit posted by a page from before this change answers. The database says the same (`save_vendor_card`). */
export const CARD_RELOAD = 'This card was open since before an update. Reload it, then change it again.';
export const CARD_KEEPS_MOVING = 'Somebody else is changing this card right now, so yours was not saved. Try again in a moment.';

type Row = Record<string, unknown>;
/** `vendor_card_as_it_stands`: the card's parts, and `seen`, their check sum. */
export type CardState = {
  card: Row;
  inclusions: Row[];
  discounts: Row[];
  brackets: Row[];
  links: string[];
  addons: Row[];
  schedule: Row[];
  seen: string;
  updated_at: string;
};

const isRow = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);
export function isCardState(v: unknown): v is CardState {
  return (
    isRow(v) && isRow(v.card) && typeof v.seen === 'string' &&
    ['inclusions', 'discounts', 'brackets', 'links', 'addons', 'schedule'].every((k) => Array.isArray(v[k]))
  );
}

function parsed<T>(raw: unknown, ok: (v: unknown) => v is T): T | null {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const v = JSON.parse(raw) as unknown;
    return ok(v) ? v : null;
  } catch {
    return null;
  }
}
const isBoxes = (v: unknown): v is Boxes => isRow(v) && Object.values(v).every((x) => Array.isArray(x) && x.every((y) => typeof y === 'string'));

/** What the page started from; null = it did not say (a page from before this change). */
export function cardStart(fd: FormData): { base: Boxes; opened: CardState } | null {
  const base = parsed(fd.get(CARD_BASE_FIELD), isBoxes);
  const opened = parsed(fd.get(CARD_OPENED_FIELD), isCardState);
  return base && opened ? { base, opened } : null;
}

const s = (v: unknown): string => (v === null || v === undefined ? '' : String(v));
const text = (v: unknown): string[] => [s(v)];
const tick = (v: unknown): string[] => (v === true ? ['on'] : []);

type Box = { name: string; label: string; put?: (v: unknown) => string[]; money?: true; long?: true };
/** One box = one column of the card, said by its name on the card. */
const ALONE: readonly Box[] = [
  { name: 'title', label: 'Name', long: true },
  { name: 'description', label: 'Description', long: true },
  { name: 'video_url', label: 'Video link', long: true },
  { name: 'showcase_video_r2_key', label: 'Clip', long: true },
  { name: 'coverage_id', label: 'Coverage', long: true },
  { name: 'branch_id', label: 'Branch', long: true },
  { name: 'crew_size', label: 'Crew size' },
  { name: 'crew_meal_included', label: 'Crew meal', put: tick, long: true },
  { name: 'recommended_lead_time_months', label: 'Book ahead' },
  { name: 'last_minute_end_months', label: 'Last-minute' },
  { name: 'last_minute_surcharge_pct', label: 'Last-minute extra' },
  { name: 'daily_capacity', label: 'Bookings a day' },
  { name: 'availability_style', label: 'How it books', long: true },
  { name: 'order_lead_days', label: 'Order at least' },
  { name: 'usual_prep_days', label: 'Usual preparation time' },
];
/** The boxes of the price. Which of them a card has goes with its way of pricing. */
const PRICE: readonly Box[] = [
  { name: 'starting_price_php', label: 'Price', money: true },
  { name: 'base_pax', label: 'Price covers' },
  { name: 'added_pax_price_php', label: 'Each extra guest', money: true },
  { name: 'per_pax_price_php', label: 'Price per guest', money: true },
  { name: 'min_pax', label: 'Minimum guests' },
  { name: 'hour_base_php', label: 'Price', money: true },
  { name: 'min_hours', label: 'Minimum hours' },
  { name: 'extra_hour_php', label: 'Each extra hour', money: true },
  { name: 'unit_word', label: 'Charge per', long: true },
  { name: 'unit_base_php', label: 'Base price', money: true },
  { name: 'initial_units', label: 'Initial units' },
  { name: 'extra_unit_php', label: 'Each extra', money: true },
  { name: 'price_max', label: 'Max' },
];

/** A list of the card: its boxes side by side, one row = one line. `id` is what makes a line the same line on both sides. */
type List = {
  fields: readonly string[];
  id: (r: Record<string, string>) => string;
  name: (r: Record<string, string>) => string;
  words: (r: Record<string, string>) => string;
  /** Boxes that mean one thing together (10 and %), so never one from each side. */
  together?: readonly [string, string];
  now: (c: CardState) => Record<string, string>[];
};
const peso = (v: string | undefined): string => (v ? formatPhp(Number(v)) : 'no price');
const guests = (r: Record<string, string>): string => `${formatCount(Number(r.bracket_min_pax || 0))} to ${r.bracket_max_pax ? formatCount(Number(r.bracket_max_pax)) : 'any'} guests`;
const DISCOUNT: Record<string, string> = { early_booking: 'Early booking', off_peak: 'Off-peak', bundle: 'Bundle', promo: 'Promo', returning: 'Returning client' };

const LISTS = {
  inclusions: {
    fields: ['inclusion_label'],
    id: (r) => (r.inclusion_label ?? '').toLowerCase(),
    name: (r) => `“${r.inclusion_label}”`,
    words: (r) => `“${r.inclusion_label}”`,
    now: (c) => c.inclusions.map((i) => ({ inclusion_label: s(i.label) })),
  },
  addons: {
    fields: ['addon_label', 'addon_price'],
    id: (r) => (r.addon_label ?? '').toLowerCase(),
    name: (r) => `Extra “${r.addon_label}”`,
    words: (r) => peso(r.addon_price),
    now: (c) => c.addons.map((a) => ({ addon_label: s(a.label), addon_price: s(a.from_price_php) })),
  },
  discounts: {
    fields: ['discount_type', 'discount_min_lead_months', 'discount_rate', 'discount_unit', 'discount_expires_at', 'discount_conditions_md'],
    id: (r) => `${r.discount_type}|${r.discount_min_lead_months}`,
    name: (r) => `Discount “${DISCOUNT[r.discount_type ?? ''] ?? r.discount_type}”`,
    words: (r) => (r.discount_unit === 'php' ? peso(r.discount_rate) : `${r.discount_rate}%`),
    together: ['discount_rate', 'discount_unit'],
    now: (c) =>
      c.discounts.map((d) => ({
        discount_type: s(d.discount_type),
        discount_min_lead_months: s(d.min_lead_months),
        discount_rate: s(d.rate),
        discount_unit: s(d.unit),
        discount_expires_at: s(d.expires_at).slice(0, 10),
        discount_conditions_md: s(d.conditions_md),
      })),
  },
  brackets: {
    fields: ['bracket_price', 'bracket_min_pax', 'bracket_max_pax'],
    id: (r) => r.bracket_min_pax || '0',
    name: (r) => `The price for ${guests(r)}`,
    words: (r) => peso(r.bracket_price),
    now: (c) => c.brackets.map((b) => ({ bracket_price: s(b.price_php), bracket_min_pax: s(b.min_pax), bracket_max_pax: s(b.max_pax) })),
  },
  links: {
    fields: ['linked'],
    id: (r) => r.linked ?? '',
    name: () => 'Comes with',
    words: () => '',
    now: (c) => c.links.map((l) => ({ linked: s(l) })),
  },
  photos: {
    fields: ['photo'],
    id: (r) => r.photo ?? '',
    name: () => 'A photo',
    words: () => '',
    now: (c) => [s(c.card.primary_photo_r2_key), ...((c.card.showcase_photo_r2_keys as unknown[] | null) ?? []).map(s)].filter(Boolean).map((photo) => ({ photo })),
  },
} satisfies Record<string, List>;

const rowsIn = (l: List, b: Boxes): Record<string, string>[] => {
  const first = b[l.fields[0]!] ?? [];
  return first
    .map((_, i) => Object.fromEntries(l.fields.map((f) => [f, (b[f]?.[i] ?? '').trim()])))
    .filter((r) => r[l.fields[0]!] !== '');
};
/** The gallery posts its first photo and the rest under two names; here they are one list, in order. */
const withPhotos = (b: Boxes): Boxes => ({ ...b, photo: [...(b.primary_photo_r2_key ?? []), ...(b.showcase_photo_r2_keys ?? [])] });

type Keyed = { id: string; row: Record<string, string> };
/** The same line twice in a list is the first and the second of them. */
function keyed(l: List, rows: Record<string, string>[]): Keyed[] {
  const seen = new Map<string, number>();
  return rows.map((row) => {
    const id = l.id(row);
    const n = (seen.get(id) ?? 0) + 1;
    seen.set(id, n);
    return { id: `${id}#${n}`, row };
  });
}

function mergeList(l: List, base: Boxes, mine: Boxes, opened: CardState, now: CardState): { rows: Record<string, string>[]; lines: string[] } {
  const b = keyed(l, rowsIn(l, base));
  const m = keyed(l, rowsIn(l, mine));
  const was = new Map(keyed(l, l.now(opened)).map((k) => [k.id, k.row]));
  const atBase = new Map(b.map((k) => [k.id, k.row]));
  // A line that did not move on the server is spelled as this page spelled it, so only a real change counts as one.
  const n = keyed(l, l.now(now)).map((k) => (atBase.has(k.id) && sameValue(was.get(k.id), k.row) ? { id: k.id, row: atBase.get(k.id)! } : k));

  // Ids become plain tokens for the merge: its paths are written with dots.
  const tokens = new Map<string, string>();
  const token = (id: string) => tokens.get(id) ?? (tokens.set(id, `t${tokens.size}`), tokens.get(id)!);
  const pack = (ks: Keyed[]) =>
    ks.map(({ id, row }) => {
      const boxes: Record<string, unknown> = { ...row };
      if (l.together) {
        const [a, c] = l.together;
        boxes[a] = [row[a], row[c]];
        delete boxes[c];
      }
      return { id: token(id), boxes };
    });
  const merged = mergeFromBase(pack(b), pack(m), pack(n));
  const rows = (merged.value as { boxes: Record<string, unknown> }[]).map(({ boxes }) => {
    const row = { ...boxes } as Record<string, string>;
    if (l.together) {
      const [a, c] = l.together;
      const pair = boxes[a] as [string, string];
      row[a] = pair[0];
      row[c] = pair[1];
    }
    return row;
  });

  const byToken = (ks: Keyed[]) => new Map(ks.map((k) => [token(k.id), k.row]));
  const mineOf = byToken(m);
  const nowOf = byToken(n);
  const after = new Map((merged.value as { id: string }[]).map((v, i) => [v.id, rows[i]!]));
  const lines = [...new Set(merged.clashed.map((p) => p.split('.')[0]!))].map((t) => {
    const theirs = nowOf.get(t);
    const name = l.name(theirs ?? mineOf.get(t)!);
    if (!theirs) return `${name} was taken out ${ELSEWHERE}. It is still on the card, as you changed it.`;
    const kept = after.get(t);
    if (!kept) return `${name} was changed ${ELSEWHERE}. You took it out.`;
    const [a, c] = [l.words(theirs), l.words(kept)];
    return a === c ? `${name} was changed ${ELSEWHERE}. The card now has yours.` : `${name} was changed to ${a} ${ELSEWHERE}. It now says ${c}.`;
  });
  return { rows, lines };
}

const ELSEWHERE = 'on another screen a moment ago';

export type MergedCard = {
  /** What the save goes on with: the posted form, with what others changed since in it. */
  form: FormData;
  /** One line for each part both changed. */
  lines: string[];
  /** The two changes together make a card that cannot stand; nothing is saved. */
  refusal: string | null;
};

/** Work one posted card out over what stands `now`. */
export function mergeCard(start: { base: Boxes; opened: CardState }, posted: FormData, now: CardState): MergedCard {
  const form = new FormData();
  for (const [k, v] of posted) if (k !== CARD_BASE_FIELD && k !== CARD_OPENED_FIELD) form.append(k, v);
  const base = withPhotos(start.base);
  const mine = withPhotos(boxesOf(form));
  const { opened } = start;
  const lines: string[] = [];
  const put = (name: string, values: readonly string[]) => {
    form.delete(name);
    for (const v of values) form.append(name, v);
  };
  const touched = (name: string) => !sameValue(base[name] ?? [], mine[name] ?? []);
  const moved = (column: string) => !sameValue(opened.card[column], now.card[column]);
  const boxOf = (f: Box, c: CardState) => (f.put ?? text)(c.card[f.name]);

  const one = (f: Box) => {
    if (!moved(f.name)) return;
    const theirs = boxOf(f, now);
    if (!touched(f.name)) return put(f.name, theirs);
    if (sameValue(theirs, mine[f.name] ?? [])) return;
    const say = (v: string | undefined) => (f.money ? peso(v) : v || 'empty');
    lines.push(
      f.long
        ? `${f.label} was changed ${ELSEWHERE}. The card now has yours.`
        : `${f.label} was changed to ${say(theirs[0])} ${ELSEWHERE}. It now says ${say(mine[f.name]?.[0])}.`,
    );
  };
  ALONE.forEach(one);

  const list = (key: keyof typeof LISTS): boolean => {
    const l: List = LISTS[key];
    if (sameValue(l.now(opened), l.now(now))) return false; // nobody else touched it
    const r = mergeList(l, base, mine, opened, now);
    lines.push(...r.lines);
    if (key === 'photos') {
      const refs = r.rows.map((x) => x.photo!);
      put('primary_photo_r2_key', refs.slice(0, 1));
      put('showcase_photo_r2_keys', refs.slice(1));
    } else for (const f of l.fields) put(f, r.rows.map((x) => x[f] ?? ''));
    return true;
  };

  // 💰 THE PRICE. The way of pricing changed on either side: its boxes go together. Otherwise box by box.
  const bracketsMoved = !sameValue(opened.brackets, now.brackets);
  const bracketsTouched = LISTS.brackets.fields.some(touched);
  let bracketsMerged = false;
  if (moved('pricing_basis') || touched('pricing_basis')) {
    const theyMoved = bracketsMoved || moved('pricing_basis') || PRICE.some((f) => moved(f.name));
    const iTouched = bracketsTouched || touched('pricing_basis') || PRICE.some((f) => touched(f.name));
    if (theyMoved && !iTouched) {
      put('pricing_basis', text(now.card.pricing_basis));
      for (const f of PRICE) put(f.name, boxOf(f, now));
      const rows = LISTS.brackets.now(now);
      for (const f of LISTS.brackets.fields) put(f, rows.map((r) => (r as Record<string, string>)[f] ?? ''));
    } else if (theyMoved) {
      lines.push(`The price was changed to ${priceWords(now.card)} ${ELSEWHERE}. The card now has yours.`);
    }
  } else {
    PRICE.forEach(one);
    bracketsMerged = list('brackets') && bracketsTouched;
  }

  list('inclusions');
  list('addons');
  list('discounts');
  list('links');
  list('photos');

  // One thing of several boxes: whole, this save's or the other's.
  const whole = (label: string, boxes: readonly Box[]) => {
    if (!boxes.some((f) => moved(f.name))) return;
    if (!boxes.some((f) => touched(f.name))) return boxes.forEach((f) => put(f.name, boxOf(f, now)));
    if (boxes.some((f) => !sameValue(boxOf(f, now), mine[f.name] ?? []))) lines.push(`${label} was changed ${ELSEWHERE}. The card now has yours.`);
  };
  whole('The gift', [
    { name: 'includes_setnayan_gift', label: '', put: (v) => [v === true ? 'on' : 'off'] },
    { name: 'gift_pack_code', label: '' },
  ]);
  whole('Transport', [
    { name: 'transport_included', label: '', put: tick },
    { name: 'transport_flat_fee_php', label: '' },
  ]);

  // 💳 The payment plan. Untouched here: what stands is written back as it stands, and the plan it follows is not asked about.
  const planTouched = PLAN_BOXES.some(touched);
  const planMoved = moved('pay_plan_id') || !sameValue(opened.schedule, now.schedule);
  if (!planTouched) {
    for (const f of PLAN_BOXES) form.delete(f);
    const rows = now.schedule.map((r) => rowToDraft(r as unknown as PaymentScheduleItemRow));
    put('schedule_present', ['1']);
    put('item_label', rows.map((r) => r.label));
    put('item_amount_kind', rows.map((r) => r.amount_kind));
    put('item_value', rows.map((r) => s(r.amount_kind === 'percent' ? r.percent : r.amount_php)));
    put('item_due_anchor', rows.map((r) => s(r.due_anchor)));
    put('item_due_offset_days', rows.map((r) => s(r.due_offset_days)));
    put('item_downpayment_non_refundable', rows.map((r) => (r.downpayment_non_refundable ? '1' : '0')));
    put('item_no_show_forfeit', rows.map((r) => (r.no_show_forfeit ? '1' : '0')));
    put('item_refund_window_days', rows.map((r) => s(r.refund_window_days)));
    put('item_cancellation_terms', rows.map((r) => s(r.cancellation_terms)));
  } else if (planMoved) {
    lines.push(`The payment plan was changed ${ELSEWHERE}. The card now has yours.`);
  }

  // 👁 Couples can see it: turned on or off by somebody else, or by Setnayan, it stays as they left it.
  if (moved('is_active') && !touched('publish')) put('publish', [now.card.is_active === true ? 'true' : 'false']);

  // 🧩 The service's details are the shop's, saved by name: only the ones touched here are sent.
  const keys = (mine.refinement_keys?.[0] ?? '').split(',').filter((k) => k && touched(`field__${k}`));
  if (keys.length > 0) put('refinement_keys', [keys.join(',')]);
  else form.delete('refinement_keys');

  const refusal =
    bracketsMerged && overlaps(LISTS.brackets, boxesOf(form)) && !overlaps(LISTS.brackets, mine)
      ? 'The prices by guest count were changed on another screen too, and together two of them cover the same guests. Nothing was saved. Open the card again to see what it says now.'
      : null;
  return { form, lines, refusal };
}

const PLAN_BOXES = [
  'schedule_present', 'pay_plan_present', 'pay_plan_id', 'pay_plan_edited', 'pay_plan_scope', 'pay_plan_save_name', 'pay_plan_apply_to',
  'item_label', 'item_amount_kind', 'item_value', 'item_due_anchor', 'item_due_offset_days', 'item_downpayment_non_refundable',
  'item_no_show_forfeit', 'item_refund_window_days', 'item_cancellation_terms',
] as const;

/** A price in a few words, for the line that says it was replaced. */
function priceWords(c: Row): string {
  const p = (v: unknown) => peso(s(v));
  if (c.pricing_basis === 'per_pax') return `${p(c.per_pax_price_php)} per guest`;
  if (c.pricing_basis === 'per_hour') return `${p(c.hour_base_php)} by the hour`;
  if (c.pricing_basis === 'per_unit') return `${p(c.unit_base_php)} by the unit`;
  return p(c.starting_price_php);
}

function overlaps(l: List, b: Boxes): boolean {
  const spans = rowsIn(l, b)
    .map((r) => [Number(r.bracket_min_pax || 0), r.bracket_max_pax ? Number(r.bracket_max_pax) : Infinity] as const)
    .sort((x, y) => x[0] - y[0]);
  return spans.some((x, i) => i > 0 && x[0] <= spans[i - 1]![1]);
}
