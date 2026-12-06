// Host › Hub: the Event Hub shown as the guest sees it and edited in place (approved drawing
// prototypes/event_dashboard_simpler_2026-12-01 · frame H1, with H3 Share and H4 View). Shipped: dashboard/[eventId]/launch.
// Every old page behind the Hub opens ON TOP of it: Invitations (+ its print sheet), Save the Date (+ the wax seal step),
// Story Maker, Living hero, Stories about your day. Tools is another module's panel (h-tools).
import * as K from './kit.mjs';
const { a, btn, ib, st, row, rows, ic, esc } = K;

const S = K.SAMPLE;
const P = 'h-hub-';
const LINK = 'setnayan.com/carmina-and-paolo';
const DAY = 'December 12, 2026';
const SP = '<span class="sp"></span>';

// ───────── small local pieces (house classes only) ─────────
const lab = (w) => `<div class="lab">${w}</div>`;
const q = (w) => `<p class="q">${w}</p>`;
const ph = (h, word = '', cls = '') => `<div class="ph${cls ? ` ${cls}` : ''}" style="height:${h}px;flex:none">${word ? `<span class="pl">${word}</span>` : ''}</div>`;
const qr = (s = 44) => `<span style="flex:none;display:grid;place-items:center;padding:6px;border:1px solid var(--line);border-radius:var(--r-sm);background:var(--card)">${ic('qr-code', s)}</span>`;
const frow = (l, small, answer) => `<div class="frow"><div class="l">${l}${small ? `<small>${small}</small>` : ''}</div>${answer || ''}</div>`;
const ans = (w) => `<span class="ans">${w}</span>`;
const pad = (inner) => `<div class="col-g" style="padding:12px 14px">${inner}</div>`;
const lock = ic('lock', 18);
const open = (piece, id, ...more) => a(piece, K.open(P + id), ...more);
const saveBtn = (word = 'Save to draft', said = 'Saved to your draft') => a(btn(word, { rank: 'main', cls: 'cta' }), K.submit(), K.toast(said, { then: 'close' }));
/** A scene of the page, as the guest sees it. In the Hub a tap opens its editor on top. */
const scene = (panel, name, inner) =>
  open(`<div class="card pad col-g" role="button" aria-label="Edit ${name}"><div class="rowf">${lab(name)}${SP}${ic('pencil', 16)}</div>${inner}</div>`, panel);
const shown = (inner) => `<div class="card pad col-g">${inner}</div>`;

// ───────── the page's scenes (one source, drawn in the Hub and in the guest preview) ─────────
const coverInner = `<div class="ov1">Together with their families</div><div class="mono">C&amp;P</div><h1>Carmina<br>Paolo</h1>
<div class="q">invite you to celebrate their wedding</div><div class="dt">${DAY}</div><div class="lab">Guest arrives ${S.schedule[0][0]}</div><i class="q">the day, the story</i>`;
const countdownInner = `<div class="rowf"><span class="hero-n">${S.daysToGo}</span><div><b>days to go</b><div class="q">Until ${S.date}</div></div></div>`;
const scheduleInner = `<div class="h2">The day</div><div>${S.schedule.map(([t, n]) => `<div class="kv"><span>${t}</span><b>${n}</b></div>`).join('')}</div>`;
const venueInner = `<div class="h2">${S.venue}</div>${q(S.city)}${ph(96, 'Map')}`;
const dressInner = `<div class="h2">Formal</div><div class="kv"><span>Do</span><b>Barong or suit · Long gown</b></div><div class="kv"><span>Don’t</span><b>White · Jeans</b></div>
<div class="rowf">${['Sage', 'Cream', 'Dusty rose', 'Champagne'].map((c) => `<div style="flex:1;min-width:0">${ph(28)}<div class="q">${c}</div></div>`).join('')}</div>`;
const rsvpInner = (yes, no) => `<div class="h2">Will you join us?</div>${q('Kindly reply by November 28, 2026.')}<div class="rowf" style="flex-wrap:wrap">${yes}${no}</div>`;

// ───────── the tab: stage ▾ · view · share · ✓ · ⚙, then the page ─────────
const STAGES = ['Save the Date', 'Invitation', 'The Day', 'Post Event'];

const invitationStage = `<div class="col-g">
${K.pills('h-hub-gp', ['Home', 'Details', 'Story', 'Me'])}
${K.view('h-hub-gp', 'Home', `<div class="col-g">
${open(`<div class="card hcover" role="button" aria-label="Edit Cover Scene">${coverInner}</div>`, 'edit-cover')}
${scene('edit-countdown', 'Countdown', countdownInner)}
${scene('edit-rsvp', 'RSVP', rsvpInner(btn('Joyfully accepts'), btn('Regretfully declines')))}
</div>`, true)}
${K.view('h-hub-gp', 'Details', `<div class="col-g">
${scene('edit-schedule', 'Schedule', scheduleInner)}
${scene('edit-venue', 'Venue', venueInner)}
${scene('edit-dress', 'Dress code', dressInner)}
${rows(a(row({ t: 'E-Gifts', s: 'Ways to give · opens in Tools', lead: ic('gift'), chev: true }), K.open('h-tools')))}
</div>`)}
${K.view('h-hub-gp', 'Story', `<div class="col-g">
${a(`<div class="card pad col-g" role="button" aria-label="Edit Love Story"><div class="rowf">${lab('Love Story')}${SP}${ic('pencil', 16)}</div><div class="h2">How we met</div>${q('A rainy Tuesday in Katipunan, one umbrella, and a very long walk to the train. Seven years later, here we are.')}${q('Written in Tools › Love story.')}</div>`, K.open('h-tools'))}
${a(`<div class="card pad col-g" role="button" aria-label="Edit Wedding March"><div class="rowf">${lab('Wedding March')}${SP}${ic('pencil', 16)}</div>${S.guests.filter((g) => g.role).map((g) => `<div class="kv"><span>${g.role}</span><b>${g.n}</b></div>`).join('')}${q('Roles come from your guest list.')}</div>`, K.go('host:Guests'))}
</div>`)}
${K.view('h-hub-gp', 'Me', `<div class="col-g">
${q(`${ic('lock', 14).replace('<svg', '<svg style="display:inline;vertical-align:-2px"')} Built in · each guest’s own QR. It is how they get in at the door, so it cannot be hidden or moved. It wears your theme.`)}
${open(`<div class="card pad col-g ctr" role="button" aria-label="Open Invitations">${lab('Digital pass')}${qr(96)}<b>${S.guests[0].n}</b><div class="q">${S.guests[0].table} · ${S.guests[0].side}’s side</div></div>`, 'invitation')}
${rows(
    open(row({ t: 'Invitations', s: 'Every guest’s QR · send · print sheet', lead: ic('qr-code'), chev: true }), 'invitation'),
    open(row({ t: 'What to wear', s: 'Formal · from your Dress code', lead: ic('shirt'), chev: true }), 'edit-dress'),
    open(row({ t: 'Arrive by', s: `${S.schedule[0][0]} · from your Schedule`, lead: ic('clock'), chev: true }), 'edit-schedule'),
    a(row({ t: 'Your seat', s: `${S.guests[0].table} · seats are set in Guests`, lead: ic('armchair'), chev: true }), K.go('host:Guests')),
  )}
