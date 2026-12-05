// A · the six shared pieces, each in every state.
import { board, frame, strip, section, shell, btn, ib, sel, row, rows, st, sheet, rise, toast, peso, count, slot, sk, skRow, empty, errorState, readFailed, ic, esc } from './lib.mjs';

/** A bare stage inside a frame: no shell, just the piece on the page colour. */
const stage = (inner, { pad = true, band = false } = {}) =>
  `<div class="col">${band ? `<div class="band"><div class="mast" style="padding-top:16px"><h1>${band === true ? 'Buttons' : band}</h1></div></div>` : ''}<div style="flex:1;display:flex;flex-direction:column;gap:14px;${pad ? 'padding:20px 16px;' : ''}min-height:0">${inner}</div></div>`;
const lab = (t) => `<div class="lab">${t}</div>`;
const fams = [['ev', false], ['ev', true], ['sup', false], ['sup', true], ['adm', false], ['adm', true]];
const famName = { ev: 'Host', sup: 'Supplier', adm: 'Admin' };

// ───────────────────────── 1 · Button ─────────────────────────
function buttonBoard() {
  const ranks = (fam) => stage(
    `${lab('Main · one per scope')}<div class="rowf">${btn(fam === 'sup' ? 'Send quote' : fam === 'adm' ? 'Approve' : 'Book', { icon: fam === 'sup' ? 'send' : 'check', rank: 'main' })}</div>
     ${lab('Second · neutral, never the accent')}<div class="rowf">${btn('Ask', { icon: 'message-circle' })}${btn('Compare', { icon: 'scale', rank: 'line' })}</div>
     ${lab('Third · a plain link')}<div class="rowf">${btn('Not now', { rank: 'link' })}</div>
     ${lab('Danger · a word in the danger colour')}<div class="rowf">${btn('Remove', { icon: 'trash-2', cls: 'dngr' })}</div>`, { band: true });
  const states = stage(
    `${lab('Rest')}<div class="rowf">${btn('Save', { icon: 'check', rank: 'main' })}${btn('Cancel')}</div>
     ${lab('Pressed · scale 0.97')}<div class="rowf">${btn('Save', { icon: 'check', rank: 'main', cls: 'pressed' })}${btn('Cancel', { cls: 'pressed' })}</div>
     ${lab('Keyboard focus · 2 px accent, 2 px offset')}<div class="rowf">${btn('Save', { icon: 'check', rank: 'main' }).replace('class="btn', 'style="outline:2px solid var(--acc);outline-offset:2px" class="btn')}</div>
     ${lab('Working · the button names its step')}<div class="rowf">${btn('Saving…', { rank: 'main', cls: 'wait' })}</div>
     ${lab('Not yet possible')}<div class="rowf">${btn('Save', { icon: 'check', rank: 'main', cls: 'off' })}</div>
     ${lab('Did not work · the old state is back')}<div class="rowf">${btn('Try again', { icon: 'rotate-cw', rank: 'main' })}</div>`);
  const sizes = stage(
    `${lab('In a row · 40 paint in a 44 press')}<div class="rowf">${btn('Add guest', { icon: 'plus', rank: 'main' })}${btn('Import', { icon: 'upload' })}</div>
     ${lab('At 320 · right-most seconds drop their word, the main keeps its word')}<div class="rowf">${btn('Add guest', { icon: 'plus', rank: 'main' })}<span class="btn io">${ic('upload', 18)}</span><span class="btn io">${ic('share', 18)}</span></div>
     ${lab('Equal weight · one row, equal widths')}<div class="eq">${btn('Accept', { icon: 'check', rank: 'main' })}${btn('Decline')}</div>
     ${lab('Sheet main button · 52, full width, at the thumb')}${btn('Send quote', { icon: 'send', rank: 'main', cls: 'cta' })}`);
  const webSize = stage(`${lab('Website main button · 48, full width on a phone')}${btn('Start planning', { rank: 'main', cls: 'web' })}<p class="q">Free. No account needed to start.</p>`);

  // K1 scopes
  const list = rows(
    `<div class="row" style="align-items:flex-start;flex-wrap:wrap"><div class="t"><b>Lira Catering</b><span>Catering · Quezon City</span></div><div class="e"><b>${peso('vendor card price')}</b></div><div class="rowf" style="flex-basis:100%">${btn('Book', { icon: 'check', rank: 'main' })}${btn('Ask', { icon: 'message-circle' })}<span class="sp"></span>${btn('Compare', { rank: 'link' })}</div></div>`,
    `<div class="row" style="align-items:flex-start;flex-wrap:wrap"><div class="t"><b>Studio Amihan</b><span>Photo and video · Pasig</span></div><div class="e"><b>${peso('vendor card price')}</b></div><div class="rowf" style="flex-basis:100%">${btn('Book', { icon: 'check', rank: 'main' })}${btn('Ask', { icon: 'message-circle' })}<span class="sp"></span>${btn('Compare', { rank: 'link' })}</div></div>`,
  );
  const scopeCards = shell({ on: 'Suppliers', title: 'Suppliers', pin: `${sel('Catering')}<span class="sp"></span>${ib('settings')}`, list, thumb: `${ib('sliders-horizontal', 'fill')}<span class="sp"></span>${ib('search', 'fill')}` });
  const scopeSheet = shell({ on: 'Suppliers', title: 'Suppliers', pin: `${sel('Catering')}<span class="sp"></span>${ib('settings')}`, list,
    overlay: sheet({ title: 'Invite from Lira Catering', auto: true, body: `<p>They sent a quote for your event on 14 Feb.</p><div class="kv"><span>Reservation fee</span><b>${peso('event_vendor_money_read')}</b></div>`, footer: `<div class="eq">${btn('Decline')}${btn('Accept', { icon: 'check', rank: 'main' })}</div>` }) });
  const wrong = stage(`<div class="card pad col-g"><div class="h3">Lira Catering</div><div class="rowf">${btn('Book', { rank: 'main' })}${btn('Ask', { rank: 'main' })}${btn('Pay', { rank: 'main' })}</div></div><p class="q">Three accent buttons in one card. This fails review.</p>`);

  const live = `<div class="strip">${fams.map(([f, d]) => frame({ fam: f, dark: d, h: 150, title: `${famName[f]} · press and hold` }, stage(`<div class="rowf"><button type="button" class="btn pri">${ic('check', 18)}<span>Save</span></button><button type="button" class="btn">Cancel</button><button type="button" class="ib fill">${ic('search')}</button></div>`))).join('')}</div>`;

  return board({
    file: 'piece-button.html', title: 'Button', kind: 'Shared piece 1 of 6',
    lede: 'One button, three ranks. Each screen, sheet or card has at most one filled accent button; every other button steps down (K1). Icon and word, 40 px paint inside a 44 px press.',
    r0: {
      exists: '<code>components/action-button.tsx</code> (ActionButton, <code>actionButtonClass()</code>), <code>press-feel.tsx</code>, tokens <code>--sn-m-tap</code> · <code>--sn-m-release</code> · <code>--sn-m-spring</code>. K1 is ruled (24 Nov).',
      missing: 'One board that shows every rank and state in all three families. A pending state (today <code>SubmitButton</code> is a second button). One press system: a universal CSS press rule still runs beside press-feel.',
      delta: 'No new look. This board fixes the ranks, the states and the one press: in Tap 100 to 0.97, back Release 280 Spring. <code>SubmitButton</code>, <code>.button-primary</code> and <code>.btn</code> fold into ActionButton.',
    },
    proposed:
      section('Ranks, by family', 'Main = the filled accent (terracotta for hosts, the supplier blue, gold in supplier dark; admin keeps the terracotta). Second = ink on a 6% wash or a hairline. Third = a link. Danger is a word, not a fill.',
        strip(fams.map(([f, d]) => frame({ fam: f, dark: d, h: 420, title: famName[f] }, ranks(f))))) +
      section('Every state', 'A press answers within about 100 ms. A slow action names its step in the button. No spinner.',
        strip(frame({ h: 560, title: 'States' }, states), frame({ dark: true, h: 560, title: 'States' }, states), frame({ fam: 'sup', h: 560, title: 'States' }, states), frame({ fam: 'sup', dark: true, h: 560, title: 'States' }, states))) +
      section('Try the press', 'Motion: press in Tap 100 ms to 0.97 (Settle); release springs back in Release 280 ms (Spring). Reduced motion: no scale. Rows 300 px or wider press to 0.985.', live) +
      section('Sizes and rows', '40 px pill in a 44 px press. In an app sheet the main button is 52 px and full width at the thumb. On the website it is 48 px.',
        strip(frame({ h: 440, title: 'App' }, sizes), frame({ dark: true, h: 440, title: 'App' }, sizes), frame({ size: 'p320', h: 440, title: 'App' }, sizes), frame({ fam: 'pub', h: 200, title: 'Website', note: 'Public pages are light only today (K2.4).' }, webSize))) +
      section('One main button per scope (K1)', 'A scope is one screen, one sheet or one card. Lists repeat the rank on every card. Two buttons that feel equal still get ranked: Accept over Decline, Save over Cancel, Book over Ask.',
        strip(
          frame({ title: 'Scope = a card', note: 'Each card: Book is main, Ask is neutral, Compare is a link. Cards match each other.' }, scopeCards),
          frame({ title: 'Scope = a sheet', note: 'The sheet has its own one main button. Decline is neutral.' }, scopeSheet),
          frame({ dark: true, title: 'Scope = a card' }, scopeCards),
          frame({ dark: true, title: 'Scope = a sheet' }, scopeSheet),
          frame({ h: 260, title: 'Never', note: 'Two or more accent buttons in one scope.' }, wrong),
        )) +
      section('Every screen size (K5)', 'The button does not change shape with width. Only the row around it does.',
        strip(['p320', 'fold', 't1024', 'd1280'].map((s) => frame({ size: s, title: 'Scope = a card' }, scopeCards)))),
    now: `<div class="notes"><h3>What ships today</h3><ul>
      <li><code>ActionButton</code> is the house button, with icon and word and a required tone.</li>
      <li>A second button, <code>SubmitButton</code>, is used for form saves. Most uses do not wear the ActionButton look.</li>
      <li>Two older classes, <code>.button-primary</code> and <code>.btn</code>, still paint buttons on older pages.</li>
      <li>A site-wide CSS press rule runs at 130 ms on a retired easing, beside <code>press-feel.tsx</code>. The audit found it on almost every host page.</li>
      <li>Several screens show more than one accent button: the seat plan, the Maker top bar, <code>/about</code>, admin force majeure.</li></ul></div>`,
    notes: `<h3>Rules this board follows</h3><ul>
      <li>K1: one main button per scope. Second rank neutral. Third rank a link. Danger is a word, filled only as the single action of a confirm sheet.</li>
      <li>HOUSE D1: every press 44 × 44 or larger; pressed within about 100 ms; failure restores the old state and offers Try again.</li>
      <li>MOTION: Tap 100, Release 280, Spring. Transform only.</li>
      <li>K4.2: the main button names what happens next. Never "OK" or "Submit".</li></ul>
      <h3>What it removes</h3><ul><li><code>SubmitButton</code> as a separate look (it becomes ActionButton's working state).</li><li><code>.button-primary</code>, <code>.button-secondary</code>, per-page <code>.btn</code>.</li><li>The universal 130 ms CSS press rule.</li></ul>
      <h3>Open questions</h3><ul>
      <li><b>Press timing.</b> MOTION § 4 row 1 and § 0 disagree on the press. This board draws § 0 and HOUSE D1 (Tap 100 in, Release 280 back), which the code follows.</li>
      <li><b>Button height.</b> HOUSE § 12 #2 leaves 40 vs 44 open. This board draws the default: 40 paint in a 44 press, 52 for sheet main buttons, 48 on the website.</li>
      <li><b>Admin accent.</b> "Admin is monochrome, buttons keep their colour" is drawn as the terracotta main button on grey surfaces.</li></ul>`,
  });
}

