/**
 * service-card-view-model.ts — ONE row → the card a couple actually sees.
 *
 * ── WHY IT LEFT `app/v/[slug]/page.tsx` (owner, 2026-09-08) ────────────────
 * *"there is already a template of how a service card looks like. all we want
 * is for that to show instead of this."* The template is real and it shipped
 * long ago — it was simply unreachable. `toServiceCard` sat 3,300 lines into
 * the public profile page, so the ONLY surface that could draw a couple's card
 * was the couple's own page. The vendor looking at their own shop got a grey
 * wrench glyph and a line of text.
 *
 * Moved verbatim. It depends on no local helper in that file — every call it
 * makes (`displayServiceLabel`, `formatPhp`, `pickBestDiscount`,
 * `cardRecordHasSomethingToSay`) already came from a lib — so this is a move,
 * not a rewrite, and the public profile keeps calling the same function.
 *
 * 🔑 THE ALTERNATIVE WAS A SECOND BUILDER FOR THE VENDOR SIDE, and it would
 * have been wrong within a week. A card is a promise about what a couple sees;
 * two implementations of "from ₱X", of which discount wins, of what counts as
 * included, agree the day they are written and drift at the first pricing
 * change — and the vendor would be the last to know, because their copy would
 * keep looking right to them.
 *
 * Pure: no React, no I/O. Server components on both sides import it.
 */

import type { AlbumView } from '@/lib/card-portfolio-albums';
import type { CardRecordRating } from '@/app/_components/card-record-section';
import { cardRecordHasSomethingToSay, type CompiledCardRecord } from '@/lib/service-card-record';
import { displayServiceLabel } from '@/lib/vendors';
import { formatPhpRounded } from '@/lib/php';
import {
  pickBestDiscount,
  type VendorServiceInclusion,
} from '@/lib/vendor-service-public';
import type { VendorServiceRow, VendorServiceDiscount } from '@/lib/vendor-services';
import { perUnitPriceLine } from '@/lib/per-unit-price';
import { formatCount } from '@/lib/format-number';

/** Max inclusions listed before we collapse the rest into "+N more included". */
const SERVICE_CARD_INCLUSION_LIMIT = 3;

/** Resolved showcase display URLs for one card (photos ≤5 + optional clip). */
export type ServiceShowcaseMedia = {
  photos: string[];
  videoUrl: string | null;
  /** 🃏 The stored refs behind `photos` (same order) and the clip — what a hide per card is keyed on, since the display
   *  URLs are presigned and change. Optional: only the shop page resolves them (`withCardHides`). */
  photoRefs?: string[];
  videoRef?: string | null;
};

/**
 * 📸 A couple's own photo on this card, approved by the shop, with the credit line the couple chose (2026-10-30).
 * `verifiedBooking` is PRESENT (and true) only when the database says this shop is booked on the event the photo came
 * from (`couple_photo_share_is_verified_booking`, derived at read) — absent otherwise, never `false` guessed from a
 * missing column, so a failed or older read draws no mark.
 */
export type CoupleLook = { id: string; url: string; credit: string; verifiedBooking?: true };

