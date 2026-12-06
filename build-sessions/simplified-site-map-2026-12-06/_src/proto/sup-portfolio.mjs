// Supplier › Portfolio: the tab (approved frame "folio", 1 Dec: Albums · Photos · Video links, a ⚙ on the first heading, no page
// title) and every page behind it, each opening on top of the tab.
// Shipped pages read: collections (portfolio-view · collections-list · portfolio-groups · portfolio-select · portfolio-settings ·
// send-photo-to-chat · put-on-my-page-button) · collections/albums · moodboard-library · shop/_components/gallery-media.
// Sample data only (Lira Catering); no price and no web address is typed.
import * as K from './kit.mjs';
const { a, btn, ib, st, row, rows, ic } = K;

const SHOP = K.SAMPLE.shop;
const hint = (text, then = '') => K.toast(text, then ? { then } : {});
const label = (word) => `aria-label="${word}"`;
const plain = (html) => html.replace(/&amp;/g, '&');
/** A number that changes once "Add 3 photos" is pressed (one step name everywhere, so every screen agrees). */
const num = (before, after) => a(K.step('sup-folio-new', 1, before), 'style="display:inline"') + a(K.step('sup-folio-new', 2, after), 'style="display:inline"');
/** A row whose words may wrap to a second line. */
const rw = ({ t, s = '', e = '', lead = '', chev = false }) =>
  `<div class="row">${lead}<div class="t"><b style="white-space:normal">${t}</b>${s ? `<span style="white-space:normal">${s}</span>` : ''}</div>${e ? `<div class="e">${e}</div>` : ''}${chev ? ic('chevron-right', 18) : ''}</div>`;
const thumbPh = `<div class="ph photo" style="width:44px;height:44px;flex:none"></div>`;
const art = (icon) => `<span style="display:grid;place-items:center;width:44px;height:44px;border-radius:var(--r-sm);background:var(--sec);flex:none">${ic(icon)}</span>`;
const GRID = 'display:grid;grid-template-columns:repeat(3,1fr);gap:3px';
const tile = (open, i) => `<div class="ph${i % 3 === 1 ? '' : ' photo'}" style="aspect-ratio:1" ${K.open(open)} ${label('Open this photo')}></div>`;
const tiles = (n, open) => Array.from({ length: n }, (_, i) => tile(open, i)).join('');
const head = (word, right = '') => `<div class="rowf"><b class="h2" style="flex:1">${word}</b>${right}</div>`;
const seeAll = (id) => a(btn('See all', { rank: 'link', after: 'chevron-right' }), K.open(id));
/** A search that matches nothing says so, and offers the one way to add (shipped: ＋ shows only then). */
const noMatch = (id) =>
  `<div data-empty="${id}" hidden><div class="col-g" style="padding:4px 0"><span class="q">Nothing here matches.</span><div>${a(btn('Add photos', { icon: 'plus', rank: 'main' }), K.open('sup-folio-add'))}</div></div></div>`;

// ───────── the shop's albums (sample). The page gallery · one per service card · one per event served · one inspiration part ─────────
const CARDS = SHOP.cards.map((c) => c.n);
const GROUPS = ['On my page', ...CARDS];
const PAGE = { key: 'page', id: 'sup-folio-page', t: 'On my page', kind: 'page', sub: '318 views', n: 14, open: 'sup-folio-photo-page' };
const ALBUMS = [
  PAGE,
  { key: 'buffet', t: 'Filipino buffet', kind: 'card', sub: '212 views', n: 4 },
  { key: 'cocktail', t: 'Cocktail spread', kind: 'card', sub: '96 views', n: 3 },
  { key: 'merienda', t: 'Merienda table', kind: 'card', sub: '41 views', n: 2 },
  { key: 'delacruz', t: 'Dela Cruz birthday', kind: 'event', sub: 'Marikina', n: 12, type: 'Birthday', date: 'Sat, Nov 28', cards: ['Filipino buffet'] },
  { key: 'carla', t: 'Carla &amp; Miguel', kind: 'event', sub: 'Tagaytay', n: 9, type: 'Wedding', date: 'Sat, Oct 17', cards: ['Filipino buffet', 'Cocktail spread'] },
  { key: 'santos', t: 'Santos wedding', kind: 'event', sub: 'Antipolo', n: 9, type: 'Wedding', date: 'Sat, Sep 19', cards: ['Filipino buffet'] },
  { key: 'centre', t: 'Centrepieces', kind: 'look', sub: 'Inspiration', n: 4 },
].map((al) => ({ id: `sup-folio-al-${al.key}`, open: { card: 'sup-folio-photo-card', event: 'sup-folio-photo-event', look: 'sup-folio-photo-look' }[al.kind], ...al }));
const album = (key) => ALBUMS.find((al) => al.key === key);
const ofKind = (kind) => ALBUMS.filter((al) => al.kind === kind);
/** Booked events whose day has not come: the album is there, empty, until the hosts share their Papic photos. */
const SOON = [
  { id: 'sup-folio-soon-carmina', t: K.SAMPLE.event, type: 'Wedding', date: 'Sat, Dec 12', place: K.SAMPLE.venue, card: 'Filipino buffet', door: K.open('sup-client') },
  { id: 'sup-folio-soon-lim', t: 'Lim debut', type: 'Debut', date: 'Sat, Jan 9', place: 'Quezon City', card: 'Cocktail spread', door: K.go('sup:Clients') },
];
const SHOW = ['All', 'Events', 'Services', 'Inspiration', 'Videos'];
const SHOW_LIST = { All: 'sup-folio-albums', Events: 'sup-folio-ev', Services: 'sup-folio-sv', Inspiration: 'sup-folio-in', Videos: 'sup-folio-vv' };
const SORTS = [
  ['Most viewed', 'Most viewed · by couples', ['page', 'buffet', 'cocktail', 'merienda', 'delacruz', 'carla', 'santos', 'centre']],
  ['Opened by you', 'The ones you opened last, first', ['delacruz', 'page', 'buffet', 'carla', 'cocktail', 'santos', 'merienda', 'centre']],
  ['Newest', 'Newest first', ['delacruz', 'carla', 'santos', 'page', 'buffet', 'cocktail', 'merienda', 'centre']],
];
const VIDEOS = [
  ['Santos wedding film', 'YouTube'],
  ['Dela Cruz birthday table', 'YouTube'],
  ['Our Filipino buffet set-up', 'Vimeo'],
];

