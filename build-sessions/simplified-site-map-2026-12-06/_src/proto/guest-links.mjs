// Links people receive, the pay page and the one receipt. No tab of its own: the public menu opens `g-links`.
// Report § 9: "Every link with a code (invite, join, crew, claim) in one look" and "one receipt look".
// ONE layout (`look`) draws every link: who sent it and for which event, what the link is in one line, the ONE main button,
// and a quiet line. Each link's words and where its button lands are read from the shipped page under apps/web/app/.
// The pay page copies the approved drawing prototypes/pay_maya_2026-11-21/pay_maya_fable.html (v3).
import * as K from './kit.mjs';
const { a, btn, ib, st, row, rows, ic } = K;
const S = K.SAMPLE;

// ───────── small local pieces (house classes only) ─────────
const GUEST = 'Ana Reyes';
const PLUS = 'Rafael Torres';
const MAIL = 'name@example.com';
const REF = 'SN7KQ2MD4X';
const EVENT_LINE = `${S.date} · ${S.venue}`;
const NO_EVENT = 'This link does not name the event';
const sample = (w) => `<span class="psample" title="Sample data">${w}</span>`;
const main = (word, icon, ...attrs) => a(btn(word, { rank: 'main', cls: 'web', icon }), ...attrs);
const plain = (word, icon, ...attrs) => a(btn(word, { cls: 'web', icon }), ...attrs);
const link = (word, ...attrs) => a(btn(word, { rank: 'link' }), ...attrs);
const lab = (w) => `<div class="lab">${w}</div>`;
const q = (w) => `<div class="q">${w}</div>`;
const kv = (k, v) => `<div class="kv"><span>${k}</span><b style="text-align:right">${v}</b></div>`;
const pad = (...inner) => `<div class="card pad col-g">${inner.join('')}</div>`;
const fr = (label, piece) => `<div class="frow"><div class="l">${label}</div>${piece}</div>`;
const copy = (what) => a(btn('Copy', { icon: 'copy' }), K.toast(`${what} copied`));
const pic = (word, h = 180) => `<div class="ph photo" style="height:${h}px"><span class="pl">${word}</span></div>`;
/** A Setnayan price inside a filled button: the same "₱ —", in the button's own ink. */
const priceIn = () => K.price().replace('<span ', '<span style="color:inherit" ');

// ═════════ THE ONE LOOK for a link with a code ═════════
// Top: who sent it and for which event (the Event Hub's own cover). Then what the link is, in one line. Then the ONE main
// button. Then a quiet line ("Not you?"). Where the shipped page names nobody (a seat or camera code knows no event), it says so.
const look = ({ over, mark = 'C&amp;P', who = S.event, line = EVENT_LINE, title, what, more = '', main: m = '', second = '', after = '', quiet = '' }) =>
  `<div class="col-g" style="gap:16px">
<div class="hcover" style="padding:8px 0 0"><div class="ov1">${over}</div><div class="mono">${mark}</div><h1 style="margin:0">${who}</h1><div class="dt">${line}</div></div>
<div class="col-g" style="gap:6px;text-align:center"><div class="h2">${title}</div><div class="q">${what}</div></div>
${more}${m || second ? `<div class="col-g" style="gap:8px">${m}${second}</div>` : ''}${after}${quiet ? `<div class="q" style="text-align:center">${quiet}</div>` : ''}</div>`;

/** The prototype's own switch between a link that works and the same link after it has ended. Not part of the product. */
const proto = (...links) =>
  `<div class="rowf" style="justify-content:center;flex-wrap:wrap;margin-top:16px;padding-top:8px;border-top:1px solid var(--line)"><span class="lab">Prototype only</span>${links.join('')}</div>`;
const withEnded = (id, live, ended) =>
  K.step(`${id}-st`, 1, `${live}${proto(link('See this link when it has ended', K.next(`${id}-st`, 2)))}`) +
  K.step(`${id}-st`, 2, `${ended}${proto(link('Back to the working link', K.next(`${id}-st`, 1)))}`);

// Who sent it, per kind of link. A code that resolves a seat, a camera or an order knows no event: the cover says so.
const FROM_EVENT = { mark: 'C&amp;P', who: S.event, line: EVENT_LINE };
const fromHost = (icon) => ({ mark: ic(icon, 24), who: 'The host', line: NO_EVENT });

// ───────── the name door (shared by the invitation and the join link: the shipped JoinFlow) ─────────
const PREFIXES = ['—', 'Mr.', 'Mrs.', 'Ms.', 'Miss', 'Dr.', 'Dra.', 'Atty.', 'Engr.', 'Arch.', 'Prof.', 'Hon.', 'Judge', 'Rev.', 'Fr.', 'Msgr.', 'Bro.', 'Sis.'];
const MEALS = ['No preference', 'Beef', 'Chicken', 'Fish', 'Vegetarian', 'Vegan', 'Kids'];
const nameFields = (p) => `<div class="col-g">${lab('Your name')}
<div class="card">${fr('Prefix', K.select({ id: `${p}-prefix`, options: PREFIXES }))}</div>
${K.input({ id: `${p}-first`, label: 'First name', required: true })}
${K.input({ id: `${p}-middle`, label: 'Middle name' })}
${K.input({ id: `${p}-last`, label: 'Last name', required: true })}
${K.input({ id: `${p}-suffix`, label: 'Suffix', placeholder: 'Jr., II…' })}</div>`;

