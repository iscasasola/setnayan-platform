// Draws claim_stub_tickets_2026-12-08_fable.html — one self-contained, script-free page.
//   node _src/gen.mjs <path to node_modules/lucide-react> [out.html]
// The icons are the real Lucide shapes (the app's one icon set); the shop logos are SAMPLE marks drawn here.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const lucide = process.argv[2];
const out = process.argv[3] ?? join(here, '..', 'claim_stub_tickets_2026-12-08_fable.html');
if (!lucide) throw new Error('usage: node gen.mjs <node_modules/lucide-react> [out.html]');

// ── icons ───────────────────────────────────────────────────────────────────
const iconCache = new Map();
function ic(name, cls = '') {
  if (!iconCache.has(name)) {
    const src = readFileSync(join(lucide, 'dist/esm/icons', `${name}.mjs`), 'utf8');
    const m = src.match(/const __iconNode = (\[[\s\S]*?\]);\n/);
    const nodes = Function(`return ${m[1]}`)();
    iconCache.set(
      name,
      nodes
        .map(([tag, a]) => `<${tag} ${Object.entries(a).filter(([k]) => k !== 'key').map(([k, v]) => `${k}="${v}"`).join(' ')}/>`)
        .join(''),
    );
  }
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${iconCache.get(name)}</svg>`;
}

// ── sample shop logos (a real one is the shop's own picture, `vendor_profiles.logo_url`) ──────────────────────
const serif = `font-family="Georgia,serif"`;
const sans = `font-family="Helvetica,Arial,sans-serif" font-weight="700"`;
const LOGOS = {
  lumina: `<rect width="40" height="40" fill="#14213D"/><circle cx="20" cy="20" r="9" fill="none" stroke="#fff" stroke-width="2"/><path d="M20 13l1.6 5.4L27 20l-5.4 1.6L20 27l-1.6-5.4L13 20l5.4-1.6z" fill="#FCA311"/>`,
  pabaon: `<rect width="40" height="40" fill="#2F6B4F"/><text x="20" y="27" text-anchor="middle" font-size="21" fill="#fff" ${serif} font-style="italic">P</text><path d="M27 10c3 1 4 4 3 7-3-1-4-4-3-7z" fill="#B7E4C7"/>`,
  dough: `<rect width="40" height="40" fill="#F7C6D0"/><circle cx="20" cy="20" r="8.5" fill="none" stroke="#7A3B2E" stroke-width="7"/><path d="M14 15l2 1M24 13l1 2M27 22l-2 1M17 27l1-2" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`,
  print: `<rect width="40" height="40" fill="#FFD23F"/><text x="20" y="26" text-anchor="middle" font-size="16" fill="#1A1816" ${sans}>PH</text>`,
  ikot: `<rect width="40" height="40" fill="#1A1816"/><path d="M11 20a9 9 0 1 1 3 6.7" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M10 27l4.4-.6-.6-4.4" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="20" cy="20" r="2.6" fill="#E63946"/>`,
  sorbetes: `<rect width="40" height="40" fill="#E63946"/><path d="M14 19l6 14 6-14z" fill="#FFE8A3"/><circle cx="20" cy="15" r="7" fill="#fff"/>`,
  kraft: `<rect width="40" height="40" fill="#C9A27A"/><text x="20" y="26" text-anchor="middle" font-size="15" fill="#3B2A1A" ${serif}>K&amp;C</text>`,
  hapag: `<rect width="40" height="40" fill="#5B6B3A"/><text x="20" y="27" text-anchor="middle" font-size="20" fill="#F4F1DE" ${serif}>H</text><path d="M9 31h22" stroke="#F4F1DE" stroke-width="1.4"/>`,
};
const SHOP_COLOUR = { lumina: '#14213D', print: '#FFD23F' };
/** The round logo slot. No logo (or a logo that will not load) draws the service's own icon in the same slot. */
function lg(s, cls = '') {
  return s.lg
    ? `<span class="lg ${cls}"><svg viewBox="0 0 40 40" role="img" aria-label="${s.shop} logo">${LOGOS[s.lg]}</svg></span>`
    : `<span class="lg none ${cls}">${ic(s.ic)}</span>`;
}

