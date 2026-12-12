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
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>',
  play: '<polygon points="6 3 20 12 6 21 6 3"/>',
  // 👥 Guests: lucide Users, the same icon Guests wears in the app's bottom bar.
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  // 📐 Plan (owner, 12 Dec: "a blueprint style icon"): a floor plan seen from above, its walls dividing it into
  //    rooms with open doorways, as a blueprint draws them (four tried at 17 px; this one still reads as a plan).
  blueprint: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 12h7v9"/><path d="M14 3v5"/><path d="M14 12h7"/>',
  fit: '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/>',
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

// ═══ C · THREE ROWS (owner, 12 Dec: "include the Guest Seats area also. if these can be compacted to a simple 2-3 row
// design that is still intuitive"). Everything from the Guests | Seats row down to the first heading is three rows:
//   1 · Guests 34 | Seats · ☑ Select · Show & sort (its count) · ⚙
//   2 · the thin bar, and the five counts on one line under it (each a 44 px door)
//   3 · one chip line: All parts ▾ · (Send N invites) · suppliers · +1s · Asking to join · +N more
// Live facts kept: at rest "Send N invites" and "Asking to join" sit in the Needs you block under the headline (they show
// on the headline only while a filter is on: `sendInNeedsYou`, `!needsYouOn`). The headline's ⓘ joins ⚙ › Help.
// Chip widths are estimated at 12 px Hanken (calibrated on rendered chips); the build measures the real row.
const textW = (t) => t.replace(/<[^>]+>/g, '').length * 5.3;
const filteredC = (d) => Boolean(d.pick);
function rowC3(d, w, extraLead = null) {
  const avail = w - 32;
  const gap = 6;
  const C = (html, est) => [html, est];
  const lead = [];
  const must = [];
  const opt = [];
  if (d.pick?.kind === 'part')
    lead.push(C(`<span class="chip c" aria-pressed="true"><button class="cin">${d.part} · <b>${fmt(d.total)}</b>${ic('down')}</button><a class="cx" href="#" aria-label="Back to all parts">${ic('x')}</a></span>`, textW(`${d.part} · ${d.total}`) + 66));
  else lead.push(C(`<button class="chip c">All parts · <b>${fmt(d.parts)}</b>${ic('down')}</button>`, textW(`All parts · ${d.parts}`) + 40));
  if (filteredC(d) && d.send > 0) opt.push(C(`<a class="chip c send" href="#">${ic('share')}Send <b>${fmt(d.send)}</b> invites</a>`, textW(`Send ${d.send} invites`) + 40));
  if (d.fail === 'pax') must.push(C(`<span class="chip c grey">Per-guest suppliers · couldn’t read<a class="cl" href="#">${ic('retry')}Try again</a></span>`, textW('Per-guest suppliers · couldn’t read Try again') + 44));
  else if (d.pax.length === 0) must.push(C(`<span class="chip c grey" aria-disabled="true">Per-guest suppliers · none yet</span>`, textW('Per-guest suppliers · none yet') + 22));
  else for (const p of d.pax) opt.push(C(`<button class="chip c">${p.name} · <b>${fmt(p.n)}</b> ${p.n === 1 ? p.unit[0] : p.unit[1]}</button>`, textW(`${p.name} · ${p.n} ${p.unit[1]}`) + 22));
  if (d.plus.named) opt.push(C(`<button class="chip c">+1s · <b>${fmt(d.plus.named)}</b> named</button>`, textW(`+1s · ${d.plus.named} named`) + 22));
  if (d.plus.unnamed) opt.push(C(`<button class="chip c">+1s · <b>${fmt(d.plus.unnamed)}</b> no name yet</button>`, textW(`+1s · ${d.plus.unnamed} no name yet`) + 22));
  const ask = filteredC(d) && d.asking > 0 ? C(`<a class="chip c wait" href="#"><b>${fmt(d.asking)}</b> asking to join${ic('right')}</a>`, textW(`${d.asking} asking to join`) + 40) : null;
  const more = (n) => C(`<button class="chip c more">+${n} more</button>`, textW(`+${n} more`) + 28);
  if (extraLead) lead.unshift(C(extraLead[0], extraLead[1]));
  const fixed = [...lead, ...must, ...(ask ? [ask] : [])];
  let used = fixed.reduce((a, it, i) => a + it[1] + (i ? gap : 0), 0);
  const wrap = used + (opt.length ? more(opt.length)[1] + gap : 0) > avail;
  const shown = [];
  for (let i = 0; !wrap && i < opt.length; i++) {
    const left = opt.length - i - 1;
    const need = opt[i][1] + gap + (left > 0 ? more(left)[1] + gap : 0);
    if (used + need <= avail) { shown.push(opt[i]); used += opt[i][1] + gap; } else break;
  }
  const hidden = opt.slice(shown.length);
  const row = [...lead, ...shown, ...must, ...(ask ? [ask] : []), ...(hidden.length ? [more(hidden.length)] : [])];
  return { html: `<div class="chips c3${wrap ? ' wrap' : ''}">${row.map((r) => r[0]).join('')}</div>`, hidden };
}
function blockC(d, w, desk = false) {
  const picked = d.pick?.kind === 'status' ? d.pick.key : null;
  const shownN = picked ? d.st.find((x) => x[0] === picked)[1] : d.total;
  // 📱 At 320 the toggle has room for "Guests 34" only: the "N of 34 shown" goes to the end of the counts, which take two
  // lines there anyway.
  const narrow = !desk && w <= 320;
  const tot = d.fail === 'all' ? '' : filteredC(d) && !narrow ? ` <b>${fmt(shownN)}</b><i> of ${fmt(BASE.total)}</i>` : ` <b>${fmt(d.total)}</b>`;
  const tail = filteredC(d) && narrow ? `<span class="cshown"><span><b>${fmt(shownN)}</b> of ${fmt(BASE.total)} shown</span></span>` : '';
  const r1 = `<div class="c-r1"><span class="seg c"><span class="on">Guests${tot}</span><span>Seats</span></span>${desk ? `<span class="sbx grow ctx">${ic('search')}Search guests</span>` : '<span class="grow"></span>'}<span class="rd">${ic('squarecheck')}</span>${sortRound(applied(d))}<span class="rd">${ic('gear')}</span></div>`;
  if (d.fail === 'all') return `<div class="cblk">${r1}<div class="cfail"><span><b>Couldn’t read your guest list.</b> Nothing was changed.</span><a class="ab c" href="#">${ic('retry')}<span>Try again</span></a></div></div>`;
  const r2 = d.total
    ? `<div class="c-r2">${bar(d).replace('class="bar"', 'class="bar cbar"')}<div class="ccount">${d.st.map(([k, n, w2]) => `<button class="cd" data-s="${k}" aria-pressed="${picked === k}"><b>${fmt(n)}</b> ${w2}${picked === k ? ic('x', 'cdx') : ''}</button>`).join('')}${tail}</div></div>`
    : `<div class="c-r2 c0"><b>No guests yet</b></div>`;
  const r3 = rowC3(d, desk ? 1440 - 256 - 64 + 32 : w);
  return `<div class="cblk">${r1}${r2}${r3.html}</div>`;
}
// What sits under the headline (unchanged, drawn faded): Needs you at rest (live: `needsYouOn`), else the list.
const needsYouCtx = `<div class="ctx nyou"><p class="nyh">Needs you</p><div class="nyf"><div class="nyr"><b>To invite <i>6</i></b><span>Send 6 invites</span></div><div class="nyr"><b>No reply <i>6</i></b><span>See all</span></div><div class="nyr"><b>Asking to join <i>2</i></b><span>See all</span></div></div></div>`;
const listCtx = `<div class="ctx list"><p class="sec">Family <span>· 8</span></p>${['Ana Reyes', 'Ben Cruz', 'Carla Santos'].map((n) => `<div class="row"><span class="ava"></span><span><b>${n}</b><i>coming · Reception</i></span></div>`).join('')}</div>`;
const underC = (d) => (!d.pick && d.total > 0 && !d.fail ? needsYouCtx : d.fail === 'all' ? '' : listCtx);
const phoneC = (d, theme, w, extra = '') => `<div class="ph t-${theme}${w <= 320 ? ' w320' : ''}" style="width:${w}px"><div class="ctx shell"><span class="bk">${ic('back')}</span><b>Cale &amp; Ice</b><span class="av"></span></div>${blockC(d, w)}${underC(d)}<div class="ctx thumb"><span class="sbx">${ic('search')}Search guests</span></div>${extra}</div>`;
const deskC = (d, theme) => `<div class="dk t-${theme}"><aside class="ctx rail"><b class="wm">SETNAYAN</b>${['Home', 'Guests', 'Seats', 'Budget', 'Suppliers', 'Event Hub', 'Memories'].map((x) => `<span${x === 'Guests' ? ' class="on"' : ''}>${x}</span>`).join('')}</aside><main class="dmain c">${blockC(d, 1440, true)}<div class="dlist ctx"><div>${underC(d).replace('ctx ', '')}</div><div class="gcard"></div></div></main></div>`;
// The "+N more" sheet: the shared Sheet at half height over the one backdrop (K3); each line is still a door.
function moreSheet(d, w) {
  const { hidden } = rowC3(d, w);
  return `<div class="scrim"></div><div class="sheet"><span class="grab"></span><p class="sh">More on this list</p>${hidden.map((h) => `<div class="srow">${h[0].replace(/class="chip c( send)?"/, 'class="sdoor"')}${ic('right', 'sic')}</div>`).join('')}</div>`;
}
const C_STATES = STATES.filter((s) => ['full', 'status', 'part', 'new', 'fail'].includes(s.id));
const C_SAY = {
  full: 'Three rows. 1: Guests 34 | Seats and the three rounds. 2: the bar, and the five counts on one line under it. 3: one chip line ending in “+N more”. Send invites and Asking to join sit in Needs you just below, as they do live today.',
  status: 'The tapped count wears a ring and an ✕ (the ✕ clears it); the bar fades the rest; the toggle says what is shown, “Guests 6 of 34” (at 320, where the toggle has no room, “6 of 34 shown” ends the counts line instead). Show &amp; sort shows its count. With a filter on, Send invites and Asking to join come up to row 3 (as live); what does not fit goes in “+N more”, Asking to join never does.',
  part: 'The part chip wears the ring and says “Reception · 26”; its ▾ opens the parts, its ✕ goes back to All parts. The toggle says “Guests 26 of 34”, and the counts are Reception’s.',
  new: 'Row 2 says “No guests yet”. Row 3 keeps All parts and the greyed per-guest supplier chip (never hidden).',
  fail: 'Row 1 drops its number. Row 2 says what broke, that nothing changed, and Try again. No number, no bar, no zero.',
};
function optionBoardC() {
  return C_STATES.map((s) => `<section class="st"><h3>${s.title}</h3><p class="say">${C_SAY[s.id]}</p>
    <div class="pair">${[320, 390].flatMap((w) => ['light', 'dark'].map((t) => fig(`C-${s.id}-${w}-${t}`, `${w} · ${t}`, phoneC(s.d, t, w)))).join('')}</div>
    <div class="dz">${fig(`C-${s.id}-1440-light`, '1440 · light', deskC(s.d, 'light'))}${fig(`C-${s.id}-1440-dark`, '1440 · dark', deskC(s.d, 'dark'))}</div>
  </section>`).join('') + `<section class="st"><h3>“+N more” opened (a status picked)</h3><p class="say">The shared Sheet at half height over the one backdrop (dims, blurs, locks the page). Each line is the same door as the chip it stands for; tapping the backdrop closes it and returns the page as it was.</p>
    <div class="pair">${['light', 'dark'].map((t) => { const d = STATES.find((x) => x.id === 'status').d; return fig(`C-more-390-${t}`, `390 · ${t}`, phoneC(d, t, 390, moreSheet(d, 390))); }).join('')}</div></section>`;
}
// ═══ D · EACH THING WHERE A FIRST-TIME HOST LOOKS (owner, 12 Dec: "show me the one where both guests and seats are
// intuitively place and the settings as well"). C's three rows, re-placed by job:
//   1 · the PAGE: Guests 34 | Seats as the page's main switch (two wide, equal halves), and ⚙ alone at the far right —
//       the page's settings, set apart from anything that filters;
//   2 · the bar and the five counts (as C);
//   3 · the chip line (as C);
//   thumb · the LIST's tools around the search: ☑ Select · Search guests · Show & sort (its count) — the house ThumbRow.
function blockD(d, w, desk = false) {
  const picked = d.pick?.kind === 'status' ? d.pick.key : null;
  const shownN = picked ? d.st.find((x) => x[0] === picked)[1] : d.total;
  const narrow = !desk && w <= 320;
  const tot = d.fail === 'all' ? '' : filteredC(d) && !narrow ? ` <b>${fmt(shownN)}</b><i> of ${fmt(BASE.total)}</i>` : ` <b>${fmt(d.total)}</b>`;
  const tail = filteredC(d) && narrow ? `<span class="cshown"><span><b>${fmt(shownN)}</b> of ${fmt(BASE.total)} shown</span></span>` : '';
  const sw = `<span class="dsw" role="tablist" aria-label="Guests or seats"><span class="on" role="tab" aria-selected="true">Guests${tot}</span><span role="tab" aria-selected="false">Seats</span></span>`;
  const gear = `<span class="dgear" title="Guests settings">${ic('gear')}</span>`;
  const r1 = desk
    ? `<div class="c-r1 d">${sw}<span class="sbx grow ctx">${ic('search')}Search guests</span><span class="rd">${ic('squarecheck')}</span>${sortRound(applied(d))}<span class="dsep"></span>${gear}</div>`
    : `<div class="c-r1 d">${sw}${gear}</div>`;
  if (d.fail === 'all') return `<div class="cblk">${r1}<div class="cfail"><span><b>Couldn’t read your guest list.</b> Nothing was changed.</span><a class="ab c" href="#">${ic('retry')}<span>Try again</span></a></div></div>`;
  const r2 = d.total
    ? `<div class="c-r2">${bar(d).replace('class="bar"', 'class="bar cbar"')}<div class="ccount">${d.st.map(([k, n, w2]) => `<button class="cd" data-s="${k}" aria-pressed="${picked === k}"><b>${fmt(n)}</b> ${w2}${picked === k ? ic('x', 'cdx') : ''}</button>`).join('')}${tail}</div></div>`
    : `<div class="c-r2 c0"><b>No guests yet</b></div>`;
  const r3 = rowC3(d, desk ? 1440 - 256 - 64 + 32 : w);
  return `<div class="cblk">${r1}${r2}${r3.html}</div>`;
}
const thumbD = (d) => `<div class="thumb dthumb${d.fail === 'all' ? ' dfail' : ''}"><span class="rd">${ic('squarecheck')}</span><span class="sbx ctx">${ic('search')}Search guests</span>${sortRound(applied(d))}</div>`;
const phoneD = (d, theme, w, extra = '') => `<div class="ph t-${theme}${w <= 320 ? ' w320' : ''}" style="width:${w}px"><div class="ctx shell"><span class="bk">${ic('back')}</span><b>Cale &amp; Ice</b><span class="av"></span></div>${blockD(d, w)}${underC(d)}${thumbD(d)}${extra}</div>`;
const deskD = (d, theme) => `<div class="dk t-${theme}"><aside class="ctx rail"><b class="wm">SETNAYAN</b>${['Home', 'Guests', 'Seats', 'Budget', 'Suppliers', 'Event Hub', 'Memories'].map((x) => `<span${x === 'Guests' ? ' class="on"' : ''}>${x}</span>`).join('')}</aside><main class="dmain c">${blockD(d, 1440, true)}<div class="dlist ctx"><div>${underC(d).replace('ctx ', '')}</div><div class="gcard"></div></div></main></div>`;
const D_SAY = {
  full: 'Top row is the PAGE: the Guests | Seats switch across the width (Guests carries the total), and ⚙ alone at the far right — the page’s settings, nowhere near a filter. Then the bar and the counts, then the chip line. The LIST’s tools sit at the thumb around the search: ☑ Select on the left, Show &amp; sort on the right.',
  status: 'The tapped count wears the ring and ✕; the switch says “Guests 6 of 34”; Show &amp; sort at the thumb shows its count. Send invites and Asking to join come up to the chip line while a filter is on; Asking to join never goes behind “+N more”.',
  part: 'The part chip wears the ring (“Reception · 26”, ▾ opens the parts, ✕ goes back to All parts); the switch says “Guests 26 of 34”; the counts are Reception’s.',
  new: 'The switch reads “Guests 0 | Seats”; row 2 says “No guests yet”; the chip line keeps All parts and the greyed per-guest supplier chip.',
  fail: 'The switch drops its number; row 2 says what broke, that nothing changed, and Try again. ☑ Select and Show &amp; sort grey out (aria-disabled): there is no list to act on. Search stays, as live.',
};
const D_STATES = STATES.filter((s) => ['full', 'status', 'part', 'new', 'fail'].includes(s.id));
function optionBoardD() {
  return D_STATES.map((s) => `<section class="st"><h3>${s.title}</h3><p class="say">${D_SAY[s.id]}</p>
    <div class="pair">${[390, 320].flatMap((w) => ['light', 'dark'].map((t) => fig(`D-${s.id}-${w}-${t}`, `${w} · ${t}`, phoneD(s.d, t, w)))).join('')}</div>
    <div class="dz">${fig(`D-${s.id}-1440-light`, '1440 · light', deskD(s.d, 'light'))}${fig(`D-${s.id}-1440-dark`, '1440 · dark', deskD(s.d, 'dark'))}</div>
  </section>`).join('') + `<section class="st"><h3>“+N more” opened (a status picked)</h3><p class="say">The shared Sheet at half height over the one backdrop; each line is still a door.</p>
    <div class="pair">${['light', 'dark'].map((t) => { const d = STATES.find((x) => x.id === 'status').d; return fig(`D-more-390-${t}`, `390 · ${t}`, phoneD(d, t, 390, moreSheet(d, 390))); }).join('')}</div></section>`;
}
// ═══ E · ONE SWITCH FOR THE PAGE: Guests · Room · Tables · 3D (owner, 12 Dec, correcting D: "i thought the Guests - Seats
// will be Guests, Room, Tables, 3D?"). His 10 Dec rows: "ONE SWITCH FOR THE SEAT PLAN: Room · Tables · People · 3D" and
// "SEATING HAPPENS IN THE GUESTS LIST" (People = seating in the Guests list). So People IS Guests, and the page's one switch
// is Guests · Room · Tables · 3D. Row 1 = the switch + ⚙ alone; under it, what the picked segment needs.
const E_SEGS = [['guests', 'Guests'], ['room', 'Room'], ['tables', 'Tables'], ['3d', '3D']];
function switchE(seg, d, w, desk) {
  const narrow = !desk && w <= 320;
  const picked = d && d.pick?.kind === 'status' ? d.pick.key : null;
  const shownN = picked ? d.st.find((x) => x[0] === picked)[1] : d ? d.total : 0;
  let gn = '';
  if (d && d.fail !== 'all') gn = filteredC(d) && seg === 'guests' && !narrow ? ` <b>${fmt(shownN)}</b><i> of ${fmt(BASE.total)}</i>` : ` <b>${fmt(d.total)}</b>`;
  return `<span class="esw" role="tablist" aria-label="Guests and seat plan">${E_SEGS.map(([k, l]) => `<span class="${k === seg ? 'on' : ''}" role="tab" aria-selected="${k === seg}">${l}${k === 'guests' ? gn : ''}</span>`).join('')}</span>`;
}
const gearE = (seg) => `<span class="dgear" title="${seg === 'guests' ? 'Guests settings' : 'Seat plan settings'}">${ic('gear')}</span>`;
function blockE(d, w, desk = false) {
  const picked = d.pick?.kind === 'status' ? d.pick.key : null;
  const shownN = picked ? d.st.find((x) => x[0] === picked)[1] : d.total;
  const narrow = !desk && w <= 320;
  const tail = filteredC(d) && narrow ? `<span class="cshown"><span><b>${fmt(shownN)}</b> of ${fmt(BASE.total)} shown</span></span>` : '';
  const sw = switchE('guests', d, w, desk);
  const r1 = desk
    ? `<div class="c-r1 d e">${sw}<span class="sbx grow ctx">${ic('search')}Search guests</span><span class="rd">${ic('squarecheck')}</span>${sortRound(applied(d))}<span class="dsep"></span>${gearE('guests')}</div>`
    : `<div class="c-r1 d e">${sw}${gearE('guests')}</div>`;
  if (d.fail === 'all') return `<div class="cblk">${r1}<div class="cfail"><span><b>Couldn’t read your guest list.</b> Nothing was changed.</span><a class="ab c" href="#">${ic('retry')}<span>Try again</span></a></div></div>`;
  const r2 = d.total
    ? `<div class="c-r2">${bar(d).replace('class="bar"', 'class="bar cbar"')}<div class="ccount">${d.st.map(([k, n, w2]) => `<button class="cd" data-s="${k}" aria-pressed="${picked === k}"><b>${fmt(n)}</b> ${w2}${picked === k ? ic('x', 'cdx') : ''}</button>`).join('')}${tail}</div></div>`
    : `<div class="c-r2 c0"><b>No guests yet</b></div>`;
  const r3 = rowC3(d, desk ? 1440 - 256 - 64 + 32 : w);
  return `<div class="cblk">${r1}${r2}${r3.html}</div>`;
}
const phoneE = (d, theme, w, extra = '') => `<div class="ph t-${theme}${w <= 320 ? ' w320' : ''}" style="width:${w}px"><div class="ctx shell"><span class="bk">${ic('back')}</span><b>Cale &amp; Ice</b><span class="av"></span></div>${blockE(d, w)}${underC(d)}${thumbD(d)}${extra}</div>`;
const deskE = (d, theme) => `<div class="dk t-${theme}"><aside class="ctx rail"><b class="wm">SETNAYAN</b>${['Home', 'Guests', 'Budget', 'Suppliers', 'Event Hub', 'Memories'].map((x) => `<span${x === 'Guests' ? ' class="on"' : ''}>${x}</span>`).join('')}</aside><main class="dmain c">${blockE(d, 1440, true)}<div class="dlist ctx"><div>${underC(d).replace('ctx ', '')}</div><div class="gcard"></div></div></main></div>`;

