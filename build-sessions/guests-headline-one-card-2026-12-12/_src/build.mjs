// Builds ../index.html: the Guests headline drawing (one card). Script-free output; run `node _src/build.mjs`.
// Sample names and numbers only. The app reads every count from `rosterStats`; nothing here is a price.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'index.html');

// ── Lucide icons (stroke 2, 24 grid), inlined so the file has no script and no fetch.
const P = {
  share: '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" x2="12" y1="2" y2="15"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  retry: '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
  gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  squarecheck: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="m9 12 2 2 4-4"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  sliders: '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
};
const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;

// ── The sample event. Each status: [key, count, word]. Order = the bar's order = the words' order (item 6).
const ST = (y, i, n, m, d) => [
  ['attending', y, 'coming'],
  ['toinvite', i, 'to invite'],
  ['none', n, 'no reply'],
  ['maybe', m, 'maybe'],
  ['declined', d, 'can’t come'],
].filter((s) => s[1] > 0);

const BASE = {
  total: 34,
  part: null, // null = All parts
  parts: 34,
  st: ST(18, 6, 6, 2, 2),
  send: 6,
  pax: [
    { name: 'Catering', n: 18, unit: ['plate', 'plates'] },
    { name: 'Lights & sounds', n: 18, unit: ['guest', 'guests'] },
  ],
  plus: { named: 3, unnamed: 2 },
  asking: 2,
  pick: null, // { kind: 'status'|'part'|'pax', key }
  fail: null, // 'all' | 'pax'
};
const STATES = [
  { id: 'full', title: '1 · Full', say: 'Everything at rest. One card: the number, the bar, the five counts under the bar in the bar’s order, then one quiet row.', d: BASE },
  { id: 'new', title: '2 · A new event, no guests', say: 'Honest and short: “No guests yet”. No bar of nothing, no zero counts. The per-guest supplier line stays, greyed (owner, 13 Nov).', d: { ...BASE, total: 0, parts: 0, st: [], send: 0, pax: [], plus: { named: 0, unnamed: 0 }, asking: 0 } },
  { id: 'status', title: '3 · A status picked (no reply)', say: 'The picked count gets one ring and an ✕ inside it. The bar fades every other part. “6 of 34 shown · Clear” sits right under the counts you tapped. No underline at all.', d: { ...BASE, pick: { kind: 'status', key: 'none' } } },
  { id: 'part', title: '4 · A part picked (Reception)', say: 'The number, the bar and the counts become Reception’s, The part button wears the ring and says “Reception · 26”; “26 of 34 shown” sits under it. Its ▾ opens the parts, its ✕ goes back to All parts. Send still counts the whole list, as shipped.', d: { ...BASE, total: 26, part: 'Reception', st: ST(14, 4, 5, 1, 2), pax: [ { name: 'Catering', n: 14, unit: ['plate', 'plates'] }, { name: 'Lights & sounds', n: 14, unit: ['guest', 'guests'] } ], pick: { kind: 'part', key: 'Reception' } } },
  { id: 'pax', title: '5 · A supplier door picked (Catering)', say: 'Same ring, same ✕, and the “shown” line sits under the quiet row, beside the door you tapped. Lights & sounds now says guests, not plates.', d: { ...BASE, pick: { kind: 'pax', key: 'Catering' } } },
  { id: 'fail', title: '6 · The guest list could not be read', say: 'No number, no bar, no zero. What broke, that nothing changed, and Try again (the list’s own reload).', d: { ...BASE, fail: 'all' } },
  { id: 'failpax', title: '6b · Only the per-guest suppliers could not be read', say: 'Everything that was read shows. The suppliers that were not read are not drawn as “none”: in their own place on the quiet row, “Per-guest suppliers · couldn’t read” with Try again.', d: { ...BASE, fail: 'pax' } },
];

const fmt = (n) => n.toLocaleString('en-PH');

// ── Shared pieces of the card.
function hero(d, size) {
  if (d.fail === 'all') return '';
  const send = d.send > 0 ? `<a class="ab" href="#">${ic('share')}<span>Send ${fmt(d.send)} ${d.send === 1 ? 'invite' : 'invites'}</span></a>` : '';
  const big = d.total === 0
    ? `<p class="hero"><b class="h0">No guests yet</b></p>`
    : `<p class="hero"><b class="num">${fmt(d.total)}</b><span class="hw">${d.total === 1 ? 'guest' : 'guests'}</span><span class="tip" title="About the count">${ic('info')}</span></p>`;
  return `<div class="hrow">${big}${send}</div>`;
}
function bar(d) {
  if (!d.total || d.fail === 'all') return '';
  const picked = d.pick?.kind === 'status' ? d.pick.key : null;
  return `<div class="bar" aria-hidden="true">${d.st.map(([k, n]) => `<i data-s="${k}"${picked && picked !== k ? ' data-dim' : ''} style="flex-basis:${((n / d.total) * 100).toFixed(2)}%"></i>`).join('')}</div>`;
}
function shown(d, n) {
  return `<p class="strip"><span><b>${fmt(n)}</b> of ${fmt(BASE.total)} shown</span><a class="clr" href="#">${ic('x')}Clear</a></p>`;
}
function counts(d, look) {
  if (!d.total || d.fail === 'all') return '';
  const picked = d.pick?.kind === 'status' ? d.pick.key : null;
  const one = ([k, n, w]) => {
    const on = picked === k;
    return look === 'A'
      ? `<button class="tile" data-s="${k}" aria-pressed="${on}"><b>${fmt(n)}</b><span>${w}</span>${on ? ic('x', 'tx') : ''}</button>`
      : `<button class="pill" data-s="${k}" aria-pressed="${on}"><b>${fmt(n)}</b> ${w}${on ? ic('x', 'px') : ''}</button>`;
  };
  const row = `<div class="${look === 'A' ? 'tiles' : 'pills'}" style="--n:${d.st.length}">${d.st.map(one).join('')}</div>`;
  const s = picked ? shown(d, d.st.find((x) => x[0] === picked)[1]) : '';
  return row + s;
}
function quiet(d) {
  if (d.fail === 'all') return '';
  const chips = [];
  const on = (kind, key) => d.pick?.kind === kind && d.pick.key === key;
  // "All parts ▾" — the PickMenu trigger; each part says how many it holds.
  const partOn = d.pick?.kind === 'part';
  chips.push(
    partOn
      ? `<span class="chip" aria-pressed="true"><button class="cin">${d.part} · <b>${fmt(d.total)}</b>${ic('down')}</button><a class="cx" href="#" aria-label="Back to all parts">${ic('x')}</a></span>`
      : `<button class="chip">All parts · <b>${fmt(d.parts)}</b>${ic('down')}</button>`,
  );
  if (d.fail === 'pax') chips.push(`<span class="chip grey">Per-guest suppliers · couldn’t read<a class="cl" href="#">${ic('retry')}Try again</a></span>`);
  else if (d.pax.length === 0) chips.push(`<span class="chip grey" aria-disabled="true">Per-guest suppliers · none yet</span>`);
  else
    for (const p of d.pax) {
      const o = on('pax', p.name);
      const w = `${p.name} · <b>${fmt(p.n)}</b> ${p.n === 1 ? p.unit[0] : p.unit[1]}`;
      chips.push(o ? `<span class="chip" aria-pressed="true"><button class="cin">${w}</button><a class="cx" href="#" aria-label="Show everyone">${ic('x')}</a></span>` : `<button class="chip">${w}</button>`);
    }
  if (d.plus.named) chips.push(`<button class="chip">+1s · <b>${fmt(d.plus.named)}</b> named</button>`);
  if (d.plus.unnamed) chips.push(`<button class="chip">+1s · <b>${fmt(d.plus.unnamed)}</b> no name yet</button>`);
  if (d.asking > 0) chips.push(`<a class="chip wait" href="#"><b>${fmt(d.asking)}</b> asking to join${ic('right')}</a>`);
  const pickedPax = d.pick?.kind === 'pax' ? d.pax.find((p) => p.name === d.pick.key) : null;
  const s = pickedPax ? shown(d, pickedPax.n) : d.pick?.kind === 'part' ? shown(d, d.total) : '';
  return `<div class="hair"></div><div class="chips">${chips.join('')}</div>${s}`;
}
function failed(d) {
  if (d.fail !== 'all') return '';
  return `<div class="fail"><p class="fh">Couldn’t read your guest list</p><p class="fs">Nothing was changed. Your guests are still there.</p><a class="ab" href="#">${ic('retry')}<span>Try again</span></a></div>`;
}
const card = (d, look) => `<section class="hc" data-look="${look}">${hero(d)}${failed(d)}${bar(d)}${counts(d, look)}${quiet(d)}</section>`;

