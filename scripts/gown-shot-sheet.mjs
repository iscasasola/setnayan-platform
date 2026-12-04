#!/usr/bin/env node
/**
 * 👗 Gown proof sheets: before / after pictures for a PR, laid out for a person to read.
 *
 *   node scripts/gown-shot-sheet.mjs <spec.json>
 *
 * It draws one HTML sheet per item and theme from PNG captures of the 3D stage, and saves a picture of that sheet as
 * `sheet_<item>_<light|dark>.jpg` (deviceScaleFactor 2, held under `maxKb`). A dev script: it ships nothing, so the
 * colours below are typed copies of the house tokens in `apps/web/app/globals.css` (`--color-page`, `--color-ink`).
 *
 * spec.json (paths are relative to the spec file):
 * {
 *   "out": "build-sessions/<folder>",        // where the sheets go
 *   "maxKb": 300,                             // optional
 *   "items": [{
 *     "id": "shoptile",
 *     "title": "Shop cloth tile · satin",
 *     "line": "One plain sentence on what changed.",
 *     "stage": "#cbc6be",                     // the stage's own scene background, behind each picture
 *     "labels": ["Before", "After"],          // optional
 *     "rows": [{
 *       "frame": "phone" | "desktop",
 *       "before": { "light": "a.png", "dark": "a-dark.png" },   // or one string for both themes
 *       "after":  { "light": "b.png", "dark": "b-dark.png" },
 *       "crop": [x, y, w, h],                 // optional, fractions of the picture: the gown with even margins
 *       "zoom": { "at": [x, y, w, h], "scale": 3 }   // optional close-up; `at` is in fractions of the picture
 *     }]
 *   }]
 * }
 */
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');

const specPath = process.argv[2];
if (!specPath) {
  console.error('usage: node scripts/gown-shot-sheet.mjs <spec.json>');
  process.exit(1);
}
const spec = JSON.parse(readFileSync(specPath, 'utf8'));
const base = dirname(resolve(specPath));
const outDir = resolve(base, spec.out ?? '.');
const maxBytes = (spec.maxKb ?? 300) * 1024;
mkdirSync(outDir, { recursive: true });

// Typed copies of the house tokens (globals.css: --color-page / --color-ink, light and dark).
const THEMES = {
  light: { page: '#F7F5F4', ink: '#2C2A29', soft: 'rgba(44,42,41,.62)', line: 'rgba(44,42,41,.16)', frame: '#FFFFFF', device: '#D9D5D1', mark: '#2C2A29' },
  dark: { page: '#121110', ink: '#F7F4EE', soft: 'rgba(247,244,238,.64)', line: 'rgba(247,244,238,.18)', frame: '#1C1A19', device: '#3A3735', mark: '#F7F4EE' },
};
const SHEET_W = 1200;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const uri = (p) => `data:image/png;base64,${readFileSync(resolve(base, p)).toString('base64')}`;
const pick = (v, theme) => (typeof v === 'string' ? v : (v[theme] ?? v.light));

