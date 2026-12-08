/**
 * admin-search-phrases.db.test.ts — the memory can be read by an admin, and
 * written by nobody through a browser.
 *
 * 🔑 THE GRANT AND THE POLICY ARE CHECKED TOGETHER. A policy without a matching
 * grant is never reached — Postgres checks the grant first — which is how a
 * DELETE policy shipped on `community_members` that nobody could ever exercise
 * (2026-08-24). And a PERMISSIVE `FOR ALL` policy would have admitted INSERT and
 * DELETE alongside the read, the exact shape behind eight forgeries on
 * 2026-08-12. This asserts the narrow thing that was intended.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';

import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createReplayedDb, type ReplayResult } from './replay-migrations';
import { appPolicies } from './app-policies';

const MIGRATIONS = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../supabase/migrations');

let replay: ReplayResult;
let db: PGlite;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});
after(async () => {
  await db?.close();
});

test('the learned-phrase memory is reachable by the service role and nobody else', async () => {
  // NO POLICY AT ALL, and that is the design. Nothing in a browser reads this
  // table — every read and write goes through one admin-gated server action on
  // the service role, which is outside RLS. A policy here would hand every
  // signed-in account the shape of the admin's own navigation for no feature,
  // and the exposure freeze refused the first cut that tried it.
  const policies = await db.query<{ cmd: string }>(
    `SELECT cmd FROM ${appPolicies()}
      WHERE schemaname = 'public' AND tablename = 'admin_search_phrases'`,
  );
  assert.deepEqual(
    policies.rows.map((r) => r.cmd),
    [],
    'the memory grew a policy — read the migration comment before adding one',
  );

  const grants = await db.query<{ privilege_type: string; grantee: string }>(
    `SELECT privilege_type, grantee
       FROM information_schema.role_table_grants
      WHERE table_schema = 'public' AND table_name = 'admin_search_phrases'
        AND grantee IN ('anon', 'authenticated')`,
  );
  const held = grants.rows.map((r) => `${r.grantee}:${r.privilege_type}`).sort();
  assert.deepEqual(held, [], `the memory became reachable from a browser: ${held.join(', ')}`);

  // 🪤 `relrowsecurity` IS VACUOUS IN THIS REPLAY — measured 2026-08-26, and it
  // is a second instance of the documented `auth.role()` shim deviation. A
  // brand-new table created inside a replayed database, with no policy and no
  // ALTER, already reports relrowsecurity = true. So asserting it proves nothing
  // about the migration; the honest check is that the migration SAYS it, because
  // that is what runs in production.
  //
  // ⚠ 15 db tests in this repo assert that flag today. Named, not fixed here.
  const migration = readFileSync(
    join(MIGRATIONS, '20271169224135_the_box_remembers_the_words_you_use.sql'),
    'utf8',
  );
  assert.match(
    migration,
    /ALTER TABLE public\.admin_search_phrases ENABLE ROW LEVEL SECURITY;/,
    'the migration stopped enabling row security',
  );
});

test('the memory refuses an address that leaves Setnayan', async () => {
  /*
    ⚠ THIS RULE CHANGED ON 2026-08-27 AND THE OLD ONE WAS A LIVE DEFECT.
    The CHECK was `href LIKE '/admin%'`, which refused the ONE curated
    destination the console offers outside /admin — "My account",
    /dashboard/profile, which exists because the admin doorway has no other
    path to change-password or sign-out-other-devices. `isKnownAdminHref`
    deliberately ACCEPTS it, so the two rules contradicted each other: the
    teach door showed a raw database error, and the AI learner (which only
    LOGS a failed write) silently failed to remember a correct answer forever.

    🔑 THE APP VALIDATOR IS AUTHORITATIVE and the database agrees with it now.
    This table has RLS on with zero policies and zero browser grants — checked
    directly above — so the CHECK was never a boundary against an untrusted
    client, and as an integrity rule it was both too loose (it admitted
    /admin/does-not-exist, a dead link) and too tight. What survives here is
    the floor it was actually reaching for: a learned phrase must never
    navigate an admin OFF Setnayan.
  */
  const mustBeRefused: Array<[string, string]> = [
    ['an absolute url', 'https://example.com'],
    // Both of these start with a slash and still leave the site in a browser.
    ['a protocol-relative url', '//example.com/steal'],
    ['a backslash-smuggled host', '/\\example.com'],
    ['the bare root', '/'],
    ['no leading slash at all', 'admin/pricing'],
  ];
  for (const [why, href] of mustBeRefused) {
    await assert.rejects(
      () =>
        db.query(
          `INSERT INTO public.admin_search_phrases (phrase, href, label)
           VALUES ($1, $2, 'Elsewhere')`,
          [`anywhere ${why}`, href],
        ),
      /admin_search_phrases_href_chk/,
      `${why} (${href}) was accepted — a learned phrase can send an admin off Setnayan`,
    );
  }

  await db.query(
    `INSERT INTO public.admin_search_phrases (phrase, href, label)
     VALUES ('papic prices', '/admin/pricing?tab=pricing', 'Pricing')`,
  );
  const ok = await db.query<{ n: string }>(
    `SELECT count(*)::text AS n FROM public.admin_search_phrases`,
  );
  assert.equal(ok.rows[0]!.n, '1', 'the legitimate row did not store');
});

