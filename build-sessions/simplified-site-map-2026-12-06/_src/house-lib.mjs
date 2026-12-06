// Copied from build-sessions/house-templates-2026-12-06/_src/lib.mjs (PR #8811) so the boards look like one set.
// Two changes only: the icon folder comes from LUCIDE_ICONS, and fonts are inlined from the repo instead of Google Fonts.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CSS } from './css.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// Lucide icons: `npm pack lucide-static`, unpacked; pass its icons folder in LUCIDE_ICONS.
const ICON_DIR = process.env.LUCIDE_ICONS || path.join(HERE, 'package', 'icons');
const iconCache = new Map();

/** A Lucide icon, inline, stroke 1.75, sized to the text beside it. */
export function ic(name, size = 20) {
  if (!iconCache.has(name)) {
    const raw = fs.readFileSync(path.join(ICON_DIR, `${name}.svg`), 'utf8');
    const inner = raw.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/\s+/g, ' ').trim();
    iconCache.set(name, inner);
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconCache.get(name)}</svg>`;
}

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A value read at runtime. `what` says what it is, `from` names its one reader or catalogue. */
export const slot = (what, from = '', big = false) =>
  `<span class="slot${big ? ' big' : ''}" title="${esc(from)}">${esc(what)}</span>`;
export const peso = (from = 'lib/php.ts', big = false) => slot('₱ amount', from, big);
export const count = (what = 'count', from = '') => slot(what, from);

// ───────── frames ─────────
export const SIZES = {
  p320: { w: 320, h: 660, label: '320' },
  p390: { w: 390, h: 800, label: '390' },
  fold: { w: 720, h: 660, label: 'Foldable open · 720', wide: true },
  t1024: { w: 1024, h: 720, label: '1024', wide: true, zoom: true },
  d1280: { w: 1280, h: 760, label: '1280', wide: true, zoom: true },
};
const FAM = { ev: '', sup: 'sup', adm: 'adm', pub: 'pub', hub: 'hub', hub2: 'hub t2' };

/**
 * One frame. opts: { size:'p390', fam:'ev|sup|adm|pub|hub', dark:boolean, title, note, h }
 * `inner` is the content of .app (use a shell helper).
 */
export function frame(opts, inner) {
  const s = SIZES[opts.size || 'p390'];
  const h = opts.h || s.h;
  const cls = ['app', FAM[opts.fam || 'ev'], opts.dark ? 'dark' : 'light'].filter(Boolean).join(' ');
  const fr = `<div class="fr${s.wide ? ' wide' : ''}" style="--w:${s.w}px;--h:${h}px"><div class="${cls}">${inner}</div></div>`;
  const capw = s.zoom ? Math.round(s.w / 2) : s.w;
  const mode = opts.fam === 'pub' || opts.fam === 'hub' || opts.fam === 'hub2' ? '' : opts.dark ? ' dark' : ' light';
  const cap = `<figcaption class="cap" style="--capw:${capw}px"><b>${esc(opts.title || '')}</b><i>${s.label}${mode}</i>${opts.note ? `<br>${opts.note}` : ''}</figcaption>`;
  return `<figure class="fig">${s.zoom ? `<div class="fz">${fr}</div>` : fr}${cap}</figure>`;
}
export const strip = (...frames) => `<div class="strip">${frames.flat().join('')}</div>`;
export const section = (title, desc, body) => `<section class="sec"><h2>${title}</h2>${desc ? `<p>${desc}</p>` : ''}${body}</section>`;

// ───────── shells (the five page templates) ─────────
const NAV = {
  ev: [['calendar-check', 'Today'], ['users', 'Guests'], ['store', 'Suppliers'], ['panels-top-left', 'Hub'], ['images', 'Memories']],
  sup: [['calendar-check', 'Today'], ['users', 'Clients'], ['layout-list', 'Service cards'], ['store', 'Shop'], ['images', 'Portfolio']],
  adm: [['inbox', 'Work'], ['banknote', 'Money'], ['users', 'People'], ['layout-grid', 'Catalogue'], ['chart-line', 'Insights']],
};
const CTX = { ev: 'Carmina &amp; Paolo', sup: 'Lira Catering', adm: 'Admin' };

export function rail(fam, on) {
  const items = NAV[fam].map(([i, l]) => `<div class="ri${l === on ? ' on' : ''}">${ic(i)}<span>${l}</span></div>`).join('');
  const extra = fam === 'adm' ? `<div class="ri${on === 'Setup' ? ' on' : ''}">${ic('settings')}<span>Setup</span></div>` : '';
  return `<aside class="rail"><div class="wm">SETNAYAN</div><div class="ri" style="font-weight:700;color:var(--ink)">${ic(fam === 'adm' ? 'shield' : fam === 'sup' ? 'store' : 'calendar-heart')}<span>${CTX[fam]}</span><span class="sp"></span>${ic('chevrons-up-down', 16)}</div>${items}${extra}<div class="sp"></div><div class="who"><span class="av">${fam === 'adm' ? 'IC' : fam === 'sup' ? 'LR' : 'CP'}</span><span>Profile &amp; Settings</span></div></aside>`;
}
export function botnav(fam, on) {
  return `<nav class="botnav">${NAV[fam].map(([i, l]) => `<div class="c${l === on ? ' on' : ''}">${ic(i)}<span>${l === 'Service cards' ? 'Cards' : l}</span></div>`).join('')}</nav>`;
}
export function topbar(fam, { back = false } = {}) {
  return `<div class="topbar">${back ? `<span class="ib">${ic('chevron-left')}</span>` : ''}<div class="ctx"><span>${CTX[fam]}</span>${ic('chevron-down', 16)}</div><span class="sp"></span><span class="ib">${ic('bell')}</span><span class="av">${fam === 'adm' ? 'IC' : fam === 'sup' ? 'LR' : 'CP'}</span></div>`;
}

/**
 * The signed-in shell (T-Host · T-Supplier · T-Admin): rail ≥1024 · top bar · masthead (top block, carries the dark glow)
 * · pinned row · panes (list | detail from 600) · thumb row / CTA · bottom nav below 1024.
 * o: { fam, on, title, sub, actions, pin, list, detail, thumb, cta, overlay, toast, back, oneCol, noNav, body }
 */
export function shell(o) {
  const fam = o.fam || 'ev';
  const band = `<div class="band">${topbar(fam, { back: o.back })}<div class="mast"><h1>${o.title}</h1>${o.actions ? `<div class="rowf">${o.actions}</div>` : ''}${o.sub ? `<div class="sub">${o.sub}</div>` : ''}</div></div>`;
  const panes = o.body
    ? o.body
    : `<div class="panes${o.oneCol ? ' one-col' : ''}"><section class="pane list">${o.list || ''}</section>${o.detail ? `<section class="pane detail">${o.detail}</section>` : ''}</div>`;
  return `${rail(fam, o.on)}<div class="col">${band}<div class="main">${o.pin ? `<div class="pin">${o.pin}</div>` : ''}${panes}</div>${o.thumb ? `<div class="thumb">${o.thumb}</div>` : ''}${o.cta ? `<div class="cta-bar">${o.cta}</div>` : ''}${o.noNav ? '' : botnav(fam, o.on)}${o.toast || ''}</div>${o.overlay || ''}`;
}

// ───────── shared pieces as functions ─────────
/** ActionButton. rank: 'main' | 'neutral' | 'line' | 'link'. One main per scope (K1). */
export const btn = (word, { icon, rank = 'neutral', cls = '', after } = {}) =>
  `<span class="btn ${rank === 'neutral' ? '' : rank === 'main' ? 'pri' : rank} ${cls}">${icon ? ic(icon, 18) : ''}<span>${word}</span>${after ? ic(after, 18) : ''}</span>`;
export const ib = (icon, cls = '') => `<span class="ib ${cls}">${ic(icon)}</span>`;
export const sel = (word) => `<span class="sel">${word}${ic('chevron-down', 16)}</span>`;
export const st = (word, tone = 'q') => `<span class="st ${tone}">${word}</span>`;
export const row = ({ t, s, e, eb, on, eg, lead, chev = false }) =>
  `<div class="row${on ? ' on' : ''}${eg ? ' eg' : ''}">${lead || ''}<div class="t"><b>${t}</b>${s ? `<span>${s}</span>` : ''}</div>${e || eb ? `<div class="e">${eb ? `<b>${eb}</b>` : ''}${e || ''}</div>` : ''}${chev ? ic('chevron-right', 18) : ''}</div>`;
export const rows = (...r) => `<div class="card rows">${r.flat().join('')}</div>`;
export const sk = (w, h = 12, extra = '') => `<span class="sk" style="width:${typeof w === 'number' ? w + 'px' : w};height:${h}px;${extra}"></span>`;
/** A Ghost row: the row's frame is real, the unknown words are grey blocks. */
export const skRow = (a = 150, b = 96, e = 56) =>
  `<div class="row"><div class="t" style="display:flex;flex-direction:column;gap:8px">${sk(a, 13)}${sk(b, 10)}</div>${e ? sk(e, 13) : ''}</div>`;

/** Sheet on the one backdrop. footer = the sheet's own ONE main button. */
export function sheet({ title, body, footer, auto = false, close = true, place = '' }) {
  return `<div class="ov ${place}"><div class="bd"></div><div class="sheet${auto ? ' auto' : ''}"><div class="grab"></div><div class="sh-h"><h2>${title}</h2>${close ? ib('x') : ''}</div><div class="sh-b">${body}</div>${footer ? `<div class="sh-f">${footer}</div>` : ''}</div></div>`;
}
export function rise({ title, body, footer, action = '', back = false }) {
  return `<div class="rise"><div class="rb">${back ? ib('chevron-left') : ib('x')}<h2>${title}</h2>${action}</div><div class="main" style="padding:0 16px;gap:12px">${body}</div>${footer ? `<div class="cta-bar">${footer}</div>` : ''}</div>`;
}
export const toast = (word, { undo = false, bad = false, retry = false, icon } = {}) =>
  `<div class="toast${bad ? ' bad' : ''}">${ic(icon || (bad ? 'triangle-alert' : 'check'), 18)}<span>${word}</span>${undo ? '<span class="btn">Undo</span>' : ''}${retry ? '<span class="btn">Try again</span>' : ''}</div>`;

/** EmptyState: states the fact, one accent action. */
export const empty = ({ fact, line, action, icon = 'plus' }) =>
  `<div class="empty"><h3>${fact}</h3>${line ? `<p class="q">${line}</p>` : ''}${action ? btn(action, { icon, rank: 'main' }) : ''}</div>`;
/** ErrorState, three beats: what broke → what survived → what to do. */
export const errorState = ({ broke, kept, action = 'Try again' }) =>
  `<div class="err"><div class="b3"><div>${ic('circle-alert', 18).replace('<svg', '<svg class="x"')}<span><b>${broke}</b></span></div><div>${ic('check', 18).replace('<svg', '<svg class="k"')}<span>${kept}</span></div></div>${btn(action, { icon: 'rotate-cw', rank: 'main' })}</div>`;
/** ReadFailed: a value that could not be read. Never 0, never "Free", never empty. */
export const readFailed = (word = "Couldn't read") => `<span class="rf">${ic('circle-alert', 14)}${word}</span>`;

// ───────── page chrome ─────────
// Fonts are INLINED from the repo's own files (apps/web/app/_fonts), so a board makes no outside request.
const FONT_DIR = process.env.SN_FONTS || path.join(HERE, '..', '..', '..', 'apps', 'web', 'app', '_fonts');
const face = (family, file, weight) =>
  `@font-face{font-family:"${family}";font-style:normal;font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(FONT_DIR, file)).toString('base64')}) format("woff2")}`;
export const fontCss = ({ hub = false } = {}) =>
  face('Hanken Grotesk', 'hanken-grotesk/hanken-grotesk-400.woff2', '400 800') +
  face('Space Mono', 'space-mono/space-mono-400.woff2', '400') +
  (hub ? face('Cormorant Garamond', 'cormorant-garamond/cormorant-garamond-600.woff2', '500 600') : '');
const FONT = '';

/**
 * A board page. b: { file, title, kind, lede, r0:{exists,missing,delta}, proposed, now, notes }
 * Returns { full, bare } — `full` is the corpus file, `bare` is the body for an Artifact page.
 */
export function board(b) {
  const head = `<meta name="claude:viewport-fit-sides" content="cover"><title>${b.tabTitle || b.title}</title>${FONT}<style>${CSS}${b.css || ''}</style>`;
  const body = `<div class="wrap">
