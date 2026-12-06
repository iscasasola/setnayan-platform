// Host › Memories: the tab (approved frame M1, 1 Dec) and every page behind it, each opening on top of the tab.
// Shipped pages read: memories · alaala · alaala/assignments · memories/download-all · memories/thank-you · live ·
// studio/photo-delivery · studio/papic/{crew,crew/poster,moderation,recap}. Sample data only; no price is typed.
import * as K from './kit.mjs';
const { a, btn, ib, st, row, rows, ic } = K;

const S = K.SAMPLE;
const hint = (text, then = '') => K.toast(text, then ? { then } : {});
const label = (word) => `aria-label="${word}"`;
/** A number that changes once "Add 3 photos" is pressed (the same step name everywhere, so every screen agrees). */
const num = (before, after) => a(K.step('h-mem-new', 1, before), 'style="display:inline"') + a(K.step('h-mem-new', 2, after), 'style="display:inline"');
const two = (t, s) => `<span style="display:flex;flex-direction:column;min-width:0"><span>${t}</span><span class="q" style="font-weight:400">${s}</span></span>`;
const acts = (...b) => `<div class="rowf" style="flex-wrap:wrap;margin-top:8px">${b.join('')}</div>`;
const thumbPh = `<div class="ph photo" style="width:56px;height:56px;flex:none"></div>`;

// ───────── the photos (sample). Six days before the day: your own cameras, your supplier, your uploads, your Event Hub ─────────
const HEAD = ['Off', 'On — event day', 'On — everyone, now'];
const ALBUMS = ['All', 'Papic', 'Challenges', 'Event Hub', 'Suppliers', 'Your uploads'];
const PHOTOS = [
  { by: 'Carmina', src: 'Papic', open: 'h-mem-photo-papic' },
  { by: 'Studio Uno', src: 'Suppliers', open: 'h-mem-photo-supplier' },
  { by: 'You', src: 'Your uploads', open: 'h-mem-photo-upload' },
  { by: 'Paolo', src: 'Papic', open: 'h-mem-photo-papic', clip: true },
  { by: 'Cover photo', src: 'Event Hub', open: 'h-mem-photo-hub' },
  { by: 'Studio Uno', src: 'Suppliers', open: 'h-mem-photo-supplier' },
  { by: 'You', src: 'Your uploads', open: 'h-mem-photo-upload' },
  { by: 'Carmina', src: 'Papic', open: 'h-mem-photo-papic' },
  { by: 'Our story', src: 'Event Hub', open: 'h-mem-photo-hub' },
  { by: 'You', src: 'Your uploads', open: 'h-mem-photo-upload' },
  { by: 'Studio Uno', src: 'Suppliers', open: 'h-mem-photo-supplier' },
  { by: 'You', src: 'Your uploads', open: 'h-mem-photo-upload' },
];
const ADDED = [0, 1, 2].map(() => ({ by: 'You', src: 'Your uploads', open: 'h-mem-photo-upload' }));
const inAlbum = (album) => PHOTOS.filter((p) => album === 'All' || p.src === album);
const tile = (p, i) =>
  K.item(`<div class="ph${i % 3 === 1 ? '' : ' photo'}" style="aspect-ratio:1;display:grid;place-items:center" ${K.open(p.open)}>${p.clip ? ic('play', 22) : ''}<span class="pl">${p.by}</span></div>`);
const slug = (album) => `h-mem-g-${album.toLowerCase().replace(/[^a-z]+/g, '-')}`;
const takesNew = (album) => album === 'All' || album === 'Your uploads';
const grid = (album) => {
  const id = slug(album);
  const fresh = takesNew(album) ? a(K.step('h-mem-new', 2, ADDED.map(tile).join('')), 'style="display:contents"') : '';
  const word = inAlbum(album).length ? 'Nothing here matches.' : 'Nothing in this album yet.';
  return `<div data-list="${id}" style="display:grid;grid-template-columns:repeat(3,1fr);gap:3px">${fresh}${inAlbum(album).map(tile).join('')}<p class="q pempty" data-empty="${id}" hidden style="grid-column:1/-1;text-align:center">${word}</p></div>`;
};
const countOf = (album) => (takesNew(album) ? num(String(inAlbum(album).length), String(inAlbum(album).length + ADDED.length)) : K.count(slug(album)));

