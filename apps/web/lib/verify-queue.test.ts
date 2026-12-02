/**
 * GUARD — THE VERIFICATION LINE (owner 2 Dec 2026: "1 hr - 1 week. give them a submission ticket number. so they know
 * how many are before them? … if they resubmit, their queueing restarts? this way we can process them 1 at a time").
 *
 *   1 · the line says the ticket, the count ahead and the window — and a FAILED count never reads as "you're next";
 *   2 · the place in line is `submitted_at`, which Submit stamps afresh every time (so a resubmit restarts it);
 *   3 · the admin queue is oldest-first on that same column (one at a time, in order);
 *   4 · only waiting statuses hold a place, and the old "5 business days" words are gone from what a supplier reads;
 *   5 · SABOTAGE — the checks can fail.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { IN_LINE_STATUSES, VERIFY_WINDOW_WORDS, queueLine, ticketLine } from '@/lib/verify-queue';

const WEB = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('1 · the line: ticket, how many ahead, the window — a failed count is said, never "next"', () => {
  assert.equal(VERIFY_WINDOW_WORDS, '1 hour to 1 week');
  // Owner 2 Dec 2026: the place as a number ("You're #4 in line"), the long ticket in small print.
  assert.equal(queueLine({ ticket: 'S89V-ABC', ahead: 3, beingChecked: false }), "You're #4 in line. Checks take 1 hour to 1 week.");
  assert.equal(queueLine({ ticket: 'S89V-ABC', ahead: 1, beingChecked: false }), "You're #2 in line. Checks take 1 hour to 1 week.");
  assert.equal(queueLine({ ticket: 'S89V-ABC', ahead: 0, beingChecked: false }), "You're next in line. Checks take 1 hour to 1 week.");
  assert.equal(queueLine({ ticket: 'S89V-ABC', ahead: 0, beingChecked: true }), 'Setnayan is checking your papers now.');
  assert.equal(ticketLine({ ticket: 'S89V-ABC', ahead: 3, beingChecked: false }), 'Ticket S89V-ABC');
  const failed = queueLine({ ticket: 'S89V-ABC', ahead: null, beingChecked: false });
  assert.match(failed, /couldn't read your place in line/);
  assert.doesNotMatch(failed, /next/i, 'an unread count reads as "you are next"');
});

test('2 · the place in line is submitted_at, stamped afresh by every Submit — so a resubmit restarts it', () => {
  const submit = read('app/vendor-dashboard/shop/inline-docs-actions.ts');
  assert.match(submit, /status: 'pending_review',\s*submitted_at: nowIso,/, 'Submit no longer re-stamps submitted_at — a resubmit would keep its old place');
  const server = read('lib/verify-queue.server.ts');
  assert.match(server, /\.lt\('submitted_at', app\.submitted_at\)/, 'the count ahead is not "sent before mine"');
  assert.match(server, /\.in\('status', \[\.\.\.IN_LINE_STATUSES\]\)/, 'the count ahead counts decided applications too');
  assert.match(server, /select\('application_id', \{ count: 'exact', head: true \}\)/, 'the read returns rows, not only a number');
});

test('3 · the admin queue takes them oldest first', () => {
  assert.match(read('app/admin/verify/page.tsx'), /\.order\('submitted_at', \{ ascending: true, nullsFirst: false \}\)/);
});

test('4 · only waiting submissions hold a place; the supplier no longer reads "5 business days"', () => {
  assert.deepEqual([...IN_LINE_STATUSES], ['pending_review', 'in_review']);
  for (const rel of ['app/vendor-dashboard/shop/_components/verify-section.tsx', 'lib/vendor-first-steps.ts', 'lib/help/supplier-1.ts']) {
    assert.doesNotMatch(read(rel), /5 business days|5 working days/, `${rel} still promises the old window`);
  }
  assert.match(read('app/vendor-dashboard/shop/_components/verify-section.tsx'), /queueLine\(verify\.queue\)/, 'the papers section lost the line');
  assert.match(read('lib/vendor-first-steps.server.ts'), /queueWords: await readQueuePlace\(application\)/, "Today's row lost the line");
  assert.match(read('app/vendor-dashboard/profile/details-data.ts'), /queue: await readQueuePlace\(app\)/, 'Your details lost the line');
});

test('5 · SABOTAGE — the line can fail', () => {
  assert.notEqual(queueLine({ ticket: 'T', ahead: null, beingChecked: false }), queueLine({ ticket: 'T', ahead: 0, beingChecked: false }));
  assert.doesNotMatch('submitted_at: app.submitted_at', /\.lt\('submitted_at', app\.submitted_at\)/);
});
