// Supplier › Service cards: the tab (approved drawing supplier_five_tabs_2026-12-01, frames cards · cards-add · cards-gear)
// and every page behind it, each opening on top of the tab. Shipped pages read: services · services/[serviceId] · services/new ·
// services/new/[category] · services/their-work · services/requests · attributes · packages · offers · forms · payment plans ·
// categories (coverage) · the Toolkit's tools shelf. A card's price is the shop's own number (sample); no Setnayan price is typed.
import * as K from './kit.mjs';
const { a, btn, ib, st, row, rows, ic } = K;

const SHOP = K.SAMPLE.shop;
const TAB = 'Service cards';
const P = 'sup-cards';
const hint = (text, then = '') => K.toast(text, then ? { then } : {});
const label = (word) => `aria-label="${word}"`;
const grow = (html) => a(html, 'style="flex:1;min-width:0"');
const contents = (html) => a(html, 'style="display:contents"');
const views = (name, map, on) => Object.entries(map).map(([k, html]) => K.view(name, k, html, k === on)).join('');
/** A step that sits inside a line of text (a span, so the row keeps its look). */
const stepSpan = (name, n, html) => K.step(name, n, html).replace(/^<div/, '<span').replace(/<\/div>$/, '</span>');
/** A step that holds one control (a switch keeps its size inside it). */
const stepBox = (name, n, html) => a(K.step(name, n, html), 'style="display:flex"');
const grp = (title, note, inner) =>
  `<div class="col-g" style="gap:6px">${title ? `<div class="rowf"><span class="lab" style="flex:1">${title}</span>${note ? `<span class="q">${note}</span>` : ''}</div>` : ''}${inner}</div>`;
const num = (id, value, word = '', w = 92) =>
  `<span class="rowf" style="flex:none">${a(K.input({ id, type: 'number', value: String(value) }), `style="width:${w}px"`)}${word ? `<span class="q">${word}</span>` : ''}</span>`;
/** A field whose dropdown is long: the name sits above it, so neither is squeezed. */
const stack = (l, small, control) => `<div style="display:flex;flex-direction:column;align-items:flex-start;gap:8px;padding:12px 14px"><div style="font-weight:500">${l}${small ? `<small class="q" style="display:block;font-weight:400">${small}</small>` : ''}</div>${control}</div>`;
const frow = (l, small, control) => `<div class="frow"><div class="l">${l}${small ? `<small>${small}</small>` : ''}</div>${control}</div>`;
const addRow = (listId, tplId, placeholder, word) =>
  `<div class="rowf">${grow(K.input({ id: `${listId}-in`, placeholder, enter: `${listId}-go` }))}${a(btn(word, { icon: 'plus' }), `id="${listId}-go"`, K.add(listId, `${listId}-in`, tplId), 'data-at="end"')}</div>`;
const xRow = (t, s, word) => K.item(row({ t, s, e: a(ib('x'), K.remove(word), label('Remove')) }));

// ───────── the shop's cards (the names are the shared sample's; the prices are the shop's own, sample) ─────────
const KINDS = ['Catering', 'Stations', 'Cake', 'Crew Meals'];
const BASIS = ['Fixed price', 'Per guest', 'Per hour', 'Per unit'];
const AVAIL = ['One booking a day', 'Made to order', 'By the hour', 'Rented by the piece', 'Set times with seats', 'Rooms by the night', 'Always available'];
const PLANS = ['This card’s own', 'Reserve with 20% · yours'];
const MORE = [
  { kind: 'Catering', basis: 'Per guest', price: 1400, min: 100, max: 400, photos: 3, booked: ['Carmina &amp; Paolo', 'Dec 12, 2026', true], inc: ['Buffet of eight dishes for every guest', 'Service staff in uniform', 'Tables, linens and chafing dishes', 'Free tasting for two'] },
  { kind: 'Catering', basis: 'Per guest', price: 800, min: 60, max: 250, photos: 2, booked: ['Lim family', 'Jan 9, 2027', false], inc: ['Six passed bites and two stations', 'Servers for three hours', 'Cocktail tables with linens'] },
  { kind: 'Catering', basis: 'Per guest', price: 420, min: 50, max: 200, photos: 2, inc: ['Kakanin, pancit and sandwiches', 'Hot chocolate and iced tea', 'One attendant'] },
  { kind: 'Stations', basis: 'Fixed price', price: 18000, photos: 0, inc: ['One whole lechon, carved on the spot', 'Carver in uniform', 'Sauces and atchara'] },
];
const CARDS = SHOP.cards.map((c, i) => ({ ...c, ...MORE[i], i, id: `${P}-card-${i}` }));
const from = (c) => `From ${K.peso(c.price)}${c.basis === 'Per guest' ? ' per guest' : ''}`;
const READY = `${P}-ready`; // the one card with no photo yet: adding its first photo lets it go online

// ───────── the list row: photo · name · From ₱ · the ONE Online switch ─────────
const swSpan = (on, word, ...attrs) => `<span class="sw2${on ? ' on' : ''}" role="switch" aria-checked="${on}" ${label(word)} ${attrs.join(' ')}></span>`;
/** A working Online switch for one list row: the word under it and the count on the tab follow. */
const liveToggle = (c, startOn) => {
  const g = `${P}-live-${c.i}`;
  const word = `${P}-st-${c.i}`;
  const goOff = swSpan(true, `${c.n} is online. Switch it offline`, K.next(g, startOn ? 2 : 1), K.set(word, 'Offline', 'q', 'done'), hint(`${c.n} is offline. Couples no longer see it.`));
  const goOn = swSpan(false, `${c.n} is offline. Switch it online`, K.next(g, startOn ? 1 : 2), K.set(word, 'Online', 'ok', 'open'), hint(`${c.n} is online`));
  return startOn ? stepBox(g, 1, goOff) + stepBox(g, 2, goOn) : stepBox(g, 1, goOn) + stepBox(g, 2, goOff);
};
const liveCol = (control, c, on) =>
  `<div style="display:flex;flex-direction:column;align-items:center;gap:4px;flex:none;min-width:56px">${control}${a(st(on ? 'Online' : 'Offline', on ? 'ok' : 'q'), `id="${P}-st-${c.i}"`)}</div>`;
