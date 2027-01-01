/**
 * 🧰 EVERY MAKER TOOL IS PRELOADED — NONE CAN BE FORGOTTEN.
 *
 * Owner, 2026-10-02 (DECISION_LOG "THE MAKER DOWNLOADS ALL ITS TOOLS RIGHT
 * AFTER IT OPENS — EVERY TAP IS INSTANT"): *"a guard fails if any tool is left
 * out of the preload"*, and the thin line under the top bar reaches 100% only
 * when every tool is loaded.
 *
 * ── WHAT IT CLAIMS ──────────────────────────────────────────────────────────
 *   1. Walk what the Maker can run the way Next builds it: the launch page's
 *      server graph to its client boundaries, everything those import
 *      statically, and — transitively — everything an `import()` there loads.
 *      EVERY `import()` target found is covered by the registry
 *      (`maker-tools.tsx`) or named in NOT_A_TOOL below with its reason. A new
 *      lazy panel anywhere in the Maker fails here until it is listed.
 *   2. Every module the registry imports is used by one of its jobs (an import
 *      with no job would look covered and load nothing).
 *   3. The Maker hands the WHOLE registry to the preload queue — `MAKER_TOOLS`
 *      itself, never a filtered copy — first in line, and only that hook drives
 *      the line under the top bar.
 *   4. The line reaches 100% only when every tool has loaded: with one tool
 *      failed it ends short (`short`), never `done`.
 *   5. NOT_A_TOOL names no stale entry (each is still found by the walk).
 * Floors prove the walk is not vacuous.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { isClientModule, opensWithDirective } from '@/lib/opens-with-directive';
import { stripComments } from '@/lib/strip-comments';
import { createPreloader, preloadFraction, type PreloadJob, type PreloadProgress } from '@/lib/app-preload';

const WEB = resolve(__dirname, '../../../../..');
const L = 'app/dashboard/[eventId]/launch/_components';
const PAGE = join(WEB, 'app/dashboard/[eventId]/launch/page.tsx');
const REGISTRY = join(WEB, L, 'maker-tools.tsx');
/** The layouts above the Maker — their client boundaries load with it too. */
const LAYOUTS = ['app/layout.tsx', 'app/dashboard/layout.tsx', 'app/dashboard/[eventId]/layout.tsx'];

/**
 * `import()` targets the Maker can reach that are NOT tool panels — each with
 * the reason it is not preloaded. Add a line here only with a reason a person
 * would accept; a panel the couple taps belongs in MAKER_TOOLS instead.
 */
