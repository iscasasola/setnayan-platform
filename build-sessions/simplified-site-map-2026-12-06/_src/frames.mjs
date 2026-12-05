// The frames: each person's ONE home, and what opens on top of it.
// These are MAP frames. They show where a thing opens from and how; they are not the design of that screen
// (each screen's design is its template or layout board in the house template set, PR #8811).
import { ic, slot, peso, shell, rail, botnav, btn, ib, sel, sheet, rise, toast, hubShell, pubFoot, readFailed } from './house-lib.mjs';

const kt = (k) => `<span class="kt">${k}</span>`;
/** A door row: the word, then how it opens. */
export const door = (word, kind, extra = '') =>
  `<div class="row"><div class="t"><b>${word}</b></div>${extra}${kt(kind)}${ic('chevron-right', 18)}</div>`;
const doors = (...d) => `<div class="card rows">${d.join('')}</div>`;
const surface = (word) => `<div class="surface">${word}</div>`;
const lab = (w) => `<div class="lab">${w}</div>`;
const inp = (value, { ph = false, focus = false } = {}) =>
  `<div class="inp${focus ? ' focus' : ''}"><span${ph ? ' class="ph"' : ''}>${value}</span>${focus ? '<span class="caret"></span>' : ''}</div>`;
const opt = (word, on = false) => `<div class="opt${on ? ' on' : ''}"><span>${word}</span><span class="sp"></span>${on ? ic('check', 18) : ''}</div>`;
const kv = (k, v) => `<div class="kv"><span>${k}</span><span>${v}</span></div>`;

// ───────── HOST ─────────
export const hostToday = () => shell({
  fam: 'ev', on: 'Today', title: 'Today',
  list: doors(
    door('Budget', 'view', `<span class="q num">${peso('lib/budget-truth.ts → resolveEventMoney')}</span>`),
    door('Schedule', 'view'),
    door('Your services', 'sheet'),
    door('Activity', 'sheet'),
    door('Event settings', 'sheet'),
  ),
});
export const hostAccount = () => shell({
  fam: 'ev', on: 'Today', title: 'Today', list: doors(door('Budget', 'view'), door('Schedule', 'view')),
  overlay: sheet({
    title: 'Account',
    body: doors(door('My Home', 'home'), door('Notifications', 'sheet'), door('Profile and settings', 'sheet'), door('Billing and receipts', 'sheet'), door('People and groups', 'view')),
  }),
});
export const hostGuestsSheet = () => shell({
  fam: 'ev', on: 'Guests', title: 'Guests',
  pin: `${sel('Guests · All')}<span class="sp"></span>${ib('settings')}`,
  list: surface('The guest list'),
  overlay: sheet({ title: 'Add a guest', auto: true, body: `${lab('Name')}${inp('Tita Baby Reyes', { focus: true })}`, footer: btn('Add guest', { icon: 'plus', rank: 'main', cls: 'cta' }) }),
});
export const hostRise = () => shell({
  fam: 'ev', on: 'Hub', title: 'Hub', list: surface('The Event Hub Maker'),
  overlay: rise({ title: 'Invitations', body: surface('A full tool: the whole screen is the work. ✕ returns to the tab, exactly where it was.'), footer: btn('Save invitation', { icon: 'check', rank: 'main', cls: 'cta' }) }),
});

