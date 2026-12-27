# SITE.md: every address the site answers

> **GENERATED. Never hand-edit.** Run `pnpm --filter @setnayan/web site:gen` after you add, move or remove a page or
> a forward. `pnpm --filter @setnayan/web site:check` (and `apps/web/lib/site-md-is-fresh.test.ts`) fail when this
> file is stale. Generator: `apps/web/scripts/gen-site-md.ts`.
>
> **Pages** come from `apps/web/app/**/page.tsx`: route groups `(x)` are dropped; parallel slots (`@x`), intercepting
> folders, `_private` folders and the `/dev` labs (`page.lab.tsx`, never built) are not addresses.
> **Forwards** come from the one redirect list (`apps/web/lib/legacy-redirects.ts`), the admin merged-page forwards
> (`apps/web/lib/admin/admin-pages.ts`) and `apps/web/next.config.ts`; each target is computed by the function the
> middleware calls. A few older forwards still live as their own lines in `apps/web/middleware.ts` (`/v/*`,
> `/vendor-invite/*`, `/vendors/*`, `/services`, `/add-ons`, `/explore/compare`, the doors and subdomains); they are not
> listed here yet.

**395 pages · 185 forwards.**

## Pages

### Admin (84)

| Address | Page file |
|---|---|
| `/admin` | `apps/web/app/admin/page.tsx` |
| `/admin/account-deletions` | `apps/web/app/admin/account-deletions/page.tsx` |
| `/admin/accounts` | `apps/web/app/admin/accounts/page.tsx` |
| `/admin/admin-log` | `apps/web/app/admin/admin-log/page.tsx` |
| `/admin/app-performance` | `apps/web/app/admin/app-performance/page.tsx` |
| `/admin/approvals` | `apps/web/app/admin/approvals/page.tsx` |
| `/admin/articles` | `apps/web/app/admin/articles/page.tsx` |
| `/admin/ask` | `apps/web/app/admin/ask/page.tsx` |
| `/admin/background-videos` | `apps/web/app/admin/background-videos/page.tsx` |
| `/admin/booking-fees` | `apps/web/app/admin/booking-fees/page.tsx` |
| `/admin/budget-planner` | `apps/web/app/admin/budget-planner/page.tsx` |
| `/admin/business` | `apps/web/app/admin/business/page.tsx` |
| `/admin/catalogue` | `apps/web/app/admin/catalogue/page.tsx` |
| `/admin/categories` | `apps/web/app/admin/categories/page.tsx` |
| `/admin/categories/requests` | `apps/web/app/admin/categories/requests/page.tsx` |
| `/admin/categories/requests/[requestId]` | `apps/web/app/admin/categories/requests/[requestId]/page.tsx` |
| `/admin/chat-flags` | `apps/web/app/admin/chat-flags/page.tsx` |
| `/admin/colours` | `apps/web/app/admin/colours/page.tsx` |
| `/admin/completions` | `apps/web/app/admin/completions/page.tsx` |
| `/admin/compliance/data-sheet` | `apps/web/app/admin/compliance/data-sheet/page.tsx` |
| `/admin/corrections` | `apps/web/app/admin/corrections/page.tsx` |
| `/admin/data-privacy` | `apps/web/app/admin/data-privacy/page.tsx` |
| `/admin/demand` | `apps/web/app/admin/demand/page.tsx` |
| `/admin/demo-vendors/inquiries` | `apps/web/app/admin/demo-vendors/inquiries/page.tsx` |
| `/admin/demo-vendors/inquiries/[threadId]` | `apps/web/app/admin/demo-vendors/inquiries/[threadId]/page.tsx` |
| `/admin/directory` | `apps/web/app/admin/directory/page.tsx` |
| `/admin/discount-codes/[id]/edit` | `apps/web/app/admin/discount-codes/[id]/edit/page.tsx` |
| `/admin/discount-codes/new` | `apps/web/app/admin/discount-codes/new/page.tsx` |
| `/admin/disputes` | `apps/web/app/admin/disputes/page.tsx` |
| `/admin/editorial-review` | `apps/web/app/admin/editorial-review/page.tsx` |
| `/admin/editorial-review/[editorialId]` | `apps/web/app/admin/editorial-review/[editorialId]/page.tsx` |
| `/admin/email-delivery` | `apps/web/app/admin/email-delivery/page.tsx` |
| `/admin/event-deletions` | `apps/web/app/admin/event-deletions/page.tsx` |
| `/admin/events/[eventId]` | `apps/web/app/admin/events/[eventId]/page.tsx` |
| `/admin/force-majeure` | `apps/web/app/admin/force-majeure/page.tsx` |
| `/admin/force-majeure/[flagId]` | `apps/web/app/admin/force-majeure/[flagId]/page.tsx` |
| `/admin/founder-seats` | `apps/web/app/admin/founder-seats/page.tsx` |
| `/admin/fraud` | `apps/web/app/admin/fraud/page.tsx` |
| `/admin/gifts` | `apps/web/app/admin/gifts/page.tsx` |
| `/admin/help` | `apps/web/app/admin/help/page.tsx` |
| `/admin/help/guides` | `apps/web/app/admin/help/guides/page.tsx` |
| `/admin/hub-music` | `apps/web/app/admin/hub-music/page.tsx` |
| `/admin/integrations` | `apps/web/app/admin/integrations/page.tsx` |
| `/admin/integrity-watch` | `apps/web/app/admin/integrity-watch/page.tsx` |
| `/admin/launch-offer` | `apps/web/app/admin/launch-offer/page.tsx` |
| `/admin/live-studio-channels` | `apps/web/app/admin/live-studio-channels/page.tsx` |
| `/admin/money` | `apps/web/app/admin/money/page.tsx` |
| `/admin/offers` | `apps/web/app/admin/offers/page.tsx` |
| `/admin/pakanta` | `apps/web/app/admin/pakanta/page.tsx` |
| `/admin/papic-storage` | `apps/web/app/admin/papic-storage/page.tsx` |
| `/admin/pax-changes` | `apps/web/app/admin/pax-changes/page.tsx` |
| `/admin/payment-options` | `apps/web/app/admin/payment-options/page.tsx` |
| `/admin/payments` | `apps/web/app/admin/payments/page.tsx` |
| `/admin/payments/supplier-refunds` | `apps/web/app/admin/payments/supplier-refunds/page.tsx` |
| `/admin/payouts` | `apps/web/app/admin/payouts/page.tsx` |
| `/admin/pricing` | `apps/web/app/admin/pricing/page.tsx` |
| `/admin/receipts` | `apps/web/app/admin/receipts/page.tsx` |
| `/admin/repost-watch` | `apps/web/app/admin/repost-watch/page.tsx` |
| `/admin/reviews` | `apps/web/app/admin/reviews/page.tsx` |
| `/admin/search-memory` | `apps/web/app/admin/search-memory/page.tsx` |
| `/admin/secrets` | `apps/web/app/admin/secrets/page.tsx` |
| `/admin/settings/payment-methods` | `apps/web/app/admin/settings/payment-methods/page.tsx` |
| `/admin/studio` | `apps/web/app/admin/studio/page.tsx` |
| `/admin/subscriptions` | `apps/web/app/admin/subscriptions/page.tsx` |
| `/admin/switches` | `apps/web/app/admin/switches/page.tsx` |
| `/admin/team` | `apps/web/app/admin/team/page.tsx` |
| `/admin/ugat` | `apps/web/app/admin/ugat/page.tsx` |
| `/admin/ugat/map` | `apps/web/app/admin/ugat/map/page.tsx` |
| `/admin/user-reports` | `apps/web/app/admin/user-reports/page.tsx` |
| `/admin/users/[userId]` | `apps/web/app/admin/users/[userId]/page.tsx` |
| `/admin/users/[userId]/view-as` | `apps/web/app/admin/users/[userId]/view-as/page.tsx` |
| `/admin/vendor-partnerships` | `apps/web/app/admin/vendor-partnerships/page.tsx` |
| `/admin/vendor-recommendations` | `apps/web/app/admin/vendor-recommendations/page.tsx` |
| `/admin/vendors/[vendorProfileId]` | `apps/web/app/admin/vendors/[vendorProfileId]/page.tsx` |
| `/admin/vendors/[vendorProfileId]/edit` | `apps/web/app/admin/vendors/[vendorProfileId]/edit/page.tsx` |
| `/admin/vendors/[vendorProfileId]/plan` | `apps/web/app/admin/vendors/[vendorProfileId]/plan/page.tsx` |
| `/admin/vendors/[vendorProfileId]/team` | `apps/web/app/admin/vendors/[vendorProfileId]/team/page.tsx` |
| `/admin/vendors/[vendorProfileId]/view-as` | `apps/web/app/admin/vendors/[vendorProfileId]/view-as/page.tsx` |
| `/admin/venues/[id]` | `apps/web/app/admin/venues/[id]/page.tsx` |
| `/admin/venues/new` | `apps/web/app/admin/venues/new/page.tsx` |
| `/admin/verification-docs` | `apps/web/app/admin/verification-docs/page.tsx` |
| `/admin/verify` | `apps/web/app/admin/verify/page.tsx` |
| `/admin/website-media` | `apps/web/app/admin/website-media/page.tsx` |
| `/admin/work` | `apps/web/app/admin/work/page.tsx` |

