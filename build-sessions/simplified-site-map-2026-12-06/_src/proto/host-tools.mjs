// Hub › Tools of the host's event dashboard. No tab of its own: the Hub tab's "Tools" button opens `h-tools`.
// The grid copies the approved drawing prototypes/event_dashboard_simpler_2026-12-01/index.html, frame H2 · Tools (1 Dec).
// Each tile opens the shipped page behind it as a panel on top of the Hub, and closes back.
import * as K from './kit.mjs';
const { a, btn, ib, st, row, rows, ic } = K;
const S = K.SAMPLE;

// ───────── small local pieces (house classes only) ─────────
const lab = (w) => `<div class="lab">${w}</div>`;
const q = (w) => `<p class="q">${w}</p>`;
const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
const card = (...inner) => `<div class="card">${inner.join('')}</div>`;
const pad = (...inner) => `<div class="card pad col-g">${inner.join('')}</div>`;
const line = (...parts) => `<div class="rowf" style="flex-wrap:wrap">${parts.join('')}</div>`;
const SP = '<span class="sp"></span>';
/** A bare switch for a row that also carries other controls. It switches when pressed. */
const swOnly = (on, word) => `<span class="sw2${on ? ' on' : ''}" data-toggle role="switch" aria-checked="${on}" aria-label="${word}"></span>`;
/** A small grey picture block at the start of a row. */
const pic = (w = 36, h = 48) => `<span class="ph" style="flex:none;width:${w}px;height:${h}px"></span>`;
const dot = (token) => `<span style="flex:none;width:12px;height:12px;border-radius:var(--r-full);border:1px solid var(--line);background:var(${token});margin-right:6px"></span>`;
const sample = (w) => `<span class="psample" title="Sample data">${w}</span>`;

// On air / Off air is ONE fact, shown on the Tools tile, the Live stream panel and the control room: they all follow these steps.
const AIR = 'h-tools-air';
const airWord = () => `${K.step(AIR, 1, st('Off air', 'q'))}${K.step(AIR, 2, st('On air', 'bad'))}`;

// ═════════ h-tools · the approved Tools grid (frame H2) ═════════
const tile = (icon, name, status, door) =>
  `<div ${K.open(door)} role="button" style="display:flex;flex-direction:column;align-items:flex-start;gap:6px;min-width:0;min-height:104px;padding:12px;border-radius:var(--r-md);background:var(--tile)"><span class="av">${ic(icon, 18)}</span><b style="line-height:1.2">${name}</b>${status || ''}</div>`;
const small = (w) => `<span class="q" style="line-height:1.3">${w}</span>`;

const toolsGrid = `<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">
${tile('type', 'Logo', '', 'h-tools-logo')}
${tile('palette', 'Palette &amp; dress code', '', 'h-tools-mood')}
${tile('book-heart', 'Love story', '', 'h-tools-story')}
${tile('printer', 'Prints', small('Invitation set · for the day'), 'h-tools-prints')}
${tile('qr-code', 'QR look', small('Shape · Pattern · Colour'), 'h-tools-qr')}
${tile('radio', 'Live stream', `${K.step(AIR, 1, small('Off air'))}${K.step(AIR, 2, st('On air', 'bad'))}`, 'h-tools-live')}
${tile('music', 'Music', small('In production'), 'h-tools-music')}
${tile('clapperboard', 'Video booth', st('Ready', 'ok'), 'h-tools-booth')}
${tile('sparkles', 'Setnayan AI', small('Not added · Try it'), 'h-tools-about')}
${tile('gift', 'E-Gifts', '', 'h-tools-egifts')}
${tile('gem', 'Event services', small('Event Ultra · 50 credits left'), 'h-tools-services')}
</div>`;

// ═════════ Logo Maker (/monogram) ═════════
const mark = (letters) => `<div class="hcover" data-item style="height:150px;justify-content:center;padding:0"><h1>${letters}</h1></div>`;
const EFFECTS = ['Handwriting', 'Bloom', 'Petal Fall', 'Molten Gold', 'Medallion Turn'];
const logoBody = `<div class="ph" data-list="h-tools-mark" style="flex:none;height:150px">${mark('C &amp; P')}<span class="pl">Your mark</span></div>
${K.tpl('h-tools-mark-tpl', mark('{{v}}'))}
${EFFECTS.map((e, i) => K.view('h-tools-logo-fx', e, q(`The reveal on your mark: <b>${e}</b>`), i === 0)).join('')}
${K.pills('h-tools-logo-mode', ['Create your own', 'Upload your logo'])}
${K.view('h-tools-logo-mode', 'Create your own', `<div class="col-g">
${K.input({ id: 'h-tools-logo-letters', label: 'Your initials', placeholder: 'C & P', enter: 'h-tools-logo-use' })}
${line(a(btn('Use these letters', { icon: 'check' }), 'id="h-tools-logo-use"', K.add('h-tools-mark', 'h-tools-logo-letters', 'h-tools-mark-tpl'), K.toast('Your letters are on the mark')))}
</div>`, true)}
${K.view('h-tools-logo-mode', 'Upload your logo', `<div class="col-g">
<div ${K.toast('This would open your files')} role="button" style="border:1px dashed var(--line);border-radius:var(--r-md);padding:20px 16px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:6px">${ic('upload', 22)}<b>Tap to upload · SVG or transparent PNG</b><span class="q">Up to 8MB · your file never leaves the page until you save</span></div>
<div class="card"><div class="frow"><div class="l">Whose colours?<small>The file’s own, or your mood board’s</small></div></div><div style="padding:0 14px 14px">${K.pills('h-tools-logo-ink', ['Keep our file’s colours', 'Follow our mood board'])}</div></div>
</div>`)}
${lab('Animate the reveal')}
${card(`<div class="frow"><div class="l">Effect<small>It plays on the mark above</small></div>${K.select({ id: 'h-tools-logo-fx-pick', options: EFFECTS, views: 'h-tools-logo-fx' })}</div>`)}
${line(a(btn('Play the reveal', { icon: 'play' }), K.toast('Playing on your mark')))}
${rows(a(row({ t: 'Your logo, everywhere', s: 'Invitation · napkins · signage · Event Hub', chev: true }), K.open('h-tools-logo-everywhere')))}
${q('The animation is included with your plan.')}`;

