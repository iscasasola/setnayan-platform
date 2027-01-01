/**
 * 🚪 SUPPLIER ONBOARDING — ONE FLOW, THREE DOORS (owner 2026-11-19, DECISION_LOG "SUPPLIER CLAIM ONBOARDING (couple QR)
 * APPROVED", "SUPPLIER ONBOARDING — BOTH DOORS APPROVED (v3)", "COORDINATOR ONBOARDING (Door C) APPROVED"; drawing
 * `36jmQMWrANcgd2HxihAUw5` v4). About 11-14 screens become five, and the shop's first service card is made on the way:
 *
 *   (door)  Door A: Accept "<couple> invited you" · Door B: Open your shop · Door C: the same, Coordination pre-picked
 *   ①  Create account        — SECOND, never last
 *   ②  Check your shop       — ONE list, a sheet per fact
 *   ③  Your first service card — drafted; Approve (needs a price) · Edit (the shipped Card Maker) · Skip (no card)
 *   ④  You're all set        — the plan sits on this last screen
 *   then Today, with a welcome: Add the clients you already have · Add your logo · Get verified. No leads promised.
 *
 * This module is the flow's ONE vocabulary — the screen order, the words at the top of each, the fact rows of "Check
 * your shop", the first card's three ways and where each lands, and the Today welcome. Pure: every door reads it, and
 * `lib/supplier-onboarding.test.ts` pins each owner rule here, so a door cannot drift from the others.
 */

/* ───────────────────────── the screens ───────────────────────── */

/** The five screens, in the approved order. The account is SECOND (owner: "Create account (second, not last)"). */
import { typedPesos } from '@/lib/read-pesos';
import { TIER_LABEL, VENDOR_TIERS, type VendorTier } from './vendor-tier-caps';
import { IN_BUSINESS_SINCE_LABEL } from './in-business-since';

export const ONBOARDING_SCREENS = ['open', 'account', 'check', 'card', 'done'] as const;
export type OnboardingScreen = (typeof ONBOARDING_SCREENS)[number];

/** The wizard's step number of each screen (1-based, the order above). */
export const ONBOARDING_STEP: Readonly<Record<OnboardingScreen, 1 | 2 | 3 | 4 | 5>> = {
  open: 1,
  account: 2,
  check: 3,
  card: 4,
  done: 5,
};

/**
 * The words at the top of each shared screen — title, then one line. The drawing's own words (PB2 · PB3 · PB4 · PB5),
 * not paraphrases: "Your changes save as you go." is TRUE on this device — the wizard parks every answer in this
 * browser on each step and each sheet's Save (`saveDraft`), and Google / Apple bring them back.
 */
export const ONBOARDING_HEADS: Readonly<Record<Exclude<OnboardingScreen, 'open'>, readonly [string, string]>> = {
  account: ['Create your account', 'Your changes save as you go.'],
  check: ['Your shop', 'Tap a row to fill it.'],
  card: ['Your first service card', 'We drafted it. Add your price to approve.'],
  done: ['You’re all set', 'Your shop opens on Free.'],
};

/** The card screen's line once a price is typed (PB4·b). Before it, `ONBOARDING_HEADS.card` (PB4). */
export const FIRST_CARD_PRICED_LINE = 'Approve it, edit it, or skip.';

/** The names under the step dots (the drawing's `psteps`), per door. Door B starts at "Start"; Door A at "Accept". */
export const ONBOARDING_STEP_NAMES = {
  open: ['Start', 'Account', 'Your shop', 'Your card', 'Done'],
  claim: ['Accept', 'Account', 'Your shop', 'Your card', 'Done'],
  /** Door C: step 4 is their page (PC4). "Invite" is the screen right after Open my shop (`/open-shop/invite`). */
  coordinator: ['Start', 'Account', 'Shop', 'Page', 'Done'],
} as const;

/** PC4 — Door C's step 4 is their PAGE, drafted with the first card on it (owner: "we will also create their first page"). */
export const YOUR_PAGE_HEAD = 'Your page';
export const APPROVE_PAGE = 'Approve page';
/** PC4 — under the page's address. Never "goes live when you open": the card shows only once the shipped switch puts it
 *  on the page (publish gate + live-cards cap), which Today's welcome then says (review 20 Nov). */
export const PAGE_LINK_LINE = 'your card shows here once it’s live';
/** PC4 — the page's Trusted partners section before any shop joins. */
export const PAGE_PARTNERS_EMPTY = 'Shops you invite show here.'

