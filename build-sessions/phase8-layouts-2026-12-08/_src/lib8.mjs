// Helpers for the 8 Dec boards: the two sizes the brief asks for (375 and 1440), the board page with a fourth tab
// ("Owner questions"), the routes table, the "Now" shots, and a few pieces the 6 Dec boards drew per file.
import fs from 'node:fs';
import path from 'node:path';
import { CSS, FONT, SIZES, frame, strip, esc, ic, btn, sk, shell as shell6 } from './ht.mjs';

// 375 is the phone the brief names; 1440 is the desktop. Both use the 6 Dec frame (1440 is drawn at half scale).
SIZES.p375 = { w: 375, h: 800, label: '375' };
SIZES.d1440 = { w: 1440, h: 860, label: '1440', wide: true, zoom: true };

// The 6 Dec shell draws the event tabs as Today · Guests · Suppliers · Hub · Memories. The app ships
// Today · Guests · Suppliers · Memories · Hub (lib/nav-registry-defaults.ts, "BARS LOCKED 7 Nov"). These boards draw what ships.
const cell = (cls, word) => `(<div class="${cls}(?: on)?">(?:(?!<div).)*?<span>${word}</span></div>)`;
const fixNav = (h) => h.replace(new RegExp(cell('c', 'Hub') + cell('c', 'Memories'), 's'), '$2$1').replace(new RegExp(cell('ri', 'Hub') + cell('ri', 'Memories'), 's'), '$2$1');
export const shell = (o) => ((o.fam || 'ev') === 'ev' ? fixNav(shell6(o)) : shell6(o));
/** A page whose title is not drawn as a masthead (the tab or the card names it). */
export const bare = (html, title) => html.replace(`<div class="mast"><h1>${title}</h1></div>`, '');

export const li = (items) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;
export const code = (s) => `<code>${s}</code>`;

const STATES = [['full', 'Full'], ['empty', 'Empty'], ['failed', 'Failed read'], ['loading', 'Loading']];
/** Full · Empty · Failed read · Loading at 375, light then dark. states: {full,empty,failed,loading}; note: per state. */
export function phoneStates(fam, states, note = {}, { h } = {}) {
  const mk = (dark) => strip(STATES.filter(([k]) => states[k]).map(([k, label]) => frame({ size: 'p375', fam, dark, h, title: label, note: dark ? '' : note[k] || '' }, states[k])));
  return mk(false) + mk(true);
}
/** The same four states at 1440, light then dark (half scale). */
export function wideStates(fam, states, note = {}, { h } = {}) {
  const mk = (dark) => strip(STATES.filter(([k]) => states[k]).map(([k, label]) => frame({ size: 'd1440', fam, dark, h, title: label, note: dark ? '' : note[k] || '' }, states[k])));
  return mk(false) + mk(true);
}
/** One screen, light and dark, at one size. */
export const pair = (fam, title, inner, note = '', { size = 'p375', h } = {}) =>
  [frame({ size, fam, title, note, h }, inner), frame({ size, fam, dark: true, title, h }, inner)];
export const one = (fam, title, inner, note = '', { size = 'p375', dark = false, h } = {}) => frame({ size, fam, dark, title, note, h }, inner);

// ───────── "Now": the 6 Dec audit shots (375 px, as captured), read at build time ─────────
const SHOTS = process.env.SHOTS || '';
export const nowFig = (name, cap) => {
  try {
    const b64 = fs.readFileSync(path.join(SHOTS, `${name}.jpg`)).toString('base64');
    return `<figure><img alt="" src="data:image/jpeg;base64,${b64}"><figcaption class="cap">${cap}</figcaption></figure>`;
  } catch {
    return `<figure><figcaption class="cap">${cap}<br>The shot file was not found when this board was built.</figcaption></figure>`;
  }
};
export const nowView = (figs, findings, head = 'What ships today') =>
  `<p class="p8-src">Shots: the design audit of 6 Dec 2026 (branches <code>audit/design-2026-12-06-*</code>), 375 px, signed in on test accounts. Any amount in a shot is that test account's own data, not a price.</p><div class="now">${figs.join('')}</div><div class="notes"><h3>${head}</h3>${li(findings)}</div>`;

/** The real routes a board carries. rows: [area, route, file (under apps/web/app), batch, note] */
export const routes = (list) =>
  `<div class="tw"><table class="map p8-routes"><thead><tr><th>Area</th><th>Route</th><th>Page file</th><th>Batch</th><th>Note</th></tr></thead><tbody>${list
    .map(([a, r, f, b, n = '']) => `<tr><td>${a}</td><td><code>${r}</code></td><td><code>${f}</code></td><td>${b}</td><td>${n}</td></tr>`).join('')}</tbody></table></div>`;

/** Function questions: the owner decides. Each: { q, ships, rec, why, from } */
export const fqs = (list) =>
  `<ol class="p8-fq">${list.map((x) => `<li><div class="p8-q"><b>${x.q}</b>${x.from ? `<span class="tag">${x.from}</span>` : ''}</div><dl><dt>Ships today</dt><dd>${x.ships}</dd><dt>Recommended</dt><dd><b>${x.rec}</b>${x.why ? ` ${x.why}` : ''}</dd></dl></li>`).join('')}</ol>`;
/** Look choices: the controller decides. Each: [choice, what is drawn] */
export const looks = (list) => `<div class="tw"><table class="map"><thead><tr><th>Look choice</th><th>Drawn as</th></tr></thead><tbody>${list.map(([a, b]) => `<tr><td style="white-space:normal">${a}</td><td>${b}</td></tr>`).join('')}</tbody></table></div>`;

