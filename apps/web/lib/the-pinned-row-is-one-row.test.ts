/**
 * the-pinned-row-is-one-row.test.ts — 🔒 ON SCROLL, EACH MENU PINS ONE ROW, AND THE ROW KEEPS ITS SELECTOR.
 *
 * Owner 2026-10-27 (DECISION_LOG "PINNED ROWS ON SCROLL — ONE ROW PER MENU (Guests B · Home A · Suppliers A)" and
 * "PINNED ROWS KEEP THEIR SELECTORS — SIMPLIFIED"; verbatim "pinned approve", "On the pinned the selectors should stay
 * but simplified"; prototype `prototypes/guests_pinned_row_2026-10-27/`):
 *
 *   · GUESTS — the sticky block is ONE 44-px row. Its pinned face is `List · Map` (the shipped pill, small, words only —
 *     no Settings) · the three reply doors (the SAME `data-reply-filter` doors as the strip) · `Invite N ›` (the SAME
 *     `/guests/send` door). The Replies strip (%, bar, +1s, Excel, ⓘ) is OUT of the sticky block — it scrolls. The
 *     summary face lies over the full pill (absolute), so the block's in-flow height never changes.
 *   · GUESTS, AMENDED (owner 2026-10-27, "APPROVED — GUESTS CAROUSEL STYLE A": "Pinned row: List · Map · ✓ ✕ ? · ⚙
 *     (no Invite), pins once"): at rest the first row is NOT sticky — it scrolls away with the summary carousel under it;
 *     once the carousel has gone the block pins (fixed, in a holder that keeps its height). No Invite in the pinned row.
 *   · GUESTS, AMENDED AGAIN (owner 2026-10-30, iPhone app: *"The menu does not work properly"* · *"Seat ls should be pinned
 *     on top row and on map and 3d"* → *"Like this one"*): the full pill (the segmented `Guests | Seats ▾ | March`) is GONE
 *     from every view. There is ONE face — `[Page · View ▾] · counts · ⋯ · ⚙` — and the block is pinned (fixed, in its
 *     holder) from the start on every view; "pins once" no longer applies, because there is nothing to swap.
 *   · HOME — the cover band pins with a NEGATIVE top; stuck, one line `<names> · <date> · ⚙`. No selector; the ⚙
 *     (Event Settings) is its one control — ONE mount at the band's right end, drawn AT REST too (owner 2026-10-29,
 *     *"keep it there"*), the pinned line leaving it room.
 *
 * ⚙ EVERY PINNED ROW ENDS WITH ITS MENU'S ⚙ (owner 2026-10-27, "EVERY MENU'S ⚙ RIDES ITS PINNED ROW TOO" and "THE
 * PINNED ROW IS THE APP-WIDE TEMPLATE": selector or name line · counts · one action · ⚙). Guests' ⚙ is ONE mounted
 * button both faces show (the summary face stops short of it), so `every-menu-has-one-settings-button` still counts one.
 * Suppliers' ⚙ is the same mounted button at rest and pinned (the row IS the pinned row).
 *
 * Sabotage (2026-10-27, ⚙ ends, each reverted): Guests ⚙ moved before the pill · `data-has-gear` dropped · the face's
 * `right: 52px` → 0 · Home's ⚙ removed · a second control in Home's line · Suppliers ⚙ removed · a control after
 * Suppliers ⚙ — each red.
 *   · SUPPLIERS — only `Find · Build · Booked · ⚙` pins; the date · place line is plain content above it and scrolls away.
 *
 * Sabotage (2026-10-28, pins once — each reverted): `.stick.pinned` sticky again at rest on the List · an Invite link put
 * back in the summary face · the swap read off the pill instead of the carousel — each red.
 * Sabotage (2026-10-27, each reverted): the counts strip moved back inside `data-guests-stick` → Guests test red;
 * `pinSeg('share', 'Settings')` added to the pinned face → Guests test red; `pinSeg('map', …)` removed → red;
 * `{factsSlot}` moved back inside `data-suppliers-stick` → Suppliers test red; a `<button>` added to the Home pin → red.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { stripComments } from '@/lib/strip-comments';
import { guestRow, renderGuestsScreen } from '@/app/dashboard/[eventId]/guests/_components/render-guests-screen';

const APP = join(process.cwd(), 'app', 'dashboard', '[eventId]');
const read = (...p: string[]) => stripComments(readFileSync(join(APP, ...p), 'utf8'));
const count = (s: string, needle: string | RegExp) =>
  typeof needle === 'string' ? s.split(needle).length - 1 : (s.match(needle) ?? []).length;

test('Guests — ONE row on every view, pinned from the start: the one menu · ✓ ✕ ? · ⚙, no Invite; the carousel scrolls', async () => {
  const guests = [
    guestRow({ role: 'bride', rsvp_status: 'attending', custom_tags: [] } as never),
    guestRow({ role: 'groom', side: 'groom', rsvp_status: 'attending', custom_tags: [] } as never),
    ...Array.from({ length: 5 }, (_, i) => guestRow({ first_name: `Ask${i}`, invitation_sent_at: null, custom_tags: [] } as never)),
  ];
  const html = await renderGuestsScreen({ guests, setup: React.createElement('p', null, 'the sheet rows') });
  const at = html.indexOf('data-guests-stick=""');
  const stripAt = html.indexOf('data-roster-counts');
  assert.ok(at > -1 && stripAt > at, 'the pinned block or the summary carousel is gone');
  const stick = html.slice(at, stripAt);
  // The block sits in its holder (the holder keeps its height in the flow while the block is pinned).
  assert.ok(html.lastIndexOf('data-guests-stick-hold=""', at) > -1, 'the pinned block lost its holder — pinning would move the list');

  // ONE ROW: nothing of the carousel rides in the pinned block — and no Invite (it lives on the To invite card).
  for (const piece of ['data-replied-ring', 'data-plus-filter', 'gs-replied-pct', 'data-snap-carousel', 'data-requests-door', 'Excel']) {
    assert.equal(count(stick, piece), 0, `"${piece}" is pinned again — the pinned block is one row`);
  }
  assert.equal(count(stick, 'guests/send'), 0, 'Invite rides in the pinned row — the approved row is menu · ✓ ✕ ? · ⚙');
  assert.equal(count(stick, 'data-roster-to-invite'), 0, 'a to-invite door rides in the pinned row');

  // ONE face (owner 2026-10-30): no segmented pill, no second face — the one menu ("Guests · List ▾"), the three reply
  // doors, nothing else pressable; no Settings.
  assert.equal(count(stick, /data-guests-segmented|data-guests-seg=|<nav\b/g), 0, 'the segmented Guests | Seats | March pill is back');
  assert.equal(count(stick, 'data-guests-pin-face="summary"'), 1, 'the row is not ONE face');
  const faceAt = stick.indexOf('data-guests-pin-face="summary"');
  const face = stick.slice(faceAt, stick.indexOf('data-guests-view-rounds', faceAt));
  // 🎚 1 Dec 2026 (simpler event dashboard, frames G1 · G4): the `View ▾` retired — the row names its place. This event
  // seats nobody (List · Map only), so the place is the one word "Guests", no control (G4).
  assert.equal(count(face, 'data-guests-pin-menu=""'), 0, 'the retired View ▾ is back in the pinned row');
  assert.match(face, /data-guests-place-word="">Guests</, 'the pinned row does not say where you are ("Guests")');
  assert.doesNotMatch(face, />Settings<|data-guests-seg="share"/, 'Settings rides in the pinned row');
  const doors = [...face.matchAll(/data-reply-filter="(\w+)"/g)].map((m) => m[1]);
  // 👥 Guests redesign (owner 20 Nov 2026, drawing §1: "Top row holds three things: the view picker, Select, Settings")
  // — the List's ✓ ✕ ? left the row for the summary IN WORDS under it (the same doors, `data-reply-filter`).
  assert.deepEqual(doors, [], 'the List’s ✓ ✕ ? icons are back in the pinned row — they are words under it now');
  assert.ok(html.slice(stripAt).includes('data-reply-filter="attending"'), 'the reply doors are gone from the List altogether');
  assert.equal(count(face, /<(a|button)\b/g), doors.length, 'the pinned face holds a control besides its place and ✓ ✕ ?');

  // ⚙ THE ROW ENDS WITH ITS ⚙ — exactly one in the pinned block, not in the face, the first row's last control.
  assert.equal(count(stick, 'data-menu-settings="guests"'), 1, 'the Guests pinned block does not hold exactly one ⚙');
  assert.equal(count(face, 'data-menu-settings'), 0, 'the face mounts its own ⚙ — two buttons for one door');
  const firstRowAt = stick.indexOf('data-first-row=""');
  assert.ok(firstRowAt > -1 && firstRowAt < faceAt, 'the face is not inside the first row');
  const gearAt = stick.indexOf('data-menu-settings="guests"');
  assert.ok(gearAt > faceAt, 'the ⚙ is not after the menu — the row does not end with it');
  const afterGear = stick.slice(gearAt);
  assert.ok(/^[^]*?<\/button><\/span><\/div>/.test(afterGear), 'something sits after the ⚙ in the first row');
  assert.equal(count(afterGear.slice(0, afterGear.search(/<\/button><\/span><\/div>/)), /<(a|button)\b/g), 1, 'the ⚙ is not the row\'s last control');

  // Same box on every view: 8 + 44 + 8, one line that never wraps; the face is IN the flow (nothing laid over another).
  const css = readFileSync(join(APP, 'guests', '_components', 'guests-screen.module.css'), 'utf8');
  assert.match(css, /\.stick\.pinned \{\s*padding: 8px 0;/, 'the pinned block is not 8 + 44 + 8');
  assert.match(css, /\.topRow \{[^}]*height: 44px;[^}]*flex-wrap: nowrap;/, 'the row is not one 44-px line');
  assert.doesNotMatch(css.slice(css.indexOf('.face {'), css.indexOf('}', css.indexOf('.face {'))), /position: absolute/, 'the face is laid over something again');

  // 📌 PINNED FROM THE START, EVERY VIEW: fixed under the bar in its holder's column; the holder keeps its height.
  assert.match(css, /\.stick\.pinned\[data-pinned\] \{\s*position: fixed;\s*top: var\(--gs-top, 0px\);/, 'the row does not pin under the bar');
  assert.doesNotMatch(css, /\.screen\[data-guests-screen='list'\] \.stick\.pinned \{\s*position: relative;/, 'the List’s row scrolls away at rest again');
  assert.match(css, /\.stickHold \{\s*min-height: var\(--gs-stick-h/, 'the holder does not keep the pinned block’s height');
  const screen = read('guests', '_components', 'guests-screen.tsx');
  assert.match(screen, /st\.setAttribute\('data-pinned', ''\);/, 'the screen does not pin the row');
  assert.doesNotMatch(screen, /getBoundingClientRect\(\)\.bottom <= bar/, 'the row waits for the carousel to leave again — it would wear two faces');
});

test('Suppliers — ONE row pins, the same at rest: ‹ Suppliers or Find suppliers · ⚙; the date · place line scrolls away above it', () => {
  // Owner 2026-10-30 "all yes" (DECISION_LOG "ONE SELECTOR FOR EVERY PAGE") made it one dropdown; owner 2026-11-17 three
  // plain steps; owner 1 Dec 2026 ("Approve it", drawing `event_dashboard_simpler_2026-12-01` S1) — no steps: the face is
  // booked + still needed, so the row holds ‹ Suppliers inside Find or Build, Find suppliers on the face (desktop), and ⚙.
  const src = read('vendors', '_components', 'services-takeover.tsx');
  const at = src.indexOf('data-suppliers-stick=""');
  assert.ok(at > -1, 'the pinned row is gone');
  const open = src.lastIndexOf('<div', at);
  // Owner 3 Dec 2026: the ⚙ is built once (`const gear`, the one MenuSettingsButton mount) and drawn in the title row on
  // Find | My list, and in the pinned row inside Builds — so the pinned row still ends with it.
  assert.match(src, /const gear = settingsSlot \? \(\s*<MenuSettingsButton menu="suppliers"/, 'the ⚙ is no longer the one shared mount');
  const close = src.indexOf('{gear}', at);
  assert.ok(close > at, 'the pinned row lost its ⚙');
  const stick = src.slice(open, close);
  assert.match(stick, /className="[^"]*\bsticky\b/, 'the selector row is not sticky');
  assert.equal(count(stick, /<PickMenu\b/g), 0, 'a dropdown is back on the Suppliers row');
  assert.equal(count(stick, /data-sup-steps=""/g), 0, 'the retired step row is back on the pinned row');
  assert.equal(count(stick, /<nav\b[^>]*data-sup-back=""/g), 1, 'the pinned row lost its one way back');
  assert.equal(count(src, /<ISegmented\b|<ISeg\b|data-sup-face/g), 0, 'a segmented row (or the face laid over it) is back');
  assert.equal(count(stick, '{factsSlot}'), 0, 'the date · place line is pinned again — two rows');
  const facts = src.indexOf('{factsSlot}');
  assert.ok(facts > -1 && facts < open, 'the date · place line must sit above the pinned row, as plain content');

  // ⚙ The row ENDS with Suppliers ⚙ (owner 2026-10-27, "SUPPLIERS GETS ITS ⚙" + "EVERY MENU'S ⚙ RIDES ITS PINNED ROW
  // TOO"): the row is the menu's first row, and after the ⚙ nothing else before </div>.
  const rowEnd = src.indexOf('\n      </div>', close);
  const tail = src.slice(close, rowEnd);
  // (The opening tag is read to its end: the 3 Dec row carries the D1 switch rule, so it runs longer than 400 chars.)
  assert.match(src.slice(open, src.indexOf('\n      >', at)), /data-first-row=""/, 'the pinned row is not marked as the menu’s first row');
  assert.ok(tail.startsWith('{gear}'), 'the pinned row does not end with Suppliers ⚙');
  assert.equal(count(tail.slice('{gear}'.length), /<(?!\/)[A-Za-z]|\{[A-Za-z]/g), 0, 'something is drawn after the ⚙');
});

test('Home — the cover pins as one line: names · the numbers · ⚙, the ⚙ drawn at rest too', async () => {
  const band = read('_components', 'home-cover-band.tsx');
  assert.match(band, /\bsticky top-\[calc\(var\(--home-bar\)-var\(--home-band-h\)\+52px\)\]/, 'the cover band does not pin with a negative top');
  // 🔢 Since 3 Dec 2026 ("TODAY, PLANNED SIMPLY") the line carries the numbers (handed in by the band) and the date left
  // it — the band's eyebrow already says it. The facts' own doors are held by lib/today-glance.test.ts (6).
  // 🪪 …plus the couple's logo tile at its left end (owner 3 Dec 2026, "Your logo" drawing v2 — "the same tile rides the
  // pinned line at 28 px"): the ONE other control, passed in, never drawn by the pin itself.
  assert.match(band, /<HomeCoverPin name=\{cover\.name\} gear=\{gear\} logo=\{logo \? <LogoTile eventId=\{logo\.eventId\} face=\{logo\.face\} pinned \/> : null\}\s+facts=\{card \? <HomeGlancePinFacts /);
  assert.match(read('_components', 'home-first-screen.tsx'), /<HomeCoverBand [^>]*settingsFor=\{eventSettings \|\| helperSettings \? eventId : undefined\}/, 'the Home does not hand its band the ⚙');
  const pin = read('_components', 'home-cover-pin.tsx');
  assert.doesNotMatch(pin, /<button\b|<Link\b|<select\b|<nav\b|<a\b|ActionButton|MenuSettingsButton/, 'the Home pin grew a control of its own — its ⚙ is the band’s one mount, its doors are handed in');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { HomeCoverBand } = await import('@/app/dashboard/[eventId]/_components/home-cover-band');
  const html = renderToStaticMarkup(
    React.createElement(HomeCoverBand, { cover: { name: 'Cale & Ice', eyebrow: 'Wedding · 5 Dec 2026', shortDate: 'Dec 5' }, settingsFor: 'e1' }),
  );
  assert.match(html, /<span data-home-cover-pin=""[^>]*\bh-\[52px\]/, 'the pinned line is not one 52-px line');
  // <names>, then room for the ⚙ — with no numbers handed in (the loading screen, this bare band) it holds no control.
  const line = /<span data-home-cover-pin="[^"]*"[^>]*>(.*?)<\/span><\/span>/.exec(html);
  assert.ok(line, 'no pinned line drawn');
  assert.match(line![1]!, /Cale &amp; Ice$/, 'the pinned line is not <names>');
  assert.match(line![0], /^<span data-home-cover-pin=""[^>]*\bpr-\[54px\]/, 'the pinned line runs under the ⚙ — it leaves it no room');
  // ⚙ ONE control in the band, the LAST thing drawn (its right end), and NEVER hidden at rest (owner 2026-10-29).
  assert.equal(count(html, /<(a|button)\b/g), 1, 'the band holds another control besides its ⚙');
  assert.equal(count(html, /data-menu-settings="home"/g), 1, 'the band does not draw Home’s ⚙ exactly once');
  const gear = /<span data-home-settings-gear="" class="([^"]*)">(.*)<\/span><\/div>$/.exec(html);
  assert.ok(gear, 'Home’s ⚙ is not the band’s last element — it is not at the right end');
  const cls = gear![1]!.split(/\s+/);
  for (const c of ['absolute', 'bottom-1', 'right-4']) assert.ok(cls.includes(c), `the ⚙ is not on the pinned line’s spot (bottom 52 px, right end) — no ${c}`);
  // 🎴 On the event card (Home redraw 2026-11-02) the same ONE ⚙ sits by the name at rest and rides the pinned line once
  // stuck — its stuck seat is still the pinned line's right end.
  const card = stripComments(readFileSync(join(APP, '_components', 'home-settings-gear.tsx'), 'utf8'));
  assert.match(card, /top-\[18px\] group-data-\[collapsed\]\/cover:bottom-1 group-data-\[collapsed\]\/cover:top-auto/, 'on the card, the ⚙ does not ride the pinned line once stuck');
  assert.doesNotMatch(gear![1]!, /\binvisible\b|\bhidden\b|opacity-0/, 'Home’s ⚙ is hidden at rest — the owner asked to keep it there');
  assert.match(gear![2]!, /<button[^>]*aria-label="Event settings"/, 'the ⚙ is not named "Event settings"');
  // The loading screen's band (no event to open) draws no ⚙ and leaves no room for one.
  const loading = renderToStaticMarkup(React.createElement(HomeCoverBand, { cover: { name: 'Cale & Ice', eyebrow: 'Wedding', shortDate: 'Dec 5' } }));
  assert.equal(count(loading, /<(a|button)\b/g), 0, 'the loading band draws a control');
  assert.doesNotMatch(loading, /pr-\[54px\]/, 'the loading band leaves room for a ⚙ it does not draw');
  // 🪪 With the logo: the band's controls are the ⚙ and the logo tile twice (at rest · pinned), and the pinned line's one
  // control is that tile, ahead of <names> · <date>.
  const withLogo = renderToStaticMarkup(
    React.createElement(HomeCoverBand, {
      cover: { name: 'Cale & Ice', eyebrow: 'Wedding · 5 Dec 2026', shortDate: 'Dec 5' },
      settingsFor: 'e1',
      logo: { eventId: 'e1', face: { src: null, initials: 'CI' } },
    }),
  );
  assert.equal(count(withLogo, /<(a|button)\b/g), 3, 'the band holds a control besides its ⚙ and its logo tile');
  assert.equal(count(withLogo, /data-logo-tile="band"/g), 1);
  const pinAt = withLogo.indexOf('<span data-home-cover-pin');
  const pinned = withLogo.slice(pinAt, withLogo.indexOf('data-home-settings-gear', pinAt));
  assert.ok(pinAt >= 0 && pinned.length > 0, 'no pinned line drawn with the logo');
  assert.equal(count(pinned, /<(a|button)\b/g), 1, 'the pinned line holds a control besides its logo tile');
  const tile = /<button[^>]*data-logo-tile="pinned"[^>]*>/.exec(pinned);
  assert.ok(tile && /\binvisible\b/.test(tile[0]) && /group-data-\[collapsed\]\/cover:visible/.test(tile[0]), 'the pinned tile is pressable before the band has pinned');
  assert.ok(pinned.indexOf('data-logo-tile') < pinned.indexOf('Cale &amp; Ice'), 'the tile is not ahead of the names');
});

/*
 * 📌 THE SHARED PINNED ROW (owner 2026-10-28 — People first, "People and Groups approved"; part 2 mounts the SAME
 * component on Events, Memories and Discover). `app/_components/pinned-row/pinned-row.tsx` is the one row: picker ▾ ·
 * count doors · ONE action · ⚙. ONE LINE AT 390: the row is a 44-px box that never wraps — the doors are the part that
 * gives (they shrink and clip, never push the action or the ⚙ to a second line). The Playwright walk in
 * `/dev/people-lab` measures the same at 375 and 390 (the row's box is 44 px tall, its action and ⚙ on its line).
 *
 * Sabotage (2026-10-28, each reverted): the action's `iconOnly={tight}` removed → red; `flex-wrap: wrap` on `.pin` → red; `height: 44px` → `min-height` → red; the
 * doors' `min-width: 0` dropped → red; People drawing its own row instead of `<PinnedRow` → red.
 */
