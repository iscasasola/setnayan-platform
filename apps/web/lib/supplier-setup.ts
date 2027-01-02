/**
 * lib/supplier-setup.ts — A NEW SHOP'S SIX STEPS, DONE IN PLACE ON TODAY (pure — no I/O, no clock).
 *
 * Owner 2026-10-28 (corpus DECISION_LOG "SUPPLIER DASHBOARD APPROVED — EVERYTHING IN PLACE, A ⚙ PER PAGE", TODAY;
 * "THE SUPPLIER PACKAGE IS SIGNED OFF"; prototype `prototypes/supplier_in_place_2026-10-28/interactive.html` v8,
 * `steps` + `stepBody`): "new-shop setup = 6 folds done in place (Save → ✓, the bar grows, the next opens; big tools
 * such as the service maker as a SHEET over Today); step 4 counts Good · Better · Best (≥ 3 cards per Service,
 * 'N to go'); step 5 documents in place …; step 6 opens the shop's Anyone-QR fold."
 *
 *   1 Name your shop · 2 Your details · 3 Add your logo · 4 What you offer · 5 Send your documents · 6 Download your QR
 *
 * 🧾📥 STEPS 5 AND 6, 7 NOV 2026 (owner, build-sessions/PLAN-SUPPLIER-GO-LIVE-BUILD-2026-11-07.md Track C; prototype
 * `open-shop-redesign.html` v21): step 5 is one row per required paper (`lib/setup-papers.ts`); step 6 is "Download
 * your QR" — the shop's own page, `/v/<slug>` (`myPageUrl`), never the couple Event Hub root — and the house spotlight
 * runs once after it (`SETUP_TOUR_KEY`). Step 6's ✓ is THAT TOUR'S RECORD in `users.tour_seen_keys` (written by the
 * shipped `completeTour` when it ends or is skipped): a download is a press, and the record is the saved fact.
 *
 * NOTHING HERE RE-DECIDES A RULE THAT LIVES ELSEWHERE. Each fold's ✓ is read off what the shipped rail
 * (`buildFirstStepsRail`) or the shipped checklist (`businessProfileChecklist`) already measured — a fold is never
 * ticked by a press, only by the saved fact, so it cannot congratulate a step that did not happen. The rail's own
 * order (details → logo → what you offer → documents …) is the folds' order.
 *
 * 🔢 GOOD · BETTER · BEST IS A POSITION, NOT A COLUMN. There is no tier on `vendor_services`: a service's cards are
 * ordered by their own starting price (lowest first, unpriced last) and the first three are called Good, Better and
 * Best. No price is written or suggested here — only the supplier's own numbers are shown.
 */
import type { BadgeTone } from '@/app/_components/badge';
import type { BusinessProfileItem } from '@/lib/vendor-profile';
import type { FirstStepsRail } from '@/lib/vendor-first-steps';
import type { TourKey } from '@/lib/tours';
import { DETAILS_CHECKLIST_KEYS } from '@/lib/supplier-details';
import { formatCount } from '@/lib/format-number';
import { routes } from '@/lib/routes';
import { REQUIRED_DOC_COUNT } from '@/lib/vendor-verification';
import { SERVICE_MAKER_HREF } from '@/lib/service-picker-anchor';
import type { TodayRowIcon } from '@/lib/supplier-today';
import type { PayoutReadiness } from '@/lib/deposit-pay-step';
import { pageIsHeld, type BasicSetupHold } from '@/lib/basic-setup-gate';
import { toFinishWords, type PublishRequirement } from '@/lib/service-publish-gate';

/** At least this many service cards per service (owner 2026-10-28). */
export const CARDS_PER_SERVICE = 3;
/** The three slots' names, in order (lowest starting price first). */
export const SERVICE_TIERS = ['Good', 'Better', 'Best'] as const;

/** One authored service card, as the setup fold needs it. */
export type SetupCard = {
  id: string;
  /** The service (`vendor_services.category`). */
  service: string;
  title: string | null;
  pricePhp: number | null;
};

/**
 * The card to finish: none of the shop's cards is on its page, and not one of them is complete. A complete card the
 * shop keeps off its page still counts as made. `unmet` null = what it lacks could not be read: it opens, unnamed.
 */
export type UnfinishedCard = { id: string; unmet: readonly PublishRequirement[] | null };