const NOT_A_TOOL: Record<string, string> = {
  'app/dashboard/[eventId]/launch/_components/print-parts-sheet.tsx': 'the parts of a list too long for one file (400 passes, 1,200 cards, 600 tickets): it opens after the server answered a save, never at the tap, and most lists never need it',
  'app/_components/face-id-offer-sheet.tsx': '"Sign in faster next time with Face ID?" (owner, 13 Dec 2026): fetched by the root layout\'s gate only on the first page after a sign-in, never by a tap in the Maker; nothing waits on it',
  'app/_components/date-sheet.tsx': "the one shared date sheet (Build 3 · Lane D part 1, 2026-11-09) — not a Maker panel YET: `DateRow` reaches its lazy door (`date-sheet-lazy.tsx`) but opens it only when a screen passes the opt-in `sheet` prop, and no Maker date row does — every Maker date still opens the bare calendar, so nothing in the Maker ever fetches it. When a Maker row adopts `sheet` (Lane D part 2), this line goes and the sheet joins MAKER_TOOLS, so its first tap never waits",
  'app/_components/guest-seat-map.tsx':"a guest card's \"As they'll see it\" seat preview (Seats S1d, owner 2026-11-01) — not a Maker panel: `guest-seat-preview.tsx` import()s it only when a SEATED guest's card draws its Seat Plan fold, and shows \"Reading their seat…\" until the seat read answers anyway; preloading it would put the map and the supplier card in the Maker's first load for every couple",
  'app/_components/wayfinding-map.tsx': "the same guest-card seat preview's inline map (Seats S1d) — loaded with the preview, only for a seated guest's card, behind its own \"Reading their seat…\" line; not a Maker panel",
  'app/_components/motion-mounts.tsx': 'the offline bar and Glide’s one scroll listener (MOTION_STANDARD § 4 #28 / #12) — mounted once by the root providers on every page, loaded after the page to stay out of first load; they draw nothing until the connection drops or a rail is scrolled, so no first tap waits on them',
  'app/_components/global-clear-field.tsx': "the app-wide ✕ in every type box (owner 2026-10-31, \"every type box too have the clear button\") — mounted once by the root providers on every page, loaded after the page to stay out of first load; it draws nothing until a box is focused with words in it, so no tap ever waits on it; not a Maker panel",
  'app/dashboard/[eventId]/_components/open-event-settings.tsx': "Home's ⚙ Event Settings read (owner 2026-10-29, \"keep it there\") — a server action the Home cover's ⚙ import()s when it is PRESSED; nothing in the Maker opens it, and preloading a server action would only add a request; not a Maker panel",
  'lib/offline/service-handlers/supplier-scan-handler.ts': "the supplier claim scanner's offline handler (2026-12-07), import()ed by the app-wide offline daemon only when it sends a scan a supplier kept with no signal — loaded on use precisely so it stays out of the Maker's first load; no Maker panel opens it",
  'app/_actions/supplier-scan-actions.ts': "the supplier claim scanner's server action, import()ed by the offline daemon's supplier-scan handler (2026-12-07) only when the daemon sends a scan a supplier kept with no signal — the daemon is mounted app-wide, so the walk reaches it from the Maker too, but no Maker panel ever opens it",
  'app/dashboard/[eventId]/guests/checkin/actions.ts': "the Check-in desk's server action, import()ed by the offline daemon's check-in handler (EV3, 2026-10-28) only when the daemon sends a door scan that was queued with no signal — nothing in the Maker opens it; the daemon reaches the Maker's graph through the shared offline queue, and preloading a server action would only add a request; not a panel",
  'app/_components/notifications/notifications-list.tsx': "the bell's notifications pop-over (2026-10-25, owner: \"a pop up to see the notifications and an option to view all\") — not a Maker panel: the top bar's bell import()s the list when it is PRESSED, on every page, and draws a loading row until it answers; nothing in the Maker opens it, and preloading it would put it in the Maker's first load",
  'lib/venue-zone.ts': "the map of time zones behind the guests' schedule read (2 Jan 2027): `withTheRunningPart` import()s it on the server, on the event day, when a part inside a chapter runs; the Maker shares the file it is in and never calls it, and preloading it would put the map in the Maker's first load; not a tool",
  'lib/notifications.ts': "the bell pop-over's labels and time words (2026-10-25) — loaded with the pop-over's list when the bell is pressed, never by a Maker tool; not a panel",
  'app/dashboard/[eventId]/_components/event-team-presence-join.ts': "Home › Who's here's presence channel (owner 2026-10-29) — not a panel: the event layout's provider import()s it once after every event page draws, behind TEAM_PRESENCE_DISABLED, and the Home card says \"Checking…\" until it answers; nothing in the Maker opens it or waits for it, and preloading it would put it back in the Maker's first load (over its budget)",
  'app/dashboard/[eventId]/_components/event-panel-listen.ts': "the event's panel-door click listener (#8833, event dashboard panels) — not a panel: `event-panel-doors.tsx` import()s it once after every event page draws and it only listens for a press on a link that a panel can open; until it arrives a press simply opens the full page, so no tap ever waits on it. Split out (9 Dec 2026) to keep the Maker's first load under its ceiling; preloading it would put it back",
  'app/_components/frontdoor/account-rail-tabs.tsx': "My Home's account rail (Home · People · Memories · Discover plus the lit tab's sub-rows, owner 2026-12-02 sidebar rule) — not a Maker panel: the shell draws it only on the account tree; inside an event the rail is the event's own focused rail and never mounts it, so nothing in the Maker opens it or waits for it. Split out with next/dynamic (2 Dec 2026) to keep the Maker's first load under its ceiling; preloading it would put it back",
  'app/dashboard/[eventId]/_components/logo-sheet.tsx': "the “Your logo” sheet (owner 3 Dec 2026, download and send the logo) — not a Maker panel: the Today cover’s logo tile (`logo-door.tsx`) import()s it only when the tile is PRESSED, and it draws its own Ghost rows while its one read answers",
  'app/_components/notices/floating-ask.tsx': "the floating alerts question (owner approved 3 Dec 2026, `prototypes/floating_notice_card_2026-12-03/`) — not a Maker panel: `<Notice ask>` import()s the card only in the browser, once an alerts ask is the first one waiting, and the card itself waits 2.5 s for the page to settle before it shows; nothing a person taps opens it, and preloading it would put it back in the Maker's first load (over its budget)",
  'app/_components/terms-reaccept/terms-reaccept-sheet.tsx': "the one-time Terms ask (`needsTermsAgreement`, guided first login 7 Dec 2026) — not a Maker panel: the couple's layout mounts its lazy door (`terms-reaccept-sheet-lazy.tsx`) only for an account that has not agreed to the Terms in force, once, and the sheet opens on mount; nothing a person taps opens it, and preloading it would put it back in the Maker's first load (over its budget)",
  '@sentry/nextjs': 'error reporting — loaded at idle by its own path (deferred-observability), not a panel',
  'lib/telemetry/fault-observer.ts': 'the Problems observer — installed at idle by deferred-observability on every page, nothing a person taps opens it; not a panel',
  'lib/telemetry/load-reporter.ts': 'the load-time log (2026-10-16) — installed at idle by deferred-observability on every page, beside the Problems observer; nothing a person taps opens it; not a panel',
  'lib/supabase/client.ts': "the avatar sheet's per-row \"N new\" read (2026-10-22, Direction 2) — not a panel: the sheet import()s the browser client when it OPENS, and the rows draw without their counts until the read answers (a missing count is no badge, never a wait), so nothing a person taps waits for it",
  'app/_components/nav/bar-set-slide.tsx': "the bottom bar's set-change slide (2026-10-22, `rd/discover-keeps-the-bar`) — not a panel: `<BottomDock>` fetches it after mount so it rides no first load, and it only listens for a press that leaves the bar's set; nothing in the Maker opens it or waits for it, and preloading it would put it back in the Maker's first load",
  'lib/maker-refresh.ts': "the Maker's save queue (2026-10-22, `rd/pro-parts-ui`) — not a panel: it is already in the Maker's first load (maker-logo, details-march, scene-drag import it statically), so the import() in `slug-field.tsx` resolves at once in the Maker; it is dynamic only to keep it off the invitation page that shares the field",
  'lib/unread-follow.ts': "the Messages envelope's live half (owner 2026-10-29, chat arrives instantly) — not a panel: `followEnvelope` import()s it only when NEXT_PUBLIC_CHAT_LIVE_ENABLED is on (default off), after the envelope is on screen, and polls until it arrives; nothing a person taps waits for it",
  'lib/user-live-channel.ts': "the person's own private user:<uid> channel (owner 2026-10-29, chat arrives instantly) — not a panel: `followEnvelope` import()s it beside lib/unread-follow.ts, only with NEXT_PUBLIC_CHAT_LIVE_ENABLED on, and the envelope polls until it joins; preloading it would put a socket client in the Maker's first load",
  'lib/unread-polls.ts': "the bell's and the Messages envelope's count poll (2026-10-21, `rd/live-connections-only-where-live`) — not a panel: the badges import() it from their effect once they are on screen, and its first re-ask is a minute away (the server render seeds the count), so nothing a person taps waits for it; preloading it would put it back in the first load it was moved out of",
  'app/_components/reveal-dom.ts': "the reveal-on-open glide (owner 2026-11-04, app-wide: an opened section that runs past the bottom glides its head to the pin line) — not a panel: `reveal-on-open.ts` import()s it on the first section a person opens, and the glide only moves once that open has SETTLED (its height runs at --sn-pill-dur, ~700 ms), so nothing a tap draws waits on the download; preloading it would put it back in the Maker's first load it was moved out of",
  'app/_components/store-shell-link-guard-run.ts': 'the store-shell link guard\'s work (2026-10-21, `rd/iap-1-1-in-app-doors`) — not a panel: it is fetched only INSIDE the iPhone/Android app, after `StoreShellLinkGuard` asks `isStoreShellInBrowser`, and hides links; nothing a person taps opens it, and preloading it would put it back in every web Maker open it was moved out of',
  'app/_components/spotlight-tour.tsx': 'the spotlight tour\'s engine (2026-10-18, `rd/spotlight-tours`) — not a panel: it loads only on a first visit or "Show me around", and it PAUSES under the Maker (`[data-maker-shell]`), so nothing in the Maker ever waits for it; preloading it would put every finished tour back on every Maker open',
  'app/_components/guided-tour-card.tsx': 'the old centred tour card — switched OFF (`lib/tip-popups.ts`, owner 2026-10-03); `GuidedTour` returns before drawing its lazy door, so it is never fetched — preloading it would download a card nobody can see',
  'lib/telemetry/track-error.ts': "the fault record for a canvas that never answers taps (2026-10-19, `canvas-bridge-watch.ts`) — loaded only when there IS such a fault, so a working Maker never fetches it; nothing a person opens, not a panel",
  'app/dashboard/[eventId]/guests/_components/guest-card-change-words.ts': 'the guest card\'s Undo words ("Meal changed") — read once a card save has LANDED (2026-10-18, `rd/two-hosts-never-overwrite`), never on the Maker\'s first load; back on this list 2026-10-29 because the guest card a walker or parent opens is now drawn in the browser (`guest-card-in-place.tsx`, preloaded as the "Guest card" tool) so the walk reaches the card\'s autosave again — not a panel, nothing a person opens',
  'app/dashboard/[eventId]/website/hub-draft-actions.ts': 'the Event Hub draft\'s ONE server action (a reference, not a panel), reached by the Wedding March at its first drop (2026-10-06, the march waits for Apply) so opening the march reaches for no server door — and already in hand by then: `details-your-event.tsx`, warmed by the preloaded Details tool (`details-lazy`), imports it statically',
  'lib/celebration-engine.ts': 'the When yes celebration\'s canvas engine (owner 2026-10-06) — not a panel: it only draws the tiny previews inside the open Celebration ▾ list (the list itself is already loaded) and plays on the guest page frame, which fetches it as the frame opens',
  'lib/vendor-qr-guard-client.ts': 'runs on a file the couple picked (upload pipeline) — there is nothing to run before the pick',
  'app/_components/pill-thumb.tsx': 'the pill selector\'s travelling thumb (owner 2026-10-08, "selectors are pills that slide") — not a panel and nothing a tap waits for: until it has measured, the picked choice paints the pill itself, so the selector is complete and usable without it; it loads right after first paint, by the selector that draws it',
  'lib/watermark.ts': 'runs on a file the couple picked (upload pipeline)',
  'lib/query-persistence.ts': 'the query cache\'s IndexedDB copy (speed pass 2026-11-18) — the ROOT providers\' lazy door, started after the page has loaded and gone idle (`whenPageSettles`); not a Maker tool or panel, nothing a person taps opens it, and preloading it would put TanStack\'s persister and idb-keyval back into every Maker load it was moved out of',
  'app/_components/upload-mark.ts': "the Seal and plate + Frame step's ONE lazy door (2026-11-04; lifted out of FileUpload 2026-11-08 so the Maker's first load does not carry it) — asks the server what to stamp, opens the Frame step (Photo Frame Template), paints the photo or burns the clip, keeps the private clean copy and pairs it; FileUpload loads it only after a file is picked with `mark` or `frame` set, or a framed photo is tapped to re-frame it (upload pipeline), and no Maker panel uploads with either; not a panel",
  'lib/print-words-autosave.ts': 'Studio › Prints\' print words autosave (2026-10-21, `rd/print-settings-one-way-to-save`) — not a panel: `SoftPost autosave` fetches it in an effect the moment the Studio\'s print words form mounts, long before ⚙ Print settings can be opened and pressed; the shipped Maker never fetches it, and keeping it out of the first load is what keeps that load inside its 507 KB budget',
  'lib/upload-send.ts': 'the upload run itself (sign, then PUT — lifted out of the uploader 2026-10-08) — not a panel: it runs on a file the couple picked, and the uploader fetches it the moment its file picker is opened, so the first upload does not wait on it; warming it for every Maker open would download it for the many who never upload',
  'lib/picture-guard-client.ts': 'opens a photo the couple picked, to refuse a file that holds no picture (upload pipeline) — there is nothing to run before the pick',
  'lib/audio-guard-client.ts': 'reads a song the couple picked, to refuse one that will not play on every phone (upload pipeline) — there is nothing to run before the pick',
  'lib/image-compress.ts': 'runs on a file the couple picked (upload pipeline)',
  'app/onboarding/wedding/_data/ph-places.ts': 'data, not a panel — the ~80 KB PSGC place list City or area searches once the couple TYPES (the curated cities are already in the panel); loaded on the first keystroke exactly as onboarding loads it, never ahead of a search (owner 2026-10-04, B4)',
  'lib/video-compress.ts': 'runs on a video the couple picked (upload pipeline)',
  '@ffmpeg/ffmpeg': 'video compression of a picked file — megabytes of WebAssembly, never on a hunch',
  '@ffmpeg/util': 'video compression of a picked file (with @ffmpeg/ffmpeg)',
  jsqr: 'reads a QR inside a picked image (upload pipeline)',
  'app/_components/plan3d/plan3d-scene.tsx': 'the 3D plan view (three.js) — same reason',
  'app/_components/notices/inline-notice.tsx': 'the ROOT layout\'s lazy door to a notice ("Setnayan was updated", demo mode) — not a Maker tool; the Maker\'s own Pro lines import it statically, so it is already in the Maker\'s load',
  'app/_components/stale-tab-notice-lift.tsx': 'the ROOT layout\'s "Setnayan was updated" notice, lifted onto the top notification layer only while a sheet covers a stale tab that holds typing (walk RW-7853-a, 2026-11-16) — not a Maker tool or panel; nothing waits on it (the notice it carries was already a lazy fetch), and preloading it would add it to every Maker load for a case that is rare by design',
  'lib/back-during-a-save.ts': 'the root Providers\' Back-during-a-save guard (2026-12-04) — not a Maker tool or panel: it wraps fetch after the page has drawn so a Back during a save reads the page again; loaded late on purpose to stay out of every first load, and preloading it would put it back in',
  'app/papic/actions.ts': 'Papic camera/offline handlers (the service-worker drain), not the Maker',
  'lib/clip-poster.ts': 'Papic camera/offline handlers, not the Maker',
  'lib/offline/sync-daemon.ts': "the app-wide offline daemon (V2 Phase G; supplier offline, PR #8765) — not a Maker panel: the ROOT layout's `OfflineDaemonMount` import()s it after the page has drawn, only behind NEXT_PUBLIC_OFFLINE_DAEMON_ENABLED, to arm Background Sync and drain the queues; nothing a person taps waits on it, and loading it statically put the whole offline engine in the Maker's first load (over its ceiling)",
  'lib/offline/service-handlers/supplier-handler.ts': "the supplier offline engine (owner 2026-11-24, PR #8284) — import()ed by the shared offline daemon's supplier handler only when a SUPPLIER's queued item is sent; a couple's Maker never queues one, so nothing in the Maker opens it or waits for it; preloading it would put the supplier queue in every Maker open; not a panel",
  'lib/offline/supplier-keys.ts': "the supplier offline engine (owner 2026-11-24, PR #8284) — import()ed by the shared offline daemon's supplier handler only when a SUPPLIER's queued item is sent; a couple's Maker never queues one, so nothing in the Maker opens it or waits for it; preloading it would put the supplier queue in every Maker open; not a panel",
  'lib/supplier-offline/kinds.ts': "the supplier offline engine (owner 2026-11-24, PR #8284) — import()ed by the shared offline daemon's supplier handler only when a SUPPLIER's queued item is sent; a couple's Maker never queues one, so nothing in the Maker opens it or waits for it; preloading it would put the supplier queue in every Maker open; not a panel",
  'lib/chat-file-prepare.ts': "the supplier offline engine (owner 2026-11-24, PR #8284) — import()ed by the shared offline daemon's supplier handler only when a SUPPLIER's queued item is sent; a couple's Maker never queues one, so nothing in the Maker opens it or waits for it; preloading it would put the supplier queue in every Maker open; not a panel",
  'lib/offline/db.ts': "the supplier offline engine (owner 2026-11-24, PR #8284) — import()ed by the shared offline daemon's supplier handler only when a SUPPLIER's queued item is sent; a couple's Maker never queues one, so nothing in the Maker opens it or waits for it; preloading it would put the supplier queue in every Maker open; not a panel",
  'lib/offline/stored-bytes.ts': "the supplier offline engine (owner 2026-11-24, PR #8284) — import()ed by the shared offline daemon's supplier handler only when a SUPPLIER's queued item is sent; a couple's Maker never queues one, so nothing in the Maker opens it or waits for it; preloading it would put the supplier queue in every Maker open; not a panel",
  'lib/offline/supplier-wire.ts': "the supplier offline engine (owner 2026-11-24, PR #8284) — import()ed by the shared offline daemon's supplier handler only when a SUPPLIER's queued item is sent; a couple's Maker never queues one, so nothing in the Maker opens it or waits for it; preloading it would put the supplier queue in every Maker open; not a panel",
  'app/papic/_components/papic-send-line.tsx': 'the Papic sending line off the camera (6 Dec 2026) — not a Maker tool or panel: it loads only on a phone that holds Papic shots waiting to send, and preloading it would put the uploader in every Maker load for a phone that has none',
  'app/_components/confirm-dialog.tsx': 'the question before an account signs out with unsent work on the phone (account-sign-out.tsx) — the avatar sheet, not a Maker tool; asked only once our server has just answered',
  'lib/account-alerts-end.ts': 'this device\'s alerts end with an account\'s sign-out (account-sign-out.tsx) — the avatar sheet, not a Maker tool; loaded only at that press, and the sign-out never waits long for it',
  'app/papic/_components/papic-waiting.tsx': 'what the page says about the photos still on this phone (27 Dec 2026) — not a Maker tool or panel: loaded after the page has drawn',
  'lib/papic-upload/waiting.ts': 'the Papic sending line\'s peek at this phone\'s queue (IndexedDB) — same reason: loaded after the page has drawn, never a panel the couple opens',
  'lib/papic-upload/browser.ts': 'the Papic uploader, started only when shots for this event wait on this phone — same reason',
  'lib/face-embed.ts': 'reached only through the Papic uploader the sending line starts (lib/papic-upload/prepare.ts) — off a camera it never runs (`camera: false`): the face pass and MediaPipe stay on the camera page',
  'app/_components/home/HomeOverlays.tsx': 'the marketing site’s overlays — not the signed-in app',
  'app/_components/auth/google-address-door.tsx': 'the sign-in card\'s typed-Google-address door (2026-10-18, `rd/google-login-same`) — the sign-in popup rides the root layout, but the Maker is signed in: nobody opens a sign-in card there; loaded only when a signed-out card mounts',
  'app/_components/desktop-oauth-buttons.tsx': 'the sign-in card\'s Google/Apple buttons for the DESKTOP app only (lazy since 2026-10-18, `rd/google-login-same`) — rendered only in that shell and only on a signed-out card; the Maker is signed in',
  'app/_components/native-oauth-buttons.tsx': 'the sign-in card\'s Google/Apple buttons for the PHONE app only (lazy since 2026-10-18, `rd/google-login-same`) — rendered only in that shell and only on a signed-out card; the Maker is signed in',
  'lib/native-oauth.ts': 'the phone app’s Apple/Google sign-in (Capacitor bridge, Turnstile) — loaded on the sign-in tap inside the app only, never in the Maker; a web visitor must not download it (train 2026-10-04 e)',
  'lib/last-seen/client.ts': 'the last-seen store (a host’s kept Home/Guests/Suppliers/Schedule/Details pages) — warmed on idle by the event layout itself, not a Maker panel',
  'app/_components/auth/unsaved-plan-line.tsx': "the sign-in card's \"You have an unsaved plan here\" line (30 Dec 2026) — fetched after the card itself; it draws only in a browser that holds a plan without an account, never as a Maker tool",
  'app/login/_components/face-id-sign-in.tsx': "the sign-in card's Face ID / fingerprint button (passkeys, plan #8879 § 5, PR 4) — import()ed only when NEXT_PUBLIC_PASSKEYS_ENABLED is on and a signed-out card mounts; the Maker is signed in, nobody opens a sign-in card there, and preloading it would put it in every couple's first load; not a panel",
  'app/login/_components/use-face-id-instead.tsx': "the code step's \"Use Face ID instead\" button (passkeys, plan #8879 § 5, PR 4) — import()ed only by the code step above, only when NEXT_PUBLIC_PASSKEYS_ENABLED is on; same reason as the code step: nothing in the Maker opens it; not a panel",
  'app/login/_components/code-step.tsx': "the two-step sign-in's six-digit code step (plan #8879 § 3.5, #8896) — the sign-in card the Maker's save door reaches import()s it only after a password sign-in on an account that has an authenticator, and draws the card's own wait until it answers; nothing in the Maker opens it, and preloading it would put it in every couple's first load; not a panel",
};

