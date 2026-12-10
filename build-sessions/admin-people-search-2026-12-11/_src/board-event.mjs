// Board 4 · An event's record, its Door, and a guest inside it. Route: /admin/events/[eventId] (kept). Names are samples.
import { ic, btn, section, slot, sheet, readFailed, sk, shell } from './ht.mjs';
import { boardAdm, admShell, one, strip, li, routes, controls, nowFig, nowView, back, head, facts, fold, folds, rlab, rr, rrs, badge, tagP, what, typedBox, reasonRow, acts2, logNote, sbox, kb, linkRow, radio, toastN } from './lib-adm.mjs';

const H = 1000;
const id = slot('S89E ID', 'events.public_id');
const n = (w) => slot(w, 'read at runtime');
const cnt = (w = 'count') => slot(w, 'lib/guests.ts');

const theHead = head({ small: `Event · ${id} · Wedding`, name: 'Carmina &amp; Paolo', badges: badge('Active') });
const viewAs = `<div class="rowf">${btn('View as host', { icon: 'eye' })}${tagP}</div>`;
const theFacts = facts([['Type', 'Wedding'], ['Date', n('date')], ['ID', id], ['Status', 'Active']]);
const hosts = `<div>${rlab('Hosts')}${rrs(rr({ t: 'Carmina Reyes', s: slot('email', 'users.email'), chev: true }), rr({ t: 'Paolo Santos', s: slot('email', 'users.email'), chev: true }))}</div>`;

// ── Door (PR #8982), drawn as built: search · rows · Check in / Undo · Replace QR ──
const doorRow = (name, inAt, { unread = false } = {}) => rr({
  t: name, wrap: true,
  s: unread ? readFailed() : inAt ? `Checked in ${n('date · time')}` : 'Not checked in',
  acts: unread ? '' : `${inAt ? btn('Undo', { icon: 'undo-2' }) : btn('Check in', { icon: 'user-check', rank: 'main' })}${btn('Replace QR', { icon: 'qr-code', cls: 'dngr' })}`,
});
const newLink = (ok = true) => `<div class="col-g" style="gap:8px"><div style="font-size:14px">New invitation link for Marites Cruz</div>${ok ? linkRow('link', 'readGuestInvitationLink') : `<div class="rowf" style="font-size:14px;align-items:flex-start">${readFailed('Couldn’t read')}<span>the new link. The QR was replaced; the hosts can share it from their Invitation page.</span></div>`}</div>`;
const DOOR = {
  rest: sbox('Search a guest', { cls: 'inpage' }),
  typing: sbox('Search a guest', { word: 'mar', focus: true, cls: 'inpage' }) + rrs(doorRow('Marites Cruz', false), doorRow('Mario Lim', true), doorRow('Marian Tan', false)),
  rows: sbox('Search a guest', { word: 'mar', cls: 'inpage' }) + rrs(doorRow('Marites Cruz', false), doorRow('Mario Lim', true), doorRow('Marian Tan', false)),
  none: sbox('Search a guest', { word: 'zzyx', cls: 'inpage' }) + `<p class="q" style="font-size:14px">No guest on this list matches “zzyx”.</p>`,
  unread: sbox('Search a guest', { word: 'mar', cls: 'inpage' }) + `<div class="rowf" style="font-size:14px;align-items:flex-start">${readFailed('Couldn’t read')}<span>the check-ins. “Checked in” is unknown, not “no”.</span></div>` + rrs(doorRow('Marites Cruz', false, { unread: true }), doorRow('Mario Lim', false, { unread: true })),
  many: sbox('Search a guest', { word: 'ma', cls: 'inpage' }) + rrs(doorRow('Ma. Teresa Cruz', false), doorRow('Mario Lim', true)) + `<p class="q">Showing ${n('25')} of ${n('matches')} matches. Type more of the name.</p>`,
  link: newLink() + sbox('Search a guest', { cls: 'inpage' }),
  linkFail: newLink(false) + sbox('Search a guest', { cls: 'inpage' }),
};
const guestListBody = (finalized = false) => facts([['Guests', cnt()], ['Replied yes', cnt()], ['Declined', cnt()], ['State', finalized ? 'Finalized' : 'Open'], ['Reply-by date', n('date')]]) +
  (finalized ? `<div class="rowf">${btn('Reopen guest list', { icon: 'undo-2' })}</div>` : '') +
  rrs(rr({ t: 'Removed guests', planned: true, s: `${cnt()} can come back`, acts: btn('Restore', { icon: 'archive-restore' }) }));