const cardRow = (c) => {
  const on = c.s === 'Online';
  const hold = `${P}-hold-${c.i}`;
  const lead = c.photos ? `<div class="ph photo" style="width:56px;height:56px;flex:none"></div>` : `${K.step(READY, 1, `<div class="ph" style="width:56px;height:56px;display:grid;place-items:center">${ic('image')}</div>`)}${K.step(READY, 2, `<div class="ph photo" style="width:56px;height:56px"></div>`)}`;
  const sub = c.photos ? `<span>${from(c)}</span>` : `${stepSpan(READY, 1, 'Add a photo to go online')}${stepSpan(READY, 2, from(c))}`;
  let control;
  if (c.booked) control = swSpan(true, `${c.n} is online`, K.next(hold, 2));
  else if (!c.photos) control = `${stepBox(READY, 1, swSpan(false, `${c.n} is offline`, hint('Add a photo first')))}${stepBox(READY, 2, liveToggle(c, false))}`;
  else control = liveToggle(c, on);
  const refusal = c.booked ? K.step(hold, 2, `<div style="padding:0 14px 12px">${st('1 booking still open: finish it first', 'warn')}<div class="q">${c.booked[0]} · ${c.booked[1]}</div></div>`) : '';
  return K.item(`<div><div class="row" ${K.open(c.id)}>${lead}<div class="t"><b>${c.n}</b>${sub}</div>${liveCol(control, c, on)}</div>${refusal}</div>`, { s: on ? 'open' : 'done' });
};
// A card added from the maker lands on top of the list, offline, with its own working switch.
const newRowTpl = K.tpl(
  `${P}-row-tpl`,
  `<div data-item data-s="done" class="done"><div class="row" ${hint('This would open the card you just added')}><div class="ph" style="width:56px;height:56px;flex:none;display:grid;place-items:center">${ic('image')}</div><div class="t"><strong class="h3" style="display:block">{{v}}</strong><span>New card</span></div><div style="display:flex;flex-direction:column;align-items:center;flex:none;min-width:56px">${swSpan(false, 'Online or offline', 'data-toggle', K.check())}</div></div></div>`,
);
const templates =
  newRowTpl +
  K.tpl(`${P}-line-tpl`, xRow('{{v}}', '', 'Line removed')) +
  K.tpl(`${P}-extra-tpl`, xRow('{{v}}', 'extra', 'Line removed')) +
  K.tpl(`${P}-q-tpl`, xRow('{{v}}', 'Short answer', 'Question removed'));

export const tab = {
  name: TAB,
  title: 'Service cards',
  sub: `${K.count(`${P}-list`, 'open')} of ${K.count(`${P}-list`)} online`,
  actions: a(ib('settings', 'fill'), K.open(`${P}-gear`), label('Service cards settings')),
  body: `${K.list(`${P}-list`, CARDS.map(cardRow), { emptyWord: 'No cards match that search.' })}${templates}`,
  thumb: `${a(K.step(`${P}-srch`, 1, `${a(ib('search'), K.next(`${P}-srch`, 2), label('Search services'))}${grow(a(btn('Add a service card', { icon: 'plus', rank: 'main' }), K.open(`${P}-new`)))}`), 'style="display:flex;align-items:center;gap:8px;flex:1;min-width:0"')}${a(
    K.step(`${P}-srch`, 2, `${grow(K.search(`${P}-list`, 'Search services'))}${a(ib('x'), K.next(`${P}-srch`, 1), label('Close search'))}`),
    'style="display:flex;align-items:center;gap:8px;flex:1;min-width:0"',
  )}`,
};

// ───────── the one card maker (edit · new · new with the service picked) ─────────
const photoTile = (word = '') =>
  K.item(`<div class="ph photo" style="width:84px;height:84px;flex:none">${word ? `<span class="pl">${word}</span>` : ''}${a(ib('x'), K.remove('Photo removed'), label('Remove this photo'), 'style="position:absolute;top:0;right:0"')}</div>`);