export type ServiceCard = {
  id: string;
  /**
   * `vendor_services.public_id` (S89…) — the deep-link handle for `?service=`.
   * The internal uuid stays out of the URL bar.
   *
   * OPTIONAL, and ABSENT (not `''`, not null) when `serviceDetailsEnabled()` is
   * off: the flag's contract is that the flag-OFF card is byte-identical to
   * today, and that has to include the serialized RSC payload, not just the
   * rendered DOM. Pinned by `service-details-dark.test.ts`.
   */
  publicId?: string;
  label: string;
  priceLabel: string;
  /** Crew / meal line, pre-joined server-side. null → no second line. */
  meta: string | null;
  // ── Service-card redesign · Phase 4 (couple-facing enrichment) ────────────
  /** Best applicable discount badge copy (e.g. "20% off · early booking"),
   *  chosen server-side by pickBestDiscount. null → no discount to show. */
  discountLabel: string | null;
  /** The lines included in the price — words only, no peso ("Photo booth").
   *  Trimmed to a few; `inclusionsMore` counts
   *  the overflow. Empty → the Includes row is hidden. */
  inclusions: string[];
  /** How many inclusions were trimmed off `inclusions` (drives "+N more"). */
  inclusionsMore: number;
  /** The UNTRIMMED inclusion list, for the details sheet — the "+N more" tail is
   *  exactly what a couple opens the sheet to read. Present ONLY when
   *  `serviceDetailsEnabled()`; with the flag off the key is ABSENT, so the
   *  card's serialized payload is byte-for-byte what it is today. */
  inclusionsFull?: string[];
  /** 📝 The supplier's description of this card and a link to a video hosted elsewhere (HYBRID Q3, 2026-11-17) —
   *  details-sheet only, and ABSENT when empty or the flag is off (the same byte-identical rule as `inclusionsFull`). */
  about?: string;
  videoLink?: string;
  /** "Not included" expectation flags, pre-formatted server-side
   *  ("Crew meal not included", "Transport: ₱1,500"). Empty → row hidden. */
  notIncluded: string[];
  // ── Couple-side serves payoff (2026-07-03) ─────────────────────────────────
  /** Pricing-basis detail under the "from ₱X" anchor, pre-formatted server-side
   *  ("₱350 / guest · min 50 guests", "₱15,000 for 4 hrs · +₱2,000/extra hr").
   *  null → fixed basis / nothing extra to explain. */
  priceDetail: string | null;
  /** Who this service serves, pre-formatted server-side from the coverage row
   *  ("Wedding · Debut — All faiths"). null → no coverage declared → no line. */
  serves: string | null;
  /** Showcase photo display URLs (≤5, presigned server-side). Empty → no strip. */
  photos: string[];
  /** Showcase clip display URL (presigned server-side). null → no video. */
  videoUrl: string | null;
  /**
   * 🔗🖼 THE CARD'S OWN INSPIRATION LOOKS (owner 2026-10-30, "CONNECTED FOUR WAYS" + the approved website-by-plan
   * design: "a user can see inspiration cards inside the service card"): the shop's ADMIN-APPROVED library photos linked
   * to THIS card (`fetchShopInspirationLooks` → `looksByCard`). OPTIONAL and ABSENT unless a caller read them — every
   * other surface's card serializes byte-for-byte as before. `[]` = read, and this card has none ("No looks yet").
   */
  inspirationLooks?: CardInspirationLook[];
  /** The in-page anchor the page's Inspiration section links a look to ("Open card"). Present with `inspirationLooks`. */
  anchorId?: string;
  // ── Card Record (2026-07-28, flag NEXT_PUBLIC_CARD_RECORD_ENABLED) ────────
  /** Compiled history of THIS card — booked count, event-type mix, anonymized
   *  ledger, milestone medals. Compiled server-side by compileCardRecord(); the
   *  underlying reader emits only de-identified aggregates. null when the flag
   *  is off OR the card has never been booked — a zero-history card shows
   *  nothing new. */
  record: CompiledCardRecord | null;
  /** Vendor-level trusted rating shown inside the record block. SHOP-wide, not
   *  per-card: reviews carry no service dimension. null → no stars. */
  recordRating: CardRecordRating | null;
  /**
   * 🃏📸 ONE ALBUM, TWO PLACES (DECISION_LOG 2026-10-08, frame 77): the photos of the events THIS card was booked on —
   * type · venue · month, no names, no ids (`toAlbumViews`), drawn inside the grown card's Events section. Absent when
   * the card-record flag is off (nothing new shows) · null = the read was refused ("Couldn't load", never an empty
   * list) · [] = none yet (nothing drawn).
   */
  eventWork?: AlbumView[] | null;
  /**
   * 📸 PHOTOS BY SERVICE (owner 2026-11-14, DECISION_LOG d8ec0922): the card's SERVICE — the kind it is filed under
   * (`vendor_services.category`) and the words a couple reads for it ("Lights & Sound"). The view groups every card of
   * one service together; the key is the grouping, never shown.
   */
  serviceKey?: string;
  serviceLabel?: string;
  /**
   * 📸 The photos of the events this card was booked on, each captioned kind · month ("Wedding · Dec 2025") — the
   * same photos `eventWork` draws, one entry per photo. `event` is an opaque per-page key (never an event id) so the
   * view can count events. Absent when the record flag is off · null = the read was refused.
   */
  eventPhotos?: { url: string; caption: string; event: string }[] | null;
  /**
   * SUP-4 (2026-09-18): the supplier said yes to the Setnayan gift on this card
   * (`vendor_services.includes_setnayan_gift`). Drives the ONE shared gift line
   * (`SetnayanGiftLine`), so a couple sees it while CHOOSING, not only once a
   * card is offered in chat. A yes/no — never a photo count (see that file).
   */
  givesSetnayanGift: boolean;
  /**
   * 📸 FROM COUPLES (owner 2026-10-30): couples' own photos of this card's work, APPROVED by the shop, each with its
   * credit line ("Ana & Ben · Feb 2027" / "A couple"). OPTIONAL and ABSENT when there are none, so every card without
   * one serializes byte-for-byte as before. Filled only from `fetchServiceCardCouplePhotos` (approved rows only).
   */
  coupleLooks?: CoupleLook[];
  /**
   * ⭐ THIS CARD'S REVIEWS (prototype 6 Nov § 4 / § 9) — "From the hosts" (the card's own trusted number, its newest
   * quote) and "From guests" (their own line, the newest guest row, "+ N more guests · read all"). OPTIONAL and ABSENT
   * when the card has neither, so every other card serializes byte-for-byte as before. Never a price.
   */
  reviews?: CardReviews;
  /**
   * 🃏 HIDE PER CARD (Build 5 Lane C, `lib/service-card-hides.ts`). `photoRefs` pairs with `photos` (same order) and
   * `clipRef` with `videoUrl`, so the supplier's tap can name what it hides; `hiddenOnCard` lists the hidden items'
   * keys — couples and the 👁 Couple view leave them out, the supplier sees them greyed. ALL OPTIONAL and ABSENT when
   * the grown card is off or the card has none, so every other card serializes byte-for-byte as before.
   */
  photoRefs?: string[];
  clipRef?: string;
  hiddenOnCard?: string[];
  /**
   * 🃏 The hides read FAILED (`cardWithoutHidden(card, 'unread')`): the card's hideable items were left out because
   * nobody could say which the shop hid, and the grown card says so in one line. Absent on every other card.
   */
  hidesUnread?: true;
};

