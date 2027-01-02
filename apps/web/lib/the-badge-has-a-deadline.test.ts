/**
 * GUARD — the Verified BADGE follows `hasVerifiedBadge` (its own deadline,
 * Q4/Q5/Q7), never `verification_state`/`public_visibility` read raw.
 *
 * Owner rulings 2026-09-11 (DECISION_LOG "SEVEN SUPPLIER-SIDE QUESTIONS"):
 *   Q4 — the two shops verified before the papers check keep the badge 6
 *        months while papers come in, then it comes off.
 *   Q5 — a Mayor's Permit that expires: reminder 60 days ahead, badge off on
 *        the day. THE SHOP STAYS LISTED AND BOOKABLE.
 *   Q7 — the free day-of tools get a dated end (unrelated to this guard,
 *        see lib/vendor-dayof-free-until.ts).
 *
 * PR #5433 built `hasVerifiedBadge` (lib/verified-badge.ts) and pointed the
 * marketplace cards + admin desk at it, but its own body named ~12 other
 * sites still reading `verification_state` alone for their badge. RULE 0
 * on THIS PR found the real picture is more specific than that list: most of
 * those sites feed `resolveVendorDisplayName`'s hybrid-anonymity NAME-REVEAL
 * gate (`is_verified` there — a DIFFERENT question, "is the name shown",
 * which the owner has never put a deadline on and MUST stay on the raw
 * state) or a ranking/compat-score input, or the `public_visibility`
 * listing/bookability state (also must stay raw — Q5 says explicitly the
 * shop stays listed past the badge's deadline). Seven sites actually fed
 * a rendered "Verified" text off the raw state (six found by the initial
 * pass; this guard itself caught a seventh — the share-card OG description,
 * `lib/vendor-og-description.ts`, landed by a parallel session mid-PR); this
 * PR points all seven at `hasVerifiedBadge` (see
 * `changelog.d/small-badge-spots.md` for the list).
 *
 * ── WHAT THIS GUARDS ─────────────────────────────────────────────────────
 * A raw `X.verification_state === 'verified'` or `X.public_visibility ===
 * 'verified'` comparison, ANYWHERE under `app/` (excluding the staff/shop's-
 * own trees below) or `lib/`. Every occurrence must be on BADGE_SITE_BILL
 * at its EXACT count, with a reason — a NEW file, or an existing file whose
 * count moved, fails until it is looked at and either (a) proven to feed
 * something other than the badge (add a bill line with the real reason) or
 * (b) routed through `hasVerifiedBadge` instead (the count drops, delete
 * the bill line).
 *
 * ── EXCLUDED TREES ───────────────────────────────────────────────────────
 *   app/admin/           — staff console; the desk already uses badgeDeadline.
 *   app/vendor-dashboard/ — the shop's OWN view of its OWN verification —
 *                           a different question from a COUPLE seeing the
 *                           badge, and not in scope for Q4/Q5/Q7's "couple
 *                           sees the badge" asks.
 *   app/api/              — machine endpoints, not rendered pages.
 *
 * ── WHAT IT DOES NOT COVER ───────────────────────────────────────────────
 *   • `.eq('verification_state', 'verified')` / `.match(...)` query-filter
 *     shapes (a LISTING filter, e.g. explore/compare's "only show verified
 *     shops" — a different question the owner has not asked to change).
 *   • `app/v/[slug]/page.tsx` — deliberately NOT scanned here. It is being
 *     edited by a parallel session (HONEST SHOP, PR #5450, the share-card
 *     metadata) at the time this guard was written, and its own badge fix
 *     is PART 3 of this build (L2, after that PR merges) — see
 *     changelog.d/small-badge-spots.md. Excluding it here avoids a false
 *     conflict with that session; PART 3 must extend BADGE_SITE_BILL (or
 *     drop this exclusion) once it lands.
 *   • Full transitive import-graph reachability (contrast
 *     `lib/no-door-out-of-the-app.test.ts`) — a path-prefix scan was enough
 *     to find and bill every real site RULE 0 turned up here, and stays
 *     fast. A future session tightening this guard can graduate it to the
 *     same reachability walk if a path-based gap is ever found.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { stripComments } from './strip-comments';

const WEB = path.join(import.meta.dirname, '..');

const EXCLUDED_PREFIXES = [
  'app/admin/',
  'app/vendor-dashboard/',
  'app/api/',
];

/** `app/v/[slug]/page.tsx` — see the header. Not a permanent exclusion. */
const DEFERRED_FILES = new Set(['app/v/[slug]/page.tsx']);

