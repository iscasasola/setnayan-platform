/**
 * THE SHOP WRITES ITS OWN PART; SETNAYAN KEEPS THE MARKS (migration 20271403913278): one test per table. Each refusal
 * stands beside the page's own write, which must keep working, for the owner, a manager and (where a card or a branch is
 * theirs) a branch's person. A row saved again as it is keeps its older values.
 *
 * Run: npx tsx --test tests/db/the-shop-writes-its-own-part.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
const U = { owner: '', manager: '', agent: '', other: '', host: '' };
let shop = '';
let otherShop = '';
let ev = '';
let booking = '';
let card = '';
const OLD_REF = 'r2://setnayan-media/services/before-folders.jpg';
const mine = (f = 'services/a.jpg') => `r2://setnayan-media/vendors/${shop}/${f}`;
const theirs = (f = 'services/a.jpg') => `r2://setnayan-media/vendors/${otherShop}/${f}`;

const one = async <T>(sql: string, args: unknown[] = []): Promise<T> => (await db.query<T>(sql, args)).rows[0]!;
const idOf = async (sql: string, args: unknown[] = []): Promise<string> => (await one<{ id: string }>(sql, args)).id;
async function as<T>(uid: string, run: () => Promise<T>): Promise<T> {
  await setAuthUid(db, uid);
  await db.exec('SET ROLE authenticated');
  try {
    return await run();
  } finally {
    await db.exec('RESET ROLE').catch(() => {});
    await setAuthUid(db, null);
  }
}
const refused = (uid: string, why: string, sql: string, args: unknown[] = []) =>
  assert.rejects(as(uid, () => db.query(sql, args)), (e: { code?: string; message?: string }) => e.code === '42501' || (e.code === '23514' && /^[a-z_.]+(:| is (a web address|at most)) /.test(`${e.message} `)), why);
/** Rows a write touched. */
const wrote = (uid: string, sql: string, args: unknown[] = []) => as(uid, async () => (await db.query(sql, args)).affectedRows ?? 0);
const shopSet = (set: string, args: unknown[] = []) => [`UPDATE public.vendor_profiles SET ${set} WHERE vendor_profile_id = '${shop}'`, args] as const;

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('RESET ROLE').catch(() => {});
  for (const k of Object.keys(U) as (keyof typeof U)[]) {
    U[k] = await idOf(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`, [`${k}@marks.test`]);
  }
  const newShop = (uid: string, name: string) =>
    idOf(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility, registration_number_raw)
       VALUES ($1, $2, 'Manila', ARRAY['catering']::text[], 'verified', now(), 'verified', 'DTI-' || (random() * 1e7)::int) RETURNING vendor_profile_id AS id`,
      [uid, name],
    );
  shop = await newShop(U.owner, 'Kusina');
  otherShop = await newShop(U.other, 'Iba');
  for (const [uid, role] of [[U.manager, 'admin'], [U.agent, 'agent']] as const) {
    await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, $3)`, [shop, uid, role]);
  }
  ev = await idOf(`INSERT INTO public.events (display_name, event_type) VALUES ('A day', 'birthday') RETURNING event_id AS id`);
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [ev, U.host]);
  booking = await idOf(
    `INSERT INTO public.event_vendors (event_id, marketplace_vendor_id, category, vendor_name, status) VALUES ($1, $2, 'catering', 'Kusina', 'contracted') RETURNING vendor_id AS id`,
    [ev, shop],
  );
  card = await idOf(
    `INSERT INTO public.vendor_services (vendor_profile_id, category, title, starting_price_php, primary_photo_r2_key, is_active) VALUES ($1, 'catering', 'Buffet', 1000, $2, false) RETURNING vendor_service_id AS id`,
    [shop, OLD_REF],
  );
});
after(async () => {
  await db?.close();
});

test('the shop: its own words and files, with the pages’ lengths', async () => {
  assert.equal(await wrote(U.owner, ...shopSet(`website = 'https://kusina.test/menu', business_owner_name = 'Ana', logo_url = $1, portfolio_r2_keys = ARRAY[$2]`, [mine('logo/l.png'), mine('portfolio/p.jpg')])), 1);
  assert.equal(await wrote(U.owner, ...shopSet(`microsite_hero_photo_key = $1`, [mine('portfolio/p.jpg')])), 1, 'a cover from its own photos');
  for (const [col, value] of [
    ['business_name', `'Kusina ni Ana'`], ['screen_name', `'Someone'`], ['is_published', 'true'], ['self_published_at', 'now()'], ['is_supplier_vendor', 'true'],
    ['social_post_url', `'https://x.test'`], ['social_featured_at', 'now()'], ['name_revealed_at', 'now()'], ['real_name_unlocked_at', 'now()'],
    ['hq_country', `'US'`], ['created_by_admin_user_id', `'${U.owner}'`],
    ['tagline', `'We cook'`], ['microsite_about', `'We cook for families.'`], ['website', `'javascript:void(0)'`], ['website', `'https://x.test/' || repeat('x', 500)`], ['business_owner_name', `repeat('x', 257)`],
    ['tin_number', `repeat('1', 65)`], ['location_city', `repeat('x', 65)`], ['microsite_featured_service_ids', `ARRAY['a','b','c','d']`],
    ['logo_url', `'${theirs('logo/l.png')}'`], ['logo_url', `'https://elsewhere.test/l.png'`], ['microsite_hero_photo_key', `'${mine('portfolio/other.jpg')}'`],
    ['portfolio_r2_keys', `ARRAY['${theirs('portfolio/p.jpg')}']`], ['portfolio_r2_keys', `ARRAY['${mine('portfolio/from-album/p.jpg')}']`],
    ['portfolio_r2_keys', `ARRAY['${mine('../x/p.jpg')}']`],
  ] as const) {
    await refused(U.owner, `${col} = ${value}`, ...shopSet(`${col} = ${value}`));
  }
  assert.equal(await wrote(U.manager, ...shopSet(`business_owner_name = 'x'`)), 0, 'the shop row is the owner’s, as before');
  // Older values stay good when they are sent again.
  await db.query(...shopSet(`logo_url = 'https://old.test/l.png', tagline = repeat('x', 200), portfolio_r2_keys = ARRAY[$1]`, [OLD_REF]) as unknown as [string, unknown[]]);
  assert.equal(await wrote(U.owner, ...shopSet(`logo_url = 'https://old.test/l.png', tagline = repeat('x', 200), portfolio_r2_keys = ARRAY[$1, $2], business_name = 'Kusina'`, [OLD_REF, mine('portfolio/p.jpg')])), 1);
  await refused(U.other, 'a shop is opened and named by the open-shop page', `INSERT INTO public.vendor_profiles (user_id, business_name) VALUES ($1, 'Bago')`, [U.other]);
});

test('the shop: its tagline and About are saved by the server, and Admin still writes them', async () => {
  const words = () => one<{ t: string | null; a: string | null }>(`SELECT tagline AS t, microsite_about AS a FROM public.vendor_profiles WHERE vendor_profile_id = $1`, [shop]);
  const set = (t: string, a: string) => shopSet(`tagline = $1, microsite_about = $2`, [t, a]);
  await db.exec('SET ROLE service_role');
  try {
    assert.equal((await db.query(...(set('We cook', 'Three kitchens.') as unknown as [string, unknown[]]))).affectedRows, 1);
  } finally {
    await db.exec('RESET ROLE');
  }
  assert.deepEqual(await words(), { t: 'We cook', a: 'Three kitchens.' });
  for (const s of [`tagline = 'Another'`, `microsite_about = 'Another'`, `tagline = NULL`, `microsite_about = NULL`]) await refused(U.owner, s, ...shopSet(s));
  // A row saved again with the words it holds, beside a part the shop writes itself.
  assert.equal(await wrote(U.owner, ...shopSet(`tagline = 'We cook', microsite_about = 'Three kitchens.', business_owner_name = 'Ana R'`)), 1);
  for (const col of ['tagline', 'microsite_about']) await refused(U.host, `a new shop with ${col}`, `INSERT INTO public.vendor_profiles (user_id, ${col}) VALUES ($1, 'Bago')`, [U.host]);
  assert.deepEqual(await words(), { t: 'We cook', a: 'Three kitchens.' }, 'a refused save changes nothing');
  // The console: an admin's own session writes a shop that has no owner yet.
  const admin = await idOf(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ('desk@marks.test', jsonb_build_object('account_type','customer')) RETURNING id`);
  await db.query(`UPDATE public.users SET account_type = 'admin' WHERE user_id = $1`, [admin]);
  const staged = await idOf(`INSERT INTO public.vendor_profiles (business_name, created_by_admin_user_id) VALUES ('Staged', $1) RETURNING vendor_profile_id AS id`, [admin]);
  assert.equal(await wrote(admin, `UPDATE public.vendor_profiles SET tagline = 'Set by the desk', microsite_about = 'Set by the desk' WHERE vendor_profile_id = $1`, [staged]), 1);
});