</div>`)}
</div>`;

const saveTheDateStage = `<div class="col-g">
${open(`<div role="button" aria-label="Open the Save the Date maker" class="col-g">${ph(220, 'Save the Date film')}</div>`, 'std', K.next('h-hub-std', 1))}
${open(`<div class="card hcover" role="button" aria-label="Edit what your film shows"><div class="ov1">Save the Date</div><h1>Carmina<br>Paolo</h1><div class="dt">${DAY}</div><div class="q">${S.venue} · ${S.city}</div>${btn('Add to calendar', { icon: 'calendar' })}</div>`, 'std', K.next('h-hub-std', 2))}
${rows(
    open(row({ t: 'Save the Date maker', s: 'Look · content · video or photos · music · opening', lead: ic('video'), chev: true }), 'std', K.next('h-hub-std', 1)),
    open(row({ t: 'Make your wax seal', s: 'Pour the wax, then push the stamp', lead: ic('stamp'), chev: true }), 'std', K.next('h-hub-std', 6)),
  )}
</div>`;

const theDayStage = `<div class="col-g">
${scene('edit-schedule', 'Happening now', `<div class="h2">${S.schedule[0][1]}</div>${q(`${S.schedule[0][0]} · next: ${S.schedule[1][1]}, ${S.schedule[1][0]}`)}${q('Runs itself from your Schedule.')}`)}
${scene('edit-announce', 'Announcements', `<div class="h3">Parking is at Basement 2</div>${q('Posted by Carmina · shows to every guest')}`)}
${rows(
    a(row({ t: 'Your seat', s: 'Each guest finds their own table · set in Guests', lead: ic('armchair'), chev: true }), K.go('host:Guests')),
    open(row({ t: 'Digital pass', s: 'Each guest’s own QR at the door', lead: ic('ticket'), chev: true }), 'invitation'),
    a(row({ t: 'Camera', s: 'Built in · shows when Papic is on', lead: ic('camera'), chev: true }), K.go('host:Memories')),
  )}
</div>`;

const postEventStage = `<div class="col-g">
${open(`<div role="button" aria-label="Open Story Maker" class="col-g">${ph(180, 'Your story’s cover', 'photo')}</div>`, 'story')}
${rows(
    open(row({ t: 'Story Maker', s: 'The desk · the story · theme · cover · publish', lead: ic('newspaper'), chev: true }), 'story'),
    open(row({ t: 'Supplier Stories', s: 'Choose the stories that show with your day', lead: ic('book-open'), chev: true }), 'stories'),
    open(row({ t: 'Cover photo or living hero', s: 'A still photo is set', lead: ic('image'), chev: true }), 'living-hero'),
    a(row({ t: 'Memories', s: 'The shared photos from the day', lead: ic('images'), chev: true }), K.go('host:Memories')),
  )}
</div>`;

export const tab = {
  name: 'Hub',
  pin: `${K.select({ id: 'h-hub-stage', options: STAGES, on: 'Invitation', views: 'h-hub-stage' })}${SP}<span class="rowf" style="gap:4px">${open(ib('eye', 'fill'), 'view', 'aria-label="View"')}${open(ib('share', 'fill'), 'share', 'aria-label="Share"')}${open(ib('check', 'pri'), 'apply', 'aria-label="Apply"')}${open(ib('settings', 'fill'), 'settings', 'aria-label="Event Hub settings"')}</span>`,
  body: `<div class="rowf"><span class="st ok" id="h-hub-status">Published</span><span class="q">· Tap any scene to edit it</span></div>
${K.view('h-hub-stage', 'Save the Date', saveTheDateStage)}
${K.view('h-hub-stage', 'Invitation', invitationStage, true)}
${K.view('h-hub-stage', 'The Day', theDayStage)}
${K.view('h-hub-stage', 'Post Event', postEventStage)}`,
  thumb: `${SP}${open(btn('Look', { icon: 'palette' }), 'look')}${open(btn('Pages', { icon: 'list' }), 'pages')}${a(btn('Tools', { icon: 'plus' }), K.open('h-tools'))}${SP}`,
};

