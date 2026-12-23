/**
 * 🆓 THE MAKER'S FREE WEEK, APP SIDE (owner 2026-12-01, specs DECISION_LOG 4f25fbd1 · af68afbf · 723109bc; drawing
 * prototypes/maker_free_trial_card_on_file_2026-12-01 frames 1–4, 6).
 *
 *   1 · The Toolkit state: never tried → the price with `trial: available`; running → owned with `trial.ends` (open,
 *       installed); ended → the price with `trial: ended` (paused); an unread trial list offers no trial; below Pro the
 *       plans door wins.
 *   2 · The words: days left by Manila days, the end day, the span, the strip and foot lines.
 *   3 · The two emails: the day-4 and the last-day notes name the day, the prices as read (or none, never ₱0) and say
 *       nothing is charged by itself.
 *   4 · The wiring: op=trial mints through `compOrderRowFor` with `trial: true`, a buy is refused while a trial runs,
 *       the Keep it sheet runs the shipped buy, every trial press is web-only, the job is registered.
 *
 * DB twin: tests/db/maker-free-trial.db.test.ts.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  MAKER_STORE_TOOLS,
  MAKER_TRIAL_DAYS,
  toolFootWords,
  toolIsOpen,
  trialDayWords,
  trialDaysLeft,
  trialSpanWords,
  trialStartWords,
  toolStatus,
  type ToolFacts,
} from './supplier-store';
import { buildMakerTrialEmail } from './maker-trial-emails';
import { PERIODIC_JOB_KEYS } from './periodic-job-registry';
import { stripComments } from './strip-comments';

const WEB = process.cwd();
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));
const fmt = (n: number) => `P${n}`;

// 8 Dec 2026 00:00 Manila = 7 Dec 16:00 UTC — the end of a trial started on 1 Dec.
const ENDS = '2026-12-07T16:00:00.000Z';

const facts = (over: Partial<ToolFacts> = {}): ToolFacts => ({
  freeOpen: true,
  owned: new Set(),
  pending: new Set(),
  subscribed: true,
  prices: { cake_tool: 11, attire_tool: 13, shoe_tool: 15, jewelry_tool: 17, bag_tool: 19, bouquet_tool: 21, song_bank: 7, papic_challenge: 7, plan_3d: 7 },
  makerPlan: true,
  yearPrices: { cake_tool: 110, attire_tool: 130, shoe_tool: 150, jewelry_tool: 170, bag_tool: 190, bouquet_tool: 210 },
  trials: {},
  picked: null,
  toolsOff: [],
  categoryLabels: [],
  services: [],
  ...over,
});

test('1 · the Toolkit state of a maker trial', () => {
  for (const k of MAKER_STORE_TOOLS) {
    const fresh = toolStatus(k, facts());
    assert.equal(fresh.kind, 'buy');
    assert.deepEqual(fresh.kind === 'buy' && fresh.trial, { kind: 'available' }, `${k}: never tried → the free week is offered`);

    const running = toolStatus(k, facts({ owned: new Set([k]), heldUntil: { [k]: '2026-12-08' }, trials: { [k]: { ends: ENDS, running: true } } }));
    assert.equal(running.kind, 'owned');
    assert.deepEqual(running.kind === 'owned' && running.trial, { ends: ENDS }, `${k}: running → owned, marked trial`);
    assert.equal(toolIsOpen(running), true, 'a running trial opens the maker');

    const ended = toolStatus(k, facts({ trials: { [k]: { ends: ENDS, running: false } } }));
    assert.deepEqual(ended.kind === 'buy' && ended.trial, { kind: 'ended', on: ENDS }, `${k}: ended → paused, pay to keep it`);
    assert.equal(toolIsOpen(ended), false);

    const unread = toolStatus(k, facts({ trials: null }));
    assert.equal(unread.kind === 'buy' && unread.trial, undefined, 'an unread trial list never offers a trial');

    const plus = toolStatus(k, facts({ makerPlan: false }));
    assert.equal(plus.kind === 'buy' && plus.needsPlan, true, 'below Pro the plans door wins');

    // A paid term after the trial: owned, not marked trial.
    const paidAfter = toolStatus(k, facts({ owned: new Set([k]), heldUntil: { [k]: '2027-01-08' }, trials: { [k]: { ends: ENDS, running: false } } }));
    assert.equal(paidAfter.kind === 'owned' && paidAfter.trial, undefined);
  }
});

test('2 · the words: days left by Manila days, the end day, the span', () => {
  assert.equal(MAKER_TRIAL_DAYS, 7);
  assert.equal(trialDayWords(ENDS), '8 Dec');
  assert.equal(trialStartWords(ENDS), '1 Dec');
  assert.equal(trialSpanWords(ENDS), '1–8 Dec');
  assert.equal(trialSpanWords('2026-12-02T16:00:00.000Z'), '26 Nov – 3 Dec');
  // 1 Dec 14:00 Manila → 7 left; 3 Dec → 5 left (drawing frame 2); 7 Dec 23:00 → 1 left (the last day).
  assert.equal(trialDaysLeft(ENDS, Date.parse('2026-12-01T06:00:00Z')), 7);
  assert.equal(trialDaysLeft(ENDS, Date.parse('2026-12-03T02:00:00Z')), 5);
  assert.equal(trialDaysLeft(ENDS, Date.parse('2026-12-07T15:00:00Z')), 1);
  const running = toolStatus('cake_tool', facts({ owned: new Set(['cake_tool']), trials: { cake_tool: { ends: ENDS, running: true } } }));
  assert.equal(toolFootWords(running, fmt), 'Free to 8 Dec');
  assert.equal(toolFootWords(toolStatus('cake_tool', facts()), fmt), '7 days free, then P11/month');
  assert.equal(toolFootWords(toolStatus('cake_tool', facts({ trials: { cake_tool: { ends: ENDS, running: false } } })), fmt), 'Paused · P11/month');
});

test('3 · the two emails name the day and the prices as read, and promise no charge', () => {
  const base = { name: 'Ana', maker: 'Cake Maker', endsAt: ENDS, monthPrice: 'P11/month', yearPrice: 'P110/year', keepUrl: 'https://x/k' };
  const d4 = buildMakerTrialEmail({ ...base, kind: 'trial-3d' }, new Date('2026-12-04T02:00:00Z'));
  assert.equal(d4.subject, 'Your free trial ends on 8 Dec');
  assert.match(d4.text, /4 days left on your Cake Maker\. To keep it, pay P11\/month or P110\/year, by GCash or BDO\./);
  assert.match(d4.text, /Nothing is charged by itself/);
  assert.match(d4.text, /See how to keep it: https:\/\/x\/k/);
  const last = buildMakerTrialEmail({ ...base, kind: 'trial-last', monthPrice: null, yearPrice: null }, new Date('2026-12-07T02:00:00Z'));
  assert.equal(last.subject, 'Last day of your free trial');
  assert.match(last.text, /Your Cake Maker pauses on 8 Dec until you pay\. To keep it, pay monthly or yearly/);
  assert.doesNotMatch(last.text + last.html, /₱0|P0\b/, 'an unread price is left out, never ₱0');
});

test('4 · the wiring', () => {
  const action = read('app/vendor-dashboard/shop/store/store-actions.ts');
  assert.match(action, /if \(op === 'trial'\) return startTrial\(/);
  assert.match(action, /compOrderRowFor\(\s*\{ userId: who\.userId, eventId: null, vendorProfileId: who\.shopId \},\s*\{ service_key: sku, description: [\s\S]{0,120}?trial: true \}/);
  assert.match(action, /const sku = makerSku\(key, 'month'\);/, 'a trial is always the month SKU');
  assert.match(action, /state\.kind === 'owned' && state\.trial\) \{/, 'no buy while the free week runs');
  const screens = read('app/vendor-dashboard/shop/store/_components/store-screens.tsx');
  assert.match(screens, /<span className="contents" data-web-only="">\s*<StoreOp op="trial"/, 'Start 7 days free is web-only');
  assert.match(screens, /<span className="contents" data-web-only="">\s*<MakerKeepIt /, 'Keep it is web-only');
  const client = read('app/vendor-dashboard/shop/store/_components/store-client.tsx');
  assert.match(client, /<StoreOp op="buy" fields=\{\{ tool, period: picked \}\}/, 'Keep it runs the shipped buy');
  assert.doesNotMatch(client.slice(client.indexOf('export function MakerKeepIt')), /Card number|cardNumber/, 'no card field while the Maya card switch is off');
  assert.ok(PERIODIC_JOB_KEYS.includes('maker-trial-emails'), 'the email job is registered');
  assert.match(read('lib/daily-email-jobs.ts'), /runClaimedJob\('maker-trial-emails', GUEST_REMINDER_GAP_MS,/);
});
