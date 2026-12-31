/**
 * vendor-payday-read.ts — read EVERY row of `vendor_payday_installments()`, and
 * say whether it got to the end.
 *
 * ⚠ MONEY. This RPC feeds the Payday timeline, the "Ongoing payments" tile on
 * My Customers, each roster row's money note, and the money on one customer's
 * page. It used to be called as ONE request. PostgREST caps what one request
 * returns (Supabase's default is 1000 rows) and a capped read comes back
 * large, non-empty and `error: null` — so a supplier whose bookings held more
 * than 1,000 installment and payment rows was shown a smaller "collected of
 * expected" total, with nothing on screen to say so.
 *
 * 🔑 Paged with the shared `readAllPages` (`lib/read-all-pages.ts`), which
 * proves it finished against the server's EXACT count. The order is the RPC's
 * natural key — (event_vendor_id, seq) is unique: arm 1 has one plan per
 * booking row (`event_vendor_payment_plan.event_vendor_id` is UNIQUE) and arm 2
 * only covers booking rows with no plan — so page N+1 starts where page N ended.
 *
 * 🔑 A READ THAT DID NOT FINISH IS NOT A SMALLER TOTAL. Callers get `complete`
 * and must say "some payments couldn't load" rather than add up what arrived.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { readAllPages, readInChunks } from '@/lib/read-all-pages';
import type { PaydayInstallmentRow } from '@/lib/vendor-cashflow';
import { PLAN_PAYMENT_COLUMNS, planPaymentOf, type PlanPaymentRow } from '@/lib/plan-payments';
import { agreedTotalNow, CHANGE_LINES_EMBED, type ChangeLineRow } from '@/lib/agreed-total-and-its-changes';
import { givenBackPhp } from '@/lib/refunds-taken-off';
import { refundsTakenOff } from '@/lib/refunds-taken-off-read';
import { countedOnMainLine, mainLinesOf, PACKAGE_LINE_FACTS, type PackageLineFacts } from '@/lib/package-money';
import { bookingsToReadAsksOf, readAsks, withAsks, type OpenAsk } from '@/lib/asked-estimates';
import { reopenedInstallments, settleInstallments, type PaymentSeqState, type StepperInstallment } from '@/lib/vendor-service-payment-schedules';

export type PaydayRead = {
  rows: PaydayInstallmentRow[];
  error: string | null;
  /** True only when every row the server counted was read. */
  complete: boolean;
  /** Not read because the reader is not the shop's own login: another try answers the same. */
  notForThisLogin?: true;
};

/** The rows for one shop, paged to the server's count. `noShopQuestion` = this database cannot be asked by shop yet. */
async function askForPayday(client: SupabaseClient, shop: string | undefined, eventId: string | undefined) {
  let noShopQuestion = false;
  const read = await readAllPages(
    async (from, to) => {
      let q = client.rpc('vendor_payday_installments', shop ? { p_vendor_profile_id: shop } : undefined, { count: 'exact' });
      if (eventId) q = q.eq('event_id', eventId);
      const { data, error, count } = await q
        .order('event_vendor_id', { ascending: true })
        .order('seq', { ascending: true })
        .range(from, to);
      if (shop && error?.code === 'PGRST202') noShopQuestion = true;
      return {
        rows: (data as unknown[] | null) ?? null,
        error: error ? error.message : null,
        total: count,
      };
    },
    { pageSize: 1000 },
  );
  return { ...read, noShopQuestion };
}

/**
 * @param client   the supplier's OWN session client — the RPC resolves the shop
 *                 from `auth.uid()` inside, so an admin client would read nothing.
 * @param opts.eventId  narrow to one event's rows (one customer's page).
 * @param opts.ledgerAdmin  a service client: the payments themselves, on the bookings the RPC just proved are this shop's
 *                 (`paydayRowsSettled`). Every screen passes it; without it a plan row is only what the RPC said.
 * @param opts.shop  the shop (`vendor_profiles.vendor_profile_id`) whose clients are asked for: all of them for the owner and a
 *                 Shop Manager, the given ones for whoever works their own clients. A person of two shops never reads both as one.
 * @param opts.ownLogin  is the reader the login the shop was opened with? Only used while a database has no question by shop.
 */