<a class="crumb" href="index.html">← House templates · 6 Dec 2026</a>
<div class="bh"><h1>${b.title}</h1><span class="tag">${b.kind}</span><span class="tag draft">Drawing · not yet approved</span></div>
<p style="margin:0;color:var(--b-mute);max-width:70ch">${b.lede}</p>
<div class="r0"><div><b>Exists</b><span>${b.r0.exists}</span></div><div><b>Missing</b><span>${b.r0.missing}</span></div><div><b>Delta</b><span>${b.r0.delta}</span></div></div>
<input class="swi" type="radio" name="v" id="v-p" checked><input class="swi" type="radio" name="v" id="v-n"><input class="swi" type="radio" name="v" id="v-o">
<div class="sw" role="tablist"><label for="v-p">Proposed</label><label for="v-n">Now</label><label for="v-o">Notes</label></div>
<div class="view vp">${b.proposed}</div>
<div class="view vn">${b.now}</div>
<div class="view vo"><div class="notes">${b.notes}</div></div>
</div>`;
  return { file: b.file, full: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">${head}</head><body>${body}</body></html>`, bare: `${head}${body}` };
}
export { CSS, FONT };

/** Light + dark of the same four states at 390: the row every board opens with. */
export function statesRows(fam, states, { size = 'p390', darkToo = true, note = {} } = {}) {
  const names = [['full', 'Full'], ['empty', 'Empty'], ['failed', 'Failed read'], ['loading', 'Loading']];
  const mk = (dark) => strip(names.filter(([k]) => states[k]).map(([k, label]) => frame({ size, fam, dark, title: label, note: dark ? '' : note[k] || '' }, states[k])));
  return mk(false) + (darkToo ? mk(true) : '');
}
/** The K5 row: the Full state at 320 · foldable open · 1024 · 1280, light then dark. */
export function sizesRows(fam, inner, { darkToo = true, notes = {}, sizes = ['p320', 'fold', 't1024', 'd1280'] } = {}) {
  const mk = (dark) => strip(sizes.map((s) => frame({ size: s, fam, dark, title: 'Full', note: dark ? '' : notes[s] || '' }, typeof inner === 'function' ? inner(s) : inner)));
  return mk(false) + (darkToo ? mk(true) : '');
}