const rel = (p: string) => relative(WEB, p);
const read = (p: string) => readFileSync(p, 'utf8');
const isServerOnly = (f: string, src: string) => /\.server\.tsx?$/.test(f) || opensWithDirective(src, 'use server');

function resolveSpec(from: string, spec: string): string | null {
  const base = spec.startsWith('@/') ? join(WEB, spec.slice(2)) : spec.startsWith('.') ? resolve(dirname(from), spec) : null;
  if (!base) return null;
  for (const c of [base, `${base}.tsx`, `${base}.ts`, join(base, 'index.tsx'), join(base, 'index.ts')]) {
    if (/\.(tsx?|jsx?|mjs)$/.test(c) && existsSync(c)) return c;
  }
  return null;
}
/** A target's name: the repo path of a file, or the bare package. */
const targetName = (from: string, spec: string) => {
  const r = resolveSpec(from, spec);
  return r ? rel(r) : spec.startsWith('.') || spec.startsWith('@/') ? `UNRESOLVED ${spec}` : spec;
};

export function staticImports(src: string): string[] {
  const s = stripComments(src);
  const out: string[] = [];
  const re = /(?:^|[;\n}])\s*(import|export)\s+(type\s+)?([^'";]*?\s+from\s+)?['"]([^'"]+)['"]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m[2]) continue;
    if (m[1] === 'export' && !m[3]) continue;
    out.push(m[4]!);
  }
  return out;
}
/** `import('…')` specifiers, with or without a webpack magic comment. */
export function dynamicImports(src: string): string[] {
  // Comments go first (a magic comment goes with them; the specifier stays).
  return [...stripComments(src).matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]!);
}

