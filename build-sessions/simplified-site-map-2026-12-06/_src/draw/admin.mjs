// Admin batch: the three admin screens that had no approved drawing of their own (owner, 6 Dec, through the controller).
// Each is drawn from the shipped page: the same fields and the same actions, on the approved admin frame
// (five tabs 13 Nov · Focus | Full 14 Nov · regroup 17 Nov) in the house admin look: monochrome, and no glow in dark.
// The two records wear the house layout "One record with folds" (PR #8811, layout-record-folds.html).
import { shell, rise, rows, row, btn, ib, st, slot, peso, readFailed, ic, sel } from '../house-lib.mjs';

// ───────── small pieces ─────────
const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
const it = (b, s, e = '') => `<div class="la-it"><div class="t"><b>${b}</b><span>${s}</span></div>${e}</div>`;
const lab = (w) => `<div class="lab">${w}</div>`;
const area = (ph) => `<div class="inp" style="min-height:88px;align-items:flex-start;padding-top:12px"><span class="ph">${ph}</span></div>`;
/** The admin ReadFailed line, word for word (app/admin/_components/read-failed.tsx). It ships with no button. */
const unread = (what) => `<p class="q" role="alert" style="display:flex;gap:8px;align-items:flex-start">${ic('circle-alert', 16)}<span>Couldn’t read ${what} — that is not the same as none. Refresh to try again.</span></p>`;
const chev = (open) => `<span class="only-phone">${ic(open ? 'chevron-up' : 'chevron-down', 18)}</span><span class="only-wide">${ic('chevron-right', 18)}</span>`;
/** Folds, one open at a time: the open body sits under its row on a phone and in the right pane from 600 (the #8811 layout). */
const folds = (list, open) =>
  `<div class="card rows la-folds">${list.map((f) => `<div class="fold${f.t === open ? ' la-on' : ''}"><div class="t"><b>${f.t}</b><span>${f.s}</span></div>${chev(f.t === open)}</div>${f.t === open ? `<div class="fold-b only-phone">${f.body}</div>` : ''}`).join('')}</div>`;
const pane = (list, open) => {
  const f = list.find((x) => x.t === open);
  return f ? `<div class="card pad col-g"><div class="h2">${f.t}</div>${f.body}</div>` : undefined;
};
/** The approved top bar carries Focus | Full (14 Nov). A record opens in Full, with the five tabs. */
const FF = `<span class="ffsw" role="group" aria-label="Focus or Full"><span>Focus</span><span class="on">Full</span></span>`;
const adm = (o) => shell({ fam: 'adm', back: true, ...o }).replace('<span class="sp"></span><span class="ib">', `<span class="sp"></span>${FF}<span class="ib">`);
const record = (o) => adm({ on: 'Work', title: o.title, sub: o.sub, list: o.list ?? folds(o.folds, o.open), detail: o.detail === null ? undefined : o.detail ?? pane(o.folds, o.open) });

// ───────── 1 · /admin/editorial-review/[editorialId] ─────────
const WHERE = () => slot('where in the text', 'scan_flags[].label');
const flagBody = ({ original, note, done, rewrite }) =>
  `${lab('Original')}<div>${original}</div>${note ? `<div class="q">${note}</div>` : ''}${rewrite ? `${lab('Admin rewrite')}<div>${rewrite}</div>` : ''}${done ? '' : `<div class="rowf">${btn('Mark OK — no change', { icon: 'check' })}</div>${area('Write the corrected version here, then submit…')}<div class="rowf">${btn('Save rewrite', { icon: 'pencil' })}</div>`}`;
const edFolds = [
  { t: 'Vulgar · flag 1', s: 'Pending', body: `${lab(WHERE())}${flagBody({ original: '“…and then Paolo said the rudest thing I ever heard at a table.”', note: 'The scan’s note: a crude phrase in a quoted line.' })}` },
  { t: 'Vulgar · flag 2', s: 'Pending', body: flagBody({ original: '“…”', note: '' }) },
  { t: 'Grammar · flag 3', s: 'Pending', body: flagBody({ original: '“…”', note: '' }) },
  { t: 'Grammar · flag 4', s: 'Edited', body: flagBody({ original: '“…”', note: '', done: true, rewrite: '“…”' }) },
];
const edHead = ({ status, tone, line, main }) =>
  `<div>Editorial review · March 13, 2027</div><div class="rowf la-head">${st(status, tone)}<span class="sp"></span>${btn('Re-scan editorial', { icon: 'rotate-cw' })}</div>${main ? `<div class="rowf la-head">${main}</div>` : ''}${line ? `<div>${line}</div>` : ''}`;
