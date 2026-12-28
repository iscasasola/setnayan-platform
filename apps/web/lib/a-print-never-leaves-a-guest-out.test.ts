/** 🎟 A file of the guests' codes holds every one of them, or there is no file: a code that would not draw is asked for once more, then refused in words. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

const guest = (id: string, name: string) => ({
  guest_id: id, event_id: 'e', first_name: name, last_name: 'Lab', qr_token: `t-${id}`, role: 'guest', extra_roles: [], march: [], rsvp_status: 'attending',
  plus_one_of_guest_id: null, plus_one_name_confirmed_at: null, entry_source: 'host_seeded', passed_away: false, deleted_at: null,
});
const GUESTS = [guest('a', 'Ana'), guest('b', 'Ben'), guest('c', 'Cora')];
const chain = (rows: unknown): unknown =>
  new Proxy(function () {}, {
    get: (_t, k) => (k === 'then' ? (ok: (v: unknown) => void) => ok({ data: rows, error: null, count: Array.isArray(rows) ? rows.length : 0 }) : chain(rows)),
    apply: () => chain(rows),
  });
/** How many times each guest's code still refuses to be drawn, and every time one was asked for. */
const world = { fails: {} as Record<string, number>, asked: [] as string[] };
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only') return {};
    if (request === '@/lib/supabase/admin') return { createAdminClient: () => ({ from: (t: string) => chain(t === 'guests' ? GUESTS : []) }) };
    const real = load.call(this, request, ...rest);
    if (!/(^|\/)qr$/.test(request) || !real.renderInvitationQrPng) return real;
    return {
      ...real,
      renderInvitationQrPng: async ({ qrToken }: { qrToken: string }) => {
        world.asked.push(qrToken);
        if ((world.fails[qrToken] ?? 0) > 0) {
          world.fails[qrToken]! -= 1;
          throw new Error('no picture');
        }
        return Buffer.from('png');
      },
    };
  };
}
const SET = { event: { event_id: 'e', slug: 'lab', print_details: null }, appUrl: 'https://x.test', ownerSlug: null, qrLook: { shape: 'square' } };
async function sheet(fails: Record<string, number>, opts: Record<string, unknown> = {}) {
  Object.assign(world, { fails, asked: [] });
  const { loadGuestPasses } = await import('./print-set.server');
  return loadGuestPasses(SET as never, { width: 100, ...opts });
}

test('a code that fails once is drawn the second time, and everyone is in the file', async () => {
  const r = await sheet({ 't-b': 1 });
  assert.equal(r.measured, true);
  assert.equal(r.passes.length, 3);
  assert.equal(Object.keys(r.images).length, 3);
  assert.deepEqual(world.asked, ['t-a', 't-b', 't-b', 't-c']);
});

test('a code that fails twice: no file at all, for the passes and for the sheet, and the words say what happened', async () => {
  const { guestFileRefusal } = await import('./print-set.server');
  for (const opts of [{}, { ticketsOnly: true }]) {
    const r = await sheet({ 't-b': 9 }, opts);
    assert.deepEqual([r.measured, r.passes.length, Object.keys(r.images).length], [false, 0, 0]);
    assert.equal(guestFileRefusal(r), 'A guest’s QR code could not be drawn just now, so nothing was saved. Please try again.');
  }
  assert.equal(guestFileRefusal({}), 'We could not read your guest list just now. Please try again.');
});

test('a guest outside the page being shown is listed without a code drawn, and is no failure', async () => {
  const r = await sheet({ 't-c': 9 }, { drawOnly: { from: 0, count: 2 } });
  assert.deepEqual([r.measured, r.passes.length, world.asked.length], [true, 3, 2]);
});

test('every file of the guests refuses with those words: the sheet, the passes, one guest’s pass, and Everything', () => {
  const route = stripComments(readFileSync(join(process.cwd(), 'app/api/hub-print/[piece]/route.ts'), 'utf8'));
  assert.equal((route.match(/new NextResponse\(guestFileRefusal\(/g) ?? []).length, 4);
});
