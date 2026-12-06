// Admin › Catalogue: the tab (approved drawing admin_reorg_2026-11-16, section "Full · Catalogue": the head numbers, then one
// card per group) and the three merged pages behind its cards. Each merged page is ONE page with ONE What dropdown:
//   Services (/admin/categories)             · Supplier categories · Event types · Religions · Hub tools · Requests · Budget benchmarks
//   Studio (/admin/studio)                   · every content library that folds in, plus its own Fabric types and Makers
//   How the app finds things (/admin/ugat)   · Menus & icons · Onboarding · Search memory · AI brain (old); its Entity map
//   (/admin/ugat/map, a full-screen tool) holds the map, the Screens map (pick an area, search its screens) and the tables.
// A card switches the tab to that page (a view of the tab's home); the arrow beside the page name returns to the landing.
// Shipped pages read: catalogue · categories (+ requests, requests/[requestId]) · budget-planner · studio and its surfaces ·
// background-videos · hub-music · website · website-media · moodboard-library · reveal-studio · songs · recaps · real-stories ·
// social-queue · ugat and its surfaces · menus · onboarding · search-memory · ugat/map.
// Held (switched off): /admin/studio?tab=patiktok is left out. Sample data only; no price is typed.
import * as K from './kit.mjs';
const { a, btn, ib, st, row, ic } = K;

const P = 'adm-c-';
const TAB = 'Catalogue';
const HOME = `${P}home`;
const S = K.SAMPLE;

// ───────── small pieces ─────────
const kv = (k, v) => `<div class="kv"><span>${k}</span><b style="text-align:right">${v}</b></div>`;
const lab = (w) => `<div class="lab">${w}</div>`;
const note = (w) => `<p class="q">${w}</p>`;
const h3 = (w, e = '') => `<div class="rowf"><div class="h3" style="flex:1;min-width:0">${w}</div>${e}</div>`;
const col = (...parts) => `<div class="col-g">${parts.flat().join('')}</div>`;
const sheet = (id, title, body, footer) => ({ id: P + id, kind: 'sheet', tab: TAB, title, body, ...(footer ? { footer } : {}) });
const say = (text, then = '') => K.toast(text, then ? { then } : {});
const aria = (word) => `aria-label="${word}"`;
const thumb = (w = 48, h = 48) => `<div class="ph" style="width:${w}px;height:${h}px;flex:none"></div>`;
const iconBox = (name) => `<span style="display:grid;place-items:center;width:40px;height:40px;border-radius:var(--r-sm);background:var(--sec);flex:none">${ic(name)}</span>`;
const pick = (word, select) => `<div class="rowf"><span class="lab" style="flex:1;min-width:0">${word}</span>${select}</div>`;
/** A door between the views of the tab's home: the landing's cards, and each page's way back. */
const door = (to, html) => `<div data-pills="${HOME}">${a(html, `data-pill="${to}"`)}</div>`;
/** The top of a merged page: back to the landing, the page's name, then its ONE dropdown. */
const pageHead = (title, line, select) =>
  `<div class="rowf" data-pills="${HOME}">${a(ib('chevron-left'), 'data-pill="Catalogue"', aria('Back to Catalogue'))}<div class="h2" style="flex:1;min-width:0">${title}</div></div>${note(line)}${pick('What', select)}`;
/** A small switch that sits inside a list row. */
const sw2 = (on, word) => `<span class="sw2${on ? ' on' : ''}" data-toggle role="switch" aria-checked="${on}" ${aria(word)}></span>`;
/** A list row with a switch (and, when del is given, a remove with Undo). */
const swItem = ({ t, s = '', on = true, word = 'Shown', del = '', lead = '', key = '' }) =>
  K.item(row({ t, s, lead, e: `<span class="rowf">${sw2(on, word)}${del ? a(ib('trash-2'), K.remove(del), aria('Remove')) : ''}</span>` }), { s: key });
/** Type a name, press the button: a new row joins the list. */
const adder = (list, key, placeholder, word, tplId) =>
  `<div class="rowf" style="align-items:flex-start"><div style="flex:1;min-width:0">${K.input({ id: `${P}${key}`, placeholder, enter: `${P}${key}-go` })}</div>${a(btn(word, { icon: 'plus' }), `id="${P}${key}-go"`, 'style="margin-top:6px"', K.add(P + list, `${P}${key}`, P + tplId))}</div>`;
const swTpl = (id, sub, word, on = false) => K.tpl(P + id, swItem({ t: '{{v}}', s: sub, on, word, del: 'Removed' }));

// ═════════ Services · /admin/categories ═════════
const GROUPS = ['Food &amp; drinks', 'Photo &amp; video', 'Flowers &amp; styling', 'Music &amp; lights'];
const CATS = [
  { id: 1, n: 'Catering', g: 0, svcs: ['Buffet catering', 'Plated dinner', 'Food stations'] },
  { id: 2, n: 'Cakes &amp; desserts', g: 0, svcs: ['Wedding cakes', 'Dessert tables'] },
  { id: 3, n: 'Photographers', g: 1, svcs: ['Wedding photography', 'Same-day edit'] },
  { id: 4, n: 'Videographers', g: 1, svcs: ['Wedding films'] },
  { id: 5, n: 'Florists', g: 2, svcs: ['Bridal bouquets', 'Ceremony flowers'] },
  { id: 6, n: 'Event styling', g: 2, svcs: ['Reception styling'] },
  { id: 7, n: 'Bands &amp; singers', g: 3, svcs: ['String quartet', 'Acoustic band'] },
  { id: 8, n: 'Lights &amp; sound', g: 3, svcs: [], hidden: true },
];
const plain = (s) => s.replace(/&amp;/g, '&');
const catNames = CATS.map((c) => plain(c.n));
const ORD = ['1st', '2nd', '3rd', '4th'];

const catRow = (c) =>
  K.item(a(row({
    t: c.n,
    s: `${GROUPS[c.g]} · ${K.count(`${P}cat-svcs-${c.id}`)} services`,
    e: `<span class="st ${c.hidden ? 'q' : 'ok'}" id="${P}cat-st-${c.id}">${c.hidden ? 'Hidden' : 'Shown'}</span>`,
    chev: true,
  }), K.open(`${P}cat-${c.id}`)));

const catSheet = (c) => {
  const mates = CATS.filter((x) => x.g === c.g);
  const others = CATS.filter((x) => x.id !== c.id).map((x) => plain(x.n));
  return sheet(`cat-${c.id}`, c.n, col(
    note(`Category · ${GROUPS[c.g]}`),
    K.input({ id: `${P}cat-name-${c.id}`, label: 'Name', value: plain(c.n) }),
    `<div class="card rows">
      <div class="frow"><div class="l">Group<small>Where it sits</small></div>${K.select({ id: `${P}cat-group-${c.id}`, options: GROUPS.map(plain), on: plain(GROUPS[c.g]) })}</div>
      <div class="frow"><div class="l">Order<small>Among its neighbours in this group</small></div>${K.select({ id: `${P}cat-order-${c.id}`, options: mates.map((_, i) => `${ORD[i]} of ${mates.length}`), on: `${ORD[mates.indexOf(c)]} of ${mates.length}` })}</div>
      ${K.sw({ label: 'Hidden from couples', sub: 'Shops keep it; couples do not see it', on: !!c.hidden })}
      ${K.sw({ label: 'One per event', sub: 'A host books this once' })}
    </div>`,
    h3('Services', `<b>${K.count(`${P}cat-svcs-${c.id}`)}</b>`),
    note('What suppliers pick in their shop: the last level before the parts.'),
    K.list(`${P}cat-svcs-${c.id}`, c.svcs.map((s) => K.item(row({ t: s, s: `${c.n} › ${s}` }))), { emptyWord: 'No service yet. No shop can file here until one exists.' }),
    adder(`cat-svcs-${c.id}`, `cat-new-${c.id}`, 'New service name', 'Add', 'tpl-svc'),
    `<div class="card pad col-g">
      <div class="h3">Delete category…</div>
      ${note('Everything it holds moves to the category you pick: nothing is stranded. Keys and links stay the same. This cannot be undone.')}
      ${pick('Move everything to', K.select({ id: `${P}cat-dest-${c.id}`, options: others }))}
      ${a(btn('Delete category', { icon: 'trash-2', cls: 'dngr' }), K.set(`${P}cat-st-${c.id}`, 'Deleted', 'bad'), say('Deleted. Its services moved.', 'close'))}
    </div>`,
  ), a(btn('Save category', { icon: 'check', rank: 'main', cls: 'cta' }), say('Saved', 'close')));
};

