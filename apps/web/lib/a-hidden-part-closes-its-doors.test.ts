/**
 * 👁 A PART THE COUPLE HID ON A STAGE IS HIDDEN EVERYWHERE A GUEST COULD MEET IT ("What guests see", pass 2).
 *
 * `fixed-rows-are-real-boxes.test.ts` flips every box on the real page's BODY. A guest meets a part in more places than
 * the body, and each of them is drawn from facts the body never sees:
 *
 *   · the page's own frame — the Me slot's seat line, the Event Bar's camera and photos (`app/[slug]/page.tsx`);
 *   · the part's own page, for a guest who kept the address (`/pabuya`, `/find-seat`, `/find-my-table`, `/everyone`);
 *   · ~~the Day hub, which draws its own seat, gift, live and camera doors (`/hub`)~~ — since 20 Nov 2026 (one bar per
 *     stage) `/hub` draws nothing and sends the guest to the event page's tab; test 4 holds that it stays door-less;
 *   · the rail of doors every sub-page carries (`_lib/room-links.server.ts`), and the live wall's data (`/live-wall`).
 *
 * Every one of them asks the ONE reading (`partsHiddenOn`, lib/what-guests-see.ts) — through
 * `_lib/part-door.server.ts`, which reads the PUBLISHED hero row and nothing else — and takes the exit the page already
 * had for "this part is off". No page says anything new to a guest.
 *
 * ⚠ WHAT THIS FILE CAN AND CANNOT SEE. These pages are server routes that read a database; none can be rendered here,
 * and `server-only` keeps the helper from being imported at all. So tests 2–5 read SOURCE: they prove each door ASKS,
 * not that the page then draws nothing. Test 1 is the behaviour (the rail's pure half). The drawing itself is proven on
 * the body by the other file, and on these pages only by a walk in a browser.
 *
 * Each pin was run RED once by removing its gate (2026-10-11): the seat line → 2 · the gift page's exit → 3 ·
 * the hub's gift door → 4 · the rail's seat door → 1 and 5 · the helper reading the draft instead → 5.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolveRoomLinks, type RoomLinksInput } from '../app/[slug]/_lib/room-links';
import { stripComments } from './strip-comments';

const src = (rel: string) => stripComments(readFileSync(join(__dirname, '..', rel), 'utf8'));

test('1 · the rail: a seat plan that is withheld, and a gift count of none, draw no door', () => {
  const open: RoomLinksInput = {
    slug: 'fx', current: null, guestToken: null, seatingSurfaceEnabled: true, seatingPublished: true, dayOver: false, venueRoomPosted: true,
    pabuyaRouteEnabled: true, enabledEgiftCount: 2, pabuyaViewerAllowed: true, recapPublished: false, liveHubOpen: false,
  };
  const keys = (i: RoomLinksInput) => resolveRoomLinks(i).map((l) => l.key);
  assert.ok(keys(open).includes('seat') && keys(open).includes('gifts'), 'anti-vacuity: the rail draws both doors to begin with');
  // What `loadRoomLinks` hands over when the couple hid them — the two facts below, and nothing else.
  assert.deepEqual(keys({ ...open, seatingPublished: false }).filter((k) => k === 'seat' || k === 'venue'), []);
  assert.ok(!keys({ ...open, enabledEgiftCount: 0 }).includes('gifts'));
  const RAIL = src('app/[slug]/_lib/room-links.server.ts');
  assert.match(RAIL, /seatingPublished: facts\.seatingPublished && !partsOff\.has\('seat'\)/);
  assert.match(RAIL, /enabledEgiftCount: partsOff\.has\('gifts'\) \? 0 : facts\.enabledEgiftCount/);
  // A failed read withholds both — it never draws a door the couple may have closed, and never throws the rail away.
  assert.match(RAIL, /hiddenPartDoors\(admin, event\.event_id\)\.catch\(\(\): ReadonlySet<FixedPart> => new Set<FixedPart>\(\['seat', 'gifts'\]\)\)/);
});

test("2 · the page's frame: the seat line, the bar's camera and the photos door ask the one reading", () => {
  const PAGE = src('app/[slug]/page.tsx');
  assert.match(PAGE, /const partsOffHere = partsHiddenOn\(widgets, lifecyclePhase, phasesEnabled\);/);
  // The seat fact is withheld where the page receives it, so Me's seat line and the body read one gated name.
  assert.match(PAGE, /seatPassActive: seatPassHeld,/);
  assert.match(PAGE, /const seatPassActive = seatPassHeld && !partsOffHere\.has\('seat'\);/);
  assert.equal((PAGE.match(/seatPassHeld/g) ?? []).length, 2, 'the ungated seat fact is read somewhere else');
  assert.match(PAGE, /\{seatPassActive \? \(\s*<SeatDoorLine/);
  assert.match(PAGE, /cameraReady=\{guestRollCameraReady && !partsOffHere\.has\('camera'\)\}/);
  assert.match(PAGE, /papicGuestActive=\{papicGuestActive && !partsOffHere\.has\('camera'\)\}/);
  assert.match(PAGE, /const galleryCountHere = partsOffHere\.has\('photosofyou'\) \? 0 : \(guestLiveGallery\?\.total \?\? 0\);/);
  // Both doors to the guest's own photos — the bar's and the Me section's.
  assert.match(PAGE, /const myPhotosHref = partsOffHere\.has\('photosofyou'\) \? null : `\/papic\/me\/\$\{guest\.qr_token\}`;/);
  assert.equal((PAGE.match(/[pP]hotosHref=\{photosLeftThePage \? myPhotosHref : null\}/g) ?? []).length, 2);
  assert.equal((PAGE.match(/`\/papic\/me\/\$\{guest\.qr_token\}`/g) ?? []).length, 1, 'a photos door that does not ask');
});

test("3 · the part's own page takes the exit it already had", () => {
  // E-Gifts: "there is no gift page" — the same answer as "Accept gifts? — No".
  assert.match(src('app/[slug]/pabuya/page.tsx'), /if \(await partDoorHidden\(createAdminClient\(\), event\.event_id, 'gifts'\)\) notFound\(\);/);
  // Find your seat: back to the event's page, before any table is read.
  const FIND = src('app/[slug]/find-seat/page.tsx');
  assert.match(FIND, /if \(await partDoorHidden\(admin, event\.event_id, 'seat'\)\) redirect\(`\/\$\{slug\}`\);/);
  // (find-my-table left 6 Dec 2026: it forwards to find-seat — lib/legacy-redirects.ts.)
  for (const [name, page] of [['find-seat', FIND]] as const) {
    const gate = page.indexOf("partDoorHidden(admin, event.event_id, 'seat')");
    const read = page.search(/\.from\('(seating_tables|event_tables|table_assignments|guests)'\)/);
    assert.ok(read === -1 || gate < read, `${name}: a table or a guest is read before the door is asked`);
  }
  /* The venue QR (`/seat`) follows the same rule (controller 2026-10-12) — twice, because it has two ways in: a table
     sign's code, and the clean address a guest's own code lands on after the claim hop. Each asks before a table is
     read; the claim hop itself is NOT gated, so a guest's own scan still signs them in and is still recorded. */
  const SEAT = src('app/[slug]/seat/page.tsx');
  // (27 Dec 2026: the door is asked once, ahead, beside the other questions that let somebody in; both ways in still wait
  // for its answer before the room, or whose pass it is, is used — lib/guest-hub-speed.test.ts draws both refusals.)
  assert.match(SEAT, /const hiddenAhead = startAhead\(partDoorHidden\(admin, event\.event_id, 'seat'\)\);/);
  assert.equal((SEAT.match(/if \(await hiddenAhead\) redirect\(`\/\$\{slug\}`\);/g) ?? []).length, 2);
  const claimHop = SEAT.indexOf('redirect(`/${slug}/seat/claim?t=');
  const firstGate = SEAT.indexOf('if (await hiddenAhead) redirect');
  const secondGate = SEAT.indexOf('if (await hiddenAhead) redirect', firstGate + 1);
  // (A4-34, 25 Nov: /seat reads its tables through `readTables`, a wrapper on the guest-safe lib/seating.ts fetchPublicTables.)
  const tableRead = SEAT.indexOf('readRoom(admin, event.event_id)');
  const seatedRead = SEAT.indexOf('seatedAtTable(admin, event.event_id');
  // (A4-B11, 25 Nov: the personal pass reads the cookie or the signed-in account's own seat — `readGuestSessionForEvent`.)
  const sessionRead = SEAT.indexOf('const session = await sessionAhead;');
  assert.ok(claimHop > 0 && claimHop < firstGate, 'the gate stands before the claim hop — a hidden seat would stop a guest signing in');
  assert.ok(firstGate < tableRead && firstGate < seatedRead, 'a table is read before the door is asked (the table sign)');
  assert.ok(secondGate > tableRead && secondGate < sessionRead, 'the personal pass is reached before the door is asked');
  assert.doesNotMatch(src('app/[slug]/seat/claim/route.ts'), /partDoorHidden|hiddenPartDoors/);
  // Entourage: the page keeps its own "hasn't been shared yet" line — its state for no entourage.
  const ALL = src('app/[slug]/everyone/page.tsx');
  assert.match(ALL, /const groups = \(await partDoorHidden\(admin, event\.event_id, 'entourage'\)\) \? \[\] : castGroups;/);
  assert.match(ALL, /\{groups\.length > 0 \? \(\s*<EntourageSection groups=\{groups\} heading=\{word\.the\} \/>/);
  // Live: the wall's data closes with the block — and a failed read gives nothing out (503, asked again).
  // (2026-10-18, live-day polling: the feed answers through ONE shared answer per event, and a closed answer is
  // answered to that phone only — `notRemembered(NOT_FOUND)`, NOT_FOUND being the same 404 — so a failed read here
  // can never become every phone's "closed". lib/live-day-answers-are-shared.test.ts holds that half.)
  const WALL = src('app/[slug]/live-wall/route.ts');
  assert.match(WALL, /const hidden = await partDoorHidden\(admin, eventId, 'live'\)\.catch\(\(\) => 'unread' as const\);\s*if \(hidden\) return notRemembered\(hidden === 'unread' \? UNREAD : NOT_FOUND\);/);
  assert.match(WALL, /const NOT_FOUND: WallAnswer = \{ status: 404, body: \{ error: 'not_found' \} \};/);
});

