import { CheckCircle2, Circle, Clock, PartyPopper } from 'lucide-react';
import { DUE_DATE_STAYED } from '@/lib/plan-date-moved';
import { datesWaitLine, waitingDueWords } from '@/lib/payment-day-waits';
import { orderPlanSteps, plainStepLabel, TO_AGREE, planDatesOutOfOrder, type StepperInstallment } from '@/lib/vendor-service-payment-schedules';
import { formatPhp } from '@/lib/orders';

/**
 * Vendor Transaction Lifecycle · Phase 2 · PR-D — the installment PROGRESS
 * STEPPER. Pure presentational + server-safe (no client hooks). Renders one row
 * per frozen plan installment with its settlement state:
 *
 *   • due     — empty circle, muted (no payment logged yet)
 *   • pending — clock, amber (logged, awaiting the vendor's confirmation)
 *   • paid    — filled check, success (vendor-confirmed)
 *
 * When the whole plan is cleared (clearedAt set) a banner crowns the list. An
 * empty plan (no formal schedule) renders the quiet "no installment schedule"
 * note so the caller can still show the cleared banner / direct-pay fallback.
 *
 * Shared by the couple workspace Payments section AND the vendor messages thread.
 * Colors come from the same `--m-*`-derived Tailwind tokens the surrounding
 * surfaces use (success-*, amber/terracotta, ink), so it inherits the active
 * theme rather than hard-coding a palette.
 */

const STATE_META = {
  paid: {
    Icon: CheckCircle2,
    ring: 'border-success-400 bg-success-50 text-success-700',
    label: 'Paid',
    labelClass: 'text-success-700',
  },
  pending: {
    Icon: Clock,
    ring: 'border-warn-400 bg-warn-50 text-warn-700',
    label: 'Awaiting confirmation',
    labelClass: 'text-warn-700',
  },
  due: {
    Icon: Circle,
    ring: 'border-ink/15 bg-cream text-ink/30',
    label: 'Due',
    labelClass: 'text-ink/45',
  },
} as const;

/**
 * THE INSTALLMENT AMOUNT — the app's one money text, or `null` when the figure
 * has not resolved yet.
 *
 * 🔴 THIS WAS A TWELFTH PRIVATE PESO FORMATTER, AND IT CARRIED
 * `maximumFractionDigits: 0`. This stepper is the couple's payment plan on the
 * supplier workspace and the supplier's end of the same plan in the thread — the
 * list of amounts a couple is asked to transfer, one by one. A ₱56,250.30
 * downpayment read "₱56,250" on both ends, from the same rounded string, so the
 * two screens agreed with each other and disagreed with the plan.
 *
 * ⛔ THE `null` IS NOT DECORATION AND MUST SURVIVE. `formatPhp` renders an
 * absent figure as `—`, but this caller needs to know the figure is absent so it
 * can fall through to "20% of total" / "Amount TBD" — which says WHY there is no
 * number instead of drawing a dash. So the absence is decided here and the
 * digits are delegated; what is never allowed is `?? 0`, which would print
 * ₱0 for an unresolved percent installment.
 */
function formatPHP(value: number | null | undefined): string | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  return formatPhp(value);
}

// A frozen due_date is a DATE-ONLY string (YYYY-MM-DD); anchor at UTC noon so
// the en-PH render never shifts a day across the +08:00 boundary.
function formatDueDate(isoDate: string | null): string | null {
  if (!isoDate) return null;
  const d = new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'Asia/Manila',
  }).format(d);
}

export function PaymentPlanStepper({
  steps,
  clearedAt,
  className,
  stayedSeqs = [],
  lined = false,
}: {
  steps: StepperInstallment[];
  clearedAt: string | null;
  className?: string;
  /** Payments whose due date stayed while the event's date moved (`lib/plan-date-moved.ts`): said at that payment. */
  stayedSeqs?: readonly number[];
  /**
   * 💳 The supplier chat's folded plan (CHAT-09, 16 Nov): rows split by LINES, not spaced boxes, each a 44 px row — the
   * same rows, words and states.
   */
  lined?: boolean;
}) {
  const cleared = clearedAt != null;
  // 📅 Pay order, and a plain line when the plan's dates disagree with it (CHAT-10) — said, never re-sorted away.
  const ordered = orderPlanSteps(steps);
  const outOfOrder = planDatesOutOfOrder(steps);
  const wait = cleared ? null : datesWaitLine(steps);

  return (
    <div className={['space-y-2.5', className ?? ''].join(' ')}>
      {cleared ? (
        <div className="flex items-center gap-2 rounded-lg border border-success-400 bg-success-50 px-3 py-2 text-sm font-semibold text-success-800">
          <PartyPopper aria-hidden className="h-4 w-4" strokeWidth={2} />
          <span>Payment plan cleared — all payments settled.</span>
        </div>
      ) : null}

      {outOfOrder ? (
        <p role="note" data-plan-dates-out-of-order="" className="text-xs font-medium text-warn-800">
          These dates are out of order: {outOfOrder.later} is due {formatDueDate(outOfOrder.laterDue)}, before{' '}
          {outOfOrder.earlier} ({formatDueDate(outOfOrder.earlierDue)}). The plan is shown in the order it is paid.
        </p>
      ) : null}

      {steps.length === 0 ? (
        <p className="text-[11px] text-ink/55">
          No payment schedule — pay the supplier directly.
        </p>
      ) : (
        <ol className={lined ? 'divide-y divide-ink/10' : 'space-y-2'} role="list">
          {ordered.map((s) => {
            const meta = STATE_META[s.state];
            const Icon = meta.Icon;
            const amount =
              formatPHP(s.amount_php) ??
              (s.amount_kind === 'percent' && s.percent_bps != null
                ? `${Math.round(s.percent_bps / 100)}% of total`
                : 'Amount TBD');
            const due = formatDueDate(s.due_date) ?? waitingDueWords(s);
            return (
              <li
                key={s.seq}
                className={lined ? 'flex min-h-11 items-center gap-2.5 py-1' : 'flex items-center gap-2.5'}
                aria-label={`${s.label}: ${s.to_agree_since ? TO_AGREE : s.estimated && s.state === 'due' ? 'Estimated' : meta.label}`}
              >
                <span
                  className={[
                    'grid h-6 w-6 shrink-0 place-items-center rounded-full border',
                    meta.ring,
                  ].join(' ')}
                >
                  <Icon aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-ink">{s.estimated && s.state === 'due' ? plainStepLabel(s.label) : s.label}</p>
                  <p className={['text-[11px]', meta.labelClass].join(' ')}>
                    {/* "Due Nov 15, 2026" — the state IS the word, so it is said once (CHAT-10: it read "Due · due"). */}
                    {s.to_agree_since ? TO_AGREE : s.state === 'due' && s.estimated ? ['Estimated', due].filter(Boolean).join(' · ') : s.state === 'due' ? (due ? `Due ${due}` : meta.label) : `${meta.label}${due ? ` · due ${due}` : ''}`}
                  </p>
                  {stayedSeqs.includes(s.seq) ? (
                    <p className="text-sn-xs text-ink/70" data-plan-date-stayed="">
                      {DUE_DATE_STAYED}
                    </p>
                  ) : null}
                </div>
                <p className="shrink-0 text-xs font-semibold tabular-nums text-ink">
                  {amount}
                </p>
              </li>
            );
          })}
        </ol>
      )}
      {wait ? (
        <p className="text-sn-xs text-ink/60" data-dates-wait="">
          {wait}
        </p>
      ) : null}
    </div>
  );
}
