// Guest › the ONE link: the Event Hub of the sample event, seen by Ana Reyes (coming, Table 1, plus one Rafael Torres).
// A guest never signs in. Everything opens ON TOP of the Event Hub and closes back to it.
// Drawings read: event_hub_one_page_and_desktop_2026-10-15 (the one page and its order), event_hub_exit_and_leave_2026-12-03
// (Me, Leave this event, after leaving), papic_camera_complete_2026-10-24 (the camera). Shipped pages read: app/[slug] (page, Me,
// invite/reply, invite/enter, find-seat, everyone, pabuya, request, venue, avatar, print), app/papic (guest, pool, decorate),
// app/live, app/live/screen, app/wall/[eventId]. Left out on purpose (not screens): /[slug]/cached/[key], /papic/(.)pool,
// /papic/(.)decorate, /papic/[...rest]. Sample data only; no Setnayan price is shown to a guest.
import * as K from './kit.mjs';
const { a, btn, ib, st, row, rows, ic } = K;

const S = K.SAMPLE;
const ME = S.guests[0]; // Ana Reyes
const PLUS = ME.plus; // Rafael Torres
const DAY = 'December 12, 2026';
const COUPLE = S.event; // HTML
const COUPLE_T = S.eventPlain; // for toasts and typed values
const label = (word) => `aria-label="${word}"`;

// ───────── small helpers (house classes only) ─────────
const lab = (w) => `<div class="lab">${w}</div>`;
const q = (w, center = false) => `<p class="q" style="margin:0${center ? ';text-align:center' : ''}">${w}</p>`;
const p = (w, center = false) => `<p style="margin:0${center ? ';text-align:center' : ''}">${w}</p>`;
/** A serif heading in the couple's own type (the hub head's own h1). */
const serif = (w, center = false) => `<div class="hhead" style="min-height:0;padding:0${center ? ';justify-content:center;text-align:center' : ''}"><h1>${w}</h1></div>`;
const card = (...h) => `<div class="card pad col-g">${h.join('')}</div>`;
const cardC = (...h) => `<div class="card pad col-g" style="align-items:center;text-align:center">${h.join('')}</div>`;
const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
const pic = (word, h, more = '') => `<div class="ph photo" style="height:${h}px;aspect-ratio:auto;margin:0;${more}"><span class="pl">${word}</span></div>`;
const qr = (size) => `<div class="ph" style="width:${size}px;height:${size}px;aspect-ratio:auto;margin:0;flex:none;display:grid;place-items:center">${ic('qr-code', Math.round(size / 2.4))}</div>`;
/** A row that is a door: icon, two lines that may wrap, a chevron. */
const door = (icon, t, s, attrs) => `<div class="row" ${attrs}>${ic(icon)}<div class="t"><b>${t}</b>${s ? `<span style="white-space:normal">${s}</span>` : ''}</div>${ic('chevron-right', 18)}</div>`;
/** A row that only states a fact (no press): two lines that may wrap. */
const fact = (t, s, e = '') => `<div class="row"><div class="t"><b style="white-space:normal">${t}</b>${s ? `<span style="white-space:normal">${s}</span>` : ''}</div>${e ? `<div class="e">${e}</div>` : ''}</div>`;
/** What the guest last answered, shown wherever the Hub says it: both looks are drawn, the reply switches them everywhere. */
const said = (yes, no) => K.view('g-said', 'coming', yes, true) + K.view('g-said', 'declined', no);
/** A button that also sets the answer shown on the Hub (coming | declined). */
const answers = (answer, html) => `<div data-pills="g-said" style="display:contents">${a(html, `data-pill="${answer}"`)}</div>`;
const stack = (...h) => `<div class="col-g">${h.join('')}</div>`;

// ───────── the cover (the couple's theme: no app header, no account button, no glow) ─────────
const cover = `<div class="hcover" style="padding-top:16px;padding-bottom:12px"><div class="ov1">Together with their families</div><div class="mono">C&amp;P</div><h1>${COUPLE}</h1><div class="dt">Saturday, ${DAY} · ${S.venue}</div></div>`;

// ───────── Home: the one page (Home's scenes → Details' scenes → the entourage → Story → the footer) ─────────
const replyCard = cardC(
  said(`${serif('You’re coming ✓', true)}${q(`2 seats · you and ${PLUS}`, true)}`, `${serif('You can’t make it', true)}${q('Thank you for letting us know.', true)}`),
  a(btn('Change my reply', { icon: 'pencil' }), K.next('g-reply', 1), K.open('g-reply')),
);
const home = stack(
  replyCard,
  p(`We’d love to celebrate with you on <b>${DAY}</b> — at <b>${S.venue}</b>. You’re joining us as <b>Guest</b> · Bride’s side.`),
  `<div class="col-g" style="align-items:center;padding:8px 0">${lab('A note from us')}${serif('“We can’t wait to celebrate with you”', true)}</div>`,
  cardC(lab('Until we say ‘I do’'), serif(String(S.daysToGo), true), q('days to go', true), a(btn('Add to calendar', { icon: 'calendar-plus' }), K.toast('Calendar file saved. Open it to add the date.'))),
  lab('E-Gifts'),
  rows(door('gift', 'E-Gifts', 'The digital money dance — straight to the couple.', K.open('g-egifts'))),
  lab('Event details'),
  `<div class="card pad">${kv('Date', DAY)}${kv('Ceremony', S.venue)}${kv('Reception', S.venue)}${kv('Your role', 'Guest')}${kv('Side', 'Bride’s side')}</div>`,
  lab('The program'),
  serif('The run of show'),
  rows(...S.schedule.map(([time, what]) => `<div class="row"><span class="lab" style="width:72px;flex:none">${time}</span><div class="t"><b>${what}</b></div></div>`)),
  lab('The venue'),
  pic(`${S.venue} · the venue’s photo`, 150),
  `<div class="card pad col-g">${serif(S.venue)}${q(`${S.city} · ceremony and reception`)}${pic('Map', 110, 'display:grid;place-items:center')}
<div class="rowf">${a(btn('Get directions', { icon: 'navigation' }), K.open('g-directions'))}</div></div>`,
  rows(
    door('footprints', 'Walk the room', 'The venue in 3D, with your table', K.open('g-venue')),
    door('map', 'Find your seat', `${ME.table} · who sits with you`, K.open('g-find-seat')),
  ),
  lab('Dress with us'),
  card(serif('Formal'), q('Barong or suit · long dress. Soft neutrals and greens.')),
  lab('The entourage'),
  serif('Standing with us'),
  rows(
    fact('Maid of Honor &amp; Best Man', 'Bea Villanueva · Daniel Ramos'),
    fact('Principal Sponsors', 'Mr. &amp; Mrs. Ramon Dela Cruz · Mr. &amp; Mrs. Luis Reyes'),
    door('users', 'Everyone who will be there', 'The entourage, and everyone else coming', K.open('g-everyone')),
  ),
  lab('Our love story'),
  serif('How it started'),
  pic('Their photo', 170),
  p('We met in line for coffee on a rainy Tuesday. Six years later, we are still talking.'),
  `<div class="rowf" style="justify-content:center;gap:16px;padding-top:8px">${a(btn('Share', { icon: 'share-2', rank: 'link' }), K.toast('Link copied'))}${a(btn('Report this page', { icon: 'flag', rank: 'link' }), K.open('g-report'))}</div>`,
  `<div class="lab" style="text-align:center">Made with Setnayan</div>`,
);

