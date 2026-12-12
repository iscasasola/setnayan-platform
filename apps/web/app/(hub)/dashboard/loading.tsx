import { UnihomeGhost } from '@/app/dashboard/(launcher)/_components/unihome-ghost';

/**
 * Loading boundary — the press has to commit NOW, not when the payload lands.
 *
 * 🔴 WITHOUT THIS FILE THE ROUTE PREFETCHES AN EMPTY TREE. The numbers are
 * this repo's own, from `(shell)/explore/loading.tsx`: force-static prefetched
 * 72,197 bytes (instant); dynamic with no boundary prefetched 162 bytes —
 * nothing; dynamic WITH one prefetched 58,473 bytes. With no boundary the
 * router has nothing to show, so it holds the OLD page — URL unchanged, no
 * spinner, no paint — until the whole server payload arrives.
 *
 * 📐 MEASURED ON THE LIVE SITE, 2026-09-23 — 1445ms elapsed between the click
 * and `history.pushState` on this route, with no feedback of any kind in
 * between. Owner, watching it: *"there are menu links that do not load."*
 * That is what the rail's "Back to your events" press looked like from the outside.
 *
 * 👻 IT DRAWS MY HOME'S OWN GHOST, AND ONLY THAT (Phase 8 · Host 3, board `layout-home-dashboard.html`, "My Home ·
 * Loading": "a Ghost. Today the page draws nothing while it loads."). Until 12 Dec 2026 this returned null: the shell
 * (rail, top bar) is already on screen and does not re-render for this boundary, so a generic skeleton would have
 * painted a second set of furniture inside the first. The Ghost draws no furniture: it is `Unihome`'s own column
 * (the name line, "Yours", the photo, two rows), so the page lands on top of it without a jump.
 * 🔒 app/dashboard/(launcher)/my-home-waits-on-its-own-ghost.test.ts
 *
 * ⚠ A `loading.tsx` FORCES STREAMING, which commits the HTTP status before the
 * page body runs — that is how `/v/[slug]` shipped a soft-404 (HTTP 200 on a
 * shop that does not exist). Checked rather than assumed before this file was
 * added: `page.tsx` on this route contains ZERO calls to `notFound()`.
 */
export default function DashboardHomeLoading() {
  return <UnihomeGhost />;
}
