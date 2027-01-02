import { priceNowOf } from '@/lib/ask-facts';
import { Suspense } from 'react';
import { ErrorState } from '@/app/_components/states/error-state';
import { ActionButton } from '@/components/action-button';
import { RotateCw } from 'lucide-react';
import Link from 'next/link';
import { DATE_ANSWER_NOTICE } from '@/lib/date-change';
import { createAdminClient } from '@/lib/supabase/admin';
import { readSupplierPayoutReadiness } from '@/lib/vendor-payment-methods.server';
import type { PayoutReadiness } from '@/lib/deposit-pay-step';
import { PAYMENT_OPTIONS_HREF } from './_components/payout-method-nudge';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/auth';
import { businessProfileChecklist, fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { readAlertsOn, readCouplePhotosWaiting, readTodaySchedules, readTodayShopRow, type TodaySchedules, type TodayShopRow } from '@/lib/supplier-today.server';
import { resolveVendorRole, resolveVendorStanding, canManageVendor } from '@/lib/vendor-role';
import { VENDOR_DUTY_FOR_YOU, VENDOR_DUTY_NAME, dutyMay, type VendorDuty } from '@/lib/vendor-duties';
import { fetchVendorOverviewData, cardTimestamp } from '@/lib/vendor-overview';
import { ServerTimer } from '@/lib/server-timing';
// ⤴ THE ONE BUILD (8 Nov 2026, owner v112 "Jump"): the date change and delete request are answered on the client's
// Details (`ClientDayAnswers`); Today's rows open in place with the shipped forms (Today v3).
import { splitDesk } from '@/lib/vendor-desk-disposition';
import { fetchVendorFirstStepsState } from '@/lib/vendor-first-steps.server';
import type { FirstStepsRail } from '@/lib/vendor-first-steps';
import { CardBadgeCongratsMount } from './_components/card-badge-congrats-mount';
import { readCardBadgeCongrats } from '@/lib/card-badges.server';
import { parseCardBadgeCongratsParam } from '@/lib/card-badges';
import { ClaimWaitLines } from './_components/claim-wait-lines';
import { shopSetupHold, clientEventWaits, setupLeftInWords } from '@/lib/basic-setup-gate';
import { readClaimWaits } from '@/lib/claim-access-wait.server';
import { PapersRenewalLine } from './_components/papers-renewal-line';
import { UnheldDaysOnToday } from './_components/unheld-day-lines';
import { StayOnTodayLine } from './_components/stay-on-today-line';
import { SetnayanShopGiftLines } from './_components/setnayan-shop-gift-lines';
import { readShopGifts } from '@/lib/setnayan-shop-gift.server';
import { readPersonalInvitePlanPrices } from '@/lib/personal-invite-prices.server';
import { manilaToday } from '@/lib/std-views';
import { readCrewDays, readGivenClientsToday, readShopDays, type GivenClientsToday } from '@/lib/given-clients-today.server';
import { GivenClientsTodayList } from './_components/given-clients-today';
import { shortDay } from '@/lib/supplier-today';

import { PageMasthead } from '@/app/_components/page-masthead';
import {
  lockAgreeFeeHeld,
  lockAgreePayHref,
  lockAgreeGiftBuy,
  lockAgreeHalls,
  lockAgreeNotice,
  lockDeclineNotice,
  type LockAnswerNotice,
} from '@/lib/lock-answer-notice';
import { isStoreShellRequest } from '@/lib/request-platform';
import { GiftReturnBanner } from '@/app/vendor-dashboard/shop/promote/_components/gift-return-banner';
import { shopFindability, findabilityNotice } from '@/lib/vendor-shop-findable';
import { readAskFacts } from '@/lib/agree-gifts.server';
import { fetchDueFeeBills, FEE_BILLS_UNREADABLE } from '@/lib/booking-fee-disclosure.server';
import { billsForSurface, type DueFeeBill } from '@/lib/booking-fee-disclosure';
import { SupplierTodayScreen } from './_components/supplier-today-screen';
import { SupplierToast } from './_components/supplier-toast';
import { assembleSupplierToday } from '@/lib/supplier-today-view';
import { displayServiceLabel } from '@/lib/vendors';
import { resolveFeeEnforcement } from '@/lib/vendor-event-fee-access.server';
import { cookies } from 'next/headers';
import { readTodayV2 } from '@/lib/supplier-today-v2.server';
import { forecastForBooking } from '@/lib/booking-fee-disclosure.server';
import { TODAY_ASIDE_COOKIE, readTodayAside } from '@/lib/today-aside';
import type { FeeDisclosure } from '@/lib/booking-fee-disclosure';
import { buildTodayV2 } from './_components/today-v2-assemble';
import { readFairSweep } from '@/lib/fair-presentation-sweep.server';
import { todayHealthRows } from '@/lib/supplier-today-v2';
import { todaySetupRows } from '@/lib/supplier-setup';
import { PapersWaitLine } from './_components/papers-wait-line';
import { SHOP_FEE_PAYER } from '@/lib/shop-money-people';
import { RoleNotRead } from './_components/role-not-read';
import { shopFeePayer } from '@/lib/shop-money-people.server';

/**
 * /vendor-dashboard — the supplier's TODAY (the console root lands here; the key stays `overview`, four systems read it).
 *
 * FIVE TABS (owner 1 Dec 2026, "Approved"; corpus `prototypes/supplier_five_tabs_2026-12-01`, brief
 * `SUPPLIER_DASHBOARD_SIMPLER_BRIEF_2026-12-01.md` § 4.1 and § 11): Today is ONE list of what needs the supplier's hand
 * today — money, booking decisions, the event day, reputation, shop health and (a new shop) setup. Never a reply: those
 * live in Clients › Unread. Done rows grey out and stay. Everything else that used to sit here has one home now.
 *
 * Role-aware: agent/viewer team members see a team-member landing instead. Owner/admin get the list.
 * 🔒 app/vendor-dashboard/_components/today-is-one-list.test.ts
 */
export const metadata = { title: 'Today' };

/**
 * 🧑‍🤝‍🧑 A teammate's Today (six roles, owner 19 Nov 2026): which role they hold and what it opens — the same words as
 * Team › Roles — so nobody lands on a page that only says "ask your owner". The per-role Today (each role's own tasks)
 * is the later Today-scoping PR; this says what is true now. With the role unread, the shipped line.
 */
function AgentHome({ duty, today, askWho, clientsClosed }: { duty: VendorDuty | null; today: GivenClientsToday | null; /** The shop's owner, by name: whom to ask. */ askWho: string; /** A client was opened by a role without clients. */ clientsClosed: boolean }) {
  return (
    <div className="mx-auto w-full max-w-6xl tab:max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <PageMasthead
        titleNode={
          <>
            {duty ? `You’re on the team · ${VENDOR_DUTY_NAME[duty]}` : 'You’re on the team'}
          </>
        }
      />
      {clientsClosed ? (
        <p role="status" className="mb-4 text-sm text-ink/75" data-clients-closed="">
          Clients aren&rsquo;t part of your role. Ask {askWho}.
        </p>
      ) : null}
      {today ? (
        <div className="mb-4">
          <GivenClientsTodayList today={today} crew={duty === 'event_crew'} reads={duty === 'helper'} />
        </div>
      ) : null}
      <div className="sn-tile p-5 text-sm text-ink/65" data-agent-home-duty={duty ?? ''}>
        {duty ? (
          <>
            {/* Can and can't, once: the role's one-line summary says the same and stays where a role is picked. */}
            <p className="text-ink">{VENDOR_DUTY_FOR_YOU[duty].detail}</p>
            <p className="mt-2">Need something your role doesn&rsquo;t open? Ask {askWho} — they can change your role on Team.</p>
          </>
        ) : (
          <>
            Need access to something now? Ask your supplier owner to assign you to the
            services you&apos;ll be managing.
          </>
        )}
      </div>
    </div>
  );
}

/**
 * "What needs you today — Wednesday, July 1."
 *
 * 🔴 `en-PH` IS A LANGUAGE, NOT A PLACE. Until 2026-09-10 this passed the
 * Philippine LOCALE and no time zone, so it formatted the SERVER's instant with
 * Filipino wording — and the server runs in UTC. Measured on the live site at
 * Manila 2026-09-10 02:33 (UTC 09-09 18:33): the page greeted the shop with
 * "Wednesday, September 9". **Every Filipino supplier who opens the app after
 * 8pm was shown yesterday**, and everything on this page that means "today"
 * moved with it — Next booking, Upcoming, Open tasks.
 *
 * ⚠ CI runs in UTC, the one clock on which this cannot be seen. Same family as
 * the 2026-08-04 wall-clock sweep (`venueNowMs`, `formatEventDate`); this page
 * was not in it.
 *
 * The zone is Setnayan's own market, matching `anniversary-dates.ts` and the
 * coordinator broadcasts — a supplier dashboard is read where the shop is.
 */
function todayLabel(): string {
  return new Date().toLocaleDateString('en-PH', {
    timeZone: 'Asia/Manila',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

/**
 * The desk takes two answers that redirect back to it — the deposit refusal and
 * (via its own path) the review reply. A REFUSAL IN SILENCE IS INDISTINGUISHABLE
 * FROM ONE THAT NEVER HAPPENED: the row simply vanishes, so without this the
 * supplier who just said "it never arrived" has no way to know it was recorded
 * and the couple told. Four outcomes, each said plainly.
 */
const DEPOSIT_ANSWER_NOTICE: Record<string, string> = {
  ok: 'We told them it never arrived. Their record stays, marked as not received, and they can send it again.',
  already: 'That was already answered — nothing changed.',
  already_confirmed:
    'This payment was already confirmed, so it can no longer be marked as never received. Open the customer if that needs sorting out.',
  not_recorded: 'There was nothing to answer — they have no payment recorded here.',
  error: 'That did not go through. Nothing changed — please try again.',
};

export default async function VendorOverviewPage({
  searchParams,
}: {
  searchParams?: Promise<{
    deposit_answer?: string;
    lock_agree?: string;
    /** `held` — the yes left an unpaid booking fee, so the couple's news waits on it (`vendorAgreeToLock`). */
    fee?: string;
    /** 💳 The fee the yes left (`payLaterHref`), so its Pay opens that fee's pay page. */
    ref?: string;
    lock_decline?: string;
    /** `hall_taken` — the card's taken halls and the free ones to offer (`lockAgreeHallsParam`). */
    taken?: string;
    /** 🎁 `gift_needed` — the store door with the way back (`lockAgreeGiftBuy`). */
    gift_buy?: string;
    free?: string;
    competing?: string;
    price_now?: string;
    date_answer?: string;
    /** `{serviceId}.{badge}` — the card-badge Today line's link (`cardBadgeCongratsHref`): open its congratulations. */
    card_badge?: string;
    /** `1` — "I delivered this service" answered on a Today row (`vendorMarkServiceComplete`, Today v2). */
    completed?: string;
    /** `closed` — a client's address was opened by a role without clients (`CLIENTS_CLOSED_HREF`). */
    clients?: string;
    /** `1` — a couple's invite was accepted (Door A of the supplier onboarding): draw Today's welcome. */
    claimed?: string;
    /** `1` — the shop was just opened (Doors B and C): draw Today's welcome. */
    opened?: string;
    /** The door's first card when it is not made yet (`waiting` · `refused`) or was skipped — `lib/supplier-onboarding.ts`. */
    card?: string;
    card_title?: string;
    card_price?: string;
    card_category?: string;
    card_why?: string;
    /** `unread` — Door A: Edit was picked on the first card, but the card could not be found to open (ship review 21 Nov). */
    card_edit?: string;
  }>;
}) {
  const search = (await searchParams) ?? {};
  const depositAnswer = search.deposit_answer
    ? DEPOSIT_ANSWER_NOTICE[search.deposit_answer] ?? DEPOSIT_ANSWER_NOTICE.error
    : null;

  // 🗓 Move · Unlock, said out loud (`vendorAnswerDateChange`).
  const dateAnswer = search.date_answer
    ? DATE_ANSWER_NOTICE[search.date_answer] ?? DATE_ANSWER_NOTICE.failed
    : null;

  // ── THE ANSWER TO A BOOKING ASK, SAID OUT LOUD ───────────────────────────
  // `vendorAgreeToLock` / `vendorDeclineLock` have always redirected here with
  // the RPC's own status in the query string, and until now NOTHING READ IT:
  // every one of the refusals `vendor_agree_to_lock` can return landed as a
  // page reload with the request card still sitting there. Success is
  // self-evident (the card disappears); every failure looked like a dead
  // button. The sentences live in `lib/lock-answer-notice.ts`, and a db test
  // fails if the RPC learns a status that has no sentence.
  const competing = Number.parseInt(search.competing ?? '', 10);
  const lockAnswer: LockAnswerNotice | null =
    lockAgreeNotice(search.lock_agree, {
      competing: Number.isFinite(competing) ? competing : null,
      feeHeld: lockAgreeFeeHeld(search.fee),
      payHref: lockAgreePayHref(search.ref),
      // RW-38: the live gate, so the notice claims a gate only when there is one.
      feeLocksEvent: lockAgreeFeeHeld(search.fee) ? await resolveFeeEnforcement() : false,
      halls: lockAgreeHalls(search.taken, search.free), giftBuy: lockAgreeGiftBuy(search.gift_buy), priceNow: priceNowOf(search.price_now), storeShell: await isStoreShellRequest(),
    }) ?? lockDeclineNotice(search.lock_decline);
  // ⚡ The layout already asked the auth server who this is (`getCurrentUser`,
  // remembered per request) — asking again here was a second auth round trip on
  // every open of Today (2026-10-23, the speed pass).
  const [supabase, user] = await Promise.all([createClient(), getCurrentUser()]);
  if (!user) redirect('/login');

  // Role + profile have no dependency on each other — resolve them together.
  // Both are React-cache()-wrapped and were already read by the vendor layout
  // in this same request, so these calls hit the per-request cache rather than
  // re-querying (2026-07-01 perf).
  const [vendorRole, profile] = await Promise.all([
    resolveVendorRole(supabase, user.id),
    fetchOwnVendorProfile(supabase, user.id),
  ]);
  if (vendorRole && !canManageVendor(vendorRole)) {
    const standing = await resolveVendorStanding(supabase, user.id).catch(() => null);
    // Somebody who works their own clients reads what waits on them there; Event Crew read the days they were given, each a
    // door to its Hub. A Helper reads the shop's days. Marketing holds none.
    const today =
      vendorRole === 'agent' && profile
        ? await readGivenClientsToday(supabase, { vendorProfileId: profile.vendor_profile_id, services: profile.services ?? [], userId: user.id })
        : standing?.duty === 'event_crew' && profile
          ? await readCrewDays(supabase, profile.vendor_profile_id)
          : standing?.duty === 'helper' && profile
            ? await readShopDays(supabase, profile.vendor_profile_id)
            : null;
    const clientsClosed = search.clients === 'closed' && standing !== null && !dutyMay(standing.duty, 'clients');
    return <AgentHome duty={standing?.duty ?? null} today={today} askWho={profile ? (await shopFeePayer(profile.vendor_profile_id)).name : SHOP_FEE_PAYER} clientsClosed={clientsClosed} />;
  }

  // No profile yet (fresh team-member without an owned shop) — a light landing
  // that routes them to create one. No feed to compute.
  if (!profile) {
    return (
      <div className="mx-auto w-full max-w-6xl tab:max-w-3xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <header className="mb-6 space-y-1.5">
          <h1 className="sn-h1">Today</h1>
          <p className="text-sm text-ink/60">
            What needs you today — {todayLabel()}.
          </p>
        </header>
        <div className="sn-tile p-6">
          <p className="home-k2 !my-0">Team access</p>
          <h2 className="mt-2 text-xl font-semibold text-ink">You&rsquo;re on a supplier team.</h2>
          <p className="mt-2 text-sm text-ink/65">
            You don&rsquo;t own a supplier profile yet. Reach the team owner to be
            added to bookings + chats, or
            {/* /open-shop, never /signup: this reader is already signed in, and
                /signup sends a signed-in visitor straight back here. */}
            <Link
              href="/open-shop"
              className="ml-1 font-semibold underline"
              style={{ color: 'var(--sn-gold-700)' }}
            >
              create your own
            </Link>
            .
          </p>
        </div>
      </div>
    );
  }

  // Everything below is the whole shop's, read with the server's rights. A role that could not be read is not a yes to it.
  if (!vendorRole) return <RoleNotRead />;

  const timer = new ServerTimer('vendor-dashboard/overview');
  const todayIso = manilaToday();
  const vendorProfileId = profile.vendor_profile_id;
  const admin = createAdminClient();
  /*
    📋 FIVE TABS (owner 1 Dec 2026; corpus `prototypes/supplier_five_tabs_2026-12-01`, brief § 4.1): Today is ONE list.
    Every read below feeds a row of it — and they all start together, in ONE batched round beside the desk (the slow
    one). What Today no longer draws, it no longer reads: the stats, Next events, Events you run, the badge card, the
    grow plan, the welcome and the six setup folds each have their one home now (Shop › Business · Clients · Shop ›
    Badges · the setup ROWS here).
  */
  // ⚡ What this shop owes Setnayan and whether the gate holds need only the signed-in id.
  const feeBillsP = fetchDueFeeBills(supabase, user.id, vendorProfileId).catch(() => FEE_BILLS_UNREADABLE);
  const feeEnforcedP = resolveFeeEnforcement();
  feeEnforcedP.catch(() => undefined);
  // 🔗 Joined from a couple's link and still waiting for their Approve (audit G3) — said on Today, never silent.
  const claimWaitsP = readClaimWaits(user.id).catch(() => ({ ok: false }) as const);
  // 🎁 Setnayan's gifts to this shop (owner 14 Nov 2026); a refusal is drawn as a refusal, never as "no gift".
  const shopGiftsP = readPersonalInvitePlanPrices()
    .catch(() => null)
    .then((prices) => readShopGifts(admin, vendorProfileId, Date.now(), prices))
    .catch(() => ({ ok: false }) as const);
  // 📋 Done today · the cover-less card · the put-offs · the owner's windows (`lib/supplier-today-v2.server.ts`).
  const v2ReadsP = readTodayV2({ supabase, admin, vendorProfileId, todayIso }).catch(() => null);
  const asideP = cookies().then((c) => readTodayAside(c.get(TODAY_ASIDE_COOKIE)?.value ?? null, todayIso)).catch(() => readTodayAside(null, todayIso));
  const cardBadgeLink = parseCardBadgeCongratsParam(search.card_badge);
  const cardBadgeCongratsP = cardBadgeLink ? readCardBadgeCongrats(admin, vendorProfileId, cardBadgeLink).catch(() => null) : Promise.resolve(null);
  // 🩺 The shop's health: the fair-name sweep and the couple photos waiting for Approve. A refusal is said on the list.
  const fairP = readFairSweep(supabase, { vendorProfileId, shopName: profile.business_name ?? null, tagline: profile.tagline ?? null }).catch(() => null);
  const couplePhotosP = readCouplePhotosWaiting(supabase).catch(() => null);
  // 🔔 The setup row "Get an alert for every new inquiry" is grey once a device of this person gets the alerts.
  const alertsOnP = readAlertsOn(supabase, vendorProfileId, user.id).catch(() => null);
  const shopRowP = readTodayShopRow(supabase, vendorProfileId);
  const schedulesP = readTodaySchedules(supabase, vendorProfileId, todayIso);
  // 🧰 Only a shop not yet verified has setup rows. It needs the shop row and the schedules only, so it starts the
  // moment those land — beside the overview read, never after it (the 8-trips budget, `the-supplier-today-reads-together`).
  const firstStepsP: Promise<FirstStepsRail | null> = Promise.all([shopRowP, schedulesP])
    .then(([row, sched]) =>
      row?.verified
        ? null
        : fetchVendorFirstStepsState(supabase, profile, {
            verified: row ? row.verified : undefined,
            blocks: sched.complete ? { notAvailable: sched.notAvailableAhead, outside: sched.outside.length } : undefined,
          }),
    )
    .catch(() => null);

  const readPay = () => readSupplierPayoutReadiness({ adminClient: admin, vendorProfileId, vendorUserId: profile.user_id }).catch((): PayoutReadiness => 'unreadable');
  // 💳 The setup row "Add how clients pay you" starts beside the first steps, for the same shops.
  const setupPayP = shopRowP.then((row) => (row?.verified ? null : readPay())).catch(() => null);

  let data;
  let shopRow: TodayShopRow | null;
  let schedules: TodaySchedules;
  try {
    [data, shopRow, schedules] = await timer.track('overview-data', () =>
      Promise.all([fetchVendorOverviewData(supabase, vendorProfileId, profile.services ?? [], true), shopRowP, schedulesP]),
    );
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[/vendor-dashboard overview] loader failed', err);
    // 🪪 Drawing frame today-fail: the date, "Today", and "Couldn't read your list" + Try again — never "done".
    return (
      <div className="mx-auto w-full max-w-xl px-4 py-4 sm:px-6 sm:py-10" data-today-read="failed">
        <p className="text-sn-base text-[color:var(--m-slate-2)]">{shortDay(todayIso)}</p>
        <PageMasthead title="Today" />
        <div className="sn-frame mt-3 p-4">
          <ErrorState
            title="Couldn’t read your list"
            broke="We couldn’t load Today just now."
            survived="Your tasks are still there."
            todo="Try again in a moment."
            actions={<ActionButton tone="brand" main icon={<RotateCw aria-hidden className="h-4 w-4" strokeWidth={1.9} />} label="Try again" href="/vendor-dashboard" />}
          />
        </div>
      </div>
    );
  }

  const { whatsNew, upcoming, deskIncomplete } = data;
  // The desk cut in two (`splitDesk`, 2026-09-22): the asks, oldest first, and the closed lines. No second sort.
  const { answer: needsAnswer, news: nothingToAnswer } = splitDesk(whatsNew);
  // S19 · can a couple see anywhere to pay this shop? Asked when a booking ask is on screen (Agree needs it) or the setup rows are.
  const hasLockAsk = needsAnswer.some((c) => c.kind === 'lock_request');

  const [firstSteps, payoutReadiness, feeBillsRead, feeEnforced]: [FirstStepsRail | null, PayoutReadiness, Awaited<ReturnType<typeof fetchDueFeeBills>>, boolean] = await Promise.all([
    firstStepsP,
    setupPayP.then((pay) => pay ?? (hasLockAsk ? readPay() : 'unreadable')),
    feeBillsP,
    feeEnforcedP,
  ]);
  // 💸 An unreadable bill list is not "you owe nothing": the list says so and Today is never "done".
  const todayFeeBills: DueFeeBill[] = feeBillsRead === FEE_BILLS_UNREADABLE ? [] : billsForSurface(feeBillsRead, 'today');
  timer.flush();

  const findability = shopFindability({
    publicVisibility: (profile as { public_visibility?: unknown }).public_visibility,
    railShowing: firstSteps != null,
    findLock: shopRow?.findLock ?? null,
  });
  const findabilityBanner = findabilityNotice(findability);
  const firstCategory = (profile.services ?? [])[0] as string | undefined;
  const checklist = businessProfileChecklist(profile);
  // 🚪 A client let them in, and their event still waits for the basics: Today names it with what is left — by the
  // layout's own rule (`shopSetupHold`) and for the person's real role, never a second one.
  const setupHold = shopSetupHold({
    measured: !profile.legacy_read && shopRow !== null,
    canManage: canManageVendor(vendorRole),
    verificationState: shopRow?.verified ? 'verified' : null,
    publicVisibility: profile.public_visibility,
    checklist,
  });

  // 🧩 ONE ASSEMBLY (`lib/supplier-today-view.ts`) for the desk rows and the bills — the dev lab draws the same.
  const renderNow = Date.now();
  const view = assembleSupplierToday({
    needsAnswer,
    closed: nothingToAnswer,
    deskIncomplete: deskIncomplete || feeBillsRead === FEE_BILLS_UNREADABLE,
    upcoming,
    bookingsComplete: data.bookingsComplete,
    schedules,
    firstSteps,
    verified: shopRow ? shopRow.verified : firstSteps == null,
    findable: findability.findable,
    findability: findabilityBanner ? { title: findabilityBanner.title, body: findabilityBanner.body, cta: findabilityBanner.cta ?? null } : null,
    feeBills: todayFeeBills,
    feeEnforced,
    earnings: null,
    credit: null,
    gift: null,
    payoutReadiness,
    payoutHref: PAYMENT_OPTIONS_HREF,
    shop: {
      name: profile.business_name,
      categoryWord: firstCategory ? displayServiceLabel(firstCategory) : null,
      details: checklist,
      awardWord: null,
      milestoneWord: null,
    },
    views: null,
    inquiries28: null,
    askDayHolds: data.askDayHolds,
    dayFacts: null,
    setupDrawn: false,
    todayIso,
    now: renderNow,
    since: cardTimestamp,
  });

  // The outcome of an answer given ON this page — the shared top toast and the whole sentence as the status line.
  //   ok = it happened · note = nothing changed · bad = refused or failed. "Try again" only where it can work.
  const genericFailure = new Set([lockAgreeNotice('error')?.text, DATE_ANSWER_NOTICE.failed, DEPOSIT_ANSWER_NOTICE.error].filter(Boolean));
  const outcome: { text: string; tone: 'ok' | 'note' | 'bad'; door?: { label: string; href: string } | null } | null = lockAnswer
    ? {
        text: lockAnswer.text,
        tone: lockAnswer.tone === 'ok' ? 'ok' : lockAnswer.tone === 'noop' ? 'note' : 'bad',
        door: lockAnswer.door ?? null,
      }
    : dateAnswer
      ? {
          text: dateAnswer,
          tone:
            search.date_answer === 'moved' || search.date_answer === 'unlocked'
              ? 'ok'
              : search.date_answer === 'already' || search.date_answer === 'not_yours'
                ? 'note'
                : 'bad',
        }
      : search.completed === '1'
        ? { text: 'Marked as delivered. The hosts can now confirm they received it — that opens your review.', tone: 'ok' as const }
      : depositAnswer
        ? {
            text: depositAnswer,
            tone:
              search.deposit_answer === 'ok'
                ? 'ok'
                : depositAnswer === DEPOSIT_ANSWER_NOTICE.error
                  ? 'bad'
                  : 'note',
          }
        : null;

  const [v2r, aside, feeForecasts, askFacts, fair, couplePhotos, alertsOn] = await Promise.all([
    v2ReadsP,
    asideP,
    Promise.all(
      needsAnswer
        .filter((c): c is Extract<typeof c, { kind: 'lock_request' }> => c.kind === 'lock_request')
        .slice(0, 5)
        .map(async (c) => [c.eventVendorId, await forecastForBooking(admin, { vendorProfileId, eventVendorId: c.eventVendorId }).catch(() => null)] as const),
    ).then((pairs) => Object.fromEntries(pairs) as Record<string, FeeDisclosure | null>),
    // The price and the gift of each yes, for the same asks.
    Promise.all(
      needsAnswer
        .filter((c): c is Extract<typeof c, { kind: 'lock_request' }> => c.kind === 'lock_request')
        .slice(0, 5)
        .map(async (c) => [c.eventVendorId, await readAskFacts(admin, { vendorProfileId, eventVendorId: c.eventVendorId })] as const),
    ).then((pairs) => Object.fromEntries(pairs)),
    fairP,
    couplePhotosP,
    alertsOnP,
  ]);

  const { view: viewV2, v2 } = buildTodayV2({
    view,
    needsAnswer,
    closed: nothingToAnswer,
    deskIncomplete,
    billsUnread: feeBillsRead === FEE_BILLS_UNREADABLE,
    now: renderNow,
    reads: v2r,
    aside,
    feeForecasts,
    askFacts,
    payoutReadiness,
    todayIso,
    // The event that is today is a row; it opens the live console.
    events: upcoming,
    eventsUnread: data.bookingsComplete === false,
    newAsks: data.newAsks ?? 0,
    health: todayHealthRows({ fair: fair?.items ?? null, couplePhotosWaiting: couplePhotos, noCover: v2r?.noCover ?? null }),
    healthUnread: [...(fair ? fair.unread : ['your shop names']), ...(couplePhotos === null ? ['the photos clients shared'] : []), ...(v2r && !v2r.coversUnread ? [] : ['your card photos'])],
    setup: firstSteps ? todaySetupRows({ rail: firstSteps, checklist: checklist.items, alertsOn, pay: payoutReadiness, hold: setupHold }) : null,
  });

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-4 sm:px-6 sm:py-10">
      {/* The toast that says how an answer went (a booking ask · a date change · a payment that never arrived). */}
      {outcome ? <SupplierToast text={outcome.text} tone={outcome.tone} retry={genericFailure.has(outcome.text)} line={false} /> : null}
      {/* 🔔 The notice lines Today keeps (shop health): a gift order coming back, Setnayan's gifts, a couple's link
          waiting, which services stay on, the papers renewal. Each draws nothing when there is nothing to say. */}
      <GiftReturnBanner className="mb-3" />
      <SetnayanShopGiftLines read={await shopGiftsP} now={renderNow} />
      <ClaimWaitLines read={await claimWaitsP} left={setupHold && clientEventWaits(setupHold) ? setupLeftInWords(setupHold) : null} />
      <PapersWaitLine rail={firstSteps} />
      <StayOnTodayLine supabase={supabase} vendorProfileId={vendorProfileId} />
      <PapersRenewalLine supabase={supabase} vendorProfileId={vendorProfileId} />
      <Suspense fallback={null}>
        <UnheldDaysOnToday vendorProfileId={vendorProfileId} />
      </Suspense>
      {/* 🏅 A card badge arrives as a notification; its link lands here and opens the congratulations. */}
      <CardBadgeCongratsLink read={await cardBadgeCongratsP} />
      <SupplierTodayScreen view={viewV2} v2={v2} outcome={outcome} todayIso={todayIso} />
    </div>
  );
}

/** The congratulations a card-badge Today line opens, or nothing (no link, not this shop's, or no longer held). */
function CardBadgeCongratsLink({ read }: { read: Awaited<ReturnType<typeof readCardBadgeCongrats>> }) {
  if (!read) return null;
  return <CardBadgeCongratsMount cardName={read.cardName} badge={read.badge} name={read.name} tag={read.tag} rule={read.rule} />;
}