const edFull = () =>
  record({ title: 'Carmina &amp; Paolo', folds: edFolds, open: 'Vulgar · flag 1', sub: edHead({ status: 'Needs review', tone: 'bad', line: `${slot('n', 'red flags still pending')} red flags must be resolved before unlocking.` }) });
const edEmpty = () =>
  record({
    title: 'Carmina &amp; Paolo',
    sub: edHead({ status: 'Clean', tone: 'ok', main: btn('Unlock for couple — all red flags resolved', { icon: 'lock-open', rank: 'main' }) }),
    list: `<div class="card pad"><p class="q">No flags — editorial was clean.</p></div>`,
    detail: null,
  });
const edFailed = () => adm({ on: 'Work', title: 'Editorial review', list: `<div class="card pad">${unread('this editorial')}</div>` });

// ───────── 2 · /admin/force-majeure/[flagId] ─────────
const CODE = () => slot('flag code', 'force_majeure_flags.public_id');
const deposit = `<div>Recorded · date held, awaiting supplier confirmation (2026-11-20)</div><div class="ph" style="height:120px;border-radius:var(--r-sm);display:flex;align-items:center;justify-content:center;color:var(--ink3);font-size:13px">The deposit proof on file</div>`;
const resolve = `${lab('Resolve as')}${sel('Refund issued')}${lab('Resolution notes (required — amount + channel)')}${area('')}<div class="rowf">${btn('Apply Refund issued', { icon: 'check' })}</div>`;
const fmFolds = ({ whole = false, bad = false } = {}) => [
  {
    t: 'Details',
    s: whole ? 'Whole event · Unassigned' : bad ? readFailed('Couldn’t read the booking') : 'Lira Catering · Unassigned',
    body: `<div>${kv('Event', `Carmina &amp; Paolo<br><small>${slot('event code', 'events.public_id')} · 2027-03-13</small>`)}${kv('Scope', whole ? 'Whole event' : bad ? readFailed('Couldn’t read the booking') : 'Lira Catering<br><small>catering</small>')}${kv('Filed by', 'Carmina Reyes')}${kv('Handler', 'Unassigned')}${whole ? '' : bad ? kv('Deposit', readFailed('Couldn’t read the deposit')) : ''}</div>${whole || bad ? '' : `${lab('Deposit')}${deposit}`}`,
  },
  ...(whole
    ? []
    : [
        {
          t: `Change orders (${bad ? '—' : slot('n', 'vendor_change_orders rows')})`,
          s: bad ? readFailed('Couldn’t read') : 'Newest first',
          body: bad
            ? unread('this booking’s change orders')
            : `<div>${it(`Add a carving station ＋${peso('vendor_change_orders.delta_amount_php')}`, 'Raised by couple · 2026-11-22 · acknowledged 2026-11-23', st('Accepted', 'ok'))}${it(`Remove the dessert table −${peso('vendor_change_orders.delta_amount_php')}`, 'Raised by vendor · 2026-11-25<br>Reason: the couple asked to keep it', st('Declined', 'q'))}</div>`,
        },
      ]),
  { t: 'Description', s: 'What the host wrote', body: `<div>The caterer told us on Dec 1 they can no longer serve on our date.</div>` },
  {
    t: `Evidence (${whole ? '0' : bad ? '3 attached' : slot('n', 'evidence files')})`,
    s: whole ? 'No evidence attached.' : bad ? readFailed('Couldn’t read') : 'Photos and files',
    body: whole
      ? `<p class="q">No evidence attached.</p>`
      : bad
        ? unread('3 attached files')
        : `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">${['file 1', 'file 2', 'file 3'].map((f) => `<div><div class="ph" style="aspect-ratio:1;border-radius:var(--r-sm)"></div><small style="color:var(--ink3)">${f}</small></div>`).join('')}</div>`,
  },
  { t: 'Resolve as', s: 'Refund issued · Rescheduled · Partial credit · Mediation · Resolved · Dismissed', body: resolve },
];
const fmHead = ({ status = 'Open', tone = 'bad' } = {}) =>
  `<div>Supplier cancellation · filed 2026-12-02 · ${slot('time left', 'formatAutoResolveCountdown')}</div><div class="rowf la-head">${st(status, tone)}<span class="sp"></span>${btn('Take ownership', { icon: 'shield-check', rank: 'main' })}</div><div>Assigns this flag to you and moves it to Under review.</div>`;