/** Every `import()` the Maker can run: target name → the files that ask for it. */
function makerDynamicTargets() {
  const boundaries = new Set<string>();
  const server = new Set<string>();
  const stack = [PAGE, ...LAYOUTS.map((l) => join(WEB, l)).filter(existsSync)];
  while (stack.length) {
    const f = stack.pop()!;
    if (server.has(f) || boundaries.has(f)) continue;
    const src = read(f);
    if (isClientModule(src)) {
      boundaries.add(f);
      continue;
    }
    server.add(f);
    for (const spec of staticImports(src)) {
      const r = resolveSpec(f, spec);
      if (r) stack.push(r);
    }
  }
  const seen = new Set<string>();
  const targets = new Map<string, Set<string>>();
  const walk = [...boundaries];
  while (walk.length) {
    const f = walk.pop()!;
    if (seen.has(f)) continue;
    seen.add(f);
    const src = read(f);
    if (isServerOnly(f, src)) continue; // a server action / server module: not code the phone runs
    for (const spec of staticImports(src)) {
      const r = resolveSpec(f, spec);
      if (r) walk.push(r);
    }
    for (const spec of dynamicImports(src)) {
      const name = targetName(f, spec);
      if (!targets.has(name)) targets.set(name, new Set());
      targets.get(name)!.add(rel(f));
      const r = resolveSpec(f, spec);
      if (r) walk.push(r);
    }
  }
  return { boundaries, closure: seen, targets };
}

