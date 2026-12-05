// B · layouts 4, 5, 6 and 14: join / accept card · step-by-step setup · maker / full-screen tool · pricing.
import fs from 'node:fs';
import { board, frame, strip, section, btn, ib, sel, st, row, rows, sk, sheet, rise, toast, empty, errorState, readFailed, slot, peso, count, ic, statesRows, sizesRows, pubShell, pubHero, pubFoot } from './lib.mjs';

// ───────── shared by the four boards ─────────
const read = (rel) => { try { return fs.readFileSync(new URL(rel, import.meta.url)); } catch { return null; } };
const MAP = (() => { const b = read('../layout-map.json'); try { return b ? JSON.parse(b.toString('utf8')) : { layouts: {} }; } catch { return { layouts: {} }; } })();
/** Today's shots (audit branches, 6 Dec), shrunk to 360 px. */
const nowShots = (items) => `<div class="now">${items.map(([f, cap]) => { const b = read(`../shots/layouts-b/now/${f}.jpg`); return b ? `<figure><img alt="" src="data:image/jpeg;base64,${b.toString('base64')}"><figcaption class="cap">${cap}</figcaption></figure>` : ''; }).join('')}</div>`;
const AREA = { supplier: 'Supplier', host: 'Host', guest: 'Guest', public: 'Public', admin: 'Admin', team: 'Team' };
/** "Screens this layout covers", from layout-map.json. */
function covers(key) {
  const list = (MAP.layouts && MAP.layouts[key]) || [];
  const by = {};
  for (const { url, area } of list) (by[area] ||= []).push(url);
  const order = [...['supplier', 'host', 'guest', 'public', 'admin', 'team'].filter((a) => by[a]), ...Object.keys(by).filter((a) => !AREA[a])];
  return `<h3>Screens this layout covers</h3><p>${list.length} screens: ${order.map((a) => `${AREA[a] || a} ${by[a].length}`).join(' · ')}.</p><div class="tw"><table class="map"><tr><th>Area</th><th>Screens</th></tr>${order.map((a) => `<tr><td>${AREA[a] || a} · ${by[a].length}</td><td>${by[a].map((u) => `<code>${u}</code>`).join(' · ')}</td></tr>`).join('')}</table></div>`;
}
const li = (...xs) => `<ul>${xs.map((x) => `<li>${x}</li>`).join('')}</ul>`;
const opt = (word, on = false, lead = '') => `<div class="opt${on ? ' on' : ''}">${lead}<span>${word}</span><span class="sp"></span>${on ? ic('check', 18) : ''}</div>`;
const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
const notYet = '<span class="q">Not yet</span>';
const field = (label, inner, line = '') => `<div class="col-g" style="gap:6px"><div class="lab">${label}</div>${inner}${line ? `<p class="q">${line}</p>` : ''}</div>`;
const typing = (word = '') => `<div class="inp focus">${word}<span class="caret"${word ? ' style="margin-left:-6px"' : ''}></span></div>`;
const bad = (word) => `<div class="rowf" style="color:var(--danger);font-weight:600;font-size:14px;align-items:flex-start">${ic('circle-alert', 16)}<span>${word}</span></div>`;

/** The phone keyboard, drawn as blocks: it takes about half the screen (HOUSE_TEMPLATES T7). */
const KB = `<div class="lb-kb" aria-hidden="true">${[10, 9, 7].map((n) => `<div>${'<i></i>'.repeat(n)}</div>`).join('')}<div><i class="w"></i></div></div>`;
const KB_CSS = `
.lb-kb{position:relative;flex:none;padding:8px 4px 18px;background:var(--wash);border-top:1px solid var(--line);display:flex;flex-direction:column;gap:7px}
.lb-kb>div{display:flex;gap:5px;justify-content:center}
.lb-kb i{display:block;height:38px;flex:0 1 32px;border-radius:var(--r-xs);background:var(--card)}
.lb-kb i.w{flex:0 1 190px}`;

/**
 * The K4 step frame, on the kit's rise() (RiseScreen · Stack): head (✕ on step 1, ‹ after) · progress · "n of m"
 * · ONE question · ONE answer · the main button at the thumb. From 600 px the answers so far sit in a left pane,
 * so nothing sits across a fold. Boards 5 and 14 share it.
 */
const SS_CSS = `${KB_CSS}
.ss-panes{flex:1;min-height:0;display:flex;margin:0 -16px}
.ss-side{flex:0 0 50%;min-width:0;padding:20px 24px;border-right:1px solid var(--line);display:flex;flex-direction:column;gap:8px}
.ss-col{flex:1;min-width:0;display:flex;flex-direction:column;padding:0 16px}
.ss-col>.prog{flex:none;margin-top:12px}
.ss-step{padding:12px 4px 0}
.ss-step p{font-size:15px}
.ss-step p.q{font-size:13px}
.ss-opts{display:flex;flex-direction:column;gap:8px}
.ss-cta{padding:8px 4px 12px;align-items:stretch}
.ss-kbw{margin:0 -16px}
.ss-res{justify-content:center;padding-bottom:20px}
.ss-tick{display:flex;align-items:center;gap:10px;font-size:14px;color:var(--ink2);min-height:44px}
.ss-tick svg{color:var(--ink)}
@container (min-width:600px){.ss-col{padding:0 24px}.ss-step,.ss-cta{max-width:520px;width:100%}.ss-kbw{margin:0 -24px}.ss-cta .btn.web,.pub .ss-cta .btn.link{align-self:flex-start}}
@container (min-width:1000px){.ss-side{flex:0 0 400px;padding:24px 32px}.ss-col{padding:0 40px}.ss-cta .btn.cta,.ss-cta .btn.web{width:auto;min-width:260px;align-self:flex-start}.ss-cta .btn.link{align-self:flex-start}}`;
function stepScreen({ head, c = '', pct = 0, back = false, pre = '', q = '', a = '', main = '', under = '', side = '', kb = false, t = '', res = false }) {
  const body = `<div class="ss-panes">${side ? `<aside class="ss-side only-wide">${side}</aside>` : ''}<div class="ss-col"><div class="prog"><i style="width:${pct}%"></i></div><div class="step ss-step${res ? ' ss-res' : ''}">${c ? `<div class="of num">${c}</div>` : ''}${pre}${q ? `<h2>${q}</h2>` : ''}${a}</div>${main || under ? `<div class="cta-bar ss-cta">${main}${under}</div>` : ''}${kb ? `<div class="ss-kbw">${KB}</div>` : ''}</div></div>${t}`;
  return rise({ title: head, back, body });
}
const sideKv = (title, pairs) => `<div class="lab">${title}</div><div>${pairs.map(([k, v]) => kv(k, v)).join('')}</div>`;