/** Door B's first screen (PB1): the name, what you do and the main service, on one screen. */
export const OPEN_YOUR_SHOP_HEAD = ['Open your shop', 'Three answers. Free.'] as const;
/** Door C's first screen (PC1): the same screen, Coordination pre-picked (`?as=coordinator`). */
export const OPEN_YOUR_COORDINATION_HEAD = ['Open your coordination shop', 'Two answers. Free.'] as const;
/** PB1's line under the answers — what Free is, and who couples find. No lead is promised. */
export const OPEN_YOUR_SHOP_FREE_LINE = 'Free gives you the tools. Clients find verified shops.';

/* ───────────────────────── Door B in TWO steps (owner 2026-12-01) ───────────────────────── */

/**
 * 🚪 THE SELF-SERVE DOOR IS TWO STEPS (owner, 1 Dec 2026, verbatim: *"we want to make it simpler"* · *"input the shop
 * information they need. and link it to a user account"* · *"and the role of that account"* · *"yes, pin after opening.
 * build it"*; approved prototype `open_shop_two_steps_2026-12-01.html`). Door A (the claim) keeps its own screens.
 *   1 · Your shop    — name · what you do (search, or one plain A–Z list) · city · mobile · the year (a venue: its room)
 *   2 · Your account — Google / Apple / Email, or "Signed in as …"; your role in the shop; the Terms
 * Then the shop opens and the logo + cover photo are asked (`LOGO_AND_COVER_PATH`). The exact address and its pin, the
 * events (all ticked), extra services, specialties and the first card are done after opening, from Today.
 */
export const OPEN_SHOP_STEP_HEADS = {
  shop: ['Your shop', 'Step 1 of 2 · Free'],
  coordination: ['Your coordination shop', 'Step 1 of 2 · Free'],
  account: ['Your account', 'Step 2 of 2 · Free'],
} as const;
/** The names under the two step bars. */
export const OPEN_SHOP_STEP_NAMES = ['Your shop', 'Your account'] as const;

/**
 * 🧑‍💼 "Your role in the shop" (owner 2026-12-01: *"and the role of that account"*). Chips, Owner first and picked; Other
 * opens a short box. Posted as the shipped `contact_position` → `business_owner_position` (the title couples see next to
 * the owner's name). It never changes who owns the shop — the person who opens it does.
 */
export const SHOP_ROLES = ['Owner', 'Manager', 'Other'] as const;
export type ShopRole = (typeof SHOP_ROLES)[number];
export const SHOP_ROLE_HINT = 'You own the shop either way. This is the title clients see next to your name.';
/** What a saved title reads back as: Owner / Manager as chips, anything else as Other with its words. */
export function shopRoleOf(saved: string | null | undefined): { role: ShopRole; other: string } {
  const t = (saved ?? '').trim();
  if (!t) return { role: 'Owner', other: '' };
  const chip = SHOP_ROLES.find((r) => r !== 'Other' && r.toLowerCase() === t.toLowerCase());
  return chip ? { role: chip, other: '' } : { role: 'Other', other: t };
}
/** The title posted for a role: the chip's word, or Other's typed words (blank = none). */
export function shopRoleTitle(role: ShopRole, other: string): string {
  return role === 'Other' ? other.trim().slice(0, 64) : role;
}

/**
 * 🖼 RIGHT AFTER "Open my shop": the logo AND the cover photo (owner 2026-12-01: *"we want logo and cover photo"*), on
 * the shipped `/open-shop/logo` screen. Both optional; Skip / Continue go on to `next` (Today's welcome, the plan a
 * supplier came for, or Door C's invite screen) — a skipped one stays on Today's first steps.
 */
export const LOGO_AND_COVER_PATH = '/open-shop/logo';
/** That screen's title until something is in (then `LOGO_AND_COVER_DONE_TITLE`). */
export const LOGO_AND_COVER_TITLE = 'Add your logo and cover photo';
export const LOGO_AND_COVER_DONE_TITLE = 'Your logo and cover photo';
export function logoAndCoverPath(next: string): string {
  return `${LOGO_AND_COVER_PATH}?next=${encodeURIComponent(next)}`;
}

