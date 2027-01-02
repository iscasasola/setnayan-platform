/**
 * The vendor's order of operations — the six things a new shop does, in order,
 * from "I just opened" to "I'm live and can run this myself" — and the approval
 * that happens TO them after.
 *
 * 🧰 SIX STEPS (simpler supplier dashboard, owner APPROVE 2026-10-14; prototype
 * `supplier_easy_dashboard_2026-10-14_fable.html`, moment "First-time setup"):
 * Your details · Add what you offer · Send your documents · Mark the days you are
 * not available · Add the bookings you already have · Show your QR to the next
 * couple. Two were new (days off, bookings from outside); the rest kept their
 * meaning and took the plain words. "Setnayan approves you" stays as the last,
 * never-actionable row (`go_live`) — it is not one of the six, and Today counts
 * "N of 6" over `actionable` only.
 *
 * WHY THIS EXISTS (owner 2026-08-09): a brand-new shop lands on the Overview and
 * sees an empty decision feed, zeroed tiles and the line "new leads land here the
 * moment a couple unlocks you" — which cannot happen, because an unverified shop
 * is invisible to every couple. Everything a vendor needs to do before that IS
 * built; nothing told them the ORDER. This module is that order, computed from
 * live state so it can never congratulate a vendor for a step they haven't done.
 *
 * ── THE ORDER IS A RECOMMENDATION, NOT A LOCK ──────────────────────────────────
 * Exactly one step is `now`. Later steps render dimmed WITHOUT a call-to-action,
 * but their links stay live: a vendor could always build a service card before
 * finishing their profile and that still works. Turning the rail into a set of
 * locked doors would REMOVE shipped ability, which is a regression, not a
 * feature. Since 2026-11-14 (owner, DECISION_LOG "VERIFICATION IS THREE PAPERS
 * AND ONE SUBMIT" — profile gate: "Yes, remove it") NOTHING outside the papers
 * blocks the documents step: the business profile no longer gates Submit, so
 * the step's `blockedBy` is always null.
 *
 * ── WAITING IS NOT DOING ───────────────────────────────────────────────────────
 * Once documents are submitted the vendor cannot act on them — the 5-business-day
 * review is Setnayan's move. A step in `waiting` is therefore SKIPPED when picking
 * `now`, which promotes "bring in the customers you already have" to the current
 * action. That is deliberate: it is the honest answer to "what do I do while I
 * wait", and it is free and works unverified.
 *
 * Pure + input-only so the ordering rules are testable without a database.
 */

import { VERIFY_WINDOW_WORDS } from '@/lib/verify-queue';
import { SERVICE_MAKER_HREF } from './service-picker-anchor';
import { formatCount } from '@/lib/format-number';
import { INSPIRATION_LIBRARY_HREF, INSPIRATION_LIBRARY_ROW } from './inspiration-library-entry';
import { toGoWord, type OfferProgress, type UnfinishedCard } from './supplier-setup';

export type FirstStepKey =
  | 'shop_details'
  | 'logo'
  | 'service_card'
  | 'inspiration'
  | 'documents'
  | 'not_available'
  | 'outside_bookings'
  | 'own_customers'
  | 'go_live';

/**
 * `done`    — condition met.
 * `now`     — the one step being recommended right now. At most one per rail.
 * `waiting` — submitted; Setnayan is reviewing. Nothing for the vendor to press.
 * `later`   — not yet recommended. Reachable, just not the suggested next thing.
 */
export type FirstStepState = 'done' | 'now' | 'waiting' | 'later';

export type VerificationAppStatus =
  | 'none'
  | 'draft'
  | 'pending_review'
  | 'in_review'
  | 'approved'
  | 'rejected'
  | 'withdrawn';

export type FirstStep = {
  key: FirstStepKey;
  /** 1-based position, for the numbered bullet. */
  n: number;
  title: string;
  /** One plain sentence, in the vendor's language — never the plumbing. */
  body: string;
  state: FirstStepState;
  href: string | null;
  cta: string | null;
  /** Live counter ("6 of 8 in"), or null when the step has nothing to count. */
  meter: string | null;
  /**
   * The real, code-enforced reason this step cannot be COMPLETED yet, from
   * OUTSIDE the step. Null on every step since 2026-11-14 (the profile gate on
   * the documents step was removed); kept so a future real gate has a place.
   */
  blockedBy: string | null;
};

