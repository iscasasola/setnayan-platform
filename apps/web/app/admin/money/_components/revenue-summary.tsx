import { Explain } from '@/app/_components/explain';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { formatPhp } from '@/lib/orders';
import { revenueStatement, revenueScopeNote, splitPaidRevenue } from '@/lib/admin/revenue-statement';
import { formatCount } from '@/lib/format-number';
import { readAllPages } from '@/lib/read-all-pages';
import { TEMPLATE_MONEY, TEMPLATE_SUBLINE, TemplateFail, TemplateSection } from '@/app/_components/template-rows';

type OrderRow = Parameters<typeof splitPaidRevenue>[0][number];
const COUNT = { count: 'exact' as const };
/** What one request may bring; the server gives no more than this, however much there is. */
const PAGE = 1000;

/** Every row of one list, or that it could not be read, or that its end was not reached. */
async function everyRow<Row>(
  what: string,
  page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null; count: number | null }>,
): Promise<{ rows: Row[]; error: string | null; complete: boolean }> {
  const read = await readAllPages(async (from, to) => {
    const { data, error, count } = await page(from, to);
    if (error) logQueryError(`admin/money revenue: ${what}`, error);
    return { rows: data, error: error ? error.message : null, total: count };
  }, { pageSize: PAGE });
  return { ...read, rows: read.rows as Row[] };
}

/**
 * RevenueSummary — the answer to "what have we earned?", on the page named Money.
 *
 * Register M16: `/admin/money` was a nav landing of cards. The owner could not
 * state revenue without writing SQL, with real money already collected.
 *
 * 🔑 AN UNREADABLE FIGURE RENDERS AS "—", NEVER AS ₱0. A money screen that
 * prints zero when it could not read is the defect this whole register is
 * about — and on this page it would read as "we have earned nothing", which is
 * the most alarming possible false statement to show an owner.
 */