const faceBody = facts([['Face tagging', 'On'], ['Running', 'Yes']]) + `<div class="rowf">${btn('Turn off', { icon: 'scan-face', cls: 'dngr' })}</div>`;
const settingsBody =
  `<div class="frow" style="padding:0"><div class="l">Address</div><div class="ans">/carmina-paolo ${ic('pencil', 16)}</div></div>
   <div class="frow" style="padding:0"><div class="l">Who can see the Event Hub</div><div class="ans">Public ${ic('chevron-down', 16)}</div></div>
   <div class="frow" style="padding:0"><div class="l">Archived</div><span class="sw2"></span></div>` +
  rrs(rr({ t: 'Subdomain order', s: n('status · ends') }), rr({ t: 'Delete event', s: 'Today this button sits on every row of the Events list.', acts: btn('Delete', { icon: 'trash-2', cls: 'dngr' }) }));
const jobsBody = rrs(
  rr({ t: 'Photo space today', s: n('used of cap'), acts: btn('Raise', { icon: 'arrow-up' }) }),
  rr({ t: 'Drive copies', s: `${n('count')} stuck`, acts: btn('Try again', { icon: 'rotate-cw' }) }),
  rr({ t: 'Recap video', s: n('failed · reason'), acts: btn('Run again', { icon: 'rotate-cw' }) }),
);

const F = (open = '', o = {}) => folds(
  fold('Guest list', o.failed ? readFailed() : `${cnt()} guests · ${o.finalized ? 'Finalized' : 'Open'}`, { open: open === 'guests', body: guestListBody(o.finalized) }),
  fold('Door', o.failed ? readFailed('Couldn’t read check-ins') : `${cnt()} checked in`, { open: open === 'door', body: `<div class="col-g">${DOOR[o.door || 'rest']}</div>` }),
  fold('Face tagging', 'On · running: yes', { open: open === 'face', body: faceBody }),
  fold('Suppliers', n('booked · quoted')),
  fold('Settings', 'address · who can see · archive', { planned: true, open: open === 'settings', body: settingsBody }),
  fold('Photos and jobs', 'space · Drive copies · renders', { planned: true, open: open === 'jobs', body: jobsBody }),
);
const page = (inner, { overlay = '', toastHtml = '', keys = false } = {}) => admShell({ body: `<div class="scroll narrow">${back('Events')}${inner}</div>`, overlay, toast: keys ? kb() : toastHtml, noNav: keys });
const top = (open, o) => page(`${theHead}${viewAs}${theFacts}${hosts}${F(open, o)}`);
const doorPage = (door, extra = {}) => page(`${theHead}${F('door', { door })}`, extra);
const ghost = `<div class="rh"><div class="w" style="display:flex;flex-direction:column;gap:8px;padding-top:6px">${sk(140, 10)}${sk(200, 20)}</div></div>` +
  folds(...['Guest list', 'Door', 'Face tagging', 'Suppliers'].map((t) => `<div class="fd"><div class="fold"><div class="t"><b>${t}</b></div>${sk(90, 11)}${ic('chevron-down', 18)}</div></div>`));

