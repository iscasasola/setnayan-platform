// Helpers for the 11 Dec admin boards. The board page, the sizes (375 and 1440), the routes table and the owner-questions
// tab follow the 8 Dec boards (PR #8892, `phase8-layouts-2026-12-08/_src/lib8.mjs`). The stylesheet and the frame are the
// 6 Dec ones, imported unchanged through ht.mjs. This file adds only the record pieces the admin pages already wear
// (`app/admin/_components/record-kit.tsx`), drawn as pictures.
import fs from 'node:fs';
import path from 'node:path';
import { CSS, FONT, SIZES, frame, strip, esc, ic, btn, sk, shell as shell6 } from './ht.mjs';

SIZES.p375 = { w: 375, h: 800, label: '375' };
SIZES.d1440 = { w: 1440, h: 900, label: '1440', wide: true, zoom: true };

export const li = (items) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;
export const code = (s) => `<code>${s}</code>`;

/** One screen, light then dark, at one size. */
export const pair = (title, inner, note = '', { size = 'p375', h } = {}) =>
  [frame({ size, fam: 'adm', title, note, h }, inner), frame({ size, fam: 'adm', dark: true, title, h }, inner)];
export const one = (title, inner, note = '', { size = 'p375', dark = false, h, fam = 'adm' } = {}) => frame({ size, fam, dark, title, note, h }, inner);

/** The admin shell with no masthead title: a record's name is drawn by its own head (record-kit `RecordHead`). */
export const admShell = (o) => {
  const html = shell6({ fam: 'adm', on: 'People', title: '§', ...o });
  return o.title ? html.replace('<h1>§</h1>', `<h1>${o.title}</h1>`) : html.replace('<div class="mast"><h1>§</h1></div>', '');
};

// ───────── "Now": the 6 Dec admin audit shots (PR #8800), read at build time ─────────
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
  `<p class="p8-src">Shots: the admin design audit of 6 Dec 2026 (PR #8800), 375 px, the real components on fixture data in the admin labs. Any name or amount in a shot is fixture data.</p><div class="now">${figs.join('')}</div><div class="notes"><h3>${head}</h3>${li(findings)}</div>`;

/** The real routes a board carries. rows: [route, page file (under apps/web/app), note] */
export const routes = (list) =>
  `<div class="tw"><table class="map p8-routes"><thead><tr><th>Route</th><th>Page file</th><th>Note</th></tr></thead><tbody>${list
    .map(([r, f, n = '']) => `<tr><td><code>${r}</code></td><td><code>${f}</code></td><td>${n}</td></tr>`).join('')}</tbody></table></div>`;

/** Every control on a board. rows: [control, where it sits, 'Existing' | 'Planned' | 'Open PR', the source line] */
export const controls = (list) =>
  `<div class="tw"><table class="map p8-routes"><thead><tr><th>Control</th><th>Where</th><th>Status</th><th>Source</th></tr></thead><tbody>${list
    .map(([c, w, s, a]) => `<tr><td style="white-space:normal">${c}</td><td>${w}</td><td>${s === 'Planned' ? '<span class="tag draft">Planned</span>' : s === 'Open PR' ? '<span class="tag">Open PR</span>' : 'Existing'}</td><td>${a}</td></tr>`).join('')}</tbody></table></div>`;

/** Function questions: the owner decides. Each: { q, ships, rec, why } */
export const fqs = (list) =>
  `<ol class="p8-fq">${list.map((x) => `<li><div class="p8-q"><b>${x.q}</b></div><dl><dt>Ships today</dt><dd>${x.ships}</dd><dt>Recommended</dt><dd><b>${x.rec}</b>${x.why ? ` ${x.why}` : ''}</dd></dl></li>`).join('')}</ol>`;
export const looks = (list) => `<div class="tw"><table class="map"><thead><tr><th>Look choice</th><th>Drawn as</th></tr></thead><tbody>${list.map(([a, b]) => `<tr><td style="white-space:normal">${a}</td><td>${b}</td></tr>`).join('')}</tbody></table></div>`;