export async function readVendorPaydayInstallments(
  client: SupabaseClient,
  opts?: { eventId?: string; ledgerAdmin?: SupabaseClient; shop?: string; ownLogin?: boolean },
): Promise<PaydayRead> {
  const read = await askForPayday(client, opts?.shop, opts?.eventId);
  // The database does not answer by shop yet. The shop's own login is asked the older way; for anybody else that way answers
  // nothing without an error, and an empty list would add up to a shop nobody has paid.
  if (read.noShopQuestion) {
    if (opts?.ownLogin === false) return { rows: [], error: 'the payments are answered to the shop’s own login only', complete: false, notForThisLogin: true };
    return readVendorPaydayInstallments(client, { ...opts, shop: undefined });
  }
  const rows = read.rows as PaydayInstallmentRow[];
  if (!opts?.ledgerAdmin || !read.complete || rows.length === 0) return { rows, error: read.error, complete: read.complete };
  return settleFromLedger(opts.ledgerAdmin, rows);
}

/**
 * 💰 A PLAN ROW IS PAID WHEN THE MONEY COVERS IT (walk, 24 Dec 2026). The RPC's plan arm knows a paid instalment only by a
 * confirmed payment that NAMES it, and the payments of a booking made from an accepted quote name none: a shop that had
 * confirmed ₱7,000 read "₱0 received · 0% of ₱70,000 · Due today ₱7,000" over "This year ₱7,000 received". The rows of a
 * booking with a plan are settled by the one fold every other screen uses (`settleInstallments`). A part-paid instalment
 * becomes two rows, what came in and what is still to come, so the totals and the list agree.
 */
export function paydayRowsSettled(
  read: readonly PaydayInstallmentRow[],
  ledger: {
    planned: ReadonlySet<string>;
    payments: readonly (PlanPaymentRow & { vendor_id: string })[];
    declinedAt: ReadonlyMap<string, string | null>;
    /** `mainLinesOf` the shop's bookings. */
    mainLines?: ReadonlyMap<string, string | null>;
    /** The bookings whose plan is Setnayan's own split: its unpaid rows are marked. */
    estimated?: ReadonlySet<string>;
    /** What the shop has asked for on those bookings: that payment is an estimate no more (`withAsks`). */
    asks?: ReadonlyMap<string, readonly OpenAsk[]>;
    /** The agreed total by booking, for a balance that a refund opens again. Absent = none is known. */
    totals?: ReadonlyMap<string, number>;
  },
): PaydayInstallmentRow[] {
  const mainLines = ledger.mainLines ?? new Map<string, string | null>();
  const rows = onTheirMainLine(read, mainLines, ledger.planned);
  const byBooking = new Map<string, PaydayInstallmentRow[]>();
  for (const r of rows) byBooking.set(r.event_vendor_id, [...(byBooking.get(r.event_vendor_id) ?? []), r]);
  const paid = new Map<string, (PlanPaymentRow & { vendor_id: string })[]>();
  for (const p of countedOnMainLine(ledger.payments, mainLines, ledger.declinedAt)) paid.set(p.vendor_id, [...(paid.get(p.vendor_id) ?? []), p]);
  return [...byBooking].flatMap(([id, mine]) => {
    if (!ledger.planned.has(id)) return withRefunds(mine, givenBackPhp(paid.get(id) ?? []), ledger.totals?.get(id));
    const money = (paid.get(id) ?? []).map((p) => planPaymentOf(p, ledger.declinedAt.get(id)));
    const settled = settleInstallments(mine, money);
    const reopened = reopenedInstallments(mine, money, settled);
    const guessed = ledger.estimated?.has(id) ?? false;
    const guesses = guessed || reopened.size > 0 ? askedRows(mine, settled, ledger.asks?.get(id) ?? [], money, reopened, guessed) : null;
    return mine.flatMap((r): PaydayInstallmentRow[] => {
      const s = settled.get(r.seq)!;
      const total = Number(r.amount_php) || 0;
      const guess = guesses?.get(r.seq) ?? {};
      if (s.state === 'paid' || s.receivedPhp <= 0) return [{ ...r, ...(s.state === 'paid' ? {} : guess), confirmed: s.state === 'paid' }];
      return [
        // Half a step before its rest: (booking, seq) stays unique.
        { ...r, seq: r.seq - 0.5, amount_php: s.receivedPhp, confirmed: true },
        { ...r, ...guess, amount_php: Math.round((total - s.receivedPhp) * 100) / 100, confirmed: false },
      ];
    });
  });
}