// ───────────────────────── 2 · Pop-up ─────────────────────────
function popupBoard() {
  const list = rows(
    row({ t: 'Lira Catering', s: 'Catering', eb: peso(), e: st('To pay', 'warn') }),
    row({ t: 'Studio Amihan', s: 'Photo and video', eb: peso(), e: st('Paid', 'ok') }),
    row({ t: 'Casa Marikit', s: 'Venue', eb: peso(), e: st('Paid', 'ok') }),
    row({ t: 'Hiraya Florals', s: 'Flowers', eb: peso(), e: st('Asked', 'q') }),
  );
  const base = (o = {}) => shell({ fam: o.fam, on: o.fam === 'sup' ? 'Clients' : 'Suppliers', title: o.fam === 'sup' ? 'Clients' : 'Orders', pin: `${sel('All')}<span class="sp"></span>${ib('settings')}`, list, thumb: `${ib('sliders-horizontal', 'fill')}<span class="sp"></span>${ib('search', 'fill')}`, ...o });
  const theSheet = sheet({ title: 'Lira Catering', body: `<div class="kv"><span>Agreed</span><b>${peso()}</b></div><div class="kv"><span>Paid</span><b>${peso()}</b></div><div class="kv"><span>Still owed</span><b>${peso()}</b></div>`, footer: btn('Pay now', { icon: 'wallet', rank: 'main', cls: 'cta' }) });
  const pickSheet = sheet({ title: 'Show', auto: true, close: true, body: `<div style="margin:0 -8px">${['All orders', 'To pay', 'Paid', 'Asked'].map((w, i) => `<div class="mi${i === 0 ? ' on' : ''}"><span>${w}</span><span class="sp"></span>${i === 0 ? ic('check', 18) : ''}</div>`).join('')}</div>` });
  const pickMenu = `<div class="ov" style="justify-content:flex-start;align-items:flex-start"><div class="bd"></div><div class="menu" style="position:relative;margin:calc(56px + 60px + 52px) 0 0 288px">${['All orders', 'To pay', 'Paid', 'Asked'].map((w, i) => `<div class="mi${i === 0 ? ' on' : ''}${i === 1 ? ' hov' : ''}"><span>${w}</span><span class="sp"></span>${i === 0 ? ic('check', 18) : ''}</div>`).join('')}</div></div>`;
  const theRise = rise({ title: 'New quote', back: true, body: `<div class="prog"><i style="width:50%"></i></div><div class="step" style="padding:8px 4px 0"><div class="of">2 of 4</div><h2>What is included?</h2>${['Food for all guests', 'Service staff', 'Tables and chairs'].map((w, i) => `<div class="opt${i < 2 ? ' on' : ''}"><span>${w}</span><span class="sp"></span>${i < 2 ? ic('check', 18) : ''}</div>`).join('')}</div>`, footer: `${btn('Continue', { rank: 'main', cls: 'cta' })}` });
  const info = sheet({ title: 'Reservation fee', auto: true, close: false, place: 'c', body: '<p>The amount that holds your date with this supplier.</p>', footer: btn('Got it', { rank: 'main', cls: 'cta' }) });
  const stacked = `${theSheet.replace('class="ov"', 'class="ov" style="z-index:50"')}${sheet({ title: 'Pay with', auto: true, body: `<div style="margin:0 -8px">${['Maya', 'Card', 'Bank transfer'].map((w, i) => `<div class="mi${i === 0 ? ' on' : ''}"><span>${w}</span><span class="sp"></span>${i === 0 ? ic('check', 18) : ''}</div>`).join('')}</div>` }).replace('class="ov"', 'class="ov" style="z-index:57"')}`;

  const css = `
  .lv{position:relative}
  .lv .ov{opacity:0;pointer-events:none;transition:opacity var(--quick) var(--settle)}
  .lv .sheet{transform:translateY(100%);transition:transform var(--quick) var(--settle)}
  .lv .lvc:checked~.col .ov{opacity:1;pointer-events:auto}
  .lv .lvc:checked~.col .ov .sheet{transform:none;transition:transform var(--move) var(--spring)}
  .lv .lvc:checked~.col .behind-it{transform:scale(.96);transition:transform var(--move) var(--spring)}
  .lv .behind-it{transition:transform var(--quick) var(--settle);transform-origin:50% 30%;flex:1;display:flex;flex-direction:column;min-height:0}
  .lv label.bd{cursor:pointer}
  @media (prefers-reduced-motion:reduce){.lv .sheet,.lv .behind-it{transition:opacity 120ms linear;transform:none!important}}
  .k3{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:0 24px;max-width:1100px}
  .k3>div{border-top:1px solid var(--b-line);padding:10px 0}
  .k3 b{display:block}.k3 span{font-size:13px;color:var(--b-mute)}`;
  const liveFrame = (fam, dark) => frame({ fam, dark, h: 640, title: 'Tap "Open sheet", then tap the dim' },
    `<input class="swi lvc" type="checkbox" id="lv-${fam}-${dark ? 'd' : 'l'}"><div class="col lv-col"><div class="behind-it"><div class="band">${`<div class="topbar"><div class="ctx"><span>${fam === 'sup' ? 'Lira Catering' : 'Carmina &amp; Paolo'}</span></div></div>`}<div class="mast"><h1>Orders</h1></div></div><div class="main"><div class="pane">${list}<label for="lv-${fam}-${dark ? 'd' : 'l'}" class="btn pri" style="align-self:flex-start">${ic('panel-bottom-open', 18)}<span>Open sheet</span></label></div></div></div>
     <div class="ov"><label class="bd" for="lv-${fam}-${dark ? 'd' : 'l'}"></label><div class="sheet"><div class="grab"></div><div class="sh-h"><h2>Lira Catering</h2><label class="ib" for="lv-${fam}-${dark ? 'd' : 'l'}">${ic('x')}</label></div><div class="sh-b"><div class="kv"><span>Still owed</span><b>${peso()}</b></div></div><div class="sh-f">${btn('Pay now', { icon: 'wallet', rank: 'main', cls: 'cta' })}</div></div></div></div>`)
    .replace('<div class="app', '<div class="lv app');

  return board({
    file: 'piece-popup.html', title: 'Pop-up', kind: 'Shared piece 2 of 6', css,
    lede: 'Three shapes on one backdrop: a Sheet, a full-screen RiseScreen and a dropdown. Anything on top dims, blurs and locks what is behind it. A tap on the dim closes the top layer and the page is exactly as it was (K3).',
    r0: {
      exists: '<code>app/_components/sheet.tsx</code> (Sheet), <code>RiseScreen</code>, <code>OverlayBackdrop</code>, <code>PickMenu</code>, <code>InfoTip</code>, tokens <code>--sn-scrim</code> · <code>--sn-scrim-blur</code> · <code>--sn-scrim-fade</code>. K3 is ruled (24 Nov). Sheets already pass.',
      missing: 'PickMenu and InfoTip draw no dim, no blur and leave the page usable. RiseScreen has no Esc. 86 files hand-build a modal. No board shows all three shapes on the one backdrop at every size.',
      delta: 'No new component. PickMenu and InfoTip get the shared backdrop by default; RiseScreen gets Esc; hand-built modals move onto Sheet or RiseScreen. On a phone a dropdown rises as a sheet.',
    },
    proposed:
      `<section class="sec"><h2>The six K3 checks, on every layer</h2><div class="k3">
        <div><b>1 · Dim</b><span>One shared backdrop: ink at 42% (light), black at 55% (dark).</span></div>
        <div><b>2 · Blur</b><span>6 px behind the layer. Only one blur on screen.</span></div>
        <div><b>3 · Lock</b><span>The page does not scroll under the layer, and does not jump.</span></div>
        <div><b>4 · Inert</b><span>Nothing behind takes a tap, focus or a screen reader.</span></div>
        <div><b>5 · Tap outside</b><span>Closes the top layer only. Scroll and focus return to where they were.</span></div>
        <div><b>6 · Esc and back</b><span>Do the same as a tap outside. Unsaved typing keeps the ✕ / keep rules.</span></div></div></section>` +
      section('Sheet', 'The one floating surface. It grows out of what was pressed and opens at half on a phone; drag up for more, down to close. From 700 px it is a drawer on the right. Motion: open Move 320 Spring, close Move 320 Settle, dim Quick 200.',
        strip(
          frame({ title: 'Sheet at half', note: 'Row sheet. Its one main button sits at the thumb.' }, base({ overlay: theSheet })),
          frame({ dark: true, title: 'Sheet at half', note: 'Dark: the sheet is one step lighter, no shadow.' }, base({ overlay: theSheet })),
          frame({ fam: 'sup', title: 'Sheet at half' }, base({ fam: 'sup', overlay: theSheet })),
          frame({ fam: 'sup', dark: true, title: 'Sheet at half' }, base({ fam: 'sup', overlay: theSheet })),
          frame({ title: 'ⓘ detail', note: 'InfoTip on a phone: a small box in the centre with "Got it". On desktop: a note beside the ⓘ.' }, base({ overlay: info })),
        )) +
      section('Try it', 'This sheet opens and closes with the real timings. The page behind steps back to 0.96 and cannot be used.', strip(liveFrame('ev', false), liveFrame('ev', true), liveFrame('sup', true))) +
      section('Dropdown (PickMenu)', 'Any set of 3 or more choices. Phone: the list rises as a short sheet. Desktop: a list under the button, on the same backdrop. Motion: open Quick 200, close Tap 100.',
        strip(
          frame({ title: 'Phone · rises as a sheet' }, base({ overlay: pickSheet })),
          frame({ dark: true, title: 'Phone · rises as a sheet' }, base({ overlay: pickSheet })),
          frame({ size: 't1024', title: 'Desktop · list under the button', note: 'Same dim, blur and lock. One open at a time.' }, base({ overlay: pickMenu })),
          frame({ size: 't1024', dark: true, title: 'Desktop · list under the button' }, base({ overlay: pickMenu })),
        )) +
      section('RiseScreen', 'An opened thing takes the full screen. One level only. ✕ at the top right, Esc and back close it. Motion: the page behind steps back to 0.96; content arrives in 3 steps 40 ms apart; close is the open mirrored at 80%.',
        strip(
          frame({ fam: 'sup', title: 'Fill-in · Stack' }, base({ fam: 'sup', overlay: theRise })),
          frame({ fam: 'sup', dark: true, title: 'Fill-in · Stack' }, base({ fam: 'sup', overlay: theRise })),
        )) +
      section('Layers stack one at a time', 'A second layer sits on the first. A tap on the dim closes only the top one.',
        strip(frame({ title: 'Two layers', note: 'The pay-method list is the top layer. The order sheet waits under it.' }, base({ overlay: stacked })), frame({ dark: true, title: 'Two layers' }, base({ overlay: stacked })))) +
      section('Every screen size (K5)', 'Below 700 a sheet rises from the bottom. From 700 it is a drawer on the right, full height, 352 px wide (the shipped Sheet). On a foldable that is the right pane, so nothing sits across the fold. A confirm and an ⓘ note are small centred boxes instead.',
        strip(['p320', 'fold', 't1024', 'd1280'].map((s) => frame({ size: s, title: 'Sheet' }, base({ overlay: theSheet })))) +
        strip(['p320', 'fold', 't1024', 'd1280'].map((s) => frame({ size: s, dark: true, title: 'Sheet' }, base({ overlay: theSheet }))))),
    now: `<div class="notes"><h3>What ships today</h3><ul>
      <li><code>Sheet</code> already dims, blurs, locks and closes on a tap outside.</li>
      <li><code>PickMenu</code> (used across about 277 files) and <code>InfoTip</code> (about 425 importers) open with no dim and no blur, and the page behind can still be used.</li>
      <li><code>RiseScreen</code> does not close on Esc.</li>
      <li>86 files hand-build a modal; 55 draw their own scrim. Worst: the bell (opens empty), the account switcher, the shop service sheet (page scrolls behind), the chat "About this chat" menu (no outside tap), the quote maker (crammed in the thread), the sign-in card.</li>
      <li>The audit's verdict per pop-up is in <code>report.md</code> Appendix A (265 rows).</li></ul></div>`,
    notes: `<h3>Rules this board follows</h3><ul><li>K3 in full. The two exceptions are the toast and the floating Create button: they are not layers and draw no backdrop.</li><li>HOUSE B6: one scrim, 6 px blur, fades 200 ms; shadows only on floating surfaces; none in dark.</li><li>HOUSE D2: PickMenu on a phone rises as a sheet; on desktop it is a list under the button.</li><li>K1: each sheet has its own one main button.</li></ul>
      <h3>What it removes</h3><ul><li>Every hand-built <code>aria-modal</code>, native <code>&lt;dialog&gt;</code>, <code>side-panel.tsx</code>, guests <code>Scrim / Drawer / Popover</code>, <code>OwnSheet</code>.</li><li>Dropdowns that open with no backdrop.</li></ul>
      <h3>Open questions</h3><ul>
      <li><b>PickMenu on a phone.</b> HOUSE D2 says it rises as a sheet. The code only does that inside a sheet. This board draws D2. Confirm.</li>
      <li><b>Celebrate takeovers.</b> Do the payment and badge celebrations count as layers under K3 (dim, lock, tap to close)? Not drawn here until ruled.</li>
      <li><b>Desktop dropdown dim.</b> K3 names dropdowns, so the desktop list is drawn on the full backdrop. If a lighter dim is wanted for small menus, that is a new token and an owner call.</li></ul>`,
  });
}

