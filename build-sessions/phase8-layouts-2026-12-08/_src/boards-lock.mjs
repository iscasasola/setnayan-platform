// Board 6 · Add-on or lock card. The layout is the card the owner approved on 16 Nov 2026 and confirmed on 8 Dec
// ("built as drawn"): corpus prototypes/event_pages_memories_doors_2026-11-16, panel p-live. This board does NOT
// redraw it. It shows the card's four states at both sizes and puts the other kept screens on it.
import { hubShell, frame, strip, section, btn, ib, sel, st, row, rows, sk, skRow, slot, count, peso, ic, empty, errorState, readFailed, sheet, toast } from './ht.mjs';
import { board8, shell, bare, phoneStates, wideStates, pair, one, nowFig, nowView, routes, li, code } from './lib8.mjs';

const CSS = `
.bk{display:inline-flex;align-items:center;gap:4px;min-height:44px;font-size:13px;font-weight:600;color:var(--ink3);padding:0 16px}
.buy{display:flex;flex-direction:column;gap:10px;padding:18px}
.buy .eyb{font-size:12px;font-weight:600;color:var(--ink3)}
.buy h2{font-size:22px;font-weight:700;letter-spacing:-.015em;line-height:1.15}
.buy .hp{font-size:14px;color:var(--ink2)}
.buy .acts{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:4px}
.buy .prc{font-size:19px;font-weight:700}
.buy .hl{font-size:12.5px;color:var(--ink3)}
.buy .hl u{text-underline-offset:3px}
.sprow{display:flex;align-items:center;gap:12px;min-height:56px;padding:8px 14px}
.sprow .tt{flex:1;min-width:0}.sprow .tt b{display:block;font-weight:600;font-size:15px}.sprow .tt small{font-size:13px;color:var(--ink3)}
.lk-cols{display:flex;flex-direction:column;gap:12px}
.art{height:96px;border-radius:var(--r-md);background:linear-gradient(160deg,var(--wash),var(--tile));display:grid;place-items:center;color:var(--ink3);font:10px var(--f-mono);letter-spacing:.06em;text-transform:uppercase}
.info .kv{padding:8px 0}
.ctl{flex:1;min-height:0;display:flex;flex-direction:column;background:#0d0c0b;color:#f3efe8}
.ctl .tb{display:flex;align-items:center;gap:10px;min-height:56px;padding:0 12px;flex:none}
.ctl .tb .ex{font-size:14px;font-weight:600;display:flex;align-items:center;gap:4px;opacity:.9}
.ctl .chip{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border-radius:99px;font-size:12px;font-weight:700;background:rgb(255 255 255/.12)}
.ctl .chip::before{content:"";width:8px;height:8px;border-radius:9px;background:#8c877f}
.ctl .chip.on{background:#B3261E;color:#fff}.ctl .chip.on::before{background:#fff}
.ctl .pv{flex:1;min-height:0;margin:0 12px;border-radius:12px;background:linear-gradient(160deg,#4a443c,#2a2622);position:relative}
.ctl .pv span{position:absolute;left:12px;bottom:10px;font:10px var(--f-mono);letter-spacing:.06em;text-transform:uppercase;opacity:.7}
.ctl .chs{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:10px 12px;flex:none}
.ctl .chs div{aspect-ratio:16/10;border-radius:8px;background:#26231e;position:relative}
.ctl .chs i{position:absolute;left:6px;bottom:5px;font:10px var(--f-mono);font-style:normal;opacity:.8}
.ctl .chs .live{outline:2px solid #B3261E}
.ctl .tr{flex:none;display:flex;gap:8px;padding:8px 12px 16px}
.ctl .tr .btn{flex:1;height:52px;font-size:15px;font-weight:600}
.ctl .tr .end{background:#B3261E;color:#fff}
.ctl .tr .go{background:#f3efe8;color:#1c1a17}
.ctl .tr .q2{background:rgb(255 255 255/.12);color:#f3efe8;flex:0 0 auto;padding:0 16px}
.wl{display:flex;flex-direction:column;gap:8px;padding:14px}
.wl .pl{aspect-ratio:16/9;border-radius:var(--r-sm);background:linear-gradient(160deg,#4a443c,#2a2622)}
@container (min-width:600px){
  .lk-cols{flex-direction:row;align-items:flex-start}
  .lk-cols>.l{flex:0 0 400px;display:flex;flex-direction:column;gap:12px}
  .lk-cols>.r{flex:1;min-width:0;display:flex;flex-direction:column;gap:12px}
}
@container (min-width:1000px){.bk{padding:0 32px}.scroll.lk{max-width:980px}}
`;