const categoriesView = col(
  note(`Groups hold categories · categories hold services · shops list cards under a service. ${K.count(`${P}cats`)} categories in ${GROUPS.length} groups.`),
  K.search(`${P}cats`, 'Find a group, category or service'),
  K.list(`${P}cats`, CATS.map(catRow), { emptyWord: 'No category matches.' }),
  adder('cats', 'cat-new', 'Add a category', 'Add', 'tpl-cat'),
  a(btn('Download the list', { icon: 'download' }), say('The list is downloading as a PDF')),
);

// Event types and religions: one row each, shown to couples or not; + Add.
const ETS = [['Wedding', 'all categories', true], ['Debut', '7 of 8 categories', true], ['Birthday', 'all categories', true], ['Baptism', '6 of 8 categories', true], ['Corporate event', '5 of 8 categories', false]];
const eventTypesView = col(
  note(`${K.count(`${P}ets`)} event types. A switch that is on puts the type in the picker hosts see.`),
  K.search(`${P}ets`, 'Find an event type'),
  K.list(`${P}ets`, ETS.map(([t, s, on]) => swItem({ t, s, on, word: 'In the picker' })), { emptyWord: 'Nothing matches.' }),
  adder('ets', 'et-new', 'New event type', 'Add', 'tpl-et'),
);
const RELS = [['Catholic', 'What to expect: written', true], ['Christian', 'What to expect: written', true], ['Civil', 'civil · What to expect: written', true], ['Muslim', 'What to expect: not written yet', false], ['Mixed-faith couples', 'What to expect', true]];
const religionsView = col(
  note(`${K.count(`${P}rels`)} religions. A switch that is on makes it live for couples.`),
  K.search(`${P}rels`, 'Find a religion'),
  K.list(`${P}rels`, RELS.map(([t, s, on]) => swItem({ t, s, on, word: 'Live for couples' })), { emptyWord: 'Nothing matches.' }),
  adder('rels', 'rel-new', 'New religion', 'Add', 'tpl-rel'),
);

// Hub tools: the tools a supplier of one category sees first on the day.
const SCAN = ['Once', 'Ordered → Received', 'Unlimited', 'Group session', 'Roaming'];
const HUBTOOLS = {
  Catering: [['Headcount', true], ['Dietary &amp; allergies', true], ['Serving times', true], ['Quantity vs guests', true], ['Load-in &amp; venue access', false], ['Crew roster', false]],
  Photographers: [['Run of show (live)', true], ['Entourage', true], ['Papic camera', true], ['Crew roster', false], ['Itinerary', false]],
  Florists: [['Delivery &amp; drop-off', true], ['Load-in &amp; venue access', true], ['Personalisation list', false], ['Paperwork checklist', false]],
};
const hubToolsView = col(
  pick('Category', K.select({ id: `${P}hub-cat`, options: Object.keys(HUBTOOLS), views: `${P}hub` })),
  Object.entries(HUBTOOLS).map(([cat, tools], n) => K.view(`${P}hub`, cat, col(
    `<div class="h3">Suggested for ${cat}</div>`,
    note(`On the day every supplier can pick any tool. These are the ones a ${cat} supplier sees first. The approved starting set (28 Oct).`),
    `<div class="card rows">${tools.map(([t, on]) => K.sw({ label: t, on })).join('')}
      <div class="frow"><div class="l">Scan default<small>The supplier can change it per event.</small></div>${K.select({ id: `${P}hub-scan-${n}`, options: SCAN })}</div></div>`,
  ), n === 0)),
);

// Requests: what suppliers asked us to add.
const REQS = [
  { id: 1, label: 'Grazing table', cat: 'Catering', group: 'Food &amp; drinks', shop: 'Lira Catering', names: ['Lira Catering', 'Kusina Luntian'], date: 'Dec 3', note: 'Clients ask for this by name. It is not a buffet.', cards: 2 },
  { id: 2, label: 'Mobile coffee cart', cat: 'Catering', group: 'Food &amp; drinks', shop: 'Kape Kariton', names: ['Kape Kariton'], date: 'Dec 5', note: '', cards: 0 },
  { id: 3, label: 'Drone shots', cat: 'Videographers', group: 'Photo &amp; video', shop: 'Studio Uno', names: ['Studio Uno'], date: 'Nov 28', done: ['Moved', 'ok', 'Moved to Videographers › Wedding films', 'We already list aerial shots under Wedding films.'] },
  { id: 4, label: 'Fireworks', cat: 'Lights &amp; sound', group: 'Music &amp; lights', shop: 'Tinig Strings', names: ['Tinig Strings'], date: 'Nov 21', done: ['Not added', 'bad', 'Not added', 'Fireworks need a permit we cannot check yet.'] },
];
const reqRow = (r) =>
  K.item(a(row({
    t: `“${r.label}”${r.names.length > 1 ? ` <span class="badge">${r.names.length} shops</span>` : ''}`,
    s: `${r.cat} · ${r.shop}${r.names.length > 1 ? ` +${r.names.length - 1}` : ''} · ${r.date}`,
    e: `<span class="st ${r.done ? r.done[1] : 'warn'}" id="${P}req-st-${r.id}">${r.done ? r.done[0] : 'Pending'}</span>`,
    chev: true,
  }), K.open(`${P}req-${r.id}`)), { s: r.done ? 'decided' : 'pending' });