export const ADM_CSS = `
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
.p8-routes td{white-space:normal;overflow-wrap:anywhere}
.p8-h{font-size:17px;margin:24px 0 4px}
/* pieces drawn on top of the 6 Dec sheet (pictures of shipped pieces; the app file is named in each board's notes) */
.scroll{flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;gap:12px;padding:0 16px 16px}
.scroll>*{flex:none}
@container (min-width:1000px){.scroll{padding:0 32px 24px}.scroll.narrow{max-width:824px}}
.backlink{display:inline-flex;align-items:center;gap:6px;min-height:44px;font-size:13px;color:var(--ink3);font-weight:500}
/* record-kit: RecordHead · RecordFacts · RecordFold · RecordSection · RecordRow */
.rh{display:flex;flex-direction:column;gap:8px}
.rh .top{display:flex;gap:12px;align-items:flex-start}
.rh .ini{width:56px;height:56px;border-radius:999px;background:var(--ink);color:var(--page);display:grid;place-items:center;font-weight:600;font-size:17px;flex:none}
.rh .ini.sq{border-radius:var(--r-md)}
.rh .w{flex:1;min-width:0}
.rh small{display:block;font-size:13px;color:var(--ink3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rh .nm{font-size:22px;font-weight:800;line-height:1.15;letter-spacing:-.01em}
.rh .bd{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.facts .kv{min-height:44px;align-items:center;padding:8px 0}
.facts .kv span:last-child{text-align:right;min-width:0}
.folds{border-bottom:1px solid var(--line)}
.fd{border-top:1px solid var(--line)}
.fd .fold{padding:0}
.fd .fold .t{flex:none;max-width:70%}
.fd .fold .t b{display:flex;align-items:center;gap:8px;white-space:nowrap}
.fd .fold-b{padding:0 0 14px}
.fs{font-size:13px;color:var(--ink3);flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:right}
.rlab{display:flex;align-items:center;gap:8px;min-height:36px;font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--ink3)}
.rlab .r{margin-left:auto;font-size:13px;font-weight:600;letter-spacing:0;text-transform:none;color:var(--ink2);text-decoration:underline;text-underline-offset:3px}
.rr{display:flex;align-items:center;gap:10px;min-height:56px;padding:8px 0}
.rr+.rr{border-top:1px solid var(--line)}
.rr .t{flex:1;min-width:0}
.rr .t b{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:15px;font-weight:600;line-height:1.25}
.rr .t>span{display:block;font-size:13px;color:var(--ink3)}
.rr .acts{display:flex;gap:8px;flex:none;flex-wrap:wrap;justify-content:flex-end}
.rr>svg{color:var(--ink3)}
.rr.wrap{flex-wrap:wrap}.rr.wrap .acts{flex-basis:100%;justify-content:flex-start}
@container (min-width:600px){.rr.wrap{flex-wrap:nowrap}.rr.wrap .acts{flex-basis:auto}}
.err>.btn{align-self:flex-start}
/* PLANNED: a control that does not exist yet. Never drawn as shipped. */
.tagp{font:10px/1 var(--f-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--ink2);border:1px dashed var(--ink3);border-radius:4px;padding:3px 5px;font-weight:400;white-space:nowrap;flex:none}
/* SearchBox (app/_components/search-box.tsx): a pill, the magnifier at the left, the clear button inside */
.sb{display:flex;align-items:center;gap:8px;height:44px;padding:0 4px 0 14px;border-radius:999px;background:var(--card);border:1px solid var(--line);flex:1;min-width:0;font-size:16px;color:var(--ink3)}
.sb.focus{border-color:var(--acc);box-shadow:0 0 0 1px var(--acc)}
.sb .w{flex:1;min-width:0;display:flex;align-items:center;gap:1px;overflow:hidden;white-space:nowrap}
.sb .w b{color:var(--ink);font-weight:500}
.sb .x{width:36px;height:36px;display:grid;place-items:center;flex:none}
.sb .x i{width:20px;height:20px;border-radius:99px;background:var(--wash);display:grid;place-items:center;color:var(--ink2)}
.sb.inpage{flex:none}
@container (min-width:1000px){.pin .sb{max-width:420px}}
.mt{font-size:12px;color:var(--ink3);white-space:nowrap;flex:none}
.mt b{color:var(--ink2);font-weight:600}
/* the phone keyboard, drawn as a block: it shows what the keyboard covers */
.kb{flex:none;display:flex;flex-direction:column;gap:6px;padding:8px 4px 12px;background:var(--wash);border-top:1px solid var(--line)}
.kb div{display:flex;gap:5px;justify-content:center}
.kb i{flex:1;max-width:34px;height:38px;border-radius:var(--r-xs);background:var(--card)}
.kb i.w{max-width:none;flex:6}.kb i.m{max-width:46px;flex:1.5}
.linkrow{display:flex;align-items:center;gap:8px;min-height:48px;padding:0 6px 0 14px;border-radius:var(--r-sm);background:var(--tile);font:13px var(--f-mono);min-width:0}
.linkrow span.u{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ink2)}
.radio{display:flex;align-items:center;gap:10px;min-height:44px;font-size:15px}
.radio i{width:20px;height:20px;border-radius:99px;border:1.5px solid var(--ink3);flex:none;display:grid;place-items:center}
.radio.on i{border-color:var(--ink)}.radio.on i::after{content:"";width:10px;height:10px;border-radius:99px;background:var(--ink)}
/* view as: the bar that stays on top for the whole session */
.vabar{flex:none;display:flex;align-items:center;gap:10px;min-height:48px;padding:4px 8px 4px 16px;background:#1F1F1F;color:#F5F5F5;font-size:13px}
.vabar b{font-weight:700}.vabar .sp{flex:1}
.vabar .btn{background:#F5F5F5;color:#1F1F1F;height:36px;font-weight:700}
.vabar-wrap{position:absolute;inset:0;display:flex;flex-direction:column}
.vabar-wrap .inner{flex:1;min-height:0;display:flex;position:relative}
`;

