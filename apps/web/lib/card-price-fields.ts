/**
 * card-price-fields.ts — the price of a service card, read from its form: the way of pricing, its own boxes, and the
 * "from" price worked out from them. Moved word for word out of the card's save (a server action file, which no test
 * can call), so the "from" price is always worked out from the card as it is written, after `lib/card-merge.ts`.
 */
type FormData = { get(name: string): unknown };
type FormDataEntryValue = unknown;

export function parseInt0OrNull(raw: FormDataEntryValue | null): number | null {
  if (typeof raw !== 'string') return null;
  const t = raw.trim();
  if (t.length === 0) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) {
    throw new Error('Numeric fields must be non-negative whole numbers.');
  }
  return n;
}

/** Positive number, fractional allowed (for min_hours; DB CHECK is > 0). Blank → null. */
export function parsePosNumOrNull(raw: FormDataEntryValue | null): number | null {
  if (typeof raw !== 'string') return null;
  const t = raw.trim();
  if (t.length === 0) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0) {
    throw new Error('Minimum hours must be a positive number.');
  }
  return n;
}

export type PricingBasis = 'fixed' | 'per_pax' | 'per_hour' | 'per_unit';

/**
 * Parse the pricing-basis fields (service-card redesign · Phase 3a). Only the
 * active basis's inputs are submitted (the client unmounts the others); this
 * nulls the inactive columns and recomputes starting_price_php as the synced
 * "from ₱X" anchor Explore + the couple budget read.
 *   • fixed    → the entered flat price (+ adaptive-pax base/surcharge).
 *   • per_pax  → anchor = per-guest rate × minimum pax.
 *   • per_hour → anchor = the base (which covers the minimum block).
 *   • per_unit → anchor = the base (which covers the initial units) — Card Maker part 7. Custom = per_unit + a word.
 *     Each extra left blank fills in as base ÷ initial units (owner 17 Nov: "fills in by itself · you can change it").
 *   Max (per_pax · per_hour · per_unit): a whole number MORE than the starting number, or blank = no limit. The
 *   database refuses anything else (`vendor_services_price_max_above_the_start`); this says it in words first.
 */
export function parsePricingFields(formData: FormData): {
  pricing_basis: PricingBasis;
  starting_price_php: number | null;
  base_pax: number | null;
  added_pax_price_php: number | null;
  per_pax_price_php: number | null;
  min_pax: number | null;
  hour_base_php: number | null;
  min_hours: number | null;
  extra_hour_php: number | null;
  unit_word: string | null;
  unit_base_php: number | null;
  initial_units: number | null;
  extra_unit_php: number | null;
  price_max: number | null;
} {
  const rawBasis = String(formData.get('pricing_basis') ?? 'fixed');
  const pricing_basis: PricingBasis =
    rawBasis === 'per_pax' || rawBasis === 'per_hour' || rawBasis === 'per_unit' ? rawBasis : 'fixed';

  const out = {
    pricing_basis,
    starting_price_php: null as number | null,
    base_pax: null as number | null,
    added_pax_price_php: null as number | null,
    per_pax_price_php: null as number | null,
    min_pax: null as number | null,
    hour_base_php: null as number | null,
    min_hours: null as number | null,
    extra_hour_php: null as number | null,
    unit_word: null as string | null,
    unit_base_php: null as number | null,
    initial_units: null as number | null,
    extra_unit_php: null as number | null,
    price_max: null as number | null,
  };

  if (pricing_basis === 'fixed') {
    out.starting_price_php = parseInt0OrNull(formData.get('starting_price_php'));
    const bp = parseInt0OrNull(formData.get('base_pax'));
    out.base_pax = bp && bp > 0 ? bp : null;
    out.added_pax_price_php = parseInt0OrNull(formData.get('added_pax_price_php'));
  } else if (pricing_basis === 'per_pax') {
    out.per_pax_price_php = parseInt0OrNull(formData.get('per_pax_price_php'));
    const mp = parseInt0OrNull(formData.get('min_pax'));
    out.min_pax = mp && mp > 0 ? mp : null;
    // "From" price: the rate × the supplier's own minimum; with no minimum it is the per-guest rate itself (no guessed count).
    out.starting_price_php =
      out.per_pax_price_php == null ? null : out.min_pax != null ? out.per_pax_price_php * out.min_pax : out.per_pax_price_php;
  } else if (pricing_basis === 'per_hour') {
    out.hour_base_php = parseInt0OrNull(formData.get('hour_base_php'));
    out.min_hours = parsePosNumOrNull(formData.get('min_hours'));
    out.extra_hour_php = parseInt0OrNull(formData.get('extra_hour_php'));
    out.starting_price_php = out.hour_base_php;
  } else {
    const rawWord = formData.get('unit_word');
    if (typeof rawWord === 'string' && rawWord.trim() !== '') {
      const w = rawWord.trim();
      if (w.length > 24 || /[0-9<>]/.test(w)) throw new Error('What you charge per: up to 24 letters, no numbers.');
      out.unit_word = w;
    }
    const base = parseInt0OrNull(formData.get('unit_base_php'));
    const initial = parseInt0OrNull(formData.get('initial_units'));
    if (base == null || base <= 0) throw new Error('Type the base price.');
    if (initial == null || initial <= 0) throw new Error('Type how many the base price covers.');
    out.unit_base_php = base;
    out.initial_units = initial;
    const extra = parseInt0OrNull(formData.get('extra_unit_php'));
    out.extra_unit_php = extra ?? Math.round(base / initial);
    out.starting_price_php = base;
  }
  if (pricing_basis !== 'fixed') {
    const rawMax = formData.get('price_max');
    if (typeof rawMax === 'string' && rawMax.trim() !== '') {
      const t = rawMax.trim().replace(/,/g, '');
      const max = /^\d+$/.test(t) ? Number(t) : Number.NaN;
      if (!Number.isFinite(max) || max <= 0) throw new Error('Max must be a whole number, or empty for no limit.');
      const startN = pricing_basis === 'per_pax' ? out.min_pax : pricing_basis === 'per_hour' ? out.min_hours : out.initial_units;
      if (max <= (startN ?? 0)) throw new Error('Max must be more than the starting number.');
      out.price_max = max;
    }
  }
  return out;
}