const SVC_ALL = CATS.flatMap((c) => c.svcs.map((s) => [s, c]));
const reqSheet = (r) => {
  const facts = `<div class="card pad">
    ${kv('Filed under', `${r.group} › ${r.cat} › Others`)}
    ${r.note ? kv('Their note', r.note) : ''}
    ${kv('Asked by', r.names.length > 1 ? `${r.names.length} shops` : r.shop)}
    ${kv('Cards', r.cards === undefined ? 'Moved with the decision' : `${r.cards} under ${r.cat} › Others`)}
  </div>${r.names.length > 1 ? note(`The shops: ${r.names.join(' · ')}`) : ''}`;
  if (r.done) {
    return sheet(`req-${r.id}`, `“${r.label}”`, col(
      note(`${r.date} · ${r.shop}`), facts,
      `<div class="card pad">${kv('Decision', r.done[2])}${kv('Note sent', r.done[3])}</div>`,
      note('A decided request is not re-decided here. Merging or moving the service happens on the categories list.'),
    ));
  }
  const D = `${P}req-d${r.id}`;
  const decided = (word, tone, said) => [K.set(`${P}req-st-${r.id}`, word, tone, 'decided'), say(said, 'close')];
  const cardsLine = (to) => `<p class="q"><b>${r.cards ? `${r.cards} cards move from ${r.cat} › Others to ${to}.` : 'No cards to move: the shop has not made one here yet.'}</b></p>`;
  const noteBox = (key, required) => K.area({ id: `${P}req-${key}-${r.id}`, label: `Note to the supplier${r.names.length > 1 ? 's' : ''}${required ? '' : ' (optional)'}`, placeholder: required ? 'Say why, in plain words. They read this.' : 'They read this under the decision.', required, rows: 2 });
  return sheet(`req-${r.id}`, `“${r.label}”`, col(
    note(`${r.date} · ${r.shop}`), facts,
    pick('Decision', K.select({ id: `${P}req-dec-${r.id}`, options: ['Add as a new service', 'Move to an existing service', 'Keep just for this shop', 'Not added'], views: D })),
    K.view(D, 'Add as a new service', col(
      note('A real service in the directory; their cards move to it.'),
      K.input({ id: `${P}req-name-${r.id}`, label: 'Name of the new service', value: r.label }),
      note('Their words, unless you tidy them.'),
      pick('Category', K.select({ id: `${P}req-cat-${r.id}`, options: catNames, on: plain(r.cat) })),
      note('Preset to where they filed it. Change it if it belongs elsewhere.'),
      noteBox('note-add', false),
      cardsLine(`${r.cat} › ${r.label}`),
      a(btn('Add service', { icon: 'plus', rank: 'main', cls: 'cta' }), K.add(`${P}cat-svcs-1`, `${P}req-name-${r.id}`, `${P}tpl-svc`), ...decided('Added', 'ok', 'Added to Catering. The shop is told.')),
    ), true),
    K.view(D, 'Move to an existing service', col(
      note('We already have it under another name.'),
      K.search(`${P}req-mv-${r.id}`, 'Search services'),
      K.list(`${P}req-mv-${r.id}`, SVC_ALL.map(([s, c]) => K.item(a(row({ t: s, s: `${GROUPS[c.g]} › ${c.n}`, e: plain(c.n) === plain(r.cat) ? '<span class="badge">same category</span>' : '' }), K.set(`${P}req-to-${r.id}`, `${plain(c.n)} › ${s}`)))), { emptyWord: 'No service matches.' }),
      `<div class="card pad">${kv('Move to', `<span id="${P}req-to-${r.id}">Tap a service above</span>`)}</div>`,
      noteBox('note-mv', false),
      a(btn(r.cards ? `Move ${r.cards} cards` : 'Move', { icon: 'arrow-right', rank: 'main', cls: 'cta' }), ...decided('Moved', 'ok', 'Moved. The shop is told.')),
    )),
    K.view(D, 'Keep just for this shop', col(
      note('Their shop keeps the name on its cards. The directory does not get a new service. Their cards stay where they are.'),
      noteBox('note-keep', false),
      a(btn('Keep for shop', { icon: 'check', rank: 'main', cls: 'cta' }), ...decided('Kept for shop', 'q', 'Kept for the shop. The shop is told.')),
    )),
    K.view(D, 'Not added', col(
      note('Mis-scoped or not listed. A “Not added” needs a reason the supplier can read.'),
      noteBox('note-no', true),
      a(btn('Not added', { icon: 'x', rank: 'main', cls: 'cta dngr' }), K.submit(), ...decided('Not added', 'bad', 'Not added. The shop gets your note.')),
    )),
    r.names.length > 1 ? note(`This decides it for all ${r.names.length} shops that asked for this name; each gets the notice.`) : '',
  ));
};
const requestsView = col(
  note('What suppliers asked us to add. Pending first. A count shows how many shops asked for the same name.'),
  `<div class="rowf">${lab(`Pending · ${K.count(`${P}reqs`, 'pending')}`)}<span class="sp"></span>${lab(`Decided · ${K.count(`${P}reqs`, 'decided')}`)}</div>`,
  K.list(`${P}reqs`, REQS.map(reqRow), { emptyWord: 'No requests waiting. When a supplier cannot find their service and names it, it lands here.' }),
);

// Budget benchmarks · /admin/budget-planner
const BANDS = [['Essentials', 'Lean &amp; intentional'], ['Simple', 'Comfortable'], ['Classic', 'The sweet spot'], ['Elevated', 'Polished'], ['Premium', 'Entry luxury'], ['Luxury', 'No-compromise'], ['No limit', 'No ceiling']];
const BENCH = ['Catering', 'Photo &amp; video', 'Venue', 'Flowers &amp; styling', 'Music'];
const budgetView = col(
  note('Seed the fallback benchmark prices, tune the allocation engine, and review de-identified couple insights. Prices are admin-set and never invented: leave a field blank to clear it.'),
  h3(`Budget bands (onboarding) (${K.count(`${P}bands`)})`),
  note('The ladder couples pick from on the onboarding budget screen. The per-head median times their guest count sets the estimated budget.'),
  K.list(`${P}bands`, BANDS.map(([t, tag]) => K.item(a(row({ t, s: `${tag} · per-head median ${K.price()}`, e: st('Active', 'ok'), chev: true }), K.open(`${P}band`))))),
  h3(`Benchmark seeding (${K.count(`${P}bench`)})`),
  note('The typical price per service: the fallback the planner shows couples when there are not enough real supplier prices yet.'),
  K.list(`${P}bench`, BENCH.map((t) => K.item(a(row({ t, s: `Benchmark ${K.price()} · floor ${K.price()}`, e: st('Active', 'ok'), chev: true }), K.open(`${P}bench`))))),
  h3('Engine settings'),
  note('Sample thresholds decide when real supplier medians are trusted over the seeded benchmark; the band is the tolerance around a target.'),
  `<div class="g2">${K.input({ id: `${P}eng-min`, label: 'Min sample N', value: '3', type: 'number' })}${K.input({ id: `${P}eng-high`, label: 'High confidence N', value: '8', type: 'number' })}${K.input({ id: `${P}eng-med`, label: 'Med confidence N', value: '3', type: 'number' })}${K.input({ id: `${P}eng-band`, label: 'Band (0.15 = 15%)', value: '0.15' })}</div>`,
  lab('Surplus mode'),
  K.pills(`${P}surplus`, ['Park as cushion', 'Distribute']),
  note('What to do with money left after every service is funded. Park is recommended.'),
  a(btn('Save settings', { icon: 'check', rank: 'main', cls: 'cta' }), say('Settings saved')),
  h3('Couple insights (de-identified)'),
  note('Aggregate only, never individual couples. Hidden until enough couples have saved a plan.'),
  `<div class="card"><div class="empty"><h3>Not enough couples yet</h3><p class="q">A service appears here only once enough different couples have saved a plan that names it, so no single couple can be identified from the average.</p></div></div>`,
);
const moneySheet = (id, title, what, options, fields) => sheet(id, title, col(
  pick(what, K.select({ id: `${P}${id}-which`, options })),
  fields,
  `<div class="card rows">${K.sw({ label: 'Active', on: true })}</div>`,
  note('Leave a field blank to clear it.'),
), a(btn('Save', { icon: 'check', rank: 'main', cls: 'cta' }), say('Saved', 'close')));

const servicesView = col(
  pageHead('Services', 'The taxonomy, its new-name requests, and the budget numbers built on it.', K.select({ id: `${P}svc-what`, options: ['Supplier categories', 'Event types', 'Religions', 'Hub tools', 'Requests', 'Budget benchmarks'], views: `${P}svc` })),
  K.view(`${P}svc`, 'Supplier categories', categoriesView, true),
  K.view(`${P}svc`, 'Event types', eventTypesView),
  K.view(`${P}svc`, 'Religions', religionsView),
  K.view(`${P}svc`, 'Hub tools', hubToolsView),
  K.view(`${P}svc`, 'Requests', requestsView),
  K.view(`${P}svc`, 'Budget benchmarks', budgetView),
);

