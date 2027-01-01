/**
 * WHO EDITS THE SHOP'S PAGE — the words and the one form field both sides use. The question itself is asked on the
 * server (`lib/shop-page-edit.server.ts`); a screen only says what that answer was.
 */

import { formatCount } from '@/lib/format-number';

/** The form field that says which shop the page was drawn for. It is compared, never written to. */
export const DRAWN_FOR_SHOP = 'drawn_for_shop';

export const SHOP_PAGE_NOT_YOURS = 'Your role doesn’t change the shop’s page. A Shop Manager or Marketing does this.';
export const SHOP_PAGE_ROLE_UNREAD = 'We couldn’t check your role just now. Nothing was changed. Please try again.';
export const SHOP_PAGE_OTHER_SHOP = 'This page is from another shop than the one you are in now. Nothing was changed. Reload, then save again.';

/** Said where a new card would be made, to somebody who changes cards and doesn't make them. */
export const NEW_CARDS_ARE_MADE_BY = 'The shop’s owner or a Shop Manager makes a new card. Ask them, then you can work on its words and photos.';
/** The same place when the role could not be read. */
export const NEW_CARD_ROLE_NOT_READ = 'We couldn’t check your role just now. Reload in a moment to make a new card.';
/** Said to somebody who adds and moves photos and deletes none. */
export const PHOTOS_ARE_DELETED_BY = 'The shop’s owner or a Shop Manager deletes photos. Ask them.';
/** A list that left out photos, from somebody who deletes none. */
export const PHOTOS_LEFT_OUT_STAY = 'The photos you left out are still there. A Shop Manager can delete them.';
/** A list that still held a photo somebody else took away while the page was open. */
export const photosGoneMeanwhile = (n: number): string =>
  n === 1 ? 'A photo was deleted meanwhile, so it isn’t on your page any more.' : `${formatCount(n)} photos were deleted meanwhile, so they aren’t on your page any more.`;
/** Under a host's or a guest's review, for whoever doesn't answer it. */
export const REVIEWS_ARE_ANSWERED_BY = 'The shop’s owner or a Shop Manager answers this review.';
export const REPLY_NOT_POSTED = 'Your reply wasn’t posted. Try again, or ask the shop’s owner to answer.';
/** Said where a locked detail is asked about, to somebody who doesn't ask for the shop. */
export const CORRECTIONS_ARE_ASKED_BY = 'The shop’s owner or a Shop Manager asks us to correct a detail.';
/** On Your details, in place of a part somebody's role doesn't change. */
export const REACH_IS_SET_BY = 'The shop’s owner or a Shop Manager sets how far you travel.';
export const BRANCHES_ARE_CHANGED_BY = 'The shop’s owner or a Shop Manager changes the branches.';
export const MATCHES_ARE_SET_BY = 'The shop’s owner or a Shop Manager sets the venues and ceremonies you match.';
export const SWITCHES_ARE_SET_BY = 'The shop’s owner or a Shop Manager sets where else the shop shows up.';
export const PAY_IS_SET_BY = 'The shop’s owner or a Shop Manager sets how clients pay you.';
/** Said under one detail, to everybody but the owner — the words the save itself answers with (`lib/active-shop.ts`). */
export const OWNER_ONLY_DETAIL = 'Only the shop’s owner can change this.';
/** Said on the Shop face, in place of the pens for the name, the logo and the details. */
export const DETAILS_ARE_THE_OWNERS = 'Only the shop’s owner can change the name, the logo and the details.';

/** Travel distances, venue fit, the kind of venue and same-day jobs: said to whoever doesn't set them. */
export const SHOP_WORK_IS_SET_BY = 'The shop’s owner or a Shop Manager sets this. Nothing was changed.';

/** What this login may do on the shop's page. A page that wasn't handed one draws the owner's view. */
export type ShopPageSeat = {
  /** The cover, About, the page's look and the Portfolio's order and videos. */
  page: boolean;
  /** The owner or a Shop Manager. */
  manages: boolean;
  owned: boolean;
  /** Why not, when `page` is false. */
  why: string | null;
};
export const OWNERS_SEAT: ShopPageSeat = { page: true, manages: true, owned: true, why: null };
