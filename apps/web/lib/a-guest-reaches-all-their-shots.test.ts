/**
 * 📸 A GUEST REACHES ALL OF THEIR OWN SHOTS, A PAGE AT A TIME (26 Dec 2026). Only the newest 30 were listed, so an older
 * one could not be deleted by the guest who sent it. The read is walked page by page here against a stand-in that
 * answers the very filters it is sent, so a shot skipped or shown twice fails.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

const need = createRequire(import.meta.url);
{
  const Mod = need('node:module') as { _load: (request: string, ...rest: unknown[]) => unknown };
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    return request === 'server-only' ? {} : load.call(this, request, ...rest);
  };
}
const { readOwnShots, ownShotsPageAfter } = need('./guest-live-gallery') as typeof import('./guest-live-gallery');
const read = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));

type Shot = { id: string; at: string };
/** Answers `.or(<older than>)`, the two orders, the limit and the exact count, as the database would. */
function ledger(tables: Record<'papic_guest_captures' | 'papic_photos', Shot[]>) {
  const from = (table: keyof typeof tables) => {
    const id = table === 'papic_photos' ? 'photo_id' : 'capture_id';
    let list = [...tables[table]];
    const orders: string[] = [];
    const q: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'is', 'in']) q[m] = () => q;
    q.or = (f: string) => {
      const older = /^captured_at\.lt\."([^"]+)",and\(captured_at\.eq\."([^"]+)",(\w+)\.lt\.([0-9a-f-]+)\)$/.exec(f);
      if (older) {
        assert.equal(older[1], older[2]);
        assert.equal(older[3], id);
        list = list.filter((s) => s.at < older[1]! || (s.at === older[1] && s.id < older[4]!));
      }
      return q;
    };
    q.order = (column: string, o: { ascending: boolean }) => (assert.equal(o.ascending, false), orders.push(column), q);
    q.limit = async (n: number) => {
      assert.deepEqual(orders, ['captured_at', id]);
      const data = [...list].sort((a, b) => (a.at === b.at ? (a.id < b.id ? 1 : -1) : a.at < b.at ? 1 : -1)).slice(0, n);
      return { data: data.map((s) => ({ [id]: s.id, thumb_r2_key: `https://media.example/${s.id}.webp`, display_r2_key: null, captured_at: s.at })), error: null, count: list.length };
    };
    return q;
  };
  return { from, rpc: async () => ({ data: [], error: null }) } as unknown as Parameters<typeof readOwnShots>[0];
}
const uuid = (n: number) => `${(n * 7919).toString(16).padStart(8, '0')}-0000-4000-8000-${String(n).padStart(12, '0')}`;
const shots = (from: number, count: number, at: (i: number) => string) => Array.from({ length: count }, (_, i) => ({ id: uuid(from + i), at: at(i) }));
const WHO = { guestId: 'g-1', seatIds: ['seat-1'] };

async function walk(tables: Parameters<typeof ledger>[0]) {
  const seen: string[] = [];
  let pages = 0;
  let after: ReturnType<typeof ownShotsPageAfter> = null;
  for (;;) {
    const page = await readOwnShots(ledger(tables), 'ev-1', WHO, 30, after);
    assert.ok(page);
    pages += 1;
    seen.push(...page.shots.map((s) => s.id));
    if (!page.next) return { seen, pages };
    after = ownShotsPageAfter(page.next);
    assert.ok(after, `a page mark this file made cannot be read back: ${page.next}`);
    assert.ok(pages < 20, 'the pages never end');
  }
}

test('every shot is reached once, from both lanes, even when many share one time', async () => {
  const minute = (i: number) => `2026-12-06T10:${String(59 - (i % 60)).padStart(2, '0')}:00+00:00`;
  // The guest camera keeps the minute only, so a burst shares one time; a page ends in the middle of it.
  const tables = { papic_guest_captures: shots(1, 70, (i) => minute(Math.floor(i / 25))), papic_photos: shots(500, 45, (i) => minute(Math.floor(i / 20))) };
  const { seen, pages } = await walk(tables);
  assert.equal(new Set(seen).size, seen.length, 'a shot is shown twice');
  assert.deepEqual([...seen].sort(), [...tables.papic_guest_captures, ...tables.papic_photos].map((s) => s.id).sort(), 'a shot is never reached');
  assert.equal(pages, 4);
});

test('exactly one page has no next one, and 31 shots have one more', async () => {
  const at = (i: number) => `2026-12-06T10:00:${String(59 - i).padStart(2, '0')}.5+00:00`;
  assert.equal((await walk({ papic_guest_captures: shots(1, 30, at), papic_photos: [] })).pages, 1);
  assert.equal((await walk({ papic_guest_captures: shots(1, 31, at), papic_photos: [] })).pages, 2);
});

test('a page mark that is not one of ours reaches no query', () => {
  const good = `2026-12-06T10:00:00.123456+00:00_${uuid(3)}`;
  assert.deepEqual(ownShotsPageAfter(good), { at: '2026-12-06T10:00:00.123456+00:00', id: uuid(3) });
  for (const bad of ['', 'x', uuid(3), `2026-12-06_${uuid(3)}`, `${good},capture_id.not.is.null`, `2026-12-06T10:00:00+00:00"),or(x_${uuid(3)}`, `${good}\n`]) {
    assert.equal(ownShotsPageAfter(bad), null, bad);
  }
});

test('the older pages answer this guest’s own pass only, and a bad mark or a failed read says so', () => {
  const route = read('app/api/papic/my-shots-save/route.ts');
  const at = ["if (!UUID.test(eventId) || !freshOk || (mark !== null && !after))", 'await readGuestSession({ eventId })', 'if (!session || session.event_id !== eventId)', 'getGuestOwnShots(eventId, session.guest_id, OWN_SHOTS_SHOWN, after)', "if (!page) return NextResponse.json({ error: 'unreadable' }, { status: 503"].map((x) => route.indexOf(x));
  assert.ok(at.every((n, i) => n > 0 && (i === 0 || n > at[i - 1]!)), at.join());
});

test('both lists offer the older ones, and only where the guest’s pass is known', () => {
  const gallery = read('app/[slug]/_components/your-shots-gallery.tsx');
  assert.match(gallery, /wallEventId && qrToken && shots\.next \? \(\s*<YourShotsMore/);
  assert.match(gallery, /older=\{older\}/);
  assert.match(read('app/[slug]/_components/your-shots-strip.tsx'), /older \|\| tiles\.length >= total/);
  assert.match(read('app/papic/guest/page.tsx'), /myShotsNext=\{ownShots\?\.next \?\? null\}/);
  assert.match(read('app/papic/guest/_components/papic-guest-capture.tsx'), /useMoreOfMyShots\(seat \? null : eventId,/);
  assert.match(read('app/papic/guest/_components/my-shots-sheet.tsx'), /\{older \? \(/);
});
