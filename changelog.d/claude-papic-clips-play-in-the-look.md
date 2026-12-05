## 2026-12-06 · feat(papic): every Papic clip player plays under the event look, not only the pool

Owner 2026-12-05, "PAPIC LOOKS PLAY THEIR TRUE ROLES", choice 6 — the whole event reads as one roll. `/papic/pool`
already played clips under the look's CSS filter; the other places a Papic clip PLAYS now do the same, from a read
each loader already makes (a column added to an existing select, no new query):

- **Event Memories viewer** (`GalleryLightbox` → `PhotoViewer` → `MemoriesPhotoViewer`): a new `clipLook` prop puts
  `filter:` on the viewer's two `<video>`s. The page's own event read now carries `papic_style`.
- **The public story's living clips** (`ClipFrame` in `living-moments.tsx`, used by the day's minutes): the loader
  sets `ChapterMedia.look`; the editorial event read (and its fallback) carries `papic_style`.
- **Only a Papic camera's clip** (owner 2026-12-05: uploads stay their own group). `fetchPapicGallery` now marks every
  frame `roll` — false for a supplier's capture, the host's uploads camera and a guest's "Add from phone"
  (`phone_upload`, added to the guest read). The public clip read embeds `paparazzi_seats(seat_index)` to tell the
  uploads camera apart.
- The library wall and the moderation grid show a clip as its poster (`<img>`, developed by the camera since part
  3/3) — no player there, so nothing to filter; the guard fails if one is ever added without the look.

🔒 `lib/papic-looks-one-roll.test.ts` extended to every player above.

SPEC IMPACT: None (implements the 2026-12-05 DECISION_LOG ruling as written).