// ═══ C · COMPACT (owner, 12 Dec, on A: "still taking up too much space"). One header line, a thin bar, the counts on
// ONE line, the quiet row on ONE line ending in "+N more". Target: card top → first list heading ≤ ~200 px at 390.
// Chip widths are estimated at 12 px Hanken (the drawing picks what fits; the build measures the real row).
const textW = (t) => t.replace(/<[^>]+>/g, '').length * 5.3; // calibrated on the rendered chips (12 px Hanken)
function quietC(d, w) {
  const avail = w - 32 - 20; // gutters + the card's own side padding
  const items = []; // [html, estWidth]
  const chip = (html, est) => [html, est];
  items.push(chip(`<button class="chip c">All parts · <b>${fmt(d.parts)}</b>${ic('down')}</button>`, textW(`All parts · ${d.parts}`) + 40));
  const rest = [];
  if (d.fail === 'pax') items.push(chip(`<span class="chip c grey">Per-guest suppliers · couldn’t read<a class="cl" href="#">${ic('retry')}Try again</a></span>`, textW('Per-guest suppliers · couldn’t read Try again') + 44)); // a failure is never tucked away
  else if (d.pax.length === 0) items.push(chip(`<span class="chip c grey" aria-disabled="true">Per-guest suppliers · none yet</span>`, textW('Per-guest suppliers · none yet') + 22)); // greyed, never hidden
  else for (const p of d.pax) rest.push(chip(`<button class="chip c">${p.name} · <b>${fmt(p.n)}</b> ${p.n === 1 ? p.unit[0] : p.unit[1]}</button>`, textW(`${p.name} · ${p.n} ${p.unit[1]}`) + 20));
  if (d.plus.named) rest.push(chip(`<button class="chip c">+1s · <b>${fmt(d.plus.named)}</b> named</button>`, textW(`+1s · ${d.plus.named} named`) + 20));
  if (d.plus.unnamed) rest.push(chip(`<button class="chip c">+1s · <b>${fmt(d.plus.unnamed)}</b> no name yet</button>`, textW(`+1s · ${d.plus.unnamed} no name yet`) + 20));
  const ask = d.asking > 0 ? chip(`<a class="chip c wait" href="#"><b>${fmt(d.asking)}</b> asking to join${ic('right')}</a>`, textW(`${d.asking} asking to join`) + 40) : null;
  const gap = 6;
  const more = (n) => chip(`<button class="chip c more">+${n} more</button>`, textW(`+${n} more`) + 28);
  let used = items.reduce((a, it, i) => a + it[1] + (i ? gap : 0), 0) + (ask ? ask[1] + gap : 0);
  const shownRest = [];
  // 📱 320 only: when even All parts, the must-show chips and "+N more" cannot share one line, the row takes a second line
  // (it never scrolls and never cuts a word); everything else still goes behind "+N more".
  const wrap = used + (rest.length ? more(rest.length)[1] + gap : 0) > avail;
  for (let i = 0; !wrap && i < rest.length; i++) {
    const left = rest.length - i - 1;
    const need = rest[i][1] + gap + (left > 0 ? more(left)[1] + gap : 0);
    if (used + need <= avail) { shownRest.push(rest[i]); used += rest[i][1] + gap; } else break;
  }
  const hidden = rest.slice(shownRest.length);
  const row = [...items, ...shownRest, ...(ask ? [ask] : []), ...(hidden.length ? [more(hidden.length)] : [])];
  return { html: `<div class="chips c1${wrap ? ' wrap' : ''}">${row.map((r) => r[0]).join('')}</div>`, hidden };
}
function cardC(d, w) {
  if (d.fail === 'all')
    return `<section class="hc" data-look="C"><div class="cfail"><span><b>Couldn’t read your guest list.</b> Nothing was changed.</span><a class="ab c" href="#">${ic('retry')}<span>Try again</span></a></div></section>`;
  const send = d.send > 0 ? `<a class="ab c" href="#">${ic('share')}<span>Send ${fmt(d.send)} ${d.send === 1 ? 'invite' : 'invites'}</span></a>` : '';
  const head = d.total === 0
    ? `<p class="chero"><b>No guests yet</b></p>`
    : `<p class="chero"><b>${fmt(d.total)}</b><span>${d.total === 1 ? 'guest' : 'guests'}</span><span class="tip">${ic('info')}</span></p>`;
  const picked = d.pick?.kind === 'status' ? d.pick.key : null;
  const doors = d.total
    ? `<div class="ccount">${d.st.map(([k, n, w2]) => `<button class="cd" data-s="${k}" aria-pressed="${picked === k}"><b>${fmt(n)}</b> ${w2}${picked === k ? ic('x', 'cdx') : ''}</button>`).join('')}${
        picked ? `<span class="cshown"><span><b>${fmt(d.st.find((x) => x[0] === picked)[1])}</b> of ${fmt(BASE.total)} shown</span><a class="clr" href="#">${ic('x')}Clear</a></span>` : ''
      }</div>`
    : '';
  const q = quietC(d, w);
  return `<section class="hc" data-look="C"><div class="chead">${head}${send}</div>${d.total ? bar(d).replace('class="bar"', 'class="bar cbar"') : ''}${doors}<div class="hair c"></div>${q.html}</section>`;
}
// The "+N more" sheet: the shared Sheet, opened at half on a phone over the one backdrop (K3), each row still a door.
function moreSheet(d, w) {
  const { hidden } = quietC(d, w);
  return `<div class="scrim"></div><div class="sheet"><span class="grab"></span><p class="sh">More on this list</p>${hidden.map((h) => `<div class="srow">${h[0].replace(/class="chip c( grey)?"/, 'class="sdoor$1"')}${ic('right', 'sic')}</div>`).join('')}</div>`;
}
const C_STATES = STATES.filter((s) => ['full', 'status', 'new', 'fail'].includes(s.id));
function optionBoardC() {
  const say = { full: 'One header line (the number at body-large size, Send as a compact pill), a thin bar, the five counts on one line, then one quiet row that ends in “+N more”. Asking to join always shows.', status: 'The tapped count wears a ring and an ✕; the bar fades the rest; “6 of 34 shown · Clear” sits at the end of the counts line (on the next line only when the counts fill it).', new: 'One line, “No guests yet”, then the quiet row with All parts and the greyed per-guest supplier chip (never hidden).', fail: 'One line: what broke, that nothing changed, and Try again. No number, no bar, no zero.' };
  return C_STATES.map((s) => `<section class="st"><h3>${s.title}</h3><p class="say">${say[s.id]}</p>
    <div class="pair">${[320, 390].flatMap((w) => ['light', 'dark'].map((t) => fig(`C-${s.id}-${w}-${t}`, `${w} · ${t}`, phone(cardC(s.d, w), t, w, s.d)))).join('')}</div>
    <div class="dz">${fig(`C-${s.id}-1440-light`, '1440 · light', desk(cardC(s.d, 1440 - 256 - 64 + 32), 'light', s.d))}${fig(`C-${s.id}-1440-dark`, '1440 · dark', desk(cardC(s.d, 1440 - 256 - 64 + 32), 'dark', s.d))}</div>
  </section>`).join('') + `<section class="st"><h3>“+N more” opened</h3><p class="say">The shared Sheet at half height over the one backdrop (dims, blurs, locks the page). Each line is the same door as the chip it stands for; tapping the backdrop closes it and returns the page as it was.</p>
    <div class="pair">${['light', 'dark'].map((t) => fig(`C-more-390-${t}`, `390 · ${t}`, phone(cardC(BASE, 390), t, 390, BASE).replace(/<\/div>$/, `${moreSheet(BASE, 390)}</div>`))).join('')}</div></section>`;
}

