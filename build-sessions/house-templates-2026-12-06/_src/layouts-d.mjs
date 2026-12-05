// D · the three public-website layouts (T-Public, HOUSE Part H). Light only today (K2.4).
// 9 Public story / landing · 10 Directory / search results · 12 Public shop page.
import fs from 'node:fs';
import { board, frame, strip, section, btn, ib, sel, sk, sheet, empty, errorState, readFailed, slot, peso, count, ic, sizesRows, pubShell, pubHero, pubFoot } from './lib.mjs';

const PUB = 'pub';
const SHOTS = '/tmp/claude-0/s/257498760703/scratchpad/shots/layouts-d/';
const LIGHT = 'Public signed-out pages are light only today (HOUSE K2.4), so there are no dark frames.';

/** A "today" shot for the Now view. Read from the scratch shots folder; a missing file leaves a plain line. */
const nowShot = (file, cap) => {
  const p = SHOTS + file;
  if (!fs.existsSync(p)) return `<figure><figcaption class="cap">${cap} (shot not found: ${file})</figcaption></figure>`;
  return `<figure><img alt="" src="data:image/jpeg;base64,${fs.readFileSync(p).toString('base64')}"><figcaption class="cap">${cap}</figcaption></figure>`;
};
const pf = (o, inner) => frame({ fam: PUB, ...o }, inner);
const states4 = (st, { h = 800, note = {} } = {}) =>
  strip([['full', 'Full'], ['empty', 'Empty'], ['failed', 'Failed read'], ['loading', 'Loading']].map(([k, l]) => pf({ h, title: l, note: note[k] || '' }, st[k])));
const sizes4 = (inner, hs = {}, notes = {}) =>
  strip(['p320', 'fold', 't1024', 'd1280'].map((s) => pf({ size: s, h: hs[s], title: 'Full', note: notes[s] || '' }, inner(s))));
const urlTable = (rows) =>
  `<div class="tw"><table class="map"><tr><th>Area</th><th>Count</th><th>URLs</th></tr>${rows.map(([a, n, u]) => `<tr><td>${a}</td><td class="num">${n}</td><td>${u.map((x) => `<code>${x}</code>`).join(' · ')}</td></tr>`).join('')}</table></div>`;

// ───────── website blocks shared by the three boards (HOUSE H3) ─────────
const kick = (t) => `<div class="pk-kick">${t}</div>`;
const part = ({ k, h2, link, lede, body = '' }) =>
  `<div class="pk-part">${k ? kick(k) : ''}<div class="shead"><h2>${h2}</h2>${link ? `<span>${link}</span>` : ''}</div>${lede ? `<p class="pk-lede">${lede}</p>` : ''}${body}</div>`;
const cta = (word, fine = '', o = {}) => `<div class="pk-cta">${btn(word, { rank: 'main', cls: 'web', ...o })}${fine ? `<p class="fine">${fine}</p>` : ''}</div>`;
const planRow = (name, line, price = '') => `<div class="plan"><div class="t"><b>${name}</b>${line ? `<span>${line}</span>` : ''}</div>${price ? `<div class="p num">${price}</div>` : ''}</div>`;
const photo = (what, ar = '16/10') => `<div class="ph photo" style="aspect-ratio:${ar}"><span class="pl">${what}</span></div>`;
const info = `<span class="pk-i">i</span>`;
const failLine = (words) => `<p class="pk-fail">${ic('circle-alert', 16)}<span>${words}</span></p>`;
const chev = (words) => `<div class="plan"><div class="t"><b>${words}</b></div>${ic('chevron-down', 18)}</div>`;

const KIT_CSS = `
.pk-kick{font:10.5px var(--f-mono);letter-spacing:.16em;text-transform:uppercase;color:var(--ink3)}
.pk-part{display:flex;flex-direction:column;gap:8px}
.pk-part .shead h2{text-wrap:balance}
.pk-lede{font-size:15px;color:var(--ink2)}
.pk-cta{display:flex;flex-direction:column;gap:8px}
.pk-crumb{font-size:12.5px;color:var(--ink3)}
.pk-i{display:inline-grid;place-items:center;width:20px;height:20px;border-radius:var(--r-full);box-shadow:inset 0 0 0 1px var(--line);font-size:12px;font-weight:600;color:var(--ink2);margin-left:6px;vertical-align:middle}
.pk-note{background:var(--tile);border-radius:var(--r-md);padding:12px 14px;font-size:13px;color:var(--ink2)}
.pk-fail{display:flex;gap:8px;align-items:flex-start;font-size:13.5px;color:var(--ink2)}
.pk-fail svg{color:var(--warn);margin-top:2px}
.pk-links{display:flex;justify-content:center;gap:16px;flex-wrap:wrap}
.pk-rows{display:flex;flex-direction:column}
.pk-rows .plan svg{color:var(--ink3)}
.pk-plain{font-size:15px}
.pk-kb{height:236px;display:grid;grid-template-rows:repeat(4,1fr);gap:8px;padding:10px 6px 26px;background:var(--wash)}
.pk-kb div{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:6px}
.pk-kb i{background:var(--card);border-radius:var(--r-xs)}
.psticky:has(.pk-kb){padding:0;border-top:1px solid var(--line)}
`;
const keyboard = `<div class="pk-kb"><div>${'<i></i>'.repeat(10)}</div><div>${'<i></i>'.repeat(9)}</div><div>${'<i></i>'.repeat(7)}</div><div><i></i><i style="grid-column:span 4"></i><i></i></div></div>`;

