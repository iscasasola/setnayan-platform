/**
 * 🔒 READ A FLOOR PLAN (lib/floor-plan-read.ts — owner 5 Dec 2026 "Approve as drawn"; specs
 * prototypes/venue_blueprint_upload_2026-12-05/index.html + PLAN.md).
 *   · the parser drops what is malformed, never guesses a size, clamps to 500 m, snaps doors to left · middle · right;
 *   · a failed answer (not JSON) is null — a failure, never "no halls";
 *   · one known length works out every unknown size by one scale and labels each one;
 *   · Add these halls stays off until every hall switched on has a size and no doors clash;
 *   · the save is checked again whole (partners mutual, doors on real walls);
 *   · DXF / DWG are told from their bytes.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FLOOR_PLAN_PROMPT,
  namesShort,
  PLAN_WORDS,
  applyOneLength,
  clashLineFor,
  clashWords,
  cleanPlanSave,
  doorClashes,
  drawPlan,
  floorPlanFolder,
  hallTail,
  joinedGroups,
  joinedNames,
  joinedWords,
  lengthChoices,
  nameFromWritten,
  needsOneLength,
  outcomeWords,
  parseFloorPlanJson,
  parseMetres,
  partnerPairs,
  readyToAdd,
  setPartner,
  sizeShort,
  sniffCad,
  snapAlong,
  sqmWords,
  toPlanSave,
  type FloorPlanRead,
} from './floor-plan-read';

/** The drawing's sample: Quezon 1 · 2 · 3, two airwalls, a foyer, 5 front doors and 2 service doors. */
const HOTEL = JSON.stringify({
  halls: [
    { name: 'QUEZON 1', box: { x: 0, y: 0, w: 14, h: 24 }, widthM: 14, lengthM: 24, sizeFrom: 'written' },
    { name: 'QUEZON 2', box: { x: 14, y: 0, w: 14, h: 24 }, widthM: 14, lengthM: 24, sizeFrom: 'written' },
    { name: 'QUEZON 3', box: { x: 28, y: 0, w: 14, h: 24 }, widthM: 14, lengthM: 24, sizeFrom: 'written' },
  ],
  areas: [{ name: 'FOYER', box: { x: 0, y: 24, w: 42, h: 6 }, widthM: 42, lengthM: 6, sizeFrom: 'written' }],
  airwalls: [
    { between: [0, 1], x1: 14, y1: 0, x2: 14, y2: 24 },
    { between: [1, 2], x1: 28, y1: 0, x2: 28, y2: 24 },
  ],
  doors: [
    { hall: 0, wall: 'front', at: 0.15, kind: 'main', into: 'the foyer' },
    { hall: 0, wall: 'front', at: 0.85, kind: 'main', into: 'the foyer' },
    { hall: 1, wall: 'front', at: 0.5, kind: 'main', into: 'the foyer' },
    { hall: 2, wall: 'front', at: 0.15, kind: 'main', into: 'the foyer' },
    { hall: 2, wall: 'front', at: 0.3, kind: 'main', into: 'the foyer' },
    { hall: 0, wall: 'back', at: 0.5, kind: 'service', into: 'service corridor' },
    { hall: 2, wall: 'back', at: 0.5, kind: 'service', into: 'service corridor' },
  ],
  fixed: [{ hall: 1, kind: 'stage', widthM: 8, lengthM: 3, wall: 'back', sizeFrom: 'written' }],
  notRead: [],
});

const read = (): FloorPlanRead => {
  const r = parseFloorPlanJson(`Here it is:\n${HOTEL}\n`);
  assert.ok(r, 'the sample parses');
  return r!;
};

test('the sample hotel plan reads as drawn: three halls on, the foyer off, joined, stage on Quezon 2', () => {
  const r = read();
  assert.deepEqual(r.halls.map((h) => h.name), ['Quezon 1', 'Quezon 2', 'Quezon 3', 'Foyer']);
  assert.deepEqual(r.halls.map((h) => h.add), [true, true, true, false]);
  assert.equal(r.halls[0]!.written, 'QUEZON 1');
  assert.equal(r.halls[0]!.from, 'written');
  assert.equal(sizeShort(r.halls[0]!), '14 × 24 m');
  assert.equal(sqmWords(r.halls[0]!), '336 sqm');
  assert.deepEqual(r.joined, [[0, 1, 2]]);
  assert.equal(joinedWords(r, r.joined[0]!), '1 + 2 + 3 can be booked joined');
  assert.equal(hallTail(r, 0), '2 Main · 1 Service');
  assert.equal(hallTail(r, 1), '1 Main · Stage');
  assert.equal(r.doors.length, 7);
  // "Connects to" is ONE hall: the first airwall pairs 1 and 2; Quezon 3 stands alone until the venue picks.
  assert.deepEqual(r.halls.map((h) => h.connectsTo), [1, 0, null, null]);
});