// ───────── the tab (frame "folio"): Albums · Photos · Video links, and the Show filter's other four views ─────────
const cover = (al, s) =>
  K.item(
    `<div ${K.open(al.id)} style="flex:none;width:132px;min-width:0;display:flex;flex-direction:column;gap:2px"><div class="ph photo" style="height:132px;margin-bottom:4px"></div><b style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${al.t}</b><span class="q">${al.sub}</span></div>`,
    { s },
  );
const rail = (keys, s) =>
  `<div style="display:flex;gap:12px;overflow-x:auto;margin:0 -16px;padding:0 16px 4px;scrollbar-width:none">${keys.map((k) => cover(album(k), s)).join('')}<div class="ph" ${K.open('sup-folio-all')} style="flex:none;width:112px;height:132px;display:grid;place-items:center;text-align:center;padding:8px"><b>All ${K.count('sup-folio-albums', 'a')} albums</b></div></div>`;
const gear = a(ib('settings', 'fill'), K.open('sup-folio-settings'), label('Portfolio settings'));
const SHOW_HEAD = {
  All: `<b class="h2">Albums</b>${SORTS.map(([s, line], i) => K.view('sup-folio-sort', s, `<span class="q">${line}</span>`, i === 0)).join('')}`,
  Events: `<b class="h2">From events</b><div class="q">${K.count('sup-folio-ev')} events · 1 delivered</div>`,
  Services: `<b class="h2">From services</b><div class="q">${K.count('sup-folio-sv')} service cards · 9 photos</div>`,
  Inspiration: `<b class="h2">From inspiration</b><div class="q">${K.count('sup-folio-in')} set in the moodboard library</div>`,
  Videos: `<b class="h2">Video links</b><div class="q">${K.count('sup-folio-videos')} links</div>`,
};
const topRow = `<div class="rowf" style="align-items:flex-start;padding-top:4px"><div style="flex:1;min-width:0">${SHOW.map((s, i) => K.view('sup-folio-show', s, SHOW_HEAD[s], i === 0)).join('')}</div>${gear}</div>`;
const videoDoor = (t, s) => a(row({ lead: art('play'), t, s, chev: true }), K.open('sup-folio-videos'));

const viewAll = `<div class="col-g">
<div data-list="sup-folio-albums">${SORTS.map(([s, , keys], i) => K.view('sup-folio-sort', s, rail(keys, i === 0 ? 'a' : 'b'), i === 0)).join('')}${noMatch('sup-folio-albums')}</div>
${head('Photos', `<span class="q">${num('14', '17')}</span>${seeAll('sup-folio-page')}`)}
<div style="${GRID}">${a(K.step('sup-folio-new', 2, tiles(3, PAGE.open)), 'style="display:contents"')}${tiles(9, PAGE.open)}</div>
${head('Video links', `<span class="q">${K.count('sup-folio-videos')}</span>${seeAll('sup-folio-videos')}`)}
${rows(videoDoor(VIDEOS[0][0], VIDEOS[0][1]))}
</div>`;

const eventRow = (al) => K.item(a(row({ lead: thumbPh, t: al.t, s: `${al.date} · ${al.sub} · ${al.n} photos`, chev: true }), K.open(al.id)), { s: 'past' });
const soonRow = (e) => K.item(a(row({ lead: art('book-image'), t: e.t, s: `${e.date} · no photos yet`, chev: true }), K.open(e.id)), { s: 'soon' });
const viewEvents = `<div class="col-g">
<div class="q">Only you see these. Open one and tap <b>Put on my page</b> on a photo.</div>
<div class="rowf q" style="gap:14px"><span>Past <b>${K.count('sup-folio-ev', 'past')}</b></span><span>Coming up <b>${K.count('sup-folio-ev', 'soon')}</b></span></div>
<div data-list="sup-folio-ev"><div class="card rows">${ofKind('event').map(eventRow).join('')}${SOON.map(soonRow).join('')}</div>${noMatch('sup-folio-ev')}</div>
<div class="lab">Your own shots</div>
${rows(rw({ t: 'Nothing yet', s: 'Your Papic shots at an event land here', e: a(btn('Open On the day', { icon: 'camera' }), K.go('sup:Clients')) }))}
<div class="lab">Delivered to couples</div>
${rows(a(row({ lead: art('send'), t: '1 couple', s: '3 things handed over', chev: true }), K.go('sup:Clients')))}
<div class="lab">Stories couples published</div>
${rows(rw({ lead: art('book-open'), t: 'None yet', s: 'A couple you worked with publishes their event to Stories' }))}
</div>`;

