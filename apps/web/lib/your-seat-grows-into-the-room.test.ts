/**
 * your-seat-grows-into-the-room.test.ts — on the guest's "Your seat", the map grows into the 3D room, in place.
 *
 * ── Why ─────────────────────────────────────────────────────────────────────
 * Owner, 4 Dec 2026, on the drawing "Your seat, 2D and 3D": "The seat plan is where am i seated and they can browse
 * on the 3d room" — then "Ok build it". Before this, the guest's map had a quiet "Walk the room in 3D" link that left
 * the page. Now (the couple's setting Both) a 2D | 3D switch sits over the map; 3D lays the guest's own room
 * (`GuestVenue3D`, the /venue walk, embedded) over the map and the couple's seat-plan glide (`RoomGlide`, shared)
 * grows it out of the map; turning the room offers "Back to my seat"; 2D folds it back down.
 *
 * ── What holds it ───────────────────────────────────────────────────────────
 *  1. The map is the room's true picture when it grows: real proportions, the stage where it stands (`roomShapeOf`).
 *  2. Both with a 3D room → the switch, and no link off the page; 2D map and 3D walk keep their own pictures.
 *  3. The room is the guest's own (/venue's endpoint, their key), embedded with the SHARED glide — not a second copy.
 *  4. A refused room is said, never drawn empty; "Back to my seat" glides back; a hidden room stops drawing.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { roomShapeOf, venueSceneUrl } from '@/lib/your-seat-room';

// The components under test are compiled with the classic JSX runtime here, as in a-guest-sees-their-seat-the-hosts-way.
(globalThis as unknown as { React: unknown }).React = React;

const WEB = join(__dirname, '..');
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));

test('1 · the room’s true picture: its proportions and its stage', async () => {
  const shape = roomShapeOf({ venue_width_m: 18, venue_length_m: 27, stage_x: 50, stage_y: 8, stage_w: 30, stage_h: 8 });
  assert.deepEqual(shape, { w: 18, d: 27, stage: { xPct: 50, yPct: 8, wPct: 30, hPct: 8 } });
  assert.deepEqual(roomShapeOf({ stage_x: 50, stage_y: 8, stage_w: 30, stage_h: 8 })?.w, 20, 'no venue size → the default board, as the 3D room');
  assert.equal(roomShapeOf(null), null);
  assert.equal(roomShapeOf({ stage_x: null, stage_y: 8, stage_w: 30, stage_h: 8 }), null, 'a stage with no place is not invented');
  assert.equal(venueSceneUrl('ana-ben', 'k 1'), '/api/venue-scene/ana-ben?t=k%201');
  assert.equal(venueSceneUrl('ana-ben', null), '/api/venue-scene/ana-ben');

  const { renderToStaticMarkup } = await import('react-dom/server');
  const { WayfindingMap } = await import('../app/_components/wayfinding-map');
  const base = { tables: [] as never, entrance: { x: 50, y: 96 }, targetTableId: null };
  const shaped = renderToStaticMarkup(React.createElement(WayfindingMap, { ...base, room: shape! }));
  assert.match(shaped, /data-your-seat-room=""/, 'the glide cannot find the map’s room box');
  assert.match(shaped, /aspect-ratio:18 \/ 27/, 'the map is not the room’s shape');
  assert.match(shaped, /data-your-seat-stage=""[^>]*style="left:35%;top:4%;width:30%;height:8%"/, 'the stage is not where it stands');
  const plain = renderToStaticMarkup(React.createElement(WayfindingMap, base));
  assert.match(plain, /aspect-\[4\/3\]/, 'every other map lost its 4:3 picture');
  assert.doesNotMatch(plain, /data-your-seat-room/);
});

test('2 · Both with a 3D room: the switch over the map, and no link off the page', () => {
  const seat = read('app/[slug]/find-seat/_components/your-seat.tsx');
  assert.match(seat, /seatViewParts\(p\.seatView \?\? 'both', Boolean\(p\.venueHref\)\)\.walk === 'link' && Boolean\(p\.sceneUrl\)/);
  assert.match(seat, /if \(growsInPlace\(p\) && p\.sceneUrl\) \{\s*return \(\s*<YourSeatRoom/, 'Both no longer grows the map into the room');
  assert.match(seat, /if \(growsInPlace\(p\)\) return null;/, 'the old link off the page is back beside the switch');
  assert.match(seat, /if \(!parts\.map && p\.venueHref\) return <WalkMain/, '3D walk lost its big door');
  const page = read('app/[slug]/find-seat/page.tsx');
  assert.match(page, /\{ tables, entrance, roomShape, seatView, booths \} = await loadYourSeatPicture\(/);
  assert.match(read('lib/your-seat-picture.server.ts'), /roomShape: roomShapeOf\(row\)/);
  assert.match(page, /const sceneUrl = venueHref \? venueSceneUrl\(slug, guestToken\) : null;/, 'the room is offered where the event has none');
});

test('3 · the guest’s own room, embedded, with the shared glide', () => {
  const room = read('app/[slug]/find-seat/_components/your-seat-room.tsx');
  assert.match(room, /dynamic\(\(\) => import\('@\/app\/\[slug\]\/venue\/_components\/guest-venue-3d'\), \{ ssr: false \}\)/);
  assert.match(room, /<GuestVenue3D scene=\{scene\} embedded paused=\{!shown\} onLook=\{\(\) => setLooked\(true\)\} walkFrom=\{walks\} \/>/);
  assert.match(room, /data-your-seat-3d=""/);
  assert.match(room, /requestSeatGlide\('in', true\);/, 'into 3D does not start on the map');
  assert.match(room, /requestSeatGlide\('out'\);\s*setLeaving\(true\);/, 'back to 2D does not fold down');
  assert.match(room, /addEventListener\(SEAT_GLIDE_LANDED_EVENT, landed\)/);
  const venue = read('app/[slug]/venue/_components/guest-venue-3d.tsx');
  assert.match(venue, /import \{ Rise, RoomGlide \} from '@\/app\/_components\/plan3d\/room-glide';/, 'a second copy of the glide');
  assert.match(venue, /layerAttr="data-your-seat-3d"\s*roomBox="\[data-your-seat-room\]"/, 'the top view does not land on the map');
  for (const l of [0, 1, 3]) assert.match(venue, new RegExp(`<Rise layer=\\{${l}\\}>`), `nothing rises as layer ${l}`);
  assert.match(venue, /frameloop=\{paused \? 'never' : 'always'\}/, 'a folded-away room keeps drawing');
  assert.match(venue, /\{embedded \? null : \(\s*<div className="pointer-events-none absolute inset-x-0 bottom-4/, 'the walk’s caption covers the map’s room');
});

test('4 · a refused room is said; Back to my seat glides back', () => {
  const room = read('app/[slug]/find-seat/_components/your-seat-room.tsx');
  assert.match(room, /if \(!data \|\| data\.published === false \|\| !data\.floor\) \{\s*setFailed\(true\);/, 'a refused room is drawn as an empty one');
  assert.match(room, /role="alert" data-your-seat-3d-failed=""/, 'a refused room is the caption’s quiet grey again');
  assert.match(room, /Your map is still here\. We couldn’t open the 3D room\./);
  assert.match(room, /<button type="button" onClick=\{go3d\} className="min-h-11[^"]*">\s*Try again\s*</, 'a refused room offers no way back in');
  assert.match(room, /const backToSeat = \(\) => \{\s*setLooked\(false\);[\s\S]{0,200}?setWalks\(\(n\) => n \+ 1\);\s*if \(glideAllowed\(\)\) requestSeatGlide\('in'\);/);
  assert.match(room, />\s*Back to my seat\s*</);
});

test('5 · signed-in guests customize their avatar; everyone else keeps the default', () => {
  // Owner, 4 Dec 2026: "signed in guests get to customize their avatar. Not signed in just gets their default avatar."
  const actions = read('app/[slug]/avatar-actions.ts');
  assert.equal((actions.match(/const session = await readGuestSessionForEvent\(eventId\);\s*if \(!session\) return \{ ok: false, reason: 'signed_out' \};/g) ?? []).length, 2, 'save and reset no longer ask who is signed in to this event');
  assert.doesNotMatch(actions, /readGuestSession\(\)/, 'the pass cookie alone decides again — an account-signed-in guest is refused');
  const maker = read('app/[slug]/avatar/page.tsx');
  assert.match(maker, /const session = await readGuestSessionForEvent\(eventId\);\s*if \(!session\) \{\s*redirect\(`\/\$\{slug\}`\);/, 'the maker opens for someone its save would refuse');
  const room = read('app/[slug]/find-seat/_components/your-seat-room.tsx');
  assert.match(room, /\{avatarHref \? \(\s*<Link\s+href=\{avatarHref\}\s+data-your-seat-avatar=""[\s\S]{0,200}?>\s*Make your avatar\s*<\/Link>/, 'the seat page lost its door to the avatar maker');
  const page = read('app/[slug]/find-seat/page.tsx');
  assert.match(page, /avatarHref=\{guestAvatarsEnabled\(\) \? `\/\$\{slug\}\/avatar` : null\}/);
  const anon = page.indexOf("if (viewer.kind === 'anonymous') {");
  assert.ok(anon > 0 && anon < page.indexOf('avatarHref={'), 'a visitor who is not signed in is offered the avatar maker');
});

test('6 · Fable’s house-design check (4 Dec): the house switch’s shape, a pill that shows in dark, no raw ground, no hard cut', () => {
  const room = read('app/[slug]/find-seat/_components/your-seat-room.tsx');
  // The hub may not wear the app's accent or its shared selector (the-accent-is-one-token (4)) — so: the house SHAPE.
  assert.match(room, /aria-label="How you see your seat" className="flex min-h-11 shrink-0 items-center rounded-full bg-ink\/\[0\.06\] p-\[3px\]"/, 'the switch is not the house pill’s 44 px track');
  assert.match(room, /min-h-\[38px\][^`]*text-\[12\.5px\][^`]*'text-ink\/55 hover:text-ink'/, 'the switch’s choices are not the house pill’s');
  assert.match(room, /border border-ink\/25 bg-cream px-5[^"]*"\s*>\s*Back to my seat/, '"Back to my seat" lost its edge — it vanishes on the dark room');
  assert.doesNotMatch(room, /data-your-seat-3d=""[^>]*bg-cream/, 'a cream ground under the room flashes before it paints');
  assert.match(room, /motion-reduce:\[transition:opacity_var\(--sn-dur-rise-reduced\)_var\(--sn-ease\)\]/, 'reduced motion is a hard cut again');
  assert.match(room, /if \(!glideAllowed\(\)\) \{[\s\S]{0,400}?requestAnimationFrame/, 'reduced motion no longer fades the room in');
  assert.match(room, /relative flex min-h-\[240px\] flex-col justify-center/, 'a wide hall’s room is a sliver on a phone');
  assert.match(room, /<div className="isolate">\s*<GuestSeatMap/, 'the map’s pin and table float on top of the 3D room');
  const map = read('app/_components/wayfinding-map.tsx');
  assert.match(map, /width: `min\(100%, calc\(70vh \* \$\{room\.w\} \/ \$\{room\.d\}\)\)`/, 'a long hall runs past the fold');
  const venue = read('app/[slug]/venue/_components/guest-venue-3d.tsx');
  assert.doesNotMatch(venue, /bg-\[#0c0e14\]/, 'a raw near-black that is not the room’s own colour');
  assert.match(venue, /style=\{\{ background: bgColor \}\}/);
});

test('7 · the 3D room shows their figure walking to their table — after the glide lands, every time', () => {
  // Owner, 4 Dec 2026: "the 3d version will show their avatar walking to their table".
  const venue = read('app/[slug]/venue/_components/guest-venue-3d.tsx');
  assert.match(venue, /if \(idx\.current < p\.length - 1\) \{\s*if \(holdRef\?\.current\) return;/, 'the walk runs while the room is still growing — it is half over when the camera lands');
  assert.match(venue, /<GuestAvatar\s+key=\{walkFrom\}\s+holdRef=\{embedded \? glidingRef : undefined\}/, 'the figure does not wait for the glide, or does not start again at the door');
  assert.match(venue, /if \(!walkFrom\) return;\s*setTarget\(seatTarget\);\s*setSeatReached\(false\);\s*setDanceTarget\(false\);\s*setSit\(null\);/, 'a new way in keeps them sitting instead of walking');
  const room = read('app/[slug]/find-seat/_components/your-seat-room.tsx');
  assert.match(room, /setIn3d\(true\);\s*setWalks\(\(n\) => n \+ 1\);/, 'opening 3D again does not replay the walk');
});

test('8 · both views walk them to their seat; the 3D view follows from behind them at the door', () => {
  // Owner, 5 Dec 2026: "they should both animate going to the seat" · "it needs to be in the perspective like the
  // GTA6. so they see on the correct perspective where to go from the entrance".
  const map = read('app/_components/wayfinding-map.tsx');
  assert.match(map, /\{walk && walkPts && !faint \? <PathWalker key=\{walk\} points=\{walkPts\} \/> : null\}/, 'the 2D map has no walker');
  assert.match(map, /if \(reduced\) return null;/, 'reduced motion still gets a moving dot');
  assert.match(map, /const pathPoints = useMemo\(/, 'a re-render would restart the walk');
  const room = read('app/[slug]/find-seat/_components/your-seat-room.tsx');
  assert.match(room, /<GuestSeatMap [^>]*walk=\{walk2d\} \/>/, 'the hub’s map does not walk');
  assert.match(room, /if \(shown2d && !was2d\.current\) setWalk2d\(\(n\) => n \+ 1\);/, 'back on the map, the walk does not replay');
  assert.match(read('app/[slug]/find-seat/_components/your-seat.tsx'), /walk=\{1\} \/>/);
  assert.equal((read('app/[slug]/seat/page.tsx').match(/<WayfindingMap [^>]*walk=\{1\} \/>/g) ?? []).length, 2, 'the seat pass’s maps do not walk');
  const venue = read('app/[slug]/venue/_components/guest-venue-3d.tsx');
  // The door they walk in by: the entrance — or, past a closed section airwall, a door on their seat's side (`walkInFrom`).
  assert.match(venue, /const parts3D = useMemo\(\(\) => venueParts3D\(floor\.venueParts, room\), \[floor\.venueParts, room\]\);/);
  assert.match(venue, /const walkDoor = useMemo\(\s*\(\) => \(seatTarget \? walkInFrom\(parts3D, entrance, seatTarget\) : entrance\)/, 'the walk does not start at the entrance');
  assert.match(venue, /rest=\{\(\) =>\s*chase \? chaseEye\(walkDoor, chase\.dir, room, walkDoor\)/, 'the glide does not land behind them at the door');
  assert.match(venue, /restTarget=\{chase \? \(\) => chaseAim\(walkDoor, chase\.dir\) : undefined\}/);
  assert.match(venue, /<ChaseCam key=\{walkFrom\} posRef=\{walkerPosRef\} door=\{walkDoor\}/, 'the camera does not follow the walk');
  assert.match(venue, /embedded && !reduced && seatTarget \? \{ dir: chaseDirFrom\(walkDoor, seatTarget\) \}/, 'the chase runs on /venue or under reduced motion');
  // Owner, 5 Dec 2026: "the camera must move with the avatar" — every walk, and no touch stops it.
  assert.doesNotMatch(venue, /addEventListener\('pointerdown'/, 'a touch stops the camera following the walk');
  assert.match(venue, /const walking = still\.current < CHASE\.stillS;/, 'the camera follows only the first walk');
  assert.match(venue, /if \(controls\) controls\.enabled = false;\s*const k = damp\(CHASE\.followS, delta\);\s*camera\.position\.lerp\(chaseEye\(p, dir\.current, room, door\), k\);/, 'walking does not move the camera with them');
  assert.match(venue, /minDistance=\{embedded \? 2 : 6\}/, 'look-around jumps the camera back out after the chase');
  const glide = read('app/_components/plan3d/room-glide.tsx');
  assert.match(glide, /restAim \? restAim\(\) : new THREE\.Vector3\(0, 0\.5, 0\)/, 'the glide cannot land on a chosen look point');
});

test('9 · the event hub’s Your table block draws the Your seat map, its walk and the 3D room — one reader for both', () => {
  // Owner, 5 Dec 2026, shown the hub's printed plan: "Yes, use it".
  const helper = read('lib/your-seat-picture.server.ts');
  assert.match(helper, /^import 'server-only';/);
  const loaders = read('app/[slug]/_lib/loaders.ts');
  assert.match(loaders, /loadYourSeatPicture\(admin, event\.event_id\)\.catch\(/, 'the hub does not read the seat picture, or a refused read breaks the page');
  assert.match(loaders, /sceneUrl: seatPassActive && doorway\.venueRoomPosted \? venueSceneUrl\(canonicalSlug, guest\.qr_token\) : null/, 'the 3D room is offered behind a closed door');
  assert.match(read('app/[slug]/_components/your-seat-block.tsx'), /\{picture \?\? <SeatFloorPlan plan=\{plan\} tableLabel=\{tableLabel\} \/>\}/, 'the hub still draws only the printed plan');
  const block = read('app/[slug]/_components/hub-seat-picture.tsx');
  assert.match(block, /if \(parts\.walk === 'link' && picture\.sceneUrl\) \{\s*return \(\s*<YourSeatRoom/, 'Both with a room is not the 2D | 3D map');
  assert.match(block, /walk=\{1\}\s*\/>/, 'the hub’s plain map does not walk');
  assert.match(block, /if \(!parts\.map \|\| picture\.tables\.length === 0\) return <SeatFloorPlan /, 'the couple’s 3D-only choice or an empty read lost its fallback');
  const body = read('app/[slug]/_components/site-body.tsx');
  assert.match(body, /<HubSeatPicture picture=\{seatMap\.picture\} targetTableId=\{seatMap\.targetTableId\}/);
  assert.match(body, /picture=\{hubSeatPicture\}/);
});

test('10 · the YOU pin never sits on another table’s name; a short table’s name wraps instead of being cut', async () => {
  // Owner, 5 Dec 2026, "Yes, fix it" — on the live map the pin above Table 1 covered "Sweetheart" (cut to "Sweetl").
  const { youPinSide } = await import('../app/_components/wayfinding-map');
  assert.equal(youPinSide({ x: 50, y: 40 }, [], 0.6), 'top', 'an open map moved the pin');
  assert.equal(youPinSide({ x: 50, y: 30 }, [{ x: 50, y: 17 }], 0.6), 'right', 'Gerald’s room: the pin still covers Sweetheart');
  assert.equal(youPinSide({ x: 50, y: 30 }, [{ x: 50, y: 17 }, { x: 68, y: 30 }], 0.6), 'left');
  assert.equal(youPinSide({ x: 50, y: 30 }, [{ x: 50, y: 17 }, { x: 68, y: 30 }, { x: 32, y: 30 }], 0.6), 'bottom');
  assert.equal(youPinSide({ x: 50, y: 50 }, [{ x: 50, y: 10 }], 4 / 3), 'top', 'a table well above is not in the way');
  const map = read('app/_components/wayfinding-map.tsx');
  assert.match(map, /data-you-pin=\{pin\}/);
  assert.match(map, /return youPinSide\(q, others, room \? room\.w \/ room\.d : 4 \/ 3\);/);
  assert.match(map, /const words = shape === 'sweetheart' \|\| [^;]+\? 'text-\[min\(0\.625rem,10px\)\]' : MARK_TEXT;/, 'the sweetheart table wears the small type');
  assert.match(map, /\[overflow-wrap:anywhere\] \[hyphens:auto\] \$\{words\}\$\{laid \? ' w-full' : ''\}/, '"Sweetheart" is cut to "Sweetl" again');
});

test('11 · the seat picture reads every column the map draws — the hall’s sections and the truss among them', () => {
  // Drawing `seat_plan_venue_parts_2026-12-05`: sections and the truss are drawn on "the guest's map". The map's room
  // (`roomShapeOf`) is fed by ONE select, shared by /find-seat and the hub's Your table: a column it reads that the select
  // does not name arrives undefined, and the map silently draws no section and no truss — no error anywhere.
  const select = /const SEAT_VIEW_AND_ROOM = '([^']+)';/.exec(read('lib/your-seat-picture.server.ts'))?.[1];
  assert.ok(select, 'the seat picture no longer names its columns in SEAT_VIEW_AND_ROOM');
  const named = new Set(select.split(',').map((c) => c.trim()));
  for (const c of ['hall_sections', 'trusses']) assert.ok(named.has(c), `the seat picture does not read ${c}`);
  const room = read('lib/your-seat-room.ts');
  const body = room.slice(room.indexOf('export function roomShapeOf'), room.indexOf('export function venueSceneUrl'));
  const reads = [...new Set([...body.matchAll(/\brow\.([a-z_]+)/g)].map((m) => m[1]!))];
  assert.ok(reads.includes('hall_sections') && reads.includes('trusses'), 'the map no longer reads the sections or the truss');
  const missing = reads.filter((c) => !named.has(c));
  assert.deepEqual(missing, [], `the map reads columns the seat picture never selects: ${missing.join(', ')}`);
});