export type FirstStepsInput = {
  /** `vendor_profiles.verification_state === 'verified'`. */
  verified: boolean;
  /**
   * Business-profile checklist counts (`businessProfileChecklist`) — WITHOUT the logo, which is its own
   * step since 2026-10-22 (owner "Yes to all", journey_fixes Supplier 2 · A).
   */
  profileDone: number;
  profileTotal: number;
  /**
   * The logo is in. Absent → read off the counts: a complete profile has one (the checklist requires it),
   * an incomplete one is treated as not yet — a rail nags rather than congratulates (see the server half).
   */
  hasLogo?: boolean;
  /** How many service cards the shop has authored (any state). */
  serviceCount: number;
  /** The card to finish while none of the shop's cards is on its page and none is complete (`cardToFinish`). */
  unfinishedCard?: UnfinishedCard | null;
  /** Latest verification application status; 'none' when never started. */
  docsStatus: VerificationAppStatus;
  /** This login isn't the shop's owner: the owner sends the papers, so the row asks nothing of them. */
  papersAreTheOwners?: boolean;
  /** The REQUIRED papers in, and how many are required (three since 2026-11-14) — the one count shown (owner 2026-10-22). */
  docsIn: number;
  docsTotal: number;
  /**
   * Server-computed submit blockers from `verificationSubmitMissing`. Empty
   * means the vendor can press Submit today.
   */
  submitMissing: readonly string[];
  /** Customers on their list — booked events + accepted conversations. */
  customerCount: number;
  /** Days marked not available (manual blocks) — any at all. Absent = not measured = not done. */
  notAvailableCount?: number;
  /** Bookings from outside already added (external-client blocks). Absent = not measured = not done. */
  outsideCount?: number;
  /** Admin's decision reason when the application came back rejected. */
  rejectionReason?: string | null;
  /**
   * 🎫 The ticket and place in line while the papers wait (owner 2 Dec 2026 — `lib/verify-queue.ts`). Absent / null =
   * not waiting or not read; the row then says the window alone.
   */
  queueWords?: string | null;
  /**
   * 🌱🖼 "Add to the inspiration library" as a COUNTED step (prototype `supplier_personal_invite_2026-10-23` frame
   * B6, owner-approved) — present only when the shop's trades supply a part (`moodboardLibraryAccessForProfile`,
   * the same rule as Today's row), on every shop, never by plan. `count` = the shop's live photos in the library;
   * absent = not measured = not done. Absent object = the step is not drawn (the six steps, as before).
   */
  inspiration?: { count?: number } | null;
  /**
   * 🔢 GOOD · BETTER · BEST (owner 2026-10-28, DECISION_LOG "SUPPLIER DASHBOARD APPROVED — EVERYTHING IN PLACE"):
   * "What you offer" is done at three cards per service (`CARDS_PER_SERVICE`), not at the first card. The cards per
   * service (`offerProgress`). Absent = not measured → the step falls back to "a card is up" — the rule it had.
   */
  offer?: OfferProgress | null;
};

export type FirstStepsRail = {
  steps: FirstStep[];
  /** Steps whose condition is met (go-live counts once verified). */
  doneCount: number;
  total: number;
  /** The steps a supplier can DO — every step but the approval (six; seven with the inspiration step). Today's "N of 6". */
  actionable: number;
  /** The single recommended step, or null when everything is done. */
  current: FirstStep | null;
  /** True once the shop is verified — the rail has served its purpose. */
  complete: boolean;
  /** Somebody else than the owner reads this: the owner sends the papers. */
  papersAreTheOwners?: boolean;
  /** The cards per service the "What you offer" step was measured on (Today's setup fold draws them); null = not read. */
  offer: OfferProgress | null;
  /** How many service cards the shop has authored (any state) — Today's "Make your first service card" row (1 Dec 2026). */
  serviceCount: number;
  /** The card to finish while none is on the page and none is complete: Today's card row is not done until then. */
  unfinishedCard?: UnfinishedCard | null;
  /** The required papers that are in, of how many: Today's papers row. */
  papers?: { in: number; of: number };
};

/** Documents are out of the vendor's hands while Setnayan reviews them. */
function isUnderReview(status: VerificationAppStatus): boolean {
  return status === 'pending_review' || status === 'in_review';
}