/**
 * T-Public: the website shell (HOUSE Part H). Light only today.
 * o: { body, sticky } — body is the page's blocks (hero, shelves, plan rows, close, footer).
 */
export function pubShell(o) {
  return `<div class="col"><div class="pbar"><span class="ib menu-b">${ic('menu')}</span><span class="wm">SETNAYAN</span><span class="lk"><span>Explore</span><span>Suppliers</span><span>For suppliers</span><span>Prices</span></span><span class="sp"></span><span class="signin">Sign in</span></div><div class="pscroll">${o.body}</div>${o.sticky ? `<div class="psticky">${o.sticky}</div>` : ''}${o.toast || ''}</div>${o.overlay || ''}`;
}
export const pubHero = ({ kick = '', h1, sub = '', photo = 'photo', short = false }) =>
  `<div class="hero${short ? ' short' : ''}"><span class="pl">${photo}</span>${kick ? `<div class="kick">${kick}</div>` : ''}<h1>${h1}</h1>${sub ? `<p>${sub}</p>` : ''}</div>`;
export const pubFoot = () => `<div class="pfoot"><span>About</span><span>Help</span><span>Articles</span><span>Terms</span><span>Privacy</span><span>Prices in Philippine peso</span></div>`;

/**
 * T-Guest: the Event Hub shell. The theme is the couple's (data). No account button, no app glow.
 * o: { on:'Home|Memories|Camera|Me', cover:boolean, title, body, cta, overlay, toast, back }
 */
export function hubShell(o) {
  const tabs = [['house', 'Home'], ['images', 'Memories'], ['camera', 'Camera'], ['user', 'Me']];
  const head = o.cover
    ? `<div class="hcover"><div class="ov1">Together with their families</div><div class="mono">A&amp;M</div><h1>Ana and Miguel</h1><div class="dt">March 13, 2027</div></div>`
    : `<div class="hhead">${ib('chevron-left')}<h1>${o.title}</h1>${o.action || ''}</div>`;
  return `<div class="col">${head}<div class="hbody">${o.body}</div>${o.cta ? `<div class="cta-bar">${o.cta}</div>` : ''}${o.noNav ? '' : `<nav class="hnav">${tabs.map(([i, l]) => `<div class="c${l === (o.on || 'Home') ? ' on' : ''}">${ic(i)}<span>${l}</span></div>`).join('')}</nav>`}${o.toast || ''}</div>${o.overlay || ''}`;
}
