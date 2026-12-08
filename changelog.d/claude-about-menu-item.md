## 2026-12-06 · fix(nav): the "Our story" menu slot is renamed About and points to /about

Owner, 6 Dec: "Keep about remove our story", then "Rename the menu item to About".

- `lib/nav-registry-defaults.ts`: the `public.site-nav.our-story` slot now reads **About** and opens `/about`. It is the slot the admin menu editor (`/admin/menus`) lists; the public top bar and the front-door rail already show "About" (Company column) and do not render this slot.
- The slot key keeps its old name on purpose: admin overrides key off it, so renaming the key would orphan one.
- Not in this PR: removing the `/our-story` page itself (forward to `/about`, and move its doors: the Home "Read the whole story" link in `app/_components/marketing/OurStory.tsx`, `app/(shell)/alaala/page.tsx`, the sitemap and SEO lists). That is the controller's to schedule.
- Untouched: the couple's own "Our story" (their love story on the Event Hub, the Maker and prints). Same words, different thing.

SPEC IMPACT: None. The ruling is already in the corpus DECISION_LOG (2026-12-06, "OWNER — KEEP `/about`, REMOVE `/our-story`"); this applies its menu part.