/** Steps 1–4 of the door: the name, the last 4 digits, the ask to join, the request sent. `onOpen` is where "Open my invitation" lands. */
const findMe = (p, onOpen) => [
  K.step(p, 1, look({ over: 'You’re invited', title: 'Find your invitation', what: 'Type your name the way the couple would have it on their guest list.',
    more: nameFields(p),
    main: main('Continue', 'arrow-right', K.submit(), K.next(p, 2)),
    quiet: `Already have a Setnayan account? ${link('Sign in', K.open('user-signin'))}` })),
  K.step(p, 2, look({ over: 'You’re invited', title: 'We found you!', what: 'To make sure it’s you, type the last 4 digits of the mobile number the couple has for you.',
    more: K.input({ id: `${p}-last4`, label: 'Last 4 digits', placeholder: '••••' }),
    main: main('Open my invitation', 'mail-open', onOpen),
    quiet: `${link('I don’t know that number', K.next(p, 3))}${link('Not you? Start over', K.next(p, 1))}` })),
  K.step(p, 3, look({ over: 'You’re invited', title: 'You’re not on the guest list for this event yet', what: 'Ask to join. If the couple has you down under another name or on a family member’s invite, they will link you.',
    more: `<div class="card">${fr('Will you be there?', K.select({ id: `${p}-coming`, options: ['Joyfully accepts', 'Regretfully declines'] }))}${fr('How many of you?', K.select({ id: `${p}-pax`, options: ['Just me', '2 — me and 1 more', '3 — me and 2 more'] }))}${fr('Meal preference', K.select({ id: `${p}-meal`, options: MEALS }))}</div>
${K.input({ id: `${p}-diet`, label: 'Dietary notes', placeholder: 'halal · nut allergy · …' })}
${K.area({ id: `${p}-note`, label: 'A note to the couple', rows: 2 })}
${K.input({ id: `${p}-mobile`, label: 'Mobile', type: 'tel', placeholder: '+63 …' })}
<div class="card">${K.sw({ label: 'I agree to the Terms and the Privacy Notice' })}</div>`,
    main: main('Send request', 'send', K.next(p, 4)),
    quiet: link('Not you? Start over', K.next(p, 1)) })),
  K.step(p, 4, look({ over: 'You’re invited', title: 'Request sent', what: 'The couple will check their list. Open this invitation again once they confirm you — nothing is emailed.',
    main: main('Back to the details', 'arrow-left', K.go('guest:Event Hub')) })),
];
const inviteEnded = look({ over: 'You’re invited', title: 'This invite link isn’t valid.', what: 'It might have been revoked, or the address got cut off when it was shared. Ask whoever invited you for a fresh link.',
  main: main('Back home', 'house', K.go('user:Front page')) });

// ═════════ Invite ═════════
// /[slug]/invite: the link the couple shares. The name, then the last 4 digits, then the Event Hub. No account asked.
const invite = withEnded('gl-invite', findMe('gl-invite', K.go('guest:Event Hub')).join(''), inviteEnded);

// /[slug]/welcome: the plus-one's own door. Only what is missing is asked; never attendance, mobile, song, note or selfie.
const FIX = 'gl-welcome-fix';
const welcome =
  K.step('gl-welcome', 1, look({ over: 'You’re invited', line: S.date, title: PLUS, what: `${GUEST} is bringing you as their guest.`,
    more: `<div class="col-g">${lab('Your details')}${q('Ana filled these in when they replied.')}
<div class="card pad">${kv('Name', `${PLUS} <span class="q">from Ana</span>`)}${kv('Meal', 'Chicken <span class="q">from Ana</span>')}</div>
${K.step(FIX, 1, link('Something wrong? Change it', K.next(FIX, 2)))}
${K.step(FIX, 2, `<div class="col-g">${link('Something wrong? Change it', K.next(FIX, 1))}
<div class="card">${fr('Prefix', K.select({ id: 'gl-welcome-prefix', options: PREFIXES }))}</div>
${K.input({ id: 'gl-welcome-first', label: 'First name', value: 'Rafael' })}${K.input({ id: 'gl-welcome-middle', label: 'Middle name' })}${K.input({ id: 'gl-welcome-last', label: 'Last name', value: 'Torres' })}${K.input({ id: 'gl-welcome-suffix', label: 'Suffix', placeholder: 'Jr., II…' })}
<div class="card">${fr('Meal preference', K.select({ id: 'gl-welcome-meal', options: MEALS, on: 'Chicken' }))}</div></div>`)}
${lab('One more thing')}${K.input({ id: 'gl-welcome-diet', label: 'Dietary notes', placeholder: 'halal · nut allergy · …' })}
<div class="card">${K.sw({ label: 'I agree to the Terms and the Privacy Notice' })}</div></div>`,
    main: main('Save to my account', 'user-plus', K.open('user-signin')),
    quiet: `Not now — ${link('just show my ticket', K.next('gl-welcome', 2))}` })) +
  K.step('gl-welcome', 2, look({ over: 'You’re invited', line: S.date, title: 'Your ticket', what: 'Scans once at the door. It is also in Me, on the invitation.',
    more: `<div style="display:flex;justify-content:center"><div class="ph" style="width:192px;height:192px"><span class="pl">Your QR</span></div></div>`,
    main: main('Open the invitation', 'mail-open', K.go('guest:Event Hub')),
    quiet: link('Save to my account instead', K.next('gl-welcome', 1)) }));

