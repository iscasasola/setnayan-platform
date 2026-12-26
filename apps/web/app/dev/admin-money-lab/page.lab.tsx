/**
 * /dev/admin-money-lab — Admin › Money's inner screens on fixtures: no sign-in, no database. DEV-ONLY: production
 * builds 404 it, the same kill-switch as every `/dev/*` lab.
 *
 * Owner 14 Nov 2026, "Yes, queue the builds" — the approved drawing is `Setnayan-specs/prototypes/admin_pub/money.html`.
 * Draws the REAL desk (`app/admin/payments/_components/desk.tsx`) and the REAL Refunds view
 * (`app/admin/payments/supplier-refunds/supplier-refunds-view.tsx`) inside the real five-tab shell, so a walk can
 * screenshot each state at 390 and 1280:
 *
 *   ?v=desk          Money · To confirm, busy (default)      ?v=desk-empty · ?v=desk-fail
 *   ?v=all           All payments (pending, resubmit, matched, rejected)
 *   ?v=quotes        Needs a quote                           ?v=quotes-empty
 *   ?v=open          one payment opened — pending, not clean ?v=open-dup · ?v=open-clean · ?v=open-paid
 *   ?v=record        a search naming one order → Record a payment received
 *   ?v=refunds       Money · Refunds                         ?v=refunds-empty · ?v=refunds-fail
 *   ?v=received      From your BDO on the desk               ?v=received-fail
 *   ?v=focus-received  Focus card: in your BDO, no order (1 of 2) · ?v=focus-received-2 (₱50 short)
 *   ?v=focus-buyer   Focus card: buyer says paid, not in your BDO yet
 *   ?v=access        Integrity watch · Paid access            ?v=access-part (some parts unread) · ?v=access-fail · ?v=access-empty
 *
 * The buttons post to the real server actions, which refuse without an admin session — a lab press changes nothing.
 */
import Link from 'next/link';
import { formatCount } from '@/lib/format-number';
import { notFound } from 'next/navigation';
import '@/app/_components/frontdoor/front-door.css';
import { FrontDoorShell } from '@/app/_components/frontdoor/front-door-shell';
import { AdminRailContext } from '@/app/admin/_components/admin-rail-context';
import { AdminBottomNav } from '@/app/admin/_components/admin-bottom-nav';
import { AdminPinnedRow, AdminThumbRow } from '@/app/admin/_components/admin-tab-rows';
import { AccountSwitcher } from '@/app/_components/account-switcher/account-switcher';
import type { SwitcherData } from '@/app/_components/account-switcher/get-switcher-data';
import { ADMIN_AVATAR_ROWS } from '@/lib/admin/admin-tabs';
import type { AdminQueueCounts } from '@/lib/admin/queue-counts';
import type { RemedyDesk } from '@/lib/admin/service-remedies.server';
import {
  DeskHead,
  DeskNums,
  OpenedPayment,
  OrdersNeedingQuote,
  PaymentsList,
  RecordPaymentCard,
  type DeskAddress,
  type DeskBill,
  type DuplicateExposureResult,
  type OrderEventInfoResult,
  type OrderJoined,
  type PaymentJoined,
  type ReceiptReadRow,
} from '@/app/admin/payments/_components/desk';
import {
  BuyerSaysPaidCard,
  ReceivedCard,
  ReceivedTileBlock,
  type ReceivedOpenRow,
} from '@/app/admin/payments/_components/received-pile';
import { FocusCardSheet } from '@/app/admin/_components/focus-card-sheet';
import type { WaitingPayment } from '@/lib/admin/received-match';
import type { HeldRow } from '@/app/admin/payments/received-auto';
import { PaidAccessTab } from '@/app/admin/integrity-watch/_components/paid-access-tab';
import { PickedTabInView } from '@/app/admin/integrity-watch/_components/picked-tab-in-view';
import { PillLink, PillTrack } from '@/app/_components/pill-track';
import { PageMasthead } from '@/app/_components/page-masthead';
import { PAID_ACCESS_PARTS, paidAccessCount, type PaidAccessFinding, type PaidAccessReport } from '@/lib/paid-access-watch';
import { SupplierRefundsView, type SupplierRefundRow } from '@/app/admin/payments/supplier-refunds/supplier-refunds-view';

