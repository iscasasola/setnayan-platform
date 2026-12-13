/**
 * Admin › Suppliers › Invite a supplier (owner GO 13 Dec 2026, via the controller) — the rules and the wiring.
 *
 *   1–3 · the pure rules: optional contact, the event reference, the status (the couple's one rule, the admin's words).
 *   4   · resend and card ride the one invite action, after its `requireAdmin`; create and resend each write one audit line.
 *   5   · the claim page offers "I already have a shop" on Setnayan's own invite whenever the email did not find one.
 *   6   · the list is on the Suppliers page, under the form, read in the same batch as the prices.
 *
 * The database half (email optional, phone/event admin-only, an existing shop links, a non-admin refused) is
 * tests/db/an-admin-invites-a-supplier-by-hand.db.test.ts.
 * SABOTAGE (seen red, restored): move the `act` dispatch above `await requireAdmin()` → 4 fails · drop
 * `existingHref` from the claim page → 5 fails.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ADMIN_INVITE_AUDIT,
  adminInviteStatus,
  canResend,
  parseAdminInviteContact,
  parseEventRef,
} from './admin-vendor-invites';

const ROOT = join(__dirname, '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');

test('1 · the contact is optional; what is written must be a real email or a Philippine number', () => {
  assert.deepEqual(parseAdminInviteContact('', ''), { ok: true, email: null, phone: null });
  assert.deepEqual(parseAdminInviteContact(' Hello@Shop.PH ', ''), { ok: true, email: 'hello@shop.ph', phone: null });
  const phoned = parseAdminInviteContact('', '0917 123 4567');
  assert.equal(phoned.ok, true);
  assert.equal(phoned.ok && phoned.phone, '+639171234567');
  assert.equal(parseAdminInviteContact('not-an-email', '').ok, false);
  assert.equal(parseAdminInviteContact('', '12345').ok, false);
});

test('2 · the event is named by its Setnayan ID or id, never guessed', () => {
  assert.deepEqual(parseEventRef(''), { kind: 'none' });
  assert.deepEqual(parseEventRef(' s89e-0123456789 '), { kind: 'public_id', value: 'S89E-0123456789' });
  assert.deepEqual(parseEventRef('0F8FAD5B-D9CB-469F-A165-70867728950E'), {
    kind: 'event_id',
    value: '0f8fad5b-d9cb-469f-a165-70867728950e',
  });
  assert.deepEqual(parseEventRef('ana-and-ben'), { kind: 'bad' });
  assert.deepEqual(parseEventRef('S89V-0123456789'), { kind: 'bad' }, 'a supplier ID is not an event');
});

test('3 · the status is the couple\'s one rule: sent · opened · joined · ran out (lazily) · revoked', () => {
  const now = Date.parse('2026-12-13T00:00:00Z');
  const later = '2027-03-01T00:00:00Z';
  const past = '2026-12-01T00:00:00Z';
  assert.equal(adminInviteStatus({ status: 'pending', sentAt: past, expiresAt: later, openedAt: null }, now).key, 'sent');
  assert.equal(adminInviteStatus({ status: 'pending', sentAt: past, expiresAt: later, openedAt: past }, now).key, 'opened');
  assert.equal(adminInviteStatus({ status: 'claimed', sentAt: past, expiresAt: later, openedAt: past }, now).key, 'joined');
  assert.equal(adminInviteStatus({ status: 'pending', sentAt: past, expiresAt: past, openedAt: null }, now).key, 'expired');
  assert.equal(adminInviteStatus({ status: 'revoked', sentAt: past, expiresAt: later, openedAt: null }, now).key, 'revoked');
  assert.deepEqual(
    (['sent', 'opened', 'expired', 'joined', 'declined', 'revoked'] as const).filter(canResend),
    ['sent', 'opened', 'expired'],
  );
  assert.match(read('lib/admin-vendor-invites.ts'), /supplierInviteStatus\(row, nowMs\)/, 'the status is decided twice');
});

/** The body of one async function (exported or not) in a source file. */
function bodyOf(src: string, name: string): string {
  const at = src.search(new RegExp(`(?:export )?async function ${name}\\(`));
  assert.ok(at >= 0, `${name} not found`);
  const next = src.slice(at + 10).search(/\n(?:export )?(?:async )?function /);
  return src.slice(at, next < 0 ? undefined : at + 10 + next);
}

test('4 · one admin-gated action: resend and card ride createAdminVendorInvite, after its requireAdmin; audit lines', () => {
  const actions = read('app/admin/vendors/actions.ts');
  const create = bodyOf(actions, 'createAdminVendorInvite');
  const gate = create.indexOf('await requireAdmin()');
  assert.ok(gate >= 0, 'createAdminVendorInvite does not ask requireAdmin');
  const resendAt = create.indexOf("if (act === 'resend') return resendAdminVendorInvite(");
  const cardAt = create.indexOf("if (act === 'card') return adminVendorInviteCard(");
  assert.ok(resendAt > gate && cardAt > gate, 'an act on an invite runs before the admin check');
  // Neither inner act is a server action of its own (the budget is folded, never raised) — so neither can be called
  // from the browser without the gate above.
  assert.doesNotMatch(actions, /export async function (resendAdminVendorInvite|adminVendorInviteCard)\(/);
  assert.match(create, /auditAdminInvite\(admin, ADMIN_INVITE_AUDIT\.created,/);
  assert.match(bodyOf(actions, 'resendAdminVendorInvite'), /auditAdminInvite\(admin, ADMIN_INVITE_AUDIT\.resent,/);
  assert.doesNotMatch(bodyOf(actions, 'adminVendorInviteCard'), /auditAdminInvite|\.update\(|\.insert\(/, 'the card writes');
  assert.match(actions, /target_table: 'vendor_invites'/);
  assert.deepEqual(ADMIN_INVITE_AUDIT, { created: 'vendor_invite_created', resent: 'vendor_invite_resent' });
  // Resend renews the SAME link: no new token, only pending or run-out rows.
  const resend = bodyOf(actions, 'resendAdminVendorInvite');
  assert.doesNotMatch(resend, /generateClaimToken/);
  assert.match(resend, /\.in\('status', \['pending', 'expired'\]\)/);
});

test('5 · Setnayan\'s own invite offers "I already have a shop" whenever the email did not find the shop', () => {
  const page = read('app/vendor/claim/[token]/page.tsx');
  assert.match(page, /existingHref=\{existingVendor \? null : signInUrl\}/);
  const parts = read('app/vendor/claim/[token]/_components/claim-parts.tsx');
  assert.match(parts, /\{existingHref \? \(\s*<ActionButton[\s\S]*?label="I already have a shop"\s*href=\{existingHref\}/);
});

test('6 · the list sits under the form on the Suppliers page, read in one batch with the prices', () => {
  const surface = read('app/admin/accounts/_surfaces/vendors-surface.tsx');
  assert.match(surface, /readPersonalInvitePlanPricesRead\(\),\s*readAdminInvites\(admin, siteUrl, Date\.now\(\)\),/);
  assert.match(surface, /<InviteVendorForm[^>]*\/>\s*<AdminInviteList list=\{adminInvites\}/);
  const list = read('app/admin/vendors/_components/admin-invite-list.tsx');
  assert.match(list, /<ReadFailed what="your invites" \/>/, 'a refused read must not look like "no invites"');
});