/** The main button on an invite door. Owner: the button says "Accept", never "Claim it". */
export const ACCEPT_LABEL = 'Accept';
/** P1's line over the button — what Accept does, and that it is free. */
export const ACCEPT_LINE = 'Accept to run this event on Setnayan. Free.';
/** Under the email box, before the work: a new account finishes on the link we send, and the answers wait in this browser. */
export const CLAIM_EMAIL_LINK_LINE = 'We’ll send a link to this address. Open it on this phone, in this browser, to finish.';
export const CLAIM_KEPT_HERE_LINE = 'What you fill in is kept in this browser.';
/** They came back in another browser: nothing they typed is here, and nobody may think it was saved. */
export function claimKeptElsewhereLine(inviterName: string | null): string {
  return `What you filled in before stayed in the other browser. This one starts from ${inviterName ? `what ${inviterName} wrote` : 'the invite'}: please fill in the rest again.`;
}
/**
 * 🎁 P1's "What you get" — SHOWN, not tucked behind an ⓘ (supplier growth walk, 13 Dec 2026: the owner's goal is that
 * the landing "says plainly what the supplier gets for free, and that the couple invited them"). The same four lines
 * the ⓘ held (19 Nov fix: no "free marketplace listing" — an unverified Free shop is found by its own link and QR).
 * Nothing here is a price or a fee: the booking-fee words are `bookingFeeJoinDisclosure`'s, not this list's.
 */
export const CLAIM_FREE_HEAD = 'Free for you';
export function claimFreePerks(inviterName: string | null): readonly string[] {
  return [
    'A free supplier page, found by your own link and QR',
    inviterName ? `Chat with ${inviterName} in-app` : 'Chat with clients in-app',
    'Calendar, payments and contracts in one place',
    'No upfront cost · no card needed',
  ];
}
/** The line under the shop card on a couple's link: who sent it. */
export function claimInvitedByLine(inviterName: string): string {
  return `${inviterName} invited you to join their event on Setnayan.`;
}

/** P1's quiet decline link (was the grey pill "I'm not this supplier"). */
export const NOT_MY_BUSINESS = 'Not my business';

/** P3's title (drawing v4): on the claim door the list is the couple's record to correct. Door B keeps `ONBOARDING_HEADS.check`. */
export const CLAIM_CHECK_HEAD = 'Check your shop';

/**
 * 🚪 P3 — DOOR A'S ROW NAMES (owner 19 Nov drawing). The couple's record names a booking, so its rows read Covers ·
 * Booked · Pays · They pay you where the self-serve list says Services · Booked · They pay you. `plan` (the payment
 * plan) is Door A's alone.
 */
export const CLAIM_CHECK_LABEL = {
  name: 'Shop name',
  contact: 'Contact',
  number: 'Number',
  categories: 'Covers',
  package: 'Booked',
  plan: 'Pays',
  pay: 'They pay you',
} as const;
export type ClaimCheckRow = keyof typeof CLAIM_CHECK_LABEL;
/** P3's line under the head — whatever the couple got wrong is theirs to change. */
export const claimCheckLine = (couple: string) => `Change anything ${couple} got wrong.`;
/** P3's two lines under the list — who sees a change, and who approves one. */
export const CLAIM_CHECK_NOTES = ['Contact changes: they just see them.', 'Price or service changes: they approve.'] as const;
/** P3's button — the list is right as it stands. */
export const LOOKS_RIGHT = 'Looks right';

/* ───────────────────────── ② Check your shop — one list, a sheet per fact ───────────────────────── */

/**
 * Every fact a "Your shop" list can draw. Each door draws its own subset in the drawing's order: Door B/C
 * (`SELF_SERVE_FACTS`, PB3) and Door A (P3 — the couple's record, with what was booked and how they pay).
 */
export const CHECK_FACTS = ['name', 'categories', 'events', 'where', 'contact', 'number', 'since', 'room', 'package', 'pay'] as const;
export type CheckFact = (typeof CHECK_FACTS)[number];

/** The row labels — the drawing's short words (PB3 / P3), not the old step titles. */
export const CHECK_FACT_LABEL: Readonly<Record<CheckFact, string>> = {
  name: 'Shop name',
  categories: 'Services',
  events: 'Events',
  where: 'Where',
  contact: 'Contact',
  number: 'Number',
  // 🗓 Owner 1 Dec 2026, "Ask it in signup" (DECISION_LOG 48fb86cf): the year the basic-setup hold counts.
  since: IN_BUSINESS_SINCE_LABEL,
  // 📏 A venue's room (controller 1 Dec 2026, the same lock-out closed for venues): the checklist's venue-only row.
  room: 'Room size',
  package: 'Booked',
  pay: 'They pay you',
};