// ───────────────────────── 3 · Confirm sheet ─────────────────────────
function confirmBoard() {
  const baseEv = (overlay, toastHtml) => shell({ on: 'Today', title: 'Event Details', list: rows(row({ t: 'Carmina &amp; Paolo', s: 'Wedding · 14 Feb', chev: true }), row({ t: 'Co-hosts and helpers', s: 'People who can edit', chev: true }), row({ t: 'Delete this event', s: 'Removes it for everyone', chev: true })), overlay, toast: toastHtml });
  const baseAdm = (overlay, toastHtml) => shell({ fam: 'adm', on: 'People', title: 'Lira Catering', list: rows(row({ t: 'Lira Catering', s: 'Verified · Quezon City' }), row({ t: 'Account actions', s: 'Suspend, blacklist, erase', chev: true })), overlay, toast: toastHtml });
  const baseSup = (overlay) => shell({ fam: 'sup', on: 'Service cards', title: 'Service cards', list: rows(row({ t: 'Buffet for 100', s: 'Catering · shown in your shop', chev: true }), row({ t: 'Cocktail hour', s: 'Catering · hidden', chev: true })), overlay });
  const what = (yes, no = [], who = '') => `<div class="col-g" style="gap:8px"><div class="lab">What happens</div>${yes.map((l) => `<div class="rowf" style="align-items:flex-start;font-size:14px"><span style="color:var(--ok)">${ic('check', 16)}</span><span>${l}</span></div>`).join('')}${no.map((l) => `<div class="rowf" style="align-items:flex-start;font-size:14px;color:var(--ink3)"><span>${ic('x', 16)}</span><span>${l}</span></div>`).join('')}${who ? `<div class="q">→ ${who}</div>` : ''}</div>`;
  const typedBox = (w, state) => `<div class="inp${state === 'focus' ? ' focus' : ''}" style="font-size:15px">${state === 'typed' ? `<b>${w}</b>` : state === 'focus' ? `<b>${w.slice(0, 3)}</b><span class="caret"></span>` : `<span style="color:var(--ink2)">Type <b style="color:var(--ink)">${w}</b> to confirm</span>`}</div>`;
  const reasonRow = (v, need = false) => `<div class="frow" style="padding:0"><div class="l">Reason${need ? ' <span style="color:var(--acc-word);font-size:12px;font-weight:600">Required</span>' : ''}</div><div class="ans">${v} ${ic('chevron-down', 16)}</div></div>`;
  const acts = (word, icon, cls = '') => `<div class="eq">${btn('Cancel', { icon: 'x' })}${btn(word, { icon, rank: 'main', cls: `dngr ${cls}` })}</div>`;
  const note = (t) => `<p class="q" style="font-size:12px">${t}</p>`;
  const delYes = ['The guest list, seat plan and budget are removed.', 'Guests lose the Event Hub link.'];
  const delNo = ['Photos in Memories stay with their owners.'];

  const l1 = sheet({ title: 'Remove this service card?', auto: true, close: false, body: `<p class="q">Buffet for 100</p>${what(['It leaves your shop page.'], ['Past bookings keep their copy.'])}`, footer: acts('Remove card', 'trash-2') });
  const l1ev = sheet({ title: 'Remove this co-host?', auto: true, close: false, body: `<p class="q">Bea Santos</p>${what(['She can no longer see or edit this event.'], ['What she added stays.'], 'She gets an email.')}`, footer: acts('Remove co-host', 'user-minus') });
  const typed = (s) => sheet({ title: 'Delete this event?', auto: true, close: false, body: `<p class="q">Carmina &amp; Paolo · 14 Feb</p>${what(delYes, delNo, 'Every co-host and guest')}${s === 'failed' ? `<div class="rowf" style="color:var(--danger);font-weight:600;font-size:14px">${ic('triangle-alert', 16)}<span>That did not delete. Nothing changed.</span></div>` : ''}${typedBox('DELETE', s === 'failed' ? 'typed' : s)}`, footer: s === 'working' ? acts('Deleting…', null, 'wait pressed') : s === 'failed' ? acts('Try again', 'rotate-cw') : acts('Delete event', 'trash-2', s === 'typed' ? '' : 'off') });
  const kb = `<div style="position:absolute;left:0;right:0;bottom:0;height:270px;background:var(--wash);border-top:1px solid var(--line);display:grid;place-items:center;z-index:90" class="q">keyboard</div>`;
  const typedKb = typed('focus').replace('class="ov ', 'style="padding-bottom:270px" class="ov ') + kb;
  const admin = (need) => sheet({ title: 'Suspend this shop?', auto: true, close: false, body: `<p class="q">Lira Catering</p>${reasonRow(need ? 'Choose' : 'Unpaid dispute', need)}${what(['The shop page comes down.', 'No new bookings.'], ['Current bookings stay.'], 'The owner is told why, by email.')}`, footer: `${acts('Suspend shop', 'ban', need ? 'off' : '')}${note('Written to the Admin log with your name.')}` });
  const adminBig = sheet({ title: 'Erase this account?', auto: true, close: false, body: `<p class="q">Lira Catering</p>${reasonRow('Owner asked')}${what(['The account and shop are erased.'], ['Receipts are kept as the law asks.'], 'The owner is told, by email.')}${typedBox('ERASE', 'typed')}`, footer: `${acts('Erase in 24 hours', 'trash-2')}${note('One admin and a 24-hour wait. Cancel any time from Work.')}` });
  const undo = baseEv('', toast('Guest removed', { undo: true }));

  return board({
    file: 'piece-confirm.html', title: 'Confirm sheet', kind: 'Shared piece 3 of 6',
    lede: 'A confirm appears only for what cannot be undone, and only once. It says what happens, what does not, and who is told. The biggest acts also ask for a typed word, and admin acts ask for a reason. Anything that can be undone gets no confirm: it happens, and a toast offers Undo.',
    r0: {
      exists: 'The approved admin confirm in <code>prototypes/admin_five_tabs_2026-11-13/</code> (<code>cfmHtml</code>: title · one line · Reason ▾ · "What happens" ✓ / ✕ · → who · "Type … to confirm" · Cancel + one main). Shipped: <code>confirm-dialog.tsx</code> (about 40 admin callers), <code>Sheet</code>, the Undo toast.',
      missing: 'The shipped ConfirmDialog is a native centred box: its own scrim, no motion, no "What happens", no reason, no typed word. 14 <code>window.confirm()</code> and 6 <code>alert()</code> calls skip it. Some irreversible acts have no confirm at all. The approved anatomy was never drawn for hosts, suppliers, dark or wide screens.',
      delta: 'The approved admin anatomy, unchanged, on the house Sheet, in all three families and dark. Three strengths by what is at stake. The answer is the sheet\'s one main button, in the danger colour (K1.5); Cancel is neutral. Reversible acts lose their confirm and use Undo.',
    },
    proposed:
      section('Strengths, by what is at stake', 'The strength decides which parts show. A tap on the dim, Esc and back always mean Cancel, never the answer.',
        strip(
          frame({ title: 'Can be undone · no confirm', note: 'It happens at once. The toast offers Undo.' }, undo),
          frame({ fam: 'sup', title: 'Cannot be undone', note: 'What happens ✓, what does not ✕. Cancel is neutral; the answer names the act.' }, baseSup(l1)),
          frame({ title: 'Cannot be undone, and big', note: 'Adds the typed word. The answer wakes when the word matches.' }, baseEv(typed('rest'))),
          frame({ fam: 'adm', title: 'Admin · with a reason', note: 'Adds Reason ▾ (PickMenu), and who is told.' }, baseAdm(admin(false))),
          frame({ fam: 'adm', title: 'Admin · big', note: 'Reason, typed word, and the 24-hour wait.' }, baseAdm(adminBig)),
        ) +
        strip(
          frame({ dark: true, title: 'Can be undone · no confirm' }, undo),
          frame({ fam: 'sup', dark: true, title: 'Cannot be undone' }, baseSup(l1)),
          frame({ dark: true, title: 'Cannot be undone, and big' }, baseEv(typed('rest'))),
          frame({ fam: 'adm', dark: true, title: 'Admin · with a reason' }, baseAdm(admin(false))),
          frame({ fam: 'adm', dark: true, title: 'Admin · big' }, baseAdm(adminBig)),
        )) +
      section('Every state of the typed-word confirm', 'Rest, typing with the keyboard up, ready, working, failed. A failure says nothing changed and offers Try again.',
        strip(
          frame({ title: 'Rest', note: 'The answer is off until the word is typed.' }, baseEv(typed('rest'))),
          frame({ title: 'Typing · keyboard up', note: 'The sheet rides above the keyboard.' }, baseEv(typedKb)),
          frame({ title: 'Ready' }, baseEv(typed('typed'))),
          frame({ title: 'Working', note: 'The button stays pressed and names its step. No spinner.' }, baseEv(typed('working'))),
          frame({ title: 'Failed' }, baseEv(typed('failed'))),
          frame({ fam: 'adm', title: 'Reason not chosen', note: 'Required: the accent word. The answer is off.' }, baseAdm(admin(true))),
        ) +
        strip(frame({ dark: true, title: 'Ready' }, baseEv(typed('typed'))), frame({ dark: true, title: 'Failed' }, baseEv(typed('failed'))), frame({ fam: 'adm', dark: true, title: 'Reason not chosen' }, baseAdm(admin(true))), frame({ title: 'Host · a person', note: 'The same sheet for a host.' }, baseEv(l1ev)), frame({ dark: true, title: 'Host · a person' }, baseEv(l1ev)))) +
      section('After the answer', 'The sheet closes and one toast says what was done. Where the act can still be undone for a time, the toast carries Undo.',
        strip(frame({ fam: 'adm', title: 'Done', note: 'Admin: Undo for 24 h from the toast or the Admin log.' }, baseAdm('', toast('Shop suspended', { undo: true }))), frame({ fam: 'adm', dark: true, title: 'Done' }, baseAdm('', toast('Shop suspended', { undo: true }))))) +
      section('Every screen size (K5)', 'A bottom sheet below 700. From 700 it is a small centred box, never a full-height drawer and never across the fold.',
        strip(['p320', 'fold', 't1024', 'd1280'].map((s) => frame({ size: s, title: 'Big' }, baseEv(typed('typed'))))) +
        strip(['fold', 'd1280'].map((s) => frame({ size: s, fam: 'adm', dark: true, title: 'Admin · big' }, baseAdm(adminBig))))),
    now: `<div class="notes"><h3>What ships today</h3><ul>
      <li><code>ConfirmDialog</code> is a native centred dialog: its own scrim, no open or close motion, a title, a line and two buttons.</li>
      <li>14 <code>window.confirm()</code> and 6 <code>alert()</code> calls use the browser's box.</li>
      <li>Irreversible acts with no confirm today: event deletion, "Take all away", "End it now", Revoke, Remove QR, "Archive all" (admin audit, P1).</li>
      <li>Six admin confirms sit on acts that can be undone (payout hold, discount on/off, correction decline, recommendation add, moodboard retire, Papic copy jobs).</li>
      <li>The approved admin drawing of 13 Nov already has the full anatomy. It was never built into the shared piece.</li></ul></div>`,
    notes: `<h3>Rules this board follows</h3><ul><li>HOUSE D3 and INTERACTION_RULES § 5: no "Are you sure?" except for what cannot be undone, and then once. A confirm closes as "keep", never as the destructive answer.</li><li>HOUSE D2: delete on a list row is immediate with Undo.</li><li>K1.5: danger is filled only as the answer of a confirm. Cancel is neutral. K3: the confirm is a Sheet on the shared backdrop. K4.2: the answer names the act.</li><li>Admin rulings 28 Oct, 13 Nov, 6 Dec E10: a reason, a typed word, one admin and a 24-hour wait; every admin danger goes through this one sheet.</li><li>HOUSE F4: a failed act says "Nothing changed" and offers Try again.</li></ul>
      <h3>What it removes</h3><ul><li>The native <code>&lt;dialog&gt;</code> confirm, every <code>window.confirm()</code> and <code>alert()</code>, <code>avatar-confirm.tsx</code>.</li><li>Confirms on reversible admin acts (they keep a reason, or use Undo).</li></ul>
      <h3>Open questions</h3><ul>
      <li><b>Typed word outside admin.</b> The typed word and the required reason are ruled for admin only. This board also draws the typed word for a host deleting an event. Confirm, or keep it admin-only.</li>
      <li><b>Which acts are "big".</b> Drawn for: delete an event, erase an account. The full list is an owner call.</li>
      <li><b>Reason as a dropdown.</b> The rulings say "a reason". No rule names the control. Drawn as a PickMenu row, as in the approved admin drawing.</li>
      <li><b>Buying.</b> Buying stays confirm + pay on its own pay screen (<code>pay_maya_2026-11-21</code>). It is not this sheet.</li></ul>`,
  });
}

