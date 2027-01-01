'use client';

import { bracketsRefusal } from '@/lib/price-brackets';
import { useRef, useState } from 'react';
import { ChevronDown, Gift, Layers, Plus, Tag, X } from 'lucide-react';
import { PillButton, PillTrack } from '@/app/_components/pill-track';
import { ChosenRow, FormRows } from '@/app/_components/form-row';
import { linesToAdd, templateLines, type IncludedTemplate } from '@/lib/included-templates';
import { AddLineRow, LineRow } from '@/app/_components/form-row-line';
import { SwipeToDelete } from '@/app/_components/swipe-to-delete';
import { pushUndo } from '@/app/dashboard/[eventId]/guests/_components/undo-store';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { InfoTip } from '@/app/_components/info-tip';

/**
 * Repeatable list editors for a service card (service-card redesign · Phase 3b).
 *
 * Each editor is a nested block INSIDE the main service form (create /
 * inline-edit). It manages its own row state client-side and renders parallel,
 * index-aligned HIDDEN inputs the server action reads via formData.getAll(…):
 *
 *   • InclusionsEditor    → inclusion_label[]   (words only — no peso, owner 11 Nov 2026)
 *   • DiscountsEditor     → discount_type[] · discount_rate[] · discount_unit[]
 *                           · discount_min_lead_months[] · discount_expires_at[]
 *                           · discount_conditions_md[]
 *   • PriceBracketsEditor → bracket_min_pax[] · bracket_max_pax[] · bracket_price[]
 *
 * The server action does a replace-all (DELETE by service+profile, INSERT) into
 * the matching child table. Fully-blank rows are ignored server-side; the
 * validation contract (rate>0, promo needs expiry, label 1–80, max≥min) is
 * enforced there too. These editors do NOT render their own <form> — they submit
 * as part of the enclosing form (unlike AddonsEditor, which is standalone).
 *
 * The visual idiom mirrors pricing-basis-editor.tsx / coverage-panel.tsx:
 * editorial palette CSS vars, Lucide icons, the shared `input-field` class.
 */

const line = 'var(--m-line)';

// ── Discount labels (mirrors services-manager.tsx's DISCOUNT_TYPE_LABELS) ─────
export type DiscountType =
  | 'early_booking'
  | 'off_peak'
  | 'bundle'
  | 'promo'
  | 'returning';

const DISCOUNT_TYPE_LABELS: Record<DiscountType, string> = {
  early_booking: 'Early Booking',
  off_peak: 'Off-Peak',
  bundle: 'Package Bundle',
  promo: 'Limited-Time Promo',
  returning: 'Returning Client',
};
const DISCOUNT_TYPE_KEYS = Object.keys(DISCOUNT_TYPE_LABELS) as DiscountType[];

function RowRemove({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border"
      style={{ borderColor: line, color: 'var(--m-slate)' }}
    >
      <X className="h-4 w-4" strokeWidth={1.75} />
    </button>
  );
}

function AddRowButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="sn-press inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold"
      style={{ color: 'var(--m-orange-2)' }}
    >
      <Plus className="h-4 w-4" strokeWidth={2} />
      {children}
    </button>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// 1 · InclusionsEditor — what the price includes, WORDS ONLY
//
// 🚫 NO PESO ON AN INCLUDED LINE (owner 11 Nov 2026, verbatim: "The inclusions should not have a price i think because
// if it had a price, then it should be a service card. And this should be a bundle instead?" · "They only get price for
// the service?" — yes). The "Worth" row and the "₱X free" it fed are gone; a priced thing is its own service card (and
// two cards together are a bundle) or an Extra. The stored `worth_php` column is kept, hidden — never shown, never
// asked. 🔒 lib/an-included-line-has-no-price.test.ts
// ════════════════════════════════════════════════════════════════════════════
export type InclusionDraft = { label: string };
type InclusionRow = InclusionDraft & { key: number };

