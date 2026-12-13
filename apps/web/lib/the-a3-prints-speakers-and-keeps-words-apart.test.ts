/**
 * 🖨 THE A3 SEAT PLAN: THE SPEAKERS PRINT, NO WORD CROSSES ANOTHER, AND A SHEET WITHOUT THE GUEST LIST SAYS WHY
 * (seat-plan audit 7 Dec 2026, U11 b · c · d — owner: "Double check and finish all that we need for seat plan").
 *
 * What fails here if somebody breaks it:
 *   1. the Speakers part (the Room step's "＋ Speakers") is missing from the sheet, cut ("SP…"), or printed at another
 *      size than the editor saved — including speakers standing in the foyer below the hall; or its word, printed
 *      beside its small box, crosses another word: a booth's beside it in the foyer, "STAGE" when it stands on the
 *      stage (the first build checked it only against the parts printed AFTER it, so neither was ever in its way);
 *   2. a table standing on the stage prints its name across "STAGE" (the real Cale-Ice A3 printed "Sweet…" over it):
 *      both words whole and apart, the truss's frame across the stage crossing neither — and a stage with nothing on
 *      it prints its word exactly where it always did — and STILL apart when a speaker takes the one height "STAGE"
 *      had left (it fell back to the stage's middle, across the sweetheart's name);
 *   3. a sheet printed by a helper the hosts did not give the guest list prints a name, a count of nobody ("0 seated",
 *      "0/12", an "open seat" on every chair, an UNSEATED box), or does not say why.
 *
 * SABOTAGE (seen RED, then restored): the speakers' `els.push` removed (1 fails); `clearWordAt` returning `mid` always
 * (2 fails: "STAGE" and the sweetheart's name cross each other); `chairlessSide` never asked (2 fails: the name is cut
 * to "Sweet…"); `namesWithheld` ignored (`const withheld = false` — 3 fails: the summary does not say why); the tag
 * placed against no word printed before it (`planWords` left out of its tiers — 1 fails: on the stage, "SPEAKERS"
 * prints across "STAGE"; and the first build's tag, checked only against later parts, failed the foyer case: across
 * both booths' words); `clearWordAt` searching heights only, falling back to the middle (1 fails: "STAGE" crosses
 * "Sweetheart" and its count when the speakers stand in its band).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFPage, type PDFFont } from 'pdf-lib';
import { DEFAULT_FLOOR_PLAN, type EventTableRow, type FloorPlanRow } from '@/lib/seating';
import { GUEST_NAMES_NOT_GIVEN, NAMES_NOT_SHOWN_CELL } from '@/lib/guest-names-not-given';
import { buildSeatingPdf, chairlessSide, type SeatingPdfInput } from './seating-pdf';

type Word = { text: string; x: number; y: number; size: number; font: PDFFont | undefined; page: number };
type Rect = { x: number; y: number; w: number; h: number; page: number };

/** Every word and rectangle the sheet draws, in order, with its page. */
async function drawn(over: Partial<SeatingPdfInput>): Promise<{ words: Word[]; rects: Rect[] }> {
  const words: Word[] = [];
  const rects: Rect[] = [];
  const pages: PDFPage[] = [];
  const pageOf = (p: PDFPage) => (pages.includes(p) ? pages.indexOf(p) : pages.push(p) - 1);
  const P = PDFPage.prototype;
  const saved = { drawText: P.drawText, drawRectangle: P.drawRectangle };
  P.drawText = function (this: PDFPage, text, o = {}) {
    words.push({ text, x: o.x ?? 0, y: o.y ?? 0, size: o.size ?? 0, font: o.font, page: pageOf(this) });
    return saved.drawText.call(this, text, o);
  };
  P.drawRectangle = function (this: PDFPage, o = {}) {
    rects.push({ x: o.x ?? 0, y: o.y ?? 0, w: o.width ?? 0, h: o.height ?? 0, page: pageOf(this) });
    return saved.drawRectangle.call(this, o);
  };
  try {
    await buildSeatingPdf({
      mode: 'moodboard',
      appUrl: 'https://example.test',
      event: { display_name: 'Ana & Ben', slug: null, event_date: '2026-12-12', monogram_text: 'A · B', monogram_color: '#a8843f' },
      tables: [],
      assignments: [],
      guests: [],
      floorPlan: ROOM,
      booths: [],
      signs: [],
      coupleRoles: new Set(['bride', 'groom']),
      palette: [],
      logoPng: null,
      ...over,
    });
  } finally {
    Object.assign(P, saved);
  }
  return { words, rects };
}
/** A word's ink on the page: its capitals over the baseline, a descender under it. */
const inkOf = (w: Word) => {
  const tw = w.font!.widthOfTextAtSize(w.text, w.size);
  return { x0: w.x, x1: w.x + tw, y0: w.y - w.size * 0.25, y1: w.y + w.size * 0.75 };
};
const cross = (a: ReturnType<typeof inkOf>, b: ReturnType<typeof inkOf>) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** A 30 × 20 m hall with a 9 × 3.2 m stage at its head, and a 7 m foyer below it. */
const ROOM: FloorPlanRow = {
  ...DEFAULT_FLOOR_PLAN,
  venue_width_m: 30,
  venue_length_m: 20,
  stage_x: 50,
  stage_y: 12,
  stage_w: 30,
  stage_h: 16,
  dance_enabled: false,
  cocktail_enabled: true,
  cocktail_label: 'Foyer',
  cocktail_x: 50,
  cocktail_y: 117.5,
  cocktail_w: 100,
  cocktail_h: 35,
};
function tbl(over: Partial<EventTableRow> & Pick<EventTableRow, 'table_id'>): EventTableRow {
  return { public_id: over.table_id, event_id: 'evt', table_label: over.table_id, table_type: 'round_10', capacity: 10, sort_order: 0, x_pos: 50, y_pos: 50, rotation_deg: 0, removed_seats: [], link_group_id: null, link_group_label: null, ...over };
}
/** The couple's sweetheart, standing on the stage just under its middle — Cale-Ice's own (turned 180°, chairs to the front). */
const SWEETHEART = tbl({ table_id: 'sw', table_label: 'Sweetheart', table_type: 'sweetheart_2', capacity: 2, x_pos: 50, y_pos: 13, rotation_deg: 180 });