// ═════════ Studio · /admin/studio ═════════
const MUSIC = [['Harana sa Hardin', 'Harana · 3:12', true], ['Unang Sayaw', 'Classic Romantic · 2:48', true], ['Dapithapon', 'Beach and Sunset · 3:40', true], ['Kwentuhan', 'Soft Jazz Reception · 4:05', false]];
const musicView = col(
  note(`Tracks a host can pick for the Event Hub. ${K.count(`${P}music`)} tracks. New ones start unpublished.`),
  K.search(`${P}music`, 'Title · mood'),
  K.list(`${P}music`, MUSIC.map(([t, s, on]) => swItem({ t, s, on, word: 'Published', del: 'Track removed' })), { emptyWord: 'No track matches.' }),
  adder('music', 'music-new', 'Track title', 'Add track', 'tpl-music'),
);

const SLOTS = [['Main background video', 'Main · slot 1', true], ['Memories', 'Bottom icon · slot 2', true], ['Likha', 'Bottom icon · slot 3', true], ['Plano', 'Bottom icon · slot 4', true], ['Sai', 'Bottom icon · slot 5 · no video yet', false], ['Tiangge', 'Bottom icon · slot 6 · no video yet', false]];
const videosView = col(
  note('Six looping videos for the front page. Upload a clip to a slot, then switch Published on to make it live. Until a slot is published, the front page keeps what it has.'),
  K.list(`${P}bgv`, SLOTS.map(([t, s, on]) => K.item(row({ t, s, lead: thumb(56, 40), e: `<span class="rowf">${sw2(on, 'Published')}${a(ib('upload'), say('Uploaded. Switch Published on to make it live.'), aria('Replace video'))}</span>` })))),
);

const WIDGETS = [['Announcement bar', true], ['Browse strip', true], ['Hero', true], ['What’s live today', true], ['In-app services', true], ['Supplier compatibility', false], ['Transparent pricing', true], ['FAQ', true]];
const PAGES = ['Home', 'For suppliers', 'Features', 'About'];
const pagesView = col(
  note('The widgets of the public pages of setnayan.com: their order, and which ones show.'),
  pick('Page', K.select({ id: `${P}pg-which`, options: PAGES, views: `${P}pg` })),
  K.view(`${P}pg`, 'Home', col(
    lab(`Widgets · ${K.count(`${P}widgets`)} · in the order they show (dragging is not in this prototype)`),
    K.list(`${P}widgets`, WIDGETS.map(([t, on]) => swItem({ t, on, word: 'Shown', lead: ic('grip-vertical', 18) }))),
  ), true),
  PAGES.slice(1).map((p) => K.view(`${P}pg`, p, `<div class="card"><div class="empty"><h3>No widgets seeded for this page yet.</h3><p class="q">Only the home page can be edited here for now.</p></div></div>`)),
);

const mediaView = col(
  note('Files stored for the public pages. A file no page uses is marked Left over and can be freed. A file marked Not sure is never removed.'),
  K.list(`${P}media`, [
    K.item(row({ t: 'hero-loop-v3.mp4', s: 'front-page · 18 MB · Nov 30', e: st('In use', 'ok') })),
    K.item(row({ t: 'story-cover-old.jpg', s: 'articles · 1.2 MB · Sep 14', e: `<span class="st warn" id="${P}media-st">Left over</span>` })),
    K.item(row({ t: 'pillars-draft.mov', s: 'front-page · 42 MB · Oct 2', e: st('Not sure', 'q') })),
  ]),
  a(btn('Clear left-over files', { icon: 'trash-2' }), K.open(`${P}media-clear`)),
);

const MOOD = [['Garden arch at dusk', 'Venue scene · stylist upload', 'Draft', 1], ['Barong and terno', 'Figure attire · stylist upload', 'Published', 2], ['Peony table runner', 'Florals · stylist upload', 'Draft', 3]];
const moodView = col(
  note(`Photos the Mood Board offers to hosts. Each one is checked before it is published. ${K.count(`${P}mood`)} photos.`),
  K.list(`${P}mood`, MOOD.map(([t, s, status, n]) => K.item(row({
    t, s, lead: thumb(),
    e: `<span class="rowf"><span class="st ${status === 'Published' ? 'ok' : 'q'}" id="${P}mood-st-${n}">${status}</span>${status === 'Published'
      ? a(ib('archive'), K.set(`${P}mood-st-${n}`, 'Retired', 'q'), say('Retired. Hosts no longer see it.'), aria('Retire'))
      : a(ib('check'), K.set(`${P}mood-st-${n}`, 'Published', 'ok'), say('Published'), aria('Publish'))}</span>`,
  })))),
  adder('mood', 'mood-new', 'Label of the new photo', 'Add', 'tpl-mood'),
);

const revealView = col(
  note('The look of the reveal a host sends as a Save the Date, and the videos waiting for a check.'),
  `<div class="ph" style="height:150px"><span class="pl">Save the Date · Maria &amp; Jose</span></div>`,
  `<div class="card rows">${K.sw({ label: 'Petals', on: true })}${K.sw({ label: 'Logo', sub: 'The Logo Maker design of the host', on: true })}${K.sw({ label: 'Music', sub: 'On-page audio' })}${K.sw({ label: 'Glow where guests press', on: true })}</div>`,
  `<div class="g2">${K.input({ id: `${P}rv-density`, label: 'Petal density', value: '60', type: 'number' })}${K.input({ id: `${P}rv-wind`, label: 'Wind', value: '35', type: 'number' })}${K.input({ id: `${P}rv-logo`, label: 'Logo size', value: '48', type: 'number' })}${K.input({ id: `${P}rv-bright`, label: 'Brightness', value: '70', type: 'number' })}</div>`,
  a(btn('Save look', { icon: 'check', rank: 'main', cls: 'cta' }), say('Look saved')),
  h3('Save the Date videos to check'),
  K.list(`${P}rv-vids`, [K.item(row({ t: S.event, s: `<span id="${P}rv-st">Needs review</span> · sent Dec 5`, lead: thumb(56, 40), e: a(btn('Approve', { icon: 'check' }), K.set(`${P}rv-st`, 'Approved'), say('Approved. The host can send it.')) }))]),
);

const SONGS = [['Tadhana ng Puso', 'added by Tinig Strings', true], ['Unang Sayaw', 'added by Setnayan', true], ['Unang Sayaw (live)', 'added by Tinig Strings · looks like a duplicate', false], ['Sa Ilalim ng Buwan', 'added by Tinig Strings', false]];
const songsView = col(
  note('The master song list. Bands fill it in. A song in the popular list shows first to hosts and in a band’s starter repertoire.'),
  K.search(`${P}songs`, 'Search songs by title…'),
  K.list(`${P}songs`, SONGS.map(([t, s, on]) => swItem({ t, s, on, word: 'In the popular list', del: 'Song deleted' })), { emptyWord: 'No songs match.' }),
  a(btn('Merge two songs', { icon: 'merge' }), K.open(`${P}song-merge`)),
);

const fabricView = col(
  note('Every shop’s fabric points at one of these. Hide a type instead of deleting it.'),
  K.list(`${P}fabric`, [['Satin', 'Woven · no stretch', true], ['Tulle', 'Sheer · no stretch', true], ['Crepe', 'Woven · slight stretch', true], ['Piña', 'Sheer · no stretch', false]].map(([t, s, on]) => swItem({ t, s, on, word: 'Shown to shops' }))),
  adder('fabric', 'fabric-new', 'Add a fabric type', 'Add', 'tpl-fabric'),
);