// ═════════════════════════ 9 · Public story / landing ═════════════════════════
function publicStory() {
  const OPEN = 'Open your shop';
  const START = 'Start your event — free';
  const PLAN = 'Start planning · free';

  // ── /for-suppliers (approved v4.3.1, 23 Nov) ──
  const fsHero = pubHero({ kick: 'For suppliers', h1: 'Run the business you already have.', sub: 'Your clients, quotes and dates. One free place.', photo: 'photo · a supplier at work' });
  const fsCardHead = { h2: 'A couple finds your card.', lede: 'It already knows their date, their venue and their guest count.' };
  const fsCard = part({ ...fsCardHead, body: `${photo('live demo · four suppliers’ cards')}<p class="q">These are four suppliers’ cards.</p>` });
  const fsTop = `${fsHero}${cta(OPEN, 'No card needed.')}${fsCard}`;
  const fsTopWide = `${fsHero}${cta(OPEN, 'No card needed.')}${part(fsCardHead)}`;
  const toolTile = ([n, l]) => `<div>${photo('app capture · the tool', '4/5')}<b>${n}</b><span>${l}</span></div>`;
  const fsTools = part({ h2: 'Tools made for your trade.', body: `<div class="shelf">${[['Papic challenge', 'Photo games for the guests.'], ['3D plan', 'Show the room before the day.'], ['Song Desk', 'Song requests on the day.'], ['Run of show', 'Run the program, minute by minute.']].map(toolTile).join('')}</div>` });
  const fsPage = part({ h2: 'Your page answers before you do.', lede: 'Dates, reviews and events, at one address.', body: `${photo('app capture · a shop page', '16/9')}<p class="q">Reviews come only from completed bookings.</p>` });
  const feeCells = (a, b) => `<div class="ps-fee"><div><span class="lab">Clients you bring</span>${a}</div><div><span class="lab">Clients Setnayan brings</span>${b}</div></div>`;
  const feeSlot = slot('fee', 'vendor_billing_catalog', true);
  const fsFee = (cells, extra = '') => part({ h2: 'The clients you bring stay yours.', body: `${cells}${extra}` });
  const fsPapers = part({ h2: 'The day your papers come through.', lede: 'Open today, even without permits.', body: `<div class="pk-rows">${planRow('Today', 'Open your shop. Bring your clients.')}${planRow('Verified', 'We check your papers. Couples can find you.')}</div>` });
  const fsMid = `${fsPage}${fsFee(feeCells(feeSlot, feeSlot))}${fsPapers}`;
  const supPlans = (price) => `<div class="pk-rows">${planRow('Free', slot('one line', 'vendor_billing_catalog'))}${['Plus', 'Pro', 'Ultra'].map((n) => planRow(n, slot('one line', 'vendor_billing_catalog'), price)).join('')}</div>`;
  const fsPlans = (price) => part({ h2: 'When you outgrow free.', lede: 'No hurry.', body: `${supPlans(price)}<p class="q">No plan limits your inquiries.</p>` });
  const fsClose = `<div class="pclose"><h2>Open your shop.</h2>${btn(OPEN, { rank: 'main', cls: 'web' })}<p class="fine">No card needed.</p></div>`;
  const fsEnd = `${fsPlans(peso('vendor_billing_catalog'))}${fsClose}<div class="pk-links">${btn('Couple pricing', { rank: 'link' })}</div>${pubFoot()}`;

  // states: the live strips of /for-suppliers (fee, gifts, plan prices)
  const giftItem = (name, price) => `<div>${photo('gift · sealed with your logo', '1/1')}<b>${name}</b><span>${price}</span></div>`;
  const giftShelf = (price) => `<div class="shelf">${['Event Plus', 'Event Pro', 'Event Ultra', 'Papic credits'].map((n) => giftItem(n, price)).join('')}</div>`;
  const fsGift = (body) => part({ h2: 'A gift you hand your couple.', lede: 'Something you could not offer alone.', body });
  const live = (fee, gift, plans) => pubShell({ body: `${fee}${fsGift(gift)}${plans}`, sticky: cta(OPEN) });
  const giftGhost = `<div class="shelf">${[0, 1, 2, 3].map(() => `<div>${sk('100%', 150, 'border-radius:var(--r-md);margin-bottom:8px')}${sk(96, 13)}${sk(60, 11, 'margin-top:6px')}</div>`).join('')}</div>`;
  const stFull = live(fsFee(feeCells(feeSlot, feeSlot)), giftShelf(peso('vendor_billing_catalog')), fsPlans(peso('vendor_billing_catalog')));
  const stEmpty = live(fsFee(feeCells(feeSlot, feeSlot)), `<p class="pk-plain">No gifts to show yet.</p>`, fsPlans(peso('vendor_billing_catalog')));
  const stFail = live(
    fsFee(feeCells(readFailed(), readFailed()), failLine('Couldn’t read the booking fee just now. It is shown in full before you agree to any booking.')),
    failLine('Couldn’t read the gifts just now.'),
    fsPlans(readFailed()),
  );
  const stLoad = live(fsFee(feeCells(sk(64, 22), sk(64, 22))), giftGhost, fsPlans(sk(56, 16)));

  // ── / Home (approved v6, 20 Nov) ──
  const homeHero = pubHero({ kick: 'Set na ’yan', h1: 'The home of every Filipino celebration.', sub: 'One link for your whole event: your guests, your suppliers, your photos — from the first idea to the memories.', photo: 'photo · a Filipino wedding, real guests' });
  const typeTile = (n) => `<div>${photo(`photo · ${n.toLowerCase()}`, '4/5')}<b>${n}</b></div>`;
  const homeTypes = part({
    h2: 'What are you planning?', link: `All ${count('n', 'event-type roster')} kinds →`, lede: 'Tap to begin.',
    body: `<div class="shelf">${['Wedding', 'Debut', 'Christening', 'Birthday'].map(typeTile).join('')}</div><p class="q">Free. No account needed to start. Sign in only when you save.</p>`,
  });
  const homeChips = `<div class="chips">${['See it as a guest', 'Plan it', 'Keep it', 'Plans'].map((c) => `<span class="chip">${c}</span>`).join('')}</div>`;
  const homeTop = `${homeHero}${homeTypes}${homeChips}`;
  const phoneShot = (cap, who) => `<div>${photo('app capture · the guest’s Event Hub', '9/16')}<b>${cap}</b><span>${who}</span></div>`;
  const homeLive = part({
    k: 'Live it', h2: 'Same event. Each guest sees their own.', lede: 'Maria and Jose’s wedding, as their guests see it.',
    body: `<div class="shelf ps-phones">${phoneShot('Your Event Hub, in your own photos.', 'What every guest opens')}${phoneShot('Her name on it. She replies in a tap.', 'A guest · the bride’s cousin')}${phoneShot('Her own ticket, her table, her seat.', 'A guest · the bride’s cousin')}${phoneShot('The schedule, live. Her photos, found for her.', 'On the day')}</div><p class="q">Sample wedding</p>`,
  });
  const homeSup = part({
    k: 'Plan it · Suppliers', h2: 'Suppliers, checked and reviewed.',
    body: `<div class="pk-rows">${planRow('Badges are earned.', 'Real bookings, real inquiries, checked papers.')}${planRow('Nothing is a screenshot.', 'Every quote and payment is a card in your chat.')}${planRow('You pay them directly.', '')}</div>`,
  });
  const homeMid = `${homeLive}${homeSup}`;
  const evPrice = peso('platform_retail_catalog_v2');
  const evPlans = (price, open = false) => `<div class="pk-rows">${planRow('Free', 'Everything you need to run your event. For everybody.')}${planRow('Event Plus', 'The whole Event Hub, and your guests’ photos.', price)}${open ? `<div class="ps-open"><span>Every theme</span><span>A premium Save the Date</span><span>${count('n', 'platform_retail_catalog_v2')} Papic credits</span><span>One small Setnayan mark</span><span class="q">Everything in Free is included.</span></div>` : ''}${planRow('Event Pro', 'Setnayan AI helps you run your event at its best.', price)}${planRow('Event Ultra', 'Everything unlocked.', price)}</div>`;
  const homePlans = (price, open) => part({ k: 'Plans', h2: 'Free to plan. Pay only for the extras on the day.', body: `${evPlans(price, open)}<p class="q">One price for the whole event. It unlocks for everyone on it. Upgrading pays only the difference.</p>` });
  const homeClose = `<div class="pclose"><h2>Set na ’yan. Every celebration, all in one place, for life.</h2>${btn(START, { rank: 'main', cls: 'web' })}<p class="fine">Free to plan · No guest limit · Guests don’t sign in</p></div>`;
  const homeEnd = `${homePlans(evPrice)}${homeClose}${pubFoot()}`;

  // ── /features/[slug] (data: lib/feature-pages) ──
  const fp = (what) => slot(what, 'lib/feature-pages', true);
  const featHero = pubHero({ kick: 'Plan it', h1: 'Budget', sub: 'Target, agreed, paid and owed — in pesos, on one screen.', photo: 'app capture · the shipped Budget screen', short: true });
  const featTop = `<div class="pk-crumb">Features › Budget</div>${featHero}${cta(PLAN, `Price · ${slot('Free, or ₱ amount', 'FeaturePrice → platform_retail_catalog_v2')}`)}${part({ h2: 'How it works', body: `<div class="pk-rows">${[1, 2, 3].map((n) => `<div class="plan"><b class="ps-n num">${n}</b><div class="t"><span>${fp(`step ${n}`)}</span></div></div>`).join('')}</div>` })}`;
  const featMid = `${photo('app capture · the feature’s own screen, readable', '4/5')}${part({ h2: 'What makes it different', body: `<div class="pk-rows">${[1, 2, 3].map(() => planRow(fp('a true, shipped fact'), '')).join('')}</div>` })}`;
  const featEnd = `${part({ h2: 'Questions', body: `<div class="pk-rows">${[1, 2].map(() => chev(fp('question'))).join('')}</div>` })}${part({ h2: 'Works with the rest of Setnayan', body: `<div class="pk-rows">${planRow('Find suppliers', fp('how they work together'))}${planRow('Schedule', fp('how they work together'))}</div>` })}${part({ h2: 'Price', body: `<div class="pk-rows">${planRow('Budget', slot('what is included', 'lib/feature-pages'), slot('Free, or ₱ amount', 'FeaturePrice → platform_retail_catalog_v2'))}</div>` })}<div class="pclose"><h2>${fp('close line')}</h2>${btn(PLAN, { rank: 'main', cls: 'web' })}</div><div class="pk-links">${btn('All prices', { rank: 'link' })}${btn('Features', { rank: 'link' })}</div>${pubFoot()}`;

  // ── the pop-ups this layout owns ──
  const menuSheet = sheet({
    title: 'Menu', auto: true,
    body: `<div class="pk-rows">${['Plans', 'Features', 'For suppliers', 'For coordinators', 'Help', 'Sign in'].map((m) => `<div class="mi"><span>${m}</span><span class="sp"></span>${ic('chevron-right', 18)}</div>`).join('')}</div>`,
    footer: btn(START, { rank: 'main', cls: 'cta' }),
  });
  const papic = part({
    k: 'Live it · Papic', h2: 'Everyone you love, in one place. And every photo of them.', lede: 'Every guest’s phone is a camera. Every photo they take lands in one album.',
    body: `<p class="q">Unlimited cameras · photos use Papic credits${info}</p><div class="pk-note">Every guest’s phone can be a camera, with nothing to install. Each photo they take into your album uses one Papic credit.</div>`,
  });
  const openInPlace = pubShell({ body: `${papic}${homePlans(evPrice, true)}`, sticky: cta(START) });

  const css = `${KIT_CSS}
.ps-fee{display:grid;grid-template-columns:1fr 1fr;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
.ps-fee>div{padding:12px 0;display:flex;flex-direction:column;gap:8px;align-items:flex-start;min-width:0}
.ps-fee>div+div{border-left:1px solid var(--line);padding-left:12px}
.shelf.ps-phones .ph{aspect-ratio:9/16}
.ps-n{width:20px;font-size:15px}
.ps-open{display:flex;flex-direction:column;gap:6px;padding:0 0 14px;font-size:14px;color:var(--ink2)}
@container (max-width:340px){.hero::after{inset:18% 0 0}}
`;

  return board({
    file: 'layout-public-story.html', title: 'Public story / landing', kind: 'Layout 9 of 14', css,
    lede: 'A long, static page that tells one story and ends on one button. Home, For suppliers, For coordinators, About and every feature page wear it, in the order: show it working, remove the fear, sell the upgrade.',
    r0: {
      exists: 'Approved Home v6 (<code>prototypes/front_page_home_2026-11-20_usp/site/index.html</code>) and /for-suppliers v4.3.1 (<code>prototypes/for_suppliers_redesign_2026-11-23/index.html</code>). HOUSE Part H names the blocks. Shipped: <code>front-door-landing.tsx</code>, <code>supplier-front-page.tsx</code>, <code>app/features/_feature-page.tsx</code> on <code>lib/feature-pages</code>.',
      missing: 'One board that shows the blocks as a layout, the page order from <code>docs/brand.md</code>, the four states and the K5 widths. A feature page on these blocks (the approved features drawing is the hub, not one page).',
      delta: 'No new copy and no new block. The approved words sit on the Part H blocks in the brand order. One terracotta button per page. The feature page drops its icon tile and its tiny preview and takes the same blocks.',
    },
    proposed:
      section('States at 390', `${LIGHT} The page is static and complete on arrival. Only a part that is read live can be empty, fail or load. Drawn on the live parts of /for-suppliers: the fee, the gifts and the plan prices.`,
        states4({ full: stFull, empty: stEmpty, failed: stFail, loading: stLoad }, {
          h: 960, note: {
            full: 'Every amount is read. Fee and plan prices: <code>vendor_billing_catalog</code>. Sticky bar · the page’s one button.',
            empty: 'A live shelf with nothing to show: one honest line. Never sample cards. The page’s one button stays the action.',
            failed: 'Each value says “Couldn’t read”. Never 0, never “Free”. The shipped lines are kept. The rest of the page stands.',
            loading: 'Ghost on the live values only · Sheen 1400. Headings and words show at once.',
          },
        })) +
      section('/for-suppliers · top, middle, close', 'Drawn first, on the owner’s order. Four pieces of one scroll. The order is the approved one: a couple finds your card, your page, the fee, your papers, tools, the gift, plans, close. Show it working, then remove the fear, then sell the upgrade.',
        strip(
          pf({ h: 960, title: 'Top · show it working', note: 'Hero 358/420 · the ONE terracotta button under it, 48 px · fine print · first part. No sticky bar while the hero button is on screen.' }, pubShell({ body: fsTop })),
          pf({ h: 960, title: 'Middle · remove the fear', note: 'Part head 19/700 + one line. Fee read from the catalogue. Plain rows, hairline between. The sticky bar is the same button, not a second one.' }, pubShell({ body: fsMid, sticky: cta(OPEN) })),
          pf({ h: 960, title: 'Middle · the tools and the gift', note: 'Two shelves · 150 px tiles, title on the page, no border. Gift prices are read.' }, pubShell({ body: `${fsTools}${fsGift(giftShelf(peso('vendor_billing_catalog')))}`, sticky: cta(OPEN) })),
          pf({ h: 960, title: 'Close · sell the upgrade', note: 'Plan rows open in place · Unfold · Move 320. Close: h2, the one button, fine print. The sticky bar leaves when the close button shows.' }, pubShell({ body: fsEnd })),
        )) +
      section('/ (Home) · top, middle, close', 'The approved Home v6 on the same blocks. Home’s one button lives in the sticky bar from the first screen. The close repeats the same verb in place, and the bar leaves. It is one button, never two on one screen. Papic, Plan it, Keep it and the three doors sit between these pieces on the same blocks.',
        strip(
          pf({ h: 950, title: 'Top · show it working', note: 'Hero · shelf of event types (150 px, 4:5) · chips 32 px. The count of kinds is read from the roster.' }, pubShell({ body: homeTop, sticky: cta(START) })),
          pf({ h: 950, title: 'Middle · show it, then remove the fear', note: 'Shelf of real app captures. Then three plain facts as rows. No bordered cards, no side stripe.' }, pubShell({ body: homeMid, sticky: cta(START) })),
          pf({ h: 950, title: 'Close · sell the upgrade', note: 'Plan rows, price on the right from <code>platform_retail_catalog_v2</code>. Close · the same button, in place.' }, pubShell({ body: homeEnd })),
        )) +
      section('/features/[slug] · one page per feature', 'The same blocks, filled from <code>lib/feature-pages</code>. Dashed boxes are that file’s own fields. Example: Budget. No icon tile beside the title. The preview is one readable capture.',
        strip(
          pf({ h: 910, title: 'Top · hero, then show it working', note: 'Shorter hero (358/330) so “How it works” starts on the first screen. Price is read, or says Free.' }, pubShell({ body: featTop })),
          pf({ h: 910, title: 'Middle · remove the fear', note: 'One readable capture, then true, shipped facts as plain rows.' }, pubShell({ body: featMid, sticky: cta(PLAN) })),
          pf({ h: 910, title: 'Close · sell the upgrade', note: 'Questions open in place, one at a time · Unfold. Works-with rows, the price row, then the close. “All prices” and “Features” are links.' }, pubShell({ body: featEnd })),
        )) +
      section('Every screen size (K5)', `${LIGHT} Wider than a phone the page keeps one 720 px column. The hero turns 16:9, the shelf shows four, the button takes its own width (280 px or more). The top bar gains its links from 1024.`,
        sizes4((s) => pubShell({ body: s === 'p320' ? `${fsHero}${cta(OPEN, 'No card needed.')}` : fsTopWide }), {}, { p320: 'Hero keeps 358/420. Button stays full width.', fold: 'Foldable open · one column, nothing across the fold.', t1024: 'Top bar shows its links.', d1280: '720 px column, centred.' }) +
        sizes4((s) => pubShell({ body: s === 'p320' ? `${homeHero}${homeChips}` : `${homeHero}${homeTypes}`, sticky: cta(START) }), { fold: 880, t1024: 910, d1280: 910 }, { p320: 'Home at 320.', fold: 'The shelf shows four.', t1024: 'Sticky button keeps its own width.', d1280: 'Same column. No stretched phone.' })) +
      section('What opens on top, and in place', 'The menu is the house Sheet on the one backdrop. A plan row and an ⓘ open in place and push the page down. Nothing is typed on this layout, so there is no keyboard frame.',
        strip(
          pf({ h: 950, title: 'Menu', note: 'Sheet · Stack · Move 320 Spring. Dim and 6 px blur. The page behind is locked. The sheet’s own one button.' }, pubShell({ body: homeTop, sticky: cta(START), overlay: menuSheet })),
          pf({ size: 'fold', h: 880, title: 'Menu · foldable open', note: 'From 700 px the Sheet is a right-hand drawer.' }, pubShell({ body: `${homeHero}${homeTypes}`, sticky: cta(START), overlay: menuSheet })),
          pf({ h: 970, title: 'ⓘ and a plan row, open', note: 'ⓘ · 44 px press, opens a note box. Plan row · Unfold, one open at a time. No layer, no backdrop.' }, openInPlace),
        )),
    now: `<div class="now">${nowShot('now-fs-top.jpg', '/for-suppliers today · 375 light. Closest to Part H. The fine print names an amount.')}${nowShot('now-home-close.jpg', '/ today · the close. Two filled buttons on one screen.')}${nowShot('now-feat-top.jpg', '/features/budget today · icon tile, two pills, a tiny preview.')}</div>
      <div class="notes"><h3>What the audit found</h3><ul>
      <li>Home’s close stacks two filled terracotta buttons: “What are you planning?” and the sticky “Start your event — free”.</li>
      <li>/for-suppliers and /for-coordinators show the hero button and the sticky button together on the first screen.</li>
      <li>/features/[slug] puts its icon in a tinted tile. The app preview is a tiny picture with a large blank gap under it.</li>
      <li>/about is a long wall of text with four filled buttons and bordered icon cards. /our-story uses dark bands and a serif italic face.</li>
      <li>The ☰ menu lets the page scroll behind it. Its “Sign in” is a gold filled button.</li>
      <li>/for-suppliers draws nothing while it loads (<code>loading.tsx</code> returns null).</li>
      <li>Every marketing page is served uncached. Part H says static and cached.</li></ul></div>`,
    notes: `<h3>Screens this layout covers</h3>${urlTable([['Public', 16, ['/', '/for-suppliers', '/for-coordinators', '/features', '/features/[slug]', '/about', '/creators', '/download', '/sample', '/papic', '/papic/try', '/pa3d', '/pa3d/try', '/tl/about', '/tl/features', '/tl/features/[slug]']]])}
      <h3>Rules this board follows</h3><ul>
      <li>HOUSE H3: top bar 56, inset hero with 22 px corners, the one terracotta button at 48 px, chips at 32 px, shelves with no border or shadow, plan rows with hairlines, close, footer.</li>
      <li><code>docs/brand.md</code> page order: show it working, remove the fear, sell the upgrade.</li>
      <li>K1: one filled button per page. The sticky bar and the close button are the same button and never show together.</li>
      <li>K2.4: light only. H5: static and complete on arrival, Ghost only on a live part.</li>
      <li>Every price, fee and count is a read. Fee and supplier plans: <code>vendor_billing_catalog</code>. Event plans: <code>platform_retail_catalog_v2</code>.</li>
      <li>Words are copied from the approved drawings and the shipped pages. Nothing new was written, except the two lines listed under open questions.</li></ul>
      <h3>What it removes</h3><ul>
      <li>The second filled button on Home’s close, and the hero and sticky buttons showing together.</li>
      <li>The icon tile and the “More about” pill on feature pages. The tiny preview becomes one readable capture.</li>
      <li>Bordered icon cards and the wall of text on /about.</li><li>/our-story as a page (owner, 6 Dec: keep About, remove Our story). Its address forwards to /about.</li>
      <li>The hand-typed amount in the /for-suppliers fine print, and the hand-typed tool count.</li>
      <li>The eleven old per-feature doorway pages. They forward to /features/[slug] and are not drawn.</li></ul>
      <h3>Open questions for the owner</h3><ul>
      <li><b>Home’s one verb.</b> The approved close says “What are you planning? →” and the sticky bar says “Start your event — free”. K1 allows one. This board keeps the sticky bar’s words in both places. Which verb wins?</li>
      <li><b>Approved words that the brand rules now ban.</b> The approved drawings say “Suppliers you can trust.”, “No fake reviews. No paid stars. Ever.”, “Free to start. Free to stay.”, “Try it. No risk.”, “Free stays free.”, a zero-percent line and a tool count. This board uses the shipped replacements or leaves the line out. Please confirm each.</li>
      <li><b>Still to check against claim 3:</b> “Start free.” and “Then make your first service card. Free.” on /for-suppliers. Both are left out here.</li>
      <li><b>The empty line.</b> “No gifts to show yet.” is not in the corpus. It is the only invented line on this board. Please give the words.</li>
      <li><b>The feature page’s close line.</b> <code>FeaturePageEntry</code> has no close headline. Reuse its <code>line</code>, or add a field?</li>
      <li><b>/features/[slug] has no approved drawing.</b> The approved features drawing (11 Nov, v3) is the hub. This page is new on approved blocks and needs the owner’s OK.</li>
      <li><b>Dark.</b> Part H lists dark website tokens, and K2.4 says light only today. This board draws light only.</li>
      <li><b>Our story, after its removal.</b> The owner kept About and removed Our story (6 Dec). Two things follow and are not drawn: the public menu still has an "Our story" item, and About may want a short piece of the story. Both are the owner's call.</li></ul>`,
  });
}

