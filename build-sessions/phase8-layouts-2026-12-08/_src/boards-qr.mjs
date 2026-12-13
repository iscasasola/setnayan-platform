// Board 7 · QR or share-link card. The layout is the SHIPPED QrCard (app/_components/qr-card.tsx).
// Two supplier screens use it today; the four host screens each hand-draw their own plate and buttons.
import { frame, strip, section, btn, ib, sel, st, row, rows, sk, slot, count, ic, empty, errorState, readFailed, sheet, toast } from './ht.mjs';
import { board8, shell, bare, phoneStates, wideStates, pair, one, nowFig, nowView, routes, li, code } from './lib8.mjs';
import { PIECES_CSS, qr, linkRow, noteLine } from './pieces8.mjs';

const CSS = `${PIECES_CSS}
.qc{display:flex;flex-direction:column;align-items:center;gap:10px;padding:20px 18px 18px;text-align:center}
.qc h2{font-size:17px;font-weight:700}
.qc .q{max-width:34ch}
.qc .eq{width:100%;margin-top:4px}
.qc .eq .btn{padding:0 8px}
.qc .used{position:relative}.qc .used .qr{opacity:.28}
.qc .stamp{position:absolute;inset:0;display:grid;place-items:center;font-weight:700;font-size:15px;color:var(--ink)}
.qa{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;border-top:1px solid var(--line);width:calc(100% + 36px);margin:6px -18px -18px}
.qa span{display:flex;align-items:center;justify-content:center;gap:6px;min-height:48px;font-size:13px;font-weight:600;color:var(--ink2)}
.qa span+span{border-left:1px solid var(--line)}
.qcols{display:flex;flex-direction:column;gap:12px}
.hold{position:absolute;inset:0;z-index:55;background:#fff;color:#2C2A29;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px}
.hold .x{position:absolute;right:12px;top:12px;color:#2C2A29}
.codebox{display:flex;align-items:center;gap:8px;min-height:52px;padding:0 6px 0 14px;border-radius:var(--r-sm);background:var(--tile);font:700 17px var(--f-mono);letter-spacing:.08em}
.codebox span.u{flex:1}
@container (min-width:600px){
  .qcols{flex-direction:row;align-items:flex-start}
  .qcols>.qleft{flex:0 0 360px}
  .qcols>.qright{flex:1;min-width:0;display:flex;flex-direction:column;gap:12px}
}
@container (min-width:1000px){.scroll.q2{max-width:920px}}
`;

