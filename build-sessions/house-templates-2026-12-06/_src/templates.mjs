// B · the five page templates. Every page.tsx sits in exactly one.
import fs from 'node:fs';
import { board, frame, strip, section, shell, btn, ib, sel, row, rows, st, sheet, rise, toast, peso, count, slot, sk, skRow, empty, errorState, readFailed, ic, statesRows, sizesRows, pubShell, pubHero, pubFoot, hubShell } from './lib.mjs';

const NOWJ = JSON.parse(fs.readFileSync(new URL('../now/now.json', import.meta.url), 'utf8'));
const nowShots = (items) => `<div class="now">${items.map(([k, cap]) => `<figure><img alt="" src="data:image/jpeg;base64,${NOWJ[k]}"><figcaption class="cap">${cap}</figcaption></figure>`).join('')}</div>`;
const TCSS = `
.an{position:relative}
.an .pinbadge{width:22px;height:22px;padding:0;display:grid;place-items:center;font-size:11px}
.leg{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:0 24px;max-width:1100px;margin-top:4px}
.leg>div{display:grid;grid-template-columns:28px 1fr;gap:2px 8px;padding:10px 0;border-top:1px solid var(--b-line);font-size:14px}
.leg i{font:11px/22px var(--f-mono);font-style:normal;width:22px;height:22px;border-radius:99px;background:var(--b-fg);color:var(--b-bg);text-align:center}
.leg span{grid-column:2;color:var(--b-mute);font-size:13px}
.slotbox{flex:1;min-height:120px;border:1px dashed var(--ink3);border-radius:var(--r-md);display:grid;place-items:center;text-align:center;color:var(--ink3);font-size:13px;padding:16px}
.kb{flex:none;height:250px;background:var(--wash);border-top:1px solid var(--line);display:grid;place-items:center;color:var(--ink3);font-size:13px}`;
const pinAt = (n, top, left) => `<span class="pinbadge" style="top:${top}px;left:${left}px">${n}</span>`;
const legend = (items) => `<div class="leg">${items.map(([n, t, d]) => `<div><i>${n}</i><b>${t}</b><span>${d}</span></div>`).join('')}</div>`;
const routesTable = (rowsArr) => `<div class="tw"><table class="map"><tr><th>Route group</th><th>What sits in it</th></tr>${rowsArr.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table></div>`;