// ── the stubs ───────────────────────────────────────────────────────────────
const S = {
  ready: { svc: 'Photo prints', shop: 'Print Hause', lg: 'print', ic: 'printer', kind: 'ordered', badge: 'Ready', tone: 'ready', num: '#0043', line: 'Ready — claim it now', torn: true },
  soon: { svc: 'Photo booth', shop: 'Lumina Studio', lg: 'lumina', ic: 'aperture', kind: 'pass', badge: 'Ends soon', tone: 'soon', num: '#0044', line: 'Ends in 12 min', count: 2 },
  todo: { svc: 'Souvenir / Giveaways', shop: 'Pabaon PH', lg: 'pabaon', ic: 'gift', kind: 'once', badge: 'To claim', tone: 'todo', line: 'Show your QR at the booth.' },
  making: { svc: 'Caricature', shop: 'Guhit Studio', lg: null, ic: 'brush', kind: 'ordered', badge: 'Being made', tone: 'open', num: '#0042', line: 'Being prepared', torn: true },
  counted: { svc: 'Donut wall', shop: 'Dough Day', lg: 'dough', ic: 'donut', kind: 'pass', badge: 'Unlimited', tone: 'live', num: '#0131', line: 'Claimed 3 times · last 8:12 pm', count: 3 },
  unl: { svc: 'Coffee cart', shop: 'Kape Kariton', lg: null, ic: 'coffee', kind: 'pass', badge: 'Unlimited', tone: 'todo', line: 'Claim as often as you like.' },
  later: { svc: '360 video booth', shop: 'Ikot 360', lg: 'ikot', ic: 'rotate-3d', kind: 'pass', badge: 'Later', tone: 'open', line: 'Open 9:00 pm to 11:00 pm' },
  open: { svc: 'Ice cream cart', shop: 'Sorbetes ni Mang Ben', lg: 'sorbetes', ic: 'ice-cream-cone', kind: 'pass', badge: 'Open', tone: 'live', line: 'Open until 9:00 pm' },
  claimed: { svc: 'Welcome kit', shop: 'Kraft & Co.', lg: 'kraft', ic: 'package', kind: 'once', badge: 'Claimed', tone: 'done', num: '#0089', line: 'Claimed 6:05 pm', torn: true },
  received: { svc: 'Photo strip', shop: 'Lumina Studio', lg: 'lumina', ic: 'printer', kind: 'ordered', badge: 'Received', tone: 'done', num: '#0041', line: 'Received 8:20 pm', torn: true },
  closed: { svc: 'Grazing table', shop: 'Hapag Co.', lg: 'hapag', ic: 'utensils', kind: 'pass', badge: 'Closed', tone: 'done', num: '#0040', line: 'Closed · ended 8:00 pm', count: 1 },
};
const LIVE8 = [S.ready, S.soon, S.todo, S.making, S.counted, S.unl, S.later, S.open];
const USED3 = [S.claimed, S.received, S.closed];
const ALL11 = [...LIVE8, ...USED3];
const FIVE = [S.ready, S.todo, S.counted, S.open, S.claimed];
const esc = (t) => String(t).replace(/&/g, '&amp;');

const badge = (s) => `<span class="badge"><i class="dot"></i>${s.badge}</span>`;
function endOf(s) {
  if (s.kind === 'pass' && s.count) return `${badge(s)}<span class="passrow"><span class="num">${s.num}</span><span class="stamp">×${s.count}</span></span>`;
  return `${badge(s)}${s.num ? `<span class="num">${s.num}</span>` : ''}`;
}
/** One stub as a slim ticket. */
function tk(s, cls = '') {
  return `<li class="tk t-${s.tone}${s.torn ? ' is-torn' : ''}${s.kind === 'pass' ? ' is-pass' : ''} ${cls}">
  <div class="tk-body">${lg(s)}<span class="tk-txt"><b>${esc(s.svc)}</b><i>${esc(s.shop)}</i><em>${s.line}</em></span></div>
  <div class="tk-end">${endOf(s)}</div></li>`;
}
/** One stub opened: the tall ticket. */
function bt(s, { ev = true, bar = false, times = '', cls = '' } = {}) {
  return `<div class="bt t-${s.tone}${s.torn ? ' is-torn' : ''}${s.kind === 'pass' ? ' is-pass' : ''} ${cls}">
  <div class="bt-body">${bar && SHOP_COLOUR[s.lg] ? `<span class="shopbar" style="background:${SHOP_COLOUR[s.lg]}"></span>` : ''}
    ${ev ? '<span class="ev">Ana &amp; Miguel · Today</span>' : ''}${lg(s)}<span class="shop">${esc(s.shop)}</span><span class="svc">${esc(s.svc)}</span><span class="line">${s.line}</span>${times ? `<span class="times">${times}</span>` : ''}
  </div>
  <div class="bt-stub"><span class="no"><small>${s.num ? 'No.' : 'Your number'}</small>${s.num ? `<span class="num">${s.num}</span>` : '<span class="num wait">Given at the booth</span>'}</span>${s.kind === 'pass' && s.count ? `<span class="passrow">${badge(s)}<span class="stamp">×${s.count}</span></span>` : badge(s)}</div></div>`;
}
const heading = (n) => `<h2 class="hd"><span>Your stubs</span><span>${n}</span></h2>`;
function pile(list, open = false) {
  return `<details class="pile"${open ? ' open' : ''}><summary><span class="lgs">${list.map((s) => lg(s)).join('')}</span><span><b>${list.length} used</b></span>${ic('chevron-down')}</summary><ul class="stubs">${list.map((s) => tk(s)).join('')}</ul></details>`;
}
function book(live, used, { openPile = false } = {}) {
  return `${heading(live.length + used.length)}<ul class="stubs">${live.map((s) => tk(s)).join('')}</ul>${used.length ? pile(used, openPile) : ''}`;
}