const cardRow = (name) => {
  const al = ALBUMS.find((x) => x.kind === 'card' && x.t === name);
  return K.item(
    al
      ? a(row({ lead: thumbPh, t: name, s: `${al.n} photos · ${al.sub}`, chev: true }), K.open(al.id))
      : rw({ lead: art('layout-grid'), t: name, s: 'Offline · no photo yet', e: a(btn('Add a cover', { icon: 'plus' }), K.go('sup:Service cards')) }),
  );
};
const viewServices = `<div class="col-g">
<div data-list="sup-folio-sv"><div class="card rows">${CARDS.map(cardRow).join('')}</div>${noMatch('sup-folio-sv')}</div>
${rows(a(row({ t: 'Your service cards', s: 'Its own screen', chev: true }), K.go('sup:Service cards')))}
</div>`;

const viewInspiration = `<div class="col-g">
<div data-list="sup-folio-in"><div class="card rows">${ofKind('look').map((al) => K.item(a(row({ lead: thumbPh, t: al.t, s: `${al.n} photos · couples match these to their palette`, chev: true }), K.open(al.id)))).join('')}</div>${noMatch('sup-folio-in')}</div>
${rows(a(row({ lead: art('sparkles'), t: 'Add to the inspiration library', s: 'Your photos help couples find you', chev: true }), K.open('sup-folio-moodboard')))}
</div>`;

const viewVideos = `<div class="col-g">
<div data-list="sup-folio-vv"><div class="card rows">${K.item(videoDoor('Your video links', 'Tap one to edit · ▶ plays it'))}</div>${noMatch('sup-folio-vv')}</div>
<div class="q">YouTube and Vimeo play in place. Facebook, Instagram and TikTok open where they live.</div>
</div>`;
const VIEWS = { All: viewAll, Events: viewEvents, Services: viewServices, Inspiration: viewInspiration, Videos: viewVideos };

const templates = K.tpl(
  'sup-folio-video-tpl',
  K.item(row({ lead: ic('link-2'), t: '{{v}}', s: 'New link', e: `<div class="rowf">${a(ib('play', 'fill'), K.open('sup-folio-video-play'), label('Play this video'))}${a(ib('x'), K.remove('Link removed'), label('Remove this link'))}</div>` })),
) + K.tpl('sup-folio-tag-tpl', K.item(row({ t: '{{v}}', s: 'Tagged by you', e: a(ib('x'), K.remove('Tag removed'), label('Remove this tag')) })));

export const tab = {
  name: 'Portfolio',
  body: `${topRow}${SHOW.map((s, i) => K.view('sup-folio-show', s, VIEWS[s], i === 0)).join('')}${templates}`,
  thumb: `${SHOW.map((s, i) => a(K.view('sup-folio-show', s, K.search(SHOW_LIST[s], 'Search or add'), i === 0), 'style="flex:1;min-width:0;display:grid"')).join('')}${a(ib('sliders-horizontal'), K.open('sup-folio-sortsheet'), label('Sort'))}`,
};

// ───────── an album, opened: its facts, then every photo on the grid ─────────
const albumFacts = (al) => {
  if (al.kind === 'event')
    return `<div class="card pad"><div class="kv"><span>Event</span><b>${al.type} · ${al.date}, 2026</b></div><div class="kv"><span>Place</span><b>${al.sub}</b></div><div class="kv"><span>Who sees it</span><b>Only your shop</b></div></div>
<div class="lab">Booked on</div>
${rows(...al.cards.map((c) => a(row({ lead: ic('layout-grid'), t: c, s: 'Service card', chev: true }), K.go('sup:Service cards'))))}
<div class="q">Open a photo and tap <b>Put on my page</b>. Your guests get a 7-day notice first.</div>`;
  if (al.kind === 'card') return `${rows(a(row({ lead: ic('layout-grid'), t: al.t, s: 'These photos show on this service card', e: st('Online', 'ok'), chev: true }), K.go('sup:Service cards')))}`;
  return `${rows(a(row({ lead: ic('sparkles'), t: 'Add to the inspiration library', s: 'Your photos help couples find you', chev: true }), K.open('sup-folio-moodboard')))}
<div class="q">Couples see these on their mood boards, with your shop credited.</div>`;
};
const selectDoor = a(btn('Select', { icon: 'square-check' }), K.open('sup-folio-select'));
const albumPanel = (al) => ({
  id: al.id,
  kind: 'rise',
  tab: 'Portfolio',
  title: al.t,
  sub: al.kind === 'event' ? `${al.date} · ${al.sub} · Papic album · ${al.n} photos` : al.kind === 'card' ? `${al.n} photos · ${al.sub}` : `${al.n} photos`,
  action: al.kind === 'card' ? selectDoor : '',
  body: `${albumFacts(al)}<div style="${GRID}">${tiles(al.n, al.open)}</div>`,
});
const soonPanel = (e) => ({
  id: e.id,
  kind: 'sheet',
  tab: 'Portfolio',
  title: e.t,
  body: `<div class="card pad"><div class="kv"><span>Event</span><b>${e.type} · ${e.date}</b></div><div class="kv"><span>Place</span><b>${e.place}</b></div><div class="kv"><span>Booked on</span><b>${e.card}</b></div></div>
${K.empty({ fact: 'No photos yet', line: 'This album fills when the hosts share their Papic photos with you. Only you see it.' })}
${rows(a(row({ lead: ic('users'), t: 'Open this client', s: 'Their booking, chat and files', chev: true }), e.door))}`,
});

