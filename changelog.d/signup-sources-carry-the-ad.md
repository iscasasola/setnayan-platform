## 2026-12-01 · feat(growth): every new account remembers which ad brought it

A landing carrying utm words or a Facebook click id leaves one first-party cookie (`sn_first_touch`, 7 days, first touch only). The account made later, by email, Google / Apple or the anonymous-plan convert, writes one `signup_sources` row from it: utm source · medium · campaign and whether a click id was present (a boolean, the id itself is never kept). No IP, no user agent. RLS on at CREATE; the subject reads and exports their own row; erasure covers it. `admin_signup_sources(days)` (service role) gives the count by campaign × account type for the admin read-out; the read-out screen waits on a drawing and the owner's OK.

SPEC IMPACT: None — owner ask 30 Nov 2026 (count sign-ups per Facebook ad). Note: `lib/visits` says "no cookies"; this cookie is set only on a tagged landing, never on an organic visit.

UPDATE 1 Dec: the read-out is built — a "Sign-ups by source · last 30 days" card under the month's cap on Admin › Studio › Facebook ads (campaign × suppliers / couples / total; empty and Couldn't-read states), from drawing `signups-by-source-drawing.html`.