export function buildFirstStepsRail(input: FirstStepsInput): FirstStepsRail {
  const {
    verified,
    profileDone,
    profileTotal,
    serviceCount,
    docsStatus,
    docsIn,
    docsTotal,
    customerCount,
    notAvailableCount = 0,
    outsideCount = 0,
    rejectionReason,
  } = input;

  const detailsComplete = profileTotal > 0 && profileDone >= profileTotal;
  const logoIn = input.hasLogo ?? detailsComplete;
  const underReview = isUnderReview(docsStatus);
  // `approved` is the application's own terminal state; `verified` is the shop's.
  // An admin can verify a shop directly without an application ever being filed
  // (the one-click path in /admin/verify), so either one closes this step —
  // otherwise a hand-verified shop would be nagged forever for paperwork it was
  // never asked for.
  const docsDone = docsStatus === 'approved' || verified;

  // ── The five steps, before `now` is assigned ────────────────────────────────
  const draft: Array<Omit<FirstStep, 'state'> & { done: boolean; waiting: boolean }> = [
    {
      key: 'shop_details',
      n: 1,
      title: 'Your details',
      body: 'Name · what you do · where · how clients reach you.',
      href: '/vendor-dashboard/shop',
      cta: 'Fill them in',
      meter: profileTotal > 0 ? `${formatCount(profileDone)} of ${formatCount(profileTotal)} in` : null,
      blockedBy: null,
      done: detailsComplete,
      waiting: false,
    },
    {
      // 🖼 ITS OWN STEP (owner "Yes to all", 2026-10-22 — journey_fixes Supplier 2 · A). Optional on open-shop
      // step 1 (FREE very easy), so it used to hide inside "N fields left" on Your details. Since 2026-11-14
      // approval no longer needs it (the profile gate is gone), so the step no longer says "needed to go live".
      key: 'logo',
      n: 2,
      title: 'Add your logo',
      body: 'Clients see it on every card.',
      href: '/vendor-dashboard/profile#name',
      cta: 'Add your logo',
      meter: null,
      blockedBy: null,
      done: logoIn,
      waiting: false,
    },
    {
      key: 'service_card',
      n: 3,
      title: 'Add what you offer',
      body: 'Your first service — a photo, what it covers and a starting price. Clients see it on your page once you switch it on.',
      // 🔴 THE WORST INSTANCE OF THE DEAD CREATE LINK, because of WHO sees it:
      // this step renders only while `serviceCount === 0`, and a vendor with
      // zero cards is exactly who the services screen lands on the Coverage tab
      // — with the card picker in a hidden panel behind a shut drawer. Step two
      // of a new supplier's own checklist opened a page that did nothing.
      href: SERVICE_MAKER_HREF,
      cta: 'Add a service',
      meter:
        input.offer && input.offer.toGo > 0 && serviceCount > 0
          ? toGoWord(input.offer.toGo)
          : serviceCount > 0
            ? `${formatCount(serviceCount)} service${serviceCount === 1 ? '' : 's'} up`
            : null,
      blockedBy: null,
      // ≥ 3 cards per service once the cards were read (Good · Better · Best); the first card, when they were not.
      done: serviceCount > 0 && !input.unfinishedCard && (input.offer ? input.offer.toGo === 0 : true),
      waiting: false,
    },
    ...(input.inspiration
      ? [
          {
            key: 'inspiration' as const,
            n: 0,
            title: INSPIRATION_LIBRARY_ROW.label,
            body: `${INSPIRATION_LIBRARY_ROW.line}.`,
            href: INSPIRATION_LIBRARY_HREF,
            cta: 'Add photos',
            meter:
              (input.inspiration.count ?? 0) > 0
                ? `${formatCount(input.inspiration.count ?? 0)} in the library`
                : null,
            blockedBy: null,
            done: (input.inspiration.count ?? 0) > 0,
            waiting: false,
          },
        ]
      : []),
    {
      key: 'documents',
      n: 4,
      title: 'Send your documents',
      body:
        docsStatus === 'rejected'
          ? `Setnayan sent your papers back${rejectionReason ? `: ${rejectionReason}` : '.'} Fix what's noted and send them again.`
          : underReview
            ? (input.queueWords ?? `Sent. Setnayan checks these in ${VERIFY_WINDOW_WORDS} and confirms.`)
            : 'DTI/SEC · BIR · permit · Setnayan checks them, then you get the Verified check.',
      href: '/vendor-dashboard/profile#docs',
      cta: docsStatus === 'rejected' ? 'Send them again' : 'Send documents',
      meter: docsTotal > 0 ? `${formatCount(docsIn)} of ${formatCount(docsTotal)} required` : null,
      // 2026-11-14: the business profile no longer gates Submit — the papers are the only step.
      blockedBy: null,
      done: docsDone,
      waiting: underReview,
    },
    {
      key: 'not_available',
      n: 5,
      title: 'Mark the days you are not available',
      body: 'Sundays, holidays, rest days — set once.',
      href: '/vendor-dashboard/customers?seg=dates&open=block',
      cta: 'Mark days',
      meter: notAvailableCount > 0 ? `${formatCount(notAvailableCount)} marked` : null,
      blockedBy: null,
      done: notAvailableCount > 0,
      waiting: false,
    },
    {
      key: 'outside_bookings',
      n: 6,
      title: 'Add the bookings you already have',
      body: 'From your logbook or phone — so nothing double-books.',
      href: '/vendor-dashboard/customers?add=outside',
      cta: 'Add a booking',
      meter: outsideCount > 0 ? `${formatCount(outsideCount)} added` : null,
      blockedBy: null,
      done: outsideCount > 0,
      waiting: false,
    },
    {
      key: 'own_customers',
      n: 7,
      title: 'Show your QR to the next client',
      body: 'They scan, and they are on your list with their date. Free, and it works before you are approved.',
      // 📣 Shop › Promote (owner 2026-11-05): the Shortlist code moved there from Customers › QR codes.
      href: '/vendor-dashboard/shop/promote',
      cta: 'Open QR',
      meter:
        customerCount > 0
          ? `${formatCount(customerCount)} customer${customerCount === 1 ? '' : 's'} in`
          : null,
      blockedBy: null,
      done: customerCount > 0,
      waiting: false,
    },
    {
      key: 'go_live',
      n: 8,
      title: 'Setnayan verifies you — Discover lists you',
      // Not "you go live": an unverified shop is not hidden (DECISION_LOG 2026-11-15 "AN UNVERIFIED SHOP HAS THE SAME
      // WEBSITE…") — its page opens by its link and QR and couples message it. Verified adds the check and Discover + Find.
      body: 'The day Setnayan verifies your shop, it gets the Verified check and shows in Discover and Suppliers › Find. Before that, clients reach your page by its link or QR and can message you.',
      // Nothing to press — this one happens TO the vendor, not BY them.
      href: null,
      cta: null,
      meter: null,
      blockedBy: null,
      done: verified,
      waiting: !verified && underReview,
    },
  ];

  // ── Assign `now`: the first step that is neither done nor waiting ───────────
  // Walking in order is what makes this "one thing at a time". Skipping
  // `waiting` is what stops the rail from telling a vendor to do something they
  // physically cannot do while their papers sit with Setnayan.
  //
  // `go_live` is excluded from ever being `now` — a vendor cannot approve
  // themselves, so presenting it as an action would be a button-shaped lie.
  // Numbered by position — the optional inspiration step moves the ones after it down by one.
  draft.forEach((s, i) => {
    s.n = i + 1;
  });
  let assigned = false;
  const steps: FirstStep[] = draft.map((s) => {
    if (s.done) return toStep(s, 'done');
    if (s.waiting) return toStep(s, 'waiting');
    if (!assigned && s.key !== 'go_live') {
      assigned = true;
      return toStep(s, 'now');
    }
    return toStep(s, 'later');
  });

  const doneCount = steps.filter((s) => s.state === 'done').length;

  return {
    steps,
    doneCount,
    total: steps.length,
    actionable: steps.filter((s) => s.key !== 'go_live').length,
    current: steps.find((s) => s.state === 'now') ?? null,
    complete: verified,
    offer: input.offer ?? null,
    serviceCount,
    unfinishedCard: input.unfinishedCard ?? null,
    papers: { in: docsIn, of: docsTotal },
    papersAreTheOwners: input.papersAreTheOwners === true,
  };
}