const fmFull = () => record({ title: CODE(), sub: fmHead(), folds: fmFolds(), open: 'Details' });
const fmEmpty = () => record({ title: CODE(), sub: fmHead().replace('Supplier cancellation', 'Typhoon'), folds: fmFolds({ whole: true }), open: 'Evidence (0)' });
const fmFailed = () => record({ title: CODE(), sub: fmHead(), folds: fmFolds({ bad: true }), open: 'Change orders (—)' });

// ───────── 3 · /admin/ugat/map ─────────
/** Behind the tool: Catalogue, with the door row the approved drawing already has (catalogue.html, Screens map). */
const catalogue = (overlay) =>
  adm({ back: false, on: 'Catalogue', title: 'Catalogue', list: rows(row({ t: 'Screens map', s: 'Read-only', chev: true })), overlay });
const seg = (words, on) => `<span class="ffsw">${words.map((w) => `<span${w === on ? ' class="on"' : ''}>${w}</span>`).join('')}</span>`;
const N = (what) => slot('n', what);
const node = (x, y, word, n, on = false) =>
  `<div class="ugn${on ? ' on' : ''}" style="left:${x}%;top:${y}%"><b>${word}</b><span>${n}</span></div>`;
const NODES = [
  [50, 16, 'Events'], [18, 30, 'Users'], [82, 30, 'Guests'], [18, 62, 'Suppliers'], [50, 46, 'Orders'], [82, 62, 'Service cards'], [34, 84, 'Threads'], [66, 84, 'Billing'], [50, 68, 'Taxonomy'],
];
const EDGES = [[50, 16, 18, 30], [50, 16, 82, 30], [50, 16, 50, 46], [18, 30, 18, 62], [18, 62, 50, 46], [18, 62, 82, 62], [82, 62, 50, 68], [18, 62, 34, 84], [50, 46, 66, 84]];
const canvas = ({ bad = false, on = '' } = {}) =>
  `<div class="ugc"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${EDGES.map(([a, b, c, d], i) => `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" class="${i === 2 ? 'ok' : ''}"/>`).join('')}</svg>${NODES.map(([x, y, w]) => node(x, y, w, bad && w === 'Orders' ? 'couldn’t read' : N(`getUgatCounts · ${w}`), w === on)).join('')}</div>`;
const sw = (tone) => `<i style="display:inline-block;width:14px;height:3px;border-radius:2px;vertical-align:middle;margin-right:6px;background:var(--${tone})"></i>`;
const legend = `<div class="q" style="display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12px"><span>${sw('ink3')}connection — <b>not checked</b></span><span>${sw('ok')}checked, carrying traffic</span><span>${sw('danger')}broken</span><span>${sw('warn')}drift risk</span><span>${sw('ink')}a joint (the edge is a table too)</span></div>`;
const scope = `<div class="q" style="font-size:12px"><b>Scope</b> · Platform, type-level. Counts are live (updated ${slot('how long ago', 'counts.computedAt')}); joint cards are static schema documentation. ${N('probe verdicts')} of ${N('UGAT_JOINTS')} joints are watched by a live probe — every other edge is not checked, not healthy.</div>`;
const tools = (view) =>
  `<div class="rowf" style="flex-wrap:wrap;gap:8px">${seg(['Map', 'Tables'], view)}${btn(`Health ${N('open audit findings')}`, { icon: 'activity' })}${view === 'Map' ? seg(['Entities', 'Joints', 'Fields'], 'Entities') : ''}</div>`;
const nodeCard = ({ bad = false } = {}) =>
  `<div class="card pad col-g ugcard"><div class="rowf"><div class="t" style="flex:1"><b>Orders</b><div class="q" style="font-size:12px">${bad ? 'couldn’t read' : 'live'}</div></div>${ib('x')}</div>${lab('At a glance · live')}<div>${kv('Total', bad ? readFailed('couldn’t read') : N('orders'))}${kv('Pending payment', bad ? readFailed('couldn’t read') : N('orders pending'))}</div>${lab('Table &amp; columns')}<div>${kv('Table', 'orders')}</div>${lab(`Connections ${N('edges')}`)}<div>${it('Events', 'the event an order belongs to', ic('chevron-right', 18))}${it('Billing', 'its payment and receipt', ic('chevron-right', 18))}</div>${lab('Actions')}<div class="rowf" style="flex-wrap:wrap;gap:8px">${btn('Open Order / activation table', { icon: 'layers' })}${btn('Open in admin', { icon: 'external-link' })}</div></div>`;