// /[slug]/seat: the seat pass. A personal QR shows your own seat; the QR on a table sign shows that table.
const SEATED = S.guests.filter((g) => g.table === 'Table 1').flatMap((g) => [g.n, ...(g.plus ? [g.plus] : [])]).map((n) => `${n.split(' ')[0]} ${n.split(' ')[1][0]}.`);
const SEAT = 'gl-seat-v';
const seatProto = (now) => proto(...[['Your seat', 1], ['A table sign', 2], ['A replaced QR', 3]].filter(([, n]) => n !== now).map(([w, n]) => link(w, K.next(SEAT, n))));
const seat =
  K.step(SEAT, 1, `${look({ over: 'Your seat pass', line: S.venue, title: 'You’re at Table 1', what: 'Walk in from the entrance and follow the dotted path to your table.',
    more: pic('Floor plan · your table is lit', 200),
    main: main('Back to your invitation', 'arrow-left', K.go('guest:Event Hub')) })}${seatProto(1)}`) +
  K.step(SEAT, 2, `${look({ over: 'Welcome · table view', line: S.venue, title: 'Table 1', what: 'Scanning your personal QR shows your exact seat.',
    more: `${pic('Floor plan · the way to this table', 200)}<div class="card pad col-g">${lab('Seated here')}<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 16px">${SEATED.map((n) => `<span>${n}</span>`).join('')}</div></div>`,
    main: main('Open your invitation', 'mail-open', K.go('guest:Event Hub')) })}${seatProto(2)}`) +
  K.step(SEAT, 3, `${look({ over: 'Your seat pass', line: S.venue, title: 'This QR code isn’t active', what: 'It may have been replaced with a new one. If it’s a guest’s personal QR, ask the guest for their current QR — hosts can also reprint it from their dashboard. At the door, the check-in desk can always find guests by name.' })}${seatProto(3)}`);

// ═════════ Join ═════════
// /join/[eventId] and its steps: connect/confirm ("Save this invitation?"), set-password, success. ONE panel, typing works.
const J = 'gl-join';
const join = withEnded(J, [
  ...findMe(J, K.next(J, 5)),
  K.step(J, 5, look({ over: 'Your invitation', title: `This invitation is for ${GUEST}.`, what: `Save it to ${MAIL}?`,
    more: `<div class="card">${K.sw({ label: 'Reuse the face on my account for this event', sub: 'No selfie needed on the day' })}${K.sw({ label: `Also connect with ${S.event}`, on: true })}</div>`,
    main: main('Yes, save it', 'check', K.next(J, 6)),
    second: plain('Not me', null, K.next(J, 1), K.toast('Nothing was saved.')) })),
  K.step(J, 6, look({ over: 'Almost there', title: 'Set a password', what: `You’re signed in as <b>${MAIL}</b>. Set a password so you can log back in any time — or skip and keep using email sign-in links.`,
    more: `${K.input({ id: 'gl-join-pw', label: 'New password', type: 'password', placeholder: 'At least 8 characters' })}${q('8 or more characters · Not your name or email · Not a known leaked password')}`,
    main: main('Set password', 'lock', K.next(J, 7), K.toast('Password set')),
    second: plain('Skip for now', null, K.next(J, 7)) })),
  K.step(J, 7, look({ over: 'You’re in', title: 'You joined as Guest', what: 'Your invitation is ready — your QR and everything shared with guests are waiting on it.',
    more: `<div class="card pad">${kv('You joined as', 'Guest')}${kv('Event ID', sample('S89E-4N7QK2M9XT'))}</div>`,
    main: main('Go to My Home', 'house', K.go('home:Home')),
    quiet: link('Open your invitation', K.go('guest:Event Hub')) })),
].join(''), inviteEnded);

// ═════════ Papic ═════════
// /papic/join/[token]: a pass-through. It forwards to the right camera; "Continue" is the same door for a phone that does not forward.
const PAPIC = { over: 'Papic', ...fromHost('camera') };
const papicJoin = withEnded('gl-papic-join',
  look({ ...PAPIC, title: 'Opening your camera…', what: 'One tap turns your phone into a candid camera for the day. Every shot lands straight in the host’s Memories — no app to install.',
    main: main('Continue', 'arrow-right', K.open('gl-papic-me')) }),
  look({ ...PAPIC, title: 'This link isn’t active.', what: 'This Papic link doesn’t open a camera right now. Ask whoever sent it to re-share your link and try again.' }));

// /papic/me/[token]: the guest's own QR opens BOTH their camera and the photos they are in.
const photo = (n) => `<div data-item class="ph" style="aspect-ratio:1" role="button" aria-label="Open full size to save" ${K.toast(`Photo ${n} opens full size, to save`)}></div>`;
const papicMe = withEnded('gl-papic-me',
  look({ over: 'Your camera', ...FROM_EVENT, title: 'Your camera’s ready', what: 'Tap below and your phone turns into a candid camera. Every photo you shoot lands straight in the host’s Memories — no app to install.',
    main: main('Open my camera', 'camera', K.open('gl-papic-seat')),
    after: `<div class="col-g"><div class="rowf">${lab('Memories of you')}<span class="sp"></span><span class="q">${K.count('gl-me-photos')}</span></div>