const ACCOUNT = { signedIn: true, initials: 'SA', shopName: null, isAdmin: true } as const;
const SWITCHER: SwitcherData = {
  userId: 'lab-admin',
  displayName: 'Setnayan Admin',
  email: 'admin@example.com',
  isAnonymous: false,
  photoUrl: null,
  photoFrame: null,
  events: [],
  eventsMeasured: true,
  context: { hasVendor: false, vendorName: null, isAdmin: true, canOpenShop: false, shops: [] },
  otherAccounts: [],
  canAddAccount: false,
};
const COUNTS: AdminQueueCounts = { payments: 3, 'booking-fees': 2, 'supplier-refunds': 2, payouts: 0, subscriptions: 1, 'payment-options': 1 };

const HOURS = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
const TODAY = new Date().toISOString().slice(0, 10);

/** Five payments, one of each kind the desk tells apart. */
const PAYMENTS: PaymentJoined[] = [
  pay('p-today', 'maria@example.ph', 147, 'gcash', 'S89O3PQ1-0032', 'pending', { code: 'S89O3PQ1', total: 147, key: 'papic_credits', event: 'e-today', pub: 'S89O-3PQ1', h: 2 }),
  pay('p-short', 'santos.family@example.ph', 899, 'bdo', null, 'pending', { code: 'S89O8TT2', total: 999, key: 'live_watch', event: 'e-later', pub: 'S89O-8TT2', h: 26, platform: 'ios' }),
  pay('p-dup', 'jose@example.ph', 2499, 'gcash', '6789 0012', 'pending', { code: 'S89O7K2M', total: 2499, key: 'thank_you_film', event: 'e-later', pub: 'S89O-7K2M', h: 3 }),
  pay('p-resub', 'reyes@example.ph', 1499, 'gcash', '0045 1120', 'resubmit_requested', { code: 'S89O1ZZ9', total: 1499, key: 'custom_song', event: null, pub: 'S89O-1ZZ9', h: 40 }, { notice: 'The screenshot is blurry — please send a clearer one that shows the reference number.' }),
  pay('p-paid', 'dela.cruz@example.ph', 2499, 'gcash', 'S89O9WX4', 'matched', { code: 'S89O9WX4', total: 2499, key: 'thank_you_film', event: 'e-later', pub: 'S89O-9WX4', h: 70, status: 'paid' }, { note: 'Bank confirmed at 14:32' }),
  pay('p-rej', 'lopez@example.ph', 500, 'gcash', '1111', 'rejected', { code: 'S89O4KQ2', total: 999, key: 'live_watch', event: null, pub: 'S89O-4KQ2', h: 90, status: 'cancelled' }, { note: 'Amount mismatch — nothing in the inbox' }),
];

function pay(
  id: string,
  email: string,
  amount: number,
  channel: string,
  ref: string | null,
  status: PaymentJoined['status'],
  o: { code: string; total: number; key: string; event: string | null; pub: string; h: number; platform?: string; status?: NonNullable<PaymentJoined['order']>['status'] },
  extra: { notice?: string; note?: string } = {},
): PaymentJoined {
  return {
    payment_id: `00000000-0000-4000-8000-${id.replace(/[^a-z]/g, '').padEnd(12, '0').slice(0, 12)}`,
    order_id: `order-${id}`,
    user_id: `user-${id}`,
    amount_php: amount,
    channel,
    reference_number: ref,
    screenshot_url: null,
    paid_at: HOURS(o.h).slice(0, 10),
    status,
    admin_notes: extra.note ?? null,
    admin_resubmit_notice: extra.notice ?? null,
    reviewed_at: status === 'pending' ? null : HOURS(o.h - 1),
    created_at: HOURS(o.h),
    order: {
      public_id: o.pub,
      event_id: o.event,
      reference_code: o.code,
      description: 'Bought on the Event Hub',
      service_key: o.key,
      requested_total_php: o.total,
      confirmed_total_php: null,
      voucher_discount_centavos: null,
      status: o.status ?? 'awaiting_payment',
      platform: o.platform ?? 'web',
    },
    user: { email, public_id: `S89U-${id.toUpperCase()}` },
  };
}

