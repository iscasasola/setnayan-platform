// Board 8 · Home dashboard. Drawn AS SHIPPED: the owner likes My Home, the event's Today and the supplier console.
// The board records the layout and its four states; it changes only three loading states (look).
import { frame, strip, section, btn, ib, sel, st, row, rows, sk, skRow, slot, count, peso, ic, empty, errorState, readFailed } from './ht.mjs';
import { board8, shell, bare, phoneStates, wideStates, pair, one, nowFig, nowView, routes, li, code } from './lib8.mjs';

const CSS = `
.hm{flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;gap:12px;padding:0 16px 16px;position:relative}
.hm>*{flex:none}
.hm .who{font:11px var(--f-mono);letter-spacing:.12em;text-transform:uppercase;color:var(--ink3)}
.hm .yours{display:flex;align-items:center;gap:10px}
.hm .yours h1{font-family:var(--f-hub);font-size:30px;font-weight:600;line-height:1.08}
.hm .yours .q{flex:1}
.evhero{position:relative;border-radius:var(--r-lg);overflow:hidden;min-height:204px;padding:16px;display:flex;flex-direction:column;justify-content:flex-end;gap:6px;color:#fff;background:linear-gradient(160deg,#5b4a4a,#2a2224)}
.evhero .tagl{position:absolute;left:14px;top:14px;font-size:12px;font-weight:700;padding:5px 10px;border-radius:var(--r-sm);background:rgb(0 0 0/.35)}
.evhero .more{position:absolute;right:12px;top:10px;width:40px;height:40px;border-radius:99px;background:rgb(255 255 255/.18);display:grid;place-items:center}
.evhero .eb{font:10.5px var(--f-mono);letter-spacing:.14em;text-transform:uppercase;opacity:.85}
.evhero h2{font-family:var(--f-hub);font-size:28px;font-weight:600;line-height:1.05}
.evhero .n3{display:flex;gap:0}
.evhero .n3>div{padding:0 14px}.evhero .n3>div:first-child{padding-left:0}.evhero .n3>div+div{border-left:1px solid rgb(255 255 255/.3)}
.evhero .n3 b{display:block;font-size:19px;font-weight:700}.evhero .n3 span{font-size:12px;opacity:.85}
.evhero .n3 .slot{color:#fff}
.evhero.gh{background:var(--wash)}
.shoprow b{font-family:var(--f-hub);font-size:19px!important;font-weight:600!important}
.fab{position:absolute;right:16px;bottom:12px;z-index:5}
.fab .btn{height:52px;padding:0 20px;font-size:15px;box-shadow:var(--shadow)}
.thumb-m{width:44px;height:44px;border-radius:var(--r-sm);flex:none;background:linear-gradient(160deg,color-mix(in srgb,var(--ink3) 34%,var(--wash)),var(--wash))}
.logo-c{width:44px;height:44px;border-radius:99px;border:1px solid var(--line);display:grid;place-items:center;font-size:12px;font-weight:700;flex:none;background:var(--card)}
/* the event's Today */
.cov{flex:none;display:flex;flex-direction:column;gap:12px;padding:8px 16px 12px}
.cov .top{display:flex;align-items:center;gap:12px}
.cov .lg{width:48px;height:48px;border-radius:var(--r-sm);border:1px dashed var(--ink3);display:grid;place-items:center;font-size:12px;font-weight:700;color:var(--ink3);flex:none}
.cov .nm{flex:1;min-width:0}
.cov .eb{font:10.5px var(--f-mono);letter-spacing:.14em;text-transform:uppercase;color:var(--ink3)}
.cov h1{font-size:26px;font-weight:700;letter-spacing:-.02em;line-height:1.1}
.facts{border:1px solid var(--line);border-radius:var(--r-md);background:var(--card)}
.facts .r1{display:grid;grid-template-columns:repeat(3,1fr)}
.facts .r2{display:grid;grid-template-columns:1.6fr 1fr;border-top:1px solid var(--line)}
.facts .c{padding:10px 12px;min-width:0}.facts .c+.c{border-left:1px solid var(--line)}
.facts .c b{display:block;font-size:17px;font-weight:700;white-space:nowrap}
.facts .r2 .c b{font-size:14px;display:flex;align-items:center;gap:6px}
.facts .c span.l{font-size:12px;color:var(--ink3);display:flex;align-items:center;gap:2px}
.tdh{display:flex;align-items:baseline;gap:8px;padding:6px 16px 0;font-size:19px;font-weight:700}
.tdh span{font-size:13px;font-weight:400;color:var(--ink3)}
.todo{display:flex;align-items:flex-start;gap:12px;min-height:60px;padding:12px 4px}
.todo+.todo{border-top:1px solid var(--line)}
.todo .ck{width:22px;height:22px;border-radius:99px;border:1.5px solid var(--ink3);flex:none;margin-top:1px}
.todo .t{flex:1;min-width:0}.todo .t b{display:block;font-weight:600;font-size:15px}.todo .t span{font-size:13px;color:var(--ink3)}
.todo .od{font:10px var(--f-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--acc-word);border:1px solid currentColor;border-radius:var(--r-xs);padding:1px 4px;margin-right:6px}
.todo.dn{opacity:.5}.todo.dn b{text-decoration:line-through}.todo.dn .ck{background:var(--ink3)}
.tl{flex:1;min-height:0;overflow:hidden;padding:0 16px}
/* supplier */
.sdate{font-size:15px;color:var(--ink3);padding:8px 16px 0}
.face .cv{height:120px;border-radius:var(--r-md) var(--r-md) 0 0;background:linear-gradient(160deg,color-mix(in srgb,var(--ink3) 40%,var(--wash)),var(--wash));position:relative}
.face .cv.dash{background:none;border-bottom:1px dashed var(--ink3);display:grid;place-items:center;color:var(--ink3);font-size:13px;font-weight:600}
.face .cv .btn{position:absolute;right:10px;bottom:10px;background:var(--glass)}
.face .in{padding:0 16px 16px;display:flex;flex-direction:column;gap:8px}
.face .lg{width:72px;height:72px;border-radius:99px;border:3px solid var(--card);background:var(--tile);margin-top:-36px;position:relative;display:grid;place-items:center;font-weight:700}
.face .lg.dash{border:1.5px dashed var(--ink3);background:var(--card);color:var(--ink3)}
.face h1{font-size:22px;font-weight:700;letter-spacing:-.015em;display:flex;align-items:center;gap:6px}
.face .slotd{display:flex;align-items:center;gap:8px;min-height:44px;padding:0 12px;border:1px dashed var(--ink3);border-radius:var(--r-sm);font-size:13px;font-weight:600;color:var(--ink2)}
.n3s{display:grid;grid-template-columns:repeat(3,1fr);border:1px solid var(--line);border-radius:var(--r-md);background:var(--card)}
.n3s>div{padding:10px 12px;min-width:0}.n3s>div+div{border-left:1px solid var(--line)}
.n3s b{display:block;font-size:19px;font-weight:700}.n3s span{font-size:12px;color:var(--ink3)}
.tools{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.tools div{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:72px;border-radius:var(--r-md);background:var(--card);border:1px solid var(--line);font-size:13px;font-weight:600}
@container (min-width:1000px){
  .hm{padding:0 32px 24px;max-width:780px}.cov{padding:12px 32px}.tdh{padding:6px 32px 0}.tl{padding:0 32px}.sdate{padding:8px 32px 0}
  .cov,.tl,.tdh{max-width:784px}
  .fab{right:32px;bottom:24px}
  .acct .topbar .wm{display:block}
}
`;

