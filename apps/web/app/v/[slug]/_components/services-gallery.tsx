'use client';

/**
 * ServicesGallery — the public vendor profile's "Services & pricing" gallery
 * with service-coverage filter chips (owner directive 2026-07-02: "Full gallery
 * of their Service Cards with filtering of what service coverage").
 *
 * Dumb client component: all label/price/meta formatting is done server-side in
 * ServicesPricingSection and passed as plain serializable data, so this file
 * needs no taxonomy imports. Chips filter by coverage group (the SERVICE_GROUPS
 * a vendor actually covers). The chip row only renders when a vendor spans more
 * than one coverage group — a single-group vendor has nothing to filter.
 */

import { CardListBox, CardListMain } from './card-in-list';
import type { CardInList } from '@/lib/card-in-list';
import { useEffect, useMemo, useRef, useState } from 'react';
import { couplePhotoShare } from '@/app/_actions/couple-photo-share-actions';
import { recordVendorProfileView } from '@/lib/record-vendor-view';
import type { CoupleLook } from '@/lib/service-card-view-model';
import Image from 'next/image';
import { BadgePercent, Check, ChevronRight, Info, Users } from 'lucide-react';
import { ServiceCardView } from '@/app/_components/service-card-view';
import type { ServiceCard } from '@/lib/service-card-view-model';

// Re-exported so existing importers (service-details-sheet) keep working; the
// type's home is the view-model lib, which both sides of the app read.
export type { ServiceCard };
import type { CompiledCardRecord } from '@/lib/service-card-record';
import { cardHideSaveError } from '@/lib/service-card-hides';
import {
  ServiceDetailsSheet,
  type GrownCardOwner,
  type ServiceInquireMode,
} from './service-details-sheet';
import { formatCount } from '@/lib/format-number';
import { servicesFromCards } from '@/lib/photos-by-service';
import { PhotosByServiceSheet } from './photos-by-service';
import { CardQuoteActions, QuoteTray } from './shop-quote';
import { NotYetVerifiedTag } from './not-yet-verified-tag';
import { NOT_VERIFIED_STAMP } from '@/lib/not-yet-verified-markings';
import { setShopQuote } from './shop-quote-store';
import { quoteSummary, toggleQuote, type QuoteCard } from '@/lib/shop-quote';
import { CardBadgeRow } from '@/app/_components/card-badges/card-badge-row';
import type { CardBadgesRead } from '@/lib/card-badges';

export type ServiceGroup = {
  key: string;
  label: string;
  cards: ServiceCard[];
};

const ALL = '__all__';

