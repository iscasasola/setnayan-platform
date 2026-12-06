// The eight boards: index · visitor · guest · host · supplier · coordinator · admin · flows.
import { CSS } from './css.mjs';
import { MAP_CSS } from './map-css.mjs';
import { esc, frame, strip, section, fontCss } from './house-lib.mjs';
import { readSite, placeArea, KINDS, AREA_OF, DOC_SECTION, DOCUMENTS } from './site.mjs';
import * as F from './frames.mjs';
import { shot, mini, placeholder } from './approved.mjs';
import { oldPages, TIER } from './old.mjs';
import { ANSWERS, PICKED, REDRAW, REMOVED, OWNER_SAID } from './answers.mjs';
import { assemble } from './proto/assemble.mjs';
import { PROTO_NOTES } from './proto/notes.mjs';

const site = readSite();
const placed = Object.fromEntries(Object.entries(AREA_OF).map(([k, a]) => [k, placeArea(site, a)]));
export const report = { placed, site };

const md = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
const k = (kind) => `<span class="k k-${kind}" title="${esc(KINDS[kind][1])}">${KINDS[kind][0]}</span>`;
const c = (u) => `<code>${esc(u)}</code>`;

function page(b) {
  const head = `<meta name="claude:viewport-fit-sides" content="cover"><title>${b.tabTitle}</title><style>${fontCss({ hub: b.hub })}${CSS}${MAP_CSS}</style>`;
  const body = `<div class="wrap">
${b.file === 'index.html' ? '' : '<a class="crumb" href="index.html">← Simplified site map · 6 Dec 2026</a>'}
<div class="bh"><h1>${b.title}</h1><span class="tag">${b.kind}</span><span class="tag draft">Drawing · not yet approved</span></div>
<p class="lede">${b.lede}</p>
<div class="r0"><div><b>Exists</b><span>${b.r0[0]}</span></div><div><b>Missing</b><span>${b.r0[1]}</span></div><div><b>Delta</b><span>${b.r0[2]}</span></div></div>
<input class="swi" type="radio" name="v" id="v-p" checked><input class="swi" type="radio" name="v" id="v-n"><input class="swi" type="radio" name="v" id="v-o">
<div class="sw" role="tablist"><label for="v-p">Target</label><label for="v-n">Today</label><label for="v-o">Notes</label></div>
<div class="view vp">${b.target}</div>
<div class="view vn">${b.today}</div>
<div class="view vo"><div class="notes">${b.notes}</div></div>
</div>`;
  return { file: b.file, html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">${head}</head><body>${body}</body></html>` };
}

// ───────── lists ─────────
const keptLi = (r) => `<li>${c(r.url)}${k(r.kind)}<span class="why">${md(r.reason)}${r.ifYes ? `<span class="if">${md(r.ifYes)}</span>` : ''}</span></li>`;
const fwdLi = (r) => `<li>${c(r.url)}${k(r.kind)}<span class="why">→ ${c(r.target)} · ${md(r.reason)}</span></li>`;
const fwdBlock = (g, admin) => (g.fwd.length ? `<details class="grp" open><summary><h3>${g.title}</h3><span class="cnt">${g.fwd.length} forward here</span></summary><ul class="ul f">${g.fwd.map(fwdLi).join('')}</ul>${admin ? '<p>Admin forwards are 307 today, on purpose (owner question D-R2).</p>' : ''}</details>` : '');
const OLD_URLS = () => new Set(OLD.map((r) => r.base));
const restBlock = (g) => { const rest = g.kept.filter((r) => !OLD_URLS().has(r.url)); return rest.length ? `<div class="sub">${g.title} · ${rest.length}</div><ul class="ul">${rest.map(keptLi).join('')}</ul>` : ''; };
const usedKeys = (p) => {
  const used = new Set();
  for (const g of p.groups) { for (const r of g.kept) used.add(r.kind); for (const r of g.fwd) used.add(r.kind); }
  return `<ul class="keys">${Object.keys(KINDS).filter((x) => used.has(x)).map((x) => `<li>${k(x)}<span>${KINDS[x][1]}</span></li>`).join('')}</ul>`;
};
const redirectsFor = (area) => {
  const rows = site.redirects.filter((r) => r.area === area);
  if (!rows.length) return '';
  return section('Already forwarding, with no page file', 'These addresses are live forwards today. The audit marks each one OK, CHANGE or CHECK.',
    `<ul class="ul f">${rows.map((r) => `<li>${c(r.url)}${k('fwd')}<span class="why">→ ${c(r.target)} · ${md(r.verdict)} <span class="mono">(${md(r.where)})</span></span></li>`).join('')}</ul>`);
};
const laneTable = (area) => {
  const lanes = new Map();
  for (const r of site[area]) {
    const l = lanes.get(r.lane) || { all: 0, keep: 0, fwd: 0, merge: 0 };
    l.all++; l[r.verdict === 'KEEP' ? 'keep' : r.verdict === 'MERGE' ? 'merge' : 'fwd']++;
    lanes.set(r.lane, l);
  }
  const tot = placed[Object.keys(AREA_OF).find((x) => AREA_OF[x] === area)].counts;
  const tr = (n, l) => `<tr><td>${n}</td><td class="num">${l.all}</td><td class="num">${l.keep}</td><td class="num">${l.fwd}</td><td class="num">${l.merge}</td></tr>`;
  return `<div class="tw"><table class="map"><thead><tr><th>Lane in SITE.draft</th><th>URLs</th><th>Keep</th><th>Forward</th><th>Merge</th></tr></thead><tbody>${[...lanes].sort((a, b) => b[1].all - a[1].all).map(([n, l]) => tr(n, l)).join('')}${tr('All', tot)}</tbody></table></div>`;
};
const tally = (p) => {
  const n = (x) => p.kinds[x] || 0;
  return `<div class="tally"><span><b>${p.counts.all}</b> rows in SITE.draft</span><span><b>${p.counts.keep}</b> kept</span><span><b>${p.counts.fwd}</b> forward</span><span><b>${p.counts.merge}</b> merge</span><span>placed here: <b>${p.counts.all - p.unplaced.length}</b> of ${p.counts.all}</span></div>
<div class="tally"><span>As drawn: <b>${n('home')}</b> home or tab</span><span><b>${n('view')}</b> views</span><span><b>${n('sheet')}</b> sheets</span><span><b>${n('rise')}</b> full tools</span><span><b>${n('page') + n('link') + n('step') + n('print')}</b> pages, links, steps, prints</span><span><b>${n('inner') + n('held')}</b> inside or held</span></div>`;
};
/** A frame drawn by this board. It is a PROPOSAL, never an approved design, and its caption says so. */
const fr = (fam, title, inner, o = {}) => frame({ size: o.size || 'p390', fam, dark: o.dark, title, note: `<span class="warn">Proposal · not approved</span>${o.note ? `<br>${o.note}` : ''}`, h: o.h || (o.size ? undefined : 700) }, inner);
const ul = (...li) => `<ul>${li.map((x) => `<li>${x}</li>`).join('')}</ul>`;
const COMMON_NOTE = 'Where a tab is named for a row, it follows the shipped menu when the menu claims that page. Elsewhere the tab is this drawing\'s proposal, to confirm per row, as § 8.3 says of its own estimate.';


// Questions the owner already answered are NOT asked again: each is listed with its ruling's date.
const HOST_RULED = [
  ['3 Dec 2026', 'Chat stays on the top bar, on every tab. It is not a view of Suppliers and not a sixth place. (Suppliers page approval.)'],
  ['1 Dec 2026', 'Services, Prints and Studio open from Hub › Tools, not from Today.'],
  ['3 Dec 2026', 'Budget and Schedule stay under Today: "to pay" opens the Budget Planner and "next on the schedule" opens the Schedule Planner.'],
  ['2 Dec 2026', 'My Home is a home of its own, with its own bar: Home · People · Memories · Discover. It is not a row of an account menu.'],
  ['1 Dec 2026', 'E-Gifts is a tile of Hub › Tools (the approved H2 frame).'],
  ['2–3 Dec 2026', 'The rail\'s top level is the phone bar, plus one level under the active tab only. It shows no rows under Suppliers.'],
  ['6 Dec 2026', 'D-M7 yes, "Yes, one Documents page": contracts, paperwork and orders become sections of Documents. Each old address forwards to its section, 301, one hop (report § 8.6).'],
  ['6 Dec 2026 · provisional', 'Provisional (the checker\'s recommendation, accepted and not yet reviewed by the owner): Documents folds into Today, not Suppliers.'],
  ['6 Dec 2026 · provisional', 'Provisional (the checker\'s recommendation, accepted and not yet reviewed by the owner): Sponsors are a filter on the one guest list (25 Nov: a sponsor is a guest with the sponsor role), not a third Guests · Seats choice.'],
  ['6 Dec 2026 · provisional', 'Provisional (the checker\'s recommendation, accepted and not yet reviewed by the owner): Guest columns are not drawn or built while the switch and the privacy control are off. When they are switched on, they fold into Hub.'],
  ['6 Dec 2026 · provisional', 'Provisional (the checker\'s recommendation, accepted and not yet reviewed by the owner): Manpower is a view under Suppliers. Your Chapters is a list sheet under My Home ⚙ › Your story.'],
  ['6 Dec 2026', 'Batch 2, the owner\'s own pick ("Approve all 5 as drawn"): Requests, Invite guests, Invitation, Save the Date and Living hero are approved from the 17 Nov hub doors drawing.'],
  ['6 Dec 2026 · provisional', 'The other 34 old host pages on <a href="draw-host.html">draw-host.html</a> are provisional: the owner accepted the checker\'s recommendation without reading them (20 from older drawings, 14 from this set\'s drawings).'],
];
const SUP_RULED = [
  ['1 Dec 2026', 'There is no Menu place. The photo holds only Settings, My Home and Sign out.'],
  ['1 Dec 2026', 'Plan is a tool on Shop. Your page, Papers, Getting paid, Notifications and Team are rows of Shop › Settings.'],
  ['1 Dec 2026', 'Bundles, Offers, Card forms, Payment plans, Categories, Trade requests and Tools sit behind the Service cards ⚙.'],
  ['1 Dec 2026', '✉ chats is on the top bar and shows no number. Clients carries the only unread count.'],
  ['6 Dec 2026 · provisional', 'Provisional (the checker\'s recommendation, accepted and not yet reviewed by the owner): Deep Search is built from its 25 Nov final-check drawing (B5, the status chips), built on the 1 Dec five tabs (report § 8.6).'],
  ['6 Dec 2026 · provisional', 'Provisional (the checker\'s recommendation, accepted and not yet reviewed by the owner): the other 6 old supplier pages on <a href="draw-supplier.html">draw-supplier.html</a>, with these recommendations: Your details is one list in a sheet over Shop; Deep Search has one way in; one Live switch, on the Service cards list.'],
];
const GUEST_RULED = [
  ['15 Oct 2026', 'Before the day the Event Hub is one page. The bar jumps to its sections, Me is its own page, and Reply is a sheet on a phone.'],
  ['24 Nov 2026', 'On the day the bar is Live · Home · Camera · Memories · Me.'],
  ['1 Dec 2026', 'The guest Event Hub opens on the cover, the names and the date. A guest sees no Account button.'],
  ['3 Dec 2026', 'Signed-in members get "‹ SETNAYAN" top-left as the way out. "Leave this event" sits on Me.'],
  ['21 Nov 2026', 'Every purchase lands on the one payment page; a receipt opens at its own address. Neither is a sheet on the Event Hub.'],
  ['30 Sep 2026', 'The E-Gifts address is renamed to "gifts", with a permanent forward, in the one rename build before the Apple check.'],
  ['6 Dec 2026 · provisional', 'Provisional (the checker\'s recommendation, accepted and not yet reviewed by the owner): the 11 old guest pages on <a href="draw-guest.html">draw-guest.html</a> (report § 8.6). Among them: the venue TV screen stays dark, and an already-assigned event QR gets "Open my invitation".'],
  ['6 Dec 2026', 'Owner, own words: the Papic demo stays, with 5 demo credits (the code says 3 today), counted in credits. Setnayan keeps nothing; each photo goes straight to the phone that took it, with no save button.'],
];
const VIS_RULED = [
  ['20 Nov 2026', 'The front page v6 is approved. Its top bar is ☰ menu · wordmark · one quiet "Sign in", with no inline links and no filled Start button. The menu rows: Start your event — free · Plans · Features · For suppliers · For coordinators · Help.'],
  ['25 Oct 2026', 'Start opens the public type picker <code>/start</code>, then <code>/onboarding/[type]</code>. An event can be made with no account; saving it links by signing in.'],
  ['24 Nov 2026', 'Sign in is one card: Google · Apple · "Use email" with a password. No magic link.'],
  ['6 Dec 2026', '<code>/about</code> stays. <code>/our-story</code> stops being a page and forwards to it.'],
  ['6 Dec 2026 · provisional', 'Provisional (the checker\'s recommendation, accepted and not yet reviewed by the owner): the 17 old public pages on <a href="draw-visitor.html">draw-visitor.html</a> (report § 8.6). Among them: Pricing names the first level "Free Event"; the supplier claim links are renamed with a 301 from the emailed links.'],
  ['6 Dec 2026', 'Owner, own words: "remove pricing quiz". <code>/pricing/plan</code> forwards 301 to <code>/pricing</code>, which alone shows the plans, each with its buy door.'],
  ['6 Dec 2026', 'Owner, own words: the Papic demo stays (<code>/papic/try</code>, the demo on <code>/papic</code>, <code>/papic/demo/[token]</code>), with 5 demo credits; its photos are not saved. Each photo goes straight to the phone that took it; there is no save button.'],
  ['6 Dec 2026', 'Owner, own words, D-P3: "stay but update it." Every public demo stays: Papic, the 3D plan room (<code>/pa3d/try</code>, <code>/3d_plan/demo/[token]</code>), the live-stream demo leg and the sample event (<code>/sample</code>). The sample and the 3D plan demo move to the current look and product; they are drawn on <a href="draw-demos.html">draw-demos.html</a> for the owner\'s OK.'],
];
const VIS_Q = [
  'Q-V4. <code>/papic</code> and <code>/pa3d</code> stay as pages under Features (the audit keeps both). Yes?',
];
const ADM_RULED = [
  ['13 Nov 2026', 'Admin is five tabs: Work · Money · People · Catalogue · Insights.'],
  ['14 Nov 2026', 'Focus | Full is a switch in the top bar. Focus has no bottom bar; Full has the five tabs.'],
  ['17 Nov 2026', 'The regrouping: one Queue with Kind ▾, prices under Money, Setup under the photo. Focus pins money and papers first.'],
  ['17 Nov 2026', '"Badge progress" is not a queue. It is an Ask that Focus answers in place; its page is Money › Offers &amp; gifts › Badges.'],
  ['6 Dec 2026 · provisional', 'Provisional (the checker\'s recommendation, accepted and not yet reviewed by the owner): the last 3 old admin pages on <a href="draw-admin.html">draw-admin.html</a> (report § 8.6). The dispute record is titled "Dispute"; the map is named "Screens map" and shows every entity type, grouped.'],
];
const ADM_Q = ['Q-A3. D-R2: admin forwards stay 307 while every other forward is 301. Yes?'];
const COORD_RULED = [
  ['21 Nov 2026', 'A booked coordinator opens everything in the hosts\' event except media files and payments. Each part is marked Edit, View only or Closed.'],
  ['21 Nov 2026', 'Payments due are view only. A coordinator may press "Remind the hosts" once a day; only the hosts log or pay.'],
  ['30 Nov–1 Dec 2026', 'A coordinator is a supplier. The seat follows the booked card, and the hosts\' access approval is the consent.'],
];
const FLOW_RULED = [
  ['25 Oct · 10 Nov 2026', 'Start opens <code>/start</code>, then <code>/onboarding/[type]</code>. Each event type keeps its own steps, in one step frame. Saving links by signing in.'],
  ['24 Nov 2026', 'Sign in is Google · Apple · "Use email" with a password, and a separate Create account card. No magic link.'],
  ['20–21 Nov 2026', 'One chat (Unichat v3) for host, supplier and coordinator, with the ＋ tray. Quotes are built from service cards.'],
  ['21 Nov 2026', 'Every purchase lands on the one payment page, <code>/pay/[reference]</code>; it ends on Paid, with the receipt.'],
];
const FLOW_Q = [
  'Q-F1 (W2). No drawing shows a link that has ended. Draw one card for every token link: who to ask and, where the guest is known, "Open my invitation" (E8)? Yes or no.',
  'Q-F2 (W2). <code>/host/accept/[token]</code> and <code>/i/[slug]</code> wear the same card. Yes?',
  'Q-F5 (W12). One receipt slip for an order, a payment and a fee has no approved drawing. Draw it? Yes or no.',
];
const HOST_Q = [];
const SUP_Q = [
  'Q-S3. The emcee and band libraries (repertoire, activities, lines) are not named in the approved drawing. They sit behind Shop › Settings › More tools. Yes?',
  'Q-S4. D-M8 would make Shop, Your page and Your details one editor. The 1 Dec drawing keeps all three ("no page deleted"). Leave them as drawn? Yes or no.',
];
const GUEST_Q = [
  'Q-G2. The venue screens (<code>/live</code>, <code>/live/screen</code>, <code>/wall/[eventId]</code>) stay outside the one link, as shared screens. Yes?',
  'Q-G4. W1 would open seat, venue and E-Gifts as sheets over the Event Hub. Nothing approved does that today (E-Gifts shows inline on Welcome). Draw it? Yes or no.',
];


// ───────── drawings of the old pages: visitor, guest, host and supplier first (owner, 6 Dec) ─────────
// Each file in _src/draw/ exports `screens`: one record per old screen that had no approved drawing.
// A record is drawn from what the shipped page shows (its `sources`), on the approved home it folds into
// and the house layout it moves onto. Nothing here changes an approved home, tab or menu.
import fsd from 'node:fs';
const DRAW_PEOPLE = [['supplier', 'Supplier', 'sup'], ['host', 'Host', 'ev'], ['guest', 'Guest', 'hub'], ['visitor', 'Visitor', 'pub'], ['admin', 'Admin', 'adm']];
const drawDir = new URL('./draw/', import.meta.url);
const drawn = {};
const earlyProblems = [];
for (const [key] of DRAW_PEOPLE) {
  drawn[key] = [];
  for (const f of fsd.existsSync(drawDir) ? fsd.readdirSync(drawDir).filter((x) => x.startsWith(key) && x.endsWith('.mjs')).sort() : []) {
    // A helper may still be writing its file: a file that does not load yet is reported, not fatal to the other boards.
    try { const m = await import(new URL(f, drawDir)); drawn[key].push(...m.screens); } catch (e) { earlyProblems.push(`${f} does not load yet: ${String(e.message).slice(0, 80)}`); }
  }
}
export const drawProblems = [...earlyProblems];
const DRAWN_AT = new Map(Object.entries(drawn).flatMap(([key, recs]) => recs.map((r) => [r.url, `draw-${key}.html`])));

// ───────── the pages that are still old (report Appendix C) ─────────
const OLD = oldPages();
export const oldRows = OLD;
// Owner, 6 Dec (report § 8.6): the drawings of this set that waited are approved, with the checker's answers.
const PERSON_AT = new Map(Object.entries(drawn).flatMap(([key, recs]) => recs.map((r) => [r.url, key])));
for (const r of OLD) if (r.cover && r.cover.covered !== 'yes' && DRAWN_AT.has(r.url) && PICKED[PERSON_AT.get(r.url)]) r.cover = { ...r.cover, was: r.cover.covered, covered: 'yes', from: 'here', prov: true, here: DRAWN_AT.get(r.url), date: '6 Dec 2026', words: PICKED[PERSON_AT.get(r.url)] };
// Owner, 6 Dec: "i only used your recommendation but i never read them." Every 6 Dec approval is provisional, except batch 2 ("as drawn"), which the owner picked themselves. (D-M7, the other own pick, is a ruling, not a drawing.)
for (const r of OLD) if (r.cover && r.cover.from === 'older' && r.cover.batch !== 2) r.cover.prov = true;
// Owner, 6 Dec, own words: a removed page is the owner's ruling, not a provisional drawing.
for (const r of OLD) if (r.cover && REMOVED[r.url]) { r.cover.prov = false; r.cover.removed = REMOVED[r.url]; }
// Appendix C names one screen twice (the crew join link): the second name reads as the first.
for (const r of OLD) if (r.dup) { const b = OLD.find((x) => !x.dup && x.base === r.base); if (b) r.cover = b.cover; }
const PEOPLE5 = [['visitor', 'Visitor'], ['guest', 'Guest'], ['host', 'Host'], ['supplier', 'Supplier'], ['admin', 'Admin']];
const coverCell = (r) => {
  const cv = r.cover;
  if (!cv) return '<span class="dz un">Not checked</span>';
  const where = cv.drawing ? `<br><code>${esc(cv.drawing)}</code>${cv.frame ? ` · ${esc(cv.frame)}` : ''}` : '';
  const note = cv.note ? `<br>${esc(cv.note)}` : '';
  const here = DRAWN_AT.get(r.url);
  if (cv.removed) return `<span class="dz yes">Removed · forwards to ${esc(cv.removed.to)}</span><br>Owner, 6 Dec, own words: "${esc(cv.removed.words)}" (report § 8.6). Its frames are off <a href="${cv.here}">${cv.here}</a>.`;
  if (cv.from === 'here') return `<span class="dz pat">Provisional</span> recommendation accepted, not yet reviewed by the owner<br>this set's drawing: <a href="${cv.here}">${cv.here}</a><br>The owner took the checker's recommendation, "${esc(cv.words)}", without reading it (report § 8.6)${REDRAW[r.url] ? `<br><span class="dz pat">Redraw to the answer</span> ${esc(REDRAW[r.url])} Not redrawn yet.` : ''}`;
  if (cv.from === 'older') return `${cv.prov ? '<span class="dz pat">Provisional</span> recommendation accepted, not yet reviewed by the owner' : `<span class="dz yes">Approved ${esc(cv.date)}</span>`}<br>from <code>${esc(cv.drawing)}</code>${cv.frame ? ` · ${esc(cv.frame)}` : ''} (drawn ${esc(cv.drawn)})<br>${cv.prov ? `The owner took the checker's recommendation, "${esc(cv.words)}", without reading it` : `Owner's own pick: "${esc(cv.words)}"`} · report § 8.6, batch ${cv.batch}${here ? `<br>Reference frame only: <a href="${here}">${here}</a>` : ''}`;
  if (cv.covered === 'yes') return `<span class="dz yes">Drawn · approved ${esc(cv.date)}</span>${where}${note}`;
  if (here) return `<span class="dz pat">Drawn 6 Dec · waits for your OK</span><br><a href="${here}">${here}</a><br>Before: ${cv.covered === 'no' ? 'nothing' : 'a pattern only'}.`;
  if (cv.covered === 'pattern') return `<span class="dz pat">Pattern only · ${esc(cv.date)}</span>${where}${note}`;
  return `<span class="dz no">Needs a drawing</span>${note}`;
};
const foldCell = (r) => `${r.group ? esc(r.group) : 'Not placed'}${DOC_SECTION[r.url] ? ' › Documents' : ''}${k(r.kind === 'fwd' ? 'view' : r.kind)}${DOC_SECTION[r.url] ? `<br>The ${esc(DOC_SECTION[r.url])} section of ${c(DOCUMENTS)}` : ''}${r.fwd ? `<br>→ ${c(r.fwd)}` : ''}`;
const layCell = (r) => `<b>${r.template}</b> · ${r.layout ? `${r.layout[0]}<br><span class="mono">${r.layout[1]}</span>` : `no layout board (${esc(r.layoutOther)})`}`;
const oldLi = (r) => `<li>${c(r.url)}<span class="what"><b class="lb">What it is</b>${md(r.what)}</span><span class="fo"><b class="lb">Folds into</b>${foldCell(r)}</span><span class="lay"><b class="lb">Template · layout</b>${layCell(r)}</span><span class="drw"><b class="lb">Drawing</b>${coverCell(r)}</span></li>`;
const OL_HEAD = '<li class="hd"><span>Address</span><span>What it is</span><span>Folds into</span><span>Template · layout (PR #8811)</span><span>Drawing</span></li>';
// yes = has an approved drawing · old6 = approved 6 Dec from an older drawing · here6 = approved 6 Dec from this set's drawing
// wait = drawn in this set, still waiting · pattern / no = not drawn anywhere yet
const cnt = (rows) => { const t = { yes: 0, before: 0, own6: 0, prov: 0, old6: 0, here6: 0, redraw: 0, wait: 0, pattern: 0, no: 0, un: 0 }; for (const r of rows) { const cv = r.cover; if (!cv) t.un++; else if (cv.covered === 'yes') { if (cv.prov) t.prov++; else { t.yes++; if (cv.from) t.own6++; else t.before++; } if (cv.from === 'older') t.old6++; if (cv.from === 'here') t.here6++; if (cv.from && REDRAW[r.url]) t.redraw++; } else if (DRAWN_AT.has(r.url)) t.wait++; else t[cv.covered]++; } t.left = t.pattern + t.no; return t; };
const talHtml = (rows) => { const t = cnt(rows); return `<div class="tal"><span><b>${rows.length}</b> drawn</span><span><b>${t.before}</b> approved before 6 Dec</span>${t.own6 ? `<span><b>${t.own6}</b> the owner's own rulings of 6 Dec</span>` : ''}<span><b>${t.prov}</b> provisional, not yet reviewed by the owner</span>${t.redraw ? `<span><b>${t.redraw}</b> to redraw to the answer</span>` : ''}${t.wait ? `<span><b>${t.wait}</b> drawn here, wait for your OK</span>` : ''}${t.left ? `<span><b>${t.left}</b> not drawn</span>` : ''}${t.un ? `<span><b>${t.un}</b> not checked</span>` : ''}</div>`; };
export const TALLY_LINE = '182 drawn · owner-approved: batch 2, D-M7 and the pricing quiz removal · the rest provisional';
/** One person's old pages, grouped by the approved home (tab) each folds into, in the tab order. */
function oldGroups(key) {
  const rows = OLD.filter((r) => r.pkey === key);
  const order = placed[key].groups.map((g) => g.title);
  const groups = new Map();
  for (const r of rows) { const g = r.group || 'Not placed'; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(r); }
  const sorted = [...groups].sort((a, b) => (order.indexOf(a[0]) + 1 || 99) - (order.indexOf(b[0]) + 1 || 99));
  return { rows, html: sorted.map(([g, rs]) => { const t = cnt(rs); return `<details class="grp" open><summary><h3>${esc(g)}</h3><span class="cnt">${rs.length} still old · ${t.left} with no approved drawing</span></summary><ul class="ol">${OL_HEAD}${rs.map(oldLi).join('')}</ul></details>`; }).join('') };
}

function personBoard(o) {
  const p = placed[o.key];
  const admin = o.key === 'admin';
  const og = oldGroups(o.key);
  const restCount = p.counts.keep - new Set(og.rows.filter((r) => r.verdict === 'KEEP').map((r) => r.base)).size;
  const target = `${section('Done: the home and its tabs', o.homeLine, o.frames)}
${section(`Still old: ${og.rows.length} screens`, 'The main job. Each screen below still wears the old design (report Appendix C). The list says which approved home it folds into and how it opens, which house template and layout it moves onto, and whether an approved drawing already shows it.', `${talHtml(og.rows)}${og.html}`)}
${section(`Forward-only: ${p.counts.fwd + p.counts.merge} addresses, each with its one target`, 'One hop each, never to the homepage by default. Grouped by the home they land on.', p.groups.map((g) => fwdBlock(g, admin)).join(''))}
${section('Everything else in this area', '', `${tally(p)}<details class="rest"><summary>${restCount} kept addresses that are not on the old list: already on the new design, a pop-up twin, a token link or an internal route</summary>${usedKeys(p)}${p.groups.map(restBlock).join('')}</details>`)}
${redirectsFor(AREA_OF[o.key])}${o.extra || ''}`;
  const today = `${section('Today, by lane', o.todayLine, laneTable(AREA_OF[o.key]))}${o.todayExtra || ''}`;
  const notes = `<h3>What this board illustrates</h3>${ul(...o.illustrates)}${o.ruled ? `<h3>Already ruled (not a question)</h3><ul class="ruled">${o.ruled.map(([d, t]) => `<li><span>${d}</span><span>${t}</span></li>`).join('')}</ul>` : ''}<h3>How the rows were placed</h3>${ul(COMMON_NOTE, ...(o.placedNotes || []))}<h3>Not placed</h3>${ul(...(p.unplaced.length ? p.unplaced.map((r) => c(r.url)) : ['Every SITE.draft row of this area is placed.']), ...(o.notPlaced || []))}<h3>Questions for the owner (yes or no)</h3>${o.questions.length ? ul(...o.questions) : '<p>None left on this board. The questions on each drawn screen are on its <code>draw-</code> board.</p>'}`;
  return page({ file: `${o.key}.html`, tabTitle: `${o.name} site map`, title: o.name, kind: o.kind, lede: o.lede, r0: o.r0, target, today, notes, hub: o.hub });
}

// ───────── the six people ─────────
const doneShot = (f, t, o = {}) => shot(f, t, { ...o, done: true });
const visitor = () => personBoard({
  key: 'visitor', name: 'Visitor', kind: 'Person 1 of 6',
  lede: 'Someone who has not signed in. The front page and its top bar are done and approved (20 Nov) and stay as they are. The work is behind them: the public pages that are still old, and the addresses that only forward.',
  r0: ['66 kept public URLs. Approved 20 Nov: the front page v6, with ☰ menu · wordmark · one quiet "Sign in". Several doors still lead to the same thing: 12 old feature pages, 5 <code>/tour</code> pages, the try pages and the Tagalog copies (§ 2.1, 2.2).',
    'The old public pages moved onto the public template, and one home for each demo.',
    'This board only maps addresses: 21 forward and 2 merge, each in one hop.'],
  homeLine: 'Already designed and approved; shown small. This board changes nothing here. Public signed-out pages are light only today (house standard K2.4).',
  frames: strip(
    doneShot('public-front', 'The front page', { note: 'Top bar: ☰ menu · SETNAYAN · one quiet "Sign in". Menu rows: Start your event — free · Plans · Features · For suppliers · For coordinators · Help.' }),
  ),
  todayLine: 'The 89 public rows of SITE.draft, by the lane the audit gave each.',
  todayExtra: section('What is doubled today', '', `<div class="notes">${ul('12 older feature pages repeat <code>/features/[slug]</code>, each with its own canonical, so search sees two pages per feature (§ 2.1).', 'Five <code>/tour</code> pages show an older demo; two of them show empty results (§ 2.2).', '<code>/sample</code> is dark behind its switch, so its doors lead nowhere today (§ 2.2).', 'Footer and article links named "Suppliers" point at the signed-in Discover; signed-out readers belong on <code>/suppliers</code> (§ 2.4).')}</div>`),
  illustrates: ['<b>§ 8.1 Visitor</b>: the approved front page v6 stays; one door per feature, each demo opened from its feature.', '<b>W3</b> (D-W3): every old URL forwards in one hop; the redirect-only table is shown as the audit judged it.', '<b>W8</b> (D-W8): features, supplier lists, help and pricing come from data; the Tagalog pages are the same data.', '<b>W11</b> and <b>W9</b>: the sign-in card and the event start are on the flows board, as approved.', '<b>D-F1, D-F2, D-F3, D-M1, D-M2</b>: the forwards and merges listed under Features and Home.'],
  ruled: VIS_RULED,
  placedNotes: ['The groups below sort the public addresses by job (features, pricing, suppliers, articles, help). They do not claim a top-bar slot: the approved bar has none.', 'Seven rows that SITE.draft files under public belong to a supplier or a signed-in host. They are listed under "Links for other people" and named again on that person\'s board.'],
  notPlaced: ['The Tagalog pages are listed beside their English twins; W8 says they are drawn from the same data.', 'The approved front page says in its own notes that Pricing and Features were drawn but not approved with it, so no frame of them is shown.'],
  questions: VIS_Q,
});

const sub = (t) => `<div class="sub">${t}</div>`;
const guest = () => personBoard({
  key: 'guest', name: 'Guest', kind: 'Person 2 of 6', hub: true,
  lede: 'One link, <code>/[slug]</code>. A guest never signs in. The frames below are the approved Event Hub drawings; the lists say where every guest address lands.',
  r0: ['41 kept URLs: Event Hub pages, Papic, pay, receipts and join links. Approved drawings: the guest Event Hub (1 Dec) and its way out and "Leave this event" (3 Dec).',
    'One look for every link with a token (W2). No approved drawing yet shows reply, seat, venue and E-Gifts opening on top of the Event Hub (W1).',
    'This board only maps addresses: which stay on <code>/[slug]</code>, which are token links, which forward. 3 addresses forward.'],
  homeLine: 'Already designed and approved; shown small. This board changes nothing here. The Event Hub wears the couple\'s theme, so there is no dark frame.',
  frames: strip(
    doneShot('guest-hub', 'The Event Hub, as a guest', { note: 'Cover, names and date first. No Account button for a guest.' }),
    doneShot('guest-hub-exit', 'A way out', { note: '"‹ SETNAYAN" top-left, for signed-in members only.' }),
    doneShot('guest-me-leave', 'Me', { note: 'Find your seat, Change my reply and "Leave this event" sit here.' }),
    placeholder('Seat, venue and E-Gifts on top of the Event Hub', 'Reply is already a sheet on a phone (15 Oct). W1 asks the same for these three; not drawn.', { w: 140, h: 303 }),
  ),
  todayLine: 'The 44 guest rows of SITE.draft, by lane.',
  todayExtra: section('What is rough today', '', `<div class="notes">${ul('Dead ends with no way back: <code>/papic/guest</code>, <code>/papic/pool</code>, <code>/papic/decorate</code>, <code>/[slug]/seat</code>, <code>/[slug]/everyone</code>, <code>/[slug]/pabuya</code> (§ 2.10, E8).', 'One invalid-token state is drawn five ways (§ 2.10).', '<code>/[slug]/find-my-table</code> draws the same seat as <code>/[slug]/find-seat</code>.')}</div>`),
  illustrates: ['<b>§ 8.1 Guest</b>: one link, everything on top.', '<b>W1</b> (D-W1): the hub pages become sheets and risen tools; their URLs stay as deep links. Not yet drawn or approved.', '<b>W2</b> (D-W2): the 17 token links listed under "Links with a token".', '<b>W12</b> (D-W12): one receipt look for the three receipt addresses.', '<b>D-F6</b>: <code>/[slug]/find-my-table</code> forwards to <code>/[slug]/find-seat</code>.'],
  ruled: GUEST_RULED,
  placedNotes: ['Sheet or full tool for each hub page is this board\'s proposal for W1, to confirm per row. The approved drawings do not show them opening on top.', 'The bottom bar changes with the stage of the event (rulings of 15 Oct and 24 Nov), so the frames show different bars.'],
  notPlaced: ['§ 8.1 lists a "pass" among the things that open on top. SITE.draft has no pass URL; the audit names the door pass inside <code>/[slug]/find-seat</code>.', '<code>/join/crew/[token]</code> and <code>/panood/cam/[token]</code> are in the guest area of SITE.draft but serve a supplier\'s crew and a camera operator. They are listed here and named again on the coordinator and photographer board.'],
  questions: GUEST_Q,
});

const host = () => personBoard({
  key: 'host', name: 'Host', kind: 'Person 3 of 6',
  lede: 'The couple, co-hosts and helpers. Two homes, both already designed and approved: the event (five tabs) and My Home. This board shows those drawings and maps every host address onto them.',
  r0: ['99 kept screens under 140 addresses. Approved: the event dashboard (1 Dec), Today (3 Dec), Suppliers (3 Dec), My Home, People and Discover (2 Dec).',
    'Nothing to design here. About 21 addresses still reach the Event Hub Maker, six in two hops (§ 2.6).',
    'This board only maps addresses: 39 forward and 2 merge, one hop each; every kept address is listed under the approved tab it belongs to.'],
  homeLine: 'Already designed, approved and easy to move around; shown small. This board changes nothing here.',
  frames: `${sub('The event: Today · Guests · Suppliers · Hub · Memories')}${strip(
    doneShot('host-today-dark', 'Today', { note: 'Five facts, each a door: days to go · coming · to pay · next on the schedule · your plan. Then Needs you today.' }),
    doneShot('host-today-pinned', 'Today, scrolled', { note: 'The band shrinks to the one pinned row.' }),
    doneShot('host-guests-light', 'Guests', { note: '"Needs you" first. Seats on the top row for weddings.' }),
    doneShot('host-guests-dark', 'Guests'),
    doneShot('host-suppliers-light', 'Suppliers', { note: 'Find and My list. Chat stays on the top bar.' }),
    doneShot('host-suppliers-dark', 'Suppliers'),
    doneShot('host-hub-light', 'Hub', { note: 'The page edited in place: Look · Pages · Tools.' }),
    doneShot('host-hub-tools', 'Hub › Tools', { note: 'Services, Prints and Studio open from here.' }),
    doneShot('host-memories-light', 'Memories', { note: 'Unchanged. The Papic block on top.' }),
  )}${sub('My Home: Home · People · Memories · Discover')}${strip(
    doneShot('myhome-light', 'My Home', { note: 'A home of its own. The shop row sits first under the photo.' }),
    doneShot('myhome-dark', 'My Home'),
    doneShot('myhome-people', 'My Home › People', { note: 'One list, "Needs you" on top.' }),
    doneShot('myhome-discover', 'My Home › Discover'),
    doneShot('myhome-desktop', 'My Home, desktop', { wide: true, note: 'The rail\'s top level is the phone bar (sidebar rule, 2 Dec).' }),
  )}`,
  todayLine: 'The 140 host rows of SITE.draft, by lane.',
  todayExtra: section('What is doubled today', '', `<div class="notes">${ul('About 21 addresses reach the Maker; its own rows point at six stand-alone copies (§ 2.6).', 'Two "add a guest" forms, and two homes for one guest card (§ 2.6).', '<code>galleries</code> repeats Memories.', 'Three ways to create an event beside onboarding (W9).')}</div>`),
  illustrates: ['<b>§ 8.1 Host</b>: 5 tabs. § 8.1 adds "+ Account"; the approved 2 Dec drawing makes My Home a home of its own instead, so this board follows the drawing.', '<b>W1</b> (D-W1): every other screen is a sheet, a view or a risen tool; the address stays as a deep link.', '<b>W7</b> (D-W7): one editor per thing; the addresses under Hub forward into <code>launch?open=&lt;row&gt;</code>.', '<b>W3</b> (D-W3): 39 forwards, one hop each.', '<b>D-F4, D-F5, D-F7, D-M3, D-M4</b>: the forwards and merges listed under Hub, Guests, Memories and Today.'],
  ruled: HOST_RULED,
  placedNotes: ['Each tab holds what its approved drawing shows. Where the drawing does not show a page, the page sits under the tab the shipped menu lights for it (<code>lib/customer-menu.ts</code>), marked by how this board proposes it opens.', 'Sheet or full tool is this board\'s proposal for W1, to confirm per row: makers, live consoles and step-by-step setups rise; lists, records and settings are sheets.', 'The Today drawing\'s light phone frames collapse when opened in a browser (a class in the file lays the phone out as a row). The dark frame is shown; the corpus file was not edited.'],
  notPlaced: ['Seven retired-product and flag-off pages are marked Held, not placed as new sheets (D-R5, D-M12).', 'Today\'s fifth fact, "your plan", opens "the plan screen" (3 Dec). The audit does not say which address that is, so no row is tied to it.', 'The sidebar rule (2 Dec) is the owner\'s; its drawing <code>prototypes/sidebar_rule_2026-12-02/</code> has no approval row yet, so no rail frame is shown beyond My Home\'s approved desktop frame.'],
  questions: HOST_Q,
});

const supplier = () => personBoard({
  key: 'supplier', name: 'Supplier', kind: 'Person 4 of 6',
  lede: 'A shop and its team. Five tabs, already designed and approved on 1 Dec. There is no Menu place. This board shows that drawing and maps every supplier address onto it.',
  r0: ['78 kept screens under 105 addresses. Approved 1 Dec: Today · Clients · Service cards · Shop · Portfolio. 20 stub pages still forward, five through a second hop (§ 2.9).',
    'Nothing to design here. Live doors still point at stubs (five to <code>/vendor-dashboard/verify</code>, five to <code>/vendor-dashboard/clients</code>).',
    'This board only maps addresses: 27 forward, one hop each. No merge and no delete.'],
  homeLine: 'Already designed and approved; shown small (the drawing\'s own shots). This board changes nothing here.',
  frames: strip(
    doneShot('supplier-today-light', 'Today', { note: 'The to-do list. Checklist icon, no reply rows.' }),
    doneShot('supplier-today-dark', 'Today'),
    doneShot('supplier-clients', 'Clients', { note: 'The only tab with an unread count.' }),
    doneShot('supplier-cards', 'Service cards', { note: 'The cards and one "Add a service card".' }),
    doneShot('supplier-cards-gear', 'Service cards ⚙', { note: 'Bundles · Offers · Card forms · Payment plans · Categories · Trade requests · Tools.' }),
    doneShot('supplier-shop', 'Shop', { note: 'The public page edited in place, plus six tools.' }),
    doneShot('supplier-folio', 'Portfolio'),
    doneShot('supplier-avatar', 'The photo', { note: 'Only Settings, My Home and Sign out.' }),
    doneShot('supplier-desktop', 'Shop, desktop 1280', { wide: true }),
  ),
  todayLine: 'The 105 supplier rows of SITE.draft, by lane.',
  todayExtra: section('What is rough today', '', `<div class="notes">${ul('Five two-hop chains through stub pages (§ 2.9).', 'An email\'s chat link lands on the Clients list, not the chat (flows board, W13).', 'Three editors of the shop\'s one public page: Shop, Your page and Your details (D-M8).', 'Sixteen pop-up twins and slot clearers are routes, not places; they are marked Inside.')}</div>`),
  illustrates: ['<b>§ 8.1 Supplier</b>: 5 tabs. § 8.1 adds "+ Menu"; the approved 1 Dec drawing has no Menu, so this board follows the drawing.', '<b>W1</b> (D-W1): the client card, contracts and tools open on top; the card maker and the day-of console rise.', '<b>W3</b> (D-W3): 27 forwards, one hop each, with the five chains cut.', '<b>W10</b> and <b>W13</b>: the chat and the email link are on the flows board.', '<b>W2</b>: the claim, lock and fit links are listed on the visitor board (SITE.draft files them under public).'],
  ruled: SUP_RULED,
  placedNotes: ['Each tab holds what the approved drawing shows: Clients ⚙ holds Money; Service cards ⚙ holds Bundles, Card forms and Trade requests; Shop holds Business, Promote, Toolkit, Badges, Plan and Settings; Settings holds Your page, Papers, Getting paid, Notifications and Team.', 'Pages the drawing does not show sit under the tab the shipped claims light for them (<code>vendor-nav-destinations.ts</code>).'],
  notPlaced: ['<code>/vendor-dashboard/manpower</code> is kept by address with no door (owner, 9 Nov). It is marked Held under Shop.', 'The claim, lock and fit links (<code>/vendor/claim/[token]</code>, <code>/vendor/lock/[token]</code>, <code>/vendor/fit/[ref]</code>) and <code>/i/[slug]</code> are supplier links that SITE.draft files under public; see the visitor board.'],
  questions: SUP_Q,
});

const admin = () => personBoard({
  key: 'admin', name: 'Admin', kind: 'Person 6 of 6',
  lede: 'Queues first, then one place per job. Both are already designed and approved: the five tabs (13 Nov), Focus | Full (14 Nov) and the regrouping (17 Nov). This board shows them and maps every admin address.',
  r0: ['45 kept and 82 forwarding addresses. Approved: Focus opens on what needs you; Full has Work · Money · People · Catalogue · Insights; Setup sits under the photo. A second, older menu still drives search (§ 2.5).',
    'Nothing to design here. Fabric types and Makers have no door but the Studio rail.',
    'This board only maps addresses: 82 forward and 1 merges. Four in-page menus go (D-PD2).'],
  homeLine: 'Already designed and approved; shown small. This board changes nothing here.',
  frames: strip(
    doneShot('admin-focus', 'Focus', { note: 'What needs you, with money and papers first. No bottom bar; the Focus | Full switch sits in the top bar.' }),
    doneShot('admin-card', 'A card, opened from Focus', { note: 'One record at a time; back names Focus.' }),
    doneShot('admin-work', 'Full · Work', { note: 'The five tabs. One Queue, picked by Kind ▾.' }),
    doneShot('admin-money', 'Full · Money'),
  ),
  todayLine: 'The 128 admin rows of SITE.draft, by lane.',
  todayExtra: section('What is doubled today', '', `<div class="notes">${ul('Two navigations: the live one (7 places, 18 pages, 102 views) and a legacy one (83 links) that drives search (§ 2.5).', 'Four in-page pickers repeat the menu: the Studio rail, the Ugat tab strip, the Payments pills and the People chips.', 'Three forward chains: <code>/admin/notifications</code>, <code>/admin/npc-readiness</code> and <code>settings?tab=notifications</code>.', 'Help appears twice under the avatar (<code>/admin/ask</code> and <code>/admin/help/guides</code>).')}</div>`),
  illustrates: ['<b>§ 8.1 Admin</b>: queues first, then one place per job. Already the approved design.', '<b>W3</b> (D-W3): 82 forwards. Admin forwards are 307 today on purpose; D-R2 asks whether they stay 307.', '<b>W6</b> (D-W6, D-PD1): fewer confirms; a record\'s dangers sit under one "Account actions".', '<b>D-N1</b>: one navigation. <b>D-M5</b>: <code>/admin/ask</code> merges into Team help. <b>D-M10, D-M11</b>: new and edit pages become sheets and folds.'],
  ruled: ADM_RULED,
  placedNotes: ['The places and the page names are the live menu (<code>lib/admin/admin-pages.ts</code>), which is the build of the approved drawings.', 'Open-one pages (a person, a shop, an event, a venue, a case) are listed as sheets over their list; that part is this board\'s proposal for W1.'],
  notPlaced: ['<code>/admin/secrets</code> forwards; the audit could not read its body.'],
  questions: ADM_Q,
});

// The coordinator and the photographer have no rows of their own: they are seats in the same event.
const xref = (rows) => `<ul class="ul">${rows.map(([u, kind, why]) => `<li>${c(u)}${k(kind)}<span class="why">${why}</span></li>`).join('')}</ul>`;
const coordinator = () => {
  const target = `${section('A seat in the same event', 'A coordinator is a supplier (owner, 30 Nov). The seat follows the booked card, and the hosts\' access approval is the consent. No separate area.', strip(
    doneShot('supplier-clients', 'The shop is the coordinator\'s home', { note: 'A coordinator is a supplier (owner, 30 Nov). The booked event is a row of Clients.' }),
    doneShot('coord-seat-light', 'The hosts\' event, from a coordinator seat', { note: '"Coordinating" with the couple\'s names on top, and "Back to your shop". Payments and Memories are the hosts\' own.' }),
    doneShot('coord-seat-dark', 'The hosts\' event, from a coordinator seat'),
    doneShot('coord-payments', 'Payments due, view only', { note: '"Remind the hosts", once a day. Only the hosts log or pay.' }),
    placeholder('The door from the client card', 'The "Their event" drawing of 21 Nov still awaits the owner\'s verdict.'),
    placeholder('Photographer', 'No drawing of a photographer\'s seat exists.'),
  ))}
${section('The screens this seat uses', 'None of these is a new place. Each is a row on another board; it is named here so the seat is whole. The reason is the audit\'s.', `
<details class="grp" open><summary><h3>Getting the seat</h3></summary>${xref([
    ['/for-coordinators', 'page', 'Coordinator front page (visitor board).'],
    ['/open-shop', 'step', 'The one sign-up door: a coordinator opens a shop (supplier board).'],
    ['/dashboard/[eventId]/access-requests', 'sheet', 'Host answers coordinator access asks (host board, Guests).'],
    ['/host/accept/[token]', 'link', 'Co-host invite door (host board, Guests).'],
  ])}</details>
<details class="grp" open><summary><h3>Inside the event, with fewer controls</h3></summary><p>From the decision log: on the day a coordinator has the timeline, the seat plan, the supplier list and guest check-in. Only a host books or pays.</p>${xref([
    ['/dashboard/[eventId]/schedule', 'view', 'Run of show and Preparation (host board, Today).'],
    ['/dashboard/[eventId]/guests?gview=seats', 'view', 'Seat plan view of Guests (host board, Guests).'],
    ['/dashboard/[eventId]/vendors', 'home', 'Suppliers tab (host board).'],
    ['/dashboard/[eventId]/guests/checkin', 'rise', 'Door check-in desk, roles honest (host board, Guests).'],
    ['/dashboard/[eventId]/details', 'sheet', 'Helper read-only record (host board, Today).'],
    ['/dashboard/[eventId]/details/field/[row]', 'sheet', 'Helper field view (host board, Today).'],
    ['/dashboard/[eventId]/hosts', 'view', 'Helper-without-guest-list view (host board, Guests).'],
    ['/dashboard/[eventId]/find-date', 'sheet', 'Renders for coordinators and no-Hub types (host board, Today).'],
    ['/dashboard/[eventId]/live', 'rise', 'Memory lane and wall console, couple or coordinator (host board, Memories).'],
    ['/dashboard/[eventId]/event-qr', 'sheet', 'Crew device QR (host board, Guests).'],
  ])}</details>
<details class="grp" open><summary><h3>From the shop side</h3></summary>${xref([
    ['/vendor-dashboard/clients/[eventId]', 'sheet', 'The client card (supplier board, Clients).'],
    ['/vendor-dashboard/clients/[eventId]/their-event/[part]', 'sheet', 'One part of the couple\'s event, opened alone from chat (supplier board, Clients).'],
    ['/vendor-dashboard/on-the-day', 'view', 'Set up each booked event (supplier board, Clients).'],
    ['/vendor-dashboard/on-the-day/live/[eventId]', 'rise', 'Day-of console (supplier board, Clients).'],
  ])}</details>
<details class="grp" open><summary><h3>Photographer and crew</h3></summary>${xref([
    ['/vendor-dashboard/on-the-day/live/[eventId]/papic', 'rise', 'Supplier Papic and the event album (supplier board, Clients).'],
    ['/vendor-dashboard/clients/[eventId]/editorial-media', 'sheet', 'Recommended pick uploads day-of media (supplier board, Clients).'],
    ['/dashboard/[eventId]/studio/photo-delivery', 'sheet', 'Photo delivery release choice, set by the host (host board, Memories).'],
    ['/dashboard/[eventId]/studio/papic/crew', 'sheet', 'Papic crew QR and link (host board, Memories).'],
    ['/join/crew/[token]', 'link', 'Supplier crew QR landing (guest board, Links with a token).'],
    ['/panood/cam/[token]', 'link', 'Camera-operator join link (guest board, Links with a token).'],
    ['/panood/control/[eventId]', 'rise', 'Live Watch controller (host board, Hub › Tools).'],
  ])}</details>`)}`;
  const today = section('Today', 'SITE.draft has no coordinator or photographer area, so there is no count to show. § 8.1 says: "Seats inside the same event."', `<div class="notes">${ul('A coordinator is a supplier (owner, 30 Nov): the shop is their home, on the supplier board.', 'The seat opens on every way into booked, and follows the booked card (DECISION_LOG, 1 Dec).', 'Booking, then the booking fee, then the coordinator asks for access, then the hosts approve at <code>/dashboard/[eventId]/access-requests</code> (DECISION_LOG, 1 Dec).', 'The coordinator and team audit is on branch <code>audit/design-2026-12-06-team</code>; this board did not re-read it screen by screen.')}</div>`);
  const notes = `<h3>What this board illustrates</h3>${ul('<b>§ 8.1 Coordinator / photographer</b>: the same event screens with fewer controls; no separate area.', '<b>W1</b>: no new home is added for this person.', '<b>W10</b>: the chat thread is the same for this seat (flows board).')}<h3>Already ruled (not a question)</h3><ul class="ruled">${COORD_RULED.map(([d, t]) => `<li><span>${d}</span><span>${t}</span></li>`).join('')}</ul><h3>How the rows were placed</h3>${ul('Every row here is a cross-reference to a row on the host, supplier, guest or visitor board. Nothing is counted twice.', 'What a coordinator can open is the 21 Nov ruling and its approved drawing, not designed here.')}<h3>Not placed</h3>${ul('The "Their event" door: its 21 Nov drawing still awaits the owner\'s verdict, so the door is a grey placeholder.', 'A photographer has no drawing and no screens of their own in SITE.draft beyond Supplier Papic, editorial media and the crew and camera links.')}<h3>Questions for the owner (yes or no)</h3>${ul('Q-C1. The only way into the hosts\' event is the coordinator\'s own shop (Clients), never a second dashboard. Yes?', 'Q-C3. A photographer needs nothing beyond Supplier Papic, editorial media, and the crew and camera links. Yes?')}`;
  return page({ file: 'coordinator.html', tabTitle: 'Coordinator site map', title: 'Coordinator and photographer', kind: 'Person 5 of 6', lede: 'A seat inside the hosts\' event. Already ruled and drawn on 21 Nov: everything except media files and payments. No separate area.',
    r0: ['A coordinator is a supplier; their seat opens when their card is booked and the hosts allow access. A photographer works from the booked event in their shop.', 'Nothing to add: § 8.1 asks for no new area.', 'No new home. This board only names the rows of the other boards that this seat uses.'], target, today, notes });
};

// ───────── flows ─────────
const flow = (n, w, d, title, line, frames, urls) => `<section class="sec"><div class="flowhead"><h2>${n} · ${title}</h2><span class="wl">${w}</span><span class="wl">${d}</span></div><p>${line}</p>${frames}${urls ? `<details class="grp" open><summary><h3>Addresses in this flow</h3></summary>${urls}</details>` : ''}</section>`;
const st = (n, t) => `${n} · ${t}`;
const flows = () => {
  const target = [
    flow(1, 'W2', 'D-W2', 'A link with a token', 'Valid goes straight in, with the right sheet open. Ended shows one card and who to ask. Used asks to sign in. The addresses stay: they are on printed QR codes and in sent emails.', strip(
      shot('guest-hub', 'A · Valid: straight in', { note: 'No card at all. The link lands on the Event Hub, as approved.' }),
      fr('pub', 'B · Ended: one card', F.tokEnded(), { h: 606, note: 'Nothing like this is drawn anywhere yet. The name is read from the event.' }),
      fr('pub', 'C · Used: sign in', F.tokUsed(), { h: 606, note: 'One main button, to <code>/login</code>.' }),
    ), xref([
      ['/claim/[token]', 'link', 'Alaga claim link.'], ['/join/[eventId]', 'link', 'Poster and token join entry.'], ['/join/crew/[token]', 'link', 'Supplier crew QR landing.'],
      ['/papic/join/[token]', 'link', 'Every Papic QR.'], ['/papic/me/[token]', 'link', 'Guest\'s own photos.'], ['/papic/order/[token]', 'link', 'Guest\'s own order.'], ['/papic/seat/[token]', 'link', 'The one camera, seat mode.'], ['/papic/claim/[token]', 'link', 'Seat claim link.'],
      ['/panood/cam/[token]', 'link', 'Camera-operator join link.'], ['/vendor/claim/[token]', 'link', 'Emailed shop claim link.'], ['/vendor/lock/[token]', 'link', 'Date-lock code page.'], ['/vendor/fit/[ref]', 'link', 'Supplier fit page by ref.'],
      ['/samahan/join/[token]', 'link', 'Group invite accept.'], ['/3d_plan/demo/[token]', 'link', 'QR leg of the 3D demo.'], ['/papic/demo/[token]', 'link', 'QR leg of the Papic demo.'], ['/panood/demo/[token]', 'link', 'QR leg of the Live Watch demo.'],
    ])),
    flow(2, 'W9', 'D-W9', 'Start an event', 'Already ruled and drawn: pick the type, answer its steps one at a time, see the event, and sign in only to save it. W9 proposes a shorter path; it is not drawn.', strip(
      shot('public-front', '1 · Pick the event type', { note: 'The picker on the front page and at <code>/start</code>. No account is needed (25 Oct).' }),
      shot('start-wedding-1', '2 · The type\'s own steps', { note: 'One question per step. Each type keeps its own steps (10 Nov).' }),
      shot('start-date', '3 · When, or not decided yet', { note: '"Not decided yet" is an answer.' }),
      shot('start-done', '4 · The event exists', { note: 'Then "Go to my dashboard".' }),
      shot('signin-light', '5 · The account, at save', { note: 'Saving links by signing in (25 Oct).' }),
      placeholder('W9\'s shorter path', 'Kind, when or "not yet", a name, then the event. Not drawn: it needs its own drawing and the owner\'s OK (§ 8.5).', { w: 390, h: 640 }),
    ), xref([
      ['/start', 'page', 'Public event-type picker before sign-up.'], ['/onboarding/[type]', 'step', 'The one wizard, steps as data.'], ['/onboarding/wedding', 'step', 'Wedding onboarding; fewer steps.'],
      ['/onboarding/simple', 'step', 'W9: forwards into <code>/onboarding/[type]</code>.'], ['/dashboard/create-event', 'rise', 'W9: forwards into <code>/onboarding/[type]</code>.'], ['/dashboard/[eventId]', 'home', 'Today: where the new event opens.'],
    ])),
    flow(3, 'W10', 'D-W10', 'One chat thread for every seat', 'Already approved as Unichat v3 (20 Nov): host, supplier and coordinator share one thread, and a tool posts one card. W10 adds group chat and one build for every seat.', strip(
      shot('chat-supplier', 'Supplier seat', { note: 'The same thread. Tools open from ＋ and post one card.' }),
      shot('chat-host', 'Host seat', { note: 'The same thread and the same card.' }),
      shot('chat-coordinator', 'Coordinator seat'),
      shot('host-suppliers-chat', 'The quote, in chat', { note: 'A booking is made only here: Lock this deal, then the reservation fee.' }),
      placeholder('Group chat in the same thread', 'W10 names group chat too. No approved drawing shows it in this thread.', { w: 372, h: 640 }),
    ), xref([
      ['/dashboard/[eventId]/messages', 'view', 'The host\'s chats list.'], ['/dashboard/[eventId]/messages/[threadId]', 'rise', 'One chat thread.'], ['/dashboard/[eventId]/vendors/[vendorId]/workspace', 'rise', 'Booked supplier workspace.'],
      ['/vendor-dashboard/messages', 'view', 'The supplier\'s chats.'], ['/vendor-dashboard/messages/[threadId]', 'rise', 'One chat.'], ['/samahan/chat/[threadId]', 'page', 'Signed-in group chat.'], ['/samahan/chat/new', 'page', 'Hosts-only new group.'],
    ])),
    flow(4, 'W11', 'D-W11', 'One door to sign in or sign up', 'Approved 24 Nov: one sign-in card and a Create account card, then the one name card. W11 proposes a single email-first door; it is not drawn.', strip(
      shot('signin-light', 'Sign in', { note: '<code>/login</code>, and the pop-up over any page.' }),
      shot('signin-dark', 'Sign in'),
      shot('signup-light', 'Create account', { note: '<code>/signup</code>.' }),
      shot('signup-you', 'How should we call you?', { note: '<code>/signup/you</code>, the one name card.' }),
      placeholder('W11\'s one door', 'Type your email; we know if you are new. Not drawn: it needs its own drawing and the owner\'s OK (§ 8.5).', { w: 390, h: 640 }),
    ), xref([
      ['/login', 'page', 'Sign in; handles both.'], ['/signup', 'page', 'W11: forwards to <code>/login</code>.'], ['/signup/you', 'step', 'The name card after sign-up.'], ['/forgot-password', 'page', 'Password reset request.'], ['/reset-password', 'page', 'Password reset.'], ['/signin, /sign-in', 'fwd', 'Already forward to <code>/login</code>.'],
    ])),
    flow(5, 'W12', 'D-W12', 'One receipt look', 'The payment page and its Paid screen are approved (21 Nov). W12 asks for one receipt slip for an order, a payment and a fee; that slip has no drawing yet. The three addresses stay, because they are in emails.', strip(
      shot('pay-stage', 'The one payment page', { note: '<code>/pay/[reference]</code>. The amount is the one focal point.' }),
      shot('pay-paid', 'Paid, with the receipt', { note: 'Where every purchase ends.' }),
      placeholder('One receipt slip', 'For an order, a payment and a fee. No approved drawing exists; the ruled wording is "Paid. This is your receipt." (Q-F5).', { w: 390, h: 640 }),
    ), xref([
      ['/receipts/order/[orderId]', 'page', 'Same slip before payment; forwards once paid.'], ['/receipts/[receiptId]', 'page', 'Paid receipt slip.'], ['/receipts/payment/[paymentId]', 'page', 'Supplier-payment receipt for hosts.'], ['/pay/[reference]', 'page', 'The one payment page.'],
    ])),
    flow(6, 'W13', 'D-W13', 'An email link lands on the right screen', 'One tap from the email to the thing it is about. The audit\'s own example: a supplier\'s chat email lands on the Clients list today. No screen changes; only the link does.', strip(
      shot('supplier-clients', 'Today: the link lands on the list', { note: 'The link goes to a forwarding stub, then Clients, not the chat.' }),
      shot('chat-supplier', 'Target: the chat itself', { note: 'Built with <code>lib/routes.ts</code>; a guard fails a typed path.' }),
    ), xref([
      ['/vendor-dashboard/clients', 'fwd', 'Today\'s email target; a stub that forwards to the Clients tab.'], ['/vendor-dashboard/messages/[threadId]', 'rise', 'Where the email should land.'],
    ])),
  ].join('');
  const today = section('Today', 'What each flow replaces, from § 8.2 and § 8.3.', `<div class="tw"><table class="map"><thead><tr><th>Flow</th><th>Today</th><th>Target</th></tr></thead><tbody>
<tr><td>Token link</td><td>One invalid-token state drawn five ways (§ 2.10)</td><td>One token look and one resolver</td></tr>
<tr><td>Start an event</td><td>4 inserts, 3 wizards</td><td>1 creator, 1 wizard</td></tr>
<tr><td>Chat</td><td>4 thread builds</td><td>1 thread template</td></tr>
<tr><td>Sign in</td><td><code>/login</code> and <code>/signup</code> are two doors</td><td><code>/login</code> handles both</td></tr>
<tr><td>Receipt</td><td>3 receipt addresses, each its own look</td><td>One receipt template and one reader</td></tr>
<tr><td>Email link</td><td>Typed paths; some land on a list</td><td>Every link built with <code>lib/routes.ts</code></td></tr></tbody></table></div>`);
  const notes = `<h3>What this board illustrates</h3>${ul('<b>W2</b> (D-W2), <b>W9</b> (D-W9), <b>W10</b> (D-W10), <b>W11</b> (D-W11), <b>W12</b> (D-W12), <b>W13</b> (D-W13).', 'Where a flow is already approved, its approved frames are shown. Where a W line asks for something no drawing shows, a grey placeholder says so.', 'Only two frames are drawn here, both marked as proposals: the ended and the used token card.', 'W9, W10 and W11 each need their own drawing and the owner\'s OK before any build (§ 8.5). They are grey placeholders here, not proposals.')}<h3>Already ruled (not a question)</h3><ul class="ruled">${FLOW_RULED.map(([d, t]) => `<li><span>${d}</span><span>${t}</span></li>`).join('')}</ul><h3>Not placed</h3>${ul('<code>/host/accept/[token]</code> and <code>/i/[slug]</code> are links with a token that W2 does not name. They are left off flow 1 until the owner says.', 'The supplier claim door was approved on 19 Nov as an artifact only; it is not saved under prototypes, so no frame of it is shown.', 'The approved sign-in card sits on a photo of a couple; it is shown as drawn.')}<h3>Questions for the owner (yes or no)</h3>${ul(...FLOW_Q)}`;
  return page({ file: 'flows.html', tabTitle: 'Cross-person flows', title: 'Flows across people', kind: 'Six flows', hub: true, lede: 'Six things more than one person does. Most are already designed and approved; each flow shows those drawings, then says what its W line would add.',
    r0: ['Approved already: the type picker and the onboarding steps (25 Oct, 10 Nov), Unichat v3 (20 Nov), the pay page (21 Nov), the sign-in card (24 Nov). In code each still has several builds: 4 chat threads, 3 wizards.', 'A card for a link that has ended; one receipt slip; group chat in the same thread.', 'W2, W9, W10, W11, W12, W13 mapped onto the approved drawings. No table, reader or guard is removed.'], target, today, notes });
};


// ───────── old pages: the main board ─────────
const oldBoard = () => {
  const t = cnt(OLD);
  const inputs = ['all', ...PEOPLE5.map((x) => x[0])].map((key, i) => `<input class="swi" type="radio" name="pf" id="pf-${key}"${i ? '' : ' checked'}>`).join('');
  const labels = `<div class="sw pfs" role="tablist"><label for="pf-all">All ${OLD.length}</label>${PEOPLE5.map(([key, n]) => `<label for="pf-${key}">${n} ${OLD.filter((r) => r.pkey === key).length}</label>`).join('')}</div>`;
  const secs = PEOPLE5.map(([key, n]) => { const og = oldGroups(key); return `<section class="psec ps-${key}"><h2>${n}</h2>${talHtml(og.rows)}${og.html}</section>`; }).join('');
  const target = `<p class="apfrom re"><b>${TALLY_LINE}.</b> Owner, 6 Dec: <i>"i only used your recommendation but i never read them."</i> The owner's own rulings are batch 2 (five hub and guest pages, "as drawn"), D-M7 (one Documents page), "remove pricing quiz" (<code>/pricing/plan</code> forwards to <code>/pricing</code>) and the Papic demo (it stays, with 5 demo credits; its photos are not saved). Every other 6 Dec approval is provisional: recommendation accepted, not yet reviewed by the owner. Drawings approved before 6 Dec are unchanged.</p>${talHtml(OLD)}
<ul class="keys"><li><span class="dz yes">Approved</span><span>An approved drawing shows this very screen, with its decision-log date. "Approved 6 Dec 2026" is kept only for the five pages of batch 2, which the owner picked "as drawn" themselves.</span></li><li><span class="dz pat">Provisional</span><span>Recommendation accepted, not yet reviewed by the owner. Owner, 6 Dec: <i>"i only used your recommendation but i never read them."</i> The row names the older file, or this set's board.</span></li><li><span class="dz pat">Redraw</span><span>Its answer (the checker's recommendation) differs from the frame. The frame is marked and not redrawn.</span></li></ul>
<p class="lede" style="margin-top:16px">Show one person:</p>${inputs}${labels}${secs}`;
  const byLay = new Map();
  for (const r of OLD) { const key = r.layout ? r.layout[0] : `No layout board: ${r.layoutOther}`; const m = byLay.get(key) || { n: 0, no: 0, file: r.layout ? r.layout[1] : '' }; m.n++; if (r.cover && r.cover.covered !== 'yes') m.no++; byLay.set(key, m); }
  const cells = (x) => `<td class="num">${x.before}</td><td class="num">${x.own6}</td><td class="num">${x.prov}</td><td class="num">${x.redraw}</td>`;
  const today = `${section('By person', 'Counted from report Appendix C. It names the crew join link twice, so the guest line counts that one screen twice.', `<div class="tw"><table class="map"><thead><tr><th>Person</th><th>Drawn</th><th>Approved before 6 Dec</th><th>The owner's own rulings of 6 Dec (batch 2 · the pricing quiz removed)</th><th>Provisional, not yet reviewed</th><th>of all, to redraw to the answer</th></tr></thead><tbody>${PEOPLE5.map(([key, n]) => { const rs = OLD.filter((r) => r.pkey === key); return `<tr><td>${n}</td><td class="num">${rs.length}</td>${cells(cnt(rs))}</tr>`; }).join('')}<tr><td>All</td><td class="num">${OLD.length}</td>${cells(t)}</tr></tbody></table></div>`)}
${section('By layout', 'The house layout each screen moves onto (PR #8811). A layout is drawn once; its screens copy it.', `<div class="tw"><table class="map"><thead><tr><th>Layout</th><th>Board in PR #8811</th><th>Screens</th><th>No approved drawing</th></tr></thead><tbody>${[...byLay].sort((a, b) => b[1].n - a[1].n).map(([n, m]) => `<tr><td>${esc(n)}</td><td class="mono">${m.file}</td><td class="num">${m.n}</td><td class="num">${m.no}</td></tr>`).join('')}</tbody></table></div>`)}`;
  const notes = `<h3>What this board is</h3>${ul('Owner, 5 Dec: <i>"make sure to focus on the pages that are still old."</i> This is that list: every screen in report Appendix C, the 182 screens that still wear the old design.', 'The homes and their tabs are done and approved. Nothing here changes them. Each old screen folds into the home that already exists.')}<h3>Where each column comes from</h3>${ul('<b>Address</b> and <b>What it is</b>: Appendix C and the audit\'s own note in SITE.draft.', '<b>Folds into</b>: the tab of the approved home, and how the screen opens. The tab follows the approved drawing or the shipped menu; sheet or full tool is this set\'s proposal for W1, to confirm per row.', '<b>Template · layout</b>: <code>_src/house-layout-map.json</code>, copied from PR #8811. Where that map has no row for the address, the layout is Appendix C\'s.', '<b>Drawing</b>: a search of the specs corpus on 6 Dec (<code>_src/approved-coverage.json</code>). "Drawn" needs a frame of this very screen in a drawing the decision log says the owner approved; each entry names the file, the frame and the log line.')}<h3>Said plainly</h3>${ul('Seven names in Appendix C are examples or wildcards, not rows of SITE.draft. Each is matched to the row it stands for; <code>/admin/badges</code> has no row at all.', 'Appendix C lists <code>/join/crew/*</code> and <code>/join/crew/[token]</code> separately; they are one screen.', 'Many admin addresses on the list only forward: the old page\'s body is a view of a merged page. They are listed because that body is what still looks old.', 'The drawing search was done by four helper sessions, strictly, and a sample was checked by hand. No person opened every drawing, so check a "Drawn" against its named frame before a build starts.', 'Some approved drawings are in an older look: the host "event pages" batches of 16–17 Nov and several supplier and guest drawings from before the 20 Nov house standard. The note in the Drawing column says so.', 'Twenty screens had an exact frame in the 16–17 Nov "event pages" drawings and six more in the 25 Nov final-check set, with no approval row. The owner approved all 26 on 6 Dec (report § 8.6: 25 host pages and the supplier\'s Deep Search). On 6 Dec the owner accepted the checker\'s recommendation on all 26 (report § 8.6: 25 host pages and the supplier\'s Deep Search).', 'The same day the owner accepted the recommendation on the 51 drawings of this set (visitor 17, guest 11, host 14, supplier 6, admin 3). Each row links to its board, where every question shows the checker\'s recommendation.', 'Owner, 6 Dec: <i>"i only used your recommendation but i never read them."</i> So those rows read Provisional, not Approved. The owner\'s own rulings stay: batch 2 (five hub and guest pages, "as drawn"), D-M7 (one Documents page), "remove pricing quiz" and the Papic demo ruling (it stays, with 5 demo credits; photos are not saved). Report § 8.7 lists what the owner should read first.', 'Three admin screens (Music Maker, Patiktok, songs) are on the list but belong to retired products; D-R5 asks whether they are ever redrawn.')}`;
  return page({ file: 'old-pages.html', tabTitle: 'Pages still old', title: 'Pages that are still old', kind: 'The main job', lede: 'The homes and their tabs are done. These are the screens behind them that still wear the old design, each with the home it folds into, the layout it moves onto, and whether its drawing already exists.',
    r0: [`${OLD.length} screens still wear the old design (report Appendix C). Every one already has a home to fold into and a house layout to move onto.`, `${t.prov} drawings are provisional: the owner accepted the checker's recommendation without reading them. ${t.redraw} frames differ from their answer and are marked to redraw.`, `${TALLY_LINE}. ${t.before} were approved before 6 Dec and ${t.own6} are the owner's own rulings of 6 Dec (batch 2 and the pricing quiz removal). No home, tab or menu changes.`], target, today, notes });
};

// ───────── index: the whole site on one board ─────────
const index = () => {
  const P = [
    { key: 'visitor', name: 'Visitor', then: '<b>66</b> kept public URLs today', home: '/', tabs: 'The approved front page v6: ☰ menu · wordmark · a quiet Sign in. It stays.', top: 'Start: the type picker, no account', shot: 'public-front' },
    { key: 'guest', name: 'Guest', then: '<b>41</b> kept URLs today', home: '/[slug]', tabs: 'One link. A guest never signs in.', top: 'Reply is a sheet. Seat, venue, E-Gifts: not drawn yet', shot: 'guest-hub' },
    { key: 'host', name: 'Host', then: '<b>99</b> kept screens today', home: '/dashboard/[eventId]', tabs: 'Today · Guests · Suppliers · Hub · Memories. My Home is a home of its own.', top: 'Chat on the top bar · services in Hub › Tools', shot: 'host-today-dark' },
    { key: 'supplier', name: 'Supplier', then: '<b>78</b> kept screens today', home: '/vendor-dashboard', tabs: 'Today · Clients · Service cards · Shop · Portfolio. No Menu.', top: 'Settings, My Home and Sign out on the photo', shot: 'supplier-today-light' },
    { key: 'coordinator', name: 'Coordinator', then: 'With the photographer: a seat in the same event', home: 'The hosts\' event, in a seat', tabs: 'Everything except media files and payments', top: 'No separate area', shot: 'coord-seat-light' },
    { key: 'admin', name: 'Admin', then: '<b>45</b> kept, <b>82</b> forward today', home: '/admin', tabs: 'Focus | Full. Full: Work · Money · People · Catalogue · Insights. Setup under the photo.', top: 'One record at a time', shot: 'admin-focus' },
  ];
  const person = (o) => {
    const p = placed[o.key];
    const n = (x) => (p ? p.kinds[x] || 0 : 0);
    const m = mini(o.shot, o.name);
    return `<article class="person"><header><h3>${o.name}</h3><a class="open" href="${o.key}.html" aria-label="Open the ${o.name} board">Open →</a></header><p class="then">${o.then}</p>
<div>${m.html}</div>
<dl class="facts"><dt>Home</dt><dd><span class="ok">Done · approved ${m.when}</span><br><code>${m.src}</code></dd><dt>Address</dt><dd>${o.home.startsWith('/') ? c(o.home) : o.home}</dd><dt>${o.key === 'guest' || o.key === 'coordinator' ? 'Design' : 'Tabs'}</dt><dd>${o.tabs}</dd><dt>On top</dt><dd>${o.top}</dd>${p ? `<dt>Still old</dt><dd class="n">${OLD.filter((r) => r.pkey === o.key).length} screens · ${cnt(OLD.filter((r) => r.pkey === o.key)).left} with no approved drawing</dd><dt>Forward-only</dt><dd class="n">${p.counts.fwd + p.counts.merge} addresses</dd>` : '<dt>Still old</dt><dd>None of its own</dd>'}</dl></article>`;
  };
  const sum = Object.values(placed).reduce((a, p) => ({ all: a.all + p.counts.all, keep: a.keep + p.counts.keep, fwd: a.fwd + p.counts.fwd, merge: a.merge + p.counts.merge }), { all: 0, keep: 0, fwd: 0, merge: 0 });
  const target = `<div class="ba"><div class="side was"><b>Today</b><div class="big">${sum.keep} kept URLs</div><span>places a person can land on, across five areas (§ 0)</span></div><div class="arr">→</div><div class="side"><b>Target <span class="est">estimate</span></b><div class="big">about 30 homes, plus sheets</div><span>Every other URL is a deep link that opens a sheet, or a forward (§ 8.3, to confirm per row).</span></div></div>
<div class="legend">
<div><div class="glyph g-home"><i></i></div><b>Home</b><span>One per person, already designed. Its tabs sit at the thumb.</span></div>
<div><div class="glyph g-sheet"><i></i></div><b>Sheet</b><span>A list or a short job opens on top. The home stays behind it.</span></div>
<div><div class="glyph g-rise"><i></i></div><b>RiseScreen</b><span>A full tool rises over the home. ✕ returns to the same place.</span></div>
<div><div class="glyph g-link"><i></i></div><b>Deep link</b><span>The old URL stays. It opens the home with that sheet already up.</span></div>
<div><div class="glyph g-fwd">301</div><b>Forward</b><span>A retired URL goes to its one new home in one hop. Never to the homepage by default.</span></div>
</div>
${drawBoards.length ? `<a class="first" href="draw-supplier.html"><b>New: the old pages of supplier, host, guest and visitor, drawn →</b><span>${Object.values(drawn).reduce((n, x) => n + x.length, 0)} screens, each for your OK: <u>draw-supplier.html</u> · <u>draw-host.html</u> · <u>draw-guest.html</u> · <u>draw-visitor.html</u>. Admin comes after.</span></a>` : ''}
<a class="first" href="old-pages.html"><b>Start here: ${OLD.length} pages are still old →</b><span>${cnt(OLD).yes} already have an approved drawing. ${cnt(OLD).left} do not: ${cnt(OLD).no} have nothing, the rest are drawn but not approved or have only a pattern.</span></a>
${section('Six people, one home each', 'Each picture is the approved drawing of that home, not a new design. The small grey line is today\'s count; under it, where the drawing lives and how many addresses map onto it.', `<div class="people">${P.map(person).join('')}</div>`)}
${section('What it adds up to', 'From § 8.3. The right column is the audit\'s estimate, to confirm per row.', `<div class="tw"><table class="map"><thead><tr><th></th><th>Today (kept)</th><th>After W1 to W14 <span class="est">estimate</span></th></tr></thead><tbody>
<tr><td>Places a person can land</td><td>329 kept URLs</td><td>about 30 homes plus sheets; every other URL is a deep link or a forward</td></tr>
<tr><td>Ways to create an event</td><td>4 inserts, 3 wizards</td><td>1 creator, 1 wizard</td></tr>
<tr><td>Chat screens</td><td>4 thread builds</td><td>1 thread template</td></tr>
<tr><td>Redirect homes</td><td>3 (config, middleware maps, stub pages)</td><td>1 list, and a generated SITE.md</td></tr>
<tr><td>Feature flags</td><td>48 modules</td><td>only real plan gates, in the plan files</td></tr>
<tr><td>Screens to draw</td><td>about 26 drawings (§ 7)</td><td>the same 26: simpler, not more</td></tr></tbody></table></div>`)}
${section('The prototype', 'Owner, 6 Dec: <i>"I think you missed the idea. We want to simplify the app."</i> The plan is now report § 9: keep, remove, include, build. The old-page boards and the demo board below are parked, not used.', `<div class="idx"><a href="prototype.html"><b>The simplified app, working</b><i>prototype.html</i><span>One phone · real house pieces · every old page opens on top of its tab and closes back · forms, switches and lists work · awaiting the owner's OK</span></a></div>`)}
${section('The boards', `<b>${TALLY_LINE}.</b> Owner, 6 Dec: <i>"i only used your recommendation but i never read them."</i> The owner's own rulings are batch 2 (five hub and guest pages, "as drawn"), D-M7 (one Documents page), "remove pricing quiz" (<code>/pricing/plan</code> forwards to <code>/pricing</code>) and the Papic demo (it stays, with 5 demo credits; its photos are not saved). Every other 6 Dec approval is provisional: recommendation accepted, not yet reviewed by the owner. Drawings approved before 6 Dec are unchanged.`, `<div class="idx">
${DRAW_PEOPLE.filter(([key]) => drawn[key].length).map(([key, name]) => `<a href="draw-${key}.html"><b>${name}: old pages, drawn</b><i>draw-${key}.html</i><span>${drawn[key].length} screens${PICKED[key] ? (key === 'host' ? ', 5 owner-approved, the rest provisional' : key === 'visitor' ? ', provisional; the pricing quiz is removed' : ', provisional') : ' for the owner\'s OK'}</span></a>`).join('')}
<a href="old-pages.html"><b>Pages still old</b><i>old-pages.html</i><span>The main job: every old screen and what is left to draw</span></a>
<a href="visitor.html"><b>Visitor</b><i>visitor.html</i><span>One top bar, one Start</span></a>
<a href="guest.html"><b>Guest</b><i>guest.html</i><span>One link, everything on top</span></a>
<a href="host.html"><b>Host</b><i>host.html</i><span>Five tabs and Account</span></a>
<a href="supplier.html"><b>Supplier</b><i>supplier.html</i><span>Five tabs and Menu</span></a>
<a href="coordinator.html"><b>Coordinator, photographer</b><i>coordinator.html</i><span>A seat in the same event</span></a>
<a href="draw-demos.html"><b>Public demos, drawn</b><i>draw-demos.html</i><span>Papic demo · sample event · 3D plan, awaiting the owner's OK</span></a>
<a href="admin.html"><b>Admin</b><i>admin.html</i><span>Queues first, one place per job</span></a>
<a href="flows.html"><b>Flows across people</b><i>flows.html</i><span>Token link · start an event · chat · sign in · receipt · email link</span></a>
</div>`)}`;
  const tr = (n, key) => { const x = placed[key].counts; return `<tr><td>${n}</td><td class="num">${x.all}</td><td class="num">${x.keep}</td><td class="num">${x.fwd}</td><td class="num">${x.merge}</td><td class="num">0</td></tr>`; };
  const today = `${section('Today, by area', 'Counted from SITE.draft by this board\'s generator. They match § 0 of the report.', `<div class="tw"><table class="map"><thead><tr><th>Area</th><th>URLs</th><th>Keep</th><th>Forward-only</th><th>Merge</th><th>Delete</th></tr></thead><tbody>${tr('public', 'visitor')}${tr('guest', 'guest')}${tr('app/host', 'host')}${tr('supplier', 'supplier')}${tr('admin', 'admin')}<tr><td>All</td><td class="num">${sum.all}</td><td class="num">${sum.keep}</td><td class="num">${sum.fwd}</td><td class="num">${sum.merge}</td><td class="num">0</td></tr></tbody></table></div>`)}
${section('What the numbers mean', '', `<div class="notes">${ul('Of the 172 forward-only rows, about 125 already forward today. They only need to move into one redirect list (§ 0).', 'No live page is deleted. Every removal is a forward to the page that now does the job, because old links, emails and printed QR codes must keep landing.', 'Redirects live in four places today, with more than a dozen two-hop chains and three rules that send a whole tree to the homepage (§ 0).', `${site.redirects.length} more rows are redirect-only addresses with no page file. Each person's board lists its own.`)}</div>`)}`;
  const homes = Object.values(placed).reduce((a, p) => a + (p.kinds.home || 0), 0);
  const notes = `<h3>What this board illustrates</h3>${ul('<b>§ 8.1</b>: the target, one simple map per person.', '<b>W1</b> (D-W1): one home per person, tools on top.', '<b>W3</b> (D-W3): every old URL forwards in one hop.', '<b>§ 8.3</b>: the before and after. "About 30 homes" is the audit\'s estimate and is labelled so.')}<h3>How it was made</h3>${ul('Every URL on these boards is a row of <code>build-sessions/consolidation-audit-2026-12-06/SITE.draft.md</code> or a line of report § 8. The generator reads SITE.draft and fails a URL it cannot find.', `All ${sum.all} rows are placed under a home. This drawing marks ${homes} rows as a home or a tab; the top-bar pages, Menu and Setup make up the rest of the "about 30".`, 'Every home frame is a capture of the approved drawing in the specs corpus, with its path and approval date under it. Where none exists the board shows a grey placeholder. The few frames still drawn here are marked "Proposal · not approved". The board look reuses the house template set\'s stylesheet (PR #8811).', 'No JavaScript and no outside request: fonts and the captures are inlined.')}<h3>Not placed, said plainly</h3>${ul('The coordinator and the photographer have no rows of their own in SITE.draft. Their board is cross-references only.', 'A guest "pass" sheet (§ 8.1) has no URL in SITE.draft.', 'W4, W5, W6 and W14 change no address, so they have no board: honest states, settled flags, fewer confirms and fewer words are applied per screen.', 'The 131 dev labs are not live URLs and are not drawn.')}<h3>Order (§ 8.4)</h3>${ul('W3, W4 and W13 first: no visible change.', 'W2, W12 and W6 with suppliers and payments.', 'W9, W10 and W11 with couples; each needs its own drawing.', 'W1, W7 and W8 with couples and guests, one area at a time.', 'W5 and W14 throughout. Admin last.')}`;
  return page({ file: 'index.html', tabTitle: 'Simplified site map', title: 'Simplified site map', kind: '6 Dec 2026 · § 8, W1 to W14', hub: true,
    lede: 'Six people. One home each, and each home already has an approved design. This set does not redraw them: it points at them and maps every address onto them. The back end keeps every table, reader and guard.',
    r0: ['506 addresses in five areas: 329 kept, 172 forward-only, 5 merge, 0 delete (§ 0). Every home already has an approved drawing in the specs corpus.', 'One map from every address to those homes, and one redirect list.', 'About 30 homes plus sheets (estimate). Every kept URL stays as a deep link; every retired URL forwards in one hop.'], target, today, notes });
};



const li = (xs) => (xs && xs.length ? `<ul>${xs.map((x) => `<li>${x}</li>`).join('')}</ul>` : '');
const DOCS_ORDER = [DOCUMENTS, ...Object.keys(DOC_SECTION)];
export const drawStats = {};
function drawBoard(key, name, fam) {
  // On the list: every old screen that had no approved drawing when this set began.
  // cover.from: 'older' = approved 6 Dec from an older drawing (this set's frame is reference only) · 'here' = approved 6 Dec from this set's drawing, with answers.
  const need = OLD.filter((r) => r.pkey === key && r.cover && (r.cover.covered !== 'yes' || r.cover.from) && !r.dup);
  const byUrl = new Map(need.map((r) => [r.url, r]));
  const recs = drawn[key];
  for (const s of recs) if (!byUrl.has(s.url)) drawProblems.push(`${key}: ${s.url} is not on the to-draw list`);
  for (const s of recs) { const a = ANSWERS[s.url] || []; if (byUrl.get(s.url)?.cover.from === 'here' && !REMOVED[s.url] && a.length !== (s.questions || []).length) drawProblems.push(`${key}: ${s.url} has ${(s.questions || []).length} questions and ${a.length} answers`); }
  const done = new Set(recs.map((s) => s.url));
  const order = placed[key].groups.map((g) => g.title);
  const docsHome = byUrl.get(DOCUMENTS)?.group || 'Today';
  const DOCS_G = `${docsHome} › Documents`;
  const rank = (g) => (g === DOCS_G ? order.indexOf(docsHome) + 1.5 : order.indexOf(g) + 1 || 99);
  const groups = new Map();
  for (const s of recs) { const r = byUrl.get(s.url); if (!r) continue; const g = DOCS_ORDER.includes(s.url) ? DOCS_G : r.group || 'Not placed'; if (!groups.has(g)) groups.set(g, []); groups.get(g).push([s, r]); }
  if (groups.has(DOCS_G)) groups.get(DOCS_G).sort((a, b) => DOCS_ORDER.indexOf(a[0].url) - DOCS_ORDER.indexOf(b[0].url));
  /** A screen's questions beside their answers. A "note:" entry was never a question; null has no answer in § 8.6. */
  const qa = (s) => (s.questions || []).map((q, n) => { const a = (ANSWERS[s.url] || [])[n]; return a && a.startsWith('note:') ? { note: q } : a === 'open:' ? { q, open: true } : a && a.startsWith('owner:') ? { q, own: a.slice(6) } : { q, a: a || null }; });
  const qaLi = (x) => (x.note ? `<li>${x.note}</li>` : x.open ? `<li>${x.q}<br><b class="ans" style="color:var(--b-warn)">Open · for the owner (report § 8.6).</b></li>` : x.own ? `<li>${x.q}<br><b class="ans">Owner, 6 Dec, own words: ${esc(x.own)}</b></li>` : `<li>${x.q}<br><b class="ans">${x.a ? `Checker's recommendation: ${esc(x.a)}` : 'No answer in report § 8.6.'}</b></li>`);
  const one = ([s, r]) => {
    const f = s.fam || fam;
    const cv = r.cover;
    if (cv.removed) return `<article class="scr"><div class="flowhead"><h3>${esc(s.name)}</h3>${c(s.url)}<span class="ok">Removed · forwards to ${esc(cv.removed.to)}</span></div><p class="apfrom"><b>Owner, 6 Dec, own words: "${esc(cv.removed.words)}".</b> ${esc(cv.removed.note)} Its frames are taken off this board. This is the owner's own ruling, so it is not provisional (report § 8.6).</p>
<dl class="facts two"><dt>Was</dt><dd>${layCell(r)}</dd><dt>Now</dt><dd>A forward, 301, one hop, to ${c(cv.removed.to)}</dd>${s.sources?.length ? `<dt>The shipped page it removes</dt><dd>${li(s.sources.map((x) => `<span class="mono">${esc(x)}</span>`))}</dd>` : ''}</dl></article>`;
    const ap = cv.from === 'older' ? cv : null;
    const mine = cv.from === 'here';
    const redraw = mine ? REDRAW[s.url] : '';
    const sec = DOC_SECTION[s.url];
    const title = sec ? `Documents › ${sec}` : s.name;
    const ref = ap ? 'Reference only. The approved drawing is the older file.' : redraw ? '<span class="warn">Redraw to the answer</span><br>Not redrawn yet. This frame shows the drawing before the answer.' : '';
    const refDark = ap ? 'Reference only. Dark is built to the house dark standard, whatever the older drawing shows (report § 8.6).' : ref;
    const fo = (o) => ({ size: 'p390', h: s.h || 760, ...o });
    const frames = s.grid ? Object.entries(s.grid).flatMap(([label, fn]) => [['p390', false], ['p390', true], ['d1280', false], ['d1280', true]].map(([size, dark]) => frame({ size, fam: f, dark, title: `${title} · ${label}`, h: size === 'p390' ? s.h || 800 : 760 }, fn(dark, size))))
      : f === 'pub' ? [frame(fo({ fam: 'pub', title, note: ref }), s.frame(false))]
      : f === 'hub' ? [frame(fo({ fam: 'hub', title, note: ref }), s.frame(false)), frame(fo({ fam: 'hub2', title: `${title}, a second couple's theme`, note: ref }), s.frame(false))]
        : [frame(fo({ fam: f, title, note: ref }), s.frame(false)), frame(fo({ fam: f, dark: true, title, note: refDark }), s.frame(true))];
    if (!s.grid) for (const [label, fn] of Object.entries(s.states || {})) frames.push(frame(fo({ fam: f === 'hub' ? 'hub' : f, title: `${title} · ${label}`, note: ref }), fn(false)));
    const had = cv.was === 'no' || cv.covered === 'no' ? 'Nothing' : `Only a pattern: <code>${esc(cv.drawing)}</code>`;
    const foldDd = `${esc(r.group)}${sec ? ' › Documents' : ''} ${k(r.kind === 'fwd' ? 'view' : r.kind)}${sec ? `<br>Ruled 6 Dec, D-M7 yes: the ${esc(sec)} section of ${c(DOCUMENTS)}. This address forwards to that section, 301, one hop.` : ''}`;
    const prov = Boolean(cv.prov);
    const tag = ap || mine ? `${prov ? `<span class="warn">Provisional · recommendation accepted, not yet reviewed by the owner</span>` : `<span class="ok">Approved ${esc(cv.date)}</span>`}${redraw ? '<span class="warn">Redraw to the answer</span>' : ''}` : '<span class="warn">Waits for your OK</span>';
    const head = `<div class="flowhead"><h3>${esc(title)}</h3>${c(s.url)}${tag}</div>`;
    const from = ap ? `<p class="apfrom${prov ? ' re' : ''}"><b>${prov ? 'Provisional · recommendation accepted, not yet reviewed by the owner' : 'Approved 6 Dec'} · from <code>${esc(ap.drawing)}</code></b>${ap.frame ? ` · ${esc(ap.frame)}` : ''} (drawn ${esc(ap.drawn)}). ${prov ? `The owner took the checker's recommendation, "${esc(ap.words)}", without reading it.` : `The owner's own pick: "${esc(ap.words)}".`} The frames below are this set's own and stay as reference only.</p>`
      : mine ? `<p class="apfrom re"><b>Provisional · recommendation accepted, not yet reviewed by the owner.</b> The owner took the checker's recommendation, "${esc(cv.words)}", without reading the drawing or the answers (report § 8.6). ${redraw ? `<b>Redraw to the answer:</b> ${esc(redraw)} It is not redrawn, and should not be until the owner has read it.` : 'Each answer below is the checker\'s recommendation.'}</p>` : '';
    const keeps = `${s.kept?.length ? `<dt>${ap ? 'The reference frame keeps' : 'Keeps'}</dt><dd>${li(s.kept)}</dd>` : ''}${s.removed?.length ? `<dt>${ap ? 'The reference frame removes' : 'Removes'}</dt><dd>${li(s.removed)}${ap ? 'Where this differs from the approved drawing, the approved drawing wins.' : ''}</dd>` : ''}`;
    const mid = ap
      ? `<dt>${prov ? 'Older drawing' : 'Approved drawing'}</dt><dd><code>${esc(ap.drawing)}</code>${ap.frame ? ` · ${esc(ap.frame)}` : ''}<br>Drawn ${esc(ap.drawn)}. ${prov ? `Provisional: on ${esc(ap.date)} the owner took the checker's recommendation, "${esc(ap.words)}", without reading it` : `Approved ${esc(ap.date)}: the owner's own pick, "${esc(ap.words)}"`} (report § 8.6, batch ${ap.batch}).</dd><dt>How it is built</dt><dd>${esc(ap.built)}</dd>`
      : `<dt>Before this drawing</dt><dd>${had}</dd>`;
    const pairs = qa(s);
    const qBlock = ap || !pairs.length ? '' : mine ? `<dt>Questions, with the checker's recommendation</dt><dd><ul>${pairs.map(qaLi).join('')}</ul></dd>` : `<dt>Questions (yes or no)</dt><dd>${li(s.questions)}</dd>`;
    const said = OWNER_SAID[s.url] ? `<p class="apfrom">${esc(OWNER_SAID[s.url])} The drawing itself is still provisional.</p>` : '';
    return `<article class="scr">${head}${from}${said}${strip(frames)}
<dl class="facts two"><dt>Folds into</dt><dd>${foldDd}</dd><dt>Template · layout</dt><dd>${layCell(r)}</dd>${mid}${keeps}${s.sources?.length ? `<dt>Read from the shipped page</dt><dd>${li(s.sources.map((x) => `<span class="mono">${esc(x)}</span>`))}</dd>` : ''}${qBlock}</dl></article>`;
  };
  const sorted = [...groups].sort((a, b) => rank(a[0]) - rank(b[0]));
  const left = need.filter((r) => !done.has(r.url));
  const on = recs.filter((s) => byUrl.has(s.url));
  const state = (s) => byUrl.get(s.url).cover.from || 'wait';
  const apN = on.filter((s) => state(s) === 'older').length;
  const mineN = on.filter((s) => state(s) === 'here').length;
  const waitN = on.filter((s) => state(s) === 'wait').length;
  const redrawN = on.filter((s) => state(s) === 'here' && REDRAW[s.url]).length;
  const all = on.filter((s) => state(s) !== 'older' && !REMOVED[s.url]).flatMap((s) => qa(s).map((x) => ({ ...x, name: s.name, wait: state(s) === 'wait' })));
  const answered = all.filter((x) => x.a).length;
  const stillOpen = all.filter((x) => x.open).length;
  const ownAns = all.filter((x) => x.own).length;
  const open = all.filter((x) => !x.note && !x.a && !x.wait && !x.open && !x.own);
  const gDesc = (g, xs) => (g === DOCS_G
    ? `Owner, 6 Dec, D-M7: <i>"Yes, one Documents page."</i> Contracts, paperwork and orders stop being pages of their own. Each is a section of Documents, and its old address forwards to that section (301, one hop). D-M7 is the owner's own pick and stays approved. The drawings of the three sections, and of Documents itself, are provisional. By the checker's recommendation Documents folds into ${esc(docsHome)}, not Suppliers; its frame is marked to redraw there.`
    : `${xs.length} screens that fold into this approved home. The home itself does not change.`);
  const ownN = on.filter((s) => state(s) !== 'wait' && !byUrl.get(s.url).cover.prov).length;
  const provN = on.filter((s) => byUrl.get(s.url).cover.prov).length;
  const target = `<div class="tal"><span><b>${need.length}</b> old screens had no approved drawing</span><span><b>${on.length}</b> drawn</span>${ownN ? `<span><b>${ownN}</b> the owner's own ruling of 6 Dec</span>` : ''}${provN ? `<span><b>${provN}</b> provisional, not yet reviewed by the owner</span>` : ''}${redrawN ? `<span><b>${redrawN}</b> to redraw to the answer</span>` : ''}${waitN ? `<span><b>${waitN}</b> drawn here, wait for your OK</span>` : ''}<span><b>${left.length}</b> still to draw</span></div>
${sorted.map(([g, xs]) => `<section class="sec"><h2>${esc(g)}</h2><p>${gDesc(g, xs)}</p>${xs.map(one).join('')}</section>`).join('')}
${left.length ? section('Not drawn yet', 'Still on the list, with the reason where there is one.', `<ul class="ul">${left.map((r) => `<li>${c(r.url)}${k(r.kind === 'fwd' ? 'view' : r.kind)}<span class="why">${md(r.what)}</span></li>`).join('')}</ul>`) : ''}`;
  const today = section('What each screen had before', 'From the corpus search of 6 Dec, and the recommendations the owner accepted on 6 Dec (report § 8.6).', `<ul class="ol">${OL_HEAD}${need.map(oldLi).join('')}</ul>`);
  drawStats[key] = { list: need.length, fromOlder: apN, fromHere: mineN, redraw: redrawN, waiting: waitN, left: left.length, questions: all.filter((x) => !x.note).length, answered, ownAns, stillOpen, noAnswer: open.length, own: ownN, prov: provN };
  const apNote = [
    'Owner, 6 Dec: <i>"i only used your recommendation but i never read them."</i> So the 6 Dec approvals on this board are <b>provisional: recommendation accepted, not yet reviewed by the owner</b>. Report § 8.7 lists what to read first.',
    ...(ownN && key === 'host' ? [`${ownN} stay "Approved 6 Dec": batch 2, the five hub and guest pages the owner picked "as drawn" themselves. D-M7 (one Documents page) is the owner's own pick too.`] : []),
    ...(on.filter((s) => REMOVED[s.url]).map((s) => `Owner, 6 Dec, own words: "${esc(REMOVED[s.url].words)}". ${esc(s.name)} is removed and forwards to ${esc(REMOVED[s.url].to)}; its frames are off this board and its questions are superseded.`)),
    ...(on.filter((s) => OWNER_SAID[s.url]).map((s) => `${esc(s.name)}: ${esc(OWNER_SAID[s.url])}`)),
    ...(apN ? [`${apN} of these screens have an older drawing (report § 8.6); each names that file. This set's frame for it stays as reference only, and its questions are removed.`] : []),
    ...(mineN ? [`The other ${mineN} are the drawings on this board. Each question shows the checker's recommendation, which the owner accepted ("${esc(PICKED[key])}") without reading.`] : []),
    ...(redrawN ? [`${redrawN} frames differ from their answer. They are marked "Redraw to the answer" and are not redrawn; they should not be until the owner has read the recommendation: ${on.filter((s) => state(s) === 'here' && REDRAW[s.url]).map((s) => esc(s.name)).join(' · ')}.`] : []),
  ];

  const qaNotes = !all.length ? '<p>None.</p>' : waitN ? `<p>${all.length} questions, on the ${waitN} screens that wait for an OK.</p>${ul(...all.map((x) => `<b>${esc(x.name)}:</b> ${x.q}`))}`
    : `<p>${answered} have the checker's recommendation${ownAns ? `, ${ownAns} answered by the owner in their own words` : ''}${stillOpen ? `, ${stillOpen} still open for the owner` : ''}${open.length ? `, ${open.length} with no answer in report § 8.6` : ''}.</p>${ul(...all.map((x) => (x.note ? `<b>${esc(x.name)}:</b> ${x.note}` : x.open ? `<b>${esc(x.name)}:</b> ${x.q}<br><b class="ans" style="color:var(--b-warn)">Open · for the owner (report § 8.6).</b>` : x.own ? `<b>${esc(x.name)}:</b> ${x.q}<br><b class="ans">Owner, 6 Dec, own words: ${esc(x.own)}</b>` : `<b>${esc(x.name)}:</b> ${x.q}<br><b class="ans">${x.a ? `Checker's recommendation: ${esc(x.a)}` : 'No answer in report § 8.6.'}</b>`)))}`;
  const notes = `<h3>What this board is</h3>${ul(key === 'admin' ? 'Owner, 6 Dec, through the controller: draw the 3 admin screens. The other 65 old admin screens are already covered by approved drawings. ' + (waitN ? 'These three wait for the owner\'s OK.' : 'The same day the owner accepted the checker\'s recommendation on these three without reading them, so they are provisional.') : 'Owner, 6 Dec: <i>"Let us finish visitor, guest host and supplier first."</i> These are the old screens of this person that had no approved drawing, each drawn from the shipped page.', ...apNote, 'Each screen is drawn from what the shipped page shows today (the files are named under each drawing), on the approved home it folds into and on its house layout (PR #8811). Nothing is added that the page does not do.', 'No approved home, tab or menu changes. No price is typed: a dashed slot marks a value read at runtime.', key === 'admin' ? 'Each screen is shown full, empty and "Couldn\'t read", at 390 and at 1280, light and dark. Admin is monochrome; in dark it carries no glow (the house dark standard). The frame is the approved admin one: five tabs (13 Nov), Focus | Full in the top bar (14 Nov), the 17 Nov regroup.' : 'Light and dark are shown for signed-in screens. Dark follows the house dark standard: the page is flat and only the top block carries the family glow. Public pages and link doors are light only today (K2.4). Guest screens wear the couple\'s theme, shown in two themes, and never the app glow.', 'Empty, failed-read and loading states follow the screen\'s layout board in PR #8811 unless a state is drawn here.')}<h3>${waitN ? 'Questions for the owner (yes or no)' : 'The questions, each with the checker\'s recommendation'}</h3>${qaNotes}`;
  const kind = waitN ? `${waitN} wait for OK` : `${ownN ? `${ownN} owner-approved · ` : ''}${provN} provisional`;
  return page({ file: `draw-${key}.html`, tabTitle: `${name}: old pages, drawn`, title: `${name}: the old pages, drawn`, kind, hub: key === 'guest',
    lede: waitN ? 'The screens behind this person\'s home that still wore the old design and had no approved drawing. Each is drawn on the home it folds into. For the owner\'s OK, screen by screen.' : 'The screens behind this person\'s home that still wore the old design and had no approved drawing. Each is drawn on the home it folds into. All are drawn. The 6 Dec approvals are provisional: the owner accepted the checker\'s recommendation without reading. Every screen says so, and from which drawing.',
    r0: [`${need.length} old screens of this person had no approved drawing when this set began.`, `${provN} are provisional: recommendation accepted, not yet reviewed by the owner. ${redrawN ? `${redrawN} frames differ from their answer and are marked to redraw. ` : ''}${waitN ? `${waitN} still wait for the owner's OK. ` : ''}${left.length} are still to draw.`, waitN && !mineN ? `${waitN} drawn here, each from the shipped page, on its approved home and house layout.` : `All ${on.length} are drawn: ${apN ? `${apN} have an older drawing (this set's frame is reference only) and ` : ''}${mineN} are drawn on this board, each question with the checker's recommendation.${ownN ? ` ${ownN} ${key === 'host' ? 'are owner-approved (batch 2)' : 'is the owner\'s own ruling (removed)'}.` : ''}`], target, today, notes });
}

// ───────── the public demos, drawn to the owner's rulings of 6 Dec (draw-demos.html) ─────────
const DEMO_PARTS = [
  ['demos-a.mjs', 'The Papic demo', 'Owner, 6 Dec, own words: <i>"i think papic demo is a good test experience. But the papic demo will give you 5 credits to test it out. register face tag, take a photo."</i> · <i>"photos will not be saved."</i> · <i>"all photos taken should be directly saved to your phone."</i> So: 5 demo credits, counted in credits. The count is shared by both phones (<i>"shared"</i>), and the pop-up is removed (<i>"remove pop-up"</i>): the codes stay on the page. Setnayan keeps nothing. Each photo goes straight to the phone that took it as part of the shutter tap, with no save button. On an iPhone the phone\'s own share sheet opens and the person taps "Save Image" once; on Android and a computer the photo downloads at once. A failed save says so, with Try again. And on the phone leg: <i>"use actual face tagging and camera page"</i>, after the 22 Nov ruling "one camera interface". So the demo phone opens the one approved Papic camera in a demo mode, the way a seat opens it in seat mode, with the real face step and the real tagging. The demo\'s own consent, register and shoot screens retire.'],
  ['demos-b.mjs', 'The sample event', 'Owner, 6 Dec, own words, on whether the public demos stay: <i>"stay but update it."</i> The sample moves into the public shell. Each persona opens what that person really sees today: the guest Event Hub as it is now, and for the couple the five-tab event. Everything still comes from the fixtures, never a table. The couple\'s event gets sample suppliers, a budget and payments as fixtures too (<i>"yes"</i>): never a table, never real money.'],
  ['demos-c.mjs', 'The 3D plan demo', 'Owner, 6 Dec, own words: <i>"stay but update it."</i> The demo shows the 3D plan as it looks now. Its QR leg wears the shared token-landing look (W2). The demo copies the host\'s real 3D room, Guests › Seats › 3D room, with "Guide me · Walk in · View only" (<i>"yes"</i>), as drawn.'],
];
const demoParts = [];
for (const [file, title, ruling] of DEMO_PARTS) {
  let screens = [];
  if (fsd.existsSync(new URL(file, drawDir))) { try { screens = (await import(new URL(file, drawDir))).screens; } catch (e) { earlyProblems.push(`${file} does not load yet: ${String(e.message).slice(0, 80)}`); drawProblems.push(`${file} does not load: ${String(e.message).slice(0, 80)}`); } }
  demoParts.push({ file, title, ruling, screens });
}
const DEMO_TAG = 'Drawn 6 Dec · awaiting owner OK';
function demosBoard() {
  const count = { screens: 0, frames: 0, questions: 0, owner: 0 };
  const qText = (x) => (typeof x === 'string' ? x : x.q);
  const qLi = (x) => (typeof x === 'string' ? x : `${x.q}<br><b class="ans">Owner, 6 Dec: ${esc(x.owner)}</b>`);
  const one = (s) => {
    count.screens++;
    const figs = s.frames.flatMap((fr) => { const fam = fr.fam || 'pub'; return (fam === 'hub' ? [false] : [false, true]).map((dark) => { count.frames++; return frame({ size: fr.size || 'p390', fam, dark, h: fr.h, title: `${fr.label}${fam === 'pub' && dark ? ' · dark' : ''}`, note: `<span class="warn">${DEMO_TAG}</span>${fam === 'pub' && dark ? '<br>Public pages are light only today. This shows the events family, for when dark is added.' : ''}` }, fr.fn(dark)); }); });
    count.questions += (s.questions || []).filter((x) => typeof x === 'string').length;
    count.owner += (s.questions || []).filter((x) => typeof x !== 'string').length;
    return `<article class="scr"><div class="flowhead"><h3>${esc(s.name)}</h3>${c(s.url)}<span class="warn">${DEMO_TAG}</span></div>${strip(figs)}
<dl class="facts two">${s.kept?.length ? `<dt>Keeps</dt><dd>${li(s.kept)}</dd>` : ''}${s.removed?.length ? `<dt>Changes from today's code</dt><dd>${li(s.removed)}</dd>` : ''}${s.sources?.length ? `<dt>Read from the shipped page</dt><dd>${li(s.sources.map((x) => `<span class="mono">${esc(x)}</span>`))}</dd>` : ''}${s.questions?.length ? `<dt>Questions (yes or no)</dt><dd>${li(s.questions.map(qLi))}</dd>` : ''}</dl></article>`;
  };
  const parts = demoParts.filter((p) => p.screens.length);
  const body = parts.map((p) => `<section class="sec"><h2>${esc(p.title)}</h2><p class="apfrom">${p.ruling}</p>${p.screens.map(one).join('')}</section>`).join('');
  const missing = demoParts.filter((p) => !p.screens.length);
  const target = `<div class="tal"><span><b>${count.screens}</b> screens</span><span><b>${count.frames}</b> frames, light and dark</span><span><b>${count.owner}</b> answered by the owner, 6 Dec</span><span><b>${count.questions}</b> yes/no questions still open</span><span>none approved: every frame awaits the owner's OK</span></div>${body}${missing.length ? section('Not drawn yet', '', `<ul class="ul">${missing.map((p) => `<li>${esc(p.title)}</li>`).join('')}</ul>`) : ''}`;
  const today = section('What exists today', 'From the audit\'s coverage search and report § 8.6.', `<div class="notes">${ul('None of these three demos had a drawing. The audit\'s coverage note reads "July homepage demo; no drawing".', 'The Papic demo already runs in the ruled order (consent, camera, register, shoot) and already keeps no photo on a server. Today it gives 3 shots, says "shots" in one place, and has a save button on each photo.', '<code>/sample</code> wears the old look: no shell, no page title piece, typed sizes. Its content comes from fixtures only.', '<code>/pa3d/try</code> and its QR leg <code>/3d_plan/demo/[token]</code> predate the current 3D plan and the shared token-landing look.', 'An older frame of the Papic phone leg sits on <a href="draw-guest.html">draw-guest.html</a>. It still draws a "Save" button and is marked to redraw; this board replaces it.', 'The Papic pop-up was drawn here first. Owner, 6 Dec: "remove pop-up". Its frames are gone; the two codes stay on the page.', 'The Papic phone leg was first drawn as the demo\'s own screens. Owner, 6 Dec: "use actual face tagging and camera page". It is redrawn from the approved camera (<code>prototypes/papic_camera_complete_2026-10-24_fable.html</code>) and the shipped face step and tag scanner.')}</div>`);
  const qsAll = parts.flatMap((p) => p.screens.flatMap((s) => (s.questions || []).map((q) => [s.name, q])));
  const qs = qsAll.filter(([, q]) => typeof q === 'string').map(([n, q]) => `<b>${esc(n)}:</b> ${q}`);
  const qsOwn = qsAll.filter(([, q]) => typeof q !== 'string').map(([n, q]) => `<b>${esc(n)}:</b> ${qLi(q)}`);
  const notes = `<h3>What this board is</h3>${ul('Owner, 6 Dec, through the controller: draw the public demos to the two rulings above each section. Fable draws, the owner OKs the drawing, then one build.', `Every frame is tagged "${DEMO_TAG}". Nothing here is approved.`, 'Each screen is drawn from the shipped page (the files are named under it), changed only where a ruling changes it. "Changes from today\'s code" lists those differences for the builder.', 'Approved pieces are copied, not redrawn: the public shell, the token-landing card, the guest Event Hub (1 Dec), the host\'s five tabs (1 and 3 Dec), the one Sheet.', 'Light and dark, at 390 and on a desktop. Public pages are light only in the app today (K2.4); their dark frames show the events family, which the house standard names for when dark is added: the page is flat and only the top block carries the glow.', 'The one typed number is the owner\'s own: 5 demo credits. It is drawn as a read value, because it stays in its one setting.', 'Drawn by helper sessions (one part each, then one more for the Papic phone-leg redraw). I looked over every frame on a contact sheet; I did not check each word against the code.')}<h3>Answered by the owner, 6 Dec</h3><p>Owner, own words, on this board\'s questions: <i>"1. shared 2. remove pop-up 3. yes 4. yes"</i> (report § 8.6).</p>${qsOwn.length ? ul(...qsOwn) : '<p>None.</p>'}<h3>Questions still open (yes or no)</h3>${qs.length ? ul(...qs) : '<p>None.</p>'}`;
  return page({ file: 'draw-demos.html', tabTitle: 'Public demos, drawn', title: 'The public demos, drawn', kind: DEMO_TAG, hub: true,
    lede: 'The three "try it" demos a visitor can open with no account: the Papic demo, the sample event and the 3D plan. The owner ruled on 6 Dec that all three stay and are updated. These are the drawings for that update, for the owner\'s OK.',
    r0: ['Three public demos, none with a drawing. The sample event and the 3D plan demo still wear the old look.', 'The Papic demo gives 3 shots, not 5 credits, and has a save button on each photo. The sample opens older views than the ones people see today.', `${count.screens} screens drawn to the owner's rulings, ${count.frames} frames, each awaiting the owner's OK.`], target, today, notes });
}
// The working prototype (prototype.html): assembled from _src/proto/*.mjs. Its guards (a door that leads nowhere, an id used twice) fail the build.
const protoBuilt = await assemble({ notes: PROTO_NOTES, skip: /^adm-/ }); // admin joins once its part is checked
for (const x of protoBuilt.problems) drawProblems.push(`prototype: ${x}`);
export const protoStats = protoBuilt.stats;
const prototype = () => ({ file: 'prototype.html', html: protoBuilt.html });
export const drawBoards = DRAW_PEOPLE.filter(([key]) => drawn[key].length).map(([key, name, fam]) => () => drawBoard(key, name, fam));

export const boards = [index, prototype, oldBoard, ...drawBoards, demosBoard, visitor, guest, host, supplier, coordinator, admin, flows];
