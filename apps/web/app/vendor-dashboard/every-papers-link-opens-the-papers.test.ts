/**
 * 🔒 EVERY "SEND YOUR PAPERS" LINK OPENS THE PAPERS (shop walk, 25 Dec 2026).
 *
 * What was found: Today's "Send your 4 documents", "0/4 papers", the ⚙ on Your details, Settings › Papers and the direct
 * link all ended on Your details with no papers, or on "Opening your settings…" for good. A new shop could not send its
 * papers, so it could not be verified. Three breaks, one place (`shop-settings.tsx`):
 *   · the ⚙ NAVIGATED to `/vendor-dashboard/profile?gear=1`, and that page rises over itself, without the ⚙'s rows;
 *   · a press on a `#part` of the page already open tells the page nothing;
 *   · on the risen page the ⚙ steps aside, and took the sheet away with it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { SHOP_GEAR_SECTIONS } from './shop/_components/shop-gear-sections';

const WEB = process.cwd();
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const SHOP = 'app/vendor-dashboard/shop/_components';

function* sources(dir: string): Generator<string> {
  for (const e of readdirSync(join(WEB, dir), { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'dev') continue;
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) yield* sources(rel);
    else if (/\.tsx?$/.test(e.name) && !/\.test\./.test(e.name)) yield rel;
  }
}

test('every link to the papers names the one page that opens them', () => {
  const links: string[] = [];
  for (const file of [...sources('app'), ...sources('lib')]) {
    for (const m of read(file).matchAll(/['"`]([^'"`\s]*)#docs\b/g)) if (m[1]) links.push(`${file} → ${m[1]}`);
  }
  assert.ok(links.length >= 20, `only ${links.length} links found: the scan is blind`);
  const lost = links.filter((l) => !/ → (\/vendor-dashboard\/profile|\$\{routes\.vendorDashboard\.profile\(\)\})$/.test(l));
  assert.deepEqual(lost, [], 'a papers link names another page');
});

test('that page has the papers behind it: on its own address and risen', () => {
  assert.ok((SHOP_GEAR_SECTIONS as readonly string[]).includes('docs'));
  assert.match(read('app/vendor-dashboard/profile/page.tsx'), /gearBody=\{shopGearBodyAlways\(await searchParams\)\}/);
  assert.match(read('app/vendor-dashboard/profile/_components/details-screen.tsx'), /<ShopSegments on="details"[^>]*gearBody=\{gearBody\}/);
  // Risen, it is the same page (never a copy that could lack the rows)…
  assert.ok(existsSync(join(WEB, 'app/vendor-dashboard/@rise/(.)profile/page.tsx')));
  assert.match(read('app/vendor-dashboard/@rise/(.)profile/page.tsx'), /export \{ default \} from '\.\.\/\.\.\/profile\/page';/);
  // …and the sheet stays when the ⚙ steps aside.
  assert.match(read(`${SHOP}/shop-segments.tsx`), /\{risen && !rises \? null : <ShopSettings body=\{gearBody\} local=\{rises\} bare=\{risen\} \/>\}/);
  assert.match(read(`${SHOP}/shop-settings-rows.tsx`), /anchor="docs"|anchor=\{[^}]*docs/);
});

test('the sheet opens where it stands, on arrival and on a press', () => {
  const gear = read(`${SHOP}/shop-settings.tsx`);
  assert.match(gear, /if \(local\) window\.history\.replaceState\(null, '', href\);/);
  // EVERY Shop section page that also rises opens its ⚙ in place, with its rows already there. Found from the folders.
  const risen = readdirSync(join(WEB, 'app/vendor-dashboard/@rise')).filter((d) => d.startsWith('(.)')).map((d) => d.slice(3));
  assert.ok(risen.length >= 2, 'no risen pages found: the scan is blind');
  const sections = risen.filter((d) => {
    const page = `app/vendor-dashboard/${d}/page.tsx`;
    return existsSync(join(WEB, page)) && /shopGearBody/.test(read(page));
  });
  assert.deepEqual(sections.sort(), ['profile', 'website']);
  for (const d of sections) assert.match(read(`app/vendor-dashboard/${d}/page.tsx`), /shopGearBodyAlways\(/, `${d} rises, and its ⚙ waits for rows that never come`);
  assert.match(read(`${SHOP}/shop-segments.tsx`), /const rises = on === 'details' \|\| on === 'page';[\s\S]*<ShopSettings body=\{gearBody\} local=\{rises\}/);
  assert.match(gear, /check\(\);\s*window\.addEventListener\('hashchange', check\);\s*window\.addEventListener\('click', press, true\);/);
  assert.match(gear, /const fold = pressedFold\(e\);\s*if \(!fold\) return;\s*e\.preventDefault\(\);\s*go\(true, fold\);/);
  // One ⚙ answers for its own page only: a page risen over it has its own.
  assert.match(gear, /const inUrl = pathname === home && params\.get\('gear'\) === '1';/);
});
