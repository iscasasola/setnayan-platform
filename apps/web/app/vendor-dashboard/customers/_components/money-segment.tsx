import { manilaDayKey } from '@/lib/manila-clock';
import { supplierChatHref } from '@/lib/upcoming-schedule-door';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { readAllPages, readInChunks } from '@/lib/read-all-pages';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { clientMoneyReach } from '@/lib/vendor-role';
import { readClientsGivenToMe } from '@/lib/clients-given-to-me.server';
import { clientsWaitingOn } from '@/lib/given-clients-today.server';
import { RoleNotRead } from '../../_components/role-not-read';
import { canUseSoloBusinessTools } from '@/lib/vendor-tier-caps';
import { isVendorFeatureGateEnabled, resolveVendorTier } from '@/lib/vendor-feature-gate';
import { readVendorPaydayInstallments } from '@/lib/vendor-payday-read';
import { manilaTodayIso } from '@/lib/vendor-cashflow';
import { fetchVendorLedgerEarnings } from '@/lib/vendor-earnings';
import { earningsView, readVendorEarnings } from '@/lib/vendor-earnings-view';
import { PAYOUT_STAGE_LABEL, type PayoutStage } from '@/lib/payouts';
import { bookingFeeScheduleSummary } from '@/lib/booking-fee';
import { getLiveBookingFeeSchedule } from '@/lib/booking-fee-settings.server';
import { resolveFeeEnforcement } from '@/lib/vendor-event-fee-access.server';
import { fetchDueFeeBills, fetchWaivedFeeCharges, FEE_BILLS_UNREADABLE } from '@/lib/booking-fee-disclosure.server';
import { billsForSurface, feeDueCopy, type DueFeeBill, type WaivedFeeCharge } from '@/lib/booking-fee-disclosure';
import { manilaToday } from '@/lib/std-views';
import { monthDay } from '@/lib/format-date';
import { moneyPicture, moneyWindowOf, moneyYear, type MoneyWindow, type MoneyYear } from '@/lib/vendor-money';
import { readDepositsAwaitingAcknowledgement, readLaterPaymentsAwaiting } from '@/lib/vendor-overview-desk-reads';
import { paginate } from '@/lib/paginate';
import { keepParamsFrom } from '../../_components/list-pager';
import { ThumbRow } from '@/components/thumb-row';
import { SupplierThumbRow } from '../../_components/supplier-thumb-row';
import { MoneyView, type MoneyLegacyPayout } from './money-view';
import { CustomersPin } from './customers-pin';
import { CustomersFigures } from './customers-figures';
import { CustomersSettings } from './customers-settings';
import { CustomersSettingsBody } from './customers-settings-body';
import { CUSTOMER_SEGMENT_HREFS } from '../segments';
import { moneyFiguresOf } from '../money-pin-figures';
import { MoneyLog, type MoneyLogCustomer } from './money-log';
import { ShopWalletSheet, type ShopWalletSheetData } from './shop-wallet-sheet';
import { fetchShopWallet, fetchShopWalletEventPots, fetchShopWalletPackMeta } from '@/lib/shop-wallet.server';
import { isVendorPapicCaptureEnabled } from '@/lib/vendor-dayof-flags';
import { SHOP_WALLET_HREF, eventPotSub, eventPotTitle, walletHistoryLines, walletRowSubline, walletRowTitle } from '@/lib/shop-wallet';
import { fetchShopPapicPacks } from '@/lib/vendor-papic-grants';
import { fetchVendorRoomEvents } from '@/lib/vendor-room-access';
import { fetchPlatformSettings } from '@/lib/platform-settings';
import { openRailOptions } from '@/lib/payment-channels';
import { isStoreShellRequest } from '@/lib/request-platform';
import { payPath } from '@/lib/pay-path';
import { formatPhp } from '@/lib/php';
import { FEE_SCOPE } from '@/lib/booking-fee-who-words';