/** No plan: what went back comes off the newest money received, and is still to come while the booking stands. */
function withRefunds(rows: readonly PaydayInstallmentRow[], backPhp: number, totalPhp: number | undefined): PaydayInstallmentRow[] {
  if (backPhp <= 0) return [...rows];
  const round = (n: number) => Math.round(n * 100) / 100;
  let left = backPhp;
  const out = [...rows].sort((a, b) => b.seq - a.seq).flatMap((r): PaydayInstallmentRow[] => {
    if (!r.confirmed || r.amount_php === null || left <= 0) return [r];
    const taken = Math.min(left, Number(r.amount_php) || 0);
    left = round(left - taken);
    const rest = round((Number(r.amount_php) || 0) - taken);
    return rest > 0 ? [{ ...r, amount_php: rest }] : [];
  });
  const balance = out.find((r) => r.seq === BALANCE_SEQ);
  if (balance) return out.map((r) => (r === balance ? { ...r, amount_php: round((Number(r.amount_php) || 0) + backPhp) } : r)).sort((a, b) => a.seq - b.seq);
  const open = totalPhp === undefined ? 0 : round(totalPhp - out.reduce((n, r) => n + (Number(r.amount_php) || 0), 0));
  if (open > 0) out.push({ ...rows[0]!, seq: BALANCE_SEQ, label: 'Balance', amount_php: open, due_date: null, confirmed: false });
  return out.sort((a, b) => a.seq - b.seq);
}

/** What each unpaid row says: an estimate still, open again because the money went back (no day), or the day the shop has asked for it. */
function askedRows(
  rows: readonly PaydayInstallmentRow[],
  settled: ReturnType<typeof settleInstallments>,
  asks: readonly OpenAsk[],
  money: readonly PaymentSeqState[],
  reopened: ReadonlyMap<number, string>,
  guessed: boolean,
): Map<number, Partial<PaydayInstallmentRow>> {
  const steps = rows.map((r) => {
    const s = settled.get(r.seq)!;
    return { ...r, amount_php: Number(r.amount_php) || 0, state: s.state, received_php: s.receivedPhp, pending_php: s.pendingPhp, estimated: guessed, to_agree_since: reopened.get(r.seq) } as unknown as StepperInstallment;
  });
  return new Map(
    withAsks(steps, asks, money).map((s) => [
      s.seq,
      s.asked ? { label: s.label, due_date: s.due_date } : { ...(s.estimated ? { estimated: true as const } : {}), ...(s.to_agree_since ? { due_date: null, to_agree: true as const } : {}) },
    ]),
  );
}

const BALANCE_SEQ = 9999;
/** Ahead of the balance, behind the main line's own payments: (booking, seq) stays unique. */
const LINE_SEQ = 5000;

/**
 * 📦 A payment logged on a line of a booked package is a payment of the package: it takes the main line's place in the
 * list, and the main line's balance is that much smaller. Where the main line has a plan, the plan's own rows say it.
 */
