/**
 * the-seat-plan-on-the-phone.test.ts — P1b (2026-10-02): THE SEAT PLAN ON A
 * PHONE IS THE APPROVED FRAME, AND IT IS REACHABLE.
 *
 * DECISION_LOG 2026-10-01 "SEAT PLAN + WALKING ORDER DESIGN — APPROVED"
 * (prototypes/seat_plan_and_walking_order_2026-10-01_fable.html, frames 1–4),
 * "THE SEAT PLAN IS THE VENUE FLOOR PLAN — ON THE PHONE, IN 3D AND ON PAPER",
 * "SEAT PLAN: LINKED TABLES ARE ONE TABLE · NOTHING OVERLAPS", and 2026-10-02
 * "PREVENT 'BUILT BUT NOT THERE'" (a RENDER-level guard, a reach trace).
 *
 *   1 · NO DRAG ON A PHONE — below 768 px a press on the plan is a tap; every
 *       plan press in the editor goes through `planPress`, none binds a drag
 *       handler unguarded.
 *   2 · THE HEAD RENDERS what the frame draws — "Seat plan", the counted
 *       tables, the status line, Auto arrange, Rules ▾, Unseated: N, 2D ▾ —
 *       and the Auto arrange line with Undo.
 *   3 · Every number is COUNTED: N tables = units (linked once, no sweetheart).
 *   4 · "Move … to…" lists only tables with room (a linked unit is one row).
 *   5 · Auto arrange places NEW tables only in free space — placed tables stay.
 *   6 · Undo is an intent of the same action (no new server action).
 *   7 · REACHABLE: Guests › Seats (R4 — `host=guests`; the Maker's old item forwards there) → this editor →
 *       on a phone the head (not the desk bar), ⋯ → Share & print → the A3.
 *
 * 🪤 `globalThis.React` is set BEFORE the dynamic imports (tsconfig "jsx":
 * "preserve" → tsx compiles to the classic runtime). Precedent:
 * launch/_components/hub-pro-offer-renders.test.ts.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import {
  moveTargets,
  planMaxZoom,
  planPress,
  PLAN_ZOOM_MAX_FLOOR,
  SEAT_NAME_PX,
  SEAT_NAME_PX_AT_MAX_ZOOM,
  seatPlanHeadline,
  seatPlanRoomName,
} from '@/lib/seat-plan-details';
import {
  checkPlacement,
  DEFAULT_FLOOR_PLAN,
  DEFAULT_ROOM_M,
  shapeHintFor,
  solveAutoLayout,
  M_PER_PX,
  tableGeometry,
  type EventTableRow,
  type TableType,
} from '@/lib/seating';

(globalThis as unknown as { React: unknown }).React = React;

const SEATING = join(process.cwd(), 'app', 'dashboard', '[eventId]', 'seating');
const code = (...p: string[]) => stripComments(readFileSync(join(SEATING, ...p), 'utf8'));
const editor = () => code('_components', 'seating-editor.tsx');

test('1 · no drag on a phone: a press is a tap below 768 px, and every plan press asks planPress', () => {
  assert.equal(planPress(true), 'tap');
  assert.equal(planPress(false), 'drag');
  const ed = editor();
  assert.match(ed, /window\.matchMedia\('\(max-width: 767px\)'\)/, 'the phone breakpoint is 768 px');
  assert.match(ed, /const press = planPress\(isPhone\)/);
  // No drag handler may be bound to the plan without the phone check.
  assert.doesNotMatch(
    ed,
    /onPointerDown=\{on(Hub|Marker|Booth|Sign)(PointerDown|Down)\(/,
    'a plan element binds a DRAG handler with no planPress check — it would drag on a phone',
  );
  for (const kind of ['Marker', 'Booth', 'Sign']) {
    assert.match(ed, new RegExp(`partPress\\([^)]*\\) === 'drag'(?: && canEdit)? \\? on${kind}PointerDown\\(`), `${kind}: the drag handler is not behind planPress / the picked-part rule`);
  }
  /* 📱 …and the PICKED room part (owner 6 Dec 2026, *"Room elements still undraggable"*): tap it, then drag it — the
     table's rule, the same shape. Every other part still asks planPress. */
  assert.match(ed, /const partPress = \(kind: MarkerKind, id: string \| null = null\): 'tap' \| 'drag' =>\s*roomOnly && selMarker !== null && selMarker\.kind === kind && selMarker\.id === id \? 'drag' : foyerHolds\(kind, id\) \? 'drag' : press;/);
  assert.match(ed, /if \(partPress\('vpart', key\) !== 'drag'\) return onTapDown\('vpart', key\)\(e\);/, 'a venue part (standing table, truss, door) is not behind the picked-part rule');
  assert.doesNotMatch(ed, /press === 'drag'(?: && canEdit)? \? on(Marker|Booth|Sign)PointerDown\(/, 'a part still ignores the picked-part rule on a phone');
  /* 🗺 One exception (owner 2026-11-01, "SEATS 2D IS THE ROOM": *"impossible for me to move the table"*): in Guests ›
     Seats › 2D the PICKED table drags on a phone too. Every other table still asks planPress (`tablePress`). */
  assert.match(ed, /tablePress\(t\) === 'drag' \? onHubPointerDown\(/, 'Hub: the drag handler is not behind planPress / the picked-table rule');
  assert.match(ed, /const tablePress = \(t: EventTableRow\): 'tap' \| 'drag' => \(roomOnly && highlightId === t\.table_id \? 'drag' : press\);/);
  /* 📐 THE GRIPS ARE THE EXCEPTION (owner 10 Dec 2026, *"dance floor and stage can be resized"*): a ↘ grip changes a size
     and never a place, so it resizes on a phone too — gated by planPress it was drawn but dead, and the press fell through
     to the body and MOVED the dance floor. 🔒 seating/_components/one-floating-thing-at-a-time.test.ts */
  for (const kind of ['stage', 'dance', 'cocktail']) {
    assert.match(ed, new RegExp(`onPointerDown=\\{onRectGripDown\\('${kind}'\\)\\}`), `the ${kind} grip is dead on a phone`);
  }
  for (const edge of ['e', 's', 'se']) {
    assert.match(ed, new RegExp(`onPointerDown=\\{onWallGripDown\\('${edge}'\\)\\}`), `the ${edge} wall grip is dead on a phone`);
  }
  assert.doesNotMatch(ed, /press === 'drag' \? on(Rect|Wall)GripDown\(/, 'a grip asks planPress again — dead on a phone');
  // The phone tap never moves anything: it selects, seats, or links.
  const run = ed.slice(ed.indexOf('const runTap = '), ed.indexOf('const onHubPointerDown = '));
  assert.ok(run.length > 0, 'runTap is gone');
  assert.doesNotMatch(run, /setPositions|dragRef\.current\s*=/, 'a phone tap moves a table');
});

test('2 · the phone head RENDERS the approved frame — and the Auto arrange line with Undo', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { PhoneSeatPlanHead, PhoneSeatPlanFoot } = await import('./seat-plan-phone');
  const html = renderToStaticMarkup(
    React.createElement(PhoneSeatPlanHead, {
      countLabel: '10 tables',
      status: 'Standard room · 102 seated · guests see it on the day.',
      unseated: 14,
      onUnseated: () => {},
      onAutoArrange: () => {},
      autoDisabled: false,
      autoBusy: false,
      rules: React.createElement('p', null, 'rules'),
      more: React.createElement('p', null, 'more'),
      view: '2d',
      onView: () => {},
      show3D: true,
      toast: { text: 'Added 2 tables of 10 · everyone has a seat', onUndo: () => {}, onDismiss: () => {} },
    }),
  );
  for (const want of ['Seat plan', '10 tables', 'Standard room · 102 seated · guests see it on the day.', 'Auto arrange', 'Rules', 'Unseated: 14', '2D', 'Added 2 tables of 10 · everyone has a seat', 'Undo']) {
    assert.ok(html.includes(want), `the phone head does not show “${want}”`);
  }
  assert.match(html, /data-seat-plan-more/, '⋯ (Add a table/element · Share & print) is missing');
  const foot = renderToStaticMarkup(
    React.createElement(PhoneSeatPlanFoot, { room: 'Standard room · 20 × 30 m · walkway 1.2 m', onOpen3D: () => {} }),
  );
  assert.ok(foot.includes('pinch to zoom · tap a table'));
  assert.ok(foot.includes('Same layout in 3D ↗'));
  // No Undo once there is nothing to undo.
  const done = renderToStaticMarkup(
    React.createElement(PhoneSeatPlanHead, {
      countLabel: '1 table', status: 's', unseated: 0, onUnseated: () => {}, onAutoArrange: () => {}, autoDisabled: false, autoBusy: false,
      rules: null, more: null, view: '2d', onView: () => {}, show3D: false,
      toast: { text: 'Everyone already has a seat', onUndo: null, onDismiss: () => {} },
    }),
  );
  assert.ok(!done.includes('data-seat-plan-undo') && !done.includes('data-peek-toast-action'), 'Undo shows with nothing to undo');
});

