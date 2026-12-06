## 2026-12-06 · feat(event): the pages behind the five tabs open on top of their tab (preview, do not merge before the owner's OK)

The owner asked for a real-app preview of the event dashboard (6 Dec). The pages behind Today, Guests, Suppliers, Hub and Memories now open on top of the tab they were tapped from: 52 pages in all, placed as the site map says and, where Fable's part 1 prototype (#8813) is newer, as it draws: Budget and Schedule open on top of Today, People and Sponsors on top of Guests. A short list opens in the shared `Sheet`, at half height on a phone. A full tool rises in the shared `RiseScreen`. Back and ✕ return to the tab at the same scroll.

Each panel is the shipped page itself, so every button, form, number and save works as before. Most open by query on the tab's own address (`?panel=guests/invite`), drawn by the event layout's `@panel` slot from a static import map of the shipped page modules (`event-panel-pages.ts`). A press on any existing link to such a page opens it on top: the links are unchanged, and a door with a step of its own (the Prints row's note) keeps it. Only the five pages that write their own address keep an intercept folder (`@panel/(.)<route>`). Vercel caps a deployment at 2048 routes and each intercept folder costs one; the first build used 53 and went over (`too_many_routes`), and this one adds 5 to main. A refresh of a tab with a panel open reopens the panel. The tab under a panel keeps its place: the door notes the scroll at the press, and the frame hands it to the modal lock (`holdPlaceAt`), since opening by query re-renders the tab, which can be shorter for a moment (Today 273 → 195 before this fix). The shared pieces live in `app/_components/panels/` for the other areas to reuse. A hard load of the address (a notification, an email, a typed link) still draws the whole page. Documents' contracts, paperwork and orders sections open in the same panel (owner D-M7). Nothing is removed: no redirect, flag, migration or schema change.

Seven pages stay as they are, each with its reason in `EVENT_PANELS_LEFT_AS_THEY_ARE` (`lib/event-panels.ts`):

- Hosts, which for the couple is the guest list itself (the page redirects to Guests);
- Event Details, which already sends a couple to Event settings on Today;
- a record field;
- the send-invites run and Prints, which are already full screen with their own way out;
- an open chat thread;
- the Panood control room.

A panel keeps the look of the tab under it: with Dark chosen, a dark tab stays dark while a page is open on top of it, and a light tab stays light (`themeAddress`, `lib/appearance.ts`). A hard load of the same address keeps its own rule.

Held by `app/dashboard/[eventId]/@panel/every-panel-is-the-shipped-page.test.ts` and `lib/the-panel-wears-its-tabs-look.test.ts`.

SPEC IMPACT: None until the owner approves the preview. Then it is § 9.4 step 3 of the consolidation plan for the host.
