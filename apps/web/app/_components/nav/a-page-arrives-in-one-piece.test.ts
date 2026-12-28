/**
 * a-page-arrives-in-one-piece.test.ts — NOTHING FROM THE NEW PAGE BEFORE ITS ENTRANCE HAS FINISHED, NOTHING FROM THE
 * OLD PAGE AFTER (owner 9 Dec 2026: *"when we transfer to a different page, there seems to be an inconsistent
 * transition where some elements load on screen when the transition to that hasn't finished yet."*).
 *
 * Measured first in the motion lab (frame log, 390 px, Chromium, every animation slowed 10x and again at real speed):
 *   · a "deeper" link: at the TAP the page still on screen dropped to opacity 0 and replayed the push (the html mark
 *     re-timed it), and ~400 ms after the new page landed it faded in a SECOND time (the mark's timed clear);
 *   · a bottom-bar tab: when the slide ended, `html:active-view-transition` stopped matching and the template rise
 *     started — a second fade after every slide;
 *   · a layer drawn into <body> (the thumb rows) stood at full opacity on the new page's first frame while the page
 *     itself was at opacity 0.
 *
 * Held here (one rule — lib/page-arrival.ts):
 *   1. no stylesheet rule times a page's entrance off <html> state; the arriving page carries it on itself;
 *   2. every shell template wears `PageEnter`, which decides the entrance ONCE, on its first render;
 *   3. every View Transition that moves a page registers itself as the arrival (`holdArrival`), and the tab slide
 *      never fakes an arrival with the old page;
 *   4. every file that draws into <body> either waits for the arrival (`lib/page-arrival` / `PageLayer`), is started
 *      by a parent that waits, or is listed below as opening only on a press — a NEW body layer must say which;
 *   5. the timing itself: the entrance taken, the push note's life, and the waits, run against stand-in documents.
 *
 * 🛡 SABOTAGE (seen RED once each, 9 Dec 2026, then restored): the `:where(html[data-sn-push='fwd'])` rule put back
 * (1) · `<div className="sn-page-enter">` back in the event template (2) · `holdArrival(vt.finished)` dropped from
 * `BarSetSlide` (3) · `afterPageArrives` replaced by two frames in `ThumbDock` (4) · `takeEntrance` letting a push
 * win over a running slide (5).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');
const code = (rel: string) => stripComments(read(rel));

function files(dir: string, keep: (rel: string) => boolean, out: string[] = []): string[] {
  for (const name of readdirSync(join(WEB, dir))) {
    const rel = `${dir}/${name}`;
    if (name === 'node_modules' || name.startsWith('.') || rel === 'app/dev') continue;
    if (statSync(join(WEB, rel)).isDirectory()) files(rel, keep, out);
    else if (keep(rel)) out.push(rel);
  }
  return out;
}
const isSource = (rel: string) => /\.(tsx|ts)$/.test(rel) && !/\.test\.tsx?$/.test(rel) && !/\.lab\.tsx$/.test(rel);
const SOURCES = [...files('app', isSource), ...files('components', isSource)];
const WAITS = /from '@\/lib\/page-arrival'|from '@\/components\/page-layer'/;

test('1 · no stylesheet rule times a page entrance off <html> state', () => {
  for (const rel of files('app', (r) => r.endsWith('.css'))) {
    const css = stripComments(read(rel));
    for (const m of css.matchAll(/([^{}]*\.sn-page-enter[^{}]*)\{/g)) {
      const selector = m[1]!.trim();
      assert.doesNotMatch(
        selector,
        /\bhtml\b|:root|:active-view-transition/,
        `${rel}: "${selector}" re-times the page ALREADY on screen whenever that state changes — the arriving page decides its entrance on itself (data-enter, PageEnter)`,
      );
    }
  }
  const css = stripComments(read('app/globals.css'));
  assert.match(css, /\.sn-page-enter\[data-enter='slide'\] \{ animation: none; \}/, 'a page that arrives inside a slide plays a rise of its own as well');
});

test('2 · every shell template wears PageEnter, and it decides the entrance once', () => {
  const templates = files('app', (r) => /\/template\.tsx$/.test(r));
  assert.ok(templates.length >= 4, 'the shell templates are gone');
  for (const t of templates) {
    if (!code(t).includes('sn-page-enter') && !code(t).includes('PageEnter')) continue; // a template with no entrance
    assert.match(code(t), /<PageEnter\b/, `${t} wraps its page in a hand-made entrance`);
  }
  for (const rel of SOURCES) {
    if (rel === 'components/page-enter.tsx') continue;
    assert.doesNotMatch(code(rel), /className="sn-page-enter"/, `${rel} draws its own .sn-page-enter — only PageEnter does`);
  }
  const enter = code('components/page-enter.tsx');
  assert.match(enter, /useState<Entrance>\(takeEntrance\)/, 'the entrance is no longer taken once, on the first render');
  assert.match(enter, /data-enter=\{entrance\}/);
  assert.match(enter, /useEffect\(\(\) => \{\s*clearPush\(\);/, 'the push note outlives the page it was for');
  // Content streaming in after the page mounted: one rule decides it (a-swap-is-not-a-second-arrival.test.ts).
  assert.match(enter, /settleStreamedSwap\(el, records, seen\)/, 'content streaming in after the page mounted pops in again');
});

test('3 · every slide is the arrival, and a slow route is never faked with the old page', () => {
  for (const rel of SOURCES) {
    const src = code(rel);
    const starts = (src.match(/startViewTransition!?\(/g) ?? []).length;
    if (!starts) continue;
    const holds = (src.match(/holdArrival\(vt\.finished\)/g) ?? []).length;
    assert.equal(holds, starts, `${rel}: a View Transition that does not register as the arrival — the new page's <body> layers would show mid-slide`);
  }
  const ctl = code('app/_components/nav/nav-slide-controller.tsx');
  assert.match(ctl, /if \(tooSlow\) vt\.skipTransition\(\);/, 'the tab slide slides the old page into itself again when the route is slow');
  assert.doesNotMatch(ctl, /dataset\.snPush/, 'the push is marked on <html> again');
  assert.match(
    ctl,
    /tooSlow = true;[\s\S]{0,400}?delete document\.documentElement\.dataset\.snNavDir;[\s\S]{0,40}?noteTabArrival\(dir\);[\s\S]{0,40}?resolve\(\);/,
    'a skipped slide keeps its slide mark (or leaves no side to come from), so the late page lands with no entrance of its own',
  );
});

/** Draws into <body> only after a press (a sheet, a menu, a picker, a confirm, a toast after an action, a drag
 *  ghost), or into a slot / frame it is handed — never on a page's arrival. A new file belongs here only if that is
 *  true; a layer that shows by itself when its page opens waits instead (`afterPageArrives`, `usePageArrived`,
 *  `PageLayer`). An entry that stops drawing into <body>, or starts waiting, must leave the list. */