const everywhere = (word) => `<div><div class="ph" style="height:84px;display:grid;place-items:center"><span class="hcover" style="padding:0"><span class="mono">C&amp;P</span></span></div><div class="q" style="padding-top:4px">${word}</div></div>`;
const everywhereBody = `${q('The same mark, on every piece of your day.')}
<div class="g2">${['Your invitation', 'Your napkins', 'Gold light on your dance floor', 'Your ceremony signage', 'Your Event Hub'].map(everywhere).join('')}</div>
<p class="h2">Set na ’yan.</p>`;

// ═════════ Mood Board · palette and dress code (/studio/mood-board) ═════════
const colour = (name, token) => `<span class="chip" data-item>${dot(token)}${name}<span ${K.remove('Colour removed.')} role="button" aria-label="Remove ${name}" style="display:inline-grid;place-items:center;margin-left:6px">${ic('x', 14)}</span></span>`;
const SCHEMES = [
  ['Our colours only', 'Everyone wears the colours you picked.'],
  ['Softer room, richer people', 'Same colours; the room steps back.'],
  ['Room and people', 'The room keeps your theme; the party gets its own colour.'],
];
const doRow = (word) => K.item(row({ t: word, e: a(ib('x'), 'aria-label="Remove"', K.remove('Removed')) }));
const idea = (note, from) => K.item(row({ lead: pic(48, 48), t: note, s: from, e: a(ib('x'), 'aria-label="Remove this photo"', K.remove('Photo removed')) }));
const moodBody = `${lab('Your main palette')}
${q('One palette with Look › Colours. Every part below follows them until you set it.')}
<div class="chips" data-list="h-tools-palette">${colour('Sage', '--ok')}${colour('Ivory', '--wash')}${colour('Terracotta', '--acc')}${colour('Dusty rose', '--danger')}${colour('Gold', '--warn')}</div>
${K.tpl('h-tools-palette-tpl', colour('{{v}}', '--ink3'))}
${q(`${K.count('h-tools-palette')} colours in your palette.`)}
${K.input({ id: 'h-tools-palette-new', label: 'Add a colour', placeholder: 'Deep green', enter: 'h-tools-palette-add' })}
${line(a(btn('Add colour', { icon: 'plus' }), 'id="h-tools-palette-add"', K.add('h-tools-palette', 'h-tools-palette-new', 'h-tools-palette-tpl'), 'data-at="end"', K.toast('Colour added.')), a(btn('Auto palette', { icon: 'sparkles' }), K.toast('Five colours from your photos.')))}
${lab('Who wears them')}
${line(K.select({ id: 'h-tools-scheme', options: SCHEMES.map((s) => s[0]), views: 'h-tools-scheme-v' }))}
${SCHEMES.map(([name, word], i) => K.view('h-tools-scheme-v', name, q(word), i === 0)).join('')}
${rows(
  row({ t: 'The room, for your stylist', s: 'Follows your main palette' }),
  row({ t: 'Flowers, for your florist', s: 'No florist booked yet' }),
  row({ t: 'Cake, for your cake maker', s: 'Follows your main palette' }),
)}
${lab('Dress code')}
${K.input({ id: 'h-tools-dress-head', label: 'One short headline', value: 'Formal, in soft garden colours' })}
${K.area({ id: 'h-tools-dress-words', label: 'What you’d love guests to wear', value: 'Long gowns and barong or suit. Sage, ivory and warm earth tones are welcome.', placeholder: 'A sentence or two on what you’re picturing.', rows: 3 })}
${card(K.sw({ label: 'Show the outfit figure', sub: 'A drawn figure in your colours, beside your words', on: true }))}
${lab('What each group wears')}
${rows(
  row({ t: 'Principal Sponsors', s: 'Long gown · barong' }),
  row({ t: 'Bridesmaids', s: 'Sage, floor length' }),
  row({ t: 'Groomsmen', s: 'Not said yet' }),
)}
${lab('Do’s and don’ts')}
${K.list('h-tools-dos', [doRow('Ivory, not white'), doRow('No denim, no slippers')], { emptyWord: 'No do’s or don’ts yet.' })}
${K.tpl('h-tools-dos-tpl', doRow('{{v}}'))}
${K.input({ id: 'h-tools-dos-new', placeholder: 'One more note for guests', enter: 'h-tools-dos-add' })}
${line(a(btn('Add another', { icon: 'plus' }), 'id="h-tools-dos-add"', K.add('h-tools-dos', 'h-tools-dos-new', 'h-tools-dos-tpl'), 'data-at="end"'))}
${lab(`Inspiration · ${K.count('h-tools-ideas')}`)}
${K.list('h-tools-ideas', [idea('Hanging greens over the aisle', 'Ceremony venue · your photo'), idea('Low candlelit centrepieces', 'Centrepieces · your photo'), idea('Loose sage and ivory bouquet', 'Bridal bouquet · your photo')], { emptyWord: 'No inspiration yet. Type a note below to add the first.' })}
${K.tpl('h-tools-ideas-tpl', idea('{{v}}', 'Overall vibe · your note'))}
${K.input({ id: 'h-tools-ideas-new', label: 'Add an inspiration', placeholder: 'What are you picturing?', enter: 'h-tools-ideas-add' })}
${line(a(btn('Add to the board', { icon: 'plus' }), 'id="h-tools-ideas-add"', K.add('h-tools-ideas', 'h-tools-ideas-new', 'h-tools-ideas-tpl'), K.toast('Added to your board')), a(btn('Upload your own photos', { icon: 'upload' }), K.toast('This would open your files')))}
${q('Your changes save as you go.')}`;