test('the shop: a pinned review is one of its own', async () => {
  const review = (shopId: string, rater: string) =>
    idOf(`INSERT INTO public.vendor_reviews (vendor_profile_id, event_id, couple_user_id, rating_overall, rating_communication, rating_quality, rating_value, rating_on_time, body) VALUES ($1, $2, $3, 5, 5, 5, 5, 5, 'Lovely') RETURNING review_id AS id`, [shopId, ev, rater]);
  const own = await review(shop, U.host);
  const foreign = await review(otherShop, U.host);
  assert.equal(await wrote(U.owner, ...shopSet(`microsite_pinned_review_id = '${own}'`)), 1);
  await refused(U.owner, 'another shop’s review', ...shopSet(`microsite_pinned_review_id = '${foreign}'`));
  assert.equal(await wrote(U.owner, ...shopSet(`microsite_pinned_review_id = NULL`)), 1);
});

test('the gallery’s own save asks the same of each photo', async () => {
  const save = (uid: string, refs: string[]) =>
    as(uid, async () => (await one<{ r: { status: string } }>(`SELECT public.shop_portfolio_commit($1, $2, 'portfolio:test') AS r`, [shop, refs])).r.status);
  const held = (await one<{ k: string[] }>(`SELECT portfolio_r2_keys AS k FROM public.vendor_profiles WHERE vendor_profile_id = $1`, [shop])).k;
  assert.equal(await save(U.owner, [...held, mine('portfolio/new.jpg')]), 'ok', 'what it holds, and a new one of its own');
  assert.equal(await save(U.owner, [theirs('portfolio/p.jpg')]), 'invalid');
  // A Shop Manager saves it too, and is asked the same of each photo; a person given one card doesn't.
  assert.equal(await save(U.manager, [theirs('portfolio/p.jpg')]), 'invalid');
  assert.equal(await save(U.manager, [...held, mine('portfolio/new.jpg')]), 'ok');
  assert.equal(await save(U.agent, [mine('portfolio/new.jpg')]), 'not_owner');
  assert.deepEqual((await one<{ k: string[] }>(`SELECT portfolio_r2_keys AS k FROM public.vendor_profiles WHERE vendor_profile_id = $1`, [shop])).k, [...held, mine('portfolio/new.jpg')], 'a refused save changes nothing');
});