test('1 · the speakers print as a labelled box at the size the editor saved — 1 × 1 m when none — the foyer included', async () => {
  const off = await drawn({});
  assert.ok(!off.words.some((w) => w.text === 'SPEAKERS'), 'speakers that are off still print');

  const at = (x: number, y: number, size: { w: number | null; l: number | null } = { w: null, l: null }) =>
    drawn({ floorPlan: { ...ROOM, speakers_enabled: true, speakers_x: x, speakers_y: y, speakers_width_m: size.w, speakers_length_m: size.l } });
  const plain = await drawn({});
  const scale = (() => {
    // Points per metre on this sheet: the hall's wall is drawn 30 m wide (the room's own border, the widest rectangle).
    const wall = plain.rects.filter((r) => r.page === 0).sort((a, b) => b.w - a.w).find((r) => Math.abs(r.w / r.h - 30 / 20) < 1e-6)!;
    return wall.w / 30;
  })();

  for (const [x, y] of [
    [80, 60],
    [30, 118], // in the foyer below the hall (#8856 lets the editor save it there)
  ] as const) {
    const { words, rects } = await at(x, y);
    const word = words.filter((w) => w.text === 'SPEAKERS');
    assert.equal(word.length, 1, `speakers at ${x}, ${y}: the word "SPEAKERS" is not on the sheet, whole, once`);
    assert.ok(!words.some((w) => /^SP.*…/.test(w.text)), 'the speakers’ word is cut');
    const box = rects.filter((r) => r.page === 0 && Math.abs(r.w - scale) < 0.01 && Math.abs(r.h - scale) < 0.01);
    assert.equal(box.length, 1, `speakers at ${x}, ${y}: no 1 × 1 m box on the sheet`);
    // Its word stands right beside its box, never across the room.
    const b = box[0]!;
    const w = word[0]!;
    const tw = w.font!.widthOfTextAtSize(w.text, w.size);
    const dx = Math.abs(w.x + tw / 2 - (b.x + b.w / 2));
    const dy = Math.abs(w.y + w.size * 0.34 - (b.y + b.h / 2));
    assert.ok(dx <= b.w / 2 + tw / 2 + 4 && dy <= b.h / 2 + w.size + 4, `speakers at ${x}, ${y}: the word is not beside its box`);
  }
  const sized = await at(80, 60, { w: 3, l: 2 });
  assert.equal(sized.rects.filter((r) => r.page === 0 && Math.abs(r.w - 3 * scale) < 0.01 && Math.abs(r.h - 2 * scale) < 0.01).length, 1, 'speakers saved at 3 × 2 m print another size');
});

