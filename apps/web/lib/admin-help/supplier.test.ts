/**
 * 🧰 THE SUPPLIER RECORD'S HELP ACTS — owner 11 Dec 2026, rulings 15–18 (specs DECISION_LOG "ADMIN FIND AND HELP
 * ANYONE"; drawing PR #8983 board 3). What this holds:
 *
 *   1 · the gates: suspend and put back are Help & messages · ESCALATED; a badge by hand is escalated; the re-runs are
 *       basic; every op has a gate and an audit action;
 *   2 · (15) only name · city · contact email · contact phone · categories change; nothing unchanged is written; a bad
 *       email or phone refuses; ticking categories keeps the shop's own service words; one email per change;
 *   3 · (16) a reason is required; a put-back restores the stored visibility, never a guessed 'verified';
 *   4 · (17) a badge needs an end date after today and within a year; the ONE seals reader wears it until then;
 *   5 · (18) "Run the checks again" never approves: the handler passes `rerunByAdminUserId`, and the shipped check then
 *       holds the result and never calls the approval engine;
 *   6 · every code the handler lands on has a sentence on the page; nothing here touches prices or service cards.
 *
 * Run: pnpm exec tsx --test lib/admin-help/supplier.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  EDITABLE_SHOP_FIELDS,
  HAND_SET_SEALS,
  SUPPLIER_AUDIT_ACTION,
  SUPPLIER_ERROR,
  SUPPLIER_NOTICE,
  SUPPLIER_OPS,
  SUPPLIER_OP_GATE,
  detailChangeEmail,
  diffShopDetails,
  mergeCategories,
  parseBadgeEnd,
  pickedSuspendReason,
  SUSPEND_OTHER,
  SUSPEND_REASONS,
  visibilityToRestore,
  withHandSetSeals,
  type ShopDetails,
} from './supplier';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');

test('1 · the gates: suspend is Help · escalated, a badge is escalated, the re-runs are basic', () => {
  assert.deepEqual(SUPPLIER_OP_GATE['supplier.suspend'], { area: 'help', level: 'escalated' });
  assert.deepEqual(SUPPLIER_OP_GATE['supplier.unsuspend'], { area: 'help', level: 'escalated' });
  assert.equal(SUPPLIER_OP_GATE['supplier.badge_set'].level, 'escalated');
  assert.equal(SUPPLIER_OP_GATE['supplier.badge_end'].level, 'escalated');
  assert.equal(SUPPLIER_OP_GATE['supplier.rerun_checks'].level, 'basic');
  assert.equal(SUPPLIER_OP_GATE['supplier.reread_papers'].level, 'basic');
  for (const op of SUPPLIER_OPS) {
    assert.ok(SUPPLIER_OP_GATE[op], `${op} has a gate`);
    assert.ok(SUPPLIER_AUDIT_ACTION[op], `${op} has an audit action`);
  }
  const server = read('lib/admin-help/supplier.server.ts');
  assert.match(server, /adminCanRefusal\(gate\.area, gate\.level\)/, 'the handler re-checks the area and level');
  for (const op of SUPPLIER_OPS) assert.match(server, new RegExp(`case '${op.replace('.', '\\.')}':`), `${op} is handled`);
});

const SHOP: ShopDetails = {
  business_name: 'Lira Catering',
  location_city: 'Quezon City',
  contact_email: 'hello@lira.ph',
  contact_phone: '+639171234567',
  services: ['catering', 'lechon_roaster_custom', 'My own words'],
};
const same = { business_name: 'Lira Catering', location_city: 'Quezon City', contact_email: 'hello@lira.ph', contact_phone: '0917 123 4567', services: ['catering'] };

test('2 · (15) only the five fields, only real changes, one email per change', () => {
  assert.deepEqual([...EDITABLE_SHOP_FIELDS], ['business_name', 'location_city', 'contact_email', 'contact_phone', 'services']);
  const none = diffShopDetails(SHOP, same);
  assert.ok(none.ok && none.changes.length === 0, 'nothing different → nothing written');

  const two = diffShopDetails(SHOP, { ...same, location_city: 'Pasig', services: ['catering', 'photographer'] });
  assert.ok(two.ok);
  assert.deepEqual(two.changes.map((c) => c.field), ['location_city', 'services']);
  assert.equal(two.changes[0]!.from, 'Quezon City');
  assert.equal(two.changes[0]!.to, 'Pasig');
  // The shop's own words and leaf services stay; ticked coarse categories lead.
  assert.deepEqual(two.changes[1]!.value, ['catering', 'photographer', 'lechon_roaster_custom', 'My own words']);
  assert.deepEqual(mergeCategories(['venue', 'x'], []), ['x']);

  const mail = detailChangeEmail('Lira Catering', two.changes[0]!, 'Owner asked by chat');
  assert.match(mail.text, /City: Quezon City → Pasig/);
  assert.match(mail.text, /Why: Owner asked by chat/);

  assert.deepEqual(diffShopDetails(SHOP, { ...same, business_name: '  ' }), { ok: false, code: 'help_name_blank' });
  assert.deepEqual(diffShopDetails(SHOP, { ...same, business_name: 'x'.repeat(51) }), { ok: false, code: 'help_name_too_long' });
  assert.deepEqual(diffShopDetails(SHOP, { ...same, contact_email: 'not-an-email' }), { ok: false, code: 'help_email_bad' });
  assert.deepEqual(diffShopDetails(SHOP, { ...same, contact_phone: '+65 6123 4567' }), { ok: false, code: 'help_phone_bad' });

  const server = read('lib/admin-help/supplier.server.ts');
  assert.match(server, /if \(!shop\.user_id\) return refused\(id, 'help_not_claimed'/, 'a claimed shop only');
  assert.match(server, /from\('vendor_correction_requests'\)\.insert/, 'each change is kept on the corrections ledger');
  assert.match(server, /ensureBusinessAlaga\(/, 'a new name renames the business record, as the corrections apply does');
  assert.match(server, /parsed\.changes\.map\(\(c\) => detailChangeEmail\(/, 'one email per change');
});

test('3 · (16) a reason is required; a put-back restores what was stored', () => {
  assert.equal(pickedSuspendReason(undefined, undefined), null);
  assert.equal(pickedSuspendReason('made up', ''), null);
  assert.equal(pickedSuspendReason(SUSPEND_REASONS[0], ''), SUSPEND_REASONS[0]);
  assert.equal(pickedSuspendReason(SUSPEND_OTHER, ' '), null);
  assert.equal(pickedSuspendReason(SUSPEND_OTHER, '  Two   shops, one owner '), 'Two shops, one owner');
  assert.equal(visibilityToRestore('verified'), 'verified');
  assert.equal(visibilityToRestore('archived'), 'archived');
  assert.equal(visibilityToRestore(undefined), 'hidden', 'unknown → the private state, never verified');
  assert.equal(visibilityToRestore('coming_soon'), 'hidden');

  const server = read('lib/admin-help/supplier.server.ts');
  // The suspended state every gate already reads — the fraud freeze's two columns.
  assert.match(server, /update\(\{ fraud_suspended_at: nowIso, public_visibility: 'hidden' \}/);
  // A put-back lifts only a suspension this door made.
  assert.match(server, /'help_suspended_by_fraud'/);
});

test('4 · (17) a badge by hand ends; the one seals reader wears it until then', () => {
  const now = new Date('2026-12-12T04:00:00Z'); // 12 Dec, noon Manila
  assert.equal(parseBadgeEnd('2026-12-12', now), null, 'today is not after today');
  assert.equal(parseBadgeEnd('2026-12-13', now), '2026-12-13T15:59:59.000Z', 'the end of that Manila day');
  assert.equal(parseBadgeEnd('2028-01-01', now), null, 'more than a year away');
  assert.equal(parseBadgeEnd('2027-02-30', now), null, 'not a real day');
  assert.equal(parseBadgeEnd('soon', now), null);

  const stored = [{ seal: 'top10' as const, award_year: 2026, awarded_at: '2026-12-01T00:00:00Z' }];
  const worn = withHandSetSeals(
    stored,
    [
      { seal: 'most_in_demand', starts_at: '2026-12-01T00:00:00Z', ends_at: '2027-01-01T00:00:00Z', ended_at: null },
      { seal: 'verified_partner', starts_at: '2026-11-01T00:00:00Z', ends_at: '2026-12-01T00:00:00Z', ended_at: null }, // ended by date
      { seal: 'verified_partner', starts_at: '2026-12-01T00:00:00Z', ends_at: '2027-01-01T00:00:00Z', ended_at: '2026-12-05T00:00:00Z' }, // ended early
      { seal: 'no1', starts_at: '2026-12-01T00:00:00Z', ends_at: '2027-01-01T00:00:00Z', ended_at: null }, // never by hand
      { seal: 'most_in_demand', starts_at: '2026-12-02T00:00:00Z', ends_at: '2027-02-01T00:00:00Z', ended_at: null }, // not doubled
    ],
    now,
  );
  assert.deepEqual(worn.map((r) => r.seal), ['top10', 'most_in_demand']);
  assert.deepEqual([...HAND_SET_SEALS], ['verified_partner', 'most_in_demand']);

  const reader = read('lib/shop-seals.server.ts');
  assert.match(reader, /from\('shop_seal_overrides'\)/, 'readShopSeals reads the overrides');
  assert.match(reader, /\.gt\('ends_at', now\.toISOString\(\)\)/, 'only while the end date is ahead');
  assert.match(reader, /withHandSetSeals\(stored,/);

  const mig = readFileSync(join(WEB, '..', '..', 'supabase', 'migrations', '20271385482513_a_badge_set_by_hand_has_an_end_date.sql'), 'utf8');
  assert.match(mig, /ALTER TABLE public\.shop_seal_overrides ENABLE ROW LEVEL SECURITY/);
  assert.match(mig, /ends_at\s+TIMESTAMPTZ NOT NULL/);
  assert.match(mig, /reason\s+TEXT NOT NULL/);
  assert.match(mig, /CHECK \(seal IN \('verified_partner', 'most_in_demand'\)\)/, 'the migration and HAND_SET_SEALS agree');
});

test('5 · (18) "Run the checks again" never approves', () => {
  const server = read('lib/admin-help/supplier.server.ts');
  assert.match(server, /runAutoVerifyOnSubmit\(\{ admin, applicationId: app\.application_id, vendorProfileId: id, rerunByAdminUserId: adminUserId \}\)/);
  assert.match(server, /readVerificationPaper\(/, 'the papers are read by the verify desk’s own reader');
  const check = read('lib/auto-verify.server.ts');
  assert.match(check, /holdAutoApproval\(decideAutoVerify\(\{[^}]*\}\), args\.rerunByAdminUserId \? true : undefined\)/, 'a re-run is always held for a person');
  assert.match(check, /if \(decided\.decision !== 'verify' \|\| args\.rerunByAdminUserId\) return decided;/, 'and never reaches the approval engine');
});

test('6 · every landing code has a sentence; nothing here touches prices or service cards', () => {
  const server = read('lib/admin-help/supplier.server.ts');
  const saved = [...server.matchAll(/saved\(\w+(?:\.vendor_profile_id)?, '([a-z_]+)'/g)].map((m) => m[1]!);
  const errors = [...server.matchAll(/refused\(\w+, '([a-z_]+)'/g)].map((m) => m[1]!);
  const codes = [...server.matchAll(/code: '([a-z_]+)'/g)].map((m) => m[1]!);
  assert.ok(saved.length >= 7 && errors.length >= 10, 'the patterns still find the landings');
  for (const c of saved) assert.ok(SUPPLIER_NOTICE[c], `notice for ${c}`);
  for (const c of [...errors, ...codes]) assert.ok(SUPPLIER_ERROR[c], `sentence for ${c}`);
  for (const s of [...Object.values(SUPPLIER_NOTICE), ...Object.values(SUPPLIER_ERROR)]) assert.doesNotMatch(s, /!/, 'no exclamation marks');
  assert.doesNotMatch(server, /vendor_services|price_php|starting_price|per_pax/, 'never prices or service cards');
  const page = read('app/admin/vendors/[vendorProfileId]/page.tsx');
  assert.match(page, /<ViewAsControl kind="supplier" targetId=\{shopId\} name=\{name\} \/>/);
  assert.match(page, /anchor="shop-actions"/);
  assert.match(page, /SUPPLIER_NOTICE\[sp\.saved\]/, 'the page prints the sentence, never the code');
});