// ───────────────────────── 4 · Error / empty / failed read ─────────────────────────
function statesBoard() {
  const pin = `${sel('All guests')}<span class="door on">Attending ${count('n', 'computeGuestStats')}</span><span class="sp"></span>${ib('settings')}`;
  const thumb = `${ib('sliders-horizontal', 'fill')}<span class="sp"></span>${ib('search', 'fill')}${ib('plus', 'pri')}`;
  const g = (o) => shell({ on: 'Guests', title: 'Guests', pin, thumb, ...o });
  const emptyFirst = g({ pin: `${sel('All guests')}<span class="sp"></span>${ib('settings')}`, thumb: `${ib('sliders-horizontal', 'fill')}<span class="sp"></span>${ib('search', 'fill')}`, list: `<div class="card">${empty({ fact: 'No guests yet', action: 'Add guest', icon: 'plus' })}</div>` });
  const noResults = g({ list: `<div class="card">${`<div class="empty"><h3>No guest named "Zen"</h3>${btn(`Show all ${count('n', 'computeGuestStats')} guests`, { rank: 'main' })}</div>`}</div>`, thumb: `${ib('sliders-horizontal', 'fill')}<div class="pillin" style="color:var(--ink)">Zen<span class="sp"></span>${ib('x')}</div>` });
  const err = g({ pin: `${sel('All guests')}<span class="sp"></span>${ib('settings')}`, list: errorState({ broke: "Couldn't read the guest list", kept: 'Your guests and their replies are safe.' }) });
  const partial = shell({ on: 'Suppliers', title: 'Budget', list: `<div class="card pad col-g"><div class="lab">Budget</div><div class="hero-n">${readFailed("Couldn't read")}</div><div class="kv"><span>Agreed</span><b>${readFailed()}</b></div><div class="kv"><span>Paid</span><b>${peso('resolveEventMoney')}</b></div><div class="kv"><span>Hidden by the supplier</span><b>—</b></div>${btn('Try again', { icon: 'rotate-cw' })}</div>${rows(row({ t: 'Lira Catering', s: 'Catering', eb: peso() }), row({ t: 'Studio Amihan', s: 'Photo and video', eb: readFailed() }))}` });
  const saveFail = g({ list: rows(row({ t: 'Ana Reyes', s: 'Family · Table 2', e: st('Attending', 'ok') }), row({ t: 'Miguel Cruz', s: 'Friends', e: st('Pending', 'q') })), toast: toast('That did not save. Nothing changed.', { bad: true, retry: true }) });
  const offline = `${''}` + shell({ on: 'Guests', title: 'Guests', pin, thumb, list: rows(row({ t: 'Ana Reyes', s: 'Family · Table 2', e: st('Attending', 'ok') }), row({ t: 'Miguel Cruz', s: 'Friends', e: st('Pending', 'q') })) }).replace('<div class="col">', `<div class="col"><div class="offbar">${ic('wifi-off', 16)}<span>You are offline</span></div>`);
  const small = `<div class="col"><div style="padding:20px 16px;display:flex;flex-direction:column;gap:16px">
    <div class="lab">Upload</div><div class="rowf"><div class="ph" style="width:88px;height:88px"></div><div class="ph" style="width:88px;height:88px;border:1px solid var(--danger);background:transparent;display:grid;place-items:center;text-align:center;font-size:12px;color:var(--danger);font-weight:600;padding:6px">Didn't upload<br>Try again</div></div>
    <div class="lab">Chat</div><div style="align-self:flex-end;max-width:70%;border:1px solid var(--danger);border-radius:14px;padding:8px 12px"><div>See you at 3 pm</div><div style="font-size:12px;color:var(--danger);font-weight:600">Not sent · tap to try again</div></div>
    <div class="lab">A number in a row</div>${rows(row({ t: 'Reservation fee', eb: readFailed() }), row({ t: 'Guests attending', eb: readFailed() }))}
    <div class="lab">Back online</div><div class="offbar" style="border-radius:8px;color:var(--ok)">${ic('check', 16)}<span>Back online</span></div></div></div>`;
  const supErr = shell({ fam: 'sup', on: 'Clients', title: 'Clients', list: errorState({ broke: "Couldn't read your clients", kept: 'Your bookings and chats are safe.' }) });
  const supEmpty = shell({ fam: 'sup', on: 'Clients', title: 'Clients', list: `<div class="card">${empty({ fact: 'No clients yet', action: 'Share your shop', icon: 'share' })}</div>` });
  const admRF = shell({ fam: 'adm', on: 'Money', title: 'Payouts', list: `<div class="card pad col-g"><div class="lab">To pay out</div><div class="hero-n">${readFailed()}</div>${btn('Try again', { icon: 'rotate-cw' })}</div>${rows(row({ t: 'Lira Catering', s: 'Ref S89PAY…', eb: peso() }), row({ t: 'Studio Amihan', s: 'Ref S89PAY…', eb: readFailed() }))}` });

  return board({
    file: 'piece-states.html', title: 'Empty, error and failed read', kind: 'Shared piece 4 of 6',
    lede: 'Empty, loading and failure never look alike. An empty screen states the fact and offers one action. A failure leads with what survived. A number that could not be read says so: never zero, never "Free", never blank.',
    r0: {
      exists: '<code>states/empty-state.tsx</code>, <code>states/error-state.tsx</code>, <code>ReadFailed</code> (in admin), the offline bar, the failed-save toast. HOUSE F3 · F4 and Law 7 are ruled.',
      missing: 'ReadFailed lives under admin and has four local copies; six local empties; only 2 of 7 <code>error.tsx</code> use ErrorState. Failed reads still render as ₱0, 0 or "Untitled event" on some screens.',
      delta: 'No new piece. One ReadFailed moves to <code>states/</code> and every local copy folds into it. This board fixes the words and the shape of each of the three, in all three families.',
    },
    proposed:
      section('Empty', 'States the fact, never apologises, one accent action. One honest line and one action. A search with no result offers a counted way out.',
        strip(
          frame({ title: 'First time', note: 'One line, one action. The thumb row drops its ＋ so the screen keeps one main button.' }, emptyFirst),
          frame({ title: 'No results', note: 'A counted exit. The count is read, not typed.' }, noResults),
          frame({ fam: 'sup', title: 'Supplier' }, supEmpty),
          frame({ dark: true, title: 'First time' }, emptyFirst),
          frame({ dark: true, title: 'No results' }, noResults),
          frame({ fam: 'sup', dark: true, title: 'Supplier' }, supEmpty),
        )) +
      section('Error', 'Three beats: what broke, what survived, what to do. Lead with what survived. One Try again.',
        strip(
          frame({ title: 'A list did not load' }, err), frame({ fam: 'sup', title: 'Supplier' }, supErr),
          frame({ dark: true, title: 'A list did not load' }, err), frame({ fam: 'sup', dark: true, title: 'Supplier' }, supErr),
        )) +
      section('Failed read', 'When one value fails and the rest of the screen is fine, only that value says "Couldn\'t read". A hidden amount draws "—". Money is never cached and never guessed.',
        strip(
          frame({ title: 'One number failed', note: 'The hero number and one row failed. The rest reads true.' }, partial),
          frame({ fam: 'adm', title: 'Admin' }, admRF),
          frame({ dark: true, title: 'One number failed' }, partial),
          frame({ fam: 'adm', dark: true, title: 'Admin' }, admRF),
        )) +
      section('Small failures', 'A failed save slides the row back and says nothing changed. A failed upload is a red tile. A chat message that did not send says so. Offline is one bar.',
        strip(
          frame({ title: 'Save failed' }, saveFail), frame({ title: 'Offline' }, offline), frame({ h: 560, title: 'In place' }, small),
          frame({ dark: true, title: 'Save failed' }, saveFail), frame({ dark: true, h: 560, title: 'In place' }, small),
        )) +
      section('Every screen size (K5)', 'The state sits where the content would. On two panes the failed pane fails alone; the other pane stays usable.',
        strip(['p320', 'fold', 't1024', 'd1280'].map((s) => frame({ size: s, title: 'Error' }, g({ list: errorState({ broke: "Couldn't read the guest list", kept: 'Your guests and their replies are safe.' }), detail: `<div class="card">${empty({ fact: 'Pick a guest', line: '' })}</div>` })))) +
        strip(['fold', 'd1280'].map((s) => frame({ size: s, dark: true, title: 'Error' }, g({ list: errorState({ broke: "Couldn't read the guest list", kept: 'Your guests and their replies are safe.' }), detail: `<div class="card">${empty({ fact: 'Pick a guest', line: '' })}</div>` }))))),
    now: `<div class="notes"><h3>What ships today</h3><ul>
      <li>Dead-link and error cards are drawn five different ways on the guest side.</li>
      <li>Admin screens show ₱0, 0 or "Untitled event" when a read fails.</li>
      <li>The host bell shows an unread count but opens an empty sheet.</li>
      <li>Supplier notifications repeat "Place didn't load" on every row.</li>
      <li><code>ReadFailed</code> sits under <code>app/admin/_components/</code>; the supplier area has its own copy with 24 users.</li></ul></div>`,
    notes: `<h3>Rules this board follows</h3><ul><li>Law 7 and Part F: honest states. The measurement must reach the render.</li><li>F3 and the 27 Nov ruling: one EmptyState, one honest line, one action; no Example previews; counted exit on no results.</li><li>F4: three beats; the exact failed-save, upload, chat and offline lines.</li><li>K1: the state's action is the one main button of its scope. In the partial failure the Try again is neutral, because the screen keeps its own main button.</li></ul>
      <h3>What it removes</h3><ul><li>Four local <code>*ReadFailed</code>, six local empties, hand-made error cards in five <code>error.tsx</code> files.</li><li>Any zero, "Free", blank or "Untitled" drawn in place of a failed read.</li></ul>
      <h3>Open questions</h3><ul><li><b>Words.</b> "Couldn't read …" is used for a value and for a whole list. The supplier copy today says "We couldn't load …". One wording is drawn.</li><li><b>F3 still says Example rows.</b> HOUSE F3 has the sample-rows line, but the 27 Nov row retired Example previews app-wide. This board follows the newer row. F3 needs the same edit.</li><li><b>The icon disc.</b> The shipped EmptyState draws its icon in a tinted circle. Part I rule 2 bans icon tiles, so this board draws no disc.</li><li><b>ErrorState's top edge.</b> The shipped ErrorState has a 3 px accent top edge and the labels Broke / Survived / Do. This board draws a hairline card with a cross, a check and the button. Confirm the quieter form.</li></ul>`,
  });
}

