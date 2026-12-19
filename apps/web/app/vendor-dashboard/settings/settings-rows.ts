/**
 * Settings › Help — pure data (simpler supplier dashboard step 6; prototype SCREENS.help).
 *
 * ✂ MORE TOOLS LEFT SETTINGS (19 Dec 2026 — the six-tile audit: Settings keeps settings; its ~12 real tools belong in
 * the Toolkit). The list is `toolkitShopTools` in `shop/shop-tool-shelves.ts` now, drawn on the Toolkit front as "Shop
 * tools". Held by `app/vendor-dashboard/settings/settings-is-one-list.test.ts`.
 */
import { FEE_SCOPE } from '@/lib/booking-fee-who-words';

export const SETTINGS_HELP_HREF = '/vendor-dashboard/help';

/** Help — five doors, each to a page that exists. */
export const SUPPLIER_HELP_ROWS: readonly { key: string; title: string; line: string; href: string }[] = [
  {
    key: 'fees',
    title: 'How fees work',
    line: `A fee on bookings, ${FEE_SCOPE} · locked until settled`,
    href: '/help/what-do-suppliers-pay-setnayan',
  },
  {
    key: 'booking',
    title: 'How booking works',
    line: 'They ask · you agree · the fee · they are told',
    // H1 (2026-11-14): opens the answer itself (lib/help/supplier-1.ts slug 'how-booking-works'), not the /help index.
    href: '/help/how-booking-works',
  },
  {
    key: 'paid',
    title: 'Getting paid',
    line: 'Couples pay you directly — bank, GCash or QR',
    href: '/vendor-dashboard/profile#pay',
  },
  {
    key: 'report',
    title: 'Report a problem',
    line: 'A couple · a booking · a stolen photo',
    href: '/vendor-dashboard/disputes',
  },
  {
    key: 'talk',
    title: 'Talk to Setnayan',
    line: 'Send us a message — we answer within a business day',
    href: '/help?for=shop#contact',
  },
];