// ───────── View · Share · Apply · ⚙ ─────────
const previewToast = K.toast('This is a preview. Guests reply from their own link.');
const viewPanels = [
  {
    id: `${P}view`, kind: 'sheet', tab: 'Hub', title: 'View',
    body: rows(
      open(row({ t: 'Preview as a guest', s: 'Your edits, before ✓ Apply', lead: ic('eye'), chev: true }), 'preview'),
      a(row({ t: 'Open the live page', s: 'What guests see now', lead: ic('external-link'), chev: true }), K.toast(`${LINK} opens in a new tab`, { then: 'close' })),
    ),
  },
  {
    id: `${P}preview`, kind: 'rise', tab: 'Hub', title: 'Preview as a guest', sub: `${LINK} · your edits, before ✓ Apply`,
    body: `<div class="card hcover">${coverInner}</div>
${shown(countdownInner)}
${shown(rsvpInner(a(btn('Joyfully accepts', { rank: 'main' }), previewToast), a(btn('Regretfully declines'), previewToast)))}
${shown(scheduleInner)}
${shown(venueInner)}
${shown(`${lab('Dress code')}${dressInner}`)}`,
  },
  {
    id: `${P}share`, kind: 'sheet', tab: 'Hub', title: 'Share',
    body: `${q(`${LINK} · Public`)}
<div class="card pad col-g ctr">${ic('qr-code', 128)}<b>${S.event}</b><div class="q">The event QR · opens your Event Hub</div></div>
${rows(
      a(row({ t: 'Download QR', lead: ic('download'), chev: true }), K.toast('QR downloaded as a picture')),
      a(row({ t: 'Write to NFC', lead: ic('nfc'), chev: true }), K.toast('Hold a tag near the back of your phone')),
    )}`,
    footer: a(btn('Copy link', { icon: 'link', rank: 'main', cls: 'cta' }), K.toast('Link copied')),
  },
  {
    id: `${P}apply`, kind: 'sheet', tab: 'Hub', title: 'Apply',
    body: `${q('Every edit saves to your draft by itself. Guests see nothing until ✓ Apply.')}
${lab(`Waiting for ✓ Apply · ${K.count('h-hub-waiting')}`)}
${K.list('h-hub-waiting', [
      ['Cover Scene', 'Invite line changed'],
      ['Schedule', 'First dance moved to 7:30 PM'],
      ['Look', 'Font set to Cormorant'],
    ].map(([t, s]) => K.item(row({ t, s, e: a(btn('Undo', { icon: 'undo-2', rank: 'link' }), K.remove('Change undone')) }))), { emptyWord: 'Nothing waiting. Your changes collect here until ✓ Apply.' })}`,
    footer: `${a(btn('Apply changes', { icon: 'check', rank: 'main', cls: 'cta' }), K.set('h-hub-status', 'Published', 'ok'), K.toast('Applied. Guests see your changes.', { then: 'close' }))}
${a(btn('Close it to guests again', { rank: 'link' }), K.set('h-hub-status', 'Not published', 'warn'), K.toast('Not published. Who can view is now Private.', { then: 'close' }))}`,
  },
  {
    id: `${P}settings`, kind: 'sheet', tab: 'Hub', title: 'Event Hub settings',
    body: `${lab('Sharing · changes right away')}
<div class="card rows">
${K.sw({ label: 'Live for guests', sub: 'Guests can open it now', on: true })}
${pad(`${K.input({ id: 'h-hub-address', label: 'Event Hub address · setnayan.com/', value: 'carmina-and-paolo', required: true })}<div class="rowf">${SP}${a(btn('Save address'), K.submit(), K.toast('Address saved'))}</div>`)}
${frow('Who can view', 'Private · Unlisted · Public', K.select({ id: 'h-hub-who', options: ['Private', 'Unlisted', 'Public'], on: 'Public' }))}
${frow('Which version guests see', 'Automatic follows the date', K.select({ id: 'h-hub-version', options: ['Automatic', ...STAGES, 'All of them'] }))}
</div>
${lab('On every page')}
<div class="card rows">${K.sw({ label: 'Event Bar', sub: 'The bar under the page for guests', on: true })}</div>
${lab('Share and print')}
<div class="card rows">${K.sw({ label: 'Show the event QR', sub: 'On the cover, the prints and the pass', on: true })}${a(row({ t: 'QR look and Prints', s: 'In Tools', chev: true }), K.open('h-tools'))}</div>
${lab('Who’s looking')}
${rows(
      row({ t: S.hosts[1], s: 'Host · on the dashboard now', lead: ic('user'), e: st('Here', 'ok') }),
      row({ t: S.guests[0].n, s: 'Guest · opened the Event Hub today', lead: ic('user') }),
      row({ t: S.guests[2].n, s: 'Guest · opened the Event Hub yesterday', lead: ic('user') }),
    )}
${lab('History · waiting for ✓ Apply')}
<div class="card rows">
${open(row({ t: 'All changes', s: 'Undo one, or apply them all', lead: ic('history'), chev: true }), 'apply')}
${frow('Restore', 'Back to what guests see now', a(btn('Restore', { icon: 'undo-2' }), K.toast('Back to what guests see now')))}
${frow('Reset', 'Start this stage over', open(btn('Reset…', { icon: 'rotate-ccw', cls: 'dngr' }), 'reset'))}
</div>
${lab('Event info · the app runs on these')}
${rows(
      a(row({ t: 'Names, date, venues, parents', s: 'Today › Event settings', lead: lock, chev: true }), K.go('host:Today')),
      a(row({ t: 'Guest list, RSVP questions, seats', s: 'In Guests', chev: true }), K.go('host:Guests')),
      open(row({ t: 'Mood Board and dress colours', s: 'In Hub › Look', chev: true }), 'look'),
    )}`,
  },
  {
    id: `${P}reset`, kind: 'sheet', tab: 'Hub', title: 'Start this stage over?',
    body: `${q('The Invitation stage goes back to how it was first made. Your guests, your event details and the other stages stay as they are.')}${q('This cannot be undone.')}`,
    footer: a(btn('Reset this stage', { icon: 'rotate-ccw', rank: 'main', cls: 'cta dngr' }), K.toast('The Invitation stage was reset', { then: 'close' })),
  },
];

// ───────── Look · Pages ─────────
const THEMES = ['Classic', 'Rustic ◆', 'Modern', 'Cinderella ◆', 'Luxe ◆', 'Vintage ◆', 'Whimsical ◆', 'Regency ◆', 'Great Gatsby ◆', 'Cyber Neon', 'Perlas ◆', 'Waling-waling ◆', 'Capiz ◆', 'Hagdan ◆', 'Solihiya ◆'];
const FONTS = ['Cormorant', 'Fraunces', 'Playfair', 'Libre Caslon', 'Cinzel', 'Great Vibes', 'Tangerine', 'Manrope', 'Hanken Grotesk'];
const sws = (...items) => `<div class="card rows">${items.map((i) => (typeof i === 'string' ? K.sw({ label: i, on: true }) : i.fixed ? frow(i.label, 'Always on', lock) : K.sw(i))).join('')}</div>`;

const lookPanels = [
  {
    id: `${P}look`, kind: 'sheet', tab: 'Hub', title: 'Look',
    body: `${q('Your whole Event Hub wears it: colours, lettering and motion. So does every print.')}
<div class="card rows">${frow('Theme', '◆ comes with Event Pro', K.select({ id: 'h-hub-theme', options: THEMES }))}</div>
${lab('Background')}
<div class="card rows">
${frow('Page colour', 'One colour, four ways', K.select({ id: 'h-hub-pagecolour', options: ['Plain', 'Dawn', 'Diagonal', 'Glow'] }))}
${open(row({ t: 'Hero video', s: 'Living hero · a still photo is set', chev: true }), 'living-hero')}
</div>
${lab('Elements')}
<div class="card rows">
${frow('Colours', 'Words, buttons and highlights', K.select({ id: 'h-hub-colours', options: ['Theme colours', 'Mood Board colours'], on: 'Mood Board colours' }))}
${frow('Font', '', K.select({ id: 'h-hub-font', options: FONTS }))}
${frow('Buttons', '', K.select({ id: 'h-hub-buttons', options: ['Square', 'Rounded', 'Pill'], on: 'Pill' }))}
</div>
${lab('Music')}
<div class="card rows">${K.sw({ label: 'Play music', sub: 'Your Event Hub song', on: true })}</div>
${rows(a(row({ t: 'Logo, Mood Board and dress colours', s: 'In Tools', chev: true }), K.open('h-tools')))}`,
    footer: saveBtn('Save to draft', 'Look saved to your draft'),
  },
  {
    id: `${P}pages`, kind: 'sheet', tab: 'Hub', title: 'Pages',
    body: `${rows(open(row({ t: 'Whole Event Hub', s: 'One theme · colours · font · buttons · music', lead: ic('palette'), chev: true }), 'look'))}
${lab('Before they come in · built in')}
${rows(
      row({ t: 'Login · the door', s: 'Every stage · guests without their link', lead: lock }),
      row({ t: 'Plus-one welcome', s: 'Their own door · wears your theme', lead: lock }),
      row({ t: 'Waiting for you to accept', s: 'A request’s own ticket · wears your theme', lead: lock }),
    )}
${q('What guests see on the Invitation. Switch a scene off to hide it on this stage.')}
${lab('Home')}
${sws({ label: 'Cover Scene', fixed: true }, 'Countdown', { label: 'Message', on: false }, 'RSVP')}
${lab('Details')}
${sws('The details', 'Schedule', 'Venue', 'Dress code', { label: 'What to bring', on: false }, 'E-Gifts')}
${lab('Story')}
${sws('Love Story', 'Wedding March')}
${lab('Me · built in')}
${sws('Your role', 'What to wear', 'Arrive by', 'Your seat', { label: 'Digital pass', fixed: true })}
${q('To move or add a scene, select it on the page. Built-in pages work the same for every guest; the theme dresses them.')}`,
    footer: a(btn('Keep changes', { rank: 'main', cls: 'cta' }), K.toast('Kept in your draft', { then: 'close' })),
  },
];

