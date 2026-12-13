// Board 1 · The chat thread. Host, supplier and event group chat already share one kit (thread-kit.ts); this board
// draws that one thread with its four states at both sizes, each role's differences, and the supplier's client page.
import { strip, section, btn, ib, st, sk, slot, peso, count, ic, errorState, readFailed, sheet, rise } from './ht.mjs';
import { board8, shell, phoneStates, wideStates, pair, one, nowFig, nowView, routes, li, code } from './lib8.mjs';

const CSS = `
.cx{flex:1;min-height:0;display:flex}
.cl{display:none;flex:0 0 360px;min-width:0;flex-direction:column;gap:8px;padding:0 16px 16px;border-right:1px solid var(--line);overflow:hidden}
.cl h2{font-size:22px;font-weight:700;letter-spacing:-.01em;padding:4px 4px 0}
.ct{flex:1;min-width:0;display:flex;flex-direction:column;position:relative;background:var(--page)}
.c3{display:none;flex:0 0 420px;min-width:0;flex-direction:column;gap:12px;padding:16px;border-left:1px solid var(--line);overflow:hidden}
@container (min-width:701px){.cl{display:flex}}
@container (min-width:1000px){.c3{display:flex}.chd.band{background:none}}
.chd{display:flex;align-items:center;gap:8px;min-height:60px;padding:6px 8px;flex:none;border-bottom:1px solid var(--line)}
.chd .t{flex:1;min-width:0}.chd .t b{display:flex;align-items:center;gap:4px;font-size:16px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.chd .t>span{display:block;font-size:12px;color:var(--ink3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cnote{display:flex;align-items:flex-start;gap:8px;margin:8px 12px 0;padding:8px 12px;border-radius:var(--r-sm);background:var(--tile);font-size:12.5px;color:var(--ink2);flex:none;line-height:1.35}
.cnote b{color:var(--ink)}.cnote svg{flex:none;margin-top:1px}
.cpin{display:flex;align-items:center;gap:8px;margin:8px 12px 0;padding:8px 12px;border-radius:var(--r-sm);border:1px solid var(--line);background:var(--card);font-size:13px;flex:none}
.cpin .t{flex:1;min-width:0}.cpin .t b{display:block;font-weight:600}.cpin .t>span{color:var(--ink3);font-size:12px}
.cs{flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;gap:4px;padding:12px}
.cs.top{justify-content:flex-start}
.ctime{align-self:center;font-size:11px;color:var(--ink3);padding:6px 0 2px}
.csys{align-self:center;font-size:12px;color:var(--ink3);text-align:center;max-width:80%;padding:4px 0}
.bb{max-width:76%;padding:8px 12px;border-radius:18px;font-size:15px;line-height:1.35}
.bb.th{align-self:flex-start;background:var(--card);border:1px solid var(--line)}
.bb.me{align-self:flex-end;background:var(--acc);color:var(--on-acc)}
.bb.me.pend{opacity:.55}
.bb.gh{background:var(--wash);border:0;color:transparent}
.bwho{font-size:11px;color:var(--ink3);padding:4px 12px 0}
.last{align-self:flex-end;font-size:11px;color:var(--ink3);padding:0 4px}
.last.bad{color:var(--danger);font-weight:600;display:flex;gap:8px;align-items:center}
.last.bad u{color:var(--link)}
.ccard{align-self:flex-start;width:min(300px,86%);border-radius:var(--r-md);background:var(--card);border:1px solid var(--line);padding:12px;display:flex;flex-direction:column;gap:8px;font-size:14px}
.ccard.me{align-self:flex-end}
.ccard .eb{font-size:11px;color:var(--ink3);letter-spacing:.04em;text-transform:uppercase;font-family:var(--f-mono)}
.ccard .ln{display:flex;justify-content:space-between;gap:12px;color:var(--ink2)}
.ccard .tot{display:flex;justify-content:space-between;gap:12px;font-weight:700;border-top:1px solid var(--line);padding-top:8px}
.ccard .acts{display:flex;gap:8px;flex-wrap:wrap}
.ccard.gh{min-height:120px;background:var(--wash);border:0}
.cdeg{margin:0 0 4px;padding:8px 12px;border-radius:var(--r-sm);background:color-mix(in srgb,var(--warn) 14%,var(--card));font-size:12.5px;line-height:1.35;color:var(--ink)}
.cmp{flex:none;padding:8px 16px 12px;display:flex;flex-direction:column;gap:8px}
.cbox{display:flex;align-items:center;gap:4px;min-height:48px;padding:0 6px;border-radius:999px;background:var(--card);border:1px solid var(--line)}
.cbox .f{flex:1;min-width:0;font-size:16px;color:var(--ink3);padding:0 4px}
.cbox .f.ink{color:var(--ink)}
.cbox .ib{width:36px;height:36px}
.cbox .snd{width:36px;height:36px;border-radius:999px;display:grid;place-items:center;background:var(--ink);color:var(--page);flex:none}
.cwait{flex:none;padding:12px 16px 16px;display:flex;flex-direction:column;gap:8px;border-top:1px solid var(--line);font-size:14px;color:var(--ink2);line-height:1.4}
.qr{display:flex;gap:8px;overflow:hidden}
.qr span{flex:none;height:32px;display:inline-flex;align-items:center;padding:0 12px;border-radius:999px;border:1px solid var(--line);font-size:13px;white-space:nowrap}
.faces{display:flex;align-items:center;gap:8px;margin:8px 12px 0;font-size:12px;color:var(--ink3);flex:none}
.faces .av{width:24px;height:24px;font-size:10px;margin-left:-10px;border:2px solid var(--page)}.faces .av:first-child{margin-left:0}
.strip4{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:8px 12px 0;flex:none}
.strip4 div{border-radius:var(--r-sm);background:var(--card);border:1px solid var(--line);padding:8px;min-width:0}
.strip4 b{display:block;font-size:11px;color:var(--ink3);font-weight:500}.strip4 div>span{font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}
.lrow{display:flex;align-items:center;gap:12px;min-height:64px;padding:6px 8px;border-radius:var(--r-sm)}
.lrow.on{background:var(--tile)}
.lrow .av{width:44px;height:44px;font-size:14px}
.lrow .t{flex:1;min-width:0}.lrow .t b{display:block;font-size:15px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lrow .t>span{display:block;font-size:13px;color:var(--ink3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lrow.un .t b{font-weight:700}.lrow.un .t>span{color:var(--ink)}
.dot{width:10px;height:10px;border-radius:999px;background:var(--acc);flex:none}
.pl{display:flex;gap:8px;align-items:center;padding:0 4px}
.kvr{display:flex;justify-content:space-between;gap:12px;font-size:14px;padding:8px 0;border-top:1px solid var(--line)}
.kvr:first-child{border-top:0}.kvr span{color:var(--ink3)}
.pls{display:flex;flex-direction:column}
.pls .mi{border-radius:var(--r-sm)}
.pls .mi small{display:block;font-size:12px;color:var(--ink3)}
.pls .mi div{flex:1;min-width:0}
`;