// ───────── Memories: photos of you · your shots · everyone's photos · Memory lane ─────────
const memories = stack(
  serif('Memories'),
  lab('Memories of you'),
  `<div class="card rows"><div style="padding:14px">${q('No one has tagged you yet — your photos appear here as they’re taken.')}</div>${door('scan-face', 'Add your face so your photos find you', 'One quick selfie · this event only', K.open('g-face'))}</div>`,
  lab('Your shots'),
  card(
    `<div class="rowf" style="align-items:baseline">${serif(K.count('g-shots'))}<span class="q">from this phone · in this event’s Memories</span></div>`,
    `<div class="rowf" style="flex-wrap:wrap">${a(btn('Open the camera', { icon: 'camera', rank: 'main' }), K.open('g-papic'))}${a(btn('See your shots', { icon: 'images' }), K.open('g-myshots'))}</div>`,
  ),
  lab('Everyone’s photos'),
  `<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px">${['Studio Uno', 'Carmina', 'Paolo'].map((by) => `<div class="ph photo" ${K.open('g-pool')} style="aspect-ratio:1;height:auto;margin:0"><span class="pl">${by}</span></div>`).join('')}</div>`,
  rows(door('images', `${COUPLE} — all Memories`, 'Every photo and clip the crew and guests have captured so far', K.open('g-pool'))),
  lab('Memory lane'),
  `<div class="card pad">${q('Memory lane is warming up — photos appear here the moment they’re taken.')}</div>`,
  lab('Made from the photos'),
  rows(
    door('sticker', 'Decorate a photo', 'A filter, stickers and a caption, for the hosts’ Memories', K.open('g-decorate')),
    door('printer', 'Print keepsake', 'The story of the day, on paper', K.open('g-print')),
  ),
);

// ───────── Me: the approved Me (3 Dec): invitation · ticket · table · reply · the record · sign out ─────────
const me = stack(
  `<div class="hcover" style="padding:4px 0 0"><div class="ov1">Your invitation</div><h1>${ME.n}</h1><div class="dt">${DAY}</div></div>`,
  `<div class="card pad">${kv('Ceremony', S.venue)}${kv('Reception', S.venue)}${kv('Arrive by', S.schedule[0][0])}</div>`,
  rows(door('bookmark', 'Keep this invitation', 'Your ticket and the photos of you, on every phone.', K.open('user-signin'))),
  lab('Your ticket'),
  `<div class="card pad rowf" ${K.open('g-pass')} style="gap:14px">${qr(72)}<div style="flex:1;min-width:0"><div class="h2 hserif">${ME.n}</div>${q('Show this at the door.')}</div>${ic('chevron-right', 18)}</div>`,
  lab('Your table'),
  cardC(serif(ME.table, true), a(btn('Find your seat', { icon: 'map' }), K.open('g-find-seat'))),
  cardC(
    said(`${serif('You’re coming ✓', true)}${q('2 seats', true)}`, `${serif('You can’t make it', true)}${q('Changed your plans?', true)}`),
    a(btn('Change my reply', { icon: 'pencil' }), K.next('g-reply', 1), K.open('g-reply')),
  ),
  lab('Your guests'),
  rows(`<div class="row">${ic('user-round')}<div class="t"><b>${PLUS}</b><span>Coming with you</span></div>${a(btn('Send their invite', { icon: 'send' }), K.toast(`${PLUS.split(' ')[0]}’s invite link is copied. Send it in any chat.`))}</div>`),
  rows(`<div class="row" ${K.open('g-face')}>${ic('scan-face')}<div class="t"><b>Face tagging</b><span class="st q" id="g-face-word">Off</span></div>${ic('chevron-right', 18)}</div>`),
  `<div class="card">${K.sw({ label: 'Keep a record', sub: 'We keep a record of when you open your invitation or scan your code at this event.', on: true })}</div>`,
  `<div style="display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center">${K.step('g-out', 1, a(btn('Sign out of this invitation', { icon: 'log-out' }), K.next('g-out', 2)))}${K.step(
    'g-out',
    2,
    `${p('You’ll need your invitation link or your QR to get back in.', true)}<div class="rowf" style="justify-content:center;padding-top:8px">${a(btn('Stay'), K.next('g-out', 1))}${a(btn('Sign out', { icon: 'log-out' }), K.next('g-out', 1), K.toast('Signed out on this phone. Your invitation link brings you back.'))}</div>`,
  )}</div>`,
  lab('Screens at the venue · prototype only'),
  rows(
    door('monitor-play', 'Connect a screen', 'A screen at the venue, paired with a code', K.open('g-live')),
    door('tv', 'The screen itself', 'What a paired screen shows', K.open('g-live-screen')),
    door('images', 'Memory lane', 'The live photo wall on a venue screen', K.open('g-wall')),
  ),
  lab('Other people’s views · prototype only'),
  rows(
    door('door-open', 'Leave this event', 'Only a guest who is signed in to a Setnayan account sees this', K.open('g-leave')),
    door('hourglass', 'Your request', 'What someone who asked to join sees while the couple checks', K.open('g-request')),
  ),
);

