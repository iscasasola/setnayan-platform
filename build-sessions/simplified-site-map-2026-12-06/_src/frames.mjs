// The few frames this set still DRAWS. Each is a PROPOSAL (never an approved design) and is labelled so on its board.
// Every home frame is a capture of the approved drawing instead: see approved.mjs.
import { ic, btn, sheet, pubFoot } from './house-lib.mjs';

// § 8.1's public top bar: five words and one Start. It would CHANGE the approved 20 Nov bar (☰ menu · wordmark · Sign in).
const LINKS = ['Features', 'Pricing', 'Suppliers', 'Articles', 'Help'];
const pbar = () => `<div class="pbar"><span class="ib menu-b">${ic('menu')}</span><span class="wm">SETNAYAN</span><span class="lk">${LINKS.map((l) => `<span>${l}</span>`).join('')}</span><span class="sp"></span><span class="signin q">Sign in</span><span class="start-s">Start</span></div>`;
const pub = (body, { overlay = '' } = {}) => `<div class="col">${pbar()}<div class="pscroll">${body}</div></div>${overlay}`;
const hero = (h1) => `<div class="hero short"><span class="pl">photo</span><h1>${h1}</h1></div>`;
export const visHome = () => pub(`${hero('The home of every Filipino celebration.')}${btn('Start', { rank: 'main', cls: 'web' })}${pubFoot()}`);
export const visMenu = () => pub(`${hero('The home of every Filipino celebration.')}`, {
  overlay: sheet({ title: 'Menu', auto: true, body: `<div class="card rows">${LINKS.map((l) => `<div class="row"><div class="t"><b>${l}</b></div>${ic('chevron-right', 18)}</div>`).join('')}</div>`, footer: btn('Start', { rank: 'main', cls: 'cta' }) }),
});

// W2 · a link with a token that has ended, or was used. No drawing of either exists in the corpus.
const centerCard = (h, line, foot = '') => `<div class="col"><div class="pbar"><span class="wm" style="padding-left:12px">SETNAYAN</span></div><div class="center"><h2 class="h2" style="font-size:22px">${h}</h2>${line ? `<p class="q" style="font-size:15px">${line}</p>` : ''}</div>${foot ? `<div class="cta-bar">${foot}</div>` : ''}</div>`;
export const tokEnded = () => centerCard('This link has ended', 'Ask Carmina and Paolo for a new one.');
export const tokUsed = () => centerCard('This link was already used', '', btn('Sign in', { rank: 'main', cls: 'cta' }));
