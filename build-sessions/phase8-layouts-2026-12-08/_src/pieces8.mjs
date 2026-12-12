// Drawn pieces the eight boards share. Each is a picture of a SHIPPED piece; the app file is named beside it.
import { ic, btn, sk, slot, st } from './ht.mjs';

export const PIECES_CSS = `
/* QR: a drawn stand-in. The real code comes from the shared QR piece; its target is named under it. */
.qr{display:block;border-radius:var(--r-sm);background:#fff;padding:10px;flex:none}
.qr svg{display:block;width:100%;height:100%}
.qr.gh{background:var(--wash);position:relative;overflow:hidden}
.qr-box{display:flex;flex-direction:column;align-items:center;gap:10px;padding:18px}
.linkrow{display:flex;align-items:center;gap:8px;min-height:48px;padding:0 6px 0 14px;border-radius:var(--r-sm);background:var(--tile);font:13px var(--f-mono);min-width:0}
.linkrow span.u{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ink2)}
/* photo grid: 3 across on a phone, 2 px gaps, square tiles (the shipped Memories wall) */
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:2px}
.grid.g2{grid-template-columns:repeat(2,1fr);gap:12px}
.grid.alb{grid-template-columns:repeat(2,1fr);gap:12px}
.tile{position:relative;aspect-ratio:1;background:linear-gradient(160deg,color-mix(in srgb,var(--ink3) 34%,var(--wash)),color-mix(in srgb,var(--ink3) 12%,var(--wash)));overflow:hidden}
.tile:nth-child(3n+2){background:linear-gradient(200deg,color-mix(in srgb,var(--ink3) 22%,var(--wash)),color-mix(in srgb,var(--ink3) 40%,var(--wash)))}
.tile:nth-child(4n){background:linear-gradient(120deg,color-mix(in srgb,var(--ink3) 16%,var(--wash)),color-mix(in srgb,var(--ink3) 30%,var(--wash)))}
.tile.r{border-radius:var(--r-sm)}
.tile .who{position:absolute;right:6px;bottom:5px;font-size:10px;color:var(--ink2);font-weight:600}
.tile .vid{position:absolute;inset:0;display:grid;place-items:center;color:var(--ink2)}
.tile .pick{position:absolute;left:6px;top:6px;width:22px;height:22px;border-radius:99px;border:1.5px solid var(--card);background:rgb(0 0 0/.18);display:grid;place-items:center;color:var(--on-acc)}
.tile.sel{outline:2px solid var(--acc);outline-offset:-2px}.tile.sel .pick{background:var(--acc);border-color:var(--acc)}
.tile.gh,.tile.gh:nth-child(n){background:var(--wash)}
.tile.gh::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgb(255 255 255/.55) 50%,transparent 70%);transform:translateX(-100%);animation:sheen var(--sheen) linear infinite}
.app.dark .tile.gh::after{background:linear-gradient(100deg,transparent 30%,rgb(255 255 255/.09) 50%,transparent 70%)}
.alb-c{display:flex;flex-direction:column;gap:6px;min-width:0}
.alb-c .tile{border-radius:var(--r-md);aspect-ratio:4/3}
.alb-c b{font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.alb-c span{font-size:12px;color:var(--ink3)}
@container (min-width:600px){.grid{grid-template-columns:repeat(5,1fr)}.grid.alb{grid-template-columns:repeat(3,1fr)}}
@container (min-width:1000px){.grid{grid-template-columns:repeat(7,1fr)}.grid.alb{grid-template-columns:repeat(4,1fr)}}
/* the phone keyboard, drawn as a block: it shows what the keyboard covers */
.kb{flex:none;display:flex;flex-direction:column;gap:6px;padding:8px 4px 12px;background:var(--wash);border-top:1px solid var(--line)}
.kb div{display:flex;gap:5px;justify-content:center}
.kb i{flex:1;max-width:34px;height:38px;border-radius:var(--r-xs);background:var(--card)}
.kb i.w{max-width:none;flex:6}.kb i.m{max-width:46px;flex:1.5}
.note-l{display:flex;gap:8px;align-items:flex-start;font-size:13px;color:var(--ink3)}
.note-l svg{margin-top:1px;flex:none}
.kpis{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;border:1px solid var(--line);border-radius:var(--r-md);background:var(--card)}
.kpis>div{padding:10px 12px;min-width:0}.kpis>div+div{border-left:1px solid var(--line)}
.kpis b{display:block;font-size:17px;font-weight:700;letter-spacing:-.01em}.kpis span{font-size:12px;color:var(--ink3);white-space:nowrap}
`;

/** A drawn QR (finder corners + a fixed pattern). It encodes nothing: the caption names the real target. */
export function qr(size = 168, { ghost = false } = {}) {
  if (ghost) return `<span class="qr gh" style="width:${size}px;height:${size}px">${sk('100%', size - 20)}</span>`;
  const N = 25; let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const inFinder = (x, y) => (x < 8 && y < 8) || (x > N - 9 && y < 8) || (x < 8 && y > N - 9);
  let d = '';
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!inFinder(x, y) && rnd() > 0.52) d += `M${x} ${y}h1v1h-1z`;
  const f = (x, y) => `<path d="M${x} ${y}h7v7h-7z M${x + 1} ${y + 1}v5h5v-5z M${x + 2} ${y + 2}h3v3h-3z" fill-rule="evenodd"/>`;
  return `<span class="qr" style="width:${size}px;height:${size}px"><svg viewBox="0 0 ${N} ${N}" fill="#1c1a17" shape-rendering="crispEdges" aria-hidden="true">${f(0, 0)}${f(N - 7, 0)}${f(0, N - 7)}<path d="${d}"/></svg></span>`;
}
export const linkRow = (from, { copied = false } = {}) =>
  `<div class="linkrow"><span class="u">${slot('link', from)}</span>${btn(copied ? 'Copied' : 'Copy', { icon: copied ? 'check' : 'copy' })}</div>`;

export const tile = ({ who = '', video = false, sel = null, r = false, ghost = false } = {}) =>
  `<div class="tile${r ? ' r' : ''}${sel ? ' sel' : ''}${ghost ? ' gh' : ''}">${video ? `<span class="vid">${ic('circle-play', 28)}</span>` : ''}${who ? `<span class="who">${who}</span>` : ''}${sel !== null ? `<span class="pick">${sel ? ic('check', 14) : ''}</span>` : ''}</div>`;
export const grid = (n, o = {}) => `<div class="grid">${Array.from({ length: n }, (_, i) => tile({ video: o.video?.includes(i), who: o.who?.[i] || '', sel: o.sel ? o.sel.includes(i) : null, ghost: o.ghost })).join('')}</div>`;
export const album = (name, line, o = {}) => `<div class="alb-c">${tile({ ghost: o.ghost })}${o.ghost ? `${sk(110, 12)}${sk(70, 10)}` : `<b>${name}</b><span>${line}</span>`}</div>`;
export const kb = () => `<div class="kb"><div>${'<i></i>'.repeat(10)}</div><div>${'<i></i>'.repeat(9)}</div><div><i class="m"></i>${'<i></i>'.repeat(7)}<i class="m"></i></div><div><i class="m"></i><i class="w"></i><i class="m"></i></div></div>`;
export const noteLine = (icon, words) => `<div class="note-l">${ic(icon, 16)}<span>${words}</span></div>`;
export const kpis = (...cells) => `<div class="kpis">${cells.map(([v, l]) => `<div><b class="num">${v}</b><span>${l}</span></div>`).join('')}</div>`;
