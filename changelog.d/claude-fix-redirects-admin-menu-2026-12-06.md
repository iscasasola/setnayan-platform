## 2026-12-06 · fix: old addresses forward in one hop; admin has one menu

From the consolidation audit (6 Dec, § 0 items 3–4, § 2.5, § 2.6, § 2.7, § 2.8, SITE.draft).

- **No old address lands on the bare homepage.**
  - `/weddings` and `/weddings/:slug` go to Discover (`/?discover=1`), as their own comment always meant and as `/realstories` does.
  - `/storytellers` goes to `/creators`, the page that replaced it.
  - All three are permanent. Each rule is edited in place, and nothing is added to `next.config.ts`.
- **The remaining non-admin temporary forwards are permanent:** `/vendor-dashboard/portfolio` and the two `live-studio-roam` rules. Admin forwards stay temporary on purpose (owner question D-R2).
- **One hop, not two:**
  - `website/colors`, `special-message` and `what-to-bring`, the four `/site-editor/*` addresses, `studio/[addon]` (rsvp, event, editorial, landing-page and supplies-marketplace) and `website/launch` now land on the Event Hub Maker (`launch`) or the More menu directly.
  - In admin, `/admin/notifications` and `settings?tab=notifications` land on Switches › Email delivery, and `/admin/npc-readiness` lands on Business › Privacy (NPC checklist).
  - The Work row "Email bounces" points at the merged view.
- **Admin has one menu.**
  - ⌘K now reads the live menu (`ADMIN_MERGED_PAGES`), one row per view, named as the menu names it. So do the home's "What you change" tiles and `/admin/more`, which now forwards to Work › All.
  - The legacy shadow list (`admin-nav-groups.tsx`, `admin-nav-descriptions.ts`, `mobile-landing-grid.tsx`) is retired. Its hand-picked search words (82 places) carry over by address in `admin-search-words.ts`, and its old names still find their places.
  - Fabric types, Makers (Studio) and Team help (Messages) gained a door in the live menu first. Nothing an admin could reach is lost.
  - The phrase bank was regenerated and still opens the expected place for 99.9% of phrases.
- **One price reader.** The `/features` catalogue read moved from `app/features/_feature-price.ts` into `lib/v2-catalog.ts` (`readFeatureCatalogue`), unchanged.
- **Retired word.** The Alaala page no longer offers Patiktok, and says "your logo", not "monogram".

SPEC IMPACT: None. These are forwards and menu wiring the consolidation report already lists; the D-R3 targets (`/storytellers` → `/creators`, `/weddings` → Discover) follow the controller's brief.