// ═════════ Love Story (/website/our-story) ═════════
const moment = (word, when) => K.item(row({ t: word, s: when, e: a(ib('x'), 'aria-label="Remove this moment"', K.remove('Moment removed')) }));
const storyBody = `${q('You are editing your draft. Guests still see your live story until you press Apply in the Event Hub Maker.')}
${card(K.sw({ label: 'Show on the Event Hub', sub: 'Off keeps your story to yourselves', on: true }))}
${lab('The beginning')}
${K.area({ id: 'h-tools-story-met', label: 'How you met', value: 'A college org fair in Diliman. We both said we liked the same band.', placeholder: 'One jeepney, two strangers, and rain that would not stop.', required: true })}
${K.input({ id: 'h-tools-story-year', label: 'The year you met', value: '2019', placeholder: '2022' })}
${lab('The spark')}
${K.input({ id: 'h-tools-story-first', label: 'The first thing you noticed was…', placeholder: 'The way she laughed before the punchline.' })}
${lab('The little things')}
${K.input({ id: 'h-tools-story-song', label: 'Your song', placeholder: 'The one you never skip' })}
${K.input({ id: 'h-tools-story-place', label: 'Your place', placeholder: 'Where it always ends up' })}
${lab(`Your moments · ${K.count('h-tools-moments')}`)}
${K.list('h-tools-moments', [moment('Our first trip together', '2020 · words only'), moment('The proposal', '2025 · words only')], { emptyWord: 'No moments yet. Add the first below.' })}
${K.tpl('h-tools-moments-tpl', moment('{{v}}', 'Just added · words only'))}
${K.input({ id: 'h-tools-moments-new', placeholder: 'Our first trip together…', enter: 'h-tools-moments-add' })}
${line(a(btn('Add a moment', { icon: 'plus' }), 'id="h-tools-moments-add"', K.add('h-tools-moments', 'h-tools-moments-new', 'h-tools-moments-tpl'), 'data-at="end"'))}
${rows(a(row({ t: 'Pick from our events', s: 'From what Setnayan already holds', chev: true }), K.toast('This would list the events you were both at')))}`;

// ═════════ Prints (/prints) · stays a full page ═════════
const PRINTS = [
  ['The Invitation', '5 × 7 in'],
  ['The Entourage', '5 × 7 in'],
  ['The Finer Details', '5 × 7 in'],
  ['The Menu', '5 × 7 in · Changed since you printed'],
  ['Event pass', 'Calling card · train · boarding pass'],
  ['Welcome poster', 'A3 · 297 × 420 mm'],
  ['Our Story poster', 'A3 · 297 × 420 mm'],
  ['Event card', 'A5 · index card'],
  ['Every guest’s ticket', 'On A4 with cut lines · in your plan'],
  ['QR codes', 'A4 · every guest'],
  ['Guest list registry', 'A4 · the reception desk list'],
  ['Table signs &amp; place cards', 'A4 · directory, signs, cards'],
  ['Caterer meal counts', 'A4 · attending guests'],
];
const printRow = ([t, s]) => K.item(row({ lead: pic(), t, s, e: a(ib('download'), `aria-label="Download ${t}"`, K.toast('Sent to your downloads.')) }));
const printsBody = `${q('The invitation set and the printed pieces for the day. Each one is a file to print.')}
${card(`<div class="frow"><div class="l">View as<small>See a print with one guest’s name</small></div>${K.select({ id: 'h-tools-prints-as', options: ['All guests', ...S.guests.slice(0, 4).map((g) => g.n)] })}</div>`)}
${K.search('h-tools-prints-list', 'Search prints')}
${K.list('h-tools-prints-list', [
  ...PRINTS.slice(0, 7).map(printRow),
  K.item(row({ lead: pic(), t: 'Our Day poster', s: 'A4 · made in its own builder', e: a(ib('pen-line'), 'aria-label="Make your poster"', K.toast('This would open the poster builder')) })),
  ...PRINTS.slice(7).map(printRow),
], { emptyWord: 'No print matches that.' })}
${q(`${K.count('h-tools-prints-list')} prints. Your own Event Hub look is on every one.`)}`;

