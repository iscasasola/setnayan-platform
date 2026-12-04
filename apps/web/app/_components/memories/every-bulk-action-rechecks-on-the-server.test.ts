/**
 * every-bulk-action-rechecks-on-the-server.test.ts — 🔒 SELECT NEVER TRUSTS THE CLIENT (owner 3 Dec 2026, long-press
 * select: "every permission is re-checked on the server per photo"). The bar's counts are a courtesy; the list it sends
 * is a wish. Each bulk write goes through the SHIPPED action, folded to take many (no new server action past the cap):
 *   1 · Hide: the caller must be a host (`requireCouple`), and every id is bound to THIS event in the same write;
 *   2 · Delete: a host, and each photo read and deleted under `.eq('event_id', eventId)`, one at a time;
 *   3 · Tag · Chapter: the signed-in person, the manager role for tags, every photo and every guest bound to THIS
 *       event; a chapter goes photo by photo through the database's own rule (`papic_memories_set_chapter`).
 *   4 · No new server action file for select.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const ROOT = process.cwd();
const read = (rel: string) => stripComments(readFileSync(join(ROOT, rel), 'utf8'));
const MOD = read('app/dashboard/[eventId]/studio/papic/moderation/actions.ts');
const TAGS = read('app/dashboard/[eventId]/memories/photo-tag-actions.ts');

const body = (src: string, start: string) => {
  const i = src.indexOf(start);
  assert.ok(i >= 0, `${start} is gone`);
  const next = src.indexOf('\nexport async function', i + start.length);
  const nextFn = src.indexOf('\nasync function', i + start.length);
  const ends = [next, nextFn].filter((n) => n > 0);
  return src.slice(i, ends.length ? Math.min(...ends) : undefined);
};

test('1 · Hide many: a host, every id bound to this event in the one write', () => {
  for (const [fn, table, col] of [
    ['setCaptureHidden', 'papic_guest_captures', 'capture_id'],
    ['setSeatPhotoHidden', 'papic_photos', 'photo_id'],
  ] as const) {
    const b = body(MOD, `export async function ${fn}(`);
    assert.match(b, /await requireCouple\(eventId\);/, `${fn}: no host check`);
    assert.match(b, new RegExp(`\\.from\\('${table}'\\)\\s*\\.update\\([\\s\\S]{0,120}?\\.in\\('${col}', \\w+\\)\\s*\\.eq\\('event_id', eventId\\)`), `${fn}: a picked id is not bound to this event`);
    assert.match(b, /if \(bulk\) \{\s*const done = \(changed \?\? \[\]\)/, `${fn}: the answer does not count the rows really changed`);
  }
});

test('2 · Delete many: a host, each photo read and deleted under this event', () => {
  const b = body(MOD, 'export async function deletePhotoForever(');
  assert.match(b, /await requireCouple\(eventId\);/, 'delete: no host check');
  assert.match(b, /for \(const \{ table, id \} of picks\)/, 'delete: the photos are not taken one at a time');
  assert.ok((b.match(/\.eq\('event_id', eventId\)/g) ?? []).length >= 2, 'delete: the read and the delete are not both bound to this event');
});

test('3 · Tag and Chapter many: the manager role, the photos and the guests bound to this event', () => {
  const b = body(TAGS, 'async function manyPhotos(');
  assert.match(b, /papic_memories_set_chapter/, 'a chapter no longer goes through the database’s own rule');
  assert.match(b, /for \(const r of refs\) \{\s*const \{ data: refusalCode, error \} = await supabase\.rpc\('papic_memories_set_chapter'/, 'chapters are not checked photo by photo');
  assert.match(b, /memoriesManagerRole\(supabase, eventId, userId\)/, 'tags no longer check the manager role');
  assert.match(b, /\.in\(idCol, ids\)\.eq\('event_id', eventId\)/, 'a picked photo is not bound to this event');
  assert.match(b, /\.from\('guests'\)\.select\('guest_id'\)\.in\('guest_id', wanted\)\.eq\('event_id', eventId\)/, 'a picked guest is not bound to this event');
  const entry = TAGS.slice(TAGS.indexOf('export async function memoriesPhotoTags('));
  const user = entry.search(/auth\.getUser\(\)/);
  const many = entry.indexOf('return manyPhotos(');
  assert.ok(user > 0 && many > user, 'the many-photo path runs before the signed-in check');
});

test('4 · select adds no new server action file', () => {
  const dir = join(ROOT, 'app/_components/memories');
  for (const f of readdirSync(dir).filter((n) => /\.(ts|tsx)$/.test(n) && !n.includes('.test.'))) {
    assert.doesNotMatch(readFileSync(join(dir, f), 'utf8'), /^['"]use server['"]/m, `${f} is a new server action file`);
  }
});

/**
 * Live (2 Dec 2026): RAGE_TAP "Continue" on /dashboard/[id]/memories, then `DB ZERO ROW · DELETE papic_photos` two
 * seconds later. `busy` disables Continue only on the next render, so quick taps each sent a delete. The press itself
 * now holds a ref and a second press while one is in flight does nothing.
 */
test('the bulk delete sends once per press, however fast the taps', () => {
  const src = stripComments(readFileSync(join(process.cwd(), 'app/_components/memories/event-memories-gallery.tsx'), 'utf8'));
  const body = src.slice(src.indexOf('const deletePicked = async'), src.indexOf('const BAR_ICON'));
  const guard = body.indexOf('if (deleting.current) return;');
  const set = body.indexOf('deleting.current = true;');
  const send = body.indexOf("saveInPlace('memories.deletePhotoForever'");
  const clear = body.indexOf('deleting.current = false;');
  assert.ok(guard >= 0 && set > guard && send > set && clear > send, 'guard → claim → send → release');
});
