// Host · Guests tab of the working prototype. Copies the approved drawing G1 (event_dashboard_simpler_2026-12-01): "Needs you"
// first, the selector Guests | Seats on the pinned row, Map in Show & sort, March in the gear. Every old page behind the tab
// opens on top of it. Sample people, tables and statuses come from K.SAMPLE so this tab agrees with the others.
import * as K from './kit.mjs';
const { a, btn, ib, st, row, rows, ic, esc } = K;

// ───────── small layout helpers (no new look: house classes only) ─────────
const col = (...x) => `<div class="col-g">${x.flat().join('')}</div>`;
const lab = (w) => `<div class="lab">${w}</div>`;
const q = (w) => `<div class="q">${w}</div>`;
const card = (...x) => `<div class="card rows">${x.flat().join('')}</div>`;
const pad = (...x) => `<div class="card pad"><div class="col-g">${x.flat().join('')}</div></div>`;
const frow = (label, piece, small = '') => `<div class="frow"><div class="l">${label}${small ? `<small>${small}</small>` : ''}</div>${piece}</div>`;
const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
const head = (word, right = '') => `<div class="rowf"><span class="h3">${word}</span>${right}</div>`;
const pic = (word, h) => `<div class="ph" style="height:${h}px;flex:none"><span class="pl">${word}</span></div>`;
const grow = (piece) => `<div style="flex:1;min-width:0;display:flex;flex-direction:column">${piece}</div>`;
const sp = '<span class="sp"></span>';
const av = (ini) => `<span class="av">${ini}</span>`;
/** The row's remove (the shipped row removes on a swipe; here it is a small button). It offers Undo. */
const rm = (who, word = `${who} removed`) => a(`<span class="ib">${ic('trash-2', 16)}</span>`, K.remove(word), `aria-label="Remove ${who}"`);
const withId = (piece, id) => a(piece, `id="${id}"`);

// ───────── the sample people ─────────
const EV = K.SAMPLE;
const TABLES = ['Table 1', 'Table 2', 'Table 3'];
const PLACES = ['Not seated', ...TABLES];
const SIDE = { Bride: 'Bride’s side', Groom: 'Groom’s side' };
const STATUS = {
  coming: ['Coming', 'ok'],
  noreply: ['Invited · no answer yet', 'warn'],
  toinvite: ['No invitation yet', 'acc'],
  declined: ['Can’t come', 'bad'],
};
const G = EV.guests.map((g, i) => ({
  ...g,
  i,
  first: g.n.split(' ')[0],
  ini: g.n.split(' ').map((w) => w[0]).join(''),
  sheet: `h-guests-g-${i}`,
  pill: `h-guests-st-${i}`,
  seat: `h-guests-seat-${i}`,
  facts: [SIDE[g.side], g.role, g.plus ? `+1 ${g.plus}` : ''].filter(Boolean).join(' · '),
}));
const coming = G.filter((g) => g.s === 'coming');

/** One guest in the list: opens their sheet; the status word is the one their sheet and the send run change. */
const guestRow = (g) =>
  K.item(
    a(row({ lead: av(g.ini), t: g.n, s: `${withId(st(...STATUS[g.s]), g.pill)} · ${g.facts}`, e: rm(g.n) }), K.open(g.sheet)),
    { s: g.s },
  );
/** A row that follows the guest's table: it shows in whichever place their sheet's Table says. */
const seatedAt = (g, place) => {
  const plus = g.plus ? a(row({ lead: av(g.plus.split(' ').map((w) => w[0]).join('')), t: g.plus, s: `${g.n}’s +1` }), K.open(g.sheet)) : '';
  const me = a(row({ lead: av(g.ini), t: g.n, s: [SIDE[g.side], g.role].filter(Boolean).join(' · ') }), K.open(g.sheet));
  return K.view(g.seat, place, `<div class="rows">${me}${plus}</div>`, (g.table || 'Not seated') === place);
};
const tableWord = (g) => PLACES.map((p) => K.view(g.seat, p, p === 'Not seated' ? 'No table yet' : p, (g.table || 'Not seated') === p)).join('');

// ───────── the tab: Guests view ─────────
const TPL = K.tpl(
  'h-guests-tpl',
  K.item(
    a(row({ lead: ic('user-round'), t: '{{v}}', s: `${st(...STATUS.toinvite)} · Just added`, e: rm('this guest', 'Guest removed') }), K.open('h-guests-new')),
    { s: 'toinvite' },
  ),
);

const needsYou = col(
  lab('Needs you'),
  head('To invite', `<span class="q">${K.count('h-guests-toinvite')}</span>${sp}${a(btn('Send invites', { icon: 'send', rank: 'main' }), K.open('h-guests-send'))}`),
  K.list('h-guests-toinvite', G.filter((g) => g.s === 'toinvite').map(guestRow), { emptyWord: 'Nobody here.' }),
  head('No reply', `<span class="q">${K.count('h-guests-noreply')}</span>${sp}${a(btn('Nudge', { icon: 'bell-ring' }), K.open('h-guests-nudge'))}`),
  K.list('h-guests-noreply', G.filter((g) => g.s === 'noreply').map(guestRow), { emptyWord: 'Nobody here.' }),
  rows(a(row({ t: 'Asking to join', s: 'People who asked through your link', e: K.count('h-guests-req'), chev: true }), K.open('h-guests-claims'))),
);

const doors = rows(
  a(row({ lead: ic('qr-code'), t: 'Share your link', s: 'One link and QR for every guest', chev: true }), K.open('h-guests-invite')),
  a(row({ lead: ic('users'), t: 'Hosts', s: `${EV.hosts.join(' · ')}`, chev: true }), K.open('h-guests-hosts')),
  a(row({ lead: ic('hand-heart'), t: 'Principal sponsors', s: 'Ninong and ninang, by walk', e: K.count('h-guests-sp'), chev: true }), K.open('h-guests-sponsors')),
  a(row({ lead: ic('contact'), t: 'Who is here', s: 'Everyone in this event', chev: true }), K.open('h-guests-people')),
);

const guestsView = `<div class="col-g" data-list="h-guests-all">${needsYou}${doors}${lab(`Entourage · ${K.count('h-guests-entourage')}`)}${K.list(
  'h-guests-entourage',
  G.filter((g) => g.role && g.s !== 'toinvite' && g.s !== 'noreply').map(guestRow),
  { emptyWord: 'Nobody here.' },
)}${lab(`Guests · ${K.count('h-guests-rest')}`)}${K.list(
  'h-guests-rest',
  G.filter((g) => !g.role && (g.s === 'coming' || g.s === 'declined')).map(guestRow),
  { emptyWord: 'Nobody here.' },
)}<p class="q pempty" data-empty="h-guests-all" hidden>No guest matches that search.</p>${TPL}</div>`;

// ───────── the tab: Seats view ─────────
const tableCard = (t) =>
  card(`<div class="row"><div class="t"><b>${t}</b><span>Round table · 10 seats</span></div></div>`, G.map((g) => seatedAt(g, t)));