function scannedFiles(): string[] {
  const out = execSync(
    "grep -rl --include=*.ts --include=*.tsx '' app lib || true",
    { cwd: WEB, encoding: 'utf8', shell: '/bin/bash', maxBuffer: 64 * 1024 * 1024 },
  );
  return out
    .split('\n')
    .filter((f) => f && !f.includes('.test.'))
    .filter((f) => !EXCLUDED_PREFIXES.some((p) => f.startsWith(p)))
    .filter((f) => !DEFERRED_FILES.has(f));
}

const FILES = scannedFiles();

/**
 * BADGE_SITE_BILL — every file where a raw `=== 'verified'` comparison on
 * `verification_state` or `public_visibility` remains, with the EXACT count
 * and why it is not the badge. Each reason is checked (RULE 0, this PR,
 * 2026-09-11) against what the value actually feeds.
 */
const BADGE_SITE_BILL: ReadonlyMap<string, { count: number; why: string }> = new Map([
  [
    'lib/papers-renewal.ts',
    { count: 1, why: 'coupleShopRenewing / renewalBucket (papers renewal build): "was this shop verified before its papers lapsed?" — it picks the renewing WORDS for a lapsed shop (ruling 4) and the admin Renewals chip, never a rendered Verified badge (the badge stays hasVerifiedBadge).' },
  ],
  [
    'lib/papers-renewal.server.ts',
    { count: 1, why: 'readRenewalView: a never-verified shop has no renewal at all, so the renewal notices and the verification-page state card are only computed for a verified shop. It decides which renewal words to say, never whether a badge is drawn.' },
  ],
  [
    'lib/bundle-cards.server.ts',
    { count: 1, why: "readLockShop (Build 6 Lane D): the shop's OWN feature gate — whether canUse('bundleMaker') lets this shop make bundles (lib/locks.ts, the same question every lock asks). Feeds the lock row and savePackage's refusal, never a rendered Verified badge." },
  ],
  [
    'lib/offer-maker.server.ts',
    { count: 1, why: 'readOfferShop: the Offer Maker LOCK (canUse("offerMaker") — the shop\'s papers are approved), the same read as the Plan screen; a gate, never a rendered Verified badge (Build 6 Lane D).' },
  ],
  [
    'lib/shop-seals.server.ts',
    { count: 1, why: "readPoolFacts (badge build J2): who may COMPETE for a yearly seal — the listed-verified pool of the monthly Spotlight awards the seals replace (spotlight-awards.ts reads verification_state = 'verified' the same way). Never a rendered Verified badge: Setnayan Verified on a shop is hasVerifiedBadge, read in the same file (readPartnerFacts)." },
  ],
  [
    'lib/vendor-ai-level.ts',
    { count: 1, why: 'planChatbotLevel (owner 21 Nov "AI Chatbot is for verified and up"): a Free shop whose papers are approved reads as the PLAN STATE "verified" for the chatbot gate (approval does not rewrite tier_state) — the inbox gate and the 🔒, the same read as endedPlanReadsFree; never a rendered Verified badge.' },
  ],
  ['lib/vendor-tier-lapse.ts', { count: 1, why: 'endedPlanReadsFree: an ended paid plan falls back to the PLAN STATE "verified" vs "free" (the tier the gates enforce), not a rendered Verified badge' }],
  [
    'lib/admin/supplier-work.server.ts',
    { count: 1, why: 'Admin › Work only: marks a flagged card from a shop that is not yet listed as verified (public_visibility) — a moderation note for staff, never a rendered Verified badge.' },
  ],
  [
    'app/dashboard/(account)/library/_data/saved-vendors.ts',
    { count: 1, why: 'Feeds resolveVendorDisplayName only — SavedVendorCard has no verified field, no badge renders here.' },
  ],
  [
    'lib/market-shop-names.server.ts',
    { count: 1, why: 'Feeds resolveVendorDisplayName only — the returned row carries no verified field. (Moved out of bench-marketplace-search.ts 3 Dec 2026 so Find shares it; its isVendorNameRevealed logo gate left 2026-11-17 with ruling (15).)' },
  ],
  [
    'app/dashboard/[eventId]/vendors/_actions/category-search.ts',
    { count: 2, why: 'One feeds resolveVendorDisplayName (name-reveal); one feeds computeCompatScore (a ranking input, not the badge). The badge field itself (verified:) now calls hasVerifiedBadge. (The nameAnonymized site left 2026-11-16 — ruling (15) keys it on the business name, not verification.)' },
  ],
  [
    'app/dashboard/[eventId]/vendors/page.tsx',
    { count: 1, why: 'Feeds resolveVendorDisplayName (name-reveal). The badge field (enrichmentByVendorId.is_verified) now calls hasVerifiedBadge. (The logo-gate site left 2026-11-16 — ruling (15) shows every shop\'s logo.)' },
  ],
  [
    'lib/messages-team-picker.ts',
    { count: 1, why: 'Feeds resolveVendorDisplayName only (name-reveal) — the Messages team picker lists names, no "Verified" badge renders.' },
  ],
  [
    'app/tour/vendors/page.tsx',
    { count: 1, why: 'Feeds computeCompatScore (a ranking input). The badge field (isVerified) now calls hasVerifiedBadge separately.' },
  ],
  [
    'lib/shop-permit-line.ts',
    { count: 1, why: 'Only inside badgeDeadline()\'s "none" branch (no renewal date on file): it picks the Shop ⚙ permit line\'s COPY — "No renewal date on file" once Setnayan has checked the papers, "Setnayan reads its date when it checks your papers" before. No "Verified" badge renders from it; the line\'s state itself comes from badgeDeadline (THE ONE BUILD, C4).' },
  ],
  [
    'app/(shell)/explore/compare/page.tsx',
    { count: 1, why: 'A LISTING filter ("only compare verified shops") — Q5 leaves listing/bookability on the raw state; not a badge render.' },
  ],
  [
    'lib/showcase-db.ts',
    { count: 1, why: 'Feeds resolveVendorDisplayName only — ShowcaseVendorCredit carries no verified field.' },
  ],
  [
    'lib/creator-public.ts',
    { count: 1, why: 'Feeds resolveVendorDisplayName only (a creator surface\'s vendor credit) — no badge field on the result.' },
  ],
  [
    'lib/find-inspiration.server.ts',
    { count: 1, why: 'Feeds resolveVendorDisplayName only (name-reveal for a liked photo\'s "From <shop> · <card>" line, owner 2026-11-12). No "Verified" badge renders there.' },
  ],
  [
    'lib/check-a-date.server.ts',
    { count: 1, why: 'Feeds resolveVendorDisplayName only (name-reveal on /v/[slug]/dates). The page\'s Verified badge (shop.verified) calls hasVerifiedBadge.' },
  ],
  [
    'lib/creator-offers.ts',
    { count: 1, why: 'Feeds resolveVendorDisplayName only — same shape as creator-public.ts.' },
  ],
  [
    'lib/vendor-visibility.ts',
    { count: 1, why: 'The canonical isPubliclyVisible/isBookable helper — listing/bookability itself, which Q5 keeps on the raw state by design.' },
  ],
  [
    'app/(shell)/explore/_components/folder-vendors-section.tsx',
    { count: 1, why: 'Feeds resolveVendorDisplayName only — this card renders no separate "Verified" badge.' },
  ],
  [
    'app/(shell)/explore/_components/vendor-card.tsx',
    { count: 1, why: 'Feeds resolveVendorDisplayName only. The marketplace badge itself is a `badges` PROP already computed upstream via computeVendorBadges (lib/vendor-badges.ts, hasVerifiedBadge — fixed in #5433).' },
  ],
  [
    'app/v/[slug]/booth/page.tsx',
    { count: 2, why: 'One feeds resolveVendorDisplayName (name-reveal); one is the booth\'s public/verified LISTING gate (404 vs render — Q5 territory, stays raw). No "Verified" text renders on this page.' },
  ],
  [
    'app/dashboard/[eventId]/vendors/build-3state-actions.ts',
    { count: 1, why: 'Feeds computeCompatScore (a ranking input), not a rendered badge.' },
  ],
  [
    'app/(shell)/explore/_lib/marketplace-view.tsx', // 2026-11-12: the marketplace pipeline moved from explore/page.tsx to _lib/marketplace-view.tsx (shared with Discover)
    { count: 1, why: 'Feeds computeCompatScore (a ranking input). The marketplace card\'s actual badge is computeVendorBadges (hasVerifiedBadge, already fixed in #5433) — see its own next_renewal_due_at select.' },
  ],
  [
    'lib/vendor-counts.ts',
    { count: 2, why: 'A per-service STATS counter (how many verified vendors per category) — not a rendered badge. Since 2026-11-07 it splits each listed shop into the verified / not-yet-verified tally (both columns), still a count, never a badge.' },
  ],
  [
    'lib/findable-shop.ts',
    { count: 1, why: 'The TypeScript twin of the is_findable LISTING gate (DECISION_LOG 2026-11-07) and the lock state it derives — who a couple can find, never a rendered Verified badge.' },
  ],
  [
    'lib/service-plan-hold.server.ts',
    { count: 1, why: "The supplier's OWN plan-hold read (which services their plan holds; held ones return when verified + upgraded) — a gate on their own Services list, never a couple-facing badge." },
  ],
  [
    'lib/basic-setup-gate.ts',
    { count: 2, why: "shopSetupHold (2 Jan 2027) — whether the shop's OWN team is still held on its basic setup; the layout, Today and the supplier's own notice ask it. Nothing is drawn from it, and a shop past its renewal day must not be held out of its clients' events again." },
  ],
  [
    'lib/vendor-first-steps.server.ts',
    { count: 1, why: "A vendor's OWN onboarding-checklist gate (is this vendor verified, to show their own next step) — not a couple-facing badge." },
  ],
  [
    'lib/supplier-today.server.ts',
    { count: 1, why: "The supplier's OWN Today (simpler Today 2026-10-14): is this shop approved — to pick its own Shop pill (Checking · Live · Not yet), skip its own first-steps rail and count its own page views. The same read first steps made, folded into one row read; never a couple-facing badge." },
  ],
  [
    'lib/own-shop-preview.ts',
    { count: 1, why: "shopPageGate — whether the shop's OWN team sees its not-yet-public page, and which preview banner line (documents · in review · listing) they read. Whether the page opens to couples is isShopLive (listing, Q5 territory); no \"Verified\" text renders from it." },
  ],
  [
    'lib/vendor-corrections.ts',
    { count: 2, why: "fetchVerifiedLock + identityLockOf (2026-10-29, a shop Setnayan set up asks to rename) — whether THIS vendor's own identity fields are locked from editing (app/vendor-dashboard/actions.ts). The shop's own dashboard concern, not a couple-facing badge." },
  ],
  [
    'lib/supplier-prints.server.ts',
    { count: 1, why: "supplierPrints (2026-11-06) — feeds shopReach() the same approved-or-not fact /v/[slug] passes it (an unapproved shop reaches 0 km), so the print's AREA line matches the shop page. No \"Verified\" text renders on a print from it." },
  ],
]);