// ── hub chrome ──────────────────────────────────────────────────────────────
const hubEv = `<p class="hub-ev">Ana &amp; Miguel · Today</p>`;
const now = `<div class="now"><small>Now</small><b>First dance</b><span>The garden · 8:00 pm</span></div>`;
const nav = (on) =>
  `<div class="nav">${[['Live', 'activity'], ['Details', 'info'], ['Camera', 'camera'], ['Memories', 'images'], ['Me', 'user']]
    .map(([l, i]) => `<span class="${l === on ? 'on' : ''}">${ic(i)}${l}</span>`)
    .join('')}</div>`;
const SIZES = [[375, ''], [375, 'dk'], [320, ''], [320, 'dk']];
const label = (w, th) => `${w} · ${th ? 'dark' : 'light'}`;
function ph(w, th, inner, { navOn = null, cap = '', style = '' } = {}) {
  return `<figure class="fr"><div class="ph w${w} ${th}"${style ? ` style="${style}"` : ''}><div class="hub">${inner}</div>${navOn ? nav(navOn) : ''}</div><figcaption><b>${label(w, th)}</b>${cap ? ` · ${cap}` : ''}</figcaption></figure>`;
}
const four = (fn, o = {}) => SIZES.map(([w, th]) => ph(w, th, fn(w, th), o)).join('');
const two = (fn, o = {}) => SIZES.slice(0, 2).map(([w, th]) => ph(w, th, fn(w, th), o)).join('');

// ── the stub strip on the guest's ticket ────────────────────────────────────
function tabs(list, max = 5) {
  const shown = list.slice(0, max);
  const cls = (s) => (s.tone === 'ready' ? 'rdy' : s.tone === 'done' ? 'used' : '');
  return `<span class="tabs">${shown.map((s) => lg(s, cls(s))).join('')}${list.length > max ? `<span class="more">+${list.length - max}</span>` : ''}</span>`;
}
function strip(list, { alone = false, max = 5 } = {}) {
  const ready = list.filter((s) => s.tone === 'ready').length;
  const used = list.filter((s) => s.tone === 'done').length;
  const left = list.length - used;
  const sub = ready ? `<span class="rdy">${ready} ready now</span>` : left ? `<span>${left} to use</span>` : `<span>All used</span>`;
  return `<a class="vt-strip${alone ? ' alone' : ''}" href="#"><span class="say"><b>${list.length} stubs</b>${sub}</span>${tabs(list, max)}${ic('chevron-down')}</a>`;
}
function liveTicket(list, w) {
  return `<div class="vt"><div class="vt-body"><div class="who"><b>Ana Reyes</b><span>Table 7 · 1 + 1</span></div><span class="btn">${ic('maximize-2')}Show my QR</span></div>${strip(list, { max: w === 320 ? 4 : 5 })}</div>`;
}
function qr() {
  const n = 25;
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const finder = (x, y) => [[0, 0], [n - 7, 0], [0, n - 7]].some(([fx, fy]) => x >= fx && x < fx + 7 && y >= fy && y < fy + 7);
  let r = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!finder(x, y) && rnd() > 0.52) r += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
  for (const [fx, fy] of [[0, 0], [n - 7, 0], [0, n - 7]])
    r += `<path d="M${fx} ${fy}h7v7h-7zM${fx + 1} ${fy + 1}v5h5v-5z" fill-rule="evenodd"/><rect x="${fx + 2}" y="${fy + 2}" width="3" height="3"/>`;
  return `<svg class="qr" viewBox="0 0 ${n} ${n}" fill="#1A1816" shape-rendering="crispEdges" role="img" aria-label="Sample QR">${r}</svg>`;
}
const QR = qr();
function meTicket(list, w) {
  return `<div class="pic"><small>Ana &amp; Miguel</small><span class="names">Digital ticket</span>${QR}<span class="g">Ana Reyes</span><small>Show this at the door</small></div>${strip(list, { alone: true, max: w === 320 ? 4 : 5 })}
  <div class="keep"><span class="btn">${ic('download')}Save my ticket</span><span class="btn neutral">Add to Apple Wallet</span></div>
  <p class="seatline"><b>Table 7</b> · 1 + 1</p>`;
}

// ── Now (PR #8874), for the comparison ──────────────────────────────────────
function nowList(list) {
  return `${heading(list.length)}<ul class="nowlist">${list
    .map((s) => `<li class="t-${s.tone}">${ic(s.ic)}<span class="tk-txt"><b>${esc(s.svc)}</b><i>${esc(s.shop)}</i><em>${s.line}</em></span><span class="end">${badge(s)}${s.num ? `<span class="num">${s.num}</span>` : ''}</span></li>`)
    .join('')}</ul>`;
}