// ───────────────────────── Layout 4 · Join / accept card ─────────────────────────
function joinAccept() {
  const css = `${KB_CSS}
  .jb{flex-direction:row}
  .jb-side{flex:1;min-width:0;border-radius:0}
  .jb-main{flex:1;min-width:0;display:flex;flex-direction:column}
  .jb-bar{height:56px;flex:none;display:flex;align-items:center;gap:8px;padding:0 12px 0 16px}
  .jb-bar .wm{font-weight:800;letter-spacing:.15em;font-size:15px}
  .jb-scene{flex:1;min-height:0;margin:0 16px}
  .jb-page{flex:none;display:flex;flex-direction:column;align-items:center;padding:12px 16px 20px}
  .jb-card{width:100%;max-width:400px;background:var(--glow),var(--card);border:1px solid var(--line);border-radius:var(--r-lg);overflow:hidden;display:flex;flex-direction:column}
  .jb-head{padding:22px 20px 16px;display:flex;flex-direction:column;gap:8px}
  .jb-head h2{font-size:22px;font-weight:700;letter-spacing:-.015em;line-height:1.15;text-wrap:balance}
  .jb-body{padding:0 20px 20px;display:flex;flex-direction:column;gap:14px}
  .jb-body .row{padding:0;min-height:44px}
  .jb-body p{font-size:14px;color:var(--ink2)}
  .jb-act{display:flex;flex-direction:column;gap:4px;align-items:stretch;margin-top:2px}
  .jb-page .err{width:100%;max-width:400px;border-radius:var(--r-lg)}
  @container (min-width:600px){.jb-page{flex:1;min-height:0;justify-content:center;padding:8px 16px 24px}}`;

  const who = (init, name, line) => row({ lead: `<span class="av">${init}</span>`, t: name, s: line });
  const card = ({ eye = '', fact, body = '', main = '', quiet = '' }) =>
    `<div class="jb-card"><div class="jb-head">${eye ? `<div class="lab">${eye}</div>` : ''}<h2>${fact}</h2></div><div class="jb-body">${body}${main || quiet ? `<div class="jb-act">${main}${quiet}</div>` : ''}</div></div>`;
  /** The door: the wordmark is the way out; no bottom bar (DoorShell). Phone: scene above, card at the thumb. From 600 px: scene left, card right. */
  const door = (inner, { me = 'Sign in', kb = false } = {}) =>
    `<div class="col jb"><div class="jb-side ph photo only-wide"><span class="pl">scene · the one behind the sign-in card</span></div><div class="jb-main"><div class="jb-bar"><span class="wm">SETNAYAN</span><span class="sp"></span>${me === 'Sign in' ? btn('Sign in', { rank: 'link' }) : me ? `<span class="av">${me}</span>` : ''}</div><div class="jb-scene ph photo only-phone"><span class="pl">scene · the one behind the sign-in card</span></div><div class="jb-page">${inner}</div>${kb ? KB : ''}</div></div>`;
  const home = btn('Go to Setnayan', { icon: 'house', cls: 'cta' });
  const ghost = `<div class="jb-card"><div class="jb-head">${sk(96, 10)}${sk('92%', 22)}${sk('64%', 22)}</div><div class="jb-body"><div class="row">${sk(32, 32, 'border-radius:999px')}<div class="t" style="display:flex;flex-direction:column;gap:8px">${sk(130, 13)}${sk(96, 10)}</div></div>${sk('80%', 12)}${sk('100%', 52, 'border-radius:999px')}</div></div>`;

  // Supplier first: the emailed claim link.
  const claimBody = `${who('CP', 'Carmina &amp; Paolo', 'Wedding · 14 Feb 2027')}<div>${kv('Business', 'Lira Catering')}${kv('Service', 'Catering')}${kv('Who they talk to', 'Lira Reyes')}</div><p>Claim it to run this booking on Setnayan.</p>`;
  const claimFull = door(card({ eye: 'Couple invite', fact: 'Carmina &amp; Paolo added your shop to their wedding', body: claimBody, main: btn('Claim this shop', { icon: 'store', rank: 'main', cls: 'cta' }), quiet: btn('I’m not this supplier', { rank: 'link' }) }));
  const claimDead = door(card({ eye: 'Expired', fact: 'This invite link has expired', body: '<p>Ask Carmina &amp; Paolo to send a new one.</p>', main: home }));
  const claimUsed = door(card({ eye: 'Already claimed', fact: 'You are already on Setnayan as Lira Catering', body: '<p>No second shop was made.</p>', main: btn('Sign in and connect', { icon: 'log-in', rank: 'main', cls: 'cta' }) }));
  const claimFail = door(errorState({ broke: 'Couldn’t read this invite', kept: 'Nothing was claimed.' }));
  const claimDone = door(card({ eye: st('Claimed', 'ok'), fact: 'Lira Catering is yours', body: '<p>Next: see the booking Carmina &amp; Paolo recorded.</p>', main: btn('See the booking', { rank: 'main', cls: 'cta', after: 'arrow-right' }) }), { me: 'LR' });

  // Host: the co-host invite.
  const hostBody = `${who('BS', 'Bea Santos', 'Invited you as Co-host')}<div>${kv('Wedding day', '14 Feb 2027')}</div><p>You can edit the plan, pay and invite others.</p>`;
  const hostCard = (main, quiet, extra = '') => door(card({ eye: 'You’re invited', fact: 'Bea invited you to help plan Carmina &amp; Paolo’s wedding', body: hostBody + extra, main, quiet }), { me: 'IC' });
  const hostFull = hostCard(btn('Accept invitation', { icon: 'check', rank: 'main', cls: 'cta' }), btn('Decline', { rank: 'link' }));
  const hostWork = hostCard(btn('Accepting…', { rank: 'main', cls: 'cta wait' }), btn('Decline', { rank: 'link', cls: 'off' }));
  const hostFailAct = hostCard(btn('Try again', { icon: 'rotate-cw', rank: 'main', cls: 'cta' }), btn('Decline', { rank: 'link' }), bad('That did not go through. Nothing changed.'));
  const hostDead = door(card({ eye: 'Expired', fact: 'This invitation has expired', body: '<p>Ask Bea to send a new one.</p>', main: home }), { me: 'IC' });
  const hostFail = door(errorState({ broke: 'Couldn’t read this invitation', kept: 'Nothing was accepted or declined.' }), { me: 'IC' });
  const hostDone = door(card({ eye: st('Accepted', 'ok'), fact: 'You now help plan Carmina &amp; Paolo’s wedding', body: '<p>Next: see what needs you today.</p>', main: btn('Open the event', { rank: 'main', cls: 'cta', after: 'arrow-right' }) }), { me: 'IC' });
  const hostDeclined = door(card({ eye: st('Declined', 'q'), fact: 'Invitation declined', body: '<p>Ask Bea for a new invite if you change your mind.</p>', main: home }), { me: 'IC' });
  const hostAlready = door(card({ eye: 'Already accepted', fact: 'You are already a host on this event', main: btn('Open the event', { rank: 'main', cls: 'cta', after: 'arrow-right' }) }), { me: 'IC' });
  const hostWrong = door(card({ eye: 'Different email', fact: 'This invitation was sent to a different email', body: '<p>You are signed in as Ina Cruz.</p>', main: btn('Switch account', { icon: 'log-in', rank: 'main', cls: 'cta' }) }), { me: 'IC' });

  // Guest: find me, then open. A guest never signs in, so the bar has no Sign in.
  const ev = 'Carmina &amp; Paolo · 14 Feb 2027';
  const guest1 = door(card({ eye: ev, fact: 'Find your invitation', body: field('Your name', typing('Ana Rey')), main: btn('Find my invitation', { icon: 'search', rank: 'main', cls: 'cta' }) }), { me: '', kb: true });
  const guest2 = door(card({ eye: ev, fact: 'We found you, Ana', body: field('Last 4 digits', typing(), 'Of the mobile number the hosts have for you.'), main: btn('Open my invitation', { rank: 'main', cls: 'cta', after: 'arrow-right' }), quiet: `<div class="rowf">${btn('Not Ana? Start over', { rank: 'link' })}<span class="sp"></span>${btn('I don’t know it', { rank: 'link' })}</div>` }), { me: '', kb: true });
  const guestDead = door(card({ eye: 'Invitation link', fact: 'This link isn’t active', main: btn('Open my invitation', { rank: 'main', cls: 'cta', after: 'arrow-right' }) }), { me: '' });
  const guestList = door(card({ eye: 'Guest list', fact: 'Carmina &amp; Paolo’s wedding is by invitation only', body: '<p>Ask the hosts for your link.</p>', main: btn('Open my invitation', { rank: 'main', cls: 'cta', after: 'arrow-right' }) }), { me: '' });

  const f = (fam, title, inner, note = '', o = {}) => frame({ fam, title, note, ...o }, inner);
  return board({
    file: 'layout-join-accept.html', title: 'Join / accept card', kind: 'Layout 4 of 14', css,
    lede: 'A door someone lands on from an emailed or forwarded link, before they are inside. One card states one fact, says who invited them and what they will be able to do, and has one main button. Worn by the supplier claim link, the co-host invite, the guest join door and every other token link.',
    r0: {
      exists: 'Shipped <code>app/_components/door/door-shell.tsx</code> (DoorShell: eyebrow · title · sub · meta · actions, tones <code>threshold</code> and <code>dead_end</code>) on all three doors. Nearest approved drawings: the sign-in card <code>prototypes/login_simple_dark_2026-11-24/</code> and the claim door in <code>onboarding_every_step_2026-11-10/</code>. <b>There is no approved drawing of this card.</b>',
      missing: 'A drawing. Working end states: today every used, declined, revoked or bad co-host invite shows the general 404 page. One main button (Accept and Decline are twin legacy buttons). One dead-link card (the guest side draws five). The K5 sizes.',
      delta: 'New board on the sign-in card’s shape: one card, one fact, who invited, one line, ONE main button, a quiet decline. Every dead end is the same card with one way forward (E8 for guests). No new component: it is DoorShell with ActionButton.',
    },
    proposed:
      section('The card, in every state', 'Supplier first. These doors are signed out, so they are drawn <b>light only</b> (K2.4: public pages and doors stay light). A door has no empty state: its fourth state is the dead link. The wordmark is the way out and there is never a bottom bar.',
        strip(
          f('sup', 'Full', claimFull, 'Supplier claim link · <code>/vendor/claim/[token]</code>. Card: fact · who · what was recorded · one line · ActionButton main · a link to decline.'),
          f('sup', 'Link is dead or used', claimDead, 'Dead end: one neutral way home. No main button, because there is no task.'),
          f('sup', 'Failed read', claimFail, 'ErrorState in the card’s place. The bar stays.'),
          f('sup', 'Loading', door(ghost), 'Ghost: the wordmark shows at once, the card mirrors the loaded card. Sheen 1400.'),
        ) +
        strip(
          f('ev', 'Full', hostFull, 'Co-host invite · <code>/host/accept/[token]</code>, signed in. The line comes from the role (<code>ROLE_SUBTYPE_HINT</code>), in plain words.'),
          f('ev', 'Link is dead or used', hostDead, 'Today this is the general 404 page.'),
          f('ev', 'Failed read', hostFail),
          f('ev', 'Loading', door(ghost, { me: 'IC' })),
        )) +
      section('Guest join: two steps on the same card', 'The guest door <code>/join/[eventId]</code> asks one thing per card (K4). A guest never signs in. Every guest dead end has one button, “Open my invitation” (6 Dec ruling E8).',
        strip(
          f('ev', 'Step 1 · typed, keyboard up', guest1, 'One question. The card rides above the keyboard. Next card arrives Stack · Move 320 Spring.'),
          f('ev', 'Step 2 · typed, keyboard up', guest2, 'Back is the “Start over” link and keeps the name. Main button names what happens next.'),
          f('ev', 'Dead link', guestDead, 'One fact, one button (E8).'),
          f('ev', 'Invitation only', guestList, 'A refusal is still a card with one way forward.'),
        )) +
      section('After the button: the result', 'Every accept ends on a result card: what was done, what happens next, one main button (K4.6). A slow accept names its step in the button. A failed accept says nothing changed.',
        strip(
          f('ev', 'Working', hostWork, 'The button names its step. No spinner.'),
          f('sup', 'Result · claimed', claimDone, 'Opens the supplier’s client view for that event.'),
          f('ev', 'Result · accepted', hostDone, 'Opens the event’s Today.'),
          f('ev', 'Result · declined', hostDeclined, 'The quiet link ends here. Today it is a 404.'),
          f('ev', 'Accept failed', hostFailAct, 'The card stays. The danger line is a word, not a fill.'),
        )) +
      section('Every dead end is the same card', 'A link that was used, sent to another email or already claimed still gets a card. Where there is something to do, that is the one main button.',
        strip(
          f('ev', 'Already a host', hostAlready),
          f('ev', 'Signed in as someone else', hostWrong),
          f('sup', 'Shop already on Setnayan', claimUsed),
        )) +
      section('Dark: not ruled, shown for the owner’s call', 'K2.4 keeps doors light. The sign-in cards (24 Nov) and <code>/open-shop</code> (2 Dec) follow the phone. If these doors should follow the phone too, this is the dark card: the page is flat and the card, the door’s top block, carries the glow.',
        strip(
          frame({ fam: 'sup', dark: true, title: 'Full' }, claimFull),
          frame({ fam: 'ev', dark: true, title: 'Full' }, hostFull),
          frame({ fam: 'ev', dark: true, title: 'Dead link' }, guestDead),
          frame({ fam: 'ev', dark: true, title: 'Result · accepted' }, hostDone),
        )) +
      section('Every screen size (K5)', 'On a bar phone the scene sits above and the card sits low, so the main button is at the thumb. From 600 px there are two panes: the scene on the left, the card on the right, so nothing sits across a fold. No rail: a door is outside the app.',
        sizesRows('sup', claimFull, { darkToo: false, notes: { fold: 'Foldable open: the card is whole in the right pane.', d1280: 'Desktop: the card stays 400 px wide. It is never stretched.' } }) +
        strip(frame({ size: 'p320', fam: 'ev', title: 'Co-host invite' }, hostFull), frame({ size: 'fold', fam: 'ev', title: 'Co-host invite' }, hostFull), frame({ size: 'd1280', fam: 'ev', title: 'Dead link' }, guestDead))),
    now: nowShots([
      ['claim', 'Supplier claim door today (375, light). Two bare text controls under an ⓘ line; Accept sits far away at the bottom right.'],
      ['hostaccept', 'Co-host invite, used or declined (375, light): the general 404 page, with two buttons that lead away.'],
      ['joinevent', 'Guest join with a bad link (375, light).'],
    ]) + `<div class="notes"><h3>What the audit found (6 Dec)</h3>${li(
      'P1 · Every used, declined, revoked or bad co-host invite shows the generic 404. The end cards exist in code but never render.',
      'P1 · Decline on the co-host invite leads to a 404.',
      'P2 · The co-host card uses the legacy <code>.button-primary</code> and <code>.button-secondary</code> as twin buttons.',
      'P2 · Supplier claim: “I have an account” and “Not my business” are bare text controls; the ⓘ bubble covers a control and has no backdrop.',
      'P2 · The dead-link card is drawn five different ways across the guest token routes.',
      'P2 · The guest join reply is a row of hand-made radio chips.',
    )}</div>`,
    notes: `${covers('join-accept')}
      <h3>Rules this board follows</h3>${li(
        'K1: one main button per card. Decline is a link. A dead end with no task has a neutral button, not an accent one.',
        'K4: one question per card on the guest door; the main button names what happens next; every accept ends on a result with one main button.',
        'K2.4: signed-out doors are light only today. The dark strip is marked as not ruled.',
        'K5: bar phone base; from 600 px two panes with the card whole on one side.',
        'E8 (6 Dec): every guest dead end gets one “Open my invitation” button.',
        'Law 7: a failed read is ErrorState, never the 404 and never an empty card.',
        'DoorShell: the wordmark is the way out; no bottom bar on a door.',
      )}
      <h3>What it removes</h3>${li(
        'The general 404 page as the answer to a used, declined, revoked or expired link.',
        '<code>.button-primary</code> / <code>.button-secondary</code> twins on the co-host card.',
        'The five hand-made dead-link cards and the hand-made radio chips.',
        'The ⓘ “What you get” bubble and the three foot lines on the supplier claim card.',
        'The mono “INVITE LINK” eyebrow.',
      )}
      <h3>Open questions for the owner</h3>${li(
        '<b>Light only, or follow the phone?</b> K2.4 says doors stay light. The sign-in cards and <code>/open-shop</code> follow the phone. Drawn light; one dark strip is included for the call.',
        '<b>The button on a host or supplier dead end.</b> E8 rules the guest side only. Drawn as a neutral “Go to Setnayan”.',
        '<b>Where “Open my invitation” leads</b> when the link is dead and the event is not known. Drawn as the find-me door.',
        '<b>The claim card’s words.</b> Today it says “free Setnayan profile” and “No upfront cost · no credit card required”. Not drawn until checked against the claims list (brand rule 3).',
        '<b>Where a supplier lands after claiming.</b> Drawn as the client view for that event. A signed-out supplier makes the account first (Layout 5).',
        '<b>The “what you can do” line.</b> The role hints in code are staff shorthand (“Edit + checkout + can invite”). Each role needs one plain line.',
        '<b>The left pane on wide screens.</b> Drawn as the scene behind the approved sign-in card (24 Nov). It could be the event’s cover photo on host and guest doors.',
        '<b>The 3 px accent edge</b> on today’s DoorShell card is not drawn. The 24 Nov sign-in card has none.',
      )}`,
  });
}