function onTheirMainLine(
  rows: readonly PaydayInstallmentRow[],
  mainLines: ReadonlyMap<string, string | null>,
  planned: ReadonlySet<string>,
): PaydayInstallmentRow[] {
  const has = new Set(rows.map((r) => r.event_vendor_id));
  const taken = new Map<string, { count: number; php: number }>();
  const placed = rows.flatMap((r): PaydayInstallmentRow[] => {
    const main = mainLines.get(r.event_vendor_id);
    if (!main || !has.has(main) || planned.has(r.event_vendor_id) || r.seq >= BALANCE_SEQ) return [r];
    if (planned.has(main)) return [];
    const t = taken.get(main) ?? { count: 0, php: 0 };
    taken.set(main, { count: t.count + 1, php: t.php + (Number(r.amount_php) || 0) });
    return [{ ...r, event_vendor_id: main, seq: LINE_SEQ + t.count }];
  });
  if (taken.size === 0) return placed;
  return placed.flatMap((r) => {
    const t = r.seq === BALANCE_SEQ ? taken.get(r.event_vendor_id) : undefined;
    if (!t || r.amount_php === null) return [r];
    const left = Math.round((Number(r.amount_php) - t.php) * 100) / 100;
    return left > 0 ? [{ ...r, amount_php: left }] : [];
  });
}

async function settleFromLedger(ledger: SupabaseClient, rows: PaydayInstallmentRow[]): Promise<PaydayRead> {
  const ids = [...new Set(rows.map((r) => r.event_vendor_id))];
  const [plans, bookings, payments] = await Promise.all([
    readInChunks<{ event_vendor_id: string; instances_json: unknown; is_default_seeded: boolean | null }>(ids, (part) =>
      ledger.from('event_vendor_payment_plan').select('event_vendor_id, instances_json, is_default_seeded').in('event_vendor_id', part),
    ),
    readInChunks<PackageLineFacts & { deposit_declined_at: string | null; total_cost_php: number | string | null; work_credit_id: string | null; change_lines: ChangeLineRow[] | null }>(ids, (part) =>
      ledger.from('event_vendors').select(`vendor_id, deposit_declined_at, total_cost_php, work_credit_id, ${CHANGE_LINES_EMBED}, ${PACKAGE_LINE_FACTS}`).in('vendor_id', part),
    ),
    readInChunks<PlanPaymentRow & { vendor_id: string }>(ids, async (part) => {
      const chunk = await readAllPages(
        async (from, to) => {
          const { data, error, count } = await ledger
            .from('event_vendor_payments')
            .select(`vendor_id, ${PLAN_PAYMENT_COLUMNS}, created_at`, { count: 'exact' })
            .in('vendor_id', part)
            .order('payment_id', { ascending: true })
            .range(from, to);
          return { rows: (data as unknown[] | null) ?? null, error: error ? error.message : null, total: count };
        },
        { pageSize: 1000 },
      );
      return {
        data: chunk.rows as (PlanPaymentRow & { vendor_id: string })[],
        error: chunk.complete ? null : { message: chunk.error ?? 'read did not reach the server count' },
      };
    }),
  ]);
  const failed = plans.error ?? bookings.error ?? payments.error;
  // Never a smaller total: a ledger that could not be read is "couldn't load", as a refused RPC is.
  if (failed) return { rows, error: failed.message, complete: false };
  const kept = await refundsTakenOff(payments.rows, ledger);
  if (kept === null) return { rows, error: 'what was given back could not be read', complete: false };
  const declinedAt = new Map(bookings.rows.map((b) => [b.vendor_id, b.deposit_declined_at]));
  const mainLines = mainLinesOf(bookings.rows);
  return {
    rows: paydayRowsSettled(rows, {
      planned: new Set(plans.rows.filter((p) => Array.isArray(p.instances_json) && p.instances_json.length > 0).map((p) => p.event_vendor_id)),
      payments: kept,
      totals: new Map(
        bookings.rows.flatMap((b) => {
          const total = b.work_credit_id ? null : agreedTotalNow(b.total_cost_php, b.change_lines);
          return total === null ? [] : [[b.vendor_id, total] as const];
        }),
      ),
      declinedAt,
      mainLines,
      asks: await readAsks(ledger, bookingsToReadAsksOf(plans.rows.filter((p) => p.is_default_seeded).map((p) => p.event_vendor_id), countedOnMainLine(kept, mainLines, declinedAt))),
      estimated: new Set(plans.rows.filter((p) => p.is_default_seeded).map((p) => p.event_vendor_id)),
    }),
    error: null,
    complete: true,
  };
}