// ───────── a photo, opened: the shared viewer. Its one action is Send to a chat ─────────
const sendDoor = a(btn('Send to a chat', { icon: 'send', rank: 'main', cls: 'cta' }), K.open('sup-folio-send'));
const photoPanel = ({ id, title, facts, more = '' }) => ({
  id,
  kind: 'sheet',
  tab: 'Portfolio',
  title,
  body: `<div class="ph photo" style="height:200px;flex:none"></div>
<div class="card pad">${facts.map(([k, v]) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`).join('')}</div>${more}`,
  footer: sendDoor,
});
const holdRow = rows(a(rw({ lead: ic('square-check'), t: 'Select photos', s: 'On a phone, hold a photo. Then move the ones you picked to a group, or delete them.', chev: true }), K.open('sup-folio-select')));

// ───────── Send to a chat: pick one client chat, add a note, send ─────────
const sendTo = (c, i) =>
  K.step(
    'sup-folio-send',
    i + 2,
    `<div class="col-g"><div class="h3">Send this photo to ${c.n}</div>
${K.area({ id: `sup-folio-note-${i}`, label: 'Note · optional', placeholder: 'Add a note', rows: 2 })}
<div class="eq">${a(btn('Back', { icon: 'chevron-left' }), K.next('sup-folio-send', 1))}${a(btn('Send', { icon: 'send', rank: 'main' }), K.next('sup-folio-send', 1), K.toast(`Posted in ${plain(c.n)}’s chat`, { then: 'close' }))}</div></div>`,
  );

// ───────── Video links ─────────
const videoRow = ([t, where], i) =>
  K.item(`<div>${a(
    row({ lead: ic('link-2'), t, s: where, e: `<div class="rowf">${a(ib('play', 'fill'), K.open('sup-folio-video-play'), label('Play this video'))}${a(ib('x'), K.remove('Link removed'), label('Remove this link'))}</div>` }),
    K.next('sup-folio-vedit', i + 2),
  )}${K.step(
    'sup-folio-vedit',
    i + 2,
    `<div class="col-g" style="padding:4px 14px 14px"><div class="kv"><span>Link</span><b>${where} video</b></div>
<div class="rowf" style="align-items:flex-end">${a(K.input({ id: `sup-folio-vt-${i}`, label: 'Title', value: plain(t) }), 'style="flex:1;min-width:0"')}${a(btn('Keep'), hint('Title kept'))}</div>
<div>${a(btn('Remove this link', { rank: 'link', cls: 'dngr' }), K.remove('Link removed'))}</div></div>`,
  )}</div>`);

// ───────── Moodboard library (the inspiration library): the shop's uploads, each with its review status ─────────
const MB = [['Live', 'ok'], ['Draft', 'q'], ['Live', 'ok'], ['Not published', 'bad'], ['Retired', 'q']];
const mbTile = ([word, tone], i) =>
  `<div ${K.open('sup-folio-mb-edit')} style="display:flex;flex-direction:column;gap:4px;min-width:0"><div class="ph${i % 3 === 1 ? '' : ' photo'}" style="aspect-ratio:1"></div>${st(word, tone)}</div>`;
const mbCount = () => a(K.step('sup-folio-mbnew', 1, String(MB.length)), 'style="display:inline"') + a(K.step('sup-folio-mbnew', 2, String(MB.length + 1)), 'style="display:inline"');
const fromEvent = (what, where, n) =>
  `<div class="row" style="align-items:flex-start">${thumbPh}<div class="t"><b>${what}</b><span>${where}</span><div style="margin-top:8px">${K.step(`sup-folio-mbadd-${n}`, 1, a(btn('Add to Inspiration', { icon: 'plus' }), K.next(`sup-folio-mbadd-${n}`, 2), hint('Added. Setnayan reviews it before couples see it.')))}${K.step(`sup-folio-mbadd-${n}`, 2, st('Added', 'ok'))}</div></div></div>`;
const tick = (n, icon, to) =>
  K.step(
    'sup-folio-rights',
    n,
    `<div class="frow" ${K.next('sup-folio-rights', to)} role="checkbox" aria-checked="${n === 2}">${ic(icon)}<div class="l">I took this photo or hold the rights to publish it<small>Everyone shown has agreed to it being used, and Setnayan may show it to couples on their mood boards with my shop credited.</small></div></div>`,
  );
const uploadTag = (...acts) => a(btn('Upload + tag', { icon: 'upload', rank: 'main', cls: 'cta' }), ...acts);

export const panels = [
  // ── ⚙ Portfolio settings: who sees each collection · what Show plays · your photos
  {
    id: 'sup-folio-settings',
    kind: 'sheet',
    tab: 'Portfolio',
    title: 'Portfolio settings',
    body: `${rows(a(row({ lead: ic('square-check'), t: 'Select photos', s: 'Move several to a group, or delete them', chev: true }), K.open('sup-folio-select')))}
