## 2026-12-13 · feat(face-tagging): an optional event-day selfie update, matched alongside the first

Owner, 13 Dec 2026: *"Build the Update your selfie prompt."*

- **The prompt.** On the event's first Manila day, a guest who registered a face-tagging selfie before the event day
  (and has none from today) sees one card on Me → Face tagging: "Looking different today? Update your selfie for better
  photo matches." **Update selfie** opens the face screen; **Not now** closes the card. Either answer is stored
  (`guests.face_selfie_update_answered_at`, written by the existing `recordFaceTaggingWish`; no new server action), so
  the card never shows again. A failed read never asks. Rule: `selfieUpdatePromptShows` (`lib/face-selfie-update.ts`).
- **Two references, one per slot.** `guest_face_enrollments.slot` is `early` or `event_day`; the unique index is now one
  live row per slot (`guest_face_enrollments_one_live_per_slot`). `enrollGuestFace` writes the slot from the event's
  Manila days and a Retake replaces only its own slot's selfie, so the early selfie survives the event-day update.
- **Matching and erasure.** The matcher already read every live row and keeps one tag per guest; the erasers already act
  on every row of (event, guest). A DB test now proves both against the replayed schema.
- **Two readers fixed for two rows.** The Hub loader and the guest camera page read a live selfie with `.maybeSingle()`,
  which turns two rows into an error. The guest camera would then have asked an enrolled guest for a face again.
- **Words.** The consent sheet and the face receipt say both selfies may be kept until Papic closes. Me's row says
  "On · two selfies" after an update.

SPEC IMPACT: DECISION_LOG row 2026-12-13 "OWNER — BUILD THE UPDATE YOUR SELFIE PROMPT" (specs corpus). New columns
`guest_face_enrollments.slot`, `guests.face_selfie_update_answered_at`.
