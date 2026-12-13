## 2026-12-05 · feat(papic): one roll — clip posters take the look, the pool plays clips in it, the privacy page says what the outline is

Part 3 of 3 of the owner-approved "PAPIC LOOKS PLAY THEIR TRUE ROLES" (specs DECISION_LOG 2026-12-05,
choices 5 + 6). Stacked on parts 1–2.

- Clip posters are developed through the event look before they are encoded (`grabPoster`,
  `papic-guest-capture.tsx`), so every gallery thumbnail matches the photos beside it. No date stamp on a poster.
- `/papic/pool` plays clips under the look's colour (`cssPreviewFilter`) — colour and contrast only; grain,
  relight and trails wait for a video pipeline.
- Privacy page (Photos and videos): the approved line — the camera finds the outline of people on the phone;
  not a face scan; used once; never stored or sent.
- Guard: `lib/papic-looks-one-roll.test.ts`.

Not changed, by the owner's rulings: uploaded photos stay their own group (choice 7); the supplier's on-the-day
camera is a supplier upload lane, so it stays plain too. Seat (crew) cameras already run the guest camera, so they
already carry the look. Clip playback in the other players (lightbox, Memories wall, event-page moments,
moderation) still plays plain — each needs the event's look threaded in; listed as a follow-up.

SPEC IMPACT: None beyond the 2026-12-05 decision row.
