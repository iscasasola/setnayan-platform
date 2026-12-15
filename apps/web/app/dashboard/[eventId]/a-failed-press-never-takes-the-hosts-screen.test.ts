/**
 * GUARD — 📵 ON THE DAY, A PRESS WHOSE REQUEST NEVER ANSWERED IS SAID IN PLACE. IT NEVER TAKES THE HOST'S SCREEN.
 * (QA walk for the 18 Dec wedding, 15 Dec 2026.)
 *
 * The owner's rule, 2026-10-11: *"make sure requests does not cause a crash"* — held for the Event Hub Maker by
 * `lib/a-failed-press-never-replaces-the-maker.test.ts`, which says plainly it does NOT claim "the supplier pages" or
 * anything else outside the Maker. The cause is one shape: a server action AWAITED INSIDE A TRANSITION with nothing to
 * catch it. A request that never answers (a venue's Wi-Fi, a phone between cells) rejects; React rethrows a
 * transition's rejection while rendering, and `/dashboard` has no boundary below `app/error.tsx` — the whole page
 * becomes "Something on our end didn't work", with whatever was typed.
 *
 * The same scan (`lib/transition-await-scan.ts`), run on 15 Dec over what a host touches in the three days before and
 * on the day, found 60 such presses. Among them: Memories › a photo's Tag (it READS on open — opening it with no signal
 * took the page) and Chapter, the bulk Tag / Chapter sheets; My list's ★ and "open your record"; the record sheet's
 * Save and Add; "Add a supplier yourself"; Record a payment; a booked supplier's Nudge; "New message"; the photo
 * wall's switches; and the Live Watch control room's every cut, Go live and End.
 *
 * WHAT IT CLAIMS
 *   1. In the folders in `SCOPE`, every `await` (or returned promise) in a function given to a transition is caught —
 *      a `try/catch` that does not rethrow, or a `.catch(…)` on the expression.
 *   2. What is still open is in `STILL_OPEN`, by file, with a CEILING (fewer passes, more fails) and the reason.
 *      Never add to it to go green; wrap the await the way the file's neighbours do.
 *   3. The scan can fire (run on a few lines of source, safe and unsafe), and the walk reads the folders (floors).
 *
 * NOT CLAIMED: that the catch says the right words (each file's own); a bare `<form action>` post; `saveInPlace` and
 * every other door is treated as able to reject — nothing is trusted here that is not proved.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanTransitionAwaits } from '@/lib/transition-await-scan';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const EVENT = 'app/dashboard/[eventId]';
const read = (rel: string) => fs.readFileSync(path.join(WEB, rel), 'utf8');

function walkDir(rel: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(path.join(WEB, rel), { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const next = `${rel}/${e.name}`;
    if (e.isDirectory()) walkDir(next, out);
    else if (/\.tsx?$/.test(e.name) && !/\.(test|spec)\.tsx?$|\.d\.ts$/.test(e.name)) out.push(next);
  }
  return out;
}

/** What the host touches before and on the day. */
const SCOPE = [
  'app/_components/memories',
  `${EVENT}/memories`,
  `${EVENT}/schedule`,
  `${EVENT}/vendors`,
  `${EVENT}/messages`,
  `${EVENT}/budget`,
  `${EVENT}/_components`,
  `${EVENT}/studio/papic`,
  `${EVENT}/studio/panood`,
  `${EVENT}/live`,
  // 16 Dec — the rest of the host's own folders, and the shared chat a host presses on the day.
  'app/_components/chat',
  `${EVENT}/studio/guest-columns`,
  `${EVENT}/studio/pakanta`,
  `${EVENT}/studio/save-the-date`,
  `${EVENT}/details`,
  `${EVENT}/_components/guest-setup`,
  'app/dashboard/(account)/_components',
  'app/dashboard/(account)/life-flash',
  'app/dashboard/(account)/people',
];

/**
 * 🧾 STILL OPEN — nothing (16 Dec): the 18 planning-time presses left on 15 Dec (building a set, Change pick / I'm
 * done, Book / Dismiss a proposal, fill from quotes, the count rule, Suppliers ⚙ rows, Clear candidates, a category's
 * Save, guest setup's Lock / Unlock) now say an unanswered request in place, as their neighbours do. Each number here
 * would be a CEILING; never add a line to go green.
 */
const STILL_OPEN: Record<string, { ceiling: number; why: string }> = {};