### Supplier console (63)

| Address | Page file |
|---|---|
| `/vendor-dashboard` | `apps/web/app/vendor-dashboard/page.tsx` |
| `/vendor-dashboard/activities` | `apps/web/app/vendor-dashboard/activities/page.tsx` |
| `/vendor-dashboard/attributes` | `apps/web/app/vendor-dashboard/attributes/page.tsx` |
| `/vendor-dashboard/booking-fees` | `apps/web/app/vendor-dashboard/booking-fees/page.tsx` |
| `/vendor-dashboard/booking-fees/[orderId]` | `apps/web/app/vendor-dashboard/booking-fees/[orderId]/page.tsx` |
| `/vendor-dashboard/clients` | `apps/web/app/vendor-dashboard/clients/page.tsx` |
| `/vendor-dashboard/clients/[eventId]` | `apps/web/app/vendor-dashboard/clients/[eventId]/page.tsx` |
| `/vendor-dashboard/clients/[eventId]/challenge-photos` | `apps/web/app/vendor-dashboard/clients/[eventId]/challenge-photos/page.tsx` |
| `/vendor-dashboard/clients/[eventId]/cocktail` | `apps/web/app/vendor-dashboard/clients/[eventId]/cocktail/page.tsx` |
| `/vendor-dashboard/clients/[eventId]/editorial-media` | `apps/web/app/vendor-dashboard/clients/[eventId]/editorial-media/page.tsx` |
| `/vendor-dashboard/clients/[eventId]/mood-board` | `apps/web/app/vendor-dashboard/clients/[eventId]/mood-board/page.tsx` |
| `/vendor-dashboard/clients/[eventId]/production-sheet` | `apps/web/app/vendor-dashboard/clients/[eventId]/production-sheet/page.tsx` |
| `/vendor-dashboard/clients/[eventId]/seat-plan` | `apps/web/app/vendor-dashboard/clients/[eventId]/seat-plan/page.tsx` |
| `/vendor-dashboard/clients/[eventId]/their-event/[part]` | `apps/web/app/vendor-dashboard/clients/[eventId]/their-event/[part]/page.tsx` |
| `/vendor-dashboard/collections` | `apps/web/app/vendor-dashboard/collections/page.tsx` |
| `/vendor-dashboard/collections/albums` | `apps/web/app/vendor-dashboard/collections/albums/page.tsx` |
| `/vendor-dashboard/contracts` | `apps/web/app/vendor-dashboard/contracts/page.tsx` |
| `/vendor-dashboard/contracts/[contractId]` | `apps/web/app/vendor-dashboard/contracts/[contractId]/page.tsx` |
| `/vendor-dashboard/contracts/new` | `apps/web/app/vendor-dashboard/contracts/new/page.tsx` |
| `/vendor-dashboard/creators` | `apps/web/app/vendor-dashboard/creators/page.tsx` |
| `/vendor-dashboard/customers` | `apps/web/app/vendor-dashboard/customers/page.tsx` |
| `/vendor-dashboard/deep-search` | `apps/web/app/vendor-dashboard/deep-search/page.tsx` |
| `/vendor-dashboard/disputes` | `apps/web/app/vendor-dashboard/disputes/page.tsx` |
| `/vendor-dashboard/invite` | `apps/web/app/vendor-dashboard/invite/page.tsx` |
| `/vendor-dashboard/lines` | `apps/web/app/vendor-dashboard/lines/page.tsx` |
| `/vendor-dashboard/manpower` | `apps/web/app/vendor-dashboard/manpower/page.tsx` |
| `/vendor-dashboard/messages` | `apps/web/app/vendor-dashboard/messages/page.tsx` |
| `/vendor-dashboard/messages/[threadId]` | `apps/web/app/vendor-dashboard/messages/[threadId]/page.tsx` |
| `/vendor-dashboard/moodboard-library` | `apps/web/app/vendor-dashboard/moodboard-library/page.tsx` |
| `/vendor-dashboard/notifications` | `apps/web/app/vendor-dashboard/notifications/page.tsx` |
| `/vendor-dashboard/on-the-day` | `apps/web/app/vendor-dashboard/on-the-day/page.tsx` |
| `/vendor-dashboard/on-the-day/live/[eventId]` | `apps/web/app/vendor-dashboard/on-the-day/live/[eventId]/page.tsx` |
| `/vendor-dashboard/on-the-day/live/[eventId]/papic` | `apps/web/app/vendor-dashboard/on-the-day/live/[eventId]/papic/page.tsx` |
| `/vendor-dashboard/packages` | `apps/web/app/vendor-dashboard/packages/page.tsx` |
| `/vendor-dashboard/packages/[packageId]` | `apps/web/app/vendor-dashboard/packages/[packageId]/page.tsx` |
| `/vendor-dashboard/partnerships` | `apps/web/app/vendor-dashboard/partnerships/page.tsx` |
| `/vendor-dashboard/profile` | `apps/web/app/vendor-dashboard/profile/page.tsx` |
| `/vendor-dashboard/recommendations` | `apps/web/app/vendor-dashboard/recommendations/page.tsx` |
| `/vendor-dashboard/repertoire` | `apps/web/app/vendor-dashboard/repertoire/page.tsx` |
| `/vendor-dashboard/services` | `apps/web/app/vendor-dashboard/services/page.tsx` |
| `/vendor-dashboard/services/[serviceId]` | `apps/web/app/vendor-dashboard/services/[serviceId]/page.tsx` |
| `/vendor-dashboard/services/new` | `apps/web/app/vendor-dashboard/services/new/page.tsx` |
| `/vendor-dashboard/services/new/[category]` | `apps/web/app/vendor-dashboard/services/new/[category]/page.tsx` |
| `/vendor-dashboard/services/requests` | `apps/web/app/vendor-dashboard/services/requests/page.tsx` |
| `/vendor-dashboard/services/requests/[requestId]` | `apps/web/app/vendor-dashboard/services/requests/[requestId]/page.tsx` |
| `/vendor-dashboard/services/requests/new` | `apps/web/app/vendor-dashboard/services/requests/new/page.tsx` |
| `/vendor-dashboard/services/their-work` | `apps/web/app/vendor-dashboard/services/their-work/page.tsx` |
| `/vendor-dashboard/settings` | `apps/web/app/vendor-dashboard/settings/page.tsx` |
| `/vendor-dashboard/shop` | `apps/web/app/vendor-dashboard/shop/page.tsx` |
| `/vendor-dashboard/shop/badges` | `apps/web/app/vendor-dashboard/shop/badges/page.tsx` |
| `/vendor-dashboard/shop/business` | `apps/web/app/vendor-dashboard/shop/business/page.tsx` |
| `/vendor-dashboard/shop/promote` | `apps/web/app/vendor-dashboard/shop/promote/page.tsx` |
| `/vendor-dashboard/shop/qrs` | `apps/web/app/vendor-dashboard/shop/qrs/page.tsx` |
| `/vendor-dashboard/shop/qrs/[code]` | `apps/web/app/vendor-dashboard/shop/qrs/[code]/page.tsx` |
| `/vendor-dashboard/shop/store` | `apps/web/app/vendor-dashboard/shop/store/page.tsx` |
| `/vendor-dashboard/shop/store/[shelf]` | `apps/web/app/vendor-dashboard/shop/store/[shelf]/page.tsx` |
| `/vendor-dashboard/shop/store/[shelf]/[item]` | `apps/web/app/vendor-dashboard/shop/store/[shelf]/[item]/page.tsx` |
| `/vendor-dashboard/spaces` | `apps/web/app/vendor-dashboard/spaces/page.tsx` |
| `/vendor-dashboard/subscription` | `apps/web/app/vendor-dashboard/subscription/page.tsx` |
| `/vendor-dashboard/team` | `apps/web/app/vendor-dashboard/team/page.tsx` |
| `/vendor-dashboard/theft-watch` | `apps/web/app/vendor-dashboard/theft-watch/page.tsx` |
| `/vendor-dashboard/track-record` | `apps/web/app/vendor-dashboard/track-record/page.tsx` |
| `/vendor-dashboard/website` | `apps/web/app/vendor-dashboard/website/page.tsx` |

