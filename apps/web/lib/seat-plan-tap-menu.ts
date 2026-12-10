/**
 * 👆 THE SEAT PLAN'S TAP MENU (owner 8 Dec 2026, *"maybe a small menu when tapped … so the buttons will be minimal when
 * an element is selected"*; drawing PR #8920, `build-sessions/seat-plan-tap-menu-2026-12-08/`, approved as revised
 * 9 Dec 2026; DECISION_LOG 2026-12-09 "SEAT PLAN TAP MENU — DRAWING APPROVED (#8920)").
 *
 * Pure rules the editor reads, so no per-kind `if` lives in the component:
 *   · `tapMenuFor` — the step × kind table (drawing § 3): at most three actions, then More. Room and Tables move and set
 *     pieces; only People touches guests (owner's ruling 2). The wrong step's piece gets ONE quiet "Edit in …".
 *   · `tapMenuPlace` — where the small card stands: above the picked piece, below when there is no room above, never on
 *     it, 8 px from the floor's edges.
 *   · `findOrderOf` / `rankFound` — Find follows the step (decision 6): room parts first in Room, tables in Tables,
 *     guests in People, then the next nearest kind.
 *   · `miniMapFrame` — the mini map shows only while part of the room is off screen (decision 5).
 *   · `supplierPickRows` — "Pick a supplier" lists booked suppliers only, then the two stations (decision 4).
 *
 * No React, no Supabase. 🔒 lib/seat-plan-tap-menu.test.ts
 */
import type { SeatStep } from './seat-plan-steps';

/** What was picked on the 2D plan, as the menu sees it. */
export type TapKind =
  | 'table'
  | 'serpentine'
  | 'booth'
  | 'stage'
  | 'dance'
  | 'door'
  | 'divider'
  | 'tunnel'
  | 'truss'
  | 'standing'
  | 'foyer'
  /** The older room marks still drawn on some plans: the entrance, the service door, the speakers, a sign. */
  | 'mark';

/** One button of the small menu. "Move" is a drag of the picked piece, never a button (drawing § 3). */
export type TapAction =
  | 'turn'
  | 'seats'
  | 'style'
  | 'flip'
  | 'people'
  | 'pick-supplier'
  | 'change-supplier'
  | 'size'
  | 'height'
  | 'slide'
  | 'width'
  | 'tunnel'
  | 'open-close'
  | 'leads-to'
  | 'one-more'
  | 'room-size'
  | 'edit-in-room'
  | 'edit-in-tables'
  | 'take-over'
  /** 🧹 Under More in People (owner 10 Dec 2026): every unlocked guest here leaves their seat, waiting for Done. */
  | 'clear-table';

/** At most this many actions before More (drawing § 3, "one row of at most three actions, then More"). */
export const TAP_MENU_MAX = 3;

export type TapMenu = {
  /** In order, at most `TAP_MENU_MAX`. */
  actions: readonly TapAction[];
  /** The one filled button, when the row has one (Pick a supplier, People). */
  main: TapAction | null;
  /** Does More (⋯) open the rest of this piece's settings? */
  more: boolean;
};

/** Facts about the picked piece that change its row. */
export type TapFacts = {
  /** A peer holds the plan: the one action is Take over. */
  viewOnly?: boolean;
  /** A booth that already shows a booked supplier: Change, not Pick a supplier. */
  hasSupplier?: boolean;
};

const ROOM_PART: ReadonlySet<TapKind> = new Set(['booth', 'stage', 'dance', 'door', 'divider', 'tunnel', 'truss', 'standing', 'foyer', 'mark']);

/** Is this a part of the room (moved in Room), not a table? */
export function isRoomPart(kind: TapKind): boolean {
  return ROOM_PART.has(kind);
}

/**
 * The small menu for a picked piece in a step (drawing § 3, "The tap menu, by step and by kind"). Every control of the
 * old bars still has a home: what is not in the row is under More.
 */
export function tapMenuFor(step: SeatStep, kind: TapKind, facts: TapFacts = {}): TapMenu {
  if (facts.viewOnly) return { actions: ['take-over'], main: 'take-over', more: false };
  const part = isRoomPart(kind);
  // People: a table shows who sits there; nothing is set or moved, and a room part is edited in Room.
  // Its More holds Clear this table (owner 10 Dec 2026), the one other thing People does to a table.
  if (step === 'people') return part ? { actions: ['edit-in-room'], main: null, more: false } : { actions: ['people'], main: 'people', more: true };
  // The wrong step's piece: one quiet button that goes to its step and keeps the pick.
  if (step === 'room' && !part) return { actions: ['edit-in-tables'], main: null, more: false };
  if (step === 'tables' && part) return { actions: ['edit-in-room'], main: null, more: false };
  switch (kind) {
    case 'table':
      return { actions: ['turn', 'seats', 'style'], main: null, more: true };
    case 'serpentine':
      return { actions: ['turn', 'seats', 'flip'], main: null, more: true };
    case 'booth':
      return facts.hasSupplier
        ? { actions: ['change-supplier', 'size'], main: null, more: true }
        : { actions: ['pick-supplier', 'size'], main: 'pick-supplier', more: true };
    case 'stage':
      // It cannot be removed, so it has nothing under More.
      return { actions: ['size'], main: null, more: false };
    case 'dance':
      return { actions: ['size', 'height'], main: null, more: true };
    case 'door':
      return { actions: ['slide', 'width', 'tunnel'], main: null, more: true };
    case 'divider':
      return { actions: ['open-close', 'slide'], main: null, more: true };
    case 'tunnel':
      return { actions: ['size', 'leads-to'], main: null, more: true };
    case 'truss':
      return { actions: ['size'], main: null, more: true };
    case 'standing':
      return { actions: ['one-more'], main: null, more: true };
    case 'foyer':
      return { actions: ['room-size'], main: null, more: true };
    case 'mark':
      return { actions: ['size'], main: null, more: true };
  }
}