const addPhoto = (...acts) => a(btn('Add a photo', { icon: 'image-plus' }), ...acts);
/** "Add a photo" adds one each press, a few times over; after that it says what the real button does. */
const photoChain = (name, more) => {
  let inner = addPhoto(hint('This would open your phone’s photos'));
  for (let k = more; k >= 1; k--) {
    const g = `${name}-${k}`;
    inner = contents(K.step(g, 1, addPhoto(K.next(g, 2), hint('Photo added')))) + contents(K.step(g, 2, photoTile() + inner));
  }
  return inner;
};
const photosOf = (p, c) => {
  const have = Array.from({ length: c.photos || 0 }, (_, k) => photoTile(k === 0 ? 'Primary' : '')).join('');
  const first = c.id && !c.photos; // the card with no photo: its first photo is what lets it go online
  const adding = first
    ? contents(K.step(READY, 1, addPhoto(K.next(READY, 2), hint('Photo added. This card can go online now.')))) + contents(K.step(READY, 2, photoTile('Primary') + photoChain(`${p}-ph`, 2)))
    : photoChain(`${p}-ph`, 3);
  return `<div class="rowf" style="flex-wrap:wrap;align-items:center">${have}${adding}</div>`;
};
const statusLine = (c, mode) => {
  if (mode === 'new') return st('Hidden until: a cover photo · a price · what’s included', 'warn');
  if (c.id && !c.photos) return `${stepSpan(READY, 1, st('Hidden until: a cover photo', 'warn'))}${stepSpan(READY, 2, st('Ready · couples will see it', 'ok'))}`;
  return st('Ready · couples will see it', 'ok');
};
const facePreview = (p, c, mode) => {
  const g = `${p}-face`;
  const head = (n, icon) => a(row({ t: 'See it as couples do', lead: ic('eye'), e: ic(icon, 16) }), K.next(g, n));
  const inner =
    mode === 'new'
      ? `<div class="q">Add a name, a price and a photo: the card draws itself here as you type.</div>`
      : `<div class="ph photo" style="height:150px"></div><div><div class="h2">${c.n}</div><div class="q">${SHOP.n} · ${c.kind}</div></div><div>${from(c)}</div><div>${c.inc.slice(0, 3).map((l) => `<div class="rowf">${ic('check', 16)}<span>${l}</span></div>`).join('')}</div>`;
  return `${K.step(g, 1, rows(head(2, 'chevron-down')))}${K.step(g, 2, `<div class="card">${head(1, 'chevron-up')}<div class="col-g" style="padding:0 14px 14px">${inner}</div></div>`)}`;
};
const lockRow = (p, c) => {
  const g = `${p}-lock`;
  const who = `${c.booked[0]} · ${c.booked[1]}`;
  return `${K.step(g, 1, rows(a(row({ t: 'Can’t edit while booked', s: 'A booked client is using this card.', lead: ic('lock'), chev: true }), K.next(g, 2))))}${K.step(
    g,
    2,
    `<div class="card pad col-g"><div class="rowf">${ic('lock')}<b class="h3">Can’t edit while booked</b></div>
<div><div class="lab">The problem</div><div>A booked client is using this card.</div></div>
<div><div class="lab">Still open</div>${c.booked[2] ? `<div class="rowf" ${K.open('sup-client')} style="justify-content:space-between"><span>${who}</span>${ic('chevron-right', 18)}</div>` : `<div>${who}</div>`}</div>
<div><div class="lab">What you can do</div><div>You can edit it again once every booking on it is finished. To change it now, start a new card from this one: the booked client keeps this card as it is.</div></div>
<div class="rowf">${a(btn('Start another from this', { icon: 'copy', rank: 'main' }), K.open(`${P}-new-kind`))}${a(btn('Hide', { rank: 'link' }), K.next(g, 1))}</div></div>`,
  )}`;
};
const priceBlock = (p, c, mode) => {
  const g = `${p}-basis`;
  const labels = { 'Fixed price': 'Price · shown as “from” (₱)', 'Per guest': 'Price, per guest (₱)', 'Per hour': 'Base price (₱)', 'Per unit': 'Base price (₱)' };
  const fields = {
    'Fixed price': frow('Price covers (guests)', 'Blank = one price, any guest count', num(`${p}-covers`, '')),
    'Per guest': `${frow('Minimum guests', 'The floor: the card shows rate × minimum', num(`${p}-min`, c.min || ''))}${frow('Max guests', 'Empty = no limit', num(`${p}-max`, c.max || ''))}`,
    'Per hour': `${frow('Minimum hours', 'Hours the “from” price covers', num(`${p}-hours`, 3))}${frow('Each extra hour (₱)', 'Charged for each hour beyond the minimum', num(`${p}-xhour`, ''))}`,
    'Per unit': `${frow('Charge per', 'Chair, table, set. Couples see “per chair”.', a(K.input({ id: `${p}-unit`, placeholder: 'chair' }), 'style="width:120px"'))}${frow('Initial number', 'How many the base price covers', num(`${p}-units`, ''))}`,
  };
  return grp(
    'Price',
    'shown as “from”',
    `<div class="card rows">${frow('How the price works', '', K.select({ id: g, options: BASIS, on: c.basis, views: g }))}</div>
<div class="col-g" style="gap:6px"><div class="lab">${views(g, labels, c.basis)}</div>${K.input({ id: `${p}-price`, type: 'number', value: c.price ? String(c.price) : '', placeholder: 'Your price', required: true })}</div>
${mode === 'new' ? '' : `<div class="q">Couples see: ${from(c)}</div>`}
<div class="card rows">${views(g, fields, c.basis)}</div>`,
  );
};
const moreSettings = (p, c, mode) => {
  const g = `${p}-more`;
  const head = (n, icon, s) => a(row({ t: 'More settings', s, e: ic(icon, 16) }), K.next(g, n));
  const body = `${rows(
    a(row({ t: 'Specialties', s: 'The fields couples use to find you', chev: true }), K.open(`${P}-attributes`)),
    a(row({ t: 'Shop offers', s: 'Discounts and gifts that reach this card', chev: true }), K.open(`${P}-offers`)),
    stack('Gift', 'A new card starts with no gift', K.select({ id: `${p}-gift`, options: ['No gift', 'Your extras', 'A one-off, in your words'] })),
  )}
${grp('Extras', 'a couple can add these', `${K.list(`${p}-extras`, mode === 'new' ? [] : [xRow('Dessert table', 'extra', 'Line removed'), xRow('One more hour of service', 'extra', 'Line removed')], { emptyWord: 'No extras yet.' })}${addRow(`${p}-extras`, `${P}-extra-tpl`, 'Type an extra', 'Add an extra')}`)}
${grp('Crew and transport', '', `<div class="card rows">${frow('Crew size', '', num(`${p}-crew`, mode === 'new' ? '' : 8, 'people'))}${frow('Crew meal', '', K.select({ id: `${p}-crewmeal`, options: ['Not included', 'Included'] }))}${frow('Transport', '', K.select({ id: `${p}-transport`, options: ['Not included', 'Included'], on: 'Included' }))}</div>`)}
${grp('About this card', 'optional', `${K.area({ id: `${p}-about`, placeholder: 'Description', value: mode === 'new' ? '' : 'Home-style Filipino cooking, served warm by our own team.' })}${K.input({ id: `${p}-video`, placeholder: 'Paste a video link' })}`)}
${grp('Payment schedule', '', rows(stack('Pay plan', 'One of your saved plans, or this card’s own payments', K.select({ id: `${p}-plan`, options: PLANS, on: mode === 'new' ? PLANS[0] : PLANS[1] })), a(row({ t: 'Payment plans', s: 'Make or change a saved plan', chev: true }), K.open(`${P}-plans`))))}
${grp('Who it is for', '', rows(a(row({ t: 'Coverage', s: `${c.kind} · event types and faiths`, chev: true }), K.open(`${P}-categories`))))}
${
  mode === 'new'
    ? ''
    : `${rows(a(row({ t: 'Record · collected', s: 'From your finished bookings', e: 'Read-only' }), hint('Collected by itself from your finished bookings. Nothing to fill.')), a(row({ t: 'Portfolio · collected', s: 'Photos from every event this card was booked for', chev: true }), K.open(`${P}-their-work`)))}
<div class="card rows"><div class="frow"><div class="l">Online or offline<small>One switch: the one on this card’s row in the Service cards list</small></div></div>
${a(row({ t: 'Start another from this', s: 'A new card with these fields filled', chev: true }), K.open(`${P}-new-kind`))}
<div class="frow"><div class="l">${a(btn('Delete', { icon: 'trash-2', rank: 'link', cls: 'dngr' }), hint('This would ask you first. A card that was booked before is hidden instead.'))}</div></div></div>`
}`;
  return `${K.step(g, 1, rows(head(2, 'chevron-down', mode === 'new' ? 'Extras · crew · payment · who it’s for' : 'Filled for a caterer')))}${K.step(g, 2, `<div class="col-g">${rows(head(1, 'chevron-up', ''))}${body}</div>`)}`;
};
/** The one form. mode: edit · locked (a booked client uses the card) · new (empty) · from (new, service picked, fields filled). */
const makerBody = (p, c, mode) => {
  const fresh = mode === 'new' || mode === 'from';
  const form = `${
    mode === 'from'
      ? rows(row({ t: 'Service', s: 'Already picked', e: `<b>${c.kind}</b>` }))
      : `<div class="card rows">${frow('Service', 'Catering &amp; cake', K.select({ id: `${p}-kind`, options: KINDS, on: c.kind }))}${fresh ? a(row({ t: 'Can’t find what you do?', s: 'Tell us what you do', chev: true }), K.open(`${P}-request-new`)) : ''}</div>`
  }
${K.input({ id: `${p}-name`, label: 'Name', value: c.n, placeholder: 'What couples will read', required: true })}
${grp('Photos', '', `${photosOf(p, c)}<div class="card rows">${frow('Clip', 'None yet', a(btn('Add a clip', { icon: 'video' }), hint('This would open your phone’s videos')))}</div>`)}
<div>${statusLine(c, mode)}</div>
${priceBlock(p, c, mode)}
${grp('What’s included', `${K.count(`${p}-inc`)} lines`, `${K.list(`${p}-inc`, c.inc.map((l) => xRow(l, '', 'Line removed')), { emptyWord: 'No lines yet. A card needs at least one.' })}${addRow(`${p}-inc`, `${P}-line-tpl`, 'Type a line', 'Add a line')}
<div class="rowf q" ${hint('This would open Message Setnayan with “Custom form request” filled in')}>${ic('message-square-plus', 16)}<span>Need your own form? <u>Tell us what you need</u></span></div>`)}
${grp(
  'How clients book',
  '',
  `<div class="card rows">${frow('Availability', '', K.select({ id: `${p}-avail`, options: AVAIL }))}
${frow('How many events a day can this service take?', '', num(`${p}-perday`, fresh && mode === 'new' ? '' : 2, 'a day', 72))}
${frow('Schedule', '', K.select({ id: `${p}-sched`, options: ['Its own schedule', 'Shares “Main kitchen”'] }))}
${frow('Book ahead', 'recommended · never blocks', num(`${p}-ahead`, mode === 'new' ? '' : 2, 'months', 72))}
${frow('Last-minute', 'surcharge, on your own price', num(`${p}-late`, mode === 'new' ? '' : 10, '%', 72))}</div>`,
)}
${moreSettings(p, c, mode)}`;
  const top =
    mode === 'from'
      ? `<div class="q">Started from one of your cards, so the fields come filled. Change what differs.</div>`
      : mode === 'locked'
        ? lockRow(p, c)
        : '';
  return `${top}${facePreview(p, c, mode)}${mode === 'locked' ? `<div class="col-g" inert>${form}</div>` : form}`;
};
const twoBtns = (left, right) => `<div class="rowf">${left}<span class="sp"></span>${right}</div>`;
const cancel = a(btn('Cancel', { icon: 'x' }), K.close());
const shareBtn = a(ib('share'), K.open(`${P}-share`), label('Share to a client'));
const makerPanel = (c) => {
  const mode = c.booked ? 'locked' : 'edit';
  return {
    id: c.id,
    kind: 'rise',
    tab: TAB,
    title: c.n,
    action: shareBtn,
    body: makerBody(`${P}-c${c.i}`, c, mode),
    footer: twoBtns(
      cancel,
      c.booked
        ? a(btn('Locked', { icon: 'lock' }), hint('A booked client is using this card. Nothing was saved.'))
        : a(btn('Save card', { icon: 'check', rank: 'main' }), K.submit(), K.toast('Card saved', { then: 'close' })),
    ),
  };
};
const addCard = (p) => a(btn('Add card', { icon: 'check', rank: 'main' }), K.submit(), K.add(`${P}-list`, `${p}-name`, `${P}-row-tpl`), K.toast('Card added. It is offline until you switch it on.', { then: 'close' }));