const cell = (icon, word, attrs, on = false) => `<div class="c${on ? ' on' : ''}" ${attrs}>${ic(icon)}<span>${word}</span></div>`;
export const tab = {
  name: 'Event Hub',
  top: cover,
  body: K.view('g-hub', 'Home', home, true) + K.view('g-hub', 'Memories', memories) + K.view('g-hub', 'Me', me),
  nav: `<nav class="hnav" data-pills="g-hub">${cell('house', 'Home', 'data-pill="Home"', true)}${cell('images', 'Memories', 'data-pill="Memories"')}${cell('camera', 'Camera', K.open('g-papic'))}${cell('user', 'Me', 'data-pill="Me"')}</nav>`,
};

// ───────── the ticket (one picture, used on the landing step and in the pass) ─────────
const ticket = (size) =>
  cardC(lab('Guest ticket'), qr(size), `<div class="h2 hserif">${ME.n}</div>`, q(`${COUPLE} · Saturday, ${DAY} · ${S.venue}`, true));
const HOW = ['Save it to your photos.', 'Show it at the door.', 'On December 12 it will also show your seat.'];
const howTo = `${lab('How to use it')}<div class="card pad">${HOW.map((l, i) => kv(String(i + 1), l)).join('')}</div>`;
const MEALS = ['No preference', 'Beef', 'Chicken', 'Fish', 'Vegetarian', 'Vegan', 'Kids'];

// ───────── /[slug]/invite/reply (sheet) with /[slug]/invite/enter as its last step (the guest's own landing: the reply returns here) ─────────
const replyForm = stack(
  serif('Will you celebrate with us?'),
  K.pills('g-ans', ['Joyfully accepts', 'Regretfully declines']),
  K.view(
    'g-ans',
    'Joyfully accepts',
    stack(
      q('2 seats are held for you: yours and one guest’s.'),
      K.input({ id: 'g-plus-name', label: 'Who are you bringing?', value: PLUS }),
      `<div class="card">${K.sw({ label: 'They’re coming', on: true })}<div class="frow"><div class="l">Your meal preference</div>${K.select({ id: 'g-meal', options: MEALS })}</div></div>`,
      K.input({ id: 'g-diet', label: 'Your dietary notes', placeholder: 'halal · nut allergy · …' }),
      K.input({ id: 'g-song', label: 'A song to get you dancing (optional)', placeholder: 'Song' }),
      K.input({ id: 'g-artist', label: 'Who sings it?', placeholder: 'Artist' }),
      `<div class="card">${K.sw({ label: 'Want to be tagged in the photos?', sub: 'Yes means one quick selfie on the day, so your photos find you.', on: true })}</div>`,
      K.area({ id: 'g-note-yes', label: 'A note to the couple (optional)', placeholder: 'Anything you’d like the couple to know.' }),
      answers('coming', a(btn('Send my reply', { icon: 'send', rank: 'main', cls: 'cta' }), K.next('g-reply', 2), K.toast('Reply sent'))),
    ),
    true,
  ),
  K.view(
    'g-ans',
    'Regretfully declines',
    stack(
      K.area({ id: 'g-note-no', label: 'A note to the couple (optional)', placeholder: 'Anything you’d like the couple to know.' }),
      answers('declined', a(btn('Send my reply', { icon: 'send', rank: 'main', cls: 'cta' }), K.next('g-reply', 2), K.toast('Reply sent'))),
    ),
  ),
);
const landing = said(
  stack(
    serif('You’re on the list.'),
    ticket(132),
    a(btn('Save my ticket', { icon: 'download', rank: 'main', cls: 'cta' }), K.toast('Saved to your photos')),
    howTo,
    `<div class="rowf" style="justify-content:center">${a(btn('Keep it handy — add this event to your home screen', { icon: 'smartphone', rank: 'link' }), K.toast('Your phone asks where to add it'))}</div>`,
    `<div class="rowf" style="justify-content:center;gap:16px">${a(btn('Change my reply', { rank: 'link' }), K.next('g-reply', 1))}${a(btn('Open the invitation', { rank: 'link' }), K.next('g-reply', 1), K.close())}</div>`,
  ),
  stack(
    `<div class="hcover" style="padding:8px 0"><div class="mono">C&amp;P</div><h1>${COUPLE}</h1></div>`,
    serif('We’ll miss you.', true),
    q('Thank you for letting us know.', true),
    `<div class="rowf" style="justify-content:center;gap:16px">${a(btn('Changed your plans?', { rank: 'link' }), K.next('g-reply', 1))}${a(btn('Open the invitation', { rank: 'link' }), K.next('g-reply', 1), K.close())}</div>`,
  ),
);

// ───────── /[slug]/find-seat ─────────
const seated = S.guests.filter((g) => g.table);
const tableMates = [...seated.filter((g) => g.table === ME.table && g.n !== ME.n).map((g) => g.n), PLUS];
const findSeat = stack(
  cardC(lab('✦ Your seat'), q('you’re at', true), serif(ME.table, true), q(`At your table: ${tableMates.join(' · ')}`, true), q('Walk in from the entrance and follow the dotted path.', true),
    `<div class="rowf" style="flex-wrap:wrap;justify-content:center">${a(btn('Watch the walk to your table', { icon: 'footprints' }), K.open('g-venue'))}${a(btn('Show at the door', { icon: 'qr-code' }), K.open('g-pass'))}</div>`),
  lab('Find someone’s table'),
  K.search('g-seats', 'First and last name'),
  K.list('g-seats', [...seated.map((g) => K.item(row({ t: g.n, s: g.role || `${g.side}’s side`, e: `<b>${g.table}</b>` }))), K.item(row({ t: PLUS, s: `With ${ME.n}`, e: `<b>${ME.table}</b>` }))], { emptyWord: 'No one by that name has a table yet. Check the spelling, or ask a host at the door.' }),
);