const OPENS_ON_PRESS = new Set([
  // Why a shop was not saved, after the press on its card's icon.
  'app/(shell)/explore/_components/save-vendor-button.tsx',
  'app/[slug]/_components/editorial/open-up-layer.tsx',
  'app/[slug]/_components/story/story-suppliers.tsx',
  'app/_components/account-switcher/account-switcher.tsx',
  'app/_components/auth/sign-in-here-panel.tsx',
  'app/_components/cake-maker/cake-plus.tsx',
  'app/_components/ring-maker/ring-plus.tsx',
  // 👜 The Bag Maker's designer, opened from the ＋ tile, the invite card or her design card — a press each time.
  'app/_components/bag-maker/bag-plus.tsx',
  'app/_components/bouquet-maker/bouquet-plus.tsx',
  // 📝 "Picked up where you left off · Start fresh" — drawn only inside a maker the couple opened with a press.
  'app/_components/maker-design-draft.tsx',
  'app/_components/calendar.tsx',
  'app/_components/chat/decision-panel.tsx',
  'app/_components/confirm-dialog.tsx',
  'app/_components/date-sheet.tsx',
  'app/_components/explain-open.tsx',
  'app/_components/file-upload.tsx',
  'app/_components/frontdoor/discover-add-own.tsx',
  'app/_components/frontdoor/discover-category-sheet.tsx',
  'app/_components/gallery/gallery-lightbox.tsx',
  'app/_components/home/HomeOverlays.tsx',
  'app/_components/inspector/inspector-column.tsx',
  'app/_components/memories/memories-select-sheets.tsx',
  'app/_components/memories/photo-select-bar.tsx',
  'app/_components/menu-settings-button.tsx',
  'app/_components/notices/notices.tsx',
  'app/_components/picked/picked-shell.tsx',
  'app/_components/qr-card.tsx',
  'app/_components/rise/rise-screen.tsx',
  'app/_components/sheet.tsx',
  'app/_components/side-panel.tsx',
  'app/_components/ticker.tsx',
  'app/_components/typing-band.tsx',
  'app/_components/unread-bell-badge.tsx',
  'app/admin/_components/focus-row.tsx',
  'app/admin/categories/_components/drawer-kit.tsx',
  'app/admin/hub-music/hub-music-manager.tsx',
  'app/admin/studio/_surfaces/makers-surface.tsx',
  'app/dashboard/(account)/samahan/[communityId]/_components/group-collage.tsx',
  'app/dashboard/(launcher)/_components/event-card-menu.tsx',
  'app/dashboard/[eventId]/_components/add-your-own-walk.tsx',
  'app/dashboard/[eventId]/_components/event-today-list.tsx',
  'app/dashboard/[eventId]/_components/home-cards/hub-pick-button.tsx',
  'app/dashboard/[eventId]/_components/mood-board-asks.tsx',
  'app/dashboard/[eventId]/_components/new-manual-vendor-modal.tsx',
  'app/dashboard/[eventId]/details/_components/ask-the-hosts.tsx',
  'app/dashboard/[eventId]/guests/_components/guest-popup.tsx',
  'app/dashboard/[eventId]/guests/_components/guest-role-drag.tsx',
  'app/dashboard/[eventId]/guests/_components/overlay-primitives.tsx',
  'app/dashboard/[eventId]/guests/_components/undo-toast.tsx',
  'app/dashboard/[eventId]/guests/_components/use-peek-toast.tsx',
  'app/dashboard/[eventId]/launch/_components/add-part-sheet.tsx',
  'app/dashboard/[eventId]/launch/_components/details-march-tray.tsx',
  'app/dashboard/[eventId]/launch/_components/details-march.tsx',
  'app/dashboard/[eventId]/launch/_components/maker-lower-third.tsx',
  'app/dashboard/[eventId]/launch/_components/maker-shell.tsx',
  'app/dashboard/[eventId]/launch/_components/print-guest-sheet.tsx',
  'app/dashboard/[eventId]/launch/_components/print-parts-sheet.tsx',
  'app/dashboard/[eventId]/launch/_components/rsvp-line-list.tsx',
  'app/dashboard/[eventId]/launch/_components/rsvp-line-look.tsx',
  'app/dashboard/[eventId]/launch/_components/rsvp-list-stage.tsx',
  'app/dashboard/[eventId]/launch/_components/stage-item-menu.tsx',
  'app/dashboard/[eventId]/launch/_components/stage-panel/play-status.tsx',
  'app/dashboard/[eventId]/launch/_components/stage-panel/scene-photos.tsx',
  'app/dashboard/[eventId]/launch/_components/stage-panel/stage-animate.tsx',
  'app/dashboard/[eventId]/launch/_components/stage-tools.tsx',
  'app/dashboard/[eventId]/launch/_components/stages-studio-parts.tsx',
  'app/dashboard/[eventId]/launch/_components/studio-prints-carousel.tsx',
  'app/dashboard/[eventId]/launch/_components/studio-prints-settings.tsx',
  'app/dashboard/[eventId]/launch/_components/studio-prints-six.tsx',
  'app/dashboard/[eventId]/launch/_components/studio-wish-sheet.tsx',
  'app/dashboard/[eventId]/messages/_components/chat-inbox.tsx',
  'app/dashboard/[eventId]/schedule/_components/schedule-sheet.tsx',
  'app/dashboard/[eventId]/seating/_components/seat-plan-phone.tsx',
  'app/dashboard/[eventId]/story/_components/make-it-yours.tsx',
  'app/dashboard/[eventId]/studio/mood-board/_components/colour-picker-sheet.tsx',
  'app/dashboard/[eventId]/studio/mood-board/_components/mood-board-studio.tsx',
  'app/dashboard/[eventId]/studio/papic/_components/challenge-add-sheet.tsx',
  'app/dashboard/[eventId]/studio/papic/_components/papic-buy-sheet.tsx',
  'app/dashboard/[eventId]/studio/website-pro/_components/event-services-view.tsx',
  'app/dashboard/[eventId]/vendors/_components/build-cart.tsx',
  'app/dashboard/[eventId]/vendors/_components/category-search-overlay.tsx',
  'app/dashboard/[eventId]/vendors/_components/fact-sheets.tsx',
  'app/dashboard/[eventId]/vendors/_components/lock-milestone.tsx',
  'app/dashboard/[eventId]/vendors/_components/pay-sheet.tsx',
  'app/dashboard/[eventId]/vendors/_components/sets-sheet.tsx',
  'app/dashboard/[eventId]/website/_components/hub-draft-bar.tsx',
  'app/dashboard/[eventId]/website/_components/maker-go-live.tsx',
  'app/dashboard/[eventId]/website/editor/_components/pick-menu-scrim.tsx',
  'app/dashboard/[eventId]/website/editor/_components/pick-menu.tsx',
  'app/dashboard/[eventId]/website/editor/_components/type-in-place.tsx',
  'app/dashboard/[eventId]/website/our-story/_components/moment-sheet-studio.tsx',
  'app/dashboard/[eventId]/website/our-story/_components/moment-sheet.tsx',
  'app/papic/guest/_components/papic-challenge-panel.tsx',
  'app/v/[slug]/_components/check-a-date-sheet.tsx',
  'app/v/[slug]/_components/service-details-sheet.tsx',
  'app/vendor-dashboard/_components/body-panel.tsx',
  'app/vendor-dashboard/_components/setup-offer-fold.tsx',
  'app/vendor-dashboard/_components/supplier-toast.tsx',
  'app/vendor-dashboard/_components/today-v2-client.tsx',
  'app/vendor-dashboard/clients/[eventId]/_components/supplier-suggest-board.tsx',
  'app/vendor-dashboard/collections/_components/portfolio-select.tsx',
  'app/vendor-dashboard/collections/_components/portfolio-show.tsx',
  'app/vendor-dashboard/customers/_components/dates-sheets.tsx',
  'app/vendor-dashboard/customers/_components/money-log.tsx',
  'app/vendor-dashboard/customers/_components/outside-client-add.tsx',
  'app/vendor-dashboard/customers/_components/shop-wallet-sheet.tsx',
  'app/vendor-dashboard/invite/_components/own-client-gift.tsx',
  'app/vendor-dashboard/messages/[threadId]/_components/thread-tools-sheet.tsx',
  'app/vendor-dashboard/offers/_components/offer-editor.tsx',
  'app/vendor-dashboard/services/_components/canvas-maker.tsx',
  'app/vendor-dashboard/spaces/_components/space-sheet.tsx',
  'app/vendor-dashboard/team/_components/helpers-controls.tsx',
]);