// ── players ─────────────────────────────────────────────────────────────────
let uid = 0;
function play(w, th, steps, inner, { rm = false, cap = '' } = {}) {
  const g = `p${++uid}`;
  return `<figure class="fr"><div class="play${rm ? ' rm' : ''}">${steps.map((_, i) => `<input class="st s${i}" type="radio" name="${g}" id="${g}-${i}"${i === 0 ? ' checked' : ''}>`).join('')}
  <div class="ph w${w} ${th}"><div class="hub" style="padding-top:24px">${inner}</div></div>
  <div class="ctl">${steps.map((t, i) => `<label for="${g}-${i}">${i + 1} · ${t}</label>`).join('')}</div></div>
  <figcaption><b>${label(w, th)}</b>${rm ? ' · reduced motion' : ''}${cap ? ` · ${cap}` : ''}</figcaption></figure>`;
}
const on = (states, html, tag = 'span', cls = '') => `<${tag} class="${cls} ${states.map((n) => `on-${n}`).join(' ')}">${html}</${tag}>`;
const bdg = (states, text, tone) => `<span class="badge ${states.map((n) => `on-${n}`).join(' ')}" style="color:var(--${tone})"><i class="dot"${tone === 'ink' ? ' style="background:none;box-shadow:inset 0 0 0 2px currentColor"' : ''}></i>${text}</span>`;
function playOnce() {
  const s = S.todo;
  return `${heading(1)}<ul class="stubs"><li class="tk p-tear p-once">
  <div class="tk-body">${lg(s)}<span class="tk-txt"><b>${esc(s.svc)}</b><i>${s.shop}</i><em>${on([0], 'Show your QR at the booth.')}${on([1], 'Claimed 8:14 pm')}</em></span></div>
  <div class="tk-end">${bdg([0], 'To claim', 'ink')}${bdg([1], 'Claimed', 'ink2')}${on([1], '#0090', 'span', 'num')}</div></li></ul>`;
}
function playOrdered() {
  const s = S.ready;
  return `${heading(1)}<ul class="stubs"><li class="tk p-tear p-ord">
  <div class="tk-body">${lg(s)}<span class="tk-txt"><b>${s.svc}</b><i>${s.shop}</i><em>${on([0], 'Show your QR at the booth.')}${on([1], 'Being prepared')}${on([2], 'Ready — claim it now')}${on([3], 'Received 8:20 pm')}</em></span></div>
  <div class="tk-end">${bdg([0], 'To claim', 'ink')}${bdg([1], 'Being made', 'ink2')}${bdg([2], 'Ready', 'gold')}${bdg([3], 'Received', 'ink2')}${on([1], '#0043', 'span', 'num')}${on([2, 3], '#0043', 'span', 'num')}</div></li></ul>`;
}
function playPass() {
  const s = S.counted;
  const nums = ['', '#0131', '#0140', '#0152'];
  const lines = ['Claim as often as you like.', 'Claimed once · 7:40 pm', 'Claimed 2 times · last 8:02 pm', 'Claimed 3 times · last 8:12 pm'];
  return `${heading(1)}<ul class="stubs"><li class="tk is-pass p-pass">
  <div class="tk-body">${lg(s)}<span class="tk-txt"><b>${s.svc}</b><i>${s.shop}</i><em>${lines.map((l, i) => on([i], l)).join('')}</em></span></div>
  <div class="tk-end">${bdg([0], 'Unlimited', 'ink')}${bdg([1, 2, 3], 'Unlimited', 'ok')}<span class="passrow">${[1, 2, 3].map((i) => on([i], nums[i], 'span', 'num')).join('')}${[1, 2, 3].map((i) => on([i], `×${i}`, 'span', 'stamp')).join('')}</span></div></li></ul>`;
}
function playBig() {
  const s = S.todo;
  return `<div class="bt p-tear p-once" style="margin-top:8px"><div class="bt-body"><span class="ev">Ana &amp; Miguel · Today</span>${lg(s)}<span class="shop">${s.shop}</span><span class="svc">${esc(s.svc)}</span><span class="line">${on([0], 'Show your QR at the booth.')}${on([1], 'Claimed 8:14 pm')}</span>${on([1], 'Claimed', 'span', 'mark')}</div>
  <div class="bt-stub"><span class="no"><small>${on([0], 'Your number')}${on([1], 'No.')}</small>${on([0], 'Given at the booth', 'span', 'num wait')}${on([1], '#0090', 'span', 'num')}</span>${bdg([0], 'To claim', 'ink')}${bdg([1], 'Claimed', 'ink2')}</div></div>`;
}

