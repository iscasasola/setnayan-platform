/**
 * 🔒 THE SHOP'S COVER SHEETS OPEN WITHOUT A REQUEST (8 Nov release gate, blocker B).
 *
 * What it caught: Promote, QR, Logo, Cover and ⚙ opened with `router.replace(?sheet=… / ?view=… / ?gear=1)` and the
 * server drew each body only while the address named it — so every open AND every close re-ran the whole Shop read
 * (Promote appeared 8.4 s after the tap, measured on dev).
 *
 * What is held (each part was broken on purpose and went red, then restored):
 *   1 · The cover opens and closes its sheets with client state + `history.replaceState` — never `router.replace` /
 *       `router.push`, and no `useRouter` at all. `null` history state, so Next.js keeps `useSearchParams` in step
 *       (a restore, never a fetch) and the cover's ⚙ still reaches the pinned row's ONE settings sheet.
 *   2 · The address still opens a sheet on arrival (a deep link, a reload, a save coming back): the open sheet starts
 *       from the address and follows it.
 *   3 · Every body comes WITH the page — no `?sheet` / `?view` / `?gear` gate on the Shop page — Promote · QR · ⚙ each
 *       in a <Suspense> so the cover never waits for them.
 *   4 · The Shop tab's ⚙ door opens locally; the other Shop section pages keep navigating (their rows are drawn only
 *       for `?gear=1`).
 *   5 · The 8 Nov Logo/Cover tap fix (a309848942) stays: the hidden pinned row never takes the cover's taps.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const HERE = import.meta.dirname;
const read = (rel: string) => stripComments(readFileSync(join(HERE, rel), 'utf8'));
const PAGE = read('page.tsx');
const COVER = read('_components/shop-cover.tsx');

// 🏪 RE-AIMED 1 Dec 2026 (five tabs): the face's sheets are Logo · Cover · Name ✎ · Details ✎ · About ✎. Promote, QR,
// storage and ⚙ left the face for their tiles (their own pages), so they are pages now, not sheets — the same rule
// holds for every sheet that remains.
const FACE_SHEETS = ['logo', 'cover', 'name', 'details', 'about'] as const;

test('1 · a face sheet opens and closes without asking the server', () => {
  assert.doesNotMatch(COVER, /\brouter\.(replace|push|refresh)\s*\(|\buseRouter\b/, 'a face sheet re-runs the whole Shop page again');
  assert.match(COVER, /window\.history\.replaceState\(null, '',/, 'the face no longer writes its address in place');
  for (const id of FACE_SHEETS) {
    assert.match(COVER, new RegExp(`open=\\{sheet === (?:'${id}'|k)\\} onClose=\\{\\(\\) => closeSheet\\((?:'${id}'|k)\\)\\}`), `the ${id} sheet is not driven by the local state`);
  }
  assert.match(COVER, /const openSheet = \(id: FaceSheet\) => \{\s*setSheet\(id\);\s*replaceAddressParam\(/, 'opening does not set the state first');
  assert.match(COVER, /const closeSheet = \(id: FaceSheet\) => \{\s*setSheet\(null\);\s*replaceAddressParam\(SHEET_ADDRESS\[id\]\[0\], null\)/, 'closing leaves the address behind');
});

test('2 · the address still opens a sheet on arrival', () => {
  assert.match(COVER, /logo: \['view', 'logo'\],\s*cover: \['view', 'cover'\],\s*name: \['edit', 'name'\],\s*details: \['edit', 'details'\],\s*about: \['edit', 'about'\],/, 'a sheet lost its address');
  assert.match(COVER, /const asked = sheetInAddress\(params\);[\s\S]{0,400}const inAddress = asked && \([^;]*\) \? asked : null;\s*const \[sheet, setSheet\] = useState<FaceSheet \| null>\(inAddress\);/, 'a deep link no longer opens its sheet');
  assert.match(COVER, /useEffect\(\(\) => setSheet\(inAddress\), \[inAddress\]\);/, 'the sheet no longer follows its address');
});

test('3 · every sheet body comes with the page — none is gated on the address', () => {
  assert.doesNotMatch(PAGE, /one\('(view|edit)'\)|sp\.(view|edit)\b/, 'a face sheet’s body is gated on the address again (a server round trip per open)');
  // The face is drawn with the page's data; its one streamed part (the couple photos to answer) rides in a <Suspense>,
  // so the face never waits for it (RE-AIMED 1 Dec 2026: the face takes `answers`).
  assert.match(PAGE, /<ShopFace\s+d=\{data\}\s+answers=\{\s*<Suspense fallback=\{null\}>\s*<CouplePhotosToAnswer \/>\s*<\/Suspense>\s*\}\s*\/>/);
  assert.match(PAGE, /<ShopFace\s+d=\{data\}/);
});

test('4 · the old sheet addresses land on their new pages (no dead link)', () => {
  const sections = read('_components/shop-sections.ts');
  assert.match(sections, /if \(one\('gear'\)\) return SHOP_TOOL_HREF\.settings;/);
  assert.match(sections, /if \(sheet === 'promote' \|\| sheet === 'prints'\) return SHOP_TOOL_HREF\.promote;/);
  assert.match(sections, /if \(sheet === 'qr'\) return `\$\{SHOP_TOOL_HREF\.promote\}#my-qrs`;/);
  assert.match(sections, /if \(sheet === 'storage'\) return SHOP_TOOL_HREF\.plan;/);
  assert.match(PAGE, /const door = oldShopDoor\(sp\);\s*if \(door\) redirect\(door\);/);
});

test('5 · the Settings tile is a page; Shop’s ⚙ sheet stays for the pages that still mount it', () => {
  assert.doesNotMatch(COVER, /<ShopSettings\b/, 'a second settings door is back on the face');
  const gear = read('_components/shop-settings.tsx');
  assert.match(gear, /if \(local\) window\.history\.replaceState\(null, '', href\);\s*else router\.replace\(href, \{ scroll: false \}\);/, 'the ⚙ door lost one of its two ways');
});