// ───────────────────────── Layout 5 · Step-by-step setup ─────────────────────────
function stepSetup() {
  const cont = (o = {}) => btn('Continue', { rank: 'main', cls: `cta${o.off ? ' off' : ''}`, after: 'arrow-right' });
  // Supplier first: /open-shop, redrawn to K4 (one question per step).
  const shopSide = (s = {}) => sideKv('Your shop at a glance', [['Shop name', s.name || notYet], ['Address', s.name ? 'setnayan.com/liracatering' : notYet], ['Main service', s.svc || notYet], ['Based in', s.city || notYet]]);
  const os = (o) => stepScreen({ head: 'Open your shop', ...o });
  const A = { name: 'Lira Catering' }, B = { ...A, svc: 'Catering' }, C = { ...B, city: 'Quezon City' };
  const addr = `<div class="rowf q"><span>setnayan.com/liracatering</span><span class="sp"></span>${st('Available', 'ok')}</div>`;
  const s1empty = os({ c: '1 of 4', pct: 25, q: 'What is your shop called?', a: '<div class="inp"></div>', main: cont({ off: true }), under: btn('I have an account', { rank: 'link' }), side: shopSide() });
  const s1type = os({ c: '1 of 4', pct: 25, q: 'What is your shop called?', a: `${typing('Lira Catering')}${addr}`, main: cont(), side: shopSide(A), kb: true });
  const s1back = os({ c: '1 of 4', pct: 25, q: 'What is your shop called?', a: `<div class="inp">Lira Catering</div>${addr}`, main: cont(), under: btn('I have an account', { rank: 'link' }), side: shopSide(B) });
  const sbox = (inner) => `<div class="pillin" style="flex:none">${ic('search', 18)}${inner}</div>`;
  const s2 = os({ c: '2 of 4', pct: 50, back: true, q: 'What do you do?', a: `${sbox('<span>Search services</span>')}<div class="ss-opts">${opt('Catering', true)}${opt('Photo and video')}${opt('Venue')}${opt('Flowers')}${opt('Coordination')}</div>`, main: cont(), side: shopSide(B) });
  const s2find = os({ c: '2 of 4', pct: 50, back: true, q: 'What do you do?', a: `${sbox(`<span style="color:var(--ink)">cak</span><span class="caret"></span><span class="sp"></span>${ib('x')}`)}<div class="ss-opts">${opt('Cakes and desserts')}${opt('Cake toppers')}</div>`, main: cont({ off: true }), side: shopSide(B), kb: true });
  const s3 = (t = '') => os({ c: '3 of 4', pct: 75, back: true, q: 'Where are you based?', a: '<div class="inp">Quezon City</div>', main: cont(), side: shopSide(C), t });
  const s4 = os({ c: '4 of 4', pct: 100, back: true, q: 'Create your account', a: `<div class="ss-opts">${opt('Continue with Google', true)}${opt('Continue with Apple')}${opt('Use email')}</div><div class="ss-tick">${ic('square-check')}<span>I agree to the Terms and Privacy Policy</span></div>`, main: btn('Open my shop', { icon: 'store', rank: 'main', cls: 'cta' }), side: shopSide(C) });
  const sDone = os({ pct: 100, res: true, pre: st('Shop open', 'ok'), q: 'Lira Catering is open', a: '<p>Your page is setnayan.com/liracatering.</p><p class="q">Next: add your logo and a cover photo.</p>', main: btn('Add logo and cover', { icon: 'image', rank: 'main', cls: 'cta' }), under: btn('Go to Today', { rank: 'link' }), side: shopSide(C) });
  const sFailRead = os({ pct: 0, a: errorState({ broke: 'Couldn’t read your saved answers', kept: 'What you typed is saved.' }) });
  const sGhost = os({ pct: 0, c: sk(44, 12), q: sk('72%', 22), a: sk('100%', 52, 'border-radius:8px'), main: btn('Continue', { cls: 'cta off', after: 'arrow-right' }), side: `<div class="lab">Your shop at a glance</div><div>${['Shop name', 'Address', 'Main service', 'Based in'].map((k) => kv(k, sk(96, 12))).join('')}</div>` });

  // Host: guest import, three steps.
  const impSide = (s = {}) => sideKv('Your import', [['Filled in with', s.app || notYet], ['File', s.file || notYet], ['Ready to add', s.n || notYet]]);
  const im = (o) => stepScreen({ head: 'Import guests', ...o });
  const i1 = im({ c: '1 of 3', pct: 33, q: 'Where will you fill in your list?', a: `<div class="ss-opts">${opt('Excel or Numbers', true)}${opt('Google Sheets')}</div>`, main: btn('Get the file', { icon: 'download', rank: 'main', cls: 'cta' }), under: btn('I already have my file', { rank: 'link' }), side: impSide({ app: 'Excel or Numbers' }) });
  const fileRow = `<div class="opt on">${ic('file-spreadsheet')}<span>guests.csv</span><span class="sp"></span>${ic('check', 18)}</div><div class="rowf">${btn('Choose another file', { icon: 'upload' })}</div>`;
  const i2 = (w = false) => im({ c: '2 of 3', pct: 66, back: true, q: 'Upload your list', a: `<p class="q">A CSV file, one person per row.</p>${fileRow}`, main: w ? btn('Reading…', { rank: 'main', cls: 'cta wait' }) : btn('Check the file', { icon: 'file-check', rank: 'main', cls: 'cta' }), side: impSide({ app: 'Excel or Numbers', file: 'guests.csv' }) });
  const nNew = count('n', 'rows marked New or Update');
  const i3 = im({ c: '3 of 3', pct: 100, back: true, q: 'Check before adding', a: `<div class="col-g" style="gap:6px"><div class="lab">Need a look · not added</div>${rows(row({ t: 'A row with no name', s: 'Fix it in your file', e: st('Not added', 'warn') }))}</div><div class="col-g" style="gap:6px"><div class="lab">Ready</div>${rows(row({ t: 'Ana Reyes', s: 'Family', e: st('New', 'ok') }), row({ t: 'Miguel Cruz', s: 'Friends', e: st('Update: table', 'acc') }), row({ t: 'Bea Santos', s: 'Work', e: st('No change', 'q') }))}</div>`, main: btn(`Add ${nNew} guests`, { icon: 'check', rank: 'main', cls: 'cta' }), side: impSide({ app: 'Excel or Numbers', file: 'guests.csv', n: nNew }) });
  const iDone = im({ pct: 100, res: true, pre: st('Added', 'ok'), q: `${count('n', 'rows the import wrote')} guests added`, a: '<p class="q">Next: send their invitations.</p>', main: btn('Send invitations', { icon: 'send', rank: 'main', cls: 'cta' }), under: btn('Back to Guests', { rank: 'link' }), side: impSide({ app: 'Excel or Numbers', file: 'guests.csv', n: count('n', 'rows the import wrote') }) });

  const F = (title, inner, note = '', o = {}) => frame({ fam: 'sup', title, note, ...o }, inner);
  const E = (title, inner, note = '', o = {}) => frame({ fam: 'ev', title, note, ...o }, inner);
  return board({
    file: 'layout-step-setup.html', title: 'Step-by-step setup', kind: 'Layout 5 of 14', css: SS_CSS,
    lede: 'Any task with more than one input, asked one question at a time. A full-screen fill-in with the question on top and one main button at the thumb that names what happens next. Worn by Open your shop, new event setup, guest import and new service.',
    r0: {
      exists: 'Approved <code>prototypes/open_shop_two_steps_2026-12-01.html</code> (two steps, follows the phone’s dark setting) and <code>onboarding_every_step_2026-11-10/</code> (the one step frame, HOUSE_TEMPLATES T32). Shipped: <code>open-shop-wizard.tsx</code>, <code>RiseScreen</code> (kind <code>stack</code>), <code>FormPageSkeleton</code>.',
      missing: 'K4 was locked on 6 Dec, after both drawings. Step 1 of <code>/open-shop</code> asks five things at once and has no main button. There is no shared step-frame component. Guest import is a gate page with a dated promise. No keyboard-up, resume, failed-save or result frame exists.',
      delta: 'The same frame, one question per step: count · question · one answer · the main button at the thumb. The approved step 1 splits. Back keeps what was typed, it saves as it goes, and it ends on a result. Mobile, start year and role move to after the result (see the open questions).',
    },
    proposed:
      section('Every state', 'Supplier first: <code>/open-shop</code>. Fill-in · RiseScreen Stack · Move 320 Spring. The head, the title and the main button stay in every state. Empty is step 1 before an answer: the button waits, greyed. <code>/open-shop</code> follows the phone’s dark setting (ruled 2 Dec), and the head carries the glow.',
        statesRows('sup', { full: s2, empty: s1empty, failed: sFailRead, loading: sGhost }, { note: {
          full: 'A choice step. “2 of 4” shows because there are 3 or more steps. ‹ goes back and keeps the answer.',
          empty: 'Step 1, not answered yet. No sample text in the box. ✕ leaves; nothing is lost.',
          failed: 'On return, the saved answers could not be read. ErrorState · one Try again.',
          loading: 'Ghost on return: the title and button show at once; the step is grey until it is known.',
        } })) +
      section('The whole flow, one question per step', 'Four counted steps, then the result. The main button says “Continue” until the last step, where it names the act. The result says what was done and what is next, with one main button (K4.6).',
        strip(
          F('1 · typed, keyboard up', s1type, 'The button rides above the keyboard. The address is checked as it is typed.'),
          F('2 · a choice, search first', s2, 'The search box is the first thing under the question (owner, 6 Dec). The most picked services sit under it.'),
          F('2 · searching, keyboard up', s2find, 'Typing narrows the rows from the whole taxonomy. ✕ clears. Continue waits for a pick.'),
          F('3 · typed', s3(), ''),
          F('Back · keeps input', s1back, '‹ twice from step 3. The name and the next answers are still there.'),
          F('4 · the last step', s4, 'The button names the act. “Use email” opens the approved create-account card (24 Nov) as a sheet.'),
          F('Result', sDone, 'What was done, what is next, one main button. Opens <code>/open-shop/logo</code>.'),
        ) +
        strip(
          F('1 · typed, keyboard up', s1type, '', { dark: true }),
          F('4 · the last step', s4, '', { dark: true }),
          F('Result', sDone, '', { dark: true }),
        )) +
      section('It saves as it goes', 'Each answer saves when the step is left. Coming back opens the same step with the answers kept. A step that did not save says so, keeps what was typed and offers Try again.',
        strip(
          F('Resume after leaving', s3(toast('Picked up where you left off')), 'Opens on step 3, not step 1. Toast · Move 320 Spring in, Quick 200 out.'),
          F('A step did not save', s3(toast('That did not save. Nothing changed.', { bad: true, retry: true })), 'The step stays. The answer is still in the box.'),
          F('Resume after leaving', s3(toast('Picked up where you left off')), '', { dark: true }),
          F('A step did not save', s3(toast('That did not save. Nothing changed.', { bad: true, retry: true })), '', { dark: true }),
        )) +
      section('Second example: guest import', 'Host side: <code>/dashboard/[eventId]/guests/import</code>, opened from Guests as a full-screen fill-in. Three steps. Nothing is added until the last button.',
        strip(
          E('1 · a choice', i1, 'The button names what happens: the file downloads or opens.'),
          E('2 · one file', i2(), 'A picked file is the answer. Upload opens the picker in place.'),
          E('2 · working', i2(true), 'The button names its step. No spinner.'),
          E('3 · check, then add', i3, 'Rows that need a look are named and never added. The count is read from the file.'),
          E('Result', iDone, 'Opens <code>/dashboard/[eventId]/guests/send</code>.'),
        ) +
        strip(E('3 · check, then add', i3, '', { dark: true }), E('Result', iDone, '', { dark: true }))) +
      section('Every screen size (K5)', 'Bar phone: one column, button at the thumb. From 600 px there are two panes: the answers so far on the left, the step on the right, so the question never sits across a fold. From 1024 the button is its own width, not a full-width bar. A fill-in is full screen at every size, so there is no rail.',
        sizesRows('sup', s2, { notes: { fold: 'Foldable open: “at a glance” left, the step right.', d1280: 'Desktop: the step keeps a 520 px column.' } }) +
        strip(frame({ size: 'p320', fam: 'ev', title: 'Guest import · step 3' }, i3), frame({ size: 'fold', fam: 'ev', title: 'Guest import · step 3' }, i3), frame({ size: 'd1280', fam: 'ev', title: 'Guest import · step 3' }, i3))),
    now: nowShots([
      ['openshop', 'Open your shop, step 1 of 2 today (375, light): five questions on one screen and two equal pale buttons.'],
      ['import', 'Guest import today (375, light): a gate page with a dated promise in place of the form.'],
    ]) + `<div class="notes"><h3>What the audit found (6 Dec)</h3>${li(
      'P1 · <code>/open-shop</code> step 1: “I have an account” and “Continue” are two equal pale pills, so the step has no main button.',
      'P2 · A raw <code>&lt;select&gt;</code> for the category; the address check says “Checking…” and never resolves.',
      'P3 · Three explainer captions under fields; a typed count in the “full list” label.',
      'P1 · Guest import is a wall of text with a promise of the date it opens (brand rule 9).',
      'P2 · New event setup: the “What do you need?” dropdown opens with no backdrop; the wedding flow shows “1 of 10”.',
      'P2 · New service: a grey explainer block on top; the Cancel / Save bar sits mid-screen at 375.',
    )}</div>`,
    notes: `${covers('step-setup')}
      <h3>Rules this board follows</h3>${li(
        'K4.1: one question or one decision per step. K4.2: the main button sits at the thumb and names what happens next.',
        'Owner, 6 Dec: on “What do you do?” the search box comes first, above the choices. It reads the whole service taxonomy, so there is no separate “See the full list” link.',
        'K4.3: a quiet “2 of 4” where there are 3 or more steps; Back is always there from step 2 and never loses input.',
        'K4.4: it saves as it goes and resumes on the same step. K4.6: it ends on a result with one main button. K4.7: no placeholder or explainer text.',
        'K1: one main button per step. “I have an account” and “Go to Today” are links.',
        'K2: dark frames carry the glow on the head. <code>/open-shop</code> follows the phone (2 Dec).',
        'K5: two panes from 600 px, nothing across the fold.',
        'HOUSE F4: a failed save keeps the input and says “Nothing changed”.',
      )}
      <h3>What it removes</h3>${li(
        'The five-field first screen of <code>/open-shop</code> and its two equal pale buttons.',
        'Sample text inside boxes (“City or town”, “you@yourshop.ph”) and the three captions under fields.',
        'The raw <code>&lt;select&gt;</code> and the typed count in “pick from the full list”.',
        'The guest-import gate page and its dated promise.',
        '<code>FormPageSkeleton</code> as the loading shape: the Ghost mirrors the step.',
      )}
      <h3>Open questions for the owner</h3>${li(
        '<b>How many steps for Open your shop.</b> K4 names step 1 as a target. Drawn as four: name, what you do, city, account. Mobile, start year and role are drawn after the result, on the list to finish. If mobile must come before the shop opens, it becomes step 4 of 5.',
        '<b>Back and ✕.</b> Drawn as the shipped RiseScreen does it: ✕ on step 1, ‹ in its place after. The 10 Nov frame put Back in the bottom bar. From step 2, leaving is the phone’s Back or Esc.',
        '<b>“Continue” on the middle steps.</b> K4.2 lists it as a fair word. The last step always names the act.',
        '<b>“I already have my file”</b> on guest import is a new link, needed once the two blocks become steps.',
        '<b>Guest import is gated until 19 Dec.</b> Drawn ungated.',
        '<b>“Free” words.</b> Today’s head says “Step 1 of 2 · Free” and the page says “Free to open, free to run.” Not drawn until checked against the claims list (brand rule 3).',
      )}`,
  });
}