const TITLES: Record<string, string> = {
  papic_credits: 'Papic credits',
  live_watch: 'Live Watch',
  thank_you_film: 'Thank-you film',
  custom_song: 'Custom song',
};
const BILLS = new Map<string, DeskBill>(
  PAYMENTS.map((p) => [
    p.order_id,
    { kind: 'single', line: { serviceCode: p.order!.service_key!, label: TITLES[p.order!.service_key!]!, quantity: 1, chargedPhp: p.order!.requested_total_php, regularPhp: null } },
  ]),
);
const EVENTS: OrderEventInfoResult = {
  failed: false,
  byEventId: new Map([
    ['e-today', { publicId: 'S89E-TODAY', displayName: 'Maria & Jose wedding', eventType: 'wedding', eventDate: TODAY }],
    ['e-later', { publicId: 'S89E-LATER', displayName: 'Santos christening', eventType: 'christening', eventDate: '2026-12-14' }],
  ]),
};
const SAME_DAY = new Set(['order-p-today']);
const DUPS: DuplicateExposureResult = {
  failed: false,
  byPaymentId: new Map([[PAYMENTS[2]!.payment_id, { kind: 'other_order', otherOrderPublicId: 'S89O-2HJ8', otherAmountPhp: 2499 }]]),
};
const READS: Record<string, ReceiptReadRow> = {
  [PAYMENTS[0]!.payment_id]: {
    payment_id: PAYMENTS[0]!.payment_id,
    status: 'ok',
    reference_matches: true,
    amount_matches: true,
    seen_references: ['S89O3PQ1-0032'],
    seen_amounts: [147],
    summary: 'Sent 147.00 PHP to SETNAYAN · reference S89O3PQ1-0032.',
    error: null,
    created_at: HOURS(1),
  },
};
const REMEDIES: RemedyDesk = {
  failed: false,
  byOrderId: new Map([
    ['order-p-paid', { done: [], converted: false, nextEvent: { id: 'e-next', name: 'Dela Cruz anniversary' }, paidPhp: 2499, credits: 24, pack: null }],
  ]),
};
const QUOTES: OrderJoined[] = [
  {
    order_id: 'q1',
    user_id: 'u-q1',
    public_id: 'S89O-4KQ2',
    reference_code: 'S89O4KQ2',
    description: 'Custom song for the Lopez debut — a first-dance song with two verses about the family.',
    requested_total_php: 4999,
    confirmed_total_php: null,
    status: 'submitted',
    admin_notes: null,
    created_at: HOURS(30),
    user: { email: 'lopez@example.ph', public_id: 'S89U-Q1' },
  },
];
const SUPPLIER_REFUNDS: SupplierRefundRow[] = [
  { refund_id: 'r1', event_id: 'ev1', vendor_profile_id: 'v1', amount_php: 5000, refunded_on: '2026-11-08', reason: 'Date moved, first payment returned', proof_r2_key: 'x', created_at: '2026-11-08T03:00:00Z', removed_at: null },
  { refund_id: 'r2', event_id: 'ev2', vendor_profile_id: 'v2', amount_php: 1000, refunded_on: '2026-11-02', reason: 'Overcharged', proof_r2_key: null, created_at: '2026-11-02T03:00:00Z', removed_at: '2026-11-03T03:00:00Z' },
];

/** One exact match (Jose, ₱2,499), one reference match ₱50 short (Maria), one picture that could not be read. */
const RECEIVED: ReceivedOpenRow[] = [
  { received_id: 1, reference: '0000067890012', reference_norm: '0000067890012', amount_php: 2499, received_at: HOURS(1), read_status: 'read', left_reason: null },
  { received_id: 2, reference: 'S89O3PQ10032', reference_norm: 'S89O3PQ10032', amount_php: 97, received_at: HOURS(1), read_status: 'read', left_reason: null },
  { received_id: 3, reference: null, reference_norm: null, amount_php: null, received_at: null, read_status: 'unreadable', left_reason: null },
];
const LAST_DROP = { count: 3, at: HOURS(0.5) };