<div class="lab">Who sees each collection</div>
<div class="card rows">
<div class="frow"><div class="l">On my page<small>${num('14', '17')} photos · ${K.count('sup-folio-videos')} videos</small></div>${K.select({ id: 'sup-folio-who', options: ['On my page', 'Private'], views: 'sup-folio-who' })}</div>
${K.view('sup-folio-who', 'Private', a(rw({ t: 'Photos come off your page after Apply', s: 'Apply on Your page', chev: true }), K.go('sup:Shop')))}
${rw({ t: 'Service cards', s: '4 cards · 9 photos', e: st('On my page', 'ok') })}
${rw({ t: 'Albums by event', s: '3 events · 30 photos · only you · put one on your page from the photo', e: st('Private') })}
${rw({ t: 'Your own shots', s: 'Nothing yet · what you shoot with Papic at an event lands here', e: st('Private') })}
${rw({ t: 'Delivered to couples', s: '1 couple · 3 things handed over', e: st('Shared with a couple', 'warn') })}
${rw({ t: 'Instagram', s: 'Not connected', e: st('Private') })}
${rw({ t: 'Moodboard library', s: `${mbCount()} looks · couples pick from them`, e: st('Shared with a couple', 'warn') })}
</div>
<div class="lab">Show plays</div>
<div class="card rows"><div class="frow"><div class="l">Album<small>${K.view('sup-folio-plays', 'Not picked yet', 'Pick an album first.', true)}${ALBUMS.map((al) => K.view('sup-folio-plays', plain(al.t), 'Plays this album full screen.')).join('')}</small></div>${K.select({ id: 'sup-folio-plays', options: ['Not picked yet', ...ALBUMS.map((al) => plain(al.t))], views: 'sup-folio-plays' })}</div>
${ALBUMS.map((al) => K.view('sup-folio-plays', plain(al.t), `<div class="frow"><div class="l">${al.t}<small>${al.n} photos, one per swipe</small></div>${a(btn('Show', { icon: 'play' }), K.open('sup-folio-show'))}</div>`)).join('')}</div>
<div class="lab">Your photos</div>
${rows(rw({ t: `${num('14', '17')} photos`, s: 'No limit on portfolio photos: your plan’s storage is the only one. Taking one off frees its space.' }), rw({ t: 'Storage plans', s: 'Not on sale yet' }))}`,
  },
  // ── the thumb row's one round: Show (a filter), then Sort
  {
    id: 'sup-folio-sortsheet',
    kind: 'sheet',
    tab: 'Portfolio',
    title: 'Sort',
    body: `<div class="card rows">
<div class="frow"><div class="l">Show<small>All of it, or one kind</small></div>${K.select({ id: 'sup-folio-show-pick', options: SHOW, views: 'sup-folio-show' })}</div>
<div class="frow"><div class="l">Sort<small>The order of your albums</small></div>${K.select({ id: 'sup-folio-sort-pick', options: SORTS.map((s) => s[0]), views: 'sup-folio-sort' })}</div>
</div>
<div class="q">Views count couples opening a service card or a photo on your page. Event albums are private to your shop and inspiration photos can’t be opened on your page, so they have no count and come after the counted ones.</div>`,
    footer: a(btn('Done', { icon: 'check', cls: 'cta' }), K.close()),
  },
  // ── "All N albums": every album on one screen, the page's photos first
  {
    id: 'sup-folio-all',
    kind: 'rise',
    tab: 'Portfolio',
    title: 'All albums',
    sub: `${K.count('sup-folio-albums', 'a')} albums`,
    body: `${head('On my page', `<span class="q">${num('14', '17')} photos</span>${a(btn('Edit', { icon: 'pencil' }), K.open('sup-folio-edit'))}`)}
<div style="${GRID}">${a(K.step('sup-folio-new', 2, tiles(3, PAGE.open)), 'style="display:contents"')}${tiles(6, PAGE.open)}</div>
${head('Instagram')}
${rows(rw({ lead: art('at-sign'), t: 'Not connected', s: 'Connected posts show here and on your page', e: a(btn('Connect'), hint('This would open Instagram to connect a Business or Creator account')) }))}
${ALBUMS.filter((al) => al.kind !== 'page')
  .map(
    (al) => `<div class="rowf" ${K.open(al.id)}><div style="flex:1;min-width:0"><b class="h3">${al.t} · ${al.n}</b><div class="q">${al.kind === 'event' ? `${al.date} · ${al.sub} · ${al.cards.join(' · ')}` : al.kind === 'card' ? `Service card · ${al.sub}` : 'Inspiration'}</div></div>${ic('chevron-right', 18)}</div>
<div style="${GRID}">${tiles(Math.min(al.n, 3), al.open)}</div>`,
  )
  .join('')}
${rows(a(row({ t: 'Edit my page photos', s: 'Your page’s photos · Instagram', chev: true }), K.open('sup-folio-edit')))}`,
  },
  // ── Photos › See all: the page gallery, opened
  {
    id: 'sup-folio-page',
    kind: 'rise',
    tab: 'Portfolio',
    title: 'On my page',
    sub: `${num('14', '17')} photos · 318 views`,
    action: selectDoor,
    body: `<div style="${GRID}">${a(K.step('sup-folio-new', 2, tiles(3, PAGE.open)), 'style="display:contents"')}${tiles(PAGE.n, PAGE.open)}</div>