const makersView = col(
  note('Open a maker any time to check it. It opens on a sample shop; nothing is sent or saved. Shops still get theirs in the Toolkit.'),
  `<div class="card rows">
    ${row({ t: 'Cake Maker', s: 'Admin preview', lead: iconBox('cake'), e: a(btn('Open', { icon: 'external-link' }), K.open(`${P}maker`)) })}
    ${row({ t: 'Gown Maker', s: 'Suppliers see “Attire Maker”', lead: iconBox('shirt'), e: a(btn('Open', { icon: 'external-link' }), K.open(`${P}maker`)) })}
    ${row({ t: 'Shoe Maker', s: 'Prototype only. Not built in the app yet.', lead: iconBox('footprints') })}
  </div>`,
);

const recapsView = col(
  note('Every recap a host has published that is live right now. These are public pages with guest photos and messages. Take one down if you need to; the host can publish it again.'),
  lab(`Live now · ${K.count(`${P}recaps`)}`),
  K.list(`${P}recaps`, [['Dela Cruz family', 'Quezon City · Published Nov 30, 2026'], ['Bea &amp; Marco', 'Tagaytay · Published Nov 9, 2026']].map(([t, s]) => K.item(row({ t, s, e: a(btn('Take down', { icon: 'eye-off' }), K.remove('Recap taken down')) }))), { emptyWord: 'No published recaps yet. Hosts publish their recap from the Papic add-on.' }),
);

const storytellersView = col(
  note('Chapters featured on the “From Our Storytellers” shelf.'),
  K.list(`${P}tellers`, [['Our first dance, on film', 'Studio Uno · chapter', true], ['Flowers at dawn', 'Hardin Florals · chapter', false]].map(([t, s, on]) => swItem({ t, s, on, word: 'Featured' }))),
  h3('How storytellers drive business'),
  `<div class="card"><div class="empty"><h3>Not enough activity yet.</h3><p class="q">Inquiries a chapter brought in show here once there are enough to count.</p></div></div>`,
);

const storiesView = col(
  note('Retired on the public pages on 16 Nov. Kept here until post-event stories get their own admin view.'),
  K.list(`${P}stories`, [['Bea &amp; Marco', 'Tagaytay · Oct 2026', true], ['Liza &amp; Jun', 'Quezon City · Sep 2026', false]].map(([t, s, on]) => swItem({ t, s, on, word: 'Featured' }))),
);

const SPOTS = [[1, 'Lira Catering', 'How to plan a buffet for 150 · Featured partner (free)', 'Published'], [2, 'Studio Uno', 'Photos worth the golden hour · In partnership with (free)', 'Draft']];
const spotsView = col(
  note('Credit a supplier in an article. A sponsored credit is paid and needs a second admin.'),
  K.list(`${P}spots`, SPOTS.map(([n, t, s, status]) => K.item(row({
    t, s,
    e: `<span class="rowf"><span class="st ${status === 'Published' ? 'ok' : 'q'}" id="${P}spot-st-${n}">${status}</span>${status === 'Draft' ? a(ib('check'), K.set(`${P}spot-st-${n}`, 'Published', 'ok'), say('Approved and published'), aria('Approve and publish')) : ''}${a(ib('trash-2'), K.remove('Credit removed'), aria('Remove'))}</span>`,
  }))), { emptyWord: 'No supplier is credited in an article yet.' }),
  `<div class="card pad col-g">
    <div class="h3">Credit a supplier in an article</div>
    ${pick('Article', K.select({ id: `${P}spot-article`, options: ['How to plan a buffet for 150', 'Photos worth the golden hour', 'A first dance your lola will love'] }))}
    ${pick('Placement', K.select({ id: `${P}spot-place`, options: ['Featured partner (free)', 'In partnership with (free)', 'Sponsored (paid · two-admin)'] }))}
    ${adder('spots', 'spot-new', 'Supplier name', 'Draft credit', 'tpl-spot')}
  </div>`,
);

const socialView = col(
  note('What goes out on Setnayan’s own pages, and what waits.'),
  pick('Page sections', K.select({ id: `${P}soc-what`, options: ['Published', 'Announce', 'Evergreen', 'Manual', 'Autopilot settings'], views: `${P}soc` })),
  K.view(`${P}soc`, 'Published', col(
    lab(`Posted · ${K.count(`${P}social`, 'posted')} · Scheduled · ${K.count(`${P}social`, 'scheduled')} · Failed · ${K.count(`${P}social`, 'failed')}`),
    K.list(`${P}social`, [
      K.item(row({ t: 'Carmina &amp; Paolo shared their Save the Date', s: 'Facebook · Dec 7', e: `<span class="rowf"><span class="st q" id="${P}soc-st-1">Scheduled</span>${a(btn('Post now', { icon: 'send' }), K.set(`${P}soc-st-1`, 'Posted', 'ok', 'posted'), say('Posted to Facebook'))}</span>` }), { s: 'scheduled' }),
      K.item(row({ t: 'Meet Lira Catering, now Verified', s: 'Facebook · Dec 4', e: st('Posted', 'ok') }), { s: 'posted' }),
      K.item(row({ t: 'Three ways guests use the QR pass', s: 'Facebook · Dec 1', e: st('Posted', 'ok') }), { s: 'posted' }),
    ]),
  ), true),
  K.view(`${P}soc`, 'Announce', col(
    K.input({ id: `${P}ann-title`, label: 'Title (internal)', placeholder: 'What this post is about' }),
    K.area({ id: `${P}ann-body`, label: 'Post body (this is what the page publishes)', placeholder: 'The words the page publishes' }),
    a(btn('Queue announcement', { icon: 'send', rank: 'main', cls: 'cta' }), K.add(`${P}social`, `${P}ann-title`, `${P}tpl-post`), say('Queued. It is in Published, as Scheduled.')),
  )),
  K.view(`${P}soc`, 'Evergreen', col(
    note('Posts that go out when the queue is quiet.'),
    K.list(`${P}evg`, [['How the Event Hub works', 'Last used Nov 20'], ['What a QR pass does at the door', 'Not used yet']].map(([t, s]) => K.item(row({ t, s, e: a(ib('trash-2'), K.remove('Removed'), aria('Remove')) }))), { emptyWord: 'No evergreen post yet.' }),
    adder('evg', 'evg-new', 'Title (internal)', 'Add', 'tpl-evg'),
  )),
  K.view(`${P}soc`, 'Manual', col(
    note('Posting by hand: post it yourself, then mark it here.'),
    lab('Host creations, ready to post'),
    K.list(`${P}manual`, [K.item(row({ t: 'Carmina &amp; Paolo · Logo Maker design', s: `<span id="${P}man-st">Ready to post</span> · TikTok`, lead: thumb(), e: a(btn('Mark posted', { icon: 'check' }), K.set(`${P}man-st`, 'Posted by hand'), say('Marked as posted')) }))]),
  )),
  K.view(`${P}soc`, 'Autopilot settings', col(
    `<div class="card rows">${K.sw({ label: 'Facebook', sub: 'Posts by itself', on: true })}${K.sw({ label: 'Instagram', sub: 'Off' })}${K.sw({ label: 'TikTok', sub: 'Assisted: post by hand until the app is audited' })}</div>`,
  )),
);

const adsView = col(
  note('Setnayan’s own Facebook ads.'),
  `<div class="card rows">${K.sw({ label: 'Auto ads', sub: 'Ads are on hold while this is off' })}</div>`,
  lab('Who sees the ads'),
  `<div class="card rows">${row({ t: 'Suppliers', s: 'People who run an event shop' })}${row({ t: 'Hosts', s: 'People planning an event' })}</div>`,
  lab('Ads'),
  `<div class="card"><div class="empty"><h3>No ads yet.</h3><p class="q">New ad boosts a published post or makes a new one.</p>${a(btn('New ad', { icon: 'plus' }), K.open(`${P}ad`))}</div></div>`,
);