test('4 · the Day hub draws no door of its own any more — it sends the guest to the event page, whose doors ask', () => {
  // 🧭 One bar per stage, 20 Nov 2026 — /hub draws nothing, it redirects to the event page's tab (`dayHubLanding`).
  // Its seat card, gift door, stream, wall and camera were the hub's OWN copies; the event page's are the ones a guest
  // meets now, and `fixed-rows-are-real-boxes.test.ts` flips each of them there. So the hub must stay door-less: a
  // door drawn here again would need its own `partsOff` reading, and this test would have to come back.
  const HUB = src('app/[slug]/hub/page.tsx');
  assert.match(HUB, /redirect\(\s*`\/\$\{encodeURIComponent\([^`]*?\)\}\$\{dayHubTail\(\{/, 'the hub no longer sends its visitor to the event page');
  for (const door of ['resolveGuestDoorways', 'WatchLiveBlock', 'LiveWallBlock', 'candidActive', 'seatingPublished', 'pabuya', '<Link']) {
    assert.ok(!HUB.includes(door), `the hub draws a door of its own again (${door}) — it must ask \`hiddenPartDoors\` first`);
  }
});

test('5 · the door helper: the PUBLISHED hero row, the one reading, and a failed read is never an answer', () => {
  const DOOR = src('app/[slug]/_lib/part-door.server.ts');
  assert.match(DOOR, /guestRead\('part door \(hero row\)', \(\) =>\s*admin\s*\.from\('invitation_widgets'\)\s*\.select\('config_json'\)\s*\.eq\('event_id', eventId\)\s*\.eq\('widget_type', 'hero'\)/);
  assert.doesNotMatch(DOOR, /hub_draft|event_hub_drafts|overlayHubDraftWidgets|readHubDraft/, 'a draft never reaches a guest');
  assert.equal((DOOR.match(/return partsHiddenOn\(widgets, /g) ?? []).length, 2);
  // Both reads are the guest side's one read: retried through a blip, and a failure THROWS (lib/guest-read.ts) —
  // never a bare `const { data } = await admin…`, which answers a failed read as "nothing stored".
  assert.equal((DOOR.match(/guestRead\('part door \(/g) ?? []).length, 2, 'a read of the door that can fail silently');
  assert.equal((DOOR.match(/admin\s*\.from\(/g) ?? []).length, 2);
  // The stage is the event's: the couple's pin, else the clock, then the solemn adjustment — the page's composition.
  assert.match(DOOR, /solemnAdjustedPhase\(\s*manualLaunchPhase\(e\.launch_mode, e\.manual_phase\) \?\?\s*getLifecyclePhase\(/);
  // The common case costs one read: nothing stored returns before the event is asked for.
  assert.ok(DOOR.indexOf('return NO_PART;') < DOOR.indexOf(".from('events')"));
});
