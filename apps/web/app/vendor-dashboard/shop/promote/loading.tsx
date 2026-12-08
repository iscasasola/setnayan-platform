/**
 * /vendor-dashboard/shop/promote — keeps the loading it had before the Shop tab got its own face Ghost (Phase 8 · Supplier 1,
 * 8 Dec 2026). A `loading.tsx` covers every page below its folder, so without this file a tap here would draw the Shop
 * face, then jump. This page's own Ghost comes with the batch that moves it onto its layout; until then it waits on the
 * supplier dashboard's boundary exactly as it did. 🔒 app/vendor-dashboard/shop/the-shop-tab-waits-on-its-own-ghost.test.ts
 */
export { default } from '../../loading';
