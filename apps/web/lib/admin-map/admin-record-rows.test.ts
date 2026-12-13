/**
 * admin-record-rows.test.ts — the fence, and the ruling surviving the cap.
 *
 * Two things are pinned here and they fail in opposite directions:
 *  · a contact detail must never reach a result row (the owner's fence), and
 *  · a matching GUEST must never be squeezed out by louder categories, which
 *    is the ruling this whole feature exists to serve.
 *
 * Both are executed against the shipped function, never described beside it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  toAdminRecordRows,
  redactContactDetail,
  looksLikeContactDetail,
  MAX_ADMIN_RECORD_ROWS,
  type AdminRecordSearchGroup,
  toAdminRecordGroups,
  PEOPLE_SEARCH_GROUPS,
} from './admin-record-rows';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const hit = (over: Partial<{ id: string; type: string; title: string; sub: string; href: string; score: number }> = {}) => ({
  id: over.id ?? 'S89G-AAAAAAAAAA',
  type: over.type ?? 'guest',
  title: over.title ?? 'Maria Dela Cruz',
  sub: over.sub ?? 'Replied yes · Ana & Marco',
  href: over.href ?? '/admin/accounts?tab=events&q=S89E-1',
  score: over.score ?? 50,
});

const group = (category: string, hits: ReturnType<typeof hit>[]): AdminRecordSearchGroup => ({
  category,
  hits,
});

/* ── THE FENCE ──────────────────────────────────────────────────────────── */

test('an email address never reaches a result row', () => {
  const rows = toAdminRecordRows([
    group('Users', [hit({ type: 'user', title: 'Ana Reyes', sub: 'ana.reyes@example.com' })]),
  ]);
  assert.equal(rows.length, 1, 'the row itself must still be findable');
  const row = rows[0]!;
  assert.equal(row.title, 'Ana Reyes', 'the NAME is what identifies the record');
  assert.equal(row.detail, '', 'a contact detail must not be shown');
});

test('an email EMBEDDED in an otherwise fine subtitle drops the whole subtitle', () => {
  // Partial redaction is the tempting version and the wrong one: it leaves
  // whatever the pattern did not recognise still on screen.
  const rows = toAdminRecordRows([
    group('Guests', [hit({ sub: 'Replied yes · maria@example.com · Ana & Marco' })]),
  ]);
  assert.equal(rows[0]!.detail, '');
});

test('a phone number never reaches a result row', () => {
  for (const phone of ['+63 917 555 0142', '09175550142', '(02) 8555 0142 21']) {
    assert.equal(looksLikeContactDetail(phone), true, `not caught: ${phone}`);
    assert.equal(redactContactDetail(`Replied yes · ${phone}`), '');
  }
});

test('a DATE in a subtitle is not mistaken for a phone number', () => {
  // The false positive a seven-digit floor actually had. A celebration named
  // for its date is ordinary, and redacting it would be this guard crying wolf
  // on every one of them.
  const keep = 'Replied yes · Wedding 2026-08-27';
  assert.equal(looksLikeContactDetail(keep), false);
  assert.equal(redactContactDetail(keep), keep);
});

test('an ordinary status subtitle survives untouched', () => {
  const rows = toAdminRecordRows([group('Guests', [hit({ sub: 'Replied yes · Ana & Marco' })])]);
  assert.equal(rows[0]!.detail, 'Replied yes · Ana & Marco');
});

/* ── THE RULING SURVIVING THE CAP ───────────────────────────────────────── */

test('a matching guest is still offered when louder categories fill the cap', () => {
  /*
    The search returns vendors FIRST and caps each arm at 6. A plain "sort by
    score, take the top N" therefore spends every slot before the guest arm is
    even read — and the one thing the owner's ruling is about disappears with
    no symptom but an absence.
  */
  const vendors = Array.from({ length: 6 }, (_, i) =>
    hit({ id: `V${i}`, type: 'vendor', title: `Shop ${i}`, score: 100 }),
  );
  const users = Array.from({ length: 6 }, (_, i) =>
    hit({ id: `U${i}`, type: 'user', title: `User ${i}`, score: 100 }),
  );
  const guest = hit({ id: 'G1', type: 'guest', title: 'Maria Dela Cruz', score: 1 });

  const rows = toAdminRecordRows([
    group('Vendors', vendors),
    group('Users', users),
    group('Guests', [guest]),
  ]);

  // The guest scores LOWEST of all thirteen — which is the point: if this
  // passes for the wrong reason the test is worthless.
  assert.equal(
    Math.min(...[...vendors, ...users, guest].map((h) => h.score)),
    guest.score,
    'fixture no longer makes the guest the weakest match',
  );
  assert.ok(
    rows.some((r) => r.kind === 'guest' && r.title === 'Maria Dela Cruz'),
    'the guest was squeezed out by louder categories',
  );
});

