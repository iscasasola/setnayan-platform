/**
 * 📰 ARTICLES · STAGE 5b — the rules that live in code (the database half is
 * tests/db/articles-already-asked-event-line-proof-saves.db.test.ts). Drawing 5 Dec 2026, screens 25 · 28 · 29 · 32 · 33 · 35 · 36.
 *
 *   1. The event line is never typed: the Write sheet posts only "keep this part" markers; the database fills the values.
 *   2. Proof marks are the server's: read through the admin RPC; the browser only flips the person's own switch.
 *   3. The short version is the server's alone, every line checked before it is stored and again before it shows.
 *   4. Save to my event writes a Checklist task through the host's own session, carrying the way back.
 *   5. "Already asked?" asks the database; it never blocks Post.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const WEB = path.resolve(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(WEB, rel), 'utf8');
const ART = 'app/(shell)/articles/_components';
const ACTIONS = 'app/dashboard/(account)/creator/actions.ts';

test('1 · the event line is posted as markers only, never as typed values', () => {
  const act = read(ACTIONS);
  assert.match(act, /event_line_type: eventLine \? 'mine' : null,/);
  assert.match(act, /event_line_pax: keep\('pax'\),/);
  assert.match(act, /event_line_region: keep\('region'\) === 1 \? 'mine' : null,/);
  assert.match(act, /event_line_month: keep\('month'\),/);
  assert.doesNotMatch(act, /formData\.get\('event_line_(pax|region|month)'\)\s*as|Number\(formData\.get\('event_line/, 'a typed event-line value reached the insert');
  const sheet = read(`${ART}/add-my-event.tsx`);
  assert.match(sheet, /name="event_line" value="1"/);
  assert.match(sheet, /name=\{`event_line_\$\{k\}`\} value="1"/);
  assert.doesNotMatch(sheet, /value=\{p\.text\}|value=\{line\./, 'a part’s words were posted as its value');
});

test('2 · proof marks are read by the server; the browser only flips its own switch', () => {
  const src = read('lib/articles.server.ts');
  assert.match(src, /admin\.rpc\('article_proof_marks', \{ p_chapter_id: article\.chapter_id \}\)/);
  const sw = read(`${ART}/proof-mark-switch.tsx`);
  assert.match(sw, /supabase\.from\('users'\)\.update\(\{ article_proof_marks: next \}\)\.eq\('user_id', uid\)/);
  for (const f of fs.readdirSync(path.join(WEB, ART))) {
    assert.doesNotMatch(read(`${ART}/${f}`), /rpc\('article_proof_marks'/, `${f} asks for marks from the browser`);
  }
});

test('3 · the short version is stored and shown only after its lines are checked', () => {
  const maker = read('lib/article-short-version.server.ts');
  assert.match(maker, /^import 'server-only';/);
  assert.match(maker, /const lines = checkShortVersion\(raw, rows\.map\(\(r\) => r\.reply_id\)\);/);
  assert.match(maker, /if \(!lines\) return 'skipped';\s*const \{ error \} = await admin/, 'an unchecked answer could be stored');
  assert.match(maker, /\.from\('article_short_versions'\)\s*\.update\(\{ lines, reply_count: rows\.length,/);
  const src = read('lib/articles.server.ts');
  assert.match(src, /admin\.from\('article_short_versions'\)\.select\(/);
  assert.match(src, /l\.replies\.length > 0 && l\.replies\.every\(\(id\) => shownIds\.has\(id\)\)/, 'a line from a taken-down reply could still show');
  assert.match(src, /shownReplies >= SHORT_VERSION_MIN_REPLIES && shortLines\.length > 0/);
  assert.match(read('app/(shell)/articles/[slug]/page.tsx'), /if \(a\?\.shortVersionDue\) \{\s*const chapterId = a\.chapterId;\s*after\(\(\) => makeShortVersion\(chapterId\)\);/);
  for (const f of fs.readdirSync(path.join(WEB, ART))) {
    assert.doesNotMatch(read(`${ART}/${f}`), /article_short_versions/, `${f} touches the short version from the browser`);
  }
});

test('4 · Save to my event goes through the plan’s one writer, with the way back', () => {
  const save = read(`${ART}/save-to-event.tsx`);
  assert.match(save, /^'use client';/);
  assert.match(save, /form\.set\('op', 'save-task'\);/);
  assert.match(save, /form\.set\('source_href', href\);/);
  assert.match(save, /await planningRowAction\(form\)/);
  assert.doesNotMatch(save, /from\('event_checklist_items'\)|createAdminClient/, 'a second writer of the plan’s tasks');
  const act = read('app/dashboard/[eventId]/checklist-actions.ts');
  assert.match(act, /if \(op === 'save-task' && typeof eventId === 'string' && eventId\.length > 0\) return saveTaskFromArticles\(eventId, formData\);/);
  assert.match(act, /\.insert\(\{ event_id: eventId, title, source_href: rawHref \}\)/);
  // The helper check runs before any op, so a limited helper cannot save into the plan.
  assert.ok(act.indexOf('limitedHelperRefusal(formData.get') < act.indexOf("op === 'save-task'"));
  const prep = read('lib/preparation.ts');
  assert.match(prep, /href: r\.source_href \?\? checklistItemHref\(/, 'the saved task lost its way back to the post');
});

test('5 · "Already asked?" asks the database and never blocks Post', () => {
  const asked = read(`${ART}/already-asked.tsx`);
  assert.match(asked, /createClient\(\)\.rpc\('article_similar_posts', \{ p_title: words \}\)/);
  assert.match(asked, /target="_blank"/, 'opening a suggestion must keep the draft');
  assert.doesNotMatch(asked, /disabled|preventDefault|setError/, 'a suggestion must never stop Post');
});

test('6 · an Anonymous row never shows an event line or a proof mark (review of #8815, 10 Dec 2026)', () => {
  // The database stamps none (creator_chapters_event_line_stamp, article_proof_marks); the page is the second lock.
  const src = read('lib/articles.server.ts');
  assert.match(src, /eventLine:\s*row\.event_line_type && !row\.posted_anonymously\s*\?/, 'a card could carry an Anonymous post’s event line');
  assert.match(src, /proof: takenDown \|\| r\.posted_anonymously \? null : marks\.get\(r\.reply_id\)/, 'an Anonymous reply could wear a proof mark');
  assert.match(src, /proof: article\.posted_anonymously \? null : marks\.get\('post'\)/, 'an Anonymous post could wear a proof mark');
});

test('7 · the short version claims its try BEFORE the model is asked, and a failed answer stores no lines', () => {
  const maker = read('lib/article-short-version.server.ts');
  const claim = maker.indexOf('if (!(await claimTry(chapterId, lastTry === null, rows.length, now))) return \'skipped\';');
  const ask = maker.indexOf('new Anthropic()');
  assert.ok(claim > 0 && ask > claim, 'the model could be asked without a recorded try (every page view would ask again)');
  // The claim is one conditional write: an insert that does nothing on a second reader, or an update bounded by the due rule.
  assert.match(maker, /ignoreDuplicates: true \}\)\s*\.select\('chapter_id'\)/);
  assert.match(maker, /\.lte\('tried_at', triedBefore\)\s*\.lte\('tried_reply_count', triedCountAtMost\)\s*\.select\('chapter_id'\)/);
  assert.match(read('lib/articles.server.ts'), /select\('lines, tried_at, tried_reply_count'\)/, 'the page must ask the due rule of the last TRY');
});
