// Supplier batch: seven supplier screens that fold into Shop, Clients and Service cards, plus the open-shop closing step.
import { shell, sheet, rise, rows, row, btn, ib, st, slot, peso, empty, errorState, readFailed, ic } from '../house-lib.mjs';

// The three homes are approved and not redrawn: behind a sheet or a risen tool each is a short neutral list.
const shop = (overlay) =>
  shell({
    fam: 'sup',
    on: 'Shop',
    title: 'Shop',
    list: `<div class="card pad"><div class="h2">Lira Catering</div><div class="q">Caterer · Quezon City</div></div>`,
    overlay,
  });
const clients = (overlay) =>
  shell({
    fam: 'sup',
    on: 'Clients',
    title: 'Clients',
    list: rows(row({ t: 'Carmina &amp; Paolo', s: 'Wedding · Wedding buffet', e: st('Booked', 'ok') })),
    overlay,
  });
const cards = (overlay) =>
  shell({
    fam: 'sup',
    on: 'Service cards',
    title: 'Service cards',
    list: rows(row({ t: 'Wedding buffet', s: `From ${peso('the card’s own price')}`, e: st('Online', 'ok') })),
    overlay,
  });

// Small pieces used by more than one frame.
const down = ic('chevron-down', 16);
const kv = (k, v) => `<div class="kv"><span>${k}</span><span style="display:inline-flex;align-items:center;gap:4px;white-space:nowrap;flex:none">${v}</span></div>`;
/** The same pair when both sides are words that may wrap. */
const kvw = (k, v) => `<div class="kv"><span>${k}</span><span style="text-align:right">${v}</span></div>`;
const grp = (label, aside, inner) =>
  `<div class="card pad" style="padding:12px 14px">${label ? `<div class="rowf" style="padding-bottom:4px"><span class="lab">${label}</span><span class="sp"></span><span class="q">${aside || ''}</span></div>` : ''}${inner}</div>`;
const end = (...x) => `<span style="display:inline-flex;align-items:center;gap:8px">${x.join('')}</span>`;
/** A fold row: closed (a row with ▾) or open (the row, then its body). */
const foldRow = (t, s, aside = '', body = '') =>
  body
    ? `<div>${row({ t, s, e: end(aside, ic('chevron-up', 16)) })}<div class="fold-b">${body}</div></div>`
    : row({ t, s, e: end(aside, down) });
const two = (...b) => `<div class="rowf">${b.join('')}</div>`;

// ───────── 1 · Your details (Shop › sheet) ─────────
const detailsSheet = ({ failed = false } = {}) =>
  shop(sheet({
    title: 'Your details',
    body: `<div><div>${
      failed
        ? '<b>Your steps could not be counted just now</b>'
        : `<b>${slot('n of n done', 'shopSetupView · Today’s own six steps')}</b> · left: Send your documents · Download your QR`
    }</div>${failed ? '' : '<div class="prog" style="margin-top:8px"><i style="width:66%"></i></div>'}</div>
${rows(
  foldRow('Name and logo', 'Lira Catering', st('Done', 'ok')),
  foldRow('What you do', 'Catering', st('Done', 'ok')),
  foldRow('Where you work', 'Quezon City', st('Done', 'ok')),
  foldRow('Contact', '0917 555 0142 · lira@example.com', st('Done', 'ok')),
  row({ t: 'About', s: 'One paragraph on your page', e: st('Optional'), chev: true }),
  foldRow('Deep Search', 'Not run yet'),
  failed
    ? foldRow('How clients pay you', 'Could not be read just now', readFailed('Not read'))
    : foldRow('How clients pay you', 'Add GCash or a bank', st('Not yet', 'warn')),
  foldRow('Something wrong?', 'Ask us to correct it'),
)}
<div class="card pad" style="padding:8px 14px">${kv('Verified', st('Not yet', 'warn'))}${kv('Documents in', slot('n of n', 'the required papers'))}</div>`,
    footer: btn('Add what is left', { rank: 'main', cls: 'cta', icon: 'plus' }),
  }));