// ───────── SUPPLIER ─────────
export const supToday = () => shell({
  fam: 'sup', on: 'Today', title: 'Today',
  list: `${surface('What needs you today')}${doors(door('Notifications', 'sheet'))}`,
});
export const supMenu = () => shell({
  fam: 'sup', on: 'Today', title: 'Today', list: surface('What needs you today'),
  overlay: sheet({ title: 'Menu', body: doors(door('Settings', 'sheet'), door('Team', 'sheet'), door('Plan', 'sheet'), door('Billing and receipts', 'sheet')) }),
});
export const supClientSheet = () => shell({
  fam: 'sup', on: 'Clients', title: 'Clients',
  pin: `${sel('Events')}<span class="sp"></span>${ib('settings')}`,
  list: surface('Events · Dates · Money'),
  overlay: sheet({
    title: 'Carmina &amp; Paolo',
    body: `<div class="card rows">${[['Your booking', peso('event_vendor_money_read, own money only')], ['Their event', kt('sheet')], ['Chat', kt('rise')], ['Contract', kt('sheet')]].map(([a, b]) => `<div class="row"><div class="t"><b>${a}</b></div>${b}${ic('chevron-right', 18)}</div>`).join('')}</div>`,
  }),
});
export const supRise = () => shell({
  fam: 'sup', on: 'Service cards', title: 'Service cards', list: surface('Your cards'),
  overlay: rise({ title: 'New service card', body: surface('The one card maker: new and edit are the same tool.'), footer: btn('Save card', { icon: 'check', rank: 'main', cls: 'cta' }) }),
});

// ───────── ADMIN ─────────
const queue = (word, from) => `<div class="row"><div class="t"><b>${word}</b></div><span class="num">${slot('n waiting', from)}</span>${ic('chevron-right', 18)}</div>`;
export const admFocus = () => shell({
  fam: 'adm', on: '', title: 'Focus',
  list: `<div class="pillin" style="flex:none"><span>Ask or search</span><span class="sp"></span>${ib('search')}</div><div class="card rows">${queue('Payments to confirm', '/admin/payments')}${queue('Papers to verify', '/admin/verify')}${queue('Badge progress', '/admin/offers?view=badges')}</div>`,
});
export const admPlace = () => shell({
  fam: 'adm', on: 'Money', title: 'Money',
  pin: `${sel('To approve · Payments')}<span class="sp"></span>${ib('settings')}`,
  list: surface('One list. The selector picks the view; no second menu on the page.'),
});
export const admSheet = () => shell({
  fam: 'adm', on: 'People', title: 'People', pin: `${sel('Look up · Shops')}`, list: surface('The list'),
  overlay: sheet({ title: 'Lira Catering', body: `<div class="card rows">${door('Details', 'fold')}${door('Plan', 'fold')}${door('Team', 'fold')}</div>`, footer: `${sel('Account actions')}` }),
});

// ───────── VISITOR (light only today, house standard K2.4) ─────────
const LINKS = ['Features', 'Pricing', 'Suppliers', 'Articles', 'Help'];
const pbar = () => `<div class="pbar"><span class="ib menu-b">${ic('menu')}</span><span class="wm">SETNAYAN</span><span class="lk">${LINKS.map((l) => `<span>${l}</span>`).join('')}</span><span class="sp"></span><span class="signin q">Sign in</span><span class="start-s">Start</span></div>`;
const pub = (body, { overlay = '', sticky = '' } = {}) => `<div class="col">${pbar()}<div class="pscroll">${body}</div>${sticky ? `<div class="psticky">${sticky}</div>` : ''}</div>${overlay}`;
const hero = (h1, kick = '') => `<div class="hero short"><span class="pl">photo</span>${kick ? `<div class="kick">${kick}</div>` : ''}<h1>${h1}</h1></div>`;
export const visHome = () => pub(`${hero('The home of every Filipino celebration.')}${btn('Start', { rank: 'main', cls: 'web' })}${pubFoot()}`);
export const visMenu = () => pub(`${hero('The home of every Filipino celebration.')}`, {
  overlay: sheet({ title: 'Menu', auto: true, body: `<div class="card rows">${LINKS.map((l) => `<div class="row"><div class="t"><b>${l}</b></div>${ic('chevron-right', 18)}</div>`).join('')}</div>`, footer: btn('Start', { rank: 'main', cls: 'cta' }) }),
});
export const visFeature = () => pub(`${hero('Live Watch', 'Feature')}${btn('Start', { rank: 'main', cls: 'web' })}<div class="rowf" style="justify-content:center">${btn('Try the control room', { icon: 'play' })}</div>${pubFoot()}`);