<div class="q">These show on your public page. Hold a photo to pick several.</div>`,
    footer: a(btn('Add photos', { icon: 'plus', rank: 'main', cls: 'cta' }), K.open('sup-folio-add')),
  },
  ...ALBUMS.filter((al) => al.kind !== 'page').map(albumPanel),
  ...SOON.map(soonPanel),
  // ── a photo, opened (one per kind of album)
  photoPanel({ id: 'sup-folio-photo-page', title: 'On my page', facts: [['Album', 'On my page'], ['Who sees it', 'Everyone, on your page']], more: holdRow }),
  photoPanel({
    id: 'sup-folio-photo-card',
    title: 'Service card photo',
    facts: [['Album', 'A service card'], ['Who sees it', 'Everyone, on the card']],
    more: rows(a(row({ lead: ic('layout-grid'), t: 'Open Service cards', s: 'Change the card’s cover and photos there', chev: true }), K.go('sup:Service cards'))),
  }),
  photoPanel({
    id: 'sup-folio-photo-event',
    title: 'Event album photo',
    facts: [['Album', 'An event’s Papic album'], ['Who sees it', 'Only your shop']],
    more: `<div class="card pad col-g">${K.step('sup-folio-pom', 1, `<div class="col-g"><div class="q">Your guests get a 7-day notice before a photo of their event goes up.</div><div>${a(btn('Put on my page', { icon: 'store' }), K.next('sup-folio-pom', 2), hint('Filed. It goes up on Dec 13, after the 7-day notice.'))}</div></div>`)}${K.step('sup-folio-pom', 2, `<div class="rowf">${ic('clock', 18)}<span>Goes up Dec 13</span></div>`)}</div>`,
  }),
  photoPanel({
    id: 'sup-folio-photo-look',
    title: 'Inspiration photo',
    facts: [['Album', 'Centrepieces'], ['Who sees it', 'Couples, on their mood boards']],
    more: rows(a(row({ lead: ic('sparkles'), t: 'Open the moodboard library', s: 'Tags, status and your other uploads', chev: true }), K.open('sup-folio-moodboard'))),
  }),
  {
    id: 'sup-folio-send',
    kind: 'sheet',
    tab: 'Portfolio',
    title: 'Send to a chat',
    body: `${K.step(
      'sup-folio-send',
      1,
      `<div class="col-g"><div class="q">This photo · the couple sees it in the chat</div>
${K.search('sup-folio-chats', 'Search your chats')}
${K.list(
  'sup-folio-chats',
  SHOP.clients.map((c, i) => K.item(a(row({ t: c.n, s: `${c.type} · ${c.date}`, chev: true }), K.next('sup-folio-send', i + 2)))),
  { emptyWord: 'No chat matches.' },
)}</div>`,
    )}${SHOP.clients.map(sendTo).join('')}`,
  },
  // ── ✋ Select: pick several, then Move to group · Delete (Delete last)
  {
    id: 'sup-folio-select',
    kind: 'rise',
    tab: 'Portfolio',
    title: 'Select photos',
    sub: 'On my page · tap the photos to pick',
    body: `<div class="rowf"><b class="h3" style="flex:1">${K.count('sup-folio-sel', 'done')} selected</b>${a(btn('Cancel'), K.close())}</div>
<div data-list="sup-folio-sel" style="${GRID};gap:6px">${Array.from({ length: 12 }, (_, i) =>
      K.item(`<div class="opt" data-toggle ${K.check()} role="checkbox" aria-checked="false" ${label(`Photo ${i + 1}`)} style="padding:3px;min-height:0"><div class="ph${i % 3 === 1 ? '' : ' photo'}" style="flex:1;aspect-ratio:1"></div></div>`, { s: 'open' }),
    ).join('')}</div>
<div class="q">A photo filed into a client’s event files stays where it is.</div>`,
    footer: `<div class="eq">${a(btn('Move to group', { icon: 'folder-input' }), K.open('sup-folio-move'))}${a(btn('Delete', { icon: 'trash-2', cls: 'dngr' }), K.open('sup-folio-delete'))}</div>`,
  },
  {
    id: 'sup-folio-move',
    kind: 'sheet',
    tab: 'Portfolio',
    title: 'Move to a group',
    body: `<div class="h3">Move ${K.count('sup-folio-sel', 'done')} photos to a group</div>
<div class="card rows"><div class="frow"><div class="l">Group</div>${K.select({ id: 'sup-folio-moveto', options: GROUPS, views: 'sup-folio-moveto' })}</div></div>
<div class="q">A service card takes a few photos at most; any that don’t fit stay where they are.</div>`,
    footer: GROUPS.map((g, i) => K.view('sup-folio-moveto', g, a(btn(`Move to ${g}`, { icon: 'folder-input', rank: 'main', cls: 'cta' }), K.toast(`Moved to ${g}`, { then: 'close' })), i === 0)).join(''),
  },
  {
    id: 'sup-folio-delete',
    kind: 'sheet',
    tab: 'Portfolio',
    title: 'Delete for good?',
    body: `<div class="h3">Delete ${K.count('sup-folio-sel', 'done')} photos for good?</div>
