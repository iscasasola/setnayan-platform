/**
 * 👆 TAP AGAIN, THE NEXT ONE UNDER (owner 8 Dec 2026: a standing table in the Foyer could not be picked — the Main
 * door's press lay over it — and the dance floor sat under the truss, the dividers under the tables).
 *
 * Every press on the 2D plan carries `data-pick="<kind>:<id>"` (a table `table:<id>`, a venue part
 * `vpart:<kind>:<id>`, a one-of-a-kind part `stage:stage`). A tap picks the top one, as before. A second tap on the
 * same spot, while that one is picked, picks the next one under it, and so on round the stack — so a part drawn under
 * another is never out of reach, at any zoom.
 *
 * 🔒 lib/seat-plan-engine/every-part-can-be-picked.test.ts
 */

/** How near a second tap must land to the first to mean "the next one under", in screen pixels. */
export const PICK_AGAIN_PX = 12;

/** The pick keys under a point on screen, top first, each once (a part's own label and press share one key). */
export function pickStackAt(doc: Pick<Document, 'elementsFromPoint'>, x: number, y: number): string[] {
  const out: string[] = [];
  for (const el of doc.elementsFromPoint(x, y)) {
    const key = el.closest('[data-pick]')?.getAttribute('data-pick');
    if (key && !out.includes(key)) out.push(key);
  }
  return out;
}

/** The key a second tap on the same spot picks: the one under what is picked now, back to the top after the last.
 *  Null when what is picked is not under the tap (the tap then picks the top one, as a first tap does). */
export function nextPickUnder(stack: readonly string[], picked: string | null): string | null {
  if (!picked || stack.length < 2) return null;
  const i = stack.indexOf(picked);
  return i < 0 ? null : stack[(i + 1) % stack.length] ?? null;
}

/**
 * 👆 "1 OF 2" (drawing PR #8920 § 3, "Pieces that overlap": *"Tap the same spot again: the pick goes to the next piece
 * there. The name line says "1 of 2". Tap "1 of 2": a short list, What is here."*). Where the picked piece stands in
 * the stack under the tap that picked it: null when only one piece is there, or the pick is not one of them (it came
 * from Find, the rail or another spot).
 */
export function stackPlace(stack: readonly string[], picked: string | null): { n: number; of: number } | null {
  if (!picked || stack.length < 2) return null;
  const i = stack.indexOf(picked);
  return i < 0 ? null : { n: i + 1, of: stack.length };
}

/** A pick key split into what the editor selects: its kind, and its id (a venue part's id keeps its own `kind:id`). */
export function splitPick(key: string): { kind: string; id: string } {
  const at = key.indexOf(':');
  return at < 0 ? { kind: key, id: key } : { kind: key.slice(0, at), id: key.slice(at + 1) };
}

/**
 * 👆 A NEAR MISS PICKS THE NEAREST (drawing PR #8920 § 3, "Nothing under the finger: a near miss within 22 px picks the
 * nearest piece. This is what makes a 0.5 m booth or a door pickable."). At a phone's opening zoom a table's press is
 * about 12 px and a door's strip is thinner, so a tap that lands on the bare floor beside a piece picks it. The step's own
 * pieces win over the others (`prefer`); then the nearest edge. Nothing within reach: null (the floor stays a floor).
 */
export const NEAR_MISS_PX = 22;

/** A piece's press on screen, by its pick key. */
export type PickBox = { key: string; left: number; top: number; right: number; bottom: number };

export function nearestPick(boxes: readonly PickBox[], x: number, y: number, prefer: (key: string) => boolean = () => true): string | null {
  let best: { key: string; d: number; own: boolean } | null = null;
  for (const b of boxes) {
    if (b.right <= b.left || b.bottom <= b.top) continue;
    const d = Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom));
    if (d > NEAR_MISS_PX) continue;
    const own = prefer(b.key);
    if (!best || (own && !best.own) || (own === best.own && d < best.d)) best = { key: b.key, d, own };
  }
  return best?.key ?? null;
}

/**
 * ✋ A FINGER'S TAP ON A PICKED PIECE IS A TAP (live, Admin › Problems, Dec 2026: "Table N — drag to move … tap did
 * nothing", 18 times on the Guests Plan). A picked table answers a press with a drag, and the drag began after 4 px of
 * travel — for a finger too. A thumb wobbles more than that on an ordinary tap, so the tap moved the table a hair (and
 * back) instead of letting it go: nothing the person could see. A finger's drag now starts where its tap ends — the
 * plan's own tap slop (`PLAN_TAP_SLOP_PX`, the same 8 px a table tap is allowed) — a mouse keeps its 4 px.
 * 🔒 lib/seat-plan-engine/a-finger-tap-on-a-picked-table-is-a-tap.test.ts
 */
export const PLAN_TAP_SLOP_PX = 8;
export const PLAN_MOUSE_DRAG_PX = 4;

/** Has a press travelled far enough to be a drag? A finger or a pen: past the tap's slop. A mouse: past 4 px. */
export function pressIsDrag(dx: number, dy: number, pointerType: string | null | undefined): boolean {
  const d = Math.hypot(dx, dy);
  return pointerType === 'mouse' ? d >= PLAN_MOUSE_DRAG_PX : d > PLAN_TAP_SLOP_PX;
}