function lockCard() {
  // The 16 Nov card. o: { eyb, title, line, word, price, fine, state }
  const buy = (o) => {
    const price = o.state === 'ghost' ? sk(70, 19) : o.state === 'unread' ? readFailed('Couldn’t read') : o.price || '';
    let acts = `<div class="acts">${btn(o.word, { rank: 'main' })}<b class="prc num">${price}</b></div>`;
    if (o.state === 'pending') acts = `<div class="acts">${btn('Verifying', { icon: 'clock-3' })}${st('Verifying payment', 'warn')}</div>`;
    if (o.state === 'owned') acts = `<div class="acts">${btn(o.open || 'Open', { icon: 'rocket', rank: 'main' })}${st(o.ownedWord || 'Active on this event', 'ok')}</div>`;
    if (o.state === 'ended') acts = `<div class="acts">${st('Event ended', 'q')}</div>`;
    if (o.state === 'unread') acts = `<div class="acts">${btn('Try again', { icon: 'rotate-cw', rank: 'main' })}<b class="prc num">${price}</b></div>`;
    if (o.state === 'noprice') acts = `<div class="acts">${st('Price not set yet', 'q')}</div>`;
    return `<div class="card buy"><span class="eyb">${o.eyb}</span><h2>${o.state === 'ghost' ? sk('80%', 22) : o.title}</h2><p class="hp">${o.state === 'ghost' ? sk('95%', 12) : o.line}</p>${acts}${o.fine ? `<p class="hl">${o.fine}</p>` : ''}${o.second || ''}</div>`;
  };
  const have = (title, list, ghost) => `<div><span class="lab" style="display:block;margin-bottom:6px">${title}</span><div class="card rows">${list.map(([b, s]) => `<div class="sprow"><span class="tt"><b>${ghost ? sk(150, 13) : b}</b><small>${ghost ? sk(200, 10, 'margin-top:6px') : s}</small></span></div>`).join('')}</div></div>`;

  // ───── host · Live Watch (the 16 Nov panel) ─────
  const LIVE_HAVE = [['More than one camera', 'Phones join as cameras with a QR'], ['A control room', 'Cut between cameras live'], ['Your venue screens', 'Show the stream in the room'], ['A link for everyone far away', 'Opens in any browser']];
  const liveSecond = `<p class="hl"><u>Go live with one camera</u> — included</p>`;
  const host = (o) => shell({
    fam: 'ev', on: 'Today', title: o.mast || 'Live stream', sub: o.sub || 'Live Watch',
    body: `<span class="bk">${ic('chevron-left', 16)}Today</span><div class="scroll lk"><div class="lk-cols"><div class="l">${o.card}</div><div class="r">${o.right || ''}</div></div></div>`,
    overlay: o.overlay || '',
  });
  const liveBase = { eyb: 'Live Watch', title: 'Stream it live — your way.', line: 'One price, per event — the single-camera livestream stays included.', word: 'Unlock Live Watch', price: peso('platform_retail_catalog_v2 · LIVE_STUDIO · formatPhp'), fine: 'one price per event', second: liveSecond };
  const liveRight = (g) => `${have('What you’ll have', LIVE_HAVE, g)}`;
  const lvFull = host({ card: buy(liveBase), right: liveRight() });
  const lvEnded = host({ card: buy({ ...liveBase, state: 'ended', fine: 'Your event ended. Past purchases stay available; new purchases are paused.', second: '' }), right: liveRight() });
  const lvFailed = host({ card: buy({ ...liveBase, state: 'unread', fine: 'Couldn’t check your order. You have not been charged.', second: '' }), right: liveRight() });
  const lvLoading = host({ card: buy({ ...liveBase, state: 'ghost', second: '' }), right: liveRight(true) });
  const lvPending = host({ card: buy({ ...liveBase, state: 'pending', fine: `Order ${'<span class="slot">O-…</span>'} · we confirm it once your payment is in.`, second: '' }), right: liveRight() });
  const lvOwned = host({ card: buy({ ...liveBase, state: 'owned', open: 'Open controller', fine: '', second: '' }), right: liveRight() });
  const lvPlan = host({ card: buy({ ...liveBase, state: 'owned', open: 'Open controller', ownedWord: `Included in ${'<span class="slot">plan</span>'}`, fine: '', second: '' }), right: liveRight() });

  // ───── host · another add-on on the same card (Setnayan AI, 16 Nov panel p-ai) ─────
  const aiCard = host({ mast: 'Planner', sub: 'Setnayan AI', card: buy({ eyb: 'Setnayan AI', title: slot('title', 'lib/add-ons-detail.ts · heroTitle', true), line: 'Three complete supplier line-ups for your date, your budget and your place.', word: 'Unlock Setnayan AI', price: peso('platform_retail_catalog_v2 · SETNAYAN_AI'), fine: 'One-time purchase · yours for the whole event' }), right: have('What you’ll have', [[slot('highlight', 'ADD_ON_DETAILS'), slot('line', 'ADD_ON_DETAILS')], [slot('highlight', 'ADD_ON_DETAILS'), slot('line', 'ADD_ON_DETAILS')]]) });
  // ───── host · Apple (iPhone app only) ─────
  const apple = host({ mast: slot('plan', 'iapProductForServiceKey', true), sub: 'For this event', card: buy({ eyb: 'In the iPhone app', title: 'One unlock for this event — it covers everyone on it.', line: 'Your changes go live as soon as it is on.', word: 'Unlock and Apply', price: slot('StoreKit price', 'StoreKit displayPrice · never the catalogue'), fine: 'Billed by Apple to your Apple account.', second: `<p class="hl"><u>Not now</u></p>` }) });

  // ───── supplier · one Toolkit item ─────
  const sup = (o) => shell({
    fam: 'sup', on: 'Shop', title: o.title || 'Cake Maker', back: true, sub: o.sub === undefined ? 'Couples design their cake with you' : o.sub,
    body: `<span class="bk">${ic('chevron-left', 16)}Widgets</span><div class="scroll lk"><div class="lk-cols"><div class="l">${o.card}</div><div class="r">${o.right || ''}</div></div></div>`,
  });
  const supBuy = (o = {}) => {
    const g = o.state === 'ghost';
    let acts = `<div class="acts">${btn('Pay for a month', { rank: 'main' })}${btn('Pay for a year')}</div>`;
    let words = `<b class="prc num">${g ? sk(120, 19) : `${peso('vendor_billing_catalog · vendor_tool_cake_tool')} / month`}</b><p class="hl">${g ? sk(150, 11) : `or ${peso('vendor_billing_catalog · vendor_tool_cake_tool_year')} / year`}</p><p class="hl">A calendar month or a year at a time. Pay again to keep it open; nothing renews by itself.</p>`;
    if (o.state === 'noprice') { acts = ''; words = `<b class="prc">Price not set yet</b>`; }
    if (o.state === 'free') { acts = `<div class="acts">${btn('Install', { icon: 'download', rank: 'main' })}</div>`; words = `<b class="prc">Free</b><p class="hl">Free forever · Every free widget is yours to keep.</p>`; }
    if (o.state === 'plan') { acts = `<div class="acts">${btn('See plans', { icon: 'crown', rank: 'main' })}</div>`; words = `<b class="prc num">${peso('vendor_billing_catalog')} one-time</b><p class="hl">Works only while your shop is on ${slot('plans', 'PAID_WIDGET_NEEDS_PLAN_WORDS')}</p>`; }
    if (o.state === 'pending') { acts = `<div class="acts">${st('Payment in review', 'warn')}</div>`; }
    if (o.state === 'owned') { acts = `<div class="acts">${btn('Installed', { icon: 'check' })}${btn('Remove', { rank: 'link' })}</div>`; words = `<b class="prc">Owned · paid once</b>`; }
    if (o.state === 'verify') { acts = `<div class="acts">${btn('Get Verified', { icon: 'shield-check', rank: 'main' })}</div>`; }
    return `<div class="card buy"><div class="art">${g ? '' : 'the widget’s art'}</div>${words}${acts}</div>`;
  };
  const supRight = (g) => `${have('What it adds to your shop', [['A tile in Your widgets', 'Open it from your Shop'], ['A card in your chat', 'Send it to a client'], ['A line on your quote', 'The design’s price, on the quote']], g)}<div><span class="lab" style="display:block;margin-bottom:6px">Information</span><div class="card pad info">${[['Price', peso('vendor_billing_catalog')], ['Status', slot('state', 'the store read')], ['After', 'Nothing renews by itself']].map(([a, b]) => `<div class="kv"><span>${a}</span><b>${g ? '' : b}</b></div>`).join('')}</div></div>`;
  const spFull = sup({ card: supBuy(), right: supRight() });
  const spEmpty = sup({ card: supBuy({ state: 'noprice' }), right: supRight() });
  const spFailed = sup({ sub: '', card: errorState({ broke: 'Couldn’t load this widget', kept: 'You have not been charged.' }) });
  const spLoading = sup({ card: supBuy({ state: 'ghost' }), right: supRight(true) });

  // ───── after it is bought: the control room's status and End ─────
  const ctl = (o = {}) => `<div class="col"><div class="ctl"><div class="tb"><span class="ex">${ic('chevron-left', 18)}Exit</span><span class="sp"></span><span class="chip${o.on ? ' on' : ''}">${o.unknown ? 'Not checked' : o.on ? 'On air' : 'Off air'}</span></div><div class="pv"><span>the main stage</span></div><div class="chs"><div class="${o.on ? 'live' : ''}"><i>CH 1${o.on ? ' · On air' : ''}</i></div><div><i>CH 2</i></div><div><i>CH 3</i></div></div><div class="tr">${o.on ? `<span class="btn end">${ic('square', 18)}<span>End broadcast</span></span>` : `<span class="btn go">${ic('radio', 18)}<span>Go live</span></span>`}</div></div></div>${o.overlay || ''}`;
  const endConfirm = ctl({ on: true, overlay: sheet({ title: 'End the broadcast?', auto: true, close: false, place: 'c', body: '<p>Guests stop watching now. You can go live again later; it starts a new video.</p>', footer: `${btn('End broadcast', { icon: 'square', rank: 'main', cls: 'cta dngr' })}${btn('Keep streaming', { cls: 'cta' })}` }) });
  const goConfirm = ctl({ on: false, overlay: sheet({ title: 'Go live now?', auto: true, close: false, place: 'c', body: '<p>Guests can watch on your Event Hub as soon as it starts. You can end it any time.</p>', footer: `${btn('Go live', { icon: 'radio', rank: 'main', cls: 'cta' })}${btn('Not yet', { cls: 'cta' })}` }) });
  const guestEnded = hubShell({ title: 'Watch live', on: 'Home', body: `<div class="card wl"><div class="pl"></div><b>The live has ended.</b><span class="q">Thank you for watching.</span></div>` });

  const note = {
    full: 'The 16 Nov card: eyebrow, the promise, one line, ONE filled button with the price beside it, a fine line, then “What you’ll have”. The price is read from the catalogue.',
    empty: 'Nothing to buy: the event has ended. The state word takes the button’s place. Shipped words.',
    failed: 'The price cell says “Couldn’t read”. No buy is offered; the one button is Try again.',
    loading: 'Ghost: the name, “What you’ll have” and the button word show at once. The price and the lines are grey.',
  };
  return board8({
    file: 'layout-lock-card.html', n: 6, title: 'Add-on or lock card', css: CSS,
    carries: '8 kept screens: the host add-on pages and Live Watch, the Apple unlock, a supplier Toolkit item (three are retired and one is not a lock card)',
    planLine: 'Add-on or lock card (8 kept screens)',
    lede: 'One card wherever something is sold or locked. It is the Live stream lock card the owner approved on 16 Nov and confirmed on 8 Dec (“built as drawn”). This board does not redraw it: it adds the card’s four states at both sizes and puts the other kept screens on it. It also carries the two Live control questions the plan raises.',
    r0: {
      exists: `The drawing: corpus ${code('prototypes/event_pages_memories_doors_2026-11-16/')}, panels ${code('p-live')} and ${code('p-ai')}. The house lock for a feature inside a tool ships too: ${code('app/_components/lock/locked-feature.tsx')} (${code('LockExplainer')}), used on the supplier side. State and price readers ship: ${code('lib/add-on-state.ts')}, ${code('readV2Sku')}, ${code('storeToolSku')}.`,
      missing: `None of the 8 screens is built on the 16 Nov card yet. The host pages use an older App Store layout (${code('AppStoreLayout')}) with up to four buttons; the supplier item page has its own. No drawing shows the card’s empty, failed and loading states, or 1440.`,
      delta: 'No new card. The 16 Nov card gets its missing states and its wide layout, and the host add-on page, the Apple unlock and the supplier Toolkit item are shown on it. Four of the 8 listed screens stay off it (see Routes).',
    },
    proposed:
      section('Host · Live Watch · four states at 375', `${code('/dashboard/[eventId]/studio/live-studio-control')}. The Full frame is the 16 Nov card, word for word. The free single-camera go-live stays, as a quiet line under the button (it is a promise the price page makes).`, phoneStates('ev', { full: lvFull, empty: lvEnded, failed: lvFailed, loading: lvLoading }, note)) +
      section('Host · Live Watch · four states at 1440', 'From 600 the card keeps a 400 px column and “What you’ll have” sits beside it.', wideStates('ev', { full: lvFull, empty: lvEnded, failed: lvFailed, loading: lvLoading })) +
      section('The card after the press', 'The same card, three more states, all shipped words. The button opens Event services, then the pay page. Once paid, the button becomes the way in.',
        strip(
          ...pair('ev', 'Verifying payment', lvPending, 'Shipped pill and button. Opens the order.'),
          ...pair('ev', 'Active on this event', lvOwned, '“Open controller” is the one button.'),
          one('ev', 'Included in a plan', lvPlan, 'Question 6: one line that names ONE plan, read from the catalogue.'),
        )) +
      section('Supplier · a Toolkit item · four states at 375', `${code('/vendor-dashboard/shop/store/[shelf]/[item]')}. The same card in the supplier colours: the art, the price words, the button, then “What it adds to your shop” and Information. A maker has two terms, so the month is filled and the year is neutral.`, phoneStates('sup', { full: spFull, empty: spEmpty, failed: spFailed, loading: spLoading }, {
        full: 'Prices from the supplier catalogue. Shipped term words.', empty: 'Shipped: “Price not set yet”. No button, never ₱0.', failed: 'Shipped: “Couldn’t load this widget · You have not been charged.”', loading: 'Ghost: section names show at once.',
      })) +
      section('Supplier · a Toolkit item · four states at 1440', 'Rail, the card at 400 px, the rest beside it.', wideStates('sup', { full: spFull, empty: spEmpty, failed: spFailed, loading: spLoading })) +
      section('Supplier · the other states of the button', 'All shipped words. One filled button in each.',
        strip(
          one('sup', 'Free', sup({ title: 'Headcount', sub: 'The day’s live count', card: supBuy({ state: 'free' }), right: '' }), '“Install”.'),
          one('sup', 'Needs a plan', sup({ card: supBuy({ state: 'plan' }), right: '' }), '“See plans” opens the plan page. The plan names are read, never typed.'),
          one('sup', 'Payment in review', sup({ card: supBuy({ state: 'pending' }), right: '' }), 'No button while it is checked.'),
          one('sup', 'Owned', sup({ card: supBuy({ state: 'owned' }), right: '' }), '“Installed” and a quiet Remove.'),
          one('sup', 'Not verified', sup({ card: supBuy({ state: 'verify' }), right: '' }), '“Get Verified”.'),
        )) +
      section('Other screens on the card', '',
        strip(
          ...pair('ev', 'Another add-on', aiCard, `${code('/dashboard/[eventId]/studio/about/[addon]')}: every add-on that is sold. Its words come from the add-on’s own record.`),
          ...pair('ev', 'The Apple unlock', apple, `${code('/dashboard/[eventId]/apple-pro')}, iPhone app only. The price is Apple’s. The plan’s name is question 7.`),
        )) +
      section('Live control room · the plan’s two questions', 'Drawn here because the lock card’s “Open controller” leads to it. Status words stay “On air” and “Off air” (and “Not checked” when the read fails). Going live already asks first. Ending does not; this adds the same kind of question, with true words: the stream is closed for good, and the host can start a new one.',
        strip(
          one('ev', 'On air', ctl({ on: true }), 'Shipped chip and button.', { dark: true }),
          one('ev', 'End · confirm (new)', endConfirm, 'Question 10. “You can go live again later; it starts a new video.”', { dark: true }),
          one('ev', 'Off air', ctl({}), 'After End: the chip reads “Off air” and the button is “Go live” again.', { dark: true }),
          one('ev', 'Go live · confirm (ships)', goConfirm, 'Shipped words, for comparison.', { dark: true }),
          one('ev', 'Status unread', ctl({ unknown: true }), 'Shipped: “Not checked”. Never “Off air” by guess.', { dark: true }),
          one('hub', 'Guest · after the end (new)', guestEnded, 'Question 11. Today the block keeps saying “check back a little later”.'),
        )),
    now: nowView(
      [nowFig('c-E_studio_live_studio_control__m375l', 'Host · Live Watch today'), nowFig('c-E_apple_pro__m375l', 'Host · /apple-pro on the web today'), nowFig('c-E_alaala__m375l', 'Host · Alaala today (not a lock card)'), nowFig('s-lock', 'Supplier · the house feature lock today'), nowFig('c-E_studio_pakanta__m375l', 'Host · Music Maker (retired, owners only)'), nowFig('c-E_studio_patiktok__m375l', 'Host · Video booth (retired, owners only)')],
      [
        'The Live Watch page is not the 16 Nov card yet. It shows up to four buttons: “Go live with one camera — included”, “Add Live Watch”, “Add hosted channel” and “Connect”.',
        'It carries a “Web V1” pill and a “Build state … rolls out as the streaming infrastructure comes online” line on a page that takes money.',
        'On the generic add-on page, “Get · ₱…” opens the feature’s own page, not a checkout. The buy is two steps away.',
        'The supplier item page comes closest: state words, one button, straight to the pay page. A maker shows two filled buttons (month and year).',
        'The route /apple-pro sells a plan the screen calls “Event Plus”.',
        'Alaala is a story page with links. It has no price, no button and no lock. It still shows a chip for the retired Music Maker.',
        'Music Maker and the Video booth are retired. Events that own them keep their pages; nobody else can open them.',
        'The control room’s “End broadcast” fires at once. “Go live” asks first.',
      ]),
    notes: `<h3>Routes this layout carries</h3>${routes([
      ['Host', '/dashboard/[eventId]/studio/live-studio-control', 'dashboard/[eventId]/studio/live-studio-control/page.tsx', 'Payments', 'Built as the 16 Nov card (owner, 8 Dec).'],
      ['Host', '/dashboard/[eventId]/studio/about/[addon]', 'dashboard/[eventId]/studio/about/[addon]/page.tsx', 'Payments', 'Every sold add-on, on the same card.'],
      ['Host', '/dashboard/[eventId]/apple-pro', 'dashboard/[eventId]/apple-pro/page.tsx', 'Payments', 'iPhone app only. Price is Apple’s.'],
      ['Supplier', '/vendor-dashboard/shop/store/[shelf]/[item]', 'vendor-dashboard/shop/store/[shelf]/[item]/page.tsx', 'Payments', 'The same card in supplier colours.'],
      ['Host', '/dashboard/[eventId]/alaala', 'dashboard/[eventId]/alaala/page.tsx', 'Off this layout', 'Not a lock card (question 8).'],
      ['Host', '/dashboard/[eventId]/studio/pakanta', 'dashboard/[eventId]/studio/pakanta/page.tsx', 'Never', 'Retired. Kept as shipped for events that own it.'],
      ['Host', '/dashboard/[eventId]/studio/patiktok', 'dashboard/[eventId]/studio/patiktok/page.tsx', 'Never', 'Retired. Kept as shipped.'],
      ['Host', '/dashboard/[eventId]/studio/patiktok/[templateId]', 'dashboard/[eventId]/studio/patiktok/[templateId]/page.tsx', 'Never', 'Retired. Kept as shipped (question 12).'],
      ['Host', '/panood/control/[eventId]', 'panood/control/[eventId]/page.tsx', 'Payments', 'Not one of the 8: only the End confirm and the status words (questions 9 and 10).'],
    ])}
      <h3>Rules this board follows</h3>${li([
        'Rule 0: the card is the 16 Nov drawing. Its Full state is copied, not re-drawn.',
        'K1: one filled button per card. A second choice is neutral or a text line.',
        'No price is typed. Host prices come from the couples’ catalogue, supplier prices from the supplier catalogue, Apple’s from Apple. A price that cannot be read says “Couldn’t read”, and nothing is sold.',
        'Decision E6 (6 Dec): a lock card names ONE plan, read from the catalogue.',
        'Brand rules: no “coming” line and no internal version word on a page that sells.',
        'Confirm only for the irreversible: ending a stream closes that video for good, so it asks once.',
        'A feature locked INSIDE a tool keeps the shipped house lock (problem, solution, preview, price, one button). This card is for a product’s own page.',
      ])}
      <h3>What it removes</h3>${li([
        'The older App Store layout on the host add-on pages, with its stat carousel and reviews block.',
        'Three of the four buttons on the Live Watch page.',
        'The “Web V1” pill and the “Build state” line.',
        'The extra step between “Get” and the pay page.',
        'The second filled button on a maker’s page.',
      ])}`,
    fq: [
      { q: 'The house rule for a lock is problem, solution, preview, price, one button. The 16 Nov card has no “problem” line. Add one?', ships: 'The 16 Nov card: promise, one line, price, one button, “What you’ll have”. The house lock with a problem line is used inside supplier tools.', rec: 'No. Build it as drawn.', why: 'You approved it on 8 Dec. The promise is the solution and “What you’ll have” is the preview. Supplier feature locks keep their problem line.' },
      { q: 'One way to buy every host add-on: the button opens Event services, then the pay page?', ships: 'Live Watch does this. The other add-on pages’ “Get · ₱…” opens the feature’s own page, which sells it again.', rec: 'Yes.', why: 'One place to buy (your ruling of 23 Nov). It removes a step for Setnayan AI and the rest.' },
      { q: 'Live Watch shows up to four buttons. Keep one?', from: 'Ruling L8, 2 Sep', ships: '“Go live with one camera — included” first, then “Add Live Watch”, “Add hosted channel” and the YouTube “Connect”.', rec: 'One filled button, “Unlock Live Watch”. The free single-camera go-live stays as a quiet line under it. The hosted channel and Connect move into the control room’s channel step.', why: 'The 16 Nov card has one button. The free go-live is a promise on the price page, so it must stay reachable.' },
      { q: 'Remove the “Web V1” pill and the “Build state … rolls out as the streaming infrastructure comes online” line from the page that sells Live Watch?', ships: 'Both are shown beside the buy button.', rec: 'Yes, remove both.', why: 'It tells a buyer the product is not finished. If multi-camera streaming is not live, the page should not sell it.' },
      { q: 'The fine print says “no refunds: if you cannot use it, its value becomes Papic credits for this event”. Is that the rule?', ships: 'The sentence is on the Live Watch page. I could not find the decision behind it.', rec: 'Confirm it or remove it.', why: 'It is a money promise. It should not stand on one page without a ruling.' },
      { q: 'When a plan already includes the add-on, say so on the card with one line?', ships: 'Event Ultra includes Live Watch; Pro and Ultra include some supplier tools. No page says so before purchase.', rec: 'Yes: “Included in” and the ONE plan, read from the catalogue.', why: 'Decision E6 of 6 Dec. A host on that plan should never see a price for something they have.' },
      { q: 'The Apple unlock: the address says Pro, the screen says “Event Plus”. Which name?', ships: 'The route is /apple-pro. The screen sells “Event Plus” through an Apple product whose id says pro.', rec: 'Show the name of the plan the purchase really grants, read from the plan list.', why: 'A person must get the plan the button names.' },
      { q: 'Alaala (“Your wedding, kept alive.”) is listed with the lock cards but sells nothing. Take it off this layout?', ships: 'A story page with numbered chapters and links. No price, no button, no lock. It shows a chip for the retired Music Maker.', rec: 'Yes. Leave it as shipped for now and remove the Music Maker chip; decide later whether it forwards into Memories.', why: 'Putting it on a lock card would invent a product.' },
      { q: 'Control room status: keep “On air” and “Off air”, or change to “Live” and “Not live”?', from: 'Plan question', ships: '“On air”, “Off air” and “Not checked”, on five screens and in the banners.', rec: 'Keep “On air” and “Off air”.', why: 'The words are true and already consistent. A rename touches five screens for no gain.' },
      { q: 'Is ending a live final? Should “End broadcast” ask first?', from: 'Plan question', ships: 'It ends at once. That video is closed and its stream key is deleted. The host can press Go live again, which starts a new video and a new link.', rec: 'Yes, ask once: “End the broadcast? Guests stop watching now. You can go live again later; it starts a new video.”', why: 'The stream cannot be resumed, so it is the kind of step that asks. “Cannot be undone” would be untrue, because a new one can start.' },
      { q: 'Tell guests when the live has ended?', ships: 'A guest with the page open sees no change. The block still says to check back a little later.', rec: 'Yes: “The live has ended. Thank you for watching.”', why: 'The page already knows it ended. It just does not say it.' },
      { q: 'The retired Video booth template page promises a shipped vinyl floor sticker. Is that still sent?', ships: '“Physical X-mark floor sticker (50×50 cm vinyl, shipped 3–5 days)” on a product that is retired.', rec: 'Remove the line unless stickers are really sent.', why: 'Owning events still read this page.' },
    ],
    looks: [
      ['The card’s missing states', 'Ended, failed read and loading are drawn in the 16 Nov card’s own style.'],
      ['From 600 px', 'The card at a fixed 400 px, “What you’ll have” beside it.'],
      ['A maker’s two terms', '“Pay for a month” filled, “Pay for a year” neutral.'],
      ['The supplier item page', 'The same card: art, price words, one button, then the lists.'],
      ['Loading', 'A Ghost of the card. Today the host pages inherit the event’s out-of-date loading file.'],
      ['The End confirm', 'A centred sheet with a filled danger button and “Keep streaming”.'],
    ],
  });
}
export const LOCK = [lockCard];