/** The action that turns the card into one line of numbers (drawing § 3, "Numbers change in one line"). */
export function tapActionIsStrip(a: TapAction): boolean {
  return a === 'seats' || a === 'size' || a === 'height' || a === 'slide' || a === 'width';
}

// ── Where the card stands ───────────────────────────────────────────────────

export type Box = { left: number; top: number; width: number; height: number };

/** The card keeps this far from the floor's edges and from the piece (drawing § 3, "It keeps 8 px from the screen's edges"). */
export const TAP_MENU_GAP_PX = 8;

/**
 * Where the small card stands, in the floor's own pixels: above the picked piece, else below it, never on it; centred
 * on the piece and held 8 px inside the floor. `insetTop` is what covers the floor's top (the pinned row), so "above"
 * never tucks the card under it. A piece too tall for either side gets the card at the top of what is free.
 */
export function tapMenuPlace(p: { piece: Box; menu: { width: number; height: number }; floor: { width: number; height: number }; insetTop?: number }): {
  left: number;
  top: number;
  side: 'above' | 'below' | 'inside';
} {
  const g = TAP_MENU_GAP_PX;
  const topMin = (p.insetTop ?? 0) + g;
  const maxLeft = Math.max(g, p.floor.width - p.menu.width - g);
  const left = Math.min(maxLeft, Math.max(g, p.piece.left + p.piece.width / 2 - p.menu.width / 2));
  const above = p.piece.top - g - p.menu.height;
  if (above >= topMin) return { left, top: above, side: 'above' };
  const below = p.piece.top + p.piece.height + g;
  if (below + p.menu.height <= p.floor.height - g) return { left, top: below, side: 'below' };
  return { left, top: topMin, side: 'inside' };
}

// ── Find follows the step (decision 6) ──────────────────────────────────────

export type FoundKind = 'guest' | 'table' | 'part';

/** What Find looks for first in each step, then next. */
export function findOrderOf(step: SeatStep): readonly FoundKind[] {
  if (step === 'room') return ['part', 'table', 'guest'];
  if (step === 'tables') return ['table', 'part', 'guest'];
  return ['guest', 'table', 'part'];
}

/** The search field's words for the step (at most three words, the place named — the thumb row's own rule). */
export function findPlaceholderOf(step: SeatStep): string {
  if (step === 'room') return 'Search the room';
  if (step === 'tables') return 'Search tables';
  return 'Search guests';
}

/** Find's hits in the step's order (stable inside a kind: the order they came in). */
export function rankFound<T extends { kind: FoundKind }>(step: SeatStep, hits: readonly T[]): T[] {
  const order = findOrderOf(step);
  return hits
    .map((h, i) => ({ h, i, k: order.indexOf(h.kind) }))
    .sort((a, b) => a.k - b.k || a.i - b.i)
    .map((x) => x.h);
}

/** Do these words find this name? Every word, anywhere in it, case and accents ignored. */
export function findMatches(words: string, name: string): boolean {
  const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const n = fold(name);
  const ws = fold(words).split(/\s+/).filter(Boolean);
  return ws.length > 0 && ws.every((w) => n.includes(w));
}

// ── The mini map (decision 5) ───────────────────────────────────────────────

/**
 * The mini map's frame: null while the whole room is on screen (no map). Otherwise the part of the room the floor
 * shows, as fractions of the room (0–1 each way), for the map's "you are here" box. `room` is the room's box on screen,
 * `floor` the floor's own size (both in the floor's pixels). A pixel of slack is not "off screen".
 */
export function miniMapFrame(room: Box, floor: { width: number; height: number }): { x: number; y: number; w: number; h: number } | null {
  const slack = 1;
  const whole =
    room.left >= -slack && room.top >= -slack && room.left + room.width <= floor.width + slack && room.top + room.height <= floor.height + slack;
  if (whole || room.width <= 0 || room.height <= 0) return null;
  const x0 = Math.max(0, -room.left / room.width);
  const y0 = Math.max(0, -room.top / room.height);
  const x1 = Math.min(1, (floor.width - room.left) / room.width);
  const y1 = Math.min(1, (floor.height - room.top) / room.height);
  return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
}

// ── Pick a supplier (decision 4) ────────────────────────────────────────────

export type SupplierPickRow = {
  vendorId: string;
  name: string;
  /** This booth shows them now. */
  here: boolean;
  /** The other booth that shows them now (they move here on a pick), or null. */
  atBooth: { id: string; label: string } | null;
};

/**
 * "Pick a supplier": the BOOKED suppliers only (the caller passes the one booked read, `fetchBookedVendorsForBooths`,
 * which filters on `BOOKED_EVENT_VENDOR_STATUSES`), each saying where it stands now. The two stations follow in the
 * picker; nothing else is listed.
 */
export function supplierPickRows(
  booked: ReadonlyArray<{ vendor_id: string; vendor_name: string }>,
  booths: ReadonlyArray<{ booth_id: string; label: string; event_vendor_id: string | null }>,
  boothId: string,
): SupplierPickRow[] {
  return booked.map((v) => {
    const at = booths.find((b) => b.event_vendor_id === v.vendor_id);
    return {
      vendorId: v.vendor_id,
      name: v.vendor_name,
      here: at?.booth_id === boothId,
      atBooth: at && at.booth_id !== boothId ? { id: at.booth_id, label: at.label } : null,
    };
  });
}