const printSettingsBody = `${lab('On every print')}
${card(K.sw({ label: 'Event Hub QR code', sub: 'Guests scan it to open your Event Hub', on: true }), K.sw({ label: 'Add an NFC sticker spot', sub: 'A marked place for a tap sticker' }), K.sw({ label: 'Bleed, crop marks, cut lines', sub: 'For a print shop' }))}
${q('Each switch saves as you press it.')}`;

// ═════════ QR look (in the Hub’s settings today; the approved drawing moves it to Tools) ═════════
const qrBody = `<div class="ph" style="flex:none;height:120px;display:grid;place-items:center">${ic('qr-code', 72)}<span class="pl">Your guest QR</span></div>
${card(
  `<div class="frow"><div class="l">Shape</div>${K.pills('h-tools-qr-shape', ['Square', 'Circle'])}</div>`,
  `<div class="frow"><div class="l">Pattern</div>${K.select({ id: 'h-tools-qr-pattern', options: ['Classic', 'Rounded', 'Dots'] })}</div>`,
  `<div class="frow"><div class="l">Colour<small>The code’s dots, dark enough to scan</small></div>${K.select({ id: 'h-tools-qr-colour', options: ['Plain ink', 'Sage', 'Terracotta'] })}</div>`,
)}
${q('Only colours dark enough to scan are offered. They come from your mood board.')}
${q('Where it lives: in the app today this sits in the Hub’s settings. The approved Tools drawing moves it here.')}`;

// ═════════ E-Gifts (/pabuya) ═════════
const method = (name, sub, on) => `<div class="frow" data-item><div class="l">${name}<small>${sub}</small></div>${a(ib('trash-2'), `aria-label="Remove ${name}"`, K.remove('Method removed'))}${swOnly(on, `Show ${name} to guests`)}</div>`;
const gift = (who, how, n) => K.item(row({ t: who, s: how, e: `<span class="rowf">${K.peso(n)}${a(ib('x'), `aria-label="Remove the gift from ${who}"`, K.remove('Gift removed'))}</span>` }));
const egiftsBody = `${card(K.sw({ label: 'Accept gifts', sub: 'Guests see E-Gifts on your Event Hub', on: true }))}
${K.area({ id: 'h-tools-egift-words', label: 'Your own words', value: 'With love, a gift toward our first home would mean the world to us.', placeholder: 'Write your own, or start from one', rows: 3 })}
${line(lab('Start from'), K.select({ id: 'h-tools-egift-from', options: ['Your own', 'So we can choose together', 'Plainly put', 'Our first home', 'For those who travelled', 'No obligation at all'] }))}
<div class="rowf" style="align-items:flex-start">${ic('shield-check', 18)}<p class="q" style="flex:1"><b>Guests send directly to your account. Setnayan never holds your money.</b> We only display the handles and QR codes you add here.</p></div>
${lab(`Your E-Gift methods · ${K.count('h-tools-methods')}`)}
<div class="card rows" data-list="h-tools-methods">${method('GCash', 'Carmina Reyes · QR code attached', true)}${method('Bank transfer', 'Paolo Santos · hidden from guests', false)}<p class="q pempty" data-empty="h-tools-methods" hidden>No E-Gift methods yet. Add your first account so guests can send you a gift.</p></div>
${q('The switch shows or hides a method on your Event Hub.')}
${lab(`Gifts sent to you · ${K.count('h-tools-gifts')}`)}
${K.list('h-tools-gifts', [
  gift('Ana Reyes', 'GCash · screenshot added', 5000),
  gift('Miguel Santos', 'GCash · screenshot added', 3000),
  gift('Lorna Villanueva', 'Bank transfer', 2500),
  gift('Rosa Santos', 'GCash · screenshot added', 2000),
  gift('Daniel Ramos', 'GCash', 2000),
], { emptyWord: 'No gifts recorded yet.' })}
${q('Each line is what a guest says they sent. Check your own account to be sure. A removed gift can be put back.')}
${rows(a(row({ t: 'Guest preview', s: 'What guests see on your Event Hub', chev: true }), K.open('h-tools-egift-preview')))}`;

const egiftAddBody = `${card(`<div class="frow"><div class="l">Payment method<small>Scan-to-send from the guest’s own app</small></div>${K.select({ id: 'h-tools-egift-kind', options: ['GCash', 'Maya', 'Bank transfer', 'PayPal', 'Other'] })}</div>`)}
${K.input({ id: 'h-tools-egift-label', label: 'Label (shown to guests)', placeholder: 'Maya' })}
${K.input({ id: 'h-tools-egift-name', label: 'Account name (optional)', placeholder: 'The name on the account' })}
${K.input({ id: 'h-tools-egift-handle', label: 'Number or handle (optional)', placeholder: 'The number guests send to' })}
${lab('QR code image (optional)')}
<div ${K.toast('This would open your files')} role="button" style="border:1px dashed var(--line);border-radius:var(--r-md);padding:16px;text-align:center"><b>Upload</b><div class="q">The QR from your GCash, Maya or bank app, so guests can scan to send.</div></div>
${K.input({ id: 'h-tools-egift-note', label: 'Note for this account (optional)' })}
${K.tpl('h-tools-methods-tpl', method('{{v}}', 'Added just now · shown to guests', true))}`;