export type CardReviews = {
  hosts: {
    count: number;
    average: number;
    /** The newest host review on this card with words, clipped — null when none is in the page's window. */
    quote: string | null;
    /** "A. & M. · Dec 2026" — the couple's "Shown as", then the month. null with no quote. */
    by: string | null;
    verifiedBooking: boolean;
    /** 🃏 The quoted review's id — what a hide on this card names (`review:host:<id>`). null with no quote. */
    reviewId?: string | null;
  } | null;
  guests: {
    count: number;
    average: number;
    /** `reviewId` — 🃏 what a hide on this card names (`review:guest:<id>`). */
    newest: { shownName: string; stars: number; line: string | null; photoUrl: string | null; reviewId?: string } | null;
    /** Where "read all" lands — the shop page's "From guests" group. */
    readAllHref: string;
  } | null;
};

/** Attach a card's reviews — absent when it has none, so the card serializes exactly as before. */
export function withCardReviews(card: ServiceCard, reviews: CardReviews | undefined): ServiceCard {
  return reviews && (reviews.hosts || reviews.guests) ? { ...card, reviews } : card;
}

/** Attach a card's approved couple photos — absent (not `[]`) when there are none. */
export function withCoupleLooks(card: ServiceCard, looks: CoupleLook[] | undefined): ServiceCard {
  return looks && looks.length > 0 ? { ...card, coupleLooks: looks } : card;
}