// ───────── GUEST (the Event Hub wears the couple's theme: data, never the app look) ─────────
const hubDoors = () => doors(door('Your seat', 'sheet'), door('The venue', 'rise'), door('E-Gifts', 'sheet'), door('Everyone', 'sheet'));
export const guestHub = () => hubShell({ cover: true, on: 'Home', body: hubDoors(), cta: btn('Reply', { rank: 'main', cls: 'cta' }) });
export const guestReply = () => hubShell({
  cover: true, on: 'Home', body: hubDoors(),
  overlay: sheet({ title: 'Will you be there?', auto: true, body: `${opt('Yes, I will be there', true)}${opt("Sorry, I can't make it")}`, footer: btn('Send reply', { icon: 'send', rank: 'main', cls: 'cta' }) }),
});
export const guestSeat = () => hubShell({
  cover: true, on: 'Home', body: hubDoors(),
  overlay: sheet({ title: 'Your seat', auto: true, body: `<div class="card pad">${kv('Table', slot('table', 'lib/seating.ts'))}${kv('Seat', slot('seat', 'lib/seating.ts'))}</div>`, footer: btn('See the venue map', { icon: 'map', cls: 'cta' }) }),
});
export const guestCamera = () => hubShell({
  cover: true, on: 'Camera', body: hubDoors(),
  overlay: rise({ title: 'Camera', body: surface('The one camera. ✕ returns to the Event Hub.') }),
});

// ───────── COORDINATOR / PHOTOGRAPHER: a seat in the same event, never a separate area ─────────
export const coordSeat = () => shell({
  fam: 'ev', on: 'Today', title: 'Today', sub: `<span class="seat">${ic('id-card', 14)}Coordinator seat</span>`,
  list: doors(door('Schedule', 'view'), door('Seat plan', 'view'), door('Suppliers', 'home'), door('Check-in', 'rise'), door('Event details', 'read only')),
});
export const coordAsk = () => shell({
  fam: 'ev', on: 'Guests', title: 'Guests', list: surface('The guest list'),
  overlay: sheet({ title: 'Lira Events asks to open your event', auto: true, body: `<p class="q">They are your booked coordinator.</p>`, footer: `${btn('Allow', { icon: 'check', rank: 'main', cls: 'cta' })}${btn('Not now', { cls: 'cta' })}` }),
});
export const coordFromShop = () => shell({
  fam: 'sup', on: 'Clients', title: 'Clients', pin: `${sel('Events')}`, list: surface('Events · Dates · Money'),
  overlay: sheet({ title: 'Carmina &amp; Paolo', body: doors(door('Their event', 'sheet'), door('Day-of console', 'rise'), door('Chat', 'rise')) }),
});
export const photoRise = () => shell({
  fam: 'sup', on: 'Clients', title: 'Clients', list: surface('Events'),
  overlay: rise({ title: 'Photos for this event', body: surface('Supplier Papic and the event album, on the booked event.') }),
});

// ───────── FLOWS ─────────
// W2 · a link with a token
const centerCard = (h, line, foot = '') => `<div class="col"><div class="pbar"><span class="wm" style="padding-left:12px">SETNAYAN</span></div><div class="center"><h2 class="h2" style="font-size:22px">${h}</h2>${line ? `<p class="q" style="font-size:15px">${line}</p>` : ''}</div>${foot ? `<div class="cta-bar">${foot}</div>` : ''}</div>`;
export const tokValid = () => guestReply();
export const tokEnded = () => centerCard('This link has ended', 'Ask Carmina and Paolo for a new one.');
export const tokUsed = () => centerCard('This link was already used', '', btn('Sign in', { rank: 'main', cls: 'cta' }));

