## 2026-12-06 · fix: every email and notification link is built by lib/routes.ts

Controller A3. A hand-typed app path in a notification or an email doesn't move when its page moves, so it lands on a stub or on nothing. The supplier's "open the chat" email (fixed in #8834) is one example.

- **The conversion.** Every `relatedUrl`, `ctaHref`, `…Url`, `…Href` and `link` value, and every `${APP_URL}` link to `/dashboard`, `/vendor-dashboard` or `/admin`, is now a `routes.*` builder call. Any `?query` or `#anchor` follows the call. About 120 links across 81 files are rewritten: notifications, email jobs, admin desks and the people, booking and mood-board actions.
- **New builders:**
  - `admin.integrations`, `admin.corrections`, `admin.chatFlags`;
  - `vendorDashboard.clients.editorialMedia`, `vendorDashboard.clients.moodBoard`;
  - `vendorDashboard.collections`, `vendorDashboard.creators`, `vendorDashboard.partnerships`;
  - `dashboard.creator`.
- **Guard.** `lib/every-message-link-is-built.test.ts` fails on any new hand-typed app path in those fields, and on any `${APP_URL}` glued to an app path.
- **Route checks.** The shared `routeExists` (`scripts/lib/route-builders.mjs`) now accepts an `/admin/…` address that has a real `app/admin/**/page.tsx`. The Ugat screens map covers only the couple, guest and supplier apps, so a built admin link could not pass the email-link and port guards before this change.
- **Tests.** Six tests that matched the old hand-typed URLs now read the builder form.

SPEC IMPACT: None. This only changes how links are built; every link lands where it did before.