// ───────── ⚙ Bundles ─────────
const bundleBody = (p, fresh) => {
  const picked = fresh ? [] : [0, 3];
  const stale = K.set(`${p}-sum`, 'Your pick changed. The price is added up again when you save.', 'q');
  return `${K.input({ id: `${p}-name`, label: 'Name', value: fresh ? '' : 'Fiesta bundle', placeholder: 'Bundle name', required: true })}
${grp('Pick the cards this bundle sells', 'two or more', `<div class="card rows">${CARDS.map((c) => a(K.sw({ label: c.n, sub: from(c), on: picked.includes(c.i) }), stale)).join('')}</div>`)}
${grp(
  'What the couple gets',
  '',
  `<div class="q">Everything the picked cards include gathers here, merged, each line labelled with its card. Add a line for anything beyond the cards.</div>
${K.list(`${p}-inc`, fresh ? [] : [...picked.flatMap((i) => CARDS[i].inc.slice(0, 2).map((l) => K.item(row({ t: l, s: CARDS[i].n })))), xRow('Welcome drink on arrival', 'extra', 'Line removed')], { emptyWord: 'Nothing yet. Pick two cards and their lines gather here.' })}
${addRow(`${p}-inc`, `${P}-extra-tpl`, 'Welcome drink on arrival', 'Add a line')}`,
)}
${grp(
  'Total',
  '',
  `<div class="card pad"><div id="${p}-sum">${
    fresh
      ? `<div class="q">Pick two or more cards to see the bundle’s one price.</div>`
      : `<div class="kv"><span>Cards at their lowest<br><small class="q">The buffet at its minimum of 100 guests</small></span><b>${K.peso(158000)}</b></div><div class="kv"><span>New total</span><b>${K.peso(150000)}</b></div>`
  }</div></div>
<div class="card rows">${frow('Extra bundle discount (₱)', 'On top of each card’s own best discount. Less than the cards’ total.', num(`${p}-off`, fresh ? '' : 8000, '', 104))}
${stack('Payment plan for the bundle', '', K.select({ id: `${p}-plan`, options: ['Reserve with 20% · yours', 'The bundle’s own'] }))}
${K.sw({ label: 'Money freed stays in the bundle', sub: 'Off: the couple simply pays less. On: they spend it on something else of yours.' })}</div>`,
)}`;
};
const bundlePanel = (id, title, fresh) => ({
  id,
  kind: 'rise',
  tab: TAB,
  title,
  sub: 'Several of your cards as one price',
  body: bundleBody(fresh ? `${P}-bn` : `${P}-be`, fresh),
  footer: a(btn('Save to my shop', { icon: 'check', rank: 'main', cls: 'cta' }), K.submit(), K.toast('Bundle saved to your shop', { then: 'close' })),
});