export function toServiceCard(
  row: VendorServiceRow,
  inclusions: VendorServiceInclusion[] | undefined,
  discounts: VendorServiceDiscount[] | undefined,
  serves: string | undefined,
  showcase: ServiceShowcaseMedia | undefined,
  /** Council #6: when true the vendor opted to hide public prices — every peso
   *  amount below is suppressed (labels/inclusions still show; only figures go). */
  hidePrices: boolean,
  /** Viewing couple's event date (ISO YYYY-MM-DD) or null — picks the
   *  early-booking ladder tier (owner-locked 2026-07-27). */
  coupleEventDate: string | null,
  /** The render's single clock (injected — never Date.now() down here). */
  now: Date,
  /** This card's compiled record, or null when the flag is off. */
  cardRecord: CompiledCardRecord | null,
  /** Shop-wide trusted rating for the record block, or null. */
  cardRecordRating: CardRecordRating | null,
  /** `serviceDetailsEnabled()` — gates the details-sheet-only payload below, so
   *  the flag-OFF card ships exactly the bytes it ships today. */
  detailsEnabled: boolean,
  /**
   * C2 (2026-09-11): the card's cover photo (`primary_photo_r2_key`),
   * already resolved to a display URL by the caller — this stays a PURE
   * function, so it cannot sign/resolve the ref itself. Optional and
   * defaulted so the two callers that don't pass it (the vendor's own
   * services list, the shop's own page — D2 owns that file) render
   * byte-identical to today. Only used when `showcase` carries no photos,
   * so a card with real showcase photos never loses them to the cover.
   */
  coverPhotoUrl?: string | null,
  /** The hosts are looking and their exact day is not picked: a discount that needs it says so. */
  dayNotPicked = false,
): ServiceCard {
  // ⚠ MUST read the vendor's own title first. This card is what the
  // maker's live preview promises "exactly what couples see" — a card
  // authored with a name (or the maker's own kind-derived default) must
  // show that name, not silently fall back to the bare category. And for
  // a CUSTOM category the fallback must go through `displayServiceLabel`,
  // never the raw stored key — see its own docblock on why a couple must
  // never be shown a database key on this exact card.
  const label = row.title?.trim() || displayServiceLabel(row.category);
  const priceLabel =
    !hidePrices && row.starting_price_php !== null && row.starting_price_php > 0
      ? `from ${formatPhpRounded(row.starting_price_php)}`
      : // Never "Inquire": on a shop page that word is the ONE Inquire button (owner 13 Nov 2026, "Yes, only one").
        'Price on request';

  // Pricing-basis detail — HOW the "from ₱X" anchor is computed. Per-pax shows
  // the per-guest rate (+ the min floor when set); per-hour shows the base
  // block (+ the extra-hour rate when set). Fixed = nothing extra to explain
  // (the pax brackets stay a vendor-side quoting tool in V1). The anchor line
  // above is untouched.
  const isCrewMeals = row.category === 'crew_meals';
  const perPaxUnit = isCrewMeals ? 'meal' : 'guest';
  let priceDetail: string | null = null;
  if (hidePrices) {
    // Vendor hid prices — no per-pax/per-hour rate breakdown.
    priceDetail = null;
  } else if (
    row.pricing_basis === 'per_pax' &&
    row.per_pax_price_php !== null &&
    row.per_pax_price_php > 0
  ) {
    const minPart =
      row.min_pax !== null && row.min_pax > 0 ? ` · min ${formatCount(row.min_pax)} ${perPaxUnit}s` : '';
    priceDetail = `${formatPhpRounded(row.per_pax_price_php)} / ${perPaxUnit}${minPart}`;
  } else if (
    row.pricing_basis === 'per_hour' &&
    row.hour_base_php !== null &&
    row.hour_base_php > 0
  ) {
    const base =
      row.min_hours !== null && row.min_hours > 0
        ? `${formatPhpRounded(row.hour_base_php)} for ${row.min_hours} hr${row.min_hours === 1 ? '' : 's'}`
        : formatPhpRounded(row.hour_base_php);
    const extra =
      row.extra_hour_php !== null && row.extra_hour_php > 0
        ? ` · +${formatPhpRounded(row.extra_hour_php)}/extra hr`
        : '';
    priceDetail = `${base}${extra}`;
  } else if (row.pricing_basis === 'per_unit') {
    // 📦 Card Maker part 7 — "₱3,500 for 10 chairs · +₱350/chair"; the Custom word carries into it.
    priceDetail = perUnitPriceLine({ base: row.unit_base_php, initial: row.initial_units, extra: row.extra_unit_php, word: row.unit_word });
  }

  // Best applicable discount → a single badge (pickBestDiscount ranks by peso
  // savings on the anchor, dropping expired offers). Suppressed when the vendor
  // hid prices — a "Save ₱X" / "N% off" badge reveals the underlying figure.
  //
  // Early-booking LADDER (owner-locked 2026-07-27): when the viewer is a couple
  // with an event date, that date picks the tier and the badge names it
  // ("Booked 6+ months ahead · −10%"); rungs they are too late for are dropped.
  // Anonymous viewers see the ladder advertised as "Save up to 15% booking
  // early". Display only — the quote still happens in chat.
  const best = hidePrices
    ? null
    : pickBestDiscount(discounts, row.starting_price_php, {
        eventDate: coupleEventDate,
        dayNotPicked,
        now,
      });

  // Inclusions — WORDS ONLY (owner 11 Nov 2026: "The inclusions should not have a
  // price … They only get price for the service"). The card's one peso is the
  // service's own; no "₱X free" beside a line. Trim to a few; the overflow
  // surfaces as "+N more".
  const allInclusions = (inclusions ?? []).map((inc) => inc.label);
  const shownInclusions = allInclusions.slice(0, SERVICE_CARD_INCLUSION_LIMIT);
  const inclusionsMore = Math.max(0, allInclusions.length - shownInclusions.length);

  // Crew / meta line (unchanged behaviour).
  const crewParts: string[] = [];
  if (row.crew_size !== null && row.crew_size > 0) {
    crewParts.push(`${row.crew_size} crew on-site`);
  }
  if (row.crew_meal_required && !isCrewMeals) {
    crewParts.push('crew meal required');
  }

  // "Not included" expectation flags — feed the couple's budget + set
  // expectations before the quote (0007 budget line items).
  const notIncluded: string[] = [];
  if (!row.crew_meal_included && !isCrewMeals) notIncluded.push('Crew meal not included');
  if (!row.transport_included) {
    notIncluded.push(
      !hidePrices && row.transport_flat_fee_php !== null && row.transport_flat_fee_php > 0
        ? `Transport: ${formatPhpRounded(row.transport_flat_fee_php)}`
        : 'Transport not included',
    );
  }

  return {
    id: row.vendor_service_id,
    label,
    serviceKey: row.category,
    serviceLabel: displayServiceLabel(row.category),
    priceLabel,
    meta: crewParts.length > 0 ? crewParts.join(' · ') : null,
    discountLabel: best?.label ?? null,
    inclusions: shownInclusions,
    inclusionsMore,
    // ── Details-sheet-only payload ────────────────────────────────────────
    // A CONDITIONAL SPREAD, not `: []` / `: null` defaults. "Flag off ⇒
    // byte-identical" has to cover the serialized RSC payload the browser
    // downloads, not just the rendered DOM — shipping two extra keys per card
    // to every anonymous visitor would quietly break that contract. With the
    // flag off these keys are ABSENT, so the card streams exactly the bytes it
    // streams today. Pinned by `service-details-dark.test.ts`.
    ...(detailsEnabled
      ? {
          publicId: row.public_id,
          // The sheet is the one place the "+N more included" tail is readable.
          inclusionsFull: allInclusions,
          ...(row.description ? { about: row.description } : {}),
          ...(row.video_url ? { videoLink: row.video_url } : {}),
        }
      : {}),
    notIncluded,
    priceDetail,
    serves: serves ?? null,
    // C2: no showcase photos → fall back to the card's own cover so the
    // grid never draws a card with nothing to look at. A showcase with real
    // photos always wins; an EMPTY showcase array (not just `undefined`)
    // still falls back — a card that was given no gallery is not a card
    // that opted out of a picture.
    photos:
      showcase?.photos && showcase.photos.length > 0
        ? showcase.photos
        : coverPhotoUrl
          ? [coverPhotoUrl]
          : [],
    videoUrl: showcase?.videoUrl ?? null,
    // A card with no history shows NOTHING new — the record only exists once
    // this card has actually been booked (owner: a zero-history card must not
    // advertise its emptiness).
    record: cardRecordHasSomethingToSay(cardRecord) ? cardRecord : null,
    recordRating: cardRecordHasSomethingToSay(cardRecord) ? cardRecordRating : null,
    givesSetnayanGift: row.includes_setnayan_gift === true,
  };
}

/** 🔗🖼 One approved inspiration photo inside its service card (2026-10-30). */
export type CardInspirationLook = { id: string; url: string; part: string };

/** The anchor a card's Inspiration links land on — its PUBLIC id when it has one, never the internal uuid in a URL. */
export function cardAnchorId(publicId: string | null | undefined, id: string): string {
  return `card-${publicId || id.slice(0, 8)}`;
}

/** Attach a card's inspiration looks (read by the caller); `undefined` = not read → the card is untouched. */
export function withInspirationLooks(
  card: ServiceCard,
  looks: readonly CardInspirationLook[] | undefined,
  anchorId: string,
): ServiceCard {
  if (looks === undefined) return card;
  return { ...card, inspirationLooks: looks.map((l) => ({ id: l.id, url: l.url, part: l.part })), anchorId };
}