const RE = /\b[\w.?!]*\b(?:verification_state|public_visibility)\s*===\s*'verified'/g;

function badgeSiteCount(src: string): number {
  return [...src.matchAll(new RegExp(RE.source, 'g'))].length;
}

const STRIPPED = new Map(FILES.map((f) => [f, stripComments(readFileSync(path.join(WEB, f), 'utf8'))]));

test('the corpus is real (an emptied scan would pass vacuously)', () => {
  assert.ok(FILES.length > 500, `expected the app+lib sources, found ${FILES.length}`);
});

test('hasVerifiedBadge is reachable and the fixed sites actually call it', () => {
  for (const f of [
    'lib/wizard-recommendations.ts',
    'app/dashboard/[eventId]/vendors/_actions/category-search.ts',
    'app/dashboard/[eventId]/vendors/page.tsx',
    'app/onboarding/wedding/actions.ts',
    'app/tour/vendors/page.tsx',
    'app/_components/frontdoor/data.ts',
    // The shop share card's Verified (v2, 2026-11-21) is read through `readShopBadgeFacts` — the line no longer says it.
    'lib/shop-badges.server.ts',
  ]) {
    const src = STRIPPED.get(f);
    assert.ok(src, `${f} is no longer scanned`);
    if (f !== 'lib/wizard-recommendations.ts') {
      assert.ok(src!.includes('hasVerifiedBadge('), `${f} no longer calls hasVerifiedBadge`);
    } else {
      assert.ok(src!.includes('next_renewal_due_at'), `${f} no longer carries the badge deadline`);
    }
  }
});

