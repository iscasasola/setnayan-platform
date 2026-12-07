## 2026-12-05 · feat(papic): the looks play their true roles — one roll, zero setup, Flash in place of Lomo

Owner, 2026-12-05 (specs DECISION_LOG "PAPIC LOOKS PLAY THEIR TRUE ROLES", approved drawing
`prototypes/papic_looks_true_roles_2026-12-05.html`): *"each theme must have a unique feature that actually
makes those shots more realistic"* · *"we do not want people setting them up"* · *"consistent across the whole
event"* · then *"Yes, all 8"* and *"Approved, build it"*. Part 1 of 3: the engine.

- `lib/papic-photo-styles.ts`: one shared base before every look (measured noise removed, colour to neutral,
  exposure to one target, a backlit room held) so every phone and light lands on one roll. New pipelines:
  ORIG local tone map · RETRO shutter drag from a trail of live frames (lights only; sharp fallback), halation,
  exposure-scaled grain · MONO studio relight from a person mask (film fallback with no person) · CINE
  anamorphic point-light streaks + halation + print curves · **FLASH** (new) direct party flash, simulated only ·
  LOMO corner smear + a per-shot leak. Optional per-shot inputs (`trail`, `mask`, `faces`, `seed`), each with a
  fallback; the look returns what it decided.
- Picker = five looks (`PAPIC_STYLES`: Orig · Retro · Mono · Cine · Flash). Lomo moves to
  `RETIRED_PAPIC_STYLES`: still develops, still settable, and still shown as a sixth tile only to an event that
  holds it (`papicPickerStyles`).
- Retro always carries its amber date stamp (first names ≤ 18 chars + Manila capture time), drawn after the
  worker returns (`drawRetroStamp`, `lib/papic-upload/develop.ts`). No switch.
- Migration `20271378832196_events_papic_style_allows_flash.sql`: the `events.papic_style` CHECK takes FLASH
  (LOMO kept). DB test `papic-style-allows-flash.db.test.ts`.
- Tiles re-rendered (`pnpm render:papic-looks`, seed-stable); FLASH.webp added.

Not in this PR (parts 2–3): the live-frame trail and the on-phone person model at the shutter (until then
Retro develops sharp and Mono/Flash use their no-person versions), clips under the look's colour, crew/upload
cameras, the privacy-page line.

SPEC IMPACT: specs DECISION_LOG row 2026-12-05 "PAPIC LOOKS PLAY THEIR TRUE ROLES" and the 21 July themes
spec § 4/§ 5 superseded notes already landed (Setnayan-specs #75). None further.