const mapTool = (body) => catalogue(rise({ title: 'Entity map<small>The live entity map — it shows what connects, and documents each binding.</small>', action: ib('search'), body }));
const mapFull = () => mapTool(`${tools('Map')}${scope}${legend}<div class="ugstage">${canvas({ on: 'Orders' })}${nodeCard()}</div>`);
const table = (state) =>
  `<div class="card pad col-g" style="flex:1"><div class="rowf"><div class="t" style="flex:1"><b>Threads</b><div class="q" style="font-size:12px">${state === 'bad' ? 'Couldn’t read this table — that is not the same as none.' : `${N('rows')} rows · live · page ${N('page')} of ${N('pages')}`}</div></div></div>${state === 'bad' ? '' : `<p class="q" style="display:flex;gap:8px">${ic('info', 16)}<span>No rows on this page.</span></p>`}</div>`;
const tableRail = `<div class="q" style="display:flex;flex-wrap:wrap;gap:6px;font-size:13px"><b style="width:100%;color:var(--ink)">Entity tables</b>${['Users', 'Events', 'Guests', 'Suppliers', 'Service cards', 'Orders', 'Threads', 'Billing'].map((w) => `<span class="chip"${w === 'Threads' ? ' style="outline:1.5px solid var(--ink)"' : ''}>${w}</span>`).join('')}</div>`;
const mapEmpty = () => mapTool(`${tools('Tables')}${scope}${tableRail}${table('empty')}`);
const mapFailed = () => mapTool(`${tools('Map')}${scope}${legend}<div class="ugstage">${canvas({ bad: true, on: 'Orders' })}${nodeCard({ bad: true })}</div>`);

const grid = (full, empty, failed) => ({ full, empty, 'Couldn’t read': failed });

