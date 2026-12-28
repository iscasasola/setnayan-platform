#!/usr/bin/env tsx
/**
 * scripts/staging/day-jump.ts — put a test event on another day of its life, on a STAGING copy. Never production.
 *
 *   STAGING=1 STAGING_DB_URL='<the branch database URL>' pnpm exec tsx scripts/staging/day-jump.ts <event-slug> <stage>
 *
 * Stages: planning · invitation · week_before · the_day · morning_after · month_after. The event must be a seeded one
 * (`stg-…`). Every date it holds moves together (apps/web/tests/rehearsal/day-jump.sql). A page already saved by the
 * copy may take up to its own refresh time to follow; reload it.
 */
import { spawnSync } from 'node:child_process';
import { DAY_JUMP_STAGES, isDayJumpStage, runDayJump } from '../../apps/web/tests/rehearsal/day-jump';
import { stagingTarget } from './seed-core';

function fail(msg: string): never {
  console.error(`✖ day jump: ${msg}`);
  process.exit(2);
}

const [slug = '', stage = ''] = process.argv.slice(2);
const dbUrl = process.env.STAGING_DB_URL ?? '';
const target = stagingTarget({ staging: process.env.STAGING, dbUrl });
if (!target.ok) fail(`REFUSED — ${target.why}. Nothing was run.`);
if (!/^stg-[a-z0-9-]+$/.test(slug)) fail('name a seeded event by its address, for example stg-bea-paolo');
if (!isDayJumpStage(stage)) fail(`pick a stage: ${Object.keys(DAY_JUMP_STAGES).join(' · ')}`);

const db = new URL(dbUrl);
const found = spawnSync('psql', ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-c', `SELECT event_id FROM public.events WHERE slug = '${slug}'`], {
  encoding: 'utf8',
  env: {
    ...process.env,
    PGHOST: db.hostname,
    PGPORT: db.port || '5432',
    PGUSER: decodeURIComponent(db.username || 'postgres'),
    PGPASSWORD: decodeURIComponent(db.password || ''),
    PGDATABASE: db.pathname.replace(/^\//, '') || 'postgres',
  },
});
if (found.error || found.status !== 0) fail('the staging database could not be read (is psql installed, and the address right?)');
const eventId = found.stdout.trim();
if (!eventId) fail(`no event at ${slug}`);
try {
  const r = runDayJump(db, eventId, stage);
  console.log(`✔ ${slug} · ${DAY_JUMP_STAGES[stage]} · ${r.from} → ${r.to} (${r.rows} rows in ${r.tables} tables)`);
} catch (e) {
  fail(e instanceof Error ? e.message : String(e));
}
