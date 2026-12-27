/** Who may be tagged, and who already is or asked not to be: both lists are read to their end, or nothing is written. */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const id = (n: number) => `g${String(n).padStart(5, '0')}`;
const near = [1, 0, 0];
const far = (n: number) => [0, 10 + n, 0];
const ENROLLED = Array.from({ length: 1001 }, (_, i) => ({ guest_id: id(i), face_vector: i === 1000 ? near : far(i) }));
const world = { marks: [] as { guest_id: string }[], refuse: '', refuseFrom: -1, written: [] as { guest_id: string }[], longest: 0 };
const db = {
  from: (table: string) => {
    let [a, b] = [0, 999];
    let counted = false;
    let ids: string[] | null = null;
    const q: Record<string, unknown> = {
      select: (_c: string, o?: { count?: string }) => ((counted = o?.count === 'exact'), q),
      range: (x: number, y: number) => (([a, b] = [x, Math.min(y, x + 999)]), q),
      in: (_c: string, v: string[]) => ((ids = v), (world.longest = Math.max(world.longest, v.length)), q),
      upsert: async (rows: { guest_id: string }[]) => (world.written.push(...rows), { error: null }),
      then: (ok: (v: unknown) => unknown) => {
        const all = table === 'guest_face_enrollments' ? ENROLLED : table === 'photo_tags' ? world.marks : table === 'guests' ? ENROLLED.filter((g) => ids?.includes(g.guest_id)).map((g) => ({ guest_id: g.guest_id })) : [];
        const refused = table === world.refuse && a === world.refuseFrom;
        return Promise.resolve(refused ? { data: null, error: { message: 'refused' }, count: null } : { data: all.slice(a, b + 1), error: null, count: counted ? all.length : null }).then(ok);
      },
    };
    for (const k of ['eq', 'is', 'not', 'order']) q[k] = () => q;
    return q;
  },
};
const Mod = require('node:module');
const load = Mod._load;
Mod._load = function (request: string, ...rest: unknown[]) {
  if (request === 'server-only') return {};
  if (request === '@/lib/supabase/admin') return { createAdminClient: () => db };
  if (/data-privacy/.test(request)) return { ...(load.call(this, request, ...rest) as object), isDataPrivacyControlActive: async () => true };
  if (request === '@/lib/face-tagging-gate') return { ...(load.call(this, request, ...rest) as object), resolveFaceTagging: async () => ({ mode: 'mode_a' }) };
  return load.call(this, request, ...rest);
};
const run = async (o: Partial<typeof world> = {}) => {
  Object.assign(world, { marks: [], refuse: '', refuseFrom: -1, written: [], longest: 0 }, o);
  const { autoTagCapture } = await import('./face-match');
  const { error } = console;
  console.error = () => {};
  try {
    await autoTagCapture({ eventId: 'e', sourceTable: 'papic_photos', photoId: 'p', faceVectors: [near] });
  } finally {
    console.error = error;
  }
  return world.written.map((t) => t.guest_id);
};

test('the last of 1,001 guests who said yes is found, asked for in parts', async () => {
  assert.deepEqual(await run(), [id(1000)]);
  assert.ok(world.longest <= 100, `${world.longest} ids in one address`);
});

test('a guest whose mark on the photo is past the first page is left alone', async () => {
  const marks = [...Array.from({ length: 1000 }, (_, i) => ({ guest_id: `x${i}` })), { guest_id: id(1000) }];
  assert.deepEqual(await run({ marks }), []);
});

test('a list that is not whole writes nothing', async () => {
  const marks = Array.from({ length: 1500 }, (_, i) => ({ guest_id: `x${i}` }));
  assert.deepEqual(await run({ marks, refuse: 'photo_tags', refuseFrom: 1000 }), []);
  assert.deepEqual(await run({ refuse: 'guest_face_enrollments', refuseFrom: 1000 }), []);
});
