// Renders ONE draw file on its own, for checking: node _src/draw-test.mjs _src/draw/<file>.mjs <out.html>
// Needs LUCIDE_ICONS (see build.mjs). Fails on a missing field or a frame that throws.
import fs from 'node:fs';
import path from 'node:path';
import { CSS } from './css.mjs';
import { MAP_CSS } from './map-css.mjs';
import { frame, fontCss } from './house-lib.mjs';

const [file, out] = process.argv.slice(2);
const { screens } = await import(path.resolve(file));
const fam0 = path.basename(file).startsWith('supplier') ? 'sup' : path.basename(file).startsWith('guest') ? 'hub' : path.basename(file).startsWith('visitor') ? 'pub' : 'ev';
let html = '';
for (const s of screens) {
  if (s.frames) {
    // demos shape: frames: [{ label, size: 'p390'|'d1280', fam: 'pub'|'ev'|'sup'|'hub', fn: (dark) => html, h }]. Each is drawn light, then dark (hub: light only).
    for (const k of ['url', 'name', 'sources']) if (!s[k]) throw new Error(`${s.url || '?'}: missing ${k}`);
    const out = [];
    for (const fr of s.frames) { const fam = fr.fam || 'pub'; for (const dark of fam === 'hub' ? [false] : [false, true]) out.push(frame({ size: fr.size || 'p390', fam, dark, title: `${fr.label}${fam === 'pub' && dark ? ' · dark' : ''}`, h: fr.h }, fr.fn(dark))); }
    html += `<h3 style="margin:24px 0 4px">${s.name} <code>${s.url}</code></h3><div class="strip">${out.join('')}</div>`;
    continue;
  }
  for (const k of ['url', 'name', 'frame', 'sources']) if (!s[k]) throw new Error(`${s.url || '?'}: missing ${k}`);
  const f = s.fam || fam0;
  const frames = [frame({ size: 'p390', fam: f, title: s.name, h: s.h || 760 }, s.frame(false))];
  if (f === 'ev' || f === 'sup') frames.push(frame({ size: 'p390', fam: f, dark: true, title: s.name, h: s.h || 760 }, s.frame(true)));
  for (const [label, fn] of Object.entries(s.states || {})) frames.push(frame({ size: 'p390', fam: f, title: `${s.name} · ${label}`, h: s.h || 760 }, fn(false)));
  html += `<h3 style="margin:24px 0 4px">${s.name} <code>${s.url}</code></h3><div class="strip">${frames.join('')}</div>`;
}
fs.writeFileSync(out, `<!doctype html><meta charset="utf-8"><style>${fontCss({ hub: true })}${CSS}${MAP_CSS}</style><body><div class="wrap">${html}</div></body>`);
console.log(screens.length, 'screens →', out);
