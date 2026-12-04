## 2026-12-04 · fix(event hub): "Your seat" 2D | 3D passes Fable's house-design check

Owner, 4 Dec: "Yes, Fable check" → "Yes, fix them". Fable reviewed the shipped "Your seat" room (#8747) against the house design standard; these are its fixes, plus one bug the phone screenshots found.

- **The map's marks no longer float over the 3D room.** The "you" pin, the guest's table and the entrance label were raised (`z-10`…`z-30`) inside a map with no stacking context of its own, so they drew on top of the room laid over it. The map now sits in an `isolate` box.
- **The switch takes the house pill's shape:** a 44 px track with 3 px padding, 38 px choices, 12.5 px words, grey when off. It keeps the hub's own themed tone, because the guest's hub may never wear the app's accent or its shared selector (`the-accent-is-one-token` (4)). That is why it is not `PillSelector`, which Fable suggested.
- **"Back to my seat" has an edge** (`border-ink/25`), so it no longer disappears on the dark room in dark mode.
- **A refused room is its own line with a way back:** "Your map is still here. We couldn't open the 3D room." with a **Try again** button. Before, the failure was the caption's quiet grey.
- **A wide hall is never a sliver; a long hall never runs past the fold.** The frame keeps a 240 px floor (a wide hall sits letterboxed), and the map narrows, keeping its shape, to at most 70% of the screen's height.
- **No raw colour:** the 3D room's ground is its own scene colour (`archetypeBackground`), not `#0c0e14`, and the cream under the layer is gone. That also brings `guest-venue-3d.tsx` back to its raw-hex baseline.
- **Reduced motion fades (120 ms, `--sn-dur-rise-reduced`), both ways,** instead of a hard cut.
- **One wording for the avatar door:** "Make your avatar" on the seat pass too (was "…for the 3D room →").
- **The 3D room shows their figure walking to their table** (owner, 4 Dec: "the 3d version will show their avatar walking to their table"). The walk from the door to the seat already existed, but it started the moment the room loaded, so it was half over by the time the 4.4 s glide landed. On the seat page it now waits at the door until the camera lands, then crosses the room and sits. Each fresh tap on 3D starts it again from the entrance (`walkFrom`). `/venue` is unchanged. Held by test 7.
- Held by test 6 in `lib/your-seat-grows-into-the-room.test.ts`, plus the refused-room line in test 4.

SPEC IMPACT: `MOTION_STANDARD_2026-11-18.md` § 2. The seat glide (4400 ms camera, `GLIDE_CURVE`) is recorded as a named exception to the five speeds: it is the owner's approved pace, so not to be "fixed" to a token (specs `f3deded8`).
