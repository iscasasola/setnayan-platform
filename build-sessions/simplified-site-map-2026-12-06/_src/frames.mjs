// The two frames this set still DRAWS. Each is a PROPOSAL (never an approved design) and is labelled so on its board.
// Every home frame is a capture of the approved drawing instead: see approved.mjs.
import { btn } from './house-lib.mjs';

// W2 · a link with a token that has ended, or was used. No drawing of either exists in the corpus.
const centerCard = (h, line, foot = '') => `<div class="col"><div class="pbar"><span class="wm" style="padding-left:12px">SETNAYAN</span></div><div class="center"><h2 class="h2" style="font-size:22px">${h}</h2>${line ? `<p class="q" style="font-size:15px">${line}</p>` : ''}</div>${foot ? `<div class="cta-bar">${foot}</div>` : ''}</div>`;
export const tokEnded = () => centerCard('This link has ended', 'Ask Carmina and Paolo for a new one.');
export const tokUsed = () => centerCard('This link was already used', '', btn('Sign in', { rank: 'main', cls: 'cta' }));