/** The signed-in template (host · supplier · admin share one frame; only the nav and the tokens differ). */
function signedIn({ file, title, kind, fam, on, page, selWord, doorWord, countFrom, rowsFull, emptyFact, emptyAct, emptyIcon, failWhat, kept, mainIcon, lede, r0, routes, notes, now, nowKeys = [], detailName, detailBody, extraSection = '' }) {
  const pin = (withCount = true) => `${sel(selWord)}${withCount ? `<span class="door on"><u>${count('n', countFrom)} ${doorWord}</u></span>` : ''}<span class="sp"></span>${ib('settings')}`;
  const thumb = (main = true) => `${ib('sliders-horizontal')}<span class="sp"></span>${ib('search')}${main ? ib(mainIcon, 'pri') : ''}`;
  const detail = `<div class="card pad col-g"><div class="h2">${detailName}</div>${detailBody}</div>`;
  const full = shell({ fam, on, title: page, pin: pin(), thumb: thumb(), list: rows(...rowsFull), detail });
  const anat = shell({ fam, on, title: page, pin: pin(), thumb: thumb(), list: `<div class="slotbox">The working surface.<br>One of the 14 layouts.</div>`, detail: `<div class="slotbox">Detail pane from 600 px</div>` });
  const emptyS = shell({ fam, on, title: page, pin: pin(false), thumb: thumb(false), list: `<div class="card">${empty({ fact: emptyFact, action: emptyAct, icon: emptyIcon })}</div>` });
  const failed = shell({ fam, on, title: page, pin: pin(false), thumb: thumb(false), list: errorState({ broke: `Couldn't read ${failWhat}`, kept }) });
  const loading = shell({ fam, on, title: page, pin: `${sel(selWord)}${sk(84, 14)}<span class="sp"></span>${ib('settings')}`, thumb: thumb(), list: rows(skRow(150, 96, 60), skRow(120, 80, 60), skRow(170, 110, 60), skRow(130, 90, 60)), detail: `<div class="card pad col-g">${sk(160, 17)}${sk('100%', 12)}${sk('70%', 12)}</div>` });
  const risen = shell({ fam, on, title: page, pin: pin(), thumb: thumb(), list: rows(...rowsFull), overlay: rise({ title: 'A full-screen tool', body: `<div class="slotbox" style="margin-top:16px">A Maker or a step-by-step setup.<br>RiseScreen, one level only.</div>`, footer: btn('Done', { rank: 'main', cls: 'cta' }) }) });
  const pins = pinAt(1, 16, 4) + pinAt(2, 70, 4) + pinAt(3, 122, 4) + pinAt(4, 330, 4) + pinAt(5, 688, 184) + pinAt(6, 750, 4);
  const anatFrame = frame({ fam, title: 'The frame' }, anat).replace('<div class="fr"', '<div class="fr an"').replace('</div></div><figcaption', `</div>${pins}</div><figcaption`);
  const anatDark = frame({ fam, dark: true, title: 'The frame', note: fam === 'adm' ? 'Admin is monochrome: no glow.' : 'The top block (1 + 2) carries the glow. The page is flat.' }, anat);
  return board({
    file, title, kind, css: TCSS, lede, r0,
    proposed:
      `<section class="sec"><h2>The frame, top to bottom</h2><p>One shell, one <code>&lt;main&gt;</code>. Only slot 4 changes from page to page.</p><div class="strip">${anatFrame}${anatDark}${frame({ fam, size: 't1024', title: 'The frame', note: 'From 1024 the bottom nav becomes the rail. Never a hamburger.' }, anat)}</div>${legend([
        [1, 'Top bar', 'Where you are ▾ · bell · account. One top bar. It never remounts.'],
        [2, 'Page title', 'PageMasthead, 30 px bold. One per screen. 1 + 2 are the top block: in dark they carry the glow.'],
        [3, 'Pinned row · 44 px', 'One selector ▾ · counts as filter doors · ⚙ at the right, never dropped. One per page.'],
        [4, 'Working surface', 'One of the 14 layouts. Its own empty, failed and loading states.'],
        [5, 'Thumb row', 'Sort · search · the ONE main button, last. Frosted pieces, 44 px.'],
        [6, 'Bottom nav / rail', 'At most 5 cells. Below 1024 a frosted bar; from 1024 the left rail.'],
      ])}</section>` +
      section('Full, empty, failed read, loading', 'The shell, the title and the bars are the same in all four. Only the working surface changes. Empty and failed drop the count door and the thumb ＋, so each screen keeps one main button.', statesRows(fam, { full, empty: emptyS, failed, loading })) +
      section('Every screen size (K5)', '320 and 390: one column, main button at the thumb. Foldable open and tablet: two panes, list left and detail right, nothing across the fold. 1024 and 1280: the rail plus the full width.', sizesRows(fam, full)) +
      section('A full-screen tool is a state, not a sixth template', 'A Maker or a setup rises over the page (RiseScreen). The bars slide away. ✕ is at the left; with steps, Back takes its place.', strip(frame({ fam, title: 'Risen' }, risen), frame({ fam, dark: true, title: 'Risen', note: fam === 'adm' ? '' : 'The risen head is the top block: it carries the glow.' }, risen), frame({ fam, size: 't1024', title: 'Risen' }, risen))) + extraSection,
    now: nowShots(nowKeys) + now,
    notes: `<h3>Pages that sit in this template</h3>${routesTable(routes)}${notes}`,
  });
}