export const tagP = '<span class="tagp">Planned</span>';
export const badge = (w) => `<span class="badge">${w}</span>`;
export const back = (w) => `<span class="backlink">${ic('arrow-left', 16)}${w}</span>`;
export const head = ({ small, name, line, badges = '', ini, sq = false }) =>
  `<div class="rh"><div class="top">${ini ? `<span class="ini${sq ? ' sq' : ''}">${ini}</span>` : ''}<div class="w"><small>${small}</small><div class="nm">${name}</div>${line ? `<small>${line}</small>` : ''}</div></div>${badges ? `<div class="bd">${badges}</div>` : ''}</div>`;
export const facts = (items) => `<div class="facts">${items.map(([k, v]) => `<div class="kv"><span>${k}</span><span>${v}</span></div>`).join('')}</div>`;
export const fold = (t, s = '', { open = false, planned = false, body = '' } = {}) =>
  `<div class="fd"><div class="fold"><div class="t"><b>${t}${planned ? tagP : ''}</b></div>${s ? `<span class="fs">${s}</span>` : ''}${ic(open ? 'chevron-up' : 'chevron-down', 18)}</div>${open ? `<div class="fold-b">${body}</div>` : ''}</div>`;
export const folds = (...f) => `<div class="folds">${f.flat().join('')}</div>`;
export const rlab = (w, right = '') => `<div class="rlab"><span>${w}</span>${right ? `<span class="r">${right}</span>` : ''}</div>`;
/** RecordRow. acts: buttons at the right; chev: the row opens something; planned: the dashed tag. */
export const rr = ({ t, s = '', acts = '', chev = false, planned = false, wrap = false, e = '' }) =>
  `<div class="rr${wrap ? ' wrap' : ''}"><div class="t"><b>${t}${planned ? tagP : ''}</b>${s ? `<span>${s}</span>` : ''}</div>${e}${acts ? `<div class="acts">${acts}</div>` : ''}${chev ? ic('chevron-right', 18) : ''}</div>`;
export const rrs = (...r) => `<div>${r.flat().join('')}</div>`;
/** SearchBox. word: what is typed; focus: the keyboard is up. */
export const sbox = (ph, { word = '', focus = false, cls = '' } = {}) =>
  `<div class="sb${focus ? ' focus' : ''} ${cls}">${ic('search', 18)}<span class="w">${word ? `<b>${esc(word)}</b>` : focus ? '' : esc(ph)}${focus ? '<span class="caret"></span>' : ''}</span>${word ? `<span class="x"><i>${ic('x', 12)}</i></span>` : ''}</div>`;
export const kb = () => `<div class="kb"><div>${'<i></i>'.repeat(10)}</div><div>${'<i></i>'.repeat(9)}</div><div><i class="m"></i>${'<i></i>'.repeat(7)}<i class="m"></i></div><div><i class="m"></i><i class="w"></i><i class="m"></i></div></div>`;
export const linkRow = (what, from) => `<div class="linkrow"><span class="u"><span class="slot" title="${esc(from)}">${what}</span></span>${btn('Copy', { icon: 'copy' })}</div>`;
export const radio = (w, on = false) => `<div class="radio${on ? ' on' : ''}"><i></i><span>${w}</span></div>`;