test('every category that matched is represented before any category repeats', () => {
  const rows = toAdminRecordRows([
    group('Vendors', [hit({ id: 'V0', type: 'vendor', score: 100 }), hit({ id: 'V1', type: 'vendor', score: 99 })]),
    group('Guests', [hit({ id: 'G0', type: 'guest', score: 2 })]),
  ]);
  const firstTwo = rows.slice(0, 2).map((r) => r.category);
  assert.deepEqual(firstTwo, ['Vendors', 'Guests']);
});

test('the remainder is ordered by score', () => {
  const rows = toAdminRecordRows([
    group('Guests', [
      hit({ id: 'A', score: 10 }),
      hit({ id: 'B', score: 90 }),
      hit({ id: 'C', score: 50 }),
    ]),
  ]);
  assert.deepEqual(rows.map((r) => r.id), ['A', 'B', 'C'], 'best-of-category first, then by score');
});

/* ── ORDINARY FLOORS ────────────────────────────────────────────────────── */

test('the cap is honoured', () => {
  const many = Array.from({ length: 6 }, (_, i) => hit({ id: `X${i}` }));
  const rows = toAdminRecordRows([
    group('Vendors', many),
    group('Events', many),
    group('Guests', many),
  ]);
  assert.ok(rows.length <= MAX_ADMIN_RECORD_ROWS, `offered ${rows.length} rows`);
});

test('a hit with no destination is not offered', () => {
  // A row that opens nowhere is the defect the search`s required href exists to
  // prevent; this is the floor for a future arm that forgets.
  const rows = toAdminRecordRows([group('Guests', [hit({ href: '' })])]);
  assert.deepEqual(rows, []);
});

test('no results, or a refused read, yields no rows rather than throwing', () => {
  assert.deepEqual(toAdminRecordRows([]), []);
  assert.deepEqual(toAdminRecordRows(null), []);
  assert.deepEqual(toAdminRecordRows(undefined), []);
  assert.deepEqual(toAdminRecordRows([group('Guests', [])]), []);
});

/* ═══════════════════════════════════════════════════════════════════════════
   THE PEOPLE PAGE'S SEARCH (board 1, owner 2026-12-11 "FIND AND HELP ANYONE")
   ═══════════════════════════════════════════════════════════════════════════ */


const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const readSrc = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));

const pageHit = (over: Record<string, unknown>) => ({ ...hit(), ...over }) as ReturnType<typeof hit> & Record<string, unknown>;

test('the page draws People · Shops · Events · Guests in that order, and nothing ⌘K-only', () => {
  const out = toAdminRecordGroups(
    [
      { category: 'Guests', hits: [pageHit({ type: 'guest', recordHref: '/admin/events/S89E-1?find=Maria#door', matched: 'email' })] },
      { category: 'Orders', hits: [pageHit({ type: 'order', href: '/admin/payments?q=S89O-1' })] },
      { category: 'Suppliers', hits: [pageHit({ type: 'vendor', title: 'Lira Catering', recordHref: '/admin/vendors/v1', matched: 'contact email' })] },
      { category: 'Events', hits: [pageHit({ type: 'event', recordHref: '/admin/events/S89E-2', matched: 'host’s email' })] },
      { category: 'People', hits: [pageHit({ type: 'user', recordHref: '/admin/users/u1', matched: 'mobile number' })] },
      { category: 'Taxonomy', hits: [pageHit({ type: 'taxonomy' })] },
    ],
    'mar',
  );
  assert.deepEqual(out.groups.map((g) => g.label), ['People', 'Shops', 'Events', 'Guests']);
  assert.equal(out.failed, false);
  assert.equal(out.exact, null);
  const [people, shops, events, guests] = out.groups;
  assert.equal(people!.rows[0]!.matched, 'Matched mobile number');
  assert.equal(shops!.rows[0]!.matched, 'Matched contact email');
  assert.equal(events!.rows[0]!.matched, 'Matched host’s email');
  // A guest opens their event's Door with the name filled in; the palette's own href is not used here.
  assert.equal(guests!.rows[0]!.href, '/admin/events/S89E-1?find=Maria#door');
  assert.equal(people!.rows[0]!.href, '/admin/users/u1');
  assert.equal(people!.showAllHref, '/admin/accounts?tab=users&q=mar');
  assert.equal(shops!.showAllHref, '/admin/accounts?tab=vendors&q=mar');
  assert.equal(events!.showAllHref, '/admin/accounts?tab=events&q=mar');
  assert.equal(guests!.showAllHref, null, 'Guests has no Show all');
});

test('a person found by a payment reference stays in ⌘K (ruling 6)', () => {
  const out = toAdminRecordGroups(
    [{ category: 'People', hits: [pageHit({ type: 'user', recordHref: '/admin/users/u1', matched: 'payment reference' })] }],
    '1234567',
  );
  assert.equal(out.groups.length, 0);
});