function tHost() {
  return signedIn({
    file: 'template-host.html', title: 'T-Host', kind: 'Page template 2 of 5', fam: 'ev', on: 'Guests', page: 'Guests', selWord: 'Guests · All', doorWord: 'attending', countFrom: 'computeGuestStats', mainIcon: 'plus',
    rowsFull: [row({ t: 'Ana Reyes', s: 'Family · Table 2', e: st('Attending', 'ok'), on: true }), row({ t: 'Miguel Cruz', s: 'Friends', e: st('Pending', 'q') }), row({ t: 'Bea Santos', s: 'Work · Table 5', e: st('Attending', 'ok') }), row({ t: 'Lolo Ben Reyes', s: 'Family', e: st('Declined', 'q') })],
    detailName: 'Ana Reyes', detailBody: `<div class="kv"><span>Reply</span><b>Attending</b></div><div class="kv"><span>Table</span><b>Table 2</b></div><div class="kv"><span>Group</span><b>Family</b></div>`,
    emptyFact: 'No guests yet', emptyAct: 'Add guest', emptyIcon: 'plus', failWhat: 'the guest list', kept: 'Your guests and their replies are unchanged.',
    lede: 'The frame for every host and coordinator page: the event dashboard, onboarding, pay and receipts. One shell, one title, one pinned row, one main button at the thumb.',
    r0: {
      exists: 'Approved <code>prototypes/event_dashboard_simpler_2026-12-01/</code> (the kit every December host drawing reuses), <code>budget_simplest_2026-12-03/</code> and <code>schedule_simplest_2026-12-03/</code> (desktop shell with a right pane), <code>design_template_sheet_2026-11-14_fable.html</code>. Shipped: <code>app-rail-shell.tsx</code>, the event layout\'s one <code>&lt;main class="sn-vt-page"&gt;</code>, <code>PageMasthead</code>, <code>pinned-row.tsx</code>, <code>ThumbRow</code>, <code>BottomNav</code>.',
      missing: 'A slot-only template with all four states, and the foldable and tablet frames (K5 was locked on 6 Dec, after every drawing). 56 dashboard pages draw no masthead. Only 38 of 124 host routes paint dark.',
      delta: 'Same shell, unchanged. This board names the six slots, proves the four states and the five sizes, and applies the 6 Dec ruling: dark on every signed-in host route.',
    },
    routes: [['(hub), dashboard/*', 'Every event page: Today, Guests, Suppliers, Hub, Memories and their sub-pages'], ['onboarding', 'Starting an event (a risen step-by-step)'], ['pay, receipts, proposals', 'Paying and its paper'], ['panood/control, samahan/chat', 'Live control and chat (risen, full screen)']],
    nowKeys: [['host', 'Guests today · 375 light · live audit shot, 6 Dec'], ['hostd', 'Guests today · 375 dark']],
    now: `<div class="notes"><h3>What ships today</h3><ul><li>The shell, the top bar and the bottom nav are shared and already house style.</li><li>72 of 128 dashboard pages draw the masthead. The rest carry a local header.</li><li>About 15 private shells and 48 <code>layout.tsx</code> files exist across the app.</li><li>Only 38 of 124 host routes paint dark.</li><li>Screens with more than one accent button: the seat plan, the Maker top bar.</li></ul></div>`,
    notes: `<h3>Rules this board follows</h3><ul><li>HOUSE C3: pinned row → working surface → thumb row. One pinned row, 44 px. Tools in the lower third.</li><li>K1: the thumb row's last round is the screen's one main button. K2: glow on the top block only. K5: five sizes.</li><li>Law 9: a page is in the menu (<code>lib/customer-menu.ts</code>) and reachable.</li></ul>
      <h3>What it removes</h3><ul><li>Per-page headers and private shells. A sixth "tool" template.</li></ul>
      <h3>Open questions</h3><ul><li><b>Title and the pinned row.</b> PageMasthead draws no visible title by default (<code>shown</code> is off). HOUSE B5 says one 30 px title per screen. This board draws the title shown on every page. Confirm.</li><li><b>Card radius.</b> The corpus says 12 for cards; the shipped token <code>--m-r-md</code> and CLAUDE.md § 3 still say 14. Drawn at 12.</li><li><b>Card edge.</b> Part I says a 1 px hairline and no shadow. The shipped frame still has a soft lift and no line. Drawn as a hairline.</li></ul>`,
  });
}

function tSupplier() {
  return signedIn({
    file: 'template-supplier.html', title: 'T-Supplier', kind: 'Page template 3 of 5', fam: 'sup', on: 'Clients', page: 'Clients', selWord: 'Clients · All', doorWord: 'booked', countFrom: 'BOOKED_EVENT_VENDOR_STATUSES', mainIcon: 'send',
    rowsFull: [row({ t: 'Carmina &amp; Paolo', s: 'Wedding · 14 Feb', eb: peso('event_vendor_money_read'), e: st('Booked', 'ok'), on: true }), row({ t: 'Reyes 50th', s: 'Anniversary · 2 Mar', e: st('Asked', 'acc') }), row({ t: 'Lia turns 7', s: 'Birthday · 9 Mar', eb: peso('event_vendor_money_read'), e: st('Quote sent', 'q') })],
    detailName: 'Carmina &amp; Paolo', detailBody: `<div class="kv"><span>Your booking</span><b>${peso('event_vendor_money_read')}</b></div><div class="kv"><span>Paid</span><b>${peso('event_vendor_money_read')}</b></div><div class="kv"><span>Guests</span><b>${count('n', 'headcountForBasis')}</b></div>`,
    emptyFact: 'No clients yet', emptyAct: 'Share your shop', emptyIcon: 'share', failWhat: 'your clients', kept: 'Your bookings and chats are unchanged.',
    lede: 'The same frame as the host side, with the supplier\'s five tabs and the supplier colours as tokens only: the blue in light, navy with a gold main button in dark.',
    r0: {
      exists: 'Approved <code>prototypes/supplier_five_tabs_2026-12-01/</code> (Today · Clients · Service cards · Shop · Portfolio), the 2 Dec colours ruling (Luminous Blue Hour), <code>long_press_select_2026-12-03/</code> (the only drawing on the new colours). Shipped: <code>supplier-look.css</code>, <code>vendor-nav-destinations.ts</code>, the one-selector top row.',
      missing: 'The approved five-tab drawing wears the old blue and needs JavaScript. No drawing has the new supplier light and dark side by side, or the foldable and tablet frames. Only 9 of 94 supplier pages draw a masthead.',
      delta: 'The approved five-tab shell, unchanged, re-skinned with the shipped <code>supplier-look.css</code> values and drawn script-free with all four states and five sizes.',
    },
    routes: [['vendor-dashboard/*', 'Today, Clients, Service cards, Shop, Portfolio and their sub-pages'], ['open-shop, claim, vendor/*', 'Opening or claiming a shop (risen step-by-step, or a join card)'], ['creators', 'Storytellers']],
    nowKeys: [['sup', 'Clients today · 375 light · audit shot, 6 Dec']],
    now: `<div class="notes"><h3>What ships today</h3><ul><li>The five tabs and the supplier colours are live.</li><li>9 of 94 supplier pages draw the masthead. The supplier area uses its own top row: one selector, the count doors and ⚙.</li><li><code>/open-shop</code> has no main button. The quote maker is crammed into the chat thread. <code>/shop/promote</code> crashes on desktop in the lab.</li><li>The supplier ReadFailed is a local copy with 24 users.</li></ul></div>`,
    notes: `<h3>Rules this board follows</h3><ul><li>Dark standard § 1: supplier family. Glow from the supplier blue, second light gold. Main button gold with navy words in dark.</li><li>K1: one main button per scope. The supplier blue (gold in dark) is used only for it, the on state and the one key number.</li><li>Money: a supplier sees its own booking only, read through <code>event_vendor_money_read</code>. A hidden amount draws "—".</li></ul>
      <h3>What it removes</h3><ul><li>The old blue (<code>#2272E6</code> family) in drawings. Local top rows that are not the one selector.</li></ul>
      <h3>Open questions</h3><ul><li><b>Title on supplier pages.</b> The supplier top row is "one selector" by an Oct ruling, and most supplier pages show no 30 px title. This board draws the title plus the selector row, the same as the host side. If the selector row alone should be the title, say so.</li><li><b>Supplier dark link colour and tile.</b> Taken from <code>supplier-look.css</code> as shipped. The corpus dark table (HOUSE B4) matches.</li></ul>`,
  });
}

