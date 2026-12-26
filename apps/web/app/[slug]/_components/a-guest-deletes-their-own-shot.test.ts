/**
 * 🗑 A GUEST DELETES A PHOTO OR VIDEO THEY SENT — owner 25 Dec 2026, "Yes to all three". What the database refuses is
 * executed in `tests/db/a-guest-deletes-a-photo-they-sent.db.test.ts`; this pins the app half around it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { EVENT_MEDIA_KEY_SETS, planPapicRowDeletes } from '@/lib/event-media-sweep-core';
import { stripComments } from '@/lib/strip-comments';

const read = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));
const LIB = read('lib/guest-deletes-own-shot.server.ts');

test('it is asked before it is deleted, and only a yes sends anything', () => {
  const tile = read('app/[slug]/_components/your-shot-tile.tsx');
  const button = read('app/[slug]/_components/delete-my-shot.tsx');
  const press = button.slice(button.indexOf('async function press()'));
  assert.ok(press.indexOf('await confirm(') < press.indexOf('if (!yes) return;'));
  assert.ok(press.indexOf('if (!yes) return;') < press.indexOf('askToTakeMyPhotoDown('), 'the delete is sent before the answer');
  assert.match(press, /destructive: true/);
  assert.match(press, /still counts as one of your shots/, 'the guest is not told the shot is not given back');
  assert.match(press, /Copies people already saved or printed stay with them/, 'the box promises more than a delete can reach');
  assert.match(tile, /\{wall \? \(\s*<DeleteMyShot/, 'drawn on a page that cannot honour it');
});

test('the camera’s My shots has the same button, only for a shot the event has, and never on a seat camera', () => {
  const sheet = read('app/papic/guest/_components/my-shots-sheet.tsx');
  assert.match(sheet, /import \{ DeleteMyShot \} from '@\/app\/\[slug\]\/_components\/delete-my-shot'/);
  assert.match(sheet, /\{viewing\.sent && !viewing\.waiting \? \(\s*<DeleteMyShot/);
  const camera = read('app/papic/guest/_components/papic-guest-capture.tsx');
  assert.match(camera, /id && !seat \? \{ sourceTable, sourceId: id \} : null/);
  assert.match(camera, /if \(sentId\) setSentAs\(/, 'a shot of this visit never learns its id at the event');
  assert.match(camera, /\.filter\(\(sh\) => !drawnSent\.has\(sh\.id\)\)/, 'a shot of this visit is drawn twice once the page’s list is read again');
  // Its words live in the one button, and nowhere else.
  for (const src of [sheet, camera, read('app/[slug]/_components/your-shot-tile.tsx')]) assert.doesNotMatch(src, /still counts as one of your shots/);
});

test('the guest is the session’s, and the action never reads one from the form', () => {
  const src = read('app/[slug]/actions.ts');
  const at = src.indexOf('export async function askToTakeMyPhotoDown(');
  const body = src.slice(at, src.indexOf('\n}\n', at));
  assert.ok(body.indexOf('if (!session || session.event_id !== eventId)') < body.indexOf("formData.get('mine') === 'delete'"));
  assert.match(body, /deleteOwnShot\(createAdminClient\(\), \{ eventId, guestId: session\.guest_id, sourceTable, sourceId \}\)/);
  assert.match(body, /if \(sourceTable === 'vendor_papic_portfolio_photos'\) return \{ ok: false/);
});

test('a photo they are only tagged in is refused, and only the database’s answer deletes a file', () => {
  const del = LIB.slice(LIB.indexOf('export async function deleteOwnShot('), LIB.indexOf('const ID_COLUMN'));
  assert.match(del, /if \(scope !== 'shot'\) return \{ ok: false, reason: 'not_yours' \}/);
  const order = ['guestScopeForPhoto(admin, target)', "admin.rpc('papic_guest_delete_own_shot'", "if (data !== 'deleted' && data !== 'already')", 'eraseFilesOfDeletedShot('];
  const at = order.map((o) => del.indexOf(o));
  assert.ok(at.every((n, i) => n >= 0 && (i === 0 || n > at[i - 1]!)), at.join());
});

test('files: every key the row carries, never on a photo nobody deleted, and the keys go only after the files', () => {
  const erase = LIB.slice(LIB.indexOf('async function eraseFilesOfDeletedShot('), LIB.indexOf('const SWEEP_BATCH'));
  assert.match(erase, /\.\.\.EVENT_MEDIA_KEY_SETS\.papic\]/);
  assert.match(erase, /\.not\('guest_deleted_at', 'is', null\)/);
  assert.match(erase, /let failed = plan\.refused;/, 'a refused file is counted as deleted');
  assert.ok(erase.indexOf('if (failed > 0) return false;') < erase.indexOf("'papic_guest_deleted_shot_files_gone'"));
  assert.ok(erase.indexOf('executeCleanupDelete(target)') < erase.indexOf('if (failed > 0) return false;'));
});

test('the hosts’ photo list leaves out one its guest deleted', () => {
  const page = read('app/dashboard/[eventId]/studio/papic/moderation/page.tsx');
  assert.equal((page.match(/\.is\('guest_deleted_at', null\)/g) ?? []).length, 2);
});

test('"See your photos" offers it only on a phone that holds this guest’s own session', () => {
  assert.match(read('app/papic/me/[token]/page.tsx'), /wallEventId=\{\(await readGuestSession\(\)\)\?\.guest_id === guest\.guest_id \? guest\.event_id : null\}/);
});

test('a cover that was taken down falls back, and the hosts’ note lists draw no picture of a deleted photo', () => {
  const after = (src: string, anchor: string) => src.slice(src.indexOf(anchor), src.indexOf(anchor) + 400);
  assert.match(after(read('app/[slug]/_components/editorial/data.ts'), ".eq('photo_id', heroPhotoId)"), /\.is\('hidden_at', null\)/);
  assert.match(after(read('app/dashboard/(account)/library/_data/editorials.ts'), ".in('photo_id', heroPhotoIds)"), /\.is\('hidden_at', null\)/);
  assert.match(after(read('app/dashboard/[eventId]/alaala/page.tsx'), ".eq('capture_id', row.photoId)"), /\.is\('guest_deleted_at', null\)/);
  const notes = read('app/dashboard/[eventId]/studio/papic/moderation/_components/kwento-queue.tsx');
  assert.equal((notes.match(/\.is\('guest_deleted_at', null\)/g) ?? []).length, 2);
});

test('other guests’ kept copies of the event page are cleared too', () => {
  const src = read('app/[slug]/actions.ts');
  const branch = src.slice(src.indexOf("formData.get('mine') === 'delete'"), src.indexOf("formData.get('mine') === 'delete'") + 1300);
  assert.match(branch, /revalidateTag\(liveDayTag\(eventId\)\)/);
});

test('a file another record names is kept: asked before any file goes, once, for the press and the clean-up', () => {
  const erase = LIB.slice(LIB.indexOf('async function eraseFilesOfDeletedShot('), LIB.indexOf('const SWEEP_BATCH'));
  const order = ['await filesOnlyThisPhotoNames(admin, { table, id }, plan.deletes)', 'if (mine === null) return true;', 'for (const target of mine)', 'executeCleanupDelete(target)'];
  const at = order.map((o) => erase.indexOf(o));
  assert.ok(at.every((n, i) => n >= 0 && (i === 0 || n > at[i - 1]!)), at.join());
  assert.equal((LIB.match(/executeCleanupDelete\(/g) ?? []).length, 1, 'a second place deletes files');
});

test('the question covers every column the sweep knows a stored file by', () => {
  const dir = join(process.cwd(), '../../supabase/migrations');
  const sql = readFileSync(join(dir, readdirSync(dir).find((f) => f.endsWith('_a_guest_deletes_a_photo_they_sent.sql'))!), 'utf8');
  const fn = sql.slice(sql.indexOf('FUNCTION public.papic_files_named_elsewhere('), sql.indexOf('FUNCTION public.papic_clip_copy_is_from_its_camera'));
  for (const [set, columns] of Object.entries(EVENT_MEDIA_KEY_SETS)) {
    for (const c of columns) assert.match(fn, new RegExp(`\\bo\\.${c}\\b`), `${set}.${c} is not asked about`);
  }
  for (const c of EVENT_MEDIA_KEY_SETS.papic) {
    // Both capture tables, not just one of them.
    assert.equal((fn.match(new RegExp(`\\bo\\.${c}\\b`, 'g')) ?? []).length >= 2, true, c);
  }
});

test('no file outside this event’s own photo folders is planned for deletion, whichever column names it', () => {
  const [eventId, otherEvent] = ['11111111-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000002'];
  const [guestId, otherGuest] = ['22222222-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000002'];
  const own = { papic_photos: `papic/event-${eventId}/`, papic_guest_captures: `papic/guest/${guestId}/` } as const;
  const outside = (table: keyof typeof own) => [
    `papic/event-${otherEvent}/seat-1/a.jpg`, `papic/event-${eventId}0/seat-1/a.jpg`, `papic/guest/${otherGuest}/a.jpg`,
    `papic/vendor-9/event-${eventId}/a.jpg`, 'papic/seat-1/a.jpg', `events/${eventId}/hero.jpg`, `events/${otherEvent}/hero.jpg`,
    'vendors/9/logo.png', `${own[table]}../event-${otherEvent}/a.jpg`, own[table], `x/${own[table]}a.jpg`,
    table === 'papic_photos' ? `papic/guest/${guestId}/a.jpg` : `papic/event-${eventId}/seat-1/a.jpg`,
  ];
  for (const table of ['papic_photos', 'papic_guest_captures'] as const) {
    for (const column of EVENT_MEDIA_KEY_SETS.papic) {
      const plan = (ref: string) => planPapicRowDeletes({ table, eventId, guestId, row: { event_id: eventId, guest_id: guestId, [column]: ref } });
      for (const key of outside(table)) {
        for (const ref of [key, `r2://setnayan-media/${key}`, `r2://setnayan-media/derivatives/${key}`]) {
          assert.deepEqual([plan(ref).deletes, plan(ref).refused], [[], 1], `${table}.${column} ${ref}`);
        }
      }
      for (const elsewhere of [`r2://setnayan-thread-files/${own[table]}a.jpg`, `https://example.com/${own[table]}a.jpg`]) {
        assert.deepEqual([plan(elsewhere).deletes, plan(elsewhere).refused], [[], 1], `${table}.${column} ${elsewhere}`);
      }
      for (const key of [`${own[table]}a.jpg`, `derivatives/${own[table]}a.jpg.avif`]) {
        assert.deepEqual(plan(`r2://setnayan-media/${key}`).deletes.map((t) => [t.bucket, t.key]), [['setnayan-media', key]]);
      }
    }
  }
});
