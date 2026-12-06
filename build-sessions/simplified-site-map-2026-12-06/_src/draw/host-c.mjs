// Host batch C: 16 host screens that fold into the Suppliers tab, the Hub tab, or Hub › Tools.
import { shell, sheet, rise, rows, row, btn, ib, sel, st, slot, peso, empty, errorState, readFailed, ic } from '../house-lib.mjs';

// ───────── small local pieces (classes from the house CSS only) ─────────
const SP = '<span class="sp"></span>';
const lab = (w) => `<div class="lab">${w}</div>`;
const q = (w) => `<p class="q">${w}</p>`;
const kv = (k, v) => `<div class="kv"><span>${k}</span><span>${v}</span></div>`;
const frow = (l, ans, small) => `<div class="frow"><div class="l">${l}${small ? `<small>${small}</small>` : ''}</div>${ans || ''}</div>`;
const ans = (w) => `<span class="ans">${w}</span>`;
const inp = (word, { filled = false, tall = 0 } = {}) =>
  `<div class="inp"${tall ? ` style="min-height:${tall}px;align-items:flex-start;padding-top:12px"` : ''}>${filled ? word : `<span class="ph">${word}</span>`}</div>`;
const sw = (on) => `<span class="sw2${on ? ' on' : ''}"></span>`;
const line = (...parts) => `<div class="rowf" style="flex-wrap:wrap">${parts.join('')}</div>`;
const qrBox = (s = 56) => `<span style="flex:none;width:${s}px;height:${s}px;display:grid;place-items:center;border:1px solid var(--line);border-radius:8px;background:var(--card)">${ic('qr-code', Math.round(s * 0.62))}</span>`;
const drop = (word, small) => `<div style="border:1px dashed var(--line);border-radius:14px;padding:16px;text-align:center"><b>${word}</b>${small ? `<div class="q">${small}</div>` : ''}</div>`;
const block = (inner) => `<div style="padding:12px 14px;display:flex;flex-direction:column;gap:6px">${inner}</div>`;
/** A sheet that must sit above a full-screen tool. */
const over = (html) => html.replace('<div class="ov ', '<div style="z-index:60" class="ov ');
const failed = (what) => errorState({ broke: `We couldn’t load ${what}.`, kept: 'This does not mean there is none. Nothing has been lost or removed.' });

// The approved homes behind a sheet or a full tool: a short neutral list, not a redraw.
const suppliersHome = (o = {}) =>
  shell({ fam: 'ev', on: 'Suppliers', title: 'Suppliers', pin: sel('My list'), list: rows(row({ t: 'Lira Catering', s: 'Catering', chev: true }), row({ t: 'Studio Uno', s: 'Photo and video', chev: true })), ...o });
const hubHome = (o = {}) =>
  shell({ fam: 'ev', on: 'Hub', title: 'Hub', pin: sel('Tools'), list: rows(row({ t: 'Your services', chev: true }), row({ t: 'Prints', chev: true }), row({ t: 'Studio', chev: true })), ...o });

// ───────── 2 · Disputes ─────────
const flag = ({ type, date, who, status, tone, text, files, foot }) =>
  block(`<div class="q">${slot('dispute ID', 'force_majeure_flags.public_id')} · ${type} · ${date}</div>
<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b>${who}</b>${st(status, tone)}</div>
<div style="font-size:13px">${text}</div>${files ? `<div class="q">${slot('n', 'evidence_urls')} attachment: <u>file 1</u></div>` : ''}<div class="q">${foot}</div>`);

// ───────── 5 · Orders ─────────
const orderBlock = (name, status, tone) =>
  block(`<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b>${name}</b>${st(status, tone)}</div>
<div class="q">${slot('order ID', 'orders.public_id')} · ${slot('reference', 'orders.reference_code')}</div>
<div style="display:flex;align-items:center;gap:6px">${peso('orders total + VAT, lib/orders formatPhp')}<span class="q">incl. VAT</span>${SP}${ic('chevron-right', 18)}</div>`);

// ───────── 7 · Invitations ─────────
const guestBlock = ({ name, role, rsvp, sent }) =>
  block(`<div style="display:flex;gap:12px;align-items:center">${qrBox(56)}<div style="flex:1;min-width:0"><b>${name}</b><div class="q">${role}</div><div class="q">RSVP: ${rsvp}</div></div></div>
${line(btn(sent ? 'Sent' : 'Send', { icon: sent ? 'check' : 'send', rank: 'link' }), btn('Re-issue', { icon: 'refresh-cw', rank: 'link' }), btn('Download PNG', { rank: 'link' }), btn('Copy link', { rank: 'link' }))}`);
const invitationBody = () =>
  `${line(btn('Print sheet (A4)', { icon: 'printer' }), btn(`Tag list (${slot('n', 'guests with a tag link')})`, { icon: 'table-2' }))}
${rows(
    row({ t: 'Your logo', s: 'In the centre of every guest’s QR', e: 'Logo Maker', chev: true }),
    row({ t: 'Your Event Hub', s: 'setnayan.com/carmina-and-paolo', e: btn('Preview as guest', { rank: 'link' }) }),
    frow('Address', `${ans('carmina-and-paolo')}${btn('Save address')}`),
  )}
${line(q(`${slot('n', 'invitationReach(guests)')} of ${slot('n', 'guests')} have no email.`), btn('Add emails', { icon: 'user-plus' }))}
${q(`${slot('n', 'guests.invitation_sent_at')} of ${slot('n', 'guests')} marked as handed out — ${slot('n')} still to go.`)}
<div class="card rows">${guestBlock({ name: 'Ana Reyes', role: 'Principal sponsor', rsvp: 'Attending', sent: true })}${guestBlock({ name: 'Miguel Santos', role: 'Guest', rsvp: 'Pending', sent: false })}</div>`;

// ───────── 14 · Live Watch controller ─────────
const monitor = (word, live) =>
  `<div class="ph" style="height:196px;display:grid;place-items:center;${live ? 'outline:2px solid var(--danger);outline-offset:-2px' : ''}"><span class="pl">CH 1</span><span class="q" style="padding:0 24px;text-align:center">${word}</span></div>`;
const tile = (ch, name, note) => `<div><div class="ph" style="height:64px"><span class="pl">CH ${ch}</span></div><b style="font-size:13px">${name}</b>${note ? `<div class="q">${note}</div>` : ''}</div>`;
const controlBody = (live) =>
  `${monitor(live ? 'Camera 2 · Aisle' : 'Nothing on Channel 1 yet — tap a camera below', live)}
${live ? line(btn('End broadcast', { rank: 'main', cls: 'dngr' }), btn('Moment', { icon: 'zap' })) : btn('Go live', { icon: 'radio', rank: 'main', cls: 'cta' })}
<div class="card">${frow('Guest-pick', sw(false), 'Everyone sees your cut')}</div>
${line(lab('Channel 1 overlays'), SP, btn('Setup', { icon: 'sliders-horizontal' }))}
<div class="chips"><span class="chip">Logo</span><span class="chip">Lower third</span><span class="chip">Event QR</span></div>
${lab(`Camera channels · ${slot('n', 'live_studio_roam_zones')} of ${slot('max', 'MAX_ROAM_ZONES')}`)}
<div class="g2">${tile(1, 'This phone', 'Free · always on Channel 1')}${tile(2, 'Aisle', 'Unlock to broadcast')}</div>
${line(btn('Add camera', { icon: 'plus' }), btn('Rehearse free — unlock to broadcast all your cameras', { rank: 'link' }))}`;
const controlRise = (live) =>
  rise({ title: 'Carmina &amp; Paolo', back: true, action: st(live ? 'On air' : 'Off air', live ? 'bad' : 'q'), body: controlBody(live) });