test('doors snap to the three places on a wall; the drawing’s Door 4 and Door 5 clash', () => {
  assert.equal(snapAlong(0.1), 'left');
  assert.equal(snapAlong(0.5), 'middle');
  assert.equal(snapAlong(0.9), 'right');
  assert.equal(snapAlong(80), 'right');
  assert.equal(snapAlong(null), 'middle');
  const r = read();
  const clashes = doorClashes(r.doors, r.halls);
  assert.equal(clashes.length, 1);
  assert.deepEqual(clashes[0], { hall: 2, wall: 'front', along: 'left', doors: [4, 5] });
  assert.equal(clashWords(clashes[0]!), 'Two doors share the left of the front wall.');
  assert.equal(clashLineFor(r.doors[4]!, clashes), 'Front · same place as Door 4');
  assert.equal(clashLineFor(r.doors[3]!, clashes), null);
  assert.deepEqual(readyToAdd(r), { ok: false, why: PLAN_WORDS.needClash });
  // "Pick Right for Door 5 and the warning goes."
  const fixed = { ...r, doors: r.doors.map((d) => (d.no === 5 ? { ...d, along: 'right' as const } : d)) };
  assert.equal(doorClashes(fixed.doors, fixed.halls).length, 0);
  assert.deepEqual(readyToAdd(fixed), { ok: true, count: 3 });
  // A door switched off ("Not a door") or on a hall switched off never clashes.
  const off = { ...r, doors: r.doors.map((d) => (d.no === 5 ? { ...d, keep: false } : d)) };
  assert.equal(doorClashes(off.doors, off.halls).length, 0);
});

test('a size that could not be read is never guessed; half a size is no size; sizes clamp to 500 m', () => {
  const r = parseFloorPlanJson(
    JSON.stringify({
      halls: [
        { name: 'A', box: { x: 0, y: 0, w: 1, h: 2 }, widthM: null, lengthM: null, sizeFrom: 'none' },
        { name: 'B', box: { x: 1, y: 0, w: 1, h: 2 }, widthM: 12, lengthM: null, sizeFrom: 'written' },
        { name: 'C', box: { x: 2, y: 0, w: 1, h: 2 }, widthM: 900, lengthM: '20', sizeFrom: 'scale' },
        { name: 'D', box: { x: 3, y: 0, w: 1, h: 2 }, widthM: -4, lengthM: 3 },
      ],
    }),
  )!;
  assert.deepEqual(r.halls.map((h) => [h.widthM, h.lengthM, h.from]), [
    [null, null, 'none'],
    [null, null, 'none'],
    [500, 20, 'scale'],
    [null, null, 'none'],
  ]);
  assert.equal(sizeShort(r.halls[0]!), '? × ? m');
  assert.equal(needsOneLength(r), true);
  assert.deepEqual(readyToAdd(r), { ok: false, why: PLAN_WORDS.needSize });
  // Switching the unsized halls off is the other honest way through.
  const off = { ...r, halls: r.halls.map((h) => ({ ...h, add: h.widthM !== null })) };
  assert.deepEqual(readyToAdd(off), { ok: true, count: 1 });
});

test('a failed answer is null (a failure, never "no halls"); junk inside is dropped one item at a time', () => {
  assert.equal(parseFloorPlanJson('I could not read this.'), null);
  assert.equal(parseFloorPlanJson('{ not json'), null);
  assert.equal(parseFloorPlanJson('[1,2]'), null);
  const empty = parseFloorPlanJson('{"halls":[],"notRead":["This is not a floor plan."]}')!;
  assert.equal(empty.halls.length, 0);
  assert.deepEqual(empty.notRead, ['This is not a floor plan.']);
  const junk = parseFloorPlanJson(
    JSON.stringify({
      halls: [{ name: '' }, 'x', { name: 'Ok' }],
      // The model's indices are ITS list's: 'Ok' is its hall 2 (the two junk entries before it are dropped).
      doors: [{ hall: 2, wall: 'up' }, { hall: 0, wall: 'front' }, { hall: 2, wall: 'left', kind: 'door' }],
      fixed: [{ hall: 2, kind: 'piano' }, { hall: 2, kind: 'pillar' }],
    }),
  )!;
  assert.deepEqual(junk.halls.map((h) => h.name), ['Ok']);
  // A door with no real wall is never saved silently; a door of an unknown kind is a Main door the venue can flip.
  assert.deepEqual(junk.doors.map((d) => [d.wall, d.kind, d.along]), [['left', 'main', 'middle']]);
  assert.deepEqual(junk.halls[0]!.fixed.map((f) => f.kind), ['pillar']);
});