test('every raw verification_state/public_visibility === \'verified\' site is billed at its exact count', () => {
  const actual = new Map<string, number>();
  for (const [f, src] of STRIPPED) {
    const n = badgeSiteCount(src);
    if (n > 0) actual.set(f, n);
  }
  const problems: string[] = [];
  for (const [f, n] of actual) {
    const billed = BADGE_SITE_BILL.get(f);
    if (!billed) {
      problems.push(
        `NEW  ${f} reads verification_state/public_visibility raw ${n}× and is not on the bill. ` +
          'If it feeds a rendered "Verified" badge, switch it to hasVerifiedBadge() (lib/verified-badge.ts) ' +
          'instead — that is the whole point of this guard. If it genuinely feeds something else ' +
          '(name-reveal, a ranking input, a listing/bookability gate), add a bill line saying so.',
      );
    } else if (billed.count !== n) {
      problems.push(`MOVED ${f}: bill says ${billed.count}, found ${n} — update the bill or fix the new site.`);
    }
  }
  for (const [f, billed] of BADGE_SITE_BILL) {
    if (!actual.has(f)) {
      problems.push(`STALE ${f} is on the bill (${billed.count}) but reads none raw now — delete its line.`);
    }
  }
  assert.deepEqual(problems, [], problems.join('\n'));
});

test('the regex bites the shapes it claims to', () => {
  assert.equal(badgeSiteCount("const x = row.verification_state === 'verified';"), 1);
  assert.equal(badgeSiteCount("verified: vendor.public_visibility === 'verified',"), 1);
  assert.equal(badgeSiteCount("hasVerifiedBadge({ verification_state, next_renewal_due_at })"), 0);
  assert.equal(badgeSiteCount(".eq('verification_state', 'verified')"), 0);
});

test('the bill and the exclusions carry real reasons', () => {
  for (const [f, b] of BADGE_SITE_BILL) assert.ok(b.why.length > 30, `${f} has no real reason`);
});