/** The one closest to done (the fewest things left); null when a card is live or complete, or there is none. */
export function cardToFinish(cards: readonly { id: string; live: boolean; unmet: readonly PublishRequirement[] | null }[]): UnfinishedCard | null {
  if (cards.some((c) => c.live || c.unmet?.length === 0)) return null;
  const first = [...cards].sort((a, b) => (a.unmet?.length ?? 9) - (b.unmet?.length ?? 9))[0];
  return first ? { id: first.id, unmet: first.unmet } : null;
}

export type OfferService = {
  service: string;
  /** The service's cards, lowest starting price first (unpriced last) — slot i is `SERVICE_TIERS[i]`. */
  cards: SetupCard[];
  /** Cards still to add for this service to reach `target`. */
  toGo: number;
  /** 🔢 The cards this service counts to — `CARDS_PER_SERVICE`, or fewer when the plan allows fewer (`cardsToCount`). */
  target: number;
};

export type OfferProgress = {
  services: OfferService[];
  /** Cards still to add across every service. */
  toGo: number;
};

/**
 * Every service the shop offers (its profile's services first, then any service it already made a card for), each
 * with its cards and what is left. A shop with no service at all has one whole service to go.
 *
 * 🔢 EACH REAL SERVICE ONCE (owner 2026-10-29, "fix her shop and service card"). `vendor_profiles.services` holds the
 * coarse profile category AND the taxonomy leaves (`/open-shop` writes `[coarse, leaf]`; `syncProfileFromCoverages`
 * keeps "coarse preserved + covered canonical leaves"), and the maker files a card under its LEAF — so counting the
 * coarse key as a second service asked a one-service shop for six cards, three of them for a "service" no card can
 * ever be filed under. A coarse key (`coarse`) is therefore NOT a service of its own when
 * the shop offers any leaf — unless a card is actually filed under it (a legacy card), when it is real and counted.
 * A shop whose services are ALL coarse (nothing finer chosen yet) keeps them, as before.
 */
export function offerProgress(
  offered: readonly string[],
  cards: readonly SetupCard[],
  /**
   * The coarse profile categories — `new Set(VENDOR_CATEGORIES)` (`lib/vendors.ts`), the same set
   * `syncProfileFromCoverages` preserves beside the leaves. Handed in (REQUIRED) so this file stays light for the
   * client folds that import it, and so no caller can forget it.
   */
  coarse: ReadonlySet<string>,
  /**
   * 🔢 The cards each service counts to (`cardsToCount`) — never more than the plan lets the shop make, or the step
   * could never finish (owner 2026-11-04 "SUPPLIER PLAN ALLOWANCES": Free · Verified make ONE card per category).
   */
  target: number = CARDS_PER_SERVICE,
): OfferProgress {
  const hasLeaf = offered.some((s) => s && !coarse.has(s));
  const carded = new Set(cards.map((c) => c.service));
  const real = offered.filter((s) => !hasLeaf || !coarse.has(s) || carded.has(s));
  const order: string[] = [];
  for (const s of [...real, ...cards.map((c) => c.service)]) if (s && !order.includes(s)) order.push(s);
  const services = order.map((service) => {
    const mine = cards
      .filter((c) => c.service === service)
      .sort((a, b) => (a.pricePhp ?? Number.POSITIVE_INFINITY) - (b.pricePhp ?? Number.POSITIVE_INFINITY));
    return { service, cards: mine, toGo: Math.max(0, target - mine.length), target };
  });
  const toGo = services.length === 0 ? target : services.reduce((n, s) => n + s.toGo, 0);
  return { services, toGo };
}

/**
 * 🔢 THE CARDS A SERVICE COUNTS TO (owner 12 Nov 2026, the supplier first-login release): Good · Better · Best asks for
 * three, but a Free shop may make only ONE card (`serviceCardsTotal`, in total since 2026-11-18) — so the step said "2 to go" to
 * a supplier whose next card the maker refuses with "Upgrade to add more here", and it could never be ticked. It counts
 * to the smaller of the two; a founder (no card limit, `is_founder`) counts to three.
 */
export function cardsToCount(serviceCardsTotal: number, isFounder: boolean): number {
  if (isFounder || !Number.isFinite(serviceCardsTotal)) return CARDS_PER_SERVICE;
  return Math.max(1, Math.min(CARDS_PER_SERVICE, Math.floor(serviceCardsTotal)));
}

/** "1 to go" · "3 of 3" — the words on a service's row and on the fold. */
export function toGoWord(toGo: number): string {
  return `${formatCount(toGo)} to go`;
}

/** The tour that runs once after step 6 — and whose record is step 6's ✓ (`lib/tours.ts`). */
export const SETUP_TOUR_KEY = 'vendor_setup_tour_v1' as const satisfies TourKey;

