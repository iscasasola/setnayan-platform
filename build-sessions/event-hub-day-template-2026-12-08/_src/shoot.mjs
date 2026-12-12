// Takes the pictures in ../shots from the generated drawing.
//   EXE=<path to a Chromium binary> node _src/shoot.mjs <path to node_modules/playwright>
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..');
const pw = process.argv[2].endsWith('/') ? process.argv[2] : process.argv[2] + '/';
const { chromium } = createRequire(pw)('playwright');

const open = async (scale) => {
  const b = await chromium.launch(process.env.EXE ? { executablePath: process.env.EXE } : {});
  const p = await b.newPage({ viewport: { width: 2400, height: 1200 }, deviceScaleFactor: scale });
  await p.goto('file://' + dir + '/day_template_2026-12-08_fable.html');
  await p.waitForTimeout(1500);
  return [b, p];
};

// one picture per board
const [b, p] = await open(1);
let n = 0;
for (const s of await p.$$('section.board')) {
  n++;
  const id = await s.getAttribute('id');
  await s.screenshot({ path: `${dir}/shots/${String(n).padStart(2, '0')}-${id}.png` });
}
// a phone whose content is wider than the phone is a drawing fault
const bad = await p.evaluate(() =>
  [...document.querySelectorAll('.ph')].map((e, i) => [i, e.scrollWidth - e.clientWidth]).filter((x) => x[1] > 1),
);
console.log('boards', n, 'overflowing phones', JSON.stringify(bad));
await b.close();

// the first screen, and each page in full, at 2x for a phone reader
const [b2, q] = await open(2);
const pick = {
  'first-screen-live': ['#first', 0],
  'first-screen-live-dark-ground': ['#first', 4],
  'page-1-live': ['#now', 1],
  'page-2-details': ['#details', 0],
  'page-3-camera': ['#camera', 0],
  'page-4-memories': ['#memories', 0],
  'page-5-me': ['#me', 0],
};
for (const [name, [sel, i]] of Object.entries(pick)) {
  const f = (await q.$$(`${sel} figure.fr .ph`))[i];
  await f.screenshot({ path: `${dir}/shots/${name}.png` });
}
await b2.close();
