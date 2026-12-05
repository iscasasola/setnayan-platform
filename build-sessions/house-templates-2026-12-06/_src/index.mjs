// index.html: one board that links every piece, with the table layout → the screens it covers.
import fs from 'node:fs';
import { CSS, FONT, esc } from './lib.mjs';

const MAP = JSON.parse(fs.readFileSync(new URL('../layout-map.json', import.meta.url), 'utf8'));

const PIECES = [
  ['piece-button.html', 'Button', 'Three ranks, every state, the one press'],
  ['piece-popup.html', 'Pop-up', 'Sheet, RiseScreen and dropdown on one backdrop'],
  ['piece-confirm.html', 'Confirm sheet', 'What happens, reason, typed word'],
  ['piece-states.html', 'Empty, error, failed read', 'Three states that never look alike'],
  ['piece-loading.html', 'Loading', 'The Ghost skeleton and its timing'],
  ['piece-toast.html', 'Toast', 'Done, Undo, did not work'],
];
const TEMPLATES = [
  ['template-public.html', 'T-Public', 'The website and every signed-out door. Light only today.'],
  ['template-host.html', 'T-Host', 'The event dashboard shell'],
  ['template-supplier.html', 'T-Supplier', 'The same shell, five supplier tabs, supplier colours'],
  ['template-guest.html', 'T-Guest', 'The Event Hub. The theme is the couple\'s.'],
  ['template-admin.html', 'T-Admin', 'The same shell in monochrome'],
];
// Owner's area order: suppliers + payments → couples + guests → admin.
const LAYOUTS = [
  ['list-row-sheet', 'layout-list-row-sheet.html', 'List with a row sheet', 'T-Supplier · T-Host · T-Admin', 'Supplier service cards · host orders · admin payouts'],
  ['record-folds', 'layout-record-folds.html', 'One record with folds', 'T-Supplier · T-Admin · T-Host', 'Supplier client card · admin supplier record'],
  ['public-shop', 'layout-public-shop.html', 'Public shop page', 'T-Public', 'A supplier\'s shop page: verified, not yet verified, paused'],
  ['directory', 'layout-directory.html', 'Directory / search results', 'T-Public', '/suppliers and its category pages'],
  ['pricing', 'layout-pricing.html', 'Pricing', 'T-Public', '/pricing and the 3-question plan quiz'],
  ['step-setup', 'layout-step-setup.html', 'Step-by-step setup', 'T-Supplier · T-Host', '/open-shop · guest import'],
  ['numbers', 'layout-numbers.html', 'Numbers / insights', 'T-Supplier · T-Admin · T-Host', 'Supplier Business · admin App performance · host Budget'],
  ['settings-form', 'layout-settings-form.html', 'Settings form', 'T-Host · T-Supplier · T-Admin', 'Supplier Your details · host Profile & Settings · admin Switches'],
  ['maker-tool', 'layout-maker-tool.html', 'Maker / full-screen tool', 'T-Host · T-Supplier', 'Event Hub Maker · service-card maker'],
  ['join-accept', 'layout-join-accept.html', 'Join / accept card', 'T-Public · T-Guest', '/host/accept · /vendor/claim · /join'],
  ['guest-hub', 'layout-guest-hub-page.html', 'Guest Event Hub page', 'T-Guest', 'The Hub home · find-seat · a dead end'],
  ['live-control', 'layout-live-control.html', 'Live control room', 'T-Host · T-Supplier', 'Live Watch control · supplier on-the-day'],
  ['print-sheet', 'layout-print-sheet.html', 'Print sheet', 'T-Host · T-Guest', 'Seat chart print · Event Hub print'],
  ['public-story', 'layout-public-story.html', 'Public story / landing', 'T-Public', 'For Suppliers · Home · one feature page'],
];
const AREAS = ['public', 'guest', 'host', 'supplier', 'admin'];