const P8_CSS = `
#v-q:checked~.sw label[for=v-q]{background:var(--b-panel);color:var(--b-fg)}
#v-q:checked~.vq{display:block}
.sw{flex-wrap:wrap;border-radius:22px}
.sw label[for=v-q]::after{content:attr(data-n);margin-left:8px;font:11px/1 var(--f-mono);padding:3px 6px;border-radius:99px;background:var(--b-acc);color:var(--b-panel)}
.p8-src{font-size:13px;color:var(--b-mute);max-width:78ch;margin:4px 0 12px}
.p8-fq{list-style:none;counter-reset:fq;padding:0;margin:8px 0 0;max-width:92ch;border-top:1px solid var(--b-line)}
.p8-fq>li{counter-increment:fq;padding:14px 0 14px 44px;border-bottom:1px solid var(--b-line);position:relative}
.p8-fq>li::before{content:counter(fq);position:absolute;left:0;top:14px;width:30px;height:30px;border-radius:99px;display:grid;place-items:center;font:700 14px/1 var(--f-ui);background:var(--b-fg);color:var(--b-panel)}
.p8-q{display:flex;gap:8px 12px;align-items:baseline;flex-wrap:wrap;font-size:16px}
.p8-fq dl{display:grid;grid-template-columns:120px 1fr;gap:6px 12px;margin:8px 0 0;font-size:14px}
.p8-fq dt{font:11px/1.6 var(--f-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--b-mute)}
.p8-fq dd{margin:0}
@media (max-width:640px){.p8-fq dl{grid-template-columns:1fr;gap:2px}.p8-fq dd{margin-bottom:6px}}
.p8-who{display:grid;grid-template-columns:1fr 1fr;gap:0;border:1px solid var(--b-line);border-radius:12px;margin:12px 0;max-width:92ch;font-size:14px}
.p8-who>div{padding:12px 16px}.p8-who>div+div{border-left:1px solid var(--b-line)}
.p8-who b{display:block;font:11px/1 var(--f-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--b-mute);font-weight:400;margin-bottom:6px}
.p8-routes td:nth-child(2),.p8-routes td:nth-child(3){white-space:normal;overflow-wrap:anywhere}
.p8-routes td:first-child{white-space:nowrap}
.p8-h{font-size:17px;margin:24px 0 4px}
/* pieces these boards add on top of the 6 Dec sheet (drawings only) */
.seg{display:inline-flex;background:var(--sec);border-radius:var(--r-full);padding:3px;flex:none}
.seg span{display:inline-flex;align-items:center;height:34px;padding:0 12px;border-radius:var(--r-full);font-size:13px;font-weight:600;color:var(--ink3);white-space:nowrap}
.seg .on{background:var(--ink);color:var(--page)}
.scroll{flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;gap:12px;padding:0 16px 16px}
.scroll>*{flex:none}
@container (min-width:1000px){.scroll{padding:0 32px 24px}.scroll.narrow{max-width:824px}}
.backlink{display:inline-flex;align-items:center;gap:4px;min-height:44px;font-size:13px;color:var(--ink3);font-weight:600}
`;
/** PillSelector (2 to 3 views): the picked view is ink, never the accent. */
export const seg = (words, on = 0) => `<span class="seg">${words.map((w, i) => `<span${i === on ? ' class="on"' : ''}>${w}</span>`).join('')}</span>`;

/**
 * A board page: the 6 Dec board with a fourth tab. b: { file, title, n, lede, r0:{exists,missing,delta},
 * proposed, now, notes, fq (function questions), looks (look choices), css }
 */
export function board8(b) {
  const head = `<meta name="claude:viewport-fit-sides" content="cover"><title>${b.title} · Phase 8 layouts</title>${FONT}<style>${CSS}${P8_CSS}${b.css || ''}</style>`;
  const body = `<div class="wrap">
<a class="crumb" href="index.html">← Phase 8 layouts · 8 Dec 2026</a>
<div class="bh"><h1>${b.title}</h1><span class="tag">Missing layout ${b.n} of 8</span><span class="tag draft">Drawing · not yet approved</span></div>
<p style="margin:0;color:var(--b-mute);max-width:70ch">${b.lede}</p>
<div class="r0"><div><b>Exists</b><span>${b.r0.exists}</span></div><div><b>Missing</b><span>${b.r0.missing}</span></div><div><b>Delta</b><span>${b.r0.delta}</span></div></div>
<input class="swi" type="radio" name="v" id="v-p" checked><input class="swi" type="radio" name="v" id="v-n"><input class="swi" type="radio" name="v" id="v-o"><input class="swi" type="radio" name="v" id="v-q">
<div class="sw" role="tablist"><label for="v-p">Proposed</label><label for="v-n">Now</label><label for="v-o">Routes and notes</label><label for="v-q" data-n="${b.fq.length}">Owner questions</label></div>
<div class="view vp">${b.proposed}</div>
<div class="view vn">${b.now}</div>
<div class="view vo"><div class="notes" style="max-width:none">${b.notes}</div></div>
<div class="view vq"><div class="p8-who"><div><b>Function · the owner decides</b>A page merged or removed, a step added or dropped, words that change a promise, money, plans and locks. Numbered below, each with what ships today and a recommendation.</div><div><b>Look · the controller decides</b>Colour, type, spacing, which shared piece draws a control, button rank, skeleton and empty states, dark parity. Listed under the questions; no owner answer is needed.</div></div><h3 class="p8-h">Function questions for the owner</h3>${fqs(b.fq)}<h3 class="p8-h">Look choices · the controller decides, no owner answer needed</h3>${looks(b.looks)}</div>
</div>`;
  return { file: b.file, title: b.title, n: b.n, fq: b.fq, lede: b.lede, carries: b.carries || '', planLine: b.planLine || '', planNote: b.planNote || '', full: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">${head}</head><body>${body}</body></html>` };
}
export { P8_CSS };