test('3 · every number on the head is counted: units, linked once, the sweetheart not a guest table', () => {
  const h = seatPlanHeadline({
    units: [...Array.from({ length: 10 }, () => ({ sweetheart: false })), { sweetheart: true }],
    seated: 102,
    roomName: seatPlanRoomName({ width: 20, length: 30 }),
    dayHasCome: false,
    showingEarly: false,
  });
  assert.deepEqual(h, { count: '10 tables', status: 'Standard room · 102 seated · guests see it on the day.' });
  assert.equal(seatPlanRoomName(null), 'Room size not set');
  assert.equal(seatPlanRoomName({ width: 24, length: 18 }), '24 × 18 m room');
  assert.match(seatPlanHeadline({ units: [], seated: 0, roomName: 'r', dayHasCome: true, showingEarly: false }).status, /guests see it today/);
  // The editor feeds it data, never a typed figure.
  const ed = editor();
  assert.match(ed, /seatPlanHeadline\(\{\s*units: displayUnits\.map/);
  assert.match(ed, /unseated=\{unseatedComing\}/);
});

test('4 · "Move … to…" lists only tables with room for the party (a linked unit is one row)', () => {
  const units = [
    { id: 'u7', label: 'Table 7', free: 0, tableIds: ['t7'] },
    { id: 'u11', label: 'Table 11', free: 2, tableIds: ['t11'] },
    { id: 'u13', label: 'Table 13', free: 1, tableIds: ['t13'] },
    { id: 'g', label: '1 + 2', free: 3, tableIds: ['t1', 't2'] },
  ];
  const got = moveTargets(units, { currentTableId: 't7', party: 2 });
  assert.deepEqual(got.map((o) => [o.id, o.current]), [
    ['u7', true],
    ['u11', false],
    ['g', false],
  ]);
  const ed = editor();
  assert.match(ed, /<MoveGuestSheet/);
  assert.match(ed, /label: '\+ New table'/);
  // 🪑 10 Dec 2026 (controller review of #8967): the new table is made now; its party waits in the list for Done.
  assert.match(ed, /setSeatWhenMade\(\{ tableId, ids: party\.map\(\(g\) => g\.guest_id\)/);
});

function tbl(over: Partial<EventTableRow> & Pick<EventTableRow, 'table_id'>): EventTableRow {
  return {
    public_id: over.table_id,
    event_id: 'e',
    table_label: over.table_id,
    table_type: 'round_10',
    capacity: 10,
    sort_order: 0,
    x_pos: null,
    y_pos: null,
    rotation_deg: 0,
    removed_seats: [],
    link_group_id: null,
    link_group_label: null,
    ...over,
  };
}

test('5 · Auto arrange places new tables only in free space — every placed table stays put', () => {
  const rect = { width: 400, height: 600 };
  const ppm = rect.width / 20;
  const footprintOf = (t: EventTableRow) => {
    const g = tableGeometry(shapeHintFor(t.table_type), t.capacity);
    const s = M_PER_PX * ppm; // 📏 the editor draws every table at the one scale
    return { w: g.box.w * s, h: g.box.h * s };
  };
  const placed = [tbl({ table_id: 'a', x_pos: 30, y_pos: 40 }), tbl({ table_id: 'b', x_pos: 70, y_pos: 40 })];
  const fresh = tbl({ table_id: 'new:Table 3', sort_order: 5 });
  const res = solveAutoLayout({
    tables: [...placed, fresh],
    keepPlaced: new Set(['a', 'b']),
    floorPlan: { ...DEFAULT_FLOOR_PLAN, dance_enabled: false, cocktail_enabled: false },
    rect,
    footprintOf,
    aisleM: 0.9,
    pxPerMeter: ppm,
  });
  assert.deepEqual(res.placed.a, { x: 30, y: 40 }, 'a placed table moved');
  assert.deepEqual(res.placed.b, { x: 70, y: 40 }, 'a placed table moved');
  const p = res.placed['new:Table 3'];
  assert.ok(p, 'the new table found no free space');
  const pose = (t: EventTableRow, x: number, y: number) => {
    const g = tableGeometry(shapeHintFor(t.table_type), t.capacity);
    return { tableId: t.table_id, shape: shapeHintFor(t.table_type), capacity: t.capacity, x: (x / 100) * rect.width, y: (y / 100) * rect.height, rot: 0, scale: footprintOf(t).w / g.box.w, linkGroupId: null };
  };
  const ok = checkPlacement(pose(fresh, p.x, p.y), { others: placed.map((t) => pose(t, Number(t.x_pos), Number(t.y_pos))), zones: [] }, { gapPx: 0.9 * ppm });
  assert.ok(ok.valid, 'the new table overlaps a placed one');
  // The editor sends the couple's tables as fixed.
  assert.match(editor(), /keepPlaced,\s*floorPlan:/);
});

test('6 · the server’s Undo is an intent of autoArrange — no new server action; the editor rings the changed tables', () => {
  const actions = code('actions.ts');
  assert.match(actions, /formData\.get\('intent'\) === 'undo'/);
  assert.doesNotMatch(actions, /export async function undoAutoArrange/, 'Undo became its own exported server action');
  assert.match(actions, /seatedGuestIds: rows\.map\(\(r\) => r\.guest_id\)/, 'Undo would not know who this run seated');
  /* 10 Dec 2026 (owner: seat changes wait for Done, no Undo on the seat plan): the editor no longer calls the server's
     undo intent (it stays for the action's own callers); a table a waiting change touches wears the dashed ring. */
  const ed = editor();
  assert.doesNotMatch(ed, /fd\.set\('intent', 'undo'\)/, 'the seat plan has an Undo again');
  assert.match(ed, /waitingTables\.has\(t\.table_id\)/, 'the ring on changed tables is gone');
  assert.match(ed, /data-seat-waiting=\{t\.table_id\}/);
});

test('7 · REACHABLE: Guests › Seats → the editor → on a phone the head, ⋯ → Share & print → the A3', () => {
  const page = code('page.tsx');
  assert.match(page, /const editor = editorFor\([\s\S]{0,200}host: inGuests \? 'guests' : 'maker',[\s\S]*if \(inGuests\) \{\s*return \(\s*<SeatPlanInGuests/, 'Guests › Seats no longer draws the editor');
  const ed = editor();
  /* The Studio's phone draws its compact head (studio round 3, 2026-10-08); every other phone the shipped one. */
  assert.match(ed, /\{studioSeat \? studioHead : isPhone \? phoneHead : doorStrip\}/, 'a phone still gets the desk bar instead of its head');
  /* 🗂 R4: Guests › Seats draws no desk command bar at any width — its verbs are the head's ⋯ and the thumb row. */
  assert.match(ed, /\{isPhone \|\| inGuests \? null : \(\s*<CommandBar>/);
  /* ⋯'s menu is one copy (`phoneMore`), drawn by the shipped head and the Studio's (2026-10-08). */
  const more = ed.slice(ed.indexOf('const phoneMore = ('), ed.indexOf('const phoneTrailing = ('));
  assert.match(ed, /<PhoneSeatPlanHead[\s\S]{0,600}?more=\{phoneMore\}/, 'the phone head no longer draws ⋯’s menu');
  assert.match(more, /\{shareMenuBody\}/, '⋯ does not hold Share & print');
  assert.match(more, /\{addMenuBody\}/, '⋯ does not hold Add a table/element');
  assert.match(ed, /href=\{`\/dashboard\/\$\{eventId\}\/seating\/export\?mode=moodboard`\}/, 'Share & print does not reach the A3 seat plan');
  assert.match(ed, /\{phoneFoot\}/);
  assert.match(ed, /\{moveSheet\}/);
  const maker = readFileSync(join(process.cwd(), 'app', 'dashboard', '[eventId]', 'launch', '_components', 'maker-details.tsx'), 'utf8');
  assert.match(maker, /bodies\.seating = \(/, 'Details no longer hosts the Seat plan');
});

test('8 · Guests › Seats pop-ups on a phone (owner, live iPhone 2026-10-29): the sheet names the piece on the ✕ row, keeps its gutter, draws ONE ✕, and the marker steps are buttons', () => {
  const src = editor();
  // the people sheet: its heading is the picked piece's name, on the ✕'s row, clear of it; the body in the 16 px gutter
  const sheet = src.slice(src.indexOf('labelledById="seat-plan-people-title"'), src.indexOf('</Sheet>', src.indexOf('labelledById="seat-plan-people-title"')));
  assert.match(sheet, /className="flex min-w-0 flex-col gap-2 px-4 pb-4" data-seat-plan-people="sheet"/, 'the Seats sheet lost its 16 px gutter');
  assert.match(sheet, /<div className="flex min-h-11 items-center pr-10 pt-3">\s*<h2 id="seat-plan-people-title"/, 'the sheet heading is not on the ✕ row');
  assert.match(sheet, /\{dockInline \? pieceName\(\) :/, 'a picked table or piece is not named in the sheet heading');
  // the dock drawn inside that sheet draws no name row and no second ✕
  assert.match(src, /const dockInSheet = inGuests && isPhone;/, 'the dock no longer knows it sits in the Guests sheet');
  const docks = [...src.matchAll(/onDismiss=\{([^}]*)\}/g)].map((m) => m[1]!).filter((d) => /clearSelection/.test(d));
  assert.ok(docks.length >= 2, 'the read-only and marker docks moved — re-aim');
  for (const d of docks) assert.match(d, /!dockInSheet/, `a dock inside the Guests sheet draws a second ✕ (${d})`);
  // the marker's Done / Remove on a phone are THE ActionButton — never a bordered box that reads as a field
  const marker = src.slice(src.indexOf("if (dockPrimary === 'marker' && selM) {"), src.indexOf("if (dockPrimary === 'notice' && !notice && autoRun) {"));
  assert.ok(marker.length > 200, 'the marker dock moved — re-aim this guard');
  assert.match(marker, /const doneBtn = big \? \(\s*<span className="ml-auto inline-flex">\s*<ActionButton tone="brand" main icon=\{Check\} label="Done"/, 'the marker Done is not the shared filled step on a phone');
  assert.match(marker, /const removeBtn = big \? \(\s*<ActionButton tone="danger"/, 'the marker Remove is not the shared button on a phone');
  assert.match(marker, /\{big \? <div className="flex flex-wrap items-center gap-2">\{mBody\}<\/div> : mBody\}/, 'the marker steps are stretched one per line again');
  assert.match(marker, /\{big \? 'The stage stays on the plan — drag it to move it\.' : '· permanent'\}/, 'the Stage says an orphan "· permanent" on a phone');
});

test('9 · a guest card opened from a seat: its verbs at the foot (never clipped above the card), the whole screen on a phone, Back closes it', () => {
  const card = stripComments(readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/guests/_components/guest-card-sheet.tsx'), 'utf8'));
  const actionsAt = card.indexOf('data-guest-card-actions');
  assert.ok(actionsAt > card.indexOf('<InspectorColumn eyebrow="Guest"'), 'the surface verbs are drawn above the card again — the sticky head clips them');
  const css = readFileSync(join(process.cwd(), 'app/globals.css'), 'utf8');
  assert.match(css, /@media \(max-width: 700\.98px\) \{\s*\.sn-inspector-sheet\.sn-inspector-sheet--alone \{\s*left: 0;/, 'a card with no list behind it is offset by a dim strip on a phone');
  assert.match(css, /\.sn-inspector-sheet \[data-guest-card-actions\] \{\s*position: sticky;/, 'the card verbs are not pinned to the sheet foot');
});

test('10 · zoomed all the way in, a seat name reads at body size (owner 2026-10-30, "names on the seats are normal font size")', () => {
  // On screen a name is SEAT_NAME_PX × zoom × tableScale (the editor's to-scale factor). Every table type, on a
  // 358 / 390 px phone and an 820 px tablet canvas of the free board, must reach ≥ 13 px at the closest zoom.
  const caps: Record<TableType, number> = {
    round_8: 8, round_10: 10, round_12: 12, long_banquet_6: 6, long_banquet_8: 8, long_banquet_10: 10,
    family_head_12: 12, family_head_14: 14, family_head_16: 16, sweetheart_2: 2, serpentine: 10, square: 12,
  };
  // 📏 One scale for every table (owner 5 Dec 2026): the type no longer changes how big a chair — or a name — draws.
  const scaleOf = (_type: TableType, canvasW: number) => M_PER_PX * (canvasW / DEFAULT_ROOM_M.w);
  for (const w of [358, 390, 820]) {
    const types = Object.keys(caps) as TableType[];
    const zMax = planMaxZoom(types.map((t) => scaleOf(t, w)));
    for (const t of types) {
      const px = SEAT_NAME_PX * zMax * scaleOf(t, w);
      assert.ok(px >= 13, `${t} on a ${w} px canvas: a seat name is only ${px.toFixed(1)} px at the closest zoom`);
    }
    // a plan of just round tables of 8 (the common case) on the 390 phone: names land at ~13.5 px, not 5
    if (w === 390) {
      const z = planMaxZoom([scaleOf('round_8', 390)]);
      const px = SEAT_NAME_PX * z * scaleOf('round_8', 390);
      assert.ok(px >= 13 && px <= 15, `round tables on a 390 px phone: ${px.toFixed(1)} px at the closest zoom`);
      // 📏 At the one scale (owner 5 Dec 2026) a round of 8 draws ~18% bigger, so names reach body size at ~5.5×, not 6.4×.
      assert.ok(z > 5, `the 2D plan's closest zoom on a phone fell back to ${z.toFixed(2)} (it was a fixed 2.6, names ~5 px)`);
    }
  }
  assert.equal(SEAT_NAME_PX_AT_MAX_ZOOM, 13.5);
  assert.equal(planMaxZoom([]), PLAN_ZOOM_MAX_FLOOR, 'no tables: the old cap stands');
  assert.equal(planMaxZoom([5]), PLAN_ZOOM_MAX_FLOOR, 'never closer-capped than before');

  // the editor clamps every zoom (pinch · wheel · + −) to THAT cap, and Fit still opens where it always did
  const ed = editor();
  assert.doesNotMatch(ed, /const ZOOM_MAX = /, 'a fixed 2D zoom cap is back');
  assert.match(ed, /const clampZoom = \(z: number\) => Math\.max\(ZOOM_MIN, Math\.min\(zoomMaxRef\.current, z\)\);/);
  // 🪑 the same per-table scales also say from where the chairs show (`chairsShowAt`, seat plan BUILD-PLAN § 4 row 7)
  assert.match(ed, /const tableScalesAt1 = metricPpm\s*\?\s*tables\.map\(/, 'the cap is not computed from this canvas + tables');
  assert.match(ed, /zoomMaxRef\.current = planMaxZoom\(tableScalesAt1\);/, 'the cap is not computed from this canvas + tables');
  // 📐 Since 2026-11-20 Fit frames the ROOM, through the shared core (`fitRoom`, 🔒 the-floor-fits-the-room.test.ts). What
  // is pinned HERE is unchanged: it is capped at the old 2.6, so Fit never opens closer than it always did.
  assert.match(ed, /maxZoom: Math\.min\(PLAN_ZOOM_MAX_FLOOR, zoomMaxRef\.current\),/, 'Fit no longer opens at the old frame');
  // the name the cap is sized for is the one drawn: SEAT_NAME_PX on the seat label
  assert.match(ed, new RegExp(`absolute z-10 line-clamp-2 break-words text-\\[${SEAT_NAME_PX}px\\]`), 'the seat name size moved — planMaxZoom sizes for the wrong text');
});