// ── sheets ──
const qrSheet = sheet({
  title: 'Replace this guest’s QR?', auto: true, close: false, place: 'cw',
  body: `<p class="q">Marites Cruz</p><div><div class="lab">Why</div>${radio('Lost phone', true)}${radio('Code shared by mistake')}${radio('Pass printed wrong')}${radio('Other')}</div>${what(['The old code and links stop working at once.'], ['Her reply and her seat do not change.'], 'You send her the new link.')}`,
  footer: `${acts2('Replace QR', 'qr-code', { danger: true })}${logNote}`,
});
const gFacts = facts([['Reply', 'Yes'], ['Group', 'Bride’s family'], ['Email', slot('email', 'guests.email')], ['Mobile', slot('number', 'guests.mobile')], ['Invite sent', n('date')], ['Last opened', n('date · time')], ['Checked in', 'Not yet']]);
const guestSheet = sheet({
  title: 'Marites Cruz',
  body: `<p class="q">Guest · Carmina &amp; Paolo ${tagP}</p>${gFacts}${rrs(
    rr({ t: 'Replace QR', acts: btn('Replace', { icon: 'qr-code', cls: 'dngr' }) }),
    rr({ t: 'Send the invite again', planned: true, acts: btn('Send', { icon: 'send' }) }),
    rr({ t: 'Fix name, group or reply', planned: true, acts: btn('Edit', { icon: 'pencil' }) }),
  )}`,
  footer: btn('Check in', { icon: 'user-check', rank: 'main', cls: 'cta' }),
});
const viewAsSheet = sheet({
  title: 'View this event as its host?', auto: true, close: false,
  body: `${reasonRow('Host asked for help')}${what(['You see the hosts’ pages for this event only.', `It ends by itself after ${slot('time limit', 'platform_settings')}.`], ['You cannot change, send or pay anything.'], 'Both hosts are told by email, now.')}`,
  footer: `${acts2('Start viewing', 'eye')}${logNote}`,
});
const raiseSheet = sheet({
  title: 'Raise photo space for today?', auto: true, close: false,
  body: `<p class="q">Carmina &amp; Paolo</p>${reasonRow('Cap reached')}${what([`Guests can add ${slot('more photos', 'platform_settings')} until midnight.`], ['The event’s plan and its price do not change.'], 'The hosts are told.')}`,
  footer: `${acts2('Raise for today', 'arrow-up')}${logNote}`,
});
const hostPage = shell({ on: 'Guests', title: 'Guests', list: `<div class="card rows"><div class="row"><div class="t"><b>Marites Cruz</b><span>Replied yes · Bride’s family</span></div></div><div class="row"><div class="t"><b>Mario Lim</b><span>No reply yet</span></div></div><div class="row"><div class="t"><b>Marian Tan</b><span>Replied yes</span></div></div></div>` });
const viewing = (dark) => `<div class="vabar-wrap"><div class="vabar">${ic('eye', 18)}<span>Viewing as host · <b>Carmina &amp; Paolo</b> · read-only · ${slot('time left', 'the session')}</span><span class="sp"></span>${btn('End', { icon: 'x' })}</div><div class="inner"><div class="app ${dark ? 'dark' : 'light'}" style="position:absolute;inset:0">${hostPage}</div></div></div>`;

