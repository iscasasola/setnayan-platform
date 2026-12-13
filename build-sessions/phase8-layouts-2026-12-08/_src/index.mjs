// The index: the eight new boards beside the 25 boards of 6 Dec, every owner question in one list, and the plan link.
import { CSS, FONT } from './ht.mjs';
import { P8_CSS, fqs } from './lib8.mjs';

const CORPUS = 'https://github.com/iscasasola/Setnayan-specs/blob/main/prototypes/house_templates_2026-12-06/';
const DEC6 = {
  'A · Shared pieces': [['piece-button', 'Button'], ['piece-popup', 'Pop-up'], ['piece-confirm', 'Confirm sheet'], ['piece-states', 'Empty, error and failed read'], ['piece-loading', 'Loading'], ['piece-toast', 'Toast']],
  'B · Page templates': [['template-public', 'T-Public'], ['template-host', 'T-Host'], ['template-supplier', 'T-Supplier'], ['template-guest', 'T-Guest'], ['template-admin', 'T-Admin']],
  'C · Layouts': [['layout-list-row-sheet', 'List with a row sheet'], ['layout-record-folds', 'One record with folds'], ['layout-settings-form', 'Settings form'], ['layout-join-accept', 'Join / accept card'], ['layout-step-setup', 'Step-by-step setup'], ['layout-maker-tool', 'Maker / full-screen tool'], ['layout-guest-hub-page', 'Guest Event Hub page'], ['layout-live-control', 'Live control room'], ['layout-public-story', 'Public story / landing'], ['layout-directory', 'Directory / search results'], ['layout-numbers', 'Numbers and insights'], ['layout-public-shop', 'Public shop page'], ['layout-print-sheet', 'Print sheet'], ['layout-pricing', 'Pricing (stale: still draws the removed quiz)']],
};

function index(made) {
  const boards = made.slice().sort((a, b) => a.n - b.n);
  const cards = boards.map((b) => `<a href="${b.file}"><i>${String(b.n).padStart(2, '0')}</i><b>${b.title}</b><span>${b.carries}</span><span>${b.fq.length} owner question${b.fq.length === 1 ? '' : 's'}</span></a>`).join('');
  const dec6 = Object.entries(DEC6).map(([g, list]) => `<h3>${g}</h3><div class="idx">${list.map(([f, t]) => `<a href="${CORPUS}${f}.html"><i>6 Dec</i><b>${t}</b><span><code>${f}.html</code></span></a>`).join('')}</div>`).join('');
  let n = 0;
  const all = boards.map((b) => `<h3><a href="${b.file}">${b.n} · ${b.title}</a></h3><ol class="p8-fq" style="counter-reset:fq ${n}">${fqs(b.fq).replace(/^<ol class="p8-fq">/, '').replace(/<\/ol>$/, '')}</ol>${(n += b.fq.length, '')}`).join('');
  const css = `${CSS}${P8_CSS}
.idx a span+span{color:var(--b-acc);font:11px var(--f-mono)}
.notes h3 a{text-decoration:none}.notes h3 a:hover{text-decoration:underline}
.lead{max-width:74ch;color:var(--b-mute);margin:0 0 8px}
.cov td:first-child{white-space:normal}`;
  const body = `<div class="wrap">
<div class="bh" style="margin-top:20px"><h1>Phase 8 · the missing layouts</h1><span class="tag">Hosts · events · suppliers</span><span class="tag draft">Drawings · not yet approved</span></div>
<p class="lead">8 Dec 2026. The consolidation plan (PR #8867, § 3 "Phase 8") moves about 176 old-look screens onto shared layouts. Fable drew 25 boards on 6 Dec. The plan lists the layouts that had <b>no board yet</b>; Phase 8 stalls without them. These eight boards are those layouts, for the three areas the owner put first on 8 Dec: <i>"focus on the user, events, and suppliers first"</i>. Drawing and plan only: no app code is touched.</p>
<p class="lead">Every board opens on <b>Proposed</b>: Full, Empty, Failed read and Loading at 375 and at 1440, in light and in dark. <b>Now</b> shows the 6 Dec audit shots. <b>Routes and notes</b> lists the real routes it carries. <b>Owner questions</b> holds the function questions, apart from look choices.</p>

<section class="sec"><h2>The eight new boards</h2><p>Each line: the layout, what it carries, and how many function questions wait on the owner.</p><div class="idx">${cards}</div></section>

<section class="sec"><h2>The build plan</h2><p>Batches in the plan's order (supplier → payments and receipts → host → guest), the screens in each, and what blocks it: <a href="PLAN.md"><b>PLAN.md</b></a>.</p></section>

<section class="sec"><h2>What the plan asked for, and where it is</h2><p>The "Still to draw" list of the plan, line by line.</p>
<div class="tw"><table class="map cov"><thead><tr><th>The plan's line</th><th>Board</th><th>Note</th></tr></thead><tbody>
${boards.map((b) => `<tr><td>${b.planLine || b.title}</td><td><a href="${b.file}">${b.n} · ${b.title}</a></td><td>${b.planNote || ''}</td></tr>`).join('')}
<tr><td>The one sign-in door (question 32)</td><td>Not drawn</td><td>Skipped on purpose: the owner likes the shipped sign-in. It needs its own word from him before any drawing.</td></tr>
<tr><td>Pricing (the stale board)</td><td>Not drawn</td><td>Public. Waits with the other public layouts.</td></tr>
<tr><td>Public and admin layouts</td><td>Not drawn</td><td>The owner put hosts, events and suppliers first. Board 8 lists <code>/admin/catalogue</code> as a route only.</td></tr>
</tbody></table></div></section>

<section class="sec"><h2>Every owner question, in one list</h2><p>Function questions only. Each has what ships today and a recommendation. The same questions sit on their boards, with the frames they are about. A question the plan already raised carries a tag saying so. The numbers are the ones <a href="PLAN.md">PLAN.md</a> uses.</p><div class="notes" style="max-width:none">${all}</div></section>

<section class="sec"><h2>The 25 boards of 6 Dec</h2><p>They live in the specs corpus, not in this repository: <code>Setnayan-specs/prototypes/house_templates_2026-12-06/</code>. The links open each file on GitHub. To see them drawn, open the same file from a checkout of the corpus. None is approved yet. One difference to know: the 6 Dec shells draw the event tabs as Hub then Memories; these eight boards draw the shipped order, Today · Guests · Suppliers · Memories · Hub.</p><div class="notes" style="max-width:none">${dec6}</div></section>
</div>`;
  const head = `<meta name="claude:viewport-fit-sides" content="cover"><title>Phase 8 layouts · 8 Dec</title>${FONT}<style>${css}</style>`;
  return { file: 'index.html', full: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">${head}</head><body>${body}</body></html>` };
}
export const INDEX = [index];