export type SetupFoldKey = 'name' | 'details' | 'logo' | 'offer' | 'docs' | 'qr';

export type SetupFold = {
  key: SetupFoldKey;
  /** 1-based, the chip's number until it is ✓. */
  n: number;
  title: string;
  /** The one quiet line under the title. */
  line: string;
  done: boolean;
  /** A state at the right of the head ("1 to go" · "Checking" · "Needs a fix"), or null. */
  badge: { word: string; tone: BadgeTone } | null;
};

export type SetupDocs = {
  /** The latest application's status (`vendor_verification_applications.status`), null when none. */
  status: string | null;
  /** The required papers IN — counted by the papers' own rule (`isSlotComplete`, the same rule each paper row draws:
   *  `paperState(...).isIn`, `lib/paper-intake-shared.ts`). */
  docsIn: number;
  docsTotal: number;
};

export type SetupInput = {
  checklist: readonly BusinessProfileItem[];
  rail: FirstStepsRail;
  /** Null when the cards could not be read — the fold then says so and is not ticked. */
  offer: OfferProgress | null;
  docs: SetupDocs;
  shopName: string | null;
  /** The shop's web address, for "Name your shop"'s line ("Banawe Florals · setnayan.com/banaweflorals"). */
  slug?: string | null;
  /** The main service's display name, for "What you offer"'s line ("Photography · no card yet"). */
  serviceLabel?: string | null;
  /**
   * Step 6: whether the QR's tour is on record (`users.tour_seen_keys` holds `SETUP_TOUR_KEY`). NULL when that read
   * was refused — the step then says it could not load, and is never ticked.
   */
  qrSaved: boolean | null;
};

export type SetupView = {
  folds: SetupFold[];
  done: number;
  of: number;
  /** The papers are with Setnayan (sent for review, or approved) — "All done" may then say Setnayan checks you next. */
  papersSent?: boolean;
  /** The fold that opens on arrival — the first one not done (none when all six are). */
  firstOpen: SetupFoldKey | null;
};

/**
 * 📅 "In business since" moved from step 1 to step 2 on 2026-11-06 (owner, "SUPPLIER SIGN-UP REDESIGN — FOUR CALLS
 * ANSWERED": the year LEAVES the sign-up door; Your details asks it). Left under "Name your shop", a shop that had
 * just named itself could never see that step ✓ — the one box the door no longer asks would hold it open forever.
 */
const SINCE_KEY = 'in_business_since_year';
const NAME_KEYS = DETAILS_CHECKLIST_KEYS.name.filter((k) => k !== 'logo' && k !== SINCE_KEY);
const DETAIL_KEYS = [SINCE_KEY, ...DETAILS_CHECKLIST_KEYS.what, ...DETAILS_CHECKLIST_KEYS.where, ...DETAILS_CHECKLIST_KEYS.contact];

/** The checklist rows a fold edits — the Your-details groups, cut the prototype's way (the name apart). */
export function setupChecklistKeys(key: 'name' | 'details' | 'logo'): readonly string[] {
  return key === 'name' ? NAME_KEYS : key === 'details' ? DETAIL_KEYS : ['logo'];
}

function allIn(checklist: readonly BusinessProfileItem[], keys: readonly string[]): boolean {
  const m = meterOf(checklist, keys);
  return m.total > 0 && m.done >= m.total;
}

/** How many of a step's own rows are in — the SAME count its ✓ is decided from, so the two can never disagree. */
function meterOf(checklist: readonly BusinessProfileItem[], keys: readonly string[]): { done: number; total: number } {
  const mine = checklist.filter((i) => keys.includes(i.key));
  return { done: mine.filter((i) => i.ok).length, total: mine.length };
}

