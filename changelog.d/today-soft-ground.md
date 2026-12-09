## 2026-12-10 · fix(today): a couple with no Event Hub photo or colour gets a soft peach card, not a blank white one

The owner, on his phone: "Why is today all white?" Today has worn the website's white page since 23 Nov. With no Hub photo or colour, the name card fell back to the page colour, so the whole screen was white. Owner: "Yes, add it". In light mode only, the plain card now wears the existing pale-peach band token, which fades into the white page. A photo or the couple's own colour still wins. The page stays white, and dark mode is unchanged. Guarded in `the-today-wears-the-website-look.test.ts`, test 2.

SPEC IMPACT: Setnayan-specs DECISION_LOG row 2026-12-10 "OWNER — TODAY'S PLAIN CARD GETS A SOFT DEFAULT GROUND" (amends 23 Nov's "no peach band" for the no-photo, no-colour card only).
