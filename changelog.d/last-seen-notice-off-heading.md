## 2026-12-10 · fix(last-seen): "Updated just now" no longer covers the page's heading

The walk kit, run on the live app at 375 px, found the floating "Updated just now" pill over each page's own heading. "Suppliers" lost its last letters, and Today's date line was covered. The pill is pinned under the top bar, so no scroll freed the words, and it told a person nothing they need: the fresh page replacing the old copy is the news.

The live page no longer draws it. The loading screen's note is still taken, so it never leaks to a later visit. "Showing your last copy · updating…" and "Couldn't update … Try again" stay on the loading screen's stand-in copy, unchanged. The Guest list's in-flow copy line is unchanged too.

Guard: `app/_components/last-seen/the-last-seen-mark-never-covers-a-heading.test.ts`.

SPEC IMPACT: None.
