/**
 * a-save-that-never-answers-gives-up.test.ts — DONE NEVER STANDS ON "SAVING…" FOR EVER (QA walk, 16 Dec 2026).
 *
 * A request the signal swallowed does not fail, it hangs; Done waited on it with no end and only a reload cleared it.
 *
 *   1 · THE TIMER — `answerWithin` hands back the answer when it comes in time, `{ answered: false }` when it does not,
 *       and still throws a rejection. The wait is 15–20 s.
 *   2 · EVERY WRITE DONE SENDS IS TIMED — the seat changes (`sendWaiting`) and each layout step (`writeLayoutNow`).
 *   3 · GIVING UP IS SAID, NEVER A ✓ — the no-signal line (`NOT_THROUGH`) with Try again; the change stays in the list;
 *       the draft on the device and the lock are kept (the run stops before either is touched).
 *   4 · NEVER SENT TWICE — the call that was given up on is kept, and the next Done reads its answer first.
 *
 * Sabotage (each goes red): `await seatWrites[call.call](fd)` with no timer · drop the `timedOut` branch in `saveAll` ·
 * mark the hung change sent · send the held call again without reading its answer.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { SEAT_SAVE_GIVE_UP_MS, SaveNeverAnswered, answerOrGiveUp, answerWithin } from '@/lib/seat-save-gives-up';

const ED = stripComments(readFileSync(join(process.cwd(), 'app', 'dashboard', '[eventId]', 'seating', '_components', 'seating-editor.tsx'), 'utf8'));
const between = (from: string, to: string): string => {
  const a = ED.indexOf(from);
  assert.ok(a >= 0, `${from} is in the editor`);
  const b = ED.indexOf(to, a + from.length);
  assert.ok(b > a, `${to} follows ${from}`);
  return ED.slice(a, b);
};

test('1 · the timer: an answer in time, a give-up when none comes, a rejection still thrown', async () => {
  assert.ok(SEAT_SAVE_GIVE_UP_MS >= 15_000 && SEAT_SAVE_GIVE_UP_MS <= 20_000, 'Done waits 15–20 s for an answer');
  assert.deepEqual(await answerWithin(Promise.resolve('ok'), 50), { answered: true, value: 'ok' });
  const never = new Promise<string>(() => {});
  const t0 = Date.now();
  assert.deepEqual(await answerWithin(never, 30), { answered: false });
  assert.ok(Date.now() - t0 < 1000, 'it gives up at the timer, not later');
  await assert.rejects(answerWithin(Promise.reject(new Error('lock lost')), 50), /lock lost/);
  await assert.rejects(answerOrGiveUp(never, 30), SaveNeverAnswered);
  assert.equal(await answerOrGiveUp(Promise.resolve(7), 30), 7);
});

test('2 · every write Done sends is timed', () => {
  const send = between('const sendWaiting = async', 'const saveAll =');
  assert.doesNotMatch(send, /await\s+seatWrites\[/, 'a seat write is never awaited bare');
  assert.doesNotMatch(send, /await\s+\(arrangeCalls/, 'nor the accepted plan');
  assert.match(send, /await answerWithin\(asked\)/);
  const layout = between('const writeLayoutNow = async', 'const saveLayout =');
  for (const w of ['saveBooths', 'saveSigns', 'updateTablePosition', 'saveFloorPlan']) {
    assert.match(layout, new RegExp(`answerOrGiveUp\\(${w}\\(fd\\)\\)`), `${w} is timed`);
    assert.doesNotMatch(layout, new RegExp(`await ${w}\\(`), `${w} is never awaited bare`);
  }
});

test('3 · giving up is said with Try again and nothing is marked saved', () => {
  const send = between('const sendWaiting = async', 'const saveAll =');
  const gaveUp = send.slice(send.indexOf('if (!got.answered)'), send.indexOf('const res = got.value'));
  assert.match(gaveUp, /timedOut = true/);
  assert.match(gaveUp, /break;/, 'the run stops at the call that did not answer');
  assert.doesNotMatch(gaveUp, /sent\.add/, 'the change is not counted as sent');
  const save = between('const saveAll =', 'const doneEditing =');
  const branch = save.slice(save.indexOf('if (r.timedOut)'), save.indexOf('if (r.failed > 0)'));
  assert.ok(branch.length > 0, 'saveAll answers a give-up before anything else');
  assert.match(branch, /setSaving\(false\)/, 'Done comes back');
  assert.match(branch, /text: NOT_THROUGH, onUndo: again, actionLabel: 'Try again'/);
  assert.match(branch, /return;/);
  assert.doesNotMatch(branch, /lock\.release|removeItem|Saved/, 'the lock and the kept draft stay; never a ✓');
  assert.ok(save.indexOf('if (r.timedOut)') < save.indexOf('localStorage.removeItem'), 'the draft is dropped only after every answer');
  assert.match(save, /err instanceof SaveNeverAnswered \? NOT_THROUGH/, 'a layout step given up on says the same line');
});

test('4 · the call given up on is never sent twice', () => {
  const send = between('const sendWaiting = async', 'const saveAll =');
  assert.match(send, /hungSave\.current = \{ id: c\.id, at: i, answer: asked, calls: JSON\.stringify\(c\.calls\) \}/, 'the unanswered call is kept');
  // 26 Dec 2026: a table deleted since rewrites the change (lib/seat-plan-settle.ts); its calls are then not the ones that hung.
  assert.match(send, /held && held\.id === c\.id && held\.calls === JSON\.stringify\(c\.calls\) \? held : null/, 'a change rewritten since resumes at a call it no longer makes');
  assert.match(send, /resume && i === resume\.at \? resume\.answer\.catch\(send\) : send\(\)/, 'its answer is read first; only a failure sends again');
  assert.match(send, /if \(resume && i < resume\.at\) continue;/, 'calls answered before it are not sent again');
});