// ───────── the tab (frame M1): Papic on top · Magazine · Recap · Flash · Thank You · the filter · the photos ─────────
const papicCard = `<div class="card pad col-g">
<div class="rowf"><span style="display:grid;place-items:center;width:40px;height:40px;border-radius:var(--r-full);background:var(--sec);flex:none">${ic('camera')}</span><b class="h2" style="flex:1">Papic</b>${K.select({ id: 'h-mem-head', options: HEAD, on: HEAD[1], views: 'h-mem-head' })}</div>
<div class="q">${K.view('h-mem-head', HEAD[0], 'Guests’ cameras are off')}${K.view('h-mem-head', HEAD[1], 'Guests’ cameras open Sat 12 Dec', true)}${K.view('h-mem-head', HEAD[2], 'Guests’ cameras are open now')}</div>
<div class="rowf" style="align-items:baseline"><b class="hero-n">${num('50', '47')}</b><span class="q">credits left</span></div>
<div class="eq">${a(btn('Add photos', { icon: 'plus', rank: 'main' }), K.open('h-mem-add'))}${a(btn('Get more credits'), K.open('h-mem-credits'))}</div>
<div class="rowf" ${K.open('h-mem-papic')} style="justify-content:space-between;padding-top:4px"><span>All Papic settings</span>${ic('chevron-right', 18)}</div>
</div>`;
const keep = (icon, word, id, on = false) =>
  `<div ${K.open(id)} style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:8px 0;border-radius:var(--r-md);color:var(${on ? '--ink' : '--ink3'})${on ? ';background:var(--card)' : ''}">${ic(icon)}<small>${word}</small></div>`;
const keepsakes = `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px" aria-label="Made from your memories">${keep('book-heart', 'Magazine', 'h-mem-magazine')}${keep('sparkles', 'Recap', 'h-mem-recap')}${keep('zap', 'Flash', 'h-mem-flash')}${keep('clapperboard', 'Thank You', 'h-mem-thankyou', true)}</div>`;
const topRow = `<div class="rowf">${K.select({ id: 'h-mem-album', options: ALBUMS, views: 'h-mem-album' })}
<div style="flex:1;min-width:0;display:flex;flex-direction:column;align-items:center">${ALBUMS.map((al, i) => K.view('h-mem-album', al, `<span>${countOf(al)} photos</span>`, i === 0)).join('')}<span class="q" ${K.open('h-mem-moderation')} style="text-decoration:underline">Needs a look ${K.count('h-mem-mod')}</span></div>
${a(ib('settings', 'fill'), K.open('h-mem-settings'), label('Gallery settings'))}</div>`;
const templates =
  K.tpl('h-mem-tag-tpl', K.item(row({ t: '{{v}}', s: 'Tagged by you', e: a(ib('x'), K.remove('Tag removed'), label('Remove this tag')) }))) +
  K.tpl('h-mem-as-tpl', K.item(row({ t: '{{v}}', s: 'No nudges sent yet', e: `<div class="rowf">${a(btn('Nudge'), hint('Nudge sent'))}${a(ib('x'), K.remove('Removed from this moment'), label('Remove'))}</div>` }))) +
  K.tpl('h-mem-ch-tpl', K.item(row({ t: '{{v}}', s: 'Yours', e: a(ib('x'), K.remove('Challenge removed'), label('Remove this challenge')) })));

export const tab = {
  name: 'Memories',
  title: 'Memories',
  body: `${papicCard}${keepsakes}${topRow}${ALBUMS.map((al, i) => K.view('h-mem-album', al, grid(al), i === 0)).join('')}${templates}`,
  thumb: `${K.step('h-mem-srch', 1, a(ib('search'), K.next('h-mem-srch', 2), label('Search memories')))}${a(
    K.step('h-mem-srch', 2, `${ALBUMS.map((al, i) => a(K.view('h-mem-album', al, K.search(slug(al), 'Search memories'), i === 0), 'style="flex:1;min-width:0;display:grid"')).join('')}${a(ib('x'), K.next('h-mem-srch', 1), label('Close search'))}`),
    'style="display:flex;align-items:center;gap:8px;flex:1;min-width:0"',
  )}`,
};

// ───────── a photo, opened ─────────
const photoPanel = ({ id, title, album, line, tagged, canDelete }) => ({
  id,
  kind: 'sheet',
  tab: 'Memories',
  title,
  body: `<div class="ph photo" style="height:190px;flex:none"></div>
<div class="card pad"><div class="kv"><span>Album</span><b>${album}</b></div><div class="kv"><span>About</span><b>${line}</b></div></div>
<div class="lab">Who is in this photo</div>
${K.list(`${id}-tags`, tagged.map(([n, how]) => K.item(row({ t: n, s: how, e: a(ib('x'), K.remove('Tag removed'), label('Remove this tag')) }))), { emptyWord: 'No one is tagged yet.' })}
<div class="rowf">${a(K.input({ id: `${id}-in`, placeholder: 'Add someone: type a guest’s name', enter: `${id}-go` }), 'style="flex:1;min-width:0"')}${a(btn('Tag', { icon: 'tag' }), `id="${id}-go"`, K.add(`${id}-tags`, `${id}-in`, 'h-mem-tag-tpl'), 'data-at="end"')}</div>
<div class="card rows"><div class="frow"><div class="l">Chapter</div>${K.select({ id: `${id}-chapter`, options: ['Unsorted', 'Engagement shoot'] })}</div>
${K.sw({ label: 'Hide from Memories', sub: 'It’s kept, not deleted. Show it again any time.' })}</div>
${canDelete ? `<div>${a(btn('Delete forever', { icon: 'trash-2', rank: 'link', cls: 'dngr' }), hint('This would ask you first: deleting cannot be undone.'))}</div>` : ''}`,
  footer: a(btn('Share', { icon: 'share', rank: 'main', cls: 'cta' }), hint('This would open your phone’s share sheet')),
});