test('ONE known length works out every unknown size by one scale, and says where each came from', () => {
  const photo = parseFloorPlanJson(
    JSON.stringify({
      halls: [
        { name: 'QUEZON 1', box: { x: 0, y: 0, w: 98, h: 168 }, sizeFrom: 'none' },
        { name: 'QUEZON 2', box: { x: 98, y: 0, w: 98, h: 168 }, sizeFrom: 'none' },
        { name: 'QUEZON 3', box: { x: 196, y: 0, w: 98, h: 168 }, sizeFrom: 'none' },
      ],
      airwalls: [{ between: [0, 1] }, { between: [1, 2] }],
    }),
  )!;
  const choices = lengthChoices(photo);
  assert.deepEqual(
    choices.map((c) => c.label),
    ['Front of Quezon 1', 'Side of Quezon 1', 'Front of Quezon 2', 'Side of Quezon 2', 'Front of Quezon 3', 'Side of Quezon 3', 'Whole front, 1 to 3'],
  );
  const worked = applyOneLength(photo, 'front:1', parseMetres('14'));
  assert.deepEqual(worked.halls.map((h) => sizeShort(h)), ['14 × 24 m', '14 × 24 m', '14 × 24 m']);
  assert.deepEqual(worked.halls.map((h) => h.from), ['length', 'typed', 'length']);
  assert.deepEqual(readyToAdd(worked), { ok: true, count: 3 });
  // The whole front of the joined three, 42 m → the same sizes, every one "From your length".
  const whole = applyOneLength(photo, 'whole:0', 42);
  assert.deepEqual(whole.halls.map((h) => [sizeShort(h), h.from]), [['14 × 24 m', 'length'], ['14 × 24 m', 'length'], ['14 × 24 m', 'length']]);
  // No usable length → nothing changes (never a guess).
  assert.equal(applyOneLength(photo, 'front:1', parseMetres('abc')), photo);
  assert.equal(applyOneLength(photo, 'front:9', 14), photo);
  assert.equal(parseMetres('0'), null);
  assert.equal(parseMetres('12,5'), 12.5);
  assert.equal(parseMetres('600'), 500);
  // A size written on the plan is kept: the length only fills what was unknown.
  const mixed = { ...photo, halls: photo.halls.map((h, i) => (i === 0 ? { ...h, widthM: 10, lengthM: 20, from: 'written' as const } : h)) };
  assert.deepEqual(applyOneLength(mixed, 'front:1', 14).halls.map((h) => h.from), ['written', 'typed', 'length']);
});

test('"Connects to" is one hall, saved both ways; picking a new partner lets the old ones go', () => {
  const r = read();
  const h = setPartner(r.halls, 2, 1);
  assert.deepEqual(h.map((x) => x.connectsTo), [null, 2, 1, null]);
  assert.deepEqual(setPartner(h, 2, null).map((x) => x.connectsTo), [null, null, null, null]);
  assert.deepEqual(setPartner(h, 0, 0).map((x) => x.connectsTo), [null, 2, 1, null]);
});

test('the save carries only what is switched on; the server checks it again whole', () => {
  const r = read();
  const fixed = { ...r, doors: r.doors.map((d) => (d.no === 5 ? { ...d, along: 'right' as const } : d)) };
  const save = toPlanSave(fixed);
  assert.deepEqual(save.halls.map((h) => h.name), ['Quezon 1', 'Quezon 2', 'Quezon 3']);
  assert.deepEqual(save.halls.map((h) => h.doors.length), [3, 1, 3]);
  assert.deepEqual(save.halls[1]!.fixed, [{ kind: 'stage', w: 8, l: 3, wall: 'back' }]);
  assert.deepEqual(save.joined, [[0, 1, 2]]);
  assert.deepEqual(partnerPairs(save), [[0, 1]]);
  const clean = cleanPlanSave(JSON.parse(JSON.stringify(save)));
  assert.equal(clean.ok, true);

  // Switching Quezon 2 off re-points the list: its partner lets go, the joined group shrinks.
  const noTwo = toPlanSave({ ...fixed, halls: fixed.halls.map((x, i) => (i === 1 ? { ...x, add: false } : x)) });
  assert.deepEqual(noTwo.halls.map((h) => [h.name, h.connectsTo]), [['Quezon 1', null], ['Quezon 3', null]]);
  assert.deepEqual(noTwo.joined, [[0, 1]]);

  const bad = (patch: (s: ReturnType<typeof toPlanSave>) => unknown) => cleanPlanSave(patch(JSON.parse(JSON.stringify(save))));
  assert.deepEqual(bad(() => ({ halls: [] })), { ok: false, error: PLAN_WORDS.needOne });
  assert.deepEqual(bad((s) => ((s.halls[0]!.widthM = 0), s)), { ok: false, error: PLAN_WORDS.needSize });
  assert.deepEqual(bad((s) => ((s.halls[0]!.connectsTo = 2), s)), { ok: false, error: 'A hall connects to one other hall, both ways.' });
  assert.deepEqual(bad((s) => ((s.halls[2]!.name = 'quezon 1'), s)), { ok: false, error: 'Two of those names are the same.' });
  assert.deepEqual(bad((s) => ((s.halls[0]!.doors[0] = { kind: 'main', wall: 'roof', along: 'left' } as never), s)), { ok: false, error: 'Pick the door, its wall and where along it.' });
  assert.deepEqual(bad((s) => ((s.halls[0]!.doors[1] = { ...s.halls[0]!.doors[0]! }), s)), { ok: false, error: PLAN_WORDS.needClash });
});