<div>This is permanent. They leave your page, every album and your storage, and can’t be brought back.</div>
<div class="q">A photo filed into a client’s event files is not deleted. It stays.</div>`,
    footer: `${a(btn('Delete for good', { icon: 'trash-2', rank: 'main', cls: 'cta dngr' }), K.toast('Photos deleted. Your storage has the room back.', { then: 'close' }))}${a(btn('Keep them', { cls: 'cta' }), K.close())}`,
  },
  // ── Add photos: the phone's own picker, then they land in On my page
  {
    id: 'sup-folio-add',
    kind: 'sheet',
    tab: 'Portfolio',
    title: 'Add photos',
    body: `${K.step(
      'sup-folio-new',
      1,
      `<div class="col-g"><div class="q">New photos land in On my page. No limit on portfolio photos: your plan’s storage is the only one. Each photo is watermarked and checked before it is stored.</div>
${K.step('sup-folio-pick', 1, `<div class="col-g"><div class="ph" style="height:150px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px">${ic('image-plus', 28)}<span class="q">Nothing chosen yet</span></div>${a(btn('Choose photos', { icon: 'images', rank: 'main', cls: 'cta' }), K.next('sup-folio-pick', 2))}</div>`)}
${K.step('sup-folio-pick', 2, `<div class="col-g"><div class="rowf"><b class="h3" style="flex:1">3 photos chosen</b>${a(btn('Choose again', { rank: 'link' }), K.next('sup-folio-pick', 1))}</div><div style="${GRID};gap:6px">${[0, 1, 2].map((i) => `<div class="ph${i === 1 ? '' : ' photo'}" style="aspect-ratio:1"></div>`).join('')}</div>${a(btn('Add 3 photos', { icon: 'plus', rank: 'main', cls: 'cta' }), K.next('sup-folio-new', 2), hint('3 photos added to On my page'))}</div>`)}</div>`,
    )}${K.step(
      'sup-folio-new',
      2,
      `<div class="col-g"><div>${st('3 added to On my page.', 'ok')}</div>
${rows(row({ t: 'IMG_3104.jpg', s: 'On my page', e: 'Added' }), row({ t: 'IMG_3105.jpg', s: 'On my page', e: 'Added' }), row({ t: 'IMG_3106.jpg', s: 'On my page', e: 'Added' }))}
<div class="q">They show on your public page while On my page is switched on in ⚙.</div>
${a(btn('Done', { icon: 'check', cls: 'cta' }), K.close())}</div>`,
    )}`,
  },
  // ── Edit my page photos: take one off, add more, Instagram
  {
    id: 'sup-folio-edit',
    kind: 'sheet',
    tab: 'Portfolio',
    title: 'Edit my page photos',
    body: `<div class="rowf"><span class="lab" style="flex:1">Portfolio photos · ${K.count('sup-folio-editlist')}</span>${a(btn('Add photos', { icon: 'plus' }), K.open('sup-folio-add'))}</div>
<div data-list="sup-folio-editlist" style="${GRID};gap:6px">${Array.from({ length: PAGE.n }, (_, i) =>
      K.item(`<div class="ph${i % 3 === 1 ? '' : ' photo'}" style="aspect-ratio:1;display:flex;align-items:flex-start;justify-content:flex-end">${a(ib('x', 'fill'), K.remove('Taken off your page'), label(`Take photo ${i + 1} off`))}</div>`),
    ).join('')}<p class="q pempty" data-empty="sup-folio-editlist" hidden style="grid-column:1/-1">No photos on your page.</p></div>
<div class="q">Taking one off frees its space. Nothing changes for couples until you save.</div>
<div class="lab">Instagram</div>
${rows(rw({ lead: art('at-sign'), t: 'Not connected', s: 'Connect a Business or Creator account to pull your posts', e: a(btn('Connect'), hint('This would open Instagram to connect your account')) }))}`,
    footer: a(btn('Save', { icon: 'check', rank: 'main', cls: 'cta' }), K.toast('Portfolio saved', { then: 'close' })),
  },
  // ── Video links › See all: the links, row by row
  {
    id: 'sup-folio-videos',
    kind: 'rise',
    tab: 'Portfolio',
    title: 'Video links',
    sub: `${K.count('sup-folio-videos')} links`,
    body: `<div class="rowf"><span class="lab" style="flex:1">Video links · ${K.count('sup-folio-videos')}</span><span class="q">tap one to edit · ▶ plays it</span></div>
${K.list('sup-folio-videos', VIDEOS.map(videoRow), { emptyWord: 'No links yet' })}
${rows(a(rw({ lead: art('plus'), t: 'Add another link', s: 'YouTube, Vimeo, Facebook, Instagram or TikTok video', chev: true }), K.open('sup-folio-video-add')))}
<div class="q">Up to 10 video links.</div>`,
  },
  {
    id: 'sup-folio-video-add',
    kind: 'sheet',
    tab: 'Portfolio',
    title: 'Add a video link',
    body: `${K.input({ id: 'sup-folio-video-link', label: 'Link · YouTube or Vimeo', placeholder: 'Paste the link', required: true })}
${K.input({ id: 'sup-folio-video-title', label: 'Title', placeholder: 'Ana & Ben · same-day edit', required: true, enter: 'sup-folio-video-go' })}
<div class="q">YouTube and Vimeo play in place on your page. Facebook, Instagram and TikTok open where they live.</div>`,
    footer: a(btn('Add link', { icon: 'plus', rank: 'main', cls: 'cta' }), 'id="sup-folio-video-go"', K.submit(), K.add('sup-folio-videos', 'sup-folio-video-title', 'sup-folio-video-tpl'), 'data-at="end"', K.toast('Link added', { then: 'close' })),
  },
  {
    id: 'sup-folio-video-play',
    kind: 'sheet',
    tab: 'Portfolio',
    title: 'Video',
    body: `<div class="ph" style="aspect-ratio:16/9;flex:none;display:grid;place-items:center" ${hint('Playing')} ${label('Play')}>${ic('play', 40)}</div>
<div class="q ctr">Plays here, in place</div>`,
    footer: a(btn('Close', { cls: 'cta' }), K.close()),
  },
  // ── Show ▶: the picked album, full screen, to swipe through in front of a couple
  {
    id: 'sup-folio-show',
    kind: 'rise',
    tab: 'Portfolio',
    title: 'Show',
    sub: 'Nothing but the photos: hand the phone over',
    body: [1, 2, 3]
      .map((n) =>
        K.step(
          'sup-folio-showat',
          n,
          `<div class="col-g"><div class="ph${n === 2 ? '' : ' photo'}" style="height:440px"></div><div class="rowf">${a(btn('Back', { icon: 'chevron-left' }), K.next('sup-folio-showat', n === 1 ? 3 : n - 1))}<span class="q ctr" style="flex:1">${n} of 3</span>${a(btn('Next', { after: 'chevron-right' }), K.next('sup-folio-showat', n === 3 ? 1 : n + 1))}</div></div>`,
        ),
      )
      .join(''),
  },
  // ── Moodboard library (the inspiration library; only for trades that supply a mood-board part)
  {
    id: 'sup-folio-moodboard',
    kind: 'sheet',
    tab: 'Portfolio',
    title: 'Moodboard library',
    body: `<div class="q">Your real work, credited, on couples’ mood boards. Setnayan reviews each photo before couples see it.</div>
