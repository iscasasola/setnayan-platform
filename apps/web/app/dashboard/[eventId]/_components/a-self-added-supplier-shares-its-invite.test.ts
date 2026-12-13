/**
 * A SELF-ADDED SUPPLIER GETS A SHARE BUTTON — ON BOTH CARDS, AND ONLY THEM (DECISION_LOG 2026-10-30, "THE INVITE
 * TEXTS — GUEST AND SELF-ADDED SUPPLIER — APPROVED; A SELF-ADDED SUPPLIER GETS A SHARE BUTTON, AN AUTOMATIC CLAIM
 * LINK AND A DIGITAL CARD"; owner: *"for the manual suppliers. we will use the same share button"*).
 *
 * Source guard (comments stripped) — the halves a unit test of the message cannot see:
 *   1. the SERVICE CARD (Event › Suppliers, `bench-vendor-actions.tsx`) draws Share only under `actions.connect`, which
 *      is the one predicate `canInviteSupplier` (a supplier the couple added, not on Setnayan);
 *   2. the RECORD CARD's head (`SupplierConnectPanel layout="top"`, mounted only for a self-added record) and the
 *      panel draw the same `SupplierShareButton` — the bare-link `navigator.share` is gone;
 *   3. the button IS the guest card's share (`shareInvite` from send-invite.tsx), never a second share sheet;
 *   4. its ONE request is the one link writer (`createManualVendorInvite({ …, withShare: true })`) — no "create link"
 *      step, no second token mechanism, no new action or route — which hands back the APPROVED message and the card;
 *   5. reading the facts for the message and the card writes nothing.
 * The message's words are held by `lib/the-supplier-invite-text-is-the-approved-one.test.ts`; the card's look by
 * `lib/the-supplier-card-is-the-prototype.test.ts`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.join(here, '..', '..', '..');
const read = (...p: string[]) => stripComments(readFileSync(path.join(app, '..', ...p), 'utf8'));

// owner 3 Dec: retire the old bench — the service card (bench-vendor-actions.tsx) is gone; My list is the list now.
const LIST = read('app', 'dashboard', '[eventId]', 'vendors', '_components', 'my-list.tsx');
const LIST_LIB = read('lib', 'my-list.ts');
const RESOLVER = read('lib', 'bench-card-actions.ts');
const PANEL = read('app', 'dashboard', '[eventId]', '_components', 'supplier-connect-panel.tsx');
const MODAL = read('app', 'dashboard', '[eventId]', '_components', 'new-manual-vendor-modal.tsx');
const BUTTON = read('app', 'dashboard', '[eventId]', '_components', 'supplier-share-button.tsx');
const ACTIONS = read('app', 'dashboard', '[eventId]', 'vendors', 'actions.ts');
const FACTS = read('lib', 'supplier-share.server.ts');

function bodyOf(src: string, fn: string): string {
  const a = src.indexOf(`function ${fn}(`);
  assert.ok(a >= 0, `${fn} not found — re-point this guard`);
  const end = src.indexOf('\n}\n', a);
  return src.slice(a, end > a ? end : undefined);
}

test('My list draws no second Share — a self-added row opens the record card, whose head shares', () => {
  // owner 3 Dec: retire the old bench. The list row carries the link's status, not its own share sheet.
  assert.doesNotMatch(LIST, /<SupplierShareButton\b|navigator\s*\.share\s*\(/, 'My list grew a share of its own — a second share');
  assert.match(LIST_LIB, /if \(v\.marketplaceVendorId != null && s\.key !== 'joined'\) return null;/, 'the link line is no longer kept to a supplier the couple added');
  assert.match(RESOLVER, /const connect = canInviteSupplier\(/, '`actions.connect` is no longer the one predicate');
});

test('a self-added row on My list really opens the record card (regression of 3 Dec, fixed 12 Dec)', () => {
  // The row used to be a plain <Link href={r.href}> to the workspace, which has no Share: the invite had no door.
  assert.match(LIST, /r\.marketplaceVendorId == null && r\.state !== 'booked' && r\.state !== 'to_pay'/, 'the self-added test moved');
  assert.match(LIST, /\{opensRecord\(r\) \? \(\s*<button[\s\S]*?onClick=\{\(\) => openRecord\(r, g\.label\)\}/, 'a self-added row no longer opens its record');
  assert.match(LIST, /await loadSelfAddedSupplier\(eventId, r\.vendorId\)/);
  assert.match(LIST, /<NewManualVendorModal[\s\S]*?edit=\{record\.prefill\}/, 'My list no longer mounts the record card');
});

test('the record card’s head and the panel draw the same Share', () => {
  const top = bodyOf(PANEL, 'ConnectTop');
  // 🔁 13 Dec: the head's Send is a WORDED press ("Send again" once the link is out), not a third bare icon.
  assert.match(top, /<SupplierShareButton\s+eventId=\{eventId\}\s+vendorId=\{vendorId\}\s+vendorName=\{vendorName\}\s+prepareOnMount\s+label=\{sendWord\(invite\.status\?\.key\)\}\s*\/>/);
  const panel = bodyOf(PANEL, 'SupplierConnectPanel');
  assert.match(panel, /<SupplierShareButton eventId=\{eventId\} vendorId=\{vendorId\} vendorName=\{vendorName\} prepareOnMount \/>/);
  assert.doesNotMatch(PANEL, /navigator\s*\.share\s*\(/, 'the panel shares the bare link again — a second share');
  // The record card's head is mounted only for a supplier the couple added and who has not joined.
  assert.match(MODAL, /mode\.kind === 'manual' && !edit\.claimAsk \? \(\s*<RecordLinkBlock/);
  assert.match(bodyOf(MODAL, 'RecordLinkBlock'), /<SupplierConnectPanel [^>]*layout="top"/);
});

test('the button is the guest card’s own share', () => {
  assert.match(BUTTON, /import \{ shareInvite \} from '\.\.\/guests\/_components\/send-invite';/);
  assert.doesNotMatch(BUTTON, /navigator\s*\.share\s*\(/, 'the supplier Share calls the share sheet itself instead of shareInvite');
  const press = bodyOf(BUTTON, 'press');
  assert.equal((press.match(/shareInvite\(/g) ?? []).length, 2, 'both paths (in hand · just got) go through shareInvite');
  assert.match(BUTTON, /createManualVendorInvite\(\{ eventId, vendorId, withShare: true \}\)/, 'the Share asks for its link some other way than the one writer');
});

test('its one request is the one link writer, which builds the approved message and the card', () => {
  const fn = bodyOf(ACTIONS, 'createManualVendorInvite');
  const ensure = fn.indexOf('await ensureAutoShareInvite(');
  const share = fn.indexOf('supplierSharePayload(supabase, input.eventId, input.vendorId, url)');
  assert.ok(ensure > 0 && share > ensure, 'the Share is not built from the link the writer just made or found');
  assert.match(FACTS, /buildSupplierInviteMessage\(/);
  assert.match(FACTS, /renderSupplierCardPng\(/);
  assert.doesNotMatch(FACTS, /ensureAutoShareInvite|generateClaimToken|from\('vendor_invites'\)/, 'a second way to make or read a link');
  assert.match(FACTS, /canInviteSupplier\(row\)/, 'the facts are read for a supplier on Setnayan too');
});

test('reading the facts writes nothing', () => {
  // (A hash's or a map's `.update(` is not a write; a table's is.)
  assert.doesNotMatch(FACTS, /\.(insert|upsert)\(|\.from\([^)]*\)\s*\.(update|delete)\(|\.rpc\(|createManualVendorInvite/, 'looking writes something');
});