// ───────── 2 · Your page (Shop › risen editor) ─────────
const pageEditor = ({ failed = false } = {}) =>
  shop(rise({
    title: 'Your page',
    body: `<div style="height:4px"></div>
${failed ? `<div class="card pad">${readFailed()}<div class="q" style="margin-top:6px">We couldn’t load your plan right now — not the same as Free. Nothing here asks for a plan until it loads.</div></div>` : ''}
<div class="card" style="overflow:hidden"><div class="ph photo" style="height:92px;border-radius:0"><span class="pl">Cover photo</span></div>
<div style="padding:10px 14px"><div class="h3">Lira Catering</div><div class="rowf"><span class="q">${failed ? 'Caterer' : `${slot('rating ★ · n reviews', 'shopRatingOf · readShopReviewTotals')} · Caterer`}</span><span class="sp"></span>${st('Couples can see it', 'ok')}</div></div></div>
${failed ? '' : `<div><b>${slot('n changes', 'the draft on this device')}</b> · Look — not on your page until you Apply</div>`}
<div class="lab">Tap a part to change it</div>
${rows(
  foldRow('Cover photo', 'Automatic — your first photo'),
  foldRow('Services shown first', slot('n of n picked', 'the page draft')),
  foldRow('Photos and videos', slot('n photos · n videos', 'your collections'), st('Shown', 'ok')),
  failed
    ? foldRow('Reviews and stories', 'Could not be read just now', readFailed('Not read'))
    : foldRow('Reviews and stories', slot('rating ★ · n reviews', 'shopRatingOf')),
  foldRow('Look', 'Champagne'),
  foldRow('Your web address', 'setnayan.com/lira-catering'),
  foldRow('What each plan adds', 'Free · Plus ◆ · Pro ◆'),
)}`,
    footer: two(btn('View my page', { icon: 'eye' }), '<span class="sp"></span>', btn('Apply', { icon: 'check', rank: 'main' })),
  }));

// ───────── 3 · Their mood board (Clients › sheet, a part alone) ─────────
const boardHead = `<div><div class="q">Their event · Carmina &amp; Paolo · Sat, Mar 13, 2027 · Tagaytay</div><div style="margin-top:4px">You can add photos to Cake.</div><div class="q" style="margin-top:4px">Garden romance · Last updated by the couple Nov 28, 2026</div></div>`;
const dot = (name) =>
  `<span style="display:flex;flex-direction:column;align-items:center;gap:4px;flex:1;min-width:0"><span class="ph" style="width:36px;height:36px;border-radius:999px"></span><span class="q" style="font-size:11px">${name}</span></span>`;
const mainFive = `<div class="card pad" style="padding:12px 14px"><div class="lab">Your main palette</div><div class="rowf" style="padding-top:8px;align-items:flex-start">${['Dominant', 'Supporting', 'Accent', 'Neutral', 'Accent 2'].map(dot).join('')}</div></div>`;
const moodBoard = () =>
  clients(sheet({
    title: 'Mood board',
    body: `${boardHead}
<div class="card pad" style="padding:12px 14px"><div class="lab">Sign-off</div><div class="rowf" style="padding-top:6px"><div style="flex:1;min-width:0"><b>Backdrop</b><div class="q">${slot('n hours left to answer', 'lockRequestFuseLabel')}</div></div></div>
<div class="rowf" style="padding-top:8px">${btn('I’ll build this', { icon: 'check', rank: 'main' })}${btn('Not as designed', { icon: 'x' })}</div></div>
${mainFive}
${rows(
  foldRow('Cake — yours to add to', 'Follows Neutral', '', `<div class="rowf"><span class="q" style="flex:1">No photos yet</span>${btn('Suggest a photo', { icon: 'plus' })}</div>`),
  foldRow('Flowers — for their florist', 'Bouquets · Centrepieces · Accents', st('Look only')),
  foldRow('The room — for their stylist', 'Stage · Ceiling · Walls and more', st('Look only')),
  foldRow('Palette', 'Bride · Groom · Wedding Party (all) · Plain guests'),
  foldRow('Reception design', 'Ceiling, backdrop, stage, tables, entrance'),
  foldRow('More inspirations', slot('n photos', 'get_vendor_mood_board')),
)}`,
  }));