// ───────── 15 · 16 · print sheets ─────────
const paper = (cols, cards) => `<div class="slip paper" style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:8px;padding:10px">${cards.join('')}</div>`;
const pcard = (inner) => `<div style="border:1px dashed var(--line);border-radius:8px;padding:8px 6px;display:flex;flex-direction:column;align-items:center;gap:3px;text-align:center">${inner}</div>`;
const guestCard = (name, role) => pcard(`${ic('qr-code', 52)}<b style="font-size:11px;line-height:1.2">${name}</b><span style="font-size:9px;color:var(--ink3)">${role}</span><span style="font-size:7px;letter-spacing:.05em;text-transform:uppercase;color:var(--ink3)">Carmina &amp; Paolo</span>`);
const joinCard = (ch, name, venue) => pcard(`<span style="font-size:8px;letter-spacing:.16em;text-transform:uppercase;color:var(--ink3)">Live Watch · CH ${ch}</span>${ic('qr-code', 84)}<b style="font-size:13px">${name}</b><span style="font-size:10px;color:var(--ink3)">${venue}</span><span style="font-size:9.5px;line-height:1.3">Scan to shoot this channel at Carmina &amp; Paolo — no app, no account. Your phone becomes CH ${ch} in the control room.</span><span style="font-size:8px;color:var(--ink3)">${slot('join link', 'panoodCameraClaimUrl')}</span>`);