const STUDIO = [
  ['Event Hub music', musicView], ['Front-door videos', videosView], ['Public pages', pagesView], ['Public page media', mediaView],
  ['Mood board library', moodView], ['Reveal Studio', revealView], ['Songs', songsView], ['Fabric types', fabricView], ['Makers', makersView],
  ['Recaps', recapsView], ['Storytellers', storytellersView], ['Real Stories (retired)', storiesView], ['Article Spotlights', spotsView],
  ['Social queue', socialView], ['Facebook ads', adsView],
];
const studioView = col(
  pageHead('Studio', 'Every template, media file, story and social post.', K.select({ id: `${P}studio-what`, options: STUDIO.map(([n]) => n), views: `${P}studio` })),
  STUDIO.map(([n, html], i) => K.view(`${P}studio`, n, html, i === 0)),
);

// ═════════ How the app finds things · /admin/ugat ═════════
const MENUS = [['users', 'Guests', 'Customer · event menu'], ['store', 'Suppliers', 'Customer · event menu'], ['panels-top-left', 'Hub', 'Customer · event menu'], ['images', 'Memories', 'Customer · event menu'], ['calendar-check', 'Today', 'Supplier · console'], ['layout-list', 'Service cards', 'Supplier · console'], ['inbox', 'Work', 'Admin'], ['compass', 'Explore', 'Public']];
const menusView = col(
  note(`The name and icon of every menu across Setnayan: customer, supplier, admin and public. ${K.count(`${P}menus`)} menus. A rename here reaches every doorway at once.`),
  K.search(`${P}menus`, 'Search name, route, or key…'),
  K.list(`${P}menus`, MENUS.map(([icon, t, s]) => swItem({ t, s, lead: iconBox(icon), word: 'Shown in the menu' })), { emptyWord: 'No menu matches.' }),
  a(btn('Rename a menu', { icon: 'pencil' }), K.open(`${P}menu`)),
);

const onboardingView = col(
  lab('Wedding'),
  h3('Background music'),
  note('A soft, low-volume soundtrack while couples go through the wedding onboarding. It starts quietly on the first tap and each couple can mute it. Upload only music Setnayan owns the rights to. Leave empty for no music.'),
  K.list(`${P}obm`, [['Soft strings (instrumental)', 'MP3 · plays first'], ['Morning light', 'M4A · plays second']].map(([t, s]) => K.item(row({ t, s, lead: iconBox('music'), e: a(ib('trash-2'), K.remove('Track removed'), aria('Remove')) }))), { emptyWord: 'No music. Onboarding is silent.' }),
  adder('obm', 'obm-new', 'Name of the music file', 'Add', 'tpl-obm'),
  `<div class="card rows">${K.sw({ label: 'Play background music during onboarding', on: true })}</div>`,
  a(btn('Save background music', { icon: 'check', rank: 'main', cls: 'cta' }), say('Saved.')),
  `<div class="card pad col-g"><div class="h3">More onboarding flows</div>${note('As Setnayan opens new event types, each gets its own settings section here, the same shape as Wedding. Today Wedding is the only flow.')}</div>`,
);

const MEM = [[1, 'refund queue', 'Refunds', 'the AI', '4×'], [2, 'who has not paid', 'Payments', 'taught by an admin', '2×'], [3, 'shop papers', 'Papers', 'the AI', '6×']];
const DEST = ['Payments', 'Refunds', 'Payouts', 'Papers', 'Look up', 'Service requests'];
const memoryView = col(
  note('Every phrasing the search box has answered with the assistant, instead of the free word matching. If one points somewhere wrong, correct it here and it is fixed for every admin from now on.'),
  lab(`Learned search phrases · ${K.count(`${P}mem`)}`),
  K.list(`${P}mem`, MEM.map(([n, phrase, to, from, used]) => K.item(row({
    t: `“${phrase}”`,
    s: `Opens <span id="${P}mem-to-${n}">${to}</span> · ${from} · used ${used}`,
    e: `<span class="rowf">${a(ib('graduation-cap'), K.open(`${P}teach-${n}`), aria('Teach it this instead'))}${a(ib('trash-2'), K.remove('Forgotten'), aria('Delete'))}</span>`,
  }))), { emptyWord: 'Nothing learned yet. The assistant only writes here after the free word matching finds nothing.' }),
);
const teachSheet = ([n, phrase]) => sheet(`teach-${n}`, 'Teach it this instead', col(
  note(`Where “${phrase}” should go. It is fixed for every admin, every time, from now on.`),
  `<div class="card rows">${DEST.map((d) => a(row({ t: d, chev: true }), K.set(`${P}mem-to-${n}`, d), say(`Taught: “${phrase}” opens ${d}.`, 'close'))).join('')}</div>`,
));

const BRAIN = [
  ['Pamamanhikan: who visits whom', '01 · Filipino Cultural Reference · hits 30d: 12', ''],
  ['Ninang and ninong: how many is usual', '01 · Filipino Cultural Reference · hits 30d: 7', ''],
  ['Planning in 90 days: what to book first', '04 · Planning Timelines · hits 30d: 9', 'paid'],
  ['Papic and Live Watch: what each does', '06 · Setnayan Feature Reference · hits 30d: 4', 'stale'],
];
const brainStat = (l, v) => `<div><div class="lab">${l}</div><div class="hero-n">${v}</div></div>`;
const brainView = col(
  `<div class="card pad col-g"><div class="lab">Pilot posture</div><div>The AI Today’s Focus chat is OFF for the pilot. What is written here waits for it. This page only shows what is there; nothing is edited here.</div></div>`,
  `<div class="card pad"><div class="eq">${brainStat('Total chunks', K.count(`${P}brain`))}${brainStat('Paid plans only', K.count(`${P}brain`, 'paid'))}${brainStat('Stale', K.count(`${P}brain`, 'stale'))}</div></div>`,
  K.list(`${P}brain`, BRAIN.map(([t, s, key]) => K.item(row({ t, s, e: key === 'paid' ? '<span class="badge">paid plans</span>' : key === 'stale' ? st('Stale', 'warn') : '' }), { s: key }))),
  lab('Topic files with no chunks yet'),
  note('02 · Regional Pricing Benchmarks · 03 · Seasonal Weather Reference · 05 · Legal &amp; BIR Reference · 07 · Supplier Decision Logic · 08 · Budget Allocation Reference'),
);