export function assembleSetup(input: SetupInput): SetupView {
  const step = (k: string) => input.rail.steps.find((s) => s.key === k);
  const status = input.docs.status;
  const checking = status === 'pending_review' || status === 'in_review';
  // 📄 THE SAME RULE THE PAPER ROWS USE (walk W1-B10, 16 Nov 2026): a paper is done once it is IN — the rows tick it
  // ("Recognised" / "A person at Setnayan…"), so the step ticks when all of them are in, not only once they are sent.
  // A send-back is not done (its named paper needs a new copy). The badge still names the Send while it is left.
  const papersAllIn = input.docs.docsTotal > 0 && input.docs.docsIn >= input.docs.docsTotal;
  const docsApproved = step('documents')?.state === 'done';
  const docsBadge: SetupFold['badge'] =
    step('documents')?.state === 'done'
      ? { word: 'Approved', tone: 'ok' }
      : checking
        ? { word: 'Checking', tone: 'wait' }
        : status === 'rejected'
          ? { word: 'Needs a fix', tone: 'no' }
          : input.docs.docsIn === 0
            ? { word: 'none sent yet', tone: 'quiet' }
            : papersAllIn
              ? // Every paper row reads in — the one thing left is the Send.
                { word: 'Send them', tone: 'wait' }
              : { word: `${formatCount(input.docs.docsIn)} of ${formatCount(input.docs.docsTotal)} in`, tone: 'quiet' };
  const offer = input.offer;
  // ✓ ONLY WHEN ITS OWN METER IS FULL (owner 2026-11-06, the redesign's Today): "Your details" shows "7 of 8 in" —
  // the count of ITS rows — and is ticked from that same count, never from a different one.
  const details = meterOf(input.checklist, DETAIL_KEYS);
  const detailsDone = details.total > 0 && details.done >= details.total;
  const cardCount = offer ? offer.services.reduce((n, s) => n + s.cards.length, 0) : 0;
  const cardWord = cardCount === 0 ? 'no card yet' : `${formatCount(cardCount)} card${cardCount === 1 ? '' : 's'}`;
  const folds: SetupFold[] = [
    {
      key: 'name',
      n: 1,
      title: 'Name your shop',
      // The prototype's line: the name and the page address it became.
      line:
        [input.shopName?.trim() || null, input.slug ? `setnayan.com/${input.slug}` : null].filter(Boolean).join(' · ') ||
        'What clients call you',
      done: allIn(input.checklist, NAME_KEYS),
      badge: null,
    },
    {
      key: 'details',
      n: 2,
      title: 'Your details',
      line: 'Address, contact, the year you started',
      done: detailsDone,
      badge: detailsDone || details.total === 0
        ? null
        : { word: `${formatCount(details.done)} of ${formatCount(details.total)} in`, tone: 'quiet' },
    },
    {
      key: 'logo',
      n: 3,
      title: 'Add your logo',
      line: 'Shows on your page and your QR',
      done: step('logo')?.state === 'done',
      // No "Needed to go live" since 2026-11-14 (owner, DECISION_LOG "VERIFICATION IS THREE PAPERS AND ONE SUBMIT";
      // profile gate: "Yes, remove it") — the logo no longer gates verification, so the badge would be untrue.
      badge: null,
    },
    {
      key: 'offer',
      n: 4,
      title: 'What you offer',
      // "Photography · no card yet" (the prototype) — the Good · Better · Best rule is the badge's "N to go".
      line: input.serviceLabel ? `${input.serviceLabel} · ${cardWord}` : 'At least 3 cards per service — Good · Better · Best',
      done: step('service_card')?.state === 'done',
      badge: offer === null ? { word: 'Couldn’t load', tone: 'no' } : offer.toGo > 0 ? { word: toGoWord(offer.toGo), tone: 'wait' } : null,
    },
    {
      key: 'docs',
      n: 5,
      title: 'Send your documents',
      line: 'Setnayan checks them, then you get the Verified check',
      // Sent counts as done for the supplier: the next move is Setnayan's (the rail's own "waiting is not doing").
      // 🛑 W1-B36 / B33 (live walk, 18 Nov 2026): papers that are IN but not SENT are not done. A tick beside a
      // "Send them" chip looked finished while it still asked for the Send, and the tick made the folds open step 6 on
      // the third upload, hiding the result. The step ticks once the papers are sent; the badge names the Send.
      done: docsApproved || checking,
      badge: docsBadge,
    },
    {
      key: 'qr',
      n: 6,
      title: 'Download your QR',
      line: 'Scan it → your page · put it on your photos, posts and cards',
      done: input.qrSaved === true,
      badge: input.qrSaved === null ? { word: 'Couldn’t load', tone: 'no' } : null,
    },
  ];
  const done = folds.filter((f) => f.done).length;
  return { folds, done, of: folds.length, firstOpen: folds.find((f) => !f.done)?.key ?? null, papersSent: docsApproved || checking };
}

/** "3 of 6 done" — or, once all six are, what happens next. */
export function setupHeadline(v: Pick<SetupView, 'done' | 'of'> & Pick<Partial<SetupView>, 'papersSent'>): string {
  if (v.done < v.of) return `${formatCount(v.done)} of ${formatCount(v.of)} done`;
  return v.papersSent === false ? 'All done — send your papers for review' : 'All done — Setnayan checks you next';
}