const seatsList = col(
  TABLES.map(tableCard),
  card(
    `<div class="row"><div class="t"><b>No seat yet</b><span>Open a guest to choose their table</span></div></div>`,
    G.filter((g) => g.s !== 'declined').map((g) => seatedAt(g, 'Not seated')),
  ),
);
const seatsView = col(
  `<div class="rowf">${K.select({ id: 'h-guests-look', options: ['List', '2D floor plan', '3D room'], views: 'h-guests-look' })}${sp}<span class="q">${EV.venue}</span></div>`,
  K.view('h-guests-look', 'List', seatsList, true),
  K.view(
    'h-guests-look',
    '2D floor plan',
    col(
      pic('2D floor plan · the stage at the top, three round tables', 240),
      q('One plan, two views. Move a table here and it moves there.'),
      rows(a(row({ lead: ic('rotate-3d'), t: 'Same layout in 3D', s: 'Full screen', chev: true }), K.open('h-guests-room'))),
    ),
  ),
  K.view(
    'h-guests-look',
    '3D room',
    col(
      pic('3D room', 240),
      q('Editing happens in 2D: tables, seats and the floor.'),
      rows(a(row({ lead: ic('footprints'), t: 'Walk around', s: 'Opens the room full screen', chev: true }), K.open('h-guests-room'))),
    ),
  ),
  lab('Share and print'),
  rows(
    a(row({ lead: ic('rotate-3d'), t: '3D room', s: 'Walk the room and sit everyone down', chev: true }), K.open('h-guests-room')),
    a(row({ lead: ic('video'), t: 'Walkthrough videos', s: 'The walk to each zone of tables', chev: true }), K.open('h-guests-walk')),
    a(row({ lead: ic('list-ordered'), t: 'Entrance seating chart', s: 'One sheet for the door · by table or A to Z', chev: true }), K.open('h-guests-chart')),
    a(row({ lead: ic('ellipsis'), t: 'More seat-plan tools', s: 'Caterer meal counts and plan pages', chev: true }), K.open('h-guests-seat-tools')),
  ),
);

export const tab = {
  name: 'Guests',
  title: 'Guests',
  sub: `${K.count('h-guests-all')} guests · ${K.count('h-guests-all', 'coming')} coming · ${K.count('h-guests-all', 'declined')} can’t come · ${K.count('h-guests-all', 'noreply')} no reply`,
  pin: `${K.pills('h-guests-v', ['Guests', 'Seats'])}${sp}${a(ib('info'), K.toast('Counted from the list just now.'), 'aria-label="About the count"')}${a(ib('settings', 'fill'), K.open('h-guests-settings'), 'aria-label="Guests settings"')}`,
  body: K.view('h-guests-v', 'Guests', guestsView, true) + K.view('h-guests-v', 'Seats', seatsView),
  thumb: `${grow(K.search('h-guests-all', 'Search guests'))}${a(ib('plus'), K.open('h-guests-add'), 'aria-label="Add a guest"')}${a(ib('sliders-horizontal'), K.open('h-guests-sort'), 'aria-label="Show and sort"')}`,
};

// ───────── one sheet per guest ─────────
const guestSheet = (g) => {
  const invite =
    g.s === 'toinvite'
      ? a(btn('Send invite', { icon: 'send', rank: 'main', cls: 'cta' }), K.set(g.pill, STATUS.noreply[0], 'warn'), K.toast(`Invite sent to ${g.first}`, { then: 'close' }))
      : g.s === 'noreply'
        ? a(btn('Send again', { icon: 'send', rank: 'main', cls: 'cta' }), K.toast(`Invite sent again to ${g.first}`, { then: 'close' }))
        : a(btn(`Share ${g.first}’s invitation`, { icon: 'share', rank: 'main', cls: 'cta' }), K.toast('Invitation link copied', { then: 'close' }));
  return {
    id: g.sheet,
    kind: 'sheet',
    tab: 'Guests',
    title: g.n,
    body:
      q(g.facts) +
      lab('Reply') +
      `<div class="rowf">${a(btn('Coming', { icon: 'check' }), K.set(g.pill, 'Coming', 'ok'), K.toast(`${g.first} is marked coming`, { then: 'close' }))}${a(
        btn('Can’t come', { icon: 'x' }),
        K.set(g.pill, 'Can’t come', 'bad'),
        K.toast(`${g.first} is marked as not coming`, { then: 'close' }),
      )}</div>` +
      lab('Role and group') +
      card(
        frow('Side', K.select({ id: `h-guests-side-${g.i}`, options: ['Bride’s side', 'Groom’s side', 'Both'], on: SIDE[g.side] })),
        frow('Role in wedding', K.select({ id: `h-guests-role-${g.i}`, options: ['Guest', 'Best Man', 'Maid of Honor', 'Principal Sponsor', 'Bridesmaid', 'Groomsman'], on: g.role || 'Guest' })),
        frow('Group', K.select({ id: `h-guests-group-${g.i}`, options: ['No group', 'Family', 'Friends', 'Work'], on: g.role ? 'Friends' : 'Family' })),
      ) +
      lab('Seat plan') +
      card(frow('Table', K.select({ id: `h-guests-table-${g.i}`, options: PLACES, on: g.table || 'Not seated', views: g.seat }), 'Seats moves them as soon as you choose')) +
      lab('Additional guests') +
      card(
        K.sw({ label: 'Brings a +1', sub: g.plus ? `Their +1 · ${g.plus}` : 'None · a +1 brings no one', on: Boolean(g.plus) }),
        frow('Meal', K.select({ id: `h-guests-meal-${g.i}`, options: ['No preference', 'Beef', 'Chicken', 'Fish', 'Vegetarian'] })),
      ) +
      lab('Name and contact') +
      K.input({ id: `h-guests-mobile-${g.i}`, label: 'Mobile', placeholder: '+63 …', type: 'tel' }) +
      K.input({ id: `h-guests-email-${g.i}`, label: 'Email', placeholder: `${g.first.toLowerCase()}@example.com`, type: 'email' }) +
      K.area({ id: `h-guests-note-${g.i}`, label: 'Private note · only you', placeholder: `Only you and your co-hosts see this. ${g.first} never sees it.`, rows: 2 }) +
      rows(
        a(row({ lead: ic('link', 18), t: 'Copy invitation link', s: 'Their own link and QR' }), K.toast('Invitation link copied')),
        a(row({ lead: ic('rotate-ccw', 18), t: 'Reset reply', s: 'Their link, QR and seat stay' }), K.set(g.pill, STATUS.noreply[0], 'warn'), K.toast(`${g.first}’s reply is cleared`, { then: 'close' })),
      ),
    footer: invite,
  };
};

// ───────── the send run (stays a full page) and Nudge, the same run on guests who have not answered ─────────
const run = ({ id, name, title, sub, people, verb, done }) => {
  const n = people.length;
  const steps = people.map((g, k) =>
    K.step(
      name,
      k + 1,
      col(
        `<div class="rowf">${k > 0 ? a(ib('chevron-left'), K.next(name, k), 'aria-label="Previous guest"') : ''}<span class="lab">Invite · ${k + 1} of ${n}</span>${sp}${a(btn('Invite later', { rank: 'link' }), K.next(name, k + 2))}</div>`,
        pad(`<div class="h2">${g.n}</div>`, q(`${SIDE[g.side]} · No number yet: share by link`)),
        K.area({
          id: `${id}-msg-${g.i}`,
          label: 'The message',
          rows: 5,
          value: `Hi ${g.first}! You are invited to ${EV.eventPlain}’s wedding on ${EV.date} at ${EV.venue}. Your own invitation and QR: setnayan.com/carmina-and-paolo/i/${g.first.toLowerCase()}`,
        }),
        `<div class="rowf">${a(btn('Copy message', { icon: 'copy' }), K.toast(`Copied. Paste it to ${g.first} in Messenger or Viber.`))}${a(btn('Send in an app', { icon: 'share' }), K.toast('Your phone’s share menu opens here'))}</div>`,
        a(
          btn('Mark as sent', { icon: 'check', rank: 'main', cls: 'cta' }),
          K.set(g.pill, STATUS.noreply[0], 'warn'),
          K.next(name, k + 2),
          K.toast(`${verb} ${g.first}`),
        ),
      ),
    ),
  );
  const last = K.step(
    name,
    n + 1,
    col(
      `<div class="empty"><h3>That is everyone for now.</h3><p class="q">${done}</p></div>`,
      a(btn('Back to the Guest list', { icon: 'check', rank: 'main', cls: 'cta' }), K.close()),
      a(btn('Go through them again', { cls: 'cta' }), K.next(name, 1)),
    ),
  );
  return { id, kind: 'page', tab: 'Guests', title, sub, body: steps.join('') + last, action: a(ib('info'), K.toast('Each guest gets their own link and QR. Nothing is sent until you send it.'), 'aria-label="About sending invites"') };
};