/**
 * CUSTOMERS › MONEY — the reads (S-PR4). Payday + earnings + the booking-fee bills, as one segment (plan § 2: the
 * old `#bookings` / `#payday` blocks on Customers and the `earnings/surface.tsx` mounted on Shop merge here; § 6
 * S-PR4 "payday + earnings + fee bills as one segment; Log a payment thumb; This-year fold; legacy payouts only when
 * present"). Each read is the SHIPPED one, moved — not a second copy:
 *
 *   · `readVendorPaydayInstallments` — every instalment, paged to the server's count. A read that did not reach
 *     the end is NOT a smaller total: the figures go unset and the page says so.
 *   · `fetchDueFeeBills` + `billsForSurface(…, 'earnings')` — this shop's unpaid booking fees (the `earnings` entry of
 *     BOOKING_FEE_BILL_SURFACES is this surface now; the key is the fee lane's and is not renamed here).
 *   · `fetchWaivedFeeCharges` — the waived ones, with the amount each would have cost.
 *   · `fetchVendorLedgerEarnings` through `readVendorEarnings` → `earningsView` — the year, `null` when unread.
 *   · `vendor_payouts` — the pre-2026 payout records, paged; drawn only when any exist.
 *
 * 🔗 THE FEE JOIN. Money reads the fee lane's seams and writes no fee logic. The booking-fee drafts (#6506–#6511)
 * widen `fetchWaivedFeeCharges` to promotion and launch-offer waivers and word them in `waivedFeeCopy` with the same
 * signatures — they show here unchanged the day those merge. #6507 changes the Solo-gate blurb to the LIVE rate on the
 * old earnings page; that sentence lives here now (`lockedLine` below) and carries the live rate (joined in batch 5).
 */

type SP = Record<string, string | string[] | undefined>;

const HUB = '/vendor-dashboard/customers';

export function moneyHref(window: MoneyWindow): string {
  return window === 'month' ? `${HUB}?seg=money` : `${HUB}?seg=money&next=${window}`;
}

// The shop wallet's sheet, by address — said once in the pure `lib/shop-wallet.ts` (a client uploader links it too).
export { SHOP_WALLET_HREF };

type PayoutRow = {
  payout_id: string;
  payout_stage: PayoutStage | null;
  stage: string;
  amount_centavos: number;
  vendor_net_centavos: number | null;
  scheduled_at: string | null;
  paid_at: string | null;
  on_hold: boolean;
  order: { reference_code: string; description: string } | null;
};