// ───────── edit in place: one sheet per scene ─────────
const toToday = (t) => a(row({ t, s: 'Set in Today › Event settings', lead: lock, chev: true }), K.go('host:Today'));
const removeBtn = (word) => a(ib('trash-2'), K.remove(word), 'aria-label="Remove"');
const editPanels = [
  {
    id: `${P}edit-cover`, kind: 'sheet', tab: 'Hub', title: 'Cover Scene',
    body: `${K.input({ id: 'h-hub-cov-top', label: 'Top line', value: 'Together with their families' })}
${K.input({ id: 'h-hub-cov-title', label: 'Event title', value: S.eventPlain, required: true })}
${K.input({ id: 'h-hub-cov-line', label: 'Invite line', value: 'invite you to celebrate their wedding' })}
${K.input({ id: 'h-hub-cov-link', label: 'Link', value: 'the day, the story' })}
${rows(
      open(row({ t: 'Photo or video', s: 'Living hero · a still photo is set', lead: ic('image'), chev: true }), 'living-hero'),
      a(row({ t: 'Logo', s: 'Logo Maker · in Tools', lead: ic('pen-tool'), chev: true }), K.open('h-tools')),
      toToday(`${DAY} · ${S.venue}`),
    )}`,
    footer: saveBtn(),
  },
  {
    id: `${P}edit-countdown`, kind: 'sheet', tab: 'Hub', title: 'Countdown',
    body: `<div class="card rows">${K.sw({ label: 'Show the countdown', sub: 'On the Invitation', on: true })}${frow('Counts down to', '', ans(S.date))}</div>
${K.input({ id: 'h-hub-cd-line', label: 'Countdown line', value: 'days to go', required: true })}
${rows(toToday('Change the date'))}`,
    footer: saveBtn(),
  },
  {
    id: `${P}edit-rsvp`, kind: 'sheet', tab: 'Hub', title: 'RSVP',
    body: `${K.input({ id: 'h-hub-rsvp-open', label: 'Opening line', value: 'Will you join us?', required: true })}
${K.input({ id: 'h-hub-rsvp-by', label: 'Kindly reply by', type: 'date', value: '2026-11-28' })}
${K.area({ id: 'h-hub-rsvp-yes', label: 'When-yes note', value: 'Thank you! See you on the 12th.', rows: 2 })}
${K.area({ id: 'h-hub-rsvp-no', label: 'When-no note', value: 'We will miss you. Thank you for letting us know.', rows: 2 })}
${rows(a(row({ t: 'RSVP questions and replies', s: 'In Guests', chev: true }), K.go('host:Guests')))}`,
    footer: saveBtn(),
  },
  {
    id: `${P}edit-schedule`, kind: 'sheet', tab: 'Hub', title: 'Schedule',
    body: `${q('Guests see these on the Invitation. On the day, Happening now runs itself from this list.')}
${K.list('h-hub-sched', S.schedule.map(([t, n]) => K.item(row({ t: n, s: t, e: removeBtn('Moment removed') }))), { emptyWord: 'No moments yet. Add the first one below.' })}
${K.tpl('h-hub-sched-tpl', K.item(row({ t: '{{v}}', s: 'Added just now', e: removeBtn('Moment removed') })))}
${K.input({ id: 'h-hub-sched-new', label: 'Add a moment', placeholder: '6:00 PM · Dinner', enter: 'h-hub-sched-add' })}
<div class="rowf">${SP}${a(btn('Add moment', { icon: 'plus' }), K.add('h-hub-sched', 'h-hub-sched-new', 'h-hub-sched-tpl'), 'id="h-hub-sched-add"', 'data-at="end"')}</div>`,
    footer: a(btn('Save to draft', { rank: 'main', cls: 'cta' }), K.toast('Schedule saved to your draft', { then: 'close' })),
  },
  {
    id: `${P}edit-venue`, kind: 'sheet', tab: 'Hub', title: 'Venue',
    body: `<div class="card rows">${frow('Venue', S.city, ans(S.venue))}${K.sw({ label: 'Show the map', on: true })}</div>
${K.area({ id: 'h-hub-venue-note', label: 'Getting there', value: 'Parking is at Basement 2. The ballroom is on the 3rd floor.', rows: 2 })}
${rows(toToday('Change the venue'))}`,
    footer: saveBtn(),
  },
  {
    id: `${P}edit-dress`, kind: 'sheet', tab: 'Hub', title: 'Dress code',
    body: `${K.input({ id: 'h-hub-dress-attire', label: 'Attire', value: 'Formal', required: true })}
${K.area({ id: 'h-hub-dress-do', label: 'Do', value: 'Barong or suit\nLong gown\nShades of sage and cream', rows: 3 })}
${K.area({ id: 'h-hub-dress-dont', label: 'Don’t', value: 'White\nJeans\nSlippers', rows: 3 })}
<div class="card rows">${frow('Show the lists as', '', K.select({ id: 'h-hub-dress-look', options: ['Two notes', 'Ticks and crosses', 'Side by side'] }))}${K.sw({ label: 'Show the colours to wear', sub: 'From your Mood Board', on: true })}</div>
${rows(a(row({ t: 'Palette & dress code', s: 'The colours themselves · in Tools', lead: ic('palette'), chev: true }), K.open('h-tools')))}`,
    footer: saveBtn(),
  },
  {
    id: `${P}edit-announce`, kind: 'sheet', tab: 'Hub', title: 'Announcements',
    body: `${q('Short notes every guest sees on the day.')}
${K.list('h-hub-ann', [K.item(row({ t: 'Parking is at Basement 2', s: 'Posted by Carmina', e: removeBtn('Announcement removed') }))], { emptyWord: 'No announcements yet.' })}
${K.tpl('h-hub-ann-tpl', K.item(row({ t: '{{v}}', s: 'Posted just now', e: removeBtn('Announcement removed') })))}
${K.input({ id: 'h-hub-ann-new', label: 'New announcement', placeholder: 'The shuttle leaves at 9:00 PM', enter: 'h-hub-ann-add' })}`,
    footer: a(btn('Post announcement', { icon: 'megaphone', rank: 'main', cls: 'cta' }), K.add('h-hub-ann', 'h-hub-ann-new', 'h-hub-ann-tpl'), K.toast('Posted'), 'id="h-hub-ann-add"'),
  },
];

