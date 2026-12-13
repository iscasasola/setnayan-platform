/**
 * First-timer fix 12 (corpus FIRST_TIMER_TEST_2026-10-02.md, S1): a new shop
 * lands on TODAY (`/vendor-dashboard`), where the ordered First steps live — not
 * on My Shop, which is fifteen tool rows with no next step.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '../../lib/strip-comments';

const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');
const strip = (s: string) => stripComments(s);

test('opening a shop ends on Today', () => {
  const actions = strip(read('app/open-shop/actions.ts'));
  // W1-B21 (16 Nov 2026): the last redirect is Today unless the supplier came for a plan — then that plan's offer.
  // 🚪 Supplier onboarding (owner 19 Nov): Today is reached through `firstCardLanding` — Today's WELCOME
  // (`/vendor-dashboard?opened=1`), or the shipped Card Maker when the first card's way was Edit.
  const redirects = [...actions.matchAll(/redirect\((?:planOfferPath\(plan\) \?\? )?'([^']+)'\)/g)].map((m) => m[1]);
  // 🔁 RETARGETED 2026-12-01 (owner: "we want logo and cover photo" — the two-step sign-up): the shop now opens on "Add
  // your logo and cover photo" FIRST, and that screen's Skip / Continue go on to exactly where this redirect always went —
  // Today's welcome (or the plan, or Door C's invite). The welcome is still the end; the logo screen is the stop on the way.
  assert.match(
    actions,
    /redirect\(logoAndCoverPath\(viaInvite\(planOfferPath\(plan\) \?\? firstCardLanding\(\{ choice: cardChoice, cardId, category: cardCategory \}\)\)\)\);\s*\}/, // Door C wraps it in its invite (19 Nov)
    'the last redirect of the open-shop action must be the logo-and-cover screen, then Today (its welcome)',
  );
  const logo = strip(read('app/open-shop/logo/page.tsx'));
  assert.match(logo, /const offer = isSafeNext\(next\) \? next : planOfferPath\(plan\);/, 'the logo screen drops where the door was going');
  assert.match(logo, /doneHref=\{offer \?\? '\/vendor-dashboard'\}/, 'the logo screen no longer ends on Today');
  const onboarding = strip(read('lib/supplier-onboarding.ts'));
  assert.match(onboarding, /WELCOME_OPENED_PATH = '\/vendor-dashboard\?opened=1'/);
  assert.ok(!redirects.includes('/vendor-dashboard/shop'), 'no open-shop success path lands on My Shop');
});

test('a person who already has a shop is sent to Today too (or to the console page `?next=` names)', () => {
  const page = strip(read('app/open-shop/page.tsx'));
  assert.match(page, /const landing = shopConsolePath\(next\);/);
  // W1-B21: a supplier who came for a plan is offered it; anyone else goes to `landing`.
  // The "has a shop" rule is the ONE shared predicate (`lib/viewer-has-shop.ts`, a named shop), also read by /for-suppliers.
  assert.match(page, /if \(hasNamedShop\(row\)\) redirect\(planOfferPath\(plan\) \?\? landing\);/);
  assert.match(strip(read('lib/viewer-has-shop.ts')), /return Boolean\(row\?\.business_name\?\.trim\(\)\);/);
  // The default — no `next`, or one that is not a console page — is still Today.
  const lib = strip(read('lib/shop-console-path.ts'));
  assert.match(lib, /SHOP_CONSOLE_HOME = '\/vendor-dashboard'/);
});
