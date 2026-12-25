/**
 * 🔀 NO STUB BOUNCES (owner 2026-10-29: *"it should not jump to old pages but everything working similar to event
 * dashboard"*). A link that lands on a forwarding stub (`/vendor-dashboard/proposals` · `/contracts` · `/messages` ·
 * `/verify` — each only `redirect()`s on) costs a second trip and flashes an old address. These doors go STRAIGHT to
 * where the stub sends them (`customerLandingHref`, the anchors table the stubs themselves use), and the slow-reply
 * email's "notification settings" door — `/settings/notifications`, a page that never existed — lands on the Shop ⚙'s
 * Notifications fold (moved off Settings 2026-10-31).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '@/lib/strip-comments';
import { legacyRedirectTarget } from '@/lib/legacy-redirects';
import { customerLandingAnchor, customerLandingHref } from './customers/anchors';

const WEB = join(import.meta.dirname, '..', '..');
const src = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

// `messages` left 2026-11-06 — `/vendor-dashboard/messages` is the supplier's Chats page now, not a stub.
const STUB = /['"`]\/vendor-dashboard\/(proposals|contracts|verify)['"`]/;

test('the named doors no longer point at a forwarding stub', () => {
  for (const f of [
    'app/vendor-dashboard/_components/overview-sections.tsx',
    'app/vendor-dashboard/clients/[eventId]/page.tsx',
    'app/vendor-dashboard/on-the-day/page.tsx',
    'app/vendor-dashboard/messages/[threadId]/_components/send-proposal-card.tsx',
  ]) {
    const m = src(f).match(STUB);
    assert.equal(m, null, `${f} still links to the stub ${m?.[0]}`);
  }
  assert.match(src('app/vendor-dashboard/on-the-day/page.tsx'), /redirect\('\/vendor-dashboard\/profile#docs'\)/);
});

test('each door is the stub’s OWN target', () => {
  // The stubs forward through the same anchors table — so the door and the stub can never disagree. `/proposals` and
  // `/verify` are rows of the one redirect list since consolidation Phase 3 (8 Dec 2026); `/contracts` is still a page.
  const contracts = src('app/vendor-dashboard/contracts/page.tsx');
  assert.match(contracts, /customerLandingAnchor\('contracts'\)/, 'the contracts stub no longer forwards through the anchors table');
  assert.ok(
    legacyRedirectTarget('/vendor-dashboard/proposals')?.endsWith(customerLandingAnchor('proposals')),
    'the old proposals address no longer forwards through the anchors table',
  );
  assert.equal(customerLandingHref('proposals'), '/vendor-dashboard/customers?seg=money&open=proposals#customer-tools');
  assert.equal(legacyRedirectTarget('/vendor-dashboard/verify'), '/vendor-dashboard/profile#docs');
  assert.equal(legacyRedirectTarget('/vendor-dashboard/verify', '?submitted=1'), '/vendor-dashboard/profile?submitted=1#docs');
});

test('the slow-reply email lands on the Shop ⚙ › Notifications, a fold that exists', () => {
  // The push switch MOVED off Settings into the Shop ⚙ (owner 2026-10-31, "Yes follow your recommendation" — DECISION_LOG
  // "SHOP ⚙ — WHAT A SUPPLIER SETS ONCE"); Settings keeps only the inbox row, so `settings#notifications` opened nothing.
  const email = src('lib/vendor-email-triggers.ts');
  assert.doesNotMatch(email, /\/vendor-dashboard\/settings\/notifications/, 'a door to nowhere');
  assert.doesNotMatch(email, /\/vendor-dashboard\/settings#notifications/, 'the email still names Settings’ old Notifications fold');
  assert.match(email, /\$\{routes\.vendorDashboard\.profile\(\)\}#notifications/, 'the email no longer lands on the Shop ⚙ › Notifications');
  // …and that address opens it: Shop › Details mounts the ⚙, the ⚙ opens on a hash naming one of its folds, and that fold
  // is the Notifications one, holding the push switch.
  assert.match(src('app/vendor-dashboard/profile/page.tsx'), /gearBody=\{shopGearBodyAlways\(/, 'Shop › Details does not hand its row the ⚙');
  assert.match(src('app/vendor-dashboard/shop/_components/shop-gear-sections.ts'), /SHOP_GEAR_SECTIONS = \[[^\]]*'notifications'/, '#notifications is not one of the ⚙’s folds');
  assert.match(src('app/vendor-dashboard/shop/_components/shop-gear-sections.ts'), /notifications: 'Notifications',/);
  assert.match(src('app/vendor-dashboard/shop/_components/shop-settings.tsx'), /SHOP_GEAR_SECTIONS as readonly string\[\]\)\.includes\(at\)\) go\(true, at\)/, 'a #notifications arrival no longer opens the ⚙');
  const rows = src('app/vendor-dashboard/shop/_components/shop-settings-rows.tsx');
  // 🧭 Settings v2 (2026-11-13): Notifications is an open section now, not a fold (one tap, not two) — the same
  // `#notifications` place, holding the same push switch.
  const at = rows.indexOf('id="notifications"');
  assert.ok(at >= 0, 'the Shop ⚙ has no Notifications place for #notifications to land on');
  const place = rows.slice(at, rows.indexOf('</SettingsSection>', at));
  assert.match(place, /<PushToggle\b/, 'the Notifications place no longer holds the push switch the email asks for');
});