// ───────────────────────── 5 · Loading ─────────────────────────
function loadingBoard() {
  const pin = `${sel('All orders')}<span class="sp"></span>${ib('settings')}`;
  const thumb = `${ib('sliders-horizontal', 'fill')}<span class="sp"></span>${ib('search', 'fill')}`;
  const listGhost = (fam = 'ev') => shell({ fam, on: fam === 'sup' ? 'Clients' : fam === 'adm' ? 'Money' : 'Suppliers', title: fam === 'sup' ? 'Clients' : fam === 'adm' ? 'Payouts' : 'Orders', pin, thumb, list: rows(skRow(150, 96, 60), skRow(120, 80, 60), skRow(170, 110, 60), skRow(130, 90, 60)), detail: `<div class="card pad col-g">${sk(160, 17)}${sk('100%', 12)}${sk('70%', 12)}${sk(120, 40, 'border-radius:999px')}</div>` });
  const listFull = (fam = 'ev') => shell({ fam, on: fam === 'sup' ? 'Clients' : 'Suppliers', title: fam === 'sup' ? 'Clients' : 'Orders', pin, thumb, list: rows(row({ t: 'Lira Catering', s: 'Catering', eb: peso(), e: st('To pay', 'warn') }), row({ t: 'Studio Amihan', s: 'Photo and video', eb: peso(), e: st('Paid', 'ok') }), row({ t: 'Casa Marikit', s: 'Venue', eb: peso(), e: st('Paid', 'ok') }), row({ t: 'Hiraya Florals', s: 'Flowers', eb: peso(), e: st('Asked', 'q') })), detail: `<div class="card pad col-g"><div class="h2">Lira Catering</div><div class="kv"><span>Agreed</span><b>${peso()}</b></div><div class="kv"><span>Still owed</span><b>${peso()}</b></div>${btn('Pay now', { icon: 'wallet', rank: 'main' })}</div>` });
  const ghostKnown = shell({ on: 'Guests', title: 'Guests', pin: `${sel('All guests')}<span class="sp"></span>${ib('settings')}`, thumb, list: `<div class="q">From your last visit</div>${rows(`<div class="row"><div class="t"><b>Ana Reyes</b>${sk(90, 10, 'margin-top:8px')}</div>${sk(60, 12)}</div>`, `<div class="row"><div class="t"><b>Miguel Cruz</b>${sk(70, 10, 'margin-top:8px')}</div>${sk(60, 12)}</div>`, `<div class="row"><div class="t"><b>Bea Santos</b>${sk(100, 10, 'margin-top:8px')}</div>${sk(60, 12)}</div>`)}` });
  const numbersGhost = shell({ fam: 'sup', on: 'Shop', title: 'Business', list: `<div class="card pad col-g"><div class="lab">Views this month</div>${sk(120, 30)}${sk('100%', 44)}</div>${rows(skRow(120, 0, 50), skRow(140, 0, 50), skRow(100, 0, 50))}` });
  const gaveUp = shell({ on: 'Suppliers', title: 'Orders', pin, thumb, list: errorState({ broke: 'This is taking too long', kept: 'Nothing was lost.' }) });
  const css = `.tl{display:grid;grid-template-columns:150fr 400fr 200fr 300fr;max-width:900px;border:1px solid var(--b-line);border-radius:8px;overflow:hidden;font-size:13px}
  .tl>div{padding:12px;border-left:1px solid var(--b-line);min-width:0}.tl>div:first-child{border-left:0}.tl b{display:block;font:11px var(--f-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--b-mute);font-weight:400;margin-bottom:4px}`;
  return board({
    file: 'piece-loading.html', title: 'Loading', kind: 'Shared piece 5 of 6', css,
    lede: 'The Ghost skeleton. What is already known shows as itself at once: the page title, section names, names from the last visit. Only the unknown parts are grey blocks crossed by one slow sheen. It draws only what the page draws.',
    r0: {
      exists: '<code>components/skeletons/index.tsx</code> (<code>Sk</code>, <code>Ghost</code>, <code>SkSection</code>), <code>app/_components/last-seen/*</code>, tokens <code>--sn-m-sheen</code> · <code>--sn-m-load-wait</code> · <code>--sn-m-load-stay</code>. HOUSE F1 · F2 are ruled.',
      missing: 'Spinners and pulses are still in use (<code>animate-pulse</code>, <code>animate-spin</code>, <code>Loader2</code>). Guest pages have a loading state about a quarter of the time, public pages rarely. Few <code>loading.tsx</code> mirror their page at each width.',
      delta: 'No new piece. Every layout board in this set carries its own Ghost frame, so each <code>loading.tsx</code> has a drawing to mirror. Spinners go; a slow button names its step instead.',
    },
    proposed:
      `<section class="sec"><h2>The timing</h2><p>Fast pages show no skeleton at all.</p><div class="tl"><div><b>0 to 150 ms</b>Nothing. The shell and title are already there.</div><div><b>Shown for at least 400 ms</b>Ghost blocks with the Sheen, 1.4 s linear: the one loop.</div><div><b>Quick 200</b>Content replaces the blocks, no layout shift.</div><div><b>After 12 s</b>Fades and offers Try again.</div></div></section>` +
      section('Ghost beside the loaded screen', 'Same columns, same card, same row heights. The shell, the title, the pinned row and the bars never reload.',
        strip(frame({ title: 'Loading' }, listGhost()), frame({ title: 'Loaded' }, listFull()), frame({ dark: true, title: 'Loading' }, listGhost()), frame({ dark: true, title: 'Loaded' }, listFull()))) +
      section('Known words show at once', 'Names from the last visit show as themselves while their details load. Never for money, admin or anyone else\'s data.',
        strip(frame({ title: 'Last-seen names', note: 'Guest names are known. Replies and tables are still loading.' }, ghostKnown), frame({ dark: true, title: 'Last-seen names' }, ghostKnown))) +
      section('Numbers never show a wrong value', 'A number that is still loading is a grey block, never 0 and never yesterday\'s figure.',
        strip(frame({ fam: 'sup', title: 'Numbers loading' }, numbersGhost), frame({ fam: 'sup', dark: true, title: 'Numbers loading' }, numbersGhost), frame({ fam: 'adm', title: 'Admin list loading' }, listGhost('adm')), frame({ fam: 'adm', dark: true, title: 'Admin list loading' }, listGhost('adm')))) +
      section('Giving up', 'After 12 s the skeleton fades into the error state.', strip(frame({ title: 'After 12 s' }, gaveUp), frame({ dark: true, title: 'After 12 s' }, gaveUp))) +
      section('Every screen size (K5)', 'The skeleton mirrors the layout at each width: one column, two panes, rail plus panes.',
        strip(['p320', 'fold', 't1024', 'd1280'].map((s) => frame({ size: s, title: 'Loading' }, listGhost()))) + strip(['p320', 'fold', 't1024', 'd1280'].map((s) => frame({ size: s, fam: 'sup', dark: true, title: 'Loading' }, listGhost('sup'))))),
    now: `<div class="notes"><h3>What ships today</h3><ul><li><code>Sk</code> and <code>Ghost</code> exist and are used on the newest screens.</li><li>289 spinner or pulse uses remain across the app (audit count).</li><li>Guest pages have a loading state 26% of the time, public pages 7%.</li><li>The supplier floor-plan reader says "saved" while the upload is still running.</li></ul></div>`,
    notes: `<h3>Rules this board follows</h3><ul><li>HOUSE F1: Ghost; waits 150 ms; stays 400 ms or more; ends Quick 200; mirrors the loaded layout; gives up after 12 s.</li><li>F2: last-seen data never for money, admin or anyone else's data.</li><li>MOTION: Sheen 1.4 s linear is the only loop. Reduced motion: still grey blocks.</li><li>CLAUDE.md § 3: no <code>animate-pulse</code>, no spinners.</li></ul>
      <h3>What it removes</h3><ul><li><code>animate-pulse</code>, <code>animate-spin</code>, <code>Loader2</code>.</li></ul>
      <h3>Open questions</h3><ul><li>None on the look. The spotlight-tour pulse is a second loop that no standard names; it is outside this board.</li></ul>`,
  });
}

