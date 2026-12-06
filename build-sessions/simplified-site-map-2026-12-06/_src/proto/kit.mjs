// The working-prototype kit. House pieces (from house-lib.mjs) plus the small set of attributes the page's script understands,
// so every control in the prototype does something real: opens a panel on top, closes back, switches, takes typing, adds a row.
// A module never writes its own <script> or its own CSS: it composes these.
export { ic, esc, btn, ib, st, row, rows, empty, errorState, readFailed } from '../house-lib.mjs';
import { ic, esc } from '../house-lib.mjs';

/** Add attributes to the first tag of a piece: a(btn('Save', { rank: 'main' }), toast('Saved', { then: 'close' })). */
export const a = (html, ...attrs) => html.replace(/^(\s*<[a-zA-Z0-9]+)/, `$1 ${attrs.filter(Boolean).join(' ')}`);

// ───────── actions (each returns an attribute string for a()) ─────────
/** Go to a main screen: 'host:Today' · 'host:Guests' · 'host:Suppliers' · 'host:Hub' · 'host:Memories' · 'home:Home' … */
export const go = (screen) => `data-go="${screen}"`;
/** Open a panel ON TOP of where the person is (a panel can open another panel; closing returns one step). */
export const open = (panelId) => `data-open="${panelId}"`;
/** Close the top panel (returns to what was under it). */
export const close = () => 'data-close';
/** Show a toast. undo: the toast offers Undo (it reverts a remove or a switch). then: 'close' closes the top panel after. */
export const toast = (text, { undo = false, then = '' } = {}) => `data-toast="${esc(text).replace(/"/g, '&quot;')}"${undo ? ' data-undo' : ''}${then ? ` data-then="${then}"` : ''}`;
/** Set the text of an element by id (a status word, a total). tone: ok | warn | bad | q sets the status tone too.
 *  sKey: when the element sits in a list row, the row's status key becomes this, so the live counts follow. */
export const set = (targetId, text, tone = '', sKey = '') => `data-set="${targetId}" data-val="${esc(text).replace(/"/g, '&quot;')}"${tone ? ` data-tone="${tone}"` : ''}${sKey ? ` data-s-to="${sKey}"` : ''}`;
/** Remove the row this control sits in ([data-item]), with an Undo toast. */
export const remove = (word = 'Removed') => `data-remove="${esc(word)}"`;
/** Tick the row this control sits in (a to-do): toggles its done state. */
export const check = () => 'data-check';
/** Add a row to a list from an input: the template's {{v}} becomes what was typed. Empty input shows its error. */
export const add = (listId, inputId, templateId) => `data-add="${listId}" data-src="${inputId}" data-tpl="${templateId}"`;
/** Check the required fields of the panel this button sits in; when they pass, run its toast/then. */
export const submit = () => 'data-submit';

// ───────── working pieces ─────────
/** A real text input in the house look. required: an empty value shows "This is needed." on submit. */
export const input = ({ id, label = '', value = '', placeholder = '', type = 'text', required = false, enter = '' }) =>
  `<label class="pf">${label ? `<span class="lab">${label}</span>` : ''}<input class="pin-i" id="${id}" type="${type}" value="${esc(value).replace(/"/g, '&quot;')}" placeholder="${esc(placeholder).replace(/"/g, '&quot;')}"${required ? ' required' : ''}${enter ? ` data-enter="${enter}"` : ''}><span class="perr">This is needed.</span></label>`;
export const area = ({ id, label = '', value = '', placeholder = '', required = false, rows: n = 3 }) =>
  `<label class="pf">${label ? `<span class="lab">${label}</span>` : ''}<textarea class="pin-i" id="${id}" rows="${n}" placeholder="${esc(placeholder).replace(/"/g, '&quot;')}"${required ? ' required' : ''}>${esc(value)}</textarea><span class="perr">This is needed.</span></label>`;
/** A dropdown (the house PickMenu, as a real select). views: name of a view group it switches (see view()). */
export const select = ({ id, options, on = options[0], views = '' }) =>
  `<span class="sel psel"><select id="${id}"${views ? ` data-views="${views}"` : ''}>${options.map((o) => `<option${o === on ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>${ic('chevron-down', 16)}</span>`;
/** A yes/no switch row. It switches when pressed. */
export const sw = ({ label, sub = '', on = false, id = '' }) =>
  `<div class="frow" data-toggle role="switch" aria-checked="${on}"><div class="l">${label}${sub ? `<small>${sub}</small>` : ''}</div><span class="sw2${on ? ' on' : ''}"${id ? ` id="${id}"` : ''}></span></div>`;
/** Two or three views of one screen (the house PillSelector). Pair with view(name, label, html) blocks. */
export const pills = (name, labels, on = labels[0]) =>
  `<span class="ffsw" data-pills="${name}">${labels.map((l) => `<span data-pill="${esc(l)}"${l === on ? ' class="on"' : ''}>${l}</span>`).join('')}</span>`;
export const view = (name, label, html, on = false) => `<div data-view="${name}:${esc(label)}"${on ? '' : ' hidden'} class="pview">${html}</div>`;
/** A list whose rows can be searched, counted, added to and removed from. Each row is item(html). */
export const list = (id, items, { emptyWord = 'Nothing here yet.' } = {}) =>
  `<div class="card rows" data-list="${id}">${items.join('')}<p class="q pempty" data-empty="${id}" hidden>${emptyWord}</p></div>`;
/** One row of a list. s: a status key the counters can count (e.g. 'coming'). */
export const item = (html, { s = '' } = {}) => html.replace(/^(\s*<[a-zA-Z0-9]+)/, `$1 data-item${s ? ` data-s="${s}"` : ''}`);
/** A hidden template for add(): use {{v}} where the typed text goes. */
export const tpl = (id, html) => `<template id="${id}">${html}</template>`;
/** Search box that filters a list as the person types. */
export const search = (listId, placeholder = 'Search') =>
  `<label class="pillin psearch">${ic('search', 18)}<input data-filter="${listId}" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}"></label>`;