/** Draw into <body> on their own, and are held some other way — each with why. */
const HELD_ELSEWHERE: Record<string, string> = {
  'app/_components/spotlight-tour.tsx': 'started only by SpotlightMount, which waits (app/_components/spotlight-mount.tsx)',
  'app/_components/gift-moment/gift-moment.tsx': 'played only by GiftMoments, which waits (gift-moments.tsx)',
  'app/_components/stale-tab-notice-lift.tsx': 'root notice; lifts only while a layer already covers a settled page',
  'app/dashboard/[eventId]/guests/send/_components/send-run.tsx': 'IS the page (the send run, full screen) — hiding it for the entrance would blank the page',
  'app/_components/quote-pinned-bar.tsx': 'shows only once the quote form has scrolled out of view, never at arrival',
  'app/[slug]/_components/sign-out-holds.tsx': 'guest Event Hub: comes only after a pressed sign-out that found no signal, and takes the page\'s place',
  'app/[slug]/_components/when-yes-celebration.tsx': 'guest Event Hub: no shell entrance to wait for; plays on ?rsvp=ok',
};
const STARTED_BY: Record<string, string> = {
  'app/_components/spotlight-tour.tsx': 'app/_components/spotlight-mount.tsx',
  'app/_components/gift-moment/gift-moment.tsx': 'app/_components/gift-moment/gift-moments.tsx',
};

