/**
 * 👣 THE FIRST-RUN STEP RECORD (owner 7 Dec 2026, "step recording ships first") — the list is the one source, the
 * writer never throws, a repeat is a no-op, and every step is really written somewhere.
 *
 * The RLS half (an account writes and reads only its own rows; admins read all) is `tests/db/first-run-steps.db.test.ts`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import {
  FIRST_RUN_DETAIL_PATTERN,
  FIRST_RUN_STEPS,
  FIRST_RUN_STEPS_WITH_DETAIL,
  FIRST_RUN_STEP_LABEL,
  FIRST_RUN_WINDOW_DAYS,
  compareFirstRunRows,
  firstRunDetail,
  firstRunScreen,
  inFirstRunWindow,
  parseFirstRunStep,
} from '@/lib/first-run-steps';

// The writer is `server-only`; stub the marker, then load it lazily.
{
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only') return {};
    return load.call(this, request, ...rest);
  };
}

const ROOT = process.cwd(); // apps/web
const MIGRATIONS = join(ROOT, '..', '..', 'supabase', 'migrations');
const migration = (() => {
  const file = readdirSync(MIGRATIONS).find((f) => f.endsWith('_first_run_steps.sql'));
  assert.ok(file, 'the first_run_steps migration exists');
  return readFileSync(join(MIGRATIONS, file), 'utf8');
})();
const code = (rel: string) => stripComments(readFileSync(join(ROOT, rel), 'utf8'));

test('the migration’s CHECK is exactly the one list, in its order', () => {
  const check = migration.match(/step\s+TEXT\s+NOT NULL CHECK \(step IN \(([\s\S]*?)\)\)/);
  assert.ok(check, 'the step CHECK is found');
  const inDb = [...check[1]!.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
  assert.deepEqual(inDb, [...FIRST_RUN_STEPS]);
});

test('the steps that carry a detail are the same three in the code and in the database', () => {
  const rule = migration.match(/WHEN step IN \(([^)]*)\)\s*THEN detail ~ '([^']+)'/);
  assert.ok(rule, 'the detail rule is found');
  const inDb = [...rule[1]!.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]).sort();
  assert.deepEqual(inDb, [...FIRST_RUN_STEPS_WITH_DETAIL].sort());
  assert.equal(rule[2], FIRST_RUN_DETAIL_PATTERN.source, 'one detail shape, both sides');
});

test('every step has its admin words, and no two read the same', () => {
  const labels = FIRST_RUN_STEPS.map((s) => FIRST_RUN_STEP_LABEL[s]);
  for (const l of labels) assert.ok(l && l.trim(), 'a label');
  assert.equal(new Set(labels).size, labels.length);
});

test('the validator takes a known step and refuses everything else', () => {
  assert.deepEqual(parseFirstRunStep({ step: 'signed_up' }), { step: 'signed_up', detail: '', eventId: null, eventType: null });
  assert.equal(parseFirstRunStep({ step: 'nope' }), null);
  assert.equal(parseFirstRunStep(null), null);
  assert.equal(parseFirstRunStep('signed_up'), null);
  // a detail only where one belongs, and always where one does
  assert.equal(parseFirstRunStep({ step: 'signed_up', detail: 'x' }), null);
  assert.equal(parseFirstRunStep({ step: 'wizard' }), null);
  assert.equal(parseFirstRunStep({ step: 'wizard', detail: firstRunScreen('wedding', 'w_names') })?.detail, 'wedding.w_names');
  assert.equal(parseFirstRunStep({ step: 'spotlight_step', detail: 3 })?.detail, '3');
  // an event id must be a uuid; anything else is simply not carried
  const id = '0b0f3b8e-1a2b-4c3d-8e9f-0a1b2c3d4e5f';
  assert.equal(parseFirstRunStep({ step: 'event_home_seen', eventId: id })?.eventId, id);
  assert.equal(parseFirstRunStep({ step: 'event_home_seen', eventId: "x' or 1=1" })?.eventId, null);
});

test('a detail is made safe and short', () => {
  assert.equal(firstRunDetail('  Setup Photo!! '), 'setup_photo_');
  assert.equal(firstRunDetail('x'.repeat(80)).length, 48);
  assert.equal(firstRunDetail({}), '');
  assert.ok(FIRST_RUN_DETAIL_PATTERN.test(firstRunScreen('gender reveal', 'q.theme')));
});

test('only an account’s first days are a first run', () => {
  const now = Date.parse('2026-12-07T12:00:00Z');
  assert.equal(inFirstRunWindow('2026-12-07T11:00:00Z', now), true);
  assert.equal(inFirstRunWindow(new Date(now - (FIRST_RUN_WINDOW_DAYS + 1) * 86_400_000).toISOString(), now), false);
  assert.equal(inFirstRunWindow(null, now), false);
  assert.equal(inFirstRunWindow('not a date', now), false);
});

test('the funnel reads in the first run’s own order', () => {
  const order = ['wedding.w_names', 'wedding.date'];
  const rows = [
    { step: 'event_created' as const, detail: '' },
    { step: 'wizard' as const, detail: 'wedding.date' },
    { step: 'spotlight_step' as const, detail: '10' },
    { step: 'wizard' as const, detail: 'birthday.date' },
    { step: 'spotlight_step' as const, detail: '2' },
    { step: 'wizard' as const, detail: 'wedding.w_names' },
    { step: 'signed_up' as const, detail: '' },
  ];
  const sorted = [...rows].sort((a, b) => compareFirstRunRows(a, b, order)).map((r) => `${r.step}:${r.detail}`);
  assert.deepEqual(sorted, [
    'signed_up:',
    'wizard:wedding.w_names',
    'wizard:wedding.date',
    'wizard:birthday.date',
    'event_created:',
    'spotlight_step:2',
    'spotlight_step:10',
  ]);
});

type Upsert = { row: Record<string, unknown>; opts: { onConflict: string; ignoreDuplicates: boolean } };
function fakeClient(answer: () => Promise<{ error: { message: string } | null }>) {
  const calls: Upsert[] = [];
  return {
    calls,
    client: {
      from: (table: 'first_run_steps') => {
        assert.equal(table, 'first_run_steps');
        return {
          upsert: (row: Record<string, unknown>, opts: Upsert['opts']) => {
            calls.push({ row, opts });
            return answer();
          },
        };
      },
    },
  };
}

test('the writer never throws, and a failed write is logged and dropped', async () => {
  const { writeFirstRunStep } = await import('@/lib/first-run-steps.server');
  const now = Date.parse('2026-12-07T12:00:00Z');
  const account = { id: '11111111-1111-4111-8111-111111111111', created_at: '2026-12-07T11:00:00Z' };
  const logged: unknown[] = [];
  const realError = console.error;
  console.error = (...a: unknown[]) => void logged.push(a);
  try {
    // the database refuses
    const refused = fakeClient(async () => ({ error: { message: 'denied' } }));
    assert.equal(await writeFirstRunStep(refused.client, account, { step: 'signed_up' }, now), false);
    // the client throws outright
    const throwing = {
      from: () => {
        throw new Error('network');
      },
    } as unknown as Parameters<typeof writeFirstRunStep>[0];
    assert.equal(await writeFirstRunStep(throwing, account, { step: 'signed_up' }, now), false);
    // the promise rejects
    const rejecting = fakeClient(() => Promise.reject(new Error('reset')));
    assert.equal(await writeFirstRunStep(rejecting.client, account, { step: 'signed_up' }, now), false);
    assert.ok(logged.every((l) => String((l as unknown[])[0]).startsWith('[supabase-error]')), 'logged the house way');
    assert.equal(logged.length, 3);
  } finally {
    console.error = realError;
  }
});

test('a repeat is a no-op: first reach wins (ON CONFLICT DO NOTHING on the whole key)', async () => {
  const { writeFirstRunStep } = await import('@/lib/first-run-steps.server');
  const now = Date.parse('2026-12-07T12:00:00Z');
  const account = { id: '11111111-1111-4111-8111-111111111111', created_at: '2026-12-07T11:00:00Z' };
  const ok = fakeClient(async () => ({ error: null }));
  assert.equal(await writeFirstRunStep(ok.client, account, { step: 'wizard', detail: 'wedding.date', eventType: 'wedding' }, now), true);
  assert.equal(await writeFirstRunStep(ok.client, account, { step: 'wizard', detail: 'wedding.date', eventType: 'wedding' }, now), true);
  for (const c of ok.calls) assert.deepEqual(c.opts, { onConflict: 'user_id,step,detail', ignoreDuplicates: true });
  assert.ok(migration.includes('PRIMARY KEY (user_id, step, detail)'), 'the conflict target is the key');
  // nothing written for an old account, an unknown step, or no account
  assert.equal(await writeFirstRunStep(ok.client, { id: account.id, created_at: '2025-01-01T00:00:00Z' }, { step: 'signed_up' }, now), false);
  assert.equal(await writeFirstRunStep(ok.client, account, { step: 'nope' as never }, now), false);
  assert.equal(await writeFirstRunStep(ok.client, { id: '' }, { step: 'signed_up' }, now), false);
  assert.equal(ok.calls.length, 2);
});

test('recordFirstRunStepAfter never throws, even with no request and no service key', async () => {
  const { recordFirstRunStepAfter } = await import('@/lib/first-run-steps.server');
  assert.doesNotThrow(() => recordFirstRunStepAfter(null, { step: 'signed_up' }));
  assert.doesNotThrow(() => recordFirstRunStepAfter({ id: 'x', created_at: null }, { step: 'signed_up' }));
});

/** Where each step is written. A step with no writer is a step the funnel would always show as 0. */
const WRITERS: Record<(typeof FIRST_RUN_STEPS)[number], ReadonlyArray<string>> = {
  signed_up: ['app/auth/callback/route.ts', 'app/signup/actions.ts'],
  you_card_seen: ['app/signup/you/_components/you-card.tsx'],
  you_card_done: ['app/signup/you/actions.ts'],
  you_card_later: ['app/signup/you/_components/you-card.tsx'],
  terms_sheet_seen: ['app/_components/terms-reaccept/terms-reaccept-sheet.tsx'],
  terms_accepted: ['app/_components/terms-reaccept/actions.ts'],
  type_picker_seen: ['app/dashboard/(account)/create-event/page.tsx'],
  type_picked: [
    'app/onboarding/wedding/_components/onboarding-shell.tsx',
    'app/onboarding/simple/page.tsx',
    'app/onboarding/[type]/_components/generic-onboarding.tsx',
  ],
  wizard: [
    'app/onboarding/wedding/_components/onboarding-shell.tsx',
    'app/onboarding/simple/_components/simple-setup-flow.tsx',
    'app/onboarding/[type]/_components/generic-onboarding.tsx',
  ],
  event_created: [
    'app/onboarding/wedding/actions.ts',
    'app/onboarding/_shared/commit-event.ts',
    'app/onboarding/simple/actions.ts',
    'app/dashboard/(account)/create-event/actions.ts',
  ],
  event_home_seen: ['app/dashboard/[eventId]/page.tsx'],
  spotlight_step: ['app/_components/spotlight-tour.tsx'],
  spotlight_done: ['app/_components/spotlight-tour.tsx'],
  spotlight_skipped: ['app/_components/spotlight-tour.tsx'],
  love_story_saved: ['app/dashboard/[eventId]/website/our-story/actions.ts'],
};

test('every step is written where it happens', () => {
  for (const step of FIRST_RUN_STEPS) {
    for (const file of WRITERS[step]) {
      const src = code(file);
      const named = new RegExp(String.raw`step(?:=|:\s*)['"]${step}['"]|\?\s*'${step}'\s*:`);
      assert.match(src, named, `${file} records ${step}`);
    }
  }
});

test('the client half is a beacon, never a server action, and the route never trusts the body for who', () => {
  const beacon = code('app/_components/first-run-beacon.tsx');
  assert.match(beacon, /navigator\.sendBeacon\(FIRST_RUN_STEP_PATH/);
  assert.match(beacon, /keepalive: true/);
  assert.doesNotMatch(beacon, /'use server'|from '\.\/actions'|document\.cookie/);
  const route = code('app/api/first-run/step/route.ts');
  assert.match(route, /supabase\.auth\.getUser\(\)/);
  assert.match(route, /writeFirstRunStep\(\s*supabase/);
  assert.doesNotMatch(route, /createAdminClient/, 'the beacon writes as the person, under RLS');
  assert.doesNotMatch(route, /\.set\(|cookies\(\)\.set/, 'never a cookie');
});