// ── The shipped headline (PR #9001), drawn from guests-screen.tsx as it is on main, for "Now".
function nowCard(d) {
  const picked = d.pick?.kind === 'status' ? d.pick.key : null;
  const words = d.st.map(([k, n, w], i) => `${i ? '<span class="dotsep"> · </span>' : ''}<button class="nd" data-s="${k}" aria-pressed="${picked === k}"><b>${n}</b> ${w}</button>`).join('');
  return `<section class="now">
    <div class="hrow"><p class="hero"><b class="num">${d.total}</b><span class="hw">guests</span><span class="tip">${ic('info')}</span></p><a class="ab" href="#">${ic('share')}<span>Send ${d.send} invites</span></a></div>
    <div class="bar nbar" aria-hidden="true">${d.st.map(([k, n]) => `<i data-n="${k}" style="flex-basis:${((n / d.total) * 100).toFixed(2)}%"></i>`).join('')}</div>
    <div class="nwords">${words}</div>
    <span class="npart">All parts · ${d.parts}${ic('down')}</span>
    <p class="npax">Catering · <b>18</b> plates · Lights &amp; sounds · <b>18</b> plates</p>
    <p class="nwords">+1s · <b>3</b> named · <b>2</b> no name yet · <span class="nwait"><b>2</b> asking to join ›</span></p>
    ${picked ? `<p class="nshown">6 of 34 shown <span>× Clear</span></p>` : ''}
  </section>`;
}

// ── The page around the card: drawn faded, it does not change (the tool row above is out of scope).
// The live top row (#9001, seat plan 2a item 5): Guests | Seats · ☑ Select · Show & sort (its count when a filter is on:
// `guestsFilterApplied` — a status or a part counts, a supplier door does not) · ⚙. The thumb row holds only the search.
const sortRound = (n) => `<span class="rd sr">${ic('sliders')}${n ? `<i class="badge">${n}</i>` : ''}</span>`;
const applied = (d) => (d.pick?.kind === 'status' || d.pick?.kind === 'part' ? 1 : 0);
const ctxPhoneTop = (d) => `<div class="ctx shell"><span class="bk">${ic('back')}</span><b>Cale &amp; Ice</b><span class="av"></span></div>
<div class="ctx pinrow"><span class="seg"><span class="on">Guests</span><span>Seats</span></span><span class="rd">${ic('squarecheck')}</span>${sortRound(applied(d))}<span class="rd">${ic('gear')}</span></div>`;
const ctxPhoneList = `<div class="ctx list"><p class="sec">Family <span>· 8</span></p>${['Ana Reyes', 'Ben Cruz', 'Carla Santos'].map((n) => `<div class="row"><span class="ava"></span><span><b>${n}</b><i>coming · Reception</i></span></div>`).join('')}</div>
<div class="ctx thumb"><span class="sbx">${ic('search')}Search guests</span></div>`;
const phone = (inner, theme, w = 390, d = BASE) => `<div class="ph t-${theme}" style="width:${w}px">${ctxPhoneTop(d)}<div class="pad">${inner}</div>${ctxPhoneList}</div>`;
const desk = (inner, theme, d = BASE) => `<div class="dk t-${theme}">
  <aside class="ctx rail"><b class="wm">SETNAYAN</b>${['Home', 'Guests', 'Seats', 'Budget', 'Suppliers', 'Event Hub', 'Memories'].map((x) => `<span${x === 'Guests' ? ' class="on"' : ''}>${x}</span>`).join('')}</aside>
  <main class="dmain">
    <div class="ctx pinrow"><span class="seg"><span class="on">Guests</span><span>Seats</span></span><span class="sbx grow">${ic('search')}Search guests</span><span class="rd">${ic('squarecheck')}</span>${sortRound(applied(d))}<span class="rd">${ic('gear')}</span></div>
    ${inner}
    <div class="ctx dlist"><div><p class="sec">Family <span>· 8</span></p>${['Ana Reyes', 'Ben Cruz', 'Carla Santos', 'Dina Lopez'].map((n) => `<div class="row"><span class="ava"></span><span><b>${n}</b><i>coming · Reception</i></span></div>`).join('')}</div><div class="gcard"></div></div>
  </main></div>`;