// ───────── Invitations (rise) · its send sheets · re-issue · print sheet ─────────
const RSVP = { coming: 'Attending', noreply: 'Pending', toinvite: 'Pending', declined: 'Declined' };
const first = (n) => n.split(' ')[0];
const slug = (n) => n.toLowerCase().replace(/[^a-z]+/g, '-');
const guestBlock = (g, i) => {
  const sent = g.s !== 'toinvite';
  const send = sent
    ? a(btn('Sent', { icon: 'check', rank: 'link' }), K.toast(`Marked as sent to ${g.n}`))
    : open(btn('Send', { icon: 'send', rank: 'link' }), `send-${i}`);
  return K.item(`<div class="col-g" style="padding:12px 14px"><div class="rowf">${qr(40)}<div style="flex:1;min-width:0"><b>${g.n}</b><div class="q">${g.role || 'Guest'} · RSVP: ${RSVP[g.s]}</div></div>${sent ? st('Sent', 'ok') : `<span class="st warn" id="h-hub-sent-${i}">Not sent yet</span>`}</div>
<div class="rowf" style="flex-wrap:wrap;gap:4px 12px">${send}${open(btn('Re-issue', { icon: 'refresh-cw', rank: 'link' }), 'reissue')}${a(btn('Download PNG', { rank: 'link' }), K.toast(`${g.n}’s QR downloaded`))}${a(btn('Copy link', { rank: 'link' }), K.toast('Link copied'))}</div></div>`, { s: sent ? 'sent' : 'tosend' });
};
const unsent = S.guests.map((g, i) => ({ g, i })).filter(({ g }) => g.s === 'toinvite');
const sendPanels = unsent.map(({ g, i }) => ({
  id: `${P}send-${i}`, kind: 'sheet', tab: 'Hub', title: `Send to ${g.n}`,
  body: `${q('Edit freely, copy, then paste into Viber, Messenger or email. Setnayan doesn’t send it for you: you press send.')}
${K.area({ id: `h-hub-msg-${i}`, value: `Hi ${first(g.n)}! We would love to have you with us on ${S.date} at ${S.venue}. Your own invitation: ${LINK}/i/${slug(g.n)}`, rows: 5, required: true })}
${q(`The link in this message is ${g.n}’s alone. It opens their invitation and carries their QR for the day. Don’t paste the same one to everybody.`)}`,
  footer: `${a(btn('Mark sent', { icon: 'send', rank: 'main', cls: 'cta' }), K.submit(), K.set(`h-hub-sent-${i}`, 'Sent', 'ok'), K.toast(`Marked as sent to ${g.n}`, { then: 'close' }))}${a(btn('Copy to clipboard', { icon: 'copy' }), K.toast('Message copied'))}`,
}));
const pcard = (g) => `<div class="col-g ctr" style="gap:2px;padding:8px 4px;border:1px dashed var(--line);border-radius:var(--r-sm)">${ic('qr-code', 48)}<b>${g.n}</b><span class="q">${g.role || 'Guest'}</span><span class="lab">${S.event}</span></div>`;

const invitationPanels = [
  {
    id: `${P}invitation`, kind: 'rise', tab: 'Hub', title: 'Invitations', sub: `${K.count('h-hub-inv')} guests · QRs &amp; print sheet`,
    body: `<div class="rowf" style="flex-wrap:wrap">${open(btn('Print sheet (A4)', { icon: 'printer' }), 'print')}${a(btn('Tag list', { icon: 'table-2' }), K.toast('Tag list downloaded as a spreadsheet'))}</div>
<div class="card rows">
${a(row({ t: 'Your logo', s: 'In the centre of every guest’s QR', e: 'Logo Maker', chev: true }), K.open('h-tools'))}
${open(row({ t: 'Your Event Hub', s: LINK, e: 'Preview as guest', chev: true }), 'preview')}
${pad(`${K.input({ id: 'h-hub-inv-address', label: 'Address · setnayan.com/', value: 'carmina-and-paolo', required: true })}<div class="rowf">${SP}${a(btn('Save address'), K.submit(), K.toast('Address saved'))}</div>`)}
</div>
<div class="rowf">${q(`${unsent.map(({ g }) => g.n).join(' and ')} have no email.`)}${SP}${a(btn('Add emails', { icon: 'user-plus' }), K.go('host:Guests'))}</div>
${q(`${K.count('h-hub-inv', 'sent')} of ${K.count('h-hub-inv')} marked as handed out · ${K.count('h-hub-inv', 'tosend')} still to go.`)}
${K.search('h-hub-inv', 'Search guests')}
${K.list('h-hub-inv', S.guests.map(guestBlock), { emptyWord: 'No guest matches that search.' })}`,
  },
  ...sendPanels,
  {
    id: `${P}reissue`, kind: 'sheet', tab: 'Hub', title: 'Replace this guest’s QR?',
    body: `${q('Their old QR and link stop working at once. Send them the new one after.')}
${K.input({ id: 'h-hub-rotate', label: 'Type ROTATE to go on', placeholder: 'ROTATE', required: true })}`,
    footer: a(btn('Replace QR', { icon: 'refresh-cw', rank: 'main', cls: 'cta dngr' }), K.submit(), K.toast('QR replaced. Send the new link.', { then: 'close' })),
  },
  {
    id: `${P}print`, kind: 'rise', tab: 'Hub', title: 'Print sheet', sub: 'A4 · one card per guest, with their QR',
    body: `${q('Set scale to 100% and margins to None for best results.')}
<div class="slip paper" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;padding:10px">${S.guests.slice(0, 9).map(pcard).join('')}</div>
${q('Page 1 of 2. Every guest gets a card.')}
${rows(a(row({ t: 'Open your guest list', s: 'Add or rename guests first', chev: true }), K.go('host:Guests')))}`,
    footer: a(btn('Print', { icon: 'printer', rank: 'main', cls: 'cta' }), K.toast('Sent to your printer')),
  },
];