// ───────── ⚙ Offers ─────────
const WHO = ['Everyone', 'Early bird', 'The first N couples', 'Event date in a season', 'Couples who booked you before'];
const GET = ['% off', '₱ off', 'Lower first payment', 'A gift'];
const offerBody = (p, fresh) => {
  const get = GET[0];
  const who = fresh ? WHO[0] : WHO[1];
  return `${K.input({ id: `${p}-name`, label: 'Name · as couples read it', value: fresh ? '' : 'Early bird · 10% off', placeholder: 'Written for you · change it if you like' })}
<div class="card rows">${stack('What do they get?', 'One or more', K.select({ id: `${p}-get`, options: GET, on: get, views: `${p}-get` }))}</div>
<div class="col-g" style="gap:6px"><div class="lab">${views(`${p}-get`, { '% off': 'Percent off the card price', '₱ off': 'Pesos off what’s left', 'Lower first payment': 'First payment, as a percent of the price', 'A gift': 'The gift, in your words' }, get)}</div>${K.input({ id: `${p}-amount`, value: fresh ? '' : '10', placeholder: 'Type it', required: true })}</div>
<div class="card rows">${frow('Which cards?', '', K.select({ id: `${p}-cards`, options: ['All cards', 'The cards I pick'], views: `${p}-cards` }))}
${views(`${p}-cards`, { 'All cards': `<div class="frow q">Every card in your shop, now and later</div>`, 'The cards I pick': CARDS.map((c) => K.sw({ label: c.n, sub: from(c), on: c.i === 0 })).join('') }, 'All cards')}</div>
<div class="card rows">${stack('Who gets it?', '', K.select({ id: `${p}-who`, options: WHO, on: who, views: `${p}-who` }))}
${views(
  `${p}-who`,
  {
    Everyone: `<div class="frow q">Every couple who books the cards it reaches</div>`,
    'Early bird': frow('Months before the event', '12 = a year ahead', num(`${p}-lead`, fresh ? '' : 6, 'or more', 72)),
    'The first N couples': frow('How many couples', 'Switches itself off once they are all taken', num(`${p}-cap`, '', 'couples', 72)),
    'Event date in a season': `<div class="col-g" style="padding:12px 14px">${K.input({ id: `${p}-from`, label: 'Season starts', type: 'date', value: '2027-06-01' })}${K.input({ id: `${p}-to`, label: 'Season ends', type: 'date', value: '2027-08-31' })}<div class="q">For events whose date falls inside these dates.</div></div>`,
    'Couples who booked you before': `<div class="frow q">On their next event with you. Nothing to set.</div>`,
  },
  who,
)}</div>
<div class="col-g" style="gap:6px"><div class="lab">How long does it run?</div>${K.pills(`${p}-run`, ['Until I switch it off', 'Until a date'], fresh ? 'Until I switch it off' : 'Until a date')}
${K.view(`${p}-run`, 'Until I switch it off', `<div class="q">Keeps running until you switch it off.</div>`, fresh)}${K.view(`${p}-run`, 'Until a date', `<div class="col-g" style="gap:6px">${K.input({ id: `${p}-until`, label: 'Last day to book', type: 'date', value: '2027-03-31' })}<div class="q">The last day a couple can book with it. It switches itself off after.</div></div>`, !fresh)}</div>`;
};
const offerPanel = (id, title, fresh) => ({
  id,
  kind: 'sheet',
  tab: TAB,
  title,
  body: offerBody(fresh ? `${P}-on` : `${P}-oe`, fresh),
  footer: a(btn('Save offer', { icon: 'check', rank: 'main', cls: 'cta' }), K.submit(), K.toast('Offer saved', { then: 'close' })),
});
const offerRow = (n, name, line, on, door) => {
  const g = `${P}-offer-live-${n}`;
  const word = `${P}-offer-st-${n}`;
  const goOff = swSpan(true, `${name} is running. Switch it off`, K.next(g, on ? 2 : 1), K.set(word, 'Off', 'q', 'done'), hint('Offer switched off. Booked couples keep the offer they got.'));
  const goOn = swSpan(false, `${name} is off. Switch it on`, K.next(g, on ? 1 : 2), K.set(word, 'Running', 'ok', 'open'), hint('Offer is running'));
  const control = on ? stepBox(g, 1, goOff) + stepBox(g, 2, goOn) : stepBox(g, 1, goOn) + stepBox(g, 2, goOff);
  return K.item(`<div class="row" ${door}><div class="t"><b>${name}</b><span>${line}</span></div><div style="display:flex;flex-direction:column;align-items:center;gap:4px;flex:none;min-width:56px">${control}${a(st(on ? 'Running' : 'Off', on ? 'ok' : 'q'), `id="${word}"`)}</div></div>`, { s: on ? 'open' : 'done' });
};

// ───────── ⚙ Card forms ─────────
const formBody = (p, fresh) => `${K.input({ id: `${p}-title`, label: 'Title', value: fresh ? '' : 'Catering details', placeholder: 'Name this form', required: true })}
${grp(
  'Questions',
  `${K.count(`${p}-q`)}`,
  `${K.list(
    `${p}-q`,
    fresh ? [] : [xRow('How many guests will eat?', 'Number · Required', 'Question removed'), xRow('Any allergies or food we should avoid?', 'Long answer · Required', 'Question removed'), xRow('Buffet, plated or family style?', 'One choice', 'Question removed'), xRow('What time should the food be ready?', 'Short answer', 'Question removed')],
    { emptyWord: 'Nothing yet. Add a question below.' },
  )}${addRow(`${p}-q`, `${P}-q-tpl`, 'What do you want to ask?', 'Add question')}`,
)}
${grp('Link to service card', 'pick as many', `<div class="card rows">${CARDS.map((c) => K.sw({ label: c.n, on: !fresh && c.i < 2 })).join('')}</div>
<div class="q">A form on a card shows only for clients who asked about that card, and is sent by itself when they book. A form on no card is a chat form: no price, for every client. They answer in their event.</div>`)}`;
const formPanel = (id, title, fresh) => ({
  id,
  kind: 'sheet',
  tab: TAB,
  title,
  body: formBody(fresh ? `${P}-fn` : `${P}-fe`, fresh),
  footer: a(btn('Save to library', { icon: 'check', rank: 'main', cls: 'cta' }), K.submit(), K.toast('Form saved to your library', { then: 'close' })),
});

// ───────── ⚙ Payment plans (percents and days only: the pesos come from each card's price) ─────────
const READY_MADE = [
  ['half', 'Half now, half before', 'Half to book · half 7 days before'],
  ['full', 'Full upfront', 'Full when they book'],
  ['monthly', 'First payment, then monthly', 'A first payment, then one part each month'],
];

// ───────── ⚙ Trade requests (what the shop asked Setnayan to add, and what Setnayan did with it) ─────────
const REQUESTS = [
  { n: 1, name: 'Grazing table', date: 'Dec 2', status: 'Waiting', tone: 'warn', s: 'waiting', filed: 'Catering &amp; cake › Catering', note: 'Cheese, fruit and cold cuts laid out on one long table.', cards: '0 cards' },
  { n: 2, name: 'Kakanin station', date: 'Nov 18', status: 'Moved to “Stations”', tone: 'ok', s: 'decided', filed: 'Catering &amp; cake › Stations', note: 'Rice cakes served from a manned table.', cards: '1 card · now under <b>Catering &amp; cake › Stations</b>', reply: 'We already have Stations for food served from a manned table. Your card moved there and stays online.', under: 3 },
  { n: 3, name: 'Food tasting day', date: 'Nov 5', status: 'Not added', tone: 'bad', s: 'decided', filed: 'Catering &amp; cake › Catering', note: '', cards: '0 cards', reply: 'A tasting is part of a catering card, not a service of its own. Add it as a line under What’s included.' },
];
const requestRow = (r) => K.item(a(row({ t: r.name, s: `${r.filed.split(' › ')[1]} · ${r.date}`, e: st(r.status, r.tone), chev: true }), K.open(`${P}-request-${r.n}`)), { s: r.s });
const requestPanel = (r) => ({
  id: `${P}-request-${r.n}`,
  kind: 'sheet',
  tab: TAB,
  title: 'Your request',
  body: `<div class="card pad"><div class="q">${r.date}</div><div class="h2">${r.name}</div><div>${st(r.status, r.tone)}</div></div>
<div class="lab">Your request</div>
<div class="card pad"><div class="kv"><span>Filed under</span><b>${r.filed}</b></div>${r.note ? `<div class="kv"><span>Your note</span><span>${r.note}</span></div>` : ''}<div class="kv"><span>Your cards</span><span>${r.cards}</span></div>
${r.reply ? `<div style="padding-top:8px"><b>Note from Setnayan</b><div>${r.reply}</div></div>` : `<div class="q" style="padding-top:8px">We review every request. Nothing to do on your side.</div>`}</div>
${r.under !== undefined ? `<div class="lab">Cards under it</div>${rows(a(row({ t: CARDS[r.under].n, s: r.filed, e: st('Offline', 'q'), chev: true }), K.open(CARDS[r.under].id)))}` : ''}
${
  r.s === 'waiting'
    ? `<div class="card rows">${stack('Put a card under it', 'Until we decide, it shows under this category', `<div class="rowf">${K.select({ id: `${P}-rq${r.n}-card`, options: ['Merienda table', 'Lechon carving station'] })}${a(btn('Put it here', { icon: 'check' }), hint('Your card now shows under Catering & cake › Catering'))}</div>`)}</div>`
    : ''
}
<div class="rowf" style="flex-wrap:wrap">${
    r.s === 'waiting'
      ? a(btn('Make a card now', { icon: 'plus', rank: 'main' }), K.open(`${P}-new`))
      : r.status === 'Not added'
        ? `${a(btn('Pick the service that fits', { icon: 'search', rank: 'main' }), K.open(`${P}-new`))}${a(btn('Request a different name', { icon: 'pen-line' }), K.open(`${P}-request-new`))}`
        : ''
  }${a(btn('See your cards', { icon: 'layers' }), K.go(`sup:${TAB}`))}</div>`,
});

