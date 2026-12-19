/**
 * lib/supplier-onboarding.test.ts — 🚪 THE SUPPLIER ONBOARDING, ONE FLOW (owner 2026-11-19, DECISION_LOG "SUPPLIER CLAIM
 * ONBOARDING (couple QR) APPROVED", "SUPPLIER ONBOARDING — BOTH DOORS APPROVED (v3)"). Each owner rule, run or read:
 *
 *   1. Five screens; Create account is SECOND, not last; the plan sits on the LAST screen.
 *   2. "Check your shop" is ONE list, a sheet per fact, in the drawing's order; the map pin stays; a missing fact holds.
 *   3. The first card: Approve needs a price · Edit opens the SHIPPED Card Maker · Skip makes no card. No price guessed.
 *   4. Today's welcome reads `?claimed=1` (nothing did before) and `?opened=1`; three steps; no leads promised.
 *   5. The self-serve door replaces the 5-step wizard WITHOUT dropping a fact it collected.
 *   6. The door lands on Today's welcome (not the logo screen); `/open-shop/logo` stays reachable from it.
 *   7. The main button of an invite door says "Accept", never "Claim it". The look is the supplier blue.
 *
 * SABOTAGE (each run once, each went red): ONBOARDING_SCREENS with 'account' last → 1; `firstCardRefusal` letting an
 * approve through with no price → 1; `welcomeFrom` ignoring `claimed` → 1; dropping `number` from SELF_SERVE_FACTS → 2.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  ACCEPT_LABEL,
  CHECK_FACT_LABEL,
  CHECK_FACTS,
  FIRST_CARD_CARRY_LINE,
  FIRST_CARD_NOT_LIVE,
  TODAY_WELCOME_DONE,
  firstCardLiveFrom,
  firstCardLivePath,
  firstCardStateFrom,
  welcomeDoneRow,
  ONBOARDING_HEADS,
  SELF_SERVE_LATER,
  checkFactEmpty,
  firstCardCarryPath,
  firstCardFrom,
  FIRST_CARD_WHY_KEY,
  FIELD_FACT,
  FIRST_CARD_ERRORS,
  INVITE_SHOPS_LINE,
  INVITE_SHOPS_PATH,
  TRUSTED_PARTNERS,
  ONBOARDING_SCREENS,
  ONBOARDING_STEP,
  SELF_SERVE_FACTS,
  selfServeFactsFor,
  TODAY_WELCOME_LINE_UNREAD,
  todayWelcomeLine,
  todayWelcomeSteps,
  TODAY_WELCOME_STEPS,
  WELCOME_CLAIMED_PATH,
  WELCOME_OPENED_PATH,
  checkRows,
  draftFirstCard,
  firstCardLanding,
  firstCardRefusal,
  firstMissing,
  logoAndCoverPath,
  parseCardPrice,
  welcomeFrom,
} from './supplier-onboarding';
import { OPEN_SHOP_FIELD_STEP, OPEN_SHOP_STEP_COUNT } from './open-shop-error-field';
import { firstCoordinationPick } from './coordinator-trade';
import { doorOpenShopHref } from './doors';

const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');
const WIZARD = read('app/open-shop/_components/open-shop-wizard.tsx');
const ACTION = read('app/open-shop/actions.ts');
const TODAY = read('app/vendor-dashboard/page.tsx');
const WELCOME = read('app/vendor-dashboard/_components/today-welcome.tsx');

test('1 · five screens, the account SECOND, the plan on the LAST', () => {
  assert.deepEqual([...ONBOARDING_SCREENS], ['open', 'account', 'check', 'card', 'done']);
  assert.equal(ONBOARDING_STEP.account, 2, 'Create account is second, not last');
  assert.equal(ONBOARDING_STEP.done, ONBOARDING_SCREENS.length);
  // The account boxes refuse onto screen 2; the name + main service onto screen 1 (PB1 — one screen).
  for (const f of ['contact_email', 'password', 'terms', 'way'] as const) assert.equal(OPEN_SHOP_FIELD_STEP[f], 2, f);
  assert.equal(OPEN_SHOP_FIELD_STEP.shop_name, 1);
  assert.equal(OPEN_SHOP_FIELD_STEP.service, 1);
  // 🔁 RETARGETED 2026-12-01 — owner: the SELF-SERVE door is two steps ("we want to make it simpler"; prototype
  // `open_shop_two_steps_2026-12-01.html`). The five-screen vocabulary below is still the CLAIM door's (Door A); the
  // self-serve door holds TWO steps, account last, and no plan (one main service always fits Free).
  assert.equal(OPEN_SHOP_STEP_COUNT, 2);
  assert.match(WIZARD, /const ACCOUNT_STEP: Step = 2;/);
  assert.doesNotMatch(WIZARD, /<PlanSheet\b|<PlanOnLastScreen\b|<PlanAgree\b/, 'a plan question is back on the self-serve door');
});

test('2 · Check your shop is ONE list, a sheet per fact, in the drawing’s order', () => {
  assert.deepEqual([...CHECK_FACTS], ['name', 'categories', 'events', 'where', 'contact', 'number', 'since', 'room', 'package', 'pay']);
  // PB3's own order and short words (19 Nov fix: "copy, rows and steps drift from PB1–PB6"), plus "In business since"
  // after Number (owner 1 Dec 2026, "Ask it in signup" — DECISION_LOG 48fb86cf), and a venue's "Room size" after it
  // (controller 1 Dec 2026) — drawn for a venue only.
  assert.deepEqual([...SELF_SERVE_FACTS], ['name', 'categories', 'events', 'where', 'contact', 'number', 'since', 'room', 'pay']);
  assert.deepEqual(
    SELF_SERVE_FACTS.map((f) => CHECK_FACT_LABEL[f]),
    ['Shop name', 'Services', 'Events', 'Where', 'Contact', 'Number', 'In business since', 'Room size', 'They pay you'],
  );
  assert.ok(!selfServeFactsFor(false).includes('room'), 'a florist is asked a room size');
  assert.ok(selfServeFactsFor(true).includes('room'), 'a venue is not asked its room');
  // 🔁 2026-12-01: the self-serve door asks a venue its room on step 1, by the same venue keys.
  assert.match(WIZARD, /const isVenue = !!service && venueServices\.includes\(service\);/);
  assert.equal(checkFactEmpty('events'), 'Add the events you serve');
  assert.equal(checkFactEmpty('where'), 'Add your address');
  assert.equal(checkFactEmpty('number'), 'Add a number');
  assert.equal(checkFactEmpty('since'), 'Add the year you started');
  assert.equal(checkFactEmpty('room'), 'Add your room size');
  assert.deepEqual([...ONBOARDING_HEADS.check], ['Your shop', 'Tap a row to fill it.']);
  // 🔁 RETARGETED 2026-12-01 — owner: the SELF-SERVE door is two steps ("we want to make it simpler"; prototype
  // `open_shop_two_steps_2026-12-01.html`). The five-screen vocabulary below is still the CLAIM door's (Door A); the
  // self-serve door has NO list and no sheets: every box it still asks refuses onto step 1 (Your shop), the contact name
  // onto step 2 (Your account) — and the map pin left the door for Today ("yes, pin after opening").
  assert.doesNotMatch(WIZARD, /selfServeFactsFor|<OverlayBackdrop\b|useModalA11y|data-onboarding-fact=/, 'a Check-your-shop list is back on the self-serve door');
  for (const f of ['events', 'extras', 'location', 'contact_phone', 'in_business_since_year', 'venue_size'] as const) {
    assert.equal(OPEN_SHOP_FIELD_STEP[f], 1, `${f} refuses onto Your shop`);
  }
  assert.equal(OPEN_SHOP_FIELD_STEP.contact_name, 2, 'the contact name is Your account’s');
  assert.ok(FIELD_FACT.location && SELF_SERVE_FACTS.includes(FIELD_FACT.location), 'the claim door’s fact map lost a row');
  // 🔁 8 Dec 2026 (DECISION_LOG 2026-12-08, “WHERE ARE YOU LOCATED?”): CityPin is back on the door for "Where are you located?" only — opted in as `located`.
  assert.match(WIZARD, /<CityPin\s+key=\{restoredPlace \?\? 'typed'\}\s+located\b/, 'the self-serve door lost its located place');
  // A missing fact holds Continue and is the one it opens.
  const rows = checkRows(selfServeFactsFor(false), { name: 'Banawe Florals', contact: 'Ana', categories: 'Florist', events: 'Wedding', where: 'Quezon City' }, SELF_SERVE_LATER);
  assert.equal(firstMissing(rows), 'number');
  assert.equal(rows.find((r) => r.fact === 'number')?.missing, true);
  // "They pay you" is Later: it never holds Continue.
  // The year is NOT Later (owner 1 Dec 2026): with every other row filled it is the one Continue opens.
  assert.equal(firstMissing(checkRows(selfServeFactsFor(false), { name: 'a', contact: 'b', categories: 'c', events: 'd', where: 'e', number: 'f' }, SELF_SERVE_LATER)), 'since');
  assert.equal(firstMissing(checkRows(selfServeFactsFor(false), { name: 'a', contact: 'b', categories: 'c', events: 'd', where: 'e', number: 'f', since: '2019 · 7 years' }, SELF_SERVE_LATER)), null);
  // A venue's room is NOT Later either.
  assert.equal(firstMissing(checkRows(selfServeFactsFor(true), { name: 'a', contact: 'b', categories: 'c', events: 'd', where: 'e', number: 'f', since: '2019 · 7 years' }, SELF_SERVE_LATER)), 'room');
  assert.ok(!SELF_SERVE_FACTS.includes('package'), 'the self-serve door has no booking to show');
});

test('3 · the first card: Approve needs a price · Edit opens the shipped Card Maker · Skip makes no card', () => {
  assert.equal(firstCardRefusal({ choice: 'approve', title: 'Wedding florals', price: '' }), FIRST_CARD_ERRORS.price);
  assert.equal(firstCardRefusal({ choice: 'approve', title: 'Wedding florals', price: '0' }), FIRST_CARD_ERRORS.price);
  assert.equal(firstCardRefusal({ choice: 'approve', title: 'Wedding florals', price: '25000' }), null);
  assert.equal(firstCardRefusal({ choice: 'edit', title: 'Wedding florals', price: '' }), null, 'Edit needs no price');
  assert.equal(firstCardRefusal({ choice: 'skip', title: '', price: '' }), null);
  assert.equal(firstCardRefusal({ choice: null, title: '', price: '' }), FIRST_CARD_ERRORS.choose);
  // Drafted from the service; the price is the supplier's — never guessed.
  assert.deepEqual(draftFirstCard({ serviceLabel: 'Florist' }), { title: 'Florist', price: '' });
  assert.equal(draftFirstCard({ serviceLabel: 'Florist', price: 12500 }).price, '12500');
  assert.equal(parseCardPrice('₱12,500'), 12500);
  assert.equal(parseCardPrice(''), null);
  // Where each way lands.
  assert.equal(firstCardLanding({ choice: 'approve', cardId: 'x', category: 'florist' }), WELCOME_OPENED_PATH);
  // Skip says so to the welcome, whose ticked row then names the shop alone (never "Your shop and first card").
  assert.equal(firstCardLanding({ choice: 'skip', cardId: null, category: 'florist' }), `${WELCOME_OPENED_PATH}&card=skipped`);
  assert.equal(firstCardLanding({ choice: 'edit', cardId: 'abc', category: 'florist' }), '/vendor-dashboard/services/abc');
  assert.equal(firstCardLanding({ choice: 'edit', cardId: null, category: 'florist' }), '/vendor-dashboard/services/new/florist');
  assert.equal(firstCardLanding({ choice: 'approve', cardId: 'x', category: 'f', welcome: WELCOME_CLAIMED_PATH }), WELCOME_CLAIMED_PATH);
  // The card is made by the SHIPPED card maker's own action — never a second insert path.
  assert.match(ACTION, /import \{ createVendorService \} from '@\/app\/vendor-dashboard\/services\/actions'/);
  assert.match(ACTION, /await createVendorService\(fd\)/);
  assert.doesNotMatch(ACTION, /from\('vendor_services'\)\s*\.insert/);
});

test('4 · Today’s welcome reads ?claimed=1 and ?opened=1 — three steps, no leads promised', () => {
  assert.equal(welcomeFrom({ claimed: '1' }), 'claimed');
  assert.equal(welcomeFrom({ opened: '1' }), 'opened');
  assert.equal(welcomeFrom({}), null);
  assert.equal(welcomeFrom({ claimed: 'yes' }), null);
  assert.deepEqual(
    TODAY_WELCOME_STEPS.map((s) => s.label),
    ['Add the clients you already have', 'Add your logo', 'Get verified to be found'],
  );
  assert.ok(TODAY_WELCOME_STEPS.some((s) => s.href === '/open-shop/logo'), 'the logo screen stays reachable');
  for (const line of [TODAY_WELCOME_LINE_UNREAD, todayWelcomeLine({ tierState: 'free', verified: false })])
    assert.doesNotMatch(line, /lead|inquir|booking/i, 'no leads are promised');
  // Five tabs (owner 1 Dec 2026): Today no longer mounts the welcome (setup is rows on the one list); the component file keeps its own pins.
  assert.doesNotMatch(TODAY, /welcomeFrom\(|<TodayWelcome\b/, 'the welcome is mounted on Today again');
  assert.match(WELCOME, /todayWelcomeSteps\(shop\)\.map/);
});

// 🔁 RETARGETED 2026-12-01 — owner: "input the shop information they need. and link it to a user account … and the role
// of that account". What the door still POSTS is pinned here; what moved to after opening (extra services, per-event
// services, specialties, the map pin, the event tiles) is pinned ABSENT, each with the place it is done now.
test('5 · the two-step door posts every fact it still asks — and none of the ones that moved to after opening', () => {
  for (const name of [
    'name="shop_name"',
    'name="primary_service"',
    'name="contact_name"',
    'name="contact_position"',
    'name="contact_email"',
    'name="password"',
    '<CityPin',
    'name="event_types"',
    'name={TERMS_FIELD}',
    'name={FIRST_CARD_FIELD.choice}',
    '<PhoneField',
    '<InBusinessSinceInput',
    '<VenueSizeFields',
    '<AddressPreview',
    '<NameHold',
  ]) {
    assert.ok(WIZARD.includes(name), `the wizard no longer posts ${name}`);
  }
  for (const gone of ['name={EXTRA_SERVICES_FIELD}', 'name={MAIN_SERVICE_EVENTS_FIELD}', 'name={SPECIALTIES_FIELD}', '<EventTiles']) {
    assert.ok(!WIZARD.includes(gone), `${gone} is back on the two-step door — it moved to after opening`);
  }
});

// 🔁 RETARGETED 2026-12-01 — owner: "we want logo and cover photo" (asked right after opening). The door now stops on the
// logo + cover screen first, carrying Today's welcome as where it goes next.
test('6 · the door lands on "Add your logo and cover photo", then Today’s welcome', () => {
  assert.match(ACTION, /redirect\(logoAndCoverPath\(viaInvite\(/);
  assert.equal(logoAndCoverPath(WELCOME_OPENED_PATH), `/open-shop/logo?next=${encodeURIComponent(WELCOME_OPENED_PATH)}`);
  assert.match(ACTION, /firstCardLanding\(/);
  assert.equal(WELCOME_OPENED_PATH, '/vendor-dashboard?opened=1');
  assert.equal(WELCOME_CLAIMED_PATH, '/vendor-dashboard?claimed=1');
});

test('7 · the invite door says "Accept"; the onboarding wears the supplier blue', () => {
  assert.equal(ACCEPT_LABEL, 'Accept');
  assert.match(WIZARD, /import '@\/app\/vendor-dashboard\/_components\/supplier-look\.css'/);
  assert.match(WIZARD, /data-open-shop-wizard="" data-supplier-look=""/);
});

test('8 · a first card the door could not make is SAID on Today, never dropped (19 Nov review)', () => {
  // The Email way: nobody is signed in when the shop opens, so the confirm link carries the drafted card to the welcome.
  const waiting = firstCardCarryPath(WELCOME_OPENED_PATH, { state: 'waiting', title: 'Bridal bouquet', price: 8500, category: 'florist' });
  const q = Object.fromEntries(new URL(waiting, 'https://x.invalid').searchParams);
  assert.equal(q.opened, '1');
  assert.deepEqual(firstCardFrom(q), { state: 'waiting', title: 'Bridal bouquet', price: 8500, category: 'florist', why: null, id: null });
  // A refusal carries the maker's own sentence.
  // The reason rides as a KEY (ship review 21 Nov, `lib/first-card-why.ts`); a sentence handed in is never carried.
  const refused = firstCardCarryPath(WELCOME_OPENED_PATH, { state: 'refused', title: 'Bridal bouquet', price: 8500, category: 'florist', why: 'not-made' });
  assert.equal(firstCardFrom(Object.fromEntries(new URL(refused, 'https://x.invalid').searchParams))?.why, 'not-made');
  const sentence = firstCardCarryPath(WELCOME_OPENED_PATH, { state: 'refused', title: 'Bridal bouquet', price: 8500, category: 'florist', why: 'Remove the phone number.' });
  assert.equal(firstCardFrom(Object.fromEntries(new URL(sentence, 'https://x.invalid').searchParams))?.why, null);
  // Anything off on the address draws nothing (it is typed by anyone).
  assert.equal(firstCardFrom({ card: 'waiting', card_title: 'x', card_price: '0', card_category: 'florist' }), null);
  assert.equal(firstCardFrom({ card: 'made', card_title: 'x', card_price: '10', card_category: 'florist' }), null);
  assert.equal(firstCardFrom({ card: 'waiting', card_title: 'x', card_price: '10', card_category: '../x' }), null);
  // The action: the link lands on that welcome; a refused card lands there SAYING so — never a silent Today.
  assert.match(ACTION, /confirmNext: afterConfirm,/);
  assert.match(ACTION, /if \(made\.ok === false\) return firstCardCarryPath\(welcome, \{ \.\.\.card, state: 'refused', why: firstCardWhyKey\(made\.why, 'refused'\) \}\)/);
  assert.match(ACTION, /return \{ ok: false, why: refused \?\? FIRST_CARD_NOT_MADE \}/);
  assert.match(ACTION, /export async function approveFirstCard\(/);
  // The welcome draws it, with Approve card (the shipped maker, through `approveFirstCard`) and the Card Maker.
  // Five tabs (owner 1 Dec 2026): Today no longer mounts the welcome (setup is rows on the one list); the component file keeps its own pins.
  assert.doesNotMatch(TODAY, /firstCardFrom\(|<TodayWelcome\b/, 'Today hands the welcome a first card again');
  assert.match(WELCOME, /<NotThroughForm\s+action=\{approveFirstCard\}/);
  assert.match(WELCOME, /FIRST_CARD_CARRY_LINE\[card\.state\]/);
  assert.match(WELCOME, /role=\{card\.state === 'refused' \? 'alert' : undefined\}/);
  assert.ok(FIRST_CARD_CARRY_LINE.refused.includes('wasn’t made'));
  // The ticked row never claims a card that does not exist.
  assert.match(WELCOME, /\{welcomeDoneRow\(cardState\)\}/);
});

test('11 · "on your page" only when the shipped switch said yes — a refusal is said, no ✓ (20 Nov review)', () => {
  // The switch's answers, read: live; the live-cards cap refusing (its own sentence); the publish gate; no answer.
  assert.deepEqual(firstCardLiveFrom('/vendor-dashboard/services?saved=1'), { live: true });
  const cap = 'Your plan holds 1 live card. Turn one off, or upgrade in Plan.';
  assert.deepEqual(firstCardLiveFrom(`/vendor-dashboard/services?error=${encodeURIComponent(cap)}`), { live: false, why: cap });
  assert.deepEqual(firstCardLiveFrom('/vendor-dashboard/services?error=Add%20a%20cover%20photo%20first.'), { live: false, why: 'Add a cover photo first.' });
  assert.deepEqual(firstCardLiveFrom('/vendor-dashboard/services'), { live: false, why: FIRST_CARD_NOT_LIVE });
  assert.deepEqual(firstCardLiveFrom(null), { live: false, why: FIRST_CARD_NOT_LIVE });
  // The landings: live → `card=live`; refused by the switch → `card=draft` with ITS sentence and the card's id.
  assert.equal(firstCardLivePath(WELCOME_OPENED_PATH), `${WELCOME_OPENED_PATH}&card=live`);
  const id = '0b7e6c1a-3f1e-4c2b-9d5a-1a2b3c4d5e6f';
  // The switch's sentence is carried as its key (`cap-1`, ship review 21 Nov) — the welcome redraws the words.
  const draft = firstCardCarryPath(WELCOME_OPENED_PATH, { state: 'draft', title: 'Bridal bouquet', price: 8500, category: 'florist', why: 'cap-1', id });
  const got = firstCardFrom(Object.fromEntries(new URL(draft, 'https://x.invalid').searchParams));
  assert.equal(got?.state, 'draft');
  assert.equal(got?.why, 'cap-1');
  assert.equal(got?.id, id);
  assert.equal(firstCardFrom({ card: 'draft', card_title: 'x', card_price: '10', card_category: 'florist', card_id: '../x' })?.id, null);
  // The ticked row: the card ONLY on `card=live` — a bare `?opened=1`, a skip or a draft names the shop alone.
  assert.equal(welcomeDoneRow(firstCardStateFrom({ opened: '1' })), TODAY_WELCOME_DONE.shopOnly);
  assert.equal(welcomeDoneRow(firstCardStateFrom({ opened: '1', card: 'skipped' })), TODAY_WELCOME_DONE.shopOnly);
  assert.equal(welcomeDoneRow(firstCardStateFrom({ opened: '1', card: 'draft' })), TODAY_WELCOME_DONE.shopOnly);
  assert.equal(welcomeDoneRow(firstCardStateFrom({ opened: '1', card: 'live' })), TODAY_WELCOME_DONE.withCard);
  assert.ok(!FIRST_CARD_CARRY_LINE.draft.includes('on your page ✓'));
  // The action: the maker's card goes through the SHIPPED switch, and lands where the truth says.
  assert.match(ACTION, /const live = await putFirstCardLive\(id\);/);
  assert.match(ACTION, /if \(made\.live\) return firstCardLivePath\(welcome\);/);
  assert.match(ACTION, /state: 'draft', why: firstCardWhyKey\(made\.why, 'draft'\), id: made\.id/);
  // Idempotent: a card this shop already has under this name is reused — a second Approve makes no duplicate.
  assert.match(ACTION, /const before = await findMade\(\);[\s\S]*?if \(!id\) \{[\s\S]*?await createVendorService\(fd\)/);
  // The wizard's last screen never says "on your page" or ticks the card before it exists.
  assert.doesNotMatch(WIZARD, /· on your page`/);
  assert.match(WELCOME, /FIRST_CARD_RETRY/);
  // …and since 20 Nov the tick is also held to a live card read back NOW (`confirmedCardState`, test 14).
  // Five tabs (owner 1 Dec 2026): Today no longer mounts the welcome (setup is rows on the one list); the component file keeps its own pins.
  assert.doesNotMatch(TODAY, /confirmedCardState\(|cardLiveNowP/, 'Today reads the first-card tick again');
});

test('9 · Door A (P1 · P3 · P5 · P6) speaks the drawing’s words, and the team door promises no Card Maker', async () => {
  const { readFileSync } = await import('node:fs');
  const door = readFileSync(new URL('../app/open-shop/_components/claim-door.tsx', import.meta.url), 'utf8');
  const mod = await import('./supplier-onboarding');
  // P1
  assert.equal(mod.ACCEPT_LINE, 'Accept to run this booking on Setnayan. Free.');
  assert.match(door, /`\$\{record\.inviterName\} added you\.`/);
  assert.match(door, /data-claim-door-shop=""/);
  // P3 — the claim door's own row names, its two notes, Looks right
  assert.deepEqual(Object.values(mod.CLAIM_CHECK_LABEL), ['Shop name', 'Contact', 'Number', 'Covers', 'Booked', 'Pays', 'They pay you']);
  assert.equal(mod.claimCheckLine('Ana & Ben'), 'Change anything Ana & Ben got wrong.');
  assert.match(door, /\{CLAIM_CHECK_LABEL\[r\.fact\]\}/);
  assert.match(door, /primary = \{ label: LOOKS_RIGHT, onClick: next \};/);
  // P4 — the Setnayan team's finish never reaches the Card Maker hand-off, so its door draws no Edit and says none.
  assert.match(door, /\{team \? null : <ActionButton tone="neutral" icon=\{PenLine\} label="Edit"/);
  assert.match(door, /\? 'Skip makes no card — add one from Today\.'/);
  // P5 — the tick on every claim's last screen; Open my shop waits for it
  assert.match(door, /<PlanAgree\b/);
  assert.match(door, /!d\.planAgreed \? \(/);
  // P6
  assert.equal(mod.claimedWelcomeLine('Ana & Ben', 'wedding'), 'Ana & Ben’s wedding is in Clients.');
});

test('11b · ship review 21 Nov — the welcome says what is TRUE of this shop: its plan, and "Get verified" only when it is not', async () => {
  // `?claimed=1` also lands ESTABLISHED shops (main's claim finalize page and the services action), so nothing fixed.
  assert.equal(todayWelcomeLine({ tierState: 'free', verified: false }), 'Your shop is open on Free.');
  assert.equal(todayWelcomeLine({ tierState: 'verified', verified: true }), 'Your shop is open on Free · Verified.');
  assert.equal(todayWelcomeLine({ tierState: 'pro', verified: true }), 'Your shop is open on Pro.');
  assert.equal(todayWelcomeLine({ tierState: 'enterprise', verified: true }), 'Your shop is open on Ultra.');
  // A failed read, or a plan the code does not know, names no plan at all.
  assert.equal(todayWelcomeLine(null), TODAY_WELCOME_LINE_UNREAD);
  assert.equal(todayWelcomeLine({ tierState: 'mystery', verified: false }), TODAY_WELCOME_LINE_UNREAD);
  assert.equal(todayWelcomeLine({ tierState: null, verified: false }), TODAY_WELCOME_LINE_UNREAD);
  const keys = (shop: Parameters<typeof todayWelcomeSteps>[0]) => todayWelcomeSteps(shop).map((s) => s.key);
  assert.deepEqual(keys({ tierState: 'free', verified: false }), ['clients', 'logo', 'verify']);
  assert.deepEqual(keys({ tierState: 'pro', verified: true }), ['clients', 'logo'], 'a verified shop is asked to get verified');
  assert.deepEqual(keys(null), ['clients', 'logo'], 'a failed read asks for verification it cannot know is missing');
  // Today hands the welcome its one shop read; the welcome draws only from it.
  // Five tabs (owner 1 Dec 2026): Today no longer mounts the welcome (setup is rows on the one list); the component file keeps its own pins.
  assert.doesNotMatch(TODAY, /<TodayWelcome\b[^>]*shop=/, 'Today hands the welcome its shop read again');
  // Door A (P6): the couple's line when that read worked, else this shop's own truth — never a fixed Free.
  assert.match(WELCOME, /claimedWelcomeLine\(claimed\.couple, claimed\.eventWord\) : todayWelcomeLine\(shop\)\}/);
  assert.doesNotMatch(WELCOME, /['"`][^'"`\n]*open on Free/, 'the welcome hard-codes "open on Free" again');
});

test('11c · ship review 21 Nov — a first card’s reason rides the address as a KEY; the welcome draws its sentence from code', async () => {
  const why = await import('./first-card-why');
  const { publishRefusalFor, PUBLISH_REQUIREMENTS } = await import('./service-publish-gate');
  const { liveCardsCapMessage, LIVE_CARDS_UNREAD } = await import('./live-cards-cap');
  const { OWNER_ONLY_SHOP_EDIT, SHOP_UNREADABLE } = await import('./active-shop');
  // Every sentence the door can be handed maps to a key and back to the SAME words.
  const sentences = [why.FIRST_CARD_NOT_MADE, why.FIRST_CARD_MADE_UNREAD, LIVE_CARDS_UNREAD, OWNER_ONLY_SHOP_EDIT, SHOP_UNREADABLE, liveCardsCapMessage(3), liveCardsCapMessage(1)];
  for (const r of PUBLISH_REQUIREMENTS) sentences.push(publishRefusalFor([r])!);
  sentences.push(publishRefusalFor([...PUBLISH_REQUIREMENTS])!);
  for (const s of sentences) {
    const key = why.firstCardWhyKey(s, 'draft');
    assert.ok(key && FIRST_CARD_WHY_KEY.test(key), `no key for: ${s}`);
    assert.equal(why.firstCardWhySentence(key), s, `the key ${key} does not draw its own sentence`);
  }
  // A sentence the door does not know is the state's plain fallback — never carried.
  assert.equal(why.firstCardWhyKey('Some maker words', 'refused'), 'not-made');
  assert.equal(why.firstCardWhyKey('Some switch words', 'draft'), 'not-live');
  // Free text on the address is dropped, never drawn; an unknown key draws nothing.
  const base = { card: 'draft', card_title: 'Bridal bouquet', card_price: '8500', card_category: 'florist' };
  assert.equal(firstCardFrom({ ...base, card_why: 'Call 0917 000 0000 to claim your prize' })?.why, null);
  assert.equal(firstCardFrom({ ...base, card_why: 'not-live' })?.why, 'not-live');
  assert.equal(why.firstCardWhySentence('totally-made-up'), null);
  assert.equal(why.firstCardWhySentence('needs-cover+bogus'), null);
  // Every place the door writes a reason writes a key; the welcome never prints the raw value.
  assert.equal((ACTION.match(/firstCardCarryPath\(welcome, \{ \.\.\.card, state: '(?:refused|draft)', why: firstCardWhyKey\(/g) ?? []).length, 3);
  assert.doesNotMatch(ACTION, /why: (?:shop\.error|made\.why)[ ,}]/, 'a sentence is carried on the address again');
  assert.match(WELCOME, /firstCardWhySentence\(card\.why\)/);
  assert.doesNotMatch(WELCOME, /\$\{card\.why\}|\{card\.why\}/, 'the welcome prints the address value');
});

test('11d · ship review 21 Nov — a failed re-read after the maker answered is said as a failed read, not "made, not live"', () => {
  const maker = ACTION.slice(ACTION.indexOf('async function makeFirstCard('), ACTION.indexOf('if (!id) return { ok: true, id: null, live: false, why: FIRST_CARD_NOT_LIVE };'));
  assert.ok(maker.length > 500, 'makeFirstCard could not be found');
  assert.match(maker, /const after = await findMade\(\);\s*\/\/[\s\S]{0,300}if \(after\.error\) \{[\s\S]{0,200}return \{ ok: true, id: null, live: false, why: FIRST_CARD_MADE_UNREAD \};/);
  // The welcome then sends them to their cards (the id is unknown), not to a new card.
  // 🔁 S10 (27 Nov walk): the cards' list is My Shop (`routes.vendorDashboard.services()`); the old address only forwards.
  assert.match(WELCOME, /card\.why === 'made-unread'\s*\?\s*routes\.vendorDashboard\.services\(\)/);
});

test('12 · Door A carries the first card through finalize — the claimed welcome never claims a card on a bare ?claimed=1 (20 Nov)', async () => {
  const sb = await import('./supplier-onboarding');
  const why = await import('./first-card-why');
  const CLAIM_ACTION = read('app/open-shop/claim-actions.ts');
  const FINALIZE = read('app/vendor/claim/[token]/finalize/page.tsx');
  const DOOR = read('app/open-shop/_components/claim-door.tsx');
  // Every state round-trips through the address; the reason rides as a KEY (never a sentence), the id only with a draft.
  const id = '0b7e6c1a-3f1e-4c2b-9d5a-1a2b3c4d5e6f';
  for (const state of ['live', 'skipped', 'draft', 'refused'] as const) {
    const path = sb.claimedWelcomePath({ state, why: state === 'draft' ? 'needs-cover' : state === 'refused' ? 'not-made' : null, id: state === 'draft' ? id : null });
    const q = Object.fromEntries(new URL(path, 'https://x.invalid').searchParams);
    assert.equal(q.claimed, '1');
    assert.equal(sb.firstCardStateFrom(q), state);
    assert.equal(sb.welcomeDoneRow(sb.firstCardStateFrom(q)), state === 'live' ? sb.TODAY_WELCOME_DONE.withCard : sb.TODAY_WELCOME_DONE.shopOnly);
    const back = sb.claimCardFrom(q);
    assert.equal(back?.id, state === 'draft' ? id : null);
    assert.equal(back?.why, state === 'draft' ? 'needs-cover' : state === 'refused' ? 'not-made' : null);
  }
  assert.equal(sb.claimedWelcomePath(null), sb.WELCOME_CLAIMED_PATH);
  assert.equal(sb.welcomeDoneRow(sb.firstCardStateFrom({ claimed: '1' })), sb.TODAY_WELCOME_DONE.shopOnly);
  // Anything off on the address is dropped — and a sentence never rides it (ship review 21 Nov).
  assert.equal(sb.claimCardFrom({ card: 'made' }), null);
  assert.equal(sb.claimCardFrom({ card: 'draft', card_id: '../x' })?.id, null);
  assert.equal(sb.claimCardFrom({ card: 'live', card_why: 'needs-cover' })?.why, null);
  assert.equal(sb.claimCardFrom({ card: 'draft', card_why: 'Free words from anybody.' })?.why, null);
  assert.doesNotMatch(sb.claimCardQuery({ state: 'draft', why: 'Free words from anybody.', id: null }), /card_why/);
  assert.ok(why.firstCardWhySentence('made-unread'), 'the lost-id key draws a sentence');
  // The finish asks the SHIPPED switch only on Approve, writes the reason as a key, and finalize passes the carry on.
  assert.match(CLAIM_ACTION, /const live = await putFirstCardLive\(firstId\);/);
  assert.match(CLAIM_ACTION, /why: firstCardWhyKey\(live\.why, 'draft'\), id: firstId \}/);
  assert.match(CLAIM_ACTION, /why: firstCardWhyKey\(makerSaidOfFirstCard, 'refused'\)/);
  assert.match(CLAIM_ACTION, /claimCardQuery\(\{ state: 'draft', why: 'made-unread', id: null \}\)/);
  assert.match(CLAIM_ACTION, /\(answers\.firstCard === 'skip' \|\| answers\.firstCard === 'approve'\)/);
  assert.match(FINALIZE, /const cardCarry = claimCardFrom\(search\);/);
  assert.match(FINALIZE, /: claimedWelcomePath\(cardCarry\),\s*\);/);
  assert.doesNotMatch(FINALIZE, /: WELCOME_CLAIMED_PATH,\s*\);/);
  // The welcome draws the sentence from the key, with the way to THAT card; refused is an alert.
  assert.match(WELCOME, /cardState === 'refused' \|\| \(cardState === 'draft' && \(cardNote\?\.id \|\| cardNote\?\.why\)\)/);
  assert.match(WELCOME, /firstCardWhySentence\(cardNote\?\.why\)/);
  assert.match(WELCOME, /href=\{cardNote\?\.id \? `\/vendor-dashboard\/services\/\$\{cardNote\.id\}` : routes\.vendorDashboard\.services\(\)\}/);
  // Five tabs (owner 1 Dec 2026): Today no longer mounts the welcome (setup is rows on the one list); the component file keeps its own pins.
  assert.doesNotMatch(TODAY, /claimCardFrom\(|cardNote=/, 'Today draws the claimed card note again');
  // P5's Cards row is never ticked — the cards are drafts until the switch says otherwise.
  assert.match(DOOR, /\$\{CLAIM_CARDS_MADE_AS\}`[^\n]*ok: false \}/);
  assert.match(sb.CLAIM_CARDS_MADE_AS, /^made when you open — Today says/);
});

test('14 · the ✓ survives only what is true now (20 Nov review)', async () => {
  const { confirmedCardState } = await import('./supplier-onboarding');
  // ?card=live is a claim on the address: it ticks only when a live card is read back now.
  assert.equal(confirmedCardState('live', true), 'live');
  assert.equal(confirmedCardState('live', false), null);
  for (const st of ['draft', 'refused', 'skipped'] as const) assert.equal(confirmedCardState(st, false), st);
  assert.equal(confirmedCardState(null, true), null);
  const reads = read('lib/supplier-today.server.ts');
  const live = reads.slice(reads.indexOf('export async function readHasLiveCard('));
  assert.match(live, /\.from\('vendor_services'\)[^;]*\.eq\('is_active', true\)/);
  assert.match(live, /if \(error\) \{[^}]*return false;/);
  // Five tabs (owner 1 Dec 2026): Today no longer mounts the welcome (setup is rows on the one list); the component file keeps its own pins.
  assert.doesNotMatch(TODAY, /readHasLiveCard\(|confirmedCardState\(/, 'Today reads the live-card tick again');
});

test('10 · Door C — coordination pre-picked in ONE dropdown, then "Invite shops you trust", "Trusted partners" everywhere', () => {
  // Coordination pre-picked: the service EARLIEST in COORDINATOR_TRADE_SERVICES (walk 22 Nov: tree order pre-picked
  // "Despedida"), ONE dropdown of the constant's leaves.
  assert.match(WIZARD, /import \{ COORDINATOR_TRADE_SERVICES, firstCoordinationPick \} from '@\/lib\/coordinator-trade'/);
  assert.match(WIZARD, /const pick = firstCoordinationPick\(coordinationLeaves\);\s*if \(coordinator && !service && pick\) \{\s*setService\(pick\.key\);/);
  const treeOrder = [
    { key: 'despedida_planner', label: 'Despedida' },
    { key: 'wedding_coordination', label: 'Wedding coordination' },
    { key: 'planner_coordinator', label: 'Coordinators & Planners' },
  ];
  assert.equal(firstCoordinationPick(treeOrder)?.key, 'planner_coordinator');
  assert.equal(firstCoordinationPick([{ key: 'despedida_planner' }])?.key, 'despedida_planner');
  assert.equal(firstCoordinationPick([{ key: 'florist' }]), null);
  assert.match(WIZARD, /<PickMenu\s+label="Your main coordination service"/);
  // The shop opens on the coordinator's own invite QR, then Done → the first card's landing.
  assert.match(WIZARD, /\{coordinating \? <input type="hidden" name="as" value="coordinator" \/> : null\}/);
  // EVERY way out goes through the invite — the session path, a refused card and the Email way's confirm link
  // (review 19 Nov: an Email-way coordinator never reached it).
  assert.match(ACTION, /const coordinating = formData\.get\('as'\) === 'coordinator';/);
  assert.match(ACTION, /const viaInvite = \(path: string\) => \(coordinating \? `\$\{INVITE_SHOPS_PATH\}\?next=\$\{encodeURIComponent\(path\)\}` : path\);/);
  // 🔁 2026-12-01: the confirm link and the last landing stop on the logo + cover screen first, then go via the invite.
  assert.match(ACTION, /: logoAndCoverPath\(viaInvite\(planOfferPath\(plan\)/);
  assert.equal((ACTION.match(/redirect\(viaInvite\(/g) ?? []).length, 2, 'every session-path card landing: the first card’s outcome and Edit');
  assert.equal((ACTION.match(/redirect\(logoAndCoverPath\(viaInvite\(/g) ?? []).length, 1, 'the rest: the logo + cover screen, then the invite');
  // PC4's drafted page left with the first card (owner 2026-12-01): Door C's page is made after opening, from Today.
  assert.doesNotMatch(WIZARD, /YOUR_PAGE_HEAD|APPROVE_PAGE/, 'the self-serve door drafts a page again');
  assert.match(read('app/vendor/claim/[token]/_components/claim-parts.tsx'), /You&rsquo;ll show on their page as a trusted partner\./);
  assert.match(read('app/vendor-dashboard/partnerships/page.tsx'), /title="Partnerships"/);
  const invite = read('app/open-shop/invite/page.tsx');
  assert.equal(INVITE_SHOPS_PATH, '/open-shop/invite');
  assert.equal(INVITE_SHOPS_LINE, 'Only invite those you trust.', 'the owner’s line, verbatim');
  assert.match(invite, /supplierInvitePath\(row\.business_slug\)/, 'the QR is not their own /i/<slug> link');
  assert.match(invite, /<QrCard\b/, 'not the shipped QR card (with Share)');
  assert.match(invite, /\{INVITE_SHOPS_LINE\}/);
  assert.match(invite, /shopConsolePath\(next\)/, 'Done must only ever land in the Shop console');
  // The blue invite door, then the self-serve door.
  const door = read('app/i/[slug]/page.tsx');
  assert.match(door, /<div data-supplier-look="">/);
  // "Trusted partners" — the tie and the shop-page section (the DB is unchanged; the BADGE "Trusted by" is another thing).
  assert.equal(TRUSTED_PARTNERS, 'Trusted partners');
  const shopPage = read('app/v/[slug]/page.tsx');
  assert.equal((shopPage.match(/^\s*Trusted partners\s*$/gm) ?? []).length, 2, 'the shop page section is not "Trusted partners"');
  for (const f of ['lib/supplier-invite.ts', 'app/vendor-dashboard/partnerships/page.tsx', 'app/vendor-dashboard/partnerships/actions.ts', 'app/vendor/claim/[token]/_components/claim-parts.tsx', 'app/i/[slug]/page.tsx']) {
    const code = read(f).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    assert.doesNotMatch(code, /preferred supplier/i, `${f} still says "preferred supplier"`);
    assert.doesNotMatch(code, /your Trusted by\b/, `${f} still says "your Trusted by"`);
  }
  // The two fixes: every /for-coordinators button carries ?as=coordinator; no invite perk promises the marketplace.
  // Main's 20 Nov page (batch A) has two start buttons, both `href={START}`; none opens the bare self-serve door.
  const fc = read('app/(shell)/for-coordinators/page.tsx');
  // Re-walk 24 Nov, fault 5: START is absolute (no 308 hop on coordinator.setnayan.com), built from the door map,
  // whose coordinator door still carries ?as=coordinator.
  assert.match(fc, /const START = onSiteHref\(doorOpenShopHref\('coordinator'\), siteOrigin\(\)\);/);
  assert.equal(doorOpenShopHref('coordinator'), '/open-shop?as=coordinator', 'the coordinator door lost ?as=coordinator');
  assert.equal((fc.match(/href=\{START\}/g) ?? []).length, 2, 'the hero and the close each open the coordinator door');
  assert.equal((fc.match(/href="\/open-shop[?"]/g) ?? []).length, 0, 'a /for-coordinators button opens /open-shop without ?as=coordinator');
  for (const f of ['app/vendor/claim/[token]/_components/claim-parts.tsx', 'app/vendor/claim/[token]/page.tsx']) {
    assert.doesNotMatch(read(f), /marketplace listing|Marketplace exposure/, `${f} still promises the marketplace`);
  }
});

test('13 · Door C makes no "goes live" promise; PC1 says Coordination is picked; the invite has Later (20 Nov)', async () => {
  const sb = await import('./supplier-onboarding');
  const INVITE = read('app/open-shop/invite/page.tsx');
  assert.doesNotMatch(WIZARD, /goes live when you open/);
  // 🔁 2026-12-01: the drafted page (PC4) left the door with the first card; the line stays the vocabulary's.
  assert.match(sb.PAGE_LINK_LINE, /once it’s live/);
  assert.match(WIZARD, /data-onboarding-coordination-picked=""[\s\S]{0,400}Coordination[\s\S]{0,400}Picked/);
  assert.match(INVITE, /label="Later" href=\{done\}/);
  assert.match(INVITE, /label="Done" href=\{done\}/);
  // PC7 (owner 20 Nov): the /i door names the inviter's main service, by its admin-managed name.
  assert.match(read('lib/supplier-invite.server.ts'), /\.select\('vendor_profile_id, business_name, business_slug, logo_url, services'\)/);
  assert.match(read('app/i/[slug]/page.tsx'), /serviceLabelOf\(await readServiceLabels\(\), inviter\.mainService\)/);
  assert.match(read('app/vendor/claim/[token]/_components/claim-parts.tsx'), /data-supplier-invite-category="">  · \{category\}|data-supplier-invite-category=""> · \{category\}/);
});