const egiftPreviewBody = `${pad(
  `<div class="lab">E-Gifts for ${S.event}</div>`,
  `<p>With love, a gift toward our first home would mean the world to us.</p>`,
  `<div class="rowf"><span class="ph" style="flex:none;width:72px;height:72px;display:grid;place-items:center">${ic('qr-code', 44)}</span><div style="min-width:0"><b>GCash</b><div class="q">Carmina Reyes</div><div class="q">Scan to send</div></div></div>`,
  `<div class="rowf" style="align-items:flex-start">${ic('shield-check', 16)}<span class="q" style="flex:1">Your gift goes straight to the hosts. Setnayan never holds it.</span></div>`,
)}
${q('This is what guests see on your Event Hub. Hidden methods are left out.')}`;

// ═════════ Event services (/studio/website-pro) · the one place to buy for an event ═════════
const servicesBody = `${rows(row({ t: 'Your plan', s: '50 credits left', eb: 'Event Ultra' }))}
${lab('Or just what you need')}
${card(
  `<div class="frow"><div class="l">Event Hub<small>Every theme, every part to design.</small></div>${st('In your plan', 'ok')}</div>`,
  `<div class="frow"><div class="l">Setnayan AI<small>Watches your plan and suppliers.</small></div>${K.price()}${a(ib('info'), 'aria-label="About Setnayan AI"', K.open('h-tools-about'))}${swOnly(false, 'Add Setnayan AI')}</div>`,
  `<div class="frow"><div class="l">Live Watch<small>Guests who can’t come watch it live.</small></div>${st('In your plan', 'ok')}</div>`,
  `<div class="frow"><div class="l">More guest photos<small>Papic · every guest’s phone is a camera.</small></div>${K.price()}${swOnly(false, 'Add more guest photos')}</div>`,
)}
${q('Switch on what you want to add. Sizes and prices are read from the live price table.')}
${lab('Your orders')}
${rows(
  row({ t: 'Event Ultra', s: 'Your plan on this event', e: st('Active', 'ok') }),
  a(row({ t: 'More guest photos', s: 'Ordered Dec 4 · open the order', chev: true }), K.open('h-tools-order')),
)}`;

// ═════════ One add-on’s about page (/studio/about/[addon]) · drawn for Setnayan AI ═════════
const aboutBody = `${pad(
  `<div class="rowf">${ic('lock', 18)}${lab('Not added to this event')}</div>`,
  `<div class="h2">Your shortlist. Already made.</div>`,
  lab('The problem'),
  `<p>Picking a supplier means checking budget, date and style, one shop at a time.</p>`,
  lab('What Setnayan AI does'),
  `<p>The suppliers that fit your budget, your date and your style sit at the top of your list.</p>`,
)}
${lab('Preview')}
<div class="ph" style="flex:none;height:96px"><span class="pl">Your shortlist, ranked</span></div>
${rows(
  row({ t: 'Your shortlist', s: 'The names worth your time, at the top' }),
  row({ t: 'Sai on watch', s: 'It flags a payment or a deadline that is near' }),
  row({ t: 'Your picks', s: 'The open choices in your plan, in order' }),
)}
<div class="card pad">${kv('Setnayan AI, for this event', K.price())}</div>`;

// ═════════ One order (/orders/[orderId]) ═════════
const orderBody = `${pad(
  `<div class="rowf"><div style="flex:1;min-width:0"><div class="lab">Order ${sample('S89ORD-7K2M4PQ9XD')}</div><div class="h2">Reference ${sample('SN-4821')}</div></div>${a(st('Awaiting payment', 'warn'), 'id="h-tools-order-st"')}</div>`,
  q('More guest photos for Carmina &amp; Paolo.'),
)}
${lab('What you ordered')}
${rows(row({ t: 'More guest photos', s: 'Papic credits for this event', e: K.price() }))}
<div class="card pad">${kv('Pre-VAT base', K.price())}${kv('+ VAT', K.price())}${kv('Total to pay', K.price())}${kv('Remaining', K.price())}</div>
${q('VAT is added on top of the base. What you pay is the total.')}
${lab('Paying for this')}
${q('The whole total is still to send. The payment page carries the amount for you.')}
${lab('Payment log')}
<div class="card"><p class="q pempty">Nothing logged yet.</p></div>
${line(a(btn('Cancel order', { icon: 'trash-2', cls: 'dngr' }), K.set('h-tools-order-st', 'Cancelled', 'q'), K.toast('Order cancelled.')))}`;