<div data-list="gl-me-photos" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">${[1, 2, 3, 4, 5, 6].map(photo).join('')}</div>
${plain('Download my photos', 'share', K.toast('Your photos are downloading as one file'))}
${plain('Decorate a photo', 'sparkles', K.toast('The decorator opens over your photos'))}
${plain('Make my Story', 'clapperboard', K.toast('Your Story is being made from these photos'))}
${plain('Browse everyone’s photos', 'images', K.toast('Shown only when the couple opened the shared gallery'))}
${plain('Back to your invitation', 'arrow-left', K.go('guest:Event Hub'))}</div>` }),
  look({ over: 'Your camera', ...fromHost('camera'), title: 'This link isn’t active.', what: 'This personal QR doesn’t open a camera right now — it may have been replaced with a new one. Ask your host for your current QR or link and try again.' }));

// /papic/seat/[token]: the ONE camera, full screen, in seat mode. Only the person who claimed the seat reaches it.
const papicSeat = withEnded('gl-papic-seat',
  `<div class="col-g">${pic(`Camera · ${S.event}`, 380)}
<div class="rowf">${K.pills('gl-seat-mode', ['Photo', 'Snippet'])}<span class="sp"></span>${a(ib('images'), 'aria-label="My shots"', K.toast('Your shots from this camera'))}${a(ib('scan-face'), 'aria-label="Tag who’s in it"', K.toast('Tap a face to tag who’s in it'))}</div>
<div style="display:flex;justify-content:center">${a(ib('camera', 'pri'), 'aria-label="Take the shot"', 'style="width:64px;height:64px"', K.toast('Shot taken. It is on its way to the host’s Memories.'))}</div>
${q('Every shot lands in the host’s Memories. The arrow at the top goes back to the Event Hub.')}</div>`,
  look({ over: 'Photo-crew seat', ...fromHost('camera'), title: 'This seat was reissued.', what: 'The host handed this seat to someone else. Ask them for a fresh claim link if you’d still like to shoot.' }));

// /papic/claim/[token]: one link per seat. One tap claims it and opens the camera. The tap is never zero.
const papicClaim = withEnded('gl-papic-claim',
  look({ ...PAPIC, title: 'Claim your photo-crew seat', what: 'Tap once and your phone turns into a candid camera for the day. Every photo you shoot lands straight in the host’s Memories — no app to install, no sign-up.',
    main: main('Start shooting', 'camera', K.open('gl-papic-seat')) }),
  look({ over: 'Papic seat', ...fromHost('camera'), title: 'This seat’s already taken.', what: 'Someone else in the crew already claimed this one. Ask the host to send you a fresh seat link and you’ll be good to go.' }));

// /papic/order/[token]: a guest's own order, with no account. The link is the only way back; the page names nobody.
const papicOrder = withEnded('gl-papic-order',
  look({ over: 'Papic · your order', mark: ic('receipt', 24), who: 'Your order', line: 'This link names nobody. It opens this one order.',
    title: 'Papic credits', what: 'Send the amount below, then log it here. The credits go live once the Setnayan team confirms your payment.',
    more: `${q('Keep this link. It is the only way back to this order — there is no account to sign in to.')}
