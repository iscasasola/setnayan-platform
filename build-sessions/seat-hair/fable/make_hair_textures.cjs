/**
 * Writes the hair set (the two maps, both sizes, and the baby-hair map) into ./textures/ as PNG (lossless master) and WebP (what the page loads).
 * The maps are DRAWN, strand by strand, by `makeHairSet` in hair_carmina_prototype.html: nothing is downloaded, and no
 * reference photo is used. Deterministic (seeded): running it again writes the same files.
 *
 *   1. from the repo root:  python3 -m http.server 8765 --bind 127.0.0.1
 *   2. node build-sessions/seat-hair/fable/make_hair_textures.cjs [http://127.0.0.1:8765]
 *
 * Needs Playwright with Chromium (the canvas is the drawing tool).
 */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
(async () => {
  const base = process.argv[2] || 'http://127.0.0.1:8765';
  const out = path.join(__dirname, 'textures');
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage();
  await p.goto(`${base}/build-sessions/seat-hair/fable/hair_carmina_prototype.html?gen=1&size=1024`, { waitUntil: 'load', timeout: 300000 });
  await p.waitForSelector('body[data-ready="1"]', { timeout: 300000 });
  for (const size of [1024, 2048]) {
    const set = await p.evaluate((n) => { const s = window.__makeHairSet(n); return { a_png: s.a.toDataURL('image/png'), b_png: s.b.toDataURL('image/png'), a_webp: s.a.toDataURL('image/webp', 0.92), b_webp: s.b.toDataURL('image/webp', 0.92), w: s.a.width, h: s.a.height }; }, size);
    for (const k of ['a', 'b']) for (const ext of size === 1024 ? ['png', 'webp'] : ['webp']) { /* the 2048 PNG masters are 11 MB: write them on demand */
      const file = path.join(out, `hair_set_${k}_${size}.${ext}`);
      fs.writeFileSync(file, Buffer.from(set[`${k}_${ext}`].split(',')[1], 'base64'));
      console.log(path.basename(file), `${set.w}x${set.h}`, `${Math.round(fs.statSync(file).size / 1024)} KB`);
    }
  }
  /* the baby-hair map: one channel, one size (512 x 256) */
  const wisp = await p.evaluate(() => { const c = window.__makeWispMap(); return { png: c.toDataURL('image/png'), webp: c.toDataURL('image/webp', 0.92), w: c.width, h: c.height }; });
  for (const ext of ['png', 'webp']) { const file = path.join(out, `hair_wisp_512.${ext}`); fs.writeFileSync(file, Buffer.from(wisp[ext].split(',')[1], 'base64')); console.log(path.basename(file), `${wisp.w}x${wisp.h}`, `${Math.round(fs.statSync(file).size / 1024)} KB`); }
  await b.close();
})();
