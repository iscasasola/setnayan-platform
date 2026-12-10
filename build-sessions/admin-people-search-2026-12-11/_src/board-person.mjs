// Board 2 · A person's record. Route: /admin/users/[userId] (kept). Names are samples; IDs, dates and counts are slots.
import { ic, btn, section, slot, sheet, readFailed, sk, shell } from './ht.mjs';
import { boardAdm, admShell, one, strip, li, code, routes, controls, nowFig, nowView, back, head, facts, fold, folds, rlab, rr, rrs, badge, tagP, what, typedBox, reasonRow, acts2, logNote, toastN } from './lib-adm.mjs';

const H = 1080;
const id = slot('S89U ID', 'users.public_id');
const date = (w = 'date') => slot(w, 'read at runtime');
const n = (w) => slot(w, 'counted at runtime');

const theHead = head({
  ini: 'MS', small: `Person · ${id}`, name: 'Maria Santos', line: `${slot('email', 'users.email')} · Joined ${date()}`,
  badges: `${btn('Copy email', { icon: 'copy' })}${badge('Host')}${badge('Active')}`,
});
const viewAs = `<div class="rowf">${btn('View as', { icon: 'eye' })}${tagP}</div>`;
const hold = `<div class="rowf">${btn('Suspend…', { icon: 'circle-pause' })}</div>`;
const life = facts([['Account lifecycle', 'Signed up → <b>First event</b> → Paid'], ['Reached', date('First event · date')]]);

const accessBody =
  rrs(
    rr({ t: 'Confirm email', acts: btn('Confirm email', { icon: 'mail-check' }), wrap: true }),
    rr({ t: 'Temporary password', acts: btn('Generate', { icon: 'key-round' }) }),
    rr({ t: 'Sign out everywhere', acts: btn('Sign out', { icon: 'log-out' }) }),
    rr({ t: 'Their data', acts: btn('Export', { icon: 'download' }) }),
    rr({ t: 'Change email', planned: true, acts: btn('Change', { icon: 'at-sign' }) }),
    rr({ t: 'Send sign-in link', planned: true, acts: btn('Send', { icon: 'send' }) }),
    rr({ t: 'Reset two-step sign-in', planned: true, acts: btn('Reset', { icon: 'shield-off' }) }),
  ) + rlab('Who viewed this account') + rrs(rr({ t: 'Ice Casasola', s: date('date · time') }));

const flagsBody = rrs(
  rr({ t: 'Internal (§ 10a)', s: 'No' }),
  rr({ t: 'Team member', acts: btn('Add to team', { icon: 'user-plus' }) }),
  rr({ t: 'Blacklist', acts: btn('Blacklist', { icon: 'ban', cls: 'dngr' }) }),
  rr({ t: 'Delete account', acts: btn('Delete', { icon: 'trash-2', cls: 'dngr' }) }),
  rr({ t: 'Merge a duplicate account', planned: true, acts: btn('Merge', { icon: 'merge' }) }),
);

const F = (open = '', failed = false) => folds(
  fold('Profile', 'Host · onboarding completed'),
  fold('Events', n('count')),
  fold('Orders & payments', failed ? readFailed() : n('orders · refunds')),
  fold('Comps', `${n('count')} active`),
  fold('Problems', `${n('count')} · support history`),
  fold('Activity', 'newest first'),
  fold('Access', 'confirm email · temporary password · sign out · their data', { open: open === 'access', body: accessBody }),
  fold('Flags', 'internal · team member · blacklist · delete', { open: open === 'flags', body: flagsBody }),
  fold('Admin log', `${n('count')} actions on this account`),
);
const ghost = `<div class="rh"><div class="top"><span class="ini" style="background:var(--wash)"></span><div class="w" style="display:flex;flex-direction:column;gap:8px;padding-top:6px">${sk(120, 10)}${sk(180, 20)}${sk(150, 10)}</div></div></div>` +
  folds(...['Profile', 'Events', 'Orders & payments', 'Comps', 'Problems', 'Activity', 'Access', 'Flags', 'Admin log'].map((t) => `<div class="fd"><div class="fold"><div class="t"><b>${t}</b></div>${sk(90, 11)}${ic('chevron-down', 18)}</div></div>`));