export const screens = [
  {
    url: '/admin/editorial-review/[editorialId]',
    name: 'Editorial review · one recap',
    grid: grid(edFull, edEmpty, edFailed),
    kept: [
      'Opened from its Work queue row (the approved Work drawing, row work-q-editorial); Back returns to the queue',
      'Head: "Editorial review", the couple’s name ("Unnamed couple" when there is none), the event date, and the scan state: Needs review · Scanning… · Pending scan · Clean · Cleared · Scan skipped',
      '"Unlock for couple — all red flags resolved" shows only after a finished scan with no red flag pending. Otherwise the page says "n red flags must be resolved before unlocking." or "The scan hasn’t finished, so this can’t be unlocked yet. Re-scan if it seems stuck." Once done: "Unlocked for couple on {date and time}"',
      '"Re-scan editorial" in every state',
      'Each flag: Vulgar (red) or Grammar, its label, "Original", the scan’s note, then "Mark OK — no change" or a rewrite box ("Write the corrected version here, then submit…") with "Save rewrite". A resolved flag is dimmed and shows its status, "· edited" and the "Admin rewrite"',
      'No flags: "No flags — editorial was clean." or "No flags yet — the scan hasn’t finished."',
      'A refused read says "Couldn’t read this editorial — that is not the same as none. Refresh to try again." under the title "Editorial review"',
    ],
    removed: [
      'Every flag open at once: the flags are folds, one open at a time (the house record layout)',
      'The filled "Save rewrite" button: Unlock is the one main button, so buttons inside a fold are neutral',
      'The coloured status and severity pills in yellow, green and grey: one status word in the house tones',
    ],
    sources: ['apps/web/app/admin/editorial-review/[editorialId]/page.tsx', 'apps/web/app/admin/editorial-review/[editorialId]/actions.ts', 'apps/web/app/admin/_components/read-failed.tsx', 'apps/web/lib/editorial-scan.ts'],
    questions: [
      'Flags are drawn as folds, one open at a time, instead of all open in one list. OK?',
      '"Save rewrite" is drawn neutral, so "Unlock for couple" is the one main button. OK?',
      'The failed read ships with no button ("Refresh to try again."). Add a "Try again" button, as the house error state has?',
      'The page has no "Back to queue" link today (the dispute record has one). Is the top bar’s back enough?',
    ],
  },
  {
    url: '/admin/force-majeure/[flagId]',
    name: 'Dispute · one flag',
    grid: grid(fmFull, fmEmpty, fmFailed),
    kept: [
      'Opened from its Work queue row (the approved Work drawing, row work-q-force-majeure); "Back to queue" is the top bar’s back',
      'Head: the flag’s code as the name, the kind (Typhoon · Family emergency · Supplier cancellation · Venue cancellation · Other), "filed {date}", the auto-resolve countdown or "Resolved {date}", and the status',
      'Details: Event (name, code, date) · Scope (the supplier and category, or "Whole event") · Filed by (opens an email) · Handler (or "Unassigned") · Deposit ("Acknowledged by supplier (date)", "Recorded · date held, awaiting supplier confirmation (date)" or "No deposit recorded", with the proof shown)',
      'Change orders (n), only when the flag names a booking: title, the plus or minus amount, "Raised by {couple or vendor} · date · acknowledged date", and "Reason: …" on a declined one. Empty: "No change orders on this booking."',
      'Description, as the host wrote it. Evidence (n) as tiles "file 1…", or "No evidence attached.". Resolution notes when there are any',
      '"Take ownership": "Assigns this flag to you and moves it to Under review."',
      '"Resolve as" with the same six outcomes (Refund issued · Rescheduled · Partial credit · Mediation · Resolved · Dismissed), "Resolution notes" (required with amount and channel for a refund or a credit, optional otherwise; "Short note for the couple and the audit trail.") and "Apply {outcome}"',
      'Each part that cannot be read says so on its own: "Couldn’t read the booking", "Couldn’t read the deposit", "Couldn’t open the deposit proof just now.", "Couldn’t read this booking’s change orders…", "Couldn’t read 3 attached files…". The count reads "—" or "3 attached", never 0',
    ],
    removed: [
      'The six open-and-close outcome blocks: one dropdown holds the same six outcomes (any set of choices is a dropdown)',
      'The long page of sections: the same sections are folds, one open at a time',
      'The coloured status pills: one status word in the house tones',
    ],
    sources: ['apps/web/app/admin/force-majeure/[flagId]/page.tsx', 'apps/web/app/admin/force-majeure/actions.ts', 'apps/web/lib/force-majeure.ts', 'apps/web/app/admin/_components/record-kit.tsx'],
    questions: [
      '"Take ownership" is drawn as the head’s one main button (it is a neutral button under Actions today). OK?',
      'The six outcomes are one dropdown with one notes box, instead of six blocks. OK?',
      'A change order’s amount is formatted inside the page today, not through lib/php.ts. Move it to the one peso formatter in the build?',
      'A change order says "Raised by vendor" (the stored word). Show "supplier"?',
      'If the flag itself cannot be read, the page throws to the error page today. Should it say "Couldn’t read this flag" in place, as the editorial record does?',
      'The page and its title say "Force majeure flag"; the host’s page says "Disputes". Use "Dispute" on the admin record too?',
    ],
  },
  {
    url: '/admin/ugat/map',
    name: 'Entity map',
    grid: grid(mapFull, mapEmpty, mapFailed),
    kept: [
      'A full-screen tool under Catalogue, reached from the existing door row of the approved Catalogue drawing (Screens map); ✕ returns to Catalogue',
      'Title "Entity map" and its line: "The live entity map — it shows what connects, and documents each binding."',
      'View: Map · Tables. Health, with the count of open audit findings. Resolution: Entities · Joints · Fields',
      'Scope: Platform, type-level, with the note that counts are live, joint cards are static, and how many joints a live probe watches ("every other edge is not checked, not healthy")',
      'The legend: connection, not checked · checked, carrying traffic · broken · drift risk · a joint',
      'The map of entity types with a live count on each; pressing one opens its card: At a glance · Table and columns · Connections · Audit findings · Actions ("Open {type} table", "Open in admin")',
      'Search across suppliers, events, guests, users, orders and taxonomy (⌘K), with the saved questions',
      'Tables: the list of entity tables; each shows "n rows · live · page x of y", its note and its rows. An empty page says "No rows on this page."',
      'A count that cannot be read says "couldn’t read" on the node and in the card; a table says "Couldn’t read this table — that is not the same as none."',
    ],
    removed: [
      'The always-open search box: search is an icon until pressed',
      'The console’s own colours: it wears the admin look, monochrome, and no glow in dark',
      'The label "Record actions — slice 3" for actions that do not exist yet',
      'The word "Vendor" on the type and its table button: "Supplier"',
    ],
    sources: ['apps/web/app/admin/ugat/map/page.tsx', 'apps/web/app/admin/ugat/_components/ugat-console.tsx', 'apps/web/app/admin/ugat/_components/ugat-console.css', 'apps/web/lib/ugat/graph.ts', 'apps/web/lib/ugat/data.ts'],
    questions: [
      'The map draws nine entity types here. The code lists more types (seat plan, gallery, live studio and others). Should the drawing show all of them, grouped?',
      'On a phone the node card is drawn under the map, not as a side card over it. OK?',
      'Search is drawn as an icon until pressed (the shipped console keeps the box open, with ⌘K). OK?',
      'The console’s own colour set goes; it wears admin monochrome. Edge states keep the house ok, warn and danger tones only. OK?',
      'The approved Catalogue drawing calls the door "Screens map"; the page calls itself "Entity map". Which name stays?',
    ],
  },
];