test('2 · a table standing on the stage: "STAGE" and the table’s name both print whole and apart', async () => {
  // The truss's frame runs across the stage too, as on Cale-Ice (it hangs over the dance floor and reaches the stage).
  const truss = { trusses: [{ id: 'tr', x: 50, y: 50, widthM: 14, lengthM: 17, from: 'standard' }] } as Partial<FloorPlanRow>;
  for (const floorPlan of [ROOM, { ...ROOM, ...truss } as FloorPlanRow]) {
    const { words } = await drawn({ floorPlan, tables: [SWEETHEART] });
    const stage = words.find((w) => w.text === 'STAGE');
    const name = words.find((w) => w.page === 0 && w.text.startsWith('Sweet') && w.size < 10);
    assert.ok(stage, '"STAGE" is not on the sheet');
    assert.ok(name, 'the sweetheart’s name is not on the plan');
    assert.equal(name.text, 'Sweetheart', `the sweetheart’s name is cut: "${name.text}"`);
    assert.ok(!cross(inkOf(stage), inkOf(name)), '"STAGE" and the sweetheart’s name cross each other');
    if (floorPlan !== ROOM) {
      // The truss's top edge: 25 m … the frame's top at y = 50 % − 17 m / 2 of a 20 m hall = 1.5 m.
      const rects = await drawn({ floorPlan, tables: [SWEETHEART] });
      const frameTop = rects.rects.filter((r) => r.page === 0).find((r) => Math.abs(r.w / r.h - 14 / 17) < 1e-6)!;
      const lineY = frameTop.y + frameTop.h;
      const ink = inkOf(stage);
      assert.ok(!(ink.y0 < lineY && lineY < ink.y1), '"STAGE" is crossed by the truss’s frame');
    }
  }
  // Nothing on the stage: its word prints in its middle, exactly where it always did.
  const empty = (await drawn({ tables: [] })).words.find((w) => w.text === 'STAGE')!;
  const withTable = (await drawn({ tables: [tbl({ table_id: 't1', x_pos: 50, y_pos: 70 })] })).words.find((w) => w.text === 'STAGE')!;
  assert.equal(withTable.y, empty.y, 'a stage with nothing on it moved its word');
});

/** Two booked booths side by side in the foyer below the hall — Cale-Ice's Tipsy Fella and Latte Bar. */
const booth = (booth_id: string, label: string, x_pos: number, width_m: number) =>
  ({ booth_id, label, x_pos, y_pos: 106, width_m, length_m: 1, shape: 'rect', event_vendor_id: `ev-${booth_id}`, zone: 'reception' }) as const;
const FOYER_BOOTHS = [booth('b1', 'Tipsy Fella', 30, 3.5), booth('b2', 'Latte Bar', 42, 3)];
/** The truss over the dance floor, its top edge reaching across the stage — as on Cale-Ice. */
const TRUSS = { trusses: [{ id: 'tr', x: 50, y: 50, widthM: 14, lengthM: 17, from: 'standard' }] } as Partial<FloorPlanRow>;
/** Every other word on the same page whose ink a word's ink crosses. */
const crossings = (words: Word[], w: Word) => words.filter((o) => o !== w && o.page === w.page && cross(inkOf(w), inkOf(o))).map((o) => `"${o.text}"`);

test('1 · the speakers’ word crosses no other word — a booth’s beside it, "STAGE" over it — and "STAGE" keeps clear of the sweetheart when the speakers take its band', async () => {
  const speakers = (x: number, y: number) => ({ speakers_enabled: true, speakers_x: x, speakers_y: y });
  // A stage 2.4 m deep: with the sweetheart on it, "STAGE" has ONE clear height left, over the couple's name.
  const shallow: FloorPlanRow = { ...ROOM, stage_h: 12 };
  // That height, in the hall's own % — where a speaker standing in it takes it.
  const band = await (async () => {
    const { words, rects } = await drawn({ floorPlan: shallow, tables: [SWEETHEART] });
    const wall = rects.filter((r) => r.page === 0).sort((a, b) => b.w - a.w).find((r) => Math.abs(r.w / r.h - 30 / 20) < 1e-6)!;
    const s = words.find((w) => w.text === 'STAGE')!;
    const cx = s.x + s.font!.widthOfTextAtSize(s.text, s.size) / 2;
    const cy = s.y + s.size * 0.34;
    return { x: ((cx - wall.x) / wall.w) * 100, y: ((wall.y + wall.h - cy) / wall.h) * 100 };
  })();
  const cases: Array<[string, Partial<SeatingPdfInput>]> = [
    ['between two booths in the foyer, touching one', { floorPlan: { ...ROOM, ...speakers(36, 109) }, booths: FOYER_BOOTHS }],
    ['on the stage behind the sweetheart', { floorPlan: { ...ROOM, ...speakers(54, 9.5) }, tables: [SWEETHEART] }],
    ['on the stage behind the sweetheart, under the truss', { floorPlan: { ...ROOM, ...TRUSS, ...speakers(54, 9.5) } as FloorPlanRow, tables: [SWEETHEART] }],
    ['on the stage beside the sweetheart', { floorPlan: { ...ROOM, ...speakers(44, 14) }, tables: [SWEETHEART] }],
    ['in the one height "STAGE" had left', { floorPlan: { ...shallow, ...speakers(band.x, band.y) }, tables: [SWEETHEART] }],
  ];
  for (const [where, over] of cases) {
    const { words } = await drawn(over);
    assert.equal(words.filter((w) => w.text === 'SPEAKERS').length, 1, `speakers ${where}: "SPEAKERS" is not on the sheet, whole, once`);
    const focus = words.filter((w) => w.page === 0 && (w.text === 'SPEAKERS' || w.text === 'STAGE' || (w.text === 'Sweetheart' && w.size < 10)));
    for (const w of focus) assert.deepEqual(crossings(words, w), [], `speakers ${where}: "${w.text}" crosses another word`);
  }
});