// ───────── Story Maker (rise): six steps under one dropdown ─────────
const STORY_STEPS = ['The desk', 'The story', 'Theme', 'Cover', 'What’s next', 'Publish'];
const deskItem = (id, from, kind, words) =>
  K.item(`<div class="col-g" style="padding:12px 14px"><div class="rowf"><div style="flex:1;min-width:0"><b>${from}</b><div class="q">${kind}</div></div><span class="st warn" id="${id}">Waiting on you</span></div><div>${words}</div>
<div class="rowf">${a(btn('Accept', { icon: 'check' }), K.set(id, 'Accepted', 'ok'), K.toast('Accepted. It goes into your story.'))}${a(btn('Reject', { rank: 'link' }), K.remove('Rejected'))}</div></div>`);
const colRow = (t, s) => K.item(row({ t, s, e: removeBtn('Column removed') }));
const SHOWS = ['By the Numbers', 'Memories', 'Guest wishes', 'Supplier team', 'From your suppliers', 'Powered by Setnayan', 'Memory lane', 'Watch the film', 'What they whispered', 'From the couple', 'Suppliers we loved', 'Where everyone sat', 'Entourage', 'Before &amp; after'];

const storyPanel = {
  id: `${P}story`, kind: 'rise', tab: 'Hub', title: 'Story Maker', sub: 'Your story of the day · it grows in private and publishes once',
  action: K.select({ id: 'h-hub-story-step', options: STORY_STEPS, on: 'The story', views: 'h-hub-story' }),
  body: `${K.view('h-hub-story', 'The desk', `<div class="col-g">
${q('Anything your guests or suppliers send lands here. Decide each one before you publish.')}
${K.search('h-hub-desk', 'Search the desk')}
${K.list('h-hub-desk', [
    deskItem('h-hub-desk-1', S.guests[0].n, 'Guest · a wish', '“So happy for you both. See you on the 12th!”'),
    deskItem('h-hub-desk-2', S.suppliers[1].n, 'Supplier · 12 photos', 'Photos from your prenup shoot, for the story’s opening pages.'),
    deskItem('h-hub-desk-3', S.guests[2].n, 'Guest · a wish', '“Praying for a long and happy marriage.”'),
  ], { emptyWord: 'Nothing left on the desk.' })}
</div>`)}
${K.view('h-hub-story', 'The story', `<div class="col-g">
<div class="h2">The words</div>
${K.input({ id: 'h-hub-story-head', label: 'Headline', placeholder: 'Carmina & Paolo Are Married' })}
${K.area({ id: 'h-hub-story-body', label: 'Your story · leave blank to keep it photo-led', placeholder: 'Write in a few short paragraphs. Leave a blank line between each.', rows: 4 })}
${K.input({ id: 'h-hub-story-eyebrow', label: 'Eyebrow · the small line above the headline', placeholder: 'A big-hearted wedding' })}
${K.input({ id: 'h-hub-story-sub', label: 'Sub-headline', placeholder: 'After seven years together, married at last' })}
${K.input({ id: 'h-hub-story-quote', label: 'Pull quote · one line, set large', placeholder: 'And on the day, everything was just set.' })}
${K.input({ id: 'h-hub-story-by', label: 'Byline', value: 'By the Setnayan Desk' })}
<div class="h2">As the day unfolded</div>
${q(`Your day’s chapters show here after ${S.dateShort}. We build them from the day’s photos and clips, in the order they happened. You can then name each one, add a short story, reorder them or hide any.`)}
<div class="h2">Your own columns</div>
${q('Write a section of your own. Give it a name and put it wherever you like in the running order.')}
${K.list('h-hub-cols', [colRow('How we met', 'Column · 2 paragraphs'), colRow('A note to our parents', 'Column · 1 paragraph')], { emptyWord: 'You haven’t written one yet.' })}
${K.tpl('h-hub-cols-tpl', colRow('{{v}}', 'Column · not written yet'))}
${K.input({ id: 'h-hub-cols-new', label: 'What is this column called?', placeholder: 'Our first trip', enter: 'h-hub-cols-add' })}
<div class="rowf">${SP}${a(btn('Add column', { icon: 'plus' }), K.add('h-hub-cols', 'h-hub-cols-new', 'h-hub-cols-tpl'), 'id="h-hub-cols-add"', 'data-at="end"')}</div>
<div class="h2">What goes in</div>
${rows(open(row({ t: 'Living hero', s: 'Boomerang or photo', chev: true }), 'living-hero'), open(row({ t: 'Supplier Stories', s: 'Stories about your day', chev: true }), 'stories'))}
<div class="h2">What shows</div>
<div class="card rows">${SHOWS.map((s, i) => K.sw({ label: s, on: i !== 5 && i !== 13 })).join('')}</div>
</div>`, true)}
${K.view('h-hub-story', 'Theme', `<div class="col-g">
<div class="h2">Theme</div>
<div class="card rows">${frow('The story wears', '', K.select({ id: 'h-hub-story-theme', options: ['Follow my mood board', 'Make my own', 'Neutral'], views: 'h-hub-story-theme' }))}</div>
${K.view('h-hub-story-theme', 'Follow my mood board', `${q('Change the board and the story follows. You are following the board, so nothing here to decide.')}`, true)}
${K.view('h-hub-story-theme', 'Make my own', `<div class="col-g">${q('Start from the board and change any colour. The story stops following the board from then on.')}<div class="rowf">${['Paper', 'Ink', 'Accent', 'Rule'].map((c) => `<div style="flex:1;min-width:0">${ph(36)}<div class="q">${c}</div></div>`).join('')}</div></div>`)}
${K.view('h-hub-story-theme', 'Neutral', `${q('Warm paper and ink. Neutral is a real choice, not a fallback. Nothing about your day is guessed at.')}`)}
${ph(150, 'Your story in this theme', 'photo')}
</div>`)}
${K.view('h-hub-story', 'Cover', `<div class="col-g">
${lab('On your story')}
${ph(190, 'Cover', 'photo')}
${q('<span id="h-hub-cover-now">The one on your Event Hub now</span>')}
${rows(
    a(row({ t: 'Save the Date cover', s: 'From your Save the Date', lead: ic('image') }), K.set('h-hub-cover-now', 'Save the Date — its cover'), K.toast('Cover chosen')),
    a(row({ t: 'Your own photo', s: 'The one you uploaded here', lead: ic('image') }), K.set('h-hub-cover-now', 'Your own photo — the one you uploaded here'), K.toast('Cover chosen')),
  )}
<div class="rowf">${a(btn('Upload another', { icon: 'upload' }), K.toast('Choose a photo from your phone'))}</div>
${lab('When someone shares the link')}
${ph(96, 'Share card')}
</div>`)}
${K.view('h-hub-story', 'What’s next', `<div class="col-g">
${lab('Where you are now')}
<div class="card rows">${frow('What comes next', 'Optional', K.select({ id: 'h-hub-story-next', options: ['Nothing yet', 'Anniversary', 'A day you choose'], views: 'h-hub-story-next' }))}</div>
${K.view('h-hub-story-next', 'Nothing yet', q('Leaving it here is a complete answer. Publish whenever you like.'), true)}
${K.view('h-hub-story-next', 'Anniversary', `<div class="col-g">${q('If you want one: derived from this day. Your colours and your event details carry over, not the guest list.')}<div class="rowf">${a(btn('Start it now', { icon: 'plus' }), K.go('home:Home'), K.toast('A new event starts in My Home'))}</div></div>`)}
${K.view('h-hub-story-next', 'A day you choose', `<div class="col-g">${K.input({ id: 'h-hub-story-next-day', label: 'Pick a day', type: 'date', value: '2027-12-12' })}${q('The back cover of this story will name it.')}</div>`)}
</div>`)}
${K.view('h-hub-story', 'Publish', `<div class="col-g">
${q('Your story grows in private and publishes once. Until you publish, only the people holding your Papic QR can see what your guests sent.')}
<div class="card rows">${frow('Who reads it', 'Now · Next · Last', K.select({ id: 'h-hub-story-aud', options: ['Draft', 'Guests', 'Published'], views: 'h-hub-story-aud' }))}</div>
${K.view('h-hub-story-aud', 'Draft', q('Now. Only you and your co-hosts can open it.'), true)}
${K.view('h-hub-story-aud', 'Guests', q('Next. Your guests can open it from their own link. Nobody else can.'))}
${K.view('h-hub-story-aud', 'Published', `<div class="col-g"><div class="card pad col-g">${lab('Before you can publish')}<div>Decide what is still waiting on the desk.</div>${q('The desk must be clear first.')}<div class="rowf">${a(btn('Open the desk', { icon: 'inbox' }), K.toast('Choose “The desk” in the step menu above'))}</div></div>
<div class="card rows">${K.sw({ label: 'I want this story to be public', sub: 'It will carry our names, our photos, and the words our guests agreed to share.' })}</div>
${q('Guests keep their own say either way: anyone can hide their photo or ask to be unnamed at any time. You can take the story back to guests-only whenever you like.')}</div>`)}
${K.input({ id: 'h-hub-story-last', label: 'Your last word', placeholder: 'Thank you for being part of our day.' })}
<div class="rowf">${open(btn('Preview your story', { icon: 'eye' }), 'preview')}</div>
</div>`)}`,
  footer: a(btn('Save story', { rank: 'main', cls: 'cta' }), K.toast('Story saved')),
};