/** A PNG's pixel size, read from its header (no image library needed). */
function pngSize(p) {
  const b = readFileSync(resolve(base, p));
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

/** One picture, cropped by fractions, with the close-up's region outlined on it. */
function shot(src, size, crop, zoom) {
  const [cx, cy, cw, ch] = crop;
  const ratio = (size.w * cw) / (size.h * ch);
  let mark = '';
  if (zoom) {
    const [zx, zy, zw, zh] = zoom.at;
    mark = `<i class="mark" style="left:${((zx - cx) / cw) * 100}%;top:${((zy - cy) / ch) * 100}%;width:${(zw / cw) * 100}%;height:${(zh / ch) * 100}%"></i>`;
  }
  return `<div class="shot" style="aspect-ratio:${ratio}"><img src="${src}" style="width:${100 / cw}%;transform:translate(${-cx * 100}%,${-cy * 100}%)">${mark}</div>`;
}

/** The close-up: the same region, `scale` times larger than it shows on the main picture. */
function closeUp(src, size, crop, zoom) {
  const [zx, zy, zw, zh] = zoom.at;
  const ratio = (size.w * zw) / (size.h * zh);
  const width = Math.min(100, (zw / crop[2]) * zoom.scale * 100);
  return `<div class="close" style="width:${width}%"><div class="shot" style="aspect-ratio:${ratio}"><img src="${src}" style="width:${100 / zw}%;transform:translate(${-zx * 100}%,${-zy * 100}%)"></div><span>Close-up ×${zoom.scale}</span></div>`;
}

function panel(label, path, row) {
  const src = uri(path), size = pngSize(path), crop = row.crop ?? [0, 0, 1, 1];
  const body = shot(src, size, crop, row.zoom);
  const framed = row.frame === 'phone' ? `<div class="phone">${body}</div>` : `<div class="desk"><b></b>${body}</div>`;
  return `<figure class="panel p-${row.frame}"><figcaption>${esc(label)}</figcaption>${framed}${row.zoom ? closeUp(src, size, crop, row.zoom) : ''}</figure>`;
}

function html(item, theme) {
  const t = THEMES[theme], labels = item.labels ?? ['Before', 'After'];
  const rows = item.rows
    .map((row) => `<section class="row r-${row.frame}"><h2>${row.frame === 'phone' ? 'Phone · 375 px' : 'Desktop'}</h2><div class="pair">${panel(labels[0], pick(row.before, theme), row)}${panel(labels[1], pick(row.after, theme), row)}</div></section>`)
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:${SHEET_W}px;background:${t.page};color:${t.ink};font-family:"Hanken Grotesk","Inter",system-ui,-apple-system,"Segoe UI",sans-serif;padding:40px 48px 48px;-webkit-font-smoothing:antialiased}
header{padding-bottom:24px;border-bottom:1px solid ${t.line}}
h1{font-size:30px;line-height:1.15;font-weight:650;letter-spacing:-.01em}
header p{margin-top:8px;font-size:17px;line-height:1.4;color:${t.soft};max-width:60em}
.row{margin-top:32px}
h2{font-size:13px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:${t.soft};margin-bottom:16px}
.pair{display:flex;gap:48px;justify-content:center;align-items:flex-start}
.row.r-desktop .pair{gap:24px}
.panel{display:flex;flex-direction:column;align-items:center;gap:12px}
.panel.p-phone{width:300px}
.panel.p-desktop{flex:1;min-width:0}
figcaption{align-self:flex-start;font-size:13px;font-weight:600;padding:4px 12px;border-radius:999px;border:1px solid ${t.line};background:${t.frame}}
.shot{position:relative;overflow:hidden;width:100%;background:${item.stage ?? '#cbc6be'}}
.shot img{display:block;transform-origin:0 0;max-width:none}
.phone{width:100%;padding:8px;border-radius:36px;background:${t.device}}
.phone .shot{border-radius:28px}
.desk{width:100%;border-radius:14px;overflow:hidden;border:1px solid ${t.line};background:${t.frame}}
.desk b{display:block;height:22px;border-bottom:1px solid ${t.line};background:radial-gradient(circle at 16px 11px,${t.device} 4px,transparent 5px),radial-gradient(circle at 32px 11px,${t.device} 4px,transparent 5px),radial-gradient(circle at 48px 11px,${t.device} 4px,transparent 5px)}
.mark{position:absolute;border:2px solid ${t.mark};border-radius:4px;box-shadow:0 0 0 1px rgba(255,255,255,.7)}
.close{display:flex;flex-direction:column;align-items:center;gap:8px}
.close .shot{border-radius:14px;border:2px solid ${t.mark}}
.close span{font-size:12px;color:${t.soft}}
</style></head><body><header><h1>${esc(item.title)}</h1><p>${esc(item.line)}</p></header>${rows}</body></html>`;
}

const browser = await chromium.launch();
const made = [];
for (const item of spec.items) {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({ viewport: { width: SHEET_W, height: 800 }, deviceScaleFactor: 2 });
    await page.setContent(html(item, theme), { waitUntil: 'load' });
    const file = join(outDir, `sheet_${item.id}_${theme}.jpg`);
    // Step the quality down until the sheet fits the size limit.
    let quality = 86;
    for (;;) {
      writeFileSync(file, await page.screenshot({ fullPage: true, type: 'jpeg', quality }));
      if (statSync(file).size <= maxBytes || quality <= 30) break;
      quality -= 8;
    }
    made.push(`${file} · ${Math.round(statSync(file).size / 1024)} KB · q${quality}`);
    await page.close();
  }
}
await browser.close();
console.log(made.join('\n'));