/**
 * What the registry covers: each stand-in module it loads (by `import()`, then
 * warmed whole — `warmDynamicExports`) covers every `import()` inside that
 * module; a package it loads directly covers itself.
 */
export function registryCoverage(registryFile: string, registrySrc: string) {
  const covered = new Set<string>();
  const imports: Array<{ module: string; warmed: boolean }> = [];
  const s = stripComments(registrySrc);
  for (const m of s.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)(\.then\(\s*warmDynamicExports\s*\))?/g)) {
    const name = targetName(registryFile, m[1]!);
    covered.add(name);
    const file = resolveSpec(registryFile, m[1]!);
    imports.push({ module: name, warmed: Boolean(m[2]) });
    if (file) for (const spec of dynamicImports(read(file))) covered.add(targetName(file, spec));
  }
  // The Love Story's live pieces are declared by the Maker's shell (their chunk keeps one
  // parent) and handed to the registry with registerLiveLoveStory(...).
  const shellFile = join(WEB, L, 'maker-shell.tsx');
  const shell = read(shellFile);
  const handed = /registerLiveLoveStory\(([^)]*)\)/.exec(stripComments(shell));
  for (const name of handed ? handed[1]!.split(',').map((n) => n.trim()).filter(Boolean) : []) {
    const decl = new RegExp(String.raw`const\s+${name}\s*=\s*dynamic\(\s*\(\)\s*=>\s*import\(\s*['"]([^'"]+)['"]`).exec(shell);
    if (decl) covered.add(targetName(shellFile, decl[1]!));
  }
  return { covered, imports };
}