// ───────── /[slug]/everyone ─────────
const coming = S.guests.filter((g) => g.s === 'coming');
const everyone = stack(
  q(`The people standing with ${COUPLE}, and — for invited guests — everyone else coming.`),
  lab('The entourage'),
  rows(
    fact('Maid of Honor &amp; Best Man', 'Bea Villanueva · Daniel Ramos'),
    fact('Principal Sponsors', 'Mr. &amp; Mrs. Ramon Dela Cruz · Mr. &amp; Mrs. Luis Reyes'),
  ),
  `<div class="rowf">${lab('Also coming')}<span class="sp" style="flex:1"></span><span class="q">${K.count('g-coming')} people</span></div>`,
  K.list('g-coming', [...coming.filter((g) => !g.role).map((g) => K.item(row({ t: g.n === ME.n ? `${g.n} · you` : g.n, s: `${g.side}’s side` }))), K.item(row({ t: PLUS, s: `With ${ME.n}` }))], { emptyWord: 'No one else has said yes yet.' }),
);

// ───────── /[slug]/pabuya (E-Gifts) and its "show them" sheet ─────────
const wish = (name, line) => door('gift', name, line, K.open('g-egift-tell'));
const way = (name, who, number, copyWord) =>
  `<div class="card pad rowf" style="gap:14px;align-items:flex-start">${qr(84)}<div style="flex:1;min-width:0" class="col-g"><div><div class="h3">${name}</div>${q(who)}${q(number)}</div><div class="rowf">${a(btn(copyWord, { icon: 'copy' }), K.toast('Copied ✓'))}</div></div></div>`;
const egifts = stack(
  lab('E-Gifts · digital money dance'),
  serif(`E-Gifts for ${COUPLE}`),
  q('Pin your cash on the couple — wherever you are in the world.'),
  lab('Wish list'),
  rows(
    wish('Honeymoon fund', 'Any amount'),
    wish('Rice cooker', K.peso(3200)),
    wish('Dinner set', `${K.peso(4000)} of ${K.peso(4500)} sent`),
    fact('Stand mixer', 'Got it ✓ · thank you'),
  ),
  q('Tap a wish to send toward it — or give any amount below.', true),
  lab('Ways to give'),
  way('GCash', 'Carmina R.', '09•• ••• ••42 · sample', 'Copy number'),
  way('Bank transfer', 'Paolo S. · savings', '•••• •••• 0718 · sample', 'Copy account number'),
  `<div class="rowf" style="align-items:flex-start">${ic('shield-check', 18)}${q('<b>Setnayan never touches your money.</b> We only show you where to send it — it goes directly to the couple’s own account.')}</div>`,
  `<div class="col-g" style="align-items:center;padding-top:8px">${serif('Ang laki ng pasasalamat namin.', true)}${q(`— ${COUPLE}`, true)}</div>`,
);
const egiftTell = stack(
  q(`Your screenshot, the amount and your message go to ${COUPLE} only.`),
  `<div class="card pad rowf" style="gap:14px">${pic('Screenshot', 96, 'width:74px;flex:none')}<div style="flex:1;min-width:0" class="col-g"><div><div class="h3">Your screenshot</div>${q('from GCash, Maya or your bank')}<span class="st q" id="g-shot-word">Not added</span></div><div class="rowf">${a(btn('Add it', { icon: 'image-plus' }), K.set('g-shot-word', 'Added', 'ok'), K.toast('Screenshot added'))}</div></div></div>`,
  K.input({ id: 'g-gift-amt', label: 'Amount', placeholder: 'what you sent', required: true }),
  K.input({ id: 'g-gift-word', label: `A word for ${COUPLE} (optional)`, placeholder: 'e.g. For your merienda machine!' }),
  `<div class="card pad">${kv('From', `${ME.n} · from your invitation`)}</div>`,
);

// ───────── /[slug]/request: the page of someone who asked to join (not Ana's own page) ─────────
const REQ = ['Waiting', 'Sent just now', 'Not approved'];
const pending = cardC(lab('Request pending'), qr(112), `<div class="h2 hserif">Jomar Reyes</div>`, q(`waiting for ${COUPLE}`, true), st('Not valid at the door yet', 'warn'));
const copyLink = `<div class="rowf" style="justify-content:center">${a(btn('Copy my link', { icon: 'copy' }), K.toast('Copied ✓'))}</div>`;
const backDetails = `<div class="rowf" style="justify-content:center">${a(btn('Back to the details', { icon: 'chevron-left' }), K.close())}</div>`;
const request = stack(
  `<div class="card"><div class="frow"><div class="l">Where the request stands<small>Prototype only: pick a state</small></div>${K.select({ id: 'g-req-state', options: REQ, views: 'g-req' })}</div></div>`,
  lab('Jomar Reyes'),
  K.view('g-req', REQ[0], stack(serif('Waiting for the couple to confirm you'), q(`${COUPLE} have your request.`), `<div class="rowf" style="align-items:flex-start">${ic('clock', 18)}${q('This link and your QR stay yours — they open your invitation the moment you’re in.')}</div>`, pending, copyLink, backDetails), true),
  K.view('g-req', REQ[1], stack(serif('Sent to the couple'), q(`${COUPLE} will check their list. Your Digital ticket unlocks the moment they confirm you.`), lab('Your Digital ticket'), pending, copyLink, q('Save this — it opens your invitation once the couple confirms you. The same QR unlocks; nothing new is sent.', true), backDetails)),
  K.view('g-req', REQ[2], stack(serif('Sorry, your request was not approved.'), q(`${COUPLE} couldn’t add you this time.`), p('Thank you for wanting to be there.'), backDetails)),
);