/** What an empty row says (PB3), in place of a value — each names what to add. */
export const CHECK_FACT_EMPTY: Readonly<Partial<Record<CheckFact, string>>> = {
  events: 'Add the events you serve',
  where: 'Add your address',
  number: 'Add a number',
  since: 'Add the year you started',
  room: 'Add your room size',
  pay: 'GCash, bank or cash',
};
export const checkFactEmpty = (fact: CheckFact) => CHECK_FACT_EMPTY[fact] ?? 'Add';

/**
 * PB3's rows, in its order: Shop name · Services · Events · Where · Contact · Number · In business since · They pay you.
 * "They pay you" is marked Later — the self-serve door asks for no pay details (they are added in the shop), so it never
 * holds Continue. "In business since" (owner 1 Dec 2026, "Ask it in signup" — DECISION_LOG 48fb86cf) is REQUIRED: the
 * basic-setup hold (`lib/basic-setup-gate.ts`) counts it, and a door that never asked it locked every new shop out of
 * its own Shop page.
 */
export const SELF_SERVE_FACTS: readonly CheckFact[] = ['name', 'categories', 'events', 'where', 'contact', 'number', 'since', 'room', 'pay'];
/**
 * 📏 Rows drawn ONLY for a venue (controller 1 Dec 2026): "Room size & capacity" is on the checklist only when the
 * shop's services hold 'venue' (`businessProfileChecklist`), so the door asks it only then — required, because the
 * basic-setup hold counts it. Every other shop never sees the row.
 */
export const VENUE_ONLY_FACTS: readonly CheckFact[] = ['room'];
/** The self-serve rows THIS shop is asked: every row, less the venue-only ones when its main service is not a venue. */
export const selfServeFactsFor = (isVenue: boolean): readonly CheckFact[] =>
  isVenue ? SELF_SERVE_FACTS : SELF_SERVE_FACTS.filter((f) => !VENUE_ONLY_FACTS.includes(f));
/** The self-serve rows that never hold Continue. */
export const SELF_SERVE_LATER: readonly CheckFact[] = ['pay'];
/** PB3's line under the list. */
export const SELF_SERVE_CHECK_NOTE = 'Contact is from your account. Change it any time.';

/** One row of the list: its fact, what it says now, and whether it still needs an answer. */
export type CheckRow = { fact: CheckFact; label: string; value: string | null; missing: boolean };

/** The list, drawn from what the door holds. A fact with no value is MISSING — drawn "Add", and it holds Continue. */
export function checkRows(
  facts: readonly CheckFact[],
  values: Partial<Record<CheckFact, string | null>>,
  optional: readonly CheckFact[] = [],
): CheckRow[] {
  return facts.map((fact) => {
    const raw = values[fact];
    const value = typeof raw === 'string' && raw.trim() ? raw.trim() : null;
    return { fact, label: CHECK_FACT_LABEL[fact], value, missing: !value && !optional.includes(fact) };
  });
}

/** The first row still missing an answer — the one Continue opens — or null when the list is done. */
export function firstMissing(rows: readonly CheckRow[]): CheckFact | null {
  return rows.find((r) => r.missing)?.fact ?? null;
}

/**
 * Which sheet holds a refused box. A refusal from the server (or the client gate) re-opens "Check your shop" ON the
 * sheet that owns the box, so the sentence is never about a screen they cannot see. The account boxes are on screen ①;
 * the name and the main service on the first screen.
 */
export const FIELD_FACT: Readonly<Record<string, CheckFact>> = {
  shop_name: 'name',
  contact_name: 'contact',
  extras: 'events',
  events: 'events',
  location: 'where',
  contact_phone: 'number',
  in_business_since_year: 'since',
  venue_size: 'room',
};

/* ───────────────────────── ③ the first service card ───────────────────────── */

/** The first card's three ways. Approve needs a price · Edit opens the SHIPPED Card Maker · Skip makes no card. */
export const FIRST_CARD_CHOICES = ['approve', 'edit', 'skip'] as const;
export type FirstCardChoice = (typeof FIRST_CARD_CHOICES)[number];

/** The form fields the first card posts with the shop. */
export const FIRST_CARD_FIELD = {
  choice: 'first_card',
  title: 'first_card_title',
  price: 'first_card_price',
} as const;

export const FIRST_CARD_TITLE_MAX = 80;

