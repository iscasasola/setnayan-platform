## 2026-12-06 · fix: one list holds every old address

From the consolidation audit (6 Dec, § 0 item 4) and the controller's B4 brief: the project sits near Vercel's 2,048-route cap, and every redirect in `next.config.ts` or stub `page.tsx` costs a route. A middleware forward costs none.

- **`next.config.ts` redirects() → the middleware list.** These 21 rules now live in `lib/legacy-redirects.ts`: the 6 `/help/*` renames, `/monogram`, `/how-it-works` (both languages), `/why-setnayan`, `/for-vendors`, `/vendors`, `/vendor-dashboard/portfolio`, `/weddings` (with `/weddings/<slug>`), `/storytellers` and `live-studio-roam` (with every sub-path). Each is permanent and one hop. Where the old rule carried the visitor's query (`?utm_…`), the forward still does. Only the admin row `/admin/vendors/verification` stays in `next.config.ts`, temporary on purpose (owner question D-R2).
- **17 stub pages → the list.** Their only job was to forward:
  - the event pages `checklist`, `details/change`, `more`, `orders/new`, `plan3d`, `seating/lab`, `studio/papic/crew/print`, `studio/setnayan-ai`, `website`, `website/editorial`, `website/colors`, `website/special-message` and `website/what-to-bring`;
  - `/patiktok`, `/api/v1`, `/dashboard/api-keys` and `/dashboard/year`.
  Folders that hold live parts keep them; only the `page.tsx` (and a stub's `loading.tsx`) went.
- **Kept as pages, with the reason in the guard:**
  - `/pakanta` and `/site-editor/*`: their folders keep the word reserved for event and shop addresses, and reserving it otherwise needs a migration.
  - The pages that read the visitor's query: library, people, samahan, progress, panood and `/v/<shop>/dates`.
  - `vendors/[vendorId]`: a dynamic segment beside literal siblings.
  - Admin and `/vendor-dashboard` stubs are outside this list's scope (D-R2, Builder A).
- **Guard:** `lib/legacy-redirects.test.ts` now fails a new `next.config.ts` redirect and a new redirect-only `page.tsx`. Its list of kept stubs may only shrink.

SPEC IMPACT: None (where redirects live; every old address lands where it did).
