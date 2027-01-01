import Link from 'next/link';
import { RotateCw, Wallet } from 'lucide-react';
import { Fold } from '@/app/_components/fold';
import { BookingFeeBills, WaivedFeeRows } from '@/app/_components/booking-fee-notice';
import { formatPhp } from '@/lib/php';
import { formatCount } from '@/lib/format-number';
import type { DueFeeBill, FeeDisclosure, WaivedFeeCharge } from '@/lib/booking-fee-disclosure';
import { VENDOR_BOOKING_FEES_PATH } from '@/lib/vendor-booking-fees';
import { MONEY_WINDOW_LABEL, MONEY_WINDOWS, moneyTopLine, type MoneyRow, type MoneyTotals, type MoneyWindow, type MoneyYear } from '@/lib/vendor-money';
import type { Paged } from '@/lib/paginate';
import { ListPager } from '../../_components/list-pager';
import { CustomersPick } from './customers-pick';
import { DatesRow, RowTile } from './dates-row';
import { RememberPickedOrigin } from './remember-picked-origin';
import { MoneyFill } from './money-figures';
import { InfoTip } from '@/app/_components/info-tip';

/**
 * CUSTOMERS › MONEY — the segment, drawn (S-PR4; plan § 2 "Merge into Customers › Money: Received · To come in · one
 * meter; 'Next in ▾' rows …; 'Setnayan' group = booking-fee bills (Pay) + 'This year' fold (months). Legacy payouts
 * → inside 'This year' only if any exist"; prototype frames 05 · 30).
 *
 *   Received · To come in   two figures that count to their value (kind 32 `Fill` meter under them), no frame, a
 *                           divider below. Unread → "Couldn't load · Retry" in the figures' own place (frame 15).
 *   Next in ▾               ONE dropdown (This month · Next month · All), one hairline row per instalment still to
 *                           come in: the customer · what it is and when · the amount · a state badge · the arrow.
 *   Setnayan                the SHOP WALLET row first (owner 2026-10-23, option A — one shop wallet: "Shop wallet ·
 *                           128 Papic credits", a door to its sheet; unread → said, with Retry, never 0), then the
 *                           shop's booking-fee bills (one row each, Pay — the pay page is the confirm + pay
 *                           step), the waived ones (a "Waived" badge), and a row to every bill and receipt.
 *   This year ⌄             the confirmed payments by month; the pre-2026 payout records only when any exist.
 *
 * 📌 v13 (APPROVED 2026-10-29, prototype `custMoney()`; DECISION_LOG "EVERY SUPPLIER-DASHBOARD PAGE: THE TOP ROWS
 * COMPRESS INTO ONE PINNED ROW ON SCROLL" — *"like on money, they get the overdue to comin and received as a sompressed
 * pinned row"*): Received · To come in · Overdue are the FIGURES ON CUSTOMERS' PINNED ROW (`money-segment.tsx` →
 * `customers-figures.tsx`), folded by the shared `usePinFold`; this block keeps only the meter and its honest line
 * ("N with no amount set" is said here, never summed as ₱0). The two eyebrows are the prototype's words — Payments ⓘ
 * (with the Next in ▾ window) and What you owe Setnayan ⓘ.
 *
 * Read-only rows are rows, not buttons (owner 2026-10-13). The ONE main on this screen is the thumb row's Log a
 * payment (`money-log.tsx`).
 *
 * Server component: every figure arrives read and decided (`lib/vendor-money.ts`); the fee rows' words come from
 * `lib/booking-fee-disclosure.ts` through `booking-fee-notice.tsx` — nothing here words or sums a fee.
 */

export type MoneyLegacyPayout = {
  key: string;
  reference: string;
  line: string;
  /** Null ⇒ the amount was not read; a dash, never ₱0. */
  amountPhp: number | null;
  badge: { tone: 'ok' | 'wait' | 'no'; word: string };
};