// ── boards ──────────────────────────────────────────────────────────────────
const STATES = [
  ['To claim · claim once', S.todo],
  ['Claimed · the shared number', S.claimed],
  ['Ordered · being made', S.making],
  ['Ready · lifted to the top', S.ready],
  ['Received', S.received],
  ['Unlimited · not used yet', S.unl],
  ['Unlimited · counted', S.counted],
  ['Timed · later', S.later],
  ['Timed · open', S.open],
  ['Timed · ends soon', S.soon],
  ['Timed · closed', S.closed],
];
const cap = (t) => `<p class="cap" style="margin:14px 0 4px;font-family:ui-monospace,Menlo,monospace;font-size:11px">${t}</p>`;
function statesFrame() {
  return (
    `<div style="padding-top:16px">` +
    STATES.map(([t, s]) => `${cap(t)}<ul class="stubs">${tk(s)}</ul>`).join('') +
    `${cap('No logo on file · the service’s own icon')}<ul class="stubs">${tk(S.unl)}</ul>` +
    `${cap('A read that failed · never an empty list')}<ul class="stubs"><li class="tk ghost"><div class="tk-body"><p>Couldn’t read your stubs. Your QR still works at every booth.</p><span class="btn neutral fit">${ic('rotate-ccw')}Try again</span></div></li></ul>` +
    `${cap('Loading · only the unknown is grey (Ghost)')}<ul class="stubs"><li class="tk"><div class="tk-body"><span class="lg sk"></span><span class="tk-txt" style="gap:6px;padding-top:2px"><span class="sk" style="width:120px;height:14px"></span><span class="sk" style="width:84px;height:10px"></span><span class="sk" style="width:140px;height:10px"></span></span></div><div class="tk-end"><span class="sk" style="width:56px;height:12px"></span></div></li></ul>` +
    `</div>`
  );
}
function cell(s) {
  return `<div class="cell t-${s.tone}${s.tone === 'done' ? ' gone' : ''}"><span class="top">${lg(s)}${badge(s)}</span><b>${esc(s.svc)}</b><span class="bot"><em>${s.line.replace('Claimed 3 times · last', '×3 · last').replace('Show your QR at the booth.', 'Show your QR').replace('Claim as often as you like.', 'As often as you like').replace('Open 9:00 pm to 11:00 pm', '9:00 to 11:00 pm')}</em>${s.num ? `<span class="num">${s.num}</span>` : ''}</span></div>`;
}
function wk(s, open = false) {
  if (open) return `<div class="wk open t-${s.tone}">${bt({ ...s, torn: false }, { ev: false })}</div>`;
  return `<div class="wk t-${s.tone}">${lg(s)}<b>${esc(s.svc)}</b>${badge(s)}${s.num ? `<span class="num">${s.num}</span>` : ''}</div>`;
}
const deckIx = (list, cur) => `<p class="deckix">${list.map((s, i) => lg(s, i === cur ? 'cur' : '')).join('')}<span style="margin-left:6px">${cur + 1} of ${list.length}</span></p>`;

const css = readFileSync(join(here, 'app.css'), 'utf8');
const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Claim stubs as tickets · drawing, 8 Dec 2026</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500&family=Hanken+Grotesk:wght@400;600;700;800&display=swap" rel="stylesheet">
<style>${css}</style></head><body><div class="doc">