// The account shell (My Home · People · Memories · Discover): app/(hub)/layout.tsx. Not one of the 6 Dec families.
const ACCT = [['house', 'Home'], ['users', 'People'], ['sparkles', 'Memories'], ['telescope', 'Discover']];
const acct = (body, { fab = true } = {}) =>
  `<aside class="rail"><div class="wm">SETNAYAN</div>${btn('Create an event', { icon: 'plus', rank: 'main' })}<div style="height:8px"></div>${ACCT.map(([i, l]) => `<div class="ri${l === 'Home' ? ' on' : ''}">${ic(i)}<span>${l}</span></div>`).join('')}<div class="sp"></div><div class="who"><span class="av">CP</span><span>Profile &amp; Settings</span></div></aside><div class="col acct"><div class="band"><div class="topbar">${ib('menu')}<span class="wm">SETNAYAN</span><span class="sp"></span>${ib('bell')}<span class="av">CP</span></div></div><div class="main"><div class="hm">${body}${fab ? `<span class="fab only-phone">${btn('Create an event', { icon: 'plus', rank: 'main' })}</span>` : ''}</div></div><nav class="botnav">${ACCT.map(([i, l]) => `<div class="c${l === 'Home' ? ' on' : ''}">${ic(i)}<span>${l}</span></div>`).join('')}</nav></div>`;