<div class="card pad col-g"><div class="rowf"><div style="flex:1">${lab('Amount')}<div class="h2">${K.price()}</div></div>${copy('Amount')}</div>
<div class="rowf" style="border-top:1px solid var(--line);padding-top:12px"><div style="flex:1;min-width:0">${lab('Reference code')}<div class="h3">${sample(REF)}</div>${q('Put this in your transfer note so we can match it.')}</div>${copy('Reference code')}</div>
<div class="col-g" style="border-top:1px solid var(--line);padding-top:12px">${K.pills('gl-order-rail', ['BDO', 'GCash'])}
${K.view('gl-order-rail', 'BDO', `${pic('BDO code · carries the amount', 180)}${q('Account name and number are read from Setnayan’s payment settings.')}`, true)}
${K.view('gl-order-rail', 'GCash', `${pic('GCash code · carries the amount', 180)}${q('Account name and number are read from Setnayan’s payment settings.')}`)}</div></div>
<div class="col-g">${lab('What you’ve logged')}${K.list('gl-order-logged', [], { emptyWord: 'Nothing logged yet.' })}${K.tpl('gl-order-tpl', K.item(row({ t: '₱{{v}}', s: 'waiting for review' })))}</div>
<div class="card pad col-g">${lab('Already sent it?')}${q('Log the transfer and attach the screenshot. Nothing activates until the Setnayan team confirms it against the bank message.')}
<div class="card">${fr('How you sent it', K.select({ id: 'gl-order-how', options: ['BDO', 'GCash'] }))}</div>
${K.input({ id: 'gl-order-amt', label: 'Amount you sent', type: 'number', placeholder: '0.00', required: true })}
${K.input({ id: 'gl-order-ref', label: 'Reference number from your bank or e-wallet' })}
${K.input({ id: 'gl-order-name', label: 'Name for your receipt — optional' })}
<div class="rowf">${a(btn('Attach a screenshot', { icon: 'paperclip' }), K.set('gl-order-shot', 'Screenshot attached', 'ok'))}<span class="st q" id="gl-order-shot">No screenshot yet</span></div></div>`,
    main: main('Log my payment', 'receipt', K.add('gl-order-logged', 'gl-order-amt', 'gl-order-tpl'), K.toast('Payment logged. We’ll confirm it shortly — you can close this page.')) }),
  look({ over: 'Papic · your order', mark: ic('receipt', 24), who: 'Your order', line: 'This link names nobody. It opens this one order.', title: 'Papic credits', what: 'This order was cancelled. Nothing was charged.' }));

// ═════════ Crew and live ═════════
// /join/crew/[token]: a supplier's crew member scans the shop's QR, types a call name, and waits for the shop's Allow.
const C = 'gl-crew';
const CREW = { over: 'Crew for the day', mark: ic('qr-code', 24), who: 'The shop', line: NO_EVENT };
const crew = withEnded(C,
  K.step(C, 1, look({ ...CREW, title: 'Join the crew', what: 'The shop will see your name and tap Allow. Then this phone opens their Event Hub for this event — only the tools you need on the day.',
    more: K.input({ id: 'gl-crew-name', label: 'What the shop calls you', placeholder: 'Kuya Ben', required: true }),
    main: main('Ask to join', 'send', K.submit(), K.next(C, 2)) })) +
  K.step(C, 2, `${look({ ...CREW, mark: ic('hourglass', 24), title: 'Waiting for the Allow', what: 'The shop sees your name now. This page opens the Hub the moment they tap Allow.' })}${proto(link('The shop taps Allow', K.next(C, 3)))}`) +
  K.step(C, 3, look({ over: `Event Hub · ${S.shop.n} crew`, ...FROM_EVENT, title: 'Kuya Ben · Member · run of show', what: `Your pass ends ${sample('Dec 13, 2:00 AM')}. The shop can take this phone off the crew any time.`,
    more: `${q(`Finding guests’ seats is for the coordinator’s crew. ${S.shop.n} tells you where you’re needed on the day — this page holds your pass and the run of show.`)}
${lab('Run of show')}${rows(...S.schedule.map(([t, w]) => row({ t: w, e: sample(t) })))}` })),
  look({ ...CREW, title: 'This QR does not open anything', what: 'Ask the shop for their crew QR for this event — it may have been replaced.',
    main: main('Go to Setnayan', 'house', K.go('user:Front page')) }));

// /panood/cam/[token]: a phone becomes one camera of the live stream. The host's operator decides which camera is on screen.
const CAM = { over: 'Live camera', ...fromHost('radio') };
const cam = withEnded('gl-cam',
  K.step('gl-cam', 1, look({ ...CAM, title: 'Join as a live camera', what: 'Tap once and your phone becomes a live camera for the broadcast. The host’s operator picks which camera is on screen — you just keep the shot framed. No app to install, no sign-up.',
    main: main('Join this camera', 'video', K.next('gl-cam', 2)) })) +
  K.step('gl-cam', 2, `<div class="col-g"><div class="rowf"><div style="flex:1">${lab('Live Watch · live camera')}<div class="h2">Camera 2</div></div>${st('Connected', 'ok')}</div>