test('2 · a name too long for its table prints whole on the side with no chair', () => {
  assert.equal(chairlessSide([{ x: -23, y: 47 }, { x: 23, y: 47 }]), 'above', 'chairs in front: the name goes behind');
  assert.equal(chairlessSide([{ x: -23, y: -47 }, { x: 23, y: -47 }]), 'below');
  assert.equal(chairlessSide([{ x: 40, y: -10 }, { x: 40, y: 10 }]), 'left');
  assert.equal(chairlessSide([{ x: 0, y: -88 }, { x: 0, y: 88 }]), null, 'a table ringed by chairs has no free side');
});

const GUESTS = [
  { guest_id: 'g1', name: 'Lola Remedios', role: 'guest', rsvp_status: 'attending' },
  { guest_id: 'g2', name: 'Tito Boy Santos', role: 'guest', rsvp_status: 'attending' },
];
const TABLES = [tbl({ table_id: 't1', table_label: 'Table 1', x_pos: 30, y_pos: 60 }), tbl({ table_id: 't2', table_label: 'Table 2', x_pos: 70, y_pos: 60 }), SWEETHEART];
const SEATS = [{ assignment_id: 'a1', table_id: 't1', guest_id: 'g1', seat_number: 0, locked: false, placed_by: null, placed_at: null }] as never;

test('3 · a sheet printed without the guest list: the room and tables print, no name, no count of nobody, and it says why', async () => {
  const { words } = await drawn({ tables: TABLES, assignments: SEATS, guests: GUESTS, namesWithheld: true });
  const all = words.map((w) => w.text);
  const head = all.find((t) => t.includes(' tables'))!;
  assert.ok(head.includes(GUEST_NAMES_NOT_GIVEN), `the summary does not say why: "${head}"`);
  assert.ok(!/\bseated\b|unseated/.test(head), `the summary still counts: "${head}"`);
  assert.ok(!all.some((t) => t.includes('Lola') || t.includes('Tito Boy')), 'a guest’s name printed on a sheet made without the guest list');
  assert.ok(!all.some((t) => t === 'open seat' || t === 'seated' || /^UNSEATED/.test(t)), 'the sheet still says "open seat", "seated" or lists the unseated');
  assert.ok(!all.some((t) => /^\d+\/\d+$/.test(t) || / · \d+\/\d+$/.test(t)), 'a table still prints a count of nobody ("0/10")');
  assert.ok(all.includes('Table 1') && all.includes('Table 2'), 'the tables are not on the sheet — the seat plan WAS given');
  assert.equal(all.filter((t) => t === NAMES_NOT_SHOWN_CELL).length, 3, 'each table in the legend does not say its names are not shown');
  assert.ok(all.some((t) => t.endsWith(GUEST_NAMES_NOT_GIVEN) && t !== head), 'the key under the plan does not say why');

  // The couple's sheet, from the same rows: names, counts and the key, as always.
  const couple = (await drawn({ tables: TABLES, assignments: SEATS, guests: GUESTS })).words.map((w) => w.text);
  assert.ok(couple.includes('Lola Remedios') && couple.includes('open seat') && couple.some((t) => /^UNSEATED/.test(t)), 'the couple’s sheet lost its names');
  assert.ok(couple.some((t) => t.includes('1 seated · 1 unseated')) && couple.includes('1/10'), 'the couple’s sheet lost its counts');
  assert.ok(!couple.some((t) => t.includes(GUEST_NAMES_NOT_GIVEN)), 'the couple are told they were not given their own guest list');
});
