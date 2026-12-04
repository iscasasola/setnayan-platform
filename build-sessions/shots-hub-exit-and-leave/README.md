# Hub exit + Leave this event: shots at 390 px

Drawing: specs `prototypes/event_hub_exit_and_leave_2026-12-03_fable.html`. Each file says what it is: `NOW` is the shipped screen today, `PROPOSED` is this PR, `UNCHANGED` is a frame the drawing keeps as it is. The Next dev overlay is hidden in every shot, inside the frames too.

| Frame | Files | Drawn from |
|---|---|---|
| 1 · Event Hub cover, scroll-top | `1-hub-cover-NOW` · `1-hub-cover-PROPOSED` | `/dev/hub-exit-lab?frame=hub`: the real guest page from fixtures (`/dev/maker-lab/guest`) with ‹ SETNAYAN on top. Measured: the button (12,12–133,56) covers no page text; the kicker starts about 6 px below it. |
| 2 · Me | `2-me-top-*` (scroll-top) · `2-me-foot-*` (scrolled to the foot) | `/dev/hub-exit-lab?frame=me`. At scroll-top the button sits over the photo. Scrolled, it floats over "Save all tickets", as a fixed corner does. |
| 4 · Leave this event? | `4-confirm-PROPOSED-only` | The box is new; there is no Now. |
| 5 · Home after leaving | `5-home-after-leaving-NOW` · `5-home-after-leaving-PROPOSED` | `/dev/unihome-lab?who=guest` (the drawing's guest: invited to Maria & Jose and to Paolo's 30th, host of a reunion). Proposed: the wedding they left is gone, and the ✓ line is on top. |
| 6 · Guest with no account | `6-signed-out-guest-UNCHANGED` | Nothing new, by design. |

Frame 3 (Home before leaving) is not repeated: it is `5-home-after-leaving-NOW`.

**Not shot:** a real `/[slug]` page as a signed-in guest. This Mac has no Docker, so the local Supabase the dev server points at (127.0.0.1:54399) cannot run. Every frame uses the shipped components with fixtures.