function qrCard() {
  // The shared card. o: { title, line, note, main:'share'|'download'|'save', state, links }
  const qcard = (o = {}) => {
    const plate = o.state === 'making' ? qr(168, { ghost: true }) : o.state === 'used' ? `<span class="used">${qr(168)}<span class="stamp">${o.stamp || 'Used'}</span></span>` : qr(168);
    if (o.state === 'problem') return `<div class="card">${errorState({ broke: 'Couldn’t make the code', kept: 'Nothing was issued. Try again in a moment.' })}</div>`;
    const acts = o.main === 'save'
      ? `<div class="eq">${btn('Save QR', { icon: 'download', rank: 'main' })}</div>`
      : o.main === 'download'
        ? `<div class="eq">${btn('Download QR', { icon: 'download', rank: 'main' })}${btn('Share', { icon: 'share' })}${btn(o.copied ? 'Copied' : 'Copy link', { icon: o.copied ? 'check' : 'copy' })}</div>`
        : `<div class="eq">${btn('Share', { icon: 'share', rank: 'main' })}${btn(o.copied ? 'Copied' : 'Copy link', { icon: o.copied ? 'check' : 'copy' })}${btn('Download', { icon: 'download' })}</div>`;
    return `<div class="card qc">${plate}<h2>${o.state === 'making' ? sk(150, 16) : o.title}</h2>${o.line ? `<p class="q">${o.state === 'making' ? sk(200, 11) : o.line}</p>` : ''}${o.note ? `<p class="q">${o.note}</p>` : ''}${o.state === 'used' ? '' : acts}${o.nfc ? `<div class="qa"><span>${ic('nfc', 16)}Write to NFC</span></div>` : ''}</div>`;
  };

  // ───── host · Invite your guests ─────
  const inv = ({ card, right = '', overlay = '', toastHtml = '' }) => shell({
    fam: 'ev', on: 'Guests', title: 'Invite your guests', back: true,
    sub: 'One link for everyone. A guest opens it and gives their name — we find them on your list, or add them and ask you to confirm.',
    body: `<div class="scroll q2"><div class="qcols"><div class="qleft">${card}</div><div class="qright">${right}</div></div></div>`,
    overlay, toast: toastHtml,
  });
  const invRows = (o = {}) => `${rows(
    row({ lead: ic('send'), t: 'Send invites one by one', s: 'Each guest gets their own link and QR, from your phone.', chev: true }),
    o.ghost ? `<div class="row">${ic('user-check')}<div class="t" style="display:flex;flex-direction:column;gap:8px">${sk(190, 13)}</div></div>` : row({ lead: ic('user-check'), t: `${count('n', 'requests waiting')} requests waiting for you to confirm`, chev: true }),
    row({ lead: ic('message-circle'), t: 'For a group chat', s: 'A ready message with your link.', e: btn('Copy message', { icon: 'copy' }) }),
    row({ lead: ic('camera'), t: 'Event QR for your crew', s: 'For your photography + livestream crew', chev: true }),
  )}${o.noRegen ? '' : `<div class="rowf">${btn('Regenerate QR', { icon: 'refresh-cw', rank: 'link' })}<span class="q">Asks first. Old prints stop working.</span></div>`}`;
  const invFull = inv({ card: qcard({ title: 'Your invite link', line: slot('link', 'the event’s join link · one builder'), nfc: true }), right: invRows() });
  const invEmpty = inv({ card: `<div class="card">${empty({ fact: 'Your invite link isn’t ready yet', line: 'Try again in a moment — if it keeps not showing, your event may still be setting up.', action: 'Open your Event Hub settings', icon: 'settings' })}</div>`, right: rows(row({ lead: ic('send'), t: 'Send invites one by one', s: 'Each guest gets their own link and QR, from your phone.', chev: true })) });
  const invFailed = inv({ card: qcard({ state: 'problem' }), right: invRows({ noRegen: true }) });
  const invLoading = inv({ card: qcard({ state: 'making', title: '', line: ' ' }), right: invRows({ ghost: true, noRegen: true }) });
  const regen = inv({ card: qcard({ title: 'Your invite link', line: slot('link', 'the event’s join link'), nfc: true }), right: invRows(), overlay: sheet({ title: 'Regenerate your invite QR?', auto: true, close: false, place: 'cw', body: '<p>Printed QR codes or links you’ve already shared will stop working. Guests who already joined stay on your list.</p>', footer: `${btn('Regenerate', { icon: 'refresh-cw', rank: 'main', cls: 'cta dngr' })}${btn('Keep current', { cls: 'cta' })}` }) });
  const copied = inv({ card: qcard({ title: 'Your invite link', line: slot('link', 'the event’s join link'), nfc: true, copied: true }), right: invRows(), toastHtml: toast('Link copied') });
  const hold = `${inv({ card: qcard({ title: 'Your invite link', line: slot('link', 'the event’s join link') }), right: '' })}<div class="hold">${ib('x', 'x')}${qr(260)}<b style="font-size:15px;font-weight:500">Hold it up to the scanner</b></div>`;

  // ───── host · the crew's pairing code (not a link: Save only) ─────
  const crewPair = shell({
    fam: 'ev', on: 'Guests', title: 'For your photography + livestream crew', back: true,
    body: `<div class="scroll q2"><div class="qcols"><div class="qleft">${qcard({ title: 'Pairing code', line: 'Your supplier scans it from the Setnayan app, under Pair to event.', main: 'save' })}</div><div class="qright"><div class="card pad col-g"><div class="kv"><span>Last rotated</span><b>${slot('date', 'the pairing token row')}</b></div><div class="kv"><span>Token prefix</span><b>${slot('prefix', 'the pairing token row')}</b></div></div><div class="card pad col-g"><b class="h3">How suppliers use this</b>${[['1', 'Your supplier opens the Setnayan app on their capture device and taps Pair to event.'], ['2', 'They scan the QR.'], ['3', slot('step 3', 'as shipped on the page')]].map(([n, w]) => `<div class="note-l"><b>${n}.</b><span>${w}</span></div>`).join('')}</div><div class="rowf">${btn('Regenerate QR', { icon: 'refresh-cw', rank: 'link' })}<span class="q">Asks first (new).</span></div></div></div></div>`,
  });
  // ───── host · Papic · one code for everyone ─────
  const papicCrew = shell({
    fam: 'ev', on: 'Memories', title: 'One code for everyone', back: true,
    body: `<div class="scroll q2"><div class="qcols"><div class="qleft">${qcard({ title: 'Print it, or show it at the door', line: 'Anyone who scans it gets a camera and shoots from your shared credits', note: 'Anyone holding this code can shoot.' })}</div><div class="qright">${rows(row({ lead: ic('printer'), t: 'Print the poster', chev: true }), row({ lead: ic('refresh-cw'), t: 'Reset this code', s: 'It is your invite link. Reset it in Invite your guests.', chev: true }))}</div></div></div>`,
  });
  // ───── host · Refer (link only: the card with no plate) ─────
  const refer = (o = {}) => shell({
    fam: 'ev', on: 'Today', title: 'Refer a couple', back: true,
    body: `<div class="scroll q2"><div class="qcols"><div class="qleft"><div class="card pad col-g"><span class="lab">Your referral code</span><div class="codebox"><span class="u">${o.ghost ? sk(110, 16) : slot('code', 'the referral row')}</span>${btn('Copy code', { icon: 'copy' })}</div><span class="lab">Your share link</span>${o.ghost ? `<div class="linkrow">${sk(190, 12)}</div>` : linkRow('the referral link')}<div class="eq">${btn('Share', { icon: 'share', rank: 'main' })}</div></div></div><div class="qright"><span class="lab">Couples you’ve referred</span>${o.empty ? `<div class="card">${empty({ fact: 'No referrals yet', line: 'Share your link above.' })}</div>` : o.failed ? errorState({ broke: 'Couldn’t read your referrals', kept: 'Your code and link still work.' }) : o.ghost ? rows(`<div class="row"><div class="t" style="display:flex;flex-direction:column;gap:8px">${sk(140, 13)}${sk(200, 10)}</div></div>`.repeat(2)) : rows(row({ t: 'Signed up', s: 'Waiting on their first booking' }), row({ t: 'Booked their first service', s: 'Your perk is on its way' }), row({ t: 'Rewarded', s: 'You both received a perk' }))}</div></div></div>`,
  });

  // ───── supplier · one of My QRs ─────
  const supQr = ({ card, extra = true, o = {} }) => shell({
    fam: 'sup', on: 'Shop', title: 'Your page', back: true, sub: o.unread ? 'Opens your shop page' : slot('address', 'shownAddress(d.url)'),
    body: `<div class="scroll q2"><div class="qcols"><div class="qleft">${card}</div><div class="qright">${extra ? `<span class="lab">Scan or tap</span>${rows(row({ lead: ic('nfc'), t: 'Write it to an NFC tag', s: 'A tap opens the same address.', chev: true }))}<span class="lab">Print it</span>${rows(row({ lead: ic('door-open'), t: 'Door print', s: 'We are part of Setnayan, with this code', chev: true }), row({ lead: ic('printer'), t: 'Prints', s: o.ghost ? '' : 'Every print look, with this code', chev: true }))}` : ''}</div></div></div>`,
  });
  const supFull = supQr({ card: qcard({ title: 'Your page', line: 'Couples scan it and land on your shop.', main: 'download' }) });
  const supFailed = supQr({ o: { unread: true }, extra: false, card: errorState({ broke: 'Couldn’t load your Your page code', kept: 'Any copy you printed or shared still works.' }) });
  const supLoading = supQr({ o: { ghost: true }, card: qcard({ state: 'making', title: '', line: ' ' }) });
  const supEmpty = supQr({ extra: false, card: `<div class="card">${empty({ fact: 'Name your shop first', line: 'Your code needs your shop’s address.', action: 'Open Your details', icon: 'pencil' })}</div>` });
  // supplier · Booked, one-use
  const booked = (state) => shell({
    fam: 'sup', on: 'Clients', title: 'Add a client', back: true,
    body: `<div class="scroll q2"><div class="qcols"><div class="qleft">${qcard(state === 'used' ? { title: 'Booked · one-use', state: 'used', stamp: `Used · ${'<span class="slot">date</span>'}` } : { title: 'Booked · one-use', line: 'One use — give it to that one customer' })}</div><div class="qright">${rows(`<div class="fold"><div class="t"><b>Booked QRs</b><span>${count('n', 'waiting')} waiting · ${count('n', 'used')} used · ${count('n', 'deleted')} deleted</span></div>${ic('chevron-down', 18)}</div>`)}${btn('Make another', { icon: 'plus' })}</div></div></div>`,
  });

  const note = {
    full: 'QrCard: white plate, title, one line, then Share (main) · Copy link · Download. Write to NFC under it. Rows to the other invite doors sit below. Regenerate is a quiet link, never beside the main button.',
    empty: 'No link yet: the fact, one line, one button to the place that fixes it. Never a blank plate.',
    failed: 'ErrorState: “Couldn’t make the code · Nothing was issued.” The rows that still work stay.',
    loading: 'Ghost: the plate shimmers at its real size; the row words show at once.',
  };
  return board8({
    file: 'layout-qr-share-card.html', n: 7, title: 'QR or share-link card', css: CSS,
    carries: '6 kept screens: the host’s invite, crew pairing, Papic code and Refer; the supplier’s Add a client and My QRs',
    planLine: 'QR or share-link card (6 kept screens)',
    lede: 'One card for every code or link a person hands out. It is the QrCard that already ships on the supplier side: a white plate, a title, one line that says what a scan does, then Share · Copy link · Download in one equal row. The four host screens each draw their own plate and buttons today.',
    r0: {
      exists: `${code('app/_components/qr-card.tsx')} (${code('QrCard')}, ${code('QrActions')}): states ready · making · used · problem; tap the plate for the full-screen “Hold it up to the scanner”. Used by ${code('/vendor-dashboard/invite')} and ${code('/vendor-dashboard/shop/qrs/[code]')}.`,
      missing: 'The host screens do not use it: Invite your guests, the crew pairing code, the Papic “One code for everyone” page and Refer each lay out their own plate, link box and buttons. One of them regenerates with no confirm.',
      delta: 'Nothing new. The shipped QrCard is stamped as THE card, with its four states at 375 and 1440, and the four host screens are shown on it. Two variants, both already possible: Save only (a pairing code is not a link) and link only (Refer has no QR).',
    },
    proposed:
      section('Host · Invite your guests · four states at 375', `${code('/dashboard/[eventId]/guests/invite')}. The page title and its line stay as shipped. The code and link become one QrCard; the page’s other doors become rows under it.`, phoneStates('ev', { full: invFull, empty: invEmpty, failed: invFailed, loading: invLoading }, note)) +
      section('Host · Invite your guests · four states at 1440', 'From 600 the card keeps a fixed 360 px column on the left and the rows sit beside it. The plate does not grow.', wideStates('ev', { full: invFull, empty: invEmpty, failed: invFailed, loading: invLoading })) +
      section('What a press does', 'Copy turns the button to “Copied” and shows a toast. Regenerate is the one confirm on this layout: it breaks every printed code. Tapping the plate lifts it full screen on white, at full brightness, for a scanner.',
        strip(
          ...pair('ev', 'Copied', copied, '“Copy link” → “Copied” for a moment, plus the toast.'),
          ...pair('ev', 'Regenerate · confirm Sheet', regen, 'Shipped words. Filled danger is the sheet’s single action.'),
          one('ev', 'Tap the plate', hold, 'Always white, in light and dark: a scanner needs the contrast.'),
        )) +
      section('Supplier · one of My QRs · four states at 375', `${code('/vendor-dashboard/shop/qrs/[code]')} (Your page · Reviews · Shortlist · Check a date). Already on the card. Its main button is “Download QR”, because a supplier prints it.`, phoneStates('sup', { full: supFull, empty: supEmpty, failed: supFailed, loading: supLoading }, {
        full: 'ToolPin: the code’s name and its address. “Scan or tap” and “Print it” rows below.', empty: 'A shop with no address yet.', failed: 'Shipped words: any printed copy still works.', loading: 'Ghost plate, real rows.',
      })) +
      section('Supplier · one of My QRs · four states at 1440', 'Rail, the card at 360 px, the rows beside it.', wideStates('sup', { full: supFull, empty: supEmpty, failed: supFailed, loading: supLoading })) +
      section('The other screens on this card', 'Each keeps its own words and its own reader. What changes is the plate, the button row and the states.',
        strip(
          ...pair('ev', 'Crew pairing code', crewPair, `${code('/dashboard/[eventId]/event-qr')}. A pairing code, not a link: the Save-only variant. No Share, no Copy link, no NFC.`),
          ...pair('ev', 'Papic · One code for everyone', papicCrew, `${code('/dashboard/[eventId]/studio/papic/crew')}. It is the invite link, so its reset lives on Invite your guests; the row says so.`),
          ...pair('ev', 'Refer a couple', refer(), `${code('/dashboard/[eventId]/refer')}. Link only: no QR is added. Behind the referral switch.`),
          one('ev', 'Refer · none yet', refer({ empty: true }), 'The code and link still work.'),
          one('ev', 'Refer · list unread', refer({ failed: true }), 'Never “No referrals yet”.'),
          ...pair('sup', 'Add a client · Booked', booked('ready'), `${code('/vendor-dashboard/invite?mode=locked')}. One use.`),
          one('sup', 'Booked · used', booked('used'), 'Greyed, stamped, no buttons. Shipped state.'),
        )),
    now: nowView(
      [nowFig('c-E_guests_invite__m375l', 'Host · Invite your guests today'), nowFig('c-E_event_qr__m375l', 'Host · crew pairing code today'), nowFig('c-E_studio_papic_crew__m375l', 'Host · Papic, one code for everyone today'), nowFig('c-E_refer__m375l', 'Host · Refer today'), nowFig('s-qr', 'Supplier · one of My QRs today (the shared card)'), nowFig('s-qr-issued', 'Supplier · Booked QR today (the shared card)')],
      [
        `Only the two supplier screens use ${code('QrCard')}. The four host screens each draw their own plate, link box and buttons.`,
        'Invite your guests asks before it regenerates. The crew pairing page regenerates at once, with no confirm.',
        'The Papic “One code for everyone” page shows the same join link as Invite your guests but builds it with a second builder, and has no reset of its own. Resetting the invite silently kills the printed poster.',
        'Host pages have no Share button and no “Hold it up to the scanner” view; the supplier card has both.',
        'Refer shows a code and a link in two hand-made boxes. Its list promises “a perk” that the page never names.',
        'No screen shows how many times a code was scanned. There is no reader for it.',
      ]),
    notes: `<h3>Routes this layout carries</h3>${routes([
      ['Host', '/dashboard/[eventId]/guests/invite', 'dashboard/[eventId]/guests/invite/page.tsx', 'Host 1', 'Moves onto QrCard. Gains Share and the full-screen plate.'],
      ['Host', '/dashboard/[eventId]/event-qr', 'dashboard/[eventId]/event-qr/page.tsx', 'Host 1', 'Save-only variant. Gains the regenerate confirm (question 2).'],
      ['Host', '/dashboard/[eventId]/studio/papic/crew', 'dashboard/[eventId]/studio/papic/crew/page.tsx', 'Host 1', 'Moves onto QrCard. Must read the link from the same builder as Invite.'],
      ['Host', '/dashboard/[eventId]/refer', 'dashboard/[eventId]/refer/page.tsx', 'Host 1', 'Link-only variant. Behind the referral switch.'],
      ['Supplier', '/vendor-dashboard/invite', 'vendor-dashboard/invite/page.tsx', 'Supplier 1', 'Already on QrCard. A bare visit forwards to My QRs › Shortlist.'],
      ['Supplier', '/vendor-dashboard/shop/qrs/[code]', 'vendor-dashboard/shop/qrs/[code]/page.tsx', 'Supplier 1', 'Already on QrCard. No change but the matching Ghost.'],
    ])}
      <h3>Rules this board follows</h3>${li([
        'Law 1: the card is the shipped QrCard. No second plate, no second button row.',
        'K1: one main button per card. Share for a link a host sends; Download QR for a code a supplier prints; Save QR for a pairing code.',
        'Confirm only for the irreversible: regenerate breaks printed codes, so it asks once. Copy and Share never ask.',
        'Honest states: a link that is not ready says so and points to the fix; a code that could not be made says nothing was issued.',
        'The plate is white in light and dark. K2: in dark the top block carries the glow and the page is flat.',
        'No count is typed. A link or address is read from its one builder and shown as a labelled slot here.',
      ])}
      <h3>What it removes</h3>${li([
        'Four hand-drawn QR plates and their four different button rows.',
        'The second builder of the event’s join link.',
        'A regenerate that fires with no question.',
        'Two hand-made boxes on Refer.',
      ])}
      <h3>Found while reading the code (for the build, not for the owner)</h3>${li([
        `The Papic crew page and Invite your guests build the same join link in two places. The build makes one builder and both pages read it.`,
        'The supplier “Add a client” promise words sit behind an ⓘ. They state a number of months; the build must read that number from its setting, never type it.',
      ])}`,
    fq: [
      { q: 'Move the four host screens onto the shared card? It adds a Share button and the full-screen “Hold it up to the scanner” view to pages that do not have them.', ships: 'Host pages offer Copy link and Download QR only. Share and the full-screen plate exist on the supplier card.', rec: 'Yes.', why: 'A host sends the link far more often than they print it. The crew pairing code gets Save only, because it is not a link.' },
      { q: 'Regenerate the crew pairing code: ask first, the same way the invite does?', ships: 'Invite asks “Regenerate your invite QR?”. The crew pairing page regenerates at once.', rec: 'Yes, add the same confirm.', why: 'A crew that paired this morning would be cut off by one stray tap.' },
      { q: 'Refer a couple promises “Your perk is on its way” and “You both received a perk”. What is the perk?', ships: 'The words promise a perk. No page names it, and the programme is behind a switch.', rec: 'Name the perk before the switch goes on, or change the lines to say only what happened (“Booked their first service”).', why: 'An unnamed reward is a promise we cannot be held to.' },
      { q: 'Show how many times a code was scanned?', ships: 'No screen shows it. Nothing records a scan count.', rec: 'Not now.', why: 'It needs a new record and reader. Views this week already reads on the supplier’s Shop tab.' },
      { q: 'Papic “One code for everyone”: say on the page that resetting it happens in Invite your guests?', ships: 'The page has no reset. Resetting the invite link also kills this poster, and the page does not say so.', rec: 'Yes, one row: “Reset this code” that opens Invite your guests.', why: 'A printed poster that stops working at the door is the worst failure here.' },
    ],
    looks: [
      ['Which card the host screens use', `The shipped ${code('QrCard')}.`],
      ['Main button per screen', 'Share (host links) · Download QR (supplier prints) · Save QR (pairing code).'],
      ['Regenerate', 'A quiet text link under the rows, never in the button row.'],
      ['Write to NFC', 'One strip under the card, only where the code is a link.'],
      ['Refer', 'The link-only variant: code box, link row, one Share button. No plate.'],
      ['From 600 px', 'Card at a fixed 360 px on the left, rows on the right. The plate never grows.'],
      ['Loading', 'The plate shimmers at its real size; row words show at once.'],
    ],
  });
}
export const QR = [qrCard];