// ───────────────────────── 6 · Toast ─────────────────────────
function toastBoard() {
  const list = rows(row({ t: 'Ana Reyes', s: 'Family · Table 2', e: st('Attending', 'ok') }), row({ t: 'Miguel Cruz', s: 'Friends', e: st('Pending', 'q') }), row({ t: 'Bea Santos', s: 'Work', e: st('Attending', 'ok') }));
  const pin = `${sel('All guests')}<span class="sp"></span>${ib('settings')}`;
  const thumb = `${ib('sliders-horizontal', 'fill')}<span class="sp"></span>${ib('search', 'fill')}${ib('plus', 'pri')}`;
  const g = (t, o = {}) => shell({ fam: o.fam, on: o.fam === 'sup' ? 'Clients' : o.fam === 'adm' ? 'People' : 'Guests', title: o.fam === 'sup' ? 'Clients' : o.fam === 'adm' ? 'Users' : 'Guests', pin, thumb, list, toast: t.replace('class="toast', 'style="--tb:140px" class="toast') });
  const withSheet = shell({ on: 'Guests', title: 'Guests', pin, thumb, list, overlay: sheet({ title: 'Ana Reyes', body: `<div class="frow" style="padding:0"><div class="l">Table</div><div class="ans">Table 2 ${ic('chevron-down', 16)}</div></div>`, footer: btn('Done', { rank: 'main', cls: 'cta' }) }), toast: toast('Saved').replace('class="toast', 'style="--tb:104px;z-index:80" class="toast') });
  const css = `.tdemo .toast{animation:tin 4.2s var(--spring) infinite}
  @keyframes tin{0%{transform:translateY(24px);opacity:0}7.6%{transform:none;opacity:1}85%{transform:none;opacity:1}90%,100%{transform:translateY(8px);opacity:0}}
  @media (prefers-reduced-motion:reduce){.tdemo .toast{animation:none}}`;
  return board({
    file: 'piece-toast.html', title: 'Toast', kind: 'Shared piece 6 of 6', css,
    lede: 'A small word that something happened. It rises from the bottom, sits above the thumb row, and leaves on its own. It is not a layer: it never dims or blocks the page.',
    r0: {
      exists: '<code>app/_components/toast</code>, the Undo toast used by <code>SwipeToDelete</code>, <code>--sn-z-toast</code>. MOTION: from the bottom, in Move 320 Spring, out Quick 200, above the thumb row. K3.5: a toast is not a layer.',
      missing: 'One board with the three kinds and where the toast sits against the thumb row, the bottom nav, a sheet and the keyboard. Some screens still use <code>alert()</code> or an inline banner for the same job.',
      delta: 'No new look. Three kinds only: done · done with Undo · did not work with Try again. One toast at a time; the same message replaces itself.',
    },
    proposed:
      section('Three kinds', 'Done: a check and 1 to 4 words. Undo: for a delete, which happens at once. Did not work: the plain reason and Try again; the old state is already back.',
        strip(
          frame({ title: 'Done' }, g(toast('Saved'))),
          frame({ title: 'Done, with Undo', note: 'Delete is immediate. Undo stays until the toast leaves.' }, g(toast('Guest removed', { undo: true }))),
          frame({ title: 'Did not work' }, g(toast('That did not save. Nothing changed.', { bad: true, retry: true }))),
        ) +
        strip(
          frame({ dark: true, title: 'Done' }, g(toast('Saved'))),
          frame({ dark: true, title: 'Done, with Undo' }, g(toast('Guest removed', { undo: true }))),
          frame({ dark: true, title: 'Did not work' }, g(toast('That did not save. Nothing changed.', { bad: true, retry: true }))),
        )) +
      section('By family', 'A good result is the accent colour with a check (owner, 8 Oct). A failure is dark red with a warning mark and Try again, so it never relies on colour alone.',
        strip(frame({ fam: 'sup', title: 'Supplier' }, g(toast('Quote sent'), { fam: 'sup' })), frame({ fam: 'sup', dark: true, title: 'Supplier' }, g(toast('Quote sent'), { fam: 'sup' })), frame({ fam: 'adm', title: 'Admin' }, g(toast('Approved', { undo: true }), { fam: 'adm' })), frame({ fam: 'adm', dark: true, title: 'Admin' }, g(toast('Approved', { undo: true }), { fam: 'adm' })))) +
      section('See it move', 'In: Move 320 Spring from the bottom. Out: Quick 200. Reduced motion: a 120 ms fade.', `<div class="strip tdemo">${frame({ h: 420, title: 'Loops for the drawing only' }, g(toast('Saved')))}${frame({ dark: true, h: 420, title: 'Loops for the drawing only' }, g(toast('Saved')))}</div>`) +
      section('Where it sits', 'Above the thumb row and the bottom nav. Over an open sheet it sits above the sheet\'s button and draws no backdrop of its own. The bars never tuck while a toast is up.',
        strip(frame({ title: 'Over a sheet' }, withSheet), frame({ dark: true, title: 'Over a sheet' }, withSheet))) +
      section('Every screen size (K5)', 'A pill at the bottom centre, as wide as its words, inside the 16 px gutter. From 1024 it sits 24 px above the bottom edge.',
        strip(['p320', 'fold', 't1024', 'd1280'].map((s) => frame({ size: s, title: 'Done, with Undo' }, g(toast('Guest removed', { undo: true })))))),
    now: `<div class="notes"><h3>What ships today</h3><ul><li>The shared toast exists and comes from the bottom.</li><li>Six <code>alert()</code> calls and several inline banners do a toast's job.</li><li>The bell badge pulses forever, which breaks the one-loop rule (outside this piece, listed in the plan).</li></ul></div>`,
    notes: `<h3>Rules this board follows</h3><ul><li>MOTION: toast from the bottom, Move 320 Spring in, Quick 200 out.</li><li>HOUSE D3: success is a small toast; failure gives a plain reason plus Try again; a save never resets the screen.</li><li>K3.5: not a layer, no backdrop. HOUSE E3: never tuck the bars while an Undo toast is up.</li><li>F4: the failed-save line, word for word.</li></ul>
      <h3>What it removes</h3><ul><li><code>alert()</code> for success or failure. Inline "Saved" banners.</li></ul>
      <h3>Open questions</h3><ul><li><b>Accent toast and K1.</b> The success toast is accent-filled by the 8 Oct ruling. It is not a button, so it is drawn beside a screen's main button. Confirm that K1 does not change it.</li><li><b>Two toast APIs.</b> <code>useToast()</code> has no Undo and shows a ✕; <code>PeekToast</code> has Undo and Try again. This board draws one toast with the PeekToast parts. Folding them is a build call.</li><li><b>The loop in "See it move"</b> is for the drawing only. A real toast shows once.</li></ul>`,
  });
}

export const PIECES = [buttonBoard, popupBoard, confirmBoard, statesBoard, loadingBoard, toastBoard];