// ───────── /[slug]/venue (the room in 3D) and /[slug]/avatar ─────────
const venue = stack(
  pic('The 3D room', 300),
  `<div class="rowf"><span class="q" style="flex:1">Miguel and Lorna are here now</span>${a(btn('Say hi', { icon: 'hand' }), K.toast('You said hi to the room'))}</div>`,
  card(`<div class="h3">You’re at ${ME.table}</div>`, q(`With ${tableMates.join(' · ')}`), q('Tap the floor to walk · tap your gold seat to sit · tap a booth to see who’s there · drag to look')),
  lab('Other parts of this event'),
  `<div class="chips">${a('<span class="chip">The invitation</span>', K.close())}${a('<span class="chip">Find your seat</span>', K.open('g-find-seat'))}${a('<span class="chip">E-Gifts</span>', K.open('g-egifts'))}</div>`,
);
const pick = (word, id, options) => `<div class="frow"><div class="l">${word}</div>${K.select({ id, options })}</div>`;
const avatar = stack(
  pic('You, in the room', 220),
  `<div class="card rows">${pick('Style', 'g-av-style', ['Heritage', 'Chibi', 'Blocky'])}${pick('Body', 'g-av-body', ['Body 1', 'Body 2', 'Body 3'])}${pick('Skin', 'g-av-skin', ['Tone 1', 'Tone 2', 'Tone 3', 'Tone 4'])}${pick('Hair', 'g-av-hair', ['Crop', 'Short', 'Side-swept', 'Bob', 'Shoulder', 'Long'])}${pick('Hair colour', 'g-av-hairc', ['Black', 'Brown', 'Grey'])}${pick('Outfit', 'g-av-outfit', ['Outfit 1', 'Outfit 2', 'Outfit 3'])}${pick('Outfit colour', 'g-av-outfitc', ['Colour 1', 'Colour 2', 'Colour 3'])}</div>`,
  `<div class="rowf" style="justify-content:center">${a(btn('Remove my avatar', { rank: 'link' }), K.toast('Removed — you look like everyone else again.', { then: 'close' }))}</div>`,
  q('Only guests with a personal link to this seating plan can see your avatar, and only where guest photos are already shown.', true),
);

// ───────── /[slug]/print: the shipped page is the keepsake of the day's story (A3 sheet · A4 booklet) ─────────
const keepsake = stack(
  `<div class="rowf">${K.pills('g-kp', ['A3 sheet', 'A4 booklet'])}</div>`,
  K.view('g-kp', 'A3 sheet', q('Best printed A3 · full page'), true),
  K.view('g-kp', 'A4 booklet', q('Best printed A4 · one page per minute')),
  cardC(lab('Set na ’yan · Commemorative Edition'), q('The Wedding', true), `<div class="hcover" style="padding:0"><h1>${COUPLE}</h1><div class="dt">${DAY} · ${S.venue}</div></div>`),
  lab('As the Day Unfolded · photos and living moments, in order'),
  `<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px">${S.schedule.slice(1, 4).map(([t, w]) => `<div class="ph photo" style="aspect-ratio:4/5;height:auto;margin:0"><span class="pl">${t} · ${w}</span></div>`).join('')}</div>`,
  lab('The Team Behind the Day'),
  rows(...S.suppliers.filter((s) => s.s === 'Booked').map((s) => fact(s.n, s.cat))),
  lab('What They Whispered · best wishes, captured on the day'),
  `<div class="card pad">${q('The wishes guests leave on the day print here.')}</div>`,
  cardC(qr(96), q('Scan to return to the living story — the clips, the voices, the whole night.', true), lab('Powered by Setnayan')),
  q('Sample pages. The real ones are made from the day’s photos.', true),
);

// ───────── the guest's ticket (the QR pass), opened from Me and from Find your seat ─────────
const pass = stack(ticket(176), `<div class="card pad">${kv('Name', ME.n)}${kv('Table', ME.table)}${kv('Coming with you', PLUS)}</div>`, q('Show this at the door. Turn your brightness up for the scan.', true), howTo);