// ───────── sponsors (sample) ─────────
const SPONSORS = [
  { n: 'Marcel Reyes-Santos', side: 'Groom’s side', rel: 'Mom’s brother', kind: 'principal sponsor', walk: 'Walk 1', s: ['Accepted', 'ok'] },
  { n: 'Corazon Lim', side: 'Bride’s side', rel: 'Family friend', kind: 'principal sponsor', walk: 'Walk 1', s: ['Awaiting reply', 'warn'] },
  { n: 'Ramon Cruz', side: 'Groom’s side', rel: 'Godfather', kind: 'principal sponsor', walk: 'Walk 2', s: ['Not yet invited', 'q'] },
  { n: 'Liza Santos', side: 'Groom’s side', rel: 'Cousin', kind: 'cord sponsor', walk: '', s: ['Declined', 'bad'] },
].map((s, i) => ({ ...s, i, first: s.n.split(' ')[0], sheet: `h-guests-sp-${i}`, pill: `h-guests-spst-${i}` }));
const sponsorRow = (s) =>
  K.item(a(row({ t: s.n, s: `${withId(st(...s.s), s.pill)} · ${[s.walk, s.side].filter(Boolean).join(' · ')}`, e: rm(s.n) }), K.open(s.sheet)));
const sponsorSheet = (s) => ({
  id: s.sheet,
  kind: 'sheet',
  tab: 'Guests',
  title: s.n,
  body:
    `<div>${kv('Role', `${s.kind} · ${s.side}`)}${s.walk ? kv(s.walk, s.i === 0 ? 'walks with Corazon Lim' : s.i === 1 ? 'walks with Marcel Reyes-Santos' : 'no partner yet') : ''}${kv('Relationship', s.rel)}</div>` +
    K.area({
      id: `h-guests-spmsg-${s.i}`,
      label: `Invite ${s.n}`,
      rows: 4,
      value: `Dear ${s.first}, we would be honoured to have you as our ${s.kind} on ${EV.date}. With love, ${EV.eventPlain}`,
    }) +
    `<div class="rowf">${a(btn('Copy to clipboard', { icon: 'copy' }), K.toast('Message copied'))}${a(
      btn('Mark invitation sent', { icon: 'send' }),
      K.set(s.pill, 'Awaiting reply', 'warn'),
      K.toast(`Marked as sent to ${s.first}`),
    )}</div>` +
    rows(a(row({ lead: ic('pencil', 18), t: 'Edit', s: 'Name, relationship, email, phone', chev: true }), K.open('h-guests-sp-add'))),
  footer: `<div class="rowf">${a(btn('Marked yes', { icon: 'circle-check', rank: 'main' }), K.set(s.pill, 'Accepted', 'ok'), K.toast(`${s.first} accepted. They are added to your guest list.`, { then: 'close' }))}${a(
    btn('Declined', { icon: 'circle-x' }),
    K.set(s.pill, 'Declined', 'bad'),
    K.toast(`${s.first} is marked as declined`, { then: 'close' }),
  )}</div>`,
});

// ───────── access (sample) ─────────
const ASK_PARTS = [
  ['Seats', 'can make changes · Look up where a guest is sitting.'],
  ['Schedule', 'can make changes · The schedule of the day.'],
  ['Budget', 'can see it and propose changes'],
];
const PEOPLE_TO_ADD = ['Liza Santos', 'Jun Cruz', 'Mila Aquino'];
const bookedSuppliers = EV.suppliers.filter((s) => s.s === 'Booked');

