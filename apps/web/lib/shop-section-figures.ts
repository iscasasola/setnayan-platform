/**
 * 📌 SHOP'S FIGURES — the three on each section's pinned row (supplier dashboard v13, APPROVED 2026-10-29; prototype
 * `tiles(...)` per section). Pure: every number is read by the page that draws it, from a store that already exists;
 * this only words them.
 *
 *   Details    verified · documents in · steps done (Today's six)    (`profile/details-data.ts`, `shopSetupView`)
 *   Page       opened your page · 30 d · reviews · rating             (`website/page-data.ts`)
 *   Gallery    photos · videos · credits left                         (`collections/collections-data.ts`, the shop wallet)
 *   Promote    gift credits                                           (`shop_gift_stock_status`, the Your gifts section's own read)
 *   Analytics  opened your page · asked · booked, last 30 d vs before (`lib/vendor-funnel.ts`, the funnel's own counts)
 *   (Services is `lib/shop-services-summary.ts`.)
 *
 * The prototype's "seen in Find" has no store yet (Find records no impressions), so Page leads with "opened your page"
 * instead of inventing it. HONEST: a figure that could not be read is `value: null` — drawn "—", never 0
 * (`reads-are-honest.test.ts`). 🔒 lib/shop-section-figures.test.ts
 */
import { formatCount } from '@/lib/format-number';
import type { PinFigure } from '@/lib/pin-figure';
import { SHOP_OPENED_WORD } from '@/lib/shop-count-window';

const n = (v: number) => formatCount(v);
const plural = (v: number | null, one: string, many: string) => (v === 1 ? one : many);

/**
 * 🔢 `done` / `of` are the ONE "N of 6" — Today's "Get your shop live" steps (`shopSetupView`, walk W1-B10), so this
 * row and Today can never count two different sixes. `done: null` = that count could not be read ("—"). `steps:
 * false` = a verified shop, which Today no longer counts either — the figure is left off rather than kept as a second
 * count. `docsIn: null` = the papers could not be read ("—"). `papers: false` = the reader isn't the owner: the papers aren't theirs to read, so no figure. 📏 The two long words carry a `short` one: at 375 px the row uses them before it would slide (W1-B11).
 */
export function detailsFigures(f: { verified: boolean; docsIn: number | null; docsTotal: number; done: number | null; of: number | null; steps?: boolean; papers?: boolean }): PinFigure[] {
  const out: PinFigure[] = [
    { key: 'verified', value: f.verified ? '✓' : 'Not yet', word: 'verified', hot: !f.verified, href: '/vendor-dashboard/profile#docs' },
    { key: 'docs', value: f.docsIn === null ? null : `${n(f.docsIn)}/${n(f.docsTotal)}`, word: 'documents in', short: 'papers', hot: f.docsIn !== null && f.docsIn < f.docsTotal, href: '/vendor-dashboard/profile#docs' },
  ].filter((x) => x.key !== 'docs' || f.papers !== false);
  if (f.steps === false) return out;
  // The six is the READ's (`shopSetupView`), never a typed 6 — an unread checklist shows "—" (audit of #7898).
  const counted = f.done !== null && f.of !== null;
  out.push({ key: 'done', value: counted ? `${n(f.done!)}/${n(f.of!)}` : null, word: 'steps done', short: 'done', hot: counted && f.done! < f.of!, href: '/vendor-dashboard/profile' });
  return out;
}

/**
 * `reviewCount` + `rating` are the shop's ONE star rating (the trusted reviews, `lib/shop-rating.ts`); `reviews` is how
 * many reviews it HAS, couples' and guests' (`readShopReviewTotals`, walkthrough 29 Nov item 2) — the figure said
 * "0 reviews" over three because it counted only the trusted ones. Unread → "—".
 */
export function pageFigures(f: { views30: number | null; reviewCount: number | null; rating: number | null; reviews: { hosts: number; guests: number } | null }): PinFigure[] {
  const rated = f.reviewCount !== null && f.reviewCount > 0 && f.rating !== null;
  const had = f.reviews === null ? null : f.reviews.hosts + f.reviews.guests;
  return [
    { key: 'opened', value: f.views30 === null ? null : n(f.views30), word: SHOP_OPENED_WORD, short: 'opened', href: '/vendor-dashboard/shop/business' },
    { key: 'reviews', value: had === null ? null : n(had), word: plural(had, 'review', 'reviews'), href: '/vendor-dashboard/website#reviews' },
    // A shop with no reviews has no rating — said as "new", never a 0 ★ that reads like a bad score.
    { key: 'rating', value: f.reviewCount === null ? null : rated ? (f.rating as number).toFixed(1) : 'New', word: '★ rating', short: '★', href: '/vendor-dashboard/website#reviews' },
  ];
}

export function galleryFigures(f: { photos: number; videos: number; credits: number | null }): PinFigure[] {
  return [
    { key: 'photos', value: n(f.photos), word: plural(f.photos, 'photo', 'photos'), href: '/vendor-dashboard/collections#gallery-media' },
    { key: 'videos', value: n(f.videos), word: plural(f.videos, 'video', 'videos'), href: '/vendor-dashboard/collections#gallery-media' },
    { key: 'credits', value: f.credits === null ? null : n(f.credits), word: 'credits left', short: 'credits', href: '/vendor-dashboard/collections#gallery-media' },
  ];
}

/**
 * 📣 PROMOTE (owner 2026-11-05) — the gift stock, the ONE count Promote has: its QR codes are not counted (nothing records
 * a scan per code yet), so the row carries one figure, not three invented ones. It is `stock.papic.balance` from the SAME read
 * the Your gifts section draws (`loadShopGiftsSection`), so the row and the section can never disagree; unread → "—".
 */
export function promoteFigures(f: { giftCredits: number | null }): PinFigure[] {
  return [
    {
      key: 'gifts',
      value: f.giftCredits === null ? null : n(f.giftCredits),
      word: plural(f.giftCredits, 'gift credit', 'gift credits'),
      short: 'gifts',
      href: '/vendor-dashboard/shop/promote#gifts',
    },
  ];
}

export type FunnelCounts = { views: number; inquiries: number; booked: number };

/** "+3" / "−2" / "same" against the 30 days before — null when either window is unread (never a fake change). */
export function changeWord(now: number | null, before: number | null): string | null {
  if (now === null || before === null) return null;
  const d = now - before;
  return d === 0 ? 'same' : d > 0 ? `+${n(d)}` : `−${n(-d)}`;
}

export function analyticsFigures(now: FunnelCounts | null, before: FunnelCounts | null): PinFigure[] {
  const at = '/vendor-dashboard/shop/business';
  const fig = (key: keyof FunnelCounts, word: string, short: string): PinFigure => {
    const v = now ? now[key] : null;
    const ch = changeWord(v, before ? before[key] : null);
    return { key, value: v === null ? null : n(v), ...(v === null ? {} : { count: v }), word, ...(ch ? { change: ch } : {}), short, href: at };
  };
  return [fig('views', 'opened', 'opened'), fig('inquiries', 'asked', 'asked'), fig('booked', 'booked', 'booked')];
}