export async function CustomersMoney({ search }: { search: SP }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');

  const vendorProfileId = profile.vendor_profile_id;
  // 🔒 WHOSE CLIENTS, before anything is read: the reads below use the server's rights, which see the whole shop. Somebody
  // who works their own clients (Account and Branch Manager) gets those and nothing of the shop's own account with Setnayan.
  const reach = await clientMoneyReach(supabase, user.id, vendorProfileId);
  if (reach === 'no') redirect(HUB);
  if (reach === 'unread') return <RoleNotRead inside />;
  const wholeShop = reach === 'shop';
  const today = manilaTodayIso();
  const window = moneyWindowOf(search.next);
  const admin = createAdminClient();
  const given = wholeShop ? null : await readClientsGivenToMe(supabase, vendorProfileId);
  if (!wholeShop && !(given instanceof Set)) return <RoleNotRead inside />;
  const theirs = given instanceof Set ? (given as ReadonlySet<string>) : null;
  // A payment is confirmed by whoever has the client now; one handed to somebody else waits there. Null = not read.
  const waiting = theirs ? await clientsWaitingOn(admin, { vendorProfileId, userId: user.id, given: theirs }).catch(() => ({ events: theirs, read: false })) : null;

  // The year view is a Solo business tool (the old Earnings page's gate, moved with it). What comes in and what is
  // owed to Setnayan are never gated — a shop always sees its own money.
  const tier = await resolveVendorTier(supabase, vendorProfileId);
  const yearLocked = isVendorFeatureGateEnabled() && !canUseSoloBusinessTools(tier);

  const [paydayRead, feeBillsRead, waivedRead, earningsRead, payoutRead, feeSchedule, feeEnforced, wallet, firstToConfirm, laterToConfirm] = await Promise.all([
    readVendorPaydayInstallments(supabase, { ledgerAdmin: admin, shop: vendorProfileId, ownLogin: profile.user_id === user.id }),
    // UNREADABLE renders a "couldn't load" row; it must never read as "you owe nothing".
    wholeShop ? fetchDueFeeBills(supabase, user.id, vendorProfileId).catch(() => FEE_BILLS_UNREADABLE) : null,
    wholeShop ? fetchWaivedFeeCharges(admin, vendorProfileId).catch(() => FEE_BILLS_UNREADABLE) : null,
    yearLocked ? Promise.resolve(null) : readVendorEarnings(() => fetchVendorLedgerEarnings(admin, vendorProfileId, theirs)),
    yearLocked || !wholeShop
      ? Promise.resolve(null)
      : readAllPages(
          async (from, to) => {
            const { data, error, count } = await supabase
              .from('vendor_payouts')
              .select(
                `payout_id, payout_stage, stage, amount_centavos, vendor_net_centavos, scheduled_at, paid_at, on_hold,
                 order:orders!vendor_payouts_order_id_fkey(reference_code, description)`,
                { count: 'exact' },
              )
              .eq('vendor_profile_id', vendorProfileId)
              .order('scheduled_at', { ascending: true, nullsFirst: false })
              .order('payout_id', { ascending: true })
              .range(from, to);
            return { rows: data ?? null, error: error ? error.message : null, total: count };
          },
          { pageSize: 1000 },
        ),
    // The LIVE schedule for the locked year's line — never the code default (#6507, audit 2026-10-12 item 5).
    // NULL names the fee without a rate. Read only when the year is locked (the line is drawn only then).
    yearLocked && wholeShop ? getLiveBookingFeeSchedule() : Promise.resolve(null),
    // The overdue sentence states the lock's TRUE state — the gate's own answer (batch-5 walk F).
    resolveFeeEnforcement(),
    // 💳 The shop wallet (owner 2026-10-23, option A). A failed read is `balance: null` — said, never 0.
    wholeShop ? fetchShopWallet(supabase, vendorProfileId) : null,
    // What a couple logged and this shop has not answered — the same two lists Today draws.
    readDepositsAwaitingAcknowledgement(admin, vendorProfileId, 'vendor_id, event_id', waiting?.events),
    readLaterPaymentsAwaiting(admin, vendorProfileId, true, waiting?.events),
  ]);

  // ⚠ PAGED TO THE SERVER'S EXACT COUNT. A read that did not reach the end renders as "couldn't load", never as a
  // timeline that adds up to less.
  const paydayIncomplete = !paydayRead.complete;
  if (paydayIncomplete) {
    logQueryError('customers/money: vendor_payday_installments', {
      message: paydayRead.error ?? `read ${paydayRead.rows.length} rows without reaching the server count`,
    });
  }
  const paydayRows = theirs ? paydayRead.rows.filter((r) => theirs.has(r.event_id)) : paydayRead.rows;
  const picture = moneyPicture(paydayIncomplete ? null : paydayRows, window, today);

  const toConfirmRead = firstToConfirm.complete && laterToConfirm.complete && waiting?.read !== false;
  if (!toConfirmRead) {
    logQueryError('customers/money: payments to confirm', { message: firstToConfirm.error ?? laterToConfirm.error ?? 'not read to the end' }, { vendorProfileId }, 'graceful_degrade');
  }

  const feeBills: DueFeeBill[] = !feeBillsRead || feeBillsRead === FEE_BILLS_UNREADABLE ? [] : billsForSurface(feeBillsRead, 'earnings');
  const waived: WaivedFeeCharge[] = !waivedRead || waivedRead === FEE_BILLS_UNREADABLE ? [] : waivedRead;

  // The year — `null` when the ledger was not read (an em-dash and a sentence, never ₱0).
  let year: MoneyYear | null | 'locked' = 'locked';
  if (earningsRead) {
    if (!earningsRead.ok) {
      logQueryError('customers/money: ledger earnings', { message: earningsRead.error }, { vendorProfileId }, 'graceful_degrade');
    }
    year = moneyYear(earningsView(earningsRead), today);
  }

  // ⚠ THE LEGACY PAYOUTS: drawn only when any exist; a refused or short read says so, it never sums to ₱0.
  let legacy: MoneyLegacyPayout[] | null = [];
  if (payoutRead) {
    const payoutsMeasured = payoutRead.complete;
    if (!payoutsMeasured) {
      logQueryError(
        'customers/money: vendor_payouts',
        { message: payoutRead.error ?? `read ${payoutRead.rows.length} rows without reaching the server count` },
        { vendorProfileId },
        'graceful_degrade',
      );
    }
    legacy = payoutsMeasured ? (payoutRead.rows as unknown as PayoutRow[]).map(legacyRow) : null;
  }

  // Log a payment: each booked customer opens the conversation's payment band (the shipped "Log payment" door).
  const bookedIds = picture.customers.map((c) => c.eventId);
  const threadsRead =
    bookedIds.length > 0
      ? await readInChunks<{ thread_id: string; event_id: string; updated_at: string }>(bookedIds, (part) =>
          supabase.from('chat_threads').select('thread_id, event_id, updated_at').eq('vendor_profile_id', vendorProfileId).in('event_id', part),
        )
      : { rows: [], error: null };
  if (threadsRead.error) logQueryError('customers/money: threads', threadsRead.error, {}, 'graceful_degrade');
  const threadOf = new Map<string, string>();
  for (const t of [...threadsRead.rows].sort((a, b) => b.updated_at.localeCompare(a.updated_at))) {
    if (!threadOf.has(t.event_id)) threadOf.set(t.event_id, t.thread_id);
  }
  // 🧾 A6-31 (final check 25 Nov): an incomplete bookings read is `null` — Log a payment says it, never "No booked customer yet".
  const logCustomers: MoneyLogCustomer[] | null = paydayIncomplete ? null : picture.customers.map((c) => ({
    eventId: c.eventId,
    name: c.name,
    line: c.line,
    href: threadOf.has(c.eventId)
      ? `${supplierChatHref(c.eventId, threadOf.get(c.eventId) ?? '')}#pending-payments`
      : `/vendor-dashboard/clients/${c.eventId}`,
  }));

  // The wallet sheet — read only when it is open (`?wallet=1`): its events' pots cost a read per event.
  const walletSheet = wallet && search.wallet === '1' ? await readWalletSheet(supabase, admin, vendorProfileId, wallet) : null;

  return (
    <>
      {/* 📌 Money's pinned row: the view ▾ · Received · To come in · Overdue · ⚙ (v13) — folds to one slim line on scroll. */}
      <CustomersPin
        seg="money"
        hrefs={CUSTOMER_SEGMENT_HREFS}
        figures={<CustomersFigures figures={moneyFiguresOf(picture.totals)} label={wholeShop ? 'Your money' : 'Your clients’ payments'} />}
        gear={<CustomersSettings body={search.gear === '1' ? <CustomersSettingsBody seg="money" search={gearSearch(search)} /> : null} />}
      />
      <MoneyView
        data={{
          today,
          totals: picture.totals,
          window,
          windowHref: moneyHref,
          rows: paginate(picture.rows, search.mpage),
          openCount: picture.openCount,
          toConfirm: toConfirmRead ? firstToConfirm.rows.length + laterToConfirm.rows.length : null,
          rowHref: (eventId) => `/vendor-dashboard/clients/${eventId}`,
          pager: { param: 'mpage', keep: keepParamsFrom(search, ['mpage']) },
          retryHref: moneyHref(window),
          theirClientsOnly: !wholeShop,
          notForRole: paydayRead.notForThisLogin === true,
          fees: !wholeShop ? null : {
            billsRead: feeBillsRead !== FEE_BILLS_UNREADABLE,
            bills: feeBills,
            copyFor: (b) => feeDueCopy(b, manilaToday(), feeEnforced),
            waived,
          },
          year,
          // 🔴 NAMES THE FEE. "We never take a cut" is only the whole truth WITH the booking fee beside it (owner
          // 2026-08-06); the terms are DERIVED, never typed.
          lockedLine: `Totals by month start with Plus. Couples pay you directly and we never take a cut — Setnayan bills you a booking fee${feeSchedule ? ` of ${bookingFeeScheduleSummary(feeSchedule)}` : ''}, ${FEE_SCOPE}.`,
          legacy,
          wallet: !wallet ? null : {
            read: wallet.balance != null,
            title: walletRowTitle(wallet.balance),
            line: walletRowSubline(wallet, formatPhp),
            href: SHOP_WALLET_HREF,
          },
        }}
      />
      {walletSheet ? <ShopWalletSheet data={walletSheet} closeHref={moneyHref(window)} /> : null}
      {/* 📱 Frame 05's thumb row: Log a payment — the screen's one main, the ONE row's round at the right (2026-10-22). */}
      <SupplierThumbRow name="money" label="Money actions" row={<ThumbRow name="money" action={{ node: <MoneyLog customers={logCustomers} />, worded: true }} />} />
    </>
  );
}