// ───────── ⚙ Tools: what each service brings to an event, and the special tools ─────────
const included = (...names) => rows(...names.map(([t, s]) => row({ t, s, e: st('Included', 'ok') })));
const lockPanel = ({ id, title, problem, does, word }) => ({
  id,
  kind: 'sheet',
  tab: TAB,
  title,
  body: `<div class="rowf">${ic('lock')}<b class="h3">Locked</b></div>
<div><div class="lab">The problem</div><div>${problem}</div></div>
<div><div class="lab">What it does</div><div>${does}</div></div>
<div class="ph photo" style="height:130px;flex:none"><span class="pl">Preview</span></div>
<div class="card pad"><div class="kv"><span>Price</span><b>${K.price()}</b></div><div class="q">Read from the live price table. It works while your shop is on a paid plan: you are on ${SHOP.plan}.</div></div>`,
  footer: a(btn(word, { icon: 'lock-open', rank: 'main', cls: 'cta' }), hint('This would open checkout')),
});

const gearRow = (icon, t, door, s = '') => a(row({ t, s, lead: ic(icon), chev: true }), K.open(door));
const fromCard = { n: 'Catering', kind: 'Catering', basis: 'Per guest', price: 420, min: 50, max: 200, photos: 0, inc: ['Kakanin, pancit and sandwiches', 'Hot chocolate and iced tea', 'One attendant'] };
const emptyCard = { n: '', kind: 'Catering', basis: 'Per guest', price: '', photos: 0, inc: [] };
const live = SHOP.clients.filter((c) => c.s !== 'Done');

