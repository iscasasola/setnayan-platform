## 2026-12-24 · fix(event hub): "Show my QR" opens the ticket on the day

Guest walk on a phone, 24 Dec 2026 (360 and 390 px, a sample event on its own day).

- **"Show my QR" did nothing on the event day.** The button is a Next `<Link>` to `/slug#site-pass`. It takes the press itself and pushes the address, so the tab shell never opened Me, where the ticket is. The shell (`hub/hub-shell.tsx`) now reads a press on a mark on another tab before the link does. `markOnThisPage` (`_lib/hub-tabs.ts`) decides whether an address is a mark on this page. Back returns to the tab the guest was on. The same fix covers the stubs and the schedule links that use the page's own address.
- **A guest who said no still read "Your checklist · Arrive by 6:00 AM".** `checklistShows` now takes the guest's answer, and a declined guest gets no checklist. On Me they are no longer sent to "Find your seat" when they hold no table.
- **The 2D | 3D switch was offered when no room plan was posted**, and could only answer "We couldn't open the 3D room". The Hub's map now asks the question every other 3D door asks (`doorway.venueRoomPosted`).

Guards: `app/[slug]/_components/the-ticket-button-opens-the-ticket.test.ts` (new), `the-guest-pathway-me-and-checklist.test.ts`, `lib/your-seat-grows-into-the-room.test.ts`.

SPEC IMPACT: None.