/**
 * 🔢 ONE CHECKLIST, ONE COUNT (walk W1-B10, 16 Nov 2026): Today's "Get your shop live" and Your details' "N of 6"
 * counted two different sixes for one shop. Both now draw THIS view (`assembleSetup`) — Your details says it as one
 * line, "2 of 6 done · left: Add your logo · What you offer …", the same steps Today folds.
 * 🔒 lib/one-checklist-one-count.test.ts
 */
export function setupLine(v: SetupView): string {
  const head = setupHeadline(v);
  const left = v.folds.filter((f) => !f.done).map((f) => f.title);
  return left.length > 0 ? `${head} · left: ${left.join(' · ')}` : head;
}

/**
 * The six steps for one shop, from the reads both surfaces hold — Today (`supplier-setup-screen.tsx`) and Your
 * details (`profile/page.tsx`) call THIS, so they can never assemble the six differently.
 */
export function shopSetupView(input: {
  d: { checklist: readonly BusinessProfileItem[]; verify: { status: string | null }; docsIn: number; docsTotal: number; businessName: string; slug?: string | null };
  rail: FirstStepsRail;
  /** Step 6's record (`users.tour_seen_keys` holds `SETUP_TOUR_KEY`); null = the read was refused. */
  qrSaved: boolean | null;
  /** The display name of a service key (`displayServiceLabel`, `lib/vendors.ts`) — handed in to keep this file light. */
  serviceLabel: (key: string) => string;
}): SetupView {
  const { d, rail } = input;
  return assembleSetup({
    checklist: d.checklist,
    rail,
    offer: rail.offer,
    docs: { status: d.verify.status, docsIn: d.docsIn, docsTotal: d.docsTotal },
    shopName: d.businessName,
    slug: d.slug ?? null,
    // "Photography · no card yet" — the shop's first service, by the name couples read.
    serviceLabel: rail.offer?.services[0] ? input.serviceLabel(rail.offer.services[0].service) : null,
    qrSaved: input.qrSaved,
  });
}

/**
 * The fold to open after a save: when the open fold has just turned ✓, the next one not done after it (then any
 * before it); otherwise the open fold stays open. Pure, so the "the next opens" promise is testable.
 */
export function nextOpenAfter(
  folds: readonly Pick<SetupFold, 'key' | 'done'>[],
  open: SetupFoldKey | null,
  wasDone: ReadonlySet<SetupFoldKey>,
): SetupFoldKey | null {
  if (!open) return open;
  const now = folds.find((f) => f.key === open);
  if (!now || !now.done || wasDone.has(open)) return open;
  const at = folds.findIndex((f) => f.key === open);
  return [...folds.slice(at + 1), ...folds.slice(0, at)].find((f) => !f.done)?.key ?? null;
}

/* ─── FIVE TABS: SETUP IS ROWS OF TODAY'S ONE LIST (owner 1 Dec 2026; brief § 4.1, drawing frame `today-new`) ─────────
 *
 * The welcome's three steps and the six folds above are no longer drawn on Today. A shop not yet verified gets one ROW
 * per setup job, each opening that job's ONE home — the row never does the job itself. A row whose work is done is born
 * grey and stays. Every ✓ is the saved fact the rail or the checklist already measured (never a press).
 */
export type TodaySetupRow = { key: string; label: string; line: string; href: string; icon: TodayRowIcon; done: boolean; optional: boolean };

/** Where each setup row lands (one home each — brief § 11.1). */
export const SETUP_ROW_HREF = {
  logo: '/vendor-dashboard/shop?view=logo',
  card: SERVICE_MAKER_HREF,
  papers: '/vendor-dashboard/profile#docs',
  pay: '/vendor-dashboard/profile#pay',
  clients: '/vendor-dashboard/customers?add=outside',
  alerts: '/vendor-dashboard/notifications',
} as const;

/** The Your-details fold a checklist key is edited in (`/vendor-dashboard/profile#name|what|where|contact`). */
function detailsFoldOf(key: string): string {
  for (const [fold, keys] of Object.entries(DETAILS_CHECKLIST_KEYS)) if (keys.includes(key)) return fold;
  return 'name';
}

