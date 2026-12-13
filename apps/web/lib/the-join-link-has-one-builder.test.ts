/**
 * 🔗 THE SHARED JOIN LINK HAS ONE BUILDER (Phase 8 · Host 1, board `layout-qr-share-card.html`: "The Papic crew page and
 * Invite your guests build the same join link in two places. The build makes one builder and both pages read it.")
 *
 *   1. `sharedJoinUrl` is `publicEventPath` + `/invite` on the origin — the address Invite your guests hands out.
 *   2. The crew page, its printable poster, Invite your guests and the guest list read it, and build no address of their own.
 *   3. The crew page's "Reset this code" row opens Invite your guests (owner question 49).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { sharedJoinUrl } from '@/lib/shared-join-link';
import { publicEventPath } from '@/lib/public-event-url';
import { routes } from '@/lib/routes';

const WEB = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const CREW = 'app/dashboard/[eventId]/studio/papic/crew/page.tsx';
const POSTER = 'app/dashboard/[eventId]/studio/papic/crew/poster/page.tsx';
const INVITE = 'app/dashboard/[eventId]/guests/invite/_components/share-link-panel.tsx';
const LIST = 'app/dashboard/[eventId]/guests/page.tsx';

test('1 · the builder is the public event path plus /invite, on the origin', () => {
  for (const owner of [null, 'carmina', undefined]) {
    assert.equal(sharedJoinUrl('https://setnayan.com', 'maria-jose', owner), `https://setnayan.com${publicEventPath('maria-jose', owner)}/invite`);
  }
  assert.equal(routes.dashboard.guests.invite('ev1'), '/dashboard/ev1/guests/invite');
});

test('2 · every page that hands the link out reads the one builder and builds no address itself', () => {
  for (const rel of [CREW, POSTER, INVITE, LIST]) {
    const src = read(rel);
    assert.match(src, /sharedJoinUrl\(/, `${rel} no longer reads the one builder`);
    assert.match(src, /resolveEventOwnerSlug\(createAdminClient\(\), eventId\)/, `${rel} drops the host's username`);
    assert.doesNotMatch(src, /\/\$\{(?:eventSlug|slug)\}\/invite`|publicEventPath\(slug, ownerSlug\)\}\/invite`/, `${rel} builds the join link by hand again`);
  }
});

test('3 · the crew page is the one QR card, with the poster and an honest reset row', () => {
  const src = read(CREW);
  assert.match(src, /<QrCard\b[\s\S]*?url=\{poolJoinUrl\}/);
  assert.doesNotMatch(src, /saveOnly/, 'the shared code IS a link: it keeps Share and Copy link');
  assert.match(src, /href=\{routes\.dashboard\.guests\.invite\(eventId\)\}[\s\S]*?Reset this code/);
  assert.match(src, /href=\{papicCrewPosterHref\(eventId\)\}/);
});

test('4 · Invite your guests is the one QR card, wearing the guest’s styled code', () => {
  const src = read(INVITE);
  assert.match(src, /<QrCard\b[\s\S]*?url=\{joinUrl\}[\s\S]*?styled[\s\S]*?\/>/, 'Invite left the one card (or lost its styled code)');
  assert.doesNotMatch(src, /dangerouslySetInnerHTML|<QrActions\b/, 'a hand-made plate or a second strip is back');
  assert.match(src, /<RegenerateQrButton eventId=\{eventId\} \/>/, 'Invite lost its Regenerate (and its confirm)');
  const card = read('app/_components/qr-card.tsx');
  assert.match(card, /\$\{styled \? ' qr-slot' : ''\}/, 'a styled code lost its round-capable slot');
  assert.match(card, /\{styled \? null : mark\}/, 'the card paints its S over the couple’s own mark');
});
