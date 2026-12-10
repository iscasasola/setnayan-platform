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
import React from 'react';

import { stripComments } from '@/lib/strip-comments';
import { DASHBOARD_ROW_CARRIES } from '@/lib/event-row-once';
import { LOGO_TILE_READS, logoTileFace } from '@/lib/logo-tile';

// The components rendered below are compiled with the classic JSX runtime under tsx.
(globalThis as unknown as { React: unknown }).React = React;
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

/* ⬆ UPLOAD YOUR OWN (owner 3 Dec 2026, drawing `logo_upload_door_2026-12-03`, DECISION_LOG "UPLOAD YOUR OWN DOOR IN THE
   LOGO SHEET"): a second quiet door in the sheet, to the SAME Logo editor with `add=image`, which lands on Add a layer with
   Image marked; an image read over other layers asks once whether it is the whole logo. */
const SHEET = read('logo-sheet.tsx');
const LOGO_ED = read('../launch/_components/maker-logo.tsx');
const MADE_ONCE = read('../launch/_components/maker-made-once.tsx');
const EDITOR = read('../website/editor/page.tsx');
const LAUNCH = read('../launch/page.tsx');

/** The JSX a `{cond ? (` branch opens, up to its matching `) : `. */
function branch(src: string, cond: string): string {
  const at = src.indexOf(`{${cond} ? (`);
  assert.ok(at >= 0, `no {${cond} ? (…) branch`);
  let depth = 0;
  for (let i = src.indexOf('(', at + cond.length + 1); i < src.length; i++) {
    if (src[i] === '(') depth++;
    else if (src[i] === ')' && --depth === 0) return src.slice(at, i + 1);
  }
  throw new Error('unclosed branch');
}

test('the sheet offers Upload your own beside Change your logo, and under Make your logo when there is none', async () => {
  const { logoUploadHref } = await import('@/lib/logo-files');
  assert.equal(logoUploadHref('/dashboard/E1/launch?tool=logo'), '/dashboard/E1/launch?tool=logo&add=image');
  assert.equal(logoUploadHref('/dashboard/E1/launch?tool=details&item=logo'), '/dashboard/E1/launch?tool=details&item=logo&add=image');
  assert.match(SHEET, /const upload = maker \? logoUploadHref\(maker\) : null;/, 'Upload your own is not built from the same Maker address');

  const withLogo = branch(SHEET, 'maker && upload');
  assert.match(withLogo, /data-logo-doors="logo"/);
  assert.match(withLogo, /tone="neutral" icon=\{PenLine\} label="Change your logo" href=\{maker\}/, 'Change your logo is not a quiet door to the Maker');
  assert.match(withLogo, /tone="neutral" icon=\{Upload\} label="Upload your own" href=\{upload\}/, 'Upload your own is not a quiet door beside it');
  assert.ok(!/\bmain\b/.test(withLogo), 'a door beside the logo became a main button');

  const none = branch(SHEET, 'maker && upload && !read.mark');
  assert.match(none, /tone="brand" main icon=\{PenLine\} label="Make your logo" href=\{maker\}/, 'Make your logo is no longer the main door');
  assert.match(none, /tone="neutral" icon=\{Upload\} label="Upload your own" href=\{upload\}/, 'no Upload your own when there is no logo');
  assert.ok(SHEET.includes('Make one in the Maker, or upload the one your designer made. Apply it, then you can download it'), 'the No logo line lost its upload words');
  assert.ok(SHEET.includes("'It uses a part a file cannot draw. Change it in the Maker and Apply it, then download it here.'"), 'the cannot-be-a-file words changed');
});

test('a viewer with no Maker sees neither door', () => {
  // Every Change / Upload door sits inside a branch that needs the Maker's address (null = no Maker).
  for (const label of ['Change your logo', 'Upload your own']) {
    const all = [...SHEET.matchAll(new RegExp(`label="${label}"`, 'g'))].map((m) => m.index ?? 0);
    assert.ok(all.length > 0, `no ${label} door`);
    for (const at of all) {
      const open = SHEET.lastIndexOf('{maker && upload', at);
      assert.ok(open >= 0 && at < open + branch(SHEET.slice(open), SHEET.slice(open + 1, SHEET.indexOf(' ? (', open))).length, `${label} is drawn outside the Maker's branch`);
    }
  }
  assert.ok(!/upload = .*detailsItemHref/.test(SHEET), 'Upload your own has an address of its own when there is no Maker');
});

