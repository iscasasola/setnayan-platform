## 2026-12-01 · fix(maker): the Mood Board door opens the Mood Board, not the Invitation stage

Found while fixing F4 (event dashboard walk, 1 Dec 2026). On setnayan.com, a full load of
`/studio/mood-board` redirected to `/launch?tool=details&item=mood-board`, and the Maker opened the
Invitation stage, never the board. Every door that names a Maker page shared this fault (notifications,
Home's cards, `detailsItemHref` links).

**Cause:** the Maker's door rule (`makerDoorLanding`) opens an editor only when this event's tiles have it.
Those tiles arrive *behind* the Maker (`late`). The rule ran first with no tiles, fell to the stage and
dropped the Details selection, so when the tiles landed there was nothing left to land. The test
wedding's tiles do include `mood` (read from the live RSC payload).

- `lib/maker-resume.ts` `makerDoorNeedsTiles`: a door that names an editor (a cold link's item, or a
  reload that had one open) waits for the tiles; any other door lands at once, as before.
- `maker-shell.tsx`: the door effect waits while `latePending` for such a door, before it consumes the
  reload note. `studio` and `latePending` are deps, so it runs again the moment the tiles land.
- **From inside the Hub:** ⚙ › Event info's Mood Board row was a link to `/studio/mood-board`. Under the
  mounted Maker it only changed the address. It now opens the board in place (`openStudio('mood')`), the
  same door the ⚙'s E-Gifts row is. It stays a link for an event with no Mood Board tile.
- 🔒 `lib/no-door-leads-to-the-removed-studio.test.ts` test (6). SABOTAGE seen red twice: once with the
  wait removed, once with the helper never waiting.

SPEC IMPACT: None — makes the shipped "an old door lands on its editor" rule (Build 6 Lane F) true when the tiles load late.
