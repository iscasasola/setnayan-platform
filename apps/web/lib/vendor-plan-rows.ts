/**
 * lib/vendor-plan-rows.ts — the words on the supplier's Plan screen (simpler supplier dashboard step 6; owner-APPROVED
 * 2026-10-14; prototype `supplier_easy_dashboard_2026-10-14_fable.html` SCREENS.plan).
 *
 * PURE. Every line is DERIVED from values the page already read — the plan table (`TIER_CAPS`), the live booking-fee
 * standing (`resolveBookingFeeStanding`), the catalogue price. Nothing here types a peso, a rate or a cap:
 *   · "What <plan> gives you" reads `TIER_CAPS` (checklist 16.2: the prototype's typed "Free · 1 booking a cycle" was
 *     wrong; the build must read the table). Counted features go through the SAME flag-aware allowance the actions
 *     enforce (`vendorAllowance` semantics), so the fold never promises a number the shop cannot use, or hides one it can.
 *   · The booking-fee line reads the live schedule through `planBookingFeeSentence(standing.schedule, …)` and the
 *     standing's own ordinal ("N of 5 used") — never `FEE_RATE`, never a flat ₱ (checklist X2).
 *
 * Held by `lib/vendor-plan-rows.test.ts`.
 */
import { planBookingFeeSentence, unverifiedBookingFeeScheduleSummary } from './booking-fee';
import { planRenewal } from './plan-renewal-words';
import { ordinalWord, type BookingFeeStanding } from './booking-fee-disclosure';
import { FREE_HELPER_SEATS } from './vendor-free-helper';
import { formatCount } from './format-number';
import { storageWords } from './downgrade-limits';
import { clientsKeptWords } from './supplier-client-room';
import { TIER_CAPS, TIER_LABEL, VENDOR_TIERS, WAITLIST_SETTING_MAX, asVendorTier, firstPlanWith, type VendorTier } from './vendor-tier-caps';
import { planWord } from './vendor-plan-change-words';
import { PRO_TOOLS_MIN_TIER } from './specialized-tools-access';
import { PLAN_CHATBOT_LEVEL } from './vendor-ai-level';

export type PlanRowBadge = { tone: 'ok' | 'wait' | 'no' | 'quiet'; word: string };
export type PlanLine = { key: string; title: string; line: string };

const n = (v: number) => (Number.isFinite(v) ? formatCount(v) : 'No limit');
const plural = (v: number, one: string, many: string) => (v === 1 ? one : many);

/** The smallest plan that includes a counted feature — mirrors `entryTierAllowance`, kept local so this file stays pure of flags. */
function entryAllowance(key: 'agentAccounts' | 'waitlistAcceptances'): number {
  for (const t of VENDOR_TIERS) {
    const v = TIER_CAPS[t][key];
    if (v > 0) return v;
  }
  return 0;
}

/** A counted feature as the shop actually gets it — the plan's own number, or the entry plan's while the paywall is off. */
export function allowance(planValue: number, key: 'agentAccounts' | 'waitlistAcceptances', paywallOn: boolean): number {
  if (planValue > 0) return planValue;
  return paywallOn ? planValue : entryAllowance(key);
}

/**
 * "What <plan> gives you" — read from the plan table, one line each. `paywallOn` is `isVendorFeatureGateEnabled()`
 * (the caller asks; this file reads no env). While it is OFF, every plan gets what the paywall would otherwise hold
 * back, and the lines say so rather than quoting a cap nobody enforces.
 */