<span class="tag">Drawing · waiting for the owner’s OK · no app code</span>
<h1>Claim stubs that look like tickets, and tear when used</h1>
<p class="lede">Each booked service with its scanner on gives the guest one stub. Today that stub is a line of text (PR #8874). Here it becomes a ticket with the supplier’s logo, a tear line and the guest’s number. One scan tears it. Sample shops and sample logos throughout. No script: the buttons under a phone are radio buttons.</p>
<nav class="toc"><a href="#now">Now beside proposed</a><a href="#a">A · The stub</a><a href="#b">B · Every state</a><a href="#c">C · The tear</a><a href="#d">D · Many stubs</a><a href="#e">E · The guest’s ticket</a><a href="#f">F · A stub, opened</a><a href="#q">Questions for the owner</a></nav>

<section class="board" id="now"><h2><small>0</small>Now beside proposed</h2>
<p class="say">Same stubs, same words, same order. Only the shape changes. The guest Event Hub keeps its own look, so dark has no glow here (the house rule for the Hub).</p>
<div class="row">
${ph(375, '', hubEv + now + nowList(FIVE), { cap: '<b>Now</b> · the text list of PR #8874' })}
${ph(375, '', hubEv + now + book(FIVE, []), { cap: '<b>Proposed</b> · the same five, as tickets' })}
${ph(375, 'dk', hubEv + now + book(FIVE, []), { cap: '<b>Proposed</b>' })}
<div class="note"><h3>What it removes</h3><ul><li>The plain text row. Its words, status and number all stay, on the ticket.</li><li>The service icon, when the shop has a logo. The icon stays as the stand-in for a shop with no logo.</li><li>Nothing else. No page, tab or button goes away.</li></ul>
<h3 style="margin-top:16px">What exists · what is missing · the change</h3><ul>
<li><b>Exists:</b> <code>ClaimStubList</code>, <code>claimStubView</code>, <code>readGuestClaimStubs</code> (PR #8874); the ticket picture <code>GuestTicket</code> on Me; the ticket strip on Live; <code>vendor_profiles.logo_url</code>.</li>
<li><b>Missing:</b> the logo on the stub’s read; a ticket shape; any motion when a booth scans; a way for the open page to hear of a scan.</li>
<li><b>Change:</b> restyle the same list rows as tickets, add the logo to the same one read, add the tear, add a stub strip to the two tickets.</li></ul></div>
</div></section>

<section class="board" id="a"><h2><small>A</small>The stub</h2>
<p class="say">A real ticket has two parts and a tear line. The left part is the supplier’s: logo, service, shop, one line. The right part is the guest’s: the status and the number the booth’s camera showed.</p>
<div class="row">
${two(() => `<div style="padding-top:24px">${cap('With the shop’s logo')}<ul class="stubs">${tk(S.todo)}</ul>${cap('No logo on file, or the logo will not load · the service’s icon, same slot')}<ul class="stubs">${tk(S.unl)}</ul>${cap('Long names wrap; the ticket grows')}<ul class="stubs">${tk({ ...S.open, svc: 'Dirty ice cream and taho cart' })}</ul>${cap('After the booth scans · torn, with the number')}<ul class="stubs">${tk(S.claimed)}</ul></div>`)}
<div class="note"><h3>The parts</h3><ol>
<li><b>Logo</b>, round, 36 px: the shop’s own picture with its saved crop. It is the only brand colour on the stub.</li>
<li><b>Service</b> in bold, the <b>shop’s name</b> under it, then the <b>one line</b> the list already says.</li>
<li><b>Tear line</b>: a dashed line with a half-round notch at each end.</li>
<li><b>The guest’s end</b>: the status word with its dot, and the number in the big serif once there is one.</li>
<li><b>Paper</b>: one flat tint with a hairline. No shadow, no gradient, no colour split. The owner’s references gave the shape (notches, dashed tear line, numbered end); the two-colour diagonal is left out because the house rule allows no decorative gradient.</li></ol>
<h3 style="margin-top:16px">Sizes</h3><ul><li>72 px tall or more, 8 px apart, 12 px corners, notch 7 px.</li><li>At 320 px the end narrows and long names wrap. Nothing is cut.</li></ul></div>
</div></section>

<section class="board" id="b"><h2><small>B</small>Every state, as a ticket</h2>
<p class="say">The words and the order are the PR’s, unchanged (<code>claimStubView</code>). A stub that is claimed once or ordered is torn. A stub that can be used again is a pass: a plain line instead of a tear line, and a counted stamp.</p>
<div class="row">${four(statesFrame)}</div></section>

<section class="board" id="c"><h2><small>C</small>The tear · press the steps under each phone</h2>
<p class="say">The scan tears the stub once. The guest’s end comes free, drops a little and the number prints on it. A pass is never torn: each scan lands a stamp and the count goes up.</p>
<div class="row">
${play(375, '', ['To claim', 'The booth scans'], playOnce(), { cap: 'Claim once' })}
${play(375, 'dk', ['To claim', 'The booth scans'], playOnce(), { cap: 'Claim once' })}
${play(320, '', ['To claim', 'The booth scans'], playOnce(), { cap: 'Claim once' })}
</div>
<div class="row">
${play(375, '', ['To claim', 'Ordered', 'Ready', 'Received'], playOrdered(), { cap: 'Ordered, then received' })}
${play(375, 'dk', ['To claim', 'Ordered', 'Ready', 'Received'], playOrdered(), { cap: 'Ordered, then received' })}
${play(320, 'dk', ['To claim', 'Ordered', 'Ready', 'Received'], playOrdered(), { cap: 'Ordered, then received' })}
</div>
<div class="row">
${play(375, '', ['Not used', 'Scan', 'Scan again', 'And again'], playPass(), { cap: 'Unlimited · stamped, never torn' })}
${play(375, 'dk', ['Not used', 'Scan', 'Scan again', 'And again'], playPass(), { cap: 'Unlimited' })}
${play(375, '', ['To claim', 'The booth scans'], playOnce(), { rm: true, cap: 'no travel, one 120 ms fade' })}
</div>
<div class="row"><div class="note" style="max-width:900px"><h3>The motion, in house tokens only</h3>
<table class="t"><tr><th>Step</th><th>What moves</th><th>Token</th></tr>
<tr><td>1 · Tug</td><td>The supplier’s part presses in to 0.985 and comes back.</td><td>Tap 100 in, Release 280 back, Settle</td></tr>
<tr><td>2 · Tear</td><td>The guest’s end turns 3° from its lower corner and drops 6 px, so the gap opens from the top down.</td><td>Move 320, Spring</td></tr>
<tr><td>3 · Print</td><td>The number rises 4 px and fades in on the torn end; the status word swaps.</td><td>Quick 200, Settle, after 180 ms</td></tr>
<tr><td>Stamp (pass)</td><td>The count stamp lands from 1.5 to 1; the number swaps the same way.</td><td>Quick 200, Settle</td></tr>
<tr><td>Ready</td><td>The paper turns to the accent tint; the stub moves to the top of the list.</td><td>Quick 200 colour; Move 320 for the row</td></tr>
<tr><td>Used</td><td>Words and logo dim.</td><td>Quick 200, Settle</td></tr>
<tr><td>Reduced motion</td><td>No travel. The stub is simply shown torn, with one 120 ms fade.</td><td>the standard’s reduce rule</td></tr></table>
<ul style="margin-top:8px"><li>Only <code>transform</code> and <code>opacity</code> move, plus one colour fade. Nothing changes size, so a cheap Android phone keeps up.</li><li>No new motion value. Nothing loops. A stub that was already used when the page opened is drawn torn, with no motion.</li><li>The tear plays once, for the stub that changed, when the phone learns of the scan (question 2).</li></ul></div></div>
</section>

<section class="board" id="d"><h2><small>D</small>Many stubs · four ways, one pick</h2>
<p class="say">The same eleven stubs in each: eight still in use, three used.</p>
<div class="row">
<div><span class="tag rec">1 · Recommended · the ticket book</span><div class="row" style="margin-top:0">${two(() => hubEv + now + book(LIVE8, USED3), { navOn: 'Live' })}${ph(375, '', hubEv + now + book(LIVE8, USED3, { openPile: true }), { navOn: 'Live', cap: 'the used pile, opened' })}${SIZES.slice(2).map(([w, th]) => ph(w, th, hubEv + now + book(LIVE8, USED3), { navOn: 'Live' })).join('')}</div></div>
<div class="note"><h3>Why this one</h3><ul>
<li>Every status and every time stays on screen. A status that changes should never sit off-screen (NN/g on carousels; SAP Fiori’s carousel rule).</li>
<li>It is the list the owner already approved, so no one learns a new gesture.</li>
<li>Every stub shows its tear. Used stubs tuck into one pile at the bottom; a tap opens it.</li>
<li>It is the smallest build: the same list, restyled.</li></ul>
<h3 style="margin-top:16px">Its limit</h3><ul><li>Eleven is the hard case. On Live, six or seven tickets show at once under “Now”; the rest is one short scroll. Five fit with room to spare (board 0).</li><li>The pile appears only when there are more than six stubs and at least two are used.</li></ul></div>
</div>
<div class="row">
<div><span class="tag">2 · The stub sheet · two across</span><div class="row" style="margin-top:0">${two(() => hubEv + now + heading(11) + `<div class="grid2">${ALL11.map(cell).join('')}<div class="cell"></div></div>`, { navOn: 'Live' })}</div></div>
<div class="note"><h3>A sheet of raffle stubs</h3><ul><li><b>For:</b> all eleven fit on one screen with nothing hidden.</li><li><b>Against:</b> small logos and small words; long service names wrap to three lines at 320 px; a used stub leaves a hole in the sheet, so the order jumps about.</li></ul></div>
</div>
<div class="row">
<div><span class="tag">3 · The wallet stack · tap one to open it</span><div class="row" style="margin-top:0">${two(() => hubEv + now + heading(11) + `<div class="wstack">${ALL11.map((s, i) => wk(s, i === 0)).join('')}</div>`, { navOn: 'Live' })}</div></div>
<div class="note"><h3>Like a phone’s wallet</h3><ul><li><b>For:</b> eleven fit; it feels like a wallet of passes.</li><li><b>Against:</b> the closed ones lose their line (“Open until 9:00 pm”, “Ends in 12 min”), the shop’s name and the tear line. The tear can only be seen on the open one. It needs a tap to read what the list shows for free.</li></ul></div>
</div>
<div class="row">
<div><span class="tag">4 · The swipe deck · one big ticket at a time (swipe it)</span><div class="row" style="margin-top:0">${two(() => hubEv + now + heading(11) + `<div class="deck">${ALL11.map((s) => bt(s, { ev: false })).join('')}</div>${deckIx(ALL11, 0)}`, { navOn: 'Live' })}</div></div>
<div class="note"><h3>The biggest logo</h3><ul><li><b>For:</b> the best-looking single ticket; the closest to the owner’s tall reference.</li><li><b>Against:</b> ten of eleven statuses are off-screen. A guest would miss “Ready” on a stub they are not looking at. Not recommended as the list; the tall ticket is kept for a stub that is opened (board F).</li></ul></div>
</div>
</section>

<section class="board" id="e"><h2><small>E</small>The guest’s ticket changes</h2>
<p class="say">The ticket grows a tear-off strip that carries the suppliers’ logos, like the sponsor stub at the foot of a printed ticket. It says how many stubs there are and whether one is ready. A press jumps to Your stubs on the same page. A used stub’s logo hangs torn and dim.</p>
<div class="row">
${four((w) => hubEv + liveTicket(ALL11, w) + now + book(LIVE8.slice(0, 3), []) + cap('…the rest of Your stubs'), { navOn: 'Live', cap: '<b>Live, on the day</b> · the ticket strip becomes a ticket' })}
</div>
<div class="row">
${two((w) => hubEv + meTicket(ALL11, w) + book(LIVE8.slice(0, 2), []) + cap('…the rest of Your stubs'), { navOn: 'Me', cap: '<b>Me</b> · the strip hangs under the ticket picture' })}
${ph(375, '', hubEv + liveTicket([S.claimed, S.received, S.closed, { ...S.todo, tone: 'done' }, { ...S.counted, tone: 'done' }], 375) + `<div class="now"><small>Now</small><b>Thank you for coming</b><span>The night has ended</span></div>`, { navOn: 'Live', cap: '<b>After the night</b> · every stub used' })}
<div class="note"><h3>What changes on the ticket</h3><ul>
<li><b>Live:</b> the name, table and “Show my QR” (shipped in PR #8877) sit on a ticket. The strip under the tear line is new. Still one main button, still no second QR.</li>
<li><b>Me:</b> the ticket picture is untouched: it is still the one PNG that “Save my ticket” downloads. The strip hangs under it.</li>
<li>The strip shows up to five logos, the ready one first with a ring, then “+6”.</li>
<li>No event stubs, no strip. The ticket then looks as it does today.</li>
<li>The saved picture and the Apple Wallet pass do not change (question 4).</li></ul></div>
</div></section>

<section class="board" id="f"><h2><small>F</small>A stub, opened</h2>
<p class="say">Pressing a stub opens it as the tall ticket, to hold up at the booth: the logo large, the number large. This is where the owner’s tall reference lives. The tear plays here too.</p>
<div class="row">
${SIZES.slice(0, 2).map(([w, th]) => `<figure class="fr"><div class="ph w${w} ${th}" style="height:640px"><div class="hub">${hubEv + now + book(FIVE, [])}</div><div class="scrim"></div><div class="sheet"><div class="grab"></div>${bt(S.ready, { times: 'Ordered 7:52 pm' })}<span class="btn">${ic('maximize-2')}Show my QR</span></div></div><figcaption><b>${label(w, th)}</b> · Ready, opened in the Hub’s sheet</figcaption></figure>`).join('')}
${play(375, '', ['To claim', 'The booth scans'], playBig(), { cap: 'the tall ticket tears along the bottom' })}
${play(320, 'dk', ['To claim', 'The booth scans'], playBig(), { cap: 'the tall ticket' })}
</div>
<div class="row">
${two(() => `<div style="padding-top:24px">${cap('A pass, opened · every time it was used')}${bt(S.counted, { times: '8:12 pm · 8:02 pm · 7:40 pm' })}${cap('Look option, not the pick · a 6 px bar in the shop’s own page colour')}${bt(S.soon, { bar: true })}</div>`)}
<div class="note"><h3>Notes</h3><ul>
<li>The sheet is the Hub’s one sheet: the page behind dims, blurs and cannot be pressed; a tap outside closes it.</li>
<li>One main button in the sheet, “Show my QR”, the door the Live ticket already has.</li>
<li>A pass lists the times it was used, from the stub’s own claims. No new read.</li>
<li><b>Look option:</b> a shop that picked a page colour (<code>microsite_accent</code>) could lend it to a thin bar. Not the pick: the Hub wears the couple’s colours, and the logo already carries the brand.</li></ul></div>
</div></section>

<section class="board" id="q"><h2><small>?</small>Questions for the owner · what it does, not how it looks</h2>
<div class="row"><div class="note" style="max-width:900px"><ol>
<li><b>Does pressing a stub open it big (board F)?</b> <span class="pick">Pick: yes.</span> It gives the guest a large number and logo to hold up at the booth.</li>
<li><b>Should a stub tear by itself while the guest is looking at the phone?</b> <span class="pick">Pick: yes, within about ten seconds of the scan,</span> while the page is open on the event day. The other choice is that it shows torn the next time the page is opened.</li>
<li><b>Do used stubs tuck into a pile?</b> <span class="pick">Pick: yes, only past six stubs.</span> With six or fewer, every stub stays in view.</li>
<li><b>Should the saved ticket picture and the Apple Wallet pass also carry the stubs?</b> <span class="pick">Pick: no.</span> They are still copies; the Event Hub is the live one.</li>
<li><b>A shop with no logo: the service’s icon, or the shop’s initials?</b> <span class="pick">Pick: the icon,</span> as drawn. It is already what the list shows.</li>
<li><b>May a supplier pick a different picture for the stub than their shop logo?</b> <span class="pick">Pick: no, the shop logo only.</span> One logo, one place to change it.</li>
</ol>
<h3 style="margin-top:16px">Read for this drawing</h3><ul>
<li>Ticket shape in CSS: Ahmad Shadeed, “Football ticket” (ishadeed.com/article/football-ticket-css-svg); Chrome for Developers, “Shaped cutouts”.</li>
<li>Tear and stamp order (stretch, tear down the line, then stamp): Framer’s “Tear Ticket” component, as a behaviour reference only.</li>
<li>Cheap-phone motion: web.dev, “How to create high-performance CSS animations” and “Stick to compositor-only properties”; reduced motion: web.dev “prefers-reduced-motion”.</li>
<li>Many at once: Apple’s Human Interface Guidelines for Wallet (the pass stack); NN/g “Mobile carousels”; SAP Fiori “Carousel layout” (no changing status in a carousel); Mobbin “Stacked list”.</li></ul>
<p style="margin-top:12px">The build plan is beside this file: <code>PLAN.md</code>.</p></div></div>
</section>

</div></body></html>
`;
writeFileSync(out, html);
console.log(`wrote ${out} · ${(html.length / 1024).toFixed(0)} KB`);
