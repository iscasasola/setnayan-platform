import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from './strip-comments';
import { papersDueIn } from './papers-due';
import { PAPERS_LAPSED_AUDIT_ACTION } from './papers-lapse';
import { BADGE_REMINDER_STAGES, hasVerifiedBadge, renewalOpenOn } from './verified-badge';
import { MAX_TRIES } from './paper-intake-shared';
import * as R from './papers-renewal';
import {
  FREE_UNVERIFIED,
  RENEWED_NEWS,
  RENEWING_COUPLE_LINE,
  RENEWING_COUPLE_MARK,
  adminPaperLines,
  adminPapersSummary,
  coupleShopRenewing,
  freeUnverifiedLines,
  lapsedDetail,
  nextRenewalLine,
  paperStanding,
  planBackAtRenewal,
  planHoldAtLapse,
  renewalBucket,
  renewalButtonLabel,
  renewalCountLine,
  renewalNotice,
  renewalPageCard,
  renewalReadyToSend,
  renewalStage,
  renewedNotice,
  seedRenewalDraft,
} from './papers-renewal';

/**
 * 📄 PAPERS RENEWAL — the approved design `Setnayan-specs/prototypes/supplier_papers_renewal_2026-11-14_fable.html`
 * and its four ruled picks (DECISION_LOG 2026-11-14 "the seven open questions ruled: Fable's picks taken"). One test
 * per rule; the wiring tests read the source the rule lives in.
 */

const WEB = join(new URL('.', import.meta.url).pathname, '..');
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const DUE = papersDueIn(2027); // the END of 30 March 2027, Manila
const verified = { verified: true, dueAt: DUE, lapsedAt: null };
const at = (iso: string) => new Date(iso);

/* ── §1 · the reminders on Today ──────────────────────────────────────────── */

test('§1 · 60 and 30 days are a to-do (Not now); 7 days is a live band, warning, with no close word', () => {
  const sixty = renewalNotice(verified, at('2027-01-29T09:00:00+08:00'))!;
  assert.equal(sixty.kind, 'todo');
  assert.equal(sixty.closable, true);
  assert.equal(sixty.title, 'Your Verified badge is up for renewal on 30 March');
  assert.match(sixty.detail[0]!, /^In 60 days your Verified badge needs your current papers — including this year’s Mayor’s Permit\. Your shop stays listed and couples can still book you\.$/);
  assert.deepEqual(sixty.action, { label: 'Renew my papers', href: '/vendor-dashboard/profile#docs' });

  const thirty = renewalNotice(verified, at('2027-02-28T09:00:00+08:00'))!;
  assert.equal(thirty.kind, 'todo');
  assert.equal(thirty.title, '30 days left to renew your papers — due 30 March');

  const week = renewalNotice(verified, at('2027-03-23T09:00:00+08:00'))!;
  assert.equal(week.kind, 'live');
  assert.equal(week.tone, 'warning');
  assert.equal(week.closable, false, 'missing it affects couples, so it has no close word');
  assert.equal(week.title, '7 days left — renew your papers by 30 March');

  // A closer stage asks again: the key carries the stage.
  assert.notEqual(sixty.key, thirty.key);
  assert.equal(renewalNotice(verified, at('2027-01-28T09:00:00+08:00')), null, 'more than 60 days out: nothing');
  assert.equal(renewalNotice(verified, at('2027-03-30T20:00:00+08:00'))!.title, '1 day left — renew your papers by 30 March');
});

test('§1 · a shop never verified, or with no renewal day, has no reminder at all', () => {
  assert.equal(renewalNotice({ verified: false, dueAt: DUE, lapsedAt: null }, at('2027-03-24T00:00:00+08:00')), null);
  assert.equal(renewalNotice({ verified: true, dueAt: null, lapsedAt: null }, at('2027-03-24T00:00:00+08:00')), null);
});

/* ── §2 · the day after 30 March ──────────────────────────────────────────── */

test('§2 · the day after: a live band, problem tone, no close word, with this shop’s own numbers behind the ⓘ', () => {
  const band = renewalNotice({ ...verified, lapsedAt: '2027-03-31T00:05:00+08:00' }, at('2027-03-31T09:00:00+08:00'), { bookings: 4, asksBefore: 1 })!;
  assert.equal(band.kind, 'live');
  assert.equal(band.tone, 'problem');
  assert.equal(band.closable, false);
  assert.equal(band.title, 'New couples can’t find you — your papers weren’t renewed by 30 March');
  assert.deepEqual(band.detail, [
    'Since 31 March your shop is Free · Unverified. Your 4 bookings carry on as normal — chat, payments, schedule, the Event Hub.',
    'You can still answer the 1 ask that came in before 31 March.',
    'You’re out of Find and Discover, so new couples can’t find you.',
    'Send this year’s papers and it all comes back once they’re checked.',
  ]);
});

test('§2 · an unread count is said without a number — never as zero', () => {
  const lines = lapsedDetail('31 March', { bookings: null, asksBefore: null });
  assert.match(lines[0]!, /Your bookings carry on as normal/);
  assert.ok(!lines.join(' ').match(/\b0 bookings\b/));
});