// ───────── /papic/guest: the guest's real camera (approved 24 Oct), with My shots, tag-by-QR and face tagging ─────────
const shotTile = `<div data-item class="ph photo" ${K.open('g-decorate')} style="aspect-ratio:1;height:auto;margin:0"><span class="pl">Just now</span></div>`;
const shoot = (word, icon, toast) => a(btn(word, { icon, rank: 'main', cls: 'cta' }), K.add('g-shots', 'g-shot-src', 'g-shot-tpl'), K.toast(toast));
const camera = `${K.step(
  'g-cam',
  1,
  stack(
    serif('Before you start shooting'),
    q('One tap turns your phone into a candid camera. Every shot lands in the hosts’ Memories.'),
    `<div class="card pad">${kv('1', 'No nudity, sexual, or explicit content.')}${kv('2', 'No violence, hate, or harassment of any guest.')}${kv('3', 'Only candid moments from this event.')}</div>`,
    q('The host can hide any photo, report it to Setnayan, and block your camera.'),
    `<div class="card">${K.sw({ label: 'I agree to the Terms of Use', sub: 'and will only share appropriate photos.', on: true })}</div>`,
    a(btn('Agree &amp; open my camera', { icon: 'camera', rank: 'main', cls: 'cta' }), K.next('g-cam', 2)),
  ),
)}${K.step(
  'g-cam',
  2,
  stack(
    `<div class="rowf">${st('Ready', 'ok')}<span class="q" style="flex:1">Everybody here shares one set of credits</span></div>`,
    `<div class="rowf"><span class="lab" style="flex:1">Prototype only: the camera’s state</span>${K.pills('g-cam-state', ['Ready', 'Credits ran out'])}</div>`,
    pic('Viewfinder', 260, 'display:grid;place-items:center'),
    K.view(
      'g-cam-state',
      'Ready',
      stack(
        `<div class="rowf" style="flex-wrap:wrap">${K.pills('g-cam-side', ['Main', 'Selfie'])}<span style="flex:1"></span>${K.pills('g-cam-mode', ['Photo', 'Snippet'])}</div>`,
        K.view('g-cam-mode', 'Photo', shoot('Take a photo', 'camera', `Saved to ${COUPLE_T}’s Memories`), true),
        K.view('g-cam-mode', 'Snippet', shoot('Record a snippet', 'video', `Snippet saved to ${COUPLE_T}’s Memories`)),
        q('Tap for a photo · press and hold to record (up to 10s).', true),
        `<div class="rowf" style="flex-wrap:wrap;justify-content:center">${a(btn(`My shots · ${K.count('g-shots')}`, { icon: 'images' }), K.open('g-myshots'))}${a(btn('Tag who’s in it', { icon: 'scan-line' }), K.open('g-tag'))}</div>`,
        `<div class="card rows">${pick('Lens', 'g-cam-lens', ['1×', '0.5×', '2×'])}${pick('Challenge', 'g-cam-ch', ['No challenge', 'Catch the first dance', 'A table selfie', 'The happiest tita'])}${K.sw({ label: 'Grid' })}${K.sw({ label: 'Let the host feature my clips on their event page' })}</div>`,
        rows(door('scan-face', 'Add your face so your photos find you', 'One quick selfie · this event only', K.open('g-face'))),
      ),
      true,
    ),
    K.view('g-cam-state', 'Credits ran out', card(`<div class="h3">This event’s credits have run out — the hosts can add more.</div>`, q('Everybody here shares one set of credits. Your camera starts again the moment they do.'), q('Shots you already took stay in Memories.'))),
    `<input id="g-shot-src" type="range" hidden aria-hidden="true">${K.tpl('g-shot-tpl', shotTile)}`,
  ),
)}`;
const myShots = stack(
  q(`${K.count('g-shots')} from this phone · in this event’s Memories. Tap a shot to decorate it.`),
  `<div data-list="g-shots" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px"><p class="q pempty" data-empty="g-shots" hidden style="grid-column:1/-1;text-align:center">Your shots land here as you take them.</p></div>`,
  `<div class="rowf" style="justify-content:center">${a(btn('Add from your phone', { icon: 'image-plus' }), K.toast('Only photos taken on December 12 can be added.'))}</div>`,
);
const tagRow = (i, who, sub) => `<div class="row"><div class="t"><b>${who}</b><span>${sub}</span><span class="st q" id="g-tag-${i}">Not tagged</span></div>${a(btn('Scan', { icon: 'scan-line' }), K.set(`g-tag-${i}`, 'Tagged', 'ok'), K.toast(`✓ ${who} tagged`))}</div>`;
const tagging = stack(
  q('Point at a guest’s invite QR or a table sign.'),
  pic('The scanner', 150, 'display:grid;place-items:center'),
  lab('In this sample, in front of the camera'),
  rows(tagRow(1, 'Miguel Santos', 'His invite QR'), tagRow(2, PLUS, 'His invite QR'), tagRow(3, ME.table, 'The table sign: everyone seated there')),
);
const face = stack(
  pic('Your selfie', 170, 'display:grid;place-items:center'),
  `<div class="card pad">${kv('This event only', 'Your face data is never used anywhere else.')}${kv('Tags already made', 'stay on those photos.')}${kv('Say no anytime', 'Turn it off in Me › Face tagging.')}</div>`,
  `<div class="card">${K.sw({ label: 'Blur my face on the screens', sub: 'Your face can appear on the screens at the venue.' })}</div>`,
  `<div class="rowf" style="justify-content:center">${a(btn('Turn off', { rank: 'link' }), K.set('g-face-word', 'Off', 'q'), K.toast('Face tagging is off. Your face data is erased.', { then: 'close' }))}</div>`,
);

// ───────── /papic/pool: the shipped page is everyone's photos ("I'm in this"), not a credits page ─────────
const POOL = [['Studio Uno', 'The prenup shoot'], ['Carmina', 'Papic'], ['Paolo', 'Papic'], ['Studio Uno', 'The prenup shoot'], ['Bea', 'Papic'], ['Daniel', 'Papic']];
const pool = stack(
  q('Every photo and clip the crew and guests have captured so far. Spot yourself? Tap <b>I’m in this</b> and it joins your Memories.'),
  `<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">${POOL.map(([by, src], i) => `<div class="col-g" style="gap:6px"><div class="ph photo" style="aspect-ratio:1;height:auto;margin:0"><span class="pl">${by} · ${src}</span></div><span class="st q" id="g-pool-${i}">Not in your Memories</span><div class="rowf">${a(btn('I’m in this', { icon: 'check' }), K.set(`g-pool-${i}`, 'In your Memories', 'ok'), K.toast('Added to your Memories'))}</div></div>`).join('')}</div>`,
  backDetails.replace('Back to the details', 'Back to my photos'),
);

