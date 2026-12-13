import type { PanelModules } from '@/app/_components/panels/panel-modules';
import type { SupplierPanelKey } from '@/lib/supplier-panels';

/**
 * 🗂 THE SHIPPED PAGE BEHIND EACH SUPPLIER PANEL OPENED BY QUERY — a static import map, so every panel is the page's own
 * module (never a copy) and the bundler knows each one. One row per `SUPPLIER_PANELS` key opened by query; the
 * `address` rows keep their intercept folders under `@rise`. No page here has a layout of its own. A `loading.tsx` that
 * only borrows an outer boundary (`export { default } from '../../loading'`, Today's Ghost — Shop › Badges, Promote and
 * Toolkit until their own Ghosts come) is not the page's skeleton and does not ride into its panel.
 * 🔒 app/vendor-dashboard/@rise/every-panel-is-the-shipped-page.test.ts
 */
export const SUPPLIER_PANEL_PAGES: Partial<Record<SupplierPanelKey, PanelModules>> = {
  'notifications': { page: () => import('@/app/vendor-dashboard/notifications/page'), loading: () => import('@/app/vendor-dashboard/notifications/loading') },
  'booking-fees': { page: () => import('@/app/vendor-dashboard/booking-fees/page'), loading: () => import('@/app/vendor-dashboard/booking-fees/loading') },
  'booking-fees/[orderId]': { page: () => import('@/app/vendor-dashboard/booking-fees/[orderId]/page'), loading: () => import('@/app/vendor-dashboard/booking-fees/[orderId]/loading') },
  'contracts/new': { page: () => import('@/app/vendor-dashboard/contracts/new/page'), loading: () => import('@/app/vendor-dashboard/contracts/new/loading') },
  'contracts/[contractId]': { page: () => import('@/app/vendor-dashboard/contracts/[contractId]/page'), loading: () => import('@/app/vendor-dashboard/contracts/[contractId]/loading') },
  'disputes': { page: () => import('@/app/vendor-dashboard/disputes/page') },
  'attributes': { page: () => import('@/app/vendor-dashboard/attributes/page'), loading: () => import('@/app/vendor-dashboard/attributes/loading') },
  'shop/business': { page: () => import('@/app/vendor-dashboard/shop/business/page'), loading: () => import('@/app/vendor-dashboard/shop/business/loading') },
  'shop/promote': { page: () => import('@/app/vendor-dashboard/shop/promote/page') },
  'shop/store': { page: () => import('@/app/vendor-dashboard/shop/store/page') },
  'shop/store/[shelf]': { page: () => import('@/app/vendor-dashboard/shop/store/[shelf]/page') },
  'shop/store/[shelf]/[item]': { page: () => import('@/app/vendor-dashboard/shop/store/[shelf]/[item]/page') },
  'shop/badges': { page: () => import('@/app/vendor-dashboard/shop/badges/page') },
  'shop/qrs/[code]': { page: () => import('@/app/vendor-dashboard/shop/qrs/[code]/page'), loading: () => import('@/app/vendor-dashboard/shop/qrs/[code]/loading') },
  'deep-search': { page: () => import('@/app/vendor-dashboard/deep-search/page'), loading: () => import('@/app/vendor-dashboard/deep-search/loading') },
  'spaces': { page: () => import('@/app/vendor-dashboard/spaces/page'), loading: () => import('@/app/vendor-dashboard/spaces/loading') },
  'partnerships': { page: () => import('@/app/vendor-dashboard/partnerships/page'), loading: () => import('@/app/vendor-dashboard/partnerships/loading') },
  'recommendations': { page: () => import('@/app/vendor-dashboard/recommendations/page') },
  'repertoire': { page: () => import('@/app/vendor-dashboard/repertoire/page'), loading: () => import('@/app/vendor-dashboard/repertoire/loading') },
  'activities': { page: () => import('@/app/vendor-dashboard/activities/page'), loading: () => import('@/app/vendor-dashboard/activities/loading') },
  'lines': { page: () => import('@/app/vendor-dashboard/lines/page'), loading: () => import('@/app/vendor-dashboard/lines/loading') },
  'collections/albums': { page: () => import('@/app/vendor-dashboard/collections/albums/page'), loading: () => import('@/app/vendor-dashboard/collections/albums/loading') },
  'moodboard-library': { page: () => import('@/app/vendor-dashboard/moodboard-library/page'), loading: () => import('@/app/vendor-dashboard/moodboard-library/loading') },
};