test('add=image reaches the Logo editor, which opens on Add a layer with Image marked', async () => {
  assert.match(LAUNCH, /add: one\(search\.add\),/, 'the launch page drops ?add=');
  assert.match(EDITOR, /add: addParam,[\s\S]*<MakerLogoPanel [^>]*add=\{addParam === 'image' \? 'image' : null\}/, 'the editor page does not hand add to the Logo panel');
  assert.match(MADE_ONCE, /<MakerLogoDoor[\s\S]{0,200}add=\{add\}/, 'the Logo panel does not hand add to the editor');
  assert.match(LOGO_ED, /useState<'tools' \| 'add'>\(\(\) => \(add === 'image' \? 'add' : 'tools'\)\)/, 'add=image does not open Add a layer');
  assert.match(LOGO_ED, /useState<LogoAddKind \| null>\(\(\) => \(add === 'image' \? 'image' : null\)\)/, 'add=image does not mark Image');
  assert.match(LOGO_ED, /<LogoAddLayer [\s\S]{0,200}?marked=\{marked\}>/, "Add a layer is not told which row to mark");
  assert.ok(!/fileRef\.current\?\.click\(\)[^;]*add/.test(LOGO_ED) && (LOGO_ED.match(/fileRef\.current\?\.click\(\)/g) ?? []).length === 1, 'the picker is clicked for the couple');

  const { createElement } = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { LogoAddLayer } = await import('../launch/_components/logo-layer-cards');
  const marked = renderToStaticMarkup(createElement(LogoAddLayer, { disabled: false, onAdd: () => {}, marked: 'image' }));
  assert.match(marked, /<button[^>]*data-logo-add-kind="image"[^>]*aria-current="true"[^>]*class="[^"]*ring-2 ring-sn-accent/, 'Image is not marked');
  assert.equal((marked.match(/aria-current/g) ?? []).length, 1, 'more than Image is marked');
  const plain = renderToStaticMarkup(createElement(LogoAddLayer, { disabled: false, onAdd: () => {} }));
  assert.ok(!/aria-current|ring-sn-accent/.test(plain), 'with no add=, a row is marked');
});

test('"Use it as your whole logo?" asks only over other layers, and takes them off the draft only', async () => {
  const { uploadAsksWhole, uploadAskOthers, keepOnlyLayer } = await import('@/lib/logo-layers-edit');
  const { LOGO_MAX_LAYERS, defaultMotion } = await import('@/lib/logo-layers');
  assert.equal(uploadAsksWhole(0), false, 'an upload onto an empty logo asks');
  assert.equal(uploadAsksWhole(3), true, 'an upload over a logo does not ask');
  assert.equal(uploadAsksWhole(LOGO_MAX_LAYERS), false, 'a refused upload asks');
  const layer = (id: string, i: number) =>
    ({ id, kind: 'text', name: id, x: 0, y: 0, scale: 1, color: null, motion: defaultMotion(i), autoDelay: true, body: '<path d=""/>', w: 1, h: 1 }) as never;
  const four = [layer('a', 0), layer('b', 1), layer('c', 2), layer('img', 3)];
  assert.equal(uploadAskOthers(four, 'img'), 3);
  assert.equal(uploadAskOthers(four, null), 0);
  assert.equal(uploadAskOthers([layer('a', 0)], 'img'), 0, 'the question outlived its image');
  const whole = keepOnlyLayer(four, 'img') as Array<{ id: string; motion: { delay: number } }>;
  assert.deepEqual(whole.map((l) => l.id), ['img'], 'Use it as my logo left other layers');
  assert.equal(whole[0]!.motion.delay, defaultMotion(0).delay, 'the one layer kept its old place in the timing');
  assert.equal(keepOnlyLayer(four, 'gone'), four);

  assert.match(LOGO_ED, /if \(uploadAsksWhole\(i\)\) setAskWhole\(id\);/, 'the editor does not ask after an image is read');
  const take = LOGO_ED.slice(LOGO_ED.indexOf('const takeWhole = '), LOGO_ED.indexOf('const keepAll = '));
  assert.match(take, /setLayers\(\(cur\) => keepOnlyLayer\(cur, id\)\)/);
  assert.ok(!/flush\(|hubDraftAction|apply/i.test(take), 'Use it as my logo saves or applies by itself');
  assert.match(LOGO_ED, /<LogoUploadAsk others=\{askOthers\} onWhole=\{\(\) => takeWhole\(askWhole\)\} onKeep=\{keepAll\} \/>/);

  const { createElement } = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { LogoUploadAsk } = await import('../launch/_components/logo-layer-cards');
  const html = renderToStaticMarkup(createElement(LogoUploadAsk, { others: 3, onWhole: () => {}, onKeep: () => {} }));
  assert.ok(html.includes('Use it as your whole logo?'));
  assert.ok(html.includes('Your logo has 3 layers now. Nothing changes for guests until you tap Done.')); // ✓ Apply became ✓ Done (owner 10 Dec 2026)
  assert.ok(html.includes('Use it as my logo') && html.includes('Add it to this logo'));
  assert.ok(!/data-main/.test(html), 'an answer became a main button (Apply is the screen’s)');
  assert.ok(renderToStaticMarkup(createElement(LogoUploadAsk, { others: 1, onWhole: () => {}, onKeep: () => {} })).includes('has 1 layer now'));
});

test('only a dev lab hands the sheet its read', () => {
  assert.match(SHEET, /\(labRead \? Promise\.resolve\(labRead\) : logoShare\(eventId, \{ kind: 'read' \}\)\)/);
  for (const f of [BAND, PIN, DOOR, HOME, FIRST, DETAILS]) assert.ok(!f.includes('LabLogoSheetReadProvider'), 'the app provides the lab read');
});