/** Phase 2 — matched by themselves. Times are relative to the render so the lab shows both states. */
function labHeld(): HeldRow[] {
  const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
  return [
    { received_id: 31, reference: 'GXCHPHM2XXXB000000006991560', amount_php: 2499, matched_at: ago(4), matched_payment_id: 'lab-held-1', label: 'jose@example.ph' },
    { received_id: 32, reference: 'GXCHPHM2XXXB000000004880047', amount_php: 2899, matched_at: ago(4), matched_payment_id: 'lab-held-2', label: 'ana.reyes@example.ph' },
    { received_id: 30, reference: 'GXCHPHM2XXXB000000001207733', amount_php: 147, matched_at: ago(31), matched_payment_id: 'lab-held-3', label: 'carlo.m@example.ph' },
  ];
}
const WAITING: WaitingPayment[] = PAYMENTS.filter((p) => p.status === 'pending').map((p) => ({
  payment_id: p.payment_id,
  amount_php: Number(p.amount_php),
  reference_number: p.reference_number,
  order_created_at: p.order?.created_at ?? null,
  label: p.user?.email ?? p.order?.public_id ?? '—',
}));

/** The Focus card as `focus-received.tsx` draws it, on fixtures. */
function LabFocusCard({ v }: { v: string }) {
  const buyer = v === 'focus-buyer';
  const kicker = buyer ? 'Buyer says paid' : 'In your BDO, no order';
  const at = v === 'focus-received-2' ? 1 : 0;
  const total = buyer ? 1 : 2;
  const next = !buyer && at === 0 ? '/dev/admin-money-lab?v=focus-received-2' : '/admin';
  return (
    <FocusCardSheet title={kicker} kicker={kicker}>
      <div className="flex items-center justify-between gap-3 text-[13px] text-[color:var(--sn-ink-500)]" data-focus-received-position="">
        <span className="tabular-nums">{`${formatCount(at + 1)} of ${formatCount(total)}`}</span>
        {at + 1 < total ? <Link href={next} className="underline underline-offset-2">Next</Link> : <span />}
      </div>
      {buyer ? (
        <BuyerSaysPaidCard payment={WAITING.find((w) => w.amount_php === 899)!} rows={RECEIVED} lastDrop={LAST_DROP} query="" next={next} />
      ) : (
        <ReceivedCard row={RECEIVED[at]!} waiting={WAITING} query="" next={next} />
      )}
    </FocusCardSheet>
  );
}

const ACCESS: PaidAccessFinding[] = [
  { key: 'orders:1', part: 'orders', kind: 'short_paid', subject: { type: 'order', publicId: 'S89O-1AAA', name: 'SN7K2Q9M4X' }, what: 'Event Pro', why: 'Marked paid, but its confirmed payments come to less than it owed.', money: { owedPhp: 2499, confirmedPhp: 999 } },
  { key: 'orders:2', part: 'orders', kind: 'no_source', subject: { type: 'order', publicId: 'S89O-2BBB', name: 'SN3P8W1T6Z' }, what: 'Papic credits', why: 'Marked paid, but it has no confirmed payment.', money: { owedPhp: 499, confirmedPhp: 0 } },
  { key: 'ai:1', part: 'ai', kind: 'no_source', subject: { type: 'event', publicId: 'S89E-1', name: 'Maria Consolacion & Jose Bartolome wedding' }, what: 'Setnayan AI', why: 'It is on, with no paid order, gift or free grant behind it.' },
  { key: 'plans:1', part: 'plans', kind: 'runs_past', subject: { type: 'shop', vendorProfileId: 'v1', name: 'Casa Verde' }, what: 'Supplier Pro plan', why: 'It runs past the last day anything behind it covers.' },
  { key: 'extras:1', part: 'extras', kind: 'no_source', subject: { type: 'shop', vendorProfileId: 'v2', name: 'Lumina Studio' }, what: 'Extra team seats', why: '3 on, 1 paid for.' },
  { key: 'wallets:1', part: 'wallets', kind: 'too_many', subject: { type: 'shop', vendorProfileId: 'v2', name: 'Lumina Studio' }, what: 'Credits in the shop’s wallet', why: '5,000 added, but its order gave 100.' },
];
const ACCESS_REPORTS: Record<string, PaidAccessReport> = {
  access: { findings: ACCESS, unchecked: [] },
  'access-part': { findings: ACCESS.slice(0, 2), unchecked: ['plans', 'addons', 'credits'] },
  'access-fail': { findings: [], unchecked: PAID_ACCESS_PARTS },
  'access-empty': { findings: [], unchecked: [] },
};