test('a card shows its own shop’s files', async () => {
  const set = (s: string) => `UPDATE public.vendor_services SET ${s} WHERE vendor_service_id = '${card}'`;
  for (const uid of [U.owner, U.manager]) {
    assert.equal(await wrote(uid, set(`title = 'Buffet for all', primary_photo_r2_key = '${OLD_REF}', showcase_photo_r2_keys = ARRAY['${mine('services/showcase/b.jpg')}']`)), 1, 'its own, and the older one it holds');
    for (const s of [`primary_photo_r2_key = '${theirs()}'`, `showcase_photo_r2_keys = ARRAY['${theirs()}']`, `showcase_video_r2_key = 'r2://setnayan-documents/x.mp4'`,
      `primary_photo_r2_key = '${mine('portfolio/from-album/a.jpg')}'`, `title = repeat('x', 81)`, `is_demo = true`]) await refused(uid, s, set(s));
  }
  assert.equal(await wrote(U.manager, `INSERT INTO public.vendor_services (vendor_profile_id, category, title, primary_photo_r2_key, is_active) VALUES ($1, 'catering', 'Merienda', $2, false)`, [shop, mine()]), 1);
  assert.equal(await wrote(U.manager, `UPDATE public.vendor_services SET primary_photo_r2_key = $2 WHERE vendor_profile_id = $1 AND title = 'Merienda'`, [shop, OLD_REF]), 1, 'moved from another of its cards');
  // A person given one card reads it; its words, photos and price are the owner's and the managers'.
  await db.query(`INSERT INTO public.vendor_service_agents (vendor_service_id, vendor_team_member_id) SELECT $1, vendor_team_member_id FROM public.vendor_team_members WHERE user_id = $2`, [card, U.agent]);
  assert.equal((await as(U.agent, () => one<{ n: number }>(`SELECT count(*)::int AS n FROM public.vendor_services WHERE vendor_service_id = $1`, [card]))).n, 1);
  assert.equal(await wrote(U.agent, set(`title = 'Buffet'`)), 0);
});

