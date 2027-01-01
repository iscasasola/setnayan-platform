## 2026-12-30 · feat(wake): the entourage is "The pallbearers" on a wake

Owner request: "Rename entourage to pallbearers for a wake." The people a host gives a role are now headed "The pallbearers" on a wake and "The entourage" on every other event. The rule lives in one place, `lib/entourage-word.ts`, and keys on the solemn register, which only the wake has. That is the same key #9472 uses to stop a wake's countdown.

Where it shows:
- **The invitation:** its three entourage sections.
- **The Everyone page:** its heading and both "not shared" lines.
- **The after-the-day story:** its scene, and the scene's placeholder.
- **The editor:** the scene's tile, its preview tile and its side panel.
- **"What guests see":** the row.

Words only. The section id `site-entourage`, the scene key `f:entourage` and the data are unchanged.

SPEC IMPACT: Wake profile's guest-facing words. The entourage is called "The pallbearers" on a wake (`entourageWord`).
