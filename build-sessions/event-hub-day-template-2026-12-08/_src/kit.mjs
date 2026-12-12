// The drawing kit: icons, sample pictures, and the claim-stub pieces.
// The stub pieces (LOGOS, S, tk, bt, book, pile, strip, liveTicket, meTicket, qr) are COPIED UNCHANGED from the
// approved drawing `build-sessions/claim-stub-tickets-2026-12-08/_src/gen.mjs` (PR #8885, owner "Yes, all six").
// Do not restyle them here: change them there.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

let lucide = null;
export function useLucide(path) {
  lucide = path;
}
const iconCache = new Map();
export function ic(name, cls = '') {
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
export const esc = (t) => String(t).replace(/&/g, '&amp;');

// ── sample shop logos (a real one is the shop's own picture, `vendor_profiles.logo_url`) ──────────────────────
const serif = `font-family="Georgia,serif"`;
const sans = `font-family="Helvetica,Arial,sans-serif" font-weight="700"`;
const LOGOS = {
  lumina: `<rect width="40" height="40" fill="#14213D"/><circle cx="20" cy="20" r="9" fill="none" stroke="#fff" stroke-width="2"/><path d="M20 13l1.6 5.4L27 20l-5.4 1.6L20 27l-1.6-5.4L13 20l5.4-1.6z" fill="#FCA311"/>`,
  pabaon: `<rect width="40" height="40" fill="#2F6B4F"/><text x="20" y="27" text-anchor="middle" font-size="21" fill="#fff" ${serif} font-style="italic">P</text><path d="M27 10c3 1 4 4 3 7-3-1-4-4-3-7z" fill="#B7E4C7"/>`,
  dough: `<rect width="40" height="40" fill="#F7C6D0"/><circle cx="20" cy="20" r="8.5" fill="none" stroke="#7A3B2E" stroke-width="7"/><path d="M14 15l2 1M24 13l1 2M27 22l-2 1M17 27l1-2" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`,
  print: `<rect width="40" height="40" fill="#FFD23F"/><text x="20" y="26" text-anchor="middle" font-size="16" fill="#1A1816" ${sans}>PH</text>`,
  kraft: `<rect width="40" height="40" fill="#C9A27A"/><text x="20" y="26" text-anchor="middle" font-size="15" fill="#3B2A1A" ${serif}>K&amp;C</text>`,
  hapag: `<rect width="40" height="40" fill="#5B6B3A"/><text x="20" y="27" text-anchor="middle" font-size="20" fill="#F4F1DE" ${serif}>H</text><path d="M9 31h22" stroke="#F4F1DE" stroke-width="1.4"/>`,
};
export function lg(s, cls = '') {
  return s.lg
    ? `<span class="lg ${cls}"><svg viewBox="0 0 40 40" role="img" aria-label="${s.shop} logo">${LOGOS[s.lg]}</svg></span>`
    : `<span class="lg none ${cls}">${ic(s.ic)}</span>`;
}

// ── the stubs (sample) ──────────────────────────────────────────────────────
export const S = {
  ready: { svc: 'Photo prints', shop: 'Print Hause', lg: 'print', ic: 'printer', kind: 'ordered', badge: 'Ready', tone: 'ready', num: '#0043', line: 'Ready — claim it now', torn: true },
  soon: { svc: 'Photo booth', shop: 'Lumina Studio', lg: 'lumina', ic: 'aperture', kind: 'pass', badge: 'Ends soon', tone: 'soon', num: '#0044', line: 'Ends in 12 min', count: 2 },
  todo: { svc: 'Souvenir / Giveaways', shop: 'Pabaon PH', lg: 'pabaon', ic: 'gift', kind: 'once', badge: 'To claim', tone: 'todo', line: 'Show your QR at the booth.' },
  counted: { svc: 'Donut wall', shop: 'Dough Day', lg: 'dough', ic: 'donut', kind: 'pass', badge: 'Unlimited', tone: 'live', num: '#0131', line: 'Claimed 3 times · last 8:12 pm', count: 3 },
  unl: { svc: 'Coffee cart', shop: 'Kape Kariton', lg: null, ic: 'coffee', kind: 'pass', badge: 'Unlimited', tone: 'todo', line: 'Claim as often as you like.' },
  claimed: { svc: 'Welcome kit', shop: 'Kraft & Co.', lg: 'kraft', ic: 'package', kind: 'once', badge: 'Claimed', tone: 'done', num: '#0089', line: 'Claimed 6:05 pm', torn: true },
  closed: { svc: 'Grazing table', shop: 'Hapag Co.', lg: 'hapag', ic: 'utensils', kind: 'pass', badge: 'Closed', tone: 'done', num: '#0040', line: 'Closed · ended 8:00 pm', count: 1 },
};
export const FIVE = [S.ready, S.soon, S.todo, S.counted, S.claimed];
export const BEFORE5 = [S.todo, S.unl, { ...S.soon, badge: 'Later', tone: 'open', num: null, count: 0, line: 'Open 6:00 pm to 9:00 pm' }, { ...S.counted, tone: 'todo', num: null, count: 0, line: 'Claim as often as you like.' }, { ...S.ready, badge: 'To claim', tone: 'todo', num: null, torn: false, line: 'Show your QR at the booth.' }];
export const ALLUSED = [S.claimed, S.closed, { ...S.todo, tone: 'done', badge: 'Claimed', num: '#0090', torn: true, line: 'Claimed 8:14 pm' }, { ...S.counted, tone: 'done' }, { ...S.ready, tone: 'done', badge: 'Received', line: 'Received 8:20 pm' }];

const badge = (s) => `<span class="badge"><i class="dot"></i>${s.badge}</span>`;
function endOf(s) {
  if (s.kind === 'pass' && s.count) return `${badge(s)}<span class="passrow"><span class="num">${s.num}</span><span class="stamp">×${s.count}</span></span>`;
  return `${badge(s)}${s.num ? `<span class="num">${s.num}</span>` : ''}`;
}
/** One stub as a slim ticket. */
export function tk(s, cls = '') {
  return `<li class="tk t-${s.tone}${s.torn ? ' is-torn' : ''}${s.kind === 'pass' ? ' is-pass' : ''} ${cls}">
  <div class="tk-body">${lg(s)}<span class="tk-txt"><b>${esc(s.svc)}</b><i>${esc(s.shop)}</i><em>${s.line}</em></span></div>
  <div class="tk-end">${endOf(s)}</div></li>`;
}
export const heading = (n) => `<h2 class="hd"><span>Your stubs</span><span>${n}</span></h2>`;
export function book(live) {
  return `${heading(live.length)}<ul class="stubs">${live.map((s) => tk(s)).join('')}</ul>`;
}
function tabs(list, max = 5) {
  const shown = list.slice(0, max);
  const cls = (s) => (s.tone === 'ready' ? 'rdy' : s.tone === 'done' ? 'used' : '');
  return `<span class="tabs">${shown.map((s) => lg(s, cls(s))).join('')}${list.length > max ? `<span class="more">+${list.length - max}</span>` : ''}</span>`;
}
export function strip(list, { alone = false, max = 5 } = {}) {
  const ready = list.filter((s) => s.tone === 'ready').length;
  const used = list.filter((s) => s.tone === 'done').length;
  const left = list.length - used;
  const sub = ready ? `<span class="rdy">${ready} ready now</span>` : left ? `<span>${left} to use</span>` : `<span>All used</span>`;
  return `<a class="vt-strip${alone ? ' alone' : ''}"><span class="say"><b>${list.length} stubs</b>${sub}</span>${tabs(list, max)}${ic('chevron-down')}</a>`;
}
/** The day's ticket strip on Live (shipped: `ArrivalActionRow` + `TicketStrip`), on a ticket, with the stub strip under its tear line.
 *  Read like a pass: the event on top, ONE big value (your table), your name under it, Show my QR. */
export function liveTicket(list, { w = 375, name = 'Ana Reyes', table = 'Table 7', party = '1 + 1', line, fail = false, ev = 'Maria &amp; Jose · Today' } = {}) {
  if (line === null) { table = null; party = null; }
  const top = `<small>${ev}</small>`;
  const who = fail
    ? `${top}<b class="big">${name}</b><span class="bad">Couldn’t read your table${party ? ` · ${party}` : ''}</span>`
    : table
      ? `${top}<b class="big">${table}</b><span><b>${name}</b>${party ? ` · ${party}` : ''}</span>`
      : `${top}<b class="big">${name}</b>`;
  const body = `<div class="who">${who}</div><span class="btn">${ic('maximize-2')}Show my QR</span>`;
  if (!list || list.length === 0) return `<div class="vt"><div class="vt-body solo">${body}</div></div>`;
  return `<div class="vt"><div class="vt-body">${body}</div>${strip(list, { max: w === 320 ? 4 : 5 })}</div>`;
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
export const QR = qr();
/** The ticket on Me (shipped: `GuestTicket` + `TicketPicture`), with the stub strip under the picture. */
export function meTicket(list, { w = 375, seat = '<b>Table 7</b> · 1 + 1' } = {}) {
  return `<div class="pic"><small>Maria &amp; Jose</small><span class="names">Digital ticket</span>${QR}<span class="g">Ana Reyes</span><small>Show this at the door</small></div>${list && list.length ? strip(list, { alone: true, max: w === 320 ? 4 : 5 }) : ''}
  <div class="keep"><span class="btn">${ic('download')}Save my ticket</span><span class="btn neutral">Add to Apple Wallet</span></div>
  ${seat ? `<p class="seatline">${seat}</p>` : ''}`;
}

// ── sample pictures: flat shapes only, standing in for real photos ───────────────────────────────────────────
const PAL = [['#B89C7C', '#E9C7A9', '#6E2A3A'], ['#8E5A66', '#E4B99A', '#3A2E35'], ['#7E8A78', '#DDC9B0', '#43503F'], ['#B59A5A', '#EAD9B8', '#5E4A22'], ['#5E5750', '#C9B8A6', '#2E2925'], ['#6C7F96', '#D9C4B2', '#2E3A4D'], ['#A77A69', '#EBCDB9', '#5A382C'], ['#8F7F66', '#E2D2BC', '#463B28'], ['#6E5D80', '#DCC5C9', '#352B42']];
/** A sample "photo": two people at a table, in flat colour. */
export function photo(i = 0, extra = '') {
  const [bg, skin, cloth] = PAL[i % PAL.length];
  const flip = i % 2 ? 'transform="translate(100 0) scale(-1 1)"' : '';
  return `<svg class="smp" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="100" height="100" fill="${bg}"/><g ${flip}><circle cx="36" cy="44" r="11" fill="${skin}"/><path d="M16 100c0-22 9-34 20-34s20 12 20 34z" fill="${cloth}"/><circle cx="68" cy="50" r="9" fill="${skin}" opacity=".9"/><path d="M52 100c0-18 7-28 16-28s16 10 16 28z" fill="#fff" opacity=".82"/></g>${extra}</svg>`;
}
export const tile = (i) => `<i>${photo(i)}</i>`;
export const wall = (n, { cls = '', start = 0 } = {}) => `<div class="wall ${cls}">${Array.from({ length: n }, (_, k) => tile(start + k)).join('')}</div>`;
/** The cover picture: a wide sample scene. */
export function coverPic() {
  return `<svg class="smp" viewBox="0 0 375 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="375" height="300" fill="#8A7A6B"/><rect y="190" width="375" height="110" fill="#5E6B4E"/><path d="M0 190h375v-40c-60-26-120-30-190-8S60 160 0 138z" fill="#A9B79A"/><rect x="150" y="40" width="75" height="150" rx="38" fill="#D9CDBB" opacity=".55"/><circle cx="170" cy="150" r="13" fill="#E9C7A9"/><path d="M148 262c0-52 9-90 22-90s22 38 22 90z" fill="#fff"/><circle cx="206" cy="146" r="13" fill="#D9A888"/><path d="M186 262c0-56 8-94 20-94s20 38 20 94z" fill="#2C2A29"/></svg>`;
}
/** The stream's picture. */
export function streamPic() {
  return `<svg class="smp" viewBox="0 0 375 211" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="375" height="211" fill="#2B2228"/><rect y="150" width="375" height="61" fill="#3A2E35"/><circle cx="188" cy="40" r="60" fill="#F2D9A8" opacity=".14"/><circle cx="165" cy="98" r="12" fill="#E4B99A"/><path d="M143 211c0-48 9-82 22-82s22 34 22 82z" fill="#F3EEE6"/><circle cx="208" cy="94" r="12" fill="#C99A7C"/><path d="M188 211c0-52 8-86 20-86s20 34 20 86z" fill="#14161A"/></svg>`;
}
/** A flat street map stand-in. */
export function mapPic() {
  return `<svg viewBox="0 0 343 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g stroke="currentColor" opacity=".22" fill="none"><path d="M-10 30h370M-10 78h370" stroke-width="10"/><path d="M60-10v140M150-10v140M250-10v140" stroke-width="7"/><path d="M-10 110L200-10" stroke-width="5"/></g></svg>`;
}
/** The venue floor plan, read-only, with the guest's own table lit (the approved seat-plan layout, 1 Oct frame 2a). */
export function floorPlan(you = 7) {
  const t = (n, x, y) => `<circle class="${n === you ? 'you' : 'tbc'}" cx="${x}" cy="${y}" r="${n === you ? 19 : 17}"/><text class="${n === you ? 'yout' : ''}" x="${x}" y="${y + 3}">${n}</text>`;
  return `<svg viewBox="0 0 346 300" role="img" aria-label="Floor plan, Table ${you} lit">
  <rect class="fx" x="98" y="10" width="150" height="26" rx="4"/><text x="173" y="27" class="lbl">STAGE</text>
  <rect class="fx" x="112" y="48" width="122" height="64" rx="6"/><text x="173" y="84" class="lbl">DANCE FLOOR</text>
  <ellipse class="fx" cx="300" cy="70" rx="30" ry="14"/><text x="300" y="73" class="lbl">COUPLE</text>
  <rect class="tbc" x="22" y="78" width="66" height="34" rx="17"/><text x="55" y="99">1 + 2</text>
  ${t(3, 56, 150)}${t(4, 112, 150)}${t(5, 173, 150)}${t(6, 234, 150)}${t(7, 56, 205)}${t(8, 112, 205)}${t(9, 173, 205)}${t(10, 234, 205)}${t(11, 56, 260)}${t(12, 112, 260)}${t(13, 173, 260)}
  <rect class="fx" x="276" y="130" width="56" height="110" rx="5"/><text x="304" y="188" class="lbl">BUFFET</text>
  <rect class="fx" x="214" y="262" width="76" height="22" rx="4"/><text x="252" y="277" class="lbl">ENTRANCE</text></svg>`;
}
/** A sample avatar wearing the look (the real one is the 3D avatar from `app/[slug]/avatar`). */
export function avatarPic(dress = '#A9B79A') {
  return `<svg viewBox="0 0 104 150" aria-hidden="true"><ellipse cx="52" cy="140" rx="26" ry="5" fill="currentColor" opacity=".1"/><circle cx="52" cy="30" r="13" fill="#D9A888"/><path d="M39 28c0-10 6-15 13-15s13 5 13 15c-4-6-8-8-13-8s-9 2-13 8z" fill="#3A2A22"/><path d="M36 52c4-6 10-8 16-8s12 2 16 8l6 40h-8l2 46H36l2-46h-8z" fill="${dress}"/><path d="M36 52l-8 34 6 2 6-22zM68 52l8 34-6 2-6-22z" fill="#D9A888"/></svg>`;
}
/** What the camera sees. */
export function camView() {
  return `<svg viewBox="0 0 375 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="375" height="600" fill="#3A2E35"/><rect y="420" width="375" height="180" fill="#5B4B46"/><circle cx="188" cy="110" r="130" fill="#F2D9A8" opacity=".1"/><ellipse cx="188" cy="470" rx="150" ry="38" fill="#E6D2B5" opacity=".7"/><circle cx="120" cy="300" r="26" fill="#D9B8A2"/><path d="M76 520c0-90 18-150 44-150s44 60 44 150z" fill="#8E5A66"/><circle cx="250" cy="290" r="26" fill="#C7A08C"/><path d="M206 520c0-96 18-160 44-160s44 64 44 160z" fill="#F3EEE6"/></svg>`;
}