### Host (signed in) (108)

| Address | Page file |
|---|---|
| `/dashboard` | `apps/web/app/(hub)/dashboard/page.tsx` |
| `/dashboard/[eventId]` | `apps/web/app/dashboard/[eventId]/page.tsx` |
| `/dashboard/[eventId]/access-requests` | `apps/web/app/dashboard/[eventId]/access-requests/page.tsx` |
| `/dashboard/[eventId]/activity` | `apps/web/app/dashboard/[eventId]/activity/page.tsx` |
| `/dashboard/[eventId]/alaala` | `apps/web/app/dashboard/[eventId]/alaala/page.tsx` |
| `/dashboard/[eventId]/alaala/assignments` | `apps/web/app/dashboard/[eventId]/alaala/assignments/page.tsx` |
| `/dashboard/[eventId]/apple-pro` | `apps/web/app/dashboard/[eventId]/apple-pro/page.tsx` |
| `/dashboard/[eventId]/budget` | `apps/web/app/dashboard/[eventId]/budget/page.tsx` |
| `/dashboard/[eventId]/clearance` | `apps/web/app/dashboard/[eventId]/clearance/page.tsx` |
| `/dashboard/[eventId]/contracts` | `apps/web/app/dashboard/[eventId]/contracts/page.tsx` |
| `/dashboard/[eventId]/contracts/[contractId]` | `apps/web/app/dashboard/[eventId]/contracts/[contractId]/page.tsx` |
| `/dashboard/[eventId]/date-selection` | `apps/web/app/dashboard/[eventId]/date-selection/page.tsx` |
| `/dashboard/[eventId]/details` | `apps/web/app/dashboard/[eventId]/details/page.tsx` |
| `/dashboard/[eventId]/details/field/[row]` | `apps/web/app/dashboard/[eventId]/details/field/[row]/page.tsx` |
| `/dashboard/[eventId]/disputes` | `apps/web/app/dashboard/[eventId]/disputes/page.tsx` |
| `/dashboard/[eventId]/documents` | `apps/web/app/dashboard/[eventId]/documents/page.tsx` |
| `/dashboard/[eventId]/event-page` | `apps/web/app/dashboard/[eventId]/event-page/page.tsx` |
| `/dashboard/[eventId]/event-qr` | `apps/web/app/dashboard/[eventId]/event-qr/page.tsx` |
| `/dashboard/[eventId]/find-date` | `apps/web/app/dashboard/[eventId]/find-date/page.tsx` |
| `/dashboard/[eventId]/galleries` | `apps/web/app/dashboard/[eventId]/galleries/page.tsx` |
| `/dashboard/[eventId]/guests` | `apps/web/app/dashboard/[eventId]/guests/page.tsx` |
| `/dashboard/[eventId]/guests/[guestId]` | `apps/web/app/dashboard/[eventId]/guests/[guestId]/page.tsx` |
| `/dashboard/[eventId]/guests/checkin` | `apps/web/app/dashboard/[eventId]/guests/checkin/page.tsx` |
| `/dashboard/[eventId]/guests/claims` | `apps/web/app/dashboard/[eventId]/guests/claims/page.tsx` |
| `/dashboard/[eventId]/guests/import` | `apps/web/app/dashboard/[eventId]/guests/import/page.tsx` |
| `/dashboard/[eventId]/guests/invite` | `apps/web/app/dashboard/[eventId]/guests/invite/page.tsx` |
| `/dashboard/[eventId]/guests/new` | `apps/web/app/dashboard/[eventId]/guests/new/page.tsx` |
| `/dashboard/[eventId]/guests/send` | `apps/web/app/dashboard/[eventId]/guests/send/page.tsx` |
| `/dashboard/[eventId]/guests/souvenirs` | `apps/web/app/dashboard/[eventId]/guests/souvenirs/page.tsx` |
| `/dashboard/[eventId]/guests/tea-ceremony` | `apps/web/app/dashboard/[eventId]/guests/tea-ceremony/page.tsx` |
| `/dashboard/[eventId]/hosts` | `apps/web/app/dashboard/[eventId]/hosts/page.tsx` |
| `/dashboard/[eventId]/invitation` | `apps/web/app/dashboard/[eventId]/invitation/page.tsx` |
| `/dashboard/[eventId]/invitation/print` | `apps/web/app/dashboard/[eventId]/invitation/print/page.tsx` |
| `/dashboard/[eventId]/launch` | `apps/web/app/dashboard/[eventId]/launch/page.tsx` |
| `/dashboard/[eventId]/live` | `apps/web/app/dashboard/[eventId]/live/page.tsx` |
| `/dashboard/[eventId]/manpower` | `apps/web/app/dashboard/[eventId]/manpower/page.tsx` |
| `/dashboard/[eventId]/memories` | `apps/web/app/dashboard/[eventId]/memories/page.tsx` |
| `/dashboard/[eventId]/memories/countdown` | `apps/web/app/dashboard/[eventId]/memories/countdown/page.tsx` |
| `/dashboard/[eventId]/memories/download-all` | `apps/web/app/dashboard/[eventId]/memories/download-all/page.tsx` |
| `/dashboard/[eventId]/memories/thank-you` | `apps/web/app/dashboard/[eventId]/memories/thank-you/page.tsx` |
| `/dashboard/[eventId]/messages` | `apps/web/app/dashboard/[eventId]/messages/page.tsx` |
| `/dashboard/[eventId]/messages/[threadId]` | `apps/web/app/dashboard/[eventId]/messages/[threadId]/page.tsx` |
| `/dashboard/[eventId]/monogram` | `apps/web/app/dashboard/[eventId]/monogram/page.tsx` |
| `/dashboard/[eventId]/nikah` | `apps/web/app/dashboard/[eventId]/nikah/page.tsx` |
| `/dashboard/[eventId]/orders` | `apps/web/app/dashboard/[eventId]/orders/page.tsx` |
| `/dashboard/[eventId]/orders/[orderId]` | `apps/web/app/dashboard/[eventId]/orders/[orderId]/page.tsx` |
| `/dashboard/[eventId]/pabuya` | `apps/web/app/dashboard/[eventId]/pabuya/page.tsx` |
| `/dashboard/[eventId]/paperwork` | `apps/web/app/dashboard/[eventId]/paperwork/page.tsx` |
| `/dashboard/[eventId]/people` | `apps/web/app/dashboard/[eventId]/people/page.tsx` |
| `/dashboard/[eventId]/prints` | `apps/web/app/dashboard/[eventId]/prints/page.tsx` |
| `/dashboard/[eventId]/refer` | `apps/web/app/dashboard/[eventId]/refer/page.tsx` |
| `/dashboard/[eventId]/schedule` | `apps/web/app/dashboard/[eventId]/schedule/page.tsx` |
| `/dashboard/[eventId]/seating` | `apps/web/app/dashboard/[eventId]/seating/page.tsx` |
| `/dashboard/[eventId]/seating/chart` | `apps/web/app/dashboard/[eventId]/seating/chart/page.tsx` |
| `/dashboard/[eventId]/seating/walkthrough` | `apps/web/app/dashboard/[eventId]/seating/walkthrough/page.tsx` |
| `/dashboard/[eventId]/sponsors` | `apps/web/app/dashboard/[eventId]/sponsors/page.tsx` |
| `/dashboard/[eventId]/story` | `apps/web/app/dashboard/[eventId]/story/page.tsx` |
| `/dashboard/[eventId]/studio/about/[addon]` | `apps/web/app/dashboard/[eventId]/studio/about/[addon]/page.tsx` |
| `/dashboard/[eventId]/studio/guest-columns` | `apps/web/app/dashboard/[eventId]/studio/guest-columns/page.tsx` |
| `/dashboard/[eventId]/studio/indoor-blueprint` | `apps/web/app/dashboard/[eventId]/studio/indoor-blueprint/page.tsx` |
| `/dashboard/[eventId]/studio/live-studio-control` | `apps/web/app/dashboard/[eventId]/studio/live-studio-control/page.tsx` |
| `/dashboard/[eventId]/studio/live-studio-control/setup` | `apps/web/app/dashboard/[eventId]/studio/live-studio-control/setup/page.tsx` |
| `/dashboard/[eventId]/studio/mood-board` | `apps/web/app/dashboard/[eventId]/studio/mood-board/page.tsx` |
| `/dashboard/[eventId]/studio/pakanta` | `apps/web/app/dashboard/[eventId]/studio/pakanta/page.tsx` |
| `/dashboard/[eventId]/studio/panood` | `apps/web/app/dashboard/[eventId]/studio/panood/page.tsx` |
| `/dashboard/[eventId]/studio/panood/broadcast` | `apps/web/app/dashboard/[eventId]/studio/panood/broadcast/page.tsx` |
| `/dashboard/[eventId]/studio/panood/cameras` | `apps/web/app/dashboard/[eventId]/studio/panood/cameras/page.tsx` |
| `/dashboard/[eventId]/studio/panood/cameras/print` | `apps/web/app/dashboard/[eventId]/studio/panood/cameras/print/page.tsx` |
| `/dashboard/[eventId]/studio/panood/setup` | `apps/web/app/dashboard/[eventId]/studio/panood/setup/page.tsx` |
| `/dashboard/[eventId]/studio/panood/setup/venue-check` | `apps/web/app/dashboard/[eventId]/studio/panood/setup/venue-check/page.tsx` |
| `/dashboard/[eventId]/studio/papic/crew` | `apps/web/app/dashboard/[eventId]/studio/papic/crew/page.tsx` |
| `/dashboard/[eventId]/studio/papic/crew/poster` | `apps/web/app/dashboard/[eventId]/studio/papic/crew/poster/page.tsx` |
| `/dashboard/[eventId]/studio/papic/moderation` | `apps/web/app/dashboard/[eventId]/studio/papic/moderation/page.tsx` |
| `/dashboard/[eventId]/studio/papic/recap` | `apps/web/app/dashboard/[eventId]/studio/papic/recap/page.tsx` |
| `/dashboard/[eventId]/studio/patiktok` | `apps/web/app/dashboard/[eventId]/studio/patiktok/page.tsx` |
| `/dashboard/[eventId]/studio/patiktok/[templateId]` | `apps/web/app/dashboard/[eventId]/studio/patiktok/[templateId]/page.tsx` |
| `/dashboard/[eventId]/studio/patiktok/booth` | `apps/web/app/dashboard/[eventId]/studio/patiktok/booth/page.tsx` |
| `/dashboard/[eventId]/studio/photo-delivery` | `apps/web/app/dashboard/[eventId]/studio/photo-delivery/page.tsx` |
| `/dashboard/[eventId]/studio/playlist` | `apps/web/app/dashboard/[eventId]/studio/playlist/page.tsx` |
| `/dashboard/[eventId]/studio/save-the-date` | `apps/web/app/dashboard/[eventId]/studio/save-the-date/page.tsx` |
| `/dashboard/[eventId]/studio/save-the-date/stamp` | `apps/web/app/dashboard/[eventId]/studio/save-the-date/stamp/page.tsx` |
| `/dashboard/[eventId]/studio/website-pro` | `apps/web/app/dashboard/[eventId]/studio/website-pro/page.tsx` |
| `/dashboard/[eventId]/vendors` | `apps/web/app/dashboard/[eventId]/vendors/page.tsx` |
| `/dashboard/[eventId]/vendors/[vendorId]` | `apps/web/app/dashboard/[eventId]/vendors/[vendorId]/page.tsx` |
| `/dashboard/[eventId]/vendors/[vendorId]/review` | `apps/web/app/dashboard/[eventId]/vendors/[vendorId]/review/page.tsx` |
| `/dashboard/[eventId]/vendors/[vendorId]/workspace` | `apps/web/app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx` |
| `/dashboard/[eventId]/vendors/categories` | `apps/web/app/dashboard/[eventId]/vendors/categories/page.tsx` |
| `/dashboard/[eventId]/vendors/packages/[bookingId]` | `apps/web/app/dashboard/[eventId]/vendors/packages/[bookingId]/page.tsx` |
| `/dashboard/[eventId]/website/editor` | `apps/web/app/dashboard/[eventId]/website/editor/page.tsx` |
| `/dashboard/[eventId]/website/hero-photo` | `apps/web/app/dashboard/[eventId]/website/hero-photo/page.tsx` |
| `/dashboard/[eventId]/website/living-hero` | `apps/web/app/dashboard/[eventId]/website/living-hero/page.tsx` |
| `/dashboard/[eventId]/website/our-photos` | `apps/web/app/dashboard/[eventId]/website/our-photos/page.tsx` |
| `/dashboard/[eventId]/website/our-story` | `apps/web/app/dashboard/[eventId]/website/our-story/page.tsx` |
| `/dashboard/[eventId]/website/photo-moments` | `apps/web/app/dashboard/[eventId]/website/photo-moments/page.tsx` |
| `/dashboard/[eventId]/website/privacy` | `apps/web/app/dashboard/[eventId]/website/privacy/page.tsx` |
| `/dashboard/[eventId]/website/site-chrome` | `apps/web/app/dashboard/[eventId]/website/site-chrome/page.tsx` |
| `/dashboard/[eventId]/website/stories` | `apps/web/app/dashboard/[eventId]/website/stories/page.tsx` |
| `/dashboard/[eventId]/website/widgets` | `apps/web/app/dashboard/[eventId]/website/widgets/page.tsx` |
| `/dashboard/billing` | `apps/web/app/dashboard/(account)/billing/page.tsx` |
| `/dashboard/create-event` | `apps/web/app/dashboard/(account)/create-event/page.tsx` |
| `/dashboard/creator` | `apps/web/app/dashboard/(account)/creator/page.tsx` |
| `/dashboard/life-flash` | `apps/web/app/dashboard/(account)/life-flash/page.tsx` |
| `/dashboard/notifications` | `apps/web/app/dashboard/(account)/notifications/page.tsx` |
| `/dashboard/people/[dependentId]` | `apps/web/app/dashboard/(account)/people/[dependentId]/page.tsx` |
| `/dashboard/profile` | `apps/web/app/dashboard/(account)/profile/page.tsx` |
| `/dashboard/samahan/[communityId]` | `apps/web/app/dashboard/(account)/samahan/[communityId]/page.tsx` |
| `/dashboard/samahan/new` | `apps/web/app/dashboard/(account)/samahan/new/page.tsx` |
| `/dashboard/search` | `apps/web/app/dashboard/(account)/search/page.tsx` |