test('the one curated destination outside /admin can actually be saved', async () => {
  // The regression this migration exists for. Before it, pressing Save on
  // "My account" in the teach-it dropdown hit the database and bounced.
  await db.query(
    `INSERT INTO public.admin_search_phrases (phrase, href, label)
     VALUES ('change my password', '/dashboard/profile', 'My account')`,
  );
  const row = await db.query<{ href: string }>(
    `SELECT href FROM public.admin_search_phrases WHERE phrase = 'change my password'`,
  );
  assert.equal(
    row.rows[0]?.href,
    '/dashboard/profile',
    'the curated "My account" destination is refused by the database again',
  );
});

test('one phrase means one destination', async () => {
  await db.query(
  `INSERT INTO public.admin_search_phrases (phrase, href, label)
   VALUES ('where are the prices', '/admin/pricing', 'Pricing')`,
    );
    await assert.rejects(
  () =>
    db.query(
      `INSERT INTO public.admin_search_phrases (phrase, href, label)
       VALUES ('where are the prices', '/admin/work', 'All work')`,
    ),
  /admin_search_phrases_phrase_key/,
  'the same phrase can be taught two different answers',
    );
});

test('learned_from admits exactly the two sources that can write here', async () => {
  // 'ai' — the model resolved it (ask-the-admin.ts). 'admin' — a person taught
  // or corrected it (app/admin/search-memory/actions.ts, added 2026-08-26 as
  // the writer this column was missing — see WHATS_NEXT_Admin_Search_And_
  // Assistant_2026-08-26.md § 3, "build the teach-it door or drop the value").
  await db.query(
    `INSERT INTO public.admin_search_phrases (phrase, href, label, learned_from)
     VALUES ('taught by a person', '/admin/pricing', 'Pricing', 'admin')`,
  );
  const row = await db.query<{ learned_from: string }>(
    `SELECT learned_from FROM public.admin_search_phrases WHERE phrase = 'taught by a person'`,
  );
  assert.equal(row.rows[0]!.learned_from, 'admin');

  await assert.rejects(
    () =>
      db.query(
        `INSERT INTO public.admin_search_phrases (phrase, href, label, learned_from)
         VALUES ('a third source', '/admin/pricing', 'Pricing', 'guest')`,
      ),
    /admin_search_phrases_source_chk/,
    'a value outside ai/admin was accepted — the CHECK widened without a writer to match',
  );
});

test('the vacuous flag is named, so nobody writes another test that trusts it', async () => {
  // The proof, kept live rather than written in a comment: a table created here
  // with no policy and no ALTER already reports row security ON. If a future
  // PGlite fixes this, this test fails and the note above can be deleted — which
  // is the only way a shim deviation ever stops being believed.
  await db.query('CREATE TABLE IF NOT EXISTS public.zz_rls_shim_probe (id int)');
  const probe = await db.query<{ r: boolean }>(
    `SELECT relrowsecurity AS r FROM pg_class WHERE relname = 'zz_rls_shim_probe'`,
  );
  assert.equal(
    probe.rows[0]!.r,
    true,
    'the replay now reports relrowsecurity honestly — delete the workaround above and re-point the 15 db tests that assert it',
  );
  await db.query('DROP TABLE public.zz_rls_shim_probe');
});