// rail + top bar lifted from the shared shell, so the wide frames wear the same console
const part = (fam, on, re) => (shell({ fam, on, title: 'x', body: '' }).match(re) || [''])[0];
const rail = (fam, on) => part(fam, on, /<aside class="rail">.*?<\/aside>/s);
const topbar = (fam, on) => part(fam, on, /<div class="topbar">.*?<\/div>(?=<div class="mast">)/s);
const chatShell = (fam, { list = '', thread, third = '', overlay = '' }) =>
  `${rail(fam, fam === 'ev' ? 'Suppliers' : 'Clients')}<div class="col"><div class="band only-wide">${topbar(fam, fam === 'ev' ? 'Suppliers' : 'Clients')}</div><div class="cx"><section class="cl">${list}</section><section class="ct">${thread}</section>${third ? `<section class="c3">${third}</section>` : ''}</div>${overlay}</div>`;

function chatThread() {
  const av = (i) => `<span class="av">${i}</span>`;
  const head = ({ ini, name, line, actions = ib('ellipsis-vertical'), back = true, caret = false }) =>
    `<div class="chd band">${back ? ib('chevron-left') : ''}${av(ini)}<div class="t"><b>${name}${caret ? ic('chevron-down', 16) : ''}</b><span>${line}</span></div>${actions}</div>`;
  const me = (w, cls = '') => `<div class="bb me${cls}">${w}</div>`;
  const th = (w) => `<div class="bb th">${w}</div>`;
  const time = (w) => `<span class="ctime">${w}</span>`;
  const last = (w) => `<span class="last">${w}</span>`;
  const box = (o = {}) => `<div class="cbox">${ib('plus')}<span class="f${o.typed ? ' ink' : ''}">${o.typed || o.ph || 'Message'}</span>${o.typed ? '' : `${ib('camera')}${ib('image')}`}${ib('paperclip')}<span class="snd">${ic(o.typed ? 'send' : 'mic', 18)}</span></div>`;
  const composer = (o = {}) => `<div class="cmp">${o.quick ? `<div class="qr"><span>Yes, that date is open</span><span>Let me check and get back to you</span><span>Thank you!</span></div>` : ''}${box(o)}</div>`;
  const quote = (o = {}) => `<div class="ccard${o.mine ? ' me' : ''}"><span class="eb">Quote · version ${'<span class="slot">n</span>'}${o.badge ? ` · ${o.badge}` : ''}</span><div class="ln"><span>Buffet for ${'<span class="slot">n</span>'} guests</span>${peso('line', 0)}</div><div class="ln"><span>Mobile bar</span>${peso('line', 0)}</div><div class="tot"><span>Total</span>${o.masked ? '<span>₱ — hosts only</span>' : peso('quote total', 0)}</div><div class="acts">${o.mine ? `${btn('View quote', { rank: 'neutral' })}${btn('Update this quote', { rank: 'link' })}` : `${btn('Book Lira Catering', { icon: 'check', rank: 'main' })}${btn('See the quote', { rank: 'neutral' })}`}</div></div>`;

  // ───── host ↔ supplier, the host's side ─────
  const hostHead = (o = {}) => head({ ini: 'LC', name: 'Lira Catering', line: o.ghost ? sk(150, 10) : `Catering · ${slot('day', 'event date')} · ~${'<span class="slot">n</span>'} guests`, actions: o.booked ? `${ib('phone')}${ib('video')}${ib('ellipsis-vertical')}` : ib('ellipsis-vertical') });
  const peace = `<div class="cnote">${ic('shield', 16)}<span><b>Plan with peace of mind.</b> ${slot('the shipped line', 'host thread notice')}</span>${ic('x', 16)}</div>`;
  const hostStream = `${time('Tue 2:14 PM')}${me('Hi! Is 14 February still open for a garden wedding?')}${th('Yes, it is. Here is a quote for what you asked about.')}${quote({ badge: 'Updated' })}${time('Today 9:02 AM')}${me('Thank you. Can the bar stay one more hour?')}${last('Seen')}`;
  const hostFull = chatThreadOf('ev', { head: hostHead(), notice: peace, stream: hostStream, composer: composer() });
  const hostEmpty = chatThreadOf('ev', { head: hostHead(), notice: peace, stream: `<span class="csys">No messages yet — say hi to break the ice.</span>`, composer: composer() });
  const failedThread = (fam) => chatThreadOf(fam, { head: `<div class="chd band">${ib('chevron-left')}<div class="t"><b>Chat</b></div></div>`, stream: errorState({ broke: 'Couldn’t load this chat', kept: 'Nothing was sent or removed. Your messages are still here.' }), top: true, composer: '' });
  const loadingThread = (fam, h) => chatThreadOf(fam, { head: h, stream: `<div class="bb th gh" style="width:60%">.</div><div class="bb me gh" style="width:48%">.</div><div class="ccard gh"></div><div class="bb me gh" style="width:66%">.</div><div class="bb th gh" style="width:40%">.</div>`, composer: composer() });
  const hostLoading = loadingThread('ev', hostHead({ ghost: true }));

  function chatThreadOf(fam, o) {
    return chatShell(fam, {
      list: o.list === undefined ? inbox(fam) : o.list,
      thread: `${o.head}${o.notice || ''}${o.pinned || ''}<div class="cs${o.top ? ' top' : ''}">${o.stream}</div>${o.composer}`,
      third: o.third || '', overlay: o.overlay || '',
    });
  }
  // the one list beside the thread from 701
  function inbox(fam, o = {}) {
    const lrow = (ini, name, prev, cls = '', dot = false) => `<div class="lrow${cls}">${av(ini)}<div class="t"><b>${name}</b><span>${prev}</span></div>${dot ? '<span class="dot"></span>' : ''}</div>`;
    const rowsHtml = o.ghost
      ? [1, 2, 3, 4].map(() => `<div class="lrow"><span class="av"></span><div class="t">${sk(150, 13)}${sk(210, 11, 'margin-top:6px')}</div></div>`).join('')
      : o.failed ? `<div class="card rfrow">${ic('circle-alert')}<div class="t"><b>${fam === 'ev' ? 'We couldn’t load your chats just now.' : 'Couldn’t load your chats'}</b><span>This does not mean you have none. Try again in a moment.</span></div></div>`
        : fam === 'ev'
          ? `${lrow('LC', 'Lira Catering', 'You: Thank you. Can the bar stay one more hour? · 9:02 AM', ' on')}${lrow('SP', 'Studio Pilak', 'Sent a quote · Mon', ' un', true)}${lrow('All', 'General', 'Tita Baby: See you all on Saturday · Sun')}`
          : `${lrow('CP', 'Carmina &amp; Paolo · Wedding', 'Thank you. Can the bar stay one more hour? · 9:02 AM', ' on un', true)}${lrow('RD', 'Remy’s 80th · Birthday', 'You: Sent a quote · Mon')}${lrow('BR', 'Ben and Ria · Wedding', 'New inquiry · Sun', ' un', true)}`;
    return `<h2>Chats</h2><div class="pl"><span class="chip" style="background:var(--ink);color:var(--page)">All</span><span class="chip">Unread ${o.ghost || o.failed ? '' : `(${'<span class="slot">n</span>'})`}</span><span class="sp"></span>${ib('search')}${fam === 'ev' ? ib('square-pen') : ''}</div>${rowsHtml}`;
  }
  const hostFailed = failedThread('ev');

  // ───── the supplier's side ─────
  const supHead = (o = {}) => head({ ini: 'CP', name: 'Carmina &amp; Paolo', line: o.ghost ? sk(160, 10) : `Wedding · ${slot('day', 'event date')} · Planning for ${'<span class="slot">n</span>'} guests`, actions: `<span class="badge">Customer</span>${ib('ellipsis-vertical')}` });
  const priv = `<div class="cnote">${ic('lock', 16)}<span><b>Everything you need for this event is already in Setnayan</b> — their profile and this conversation carry it. Never ask for private info in chat. <u>More</u></span></div>`;
  const supStream = `${time('Tue 2:14 PM')}${th('Hi! Is 14 February still open for a garden wedding?')}${me('Yes, it is. Here is a quote for what you asked about.')}${quote({ mine: true, badge: 'Waiting for them' })}${time('Today 9:02 AM')}${th('Thank you. Can the bar stay one more hour?')}`;
  const supFull = chatThreadOf('sup', { head: supHead(), notice: priv, stream: supStream, composer: composer({ quick: true }) });
  const supEmpty = chatThreadOf('sup', { head: supHead(), notice: priv, stream: `<span class="csys">No messages yet — say hi to break the ice.</span>`, composer: composer() });
  const supFailed = failedThread('sup');
  const supLoading = loadingThread('sup', supHead({ ghost: true }));

  // ───── particular states (all shipped words) ─────
  const notSent = chatThreadOf('ev', { head: hostHead(), stream: `${time('Today 9:02 AM')}${th('We can add an hour to the bar.')}${me('Please add it. Thank you!', ' pend')}<span class="last bad">Not sent — ${'<span class="slot">reason</span>'} <u>Try again</u></span>`, composer: composer() });
  const sending = chatThreadOf('ev', { head: hostHead(), stream: `${time('Today 9:02 AM')}${th('We can add an hour to the bar.')}${me('Please add it. Thank you!', ' pend')}${last('Sending…')}`, composer: composer({ typed: 'One more thing' }) });
  const degraded = chatThreadOf('ev', { head: hostHead(), stream: `<div class="cdeg">Some quote or appointment cards in this conversation couldn’t be loaded, so they’re missing below. <b>Nothing has been withdrawn or cancelled</b> — reload to see them.</div>${time('Tue 2:14 PM')}${me('Hi! Is 14 February still open for a garden wedding?')}${th('Yes, it is. Here is a quote for what you asked about.')}${time('Today 9:02 AM')}${me('Thank you. Can the bar stay one more hour?')}${last('Delivered')}`, composer: composer() });
  const hostWaiting = chatThreadOf('ev', { head: hostHead(), stream: `${time('Today 9:02 AM')}${me('Hi! Is 14 February still open for a garden wedding?')}${me('We are about 120 guests, in Tagaytay.')}${last('Delivered')}`, composer: `<div class="cwait"><span>Follow-up sent. Waiting for Lira Catering to accept before your chat opens. We’ll notify you the moment they reply.</span>${btn('Withdraw inquiry', { rank: 'neutral' })}</div>` });
  const supPending = chatThreadOf('sup', {
    head: supHead(),
    pinned: `<div class="cpin"><div class="t"><b>Their ask</b><span>Catering · ${slot('day', 'event date')} · ${'<span class="slot">n</span>'} guests</span></div>${btn('Ask a question', { rank: 'link' })}</div>`,
    stream: `${time('Today 9:02 AM')}${th('Hi! Is 14 February still open for a garden wedding?')}`,
    composer: `<div class="cwait"><span><b>New inquiry.</b> Say yes to talk — nothing is booked yet.</span><div class="rowf">${btn('Talk to them', { icon: 'message-circle', rank: 'main' })}${btn('Decline', { icon: 'x', rank: 'neutral' })}</div></div>`,
  });
  const blocked = chatThreadOf('ev', { head: hostHead(), stream: `${time('Tue 2:14 PM')}${th('Hello.')}`, composer: `<div class="cwait"><span>You blocked this person. Unblock from the ⋯ menu to message again.</span></div>` });
  const booked = chatThreadOf('ev', {
    head: hostHead({ booked: true }),
    pinned: `<div class="cpin">${ic('wallet', 18)}<div class="t"><b>Reservation fee · ${peso('step amount', 0)}</b><span>Due ${slot('day', 'payment plan')} · Waiting for you</span></div>${btn('Record payment', { rank: 'main' })}</div>`,
    stream: `${time('Today 9:02 AM')}<span class="csys">Setnayan · Booked ✓</span>${th('Thank you for booking us! We will send the tasting dates this week.')}${me('Looking forward to it.')}${last('Seen')}`,
    composer: composer(),
  });
  const coord = chatThreadOf('ev', { head: hostHead(), stream: `${time('Tue 2:14 PM')}${th('Here is a quote for what you asked about.')}${quote({ masked: true, badge: 'Updated' })}<span class="bwho">Ana · coordinator</span>${th('I will check the menu with the hosts.')}`, composer: composer() });

  const plus = (rowsList, title = 'Add to this chat') => sheet({ title, body: `<div class="pls">${rowsList.map(([i, t, s]) => `<div class="mi">${ic(i)}<div>${t}${s ? `<small>${s}</small>` : ''}</div></div>`).join('')}</div>` });
  const hostPlus = chatThreadOf('ev', { head: hostHead({ booked: true }), stream: hostStream, composer: composer(), overlay: plus([['reply', 'Counter'], ['wallet', 'Payment plan'], ['calendar', 'Dates &amp; times'], ['pin', 'Decision'], ['vote', 'Poll'], ['images', 'Photos &amp; files'], ['camera', 'Camera'], ['receipt', 'Log a payment']]) });
  const supPlus = chatThreadOf('sup', { head: supHead(), stream: supStream, composer: composer(), overlay: plus([['file-text', 'Make a quote'], ['gift', 'Drop an offer'], ['wallet', 'Payment plan'], ['hand-coins', 'Ask for a payment'], ['calendar', 'Dates &amp; times'], ['images', 'Photos &amp; files'], ['pin', 'Decision'], ['vote', 'Poll'], ['clipboard-list', 'Form']]) });
  const menu = (fam, h, rowsList) => chatThreadOf(fam, { head: h, stream: fam === 'ev' ? hostStream : supStream, composer: composer(), overlay: sheet({ title: 'About this chat', body: `<div class="pls">${rowsList.map(([i, t]) => `<div class="mi">${ic(i)}<div>${t}</div></div>`).join('')}</div>` }) });
  const hostMenu = menu('ev', hostHead({ booked: true }), [['file-text', 'Quote'], ['wallet', 'Payments'], ['paperclip', 'Files'], ['calendar', 'Schedule'], ['info', 'Booking details'], ['flag', 'Report this conversation'], ['ban', 'Block this person']]);
  const report = chatThreadOf('ev', { head: hostHead(), stream: hostStream, composer: composer(), overlay: sheet({ title: 'Report', body: `<div class="pls">${['Spam or a scam', 'Harassment or hate', 'Nudity or sexual content', 'Violence or threats', 'Not related to my event', 'Something else'].map((t, i) => `<div class="mi">${ic(i === 0 ? 'circle-check' : 'circle')}<div>${t}</div></div>`).join('')}</div><div class="inp"><span style="color:var(--ink3)">Add details (optional)</span></div><span class="q">Our team reviews every report.</span>`, footer: btn('Send report', { icon: 'flag', rank: 'main', cls: 'cta' }) }) });

  // ───── event group chat ─────
  const grpHead = (o = {}) => head({ ini: 'All', name: 'General', caret: true, line: `${'<span class="slot">n</span>'} inside · hosts + everyone attending`, actions: o.menu ? ib('ellipsis-vertical') : '' });
  const faces = `<div class="faces"><span style="display:flex">${av('CP')}${av('TB')}${av('JR')}</span><span>Group chat · ${'<span class="slot">n</span>'} inside</span><span class="sp"></span>${ib('plus')}</div>`;
  const grpStream = `${time('Sun 6:40 PM')}<span class="bwho">Tita Baby</span>${th('See you all on Saturday!')}<span class="bwho">Jun · Lira Catering</span>${th('Our team arrives at 2 PM for setup.')}${me('Thank you, everyone.')}${last('Seen by Tita Baby and Jun')}`;
  const group = chatShell('ev', { list: inbox('ev'), thread: `${grpHead({ menu: true })}${faces}<div class="cs">${grpStream}</div>${composer()}` });
  const groupMenu = chatShell('ev', { list: inbox('ev'), thread: `${grpHead({ menu: true })}${faces}<div class="cs">${grpStream}</div>${composer()}`, overlay: sheet({ title: 'About this chat', body: `<div class="pls">${[['flag', 'Report this conversation'], ['log-out', 'Leave this chat']].map(([i, t]) => `<div class="mi">${ic(i)}<div>${t}</div></div>`).join('')}</div>` }) });
  const groupPlus = chatShell('ev', { list: inbox('ev'), thread: `${grpHead({ menu: true })}${faces}<div class="cs">${grpStream}</div>${composer()}`, overlay: plus([['pin', 'Decision', 'Pin a topic until it is settled'], ['vote', 'Poll', 'Everyone in the group picks']]) });

  // ───── the supplier's client page: one chat that holds everything ─────
  const strip4 = (o = {}) => `<div class="strip4">${[['Quote', o.ghost ? sk(50, 12) : o.unread ? '—' : 'Sent'], ['Next', o.ghost ? sk(50, 12) : 'Tasting'], ['Forms', o.ghost ? sk(30, 12) : '<span class="slot">n</span>'], ['Decisions', o.ghost ? sk(30, 12) : '<span class="slot">n</span>']].map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join('')}</div>`;
  const clientHead = head({ ini: 'CP', name: 'Carmina &amp; Paolo', line: `Wedding · ${slot('day', 'event date')}`, actions: `${btn('More', { rank: 'neutral', after: 'chevron-down' })}` });
  const theirEvent = `<span class="h2">Details</span><div class="card pad">${[['Date', slot('day', 'events')], ['Venue', slot('venue', 'events')], ['Guests', `${'<span class="slot">n</span>'} · ${slot('basis', 'headcount_basis')}`], ['Asked about', 'Catering · Mobile bar']].map(([a, b]) => `<div class="kvr"><span>${a}</span><b>${b}</b></div>`).join('')}</div><div class="card rows"><div class="fold">${ic('users')}<div class="t"><b>Who is hosting</b></div>${ic('chevron-down', 18)}</div><div class="fold">${ic('clipboard-list')}<div class="t"><b>What they answered</b></div>${ic('chevron-down', 18)}</div><div class="fold">${ic('utensils')}<div class="t"><b>Their event day</b></div>${ic('chevron-down', 18)}</div></div>`;
  const client = (o = {}) => chatShell('sup', { list: inbox('sup'), thread: `${clientHead}${strip4(o)}<div class="cs">${o.stream || supStream}</div>${composer({ quick: !o.stream })}`, third: theirEvent, overlay: o.overlay || '' });
  const clientChat = client();
  const clientMore = client({ overlay: sheet({ title: 'Carmina &amp; Paolo', body: `<div class="pls">${[['message-circle', 'Chat'], ['info', 'Details'], ['wallet', 'Book &amp; Budget'], ['calendar', 'Schedule'], ['paperclip', 'Files'], ['layout-grid', 'Hub', 'Once booked'], ['flag', 'Report']].map(([i, t, s]) => `<div class="mi">${ic(i)}<div>${t}${s ? `<small>${s}</small>` : ''}</div>${ic('chevron-right', 18)}</div>`).join('')}</div>` }) });
  const clientDetails = client({ overlay: rise({ title: 'Details', body: theirEvent.replace('<span class="h2">Details</span>', '') }) });
  const foldsAlt = chatShell('sup', { list: inbox('sup'), thread: `${clientHead}<div class="cs top" style="gap:12px"><div class="card rows">${[['message-circle', 'Chat', 'Thank you. Can the bar stay one more hour?'], ['info', 'Details', 'Date, venue, guests'], ['wallet', 'Book &amp; Budget', 'Quote sent'], ['calendar', 'Schedule', 'Tasting'], ['paperclip', 'Files', '<span class="slot">n</span> files'], ['layout-grid', 'Hub', 'Once booked'], ['flag', 'Report', '']].map(([i, t, s]) => `<div class="fold">${ic(i)}<div class="t"><b>${t}</b><span>${s}</span></div>${ic('chevron-down', 18)}</div>`).join('')}</div></div>` });

  const note = {
    full: 'A full-screen takeover on a phone, as shipped. Head, one notice, the stream with its cards, one round box.',
    empty: 'Shipped words. The box is ready; nothing else is drawn.',
    failed: 'No thread-level failure screen ships today (a failed read falls to the app’s). This is the house error piece inside the takeover.',
    loading: 'Shipped: the thread’s own shape, the name from what this tab last knew, cards as plain blocks, never a remembered price.',
  };
  return board8({
    file: 'layout-chat-thread.html', n: 1, title: 'The chat thread', css: CSS,
    carries: 'Host ↔ supplier, the supplier’s side, event group chats, and the supplier’s client page',
    planLine: 'One chat thread',
    planNote: 'Plan question 30: “drawing first, built last”.',
    lede: 'Host, supplier and event group chats already wear one kit in code. This board draws that one thread: the same head, notice, pinned row, stream, cards and round box for every role, with only the words and tools that differ by role. It also draws the supplier’s client page, which is this same chat with the client’s pages rising over it.',
    r0: {
      exists: `One kit: ${code('app/_components/chat/thread-kit.ts')} (${code('ChatBox')}, ${code('ChatThreadHead')}, ${code('ChatMessageStream')}, ${code('ChatSendForm')}, ${code('ThreadArrival')}), held by ${code('one-chat-look-on-every-thread.test.ts')}. Three builds wear it: host, supplier (also embedded in the client page), event group.`,
      missing: 'A board for it. A failed state for one thread. A ⋯ menu in group chats. One list beside the thread on a desktop (two list pieces ship). The pieces still carry hand-typed sizes and colours.',
      delta: 'No new behaviour except the three marked as owner questions. Everything else is the shipped kit, drawn with the house tokens, with a failed state added.',
    },
    proposed:
      section('Host ↔ supplier, the host’s side · four states at 375', `${code('/dashboard/[eventId]/messages/[threadId]')}. The filled button is the one on the newest card that needs the host.`, phoneStates('ev', { full: hostFull, empty: hostEmpty, failed: hostFailed, loading: hostLoading }, note)) +
      section('The host’s side · four states at 1440', 'One list beside the thread (from 701, as shipped). The list keeps its own honest states: when it cannot be read it says so and the open thread stays.', wideStates('ev', { full: hostFull, empty: hostEmpty, failed: chatThreadOf('ev', { list: inbox('ev', { failed: true }), head: `<div class="chd">${'<div class="t"><b>Chat</b></div>'}</div>`, stream: errorState({ broke: 'Couldn’t load this chat', kept: 'Nothing was sent or removed. Your messages are still here.' }), top: true, composer: '' }), loading: chatThreadOf('ev', { list: inbox('ev', { ghost: true }), head: hostHead({ ghost: true }), stream: `<div class="bb th gh" style="width:40%">.</div><div class="bb me gh" style="width:32%">.</div><div class="ccard gh"></div><div class="bb me gh" style="width:44%">.</div>`, composer: composer() }) })) +
      section('The supplier’s side · four states at 375', `${code('/vendor-dashboard/messages/[threadId]')}. Same thread. The differences: the “Customer” pill, the locked privacy line, quick replies, and the supplier’s tools behind ＋.`, phoneStates('sup', { full: supFull, empty: supEmpty, failed: supFailed, loading: supLoading }, { full: 'The supplier’s own quote sits on the right. No filled button: the next move is the host’s.', empty: '', failed: '', loading: '' })) +
      section('The supplier’s side · four states at 1440', '', wideStates('sup', { full: supFull, empty: supEmpty, failed: supFailed, loading: supLoading })) +
      section('States a message and a thread can be in', 'Every word here ships today.',
        strip(
          one('ev', 'Sending', sending, 'The bubble shows at once, faded. Then “Delivered”, then “Seen”.'),
          ...pair('ev', 'Not sent', notSent, 'Red line with the reason and “Try again”. There is no offline bar; none ships.'),
          one('ev', 'Some cards could not be read', degraded, 'The amber line, word for word. The talk still shows.'),
          one('ev', 'Host · before the supplier accepts', hostWaiting, 'One inquiry and one follow-up, then this. The rule is the server’s.'),
          ...pair('sup', 'Supplier · a new inquiry', supPending, 'No box until “Talk to them”. “Their ask” is pinned.'),
          one('ev', 'Booked', booked, 'Call and Video appear in the head. The next money step is pinned with its one button.'),
          one('ev', 'A coordinator without Budget access', coord, 'Same thread. Money reads “₱ — hosts only”, as shipped.'),
          one('ev', 'Blocked', blocked, ''),
        )) +
      section('Tools and the ⋯ menu', 'One sheet each. The rows differ by role; the sheet does not.',
        strip(
          one('ev', 'Host · ＋', hostPlus, ''),
          one('sup', 'Supplier · ＋', supPlus, 'Also “Share from your widgets” and “Every version”, below the fold.'),
          one('ev', 'Host · ⋯', hostMenu, 'The links, then Report and Block.'),
          ...pair('ev', 'Report', report, 'Question 6: the foot line no longer promises a time.'),
        )) +
      section('Event group chat', `${code('/samahan/chat/[threadId]')}. Same thread. Every run is named. ＋ holds Decision and Poll only. Question 3 adds the ⋯ menu drawn here.`,
        strip(
          ...pair('ev', 'Group chat', group, 'The name opens “Your groups”. The strip shows who is inside.'),
          one('ev', 'Group · ⋯ (new)', groupMenu, 'Question 3. Today a group has no menu, so nobody can report from inside one.'),
          one('ev', 'Group · ＋', groupPlus, 'Quotes, payments and forms never open in a group.'),
          one('ev', 'Group chat · 1440', group, 'Question 5: the list sits beside a group too.', { size: 'd1440' }),
        )) +
      section('The supplier’s client page', `${code('/vendor-dashboard/clients/[eventId]')}. Your ruling of 19–20 Nov: the client page is one chat that holds everything. The four boxes and “More” open the other six pages over the chat. Question 1 asks whether that stays.`,
        strip(
          ...pair('sup', 'Client page · the chat is home', clientChat, 'As shipped: Quote · Next · Forms · Decisions, then the same thread.'),
          one('sup', 'More', clientMore, 'The seven pages, as one sheet. Each keeps its ?tab= address.'),
          one('sup', 'Details, risen over the chat', clientDetails, 'Folds live inside a page, where they shorten it.'),
          one('sup', 'Alternative · seven folds', foldsAlt, 'The plan’s idea, for comparison: the chat becomes one fold among seven.'),
          ...pair('sup', 'Client page · 1440', clientChat, 'List, chat, and the picked page as a third column (420 px, as shipped).', { size: 'd1440' }),
        )),
    now: nowView(
      [nowFig('s-chat-quote', 'Supplier thread with a quote today'), nowFig('s-chat-inquiry', 'Supplier · a new inquiry today'), nowFig('s-chat-ask', 'Supplier · their ask today'), nowFig('c-E_messages__m375l', 'Host · Chats list today'), nowFig('s-chat-list', 'Supplier · Chats list today'), nowFig('t-crew-chat', 'Group chat today'), nowFig('c-dashboard_samahan__m375l', 'Samahan (stays its own page)')],
      [
        'Three builds already wear one kit: host, supplier and event group. The kit is held by a guard test.',
        'The Samahan community chatroom is a separate build on its own table: no live updates, no receipts, no cards, no report.',
        'A group chat has no ⋯ menu: no Report, no Leave from the head.',
        'On a desktop two list pieces exist: the Chats page beside the thread from 701, and a second column from 1280 with different chips. Not verified whether both draw at once.',
        'One thread has no failure screen of its own.',
        'There is no offline state. A send that fails says “Not sent” with “Try again”.',
        'The report sheet ends “Our team reviews every report within 24 hours.” The supplier’s privacy line says “Couples are told…”.',
        'The supplier’s client page has seven pages under ?tab= and draws no tab row. The chat is its home.',
        'The kit’s files still use hand-typed sizes and colours.',
      ]),
    notes: `<h3>Routes this layout carries</h3>${routes([
      ['Host', '/dashboard/[eventId]/messages/[threadId]', 'dashboard/[eventId]/messages/[threadId]/page.tsx', 'Host 3', 'Built last (plan question 30).'],
      ['Supplier', '/vendor-dashboard/messages/[threadId]', 'vendor-dashboard/messages/[threadId]/page.tsx', 'Supplier 2', 'Built last. Also the body of the client page’s Chat.'],
      ['Supplier', '/vendor-dashboard/clients/[eventId]', 'vendor-dashboard/clients/[eventId]/page.tsx', 'Supplier 2', 'Seven pages under ?tab=. Question 1.'],
      ['Host · guest · supplier', '/samahan/chat/[threadId]', 'samahan/chat/[threadId]/page.tsx', 'Host 3', 'One address for everyone in the group.'],
      ['Host', '/dashboard/samahan/[communityId]', 'dashboard/samahan/[communityId]/page.tsx', 'Off this layout', 'Question 2: stays its own page.'],
      ['Admin', '/admin/demo-vendors/inquiries/[threadId]', 'admin/demo-vendors/inquiries/[threadId]/page.tsx', 'Waits', 'Admin layouts wait.'],
    ])}
      <h3>What differs by role (and only this)</h3><div class="tw"><table class="map"><thead><tr><th>Part</th><th>Host</th><th>Supplier</th><th>Group</th></tr></thead><tbody>${[
        ['Head line', 'Service · date · guests', 'Event · date · “Planning for n guests”', 'n inside · who'],
        ['Head actions', 'Call · Video (booked) · ⋯', '“Customer” · Call · Video · ⋯', '⋯ (question 3)'],
        ['Notice', '“Plan with peace of mind” (can be closed)', 'The privacy line (stays)', 'None'],
        ['＋', 'Counter · Payment plan · Dates · Decision · Poll · Files · Camera · Log a payment', 'Quote · Offer · Payment plan · Ask for a payment · Dates · Files · Decision · Poll · Form', 'Decision · Poll'],
        ['Before accept', 'Inquiry + one follow-up, then wait', '“Talk to them” or “Decline”', 'Does not apply'],
        ['Private line', 'Co-hosts and coordinator', 'Own shop team', 'None'],
        ['Quick replies', 'No', 'Yes', 'No'],
      ].map((r) => `<tr>${r.map((c) => `<td style="white-space:normal">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <h3>Rules this board follows</h3>${li([
        'Law 1: the kit ships. Nothing is re-made; the build only moves its hand-typed sizes and colours to tokens.',
        'K1: one filled button in view. It is the action on the newest card that needs this reader, or the pinned money step.',
        'K2: in dark the head carries the glow on a phone; on a desktop the top bar does.',
        'K3: ＋, ⋯, Customer and Report are the one sheet with the one backdrop.',
        'Honest states: empty, loading, failed and “some cards missing” never look alike. A price is never remembered while loading.',
        'Only a host books or pays. A coordinator without Budget access sees “₱ — hosts only”.',
      ])}
      <h3>What it removes</h3>${li([
        'A second list column on a desktop, with its second set of chips.',
        'Hand-typed sizes, white backgrounds and corner radii in the chat pieces.',
        'A group chat with no way to report from inside it.',
        'A report line that promises a time.',
      ])}
      <h3>Found while reading the code (for the build, not for the owner)</h3>${li([
        `Not verified: the host route does not pass ${code('canLogPayment')} to the ＋ sheet, so a coordinator may see “Log a payment” and be refused only by the server. Check and hide the row.`,
        'Not verified: whether both desktop list pieces draw together from 1280.',
        'PRs #8833 and #8843 (tab panels) leave chat out on purpose. Keep chat out of panels.',
        'The “left the group” page uses the old button class. Move it to the house button in this batch.',
      ])}`,
    fq: [
      { q: 'The supplier’s client page: turn its seven pages into seven folds on one page?', from: 'The plan raises this', ships: 'The chat is the page. Four boxes and “More” open Details, Book & Budget, Schedule, Files, Hub and Report over it. No tab row is drawn. You ruled this on 19–20 Nov.', rec: 'No. Keep the chat as the home. Use folds only inside Details and Book & Budget.', why: 'Seven folds would make the chat one fold among seven and undo your ruling. The alternative is drawn so you can compare.' },
      { q: 'Does the Samahan community chatroom move onto this thread?', ships: 'It is a separate feed with its own table: no live updates, receipts, cards or report.', rec: 'No. It stays its own page.', why: 'Moving it adds five behaviours it never had. That is a new build, not a layout move.' },
      { q: 'Give event group chats the ⋯ menu with “Report this conversation” and “Leave this chat”?', ships: 'A group chat has no menu. Hosts leave by pressing their own face in the strip.', rec: 'Yes.', why: 'App Store review expects a way to report inside every group chat. Your own note says Report and Block ship first if review flags groups.' },
      { q: 'Give hosts the kind chips (All · Decisions · Forms · Money · Dates · Files) the supplier’s client chat has?', ships: 'Only the supplier’s client chat has them. Hosts get the Files clip.', rec: 'Not now.', why: 'It is a new host feature, not a layout. It can follow as its own build.' },
      { q: 'One list beside the thread on a desktop, for every chat including groups?', ships: 'Two list pieces with different chips for suppliers and hosts; none beside a group.', rec: 'Yes: the Chats list, with “All · Unread”.', why: 'One list, one set of chips. The quote and booked chips stay on the Suppliers and Clients tabs where they already are.' },
      { q: 'Two lines of words: “Our team reviews every report within 24 hours.” and “Couples are told to report a supplier who asks for these.”', ships: 'Both ship as written.', rec: 'Change to “Our team reviews every report.” and “Hosts are told to report a supplier who asks for these.”', why: 'The first is a speed promise the word rules ban. The second names couples where every host is meant.' },
      { q: 'Add an offline bar to the chat?', ships: 'None. A failed send says “Not sent” with “Try again”, and the chat catches up when the line returns.', rec: 'No.', why: 'What ships is honest already. A bar is new behaviour.' },
    ],
    looks: [
      ['Failed state for one thread', 'The house error piece inside the takeover: what broke, what is kept, “Try again”.'],
      ['One filled button', 'The action on the newest card that needs this reader. Older cards go neutral.'],
      ['Dark', 'The head carries the glow on a phone; the top bar carries it on a desktop.'],
      ['Tokens', 'Bubbles, head and list move from typed sizes and colours to the house scale. No shape changes.'],
      ['The round box', 'As shipped: ＋ · Message · camera · photo · clip · mic or Send.'],
      ['Client page', 'As shipped. Folds only inside the risen pages.'],
    ],
  });
}
export const CHAT = [chatThread];