// W9 · start an event
const stepShell = (n, of, h, body, foot) => `<div class="col"><div class="topbar">${ib('chevron-left')}<span class="sp"></span><span class="q">${n} of ${of}</span></div><div class="step"><div class="prog"><i style="width:${Math.round((n / of) * 100)}%"></i></div><h2>${h}</h2>${body}</div><div class="cta-bar">${foot}</div></div>`;
export const evKind = () => stepShell(1, 3, 'What are you planning?', `${opt('Wedding', true)}${opt('Birthday')}${opt('Debut')}<span class="kt" style="align-self:flex-start">list from event_type_vocab</span>`, btn('Continue', { rank: 'main', cls: 'cta', after: 'arrow-right' }));
export const evWhen = () => stepShell(2, 3, 'When is it?', inp('March 13, 2027', { focus: true }), `${btn('Continue', { rank: 'main', cls: 'cta', after: 'arrow-right' })}${btn('Not yet', { cls: 'cta' })}`);
export const evName = () => stepShell(3, 3, 'What should we call it?', inp('Carmina &amp; Paolo', { focus: true }), btn('See your event', { rank: 'main', cls: 'cta', after: 'arrow-right' }));
export const evSee = () => shell({ fam: 'ev', on: 'Today', title: 'Today', list: doors(door('Budget', 'view'), door('Schedule', 'view'), door('Your services', 'sheet')), cta: btn('Save your event', { icon: 'check', rank: 'main', cls: 'cta' }) });
export const evSave = () => shell({
  fam: 'ev', on: 'Today', title: 'Today', list: doors(door('Budget', 'view'), door('Schedule', 'view')),
  overlay: sheet({ title: 'Save your event', auto: true, body: `${lab('Email')}${inp('you@example.com', { ph: true, focus: true })}`, footer: btn('Continue', { rank: 'main', cls: 'cta', after: 'arrow-right' }) }),
});

// W10 · one chat thread, every seat
const quoteCard = (state, action) => `<div class="ccard"><div class="top">${ic('receipt-text', 18)}<b>Quote</b><span class="st ${state === 'Sent' ? 'q' : 'acc'}">${state}</span></div>${kv('Catering', `<span class="num">${peso('lib/chat-cards.ts')}</span>`)}${action}</div>`;
const thread = (fam, who, msgs, card, { overlay = '', seat = '' } = {}) => {
  const body = `<div class="rise" style="position:relative;flex:1;z-index:0"><div class="rb">${ib('chevron-left')}<h2>${who}${seat ? `<small>${seat}</small>` : ''}</h2>${ib('ellipsis')}</div><div class="thread">${msgs.map(([me, t]) => `<div class="bub${me ? ' me' : ''}">${t}</div>`).join('')}${card}</div><div class="compose">${ib('plus', 'fill')}<div class="pillin"><span>Message</span><span class="sp"></span>${ib('send')}</div></div></div>`;
  return `${rail(fam, fam === 'sup' ? 'Clients' : 'Suppliers')}<div class="col">${body}</div>${overlay}`;
};
const ASK = 'Shall I send the quote?';
const YES = 'Yes please, send it over.';
export const chatHost = () => thread('ev', 'Lira Catering', [[0, ASK], [1, YES]], quoteCard('New', btn('Open quote', { rank: 'main' })));
export const chatSupTool = () => thread('sup', 'Carmina &amp; Paolo', [[1, ASK], [0, YES]], '', {
  overlay: sheet({ title: 'Send a quote', auto: true, body: `<div class="card pad">${kv('Service card', 'Catering')}${kv('Amount', `<span class="num">${peso('the service card, lib/chat-cards.ts')}</span>`)}</div>`, footer: btn('Send quote', { icon: 'send', rank: 'main', cls: 'cta' }) }),
});
export const chatSup = () => thread('sup', 'Carmina &amp; Paolo', [[1, ASK], [0, YES]], quoteCard('Sent', ''));
export const chatCoord = () => thread('ev', 'Lira Catering', [[1, 'What time should we load in?'], [0, 'Call time is 2 pm at the venue.']], '', { seat: 'Coordinator seat' });
export const chatGroup = () => thread('ev', 'Reyes family', [[0, 'Who is bringing dessert?'], [1, 'I can bring the cake.']], '');