const proposed =
  section('The record · phone',
    'The page as it ships, with the Door fold from PR #8982 in its place under Guest list. Two planned folds are added at the end: Settings, and Photos and jobs.',
    strip(
      one('Full', top(), '“View as host” and the last two folds are new.', { h: H }),
      one('Guest list open', page(`${theHead}${F('guests', { finalized: true })}`), '“Reopen guest list” ships. “Removed guests · Restore” is planned.', { h: H }),
      one('Settings open', page(`${theHead}${F('settings')}`), 'Planned. Each row saves in place and asks for a reason.', { h: H + 60 }),
      one('Photos and jobs open', page(`${theHead}${F('jobs')}`), 'Planned. Try again and Run again are safe, so they ask nothing.', { h: H }),
      one('Folds that could not be read', top('', { failed: true }), 'Each says so. Neither says 0.', { h: H }),
      one('Loading', page(ghost), '', { h: H }),
    ) +
    strip(
      one('Full', top(), '', { h: H, dark: true }),
      one('Guest list open', page(`${theHead}${F('guests', { finalized: true })}`), '', { h: H, dark: true }),
      one('Settings open', page(`${theHead}${F('settings')}`), '', { h: H + 60, dark: true }),
      one('Photos and jobs open', page(`${theHead}${F('jobs')}`), '', { h: H, dark: true }),
    )) +
  section('The Door · PR #8982, every state',
    'Search a guest, then Check in or Undo, or Replace QR. A guest found on the People search lands here with the name already typed. The fold never lists every guest.',
    strip(
      one('Open', doorPage('rest'), 'The summary line counts who is checked in.', { h: 760 }),
      one('Typing · keyboard up', doorPage('typing', { keys: true }), 'From 2 letters, up to 25 rows.', { h: 900 }),
      one('Matches', doorPage('rows'), 'Check in is the row’s main button. Undo and Replace QR are quieter.', { h: 900 }),
      one('Checked in', doorPage('rows', { toastHtml: toastN('Marites Cruz checked in', { undo: true }) }), 'It happens at once. The toast offers Undo (question 1).', { h: 900 }),
      one('Replace QR · why', doorPage('rows', { overlay: qrSheet }), 'A tapped reason, never typed. The first is picked, so a reason always goes.', { h: 900 }),
      one('The new link', doorPage('link', { toastHtml: toastN('QR replaced') }), 'Shown once, right after. Copy sends it wherever the guest is.', { h: 760 }),
    ) +
    strip(
      one('No guest matches', doorPage('none'), '', { h: 760 }),
      one('More than 25', doorPage('many'), '', { h: 800 }),
      one('Check-ins could not be read', doorPage('unread'), 'No button is offered on a row whose state is unknown.', { h: 800 }),
      one('The new link could not be read', doorPage('linkFail'), 'The QR was still replaced, and the page says so.', { h: 760 }),
    ) +
    strip(
      one('Matches', doorPage('rows'), '', { h: 900, dark: true }),
      one('Replace QR · why', doorPage('rows', { overlay: qrSheet }), '', { h: 900, dark: true }),
      one('The new link', doorPage('link', { toastHtml: toastN('QR replaced') }), '', { h: 760, dark: true }),
      one('Check-ins could not be read', doorPage('unread'), '', { h: 800, dark: true }),
    )) +
  section('A guest, inside the event',
    'A guest has no page of their own. Tapping a Door row opens the guest as a sheet over the event: what support needs to answer a message, and the four things it can do.',
    strip(
      one('The guest', doorPage('rows', { overlay: guestSheet }), 'Planned. Contact details show here, on the record, and nowhere in a search row.', { h: 900 }),
      one('The guest', doorPage('rows', { overlay: guestSheet }), '', { h: 900, dark: true }),
    )) +
  section('The planned sheets',
    'View as host is the event’s own version of the person’s sheet: this event only.',
    strip(
      one('View as host · start', page(`${theHead}${viewAs}`, { overlay: viewAsSheet }), 'Planned.'),
      one('View as host · running', viewing(false), 'Planned. The hosts’ real pages, with nothing pressable that writes.', { fam: 'ev' }),
      one('Raise photo space', page(`${theHead}`, { overlay: raiseSheet }), 'Planned. The size of the raise is a setting you own; it is not typed here.'),
    ) +
    strip(
      one('View as host · start', page(`${theHead}${viewAs}`, { overlay: viewAsSheet }), '', { dark: true }),
      one('View as host · running', viewing(true), '', { fam: 'ev', dark: true }),
      one('Raise photo space', page(`${theHead}`, { overlay: raiseSheet }), '', { dark: true }),
    )) +
  section('Desktop · 1440',
    'The same 760 column. The guest opens as a drawer at the right; Replace QR is a small centred box.',
    strip(
      one('Door · matches', page(`${theHead}${viewAs}${theFacts}${F('door', { door: 'rows' })}`), '', { size: 'd1440', h: 1240 }),
      one('The guest', page(`${theHead}${viewAs}${theFacts}${F('door', { door: 'rows' })}`, { overlay: guestSheet }), '', { size: 'd1440', h: 1240 }),
    ) +
    strip(
      one('Replace QR · why', page(`${theHead}${viewAs}${theFacts}${F('door', { door: 'rows' })}`, { overlay: qrSheet }), '', { size: 'd1440', h: 1240, dark: true }),
      one('Full', top(), '', { size: 'd1440', h: 1240, dark: true }),
    ));