export function ServicesGallery({
  groups,
  /**
   * `serviceDetailsEnabled()`, resolved server-side. OFF ⇒ every card renders
   * as the same static `<div>` it does today, no sheet is ever mounted, and no
   * doorway affordance is added.
   */
  detailsEnabled = false,
  /**
   * How the sheet's "Choose this service" should behave — decided server-side
   * because only the server knows which composer is on the page. Ignored while
   * `detailsEnabled` is false.
   */
  inquireMode = 'none',
  /**
   * `?service=<public id>` from the URL — opens that card's sheet on arrival, so
   * a details screen is linkable. An unknown / stale id opens nothing (it is
   * matched against the cards the server actually rendered), never errors.
   */
  openServicePublicId = null,
  viewerSignedIn = false,
  shopName = null,
  countOpensFor = null,
  inList = null,
  ownerCheckFor = null,
  quote = null,
  notVerified = false,
  renewing = false,
  cardBadges = null,
  badgesNow = 0,
}: {
  /**
   * 🏅 THE CARD BADGES (badge build J3) — per card, its medals in order, Verified last; read on the server
   * (`lib/card-badges.server.ts`). `unreadable` says so once above the cards — never an empty row that reads as
   * "no badges". null = not read here (a lab, a demo).
   */
  cardBadges?: CardBadgesRead | null;
  /** The server's clock for the medals' "time held", so server and client draw the same words. */
  badgesNow?: number;
  /**
   * 🃏 THE SHOP'S OWN CARD (ruling 5970) — the shop to ask about, once, after the page: does this signed-in viewer run
   * it? Then the grown card carries hide per card, 👁 Couple view and the card's opens. The database decides
   * (`current_vendor_profile_ids()`); null = never ask (signed out, demo, lab).
   */
  ownerCheckFor?: string | null;
  groups: ServiceGroup[];
  /** The shop's name — the grown card's face says "by {shop}" under the card's name. */
  shopName?: string | null;
  /**
   * 👁 A SIGNED-IN viewer (owner 2026-10-30, "set who gets to see it"): after the page, ask once for the NON-public
   * couple photos this viewer is inside the audience of (the database decides; signed URLs). The server-rendered
   * cards carry Public ones only, so nothing non-public is ever in the cached HTML. Not signed in → no request.
   */
  viewerSignedIn?: boolean;
  detailsEnabled?: boolean;
  inquireMode?: ServiceInquireMode;
  /**
   * 🧾 v16 S3 — "Add to quote" + "Inquire" under each card and the quote tray. The cards' shown starting prices,
   * decided server-side (`quotePriceOf`). null = no quote (a page with no Inquire pop-up to send it through).
   */
  quote?: { cards: QuoteCard[]; inSideCard?: boolean } | null;
  /** ⚠ v16 S6: the shop is not verified yet — every card wears the drawing's "Not verified" stamp (`.nvp`). */
  notVerified?: boolean;
  /** 📄 Papers renewal ruling (2): the quote tray says the shop is renewing, in place of the not-verified line. */
  renewing?: boolean;
  openServicePublicId?: string | null;
  /**
   * 📈 The shop whose card OPENS count (Build 6 Lane I, Shop › Analytics "Which card sells") — null = count nothing
   * (a demo shop, the team's own preview, a lab). Each open of the grown card is ONE open of that card; the database
   * refuses the shop's own people and admins and dedupes per viewer per card per day (`record_service_card_view`).
   */
  countOpensFor?: string | null;
  /**
   * S6 · where this shop stands on the couple's list, for a couple whose event the page checked as their own
   * (`readCardInList`). Null → not a couple with an event here: the card keeps "Choose this service".
   */
  inList?: { view: CardInList | 'unread'; eventId: string; vendorProfileId: string } | null;
}) {
  const [active, setActive] = useState<string>(ALL);
  // 🃏 The tapped card's box — the Service card grown rises from it and falls back into it (Build 5 Lane C).
  const originRef = useRef<HTMLElement | null>(null);

  const cardIds = useMemo(() => groups.flatMap((g) => g.cards.map((c) => c.id)), [groups]);
  const [extraLooks, setExtraLooks] = useState<Record<string, CoupleLook[]>>({});
  useEffect(() => {
    if (!viewerSignedIn || cardIds.length === 0) return;
    let live = true;
    couplePhotoShare({ op: 'viewer_looks', vendorServiceIds: cardIds })
      .then((reply) => {
        if (live && reply.op === 'viewer_looks') setExtraLooks(reply.result);
      })
      .catch(() => {
        /* Fail quiet: the Public photos already on the card stay; nothing else is promised. */
      });
    return () => {
      live = false;
    };
  }, [viewerSignedIn, cardIds]);
  /** The card as THIS viewer may see it: its Public couple photos, then the extra ones the audience lets them see. */
  const withViewerLooks = (c: ServiceCard): ServiceCard => {
    const extra = extraLooks[c.id];
    if (!extra || extra.length === 0) return c;
    const seen = new Set((c.coupleLooks ?? []).map((l) => l.id));
    return { ...c, coupleLooks: [...(c.coupleLooks ?? []), ...extra.filter((l) => !seen.has(l.id))] };
  };

  // The card whose details sheet is open, by `ServiceCard.id`. Seeded ONCE from
  // the deep link (lazy initial state, so a later re-render can't re-open a
  // sheet the couple already dismissed).
  // 🃏 Asked once: is this viewer the shop? Hides start from what the server drew and change in place on a tap.
  const [ownerOpens, setOwnerOpens] = useState<{ opens: Record<string, number> | null } | null>(null);
  const [hides, setHides] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(groups.flatMap((g) => g.cards.map((c) => [c.id, c.hiddenOnCard ?? []]))),
  );
  useEffect(() => {
    if (!ownerCheckFor || !detailsEnabled) return;
    let live = true;
    couplePhotoShare({ op: 'card_owner', vendorProfileId: ownerCheckFor })
      .then((reply) => {
        if (live && reply.op === 'card_owner' && reply.result.status === 'owner') setOwnerOpens({ opens: reply.result.opens });
      })
      .catch(() => {
        /* Not known to be the shop → the card a couple sees. */
      });
    return () => {
      live = false;
    };
  }, [ownerCheckFor, detailsEnabled]);
  // 🃏 A toggle is drawn only once the save SUCCEEDED — never flipped first and put back, which would look like it
  // worked. While it saves the item is marked busy; a failed or refused save leaves it as it was and says so.
  const [pendingHide, setPendingHide] = useState<Record<string, string[]>>({});
  const [hideError, setHideError] = useState<Record<string, string | null>>({});
  const toggleHide = (cardId: string, key: string, hide: boolean) => {
    if ((pendingHide[cardId] ?? []).includes(key)) return;
    const busy = (on: boolean) =>
      setPendingHide((p) => {
        const cur = new Set(p[cardId] ?? []);
        if (on) cur.add(key);
        else cur.delete(key);
        return { ...p, [cardId]: [...cur] };
      });
    busy(true);
    setHideError((e) => ({ ...e, [cardId]: null }));
    const settle = (error: string | null) => {
      busy(false);
      if (error) {
        setHideError((e) => ({ ...e, [cardId]: error }));
        return;
      }
      setHides((h) => {
        const cur = new Set(h[cardId] ?? []);
        if (hide) cur.add(key);
        else cur.delete(key);
        return { ...h, [cardId]: [...cur] };
      });
    };
    couplePhotoShare({ op: 'card_hide', vendorServiceId: cardId, key, hidden: hide })
      .then((reply) => settle(cardHideSaveError(reply.op === 'card_hide' ? reply.result : null, hide)))
      .catch(() => settle(cardHideSaveError(null, hide)));
  };
  const ownerFor = (cardId: string): GrownCardOwner | null =>
    ownerOpens
      ? {
          hidden: new Set(hides[cardId] ?? []),
          saving: new Set(pendingHide[cardId] ?? []),
          saveError: hideError[cardId] ?? null,
          onToggle: (key, hide) => toggleHide(cardId, key, hide),
          opens: ownerOpens.opens === null ? null : (ownerOpens.opens[cardId] ?? 0),
        }
      : null;

  // 🧾 The quote — on the device only, in the order picked (prototype `ST.svc`); the tray's Inquire sends it.
  const [picked, setPicked] = useState<string[]>([]);
  // 🧾 v16 S3: "Add to quote" + "Choose this service" under a card's face (`ServiceFace` `footer`, v16 `.sc .ft`).
  const quoteActionsFor = (c: ServiceCard) =>
    quote ? (
      <CardQuoteActions card={c} inQuote={picked.includes(c.id)} onToggle={() => setPicked((p) => toggleQuote(p, c.id))} />
    ) : null;
  // The ONE Inquire reads the quote when its button names no card (v16 `inquire()` opens with the quote picked).
  useEffect(() => {
    setShopQuote(picked, quote ? quoteSummary(picked, quote.cards) : null);
  }, [picked, quote]);

  const [openCardId, setOpenCardId] = useState<string | null>(() => {
    if (!detailsEnabled || !openServicePublicId) return null;
    for (const g of groups) {
      const hit = g.cards.find((c) => c.publicId === openServicePublicId);
      if (hit) return hit.id;
    }
    return null;
  });

  // 📈 One open of the card per time it grows (a tap or the deep link). Fire-and-forget: it changes nothing on screen.
  useEffect(() => {
    if (!countOpensFor || !openCardId) return;
    void recordVendorProfileView({ vendorProfileId: countOpensFor, serviceId: openCardId }).catch(() => {});
  }, [countOpensFor, openCardId]);

  // Only offer filtering when there's more than one coverage group to switch
  // between; otherwise the chips are dead weight.
  const showChips = groups.length > 1;
  const total = groups.reduce((n, g) => n + g.cards.length, 0);
  const visible = active === ALL ? groups : groups.filter((g) => g.key === active);

  // Resolved across ALL groups, not just the visible ones: a deep link can name
  // a card sitting behind a coverage chip the couple has not clicked.
  const openCard = openCardId
    ? (groups.flatMap((g) => g.cards).find((c) => c.id === openCardId) ?? null)
    : null;

  // 📸 Ⓐ PHOTOS BY SERVICE (owner 2026-11-14): the service named on each card opens every photo of that service, from
  // every card in it — the same view the Portfolio's row opens. Built from the cards already here; nothing is fetched.
  const photoServices = useMemo(() => servicesFromCards(groups.flatMap((g) => g.cards)), [groups]);
  const [openService, setOpenService] = useState<string | null>(null);

  return (
    <div className="space-y-5">
      {showChips ? (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter services by coverage">
          <FilterChip
            label="All"
            count={total}
            on={active === ALL}
            onClick={() => setActive(ALL)}
          />
          {groups.map((g) => (
            <FilterChip
              key={g.key}
              label={g.label}
              count={g.cards.length}
              on={active === g.key}
              onClick={() => setActive(g.key)}
            />
          ))}
        </div>
      ) : null}

      {/* ONE GRID, NOT ONE PER GROUP (owner 12 Nov, "ONE SERVICE CARD, EVERYWHERE"): every visible card in one list —
          1 column on a phone, 2, then 3 — so a group with a single card never strands half a row. The group is said on
          each card's path line, and the chips above still filter by it. */}
      {cardBadges?.kind === 'unreadable' ? (
        <p data-card-badges-unreadable="" className="text-[13px] text-ink/65">
          We couldn’t check these cards’ badges just now.
        </p>
      ) : null}
      {/* 📐 THE COLUMN COUNT READS THE GRID'S OWN WIDTH, NEVER THE WINDOW'S (17 Nov). From md this list sits in the
          column BESIDE the 300/360 px card, so `sm:grid-cols-2 lg:grid-cols-3` cut a 424 px column into 206 px cards at
          an 800 px window (the face's words got 90 px) and a 556 px column into 177 px cards at 1024 (61 px). Each card
          is now at least 300 px — still 1 column, then 2, then 3, as the room allows.
          🔒 lib/nothing-is-squeezed-by-its-own-content.test.ts */}
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-3" data-services-one-grid="">
        {visible.flatMap((g) =>
          g.cards.map((c) => (
            <li
              key={c.id}
              data-in-quote={picked.includes(c.id) ? '' : undefined}
              className={picked.includes(c.id) ? 'rounded-3xl ring-2 ring-sn-accent/40 ring-offset-2 ring-offset-page' : undefined}
            >
              <ServiceCardView
                card={withViewerLooks(c)}
                path={g.label}
                pathLead={
                  c.serviceKey && c.serviceLabel
                    ? {
                        label: c.serviceLabel,
                        onPress: () => setOpenService(c.serviceKey ?? null),
                        ariaLabel: `See every ${c.serviceLabel} photo from ${shopName ?? 'this shop'}`,
                      }
                    : null
                }
                detailsEnabled={detailsEnabled}
                onOpen={(from) => {
                  originRef.current = from;
                  setOpenCardId(c.id);
                }}
                // The badge row (#7819), then the quote buttons (v16 S3) — one slot, both kept.
                footer={
                  cardBadges?.kind === 'ok' && (cardBadges.byCard[c.id]?.length ?? 0) > 0 ? (
                    <>
                      <CardBadgeRow badges={cardBadges.byCard[c.id]!} cardName={c.label} shopName={shopName} now={badgesNow} />
                      {notVerified ? <NotYetVerifiedTag label={NOT_VERIFIED_STAMP} /> : null}
                      {quoteActionsFor(c)}
                    </>
                  ) : (
                    <>
                      {notVerified ? <NotYetVerifiedTag label={NOT_VERIFIED_STAMP} /> : null}
                      {quoteActionsFor(c)}
                    </>
                  )
                }
              />
            </li>
          )),
        )}
      </ul>

      {quote ? (
        <QuoteTray picked={picked} cards={quote.cards} onClear={() => setPicked([])} phoneOnly={quote.inSideCard === true} notVerified={notVerified} renewing={renewing} />
      ) : null}

      <PhotosByServiceSheet
        view={photoServices.find((v) => v.key === openService) ?? null}
        open={openService !== null}
        onClose={() => setOpenService(null)}
        ownerShopId={ownerCheckFor}
      />

      {/* ONE sheet for the whole gallery, not one per card — mounting a dialog
          per card would put N focus-trap subscriptions on the page for a screen
          only ever open on one of them. */}
      {detailsEnabled && openCard ? (
        <ServiceDetailsSheet
          // The viewer's extra couple photos travel with the card into the grown card — the face no longer shows them.
          card={withViewerLooks(openCard)}
          inquireMode={inquireMode}
          shopName={shopName}
          from={originRef.current}
          owner={ownerFor(openCard.id)}
          // 🏅 The same J3 row the card's face draws, on the full card too (layout D on every card).
          cardBadgeRow={
            cardBadges?.kind === 'ok' && (cardBadges.byCard[openCard.id]?.length ?? 0) > 0 ? (
              <CardBadgeRow badges={cardBadges.byCard[openCard.id]!} cardName={openCard.label} shopName={shopName} now={badgesNow} />
            ) : null
          }
          listBox={inList ? <CardListBox view={inList.view} eventId={inList.eventId} /> : null}
          listMain={
            inList ? (
              <CardListMain
                view={inList.view}
                eventId={inList.eventId}
                vendorProfileId={inList.vendorProfileId}
                serviceId={openCard.id}
                shopName={shopName ?? 'This supplier'}
                canAsk={inquireMode === 'anchor'}
                onAsk={() => setOpenCardId(null)}
              />
            ) : null
          }
          onClose={() => setOpenCardId(null)}
        />
      ) : null}
    </div>
  );
}

function FilterChip({
  label,
  count,
  on,
  onClick,
}: {
  label: string;
  count: number;
  on: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={on}
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] transition-colors ${
        on
          ? 'border-mulberry bg-mulberry text-cream'
          : 'border-ink/15 bg-cream text-ink/70 hover:border-mulberry/40 hover:text-ink'
      }`}
    >
      <span>{label}</span>
      <span className={on ? 'text-cream/70' : 'text-ink/40'}>{formatCount(count)}</span>
    </button>
  );
}