### Guest Event Hub and shop pages (24)

| Address | Page file |
|---|---|
| `/[slug]` | `apps/web/app/[slug]/page.tsx` |
| `/[slug]/avatar` | `apps/web/app/[slug]/avatar/page.tsx` |
| `/[slug]/cached/[key]` | `apps/web/app/[slug]/cached/[key]/page.tsx` |
| `/[slug]/everyone` | `apps/web/app/[slug]/everyone/page.tsx` |
| `/[slug]/find-seat` | `apps/web/app/[slug]/find-seat/page.tsx` |
| `/[slug]/hub` | `apps/web/app/[slug]/hub/page.tsx` |
| `/[slug]/invite` | `apps/web/app/[slug]/invite/page.tsx` |
| `/[slug]/invite/enter` | `apps/web/app/[slug]/invite/enter/page.tsx` |
| `/[slug]/invite/reply` | `apps/web/app/[slug]/invite/reply/page.tsx` |
| `/[slug]/pabuya` | `apps/web/app/[slug]/pabuya/page.tsx` |
| `/[slug]/print` | `apps/web/app/[slug]/print/page.tsx` |
| `/[slug]/recap` | `apps/web/app/[slug]/recap/page.tsx` |
| `/[slug]/request` | `apps/web/app/[slug]/request/page.tsx` |
| `/[slug]/seat` | `apps/web/app/[slug]/seat/page.tsx` |
| `/[slug]/venue` | `apps/web/app/[slug]/venue/page.tsx` |
| `/[slug]/welcome` | `apps/web/app/[slug]/welcome/page.tsx` |
| `/u/[userSlug]` | `apps/web/app/u/[userSlug]/page.tsx` |
| `/u/[userSlug]/c/[chapterId]` | `apps/web/app/u/[userSlug]/c/[chapterId]/page.tsx` |
| `/v/[slug]` | `apps/web/app/v/[slug]/page.tsx` |
| `/v/[slug]/booth` | `apps/web/app/v/[slug]/booth/page.tsx` |
| `/v/[slug]/cached` | `apps/web/app/v/[slug]/cached/page.tsx` |
| `/v/[slug]/dates` | `apps/web/app/v/[slug]/dates/page.tsx` |
| `/v/[slug]/guest-review` | `apps/web/app/v/[slug]/guest-review/page.tsx` |
| `/v/[slug]/story/[eventSlug]` | `apps/web/app/v/[slug]/story/[eventSlug]/page.tsx` |