function toStep(
  s: Omit<FirstStep, 'state'> & { done: boolean; waiting: boolean },
  state: FirstStepState,
): FirstStep {
  const { done: _done, waiting: _waiting, ...rest } = s;
  return { ...rest, state };
}

/**
 * "THEN" — the short road under Today's Next card (owner 2026-10-21, prototype
 * `first_run_you_and_next_steps_2026-10-21.html` S4/S5: "the supplier sees the whole short road, not one card at
 * a time"). The next two steps still to do after the current one, then the approval — "3 · Send your documents ·
 * 4 · Mark the days you are not available · 7 · Setnayan verifies you — Discover lists you". The ORDER is the rail's
 * own (details → what you offer → documents); nothing here reorders it. Empty when there is no current step.
 */
export type FirstStepThen = { n: number; key: FirstStepKey; title: string; href: string | null };

export function firstStepsThen(rail: FirstStepsRail | null): FirstStepThen[] {
  const current = rail?.current;
  if (!rail || !current) return [];
  const after = rail.steps.filter((s) => s.n > current.n && s.state !== 'done');
  const todo = after.filter((s) => s.key !== 'go_live').slice(0, 2);
  const live = after.find((s) => s.key === 'go_live');
  return [...todo, ...(live ? [live] : [])].map((s) => ({ n: s.n, key: s.key, title: s.title, href: s.href }));
}