// The screens map: every page, grouped by area (Host app · Guest app · Supplier app · Sign-in & onboarding · Public site), with
// its ways in. It lives inside the entity map (the rise below), so one place claims it.
const AREAS = [
  ['Host app', 'host', [
    ['/dashboard/[eventId]/print', 'No way in found in the code', 'nodoor'],
    ['/dashboard/[eventId]/guests', '4 ways in · 2 phone menu', 'connected'],
    ['/dashboard/[eventId]/budget', '3 ways in · 1 phone menu', 'connected'],
    ['/dashboard/[eventId]/suppliers', '3 ways in · 1 phone menu', 'connected'],
    ['/dashboard/[eventId]/studio', 'Forwards to another page', 'stub'],
  ]],
  ['Guest app', 'guest', [
    ['/[slug]', 'The Event Hub link · 2 ways in', 'connected'],
    ['/[slug]/seat', '2 ways in', 'connected'],
    ['/[slug]/find-seat', '1 way in', 'connected'],
    ['/[slug]/gifts', 'E-Gifts · 1 way in', 'connected'],
  ]],
  ['Supplier app', 'sup', [
    ['/vendor-dashboard/insights/export', 'No way in found in the code', 'nodoor'],
    ['/vendor-dashboard/clients', '3 ways in · 1 phone menu', 'connected'],
    ['/vendor-dashboard/clients/[eventId]', '2 ways in', 'connected'],
    ['/vendor-dashboard/service-cards', '2 ways in · 1 phone menu', 'connected'],
  ]],
  ['Sign-in &amp; onboarding', 'onb', [
    ['/sign-in', '5 ways in', 'connected'],
    ['/onboarding/wedding', '2 ways in', 'connected'],
    ['/onboarding/start', 'Forwards to another page', 'stub'],
  ]],
  ['Public site', 'pub', [
    ['/explore', '6 ways in', 'connected'],
    ['/explore/compare', '1 way in', 'connected'],
    ['/for-suppliers', '3 ways in', 'connected'],
    ['/articles', '2 ways in', 'connected'],
  ]],
];
const SCR_ST = { connected: st('connected', 'ok'), nodoor: st('no door', 'warn'), stub: st('legacy stub', 'q') };
const scrStat = (list, l, where) => `<div><div class="lab">${l}</div><div class="h2">${K.count(list, where)}</div></div>`;
const areaView = ([name, key, screens], i) => {
  const L = `${P}scr-${key}`;
  return K.view(`${P}area`, plain(name), col(
    `<div class="card pad"><div class="eq">${scrStat(L, 'Screens', '')}${scrStat(L, 'Connected', 'connected')}${scrStat(L, 'No door', 'nodoor')}${scrStat(L, 'Stubs', 'stub')}</div></div>`,
    K.search(L, `Search the ${plain(name)} screens`),
    K.list(L, screens.map(([t, s, k]) => K.item(row({ t, s, e: SCR_ST[k] }), { s: k })), { emptyWord: 'No screen matches.' }),
  ), i === 0);
};
const screensView = col(
  note('Every page, the ways in to each one, and the part of the entity map it belongs to. A page with no door can only be reached by typing its address. The unreachable ones come first: they are the fix list.'),
  pick('Area', K.select({ id: `${P}area-pick`, options: AREAS.map(([n]) => plain(n)), views: `${P}area` })),
  AREAS.map(areaView),
);

const UGAT = [['Menus &amp; icons', menusView], ['Onboarding', onboardingView], ['Search memory', memoryView], ['AI brain (old)', brainView]];
const ugatView = col(
  pageHead('How the app finds things', 'Maps, menus, search and onboarding.', K.select({ id: `${P}ugat-what`, options: UGAT.map(([n]) => plain(n)), views: `${P}ugat` })),
  `<div class="card rows">${a(row({ t: 'Entity map', s: 'What connects to what, and every screen’s ways in', lead: iconBox('network'), chev: true }), K.open(`${P}map`))}</div>`,
  UGAT.map(([n, html], i) => K.view(`${P}ugat`, plain(n), html, i === 0)),
);

// The entity map · /admin/ugat/map (a full-screen tool)
const ENT = [
  ['Users', 'users', ['Events · the events a person hosts or joins', 'Guests · a guest row a person claimed'], 'adm:People'],
  ['Events', 'events', ['Users · its hosts', 'Guests · its guest list', 'Orders &amp; activations · what it bought'], 'adm:People'],
  ['Guests', 'guests', ['Events · the event a guest belongs to'], 'adm:People'],
  ['Suppliers', 'the shops table', ['Service cards · what the shop offers', 'Threads · its chats with hosts'], 'adm:People'],
  ['Service cards', 'the service cards table', ['Suppliers · the shop that owns it', 'Taxonomy · the service it is filed under'], 'adm:Catalogue'],
  ['Orders &amp; activations', 'orders', ['Events · the event an order belongs to', 'Billing · its payment and receipt'], 'adm:Money'],
  ['Threads', 'threads', ['Events · the event', 'Suppliers · the shop'], 'adm:Work'],
  ['Billing', 'purchases', ['Orders &amp; activations · what was paid for'], 'adm:Money'],
  ['Taxonomy', 'service categories', ['Service cards · the cards filed under each service'], 'adm:Catalogue'],
];
const mapBlock = (word) => `<div class="ph" style="height:220px"><span class="pl">${word}</span></div>`;
const entCard = ([name, table, links, to]) => `<div class="card pad col-g">
  <div class="rowf"><div class="h3" style="flex:1;min-width:0">${name}</div>${st('live', 'ok')}</div>
  ${lab('At a glance · live')}<div>${kv('Total', 'Read live, about a minute old')}</div>
  ${lab('Table')}<div>${kv('Table', table)}</div>
  ${lab(`Connections · ${links.length}`)}<div>${links.map((l) => { const [x, y] = l.split(' · '); return kv(x, y); }).join('')}</div>
  ${a(btn('Open in admin', { icon: 'external-link' }), K.go(to))}
</div>`;
const mapPanel = {
  id: `${P}map`, kind: 'rise', tab: TAB, title: 'Entity map', sub: 'What connects, and what each binding is',
  body: col(
    K.pills(`${P}mapv`, ['Map', 'Screens', 'Tables']),
    K.view(`${P}mapv`, 'Map', col(
      pick('Resolution', K.select({ id: `${P}map-res`, options: ['Entities', 'Joints', 'Fields'], views: `${P}res` })),
      K.view(`${P}res`, 'Entities', mapBlock('The map · nine entity types, a live count on each'), true),
      K.view(`${P}res`, 'Joints', mapBlock('The map · the joints between the types')),
      K.view(`${P}res`, 'Fields', mapBlock('The map · the key fields of each type')),
      `<div class="card rows">${K.sw({ label: 'Health', sub: 'Draw the open audit findings on the map' })}</div>`,
      `<div class="chips">${st('connection, not checked', 'q')}${st('checked, carrying traffic', 'ok')}${st('broken', 'bad')}${st('drift risk', 'warn')}</div>`,
      note('Scope: Platform, type-level. Counts are live; joint cards are static. A joint no live probe watches is not checked, not healthy.'),
      pick('Open a type', K.select({ id: `${P}map-ent`, options: ENT.map(([n]) => plain(n)), on: 'Orders & activations', views: `${P}ent` })),
      ENT.map((e) => K.view(`${P}ent`, plain(e[0]), entCard(e), plain(e[0]) === 'Orders & activations')),
    ), true),
    K.view(`${P}mapv`, 'Screens', screensView),
    K.view(`${P}mapv`, 'Tables', col(
      note('The entity tables. Each opens its live rows, a page at a time.'),
      K.search(`${P}tables`, 'Search suppliers, events, guests, users, orders'),
      K.list(`${P}tables`, ENT.slice(0, 8).map(([n, table]) => K.item(row({ t: n, s: `${table} · live`, e: st('live', 'ok') }))), { emptyWord: 'No table matches.' }),
    )),
  ),
};