// ───────────────────────── Layout 6 · Maker / full-screen tool ─────────────────────────
function makerTool() {
  const css = `${KB_CSS}
  .mk .rb h2{min-width:0;display:flex;align-items:center}
  .mk-nm{display:block;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .mk-body{flex:1;min-height:0;display:flex;flex-direction:column;margin:0 -16px}
  .mk-stage{flex:1;min-height:0;min-width:0;display:flex;flex-direction:column;padding:12px 16px}
  .mk-stage.open{flex:0 0 45%}
  .mk-stage.slim{flex:0 0 80px}
  .mk-prev{position:relative;flex:1;min-height:0;border:1px solid var(--line);border-radius:var(--r-md);overflow:hidden;background:var(--card)}
  .mk-tag{position:absolute;left:10px;top:8px;z-index:3;font:10px var(--f-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--ink3)}
  .mk-pick{outline:2px solid var(--acc);outline-offset:6px;border-radius:var(--r-xs)}
  .mk-prev .hcover{padding:24px 12px 12px}
  .mk-prev .hcover h1{font-size:34px}
  .mk-mid{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:10px;padding:16px}
  .mk-cardprev{display:flex;align-items:center;justify-content:center;padding:28px 16px 16px;background:var(--page)}
  .mk-cardprev .card{width:min(300px,100%);overflow:hidden}
  .mk-slim{display:flex;align-items:center;gap:8px;padding:0 14px}
  .mk-panel{flex:none;display:flex;flex-direction:column;min-width:0;margin-top:auto}
  .mk-bar{display:flex;gap:4px;padding:6px 8px 8px;border-top:1px solid var(--line);background:var(--glass)}
  .mk-t{flex:1;min-width:0;height:52px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:11px;font-weight:500;color:var(--ink2);border-radius:var(--r-full)}
  .mk-t.on{background:var(--wash);color:var(--ink);font-weight:700}
  .mk-opts{flex:1;min-height:0;padding:16px 20px;display:flex;flex-direction:column;gap:12px;overflow:hidden}
  .mk-sw{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
  .mk-sw>div{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--ink3);text-align:center}
  .mk-sw .ph{aspect-ratio:3/4}
  .mk-sw .on .ph{outline:2px solid var(--acc);outline-offset:-2px}
  .mk-sw .on{color:var(--ink);font-weight:600}
  .mk-ph{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
  .mk-ph .ph{aspect-ratio:1}
  .mk-add{aspect-ratio:1;border:1px dashed var(--ink3);border-radius:var(--r-md);display:grid;place-items:center;color:var(--ink2)}
  .mk-seg{display:flex;background:var(--sec);border-radius:var(--r-full);padding:3px}
  .mk-seg span{flex:1;height:38px;display:flex;align-items:center;justify-content:center;gap:4px;border-radius:var(--r-full);font-size:13px;font-weight:600;color:var(--ink2)}
  .mk-seg .on{background:var(--card);color:var(--ink)}
  .mk-clear .bd{background:transparent;-webkit-backdrop-filter:none;backdrop-filter:none}
  @container (max-width:340px){.mk .rb .btn.pri svg{display:none}}
  @container (min-width:600px){
    .mk-body{flex-direction:row}
    .mk-stage,.mk-stage.open,.mk-stage.slim{flex:1}
    .mk-panel{flex:0 0 50%;border-left:1px solid var(--line);margin-top:0}
    .mk-bar{border-top:0;border-bottom:1px solid var(--line);background:transparent}
    .mk-t.won{background:var(--wash);color:var(--ink);font-weight:700}
  }
  @container (min-width:1000px){.mk-panel{flex:0 0 380px}.mk-stage{padding:24px 32px}}`;

  /** The maker frame, on the kit's rise() (RiseScreen · Zoom through): head · stage · ONE toolbar. */
  function maker({ name, acts = '', stage, stageCls = '', tools, on = '', won = '', optsTitle = '', opts = '', open = false, kb = false, auto = false, extra = '' }) {
    const lit = on || won;
    const bar = `<div class="mk-bar">${tools.map(([i, w]) => `<div class="mk-t${w === on ? ' on' : ''}${w === lit ? ' won' : ''}">${ic(i)}<span>${w}</span></div>`).join('')}</div>`;
    const panel = `<div class="mk-panel">${bar}${opts ? `<div class="mk-opts only-wide"><div class="h2">${optsTitle}</div>${opts}</div>` : ''}</div>`;
    let ov = '';
    if (open) { ov = sheet({ title: optsTitle, body: opts, auto, place: 'mk-clear only-phone' }); if (kb) ov = ov.replace(/<\/div>$/, `${KB}</div>`); }
    return rise({ title: name, action: acts, body: `<div class="mk-body"><div class="mk-stage ${stageCls}">${stage}</div>${panel}</div>${ov}${extra}` }).replace('class="rise"', 'class="rise mk"');
  }

  // Host: the Event Hub Maker. The preview wears the couple's theme (data), in light and in dark.
  const hubTools = [['palette', 'Look'], ['layers', 'Pages'], ['settings', 'Settings']];
  const hubPrev = (pick = false) => `<div class="mk-prev"><div class="app hub"><span class="mk-tag">Live preview</span><div class="col" style="justify-content:center"><div class="hcover"><div class="ov1">Together with their families</div><div class="mono">A&amp;M</div><h1${pick ? ' class="mk-pick"' : ''}>Ana and Miguel</h1><div class="dt">March 13, 2027</div></div></div></div></div>`;
  const hubSlim = `<div class="mk-prev mk-slim"><span class="lab">Live preview</span><span class="sp"></span><b style="font-family:var(--f-hub);font-size:22px">Ana and Mig</b></div>`;
  const applyOn = `${ib('eye')}${btn('Apply', { icon: 'check', rank: 'main' })}`;
  const applyOff = `${ib('eye')}${btn('Apply', { icon: 'check', cls: 'off' })}`;
  const stageName = sel('Invitation');
  const lookOpts = `<div class="frow" style="padding:0"><div class="l">Part</div>${sel('Background')}</div><div class="frow" style="padding:0"><div class="l">Source</div>${sel('Colour')}</div><div class="mk-sw">${['Plain', 'Dawn', 'Diagonal', 'Glow'].map((w, i) => `<div${i === 0 ? ' class="on"' : ''}><div class="ph"></div><span>${w}</span></div>`).join('')}</div>`;
  const seg = `<div class="mk-seg"><span class="on">Edit</span><span>Style</span><span>Animate ${ic('diamond', 12)}</span></div>`;
  const hub = (o = {}) => maker({ name: stageName, acts: applyOn, stage: hubPrev(), tools: hubTools, won: 'Look', optsTitle: 'Look', opts: lookOpts, ...o });
  const mFull = hub();
  const mLook = hub({ open: true, on: 'Look', stageCls: 'open' });
  const mScene = hub({ open: true, stage: hubPrev(true), stageCls: 'open', won: '', optsTitle: 'Event title', opts: `${seg}${field('Names', '<div class="inp">Ana and Miguel</div>')}` });
  const mType = hub({ open: true, kb: true, auto: true, stage: hubSlim, stageCls: 'slim', won: '', optsTitle: 'Event title', opts: `${seg}${field('Names', typing('Ana and Mig'))}` });
  const mEmpty = hub({ acts: applyOff, stage: `<div class="mk-prev"><div class="mk-mid">${empty({ fact: 'No scenes on this page yet', action: 'Add a scene' })}</div></div>`, won: 'Pages', optsTitle: 'Pages', opts: rows(row({ t: 'Home', s: 'No scenes yet', chev: true }), row({ t: 'Details', s: 'No scenes yet', chev: true })) });
  const mFail = hub({ acts: applyOff, stage: errorState({ broke: 'Couldn’t read your Event Hub', kept: 'Guests still see the last version you applied.' }) });
  const mLoad = hub({ name: sk(104, 17), acts: applyOff, stage: `<div class="mk-prev"><div class="mk-mid">${sk(150, 10)}${sk(64, 64, 'border-radius:999px')}${sk(230, 34)}${sk(120, 12)}</div></div>`, opts: `${sk('100%', 40, 'border-radius:8px')}${sk('100%', 40, 'border-radius:8px')}${sk('100%', 96, 'border-radius:12px')}` });
  const mApplied = hub({ extra: toast('Applied. Guests see it now.') });
  const mSaveFail = hub({ extra: toast('That did not save. Nothing changed.', { bad: true, retry: true }) });
  const mPro = hub({ extra: sheet({ title: 'This look needs Event Pro', auto: true, body: `${kv('Pro part in this draft', 'Animate')}${kv('Event Pro', peso('platform_retail_catalog_v2'))}`, footer: `${btn('Get Event Pro', { rank: 'main', cls: 'cta' })}${btn('Apply without the Pro parts', { rank: 'link' })}` }) });

  // Supplier: the service-card maker.
  const cardTools = [['image', 'Photos'], ['tag', 'Price'], ['list-checks', 'Included'], ['calendar-check', 'Booking'], ['ellipsis', 'More']];
  const cardPrev = `<div class="mk-prev mk-cardprev"><span class="mk-tag">As couples see it</span><div class="card"><div class="ph photo" style="aspect-ratio:16/10;border-radius:0"><span class="pl">photo · the card’s cover</span></div><div style="padding:12px 14px;display:flex;flex-direction:column;gap:2px"><b>Catering package</b><span class="q">Lira Catering · Quezon City</span><span style="margin-top:6px">from ${peso('this card’s own price')}</span></div></div></div>`;
  const cardSlim = `<div class="mk-prev mk-slim"><span class="lab">As couples see it</span><span class="sp"></span><b>Catering package</b></div>`;
  const photoOpts = `<div class="mk-ph"><div class="ph photo"><span class="pl">cover</span></div><div class="ph photo"><span class="pl">photo</span></div><div class="mk-add">${ic('plus')}</div></div><div class="frow" style="padding:0"><div class="l">Clip</div>${sel('None yet')}</div>`;
  const priceOpts = field('Price', typing('₱'), 'Shown as “from” on your card.');
  const saveCard = btn('Save card', { icon: 'check', rank: 'main' });
  const cm = (o = {}) => maker({ name: '<span class="mk-nm">Catering package</span>', acts: saveCard, stage: cardPrev, tools: cardTools, won: 'Photos', optsTitle: 'Photos', opts: photoOpts, ...o });
  const cFull = cm();
  const cPhotos = cm({ open: true, on: 'Photos', stageCls: 'open' });
  const cPrice = cm({ open: true, kb: true, auto: true, on: 'Price', stage: cardSlim, stageCls: 'slim', optsTitle: 'Price', opts: priceOpts });

  const E = (title, inner, note = '', o = {}) => frame({ fam: 'ev', title, note, ...o }, inner);
  const S = (title, inner, note = '', o = {}) => frame({ fam: 'sup', title, note, ...o }, inner);
  return board({
    file: 'layout-maker-tool.html', title: 'Maker / full-screen tool', kind: 'Layout 6 of 14', css,
    lede: 'A tool that makes one thing and needs the whole screen. The head holds the way out, the name and one main button. The stage shows the thing being made. One toolbar sits at the thumb. Worn by the Event Hub Maker, the service-card maker, the Logo Maker, prints, the seat plan and the guest photo tools.',
    r0: {
      exists: 'Approved <code>prototypes/maker_one_toolbar_expand_2026-11-20_fable.html</code> (“One toolbar for every scene”, owner: “Yes, build it”) and <code>maker_theme_set_animated_2026-11-23/</code>. Shipped: <code>launch/_components/maker-shell.tsx</code>, the card maker <code>canvas-maker.tsx</code>, <code>RiseScreen</code> (kind <code>zoom</code>), <code>Sheet</code>, <code>PickMenu</code>.',
      missing: 'One frame for every maker. Today’s Maker top bar holds six controls and a green ✓ nobody can name; its settings panel has no backdrop; it stays light in dark; its loading shape is a tile grid. The card maker’s Cancel / Save bar floats mid-screen. No foldable or desktop rule exists.',
      delta: 'The 20 Nov stage and toolbar, lifted into one frame: head (✕ · name · preview · ONE main button) · stage · ONE toolbar at the thumb. A tool opens as a Sheet and the preview stays clear. From 600 px the toolbar is a side panel. ⚙ moves to the toolbar’s right end (open question).',
    },
    proposed:
      section('Every state', 'Host example: the Event Hub Maker, <code>/dashboard/[eventId]/launch</code>. Full screen · RiseScreen Zoom through · Move 320 Spring. The app’s bars slide away. Dark is drawn because dark now reaches every signed-in host route (E9): the head carries the glow and the preview keeps the couple’s own theme.',
        statesRows('ev', { full: mFull, empty: mEmpty, failed: mFail, loading: mLoad }, { note: {
          full: 'Head: ✕ · stage (PickMenu) · preview · ONE main button. Toolbar: icon and word, 52 px cells, no accent.',
          empty: 'One line, one action. Apply waits, greyed, until there is something to apply.',
          failed: 'ErrorState on the stage. The head and the toolbar stay.',
          loading: 'Ghost of the preview, not a tile grid. Toolbar words show at once.',
        } })) +
      section('A tool opens over the stage; the preview stays clear', 'A tap on a toolbar cell or on a scene opens its options as a Sheet at half. This is the one pop-up that does not dim: a live preview is never darkened or blurred, so a pick is seen at once (INTERACTION_RULES § 9). Every edit saves to the draft. Guests see nothing until Apply.',
        strip(
          E('Tool sheet', mLook, 'Sheet · Move 320 Spring. Choices are dropdowns (PickMenu). Picked = an accent outline, never a second fill.'),
          E('A scene picked', mScene, 'A tap selects. Three views in one PillSelector: Edit · Style · Animate. ◆ marks a Pro part.'),
          E('Typing, keyboard up', mType, 'The preview slims to one line while a field has focus (T7). The sheet rides the keyboard.'),
          E('Tool sheet', mLook, '', { dark: true }),
          E('Typing, keyboard up', mType, '', { dark: true }),
        )) +
      section('Supplier example: the service-card maker', '<code>/vendor-dashboard/services/[serviceId]</code>. The same frame: the stage is the card as couples see it, the toolbar holds the card’s five groups, and Save card is the one main button. ✕ takes the place of today’s floating Cancel.',
        strip(
          S('Full', cFull, 'Head: ✕ · name · ONE main button.'),
          S('Tool sheet', cPhotos, 'Upload opens the picker in place.'),
          S('Typing, keyboard up', cPrice, 'The card’s own price is typed by the supplier. It is the only typed amount.'),
          S('Full', cFull, '', { dark: true }),
          S('Tool sheet', cPhotos, '', { dark: true }),
        )) +
      section('What the main button triggers', 'Apply answers with a toast. A failed save says nothing changed. When the draft holds a Pro part, Apply opens one lock sheet that names ONE plan with its catalogue price (E6); that sheet is a decision, so it dims and locks like any other pop-up (K3).',
        strip(
          E('Applied', mApplied, 'Toast · from the bottom, above the toolbar.'),
          E('Save failed', mSaveFail),
          E('Apply with a Pro part', mPro, 'Sheet · its own one main button. The second choice is a link.'),
          E('Apply with a Pro part', mPro, '', { dark: true }),
        )) +
      section('Every screen size (K5)', 'Bar phone: stage on top, toolbar at the thumb, tools as sheets. From 600 px (foldable open, tablet) there are two panes: the stage left, the tool panel right, with the toolbar across its top. From 1024 the panel is 380 px and the stage takes the rest. On a wide screen a tool is always open, so the panel never sits empty.',
        sizesRows('ev', mLook, { notes: { p320: 'At 320 the main button keeps its word and drops its icon.', fold: 'Foldable open: the fold falls between the stage and the panel.', d1280: 'Desktop: no rail. A maker is full screen.' } }) +
        strip(frame({ size: 'fold', fam: 'sup', title: 'Service-card maker' }, cPhotos), frame({ size: 'd1280', fam: 'sup', title: 'Service-card maker' }, cPhotos), frame({ size: 'd1280', fam: 'sup', dark: true, title: 'Service-card maker' }, cPhotos))),
    now: nowShots([
      ['launch', 'Event Hub Maker today (375, light): back · name · collapse · filled Done ✓ · ⚙. Three accent fills on one screen.'],
      ['launchd', 'Event Hub Maker today (1280, light): Done sits on top of the title.'],
      ['cardmaker', 'Service-card maker today (375, light): the Cancel / Save bar floats mid-screen.'],
    ]) + `<div class="notes"><h3>What the audit found (6 Dec)</h3>${li(
      'P1 · The Maker top bar holds six controls: back · a cut-off accent “Save the…” · eye · share · a green ✓ with “1” · ⚙. On desktop Done overlaps the title.',
      'P1 · The Save-the-Date preview is blank white at 375.',
      'P2 · The “Event Hub settings” panel has no dim or blur and ignores Esc and outside taps.',
      'P2 · The preview runs five or more endless background loops on a phone. The Maker stays light in dark mode.',
      'P2 · Loading is a six-tile grid, not the Maker’s shape.',
      'P3 · Logo tool: three accent fills (Done, the picked layer, the Character pill).',
      'P2 · Card maker: a grey explainer block on top; P3 the sticky Cancel / Save bar sits mid-screen.',
      'Word rule: the standalone page still says “Monogram Maker”. The word is Logo Maker.',
    )}</div>`,
    notes: `${covers('maker-tool')}
      <h3>Rules this board follows</h3>${li(
        'K1: one main button on the screen (Apply or Save card). Toolbar cells and picked tiles carry no accent fill.',
        'K2 and E9: dark frames with the glow on the head. The preview keeps the couple’s theme, which is their data.',
        'K3, with its one exception: a live preview is not dimmed. The Pro lock sheet dims and locks as usual.',
        'K5: two panes from 600 px; the fold falls between stage and panel.',
        'INTERACTION_RULES § 8: full-width body, live preview, Apply publishes; every tool in the lower third.',
        'HOUSE_TEMPLATES T7: the preview slims to one line while typing. T15: choices are dropdowns.',
        'E6: a lock names ONE plan, read from the catalogue.',
        'MOTION: Zoom through to open; the Sheen is the only loop.',
      )}
      <h3>What it removes</h3>${li(
        'The collapse icon, the share icon and the unnamed green ✓ from the Maker head.',
        'Accent fills on the picked layer and the picked pill. Done or Apply is the only accent.',
        'The settings panel with no backdrop.',
        'The card maker’s floating Cancel / Save bar and its grey explainer block.',
        'The tile-grid loading shape and <code>SDLoader</code> with “Personalizing”.',
        'The word “Monogram” on the standalone page.',
      )}
      <h3>Open questions for the owner</h3>${li(
        '<b>Where ⚙ lives.</b> The approved 20 Nov bar is ‹ · Stage ▾ · preview · ✓ Apply · ⚙. Five controls do not fit at 320. Drawn with ⚙ as the last cell of the toolbar, at the thumb.',
        '<b>✕ or ‹.</b> The 20 Nov bar draws ‹. The shipped RiseScreen closes with ✕ at the left. Drawn as ✕.',
        '<b>The count on Apply.</b> The 20 Nov drawing keeps “Apply and its count”. The audit calls the ✓ with “1” a mystery. Drawn as the word Apply, no count.',
        '<b>The “Tap any scene” hint</b> on the resting toolbar is not drawn (K4.7: no hint text).',
        '<b>Two save models.</b> The Event Hub Maker saves a draft and Apply publishes. The card maker has Save card. Each is drawn as it ships.',
        '<b>Two panes from 600 px.</b> The request was a side panel from 1024. K5 asks for two panes on a foldable and a tablet too, so it is drawn from 600.',
      )}`,
  });
}