${pic('Your camera · held sideways', 300)}
<div class="card pad q">You’re <b>Camera 2</b> · connected · the operator will bring you live from the controller. Keep this screen open and your camera pointed where you want. Hold your phone sideways (landscape) so your shot fills the screen — upright shots go out with black bars on the sides.</div></div>`),
  look({ ...CAM, title: 'This camera’s already taken.', what: 'Another operator already joined as this camera. Ask the host to send you a fresh camera link and you’ll be good to go.' }));

// ═════════ Claim ═════════
// /claim/[token]: a grown child claims the profile a guardian kept for them. An account link, not a guest invitation.
const LOVED = { over: 'Loved ones', mark: ic('heart-handshake', 24), who: 'A guardian', line: 'Kept your profile in their Setnayan account' };
const claim = withEnded('gl-claim',
  look({ ...LOVED, title: 'Claim your profile, Mateo', what: 'A guardian has kept your profile — your dates and milestones — inside their Setnayan account while you grew up. You’re of age now: claiming it makes it yours. They’ll keep the memories, read-only.',
    main: main('Sign in to continue', 'log-in', K.open('user-signin')),
    second: plain('Create your account', null, K.open('user-signin')) }),
  look({ ...LOVED, title: 'This link isn’t active.', what: 'It may have expired, been revoked, or already been used. Ask the person who sent it to create a fresh one from their People page.',
    main: main('Back home', 'house', K.go('user:Front page')) }));

// /samahan/join/[token]: an organizer's link into a group.
const GROUP = { over: 'You’re invited', mark: ic('users', 24), who: 'Reyes cousins', line: sample('12 members') };
const samahan = withEnded('gl-samahan',
  look({ ...GROUP, title: 'Join Reyes cousins?', what: 'Sign in or create a free account to join.',
    main: main('Create account', 'user-plus', K.open('user-signin')),
    second: plain('Sign in', 'log-in', K.open('user-signin')) }),
  look({ ...GROUP, over: 'Group', line: 'An organizer sent this link', title: 'This invite link has expired.', what: 'Ask an organizer for a fresh one.',
    main: main('Go home', 'house', K.go('user:Front page')) }));

// ═════════ g-pay · /pay/[reference] (approved drawing pay_maya_fable.html, v3) ═════════
// Stage 1 as shipped, then the Maya pay stage, Maya's own page (drawn plain on purpose), the honest waiting state, Paid.
// The order is a Setnayan plan, so every amount is K.price(): read from the live price table, never typed. No fee line, by ruling.
const P = 'g-pay';
const ITEM = 'Event Pro';
const FOR = `For ${S.event} · ${S.type} · ${S.dateShort}`;
const refBox = (label) => `<div class="rowf" style="border-top:1px solid var(--line);padding-top:12px"><div style="flex:1;min-width:0">${lab(label)}<div class="h3">${sample(REF)}</div></div>${copy('Reference')}</div>`;
const bought = (eye) => `<div class="card pad col-g">${lab(eye)}<div><div class="h2">${ITEM}</div>${q(FOR)}</div><div class="h2">${K.price()}</div>${refBox('Your reference')}</div>`;
const nextStep = (n, w) => `<div class="rowf" style="align-items:flex-start"><b style="flex:none;width:20px">${n}</b><span>${w}</span></div>`;
const badge = (w) => `<span class="q" style="padding:4px 10px;border:1px solid var(--line);border-radius:var(--r-sm);white-space:nowrap">${w}</span>`;
const payFlow =
  K.step(P, 1, `<div class="col-g">${lab('Step 1 of 2')}
<div class="card pad col-g">${lab('You’re paying for')}<div><div class="h2">${ITEM}</div>${q(FOR)}</div><div class="h2">${K.price()}</div>${refBox('Your reference')}
<div class="col-g" style="border-top:1px solid var(--line);padding-top:12px;gap:8px">${lab('What happens next')}${nextStep(1, 'Pay on Maya’s secure page.')}${nextStep(2, 'Come straight back for your receipt — nothing to upload.')}${nextStep(3, 'It switches on the moment it’s paid.')}</div></div>
${main('Continue', 'arrow-right', K.next(P, 2))}
${proto(link('See this page when the read fails', K.next('g-pay-read', 2)))}</div>`) +
  K.step(P, 2, `<div class="col-g">${lab('Step 2 of 2')}
<div>${lab('Pay this exact amount')}<div class="h2">${K.price()}</div></div>
<div class="card pad col-g">${lab('Order summary')}<div class="rowf" style="align-items:flex-start"><div style="flex:1;min-width:0"><b>${ITEM}</b>${q(FOR)}</div><b>${K.price()}</b></div>
<div class="rowf" style="border-top:1px solid var(--line);padding-top:8px"><span class="q" style="flex:1">Reference</span><b>${sample(REF)}</b>${a(ib('copy'), 'aria-label="Copy the reference"', K.toast('Reference copied'))}</div>
<div class="rowf" style="align-items:flex-start"><span class="q" style="flex:1">Billed to</span><div style="text-align:right"><b>${S.hosts[0]}</b>${q(MAIL)}</div></div>
<div class="rowf" style="border-top:1px solid var(--line);padding-top:12px"><b style="flex:1">Total</b><b>${K.price()}</b></div></div>
<div class="col-g" style="gap:8px">${lab('Pay with')}<div class="rowf" style="flex-wrap:wrap">${['QR Ph', 'Apple Pay', 'VISA', 'Mastercard', 'ShopeePay'].map(badge).join('')}</div>${q('You choose one on Maya’s secure page, then come straight back here for your receipt — nothing to upload.')}</div>
<div class="q rowf" style="justify-content:center">${ic('lock', 14)}<span>Secured by Maya · Your receipt arrives here the moment it’s paid.</span></div>
${main(`Pay ${priceIn()}`, null, K.next(P, 3), K.toast('Opening Maya…'))}
${link('Back to step 1', K.next(P, 1))}</div>`) +
  K.step(P, 3, `<div class="col-g">${lab('Maya’s page · their own checkout, drawn plain on purpose')}
<div class="card pad col-g" style="text-align:center">${q('Paying')}<div class="h2">Setnayan</div><div class="h2">${K.price()}</div>${q(sample(REF))}</div>
<div class="card">${fr('Pay with', K.select({ id: 'g-pay-method', options: ['QR Ph', 'Apple Pay or Google Pay', 'Card', 'ShopeePay'] }))}</div>
${q('Their colours, their words. We send the amount and our reference; they send the payer back.')}
${main('Pay on Maya', null, K.next(P, 4))}
${link('Cancel · return to merchant', K.next(P, 2), K.toast('You left Maya before paying. Nothing was charged.'))}</div>`) +
  K.step(P, 4, `<div class="col-g">${bought('What you bought')}
