/**
 * A package is several rows of one shop on one event. "The shop's booking here" is asked for through one reader, which
 * answers with the main line; asking the table for a single row fails as soon as there is a package.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readShopsMainLine } from './shops-main-line';

type Row = Record<string, unknown> & { vendor_id: string };
const line = (vendor_id: string, more: Partial<Row> = {}): Row => ({
  vendor_id, status: 'contracted', package_role: null, archived_at: null, created_at: '2026-12-01T00:00:00Z', ...more,
});
const seen: string[] = [];
function table(rows: Row[], error: { message: string } | null = null) {
  let out = rows;
  const q: Record<string, unknown> = {
    select: (c: string) => (seen.push(c), q),
    eq: () => q,
    is: (col: string) => ((out = out.filter((r) => r[col] === null)), q),
    order: () => q,
    limit: () => Promise.resolve(error ? { data: null, error } : { data: out, error: null }),
  };
  return { from: () => q } as never;
}
const at = { eventId: 'e', vendorProfileId: 's' };
const read = (rows: Row[], o?: { onlyLive?: boolean }) => readShopsMainLine<{ vendor_id: string }>(table(rows), at, 'vendor_id', o);

test('a booked package answers with its main line, whatever order its rows come in', async () => {
  const rows = [line('dessert', { package_role: 'covered' }), line('main', { package_role: 'anchor' }), line('buffet', { package_role: 'covered' })];
  for (const r of [rows, [...rows].reverse()]) assert.equal((await read(r)).row?.vendor_id, 'main');
});

test('one row is that row, none is null, and a removed one is left out only when asked', async () => {
  assert.equal((await read([line('own')])).row?.vendor_id, 'own');
  assert.deepEqual(await read([]), { row: null, error: null });
  const gone = [line('gone', { archived_at: '2026-12-02T00:00:00Z', status: 'considering' })];
  assert.equal((await read(gone)).row?.vendor_id, 'gone');
  assert.equal((await read(gone, { onlyLive: true })).row, null);
});

test('a refused read is told apart from "not on the event"', async () => {
  const said = await readShopsMainLine(table([], { message: 'refused' }), at, 'vendor_id');
  assert.equal(said.error?.message, 'refused');
});

const READERS: Record<string, number> = {
  'app/(shell)/explore/actions.ts': 1,
  'app/vendor-dashboard/clients/[eventId]/actions.ts': 1,
  'app/vendor-dashboard/on-the-day/page.tsx': 1,
  'app/proposals/[publicId]/page.tsx': 1,
  'app/_components/appointments-actions.ts': 1,
  'app/v/[slug]/inquiry-actions.ts': 1,
  'app/vendor-invite/[slug]/actions.ts': 1,
  'lib/reusable-bookings.server.ts': 2,
  'lib/supplier-offline/engine.server.ts': 1,
  'lib/vendor-couple-invite.ts': 1,
  'lib/vendor-thread-stage.ts': 1,
  'app/_components/chat/cards/deal-end-calls.ts': 1,
  'app/dashboard/[eventId]/vendors/[vendorId]/review/page.tsx': 1,
  'app/vendor-dashboard/messages/[threadId]/questions-actions.ts': 1,
  'lib/vendor-forms-on-booking.server.ts': 1,
  'lib/their-event.server.ts': 1,
};
/** `.from('event_vendors')` … by event and by shop … `.maybeSingle()` or `.single()`, within one chain of calls. */
const singleRowReads = (src: string) =>
  [...src.matchAll(/\.from\('event_vendors'\)((?:(?!\.from\(|;)[^])*?)\.(?:maybeSingle|single)\(\)/g)].filter(
    (m) => /\.eq\('event_id'/.test(m[1]!) && /\.eq\('marketplace_vendor_id'/.test(m[1]!) && !/\.insert\(/.test(m[1]!),
  );

test('the measure sees such a read', () => {
  assert.equal(singleRowReads(`db.from('event_vendors').select('x').eq('event_id', e).eq('marketplace_vendor_id', s).maybeSingle();`).length, 1);
  assert.equal(singleRowReads(`db.from('event_vendors').select('x').eq('vendor_id', v).maybeSingle();`).length, 0);
});

for (const [file, count] of Object.entries(READERS)) {
  test(`${file} asks the one reader`, () => {
    const src = readFileSync(join(process.cwd(), file), 'utf8');
    assert.equal((src.match(/await readShopsMainLine<|readShopsMainLine<\{/g) ?? []).length >= count, true);
    assert.equal(singleRowReads(src).length, 0, 'a single row is asked of the table by event and shop');
  });
}

/** Where a read says which of the shop's rows it means: by the package role, by the card, or by the category. */
const saysWhich = (chain: string) => /\.(?:or|eq|order)\('package_role|\.eq\('(?:category|service_id)'/.test(chain);

test('nowhere in the app is one row of a shop on an event taken without saying which', () => {
  const files = ['app', 'lib'].flatMap((dir) =>
    (readdirSync(join(process.cwd(), dir), { recursive: true }) as string[])
      .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
      .map((f) => join(dir, f)),
  );
  assert.ok(files.length > 1000, 'the app was not read');
  const found = files.flatMap((f) =>
    singleRowReads(readFileSync(join(process.cwd(), f), 'utf8')).filter((m) => !saysWhich(m[1]!)).map(() => f),
  );
  assert.deepEqual(found, [], 'use readShopsMainLine (lib/shops-main-line.ts)');
});

test('a door that adds the shop to an event writes nothing when it could not read whether it is there', () => {
  const src = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8').replace(/\s+/g, ' ');
  const stops: [string, RegExp][] = [
    ['app/(shell)/explore/actions.ts', /if \(existingError\) \{[^}]*return \{ status: 'error', message: 'We couldn’t check your suppliers/],
    ['lib/vendor-couple-invite.ts', /if \(existingError\) \{[^}]*return \{ status: 'unread' \}/],
    ['app/vendor-invite/[slug]/actions.ts', /if \(result\.status === 'unread'\) backToInvite\(slug, 'unread', scope\)/],
    ['app/vendor-invite/[slug]/page.tsx', /unread: 'We couldn’t check your suppliers/],
    ['lib/reusable-bookings.server.ts', /if \(dupError\) return couldNotCheck\(/],
    ['lib/reusable-bookings.server.ts', /if \(existingError\) return couldNotCheck\(/],
    ['app/v/[slug]/inquiry-actions.ts', /if \(evRowError\) \{[^}]*reportEventVendorFault\('read', evRowError, null\); \} else if \(evRow\?\.vendor_id\)/],
  ];
  for (const [f, stop] of stops) assert.match(src(f), stop, f);
});