export const panels = [
  // ── ⚙ at the right end of the title (frame cards-gear): seven doors, nothing saves here
  {
    id: `${P}-gear`,
    kind: 'sheet',
    tab: TAB,
    title: 'Service cards',
    body: rows(
      gearRow('package', 'Bundles', `${P}-bundles`),
      gearRow('ticket-percent', 'Offers', `${P}-offers`),
      gearRow('layout-template', 'Card forms', `${P}-forms`),
      gearRow('credit-card', 'Payment plans', `${P}-plans`),
      gearRow('list-tree', 'Categories', `${P}-categories`),
      gearRow('handshake', 'Trade requests', `${P}-requests`),
      gearRow('wrench', 'Tools', `${P}-tools`, 'What each service brings to an event'),
    ),
  },
  // ── a card, opened: the one maker
  ...CARDS.map(makerPanel),
  {
    id: `${P}-new`,
    kind: 'rise',
    tab: TAB,
    title: 'Add a service card',
    sub: 'One form for every service',
    body: makerBody(`${P}-n`, emptyCard, 'new'),
    footer: twoBtns(cancel, addCard(`${P}-n`)),
  },
  {
    id: `${P}-new-kind`,
    kind: 'rise',
    tab: TAB,
    title: 'Catering',
    sub: 'New service card',
    body: makerBody(`${P}-k`, fromCard, 'from'),
    footer: twoBtns(cancel, addCard(`${P}-k`)),
  },
  // ── Share to a client event (the maker's share button)
  {
    id: `${P}-share`,
    kind: 'sheet',
    tab: TAB,
    title: 'Share to a client event',
    body: `<div class="card rows">${frow('Card', 'Only an online card can be shared', K.select({ id: `${P}-share-card`, options: CARDS.filter((c) => c.s === 'Online').map((c) => c.n) }))}</div>
<div class="q">Posts the card into their chat. They get a notice.</div>
${K.search(`${P}-share-list`, 'Search a client, event or date')}
${K.list(
  `${P}-share-list`,
  live.map((c) => K.item(row({ t: c.n, s: `${c.type} · ${c.date}`, e: a(btn('Post', { icon: 'send' }), hint(`Posted in ${c.n.replace(/&amp;/g, '&')}’s chat`, 'close')) }))),
  { emptyWord: 'No client event matches. Try a name or a date.' },
)}`,
  },
  // ── Specialties (the per-category fields), from the maker's More settings
  {
    id: `${P}-attributes`,
    kind: 'sheet',
    tab: TAB,
    title: 'Attributes',
    body: `<div class="q">Fields couples use to find suppliers like you. Each service you offer has its own set.</div>
<div class="rowf"><span class="lab" style="flex:1">Catering</span>${st('Listing-ready', 'ok')}</div>
<div class="card rows">${frow('Service style', '', K.select({ id: `${P}-at-style`, options: ['Buffet', 'Plated', 'Family style', 'Cocktail'] }))}
${K.sw({ label: 'Filipino cuisine', on: true })}${K.sw({ label: 'Chinese cuisine' })}${K.sw({ label: 'International cuisine', on: true })}
${K.sw({ label: 'Halal kitchen' })}${K.sw({ label: 'Tasting before booking', on: true })}</div>
<div class="rowf"><span class="lab" style="flex:1">Stations</span>${st('Visibility gate not met', 'warn')}</div>
<div class="card rows">${frow('What the station serves', 'Needed before this service is listed', a(K.input({ id: `${P}-at-serves`, placeholder: 'Lechon, pasta, taho' }), 'style="width:150px"'))}
${K.sw({ label: 'Cooked in front of guests', on: true })}</div>
<div class="card rows">${frow('Add another service', 'Its fields open here', K.select({ id: `${P}-at-add`, options: ['Cake', 'Crew Meals'] }))}<div class="frow"><div class="l"></div>${a(btn('Add service', { icon: 'plus' }), hint('Service added. Fill its fields, then save.'))}</div></div>`,
    footer: a(btn('Save attributes', { icon: 'check', rank: 'main', cls: 'cta' }), K.toast('Saved attributes for Catering.', { then: 'close' })),
  },
  // ── Their work: albums from the events the cards were booked for
  {
    id: `${P}-their-work`,
    kind: 'sheet',
    tab: TAB,
    title: 'Their work',
    body: `<div class="q">Photos from every event your cards were booked for. Albums arrive on their own: the photos the couple showed, and your Papic album 7 days after the guests are told.</div>
<div class="card pad col-g"><div><div class="h3">Dela Cruz family · Birthday</div><div class="q">Sat, Nov 28, 2026 · 24 photos</div></div>
<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:3px">${[0, 1, 2].map(() => `<div class="ph photo" style="aspect-ratio:1"></div>`).join('')}<div class="ph" style="aspect-ratio:1;display:grid;place-items:center"><b>+21</b></div></div>
<div class="rowf" ${K.open(CARDS[0].id)} style="justify-content:space-between"><span style="display:flex;flex-direction:column"><span>Booked on</span><span class="q">${CARDS[0].n}</span></span>${ic('chevron-right', 18)}</div></div>
<div class="card pad col-g"><div><div class="h3">Their own uploads</div><div class="q">6 photos · the supplier’s own, not from an event</div></div>
<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:3px">${[0, 1, 2].map(() => `<div class="ph photo" style="aspect-ratio:1"></div>`).join('')}<div class="ph" style="aspect-ratio:1;display:grid;place-items:center"><b>+3</b></div></div>
<div class="q">From ${CARDS[0].n} · ${CARDS[1].n}</div></div>`,
  },
  // ── ⚙ Bundles
  {
    id: `${P}-bundles`,
    kind: 'sheet',
    tab: TAB,
    title: 'Bundles',
    body: `<div class="q">Several of your cards as one price. A bundle is two or more of your service cards.</div>
<div class="lab">Your bundles · ${K.count(`${P}-bundle-list`)}</div>
${K.list(
  `${P}-bundle-list`,
  [K.item(a(row({ t: 'Fiesta bundle', s: `${CARDS[0].n} + ${CARDS[3].n}`, e: st('Online', 'ok'), chev: true }), K.open(`${P}-bundle`)))],
  { emptyWord: 'No bundles yet. Build one and it appears on your page for couples.' },
)}`,
    footer: a(btn('New bundle', { icon: 'plus', rank: 'main', cls: 'cta' }), K.open(`${P}-bundle-new`)),
  },
  bundlePanel(`${P}-bundle`, 'Fiesta bundle', false),
  bundlePanel(`${P}-bundle-new`, 'New bundle', true),
  // ── ⚙ Offers
  {
    id: `${P}-offers`,
    kind: 'sheet',
    tab: TAB,
    title: 'Offers',
    body: `<div class="q">Couples get the single best offer they qualify for. Booked couples and sent quotes keep the offer they got.</div>
${K.search(`${P}-offer-list`, 'Search offers')}
<div class="lab">${K.count(`${P}-offer-list`, 'open')} running · ${K.count(`${P}-offer-list`)} in all</div>
${K.list(
  `${P}-offer-list`,
  [
    offerRow(1, 'Early bird · 10% off', 'Books 6 months ahead or more · All cards · until Mar 31, 2027', true, K.open(`${P}-offer`)),
    offerRow(2, 'First 5 couples · free dessert table', 'The first 5 couples · Filipino buffet · 2 of 5 left', true, K.open(`${P}-offer`)),
    offerRow(3, 'Rainy months · lower first payment', 'Event date in a season · Jun 1 to Aug 31, 2027', false, K.open(`${P}-offer`)),
  ],
  { emptyWord: 'No offer matches that search.' },
)}`,
    footer: a(btn('New offer', { icon: 'plus', rank: 'main', cls: 'cta' }), K.open(`${P}-offer-new`)),
  },
  offerPanel(`${P}-offer`, 'About this offer', false),
  offerPanel(`${P}-offer-new`, 'New offer', true),
  // ── ⚙ Card forms
  {
    id: `${P}-forms`,
    kind: 'sheet',
    tab: TAB,
    title: 'Card forms',
    body: `<div class="q">The questions a client answers. Their answers open with the event, once the booking fee is settled.</div>
<div class="lab">Your forms · saved to your library · ${K.count(`${P}-form-list`)}</div>
${K.list(
  `${P}-form-list`,
  [
    K.item(a(row({ t: 'Catering details', s: `4 questions · ${CARDS[0].n}, ${CARDS[1].n}`, e: st('Sends on booking', 'ok'), chev: true }), K.open(`${P}-form`))),
    K.item(row({ t: 'Venue access', s: '3 questions · chat form · no price', e: a(ib('x'), K.remove('Form deleted'), label('Delete Venue access')) })),
  ],
  { emptyWord: 'No forms yet. Make your first with New form.' },
)}`,
    footer: a(btn('New form', { icon: 'plus', rank: 'main', cls: 'cta' }), K.open(`${P}-form-new`)),
  },
  formPanel(`${P}-form`, 'Edit form', false),
  formPanel(`${P}-form-new`, 'New form', true),
  // ── ⚙ Payment plans
  {
    id: `${P}-plans`,
    kind: 'sheet',
    tab: TAB,
    title: 'Payment plans',
    body: `<div class="q">Ready-made ways to split a payment. Percents and days only: the pesos come from each card’s own price. Nothing changes on a card until you pick the plan there.</div>
<div class="lab">Your plans</div>
<div class="card rows">${a(row({ t: 'Reserve with 20%', s: '20% to book · rest 7 days before', e: st('On 3 cards', 'q'), chev: true }), K.open(`${P}-plan`))}${READY_MADE.map(([k, t, s]) => K.step(`${P}-rm-${k}`, 2, row({ t, s, e: st('Yours', 'ok') }))).join('')}</div>
<div class="lab">Ready-made</div>
<div class="card rows">${READY_MADE.map(([k, t, s]) => K.step(`${P}-rm-${k}`, 1, row({ t, s, e: a(btn('Add', { icon: 'plus' }), K.next(`${P}-rm-${k}`, 2), hint(`“${t}” is in your plans`)) }))).join('')}<div class="frow q">Every ready-made plan is included. Add one, then change its percents to make it yours.</div></div>`,
  },
  {
    id: `${P}-plan`,
    kind: 'sheet',
    tab: TAB,
    title: 'Reserve with 20%',
    body: `${K.input({ id: `${P}-pl-name`, label: 'Plan name', value: 'Reserve with 20%', placeholder: 'My 3-step plan', required: true })}
<div class="lab">Payments</div>
<div class="card rows">${frow('Reservation fee', 'Due after booking is locked', num(`${P}-pl-first`, 20, '%', 72))}
${frow('Final balance', 'The rest of the price', num(`${P}-pl-rest`, 80, '%', 72))}
${stack('When the final balance is due', '', K.select({ id: `${P}-pl-anchor`, options: ['Before the event', 'After booking is locked', 'No fixed due date'] }))}
${frow('Days', 'Before the event', num(`${P}-pl-days`, 7, 'days', 72))}</div>
<div class="q">A number here is a percent of the card’s price. The parts add up to 100%.</div>
<div class="lab">No-show protection (reservation terms)</div>
<div class="card rows">${K.sw({ label: 'First payment is non-refundable', on: true })}${K.sw({ label: 'A no-show forfeits the first payment', on: true })}</div>
<div class="card rows">${stack('Use on', 'Saving changes the plan on every card that uses it', K.select({ id: `${P}-pl-use`, options: ['All 3 cards', 'Just the cards I pick'] }))}</div>`,
    footer: a(btn('Save plan', { icon: 'check', rank: 'main', cls: 'cta' }), K.submit(), K.toast('Plan saved. It changed on 3 cards.', { then: 'close' })),
  },
  // ── ⚙ Categories (what the shop serves, and who for)
  {
    id: `${P}-categories`,
    kind: 'sheet',
    tab: TAB,
    title: 'Categories',
    body: `<div class="q">Your coverage: the categories couples find you under. Switch on what you serve.</div>
${K.search(`${P}-cov`, 'Search categories')}
${K.list(
  `${P}-cov`,
  [
    ['Catering', 'Catering &amp; cake · 3 cards', true],
    ['Stations', 'Catering &amp; cake · 1 card', true],
    ['Cake', 'Catering &amp; cake', false],
    ['Crew Meals', 'Catering &amp; cake', false],
    ['Mobile bar', 'Drinks', false],
    ['Coffee cart', 'Drinks', false],
  ].map(([l, sub, on]) => K.item(K.sw({ label: l, sub, on }))),
  { emptyWord: 'No category matches. Tell us what you do, below.' },
)}
${rows(
  a(row({ t: 'Who do you serve this for?', s: 'Event types and faiths', chev: true }), K.open(`${P}-serve`)),
  a(row({ t: 'Can’t find what you do?', s: 'Tell us what you do', chev: true }), K.open(`${P}-request-new`)),
)}`,
    footer: a(btn('Save categories', { icon: 'check', rank: 'main', cls: 'cta' }), K.toast('Categories saved', { then: 'close' })),
  },
  {
    id: `${P}-serve`,
    kind: 'sheet',
    tab: TAB,
    title: 'Who do you serve this for?',
    body: `<div class="lab">Event types you cater · couples planning these find you</div>
<div class="card rows">${[['Wedding', true], ['Debut', true], ['Birthday', true], ['Baptism', true], ['Corporate', false]].map(([l, on]) => K.sw({ label: l, on })).join('')}</div>
<div class="q">Only the events this category can serve are shown.</div>
<div class="lab">Faiths you serve · leave all off = welcome every faith</div>
<div class="card rows">${['Catholic', 'Christian', 'Muslim', 'Iglesia ni Cristo'].map((l) => K.sw({ label: l })).join('')}</div>`,
    footer: a(btn('Save who you serve', { icon: 'check', rank: 'main', cls: 'cta' }), K.toast('Saved', { then: 'close' })),
  },
  // ── ⚙ Trade requests
  {
    id: `${P}-requests`,
    kind: 'sheet',
    tab: TAB,
    title: 'Your requests',
    body: `<div class="q">What you asked us to add, and what we did with it. Your cards move by themselves when we decide.</div>
<div class="card pad rowf" ${K.open(`${P}-request-2`)} style="align-items:flex-start">${ic('check')}<div style="flex:1;min-width:0"><b>We decided on “Kakanin station”</b><div class="q">Moved to a service we have. Your 1 card now shows under Catering &amp; cake › Stations. Tap to see the note.</div></div>${ic('chevron-right', 18)}</div>
<div class="lab">Waiting · ${K.count(`${P}-rq-wait`)}</div>
${K.list(`${P}-rq-wait`, REQUESTS.filter((r) => r.s === 'waiting').map(requestRow), { emptyWord: 'Nothing is waiting.' })}
<div class="lab">Decided · ${K.count(`${P}-rq-done`)}</div>
${K.list(`${P}-rq-done`, REQUESTS.filter((r) => r.s === 'decided').map(requestRow), { emptyWord: 'Nothing decided yet.' })}`,
    footer: a(btn('Request another service', { icon: 'plus', rank: 'main', cls: 'cta' }), K.open(`${P}-request-new`)),
  },
  ...REQUESTS.map(requestPanel),
  {
    id: `${P}-request-new`,
    kind: 'sheet',
    tab: TAB,
    title: 'Tell us what you do',
    body: `${K.input({ id: `${P}-rn-name`, label: 'Service name', placeholder: 'The words a couple would search', required: true })}
<div class="q">2–80 characters.</div>
<div class="card rows">${frow('Where does it belong?', 'Tap to change', K.select({ id: `${P}-rn-cat`, options: ['Catering & cake', 'Drinks', 'Others'] }))}</div>
${K.area({ id: `${P}-rn-note`, label: 'What is it? (optional)', placeholder: 'A sentence so we place it right.' })}
<div><div class="lab">Then</div><div class="q">We add your service, move it to one we have, or keep it for your shop. Your cards move with it. You can make a card right away: it stays online while we decide.</div></div>`,
    footer: a(btn('Send request', { icon: 'send', rank: 'main', cls: 'cta' }), K.submit(), K.toast('You’re in. Your request is with us.', { then: 'close' })),
  },
  // ── ⚙ Tools
  {
    id: `${P}-tools`,
    kind: 'sheet',
    tab: TAB,
    title: 'Tools',
    body: `<div class="q">What each service brings to an event. They open inside a client’s event, on the day.</div>
<div class="card rows">${frow('Service', 'Only the services you have online', K.select({ id: `${P}-tool-svc`, options: ['Catering', 'Stations'], views: `${P}-tool-svc` }))}</div>
${views(
  `${P}-tool-svc`,
  {
    Catering: included(['Headcount', 'Who is coming, from the RSVPs'], ['Dietary &amp; allergies', 'Guest by guest'], ['Tables &amp; seating', 'The couple’s plan, with each table’s count'], ['Serving times', 'The day’s live timeline'], ['Scanner', 'Each guest: ordered, then received']),
    Stations: included(['Headcount', 'Who is coming, from the RSVPs'], ['Dietary &amp; allergies', 'Guest by guest'], ['Serving times', 'The day’s live timeline'], ['Queue counter', 'A count at your station'], ['Scanner', 'No limit on scans']),
  },
  'Catering',
)}
<div class="lab">Special tools</div>
${rows(
  a(row({ t: 'Production sheet', s: 'Per-part pax and your portion math', e: st('Open', 'ok'), chev: true }), K.open('sup-client'), hint('It opens inside a client’s event')),
  a(row({ t: '3D plan', s: 'Your set-up inside the couple’s 3D plan', lead: ic('lock'), chev: true }), K.open(`${P}-tool-3d`)),
  a(row({ t: 'Papic challenge', s: 'Photo games for the guests', lead: ic('lock'), chev: true }), K.open(`${P}-tool-papic`)),
)}`,
  },
  lockPanel({
    id: `${P}-tool-3d`,
    title: '3D plan',
    problem: 'A couple can’t picture where your buffet line and stations stand in their room, so the layout gets settled on the day.',
    does: 'Puts your set-up inside the couple’s 3D plan, in your chat and on your page, so the space is agreed before the event.',
    word: 'Get 3D plan',
  }),
  lockPanel({
    id: `${P}-tool-papic`,
    title: 'Papic challenge',
    problem: 'Guests take hundreds of photos, and few of them show your food or your set-up.',
    does: 'Photo games for the guests: you write the challenges, and their shots land in the event’s Memories.',
    word: 'Get Papic challenge',
  }),
];