// ───────── Save the Date (rise): five steps and the wax seal ─────────
const STD = 'h-hub-std';
const STD_NAMES = ['Readability, font and accent', 'What your film shows', 'How your film ends', 'Set the mood', 'How your page opens', 'Make your wax seal'];
const stdStep = (n, inner) =>
  K.step(STD, n, `<div class="col-g"><div class="rowf"><div style="flex:1;min-width:0">${lab(`Step ${n} of ${STD_NAMES.length}`)}<div class="h2">${STD_NAMES[n - 1]}</div></div>${n > 1 ? a(ib('arrow-left', 'fill'), K.next(STD, n - 1), 'aria-label="Back"') : ''}${n < STD_NAMES.length ? a(ib('arrow-right', 'fill'), K.next(STD, n + 1), 'aria-label="Next step"') : ''}</div>${inner}</div>`);

const stdPanel = {
  id: `${P}std`, kind: 'rise', tab: 'Hub', title: 'Save the Date', sub: 'Your film · it opens your Event Hub',
  body: `<div class="ph" style="height:170px;flex:none;display:grid;place-items:center"><span class="pl">Live preview</span><b>${S.event}</b></div>
<div class="rowf">${K.pills('h-hub-std-device', ['Phone', 'Laptop'])}${SP}${a(btn('Replay', { icon: 'rotate-ccw' }), K.toast('Replaying the opening from the beginning'))}</div>
${stdStep(1, `${q('Keep your names crisp over the background. Auto adapts to your choice.')}
<div class="card rows">
${frow('Readability', '', K.select({ id: 'h-hub-std-read', options: ['Auto', 'Lighten', 'Darken'] }))}
${frow('Pick your font', '', K.select({ id: 'h-hub-std-font', options: FONTS }))}
${frow('Accent colour', 'The “Add to calendar” button', K.select({ id: 'h-hub-std-accent', options: ['Mood Board', 'Sage', 'Dusty rose', 'Champagne'] }))}
</div>`)}
${stdStep(2, `${q('Your film fills from your event. Edit here to set film-only text. Your event stays unchanged.')}
<div class="card rows">${frow('Wedding date', 'Your chosen date', ans(DAY))}</div>
${K.input({ id: 'h-hub-std-names', label: 'Your names', value: S.eventPlain, required: true })}
${K.input({ id: 'h-hub-std-ceremony', label: 'Ceremony venue', value: 'Santuario de San Jose' })}
${K.input({ id: 'h-hub-std-reception', label: 'Reception venue', value: S.venue })}
${K.input({ id: 'h-hub-std-city', label: 'City or area', value: S.city })}
${K.input({ id: 'h-hub-std-line', label: 'A line from your story', placeholder: 'Seven years, one umbrella' })}
<div class="rowf">${a(btn('Autofill from my event details', { icon: 'wand-sparkles' }), K.toast('Filled from your event details'))}</div>`)}
${stdStep(3, `${K.pills('h-hub-std-end', ['Photos', 'Video'])}
${K.view('h-hub-std-end', 'Photos', `<div class="col-g">${q('6 photos from your gallery close the film.')}<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">${[1, 2, 3, 4, 5, 6].map((n) => ph(72, `Photo ${n}`, 'photo')).join('')}</div><div class="rowf">${a(btn('Choose photos', { icon: 'images' }), K.toast('Choose photos from your phone'))}</div></div>`, true)}
${K.view('h-hub-std-end', 'Video', `<div class="col-g">${ph(120, 'Your video')}${q('Plays right in your film. Your video is checked before it appears on your page.')}<div class="card rows">${frow('How the video plays', 'Fill trims the edges · Fit shows the whole frame', K.pills('h-hub-std-fit', ['Fill', 'Fit']))}</div><div class="rowf">${a(btn('Upload a video', { icon: 'upload' }), K.toast('Choose a video from your phone'))}</div></div>`)}`)}
${stdStep(4, `${q('Your film plays your Event Hub song. Add or change it, or turn music off for a silent film.')}
<div class="card rows">${K.sw({ label: 'Play music in your film', sub: 'Your song plays through the film', on: true })}${frow('Your song', 'This becomes your Event Hub song', st('Added', 'ok'))}</div>
<div class="rowf" style="flex-wrap:wrap">${a(btn('Change the song', { icon: 'upload' }), K.toast('Choose a song from your phone'))}${a(btn('Use your Music Maker song', { icon: 'music' }), K.open('h-tools'))}</div>`)}
${stdStep(5, `${q('The opening lifts away to show your film. The film is built: now choose its entrance.')}
<div class="card pad col-g"><div class="rowf">${lock}${lab('Part of Event Pro')}${SP}${K.price()}</div><div class="h3">Cinematic opening</div>${q('Your page opens like an envelope, sealed with your own wax seal, before the film plays.')}<div class="rowf">${a(btn('See Event Pro', { icon: 'gem' }), K.open('h-tools'))}</div></div>
${rows(
    row({ t: 'Save-the-Date views', s: '84 in all · 12 in the last 7 days · 3 today', lead: ic('eye') }),
    open(row({ t: 'Go live', s: 'Launch now, or schedule for later · in Event Hub settings', chev: true }), 'settings'),
  )}`)}
${stdStep(6, `<div class="ph" style="height:180px;flex:none;display:grid;place-items:center">${ic('stamp', 56)}<span class="pl">Tap to drip · Hold to pour</span></div>
${q('<span id="h-hub-seal-word">Drip any amount of wax, then push the stamp into it.</span>')}
<div class="rowf" style="flex-wrap:wrap">${a(btn('Pour wax', { icon: 'droplet' }), K.set('h-hub-seal-word', 'Ready. Pour more or push the stamp into the wax.'))}${a(btn('Push to stamp', { icon: 'stamp' }), K.set('h-hub-seal-word', 'A crisp, clean press: just right.'))}${a(btn('Try again', { icon: 'rotate-ccw', rank: 'link' }), K.set('h-hub-seal-word', 'Drip any amount of wax, then push the stamp into it.'))}</div>
<div class="card rows">${frow('Wax colour', '', K.select({ id: 'h-hub-seal-colour', options: ['Mood Board', 'Burgundy', 'Gold', 'Sage'] }))}${frow('Finish', '', K.pills('h-hub-seal-finish', ['Matte', 'Glossy']))}</div>
<div class="rowf">${a(btn('Love it, use this seal', { icon: 'check' }), K.toast('Your seal is saved'))}</div>`)}`,
  footer: a(btn('Render my Save the Date', { rank: 'main', cls: 'cta' }), K.toast('Saved. Your film is live at full quality.', { then: 'close' })),
};