// ───────── Story Assignments: ten fixed moments, one open at a time ─────────
const MOMENTS = [
  ['Bridal March', 'The entrance', ['Lorna Villanueva']],
  ['Exchange of Vows', 'The promise', []],
  ['Veil &amp; Cord', 'The binding', ['Rosa Santos']],
  ['First Kiss', 'The seal', []],
  ['Leaving the Church', 'The exit', []],
  ['Cocktail Hour', 'The mingling', []],
  ['Newlywed Entrance', 'The reception', []],
  ['First Dance', 'The song', ['Daniel Ramos']],
  ['Cake Cutting', 'The sweetness', []],
  ['Money Dance', 'The celebration', []],
];
const assigned = (n) =>
  K.item(row({ t: n, s: '1 nudge sent', e: `<div class="rowf">${a(btn('Nudge'), hint('Nudge sent'))}${a(ib('x'), K.remove('Removed from this moment'), label('Remove'))}</div>` }));
const moment = ([t, s, who], i) => {
  const id = `h-mem-as-${i + 1}`;
  return `${a(row({ t, s, e: `${K.count(id)} assigned` }), K.next('h-mem-as', i + 1))}${K.step(
    'h-mem-as',
    i + 1,
    `<div data-list="${id}">${who.map(assigned).join('')}<p class="q pempty" data-empty="${id}" hidden>No one tells this story yet.</p></div>
<div class="rowf" style="padding:4px 14px 14px">${a(K.input({ id: `${id}-in`, placeholder: 'Type a guest’s name', enter: `${id}-go` }), 'style="flex:1;min-width:0"')}${a(btn('Assign'), `id="${id}-go"`, K.add(id, `${id}-in`, 'h-mem-as-tpl'), 'data-at="end"')}</div>`,
  )}`;
};

// ───────── Kept alive: the six stages, each with its doors into the real feature ─────────
const TOOLS = K.open('h-tools');
const ARC = [
  ['How it begins', 'The opening', [['Save the Date', TOOLS]]],
  ['What the day actually was', 'The moment', [['Papic', K.open('h-mem-papic')], ['Patiktok', TOOLS]]],
  ['Everyone who couldn’t be there', 'The people', [['Live Watch Cast', TOOLS]]],
  ['The night, told back to you', 'The stories', [['Photo Notes · with Papic', K.open('h-mem-moderation')]]],
  ['Unmistakably yours', 'The look &amp; the sound', [['Mood Board', TOOLS], ['Logo Maker', TOOLS], ['Music Maker', TOOLS], ['Playlist', TOOLS]]],
  ['Your front-page story', 'Kept together', [['Event Hub', K.go('host:Hub')], ['Photo Delivery', K.open('h-mem-drive')], ['Indoor Blueprint', TOOLS]]],
];
const arcRow = ([t, s, chips]) =>
  `<div class="row"><div class="t"><b>${t}</b><span>${s}</span><div class="chips" style="margin-top:8px">${chips.map(([c, to]) => `<span class="chip" ${to}>${c}</span>`).join('')}</div></div></div>`;

// ───────── Memory lane ─────────
const MODES = [
  ['Auto', 'Showing now: the teaser, a join QR and a countdown (set by your event date)'],
  ['Teaser', 'A join QR and a countdown'],
  ['Live', 'Photos as they happen'],
  ['Recap', 'A frozen highlight collage'],
];
const laneTile = (who) =>
  K.item(`<div><div class="ph photo" style="aspect-ratio:1"></div><div class="rowf" style="justify-content:space-between"><div class="t" style="min-width:0"><b class="q">${who}</b></div>${a(ib('eye-off'), K.check(), label('Hide from Memory lane, or show it again'))}</div></div>`, { s: 'open' });
const codeRow = (code, state, s) => K.item(row({ t: code, s: state, e: a(ib('x'), K.remove('Screen code revoked'), label(`Revoke screen code ${code}`)) }), { s });