/** The sentences the card screen refuses with — under its own box. */
export const FIRST_CARD_ERRORS = {
  choose: 'Approve the card, edit it, or skip it.',
  price: 'Type a price to approve this card — or Edit it, or Skip.',
  title: 'Give the card a name.',
} as const;

export function parseFirstCardChoice(v: unknown): FirstCardChoice | null {
  return typeof v === 'string' && (FIRST_CARD_CHOICES as readonly string[]).includes(v) ? (v as FirstCardChoice) : null;
}

/** A typed peso amount as a whole number, or null — "₱12,500" → 12500. Never 0: no price is not a free card. */
export function parseCardPrice(v: unknown): number | null {
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  const n = typedPesos(String(v));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

/**
 * The card drafted from what the door knows. Door B/C: from the category + main service, and the SUPPLIER types the
 * price (none is guessed — there is no number to read). Door A passes the couple's logged price when there is one.
 */
export function draftFirstCard(input: { serviceLabel: string | null; price?: number | null }): { title: string; price: string } {
  return {
    title: (input.serviceLabel ?? '').trim().slice(0, FIRST_CARD_TITLE_MAX),
    price: input.price && input.price > 0 ? String(Math.round(input.price)) : '',
  };
}

/** The card screen's gate: the sentence that holds it, or null. */
export function firstCardRefusal(input: { choice: FirstCardChoice | null; title: string; price: string }): string | null {
  if (!input.choice) return FIRST_CARD_ERRORS.choose;
  if (input.choice === 'skip') return null;
  if (!input.title.trim()) return FIRST_CARD_ERRORS.title;
  if (input.choice === 'approve' && parseCardPrice(input.price) === null) return FIRST_CARD_ERRORS.price;
  return null;
}

/* ───────────────────────── Today, after the door ───────────────────────── */

/** Where a door lands once the shop is open: Today, with its welcome. Door A says it was a claim. */
export const WELCOME_OPENED_PATH = '/vendor-dashboard?opened=1';
export const WELCOME_CLAIMED_PATH = '/vendor-dashboard?claimed=1';

/**
 * Where the first card's way lands, once the shop is open:
 *   · Approve / Skip → Today's welcome
 *   · Edit with a card made → the SHIPPED Card Maker on that card (`/vendor-dashboard/services/<id>`)
 *   · Edit with no card made (no price yet, or the maker refused it) → the shipped maker, its kind pre-picked
 */
export function firstCardLanding(input: {
  choice: FirstCardChoice | null;
  cardId: string | null;
  category: string | null;
  welcome?: string;
}): string {
  const welcome = input.welcome ?? WELCOME_OPENED_PATH;
  // Skip made no card: the welcome is told, so its ticked row says "Your shop", never "Your shop and first card".
  if (input.choice === 'skip' || !input.choice) return `${welcome}&${FIRST_CARD_PARAM.state}=${FIRST_CARD_SKIPPED}`;
  if (input.choice !== 'edit') return welcome;
  if (input.cardId) return `/vendor-dashboard/services/${encodeURIComponent(input.cardId)}`;
  if (input.category) return `/vendor-dashboard/services/new/${encodeURIComponent(input.category)}`;
  return '/vendor-dashboard/services/new';
}

/* ───────────────────────── Door C — "Invite shops you trust" ───────────────────────── */

/** The coordinator door's screen after the shop opens: their `/i/<slug>` QR, Share, and the line below. */
export const INVITE_SHOPS_PATH = '/open-shop/invite';
export const INVITE_SHOPS_HEAD = ['Invite shops you trust', 'Your own invite QR. A shop that scans it joins as your trusted partner.'] as const;
/** The owner's line, verbatim. */
export const INVITE_SHOPS_LINE = 'Only invite those you trust.';
/** The word for the coordinator-to-shop tie and the shop-page section (renames "preferred supplier" / "Trusted by"). */
export const TRUSTED_PARTNERS = 'Trusted partners';

/* ── the first card, as it truly stands after the door ──
 * The shipped maker makes EVERY card as a draft (`is_active: false`, `createVendorService`); the door then asks the
 * SHIPPED switch (`toggleVendorServiceActive` — the publish gate and the plan's live-cards cap) to put it on the page
 * (`lib/first-card-live.server.ts`). Today's welcome is told which of these is true, on its own address (a service's
 * name and price — never a person's details), so it never claims a card that is not on the page:
 *   · `live`    — made AND on the page. Only then does the ticked row say "Your shop and first card".
 *   · `draft`   — made, but the switch said no; `why` is ITS sentence (a cover, what's included, the plan's cap …), and
 *                 the Card Maker opens on that card to finish it.
 *   · `waiting` — the Email way: nobody was signed in when the shop opened, so nothing is made yet; "Approve card" on
 *                 the welcome makes it.
 *   · `refused` — the maker said no; its own sentence.
 *   · `skipped` — the door's card screen was skipped; no card.
 * A bare `?opened=1` / `?claimed=1` says nothing about a card, so the row says "Your shop".
 */
export type FirstCardState = 'waiting' | 'refused' | 'draft';
/** `?card=skipped` — the door's card screen was skipped; nothing to approve, and no card is claimed. */
export const FIRST_CARD_SKIPPED = 'skipped';
/** `?card=live` — the first card is made and on the page. */
export const FIRST_CARD_LIVE = 'live';
export type FirstCardCarry = {
  state: FirstCardState;
  title: string;
  price: number;
  category: string;
  why: string | null;
  /** The made card's id (`draft` only) — the Card Maker opens on it. */
  id?: string | null;
};

export const FIRST_CARD_PARAM = {
  state: 'card',
  title: 'card_title',
  price: 'card_price',
  category: 'card_category',
  why: 'card_why',
  id: 'card_id',
} as const;

/** The shape of a first-card reason key (`not-live`, `needs-cover+inclusions`, `cap-3`) — `lib/first-card-why.ts`. */
export const FIRST_CARD_WHY_KEY = /^[a-z][a-z0-9+-]{0,39}$/;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The welcome's address carrying a card that is not on the page yet. */
export function firstCardCarryPath(welcome: string, card: Omit<FirstCardCarry, 'why'> & { why?: string | null }): string {
  const q = new URLSearchParams();
  q.set(FIRST_CARD_PARAM.state, card.state);
  q.set(FIRST_CARD_PARAM.title, card.title.slice(0, FIRST_CARD_TITLE_MAX));
  q.set(FIRST_CARD_PARAM.price, String(Math.round(card.price)));
  q.set(FIRST_CARD_PARAM.category, card.category);
  // `why` is a KEY from `lib/first-card-why.ts` (ship review 21 Nov) — never a sentence on the address.
  if (card.why && FIRST_CARD_WHY_KEY.test(card.why)) q.set(FIRST_CARD_PARAM.why, card.why);
  if (card.id && UUID.test(card.id)) q.set(FIRST_CARD_PARAM.id, card.id);
  return `${welcome}${welcome.includes('?') ? '&' : '?'}${q.toString()}`;
}

/** The welcome's address for a card that IS on the page. */
export const firstCardLivePath = (welcome: string) => `${welcome}${welcome.includes('?') ? '&' : '?'}${FIRST_CARD_PARAM.state}=${FIRST_CARD_LIVE}`;

/** Read it back — every part re-checked (it arrives on an address anyone can type). Null when anything is off. */
export function firstCardFrom(search: Record<string, string | string[] | undefined>): FirstCardCarry | null {
  const one = (k: string) => {
    const v = search[k];
    return typeof v === 'string' ? v : null;
  };
  const state = one(FIRST_CARD_PARAM.state);
  if (state !== 'waiting' && state !== 'refused' && state !== 'draft') return null;
  const title = (one(FIRST_CARD_PARAM.title) ?? '').trim().slice(0, FIRST_CARD_TITLE_MAX);
  const price = parseCardPrice(one(FIRST_CARD_PARAM.price));
  const category = (one(FIRST_CARD_PARAM.category) ?? '').trim();
  if (!title || !price || !/^[a-z0-9_]{1,64}$/.test(category)) return null;
  // A KEY only (`lib/first-card-why.ts` draws its sentence): free text on the address is dropped, never drawn.
  const rawWhy = (one(FIRST_CARD_PARAM.why) ?? '').trim();
  const why = FIRST_CARD_WHY_KEY.test(rawWhy) ? rawWhy : null;
  const rawId = one(FIRST_CARD_PARAM.id);
  const id = state === 'draft' && rawId && UUID.test(rawId) ? rawId : null;
  return { state, title, price, category, why, id };
}

/** What `?card=` says on its own — `live` / `skipped` / `draft` / `refused` with no carried card (the claim door). */
export function firstCardStateFrom(search: Record<string, string | string[] | undefined>): ClaimFirstCardState | null {
  const v = search[FIRST_CARD_PARAM.state];
  return v === FIRST_CARD_LIVE || v === FIRST_CARD_SKIPPED || v === 'draft' || v === 'refused' ? v : null;
}

/**
 * ✓ The welcome's "and first card" tick, held to the database (review 20 Nov): `?card=live` is only a claim on the
 * address — a reload or a hand-typed link can carry it. It ticks only when the shop has a live card NOW; an unread or
 * empty answer drops it to the bare welcome (never a ✓ on a guess). Every other state passes through unchanged.
 */
export function confirmedCardState(state: ClaimFirstCardState | null, liveNow: boolean): ClaimFirstCardState | null {
  return state === FIRST_CARD_LIVE && !liveNow ? null : state;
}

/**
 * 🚪 THE CLAIM DOOR'S FIRST CARD, AS ITS FINISH FOUND IT (review 20 Nov) — carried THROUGH the shipped finalize to
 * Today's welcome. The claim door's cards keep their own pricing (per guest · per hour · extras), so the welcome never
 * re-makes one from a name and a price: it carries the state, the reason as a KEY (`lib/first-card-why.ts` — never a
 * sentence on the address, ship review 21 Nov) and the card's id, and the Card Maker opens on THAT card.
 */
export type ClaimFirstCardState = 'live' | 'skipped' | 'draft' | 'refused';
export type ClaimCardCarry = { state: ClaimFirstCardState; why: string | null; id: string | null };

/** `card=…[&card_why=<key>][&card_id=…]`. */
export function claimCardQuery(c: ClaimCardCarry): string {
  const q = new URLSearchParams({ [FIRST_CARD_PARAM.state]: c.state });
  if (c.why && FIRST_CARD_WHY_KEY.test(c.why)) q.set(FIRST_CARD_PARAM.why, c.why);
  if (c.id && UUID.test(c.id)) q.set(FIRST_CARD_PARAM.id, c.id);
  return q.toString();
}

/** Read it back — on finalize and on Today. Anything off on the address (anyone can type it) is dropped. */
export function claimCardFrom(search: Record<string, string | string[] | undefined>): ClaimCardCarry | null {
  const state = firstCardStateFrom(search);
  if (!state) return null;
  const one = (k: string) => (typeof search[k] === 'string' ? (search[k] as string).trim() : '');
  const rawWhy = one(FIRST_CARD_PARAM.why);
  const rawId = one(FIRST_CARD_PARAM.id);
  const said = state === 'draft' || state === 'refused';
  return {
    state,
    why: said && FIRST_CARD_WHY_KEY.test(rawWhy) ? rawWhy : null,
    id: state === 'draft' && UUID.test(rawId) ? rawId : null,
  };
}

/** Where finalize lands a claim: the claimed welcome, carrying what the door found about its first card. */
export const claimedWelcomePath = (c: ClaimCardCarry | null) => (c ? `${WELCOME_CLAIMED_PATH}&${claimCardQuery(c)}` : WELCOME_CLAIMED_PATH);

/** What the welcome says about a first card that is not on the page. */
export const FIRST_CARD_CARRY_LINE: Readonly<Record<FirstCardState, string>> = {
  waiting: 'Your first card is drafted. Approve it to make it.',
  refused: 'Your first card wasn’t made.',
  draft: 'Your first card is made, but it isn’t on your page yet.',
};

/** Said when the shipped switch failed with no sentence of its own. */
export const FIRST_CARD_NOT_LIVE = 'We couldn’t put it on your page just now. Open it in the Card Maker to try again.';

/**
 * Reads the shipped switch's answer (`toggleVendorServiceActive` redirects, never returns): `?error=` is ITS sentence —
 * the publish gate or the live-cards cap — `?saved=1` is live, anything else is NOT a yes. Pure, so it is tested.
 */
export function firstCardLiveFrom(redirectUrl: string | null | undefined): { live: true } | { live: false; why: string } {
  const url = new URL(redirectUrl ?? '', 'http://first-card.local');
  const refused = (url.searchParams.get('error') ?? '').trim();
  if (refused) return { live: false, why: refused.slice(0, 200) };
  if (url.searchParams.get('saved') === '1') return { live: true };
  return { live: false, why: FIRST_CARD_NOT_LIVE };
}

/** The draft card's button on the welcome — asks the shipped switch again (idempotent: no second card is made). */
export const FIRST_CARD_RETRY = 'Put it on my page';
/** P5 on the claim door — what happens to the cards it lists (made as drafts; Today says which went on the page). */
export const CLAIM_CARDS_MADE_AS = 'made when you open — Today says which are on your page';
/** A door that made cards as drafts with no single card to carry (the claim door's picks). */
export const FIRST_CARD_DRAFTS_LINE = 'Your cards are made as drafts — put each on your page from the Card Maker.';

/** The welcome's three next steps, in the owner's order (PB6). No leads are promised. */
export const TODAY_WELCOME_STEPS = [
  { key: 'clients', label: 'Add the clients you already have', href: '/vendor-dashboard/customers?add=outside' },
  { key: 'logo', label: 'Add your logo', href: '/open-shop/logo' },
  { key: 'verify', label: 'Get verified to be found', href: '/vendor-dashboard/profile#docs' },
] as const;

/**
 * The welcome's own line (PB6 · P6): what is TRUE about the shop, never a lead.
 *
 * ⚠ Ship review 21 Nov: `?claimed=1` is also where main sends an ESTABLISHED shop (the claim finalize page and the
 * services action), so a fixed "Your shop is open on Free." told a paid or verified shop it was on Free and asked it to
 * get verified. The line now names the shop's real plan off Today's one shop read (`readTodayShopRow`), and a read
 * that failed names no plan at all — never a plan that may not be true.
 */
export type WelcomeShop = { tierState: string | null | undefined; verified: boolean } | null;
export const TODAY_WELCOME_LINE_UNREAD = 'Your shop is open.';
export function todayWelcomeLine(shop: WelcomeShop): string {
  const tier = shop?.tierState;
  if (!shop || !tier || !(VENDOR_TIERS as readonly string[]).includes(tier)) return TODAY_WELCOME_LINE_UNREAD;
  return `Your shop is open on ${TIER_LABEL[tier as VendorTier]}.`;
}
/**
 * The steps to draw: "Get verified to be found" only for a shop the read says is NOT verified — a verified shop is not
 * asked again, and a failed read does not ask (it cannot know).
 */
export function todayWelcomeSteps(shop: WelcomeShop) {
  return TODAY_WELCOME_STEPS.filter((s) => s.key !== 'verify' || (shop !== null && !shop.verified));
}
/** P6 — the claimed welcome's line: where the couple who invited them now is. */
/**
 * Door A: Edit was picked on the first card, but the card could not be found to open (not made, or the lookup failed —
 * ship review 21 Nov). Carried as `?edit=unread` to finalize and `card_edit=unread` to Today, where it is SAID.
 */
export const FIRST_CARD_EDIT_UNREAD = 'unread';
export const FIRST_CARD_EDIT_UNREAD_LINE = 'You picked Edit, but we couldn’t find your card just now. Open your cards to edit it.';
export const welcomeEditUnreadPath = (welcome: string) => `${welcome}&card_edit=${FIRST_CARD_EDIT_UNREAD}`;
export const claimedWelcomeLine = (couple: string, eventWord: string) => `${couple}’s ${eventWord} is in Clients.`;

/** PB6's first, already-ticked row: what the door made. */
export const TODAY_WELCOME_DONE = { withCard: 'Your shop and first card', shopOnly: 'Your shop' } as const;
/** The ticked row claims the card ONLY when the address says it is live — a bare `?opened=1` names the shop alone. */
export const welcomeDoneRow = (cardState: ReturnType<typeof firstCardStateFrom>) =>
  cardState === FIRST_CARD_LIVE ? TODAY_WELCOME_DONE.withCard : TODAY_WELCOME_DONE.shopOnly;

/** PB5 — the Free row and its line. Unverified Free is 0 km: nobody finds the shop in search yet. */
export const DONE_FREE_ROW = { name: 'Free', line: 'Tools for the clients you have' } as const;
export const DONE_FREE_LINE = 'Clients can’t find you yet. Get verified later.';

/**
 * Which welcome Today draws — read off its own address. `?claimed=1` (Door A: the couple's invite was accepted) and
 * `?opened=1` (Doors B and C) both draw it; anything else draws none. Before 19 Nov nothing read `?claimed=1`.
 */
export function welcomeFrom(search: { claimed?: string | null; opened?: string | null }): 'claimed' | 'opened' | null {
  if (search.claimed === '1') return 'claimed';
  if (search.opened === '1') return 'opened';
  return null;
}

/** The welcome's title (PB6 / P6): "Welcome, <shop>". */
export function welcomeTitle(_kind: 'claimed' | 'opened', shopName: string | null): string {
  const name = shopName?.trim();
  return name ? `Welcome, ${name}` : 'Welcome';
}