### Public and everything else (116)

| Address | Page file |
|---|---|
| `/` | `apps/web/app/(hub)/page.tsx` |
| `/3d_plan/demo/[token]` | `apps/web/app/3d_plan/demo/[token]/page.tsx` |
| `/about` | `apps/web/app/(shell)/about/page.tsx` |
| `/acceptable-use` | `apps/web/app/(shell)/acceptable-use/page.tsx` |
| `/alaala` | `apps/web/app/(shell)/alaala/page.tsx` |
| `/articles` | `apps/web/app/(shell)/articles/(list)/page.tsx` |
| `/articles/[slug]` | `apps/web/app/(shell)/articles/[slug]/page.tsx` |
| `/articles/by/[name]` | `apps/web/app/(shell)/articles/by/[name]/page.tsx` |
| `/articles/shop/[slug]` | `apps/web/app/(shell)/articles/shop/[slug]/page.tsx` |
| `/articles/write` | `apps/web/app/(shell)/articles/write/page.tsx` |
| `/budget` | `apps/web/app/(shell)/budget/page.tsx` |
| `/claim/[token]` | `apps/web/app/claim/[token]/page.tsx` |
| `/claim/team/[inviteId]` | `apps/web/app/claim/team/[inviteId]/page.tsx` |
| `/cookies` | `apps/web/app/(shell)/cookies/page.tsx` |
| `/creators` | `apps/web/app/(shell)/creators/page.tsx` |
| `/demo-capture/[slug]` | `apps/web/app/demo-capture/[slug]/page.tsx` |
| `/download` | `apps/web/app/(shell)/download/page.tsx` |
| `/explore/compare` | `apps/web/app/(shell)/explore/compare/page.tsx` |
| `/features` | `apps/web/app/(shell)/features/(hub)/page.tsx` |
| `/features/[slug]` | `apps/web/app/(shell)/features/[slug]/page.tsx` |
| `/for-coordinators` | `apps/web/app/(shell)/for-coordinators/page.tsx` |
| `/for-suppliers` | `apps/web/app/(shell)/for-suppliers/page.tsx` |
| `/forgot-password` | `apps/web/app/forgot-password/page.tsx` |
| `/guest-list` | `apps/web/app/(shell)/guest-list/page.tsx` |
| `/help` | `apps/web/app/(shell)/help/page.tsx` |
| `/help/[slug]` | `apps/web/app/help/[slug]/page.tsx` |
| `/help/guides/[key]` | `apps/web/app/(shell)/(help-pages)/help/guides/[key]/page.tsx` |
| `/help/topics` | `apps/web/app/(shell)/(help-list)/help/topics/page.tsx` |
| `/help/topics/[key]` | `apps/web/app/(shell)/(help-pages)/help/topics/[key]/page.tsx` |
| `/host/accept/[token]` | `apps/web/app/host/accept/[token]/page.tsx` |
| `/i/[slug]` | `apps/web/app/i/[slug]/page.tsx` |
| `/join/[eventId]` | `apps/web/app/join/[eventId]/page.tsx` |
| `/join/[eventId]/connect/confirm` | `apps/web/app/join/[eventId]/connect/confirm/page.tsx` |
| `/join/[eventId]/set-password` | `apps/web/app/join/[eventId]/set-password/page.tsx` |
| `/join/[eventId]/success` | `apps/web/app/join/[eventId]/success/page.tsx` |
| `/join/crew/[token]` | `apps/web/app/join/crew/[token]/page.tsx` |
| `/live` | `apps/web/app/live/page.tsx` |
| `/live/screen` | `apps/web/app/live/screen/page.tsx` |
| `/login` | `apps/web/app/login/page.tsx` |
| `/login/code` | `apps/web/app/login/code/page.tsx` |
| `/marketplace` | `apps/web/app/(shell)/marketplace/page.tsx` |
| `/mood-board` | `apps/web/app/(shell)/mood-board/page.tsx` |
| `/onboarding/[type]` | `apps/web/app/onboarding/[type]/page.tsx` |
| `/onboarding/simple` | `apps/web/app/onboarding/simple/page.tsx` |
| `/onboarding/wedding` | `apps/web/app/onboarding/wedding/page.tsx` |
| `/open-shop` | `apps/web/app/open-shop/page.tsx` |
| `/open-shop/invite` | `apps/web/app/open-shop/invite/page.tsx` |
| `/open-shop/logo` | `apps/web/app/open-shop/logo/page.tsx` |
| `/our-story` | `apps/web/app/(shell)/our-story/page.tsx` |
| `/pa3d` | `apps/web/app/(shell)/pa3d/page.tsx` |
| `/pa3d/try` | `apps/web/app/(shell)/pa3d/try/page.tsx` |
| `/pakanta` | `apps/web/app/(shell)/pakanta/page.tsx` |
| `/palogo` | `apps/web/app/(shell)/palogo/page.tsx` |
| `/panood` | `apps/web/app/(shell)/panood/page.tsx` |
| `/panood/cam/[token]` | `apps/web/app/panood/cam/[token]/page.tsx` |
| `/panood/control/[eventId]` | `apps/web/app/panood/control/[eventId]/page.tsx` |
| `/panood/demo/[token]` | `apps/web/app/panood/demo/[token]/page.tsx` |
| `/panood/program/[eventId]` | `apps/web/app/panood/program/[eventId]/page.tsx` |
| `/papic` | `apps/web/app/(shell)/papic/page.tsx` |
| `/papic/claim/[token]` | `apps/web/app/papic/claim/[token]/page.tsx` |
| `/papic/decorate` | `apps/web/app/papic/decorate/page.tsx` |
| `/papic/demo/[token]` | `apps/web/app/papic/demo/[token]/page.tsx` |
| `/papic/guest` | `apps/web/app/papic/guest/page.tsx` |
| `/papic/join/[token]` | `apps/web/app/papic/join/[token]/page.tsx` |
| `/papic/me/[token]` | `apps/web/app/papic/me/[token]/page.tsx` |
| `/papic/order/[token]` | `apps/web/app/papic/order/[token]/page.tsx` |
| `/papic/pool` | `apps/web/app/papic/pool/page.tsx` |
| `/papic/seat/[token]` | `apps/web/app/papic/seat/[token]/page.tsx` |
| `/papic/try` | `apps/web/app/(shell)/papic/try/page.tsx` |
| `/pawebsite` | `apps/web/app/(shell)/pawebsite/page.tsx` |
| `/pay/[reference]` | `apps/web/app/pay/[reference]/page.tsx` |
| `/pricing` | `apps/web/app/(shell)/pricing/page.tsx` |
| `/privacy` | `apps/web/app/(shell)/privacy/page.tsx` |
| `/privacy/google-access` | `apps/web/app/(shell)/privacy/google-access/page.tsx` |
| `/proposals/[publicId]` | `apps/web/app/proposals/[publicId]/page.tsx` |
| `/receipts/[receiptId]` | `apps/web/app/receipts/[receiptId]/page.tsx` |
| `/receipts/order/[orderId]` | `apps/web/app/receipts/order/[orderId]/page.tsx` |
| `/receipts/payment/[paymentId]` | `apps/web/app/receipts/payment/[paymentId]/page.tsx` |
| `/refunds` | `apps/web/app/(shell)/refunds/page.tsx` |
| `/reset-password` | `apps/web/app/reset-password/page.tsx` |
| `/samahan` | `apps/web/app/(shell)/samahan/page.tsx` |
| `/samahan/chat/[threadId]` | `apps/web/app/samahan/chat/[threadId]/page.tsx` |
| `/samahan/chat/new` | `apps/web/app/samahan/chat/new/page.tsx` |
| `/samahan/join/[token]` | `apps/web/app/samahan/join/[token]/page.tsx` |
| `/sample` | `apps/web/app/sample/page.tsx` |
| `/sample/[...rest]` | `apps/web/app/sample/[...rest]/page.tsx` |
| `/sample/hub/[guestKey]` | `apps/web/app/sample/hub/[guestKey]/page.tsx` |
| `/schedule` | `apps/web/app/(shell)/schedule/page.tsx` |
| `/seat-plan` | `apps/web/app/(shell)/seat-plan/page.tsx` |
| `/setnayan-ai` | `apps/web/app/(shell)/setnayan-ai/page.tsx` |
| `/signup` | `apps/web/app/signup/page.tsx` |
| `/signup/you` | `apps/web/app/signup/you/page.tsx` |
| `/site-editor/[eventId]` | `apps/web/app/site-editor/[eventId]/page.tsx` |
| `/site-editor/[eventId]/editorial` | `apps/web/app/site-editor/[eventId]/editorial/page.tsx` |
| `/site-editor/[eventId]/event` | `apps/web/app/site-editor/[eventId]/event/page.tsx` |
| `/site-editor/[eventId]/rsvp` | `apps/web/app/site-editor/[eventId]/rsvp/page.tsx` |
| `/start` | `apps/web/app/(shell)/start/page.tsx` |
| `/suppliers` | `apps/web/app/(shell)/suppliers/(index)/page.tsx` |
| `/suppliers/[event]/[category]` | `apps/web/app/(shell)/suppliers/[event]/[category]/page.tsx` |
| `/suppliers/[event]/[category]/[city]` | `apps/web/app/(shell)/suppliers/[event]/[category]/[city]/page.tsx` |
| `/terms` | `apps/web/app/(shell)/terms/page.tsx` |
| `/tl/about` | `apps/web/app/(shell)/tl/about/page.tsx` |
| `/tl/features` | `apps/web/app/(shell)/tl/features/(hub)/page.tsx` |
| `/tl/features/[slug]` | `apps/web/app/(shell)/tl/features/[slug]/page.tsx` |
| `/tour` | `apps/web/app/tour/page.tsx` |
| `/tour/budget` | `apps/web/app/tour/budget/page.tsx` |
| `/tour/gallery` | `apps/web/app/tour/gallery/page.tsx` |
| `/tour/seating` | `apps/web/app/tour/seating/page.tsx` |
| `/tour/vendors` | `apps/web/app/tour/vendors/page.tsx` |
| `/vendor-invite/[slug]` | `apps/web/app/vendor-invite/[slug]/page.tsx` |
| `/vendor/claim/[token]` | `apps/web/app/vendor/claim/[token]/page.tsx` |
| `/vendor/claim/[token]/finalize` | `apps/web/app/vendor/claim/[token]/finalize/page.tsx` |
| `/vendor/fit/[ref]` | `apps/web/app/vendor/fit/[ref]/page.tsx` |
| `/vendor/lock/[token]` | `apps/web/app/vendor/lock/[token]/page.tsx` |
| `/wall/[eventId]` | `apps/web/app/wall/[eventId]/page.tsx` |
| `/web-only` | `apps/web/app/(shell)/web-only/page.tsx` |