export const panels = [
  // ── + Add photos (the Papic block's main button)
  {
    id: 'h-mem-add',
    kind: 'sheet',
    tab: 'Memories',
    title: 'Add photos',
    body: `${K.step(
      'h-mem-new',
      1,
      `<div class="col-g"><div><div class="h3">50 credits left</div><div class="q">One photo uses one credit; a short clip uses a little more. Older memories are welcome: the engagement shoot, childhood photos, the proposal clip.</div></div>
<div class="ph" style="height:150px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px">${ic('image-plus', 28)}<span class="q">3 photos chosen</span>${a(btn('Choose photos', { icon: 'images' }), hint('This would open your phone’s photos'))}</div>
${a(btn('Add 3 photos', { icon: 'plus', rank: 'main', cls: 'cta' }), K.next('h-mem-new', 2), hint('3 added to your Memories.'))}</div>`,
    )}${K.step(
      'h-mem-new',
      2,
      `<div class="col-g"><div>${st('3 added to your Memories.', 'ok')}</div>
${rows(row({ t: 'IMG_2041.jpg', s: 'Your uploads', e: 'Added' }), row({ t: 'IMG_2042.jpg', s: 'Your uploads', e: 'Added' }), row({ t: 'IMG_2043.jpg', s: 'Your uploads', e: 'Added' }))}
<div class="card pad"><div class="kv"><span>Credits used</span><b>3</b></div><div class="kv"><span>Credits left</span><b>47</b></div></div>
${a(btn('Done', { icon: 'check', cls: 'cta' }), K.close())}</div>`,
    )}`,
  },
  // ── Get more credits (every price is read from the live price table)
  {
    id: 'h-mem-credits',
    kind: 'sheet',
    tab: 'Memories',
    title: 'Add credits',
    body: `<div class="q">One credit is one camera photo; a short clip uses a little more. Add more any time.</div>
<div class="h3">You have ${num('50', '47')} credits</div>
<div class="card rows"><div class="frow"><div class="l">Size<small>The sizes on sale are read from the price table</small></div>${K.select({ id: 'h-mem-size', options: ['Smallest size', 'Middle size', 'Largest size'] })}</div>
<div class="frow"><div class="l">Price</div>${K.price()}</div>
<div class="frow"><div class="l">New total<small>What you have now plus this size</small></div>${K.price().replace('₱ —', '—')}</div></div>
<div class="q">Credits land once your payment is confirmed.</div>`,
    footer: a(btn('Get credits', { icon: 'plus', rank: 'main', cls: 'cta' }), hint('This would open checkout')),
  },
  // ── All Papic settings (the block's last row)
  {
    id: 'h-mem-papic',
    kind: 'sheet',
    tab: 'Memories',
    title: 'Papic settings',
    body: `${rows(a(row({ t: 'Sat, Dec 12 → Sun, Dec 13, 12 noon', s: 'Your and your suppliers’ cameras', chev: true }), K.open('h-mem-dates')))}
<div class="card pad"><div class="kv"><span>Total</span><b>60</b></div><div class="kv"><span>Used</span><b>${num('10', '13')}</b></div><div class="kv"><span>Remaining</span><b>${num('50', '47')}</b></div></div>
<div class="lab">Settings</div>
<div class="card rows">
<div class="frow"><div class="l">Filter<small>One look for your whole event, on every camera</small></div>${K.select({ id: 'h-mem-filter', options: ['Original', 'Retro', 'Mono', 'Cine', 'Lomo'] })}</div>
${K.sw({ label: 'Credits per guest', sub: 'Cap how much each guest may take from the one pot' })}
<div class="row" ${K.go('host:Guests')}><div class="t"><b style="white-space:normal">Each guest’s camera is on their guest card</b><span>Their own number · face tagging · face blocking</span></div>${ic('chevron-right', 18)}</div>
${K.sw({ label: 'Face tagging', sub: 'Finding people in photos', on: true })}
<div class="frow"><div class="l">Face blocking<small>Each guest chooses on their own guest card. Their choice is always honoured.</small></div></div>
<div style="display:flex;flex-direction:column;gap:8px;padding:12px 14px"><div style="font-weight:500">Photos from guests’ phones</div>${K.pills('h-mem-phone', ['Right away', 'After I check'])}</div>
</div>
<div class="card rows">
${a(row({ t: 'One code for everyone', s: 'Print it, or show it at the door', e: a(btn('Copy', { icon: 'copy' }), hint('Link copied')), chev: true }), K.open('h-mem-code'))}
${a(row({ t: 'Photo moderation', s: 'Approve, hide or report a photo', e: `${K.count('h-mem-mod')} to check`, chev: true }), K.open('h-mem-moderation'))}
</div>
<div class="lab">Challenges · what your guests see · ${K.count('h-mem-ch')}</div>
${K.list(
  'h-mem-ch',
  [
    ['A photo with the newlyweds on the dance floor', 'Yours'],
    ['The table with the loudest laugh', 'Recommended'],
    ['Your best “first dance” face', 'Recommended'],
  ].map(([t, s]) => K.item(row({ t, s, e: a(ib('x'), K.remove('Challenge removed'), label('Remove this challenge')) }))),
  { emptyWord: 'No challenges yet. Write your own below.' },
)}
<div class="rowf">${a(K.input({ id: 'h-mem-ch-in', placeholder: 'Write your own', enter: 'h-mem-ch-go' }), 'style="flex:1;min-width:0"')}${a(btn('Add challenge', { icon: 'plus' }), 'id="h-mem-ch-go"', K.add('h-mem-ch', 'h-mem-ch-in', 'h-mem-ch-tpl'), 'data-at="end"')}</div>`,
  },
  {
    id: 'h-mem-dates',
    kind: 'sheet',
    tab: 'Memories',
    title: 'Change dates',
    body: `<div class="q">These dates fill in by themselves: up to 6 months before your day, then 12 hours after it ends. Change them to open your cameras earlier or later.</div>
${K.input({ id: 'h-mem-d-start', label: 'Start day', type: 'date', value: '2026-12-12', required: true })}
${K.input({ id: 'h-mem-d-time', label: 'Start time', type: 'time', value: '00:00', required: true })}
${K.input({ id: 'h-mem-d-end', label: 'End day', type: 'date', value: '2026-12-13', required: true })}`,
    footer: a(btn('Save dates', { icon: 'check', rank: 'main', cls: 'cta' }), K.submit(), K.toast('Dates saved', { then: 'close' })),
  },
  // ── ⚙ Gallery settings (the gear beside the filter)
  {
    id: 'h-mem-settings',
    kind: 'sheet',
    tab: 'Memories',
    title: 'Gallery settings',
    body: `<div class="card rows">
${K.sw({ label: 'Follow the moments in order', sub: 'On: grouped by your schedule. Off: one stream, newest first.' })}
${a(row({ t: 'Select photos', s: 'Tag, hide or delete several at once', lead: ic('square-check') }), hint('This would let you pick several photos', 'close'))}
<div style="display:flex;flex-direction:column;gap:8px;padding:12px 14px"><div style="font-weight:500">Who sees what</div>${K.pills('h-mem-who', ['Only tagged', 'Share all memories'])}</div>
${a(row({ t: 'Memory lane', s: 'Project the day’s photos at the venue as they’re shot', chev: true }), K.open('h-mem-lane'))}
${a(row({ t: 'Send a copy to your Google Drive', s: 'Every photo lands in your own Drive too', chev: true }), K.open('h-mem-drive'))}
${a(row({ t: 'Download all', s: 'Zips by chapter, with each size shown first', chev: true }), K.open('h-mem-download'))}
${a(row({ t: 'Kept alive', s: 'Your wedding’s story, stage by stage', chev: true }), K.open('h-mem-alive'))}
<div class="frow"><div class="l">Keep full resolution<small>Off · after the window we keep the 720p copy</small></div>${a(btn(`Turn on · ${K.price()}/yr`), hint('This would open checkout'))}</div>
</div>`,
  },
  // ── the keepsake row
  {
    id: 'h-mem-magazine',
    kind: 'sheet',
    tab: 'Memories',
    title: 'Photo Notes Magazine',
    body: `<div class="h3">Your day as a keepsake magazine</div>
<div class="q">${num('12', '15')} photos and 1 kwento from your guests, in the order it all happened. Just for the two of you.</div>
<div class="ph photo" style="height:170px;flex:none;display:grid;place-items:center">${ic('book-heart', 36)}</div>
<div class="q">Para sa inyo lang: this private edition shows your photos unblurred.</div>`,
    footer: a(btn('Download your magazine (PDF)', { icon: 'book-heart', rank: 'main', cls: 'cta' }), hint('This would download your magazine as a PDF')),
  },
  {
    id: 'h-mem-recap',
    kind: 'sheet',
    tab: 'Memories',
    title: 'Your Recap',
    body: `<div class="lab">What’s in your recap</div>
<div class="card pad" style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;text-align:center"><div><b class="h2">${num('12', '15')}</b><div class="q">photos</div></div><div><b class="h2">1</b><div class="q">message</div></div><div><b class="h2">6</b><div class="q">guests</div></div></div>
${K.step(
  'h-mem-rc',
  1,
  `<div class="card pad col-g"><div><div class="h3">Your recap is private</div><div class="q">Only you can see this page until you publish it.</div></div>${a(btn('Publish my recap', { icon: 'globe', rank: 'main' }), K.next('h-mem-rc', 2), hint('Your recap is public'))}</div>`,
)}${K.step(
  'h-mem-rc',
  2,
  `<div class="card pad col-g"><div>${st('Your recap is public', 'ok')}<div class="q">Anyone with the link can view it. You can take it down anytime.</div></div><div class="rowf" style="flex-wrap:wrap">${a(btn('View public recap', { icon: 'external-link' }), hint('This would open your public recap'))}${a(btn('Make it private', { icon: 'lock' }), K.next('h-mem-rc', 1), hint('Your recap is private again'))}</div></div>`,
)}
<div class="card rows">
${K.sw({ label: 'Let Setnayan feature this recap on our Facebook and Instagram', sub: 'Only ever posted after your event, and only while your recap page is public' })}
${a(row({ t: 'Your keepsake magazine', s: 'The full, private edition. Para sa inyo lang.', chev: true }), K.open('h-mem-magazine'))}
</div>`,
  },
  {
    id: 'h-mem-flash',
    kind: 'sheet',
    tab: 'Memories',
    title: 'This day, as a flash',
    body: `${K.empty({ fact: 'Not ready yet', line: 'This event’s flash plays the day back through every camera that was there. It opens once enough moments are gathered, and it fills as your cameras shoot.' })}`,
    footer: a(btn('Close', { cls: 'cta' }), K.close()),
  },
  {
    id: 'h-mem-thankyou',
    kind: 'rise',
    tab: 'Memories',
    title: 'Thank-You Video',
    sub: 'Made on your phone, saved to it',
    body: `${K.step(
      'h-mem-ty',
      1,
      `<div class="col-g"><div class="card pad"><div class="kv"><span>Photos cleared to share</span><b>9 photos</b></div><div class="kv"><span>Length</span><b>45 seconds</b></div><div class="kv"><span>Music</span><b>“Golden Hour”</b></div></div>
<div class="q">The film is made on your phone and saved to it.</div>
${a(btn('Make the film', { icon: 'film', rank: 'main', cls: 'cta' }), K.next('h-mem-ty', 2))}</div>`,
    )}${K.step(
      'h-mem-ty',
      2,
      `<div class="col-g"><div class="h2">Making your film…</div><div class="prog"><i style="width:62%"></i></div>
<div class="q">This happens on your phone, so keep this screen open.</div>
<div class="ph" style="height:260px"></div>
${a(btn('Skip to the finished film', { rank: 'link' }), K.next('h-mem-ty', 3))}</div>`,
    )}${K.step(
      'h-mem-ty',
      3,
      `<div class="col-g"><div>${st('Your film is ready.', 'ok')}</div>
<div class="ph photo" style="height:300px;display:grid;place-items:center" ${hint('Playing your film')}>${ic('play', 40)}</div>
${a(btn('Save to my phone', { icon: 'share', rank: 'main', cls: 'cta' }), hint('Saved to your phone'))}
${a(btn('Make it again', { icon: 'film', cls: 'cta' }), K.next('h-mem-ty', 1))}</div>`,
    )}`,
  },
  // ── Kept alive, and Story Assignments behind it
  {
    id: 'h-mem-alive',
    kind: 'rise',
    tab: 'Memories',
    title: 'Kept alive',
    body: `<div class="h2">Your wedding, kept alive.</div>
<div class="lab">Most storied moments</div>
<div class="rowf">${[1, 1, 1].map((n, i) => `<div class="ph${i === 1 ? '' : ' photo'}" style="height:96px;flex:1;display:flex;align-items:flex-start;justify-content:flex-end;padding:6px" ${K.open('h-mem-photo-papic')}><span class="badge">${n}</span></div>`).join('')}</div>
<div class="card rows">${ARC.map(arcRow).join('')}</div>
<div class="rowf"><span class="lab" style="flex:1">Mga Boses · what your guests are saying</span>${a(btn('See all', { rank: 'link' }), K.open('h-mem-moderation'))}</div>
${rows(row({ t: '“Bagay na bagay kayong dalawa.”', s: 'Lorna Villanueva' }))}
${rows(a(row({ t: 'Story Assignments', s: 'Ask the right person to tell each story', chev: true }), K.open('h-mem-assign')))}`,
    footer: a(btn('Add to your Memories', { icon: 'plus', rank: 'main', cls: 'cta' }), TOOLS),
  },
  {
    id: 'h-mem-assign',
    kind: 'sheet',
    tab: 'Memories',
    title: 'Story Assignments',
    body: `<div class="q">Ten moments of the day. Tap one to see who tells its story, nudge them, or add a guest.</div><div class="card rows">${MOMENTS.map(moment).join('')}</div>`,
  },
  // ── Photos to Drive, Download all
  {
    id: 'h-mem-drive',
    kind: 'sheet',
    tab: 'Memories',
    title: 'Photos to Drive',
    body: `<div class="card pad" style="display:flex;flex-direction:column;gap:6px"><div class="h3">Your photos stay. Full resolution has a window.</div><div class="q">Every photo is kept in your Memories for life. Full-size originals are kept for the months your plan gives, then the 720p copy stays. Your Drive folder is yours: we only add to it.</div></div>
<div><div class="lab">Sync mode</div><div class="h3">How should photos reach your Drive?</div></div>
<div data-pills="h-mem-sync" style="display:flex;flex-direction:column;gap:8px">
<div class="opt on" data-pill="Review then release">${ic('shield-check')}${two('Review then release', 'You stay in control')}</div>
<div class="opt" data-pill="Sync live during the event">${ic('radio')}${two('Sync live during the event', 'See your archive fill up live')}</div>
</div>
${rows(
  row({ t: 'Google Drive', s: '<span id="h-mem-drive-acct">Connected · carmina@example.com</span>', e: a(btn('Disconnect', { icon: 'unlink-2' }), K.set('h-mem-drive-acct', 'Not connected'), hint('Drive disconnected. Your files in Drive are still yours.')) }),
  row({ t: 'Folder', s: `Setnayan · ${S.event} · 2026-12-12` }),
)}
${K.view(
  'h-mem-sync',
  'Review then release',
  `<div class="col-g"><div><div class="h3">Ready when you are</div><div class="q" id="h-mem-release">Setnayan is holding your photos. Release the full archive to your Drive in one pass.</div></div>${a(btn('Release to Drive', { icon: 'cloud-upload', rank: 'main', cls: 'cta' }), K.set('h-mem-release', 'Release started. Uploads begin in the background.', 'ok'), hint('Release started'))}</div>`,
  true,
)}${K.view('h-mem-sync', 'Sync live during the event', `<div class="card pad"><div class="h3">Live sync is on</div><div class="q">Photos will land in your Drive as they arrive in Setnayan. Nothing to press on the day.</div></div>`)}`,
  },
  {
    id: 'h-mem-download',
    kind: 'sheet',
    tab: 'Memories',
    title: 'Download all',
    body: `<div>${num('12', '15')} photos and clips · about ${num('48 MB', '60 MB')} in 2 zips.</div>
<div class="q">One zip set per chapter, then Unsorted. Each zip is made when you press it; location data is removed.</div>
<div class="lab">Your zips</div>
<div class="card rows">${[
  ['h-mem-zip-1', 'Engagement shoot', '7 photos · about 28 MB'],
  ['h-mem-zip-2', 'Unsorted', `${num('5', '8')} photos · about ${num('20 MB', '32 MB')}`],
]
  .map(([id, t, s]) => `<div class="row"><div class="t"><b>${t}</b><span>${s}</span><div>${a(st('Not made yet', 'q'), `id="${id}"`)}</div></div>${a(btn('Make zip', { icon: 'folder-down' }), K.set(id, 'Saved', 'ok'), hint('Zip made and saved to this phone'))}</div>`)
  .join('')}</div>`,
  },
  // ── Photo moderation
  {
    id: 'h-mem-moderation',
    kind: 'sheet',
    tab: 'Memories',
    title: 'Photo moderation',
    body: `<div class="lab">Photos from your cameras · ${K.count('h-mem-mod')} to check</div>
${K.list(
  'h-mem-mod',
  [
    ['Paolo Santos', 'Held back by the content screen'],
    ['Carmina Reyes', 'Held back by the content screen'],
  ].map(([n, why]) =>
    K.item(`<div class="row" style="align-items:flex-start">${thumbPh}<div class="t"><b>${n}</b><span>${why}</span>${acts(a(btn('Approve', { icon: 'check' }), K.remove('Approved. It shows in Memories.')), a(btn('Hide', { icon: 'eye-off' }), K.remove('Hidden from Memories')), a(btn('Delete forever', { rank: 'link', cls: 'dngr' }), hint('This would ask you first: deleting cannot be undone.')))}</div></div>`),
  ),
  { emptyWord: 'Nothing needs a look.' },
)}
<div class="lab">Photo Notes · stories from your guests · ${K.count('h-mem-notes')}</div>
${K.list(
  'h-mem-notes',
  [
    ['Bea Villanueva', '“Hindi na ako makapaghintay sa Sabado!”'],
    ['Miguel Santos', '“Kita-kits sa kasal, pare.”'],
  ].map(([n, quote]) =>
    K.item(`<div class="row" style="align-items:flex-start"><div class="t"><b>${n} · on a photo</b><span>${quote}</span>${acts(a(btn('Approve', { icon: 'check' }), K.remove('Story approved')), a(btn('Reject'), K.remove('Story rejected')), a(btn('Show on Memory lane', { icon: 'monitor-play' }), hint('It will show on Memory lane')))}</div></div>`),
  ),
  { emptyWord: 'No stories are waiting.' },
)}
<div class="lab">Blocked guests for this wedding</div>
${K.list('h-mem-blocked', [], { emptyWord: 'No one is blocked.' })}`,
  },
  // ── Memory lane (the venue screen)
  {
    id: 'h-mem-lane',
    kind: 'rise',
    tab: 'Memories',
    title: 'Memory lane',
    sub: 'Your guests’ photos on the venue screen',
    body: `<div class="card rows">
<div class="frow"><div class="l">Memory lane mode${MODES.map(([m, line], i) => K.view('h-mem-mode', m, `<small>${line}</small>`, i === 0)).join('')}</div>${K.select({ id: 'h-mem-mode', options: MODES.map((m) => m[0]), views: 'h-mem-mode' })}</div>
<div class="frow q" style="flex-wrap:wrap;gap:6px 14px"><span>On Memory lane <b>${K.count('h-mem-lane-tiles', 'open')}</b></span><span>Hidden <b>${K.count('h-mem-lane-tiles', 'done')}</b></span><span>Screens connected <b>${K.count('h-mem-lane-codes', 'claimed')}</b></span></div>
</div>
<div class="card rows">
${K.sw({ label: 'On guests’ phones', sub: 'Venue screens and your guests’ own phones while the event is on', on: true })}
<div class="frow"><div class="l">Photos shown</div>${a(K.input({ id: 'h-mem-lane-n', type: 'number', value: '24' }), 'style="width:92px"')}</div>
<div class="frow"><div class="l">Layout</div>${K.select({ id: 'h-mem-lane-layout', options: ['Mosaic', 'Grid', 'Hero', 'Polaroid'] })}${a(btn('Save'), hint('Display saved'))}</div>
</div>
<div class="lab">Screen codes</div>
${K.list('h-mem-lane-codes', [codeRow('K7M2QD', 'On a screen', 'claimed'), K.step('h-mem-gen', 2, codeRow('R4T9WX', 'Unclaimed · enter it on the screen', 'unclaimed'))], { emptyWord: 'No screen codes yet.' })}
<div class="q">Projector: open /wall on any TV or projector browser and enter a screen code.</div>
${K.step('h-mem-gen', 1, a(btn('Generate screen code', { icon: 'plus', rank: 'main', cls: 'cta' }), K.next('h-mem-gen', 2), hint('Screen code made')))}
<div class="lab">On Memory lane now · newest first</div>
<div data-list="h-mem-lane-tiles" style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">${['Carmina', 'Paolo', 'Carmina'].map(laneTile).join('')}</div>
<div class="lab">Guest Stories (Photo Notes)</div>
<div class="card rows">
${K.sw({ label: 'Flash to Memory lane', sub: 'Flash stories post by themselves; longer stories go to review first', on: true })}
${a(row({ t: 'Stories waiting', s: 'Approve, reject or show on Memory lane', e: K.count('h-mem-notes'), chev: true }), K.open('h-mem-moderation'))}
</div>`,
  },
  // ── the shared code and its poster
  {
    id: 'h-mem-code',
    kind: 'sheet',
    tab: 'Memories',
    title: 'One code for everyone',
    body: `<div style="display:grid;place-items:center;padding:4px 0"><div class="card" style="padding:12px;display:grid">${ic('qr-code', 132)}</div></div>
<div><div class="h3">Print it, or show it at the door</div><div class="q">Anyone who scans it gets a camera and shoots from your shared credits. Each guest’s own invite QR is their camera too.</div></div>
<div class="q">Anyone holding this code can shoot. Reprint from a fresh code if it ends up somewhere you didn’t intend.</div>
${a(btn('Copy link', { icon: 'copy', cls: 'cta' }), hint('Link copied'))}`,
    footer: a(btn('Print the poster', { icon: 'printer', rank: 'main', cls: 'cta' }), K.open('h-mem-poster')),
  },
  {
    id: 'h-mem-poster',
    kind: 'rise',
    tab: 'Memories',
    title: 'Print your Papic poster',
    body: `<div class="card pad ctr" style="display:flex;flex-direction:column;gap:12px">
<div class="lab">Be our photographer</div>
<div class="h2">${S.event}</div>
<div class="q">${S.date}</div>
<div style="display:grid;place-items:center">${ic('qr-code', 180)}</div>
<div>Point your camera at the code. Your phone becomes a camera for the day.</div>
<div class="q">Every photo lands in our Memories. Shoot anything: the candids are the best part.</div>
</div>
<div class="q">Print this page, or save it as a PDF. One code: everyone scans the same one.</div>`,
    footer: a(btn('Print', { icon: 'printer', rank: 'main', cls: 'cta' }), hint('This would open your printer')),
  },
  // ── a photo, opened (one per kind of file)
  photoPanel({ id: 'h-mem-photo-papic', title: 'Carmina Reyes', album: 'Papic', line: 'Shot on your camera', tagged: [['Paolo Santos', 'Face match'], ['Bea Villanueva', 'Face match']], canDelete: true }),
  photoPanel({ id: 'h-mem-photo-supplier', title: 'Studio Uno', album: 'Suppliers', line: 'Delivered by your supplier', tagged: [['Carmina Reyes', 'Face match'], ['Paolo Santos', 'Face match']], canDelete: false }),
  photoPanel({ id: 'h-mem-photo-upload', title: 'Your upload', album: 'Your uploads', line: 'Added by you', tagged: [['Ana Reyes', 'Tagged by you']], canDelete: true }),
  photoPanel({ id: 'h-mem-photo-hub', title: 'Event Hub file', album: 'Event Hub', line: 'Used on your Event Hub', tagged: [], canDelete: false }),
];
