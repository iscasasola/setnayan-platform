import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import ts from 'typescript';
import { canManageVendor } from '@/lib/vendor-role';
import { DATES_NOTICES, datesRefusal } from './dates-notices';

/**
 * Opening a closed day says what happened. The action is run for real against a stand-in table: a closure removed is
 * "removed" and the couples waiting are told; one that was already gone, or that this step never removes (a booking's
 * own row), is not, and nobody is told a date opened.
 */
const file = join(process.cwd(), 'app/vendor-dashboard/calendar/actions.ts');
const real = createRequire(file);
const code = ts.transpileModule(readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText;

type Row = { block_id: string; block_source: string; vendor_profile_id: string; blocked_at: string; blocked_until: string };
const SHOP = 'shop-1';
const row = (over: Partial<Row> = {}): Row => ({
  block_id: 'b1', block_source: 'manual', vendor_profile_id: SHOP, blocked_at: '2027-03-01T00:00:00+08:00', blocked_until: '2027-03-01T23:59:00+08:00', ...over,
});

async function press(rows: Row[], { inPlace = false, readFails = false, seat = 'owner' as 'owner' | 'admin' | 'viewer' | 'unread' } = {}) {
  const told: string[] = [];
  let later: Promise<unknown> = Promise.resolve();
  const table = () => {
    let del = false;
    let hit = rows.slice();
    const q = {
      select: () => q,
      delete: () => ((del = true), q),
      eq: (k: keyof Row, v: string) => ((hit = hit.filter((r) => r[k] === v)), q),
      in: (k: keyof Row, vs: string[]) => ((hit = hit.filter((r) => vs.includes(r[k]))), q),
      maybeSingle: async () => (readFails ? { data: null, error: { message: 'no' } } : { data: hit[0] ?? null, error: null }),
      then: (ok: (v: unknown) => unknown) => {
        if (del) for (const r of hit) rows.splice(rows.indexOf(r), 1);
        return Promise.resolve({ data: hit, error: null }).then(ok);
      },
    };
    return q;
  };
  const stubs: Record<string, unknown> = {
    '@/lib/supabase/server': { createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'u' } } }) }, from: table }) },
    '@/lib/vendor-profile': { fetchOwnVendorProfile: async () => ({ vendor_profile_id: SHOP, user_id: seat === 'owner' ? 'u' : 'someone-else' }) },
    '@/lib/vendor-role': { canManageVendor, resolveVendorStandingForProfile: async () => { if (seat === 'unread') throw new Error('no'); return { role: seat }; } },
    'next/navigation': { redirect: (to: string) => { throw Object.assign(new Error('went'), { to }); } },
    'next/server': { after: (f: () => Promise<unknown>) => { later = f(); } },
    'next/cache': { revalidatePath: () => {} },
    '@/lib/shop-page-cache': { revalidateShopPage: () => {} },
    '@/lib/vendor-waitlist': { notifyWaitlistForFreedRange: async (_v: string, from: string) => { told.push(from); }, notifyWaitlistForFreedDate: async () => {} },
  };
  const KEEP = new Set(['@/lib/not-available', '@/lib/vendor-dates']);
  const mod = { exports: {} as Record<string, (fd: FormData) => Promise<void>> };
  const req = (id: string) => stubs[id] ?? (KEEP.has(id) ? real(id.replace('@/', `${process.cwd()}/`)) : {});
  new Function('require', 'module', 'exports', code)(req, mod, mod.exports);
  const fd = new FormData();
  fd.set('block_id', 'b1');
  if (inPlace) fd.set('return_to', 'inplace');
  const quiet = console.error;
  console.error = () => {};
  let said: string | null = null;
  try {
    await mod.exports.removeBlock!(fd);
  } catch (e) {
    const to = (e as { to?: string }).to;
    said = to ? new URL(to, 'http://x').searchParams.get('notice') : (e as Error).message;
  } finally {
    console.error = quiet;
  }
  await later;
  return { said, told, left: rows.length };
}

test('a closure that is removed says so, and the couples waiting are told', async () => {
  assert.deepEqual(await press([row()]), { said: 'block_removed', told: ['2027-03-01'], left: 0 });
  assert.deepEqual(await press([row()], { inPlace: true }), { said: null, told: ['2027-03-01'], left: 0 });
});

test('one that was already gone is never called removed; the switch simply reads the day again', async () => {
  assert.deepEqual(await press([]), { said: 'block_gone', told: [], left: 0 });
  assert.deepEqual(await press([], { inPlace: true }), { said: null, told: [], left: 0 });
  assert.equal(DATES_NOTICES.block_gone!.tone, 'note');
  assert.match(datesRefusal('block_gone')!, /already taken off/);
});

test('a row this step does not remove stays, and nobody is told its date opened', async () => {
  assert.deepEqual(await press([row({ block_source: 'booking' })]), { said: 'save_failed', told: [], left: 1 });
  assert.deepEqual(await press([row({ vendor_profile_id: 'shop-2' })]), { said: 'block_gone', told: [], left: 1 });
});

test('a refused read removes nothing', async () => {
  assert.deepEqual(await press([row()], { readFails: true }), { said: 'save_failed', told: [], left: 1 });
});

test('a Shop Manager opens a closed day as the owner does; another seat is told who does it, an unread one to try again', async () => {
  assert.deepEqual(await press([row()], { seat: 'admin' }), { said: 'block_removed', told: ['2027-03-01'], left: 0 });
  assert.deepEqual(await press([row()], { seat: 'viewer' }), { said: 'managers_only', told: [], left: 1 });
  assert.deepEqual(await press([row()], { seat: 'viewer', inPlace: true }), { said: 'managers_only', told: [], left: 1 });
  assert.deepEqual(await press([row()], { seat: 'unread' }), { said: 'save_failed', told: [], left: 1 });
});