<div class="card pad col-g" style="text-align:center;align-items:center">${ic('loader', 22)}<div class="h2">Checking your payment…</div>${q('We’re asking Maya to confirm it. This takes a few seconds — please keep this page open.')}</div>
${main('Check again', 'refresh-cw', K.next(P, 5), K.toast('Payment received'))}</div>`) +
  K.step(P, 5, `<div class="col-g"><div class="col-g" style="text-align:center;align-items:center;gap:6px">${st('Paid', 'ok')}<div class="h2">${ITEM}</div>${q('This one is settled — there’s nothing left to send. Thank you.')}</div>
<div class="card pad">${lab('Receipt')}${kv('Amount', K.price())}${kv('Paid with', 'QR Ph · through Maya')}${kv('Reference', sample(REF))}${kv('Paid on', sample('5 Dec 2026 · 10:24'))}${kv('Confirmed by', 'Maya · automatically')}</div>
<div class="q rowf">${ic('mail', 14)}<span>A copy is in your email.</span></div>
${main('Open your receipt', 'receipt', K.open('g-receipt'))}
${link('Pay for another order', K.next(P, 1))}</div>`);
const pay =
  K.step('g-pay-read', 1, payFlow) +
  K.step('g-pay-read', 2, `<div class="col-g"><div class="card pad col-g">${lab('Couldn’t check')}<div><div class="h2">${ITEM}</div>${q(FOR)}</div>${kv('Amount', K.readFailed())}
${q('We couldn’t check this payment just now, so please don’t send anything yet.')}</div>
${main('Try again', 'rotate-cw', K.next('g-pay-read', 1))}</div>`);

// ═════════ g-receipt · ONE receipt look for /receipts/[receiptId], /receipts/order/[orderId], /receipts/payment/[paymentId] ═════════
// The shipped slip (receipts/_components/receipt-slip.tsx): wordmark · kind · No. · stamp · amount · when · lines · Total ·
// who paid and how · references · the legal line. One dropdown switches the three kinds; every field of each kind is kept.
const R = 'g-receipt-kind';
const KINDS = ['Transaction receipt', 'Order awaiting payment', 'Payment to a supplier'];
const slip = ({ kind, number, stamp, amount, when, lines, total, vat = false, pairs, refs, legal, actions }) => `<div class="col-g">
<div class="card pad col-g" style="gap:10px">
<div style="text-align:center"><b style="letter-spacing:.3em">SETNAYAN</b>${lab(kind)}${number ? q(`No. ${sample(number)}`) : ''}</div>
<div class="rowf" style="align-items:flex-start"><div style="flex:1;min-width:0"><div class="h2">${amount}</div>${q(when)}</div>${stamp}</div>
<div class="col-g" style="gap:6px;border-top:1px dashed var(--line);padding-top:10px">${lines.map((l) => `<div class="rowf" style="align-items:flex-start"><div style="flex:1;min-width:0">${l.what}${l.detail ? q(l.detail) : ''}</div><span class="q">${l.qty || ''}</span><b>${l.amount}</b></div>`).join('')}
<div class="rowf" style="border-top:1px solid var(--line);padding-top:8px"><b style="flex:1">Total</b><b>${total}</b></div>${vat ? `<div class="q" style="text-align:right">VAT included</div>` : ''}</div>
<div style="border-top:1px dashed var(--line);padding-top:6px">${pairs.map(([k, v]) => kv(k, v)).join('')}</div>
<div class="q">${refs.map((r) => `<div>${r}</div>`).join('')}</div>
<div class="q" style="text-align:center">${legal}</div></div>
${number ? `<div style="display:flex;justify-content:center">${a(btn('Copy receipt no.', { icon: 'copy' }), K.toast('Receipt number copied'))}</div>` : ''}
<div class="col-g" style="gap:8px">${actions}</div></div>`;
const savePdf = main('Save as PDF', 'download', K.toast('Your phone’s print page opens, to save the slip as a PDF'));
const share = (word = 'Link copied — only you can open it.') => plain('Share', 'share', K.toast(word));
const SHOP = S.suppliers[0];
const receipt = `<div class="card">${fr('Receipt for', K.select({ id: 'g-receipt-pick', options: KINDS, views: R }))}</div>
${K.view(R, KINDS[0], slip({ kind: 'Transaction receipt', number: '2026-000128', stamp: st('Paid', 'ok'), amount: K.price(), when: `${sample('5 Dec 2026 · 10:24')} · Maya`,
    lines: [{ what: ITEM, qty: '×1', amount: K.price(), detail: `For ${S.event}` }, { what: 'VAT', amount: K.price() }], total: K.price(), vat: true,
    pairs: [['Paid by', S.hosts[0]], ['Method', `Maya · ref ${sample(REF)}`], ['Logged', sample('5 Dec 2026 10:24')], ['Confirmed', sample('5 Dec 2026 10:24')]],
    refs: [sample('TXN-2026-000128'), sample('S89O-7K2M4X9QTB'), sample(REF)], legal: 'Transaction receipt — not a BIR Official Receipt.',
    actions: savePdf + share() }), true)}