// The seat plan's segments. Everything below row 1 is the LIVE seat plan, re-seated: the status line (SeatPlanSteps'
// one line), the changes chip + Done (SeatPlanToolRounds' trailing), the tools on top (#8920 ruling 1: Find · fit − + ·
// Show · ＋), the 2D room or the 3D room. The plan's own ✕ retires (Guests on the same switch does its job, with the
// same Save · Discard · Keep editing question); its ⚙ becomes the one ⚙ at the end of row 1.
const E_SEAT = {
  room: { status: '<b>For the Reception</b> · Quezon Ballroom · 42.9 × 14.7 m · 6 parts', find: 'Search the room', add: 'The room', editing: false },
  tables: { status: '9 tables · 90 seats for 32', find: 'Search tables', add: 'Add a table', editing: true },
  '3d': { status: '<b>For the Reception</b> · 14 seated · 4 not seated · 9 tables', find: 'Search guests', add: null, editing: false },
};
const planE = (seg) => {
  const tables = [[22, 40], [38, 40], [54, 40], [70, 40], [22, 70], [38, 70], [54, 70], [70, 70], [86, 55]];
  const dots = tables.map(([x, y], i) => `<span class="etb${seg === 'tables' && i === 2 ? ' wait' : ''}${seg === 'room' ? ' faded' : ''}" style="left:${x}%;top:${y}%"></span>`).join('');
  return `<div class="eplan${seg === '3d' ? ' e3d' : ''}"><div class="eroom"><span class="estage${seg === 'room' ? ' picked' : ''}">Stage</span><span class="edance">Dance floor</span>${dots}<span class="edoor">Entrance</span></div></div>`;
};
function seatBlockE(seg, d, w, desk = false) {
  const s = E_SEAT[seg];
  const chip = s.editing ? `<span class="echg">3 changes</span>` : '';
  const chg = s.editing ? `<span class="ab main">${ic('check')}<span>Done</span></span>` : '';
  const tools = s.add
    ? `<div class="etools"><span class="rd" title="${s.find}">${ic('search')}</span><span class="grow1"></span><span class="ezoom"><span>${ic('fit')}</span><span>${ic('minus')}</span><span>${ic('plus')}</span></span>${sortRound(0)}<span class="rd" title="${s.add}">${ic('plus')}</span></div>`
    : `<div class="etools"><span class="sbx grow">${ic('search')}${s.find}</span></div>`;
  const sw = switchE(seg, d, w, desk);
  if (desk) return `<div class="cblk es"><div class="c-r1 d e">${sw}${chip}<span class="estl dk1">${s.status}</span>${chg}<span class="dsep"></span>${gearE(seg)}</div>${tools}</div>`;
  return `<div class="cblk es"><div class="c-r1 d e">${sw}${gearE(seg)}</div><div class="est">${chip}<span class="estl">${s.status}</span>${chg}</div>${tools}</div>`;
}
const phoneSeatE = (seg, theme, w, extra = '') => { const d = STATES.find((x) => x.id === 'full').d; return `<div class="ph t-${theme}${w <= 320 ? ' w320' : ''}" style="width:${w}px">${seatBlockE(seg, d, w)}${planE(seg)}${extra}</div>`; };
const deskSeatE = (seg, theme) => { const d = STATES.find((x) => x.id === 'full').d; return `<div class="dk t-${theme}"><aside class="ctx rail"><b class="wm">SETNAYAN</b>${['Home', 'Guests', 'Budget', 'Suppliers', 'Event Hub', 'Memories'].map((x) => `<span${x === 'Guests' ? ' class="on"' : ''}>${x}</span>`).join('')}</aside><main class="dmain c">${seatBlockE(seg, d, 1440, true)}<div class="eplan dkp${seg === '3d' ? ' e3d' : ''}">${planE(seg).replace(/^<div class="eplan[^"]*">/, '').replace(/<\/div>$/, '')}</div></main></div>`; };
const leaveE = `<div class="scrim"></div><div class="sheet"><span class="grab"></span><p class="sh lv">Save your 3 changes?</p><p class="lvl">You’re leaving the seat plan. Changes you don’t save are lost.</p><div class="lvb"><span class="ab danger">${ic('trash')}<span>Discard</span></span><span class="ab main">${ic('check')}<span>Save</span></span></div><span class="ab quiet wide">${ic('pencil')}<span>Keep editing</span></span></div>`;
const gearSheetE = `<div class="scrim"></div><div class="sheet gs"><span class="grab"></span><p class="sh lv">Seat plan settings</p>
<p class="gcap">Who sits together</p><div class="grow2 ctx">The role rules, as live</div><div class="glink">Seating priority &amp; who sits apart ›</div>
<p class="gcap">Seating policies</p><div class="grow2 ctx">As live</div>
<p class="gcap">What guests see</p><div class="grow2 ctx">The doors, the 3D plan facts, as live</div><div class="grow2">Accents…</div>
<p class="gcap">Share &amp; print</p><div class="grow2">Seat plan · A3 <i>In your colours · Blueprint</i></div><div class="grow2">Caterer meal counts</div><div class="grow2">Guest photos in the 3D walk <i>Own table only · All guests · No photos</i></div><div class="grow2">Walkthrough videos</div><div class="grow2">Publish &amp; print</div><div class="grow2">Entrance seating chart</div></div>`;
const E_SAY = {
  full: 'Row 1 is the page’s one switch, <b>Guests · Room · Tables · 3D</b>, as wide as it can be (Guests carries the count), and ⚙ alone at the far right. Rows 2–3 and the thumb row (☑ · Search · Show &amp; sort) belong to Guests only. Guests is also where people are seated (the People step, 10 Dec ruling).',
  status: 'The tapped count wears the ring and ✕; the switch says “Guests 6 of 34” (at 320, “6 of 34 shown” ends the counts line instead); Show &amp; sort shows its count.',
  part: 'The part chip wears the ring; the switch says “Guests 26 of 34”.',
  new: 'The switch reads “Guests 0 · Room · Tables · 3D”; row 2 says “No guests yet”.',
  fail: 'Guests drops its number; row 2 says what broke and Try again; ☑ and Show &amp; sort grey out, Search stays.',
};
const E_SEAT_SAY = {
  room: '<b>Room</b> (the 2D plan on the Room step). Row 2: the plan’s live one-line status. Row 3: the live tools on top (#8920): Search the room (an icon until tapped) · fit − + · Show · ＋ The room. The plan fills the rest; the app’s bars step away, as live. Not editing yet, so no Done.',
  tables: '<b>Tables</b>, editing. Row 2 takes the live “3 changes” chip (it opens the changes sheet) where the chapter words were, the step’s counts, and Done (the one main button) on the right; the chip’s seat is held from the first touch, as live, so nothing jumps, and the chapter words come back after Done. Search is an icon until tapped (house rule), which leaves the tools whole. The table with a waiting change wears the dashed ring.',
  '3d': '<b>3D</b>, for looking: only the search, as live. Done shows here only while 2D changes wait.',
  gear: 'Controller ruling (12 Dec): Share and print go inside ⚙, under the seat plan’s settings. The shared Sheet over the one backdrop. Its groups are the live ones in the live order: the plan’s ⚙ (Who sits together, Seating policies, What guests see), then the plan’s Share round’s menu (Share &amp; print). The greyed rows are drawn as “as live”: their insides do not change. The sheet scrolls for the rest of Share &amp; print (Guest photos in the 3D walk, Walkthrough videos, Publish &amp; print, Entrance seating chart).',
  leave: '<b>Guests tapped with 3 changes waiting.</b> The live question, unchanged: “Save your 3 changes?” · Discard · Save · Keep editing. This is what the plan’s ✕ asked; with Guests on the same switch, the ✕ retires.',
};
const E_STATES = STATES.filter((s) => ['full', 'status', 'part', 'new', 'fail'].includes(s.id));
function optionBoardE() {
  const guests = E_STATES.map((s) => `<section class="st"><h3>Guests · ${s.title}</h3><p class="say">${E_SAY[s.id]}</p>
    <div class="pair">${[390, 320].flatMap((w) => ['light', 'dark'].map((t) => fig(`E-${s.id}-${w}-${t}`, `${w} · ${t}`, phoneE(s.d, t, w)))).join('')}</div>
    <div class="dz">${fig(`E-${s.id}-1440-light`, '1440 · light', deskE(s.d, 'light'))}${fig(`E-${s.id}-1440-dark`, '1440 · dark', deskE(s.d, 'dark'))}</div>
  </section>`).join('');
  const seats = ['room', 'tables', '3d'].map((k) => `<section class="st"><h3>${k === '3d' ? '3D' : k[0].toUpperCase() + k.slice(1)}</h3><p class="say">${E_SEAT_SAY[k]}</p>
    <div class="pair">${[390, 320].flatMap((w) => ['light', 'dark'].map((t) => fig(`E-${k}-${w}-${t}`, `${w} · ${t}`, phoneSeatE(k, t, w)))).join('')}</div>
    <div class="dz">${fig(`E-${k}-1440-light`, '1440 · light', deskSeatE(k, 'light'))}${fig(`E-${k}-1440-dark`, '1440 · dark', deskSeatE(k, 'dark'))}</div>
  </section>`).join('');
  const leave = `<section class="st"><h3>Leaving the plan with changes</h3><p class="say">${E_SEAT_SAY.leave}</p><div class="pair">${['light', 'dark'].map((t) => fig(`E-leave-390-${t}`, `390 · ${t}`, phoneSeatE('tables', t, 390, leaveE))).join('')}</div></section>`;
  const gearB = `<section class="st"><h3>⚙ open on Tables</h3><p class="say">${E_SEAT_SAY.gear}</p><div class="pair">${['light', 'dark'].map((t) => fig(`E-gear-390-${t}`, `390 · ${t}`, phoneSeatE('tables', t, 390, gearSheetE))).join('')}</div></section>`;
  return guests + seats + leave + gearB;
}
// ═══ F · WHO and WHERE (controller's proposal, 12 Dec; owner: "draw F so I can compare"). After the owner's "since 3D is
// similar to viewing. the march was hidden inside settings. how do you simplify and unify the concepts inside guests":
//   row 1 · Guests 34 | Plan, and ⚙ alone (settings only, never a view);
//   Guests (who) · the headline as D/E, thumb ☑ · Search · Show & sort; List · Map · March are one "Show as" choice at
//                  the top of Show & sort (it extends the live Look row);
//   Plan (where) · opens in VIEW: a small 2D | 3D toggle on the plan, an Edit button; Edit shows Room · Tables, then the
//                  live tools, the changes chip and Done. A tapped table opens its people over the plan (2b, live).
function switchF(seg, d, w, desk) {
  const narrow = !desk && w <= 320;
  const picked = d && d.pick?.kind === 'status' ? d.pick.key : null;
  const shownN = picked ? d.st.find((x) => x[0] === picked)[1] : d ? d.total : 0;
  let gn = '';
  if (d && d.fail !== 'all') gn = filteredC(d) && seg === 'guests' && !narrow ? ` <b>${fmt(shownN)}</b><i> of ${fmt(BASE.total)}</i>` : ` <b>${fmt(d.total)}</b>`;
  return `<span class="dsw" role="tablist" aria-label="Guests or the plan"><span class="${seg === 'guests' ? 'on' : ''}" role="tab" aria-selected="${seg === 'guests'}">${ic('users')}Guests${gn}</span><span class="${seg === 'plan' ? 'on' : ''}" role="tab" aria-selected="${seg === 'plan'}">${ic('blueprint')}Plan</span></span>`;
}
const gearF = (seg) => `<span class="dgear" title="${seg === 'guests' ? 'Guests settings' : 'Seat plan settings'}">${ic('gear')}</span>`;
const marchChip = `<span class="chip c" aria-pressed="true"><button class="cin">Shown as March</button><a class="cx" href="#" aria-label="Back to the list">${ic('x')}</a></span>`;
function blockF(d, w, desk = false, look = 'list') {
  const picked = d.pick?.kind === 'status' ? d.pick.key : null;
  const shownN = picked ? d.st.find((x) => x[0] === picked)[1] : d.total;
  const narrow = !desk && w <= 320;
  const tail = filteredC(d) && narrow ? `<span class="cshown"><span><b>${fmt(shownN)}</b> of ${fmt(BASE.total)} shown</span></span>` : '';
  const sw = switchF('guests', d, w, desk);
  const r1 = desk
    ? `<div class="c-r1 d">${sw}<span class="sbx grow ctx">${ic('search')}Search guests</span><span class="rd">${ic('squarecheck')}</span>${sortRound(applied(d))}<span class="dsep"></span>${gearF('guests')}</div>`
    : `<div class="c-r1 d">${sw}${gearF('guests')}</div>`;
  if (d.fail === 'all') return `<div class="cblk">${r1}<div class="cfail"><span><b>Couldn’t read your guest list.</b> Nothing was changed.</span><a class="ab c" href="#">${ic('retry')}<span>Try again</span></a></div></div>`;
  const r2 = d.total
    ? `<div class="c-r2">${bar(d).replace('class="bar"', 'class="bar cbar"')}<div class="ccount">${d.st.map(([k, n, w2]) => `<button class="cd" data-s="${k}" aria-pressed="${picked === k}"><b>${fmt(n)}</b> ${w2}${picked === k ? ic('x', 'cdx') : ''}</button>`).join('')}${tail}</div></div>`
    : `<div class="c-r2 c0"><b>No guests yet</b></div>`;
  const r3 = rowC3(d, desk ? 1440 - 256 - 64 + 32 : w, look === 'march' ? [marchChip, textW('Shown as March') + 46] : null).html;
  return `<div class="cblk">${r1}${r2}${r3}</div>`;
}
// The March, as live (the shipped march maker, drawn whole), faded: its order and its own Preview.
const marchCtx = `<div class="fmarch"><div class="fmh"><b>The march</b><span class="ab">${ic('play')}<span>Preview</span></span></div><div class="ctx">${['Officiant', 'The groom with his parents', 'Principal sponsors · 6 pairs', 'Secondary sponsors · candle, veil, cord', 'Ring, coin and Bible bearers', 'Flower girls', 'The bride with her parents'].map((x, i) => `<div class="mrow"><i>${i + 1}</i><span>${x}</span></div>`).join('')}</div></div>`;
const phoneF = (d, theme, w, extra = '', look = 'list') => `<div class="ph t-${theme}${w <= 320 ? ' w320' : ''}${extra ? ' tall' : ''}" style="width:${w}px"><div class="ctx shell"><span class="bk">${ic('back')}</span><b>Cale &amp; Ice</b><span class="av"></span></div>${blockF(d, w, false, look)}${look === 'march' ? marchCtx : underC(d)}${extra ? listCtx : ''}${thumbD(d)}${extra}</div>`;
const railF = `<aside class="ctx rail"><b class="wm">SETNAYAN</b>${['Home', 'Guests', 'Budget', 'Suppliers', 'Event Hub', 'Memories'].map((x) => `<span${x === 'Guests' ? ' class="on"' : ''}>${x}</span>`).join('')}</aside>`;
const deskF = (d, theme, look = 'list') => `<div class="dk t-${theme}">${railF}<main class="dmain c">${blockF(d, 1440, true, look)}<div class="dlist ctx"><div>${look === 'march' ? marchCtx.replace('class="fmarch"', 'class="fmarch dkm"') : underC(d).replace('ctx ', '')}</div><div class="gcard"></div></div></main></div>`;