function tAdmin() {
  return signedIn({
    file: 'template-admin.html', title: 'T-Admin', kind: 'Page template 5 of 5', fam: 'adm', on: 'Money', page: 'Payouts', selWord: 'Money · Payouts', doorWord: 'to pay', countFrom: 'admin payouts read', mainIcon: 'check',
    rowsFull: [row({ t: 'Lira Catering', s: 'Ref S89PAY-…', eb: peso('payments'), e: st('To pay', 'warn'), on: true }), row({ t: 'Studio Amihan', s: 'Ref S89PAY-…', eb: peso('payments'), e: st('To pay', 'warn') }), row({ t: 'Casa Marikit', s: 'Ref S89PAY-…', eb: peso('payments'), e: st('Paid', 'ok') })],
    detailName: 'Lira Catering', detailBody: `<div class="kv"><span>Amount</span><b>${peso('payments')}</b></div><div class="kv"><span>Reference</span><b>${slot('S89PAY id', 'generate_public_id')}</b></div><div class="kv"><span>Receipt</span><b>On file</b></div>${btn('Mark as paid', { icon: 'check', rank: 'main' })}`,
    emptyFact: 'Nothing to pay out', emptyAct: 'See paid', emptyIcon: 'list', failWhat: 'payouts', kept: 'No payout was changed.',
    lede: 'The same frame in monochrome. Surfaces are grey and white, words are black, and only the buttons keep their colour. No glow in dark. Five bar tabs plus Setup.',
    r0: {
      exists: 'Approved <code>prototypes/admin_five_tabs_2026-11-13/</code> (Work · Money · People · Catalogue · Insights, with every pop-up), the Focus | Full drawing, <code>admin_accounts_insights_2026-11-14_fable.html</code>. Shipped: <code>admin-look.css</code> (monochrome), <code>lib/admin/admin-pages.ts</code>, PageMasthead on 117 of 118 pages.',
      missing: 'The approved shell was drawn before the monochrome look and needs JavaScript. A legacy menu (<code>admin-nav-groups.tsx</code>) still shadows the live one. Failed reads render as ₱0, 0 or "Untitled event". The admin layout runs five awaited rounds before every page.',
      delta: 'The approved five tabs, unchanged, re-skinned to the shipped monochrome values, script-free, with honest failed reads and the five sizes. One navigation.',
    },
    routes: [['admin/*', 'Work, Money, People, Catalogue, Insights, Setup and their views (118 page files; 82 URLs forward-only per the audit)']],
    nowKeys: [['adm', 'Money desk today · 375 light · audit shot, 6 Dec']],
    now: `<div class="notes"><h3>What ships today</h3><ul><li>117 of 118 admin pages draw the masthead.</li><li>Two navigations: the live menu and a legacy shadow that drives ⌘K and disagrees on 8 places and 6 names.</li><li>Problems (<code>connection-logs</code>) has its own colour system.</li><li>Force majeure shows 6 "Apply" buttons.</li><li>Failed reads show ₱0, 0 or "Untitled event".</li></ul></div>`,
    notes: `<h3>Rules this board follows</h3><ul><li>Dark standard § 1: admin is monochrome, buttons keep their colour, no glow.</li><li>Law 7: a failed read says "Couldn't read", never ₱0.</li><li>K1: one main button per scope. Admin dangers go under one "Account actions ▾" and through the one confirm sheet (6 Dec E10).</li></ul>
      <h3>What it removes</h3><ul><li>The legacy menu, the in-page pickers that repeat the selector, the always-open desktop search (it becomes ⌘K).</li></ul>
      <h3>Open questions</h3><ul><li><b>The main button's colour in admin.</b> "Buttons keep their colour" is drawn as the terracotta main button on grey. Confirm it is terracotta and not ink.</li><li><b>Focus | Full.</b> The approved Focus and Full modes are not redrawn here. They sit inside the Work tab.</li></ul>`,
  });
}

