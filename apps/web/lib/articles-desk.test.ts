/**
 * 📰 THE ARTICLES DESK (owner 8 Dec 2026, "Approve all picks"; drawing `articles_desk`, Admin › Catalogue › Articles).
 *   1 · its lists: what each state is, what Show & sort and the search keep, and an address that carries them;
 *   2 · its words: a held row names its shop, a failed look-up says so, a late one is late from 24 hours;
 *   3 · its one action asks who is pressing before anything else, and refuses a take-down with no reason;
 *   4 · To review is the User reports rows, settled by User reports' own action: never a second queue;
 *   5 · the booked fact is asked of a held row only, and of the account's own events (pick 6);
 *   9 · the team writes and edits Setnayan's own articles, on a Manila show-on date, and never a person's post;
 *   7 · Rules is the post limit's one editor, and an empty number pauses posting;
 *   6 · a take-down or a put-back changes only a row in the other state, is kept in the Admin log, and nothing here can
 *       edit anybody's words.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { bookedFact, countStates, deskHref, deskParams, deskState, isLate, markShop, pickArticles, reviewLine, type DeskArticle, type ReviewItem } from './articles-desk';
import { readOwnArticle } from './articles-own';
import { parsePostLimit, postLimitWords } from './articles-post-limit';
import { writerNotice } from './article-moderation';

const WEB = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const NOW = new Date('2026-12-23T04:00:00Z');

test('1 · states, lists and addresses', () => {
  const s = (removedAt: string | null, heldAt: string | null, publishedAt: string | null) => deskState({ removedAt, heldAt, publishedAt }, NOW);
  assert.equal(s('x', 'x', '2026-12-01T00:00:00Z'), 'down');
  assert.equal(s(null, 'x', '2026-12-01T00:00:00Z'), 'held');
  assert.equal(s(null, null, '2026-12-23T04:00:01Z'), 'to-come', 'one second early is not public');
  assert.equal(s(null, null, null), 'to-come', 'no date is never public');
  assert.equal(s(null, null, '2026-12-23T04:00:00Z'), 'public');

  const a = (publicId: string, more: Partial<DeskArticle>): DeskArticle => ({ publicId, slug: publicId, title: publicId, by: 'Setnayan', own: true, shop: false, space: null, publishedAt: '2026-12-01', state: 'public', replies: 0, reports: 0, ...more });
  const rows = [a('old', { publishedAt: '2026-11-01', replies: 9 }), a('new', {}), a('theirs', { own: false, by: 'Anonymous', state: 'held', reports: 2, publishedAt: '2026-10-01' })];
  const ids = (p: Parameters<typeof pickArticles>[1]) => pickArticles(rows, p).map((r) => r.publicId);
  assert.deepEqual(ids({ show: 'everything', sort: 'newest', q: '' }), ['new', 'old', 'theirs']);
  assert.deepEqual(ids({ show: 'setnayan', sort: 'replies', q: '' }), ['old', 'new']);
  assert.deepEqual(ids({ show: 'people', sort: 'newest', q: '' }), ['theirs']);
  assert.deepEqual(ids({ show: 'everything', sort: 'reports', q: '' })[0], 'theirs');
  assert.deepEqual(ids({ show: 'everything', sort: 'newest', q: 'ANON' }), ['theirs']);
  assert.deepEqual(ids({ show: 'down', sort: 'newest', q: '' }), []);
  assert.deepEqual(countStates(rows), { public: 2, 'to-come': 0, held: 1, down: 0 });

  const p = deskParams({ view: 'all', show: 'held', sort: 'nonsense', q: ' maria ', item: 'S89C-0123456789', n: '-4' });
  assert.deepEqual(p, { view: 'all', item: 'S89C-0123456789', show: 'held', sort: 'newest', q: 'maria', n: 50, only: null });
  assert.equal(deskHref(p), '/admin/articles?view=all&show=held&q=maria&item=S89C-0123456789');
  assert.equal(deskHref(deskParams({})), '/admin/articles');
  assert.equal(deskParams({ item: "x'; drop" }).item, null);
});

test('2 · its words', () => {
  const i = (more: Partial<ReviewItem>) => ({ held: true, kind: 'comment', reason: 'names_a_supplier', shop: null, shopUnread: false, escalated: false, ...more }) as ReviewItem;
  assert.equal(reviewLine(i({ shop: { id: 's', name: 'Tala' } })), 'Held · names Tala');
  assert.equal(reviewLine(i({ kind: 'article', shopUnread: true })), 'Held post · couldn’t read the shop');
  assert.equal(reviewLine(i({ held: false, reason: 'spam', escalated: true })), 'Reported · Spam · escalated');
  assert.equal(isLate('2026-12-22T04:00:00Z', NOW), false);
  assert.equal(isLate('2026-12-22T03:59:59Z', NOW), true);
  assert.deepEqual(markShop('We booked tala studio once', 'Tala Studio').map((x) => [x.text, x.mark]), [['We booked ', false], ['tala studio', true], [' once', false]]);
  assert.equal(bookedFact([]), 'no');
  assert.equal(bookedFact(['deposit_paid']), 'booked');
  assert.equal(bookedFact(['contracted', 'complete']), 'completed');
  assert.deepEqual(writerNotice({ did: 'put_back', kind: 'comment' }, 'April weekends'), {
    title: 'Your comment is showing again',
    body: 'After a second look, your comment on “April weekends” is showing again.',
  });
});

test('3 · the one action asks who is pressing first, and a take-down has a reason', () => {
  const src = read('app/admin/articles/actions.ts');
  assert.deepEqual(src.match(/export async function \w+/g), ['export async function deskAct'], 'one action with an intent, never one per button');
  assert.match(src, /export async function deskAct\([^)]*\)[^{]*\{\s*const \{ userId \} = await requireAdminAction\(\);/, 'the gate must be the first statement');
  assert.match(src, /if \(intent === 'take_down' && !reason\) return \{ ok: false/);
  assert.match(read('app/admin/articles/page.tsx'), /export default async function \w+\([^)]*\)\s*\{\s*await requireAdmin\(\);/);
});

test('4 · To review is the same rows, settled by the same action', () => {
  const src = read('app/admin/articles/actions.ts');
  assert.match(src, /await resolveReport\(fd\)/);
  assert.doesNotMatch(src, /from\('user_reports'\)\s*\.(update|insert|delete|upsert)/, 'the desk settles a report its own way');
  assert.match(read('lib/articles-desk.server.ts'), /from\('user_reports'\)[\s\S]{0,260}\.in\('target_type', \['chapter', 'chapter_reply'\]\)\s*\.eq\('status', 'open'\)/);
});

test('5 · the booked fact: held rows only, the account’s own events', () => {
  assert.match(read('app/admin/articles/page.tsx'), /open\?\.held && open\.shop && open\.accountId \? await readBooked/);
  assert.match(read('lib/articles-desk.server.ts'), /from\('event_members'\)[^;]*\.eq\('member_type', 'couple'\)/);
  const card = read('app/admin/articles/_components/review-view.tsx');
  assert.ok(card.indexOf('Booked this shop on Setnayan') < card.indexOf("name: 'Reported as'"), 'the fact is drawn on a held card, never on a reported one');
  assert.equal(card.split('Booked this shop on Setnayan').length, 2);
});

test('6 · down and back: once, in the log, and nobody’s words are touched', () => {
  const src = read('lib/article-take-down.server.ts');
  assert.equal(src.match(/\.is\('removed_at', null\)/g)?.length, 2);
  assert.equal(src.match(/\.not\('removed_at', 'is', null\)/g)?.length, 2);
  assert.match(src, /from\('admin_audit_log'\)\.insert\(/);
  // Setnayan's own articles are written in one file only (`lib/articles-own.server.ts`, test 9).
  const files = ['lib/article-take-down.server.ts', 'lib/articles-desk.server.ts', 'app/admin/articles/actions.ts', ...readdirSync(join(WEB, 'app/admin/articles/_components')).map((f) => `app/admin/articles/_components/${f}`)];
  for (const f of files) for (const m of read(f).matchAll(/\.update\(\{([^}]*)\}\)/g)) assert.doesNotMatch(m[1]!, /\b(body|title|tags|space_key|slug)\b/, `${f} edits somebody's post`);
});

test('7 · Rules sets the post limit, and it has one editor', () => {
  assert.deepEqual(parsePostLimit('3', '1440'), { posts: 3, minutes: 1440 });
  assert.deepEqual(parsePostLimit(' ', '1440'), { posts: null, minutes: null }, 'an empty number pauses posting: both columns, never half');
  for (const [p, m] of [['0', '1440'], ['3.5', '1440'], ['10001', '60'], ['3', '10081'], ['3', ''], ['x', '60'], [null, '60']] as const) assert.equal(parsePostLimit(p, m), null, `${p} / ${m}`);
  assert.equal(postLimitWords(3, 1440), '3 posts a day');
  assert.equal(postLimitWords(1, 90), '1 post every 90 minutes');
  assert.equal(postLimitWords(3, null), null, 'half set is not set');

  const action = read('app/admin/articles/actions.ts');
  const save = action.slice(action.indexOf("intent === 'save_limit'"), action.indexOf("intent === 'take_down' || intent === 'put_back'"));
  assert.match(save, /revalidateTag\(GLOBAL_SETTINGS_TAGS\.platformSettings\)/);
  assert.match(save, /from\('admin_audit_log'\)\s*\.insert\(/);
  for (const old of ['app/admin/business/page.tsx', 'app/admin/business/_components/business-identity-form.tsx', 'app/admin/settings/actions.ts']) {
    assert.doesNotMatch(read(old), /articles_(posts_per_window|limit_window_minutes)/, `${old} still edits the post limit`);
  }
  assert.match(read('app/admin/articles/page.tsx'), /<PausedNote limit=\{limit\}/, 'the paused note stands on every view');
});

test('8 · taken down means everywhere: no reader of published chapters forgets it', () => {
  const readers: Record<string, number> = { 'lib/creator-public.ts': 3, 'lib/storytellers.ts': 4, 'lib/chapters-on-this-day.ts': 1, 'lib/creator-offers.ts': 1 };
  for (const [f, n] of Object.entries(readers)) {
    const reads = read(f).split("from('creator_chapters')").slice(1).map((q) => q.slice(0, q.indexOf(';'))).filter((q) => /'published'/.test(q));
    assert.equal(reads.length, n, `${f} has a new public read: check it leaves out what was taken down`);
    for (const q of reads) assert.match(q, /\.is\('removed_at', null\)/, `${f} still shows an article that was taken down`);
  }
});

test('9 · Setnayan’s own articles: Manila dates, and never a person’s post', () => {
  const form = { title: '  A   title ', words: 'One.\n\n\n\nTwo.', space: 'budget', tags: 'Venues, venues, a, b, c', day: '2026-12-24', time: '' };
  const ok = readOwnArticle(form, ['budget'], true, NOW);
  assert.deepEqual(ok, { ok: true, value: { title: 'A title', body: 'One.\n\nTwo.', spaceKey: 'budget', tags: ['venues', 'a', 'b'], showAt: '2026-12-24T00:00:00.000Z' } }, '8:00 AM in Manila is midnight UTC');
  const says = (more: Partial<typeof form>, dated = true) => {
    const r = readOwnArticle({ ...form, ...more }, ['budget'], dated, NOW);
    return r.ok ? r.value.showAt : r.message;
  };
  assert.equal(says({ day: '' }), null, 'no date shows it now');
  assert.match(says({ day: '2026-12-23', time: '11:59' }) ?? '', /has passed/, 'a time that has passed is refused, never shown now by surprise');
  assert.equal(says({ day: '2026-12-23', time: '12:01' }), '2026-12-23T04:01:00.000Z');
  assert.equal(says({ day: '2020-01-01' }, false), null, 'once public, the date is not read at all');
  assert.match(says({ day: 'soon' }) ?? '', /can’t be read/);
  assert.match(says({ title: ' ' }) ?? '', /title/);
  assert.match(says({ words: ' \n ' }) ?? '', /words/);
  assert.match(says({ words: 'x'.repeat(20001) }) ?? '', /too long/, 'never cut short in silence');
  assert.match(says({ space: 'made-up' }) ?? '', /space/);

  const own = read('lib/articles-own.server.ts');
  const edit = own.slice(own.indexOf('.update('), own.indexOf(".select('public_id')"));
  for (const must of ["eq('is_journal', true)", "eq('updated_at', target.seen)", "is('removed_at', null)"]) assert.ok(edit.includes(must), `the edit lost ${must}`);
  assert.equal(own.split('.update(').length, 2);
  assert.match(own, /\.insert\(\{[^}]*is_journal: true/);
  assert.match(own, /edited_at: out \? now\.toISOString\(\) : null/, 'only an article already public says Updated');
  assert.match(read('lib/articles.server.ts'), /editedAt: row\.is_journal \? row\.edited_at : null/);
  assert.match(read('app/(shell)/articles/[slug]/article-view.tsx'), /a\.editedAt \?[\s\S]{0,200}Updated \{articleWhen\(a\.editedAt, undefined, true\)\}/);
  assert.match(read('app/admin/articles/_components/all-view.tsx'), /a\.own && a\.state !== 'down' \?/, 'Edit stands on Setnayan’s own only');
});