/** The page's own masthead and pill row around the real tab body, so the row's fit at 375 can be seen. */
function LabPaidAccess({ report, v5 }: { report: PaidAccessReport; /** The Prices tab shows only while its scanner is on. */ v5: boolean }) {
  const n = paidAccessCount(report);
  return (
    <div className="mx-auto w-full max-w-[760px] px-4 pb-8 pt-2 sm:px-6">
      <PageMasthead title="Integrity watch" />
      <PillTrack className="mb-4 max-w-full overflow-x-auto [scrollbar-width:none]" data-integrity-tabs="">
        {(v5 ? ['Reviews · 2', 'Listings', 'Inquiries', 'Prices'] : ['Reviews · 2', 'Listings', 'Inquiries']).map((l) => (
          <PillLink key={l} on={false} href="/dev/admin-money-lab?v=access" className="flex-none gap-1.5 px-2 tab:px-3">{l}</PillLink>
        ))}
        <PillLink on href="/dev/admin-money-lab?v=access" aria-current="page" className="flex-none gap-1.5 px-2 tab:px-3">
          Paid access{n === null ? ' · —' : n ? ` · ${n}` : ''}
        </PillLink>
      </PillTrack>
      <PickedTabInView picked="access" />
      <PaidAccessTab report={report} />
    </div>
  );
}

