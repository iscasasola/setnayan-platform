// Board 3 · A supplier's record. Route: /admin/vendors/[vendorProfileId] (kept). Names are samples.
import { ic, btn, section, slot, sheet, readFailed, sk } from './ht.mjs';
import { boardAdm, admShell, one, strip, li, routes, controls, nowFig, nowView, back, head, facts, fold, folds, rlab, rr, rrs, badge, tagP, what, reasonRow, acts2, logNote, toastN } from './lib-adm.mjs';

const H = 1060;
const id = slot('S89B ID', 'vendor_profiles.public_id');
const n = (w) => slot(w, 'read at runtime');

const theHead = (unclaimed = false) => head({
  ini: 'LC', sq: true, small: `Shop${unclaimed ? ' · unclaimed' : ''} · ${id} · /lira-catering`, name: 'Lira Catering',
  badges: `${badge(unclaimed ? 'Not verified' : 'Verified')}${badge(unclaimed ? 'Not in search' : 'Shows in search')}`,
});
const viewAs = `<div class="rowf">${btn('View as', { icon: 'eye' })}${tagP}</div>`;
const theFacts = (unclaimed = false) => facts([['Run by', unclaimed ? 'No owner yet' : '<u>Marco Dizon</u>'], ['City', 'Quezon City'], ['Shows in search', unclaimed ? 'No' : 'Yes'], ['Joined', n('date')]]);
const sample = `<div class="frow" style="padding:0"><div class="l">Sample shop</div><span class="sw2"></span></div>`;

const verifyBody = facts([['State', 'Verified'], ['Application', n('date · result')]]) +
  `<div class="rowf" style="flex-wrap:wrap">${btn('Verification queue', { icon: 'shield-check' })}</div>` +
  rrs(rr({ t: 'Run the checks again', planned: true, acts: btn('Run', { icon: 'rotate-cw' }) }), rr({ t: 'Read the papers again', planned: true, acts: btn('Read', { icon: 'file-search' }) }));
const servicesBody = rrs(
  rr({ t: 'Buffet for 100', s: 'Catering · shown', acts: btn('Take down', { icon: 'eye-off' }) }),
  rr({ t: 'Cocktail hour', s: 'Catering · taken down', acts: btn('Put back', { icon: 'undo-2' }) }),
);
const actionsBody = rrs(
  rr({ t: 'Edit shop details', planned: true, s: 'The owner is told.', acts: btn('Edit', { icon: 'pencil' }) }),
  rr({ t: 'Suspend shop', planned: true, acts: btn('Suspend', { icon: 'ban', cls: 'dngr' }) }),
  rr({ t: 'Set a badge by hand', planned: true, acts: btn('Set', { icon: 'badge-check' }) }),
  rr({ t: 'Own web address', planned: true, s: n('status') }),
);

const F = (open = '', failed = false) => folds(
  fold('Verification', 'Verified · approved', { open: open === 'verify', body: verifyBody }),
  fold('Renewal', `Due ${n('date')}`),
  fold('Plan', n('plan · since')),
  fold('Services', n('count · cap'), { open: open === 'services', body: servicesBody }),
  fold('Spaces', 'None · read-only'),
  fold('Money', failed ? readFailed() : n('payouts')),
  fold('Branches', n('count')),
  fold('Team', n('count')),
  fold('Shop actions', 'edit · suspend · badge · web address', { planned: true, open: open === 'actions', body: actionsBody }),
);
const page = (inner, { overlay = '', toastHtml = '' } = {}) => admShell({ body: `<div class="scroll narrow">${back('All suppliers')}${inner}</div>`, overlay, toast: toastHtml });
const top = (open, failed) => page(`${theHead()}${viewAs}${theFacts()}${sample}${F(open, failed)}`);
const unclaimed = page(`${theHead(true)}${theFacts(true)}<div class="rowf">${btn('Edit this unclaimed shop', { icon: 'pencil', rank: 'main' })}</div>${sample}${F()}`);
const ghost = `<div class="rh"><div class="top"><span class="ini sq" style="background:var(--wash)"></span><div class="w" style="display:flex;flex-direction:column;gap:8px;padding-top:6px">${sk(140, 10)}${sk(180, 20)}</div></div></div>` +
  folds(...['Verification', 'Renewal', 'Plan', 'Services', 'Spaces', 'Money', 'Branches', 'Team'].map((t) => `<div class="fd"><div class="fold"><div class="t"><b>${t}</b></div>${sk(90, 11)}${ic('chevron-down', 18)}</div></div>`));