test('a branch is switched on by Setnayan, and off by the shop', async () => {
  const add = (extra = '', values = '') =>
    `INSERT INTO public.vendor_branches (parent_vendor_profile_id, branch_label, branch_city, branch_radius_km, branch_subscription_active${extra}) VALUES ('${shop}', 'North', 'Baguio', 30, ${values || 'false'}) RETURNING branch_id AS id`;
  const id = await as(U.manager, () => idOf(add()));
  await refused(U.owner, 'born switched on', add('', 'true'));
  const set = (s: string) => `UPDATE public.vendor_branches SET ${s} WHERE branch_id = '${id}'`;
  assert.equal(await wrote(U.owner, set(`branch_address = '1 Session Rd', branch_city = 'Baguio', branch_latitude = 16.4, branch_longitude = 120.6`)), 1, 'the pin, while it is a draft');
  for (const s of ['branch_subscription_active = true', 'included_in_plan = true', `parent_vendor_profile_id = '${otherShop}'`, `branch_address = repeat('x', 301)`, `review_state = 'accepted'`])
    await refused(U.owner, s, set(s));
  // Accepted: its papers and its switch, by the server.
  await db.exec(`ALTER TABLE public.vendor_branches DISABLE TRIGGER vendor_branches_review_guard`);
  await db.query(set(`review_state = 'accepted', branch_subscription_active = true`));
  await db.exec(`ALTER TABLE public.vendor_branches ENABLE TRIGGER vendor_branches_review_guard`);
  await refused(U.owner, 'the place is set before it is sent', set(`branch_city = 'Cebu'`));
  assert.equal(await wrote(U.manager, set(`cancelled_at = now(), branch_subscription_active = false`)), 1, 'Cancel');
  await refused(U.owner, 'a cancelled one stays cancelled', set(`cancelled_at = NULL`));
  assert.equal(await wrote(U.agent, set(`branch_address = 'x'`)), 0);
});

test('an album photo, an Instagram post and a card’s details are written by the server', async () => {
  await refused(U.owner, 'album photo', `INSERT INTO public.vendor_papic_portfolio_photos (vendor_profile_id, event_id, r2_object_key) VALUES ($1, $2, $3)`, [shop, ev, mine()]);
  await refused(U.owner, 'instagram', `UPDATE public.vendor_ig_media SET show_on_profile = true WHERE vendor_profile_id = $1`, [shop]);
  await refused(U.owner, 'details', `INSERT INTO public.vendor_service_attributes (vendor_profile_id, canonical_service, attribute_payload) SELECT $1, canonical_service, '{}' FROM public.canonical_service_schemas LIMIT 1`, [shop]);
  await db.query(`INSERT INTO public.vendor_service_attributes (vendor_profile_id, canonical_service, attribute_payload) SELECT $1, canonical_service, '{}' FROM public.canonical_service_schemas LIMIT 1`, [shop]);
  await refused(U.manager, 'the listing mark', `UPDATE public.vendor_service_attributes SET meets_visibility_minimum = true WHERE vendor_profile_id = $1`, [shop]);
  assert.equal(await wrote(U.manager, `DELETE FROM public.vendor_service_attributes WHERE vendor_profile_id = $1`, [shop]), 1, 'Remove is the shop’s');
});