export const panels = [
  ...G.map(guestSheet),

  // ───────── add ─────────
  {
    id: 'h-guests-add',
    kind: 'sheet',
    tab: 'Guests',
    title: 'Quick add',
    body:
      K.input({ id: 'h-guests-add-name', label: 'First and last name', placeholder: 'Type a name', enter: 'h-guests-add-btn' }) +
      card(
        frow('Side', K.select({ id: 'h-guests-add-side', options: ['Bride’s side', 'Groom’s side', 'Both'] })),
        frow('Role', K.select({ id: 'h-guests-add-role', options: ['Guest', 'Best Man', 'Maid of Honor', 'Principal Sponsor', 'Bridesmaid', 'Groomsman'] })),
        frow('Group', K.select({ id: 'h-guests-add-group', options: ['No group', 'Family', 'Friends', 'Work'] })),
      ) +
      lab('Add another way') +
      rows(
        a(row({ lead: ic('contact', 18), t: 'From your people', s: 'People from your other events', chev: true }), K.open('h-guests-frompeople')),
        a(row({ lead: ic('file-up', 18), t: 'Import a file', s: 'Excel, Numbers or Google Sheets', chev: true }), K.open('h-guests-import')),
        a(row({ lead: ic('pencil', 18), t: 'Fill in every detail', s: 'Contact, seat and +1 for the guest you just added', chev: true }), K.open('h-guests-new')),
      ),
    footer: a(btn('Add guest', { icon: 'plus', rank: 'main', cls: 'cta' }), 'id="h-guests-add-btn"', K.add('h-guests-toinvite', 'h-guests-add-name', 'h-guests-tpl'), K.toast('Added under To invite')),
  },
  {
    id: 'h-guests-new',
    kind: 'sheet',
    tab: 'Guests',
    title: 'Guest details',
    body:
      q('For the guest you just added. Nothing here is needed to invite them.') +
      card(
        frow('Side', K.select({ id: 'h-guests-new-side', options: ['Bride’s side', 'Groom’s side', 'Both'] })),
        frow('Role in wedding', K.select({ id: 'h-guests-new-role', options: ['Guest', 'Best Man', 'Maid of Honor', 'Principal Sponsor', 'Bridesmaid', 'Groomsman'] })),
        frow('Group', K.select({ id: 'h-guests-new-group', options: ['No group', 'Family', 'Friends', 'Work'] })),
        frow('Table', K.select({ id: 'h-guests-new-table', options: PLACES })),
        K.sw({ label: 'Brings a +1', sub: 'None · a +1 brings no one' }),
      ) +
      K.input({ id: 'h-guests-new-mobile', label: 'Mobile', placeholder: '+63 …', type: 'tel' }) +
      K.input({ id: 'h-guests-new-email', label: 'Email', placeholder: 'name@example.com', type: 'email' }),
    footer: a(btn('Save details', { icon: 'check', rank: 'main', cls: 'cta' }), K.toast('Saved', { then: 'close' })),
  },
  {
    id: 'h-guests-frompeople',
    kind: 'sheet',
    tab: 'Guests',
    title: 'Add from your people',
    body:
      K.search('h-guests-pp', 'Search a name…') +
      K.list(
        'h-guests-pp',
        PEOPLE_TO_ADD.map((n, i) =>
          K.item(
            row({
              lead: ic('user-round'),
              t: n,
              s: 'From Paolo’s 30th birthday',
              e: `${K.input({ id: `h-guests-pp-${i}`, type: 'hidden', value: n })}${a(
                btn(`<span id="h-guests-ppw-${i}">Add guest</span>`, { icon: 'plus' }),
                K.add('h-guests-toinvite', `h-guests-pp-${i}`, 'h-guests-tpl'),
                K.set(`h-guests-ppw-${i}`, 'Already here'),
                K.toast(`${n} added under To invite`),
              )}`,
            }),
          ),
        ),
        { emptyWord: 'No one matches.' },
      ) +
      q('People show up here once you have invited them to another of your events or added them on your People page.'),
  },
  {
    id: 'h-guests-import',
    kind: 'rise',
    tab: 'Guests',
    title: 'Import guests from a file',
    sub: 'You see everyone before anything is added',
    body:
      K.step(
        'h-guests-imp',
        1,
        col(
          pad(
            `<div class="h3">1 · Get the guest list file</div>`,
            q('Fill it in with Excel, Numbers or Google Sheets. One person per row.'),
            `<div>${a(btn('Download for Excel / Numbers', { icon: 'download' }), K.toast('Guest list file saved to your downloads'))}</div>`,
            `<div class="rowf">${a(btn('Open in Google Sheets', { rank: 'link' }), K.toast('The file opens in Google Sheets'))}${a(btn('CSV', { rank: 'link' }), K.toast('CSV saved to your downloads'))}</div>`,
          ),
          pad(
            `<div class="h3">2 · Upload it</div>`,
            q('Save your list as CSV, then upload it.'),
            a(btn('Choose file', { icon: 'file-up', rank: 'main', cls: 'cta' }), K.next('h-guests-imp', 2), K.toast('guest-list.csv chosen')),
          ),
        ),
      ) +
      K.step(
        'h-guests-imp',
        2,
        col(
          `<div><div class="h2">We found 4 guests · 1 needs a look</div>${q('guest-list.csv · 1 new · 1 changed · 1 already on your list')}</div>`,
          lab('Need a look · not added'),
          rows(row({ t: 'Row 5 · Ana Reyes', s: 'The same name is in your file twice' })),
          q('Fix this in your file and upload it again. The rest will not be added twice.'),
          lab('Ready'),
          rows(row({ t: 'Jun Cruz', e: 'New' }), row({ t: 'Bea Villanueva', e: 'Update: Email' }), row({ t: 'Miguel Santos', e: 'No change' })),
          K.input({ id: 'h-guests-imp-new', type: 'hidden', value: 'Jun Cruz' }),
          a(btn('Add 1 guest', { icon: 'check', rank: 'main', cls: 'cta' }), K.add('h-guests-toinvite', 'h-guests-imp-new', 'h-guests-tpl'), K.next('h-guests-imp', 3)),
          a(btn('Choose another file', { cls: 'cta' }), K.next('h-guests-imp', 1)),
        ),
      ) +
      K.step(
        'h-guests-imp',
        3,
        col(
          `<div class="empty"><h3>1 guest added</h3><p class="q">Jun Cruz is under To invite. Bea Villanueva’s email was updated.</p></div>`,
          a(btn('Back to the guest list', { icon: 'check', rank: 'main', cls: 'cta' }), K.close()),
        ),
      ),
  },

  // ───────── the send run and Nudge ─────────
  run({
    id: 'h-guests-send',
    name: 'h-guests-run',
    title: 'Send invites',
    sub: 'One by one · each guest their own link',
    people: G.filter((g) => g.s === 'toinvite'),
    verb: 'Marked as sent to',
    done: 'Anyone you set aside stays under To invite.',
  }),
  run({
    id: 'h-guests-nudge',
    name: 'h-guests-nrun',
    title: 'Nudge',
    sub: 'Invited · no answer yet',
    people: G.filter((g) => g.s === 'noreply'),
    verb: 'Sent again to',
    done: 'They stay under No reply until they answer.',
  }),

  // ───────── share the link ─────────
  {
    id: 'h-guests-invite',
    kind: 'sheet',
    tab: 'Guests',
    title: 'Invite guests',
    body:
      `<div class="rowf" style="align-items:flex-start;gap:14px"><div class="ph" style="width:104px;height:104px;flex:none"><span class="pl">QR</span></div><div class="col-g" style="flex:1;min-width:0;gap:8px">${lab('Your invite link')}<div class="q" style="overflow-wrap:anywhere">setnayan.com/carmina-and-paolo/invite</div><div>${a(
        btn('Download QR', { icon: 'download' }),
        K.toast('QR saved to your downloads'),
      )}</div></div></div>` +
      pad(
        lab('For a group chat'),
        q(`You are invited to ${EV.event}’s wedding on ${EV.date}. Tap the link to find your name and reply: setnayan.com/carmina-and-paolo/invite`),
        `<div>${a(btn('Copy message', { icon: 'copy' }), K.toast('Message copied'))}</div>`,
      ) +
      rows(
        a(row({ t: 'Send invites one by one', s: 'Each guest gets their own link and QR.', chev: true }), K.open('h-guests-send')),
        a(row({ t: 'How guests get in', s: 'Only my list · They reply', chev: true }), K.open('h-guests-settings')),
        a(row({ t: 'Requests waiting for you to confirm', e: K.count('h-guests-req'), chev: true }), K.open('h-guests-claims')),
        a(row({ t: 'Theme', s: 'Set in your Event Hub', chev: true }), K.go('host:Hub')),
        a(row({ t: 'Event QR for your crew', s: 'Pairs your suppliers’ devices. Not for guests.', chev: true }), K.open('h-guests-crewqr')),
        a(row({ lead: ic('refresh-cw', 18), t: 'Regenerate QR', s: 'The previous link stops working.' }), K.toast('New link and QR made. The previous link no longer works.')),
      ),
    footer: a(btn('Copy link', { icon: 'copy', rank: 'main', cls: 'cta' }), K.toast('Link copied')),
  },
  {
    id: 'h-guests-crewqr',
    kind: 'sheet',
    tab: 'Guests',
    title: 'For your photography + livestream crew',
    body:
      `<div class="rowf" style="align-items:flex-start;gap:14px"><div class="ph" style="width:120px;height:120px;flex:none"><span class="pl">Crew QR</span></div><div class="col-g" style="flex:1;min-width:0;gap:8px"><div>${kv('Token prefix', '7F3K2M9Q…')}${kv('Last rotated', 'Dec 1, 2026')}</div><div>${a(
        btn('Save QR', { icon: 'share' }),
        K.toast('Crew QR saved to your downloads'),
      )}</div></div></div>` +
      `<div>${a(btn('Regenerate QR', { icon: 'refresh-cw' }), K.toast('New QR made. Print or share this one; the old code no longer pairs new devices.'))}</div>` +
      q('Rotating prints a new code. Crew devices already paired stay paired. Only new pairings using the old code will stop working.') +
      lab('How suppliers use this') +
      rows(
        row({ t: '1 · Pair to event', s: 'Your supplier opens the Setnayan app on their capture device' }),
        row({ t: '2 · They scan this QR', s: 'The device registers with your event and their account' }),
        row({ t: '3 · One QR for everyone', s: 'Suppliers are kept separate by their account' }),
      ),
  },

  // ───────── requests to join ─────────
  {
    id: 'h-guests-claims',
    kind: 'sheet',
    tab: 'Guests',
    title: 'Requests',
    body:
      `<div class="rowf"><span class="hero-n">${K.count('h-guests-req')}</span><div><div>asked to join</div>${q('1 looks like someone already on your list')}</div></div>` +
      K.input({ id: 'h-guests-req-new', type: 'hidden', value: 'Mila Santos' }) +
      K.list(
        'h-guests-req',
        [
          K.item(
            `<div class="row on" style="flex-wrap:wrap"><div class="t" style="flex-basis:100%"><b>Dan Ramos</b><span>${withId(st('Waiting', 'warn'), 'h-guests-req-0')} · Joyfully accepts · 1 seat · 2 days ago</span><span>Same as Daniel Ramos</span></div>${a(
              btn('Accept'),
              K.set('h-guests-req-0', 'Accepted', 'ok'),
              K.toast('Accepted. Dan Ramos keeps his QR and link.'),
            )}${a(btn('Decline'), K.set('h-guests-req-0', 'Declined', 'q'), K.toast('Declined'))}${a(
              btn('Link', { icon: 'link', rank: 'main' }),
              K.set('h-guests-req-0', 'Linked to Daniel Ramos', 'ok'),
              K.toast('Linked to Daniel Ramos on your list'),
            )}</div>`,
          ),
          K.item(
            `<div class="row" style="flex-wrap:wrap"><div class="t" style="flex-basis:100%"><b>Mila Santos</b><span>${withId(st('Waiting', 'warn'), 'h-guests-req-1')} · Joyfully accepts · 2 seats · yesterday</span><span>No one like this on your list</span></div>${a(
              btn('Accept', { icon: 'check' }),
              K.add('h-guests-toinvite', 'h-guests-req-new', 'h-guests-tpl'),
              K.set('h-guests-req-1', 'Accepted', 'ok'),
              K.toast('Mila Santos is added to your list'),
            )}${a(btn('Decline'), K.set('h-guests-req-1', 'Declined', 'q'), K.toast('Declined'))}</div>`,
          ),
        ],
        { emptyWord: 'Nobody is waiting.' },
      ) +
      q('They already hold their own QR and link. Nothing is emailed.'),
  },

  // ───────── the gear ─────────
  {
    id: 'h-guests-settings',
    kind: 'sheet',
    tab: 'Guests',
    title: 'Guests settings',
    body:
      lab('Plan the day') +
      rows(
        a(row({ lead: ic('footprints'), t: 'March', s: 'Full screen', chev: true }), K.open('h-guests-march')),
        a(row({ lead: ic('scan-qr-code'), t: 'Check-in desk', s: 'The door, on the day', chev: true }), K.open('h-guests-checkin')),
        a(row({ lead: ic('gift'), t: 'Souvenir table', s: 'Who has collected theirs', chev: true }), K.open('h-guests-souvenirs')),
        a(row({ lead: ic('coffee'), t: 'Tea ceremony', s: 'Only on events with the Chinese tradition', chev: true }), K.open('h-guests-tea')),
      ) +
      lab('Getting in') +
      card(frow('How guests get in', K.select({ id: 'h-guests-getin', options: ['Only my list · They reply', 'Only my list · No reply', 'My list + requests · They reply', 'My list + requests · No reply', 'Open · Anyone with the link'] }))) +
      lab('Replies') +
      card(
        a(row({ t: 'RSVP asks', s: 'What each guest is asked', e: '6 of 6 on', chev: true }), K.open('h-guests-asks')),
        frow('How guests answer', K.pills('h-guests-answer', ['All at once', 'One by one'])),
        `<div style="padding:8px 14px">${K.input({ id: 'h-guests-replyby', label: 'Reply by', type: 'date', value: '2026-11-28' })}</div>`,
        frow('Replies open', K.select({ id: 'h-guests-ropen', options: ['With the invitation', 'On a date…', 'Closed'] })),
        frow('Replies close', K.select({ id: 'h-guests-rclose', options: ['On the event day', 'On the reply-by date', 'On a date…'] })),
        a(row({ t: 'Requests to join', s: 'People who asked through the link', e: `${K.count('h-guests-req')} waiting`, chev: true }), K.open('h-guests-claims')),
      ) +
      lab('Closing the list') +
      card(
        frow(
          'Finalize guest list',
          a(btn('Finalize now', { icon: 'check', rank: 'main' }), K.set('h-guests-final', 'Finalized. Guests can’t reply after this. You can reopen it any time.'), K.toast('Guest list finalized')),
          `<span id="h-guests-final">It stays open until you finalize it.</span>`,
        ),
        frow('Download as Excel', a(btn('Download', { icon: 'share' }), K.toast('Guest list saved to your downloads')), 'Every guest, in one spreadsheet'),
      ),
  },
  {
    id: 'h-guests-asks',
    kind: 'sheet',
    tab: 'Guests',
    title: 'RSVP asks',
    body:
      q('Yes or no is always asked. Tick what else you want from each guest.') +
      card(...['Plus-ones', 'Meal', 'Dietary', 'Song request', 'A note', 'Mobile'].map((l) => K.sw({ label: l, on: true }))),
    footer: a(btn('Save asks', { icon: 'check', rank: 'main', cls: 'cta' }), K.toast('Saved', { then: 'close' })),
  },
  {
    id: 'h-guests-sort',
    kind: 'sheet',
    tab: 'Guests',
    title: 'Show & sort',
    body:
      lab('Who you see') +
      card(
        frow('Show', K.select({ id: 'h-guests-show', options: ['All guests', 'Coming', 'No reply', 'Can’t come', 'To invite', '+1s'] }), 'Which guests are in the list'),
        frow('Invited to', K.select({ id: 'h-guests-parts', options: ['All parts', 'Ceremony', 'Reception'] }), 'Who is asked to each part'),
      ) +
      lab('How it is laid out') +
      card(
        frow('Look', K.pills('h-guests-lk', ['List', 'Map']), 'List, or where they live'),
        K.view('h-guests-lk', 'Map', a(row({ lead: ic('map'), t: 'Open the map', s: 'Your guests as a tree, full screen', chev: true }), K.open('h-guests-map'))),
        frow('Group by', K.select({ id: 'h-guests-groupby', options: ['Role', 'Side', 'Group', 'Table', 'Reply'] }), 'The headings of the list'),
        frow('Sort', K.select({ id: 'h-guests-sortby', options: ['Importance', 'A to Z', 'Newest first'] }), 'The order inside each heading'),
        K.sw({ label: 'Fold all headings' }),
      ),
    footer: `<div class="rowf">${a(btn('Clear all', { icon: 'x' }), K.toast('Back to everyone, by role'))}${a(
      btn(`Show ${K.count('h-guests-all')} guests`, { icon: 'check', rank: 'main' }),
      K.close(),
    )}</div>`,
  },
  {
    id: 'h-guests-map',
    kind: 'rise',
    tab: 'Guests',
    title: 'Map',
    sub: 'Your guests as a tree',
    action: K.select({ id: 'h-guests-mapby', options: ['By side', 'By group', 'By family'] }),
    body:
      pad(`<div class="h3">${EV.event}</div>`, q('The couple, then everyone who comes with each side.')) +
      `<div class="g2">${['Bride', 'Groom']
        .map((side) =>
          card(
            `<div class="row"><div class="t"><b>${SIDE[side]}</b><span>${G.filter((g) => g.side === side).length} guests</span></div></div>`,
            G.filter((g) => g.side === side).map((g) => a(row({ t: g.n, s: g.s === 'noreply' || g.s === 'toinvite' ? 'no reply' : g.s === 'declined' ? 'not coming' : g.role || 'coming' }), K.open(g.sheet))),
          ),
        )
        .join('')}</div>` +
      q('Show and Group by stay as you set them in Show &amp; sort.'),
  },
  {
    id: 'h-guests-march',
    kind: 'rise',
    tab: 'Guests',
    title: 'March',
    sub: 'Who walks, in order',
    action: a(ib('info'), K.toast('A move shows here first. Guests see it after you apply it.'), 'aria-label="About the march"'),
    body:
      lab('The walk') +
      K.list(
        'h-guests-walkers',
        [
          ['Principal sponsors', 'Marcel Reyes-Santos · Corazon Lim'],
          ['Best Man', 'Daniel Ramos'],
          ['Maid of Honor', 'Bea Villanueva'],
          ['Groom', 'Paolo Santos'],
          ['Bride', 'Carmina Reyes'],
        ].map(([t, s], n) =>
          K.item(row({ lead: `<span class="lab">${n + 1}</span>`, t, s, e: a(`<span class="ib">${ic('x', 16)}</span>`, K.remove(`${t} moved to Not walking`), `aria-label="Move ${t} to Not walking"`) })),
        ),
        { emptyWord: 'Nobody walks yet.' },
      ) +
      lab('Not walking') +
      rows(row({ t: 'Ana Reyes', s: 'Guest' }), row({ t: 'Miguel Santos', s: 'Guest' })) +
      `<div>${a(btn('Preview the march', { icon: 'eye' }), K.toast('The march plays here, in the order above'))}</div>`,
    footer: a(btn('Apply', { icon: 'check', rank: 'main', cls: 'cta' }), K.toast('March applied. Guests see it on your Event Hub.', { then: 'close' })),
  },

  // ───────── hosts, access, the co-host link ─────────
  {
    id: 'h-guests-hosts',
    kind: 'sheet',
    tab: 'Guests',
    title: 'Hosts',
    body:
      lab(`Running the day with you · ${K.count('h-guests-hostlist')}`) +
      K.list(
        'h-guests-hostlist',
        [
          K.item(row({ lead: ic('user-round'), t: 'Carmina Reyes', s: 'Bride · This is me' })),
          K.item(row({ lead: ic('user-round'), t: 'Paolo Santos', s: 'Groom' })),
          K.item(row({ lead: ic('user-round'), t: 'Marites Reyes', s: 'Family helper · Guest list · Seat plan', e: rm('Marites Reyes', 'Access taken back from Marites Reyes') })),
        ],
        { emptyWord: 'Nobody here.' },
      ) +
      lab('Invited, not yet accepted') +
      K.list('h-guests-pending', [K.item(row({ lead: ic('mail'), t: 'santos.coordination@example.com', s: 'Wedding planner (external)', e: rm('this invitation', 'Invitation taken back') }))], {
        emptyWord: 'No invitation is waiting.',
      }) +
      K.tpl('h-guests-pending-tpl', K.item(row({ lead: ic('mail'), t: '{{v}}', s: 'Invited just now', e: rm('this invitation', 'Invitation taken back') }))) +
      rows(a(row({ lead: ic('shield-check'), t: 'Access requests', s: 'Asks from coordinators and suppliers', e: K.count('h-guests-asklist'), chev: true }), K.open('h-guests-access'))) +
      lab('Invite a co-host') +
      K.input({ id: 'h-guests-cohost-email', label: 'Their email', placeholder: 'name@example.com', type: 'email', required: true }) +
      card(frow('Role', K.select({ id: 'h-guests-cohost-role', options: ['Family helper', 'Maid of honor', 'Best man', 'Parent of the bride', 'Parent of the groom', 'Wedding planner (external)'] }))) +
      `<div>${a(btn('See what they will see', { icon: 'eye', rank: 'link' }), K.open('h-guests-accept'))}</div>`,
    footer: a(btn('Send invitation', { icon: 'send', rank: 'main', cls: 'cta' }), K.submit(), K.add('h-guests-pending', 'h-guests-cohost-email', 'h-guests-pending-tpl'), K.toast('Invitation sent')),
  },
  {
    id: 'h-guests-accept',
    kind: 'sheet',
    tab: 'Guests',
    title: 'What your co-host sees',
    body:
      frow('The link opens as', K.select({ id: 'h-guests-acc-state', options: ['Signed in', 'Signed out', 'Link no longer works'], views: 'h-guests-acc' })) +
      K.view(
        'h-guests-acc',
        'Signed in',
        pad(
          `<div class="lab rowf">${ic('users', 14)}<span>Accept your invitation</span></div>`,
          `<div class="h2">Help plan ${EV.event}</div>`,
          `<div>Carmina Reyes invited you as <b>Family helper</b>.</div>`,
          q(`Wedding date: ${EV.date}`),
          a(btn('Accept invitation', { icon: 'circle-check', rank: 'main', cls: 'cta' }), K.toast('A preview: they accept from their own link', { then: 'close' })),
          a(btn('Decline', { cls: 'cta' }), K.toast('A preview: they decline from their own link', { then: 'close' })),
        ),
        true,
      ) +
      K.view(
        'h-guests-acc',
        'Signed out',
        pad(
          `<div class="lab rowf">${ic('sparkles', 14)}<span>You’re invited</span></div>`,
          `<div class="h2">Carmina Reyes invited you to help plan ${EV.event}</div>`,
          `<div>Role: <b>Family helper</b> · ${EV.date}. Sign in or create a free account to accept.</div>`,
          a(btn('Create account', { rank: 'main', cls: 'cta' }), K.toast('A preview: they create their account here', { then: 'close' })),
          a(btn('Sign in', { cls: 'cta' }), K.toast('A preview: they sign in here', { then: 'close' })),
          lab('Invitation expires Dec 13, 2026'),
        ),
      ) +
      K.view(
        'h-guests-acc',
        'Link no longer works',
        pad(
          `<div class="lab rowf">${ic('shield-alert', 14)}<span>Invitation</span></div>`,
          `<div class="h2">This invitation link no longer works.</div>`,
          q('It may already have been accepted. If not, ask the person who invited you to send a new link.'),
          a(btn('Sign in', { rank: 'main', cls: 'cta' }), K.toast('A preview: they sign in here', { then: 'close' })),
        ),
      ),
  },
  {
    id: 'h-guests-access',
    kind: 'sheet',
    tab: 'Guests',
    title: 'Access requests',
    body:
      K.list(
        'h-guests-asklist',
        [
          K.item(
            `<div class="row on" style="flex-wrap:wrap"><div class="t" style="flex-basis:100%"><b>Hardin Florals joined from your link</b><span>${withId(st('Waiting', 'warn'), 'h-guests-ask-0')} · Florist</span><span>Approve to give them what a booked florist sees.</span></div>${a(
              btn('Approve', { icon: 'check', rank: 'main' }),
              K.set('h-guests-ask-0', 'Approved', 'ok'),
              K.toast('Hardin Florals approved'),
            )}${a(btn('Decline', { icon: 'x' }), K.set('h-guests-ask-0', 'Declined', 'q'), K.toast('Declined'))}</div>`,
          ),
          K.item(
            a(
              row({ t: 'Santos Coordination is asking for access', s: `${withId(st('Waiting', 'warn'), 'h-guests-ask-1')} · 3 things asked · 2 days ago`, chev: true }),
              K.open('h-guests-access-ask'),
            ),
          ),
        ],
        { emptyWord: 'Nothing waiting on you.' },
      ) +
      `<div>${a(btn('See and change what each person can open', { rank: 'link' }), K.open('h-guests-hosts'))}</div>` +
      lab('Already answered') +
      rows(row({ t: 'Studio Uno · you shared some of it', s: 'Seats: shared · Schedule: declined' })),
  },
  {
    id: 'h-guests-access-ask',
    kind: 'sheet',
    tab: 'Guests',
    title: 'Santos Coordination is asking for access',
    body:
      q('“So I can run the door and the programme on the day.”') +
      card(
        ...ASK_PARTS.map(
          ([t, s], n) =>
            `<div class="row" style="flex-wrap:wrap"><div class="t" style="flex-basis:100%"><b>${t}</b><span>${withId(st('Not decided', 'q'), `h-guests-part-${n}`)} · ${s}</span></div>${a(
              btn('Share', { icon: 'check' }),
              K.set(`h-guests-part-${n}`, 'Shared', 'ok'),
            )}${a(btn('Decline', { icon: 'x' }), K.set(`h-guests-part-${n}`, 'Declined', 'bad'))}</div>`,
        ),
      ) +
      q('You can take any of this back later.'),
    footer: a(btn('Send my answer', { icon: 'shield-check', rank: 'main', cls: 'cta' }), K.set('h-guests-ask-1', 'Answered', 'ok'), K.toast('Your answer was sent to Santos Coordination', { then: 'close' })),
  },
  {
    id: 'h-guests-people',
    kind: 'sheet',
    tab: 'Guests',
    title: 'Who is here',
    body:
      lab('Everyone in this event') +
      rows(
        a(row({ lead: ic('users'), t: 'Running the day with you', s: 'Co-hosts and helpers you gave access to.', e: `${K.count('h-guests-hostlist')} people`, chev: true }), K.open('h-guests-hosts')),
        a(row({ lead: ic('users'), t: 'Invited', s: 'Everyone on your guest list.', e: `${K.count('h-guests-all')} guests`, chev: true }), K.close()),
        a(row({ lead: ic('users'), t: 'Booked to be there', s: 'The suppliers you have booked.', e: `${bookedSuppliers.length} suppliers`, chev: true }), K.go('host:Suppliers')),
        a(row({ lead: ic('users'), t: 'Hired to help', s: 'Short jobs you posted for the day.', chev: true }), K.open('h-tools')),
        a(row({ lead: ic('users'), t: 'Holding a camera', s: 'Friends and family shooting your photos.', chev: true }), K.go('host:Memories')),
      ),
  },

  // ───────── sponsors ─────────
  {
    id: 'h-guests-sponsors',
    kind: 'sheet',
    tab: 'Guests',
    title: 'Sponsors',
    body:
      card(frow('Pairs to invite', K.select({ id: 'h-guests-pairs', options: ['1 pair', '2 pairs', '3 pairs', '4 pairs'], on: '2 pairs' }), 'How many pairs walk')) +
      lab(`Principal sponsors · ${K.count('h-guests-sp')}`) +
      K.list('h-guests-sp', SPONSORS.filter((s) => s.walk).map(sponsorRow), { emptyWord: 'No sponsors yet.' }) +
      K.tpl('h-guests-sp-tpl', K.item(row({ t: '{{v}}', s: `${st('Not yet invited', 'q')} · Just added`, e: rm('this sponsor', 'Sponsor removed') }))) +
      lab(`Cord, veil, coin (arrhae) and candle sponsors · ${K.count('h-guests-sp2')}`) +
      K.list('h-guests-sp2', SPONSORS.filter((s) => !s.walk).map(sponsorRow), { emptyWord: 'None yet.' }) +
      `<div class="rowf">${grow(K.input({ id: 'h-guests-sp2-name', placeholder: 'Add a cord, veil, coin or candle sponsor', enter: 'h-guests-sp2-btn' }))}${a(
        ib('plus', 'fill'),
        'id="h-guests-sp2-btn"',
        'aria-label="Add this sponsor"',
        K.add('h-guests-sp2', 'h-guests-sp2-name', 'h-guests-sp-tpl'),
      )}</div>` +
      q('Accepted sponsors are added to your guest list.'),
    footer: a(btn('Add sponsor', { icon: 'plus', rank: 'main', cls: 'cta' }), K.open('h-guests-sp-add')),
  },
  ...SPONSORS.map(sponsorSheet),
  {
    id: 'h-guests-sp-add',
    kind: 'sheet',
    tab: 'Guests',
    title: 'Sponsor details',
    body:
      K.input({ id: 'h-guests-sp-name', label: 'Full name', placeholder: 'Marcel Reyes-Santos', required: true }) +
      K.input({ id: 'h-guests-sp-rel', label: 'Relationship (optional)', placeholder: 'Mom’s brother' }) +
      K.input({ id: 'h-guests-sp-email', label: 'Email (optional)', type: 'email', placeholder: 'name@example.com' }) +
      K.input({ id: 'h-guests-sp-phone', label: 'Phone (optional)', type: 'tel', placeholder: '+63 …' }),
    footer: a(btn('Save sponsor', { icon: 'check', rank: 'main', cls: 'cta' }), K.submit(), K.add('h-guests-sp', 'h-guests-sp-name', 'h-guests-sp-tpl'), K.toast('Sponsor saved', { then: 'close' })),
  },

  // ───────── the day: check-in, souvenirs, tea ─────────
  {
    id: 'h-guests-checkin',
    kind: 'rise',
    tab: 'Guests',
    title: 'Check-in desk',
    sub: `${EV.date} · ${EV.venue}`,
    action: a(ib('gift'), K.open('h-guests-souvenirs'), 'aria-label="Souvenir table"'),
    body:
      pad(
        lab('Arrival headcount'),
        `<div class="hero-n">${K.count('h-guests-door', 'done')} of ${K.count('h-guests-door')} arrived</div>`,
        `<div>${a(btn('Scan a guest’s QR', { icon: 'scan-qr-code', rank: 'main' }), K.toast('Camera unavailable here. Search by name below.'))}</div>`,
      ) +
      K.search('h-guests-door', 'No QR on hand? Search their name…') +
      K.list(
        'h-guests-door',
        coming.flatMap((g) => [
          K.item(a(row({ lead: av(g.ini), t: g.n, s: [SIDE[g.side], g.role].filter(Boolean).join(' · '), e: tableWord(g) }), K.check(), `aria-label="Mark ${g.n} arrived"`), { s: 'open' }),
          ...(g.plus ? [K.item(a(row({ lead: av(g.plus.split(' ').map((w) => w[0]).join('')), t: g.plus, s: `${g.n}’s +1`, e: tableWord(g) }), K.check()), { s: 'open' })] : []),
        ]),
        { emptyWord: 'That name isn’t a guest on this event’s list.' },
      ) +
      q('Press a guest to mark them arrived. Press again to undo.') +
      card(
        frow('Desk part', K.pills('h-guests-deskpart', ['Ceremony', 'Reception'], 'Reception')),
        a(row({ t: 'Who runs the desk', s: 'Hosts · Always · every part', chev: true }), K.open('h-guests-desk')),
        a(row({ t: 'Souvenir table', s: 'Scan or search, then confirm', chev: true }), K.open('h-guests-souvenirs')),
      ),
  },
  {
    id: 'h-guests-desk',
    kind: 'sheet',
    tab: 'Guests',
    title: 'Who runs the desk',
    body:
      `<div>${kv('Hosts', 'Always · every part')}</div>` +
      card(
        K.sw({ label: 'Coordinator', sub: 'Coordinator’s parts', on: true }),
        K.sw({ label: 'Helpers', sub: 'Helpers’ parts', on: true }),
        K.sw({ label: 'A supplier at the door', sub: 'Door supplier’s parts' }),
        frow('Supplier at the door', K.select({ id: 'h-guests-doorsup', options: ['Off', ...bookedSuppliers.map((s) => s.n)] })),
      ),
    footer: a(btn('Save the desk', { icon: 'check', rank: 'main', cls: 'cta' }), K.toast('Saved', { then: 'close' })),
  },
  {
    id: 'h-guests-souvenirs',
    kind: 'sheet',
    tab: 'Guests',
    title: 'Souvenir table',
    body:
      `<div>${kv('Souvenirs given', `${K.count('h-guests-gifts', 'done')} of ${K.count('h-guests-gifts')}`)}</div>` +
      a(btn('Scan a guest QR', { icon: 'camera', rank: 'main', cls: 'cta' }), K.toast('Camera unavailable here. Find the guest by name.')) +
      K.search('h-guests-gifts', '…or find a guest by name') +
      K.list(
        'h-guests-gifts',
        coming.map((g) => K.item(a(row({ lead: av(g.ini), t: g.n, s: 'Press to confirm souvenir given', e: tableWord(g) }), K.check()), { s: 'open' })),
        { emptyWord: 'That name isn’t a guest on this event’s list.' },
      ) +
      lab('Suppliers’ scans') +
      rows(row({ t: '#014 · Ana Reyes', s: 'Photo booth · Studio Uno · QR · 5:42 PM' }), row({ t: '#015 · Daniel Ramos', s: 'Ready · not collected yet · Print station · Tag' })),
  },
  {
    id: 'h-guests-tea',
    kind: 'sheet',
    tab: 'Guests',
    title: 'Tea ceremony · 敬茶',
    body:
      q('On the day, you and your partner serve tea to your elders. Lower serves first.') +
      lab('Your serving order · Groom’s side') +
      card(
        ...G.filter((g) => g.side === 'Groom' && !g.role && g.s === 'coming').map((g, n) => row({ t: g.n, s: 'Groom’s side', e: K.select({ id: `h-guests-tea-${g.i}`, options: ['1', '2', '3'], on: String(n + 1) }) })),
      ) +
      lab('Bride’s side') +
      card(
        ...G.filter((g) => g.side === 'Bride' && !g.role && g.s === 'coming').map((g, n) => row({ t: g.n, s: 'Bride’s side', e: K.select({ id: `h-guests-tea-${g.i}`, options: ['1', '2', '3'], on: String(n + 1) }) })),
      ) +
      `<div>${a(btn('Add a guest', { icon: 'plus' }), K.open('h-guests-add'))}</div>` +
      q('General guidance to help you prepare. Every family keeps the tea ceremony its own way.'),
    footer: a(btn('Save the order', { icon: 'check', rank: 'main', cls: 'cta' }), K.toast('Serving order saved', { then: 'close' })),
  },

  // ───────── seats: the room, the walk videos, the chart ─────────
  {
    id: 'h-guests-room',
    kind: 'rise',
    tab: 'Guests',
    title: '3D room',
    sub: EV.venue,
    body:
      pic('The room in 3D · three round tables, the stage', 300) +
      q('Drag to look around · pinch or scroll to zoom.') +
      `<div class="rowf">${a(btn('Walk everyone in', { icon: 'footprints' }), K.toast('Everyone walks to their seat'))}${a(btn('Clear the room', { icon: 'x' }), K.toast('The room is clear'))}</div>` +
      card(
        frow('Guide me to a seat', K.select({ id: 'h-guests-guide', options: coming.map((g) => g.n) })),
        K.sw({ label: 'Tablecloths', sub: 'Only on this screen. Nothing is saved.', on: true }),
        K.sw({ label: 'Centerpieces', sub: 'Only on this screen. Nothing is saved.', on: true }),
      ) +
      q('You are viewing. Seats change on the List or in 2D.'),
    footer: a(btn('Walk around', { icon: 'footprints', rank: 'main', cls: 'cta' }), K.toast('Walking. Drag to look around.')),
  },
  {
    id: 'h-guests-seat-tools',
    kind: 'sheet',
    tab: 'Guests',
    title: 'More seat-plan tools',
    body:
      lab('Share and print') +
      rows(
        a(row({ lead: ic('utensils', 18), t: 'Caterer meal counts', s: 'Meals per table + dietary · print or CSV' }), K.toast('Meal counts saved to your downloads')),
        a(row({ lead: ic('images', 18), t: 'In your colours', s: 'Every table with its chairs · who sits where' }), K.toast('Plan page saved to your downloads')),
        a(row({ lead: ic('pencil', 18), t: 'Blueprint', s: 'The same page as a clean line drawing' }), K.toast('Blueprint saved to your downloads')),
        a(row({ lead: ic('video', 18), t: 'Walkthrough videos', chev: true }), K.open('h-guests-walk')),
        a(row({ lead: ic('list-ordered', 18), t: 'Entrance seating chart', s: 'One sheet for the door · by table or A to Z', chev: true }), K.open('h-guests-chart')),
      ),
  },
  {
    id: 'h-guests-walk',
    kind: 'rise',
    tab: 'Guests',
    title: 'Walkthrough videos',
    sub: 'The walk to each zone of tables',
    body:
      q('Table 3 is not in a zone yet.') +
      K.input({ id: 'h-guests-zone-name', placeholder: 'New zone, for example “Garden side”', enter: 'h-guests-zone-btn' }) +
      K.list(
        'h-guests-zones',
        [
          K.item(a(row({ t: 'Garden side', s: `${withId(st('Showing to guests', 'ok'), 'h-guests-zst-0')} · Table 1`, e: rm('Garden side', 'Zone deleted. Its tables keep their seats.'), chev: true }), K.open('h-guests-zone-0'))),
          K.item(a(row({ t: 'Near the stage', s: `${withId(st('Hidden', 'q'), 'h-guests-zst-1')} · Table 2`, e: rm('Near the stage', 'Zone deleted. Its tables keep their seats.'), chev: true }), K.open('h-guests-zone-1'))),
        ],
        { emptyWord: 'No zones yet. Add one, tag its tables, and record the walk to it.' },
      ) +
      K.tpl('h-guests-zone-tpl', K.item(row({ t: '{{v}}', s: `${st('No video yet', 'q')} · No tables yet`, e: rm('this zone', 'Zone deleted') }))),
    footer: a(btn('Add zone', { icon: 'plus', rank: 'main', cls: 'cta' }), 'id="h-guests-zone-btn"', K.add('h-guests-zones', 'h-guests-zone-name', 'h-guests-zone-tpl'), K.toast('Zone added')),
  },
  ...[
    ['Garden side', 'Table 1', true],
    ['Near the stage', 'Table 2', false],
  ].map(([name, table, shown], n) => ({
    id: `h-guests-zone-${n}`,
    kind: 'sheet',
    tab: 'Guests',
    title: name,
    body:
      K.input({ id: `h-guests-zname-${n}`, label: 'Zone name', value: name }) +
      `<div class="rowf" style="align-items:flex-start;gap:14px"><div class="ph" style="width:84px;height:150px;flex:none"><span class="pl">Video</span></div><div class="col-g" style="flex:1;min-width:0;gap:8px">${q('A phone video, held upright. It stays hidden until you show it to guests.')}<div>${a(
        btn('Record or upload', { icon: 'video' }),
        K.toast('Your camera opens here'),
      )}</div><div>${a(btn('Remove video', { rank: 'link' }), K.toast('Video removed'))}</div></div></div>` +
      card(
        `<div class="frow" data-toggle role="switch" aria-checked="${shown}">${a(
          `<div class="l">Show to guests<small>Hidden until you turn this on</small></div>`,
          '',
        )}<span class="sw2${shown ? ' on' : ''}"></span></div>`,
        ...TABLES.map((t) => K.sw({ label: t, sub: 'In this zone', on: t === table })),
      ),
    footer: a(btn('Save tables', { icon: 'check', rank: 'main', cls: 'cta' }), K.toast('Saved', { then: 'close' })),
  })),
  {
    id: 'h-guests-chart',
    kind: 'rise',
    tab: 'Guests',
    title: 'Entrance seating chart',
    sub: 'One sheet for the door',
    body:
      card(frow('Layout', K.pills('h-guests-chartby', ['By table', 'A to Z'])), frow('Paper size', K.select({ id: 'h-guests-paper', options: ['A3', 'A2 · 420 × 594 mm', 'A1', '24 × 36 in foam board'], on: 'A2 · 420 × 594 mm' }))) +
      K.view(
        'h-guests-chartby',
        'By table',
        pad(
          `<div class="h2" style="text-align:center">${EV.event}</div>`,
          lab('Find your table'),
          `<div>${TABLES.map((t) => kv(t, [...G.filter((g) => g.table === t).flatMap((g) => [g.n, g.plus].filter(Boolean))].join(', '))).join('')}</div>`,
        ),
        true,
      ) +
      K.view(
        'h-guests-chartby',
        'A to Z',
        pad(
          `<div class="h2" style="text-align:center">${EV.event}</div>`,
          lab('Find your name'),
          `<div>${G.filter((g) => g.table)
            .flatMap((g) => [[g.n, g.table], ...(g.plus ? [[g.plus, g.table]] : [])])
            .sort((x, y) => x[0].split(' ').pop().localeCompare(y[0].split(' ').pop()))
            .map(([n, t]) => kv(n, t))
            .join('')}</div>`,
        ),
      ) +
      q('Guests with no seat yet will not be on the chart.'),
    footer: a(btn('Print', { icon: 'printer', rank: 'main', cls: 'cta' }), K.toast('Chart saved as a PDF, ready to print')),
  },
];