// ───────── /papic/decorate ─────────
const stickerTpl = (id, word) => K.tpl(id, K.item(`<div class="row"><div class="t"><b>${word}</b><span>Sticker · drag, resize and rotate it on the photo</span></div>${a(ib('x'), K.remove('Sticker removed'), label('Delete'))}</div>`));
const STICKERS = [['heart', 'Heart'], ['star', 'Star'], ['sparkles', 'Sparkles'], ['smile', 'Smile']];
const decorate = stack(
  pic('Your photo', 250),
  `<div class="card rows">${pick('Photo filter', 'g-deco-filter', ['Original', 'Warm', 'Film', 'Mono'])}${pick('Caption colour', 'g-deco-colour', ['Cream', 'Ink', 'Event colour'])}${K.sw({ label: 'Pill', sub: 'Solid background behind the text' })}</div>`,
  lab('Stickers'),
  `<div class="rowf">${STICKERS.map(([icon, word]) => a(ib(icon, 'fill'), K.add('g-deco', 'g-shot-src', `g-deco-${icon}`), label(`Add ${word}`))).join('')}</div>`,
  `<div class="rowf" style="align-items:flex-end"><div style="flex:1;min-width:0">${K.input({ id: 'g-deco-cap', label: 'Caption', placeholder: 'Add a caption…', enter: 'g-deco-add' })}</div>${a(btn('Add', { icon: 'plus' }), K.add('g-deco', 'g-deco-cap', 'g-deco-tpl'), 'id="g-deco-add"')}</div>`,
  lab('On the photo'),
  K.list('g-deco', [], { emptyWord: 'Nothing on the photo yet.' }),
  K.tpl('g-deco-tpl', K.item(`<div class="row"><div class="t"><b>{{v}}</b><span>Caption · drag it on the photo</span></div>${a(ib('x'), K.remove('Caption removed'), label('Delete'))}</div>`)),
  STICKERS.map(([icon, word]) => stickerTpl(`g-deco-${icon}`, word)).join(''),
  card(
    `<div class="h3">Tell the host the story behind this photo.</div>`,
    K.area({ id: 'g-deco-story', placeholder: 'What was happening here?' }),
    K.sw({ label: 'I’m okay with the host sharing my caption with this photo.' }),
    `<div class="rowf">${a(btn('Add caption', { icon: 'plus' }), K.toast('Your caption was added'))}</div>`,
  ),
);

