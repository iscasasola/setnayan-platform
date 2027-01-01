/**
 * WHO EDITS THE SHOP'S PAGE — the words and the one form field both sides use. The question itself is asked on the
 * server (`lib/shop-page-edit.server.ts`); a screen only says what that answer was.
 */

/** The form field that says which shop the page was drawn for. It is compared, never written to. */
export const DRAWN_FOR_SHOP = 'drawn_for_shop';

export const SHOP_PAGE_NOT_YOURS = 'Your role doesn’t change the shop’s page. A Shop Manager or Marketing does this.';
export const SHOP_PAGE_ROLE_UNREAD = 'We couldn’t check your role just now. Nothing was changed. Please try again.';
export const SHOP_PAGE_OTHER_SHOP = 'This page is from another shop than the one you are in now. Nothing was changed. Reload, then save again.';

/** Said where a new card would be made, to somebody who changes cards and doesn't make them. */
export const NEW_CARDS_ARE_MADE_BY = 'The shop’s owner or a Shop Manager makes a new card. Ask them, then you can work on its words and photos.';
/** The same place when the role could not be read. */
export const NEW_CARD_ROLE_NOT_READ = 'We couldn’t check your role just now. Reload in a moment to make a new card.';
/** Said where the page's photos are added, to everybody but the owner. */
export const PHOTOS_ARE_ADDED_BY = 'The shop’s owner adds and removes the photos on your page. Ask them for a new one.';
/** Said under one detail, to everybody but the owner — the words the save itself answers with (`lib/active-shop.ts`). */
/** Under a host's review, and under a guest's, for whoever doesn't answer it. */
export const REVIEWS_ARE_ANSWERED_BY = 'Only the shop’s owner can answer this review.';
export const GUEST_REVIEWS_ARE_ANSWERED_BY = 'The shop’s owner or a Shop Manager answers this review.';
export const OWNER_ONLY_DETAIL = 'Only the shop’s owner can change this.';
/** Said on the Shop face, in place of the pens for the name, the logo and the details. */
export const DETAILS_ARE_THE_OWNERS = 'Only the shop’s owner can change the name, the logo and the details.';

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