export type MoneyViewData = {
  today: string;
  /** Null ⇒ the payday read did not reach the end. */
  totals: MoneyTotals | null;
  window: MoneyWindow;
  /** Each window's own address (`?seg=money&next=`). */
  windowHref: (w: MoneyWindow) => string;
  rows: Paged<MoneyRow>;
  /** Instalments still to come in, any window. */
  openCount: number;
  /** Payments a couple logged that this shop has not answered. Null = not read. */
  toConfirm: number | null;
  /** Where a row goes — the customer's card. */
  rowHref: (eventId: string) => string;
  /** This list's own pager param, and every other param to keep. */
  pager: { param: string; keep: string };
  /** Where "Retry" reloads. */
  retryHref: string;
  /** The reader works their own clients: every figure is of those, and the page says so. */
  theirClientsOnly?: boolean;
  /** The payments are not answered to this role yet: said as that, without a Retry that answers the same. */
  notForRole?: boolean;
  /** Null ⇒ not this reader's: the shop's own account with Setnayan is its owner's and its Shop Managers'. */
  fees: {
    /** False ⇒ the bills were not read: said, never "you owe nothing". */
    billsRead: boolean;
    bills: DueFeeBill[];
    copyFor: (b: DueFeeBill) => FeeDisclosure;
    waived: WaivedFeeCharge[];
  } | null;
  /** 'locked' ⇒ the plan does not carry the year view; null ⇒ the ledger was not read. */
  year: MoneyYear | null | 'locked';
  /** The plan's line for a locked year (names the booking fee — `bookingFeeScheduleSummary`). */
  lockedLine?: string;
  /** Pre-cutover payout records. Null ⇒ not read; [] ⇒ none (nothing drawn). */
  legacy: MoneyLegacyPayout[] | null;
  /**
   * The shop wallet's ONE home (prototype frame `money-wallet-row`). `read: false` ⇒ the balance was not read — the
   * row says so and offers Retry (frame `f1-wallet-unreadable`); it never shows a number.
   */
  wallet: { read: boolean; title: string; line: string; href: string } | null;
};

/** The waived bills Money shows in place; the rest are one tap on, on the Booking fees page. */
const WAIVED_SHOWN = 3;