const walk = makerDynamicTargets();
const registrySrc = read(REGISTRY);
const coverage = registryCoverage(REGISTRY, registrySrc);
const toolsArray = (() => { // the MAKER_TOOLS array's own source
  const s = stripComments(registrySrc);
  const i = s.indexOf('export const MAKER_TOOLS');
  assert.ok(i >= 0, 'maker-tools.tsx no longer exports MAKER_TOOLS');
  return s.slice(i);
})();

test('floors — the walk reaches the Maker, its stand-ins and their pieces', () => {
  assert.ok(walk.boundaries.size >= 30, `only ${walk.boundaries.size} client boundaries — the resolver stopped resolving`);
  assert.ok(walk.closure.size >= 300, `only ${walk.closure.size} modules reached`);
  for (const t of [`${L}/details-your-event.tsx`, 'app/dashboard/[eventId]/studio/mood-board/_components/theme-studio.tsx', 'app/dashboard/[eventId]/website/our-story/_components/love-story-live.tsx', 'opentype.js']) {
    assert.ok(walk.targets.has(t), `the walk no longer finds import('${t}') — it is not seeing the Maker's lazy panels`);
  }
  assert.ok(coverage.covered.size >= 50, `the registry covers only ${coverage.covered.size} pieces`);
});

test('the detectors can fire — a magic-comment import(), a commented-out one, a stand-in loaded by the registry', () => {
  assert.deepEqual(dynamicImports(`const A = dynamic(() => import(/* webpackChunkName: "maker-x" */ './a'));`), ['./a']);
  assert.deepEqual(dynamicImports(`// const B = dynamic(() => import('./b'));\n/* import('./c') */`), []);
  const fake = registryCoverage(REGISTRY, `load: () => import(/* webpackChunkName: "maker-mood-board" */ '../../studio/mood-board/_components/mood-board-lazy').then(warmDynamicExports),`);
  assert.ok(fake.covered.has('app/dashboard/[eventId]/studio/mood-board/_components/theme-studio.tsx'));
});