const fig = (id, label, body) => `<figure class="fr" id="${id}"><figcaption>${label}</figcaption>${body}</figure>`;

function optionBoard(look) {
  return STATES.map((s) => `<section class="st"><h3>${s.title}</h3><p class="say">${s.say}</p>
    <div class="pair">${fig(`${look}-${s.id}-390-light`, '390 · light', phone(card(s.d, look), 'light', 390, s.d))}${fig(`${look}-${s.id}-390-dark`, '390 · dark', phone(card(s.d, look), 'dark', 390, s.d))}</div>
    <div class="dz">${fig(`${look}-${s.id}-1440-light`, '1440 · light', desk(card(s.d, look), 'light', s.d))}${fig(`${look}-${s.id}-1440-dark`, '1440 · dark', desk(card(s.d, look), 'dark', s.d))}</div>
  </section>`).join('') + (look === 'A' ? `<section class="st"><h3>K5 · the narrowest phone</h3><p class="say">At 320 the five counts still sit in one row; a long word takes two lines inside its own button. The quiet row wraps onto as many lines as it needs; nothing is cut off.</p><div class="pair">${STATES.map((s) => fig(`A-${s.id}-320-light`, `320 · light · ${s.title}`, phone(card(s.d, 'A'), 'light', 320, s.d))).join('')}</div><div class="pair" style="margin-top:16px">${fig('A-full-320-dark', '320 · dark · 1 · Full', phone(card(BASE, 'A'), 'dark', 320))}</div></section>` : '');
}

const nowBoard = `<section class="st"><h3>Now · what shipped in PR #9001 (live 12 Dec)</h3><p class="say">Drawn from <code>guests-screen.tsx</code> on main. Five loose lines of small grey words under the bar, the part button alone on its own line, “plates” for lights &amp; sounds, and two browns for “to invite” and “no reply”.</p>
  <div class="pair">${fig('now-full-390-light', 'Now · 390 · light', phone(nowCard(BASE), 'light'))}${fig('now-full-390-dark', 'Now · 390 · dark', phone(nowCard(BASE), 'dark'))}</div></section>
  <section class="st"><h3>Now · a status picked</h3><p class="say">The number and the word are underlined apart (two lines), and “6 of 34 shown × Clear” floats centred, away from what was tapped.</p>
  <div class="pair">${fig('now-status-390-light', 'Now · 390 · light', phone(nowCard({ ...BASE, pick: { kind: 'status', key: 'none' } }), 'light', 390, { pick: { kind: 'status' } }))}</div></section>`;