const FILES = [...new Set(SCOPE.flatMap((d) => walkDir(d)))].sort();
const OPEN = FILES.map((file) => ({ file, awaits: scanTransitionAwaits(file, read(file)).filter((a) => !a.guard) })).filter((f) => f.awaits.length > 0);

test('the walk reads the host’s day: its folders and the presses this was written for', () => {
  assert.ok(FILES.length >= 400, `only ${FILES.length} files in scope`);
  for (const f of [
    'app/_components/memories/memories-photo-viewer.tsx',
    'app/_components/memories/memories-select-sheets.tsx',
    `${EVENT}/vendors/_components/my-list.tsx`,
    `${EVENT}/vendors/_components/booked-row.tsx`,
    `${EVENT}/vendors/[vendorId]/workspace/_components/deposit-reservation.tsx`,
    `${EVENT}/_components/new-manual-vendor-modal.tsx`,
    `${EVENT}/_components/add-your-own-walk.tsx`,
    `${EVENT}/_components/day-of-mode/coordinator-broadcast-card.tsx`,
    `${EVENT}/messages/_components/start-thread-picker.tsx`,
    `${EVENT}/studio/papic/_components/live-wall-controls.tsx`,
    `${EVENT}/studio/panood/broadcast/control-room.tsx`,
    `${EVENT}/studio/panood/setup/go-live-card.tsx`,
    `${EVENT}/vendors/_components/accordion-lock.tsx`,
    `${EVENT}/vendors/_components/pending-lock-proposals.tsx`,
    `${EVENT}/_components/guest-setup/guest-setup-rows.tsx`,
    'app/_components/chat/coordinator-agree-button.tsx',
    'app/_components/chat/decision-panel.tsx',
    `${EVENT}/studio/guest-columns/_components/column-queue-controls.tsx`,
    `${EVENT}/studio/pakanta/_components/pakanta-music-form.tsx`,
    `${EVENT}/studio/save-the-date/_components/StdBuilderClient.tsx`,
    `${EVENT}/details/_components/people-with-access.tsx`,
    'app/dashboard/(account)/_components/life-story-section.tsx',
    'app/dashboard/(account)/life-flash/_components/story-people.tsx',
    'app/dashboard/(account)/people/_components/people-roster-view.tsx',
    'app/dashboard/(account)/people/_components/find-or-invite.tsx',
  ]) {
    assert.ok(FILES.includes(f), `${f} left the scope`);
    assert.ok(scanTransitionAwaits(f, read(f)).length > 0, `${f}: the scan finds no awaited press at all — it moved, or the scan is blind to it`);
  }
});

test('🔴 every awaited press in the host’s day is caught where it is written', () => {
  const bad = OPEN.filter((f) => !STILL_OPEN[f.file]).map((f) => `${f.file}\n${f.awaits.map((a) => `     L${a.line} ${a.starter}(…) awaits ${a.awaited}`).join('\n')}`);
  assert.deepEqual(bad, [], `an unanswered request here replaces the whole page with the app's error screen:\n${bad.join('\n')}\n`);
});

test('what is still open only goes down', () => {
  for (const [file, { ceiling }] of Object.entries(STILL_OPEN)) {
    assert.ok(fs.existsSync(path.join(WEB, file)), `${file} is gone — drop its STILL_OPEN line`);
    const n = OPEN.find((f) => f.file === file)?.awaits.length ?? 0;
    assert.ok(n <= ceiling, `${file}: ${n} uncaught awaits, the ceiling is ${ceiling}`);
  }
});

test('the scan can fire: an uncaught await is found, a caught one is not', () => {
  const unsafe = `function C(){ const [p, start] = useTransition(); const go = () => start(async () => { const r = await save(x); if (!r.ok) setErr(r.error); }); }`;
  const chained = `function C(){ const [p, start] = useTransition(); const go = () => start(async () => { const r = await save(x).catch(() => ({ ok: false })); if (!r.ok) setErr('no'); }); }`;
  const tried = `function C(){ const [p, start] = useTransition(); const go = () => start(async () => { try { await save(x); } catch { setErr('no'); } }); }`;
  assert.equal(scanTransitionAwaits('a.tsx', unsafe).filter((a) => !a.guard).length, 1);
  assert.equal(scanTransitionAwaits('a.tsx', chained).filter((a) => !a.guard).length, 0);
  assert.equal(scanTransitionAwaits('a.tsx', tried).filter((a) => !a.guard).length, 0);
});
