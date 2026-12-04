# W3-A shots — 390 px, before (`origin/main` 2c3128b) · after (this branch)

Taken in the dev labs (fixture data, no database). File name: `<item>-<before|after>-390-<light|dark>.png`.

| Item | Lab | What to see |
|---|---|---|
| N1 | `/dev/suppliers-lab?mode=booked&ask=1` (two suppliers need a chapter) | `N1-after-not-now`: before, "Not now" on Asukal Cakes opens Bituin Catering's sheet behind it; after, the sheet closes. `N1-next-visit`: a new tab after "Not now" — before asks again, after does not. |
| N4 | `/dev/home-lab` | Budget card: before "3 payments to settle · 3 suppliers" over a list of 4 (the overdue one held by Today); after "4 payments to settle · 4 suppliers". |
| N5 | `/dev/bar-lab/dashboard/ev-lab/memories` (scrolled to the foot) | before, a second camera line ("opens in 51 days") under the grid, behind the search row; after, none — the Papic block's line is the only one. |

Not shot, said plainly:
- **N3** — the home lab's ⚙ uses a fixed one-change summary (no live draft compare), so it cannot show the bug; proven by `lib/event-settings-opens-with-no-changes.test.ts` (6 phantom changes on main → 0).
- **B3** — a server redirect after a signed-in host's reply; nothing to draw in a lab. Proven by `app/[slug]/invite/enter/a-saved-reply-lands-on-its-own-page.test.ts`.
- Dark "before" for `N1-after-not-now` and `N1-next-visit` — the main-branch dev server stopped mid-run; light before/after and dark after are here.
