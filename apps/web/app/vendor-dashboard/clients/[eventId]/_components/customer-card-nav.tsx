import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';

/**
 * Customer Card — the five-step pipeline strip + the tab rail.
 *
 * Design source: 03_Strategy/Customer_Card_Prototype_2026-07-03.html (View 2).
 * Both are pure server render; the tab rail is `?tab=` Link-driven so the whole
 * card stays a server component (no client state). Mobile: the tab rail is a
 * horizontally scrollable pill row; the pipeline strip scrolls too.
 */

export type CustomerCardTab =
  | 'overview'
  | 'quote'
  | 'files'
  | 'schedule'
  | 'script'
  | 'activity';

/**
 * `script` is the host/MC's prep surface (owner-locked 2026-08-01) and is the
 * one tab that is NOT shown to every vendor — a florist has no script. The page
 * passes `showScript` from the specialization gate; `normalizeTab` still accepts
 * the key so a deep link from triage resolves, and the page renders the empty
 * state rather than 404-ing if an unentitled vendor arrives on it.
 */
const BASE_TABS: { key: CustomerCardTab; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'quote', label: 'Quote & Payments' },
  { key: 'files', label: 'Files' },
  { key: 'schedule', label: 'Schedule' },
  { key: 'activity', label: 'Activity' },
];

const SCRIPT_TAB: { key: CustomerCardTab; label: string } = { key: 'script', label: 'Script' };

/** Every key `normalizeTab` will accept — including the gated one. */
export const CARD_TABS: { key: CustomerCardTab; label: string }[] = [
  ...BASE_TABS.slice(0, 4),
  SCRIPT_TAB,
  ...BASE_TABS.slice(4),
];

export function normalizeTab(raw: string | undefined): CustomerCardTab {
  return CARD_TABS.some((t) => t.key === raw) ? (raw as CustomerCardTab) : 'overview';
}

export function CardTabs({
  eventId,
  active,
  showScript = false,
  money = true,
}: {
  eventId: string;
  active: CustomerCardTab;
  /** Host/MC only — see the note on `CustomerCardTab`. */
  showScript?: boolean;
  /** The person's role has `client_money` (lib/vendor-duties.ts); without it there is no quote to open. */
  money?: boolean;
}) {
  const tabs = (showScript ? CARD_TABS : BASE_TABS).filter((t) => money || t.key !== 'quote');
  return (
    <nav
      aria-label="Customer card sections"
      className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:gap-1 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {tabs.map((t) => {
        const on = t.key === active;
        return (
          <Link
            key={t.key}
            href={
              t.key === 'overview'
                ? `/vendor-dashboard/clients/${eventId}`
                : `/vendor-dashboard/clients/${eventId}?tab=${t.key}`
            }
            aria-current={on ? 'page' : undefined}
            className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-4 py-1.5 text-sm font-medium transition sm:rounded-none sm:border-x-0 sm:border-t-0 sm:border-b-2 sm:px-3 sm:py-2 ${
              on
                ? 'border-ink bg-ink text-cream sm:border-terracotta sm:bg-transparent sm:text-ink'
                : 'border-ink/15 bg-raised text-ink/70 hover:text-ink sm:border-transparent sm:bg-transparent'
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

// ---------------------------------------------------------------------------
// Pipeline strip: Inquiry → Quoted → Booked → Delivered → Reviewed.
//
// `reached` = index (0-based) of the furthest step the vendor has reached
// (that step + everything before it render as "done"); `current` = the step
// the card highlights as the live stage. `capAt` truncates the strip when a
// later step's data isn't cheaply readable (e.g. reviews) — passed as the last
// renderable index.
// ---------------------------------------------------------------------------

const PIPELINE_STEPS: { key: string; label: string }[] = [
  { key: 'inquiry', label: 'Inquiry' },
  { key: 'quoted', label: 'Quoted' },
  { key: 'booked', label: 'Booked' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'reviewed', label: 'Reviewed' },
];

export function PipelineStrip({
  reached,
  current,
  capAt = PIPELINE_STEPS.length - 1,
  currentLabel,
}: {
  reached: number;
  current: number;
  capAt?: number;
  /**
   * What the CURRENT rung says, when the fixed word is no longer the truth.
   * Owner, 2026-09-18, on a client whose quote was accepted and who had asked
   * to book: the strip still read "Quoted". The rung had not moved — a booking
   * exists only once the supplier agrees — but the word was stale. See
   * `lib/supplier-next-move.ts` (`pipelineCurrentLabel`).
   */
  currentLabel?: string | null;
}) {
  const steps = PIPELINE_STEPS.slice(0, capAt + 1);
  return (
    <ol
      aria-label="Booking pipeline"
      className="-mx-4 flex items-center gap-0 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {steps.map((s, i) => {
        const done = i < current || i <= reached;
        const isCurrent = i === current;
        return (
          <li key={s.key} className="flex shrink-0 items-center">
            <span className="flex shrink-0 items-center gap-2">
              <span
                aria-hidden
                className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-semibold ${
                  isCurrent
                    ? 'border-ink bg-ink text-cream ring-4 ring-ink/10'
                    : done
                      ? 'border-success-600 bg-success-600 text-cream'
                      : 'border-ink/15 bg-raised text-ink/70'
                }`}
              >
                {done && !isCurrent ? <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2.4} /> : i + 1}
              </span>
              <span
                className={`whitespace-nowrap text-xs font-medium ${
                  isCurrent ? 'text-ink' : done ? 'text-ink/70' : 'text-ink/70'
                }`}
              >
                {isCurrent && currentLabel ? currentLabel : s.label}
              </span>
            </span>
            {i < steps.length - 1 ? (
              <span
                aria-hidden
                className={`mx-2 h-0.5 w-6 shrink-0 ${done ? 'bg-success-600' : 'bg-ink/15'}`}
              />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
