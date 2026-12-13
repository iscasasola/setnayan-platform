/**
 * 🏷 PAPIC PACKS ARE SMALL · MEDIUM · LARGE: NO NUMBER IN A PRODUCT NAME (owner 9 Dec 2026)
 *
 * Migration `*_papic_packs_are_small_medium_large.sql` renames the three Papic packs and their 10 + 1 bundles, and
 * nothing else. Held here, on the full replay:
 *   • each pack and bundle reads its new title, with no digit in a pack's name;
 *   • nothing but the title moved: code, price, bundle count and pack, active flag are what they were;
 *   • 🛡 an admin's own rename survives the migration running again (it matches the title it was written against).
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, MIGRATIONS_DIR, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;

const FILE = fs.readdirSync(MIGRATIONS_DIR).find((f) => f.endsWith('_papic_packs_are_small_medium_large.sql'));

const NEW_TITLES: Record<string, string> = {
  PAPIC_GUEST_150: 'Papic Small',
  PAPIC_GUEST_1K: 'Papic Medium',
  PAPIC_GUEST: 'Papic Large',
  GIFT_BUNDLE_PAPIC_150: 'Papic Small · 10 + 1',
  GIFT_BUNDLE_PAPIC_1K: 'Papic Medium · 10 + 1',
  GIFT_BUNDLE_PAPIC_3000: 'Papic Large · 10 + 1',
};

type Row = {
  service_code: string;
  title: string;
  retail_price_php: string;
  is_active: boolean;
  bundle_of_service_code: string | null;
  bundle_quantity: number | null;
};

async function rows(): Promise<Map<string, Row>> {
  const r = await db.query<Row>(
    `SELECT service_code, title, retail_price_php::text, is_active, bundle_of_service_code, bundle_quantity
       FROM public.platform_retail_catalog_v2 WHERE service_code = ANY($1::text[])`,
    [Object.keys(NEW_TITLES)],
  );
  return new Map(r.rows.map((x) => [x.service_code, x]));
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});

after(async () => {
  await db?.close();
});

test('the migration exists and changes titles only', () => {
  assert.ok(FILE, 'the papic_packs_are_small_medium_large migration is missing');
  const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, FILE!), 'utf8').replace(/--.*$/gm, '');
  assert.match(sql, /SET\s+title\s*=\s*n\.new_title\s+FROM/i, 'it sets the title');
  assert.doesNotMatch(sql, /SET[^;]*,\s*(retail_price_php|is_active|bundle_|service_code|gift_price)/i, 'it sets nothing but the title');
  assert.match(sql, /c\.service_code\s*=\s*n\.service_code\s+AND\s+c\.title\s*=\s*n\.old_title/i, 'it matches the code AND the title it was written against');
  assert.doesNotMatch(sql, /\b(INSERT|DELETE|ALTER|DROP|CREATE)\b/i, 'titles only: no rows added or removed, no schema');
});

test('every Papic pack and bundle reads its new name, and a pack name carries no number', async () => {
  const got = await rows();
  for (const [code, title] of Object.entries(NEW_TITLES)) {
    assert.equal(got.get(code)?.title, title, code);
  }
  for (const code of ['PAPIC_GUEST_150', 'PAPIC_GUEST_1K', 'PAPIC_GUEST']) {
    assert.doesNotMatch(got.get(code)!.title, /\d/, `${code} has a number in its name`);
  }
});

test('nothing but the title moved: each bundle still holds its own pack, active, and costs ten of it', async () => {
  const got = await rows();
  const pairs: Array<[string, string]> = [
    ['GIFT_BUNDLE_PAPIC_150', 'PAPIC_GUEST_150'],
    ['GIFT_BUNDLE_PAPIC_1K', 'PAPIC_GUEST_1K'],
    ['GIFT_BUNDLE_PAPIC_3000', 'PAPIC_GUEST'],
  ];
  for (const [bundle, pack] of pairs) {
    const b = got.get(bundle)!;
    const p = got.get(pack)!;
    assert.equal(b.bundle_of_service_code, pack, bundle);
    assert.equal(b.bundle_quantity, 11, bundle);
    assert.equal(b.is_active, true, bundle);
    assert.equal(p.is_active, true, pack);
    assert.equal(Number(b.retail_price_php), Number(p.retail_price_php) * 10, `${bundle} is ten ${pack} at list`);
  }
});

test('🛡 an admin’s own rename survives the migration running again', async () => {
  await db.exec(`UPDATE public.platform_retail_catalog_v2 SET title = 'Papic Party Pack' WHERE service_code = 'PAPIC_GUEST_1K'`);
  await db.exec(`UPDATE public.platform_retail_catalog_v2 SET title = 'Papic 150' WHERE service_code = 'PAPIC_GUEST_150'`);
  await db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, FILE!), 'utf8'));
  const got = await rows();
  assert.equal(got.get('PAPIC_GUEST_1K')?.title, 'Papic Party Pack', 'an admin’s own name is kept');
  assert.equal(got.get('PAPIC_GUEST_150')?.title, 'Papic Small', 'the old name it was written against is renamed');
  assert.equal(got.get('PAPIC_GUEST')?.title, 'Papic Large', 'running again is a no-op on a renamed row');
});