test('no row renders a contact value — not in the title, the line or the Matched word', () => {
  const out = toAdminRecordGroups(
    [
      { category: 'People', hits: [pageHit({ type: 'user', title: 'ana@example.com', sub: '0917 123 4567', recordHref: '/admin/users/u1', matched: 'email' })] },
      { category: 'Guests', hits: [pageHit({ type: 'guest', sub: 'Replied yes · ana@example.com', matched: 'mobile number' })] },
    ],
    'ana@example.com',
  );
  for (const g of out.groups) {
    for (const r of g.rows) {
      for (const text of [r.title, r.detail, r.matched]) {
        assert.ok(!looksLikeContactDetail(text), `a row shows a contact value: "${text}"`);
      }
    }
  }
});

test('a failed kind is named and the others stay; every kind failed is the error state, never "No match"', () => {
  const partly = toAdminRecordGroups(
    [
      { category: 'People', hits: [pageHit({ type: 'user', recordHref: '/admin/users/u1', matched: 'name' })] },
      { category: 'Guests', hits: [], failed: true },
    ],
    'mar',
  );
  assert.deepEqual(partly.groups.map((g) => [g.label, g.failed]), [['People', false], ['Guests', true]]);
  assert.equal(partly.failed, false);

  const all = toAdminRecordGroups(
    PEOPLE_SEARCH_GROUPS.map((g) => ({ category: g.category, hits: [], failed: true })),
    'mar',
  );
  assert.equal(all.failed, true, 'every read failed must be the error state');
  assert.equal(toAdminRecordGroups([], 'zzyx').failed, false, 'nothing found is not a failure');
  assert.equal(toAdminRecordGroups([], 'zzyx').groups.length, 0);
});

test('a whole ID that finds one record is exact (opened at once); a failed ID read is the error state', () => {
  const one = toAdminRecordGroups(
    [{ category: 'Exact ID', hits: [pageHit({ type: 'event', recordHref: '/admin/events/S89E-4K7Q2M9XTB', matched: 'ID' })] }],
    'S89E-4K7Q2M9XTB',
  );
  assert.equal(one.exact?.href, '/admin/events/S89E-4K7Q2M9XTB');
  assert.equal(one.groups[0]!.label, 'Exact ID');
  assert.equal(one.groups[0]!.rows[0]!.matched, 'Matched ID');
  // An order ID is ⌘K's: not opened from here.
  const order = toAdminRecordGroups([{ category: 'Exact ID', hits: [pageHit({ type: 'order', matched: 'ID' })] }], 'S89O-1');
  assert.equal(order.exact, null);
  assert.equal(order.groups.length, 0);
  assert.equal(toAdminRecordGroups([{ category: 'Exact ID', hits: [], failed: true }], 'S89E-1').failed, true);
});

test('the palette rows are unchanged by the page presentation', () => {
  const rows = toAdminRecordRows([group('Guests', [hit()])]);
  assert.deepEqual(Object.keys(rows[0]!).sort(), ['category', 'detail', 'href', 'id', 'kind', 'title']);
  assert.equal(rows[0]!.href, '/admin/accounts?tab=events&q=S89E-1', 'the palette must keep its own guest href');
});

/* ── THE WIRING: the page calls the shipped read, and no second search ── */

test('the People page calls searchAdminRecords and writes no search of its own', () => {
  const comp = readSrc('app/admin/accounts/_components/people-search.tsx');
  assert.match(comp, /import \{ searchAdminRecords \} from '\.\.\/\.\.\/_components\/record-search'/);
  assert.match(comp, /searchAdminRecords\(word\)/, 'the read is imported but never called');
  assert.match(comp, /toAdminRecordGroups\(groups, word\)/, 'the answer never becomes the page groups');
  assert.doesNotMatch(comp, /createAdminClient|createClient\(|\.from\(['"]|fetchUgatSearch|ugatSearch\(/, 'a second search');
  assert.match(comp, /placeholder=\{PEOPLE_SEARCH_PLACEHOLDER\}/);
  assert.match(comp, /PEOPLE_SEARCH_PLACEHOLDER = 'Search people, shops, events'/);
  // A row renders only what the redacting layer produced.
  for (const field of ['r.email', 'r.mobile', 'r.phone', 'r.address', 'r.sub']) {
    assert.doesNotMatch(comp, new RegExp(field.replace('.', '\\.')), `a row renders ${field}`);
  }
  // Ruling 5: the address carries the ID and opened=1 BEFORE the record opens.
  const replaceAt = comp.indexOf("params.set('opened', '1')");
  const pushAt = comp.indexOf('router.push(next.exact.href)');
  assert.ok(replaceAt > 0 && pushAt > replaceAt, 'the exact ID opens without leaving the ID in the address first');
  assert.match(comp, /!openedRef\.current/, 'Back would open the record again');

  const page = readSrc('app/admin/accounts/page.tsx');
  assert.match(page, /<PeopleSearch find=\{find\}/, 'the search is not mounted on the People page');
  assert.match(page, /\{searching \? null :/, 'the view is still drawn under the results');
});

test('the shared record-search door still exports exactly one read', () => {
  const src = readSrc('app/admin/_components/record-search.ts');
  const exported = [...src.matchAll(/export\s+async\s+function\s+(\w+)/g)].map((m) => m[1]);
  assert.deepEqual(exported, ['searchAdminRecords']);
});