// ═════════ the landing (approved "Full · Catalogue") ═════════
const num = (l, v, s) => `<div><div class="lab">${l}</div><div class="hero-n">${v}</div><div class="q">${s}</div></div>`;
const group = (to, name, count, line, chips, opens) => door(to, `<div class="card pad col-g">
  <div class="rowf"><div class="h3" style="flex:1;min-width:0">${name}</div>${count ? `<b>${count}</b>` : ''}</div>
  <div class="q">${line}</div>
  ${chips.length ? `<div class="chips">${chips.map((c) => `<span class="chip">${c}</span>`).join('')}</div>` : ''}
  <div class="rowf q"><span style="flex:1">Open ${opens}</span>${ic('chevron-right', 18)}</div>
</div>`);
const asking = K.count(`${P}reqs`, 'pending');
const landing = col(
  `<div class="card pad"><div class="eq">${num('Categories', K.count(`${P}cats`), 'in the list')}${num('Asking', asking, 'new service names')}${num('Oldest', 'Dec 3', 'Grazing table')}</div></div>`,
  group('Services', 'Services &amp; events', asking, `${asking} requests waiting · ${K.count(`${P}cats`)} categories`, [`Requests <b style="margin-left:6px">${asking}</b>`, 'Categories', 'Event types', 'Religions', 'Hub tools', 'Budget'], 'Services'),
  group('Studio', 'Templates &amp; media', K.count(`${P}music`), 'music tracks for Event Hubs', [`Event Hub music <b style="margin-left:6px">${K.count(`${P}music`)}</b>`, `Front-door videos <b style="margin-left:6px">${K.count(`${P}bgv`)}</b>`, 'Mood board library', 'Reveal Studio'], 'Studio · Media'),
  group('Studio', 'Stories &amp; social', K.count(`${P}social`, 'failed'), 'No post failed', ['Social queue', 'Recaps', 'Article Spotlights', 'Storytellers'], 'Studio · Stories'),
  group('How the app finds things', 'How the app finds things', '', 'Entity map · Screens · Search memory · Menus · Onboarding', [], 'How the app finds things'),
);

const templates = [
  K.tpl(`${P}tpl-svc`, K.item(row({ t: '{{v}}', s: 'New · no card yet' }))),
  K.tpl(`${P}tpl-cat`, K.item(row({ t: '{{v}}', s: 'New · no service yet', e: a(ib('trash-2'), K.remove('Category removed'), aria('Remove')) }))),
  swTpl('tpl-et', 'New · hidden until you switch it on', 'In the picker'),
  swTpl('tpl-rel', 'New · What to expect: not written yet', 'Live for couples'),
  swTpl('tpl-music', 'No mood · unpublished', 'Published'),
  swTpl('tpl-fabric', 'New type', 'Shown to shops', true),
  K.tpl(`${P}tpl-mood`, K.item(row({ t: '{{v}}', s: 'Florals · stylist upload', lead: thumb(), e: `<span class="rowf">${st('Draft', 'q')}${a(ib('trash-2'), K.remove('Deleted'), aria('Delete'))}</span>` }))),
  K.tpl(`${P}tpl-spot`, K.item(row({ t: '{{v}}', s: 'Featured partner (free)', e: `<span class="rowf">${st('Draft', 'q')}${a(ib('trash-2'), K.remove('Credit removed'), aria('Remove'))}</span>` }))),
  K.tpl(`${P}tpl-post`, K.item(row({ t: '{{v}}', s: 'Facebook · announcement', e: st('Scheduled', 'q') }), { s: 'scheduled' })),
  K.tpl(`${P}tpl-evg`, K.item(row({ t: '{{v}}', s: 'Not used yet', e: a(ib('trash-2'), K.remove('Removed'), aria('Remove')) }))),
  K.tpl(`${P}tpl-obm`, K.item(row({ t: '{{v}}', s: 'Plays last', lead: iconBox('music'), e: a(ib('trash-2'), K.remove('Track removed'), aria('Remove')) }))),
].join('');

export const tab = {
  name: TAB,
  title: 'Catalogue',
  sub: `${asking} service requests waiting`,
  body: `${K.view(HOME, 'Catalogue', landing, true)}${K.view(HOME, 'Services', servicesView)}${K.view(HOME, 'Studio', studioView)}${K.view(HOME, 'How the app finds things', ugatView)}${templates}`,
};

export const panels = [
  ...CATS.map(catSheet),
  ...REQS.map(reqSheet),
  moneySheet('band', 'Budget band', 'Band', BANDS.map(([t]) => t), col(
    K.input({ id: `${P}band-label`, label: 'Label', placeholder: 'What couples read' }),
    K.input({ id: `${P}band-tag`, label: 'Tag', placeholder: '—' }),
    K.input({ id: `${P}band-med`, label: 'Per-head median (₱ per guest)', placeholder: '—', type: 'number' }),
  )),
  moneySheet('bench', 'Typical price', 'Service', BENCH.map(plain), `<div class="g2">${K.input({ id: `${P}bench-b`, label: 'Benchmark (₱)', placeholder: '—', type: 'number' })}${K.input({ id: `${P}bench-f`, label: 'Floor (₱)', placeholder: '—', type: 'number' })}${K.input({ id: `${P}bench-25`, label: 'p25 (₱)', placeholder: '—', type: 'number' })}${K.input({ id: `${P}bench-75`, label: 'p75 (₱)', placeholder: '—', type: 'number' })}</div>`),
  sheet('media-clear', 'Clear left-over files?', col(
    `<div>This removes the 1 file marked Left over: story-cover-old.jpg. Files in use and files marked Not sure are kept.</div>`,
    note('This cannot be undone.'),
  ), a(btn('Clear 1 left-over file', { icon: 'trash-2', rank: 'main', cls: 'cta dngr' }), K.set(`${P}media-st`, 'Removed', 'q'), say('1 file freed', 'close'))),
  sheet('song-merge', 'Merge two songs', col(
    `<div>The duplicate is deleted. Every repertoire and pick that used it points to the one you keep.</div>`,
    note('This cannot be undone.'),
    K.input({ id: `${P}merge-dup`, label: 'Duplicate ID', placeholder: 'The song to delete', required: true }),
    K.input({ id: `${P}merge-keep`, label: 'Canonical ID (keep)', placeholder: 'The song that stays', required: true }),
  ), a(btn('Merge songs', { icon: 'merge', rank: 'main', cls: 'cta dngr' }), K.submit(), say('Songs merged. Repertoires and picks point to the one you kept.', 'close'))),
  sheet('maker', 'Maker · admin preview', col(
    note('Admin preview · Sample shop. Nothing is sent or saved.'),
    `<div class="ph" style="height:280px"><span class="pl">The maker, as a supplier sees it</span></div>`,
  )),
  sheet('ad', 'New ad', col(
    pick('Which post?', K.select({ id: `${P}ad-post`, options: ['Meet Lira Catering, now Verified', 'Three ways guests use the QR pass', 'Make a new post'] })),
    pick('What should it do?', K.select({ id: `${P}ad-goal`, options: ['Bring in suppliers', 'Bring in hosts', 'Push a post that did well'] })),
    lab('Who sees it?'),
    K.pills(`${P}ad-who`, ['Suppliers', 'Hosts']),
    `<div class="g2">${K.input({ id: `${P}ad-day`, label: 'Per day (₱)', placeholder: '—', type: 'number', required: true })}${K.input({ id: `${P}ad-days`, label: 'Days to run', value: '7', type: 'number', required: true })}</div>`,
    note('Ads are on hold, so this ad waits. It starts when Auto ads is switched on.'),
  ), a(btn('Save ad', { icon: 'check', rank: 'main', cls: 'cta' }), K.submit(), say('Ad saved. It waits while ads are on hold.', 'close'))),
  sheet('menu', 'Rename a menu', col(
    pick('Menu', K.select({ id: `${P}menu-which`, options: MENUS.map(([, t, s]) => `${t} · ${s.split(' · ')[0]}`) })),
    K.input({ id: `${P}menu-name`, label: 'New name', placeholder: 'Blank returns the built-in name' }),
    pick('Icon', K.select({ id: `${P}menu-icon`, options: ['Keep its icon', 'calendar', 'users', 'store', 'images', 'No icon'] })),
    a(btn('Reset to default', { icon: 'rotate-ccw', rank: 'link' }), say('Back to the built-in name and icon', 'close')),
  ), a(btn('Save name and icon', { icon: 'check', rank: 'main', cls: 'cta' }), say('Saved. Every doorway shows it.', 'close'))),
  ...MEM.map(teachSheet),
  mapPanel,
];