test('1 · every import() the Maker can run is a preloaded tool, or not a tool for a stated reason', () => {
  const missing = [...walk.targets]
    .filter(([t]) => !coverage.covered.has(t) && !(t in NOT_A_TOOL))
    .map(([t, from]) => `${t}  (loaded by ${[...from].join(', ')})`);
  assert.deepEqual(
    missing,
    [],
    `A lazy panel the Maker can open is not in the preload — its first tap would wait for a download:\n  ${missing.join('\n  ')}\n` +
      `Add it to MAKER_TOOLS in ${L}/maker-tools.tsx (an import() of its stand-in module, .then(warmDynamicExports)), ` +
      `or — only if it is not a tool — give it a reasoned line in NOT_A_TOOL here.`,
  );
});

test('1b · a tool loaded by import() but left out of the registry fails (sabotage check of the rule itself)', () => {
  const withoutMoodBoard = registryCoverage(REGISTRY, registrySrc.replace(/[^\n]*mood-board-lazy[^\n]*\n/, ''));
  const leaked = [...walk.targets.keys()].filter((t) => !withoutMoodBoard.covered.has(t) && !(t in NOT_A_TOOL));
  assert.ok(leaked.some((t) => t.includes('studio/mood-board/_components/theme-studio')), 'dropping the Mood Board from the registry went unnoticed');
});