// The Show & sort sheet with "Show as" on top (the live sheet's own rows below it, unchanged).
const showAsSheet = (look = 'list', marchOk = true) => `<div class="scrim"></div><div class="sheet ss"><span class="grab"></span><p class="sh lv">Show &amp; sort</p>
<div class="ssrow top"><span class="ssn">Show as</span><span class="fpill big">${['list', 'map', ...(marchOk ? ['march'] : [])].map((k) => `<span class="${k === look ? 'on' : ''}">${k === 'list' ? 'List' : k === 'map' ? 'Map' : 'March'}</span>`).join('')}</span></div>
<p class="sstopic">Who you see</p>
<div class="ssrow"><span class="ssn">Show</span><span class="pick">Everyone · 34${ic('down')}</span></div>
<div class="ssrow"><span class="ssn">+1s</span><span class="pick">All guests${ic('down')}</span></div>
<p class="sstopic">How it is laid out</p>
<div class="ssrow"><span class="ssn">Group by</span><span class="pick">Family${ic('down')}</span></div>
<div class="ssrow"><span class="ssn">Sort</span><span class="pick">Importance${ic('down')}</span></div>
<div class="ssfoot"><span class="ab quiet">Clear all</span><span class="ab main grow1">Show 34 guests</span></div></div>`;

