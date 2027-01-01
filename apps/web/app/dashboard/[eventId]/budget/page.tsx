import { readBookedPlans } from '@/lib/booked-plans.server';
import { resolveProfileByEvent, surfaceEnabled } from '@/lib/event-type-profile';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isChineseWedding, isMuslimWedding } from '@/lib/chinese-wedding';
import { getCurrentUser } from '@/lib/auth';
import {
  fetchBudgetSnapshot,
  buildBudgetLiveSummary,
  type BudgetLiveSummary,
} from '@/lib/budget';
import {
  resolveEventMoneySettled,
  moneyReadsAllOk,
  unreadEventMoney,
  type EventMoney,
} from '@/lib/budget-truth';

import { isBudgetTruthEnabled } from '@/lib/budget-truth-flag';
import {
  budgetStripMoney,
  budgetLiveSummaryMoney,
  vendorsToItemize,
  legacyCommittedVendorsPhp,
} from '@/lib/budget-page-money';
import { CONFIRMED_VENDOR_STATUSES } from '@/lib/events';
import { COUPLE_ORDERS_HIDE_VENDOR_FILTER, orderTotalShown } from '@/lib/orders';
import { getEffectiveVatRatePct } from '@/lib/platform-settings';
import { ShareBudgetBandToggle } from './_components/share-budget-band-toggle';
import { BudgetScreen, type DueNextView, type SupplierExtras } from './_components/budget-screen';
import {
  buildBudgetList,
  categoryBars,
  payTargetVendor,
  paymentStanding,
  pickDueNext,
  withPlanDues,
} from '@/lib/budget-page-view';
import { resolveAllocationInputs, fetchSavedAllocationPlan } from '@/lib/budget-allocation-data';
import { buildBudgetLedger, suggestedPlanByBucket } from '@/lib/budget-ledger';
import { TRIGGER_THRESHOLDS } from '@/lib/setnayan-ai-triggers';
import { routes } from '@/lib/routes';
import { costCategoryOptions } from '@/lib/event-costs';
import { depositStepHref } from '@/lib/deposit-pay-step';
import { paymentDoor, type PaymentDoor } from '@/lib/accepted-quote-terms';
import { PageMasthead } from '@/app/_components/page-masthead';
import { BudgetFileActions } from './_components/budget-file-actions';
import { DeniedState } from '@/app/_components/states/denied-state';
import { resolveBudgetVisibility } from '@/lib/budget-visibility';
import { fetchEventViewer } from '@/lib/event-viewer.server';
import { resolveAreaLevel } from '@/lib/delegate-areas';
import { readPricedByTheHead } from '@/lib/priced-by-the-head.server';
import { remindLandingVendor } from '@/lib/remind-the-hosts';
import { Spotlight } from '@/app/_components/spotlight';
import { HOST_PAGE_TOURS, HOST_PAGE_TOURS_AFTER } from '@/lib/host-page-tours';
import { TraditionNotes } from './_components/tradition-notes';
import { openDashboardEventRow } from '@/lib/event-row-once';
import { getTaxonomy } from '@/lib/taxonomy-db';

export const metadata = { title: 'Budget' };

type Props = {
  params: Promise<{ eventId: string }>;
  /** `pay=<line_item_id>` = open that payment's sheet (Home's Budget widget, `budgetPageHref`). */
  searchParams?: Promise<{
    pay?: string;
    /** `remind=<event_vendors.vendor_id>` — a coordinator's "Remind the hosts" notice (2026-11-21). */
    remind?: string;
  }>;
};

// Per-vendor itemization renders only vendors at-or-past 'contracted'.
// Considering / shortlisted vendors are still being shopped — line-item
// and payment tracking is reserved for vendors the host has actually
// locked in. Mirrors the same taxonomy used by BudgetCountdownHeader on
// event home + every other surface that distinguishes "shopping" from
// "committed" (CONFIRMED_VENDOR_STATUSES in lib/events.ts).
const CONFIRMED_STATUS_SET = new Set<string>(CONFIRMED_VENDOR_STATUSES as readonly string[]);

