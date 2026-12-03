/**
 * 🪪 THE LOGO IS ON THE DASHBOARD (owner 3 Dec 2026: "i was thinking to have the logo to be easily accessible in the
 * dashboard not inside event hub"; approved drawing `logo_dashboard_2026-12-03_fable.html` v2).
 *
 * Holds the claim, not a proxy for it:
 *   1. Today's cover band draws the tile beside the names AND on the pinned line, both opening the one sheet;
 *   2. Home hands the band a face read from the render's ONE event row (every column it asks is carried);
 *   3. Event Details › Logo / monogram opens the same sheet, and still reaches the Logo studio through it;
 *   4. the face is the logo guests see (`heroMarkSvg`), honours "use our names", and falls back to initials;
 *   5. sending is a dashboard action that refuses a limited helper (held by the area-rules test, named here).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripComments } from '@/lib/strip-comments';
import { DASHBOARD_ROW_CARRIES } from '@/lib/event-row-once';
import { LOGO_TILE_READS, logoTileFace } from '@/lib/logo-tile';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => stripComments(readFileSync(join(HERE, rel), 'utf8'));

const BAND = read('home-cover-band.tsx');
const PIN = read('home-cover-pin.tsx');
const DOOR = read('logo-door.tsx');
const HOME = read('../page.tsx');
const FIRST = read('home-first-screen.tsx');
const DETAILS = read('../details/page.tsx');

test('the cover band carries the tile beside the names and on the pinned line', () => {
  assert.match(BAND, /<LogoTile eventId=\{logo\.eventId\} face=\{logo\.face\} \/>/, 'no 48 px tile beside the names');
  assert.match(BAND, /<HomeCoverPin[^>]*logo=\{logo \? <LogoTile[^>]*pinned \/>/, 'the pinned line lost its tile');
  assert.match(PIN, /\{logo\}/, 'the pin line never draws the tile it is given');
  assert.match(FIRST, /logo=\{logo \? \{ eventId, face: logo \} : null\}/, 'Home never hands the band its logo');
  assert.match(HOME, /logo=\{viewerMemberType === 'couple' \|\| viewerMemberType === 'coordinator' \? logoTile : null\}/);
});

test('both doors open the one "Your logo" sheet', () => {
  assert.match(DOOR, /import\('\.\/logo-sheet'\)\.then\(\(m\) => m\.LogoSheet\)/, 'the sheet is not the shipped LogoSheet');
  assert.equal((DOOR.match(/useLogoSheet\(/g) ?? []).length, 3, 'a door no longer opens the shared sheet');
  assert.match(DOOR, /onClick=\{show\}[\s\S]*onClick=\{show\}/);
  assert.match(DETAILS, /<LogoDetailsRow[\s\S]{0,300}?tool=\{maker \? `\$\{base\}\/launch\?tool=logo` : null\}/, 'the row lost its way to the studio');
  assert.ok(!/<Row row="logo"/.test(DETAILS), 'the old Maker-only logo row came back');
});

test("the tile's face is read from the render's one event row", () => {
  for (const c of LOGO_TILE_READS.split(',').map((x) => x.trim())) {
    assert.ok((DASHBOARD_ROW_CARRIES as readonly string[]).includes(c), `${c} is not on the one row — the tile would cost a request`);
  }
  assert.ok(HOME.includes(`eventRowOnce(supabase, eventId, '${LOGO_TILE_READS}',`), 'Home asks the one row for other columns than the face is drawn from');
});

const MARK = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M10 10h80v80H10z" fill="#123456"/></svg>';

test('the face is the logo guests see, or the initials', () => {
  const on = logoTileFace({ display_name: 'Indalecio & Claire', monogram_custom_svg: MARK, logo_wanted: true });
  assert.ok(on.src?.startsWith('data:image/svg+xml'), 'a logo drew no image');
  assert.equal(on.initials, 'IC');
  const off = logoTileFace({ display_name: 'Indalecio & Claire', monogram_custom_svg: MARK, logo_wanted: false });
  assert.equal(off.src, null, '"use our names" was ignored');
  const none = logoTileFace({ display_name: 'Indalecio & Claire' });
  assert.deepEqual(none, { src: null, initials: 'IC' });
  assert.deepEqual(logoTileFace(null).src, null);
});