const moodBoardEmpty = () =>
  clients(sheet({
    title: 'Mood board',
    auto: true,
    body: `<div class="q">Their event · Carmina &amp; Paolo · Sat, Mar 13, 2027 · Tagaytay</div>${empty({ fact: 'The couple hasn’t set their mood board yet', line: 'Check back once they’ve saved their palette.' })}`,
  }));
const moodBoardFailed = () =>
  clients(sheet({
    title: 'Mood board',
    auto: true,
    body: `<div class="card pad">${readFailed()}<div class="q" style="margin-top:6px">We couldn’t load their mood board right now.</div></div>`,
  }));

// ───────── 4 + 6 · The one card maker (Service cards › risen tool) ─────────
const tile = (label = '') => `<span class="ph" style="width:60px;height:60px;flex:none">${label ? `<span class="pl" style="left:6px;bottom:5px">${label}</span>` : ''}</span>`;
const addTile = `<span style="width:60px;height:60px;flex:none;display:grid;place-items:center;border:1px dashed var(--line);border-radius:var(--r-md);color:var(--ink3)">${ic('plus')}</span>`;
const inc = (t) => `<div class="kv"><span style="color:var(--ink)">${t}</span><span></span></div>`;
const makerBody = ({ edit }) => `<div style="height:4px"></div>
${edit ? '' : `<div class="q">${slot('n more after this', 'cardQueueLine')}: Mobile bar, Grazing table</div>`}
${rows(row({ t: 'See it as couples do', e: 'updates as you type', chev: true }))}
${grp('', '', `${kv(`Services<br>${slot('Group › Category', 'the live taxonomy')}`, `<b>Catering</b> ${ic('info', 16)}`)}${kv('Name', `${edit ? 'Wedding buffet' : 'Catering'} ${ic('pencil', 14)}`)}`)}
${grp('Photos', slot('n of n', 'cardPhotoLimit'), `<div class="rowf" style="padding:6px 0 8px">${edit ? `${tile('Primary')}${tile()}${tile()}` : ''}${addTile}${edit ? '' : '<span class="q">Add a photo</span>'}</div>${kv('Clip', 'None yet')}`)}
<div>${edit ? st('Ready · couples will see it', 'ok') : st('Hidden until: a cover photo · a price · what’s included', 'warn')}</div>
${grp('Price', 'shown as “from”', `${kv('How the price works', `Per guest ${down}`)}${kv('Price, per guest', edit ? peso('the card’s own price') : 'Add')}${kv('Minimum guests', edit ? slot('n guests', 'the card') : 'None')}${kv('Max guests', edit ? slot('n guests', 'the card') : 'No limit')}`)}
${grp('What’s included', edit ? slot('n lines', 'the card') : 'at least one line', `${edit ? `${inc('Buffet for all guests')}${inc('Service staff in uniform')}${inc('Tables and linens')}` : ''}${`<div class="kv"><span style="display:inline-flex;align-items:center;gap:6px;color:var(--ink)">${ic('plus', 14)}Add a line</span><span></span></div>`}${edit ? '' : kv('Options on each line', 'None yet')}<div class="q" style="padding-top:6px">Need your own form? <u>Tell us what you need</u></div>`)}
${grp('How clients book', '', `${kv('Availability', `One booking a day ${down}`)}${kv('How many events a day can this service take?', slot('n a day', 'the card'))}${kv('Schedule', `Its own schedule ${down}`)}${kv('Exact time slots', 'None')}${kv('Book ahead · recommended, never blocks', slot('n months', 'the card'))}${kv('Last-minute · ends, surcharge', slot('n mo · n %', 'the card'))}`)}
${rows(foldRow('More settings', edit ? 'Filled for a caterer' : 'Discounts · crew · payment · who it’s for'))}`;
const makerFooter = ({ edit }) => two(btn('Cancel', { icon: 'x' }), '<span class="sp"></span>', btn(edit ? 'Save card' : 'Create', { icon: 'check', rank: 'main' }));
const maker = (o) => cards(rise({ title: o.edit ? 'Wedding buffet' : 'Catering', body: makerBody(o), footer: makerFooter(o) }));