// ═════════ Live stream (/studio/live-studio-control) ═════════
const liveBody = `${pad(
  `<div class="rowf">${airWord()}${SP}${st('In your plan', 'ok')}</div>`,
  `<div><b>${K.count('h-tools-cams')} channels</b> · ${K.count('h-tools-cams', 'live')} cameras connected</div>`,
  `${K.step(AIR, 1, line(a(btn('Go live', { icon: 'radio' }), K.next(AIR, 2), K.toast('You are on air')), a(btn('Copy watch link', { icon: 'copy' }), K.toast('Watch link copied'))))}${K.step(AIR, 2, line(a(btn('End broadcast', { cls: 'dngr' }), K.next(AIR, 1), K.toast('Broadcast ended')), a(btn('Copy watch link', { icon: 'copy' }), K.toast('Watch link copied'))))}`,
)}
${card(
  K.sw({ label: 'Guests choose their view', sub: 'Off: everyone sees your cut' }),
  K.sw({ label: 'Logo', sub: 'Your logo in the corner of Channel 1', on: true }),
  K.sw({ label: 'Lower third', sub: 'An info bar on Channel 1' }),
  K.sw({ label: 'Event QR', sub: 'Your scan-to-join QR on the broadcast' }),
)}
${lab('Your YouTube channel')}
${K.step('h-tools-yt', 1, rows(row({ t: 'Carmina &amp; Paolo', s: 'Connected', e: a(btn('Disconnect', { rank: 'link' }), K.next('h-tools-yt', 2), K.toast('YouTube disconnected')) })))}
${K.step('h-tools-yt', 2, rows(row({ t: 'Not connected', s: 'Your stream needs a channel', e: a(btn('Connect YouTube'), K.next('h-tools-yt', 1), K.toast('Connected (sample)')) })))}
${rows(a(row({ t: 'Have Setnayan run the channel', s: `Optional · ${K.price()}`, chev: true }), K.toast('This would open checkout')))}`;

// ═════════ The control room (/panood/control/[eventId]) · stays a full page ═════════
const CH1 = [
  ['Nothing yet', q('Nothing on Channel 1 yet. Pick a camera below.')],
  ['This phone', '<b>This phone</b>'],
  ['Aisle', '<b>Aisle</b>'],
  ['Dance floor', q('Dance floor · waiting for a camera')],
];
const cam = (ch, name, note, s, fixed) =>
  `<div data-item data-s="${s}"><div class="ph" style="height:72px"><span class="pl">CH ${ch}</span></div><div class="rowf" style="align-items:flex-start;padding-top:4px"><div style="flex:1;min-width:0"><b>${name}</b><div class="q">${note}</div></div>${fixed ? '' : a(ib('x'), `aria-label="Remove ${name}"`, K.remove('Camera channel removed.'))}</div></div>`;
const controlBody = `<div class="ph" style="flex:none;height:180px;display:grid;place-items:center;text-align:center;padding:0 24px"><span class="pl">CH 1 · the controlled screen</span>${CH1.map(([name, html], i) => K.view('h-tools-ch1', name, html, i === 0)).join('')}</div>
${card(`<div class="frow"><div class="l">On Channel 1<small>What everyone watches</small></div>${K.select({ id: 'h-tools-ch1-pick', options: CH1.map((c) => c[0]), views: 'h-tools-ch1' })}</div>`)}
${K.step(AIR, 1, a(btn('Go live', { icon: 'radio', rank: 'main', cls: 'cta' }), K.next(AIR, 2), K.toast('You are on air')))}
${K.step(AIR, 2, `<div class="col-g">${a(btn('End broadcast', { rank: 'main', cls: 'cta dngr' }), K.next(AIR, 1), K.toast('Broadcast ended'))}${line(a(btn('Moment', { icon: 'zap' }), K.toast('Moment saved.')))}</div>`)}
${card(K.sw({ label: 'Guest-pick', sub: 'Off: everyone sees your cut' }))}
${line(lab('Channel 1 overlays'), SP, a(btn('Setup', { icon: 'sliders-horizontal' }), K.open('h-tools-control-setup')))}
${card(K.sw({ label: 'Logo', on: true }), K.sw({ label: 'Lower third' }), K.sw({ label: 'Event QR' }))}
${lab(`Camera channels · ${K.count('h-tools-cams')}`)}
<div class="g2" data-list="h-tools-cams">${cam(1, 'This phone', 'Always on Channel 1', 'live', true)}${cam(2, 'Aisle', 'Camera connected', 'live')}${cam(3, 'Dance floor', 'Waiting for a camera', 'waiting')}</div>
${K.tpl('h-tools-cams-tpl', cam('new', '{{v}}', 'Waiting for a camera', 'waiting'))}
${line(a(btn('Add camera', { icon: 'plus' }), K.open('h-tools-camera-add')))}`;

