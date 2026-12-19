/**
 * PUT THIS PHOTO ON MY PAGE (owner 2026-10-15, DECISION_LOG "SIX OWNER ANSWERS" (3)) — one tap from a photo in the
 * private album puts a COPY in the page gallery — after the guests' 7-day notice (owner 2026-10-03; built 2026-10-28).
 * What must never break:
 *   · the page key is inside THIS shop's own media folder (SEC-1 — the public page signs whatever the column holds);
 *   · only this shop's album lane is a source (a posted id can never pull a stranger's file onto the page);
 *   · the plan's photo cap holds and a second tap never makes a second copy;
 *   · the album photo is read with the shop's OWN client, taken-down / unscreened photos are refused, owners/admins only;
 *   · every album photo tile carries the one tap.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from './strip-comments';
import { parseClientRef, vendorOwnedMediaPolicy } from './r2-client-ref';
import { addToPageGallery, albumLaneOf, pagePhotoKeyFor } from './put-photo-on-my-page';
import { albumEventRows } from './album-event-rows';
import { collectionRows } from './supplier-collections';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

const MINE = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const THEIRS = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

test('1 · the page copy lands in THIS shop’s own folder, and passes the gallery’s own tenancy pin', () => {
  const key = pagePhotoKeyFor(MINE, `${albumLaneOf(MINE)}evt-1/photo-9.jpg`);
  assert.equal(key, `vendors/${MINE}/portfolio/from-album/evt-1-photo-9.jpg`);
  assert.ok(parseClientRef(`r2://setnayan-media/${key}`, vendorOwnedMediaPolicy(MINE)), 'the page ref fails SEC-1');
  // The same photo always maps to the same page key — a second tap is "already", never a second copy.
  assert.equal(pagePhotoKeyFor(MINE, `${albumLaneOf(MINE)}evt-1/photo-9.jpg`), key);
});

test('2 · only this shop’s album lane is a source', () => {
  assert.equal(pagePhotoKeyFor(MINE, `${albumLaneOf(THEIRS)}evt/x.jpg`), null, 'another shop’s album photo was accepted');
  assert.equal(pagePhotoKeyFor(MINE, `vendors/${MINE}/verification/dti.pdf`), null);
  assert.equal(pagePhotoKeyFor(MINE, `${albumLaneOf(MINE)}../../vendors/${THEIRS}/x.jpg`), null, 'a .. path was accepted');
  assert.equal(pagePhotoKeyFor('', `papic/vendor-/portfolio/x.jpg`), null, 'an empty shop id allowed something');
});

test('3 · the plan’s photo cap holds; a second tap adds nothing', () => {
  assert.deepEqual(addToPageGallery(['a'], 'b', 10), { kind: 'added', refs: ['a', 'b'] });
  assert.deepEqual(addToPageGallery(['a', 'b'], 'b', 10), { kind: 'already' });
  assert.deepEqual(addToPageGallery(['a', 'b'], 'c', 2), { kind: 'full', max: 2 });
  assert.deepEqual(addToPageGallery(['a'], 'b', Infinity), { kind: 'added', refs: ['a', 'b'] });
});

test('4 · the action: own client, own album row, refuses taken-down/unscreened, owners only, same pins as the gallery save', () => {
  const a = src('app/vendor-dashboard/collections/actions.ts');
  assert.match(a, /export async function putAlbumPhotoOnMyPage\(/);
  assert.doesNotMatch(a, /createAdminClient/, 'the album is read (or the notice filed) past its RLS');
  assert.match(a, /\.from\('vendor_papic_portfolio_photos'\)[\s\S]{0,200}\.eq\('vendor_profile_id', vendorId\)/, 'the album read is not pinned to this shop');
  assert.match(a, /if \(photo\.hidden_at \|\| photo\.nsfw_checked !== true\) return \{ ok: false/, 'a taken-down or unscreened photo can go on the page');
  assert.match(a, /if \(!canManageVendor\(role\)\) return \{ ok: false/, 'a helper can change the page');
  assert.match(a, /pagePhotoKeyFor\(vendorId, albumKey\)/);
  assert.match(a, /parseClientRef\(pageRef, vendorOwnedMediaPolicy\(vendorId\)\)/, 'the SEC-1 pin is missing');
  // Filed through the ONE door (`file_supplier_page_notice`). No price since 2026-11-23 (owner: the portfolio cap is
  // dropped — storage is the only limit), held by tests/db/a-suppliers-guest-photo-waits-seven-days.
  assert.match(a, /\.rpc\('file_supplier_page_notice', \{ p_photo_id: photoId, p_page_ref: pageRef \}\)/, 'the tap no longer files through the one door');
  assert.doesNotMatch(a, /insufficient|portfolioShortText|from your shop wallet/, 'a page photo is priced again');
  assert.match(a, /vendorQrGuardRejects\(\[photo\.r2_object_key\]\)/, 'the QR guard is skipped');
});

test('4b · ⏳ the tap files a 7-day guest notice — it never copies, and never writes the page gallery', () => {
  const a = src('app/vendor-dashboard/collections/actions.ts');
  assert.doesNotMatch(a, /\.from\('supplier_page_photo_notices'\)\s*\.insert\(/, 'the tap files a notice past the priced door');
  assert.doesNotMatch(a, /r2Copy\(/, 'the tap copies the photo into the public folder before the guests were told');
  assert.doesNotMatch(a, /portfolio_r2_keys:/, 'the tap writes the page gallery — the photo would be public before the 7 days');
  // A second tap is answered from the notice that exists — never a second notice, never a restarted window.
  assert.ok(a.indexOf('if (noticeRes.data) return answerForExisting(') > 0, 'a second tap files again');
  assert.ok(a.indexOf('if (noticeRes.data) return answerForExisting(') < a.indexOf("rpc('file_supplier_page_notice'"), 'the existing notice is not asked before filing');
});

test('5 · every album photo tile carries the one tap', () => {
  const s = src('app/vendor-dashboard/on-the-day/live/[eventId]/_components/portfolio-album-section.tsx');
  assert.match(s, /tiles\.map\(\(\{ photo, url \}\) => \([\s\S]{0,900}<PutOnMyPageButton photoId=\{photo\.photoId\} notice=\{noticeByPhoto\.get\(photo\.photoId\) \?\? null\} \/>/, 'a photo has no "Put on my page"');
  const b = src('app/vendor-dashboard/collections/_components/put-on-my-page-button.tsx');
  assert.match(b, /action = putAlbumPhotoOnMyPage,/);
  assert.match(b, /useActionState<[^>]*>\(notThroughAction<PutOnPageResult \| null>\(action, \{ ok: false, error: NOT_THROUGH \}\), null\)/); // 📶 a lost press says so under the button (19 Dec 2026)
  assert.match(b, /name="photo_id" value=\{photoId\}/);
});

// ── Supplier batch walk (2026-10-15) — W3: the tap must be REACHABLE on any day, and offered only where it works ──

test('6 · W3 — Your collections › Albums by event opens every booked event’s album, past and upcoming', () => {
  const rows = collectionRows({
    page: { photos: 0, videos: 0, shown: false },
    cards: null,
    albums: { photos: 3, events: 1 },
    own: null,
    delivered: null,
    instagram: null,
    moodboard: null,
  });
  assert.equal(rows.find((r) => r.key === 'albums')?.href, '/vendor-dashboard/collections/albums', 'the album row goes to the day-bound console again');
  const page = src('app/vendor-dashboard/collections/albums/page.tsx');
  assert.match(page, /href=\{`\/vendor-dashboard\/on-the-day\/live\/\$\{r\.eventId\}\/papic#portfolio`\}/, 'an event row does not open its album');
  assert.match(page, /fetchVendorRoomEventsDetailed\(supabase, profile\.vendor_profile_id\)/, 'the list is not every booked event');
  assert.doesNotMatch(page, /phToday\(\)\s*===|bookedDate === /, 'the list filters to the event day again');
  // The album page keeps its look-back door open on any day (no event-day redirect around the album).
  const papic = src('app/vendor-dashboard/on-the-day/live/[eventId]/papic/page.tsx');
  assert.doesNotMatch(papic, /if \(!isEventDay\) redirect/, 'the album page closes off the event day');
  assert.match(src('app/vendor-dashboard/on-the-day/live/[eventId]/_components/portfolio-album-section.tsx'), /id="portfolio"/);
  // Past and upcoming, one row per event.
  const r = albumEventRows(
    [
      { eventId: 'a', eventName: 'Past wedding', bookedDate: '2026-09-01' },
      { eventId: 'b', eventName: 'Next wedding', bookedDate: '2026-11-01' },
      { eventId: 'b', eventName: 'Next wedding', bookedDate: '2026-11-02' },
    ],
    { a: 2 },
    '2026-10-15',
  );
  assert.deepEqual(r.past.map((x) => x.eventId), ['a']);
  assert.deepEqual(r.upcoming.map((x) => x.eventId), ['b']);
  assert.match(r.past[0]!.line, /2 photos/);
  assert.doesNotMatch(albumEventRows([{ eventId: 'a', eventName: 'x', bookedDate: '2026-09-01' }], null, '2026-10-15').past[0]!.line, /no photos/, 'an unread count reads as "no photos"');
});

test('7 · W3 — the tap is offered only to owners/admins, and a QR-refused photo leaves no orphan copy', () => {
  const papic = src('app/vendor-dashboard/on-the-day/live/[eventId]/papic/page.tsx');
  assert.match(papic, /const canPutOnPage = canManageVendor\(await resolveVendorRoleForProfile\(/);
  assert.match(papic, /canPutOnPage=\{canPutOnPage\}/);
  const s = src('app/vendor-dashboard/on-the-day/live/[eventId]/_components/portfolio-album-section.tsx');
  assert.match(s, /\{canPutOnPage \? <PutOnMyPageButton photoId=\{photo\.photoId\} notice=\{noticeByPhoto\.get\(photo\.photoId\) \?\? null\} \/> : null\}/, 'a Helper is offered a press that is refused');
  const a = src('app/vendor-dashboard/collections/actions.ts');
  assert.ok(a.indexOf('vendorQrGuardRejects([photo.r2_object_key])') > 0, 'the QR guard no longer reads the album photo');
  // The copy now happens only at publish (lib/supplier-page-notice.server.ts); the QR guard runs before anything is filed.
  assert.ok(a.indexOf('vendorQrGuardRejects(') < a.indexOf("rpc('file_supplier_page_notice'"), 'the notice is filed before the QR guard');
});