export const screens = [
  // ── 1 ──
  {
    url: '/dashboard/[eventId]/contracts',
    name: 'Supplier contracts',
    frame: () =>
      shell({
        fam: 'ev', on: 'Suppliers', title: 'Suppliers',
        pin: `${sel('My list · Contracts')}${SP}${btn('See all documents', { rank: 'link' })}`,
        list: rows(
          row({ t: 'Catering agreement', s: 'From Lira Catering', e: `${st('Visible to couple', 'ok')}<br>Nov 28, 2026`, chev: true }),
          row({ t: 'Photo contract', s: 'From Studio Uno', e: `${st('Visible to couple', 'ok')}<br>Nov 20, 2026`, chev: true }),
          row({ t: 'Flowers agreement', s: 'From Hardin Flowers', e: `${st('Cancelled', 'bad')}<br>Nov 12, 2026`, chev: true }),
        ),
      }),
    states: {
      empty: () => shell({ fam: 'ev', on: 'Suppliers', title: 'Suppliers', pin: `${sel('My list · Contracts')}${SP}${btn('See all documents', { rank: 'link' })}`, list: empty({ fact: 'No contracts yet.', action: 'Open chats', icon: 'message-circle' }) }),
      'failed read': () => shell({ fam: 'ev', on: 'Suppliers', title: 'Suppliers', pin: sel('My list · Contracts'), list: failed('your contracts') }),
    },
    kept: [
      'Title "Supplier contracts", now the name of a view in the Suppliers tab',
      'One row per contract: title, status ("Visible to couple" or "Cancelled"), "From {supplier}" and the date; the row opens the contract',
      '"See all documents" link',
      'Empty: "No contracts yet." with "Open chats"; a refused read says "We couldn’t load your contracts."',
    ],
    removed: ['The page’s own back button: the view sits in the Suppliers tab, the selector goes back to My list'],
    sources: ['apps/web/app/dashboard/[eventId]/contracts/page.tsx', 'apps/web/app/_components/contracts/contract-card.tsx', 'apps/web/lib/contracts.ts'],
    questions: [
      'The couple’s own list shows the status "Visible to couple" (the supplier’s wording). Keep that word for hosts?',
      'Should Contracts merge into Documents as one view (Documents already lists the same contracts)?',
    ],
  },

  // ── 2 ──
  {
    url: '/dashboard/[eventId]/disputes',
    name: 'Disputes',
    frame: () =>
      suppliersHome({
        overlay: sheet({
          title: 'Disputes',
          body: `${lab(`Existing flags (${slot('n', 'force_majeure_flags rows')})`)}
<div class="card rows">${flag({ type: 'Supplier cancellation', date: '2026-12-02', who: 'Affects Lira Catering', status: 'Open', tone: 'warn', text: 'The caterer told us on Dec 1 they can no longer serve on our date.', files: true, foot: `Auto-resolve: ${slot('time left', 'formatAutoResolveCountdown')}` })}${flag({ type: 'Typhoon', date: '2026-11-18', who: 'Whole event', status: 'Resolved', tone: 'ok', text: 'Signal no. 3 on our ocular day; the venue moved the visit.', foot: 'Resolved 2026-11-21' })}</div>`,
          footer: btn('Open a new dispute', { icon: 'plus', rank: 'main', cls: 'cta' }),
        }),
      }),
    states: {
      'open a new dispute': () =>
        suppliersHome({
          overlay: sheet({
            title: 'Open a new dispute',
            body: `<div class="card rows">${frow('Flag type', sel('Typhoon'))}${frow('Affects which supplier? (optional)', '', 'Whole event (no specific supplier)')}</div>
${lab('What happened? (min 30 characters)')}${inp('Brief but specific — date, supplier, what you expected vs. what happened.', { tall: 96 })}
${lab('Evidence (optional — photos, screenshots, weather alerts, PDFs)')}${drop('Add files', `Up to ${slot('n', 'maxFiles')} files, ${slot('n MB', 'maxSizeMB')} each. PNG / JPEG / WebP / HEIC / PDF.`)}`,
            footer: btn('File flag', { rank: 'main', cls: 'cta' }),
          }),
        }),
      'failed read': () => suppliersHome({ overlay: sheet({ title: 'Disputes', body: failed('your disputes') }) }),
    },
    kept: [
      'Title "Disputes"; "Open a new dispute" opens the form; the main button is "File flag"',
      'Form: Flag type (Typhoon · Family emergency · Supplier cancellation · Venue cancellation · Other), "What happened? (min 30 characters)", "Affects which supplier? (optional)" with "Whole event (no specific supplier)" first, Evidence upload',
      '"Existing flags (n)": ID · type · date, "Affects {supplier}" or "Whole event", status, the words filed, attachments, resolution notes, and "Auto-resolve: …" / "Resolved {date}" / "In progress"',
      'Empty: "No disputes on record. Open one above when something goes sideways."; "Flag filed" and the two save errors stay as a toast or a line',
    ],
    removed: ['The five Flag type cards became one dropdown (same five choices)'],
    sources: ['apps/web/app/dashboard/[eventId]/disputes/page.tsx', 'apps/web/app/dashboard/[eventId]/disputes/_components/dispute-parts.tsx', 'apps/web/lib/force-majeure.ts'],
    questions: ['The page says "Disputes", "flag" and "File flag" for one thing. Use one word (dispute) on every label?'],
  },

  // ── 3 ──
  {
    url: '/dashboard/[eventId]/documents',
    name: 'Your wedding documents',
    h: 900,
    frame: () =>
      suppliersHome({
        overlay: sheet({
          title: 'Your wedding documents',
          body: `${q(`${slot('n', 'paperwork + contracts + orders + receipts')} documents on file`)}
${line(lab('Government paperwork'), SP, btn('Manage', { rank: 'link' }))}
${rows(row({ t: 'Marriage License', s: 'Requested Nov 3, 2026', e: st('Requested', 'warn'), chev: true }), row({ t: 'CENOMAR (you)', s: 'Received Oct 20, 2026', e: st('Received', 'ok'), chev: true }))}
${line(lab('Supplier contracts'), SP, btn('See all', { rank: 'link' }))}
${rows(row({ t: 'Catering agreement', s: 'From Lira Catering', e: `${st('Visible to couple', 'ok')}<br>Nov 28, 2026`, chev: true }))}
${lab('Setnayan creations')}
${rows(row({ t: 'Save-the-Date Video', s: `${peso('orders total, formatPhp')} · Nov 5, 2026 · Ref ${slot('code', 'orders.reference_code')}`, e: st('Paid', 'ok'), chev: true }))}
${line(lab('Order receipts'), SP, btn('See all', { rank: 'link' }))}
${rows(row({ t: 'Live Watch', s: `${peso('orders total, formatPhp')} · Nov 9, 2026 · Ref ${slot('code', 'orders.reference_code')}`, e: st('Paid', 'ok'), chev: true }))}
${lab('Transaction receipts')}
${rows(row({ t: `TXN-2026-${slot('serial', 'receipts.or_serial')}`, s: `Live Watch · ${peso('receipts.gross_total_php')} · Nov 9, 2026`, e: ic('external-link', 18) }))}`,
        }),
      }),
    states: {
      empty: () =>
        suppliersHome({
          overlay: sheet({
            title: 'Your wedding documents',
            body: `<div class="empty"><h3>No documents yet.</h3><p class="q">As you plan, your government paperwork, supplier contracts, and Setnayan creations will land here automatically.</p>${btn('Start your paperwork', { icon: 'scroll-text', rank: 'main' })}${btn('See contract uploads', { icon: 'file-signature' })}</div>`,
          }),
        }),
      'failed read': () => suppliersHome({ overlay: sheet({ title: 'Your wedding documents', body: failed('your paperwork, your contracts, your orders, your receipts') }) }),
    },
    kept: [
      'Title "Your wedding documents" ("Your event documents" for other event types) and "n documents on file"',
      'Five sections in one list: Government paperwork (Manage) · Supplier contracts (See all) · Setnayan creations · Order receipts (See all) · Transaction receipts',
      'Each row opens its own page (paperwork, the contract, orders, the receipt); status and date on each row',
      'Each empty section keeps its one line and link; a part that could not be read is named ("Some of this page is missing…")',
    ],
    removed: ['The icon beside each section name'],
    sources: ['apps/web/app/dashboard/[eventId]/documents/page.tsx', 'apps/web/lib/paperwork.ts', 'apps/web/lib/orders.ts', 'apps/web/lib/contracts.ts'],
    questions: [
      'Documents and Supplier contracts show the same contracts. Keep Contracts as its own view, or only inside Documents?',
      'A creation row is still labelled "Monogram Hero" in code. Rename to the Logo Maker word?',
      'Documents opens from Suppliers here, but it also lists government paperwork and Setnayan receipts. Is Suppliers the right tab?',
    ],
  },

  // ── 4 ──
  {
    url: '/dashboard/[eventId]/manpower',
    name: 'Manpower',
    h: 820,
    frame: () =>
      shell({
        fam: 'ev', on: 'Suppliers', title: 'Suppliers',
        pin: sel('My list · Manpower'),
        list: `<div>${lab('Setnayan note')}<div style="display:flex;gap:8px;align-items:flex-start"><p class="q" style="flex:1">The cash amount you set on each gig flows directly from you to the supplier’s crew.</p>${ic('info', 16)}</div></div>
${lab('Open for suppliers')}
${rows(row({ t: 'Setup crew · 6 AM call', s: `${peso('manpower_gigs.cash_amount_php_centavos')} · paid directly to crew`, chev: true }))}
${lab('Crew assigned')}
${rows(row({ t: 'Teardown crew · 11 PM', s: `${peso('manpower_gigs.cash_amount_php_centavos')} · Accepted by Lira Catering`, chev: true }))}
${lab('Wrapped')}
${rows(row({ t: 'Ocular day runners', s: `${peso('manpower_gigs.cash_amount_php_centavos')} · paid directly to crew`, e: st('Cancelled', 'bad'), chev: true }))}`,
        cta: btn('Post a manpower gig', { icon: 'plus', rank: 'main', cls: 'cta' }),
      }),
    states: {
      'post a gig': () =>
        shell({
          fam: 'ev', on: 'Suppliers', title: 'Suppliers', pin: sel('My list · Manpower'), list: '',
          overlay: sheet({
            title: 'Day-of crew · paid direct',
            body: `${lab('Gig label')}${inp('8-person setup crew · 6 AM call')}
${lab('Cash amount (₱)')}${inp('Amount you will pay the crew')}${q('You pay this directly to the crew on the day. Setnayan never touches the money.')}
${lab('Notes (optional)')}${inp('Venue, call time, parking, what to bring...', { tall: 84 })}`,
            footer: `${btn('Post gig', { rank: 'main', cls: 'cta' })}${btn('Cancel')}`,
          }),
        }),
      'a gig, opened': () =>
        shell({
          fam: 'ev', on: 'Suppliers', title: 'Suppliers', pin: sel('My list · Manpower'), list: '',
          overlay: sheet({
            title: 'Teardown crew · 11 PM',
            auto: true,
            body: `<div class="card pad">${kv('Status', st('Crew assigned', 'ok'))}${kv('Cash, paid directly to crew', peso('manpower_gigs.cash_amount_php_centavos'))}${kv('Accepted by', 'Lira Catering')}${kv('Accepted', 'Dec 1, 8:00 AM')}</div>
${lab('Reason')}${inp('Why are you cancelling?')}`,
            footer: btn('Cancel gig', { cls: 'dngr cta' }),
          }),
        }),
    },
    kept: [
      'Title "Manpower"; the main button "Post a manpower gig" opens the form (Gig label · Cash amount (₱) · Notes (optional) · "Post gig" · Cancel)',
      '"Setnayan note": the cash goes straight from the host to the crew; the rest behind the info mark',
      'Three groups: Open for suppliers · Crew assigned · Wrapped; each gig shows its label, the cash "paid directly to crew", who accepted and when, notes and any cancellation reason',
      'An open or assigned gig can be cancelled with a typed Reason ("Cancel gig")',
      'Empty lines: "No open gigs. Post one above to start." · "No crews are confirmed yet." · "Past gigs will appear here after the event."; a refused read says "We couldn’t load your posted gigs."',
    ],
    removed: [
      '"Back to event home" link: the view sits in the Suppliers tab',
      'The status word on rows whose group title already says it',
      'The Reason box and "Cancel gig" moved from every row into the gig’s own sheet',
    ],
    sources: ['apps/web/app/dashboard/[eventId]/manpower/page.tsx', 'apps/web/app/dashboard/[eventId]/manpower/_components/post-gig-drawer.tsx'],
    questions: [
      'The site map marks Manpower as held; this draws it as a view in Suppliers. Is that where it goes?',
      'The host types the cash amount here. Is this the one place a host may type money?',
    ],
  },

  // ── 5 ──
  {
    url: '/dashboard/[eventId]/orders',
    name: 'Orders',
    frame: () =>
      hubHome({
        overlay: sheet({
          title: 'Orders',
          body: `<div class="card rows">${row({ t: 'Event Pro', s: 'Your plan on this event', e: st('Active', 'ok') })}${orderBlock('Live Watch', 'Awaiting payment', 'warn')}${orderBlock('Save-the-Date Video', 'Paid', 'ok')}</div>`,
          footer: btn('New order', { icon: 'plus', rank: 'main', cls: 'cta' }),
        }),
      }),
    states: {
      empty: () =>
        hubHome({ overlay: sheet({ title: 'Orders', body: `<div class="empty"><h3>No orders yet.</h3><p class="q">Use New order to request a custom quote.</p></div>`, footer: btn('New order', { icon: 'plus', rank: 'main', cls: 'cta' }) }) }),
    },
    kept: [
      'Title "Orders" and the main button "New order" (hidden in the store app, where rows also stop being links)',
      'A plan held without an order shows first: plan name · "Your plan on this event" · Active',
      'One row per order: description, order ID · reference, the total "incl. VAT" and its status (Draft · Submitted · Awaiting payment · Paid · Fulfilled · Lapsed · Cancelled · Refunded); the row opens the order',
      'Empty: "No orders yet." The lines after a save ("Order created…", "Order cancelled.") stay as a toast',
    ],
    removed: ['The page’s own back button: the sheet closes back to Hub › Tools'],
    sources: ['apps/web/app/dashboard/[eventId]/orders/page.tsx', 'apps/web/lib/orders.ts'],
    questions: ['The shipped page has no failed-read state for orders. Add one in the build?'],
  },

  // ── 6 ──
  {
    url: '/dashboard/[eventId]/pabuya',
    name: 'E-Gifts',
    h: 880,
    frame: () =>
      hubHome({
        overlay: sheet({
          title: 'E-Gifts',
          body: `<div class="card rows">${frow('Your own words', ans('With love, a gift toward our first home…'))}${frow('Start from', sel('Your own'))}</div>
${q(`${slot('n', 'PABUYA_MESSAGE_MAX − length')} characters left`)}
<div style="display:flex;gap:8px;align-items:flex-start">${ic('shield-check', 16)}<p class="q" style="flex:1"><b>Guests send directly to your account — Setnayan never holds your money.</b> We only display the handles and QR codes you add here.</p></div>
<div class="card rows">${block(`<div style="display:flex;gap:12px;align-items:center"><div style="flex:1;min-width:0"><b>GCash</b><div class="q">Carmina Reyes · ${slot('number', 'event_egift_methods.handle')}</div><div class="q">QR code attached</div></div>${qrBox(48)}</div>
${line(btn('Edit', { icon: 'pencil', rank: 'link' }), btn('Hide', { icon: 'eye-off', rank: 'link' }), ib('arrow-up'), ib('arrow-down'), SP, btn('Remove', { rank: 'link', cls: 'dngr' }))}`)}${block(`<div><b>Bank transfer</b> ${st('Hidden')}<div class="q">Paolo Santos · ${slot('account', 'event_egift_methods.handle')}</div></div>
${line(btn('Edit', { icon: 'pencil', rank: 'link' }), btn('Show', { icon: 'eye', rank: 'link' }), ib('arrow-up'), ib('arrow-down'), SP, btn('Remove', { rank: 'link', cls: 'dngr' }))}`)}</div>
${rows(row({ t: 'Guest preview', s: 'This is what guests see on your event page.', e: 'Open', chev: true }))}`,
          footer: btn('Add an E-Gift method', { icon: 'plus', rank: 'main', cls: 'cta' }),
        }),
      }),
    states: {
      'add a method': () =>
        hubHome({
          overlay: sheet({
            title: 'Add an E-Gift method',
            body: `<div class="card rows">${frow('Payment method', sel('GCash'), 'Scan-to-send from any GCash app.')}</div>
${lab('Label (shown to guests)')}${inp('GCash', { filled: true })}
${lab('Account name (optional)')}${inp('The name on the account')}
${lab('GCash number (optional)')}${inp('GCash number')}
${lab('QR code image (optional)')}${drop('Upload', 'The QR from your GCash / Maya / bank app so guests can scan to send.')}
${lab('Note for this account (optional)')}${inp('')}`,
            footer: `${btn('Add method', { rank: 'main', cls: 'cta' })}${btn('Cancel')}`,
          }),
        }),
      'failed read': () => hubHome({ overlay: sheet({ title: 'E-Gifts', body: failed('your E-Gift methods') }) }),
    },
    kept: [
      'Title by event type in code: "The digital money dance" (wedding) · "Gifts of sympathy" (wake) · "E-Gifts" (others); drawn as E-Gifts',
      '"Your own words" with "Start from" templates and the characters-left count',
      'Trust line: guests send directly to the host’s account',
      'Each method: label, kind (GCash · Maya · Bank transfer · PayPal · Other), account name, handle, "QR code attached", Hidden; Edit · Hide/Show · move up/down · Remove (asks first)',
      'Add form: Payment method · Label (shown to guests) · Account name · handle · QR code image · Note for this account; "Add method" / "Save changes" · Cancel',
      'Guest preview with "Open"; its line changes by state (not switched on yet · could not check · private · live)',
      'Empty: "No e-gift methods yet. Add your first account so guests can send you a gift."',
    ],
    removed: [
      'The word "Pabuya" in the tab title and over the guest preview: it is E-Gifts everywhere',
      'The five payment-method chips became one dropdown',
      'The side-by-side live preview became one "Guest preview" row that opens it',
    ],
    sources: ['apps/web/app/dashboard/[eventId]/pabuya/page.tsx', 'apps/web/app/dashboard/[eventId]/pabuya/_components/pabuya-manager.tsx', 'apps/web/app/dashboard/[eventId]/pabuya/_components/pabuya-message-editor.tsx', 'apps/web/app/_components/pabuya/pabuya-card-list.tsx', 'apps/web/lib/egift-kinds.ts'],
    questions: [
      'A wedding’s page is titled "The digital money dance". Use "E-Gifts" as the one title for every event type?',
      'The guest gift page is behind a switch (isPabuyaPublicRouteEnabled). Is it on for good, so the "not switched on yet" line can go?',
    ],
  },

  // ── 7 ──
  {
    url: '/dashboard/[eventId]/invitation',
    name: 'Invitations',
    h: 900,
    frame: () => hubHome({ overlay: rise({ title: `Invitations<small>${slot('n', 'guests')} guests · QRs &amp; print sheet</small>`, back: true, body: invitationBody() }) }),
    states: {
      'send to a guest': () =>
        hubHome({
          overlay:
            rise({ title: 'Invitations', back: true, body: '' }) +
            over(sheet({
              title: 'Send to Miguel Santos',
              body: `${q('Edit freely, copy, then paste into Viber, Messenger or email. Setnayan doesn’t send it for you — you press send.')}
${inp('Hi Miguel! We would love to have you with us on March 13, 2027. Your own invitation: setnayan.com/carmina-and-paolo/…', { filled: true, tall: 150 })}
${q('The link in this message is Miguel Santos’s alone — it opens their invitation and carries their QR for the day. Don’t paste the same one to everybody.')}`,
              footer: `${btn('Mark sent', { icon: 'send', rank: 'main', cls: 'cta' })}${btn('Copy to clipboard', { icon: 'copy' })}`,
            })),
        }),
      'failed read': () => hubHome({ overlay: rise({ title: 'Invitations', back: true, body: failed('your guest list') }) }),
    },
    kept: [
      'Title "n guests · QRs & print sheet"; "Print sheet (A4)" and "Tag list (n)"',
      '"Your Event Hub": the address, "Preview as guest", and the address box with "Save address"',
      '"n of n have no email." with "Add emails"; "n of n marked as handed out — n still to go."',
      'One block per guest: their QR, name (opens the guest), role, RSVP; Send / Sent · Re-issue · Download PNG · Copy link',
      'Send sheet: "Send to {guest}", the editable message, "Copy to clipboard", "Mark sent" / "Not sent yet"',
      'Re-issue asks first ("Replace {guest}’s QR?", type ROTATE, "Replace QR") and shows "rotated {date}"',
    ],
    removed: [
      'The second logo editor (Logo text · Color · Save logo): one row now points to Logo Maker',
      'The desktop table’s "Personal URL" column on a phone (Copy link stays)',
    ],
    sources: ['apps/web/app/dashboard/[eventId]/invitation/page.tsx', 'apps/web/app/dashboard/[eventId]/invitation/_components/guest-invite-modal.tsx', 'apps/web/app/dashboard/[eventId]/invitation/_components/reissue-qr-button.tsx', 'apps/web/app/dashboard/[eventId]/invitation/_components/slug-field.tsx', 'apps/web/lib/invitation-reach.ts'],
    questions: [
      'The Event Hub address can also be changed in the Hub itself. Keep the address box on Invitations too?',
      'Invitations lists every guest with Send. Should this live in the Guests tab instead of Hub?',
    ],
  },

  // ── 8 ──
  {
    url: '/dashboard/[eventId]/studio/save-the-date',
    name: 'Save the Date',
    h: 1060,
    frame: () =>
      hubHome({
        overlay: rise({
          title: 'Save the Date',
          back: true,
          body: `<div class="ph" style="height:190px;display:grid;place-items:center"><span class="pl">Live preview</span><b>Carmina &amp; Paolo</b></div>
${line(sel('Phone'), btn('Replay', { icon: 'rotate-ccw' }), SP, sel('Step 2 · Content'))}
<div><div class="h3">What your film shows</div>${q('Your film fills from your event. Edit here to set film-specific text — your event stays unchanged.')}</div>
<div class="card rows">${frow('Wedding date', ans('March 13, 2027'))}${frow('Ceremony venue', ans('San Agustin Church'))}${frow('Reception venue', ans('Casa Blanca'))}${frow('City or area', ans('Intramuros, Manila'))}${frow('A line from your story', ans('Add'))}</div>
${line(btn('Autofill from my event details', { icon: 'wand-sparkles' }))}
${rows(
            row({ t: 'Save-the-Date views', s: `${slot('n', 'event_std_views')} total · ${slot('n')} last 7 days · ${slot('n')} today` }),
            row({ t: 'Cinematic opening', s: 'Part of Event Pro', e: ic('lock', 18), chev: true }),
            row({ t: 'Your Event Hub is private', s: 'Launch now, or schedule for later', chev: true }),
            row({ t: 'Make your wax seal', chev: true }),
          )}`,
          footer: btn('Render my Save the Date', { rank: 'main', cls: 'cta' }),
        }),
      }),
    kept: [
      'Title "Save the Date" and the live preview with its device choice and "Replay"',
      'The five steps, one at a time: Step 1 · Readability (Auto · Lighten · Darken), Font, Accent colour · Step 2 · Content · Step 3 · Video / Photos · Step 4 · Music ("Play music in your film", "Your song") · Step 5 · How your page opens',
      'Step 2 fields: Wedding date (picked, never typed) · Ceremony venue · Reception venue · City or area · A line from your story · Your names; "Autofill from my event details"',
      'Save-the-Date views: total · last 7 days · today; a failed count says so, never zero',
      'The cinematic opening: unlocked line, or its own price with "Unlock the openings", or "part of Event Pro" with "Unlock Event Pro"',
      'Launch: "Your Event Hub is private" → "Launch now" / "Schedule for later" / "Cancel schedule"; "Make your wax seal"; the Feature-us card once launched',
      'Main button "Render my Save the Date"; then "Saved. Your film is live at full quality." with "View your page"',
    ],
    removed: [
      'The steps were one long scroll; they are one step dropdown under the preview (same five steps)',
      'The three view numbers were three big figures; they are one row',
      '"Back to add-ons" became the tool’s back to Hub',
    ],
    sources: ['apps/web/app/dashboard/[eventId]/studio/save-the-date/page.tsx', 'apps/web/app/dashboard/[eventId]/studio/save-the-date/_components/StdBuilderClient.tsx', 'apps/web/app/dashboard/[eventId]/studio/save-the-date/_components/launch-std-button.tsx', 'apps/web/app/dashboard/[eventId]/_components/std-media-picker.tsx', 'apps/web/lib/add-ons-catalog.ts'],
    questions: [
      'The Event Hub Maker already has a Save the Date stage. Should this page fold into it instead of staying a separate tool?',
      'The page names two plans for the opening (its own price, or Event Pro). Which one is the door today?',
    ],
  },

  // ── 9 ──
  {
    url: '/dashboard/[eventId]/website/living-hero',
    name: 'Living hero',
    frame: () =>
      hubHome({
        overlay: rise({
          title: 'Living hero',
          back: true,
          body: `<div>${q(slot('storage used of the event’s allowance', 'makerMediaMeterState · events.couple_media_bytes'))}<div class="prog" style="margin-top:6px"><i style="width:34%"></i></div></div>
${lab('Your hero now')}
<div class="ph photo" style="height:190px"><span class="pl">Hero photo</span></div>
${q('A still photo is set.')}
${drop('Choose a video', `We’ll use up to ${slot('n', 'MAX_CLIP_SECONDS')} seconds of it. Everything happens on your device — nothing uploads until you save.`)}`,
        }),
      }),
    states: {
      'a video, picked': () =>
        hubHome({
          overlay: rise({
            title: 'Living hero',
            back: true,
            body: `<div class="ph" style="height:190px"><span class="pl">Your video</span></div>
<div class="card rows">${frow(`Start of your ${slot('n', 'clip window')}s`, ans('0:04'))}${frow('Freeze frame (your photo)', ans('0:06'), 'This frame is your printed photo, the poster, and what shows on slow connections.')}</div>`,
            footer: `${btn('Make it move', { rank: 'main', cls: 'cta' })}${line(btn('Use a photo instead'), btn('Cancel'))}`,
          }),
        }),
      'not in the plan': () =>
        hubHome({
          overlay: rise({
            title: 'Living hero',
            back: true,
            body: `<div class="card pad" style="display:flex;flex-direction:column;gap:10px"><div class="rowf">${ic('lock', 18)}${lab(`Part of ${slot('plan name', 'platform_retail_catalog_v2 · hubPartPrices')}`)}</div><div class="h2">Living hero</div>${q('Turn a few seconds of your own video into a gentle, looping hero at the top of your Event Hub.')}${btn(`Unlock ${slot('plan name', 'platform_retail_catalog_v2')}`, { rank: 'main', cls: 'cta' })}${q('One unlock covers every premium touch across your Event Hub — and removes the “Powered by Setnayan” footer.')}</div>`,
          }),
        }),
    },
    kept: [
      'Title "Living hero" and the storage meter for the event’s media allowance',
      '"Your hero now" with its line ("A still photo is set." / "A living hero is set. Pick a new clip to replace it.")',
      '"Choose a video"; then the start slider, the freeze-frame slider, "Make it move" · "Use a photo instead" · Cancel',
      'After baking: "Your living hero" preview, "Save as my hero" · "Start over"; then "Saved." with "Change it again"; a failure with "Try again"',
      'Without the plan: one lock card with the plan’s name from the catalogue and one "Unlock" button',
    ],
    removed: ['"Back to hero photo" became the tool’s back', 'The lock card’s second plan name ("It’s part of Event Pro."): the card names one plan, read from the catalogue'],
    sources: ['apps/web/app/dashboard/[eventId]/website/living-hero/page.tsx', 'apps/web/app/dashboard/[eventId]/website/living-hero/_components/living-hero-studio.tsx', 'apps/web/app/dashboard/[eventId]/website/_components/website-pro-lock.tsx', 'apps/web/app/_components/maker-media-meter.tsx'],
    questions: [
      'The lock card says "Part of {plan from the catalogue}" but its line says "part of Event Pro". Is the plan Event Plus?',
      'The lock card shows no price today. Add the catalogue price to it, as the house lock asks?',
      'Should the back go to the Hub’s hero photo, as today, or straight to Hub?',
    ],
  },

  // ── 10 ──
  {
    url: '/dashboard/[eventId]/studio/panood/setup',
    name: 'Live Watch setup',
    h: 1060,
    frame: () =>
      hubHome({
        overlay: rise({
          title: 'Live Watch setup<small>Broadcast your wedding live</small>',
          back: true,
          body: `<div class="card rows">${block(`<b>Connect your YouTube channel</b>${q('One permission, one-time consent. Your broadcast goes live on this channel.')}${line(btn('Connect YouTube', { icon: 'external-link' }))}`)}${block(`<b>Go live</b>${q('One tap creates the live broadcast on your YouTube channel and puts the watch player on your event page.')}`)}${block(`<b>YouTube watch URL</b>${q('Start your broadcast on YouTube, then paste its link.')}${inp('youtube.com/watch?v=…')}${line(btn('Save watch link'))}`)}${block(`<b>Check the venue’s connection</b>${q('Not checked yet.')}${line(btn('Check the venue', { icon: 'wifi' }))}`)}</div>
${lab('Your Live Watch broadcast')}
<div class="card pad">${kv('Where it plays', 'Your event page')}${kv('Coverage', 'No day limit')}${kv('Viewers', 'Unlimited')}${kv('Auto-archive', 'Unlisted on your own channel')}</div>
${rows(
            row({ t: 'The multi-camera control room', s: 'Paid upgrade · Open the control room', chev: true }),
            row({ t: 'Animated logo', s: 'Make it look like a film', eb: peso('platform_retail_catalog_v2 · Logo &amp; QR part') }),
          )}`,
          footer: btn('Go live', { icon: 'radio', rank: 'main', cls: 'cta' }),
        }),
      }),
    states: {
      'broadcast ready': () =>
        hubHome({
          overlay: rise({
            title: 'Live Watch setup',
            back: true,
            body: `<div class="h2">Your broadcast is ready</div>${q('Broadcast created on your channel. Point OBS (or any RTMP encoder) at the server and stream key below, then press “Start Streaming” there.')}
<div class="card rows">${frow('RTMP server', btn('Copy', { icon: 'copy' }), slot('server', 'panood_broadcasts.ingestion_url'))}${frow('Stream key', btn('Copy', { icon: 'copy' }), slot('key', 'getActivePanoodStreamKey'))}${frow('Watch URL', btn('Copy', { icon: 'copy' }), slot('link', 'youtube.com/watch?v=…'))}</div>
${q('<b>Press “Start Recording” too.</b> OBS saves a full-quality copy to your own computer while it streams.')}`,
            footer: btn('End broadcast', { rank: 'main', cls: 'dngr cta' }),
          }),
        }),
      'failed read': () => hubHome({ overlay: rise({ title: 'Live Watch setup', back: true, body: failed('whether you are live right now') }) }),
    },
    kept: [
      'Title "Broadcast your wedding live" (tab title "Live Watch setup")',
      'Connect your YouTube channel: "Connect YouTube", or the connected channel with Disconnect, or "We couldn’t check"; the permission and "How we handle Google data" notes',
      'Go live: one tap creates the broadcast; then "Your broadcast is ready" with RTMP server, stream key, watch URL (Copy) and "End broadcast"',
      'Recordings of past broadcasts, when there are any',
      '"Your Live Watch broadcast" facts and the door to the multi-camera control room (paid upgrade)',
      'YouTube watch URL (and the Facebook watch link) with "Save watch link"',
      '"Check the venue’s connection" with the last result and "Check the venue" / "Check again"',
    ],
    removed: [
      '"End-to-end latency ~10 seconds": a speed claim',
      '"Cast to projector · Coming with the rollout", "Broadcast Style Pack" and "AI Edited Highlight" cards ("Coming with rollout"): not live, so not shown',
      '"Coming soon — admin setup pending" placeholder for Connect: say the plain state instead',
      'The word "Monogram" on the animated add-on: drawn as "Animated logo"',
    ],
    sources: ['apps/web/app/dashboard/[eventId]/studio/panood/setup/page.tsx', 'apps/web/app/dashboard/[eventId]/studio/panood/setup/go-live-card.tsx', 'apps/web/app/dashboard/[eventId]/studio/panood/setup/venue-check/_components/venue-check-card.tsx', 'apps/web/app/dashboard/[eventId]/studio/panood/page.tsx'],
    questions: [
      'This page is only reached while the Live Watch switch (liveStudioRoamEnabled) is off. Is the switch on for good, so this page can retire?',
      'May the three not-yet-live items (Cast to projector, Broadcast Style Pack, AI Edited Highlight) leave the page?',
      'The add-on is named "Animated Monogram" in code. Is "Animated logo" the word?',
    ],
  },

  // ── 11 ──
  {
    url: '/dashboard/[eventId]/studio/panood/setup/venue-check',
    name: 'Venue connection check',
    frame: () =>
      hubHome({
        overlay: rise({
          title: 'Venue connection check',
          back: true,
          body: `<div class="h2" style="margin-top:8px">Check the venue connection</div>
${q('Do this at the venue, where the stream will go out from, on the Wi-Fi or mobile data you’ll use on the day.')}
<div class="card pad">${kv('Takes about', `${slot('n', 'PROBE_RUN_MS')} seconds`)}${kv('Uses up to', `${slot('n MB', 'PROBE_MAX_BYTES')} of data`)}${kv('The stream needs', `${slot('n Mbps', 'STREAM_FULL_BPS')} of steady upload`)}</div>
<div class="card rows">${frow('Where are you?', ans('Add'), 'Optional. Saved with the result.')}</div>
${lab('Last check')}${q('Not checked yet.')}`,
          footer: btn('Start the check', { icon: 'play', rank: 'main', cls: 'cta' }),
        }),
      }),
    states: {
      checking: () =>
        hubHome({
          overlay: rise({
            title: 'Venue connection check',
            back: true,
            body: `<div class="h2" style="margin-top:8px">Checking…</div>${q('Keep this screen open and the phone where it is.')}
<div class="prog"><i style="width:45%"></i></div>
<p>Upload right now: ${slot('n Mbps', 'live probe')}</p>
${line(btn('Stop', { icon: 'square' }))}`,
          }),
        }),
      result: () =>
        hubHome({
          overlay: rise({
            title: 'Venue connection check',
            back: true,
            body: `<div class="card pad" style="display:flex;flex-direction:column;gap:8px;margin-top:8px"><div class="rowf">${st('', 'ok')}<span class="h2">Good to stream</span></div><div>${slot('n Mbps', 'judgement.averageBps', true)}<div class="q">upload · the stream needs ${slot('n', 'STREAM_FULL_BPS')}</div></div><p>This spot kept up with the full-quality stream the whole time.</p></div>
<div class="card pad">${kv('Slowest second', slot('n Mbps', 'judgement.slowestBps'))}${kv('Delay', slot('n ms', 'delayMs'))}</div>
${q('Checked on Dec 6, 2026 · Garden pavilion: OK. Saved to Live Watch setup.')}`,
            footer: `${btn('Back to setup', { icon: 'arrow-left', rank: 'main', cls: 'cta' })}${btn('Check again', { icon: 'rotate-ccw' })}`,
          }),
        }),
    },
    kept: [
      'Title "Venue connection check"; "Check the venue connection" with what it takes (time, data, the upload the stream needs)',
      '"Where are you?" (optional place name); main button "Start the check" ("Try again" after an error)',
      'While it runs: "Checking…", the progress bar, "Upload right now", "Stop"; then "Saving the result…"',
      'Result: "Good to stream" / "Streams, at lower quality" / "Not enough for a live stream", the upload figure, Slowest second, Delay, "Saved to Live Watch setup.", "Back to setup" · "Check again"',
      '"Last check" line; a failed load says "Couldn’t load this event just now. Nothing was changed." with "Try again"',
    ],
    removed: ['"Back to Live Watch setup" link became the tool’s back'],
    sources: ['apps/web/app/dashboard/[eventId]/studio/panood/setup/venue-check/page.tsx', 'apps/web/app/dashboard/[eventId]/studio/panood/setup/venue-check/_components/venue-check-runner.tsx', 'apps/web/app/dashboard/[eventId]/studio/panood/setup/venue-check/_components/venue-check-status.tsx', 'apps/web/lib/venue-check.ts'],
    questions: ['If Live Watch setup retires, should the venue check open from the Live Watch controller’s Setup instead?'],
  },

  // ── 12 ──
  {
    url: '/dashboard/[eventId]/studio/live-studio-control',
    name: 'Live Watch',
    h: 940,
    frame: () =>
      hubHome({
        overlay: sheet({
          title: 'Live Watch',
          body: `<div class="card pad" style="display:flex;flex-direction:column;gap:8px"><div class="rowf">${ic('lock', 18)}${lab('Per event')}</div><div class="h2">Stream it live — your way.</div>${q('Give the people you love a front-row seat from anywhere.')}
${lab('What you’ll have')}
<div style="font-size:13px;display:flex;flex-direction:column;gap:4px"><span>One directed Main Stage you cut between cameras with a tap</span><span>Multiple cameras — one per angle, room, or venue</span><span>Guests can pick their own view and switch live</span><span>Cameras join as phones via the event QR — no install, no per-camera fee</span><span>Plays right on your event page, in your colors</span></div>
${kv('Live Watch', `${peso('platform_retail_catalog_v2 · LIVE_STUDIO')} per event`)}</div>
${rows(
            row({ t: 'Your YouTube channel', s: 'Your channel', e: btn('Connect YouTube') }),
            row({ t: 'Have Setnayan run the channel', s: `Optional · ${peso('platform_retail_catalog_v2 · hosted channel')}`, chev: true }),
          )}`,
          footer: `${btn('Add Live Watch', { icon: 'plus', rank: 'main', cls: 'cta' })}${btn('Go live with one camera — included', { after: 'arrow-right' })}`,
        }),
      }),
    states: {
      owned: () =>
        hubHome({
          overlay: sheet({
            title: 'Live Watch',
            auto: true,
            body: `${rows(
              row({ t: 'Your YouTube channel', s: 'Carmina &amp; Paolo', e: btn('Disconnect', { rank: 'link' }) }),
              row({ t: 'Have Setnayan run the channel', s: `Optional · ${peso('platform_retail_catalog_v2 · hosted channel')}`, chev: true }),
            )}`,
            footer: btn('Open controller', { rank: 'main', cls: 'cta' }),
          }),
        }),
      'plan not read': () =>
        hubHome({
          overlay: sheet({
            title: 'Live Watch',
            auto: true,
            body: `<div class="card pad" style="display:flex;flex-direction:column;gap:10px"><div>${readFailed('We couldn’t check your plan, try again.')}</div>${line(btn('Try again', { icon: 'rotate-cw' }))}</div>`,
            footer: btn('Go live with one camera — included', { after: 'arrow-right' }),
          }),
        }),
    },
    kept: [
      'Title "Live Watch", "Stream it live — your way." and the "What you’ll have" list',
      'The price read from the catalogue, "per event"; main button "Add Live Watch" (opens Event services with Live Watch ticked); "Open controller" once owned',
      '"Go live with one camera — included" is always offered beside it',
      'A plan that could not be checked says so with "Try again" and offers no buy button',
      '"Your YouTube channel": Connect YouTube, or the connected channel with Disconnect, or "Not available yet"',
      '"Have Setnayan run the channel" (optional add-on), shown only while it is on sale or owned',
      'The buy sheet’s four notices and the "I already have a YouTube account ready for live streaming" tick stay in the pay step',
    ],
    removed: [
      'The four figure tiles (Rating · Purchased · Cameras · Pricing): the price stays in the lock card',
      '"Just launched · early access", "Web V1" and the "Build state" line',
      'The long description and "What’s not included" list: one lock card instead',
      '"Back to add-ons": the sheet closes back to Hub › Tools',
    ],
    sources: ['apps/web/app/dashboard/[eventId]/studio/live-studio-control/page.tsx', 'apps/web/lib/plan-unread.ts'],
    questions: [
      'The page 404s unless the Live Watch switch (liveStudioRoamEnabled) is on. Is it on for every event now?',
      'May the Rating and Purchased figures leave this page?',
      'The "What’s not included" list is dropped here. Does any of its lines need to stay before a host pays?',
    ],
  },

  // ── 13 ──
  {
    url: '/dashboard/[eventId]/studio/panood/cameras',
    name: 'Camera operators',
    frame: () =>
      hubHome({
        overlay: rise({
          title: 'Camera operators',
          back: true,
          body: `${line(q(`${slot('n', 'claimed seats')} of ${slot('n', 'panood camera seats')} connected`), SP, btn('Print the QR sheet', { icon: 'printer' }))}
<div class="card">${block(`<b>Venue displays</b>${q('Any TV, projector or LED wall with a browser can show your livestream.')}${line(btn('Open Venue screens', { rank: 'link' }))}`)}</div>
<div class="card rows">${block(`<div style="display:flex;justify-content:space-between;align-items:center"><b>Camera 1</b>${st('Connected', 'ok')}</div>${q('Someone has this camera and it’s bound to their phone.')}${line(btn('Reissue to someone else', { icon: 'refresh-cw' }))}`)}${block(`<div style="display:flex;justify-content:space-between;align-items:center"><b>Camera 2</b>${st('Open')}</div><div style="display:flex;gap:12px;align-items:center">${qrBox(72)}<div style="flex:1;min-width:0">${lab('Camera link')}${q('Send this to the person holding this camera.')}${line(btn('Copy', { icon: 'copy' }))}</div></div>`)}</div>`,
        }),
      }),
    states: {
      empty: () =>
        hubHome({
          overlay: rise({
            title: 'Camera operators',
            back: true,
            body: `<div class="empty"><h3>No cameras yet.</h3><p class="q">Open the control room once and your camera seats are made for you — then each one gets a link you can hand to whoever is holding the phone.</p>${btn('Open the control room', { icon: 'video', rank: 'main' })}</div>`,
          }),
        }),
      'failed read': () => hubHome({ overlay: rise({ title: 'Camera operators', back: true, body: failed('your camera seats') }) }),
    },
    kept: [
      'Title "Camera operators"; "n of n connected" and "Print the QR sheet"',
      '"Venue displays" with "Open Venue screens" (opens the controller’s Setup at Venue screens)',
      'Each camera: Connected (bound to a phone, "Reissue to someone else", which asks first) or Open (its QR and "Camera link" to copy)',
      'Empty: "No cameras yet." with "Open the control room"; a plan that could not be checked says so with "Try again"; a refused read says "We couldn’t load your camera seats."',
    ],
    removed: ['"Back to the control room" link became the tool’s back', 'The word "monogram" in the Venue displays line'],
    sources: ['apps/web/app/dashboard/[eventId]/studio/panood/cameras/page.tsx', 'apps/web/app/dashboard/[eventId]/studio/panood/cameras/reissue-button.tsx'],
    questions: [
      'The Live Watch controller’s Setup already manages channels and join QRs. Can this older camera-seat page retire?',
      '"Print the QR sheet" here opens the join-cards print, which is built from the controller’s channels, not these seats. Is that the intended sheet?',
    ],
  },

  // ── 14 ──
  {
    url: '/panood/control/[eventId]',
    name: 'Live Watch controller',
    frame: () => hubHome({ overlay: controlRise(false) }),
    states: {
      'on air': () => hubHome({ overlay: controlRise(true) }),
      setup: () =>
        hubHome({
          overlay:
            controlRise(false) +
            over(sheet({
              title: 'Setup',
              body: rows(
                row({ t: 'Your YouTube channel', s: 'Connect', e: btn('Connect YouTube') }),
                row({ t: 'Where to send your video', s: 'Encoder · RTMP server, stream key, watch URL', chev: true }),
                row({ t: 'Manage your channels', s: 'Cameras · join QR, rename, default', chev: true }),
                row({ t: `Print ${slot('n', 'printable join cards')} join cards`, e: ic('printer', 18) }),
                row({ t: 'What sits on the broadcast', s: 'Overlays · logo corner, lower third, Event QR', chev: true }),
                row({ t: 'Screens in the room', s: 'Venue screens', chev: true }),
                row({ t: 'Highlight moments', s: 'Moments', chev: true }),
                row({ t: 'How guests watch', s: 'Watch link', e: btn('Save watch link') }),
                row({ t: 'Add your other videos', s: 'Films of your day', chev: true }),
              ),
            })),
        }),
    },
    kept: [
      'Its own full screen: Exit, the event name, and "On air" / "Off air" / "Not checked"',
      'Channel 1, the controlled screen, with "Nothing on Channel 1 yet — tap a camera below"; a tap on a camera puts it on Channel 1; "Clear Channel 1"',
      '"Go live" / "End broadcast"; "Moment" while on air; "We’re on air" / "We’re off air" for a stream started by hand',
      'Guest-pick switch ("Everyone sees your cut" / "Guests choose their view")',
      'Channel 1 overlays: logo · Lower third · Event QR; "Setup" opens the sheet',
      '"Camera channels · n of n" tiles (the free one is "Free · always on Channel 1"; the rest say "Unlock to broadcast" until bought), "Add camera", rename a channel',
      'Setup sheet: Your YouTube channel · Where to send your video · Manage your channels (join QR, default, "Add channel", "Print n join cards") · What sits on the broadcast · Screens in the room · Highlight moments · How guests watch ("Save watch link") · Add your other videos',
      'Notices stay as toasts ("Camera channel added.", "Now on Channel 1.", "Watch link saved…"); "Couldn’t check whether you’re on air. Reload before you go live or end."',
    ],
    removed: ['The overlay button’s word "Monogram": drawn as "Logo"'],
    sources: ['apps/web/app/panood/control/[eventId]/page.tsx', 'apps/web/app/panood/control/[eventId]/transport-row.tsx', 'apps/web/app/panood/control/[eventId]/_components/setup-sheet.tsx', 'apps/web/app/panood/control/[eventId]/_components/venue-screens-section.tsx', 'apps/web/lib/live-studio-control.ts'],
    questions: [
      'The overlay is labelled "Monogram" in code. Is "Logo" the word on the controller?',
      'Live camera video depends on a streaming switch (panoodStreamingEnabled). Is it on, so the tiles show real pictures?',
    ],
  },

  // ── 15 ──
  {
    url: '/dashboard/[eventId]/invitation/print',
    name: 'Print sheet',
    frame: () =>
      shell({
        fam: 'ev', on: 'Hub', title: 'Print sheet', back: true, noNav: true,
        list: `${q('Press ⌘P (Mac) or Ctrl+P (Windows) to print. Set scale to 100% and margins to None for best results.')}
${paper(3, [guestCard('Mrs. Ana Reyes', 'Principal sponsor'), guestCard('Miguel Santos', 'Guest'), guestCard('Dr. Liza Cruz', 'Principal sponsor'), guestCard('Jose Ramos', 'Best man'), guestCard('Clara Lim', 'Maid of honor'), guestCard('Ben Tan', 'Guest')])}`,
      }),
    states: {
      empty: () =>
        shell({ fam: 'ev', on: 'Hub', title: 'Print sheet', back: true, noNav: true, list: `<div class="empty"><h3>No guests to print yet.</h3><p class="q">Add guests first — each one gets their own card with a QR here.</p>${btn('Open your guest list', { icon: 'users', rank: 'main' })}</div>` }),
      'failed read': () => shell({ fam: 'ev', on: 'Hub', title: 'Print sheet', back: true, noNav: true, list: failed('your guest list') }),
    },
    kept: [
      'Title "Print sheet"; the on-screen line on how to print (hidden on paper)',
      'An A4 sheet, three cards across: each guest’s QR, their formal printed name, their role, and the event name',
      'Empty: "No guests to print yet." with "Open your guest list"; a refused read says "We couldn’t load your guest list."',
    ],
    removed: [],
    sources: ['apps/web/app/dashboard/[eventId]/invitation/print/page.tsx'],
    questions: ['The page only tells the host to press ⌘P / Ctrl+P. Add one "Print" button, which a phone needs?'],
  },

  // ── 16 ──
  {
    url: '/dashboard/[eventId]/studio/panood/cameras/print',
    name: 'Print camera join cards',
    frame: () =>
      shell({
        fam: 'ev', on: 'Hub', title: 'Join cards', back: true, noNav: true,
        list: `${q('Press ⌘P (Mac) or Ctrl+P (Windows) to print or save as PDF. Hand each card to the person shooting that channel.')}
${line(btn('Back to the control room', { rank: 'link' }))}
<div class="card pad"><b>One channel has no card to print:</b>${q(`<b>CH 4 · Garden</b> — ${slot('why', 'buildCameraCards · waiting')}`)}</div>
${paper(2, [joinCard(2, 'Aisle', 'San Agustin Church'), joinCard(3, 'Dance floor', 'Casa Blanca')])}`,
      }),
    states: {
      empty: () =>
        shell({ fam: 'ev', on: 'Hub', title: 'Join cards', back: true, noNav: true, list: `<div class="empty"><h3>There are no join cards to print yet.</h3><p class="q">Open the control room and make a join QR for each channel you want someone to shoot.</p>${btn('Back to the control room', { rank: 'main' })}</div>` }),
      'failed read': () => shell({ fam: 'ev', on: 'Hub', title: 'Join cards', back: true, noNav: true, list: failed('your join cards') }),
    },
    kept: [
      'Tab title "Print camera join cards"; the on-screen line on how to print and who gets each card; "Back to the control room"',
      'A note naming each channel that has no card to print, and why',
      'An A4 sheet, two cards across: "Live Watch · CH n", the join QR, the channel name, its venue, the scan line, and the join link',
      'Empty: "There are no join cards to print yet."; a refused read says "We couldn’t load your join cards."',
    ],
    removed: [],
    sources: ['apps/web/app/dashboard/[eventId]/studio/panood/cameras/print/page.tsx', 'apps/web/lib/live-studio-camera-cards.ts'],
    questions: [
      'The page has no title on screen. Is "Join cards" the title?',
      'The page only tells the host to press ⌘P / Ctrl+P. Add one "Print" button, which a phone needs?',
    ],
  },
];