const film = (word) => K.item(row({ t: word, s: 'YouTube video', e: a(ib('x'), 'aria-label="Remove this film"', K.remove('Film removed')) }));
const screen = (word) => K.item(row({ t: word, s: 'Type its code on the TV to connect it', e: a(ib('x'), 'aria-label="Remove this screen"', K.remove('Screen removed')) }));
const setupBody = `${lab('Cameras')}
${rows(a(row({ t: 'Print join cards', s: 'One card for each person who shoots', e: ic('printer', 18), chev: true }), K.open('h-tools-joincards')))}
${lab('Watch link')}
${K.input({ id: 'h-tools-watch', placeholder: 'Paste your YouTube watch link', value: 'youtube.com/watch?v=sample' })}
${line(a(btn('Save watch link', { icon: 'check' }), K.toast('Watch link saved')))}
${lab('Encoder')}
<div class="card pad">${kv('RTMP server', a(btn('Copy', { icon: 'copy', rank: 'link' }), K.toast('Server address copied')))}${kv('Stream key', a(btn('Copy', { icon: 'copy', rank: 'link' }), K.toast('Stream key copied')))}</div>
${lab('Screens in the room')}
${K.list('h-tools-screens', [screen('Ballroom LED wall')], { emptyWord: 'No screens yet.' })}
${K.tpl('h-tools-screens-tpl', screen('{{v}}'))}
${K.input({ id: 'h-tools-screens-new', placeholder: 'Name the screen', enter: 'h-tools-screens-add' })}
${line(a(btn('Add screen', { icon: 'plus' }), 'id="h-tools-screens-add"', K.add('h-tools-screens', 'h-tools-screens-new', 'h-tools-screens-tpl'), 'data-at="end"', K.toast('Screen added.')))}
${lab('Films of your day')}
${K.list('h-tools-films', [film('Our prenup film')], { emptyWord: 'No films yet.' })}
${K.tpl('h-tools-films-tpl', film('{{v}}'))}
${K.input({ id: 'h-tools-films-new', placeholder: 'What is it?', enter: 'h-tools-films-add' })}
${line(a(btn('Add film', { icon: 'plus' }), 'id="h-tools-films-add"', K.add('h-tools-films', 'h-tools-films-new', 'h-tools-films-tpl'), 'data-at="end"'))}
${lab('Moments')}
${q('Tap Moment on the monitor when something happens. The button shows once you’re on air.')}`;

const cameraAddBody = `${K.input({ id: 'h-tools-cam-name', label: 'Channel name', placeholder: 'Main Stage, Garden Aisle, Photo Booth…' })}
${K.input({ id: 'h-tools-cam-venue', label: 'Venue (optional)', placeholder: 'Church, Grand Ballroom…' })}
${q('A phone joins by scanning this channel’s join card. No app, no account.')}`;

// ═════════ Camera join cards · print (/studio/panood/cameras/print) ═════════
const joinCard = (ch, name) => `<div style="border:1px dashed var(--line);border-radius:var(--r-sm);padding:10px 8px;display:flex;flex-direction:column;align-items:center;gap:4px;text-align:center;min-width:0"><span class="lab">Live Watch · CH ${ch}</span>${ic('qr-code', 84)}<b>${name}</b><span class="q">${S.venue}</span><span class="q">Scan to shoot this channel at ${S.event}. No app, no account. Your phone becomes CH ${ch} in the control room.</span></div>`;
const joinCardsBody = `${q('Hand each card to the person shooting that channel.')}
<div class="slip paper" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding:10px">${joinCard(2, 'Aisle')}${joinCard(3, 'Dance floor')}</div>
${q('A4, two cards across. CH 1 is this phone, so it needs no card.')}`;

// ═════════ Music and Video booth: the service cards that sat on Today, moved here by the approved drawing ═════════
const musicBody = `${pad(
  `<div class="rowf">${st('Your song is in production', 'warn')}</div>`,
  q('Your song is being made. It can play on your Event Hub once it is delivered.'),
)}
${card(
  K.sw({ label: 'Play music on my Event Hub', sub: 'Guests hear nothing now' }),
  `<div class="frow"><div class="l">Source<small>Your Music Maker song</small></div>${a(btn('Change', { rank: 'link', after: 'chevron-right' }), K.go('host:Hub'), K.toast('Change the song in the Hub'))}</div>`,
)}
${rows(a(row({ t: 'Open Music Maker', s: 'Kept for events that already have it', chev: true }), K.open('h-tools-held')))}`;

const boothBody = `${pad(
  `<div class="rowf">${st('Patiktok is yours', 'ok')}${SP}${st('Ready', 'ok')}</div>`,
  q('No reels recorded today yet. The booth opens on any phone at the event.'),
  line(a(btn('Open booth', { icon: 'video' }), K.open('h-tools-held'))),
)}
${rows(
  a(row({ t: 'Templates', s: 'Pick your booth’s two on the booth', chev: true }), K.open('h-tools-held')),
  a(row({ t: 'Your renders', s: 'Finished reels, to save and share', chev: true }), K.open('h-tools-held')),
  row({ t: 'TikTok', s: 'Auto-post finished reels', e: a(btn('Connect TikTok', { rank: 'link' }), K.toast('This would open TikTok to connect')) }),
)}`;

const heldBody = `${pad(
  `<b>Music Maker and Patiktok are no longer offered.</b>`,
  `<p>The owner retired both on 20 Nov. An event that already has one keeps it, and its page still opens in the app.</p>`,
)}
${rows(row({ t: 'Music Maker', s: 'Your song and its page · held' }), row({ t: 'Patiktok', s: 'Templates, the booth, your renders · held' }))}
${q('These pages are held out of the simplified map, so this prototype does not draw them. Everything else on Tools opens.')}
${line(a(btn('Go back', { icon: 'chevron-left' }), K.close()))}`;