test('the shared pinned row is ONE line — 44 px, never wraps, the doors give way — and People wears it', () => {
  const css = readFileSync(join(process.cwd(), 'app', '_components', 'pinned-row', 'pinned-row.module.css'), 'utf8');
  const rule = (sel: string) => {
    const m = new RegExp(`(?:^|\\n)${sel.replace('.', '\\.')} \\{([^}]*)\\}`).exec(css);
    assert.ok(m, `${sel} is gone from the shared row's stylesheet`);
    return m[1]!;
  };
  const pin = rule('.pin');
  assert.match(pin, /\bheight: 44px;/, 'the pinned row is not a 44-px box');
  assert.doesNotMatch(pin, /min-height/, 'the pinned row may grow past 44 px');
  assert.match(pin, /flex-wrap: nowrap;/, 'the pinned row may wrap to a second line');
  assert.match(pin, /white-space: nowrap;/);
  const doors = rule('.pinDoors');
  assert.match(doors, /min-width: 0;/, 'the doors cannot shrink — they push the action and the ⚙ off the line');
  assert.match(doors, /overflow: hidden;/);
  assert.match(rule('.pinAct'), /flex: 0 0 auto;/, 'the action can be squeezed');
  assert.match(rule('.pinPick'), /flex: 0 0 auto;/, 'the picker can be squeezed');
  // 📏 The fit pass (measured 2026-10-28: at 375 "1 asking you" was cut to "1 asl" beside a worded Invite): when the
  // doors overflow, the action drops to its icon — before paint — and tries the word again once the row grows.
  const row = stripComments(readFileSync(join(process.cwd(), 'app', '_components', 'pinned-row', 'pinned-row.tsx'), 'utf8'));
  assert.match(row, /useLayoutEffect\(/, 'the fit pass does not run before paint');
  assert.match(row, /box\.scrollWidth > box\.clientWidth/, 'the fit pass does not measure the doors overflowing');
  assert.equal((row.match(/iconOnly=\{tight\}/g) ?? []).length, 2, 'the action does not drop to its icon when the doors overflow');
  const people = stripComments(readFileSync(join(process.cwd(), 'app', 'dashboard', '(account)', 'people', '_components', 'people-pinned-row.tsx'), 'utf8'));
  // 🔁 2 Dec 2026 (owner, "MY HOME SIMPLER: YES TO ALL 10", answer 8): People's row became the page's top — the shared
  // `AccountListTop` (your name · People · count · sliders · ⚙), drawn with the shared door piece (`PinDoor`), never a copy.
  assert.match(people, /<AccountListTop\b/, 'People draws its own top instead of the shared one');
  assert.match(people, /<PinDoor\b/, 'People’s count is no longer the shared door');
  assert.doesNotMatch(people, /className=\{?[^>]*\bpin(Door|Act|Doors)\b/, 'People re-draws a piece of the shared row');
});