/** A live count of a list's rows. where: count only rows with that status key. */
export const count = (listId, where = '') => `<span data-count="${listId}"${where ? ` data-where="${where}"` : ''}>0</span>`;
/** One step of a step-by-step flow (one question per step). next(name, n) on a button moves to step n. */
export const step = (name, n, html) => `<div data-stepview="${name}:${n}"${n === 1 ? '' : ' hidden'} class="pview">${html}</div>`;
export const next = (name, n) => `data-step="${name}:${n}"`;

// ───────── money ─────────
// No price is typed. A Setnayan price (a plan, credits, an add-on) is always "₱ —". The EVENT's own money (a budget, a quote, a
// payment) comes from the sample data below and is marked as sample wherever it shows.
export const price = () => '<span class="pprice" title="Read from the live price table">₱ —</span>';
export const peso = (n) => `<span class="psample" title="Sample data">₱${Number(n).toLocaleString('en-PH')}</span>`;

// ───────── one sample event, shared by every module so screens agree with each other ─────────
export const SAMPLE = {
  event: 'Carmina &amp; Paolo', eventPlain: 'Carmina & Paolo', type: 'Wedding', date: 'Sat, Dec 12, 2026', dateShort: 'Dec 12', venue: 'Seda Vertis North', city: 'Quezon City', daysToGo: 6,
  hosts: ['Carmina Reyes', 'Paolo Santos'],
  // The event's own money (sample). Agreed + paid follow the one budget reader's shape: committed = paid + stillOwed.
  money: { target: 850000, agreed: 612000, paid: 248000, stillOwed: 364000, nextDue: 45000 },
  guests: [
    { n: 'Ana Reyes', side: 'Bride', s: 'coming', table: 'Table 1', plus: 'Rafael Torres' },
    { n: 'Miguel Santos', side: 'Groom', s: 'coming', table: 'Table 1' },
    { n: 'Lorna Villanueva', side: 'Bride', s: 'coming', table: 'Table 3' },
    { n: 'Rosa Santos', side: 'Groom', s: 'coming', table: 'Table 3' },
    { n: 'Daniel Ramos', side: 'Groom', s: 'coming', table: 'Table 2', role: 'Best Man' },
    { n: 'Bea Villanueva', side: 'Bride', s: 'coming', table: 'Table 2', role: 'Maid of Honor' },
    { n: 'Nina Robles', side: 'Bride', s: 'noreply', table: '' },
    { n: 'Rico Manalo', side: 'Groom', s: 'noreply', table: '' },
    { n: 'Vic Samonte', side: 'Groom', s: 'noreply', table: '' },
    { n: 'Dino Sy', side: 'Bride', s: 'toinvite', table: '' },
    { n: 'Carla Mendoza', side: 'Bride', s: 'toinvite', table: '' },
    { n: 'Tess Aquino', side: 'Groom', s: 'declined', table: '' },
  ],
  suppliers: [
    { n: 'Lira Catering', cat: 'Catering', s: 'Booked', agreed: 280000, paid: 140000 },
    { n: 'Studio Uno', cat: 'Photo &amp; Video', s: 'Booked', agreed: 120000, paid: 60000 },
    { n: 'Hardin Florals', cat: 'Florist', s: 'Quote in', quote: 68000 },
    { n: 'Lente Co.', cat: 'Photo &amp; Video', s: 'In your list' },
    { n: 'Tinig Strings', cat: 'Music', s: 'Booked', agreed: 48000, paid: 48000 },
  ],
  // The supplier side of the same world: the shop that the supplier console belongs to, and its clients.
  shop: { n: 'Lira Catering', cat: 'Catering', city: 'Quezon City', owner: 'Lira Mendoza', plan: 'Pro', verified: true,
    clients: [
      { n: 'Carmina &amp; Paolo', type: 'Wedding', date: 'Sat, Dec 12, 2026', s: 'Booked', service: 'Filipino buffet', agreed: 280000, paid: 140000 },
      { n: 'Ana &amp; Miguel', type: 'Wedding', date: 'Sat, Mar 13, 2027', s: 'Asked', service: 'Filipino buffet' },
      { n: 'Lim family', type: 'Debut', date: 'Sat, Jan 9, 2027', s: 'Booked', service: 'Cocktail spread', agreed: 96000, paid: 30000 },
      { n: 'Reyes family', type: 'Baptism', date: 'Sun, Jan 17, 2027', s: 'Quote sent', service: 'Merienda table', quote: 42000 },
      { n: 'Dela Cruz family', type: 'Birthday', date: 'Sat, Nov 28, 2026', s: 'Done', service: 'Filipino buffet', agreed: 64000, paid: 64000 },
    ],
    cards: [
      { n: 'Filipino buffet', s: 'Online', inquiries: 6 },
      { n: 'Cocktail spread', s: 'Online', inquiries: 2 },
      { n: 'Merienda table', s: 'Online', inquiries: 1 },
      { n: 'Lechon carving station', s: 'Offline', inquiries: 0 },
    ],
    team: [['Lira Mendoza', 'Owner'], ['Jun Ramos', 'Shop Manager'], ['Tess Lim', 'Account Manager']],
  },
  schedule: [['2:30 PM', 'Guests arrive'], ['3:00 PM', 'Ceremony'], ['4:30 PM', 'Photos'], ['5:00 PM', 'Reception'], ['7:30 PM', 'First dance']],
};