export async function RevenueSummary() {
  const admin = createAdminClient();

  const [ordersRes, feesRes, refundsRes, receiptsRes, returnedRes] = await Promise.all([
    // `lapsed` is paid money too: a subscription whose term ran out, or a service
    // switched off when its value became Papic credits (owner 2026-11-05). Only a
    // `paid` order is ever lapsed, and nothing was sent back — so it stays revenue.
    everyRow<OrderRow>('orders', (from, to) =>
      admin.from('orders').select('order_id, requested_total_php, confirmed_total_php, voucher_discount_centavos, status, service_key', COUNT)
        .in('status', ['paid', 'fulfilled', 'lapsed']).order('order_id').range(from, to)),
    everyRow<{ charge_id: string; amount_charged_centavos: number | string | null }>('booking_fee_charges', (from, to) =>
      admin.from('booking_fee_charges').select('charge_id, amount_charged_centavos', COUNT)
        // `carried_over` was paid in cash too (owner 2026-12-09, 6); the later fee it covers counts only its own cash.
        .in('status', ['paid', 'carried_over']).order('charge_id').range(from, to)),
    everyRow<{ refund_amount_centavos: number | string | null }>('order_refunds', (from, to) =>
      admin.from('order_refunds').select('refund_id, refund_amount_centavos', COUNT).order('refund_id').range(from, to)),
    everyRow<{ gross_total_php: number | string | null }>('receipts', (from, to) =>
      admin.from('receipts').select('receipt_id, gross_total_php', COUNT).order('receipt_id').range(from, to)),
    // ↩ Paid and given back, with the refund on record: the refund is subtracted below, so the sale it takes back is counted.
    // One without a refund on record (Apple hands those back itself) has no line to subtract either, and stays out.
    everyRow<OrderRow>('refunded orders', (from, to) =>
      admin.from('orders').select('order_id, service_key, requested_total_php, confirmed_total_php, voucher_discount_centavos, order_refunds!inner(refund_id)', COUNT)
        .eq('status', 'refunded').order('order_id').range(from, to)),
  ]);

  const reads = [ordersRes, feesRes, refundsRes, receiptsRes, returnedRes];
  const unreadable = reads.some((r) => r.error);
  // A list that stopped short gives a sum that is too small and looks like any other, so it gives none.
  if (unreadable || reads.some((r) => !r.complete)) {
    return (
      <TemplateSection label="Revenue, all time" first data="revenue">
        <p className="text-[32px] font-bold leading-none tabular-nums text-ink">&mdash;</p>
        <TemplateFail retryHref="/admin/money" data="revenue">
          {unreadable ? (
            <>Couldn&rsquo;t load the money figures &mdash; this is not ₱0, it is a failed read.</>
          ) : (
            <>Couldn&rsquo;t read every order to the end, so there is no total to show.</>
          )}
        </TemplateFail>
      </TemplateSection>
    );
  }

  // 🧾 F-A-02: a booking fee paid through its order counts under Booking fees, never under Software sales.
  const split = splitPaidRevenue(ordersRes.rows, feesRes.rows, returnedRes.rows);
  const s = revenueStatement({
    softwarePhp: split.softwarePhp,
    bookingFeePhp: split.bookingFeePhp,
    refundedPhp: refundsRes.rows.reduce((a, r) => a + Number(r.refund_amount_centavos ?? 0) / 100, 0),
    receiptCount: receiptsRes.rows.length,
    receiptPhp: receiptsRes.rows.reduce((a, r) => a + Number(r.gross_total_php ?? 0), 0),
    paidOrderCount: split.paidOrderCount,
    paidFeeCount: split.paidFeeCount,
    paidFeeOrderCount: split.paidFeeOrderCount,
  });

  const Row = ({ label, value, note }: { label: string; value: string; note?: string }) => (
    <div className="flex min-h-11 items-center justify-between gap-4 py-1.5">
      <span className="text-[15px] text-ink">
        {label}
        {note ? <span className={`ml-1.5 ${TEMPLATE_SUBLINE}`}>{note}</span> : null}
      </span>
      <span className={`text-[15px] ${TEMPLATE_MONEY}`}>{value}</span>
    </div>
  );

  // 📐 Design template rule 13 (owner-approved 2026-11-14): the one strong number on the warm surface, money in the
  // words' own font (never a typewriter font), the lines under it as hairline rows, the scope note behind ⓘ.
  return (
    <div>
      <TemplateSection
        label="Revenue, all time"
        first
        data="revenue"
        right={
          /* ⓘ F-A-21 (admin walk, round 2): what the total counts sits behind the ⓘ. */
          <Explain title="What this counts" label="What the revenue total counts" data="revenue-scope">
            {revenueScopeNote(s)}
          </Explain>
        }
      >
        <div className="rounded-[var(--m-r-lg)] bg-[color:var(--m-paper-2)] px-4 py-3">
          <p className="text-[32px] font-bold leading-none tabular-nums text-ink">{formatPhp(s.netPhp)}</p>
        </div>
        <div className="mt-2 divide-y divide-[color:var(--m-line)]">
          <Row label="Software sales" value={formatPhp(s.softwarePhp)} note={`${formatCount(s.paidOrderCount)} paid order${s.paidOrderCount === 1 ? '' : 's'}${split.returnedOrderCount ? ` · ${formatCount(split.returnedOrderCount)} refunded` : ''}`} />
          <Row label="Booking fees" value={formatPhp(s.bookingFeePhp)} note={`${formatCount(s.paidFeeCount)} paid${split.returnedFeeCount ? ` · ${formatCount(split.returnedFeeCount)} refunded` : ''}`} />
          <Row label="Refunds" value={`− ${formatPhp(s.refundedPhp)}`} />
        </div>
        {/* Outside the divide: it is NOT part of the sum above. */}
        <div className="mt-1 border-t border-dashed border-[color:var(--m-line)]">
          <Row label="Receipts issued" value={formatPhp(s.receiptPhp)} note={`${formatCount(s.receiptCount)} · not counted in the total`} />
        </div>
      </TemplateSection>
    </div>
  );
}
