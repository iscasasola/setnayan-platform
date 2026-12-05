## 2026-12-05 · feat(papic): the guest camera and the Challenges board, as approved (prototype v10)

The guest Papic camera and its Challenges board now match the owner-approved prototype
`papic_challenges_fun_2026-12-05_fable.html` (v10, 5 Dec 2026).

- **Camera layout (iPhone shape).** Top bar ✕ · Challenges pill · settings; the picture's frame never changes size;
  zoom pills on its bottom edge; two rows under it: PHOTO · SNIPPET, then thumbnail · shutter · flip. Grid moved into
  the new settings sheet; Selfie/Main became the flip button (double-tap the picture flips too).
- **Challenges board.** A sheet of two-column tiles in their type colours, with medallion, short title, what it needs,
  Play / Retake / Cancel, a score ring with ten stamps, a DONE seal, "Pick one. Your next shot plays it.", the paused
  notice and the booth sharing rows. Not-done tiles first, then by slot.
- **A live challenge locks the camera** to its mode and clip length (5 s or 10 s); only Cancel unlocks. The banner
  grows out of the pill and tucks back after 4 s.
- **Shutter motion and touch.** Press squeeze, flash ring, breathing glow, clip dot morph, a pulse each of the last
  three seconds (with a buzz on Android only), a green ripple on a win.
- **Completion.** The banner flips to a check, then the win card (medal, confetti, tally, stamps, Next up); the stamp
  lands on its board tile. A booth asks Share (main) or "Keep private".
- **Upload state lives on the thumbnail** (ring, ✓, offline badge and count, "!" for a private window), with one line
  under it and the full state at the top of My shots (ⓘ and Try again). The old chip over the camera is gone.
- **Tagging.** "Tag who's in it" rises from the thumbnail for 4 s; long-press the thumbnail tags, tap opens My shots;
  the shutter becomes "✓ Done" while scanning. The viewfinder scanner is kept.
- **Settings sheet.** Grid, Flash (Auto · On · Off, only where the camera reports a torch), Featuring your shots.
- **Host: Write a challenge.** Title (30), Challenge (90), Needs Photo · 5 s clip · 10 s clip, with live previews of the
  tile and the camera banner. Migration adds `papic_missions.title` and `clip_seconds`; `papic_guest_missions` v7
  returns them.

SPEC IMPACT: None — builds the approved prototype `papic_challenges_fun_2026-12-05_fable.html` v10 (owner 5 Dec 2026).