export default async function BudgetPage({ params, searchParams }: Props) {
  const { eventId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  // Event-type backstop (0053): Budget is a SURFACE, and `simple_event` — the
  // vendor-free type — does not enable it. The nav has hidden Budget there
  // since 2026-06-27 and the Suite strip since 2026-07-31, but a hidden link is
  // not a closed URL: this page opened in full from a bookmark or a typed
  // address, offering to track vendor payments on an event that can have no
  // vendors. Mirrors the monogram guard exactly. Every type that enables
  // `budget` is byte-identical.
  const profile = await resolveProfileByEvent(eventId);
  if (!surfaceEnabled(profile, 'budget')) redirect(`/dashboard/${eventId}`);

  // ── 💰 THE BUDGET IS ITS OWN PAGE, OPENED FROM HOME (owner 2026-11-01) ─────
  // DECISION_LOG "SCHEDULE AND BUDGET GO TO HOME": *"Okay place it in home"*.
  // From 2026-09-29 to 2026-11-01 this address redirected into Suppliers and the
  // page was drawn there (`?part=budget`). It no longer redirects: Home's Budget
  // widget opens THIS page, and Suppliers › Booked's menu keeps a door to the
  // same address (`budgetPageHref`) — one place, never a copy. The old Suppliers
  // address forwards here (`vendors/page.tsx`). Guarded by
  // `the-budget-page-is-one-place.test.ts`.
  const supabase = await createClient();
  // 🗂 THE EVENT'S ROW, ONCE, AS THIS VIEWER (lib/event-row-once.ts): the layout's chrome, the menu's
  // needs, the access window and the head count are each a few columns of it — one request for all.
  openDashboardEventRow(supabase, eventId);

  // ── WHO IS READING THE MONEY ──────────────────────────────────────────────
  // The layout admits an accepted delegate to every event surface, and
  // `events_host` hands them `estimated_budget_centavos` because
  // `current_moderator_event_ids()` has no area filter. This page asked
  // nothing, so a coordinator with budget OFF — the live production case — was
  // shown the couple's target. `'budget'` has been a declared delegate area,
  // defaulted OFF, since migration 20261129000000; this is the call site it
  // never had. Nothing about RLS, the view or any grant changes.
  //
  // ⚖ It runs BEFORE the reads below, not after: a refusal that still queries
  // the money is a refusal on the screen only.
  const budgetAccess = await resolveBudgetVisibility(supabase, eventId, user.id);
  if (!budgetAccess.mayRead) {
    // State 05 · DENIED, not Empty. The rows exist and this frame says so —
    // an RLS-shaped "you have none" on a page about money would tell a planner
    // her couple has no budget, which is a different and worse lie.
    return (
      <section className="sn-col max-w-none space-y-6">
        <PageMasthead id="budget-overview" className="scroll-mt-24" title="Budget" />
        <DeniedState
          title="The budget isn't shared with you"
          scopedTo="the couple and anyone they give budget access to"
          askPerson="the couple"
        />
      </section>
    );
  }

  // Pull the budget target + paid-orders aggregate in parallel with
  // the per-vendor snapshot so the page renders one round-trip wide.
  // The events SELECT defensively reads estimated_budget_centavos —
  // safe even before the migration lands because Supabase tolerates
  // missing columns at runtime (returns undefined) for any caller.
  // BUD-2 · §18.6. The shared money resolver runs in the SAME round trip as
  // everything else, and only when the flag is on — flag OFF issues not one
  // extra query, so the page's cost profile is unchanged in production.
  const budgetTruth = isBudgetTruthEnabled();

  const [eventRes, snapshot, paidOrdersRes, moneyRead, allocInputs, savedPlan, vatRatePct, { tileLabel }] = await Promise.all([
    supabase
      // SEC-2b: public.events_host, not public.events — this select names a column
      // (budget / birth data / Drive folder) that is SELECT-denied to `authenticated`
      // on the base table by 20271008731642. The view is the couple/moderator-scoped
      // read path; same columns, same row shape, guests get zero rows.
      .from('events_host')
      .select(
        'event_id, display_name, estimated_budget_centavos, estimated_pax, region, event_type, ceremony_type, secondary_ceremony_type, mahr_description, share_budget_band',
      )
      .eq('event_id', eventId)
      .maybeSingle(),
    fetchBudgetSnapshot(supabase, eventId),
    supabase
      .from('orders')
      .select('order_id, requested_total_php, confirmed_total_php, status')
      .eq('event_id', eventId)
      // Exclude the vendor-payer booking-fee order — the couple's spent total
      // must never include what their vendor is charged (belt over RLS).
      .or(COUPLE_ORDERS_HIDE_VENDOR_FILTER)
      .in('status', ['paid', 'fulfilled']),
    // B0 (2026-10-08) · the resolver is asked in the form that NEVER rejects and
    // says, per source, whether it answered (`EventMoney.reads`). No catch here
    // that turns a failure into `null` — a `null` cannot say WHICH read failed,
    // and the render needs to know.
    budgetTruth
      ? resolveEventMoneySettled(supabase, eventId)
      : Promise.resolve<EventMoney | null>(null),
    // 📊 By category's suggested share (answer 4, the 23 Nov ruling): the SAME inputs the budget export reads, in the
    // same round trip. A refused read is `null` and By category says it couldn't read — never "no share set".
    budgetTruth
      ? resolveAllocationInputs(supabase, eventId).catch((e: unknown) => {
          console.error('[budget] allocation inputs read refused', e instanceof Error ? e.message : e, { event_id: eventId });
          return null;
        })
      : Promise.resolve(null),
    budgetTruth ? fetchSavedAllocationPlan(supabase, eventId) : Promise.resolve(new Map<string, number | null>()),
    // Setnayan orders count at what the couple pays, VAT included, as on Orders (owner, 25 Dec 2026).
    getEffectiveVatRatePct(supabase),
    // The categories' names, as Suppliers shows them: one name for one supplier on both pages.
    getTaxonomy(),
  ]);

  // ── A PARTIAL LEDGER IS NOT A LEDGER (B0) ─────────────────────────────────
  // Every figure this page prints from `money` today is a sum over ALL three
  // sources. With one refused, that sum is not a smaller answer, it is a wrong
  // one — so the SUMMARY's figures come from `money` only when all three reads
  // answered (see `summaryFigures`). `moneyRead` keeps the per-source status,
  // and the LIST below is built from it group by group: a group whose read
  // answered is drawn, a group whose read was refused says so.
  const money = moneyRead !== null && moneyReadsAllOk(moneyRead) ? moneyRead : null;

  // Migration-drift fallback (mirrors app/dashboard/[eventId]/page.tsx): the
  // explicit select above names mahr_description (migration 20270308998862). On
  // an un-migrated env PostgREST 42703s the WHOLE query (not just that field),
  // which would null display_name/region/budget too — so on a column-missing
  // error, re-read with '*' to keep the core event fields. Normal prod ships the
  // migration with this code, so this only covers a transient ordering window.
  let eventData = eventRes.data;
  if (
    !eventData &&
    eventRes.error &&
    /column .* does not exist|undefined_column|42703/i.test(
      (eventRes.error as { message?: string; code?: string }).message ??
        (eventRes.error as { code?: string }).code ??
        '',
    )
  ) {
    const fb = await supabase
      .from('events')
      .select('*')
      .eq('event_id', eventId)
      .maybeSingle();
    eventData = fb.data;
  }

  const event = eventData as
    | {
        event_id: string;
        display_name: string;
        estimated_budget_centavos: number | null;
        estimated_pax: number | null;
        region: string | null;
        event_type: string | null;
        ceremony_type: string | null;
        secondary_ceremony_type: string | null;
        mahr_description: string | null;
        share_budget_band: boolean | null;
      }
    | null;

  // The saved files' names — the same slug the export routes put in their Content-Disposition.
  const budgetFileSlug =
    (event?.display_name ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'event';

  // Muslim weddings carry a Mahr — the groom's mandatory gift to the bride. It
  // is hers alone and is NOT a Setnayan or vendor charge, so it never enters the
  // budget math (committed totals / overspend); it's a non-billable note inside
  // the Target's ⓘ (`TraditionNotes`, below).
  const isMuslimCeremony = isMuslimWedding({
    ceremony_type: event?.ceremony_type ?? null,
    secondary_ceremony_type: event?.secondary_ceremony_type ?? null,
  });
  const mahrDescription = (event?.mahr_description as string | null) ?? null;

  // Chinese (Tsinoy) weddings carry tradition-specific spend that doesn't map
  // cleanly to a vendor line — ang pao (red envelopes) gifted during the tea
  // ceremony, and the lauriat banquet that is usually the single largest
  // reception cost. A non-billable note beside the Mahr one (`TraditionNotes`)
  // via the shared overlay predicate, so it also catches the common
  // church-primary + Chinese-secondary case, not just ceremony_type === 'chinese'.
  const isChineseCeremony = isChineseWedding({
    ceremony_type: event?.ceremony_type ?? null,
    secondary_ceremony_type: event?.secondary_ceremony_type ?? null,
  });

  // Guest count for the lauriat table-count advisory. A lauriat is priced PER
  // TABLE (~10 pax/table), so the one derived fact worth surfacing is the table
  // count — not a ₱ figure (prices are admin-managed, never hardcoded). Normalize
  // estimated_pax to a positive integer; anything missing/zero/invalid → null,
  // which leaves the note without a table count.
  const paxRaw = event?.estimated_pax ?? null;
  const chineseGuestCount =
    paxRaw != null && Number.isFinite(Number(paxRaw)) && Number(paxRaw) > 0
      ? Math.floor(Number(paxRaw))
      : null;

  // Defensive read — the column may not exist yet in production until
  // migration 20260604030000 lands. Treat undefined and null the same
  // way: host has not set a budget.
  const initialBudgetCentavos: number | null =
    (event as { estimated_budget_centavos?: number | null } | null)
      ?.estimated_budget_centavos ?? null;

  // Current commitments — sum of paid/fulfilled service_orders + the
  // total_cost_php of every vendor at-or-past 'contracted' status (the
  // canonical CONFIRMED_VENDOR_STATUSES set). Matches the
  // BudgetCountdownHeader committed-total aggregation so the two
  // surfaces stay in lock-step.
  const paidOrdersTotalPhp = (paidOrdersRes.data ?? []).reduce((acc, row) => {
    const r = row as {
      requested_total_php: number | null;
      confirmed_total_php: number | null;
      status: string;
    };
    return acc + (orderTotalShown(r, vatRatePct) ?? 0);
  }, 0);
  // ── AND THE CHANGES AGREED SINCE (owner 2026-09-09) ──────────────────────
  // The arithmetic moved to `legacyCommittedVendorsPhp` so it can be tested:
  // a number that lives inside a page cannot be. It sums each confirmed
  // supplier's headline PLUS the change-order deltas settled against them —
  // because a change accepted after the lock never moves `total_cost_php`, so
  // without that term this strip kept printing the pre-change figure while the
  // supplier's own card printed the new one, on the same screen.
  const contractedVendorsTotalPhp = legacyCommittedVendorsPhp(snapshot.vendors, (status) =>
    CONFIRMED_STATUS_SET.has(status),
  );
  const committedPhpTotal = paidOrdersTotalPhp + contractedVendorsTotalPhp;

  // BUD-2 · R1. Strip, live card and vendor list stop being three different
  // row sets. Flag OFF every value below collapses back to the legacy inputs
  // computed above. Both states print FINALIZED money only (BA2).
  const stripMoney = budgetStripMoney({
    enabled: budgetTruth,
    money,
    legacyCommittedPhp: committedPhpTotal,
    targetCentavos: initialBudgetCentavos,
  });

  // BA4 · ONE payment-progress computation, read by both the top summary's
  // Paid/Owed tiles and the live card below it (which also feeds the pinned
  // bar) — so the two can never print different Paid/Owed for one screen the
  // way the strip and the live card used to.
  const liveSummaryMoney: BudgetLiveSummary = budgetLiveSummaryMoney({
    enabled: budgetTruth,
    money,
    legacy: buildBudgetLiveSummary(snapshot),
  });

  // ── B1 · WHAT THE SUMMARY MAY STATE ───────────────────────────────────────
  // `moneyRead` non-null with a refused source = the resolver RAN and one of its reads failed. Agreed, Paid and Owed are
  // sums over all three, so they are unknown — "Couldn't read" with Try again (3 Dec, D12), never a legacy figure, never
  // ₱0 and never "—". (`moneyRead` null is the kill-switch: the legacy arithmetic is the figure, as before.)
  const ledgerRefused = moneyRead !== null && !moneyReadsAllOk(moneyRead);
  const summaryFigures: { agreedPhp: number | null; paidPhp: number | null; owedPhp: number | null } = ledgerRefused
    ? { agreedPhp: null, paidPhp: null, owedPhp: null }
    : {
        agreedPhp: stripMoney.committedPhp,
        paidPhp: liveSummaryMoney.paid,
        owedPhp: liveSummaryMoney.remaining,
      };

  // ── 📅 DUE NEXT (3 Dec) ────────────────────────────────────────────────────
  // Every dated payment still owed, earliest first — for the hosts AND the coordinator (it replaced the single Next line,
  // which showed one payment only). A refused ledger is `null` (said, never "nothing"). Built below, after the list.

  // ── 📊 BY CATEGORY (23 Nov, built 3 Dec) ───────────────────────────────────
  // `buildBudgetLedger` is the one per-category reader (the export's); each bar measures agreed against the category's
  // suggested share (`resolvePlanned`: the hosts' saved figure, else the engine's suggestion from the target).
  const bars =
    money && allocInputs
      ? (() => {
          const labels = new Map(allocInputs.leaves.map((l) => [l.canonicalService, l.label]));
          const ledger = buildBudgetLedger({
            money,
            savedPlanPhp: savedPlan,
            suggestedPhp: suggestedPlanByBucket({
              isWedding: (event?.event_type ?? 'wedding') === 'wedding',
              budgetPhp: allocInputs.budgetPhp,
              leaves: allocInputs.leaves,
              config: allocInputs.config,
            }),
            labelFor: (id) => labels.get(id) ?? id,
          });
          return categoryBars(ledger.rows, money.lines, new Set(money.warnings.flatMap((w) => (w.code === 'committed_without_price' && w.vendorId ? [w.vendorId] : []))));
        })()
      : null;

  // ── B2 · THE ONE LIST ─────────────────────────────────────────────────────
  // Booked suppliers · Bought on Setnayan · Your expenses — every row a reading
  // of the resolver's own lines (`buildBudgetList`), NOT a second read of
  // `event_vendors`, `orders` or `event_costs`. The resolver already fetched
  // every row to compute the totals above; a second query here would be a
  // second mechanism that can disagree with the first about one fact.
  //
  // ⚠ AND WHEN THE RESOLVER GAVE US NOTHING, SAY SO. `moneyRead` is null only
  // when the kill-switch is off and the resolver was never asked; there are no
  // lines to draw then, and three "nothing yet" groups would be a failure
  // rendering identically to emptiness. `unreadEventMoney()` makes every group
  // read "Couldn't load …" instead. (Production has run with the switch ON
  // since 2026-09-02.)
  const list = buildBudgetList(moneyRead ?? unreadEventMoney(), tileLabel);

  // 📅 A booking's agreed plan keeps its days beside the ledger (`withPlanDues`). A refused plan read is a refused list.
  const [plans, byTheHead] = await Promise.all([
    money ? readBookedPlans(supabase, eventId, (list.suppliers ?? []).map((r) => r.vendorId)) : null,
    readPricedByTheHead(supabase, eventId),
  ]);
  const due: DueNextView =
    money && plans
      ? {
          ...withPlanDues(
            { rows: pickDueNext(money, tileLabel), overduePhp: money.due.overduePhp, dueSoonPhp: money.due.dueSoonPhp },
            list.suppliers ?? [],
            plans,
            new Date(),
          ),
          windowDays: TRIGGER_THRESHOLDS.paymentDueWindowDays,
        }
      : null;
  // The categories the Add expense sheet offers: every plan group this event
  // type shows, plus "Other". The ids are `plan_group_id`, the namespace
  // `MoneyBucket.bucketId` uses.
  const costCategories = costCategoryOptions(event?.event_type ?? null);

  // ── WHAT A SUPPLIER'S SHEET NEEDS BESIDES THE MONEY ──────────────────────
  // Its payment history (date · how — the resolver's payment rows carry
  // neither), which door a new payment goes through, and how to reach them.
  // Only suppliers the couple has BOOKED get one (BA2, owner 2026-09-02: "no
  // quotes here. we only add the finalized budgets").
  const finalizedVendors = vendorsToItemize({
    vendors: snapshot.vendors,
    isConfirmed: (status) => CONFIRMED_STATUS_SET.has(status),
  });

  // THE PAYMENT DOOR (2026-09-20 · #5717). A supplier ON SETNAYAN is paid
  // through "Amount to pay" — it names which payment is due, takes the first
  // through `recordDeposit` (date held, supplier asked to confirm) and later
  // ones through `logPayment`. Recording here as well was a second door, so the
  // sheet's button goes THERE for them. One batched read; a refused read leaves
  // the door 'unknown' — never a blind 'log'.
  const marketplaceFinalized = finalizedVendors.filter((s) => s.vendor.marketplace_vendor_id);
  const doorByVendor = new Map<string, PaymentDoor>();
  if (marketplaceFinalized.length > 0) {
    const { data: depRows, error: depErr } = await supabase
      .from('event_vendors')
      .select('vendor_id, deposit_recorded_at')
      .eq('event_id', eventId)
      .in(
        'vendor_id',
        marketplaceFinalized.map((s) => s.vendor.vendor_id),
      );
    if (depErr) console.error('[budget] deposit-marker read refused', depErr.message, { event_id: eventId });
    const deps = new Map(
      ((depRows ?? []) as { vendor_id: string; deposit_recorded_at: string | null }[]).map((r) => [
        r.vendor_id,
        r.deposit_recorded_at,
      ]),
    );
    for (const s of marketplaceFinalized) {
      const vid = s.vendor.vendor_id;
      doorByVendor.set(
        vid,
        paymentDoor({
          isMarketplaceVendor: true,
          depositRecordedAt: depErr || !deps.has(vid) ? undefined : (deps.get(vid) ?? null),
        }),
      );
    }
  }

  // Looked up among the BOOKED suppliers only (`finalizedVendors`), so nothing
  // about an un-booked supplier can reach a sheet.
  const snapshotByVendor = new Map(finalizedVendors.map((s) => [s.vendor.vendor_id, s]));
  const supplierExtras: Record<string, SupplierExtras> = {};
  for (const row of list.suppliers ?? []) {
    const s = snapshotByVendor.get(row.vendorId);
    const onSetnayan = Boolean(s?.vendor.marketplace_vendor_id);
    supplierExtras[row.vendorId] = {
      payments: (s?.payments ?? []).map((pay) => ({
        paymentId: pay.payment_id,
        paidAt: String(pay.paid_at).slice(0, 10),
        amountPhp: Number(pay.amount_php),
        method: pay.method,
        // ✅ Confirmed · waiting · refused (answer 2: a refused one is not Paid and says so).
        standing: paymentStanding({
          onSetnayan,
          vendorConfirmedAt: pay.vendor_confirmed_at,
          paymentRefusedAt: pay.payment_refused_at,
        }),
        asksTheSupplier: onSetnayan && pay.is_deposit_record === true && !pay.vendor_confirmed_at && !pay.payment_refused_at,
        // 🧾 The receipt document exists for a payment to a supplier on Setnayan (`/receipts/payment/[paymentId]`).
        receiptHref: onSetnayan ? routes.receipts.payment(pay.payment_id) : null,
      })),
      // Off Setnayan → recorded here. On Setnayan → whatever the read said. A
      // supplier the snapshot does not know at all is never logged blind.
      door: !s ? 'unknown' : onSetnayan ? (doorByVendor.get(row.vendorId) ?? 'unknown') : 'log',
      amountToPayHref: depositStepHref(eventId, row.vendorId),
      // A shop on Setnayan is reached through its conversation. Anyone else has
      // no thread to open, so Chat lands on Messages.
      chat: onSetnayan ? { kind: 'thread' } : { kind: 'link', href: `/dashboard/${eventId}/messages` },
      pricedForGuests: byTheHead?.get(row.vendorId) ?? null,
    };
  }

  /* ⋯ SHARE AND FILES (answer 6, D7) — Share as PDF with Paper, the spreadsheet, the calendar file and the price-range
     switch, all behind ⋯ (they stood above the totals and at the page's foot). Share and the spreadsheet only when the
     resolver answered; the switch is the hosts' alone (locked D1). */
  const more = (
    <div className="flex flex-col gap-sn-4" data-budget-more-body="">
      <BudgetFileActions eventId={eventId} fileSlug={budgetFileSlug} moneyAnswered={money !== null} />
      {budgetAccess.mayEdit ? (
        <div data-budget-share-band="">
          <ShareBudgetBandToggle eventId={eventId} initialShare={event?.share_budget_band === true} />
        </div>
      ) : null}
    </div>
  );
  /* 🔔 "REMIND THE HOSTS" (owner 2026-11-21) — for a viewer who is NOT a host and whose seat opens Payments (the booked
     coordinator: View). Due next carries the button on each supplier's row. */
  const remind = budgetAccess.mayEdit
    ? false
    : await (async (): Promise<boolean> => {
        const viewer = await fetchEventViewer(supabase, eventId, user.id);
        return !viewer.isCouple && resolveAreaLevel(viewer.delegatePermissions, 'payments') !== null;
      })();
  const sp = await searchParams;
  return (
    /* The full body, as Guests and Suppliers (3 Dec fault: a 768 px column on any screen). */
    <section className="sn-col max-w-none space-y-4" data-budget-page="">
      {/* id target for a `#budget-overview` link. scroll-mt keeps the title clear of the top edge on smooth-scroll. */}
      <PageMasthead id="budget-overview" className="scroll-mt-24" title="Budget" />

      {/* THE SIMPLEST BUDGET (owner 3 Dec 2026, `prototypes/budget_simplest_2026-12-03/`): four totals and the meter,
       *  then ONE list (Booked suppliers · Bought on Setnayan · Your expenses) or By category, and the right pane that
       *  rests on Due next. 🔒 WRITING money is the hosts' alone (locked D1): a delegate who may READ sees the same rows,
       *  the Target is a figure, and no pane offers a verb. */}
      <BudgetScreen
        eventId={eventId}
        canEdit={budgetAccess.mayEdit}
        remind={remind}
        suppliersClosed={budgetAccess.suppliersClosed}
        summary={{
          targetPhp: stripMoney.targetPhp,
          agreedPhp: summaryFigures.agreedPhp,
          paidPhp: summaryFigures.paidPhp,
          owedPhp: summaryFigures.owedPhp,
          overpaidPhp: money?.overpaid ?? 0,
          notTrackedPhp: money?.notTracked ?? 0,
          partial: ledgerRefused,
          // 🔌 A refused target read is not "no target" (reads-are-honest, 2026-11-02 audit #44).
          targetUnread: eventData === null && Boolean(eventRes.error),
        }}
        due={due}
        bars={bars}
        list={list}
        more={more}
        /* 🔗 `?pay=<line_item_id>` (Home's Budget widget): that payment's supplier, open on arrival. */
        initialPayVendorId={
          payTargetVendor(moneyRead?.lines ?? [], sp?.pay, list.suppliers) ??
          /* 💸 a coordinator's "Remind the hosts" notice lands a HOST on that supplier (2026-11-21) */
          (budgetAccess.mayEdit
            ? remindLandingVendor(sp?.remind, new Set((list.suppliers ?? []).map((r) => r.vendorId)))
            : null)
        }
        supplierExtras={supplierExtras}
        categories={costCategories}
        targetNote={
          <TraditionNotes
            muslim={isMuslimCeremony}
            mahrDescription={mahrDescription}
            chinese={isChineseCeremony}
            pax={chineseGuestCount}
          />
        }
      />

      {/* 🔦 First visit only — the spotlight (owner 2026-10-22, journey_fixes_later Host 4), after the journey. */}
      <Spotlight tourKey={HOST_PAGE_TOURS.budget} after={HOST_PAGE_TOURS_AFTER} replay="page" />
    </section>
  );
}
