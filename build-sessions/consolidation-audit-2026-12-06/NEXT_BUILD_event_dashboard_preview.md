# Next build: a real-app preview of the event dashboard (owner: "Yes real app preview", 6 Dec)

**For:** the controller, to give one builder (Opus) one scope. **Source:** report § 9 (the plan) and § 9.7 (the feel to copy).

## Goal
The owner taps through the **real** event dashboard on a preview link: every old page behind the five tabs opens **on top of its tab** and closes back to it. The pages are the shipped pages, so every button, form, number and save works as it does today. Once the owner approves, this code is § 9.4 step 3 for the host.

## Rules
- **Do not restyle the five tabs.** The shipped event dashboard and supplier console are the reference feel (owner: *"I like how supplier and event dashboard feels"*).
- **Reuse, don't rebuild.** Open each page through the shipped pieces: `Sheet` for a short list (half height on a phone) and `RiseScreen` for a full tool, mounted with intercepting routes and a slot, the way `details/@field/(.)field/[row]` already does. Its own URL keeps working as a deep link that opens the same panel. No page body is copied or rewritten.
- **Back always returns to the tab it opened from.** `every-back-goes-home` holds it.
- **Nothing is removed.** No forward, no deletion, no flag change in this build. That comes after the owner's OK.
- **Test data only.** Use a test account and a test event. Before saving anything, confirm which database the Vercel Preview environment points at and say it in the hand-over. Never open a real host's event.
- **Cost.** Use one `preview/event-dashboard-panels` branch. Push it only when it works locally: every `preview/*` push is a paid build, and the tip commit must touch `apps/web` (docs/HISTORY.md § "preview/<name> IS A HALF-RULE").
- **Hand-over:** the preview URL, screenshots at 375 px light and dark beside the approved tab drawings, every panel opened and closed in a browser, and a list of any page that could not open on top and why.

## Scope: the event dashboard's pages, by tab, and how each opens
Placement from the site map (#8813 `_src/site.mjs`). `view` = stays inside the tab · `sheet` = half-height panel · `rise` = full-screen tool · `merge` = becomes a section of Documents (owner D-M7) · `inner` = not a place of its own · `held` = left as is · `print` / `step` = left as is.

**Today** (17 kept · 4 forward): `/budget` view · `/schedule` view · `/find-date` sheet · `/date-selection` rise · `/activity` sheet · `/clearance` sheet · `/documents` sheet · `/contracts` merge · `/paperwork` merge · `/orders` merge · `/nikah` sheet · `/refer` sheet · `/details` sheet · `/details/field/[row]` sheet · `/details/(.)field/[row]` inner · `/apple-pro` inner
**Guests** (17 kept · 6 forward): `/guests?gview=seats` view · `/hosts` view · `/people` view · `/sponsors` view · `/guests/invite` sheet · `/guests/send` sheet · `/guests/claims` sheet · `/guests/souvenirs` sheet · `/guests/tea-ceremony` sheet · `/access-requests` sheet · `/event-qr` sheet · `/guests/checkin` rise · `/guests/import` rise · `/seating/walkthrough` rise · `/seating/chart` print · `/host/accept/[token]` link
**Suppliers** (9 kept · 1 forward): `/vendors/categories` sheet · `/manpower` view · `/contracts/[contractId]` sheet · `/disputes` sheet · `/vendors/[vendorId]/review` sheet · `/vendors/packages/[bookingId]` sheet · `/proposals/[publicId]` sheet · `/vendors/[vendorId]/workspace` rise
**Chat, on the top bar** (4 kept · 0 forward): `/messages` view · `/messages/[threadId]` rise · `/studio/playlist` rise · `/messages/(..)vendors/[vendorId]/workspace` inner
**Hub** (9 kept · 17 forward): `/invitation` rise · `/invitation/print` print · `/story` rise · `/studio/save-the-date` rise · `/studio/save-the-date/stamp` step · `/website/living-hero` rise · `/website/stories` sheet · `/studio/guest-columns` held
**Hub › Tools** (19 kept · 6 forward): `/monogram` rise · `/studio/mood-board` rise · `/website/our-story` sheet · `/prints` rise · `/pabuya` sheet · `/studio/website-pro` sheet · `/studio/about/[addon]` sheet · `/orders/[orderId]` sheet · `/studio/live-studio-control` sheet · `/panood/control/[eventId]` rise · `/panood/program/[eventId]` inner · `/studio/panood/cameras/print` print · `/studio/panood/cameras` held · `/studio/panood/setup` held · `/studio/panood/setup/venue-check` held · `/studio/pakanta` held · `/studio/patiktok` held · `/studio/patiktok/[templateId]` held · `/studio/patiktok/booth` held
**Memories** (11 kept · 2 forward): `/alaala` view · `/alaala/assignments` sheet · `/memories/download-all` sheet · `/studio/photo-delivery` sheet · `/studio/papic/crew` sheet · `/studio/papic/crew/poster` print · `/studio/papic/moderation` sheet · `/studio/papic/recap` sheet · `/live` rise · `/memories/thank-you` rise

⚠ Some placements are the checker's recommendations, which the owner has not reviewed yet (§ 8.7): Documents under Today · Sponsors as a view of Guests · Manpower under Suppliers · guest columns held. The preview is the place for the owner to judge them. Each is one line to move.

## Not in this build
My Home, the supplier console, the guest Event Hub, admin, the demos, the forwards, the flags. Each follows as its own preview once the owner OKs this one (supplier next).