<div class="rowf"><span class="lab" style="flex:1">My uploads</span><span class="q">${mbCount()} uploads</span></div>
<div style="${GRID};gap:8px">${K.step('sup-folio-mbnew', 2, mbTile(['Draft', 'q'], 0)).replace('class="pview"', 'class="pview" style="display:contents"')}${MB.map(mbTile).join('')}</div>
<div class="lab">From events you worked</div>
<div class="card rows">
<div class="frow"><div class="l">Add to</div>${K.select({ id: 'sup-folio-mb-part', options: ['Centrepieces'] })}</div>
<div class="frow"><div class="l">Card</div>${K.select({ id: 'sup-folio-mb-card', options: CARDS })}</div>
${fromEvent('Day-of photo', 'Dela Cruz birthday', 1)}${fromEvent('Grazing table', 'Carla &amp; Miguel', 2)}
</div>`,
    footer: a(btn('Upload your design', { icon: 'upload', rank: 'main', cls: 'cta' }), K.open('sup-folio-mb-up')),
  },
  {
    id: 'sup-folio-mb-up',
    kind: 'sheet',
    tab: 'Portfolio',
    title: 'Upload your design',
    body: `<div class="ph" style="height:120px;flex:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px" ${hint('This would open your phone’s photos')}>${ic('cloud-upload', 26)}<span>Drop a photo or tap to choose</span><span class="q">PNG · JPEG · WEBP · AVIF</span></div>
${rows(a(row({ lead: ic('images'), t: 'Choose from your shop’s photos', s: 'Your page and your service cards', chev: true }), hint('Photo picked from On my page')))}
${K.input({ id: 'sup-folio-mb-label', label: 'Label · optional', placeholder: 'Left empty, it uses the card’s name' })}
<div class="card rows">
<div class="frow"><div class="l">Goes to</div>${K.select({ id: 'sup-folio-mb-goes', options: ['Couples’ Inspiration', 'Venue scene', 'Figure attire', 'Florals'] })}</div>
<div class="frow"><div class="l">Part</div>${K.select({ id: 'sup-folio-mb-uppart', options: ['Centrepieces'] })}</div>
<div class="frow"><div class="l">Which of your services is this?</div>${K.select({ id: 'sup-folio-mb-upcard', options: CARDS })}</div>
${tick(1, 'square', 2)}${tick(2, 'square-check', 1)}
</div>
<div class="q">Back-catalogue photos count against your plan’s room for this part.</div>`,
    footer: `${K.step('sup-folio-rights', 1, uploadTag(hint('Tick the rights line first. The upload is refused without it.')))}${K.step('sup-folio-rights', 2, uploadTag(K.next('sup-folio-mbnew', 2), K.toast('Uploaded. It is a draft until Setnayan reviews it.', { then: 'close' })))}`,
  },
  {
    id: 'sup-folio-mb-edit',
    kind: 'rise',
    tab: 'Portfolio',
    title: 'Tag colours',
    sub: 'Inspiration · Centrepieces',
    body: `<div class="ph photo" style="height:220px;flex:none"></div>
<div><div class="h3">Grazing table, Tagaytay</div><div class="q">Inspiration · Centrepieces · draft (pending review)</div></div>
<div class="lab">Colour regions · ${K.count('sup-folio-tags')}</div>
${K.list('sup-folio-tags', ['Table linen', 'Flowers', 'Tableware'].map((t, i) => K.item(row({ lead: `<span class="badge">${i + 1}</span>`, t, s: 'Sampled from the photo', e: a(ib('x'), K.remove('Tag removed'), label('Remove this tag')) }))), { emptyWord: 'No colour regions tagged yet.' })}
<div class="rowf">${a(K.input({ id: 'sup-folio-tag-in', placeholder: 'Name a region, then tap the photo', enter: 'sup-folio-tag-go' }), 'style="flex:1;min-width:0"')}${a(btn('Tag', { icon: 'plus' }), 'id="sup-folio-tag-go"', K.add('sup-folio-tags', 'sup-folio-tag-in', 'sup-folio-tag-tpl'), 'data-at="end"')}</div>
${K.step('sup-folio-pal', 1, `<div>${a(btn('Preview palette', { icon: 'palette' }), K.next('sup-folio-pal', 2))}</div>`)}${K.step('sup-folio-pal', 2, `<div class="col-g"><div class="lab">Preview palette · how your tags look with a couple’s six colours</div><div style="display:grid;grid-template-columns:repeat(6,1fr);gap:6px">${[0, 1, 2, 3, 4, 5].map((i) => `<div class="ph${i % 2 ? '' : ' photo'}" style="aspect-ratio:1"></div>`).join('')}</div><div>${a(btn('Hide the preview', { rank: 'link' }), K.next('sup-folio-pal', 1))}</div></div>`)}
<div>${a(btn('Delete', { icon: 'trash-2', rank: 'link', cls: 'dngr' }), hint('This would ask you once first: deleting cannot be undone.'))}</div>`,
    footer: a(btn('Save tags', { icon: 'check', rank: 'main', cls: 'cta' }), K.toast('Tags saved', { then: 'close' })),
  },
];
