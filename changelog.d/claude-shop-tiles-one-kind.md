## 2026-12-19 · fix(shop): each Shop tile holds one kind of thing — badge rewards on Badges, tools in the Toolkit, plan rows on Plan

The 15 Dec audit of the six Shop tiles held these back until after 18 Dec; the owner approved doing them then. Owner, 15 Dec: "no keep it. but just make sure the interface is proper." still stands: Promote's "Shop · Promote ▾" row and Badges' "Choose what shows on your Shop" are untouched. Things moved; nothing was copied, and every page keeps its address.

- **Badge rewards live only on Badges.** The Badges tile ends with "Badge rewards": the free booking fee, "Rewards earned" (what each badge gave) and "Your upgrades" (the four weeks of an add-on, with Start). They left Promote › Gifts and Plan, which each keep one small link, "Badge rewards › Badges". A gift ticket still says how much of its stock a badge gave (🏅 N).
- **The Toolkit keeps tools.** Its front no longer draws the Graphs and QR designs shelves, their chips or the featured graph, and its count is what it shows (widgets and templates). **Graphs** is a row on Business; **QR designs** is a row on Promote. Opened from there, the screen's head reads "Graphs" over "Business" and "QR designs" over "Promote", and ‹ goes back where it was opened.
- **Settings keeps settings.** "More tools" left Settings. Its twelve tools (What couples see · Working with others · Protection, with the same access rules) are the Toolkit's "Shop tools", found by the Toolkit's search and its own chip. Team stays a Settings row. The old `?open=tools` address lands on the Toolkit's Shop tools.
- **Plan keeps plan rows.** Deep Search and "Extra seats and branches" are no longer doors on Plan: what the plan includes is said under "What your plan gives you". Deep Search opens from the Toolkit's Shop tools (web only, as before); seats and branches from Settings › Team.
- **My QRs rows are not cut.** "They scan, sign up free, and you join their shortlist" and the Booked · one-use line ended in … on a phone; a row's name and line now wrap.
- **The Business loading screen** said "Business" a second time under its own title; the card is named "Graphs", as the loaded page reads "N graphs".
- `changelog.d/claude-toolkit-page.md` said its guard had "5 tests, 4 red on main"; measured on that commit's parent it is 6 tests, 5 red.
- **Guard:** `app/vendor-dashboard/shop/each-shop-tile-holds-one-kind.test.ts` (7 tests). Guards that pinned the old placement moved with the change; port-control baseline and ugat screens regenerated.
- Checked in the supplier labs at 390 × 844 and 1440 × 900: no sideways overflow, no page error.
- No migration, no new route, no new server action.

SPEC IMPACT: DECISION_LOG — "each Shop tile holds one kind of thing" (badge rewards → Badges; graphs → Business; QR designs → Promote; More tools → Toolkit; Plan loses its Deep Search and Team doors). Changes the 1 Dec five-tab drawing's Settings (no More tools) and Promote (a fourth row) frames, and supersedes the 6 Nov "Your upgrades live on Plan" note.
