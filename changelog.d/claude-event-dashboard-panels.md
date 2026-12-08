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

A page that is not part of the event says so inside its panel (walk of 8 Dec). Nikah opened on a wedding without that rite used to replace the whole Today tab with "This page doesn't exist", and the not-found stayed after Back until a reload. Every panel now runs its page through `pageOrMissing` (`app/_components/panels/page-or-missing.ts`): a `notFound()` draws "Not part of this event" in the panel, and ✕ returns to the tab intact. A forward, a 403 and a failed read still go through as on the page's own address. The doors to Nikah and Tea ceremony on Today are already drawn only for an event with that rite.

The tab stays on the same pixel after ✕ and after Back (owner, 8 Dec: "fix the scroll fault"). The place used to be looked up by the address, which the router may not have written yet when the tab moves, so Shop went 240 → 196 and Portfolio → All albums 65 → 0. Now the door notes the scroll at the press's pointer-down, and the frame takes it by how recent it is (`lib/panel-place.ts`). Until the modal lock is on, it puts the place back whenever the tab moves, for at most 2 s or until the person scrolls. Then it hands the place to the lock. A frame that has closed opens again only for an address that names a panel, never for the tab's own address on the way out.

A page in a panel wears one header (owner, 8 Dec: "simple but still ergonomically correct"; "Keep one ✕"). The sheet's title row is now one 48 px row with the name, said once, and the one ✕ in its 44 px press (the Sheet's new `named` form; every other sheet is unchanged). The body starts 12 px under it with one 16 px side margin. Inside a panel, the page's own "‹ Back to …" link is not drawn, nor its drawn masthead title (kept for a screen reader). One stylesheet, `app/_components/panels/panel-body.css`, scoped to `[data-panel-body]`, does this. On its own address the page draws both as before. A link that steps back inside a page (`data-step-back`, the guided date flow) stays.

Held by `app/dashboard/[eventId]/@panel/every-panel-is-the-shipped-page.test.ts`, `app/_components/panels/a-missing-page-stays-in-its-panel.test.ts`, `app/_components/panels/a-panel-wears-one-header.test.ts`, `lib/a-panel-keeps-the-tabs-place.test.ts`, `lib/a-pressed-door-opens-on-top.test.ts` and `lib/the-panel-wears-its-tabs-look.test.ts`.

SPEC IMPACT: None until the owner approves the preview. Then it is § 9.4 step 3 of the consolidation plan for the host.