// The one confirm sheet (6 Dec `piece-confirm.html`; admin design audit #8800, top finding 3). Same anatomy, same words order.
export const what = (yes, no = [], who = '') => `<div class="col-g" style="gap:8px"><div class="lab">What happens</div>${yes.map((l) => `<div class="rowf" style="align-items:flex-start;font-size:14px"><span style="color:var(--ok)">${ic('check', 16)}</span><span>${l}</span></div>`).join('')}${no.map((l) => `<div class="rowf" style="align-items:flex-start;font-size:14px;color:var(--ink3)"><span>${ic('x', 16)}</span><span>${l}</span></div>`).join('')}${who ? `<div class="q">→ ${who}</div>` : ''}</div>`;
export const typedBox = (w, typed = false) => `<div class="inp" style="font-size:15px">${typed ? `<b>${w}</b>` : `<span style="color:var(--ink2)">Type <b style="color:var(--ink)">${w}</b> to confirm</span>`}</div>`;
export const reasonRow = (v, need = false) => `<div class="frow" style="padding:0"><div class="l">Reason${need ? ' <span style="color:var(--acc-word);font-size:12px;font-weight:600">Required</span>' : ''}</div><div class="ans">${v} ${ic('chevron-down', 16)}</div></div>`;
export const acts2 = (word, icon, { danger = false, off = false } = {}) => `<div class="eq">${btn('Cancel', { icon: 'x' })}${btn(word, { icon, rank: 'main', cls: `${danger ? 'dngr' : ''} ${off ? 'off' : ''}` })}</div>`;
export const logNote = '<p class="q" style="font-size:12px">Written to the Admin log with your name.</p>';

/** A board page (the 8 Dec board: Proposed · Now · Routes and notes · Owner questions). */
export function boardAdm(b) {
  const headHtml = `<meta name="claude:viewport-fit-sides" content="cover"><title>${b.title} · Admin people search</title>${FONT}<style>${CSS}${ADM_CSS}${b.css || ''}</style>`;
  const body = `<div class="wrap">
<a class="crumb" href="index.html">← Admin · find and help anyone · 11 Dec 2026</a>
<div class="bh"><h1>${b.title}</h1><span class="tag">Board ${b.n} of 4</span><span class="tag draft">Drawing · not yet approved</span></div>
<p style="margin:0;color:var(--b-mute);max-width:70ch">${b.lede}</p>
<div class="r0"><div><b>Exists</b><span>${b.r0.exists}</span></div><div><b>Missing</b><span>${b.r0.missing}</span></div><div><b>Delta</b><span>${b.r0.delta}</span></div></div>
<input class="swi" type="radio" name="v" id="v-p" checked><input class="swi" type="radio" name="v" id="v-n"><input class="swi" type="radio" name="v" id="v-o"><input class="swi" type="radio" name="v" id="v-q">
<div class="sw" role="tablist"><label for="v-p">Proposed</label><label for="v-n">Now</label><label for="v-o">Controls and notes</label><label for="v-q" data-n="${b.fq.length}">Owner questions</label></div>
<div class="view vp">${b.proposed}</div>
<div class="view vn">${b.now}</div>
<div class="view vo"><div class="notes" style="max-width:none">${b.notes}</div></div>
<div class="view vq"><div class="p8-who"><div><b>Function · the owner decides</b>What admin may do to an account, what a person is told, what a search may show. Numbered below, each with what ships today and a recommendation.</div><div><b>Look · the controller decides</b>Colour, type, spacing, which shared piece draws a control, button rank, states. Listed under the questions; no owner answer is needed.</div></div><h3 class="p8-h">Function questions for the owner</h3>${fqs(b.fq)}<h3 class="p8-h">Look choices · the controller decides, no owner answer needed</h3>${looks(b.looks)}</div>
</div>`;
  return { file: b.file, title: b.title, n: b.n, fq: b.fq, lede: b.lede, carries: b.carries || '', full: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">${headHtml}</head><body>${body}</body></html>` };
}
/** A toast is never accent-filled (HOUSE law 3, 10 Dec: one orange thing per screen): the 6 Dec `.toast.note`. */
export const toastN = (word, { undo = false } = {}) => `<div class="toast note">${ic('check', 18)}<span>${word}</span>${undo ? '<span class="btn" style="background:var(--sec);color:var(--ink)">Undo</span>' : ''}</div>`;
export { strip, frame, sk };