export function InclusionsEditor({
  initial,
  bare = false,
  templates,
}: {
  initial: InclusionDraft[];
  /**
   * 📋 Setnayan's starting lists for this service ("Quick Forms", DECISION_LOG 2026-11-17 4906a9a8 + 7596f63a) — the
   * maker's "Load ▾ From Setnayan". Picking one ADDS its lines under what is typed (a line already there is not added
   * twice); nothing is replaced and nothing is written until the card's save. `undefined` = not offered here ·
   * `null` = the read was refused (said, never shown as "none") · `[]` = this service has none.
   */
  templates?: IncludedTemplate[] | null;
  /**
   * The rows only, open, with ONE line ready to type when there is none (the simpler maker's "What's included ·
   * One line is enough", 2026-10-14) — no second fold inside the maker's own. Same field names.
   */
  bare?: boolean;
}) {
  const nextKey = useRef(Math.max(initial.length, 1));
  const [rows, setRows] = useState<InclusionRow[]>(
    initial.length > 0 || !bare
      ? initial.map((r, i) => ({ key: i, ...r }))
      : [{ key: 0, label: '' }],
  );

  const add = () =>
    setRows((cur) => [...cur, { key: nextKey.current++, label: '' }]);
  const remove = (key: number) => setRows((cur) => cur.filter((r) => r.key !== key));

  if (bare) {
    /* ✍ THE MAKER'S LINES ARE ROWS OF THE ONE FIELD TEMPLATE (`TypedRow`, owner 1 Nov 2026: every field follows it).
       Each line is ONE row — what is included — posting `inclusion_label`. No worth row (owner 11 Nov 2026). */
    const patch = (key: number, next: Partial<InclusionDraft>) =>
      setRows((cur) => cur.map((r) => (r.key === key ? { ...r, ...next } : r)));
    /**
     * 👈 A LINE LEAVES BY ITS SWIPE, WITH UNDO (owner 7 Nov 2026 on the makers: *"all swipe to delete works"*; makers
     * prototype § 3 "Rows … are removed by swiping left, with Undo. No row buttons"). THE ONE SWIPE (`SwipeToDelete`)
     * and the shipped Undo toast (`undo-store`) — the maker mounts the toast host. Nothing is written until the card's
     * save, so Undo simply puts the line back where it was.
     */
    const swipeOut = (row: InclusionRow) => {
      const at = rows.findIndex((r) => r.key === row.key);
      remove(row.key);
      pushUndo({
        label: row.label.trim() ? `“${row.label.trim()}” removed` : 'Line removed',
        undo: async () => {
          setRows((cur) => {
            if (cur.some((r) => r.key === row.key)) return cur;
            const next = [...cur];
            next.splice(at < 0 ? next.length : Math.min(at, next.length), 0, row);
            return next;
          });
        },
      });
    };
    /* 📐 ONE FORM (ruling 6058, prototype `card_maker_one_form_2026-11-11`): each line is ONE row whose words stand where a
       row's name stands (`LineRow`), and "Add a line" is the list's last row (`AddLineRow`) — no floating pill. The hint
       ("Every line is part of the price · swipe a line left to remove it") moved into the section's ⓘ in the maker. */
    return (
      <div data-inclusions-bare="">
        <FormRows width="narrow">
          {rows.map((r, i) => (
            <SwipeToDelete
              key={r.key}
              label={`Remove ${r.label.trim() || `line ${i + 1}`}`}
              word="Remove"
              radiusClass="rounded-none"
              /* The bare list sits inside the maker's framed group (HYBRID), so its face wears the frame's ground —
                 the page's cream showed as a darker inset in dark mode. */
              surfaceClass="bg-[rgb(var(--sn-frame-bg))]"
              onDelete={() => swipeOut(r)}
            >
              <div data-inclusion-line="">
                <LineRow
                  words={r.label}
                  wordsName={`Included ${i + 1}`}
                  wordsField="inclusion_label"
                  wordsMax={80}
                  onKeepWords={(t) => patch(r.key, { label: t })}
                  data="inclusion-label"
                />
              </div>
            </SwipeToDelete>
          ))}
          <div data-inclusion-add="">
            <AddLineRow label="Add a line" onAdd={add} data="inclusion-add" />
          </div>
          {templates === null ? (
            <p className="px-1 py-2 text-[13px] text-ink/60" role="status" data-inclusion-templates-unread="">
              Setnayan’s starting lists could not be read just now.
            </p>
          ) : templates && templates.length > 0 ? (
            <div data-inclusion-load="">
              <ChosenRow
                name="From Setnayan"
                about={{ title: 'From Setnayan', words: 'Setnayan’s starting list for this service. It adds lines under yours; change or swipe away any of them.' }}
                value={null}
                buttonText="Pick…"
                options={templates.map((t) => ({ key: t.id, label: t.name }))}
                onPick={(id) => {
                  const t = templates.find((x) => x.id === id);
                  if (!t) return;
                  setRows((cur) => {
                    const kept = cur.filter((r) => r.label.trim() !== '');
                    const add = linesToAdd(kept.map((r) => r.label), templateLines(t.rows));
                    return [...kept, ...add.map((label) => ({ key: nextKey.current++, label }))];
                  });
                }}
                data="inclusion-load"
              />
            </div>
          ) : null}
        </FormRows>
      </div>
    );
  }

  return (
    <details className="border-t" style={{ borderColor: line }} open={rows.length > 0}>
      <summary className="flex min-h-11 cursor-pointer select-none items-center justify-between gap-2 px-1 py-2.5">
        <span
          className="flex items-center gap-2 text-sm font-medium"
          style={{ color: 'var(--m-ink)' }}
        >
          <Gift aria-hidden className="h-4 w-4" strokeWidth={1.75} style={{ color: 'var(--m-slate)' }} />
          What&rsquo;s included
          {rows.length > 0 ? (
            <span
              className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums"
              style={{ background: 'var(--m-orange-4)', color: 'var(--m-orange-deep)' }}
            >
              {rows.length}
            </span>
          ) : null}
        </span>
        <ChevronDown aria-hidden className="h-4 w-4" strokeWidth={1.75} style={{ color: 'var(--m-slate-3)' }} />
      </summary>
      <div className="space-y-3 px-1 pb-3 pt-1">
        <InfoTip label="What your price already includes, in words." labelAs="p" labelClassName="text-xs text-[color:var(--m-slate-2)]" align="start">
          A line has no price of its own &mdash; something you charge for is its own service card or a priced
          Add-on below.
        </InfoTip>

        {rows.length > 0 ? (
          <div className="space-y-2">
            {rows.map((r) => (
              <div key={r.key} className="flex items-center gap-2">
                <input
                  name="inclusion_label"
                  defaultValue={r.label}
                  maxLength={80}
                  className="input-field flex-[2]"
                />
                <RowRemove onClick={() => remove(r.key)} label="Remove inclusion" />
              </div>
            ))}
          </div>
        ) : null}

        <AddRowButton onClick={add}>Add inclusion</AddRowButton>
      </div>
    </details>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// 2 · DiscountsEditor — multiple discounts (couple sees the best they qualify for)
// ════════════════════════════════════════════════════════════════════════════
export type DiscountDraft = {
  discount_type: DiscountType | '';
  rate: string;
  unit: 'pct' | 'php';
  /**
   * Early-booking LADDER rung: how many months ahead the couple must book for
   * this tier (owner-locked 2026-07-27). Several early_booking rows on one
   * service ARE the ladder — 12 → −15%, 6 → −10% — and the couple's event date
   * picks the rung automatically. '' = no threshold (and the only value the
   * other four discount types ever carry). OPTIONAL on the draft so any surface
   * building drafts today keeps compiling unchanged.
   */
  min_lead_months?: string;
  /** YYYY-MM-DD (date input value) or ''. */
  expires_at: string;
  conditions_md: string;
};
type DiscountRow = DiscountDraft & { key: number };

/** The owner's example ladder, used only to seed a freshly added rung. */
const LADDER_SEED_RUNGS = ['12', '6', '3'] as const;

/**
 * The next unused rung for a newly added Early Booking row. Purely a
 * convenience default — the vendor can type anything, and blank is valid
 * ("no threshold", today's behaviour).
 */
function nextLadderRung(rows: ReadonlyArray<DiscountRow>): string {
  const taken = new Set(
    rows
      .filter((r) => r.discount_type === 'early_booking')
      .map((r) => (r.min_lead_months ?? '').trim()),
  );
  return LADDER_SEED_RUNGS.find((m) => !taken.has(m)) ?? '';
}

export function DiscountsEditor({ initial }: { initial: DiscountDraft[] }) {
  // ⛔ The off-season seed left (DECISION_LOG 2026-11-11 "NO OFF-SEASON OFFER BUILD — THE OFFER MAKER ALREADY SOLVES
  // IT"): an off-season offer is made in the Offer Maker (Who gets it → Event date in a season), never typed per card.
  const seeded: DiscountDraft[] = initial;

  const nextKey = useRef(seeded.length);
  const [rows, setRows] = useState<DiscountRow[]>(
    seeded.map((r, i) => ({ key: i, ...r })),
  );

  const add = () =>
    setRows((cur) => [
      ...cur,
      {
        key: nextKey.current++,
        discount_type: 'early_booking',
        rate: '',
        unit: 'pct',
        // Seed the next rung of the owner's example ladder (12 → 6 → 3) so
        // "Add discount" twice builds a real ladder instead of two identical
        // 12-month tiers. Once those are taken, leave it blank to type.
        min_lead_months: nextLadderRung(cur),
        expires_at: '',
        conditions_md: '',
      },
    ]);
  const remove = (key: number) => setRows((cur) => cur.filter((r) => r.key !== key));
  const patch = (key: number, next: Partial<DiscountDraft>) =>
    setRows((cur) => cur.map((r) => (r.key === key ? { ...r, ...next } : r)));

  return (
    <details className="border-t" style={{ borderColor: line }} open={rows.length > 0}>
      <summary className="flex min-h-11 cursor-pointer select-none items-center justify-between gap-2 px-1 py-2.5">
        <span
          className="flex items-center gap-2 text-sm font-medium"
          style={{ color: 'var(--m-ink)' }}
        >
          <Tag aria-hidden className="h-4 w-4" strokeWidth={1.75} style={{ color: 'var(--m-slate)' }} />
          Discounts
          {rows.length > 0 ? (
            <span
              className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums"
              style={{ background: 'var(--m-orange-4)', color: 'var(--m-orange-deep)' }}
            >
              {rows.length}
            </span>
          ) : null}
        </span>
        <ChevronDown aria-hidden className="h-4 w-4" strokeWidth={1.75} style={{ color: 'var(--m-slate-3)' }} />
      </summary>
      <div className="space-y-3 px-1 pb-3 pt-1">
        <InfoTip label="Add as many as you like." labelAs="p" labelClassName="text-xs text-[color:var(--m-slate-2)]" align="start">
          Clients are shown the single best discount they qualify for. A Limited-Time Promo needs an expiry date.
        </InfoTip>
        <InfoTip label="Add more than one Early Booking row to build a ladder." labelAs="p" labelClassName="text-xs text-[color:var(--m-slate-2)]" align="start">
          For example, a bigger discount the further ahead they book. The client&rsquo;s event date
          picks their tier automatically and names it on your card
          (&ldquo;Booked 6+ months ahead · −10%&rdquo;); you still confirm the
          final price in your reply.
        </InfoTip>

        {rows.length > 0 ? (
          <div className="space-y-3">
            {rows.map((r) => (
              <div
                key={r.key}
                className="space-y-2 bg-[rgb(var(--sn-frame-bg))] rounded-[var(--sn-frame-radius)] shadow-sn-frame p-3"
              >
                <div className="flex items-center gap-2">
                  {/* The house dropdown in place of a raw <select>; the hidden input posts the SAME
                      `discount_type` value per row (a blank row posts the first type, as the select did). */}
                  <input type="hidden" name="discount_type" value={r.discount_type || DISCOUNT_TYPE_KEYS[0]} />
                  <PickMenu
                    label="Discount type"
                    value={r.discount_type || DISCOUNT_TYPE_KEYS[0] || null}
                    options={DISCOUNT_TYPE_KEYS.map((key) => ({ key, label: DISCOUNT_TYPE_LABELS[key] }))}
                    onPick={(key) => patch(r.key, { discount_type: key as DiscountType })}
                    dataAttr="data-discount-type"
                    className="min-h-11 flex-1"
                  />
                  <RowRemove onClick={() => remove(r.key)} label="Remove discount" />
                </div>

                {/* Lead-time LADDER rung (owner-locked 2026-07-27) — only an
                    Early Booking tier has a threshold. A hidden input ALWAYS
                    carries the value (same idiom as the unit toggle below) so
                    getAll() stays index-aligned across every row regardless of
                    type; the visible field is nameless and just drives state. */}
                <input
                  type="hidden"
                  name="discount_min_lead_months"
                  value={r.discount_type === 'early_booking' ? (r.min_lead_months ?? '') : ''}
                />
                {r.discount_type === 'early_booking' ? (
                  <label className="flex items-center gap-2">
                    <span
                      className="shrink-0 text-[11px] font-medium"
                      style={{ color: 'var(--m-slate)' }}
                    >
                      Book ≥
                    </span>
                    <input
                      value={r.min_lead_months ?? ''}
                      onChange={(e) => patch(r.key, { min_lead_months: e.target.value })}
                      type="number"
                      min={1}
                      step={1}
                      className="input-field w-24"
                      aria-label="Months ahead the client must book for this tier"
                    />
                    <span className="text-[11px]" style={{ color: 'var(--m-slate)' }}>
                      months ahead
                    </span>
                  </label>
                ) : null}

                <div className="flex items-center gap-2">
                  <input
                    name="discount_rate"
                    defaultValue={r.rate}
                    type="number"
                    min={0.01}
                    step="any"
                    className="input-field flex-1"
                    aria-label="Discount amount"
                  />
                  {/* Unit toggle — a hidden input carries the value so getAll()
                      stays index-aligned regardless of which button is active. */}
                  <input type="hidden" name="discount_unit" value={r.unit} />
                  <PillTrack role="group" aria-label="Discount unit">
                    {(['pct', 'php'] as const).map((u) => {
                      const on = r.unit === u;
                      return (
                        <PillButton key={u} on={on} onClick={() => patch(r.key, { unit: u })} aria-pressed={on} className="px-3">
                          {u === 'pct' ? '%' : '₱'}
                        </PillButton>
                      );
                    })}
                  </PillTrack>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="block space-y-1">
                    <span className="block text-[11px] font-medium" style={{ color: 'var(--m-slate)' }}>
                      Expiry {r.discount_type === 'promo' ? '(required)' : '(optional)'}
                    </span>
                    <input
                      name="discount_expires_at"
                      defaultValue={r.expires_at}
                      type="date"
                      className="input-field"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="block text-[11px] font-medium" style={{ color: 'var(--m-slate)' }}>
                      Conditions (optional)
                    </span>
                    <input
                      name="discount_conditions_md"
                      defaultValue={r.conditions_md}
                      maxLength={1000}
                      className="input-field"
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
        ) : (
          // Anchor rows so getAll() sees zero entries → a clean replace-all-clear.
          <p className="text-xs" style={{ color: 'var(--m-slate-3)' }}>
            No discounts yet.
          </p>
        )}

        <AddRowButton onClick={add}>Add discount</AddRowButton>
      </div>
    </details>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// 3 · PriceBracketsEditor — Fixed-basis pax tiers (one open row = a flat price)
// ════════════════════════════════════════════════════════════════════════════
export type BracketDraft = { min_pax: string; max_pax: string; price: string };
type BracketRow = BracketDraft & { key: number };

export function PriceBracketsEditor({ initial }: { initial: BracketDraft[] }) {
  const nextKey = useRef(initial.length);
  const [rows, setRows] = useState<BracketRow[]>(
    initial.map((r, i) => ({ key: i, ...r })),
  );

  const add = () =>
    setRows((cur) => [
      ...cur,
      { key: nextKey.current++, min_pax: '', max_pax: '', price: '' },
    ]);
  const remove = (key: number) => {
    setRows((cur) => cur.filter((r) => r.key !== key));
    setSaid(null);
  };
  /** 👥 Two prices for one guest count, said as soon as a box is left — the save refuses it in the same words. */
  const [said, setSaid] = useState<string | null>(null);
  const check = (box: HTMLElement) => {
    const values = (name: string) => Array.from(box.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`), (i) => i.value.trim());
    const [mins, maxes] = [values('bracket_min_pax'), values('bracket_max_pax')];
    const whole = (v: string | undefined) => (v ? Number(v) : null);
    setSaid(bracketsRefusal(values('bracket_price').flatMap((p, i) => (p ? [{ min_pax: whole(mins[i]), max_pax: whole(maxes[i]), price_php: Number(p) }] : []))));
  };

  return (
    <details className="border-t" style={{ borderColor: line }} open={rows.length > 0}>
      <summary className="flex min-h-11 cursor-pointer select-none items-center justify-between gap-2 px-1 py-2.5">
        <span
          className="flex items-center gap-2 text-sm font-medium"
          style={{ color: 'var(--m-ink)' }}
        >
          <Layers aria-hidden className="h-4 w-4" strokeWidth={1.75} style={{ color: 'var(--m-slate)' }} />
          Price by guest count
          {rows.length > 0 ? (
            <span
              className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums"
              style={{ background: 'var(--m-orange-4)', color: 'var(--m-orange-deep)' }}
            >
              {rows.length}
            </span>
          ) : null}
        </span>
        <ChevronDown aria-hidden className="h-4 w-4" strokeWidth={1.75} style={{ color: 'var(--m-slate-3)' }} />
      </summary>
      <div className="space-y-3 px-1 pb-3 pt-1">
        <InfoTip label="Optional. Set a locked price per venue-size band." labelAs="p" labelClassName="text-xs text-[color:var(--m-slate-2)]" align="start">
          One row with a blank &ldquo;up to&rdquo; is a single flat price. Your card&rsquo;s
          &ldquo;from ₱X&rdquo; shows the lowest bracket. Leave empty to use the
          Starting price above.
        </InfoTip>

        {rows.length > 0 ? (
          <div className="space-y-2" onChange={() => setSaid(null)} onBlur={(e) => { if (e.target instanceof HTMLInputElement && e.target.value !== e.target.defaultValue) check(e.currentTarget); }}>
            {/* Header row for clarity on the three number fields. */}
            <div
              className="hidden gap-2 px-1 text-[10px] font-medium uppercase tracking-[0.1em] sm:flex"
              style={{ color: 'var(--m-slate-3)' }}
            >
              <span className="flex-1">From guests</span>
              <span className="flex-1">Up to guests</span>
              <span className="flex-[1.8]">Price (₱)</span>
              <span className="w-9" />
            </div>
            {rows.map((r) => (
              <div key={r.key} className="flex items-center gap-2">
                <input
                  name="bracket_min_pax"
                  defaultValue={r.min_pax}
                  type="number"
                  min={0}
                  step={1}
                  placeholder="from"
                  className="input-field w-0 flex-1 px-2"
                  aria-label="From guests"
                />
                <input
                  name="bracket_max_pax"
                  defaultValue={r.max_pax}
                  type="number"
                  min={1}
                  step={1}
                  placeholder="any"
                  className="input-field w-0 flex-1 px-2"
                  aria-label="Up to guests"
                />
                <input
                  name="bracket_price"
                  defaultValue={r.price}
                  type="number"
                  min={0}
                  step={1}
                  placeholder="₱"
                  className="input-field w-0 flex-[1.8] px-2"
                  aria-label="Bracket price"
                />
                <RowRemove onClick={() => remove(r.key)} label="Remove bracket" />
              </div>
            ))}
          </div>
        ) : null}

        {said ? (
          <p role="alert" data-bracket-said="" className="text-sn-base font-medium text-danger-700">
            {said}
          </p>
        ) : null}

        <AddRowButton onClick={add}>Add price bracket</AddRowButton>
      </div>
    </details>
  );
}