function indexBoard() {
  const total = Object.values(MAP.layouts).reduce((a, v) => a + v.length, 0);
  const li = (arr) => `<div class="idx">${arr.map(([f, t, d]) => `<a href="${f}"><b>${t}</b><i>${f}</i><span>${d}</span></a>`).join('')}</div>`;
  const mapRows = LAYOUTS.map(([key, file, name, tpl, ex]) => {
    const list = MAP.layouts[key] || [];
    const per = AREAS.map((a) => list.filter((x) => x.area === a).length);
    return `<tr><td><a href="${file}">${name}</a></td><td>${tpl}</td><td class="num">${list.length}</td>${per.map((n) => `<td class="num">${n || '·'}</td>`).join('')}<td>${ex}<details><summary>All ${list.length} screens</summary><div class="urls">${AREAS.map((a) => { const u = list.filter((x) => x.area === a); return u.length ? `<p><b>${a}</b> ${u.map((x) => `<code>${esc(x.url)}</code>`).join(' ')}</p>` : ''; }).join('')}</div></details></td></tr>`;
  }).join('');
  const clusters = {};
  for (const o of MAP.other) { const k = o.why.replace(/\s*\(.*$/, '').trim(); (clusters[k] ||= []).push(o); }
  const otherRows = Object.entries(clusters).sort((a, b) => b[1].length - a[1].length).map(([why, arr]) => `<tr><td>${esc(why)}</td><td class="num">${arr.length}</td><td>${arr.map((x) => `<code>${esc(x.url)}</code>`).join(' ')}</td></tr>`).join('');
  const css = `${CSS}
  .num{text-align:right;font-variant-numeric:tabular-nums}
  .map a{font-weight:700}
  .map details{margin-top:4px}.map summary{cursor:pointer;color:var(--b-mute);font-size:13px;min-height:32px;display:inline-flex;align-items:center}
  .urls p{margin:6px 0;font-size:12px;line-height:1.9}.urls b{font:11px var(--f-mono);text-transform:uppercase;letter-spacing:.06em;margin-right:6px}
  .map code{background:var(--b-chip);padding:1px 4px;border-radius:4px;white-space:nowrap}
  .lead{max-width:70ch;color:var(--b-mute)}
  .how{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:0 24px;max-width:1100px}
  .how>div{border-top:1px solid var(--b-line);padding:10px 0}.how b{display:block}.how span{font-size:13px;color:var(--b-mute)}
  h2.s{font-size:19px;margin:36px 0 4px;letter-spacing:-.01em}
  h2.s+p{margin:0 0 8px;color:var(--b-mute);max-width:70ch;font-size:14px}
  .q li{margin:6px 0;max-width:78ch}`;
  const head = `<meta name="claude:viewport-fit-sides" content="cover"><title>Setnayan House Templates</title>${FONT}<style>${css}</style>`;
  const body = `<div class="wrap">
<div class="bh" style="margin-top:12px"><h1>House templates</h1><span class="tag">6 Dec 2026</span><span class="tag draft">Drawings · not yet approved</span></div>
<p class="lead">We design screen templates, and every page adapts to them. So this set is 25 boards, not 185 pages: 6 shared pieces, 5 page templates and 14 layouts. Each layout is drawn once with one or two real screens. Builders then move every screen onto its layout, look only.</p>
<p class="lead" style="margin-top:8px"><b style="color:var(--b-fg)">Light and dark.</b> Every signed-in board shows light and dark with the glow on the top block. Public signed-out pages are light only today (house standard K2.4), so their boards show light only. The guest Event Hub wears the couple's theme, so its boards show two themes instead of dark.</p>
<div class="how" style="margin-top:16px">
<div><b>Proposed · Now · Notes</b><span>One switch at the top of every board. Now shows today's screen. Notes lists the screens covered, what is removed and the open questions.</span></div>
<div><b>Four states</b><span>Full, empty, failed read and loading, on every template and layout.</span></div>
<div><b>Five sizes</b><span>320 · 390 · foldable open · 1024 · 1280. Frames reflow with real rules; wide frames are drawn at half scale.</span></div>
<div><b>No price, no count</b><span>A dashed slot marks a value read at runtime. Its tooltip names the one reader or catalogue.</span></div></div>

<h2 class="s">A · Shared pieces</h2><p>Each in every state. Nothing else draws its job.</p>${li(PIECES)}
<h2 class="s">B · Page templates</h2><p>Every page sits in exactly one. A full-screen tool is a risen state, not a sixth template.</p>${li(TEMPLATES)}
<h2 class="s">C · Layouts</h2><p>In the owner's area order: suppliers and payments, then couples and guests, then admin.</p>${li(LAYOUTS.map(([, f, t, , d]) => [f, t, d]))}

<h2 class="s">Each layout and the screens it covers</h2><p>${total} kept screens sit on a layout. Counts come from the 6 Dec consolidation audit (<code>SITE.draft.md</code>): only pages with the verdict KEEP. Dynamic segments stand for every account and event.</p>
<div class="tw"><table class="map"><tr><th>Layout</th><th>Template</th><th class="num">Screens</th>${AREAS.map((a) => `<th class="num">${a}</th>`).join('')}<th>Drawn with</th></tr>${mapRows}</table></div>

<h2 class="s">Kept screens with no layout yet</h2><p>${MAP.other.length} kept screens fit none of the 14. Most are small families. The first four may each deserve a layout of their own: that is a question for the owner, not drawn here.</p>
<div class="tw"><table class="map"><tr><th>Kind</th><th class="num">Screens</th><th>URLs</th></tr>${otherRows}</table></div>

<h2 class="s">Never drawn</h2><p>${MAP.never_draw.length} URLs become redirects, so no board uses one as an example: ${MAP.never_draw.length - 1} with the verdict FORWARD-ONLY or MERGE in the audit, plus <code>/our-story</code>, which the owner removed on 6 Dec (About stays; Our story forwards to it). The list is in <code>build-sessions/consolidation-audit-2026-12-06/SITE.draft.md</code> on branch <code>audit/consolidation-2026-12-06</code> (platform PR #8809).</p>

<h2 class="s">What this set succeeds</h2><p>The approved one-page template sheet of 14 Nov (<code>prototypes/design_template_sheet_2026-11-14_fable.html</code>). Its "one main button", ⓘ, sheets and 760 px column still hold and are carried here. These boards add what was ruled after it: Part I (23 Nov), K1 to K3 (24 Nov), the supplier colours (2 Dec), K4 and K5 (6 Dec).</p>

<h2 class="s">Where the standards disagree</h2><p>Each board draws the default named here and repeats the question in its Notes.</p>
<ul class="q">
<li><b>Press timing.</b> MOTION § 4 row 1 says 120 in and 700 out. § 0 of the same file says it replaces those: 100 in to 0.97, 280 back on Spring. Drawn: § 0. The same stale 120 sits in § 4 rows 16 and 19 and § 5 row 35.</li>
<li><b>Dropdown on a phone.</b> HOUSE D2 says a PickMenu rises as a sheet on a phone. The code does that in two places only. Drawn: the sheet, with the shared backdrop.</li>
<li><b>Celebrate under K3.</b> No ruling says whether the payment and badge celebrations are layers. Not drawn.</li>
<li><b>HOUSE § 12.</b> Still open: website dark (#1), button height 40 or 44 (#2), the Features "premium pass" (#3), hero heights (#4), plan rows built three ways (#5), easings (#7). Drawn: each § 12 default.</li>
<li><b>Card radius and edge.</b> The corpus says cards are 12 px with a 1 px hairline and no shadow. The shipped tokens still give 14 px and a soft lift. Drawn: the corpus.</li>
<li><b>Empty state.</b> HOUSE F3 still asks for sample rows marked "Example". The 27 Nov row retired them. Drawn: one honest line and one action.</li>
<li><b>Sheet on a wide screen.</b> HOUSE C2 says a sheet becomes a dialog from 640. The shipped Sheet becomes a right-hand drawer from 1024 (701 on the host side). Drawn: a bottom sheet on a phone, the right pane or drawer when wide, and a small centred box for a confirm.</li>
<li><b>Long-press hold.</b> The token is 350 ms; the 3 Dec row says about half a second. Not drawn here.</li>
</ul>
</div>`;
  return { file: 'index.html', full: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">${head}</head><body>${body}</body></html>`, bare: `${head}${body}` };
}

export const INDEX = [indexBoard];