// ═════════ the panels ═════════
export const panels = [
  { id: 'h-tools', kind: 'sheet', tab: 'Hub', title: 'Tools', body: toolsGrid },

  {
    id: 'h-tools-logo', kind: 'rise', tab: 'Hub', title: 'Logo Maker', sub: 'Your wedding logo', body: logoBody,
    footer: `${a(btn('Apply Animation', { icon: 'check', rank: 'main', cls: 'cta' }), K.toast('Saved. It plays for your guests.', { then: 'close' }))}${a(btn('Use Static Image'), K.toast('Saved. Guests see it still.', { then: 'close' }))}`,
  },
  { id: 'h-tools-logo-everywhere', kind: 'sheet', tab: 'Hub', title: 'Your logo, everywhere', body: everywhereBody },

  {
    id: 'h-tools-mood', kind: 'rise', tab: 'Hub', title: 'Mood Board', sub: 'Palette and dress code', body: moodBody,
    footer: `${a(btn('Share with your suppliers', { icon: 'send', rank: 'main', cls: 'cta' }), K.toast('Your booked suppliers have been notified'))}${a(btn('Download printable', { icon: 'download' }), K.toast('Saved to your downloads'))}`,
  },

  {
    id: 'h-tools-story', kind: 'sheet', tab: 'Hub', title: 'Love Story', body: storyBody,
    footer: a(btn('Save to your draft', { icon: 'check', rank: 'main', cls: 'cta' }), K.submit(), K.toast('Saved to your draft', { then: 'close' })),
  },

  {
    id: 'h-tools-prints', kind: 'page', tab: 'Hub', title: 'Prints', sub: 'Invitation set · for the day', body: printsBody,
    action: a(ib('settings'), 'aria-label="Print settings"', K.open('h-tools-print-settings')),
    footer: a(btn('Download everything', { icon: 'download', rank: 'main', cls: 'cta' }), K.toast('Sent to your downloads.')),
  },
  { id: 'h-tools-print-settings', kind: 'sheet', tab: 'Hub', title: 'Print settings', body: printSettingsBody },

  {
    id: 'h-tools-qr', kind: 'sheet', tab: 'Hub', title: 'QR look', body: qrBody,
    footer: a(btn('Save QR look', { icon: 'check', rank: 'main', cls: 'cta' }), K.toast('QR look saved', { then: 'close' })),
  },

  {
    id: 'h-tools-egifts', kind: 'sheet', tab: 'Hub', title: 'E-Gifts', body: egiftsBody,
    footer: a(btn('Add an E-Gift method', { icon: 'plus', rank: 'main', cls: 'cta' }), K.open('h-tools-egift-add')),
  },
  {
    id: 'h-tools-egift-add', kind: 'sheet', tab: 'Hub', title: 'Add an E-Gift method', body: egiftAddBody,
    footer: a(btn('Add method', { icon: 'plus', rank: 'main', cls: 'cta' }), K.add('h-tools-methods', 'h-tools-egift-label', 'h-tools-methods-tpl'), K.toast('Method added', { then: 'close' })),
  },
  { id: 'h-tools-egift-preview', kind: 'sheet', tab: 'Hub', title: 'Guest preview', body: egiftPreviewBody },

  {
    id: 'h-tools-services', kind: 'sheet', tab: 'Hub', title: 'Event services', body: servicesBody,
    footer: a(btn('Go to payment', { icon: 'arrow-right', rank: 'main', cls: 'cta' }), K.toast('This would open checkout')),
  },
  {
    id: 'h-tools-about', kind: 'sheet', tab: 'Hub', title: 'Setnayan AI', body: aboutBody,
    footer: a(btn('Get it', { icon: 'sparkles', rank: 'main', cls: 'cta' }), K.toast('This would open checkout')),
  },
  {
    id: 'h-tools-order', kind: 'sheet', tab: 'Hub', title: 'Order', body: orderBody,
    footer: a(btn('Send your payment', { icon: 'send', rank: 'main', cls: 'cta' }), K.toast('This would open the payment page')),
  },

  {
    id: 'h-tools-live', kind: 'sheet', tab: 'Hub', title: 'Live stream', body: liveBody,
    footer: a(btn('Open the control room', { icon: 'radio', rank: 'main', cls: 'cta' }), K.open('h-tools-control')),
  },
  { id: 'h-tools-control', kind: 'page', tab: 'Hub', title: S.event, sub: 'Live Watch control room', action: airWord(), body: controlBody },
  { id: 'h-tools-control-setup', kind: 'sheet', tab: 'Hub', title: 'Setup', body: setupBody },
  {
    id: 'h-tools-camera-add', kind: 'sheet', tab: 'Hub', title: 'Add a camera', body: cameraAddBody,
    footer: a(btn('Add camera', { icon: 'plus', rank: 'main', cls: 'cta' }), K.add('h-tools-cams', 'h-tools-cam-name', 'h-tools-cams-tpl'), 'data-at="end"', K.toast('Camera channel added.', { then: 'close' })),
  },
  {
    id: 'h-tools-joincards', kind: 'rise', tab: 'Hub', title: 'Join cards', sub: 'Print camera join cards', body: joinCardsBody,
    footer: a(btn('Print', { icon: 'printer', rank: 'main', cls: 'cta' }), K.toast('This would open your printer')),
  },

  { id: 'h-tools-music', kind: 'sheet', tab: 'Hub', title: 'Music', body: musicBody },
  { id: 'h-tools-booth', kind: 'sheet', tab: 'Hub', title: 'Video booth', body: boothBody },
  { id: 'h-tools-held', kind: 'sheet', tab: 'Hub', title: 'Not drawn in this prototype', body: heldBody },
];