const suspendSheet = sheet({
  title: 'Suspend this shop?', auto: true, close: false, place: 'cw',
  body: `<p class="q">Lira Catering</p>${reasonRow('Choose', true)}${what(['The shop page comes down.', 'No new bookings.'], ['Current bookings stay.'], 'The owner is told why, by email.')}`,
  footer: `${acts2('Suspend shop', 'ban', { danger: true, off: true })}${logNote}`,
});
const viewAsSheet = sheet({
  title: 'View as Lira Catering?', auto: true, close: false,
  body: `${reasonRow('Asked for help')}${what(['You see the supplier console as the owner sees it.', `It ends by itself after ${slot('time limit', 'platform_settings')}.`], ['You cannot reply, quote, edit or pay.'], 'The owner is told by email, now.')}`,
  footer: `${acts2('Start viewing', 'eye')}${logNote}`,
});

const proposed =
  section('The record · phone',
    'The page as it ships: the head, four facts, the Sample shop switch, eight folds. One planned fold, “Shop actions”, holds what admin cannot do for a claimed shop today.',
    strip(
      one('Full', top(), '“View as” and the last fold are new.', { h: H }),
      one('Verification open', page(`${theHead()}${F('verify')}`), 'The queue button ships. Two planned rows run the checks again.', { h: H + 120 }),
      one('Services open', page(`${theHead()}${F('services')}`), 'Take down and Put back, as shipped. Each asks why.', { h: H }),
      one('Shop actions open', page(`${theHead()}${F('actions')}`), 'All four are planned.', { h: H + 120 }),
      one('Unclaimed shop', unclaimed, 'As shipped: the one case where admin edits a shop today.', { h: H }),
      one('A fold that could not be read', top('', true), 'Money says so. It never shows ₱0.', { h: H }),
      one('Loading', page(ghost), '', { h: H }),
    ) +
    strip(
      one('Full', top(), '', { h: H, dark: true }),
      one('Verification open', page(`${theHead()}${F('verify')}`), '', { h: H + 120, dark: true }),
      one('Shop actions open', page(`${theHead()}${F('actions')}`), '', { h: H + 120, dark: true }),
      one('A fold that could not be read', top('', true), '', { h: H, dark: true }),
    )) +
  section('The planned sheets', 'Suspend is the 6 Dec confirm, word for word. View as follows the person’s sheet.',
    strip(
      one('Suspend · reason not chosen', page(`${theHead()}`, { overlay: suspendSheet }), 'Planned. “Required” in the accent; the answer is off.'),
      one('View as · start', page(`${theHead()}${viewAs}`, { overlay: viewAsSheet }), 'Planned.'),
      one('After', page(`${theHead()}${viewAs}${theFacts()}`, { toastHtml: toastN('Shop suspended', { undo: true }) }), 'Suspend can be undone, so the toast offers Undo.'),
    ) +
    strip(
      one('Suspend · reason not chosen', page(`${theHead()}`, { overlay: suspendSheet }), '', { dark: true }),
      one('View as · start', page(`${theHead()}${viewAs}`, { overlay: viewAsSheet }), '', { dark: true }),
    )) +
  section('Desktop · 1440', 'The same 760 column.',
    strip(one('Full', top(), '', { size: 'd1440', h: 1240 }), one('Shop actions open', top('actions'), '', { size: 'd1440', h: 1500 })) +
    strip(one('Full', top(), '', { size: 'd1440', h: 1240, dark: true }), one('Suspend', page(`${theHead()}${viewAs}${theFacts()}${sample}${F()}`, { overlay: suspendSheet }), '', { size: 'd1440', h: 1240, dark: true })));