function tPublic() {
  const fineP = '<p class="fine">Free. No account needed to start.</p>';
  const shelf = (items) => `<div class="shelf">${items.map(([a, b]) => `<div><div class="ph photo"><span class="pl">photo</span></div><b>${a}</b><span>${b}</span></div>`).join('')}</div>`;
  const body = `${pubHero({ kick: 'Plan it · Live it · Keep it', h1: 'The home of every Filipino celebration.', photo: 'photo · an upscale Filipino event, real guests' })}${btn('Start planning', { rank: 'main', cls: 'web' })}${fineP}<div class="chips"><span class="chip">Weddings</span><span class="chip">Debuts</span><span class="chip">Birthdays</span><span class="chip">Anniversaries</span></div><div class="shead"><h2>What are you planning?</h2><span>See all →</span></div>${shelf([['Wedding', 'Guest list, seat plan, Event Hub'], ['Debut', 'Program and 18 roses'], ['Birthday', 'Invites and photos'], ['Reunion', 'One album for all']])}`;
  const anat = `<div class="slotbox" style="aspect-ratio:358/300;flex:none">Hero · an inset photo, 22 px corners.<br>Kicker · headline · one line on it.</div>${btn('The one terracotta button', { rank: 'main', cls: 'web' })}<p class="fine">One fine-print line</p><div class="slotbox" style="flex:none;min-height:150px">Blocks, in page order:<br>1 show it working · 2 remove the fear · 3 sell the upgrade.<br>Shelves, plan rows, ⓘ notes.</div><div class="slotbox" style="flex:none;min-height:90px">Close: headline → the same button → fine print</div>${pubFoot()}`;
  const emptyB = `${pubHero({ kick: 'Suppliers', h1: 'Wedding Catering in Tagaytay', photo: 'photo', short: true })}<div class="shead"><h2>Verified shops</h2></div><div style="border-top:1px solid var(--line);border-bottom:1px solid var(--line);padding:16px 0;display:flex;flex-direction:column;gap:12px;align-items:flex-start"><b>No shops here yet</b>${btn('See all caterers', { rank: 'main' })}</div>${pubFoot()}`;
  const failB = `${pubHero({ kick: 'Set na \'yan · Pricing', h1: 'Build your whole event in one place.', photo: 'photo', short: true })}<div><div class="plan"><div class="t"><b>Free</b><span>Plan the whole event</span></div><div class="p">${readFailed()}</div></div><div class="plan"><div class="t"><b>Event Plus</b><span>The day, live</span></div><div class="p">${readFailed()}</div></div><div class="plan"><div class="t"><b>Event Pro</b><span>Everything, kept</span></div><div class="p">${peso('platform_retail_catalog_v2')}</div></div></div><p class="fine">Some prices could not be read. Nothing here is free unless it says Free.</p>${pubFoot()}`;
  const loadB = `${pubHero({ kick: 'Plan it · Live it · Keep it', h1: 'The home of every Filipino celebration.', photo: 'photo · shows on a wash while it loads' })}${btn('Start planning', { rank: 'main', cls: 'web' })}${fineP}<div class="shead"><h2>Suppliers near you</h2></div><div class="shelf">${[0, 1, 2, 3].map(() => `<div>${sk('100%', 180, 'border-radius:12px;margin-bottom:8px')}${sk(110, 13)}${sk(80, 10, 'margin-top:6px')}</div>`).join('')}</div>`;
  const pins = pinAt(1, 16, 4) + pinAt(2, 150, 4) + pinAt(3, 386, 4) + pinAt(4, 520, 4) + pinAt(5, 676, 4) + pinAt(6, 760, 4);
  const anatFrame = frame({ fam: 'pub', title: 'The frame', note: 'Light only today (K2.4).' }, pubShell({ body: anat })).replace('<div class="fr"', '<div class="fr an"').replace('</div></div><figcaption', `</div>${pins}</div><figcaption`);
  const sticky = btn('Start planning', { rank: 'main', cls: 'web' });
  return board({
    file: 'template-public.html', title: 'T-Public', kind: 'Page template 1 of 5', css: TCSS,
    lede: 'The frame for every signed-out page: the website, the doors, the public shop pages, help and the join cards. A white page, one terracotta button, static and complete on arrival. These pages are light only today, so this board draws light only.',
    r0: {
      exists: 'Approved Home v6 in <code>prototypes/front_page_home_2026-11-20_usp/</code>, approved <code>for_suppliers_redesign_2026-11-23/</code>, the approved sign-in card <code>login_simple_dark_2026-11-24/</code>, HOUSE Part H (tokens, blocks, page order). Shipped: <code>AppRailShell variant="doorway"</code>, <code>front-door.css</code>.',
      missing: 'The shell as slots, the four states, and widths past a phone. 30 of 77 public pages are still the old design. Public pages are sent uncached, so 76 of 77 load slower than the 0.7 s target. Public pages have a loading state 7% of the time.',
      delta: 'The approved Home shell, abstracted into slots. Nothing new: the top bar, the hero, the one button, shelves, plan rows, the close and the footer from Part H.',
    },
    proposed:
      `<section class="sec"><h2>The frame, top to bottom</h2><p>Part H building blocks. The page order is always: show it working, remove the fear, sell the upgrade.</p><div class="strip">${anatFrame}${frame({ fam: 'pub', size: 't1024', title: 'The frame', note: 'Past a phone: a 720 px column, the hero goes 16:9, the button is auto-width. The top bar shows its links.' }, pubShell({ body: anat }))}</div>${legend([
        [1, 'Top bar · 56 px', 'Menu · SETNAYAN · one quiet Sign in pill. Sticky, page colour. The only place a hamburger is allowed.'],
        [2, 'Hero', 'An inset photo, 22 px corners. Kicker, headline and one line on a readable band. Never a flat scrim.'],
        [3, 'The one button', 'Terracotta, 48 px, full width on a phone. One per page. A fine-print line under it.'],
        [4, 'Blocks', 'Shelves with no border and no shadow. Plan rows with hairlines, opening in place. ⓘ notes. Never a coloured side stripe.'],
        [5, 'Close', 'Headline → the same button → fine print.'],
        [6, 'Footer', 'Centred 44 px links, the copyright line, "Prices in Philippine peso".'],
      ])}</section>` +
      section('Full, empty, failed read, loading', 'The page is static and cached, so it is complete on arrival. Only a live part (a shelf of real shops, a price) can be empty, fail or load. A price that could not be read says so: never ₱0, never "Free".',
        statesRows('pub', { full: pubShell({ body, sticky }), empty: pubShell({ body: emptyB }), failed: pubShell({ body: failB }), loading: pubShell({ body: loadB, sticky }) }, { darkToo: false, note: { full: 'Home. The sticky bar repeats the hero button: the same one button.', empty: 'A live shelf with nothing to show: one honest line, one action. Never fake cards.', failed: 'Two prices failed. The third reads true.', loading: 'Only the live shelf shows Ghost. The hero photo sits on a wash.' } })) +
      section('Every screen size (K5)', 'No rail on public pages. From 600 the content keeps a 720 px column: never a stretched phone, never a phone strip.', sizesRows('pub', pubShell({ body }), { darkToo: false })),
    now: nowShots([['pub', 'Home today · 375 · top of the page · audit shot, 6 Dec']]) + `<div class="notes"><h3>What ships today</h3><ul><li>Home and For Suppliers are closest to the standard.</li><li>30 of 77 public pages are still the old design: <code>/about</code>, <code>/our-story</code>, <code>/pricing</code>, <code>/suppliers</code>, <code>/download</code>, <code>/creators</code> and the older feature pages.</li><li>Public pages are sent <code>no-store</code>: 76 of 77 are over 0.7 s.</li><li><code>/about</code> shows four filled buttons.</li><li>12 older feature pages repeat <code>/features/&lt;slug&gt;</code>. They forward; they are not drawn.</li></ul></div>`,
    notes: `<h3>Pages that sit in this template</h3>${routesTable([['(shell)/*', 'Home, For Suppliers, For Coordinators, Features, Pricing, About, Our story, Download'], ['login, signup, reset', 'The sign-in card'], ['v/[slug] (/{shop})', 'Public shop pages'], ['help, articles', 'Help and Articles'], ['join, host/accept, vendor/claim, i, u', 'Join and accept cards'], ['/suppliers/*', 'The public directory']])}
      <h3>Rules this board follows</h3><ul><li>HOUSE Part H: tokens, type, blocks, page order, website motion (CSS only: hero settle Rise 700, reveal on view, no scroll-hijack).</li><li>K1: one terracotta button per page. K2.4: public pages are light only today, said here on the first board.</li><li>docs/brand.md: no price typed, no speed, rank or safety claim, nothing that is still coming.</li></ul>
      <h3>What it removes</h3><ul><li>The old DoorwayPage look, bordered example cards, coloured side stripes, second and third filled buttons.</li></ul>
      <h3>Open questions</h3><ul><li><b>Website dark (HOUSE § 12 #1).</b> Unruled. Default: light only. The sign-in cards and <code>/open-shop</code> follow the phone today.</li><li><b>Features page "premium pass" (§ 12 #3), hero heights (#4), plan rows built three ways (#5).</b> Unruled. This board draws the § 12 defaults: shared Part H blocks, hero 358/420 (Pricing shorter), one <code>details</code> plan row.</li><li><b>Hero headline.</b> Home's approved line is used. Other pages read their words from <code>lib/feature-pages</code>.</li></ul>`,
  });
}