export function MoneyView({ data }: { data: MoneyViewData }) {
  const { totals, rows, fees, year } = data;
  const windowOptions = MONEY_WINDOWS.map((w) => ({ key: w, label: MONEY_WINDOW_LABEL[w], href: data.windowHref(w) }));

  return (
    <div data-customers-money="">
      {data.theirClientsOnly ? (
        <p className="pt-1 text-sn-md text-[color:var(--m-slate-2)]" data-money-theirs="">
          The payments of your clients only.
        </p>
      ) : null}
      {/* ── RECEIVED · TO COME IN · the meter (frame 05's top block) ── */}
      <section className="border-b border-ink/10 pb-3 pt-1" data-money-totals={totals ? 'read' : 'unread'} data-tour="money-summary" aria-label="Your money">
        {totals ? (
          <>
            {moneyTopLine(totals) === 'meter' && totals.pct !== null ? (
              <div data-money-meter="">
                <div className="h-2 overflow-hidden rounded-full bg-ink/10">
                  <MoneyFill value={totals.pct} id="money-received-of-booked" />
                </div>
                <p className="mt-1.5 text-[13px] text-[color:var(--m-slate-2)]">
                  {/* A6-B06 (final check 25 Nov): the bar measures what was RECEIVED of the booked total — the words say so
                      ("0% booked" read as "you have no bookings" to a shop with three). */}
                  {formatCount(totals.pct)}% of {formatPhp(totals.bookedPhp)} received
                  {totals.overdue > 0 ? ` · ${formatCount(totals.overdue)} overdue` : ''}
                  {totals.estimatedPhp ? ` · includes ${formatPhp(totals.estimatedPhp)} estimated` : ''}
                  {totals.unresolved > 0 ? ` · ${formatCount(totals.unresolved)} with no amount set` : ''}
                </p>
              </div>
            ) : moneyTopLine(totals) === 'unset' ? (
              <p className="mt-2 text-[13px] text-[color:var(--m-slate-2)]" data-money-unset="">
                {formatCount(totals.unresolved)} {totals.unresolved === 1 ? 'payment has' : 'payments have'} no amount set
                yet, so {totals.unresolved === 1 ? 'it is' : 'they are'} not counted above.
              </p>
            ) : (
              <p className="mt-2 text-[13px] text-[color:var(--m-slate-2)]" data-money-none="">
                No payment plans yet.
              </p>
            )}
          </>
        ) : (
          // ⚠ NOT ₱0. A payday read that did not reach the end is said in the figures' own place (frame 15).
          <div className="flex min-h-14 items-center gap-3" role="status" data-money-unread="">
            {data.notForRole ? (
              <p className="min-w-0 flex-1 text-sn-lg text-ink/70">
                <b className="font-semibold text-ink">Payments can&rsquo;t load here for your role yet.</b> The figures are hidden, not zero.
              </p>
            ) : (
              <>
                <p className="min-w-0 flex-1 text-[15px] text-ink/70">
                  <b className="font-semibold text-ink">Couldn&rsquo;t load your payments.</b> Nothing is lost — the figures are hidden, not zero.
                </p>
                <Link href={data.retryHref} className="sn-press inline-flex min-h-11 shrink-0 items-center gap-1.5 text-[15px] font-semibold text-sn-accent">
                  <RotateCw aria-hidden className="h-4 w-4" strokeWidth={2} /> Retry
                </Link>
              </>
            )}
          </div>
        )}
      </section>

      {/* ── WAITING FOR YOUR YES ── */}
      {data.toConfirm === null ? (
        <DatesRow data="money-to-confirm-unread" title="Payments waiting for you couldn't load" line="Open Today to see them" href="/vendor-dashboard" />
      ) : data.toConfirm > 0 ? (
        <DatesRow
          data="money-to-confirm"
          title={`${formatCount(data.toConfirm)} ${data.toConfirm === 1 ? 'payment waits' : 'payments wait'} for you to confirm`}
          line="Not counted as received yet"
          href="/vendor-dashboard"
        />
      ) : null}

      {/* ── NEXT IN ▾ — one row per instalment still to come in ── */}
      {totals && totals.bookings > 0 ? (
        <>
          <div className="mt-4 flex min-h-11 items-center gap-3" data-money-eyebrow="">
            <InfoTip label="Payments" labelClassName="home-k2" align="start">
              A payment a client logs waits for your Confirm on their booking — nothing counts as received until you confirm
              it. The window picks which payments still to come in are listed.
            </InfoTip>
            <span className="flex-1" aria-hidden />
            <CustomersPick label="Next in" value={data.window} options={windowOptions} dataAttr="data-money-window" compact className="!min-h-11" />
          </div>
          <div id="money-rows" className="scroll-mt-24" data-money-rows="" data-tour="money-next">
            {rows.items.length === 0 ? (
              data.window !== 'all' && data.openCount > 0 ? (
                <DatesRow
                  data="money-none-here"
                  title={data.window === 'month' ? 'Nothing due this month' : 'Nothing due next month'}
                  line={`${formatCount(data.openCount)} still to come in later`}
                  href={data.windowHref('all')}
                />
              ) : (
                <DatesRow data="money-all-in" title="Everything is in" line="No payment is waiting on a client" />
              )
            ) : (
              rows.items.map((r) => (
                /* ↩ EB-246: the row records the list it opened from, so the client's ✕ goes back HERE. */
                <RememberPickedOrigin key={r.key} to={data.rowHref(r.eventId)}>
                  <DatesRow
                    data="money-row"
                    wrap
                    title={r.title}
                    // The due date stays in one piece when the line wraps ("due Sep 28", never "due Sep" / "28").
                    line={r.line.replace(/ · ([^·]+)$/, (_, due: string) => ` · ${due.replace(/ /g, '\u00a0')}`)}
                    strong={<span className="text-[15px]">{formatPhp(r.amountPhp)}</span>}
                    badge={r.badge}
                    href={data.rowHref(r.eventId)}
                  />
                </RememberPickedOrigin>
              ))
            )}
          </div>
          {rows.pageCount > 1 ? <ListPager paged={rows} param={data.pager.param} keepParams={data.pager.keep} hash="money-rows" noun="payments" /> : null}
        </>
      ) : null}

      {/* ── SETNAYAN — the shop's own bills from Setnayan, then the year ── */}
      {fees ? <div className="mt-5 flex min-h-11 items-center" data-money-eyebrow="setnayan">
        <InfoTip label="What you owe Setnayan" labelClassName="home-k2" align="start">
          Setnayan&rsquo;s booking fee for the clients we bring you, and your shop wallet. Every bill and receipt is one row
          down.
        </InfoTip>
      </div> : null}
      <div data-money-setnayan="" data-tour="money-fees">
        {!data.wallet ? null : data.wallet.read ? (
          <DatesRow
            data="shop-wallet"
            lead={
              <RowTile>
                <Wallet strokeWidth={1.8} />
              </RowTile>
            }
            title={data.wallet.title}
            line={data.wallet.line}
            href={data.wallet.href}
          />
        ) : (
          <DatesRow
            data="shop-wallet-unread"
            lead={
              <RowTile>
                <Wallet strokeWidth={1.8} />
              </RowTile>
            }
            title={data.wallet.title}
            line={data.wallet.line}
            end={
              <Link href={data.retryHref} className="sn-press inline-flex min-h-11 shrink-0 items-center gap-1.5 text-[15px] font-semibold text-sn-accent">
                <RotateCw aria-hidden className="h-4 w-4" strokeWidth={2} /> Retry
              </Link>
            }
          />
        )}
        {fees ? <>
        {fees.billsRead ? (
          <BookingFeeBills compact bills={fees.bills} copyFor={fees.copyFor} />
        ) : (
          <DatesRow data="fees-unread" title="Booking fees couldn’t load" line="Reload to see what is due — nothing is lost" href={data.retryHref} />
        )}
        <WaivedFeeRows compact charges={fees.waived.slice(0, WAIVED_SHOWN)} />
        <DatesRow
          data="fees-all"
          title="Booking fees"
          line={fees.waived.length > WAIVED_SHOWN ? `Every bill and receipt · ${formatCount(fees.waived.length - WAIVED_SHOWN)} more waived` : 'Every bill and receipt'}
          href={VENDOR_BOOKING_FEES_PATH}
        />
        </> : null}

        {fees || year !== 'locked' ? <div id="money-year" className="scroll-mt-24 border-t border-ink/10" data-money-fold="year">
          <Fold title="This year" line={yearLine(year)} data="money-year">
            <div className="pb-3" data-money-year-body="">
              {year === 'locked' ? (
                <div data-money-year-locked="">
                  <p className="py-2 text-[13px] text-ink/70">{data.lockedLine}</p>
                  <DatesRow data="money-plans" title="See plans" line="Plus and Pro carry the year" href="/vendor-dashboard/subscription" />
                </div>
              ) : year === null ? (
                <p className="py-2 text-[13px] text-ink/70" role="status" data-money-year-unread="">
                  Couldn&rsquo;t load your year — a failed read, not a year with nothing in it. Reload to try again.
                </p>
              ) : year.months.length === 0 ? (
                <p className="py-2 text-[13px] text-[color:var(--m-slate-2)]">
                  Nothing confirmed this year.
                </p>
              ) : (
                year.months.map((m) => (
                  <DatesRow
                    key={m.ym}
                    data="money-month"
                    title={m.label}
                    line={`${formatCount(m.payments)} payment${m.payments === 1 ? '' : 's'}${m.givenBackPhp ? ` · ${formatPhp(m.givenBackPhp)} given back` : ''}`}
                    strong={<span className="text-[15px]">{formatPhp(m.php)}</span>}
                  />
                ))
              )}
              {data.legacy === null ? (
                <p className="py-2 text-[13px] text-[color:var(--m-slate-2)]" role="status" data-money-legacy-unread="">
                  Your older payout records couldn&rsquo;t load. Nothing owed to you has changed.
                </p>
              ) : data.legacy.length > 0 ? (
                <div className="mt-3" data-money-legacy="">
                  <p className="home-k2">Before direct payments</p>
                  {data.legacy.map((p) => (
                    <DatesRow
                      key={p.key}
                      data="money-legacy"
                      title={p.reference}
                      line={p.line}
                      strong={<span className="text-[15px]">{formatPhp(p.amountPhp)}</span>}
                      badge={p.badge}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          </Fold>
        </div> : null}
      </div>
    </div>
  );
}

/** The year fold's one line — "₱186,000 received · 9 payments", or why there is no figure. */
function yearLine(year: MoneyYear | null | 'locked'): string {
  if (year === 'locked') return 'Comes with Plus';
  if (year === null) return 'Couldn’t load';
  if (year.payments === 0) return 'Nothing confirmed yet';
  return `${formatPhp(year.receivedPhp)} received · ${formatCount(year.payments)} payment${year.payments === 1 ? '' : 's'}`;
}