export const eventBoard = () => boardAdm({
  file: 'record-event.html', title: 'An event’s record, its Door, and a guest', n: 4,
  lede: 'Everything admin can do for one event. The Door from PR #8982 is drawn in every state. A guest opens as a sheet inside the event. Planned: View as host, Restore removed guests, Settings, and Photos and jobs.',
  carries: 'The event record with the Door (#8982), the guest sheet, and two planned folds.',
  r0: {
    exists: `<code>/admin/events/[eventId]</code> on <code>record-kit.tsx</code>: head, facts, Hosts, and the folds Guest list (Reopen guest list) · Face tagging (Turn on / off) · Suppliers (remove a wrong scan). In open PR #8982: the Door fold (search · Check in · Undo · Replace QR with a tapped reason · the new link with Copy). Delete event ships on the Events list rows.`,
    missing: 'Seeing what the host sees. Any guest detail beyond a name. Restoring removed guests. Changing the address, who can see the Event Hub, or the archive state. Raising photo space, or running a stuck job again.',
    delta: 'The Door is drawn as built, with one change: Check in and Undo do not ask first. The guest sheet, one button in the head, one row in Guest list and two folds at the end are planned.',
  },
  proposed,
  now: nowView(
    [nowFig('people-event-375-light', '<b>An event’s record today</b> · 375 (before the Door)'), nowFig('people-event-1280-light', '<b>The same</b> · 1280')],
    [
      'The page is read-only except for Reopen guest list, the face tagging switch and removing a wrong supplier scan.',
      'The Door is PR #8982: open, not merged. It asks before Check in and before Undo, in the old centred dialog.',
      'A guest shows as a name and a face-enrolled yes or no. No reply, contact, group or invite state.',
      'Delete is a button on every row of the Events list, styled like its neighbour (#8800, top finding 7).',
      'A stuck Drive copy and a failed render are listed, read-only, on other pages. Neither has a retry.',
    ],
  ),
  notes:
    `<h3>Every control, and where it comes from</h3><p>“Audit” is <code>build-sessions/ADMIN-SUPPORT-AUDIT-2026-12-10.md</code>.</p>${controls([
      ['View as host', 'Head', 'Planned', 'Audit § 2 New: “Open the host’s dashboard read-only from the event page.” Roadmap P0 3.'],
      ['A host row → the person', 'Hosts', 'Existing', 'Page: <code>RecordRow href=/admin/users/…</code>.'],
      ['Reopen guest list', 'Guest list fold', 'Existing', 'Audit § 2: <code>setEventFaceMode</code> <code>intent=reopen_guest_list</code>.'],
      ['Removed guests · Restore', 'Guest list fold', 'Planned', 'Audit § 2 New: “Restore deleted guests for a host (call the existing <code>restore_deleted_guests</code> RPC).” Roadmap P1 3.'],
      ['Search a guest', 'Door fold', 'Open PR', 'PR #8982. Audit § 3 New, roadmap P0 1–2.'],
      ['Check in · Undo', 'Door fold', 'Open PR', 'PR #8982. Audit § 3 New: “Mark a guest checked in / undo from admin.” Roadmap P0 1.'],
      ['Replace QR (tapped reason) · the new link · Copy', 'Door fold', 'Open PR', 'PR #8982. Audit § 3 New: “Reissue a guest’s QR from admin.” Roadmap P0 2.'],
      ['The guest sheet: reply, group, contact, invite sent, last opened', 'Over the Door', 'Planned', 'Audit § 3 New: “Guest row detail on the admin event page.” Roadmap P1 1.'],
      ['Send the invite again', 'Guest sheet', 'Planned', 'Audit § 3 New: “Resend the invite or event-account link on the host’s behalf.” Roadmap P1 1.'],
      ['Fix name, group or reply', 'Guest sheet', 'Planned', 'Audit § 3 New: “Fix a guest’s name, group or RSVP on the host’s behalf.”'],
      ['Face tagging · Turn on / off', 'Face tagging fold', 'Existing', 'Audit § 2: <code>setEventFaceMode</code>.'],
      ['Remove a wrong scan', 'Suppliers fold', 'Existing', 'Audit § 3: <code>supplier-scans-admin.tsx</code>.'],
      ['Address', 'Settings fold', 'Planned', 'Audit § 2 New: “Change the slug (reuse <code>lib/slug-forwarding.ts</code>).” Roadmap P1 4.'],
      ['Who can see the Event Hub · Archived', 'Settings fold', 'Planned', 'Audit § 2 New: “Archive/unarchive and change <code>landing_page_visibility</code>.” Roadmap P1 4.'],
      ['Subdomain order (read-only)', 'Settings fold', 'Planned', 'Audit § 2 New: “Show the event’s subdomain order and its expiry.” Roadmap P2 5.'],
      ['Delete event', 'Settings fold', 'Existing', 'Audit § 2: <code>deleteEvent</code>. Ships on the Events list; moving it here is question 6.'],
      ['Photo space today · Raise', 'Photos and jobs fold', 'Planned', 'Audit § 2 New: “Raise one event’s Papic storage/photo cap for the day.” Roadmap P0 4.'],
      ['Drive copies · Try again', 'Photos and jobs fold', 'Planned', 'Audit § 2 New: “retry a stranded Drive copy.” Roadmap P0 5.'],
      ['Recap video · Run again', 'Photos and jobs fold', 'Planned', 'Audit § 2 New: “Re-run a failed Patiktok or recap render.” Roadmap P0 5.'],
    ])}
    <h3>Route (kept)</h3>${routes([['/admin/events/[eventId]', 'admin/events/[eventId]/page.tsx', 'Anchors <code>#guests</code>, <code>#door</code>, <code>#face</code>, <code>#suppliers</code> stay. The Door keeps <code>?find=</code> and <code>?guest=</code> from #8982.']])}
    <h3>Rules this board follows</h3>${li([
      'The Door is drawn from the code of #8982: the same words, the same reasons (Lost phone · Code shared by mistake · Pass printed wrong · Other), the same 25-row cap, the same two failed-read lines.',
      'A confirm only for what cannot be undone (#8800; HOUSE D3). Replace QR cannot be undone, so it asks, with a reason. Check in can, so it does not.',
      'A typed word only for the biggest act: Delete event.',
      'K1: in a Door row, Check in is the one main button. In the guest sheet it is the one button at the thumb.',
      'Law 7: unknown check-ins never read as “Not checked in”.',
      'No price and no count is typed. The size of the photo-space raise is a slot.',
    ])}
    <h3>What it removes</h3>${li(['The ask-first dialog on Check in and on Undo (question 1).', 'If question 6 is a yes: the Delete button on every row of the Events list.'])}
    <h3>Planned in the audit, not drawn here</h3>${li([
      'Unhide or delete a photo outside a report, and untag a face: they belong to a photo, not to this record.',
      'The privacy request list with a deadline clock (roadmap P1 8): its own page under Work.',
      'Seat plan snapshot and restore (roadmap P2 4): it needs new tables first.',
      'The retired “Patiktok” name is not drawn; the row reads “Recap video”.',
    ])}`,
  fq: [
    { q: 'Check in and Undo: do it at once, with Undo in the toast?', ships: 'PR #8982 asks “Check this guest in?” and “Undo this check-in?” first.', rec: 'Yes, at once.', why: 'The house rule: ask only for what cannot be undone. At the door, one tap matters.' },
    { q: 'May admin see a guest’s email and mobile on the guest sheet?', ships: 'Admin sees a guest’s name only.', rec: 'Yes, on the sheet only.', why: 'Opening it is written to the access log, as opening a person’s record is today.' },
    { q: 'Send the invite again, and fix a name, group or reply, for the host: are the hosts told?', ships: 'Only a host can do either.', rec: 'Yes to both acts, with a reason. The hosts get one email saying what changed.' },
    { q: 'Restore removed guests for a host?', ships: 'Only the host has this Undo.', rec: 'Yes. It calls the same restore the host uses.' },
    { q: 'Change an event’s address, who can see it, and archive it, from admin?', ships: 'None of the three.', rec: 'Yes, each with a reason. The old address forwards. The hosts are told.' },
    { q: 'Move Delete event off the Events list and onto this page?', ships: 'A Delete button on every row of the list.', rec: 'Yes. Here it asks for a reason and the typed event name.', why: 'This removes a button from a shipped page, so it needs your yes.' },
    { q: 'Raise photo space for a day: how much?', ships: 'No override; plan caps only.', rec: 'One fixed step that you set in settings.', why: 'It is a number that governs storage cost, so it is not guessed here.' },
    { q: 'View as host: one event only, read-only, timed, logged, both hosts told?', ships: 'No view-as.', rec: 'Yes to all.' },
  ],
  looks: [
    ['Door row buttons', 'Check in filled (the row’s one main). Undo neutral. Replace QR a danger-coloured word. #8982 draws three bright tones.'],
    ['Replace QR confirm', 'The one confirm sheet with radio reasons, as #8982 has them. No typed word.'],
    ['The guest', 'A Sheet: half height on a phone, a drawer at the right on desktop.'],
    ['Where the planned event controls sit', 'Two folds at the end. The shipped folds are not reordered.'],
    ['Notices', 'A toast, not the tinted banner the page draws today.'],
  ],
});