## Forwards (the address stays alive as a one-hop redirect)

Placeholders: `<eventId>`, `<slug>`, `<type>`, `<YYYY-MM-DD>`, `<anything>` stand for one path segment (`<anything>`: any depth).

| Old address | Forwards to | Status | Row lives in |
|---|---|---|---|
| `/<slug>/find-my-table` | `/<slug>/find-seat` | 308 | `lib/legacy-redirects.ts` |
| `/admin/account-deletions` | `/admin/work?view=account-deletions` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/addons` | `/admin/pricing` | 307 | `lib/legacy-redirects.ts` |
| `/admin/approvals` | `/admin/work?view=approvals` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/background-videos` | `/admin/studio?tab=background-videos` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/badges` | `/admin/offers?view=badges` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/booking-fees` | `/admin/payments?view=fees` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/brain` | `/admin/ugat?tab=brain` | 307 | `lib/legacy-redirects.ts` |
| `/admin/chat-flags` | `/admin/work?view=chat-flags` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/colours` | `/admin/switches?view=colours` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/completions` | `/admin/work?view=completions` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/compliance` | `/admin/business` | 307 | `lib/legacy-redirects.ts` |
| `/admin/compliance/data-sheet` | `/admin/business?view=data-sheet` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/connection-logs` | `/admin/app-performance?tab=connection-logs` | 307 | `lib/legacy-redirects.ts` |
| `/admin/corrections` | `/admin/work?view=corrections` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/data-privacy` | `/admin/business?view=privacy` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/demand` | `/admin/app-performance?tab=demand` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/demo-vendors` | `/admin/accounts?tab=demo-vendors` | 307 | `lib/legacy-redirects.ts` |
| `/admin/demo-vendors/inquiries` | `/admin/help?view=demo-inquiries` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/discount-codes` | `/admin/offers?view=discount-codes` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/disputes` | `/admin/work?view=disputes` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/editorial-review` | `/admin/work?view=editorial` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/email-delivery` | `/admin/switches?view=email` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/event-deletions` | `/admin/work?view=event-removals` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/event-types` | `/admin/categories?list=event-types` | 308 | `lib/legacy-redirects.ts` |
| `/admin/event-types/<type>/categories` | `/admin/categories?list=event-types&open=<type>` | 308 | `lib/legacy-redirects.ts` |
| `/admin/event-types/<type>/onboarding` | `/admin/categories?list=event-types&open=<type>` | 308 | `lib/legacy-redirects.ts` |
| `/admin/event-types/<type>/profile` | `/admin/categories?list=event-types&open=<type>` | 308 | `lib/legacy-redirects.ts` |
| `/admin/events` | `/admin/accounts?tab=events` | 307 | `lib/legacy-redirects.ts` |
| `/admin/force-majeure` | `/admin/work?view=force-majeure` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/founder-seats` | `/admin/offers?view=founder-seats` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/fraud` | `/admin/work?view=fraud` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/funnels` | `/admin/app-performance?tab=funnels` | 307 | `lib/legacy-redirects.ts` |
| `/admin/gifts` | `/admin/offers?view=gifts` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/growth` | `/admin/app-performance?tab=growth` | 307 | `lib/legacy-redirects.ts` |
| `/admin/hub-music` | `/admin/studio?tab=hub-music` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/insights` | `/admin/app-performance` | 307 | `lib/legacy-redirects.ts` |
| `/admin/integrations` | `/admin/business?view=integrations` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/integrity-watch` | `/admin/work?view=integrity` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/intelligence` | `/admin/app-performance?tab=intelligence` | 307 | `lib/legacy-redirects.ts` |
| `/admin/journal-spotlights` | `/admin/studio?tab=journal-spotlights` | 307 | `lib/legacy-redirects.ts` |
| `/admin/launch-offer` | `/admin/offers` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/live-studio-channels` | `/admin/switches?view=live-watch` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/marketing` | `/admin/studio` | 308 | `lib/legacy-redirects.ts` |
| `/admin/menus` | `/admin/ugat?tab=menus` | 307 | `lib/legacy-redirects.ts` |
| `/admin/moodboard-library` | `/admin/studio?tab=moodboard-library` | 307 | `lib/legacy-redirects.ts` |
| `/admin/more` | `/admin/work?view=all` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/notifications` | `/admin/switches?view=email` | 307 | `lib/legacy-redirects.ts` |
| `/admin/npc-readiness` | `/admin/business?view=privacy&tab=checklist` | 307 | `lib/legacy-redirects.ts` |
| `/admin/offline` | `/admin/app-performance?tab=offline` | 307 | `lib/legacy-redirects.ts` |
| `/admin/onboarding` | `/admin/ugat?tab=onboarding` | 307 | `lib/legacy-redirects.ts` |
| `/admin/operations-hiring` | `/admin/app-performance?tab=operations` | 307 | `lib/legacy-redirects.ts` |
| `/admin/pakanta` | `/admin/work?view=music-maker` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/papic-storage` | `/admin/app-performance?tab=papic-storage` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/patiktok` | `/admin/studio?tab=patiktok` | 307 | `lib/legacy-redirects.ts` |
| `/admin/pax-changes` | `/admin/work?view=pax-changes` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/payment-options` | `/admin/payments?view=payment-options` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/payments/supplier-refunds` | `/admin/payments?view=refunds` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/payouts` | `/admin/payments?view=payouts` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/price-bands` | `/admin/pricing?tab=price-bands` | 307 | `lib/legacy-redirects.ts` |
| `/admin/queues` | `/admin/work?view=all` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/real-stories` | `/admin/studio?tab=real-stories` | 307 | `lib/legacy-redirects.ts` |
| `/admin/recaps` | `/admin/studio?tab=recaps` | 307 | `lib/legacy-redirects.ts` |
| `/admin/receipts` | `/admin/money?view=receipts` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/referrals` | `/admin/offers?view=referrals` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/refinements` | `/admin/categories` | 308 | `lib/legacy-redirects.ts` |
| `/admin/repost-watch` | `/admin/work?view=repost` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/reveal-studio` | `/admin/studio?tab=reveal-studio` | 307 | `lib/legacy-redirects.ts` |
| `/admin/reviews` | `/admin/work?view=reviews` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/search-memory` | `/admin/ugat?tab=search` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/secrets` | `/admin/business?view=secrets` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/seo` | `/admin/app-performance?tab=seo` | 307 | `lib/legacy-redirects.ts` |
| `/admin/settings` | `/admin/business` | 307 | `lib/legacy-redirects.ts` |
| `/admin/settings/demo-mode` | `/admin/switches#demo-mode` | 307 | `lib/legacy-redirects.ts` |
| `/admin/settings/payment-methods` | `/admin/business?view=accounts` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/social-queue` | `/admin/studio?tab=social-queue` | 307 | `lib/legacy-redirects.ts` |
| `/admin/songs` | `/admin/studio?tab=songs` | 307 | `lib/legacy-redirects.ts` |
| `/admin/spotlight-awards` | `/admin/offers?view=badges` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/subscriptions` | `/admin/payments?view=subscriptions` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/taxonomy` | `/admin/categories` | 308 | `lib/legacy-redirects.ts` |
| `/admin/taxonomy/aliases` | `/admin/categories?show=words` | 308 | `lib/legacy-redirects.ts` |
| `/admin/user-reports` | `/admin/work?view=user-reports` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/users` | `/admin/accounts?tab=users` | 307 | `lib/legacy-redirects.ts` |
| `/admin/vendor-recommendations` | `/admin/vendor-partnerships?view=recommendations` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/vendors` | `/admin/accounts?tab=vendors` | 307 | `lib/legacy-redirects.ts` |
| `/admin/vendors/verification` | `/admin/verify` | 307 | `next.config.ts` |
| `/admin/venues` | `/admin/accounts?tab=venues` | 307 | `lib/legacy-redirects.ts` |
| `/admin/website` | `/admin/studio?tab=website` | 307 | `lib/legacy-redirects.ts` |
| `/admin/website-media` | `/admin/studio?tab=website-media` | 307 | `lib/admin/admin-pages.ts` |
| `/admin/wedding-traditions` | `/admin/categories?list=religions` | 308 | `lib/legacy-redirects.ts` |
| `/admin/wedding-types` | `/admin/categories?list=religions` | 308 | `lib/legacy-redirects.ts` |
| `/api/v1` | `/dashboard` | 308 | `lib/legacy-redirects.ts` |
| `/blog` | `/articles` | 308 | `lib/legacy-redirects.ts` |
| `/blog/<anything>` | `/articles` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/checklist` | `/dashboard/<eventId>/schedule?view=preparation&filter=todo` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/design` | `/dashboard/<eventId>?more=services` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/details/change` | `/dashboard/<eventId>/details/field/area` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/for-you` | `/dashboard/<eventId>/vendors` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/more` | `/dashboard/<eventId>` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/orders/new` | `/dashboard/<eventId>/studio/website-pro` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/plan3d` | `/dashboard/<eventId>/guests?gview=seats&seat=3d` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/progress` | `/dashboard/<eventId>` | 307 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/seating/lab` | `/dashboard/<eventId>/guests?gview=seats&seat=3d` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/studio` | `/dashboard/<eventId>?more=services` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/studio/animated-monogram` | `/dashboard/<eventId>/monogram` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/studio/editorial` | `/dashboard/<eventId>/launch` | 307 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/studio/editorial-pro` | `/dashboard/<eventId>/story` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/studio/event` | `/dashboard/<eventId>/launch` | 307 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/studio/landing-page` | `/dashboard/<eventId>/launch` | 307 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/studio/live-studio-roam` | `/dashboard/<eventId>/studio/live-studio-control` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/studio/live-studio-roam/<anything>` | `/dashboard/<eventId>/studio/live-studio-control/<anything>` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/studio/monogram-creator` | `/dashboard/<eventId>/monogram` | 307 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/studio/music-creator` | `/dashboard/<eventId>/studio/pakanta` | 307 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/studio/orders` | `/dashboard/<eventId>/orders` | 307 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/studio/papic` | `/dashboard/<eventId>/memories?papic=open#papic` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/studio/papic/crew/print` | `/dashboard/<eventId>/studio/papic/crew/poster` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/studio/rsvp` | `/dashboard/<eventId>/launch` | 307 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/studio/setnayan-ai` | `/dashboard/<eventId>/studio/website-pro?add=ai` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/studio/supplies-marketplace` | `/dashboard/<eventId>?more=services` | 307 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/studio/thank-you` | `/dashboard/<eventId>/memories/thank-you` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/suite` | `/dashboard/<eventId>?more=services` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/today` | `/dashboard/<eventId>` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/website` | `/dashboard/<eventId>/launch` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/website/colors` | `/dashboard/<eventId>/launch?open=colors` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/website/dress-code` | `/dashboard/<eventId>/studio/mood-board` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/website/editorial` | `/dashboard/<eventId>/story` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/website/launch` | `/dashboard/<eventId>/launch` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/website/special-message` | `/dashboard/<eventId>/launch?open=special-message` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/<eventId>/website/what-to-bring` | `/dashboard/<eventId>/launch?open=what-to-bring` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/api-keys` | `/dashboard` | 308 | `lib/legacy-redirects.ts` |
| `/dashboard/library` | `/dashboard?seg=memories` | 307 | `lib/legacy-redirects.ts` |
| `/dashboard/people` | `/dashboard?seg=people` | 307 | `lib/legacy-redirects.ts` |
| `/dashboard/samahan` | `/dashboard?seg=people&view=samahan` | 307 | `lib/legacy-redirects.ts` |
| `/dashboard/year` | `/dashboard?seg=events#worth-planning` | 308 | `lib/legacy-redirects.ts` |
| `/explore` | `/?discover=1` | 308 | `lib/legacy-redirects.ts` |
| `/explore/categories` | `/?discover=1` | 308 | `lib/legacy-redirects.ts` |
| `/features/real-stories` | `/?discover=1` | 308 | `lib/legacy-redirects.ts` |
| `/features/real-stories/<anything>` | `/?discover=1` | 308 | `lib/legacy-redirects.ts` |
| `/for-vendors` | `/for-suppliers` | 308 | `lib/legacy-redirects.ts` |
| `/help/how-to-prepare-bank-account-proof` | `/help/how-are-vendors-verified` | 308 | `lib/legacy-redirects.ts` |
| `/help/papic-pool-vs-papic-one` | `/help/papic-giving-a-camera-its-own-shots` | 308 | `lib/legacy-redirects.ts` |
| `/help/sign-up-as-vendor` | `/help/sign-up-as-supplier` | 308 | `lib/legacy-redirects.ts` |
| `/help/start-thread-with-vendor` | `/help/start-thread-with-supplier` | 308 | `lib/legacy-redirects.ts` |
| `/help/track-vendor` | `/help/track-supplier` | 308 | `lib/legacy-redirects.ts` |
| `/help/verified-filipino-wedding-vendors-no-commission` | `/help/verified-filipino-wedding-suppliers` | 308 | `lib/legacy-redirects.ts` |
| `/how-it-works` | `/features` | 308 | `lib/legacy-redirects.ts` |
| `/monogram` | `/palogo` | 308 | `lib/legacy-redirects.ts` |
| `/patiktok` | `/features` | 308 | `lib/legacy-redirects.ts` |
| `/pricing/plan` | `/pricing` | 308 | `lib/legacy-redirects.ts` |
| `/realstories` | `/?discover=1` | 308 | `lib/legacy-redirects.ts` |
| `/realstories/<anything>` | `/?discover=1` | 308 | `lib/legacy-redirects.ts` |
| `/sign-in` | `/login` | 308 | `lib/legacy-redirects.ts` |
| `/signin` | `/login` | 308 | `lib/legacy-redirects.ts` |
| `/storytellers` | `/creators` | 308 | `lib/legacy-redirects.ts` |
| `/tl/features/real-stories` | `/?discover=1` | 308 | `lib/legacy-redirects.ts` |
| `/tl/features/real-stories/<anything>` | `/?discover=1` | 308 | `lib/legacy-redirects.ts` |
| `/tl/how-it-works` | `/tl/features` | 308 | `lib/legacy-redirects.ts` |
| `/vendor-dashboard/bookings` | `/vendor-dashboard/customers?tab=bookings&seg=money#bookings` | 307 | `lib/legacy-redirects.ts` |
| `/vendor-dashboard/branches` | `/vendor-dashboard/profile#where` | 307 | `lib/legacy-redirects.ts` |
| `/vendor-dashboard/calendar` | `/vendor-dashboard/customers?tab=calendar#calendar` | 308 | `lib/legacy-redirects.ts` |
| `/vendor-dashboard/calendar/<YYYY-MM-DD>` | `/vendor-dashboard/customers?seg=dates&day=<YYYY-MM-DD>` | 307 | `lib/legacy-redirects.ts` |
| `/vendor-dashboard/demand` | `/vendor-dashboard/shop/business` | 307 | `lib/legacy-redirects.ts` |
| `/vendor-dashboard/earnings` | `/vendor-dashboard/customers?seg=money#payday` | 307 | `lib/legacy-redirects.ts` |
| `/vendor-dashboard/events` | `/vendor-dashboard/on-the-day` | 307 | `lib/legacy-redirects.ts` |
| `/vendor-dashboard/funnel` | `/vendor-dashboard/shop/business` | 308 | `lib/legacy-redirects.ts` |
| `/vendor-dashboard/help` | `/vendor-dashboard/settings?help=1` | 307 | `lib/legacy-redirects.ts` |
| `/vendor-dashboard/locked-qr` | `/vendor-dashboard/invite?mode=locked&ledger=1#issued` | 307 | `lib/legacy-redirects.ts` |
| `/vendor-dashboard/more` | `/vendor-dashboard/settings` | 307 | `lib/legacy-redirects.ts` |
| `/vendor-dashboard/payday` | `/vendor-dashboard/customers?tab=payday&seg=money#payday` | 308 | `lib/legacy-redirects.ts` |
| `/vendor-dashboard/payment-options` | `/vendor-dashboard/profile#pay` | 307 | `lib/legacy-redirects.ts` |
| `/vendor-dashboard/performance` | `/vendor-dashboard/shop/business` | 307 | `lib/legacy-redirects.ts` |
| `/vendor-dashboard/portfolio` | `/vendor-dashboard/collections` | 308 | `lib/legacy-redirects.ts` |
| `/vendor-dashboard/proposals` | `/vendor-dashboard/customers?tab=proposals#customer-tools` | 307 | `lib/legacy-redirects.ts` |
| `/vendor-dashboard/real-stories` | `/vendor-dashboard` | 308 | `lib/legacy-redirects.ts` |
| `/vendor-dashboard/recaps` | `/vendor-dashboard/shop/promote#share` | 307 | `lib/legacy-redirects.ts` |
| `/vendor-dashboard/reviews` | `/vendor-dashboard/website#reviews` | 308 | `lib/legacy-redirects.ts` |
| `/vendor-dashboard/tax-documents` | `/vendor-dashboard` | 308 | `lib/legacy-redirects.ts` |
| `/vendor-dashboard/team/roles` | `/vendor-dashboard/team?section=roles` | 307 | `lib/legacy-redirects.ts` |
| `/vendor-dashboard/team/roles/inquiries` | `/vendor-dashboard/team?section=inquiries` | 307 | `lib/legacy-redirects.ts` |
| `/vendor-dashboard/verify` | `/vendor-dashboard/profile#docs` | 307 | `lib/legacy-redirects.ts` |
| `/vendors` | `/for-suppliers` | 308 | `lib/legacy-redirects.ts` |
| `/waitlist` | `/start` | 308 | `lib/legacy-redirects.ts` |
| `/weddings` | `/?discover=1` | 308 | `lib/legacy-redirects.ts` |
| `/weddings/<slug>` | `/?discover=1` | 308 | `lib/legacy-redirects.ts` |
| `/why-setnayan` | `/features` | 308 | `lib/legacy-redirects.ts` |
