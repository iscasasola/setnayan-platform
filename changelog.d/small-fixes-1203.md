## 2026-12-03 · fix: the Room size dropdown has a frame in light; desktop Guests › List has no huge foot gap; dark comments are true again

Three small fixes, one PR.

- **Room size sheet:** its "Pick a common size" dropdown is white on a white sheet and had no edge in light mode (dark was fine). It now wears the house form-dropdown frame, `FORM_PICK_CLASS` (`app/_components/form-row.tsx`), the one every form ▾ uses. Tokens only.
- **Guests › List on a desktop, extra space at the foot:** `--sn-thumb-room` read about 947 px at 1280. From 1024 the List's search and Show & sort sit in the PINNED top row, which is `position: fixed`. `lib/thumb-room.ts` treated any fixed ancestor as a bottom-anchored host (a fixed element's computed `bottom` is never `auto`), so the top bar's "distance to the viewport foot" was counted as covered. `measureThumbRoom` now asks `floatsAtTheFoot`: a row whose middle is in the top half of the viewport asks for no room. A phone's row (on the dock) and a desk's foot row are unchanged. Guard: `lib/a-thumb-row-leaves-room.test.ts` test 9.
- **Comments:** stale "dark is empty / light-locked" comments now say what is true (`DARK_READY` has many routes, My Home included). `home-reskin.css` is reworded: the home is Light while signed out, and My Home (`/dashboard$`) is on the list. No code behaviour changed.

SPEC IMPACT: None.
