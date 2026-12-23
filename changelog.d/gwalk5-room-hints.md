## 2026-12-24 · fix(3d-room): the words over the room stay readable when you zoom, and no button is cut

A pinch-zoom walk of the 3D room at 360 px, on a local copy with invented tables. The zoom itself works and stays where it is left.

- **Guest's room:** the hint at the foot, "here now" and "Say hi" were white words on white glass, and vanished once the pale floor filled the screen. They stand on dark glass, like the couple's room tools.
- **Couple's room:** "See from Table 1" was cut at both ends of its button on a small phone. A tool is never narrower than its words; the row takes a second line when it must.
- 🔒 `app/[slug]/venue/_components/the-room-words-read-over-the-floor.test.ts`

SPEC IMPACT: None.