export function todaySetupRows(i: {
  rail: FirstStepsRail;
  checklist: readonly BusinessProfileItem[];
  /** An active push token for this person on any device (`vendor_push_tokens`); null = not read (the row stays open). */
  alertsOn: boolean | null;
  /** Can a couple see a way to pay this shop (`readSupplierPayoutReadiness`)? Not read keeps the row open. */
  pay: PayoutReadiness;
  /** What the shop's basic setup still holds (`shopSetupHold`): a row never opens a page that waits for it. */
  hold?: BasicSetupHold | null;
}): TodaySetupRow[] {
  const step = (k: string) => i.rail.steps.find((s) => s.key === k) ?? null;
  const missing = i.checklist.filter((c) => !c.ok && c.key !== 'logo');
  const logo = i.checklist.find((c) => c.key === 'logo');
  const docs = step('documents');
  const unfinished = i.rail.unfinishedCard ?? null;
  const cardHref = unfinished ? routes.vendorDashboard.serviceCard(unfinished.id) : SETUP_ROW_HREF.card;
  const cardDone = i.rail.serviceCount > 0 && !unfinished;
  const cardWaits = !cardDone && pageIsHeld(cardHref, i.hold ?? null);
  const detailsHref = `${routes.vendorDashboard.profile()}#${detailsFoldOf(missing[0]?.key ?? 'business_name')}`;
  const docsSent = docs?.state === 'waiting';
  // The rail's own word for papers sent back (`buildFirstStepsRail`: rejected → "Send them again").
  const docsBack = docs?.state !== 'done' && !docsSent && docs?.cta === 'Send them again';
  const clientsIn = step('outside_bookings')?.state === 'done' || step('own_customers')?.state === 'done';
  const rows: TodaySetupRow[] = [
    {
      key: 'setup-details',
      label: 'Finish your details',
      line: missing.length === 0 ? 'Done' : `Left: ${(missing[0]?.label ?? '').toLowerCase()}${missing.length > 1 ? ` and ${formatCount(missing.length - 1)} more` : ''}`,
      href: detailsHref,
      icon: 'shop',
      done: missing.length === 0,
      optional: false,
    },
    { key: 'setup-logo', label: 'Add your logo', line: logo?.ok ? 'Done' : 'Clients see it on your page', href: SETUP_ROW_HREF.logo, icon: 'image', done: Boolean(logo?.ok), optional: false },
    {
      key: 'setup-card',
      label: unfinished ? 'Finish your first service card' : 'Make your first service card',
      line: cardWaits ? 'Opens after your basic details' : unfinished ? toFinishWords(unfinished.unmet ?? []) || 'Open it to see what is left' : i.rail.serviceCount > 0 ? 'Done' : 'Pick a service, a price and one photo',
      href: cardWaits ? detailsHref : cardHref,
      icon: 'tag',
      done: cardDone,
      optional: false,
    },
    {
      key: 'setup-papers',
      // Owner 2 Dec 2026, "it is now 4 documents": the count is read from the required list, never typed.
      label: `Send your ${formatCount(REQUIRED_DOC_COUNT)} documents`,
      line: docs?.state === 'done' ? 'Done' : docsSent ? 'Sent · we’re checking them' : docsBack ? 'Sent back · fix and send again' : i.rail.papers && i.rail.papers.in > 0 && i.rail.papers.in < i.rail.papers.of ? `${formatCount(i.rail.papers.in)} of ${formatCount(i.rail.papers.of)} in · then our check` : 'Then wait for our check',
      href: SETUP_ROW_HREF.papers,
      icon: 'file',
      done: docs?.state === 'done' || docsSent,
      optional: false,
    },
    {
      key: 'setup-pay',
      label: 'Add how clients pay you',
      line: i.pay === 'ready' ? 'Done' : i.pay === 'in_review' ? 'Sent · we’re checking it' : 'Clients need it to pay you',
      href: SETUP_ROW_HREF.pay,
      icon: 'peso',
      done: i.pay === 'ready' || i.pay === 'in_review',
      optional: false,
    },
    { key: 'setup-clients', label: 'Add clients you already have', line: clientsIn ? 'Done' : 'Optional', href: SETUP_ROW_HREF.clients, icon: 'people', done: clientsIn, optional: true },
    { key: 'setup-alerts', label: 'Get an alert for every new inquiry', line: i.alertsOn ? 'Done' : 'Optional', href: SETUP_ROW_HREF.alerts, icon: 'bell', done: i.alertsOn === true, optional: true },
  ];
  // The papers are the owner's to send: nobody else has them among their things to do.
  return i.rail.papersAreTheOwners ? rows.filter((r) => r.key !== 'setup-papers' || r.done) : rows;
}