// ── The Plan. View: nothing moves by accident. Edit: Room · Tables, the live tools, the changes chip, Done.
const F_TABLES = [[22, 40, 8], [38, 40, 10], [54, 40, 6], [70, 40, 10], [22, 70, 9], [38, 70, 4], [54, 70, 10], [70, 70, 8], [86, 55, 0]];
const planF = (mode, desk = false) => {
  const view = mode !== 'edit';
  const dots = F_TABLES.map(([x, y, n], i) => `<span class="etb${mode === 'edit' && i === 2 ? ' wait' : ''}${mode === 'table' && i === 2 ? ' lit' : ''}" style="left:${x}%;top:${y}%">${view && mode !== '3d' ? `<i>${n}</i>` : ''}</span>`).join('');
  const tog = view ? `<span class="fsm"><span class="${mode === '3d' ? '' : 'on'}">2D</span><span class="${mode === '3d' ? 'on' : ''}">3D</span></span><a class="fnot fl" href="#">4 not seated${ic('right')}</a>` : '';
  const pan = mode === 'table' && !desk ? ' style="transform:translateY(-26%)"' : '';
  return `<div class="eplan fpl${mode === '3d' ? ' e3d' : ''}${desk ? ' dkp' : ''}">${tog}<div class="eroom"${pan}><span class="estage">Stage</span><span class="edance">Dance floor</span>${dots}<span class="edoor">Entrance</span></div></div>`;
};
function planBlockF(mode, d, w, desk = false) {
  const sw = switchF('plan', d, w, desk);
  const edit = mode === 'edit';
  const status = mode === '3d' ? '<b>For the Reception</b> · 28 seated · 9 tables' : '<b>For the Reception</b> · 9 tables · 90 seats';
  const editBtn = `<span class="ab">${ic('pencil')}<span>Edit</span></span>`;
  const steps = `<span class="fpill"><span>Room</span><span class="on">Tables</span></span>`;
  const chip = `<span class="echg">3 changes</span>`;
  const done = `<span class="ab main">${ic('check')}<span>Done</span></span>`;
  const tools = edit
    ? `<div class="etools"><span class="rd" title="Search tables">${ic('search')}</span><span class="grow1"></span><span class="ezoom"><span>${ic('fit')}</span><span>${ic('minus')}</span><span>${ic('plus')}</span></span>${sortRound(0)}<span class="rd" title="Add a table">${ic('plus')}</span></div>`
    : `<div class="etools"><span class="rd" title="${mode === '3d' ? 'Search guests' : 'Search tables and guests'}">${ic('search')}</span><span class="grow1"></span>${mode === '3d' ? '' : `<span class="ezoom"><span>${ic('fit')}</span><span>${ic('minus')}</span><span>${ic('plus')}</span></span>`}${sortRound(0)}</div>`;
  if (desk) {
    const mid = edit ? `${steps}${chip}<span class="estl dk1">9 tables · 90 seats for 32</span>${done}` : `<span class="estl dk1">${status}</span>${editBtn}`;
    return `<div class="cblk es"><div class="c-r1 d">${sw}${mid}<span class="dsep"></span>${gearF('plan')}</div>${tools}</div>`;
  }
  const r2 = edit ? `<div class="est">${steps}${chip}<span class="grow1"></span>${done}</div>` : `<div class="est"><span class="estl">${status}</span>${editBtn}</div>`;
  return `<div class="cblk es"><div class="c-r1 d">${sw}${gearF('plan')}</div>${r2}${tools}</div>`;
}
// 2b's open table, as live, over the plan: its chairs down two columns, the two pictures; an empty chair seats someone.
const CHAIRS = [['Ana Reyes', 0], ['Ben Cruz', '+1'], ['Carla Santos', 'meal'], ['Dina Lopez', 0], [null], ['Ed Tan', 0], ['Fe Cruz', 0], [null], [null], [null]];
const openTableF = (sheet = true) => `${sheet ? '<div class="scrim"></div>' : ''}<div class="${sheet ? 'sheet ot' : 'otpane'}">${sheet ? '<span class="grab"></span>' : ''}<div class="oth"><b>Table 3</b><span>6 of 10 seated</span><span class="dgear sm">${ic('x')}</span></div>
<div class="otc">${CHAIRS.map(([n, t], i) => `<div class="ch${n ? '' : ' empty'}"><i class="n">${i + 1}</i><span class="face"></span>${n ? `<span class="nm">${n}${t === '+1' ? ' <em>+1</em>' : ''}</span>` : `<a class="seatit" href="#">${ic('plus')}Seat<span class="lg"> a guest</span></a>`}</div>`).join('')}</div>
<div class="otp ctx"><span>Guests’ map</span><span>See it in 3D</span></div></div>`;
const phonePlanF = (mode, theme, w, extra = '') => { const d = STATES.find((x) => x.id === 'full').d; return `<div class="ph t-${theme}${w <= 320 ? ' w320' : ''} tall" style="width:${w}px">${planBlockF(mode === 'table' ? 'view' : mode, d, w)}${planF(mode)}${mode === 'table' ? openTableF() : ''}${extra}</div>`; };
const deskPlanF = (mode, theme) => { const d = STATES.find((x) => x.id === 'full').d; return `<div class="dk t-${theme}">${railF}<main class="dmain c">${planBlockF(mode === 'table' ? 'view' : mode, d, 1440, true)}${mode === 'table' ? `<div class="dkt">${planF('table', true)}${openTableF(false)}</div>` : planF(mode, true)}</main></div>`; };