export const supplierBoard = () => boardAdm({
  file: 'record-supplier.html', title: 'A supplier’s record', n: 3,
  lede: 'Everything admin can do for one shop, on the page that already ships. Planned: View as, running the checks again, and a “Shop actions” fold for editing, suspending and badges.',
  carries: 'The supplier record as shipped, with one planned fold and seven planned controls.',
  r0: {
    exists: `<code>/admin/vendors/[vendorProfileId]</code> on <code>record-kit.tsx</code>: head, facts, Sample shop switch, eight folds (Verification · Renewal · Plan · Services · Spaces · Money · Branches · Team). Controls: Edit this unclaimed shop, Sample shop, Verification queue, Change plan, Take down / Put back / remove a photo, the payouts door, See team.`,
    missing: 'View as. Running the checks or reading the papers again. Editing a claimed shop. A manual suspend. A badge set by hand. A view of the shop’s own web address.',
    delta: 'Two planned rows in Verification, one planned fold at the end, one planned button in the head. The eight shipped folds are untouched.',
  },
  proposed,
  now: nowView(
    [nowFig('people-shop-375-light', '<b>A supplier’s record today</b> · 375'), nowFig('people-shop-1280-light', '<b>The same</b> · 1280')],
    [
      'Admin can edit a shop only while nobody has claimed it (<code>saveUnclaimedVendorProfile</code>).',
      'Suspension is automatic, from the fraud desk. The manual levers are pause, archive and demote, and they live on the Verify desk.',
      'Badges are computed. No admin can set one.',
      'Replying as a shop exists only for demo shops, on purpose.',
    ],
  ),
  notes:
    `<h3>Every control, and where it comes from</h3><p>“Audit” is <code>build-sessions/ADMIN-SUPPORT-AUDIT-2026-12-10.md</code>.</p>${controls([
      ['View as', 'Head', 'Planned', 'Audit § 4 New: “View as supplier: their dashboard read-only.” Roadmap P1 6.'],
      ['Edit this unclaimed shop', 'Under the facts', 'Existing', 'Audit § 4: <code>saveUnclaimedVendorProfile</code> “works on unclaimed shops only”.'],
      ['Sample shop', 'Under the facts', 'Existing', 'Page: <code>SampleShopSwitch</code> (writes <code>is_demo</code>).'],
      ['Verification queue', 'Verification fold', 'Existing', 'Audit § 4: <code>app/admin/verify/actions.ts</code>.'],
      ['Run the checks again · Read the papers again', 'Verification fold', 'Planned', 'Audit § 4 New: “Re-run auto-verify or re-read a paper from the verify desk.” Roadmap P1 5.'],
      ['Change plan', 'Plan fold', 'Existing', 'Audit § 4: <code>/plan</code> <code>setVendorTier</code>, <code>issueVendorSkuComp</code>.'],
      ['Take down · Put back · remove a photo', 'Services fold', 'Existing', 'Audit § 4: <code>card-actions.ts</code> <code>moderateServiceCard</code>.'],
      ['Payouts door', 'Money fold', 'Existing', 'Audit § 4: payouts (<code>markPayoutPaidAction</code>, <code>holdPayoutAction</code>) on the Money desk.'],
      ['See team', 'Team fold', 'Existing', 'Audit § 4: “<code>/team</code>: read-only”.'],
      ['Edit shop details', 'Shop actions fold', 'Planned', 'Audit § 4 New: “Edit a claimed shop’s fields with the owner notified.” Roadmap P1 5.'],
      ['Suspend shop', 'Shop actions fold', 'Planned', 'Audit § 4 New: “Manual suspend of a shop.” Roadmap P2 2.'],
      ['Set a badge by hand', 'Shop actions fold', 'Planned', 'Audit § 4 New: “Manual trust-badge override with reason and expiry.” Roadmap P2 2.'],
      ['Own web address (read-only)', 'Shop actions fold', 'Planned', 'Audit § 4 New: “A custom-domain status tool.” Roadmap P2 5.'],
    ])}
    <h3>Route (kept)</h3>${routes([['/admin/vendors/[vendorProfileId]', 'admin/vendors/[vendorProfileId]/page.tsx', 'Sub-pages <code>/edit</code>, <code>/plan</code> and <code>/team</code> stay.']])}
    <h3>Rules this board follows</h3>${li(['Improve in place: the eight folds keep their names, order and anchors.', 'K1: the only filled button is “Edit this unclaimed shop”, as shipped, and only on an unclaimed shop.', 'A confirm only for what cannot be undone. Suspend can be undone, but it takes a shop offline, so it asks for a reason first and offers Undo after.', 'No price is drawn. Plan and money lines are slots.'])}
    <h3>What it removes</h3>${li(['Nothing.'])}
    <h3>Planned in the audit, not drawn here</h3>${li(['“Why will this package not save?” (roadmap P2 3) and the booking check desk (P2 3): each is its own page, not a control on this record.', 'Pause, archive and demote stay on the Verify desk, where they ship.'])}`,
  fq: [
    { q: 'View as a supplier: the same four rules as for a host (read-only, timed, logged, the owner is told)?', ships: 'No view-as.', rec: 'Yes, the same four.' },
    { q: 'Which fields may admin edit on a claimed shop?', ships: 'None.', rec: 'Name, city, contact details and categories only.', why: 'Never prices or service cards. The owner gets an email for each change.' },
    { q: 'A manual suspend: who may do it?', ships: 'Only the fraud desk suspends, automatically.', rec: 'The escalated level, with a required reason. The owner is told why.' },
    { q: 'A badge set by hand: allow it?', ships: 'Badges are computed only.', rec: 'Yes, with a required reason and an end date.', why: 'It is drawn as one row; its sheet waits for your yes.' },
    { q: 'Run the checks again: may the result approve a shop by itself?', ships: 'The automatic check never decides alone.', rec: 'No. It refreshes the findings; a person still decides.' },
  ],
  looks: [
    ['Where the planned shop controls sit', 'One fold at the end, “Shop actions”. The eight shipped folds are not reordered.'],
    ['Suspend', 'A danger-coloured word, never filled. The 6 Dec confirm sheet.'],
    ['The shop’s mark', 'The shipped square initials.'],
  ],
});
