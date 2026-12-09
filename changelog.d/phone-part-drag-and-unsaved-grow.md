## 2026-12-06 · fix(seat plan): a picked room part drags on a phone · a moved serpentine grows from where it is

Owner, 6 Dec 2026, on the Cale-Ice plan from his phone: *"Serpentine not growing correctly on S curve. Room elements
still undraggable"*.

**Room parts on a phone.** Below 768 px every press on the plan is a tap (owner 2026-10-01, "no drag on a phone"); the
one exception (2026-11-01) is the PICKED table, which drags. Room parts never got that exception, so the stage, the
dance floor, a supplier spot, a sign, a standing table, the truss or a door could be selected on a phone but never moved
— #8812's "drag anywhere" could not reach a phone at all. `partPress` gives a part the table's rule: tap it (it is
selected, its dock opens), then drag it. An unpicked part still only takes the tap, so a pan or pinch starting on one
still pans. The Room step and the editing lock still decide whether it may move.

**A serpentine grown after a drag.** A drag is kept unsaved until Save, but a seat change grows a serpentine off where
its pieces are DRAWN and saves the new piece at once. Table 3 was dragged into the open, then grown: the new piece was
saved off the unsaved spot, the refresh redrew every saved table from the database (unsaved or not), the old piece
jumped back and the new one stood ~5 m away, joined to nothing. Now:
- a seat change on a set (grow, shrink, sides) first writes the set's moved-but-unsaved spots (`commitWeld`), in the same
  press (`unsavedSpotsOf` / `saveSpotsFirst`);
- Curve / S-curve writes an unsaved first piece with the pieces it re-lays off it;
- a refresh keeps a moved-but-unsaved table where it is drawn (it was put back while still counted as unsaved).

🔒 `a-moved-set-grows-from-where-it-is.test.ts`; `the-seat-plan-on-the-phone.test.ts` now holds the picked-part rule.

SPEC IMPACT: None — extends the 2026-11-01 picked-table phone exception to room parts on the owner's word; no schema.