// ───────── screens at the venue: /live · /live/screen · /wall/[eventId] ─────────
const SHOW = ['The couple’s mark', 'The livestream', 'Screen off', 'Disconnected'];
const mark = `<div class="hcover" style="padding:32px 0"><div class="mono">C&amp;P</div><h1>${COUPLE}</h1><div class="dt">12 December 2026</div></div>`;
const live = stack(
  lab('Setnayan · Live Watch'),
  serif('Connect this screen'),
  q('Type the code shown under <b>Venue screens</b> in the host’s Live Studio controller.'),
  K.input({ id: 'g-live-code', label: 'Code', value: 'QX7R2M', required: true, enter: 'g-live-go' }),
  q('Codes are used once and last a day. A code in the address is filled in.'),
);
const liveScreen = stack(
  `<div class="card"><div class="frow"><div class="l">The picture<small>Chosen on the host’s controller</small></div>${K.select({ id: 'g-screen-show', options: SHOW, views: 'g-screen' })}</div></div>`,
  K.view('g-screen', SHOW[0], `<div class="card">${mark}</div>`, true),
  K.view('g-screen', SHOW[1], stack(pic('The livestream', 220), `<div class="rowf">${st('Livestream · about 10–30 seconds behind the room', 'q')}</div>`)),
  K.view('g-screen', SHOW[2], stack(pic('Off', 220), q('The controller switched this screen off. It stays paired.', true))),
  K.view('g-screen', SHOW[3], stack(serif('This screen was disconnected'), q('It was removed from the Live Watch controller, or given a new code. Ask for the new code to connect it again.'), `<div class="rowf">${a(btn('Enter a new code', { icon: 'rotate-ccw', rank: 'main' }), K.open('g-live'))}</div>`)),
);
const wall = `${K.step(
  'g-wall',
  1,
  stack(
    `<div style="display:grid;place-items:center;padding-top:16px">${ic('monitor-play', 40)}</div>`,
    serif('Light up Memory lane', true),
    q('Enter the screen code from the couple’s Setnayan dashboard.', true),
    K.input({ id: 'g-wall-code', label: 'Screen code', placeholder: 'ABC234', required: true, enter: 'g-wall-go' }),
    a(btn('Start Memory lane', { icon: 'play', rank: 'main', cls: 'cta' }), K.submit(), K.next('g-wall', 2), 'id="g-wall-go"'),
  ),
)}${K.step(
  'g-wall',
  2,
  stack(
    `<div class="lab" style="text-align:center">Setnayan · Papic</div>`,
    `<div class="card">${mark}</div>`,
    q('Memory lane lights up when the event starts.', true),
    `<div class="rowf" style="justify-content:center">${st('Connected', 'ok')}</div>`,
    `<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px">${[0, 1, 2].map(() => `<div class="ph" style="aspect-ratio:1;height:auto;margin:0"></div>`).join('')}</div>`,
    q('Waiting for the first shot…', true),
    `<div class="rowf" style="justify-content:center">${a(btn('Use another code', { rank: 'link' }), K.next('g-wall', 1))}</div>`,
  ),
)}`;

// ───────── the way out (approved 3 Dec): only a signed-in guest sees it; Ana, who has no account, does not ─────────
const leave = `${K.step(
  'g-leave',
  1,
  stack(
    q('Prototype only: Ana has no Setnayan account, so her Me has no “Leave this event”. This is what a signed-in guest sees.'),
    p(`You stop being a guest at ${COUPLE}’s wedding.`),
    `<div class="card rows">${fact(`Your reply to ${COUPLE} becomes <b>Can’t make it</b>.`, '')}${fact(`Your seat at <b>${ME.table}</b> is freed.`, '')}${fact('You leave this event’s chats.', '')}${fact('The event leaves your Home. Your invitation link brings you back.', '')}</div>`,
    K.input({ id: 'g-leave-note', label: 'Your note for leaving', placeholder: 'Optional' }),
    `<div class="rowf" style="flex-wrap:wrap">${answers('declined', a(btn('Leave', { icon: 'log-out', rank: 'main', cls: 'dngr' }), K.next('g-leave', 2), K.toast(`You left ${COUPLE_T}’s wedding.`)))}${a(btn('Not now', { icon: 'x' }), K.close())}</div>`,
  ),
)}${K.step(
  'g-leave',
  2,
  stack(
    lab('After leaving: the guest’s own Home, in outline'),
    `<div class="card pad rowf">${ic('check', 18)}<span style="flex:1">You left ${COUPLE}’s wedding.</span></div>`,
    serif('Home'),
    q('Good evening, Ana'),
    lab('Your events'),
    rows(fact('Paolo’s 30th birthday', 'Birthday · January 9, 2027 · You’re a guest'), fact('Reyes family reunion', 'Reunion · February 14, 2027 · You host this')),
    q('Your invitation link brings you back, with a fresh reply.'),
    `<div class="rowf">${a(btn('Open my invitation again', { icon: 'mail-open', rank: 'main' }), K.next('g-leave', 1), K.close())}</div>`,
  ),
)}`;

const mapApp = (word) => a(row({ t: word, chev: true }), K.toast(`Opens ${word} with ${S.venue}`, { then: 'close' }));
const directions = stack(
  lab('Open in'),
  rows(mapApp('Google Maps'), mapApp('Waze'), mapApp('Apple Maps')),
  rows(
    a(row({ t: 'Copy address', lead: ic('copy') }), K.toast('Copied ✓')),
    a(row({ t: 'Copy map link', lead: ic('link-2') }), K.toast('Copied ✓')),
    a(row({ t: 'Share…', lead: ic('share') }), K.toast('Your phone’s share sheet opens')),
  ),
);
const report = stack(
  q('Tell us what’s wrong with this page. Reports are private and go straight to the Setnayan team.'),
  `<div class="card">${pick('What is wrong', 'g-report-why', ['It is misleading', 'It is offensive', 'It is spam', 'Something else'])}</div>`,
  K.area({ id: 'g-report-note', placeholder: 'Add any detail (optional)' }),
);

const hub = { tab: 'Event Hub' };
export const panels = [
  { ...hub, id: 'g-reply', kind: 'sheet', title: 'Your reply', body: K.step('g-reply', 1, replyForm) + K.step('g-reply', 2, landing) },
  { ...hub, id: 'g-find-seat', kind: 'sheet', title: 'Find your seat', body: findSeat },
  { ...hub, id: 'g-everyone', kind: 'sheet', title: 'Everyone who will be there', body: everyone },
  { ...hub, id: 'g-egifts', kind: 'sheet', title: 'E-Gifts', body: egifts, footer: a(btn('I sent it', { icon: 'check', rank: 'main', cls: 'cta' }), K.open('g-egift-tell')) },
  { ...hub, id: 'g-egift-tell', kind: 'sheet', title: `Show ${COUPLE}`, body: egiftTell, footer: a(btn(`Send to ${COUPLE}`, { icon: 'send', rank: 'main', cls: 'cta' }), K.submit(), K.toast(`Thank you, Ana. ${COUPLE_T} can see it now.`, { then: 'close' })) + a(btn('Not now', { icon: 'x', cls: 'cta' }), K.close()) },
  { ...hub, id: 'g-request', kind: 'sheet', title: 'Your request', body: request },
  { ...hub, id: 'g-venue', kind: 'rise', title: 'Explore the venue', sub: `${S.venue} · the room in 3D`, body: venue, action: a(btn('Make your avatar', { rank: 'link' }), K.open('g-avatar')) },
  { ...hub, id: 'g-avatar', kind: 'rise', title: 'Make your avatar', sub: 'How you look in the 3D room', body: avatar, footer: a(btn('Save', { icon: 'check', rank: 'main', cls: 'cta' }), K.toast('Saved — this is you in the room now.', { then: 'close' })) },
  { ...hub, id: 'g-print', kind: 'page', title: 'Print keepsake', sub: 'Back to the story', body: keepsake, footer: a(btn('Print / Save as PDF', { icon: 'printer', rank: 'main', cls: 'cta' }), K.toast('Your phone’s print window opens')) },
  { ...hub, id: 'g-pass', kind: 'sheet', title: 'Your ticket', body: pass, footer: a(btn('Save my ticket', { icon: 'download', rank: 'main', cls: 'cta' }), K.toast('Saved to your photos')) },
  { ...hub, id: 'g-papic', kind: 'rise', title: 'Camera', sub: `${COUPLE} · opened early by the hosts`, body: camera },
  { ...hub, id: 'g-myshots', kind: 'sheet', title: 'My shots', body: myShots },
  { ...hub, id: 'g-tag', kind: 'sheet', title: 'Tag who’s in it', body: tagging, footer: a(btn('Done tagging', { icon: 'check', rank: 'main', cls: 'cta' }), K.toast('Tags saved', { then: 'close' })) },
  { ...hub, id: 'g-face', kind: 'sheet', title: 'Face tagging', body: face, footer: a(btn('Take my selfie', { icon: 'scan-face', rank: 'main', cls: 'cta' }), K.set('g-face-word', 'On · erased after the event', 'ok'), K.toast('Selfie saved. Your photos will find you.', { then: 'close' })) },
  { ...hub, id: 'g-pool', kind: 'sheet', title: 'Everyone’s photos', body: pool },
  { ...hub, id: 'g-decorate', kind: 'rise', title: 'Decorate a photo', sub: 'Photo decorating', body: decorate, footer: a(btn('Save to Memories', { icon: 'check', rank: 'main', cls: 'cta' }), K.toast('Saved to the hosts’ Memories', { then: 'close' })) },
  { ...hub, id: 'g-live', kind: 'page', title: 'Connect a screen', sub: 'Opened on a screen at the venue', body: live, footer: a(btn('Connect', { icon: 'cast', rank: 'main', cls: 'cta' }), K.submit(), K.open('g-live-screen'), 'id="g-live-go"') },
  { ...hub, id: 'g-live-screen', kind: 'page', title: 'Live screen', sub: 'The screen itself', body: liveScreen },
  { ...hub, id: 'g-wall', kind: 'page', title: 'Memory lane', sub: 'The live photo wall', body: wall },
  { ...hub, id: 'g-leave', kind: 'sheet', title: 'Leave this event?', body: leave },
  { ...hub, id: 'g-directions', kind: 'sheet', title: 'Get directions', body: directions },
  { ...hub, id: 'g-report', kind: 'sheet', title: 'Report this page', body: report, footer: a(btn('Send report', { icon: 'send', rank: 'main', cls: 'cta' }), K.toast('Sent. Our team reviews every report.', { then: 'close' })) },
];