test('an offer: the shop writes it, the bookings count it', async () => {
  const add = (c = '', v = '') => `INSERT INTO public.vendor_offers (vendor_profile_id, name, reaches_all, pct_off, who, first_n_cap, is_on${c}) VALUES ('${shop}', 'Early', true, 10, 'first_n', 5, true${v}) RETURNING id`;
  const id = (await as(U.manager, () => one<{ id: number }>(add()))).id;
  assert.equal(await wrote(U.owner, `UPDATE public.vendor_offers SET is_on = false, name = 'Early bird' WHERE id = $1`, [id]), 1);
  await refused(U.owner, 'the count', `UPDATE public.vendor_offers SET first_n_taken = 0 WHERE id = $1`, [id]);
  await refused(U.owner, 'the count, on a new one', add(', first_n_taken', ', 3'));
});

test('a request, a report and a note: asked by the shop, answered by Setnayan', async () => {
  assert.equal(await wrote(U.owner, `INSERT INTO public.taxonomy_category_requests (proposed_by_vendor_id, proposed_label, proposed_note) VALUES ($1, 'Kakanin cart', 'Sweets')`, [shop]), 1);
  await refused(U.owner, 'the answer', `INSERT INTO public.taxonomy_category_requests (proposed_by_vendor_id, proposed_label, status) VALUES ($1, 'Kakanin', 'promoted')`, [shop]);
  await refused(U.owner, 'a long note', `INSERT INTO public.taxonomy_category_requests (proposed_by_vendor_id, proposed_label, proposed_note) VALUES ($1, 'Kakanin', repeat('x', 401))`, [shop]);
  const review = (await one<{ id: string }>(`SELECT review_id AS id FROM public.vendor_reviews WHERE vendor_profile_id = $1`, [shop])).id;
  await refused(U.owner, 'a report already decided', `INSERT INTO public.vendor_review_flags (review_id, reported_by_vendor_profile_id, reason, status) VALUES ($1, $2, 'Not our client', 'upheld')`, [review, shop]);
  assert.equal(await wrote(U.owner, `INSERT INTO public.vendor_review_flags (review_id, reported_by_vendor_profile_id, reason) VALUES ($1, $2, 'Not our client')`, [review, shop]), 1);
  const [ft] = (await db.query<{ v: string }>(`SELECT (regexp_matches(pg_get_constraintdef(oid), '''([a-z_]+)''::text'))[1] AS v FROM pg_constraint WHERE conrelid = 'public.vendor_recommendation_feedback'::regclass AND pg_get_constraintdef(oid) LIKE '%feedback_type%' LIMIT 1`)).rows;
  const note = (n: string, c = '', v = '') =>
    `INSERT INTO public.vendor_recommendation_feedback (vendor_profile_id, tile_id, feedback_type, note${c}) SELECT '${shop}', id, '${ft!.v}', ${n}${v} FROM public.service_categories LIMIT 1`;
  assert.equal(await wrote(U.owner, note(`'Yes'`)), 1);
  await refused(U.owner, 'long', note(`repeat('x', 1001)`));
  await refused(U.owner, 'the answer', note(`'Yes'`, ', resolved_at', ', now()'));
});

test('a change order starts as a proposal, on both sides', async () => {
  const add = (side: string, uid: string, c = '', v = '', title = `'More chairs'`) =>
    `INSERT INTO public.vendor_change_orders (event_vendor_id, event_id, vendor_profile_id, raised_by, title, delta_amount_php, status, proposed_by_user_id${c}) VALUES ('${booking}', '${ev}', '${shop}', '${side}', ${title}, 100, 'proposed', '${uid}'${v})`;
  assert.equal(await wrote(U.manager, add('vendor', U.manager)), 1);
  assert.equal(await wrote(U.host, add('couple', U.host)), 1);
  await refused(U.manager, 'answered', add('vendor', U.manager, ', acknowledged_at', ', now()'));
  await refused(U.host, 'long', add('couple', U.host, '', '', `repeat('x', 121)`));
});

test('a form’s pictures are the shop’s form files', async () => {
  const form = await idOf(`INSERT INTO public.vendor_forms (vendor_profile_id, title) VALUES ($1, 'About your day') RETURNING form_id AS id`, [shop]);
  const add = (ref: string) => `INSERT INTO public.vendor_questions (vendor_profile_id, form_id, prompt, item_kind, media_keys) VALUES ('${shop}', '${form}', 'Which cake?', 'media', ARRAY['${ref}'])`;
  assert.equal(await wrote(U.manager, add(mine('forms/c.jpg'))), 1);
  await refused(U.manager, 'another shop’s', add(theirs('forms/c.jpg')));
  await refused(U.manager, 'not a form file', add(mine('verification/c.jpg')));
});