// ───────────────────────── Layout 14 · Pricing ─────────────────────────
function pricing() {
  const css = `${SS_CSS}
  .pq-plans{display:flex;flex-direction:column}
  .pq-plans .plan>svg{color:var(--ink3)}
  .pq-open{flex-wrap:wrap}
  .pq-more{flex-basis:100%;display:flex;flex-direction:column;gap:8px;align-items:flex-start;font-size:14px;color:var(--ink2);padding-bottom:4px}
  .pq-more>div{display:flex;gap:8px;align-items:center}
  .pq-n{font-size:30px;font-weight:700;letter-spacing:-.02em;line-height:1.08;display:flex;align-items:center;gap:8px}
  .pq-n .slot{font-size:17px;padding:8px 10px}
  .pq-n .rf{font-size:17px}
  .pq-sl{position:relative;height:28px;display:flex;align-items:center}
  .pq-sl::before{content:"";position:absolute;left:0;right:0;height:4px;border-radius:var(--r-full);background:var(--wash)}
  .pq-sl i{position:relative;display:block;height:4px;width:38%;border-radius:var(--r-full);background:var(--ink)}
  .pq-sl b{position:relative;display:block;width:28px;height:28px;margin-left:-14px;border-radius:var(--r-full);background:var(--card);border:1px solid var(--ink3)}
  .pq-two{display:flex;flex-direction:column;align-items:center;gap:4px}
  .pq-bare{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;padding:16px}`;

  const cat = 'platform_retail_catalog_v2';
  const P = (v) => (v === 'fail' ? readFailed('Couldn’t read') : v === 'load' ? sk(72, 17) : peso(cat));
  const LINES = { 'Free Event': 'Included with every event', 'Event Plus': 'Papic credits and the whole Event Hub', 'Event Pro': 'Setnayan AI and no Setnayan mark', 'Event Ultra': 'Your day shared live and kept' };
  const planRow = (name, v = 'ok', { chev = false, open = '' } = {}) =>
    `<div class="plan${open ? ' pq-open' : ''}"><div class="t"><b>${name}</b><span>${LINES[name]}</span></div><div class="p">${name === 'Free Event' ? 'Included' : P(v)}</div>${chev ? ic(open ? 'chevron-up' : 'chevron-down', 18) : ''}${open}</div>`;
  const web = (word, o = {}) => btn(word, { rank: 'main', cls: `web${o.off ? ' off' : ''}`, after: o.after, icon: o.icon });

  // The quiz: three K4 steps on the shared step frame.
  const ansSide = (s = {}) => sideKv('Your answers', [['Planning', s.type || notYet], ['Guests', s.guests || notYet], ['Matters most', s.most || notYet]]);
  const gSlot = slot('guests', 'the visitor’s own pick');
  const qz = (o) => stepScreen({ head: 'Find my plan', ...o });
  const q1 = qz({ c: '1 of 3', pct: 33, q: 'What are you planning?', a: `<div class="ss-opts">${opt('A wedding', true)}${opt('A debut, corporate or gala')}${opt('A birthday, christening or another event')}${opt('A date or hangout')}</div>`, main: web('Continue', { after: 'arrow-right' }), side: ansSide({ type: 'A wedding' }) });
  const q2 = qz({ c: '2 of 3', pct: 66, back: true, q: 'How many guests?', a: `<div class="pq-n">${slot('guests', 'the visitor’s own pick', true)}</div><div class="pq-sl"><i></i><b></b></div>`, main: web('Continue', { after: 'arrow-right' }), side: ansSide({ type: 'A wedding', guests: gSlot }) });
  const q3 = qz({ c: '3 of 3', pct: 100, back: true, q: 'What matters most?', a: `<div class="ss-opts">${opt('The basics are enough')}${opt('Our own photos, music and look')}${opt('Help choosing suppliers', true)}${opt('The day live for those at home')}</div>`, main: web('See my price', { after: 'arrow-right' }), side: ansSide({ type: 'A wedding', guests: gSlot, most: 'Help choosing suppliers' }) });
  const done = { type: 'A wedding', guests: gSlot, most: 'Help choosing suppliers' };
  const others = (v, names) => `<div><div class="lab" style="margin-bottom:6px">Other plans</div><div class="pq-plans">${names.map((n) => planRow(n, v)).join('')}</div></div>`;
  const res = ({ plan = 'Event Pro', v = 'ok', main, sideState = done }) => qz({ pct: 100, back: true, pre: '<div class="lab">Your plan</div>', q: v === 'load' ? sk(150, 24) : plan, a: `${v === 'load' ? sk('80%', 14) : `<p>${LINES[plan]}.</p>`}<div class="pq-n">${plan === 'Free Event' && v !== 'load' ? 'Included' : v === 'fail' ? readFailed('Couldn’t read') : v === 'load' ? sk(120, 30) : peso(cat, true)}</div><p class="q">Paid once, for this event and everyone on it.</p>${others(v, ['Free Event', 'Event Plus', 'Event Pro', 'Event Ultra'].filter((n) => n !== plan))}`, main, under: btn('Change my answers', { rank: 'link' }), side: ansSide(sideState) });
  const rFull = res({ main: web('Get Event Pro', { after: 'arrow-right' }) });
  const rFree = res({ plan: 'Free Event', main: web('Start your event', { after: 'arrow-right' }), sideState: { ...done, most: 'The basics are enough' } });
  const rFail = res({ v: 'fail', main: web('Try again', { icon: 'rotate-cw' }) });
  const rLoad = res({ v: 'load', main: web('Get this plan', { off: true }) });

  // The page itself: /pricing.
  const hero = pubHero({ kick: 'Set na ’yan · Pricing', h1: 'Build your whole event in one place.', sub: 'Everything to plan is included.', photo: 'photo · a real event, guests at their tables', short: true });
  const start = `<div class="pq-two">${web('Start your event')}${btn('Find my plan', { rank: 'link', after: 'arrow-right' })}</div>`;
  const proMore = `<div class="pq-more"><div>${ic('check', 16)}<span>Everything in Event Plus</span></div><div>${ic('check', 16)}<span>Setnayan AI</span></div><div>${ic('check', 16)}<span>No Setnayan mark on your Event Hub</span></div>${btn('Get Event Pro', { after: 'arrow-right' })}</div>`;
  const fine = '<p class="fine">Paid once, for this event and everyone on it. No subscription.</p>';
  const sup = `<div><div class="shead"><h2>For suppliers</h2><span>See supplier plans</span></div></div>`;
  const page = (v = 'ok', open = true) => pubShell({ body: `${hero}${start}<div><div class="shead" style="margin-bottom:8px"><h2>Plans for your event</h2></div><div class="pq-plans">${planRow('Free Event', v, { chev: true })}${planRow('Event Plus', v, { chev: true })}${planRow('Event Pro', v, { chev: true, open: open ? proMore : '' })}${planRow('Event Ultra', v, { chev: true })}</div></div>${fine}${sup}${pubFoot()}` });
  const pFull = page();
  const pEmpty = pubShell({ body: `${hero}<div><div class="shead" style="margin-bottom:8px"><h2>Plans for your event</h2></div><div class="pq-plans">${planRow('Free Event')}</div>${empty({ fact: 'No paid plans on sale right now', action: 'Start your event', icon: 'arrow-right' })}</div>${fine}${sup}${pubFoot()}` });
  const pFail = pubShell({ body: `${hero}${start}<div><div class="shead" style="margin-bottom:8px"><h2>Plans for your event</h2></div><div class="pq-plans">${planRow('Free Event', 'fail', { chev: true })}${planRow('Event Plus', 'fail')}${planRow('Event Pro', 'fail')}${planRow('Event Ultra', 'fail')}</div><div class="rowf" style="margin-top:12px">${btn('Try again', { icon: 'rotate-cw' })}</div></div>${fine}${sup}${pubFoot()}` });
  const pLoad = page('load', false);

  // The lock card (E6): Problem → Solution → preview → price → one button. It names ONE plan.
  const lock = ({ plan, problem, fix, prev, price, per = '', failed = false }) => `<div class="col"><div class="pq-bare"><div class="card pad col-g"><div class="rowf">${ic('lock', 16)}<span class="lab">${plan}</span></div><div class="h2">${problem}</div><p>${fix}</p><div class="ph photo" style="aspect-ratio:16/9"><span class="pl">${prev}</span></div>${kv(plan, `${price}${per}`)}${failed ? btn('Try again', { icon: 'rotate-cw', rank: 'main', cls: 'cta' }) : btn(`Get ${plan}`, { rank: 'main', cls: 'cta' })}</div></div></div>`;
  const lockEv = (v = 'ok') => lock({ plan: 'Event Pro', problem: 'Your Event Hub shows the Setnayan mark', fix: 'Event Pro takes the mark off and adds Setnayan AI.', prev: 'preview · your Event Hub without the mark', price: v === 'fail' ? readFailed('Couldn’t read') : peso(cat), failed: v === 'fail' });
  const lockSup = lock({ plan: 'Plus', problem: `Your plan holds ${count('n', 'TIER_CAPS.serviceCardsTotal')} service cards`, fix: 'Plus holds more cards.', prev: 'preview · your shop with more cards', price: peso('vendor_billing_catalog'), per: ' <span class="q">a month</span>' });

  const W = (title, inner, note = '', o = {}) => frame({ fam: 'pub', title, note, ...o }, inner);
  const PH = 1240;
  return board({
    file: 'layout-pricing.html', title: 'Pricing', kind: 'Layout 14 of 14', css,
    lede: 'Where a person learns what Setnayan costs. The price page lists the plans as rows that open in place. The quiz asks at most three questions, then names ONE plan with its price and one button. Worn by <code>/pricing</code> and <code>/pricing/plan</code>, and by every lock card that names a plan.',
    r0: {
      exists: 'Approved <code>prototypes/pricing_ours_only_2026-10-25/quiz.html</code> and <code>index.html</code> (owner, 25 Oct: “Yes, build this pricing page and the questionnaire into the app”). Shipped: <code>app/(shell)/pricing/page.tsx</code>, <code>plan/_plan-quiz.tsx</code>, prices through <code>lib/event-plans.ts</code> from <code>platform_retail_catalog_v2</code>. <code>pricing_2026-11-20/</code> is proposed, not approved.',
      missing: 'The quiz asks 13 questions before a price; E1 (6 Dec) caps it at 3. A first-visit tour covers the hero and the prices (E2). The result lists items, not one plan. There is no failed-read or loading frame for the result, and the page’s loading draws nothing.',
      delta: 'The approved quiz, cut to three K4 steps, then ONE named plan with its catalogue price and one main button to a real checkout door. The other plans are quiet rows under it. <code>/pricing</code> keeps its order; its plan rows open in place. No tour.',
    },
    proposed:
      section('The price page, in every state', '<code>/pricing</code>. Public pages are <b>light only</b> today (K2.4), so there are no dark frames on this board. One terracotta button on the page. Plan rows open in place; an opened row’s own button is neutral. Every price is a slot read from the catalogue. No tour opens on a first visit (E2).',
        strip(
          W('Full', pFull, 'Hero · ONE main button · a link to the quiz · plan rows (Event Pro opened in place) · fine print · footer.', { h: PH }),
          W('Empty', pEmpty, 'No paid plan is on sale. One honest line, one action. Never a made-up plan.', { h: 900 }),
          W('Failed read', pFail, 'A price that could not be read says so. Never ₱0, never “Free”. Try again is neutral: the page keeps its one main button.', { h: 1150 }),
          W('Loading', pLoad, 'Ghost: the words and plan names show at once; only the prices are grey.', { h: 1100 }),
        )) +
      section('The quiz: three questions, then the price', '<code>/pricing/plan</code>, opened from “Find my plan”. Fill-in · RiseScreen Stack · Move 320 Spring. One question per step, “1 of 3”, Back keeps the answers, and the last button says what comes next. Nothing here is typed, so there is no keyboard frame.',
        strip(
          W('1 of 3 · a choice', q1, 'Answers are rows. The main button sits at the thumb.'),
          W('2 of 3 · a slider', q2, 'The number is the visitor’s own pick. ‹ goes back and keeps it.'),
          W('3 of 3 · a choice', q3, 'The last step names what happens next.'),
          W('Result', rFull, 'ONE named plan, its price read from the catalogue, ONE main button. Other plans are quiet rows.'),
        )) +
      section('The result, in every state', 'The result always names a plan. If the answers need no paid plan, it names Free Event and the button starts the event. If the price could not be read, the page says so and the one button is Try again: nothing is sold without its price.',
        strip(
          W('Full', rFull, 'The button opens the plan’s real checkout door (<code>every-plan-has-a-checkout-door.test.ts</code>).'),
          W('No paid plan needed', rFree, '“Included” is the word. The button is “Start your event”.'),
          W('Failed read', rFail, 'ReadFailed in place of each price.'),
          W('Loading', rLoad, 'Ghost: the plan name and price are grey; the button waits.'),
        )) +
      section('The lock card names one plan (E6)', 'Wherever a locked part is met, the card reads: the problem, the fix, a preview, the price from the catalogue, one button. It names ONE plan, and the name and price are read, never typed. These are signed-in cards, so they are drawn light and dark.',
        strip(
          frame({ fam: 'ev', h: 600, title: 'Host lock', note: 'Reads <code>platform_retail_catalog_v2</code>.' }, lockEv()),
          frame({ fam: 'sup', h: 600, title: 'Supplier lock', note: 'The limit reads <code>TIER_CAPS</code>; the price reads <code>vendor_billing_catalog</code>.' }, lockSup),
          frame({ fam: 'ev', h: 600, title: 'Host lock · failed read', note: 'The price says “Couldn’t read” and the one button is Try again.' }, lockEv('fail')),
          frame({ fam: 'ev', dark: true, h: 600, title: 'Host lock' }, lockEv()),
          frame({ fam: 'sup', dark: true, h: 600, title: 'Supplier lock' }, lockSup),
        )) +
      section('Every screen size (K5)', 'No rail on public pages. From 600 px the page keeps a 720 px column and the main button is its own width. A plan row reads name left, price right, so nothing sits on a fold. The quiz splits into two panes from 600 px: the answers so far on the left, the step on the right.',
        strip(
          W('Full', pFull, '', { size: 'p320', h: 1230 }),
          W('Full', pFull, 'A row reads name left, price right. Nothing sits on the fold.', { size: 'fold', h: 1140 }),
          W('Full', pFull, '', { size: 't1024', h: 1180 }),
          W('Full', pFull, 'Desktop: a 720 px column. The top bar shows its links.', { size: 'd1280', h: 1180 }),
        ) +
        strip(
          W('Result', rFull, '', { size: 'p320', h: 760 }),
          W('Result', rFull, 'Foldable open: answers left, the plan right.', { size: 'fold' }),
          W('Result', rFull, '', { size: 't1024' }),
          W('3 of 3', q3, '', { size: 'd1280' }),
        )),
    now: nowShots([
      ['pricing', '<code>/pricing</code> today (375, light): a first-visit tour sits on top of the hero.'],
      ['pricingpop', 'The tour’s second step covers the prices.'],
      ['plan', '<code>/pricing/plan</code> today (375, light): “1 of 13”, a dropdown and a large empty screen.'],
    ]) + `<div class="notes"><h3>What the audit found (6 Dec)</h3>${li(
      'P1 · A three-step first-visit tour covers the hero and the prices on load. It is the worst layout shift on the public pages.',
      'P1 · Thirteen quiz steps before a price; large empty screens; a serif title.',
      'P1 · “Included” and the prices are small and gold; the hero button is a small pill.',
      'P2 · The “Event type” dropdown opens with no backdrop.',
      'P3 · Eight ⓘ notes open inline on the price page.',
      'Loading: <code>loading.tsx</code> returns nothing.',
    )}</div>`,
    notes: `${covers('pricing')}
      <h3>Rules this board follows</h3>${li(
        'E1 (6 Dec): at most 3 questions, then the price. E2: no automatic first-visit tour. E6: a lock names ONE plan, read from the catalogue.',
        'K4: one question per step; the main button at the thumb names what happens next; Back keeps input; it ends on a result with one main button.',
        'K1 and Part H: one terracotta button per page. An opened row’s button is neutral; other plans are rows, not buttons.',
        'Money is read, never typed: every amount is a slot from <code>platform_retail_catalog_v2</code> or <code>vendor_billing_catalog</code>, formatted by <code>lib/php.ts</code>.',
        'Law 7: an unread price says “Couldn’t read”. Never ₱0, never “Free”, never blank.',
        'Part I: one hero number (the plan’s price), hairline rows, no icon tiles, no gold text.',
        'K2.4: public pages are light only. K5: 720 px column from 600 px; two panes for the quiz.',
        'Plan names only: Free Event · Event Plus · Event Pro · Event Ultra, and Free · Plus · Pro · Ultra for suppliers.',
      )}
      <h3>What it removes</h3>${li(
        'The first-visit tour on <code>/pricing</code>.',
        'Ten of the thirteen quiz questions, and the explainer line under each question.',
        'The item-by-item result with a total and the “what Setnayan does for you” block before the price.',
        'The serif display font and the gold price text.',
        'The eight inline ⓘ notes: a row opens in place and says what is in it.',
        'The “Event type” dropdown with no backdrop: the answers are rows.',
      )}
      <h3>Open questions for the owner</h3>${li(
        '<b>Which three questions.</b> E1 sets the cap, not the questions. Drawn: the approved quiz’s first two (event type, guests) and one new question, “What matters most?”, whose four answers map to Free Event, Event Plus, Event Pro and Event Ultra by what each plan carries.',
        '<b>The guest count changes no price today.</b> It was the owner’s ask on 25 Oct. Keep it, or drop to two questions?',
        '<b>The result’s button for a visitor with no event.</b> Drawn as “Get Event Pro”, which asks for sign-in and opens the event’s plan screen. Should it be “Start your event” first?',
        '<b>Two prices.</b> Some items are cheaper while an event is being set up. The result shows one price slot. Which price does it read?',
        '<b>“Music Maker”</b> is still a row on <code>/pricing</code> but is a retired product. Not drawn.',
        '<b>Signed-in plan screens.</b> <code>/vendor-dashboard/subscription</code> and <code>/dashboard/[eventId]/studio/website-pro</code> sit in this layout. They wear the same plan rows inside their own shell; only their lock card is drawn here.',
        '<b>Dark.</b> Not drawn for the public pages (K2.4). HOUSE § 12 #1, the dark palette for public pages, is still open.',
      )}`,
  });
}

export const LAYOUTS_B = [joinAccept, stepSetup, makerTool, pricing];