const F_SAY = {
  full: 'Row 1 is the page: <b>Guests 34 | Plan</b>, two halves (who, and where), and ⚙ alone at the far right. ⚙ holds settings only, never a view. Rows 2–3 and the thumb row (☑ · Search · Show &amp; sort) are D/E’s, unchanged. Seating still happens here, in the list (the table bar, as live).',
  showas: '<b>Show &amp; sort, opened from the thumb.</b> New at its top: <b>Show as: List · Map · March</b>, one choice for three ways of looking at the same people. It extends the live “Look: List · Map” row (which sat under “How it is laid out”) and moves it to the top; March appears only where the event prints a march, as live (<code>guestsViews</code>). The rest of the sheet is the live one, unchanged.',
  march: '<b>Guests shown as March.</b> The same headline, the same counts and filters; under it the shipped March, whole, with its own Preview. The chip line starts with a ringed <b>“Shown as March ✕”</b>: ✕ goes back to the List (so March has a way back without opening ⚙ or the sheet). Map shows the same way.',
  view: '<b>The Plan, in view.</b> Nothing can move by accident: no ＋, no dragging. Row 2: the plan’s live one-line status and <b>Edit</b>; under it the ruled door <b>“4 not seated ›”</b> (Guests narrowed by <code>noseat</code>). Row 3: search (an icon until tapped) · fit − + · Show. The small <b>2D | 3D</b> sits on the plan itself, because 3D is a way of looking, not a place. Each table shows how many sit there; tap one to open it.',
  '3d': '<b>The Plan in 3D.</b> The same toggle, flipped. Only search and Show, as live; fit − + leave (you walk the 3D room). The status says who is seated.',
  edit: '<b>Edit.</b> Row 2 becomes the small <b>Room · Tables</b> choice (so walls never shift while you place tables, the reason for the 2 Dec steps), the live “3 changes” chip and <b>Done</b>, the one main button. Row 3 is the live tools (#8920): search · fit − + · Show · ＋ Add a table (“＋ The room” on Room). The 2D | 3D toggle steps away while editing: edits are 2D. Edit opens on the first step not done, else Tables.',
  table: '<b>A table tapped</b> (in view or edit): 2b’s open table, as live, over the plan at half height. Its chairs down two columns, a +1 tag, a meal mark; then the two pictures (the guests’ map, See it in 3D). The table is lit on the plan behind. <b>The delta:</b> an empty chair says “＋ Seat a guest”, which opens the same picker as the list’s table bar; the seat is a waiting change, so the changes chip and Done appear on row 2, as when seating in the list.',
};
const F_STATES = STATES.filter((s) => ['full', 'status', 'part', 'new', 'fail'].includes(s.id));
const F_GUEST_SAY = {
  status: 'A status picked: the ring and ✕ on the count; the switch says “Guests 6 of 34” (at 320, “6 of 34 shown” ends the counts line).',
  part: 'A part picked: the part chip wears the ring; the switch says “Guests 26 of 34”.',
  new: 'A new event: “Guests 0 | Plan”, and “No guests yet”.',
  fail: 'A failed read: Guests drops its number, row 2 says what broke with Try again, ☑ and Show &amp; sort grey out.',
};
function optionBoardF() {
  const full = STATES.find((x) => x.id === 'full').d;
  const sec = (id, title, say, mk, desk) => `<section class="st"><h3>${title}</h3><p class="say">${say}</p>
    <div class="pair">${[390, 320].flatMap((w) => ['light', 'dark'].map((t) => fig(`F-${id}-${w}-${t}`, `${w} · ${t}`, mk(t, w)))).join('')}</div>
    ${desk ? `<div class="dz">${fig(`F-${id}-1440-light`, '1440 · light', desk('light'))}${fig(`F-${id}-1440-dark`, '1440 · dark', desk('dark'))}</div>` : ''}
  </section>`;
  return [
    sec('full', '1 · Guests, full', F_SAY.full, (t, w) => phoneF(full, t, w), (t) => deskF(full, t)),
    sec('showas', '2 · Show &amp; sort open: “Show as”', F_SAY.showas, (t, w) => phoneF(full, t, w, showAsSheet('list')), null),
    sec('march', '3 · Guests shown as March', F_SAY.march, (t, w) => phoneF(full, t, w, '', 'march'), (t) => deskF(full, t, 'march')),
    sec('view', '4 · Plan, view, 2D', F_SAY.view, (t, w) => phonePlanF('view', t, w), (t) => deskPlanF('view', t)),
    sec('3d', '5 · Plan, view, 3D', F_SAY['3d'], (t, w) => phonePlanF('3d', t, w), (t) => deskPlanF('3d', t)),
    sec('edit', '6 · Plan, editing', F_SAY.edit, (t, w) => phonePlanF('edit', t, w), (t) => deskPlanF('edit', t)),
    sec('table', '7 · A table tapped on the Plan', F_SAY.table, (t, w) => phonePlanF('table', t, w), (t) => deskPlanF('table', t)),
    ...F_STATES.filter((s) => s.id !== 'full').map((s) => sec(`g-${s.id}`, `Guests · ${s.title}`, F_GUEST_SAY[s.id], (t, w) => phoneF(s.d, t, w), (t) => deskF(s.d, t))),
  ].join('');
}
function nowCard(d) {
  // Live #9001 at rest: Send and Asking to join are in Needs you (`sendInNeedsYou`, `!needsYouOn`); with a filter on they
  // come up to the headline. Sizes are the shipped CSS (`.sum` gap 9 · padding 6 0 12; `.sumDoor` 44 press, -10 margin;
  // the PickMenu trigger 40; `.summary` margin 4 0 10).
  const picked = d.pick?.kind === 'status' ? d.pick.key : null;
  const on = Boolean(d.pick);
  const words = d.st.map(([k, n, w], i) => `${i ? '<span class="dotsep"> · </span>' : ''}<button class="nd" data-s="${k}" aria-pressed="${picked === k}"><b>${n}</b> ${w}</button>`).join('');
  return `<section class="now">
    <div class="hrow nrow"><p class="hero"><b class="num">${d.total}</b><span class="hw">guests</span><span class="tip">${ic('info')}</span></p>${on ? `<a class="ab" href="#">${ic('share')}<span>Send ${d.send} invites</span></a>` : ''}</div>
    <div class="bar nbar" aria-hidden="true">${d.st.map(([k, n]) => `<i data-n="${k}" style="flex-basis:${((n / d.total) * 100).toFixed(2)}%"></i>`).join('')}</div>
    <div class="nwords">${words}</div>
    <span class="npart">All parts · ${d.parts}${ic('down')}</span>
    <p class="npax">Catering · <b>18</b> plates · Lights &amp; sounds · <b>18</b> plates</p>
    <p class="nwords">+1s · <button class="nd"><b>3</b> named</button> · <button class="nd"><b>2</b> no name yet</button>${on ? ' · <span class="nwait"><b>2</b> asking to join ›</span>' : ''}</p>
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

const phoneNow = (d, theme) => `<div class="ph t-${theme}" style="width:390px">${ctxPhoneTop(d)}<div class="pad nowpad">${nowCard(d)}</div>${d.pick ? listCtx : needsYouCtx}<div class="ctx thumb"><span class="sbx">${ic('search')}Search guests</span></div></div>`;
const nowBoard = `<section class="st"><h3>Now · what shipped in PR #9001 (live 12 Dec)</h3><p class="say">Drawn from <code>guests-screen.tsx</code> on main. Five loose lines of small grey words under the bar, the part button alone on its own line, “plates” for lights &amp; sounds, and two browns for “to invite” and “no reply”.</p>
  <div class="pair">${fig('now-full-390-light', 'Now · 390 · light', phoneNow(BASE, 'light'))}${fig('now-full-390-dark', 'Now · 390 · dark', phoneNow(BASE, 'dark'))}</div></section>
  <section class="st"><h3>Now · a status picked</h3><p class="say">The number and the word are underlined apart (two lines), and “6 of 34 shown × Clear” floats centred, away from what was tapped.</p>
  <div class="pair">${fig('now-status-390-light', 'Now · 390 · light', phoneNow({ ...BASE, pick: { kind: 'status', key: 'none' } }, 'light'))}</div></section>`;

const notes = `
<section class="notes">
<h3>F · Guests | Plan: who and where (12 Dec, round 6) · <b>owner to choose between E and F</b></h3>
<p>The owner, after E: “since 3D is similar to viewing. the march was hidden inside settings. how do you simplify and unify the concepts inside guests.” F is the controller’s answer, drawn so the owner can compare (“draw F so I can compare”). E stays as it was.</p>
<ol>
<li><b>Row 1:</b> <b>Guests 34 | Plan</b>, two equal halves (who, and where), each with its icon (owner, 12 Dec): Guests wears the people icon it has in the bottom bar (lucide <code>Users</code>), and Plan a floor plan drawn like a blueprint (walls and open doorways). ⚙ stands alone at the far right. ⚙ holds settings only, never a view. On Guests it is the Guests settings (parts, sides, replies, how guests get in); on the Plan it is the seat plan’s (Who sits together, Seating policies, What guests see, Share &amp; print, as drawn open in E).</li>
<li><b>Guests (who):</b> the headline as in D and E, and the thumb row ☑ · Search · Show &amp; sort. Seating still happens here, in the list (the table bar, as live).</li>
<li><b>List, Map and March are one choice</b>: “Show as: List · Map · March” at the top of Show &amp; sort. It extends the live “Look: List · Map” row and moves it to the top of the sheet. March is offered only where the event prints a march, as live. While Map or March shows, the chip line starts with a ringed “Shown as March ✕” (or Map), and ✕ goes back to the List.</li>
<li><b>Plan (where) opens in view</b>, where nothing can move by accident: no ＋ and no dragging. Row 2 is the live one-line status plus <b>Edit</b>. Row 3 holds search (an icon until tapped) · fit − + · Show. On the plan itself sit a small <b>2D | 3D</b> toggle (3D is a way of looking, not a place) and the ruled door <b>“4 not seated ›”</b> (Guests narrowed by <code>noseat</code>). Each table shows how many sit there.</li>
<li><b>Edit</b> turns row 2 into the small <b>Room · Tables</b> choice (walls never shift while you place tables, which is the reason for the 2 Dec steps), the live changes chip and <b>Done</b>. Row 3 gains ＋ (“Add a table”, or “The room” on Room). The 2D | 3D toggle steps away while editing, because edits are 2D. Edit opens on the first step not done, otherwise Tables (E’s ruling 1 carries over).</li>
<li><b>Tap a table</b>, in view or in edit, and 2b’s open table opens over the plan, as live (a half-height sheet on a phone, the side pane on desktop). <b>The one delta:</b> an empty chair reads “＋ Seat a guest” and opens the same picker as the list’s table bar. The seat becomes a waiting change, just like seating in the list, so the changes chip and Done appear on row 2. At 320 it reads “＋ Seat”.</li>
</ol>
<p><b>Measured:</b> Guests is the same height as D and E. Its first heading sits 207 px from the page top at 390 (217 with a filter on), and 239 / 283 at 320. No row runs past the 16 px gutter at 320 or 390 in any F frame. At 320 the March chip line takes two lines, and the Plan’s status line ends in “…”, as live.</p>
<h3>F · where March moves (what the build changes)</h3>
<ul>
<li><code>openMarch</code> and <code>OpenMarchContext</code> (<code>guests-screen.tsx</code>): the provider around the Guests ⚙ rows goes. March becomes the third option of the sheet’s “Show as” row, through the same <code>pickView('march')</code>. Only the Show &amp; sort sheet closes first, not ⚙.</li>
<li><code>useOpenMarch</code> in <code>guest-setup-rows.tsx</code> (“Plan the day” at the top of Guests ⚙) is removed.</li>
<li><code>lib/menu-settings.ts</code>: the Guests ⚙ line “March, how guests get in, replies.” retires. <code>GUESTS_SHEET_NO_MARCH</code>’s line, “How guests get in, replies.”, becomes the line for every event, so the two fold into one.</li>
<li>The <code>look</code> prop of <code>GuestsFilterSheet</code> goes from <code>'list' | 'map'</code> to <code>'list' | 'map' | 'march'</code>, named “Show as”, and moves above “Who you see”. <code>FILTER_SHEET_TOPICS</code> and <code>the-filter-sheet-only-filters.test.ts</code> follow, and so does the <code>LOOK_LINE</code> / <code>LOOK_ABOUT</code> wording. The Map’s own round lists “Show as” with March too.</li>
<li>The top row’s <code>GUESTS_TOPS</code> goes from guests · seats · march to <b>guests · plan</b>. The “Guests · March” state of the row retires. The word changes from Seats to Plan, but the address stays <code>gview=seats</code>. <code>the-top-row-is-guests-and-seats.test.ts</code> follows.</li>
<li>The seat plan’s own switch (Room · Tables · People · 3D) splits up. People is Guests. 3D is the toggle on the plan. Room and Tables are the Edit choice.</li>
</ul>
<h3>F · old links: every one still lands</h3>
<ul>
<li>The bare page and <code>?gview=list</code> → Guests, as List. <code>?gview=map</code> → Guests, as Map. <code>?gview=march</code>, the retired <code>?gview=walk</code> and <code>/launch?tool=details&amp;item=march</code> → Guests, as March.</li>
<li>A plain <code>?gview=seats</code> → the Plan in view, 2D, when the room and the tables are both done. Otherwise it opens straight into Edit on the first step not done (<code>openingStep</code>: Room, then Tables). In F this replaces E’s ruling 1 (“opens Tables”), because the Plan now has a view.</li>
<li><code>seat=3d</code> and <code>/plan3d</code> → the Plan in view, 3D. <code>seat=map</code> and <code>/studio/indoor-blueprint</code> → the Plan in view, 2D. <code>seat=list</code> and <code>/seating?view=list</code> → Guests, as List. <code>/seating</code> and <code>/launch?tool=details&amp;item=seating</code> → the Plan, by the plain rule above.</li>
<li>E’s new <code>seat=room</code> and <code>seat=tables</code> → the Plan in Edit on Room or on Tables. F needs no other new address.</li>
</ul>
<p><b>Open for the owner:</b> the word on the switch, “Plan” (the controller’s) or “Seats” (today’s). The address does not change either way.</p>
</section>
<section class="notes">
<h3>E · Guests · Room · Tables · 3D (12 Dec, round 5) · <b>owner to choose between E and F</b></h3>
<p>The owner, correcting D, verbatim: “i thought the Guests - Seats will be Guests, Room, Tables, 3D?” This follows his two 10 Dec rows: “ONE SWITCH FOR THE SEAT PLAN: Room · Tables · People · 3D” and “SEATING HAPPENS IN THE GUESTS LIST”, where People is seating in the Guests list. So People and Guests are one segment, and the page has one switch. There is no separate Seats segment any more.</p>
<ol>
<li><b>Row 1, on every segment:</b> Guests · Room · Tables · 3D, as wide as it can be, with the white thumb and no ✓ ticks (the house <code>PillSelector</code>, as the live seat-plan switch). Guests carries its count: “Guests 34”, or “Guests 6 of 34” while the list is filtered. ⚙ stands alone at the far right as the page’s settings.</li>
<li><b>Guests:</b> rows 2–3 (the bar with the counts, and the chip line) and the thumb row (☑ · Search guests · Show &amp; sort), as in D. They show on Guests only. Seating happens here, as the 10 Dec ruling built it.</li>
<li><b>Room and Tables</b> (the 2D plan on that step): row 2 is the plan’s live one-line status (“For the Reception · …”). Row 3 is the live tools on top (#8920 ruling 1): search (an icon until tapped) · fit − + · Show · ＋ (“The room” on Room, “Add a table” on Tables). The plan fills the rest, and the app’s bars step away, as live (<code>useChromeAway</code>).</li>
<li><b>3D</b> is for looking: only the search, as live. Done shows there only while 2D changes wait.</li>
</ol>
<p><b>At 320</b> the four segments fit with the count (“Guests 34”). While a filter is on, the count leaves the switch and “6 of 34 shown” ends the counts line, as in C. No segment word is cut. Measured: no row scrolls sideways at 320 or 390. Guests has the same height as D: its first heading is 207 px from the page top at 390.</p>
<h3>Controller rulings on E’s four questions (12 Dec)</h3>
<p>The controller decides look and navigation; the owner still approves E as a whole.</p>
<ol>
<li><b>A plain Seats link</b> (<code>?gview=seats</code>, no <code>seat=</code>) with the room and the tables both done <b>opens Tables</b>. With the room not set it opens Room; with no tables, Tables. (<code>openingStep</code> changes its last answer from People to Tables.)</li>
<li><b>“N not seated” stays a door.</b> It opens Guests narrowed to who is not seated, through the existing <code>noseat</code> Show key (<code>ReplyFilter</code> in <code>lib/guest-roster-view.ts</code>). It lives in the 3D status line and, on Guests, wherever the seated count shows.</li>
<li><b>Share and print go inside ⚙</b>, under that segment’s settings, as their own last group. Drawn open once on Tables (the “⚙ open on Tables” frames).</li>
<li><b>New addresses:</b> <code>?gview=seats&amp;seat=room</code> opens Room and <code>?gview=seats&amp;seat=tables</code> opens Tables. Every old address keeps landing as listed below (<code>seat=list</code> → Guests, <code>seat=3d</code> → 3D, <code>seat=map</code> → Tables, the bare Seats link → the first step not done, Tables when both are done). <code>SEAT_VIEWS</code> gains <code>room</code> and <code>tables</code>; <code>guestsViewHref</code> carries them.</li>
</ol>
<h3>Where today’s pieces go</h3>
<ul>
<li><b>Today’s Seats segment</b> (Guests | Seats in the top row): gone. Its three looks become segments of the one switch: Room, Tables, 3D. Its People look is the Guests segment itself.</li>
<li><b>The seat plan’s own switch</b> (Room · Tables · People · 3D, under the top row): gone. It <i>is</i> row 1 now, so the plan gains a row of height.</li>
<li><b>The plan’s ✕</b> (“out of the seat plan to the Guests look used last; with changes it asks first”): retires. Guests sits on the same switch and does the same job, with the same live question (<code>LeaveAskSheet</code>: “Save your 3 changes?” · Discard · Save · Keep editing). Moving between Room, Tables and 3D does not ask, because it is the same plan.</li>
<li><b>The changes chip and Done:</b> to row 2 of Room and Tables. The chip takes the chapter words’ place while editing, and they come back after Done. Done is the one main button on the right. The chip’s seat is held from the first touch, as live, so nothing jumps. On desktop they sit in row 1 after the switch.</li>
<li><b>The plan’s ⚙</b> (who sits together, what guests see): becomes the one ⚙ at the end of row 1 on Room, Tables and 3D. On Guests that spot is the Guests ⚙. One spot, and its contents follow the segment.</li>
<li><b>The seated · unseated · tables doors</b> on the pinned row: their numbers are in the status line (3D, and People before). <b>Question:</b> should “4 not seated” stay a door that opens Guests narrowed to who is not seated yet? The live door opens the plan’s list, which is now Guests.</li>
<li><b>Question: Share and print</b> (its own round today, hidden while editing): does it go into the one ⚙ as its last group, or stay a round on row 1? Ruled 12 Dec: inside ⚙ (see the rulings above).</li>
<li><b>Question: the left rail</b> that the 10 Dec row keeps on Room, Tables and 3D as “the room’s index”: it is not live yet, so it is not drawn.</li>
<li><b>March and Map</b> are unchanged. March opens from ⚙ (“Plan the day”) and the row reads Guests · March while it is open. Map (the guest tree) is under Show &amp; sort’s Look.</li>
</ul>
<h3>Old links: every one still lands (<code>lib/guests-views.ts</code>, <code>lib/seat-plan-steps.ts</code>)</h3>
<ul>
<li>The bare page, <code>?gview=list</code> → Guests. <code>?gview=map</code> → Guests, Map look.</li>
<li><code>?gview=seats</code> with no <code>seat=</code> → the first step not done (<code>openingStep</code>): Room while the room has no size, Tables while there are no tables. <b>Question:</b> when both are done, live opens People, which is now Guests. Recommended instead: Tables, so a link called “Seat plan” still shows the plan.</li>
<li><code>?gview=seats&amp;seat=list</code> → Guests (People). <code>?gview=seats&amp;seat=3d</code> → 3D. <code>?gview=seats&amp;seat=map</code> (the guests’ map to their table) → Tables (2D).</li>
<li><code>?gview=march</code> and the retired <code>?gview=walk</code> → March, unchanged.</li>
<li>The forwards through <code>guestsViewHref</code> land the same way: <code>/seating</code> (and its <code>?view=list</code>), <code>/plan3d</code>, <code>/studio/indoor-blueprint</code>, <code>/launch?tool=details&amp;item=seating</code>.</li>
<li>There is no step in any address today (“There is no <code>seat=2d</code> and no step in any address”). <b>Question:</b> should Room and Tables get <code>seat=room</code> and <code>seat=tables</code> so each segment has its own address? Nothing needs it to land.</li>
</ul>
<h3>D · placed by job (12 Dec, round 4)</h3>
<p>The owner, verbatim: “show me the one where both guests and seats are intuitively place and the settings as well.” D keeps C’s three rows and their height. It moves each piece to where a first-time host looks for it.</p>
<ol>
<li><b>Row 1 is the page, and only the page.</b> Guests 34 | Seats is a wide switch of two equal halves, 44 px tall, across the width. It reads as the page’s main switch, not a filter. ⚙ stands alone at the far right as the page’s settings (Help with this page, the ⓘ, page options). No filter shares that row.</li>
<li><b>The bar and the five counts</b>, as in C.</li>
<li><b>One chip line</b>, as in C: All parts ▾, the supplier doors and the +1s, Asking to join (never hidden), “+N more”.</li>
</ol>
<p><b>The list’s tools sit at the thumb</b>, around the search: ☑ Select on the left, Search guests in the middle, Show &amp; sort on the right with its count. This is the house ThumbRow shape. On desktop they stay in row 1 after the search, with a hairline before ⚙, so settings still stands apart.</p>
<p><b>Measured at 390, from the top of the switch to the first heading:</b> D <b>147 px</b> full and new, <b>157 px</b> with a status or a part picked (C 144/154, live 315). The first heading starts 207 px from the page top, as in C. At 320: 179 px full, 223 px filtered. No row scrolls sideways or cuts a word at 320 or 390.</p>
<p><b>Flag for the owner:</b> on phones D moves ☑ Select and Show &amp; sort from the top row down to the thumb row. That reverses seat plan 2a item 5 (#9001), which put them at the top. Desktop is unchanged.</p>
<p><b>A failed read:</b> the switch drops its number, ☑ and Show &amp; sort grey out, and Search stays.</p>
<p>Every function and mapping in the C section below stays the same in D; only where ☑, Show &amp; sort and ⚙ sit changes.</p>
<h3>C · three rows (12 Dec, round 3)</h3>
<p>The owner, verbatim: “include the Guest Seats area also. if these can be compacted to a simple 2-3 row design that is still intuitive.” C now covers everything from the Guests | Seats row down to the first heading, in three rows at 390:</p>
<ol>
<li><b>Guests 34 | Seats</b>, then ☑ Select, Show &amp; sort (its count when a filter is on) and ⚙. The total lives in the Guests segment. While a filter is on it says what is shown: “Guests 6 of 34”.</li>
<li><b>The thin bar, and the five counts on one line</b> under it, each a 44 px door in its status colour. The tapped one wears a ring and an ✕ (the ✕ clears it).</li>
<li><b>One chip line:</b> All parts ▾ (or the picked part, ringed), then what fits of Send N invites, the suppliers and the +1s, then Asking to join (never hidden), then “+N more”, which opens the shared Sheet listing the rest, each still a door. It never scrolls sideways and never cuts a word.</li>
</ol>
<p><b>Measured at 390, from the top of the Guests | Seats row to the first heading under the headline (full state):</b> live #9001 <b>315 px</b> · A <b>362 px</b> · C <b>144 px</b>. C with a status or a part picked: 154 px. A new event: 144 px. In C the first heading starts 207 px from the top of the page, inside the first third of an 844 px phone. At 320 the counts take two lines and the chip line may take two: C is 176 px full, 220 px filtered.</p>
<p><b>Live facts this keeps, and one correction:</b> at rest, Send N invites and Asking to join live in the Needs you block under the headline (<code>sendInNeedsYou</code>, <code>!needsYouOn</code>); they come up to the headline only while a filter is on. C draws exactly that. (The A and B frames drew them on the headline at rest, which live does not do; their height is measured as drawn.)</p>
<p><b>The ⓘ</b> beside the count goes into ⚙ › “Help with this page”, where the page’s ⓘ already went (item 5).</p>
<p><b>At 320</b> the Guests segment has room for “Guests 34” only, so while a filter is on “6 of 34 shown” ends the counts line instead.</p>
<p>Every function and mapping stays: each count is the same door (<code>data-reply-filter</code>, the same Show keys); the part picker with its counts; the supplier doors with their unit word (plates for catering, guests for the rest); the greyed “Per-guest suppliers · none yet” (never behind “+N more”, and neither is a “couldn’t read”); the +1s doors; Asking to join; Send invites; Select; Show &amp; sort with its count; ⚙. “No reply” stays slate; the contrast floors hold.</p>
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
#t-f:checked~.tabs label[for=t-f],#t-e:checked~.tabs label[for=t-e],#t-d:checked~.tabs label[for=t-d],#t-c:checked~.tabs label[for=t-c],#t-a:checked~.tabs label[for=t-a],#t-b:checked~.tabs label[for=t-b],#t-now:checked~.tabs label[for=t-now],#t-notes:checked~.tabs label[for=t-notes]{background:#2c2a29;color:#fff}
#t-f:checked~#p-f,#t-e:checked~#p-e,#t-d:checked~#p-d,#t-c:checked~#p-c,#t-a:checked~#p-a,#t-b:checked~#p-b,#t-now:checked~#p-now,#t-notes:checked~#p-notes{display:block}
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
.pinrow{display:flex;align-items:center;gap:8px;height:62px;padding:8px 16px 10px}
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

/* ── E · Guests · Room · Tables · 3D. */
.t-light{--onacc:255 255 255}.t-dark{--onacc:18 17 16}
.esw{display:flex;flex:1;min-width:0;height:44px;padding:3px;border-radius:999px;background:rgb(var(--ink)/.07);font-size:15px;font-weight:600}
.esw span{flex:1 1 auto;display:flex;align-items:center;justify-content:center;gap:4px;padding:0 8px;border-radius:999px;white-space:nowrap;color:rgb(var(--ink2))}
.esw .on{background:rgb(var(--raised));color:rgb(var(--ink));box-shadow:0 0 0 1px var(--line)}
.t-dark .esw .on{background:rgb(var(--ink)/.16);box-shadow:none}
.esw b{font-weight:800}.esw .on i{font-style:normal;font-weight:500;color:rgb(var(--ink3))}
.esw span:not(.on) b{font-weight:600;color:rgb(var(--ink3))}
.w320 .esw{font-size:14px}.w320 .esw span{padding:0 5px}
.dk .esw{flex:0 0 460px}
.es{padding-bottom:0}
.est{display:flex;align-items:center;gap:8px;min-height:44px;padding:0 16px}
.estl{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;color:rgb(var(--ink)/.7)}
.estl b{font-weight:600}
.estl.dk1{padding:0 8px}
.echg{display:inline-flex;align-items:center;height:32px;padding:0 12px;border-radius:999px;border:1px dashed rgb(var(--ink)/.35);font-size:13px;font-weight:600;white-space:nowrap}
.ab.main{background:rgb(var(--mul));color:rgb(var(--onacc));height:40px}
.ab.danger{color:rgb(var(--mul));background:rgb(var(--mul)/.1)}
.ab.quiet{background:none}.ab.wide{width:100%;justify-content:center;margin-top:8px}
.etools{display:flex;align-items:center;gap:8px;padding:4px 16px 10px}
.etools .sbx.grow{flex:1;min-width:0;height:44px;white-space:nowrap;overflow:hidden}
.grow1{flex:1}
.ezoom{display:inline-flex;height:44px;border-radius:999px;background:rgb(var(--ink)/.06);flex:0 0 auto}
.ezoom span{display:inline-grid;place-items:center;width:36px}
.w320 .ezoom span{width:30px}.w320 .etools{gap:6px}
.eplan{position:relative;height:430px;margin:0 12px 12px;border-radius:12px;border:1px solid var(--line);background:rgb(var(--ink)/.03);overflow:hidden;opacity:.75}
.eplan.dkp{height:560px;margin:8px 0 0}
.eroom{position:absolute;inset:16px;border:2px solid rgb(var(--ink)/.25);border-radius:4px}
.e3d .eroom{transform:perspective(700px) rotateX(48deg) scale(.92);transform-origin:50% 70%;background:rgb(var(--ink)/.04)}
.estage{position:absolute;left:30%;right:30%;top:4%;height:12%;border-radius:4px;background:rgb(var(--ink)/.12);font-size:11px;display:grid;place-items:center;color:rgb(var(--ink3))}
.estage.picked{outline:2px solid rgb(var(--link));outline-offset:2px}
.edance{position:absolute;left:38%;right:38%;top:22%;height:10%;border-radius:999px;border:1px dashed rgb(var(--ink)/.3);font-size:10px;display:grid;place-items:center;color:rgb(var(--ink3))}
.edoor{position:absolute;bottom:-2px;left:44%;width:12%;height:4px;background:rgb(var(--page));font-size:10px;text-align:center;line-height:16px;color:rgb(var(--ink3))}
.etb{position:absolute;width:13%;aspect-ratio:1;border-radius:50%;transform:translate(-50%,-50%);border:2px solid rgb(var(--ink)/.35);background:rgb(var(--raised))}
.dkp .etb{width:6%}
.etb.faded{opacity:.4}
.etb.wait{border:2px dashed rgb(var(--mul))}
.lv{font-size:17px}.lvl{font-size:14px;color:rgb(var(--ink3));margin:0 0 12px}
.lvb{display:flex;gap:8px}.lvb .ab{flex:1;justify-content:center;height:44px}

.sheet.gs{max-height:78%;overflow:hidden}
.gcap{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:rgb(var(--ink3));margin:12px 0 2px}
.grow2{display:flex;flex-direction:column;justify-content:center;min-height:44px;border-bottom:1px solid var(--line);font-size:15px}
.grow2 i{font-style:normal;font-size:12px;color:rgb(var(--ink3))}
.glink{min-height:44px;display:flex;align-items:center;font-size:13px;color:rgb(var(--mul))}
/* ── D · placed by job. */
.c-r1.d{gap:12px}
.dsw{display:flex;flex:1;min-width:0;height:44px;padding:3px;border-radius:999px;background:rgb(var(--ink)/.07);font-size:15px;font-weight:600}
.dsw span{flex:1;display:flex;align-items:center;justify-content:center;gap:5px;border-radius:999px;white-space:nowrap;color:rgb(var(--ink2))}
.dsw .on{background:rgb(var(--raised));color:rgb(var(--ink));box-shadow:0 0 0 1px var(--line)}
.t-dark .dsw .on{background:rgb(var(--ink)/.16);box-shadow:none}
.dsw .on b{font-weight:800}
.dsw .on i{font-style:normal;font-weight:500;color:rgb(var(--ink3))}
.dk .dsw{flex:0 0 360px}
.dsw .ic{width:17px;height:17px;stroke-width:1.9}
.dgear{display:inline-grid;place-items:center;width:44px;height:44px;border-radius:50%;flex:0 0 auto;color:rgb(var(--ink))}
.dgear .ic{width:22px;height:22px}
.dsep{width:1px;height:28px;background:var(--line);margin:0 4px}
.dthumb .sbx{flex:1;height:44px}
.dthumb .rd{background:rgb(var(--ink)/.08)}
.dfail .rd{opacity:.38}

/* ── C · three rows (the tool row is in scope). */
.cblk{background:var(--glow),rgb(var(--page));padding:8px 16px 4px;border-bottom:1px solid var(--line)}
.dk .cblk{padding:8px 0 6px;background:var(--glow),rgb(var(--page))}
.dmain.c{padding-top:16px}
.c-r1{display:flex;align-items:center;gap:6px;height:44px}
.c-r1 .grow{flex:1}
.seg.c .on b{font-weight:700;margin-left:2px}
.seg.c .on i{font-style:normal;font-weight:500;color:rgb(var(--ink3))}
.seg.c{white-space:nowrap;flex:0 0 auto}
.seg.c span{padding:7px 12px}
.w320 .c-r1{gap:4px}
.w320 .seg.c span{padding:7px 8px}
.sdoor{text-decoration:none}
.c-r2{padding-top:8px}
.c-r2.c0{display:flex;align-items:center;min-height:44px;padding-top:0;font-size:15px}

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
.chips.c3{display:flex;flex-wrap:nowrap;align-items:center;min-height:44px;padding:0;gap:6px}
.chips.c3.wrap{flex-wrap:wrap;row-gap:6px;padding:6px 0}
.chip.send{color:rgb(var(--ink));font-weight:600}
.chip.send .ic{color:rgb(var(--ink))}
.chip.c[aria-pressed=true]{padding:0 2px 0 9px}
.dk .chips.c1{padding:0}
.chip.c{height:30px;margin:0;padding:0 9px;font-size:12px;flex:0 0 auto}
.chip.c .ic{width:14px;height:14px}
.chip.more{border-color:rgb(var(--ink)/.12);background:rgb(var(--ink)/.05);color:rgb(var(--ink));font-weight:600}
.cfail{display:flex;align-items:center;gap:10px;min-height:52px;font-size:13px;color:rgb(var(--ink2));padding:4px 0 8px}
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

.nyou{padding:0 16px}
.nyh{font-size:14px;font-weight:600;color:rgb(var(--ink)/.6);padding:8px 4px 4px}
.nyf{border:1px solid var(--line);border-radius:12px;background:rgb(var(--raised))}
.nyr{display:flex;align-items:center;justify-content:space-between;min-height:52px;padding:0 16px;border-top:1px solid var(--line);font-size:15px}
.nyr:first-child{border-top:0}
.nyr i{font-style:normal;font-family:ui-monospace,Menlo,monospace;font-size:13px;color:rgb(var(--ink)/.55);margin-left:4px}
.nyr span{font-size:14px;color:rgb(var(--mul))}

/* Failed read. */
.fail{display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding:2px 0 12px}
.fh{font-size:17px;font-weight:700}
.fs{font-size:14px;color:rgb(var(--ink2));margin-bottom:8px}

/* Now (PR #9001), drawn from the shipped CSS. */
.now{display:flex;flex-direction:column;gap:9px;padding:6px 0 12px}
.nowpad{padding:4px 16px 10px}
.nrow{min-height:40px}
.nbar{height:6px;margin-top:0}
.nbar i[data-n=attending]{background:rgb(var(--ok))}.nbar i[data-n=toinvite]{background:rgb(var(--warn))}.nbar i[data-n=none]{background:var(--n-none)}.nbar i[data-n=maybe]{background:var(--c-maybe)}.nbar i[data-n=declined]{background:var(--c-declined)}
.nwords{display:flex;flex-wrap:wrap;align-items:center;column-gap:6px;font-size:13.5px;color:rgb(var(--ink)/.6)}
.nwords b{color:rgb(var(--ink));font-weight:600}
.nd{border:0;background:none;font:inherit;color:inherit;display:inline-flex;align-items:center;gap:4px;min-height:44px;margin:-10px 0;text-underline-offset:4px}
.nd[data-s=attending],.nd[data-s=attending] b{color:rgb(var(--ok))}.nd[data-s=toinvite],.nd[data-s=toinvite] b{color:rgb(var(--warn))}.nd[data-s=none],.nd[data-s=none] b{color:var(--n-none)}.nd[data-s=maybe],.nd[data-s=maybe] b{color:var(--c-maybe)}.nd[data-s=declined],.nd[data-s=declined] b{color:var(--c-declined)}
.nd[aria-pressed=true]{text-decoration:underline;text-decoration-thickness:2px}
.nd[aria-pressed=true] b{text-decoration:underline;text-decoration-thickness:2px}
.npart{display:inline-flex;align-self:flex-start;align-items:center;gap:4px;height:40px;padding:0 10px;margin-top:8px;border-radius:999px;background:rgb(var(--ink)/.06);font-size:13px;font-weight:600}
.npart .ic{width:14px;height:14px}
.npax{margin-top:4px;font-size:13px;color:color-mix(in srgb,rgb(var(--ink)/.6) 80%,rgb(var(--ink)))}
.nwait,.nwait b{color:rgb(var(--warn))}
.nshown{text-align:center;font-size:13px;color:rgb(var(--ink)/.6)}
.nshown span{color:rgb(var(--ink));font-weight:600;margin-left:6px}

/* ── F · who and where */
.fpl .etb{display:grid;place-items:center}.fpl .etb i{font-style:normal;font-size:11px;font-weight:700;color:rgb(var(--ink2))}
.etb.lit{border:3px solid rgb(var(--link));background:rgb(var(--link)/.14)}
.fsm{position:absolute;left:10px;top:10px;z-index:2;display:inline-flex;height:36px;padding:3px;border-radius:999px;background:rgb(var(--raised));border:1px solid var(--line);font-size:13px;font-weight:600}
.fsm span{display:grid;place-items:center;padding:0 12px;border-radius:999px;color:rgb(var(--ink2))}
.fsm .on{background:rgb(var(--ink)/.1);color:rgb(var(--ink))}
.fpill{display:inline-flex;height:36px;padding:3px;border-radius:999px;background:rgb(var(--ink)/.07);font-size:13px;font-weight:600;flex:0 0 auto}
.fpill span{display:grid;place-items:center;padding:0 10px;border-radius:999px;color:rgb(var(--ink2))}
.fpill .on{background:rgb(var(--raised));color:rgb(var(--ink));box-shadow:0 0 0 1px var(--line)}
.t-dark .fpill .on{background:rgb(var(--ink)/.16);box-shadow:none}
.fpill.big{height:40px;font-size:14px}.fpill.big span{padding:0 14px}
.w320 .fpill span{padding:0 7px}.w320 .fpill.big span{padding:0 10px}
.w320 .echg{padding:0 9px}.w320 .est .ab.main{padding:0 11px}
.ph.tall{min-height:844px;display:flex;flex-direction:column}.ph.tall .eplan{flex:1;height:auto}.ph.tall .thumb{margin-top:auto}
.fnot.fl{position:absolute;right:10px;top:10px;z-index:2;min-height:36px;padding:0 10px 0 12px;border-radius:999px;background:rgb(var(--raised));border:1px solid var(--line)}
.sheet.ot{max-height:50%;overflow:hidden}
.w320 .seatit .lg{display:none}
.fpl.e3d .eroom{transform:perspective(900px) rotateX(40deg) scale(.88);transform-origin:50% 45%}
.w320 .est{gap:6px}.w320 .fpill span{padding:0 6px}.w320 .echg{padding:0 8px}.w320 .est .ab.main{padding:0 10px;gap:4px}
.fnot{display:inline-flex;align-items:center;gap:2px;min-height:44px;font-size:13px;font-weight:600;color:rgb(var(--link));text-decoration:none;white-space:nowrap}
.fnot .ic{width:14px;height:14px}
.est .ab{flex:0 0 auto}
.grow1{flex:1}
.eplan.fpl{opacity:1}.fpl .eroom{opacity:.8}
.ss .sh{margin-bottom:8px}
.ssrow{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:52px;border-bottom:1px solid var(--line)}
.ssrow.top{border-bottom:0}
.ssn{font-size:15px;font-weight:600}
.pick{display:inline-flex;align-items:center;gap:6px;height:40px;padding:0 12px;border:1px solid rgb(var(--ink)/.16);border-radius:8px;font-size:14px;color:rgb(var(--ink2))}
.pick .ic{width:15px;height:15px}
.sstopic{font-size:13px;font-weight:600;color:rgb(var(--ink3));margin:20px 0 0}
.ssfoot{display:flex;gap:8px;margin-top:16px}.ssfoot .ab{height:44px;justify-content:center}
.fmarch{padding:12px 16px 0}.fmarch.dkm{padding:16px 0 0}
.fmh{display:flex;align-items:center;justify-content:space-between;min-height:44px}
.fmh b{font-size:15px}
.mrow{display:flex;align-items:center;gap:12px;min-height:44px;border-bottom:1px solid var(--line);font-size:14px}
.mrow i{font-style:normal;display:grid;place-items:center;width:24px;height:24px;border-radius:50%;background:rgb(var(--ink)/.08);font-size:12px;font-weight:700}
.scrim.lite{background:rgb(44 42 41/.22);backdrop-filter:blur(2px);-webkit-backdrop-filter:blur(2px)}
.t-dark .scrim.lite{background:rgb(0 0 0/.35)}
.sheet.ot{padding-bottom:12px}
.oth{display:flex;align-items:center;gap:8px;min-height:44px}
.oth b{font-size:17px}.oth span{font-size:13px;color:rgb(var(--ink3))}.oth .dgear{margin-left:auto}
.dgear.sm .ic{width:18px;height:18px}
.otc{display:grid;grid-template-columns:1fr 1fr;column-gap:12px;grid-auto-flow:column;grid-template-rows:repeat(5,auto)}
.ch{display:flex;align-items:center;gap:8px;min-height:44px;font-size:14px;min-width:0;border-bottom:1px solid var(--line)}
.ch .n{font-style:normal;width:16px;font-size:12px;color:rgb(var(--ink3));flex:0 0 auto;text-align:right}
.ch .face{width:28px;height:28px;border-radius:50%;background:color-mix(in srgb,rgb(var(--gild)) 45%,rgb(var(--raised)));flex:0 0 auto}
.ch.empty .face{background:none;border:1.5px dashed rgb(var(--ink)/.35)}
.ch .nm{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ch em{font-style:normal;font-size:11px;font-weight:700;padding:1px 5px;border-radius:4px;background:rgb(var(--ink)/.08)}
.seatit{display:inline-flex;align-items:center;gap:3px;color:rgb(var(--link));font-weight:600;font-size:13px;text-decoration:none;white-space:nowrap}
.seatit .ic{width:14px;height:14px}
.otp{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}
.otp span{display:grid;place-items:end start;height:72px;padding:8px;border-radius:8px;background:rgb(var(--ink)/.06);font-size:12px;color:rgb(var(--ink2))}
.dkt{display:flex;gap:16px;align-items:flex-start}.dkt .eplan{flex:1}
.otpane{flex:0 0 380px;margin-top:8px;padding:12px 16px 16px;border:1px solid var(--line);border-radius:12px;background:rgb(var(--raised))}
`;

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Guests headline, one card · drawing · 12 Dec 2026</title>
<style>${CSS}</style></head>
<body>
<h1>Guests headline, one card</h1>
<p class="lede">Drawing only, 12 Dec 2026. Nothing here is built and nothing goes live today. Sample names and numbers. The faded parts around the card are the page as it ships (#9001: Guests | Seats · Select · Show &amp; sort · ⚙ on top, only the search at the thumb) and do not change.</p>
<input type="radio" name="tab" id="t-f" checked><input type="radio" name="tab" id="t-e"><input type="radio" name="tab" id="t-d"><input type="radio" name="tab" id="t-c"><input type="radio" name="tab" id="t-a"><input type="radio" name="tab" id="t-b"><input type="radio" name="tab" id="t-now"><input type="radio" name="tab" id="t-notes">
<nav class="tabs"><label for="t-f">F · Guests | Plan</label><label for="t-e">E · Guests · Room · Tables · 3D</label><label for="t-d">D · placed by job</label><label for="t-c">C · three rows</label><label for="t-a">A · tiles</label><label for="t-b">B · pills</label><label for="t-now">Now</label><label for="t-notes">Notes</label></nav>
<div class="pane" id="p-f"><p class="legend">F: who and where. Guests | Plan on top, ⚙ holds settings only. List · Map · March are one “Show as” choice in Show &amp; sort; the Plan opens to look, with a 2D | 3D toggle, and Edit starts changes. <b>Owner to choose between E and F.</b></p>${optionBoardF()}</div>
<div class="pane" id="p-e"><p class="legend"><b>Owner to choose between E and F.</b></p><p class="legend">E: the page’s one switch is Guests · Room · Tables · 3D (People is the Guests list). Under it, only what the picked segment needs.</p>${optionBoardE()}</div>
<div class="pane" id="p-d"><p class="legend">D: C’s three rows with each thing where a first-time host looks: the page’s switch and settings on top, the list’s tools at the thumb.</p>${optionBoardD()}</div>
<div class="pane" id="p-c"><p class="legend">C: A made compact after the owner’s “still taking up too much space”. Same doors, same colours, about two thirds of the height.</p>${optionBoardC()}</div>
<div class="pane" id="p-a"><p class="legend">A: the counts are one row of equal buttons right under the bar, same order, same colours.</p>${optionBoard('A')}</div>
<div class="pane" id="p-b"><p class="legend">B: the same card, with the counts as coloured pills that flow and wrap.</p>${optionBoard('B')}</div>
<div class="pane" id="p-now">${nowBoard}</div>
<div class="pane" id="p-notes">${notes}</div>
</body></html>`;

writeFileSync(OUT, html);
console.log('wrote', OUT, html.length, 'bytes');