const notes = `
<section class="notes">
<h3>C · compact: the recommendation (12 Dec, after the owner’s “still taking up too much space”)</h3>
<p>C is A made small. <b>One header line:</b> “34 guests” at body size with ⓘ, and Send invites as a compact pill on the same line. <b>A thin bar</b> right under it. <b>The five counts on one line</b>, small and coloured, each still a 44 px press. <b>One quiet row:</b> All parts first, then the suppliers and +1s that fit, then Asking to join (always shown, it waits on you), then one “+N more” chip that opens a small sheet listing the rest, each still a door. Nothing scrolls sideways and no word is cut off.</p>
<p><b>Measured at 390</b> (card top edge to the first list heading): <b>A 307 px · C 155 px</b> in the full state. The card itself: A 285, C 133. With a status picked, C is 187 (the “6 of 34 shown · Clear” line takes the next line when the counts fill the first). At 320, C is 223: the counts still fit one line, the quiet row takes a second line for “+4 more”. A new event: 109. A failed read: 78. In the 390 frame the list’s first heading starts 263 px from the top of the page, under the top bar and the Guests row: the first third of an 844 px phone.</p>
<p>Every function and mapping of A stays in C: the same doors and keys, the ring and ✕, “N of 34 shown · Clear”, the greyed-never-hidden supplier chip (it is never put behind “+N more”, and neither is a “couldn’t read”), slate “no reply”, the contrast floors and the unit word per category.</p>
<h3>In plain words (A, the first round)</h3>
<p>The Guests headline becomes <b>one card</b>. Inside it, top to bottom: the number of guests and Send invites; the coloured bar; the counts as buttons sitting right under the bar, in the bar’s order and colours; a thin line; then <b>one quiet row</b> holding All parts, Asking to join, the per-guest suppliers and the +1s. When you tap something, it gets one ring and an ✕, and “N of 34 shown · Clear” appears right under it.</p>
<p><b>Before C, I recommended A (tiles).</b> The five counts always sit in one row of equal buttons under the bar, so they line up with it and never wrap into a ragged second line. B (pills) is lighter and closer to what shipped, but on a phone its five pills wrap into two uneven lines.</p>

<h3>The five fixes</h3>
<ol>
<li><b>Five loose lines → one card, three bands.</b> Number and Send · bar and counts · one quiet row. One hairline between them; nothing floats alone.</li>
<li><b>Double underline → one ring.</b> The picked count gets one ring in its own colour and an ✕ inside it. No underline. The bar fades the other parts, so the bar shows the pick too.</li>
<li><b>Two browns → amber and slate.</b> “To invite” stays amber (it is a job for you). “No reply” becomes the slate-blue of <code>--color-link</code>: waiting, not a job. Measured: they were 3.7 apart (the floor is 3); now 19.5 in light and 18.1 in dark. Contrast on the page: slate 7.8:1 light, 8.7:1 dark (floors 4.6 and 4.5). Every other status keeps its colour.</li>
<li><b>“3 plates” for lights &amp; sounds → the right word per service.</b> Food says plates, everything else says guests (see below).</li>
<li><b>“2 of 6 shown × Clear” floating centred → right under what you tapped,</b> left-aligned, inside the card. Under the counts for a status, under the quiet row for a part, a supplier or a +1 door.</li>
</ol>

<h3>The word per per-guest supplier, and where it comes from</h3>
<p>The data already carries it. <code>get_event_service_counts</code> returns each per-head service’s <code>category</code> (<code>event_vendors.category</code>), and <code>readBookedServices</code> reads that same call. The builder carries <code>category</code> through <code>BookedService</code> into <code>PaxListService</code> (<code>lib/guest-pax-filter.ts</code>) and adds one small word map beside it:</p>
<ul>
<li><code>catering</code>, <code>crew_meals</code> → <b>plate / plates</b></li>
<li>every other per-head service → <b>guest / guests</b></li>
</ul>
<p>“Guest” is the word the service card already uses for a per-head price (<code>perPaxUnit</code> in <code>lib/service-card-view-model.ts</code> says “/ guest”, and “meal” for crew meals). No new column. A supplier’s own typed <code>unit_word</code> belongs to per-unit cards only, so it is not used here.</p>

<h3>Every function and mapping kept</h3>
<ul>
<li>Each count is still the door to exactly those guests: the same <code>pickReply</code>, the same <code>data-reply-filter</code> keys (attending · toinvite · none · maybe · declined), the same Show keys.</li>
<li>One list (<code>headline</code>) still draws both the bar and the counts, so a status has one colour and one place. A count of none is left out of both.</li>
<li>“Can’t come” stays a quiet neutral, never red.</li>
<li>All parts stays the same <code>PickMenu</code>; each part still says how many it holds (<code>partChoices</code>). A picked part still makes the number, the bar and the counts that part’s.</li>
<li>The per-guest supplier doors stay (<code>data-pax-door</code>, counted inside the picked part). With none, the line shows greyed, never hidden: “Per-guest suppliers · none yet” (owner, 13 Nov). A refused read says “couldn’t read”.</li>
<li>The +1s doors (<code>data-plus-filter</code> named · unnamed), Asking to join (<code>data-requests-door</code>, still hidden while “Needs you” shows it) and Send invites (<code>/guests/send</code>, the whole list’s count) all stay.</li>
<li>The words stay: coming · to invite · no reply · maybe · can’t come.</li>
<li>“N of M shown · Clear” keeps its job and its <code>data-roster-shown</code> / <code>data-roster-clear-filter</code> anchors; only its place moves. A search’s “shown” line stays where it is today.</li>
</ul>

<h3>What it removes</h3>
<ul>
<li>The underline on a picked word (replaced by the ring).</li>
<li>The “ · ” dots between counts.</li>
<li>The second brown for “no reply”.</li>
<li>A +1s door whose count is zero (“0 named”), the same rule the statuses already follow (approved by the controller, 12 Dec: the greyed-never-hidden rule is only for the per-guest supplier line).</li>
<li>The centred “shown” line under the card.</li>
</ul>

<h3>Controls, by kind</h3>
<ul>
<li>Count tile: a filter door (toggle; again shows everyone). 44 px or taller. Press: Tap 100 to 0.97, back on Release 280.</li>
<li>Quiet row (wraps, never scrolls): All parts = <code>PickMenu</code> trigger (▾ opens the real list as a sheet on a phone). Supplier and +1s chips = filter doors. Asking to join = a link (›). Chips: 32 px paint inside a 44 px press, 8 px corners, hairline, no fill.</li>
<li>Send invites: <code>ActionButton</code> tone neutral, as shipped; the card adds no terracotta. Adding stays in the search at the thumb (search-add), as shipped.</li>
<li>✕ inside a picked door, and Clear: both clear that pick.</li>
</ul>

<h3>Motion (named from the standard)</h3>
<ul>
<li>Counts count up on load: Rise 700; on change: Quick 200.</li>
<li>Bar parts resize: Move 320, Settle (shipped).</li>
<li>Picking: ring and ✕ fade in Quick 200, Settle; the other bar parts fade to 25 % in Quick 200.</li>
<li>The “shown” line enters: Move 320, 8 px rise; leaves Tap 100.</li>
<li>Reduced motion: a 120 ms fade, no travel.</li>
</ul>

<h3>Phone, desktop, dark</h3>
<ul>
<li>390 and 320 phone: the card fills the column with 16 px gutters. The quiet row never scrolls sideways: it wraps onto as many lines as it needs, so nothing is cut off. The order is fixed: All parts · each per-guest supplier · +1s · Asking to join (controller, 12 Dec).</li>
<li>1440: the same card across the full Guests body (the page already uses the full width from 1024). The five counts get wider, never more of them.</li>
<li>Dark: the page is flat; this card is the screen’s top block, so it carries the tone glow (<code>--color-band-glow</code>) on the <code>--color-raised</code> card. No shadow, no white.</li>
</ul>

<h3>For the builder (Opus, from 13 Dec, after the owner’s OK)</h3>
<ul>
<li>Change in place: the <code>summary</code> block in <code>guests-screen.tsx</code> and the <code>.sum*</code> rules in <code>guests-screen.module.css</code>. Keep <code>headline</code>, <code>wordDoor</code>, <code>partChoices</code>, <code>data-roster-extra</code>, every <code>data-*</code> anchor.</li>
<li><code>--gs-c-none</code> becomes <code>rgb(var(--color-link))</code>. <code>lib/one-set-of-guest-words.test.ts</code> test 5 still holds (measured above); test 4’s selectors follow the new class names.</li>
<li>The unit word: <code>category</code> through <code>BookedService</code> → <code>PaxListService</code>, one map in <code>lib/</code>.</li>
<li>Not in this drawing: the tool row above the headline, and the oval 40×44 button (#8974).</li>
</ul>
</section>`;