const page = (inner, { overlay = '', toastHtml = '' } = {}) => admShell({ body: `<div class="scroll narrow">${back('All users')}${inner}</div>`, overlay, toast: toastHtml });
const top = (open, failed) => page(`${theHead}${viewAs}${hold}${life}${F(open, failed)}`);

// ── sheets ──
const viewAsSheet = sheet({
  title: 'View as Maria Santos?', auto: true, close: false,
  body: `${reasonRow('Asked for help')}${what(['You see what she sees.', `It ends by itself after ${slot('time limit', 'platform_settings')}.`], ['You cannot change, send or pay anything.'], 'She is told by email, now.')}`,
  footer: `${acts2('Start viewing', 'eye')}${logNote}`,
});
const emailSheet = sheet({
  title: 'Change email', auto: true, close: false,
  body: `<div class="lab">New email</div><div class="inp focus"><span class="caret"></span></div>${reasonRow('Lost the old inbox')}${what(['She signs in with the new email once she confirms it.'], ['Her events, orders and receipts do not change.'], 'The old email is told.')}`,
  footer: `${acts2('Send confirmation', 'send', { off: true })}${logNote}`,
});
const deleteSheet = sheet({
  title: 'Erase this account?', auto: true, close: false, place: 'cw',
  body: `<p class="q">Maria Santos</p>${reasonRow('Owner asked')}${what(['The account is made anonymous.', 'The email is free to sign up again.'], ['Receipts and orders are kept as the law asks.'])}${typedBox('ERASE')}`,
  footer: `${acts2('Erase account', 'trash-2', { danger: true, off: true })}${logNote}`,
});
const eventPage = shell({ on: 'Today', title: 'Carmina &amp; Paolo', sub: 'Wedding', list: `<div class="card rows"><div class="row"><div class="t"><b>Guests</b><span>${slot('count', 'lib/guests.ts')} replied yes</span></div>${ic('chevron-right', 18)}</div><div class="row"><div class="t"><b>Budget</b><span>${slot('₱ amount', 'resolveEventMoney')}</span></div>${ic('chevron-right', 18)}</div><div class="row"><div class="t"><b>Suppliers</b><span>${slot('count', 'BOOKED_EVENT_VENDOR_STATUSES')} booked</span></div>${ic('chevron-right', 18)}</div></div>` });
const viewing = (dark) => `<div class="vabar-wrap"><div class="vabar">${ic('eye', 18)}<span>Viewing as <b>Maria Santos</b> · read-only · ${slot('time left', 'the session')}</span><span class="sp"></span>${btn('End', { icon: 'x' })}</div><div class="inner"><div class="app ${dark ? 'dark' : 'light'}" style="position:absolute;inset:0">${eventPage}</div></div></div>`;

const proposed =
  section('The record · phone',
    'The page as it ships: the head, the hold, the facts, nine folds, one open at a time. New controls carry a dashed “Planned” tag and sit beside the existing control they belong with.',
    strip(
      one('Full', top(), '“View as” is new. Everything else is in its shipped place.', { h: H }),
      one('Access open', page(`${theHead}${F('access')}`), 'Four existing rows, then three planned ones.', { h: H + 240 }),
      one('Flags open', page(`${theHead}${F('flags')}`), 'Blacklist and Delete are words in the danger colour, never filled (K1).', { h: H + 60 }),
      one('A fold that could not be read', top('', true), 'The fold says so. It never says 0.', { h: H }),
      one('Loading', page(ghost), 'The fold names are known, so they show at once.', { h: H }),
    ) +
    strip(
      one('Full', top(), '', { h: H, dark: true }),
      one('Access open', page(`${theHead}${F('access')}`), '', { h: H + 240, dark: true }),
      one('Flags open', page(`${theHead}${F('flags')}`), '', { h: H + 60, dark: true }),
      one('A fold that could not be read', top('', true), '', { h: H, dark: true }),
    )) +
  section('The planned sheets',
    'Each new act opens the one confirm sheet: a reason, what happens, what does not, who is told. A typed word is asked only where the act cannot be undone.',
    strip(
      one('View as · start', page(`${theHead}${viewAs}`, { overlay: viewAsSheet }), 'Planned. Read-only, timed, logged, and she is told.'),
      one('View as · running', viewing(false), 'Planned. The dark bar stays on top of every page until End or the time runs out.', { fam: 'ev' }),
      one('Change email', page(`${theHead}`, { overlay: emailSheet }), 'Planned. One input. The main button wakes when an email is typed.'),
      one('Delete · the existing act on the one confirm sheet', page(`${theHead}`, { overlay: deleteSheet }), 'Existing act (“Erase this account?”). The typed word is new: it cannot be undone.'),
      one('After', page(`${theHead}${viewAs}${hold}${life}${F()}`, { toastHtml: toastN('Confirmation sent') }), 'One toast says what was done.', { h: H }),
    ) +
    strip(
      one('View as · start', page(`${theHead}${viewAs}`, { overlay: viewAsSheet }), '', { dark: true }),
      one('View as · running', viewing(true), '', { fam: 'ev', dark: true }),
      one('Change email', page(`${theHead}`, { overlay: emailSheet }), '', { dark: true }),
      one('Delete', page(`${theHead}`, { overlay: deleteSheet }), '', { dark: true }),
    )) +
  section('Desktop · 1440',
    'The same 760 column. A sheet is a drawer at the right; a confirm is a small centred box.',
    strip(
      one('Full', top(), '', { size: 'd1440', h: 1200 }),
      one('View as · start', page(`${theHead}${viewAs}${hold}${life}${F()}`, { overlay: viewAsSheet }), '', { size: 'd1440', h: 1200 }),
    ) +
    strip(
      one('Access open', page(`${theHead}${viewAs}${hold}${life}${F('access')}`), '', { size: 'd1440', h: 1560, dark: true }),
      one('Delete', page(`${theHead}${viewAs}${hold}${life}${F()}`, { overlay: deleteSheet }), '', { size: 'd1440', h: 1200, dark: true }),
    ));

