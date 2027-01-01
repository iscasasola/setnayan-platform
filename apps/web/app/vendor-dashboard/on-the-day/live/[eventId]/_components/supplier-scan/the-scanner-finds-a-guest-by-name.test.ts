/**
 * 🔎 THE SCANNER FINDS A GUEST BY NAME — and claims them through the SAME claim as a scan (fault B2; owner 9 Dec 2026
 * "Yes, add it", "First name + last initial", "No, name search only"). The database half (scope, the name rule, the
 * claim row) is `tests/db/a-supplier-scan-finds-a-guest-by-name.db.test.ts`; this is the app half:
 *
 *   1 · a pick claims through the scanner's one `send` → the one `supplierScan({ op: 'claim' })`, via 'manual' — the
 *       sheet itself never claims, and there is no second claim call;
 *   2 · the action's manual claim is the scan's own path (the same RPC, method supplier_manual), and the search is the
 *       scoped RPC — the action never reads the guest list to search;
 *   3 · a FAILED search is never drawn as "no guests": the action fails closed, the sheet keeps four honest states;
 *   4 · the name rule's words, and the picked name riding on the answer line;
 *   5 · a pick made with no signal is kept and replayed through the same claim, via 'manual'.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { stripComments } from '@/lib/strip-comments';
import { FIND_MIN_CHARS, SCAN_NAME_COLUMNS, findRefusalWords, firstNameAndInitial, withPickedName } from '@/lib/supplier-scan';

const root = path.join(import.meta.dirname, '..', '..', '..', '..', '..', '..', '..');
const read = (p: string) => stripComments(readFileSync(path.join(root, p), 'utf8'));
const DIR = 'app/vendor-dashboard/on-the-day/live/[eventId]/_components/supplier-scan';
const SCANNER = read(`${DIR}/supplier-scanner.tsx`);
const SHEET = read(`${DIR}/find-by-name.tsx`);
const ACTION = read('app/_actions/supplier-scan-actions.ts');

test('1 · a pick claims through the scanner’s one send — the same claim op, via manual; the sheet never claims', () => {
  assert.match(SCANNER, /const pickFound = \(g: FoundGuest\) => \{[\s\S]{0,160}void send\(g\.guestId, 'manual', g\.name\);/, 'a pick does not go through send');
  assert.equal((SCANNER.match(/supplierScan\(\{ op: 'claim'/g) ?? []).length, 1, 'there is a second claim call on the scanner');
  assert.match(SCANNER, /supplierScan\(\{ op: 'claim', eventId, coverageId: service\.coverageId, raw: token, via \}\)/);
  assert.match(SCANNER, /const token = via === 'manual' \? raw : parseGuestQrPayload\(raw\);/);
  assert.match(SCANNER, /<FindByName[\s\S]{0,200}onPick=\{pickFound\}/, 'the sheet is not mounted on the scanner');
  assert.match(SCANNER, /label="Find by name"/);
  assert.match(SCANNER, /tone="neutral"\s+icon=\{Search\}\s+label="Find by name"/, 'Find by name must be a quiet button — Start scanning is the one main');
  assert.doesNotMatch(SHEET, /op: 'claim'/, 'the sheet claims on its own');
  assert.match(SHEET, /supplierScan\(\{ op: 'find', eventId, coverageId, query: q \}\)/);
});

test('2 · the action’s manual claim is the scan’s own path; the search is the scoped RPC', () => {
  assert.match(ACTION, /case 'find':\s*return \{ op: 'find', result: await findGuests\(req\.eventId, req\.coverageId, req\.query\) \};/);
  assert.match(ACTION, /p_method: manual \? 'supplier_manual' : via === 'nfc' \? 'supplier_nfc' : 'supplier_qr'/);
  assert.equal((ACTION.match(/rpc\('supplier_scan_claim'/g) ?? []).length, 1, 'a second claim RPC call');
  assert.match(ACTION, /const token = manual \? \(UUID_RE\.test\(raw\.trim\(\)\) \? raw\.trim\(\)\.toLowerCase\(\) : null\) : parseGuestQrPayload\(raw\);/);
  const find = ACTION.slice(ACTION.indexOf('async function findGuests'), ACTION.indexOf('async function markReady'));
  assert.match(find, /rpc\('supplier_scan_find', \{ p_event_id: eventId, p_coverage_id: coverageId, p_query: q \}\)/);
  // The guest list is read ONLY for the rows the scoped search returned (the coordinator's full name), never to search.
  assert.match(find, /\.from\('guests'\)\s*\.select\(SCAN_NAME_COLUMNS\)\s*\.eq\('event_id', eventId\)\s*\.in\(\s*'guest_id',\s*rows\.map/);
  assert.doesNotMatch(find, /ilike|\.like\(|textSearch|\.or\(/, 'the action searches the guest list itself');
  assert.doesNotMatch(find, /qr_token|email|phone|mobile/, 'a token or a contact detail rides the search');
});

test('3 · a failed search is never "no guests" — the action fails closed, the sheet has four honest states', () => {
  const find = ACTION.slice(ACTION.indexOf('async function findGuests'), ACTION.indexOf('async function markReady'));
  const failAt = find.indexOf('if (error) {');
  const emptyAt = find.indexOf('guests: []');
  assert.ok(failAt > 0 && emptyAt > failAt, 'the refusal must be handled before any empty answer');
  assert.match(find.slice(failAt, emptyAt), /return \{ ok: false, error: await findRefusalFor\(/);

  for (const state of ['idle', 'searching', 'found', 'failed']) assert.match(SHEET, new RegExp(`state: '${state}'`));
  // Failed: the reason + Try again, as an alert; the "nobody" line is drawn only for a search that answered.
  assert.match(SHEET, /found\.state === 'failed' \? \(\s*<div role="alert"[\s\S]{0,300}label="Try again"/);
  assert.match(SHEET, /\) : found\.guests\.length === 0 \? \(/, '"nobody" must come only after a search that answered');
  assert.match(SHEET, /catch \{[\s\S]{0,200}setFound\(\{ state: 'failed', query: q, error: FIND_FAILED \}\)/, 'a request that died is not said');
  assert.match(SHEET, /navigator\.onLine === false\) \{\s*setFound\(\{ state: 'failed', query: q, error: FIND_NO_SIGNAL \}\)/);
  assert.match(SHEET, /if \(ticket !== asked\.current\) return;/, 'a late reply could replace a newer search');
  assert.match(SHEET, /<Sk /, 'searching must be the skeleton, not a spinner');
  assert.doesNotMatch(SHEET, /animate-spin|animate-pulse/);
});

test('4 · the name rule’s words, and the picked name on the answer line', () => {
  assert.equal(FIND_MIN_CHARS, 2);
  assert.equal(SCAN_NAME_COLUMNS, 'guest_id, first_name, last_name', 'the scanner’s guest read widened past the name');
  assert.equal(firstNameAndInitial('Ana', 'R'), 'Ana R.');
  assert.equal(firstNameAndInitial(' Ana ', null), 'Ana');
  assert.match(findRefusalWords('short_query 22023'), /at least 2 letters/);
  assert.match(findRefusalWords('scanner_off 42501'), /scanner is off/);
  assert.match(findRefusalWords('not_your_booking 42501'), /aren’t booked/);
  assert.equal(findRefusalWords('fetch failed'), 'Couldn’t search just now. Try again.');

  assert.deepEqual(withPickedName({ outcome: 'claimed', number: 4, claimed: 4, total: 9, name: null }, 'Ana R.'), {
    outcome: 'claimed',
    number: 4,
    claimed: 4,
    total: 9,
    name: 'Ana R.',
  });
  assert.deepEqual(withPickedName({ outcome: 'already', number: 1, name: 'Ana Reyes' }, 'Ana R.'), { outcome: 'already', number: 1, name: 'Ana Reyes' }, 'the coordinator’s full name stays');
  assert.deepEqual(withPickedName({ outcome: 'not_guest' }, 'Ana R.'), { outcome: 'not_guest' });
  assert.deepEqual(withPickedName({ outcome: 'claimed', number: 1, claimed: 1, total: 1 }, null), { outcome: 'claimed', number: 1, claimed: 1, total: 1 });
});

test('5 · a pick made with no signal is kept and replayed through the same claim, via manual', async () => {
  const store = new Map<string, string>();
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  };
  try {
    const h = await import('@/lib/offline/service-handlers/supplier-scan-handler');
    const sent: unknown[] = [];
    const send = async (req: unknown) => {
      sent.push(req);
      return { op: 'claim', result: { outcome: 'claimed', number: 3, claimed: 3, total: 10 } };
    };
    h.setSupplierScanViewer('ana');
    const guestId = '0e0e0e0e-0000-4000-8000-000000000001';
    const result = await h.syncOneWith(
      {
        item_id: 'm1',
        event_id: 'E1',
        queued_at: '2026-12-09T06:00:00.000Z',
        retry_count: 0,
        payload: { viewer: 'ana', coverageId: 7, service: 'Photo booth', token: guestId, via: 'manual', scannedAt: '2026-12-09T06:00:00.000Z' },
      },
      send,
    );
    assert.deepEqual(result, { ok: true });
    assert.deepEqual(sent, [{ op: 'claim', eventId: 'E1', coverageId: 7, raw: guestId, via: 'manual' }]);
  } finally {
    delete (globalThis as { window?: unknown }).window;
  }
});