test('§2 · the words follow the date, not the job: past 30 March reads lapsed before the daily pass stamps it', () => {
  assert.equal(renewalStage(verified, at('2027-03-31T00:00:01+08:00'))?.stage, 'lapsed');
  assert.equal(renewalStage(verified, at('2027-03-30T23:59:00+08:00'))?.stage, 'week');
});

test('§2 · no renewal line says a lapsed shop “can’t be booked” — it can, through its own website (15 Nov ruling)', () => {
  const words = [
    ...(['2027-01-29', '2027-02-28', '2027-03-23'] as const).flatMap((d) => {
      const n = renewalNotice(verified, at(`${d}T00:00:00+08:00`))!;
      return [n.title, ...n.detail];
    }),
    ...renewalNotice({ ...verified, lapsedAt: '2027-03-31T00:00:00+08:00' }, at('2027-04-01T00:00:00+08:00'))!.detail,
    FREE_UNVERIFIED.title,
    FREE_UNVERIFIED.sub,
    ...freeUnverifiedLines(3).map((l) => l.text),
    RENEWING_COUPLE_LINE,
    RENEWING_COUPLE_MARK,
  ].join(' \n ');
  assert.doesNotMatch(words, /can[’']t (book|take new bookings)|bookings are paused|can[’']t send you a booking/i);
});

/* ── Ruling (1) · the badge stays until the END of 30 March ───────────────── */

test('ruling 1 · on 1 January (the permit’s printed end) the badge is on and nothing reads “lapsed”', () => {
  const jan1 = at('2027-01-01T00:00:01+08:00');
  assert.equal(hasVerifiedBadge({ verification_state: 'verified', next_renewal_due_at: DUE }, jan1), true);
  assert.equal(renewalStage(verified, jan1), null);
  assert.equal(renewalBucket({ verification_state: 'verified', next_renewal_due_at: DUE }, jan1), null);
});

/* ── Ruling (2) · a paid plan's unused days WAIT ─────────────────────────── */

test('ruling 2 · the lapse holds a paid plan with its days left; the free “verified” plan simply drops', () => {
  const now = at('2027-03-31T00:05:00+08:00');
  assert.deepEqual(planHoldAtLapse({ tier_state: 'verified' }, now), { kind: 'free_drop' });
  assert.deepEqual(planHoldAtLapse({ tier_state: 'free' }, now), { kind: 'none' });
  const pro = planHoldAtLapse({ tier_state: 'pro', tier_expires_at: '2027-04-10T00:05:00+08:00' }, now);
  assert.deepEqual(pro, { kind: 'hold', tier: 'pro', heldMs: 10 * 86_400_000 });
  assert.deepEqual(planHoldAtLapse({ tier_state: 'enterprise', tier_expires_at: null }, now), { kind: 'hold', tier: 'enterprise', heldMs: null });
  assert.deepEqual(planHoldAtLapse({ tier_state: 'pro', tier_expires_at: '2027-03-01T00:00:00Z' }, now), { kind: 'none' }, 'a plan already over has nothing to hold');
});

test('ruling 2 · on renewal the held plan comes back with the same days, counted from the approval', () => {
  const renewedAt = at('2027-05-01T10:00:00+08:00');
  assert.deepEqual(planBackAtRenewal({ tier: 'pro', held_ms: 10 * 86_400_000 }, renewedAt), {
    tier_state: 'pro',
    tier_expires_at: new Date(renewedAt.getTime() + 10 * 86_400_000).toISOString(),
  });
  assert.deepEqual(planBackAtRenewal({ tier: 'solo', held_ms: null }, renewedAt), { tier_state: 'solo', tier_expires_at: null });
  assert.equal(planBackAtRenewal({ tier: 'verified', held_ms: 5 }, renewedAt), null, 'only a paid plan is held');
  assert.equal(planBackAtRenewal(null, renewedAt), null);
});

test('ruling 2 · wiring: the lapse writes the hold into its audit row; the approval reads it back', () => {
  const lapse = code('lib/papers-lapse.server.ts');
  assert.match(lapse, /const plan = planHoldAtLapse\(row, now\)/);
  // The hold (free plan, clock stopped) is written in SQL by stamp_papers_lapse, handed plan.kind.
  assert.match(lapse, /p_plan: plan\.kind/);
  // 💸 The hold is written INSIDE stamp_papers_lapse, in the drop's own transaction — never by a second call that
  // could fail after the drop committed (tests/db/papers-lapse-drops-the-plan.db.test.ts proves the row lands).
  assert.ok(!/admin_audit_log/.test(lapse), 'the lapse writes its audit row in a separate call again');
  const sql = readFileSync(join(WEB, '..', '..', 'supabase', 'migrations', '20271354465843_papers_lapse_drops_the_plan_deliberately.sql'), 'utf8');
  assert.ok(sql.includes(`'${PAPERS_LAPSED_AUDIT_ACTION}'`), 'the SQL hold row is written under a different action than renewal reads');
  assert.match(sql, /'held_tier', v_row\.tier_state/);
  assert.match(sql, /'held_ms', v_held_ms/);
  const engine = code('lib/verification-decision.server.ts');
  const approve = engine.slice(engine.indexOf("case 'approved':"), engine.indexOf("case 'rejected':"));
  assert.match(approve, /await heldPlanBack\(admin, vendor\.vendor_profile_id, new Date\(now\)\)/);
  assert.match(engine, /\.eq\('action', PAPERS_LAPSED_AUDIT_ACTION\)/);
});