test('2 · every stand-in the registry loads is warmed whole, and nothing of the Maker is imported statically', () => {
  for (const { module, warmed } of coverage.imports) {
    if (!module.startsWith('app/')) continue; // a library (opentype.js) is loaded, not warmed
    assert.ok(warmed, `maker-tools loads ${module} without warming it (.then(warmDynamicExports)) — its first tap would still show a placeholder`);
  }
  const statics = staticImports(registrySrc).filter((p) => !p.startsWith('@/lib/'));
  assert.deepEqual(statics, [], 'maker-tools imports Maker code statically — loaded from a host’s other pages, that pulls the Maker page’s chunks into the webpack runtime every page loads');
  assert.ok(coverage.imports.length >= 7, `the registry loads only ${coverage.imports.length} things`);
});

test('3 · the Maker hands the WHOLE registry to the queue, first in line, and draws its progress', () => {
  const hook = stripComments(read(join(WEB, L, 'maker-preload-line.tsx')));
  assert.match(hook, /appPreloader\(\)\.preload\(MAKER_TOOLS,\s*\{\s*first:\s*true,\s*onProgress:\s*setProgress\s*\}\)/, 'useMakerPreload no longer queues MAKER_TOOLS itself (first, with progress)');
  const shell = stripComments(read(join(WEB, L, 'maker-shell.tsx')));
  assert.match(shell, /const preload = useMakerPreload\(hasWork\)/);
  assert.match(shell, /^registerLiveLoveStory\(LiveLoveStoryBook, LiveStoryPanel\);$/m, 'the shell no longer hands its Love Story pieces to the registry');
  assert.match(shell, /<MakerPreloadLine progress=\{preload\} \/>/);
  // ONE mechanism: nothing else in the Maker schedules its own idle fetch.
  for (const f of ['maker-shell.tsx', 'details-lazy.tsx', 'details-workspace.tsx']) {
    assert.doesNotMatch(stripComments(read(join(WEB, L, f))), /requestIdleCallback|prefetchDetails|prefetchMoodBoard|prefetchSchedule|prefetchSeating/, `${f} schedules a second preload`);
  }
});

test('4 · the line reaches 100% only when every tool has loaded', async () => {
  const tools: PreloadJob[] = ['a', 'b', 'c'].map((k) => ({ key: `maker:${k}`, load: () => (k === 'b' ? Promise.reject(new Error('dropped')) : Promise.resolve()) }));
  const idle: Array<() => void> = [];
  const q = createPreloader({ saveData: false, afterLoad: (cb) => cb(), whenIdle: (cb) => idle.push(cb) });
  const seen: PreloadProgress[] = [];
  q.preload(tools, { first: true, onProgress: (p) => seen.push(p) });
  while (idle.length) {
    idle.shift()!();
    await new Promise((r) => setTimeout(r, 0));
  }
  const last = seen.at(-1)!;
  assert.equal(last.finished, true);
  assert.equal(last.loaded, 2);
  assert.ok(seen.every((p) => p.loaded < p.total), 'the line filled although a tool failed');
  assert.ok(preloadFraction(last) < 1);
});

test('5 · NOT_A_TOOL holds no stale line', () => {
  const stale = Object.keys(NOT_A_TOOL).filter((t) => !walk.targets.has(t));
  assert.deepEqual(stale, [], `NOT_A_TOOL names targets the Maker no longer loads — delete them:\n  ${stale.join('\n  ')}`);
});