export const personBoard = () => boardAdm({
  file: 'record-person.html', title: 'A person’s record', n: 2,
  lede: 'Everything admin can do for one person, on the page that already ships. Five planned controls are added: View as, Change email, Send sign-in link, Reset two-step sign-in, and Merge a duplicate.',
  carries: 'The person record as shipped, with five planned controls and their sheets.',
  r0: {
    exists: `<code>/admin/users/[userId]</code> on <code>record-kit.tsx</code>: head, account hold, lifecycle facts, nine folds (Profile · Events · Orders &amp; payments · Comps · Problems · Activity · Access · Flags · Admin log). Controls: Copy email, Suspend, Give a comp, Revoke, Confirm email, Generate, Sign out, Export, Add to team, Blacklist, Delete.`,
    missing: 'View as. Change email. A sign-in link sent to the person’s own inbox. Reset two-step sign-in. Merge a duplicate. The confirm is the old centred box with no reason and no typed word.',
    delta: 'Five planned rows in the folds they belong to, and the one confirm sheet for the acts that need it. No fold is added, moved or renamed.',
  },
  proposed,
  now: nowView(
    [nowFig('people-person-375-light', '<b>A person’s record today</b> · 375'), nowFig('people-person-1280-light', '<b>The same</b> · 1280')],
    [
      'Nine folds. Access and Flags carry four differently coloured buttons in one list (#8800, top finding 7).',
      'Every confirm is the shared centred dialog: its own scrim, no reason slot, no typed word (#8800, top finding 3).',
      'The page itself says view-as will “land with Phases 2–3”. It is not built.',
      'Suspend has no area or level check: any admin can suspend (support audit § 1).',
    ],
  ),
  notes:
    `<h3>Every control, and where it comes from</h3><p>“Audit” is <code>build-sessions/ADMIN-SUPPORT-AUDIT-2026-12-10.md</code>.</p>${controls([
      ['Copy email', 'Head', 'Existing', 'Page: <code>CopyButton</code> in <code>RecordHead</code>.'],
      ['View as', 'Head', 'Planned', 'Audit § 1 New: “View as user: a read-only, time-boxed session that the user is told about.” Roadmap P0 3.'],
      ['Suspend… · Unsuspend', 'Under the head', 'Existing', 'Audit § 1: <code>suspend-actions.ts</code> <code>accountHold</code>.'],
      ['Give a comp · Revoke', 'Comps fold', 'Existing', 'Audit § 1: <code>issueCompGrant</code> / <code>revokeCompGrant</code>.'],
      ['Confirm email', 'Access fold', 'Existing', 'Audit § 1: <code>confirmUserEmail</code>.'],
      ['Temporary password · Generate', 'Access fold', 'Existing', 'Audit § 1: <code>resetUserPassword</code>.'],
      ['Sign out everywhere', 'Access fold', 'Existing', 'Audit § 1: <code>forceSignOutUser</code>.'],
      ['Their data · Export', 'Access fold', 'Existing', 'Audit § 1: <code>users/[userId]/export/route.ts</code>.'],
      ['Change email', 'Access fold', 'Planned', 'Audit § 1 New: “Change a user’s login email or phone, with the old address notified.” Roadmap P1 2.'],
      ['Send sign-in link', 'Access fold', 'Planned', 'Audit § 1 New: “Send a magic link or recovery link to the user’s own inbox.” Roadmap P1 2.'],
      ['Reset two-step sign-in', 'Access fold', 'Planned', 'Audit § 1 New: “Reset MFA (unenrol factors).” Roadmap P2 1.'],
      ['Team member · Add to team', 'Flags fold', 'Existing', 'Audit § 1: <code>toggleTeamMember</code> (a second admin approves).'],
      ['Blacklist', 'Flags fold', 'Existing', 'Audit § 1: <code>blacklistUser</code>.'],
      ['Delete account', 'Flags fold', 'Existing', 'Audit § 1: <code>deleteUser</code> (anonymises, keeps business records).'],
      ['Merge a duplicate account', 'Flags fold', 'Planned', 'Audit § 1 New: “Merge duplicate host accounts … (two admins).” Roadmap P2 1.'],
    ])}
    <h3>Route (kept)</h3>${routes([['/admin/users/[userId]', 'admin/users/[userId]/page.tsx', 'Every fold keeps its anchor (<code>#access</code>, <code>#flags</code>, <code>#activity</code> …).']])}
    <h3>Rules this board follows</h3>${li([
      'Improve in place: the same folds, the same order, the same words.',
      'The one confirm sheet (#8800, top finding 3; 6 Dec <code>piece-confirm.html</code>): reason, what happens, who is told. The typed word only for Delete.',
      'K1: no filled button on the page. A sheet has its one main button. Danger is a word in the danger colour.',
      'Law 7: a fold that could not be read says so in its summary line.',
    ])}
    <h3>What it removes</h3>${li(['Nothing.'])}
    <h3>Planned in the audit, not drawn here</h3>${li([
      'Change a mobile number: drawn only as email. The same sheet would serve.',
      'The large-comp check that blocks until a second admin agrees (roadmap P1 7): a rule, not a control. Question 6.',
      'An area and level check on Suspend (roadmap P1 7): a rule. Question 5.',
      'A per-person timeline (roadmap P2 7): the Activity fold already lists events newest first.',
    ])}`,
  fq: [
    { q: 'View as: read-only, timed, logged, and the person is told by email. Agree to all four?', ships: 'No view-as at all.', rec: 'Yes, all four.', why: 'A reason is required to start. You set the time limit; it is drawn as a slot, not a number.' },
    { q: 'Change email: does the new address have to confirm before the switch, and is the old one told?', ships: 'Admin cannot change an email.', rec: 'Yes to both.' },
    { q: 'Send sign-in link: does it replace the temporary password?', ships: 'Only a temporary password, passed to the person by hand.', rec: 'Add it beside the temporary password now.', why: 'Retiring the temporary password is a removal, so it is a later ask.' },
    { q: 'Who may reset two-step sign-in or merge accounts?', ships: 'Neither exists.', rec: 'Reset: the escalated level only. Merge: two admins.' },
    { q: 'Any admin can suspend today. Limit it?', ships: 'No area or level check on Suspend.', rec: 'Yes: Help &amp; messages, escalated.' },
    { q: 'A large comp is only flagged for a second admin. Should it wait for one?', ships: 'It is granted at once and flagged in the log.', rec: 'Yes, it waits.' },
  ],
  looks: [
    ['Button colours in Access and Flags', 'All neutral. Blacklist and Delete are danger-coloured words. Today: amber, red, red, red.'],
    ['Where “View as” sits', 'In the head, above Suspend. It is the first thing support reaches for.'],
    ['Blacklist and Delete under one “Account actions ▾” (#8800 row for this page)', 'Not moved here. That is the admin look round; this drawing keeps each control where it ships.'],
    ['The confirm', 'The one confirm sheet. A drawer at the right on desktop for a fill-in; a small centred box for a confirm.'],
  ],
});