export function planGivesLines(tierRaw: string | null | undefined, paywallOn: boolean): PlanLine[] {
  const tier: VendorTier = asVendorTier(tierRaw);
  const c = TIER_CAPS[tier];
  const seats = allowance(c.agentAccounts, 'agentAccounts', paywallOn);
  const waitlist = allowance(c.waitlistAcceptances, 'waitlistAcceptances', paywallOn);
  const free = FREE_HELPER_SEATS > 0 ? ` + ${formatCount(FREE_HELPER_SEATS)} free Helper` : '';
  const webPlan = firstPlanWith((x) => x.customWebsiteName);
  const branches = !Number.isFinite(c.branchesIncluded)
    ? 'No limit · one registered business'
    : c.branchesIncluded > 0
      ? `${formatCount(c.branchesIncluded)} included${canBuyMoreBranches(tier) ? ' · more can be added' : ''}`
      : 'Not on this plan';
  const insights = !paywallOn
    ? 'All of it — open to every plan today'
    : c.marketIntel
      ? 'All of it, with demand and price compare'
      : c.performanceAdvanced
        ? 'Funnel and where bookings come from'
        : c.performanceTrends
          ? 'The basics'
          : 'Not on this plan';
  return [
    {
      key: 'services',
      title: 'Services you can put up',
      line: `${n(c.serviceCardsTotal)} in total · ${Number.isFinite(c.parentCategories) ? `${formatCount(c.parentCategories)} ${plural(c.parentCategories, 'kind of work', 'kinds of work')}` : 'every kind of work'}`,
    },
    {
      key: 'helpers',
      title: 'Helpers',
      line: Number.isFinite(seats)
        ? `${formatCount(seats)} team ${plural(seats, 'seat', 'seats')}${free}`
        : `No limit${free}`,
    },
    {
      key: 'waitlist',
      title: 'Waiting list',
      // No plan limit since 2026-11-18 (ruling 32): at the setting's own ceiling the shop chooses its number.
      line: waitlist >= WAITLIST_SETTING_MAX ? `You choose, up to ${n(waitlist)} a date` : waitlist > 0 ? `${n(waitlist)} a date` : 'Not on this plan',
    },
    {
      key: 'holding',
      title: 'Asking for a date · couples at once',
      line: `${n(c.whitelistPerDate)} a date`,
    },
    // ⛔ No "How far you reach" line since 2026-11-19 — reach is not a plan allowance (owner: "unlock the range. not plan
    // dependend anymore"); once verified, every plan sets its own.
    { key: 'branches', title: 'Branches beyond your main shop', line: branches },
    {
      // 👥 Clients first (owner 2026-11-23 "Yes, clients first"): what the storage keeps, computed from the size
      // (`clientsKeptWords`, lib/supplier-client-room.ts), never typed. Its asterisk's footnote is `CLIENTS_FOOTNOTE`.
      key: 'clients',
      title: 'Clients you keep',
      line: clientsKeptWords(tier) ?? 'Couldn’t read',
    },
    {
      // 💾 Owner 2026-11-22 "FINAL LADDER": the plans ARE storage sizes — 50 MB · 1 GB · 50 GB · 250 GB · 750 GB (fixed 23 Nov; Pro 250 GB · Ultra 750 GB 8–9 Dec), in the words
      // `storageWords` prints everywhere else (decimal GB / TB).
      key: 'storage',
      title: 'Storage for your files',
      line: c.storageBytes === null ? 'Couldn’t read' : storageWords(c.storageBytes),
    },
    { key: 'insights', title: 'How is my business doing', line: insights },
    {
      key: 'web',
      title: 'Your own web address',
      line: c.customWebsiteName ? 'Yes' : webPlan ? `Comes with ${TIER_LABEL[webPlan]}` : 'Not on any plan',
    },
    // 💳 Folded into the plans (owner 2026-11-14, DECISION_LOG "SIMPLER SUPPLIER PLANS" item 3) — read from the gates.
    {
      key: 'tools',
      title: 'Specialized tools',
      // 🧰 Owner a02673ac (23 Nov): a paid widget is bought once in the Toolkit and works only on Plus, Pro or Ultra — so
      // no plan says it includes one. Below the plan floor, a bought widget stays locked ("Works again when you subscribe").
      line: isTierAtLeastPro(tier)
        ? 'Free widgets included · paid widgets work once bought in the Toolkit'
        : `${tier === 'free' ? 'Free widgets from Verified' : 'Free widgets included'} · paid widgets work from ${TIER_LABEL[PRO_TOOLS_MIN_TIER]}`,
    },
    { key: 'chatbot', title: 'AI chatbot', line: chatbotLine(tier) },
  ];
}

/** Is this plan at or above the plan floor a bought paid widget works on (`PRO_TOOLS_MIN_TIER`)? Order = `VENDOR_TIERS`. */
function isTierAtLeastPro(tier: VendorTier): boolean {
  return VENDOR_TIERS.indexOf(tier) >= VENDOR_TIERS.indexOf(PRO_TOOLS_MIN_TIER);
}

/** The chatbot a plan includes, in words — `PLAN_CHATBOT_LEVEL`, the table the inbox's gate reads. */
function chatbotLine(tier: VendorTier): string {
  const level = PLAN_CHATBOT_LEVEL[tier] ?? 'none';
  if (level === 'advanced') return 'Included — the smarter level: your voice, the couple’s language';
  if (level === 'basic') return 'Included — answers price, dates and what’s included';
  const first = VENDOR_TIERS.find((t) => PLAN_CHATBOT_LEVEL[t] === 'basic');
  return first ? `Comes with ${TIER_LABEL[first]}` : 'Not on this plan';
}

/**
 * The Booking fee row — from the LIVE standing for the shop's NEXT Setnayan booking (eventId null), plus how many
 * bills are waiting. `null` = render no row (the fee system is off). An unread standing says so; it never reads as free.
 */