function tGuest() {
  const shots = `<div class="rowf"><span class="lab" style="flex:1">Your shots</span><span class="q">See all ${count('n', 'guest shots')} ›</span></div><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px">${[0, 1, 2, 3].map(() => '<div class="ph photo" style="aspect-ratio:1"></div>').join('')}</div>`;
  const countdown = `<div class="card pad ctr" style="display:flex;flex-direction:column;gap:6px"><div class="lab">Until we say I do</div><div class="hserif num" style="font-size:34px">${slot('days · hours · mins', 'events.event_date', true)}</div></div>`;
  const home = hubShell({ cover: true, on: 'Home', body: `${countdown}${btn('Reply to the invitation', { rank: 'main', cls: 'cta' })}${shots}` });
  const anatBody = `<div class="slotbox" style="flex:none;min-height:110px">The page's one job.<br>One of the guest layouts.</div><div class="slotbox" style="flex:none;min-height:56px">One main button</div><div class="slotbox" style="flex:none;min-height:90px">The guest's own things</div>`;
  const emptyS = hubShell({ cover: true, on: 'Home', body: `${countdown}<div class="card">${empty({ fact: 'Your invitation comes here', line: '' })}</div>` });
  const failed = hubShell({ cover: true, on: 'Home', body: errorState({ broke: "Couldn't read this event", kept: 'Your reply and your photos are unchanged.' }) });
  const dead = hubShell({ noNav: true, title: 'Ana and Miguel', body: `<div class="center ctr" style="padding:24px 0"><div class="h2 hserif" style="font-size:26px">This link has ended</div>${btn('Open my invitation', { rank: 'main', cls: 'cta' })}</div>` });
  const loading = hubShell({ cover: true, on: 'Home', body: `<div class="card pad ctr" style="display:flex;flex-direction:column;gap:8px;align-items:center">${sk(120, 10)}${sk(180, 30)}</div>${sk('100%', 52, 'border-radius:999px')}<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px">${[0, 1, 2, 3].map(() => sk('100%', 80, 'border-radius:12px')).join('')}</div>` });
  const sheetS = hubShell({ cover: true, on: 'Home', body: `${countdown}${btn('Reply to the invitation', { rank: 'main', cls: 'cta' })}`, overlay: sheet({ title: 'Will you come?', auto: true, body: `<div class="opt on"><span>Yes, I will be there</span><span class="sp"></span>${ic('check', 18)}</div><div class="opt"><span>Sorry, I cannot come</span></div>`, footer: btn('Send reply', { rank: 'main', cls: 'cta' }) }) });
  const pins = pinAt(1, 90, 4) + pinAt(2, 300, 4) + pinAt(3, 420, 4) + pinAt(4, 760, 4);
  const anatFrame = frame({ fam: 'hub', title: 'The frame', note: 'The colours and the display face are the couple\'s theme.' }, hubShell({ cover: true, on: 'Home', body: anatBody })).replace('<div class="fr"', '<div class="fr an"').replace('</div></div><figcaption', `</div>${pins}</div><figcaption`);
  const st4 = (fam) => strip([['Full', home], ['Empty', emptyS], ['Failed read', failed], ['Loading', loading]].map(([t, h]) => frame({ fam, title: t }, h)));
  return board({
    file: 'template-guest.html', title: 'T-Guest', kind: 'Page template 4 of 5', css: TCSS,
    lede: 'The guest Event Hub. A guest never signs in: one link and a QR pass. The colours and the display type are the couple\'s own theme, read as data. The frame, the button, the sheet, the toast and the honest states are still the house pieces.',
    r0: {
      exists: 'Approved <code>prototypes/walkthrough5_two_drawings_2026-12-01.html</code> § 1 (cover first, then the countdown, one line, the guest\'s shots; tabs Home · Memories · Camera · Me), approved <code>event_hub_exit_and_leave_2026-12-03_fable.html</code>, the approved offline frame Q. Shipped: the <code>[slug]</code> layout, <code>lib/hub-theme-tokens.ts</code>.',
      missing: 'What is fixed and what the theme may change, on one board. The Hub loads in 2.1 to 3.7 s. Guest pages have a loading state 26% of the time. Dead-link cards are drawn five ways. Several guest doors end in a wall.',
      delta: 'The approved Hub order, unchanged. This board separates the fixed frame from the theme slots, shows two themes instead of light and dark, and gives every dead end one "Open my invitation" button (6 Dec E8).',
    },
    proposed:
      `<section class="sec"><h2>The frame</h2><p>Fixed: the order, the sizes, the pieces and the words. From the theme: five colours (Dominant · Supporting · Accent · Neutral · Accent 2) and the display face. Never the app look, never the app's dark glow.</p><div class="strip">${anatFrame}${frame({ fam: 'hub2', title: 'The frame · another theme' }, hubShell({ cover: true, on: 'Home', body: anatBody }))}</div>${legend([
        [1, 'Cover', 'The couple\'s logo, names, date. The same for an invited guest and a visitor. No Account button: guests never sign in.'],
        [2, 'The page\'s one job', 'Home: the countdown. An inner page: one Back to the Hub, a themed head, one job.'],
        [3, 'One main button', 'In the theme\'s accent, with its label colour computed for contrast (4.5:1 or better).'],
        [4, 'Tabs', 'Home · Memories · Camera · Me. Only the tab you are on is dark.'],
      ])}</section>` +
      section('Full, empty, failed read, loading · two themes', 'The Event Hub has no app dark mode: it wears the couple\'s theme. So the second row is a second theme, not dark. QR codes stay dark on white in every theme.', st4('hub') + st4('hub2')) +
      section('A pop-up and a dead end', 'A guest pop-up is the house Sheet on the one backdrop (K3). A link that has ended gets one way forward.', strip(frame({ fam: 'hub', title: 'Reply · Sheet', note: 'One question, one main button that names what happens.' }, sheetS), frame({ fam: 'hub2', title: 'Reply · Sheet' }, sheetS), frame({ fam: 'hub', title: 'Dead end', note: 'One line, one button.' }, dead), frame({ fam: 'hub2', title: 'Dead end' }, dead))) +
      section('Every screen size (K5)', 'A guest page is one centred column, at most 560 px, at every width. No rail. Tabs stay at the bottom.', strip(['p320', 'fold', 't1024', 'd1280'].map((s) => frame({ size: s, fam: 'hub', title: 'Full' }, home)))),
    now: nowShots([['hub', 'The Event Hub today · 375 · audit shot, 6 Dec']]) + `<div class="notes"><h3>What ships today</h3><ul><li>The Hub opens on the guest's own selfies; the cover, names and date do not appear for an invited guest (fixed in the approved 1 Dec drawing).</li><li>The cover shows "Confirm attendance" and "Reply": two buttons for one act.</li><li><code>find-seat</code>'s "FIND MY TABLE" main button is painted grey and looks disabled.</li><li>The Hub loads in 2.1 to 3.7 s; <code>find-seat</code> is the slowest.</li><li>Dead-link and error cards are drawn five different ways.</li><li>Doors that end in a wall: Papic guest and pool, <code>find-my-table</code>, "Make your avatar".</li></ul></div>`,
    notes: `<h3>Pages that sit in this template</h3>${routesTable([['[slug]/*', 'The Hub home and its inner pages: find-seat, seat, venue, everyone, E-Gifts, print'], ['papic (guest)', 'The guest camera and the guest\'s own photos'], ['panood/program, wall, live', 'Screens a guest watches'], ['i, u', 'Invite and person doors']])}
      <h3>Rules this board follows</h3><ul><li>North Star: a guest never logs in. HOUSE B3: the Hub wears the couple's 5-colour theme, never the app look. Dark standard § 1: never the app's glow.</li><li>K1: one main button per page. K3: guest pop-ups use the one Sheet and backdrop. K5: one column at every size.</li><li>Press feel is off inside the Hub (<code>press-feel.tsx</code> skips <code>.sn-editorial</code>); the Hub keeps its own quiet press.</li></ul>
      <h3>What it removes</h3><ul><li>The Account button for a guest. The full-width selfie grid at the top. The second reply button. Five kinds of dead-link card.</li></ul>
      <h3>Open questions</h3><ul><li><b>Dark for a guest.</b> The Hub has no dark mode of its own; a dark look exists only if the couple picks a dark theme. Confirm that the phone's dark setting should not change a couple's theme.</li><li><b>Contrast of couple themes.</b> A couple can pick colours that fail 4.5:1. The label colour on the main button is computed, but body text on the page colour is not checked here.</li><li><b>Countdown.</b> Drawn as a slot. The live numbers come from the event date.</li></ul>`,
  });
}

export const TEMPLATES = [tPublic, tHost, tSupplier, tGuest, tAdmin];