function homeDash() {
  // ───── My Home ─────
  const head = (tally) => `<div class="who">Carmina Reyes</div><div class="yours"><h1>Yours</h1><span class="q">${tally}</span>${ib('sliders-horizontal', 'fill')}${ib('settings', 'fill')}</div>`;
  const hero = (o = {}) => `<div class="evhero"><span class="tagl">You organise this</span><span class="more">${ic('ellipsis')}</span><span class="eb">Wedding · ${slot('day', 'event date')}</span><h2>Carmina &amp; Paolo</h2><div class="n3"><div><b class="num">${slot('n', 'homeFacts')}</b><span>days</span></div><div><b class="num">${o.unread ? '—' : slot('n', 'readEventTodayCount')}</b><span>${o.unread ? 'Couldn’t read Today' : 'need you'}</span></div><div><b class="num">${slot('n', 'rosterStats().yes')}</b><span>coming</span></div></div></div>`;
  const shopRow = `<div class="row shoprow"><span class="logo-c">LC</span><div class="t"><b>Lira Catering</b><span>Your shop · ${count('n', 'what’s new')} new · ${count('x of y', 'liveCardCount')} cards online</span></div>${ic('chevron-right', 18)}</div>`;
  const evRow = (t, s, e) => `<div class="row"><span class="thumb-m"></span><div class="t"><b>${t}</b><span>${s}</span></div><div class="e">${e}</div>${ic('ellipsis-vertical', 18)}</div>`;
  const myFull = acct(`${head(`${count('n', 'yoursTally')} planning · ${count('n', 'yoursTally')} invited`)}${hero()}${rows(shopRow, row({ lead: ic('users'), t: `${count('n', 'connect requests')} people are asking to connect`, chev: true }))}${rows(evRow('Lola Remy’s 80th', slot('day', 'event date'), `<b class="num" style="color:var(--acc-word)">${slot('n', 'days')} days</b>`), evRow('Ben and Ria', 'You’re invited', ic('chevron-right', 18)))}`);
  const myEmpty = acct(`${head('')}${rows(row({ lead: ic('plus'), t: 'Plan your first event', chev: true }))}`);
  const myFailed = acct(`${head(readFailed('Couldn’t count your events'))}<div class="card rfrow">${ic('circle-alert')}<div class="t"><b>Couldn’t read all your events just now.</b><span>Nothing has changed — reload in a moment.</span></div></div>${rows(shopRow)}`);
  const myLoading = acct(`${head(sk(110, 11, 'display:inline-block'))}<div class="evhero gh"></div>${rows(skRow(170, 200, 0), skRow(150, 110, 40))}`);

  // ───── the event's Today ─────
  const cov = (o = {}) => `<div class="cov"><div class="top"><span class="lg">CP</span><div class="nm"><div class="eb">Wedding · ${o.noDate ? 'no date yet' : slot('date', 'events.event_date')}</div><h1>Carmina &amp; Paolo</h1></div>${ib('settings', 'fill')}</div><div class="facts"><div class="r1"><div class="c"><b class="num">${o.noDate ? 'No date yet' : slot('n', 'homeFacts')}</b><span class="l">${o.noDate ? 'find a date' : 'days to go'}${ic('chevron-right', 14)}</span></div><div class="c"><b class="num">${o.unread ? readFailed('Couldn’t read guests') : o.ghost ? sk(36, 17) : slot('n', 'rosterStats().yes')}</b><span class="l">coming${ic('chevron-right', 14)}</span></div><div class="c"><b class="num">${o.unread ? readFailed('Couldn’t read the budget') : o.ghost ? sk(70, 17) : peso('resolveEventMoney · owingPhp · formatPhpRounded')}</b><span class="l">to pay${ic('chevron-right', 14)}</span></div></div><div class="r2 only-wide-keep"><div class="c"><b>${ic('calendar', 16)}${o.unread ? readFailed('Couldn’t read the schedule') : o.ghost ? sk(120, 13) : 'Start your schedule'}</b><span class="l">schedule${ic('chevron-right', 14)}</span></div><div class="c"><b>${ic('star', 16)}${o.unread ? readFailed('Couldn’t read your plan') : o.ghost ? sk(70, 13) : slot('plan', 'readEventPlanHeld')}</b><span class="l">your plan${ic('chevron-right', 14)}</span></div></div></div></div>`;
  const todo = (t, s, o = {}) => `<div class="todo${o.done ? ' dn' : ''}">${o.icon ? ic(o.icon) : '<span class="ck"></span>'}<div class="t"><b>${t}</b><span>${o.od ? '<i class="od" style="font-style:normal">Overdue</i>' : ''}${s}</span></div>${ic('chevron-down', 18)}</div>`;
  const today = (cover, head2, list) => bare(shell({ fam: 'ev', on: 'Today', title: 'Today', body: `${cover}<div class="tdh">${head2}</div><div class="tl">${list}</div>` }), 'Today');
  const tdFull = today(cov(), `Needs you today <span>${count('n', 'buildEventToday')}</span>`, `${todo('Decide your wedding type &amp; overall vibe', `due ${slot('date', 'plan task')}`, { od: 1 })}${todo('Agree on the budget split — who pays for what', `due ${slot('date', 'plan task')}`, { od: 1 })}${todo('Finish your Event Hub', `${count('n of n', 'hub steps')}`, { icon: 'monitor-smartphone' })}${todo('Send invites', 'Guests · To invite', { icon: 'mail' })}<div class="todo"><div class="t"><b>${count('n', 'plan tasks')} more plan tasks this week</b><span>Opens your plan in Schedule</span></div>${ic('chevron-right', 18)}</div>${todo('Pick your colours', 'Done', { done: 1 })}`);
  const tdEmpty = today(cov({ noDate: true }), 'You’re done for today', `<div class="card" style="margin-top:8px">${empty({ fact: 'Nothing needs you today.', line: '' })}</div><div class="card pad col-g" style="margin-top:12px"><b class="h3">One QR for everyone</b><span class="q">Anyone with the link gets in. Share it, print it, stick it on the door.</span></div>`);
  const tdFailed = today(cov({ unread: true }), 'Needs you today', `<div class="card rfrow" style="margin-top:8px">${ic('circle-alert')}<div class="t"><b>Part of Today couldn’t load</b><span>Nothing was lost. Try again in a moment.</span></div>${btn('Try again', { icon: 'rotate-cw' })}</div>${todo('Send invites', 'Guests · To invite', { icon: 'mail' })}`);
  const tdLoading = today(cov({ ghost: true }), 'Needs you today', `<div class="rows">${skRow(230, 120, 0)}${skRow(200, 100, 0)}${skRow(160, 90, 0)}${skRow(180, 120, 0)}</div>`);

  // ───── supplier · Today ─────
  const sToday = (title, list, o = {}) => bare(shell({ fam: 'sup', on: 'Today', title: 'x', body: `<div class="sdate">${slot('day', 'shortDay · Manila time')}</div><div class="mast"><h1>${title}</h1></div><div class="scroll narrow">${list}</div>` }), 'x');
  const sFull = sToday(`${count('n', 'open rows')} things to do`, rows(
    row({ lead: ic('check'), t: 'Mark it done', s: 'Santos birthday · delivered', chev: true }),
    row({ lead: ic('star'), t: 'Reply to a review', s: 'Katrina O. · five stars', chev: true }),
    row({ lead: ic('clock'), t: 'A booking to agree', s: 'Dela Peña · they asked to book', chev: true }),
    row({ lead: ic('wallet'), t: 'Booking fee · Bautista', s: `${peso('the fee bill')} · due ${slot('date', 'the fee bill')}`, e: btn('Pay', { icon: 'wallet' }) }),
    row({ lead: ic('radio'), t: 'Today’s event', s: 'Opens the live console', chev: true }),
    row({ t: 'Confirm a reservation fee', s: 'Done', eg: true }),
  ));
  const sEmpty = sToday('You’re done for today', `<div class="card">${empty({ fact: 'Nothing waiting on you', line: 'New asks land here first' })}</div>`);
  const sFailed = sToday('Today', errorState({ broke: 'Couldn’t read your list', kept: 'Your tasks are still there.', action: 'Try again' }));
  const sLoading = sToday(sk(190, 26), rows(skRow(), skRow(170, 120), skRow(140, 100), skRow(180, 90), skRow(150, 110)));
  const sNew = sToday(`${count('n', 'open setup rows')} things to do`, rows(
    row({ lead: ic('pencil'), t: 'Finish your details', s: 'Left: address, contact number', chev: true }),
    row({ lead: ic('image-plus'), t: 'Add your logo', chev: true }),
    row({ lead: ic('tag'), t: 'Make your first service card', s: 'Pick a service, a price and one photo', chev: true }),
    row({ lead: ic('file-check'), t: 'Send your 3 documents', s: 'Then wait for our check', chev: true }),
    row({ lead: ic('users'), t: 'Add clients you already have', s: 'Optional', chev: true }),
    row({ lead: ic('bell'), t: 'Get an alert for every new inquiry', s: 'Optional', chev: true }),
  ));

  // ───── supplier · Shop tab (the face) ─────
  const shopTab = (o = {}) => bare(shell({ fam: 'sup', on: 'Shop', title: 'x', body: `<div class="scroll narrow" style="padding-top:8px">${o.body}</div>` }), 'x');
  const face = (o = {}) => `${o.fresh ? `<div class="note-l" style="display:flex;gap:8px;font-size:13px;color:var(--ink3)">${ic('eye-off', 16)}<span>Not in Find yet. Fill the dashed parts below first.</span></div>` : ''}<div class="card face"><div class="cv${o.fresh ? ' dash' : ''}">${o.fresh ? 'Add a cover photo' : o.ghost ? '' : btn('Change cover', { icon: 'camera' })}</div><div class="in"><span class="lg${o.fresh ? ' dash' : ''}">${o.fresh ? ic('plus') : o.ghost ? '' : 'LC'}</span><h1>${o.ghost ? sk(170, 22) : 'Lira Catering'}${o.ghost ? '' : ic('pencil', 16)}</h1><div class="rowf q">${ic('shield-check', 16)}<span>${o.fresh ? 'Not verified yet' : o.ghost ? sk(110, 11) : 'Setnayan Verified'}</span></div><div class="rowf q"><span style="flex:1">${o.fresh ? 'What you do · where' : o.ghost ? sk(200, 11) : o.unread ? readFailed('Couldn’t read your services') : `Catering · Pasig · Since ${'<span class="slot">year</span>'}`}</span>${o.ghost ? '' : ic('pencil', 16)}</div>${o.fresh ? `<div class="slotd">${ic('plus', 16)}Add what you do</div><div class="slotd">${ic('plus', 16)}Add your address</div><div class="slotd">${ic('plus', 16)}Add a short About</div>` : `<div class="rowf q"><span style="flex:1">${o.ghost ? sk('90%', 11) : o.unread ? readFailed('Couldn’t read your About just now.') : 'Family caterers for garden and church weddings around Pasig.'}</span>${o.ghost ? '' : ic('pencil', 16)}</div>`}</div></div><div class="n3s">${[['Views this week', 'fetchVendorFunnelTotalsResult'], ['Inquiries this week', 'fetchVendorFunnelTotalsResult'], ['Cards live', 'liveCardCount']].map(([l, f]) => `<div><b class="num">${o.ghost ? sk(30, 19) : o.unread ? readFailed('Couldn’t read') : slot('n', f)}</b><span>${l}</span></div>`).join('')}</div><div class="eq">${btn('View my page', { icon: 'external-link', rank: 'main' })}${btn('Share', { icon: 'share' })}</div><div class="tools">${[['chart-column', 'Business'], ['megaphone', 'Promote'], ['puzzle', 'Toolkit'], ['award', 'Badges'], ['crown', 'Plan'], ['settings', 'Settings']].map(([i, w]) => `<div>${ic(i)}<span>${w}</span></div>`).join('')}</div>`;
  const shFull = shopTab({ body: face() });
  const shEmpty = shopTab({ body: face({ fresh: true }) });
  const shFailed = shopTab({ body: errorState({ broke: 'Couldn’t load your shop', kept: 'Your page and your cards are unchanged.', action: 'Try again' }) });
  const shLoading = shopTab({ body: face({ ghost: true }) });

  return board8({
    file: 'layout-home-dashboard.html', n: 8, title: 'Home dashboard', css: CSS,
    carries: '6 kept screens: My Home, the event’s Today, the supplier’s Today and Shop tabs (the admin catalogue waits)',
    planLine: 'Home dashboard (6 kept screens)',
    lede: 'The first screen of each place: My Home, an event’s Today, a supplier’s Today and the Shop tab. All four are drawn as they ship, because the owner likes them. This board records the layout and its four states so nobody re-draws them, and fixes three loading states that do not match their page.',
    r0: {
      exists: `All four ship from approved drawings: My Home (corpus ${code('prototypes/my_home_simpler_2026-12-02/')}), the event’s Today (${code('prototypes/event_dashboard_simpler_2026-12-01/')}, amended 3 Dec), the supplier’s five tabs (${code('prototypes/supplier_five_tabs_2026-12-01')}).`,
      missing: 'No board says they are one layout, and three loading states are wrong: the event’s Today still draws the old tiles and boards; the supplier’s Shop and Business tabs have no loading of their own and flash Today’s list; My Home draws nothing at all.',
      delta: 'No redraw. One layout is named (a top block with the person’s numbers, then ONE list of what needs them), the four states are drawn at 375 and 1440, and the three loading states become a Ghost of their own page.',
    },
    proposed:
      section('My Home · four states at 375', `${code('/dashboard')} and ${code('/dashboard?hub=1')} (the same page; the second only stops the jump into a single event). “Yours”, the soonest event as a photo, your shop, then one row per event. “Create an event” is the one filled button.`, phoneStates('ev', { full: myFull, empty: myEmpty, failed: myFailed, loading: myLoading }, {
        full: 'As shipped. The three numbers on the photo each come from that event’s own reader.',
        empty: 'A new person: the “Plan your first event” door as a row, and the floating button. Today both are filled; here only one is (K1).',
        failed: 'Shipped words. The shop row still draws: it is a different read.',
        loading: 'NEW (look): a Ghost. Today the page draws nothing while it loads.',
      })) +
      section('My Home · four states at 1440', 'The account rail carries Create at its top, so the floating button is not drawn. One reading column.', wideStates('ev', { full: myFull, empty: myEmpty, failed: myFailed, loading: myLoading })) +
      section('The event’s Today · four states at 375', `${code('/dashboard/[eventId]')}. The cover band (names, the number line, schedule and plan), then “Needs you today” as ONE list. No page title: the tab names it.`, phoneStates('ev', { full: tdFull, empty: tdEmpty, failed: tdFailed, loading: tdLoading }, {
        full: 'As shipped. “to pay” is read through the one money reader; a hidden amount draws “—”.',
        empty: 'A new event: “No date yet” is a door to the Date Finder. “Nothing needs you today.”',
        failed: 'Each number says its own “Couldn’t read …”. Never 0, never ₱0.',
        loading: 'CHANGED (look): the cover band and list rows. Today it draws tiles and boards the page no longer has.',
      })) +
      section('The event’s Today · four states at 1440', 'Rail, the cover band pinned, one 720 px reading column.', wideStates('ev', { full: tdFull, empty: tdEmpty, failed: tdFailed, loading: tdLoading })) +
      section('Supplier · Today · four states at 375', `${code('/vendor-dashboard')}. The date, a title that counts the open rows, one list in one frame.`, phoneStates('sup', { full: sFull, empty: sEmpty, failed: sFailed, loading: sLoading }, {
        full: 'As shipped. A fee bill carries its own Pay. Done rows stay, greyed.',
        empty: '“You’re done for today” only when every read came back.',
        failed: 'Shipped ErrorState. The title says “Today”, never a count.',
        loading: 'As shipped: date, title, five rows.',
      })) +
      section('Supplier · Today · four states at 1440', 'The same single column beside the rail.', wideStates('sup', { full: sFull, empty: sEmpty, failed: sFailed, loading: sLoading })) +
      section('Supplier · Shop tab · four states at 375', `${code('/vendor-dashboard/shop')}. Your page, edited in place; three numbers; View my page and Share; six tools.`, phoneStates('sup', { full: shFull, empty: shEmpty, failed: shFailed, loading: shLoading }, {
        full: 'As shipped. “View my page” is the one filled button.',
        empty: 'A new shop: the not-in-Find line and dashed “Add …” slots.',
        failed: 'Shipped: “your shop” could not load, with Try again.',
        loading: 'NEW (look): its own Ghost. Today it flashes Today’s list.',
      })) +
      section('Supplier · Shop tab · four states at 1440', 'One column beside the rail, as shipped.', wideStates('sup', { full: shFull, empty: shEmpty, failed: shFailed, loading: shLoading })) +
      section('A new shop’s Today', 'The same list holds the setup rows. Nothing else changes.', strip(...pair('sup', 'Today · a new shop', sNew, 'Shipped rows and words.'))),
    now: nowView(
      [nowFig('c-dashboard__m375l', 'My Home today'), nowFig('c-E__m375l', 'The event’s Today today'), nowFig('s-today', 'Supplier · Today today'), nowFig('s-hub', 'Supplier · Shop tab today'), nowFig('c-home_hub__m375l', '/dashboard?hub=1 today')],
      [
        'All four screens match their approved drawings. Nothing here is redrawn.',
        `The event’s loading file (${code('[eventId]/loading.tsx')}) draws a briefing strip, four stat tiles, a journey rail and a decisions board. Today has drawn none of them since 1 Dec. Every child page without its own loading file inherits it.`,
        `The supplier’s Shop and Business tabs have no loading file, so they flash Today’s skeleton (a date and five rows).`,
        'My Home’s loading file returns nothing on purpose: the shell stays and the body is blank.',
        'The event tabs ship as Today · Guests · Suppliers · Memories · Hub. The 6 Dec boards draw Hub before Memories; these boards draw the shipped order.',
      ]),
    notes: `<h3>Routes this layout carries</h3>${routes([
      ['Host', '/dashboard', '(hub)/dashboard/page.tsx', 'Host 3', 'As shipped. Gains a Ghost loading.'],
      ['Host', '/dashboard?hub=1', '(hub)/dashboard/page.tsx', 'Host 3', 'The same page; only the landing rule differs.'],
      ['Host', '/dashboard/[eventId]', 'dashboard/[eventId]/page.tsx', 'Host 3', 'As shipped. Its loading file is redrawn to match. PR #8863 touches this page: build after it merges.'],
      ['Supplier', '/vendor-dashboard', 'vendor-dashboard/page.tsx', 'Supplier 1', 'As shipped. No change.'],
      ['Supplier', '/vendor-dashboard/shop', 'vendor-dashboard/shop/page.tsx', 'Supplier 1', 'As shipped. Gains its own loading file (so does Shop › Business).'],
      ['Admin', '/admin/catalogue', 'admin/catalogue/page.tsx', 'Waits', 'Listed only. Admin layouts wait (owner, 8 Dec).'],
    ])}
      <h3>Rules this board follows</h3>${li([
        'Rule 0: the shipped screens are the drawing. Only the loading states change.',
        'F1: a loading state draws only what its page draws. Known words show at once; unknown values are grey.',
        'Honest states: a number that could not be read says so in its own cell. A count is never guessed.',
        'K1: one filled button per screen: “Create an event” on My Home, “View my page” on Shop. The two Today screens have none.',
        'K2: in dark the top block carries the glow and the page is flat.',
        'One reader per number: days and plan tasks from the event’s Today readers, “coming” from the guest roster, “to pay” from the one money reader, the supplier counts from the funnel reader.',
      ])}
      <h3>What it removes</h3>${li([
        'The out-of-date tiles and boards in the event’s loading file.',
        'The flash of Today’s list on the supplier’s Shop and Business tabs.',
        'A blank page while My Home loads.',
      ])}
      <h3>Found while reading the code (for the build, not for the owner)</h3>${li([
        `“coming” on My Home and on Today reads ${code('rosterStats().yes')}. The wiring rules name ${code('countsTowardEvent')} and ${code('headcountForBasis')} as the one headcount reader. The build confirms these are the same count, or moves the two screens onto the named reader.`,
        'PR #8863 (the guided first login, open) touches these files: build this batch after it merges. PR #8884 merged on 8 Dec; build on top of it.',
      ])}`,
    fq: [],
    looks: [
      ['Loading on the event’s Today', 'The real cover band, then grey list rows. No tiles, no boards.'],
      ['Loading on the supplier’s Shop and Business tabs', 'Each gets its own Ghost: the page frame with grey words.'],
      ['Loading on My Home', 'A Ghost: the name line, “Yours”, a grey photo block and two grey rows.'],
      ['Event tab order', 'Today · Guests · Suppliers · Memories · Hub, as shipped.'],
      ['My Home with no events', '“Plan your first event” is a row; the floating “Create an event” stays the one filled button.'],
      ['1440', 'One reading column beside the rail on all four, as shipped.'],
    ],
  });
}
export const HOME = [homeDash];