/** The fee this shop pays on its next booking, verified or not. */
function scheduleLine(standing: Extract<BookingFeeStanding, { schedule: unknown; unverified?: boolean }>): string {
  return standing.unverified ? unverifiedBookingFeeScheduleSummary(standing.schedule) : planBookingFeeSentence(standing.schedule);
}

/** The same, with a clause after it. */
const scheduleBare: typeof scheduleLine = (standing) => scheduleLine(standing).replace(/\.$/, '');

export function bookingFeeRow(
  standing: BookingFeeStanding,
  dueCount: number,
): { line: string; badge: PlanRowBadge | null } | null {
  const due: PlanRowBadge | null = dueCount > 0 ? { tone: 'no', word: `${formatCount(dueCount)} to pay` } : null;
  switch (standing.kind) {
    case 'silent':
    // Said of one booking on its own page; this screen asks for the shop as a whole.
    case 'not_sourced':
      return due ? { line: 'Bills waiting', badge: due } : null;
    // 🎉 An event whose fee an admin waived (owner 13 Dec 2026). Said only with an event in hand; the plan screen has none.
    case 'event_waived':
      return { line: 'No booking fee for this event', badge: due ?? { tone: 'ok', word: 'Waived' } };
    case 'unreadable':
      return { line: 'Couldn’t check your fee just now — nothing changed', badge: due };
    case 'launch_offer':
      return { line: 'Setnayan launch offer · your next booking’s fee is waived', badge: due ?? { tone: 'ok', word: 'Waived' } };
    case 'promo_window':
      return { line: `${scheduleBare(standing)} · waived while a Setnayan promotion runs`, badge: due ?? { tone: 'ok', word: 'Waived' } };
    // ⚖ A booking frozen free before 20 Nov keeps its waiver; no booking made now takes a free place.
    case 'free':
      return {
        line: `${scheduleBare(standing)} · this booking stays free`,
        badge: due ?? { tone: 'ok', word: 'Waived' },
      };
    case 'billable':
      // 🏅 A free booking fee waiting (badge reward, owner 2026-11-05) — the next booking with a fee reads ₱0.
      if (standing.badgeReward === 'next') {
        return {
          line: `${scheduleBare(standing)} · a free booking fee ticket pays your next one by itself`,
          badge: due ?? { tone: 'ok', word: 'Ticket waiting' },
        };
      }
      // 🎁 Setnayan's every-Nth booking fee (owner 2026-11-20) — this booking was the Nth, so it is free.
      if (typeof standing.platformFree === 'number') {
        return {
          line: `${scheduleBare(standing)} · Setnayan's ${ordinalWord(standing.platformFree)} booking fee — free`,
          badge: due ?? { tone: 'ok', word: 'Waived' },
        };
      }
      return { line: scheduleLine(standing), badge: due };
  }
}

/** Ultra may buy branches past the included ones — `canBuyExtraBranches`, kept rank-local so this file stays pure. */
function canBuyMoreBranches(tier: VendorTier): boolean {
  return RANK[tier] >= RANK.enterprise;
}

const RANK: Record<VendorTier, number> = { free: 1, verified: 2, solo: 3, pro: 4, enterprise: 5 };

/**
 * What picking a plan DOES, in one line — the live ladder (migration `the_plan_change_ladder`): a higher plan is live
 * the day it is paid; a lower one starts when the current term ends; Free is simply not paying the next one (nothing
 * renews by itself). `expiresOn` is the day words for `tier_expires_at`, or null.
 */
export function planPickLine(
  currentRaw: string | null | undefined,
  picked: string,
  expiresOn: string | null,
  /** 🔁 `getIapGate().iap` — an Apple plan in the app renews until it is cancelled there (lib/plan-renewal-words.ts). */
  appleSells = false,
): string {
  const current = asVendorTier(currentRaw);
  const next = asVendorTier(picked);
  if (next === 'free' || next === 'verified') {
    if (RANK[current] <= RANK.verified) return 'You are on Free — nothing to pay';
    const renewal = planRenewal(appleSells);
    if (renewal.renews) return renewal.howToStop(expiresOn);
    return expiresOn
      ? `${renewal.title} · ${planWord(current)} ends ${expiresOn}, then Free`
      : `${renewal.title} · skip the next payment and you are on Free`;
  }
  if (next === current) return expiresOn ? `Adds a new term after ${expiresOn}` : 'Starts once your payment is confirmed';
  if (RANK[next] > RANK[current]) return 'Starts the day your payment is confirmed · what is left of your plan comes off';
  return expiresOn ? `Starts when ${planWord(current)} ends · ${expiresOn}` : 'Starts when your current plan ends';
}