const CSS = `
@font-face{font-family:"Hanken Grotesk";font-weight:400;src:url(../../apps/web/app/_fonts/hanken-grotesk/hanken-grotesk-400.woff2) format("woff2")}
@font-face{font-family:"Hanken Grotesk";font-weight:500;src:url(../../apps/web/app/_fonts/hanken-grotesk/hanken-grotesk-500.woff2) format("woff2")}
@font-face{font-family:"Hanken Grotesk";font-weight:600;src:url(../../apps/web/app/_fonts/hanken-grotesk/hanken-grotesk-600.woff2) format("woff2")}
@font-face{font-family:"Hanken Grotesk";font-weight:700;src:url(../../apps/web/app/_fonts/hanken-grotesk/hanken-grotesk-700.woff2) format("woff2")}
*{box-sizing:border-box;margin:0;padding:0}
html{-webkit-text-size-adjust:100%}
body{font-family:"Hanken Grotesk",system-ui,-apple-system,"Segoe UI",sans-serif;background:#efece6;color:#2c2a29;padding:16px;user-select:none;-webkit-user-select:none}
code{font-family:ui-monospace,Menlo,monospace;font-size:.88em;background:rgb(44 42 41/.06);padding:0 4px;border-radius:4px}
h1{font-size:22px;line-height:1.15;letter-spacing:-.01em}
.lede{font-size:14px;color:#6e6a62;margin:6px 0 14px;max-width:62ch}
.tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px}
.tabs label{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border-radius:999px;background:rgb(44 42 41/.06);font-size:14px;font-weight:600;cursor:pointer}
input[name=tab]{position:absolute;opacity:0;pointer-events:none}
.pane{display:none}
#t-c:checked~.tabs label[for=t-c],#t-a:checked~.tabs label[for=t-a],#t-b:checked~.tabs label[for=t-b],#t-now:checked~.tabs label[for=t-now],#t-notes:checked~.tabs label[for=t-notes]{background:#2c2a29;color:#fff}
#t-c:checked~#p-c,#t-a:checked~#p-a,#t-b:checked~#p-b,#t-now:checked~#p-now,#t-notes:checked~#p-notes{display:block}
.st{margin:0 0 28px}
.st h3{font-size:17px;margin:0 0 4px}
.say{font-size:14px;color:#55524b;max-width:70ch;margin-bottom:10px}
.pair{display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start}
.dz{display:flex;flex-direction:column;gap:16px;margin-top:16px;zoom:.42}
.dz figcaption{font-size:28px}
.fr figcaption{font-size:12px;color:#6e6a62;margin:0 0 6px;font-weight:600}
.notes{max-width:72ch;font-size:15px;line-height:1.5}
.notes h3{font-size:17px;margin:20px 0 6px}
.notes p,.notes li{margin:0 0 8px}
.notes ul,.notes ol{padding-left:22px}
.legend{font-size:13px;color:#6e6a62;margin:-6px 0 14px}

/* ── Tokens: the app's own values (globals.css), light and dark. */
.t-light{--page:247 245 244;--raised:255 255 255;--ink:44 42 41;--ink2:58 56 47;--ink3:110 106 98;--ok:43 116 74;--warn:150 90 0;--gild:169 131 75;--link:59 78 103;--mul:194 78 37;--glow:none}
.t-dark{--page:18 17 16;--raised:28 26 22;--ink:247 244 238;--ink2:210 204 193;--ink3:164 158 147;--ok:111 207 151;--warn:240 180 90;--gild:203 167 102;--link:157 178 206;--mul:238 132 86;
  --glow:radial-gradient(120% 95% at 88% -8%,rgb(238 132 86/.4) 0%,rgb(238 132 86/0) 58%),radial-gradient(90% 70% at -10% 110%,rgb(203 167 102/.16) 0%,rgb(203 167 102/0) 60%)}
.ph,.dk{--c-attending:rgb(var(--ok));--c-toinvite:rgb(var(--warn));--c-none:rgb(var(--link));--c-maybe:color-mix(in srgb,rgb(var(--gild)) 55%,rgb(var(--ink)));--c-declined:color-mix(in srgb,rgb(var(--ink)/.6) 80%,rgb(var(--ink)));
  --n-none:color-mix(in srgb,color-mix(in srgb,rgb(var(--warn)) 35%,rgb(var(--gild))) 82%,rgb(var(--ink)));
  --line:rgb(var(--ink)/.1);background:rgb(var(--page));color:rgb(var(--ink));font-variant-numeric:tabular-nums;overflow:hidden;border-radius:22px;position:relative}
.dk{width:1440px;border-radius:12px;display:flex;min-height:720px}
.ic{width:18px;height:18px;flex:0 0 auto}

/* ── Context (unchanged, drawn faded). */
.ctx{opacity:.45}
.shell{display:flex;align-items:center;gap:10px;height:52px;padding:0 16px;font-size:15px}
.shell .av{margin-left:auto;width:28px;height:28px;border-radius:50%;background:rgb(var(--ink)/.15)}
.pinrow{display:flex;align-items:center;gap:8px;height:52px;padding:0 16px}
.seg{display:inline-flex;padding:3px;border-radius:999px;background:rgb(var(--ink)/.06);font-size:14px;font-weight:600}
.seg span{padding:7px 14px;border-radius:999px}
.seg .on{background:rgb(var(--raised));box-shadow:0 0 0 1px var(--line)}
.pinrow .seg{margin-right:auto}
.pinrow{gap:6px}
.dk .pinrow .seg{margin-right:0}
.rd{display:inline-grid;place-items:center;width:40px;height:40px;border-radius:50%;background:rgb(var(--ink)/.06)}
.rd{width:44px;height:44px;flex:0 0 auto}
.sr{position:relative}
.badge{position:absolute;right:-4px;top:-4px;display:grid;place-items:center;min-width:20px;height:20px;padding:0 4px;border-radius:999px;background:rgb(var(--mul));color:rgb(var(--page));font-style:normal;font-size:11px;font-weight:600}
.sbx{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 14px;border-radius:999px;background:rgb(var(--ink)/.06);font-size:14px;color:rgb(var(--ink3))}
.list{padding:4px 16px 8px}
.sec{font-size:13px;font-weight:700;margin:6px 0 4px}
.sec span{font-weight:500;color:rgb(var(--ink3))}
.row{display:flex;align-items:center;gap:12px;height:56px;border-bottom:1px solid var(--line)}
.row span:last-child{display:flex;flex-direction:column;font-size:15px}
.row i{font-style:normal;font-size:12px;color:rgb(var(--ink3))}
.ava{width:40px;height:40px;border-radius:50%;background:rgb(var(--ink)/.12);flex:0 0 auto}
.thumb{display:flex;gap:8px;align-items:center;padding:10px 16px 18px}
.thumb .sbx{flex:1;height:44px}
.rail{width:256px;padding:20px 16px;display:flex;flex-direction:column;gap:4px;border-right:1px solid var(--line);font-size:15px}
.rail .wm{letter-spacing:.15em;font-weight:800;margin-bottom:16px}
.rail span{padding:10px 12px;border-radius:8px}
.rail .on{background:rgb(var(--ink)/.08);font-weight:600}
.dmain{flex:1;padding:8px 32px 32px;min-width:0}
.dmain .pinrow{padding:0;height:60px}
.dmain .grow{flex:1}
.dmain .sbx{margin:0 8px}
.dlist{display:grid;grid-template-columns:1fr 440px;gap:24px;margin-top:8px}
.gcard{border:1px solid var(--line);border-radius:12px;height:300px;background:rgb(var(--raised))}

/* ── THE CARD (in scope). */
.pad{padding:4px 16px 12px}
.hc{background:var(--glow),rgb(var(--raised));border:1px solid var(--line);border-radius:12px;padding:16px 16px 6px;display:flex;flex-direction:column}
.dk .hc{padding:20px 24px 10px;margin-top:4px}
.hrow{display:flex;align-items:center;gap:8px;min-height:44px}
.hero{display:flex;align-items:baseline;gap:6px;flex:1;min-width:0}
.num{font-size:30px;font-weight:700;line-height:1;letter-spacing:-.02em}
.h0{font-size:22px;font-weight:700;letter-spacing:-.01em}
.hw{font-size:15px;font-weight:500;color:rgb(var(--ink3))}
.tip{color:rgb(var(--ink3));align-self:center;display:inline-grid;place-items:center;width:28px;height:28px}
.tip .ic{width:16px;height:16px}
.ab{display:inline-flex;align-items:center;gap:6px;height:40px;padding:0 14px;border-radius:999px;background:rgb(var(--ink)/.06);color:rgb(var(--ink));font-size:14px;font-weight:600;text-decoration:none;flex:0 0 auto;white-space:nowrap}
.ab .ic{width:17px;height:17px}
.bar{display:flex;gap:2px;height:8px;border-radius:999px;overflow:hidden;background:var(--line);margin-top:12px}
.bar i{display:block;border-radius:999px;flex-grow:0;flex-shrink:0;transition:opacity 200ms cubic-bezier(.2,.8,.2,1)}
.bar i[data-s=attending]{background:var(--c-attending)}.bar i[data-s=toinvite]{background:var(--c-toinvite)}.bar i[data-s=none]{background:var(--c-none)}.bar i[data-s=maybe]{background:var(--c-maybe)}.bar i[data-s=declined]{background:var(--c-declined)}
.bar i[data-dim]{opacity:.25}

/* A · tiles: one row of equal doors under the bar, same order, same colours. */
.tiles{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));gap:2px;margin:6px -12px 0}
.dk .tiles{margin:8px -8px 0;gap:4px}
.tile{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:2px;min-height:56px;padding:6px 2px;border:0;border-radius:8px;background:transparent;font:inherit;color:inherit;cursor:pointer;text-align:center}
.tile b{font-size:19px;font-weight:700;line-height:1.1}
.tile span{font-size:12px;font-weight:600;line-height:1.15;letter-spacing:-.01em}
.dk .tile{min-height:64px}.dk .tile b{font-size:22px}.dk .tile span{font-size:13px}
.tile[aria-pressed=true]{box-shadow:inset 0 0 0 1.5px currentColor;background:color-mix(in srgb,currentColor 8%,transparent)}
.tx{position:absolute;top:4px;right:4px;width:13px;height:13px}
[data-s=attending]{color:var(--c-attending)}[data-s=toinvite]{color:var(--c-toinvite)}[data-s=none]{color:var(--c-none)}[data-s=maybe]{color:var(--c-maybe)}[data-s=declined]{color:var(--c-declined)}
.bar i[data-s]{color:inherit}

/* B · pills: the same doors, as coloured pills that flow. */
.pills{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
.pill{display:inline-flex;align-items:center;gap:4px;height:32px;margin:6px 0;padding:0 12px;border:0;border-radius:999px;font:inherit;font-size:13px;font-weight:600;cursor:pointer;background:color-mix(in srgb,currentColor 10%,transparent)}
.pill b{font-weight:700}
.pill[aria-pressed=true]{box-shadow:inset 0 0 0 1.5px currentColor}
.px{width:13px;height:13px;margin-left:2px}

/* The "shown" line: right under what was tapped. */
.strip{display:flex;align-items:center;gap:12px;min-height:36px;font-size:13px;color:rgb(var(--ink2))}
.strip b{color:rgb(var(--ink))}
.clr{display:inline-flex;align-items:center;gap:4px;color:rgb(var(--link));font-weight:600;text-decoration:none;padding:10px 0}
.clr .ic{width:14px;height:14px}
.hair{height:1px;background:var(--line);margin:8px -16px 0}
.dk .hair{margin:10px -24px 0}

/* The one quiet row. */
.chips{display:flex;flex-wrap:wrap;gap:0 6px;padding:10px 0 2px}
.dk .chips{padding:12px 0 4px}
.chip{display:inline-flex;align-items:center;gap:4px;height:32px;margin:0 0 6px;padding:0 10px;border:1px solid rgb(var(--ink)/.12);border-radius:8px;flex:0 0 auto;background:transparent;color:rgb(var(--ink2));font:inherit;font-size:13px;font-weight:500;text-decoration:none;white-space:nowrap;cursor:pointer}
.chip b{color:rgb(var(--ink));font-weight:700}
.chip .ic{width:15px;height:15px;color:rgb(var(--ink3))}
.chip.wait,.chip.wait b,.chip.wait .ic{color:rgb(var(--warn))}
.chip.grey{border-style:dashed;color:color-mix(in srgb,rgb(var(--ink)/.6) 80%,rgb(var(--ink)));opacity:.8}
.chip .cl{display:inline-flex;align-items:center;gap:3px;color:rgb(var(--link));font-weight:600;text-decoration:none;margin-left:6px}
.chip .cl .ic{color:currentColor;width:14px;height:14px}
.chip{max-width:100%}
.chip[aria-pressed=true]{border:1.5px solid rgb(var(--ink));background:rgb(var(--ink)/.07);padding:0 2px 0 10px;color:rgb(var(--ink))}
.cin{display:inline-flex;align-items:center;gap:4px;border:0;background:none;font:inherit;color:inherit;cursor:pointer}
.cx{display:inline-grid;place-items:center;width:26px;height:26px;color:rgb(var(--ink))}
.cx .ic{width:14px;height:14px;color:currentColor}

/* ── C · compact. */
.hc[data-look=C]{padding:2px 10px 0}
.dk .hc[data-look=C]{padding:6px 16px 2px}
.chead{display:flex;align-items:center;gap:8px;min-height:40px}
.chero{display:flex;align-items:baseline;gap:5px;flex:1;min-width:0;white-space:nowrap}
.chero b{font-size:17px;font-weight:700;letter-spacing:-.01em}
.chero span{font-size:15px;font-weight:500;color:rgb(var(--ink3))}
.chero .tip{align-self:center;width:24px;height:24px}
.ab.c{position:relative;height:32px;padding:0 12px;font-size:13px;gap:5px}
.ab.c::after{content:'';position:absolute;inset:-6px 0}
.ab.c .ic{width:15px;height:15px}
.cbar{height:6px;margin-top:0}
.ccount{display:flex;flex-wrap:wrap;align-items:center;column-gap:8px;padding:6px 0 2px}
.cd{position:relative;display:inline-flex;align-items:center;gap:3px;min-height:44px;margin:-6px 0;padding:0;border:0;background:none;font:inherit;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap}
.cd b{font-weight:800}
.cd[aria-pressed=true]{padding:0 6px;margin:-2px -2px;min-height:28px;height:28px;border-radius:999px;box-shadow:inset 0 0 0 1.5px currentColor;background:color-mix(in srgb,currentColor 9%,transparent);align-self:center}
.cdx{width:12px;height:12px;margin-left:1px}
.cshown{display:inline-flex;align-items:center;gap:8px;font-size:12px;color:rgb(var(--ink2));white-space:nowrap;min-height:44px;margin:-6px 0}
.cshown b{color:rgb(var(--ink))}
.cshown .clr{padding:0}
.hair.c{margin:0 -10px}
.dk .hair.c{margin:2px -16px 0}
.chips.c1{flex-wrap:nowrap;align-items:center;min-height:42px;padding:0;gap:6px}
.chips.c1.wrap{flex-wrap:wrap;row-gap:6px;padding:6px 0}
.dk .chips.c1{padding:0}
.chip.c{height:30px;margin:0;padding:0 9px;font-size:12px;flex:0 0 auto}
.chip.c .ic{width:14px;height:14px}
.chip.more{border-color:rgb(var(--ink)/.12);background:rgb(var(--ink)/.05);color:rgb(var(--ink));font-weight:600}
.cfail{display:flex;align-items:center;gap:10px;min-height:52px;font-size:13px;color:rgb(var(--ink2));padding:4px 0}
.cfail span{flex:1}
.cfail b{color:rgb(var(--ink));font-size:14px}
.scrim{position:absolute;inset:0;background:rgb(44 42 41/.42);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);z-index:5}
.t-dark .scrim{background:rgb(0 0 0/.55)}
.sheet{position:absolute;left:0;right:0;bottom:0;z-index:6;background:rgb(var(--raised));border-radius:22px 22px 0 0;padding:8px 16px 28px;box-shadow:0 -12px 40px rgb(0 0 0/.18)}
.grab{display:block;width:36px;height:4px;border-radius:999px;background:rgb(var(--ink)/.2);margin:0 auto 10px}
.sh{font-size:15px;font-weight:700;margin:0 0 4px}
.srow{display:flex;align-items:center;min-height:52px;border-top:1px solid var(--line)}
.sdoor{flex:1;display:flex;align-items:center;gap:4px;border:0;background:none;font:inherit;font-size:15px;color:rgb(var(--ink));text-align:left;padding:0}
.sdoor b{font-weight:700}
.sic{color:rgb(var(--ink3))}

/* Failed read. */
.fail{display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding:2px 0 12px}
.fh{font-size:17px;font-weight:700}
.fs{font-size:14px;color:rgb(var(--ink2));margin-bottom:8px}

/* Now (PR #9001), drawn from the shipped CSS. */
.now{display:flex;flex-direction:column;gap:9px;padding:6px 0 12px}
.nbar{height:6px;margin-top:0}
.nbar i[data-n=attending]{background:rgb(var(--ok))}.nbar i[data-n=toinvite]{background:rgb(var(--warn))}.nbar i[data-n=none]{background:var(--n-none)}.nbar i[data-n=maybe]{background:var(--c-maybe)}.nbar i[data-n=declined]{background:var(--c-declined)}
.nwords{display:flex;flex-wrap:wrap;align-items:center;column-gap:6px;font-size:13.5px;color:rgb(var(--ink)/.6)}
.nwords b{color:rgb(var(--ink));font-weight:600}
.nd{border:0;background:none;font:inherit;color:inherit;display:inline-flex;gap:4px;text-underline-offset:4px}
.nd[data-s=attending],.nd[data-s=attending] b{color:rgb(var(--ok))}.nd[data-s=toinvite],.nd[data-s=toinvite] b{color:rgb(var(--warn))}.nd[data-s=none],.nd[data-s=none] b{color:var(--n-none)}.nd[data-s=maybe],.nd[data-s=maybe] b{color:var(--c-maybe)}.nd[data-s=declined],.nd[data-s=declined] b{color:var(--c-declined)}
.nd[aria-pressed=true]{text-decoration:underline;text-decoration-thickness:2px}
.nd[aria-pressed=true] b{text-decoration:underline;text-decoration-thickness:2px}
.npart{display:inline-flex;align-self:flex-start;align-items:center;gap:4px;height:32px;padding:0 10px;margin-top:8px;border-radius:999px;background:rgb(var(--ink)/.06);font-size:13px;font-weight:600}
.npart .ic{width:14px;height:14px}
.npax{font-size:13px;color:color-mix(in srgb,rgb(var(--ink)/.6) 80%,rgb(var(--ink)))}
.nwait,.nwait b{color:rgb(var(--warn))}
.nshown{text-align:center;font-size:13px;color:rgb(var(--ink)/.6)}
.nshown span{color:rgb(var(--ink));font-weight:600;margin-left:6px}
`;

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Guests headline, one card · drawing · 12 Dec 2026</title>
<style>${CSS}</style></head>
<body>
<h1>Guests headline, one card</h1>
<p class="lede">Drawing only, 12 Dec 2026. Nothing here is built and nothing goes live today. Sample names and numbers. The faded parts around the card are the page as it ships (#9001: Guests | Seats · Select · Show &amp; sort · ⚙ on top, only the search at the thumb) and do not change.</p>
<input type="radio" name="tab" id="t-c" checked><input type="radio" name="tab" id="t-a"><input type="radio" name="tab" id="t-b"><input type="radio" name="tab" id="t-now"><input type="radio" name="tab" id="t-notes">
<nav class="tabs"><label for="t-c">C · compact (recommended)</label><label for="t-a">A · tiles</label><label for="t-b">B · pills</label><label for="t-now">Now</label><label for="t-notes">Notes</label></nav>
<div class="pane" id="p-c"><p class="legend">C: A made compact after the owner’s “still taking up too much space”. Same doors, same colours, about two thirds of the height.</p>${optionBoardC()}</div>
<div class="pane" id="p-a"><p class="legend">A: the counts are one row of equal buttons right under the bar, same order, same colours.</p>${optionBoard('A')}</div>
<div class="pane" id="p-b"><p class="legend">B: the same card, with the counts as coloured pills that flow and wrap.</p>${optionBoard('B')}</div>
<div class="pane" id="p-now">${nowBoard}</div>
<div class="pane" id="p-notes">${notes}</div>
</body></html>`;

writeFileSync(OUT, html);
console.log('wrote', OUT, html.length, 'bytes');