// ───────── Living hero (rise) · Stories about your day (sheet) ─────────
const LH = 'h-hub-lh';
const heroPanel = {
  id: `${P}living-hero`, kind: 'rise', tab: 'Hub', title: 'Living hero', sub: 'A few seconds of your own video, on a gentle loop',
  body: `<div>${q('Your event’s media allowance')}<div class="prog" style="margin-top:6px"><i style="width:34%"></i></div></div>
${K.step(LH, 1, `<div class="col-g">${lab('Your hero now')}${ph(190, 'Hero photo', 'photo')}${q('<span id="h-hub-lh-now">A still photo is set.</span>')}
<div class="col-g ctr" style="padding:16px;border:1px dashed var(--line);border-radius:var(--r-md)"><b>Choose a video</b>${q('We use a few seconds of it. Everything happens on your phone: nothing uploads until you save.')}<div class="rowf">${a(btn('Choose a video', { icon: 'video' }), K.next(LH, 2))}${a(btn('Choose a photo', { icon: 'image' }), K.set('h-hub-lh-now', 'A new still photo is chosen. Save to use it.'), K.toast('Photo chosen'))}</div></div></div>`)}
${K.step(LH, 2, `<div class="col-g">${ph(190, 'Your video')}
<div class="card rows">${frow('Start of your clip', '', K.select({ id: 'h-hub-lh-start', options: ['0:02', '0:04', '0:06', '0:08'], on: '0:04' }))}${frow('Freeze frame (your photo)', 'Your printed photo, the poster, and what shows on slow connections', K.select({ id: 'h-hub-lh-freeze', options: ['0:04', '0:05', '0:06', '0:07'], on: '0:06' }))}</div>
<div class="rowf" style="flex-wrap:wrap">${a(btn('Make it move', { icon: 'play' }), K.next(LH, 3), K.set('h-hub-lh-now', 'A living hero is ready. Save to use it.'))}${a(btn('Use a photo instead', { icon: 'image' }), K.next(LH, 1))}${a(btn('Cancel', { rank: 'link' }), K.next(LH, 1))}</div></div>`)}
${K.step(LH, 3, `<div class="col-g">${lab('Your living hero')}${ph(190, 'Plays forward, then reverses')}${q('It plays forward, then reverses, on a gentle loop.')}<div class="rowf">${a(btn('Start over', { icon: 'rotate-ccw' }), K.next(LH, 1))}</div></div>`)}`,
  footer: a(btn('Save as my hero', { rank: 'main', cls: 'cta' }), K.toast('Saved. Your Event Hub now leads with it.', { then: 'close' })),
};

const storyRow = (t, by, on) =>
  `<div class="col-g" style="padding:4px 0 8px">${K.sw({ label: t, sub: `by ${by}`, on })}<div class="rowf" style="padding:0 14px">${a(btn('Read it', { icon: 'book-open', rank: 'link' }), K.toast(`Opens on ${by}’s own page`))}</div></div>`;
const storiesPanel = {
  id: `${P}stories`, kind: 'sheet', tab: 'Hub', title: 'Stories about your day',
  body: `${q('When one of your suppliers publishes their side of the day, it appears here for you to add. Switched off, a story is not shown on your wedding. It is still on their own page.')}
<div class="card rows">
${storyRow('A sunrise prenup, in forty frames', S.suppliers[1].n, true)}
${storyRow('Tasting day: how the menu came together', S.suppliers[0].n, false)}
${storyRow('Choosing the songs for the walk', S.suppliers[4].n, true)}
</div>`,
};

export const panels = [...viewPanels, ...lookPanels, ...editPanels, ...invitationPanels, storyPanel, stdPanel, heroPanel, storiesPanel];