// ═════════════════════════ 10 · Directory / search results ═════════════════════════
function directory() {
  const SHOPS = [
    ['Sampaguita Table', 'Catering', 'Tagaytay'], ['Kusina ni Ate', 'Catering', 'Silang'], ['Casa Lirio Catering', 'Catering', 'Lipa'], ['Hapag Filipino', 'Catering', 'Batangas'],
    ['Lumen Studio', 'Photo & Video', 'Lipa'], ['Hardin Florals', 'Florist', 'Tagaytay'], ['Tugtog Band', 'Live Band & Singers', 'Silang'], ['Liwanag Lights & Sound', 'Lights & Sounds', 'Pasig'],
  ];
  const verified = `<span class="badge pd-v">${ic('badge-check', 12)}Verified</span>`;
  const card = ([name, cat, city], price = `from ${peso('vendor card price')}`) =>
    `<div class="pd-card">${photo('photo · their work', '5/4')}<div class="pd-k">${cat} · ${city}</div><b>${name}</b><div>${verified}</div><div class="pd-p">${price}</div></div>`;
  const ghostCard = `<div class="pd-card">${sk('100%', 0, 'aspect-ratio:5/4;height:auto;border-radius:var(--r-md)')}${sk(90, 10)}${sk(120, 14)}${sk(64, 16)}${sk(84, 14)}</div>`;
  const grid = (list, n = 4) => `<div class="pd-grid">${list.slice(0, n).map((s) => card(s)).join('')}</div>`;
  const search = (typed = '') => `<div class="pillin${typed ? ' pd-on' : ''}">${ic('search', 18)}${typed ? `<span class="pd-typed">${typed}</span><span class="caret"></span>` : '<span>Search suppliers or a name</span>'}<span class="sp"></span>${ib('sliders-horizontal', 'fill')}</div>`;
  const controls = (cat, countWord, typed) => `<div class="pd-ctl">${search(typed)}<div class="rowf">${sel(cat)}<span class="sp"></span>${countWord ? `<span class="q">${countWord}</span>` : ''}</div></div>`;
  const head = ({ crumb, h1, lede }) => `<div class="pd-head">${crumb ? `<div class="pk-crumb">${crumb}</div>` : ''}<h1>${h1}</h1>${lede ? `<p class="pk-lede">${lede}</p>` : ''}</div>`;
  const nCards = `${count('n', 'directory read')} service cards`;
  const catering = SHOPS.slice(0, 4);
  const catHead = head({ crumb: 'Suppliers › Wedding Catering', h1: 'Wedding Catering in Tagaytay', lede: 'Verified catering suppliers for a wedding in Tagaytay, on Setnayan.' });
  const idxHead = head({ h1: 'Filipino event suppliers by event, category and city', lede: 'Every supplier here is verified. You message them from Setnayan and pay them directly.' });
  const nearby = part({ h2: 'Also on Setnayan', body: `<div class="chips">${['Wedding Catering in Silang', 'Wedding Catering in Lipa', 'Debut Catering in Tagaytay', 'Wedding Florist in Tagaytay'].map((c) => `<span class="chip">${c}</span>`).join('')}</div>` });
  const showAll = `Show all ${count('n', 'directory read')} caterers`;

  const body = (...parts) => `<div class="pd-body">${parts.join('')}</div>`;
  const catFull = (n = 4) => pubShell({ body: body(catHead, controls('Catering', nCards), grid(catering, n)) });
  const idxFull = (n = 4) => pubShell({ body: body(idxHead, controls('All categories', nCards), grid([SHOPS[0], SHOPS[4], SHOPS[5], SHOPS[6], SHOPS[1], SHOPS[7], SHOPS[2], SHOPS[3]], n)) });
  const catEmpty = pubShell({ body: body(catHead, empty({ fact: 'No shops here yet', action: showAll, icon: 'arrow-right' }), nearby) });
  const catFail = pubShell({ body: body(catHead, controls('Catering', ''), errorState({ broke: 'Couldn’t read suppliers', kept: 'Nothing was changed.' })) });
  const catLoad = pubShell({ body: body(catHead, controls('Catering', ''), `<div class="pd-grid">${ghostCard.repeat(4)}</div>`) });
  const catEnd = pubShell({
    body: body(
      part({ h2: 'What it costs', body: `<p class="pk-plain">${slot('price summary line', '_landing.tsx · formatPhp', true)}</p><p class="q">These are the suppliers’ own published starting prices, read live.</p>` }),
      part({ h2: 'Questions people ask', body: `<div class="pk-rows">${chev('How much does a wedding catering cost in Tagaytay?')}${chev('Are these catering suppliers verified?')}${chev('Does Setnayan take a commission?')}</div>` }),
      nearby,
      `<div class="pclose"><h2>Planning a wedding?</h2>${btn('Start planning free', { rank: 'main', cls: 'web' })}</div><div class="pk-links">${btn('Are you a supplier? List your services', { rank: 'link' })}</div>`,
      pubFoot(),
    ),
  });

  // pop-ups
  const folders = ['Venue & church', 'Food & drinks', 'Photo & video', 'Your look', 'Styling & flowers', 'Program & people', 'Cards & gifts', 'Rides & more'];
  const folderSheet = sheet({ title: 'All categories', body: `<div class="pk-rows">${folders.map((f) => `<div class="mi${f === 'Food & drinks' ? ' on' : ''}"><span>${f}</span><span class="sp"></span>${count('n', 'lib/taxonomy.ts')}${ic('chevron-right', 18)}</div>`).join('')}</div>` });
  const sortSheet = sheet({ title: 'Sort', auto: true, body: `<div class="pk-rows"><div class="mi on"><span>Best matches</span><span class="sp"></span>${ic('check', 18)}</div><div class="mi"><span>New here</span></div><div class="mi"><span>In demand right now</span></div></div>` });
  const typedBody = body(controls('Catering', `${count('n', 'directory read')} named “Sampaguita”`, 'Sampaguita'), grid([SHOPS[0]], 1));
  const noResult = body(controls('Catering', '', 'Rosas'), empty({ fact: 'Nothing on Setnayan matches “Rosas” yet.', action: showAll, icon: 'arrow-right' }));

  const css = `${KIT_CSS}
.pd-body{display:flex;flex-direction:column;gap:16px}
.pd-head{display:flex;flex-direction:column;gap:6px;padding-top:4px}
.pd-head h1{font-size:28px;line-height:1.08;letter-spacing:-.02em;font-weight:700;text-wrap:balance}
.pd-ctl{display:flex;flex-direction:column;gap:12px}
.pd-ctl .pillin .ib{width:36px;height:36px}
.pd-ctl .pillin.pd-on{border-color:var(--acc);color:var(--ink)}
.pd-typed{color:var(--ink)}
.pd-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px 12px}
.pd-card{display:flex;flex-direction:column;gap:6px;min-width:0}
.pd-card b{font-size:15px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pd-k{font-size:12.5px;color:var(--ink3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:2px}
.pd-p{font-size:14px;font-weight:700}
.pd-v{display:inline-flex;align-items:center;gap:4px;color:var(--ok)}
.pd-body .empty{padding:8px 0}
@container (min-width:600px){
  .pd-grid{grid-template-columns:repeat(4,minmax(0,1fr))}
  .pd-ctl{flex-direction:row;align-items:center}
  .pd-ctl .pillin{flex:1}
}
`;

  return board({
    file: 'layout-directory.html', title: 'Directory / search results', kind: 'Layout 10 of 14', css,
    lede: 'A page whose job is to find one thing in many: a search box, one filter, a grid of cards. The public supplier directory wears it first. Articles, Help topics, Compare and the supplier Toolkit shelves follow.',
    r0: {
      exists: 'The approved signed-in Find (<code>prototypes/suppliers_simplest_2026-12-02/</code>, frames S1, S3, S13, E2, E3, D1): search box with sort inside, category as a filter, a service-card grid, a ghost grid, “Couldn’t read suppliers”. Shipped: <code>app/(shell)/suppliers/_landing.tsx</code>, the shared service card, <code>lib/ranking-lenses.ts</code>.',
      missing: 'A signed-out version. Today /suppliers shows two paragraphs and no cards. Ruling E3 (6 Dec) says it shows real verified shops’ cards. No drawing has the counted exit or the K5 widths.',
      delta: 'The same grid, signed out. “Add to list” leaves, because there is no event yet. The whole card is the door to the shop. The no-results and empty states get one counted exit.',
    },
    proposed:
      section('States at 390', `${LIGHT} Drawn on a category page. The head and the search stay in every state.`,
        states4({ full: catFull(), empty: catEmpty, failed: catFail, loading: catLoad }, {
          h: 850, note: {
            full: 'Search box, sort inside it · PickMenu. Category · Sheet. Each card is one press to the shop. Price: the shop’s own card price.',
            empty: 'EmptyState · the fact and one counted exit. The count is read. Never sample cards.',
            failed: 'ErrorState · what broke, what is kept, Try again. Never an empty grid.',
            loading: 'Ghost grid · Sheen 1400. The head and the controls are known, so they show.',
          },
        })) +
      section('The two examples', '/suppliers lists every verified shop. A category page narrows it and adds what a search engine needs under the grid: what it costs, questions, nearby pages, and the close with the page’s one terracotta button.',
        strip(
          pf({ h: 850, title: '/suppliers', note: 'Ruling E3 · real verified shops’ cards. The shipped h1 is kept for search engines.' }, idxFull()),
          pf({ h: 850, title: '/suppliers/[event]/[category]', note: 'Breadcrumb, the generated h1 and intro, then the same grid.' }, catFull()),
          pf({ h: 930, title: 'The same page, under the grid', note: 'Price line read with <code>formatPhp</code>. Questions open in place · Unfold. The one terracotta button is here.' }, catEnd),
        )) +
      section('Every screen size (K5)', `${LIGHT} Two cards across on a phone, four from 600 px. The column stays 720 px wide. The search and the category sit on one row from 600 px.`,
        sizes4((s) => (s === 'p320' ? catFull(4) : idxFull(8)), { p320: 800, fold: 710, t1024: 740 }, { p320: 'Two across still fits at 320.', fold: 'Foldable open · four across. A card is never split by the fold.', t1024: 'Top bar shows its links.', d1280: '720 px column, four across.' })) +
      section('What opens on top', 'The category list and the sort are the house Sheet on the one backdrop. A pick applies at once, so neither has a button. Search is typed, so it has a keyboard frame.',
        strip(
          pf({ h: 850, title: 'Category', note: 'Sheet · Stack · Move 320 Spring. Eight folders, as approved. Counts are read.' }, pubShell({ body: body(catHead, controls('Catering', nCards), grid(catering)), overlay: folderSheet })),
          pf({ size: 'fold', h: 760, title: 'Category · foldable open', note: 'From 700 px the Sheet is a right-hand drawer.' }, pubShell({ body: body(idxHead, controls('All categories', nCards), grid(SHOPS, 8)), overlay: folderSheet })),
          pf({ h: 850, title: 'Sort', note: 'PickMenu · a sheet on a phone. Choices from <code>lib/ranking-lenses.ts</code>. One is ticked.' }, pubShell({ body: body(catHead, controls('Catering', nCards), grid(catering)), overlay: sortSheet })),
          pf({ h: 850, title: 'Search · keyboard up', note: 'The grid answers as they type. The count line says what matched.' }, pubShell({ body: typedBody, sticky: keyboard })),
          pf({ h: 850, title: 'No results', note: 'One line and one counted exit. The exit clears the search.' }, pubShell({ body: noResult })),
        )),
    now: `<div class="now">${nowShot('now-suppliers.jpg', '/suppliers today · 375 light. No cards, no search, no filter.')}</div>
      <div class="notes"><h3>What the audit found</h3><ul>
      <li>/suppliers shows no suppliers, no search and no filters. It shows two paragraphs that say none has published, while verified shops are live.</li>
      <li>The category and city pages repeat the same text. No EmptyState, no counted exit, underlined links only.</li>
      <li>On desktop the page is blank below the text.</li>
      <li>The loading file draws nothing.</li>
      <li>The working results list lives on Discover, a view of Home with no URL of its own. Its category sheet is a hand-rolled modal.</li></ul></div>`,
    notes: `<h3>Screens this layout covers</h3>${urlTable([
      ['Public', 8, ['/suppliers', '/suppliers/[event]/[category]', '/suppliers/[event]/[category]/[city]', '/articles', '/help', '/help/topics', '/help/topics/[key]', '/explore/compare']],
      ['Host', 2, ['/dashboard/[eventId]/vendors/categories', '/dashboard/search']],
      ['Supplier', 2, ['/vendor-dashboard/shop/store', '/vendor-dashboard/shop/store/[shelf]']],
      ['Admin', 1, ['/admin/help/guides']],
    ])}
      <p>The five signed-in screens wear their own shell and its dark glow. Only the grid, the controls and the states come from this board.</p>
      <h3>Rules this board follows</h3><ul>
      <li>Ruling E3 (6 Dec): /suppliers shows real verified shops’ cards.</li>
      <li>The approved Find: search box with sort inside, category as a filter, a grid of service cards.</li>
      <li>The card: the whole card is the door. That is what the approved Find does, where a press opens the card. Its “Add to list” button needs an event, so it is not here.</li>
      <li>K1: no filled button on the first screen. The page’s one terracotta button is in the close. In the empty state it is the counted exit.</li>
      <li>Badges are words. No badge numbers, no rating numbers typed. Every price and count is read.</li>
      <li>K3: both pop-ups use the one backdrop. K5: 2 across, then 4, in a 720 px column.</li></ul>
      <h3>What it removes</h3><ul>
      <li>The two paragraphs that stand in for results, and the underlined text links as the only actions.</li>
      <li>The hand-rolled category modal on Discover, for the shared Sheet.</li>
      <li>The link that says “marketplace”. The word is not in the brand word table.</li></ul>
      <h3>Open questions for the owner</h3><ul>
      <li><b>Search: box or icon?</b> The approved Find draws an open search box. The house rule says search is an icon until tapped, and the audit asks for the icon. This board draws the approved box.</li>
      <li><b>Card: door or button?</b> This board makes the whole card the door. An earlier note asked for one “Inquire” per card. Which one?</li>
      <li><b>Where a card lands.</b> Drawn: the shop page with that service card open. The approved Find opens the service card alone. Confirm for signed-out visitors.</li>
      <li><b>Two panes.</b> K5 asks for list and detail side by side on a foldable and a tablet. A shop has its own address, so this board keeps one column. Confirm.</li>
      <li><b>Sort when signed out.</b> “Nearest to your venue” and “Fits your budget” need an event. Drawn: they are not listed.</li>
      <li><b>The h1.</b> The shipped index title is nine words. It is kept for search engines. Shorten it?</li>
      <li><b>Empty words.</b> “No shops here yet” comes from this brief, not the corpus. Confirm the words.</li>
      <li><b>Which pages really fit.</b> Articles, Help and Compare are mapped here but were not drawn. Each needs a check before a builder starts.</li></ul>`,
  });
}