export default async function AdminMoneyLab({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  const sp = await searchParams;
  const v = sp.v ?? 'desk';
  const refunds = v.startsWith('refunds');
  const at = refunds ? '/admin/payments/supplier-refunds' : '/admin/payments';
  const avatarRows = ADMIN_AVATAR_ROWS.flatMap((r) => (r.href ? [{ key: r.key, href: r.href, label: r.label }] : []));
  const here: DeskAddress = {
    filter: v === 'all' ? 'all' : v.startsWith('quotes') ? 'orders_needing_quote' : 'pending',
    platform: null,
    q: v === 'record' ? 'S89O-3PQ1' : '',
  };
  const list = v === 'all' ? PAYMENTS : PAYMENTS.filter((p) => p.status === 'pending');
  const openOne =
    v === 'open' ? PAYMENTS[1]! : v === 'open-dup' ? PAYMENTS[2]! : v === 'open-clean' ? PAYMENTS[0]! : v === 'open-paid' ? PAYMENTS[4]! : null;

  const focus = v.startsWith('focus-');
  const access = ACCESS_REPORTS[v];
  const body = access ? (
    <LabPaidAccess report={access} v5={v === 'access-part'} />
  ) : focus ? (
    <section aria-label="From your BDO" data-focus-received="">
      <p className="sn-eye mb-1">From your BDO</p>
      <ReceivedTileBlock
        rows={RECEIVED}
        waiting={WAITING}
        lastDrop={LAST_DROP}
        hrefs={{ noOrder: '/dev/admin-money-lab?v=focus-received', buyers: '/dev/admin-money-lab?v=focus-buyer' }}
        held={v === 'focus-held' ? labHeld() : v === 'focus-held-fail' ? null : undefined}
        next="/dev/admin-money-lab?v=focus-held"
      />
      {v === 'focus-home' || v.startsWith('focus-held') ? null : <LabFocusCard v={v} />}
    </section>
  ) : refunds ? (
    <SupplierRefundsView
      rows={v === 'refunds-fail' ? null : v === 'refunds-empty' ? [] : SUPPLIER_REFUNDS}
      readError={v === 'refunds-fail' ? { message: 'lab' } : null}
      shopName={new Map([['v1', 'Casa Verde'], ['v2', 'Lumina Studio']])}
      eventName={new Map([['ev1', 'Reyes debut'], ['ev2', 'Mendoza wedding']])}
      ours={
        v === 'refunds-fail'
          ? null
          : v === 'refunds-empty'
            ? []
            : [{ refundId: 'o1', orderId: 'o1', orderPublicId: 'S89O-1ZZ9', amountPhp: 1499, reason: 'Double-paid via GCash — reversed to their number', refundedAt: '2026-11-04T05:00:00Z', proofAttached: true }]
      }
      waiting={
        v === 'refunds-fail'
          ? null
          : v === 'refunds-empty'
            ? []
            : [{ approvalId: 'a1', orderPublicId: 'S89O-6TT2', amountPhp: 28000, reason: 'The venue cancelled; the couple paid twice', expiresAt: '2026-11-17T05:00:00Z' }]
      }
    />
  ) : openOne ? (
    <OpenedPayment
      payment={openOne}
      readFailed={null}
      back="/dev/admin-money-lab"
      typeName={(k) => (k ? k.charAt(0).toUpperCase() + k.slice(1) : 'Event')}
      screenshotUrlMap={{}}
      sameDayOrderIds={SAME_DAY}
      receiptReads={READS}
      eventInfo={EVENTS}
      deskBills={BILLS}
      dupExposure={DUPS}
      remedyDesk={REMEDIES}
      channelSettings={{}}
      query=""
    />
  ) : (
    <>
      <DeskHead here={here} />
      {here.filter !== 'orders_needing_quote' ? (
        <DeskNums
          nums={v === 'desk-fail' ? { receivedWeekPhp: null, toConfirm: null } : { receivedWeekPhp: v === 'desk-empty' ? 0 : 5594, toConfirm: v === 'desk-empty' ? 0 : 3 }}
          sameDay={v === 'desk-fail' ? null : v === 'desk-empty' ? 0 : 1}
        />
      ) : null}
      {v === 'record' ? (
        <RecordPaymentCard
          record={{ kind: 'order', orderId: 'order-p-today', publicId: 'S89O-3PQ1', referenceCode: 'S89O3PQ1', description: 'Papic credits', totalPhp: PAYMENTS[0]!.amount_php, status: 'awaiting_payment', accounts: [{ id: 'gcash', label: 'GCash · Setnayan', enabled: true }, { id: 'bdo', label: 'BDO · Setnayan', enabled: true }, { id: 'maribank-7k2q', label: 'Maribank', enabled: false }] as never }}
          query={here.q}
        />
      ) : null}
      {here.filter === 'orders_needing_quote' ? (
        <OrdersNeedingQuote orders={v === 'quotes-empty' ? [] : QUOTES} vatRatePct={0} readFailed={null} query="" />
      ) : (
        <PaymentsList
          typeName={(k) => k ?? 'Event'}
          payments={v === 'desk-empty' ? [] : list}
          here={here}
          sameDayOrderIds={SAME_DAY}
          receiptReads={READS}
          deskBills={BILLS}
          dupExposure={DUPS}
          channelSettings={{}}
          readFailed={v === 'desk-fail' ? 'queue' : null}
          query=""
          received={v === 'received' ? { kind: 'ok', rows: RECEIVED } : v === 'received-fail' ? { kind: 'failed' } : undefined}
          receivedLastDrop={v === 'received' ? LAST_DROP : null}
        />
      )}
    </>
  );

  return (
    <div className="app-surface sn-ambient min-h-dvh">
      <FrontDoorShell
        variant="app"
        account={ACCOUNT}
        navLabels={{}}
        railContext={<AdminRailContext queueCounts={COUNTS} overdue={0} unreadable={0} at={at} />}
        topBarSlot={
          <div className="flex min-w-0 items-center gap-3">
            <AccountSwitcher data={SWITCHER} here="admin" adminRows={avatarRows} />
          </div>
        }
        createSlot={null}
      >
        <div className="sn-vt-page pb-[calc(env(safe-area-inset-bottom)+92px+var(--sn-thumb-room,0px))] lg:pb-0">
          <AdminPinnedRow queueCounts={COUNTS} at={at} />
          {refunds ? body : <div className="mx-auto w-full max-w-[760px] px-4 pb-10 pt-1 sm:px-6">{body}</div>}
        </div>
      </FrontDoorShell>
      <AdminBottomNav queueCounts={COUNTS} overdue={0} unreadable={0} at={at} />
      <AdminThumbRow at={at} />
    </div>
  );
}
