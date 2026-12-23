/**
 * 📰 THE WRITER IS TOLD, ONCE (owner 8 Dec 2026, the Articles desk picks 1 and 3). A writer whose article Setnayan took
 * down was told nothing: it was simply gone.
 *   1 · the words are neutral, carry the reason, and never speak of a report or a reporter;
 *   2 · both the article and the comment lane tell the ACCOUNT that wrote it (a shop's or a couple's), and only for the
 *       row the write itself just changed, so a second report or a second press tells nobody again;
 *   3 · in the app only: never an email, a quiet phone notice, and the type exists in the database;
 *   4 · on the queue, an article report says "Leave it up" and takes a reason.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { NOTIFICATION_TYPE_LABEL } from './notifications';
import { PUSH_LEVEL } from './push-levels';
import { TAKEDOWN_REASONS, parseTakedownReason, takedownReasonFor, writerNotice } from './article-moderation';

const WEB = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const ACTIONS = read('app/admin/user-reports/actions.ts');
/** The take-down itself, shared by User reports and the Articles desk (since the desk was built, 23 Dec 2026). */
const REVIEW = read('lib/article-take-down.server.ts');

test('1 · neutral words, with the reason, never who reported it', () => {
  assert.deepEqual(writerNotice({ did: 'taken_down', kind: 'article', reason: 'spam' }, 'April weekends'), {
    title: 'Your article was taken down',
    body: 'After a review, your article “April weekends” was taken down. Reason: Spam.',
  });
  assert.equal(writerNotice({ did: 'taken_down', kind: 'comment', reason: 'rules' }, null).body, 'After a review, your comment was taken down. Reason: Against our posting rules.');
  assert.equal(writerNotice({ did: 'shown', kind: 'comment' }, 'April weekends').body, 'Your comment on “April weekends” was held for a quick check. It is showing now.');
  for (const kind of ['article', 'comment'] as const) {
    for (const r of TAKEDOWN_REASONS) {
      const n = writerNotice({ did: 'taken_down', kind, reason: r.key }, 'x');
      assert.doesNotMatch(`${n.title} ${n.body}`, /report|flag|complain|someone told|supplier/i);
    }
  }
  assert.equal(parseTakedownReason('Maria said so'), null, 'free words could name the reporter');
  assert.equal(takedownReasonFor('hate_harassment'), 'hate');
  assert.equal(takedownReasonFor('names_a_supplier'), 'rules');
});

test('2 · told only for the row this write changed, and to the account that wrote it', () => {
  for (const [table, kind] of [['creator_chapters', 'article'], ['creator_chapter_replies', 'comment']] as const) {
    assert.match(REVIEW, new RegExp(`from\\('${table}'\\)\\s*\\.update\\(\\{[^}]*removed_at: now[^}]*\\}\\)\\s*\\.eq\\([^\\n]*\\)\\s*\\.is\\('removed_at', null\\)\\s*\\.select\\('user_id`), `${table}: a second take-down would tell the writer again`);
    assert.match(ACTIONS, new RegExp(`from\\('${table}'\\)\\s*\\.update\\(\\{ held_at: null \\}\\)\\s*\\.eq\\([^\\n]*\\)\\s*\\.not\\('held_at', 'is', null\\)`), `${table}: a second "Show it" would tell the writer again`);
    assert.match(ACTIONS, new RegExp(`\\{ did: 'shown', kind: '${kind}'`));
  }
  // Told inside the loop over the rows the write changed, never outside it.
  assert.match(REVIEW, /for \(const row of rows\) \{[^}]*tellTheWriter\(\{ did: 'taken_down', kind: target\.kind, reason \}, writer\)/);
  assert.match(ACTIONS, /if \(action === 'hide' && isArticleReport\) \{\s*const down = await takeDown\(/, 'User reports takes one down its own way again');
  const tell = read('lib/tell-the-writer.server.ts');
  assert.match(tell, /if \(!to\.userId \|\| to\.isJournal\) return;/);
  assert.doesNotMatch(tell, /report/i, 'the notice must know nothing of the report');
});

test('3 · in the app only, quiet, and a real database value', () => {
  const emit = readFileSync(join(WEB, 'lib/notification-emit.ts'), 'utf8');
  const at = emit.indexOf('const EMAIL_ENABLED_TYPES');
  assert.doesNotMatch(stripComments(emit.slice(at, emit.indexOf(']);', at))), /'article_moderated'/);
  assert.ok(NOTIFICATION_TYPE_LABEL.article_moderated);
  assert.equal(PUSH_LEVEL.article_moderated, 'low');
  const dir = join(WEB, '../../supabase/migrations');
  const file = readdirSync(dir).find((f) => f.endsWith('_notification_type_article_moderated.sql'));
  assert.ok(file);
  assert.match(readFileSync(join(dir, file), 'utf8'), /ADD VALUE IF NOT EXISTS 'article_moderated'/);
});

test('4 · the queue says "Leave it up" on an article report, and an article comes down with a reason', () => {
  const page = read('app/admin/user-reports/page.tsx');
  assert.match(page, /isArticleReport\(r\) \? 'Leave it up' : 'Dismiss'/);
  assert.match(page, /fieldName="writer_reason"/);
  assert.match(ACTIONS, /if \(action === 'hide' && isArticleReport && !writerReason\) \{\s*throw/);
});