const sw = (on) => `<span class="sw2${on ? ' on' : ''}"></span>`;
const makerMore = () =>
  cards(rise({
    title: 'Wedding buffet',
    body: `<div style="height:4px"></div>
${rows(row({ t: 'More settings', s: 'Filled for a caterer', e: ic('chevron-up', 16) }))}
${grp('', '', `${kv('Specialties', 'Add')}${kv('Extras', 'Add')}${kv('Gift', `None ${down}`)}${kv('Discounts', 'None yet')}${kv('Shop offers', 'See')}${kv('What’s included · details', 'All included')}`)}
${grp('Crew and transport', '', `${kv('Crew size', slot('n people', 'the card'))}${kv('Crew meal', `Not included ${down}`)}${kv('Transport', `Not included ${down}`)}`)}
${grp('About this card', 'optional', `${kv('Description', 'Add')}${kv('Video link', 'Add')}`)}
${grp('Payment schedule', '', `<div class="q">How couples pay · first payment · no-show terms</div>`)}
${grp('Who it is for', '', `${kv('Coverage', `Catering ${down}`)}${kv('Events and faiths', 'Choose')}${kv('Branch', `Main ${down}`)}${kv('Comes with', 'No other card yet')}`)}
${grp('', '', `${kv('Record · collected', 'Read-only')}${kv('Portfolio · collected', 'Read-only')}`)}
${grp('Live · delete · copy', '', `<div class="rowf" style="padding:6px 0"><div style="flex:1;min-width:0">Couples can see it<div class="q">Hidden cards keep their bookings</div></div>${sw(true)}</div>${kv('<span style="color:var(--ink)">Start another from this</span>', ic('chevron-right', 16))}${kv('<span style="color:var(--ink)">Copy to another branch</span>', ic('chevron-right', 16))}${kvw('<span style="color:var(--danger)">Delete</span>', 'Booked before = hides instead')}`)}`,
    footer: makerFooter({ edit: true }),
  }));
const makerFailed = () =>
  cards(rise({
    title: 'Your service',
    body: `<div style="height:8px"></div>${errorState({ broke: 'We couldn’t read this service card just now.', kept: 'The card is still there — nothing was changed.' })}`,
  }));

// ───────── 5 · Invite shops you trust (open a shop, closing step) ─────────
const stepHead = `<div class="rowf" style="height:56px;padding:0 8px;flex:none">${ib('x')}<span class="sp"></span></div>`;
const stepTitle = `<div class="lab" style="letter-spacing:.18em">SETNAYAN</div><h2>Invite shops you trust</h2><div class="q">Your own invite QR. A shop that scans it joins as your trusted partner.</div>`;
const inviteStep = () =>
  `<div class="col"><div class="band">${stepHead}<div style="padding:8px 20px 16px;display:flex;flex-direction:column;gap:8px">${stepTitle}</div></div><div class="step">
<div class="card pad" style="display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center">
<div class="ph" style="width:168px;height:168px;display:grid;place-items:center">${ic('qr-code', 112)}</div>
<div class="h3">Lira Catering</div><div class="q">Only invite those you trust.</div>
<div class="q" style="font-size:12px">The phone’s own share opens, so the link comes from you. One link for every supplier you invite; it never runs out.</div>
<div class="rowf" style="padding-top:4px">${btn('Share', { icon: 'share', rank: 'main' })}${btn('Copy link', { icon: 'copy' })}${btn('Download', { icon: 'download' })}</div>
${btn('Write to NFC', { rank: 'link' })}</div>
</div><div class="cta-bar">${btn('Done', { icon: 'check', cls: 'cta' })}</div></div>`;
const inviteNoAddress = () =>
  `<div class="col"><div class="band">${stepHead}<div style="padding:8px 20px 16px;display:flex;flex-direction:column;gap:8px">${stepTitle}</div></div><div class="step">
<div class="card pad"><div class="h3">Your invite QR is ready once your shop name is approved.</div><div class="q" style="margin-top:6px">Only invite those you trust.</div></div>
</div><div class="cta-bar">${btn('Done', { icon: 'check', rank: 'main', cls: 'cta' })}</div></div>`;
const inviteFailed = () =>
  `<div class="col"><div class="band">${stepHead}<div style="padding:8px 20px 16px;display:flex;flex-direction:column;gap:8px">${stepTitle}</div></div><div class="step">
${errorState({ broke: 'Couldn’t make the code', kept: 'Nothing was issued. Try again in a moment.' })}
</div><div class="cta-bar">${btn('Done', { icon: 'check', cls: 'cta' })}</div></div>`;