test('4 · every layer drawn into <body> waits for the page, or opens only on a press', () => {
  const drawsIntoBody = SOURCES.filter((rel) => {
    const src = code(rel);
    return /createPortal\(/.test(src) && /document\.body|usePortalHost/.test(src);
  });
  const loose: string[] = [];
  for (const rel of drawsIntoBody) {
    if (WAITS.test(read(rel)) || OPENS_ON_PRESS.has(rel) || rel in HELD_ELSEWHERE) continue;
    loose.push(rel);
  }
  assert.deepEqual(
    loose,
    [],
    'these draw into <body> without waiting for the page to arrive — use afterPageArrives / usePageArrived / PageLayer (lib/page-arrival.ts), or, if they open only on a press, add them to OPENS_ON_PRESS',
  );
  for (const rel of OPENS_ON_PRESS) {
    assert.ok(drawsIntoBody.includes(rel), `${rel} no longer draws into <body> — take it off OPENS_ON_PRESS`);
    assert.doesNotMatch(read(rel), WAITS, `${rel} waits for the arrival now — take it off OPENS_ON_PRESS`);
  }
  for (const [rel, parent] of Object.entries(STARTED_BY)) assert.match(read(parent), WAITS, `${parent} starts ${rel} without waiting for the page`);
  // The layers that show by themselves when their page opens (inventory of 9 Dec 2026) — each waits.
  for (const rel of [
    'components/thumb-dock.tsx',
    'components/page-layer.tsx',
    'app/vendor-dashboard/_components/supplier-thumb-row.tsx',
    'app/dashboard/[eventId]/vendors/_components/suppliers-face.tsx',
    'app/_components/memories/event-memories-gallery.tsx',
    'app/dashboard/[eventId]/schedule/_components/chapters-host.tsx',
    'app/_components/chat/chat-blocker.tsx',
    'app/_components/notices/floating-ask.tsx',
    'app/_components/gift-moment/gift-moments.tsx',
    'app/_components/spotlight-mount.tsx',
  ]) {
    assert.match(read(rel), WAITS, `${rel} shows over a page that is still entering`);
  }
  assert.match(code('app/dashboard/[eventId]/budget/_components/budget-screen.tsx'), /<PageLayer>\{children\}<\/PageLayer>/, 'the Budget thumb row pops in over the entrance again');
  assert.doesNotMatch(code('components/thumb-dock.tsx'), /requestAnimationFrame/, 'ThumbDock slides up on its own two frames again, mid-entrance');
});

/* ── 5 · the timing, against stand-in documents ───────────────────────────────────────────────────────────────── */

const tick = () => new Promise((r) => setTimeout(r, 5));
// A "shows" check polls (a loaded runner may be slow); a "does not show" check needs only one short tick.
async function soon(ok: () => boolean) {
  for (let i = 0; i < 400 && !ok(); i++) await tick();
  return ok();
}

type Stub = { dataset: Record<string, string>; anims: { playState: string; finished: Promise<unknown> }[] };
function stage(stub: Stub) {
  const g = globalThis as Record<string, unknown>;
  g.document = {
    documentElement: { dataset: stub.dataset },
    querySelectorAll: () => [{ getAnimations: () => stub.anims }],
  };
  g.requestAnimationFrame = (cb: () => void) => setTimeout(cb, 0) as unknown as number;
  g.cancelAnimationFrame = (id: number) => clearTimeout(id);
}

test('5 · the entrance taken, the push note, and the waits', async () => {
  const arrival = await import('@/lib/page-arrival');
  const stub: Stub = { dataset: {}, anims: [] };
  stage(stub);

  assert.equal(arrival.takeEntrance(), 'rise', 'a plain arrival rises');
  arrival.notePush('fwd');
  assert.equal(arrival.takeEntrance(), 'push-fwd');
  assert.equal(arrival.takeEntrance(), 'push-fwd', 'reading the note must not consume it (a discarded render would steal it)');
  stub.dataset.snNavDir = 'fwd';
  assert.equal(arrival.takeEntrance(), 'slide', 'a slide in flight is the entrance — the page plays none of its own');
  delete stub.dataset.snNavDir;
  arrival.clearPush();
  assert.equal(arrival.takeEntrance(), 'rise', 'the note outlived the page it was for');
  arrival.notePush('back');
  const now = Date.now;
  Date.now = () => now() + arrival.PUSH_STALE_MS + 1;
  assert.equal(arrival.takeEntrance(), 'rise', 'a note nobody took colours a later, unrelated arrival');
  Date.now = now;
  arrival.notePush(null);

  // Nothing running → at once.
  let shown = false;
  arrival.afterPageArrives(() => (shown = true));
  assert.ok(await soon(() => shown), 'a layer on a page with no entrance never shows');

  // A running entrance and a running slide → only after BOTH have finished.
  let endRise!: () => void;
  let endSlide!: () => void;
  stub.anims = [{ playState: 'running', finished: new Promise((r) => (endRise = () => r(undefined))) }];
  arrival.holdArrival(new Promise((r) => (endSlide = () => r(undefined))));
  shown = false;
  const stop = arrival.afterPageArrives(() => (shown = true));
  await tick();
  assert.equal(shown, false, 'the layer showed while the page was still entering');
  endRise();
  await tick();
  assert.equal(shown, false, 'the layer showed while the slide was still running');
  endSlide();
  assert.ok(await soon(() => shown), 'the layer never showed after the page arrived');
  stop();

  // A cancelled entrance (a second tap) counts as finished, and a cancelled wait never shows.
  stub.anims = [{ playState: 'running', finished: Promise.reject(new Error('AbortError')) }];
  shown = false;
  arrival.afterPageArrives(() => (shown = true));
  assert.ok(await soon(() => shown), 'a cancelled entrance holds its layers back for ever');
  stub.anims = [];
  shown = false;
  arrival.afterPageArrives(() => (shown = true))();
  await tick();
  await tick();
  assert.equal(shown, false, 'a layer whose page has gone still showed');
});