/* ── Ruling (3) · couples who already booked are NOT told ────────────────── */

test('ruling 3 · the lapse tells the shop and nobody else — one notification, to the shop’s own account', () => {
  const lapse = code('lib/papers-lapse.server.ts');
  assert.equal((lapse.match(/emitNotification\(/g) ?? []).length, 1);
  assert.match(lapse, /emitNotification\(\{\s*userId: row\.user_id,/);
  assert.doesNotMatch(lapse, /event_vendors|event_members|couple/i, 'the lapse reads the couples who booked — it must not tell them');
});

/* ── Ruling (4) · the couple's reason line ────────────────────────────────── */

test('ruling 4 · a lapsed shop that WAS verified reads the renewing words; a never-verified shop keeps its own', () => {
  assert.equal(RENEWING_COUPLE_MARK, 'Renewing their papers with Setnayan');
  assert.match(RENEWING_COUPLE_LINE, /^This supplier is renewing their papers with Setnayan\./);
  assert.equal(coupleShopRenewing({ verification_state: 'verified', papers_current: false }), true);
  assert.equal(coupleShopRenewing({ verification_state: 'verified', papers_current: true }), false);
  assert.equal(coupleShopRenewing({ verification_state: 'unverified', papers_current: false }), false);
  assert.equal(coupleShopRenewing({ verification_state: 'verified' }), false, 'an unread column is not a lapse');
  const notice = code('app/v/[slug]/_components/not-yet-verified-notice.tsx');
  assert.match(notice, /renewing \? RENEWING_COUPLE_MARK : NOT_YET_VERIFIED_LINE/);
  const page = code('app/v/[slug]/page.tsx');
  assert.match(page, /const renewing = coupleShopRenewing\(vendor\);/);
  // §4 was "the calm page, no hero"; v16 S6 gave every shop the one look, so a lapsed shop now shuts the CONTENT gate.
  assert.match(page, /const isVerifiedShop = \(vendor\.verification_state === 'verified' && !renewing\) \|\| isDemoVendor \|\| teamPreview !== null;/, '§4: a lapsed shop reads as not checked');
  assert.match(page, /verifiedLine=\{vendor\.verification_state === 'verified' && !renewing \? /, '§4: no Verified line on a lapsed shop');
  assert.match(page, /vendor\.verification_state === 'verified' && !renewing \? \(/, '§4: no badge on a lapsed shop');
  assert.match(page, /<NotYetVerifiedNotice renewing=\{renewing\} \/>/);
  assert.match(page, /papers_current,/, 'the page must select papers_current');
});

/* ── Ruling (2) + (1) on the shop page · DECISION_LOG 2026-11-16 "PAPERS RENEWAL (#7875)" ─────────────────────────
   (2) a lapsed shop’s page says "Renewing their papers with Setnayan" ALONE — no extra "not yet verified" line.
   (1) + §4: and it wears no Verified badge anywhere. The CONTENT gate (`isVerifiedShop`) is shut for it, so a marking
   gated on `!isVerifiedShop` alone would stamp a renewing shop "Not yet verified". */

test('ruling 2 · no "not yet verified" marking on the shop page is gated on !isVerifiedShop alone', () => {
  const page = code('app/v/[slug]/page.tsx');
  // The gate a marking sits behind: the nearest `{` before it with no brace in between.
  const gateOf = (at: number): string => /\{([^{}]*)$/.exec(page.slice(Math.max(0, at - 400), at))?.[1] ?? '';
  const spared = (gate: string): boolean =>
    /\bnotVerified \?/.test(gate) || (/\bisVerifiedShop\b/.test(gate) && /\brenewing\b/.test(gate));
  // Every tag drawn on the page (each opens the "Setnayan has not checked it yet" sheet) …
  const tags = [...page.matchAll(/<NotYetVerifiedTag\b/g)].map((m) => m.index!);
  assert.ok(tags.length >= 5, `the page draws ${tags.length} tags — the scan lost them`);
  for (const at of tags) {
    assert.ok(spared(gateOf(at)), `a NotYetVerifiedTag is drawn for a renewing shop, behind: {${gateOf(at).trim().slice(0, 80)}`);
  }
  // … and every marking that is not a tag of its own.
  for (const mark of ['data-shop-not-verified-slot=""', 'data-shop-footer-not-verified=""', 'data-shop-what-verified-adds=""']) {
    const at = page.indexOf(mark);
    assert.ok(at > 0, `${mark} left the page`);
    assert.ok(spared(gateOf(at)), `${mark} is drawn for a renewing shop`);
  }
  // The stamps on the cards and photos, the notes and the quote line ride the `notVerified` prop.
  const props = [...page.matchAll(/\bnotVerified=\{([^{}]*)\}/g)].map((m) => m[1]!);
  assert.ok(props.length >= 3, `the page hands notVerified down ${props.length} times — the scan lost them`);
  for (const value of props) {
    assert.ok(
      value === 'notVerified' || (/!isVerifiedShop\b/.test(value) && /&& !renewing\b/.test(value)),
      `notVerified={${value}} stamps a renewing shop`,
    );
  }
  assert.doesNotMatch(page, /notVerified=\{!isVerifiedShop\}/);
  // The band is the ONE line a renewing shop keeps, and it says the renewing words.
  assert.match(page, /\{!isVerifiedShop \? \(\s*<div className="pt-6" data-shop-not-verified-band="">\s*<NotYetVerifiedNotice renewing=\{renewing\} \/>/);
  // The side card and the quote: the renewing mark INSTEAD of the "Papers not checked by Setnayan" list.
  assert.match(page, /<ShopSideCard[\s\S]{0,700}renewing=\{renewing\}\s*\/>/);
  assert.match(page, /notVerified=\{!isVerifiedShop && !renewing\}\s*renewing=\{renewing\}/);
  const side = code('app/v/[slug]/_components/shop-side-card.tsx');
  assert.match(side, /\) : renewing \? \(\s*<p[^>]*data-side-card-renewing="">\s*\{RENEWING_COUPLE_MARK\}\s*<\/p>\s*\) : \(\s*<div data-side-card-not-verified="">/);
  const quote = code('app/v/[slug]/_components/shop-quote.tsx');
  assert.match(quote, /\{renewing \? \(\s*<p[^>]*data-quote-tray-renewing="">\s*\{RENEWING_COUPLE_MARK\}\s*<\/p>\s*\) : notVerified \? \(/);
  assert.match(code('app/v/[slug]/_components/services-gallery.tsx'), /<QuoteTray [\s\S]{0,200}notVerified=\{notVerified\} renewing=\{renewing\} \/>/);
});

test('ruling 1 · no Verified badge on the shop page reads raw verification_state without !renewing', () => {
  const page = code('app/v/[slug]/page.tsx');
  // `renewing` is read before the first badge read, so no badge can be computed without it.
  const decl = page.indexOf('const renewing = coupleShopRenewing(vendor);');
  assert.ok(decl > 0 && decl < page.indexOf('readShopSeals('), 'renewing is read after the seals');
  assert.equal(page.split('const renewing = ').length - 1, 1, 'renewing is declared twice');
  // The top bar’s blue check · the card medals · the Awards row · the seals engine.
  assert.match(page, /<ShopTopBar[\s\S]{0,900}\bverified=\{vendor\.verification_state === 'verified' && !renewing\}/);
  assert.match(page, /const shopVerified = vendor\.verification_state === 'verified' && !renewing;/);
  assert.match(page, /const awardsView = publicBadgeView\(\{\s*verified: vendor\.verification_state === 'verified' && !renewing,/);
  const sealReads = page.match(/readShopSeals\([^()]*\)/g) ?? [];
  assert.equal(sealReads.length, 2, `the page reads the seals ${sealReads.length} times`);
  for (const read of sealReads) {
    assert.match(read, /, (shopVerified|vendor\.verification_state === 'verified' && !renewing)\)$/, `${read} hands the seals a raw verified`);
  }
  // None of them is left on the raw paper state.
  assert.doesNotMatch(page, /\bverified=\{vendor\.verification_state === 'verified'\}/, 'a verified= prop reads raw verification_state');
  assert.doesNotMatch(page, /shopVerified = vendor\.verification_state === 'verified';/);
  assert.doesNotMatch(page, /publicBadgeView\(\{\s*verified: vendor\.verification_state === 'verified',/);
  // The Awards row’s Verified award and the side card’s Verified line (already §4).
  assert.match(page, /\{vendor\.verification_state === 'verified' && !renewing \? \(/);
  assert.match(page, /verifiedLine=\{vendor\.verification_state === 'verified' && !renewing \? /);
});

/* ── §3 · the renewal draft keeps what is still good ──────────────────────── */

const read = (registry: string, expirationDate: string | null, registrationNumber = 'X1') => ({
  r2_key: `k/${registry}`,
  attempts: 1,
  sig: 'sealed',
  evidence: { model: { registry, expirationDate, registrationNumber }, qrTexts: [], read_at: '2026-11-14T00:00:00Z' },
});

test('§3 · last year’s DTI and BIR are kept (sealed read and all); the ended permit leaves only its end date', () => {
  const seed = seedRenewalDraft(
    {
      dti_certificate: read('dti', '2031-03-04', '3456789'),
      bir_2303: read('bir', null, '123-456-789-000'),
      mayors_permit: read('lgu', '2026-12-31', '2026-04417'),
      social_media: { url: 'x' },
    },
    '2027-03-31',
    'app-1',
  );
  assert.deepEqual((seed.dti_certificate as { renewal: unknown }).renewal, { kept_from: 'app-1' });
  assert.equal((seed.dti_certificate as { sig: string }).sig, 'sealed', 'the seal travels with the read');
  assert.deepEqual((seed.bir_2303 as { renewal: unknown }).renewal, { kept_from: 'app-1' });
  assert.deepEqual(seed.mayors_permit, { attempts: 0, renewal: { ended_on: '2026-12-31' } });
  assert.deepEqual(seed.social_media, { url: 'x' });
});

test('§3 · a DTI that ran out, or a paper typed by hand, is asked for again', () => {
  const seed = seedRenewalDraft(
    { dti_certificate: read('dti', '2027-01-15'), bir_2303: { ...read('bir', null), manual: true } },
    '2027-03-31',
    'app-1',
  );
  assert.deepEqual(seed.dti_certificate, { attempts: 0, renewal: { ended_on: '2027-01-15' } });
  assert.equal((seed.bir_2303 as { r2_key?: string }).r2_key, undefined);
});

test('§3 · the rows, the count and the one-tap button say what the drawing says', () => {
  const seed = seedRenewalDraft(
    { dti_certificate: read('dti', '2031-03-04'), bir_2303: read('bir', null), mayors_permit: read('lgu', '2026-12-31') },
    '2027-03-31',
    'app-1',
  );
  const st = (['dti_certificate', 'bir_2303', 'mayors_permit'] as const).map((k) => paperStanding(k, seed[k], true));
  assert.deepEqual(st.map((s) => s?.line), ['Still good · valid until 4 Mar 2031', 'Still good · no end date', 'Ended 31 Dec 2026 — upload this year’s']);
  assert.equal(renewalCountLine(st), '2 of 3 still good');
  assert.equal(renewalButtonLabel(['mayors_permit']), 'Upload this year’s permit');
  // The new permit lands: read ✓ with its number.
  const fresh = { ...read('lgu', '2027-12-31', '2027-03158'), renewal: { ended_on: '2026-12-31' } };
  assert.equal(paperStanding('mayors_permit', fresh, true)?.line, 'Read ✓ · 2027-03158 · valid until 31 Dec 2027');
  assert.equal(renewalCountLine([st[0]!, st[1]!, paperStanding('mayors_permit', fresh, true)]), '3 of 3');
  assert.equal(paperStanding('mayors_permit', fresh, false), null, 'outside a renewal the row is drawn as it always was');
});

test('§3 → §6 · one tap: the page presses Submit itself only when all three are in and read clean', () => {
  const kept = { ...read('dti', '2031-03-04'), renewal: { kept_from: 'a' } };
  assert.equal(renewalReadyToSend([kept, read('bir', null), read('lgu', '2027-12-31')]), true);
  assert.equal(renewalReadyToSend([kept, read('bir', null), { attempts: 0, renewal: { ended_on: '2026-12-31' } }]), false);
  assert.equal(renewalReadyToSend([kept, read('bir', null), { ...read('lgu', '2027-12-31'), manual: true }]), false, 'a typed paper goes to a person');
  const place = code('app/vendor-dashboard/shop/_components/paper-upload-place.tsx');
  assert.match(place, /if \(!ready \|\| !uploadedHere\.current\) return;/, 'never on a page load — only after an upload made here');
  assert.match(place, /await submitInlineForReview\(null, new FormData\(\)\)/, 'the same Submit, never a second door');
});

test('§3 · wiring: an approved shop’s renewal draft is seeded from its approved papers', () => {
  const actions = code('app/vendor-dashboard/shop/inline-docs-actions.ts');
  assert.match(actions, /seedRenewalDraft\(app\.doc_uploads as Record<string, unknown> \| null, manilaDateKey\(new Date\(\)\), app\.application_id\)/);
});

/* ── §3 · §6 · the verification page's state card ─────────────────────────── */

test('§3 · §6 · the state card: Free · Unverified, then waiting on a person, then verified again', () => {
  const facts = { verified: true, dueAt: DUE, lapsedAt: '2027-03-31T00:00:00+08:00', lastVerifiedAt: '2026-11-14T00:00:00Z', renewed: false, bookings: 4 };
  const apr = at('2027-04-02T00:00:00+08:00');
  assert.equal(renewalPageCard(facts, false, apr), 'free_unverified');
  assert.equal(renewalPageCard(facts, true, apr), 'waiting');
  const back = { verified: true, dueAt: papersDueIn(2028), lapsedAt: null, lastVerifiedAt: '2027-04-03T00:00:00+08:00', renewed: true, bookings: null };
  assert.equal(renewalPageCard(back, false, at('2027-04-04T00:00:00+08:00')), 'verified_again');
  assert.equal(renewalPageCard(back, false, at('2027-05-04T00:00:00+08:00')), null, 'two weeks on, the page is as it always was');
  assert.equal(nextRenewalLine(papersDueIn(2028)), 'Next renewal: 30 March 2028.');
  assert.deepEqual(freeUnverifiedLines(4).map((l) => l.text), [
    'Your 4 bookings carry on',
    'Couples can still message you',
    'You’re out of Find and Discover for now',
    'Your plan is Free until you’re verified again',
  ]);
});

/* ── §6 · restored ────────────────────────────────────────────────────────── */

test('§6 · a clean renewal earns ONE news line (Got it), keyed by the new renewal day', () => {
  const n = renewedNotice({ renewedAt: '2027-04-03T00:00:00+08:00', nextDueAt: papersDueIn(2028), verified: true, lapsedAt: null }, at('2027-04-03T09:00:00+08:00'))!;
  assert.equal(n.kind, 'news');
  assert.equal(n.title, RENEWED_NEWS.title);
  assert.equal(n.key, `papers-renewed:${papersDueIn(2028)}`);
  assert.equal(renewedNotice({ renewedAt: '2027-04-03T00:00:00+08:00', nextDueAt: papersDueIn(2028), verified: true, lapsedAt: '2027-04-04T00:00:00Z' }, at('2027-04-05T00:00:00Z')), null);
});

/* ── Today wiring ─────────────────────────────────────────────────────────── */

test('Today: the renewal is the notice at the top — the old “Business permit expires” row is gone', () => {
  const page = code('app/vendor-dashboard/page.tsx');
  assert.match(page, /<PapersRenewalLine supabase=\{supabase\} vendorProfileId=\{vendorProfileId\} \/>/);
  const today = code('lib/supplier-today.ts') + code('lib/supplier-today-view.ts');
  assert.doesNotMatch(today, /permitNeed|Business permit expires/);
  const line = code('app/vendor-dashboard/_components/papers-renewal-line.tsx');
  assert.match(line, /<Notice/, 'the renewal goes through the one notice system');
});

/* ── §5 · the admin's view ────────────────────────────────────────────────── */

test('§5 · the Renewals chips: Free · Unverified, Due in 7 days, Renewed', () => {
  const now = at('2027-03-24T00:00:00+08:00');
  assert.equal(renewalBucket({ verification_state: 'verified', next_renewal_due_at: DUE, papers_lapsed_at: '2027-03-31T00:00:00Z' }, now), 'lapsed');
  assert.equal(renewalBucket({ verification_state: 'verified', next_renewal_due_at: DUE }, now), 'due_week');
  assert.equal(
    renewalBucket({ verification_state: 'verified', next_renewal_due_at: papersDueIn(2028), last_verified_at: '2027-03-02T00:00:00+08:00', renewed: true }, at('2027-03-10T00:00:00+08:00')),
    'renewed',
  );
  assert.equal(renewalBucket({ verification_state: 'unverified', next_renewal_due_at: DUE }, now), null);
  const lines = adminPaperLines(
    { dti_certificate: read('dti', '2031-03-04', '3456789'), bir_2303: read('bir', null, '123-456-789-000'), mayors_permit: read('lgu', '2026-12-31', '2026-04417') },
    '2027-03-31',
  );
  assert.deepEqual(lines.map((l) => `${l.tag} ${l.text}`), [
    'Read DTI 3456789 · valid until 4 Mar 2031',
    'Read BIR 2303 123-456-789-000 · no end date',
    'Ended Business Permit 2026-04417 · ended 31 Dec 2026',
  ]);
  assert.equal(adminPapersSummary(lines), 'DTI ✓ · BIR ✓ · Permit ended 31 Dec 2026');
});

test('§5 · nothing in the admin view changes a shop — no write, no “let it through” button', () => {
  const admin = code('lib/papers-renewal-admin.server.ts') + code('app/admin/accounts/_surfaces/renewals-list.tsx');
  assert.doesNotMatch(admin, /\.update\(|\.insert\(|\.upsert\(|\.delete\(|'use server'/);
});

// ── FIX-FIRST round (controller audit 16 Nov) ───────────────────────────────────────────────────────────────────────

test('the reminder windows are READ off BADGE_REMINDER_STAGES, never typed twice', () => {
  assert.equal(R.RENEWAL_SIXTY_DAYS, BADGE_REMINDER_STAGES[0]);
  assert.equal(R.RENEWAL_WEEK_DAYS, BADGE_REMINDER_STAGES[BADGE_REMINDER_STAGES.length - 1]);
  assert.equal(R.RENEWAL_BUCKET_LABEL.due_week, `Due in ${R.RENEWAL_WEEK_DAYS} days`);
  const src = stripComments(readFileSync(join(__dirname, 'papers-renewal.ts'), 'utf8'));
  assert.doesNotMatch(src, /daysLeft <= (7|30|60)\b/, 'a window is typed again instead of read');
  const admin = stripComments(readFileSync(join(__dirname, 'papers-renewal-admin.server.ts'), 'utf8'));
  assert.doesNotMatch(admin, /\b(7|14) \* 86_400_000/, 'the admin list types its windows again');
  assert.match(admin, /\(RENEWAL_WEEK_DAYS \+ 1\) \* 86_400_000/); // +1: the band counts Manila calendar days
  assert.match(admin, /RENEWED_NEWS_DAYS \* 86_400_000/);
});

test('a renewal draft never invents a permit end date — "End date not on file"', () => {
  const seeded = R.seedRenewalDraft({ mayors_permit: { manual: true, r2_key: 'k' } }, '2027-03-31', 'app1');
  assert.deepEqual((seeded.mayors_permit as { renewal?: unknown }).renewal, { ended_on: null });
  assert.equal(R.paperStanding('mayors_permit', seeded.mayors_permit, true)?.line, 'End date not on file — upload this year’s');
  assert.ok(!JSON.stringify(seeded).includes('-12-31'), 'a 31 December was made up');
  // The admin's line says the same, never "ended last year".
  const lines = R.adminPaperLines({ mayors_permit: { r2_key: 'k', evidence: { model: { expirationDate: null } } } }, '2027-03-31');
  assert.equal(lines[2]!.text, 'Business Permit · end date not on file');
  assert.equal(R.adminPapersSummary(lines).split(' · ')[2], 'Permit end date not on file');
});

test('"Waiting" says what really happened: unreadable only for papers typed by hand', () => {
  assert.doesNotMatch(R.renewalWaitingBody([]), /couldn’t read|tries/);
  assert.doesNotMatch(R.renewalWaitingBody(null), /couldn’t read|tries/);
  assert.equal(
    R.renewalWaitingBody(['mayors_permit']),
    `We couldn’t read your permit after ${MAX_TRIES} tries, so a person will compare what you typed by hand.`,
  );
  assert.match(R.renewalWaitingBody(['dti_certificate', 'mayors_permit']), /your DTI or SEC paper and permit after/);
  assert.deepEqual(R.handTypedSlots({ mayors_permit: { manual: true }, bir_2303: { manual: false }, extra: { manual: true } }), ['mayors_permit']);
  assert.deepEqual(R.handTypedSlots(null), []);
});

test('a PAID plan comes from the one tier ladder, not a typed set', () => {
  const src = stripComments(readFileSync(join(__dirname, 'papers-renewal.ts'), 'utf8'));
  assert.doesNotMatch(src, /new Set\(\['solo'/, 'the paid plans are typed again');
  assert.match(src, /isTierAtLeast\(tier, 'solo'\)/);
  assert.equal(R.planHoldAtLapse({ tier_state: 'pro', tier_expires_at: null }, new Date()).kind, 'hold');
  assert.equal(R.planHoldAtLapse({ tier_state: 'free' }, new Date()).kind, 'none');
  assert.equal(R.planBackAtRenewal({ tier: 'verified', held_ms: 5 }, new Date()), null);
});

test('the admin list says "couldn’t load" on a failed applications read and "200+" past its cap', () => {
  const admin = stripComments(readFileSync(join(__dirname, 'papers-renewal-admin.server.ts'), 'utf8'));
  assert.match(admin, /if \(apps\.error\) \{[^}]{0,400}return null;/, 'a failed applications read is drawn as Renewed · 0');
  assert.match(admin, /\.limit\(RENEWALS_LIST_CAP \+ 1\)/);
  assert.doesNotMatch(admin, /\.limit\(200\)/);
  const list = stripComments(readFileSync(join(__dirname, '../app/admin/accounts/_surfaces/renewals-list.tsx'), 'utf8'));
  assert.match(list, /list\?\.more \? `\$\{formatCount\(count\(b\)\)\}\+`/);
});

test('Today and the admin fold carry the REAL asks from before; the fold has the drawn two doors', () => {
  const line = stripComments(readFileSync(join(__dirname, '../app/vendor-dashboard/_components/papers-renewal-line.tsx'), 'utf8'));
  assert.match(line, /asksBefore: view\.asksBefore \?\? null,/);
  assert.doesNotMatch(line, /asksBefore: null,/);
  const server = stripComments(readFileSync(join(__dirname, 'papers-renewal.server.ts'), 'utf8'));
  assert.match(server, /\.eq\('lock_request_state', 'pending'\)\s*\.lt\('lock_requested_at', before\)/);
  const fold = stripComments(readFileSync(join(__dirname, '../app/admin/vendors/[vendorProfileId]/_components/renewal-record.tsx'), 'utf8'));
  assert.match(fold, /\['Asks from before', asks\]/);
  assert.match(fold, /label="Open the papers"/);
  assert.match(fold, /label="Message the shop" href=\{`mailto:\$\{record\.contactEmail\}`\}/);
});

/* ── The renewal can be sent, and is asked for once ───────────────────────── */

test('the reminder and the upload place it opens count the same days, at any hour', () => {
  for (const [day, open] of [['2027-01-28', false], ['2027-01-29', true], ['2027-03-29', true], ['2027-03-30', true], ['2027-03-31', true]] as const) {
    for (const hour of ['00:01', '09:00', '23:58']) {
      const now = at(`${day}T${hour}:00+08:00`);
      assert.equal(renewalOpenOn(verified, now), open, `${day} ${hour}: upload`);
      assert.equal(renewalNotice(verified, now) !== null, open, `${day} ${hour}: reminder`);
    }
  }
  assert.equal(renewalOpenOn({ verified: true, dueAt: null }, at('2027-02-10T09:00:00+08:00')), false);
});

test('the page, the upload and the counts ask the one rule, and a day not read claims nothing', () => {
  const actions = code('app/vendor-dashboard/shop/inline-docs-actions.ts');
  const details = code('app/vendor-dashboard/profile/details-data.ts');
  for (const [name, src] of [['actions', actions], ['details', details]] as const) {
    assert.match(src, /renewalOpenOn\(/, name);
    assert.doesNotMatch(src, /renewalUploadOpen|BADGE_REMINDER/, `${name}: a second count`);
  }
  const load = actions.slice(actions.indexOf('export async function loadInlineDocs'), actions.indexOf('async function renewalIsOpen'));
  assert.ok(load.indexOf('renewalIsOpen(') < load.indexOf('LOCKED_STATUSES.has('), 'approved papers are locked before the renewal is asked for');
  assert.match(load, /if \(renewal === null\) throw/);
  assert.match(actions, /if \(renewal === null\) return \{ ok: false, error: PAPERS_NOT_READ \}/);
  assert.match(details, /app\?\.status === 'approved' && renewal === null\) verifyMeasured = false/);
  assert.equal((actions.match(/renewalSeedOf\(app\)/g) ?? []).length, 2, 'the page and the draft start from the same papers');
  const section = code('app/vendor-dashboard/shop/_components/verify-section.tsx');
  assert.match(section, /const nothingToSend = verify\.status === 'approved' && !verify\.renewalOpen;[\s\S]*\{nothingToSend \|\| papersUnread \? null : !submitted/, 'approved papers offer a Submit again');
});

test('sent papers are not asked for again; a send-back is asked anew and says so', () => {
  const day = at('2027-03-24T09:00:00+08:00');
  assert.equal(renewalNotice({ ...verified, sent: true }, day), null);
  const back = renewalNotice({ ...verified, sentBack: true }, day)!;
  assert.equal(back.title, 'A paper you sent needs a new copy — due 30 March');
  assert.match(back.detail[0]!, /which one, and why/);
  const [facts, steps] = ['app/vendor-dashboard/profile/details-data.ts', 'lib/vendor-first-steps.server.ts'].map(code);
  for (const src of [facts!, steps!]) assert.match(src, /status === 'rejected'\s*\?\s*seedDraftAfterSendBack\(/, 'a paper sent back is counted as in');
  assert.notEqual(back.key, renewalNotice(verified, day)!.key);
  const past = at('2027-04-01T09:00:00+08:00');
  const waiting = renewalNotice({ ...verified, sent: true }, past)!;
  assert.equal(waiting.action, null);
  assert.match(waiting.detail.at(-1)!, /^Your papers are in\./);
  assert.match(renewalNotice(verified, past)!.detail.at(-1)!, /^Send this year’s papers/);
});

test('a renewal sent back leaves the approval the shop has', () => {
  const engine = code('lib/verification-decision.server.ts');
  const back = engine.slice(engine.indexOf("case 'rejected':"), engine.indexOf("case 'demoted':"));
  assert.match(back, /toState = fromState === 'verified' \? 'verified' : 'rejected';/);
  assert.match(back, /appStatus = 'rejected';/);
  const queue = code('app/admin/verify/page.tsx');
  assert.match(queue, /verification_state === 'verified' \? \([\s\S]{0,120}data-keeps-approval/, 'the reviewer is not told what the press leaves');
  assert.match(queue, /<RenewalDates dueAt=/);
  assert.match(queue, /Approve: verified until \{deadlineLabel\(deadlineAfterHold\(now, held \? dueAt : null, permitEndsOn\)\)\}/);
});

test('a renewal goes by itself only after an upload made on the page, read clean, and a refusal stays', () => {
  const place = code('app/vendor-dashboard/shop/_components/paper-upload-place.tsx');
  const effect = place.slice(place.indexOf('const uploadedHere = useRef(false)'), place.indexOf('const firstMissing ='));
  assert.match(effect, /const ready = renewing && payload\.editable && payload\.status === 'draft' && renewalReadyToSend\(/);
  assert.match(effect, /if \(!ready \|\| !uploadedHere\.current\) return;\s*uploadedHere\.current = false;/);
  assert.match(effect, /setNotGone\(res\.ok \? null : res\.error\)/);
  assert.equal(place.split('uploadedHere.current = true').length - 1, 2, 'only an upload and a read of kept files');
  assert.match(place, /role="alert" data-papers-not-gone/);
  const clean = { r2_key: 'a', evidence: { model: {} } };
  assert.equal(renewalReadyToSend([clean, clean, clean, clean]), true);
  for (const bad of [null, { r2_key: 'a' }, { ...clean, manual: true }, { evidence: { model: {} } }]) assert.equal(renewalReadyToSend([clean, clean, clean, bad]), false);
});

test('no line promises more than a check', () => {
  const words = [...lapsedDetail('31 March', { bookings: 2, asksBefore: 1 }), ...lapsedDetail('31 March', { bookings: null, asksBefore: null }, true)].join(' ');
  assert.doesNotMatch(words, /on the spot|at once|right away/i);
});

test('a renewal whose papers are all still good can be sent, and papers that did not load offer nothing to send', () => {
  const acts = code('app/vendor-dashboard/shop/inline-docs-actions.ts');
  const submit = acts.slice(acts.indexOf('export async function submitInlineForReview('));
  const start = submit.indexOf('resolveEditableDraft(');
  assert.ok(submit.indexOf("latest.app?.status === 'approved'") > 0 && submit.indexOf('if (open) {') < start && start < submit.indexOf("app.status !== 'draft'"));
  assert.match(submit, /if \(open === null\) return \{ ok: false, error: PAPERS_NOT_READ \};/);
  const page = code('app/vendor-dashboard/shop/_components/verify-section.tsx');
  assert.match(page, /\{nothingToSend \|\| papersUnread \? null :/);
  assert.match(page, /useEffect\(\(\) => onUnread\(failed\), \[failed, onUnread\]\);/);
});