/** The ⚙ sheet's own params (its saves come back with `gnotice` / `gmsg` / `gerror`), as single strings. */
function gearSearch(search: SP): { m?: string; gnotice?: string; gmsg?: string; gerror?: string } {
  const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined);
  return { m: one(search.m), gnotice: one(search.gnotice), gmsg: one(search.gmsg), gerror: one(search.gerror) };
}

/** Everything the wallet sheet draws, read and worded on the server (`lib/shop-wallet.ts`). */
async function readWalletSheet(
  supabase: Awaited<ReturnType<typeof createClient>>,
  admin: ReturnType<typeof createAdminClient>,
  vendorProfileId: string,
  wallet: Awaited<ReturnType<typeof fetchShopWallet>>,
): Promise<ShopWalletSheetData> {
  const packOrderIds = wallet.entries.filter((e) => e.orderId).map((e) => e.orderId as string);
  const [packMeta, rooms, packs, settings, storeShell, papicOn] = await Promise.all([
    fetchShopWalletPackMeta(supabase, packOrderIds),
    fetchVendorRoomEvents(supabase, vendorProfileId).catch(() => null),
    fetchShopPapicPacks(admin),
    fetchPlatformSettings(supabase),
    isStoreShellRequest(),
    isVendorPapicCaptureEnabled(),
  ]);
  const events = rooms ? [...rooms].sort((a, b) => b.bookedDate.localeCompare(a.bookedDate)) : null;
  const pots = events ? await fetchShopWalletEventPots(admin, vendorProfileId, events).catch(() => null) : null;
  const p = wallet.pendingPack;
  return {
    balance: wallet.balance,
    pending: p
      ? {
          title: p.state === 'resubmit' ? `${formatPhp(p.amountPhp)} pack · needs a new screenshot` : `${formatPhp(p.amountPhp)} pack · checking`,
          sub: `ref ${p.referenceCode} · lands in this wallet when approved`,
          href: payPath(p.referenceCode),
        }
      : null,
    lines: walletHistoryLines(wallet.entries, {
      packMeta,
      eventNames: new Map((events ?? []).map((e) => [e.eventId, e.eventName])),
      peso: formatPhp,
    }),
    pots:
      pots?.map((pot) => ({
        key: pot.eventId,
        title: eventPotTitle(pot),
        sub: eventPotSub(pot),
        href: `/vendor-dashboard/on-the-day/live/${pot.eventId}/papic`,
      })) ?? null,
    buy: { openRails: openRailOptions(settings), packs, papicOn },
    storeShell,
  };
}

function legacyRow(r: PayoutRow): MoneyLegacyPayout {
  const stage: PayoutStage = (r.payout_stage ?? legacyStageToPayoutStage(r.stage)) as PayoutStage;
  const cents = r.vendor_net_centavos ?? r.amount_centavos;
  const when = r.scheduled_at ? monthDay(manilaDayKey(r.scheduled_at)) : null;
  return {
    key: r.payout_id,
    reference: r.order?.reference_code ?? 'Payout',
    line: [PAYOUT_STAGE_LABEL[stage], when ? `scheduled ${when}` : null].filter(Boolean).join(' · '),
    amountPhp: Number.isFinite(Number(cents)) ? Number(cents) / 100 : null,
    badge: r.paid_at ? { tone: 'ok', word: 'Paid' } : r.on_hold ? { tone: 'no', word: 'On hold' } : { tone: 'wait', word: 'Scheduled' },
  };
}

function legacyStageToPayoutStage(legacy: string): PayoutStage {
  switch (legacy) {
    case 'reservation':
      return 'stage_1_confirm';
    case 'pre_event':
      return 'stage_2_event_start';
    case 'post_event':
      return 'stage_3_event_end';
    default:
      return 'immediate_full';
  }
}