// W11 · one door to sign in
const authCard = (h, body, foot) => `<div class="col"><div class="pbar"><span class="ib">${ic('chevron-left')}</span><span class="wm">SETNAYAN</span></div><div class="step" style="padding-top:24px"><h2>${h}</h2>${body}</div><div class="cta-bar">${foot}</div></div>`;
export const inEmail = () => authCard('Sign in or sign up', `${lab('Email')}${inp('you@example.com', { ph: true, focus: true })}`, btn('Continue', { rank: 'main', cls: 'cta', after: 'arrow-right' }));
export const inKnown = () => authCard('Enter your password', `${lab('Password')}${inp('••••••••', { focus: true })}`, `${btn('Sign in', { rank: 'main', cls: 'cta' })}${btn('Forgot password', { rank: 'link' })}`);
export const inNew = () => authCard('How should we call you?', inp('Carmina', { focus: true }), btn('Continue', { rank: 'main', cls: 'cta', after: 'arrow-right' }));

// W12 · one receipt look
const slip = (what, status, tone, foot, paper = false) => {
  const s = `<div class="slip${paper ? ' paper' : ''}"><div class="wm">SETNAYAN</div><div class="lab">${what}</div><div class="amt num">${peso('lib/php.ts → formatPhp', true)}</div>${kv('Status', `<span class="st ${tone}">${status}</span>`)}${kv('Reference', slot('S89… id', 'public.generate_public_id'))}${kv('For', slot('what was bought', 'orders / payments'))}${kv('Date', slot('date', 'payments'))}</div>`;
  return `<div class="col"><div class="topbar">${ib('chevron-left')}<span class="sp"></span>${foot ? ib('printer') : ''}</div><div class="main" style="padding:0 16px;gap:12px">${s}</div>${foot ? `<div class="cta-bar">${foot}</div>` : ''}</div>`;
};
export const rcOrder = () => slip('Order', 'To pay', 'warn', btn('Pay now', { rank: 'main', cls: 'cta' }));
export const rcPaid = () => slip('Receipt', 'Paid', 'ok', btn('Print receipt', { icon: 'printer', cls: 'cta' }));
export const rcPayment = () => slip('Payment to a supplier', 'Paid', 'ok', btn('Print receipt', { icon: 'printer', cls: 'cta' }));
export const rcFailed = () => `<div class="col"><div class="topbar">${ib('chevron-left')}</div><div class="main" style="padding:0 16px;gap:12px"><div class="slip"><div class="wm">SETNAYAN</div><div class="lab">Receipt</div><div class="amt">${readFailed("Couldn't read")}</div><p class="q">The amount is not shown until it can be read.</p></div></div><div class="cta-bar">${btn('Try again', { icon: 'rotate-cw', rank: 'main', cls: 'cta' })}</div></div>`;

// W13 · an email link lands on the right sheet
export const mail = () => `<div class="col"><div class="letter"><div class="from">From Setnayan · to Lira Catering</div><h2 class="h2">Carmina &amp; Paolo sent you a message</h2><p>"Yes please, send it over."</p><div>${btn('Open chat', { rank: 'main' })}</div></div></div>`;
export const mailToday = () => shell({ fam: 'sup', on: 'Clients', title: 'Clients', pin: `${sel('Events')}`, list: `<div class="card rows">${['Carmina &amp; Paolo', 'Ana and Miguel', 'Reyes debut'].map((n) => `<div class="row"><div class="t"><b>${n}</b></div>${ic('chevron-right', 18)}</div>`).join('')}</div>` });
export const mailTarget = () => chatSup();
export const mailToast = () => toast('Saved', { undo: true });
export { botnav };