test('an item on a client’s preparation list is the shop’s own, not done yet', async () => {
  await db.query(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, created_by_user_id, inquiry_status) VALUES ($1, $2, $3, 'accepted') ON CONFLICT DO NOTHING`, [ev, shop, U.host]);
  const add = (by: string, tag = 'vendor_prep', done = 'NULL') =>
    `INSERT INTO public.event_preparation_items (event_id, vendor_profile_id, due_date, label, kind, source_tag, created_by, completed_at) VALUES ('${ev}', '${shop}', '2030-01-01', 'Tasting', 'task', '${tag}', '${by}', ${done})`;
  assert.equal(await wrote(U.manager, add(U.manager)), 1);
  await refused(U.manager, 'as somebody else', add(U.host));
  await refused(U.manager, 'as the host’s', add(U.manager, 'manual'));
  await refused(U.manager, 'done already', add(U.manager, 'vendor_prep', 'now()'));
  assert.equal(await wrote(U.manager, `UPDATE public.event_preparation_items SET label = 'x' WHERE vendor_profile_id = $1`, [shop]), 0);
  assert.equal(await wrote(U.host, `UPDATE public.event_preparation_items SET completed_at = now() WHERE event_id = $1`, [ev]), 1, 'the host ticks it');
});

test('the shop’s papers: sent by the shop, marked here', async () => {
  const id = await as(U.owner, () =>
    idOf(`INSERT INTO public.vendor_verification_applications (vendor_profile_id, application_type, status, fee_php_centavos, docs_complete) VALUES ($1, 'initial', 'draft', 9, true) RETURNING application_id AS id`, [shop]));
  const row = () => one<{ fee: number; done: boolean; sent: string | null; days: number | null }>(
    `SELECT fee_php_centavos AS fee, docs_complete AS done, submitted_at::text AS sent, CASE WHEN submitted_at IS NOT NULL THEN (SELECT count(*)::int
        FROM generate_series((submitted_at AT TIME ZONE 'UTC')::date + 1, (sla_due_at AT TIME ZONE 'UTC')::date, interval '1 day') AS d(day)
       WHERE extract(isodow FROM d.day) < 6) END AS days FROM public.vendor_verification_applications WHERE application_id = $1`, [id]);
  assert.deepEqual(await row(), { fee: 0, done: false, sent: null, days: null });
  const set = (s: string) => `UPDATE public.vendor_verification_applications SET ${s} WHERE application_id = '${id}'`;
  const paper = (k: string) => `'${k}', jsonb_build_object('r2_key', 'r2://setnayan-vendor-verification/vendors/${shop}/verification/${k}.pdf')`;
  assert.equal(await wrote(U.owner, set(`doc_uploads = jsonb_build_object(${paper('bir_2303')}), docs_complete = true`)), 1);
  assert.equal((await row()).done, false, 'one paper of four');
  await refused(U.owner, 'the fee', set(`fee_php_centavos = 1`));
  await db.query(set(`doc_uploads = jsonb_build_object(${['dti_certificate', 'bir_2303', 'mayors_permit', 'government_id'].map(paper).join(', ')})`));
  assert.equal(await wrote(U.owner, set(`doc_uploads = doc_uploads || '{"social_media":{"website":"https://k.test"}}', docs_complete = false`)), 1);
  assert.equal((await row()).done, true, 'worked out from the four papers');
  assert.equal(await wrote(U.owner, set(`status = 'pending_review', submitted_at = '2020-01-01', sla_due_at = '2020-01-02'`)), 1);
  const sent = await row();
  assert.equal(sent.sent?.slice(0, 4) !== '2020', true);
  assert.equal(sent.days, 5, 'five working days, whatever day it is sent');
});

test('a mood-board photo and its approval are the server’s', async () => {
  await db.query(`UPDATE public.users SET account_type = 'vendor' WHERE user_id = $1`, [U.owner]);
  await refused(U.owner, 'library', `INSERT INTO public.moodboard_library_assets (asset_type, label, storage_path, source, uploaded_by, approved_at) VALUES ('florals', 'x', 'https://x.test/a.jpg', 'stylist_upload', $1, now())`, [U.owner]);
});