// ───────── 7 · Deep Search (Shop › sheet) ─────────
const part = (label, inner) => `<div><div class="lab">${label}</div><div style="margin-top:4px">${inner}</div></div>`;
const result = `<div class="card pad" style="display:flex;flex-direction:column;gap:12px">
<div class="rowf"><span class="lab">What we learned</span><span class="sp"></span>${st('High confidence', 'ok')}</div>
${part('Business summary', 'A Quezon City caterer serving weddings and debuts, known for buffet service.')}
${part('Services we found', '<div class="chips"><span class="chip">Wedding buffet</span><span class="chip">Mobile bar</span></div>')}
${part('Prices we found', `${peso('as posted on the web')} <span class="q">Buffet, per guest · source</span>`)}
${part('Where you show up', 'Facebook — <u>open</u> <span class="q">· page with reviews</span>')}
${part('Things to double-check', 'An old phone number on a listing')}
<div class="q">This is a research snapshot from the open web — review it and copy anything accurate into your Shop profile. We never change your profile automatically. Kept ${slot('n days', 'DEEP_SEARCH_KEEP_DAYS')}, then deleted.</div>
<div>${btn('Share this search (PDF)', { icon: 'share' })}</div></div>`;
const deepSearch = () =>
  shop(sheet({
    title: 'Deep Search',
    body: `<div class="card pad" style="display:flex;flex-direction:column;gap:8px"><div class="h3 rowf">${ic('search', 16)}<span>Run a Deep Search</span></div>
<div class="q">Included in Plus, Pro and Ultra: ${slot('n searches', 'the admin’s monthly number')} each paid month. Unused searches don’t carry over.</div>
<div>${slot('n searches', 'loadDeepSearchOffer')} left this month, of ${slot('n searches', 'loadDeepSearchOffer')} your plan includes.<div class="q">New searches on ${slot('date', 'the allowance reset')}.</div></div>
<div>${btn('Run Deep Search', { icon: 'search', rank: 'main' })}</div></div>
<div class="lab">Your latest result</div>
${result}
<div class="lab">Search history</div>
${rows(
  row({ t: 'Nov 25, 2026, 2:10 PM', s: 'Included', e: end(st('Done', 'ok'), ic('share', 16)) }),
  row({ t: 'Oct 21, 2026, 9:40 AM', s: 'Included', e: st('Failed', 'bad') }),
)}`,
  }));
const finding = (t, s) => kvw(`<b style="color:var(--ink)">${t}</b>`, s);
const deepSearchLocked = () =>
  shop(sheet({
    title: 'Deep Search',
    auto: true,
    body: `<div class="card pad" style="display:flex;flex-direction:column;gap:8px"><div class="h3 rowf">${ic('search', 16)}<span>Run a Deep Search</span></div>
<div class="q">Included in Plus, Pro and Ultra.</div>
<div>${finding('Business summary', 'How the web describes you')}${finding('Services we found', 'Ready to become service cards')}${finding('Prices we found', 'Your rates as posted elsewhere')}${finding('Where you show up', 'Pages, listings and reviews')}${finding('Things to double-check', 'Old numbers, wrong addresses')}</div>
<div class="rowf">${ic('lock', 16)}<div style="flex:1;min-width:0">Included in Plus<div class="q">Every paid plan — Plus, Pro and Ultra — includes searches each month.</div></div></div></div>`,
    footer: btn('Upgrade', { icon: 'sparkles', rank: 'main', cls: 'cta' }),
  }));
const deepSearchFailed = () =>
  shop(sheet({
    title: 'Deep Search',
    auto: true,
    body: `<div class="card pad" style="display:flex;flex-direction:column;gap:8px"><div class="h3 rowf">${ic('search', 16)}<span>Run a Deep Search</span></div>${readFailed()}<div class="q">We couldn’t load your plan right now.</div></div>
<div class="lab">Search history</div>
<div class="card pad">${readFailed()}<div class="q" style="margin-top:6px">We couldn’t load your searches right now.</div></div>`,
  }));