test('DXF and DWG are told from their bytes; the plan is kept in the shop’s private floor-plans folder', () => {
  const enc = (s: string) => new TextEncoder().encode(s);
  assert.equal(sniffCad(enc('AC1032\0\0\0\0\0\0')), 'dwg');
  assert.equal(sniffCad(enc('  0\nSECTION\n  2\nHEADER\n')), 'dxf');
  assert.equal(sniffCad(enc('%PDF-1.7 rest')), null);
  assert.equal(outcomeWords({ status: 'refused', reason: 'cad' }), 'Save it as a PDF from your CAD program, then upload that.');
  assert.equal(outcomeWords({ status: 'refused', reason: 'too_big' }), 'The file is too big. Save a smaller PDF.');
  assert.equal(outcomeWords({ status: 'refused', reason: 'not_plan' }), 'Only PDF, JPG, PNG or a photo is read.');
  assert.equal(outcomeWords({ status: 'failed', fileName: 'x.pdf' }), 'We couldn’t read this plan just now.');
  assert.equal(outcomeWords({ status: 'empty', fileName: 'x.pdf' }), 'We didn’t find any halls on this page.');
  assert.equal(floorPlanFolder('abc'), 'supplier-files/abc/floor-plans');
});

test('names, joined words, the prompt and the drawn plan', () => {
  assert.equal(nameFromWritten('QUEZON 1'), 'Quezon 1');
  assert.equal(nameFromWritten('GRAND BALLROOM-A'), 'Grand Ballroom-A');
  assert.equal(nameFromWritten('Rizal Hall'), 'Rizal Hall');
  assert.equal(joinedNames(['Quezon 1', 'Quezon 2', 'Quezon 3']), 'Quezon 1 + 2 + 3');
  assert.equal(joinedNames(['Rizal', 'Mabini']), 'Rizal + Mabini');
  assert.deepEqual(joinedGroups(4, [[0, 1], [2, 3], [9, 1]]), [[0, 1], [2, 3]]);
  // The prompt asks for no guessed size, and for the entrance side at the bottom (front = the wall you walk in by).
  assert.match(FLOOR_PLAN_PROMPT, /NEVER estimate a size/);
  assert.match(FLOOR_PLAN_PROMPT, /at the BOTTOM/);
  const d = drawPlan(read())!;
  assert.equal(d.halls.length, 4);
  assert.equal(d.doors.length, 7);
  assert.equal(d.airwalls.length, 2);
  // Front doors sit on the bottom edge of their hall; back doors on the top.
  const q1 = d.halls[0]!;
  assert.ok(Math.abs(d.doors[0]!.y - (q1.y + q1.h)) < 0.01);
  assert.ok(Math.abs(d.doors[5]!.y - q1.y) < 0.01);
  assert.equal(d.doors.filter((x) => x.clash).map((x) => x.no).join(), '5');
});

test('namesShort says a run of names once (drawing 4a "Quezon 1 · 2 · 3")', () => {
  assert.equal(namesShort(['Quezon 1', 'Quezon 2', 'Quezon 3']), 'Quezon 1 · 2 · 3');
  assert.equal(namesShort(['Grand Hall', 'Garden']), 'Grand Hall · Garden');
  assert.equal(namesShort(['Rizal Hall A', 'Rizal Hall B']), 'Rizal Hall A · B');
  assert.equal(namesShort(['Solo']), 'Solo');
});