${K.view(R, KINDS[1], slip({ kind: 'Order · awaiting payment', number: 'S89O-7K2M4X9QTB', stamp: st('Awaiting payment', 'warn'), amount: K.price(), when: `Ordered ${sample('5 Dec 2026 · 10:02')}`,
    lines: [{ what: ITEM, qty: '×1', amount: K.price(), detail: `For ${S.event}` }, { what: 'VAT', amount: K.price() }], total: K.price(), vat: true,
    pairs: [['Reference', sample(REF)], ['Then', 'press Pay — it shows where to send it']],
    refs: [sample('S89O-7K2M4X9QTB'), sample(REF)], legal: 'Becomes your transaction receipt once the payment is confirmed.',
    actions: main(`Pay ${priceIn()}`, null, K.open('g-pay')) + share() }))}
${K.view(R, KINDS[2], slip({ kind: 'Payment receipt', number: null, stamp: st('Paid', 'ok'), amount: K.peso(SHOP.paid), when: `Confirmed ${sample('21 Nov 2026')}`,
    lines: [{ what: 'First payment', amount: K.peso(SHOP.paid), detail: `To ${SHOP.n} · for ${S.event}` }], total: K.peso(SHOP.paid),
    pairs: [['Paid by', sample('Bank transfer')], ['Paid on', sample('20 Nov 2026')], ['Confirmed by', `${SHOP.n} · ${sample('21 Nov 2026')}`], ['Paid so far', K.peso(SHOP.paid)], ['What is left', K.peso(SHOP.agreed - SHOP.paid)]],
    refs: [`Reference ${sample('BT-1120-7731')}`], legal: `${SHOP.n} confirmed this payment on Setnayan. This is your record of it, not an official receipt — ${SHOP.n} issues that.`,
    actions: savePdf + share() }))}`;

// ═════════ g-links · the list of every link look (the public menu opens it) ═════════
const door = (id, t, s) => a(row({ t, s, chev: true }), K.open(id));
const links = `<div class="col-g">${q('One look for every link with a code: who sent it, what it is, one button.')}
${lab('Invite')}${rows(door('gl-invite', 'The invitation', 'The link a couple shares · opens the Event Hub'), door('gl-welcome', 'A plus-one’s welcome', `${PLUS}, brought by ${GUEST}`), door('gl-seat', 'Your seat pass', 'From the QR on a table card'))}
${lab('Join')}${rows(door('gl-join', 'Join an event', 'Save this invitation · set a password · you’re in'))}
${lab('Papic')}${rows(door('gl-papic-join', 'Opening your camera', 'The link that forwards to the right camera'), door('gl-papic-me', 'My camera and my photos', 'A guest’s own QR'), door('gl-papic-seat', 'The camera', 'A claimed seat, full screen'), door('gl-papic-claim', 'Claim a photo-crew seat', 'One tap, then the camera'), door('gl-papic-order', 'A guest’s own Papic order', 'No account · the link is the way back'))}
${lab('Crew and live')}${rows(door('gl-crew', 'Join a supplier’s crew', `${S.shop.n} · this event only`), door('gl-cam', 'Join as a live camera', 'A phone becomes a camera of the live stream'))}
${lab('Claim')}${rows(door('gl-claim', 'Claim your profile', 'From a guardian · Loved ones'), door('gl-samahan', 'Join a group', 'An organizer’s link'))}
${lab('Pay and receipts')}${rows(door('g-pay', 'Pay', 'The pay page · Maya first'), door('g-receipt', 'Receipt', 'One look for all three kinds'))}</div>`;

const page = (id, title, sub, body) => ({ id, kind: 'page', title, sub, body });
export const panels = [
  { id: 'g-links', kind: 'sheet', title: 'Links people receive · prototype only', body: links },
  page('gl-invite', 'The invitation', '/[slug]/invite', invite),
  page('gl-welcome', 'A plus-one’s welcome', '/[slug]/welcome', welcome),
  page('gl-seat', 'Your seat pass', '/[slug]/seat', seat),
  page('gl-join', 'Join an event', '/join/[eventId] · confirm · set-password · success', join),
  page('gl-papic-join', 'Opening your camera', '/papic/join/[token]', papicJoin),
  page('gl-papic-me', 'My camera and my photos', '/papic/me/[token]', papicMe),
  page('gl-papic-seat', 'Papic camera', '/papic/seat/[token]', papicSeat),
  page('gl-papic-claim', 'Claim a photo-crew seat', '/papic/claim/[token]', papicClaim),
  page('gl-papic-order', 'Your Papic order', '/papic/order/[token]', papicOrder),
  page('gl-crew', 'Join the crew', '/join/crew/[token]', crew),
  page('gl-cam', 'Live camera', '/panood/cam/[token]', cam),
  page('gl-claim', 'Claim your profile', '/claim/[token]', claim),
  page('gl-samahan', 'Join a group', '/samahan/join/[token]', samahan),
  page('g-pay', 'Pay', '/pay/[reference]', pay),
  page('g-receipt', 'Receipt', '/receipts/… · order · payment', receipt),
];