export const screens = [
  {
    url: '/vendor-dashboard/profile',
    name: 'Your details',
    h: 900,
    frame: () => detailsSheet(),
    states: { 'failed read': () => detailsSheet({ failed: true }) },
    kept: [
      'The one answer line with its bar: the same “n of n done · left: …” that Today counts (one reader, shopSetupView)',
      'One list, same order: Name and logo · What you do · Where you work · Contact · About · Deep Search · How clients pay you · Something wrong?',
      'Each row opens in place as a fold and holds the shipped editor; each saves itself when it closes',
      'Row badges as shipped: Done · n left · Not yet · Optional · Not read',
      'About is a link to the Shop face, never a second editor',
      'The thumb button “Add what is left” opens the first open row; it is hidden when nothing is left',
      'Verified and Documents in stay as two lines that open Shop Settings › Verification and documents',
      'A read that failed says so (steps not counted, payment “Not read”): never zero, never “Not yet”',
      'Old links still land on their fold: #docs, #pay, #where',
    ],
    removed: [
      'The pinned “Shop · Details ▾” section picker and its gear: the approved Shop tab is the way between sections and holds Settings',
      'The “steps done” figure on the pinned row: the answer line on top already says it',
    ],
    sources: [
      'apps/web/app/vendor-dashboard/profile/page.tsx',
      'apps/web/app/vendor-dashboard/profile/_components/details-screen.tsx',
      'apps/web/app/vendor-dashboard/profile/details-data.ts',
      'apps/web/app/vendor-dashboard/profile/_components/deep-search-card.tsx',
      'apps/web/lib/supplier-details.ts',
      'apps/web/lib/supplier-setup.ts',
      'apps/web/lib/shop-section-figures.ts',
      'apps/web/app/vendor-dashboard/shop/_components/shop-segments.tsx',
    ],
    questions: [
      'Your details opens as a sheet over Shop with no “Shop · Details ▾” picker. Is that right?',
      'Deep Search is both a fold here and its own sheet. Keep both ways in?',
    ],
  },
  {
    url: '/vendor-dashboard/website',
    name: 'Your page',
    h: 880,
    frame: () => pageEditor(),
    states: { 'failed read': () => pageEditor({ failed: true }) },
    kept: [
      'The page as couples see it on top: cover, shop name, rating line, and “Couples can see it” or “Not shown yet”',
      'Edits are a draft on this device; the status line says what changed; one Apply publishes all of it',
      'One list of parts, same order: Cover photo · Services shown first · Photos and videos · Reviews and stories · Look · Your web address · What each plan adds',
      'Reviews and stories still holds the pinned review, Who trusts you, Stories, and reading and replying to reviews in place (the #reviews and #reply links land here)',
      'Look still opens the one colour picker; Your web address still holds the domain manager with its own save',
      '◆ marks a plan’s part and never blocks; Apply is where the plan is asked',
      '“Show my page now” switch on the face when the shop is not verified yet (shown only then)',
      'View my page and Apply at the thumb; Apply is grey until something changed',
      'A plan or reviews read that failed says so, never “Free” and never “No reviews”',
    ],
    removed: [
      'The pinned “Shop · Page ▾” section picker with its three figures and gear: the approved Shop tab holds those doors',
    ],
    sources: [
      'apps/web/app/vendor-dashboard/website/page.tsx',
      'apps/web/app/vendor-dashboard/website/_components/page-parts.tsx',
      'apps/web/app/vendor-dashboard/website/page-data.ts',
      'apps/web/lib/shop-section-figures.ts',
      'apps/web/lib/supplier-page-draft.ts',
    ],
    questions: [
      'The pinned row’s three figures (opened your page · reviews · rating) are not drawn here. Do they live on the Shop tab only?',
    ],
  },
  {
    url: '/vendor-dashboard/clients/[eventId]/mood-board',
    name: 'Mood board',
    h: 990,
    frame: () => moodBoard(),
    states: { empty: () => moodBoardEmpty(), 'failed read': () => moodBoardFailed() },
    kept: [
      'A part alone: “Their event · the couple” on top and ✕ back to the chat',
      'The event line, what this shop may add to, the theme name and “Last updated by the couple”',
      'Sign-off first, when the couple asked: “I’ll build this” or “Not as designed” (with a reason), and the answer to a change after agreeing',
      'Your main palette: the couple’s five colours, shown, not changeable here',
      'Each lane in the couple’s order, this shop’s own first; only its own parts carry “Suggest a photo” (Upload a photo or Choose from your shop’s photos); other lanes say “Look only”',
      'A sent photo waits to be kept; tap it or Undo to take it back',
      'Palette by role, Reception design and More inspirations, read-only',
      '“Colours you can adjust”, with a Save per colour, only when the couple gave permission (not drawn: the sample shop has none)',
      'Empty and failed read each have their own words',
      'The booking fee lock page still stands in for this screen when the fee is unsettled',
    ],
    removed: [
      'The large couple-name heading: the one line on top already names the event',
      'The “Back to event brief” text link (used when not opened from Their event): ✕ is the one way out',
    ],
    sources: [
      'apps/web/app/vendor-dashboard/clients/[eventId]/mood-board/page.tsx',
      'apps/web/app/vendor-dashboard/clients/[eventId]/_components/supplier-suggest-board.tsx',
      'apps/web/app/vendor-dashboard/clients/[eventId]/_components/vendor-part-signoff.tsx',
      'apps/web/app/vendor-dashboard/clients/[eventId]/_components/colour-lane-editor.tsx',
      'apps/web/app/vendor-dashboard/clients/[eventId]/_components/their-event-line.tsx',
      'apps/web/lib/supplier-suggest-board.ts',
      'apps/web/lib/inspiration-suggestions.ts',
      'apps/web/lib/colour-access.ts',
    ],
    questions: [
      'The lanes, Palette, Reception design and More inspirations are drawn as folds, one open at a time. OK?',
      'Should “Back to event brief” go, so ✕ is the only way out?',
    ],
  },
  {
    url: '/vendor-dashboard/services/[serviceId]',
    name: 'Your service',
    h: 1360,
    frame: () => maker({ edit: true }),
    states: { 'More settings open': () => makerMore(), 'failed read': () => makerFailed() },
    kept: [
      'One maker, one form, one Save card; Cancel beside it',
      '“See it as couples do” opens the live card face',
      'First page, same order: Services and Name · Photos and Clip · the status line · Price · What’s included · How clients book · More settings',
      'The status line comes from the publish gate: “Ready · couples will see it” or “Hidden until: …”',
      'More settings keeps every group: Specialties · Extras · Gift · Discounts · Shop offers · What’s included details · Crew and transport · About this card · Payment schedule · Who it is for · Record · Portfolio · Live, delete, copy',
      'Live switch, Start another from this, Copy to another branch and Delete (with its confirm sheet) stay under More settings',
      'A card a booked client uses reads as locked: Save becomes “Locked” and explains why',
      'A venue card keeps its “Uses” halls pick, or “add the first” space',
      'A card that could not be read says so with Try again; it is never shown as deleted',
      '“Need your own form? Tell us what you need” and “Tell us what you do” still open in place',
    ],
    removed: [
      'The ‹ back row above the maker: risen over Service cards, ✕ is the way out',
      'The helper line under the card name (“Your service card — price it and say what’s in it.”): it repeats the title',
    ],
    sources: [
      'apps/web/app/vendor-dashboard/services/[serviceId]/page.tsx',
      'apps/web/app/vendor-dashboard/services/_components/canvas-maker.tsx',
      'apps/web/app/vendor-dashboard/services/_components/pricing-basis-editor.tsx',
      'apps/web/app/vendor-dashboard/services/_components/service-list-editors.tsx',
      'apps/web/app/vendor-dashboard/services/_components/copy-to-branch.tsx',
      'apps/web/lib/service-card-maker.ts',
      'apps/web/lib/availability-styles.ts',
    ],
    questions: [
      'The approved Service cards list has an Online switch on each row. Should the Live switch leave More settings so there is one switch only?',
    ],
  },
  {
    url: '/open-shop/invite',
    name: 'Invite shops you trust',
    fam: 'sup',
    frame: () => inviteStep(),
    states: { 'name not approved yet': () => inviteNoAddress(), 'code failed': () => inviteFailed() },
    kept: [
      'The closing step of the one open-shop layer: SETNAYAN line, title and one line, ✕',
      'The shop’s own invite QR with its name and the owner’s line “Only invite those you trust.”',
      'Share · Copy link · Download in one row, and Write to NFC under it',
      'Tap the code to open it big for a scanner',
      'Done lands where the first card’s way lands (Today’s welcome by default); ✕ lands there too',
      'No address yet: “Your invite QR is ready once your shop name is approved.” A code that could not be made says so',
    ],
    removed: ['“Later”: it lands in the same place as Done, so Done stays'],
    sources: [
      'apps/web/app/open-shop/invite/page.tsx',
      'apps/web/app/open-shop/_components/open-shop-layer.tsx',
      'apps/web/app/open-shop/layout.tsx',
      'apps/web/app/_components/qr-card.tsx',
      'apps/web/lib/supplier-onboarding.ts',
      'apps/web/lib/supplier-invite.ts',
    ],
    questions: [
      'The shipped step fills both Share and Done. Is Share the one main button here, with Done neutral?',
    ],
  },
  {
    url: '/vendor-dashboard/services/new/[category]',
    name: 'Add a service',
    h: 1300,
    frame: () => maker({ edit: false }),
    kept: [
      'The same maker as editing a card, with the service already picked from the address',
      'The name is written for them and can be changed',
      'One Create: shown to couples once it has a cover, a price and what’s included; saved “not shown yet” until then',
      'The status line says what is missing: “Hidden until: a cover photo · a price · what’s included”',
      '“Options on each line” is offered while the card is made',
      'More settings holds the optional groups: Discounts · crew · payment · who it’s for',
      'Making several cards in a row: the line “n more after this” names the ones still to make',
      'Started from another card (“Start another from this”) or from a couple’s invite: the note on top says so and the fields come filled',
      'A half-finished card kept on this device is offered back: Pick up or Fresh',
      'A card in a new category asks once: “Add it to what you do?”',
    ],
    removed: [
      'The ‹ back row above the maker: risen over Service cards, ✕ is the way out',
      'The helper line under the title: it repeats the title',
    ],
    sources: [
      'apps/web/app/vendor-dashboard/services/new/[category]/page.tsx',
      'apps/web/app/vendor-dashboard/services/_components/canvas-maker.tsx',
      'apps/web/lib/canvas-maker-flag.ts',
      'apps/web/lib/card-queue.ts',
      'apps/web/lib/service-card-maker.ts',
    ],
    questions: [
      'The site map lists this as step-by-step setup, but the shipped maker is one form. Keep the one form?',
      'With the maker flag off this page still draws the old six-step wizard. Is that wizard retired, so it needs no drawing?',
    ],
  },
  {
    url: '/vendor-dashboard/deep-search',
    name: 'Deep Search',
    h: 1120,
    frame: () => deepSearch(),
    states: { 'not in your plan': () => deepSearchLocked(), 'failed read': () => deepSearchFailed() },
    kept: [
      'Run a Deep Search with the allowance line: searches are included in the paid plans and never sold one by one',
      'Searches left this month, when new ones come, and one Run Deep Search button (hidden when none are left)',
      'Your latest result, “What we learned”: confidence, Business summary, Services we found, Prices we found, Where you show up, Advertising when found, Things to double-check',
      'The note that nothing changes the profile on its own, and how long a search is kept',
      'Share this search (PDF) on the result and on each kept history row',
      'Search history: when, Included or Bought, and Done · Failed · Running · Couldn’t read',
      'Free and Verified plans see what it finds, then “Included in Plus” and one Upgrade to the plans page',
      'A paid shop that is not verified reads “Get your shop verified to run Deep Search”, with no Run button',
      'A plan or history read that failed says so',
    ],
    removed: ['The ‹ Deep Search pinned title row: the sheet’s title names it'],
    sources: [
      'apps/web/app/vendor-dashboard/deep-search/page.tsx',
      'apps/web/app/vendor-dashboard/deep-search/_components/deep-search-runner.tsx',
      'apps/web/app/vendor-dashboard/deep-search/_components/dossier-view.tsx',
      'apps/web/lib/deep-search-findings.ts',
      '/home/user/setnayan-specs/prototypes/final-check-area-5_2026-11-25/final-check-area-5_2026-11-25.html (B5)',
    ],
    questions: ['Is Shop the right tab for Deep Search to open from?'],
  },
];
