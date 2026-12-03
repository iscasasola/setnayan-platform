/**
 * PORTFOLIO DELETE IS FOR GOOD — the two database steps (owner 3 Dec 2026, DECISION_LOG "PORTFOLIO DELETE IS FOR
 * GOOD"; migration `portfolio_delete_for_good`). Run against the replayed schema, as the shop owner's own session:
 *
 *   1 · BOTH FUNCTIONS ARE OWNER-ONLY — another shop's owner is answered `not_owner` and nothing changes; anon cannot
 *       call either.
 *   2 · AN ALBUM PHOTO IS HIDDEN, NEVER DELETED — the row stays with its credits_spent untouched (the import credit is not
 *       returned), its size leaves the storage meter, and its page copy leaves the page (the shipped trigger).
 *   3 · A FILED PHOTO IS NEVER DELETED — an album photo filed into a client's event files (by its key, or by its page
 *       copy) is left visible; its view counts and a page photo's are kept while it is filed, on the page or on a card.
 *   4 · the view counts of a photo that is really gone are forgotten.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;
let ownerA: string;
let ownerB: string;
let shopA: string;
let shopB: string;
let eventId: string;

async function newUser(email: string): Promise<string> {
  const r = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type', 'vendor')) RETURNING id`,
    [email],
  );
  return r.rows[0]!.id;
}

async function shopOf(userId: string, name: string): Promise<string> {
  const existing = await db.query<{ vendor_profile_id: string }>(`SELECT vendor_profile_id FROM public.vendor_profiles WHERE user_id = $1`, [userId]);
  if (existing.rows[0]) return existing.rows[0].vendor_profile_id;
  const r = await db.query<{ vendor_profile_id: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services) VALUES ($1, $2, 'Manila', ARRAY['photography']::text[]) RETURNING vendor_profile_id`,
    [userId, name],
  );
  return r.rows[0]!.vendor_profile_id;
}

async function asUser<T>(uid: string | null, fn: () => Promise<T>, role: 'authenticated' | 'anon' = 'authenticated'): Promise<T> {
  await setAuthUid(db, uid);
  await db.exec(`SET ROLE ${role}`);
  try {
    return await fn();
  } finally {
    await db.exec(`RESET ROLE`);
    await setAuthUid(db, null);
  }
}

type Answer = { status: string; forgotten?: number; removed?: Array<{ photo_id: string; key: string; page_ref: string | null }> };
const forget = (uid: string, shop: string, refs: string[]) =>
  asUser(uid, async () => (await db.query<{ j: Answer }>(`SELECT public.shop_portfolio_forget_views($1, $2::text[]) AS j`, [shop, refs])).rows[0]!.j);
const removeAlbum = (uid: string, shop: string, ids: string[]) =>
  asUser(uid, async () => (await db.query<{ j: Answer }>(`SELECT public.shop_album_photos_remove($1, $2::uuid[]) AS j`, [shop, ids])).rows[0]!.j);

let seq = 0;
async function albumPhoto(shop: string): Promise<{ id: string; key: string }> {
  seq += 1;
  const key = `r2://setnayan-media/papic/vendor-${shop}/portfolio/${eventId}/a${seq}.jpg`;
  const r = await db.query<{ photo_id: string }>(
    `INSERT INTO public.vendor_papic_portfolio_photos (vendor_profile_id, event_id, r2_object_key, credits_spent, nsfw_checked, size_bytes)
     VALUES ($1, $2, $3, 3, TRUE, 5000) RETURNING photo_id`,
    [shop, eventId, key],
  );
  return { id: r.rows[0]!.photo_id, key };
}

async function album(id: string): Promise<{ hidden_at: string | null; credits_spent: number; size_bytes: number | null } | undefined> {
  const r = await db.query<{ hidden_at: string | null; credits_spent: number; size_bytes: string | null }>(
    `SELECT hidden_at, credits_spent, size_bytes::text FROM public.vendor_papic_portfolio_photos WHERE photo_id = $1`,
    [id],
  );
  const row = r.rows[0];
  return row ? { hidden_at: row.hidden_at, credits_spent: Number(row.credits_spent), size_bytes: row.size_bytes === null ? null : Number(row.size_bytes) } : undefined;
}

async function fileLinked(shop: string, ref: string): Promise<void> {
  await db.query(
    `INSERT INTO public.event_supplier_files (event_id, vendor_profile_id, grp, kind, portfolio_ref, file_name) VALUES ($1, $2, 'linked', 'photo', $3, 'filed.jpg')`,
    [eventId, shop, ref],
  );
}

async function views(shop: string, key: string): Promise<number> {
  const r = await db.query<{ n: string }>(
    `SELECT (SELECT COUNT(*) FROM public.vendor_portfolio_photo_views WHERE vendor_profile_id = $1 AND photo_key = $2)
          + (SELECT COUNT(*) FROM public.vendor_portfolio_photo_view_days WHERE vendor_profile_id = $1 AND photo_key = $2) AS n`,
    [shop, key],
  );
  return Number(r.rows[0]!.n);
}

async function seedViews(shop: string, key: string): Promise<void> {
  await db.query(`INSERT INTO public.vendor_portfolio_photo_views (vendor_profile_id, photo_key, views) VALUES ($1, $2, 4)`, [shop, key]);
  await db.query(
    `INSERT INTO public.vendor_portfolio_photo_view_days (vendor_profile_id, photo_key, viewer_hash, viewed_on) VALUES ($1, $2, $3, CURRENT_DATE)`,
    [shop, key, 'a'.repeat(64)],
  );
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await setAuthUid(db, null);
  ownerA = await newUser('pdfg-a@test.test');
  ownerB = await newUser('pdfg-b@test.test');
  shopA = await shopOf(ownerA, 'For Good A');
  shopB = await shopOf(ownerB, 'For Good B');
  const ev = await db.query<{ event_id: string }>(`INSERT INTO public.events (display_name, event_type) VALUES ('For good event', 'celebration') RETURNING event_id`);
  eventId = ev.rows[0]!.event_id;
  // A shop files only for an event it talks to (the filing trigger).
  await db.query(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, created_by_user_id) VALUES ($1, $2, $3)`, [eventId, shopA, ownerA]);
});

after(async () => {
  await db?.close();
});

test('replay applies every migration incl. portfolio_delete_for_good (no unapplied files)', () => {
  assert.equal(replay.applied, replay.total);
});

test('1 · both functions refuse a caller who is not the shop owner — and anon cannot call them', async () => {
  const a = await albumPhoto(shopA);
  const gone = `r2://setnayan-media/vendors/${shopA}/portfolio/gone-1.jpg`;
  await seedViews(shopA, gone);
  assert.equal((await removeAlbum(ownerB, shopA, [a.id])).status, 'not_owner');
  assert.equal((await forget(ownerB, shopA, [gone])).status, 'not_owner');
  assert.equal((await album(a.id))?.hidden_at, null, 'another shop’s owner hid this shop’s album photo');
  assert.equal(await views(shopA, gone), 2, 'another shop’s owner forgot this shop’s view counts');
  for (const call of [
    () => db.query(`SELECT public.shop_album_photos_remove($1, $2::uuid[])`, [shopA, [a.id]]),
    () => db.query(`SELECT public.shop_portfolio_forget_views($1, $2::text[])`, [shopA, [gone]]),
  ]) {
    await assert.rejects(asUser(null, call, 'anon'), /permission denied/i, 'anon could call a Portfolio delete step');
  }
});

test('2 · an album photo is hidden, never deleted; credits_spent stays; its size leaves the meter; its page copy leaves the page', async () => {
  const a = await albumPhoto(shopA);
  const pageRef = `r2://setnayan-media/vendors/${shopA}/portfolio/from-album/${eventId}-x${seq}.jpg`;
  await db.query(
    `INSERT INTO public.supplier_page_photo_notices (photo_id, vendor_profile_id, event_id, page_ref) VALUES ($1, $2, $3, $4)`,
    [a.id, shopA, eventId, pageRef],
  );
  await db.query(`UPDATE public.vendor_profiles SET portfolio_r2_keys = ARRAY[$2]::text[] WHERE vendor_profile_id = $1`, [shopA, pageRef]);
  const j = await removeAlbum(ownerA, shopA, [a.id]);
  assert.equal(j.status, 'ok');
  assert.deepEqual(j.removed?.map((r) => [r.photo_id, r.key, r.page_ref]), [[a.id, a.key, pageRef]], 'the removed keys did not come back for the file delete');
  const row = await album(a.id);
  assert.ok(row, 'the album row was hard-deleted');
  assert.notEqual(row!.hidden_at, null, 'the album row was not hidden');
  assert.equal(row!.credits_spent, 3, 'the import credit was given back');
  assert.equal(row!.size_bytes, 0, 'the removed photo still counts on the storage meter');
  const page = await db.query<{ k: string[] }>(`SELECT portfolio_r2_keys AS k FROM public.vendor_profiles WHERE vendor_profile_id = $1`, [shopA]);
  assert.deepEqual(page.rows[0]!.k, [], 'the page copy stayed on the page');
  // A second press finds nothing left to hide.
  assert.deepEqual((await removeAlbum(ownerA, shopA, [a.id])).removed, []);
});

test('3 · a filed photo is never deleted — by its album key, by its page copy, and its view counts stay', async () => {
  const byKey = await albumPhoto(shopA);
  await fileLinked(shopA, byKey.key);
  const byCopy = await albumPhoto(shopA);
  const copyRef = `r2://setnayan-media/vendors/${shopA}/portfolio/from-album/${eventId}-y${seq}.jpg`;
  await db.query(
    `INSERT INTO public.supplier_page_photo_notices (photo_id, vendor_profile_id, event_id, page_ref) VALUES ($1, $2, $3, $4)`,
    [byCopy.id, shopA, eventId, copyRef],
  );
  await fileLinked(shopA, copyRef);
  const j = await removeAlbum(ownerA, shopA, [byKey.id, byCopy.id]);
  assert.equal(j.status, 'ok');
  assert.deepEqual(j.removed, [], 'a filed album photo was removed');
  assert.equal((await album(byKey.id))?.hidden_at, null);
  assert.equal((await album(byCopy.id))?.hidden_at, null);

  const filed = `r2://setnayan-media/vendors/${shopA}/portfolio/filed-1.jpg`;
  const onPage = `r2://setnayan-media/vendors/${shopA}/portfolio/on-page-1.jpg`;
  const onCard = `r2://setnayan-media/vendors/${shopA}/services/on-card-1.jpg`;
  const gone = `r2://setnayan-media/vendors/${shopA}/portfolio/gone-2.jpg`;
  for (const k of [filed, onPage, onCard, gone]) await seedViews(shopA, k);
  await fileLinked(shopA, filed);
  await db.query(`UPDATE public.vendor_profiles SET portfolio_r2_keys = ARRAY[$2]::text[] WHERE vendor_profile_id = $1`, [shopA, onPage]);
  await db.query(
    `INSERT INTO public.vendor_services (vendor_profile_id, title, category, is_active, primary_photo_r2_key) VALUES ($1, 'Card', 'photography', FALSE, $2)`,
    [shopA, onCard],
  );
  const f = await forget(ownerA, shopA, [filed, onPage, onCard, gone]);
  assert.equal(f.status, 'ok');
  assert.equal(await views(shopA, filed), 2, 'a filed photo’s view counts were forgotten');
  assert.equal(await views(shopA, onPage), 2, 'a photo still on the page lost its view counts');
  assert.equal(await views(shopA, onCard), 2, 'a photo still on a card lost its view counts');
  assert.equal(await views(shopA, gone), 0, 'a photo that is really gone kept its view counts');
});