// ═════════════════════════ 12 · Public shop page ═════════════════════════
function publicShop() {
  const SHOP = 'Sampaguita Table';
  const shopShell = ({ body, sticky, overlay = '' }) =>
    `<div class="col"><div class="pbar">${ib('chevron-left')}<span class="wm">SETNAYAN</span><span class="sp"></span>${ib('share-2')}</div><div class="pscroll">${body}</div>${sticky ? `<div class="psticky">${sticky}</div>` : ''}</div>${overlay}`;
  const inquire = (o = {}) => btn('Inquire', { rank: 'main', cls: `web ${o.cls || ''}`, icon: 'send' });
  const bar = ({ top = false, off = false } = {}) => `<div class="pp-bar">${top ? ib('arrow-up', 'fill') : ''}${inquire({ cls: off ? 'off' : '' })}</div>`;
  const verified = `<span class="badge pp-v">${ic('badge-check', 12)}Verified</span>`;
  const tabs = (list, on) => `<div class="pp-tabs">${list.map((t) => `<span class="${t === on ? 'on' : ''}">${t}</span>`).join('')}</div>`;
  const VT = ['About', 'Services', 'Portfolio', 'Reviews'];
  const UT = ['Services', 'Portfolio', 'About', 'Reviews', 'Where'];

  const hero = pubHero({ kick: 'Catering · Tagaytay', h1: SHOP, sub: 'Filipino feasts, plated or family-style', photo: 'cover photo · the shop’s own', short: true });
  const call = ({ buttons = true } = {}) =>
    `<div class="card pad pp-call"><div class="rowf"><span class="av">ST</span><div class="pp-id"><b>${SHOP}</b><span class="q">In business since 2019 · On Setnayan since Oct 2026</span></div></div><div class="rowf pp-badges">${verified}<span class="badge">New to Setnayan</span></div>${buttons ? `<div class="eq">${btn('Add to your event', { icon: 'plus' })}${btn('Check a date', { icon: 'calendar', rank: 'line' })}</div>` : ''}</div>`;
  const place = `<div class="rowf pp-place">${ic('map-pin', 18)}<span>Tagaytay</span><span class="sp"></span>${btn('Get directions', { icon: 'navigation', rank: 'line' })}</div>`;
  const top = `${hero}${call()}${place}`;

  const about = part({ h2: 'About', body: `<p class="pk-plain">Two of us cook, four of us serve.</p><p class="q">${ic('message-circle', 16)}Ask them anything. The chat stays with your event.</p><div class="chips">${['Catering', 'Cakes & desserts', 'Mobile bar'].map((c) => `<span class="chip">${c}</span>`).join('')}</div>` });
  const service = (name, incl, { price = `from ${peso('vendor card price')} per head`, quote = true } = {}) =>
    `<div class="card pp-svc">${photo('photo · this service', '16/7')}<div class="pp-svc-b"><b>${name}</b><div class="pp-price">${price}</div><span class="q">${incl}</span><div class="rowf">${quote ? btn('Add to quote', { icon: 'plus' }) : ''}<span class="sp"></span>${btn('View details', { rank: 'link' })}</div></div></div>`;
  const services = (cards, line = `Starting prices set by ${SHOP}. Final quotes happen in chat.`) => part({ h2: 'Services & pricing', lede: '', body: `<p class="q">${line}</p>${cards}` });
  const plated = service('Plated dinner', '3-course menu · service staff · tableware');
  const mid = `${tabs(VT, 'About')}${about}${services(plated)}`;

  const tile = (n) => `<div><div class="ph photo" style="aspect-ratio:4/3"><span class="pl">photo</span></div><b>${n}</b><span class="q">${count('n', 'portfolio read')} photos</span></div>`;
  const review = (who, words) => `<div class="plan"><div class="t"><span>${who}</span><b class="pp-rev">${words}</b></div></div>`;
  const reviews = (ratingBlock) => part({
    h2: 'Reviews',
    body: `${ratingBlock}<div class="lab">From the hosts</div><div class="pk-rows">${review('Verified couple · Wedding · Mar 2026', 'The kare-kare got asked about all night.')}${review('Verified couple · Debut · Jan 2026', 'The dessert bar was the photo spot of the night.')}</div>`,
  });
  const rating = `<div class="rowf pp-rate"><span class="hero-n num">${slot('rating', 'reviews read', true)}</span><span class="q">from ${count('n', 'reviews read')} reviews</span></div>`;
  const end = `${tabs(VT, 'Portfolio')}${part({ h2: 'Portfolio', body: `<div class="lab">Photos by service</div><div class="g2 pp-tiles">${tile('Plated dinner')}${tile('Dessert bar')}</div>` })}${reviews(rating)}<div class="pk-links">${btn('Report this shop', { rank: 'link' })}</div>${pubFoot()}`;

  // states
  const stEmpty = shopShell({
    body: `${tabs(VT, 'Services')}${part({ h2: 'Services & pricing', body: `<p class="pk-plain">No service cards yet.</p>` })}${part({ h2: 'Portfolio', body: `<p class="pk-plain">No photos yet.</p>` })}${part({ h2: 'Reviews', body: `<p class="pk-plain">No reviews yet.</p>` })}`,
    sticky: bar({ top: true }),
  });
  const stFail = shopShell({ body: errorState({ broke: 'Couldn’t open this shop', kept: 'Nothing about the shop has changed.' }) });
  const stLoad = shopShell({
    body: `<div class="ph" style="aspect-ratio:358/330;border-radius:var(--r-lg)"></div><div class="card pad pp-call"><div class="rowf">${sk(32, 32, 'border-radius:var(--r-full)')}<div class="pp-id" style="gap:8px">${sk(150, 15)}${sk(210, 11)}</div></div><div class="rowf">${sk(70, 20)}${sk(110, 20)}</div><div class="eq">${sk('100%', 40, 'border-radius:var(--r-full)')}${sk('100%', 40, 'border-radius:var(--r-full)')}</div></div><div class="rowf pp-place">${sk(120, 14)}<span class="sp"></span>${sk(130, 40, 'border-radius:var(--r-full)')}</div>`,
    sticky: bar({ off: true }),
  });
  const priceFail = shopShell({ body: `${tabs(VT, 'Services')}${services(service('Plated dinner', '3-course menu · service staff · tableware', { price: readFailed() }))}`, sticky: bar({ top: true }) });

  // not yet verified
  const notice = (open) => `<div class="pp-notice">${ic('shield-alert', 20)}<b>This shop is not yet verified by Setnayan</b>${info}</div>${open ? `<div class="pk-note">Setnayan has not checked this shop’s documents yet, so it has no Verified badge. You can message and book them here. Verified shops show the badge beside their name.</div>` : ''}`;
  const unvHead = `<div class="pp-unv"><h1>${slot('shop name', 'still open: the real name, or “A caterer in Tagaytay”', true)}</h1><span class="q">Catering · Tagaytay · On Setnayan since Oct 2026</span>${btn('Add to your event', { icon: 'plus' })}</div>`;
  const unvTop = shopShell({
    body: `${notice(false)}${unvHead}${tabs(UT, 'Services')}${services(`${service('Plated dinner', '3-course menu · service staff · tableware')}<p class="q">${count('n', 'lib/findable-shop.ts')} more open once verified.</p>`, 'Starting prices set by this shop. Final quotes happen in chat.')}`,
    sticky: bar(),
  });
  const unvInfo = shopShell({
    body: `${notice(true)}${unvHead}${tabs(UT, 'Where')}${part({ h2: 'Where', body: `<p class="q">Tagaytay · distance search opens once verified</p>${photo('map · pin only', '16/9')}<div class="rowf">${btn('Get directions', { icon: 'navigation', rank: 'line' })}</div>` })}`,
    sticky: bar({ top: true }),
  });
  const pausedLine = `<div class="pp-notice">${ic('circle-alert', 20)}<b>This shop is paused</b></div>`;
  const paused = shopShell({ body: `${pausedLine}${hero}${call({ buttons: false })}<div class="rowf pp-place">${ic('map-pin', 18)}<span>Tagaytay</span></div>` });
  const pausedSvc = shopShell({ body: `${tabs(VT, 'Services')}${services(service('Plated dinner', '3-course menu · service staff · tableware', { quote: false }))}` });

  // pop-ups
  const detailSheet = sheet({
    title: 'Plated dinner',
    body: `${photo('photos · this service', '16/9')}<div class="pp-price">from ${peso('vendor card price')} per head</div><span class="q">3-course menu · service staff · tableware</span><span class="q">A starting price set by the shop. The final quote happens in chat.</span><div class="lab">From couples</div><p class="pk-plain">The kare-kare got asked about all night.</p>`,
    footer: btn('Choose this service', { rank: 'main', cls: 'cta', icon: 'check' }),
  });
  const sw = (name, on) => `<div class="frow"><span class="l">${name}</span><span class="sw2${on ? ' on' : ''}"></span></div>`;
  const step1 = sheet({ title: 'Which services?', auto: true, body: `<span class="q">1 of 3 · ${SHOP} · pick one or more</span><div class="card rows">${sw('Plated dinner', true)}${sw('Dessert bar', false)}${sw('Mobile bar', false)}</div>`, footer: btn('Continue', { rank: 'main', cls: 'cta', after: 'arrow-right' }) });
  const step2 = sheet({ title: 'For which event?', auto: true, body: `<span class="q">2 of 3 · ${SHOP} · Plated dinner</span><p class="pk-plain">Sign in to pick your event. Your picks are kept.</p>`, footer: `${btn('Sign in', { rank: 'main', cls: 'cta' })}${btn('Back', { rank: 'link', icon: 'chevron-left' })}` });
  const step3 = `<div class="ov"><div class="bd"></div><div class="sheet auto"><div class="grab"></div><div class="sh-h"><h2>Anything to add?</h2>${ib('x')}</div><div class="sh-b"><span class="q">3 of 3 · optional</span><div class="inp focus"><span>Our date is 14 Feb</span><span class="caret"></span></div></div><div class="sh-f">${btn('Send inquiry', { rank: 'main', cls: 'cta', icon: 'send' })}${btn('Back', { rank: 'link', icon: 'chevron-left' })}</div>${keyboard}</div></div>`;
  const sent = sheet({ title: 'Sent ✓', auto: true, body: `<p class="pk-plain">They’re on your event’s Suppliers now.</p>`, footer: `${btn('Open the chat', { rank: 'main', cls: 'cta', icon: 'message-circle' })}<div class="eq">${btn('Done', { icon: 'check' })}${btn('Undo', { icon: 'undo-2', rank: 'line' })}</div>` });
  const midShell = (overlay) => shopShell({ body: mid, sticky: bar({ top: true }), overlay });

  const css = `${KIT_CSS}
.pp-bar{display:flex;gap:8px;align-items:center;justify-content:center}
.pp-bar .ib{width:48px;height:48px}
.pp-v{display:inline-flex;align-items:center;gap:4px;color:var(--ok)}
.pp-call{display:flex;flex-direction:column;gap:12px}
.pp-id{display:flex;flex-direction:column;min-width:0;flex:1}
.pp-id b{font-size:17px;font-weight:700}
.pp-badges{flex-wrap:wrap}
.pp-place{font-size:15px;color:var(--ink2)}
.pp-place svg{color:var(--ink3)}
.pp-tabs{display:flex;gap:20px;border-bottom:1px solid var(--line);font-size:14px;font-weight:500;color:var(--ink3);overflow:hidden}
.pp-tabs span{min-height:44px;display:inline-flex;align-items:center;white-space:nowrap;border-bottom:2px solid transparent}
.pp-tabs .on{color:var(--ink);font-weight:700;border-bottom-color:var(--ink)}
.pp-svc{overflow:hidden}
.pp-svc .ph{border-radius:0}
.pp-svc-b{display:flex;flex-direction:column;gap:6px;padding:14px}
.pp-svc-b b{font-size:16px;font-weight:700}
.pp-price{font-size:15px;font-weight:700}
.pk-part p.q,.sh-b .q{display:flex;gap:8px;align-items:flex-start}
.pk-part p.q svg{margin-top:1px}
.pp-tiles b{display:block;font-size:14px;font-weight:600;margin-top:8px}
.pp-rate{align-items:baseline;gap:12px}
.pp-rev{font-weight:500!important;font-size:15px}
.plan .t span+.pp-rev{margin-top:4px}
.pp-notice{display:flex;gap:10px;align-items:center;background:var(--tile);border-radius:var(--r-md);padding:8px 8px 8px 14px;min-height:52px;font-size:14px}
.pp-notice b{flex:1;font-weight:600}
.pp-notice svg{color:var(--warn)}
.pp-notice .pk-i{width:28px;height:28px;margin:0 8px 0 0}
.pp-unv{display:flex;flex-direction:column;gap:8px;align-items:flex-start}
.pp-unv h1{font-size:28px;line-height:1.08;font-weight:700}
.pub .pscroll>.err{margin-top:8px}
@container (max-width:599px){.pp-bar .btn.web{flex:1;width:auto}}
@container (max-width:340px){.pp-call .eq{grid-auto-flow:row}}
@container (min-width:600px){
  .pp-call{display:grid;grid-template-columns:1fr auto;align-items:center}
  .pp-call .eq{grid-column:1/-1;justify-content:start;grid-auto-columns:max-content}
  .pp-tiles{grid-template-columns:repeat(4,1fr)}
}
`;

  return board({
    file: 'layout-public-shop.html', title: 'Public shop page', kind: 'Layout 12 of 14', css,
    lede: 'One shop’s own page on the public website: cover, calling card, four sections, and one button to inquire. Every supplier’s address wears it. A person’s public page and a supplier’s story page follow the same frame.',
    r0: {
      exists: 'The approved public pages (<code>prototypes/public_pages_three_2026-11-13/</code>, “Yes, one main button”), the approved verified and not-yet-verified design (<code>shop_website_two_looks_2026-11-15/site.html</code>), the 1 Dec rank fix (<code>walkthrough5_two_drawings_2026-12-01.html</code> § 2b) and shop v10 (<code>spaces_final_screens_2026-11-19.html</code> with its decisions file). Shipped: <code>app/v/[slug]/page.tsx</code>, <code>inquire-sheet.tsx</code>, <code>not-yet-verified-notice.tsx</code>.',
      missing: 'One current frame. The page is spread over five drawings with three looks. None shows the four states, the K5 widths, the service details as the house Sheet, or the inquiry one question at a time.',
      delta: 'Merged, not redesigned. Inquire is the page’s one filled button and sits in a bottom bar, so it covers nothing. Get directions, Check a date and Add to your event are quiet. The ⓘ on “not yet verified” loses its fee sentence.',
    },
    proposed:
      section('States at 390', `${LIGHT} A paused shop and a price that could not be read are in the next rows.`,
        states4({ full: shopShell({ body: top, sticky: bar() }), empty: stEmpty, failed: stFail, loading: stLoad }, {
          note: {
            full: 'Cover · calling card · place. Inquire is the one filled button, in the bar at the thumb. Badges are words.',
            empty: 'A new shop. Each section states its fact in one line. Never sample reviews. Inquire stays the one action.',
            failed: 'ErrorState with the shipped words. Never the not-found page. No Inquire bar, so Try again is the one button.',
            loading: 'Ghost mirrors the cover and the card · Sheen 1400. Inquire shows, not yet pressable.',
          },
        })) +
      section('/v/[slug] · a verified shop, top to close', 'Three pieces of one scroll. The section tabs stick under the top bar. “Top” sits in the bar beside Inquire, so nothing floats over the page.',
        strip(
          pf({ title: 'Top', note: 'Shorter cover (358/330) so the calling card shows. Share is one icon in the top bar.' }, shopShell({ body: top, sticky: bar() })),
          pf({ h: 860, title: 'Middle · About and Services', note: 'Each service card: Add to quote is neutral, View details is a link. The card opens the details Sheet.' }, shopShell({ body: mid, sticky: bar({ top: true }) })),
          pf({ h: 930, title: 'Close · Portfolio and Reviews', note: 'One rating, read. Photo counts are read. Report is a link.' }, shopShell({ body: end, sticky: bar({ top: true }) })),
        )) +
      section('Not yet verified, paused, and one unread price', 'The same page with less on it. A shop that is not verified has no cover, no Check a date and a “Where” section. Its ⓘ never mentions the booking fee.',
        strip(
          pf({ h: 860, title: 'Not yet verified', note: 'Live notice, no close. Tabs in the shipped order. Inquire is still the one filled button.' }, unvTop),
          pf({ h: 860, title: 'Not yet verified · ⓘ open', note: 'The note opens in place. The fee sentence is gone. Get directions is quiet.' }, unvInfo),
          pf({ h: 700, title: 'Paused', note: 'One clear line on top. No Inquire bar, no Add to your event, no Check a date.' }, paused),
          pf({ h: 660, title: 'Paused · services', note: 'The card stays to read. Add to quote is gone.' }, pausedSvc),
          pf({ h: 660, title: 'One price could not be read', note: 'ReadFailed in place of the amount. The rest of the card stands.' }, priceFail),
        )) +
      section('Every screen size (K5)', `${LIGHT} Wider than a phone the page keeps one 720 px column. The cover turns 16:7 and the calling card becomes one row. From 700 px a sheet is a right-hand drawer.`,
        sizes4((s) => shopShell({ body: s === 'p320' ? `${hero}${call()}` : s === 'fold' ? top : `${top}${tabs(VT, 'About')}${about}`, sticky: bar() }), { p320: 740, fold: 700, t1024: 900, d1280: 900 }, { p320: 'The two quiet buttons stack.', fold: 'Foldable open · one column.', t1024: 'Inquire keeps its own width, centred.', d1280: '720 px column.' })) +
      section('Service details · the house Sheet', 'Today this is a hand-made full-screen layer and the page scrolls behind it. Here it is the shared Sheet: it opens at half on a phone, the page behind is locked, and a tap outside closes it.',
        strip(
          pf({ h: 860, title: 'View details', note: 'Sheet · Move 320 Spring · dim and 6 px blur. Its one button: Choose this service.' }, midShell(detailSheet)),
          pf({ size: 'fold', h: 700, title: 'View details · foldable open', note: 'Right-hand drawer. The page stays in view beside it.' }, shopShell({ body: top, sticky: bar(), overlay: detailSheet })),
          pf({ size: 't1024', h: 900, title: 'View details · 1024', note: 'The same drawer.' }, shopShell({ body: `${top}${tabs(VT, 'About')}${about}`, sticky: bar(), overlay: detailSheet })),
        )) +
      section('Inquire · one question at a time (K4)', 'The shipped sheet asks the event and the message together. Here each step asks one thing. The button names what happens next. Back keeps the picks.',
        strip(
          pf({ h: 860, title: 'Which services?', note: 'Switch rows. “Continue” replaces “Next”.' }, midShell(step1)),
          pf({ h: 860, title: 'For which event? · signed out', note: 'Signed in: a PickMenu of your events, or Start a new event.' }, midShell(step2)),
          pf({ h: 860, title: 'Anything to add? · keyboard up', note: 'One field. The button stays above the keyboard.' }, midShell(step3)),
          pf({ h: 860, title: 'Sent', note: 'A clear result. One main button. Done is neutral. Undo is quiet.' }, midShell(sent)),
        )),
    now: `<div class="now">${nowShot('now-shop-top.jpg', 'A verified shop today · 375 light. The floating Inquire covers the calling card.')}${nowShot('now-shop-mid.jpg', 'The same page lower down · Inquire and Top float over the text and the service card.')}</div>
      <div class="notes"><h3>What the audit found</h3><ul>
      <li>The floating “Inquire” covers body text and a service card’s button.</li>
      <li>Seven or more actions come before the services: Inquire, Add to your event, Check a date, Share, Directions, the map, All photos.</li>
      <li>The ⓘ on “not yet verified” tells couples that Setnayan’s booking fee applies. The brand rules never show that fee to hosts or guests (<code>lib/findable-shop.ts</code>).</li>
      <li>A paused shop shows one small grey line while the page still sells.</li>
      <li>“Check a date” dims without a blur and the page behind scrolls. The service details layer is hand-made.</li>
      <li>The shop name is set in a serif italic face. Part H says the build uses Hanken.</li>
      <li>There is no loading file for the shop page.</li></ul></div>`,
    notes: `<h3>Screens this layout covers</h3>${urlTable([['Public', 6, ['/v/[slug]', '/v/[slug]/cached', '/v/[slug]/story/[eventSlug]', '/u/[userSlug]', '/u/[userSlug]/c/[chapterId]', '/vendor/fit/[ref]']]])}
      <p><code>/v/[slug]/dates</code> forwards to the shop with the date sheet open. It is not drawn. The approved Check a date sheet (14 Nov, v7) is kept as it is.</p>
      <h3>Rules this board follows</h3><ul>
      <li>K1 and the 13 Nov ruling “Yes, one main button”: Inquire is the only filled button on the page.</li>
      <li>The 1 Dec fix (walkthrough 5 § 2b): Get directions is quiet, and Top is off the tab strip.</li>
      <li>The 15 Nov ruling: verified shows Check a date, not-yet-verified does not.</li>
      <li>K3 and the house Sheet for service details and the inquiry. K4 for the inquiry.</li>
      <li>Brand claim 2: the booking fee is never shown to hosts or guests. Claim 4: badges are words, with no badge numbers.</li>
      <li>Every price, rating and count is read. A price that fails says “Couldn’t read”.</li></ul>
      <h3>What it removes</h3><ul>
      <li>The fee sentence in the “not yet verified” ⓘ.</li>
      <li>The floating Inquire pill and the floating Top chip. Both move into one bottom bar.</li>
      <li>The second Inquire in the calling card, and the Share button there. Share is the icon in the top bar.</li>
      <li>The hand-made service details layer, for the shared Sheet.</li>
      <li>The serif italic shop name, for Hanken.</li>
      <li>“Sample review” rows on an empty shop. An empty section states its fact in one line.</li></ul>
      <h3>Open questions for the owner</h3><ul>
      <li><b>Bar or pill.</b> The 1 Dec drawing keeps Inquire as a floating pill. The audit says the pill covers content. This board puts it in a bottom bar. Confirm.</li>
      <li><b>Service details: Sheet or Unfold.</b> The motion standard opens a service row in place (Unfold). The audit asks for the Sheet. This board draws the Sheet.</li>
      <li><b>The inquiry’s steps.</b> K4 says optional questions come after the result. The message is optional. Drawn as step 3 before sending. Move it after “Sent”?</li>
      <li><b>The unverified shop’s name.</b> Still open since 15 Nov: the real name, or “A caterer in Tagaytay”. Drawn as a slot.</li>
      <li><b>Desktop.</b> The 13 Nov drawing pins the calling card in a second column on desktop. Part H keeps one 720 px column. This board draws Part H.</li>
      <li><b>Fewer actions on top.</b> The audit suggests a ⋯ menu. The 1 Dec drawing keeps quiet buttons. Drawn: quiet buttons, with Share moved to the top bar.</li>
      <li><b>“All photos” on the cover.</b> Not drawn. Portfolio holds the photos. Keep the chip?</li>
      <li><b>Shop v10.</b> The file named as v10 draws the supplier’s own Shop tab and Spaces, not this public page. Its one rule for this page is kept in mind: couples see hall names and room types, never a table or room number.</li>
      <li><b>Empty words.</b> “No service cards yet.”, “No photos yet.” and “No reviews yet.” are not in the corpus. Confirm the words.</li>
      <li><b>The review rubric and the “Coming soon” tag</b> on today’s page are not drawn. The tag needs a check against brand claim 9.</li></ul>`,
  });
}

export const LAYOUTS_D = [publicStory, directory, publicShop];
