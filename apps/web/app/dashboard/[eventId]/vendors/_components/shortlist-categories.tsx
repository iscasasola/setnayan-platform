'use client';

/**
 * ShortlistCategories — the Explore takeover's "Shortlist" tab (owner 2026-06-16).
 *
 * Presents the COMPLETE taxonomy for the event (folders → all ~53 tiles), faith +
 * event-type scoped upstream by `buildShortlistFolders` (lib/shortlist-taxonomy.ts).
 *
 * NAVIGATION (owner 2026-06-16 "make it easier to understand and navigate"): a
 * TWO-LEVEL single-open accordion so the default view is ~10 calm folder rows, not
 * 53. Tap a folder → it reveals its categories; tap a category → its considered
 * vendors as a horizontal CAROUSEL plus "Find" + "Add manually". One folder open
 * at a time, one category open at a time ("when one opens, the others collapse").
 * Plain height/opacity expand — no sticky-header overlap (the bug in the legacy
 * accordion). No "NOT STARTED" noise: a folder shows "N considering" only once you
 * have picks there (else a quiet category count), a category shows a count badge
 * only when it has picks — calm by default, informative where it matters.
 *
 * This is the BENCH: browse every category, see what's shortlisted, find more.
 * Lock / Build / Compare live on their own tabs, so this surface is read-only about
 * picks (tap a card → detail) and carries none of the plan-group lock/build
 * machinery. Pill / rounded / frosted language matches the app nav + sn-seg menus.
 */

import { NotYetVerifiedThreadLine } from '@/app/_components/chat/not-yet-verified-line';
import { InlineNotice } from '@/app/_components/notices/inline-notice';
import { MallFaceBody, ServiceFace } from '@/app/_components/service-face';
import { aboutKmLine, mallPrice } from '@/lib/mall-card';
import {
  Fragment,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { loadSelfAddedSupplier, type SelfAddedSupplierPrefill } from '../actions';
import { afterClaim, agreedSuffix, type SelfAddedPriceLines } from '@/lib/self-added-price-basis';
import { guestFollowLine } from '@/lib/claimed-per-guest-follow';
import {
  Search,
  Store,
  ChevronDown,
  ChevronRight,
  ArrowRight,
  Star,
  MapPin,
  MapPinOff,
  Wallet,
  CalendarCheck,
  CalendarDays,
  CalendarX2,
  BadgeCheck,
  Sparkles,
  Pencil,
  Plus,
  Lock,
  SlidersHorizontal,
  Gift,
  AlertCircle,
  MessageCircle,
  Bookmark,
  Undo2,
  RotateCcw,
  Check,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  X,
} from 'lucide-react';
import { Explain } from '@/app/_components/explain';
import { FORM_ROW_RULE, FORM_ROW_SUBLINE } from '@/lib/form-row';
import { HOLD_MS } from '@/lib/motion-table';
import { DATE_FIT_WORDS } from '@/lib/calendar-truth';
import { formatPhp } from '@/lib/orders';
import {
  UNREAD_UNKNOWN,
  cardUnread,
  rollupUnread,
  unreadBadgeAria,
  unreadBadgeLabel,
  type BenchUnread,
} from '@/lib/bench-unread';
import {
  STANDING_LABEL,
  standingRollUp,
  standingSentence,
  type SupplierStanding,
} from '@/lib/supplier-standing';
import { THREAD_STAGE_LABEL } from '@/lib/vendor-thread-stage';
import {
  BENCH_SORTS,
  BENCH_PLAIN_SORTS,
  benchCompatInputs,
  persistBenchSort,
  readPersistedBenchSort,
  sortWithReasons,
  type BenchSort,
  type SortReason,
  type SortShape,
} from '@/lib/bench-sort';
import { savedFirst, savedGoesFirst } from '@/lib/saved-first';
import { isLensKey, LENSES, visibleLenses } from '@/lib/ranking-lenses';
import { nearFromKey, nearKey, type NearFrom } from '@/lib/find-sort-choices';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import {
  FREE_VENUE_ASSIST_CHIP,
  isSaiAssistFreeForCategory,
} from '@/lib/setnayan-ai-free-assist';
import { NewManualVendorModal } from '@/app/dashboard/[eventId]/_components/new-manual-vendor-modal';
import { AddYourOwnWalk } from '@/app/dashboard/[eventId]/_components/add-your-own-walk';
import { addOwnCategoriesFromRows } from '@/lib/add-your-own';
import { INVITE_STATUS_UNREAD_LINE, joinedLine, ownRecordLine, type InviteStatusByVendorId } from '@/lib/supplier-invite-status';
import { InspectorTrigger } from '@/app/_components/inspector/inspector-column';
import {
  clearCategoryDecision,
  excludeTileFromPlan,
  restoreTileToPlan,
} from '../category-decision-actions';
import { isExploreReplanEnabled } from '@/lib/explore-replan-flag';
import { benchFolderAnchorId, benchTileAnchorId, scrollBenchAnchor } from '@/lib/bench-anchors';
import { dropPinRoom, makeRoomToPin } from '@/lib/pin-room';
import { holdLandingLine, measureOpenHeads } from '@/lib/pin-landing';
import { usePublishCoverRing, useCoverHeaderOwnsTheCount } from './cover-ring';
import { benchSearchScopeForTile } from '@/lib/bench-category-search';
import { CategorySearchOverlay } from './category-search-overlay';
import { FindThumbRow } from './find-thumb-row';
import { SUP_REACH_Y, categoryRowState, isCategoryOpen, ringCoveredCount, thumbScopeTile } from '@/lib/suppliers-shell';
import { Count } from '@/components/count';
import { ActionButton, actionButtonClass } from '@/components/action-button';
import { ClearButton } from '@/components/clear-field';
import { SearchAddRow } from '@/components/search-add-row';
import { cardVerbWords } from '@/lib/supplier-card-verbs';
import { Sheet } from '@/app/_components/sheet';
import { cardDates, dateOutcome, type CardDates, type DateOutcome } from '@/lib/card-dates';
import { formatDayKeyLabel } from '@/lib/build-date-window';
import {
  cardDatesInlineLine,
  cardDatesMoreLabel,
  cardDatesPopupTitle,
  dateOutcomeLine,
} from '@/lib/explore-info-copy';
import { useConfirm } from '@/app/_components/confirm-dialog';
import { folderIcon, tileIcon } from '@/lib/taxonomy-icons';
import { folderHintButtonLabel } from '@/lib/category-hints';
import {
  coverageStateOf,
  folderSummaryOf,
  orderCoverageTiles,
  type CoverageTile,
} from '@/lib/coverage-strip';
import { canRemoveTileFromPlan, resolveBenchRing } from '@/lib/explore-in-plan';
import {
  ADD_CATEGORY_TITLE,
  addCategoryPreview,
  cardAddAnother,
  categoryHintButtonLabel,
  FOLDER_SUMMARY_ALL_COVERED,
  FOLDER_SUMMARY_LOCKED,
  FOLDER_SUMMARY_MORE,
  FOLDER_SUMMARY_TO_DECIDE,
  lockedNamesLabel,
  lockedNamesLine,
  REMOVE_FROM_PLAN_NOTE,
  REMOVE_FROM_PLAN_CONFIRM_BODY,
  REMOVE_FROM_PLAN_CONFIRM_CANCEL,
  REMOVE_FROM_PLAN_CONFIRM_OK,
  removeFromPlanConfirmTitle,
  removeFromEventLabel,
  removeFromPlanButtonLabel,
  INLINE_MORE_FAILED,
  INLINE_MORE_INQUIRE_FAILED,
  INLINE_MORE_LOADING,
  inlineMoreSaveFailed,
  INLINE_MORE_NOT_YOUR_EVENT,
  INLINE_MORE_SIGNED_OUT,
  INLINE_MORE_UNDO,
  INLINE_MORE_UNDO_FAILED,
  inlineMoreSavedNote,
  inlineMoreAskedNote,
  inlineMoreSeeAllLabel,
  inlineMoreSunkNote,
  MORE_TO_COMPARE_SAVE,
  MORE_TO_COMPARE_SAVING,
  moreToCompareEmpty,
  moreToCompareHeading,
} from '@/lib/explore-info-copy';
import { lockedNamesOf } from '@/lib/covered-row-name';
import {
  canUndoInlineSave,
  classifyInlineMoreRow,
  excludeBenchVendors,
  shouldRunInlineMoreQuery,
} from '@/lib/inline-more-row';
import {
  inlineMoreOrderNote,
  orderInlineMoreRow,
} from '@/lib/inline-more-order';
import {
  RESET_ORDER_LABEL,
  YOUR_ORDER_LABEL,
  applyBenchArrangement,
  arrangementNote,
  hasVisibleArrangement,
  keyboardMoveTarget,
  pinsAfterMove,
  type BenchPin,
} from '@/lib/bench-arrangement';
import {
  resetBenchArrangement,
  saveBenchArrangement,
} from '../_actions/bench-arrangement';
import { fetchInlineMoreRow } from '../_actions/inline-more-row';
import { searchMarketplaceForBench, type BenchMarketResult } from '../_actions/bench-marketplace-search';
import { categoryHitsFor, shopHitTile } from './bench-search-fallback';
import {
  FIND_FILTERS_OFF,
  FIND_PAGE_CARDS,
  cardsWord,
  clusterCards,
  filtersOn,
  freeOnWords,
  matchServiceQuery,
  pageOfClusters,
  passesFindFilters,
  pencilWords,
  servicesScopeWords,
  servicesWithCards,
  type FindAvailability,
  type FindCardRow,
  bestForYourEvent,
  type FindCluster,
  type FindFilters,
  type FindService,
} from '@/lib/find-service-cards';
import { FindServicesSheet } from './find-services-sheet';
import { FindInspirationRow, FindInspirationStrip, FindLikedIdeas } from './find-inspiration';
import { FIND_INSPIRATION_WORDS, findBoardHref, likedCardFor, type FindInspiration, type FindLikedPhoto } from '@/lib/find-inspiration';
import { findSortMenu } from './find-sort-menu';
import { sheetFits, sheetStateLine } from '@/lib/supplier-sheet';
import type { SupplierSheetLoad, SupplierSheetTarget } from './supplier-sheet';
import type { CategoryVendorResult } from '../_actions/category-search';
import { saveVendorToPicks } from '@/app/(shell)/explore/actions';
import { deleteVendor } from '../actions';
import { ANSWER_IN_PLACE_FIELD } from '@/lib/answer-in-place';
import {
  BENCH_BUILT_EVENT,
  BenchLocalCtx,
  BenchWritesStandInCtx,
  benchLocalStore,
  useBenchLocal,
  markBenchDirty,
  payBenchDebt,
  savedKey,
  savedInPlaceCount,
  withoutRemoved,
  builtNowIn,
  setBuiltIn,
  type BenchLocal,
  type SavedFromMore,
} from './bench-local';
import { useSuppliersMode } from './suppliers-mode';
import { PeekToast } from '@/app/_components/toast/peek-toast';
import { contactShortlistVendor } from '../_actions/contact-shortlist-vendor';
import type { ShortlistFolder, ShortlistVendor } from '@/lib/shortlist-taxonomy';
import { categoryForTile, coverCatalogFromFolders } from '@/lib/shortlist-taxonomy';
import { planGroupForCategory } from '@/lib/wedding-plan-groups';
import {
  railEndIsAddAnother,
  isUnavailableOnDate,
  resolveBenchCardActions,
  type BenchCardActions,
} from '@/lib/bench-card-actions';
import {
  DOESNT_FIT_DIVIDER,
  NOT_AVAILABLE_DIVIDER,
  noSharedDateBadge,
  partitionByBuildFit,
  sinkUnavailable,
  type BuildDateWindow,
  type ConvergenceBanner,
  type TeamCalendarMember,
} from '@/lib/build-date-window';
import { BenchVendorActions } from './bench-vendor-actions';
import { PRICE_ON_REQUEST, type BenchServiceCard } from '@/lib/bench-service-card';
import { SetnayanGiftLine } from '@/app/_components/setnayan-gift-line';
import { resolveReachBadge } from '@/lib/vendor-service-radius';
import {
  RequirementsModal,
  type RequirementsModalPhase,
} from '@/app/_components/requirements-modal';
import type { RequirementField } from '@/lib/requirements-capture';
import { shopInitials } from '@/lib/shop-initials';
import { benchCardImage } from '@/lib/bench-card-image';
import { NEW_TO_SETNAYAN_LABEL, NO_REVIEWS_YET_LABEL } from '@/lib/reviews';
import {
  loadCategoryRequirements,
  saveCategoryRequirements,
} from '../requirements-actions';
import { countNoun, formatCount } from '@/lib/format-number';
import { OverlayBackdrop } from '@/app/_components/overlay-backdrop';
import { isBookedView } from '@/lib/booked-status';

const SLCAT_CSS = `
/* 📋 The opened category's parts (owner 2026-11-12, the organized-Find prototype). */
.slcat .planh{margin:4px 0 2px;font-size:12px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:rgb(var(--color-ink)/.7)}
.slcat .slstripe{margin:10px 0 4px;font-size:12.5px;font-weight:600;color:rgb(var(--color-ink)/.7)}
.slcat .donerow{display:flex;width:100%;min-height:44px;align-items:center;justify-content:space-between;gap:8px;margin:6px 0;padding:0 2px;border-top:1px solid rgb(var(--color-ink)/.1);font-size:14px;font-weight:500;color:rgb(var(--color-ink));text-align:left}
.slcat .slempty{padding:16px 0 8px}
.slcat .slempty .se-t{font-size:15px;font-weight:600;color:rgb(var(--color-ink))}

.slcat{--paper:var(--m-paper);--ink:var(--m-ink);--ink-soft:#4F535B;
  /* --ink-faint was USED SEVEN TIMES IN THIS STYLESHEET AND DEFINED NOWHERE
     (2026-09-09). An undefined custom property makes the declaration invalid at
     computed-value time, so every one of those rules fell back to INHERITED ink
     — the bench's search placeholder rendered in full-strength body ink, which
     made an empty search box look like a box with a query already typed in it.
     Same family as the --font-serif and --sn-warn traps this repo has
     already paid for: rejected, not thrown, and the only symptom is an absence. */
  --ink-faint:#6B7079;
  --gold:var(--m-orange);--gold-deep:var(--m-orange-2);
  /* THE ONLY GOLD THAT MAY CARRY TEXT. globals.css already worked this out and
     wrote the answer next to the token: #A9834B / #8A6B39 score 3.37:1 / 4.21:1
     on the pale gold wash — below the 4.5:1 AA floor — and #5C4726 clears it.
     The bench simply never used it: measured here, gold-deep on this file's own
     gold tints is 4.18:1 and 4.33:1, and --gold-text is 7.43:1 and 7.70:1.
     --gold-deep keeps its job as a FILL (white on it is fine); this is for
     letters. */
  --gold-text:var(--m-orange-deep,#5C4726);
  --mulberry:var(--m-mulberry);--line:var(--m-line,rgba(30,26,18,.12));
  --line-soft:rgba(30,26,18,.07);--card:rgb(var(--color-raised));--sl-ok:#2e7d4f;
  /* Card EDGE + resting lift (visual parity 2026-07-28).
     The bench sits on the app-wide .sn-ambient ground. The original defect: the
     champagne wash's base midpoint (#E3DDCF) was within (2,1,2) RGB of the
     border token --m-line (#E1DCD1), so a card outline drawn over it VANISHED,
     and a closed folder had no resting shadow either -- the "washed out, no
     clear edge" the owner reported. Fixed in two halves: the ground is now a
     flat warm white (globals.css .sn-ambient, owner-directed), and the bench
     carries its own slightly stronger NEUTRAL edge plus a resting lift here.
     Re-measured against the warm-white ground: edge|card 1.52:1, edge|ground
     1.40:1 (reference prototype: 1.28 / 1.14) -- the ground change IMPROVED
     the page-side read, so these values stand unchanged.
     --line itself is deliberately untouched, so every dashed rule, separator
     and chip that reads it is byte-identical. */
  /* .20 is measured, not taste. Against the lightened wash the edge has to
     read on BOTH sides. Reference prototype: edge|card 1.28:1, edge|page
     1.14:1. At .14 we beat it on the card side (1.33) but LOST on the page
     side (1.10); .20 gives edge|card 1.52 and edge|page 1.26 — clear of the
     reference on both. (Card|page is 1.25 vs the reference's 1.12.) */
  --edge:rgba(30,26,18,.2);
  --edge-lift:0 1px 2px rgba(30,26,18,.05),0 6px 18px -14px rgba(30,26,18,.35);
  --edge-lift-open:0 10px 26px -16px rgba(30,26,18,.42);
  --serif:var(--font-display),"Cormorant Garamond",Georgia,serif;
  --sans:var(--font-sans),"Manrope",-apple-system,system-ui,sans-serif;
  --mono:var(--font-mono),"DM Mono",ui-monospace,Menlo,monospace;
  --ease:cubic-bezier(.22,.61,.36,1);
  color:var(--ink);font-family:var(--sans)}
.slcat *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}

/* ── THE ONE-SCREEN SHAPE (owner 2026-10-07) — NO folder level. Each folder is
   open and headless ('.fold.flat'), so its categories are the next rows of ONE
   list: a hairline between rows, the icon in a 36px disc, the name, "· N yours",
   one state word, the chevron. 'overflow:visible' so a row head can pin. ── */
.slcat .fold.flat{margin:0;background:none;border:0;border-radius:0;overflow:visible;box-shadow:none}
/* …and an OPEN one too. In the one-screen shape every folder is open, and '.slcat .fold.open' (the boxed shape's open
   lift, further down at the same weight) won the cascade — so each folder of plain rows drew a soft drop shadow under
   it (owner 2026-10-21, on the Find list: "why do i see shadows? the rows do not follow our design template"). One
   more class wins at any position. Guard: 'supplier-rows-are-flat.test.ts'. */
.slcat .fold.flat.open{box-shadow:none;border-color:transparent}
.slcat .fold.flat .fold-body{padding:0}
.slcat .fold.flat .fold-body::before{display:none}
.slcat .fold.flat .cat,.slcat .fold.flat .fold-body .cat:first-child{margin:0;border-top:0}
.slcat .fold.flat .cat-head{min-height:56px;padding:10px 0;gap:12px}
/* A CLOSED row is its head (and its supplier line) and nothing else. The body's own padding outlived the 0fr track
   that hides it, so 14 px of empty band hung under every closed row and each one read as a box with a lip — the
   template's row is its line, centred (owner 2026-10-21). It comes back the moment the row opens. */
.slcat .fold.flat .cat:not(.open)>.cat-collapse>.cat-body{padding-top:0;padding-bottom:0}
.slcat .fold.flat .cat-l{gap:12px;flex-wrap:wrap;row-gap:4px}
.slcat .fold.flat .cat-ic{width:36px;height:36px;align-items:center;justify-content:center;border-radius:var(--m-r-full);background:rgba(169,131,75,.13)}
.slcat .fold.flat .cat-nm{font-weight:500;font-size:15px;line-height:1.25;white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:break-word;flex:1 1 auto;min-width:6ch}
.slcat .cat-yours{font-weight:400;font-size:15px;color:var(--ink-soft);white-space:nowrap}
.slcat .cat-st{font-size:13px;color:var(--ink-soft);white-space:nowrap}
.slcat .cat-st.ok{color:rgb(var(--color-ok))}
.slcat .cat-st.wn{color:var(--mulberry)}
.slcat .rowsum{margin:0 0 10px;font-size:14px;font-weight:600;color:rgb(var(--color-ok))}
.slcat .addmore{padding-top:6px}
/* ＋ ADD A CATEGORY — the list's last row (owner 2026-10-26, prototype 'suppliers_add_category_row_2026-10-26'): the
   flat category row's own shape (56 px, the 36 px disc + 12 px gap, the 15 px name over the template's second line),
   with the ＋ outlined in the accent and a dashed edge — a frame, because the whole row is ONE button (house rule:
   frames only on what you press). The wrapper's top rule ('FORM_ROW_RULE') closes the list above it. */
.slcat .addcat{display:flex;width:100%;align-items:center;gap:12px;min-height:56px;padding:10px 4px;border:1px dashed var(--line);border-radius:var(--m-r-md);background:transparent;color:var(--ink);font:inherit;text-align:left;cursor:pointer}
.slcat .addcat-ic{display:inline-flex;flex:0 0 auto;width:36px;height:36px;align-items:center;justify-content:center;border-radius:var(--m-r-full);border:1.5px solid rgb(var(--sn-accent));color:rgb(var(--sn-accent))}
.slcat .addcat-t{display:flex;flex-direction:column;flex:1 1 auto;min-width:0}
.slcat .addcat-nm{font-weight:600;font-size:15px;line-height:1.25}
.slcat .addcat-chev{flex:0 0 auto;color:var(--ink-soft)}
/* A row's head PINS under the shell's pinned block while its category is open
   (owner 2026-10-07: "category pins … so they can collapse"), so the body must
   not be a scroll box ('overflow:visible' — a flat folder never collapses). The
   fill is the page's own ground ('.sn-ambient': #F7F5F0 · dark #17160F), so the
   pinned head reads as the page, not a bar. The icon pops, then the body
   unfolds a beat later (the prototype's 420 ms / 120 ms). */
.slcat .fold.flat .fold-collapse>.fold-body{overflow:visible}
.slcat .fold.flat .cat.open>.cat-head-row{position:sticky;top:var(--stick-h,150px);z-index:3;background:var(--sn-canvas);box-shadow:0 1px 0 var(--line-soft)}
/* …and it MOVES WITH the app's top bar. On a phone that bar slides away as the
   page scrolls down and back as it scrolls up ('.fd-topwrap': transform .3s
   ease-out), and '--stick-h' changes in the same instant. A head that jumped to
   its new place while the bar was still sliding left a strip of the list
   showing between the pinned block and the head (controller's walk at 375,
   2026-10-08). Same duration, same curve as the bar, so they travel as one. */
.slcat .fold.flat .cat.open>.cat-head-row{transition:top var(--sn-tuck-dur) var(--sn-tuck-ease)}
html.dark .slcat .fold.flat .cat.open>.cat-head-row{background:rgb(var(--color-page))}
.slcat .fold.flat .cat.open .cat-collapse{transition-delay:.12s}
.slcat .fold.flat .cat.open .cat-ic{animation:slcat-pop 420ms var(--ease)}
@keyframes slcat-pop{0%{transform:scale(1)}35%{transform:scale(1.28) rotate(-6deg)}60%{transform:scale(.92) rotate(4deg)}100%{transform:scale(1) rotate(0)}}
@media (prefers-reduced-motion:reduce){.slcat .fold.flat .cat.open .cat-ic{animation:none}.slcat .fold.flat .cat.open .cat-collapse{transition-delay:0s}}
.slcat .scope-none{margin:10px 0 4px;font-size:13px;color:var(--ink-soft)}
/* THE VERB ROW (owner 2026-10-07: "this should fit in a single row") — one
   line under the card; 'useFitRow' drops the words as one (icon + word → word →
   icon). The three shipped buttons keep their own wrappers ('.verb-slot',
   'display:contents', so the button itself is the row's child); what a press
   came back with is said on its own line under the row. */
.slcat .verbs{position:relative;display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0;margin-top:3px}
.slcat .verbs .verb-slot{display:contents}
/* ONE HEIGHT. 'globals.css' gives every <button> a 44 px floor, and a link has
   none — so in one row "Pay" (a link) drew 40 px tall beside "Your record" (a
   button) at 44 (controller's walk at 375, 2026-10-08). The button rule is a
   40 px pill, whatever the element. */
.slcat .ab{height:44px;min-height:44px}
/* A PRESS ANSWERS AT ONCE (owner 2026-10-08): the card that was pressed looks
   pressed the moment the finger lands — before the sheet's chunk has arrived. */
.slcat .fold.flat .vcw:has(>.vc:active){transform:scale(.985);border-color:var(--gold)}
.slcat .fold.flat .vcw{transition:transform 90ms ease-out,border-color 90ms ease-out}
.slcat button.vc{appearance:none;-webkit-appearance:none;font:inherit;color:inherit;text-align:left;width:100%;margin:0;padding:0;min-height:0;cursor:pointer}
@media (prefers-reduced-motion:reduce){.slcat .fold.flat .vcw:has(>.vc:active){transform:none}.slcat .fold.flat .vcw{transition:none}}
.slcat .verb-err,.slcat .verb-ok{margin:4px 0 0;font-size:12px;line-height:1.35;color:var(--ink-soft)}
.slcat .verb-err{color:rgb(var(--color-danger))}
.slcat .verbs .verb-err,.slcat .verbs .verb-slot>p,.slcat .verbs .verb-slot>span{position:absolute;left:0;right:0;top:100%;margin:4px 0 0;font-size:12px;line-height:1.35}
/* THE SERVICE CARD (owner 2026-10-07 · PR2) — inside a flat row the couple's
   cards are a LIST of service cards, not a sideways rail: an 80×112 cover, the
   service's name and offer, who and where, the price, what is included and what
   is not; then every line the bench card already carried; then the verb row
   across the foot. Same elements, same order of truth — only the arrangement
   changes, and only under '.fold.flat'. */
.slcat .fold.flat .rail{flex-direction:column;gap:8px;overflow:visible;scroll-snap-type:none;padding:4px 0}
.slcat .fold.flat .vcw{flex:0 0 auto;width:100%;gap:8px;padding:12px;border:1px solid var(--line);border-radius:var(--m-r-md);background:var(--card)}
.slcat .fold.flat .vcw>.vc{flex:0 0 auto;display:grid;grid-template-columns:80px minmax(0,1fr);gap:4px 12px;align-items:start;border:0;border-radius:0;background:none;overflow:visible}
.slcat .fold.flat .vcw>.vc:hover{box-shadow:none}
.slcat .fold.flat .vcw>.vc[data-inspector-selected='true']{box-shadow:none}
.slcat .fold.flat .vcw:has(>.vc[data-inspector-selected='true']){border-color:transparent;box-shadow:0 0 0 2px var(--gold)}
.slcat .fold.flat .vc .img{width:80px;height:112px;flex:none;border-radius:var(--m-r-sm);overflow:hidden}
.slcat .fold.flat .vc .ini{font-size:22px}
.slcat .fold.flat .vc .pcorner{top:auto;left:6px;right:6px;bottom:6px;padding:3px 4px;text-align:center}
.slcat .fold.flat .vc .rpill{top:6px;left:6px;max-width:68px;padding:3px 6px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;display:block}
.slcat .fold.flat .vc .meta{padding:0;flex-direction:row;flex-wrap:wrap;align-items:baseline;gap:3px 8px;min-width:0}
.slcat .fold.flat .vc .meta>*{flex:0 0 100%;min-width:0}
.slcat .fold.flat .vc .meta>.vn,.slcat .fold.flat .vc .meta>.unrd,.slcat .fold.flat .vc .meta>.sub,.slcat .fold.flat .vc .meta>.stars,.slcat .fold.flat .vc .meta>.sc-own{flex:0 1 auto}
.slcat .fold.flat .vc .vn{font-weight:500;font-size:12px;color:var(--ink-soft)}
.slcat .fold.flat .vc .price{margin-top:0;padding-top:0;font-size:15px}
.slcat .fold.flat .vc .incl{margin-top:0;padding-top:0}
.slcat .fold.flat .vc .stand{margin-top:2px}
.slcat .sc-name{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-family:var(--sans);font-size:14px;font-weight:600;line-height:1.25;color:var(--ink);overflow-wrap:anywhere}
.slcat .sc-disc{font-size:12px;font-weight:500;line-height:1.3;padding:2px 8px;border-radius:var(--m-r-full);background:rgba(46,125,79,.1);color:#1F5C39}
.slcat .sc-own{font-size:12px;color:var(--ink-soft)}
.slcat .sc-rec{font-size:12px;line-height:1.35;color:var(--ink-soft)}
.slcat .sc-link{font-size:12px;font-weight:500;line-height:1.35;color:var(--ink-soft)}
.slcat .sc-link.t-warn{color:#8a5a12}
.slcat .sc-link.t-danger{color:#a3342b}
.slcat .sc-link.t-ok{color:var(--sl-ok)}
html.dark .slcat .sc-link.t-warn{color:rgb(var(--ramp-gold-deep))}
html.dark .slcat .sc-link.t-danger{color:rgb(var(--color-danger))}
html.dark .slcat .sc-link.t-ok{color:rgb(var(--color-ok))}
.slcat .sc-price{font-size:12.5px;font-weight:500;color:var(--m-orange-2,var(--gold-deep))}
.slcat .sc-price.none{color:var(--ink-soft);font-weight:400}
.slcat .sc-inc{display:flex;align-items:flex-start;gap:4px;font-size:12px;font-weight:500;line-height:1.35;color:var(--sl-ok)}
.slcat .sc-inc>svg,.slcat .sc-not>svg{flex:none;margin-top:2px}
.slcat .sc-not{display:flex;align-items:flex-start;gap:4px;font-size:12px;line-height:1.35;padding:3px 8px;border-radius:var(--m-r-xs);background:rgba(169,131,75,.16);color:#6F5A2E}
.slcat .sc-gift{display:flex;align-items:center;gap:4px;margin:0;font-size:12px;line-height:1.35;color:var(--m-orange-2,var(--gold-deep))}
html.dark .slcat .sc-disc{color:rgb(var(--color-ok));background:rgba(46,125,79,.18)}
html.dark .slcat .sc-inc{color:rgb(var(--color-ok))}
html.dark .slcat .sc-not{color:rgb(var(--ramp-gold-deep));background:rgba(169,131,75,.2)}
/* The sunk tiers keep their labelled dividers — laid flat, as rules. */
.slcat .fold.flat .raildiv{align-self:auto;padding:6px 0 0}
.slcat .fold.flat .raildiv>span{display:block;width:100%;writing-mode:horizontal-tb;transform:none;border-left:0;border-top:0.5px solid rgba(169,131,75,.42);padding:7px 0 0}
.slcat .fold.flat .raildiv.hard>span{border-top-color:rgba(194,78,37,.45)}
.slcat .fold.flat .arrctl{justify-content:flex-start}
.slcat .fold.flat .vcw .verbs{margin-top:0}
/* What a press came back with sits under the verb row — give it room inside
   the card instead of letting it fall onto the next one. */
.slcat .fold.flat .vcw:has(.verbs .verb-err,.verbs .verb-slot>p,.verbs .verb-slot>span){padding-bottom:36px}
/* The rail's two end tiles become one quiet line of two buttons. */
.slcat .fold.flat .act{flex:0 0 auto;display:inline-flex}
.slcat .fold.flat .act>*{min-height:44px;flex-direction:row;gap:6px;padding:0 14px;border-radius:var(--m-r-full)}
/* MORE TO COMPARE — the heading and its count on the left, the one sort
   dropdown on the right; the cards are the same service cards as above. */
.slcat .fold.flat .morehead{justify-content:space-between;flex-wrap:nowrap;padding:0 0 6px}
.slcat .fold.flat .morehead .mt{white-space:normal}
.slcat .fold.flat .mrc .mra{flex-direction:row;flex-wrap:wrap;align-items:center;gap:8px}
.slcat .fold.flat .mrnote,.slcat .fold.flat .mrerr{padding-right:0}
.slcat .morefoot{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 4px}
/* FIND v4 (owner 2026-10-29) — the count line's Clear, a card's service line, and a shop's other cards tucked under
   its first ("also <Service> · <card>"): a hairline-indented line inside the shop's place, its own price and Save. */
.slcat .mrcount{display:flex;flex-wrap:wrap;align-items:center;gap:2px 6px}
.slcat .sc-svc{font-size:12px;font-weight:500;line-height:1.3;color:var(--ink-soft)}
.slcat .cat.open>.cat-head-row [data-row-state='planned'],.slcat .cat.open>.cat-head-row [data-row-state='booked']{display:none}
.slcat .cat-svc.on{color:var(--m-orange-2,var(--gold-deep));font-weight:600}
.slcat .findbest{margin:2px 0 12px}
.slcat .findbest .fb-h{display:flex;align-items:center;gap:6px;font-size:15px;font-weight:600;color:var(--ink);padding:0 0 8px}
.slcat .findbest .fb-rail{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;padding:0 0 4px}
.slcat .findbest .fb-c{flex:0 0 min(82%,320px);scroll-snap-align:start;display:flex;flex-direction:column;gap:4px}
.slcat .findbest .fb-c>.vcw{flex:1 1 auto}
.slcat .findbest .fb-n{font-family:var(--sans);font-size:12px;letter-spacing:.11em;text-transform:uppercase;color:var(--ink-soft)}
.slcat .mralso{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:-4px 0 0 18px;padding:8px 0 8px 12px;border-left:1px solid var(--line)}
.slcat .mralso.is-dim{opacity:.6}
.slcat .mralso .mra-t{display:flex;flex-direction:column;gap:2px;min-width:0}
.slcat .mralso .mra-n{font-size:13px;font-weight:600;line-height:1.3;color:var(--ink);overflow-wrap:anywhere}
.slcat .mralso .mra-n i{font-style:normal;font-weight:500;color:var(--ink-soft)}
/* ── Level 1 · folder card (collapsible) ── */
.slcat .fold{margin:0 0 10px;background:var(--card);border:1px solid var(--edge);border-radius: var(--m-r-md);overflow:hidden;box-shadow:var(--edge-lift);transition:box-shadow .3s var(--ease),border-color .3s var(--ease)}
.slcat .fold.open{box-shadow:var(--edge-lift-open);border-color:rgba(30,26,18,.28)}
.slcat .fold-head{width:100%;display:flex;align-items:center;justify-content:space-between;gap:12px;background:transparent;border:0;cursor:pointer;padding:13px 16px;font:inherit;text-align:left;min-height:48px}
/* Folder head LEFT — icon + name. min-width:0 so the name can still ellipsis
   when the summary pills on the right are wide (mobile). */
.slcat .fold-l{display:flex;align-items:center;gap:10px;min-width:0;flex:1 1 auto}
.slcat .fold-ic{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;flex:0 0 auto;border-radius:var(--m-r-full);background:rgba(169,131,75,.1);color:var(--gold-deep);transition:background .22s var(--ease)}
.slcat .fold.open .fold-ic{background:rgba(169,131,75,.2)}
/* Deliberately NOT truncated: the long folder names ("Insurance & Protection",
   "Logistics & Safety") must stay readable on a narrow phone, so the name keeps
   its shipped WRAPPING behaviour. '.fold-l' carries min-width:0 so the flex
   shrink that makes that wrap possible still happens with the icon present. */
.slcat .fold-nm{font-family:var(--sans);font-style:normal;font-size:18px;font-weight:600;color:var(--ink);line-height:1.15;letter-spacing:.01em;min-width:0}
.slcat .fold.open .fold-nm{color:var(--mulberry)}
.slcat .fold-rt{display:flex;align-items:center;gap:11px;flex:0 0 auto}
.slcat .fold-meta{font-family:var(--sans);font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:var(--ink-soft)}
.slcat .fold-meta.has{color:var(--gold-deep)}
.slcat .fold-chev{color:var(--ink-soft);transition:transform .24s var(--ease),color .24s var(--ease);flex:0 0 auto}
.slcat .fold.open .fold-chev{transform:rotate(180deg);color:var(--mulberry)}

/* ── Level 2 · category rows inside an open folder (connecting rail) ── */
.slcat .fold-body{position:relative;padding:0 0 8px}
.slcat .fold-body::before{content:'';position:absolute;left:22px;top:0;bottom:14px;width:2px;background:rgba(30, 26, 18,.16);border-radius: var(--m-r-xs);pointer-events:none}
/* smooth expand/collapse (2026-07-10): the body is ALWAYS mounted inside a
   grid-rows wrapper, so toggling the parent's .open class animates height 0fr↔1fr
   BOTH ways. overflow clips the body while collapsing; a delayed visibility flip
   pulls collapsed content out of the tab order without cutting the animation. */
/* ⚠ 'grid-template-columns:minmax(0,1fr)' is LOAD-BEARING (PRs #3799/#3801) —
   it is what stops a wide child (the supplier rail, a long name) from blowing the
   row out horizontally on mobile. Never drop it when tuning this transition.
   Duration tightened .3s → .24s (2026-07-28) so the expand reads as quick on a
   phone; the technique and the track values are untouched. */
.slcat .fold-collapse,.slcat .cat-collapse{display:grid;grid-template-rows:0fr;grid-template-columns:minmax(0,1fr);transition:grid-template-rows .24s var(--ease)}
.slcat .fold.open .fold-collapse,.slcat .cat.open .cat-collapse{grid-template-rows:1fr}
.slcat .fold-collapse>.fold-body,.slcat .cat-collapse>.cat-body{overflow:hidden;min-height:0;min-width:0;opacity:.4;visibility:hidden;transition:opacity .2s var(--ease),visibility 0s .24s}
.slcat .fold.open .fold-body,.slcat .cat.open .cat-body{opacity:1;visibility:visible;transition:opacity .2s var(--ease),visibility 0s 0s}
@media (prefers-reduced-motion:reduce){.slcat .fold-collapse,.slcat .cat-collapse,.slcat .fold-collapse>.fold-body,.slcat .cat-collapse>.cat-body{transition:none}}
.slcat .cat{margin:0 14px 0 34px;border-top:1px solid var(--line-soft)}
.slcat .fold-body .cat:first-child{border-top:0}
/* ── Deep-link landing offset (2026-07-29) ──────────────────────────────────
   '#slfold-*' (folder card) and '#sltile-*' (leaf category row) are the two
   anchors every "jump me to that category" doorway aims at, always with
   block:'start'. Flush at the top of the viewport tucks the row UNDER the
   sticky chrome, so each anchor carries its own clearance instead:

     • MOBILE (<1024px) — the shared top bar is back on this page (owner
       2026-10-05; it used to be hidden here) and it REVEALS on an upward
       scroll, so the anchor clears the bar's own measured height ('--fd-bar')
       plus 14px of breathing room. (The bottom chrome — CustomerBottomNav +
       CustomerSectionSubnav — sits BELOW the landed row and so cannot cover it;
       the takeover already reserves its height with its own bottom padding.)
     • DESKTOP (≥1024px) — '.shell-topbar' is 'sticky top-0' and REVEALS on an
       upward scroll, which is exactly the direction a doorway scrolls. 96px is
       the same clearance the takeover's own section anchors use for it
       ('ServiceSection' → 'scroll-mt-24'); one number, one reason.

   Attribute selectors, not '.cat'/'.fold', so this only ever applies to the
   rows that actually carry an anchor. */
.slcat [id^="slfold-"],.slcat [id^="sltile-"]{scroll-margin-top:calc(var(--fd-bar,56px) + 14px)}
@media (min-width:1024px){.slcat [id^="slfold-"],.slcat [id^="sltile-"]{scroll-margin-top:96px}}
.slcat .cat-head{width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;background:transparent;border:0;cursor:pointer;padding:10px 4px;font:inherit;text-align:left;min-height:42px}
/* Leaf row LEFT — icon + name. The icon is a bare glyph (no disc): the folder
   head owns the disc, so the two levels stay visually ranked. '.cat-l' carries
   the min-width:0 the row needs; '.cat-nm' keeps its own ellipsis. */
.slcat .cat-l{display:flex;align-items:center;gap:9px;min-width:0;flex:1 1 auto}
.slcat .cat-ic{display:inline-flex;flex:0 0 auto;color:var(--ink-soft);transition:color .18s var(--ease)}
.slcat .cat.open .cat-ic{color:var(--gold-deep)}
.slcat .cat-nm{font-family:var(--sans);font-weight:600;font-size:14px;color:var(--ink);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.slcat .cat.open .cat-nm{color:var(--mulberry)}
.slcat .cat-rt{display:flex;align-items:center;gap:9px;flex:0 0 auto}
.slcat .cat-count{font-family:var(--sans);font-size:12px;letter-spacing:.04em;color:rgb(var(--sn-on-accent));background:var(--mulberry);border-radius: var(--m-r-full);padding:3px 9px;font-weight:600;min-width:21px;text-align:center}
/* "saved request" icon — view/edit the couple's saved requirements for this leaf */
.slcat .cat-chev{color:var(--ink-soft);transition:transform .22s var(--ease);flex:0 0 auto}
.slcat .cat.open .cat-chev{transform:rotate(180deg);color:var(--mulberry)}
.slcat .cat-body{padding:2px 0 12px}

/* ── Level 3 · supplier carousel + find / add-manually ── */
.slcat .rail{display:flex;gap:11px;overflow-x:auto;scroll-snap-type:x mandatory;padding:4px 16px 4px 0;scrollbar-width:none}
.slcat .rail::-webkit-scrollbar{display:none}
.slcat .vc{position:relative;flex:0 0 min(206px, calc(100vw - 132px));scroll-snap-align:start;display:flex;flex-direction:column;background:var(--card);border:1px solid var(--line);border-radius: var(--m-r-md);overflow:hidden;text-decoration:none;color:inherit;transition:transform .13s cubic-bezier(.2,.7,.2,1),box-shadow .3s var(--ease)}
.slcat .vc:active{transform:scale(.98)}
.slcat .vc:hover{box-shadow:0 10px 28px -18px rgba(0,0,0,.4)}
/* selected (desktop inspector open on this supplier) — quiet gold ring, kept even
   through the card's own hover shadow (matches the other inspector consumers) */
.slcat .vc[data-inspector-selected='true'],.slcat .vc[data-inspector-selected='true']:hover{border-color:transparent;box-shadow:0 0 0 2px var(--gold),0 10px 28px -18px rgba(0,0,0,.4)}
.slcat .vc .img{height:108px;flex:0 0 108px;background:linear-gradient(135deg,#3a3f47,#565b63);display:flex;align-items:center;justify-content:center;position:relative}
.slcat .vc .img img{width:100%;height:100%;object-fit:cover}
.slcat .vc .ini{font-family:var(--sans);font-style:normal;font-size:26px;color:rgba(255,255,255,.7)}
.slcat .vc .pcorner{position:absolute;top:8px;right:8px;font-family:var(--sans);font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:rgb(var(--sn-on-accent));background:var(--mulberry);border-radius: var(--m-r-full);padding:4px 8px}
/* reason-labeled sort — the "why it's here" ribbon (top-left of the card) */
.slcat .vc .rpill{position:absolute;top:8px;left:8px;display:inline-flex;align-items:center;font-family:var(--sans);font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;border-radius:var(--m-r-full);padding:4px 8px;line-height:1}
.slcat .vc .rpill.ok{color:rgb(var(--color-cream));background:var(--gold-deep)}
.slcat .vc .rpill.soft{color:var(--ink);background:rgba(255,255,255,.82);backdrop-filter:blur(2px)}
html.dark .slcat .vc .rpill.soft{color:rgb(var(--color-ink));background:rgba(30,26,18,.7)}
/* sort toggle — pill segmented control (databerry "Brand addition / Upcoming" feel) */
.slcat .sortbar{display:flex;align-items:center;gap:9px;margin:0 0 13px;flex-wrap:wrap}
.slcat .sortbar-lbl{font-family:var(--sans);font-size:12px;letter-spacing:.13em;text-transform:uppercase;color:var(--ink-soft)}
.slcat .sortseg{display:inline-flex;gap:3px;padding:3px;background:rgba(30,26,18,.05);border:0.5px solid var(--line);border-radius:var(--m-r-full)}
.slcat .sortseg button{appearance:none;-webkit-appearance:none;border:0;cursor:pointer;font:inherit;font-family:var(--sans);font-size:12px;font-weight:600;color:var(--ink-soft);background:transparent;border-radius:var(--m-r-full);padding:6px 13px;transition:background .18s var(--ease),color .18s var(--ease),transform .12s cubic-bezier(.2,.7,.2,1)}
.slcat .sortseg button:active{transform:scale(.96)}
.slcat .sortseg button.on{color:rgb(var(--sn-on-accent));background:var(--mulberry)}
/* A lens whose driving input is missing across the bench (§15.2). Offered but
   inert: it stays visible so the couple learns what would switch it on, and
   carries that reason on hover / in its accessible name. */
.slcat .sortseg button:disabled{opacity:.42;cursor:not-allowed}
.slcat .sortseg button:disabled:active{transform:none}
/* Divides the RANKING LENSES from the two PLAIN SORTS. The separation is the
   point, not decoration: a lens is a recommendation with a reason pill, a plain
   sort is a comparator the couple asked for. */
.slcat .sortsep{width:1px;height:16px;background:var(--line);flex:0 0 auto}
html.dark .slcat .sortseg{background:rgb(var(--color-ink) / .05)}
html.dark .slcat .sortseg button.on{color:rgb(var(--color-page));background:rgb(var(--color-mulberry))}
/* bench search — client-side filter over categories + considered suppliers */
.slcat .bench-search{display:flex;align-items:center;gap:9px;margin:0 0 12px;padding:0 13px;height:42px;background:var(--card);border:1px solid var(--line);border-radius:var(--m-r-md);transition:border-color .18s var(--ease),box-shadow .18s var(--ease)}
.slcat .bench-search:focus-within{border-color:rgba(30,26,18,.28);box-shadow:0 0 0 3px rgba(30,26,18,.06)}
.slcat .bench-search svg{color:var(--ink-faint);flex:0 0 auto}
.slcat .bench-search input{flex:1;min-width:0;border:0;background:none;outline:none;font:inherit;font-family:var(--sans);font-size:14px;color:var(--ink)}
.slcat .bench-search input::placeholder{color:var(--ink-faint)}
.slcat .bench-search input::-webkit-search-cancel-button{display:none;-webkit-appearance:none}
.slcat .bench-search .bs-x{flex:0 0 auto;display:grid;place-items:center;width:40px;height:40px;margin-right:-11px;border:0;background:none;padding:0;cursor:pointer}
.slcat .bench-search .bs-x span{color:var(--ink-faint)}
.slcat .bench-empty{padding:26px 16px;text-align:center;color:var(--ink-faint);font-size:13px}
html.dark .slcat .bench-search{background:rgb(var(--color-raised))}
.slcat .vc .meta{padding:11px 13px 13px;flex:1 1 auto;display:flex;flex-direction:column;gap:5px}
.slcat .vc .vn{font-family:var(--sans);font-weight:700;font-size:13.5px;color:var(--ink);line-height:1.2}
/* The unread counter (owner 2026-09-22). Inline beside the name it belongs to,
   never absolutely positioned: a corner badge would sit on top of the card photo
   and of the existing .pcorner ("Featured" / "Asked"), which already owns that
   corner. Equal-width figures so 1 and 11 are the same width down a list.
   NOTE: no backticks anywhere in here - this comment lives INSIDE the SLCAT_CSS
   template literal, and a backtick would end the literal and make the rest of
   the stylesheet parse as code. That is exactly how this shipped broken once. */
.slcat .unrd{display:inline-flex;align-items:center;justify-content:center;
  min-width:17px;height:17px;padding:0 5px;margin-left:6px;border-radius:var(--m-r-full);
  background:var(--terracotta-700,#9c4221);color:#fff;
  font-family:var(--sans);font-weight:700;font-size:12px;line-height:1;
  font-variant-numeric:tabular-nums;vertical-align:middle;flex:0 0 auto}
.slcat .cat-l .unrd,.slcat .fold-meta .unrd{margin-left:7px}
.slcat .vc .sub{display:flex;align-items:center;gap:5px;font-family:var(--sans);font-size:12px;letter-spacing:.03em;color:var(--ink-soft)}
.slcat .vc .stars{display:flex;align-items:center;gap:3px;font-family:var(--sans);font-size:12px;color:var(--gold-deep)}
.slcat .vc .badges{display:flex;flex-wrap:wrap;gap:4px;margin-top:1px}
.slcat .vc .bdg{display:inline-flex;align-items:center;gap:3px;font-family:var(--sans);font-size:12px;letter-spacing:.02em;text-transform:uppercase;padding:3px 6px;border-radius: var(--m-r-full);background:rgba(30,26,18,.06);color:var(--ink-soft)}
.slcat .vc .bdg.verified{color:#1F5C39;background:rgba(46,125,79,.1)}
/* OUR OWN NAME WAS THE LEAST READABLE TEXT ON THE BENCH — 3.89:1, worse than
   either pairing the design review flagged, and behind no flag at all.
   --mulberry here falls back to ink, but the GLOBAL --m-mulberry wins and is
   the terracotta #C24E25, so this was terracotta on a 10% ink wash. #A83E19 is
   the same hue two steps down: 5.09:1. */
.slcat .vc .bdg.setnayan{color:#A83E19;background:rgba(30, 26, 18,.1)}
/* ── fit-badges (2026-07-09): live reach + budget checks on the bench ── */
.slcat .vc .fits{display:flex;flex-wrap:wrap;gap:4px;margin-top:1px}
.slcat .vc .fit{display:inline-flex;align-items:center;gap:3px;font-family:var(--sans);font-size:12px;letter-spacing:.02em;text-transform:uppercase;padding:3px 6px;border-radius:var(--m-r-full);font-weight:600;line-height:1}
.slcat .vc .fit.ok{color:var(--sl-ok);background:rgba(46,125,79,.1)}
.slcat .vc .fit.warn{color:#6F5A2E;background:rgba(169,131,75,.16)}
.slcat .vc .fit.muted{color:rgb(var(--color-ink) / .7);background:rgb(var(--color-ink) / .06)}
html.dark .slcat .vc .fit.ok{color:rgb(var(--color-ok));background:rgba(46,125,79,.18)}
html.dark .slcat .vc .fit.warn{color:rgb(var(--ramp-gold-deep));background:rgba(169,131,75,.2)}
.slcat .vc .price{font-family:var(--sans);font-style:normal;font-weight:600;font-size:17px;color:var(--ink);margin-top:auto;padding-top:4px}
.slcat .vc [data-price-basis-line]{margin-top:auto;padding-top:4px}
.slcat .vc [data-price-basis-line] .price{margin-top:0;padding-top:0}
.slcat .vc .incl{font-size:12px;font-weight:600;color:var(--sl-ok);margin-top:auto;padding-top:4px}
/* dashed action cards (in the rail, after the suppliers) */
.slcat .act{flex:0 0 116px;scroll-snap-align:start;display:flex}
.slcat .act>*{flex:1;min-height:182px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:8px;border-radius: var(--m-r-md);text-decoration:none;font:inherit;cursor:pointer;transition:transform .13s cubic-bezier(.2,.7,.2,1),background .2s var(--ease)}
.slcat .act>*:active{transform:scale(.97)}
.slcat .act.find>*{background:rgba(30, 26, 18,.05);border:1.5px dashed rgba(30, 26, 18,.4);color:var(--mulberry)}
.slcat .act.manual>*{background:rgba(30,26,18,.03);border:1.5px dashed var(--line);color:var(--ink-soft)}
.slcat .act .at{font-family:var(--sans);font-size:12px;letter-spacing:.1em;text-transform:uppercase;line-height:1.4;padding:0 8px}
/* empty category — Find + Add-manually share a row */
.slcat .find-set{display:flex;flex-wrap:wrap;gap:8px;padding:2px 16px 2px 0}
.slcat .fr{display:flex;align-items:center;gap:9px;flex:1 1 150px;padding:12px 14px;border-radius: var(--m-r-md);text-decoration:none;color:inherit;font:inherit;cursor:pointer;text-align:left;appearance:none;-webkit-appearance:none;transition:transform .13s cubic-bezier(.2,.7,.2,1)}
.slcat .fr:active{transform:scale(.99)}
.slcat .fr.find{border:1.5px dashed rgba(30, 26, 18,.32);background:rgba(30, 26, 18,.03)}
.slcat .fr.manual{border:1.5px dashed var(--line);background:rgba(30,26,18,.025)}
.slcat .fr .fr-i{display:inline-flex;flex:0 0 auto}
.slcat .fr.find .fr-i,.slcat .fr.find .fr-t{color:var(--mulberry)}
.slcat .fr.manual .fr-i,.slcat .fr.manual .fr-t{color:var(--ink-soft)}
.slcat .fr .fr-t{font-family:var(--sans);font-size:13px;font-weight:600}
.slcat a:focus-visible,.slcat button:focus-visible{outline:2px solid var(--gold);outline-offset:2px}

/* ── "Your plan" strip — the couple's onboarding category picks, surfaced atop
   the bench so the plan the reveal promised is one tap from acting on it ── */
/* A CARD, not a tinted box (visual parity 2026-07-28). It used to be a
   translucent ink wash on the white page, which is what read as the
   "grey-beige box" beside the white folder cards. Same paper, same edge, same
   lift as '.fold' — one surface language down the whole bench. */
.slcat .plan-strip{margin:0 0 14px;padding:13px 15px;background:var(--card);border:1px solid var(--edge);border-radius:var(--m-r-md);box-shadow:var(--edge-lift)}
.slcat .plan-eyebrow{font-family:var(--sans);font-size:12px;letter-spacing:.13em;text-transform:uppercase;color:var(--gold-deep);margin:0 0 9px;display:flex;align-items:center;gap:6px}
.slcat .plan-chips{display:flex;flex-wrap:wrap;gap:7px}
.slcat .plan-chip{display:inline-flex;align-items:center;gap:6px;padding:7px 12px;background:var(--card);border:1px solid var(--line);border-radius:var(--m-r-full);font:inherit;font-family:var(--sans);font-size:12.5px;font-weight:600;color:var(--ink);cursor:pointer;transition:border-color .18s var(--ease),transform .12s cubic-bezier(.2,.7,.2,1)}
.slcat .plan-chip:hover{border-color:rgba(30,26,18,.32)}
.slcat .plan-chip:active{transform:scale(.97)}
.slcat .plan-chip .pc-dot{width:6px;height:6px;border-radius:var(--m-r-full);background:var(--gold);flex:0 0 auto}
.slcat .plan-chip.done .pc-dot{background:var(--sl-ok)}

/* ── Coverage Strip v2 (Explore Replan PR-B · flag-gated) ──────────────────
   Same .plan-strip shell as the chip strip it upgrades — only the CONTENTS
   change: a progress ring + count in the head, icon tiles below. Structure and
   tokens follow the playable prototype; the emoji there are Lucide here. */
.slcat .cov-hd{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 4px}
.slcat .cov-hl{display:flex;align-items:center;gap:10px;min-width:0}
.slcat .cov-hl b{font-family:var(--sans);font-size:13.5px;font-weight:700;color:var(--ink)}
.slcat .cov-cnt{font-family:var(--sans);font-size:12px;color:var(--gold-deep);flex:0 0 auto}
.slcat .cov-ring{width:34px;height:34px;flex:0 0 auto}
.slcat .cov-ring circle{fill:none;stroke-width:3.4}
.slcat .cov-ring .tr{stroke:var(--line)}
.slcat .cov-ring .pr{stroke:var(--gold);stroke-linecap:round;transform:rotate(-90deg);transform-origin:center;transition:stroke-dashoffset .4s var(--ease)}
.slcat .cov-ring text{font-family:var(--sans);font-size:12px;fill:var(--gold-deep);font-weight:700}
@media (prefers-reduced-motion:reduce){.slcat .cov-ring .pr{transition:none}}
.slcat .cov-strip{display:flex;gap:10px;overflow-x:auto;padding:8px 2px 4px;scrollbar-width:none}
.slcat .cov-strip::-webkit-scrollbar{display:none}
.slcat .ctile{flex:0 0 auto;width:66px;display:flex;flex-direction:column;align-items:center;gap:5px;background:none;border:0;padding:0;font:inherit;cursor:pointer}
/* State changes (not-yet → exploring → locked → covered) animate: a tile that
   just got covered should be SEEN changing, since the couple's own tap caused
   it. transform/opacity-cheap properties plus colour — no layout animation. */
.slcat .ctile .ic{width:48px;height:48px;border-radius:var(--m-r-full);display:flex;align-items:center;justify-content:center;color:var(--ink-soft);background:var(--card);border:1.5px dashed var(--line);position:relative;transition:transform .15s var(--ease),border-color .2s var(--ease),background .2s var(--ease),color .2s var(--ease),box-shadow .2s var(--ease)}
.slcat .ctile .lb{transition:color .2s var(--ease)}
.slcat .ctile:hover .ic{transform:translateY(-2px)}
/* The app-wide 'prefers-reduced-motion' block in globals.css already forces
   every transition here to ~0ms with '!important', so this is defence in depth
   for the motion this stylesheet OWNS — it also kills the hover translate,
   which a duration override alone would leave as an instant jump. */
@media (prefers-reduced-motion:reduce){
  .slcat .ctile:hover .ic{transform:none}
  .slcat .fold-ic,.slcat .cat-ic,.slcat .ctile .ic,.slcat .ctile .lb,
  .slcat .fold-chev,.slcat .cat-chev,.slcat .fold{transition:none}
}
.slcat .ctile .lb{font-family:var(--sans);font-size:12px;line-height:1.15;text-align:center;color:var(--ink-soft);max-width:66px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.slcat .ctile.st-exploring .ic,.slcat .ctile.st-picked .ic{border-style:solid;border-color:var(--gold);background:rgba(169,131,75,.1);color:var(--gold-deep)}
.slcat .ctile.st-picked .lb{color:var(--gold-deep)}
.slcat .ctile.st-asked .ic{border-style:dashed;border-width:2px;border-color:var(--gold);background:rgba(169,131,75,.08);color:var(--gold-deep)}
.slcat .ctile.st-asked .lb{color:var(--gold-deep)}
.slcat .ctile.st-locked .ic{border-style:solid;border-width:2.5px;border-color:var(--gold);background:rgba(169,131,75,.16);color:var(--gold-deep);box-shadow:0 2px 8px rgba(169,131,75,.3)}
.slcat .ctile.st-locked .lb{color:var(--gold-deep);font-weight:700}
.slcat .ctile.st-covered .ic{border-style:solid;border-width:2.5px;border-color:var(--sl-ok);background:rgba(46,125,79,.12);color:var(--sl-ok)}
.slcat .ctile.st-covered .lb{color:var(--sl-ok);font-weight:700}
.slcat .ctile.is-next .ic{outline:2.5px solid var(--gold);outline-offset:2.5px}
.slcat .ctile .mini{position:absolute;right:-3px;bottom:-3px;min-width:17px;height:17px;padding:0 3px;border-radius:var(--m-r-full);display:flex;align-items:center;justify-content:center;font-family:var(--sans);font-size:12px;font-weight:700;color:#fff;border:2px solid var(--card)}
.slcat .ctile .mini.dn{background:var(--sl-ok)}
.slcat .ctile .mini.lk{background:var(--gold-deep)}
.slcat .ctile .mini.ak{background:var(--card);color:var(--gold-deep);border-color:var(--gold);border-style:dashed}
.slcat .ctile .mini.bd{background:var(--card);color:var(--gold-deep);border-color:var(--gold)}
.slcat .ctile .nx{position:absolute;top:-8px;left:50%;transform:translateX(-50%);font-family:var(--sans);font-size:12px;letter-spacing:.12em;background:var(--gold-deep);color:#fff;border-radius:var(--m-r-full);padding:1px 6px;font-weight:700;line-height:1.6}
/* folder-head summary pills — "● N locked · N to decide · ＋N more" */
.slcat .fsum{display:inline-flex;gap:5px;align-items:center;flex-wrap:wrap;justify-content:flex-end}
/* 10px, not 9px: at 9px mono these read as texture rather than as the counts
   they are — the reference sets them at 10.5px. */
.slcat .fsum .s{font-family:var(--sans);font-size:12px;letter-spacing:.03em;border-radius:var(--m-r-full);padding:2.5px 9px;font-weight:700;white-space:nowrap;line-height:1.5}
.slcat .fsum .s.lk{background:rgba(169,131,75,.16);color:var(--gold-text)}
.slcat .fsum .s.td{background:rgba(30,26,18,.07);color:var(--ink-soft)}
.slcat .fsum .s.ad{border:1px dashed var(--line);color:var(--ink-soft)}
.slcat .fsum .s.dn{background:rgba(46,125,79,.12);color:var(--sl-ok)}
html.dark .slcat .ctile .mini.bd{background:rgb(var(--color-raised))}
html.dark .slcat .fsum .s.td{background:rgb(var(--color-ink) / .08)}

/* ── Adaptive category set + per-category ⓘ (Explore Replan PR-C · gated) ──
   Three quiet affordances on the SHIPPED accordion, not a new surface: the ⓘ
   beside a category name, the "Not needed? Remove" line at the foot of an open
   category, and the "＋ Add to your event" chip pool at the foot of a folder.
   Every token is the bench's own — no new colour, no new type scale. */
/* The two head buttons SHRINK in their rows (2026-09-25). Each is 'width:100%' in a
   flex row beside its ⓘ (and the saved-request icon); a flex item's automatic
   minimum is its min-content, and the name inside is 'nowrap', so the head
   refused to shrink and pushed the ⓘ past the right edge of a phone — clipped.
   'min-width:0' lets the head give way; the name already ellipsises. */
.slcat .cat-head-row>.cat-head,.slcat .fold-head-row>.fold-head{min-width:0}
.slcat .cat-note{display:flex;align-items:center;justify-content:flex-end;gap:10px;flex-wrap:wrap;padding:2px 16px 0 0}
/* An error is a refusal, not an accent. This was gold #9a6a12 — the SECOND
   gold error message on these screens; the first (quote-fill) was fixed in
   #4780 and this one survived because it is written as a hex, which a
   class-name sweep cannot see. danger-700, like every other error here. */
.slcat .plan-err{font-family:var(--sans);font-size:12px;line-height:1.45;color:rgb(var(--color-danger));text-align:right;flex:1 1 200px}
.slcat .addpool{margin:10px 14px 2px 34px;padding-top:10px;border-top:1px dashed var(--line)}
.slcat .addpool .ap-t{margin:0 0 8px;font-family:var(--sans);font-size:12px;letter-spacing:.13em;text-transform:uppercase;color:var(--ink-soft)}
.slcat .addpool .ap-chips{display:flex;flex-wrap:wrap;gap:7px}
.slcat .addchip{display:inline-flex;align-items:center;gap:6px;padding:6px 11px;background:transparent;border:1px dashed var(--line);border-radius:var(--m-r-full);font:inherit;font-family:var(--sans);font-size:12px;font-weight:600;color:var(--ink-soft);cursor:pointer;transition:border-color .18s var(--ease),color .18s var(--ease),transform .12s cubic-bezier(.2,.7,.2,1)}
.slcat .addchip:hover{border-color:var(--gold);color:var(--gold-deep)}
.slcat .addchip:active{transform:scale(.97)}
.slcat .addchip[disabled]{opacity:.55;cursor:default}
.slcat .fold-empty{padding:10px 16px 2px 34px;font-size:12.5px;color:var(--ink-soft)}


/* "In your plan" marker beside a category name */
.slcat .cat-plan{display:inline-flex;align-items:center;gap:4px;font-family:var(--sans);font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--gold-text);background:rgba(169,131,75,.13);border-radius:var(--m-r-full);padding:3px 8px;font-weight:600;white-space:nowrap}
/* Free first-venue-shortlist marker (owner 2026-07-09 · Pricing.md § 00) —
   presentational chip on the venue category while its shortlist is empty */
.slcat .cat-free{display:inline-flex;align-items:center;gap:4px;font-family:var(--sans);font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--mulberry);background:rgba(30,26,18,.08);border-radius:var(--m-r-full);padding:3px 8px;font-weight:600;white-space:nowrap}

/* ── Three-action card (Explore Replan slice D · flag-gated) ────────────────
   The prototype drew these as emoji + red pills; production draws them in the
   bench's OWN language — the same var(--sans) / var(--mono) tokens, gold-deep
   accent and pill radii the rest of this stylesheet uses, with Lucide icons.
   The card itself is untouched: .vcw is a wrapper the rail sizes instead of
   .vc, so the carousel snap, coverflow width and inspector ring all behave as
   before. Flag OFF ⇒ no wrapper, no action rail, this block never matches. */
.slcat .vcw{flex:0 0 min(206px, calc(100vw - 132px));scroll-snap-align:start;display:flex;flex-direction:column;gap:6px}
.slcat .vcw>.vc{flex:1 1 auto;width:100%;min-width:0;scroll-snap-align:none}
.slcat .vacts{display:flex;flex-direction:column;gap:5px}
.slcat .vact-slot{display:flex;flex-direction:column}
.slcat .vact{display:inline-flex;align-items:center;justify-content:center;gap:5px;width:100%;padding:8px 9px;border:1px solid transparent;border-radius:var(--m-r-sm);font:inherit;font-family:var(--sans);font-size:12px;font-weight:600;line-height:1.15;text-align:center;text-decoration:none;cursor:pointer;transition:background .18s var(--ease),border-color .18s var(--ease),transform .12s cubic-bezier(.2,.7,.2,1)}
.slcat .vact:active{transform:scale(.97)}
.slcat .vact:disabled{opacity:.55;cursor:default}
.slcat .vact.primary{background:var(--mulberry);color:rgb(var(--sn-on-accent));border-color:var(--mulberry)}
.slcat .vact.ghost{background:var(--card);color:var(--ink);border-color:var(--line)}
.slcat .vact.ghost:hover{border-color:rgba(30,26,18,.3)}
.slcat .vact.quiet{background:rgba(169,131,75,.1);color:var(--gold-deep);border-color:rgba(169,131,75,.42)}
.slcat .vact.quiet:hover{background:rgba(169,131,75,.17)}
.slcat .vact.on{background:rgba(169,131,75,.14);color:var(--gold-deep);border-color:rgba(169,131,75,.42);cursor:default}
.slcat .vact.note{background:transparent;color:var(--ink-soft);border-style:dashed;border-color:var(--line);font-weight:500;font-size:12px;cursor:default;text-align:left;justify-content:flex-start}
/* Self-added supplier · inline price (owner 2026-09-20 — "they can just list
   manually"). Wears the card's own scale so it reads as one more control in
   the .vacts stack, not a form bolted on. */
.slcat .vact-inline-price{display:flex;flex-direction:column;gap:4px}
.slcat .vact-inline-price-row{display:flex;align-items:center;gap:4px;padding:5px 7px;border:1px solid var(--line);border-radius:var(--m-r-sm);background:var(--card);font-size:12px;font-weight:600;color:var(--ink)}
.slcat .vact-inline-price-row input{flex:1;min-width:0;border:0;outline:0;background:transparent;font:inherit;color:inherit;padding:2px 0}
.slcat .vact-inline-price-row input::placeholder{color:var(--ink-soft);font-weight:500}
.slcat .vact-inline-price-row button{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;flex:none;border:0;border-radius:var(--m-r-sm);background:var(--mulberry);color:rgb(var(--sn-on-accent));cursor:pointer}
.slcat .vact-inline-price-row button:disabled{opacity:.55;cursor:default}
.slcat .vact-inline-price-err{margin:0;font-family:var(--sans);font-size:12px;line-height:1.3;color:rgb(var(--color-danger))}
.slcat .vact-inline-price-more{font-family:var(--sans);font-size:12px;letter-spacing:.09em;text-transform:uppercase;color:var(--ink-soft);text-decoration:none;text-align:center;padding:2px}
.slcat .vact-inline-price-more:hover,.slcat .vact-inline-price-more:focus{color:var(--ink);text-decoration:underline}
.slcat .vact.mini{flex:0 0 auto;width:auto;padding:8px 10px;background:transparent;color:var(--ink-soft);border-color:var(--line);font-size:12px;font-weight:500}
.slcat .vact.mini:hover{color:var(--ink)}
.slcat .vact-pair{display:flex;gap:5px;align-items:stretch}
.slcat .vact-pair>.vact.on{flex:1 1 auto;min-width:0}
.slcat .vact-err{font-family:var(--sans);font-size:12px;line-height:1.3;color:#9a3325;margin:4px 0 0}
html.dark .slcat .vact-err{color:rgb(var(--color-danger))}
html.dark .slcat .vact.primary{background:rgb(var(--color-mulberry));color:rgb(var(--color-page));border-color:rgb(var(--color-mulberry))}
/* Locked names on a COLLAPSED category row (decision #8) — the row answers
   "who did we choose here?" without opening the rail. Its LOOK is the app's row
   template's second line ('FORM_ROW_SUBLINE', on the element), under the name
   (36 px disc + 12 px gap); only its place is set here (owner 2026-10-21). */
.slcat .cat-locked{display:flex;align-items:center;gap:6px;margin:-6px 0 10px 48px;padding:0;min-width:0}
.slcat .cat-locked span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.slcat .cat-locked svg{flex:0 0 auto}

/* ── Build-candidate schedule convergence · SOFT tier (PR-G1 · flag-gated) ───
   The prototype drew this as a red pill + emoji banner; production draws it in
   the bench's own language — the same .plan-strip shell geometry, var(--sans)
   / var(--mono) tokens, gold-deep accent and Lucide icons as everything above.
   Amber, never red: the supplier is fine, it is the couple's build that narrowed
   past them, and un-narrowing it is one tap away. Flag OFF ⇒ no banner, no
   .is-dim, no divider, and none of these selectors ever match. */
.slcat .convrg{display:flex;gap:10px;align-items:flex-start;margin:0 0 14px;padding:11px 13px;border:0.5px solid var(--line);border-radius:var(--m-r-md);background:rgba(30,26,18,.035)}
.slcat .convrg .cv-i{flex:0 0 auto;display:flex;color:var(--gold-deep);margin-top:1px}
.slcat .convrg .cv-b{display:flex;flex-direction:column;gap:2px;min-width:0}
.slcat .convrg .cv-b b{font-family:var(--sans);font-size:12.5px;font-weight:600;line-height:1.3;color:var(--ink)}
.slcat .convrg .cv-b span{font-family:var(--sans);font-size:12px;line-height:1.4;color:var(--ink-soft)}
.slcat .convrg.t-converged{border-color:rgba(169,131,75,.45);background:rgba(169,131,75,.1)}
.slcat .convrg.t-conflict{border-color:rgba(169,131,75,.45);background:rgba(169,131,75,.14)}
.slcat .convrg.t-conflict .cv-i,.slcat .convrg.t-converged .cv-i{color:var(--gold-deep)}
html.dark .slcat .convrg{background:rgb(var(--color-ink) / .04)}
html.dark .slcat .convrg .cv-b b{color:var(--ink)}
html.dark .slcat .convrg.t-converged,html.dark .slcat .convrg.t-conflict{background:rgba(169,131,75,.16);border-color:rgba(169,131,75,.4)}

/* The sink divider — a vertical rule INSIDE the horizontal rail, so the sunk
   cards stay in the same carousel the couple is already scrolling. */
.slcat .raildiv{flex:0 0 auto;display:flex;align-items:center;align-self:stretch;padding:0 4px;scroll-snap-align:start}
.slcat .raildiv>span{writing-mode:vertical-rl;transform:rotate(180deg);font-family:var(--sans);font-size:12px;letter-spacing:.09em;text-transform:uppercase;color:var(--gold-deep);border-left:0.5px solid rgba(169,131,75,.42);padding:8px 0 8px 7px;white-space:nowrap}

/* DIM, never removed (decision #3): the card stays viewable and its Inquire
   leg stays live — only Add-to-build and Lock stand down. */
.slcat .vcw.is-dim>.vc{opacity:.62;filter:saturate(.8)}
.slcat .vcw.is-dim:hover>.vc,.slcat .vcw.is-dim:focus-within>.vc{opacity:1;filter:none}

/* The supplier's own free days, in the same mono voice as the price/meta rows. */
.slcat .vc .freedays{display:block;font-family:var(--sans);font-size:12px;letter-spacing:.03em;line-height:1.3;color:var(--ink-soft);margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

/* The withheld build CTA — a reason, not an error. Wraps, unlike .vact.note. */
.slcat .vact.note.clash{align-items:flex-start;gap:6px;border-color:rgba(169,131,75,.42);color:var(--gold-deep);white-space:normal}
.slcat .vact.note.clash svg{flex:0 0 auto;margin-top:1px}
.slcat .vact-note-txt{display:flex;flex-direction:column;gap:1px;min-width:0;text-align:left}
.slcat .vact-note-txt b{font-weight:600;color:var(--gold-deep)}
.slcat .vact-note-txt>span{color:var(--ink-soft);font-weight:500;font-size:12px;line-height:1.35}
html.dark .slcat .vact.note.clash{color:rgb(var(--ramp-gold-deep))}

/* ── HARD tier · "Not available on your date" (PR-G2 · owner 2026-09-11) ─────
   The CTA red (rgb(var(--color-mulberry-600)) = --color-mulberry-600; #EC8A5F its dark step), where the
   soft tier is gold: gold says "your build narrowed past them", red says "they
   are taken that day". Still a reason, never an error — the card stays viewable
   and its conversation stays live. One selector per rule, so
   the-bench-is-legible.test.ts can find and measure each label. */
.slcat .raildiv.hard>span{color:rgb(var(--color-mulberry-600));border-left-color:rgba(194,78,37,.45)}
html.dark .slcat .raildiv.hard>span{color:rgb(var(--color-mulberry-600))}
.slcat .vact.note.unavailable{align-items:flex-start;gap:6px;border-color:rgba(194,78,37,.42);color:rgb(var(--color-mulberry-600));white-space:normal}
.slcat .vact.note.unavailable svg{flex:0 0 auto;margin-top:1px}
.slcat .vact.note.unavailable .vact-note-txt b{color:rgb(var(--color-mulberry-600))}
html.dark .slcat .vact.note.unavailable{color:rgb(var(--color-mulberry-600))}
html.dark .slcat .vact.note.unavailable .vact-note-txt b{color:rgb(var(--color-mulberry-600))}
/* "Hide lock, say why" — neutral ink, because a supplier saying no is an
   ordinary outcome, never an alarm (the same reason Cancelled is grey). */
.slcat .vact.note.withheld{align-items:flex-start;gap:6px;white-space:normal}
.slcat .vact.note.withheld svg{flex:0 0 auto;margin-top:1px}
.slcat .vact.note.withheld .vact-note-txt b{color:var(--ink)}
html.dark .slcat .vact-note-txt b{color:rgb(var(--ramp-gold-deep))}

html.dark .slcat .cat-free{color:rgb(var(--color-mulberry));background:rgb(var(--color-mulberry) / .14)}
/* Dark: the card IS lighter than the page here (#2A2E36 on ink-black), so the
   surface separates on its own and a black drop shadow buys nothing — both
   lifts are neutralised via the vars below, which keeps '.fold.open' free to
   change border-colour as its open cue. */
html.dark .slcat .plan-strip{background:var(--card)}
html.dark .slcat .plan-chip{background:rgb(var(--color-raised))}
/* --gold-deep (#8A6B39) is too dark to read on the dark card; the bench already
   uses #e2b968 as its dark gold everywhere else (.fit.warn, .vact.note.clash),
   so the row icons follow it rather than inventing a shade. */
/* The open cue in dark mode. '.fold.open' sets a DARK border (fine on white,
   invisible on the dark card) and its shadow is neutralised above, so without this
   an open folder in dark mode had no edge change at all. */
html.dark .slcat .fold.open{border-color:rgb(var(--color-ink) / .3)}
html.dark .slcat .fold-ic{background:rgba(226,185,104,.14);color:rgb(var(--ramp-gold-deep))}
html.dark .slcat .fold.open .fold-ic{background:rgba(226,185,104,.24)}
html.dark .slcat .cat.open .cat-ic{color:rgb(var(--ramp-gold-deep))}
html.dark .slcat{--sl-ok:rgb(var(--color-ok));--paper:var(--sn-paper);--ink:rgb(var(--color-ink));--ink-soft:rgb(var(--color-ink-3));--line:rgb(var(--color-ink) / .16);--line-soft:rgb(var(--color-ink) / .1);--card:rgb(var(--color-raised));--edge:rgb(var(--color-ink) / .16);--edge-lift:none;--edge-lift-open:none}
/* THE DARK BLOCK RE-POINTED EVERY NEUTRAL AND FORGOT THE GOLDS (2026-09-09).
   --paper, --ink, --ink-soft, --line, --card and --edge all get a dark value
   here; --gold and --gold-deep did not, so every gold thing on the bench kept a
   colour chosen to read on WHITE and put it on a near-black card. Measured:
   gold-deep on this file's own gold tints over the dark card is 2.22:1 and
   2.32:1 — worse than the light-mode failures that started this. #E2B968 is the
   value this stylesheet already uses for a dark-mode gold two lines above:
   5.95:1 and 6.21:1. --gold-text is not overridden because #5C4726 is a DARK
   ink; on a dark card it is the wrong direction entirely, so the dark rules
   below point those two labels at the light gold instead. */
html.dark .slcat{--gold:rgb(var(--ramp-gold-deep));--gold-deep:rgb(var(--ramp-gold-deep));--gold-text:rgb(var(--ramp-gold-deep));--ink-faint:rgb(var(--color-ink-3))}
/* The three tinted labels, in dark. Each was measured on ITS OWN tint over the
   dark card, not on the card: a colour on a wash of itself loses about half a
   point, which is the whole reason this family of bugs exists. */
html.dark .slcat .vc .bdg.verified{color:rgb(var(--color-ok))}
/* ⚠ NO DARK RULE FOR .bdg.setnayan HERE, DELIBERATELY. The rule five lines
   down already sets it to #C99DB0 and, being later, wins — measured 5.95:1 on
   its own tint over the dark card, which passes. A rule added here would be
   DEAD and would read to the next person as if it were doing the work. */
html.dark .slcat .fold.open .fold-nm,html.dark .slcat .cat.open .cat-nm,html.dark .slcat .act.find>*,html.dark .slcat .fr.find .fr-i,html.dark .slcat .fr.find .fr-t,html.dark .slcat .vc .bdg.setnayan{color:rgb(var(--color-mulberry))}

/* ── ROW 2 · the inline "More in {category}" rail (owner 2026-09-06) ─────────
   Deliberately QUIETER than row 1: a tinted well with a hairline top rule, so
   the considered carousel above stays the loud thing on the surface. The cards
   themselves reuse .vcw / .vc unchanged — two rows of the same kind of
   thing, seen at two distances. */
.slcat .morerow{margin-top:12px;padding:11px 0 3px;border-top:1px solid var(--line-soft);animation:slcat-mr .22s cubic-bezier(.2,.7,.2,1)}
@keyframes slcat-mr{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
.slcat .morehead{display:flex;align-items:center;gap:9px;flex-wrap:wrap;padding:0 16px 9px 0}
.slcat .morehead .mt{font-family:var(--sans);font-size:12px;letter-spacing:.11em;text-transform:uppercase;color:var(--ink-soft);white-space:nowrap}

/* The row-2 card's action pair. Save is the primary; Inquire sits beside it.
   There is no third slot, and that absence is the constraint: no Lock, no Add
   to build — the bench does not carry that machinery. */
.slcat .mrc .mra{display:flex;flex-direction:column;gap:5px}
.slcat .mrc.is-busy{opacity:.7;pointer-events:none}
.slcat .mrsaved{font-family:var(--sans);font-size:12px;letter-spacing:.03em;line-height:1.35;color:var(--sl-ok)}

/* Notes under the row: the loading line, the empty state, and the count of
   sunk cards. Said once here rather than printed on every card. */
.slcat .arrnote{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:0 16px 8px 0}
/* "Your order" — the couple's own arrangement is in force on this rail. Same
   treatment as .cat-plan, which the contrast guard already measures, so this
   label starts life on a wash that is known to carry its own text. */
.slcat .arrl{display:inline-flex;align-items:center;gap:4px;font-family:var(--sans);font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--gold-text);background:rgba(169,131,75,.13);border-radius:var(--m-r-full);padding:3px 8px;font-weight:600;white-space:nowrap}
.slcat .arrt{font-family:var(--sans);font-size:12px;letter-spacing:.04em;line-height:1.5;color:var(--ink-soft)}
/* The per-card move controls, shown only while the rail is in rearrange mode.
   The handle is the shipped proposal-maker shape (a draggable grip beside a
   drop-target row); the two arrows are the SAME move, reachable without a mouse
   or a touchscreen — a drag-only reorder is unreachable for a keyboard. */
.slcat .arrctl{display:flex;align-items:center;justify-content:center;gap:6px;padding:2px 0}
.slcat .arrh{cursor:grab;user-select:none;font-size:15px;line-height:1;color:var(--ink-soft);padding:0 2px}
.slcat .vcw.is-grabbed{opacity:.45}
.slcat .mrnote{padding:8px 16px 2px 0;font-family:var(--sans);font-size:12px;letter-spacing:.04em;line-height:1.5;color:var(--ink-soft)}
.slcat .mrerr{padding:0 16px 8px 0;font-family:var(--sans);font-size:12px;letter-spacing:.04em;line-height:1.5;color:#8C3A3A}
html.dark .slcat .mrsaved{color:rgb(var(--color-ok))}
html.dark .slcat .mrerr{color:rgb(var(--color-danger))}

/* ── A card's dates (2026-09-06) ─────────────────────────────────────────── */
/* --card, not --m-paper: the app-wide paper has no dark value, so this one
   panel stayed white in dark mode while its text inherited near-white ink —
   1.09:1, invisible. */
.slcat .fd-pop{display:block;margin:4px 0 2px;padding:7px 9px;border:1px solid rgba(169,131,75,.35);
  border-radius:var(--m-r-sm);background:var(--card)}
.slcat .fd-pop-t{display:block;font-family:var(--sans);font-size:12px;letter-spacing:.05em;
  text-transform:uppercase;color:var(--gold-text);margin-bottom:4px}
.slcat .fd-chip{display:inline-block;margin:2px 4px 0 0;padding:1px 7px;border-radius:var(--m-r-full);
  background:rgba(27,26,23,.06);font-family:var(--sans);font-size:9.5px}
.slcat .fd-out{display:block;margin-top:3px;font-size:12px;color:var(--gold-deep)}

/* ── WHERE YOU STAND ────────────────────────────────────────────────────────
   The one line this stream adds to the card, ported from the binding prototype
   (chat_interface_v4_2026-09-09.html, the "Couple . the bench" frame). Pushed
   to the BOTTOM of the meta block with margin-top:auto so the sentence sits on
   the same baseline across a rail of cards whose middles differ in height --
   which is what makes three caterers side by side actually comparable.

   COLOURS, and why these: the label and the one segment that wants the couple
   both use --gold-text, the only gold globals.css nominated for letters
   (#5C4726 light / #E2B968 dark). They sit on the plain card, NOT on a tint --
   a colour on a wash of itself loses about half a point, which is how the last
   five contrast failures on this file happened. Both pairings are pinned in
   the-bench-is-legible.test.ts and measured in both themes. */
.slcat .vc .stand{margin-top:auto;padding-top:6px;border-top:1px dashed var(--line);
  font-size:12px;line-height:1.45;color:var(--ink-soft)}
.slcat .vc .stand .lab{display:block;font-family:var(--sans);font-size:12px;letter-spacing:.12em;
  text-transform:uppercase;color:var(--gold-text);margin-bottom:2px}
.slcat .vc .stand .line{display:block}
.slcat .vc .stand b{color:var(--ink);font-weight:600}
.slcat .vc .stand b.need{color:var(--gold-text);font-weight:700}
.slcat .vc .stand .sep{color:var(--ink-faint)}

/* The roll-up. One line, full width, above every folder. The dot is the only
   ornament and it is decorative -- the count is in the text, where a screen
   reader and a colour-blind reader both get it. */
.slcat .replied{display:flex;align-items:center;gap:.6rem;border:1px solid var(--gold);
  border-radius:var(--m-r-md);padding:.55rem .8rem;background:var(--card);font-size:.84rem;
  color:var(--ink);margin:0 0 14px}
.slcat .replied .dot{width:8px;height:8px;border-radius:50%;background:var(--gold-deep);flex:none}
.slcat .replied b{font-weight:700}
.slcat .replied .who{color:var(--ink-soft)}

/* ═══ THE MODERN LOOK + DARK (owner 2026-10-11 · controller audit 2026-10-12) ═══
   Written LAST so it wins at the same weight. Three rules:
   · a FRAME only on what is pressed; what is only read sits on the page and a
     topic ends in a DIVIDER (owner 2026-10-11: "only have frames if something
     needs to be clicked like a button, separate topics with divider");
   · a supplier is a hairline ROW, not a boxed card (approval 6, 2026-10-01);
   · ONE accent token (--sn-accent) for what is on, picked or tappable — in
     both themes; dark mode must work (owner 2026-10-07 / 2026-10-11). */
.slcat{--mulberry:rgb(var(--sn-accent))}
/* 📌 The room an opened row needs to reach the top (lib/pin-room.ts) — 0 unless a landing measured it short. */
.slcat{padding-bottom:var(--pin-room,0px)}
/* the supplier row: no box; a divider between suppliers; pressed = a soft fill */
.slcat .fold.flat .vcw{border:0;border-bottom:1px solid var(--line);border-radius:0;background:none;padding:12px 0}
.slcat .fold.flat .vcw:has(>.vc:active){transform:none;border-color:var(--line);background:color-mix(in srgb,var(--ink) 5%,transparent)}
.slcat .fold.flat .vcw:has(>.vc[data-inspector-selected='true']){box-shadow:none;border-color:var(--line);background:color-mix(in srgb,rgb(var(--sn-accent)) 7%,transparent)}
/* read-only notes sit on the page, a divider under them */
.slcat .replied{border:0;border-bottom:1px solid var(--line);border-radius:0;background:none;padding:0 0 10px}
.slcat .convrg,.slcat .convrg.t-converged,.slcat .convrg.t-conflict{border:0;border-bottom:1px solid var(--line);border-radius:0;background:none;padding:0 0 11px}
.slcat .arrl{background:none;padding:0}
.slcat .fd-pop{border:0;border-left:2px solid var(--line);border-radius:0;background:none;padding:2px 0 2px 9px}
/* the small marks that say "you can tap this" are the accent */
.slcat .cat-chev,.slcat .fold-chev,.slcat .cat.open .cat-chev,.slcat .fold.open .fold-chev{color:rgb(var(--sn-accent))}
.slcat a:focus-visible,.slcat button:focus-visible{outline-color:rgb(var(--sn-accent))}
/* the pinned category head is the page's own ground, in both themes */
.slcat .fold.flat .cat.open>.cat-head-row{background:var(--sn-canvas)}
/* THE OPEN CATEGORY IS TINTED, AT EVERY WIDTH (owner 2026-10-30, final Suppliers design — the prototype's
   '.cat.open .hf .r{background:var(--pill)}'): one soft step of ink over the page's ground, opaque, so the pinned head
   still hides what scrolls under it. Tokens only — it follows the theme. */
.slcat .fold.flat .cat.open>.cat-head-row{background:color-mix(in srgb,rgb(var(--color-ink)) 5%,var(--sn-canvas))}
/* ✎ — the prototype's '.svcpick': a framed pill (it is pressed), terracotta while a service is hidden ("✎ 2 of 4").
   Its slot is on every row that has one, collapsed to nothing on a closed row and grown in on the open one — width,
   fade and a small slide from the right, at the prototype's own timing ('.cat-h .svcpick': .34s, the fade .14s late);
   on first mount it enters from the same collapsed look ('@starting-style'). */
.slcat .cat-svc-slot{display:inline-flex;flex:0 0 auto;align-items:center;max-width:220px;opacity:1;transform:none;margin-left:6px;overflow:hidden;transition:max-width .34s cubic-bezier(.2,.8,.2,1),opacity .22s ease .14s,transform .34s cubic-bezier(.2,.8,.2,1) .06s,margin .34s}
@starting-style{.slcat .cat.open .cat-svc-slot{max-width:0;opacity:0;transform:translateX(10px) scale(.86);margin-left:0}}
.slcat .cat:not(.open) .cat-svc-slot{max-width:0;opacity:0;transform:translateX(10px) scale(.86);margin-left:0;pointer-events:none;transition-delay:0s}
.slcat .cat-svc-slot .cat-svc{border:1px solid var(--line);border-radius:var(--m-r-full);background:var(--card)}
/* NAMES NEVER CUT (the prototype's '.cat.open>.cat-h .hf .tag{display:none}'): on a phone the open row makes room for
   its ✎ by dropping its state word — the list right under it says the same — so "Catering" never breaks mid-word. */
@media (max-width:1023.98px){.slcat .cat.open>.cat-head-row [data-row-state]{display:none}}
.slcat .cat-svc-slot .cat-svc.on{border-color:rgb(var(--sn-accent));color:rgb(var(--sn-accent))}
@media (prefers-reduced-motion:reduce){.slcat .cat-svc-slot{transition:none}}
/* the unread count read an undefined token (fell back to a hand-typed red) */
.slcat .unrd{background:rgb(var(--sn-accent));color:rgb(var(--sn-on-accent))}
/* colours that stayed light in dark mode → tokens with a dark value */
.slcat .sc-price,.slcat .sc-gift{color:var(--gold-deep)}
.slcat .vc .incl,.slcat .mrsaved{color:rgb(var(--color-ok))}
.slcat .vact-inline-price-err,.slcat .mrerr,.slcat .vact-err{color:rgb(var(--color-danger))}
html.dark .slcat .vc .rpill.ok{color:rgb(var(--color-page))}
html.dark .slcat .vc .bdg{background:rgb(var(--color-ink) / .1);color:var(--ink-soft)}
html.dark .slcat .vc .bdg.verified{color:rgb(var(--color-ok));background:rgba(111,207,151,.14)}
html.dark .slcat .vc .bdg.setnayan{color:rgb(var(--color-mulberry));background:rgb(var(--color-mulberry) / .14)}
html.dark .slcat .fd-chip{background:rgb(var(--color-ink) / .1)}
/* the accent in dark is the accent (the old wine #C99DB0 is retired) */
html.dark .slcat .sortseg button.on,html.dark .slcat .vact.primary{background:rgb(var(--sn-accent));border-color:rgb(var(--sn-accent));color:rgb(var(--sn-on-accent))}
html.dark .slcat .cat-free{color:rgb(var(--sn-accent));background:rgb(var(--color-mulberry) / .14)}
html.dark .slcat .fold.open .fold-nm,html.dark .slcat .cat.open .cat-nm,html.dark .slcat .act.find>*,html.dark .slcat .fr.find .fr-i,html.dark .slcat .fr.find .fr-t{color:rgb(var(--sn-accent))}
/* "More to compare" while it loads: two shimmering rows shaped like what is coming */
.slcat .mrload{display:flex;flex-direction:column;gap:12px;padding:6px 0 4px}
.slcat .mrsk{display:grid;grid-template-columns:80px minmax(0,1fr);gap:12px;align-items:start}
.slcat .mrsk-img{display:block;width:80px;height:112px;border-radius:var(--m-r-sm)}
.slcat .mrsk-lines{display:flex;flex-direction:column;gap:8px;padding-top:6px}
.slcat .mrsk-l{display:block;height:11px;border-radius:var(--m-r-full);width:80%}
.slcat .mrsk-l.short{width:45%}
.slcat .mrfirst{display:block;margin-top:8px}
/* SEARCH OR ADD (owner 2026-10-24): the last row while searching is the one button that adds what was typed. */
.slcat .bench-add{margin:4px 0 14px}
/* A note is read, not pressed: no dashed box, it sits on the page (owner 2026-10-11). */
.slcat .vact.note{border:0;padding-left:0;padding-right:0;background:none;min-height:0}
/* 🃏 CARD 14 — THE MALL CARD (owner 20 Nov 2026, "card 14 approved" · "driving distance, two across" → "straight line,
   about X km" · "Do it"; drawing https://claude.ai/artifact/752FUN4BTE16bEWmpjP6r7, section "14 in Find, with its
   buttons"). The one-screen column (.fold.flat) runs the cards two across on a phone, three on a tablet and four on a
   desktop; each snap unit is the card with its buttons under it. Sunk-tier dividers span the row. */
.slcat .fold.flat .rail{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px 10px;align-items:stretch;padding:4px 0 16px}
.slcat .fold.flat{container-type:inline-size}
@container (min-width:600px){.slcat .fold.flat .rail{grid-template-columns:repeat(3,minmax(0,1fr));gap:24px 16px}}
@container (min-width:900px){.slcat .fold.flat .rail{grid-template-columns:repeat(4,minmax(0,1fr));gap:28px 20px}}
.slcat .fold.flat .rail>.raildiv,.slcat .fold.flat .rail>:not(.vcw):not(.vc){grid-column:1/-1}
.slcat .fold.flat .vcw{min-width:0;width:auto;display:flex;flex-direction:column;gap:8px;padding:0;border:0;border-radius:0;background:none}
.slcat .fold.flat .vcw:has(>.vc:active),.slcat .fold.flat .vcw:has(>.vc[data-inspector-selected='true']){background:none}
.slcat .fold.flat .vc.mall,.slcat .fold.flat .vcw>.vc.mall,.slcat .fold.flat .vcw>[data-service-face-layout='mall']{display:flex;flex-direction:column;flex:1 0 auto;gap:0;padding:0;min-width:0;width:auto;background:rgb(var(--sn-frame-bg));border:0;border-radius:var(--sn-frame-radius);box-shadow:var(--sn-frame-shadow);overflow:hidden}
.slcat .fold.flat .vcw>.vc.mall[data-inspector-selected='true']{box-shadow:var(--sn-frame-shadow),0 0 0 2px var(--gold)}
.slcat .fold.flat .vc.mall [data-service-face-cover]>img{width:100%;height:100%;object-fit:cover}
.slcat .fold.flat .vc.mall [data-service-face-cover]>.ini{font-size:28px}
.slcat .fold.flat .vc.mall .mcorner{display:flex;flex-wrap:wrap;gap:4px}
.slcat .fold.flat .vc.mall .mcorner>.pcorner,.slcat .fold.flat .vc.mall .mcorner>.rpill{position:static;inset:auto;max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.slcat .fold.flat .vc.mall .badges{margin:0}
.slcat .fold.flat .vc.mall .unrd{margin-left:0}
.slcat .fold.flat .vc.mall .fits{margin:0}
.slcat .fold.flat .vc.mall .stand,.slcat .fold.flat .vc.mall .incl{margin:0;padding:0}
.slcat .fold.flat .vc.mall .price{font-size:19px;font-weight:800;letter-spacing:-.02em;color:var(--ink)}
.slcat .fold.flat .vc.mall [data-price-basis-line]{display:contents}
.slcat .fold.flat .vc.mall [data-price-basis-line] .price{flex:0 0 100%}
/* THE BUTTONS (DECISION_LOG "14 + buttons"): the first verb is one full-width 44 px button, then a row of equal seats,
   icon over word — two on a phone, three on a desktop. On a phone, with three or more verbs left, the second seat is
   "More", which opens the rest in place. Under 150 px wide two seats cannot hold their words: they stack. */
.slcat .fold.flat .vcw .vacts{container-type:inline-size;min-width:0}
.slcat .fold.flat .vcw .verbs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:0;flex-wrap:nowrap}
.slcat .fold.flat .vcw .verbs>*{min-width:0;width:100%}
.slcat .fold.flat .vcw .verbs>:first-child{grid-column:1/-1}
.slcat .fold.flat .vcw .verbs>:first-child,.slcat .fold.flat .vcw .verbs>:first-child>:is(a,button){min-height:44px;width:100%;justify-content:center;white-space:normal;text-align:center;text-wrap:balance}
.slcat .fold.flat .vcw .verbs>:not(:first-child),.slcat .fold.flat .vcw .verbs>.verb-slot:not(:first-child)>:is(a,button){flex-direction:column;gap:3px;min-height:52px;padding:0 4px;font-size:11.5px;line-height:1.15;justify-content:center;width:100%}
.slcat .fold.flat .vcw .verbs>.verb-slot{display:flex;flex-direction:column}
.slcat .fold.flat .vcw .verbs[data-seat-more='1']>.vmore-rest{display:none}
.slcat .fold.flat .vcw .verbs[data-seat-more='1'][data-more-open]>.vmore-rest{display:flex}
.slcat .verbs>.vmore{display:none}
.slcat .verbs>.vmore-rest{display:contents}
.slcat .fold.flat .vcw .verbs>.vmore-rest{display:flex;flex-direction:column}
.slcat .fold.flat .vcw .verbs>.vmore-rest>:is(a,button),.slcat .fold.flat .vcw .verbs>.vmore-rest>.verb-slot>:is(a,button){flex-direction:column;gap:3px;min-height:52px;padding:0 4px;font-size:11.5px;line-height:1.15;justify-content:center;width:100%}
.slcat .fold.flat .vcw .verbs[data-seat-more='1']>.vmore{display:flex}
@container (max-width:150px){.slcat .fold.flat .vcw .verbs{grid-template-columns:minmax(0,1fr)}}
@container (min-width:240px){
  .slcat .fold.flat .vcw .verbs{grid-template-columns:repeat(3,minmax(0,1fr))}
  .slcat .fold.flat .vcw .verbs[data-seat-more='1']>.vmore-rest{display:flex}
  .slcat .fold.flat .vcw .verbs[data-seat-more='1']>.vmore{display:none}
}

`;

/** Two-letter monogram fallback — delegates to the shared shop/vendor helper
 * (lib/shop-initials.ts) so "Saysay Live Band & Hosting (FIXTURE)" reads
 * "SL", never "S(". */
function initials(name: string): string {
  return shopInitials(name);
}

/**
 * The card's date block: the mono "Free: …" line, an overflow disclosure when
 * more than four days are free, and one sentence about what locking would do
 * to the couple's DATE.
 *
 * 🔑 The outcome sentence may say "sets your date" ONLY for a single viable
 * day — `dateOutcome` enforces that, mirroring `actions.ts`'s
 * `viable.length === 1`. A vendor free on several days narrows; it does not
 * settle. The binding prototype claims otherwise from a hardcoded fixture
 * string; it is wrong, and it is not the source here.
 */
function CardDateBlock({
  line,
  dates,
  name,
}: {
  line: string | null;
  dates: { parts: CardDates | null; outcome: DateOutcome } | null;
  name: string;
}) {
  const [open, setOpen] = useState(false);
  const parts = dates?.parts ?? null;
  const outcome = dates?.outcome ?? null;
  if (!line && !parts && !outcome) return null;
  return (
    <>
      {parts ? (
        <span className="freedays">
          {cardDatesInlineLine(parts)}
          {parts.hidden > 0 ? (
            <ActionButton
              tone="neutral"
              quiet
              icon={CalendarDays}
              label={`+${parts.hidden} more`}
              name={cardDatesMoreLabel(parts.hidden, name)}
              className="fd-more"
              aria-expanded={open}
              onClick={(e) => {
                // The card is an InspectorTrigger — without this the popup
                // press also opens the vendor's quick-view behind it.
                e.preventDefault();
                e.stopPropagation();
                setOpen((o) => !o);
              }}
            />
          ) : null}
        </span>
      ) : line ? (
        <span className="freedays">{line}</span>
      ) : null}
      {open && parts ? (
        <span className="fd-pop" role="group" aria-label={cardDatesPopupTitle(name)}>
          <span className="fd-pop-t">{cardDatesPopupTitle(name)}</span>
          {parts.all.map((d) => (
            <span key={d} className="fd-chip">
              {formatDayKeyLabel(d)}
            </span>
          ))}
        </span>
      ) : null}
      {outcome ? <span className="fd-out">{dateOutcomeLine(outcome)}</span> : null}
    </>
  );
}

/**
 * Long-press, module-level so one timer serves the whole bench and a second
 * press can never leave a first one armed.
 *
 * ⚠ THE MOVEMENT THRESHOLD IS THE FEATURE. Without it, every swipe of the
 * carousel that happens to linger would enter rearrange mode — which is the
 * gesture conflict this design exists to avoid, arriving from the other side.
 * A press that travels more than a few pixels is a scroll, and a scroll must
 * stay a scroll.
 */
/* The motion standard's ONE hold (350 ms, MOTION_STANDARD § 2 / § 4 #24 Long press) — was a 450 of its own. */
const LONG_PRESS_MS = HOLD_MS;
const LONG_PRESS_SLOP_PX = 8;
let longPressTimer: ReturnType<typeof setTimeout> | null = null;
let longPressOrigin: { x: number; y: number } | null = null;

function cancelLongPress(): void {
  if (longPressTimer !== null) clearTimeout(longPressTimer);
  longPressTimer = null;
  longPressOrigin = null;
}

function startLongPress(e: ReactPointerEvent, arrange: CardArrange): void {
  // Already rearranging: the press is aimed at the controls, not at entering.
  if (arrange.active) return;
  // Secondary buttons are a context menu, never a rearrange.
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  cancelLongPress();
  longPressOrigin = { x: e.clientX, y: e.clientY };
  longPressTimer = setTimeout(() => {
    longPressTimer = null;
    longPressOrigin = null;
    arrange.onEnter();
  }, LONG_PRESS_MS);
}

function cancelLongPressOnMove(e: ReactPointerEvent): void {
  if (longPressTimer === null || !longPressOrigin) return;
  const dx = Math.abs(e.clientX - longPressOrigin.x);
  const dy = Math.abs(e.clientY - longPressOrigin.y);
  if (dx > LONG_PRESS_SLOP_PX || dy > LONG_PRESS_SLOP_PX) cancelLongPress();
}

/**
 * The rearrange affordances a bench card is given while its rail is in
 * rearrange mode. Absent entirely otherwise — a card that is not being
 * rearranged renders byte-identically to how it always has.
 */
export type CardArrange = {
  /** TRUE once this rail is in rearrange mode. */
  active: boolean;
  /** Long-press entered rearrange mode. */
  onEnter: () => void;
  /** Nudge one slot. The SAME move the drag makes — see `keyboardMoveTarget`. */
  onMove: (direction: 'left' | 'right') => void;
  canLeft: boolean;
  canRight: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDropOn: () => void;
  grabbed: boolean;
  busy: boolean;
};

/**
 * WHERE YOU STAND — the standing sentence, on the card, under the free-days
 * line. The one addition this stream makes to a card that already renders
 * eleven facts.
 *
 * ⛔ IT DECIDES NOTHING. Every segment arrives already computed by
 * `lib/supplier-standing.ts`, and the rung's word comes from
 * `THREAD_STAGE_LABEL` — so a stage word outside the ladder's five cannot reach
 * a card even by a typo here, and a rung renamed on the ladder is renamed on
 * the bench for free.
 *
 * ⚠ THE WHOLE SENTENCE IS ALSO THE aria-LABEL. The segments are visually
 * distinct (quiet ink · full ink · gold for the one thing that wants the
 * couple) and a screen reader gets none of that, so it gets the sentence.
 */
function CardStanding({ standing }: { standing: SupplierStanding | null }) {
  if (!standing) return null;
  return (
    <span className="stand" aria-label={`${STANDING_LABEL}: ${standingSentence(standing)}`}>
      <span className="lab" aria-hidden>
        {STANDING_LABEL}
      </span>
      <span className="line" aria-hidden>
        {standing.segments.map((seg, i) => (
          <span key={i}>
            {i > 0 ? <span className="sep"> · </span> : null}
            {seg.kind === 'stage' ? (
              <b>
                {THREAD_STAGE_LABEL[seg.stage]}
                {seg.amountPhp == null ? '' : ` ${formatPhp(seg.amountPhp)}`}
              </b>
            ) : seg.kind === 'need' ? (
              <b className="need">{seg.text}</b>
            ) : seg.kind === 'said' ? (
              <b>{seg.text}</b>
            ) : (
              <span>{seg.text}</span>
            )}
          </span>
        ))}
      </span>
    </span>
  );
}

/**
 * THE ROLL-UP — "2 suppliers replied", one line at the top of the bench, above
 * every folder.
 *
 * 🔑 THE SAME DERIVATION, COUNTED. It reads the standings the cards below it
 * are already showing (`standingRollUp`), so it can never claim a reply no card
 * displays. Null when nobody has replied: an always-present banner is a banner
 * couples learn to skip.
 */
function BenchRollUp({ folders, standings }: { folders: ShortlistFolder[]; standings: Record<string, SupplierStanding> }) {
  // ⚠ DEDUPED BY vendorId. A supplier can sit under more than one tile (a
  // caterer who also does the dessert bar), and the roll-up counting them twice
  // would say "3 suppliers replied" over two names — a number the cards below
  // it visibly contradict.
  const seen = new Set<string>();
  const rollUp = standingRollUp(
    folders
      .flatMap((f) => f.tiles.flatMap((t) => t.vendors))
      .filter((v) => !seen.has(v.vendorId) && seen.add(v.vendorId))
      .map((v) => ({ name: v.name, standing: standings[v.vendorId] ?? null })),
  );
  if (!rollUp) return null;
  return (
    <div className="replied" role="status">
      <span className="dot" aria-hidden />
      <span>
        <b>{rollUp.headline}</b> <span className="who">— {rollUp.names.join(' · ')}</span>
      </span>
    </div>
  );
}

/* ═══ THE UNREAD BADGE ══════════════════════════════════════════════════════
   Owner 2026-09-22: *"make a badge counter on the category/ cards"*, counting
   **messages** ("1. messages").

   Carried by context rather than threaded as a prop through FIVE card call sites
   (three `<VendorCard>`, two `<InlineMoreCard>`). Two consumers, not five
   hand-offs, so a call site cannot be the one that silently forgets it.

   🔑 THE DEFAULT IS `UNREAD_UNKNOWN`, i.e. `measured: false`, DELIBERATELY. If a
   provider is ever missing, every badge disappears — it does not render "0". An
   absent provider must not be able to tell a couple their inbox is clear. */
const UnreadCtx = createContext<BenchUnread>(UNREAD_UNKNOWN);

/**
 * vendorId → where "Pay" goes, for a booked supplier with a payment DUE NOW.
 * The page builds it from the Booked body's own rows (`teamRows`), so a card's
 * Pay and that row's Pay are one derivation — a card never decides for itself
 * that something is owed. Empty → no card offers Pay (it offers "Payments").
 */
const PayDueCtx = createContext<Readonly<Record<string, string>>>({});
/** "Taken on Dec 12" — the couple's committed day, worded on the server (`takenOnWords`, lib/calendar-truth.ts).
 *  Null → no committed day: a taken card keeps "Booked that day". */
const TakenOnCtx = createContext<string | null>(null);
/**
 * vendorId → where the couple's claim link stands, for a supplier they added
 * themselves (`lib/supplier-invite-status.ts`). `undefined` = this bench was
 * not given the read (the pre-replan render, a lab without it): the card draws
 * no link line at all. `null` = the read FAILED: the card says so, because a
 * failed read must not look like "no link was ever sent".
 */
const InviteStatusCtx = createContext<InviteStatusByVendorId | undefined>(undefined);
/** 🧾 A self-added supplier's price basis (v2, owner 2026-11-13) — "₱162,000 · 120 guests agreed" and its "After they
 *  claim" line. Absent / null (a refused read) → every card draws its price as shipped. */
const PriceLineCtx = createContext<SelfAddedPriceLines | null | undefined>(undefined);

/**
 * THE SERVICE CARD A BENCH CARD WEARS (owner 2026-10-07 · PR2). On the
 * one-screen Suppliers page a card is the supplier's SERVICE CARD — cover,
 * the service's name and running offer, the price, what is included and what
 * is not — with everything the bench card already said kept under it.
 *
 *   `face`  — draw that shape. False (the default, and the pre-replan bench)
 *             leaves every card exactly as it shipped.
 *   `cards` — pick id → its card. `null` means the read FAILED: the card then
 *             says nothing about a service card. It must never fall through to
 *             "Price on request", which is a statement about the supplier.
 */
type ServiceCardLook = { face: boolean; cards: Readonly<Record<string, BenchServiceCard>> | null };
const NO_SERVICE_CARDS: ServiceCardLook = { face: false, cards: null };
const ServiceCardCtx = createContext<ServiceCardLook>(NO_SERVICE_CARDS);
/**
 * 🃏 What card 14 knows about the event (owner 20 Nov): `guests` — `events.estimated_pax`, so a per-guest card can show
 * the total for it; `askVenue` — the event has no venue pin, so the distance line asks for one instead of a number.
 * The default (no event read) draws neither.
 */
type MallEvent = { guests: number | null; askVenue: boolean };
const NO_MALL_EVENT: MallEvent = { guests: null, askVenue: false };
const MallEventCtx = createContext<MallEvent>(NO_MALL_EVENT);

/** One supplier's unread count. Shows on linked copies too — see `bench-unread.ts`. */
function UnreadBadge({ threadId }: { threadId: string | null }) {
  const n = cardUnread(useContext(UnreadCtx), threadId);
  const label = unreadBadgeLabel(n);
  if (label == null) return null;
  return (
    <span className="unrd" aria-label={unreadBadgeAria(n) ?? undefined}>
      {label}
    </span>
  );
}

/**
 * A category's or folder's unread total, counting each SUPPLIER once.
 *
 * Both heads use this one component, so a folder total and its categories cannot
 * be derived two different ways and disagree.
 */
function UnreadRollupBadge({
  vendors,
}: {
  vendors: ReadonlyArray<{ threadId: string | null; includedWith: string | null }>;
}) {
  const n = rollupUnread(vendors, useContext(UnreadCtx));
  const label = unreadBadgeLabel(n);
  if (label == null) return null;
  return (
    <span className="unrd" aria-label={unreadBadgeAria(n) ?? undefined}>
      {label}
    </span>
  );
}

function VendorCard({
  v,
  reason,
  eventId,
  tileLabel,
  tile,
  dates,
  standing,
  actions,
  unavailable = false,
  arrange,
}: {
  v: ShortlistVendor;
  /** The category's key — what the supplier sheet asks about. */
  tile?: string;
  reason?: SortReason | null;
  eventId: string;
  /** The category label — the lock modals' "for {this}" copy. */
  tileLabel: string;
  /**
   * What this card says about the vendor's dates: the inline list (capped at
   * four), the overflow count, and whether locking would SETTLE the couple's
   * date or merely narrow it. Resolved once per render by the caller, which
   * holds the build window — recomputing it here would be a second copy of the
   * intersection, free to drift from the banner and the sink drawn from the
   * same window. Null ⇒ render nothing, which is the fail-open case.
   */
  dates?: { parts: CardDates | null; outcome: DateOutcome } | null;
  /**
   * Where this supplier stands, already derived on the server. Null (the common
   * case) ⇒ nothing renders: most of the bench is suppliers the couple has
   * never written to, and a card for a stranger must not grow a sentence about
   * a conversation that does not exist.
   */
  standing?: SupplierStanding | null;
  /**
   * Explore Replan slice D — the resolved three-action set, or null when the
   * flag is OFF / nothing applies. Null keeps the pre-replan render EXACTLY:
   * a bare `InspectorTrigger`, no wrapper element, no extra DOM.
   */
  actions?: BenchCardActions | null;
  /** HARD tier (PR-G2 · 2026-09-11): drawn behind the "Not available on your
   *  date" divider. Set ONLY by the rail that sank it, so the dim and the sink
   *  are one decision (`isUnavailableOnDate`), never two. */
  unavailable?: boolean;
  /** Undefined on every surface that does not rearrange (row 2's marketplace
   *  card never does — those results are a search, not the couple's plan). */
  arrange?: CardArrange;
}) {
  // ── TAP A SELF-ADDED CARD → ITS DETAILS (owner 2026-09-21) ────────────────
  // "pressing on the card will open the details … until there is a vendor",
  // "since clicking a card will open the vendor-user connection". So: while the
  // supplier has no account (`actions.connect`), a tap opens the same one-screen
  // sheet, pre-filled, to complete or improve the purchase details. The moment
  // they claim an account, `connect` goes false and the card goes back to what
  // every vendor card does — the inspector / the connection page.
  //
  // Keyed on `actions.connect`, not on `v.marketplaceVendorId` directly, so the
  // flag-OFF render stays byte-identical (actions is null there) and ONE value
  // decides both the [Connect] button and this tap.
  const selfAdded = Boolean(actions?.connect);
  const sheetDoor = useContext(SheetDoorCtx);
  const payHrefs = useContext(PayDueCtx);
  const inviteStatuses = useContext(InviteStatusCtx);
  const priceLines = useContext(PriceLineCtx);
  // The couple's own record — and, after the claim, a per-guest booking whose total now follows the guest list
  // (its entry carries `follow`; 20271343652941). Any other Setnayan shop's card never reads this.
  const priceLine = priceLines?.[v.vendorId] ?? null;
  const basisLine = selfAdded || priceLine?.follow ? priceLine : null;
  const look = useContext(ServiceCardCtx);
  const svc = look.face ? (look.cards?.[v.vendorId] ?? null) : null;
  const mallEvent = useContext(MallEventCtx);
  const hasRecordedPrice = v.totalCostPhp != null && v.totalCostPhp > 0;
  // The recorded price, drawn ONCE (the-bench-card-keeps-everything pins it to one span) — bare as shipped, or
  // inside the price-basis line when an agreed count follows it.
  const priceEl = hasRecordedPrice ? <span className="price">{formatPhp(v.totalCostPhp)}</span> : null;
  const router = useRouter();
  const [detailsLoading, startDetails] = useTransition();
  const [details, setDetails] = useState<SelfAddedSupplierPrefill | null>(null);

  function openDetails(e: React.MouseEvent<HTMLAnchorElement>) {
    // Keep every "open elsewhere" intent the link had: a new tab, a download,
    // a non-primary button all go to the full page, exactly as before.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    loadDetails();
  }
  /** Open the couple's own record of this supplier — the card tap and the
   *  "Your record" verb are the same door. */
  function loadDetails() {
    if (detailsLoading) return;
    startDetails(async () => {
      const res = await loadSelfAddedSupplier(eventId, v.vendorId);
      if (res.status === 'ok') {
        setDetails(res.prefill);
        return;
      }
      // Could not load the details — fall back to the full page rather than
      // leave a tap that does nothing, which is the failure this repo keeps
      // finding in its own screens.
      router.push(v.href);
    });
  }

  /** A press on the card opens the supplier sheet OVER the page — drawn from
   *  what this card already holds; the page is not asked for again. */
  function openSheet(e: React.MouseEvent<HTMLAnchorElement>) {
    if (!sheetDoor || !tile) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    const booked = isBookedView(v);
    sheetDoor.open({
      vendorId: v.vendorId,
      vendorProfileId: v.marketplaceVendorId,
      name: v.name,
      nameWithheld: false,
      tile,
      categoryLabel: tileLabel,
      city: v.city,
      rating: v.rating,
      reviewCount: v.reviewCount,
      verified: v.isVerified,
      card: svc,
      cardsRead: look.cards !== null,
      coverUrl: v.photoUrl,
      stateLine: sheetStateLine({
        booked,
        asked: v.lockRequestState === 'requested',
        lockState: v.lockRequestState,
        quoteIn: standing?.needsYou === true,
        inBuild: actions?.build?.kind === 'in_build',
        hasThread: v.threadId != null,
        selfAdded: v.marketplaceVendorId == null,
      }),
      fits: sheetFits(v),
      threadId: v.threadId,
      booked,
      onPage: sheetDoor.onPage(v.marketplaceVendorId, tile),
    });
  }

  // ── EVERY PIECE OF THE CARD, BUILT ONCE ───────────────────────────────────
  // 🃏 Card 14 (owner 20 Nov, "card 14 approved" · "Do it"): on the one-screen page (`look.face`, the `.fold.flat`
  // column) the bench card wears the MALL face — `MallFaceBody`, the same body `ServiceFace layout="mall"` draws, so
  // Find and Discover show one card. The pre-replan bench keeps its shipped shape. Each piece below is built ONCE and
  // placed by whichever shape is drawn (`the-bench-card-keeps-everything.test.ts` counts them).
  const photo = v.photoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={v.photoUrl} alt="" loading="lazy" />
  ) : (
    <span className="ini">{initials(v.name)}</span>
  );
  // PR-H · "★ Chosen" is a claim about a settled booking. An ask is not
  // one, so the corner says what is true instead of borrowing the word
  // for a supplier who has not answered and may decline.
  const corner =
    isBookedView(v) ? (
      <span className="pcorner">★ Chosen</span>
    ) : v.lockRequestState === 'requested' ? (
      <span className="pcorner">Asked</span>
    ) : null;
  const reasonPill = reason && !isBookedView(v) ? <span className={`rpill ${reason.tone}`}>{reason.label}</span> : null;
  const cityEl = v.city ? (
    <span className="sub">
      <MapPin size={11} strokeWidth={1.75} aria-hidden /> {v.city}
    </span>
  ) : null;
  const ratingEl =
    v.rating != null ? (
      <span className="stars">
        <Star size={11} strokeWidth={1.75} aria-hidden /> {v.rating.toFixed(1)}
        {v.reviewCount != null ? ` · ${formatCount(v.reviewCount)}` : ''}
      </span>
    ) : typeof v.reviewCount === 'number' ? (
      // 0 reviews on a real marketplace pick — "New", never a fake
      // 0.0 (owner ruling 2026-09-11). reviewCount is only ever a known
      // number for a marketplace-linked vendor (never an off-platform /
      // manual pick, which carries no enrichment at all).
      // 📖 CYC-15b (owner 2026-11-15): "New to Setnayan" only for a shop with NO bookings; "No reviews yet" otherwise.
      <span className="stars">{v.bookedCount === 0 ? NEW_TO_SETNAYAN_LABEL : NO_REVIEWS_YET_LABEL}</span>
    ) : null;
  // On the mall face Verified is the pill on the photo (it leaves this row); Setnayan stays a badge.
  const badgesEl =
    v.isVerified || v.isSetnayan ? (
      <span className="badges">
        {v.isSetnayan ? (
          <span className="bdg setnayan">
            <Sparkles size={12} strokeWidth={2} aria-hidden /> Setnayan
          </span>
        ) : null}
        {v.isVerified && !look.face ? (
          <span className="bdg verified">
            <BadgeCheck size={12} strokeWidth={2} aria-hidden /> Verified
          </span>
        ) : null}
      </span>
    ) : null;
  // v2 (owner 2026-11-13): the card's own total, then what was agreed — "₱162,000 · 120 guests agreed" /
  // "₱30,000 · 5 hours agreed". One price span, so the bench card still draws the number exactly once.
  const recordedPrice = hasRecordedPrice ? (
    !basisLine?.follow && agreedSuffix(basisLine) ? (
      <span data-price-basis-line="">
        {priceEl}{' '}
        <span className="sc-price">· {agreedSuffix(basisLine)}</span>
      </span>
    ) : (
      priceEl
    )
  ) : null;
  // The decided after-claim line (owner 13 Nov: "Yes, follow it") — only while it is still the couple's record.
  // 👥 After the claim (20271343652941): a per-guest total follows the guest list — one line saying why.
  const recordLine =
    basisLine?.follow && hasRecordedPrice && guestFollowLine(basisLine.follow) ? (
      <span className="sc-rec" data-guest-follow="">
        {guestFollowLine(basisLine.follow)}
      </span>
    ) : basisLine && hasRecordedPrice ? (
      <span className="sc-rec" data-price-basis-after={basisLine.basis}>
        {afterClaim(basisLine.basis).line}
      </span>
    ) : null;
  // No price recorded with THIS couple yet → the service card's own price. Withheld by the shop, or never set →
  // "Price on request", and only when the cards were actually read.
  const cardPriceMissing =
    look.face && !hasRecordedPrice && !v.includedWith && !svc?.priceText
      ? selfAdded
        ? 'No price recorded'
        : look.cards
          ? PRICE_ON_REQUEST
          : null
      : null;
  // The same supplier, shown again in a category their package also covers. No price here by design — it is one
  // booking with one price, which lives on the card in the category it was added under.
  const includedWithEl = v.includedWith ? <span className="incl">Included with {v.includedWith}</span> : null;
  // PR-G1 — the vendor's own free days inside the couple's date window, in the bench's mono voice. Renders only when
  // there IS a signal; a calendar we could not read stays silent rather than guessing.
  const datesEl = <CardDateBlock line={v.freeDaysLine} dates={dates ?? null} name={v.name} />;
  // A supplier the couple added themselves: what they typed is THEIR RECORD, not a booking — and where their claim
  // link stands (owner 2026-10-10: the couple is told when the supplier declines or never answers). Only drawn in the
  // one-screen shape, for a self-added card.
  const ownRecordEl =
    look.face && selfAdded ? (
      <span className="sc-rec" data-own-record="">
        {ownRecordLine(isBookedView(v))}
      </span>
    ) : null;
  // …and once they have joined through it the card is no longer self-added, but it still says where this shop came from.
  const inviteEl =
    look.face && inviteStatuses !== undefined && (selfAdded || inviteStatuses?.[v.vendorId]?.key === 'joined') ? (
      inviteStatuses === null ? (
        <span className="sc-link" data-invite-status="unread">
          {INVITE_STATUS_UNREAD_LINE}
        </span>
      ) : inviteStatuses[v.vendorId] ? (
        <span className={`sc-link t-${inviteStatuses[v.vendorId]!.tone}`} data-invite-status={inviteStatuses[v.vendorId]!.key}>
          {inviteStatuses[v.vendorId]!.key === 'joined' ? joinedLine(svc != null) : inviteStatuses[v.vendorId]!.line}
        </span>
      ) : null
    ) : null;
  // Where you stand — the last line of the meta block, under the dates. The couple's eye lands on the photo, then
  // the name, then this.
  const standingEl = <CardStanding standing={standing ?? null} />;
  const fitEl = <FitBadges v={v} />;
  const unreadEl = <UnreadBadge threadId={v.threadId} />;
  // 📍 Card 14: "about N km from your venue" — straight line from the shop's nearest place (HQ or a live branch) to
  // the event's venue (page.tsx). No venue → the line asks for one; no shop place → nothing.
  const distanceLine = look.face ? aboutKmLine(v.distanceKm) : null;

  const card = (
    // Desktop inspector trigger (Merkado phase 3): at ≥xl a plain click opens the
    // vendor's quick-view in the sticky inspector column instead of navigating;
    // below xl and on modified / new-tab clicks it stays a plain link to `v.href`
    // (the vendor's existing detail room). `?inspect=v:<vendorId>` selects it.
    <InspectorTrigger
      inspectId={`v:${v.vendorId}`}
      href={v.href}
      className={look.face ? 'vc mall' : 'vc'}
      // Replaces the trigger's own click (its props spread AFTER it) — only for
      // a self-added supplier. Every other card keeps the inspector untouched.
      {...(selfAdded ? { onClick: openDetails, 'aria-busy': detailsLoading || undefined }
        : sheetDoor && tile
          ? { onClick: openSheet, 'aria-haspopup': svc?.detailsHref ? undefined : ('dialog' as const) }
          : {})}
    >
      {look.face ? (
        <MallFaceBody
          cover={photo}
          coverCorner={corner || reasonPill ? <span className="mcorner">{corner}{reasonPill}</span> : null}
          verified={v.isVerified === true}
          shop={{ name: v.name, href: null, logoUrl: null }}
          city={v.city}
          name={svc?.name ?? tileLabel}
          discount={hasRecordedPrice ? null : (svc?.discountBadge ?? null)}
          price={
            hasRecordedPrice || v.includedWith || !svc?.priceText
              ? null
              : mallPrice({ perGuest: svc.perGuest ?? null, guests: mallEvent.guests, price: svc.priceText, priceNote: null })
          }
          priceSlot={recordedPrice}
          priceMissing={cardPriceMissing}
          rating={ratingEl}
          shopMark={unreadEl}
          extra={
            <>
              {selfAdded ? <span className="sc-own">added by you</span> : null}
              {badgesEl}
              {recordLine}
              {includedWithEl}
              {ownRecordEl}
              {inviteEl}
              {standingEl}
            </>
          }
          lines={
            <>
              {fitEl}
              {datesEl}
            </>
          }
          distance={distanceLine}
          askVenue={mallEvent.askVenue}
        />
      ) : (
        <>
          <span className="img">
            {photo}
            {corner}
            {reasonPill}
          </span>
          <span className="meta">
            <span className="vn">{v.name}</span>
            {unreadEl}
            {cityEl}
            {ratingEl}
            {badgesEl}
            {fitEl}
            {recordedPrice}
            {recordLine}
            {includedWithEl}
            {datesEl}
            {standingEl}
          </span>
        </>
      )}
    </InspectorTrigger>
  );
  // Flag OFF (or nothing to offer) → the card is the whole render, unwrapped,
  // exactly as it shipped. Only when there ARE actions does the rail item
  // become a wrapper: `.vcw` takes over the carousel sizing + snap so `.vc`
  // keeps its look and the actions sit beneath it, inside the same snap unit.
  // ⚠ `connect` IS AN ACTION TOO (2026-09-21). This check predates it, and a
  // LOCKED self-added supplier has no build, inquiry, lock or withdraw — only
  // [Connect]. Without the last clause the row is judged empty and never
  // rendered, so the portal would have been missing on exactly the card it was
  // built for, while every resolver test passed. `bench-connect-reaches-the-card
  // .test.ts` pins this clause.
  // ⚠ ON THE ONE-SCREEN PAGE EVERY CARD HAS VERBS (`cardVerbs` — a booked
  // supplier with no conversation still gets Payments · Workspace, a saved one
  // still gets Remove), so `look.face` never takes the bare branch.
  if (
    !actions ||
    (!look.face &&
      !actions.build &&
      !actions.inquiry &&
      !actions.lockGroupId &&
      !actions.withdraw &&
      !actions.connect)
  ) {
    // A clashing card with nothing to offer still sits behind the divider, so
    // it still reads as sunk. (`buildFit` is only ever populated under the flag,
    // so this branch cannot fire in pre-replan production.)
    const told = v.notYetVerified ? <NotYetVerifiedThreadLine renewing={v.papersRenewing} /> : null;
    return v.buildFit === 'clash' || unavailable || told ? (
      <div className={`vcw${v.buildFit === 'clash' || unavailable ? ' is-dim' : ''}`}>
        {card}
        {told}
      </div>
    ) : (
      card
    );
  }
  return (
    // `.is-dim` is the SOFT tier's whole visual: a lowered card, not a removed
    // one (decision #3 — never removed, always viewable, always reversible).
    <div
      className={`vcw${v.buildFit === 'clash' || unavailable ? ' is-dim' : ''}${
        arrange?.grabbed ? ' is-grabbed' : ''
      }`}
      // ⚠ LONG-PRESS FIRST IS LOAD-BEARING, NOT A FLOURISH. This rail is a
      // horizontal snap carousel, so a card that could be dragged straight away
      // would hijack the swipe that scrolls it. The press enters a MODE;
      // ordinary swiping keeps working until it does, and keeps working after
      // it for every rail that is not in the mode.
      onPointerDown={arrange ? (e) => startLongPress(e, arrange) : undefined}
      onPointerMove={arrange ? cancelLongPressOnMove : undefined}
      onPointerUp={arrange ? cancelLongPress : undefined}
      onPointerCancel={arrange ? cancelLongPress : undefined}
      onDragOver={arrange?.active ? (e) => e.preventDefault() : undefined}
      onDrop={
        arrange?.active
          ? (e) => {
              e.preventDefault();
              arrange.onDropOn();
            }
          : undefined
      }
    >
      {arrange?.active ? (
        <div className="arrctl">
          {/* The shipped drag shape (`proposal-maker.tsx`): a draggable GRIP
              beside a drop-target row, not a draggable row. No drag library. */}
          <span
            className="arrh"
            draggable
            onDragStart={arrange.onDragStart}
            onDragEnd={arrange.onDragEnd}
            role="button"
            tabIndex={-1}
            aria-hidden
          >
            ⠿
          </span>
          {/* KEYBOARD IS NOT OPTIONAL — a drag-only reorder is unreachable
              without a mouse or a touchscreen. These two are also the whole
              touch route, because HTML5 drag-and-drop does not fire on touch
              at all. */}
          {/* Reorder (§ 9 kind 18): the arrows for anyone who cannot drag.
              The one-screen page stacks the cards, so "earlier" is up. */}
          <ActionButton
            tone="neutral"
            iconOnly
            icon={look.face ? ArrowUp : ArrowLeft}
            label="Earlier"
            name={`Move ${v.name} earlier`}
            disabled={!arrange.canLeft || arrange.busy}
            onClick={() => arrange.onMove('left')}
          />
          <ActionButton
            tone="neutral"
            iconOnly
            icon={look.face ? ArrowDown : ArrowRight}
            label="Later"
            name={`Move ${v.name} later`}
            disabled={!arrange.canRight || arrange.busy}
            onClick={() => arrange.onMove('right')}
          />
        </div>
      ) : null}
      {card}
      {/* 🛡 Owner 16 Nov (36d74d48): the couple is told, never blocked — the chat head's own line, under the card (its ⓘ
          is a button, so it cannot sit inside the card's link). */}
      {v.notYetVerified ? <NotYetVerifiedThreadLine renewing={v.papersRenewing} /> : null}
      <BenchVendorActions
        actions={actions}
        eventId={eventId}
        vendorId={v.vendorId}
        vendorName={v.name}
        groupLabel={tileLabel}
        verifiedState={v.verifiedState}
        papersRenewing={v.papersRenewing}
        lockRequestExpiresAt={v.lockRequestExpiresAt}
        booked={isBookedView(v)}
        hasPrice={v.totalCostPhp != null}
        quoteIn={standing?.needsYou === true}
        payHref={payHrefs[v.vendorId] ?? null}
        workspaceHref={v.href}
        onRecord={selfAdded ? loadDetails : undefined}
      />
      {/* The details sheet a tap opens on a self-added supplier — the SAME
          one-screen sheet used to add them, in edit mode. */}
      {details ? (
        <NewManualVendorModal
          eventId={eventId}
          category={details.category}
          categoryLabel={tileLabel}
          edit={details}
          onClose={() => setDetails(null)}
          onCreated={() => {
            setDetails(null);
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * Live fit-badges on a bench card (2026-07-09). Reach + budget + date only
 * render when there's a real signal — reach hides when coords/tier are unknown
 * (never a false "out of range"), budget hides when there's no budget set or no
 * price basis, date hides unless the event has a COMMITTED date and the vendor
 * is marketplace-connected with a calendar (never a false "Booked"). Warn-only
 * by design (owner 2026-07-09): a red badge informs, it never blocks. Date-
 * availability landed 2026-07-09 as the fast-follow to reach+budget — the fit is
 * computed batched upstream (page.tsx, one calendar query for the whole bench).
 */
/**
 * 🔖 A bench supplier goes first in line (`lib/saved-first.ts`): saved (a marketplace shop on the list, not yet
 * chosen), the SAME reach read the card's badge draws in range, and free on the date. Unknown is not true.
 */
function benchSavedGoesFirst(v: ShortlistVendor): boolean {
  return savedGoesFirst({
    saved: v.status === 'considering' && v.marketplaceVendorId != null,
    inReach:
      resolveReachBadge({
        distanceKm: v.distanceKm,
        innerKm: v.innerRadiusKm,
        outerKm: v.outerRadiusKm,
        reachesVenue: v.reachesVenue,
        serviceRadiusKm: v.serviceRadiusKm,
      })?.inRange ?? null,
    freeOnDate: v.dateFit === 'free' ? true : v.dateFit == null ? null : false,
  });
}

function FitBadges({ v }: { v: ShortlistVendor }) {
  // "Taken on Dec 12" for the couple's committed day (owner 13 Nov 2026); null → "Booked that day".
  const takenOn = useContext(TakenOnCtx);
  // INNER / OUTER SERVICE RADIUS (owner 2026-07-27 · spec §17). When the vendor
  // has DECLARED both rings, their own word replaces the tier-derived reach
  // read with a three-state, money-shaped answer:
  //   inside inner → "No travel fee" · inner→outer → "Travel fee applies" ·
  //   beyond outer → "Outside their range".
  // `travelFeeVerdictForVendor` returns null whenever either ring is undeclared
  // or the distance is unknown, and the tier-derived badge below then renders
  // EXACTLY as it does today. A blank is never a penalty and never a new claim.
  // Rings on `ShortlistVendor` are ALREADY tier-clamped by the vendors page, so
  // `resolveReachBadge` is a pure threshold read. It owns the precedence
  // (declaration beats tier inference; no declaration = today's badge verbatim)
  // and the copy, so this component and the quickview inspector cannot drift.
  const badge = resolveReachBadge({
    distanceKm: v.distanceKm,
    innerKm: v.innerRadiusKm,
    outerKm: v.outerRadiusKm,
    reachesVenue: v.reachesVenue,
    serviceRadiusKm: v.serviceRadiusKm,
  });
  const reach = badge
    ? {
        cls: badge.tone,
        icon: badge.inRange ? (
          <MapPin size={9} strokeWidth={2.25} aria-hidden />
        ) : (
          <MapPinOff size={9} strokeWidth={2.25} aria-hidden />
        ),
        text: badge.text,
      }
    : null;
  const budget =
    v.budgetFit === 'fits'
      ? {
          cls: 'ok',
          icon: <Wallet size={9} strokeWidth={2.25} aria-hidden />,
          text: v.budgetEstimated ? 'Fits budget · est.' : 'Fits budget',
        }
      : v.budgetFit === 'over'
        ? {
            cls: 'warn',
            icon: <Wallet size={9} strokeWidth={2.25} aria-hidden />,
            text: v.budgetEstimated ? 'Over budget · est.' : 'Over budget',
          }
        : null;
  const date =
    v.dateFit === 'free'
      ? {
          cls: 'ok',
          icon: <CalendarCheck size={9} strokeWidth={2.25} aria-hidden />,
          text: 'Free on your date',
        }
      : v.dateFit === 'booked'
        ? {
            cls: 'warn',
            icon: <CalendarX2 size={9} strokeWidth={2.25} aria-hidden />,
            text: takenOn ?? 'Booked that day',
          }
        : v.dateFit === 'not_set'
          ? {
              // P5 calendar truth: their calendar is not set — said, never "Free" (`lib/calendar-truth.ts`).
              cls: 'muted',
              icon: <CalendarDays size={9} strokeWidth={2.25} aria-hidden />,
              text: DATE_FIT_WORDS.not_set,
            }
          : null;
  // SOFT schedule convergence (PR-G1). Amber, never red: the vendor is fine —
  // it is the couple's own build that has narrowed past them, and un-narrowing
  // it is one tap away. The badge NAMES the clashing candidate so that tap is
  // obvious. `buildFit === 'fits'` deliberately renders NOTHING: a green
  // "fits your build" on every card is noise, and the shipped "Free on your
  // date" badge already carries the positive case when there IS a date.
  const schedule =
    v.buildFit === 'clash'
      ? {
          cls: 'warn',
          icon: <CalendarX2 size={9} strokeWidth={2.25} aria-hidden />,
          text: noSharedDateBadge(v.buildClashWith),
        }
      : null;
  if (!reach && !budget && !date && !schedule) return null;
  return (
    <span className="fits">
      {reach ? (
        <span className={`fit ${reach.cls}`}>
          {reach.icon} {reach.text}
        </span>
      ) : null}
      {budget ? (
        <span className={`fit ${budget.cls}`}>
          {budget.icon} {budget.text}
        </span>
      ) : null}
      {date ? (
        <span className={`fit ${date.cls}`}>
          {date.icon} {date.text}
        </span>
      ) : null}
      {schedule ? (
        <span className={`fit ${schedule.cls}`}>
          {schedule.icon} {schedule.text}
        </span>
      ) : null}
    </span>
  );
}

/**
 * One card in ROW 2 — a marketplace vendor the couple has NOT shortlisted yet.
 *
 * It borrows row 1's `.vcw` / `.vc` chrome on purpose: the two rows are the same
 * kind of thing seen at two distances, and a second card language would make the
 * lower row read as a different product. What differs is the ACTIONS, and only
 * downward: Save and Inquire, never Lock and never Add-to-build. The bench's own
 * docblock is the authority — it is read-only about picks and "carries none of
 * the plan-group lock/build machinery … so it can't destabilise those tabs".
 * Saving to *considering* is exactly what row 1 displays, so it stays inside
 * that boundary; a Lock button here would cross it.
 */
function InlineMoreCard({
  v,
  label,
  svc,
  cardsRead,
  sunk,
  clashWith,
  saved,
  busy,
  saving = false,
  onSave,
  onUndo,
  onInquire,
  onOpen,
  serviceLabel = null,
}: {
  v: CategoryVendorResult;
  /** The card's home service, named while the list shows more than one (owner 2026-10-29, Find v4). */
  serviceLabel?: string | null;
  /** Opens this supplier's sheet — absent where the sheet is not offered. */
  onOpen?: () => void;
  label: string;
  /** This supplier's service card for the category, when they have one. Its
   *  name is EMPTY for a supplier whose real name is still withheld. */
  svc: BenchServiceCard | null;
  /** The cards were read. False ⇒ say nothing about a price. */
  cardsRead: boolean;
  /**
   * TRUE when this card shares no free day with the build. It is its OWN prop
   * and not inferred from `clashWith`: a real clash can have no single culprit
   * to name, and inferring sunkenness from the name would silently un-sink
   * exactly those cards.
   */
  sunk: boolean;
  /** The candidate named in the amber badge; null when there is no one culprit. */
  clashWith: string | null;
  saved: SavedFromMore | undefined;
  busy: boolean;
  /** Its Save is waiting on the write. */
  saving?: boolean;
  onSave: () => void;
  onUndo: () => void;
  onInquire: () => void;
}) {
  // The service card's own cover first; else the photo the search resolved.
  // No cover of its own but showcase photos → the first photo, not the shop's logo (the marketplace's C2 rule).
  const cover = svc?.coverUrl ?? svc?.photos?.[0] ?? benchCardImage(v);
  const mallEvent = useContext(MallEventCtx);
  return (
    <div className={`vcw mrc${sunk ? ' is-dim' : ''}${busy ? ' is-busy' : ''}`}>
      {/* THE ONE FACE (owner 12 Nov, "ONE SERVICE CARD, EVERYWHERE") — Find's card IS the template, and it is now drawn
          by the same component as every other service card. `.vcw` keeps the frame and the verbs below. */}
      <ServiceFace
        framed={false}
        name={svc?.name || label}
        coverUrl={cover}
        photos={svc?.photos ?? null}
        // 🃏 Card 14 (owner 20 Nov) — the same mall face the bench card above wears.
        layout="mall"
        mallPrice={
          svc?.priceText ? mallPrice({ perGuest: svc.perGuest ?? null, guests: mallEvent.guests, price: svc.priceText, priceNote: null }) : null
        }
        // No venue pin → the search measured from the region's centre, not a venue: ask for the venue instead.
        distance={mallEvent.askVenue ? null : aboutKmLine(v.distanceKm)}
        askVenue={mallEvent.askVenue}
        coverCorner={
          v.boosted ? (
            <span className="inline-block rounded-full bg-mulberry px-2 py-0.5 text-xs uppercase tracking-wide text-cream">
              Featured
            </span>
          ) : null
        }
        discount={svc?.discountBadge ?? null}
        path={serviceLabel ?? label}
        shop={{ name: v.name, href: null, logoUrl: null, verified: v.verified }}
        lines={
          <>
            {/* Hybrid anonymity — the placeholder is a taxonomy-and-city string, and without this line a couple
                reads it as a fake listing. Same sentence the full sheet shows, for the same reason. */}
            {v.nameAnonymized ? (
              <span className="text-xs text-[var(--m-slate-2)]">Real name shown after they reply</span>
            ) : null}
            {/* No stars for a shop with 0 reviews — "New", never "0.0" (owner ruling 2026-09-11). */}
            {v.rating == null && typeof v.reviewCount === 'number' ? (
              <span className="text-xs text-[var(--m-slate-2)]">{v.bookedCount === 0 ? NEW_TO_SETNAYAN_LABEL : NO_REVIEWS_YET_LABEL}</span>
            ) : null}
            {/* Constraint 2 — the SAME badge row 1 draws, from the same function. Amber, never red. */}
            {sunk ? (
              <span className="fits">
                <span className="fit warn">
                  <CalendarX2 size={9} strokeWidth={2.25} aria-hidden /> {noSharedDateBadge(clashWith)}
                </span>
              </span>
            ) : null}
          </>
        }
        city={v.city ?? null}
        rating={v.rating != null ? { avg: v.rating, count: v.reviewCount } : null}
        price={svc?.priceText ?? null}
        priceMissing={cardsRead ? PRICE_ON_REQUEST : null}
        includes={svc?.includesLine ?? null}
        notIncluded={svc?.notIncluded ?? []}
        gift={svc?.givesSetnayanGift ? <SetnayanGiftLine className="sc-gift" /> : null}
        door={onOpen ? { onOpen: () => onOpen(), label: `View ${v.name}`, hasPopup: true } : undefined}
      />
      {/* ONE row of verbs (the button rule): the main verb asks for a quote —
          which also keeps them — and the quiet one only keeps them. Once kept,
          the card says where it went and offers the way back. */}
      {saved ? (
        <div className="mra">
          <span className="mrsaved">{saved.asked ? inlineMoreAskedNote(v.name) : inlineMoreSavedNote(label)}</span>
          {saved.undoable && !saved.asked ? (
            <ActionButton tone="neutral" icon={Undo2} label={INLINE_MORE_UNDO} disabled={busy} onClick={onUndo} />
          ) : null}
        </div>
      ) : (
        <CompareVerbs busy={busy} saving={saving} onSave={onSave} onInquire={onInquire} />
      )}
    </div>
  );
}

/**
 * The verb row of a card in "More to compare". Its OWN component because the
 * row comes and goes (a kept supplier shows a note and Undo instead), and
 * `useFitRow` measures once, on mount: called from the card it would hold a
 * dead ref after an Undo and the row would never be fitted again — the fault
 * the Find thumb row shipped with ("S" for a search box).
 */
function CompareVerbs({
  busy,
  saving,
  onSave,
  onInquire,
}: {
  busy: boolean;
  /** The Save press is waiting on its write — the button says so ("Saving…", owner: a press shows what is loading). */
  saving: boolean;
  onSave: () => void;
  onInquire: () => void;
}) {
  // Buttons keep their words (owner 2026-10-12, look call 2): no fit pass — the row wraps.
  const ask = cardVerbWords('ask');
  return (
    <div className="verbs" data-compare-verbs="">
      {/* The main verb is terracotta (owner 2026-10-12, look call 1). */}
      <ActionButton tone="brand" main icon={MessageCircle} label={ask.label} disabled={busy} onClick={onInquire} />
      <ActionButton tone="neutral" icon={Bookmark} label={saving ? MORE_TO_COMPARE_SAVING : MORE_TO_COMPARE_SAVE} disabled={busy} onClick={onSave} />
    </div>
  );
}

/**
 * `redirect()` inside a server action signals itself by THROWING. Swallowing
 * that throw in a catch turns "we are sending you to sign in" into "we
 * couldn't undo that" and strands the couple on a page that will not work.
 * `deleteVendor` redirects a signed-out caller, so its catch must let this one
 * back out. Matched on the digest Next stamps, not on the class, which is not
 * exported from a stable path.
 */
function isRedirect(e: unknown): boolean {
  return (
    typeof e === 'object' &&
    e !== null &&
    'digest' in e &&
    String((e as { digest?: unknown }).digest).startsWith('NEXT_REDIRECT')
  );
}

/**
 * MORE TO COMPARE — the marketplace list under a category row (owner
 * 2026-10-07 · Suppliers PR2: "then `MORE TO COMPARE · <Count>` + ONE sort
 * dropdown … then the marketplace cards").
 *
 * It used to be something the couple opened ("Find more"), one category at a
 * time, with its state held by the bench. It is now ALWAYS under the couple's
 * own cards in an open category, so each row owns its own list: several rows
 * can be open at once (Expand all) and none of them shares a result with
 * another. Mounted only while its row is open and holds no booking — so, as
 * before, a category costs a marketplace read only when the couple looks at it.
 *
 * WHO is shown and IN WHAT ORDER is still decided elsewhere, exactly as it was:
 * `fetchInlineMoreRow` → `searchCategoryVendors` (the ladder, the anonymity
 * rule, `hideUnbookable`), then `orderInlineMoreRow` over the tail and
 * `classifyInlineMoreRow` against the SAME window the cards above were drawn
 * from. The thumb row's search reaches this list as `query` when this category
 * is the one in scope.
 */
function MoreToCompare({
  eventId,
  tile,
  label,
  hasOwn,
  query,
  benchProfileIds,
  effectiveSort,
  effectiveSortLabel,
  buildWindow,
  teamCalendarMembers,
  probeDayKeys,
  hidden,
  filters,
  onLoaded,
  onClearFilters,
  shape,
  onSeeAll,
  suggest = false,
}: {
  /** 📋 "Suggested for you" (owner 2026-11-12): three fitting cards, then ONE "Search all <Category> (N) ›" door. */
  suggest?: boolean;
  eventId: string;
  tile: string;
  label: string;
  /** The couple already has a supplier here — "More to compare", else "To compare". */
  hasOwn: boolean;
  /** The thumb row's search text while this category is in scope, else ''. */
  query: string;
  /** Marketplace profiles already on the couple's page here — never repeated. */
  benchProfileIds: readonly (string | null | undefined)[];
  effectiveSort: BenchSort;
  effectiveSortLabel: string;
  buildWindow: BuildDateWindow | null;
  teamCalendarMembers: TeamCalendarMember[];
  probeDayKeys: readonly string[];
  /** The services the row's ✎ has hidden (`FindServicesSheet`) — their cards leave this list. */
  hidden: readonly string[];
  /** ⇅ Rating for this category (`find-sort-menu.tsx`). Price only ever sorts (owner 2026-10-31, "sort only"). */
  filters: FindFilters;
  /** What the row's ✎ needs from this list's one read: the services with cards (their counts). `listed: null` = the
   *  cards could not be read. */
  onLoaded: (tile: string, info: { listed: { service: FindService; count: number }[] | null }) => void;
  /** "Clear" on the count line — Rating back to any. */
  onClearFilters: () => void;
  /** 📍 The ⇅'s "Nearest to ceremony" for this list (`sortShapeFor`) — swaps the distance the ORDER reads, never the
   *  card's own distance line. `{}` = the shipped order. */
  shape: SortShape<CategoryVendorResult>;
  /** Opens the full sheet — still the only place with filters and facets. */
  onSeeAll: () => void;
}) {
  const router = useRouter();
  const sheetDoor = useContext(SheetDoorCtx);
  // A ref, so the lab's stand-in is never a reason to ask again.
  const standInRef = useRef(useContext(MoreRowStandInCtx));
  const { groupId: moreGroupId } = benchSearchScopeForTile(tile);
  const moreTile = tile;
  // True from the first paint: the request starts in the effect below, and an
  // empty list must not say "nobody" for the frame before it has even gone.
  const [moreLoading, setMoreLoading] = useState(true);
  const [moreRows, setMoreRows] = useState<CategoryVendorResult[]>([]);
  const [moreFreeDays, setMoreFreeDays] = useState<Record<string, string[]>>({});
  // null until read, and null again if the cards could not be read.
  const [moreCards, setMoreCards] = useState<Readonly<Record<string, BenchServiceCard>> | null>(null);
  // EVERY CARD OF THE CATEGORY (owner 2026-10-29, Find v4): one row per service card, already cut to the cards free on
  // the event's date(s). Undefined = this read carried no per-card list (the lab's older stand-in) — the list then
  // draws one card per supplier as it did; `cards: null` = the cards could not be read (said, never "nobody").
  const [moreAll, setMoreAll] = useState<{
    cards: FindCardRow[] | null;
    services: FindService[];
    availability: FindAvailability;
    days: string[];
    performers: string[] | null;
  } | null>(null);
  // "Show 20 more" — how many cards are on screen (a shop is never split, so a page can run a few over).
  const [morePage, setMorePage] = useState(FIND_PAGE_CARDS);
  // Saves made from THIS list: profile id → the created event_vendors row and
  // whether it may be undone (`canUndoInlineSave` — never on a re-save). Kept
  // for the visit in the bench's store (`bench-local.ts`): the save answers in
  // place, so the page's props do not know about it, and folding the row must
  // not offer Save again. A save the page has since drawn above is dropped.
  const localStore = benchLocalStore(eventId);
  const benchLocal = useBenchLocal();
  const writes = useContext(BenchWritesStandInCtx);
  const saveWrite = writes?.save ?? saveVendorToPicks;
  const removeWrite = writes?.remove ?? deleteVendor;
  const [moreSaved, setMoreSavedState] = useState<Record<string, SavedFromMore>>(() => {
    const onPage = new Set(benchProfileIds.filter((id): id is string => Boolean(id)));
    const out: Record<string, SavedFromMore> = {};
    for (const [key, saved] of localStore.saved) {
      const [savedTile, profileId] = key.split('|');
      if (savedTile === tile && profileId && !onPage.has(profileId)) out[profileId] = saved;
    }
    return out;
  });
  const setMoreSaved = (next: (cur: Record<string, SavedFromMore>) => Record<string, SavedFromMore>) =>
    setMoreSavedState((cur) => {
      const value = next(cur);
      for (const id of Object.keys(cur)) if (!(id in value)) localStore.saved.delete(savedKey(tile, id));
      for (const [id, saved] of Object.entries(value)) localStore.saved.set(savedKey(tile, id), saved);
      return value;
    });
  // A save (or its Undo) that landed: the row above counts it now (`savedInPlaceCount`) — after the store moved.
  const savedOnce = useRef(false);
  useEffect(() => {
    if (!savedOnce.current) {
      savedOnce.current = true;
      return;
    }
    benchLocal?.savedChanged?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moreSaved]);
  // The one card mid-flight, so only ITS buttons go quiet.
  const [moreBusy, setMoreBusy] = useState<string | null>(null);
  const [moreError, setMoreError] = useState<string | null>(null);
  /* A refused Save — its own line, so the list's "· N" stays (that count hides only when the LIST could not be read). */
  const [moreRefused, setMoreRefused] = useState<{ text: string; retry?: () => void } | null>(null);
  /* The card whose Save press is waiting ("Saving…" on that one button — not an Ask that saves first). */
  const [moreSaving, setMoreSaving] = useState<string | null>(null);
  const moreFreeDaysMap = useMemo(() => new Map(Object.entries(moreFreeDays)), [moreFreeDays]);

  const moreQ = query.trim();
  // "Try again" asks once more (a failed read is never kept for the visit).
  const [moreTry, setMoreTry] = useState(0);
  useEffect(() => {
    if (!shouldRunInlineMoreQuery(moreQ)) return;
    // ONE REQUEST PER CATEGORY PER VISIT (owner 2026-10-08). Folding a row and
    // opening it again — or Expand all a second time — re-mounts this list; it
    // used to ask the marketplace again each time. What a category answered is
    // kept for the visit (a failed read is not kept: the next look asks again).
    const seenKey = `${eventId}|${moreTile}|${moreQ}`;
    const kept = MORE_SEEN.get(seenKey);
    if (kept) {
      setMoreRows(kept.results);
      setMoreFreeDays(kept.freeDaysByProfileId);
      setMoreCards(kept.serviceCardByProfileId);
      setMoreAll(allOf(kept));
      setMoreLoading(false);
      setMoreError(null);
      return;
    }
    let cancelled = false;
    setMoreLoading(true);
    setMoreError(null);
    const handle = window.setTimeout(() => {
      (standInRef.current
        ? standInRef.current({ eventId, groupId: moreGroupId, tile: moreTile, query: moreQ })
        : fetchInlineMoreRow({ eventId, groupId: moreGroupId, tile: moreTile, query: moreQ })
      )
        .then((res) => {
          MORE_SEEN.set(seenKey, res);
          if (cancelled) return;
          setMoreRows(res.results);
          setMoreFreeDays(res.freeDaysByProfileId);
          setMoreCards(res.serviceCardByProfileId);
          setMoreAll(allOf(res));
          setMoreLoading(false);
        })
        .catch(() => {
          if (cancelled) return;
          // Say so rather than showing an empty list: "nobody here" and "we
          // could not look" are different facts and only one of them is news.
          setMoreRows([]);
          setMoreFreeDays({});
          setMoreCards(null);
          setMoreAll(null);
          setMoreLoading(false);
          setMoreError(INLINE_MORE_FAILED);
        });
      // The thumb row already waited for the typing to settle.
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [eventId, moreTile, moreGroupId, moreQ, moreTry]);

  // Save from the list → the couple's *considering* list, which is what the
  // cards above show. The SAME `saveVendorToPicks` the full sheet's Add already
  // calls; no Book, no Add-to-build.
  const saveFromMore = async (v: CategoryVendorResult, pressed = false, serviceId: string | null = null): Promise<string | null> => {
    const existing = moreSaved[v.vendorProfileId];
    if (existing) return existing.eventVendorId;
    setMoreBusy(v.vendorProfileId);
    if (pressed) setMoreSaving(v.vendorProfileId);
    setMoreError(null);
    setMoreRefused(null);
    // A REFUSED SAVE IS SAID LIKE A REFUSED ADD OR REMOVE (batch-3 walk, 2026-10-13): it names the supplier, says it
    // in the page's one top toast as well as on the list, and offers Try again where trying again can help.
    const refuse = (text: string, retry: boolean) => {
      const again = retry ? () => void saveFromMore(v, true) : undefined;
      setMoreRefused({ text, retry: again });
      benchLocal?.say('bad', text, again);
    };
    try {
      const fd = new FormData();
      fd.set('vendor_profile_id', v.vendorProfileId);
      // 🔑 THE BENCH KNOWS ITS EVENT — it is in the URL. Without this the save
      // re-derived a "primary" event and could land the pick in a DIFFERENT
      // wedding than the one on screen, silently. (Measured 2026-09-08: an
      // account with two events flagged is_primary, one of them a "Movie
      // Night", where which one won was arbitrary per request.)
      fd.set('event_id', eventId);
      // …and the TILE: the save is for the shop's card in this row, not the
      // shop in general (owner's test round 1 — a two-service shop saved from
      // its second row was filed under its first, with no card recorded).
      if (moreTile) fd.set('tile', moreTile);
      // …and THE CARD pressed, when the shop has several here (owner 2026-10-29: each card keeps its own Save).
      if (serviceId) fd.set('service_id', serviceId);
      // The card answers itself ("Saved to your …"), so the action must not
      // ship a whole render of this page back (`lib/answer-in-place.ts`).
      fd.set(ANSWER_IN_PLACE_FIELD, '1');
      const res = await saveWrite(fd);
      if (res.status !== 'ok' && res.status !== 'already_saved') {
        // Say WHICH refusal happened where we can. The catch-all sentence
        // collapsed four distinct causes — signed out, no event, not your
        // event, and a real database error — into one, and the action knew the
        // difference every time.
        if (res.status === 'not_signed_in') refuse(INLINE_MORE_SIGNED_OUT, false);
        else if (res.status === 'not_your_event') refuse(INLINE_MORE_NOT_YOUR_EVENT, false);
        else refuse(inlineMoreSaveFailed(v.name), true);
        return null;
      }
      setMoreSaved((cur) => ({
        ...cur,
        [v.vendorProfileId]: {
          eventVendorId: res.eventVendorId,
          undoable: canUndoInlineSave(res.status),
        },
      }));
      // A PRESS ANSWERS AT ONCE (owner 2026-10-12): no page refresh. The card
      // says where the supplier went; the cards above, and the Build and
      // Booked bodies, catch up on the bench's ONE owed refresh.
      if (res.status === 'ok') markBenchDirty(eventId);
      return res.eventVendorId;
    } catch {
      refuse(inlineMoreSaveFailed(v.name), true);
      return null;
    } finally {
      setMoreBusy(null);
      if (pressed) setMoreSaving(null);
    }
  };

  // The undo for a mis-tap. `deleteVendor` refuses a booked row on the server,
  // which can never be the case one tap after a save.
  const undoFromMore = async (v: CategoryVendorResult) => {
    const saved = moreSaved[v.vendorProfileId];
    if (!saved?.undoable) return;
    setMoreBusy(v.vendorProfileId);
    setMoreError(null);
    try {
      const fd = new FormData();
      fd.set('event_id', eventId);
      fd.set('vendor_id', saved.eventVendorId);
      fd.set(ANSWER_IN_PLACE_FIELD, '1');
      await removeWrite(fd);
      setMoreSaved((cur) => {
        const next = { ...cur };
        delete next[v.vendorProfileId];
        return next;
      });
      // If the page has since drawn them above (a refresh landed between the
      // save and the undo), that card leaves too. Marks the debt either way.
      if (benchLocal) benchLocal.removeInPlace(saved.eventVendorId);
      else markBenchDirty(eventId);
    } catch (e) {
      if (isRedirect(e)) throw e;
      setMoreError(INLINE_MORE_UNDO_FAILED);
    } finally {
      setMoreBusy(null);
    }
  };

  // Ask for a quote. A thread is opened against a pick (`contactShortlistVendor`
  // resolves `event_vendors` and that read is what authorises the call), so a
  // supplier the couple has never saved is saved first. Not a smuggled side
  // effect: asking IS how a supplier joins the couple's list.
  const inquireFromMore = async (v: CategoryVendorResult) => {
    const vendorId = await saveFromMore(v);
    if (!vendorId) return;
    // The card says the ASK, not the save, from here on (walk 13 Nov 2026 — "Saved to Mobile Bar." read over a sent
    // ask while the chat opened). A refused ask puts the save's own words back.
    const markAsked = (asked: boolean) =>
      setMoreSaved((cur) => (cur[v.vendorProfileId] ? { ...cur, [v.vendorProfileId]: { ...cur[v.vendorProfileId]!, asked } } : cur));
    markAsked(true);
    setMoreBusy(v.vendorProfileId);
    try {
      const res = await contactShortlistVendor({ eventId, vendorId });
      if (res.status === 'ok') {
        router.push(`/dashboard/${res.eventId}/messages/${res.threadId}`);
        return;
      }
      markAsked(false);
      setMoreError(
        res.status === 'not_signed_in' ? INLINE_MORE_SIGNED_OUT : INLINE_MORE_INQUIRE_FAILED,
      );
    } catch {
      markAsked(false);
      setMoreError(INLINE_MORE_INQUIRE_FAILED);
    } finally {
      setMoreBusy(null);
    }
  };

  // Ordered AFTER the exclusion so the tiers the sentence names are the tiers
  // still on screen, and BEFORE the classifier so it composes exactly as the
  // cards above do: choose the order, then sink the date clashes over it.
  const moreVisible = orderInlineMoreRow(
    excludeBenchVendors(moreRows, benchProfileIds, Object.keys(moreSaved)),
    effectiveSort,
    shape.adjust,
  );
  const moreOrderNote = inlineMoreOrderNote({
    rows: moreVisible,
    mode: effectiveSort,
    modeLabel: effectiveSortLabel,
    adjust: shape.adjust,
  });
  const moreClassified = classifyInlineMoreRow({
    rows: moreVisible,
    freeDaysByProfileId: moreFreeDaysMap,
    window: buildWindow,
    members: teamCalendarMembers,
    probeDayKeys,
  });

  // ── ONE LIST, EVERY SERVICE'S CARDS (owner 2026-10-29, Find v4 → v4.5) ──────────────────────────────────────────
  // A card per service card (not per shop), a shop's cards adjacent, the ✎'s hidden services and the ⇅'s Price and
  // Rating applied here — over cards already on the page, so none of it asks the server anything.
  const visibleIds = new Set(moreVisible.map((r) => r.vendorProfileId));
  const cardsUnread = moreAll !== null && moreAll.cards === null;
  const listCards: FindCardRow[] = (
    moreAll && moreAll.cards
      ? moreAll.cards
      : moreVisible.map((r) => ({ serviceId: null, profileId: r.vendorProfileId, service: tile, card: moreCards?.[r.vendorProfileId] ?? null, fromPhp: null }))
  ).filter((c) => visibleIds.has(c.profileId));
  const services = moreAll?.services ?? [];
  const listed = servicesWithCards(services, moreAll && !cardsUnread ? listCards : null);
  const listedKey = cardsUnread ? 'unread' : listed.map((l) => `${l.service.key}:${l.count}`).join(',');
  useEffect(() => {
    if (moreLoading || moreError || !moreAll) return;
    onLoaded(tile, { listed: cardsUnread ? null : listed });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tile, listedKey, moreLoading, moreError]);
  const hiddenHere = hidden.filter((k) => listed.some((l) => l.service.key === k));
  const showing = listed.length - hiddenHere.length;
  // The card names its service while more than one is showing (owner 2026-10-29: "when All is showing").
  const nameService = showing > 1;
  const labelOf = (key: string) => services.find((x) => x.key === key)?.label ?? label;
  const keepCard = (c: FindCardRow, row: CategoryVendorResult) =>
    !hiddenHere.includes(c.service) && passesFindFilters(c, row, filters);
  const order = services.map((x) => x.key);
  const clashOf = new Map(moreClassified.clashes.map((c) => [c.row.vendorProfileId, c.clashWith]));
  const clusters: (FindCluster<CategoryVendorResult> & { sunk: boolean })[] = [
    ...clusterCards(moreClassified.fits.map((f) => f.row), listCards, order, keepCard).map((c) => ({ ...c, sunk: false })),
    ...clusterCards(moreClassified.clashes.map((c) => c.row), listCards, order, keepCard).map((c) => ({ ...c, sunk: true })),
  ];
  const page = pageOfClusters(clusters, suggest ? SUGGESTED_CARDS : morePage);
  // A new look at the list starts at its first page.
  const pageKey = `${hiddenHere.join(',')}|${filters.rating}|${moreQ}|${effectiveSort}`;
  useEffect(() => setMorePage(FIND_PAGE_CARDS), [pageKey]);
  const shown = page.totalCards;
  const narrowed = filtersOn(filters) > 0 || hiddenHere.length > 0;
  // The count is a fact only once the list has been read. While it is still
  // loading for the first time, or the read failed, there is no number to say
  // — a "0" there would tell the couple nobody is in this category.
  const counted = !moreError && (!moreLoading || shown > 0);
  const card = (row: CategoryVendorResult, sunk: boolean, clashWith: string | null, c: FindCardRow) => (
    <InlineMoreCard
      key={c.serviceId ?? row.vendorProfileId}
      v={row}
      label={label}
      svc={c.card ?? (moreAll ? null : (moreCards?.[row.vendorProfileId] ?? null))}
      cardsRead={!cardsUnread && (moreAll ? true : moreCards !== null)}
      serviceLabel={nameService ? labelOf(c.service) : null}
      sunk={sunk}
      clashWith={clashWith}
      saved={moreSaved[row.vendorProfileId]}
      busy={moreBusy === row.vendorProfileId}
      saving={moreSaving === row.vendorProfileId}
      onSave={() => void saveFromMore(row, true, c.serviceId)}
      onUndo={() => void undoFromMore(row)}
      onInquire={() => void inquireFromMore(row)}
      onOpen={
        sheetDoor
          ? () =>
              sheetDoor.open({
                vendorId: moreSaved[row.vendorProfileId]?.eventVendorId ?? null,
                vendorProfileId: row.vendorProfileId,
                name: row.name,
                nameWithheld: row.nameAnonymized,
                tile,
                categoryLabel: label,
                city: row.city,
                rating: row.rating,
                reviewCount: row.reviewCount,
                verified: row.verified,
                card: c.card ?? moreCards?.[row.vendorProfileId] ?? null,
                cardsRead: moreCards !== null,
                coverUrl: benchCardImage(row),
                stateLine: null,
                fits: [],
                threadId: null,
                booked: false,
                onPage: sheetDoor.onPage(row.vendorProfileId, tile),
              })
          : undefined
      }
    />
  );
  const freeWords = moreAll ? freeOnWords(moreAll.availability, moreAll.days) : null;
  // BEST FOR YOUR EVENT — #1–#10, PERFORMERS ONLY (owner 2026-10-29), from the cards this list would show. No
  // performer → no heading and no strip. Their track record could not be read → said, never a silent absence.
  const best =
    moreAll && moreAll.performers && !cardsUnread
      ? bestForYourEvent(moreVisible, listCards, new Set(moreAll.performers), keepCard)
      : [];
  const scopeWords = servicesScopeWords(listed.map((l) => l.service), hiddenHere);
  const left = page.totalCards - page.shownCards;
  // 🧹 R3 (27 Nov): a category nobody lists, with none of the couple's own here — ONE line, no heading over nothing.
  const noneListed =
    !moreLoading && !moreError && shown === 0 && !hasOwn && !moreQ.trim() && !(narrowed && listCards.length > 0) &&
    !(moreAll?.availability === 'checked' && freeWords && moreAll.days.length > 0);
  return (
    <div className="morerow" data-more-to-compare={tile} data-find-none-listed={noneListed ? '' : undefined}>
      {noneListed ? null : (
      <div className="morehead">
        <span className="mt">
          {suggest ? SUGGESTED_HEAD : moreToCompareHeading(hasOwn)}
          {counted && !suggest ? (
            <>
              {' '}
              · <Count value={shown} id={`sup-cmp-${tile}`} /> {shown === 1 ? 'card' : 'cards'}
            </>
          ) : null}
        </span>
      </div>
      )}
      {best.length > 0 && !suggest ? (
        <section className="findbest" aria-label="Best for your event" data-find-best="">
          <div className="fb-h">
            <span>Best for your event</span>
            <Explain title="Best for your event" label="What Best for your event means" data="find-best">
              Up to ten suppliers who have already delivered events booked through Setnayan, ranked by how well they
              match your date, place, budget and guests. A supplier with no finished Setnayan event is never ranked
              here — they are all in the list below.
            </Explain>
          </div>
          <div className="fb-rail">
            {best.map(({ row, card: c }, i) => (
              <div key={c.serviceId ?? row.vendorProfileId} className="fb-c">
                <span className="fb-n">#{i + 1} match</span>
                {card(row, false, null, c)}
              </div>
            ))}
          </div>
        </section>
      ) : null}
      {moreAll && moreAll.performers === null && !cardsUnread && !moreError ? (
        <div className="mrnote" role="status" data-find-best-unread="">
          <span>We couldn&rsquo;t check who has delivered events yet, so Best for your event isn&rsquo;t shown.</span>
        </div>
      ) : null}
      {/* THE COUNT LINE (owner 2026-10-29, Find v4.2): what is shown, which services, which dates — and, while ⇅ narrows
          it, "Filters · N · Clear". The word is CARDS: it counts cards, not shops. */}
      {counted && shown > 0 ? (
        <div className="mrnote mrcount" data-find-count="">
          <span>
            {[left > 0 ? `Showing ${page.shownCards} of ${cardsWord(page.totalCards)}` : null, scopeWords || null, freeWords]
              .filter(Boolean)
              .join(' · ')}
            {filtersOn(filters) > 0 ? ` · Filters · ${filtersOn(filters)} · ` : ''}
          </span>
          {filtersOn(filters) > 0 ? (
            <ActionButton tone="neutral" quiet icon={X} label="Clear" name="Clear the filters" onClick={onClearFilters} />
          ) : null}
        </div>
      ) : null}
      {/* THE DATES COULD NOT BE CHECKED — said, with every card shown (never a silent "everyone", never "no one"). */}
      {moreAll?.availability === 'unread' && !moreError ? (
        <div className="mrerr" role="status" data-find-dates-unread="">
          We couldn&rsquo;t check who&rsquo;s free on your date — every card is shown.{' '}
          <ActionButton
            tone="neutral"
            quiet
            icon={RotateCcw}
            label="Try again"
            onClick={() => {
              MORE_SEEN.delete(`${eventId}|${moreTile}|${moreQ}`);
              setMoreTry((n) => n + 1);
            }}
          />
        </div>
      ) : null}
      {cardsUnread && !moreError ? (
        <div className="mrerr" role="status" data-find-cards-unread="">
          We couldn&rsquo;t load the service cards — services and prices aren&rsquo;t shown.
        </div>
      ) : null}
      {/* THE HONEST SENTENCE (owner 2026-09-09) — what this list IS ordered
          by, where the sort above does not reach all of it. */}
      {moreOrderNote ? (
        <div className="mrnote">
          <span>{moreOrderNote}</span>
        </div>
      ) : null}
      {moreError ? (
        <div className="mrerr" role="alert">
          {moreError}{' '}
          {moreError === INLINE_MORE_FAILED ? (
            <ActionButton tone="neutral" quiet icon={RotateCcw} label="Try again" onClick={() => setMoreTry((n) => n + 1)} />
          ) : null}
        </div>
      ) : null}
      {moreRefused ? (
        <div className="mrerr" role="alert" data-more-refused="">
          {moreRefused.text}{' '}
          {moreRefused.retry ? <ActionButton tone="neutral" quiet icon={RotateCcw} label="Try again" onClick={moreRefused.retry} /> : null}
        </div>
      ) : null}
      {moreLoading && shown === 0 ? (
        // Loading is a shimmer of what is coming (§ 9 kind 16), its words kept for a screen reader.
        <div className="mrload" role="status">
          <span className="sr-only">{INLINE_MORE_LOADING}</span>
          {[0, 1].map((i) => (
            <span key={i} aria-hidden className="mrsk">
              <span className="skeleton mrsk-img" />
              <span className="mrsk-lines">
                <span className="skeleton mrsk-l" />
                <span className="skeleton mrsk-l short" />
              </span>
            </span>
          ))}
        </div>
      ) : shown === 0 ? (
        moreError ? null : (
          <div className="mrnote" role="status">
            {/* Its first action is the thumb row's ＋ — it adds in THIS category while it is open (owner 2026-10-13:
                ONE add on Find). A list emptied by the ✎ or ⇅ says so, and how to get the cards back. */}
            <span>
              {narrowed && listCards.length > 0
                ? findNarrowedEmpty(label)
                : moreAll?.availability === 'checked' && freeWords && moreAll.days.length > 0 && !moreQ
                  ? findNoneFreeEmpty(label, freeWords)
                  : moreToCompareEmpty(label, moreQ, hasOwn)}
            </span>
            {narrowed && listCards.length > 0 && filtersOn(filters) > 0 ? (
              <ActionButton tone="neutral" quiet icon={X} label="Clear" name="Clear the filters" onClick={onClearFilters} />
            ) : null}
          </div>
        )
      ) : (
        <div className="rail" aria-busy={moreLoading || undefined}>
          {page.shown.map((cl, i) => (
            <Fragment key={cl.row.vendorProfileId}>
              {/* The same labelled divider the cards above use. A sunk card is
                  lowered, never removed. */}
              {cl.sunk && !page.shown[i - 1]?.sunk ? (
                <span className="raildiv" role="separator" aria-label={DOESNT_FIT_DIVIDER}>
                  <span aria-hidden>{DOESNT_FIT_DIVIDER}</span>
                </span>
              ) : null}
              {/* A SHOP STAYS TOGETHER (owner 2026-10-29: "as close as we can to each other"): its first card in full,
                  its others tucked under it as "also <Service> · <card>", each with its own price and Save. */}
              {card(cl.row, cl.sunk, cl.sunk ? (clashOf.get(cl.row.vendorProfileId) ?? null) : null, cl.cards[0] as FindCardRow)}
              {cl.cards.slice(1).map((c) => (
                <InlineMoreAlso
                  key={c.serviceId ?? `${cl.row.vendorProfileId}-${c.service}`}
                  service={labelOf(c.service)}
                  c={c}
                  label={label}
                  sunk={cl.sunk}
                  saved={Boolean(moreSaved[cl.row.vendorProfileId])}
                  busy={moreBusy === cl.row.vendorProfileId}
                  onSave={() => void saveFromMore(cl.row, true, c.serviceId)}
                />
              ))}
            </Fragment>
          ))}
        </div>
      )}
      {moreClassified.clashes.length > 0 ? (
        <div className="mrnote">
          <span>{inlineMoreSunkNote(moreClassified.clashes.length)}</span>
        </div>
      ) : null}
      {/* "Show 20 more" — never splits a shop (`pageOfClusters`). Suggested shows three; the rest is "Search all". */}
      {left > 0 && !suggest ? (
        <div className="morefoot">
          <ActionButton
            tone="neutral"
            icon={ChevronDown}
            label={`Show ${Math.min(FIND_PAGE_CARDS, left)} more · ${left} left`}
            onClick={() => setMorePage((n) => n + FIND_PAGE_CARDS)}
          />
        </div>
      ) : null}
      {/* The full sheet is still the only place with filters and facets. */}
      {shown > 0 ? (
        <div className="morefoot">
          <ActionButton
            tone="neutral"
            icon={suggest ? Search : SlidersHorizontal}
            label={suggest ? searchAllLabel(label, page.totalCards) : inlineMoreSeeAllLabel(label)}
            onClick={onSeeAll}
          />
        </div>
      ) : null}
    </div>
  );
}

/** 📋 "Suggested for you" — three fitting cards before the full search (owner 2026-11-12: "3 suggested cards"). */
const SUGGESTED_CARDS = 3;
const SUGGESTED_HEAD = 'Suggested for you';
/** "Search all Catering (36) ›" — the door to every card of the category. */
function searchAllLabel(label: string, total: number): string {
  return `Search all ${label} (${total}) ›`;
}

/** A list the ✎ or ⇅ emptied — said as that, never as "nobody here". */
function findNarrowedEmpty(label: string): string {
  return `No ${label} card matches what you chose. Tick more services, or clear the filters.`;
}

/** Cards exist in the category, none free on the couple's date(s). */
function findNoneFreeEmpty(label: string, freeWords: string): string {
  return `No other ${label} card is ${freeWords} yet.`;
}

/** The "also" folder of a shop's other card in the category: its service, its title, its price and its own Save. */
function InlineMoreAlso({
  service,
  c,
  label,
  sunk,
  saved,
  busy,
  onSave,
}: {
  service: string;
  c: FindCardRow;
  label: string;
  sunk: boolean;
  saved: boolean;
  busy: boolean;
  onSave: () => void;
}) {
  return (
    <div className={`mralso${sunk ? ' is-dim' : ''}`} data-find-also={c.service}>
      <span className="mra-t">
        <span className="mra-n">
          <i>also</i> {service}
          {c.card?.name ? ` · ${c.card.name}` : ''}
        </span>
        {c.card?.priceText ? <span className="sc-price">{c.card.priceText}</span> : c.card ? <span className="sc-price none">{PRICE_ON_REQUEST}</span> : null}
      </span>
      {saved ? (
        <span className="mrsaved">{inlineMoreSavedNote(label)}</span>
      ) : (
        <ActionButton tone="neutral" icon={Bookmark} label={MORE_TO_COMPARE_SAVE} name={`${MORE_TO_COMPARE_SAVE} — ${service}`} disabled={busy} onClick={onSave} />
      )}
    </div>
  );
}

/** What the list keeps from one read — the per-card part (absent on an older stand-in → null). */
function allOf(res: Awaited<ReturnType<typeof fetchInlineMoreRow>>): {
  cards: FindCardRow[] | null;
  services: FindService[];
  availability: FindAvailability;
  days: string[];
  performers: string[] | null;
} | null {
  if (res.cards === undefined) return null;
  return {
    cards: res.cards,
    services: res.services ?? [],
    availability: res.availability ?? 'unread',
    days: res.availabilityDays ?? [],
    performers: res.performers === undefined ? [] : res.performers,
  };
}

const NO_PAY_DUE: Readonly<Record<string, string>> = {};
/** No service hidden — one shared empty list, so a category with nothing hidden never re-renders its list. */
const NO_HIDDEN: readonly string[] = [];


/**
 * THE SUPPLIER SHEET, LAZY. It is not part of the page's first JavaScript: the
 * chunk is fetched the first time a card is pressed (and the sheet itself then
 * makes its one small request). `open` is null when the one-screen page is off
 * — every card then behaves exactly as it shipped.
 */
const SupplierSheet = dynamic(() => import('./supplier-sheet'), { ssr: false });
type SheetDoor = {
  open: (target: SupplierSheetTarget) => void;
  /** Other categories on the couple's page that hold this same supplier. */
  onPage: (vendorProfileId: string | null, exceptTile: string) => Readonly<Record<string, string>>;
};
const SheetDoorCtx = createContext<SheetDoor | null>(null);

/** What each category's marketplace read answered, for this visit. */
const MORE_SEEN = new Map<string, Awaited<ReturnType<typeof fetchInlineMoreRow>>>();

/**
 * A STAND-IN FOR THE MARKETPLACE READ — `/dev/suppliers-lab` only. The lab has
 * no session and no database, so "More to compare" would only ever draw its
 * "couldn't load" line there; the lab hands in fixture rows through this.
 * `null` everywhere else (the default): the real page always calls
 * `fetchInlineMoreRow`.
 */
export const MoreRowStandInCtx = createContext<
  null | ((input: Parameters<typeof fetchInlineMoreRow>[0]) => ReturnType<typeof fetchInlineMoreRow>)
>(null);

export function ShortlistCategories({
  folders: foldersFromServer,
  eventId,
  nearOptions,
  unread,
  initialOpenTile = null,
  savedRequirementCanonicalByTile = {},
  coveredByTile = {},
  buildPickVendorIds = [],
  daysUntilWedding = null,
  excludedTiles = [],
  starterTiles,
  payHrefByVendorId = NO_PAY_DUE,
  inviteStatusByVendorId,
  selfAddedPriceLines,
  serviceCardByVendorId = null,
  convergence = null,
  buildWindow = null,
  probeDayKeys = [],
  teamCalendar = [],
  benchArrangement,
  standings = {},
  findPanel = null,
  onePerEventGroups = [],
  inspiration = null,
  takenOnLabel = null,
  mallEvent = NO_MALL_EVENT,
}: {
  /**
   * Unread messages per chat thread for this event, and whether we know them.
   *
   * ⚠ PAIRS, NOT A `Map`. This file's own `teamCalendar` prop states the rule:
   * a Set "crosses to the client as an array and is rebuilt there rather than
   * trusted to survive the boundary". Same treatment here, rebuilt below.
   *
   * Absent → `measured: false` → no badge anywhere. Never a zero.
   */
  unread?: { pairs: ReadonlyArray<readonly [string, number]>; measured: boolean };
  folders: ShortlistFolder[];
  eventId: string;
  /**
   * 📍 The "Nearest" rows the ⇅ offers (owner 2026-10-30, "Reception + Ceremony") — one per venue with a pin
   * (`nearRows`, read on the server from the Event Hub's own two venues). Absent (the dev lab) → the shipped single
   * "Nearest" row and its gate.
   */
  nearOptions?: readonly { from: NearFrom; label: string }[];
  /**
   * vendorId → where that supplier stands, derived ONCE on the server by
   * `lib/supplier-standing.ts` and passed down. A vendor absent from this map
   * has no conversation, and their card says nothing — which is most of the
   * bench and is the correct answer there.
   *
   * ⚠ A PASS-DOWN, NEVER A SECOND DERIVATION. The owner allowed this sentence
   * to appear in more than one place ("yes, it is fine to show it twice"); what
   * makes that safe is that every place renders the SAME computed answer.
   */
  standings?: Record<string, SupplierStanding>;
  /**
   * Deep-link target (checklist "Book your caterer" → `?open=catering`). When it
   * matches a tile in `folders`, that tile's folder + the tile open on first
   * render so the couple lands right on the category. Unknown/scoped-out tiles
   * fall back to the collapsed default.
   */
  initialOpenTile?: string | null;
  /**
   * Phase 1b PR-4 — tile → the leaf canonical_service that carries a SAVED
   * event_vendor_preferences row (resolved server-side). A tile present here
   * shows the "saved request" icon; tapping it opens the view/edit modal for
   * that canonical. Absent → no icon (no saved request for that category).
   */
  savedRequirementCanonicalByTile?: Record<string, string>;
  /**
   * Explore Replan slice A — tile → plan_group_id for categories the couple
   * marked "I'm done" (event_category_decisions.decision='complete'). A tile
   * present here renders collapsed as "✓ Covered" with a Reopen affordance.
   * Empty (the default / flag off) → byte-identical pre-replan render.
   */
  coveredByTile?: Record<string, string>;
  /**
   * Explore Replan slice B — vendor_ids pinned to the working build
   * (`event_build_picks`), flattened across plan groups. The page ALREADY reads
   * that table for the plan/budget model, so this is a pass-down, never a new
   * query. Drives the Coverage Strip's ◕ "in your build" state + its candidate
   * count badge. Empty → the strip degrades to ○ / ◔ / ● only.
   */
  buildPickVendorIds?: readonly string[];
  /**
   * Explore Replan slice B — days until the event (already computed on the page
   * for `buildPlanBudgetModel`). Feeds the strip's urgency ordering through
   * `timelineStatusOf`, so the strip reads the SAME planning clock as the
   * accordion. Null (no date set) → every tile reads 'upcoming' and the order
   * falls back to lead-time then taxonomy order.
   */
  daysUntilWedding?: number | null;
  /**
   * Explore Replan slice C — tiles the couple removed with "Not needed?
   * Remove" (`event_category_decisions` rows at TILE grain, decision
   * ='excluded'). They leave the bench and reappear as "＋ Add to your event"
   * chips at the foot of their folder. Empty (the default / flag off) → the
   * pre-replan render, byte for byte.
   */
  excludedTiles?: readonly string[];
  /**
   * The starter ring (owner 2026-10-08) — the categories an event with NO plan
   * of its own opens on (`popularTilesFor`, the Find page's "Popular" four).
   * An ARRAY, like every set that crosses to the client here. Absent → the
   * bench keeps every category, as before.
   */
  starterTiles?: readonly string[];
  /** vendorId → the Pay link of a booked supplier with a payment due now
   *  (`PayDueCtx`). Absent → nobody is offered Pay from a card. */
  payHrefByVendorId?: Readonly<Record<string, string>>;
  /** vendorId → where a self-added supplier's claim link stands
   *  (`InviteStatusCtx`). Absent → no link line; `null` → the read failed. */
  inviteStatusByVendorId?: InviteStatusByVendorId;
  /** 🧾 The per guest / per hour line of each self-added card (`readSelfAddedPriceLines`). Absent / null → as shipped. */
  selfAddedPriceLines?: SelfAddedPriceLines | null;
  /** Pick id → the supplier's own service card. `null` = the read failed (or
   *  the pre-replan bench, which draws none). */
  serviceCardByVendorId?: Readonly<Record<string, BenchServiceCard>> | null;
  /**
   * Explore Replan PR-G1 — the build's shared-date convergence banner, resolved
   * server-side by `convergenceBanner`. Null = render nothing: an open window
   * has no news, and a status bar that says "no news" is chrome. Sits between
   * the Coverage Strip and the bench, exactly where the narrowing it describes
   * is visible.
   */
  convergence?: ConvergenceBanner | null;
  /**
   * Inline "More in {category}" row (owner 2026-09-06) — the build's shared-date
   * window, EXACTLY as row 1 was drawn from it, so row 2 sinks the same vendors.
   *
   * 🔑 This is a pass-down of a value the page already computed for
   * `buildFitByVendorId` and `convergence`, never a second resolution. The row's
   * server action deliberately does not recompute the window: one window, one
   * classifier (`lib/inline-more-row.ts`), two rows. Null → the soft tier is not
   * running and row 2 sinks nothing, which is precisely what row 1 does too.
   */
  buildWindow?: BuildDateWindow | null;
  /** The probe window's day keys — the range the clash search runs over. */
  probeDayKeys?: readonly string[];
  /**
   * The build's calendar-bearing members. `TeamCalendarMember.freeDays` is a
   * `Set`, which is why this prop carries ARRAYS: it crosses the server→client
   * boundary, and the Sets are rebuilt once here rather than trusted to survive
   * serialisation.
   */
  teamCalendar?: readonly { vendorId: string; name: string; freeDays: readonly string[] }[];
  /**
   * The couple's own order, per category (owner 2026-09-09 · "per category").
   * Read on the server from the CELEBRATION, so every host of the event sees one
   * order — unlike the sort lens beside it, which is `persistBenchSort` in this
   * browser's localStorage and is deliberately private.
   */
  benchArrangement?: Record<string, BenchPin[]>;
  /**
   * The bottom search's EMPTY STATE (owner 2026-10-21: the big "Find a supplier"
   * button is gone; the search shows the categories when nothing is typed) —
   * the Find page's own list, `FindCategoryList` drawn on the server from
   * `readFindList`, handed to the thumb row as it is. Null → the box opens on
   * nothing, as before.
   */
  findPanel?: ReactNode;
  /**
   * 💡 THE INSPIRATION BOX (owner 2026-10-28, "INSPIRATION LIVES IN SUPPLIERS › FIND", frames A–B): the couple's board
   * read on the server (`readFindInspiration`). Null → not read for this viewer: no row, no strips.
   */
  inspiration?: FindInspiration | null;
  /** "Taken on Dec 12" for the couple's committed day (owner 13 Nov 2026) — the badge on a supplier whose calendar
   *  shows it taken. Null/absent → "Booked that day", as before. */
  takenOnLabel?: string | null;
  /** 🃏 Card 14 — the event's estimated guest count and whether its venue is set (`MallEventCtx`). */
  mallEvent?: MallEvent;
  /**
   * The plan groups that are ONE PER EVENT — the categories' switch (`service_categories.one_per_event`, owner
   * 2026-10-29), read on the server (lib/one-per-event.ts). An array: it crosses to the client. Absent → none, so
   * the rail end offers "＋ Add another" everywhere (the database still refuses a second booking where it is on).
   */
  onePerEventGroups?: readonly string[];
}) {
  const router = useRouter();

  // ── A PRESS ANSWERS IN PLACE (owner 2026-10-12, `bench-local.ts`) ─────────
  // A removed supplier leaves THIS list at once and for the visit, whatever
  // the page's props still say (they were drawn before the press, and Back
  // serves the router's cached copy). Everything below reads `folders`, so the
  // counts, the ring and "· N yours" move with the card.
  const local = benchLocalStore(eventId);
  const [builtTick, setBuiltTick] = useState(0);
  // THE PAGE'S ONE TOAST — it peeks from the top (§ 9 kind 12); a failure is
  // red with Try again, and the card keeps its own line as the lasting copy.
  const [toast, setToast] = useState<{ tone: 'ok' | 'bad'; text: string; retry?: () => void; key: number } | null>(null);
  const [gone, setGone] = useState<ReadonlySet<string>>(() => new Set(local.gone));
  const folders = useMemo(() => withoutRemoved(foldersFromServer, gone), [foldersFromServer, gone]);
  const benchLocal = useMemo<BenchLocal>(
    () => ({
      removeInPlace: (vendorId) => {
        local.gone.add(vendorId);
        setGone(new Set(local.gone));
        markBenchDirty(eventId);
        return (refusal) => {
          local.gone.delete(vendorId);
          local.said.set(vendorId, refusal);
          setGone(new Set(local.gone));
        };
      },
      takeSaid: (vendorId) => {
        const was = local.said.get(vendorId) ?? null;
        local.said.delete(vendorId);
        return was;
      },
      builtNow: (vendorId, groupId, drawn) => builtNowIn(local, vendorId, groupId, drawn),
      setBuilt: (vendorId, groupId, on, multi) => {
        setBuiltIn(local, vendorId, groupId, on, multi);
        markBenchDirty(eventId);
        setBuiltTick((n) => n + 1);
        // The shell's Build N/M and the cart peek count again (`services-takeover.tsx`).
        window.dispatchEvent(new Event(BENCH_BUILT_EVENT));
      },
      say: (tone, text, retry) => setToast({ tone, text, retry, key: Date.now() }),
      savedChanged: () => setBuiltTick((n) => n + 1),
    }),
    // `builtTick` re-draws every card when one pin moves (a single-pick
    // category's sibling reads "Add to build" at once).
    [eventId, local, builtTick],
  );
  // THE DEBT, PAID ONCE: the Build and Booked bodies were drawn on the server
  // and did not see the presses. One refresh when the couple leaves Find — or,
  // if they left the page instead, when the bench is next mounted.
  const { mode: suppliersMode } = useSuppliersMode();
  useEffect(() => {
    // one-render: keep (no-revalidate) — the bench presses answered in place (`ANSWER_IN_PLACE_FIELD`) and revalidated nothing; this pays them back once.
    if (suppliersMode !== 'find' && payBenchDebt(eventId)) router.refresh();
  }, [suppliersMode, eventId, router]);
  useEffect(() => {
    // one-render: keep (no-revalidate) — the last visit’s in-place presses revalidated nothing; this pays them back once, on return.
    if (payBenchDebt(eventId)) router.refresh();
    // On mount only: a return visit pays what the last one owed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The folder that holds the deep-linked tile (if any) — used to pre-open it.
  // Known minor: the takeover unmounts inactive tab slots, so tabbing away from
  // Shortlist and back re-seeds this from the (server-fixed) prop and re-opens the
  // folder even if the couple collapsed it. Acceptable for a deep-link entry; a
  // persistent-mount fix on the takeover is a deferred follow-up.
  const deepLinkFolderRow = initialOpenTile
    ? (folders.find((f) => f.tiles.some((t) => t.tile === initialOpenTile)) ?? null)
    : null;
  const deepLinkFolder = deepLinkFolderRow?.folder ?? null;
  // Its SLUG (≠ its key) — the folder anchor is built from the slug, and the
  // mount scroll below needs it as a fallback target.
  const deepLinkFolderSlug = deepLinkFolderRow?.slug ?? null;
  // Level 1: which folder is open. ALL COLLAPSED by default (owner 2026-06-16
  // "we want the parent categories to collapse so we can find the other services
  // faster") — the surface opens as a tight list of the ~10 parent categories, so
  // any one is a single tap away instead of starting mid-expansion. A deep-link
  // pre-opens the requested folder.
  const [openFolder, setOpenFolder] = useState<string | null>(deepLinkFolder);
  // Level 2: which category (tile) is open. Single-open across the whole list.
  const [openTile, setOpenTile] = useState<string | null>(
    deepLinkFolder ? initialOpenTile : null,
  );
  // The category whose "Add manually" modal is open (every category has Find + Add).
  // ── FIND'S THUMB ROW (owner 2026-10-07 evening · `find-thumb-row.tsx`) ────
  // "Expand all" opens every category; a tap on a header then folds JUST that
  // one (`folded`); "Collapse all" closes them. The one-open-at-a-time state
  // above is untouched — it is what a header tap means while not all are open.
  const [openAll, setOpenAll] = useState(false);
  // ── FIND v4 (owner 2026-10-29) — per category, for this visit on Suppliers: the services its ✎ hides, what its list
  // read (the services with cards and their counts — from the list's ONE read, never a second), and the ⇅'s Rating
  // (price only ever sorts — owner 2026-10-31, "sort only"). The ✎ sheet open for one category at a time.
  const [hiddenByTile, setHiddenByTile] = useState<Readonly<Record<string, readonly string[]>>>({});
  const [listedByTile, setListedByTile] = useState<
    Readonly<Record<string, { listed: { service: FindService; count: number }[] | null }>>
  >({});
  const [filtersByTile, setFiltersByTile] = useState<Readonly<Record<string, FindFilters>>>({});
  const [servicesSheetTile, setServicesSheetTile] = useState<string | null>(null);
  const onListLoaded = useCallback(
    (tile: string, info: { listed: { service: FindService; count: number }[] | null }) =>
      setListedByTile((cur) => ({ ...cur, [tile]: info })),
    [],
  );
  const [folded, setFolded] = useState<ReadonlySet<string>>(() => new Set());
  // "＋ Add your own" with no category open asks which one FIRST.
  const [addAsk, setAddAsk] = useState(false);
  const benchRef = useRef<HTMLDivElement>(null);
  // `name` = what was typed in the thumb row's box when ＋ was pressed.
  // `tile` = the Suppliers-page row the add was opened from — what the card is
  // filed under (owner 2026-10-20: "designated to their category"). Two rows can
  // share the stored `category` (Food Truck and Mocktail both store `misc`).
  const [manual, setManual] = useState<{ category: string; tile: string; label: string; name?: string } | null>(null);
  const typedForAdd = useRef('');
  // ── In-place category search (2026-07-29) ─────────────────────────────────
  // Owner: "clicking find more doesn't search specifically for that category.
  // and it jumps to a new page, it needs to stay on that page."
  //
  // `CategorySearchOverlay` is the shipped answer — an in-place, hard-scoped
  // full-page sheet, built precisely to replace the marketplace JUMP from the
  // Find / Add buttons. It has only ever been mounted by the pre-takeover
  // `plan-budget-accordion.tsx`; when this bench was built its rail-end card
  // kept the old `/explore?tile=` <Link>. This is that same overlay, mounted
  // the same way, with the same state + close handling. Nothing new.
  //
  // `searched` is why the close needs a refresh: the sheet ADDS-AND-STAYS, and
  // `saveVendorToPicks` revalidates `/dashboard/[eventId]` (the overview page)
  // — not this nested route — so nothing repaints the rail on its own. One soft
  // `router.refresh()` on close, and only when something was actually added.
  const [search, setSearch] = useState<{
    groupId: string;
    tile: string;
    label: string;
  } | null>(null);
  const openSearch = (tile: string, label: string) => {
    setSearch({ ...benchSearchScopeForTile(tile), label });
  };
  // 💗 A LIKED PHOTO'S TWO PRESSES (owner 2026-11-12, the organized-Find prototype).
  //   "From <shop> · <card> ›" — the shop is on the couple's list here: open its card, the sheet every card opens.
  //   "Ask for a quote" — the SAME ask a service card makes (`inquireFromMore`'s path): the shop joins the couple's list
  //   in this category with the photo's card, then the quote thread opens. Only the press asks — never automatic.
  const [likedBusy, setLikedBusy] = useState<string | null>(null);
  const openLikedCard = (p: FindLikedPhoto, tile: string, label: string) => {
    if (!p.vendorProfileId) return;
    const here = folders.flatMap((f) => f.tiles).find((x) => x.tile === tile);
    const there = here?.vendors.find((x) => x.marketplaceVendorId === p.vendorProfileId);
    if (!there || !sheetDoor) {
      openSearch(tile, label);
      return;
    }
    sheetDoor.open({
      vendorId: there.vendorId,
      vendorProfileId: there.marketplaceVendorId,
      name: there.name,
      nameWithheld: false,
      tile,
      categoryLabel: label,
      city: there.city,
      rating: there.rating,
      reviewCount: there.reviewCount,
      verified: there.isVerified,
      card: likedCardFor(p.serviceId, serviceLook.face ? (serviceLook.cards?.[there.vendorId] ?? null) : null),
      cardsRead: Boolean(serviceLook.cards),
      coverUrl: null,
      stateLine: null,
      fits: [],
      threadId: there.threadId ?? null,
      booked: isBookedView(there),
      onPage: sheetDoor.onPage(there.marketplaceVendorId, tile),
    });
  };
  const askLiked = async (p: FindLikedPhoto, tile: string) => {
    if (!p.vendorProfileId || likedBusy) return;
    setLikedBusy(p.key);
    const failed = () => setToast({ tone: 'bad', text: INLINE_MORE_INQUIRE_FAILED, key: Date.now() });
    try {
      const fd = new FormData();
      fd.set('vendor_profile_id', p.vendorProfileId);
      fd.set('event_id', eventId);
      fd.set('tile', tile);
      if (p.serviceId) fd.set('service_id', p.serviceId);
      fd.set(ANSWER_IN_PLACE_FIELD, '1');
      const saved = await saveVendorToPicks(fd);
      if (saved.status !== 'ok' && saved.status !== 'already_saved') {
        setToast({ tone: 'bad', text: saved.status === 'not_signed_in' ? INLINE_MORE_SIGNED_OUT : INLINE_MORE_INQUIRE_FAILED, key: Date.now() });
        return;
      }
      markBenchDirty(eventId);
      const res = await contactShortlistVendor({ eventId, vendorId: saved.eventVendorId });
      if (res.status === 'ok') {
        router.push(`/dashboard/${res.eventId}/messages/${res.threadId}`);
        return;
      }
      failed();
    } catch {
      failed();
    } finally {
      setLikedBusy(null);
    }
  };
  /* ⚡ No refresh on close: each add from the search (`saveVendorToPicks`) revalidates, so the page behind was redrawn
     by the add's own answer — a refresh here drew it a second time. */
  const closeSearch = () => setSearch(null);
  // Reason-labeled sort lens for every category rail (2026-07-09). Default 'fit'
  // — the bench leads with what best matches the couple's date/venue/budget.
  const [sort, setSort] = useState<BenchSort>('fit');
  // ── The couple's own order ────────────────────────────────────────────────
  // Seeded from the server and then held locally, so a drag redraws the rail on
  // the frame it happens rather than after a round trip. The server action
  // revalidates the route, so the two converge; a failed write rolls the local
  // copy back AND says why (`arrangeError`) — a silent revert would read as the
  // rail moving on its own, which is the exact complaint this feature answers.
  const [pinsByTile, setPinsByTile] = useState<Record<string, BenchPin[]>>(
    () => benchArrangement ?? {},
  );
  useEffect(() => {
    setPinsByTile(benchArrangement ?? {});
  }, [benchArrangement]);
  /** Which category's rail is in rearrange mode — one at a time, like every
   *  other level of this accordion. */
  const [arrangeTile, setArrangeTile] = useState<string | null>(null);
  const [arrangeBusyTile, setArrangeBusyTile] = useState<string | null>(null);
  const [arrangeError, setArrangeError] = useState<string | null>(null);
  const [grabbedCard, setGrabbedCard] = useState<string | null>(null);
  // Bench search (2026-07-10, PR-4 · S3) — a client-side filter over the ~53
  // categories (and their considered vendors). Empty = the normal single-open
  // accordion; a query filters to matching tiles and auto-expands them.
  const [query, setQuery] = useState('');
  // 🔎 Words the bench puts in the thumb row's box (a marketplace hit pressed, or a category hit emptying it).
  const [thumbPreset, setThumbPreset] = useState<{ text: string; n: number } | null>(null);
  const setBoxText = (text: string) => {
    setQuery(text);
    setThumbPreset((cur) => ({ text, n: (cur?.n ?? 0) + 1 }));
  };

  // ── Inline "More in {category}" row · ROW 2 (owner 2026-09-06) ─────────────
  // Owner: "when they also click the find reception button, it must show a
  // lower row that will show other vendors for that category and a search
  // button also" — and, decisively, "we do not want to leave the page."
  //
  // `CategorySearchOverlay` does not navigate, but it is position:fixed;inset:0
  // — it COVERS the bench, which is the same feeling. So "Find {category}" now
  // opens a second rail right under the considered carousel, and the full sheet
  // moves behind "See all →". The sheet is NOT deleted: it owns filters and
  // facets this row deliberately does not.
  //
  // Everything decidable is in `lib/inline-more-row.ts`; this block only holds
  // the state and calls it.
  // (The list's state lives in `MoreToCompare` — one per open row.)

  // Rebuilt once per render, not per card: `TeamCalendarMember.freeDays` is a
  // Set and the prop carries arrays (see the prop's docblock).
  const teamCalendarMembers: TeamCalendarMember[] = useMemo(
    () => teamCalendar.map((m) => ({ ...m, freeDays: new Set(m.freeDays) })),
    [teamCalendar],
  );
  // ── Per-category requirements view/edit modal (Phase 1b PR-4) ──────────────
  // The leaf whose saved-request modal is open: its canonical_service (the key
  // event_vendor_preferences rows on) + a human label for the header/copy.
  const [reqTarget, setReqTarget] = useState<{ canonicalService: string; label: string } | null>(
    null,
  );
  const [reqLoading, setReqLoading] = useState(false);
  const [reqFields, setReqFields] = useState<RequirementField[]>([]);
  const [reqPayload, setReqPayload] = useState<Record<string, Set<string>>>({});
  const [reqSpecial, setReqSpecial] = useState('');
  const [reqAutoSend, setReqAutoSend] = useState(false);
  const [reqPhase, setReqPhase] = useState<RequirementsModalPhase>('idle');
  const [reqError, setReqError] = useState<string | null>(null);
  const [reqSaving, startReqSave] = useTransition();
  const [, startReopen] = useTransition();

  // ── Adaptive category set (Explore Replan PR-C) ───────────────────────────
  // Which category's ⓘ hint box is open (one at a time — it is help, never a
  // setting, so it always starts closed and never persists), plus the in-flight
  // state and the last refusal message for add/remove.
  /**
   * The card date view, resolved ONCE per render against the SAME
   * `buildWindow` the banner and the sink are drawn from. Recomputing the
   * intersection inside the card would be a second copy, free to drift.
   */
  const dateViewFor = useCallback(
    (v: ShortlistVendor) => {
      const parts = cardDates({
        freeDays: v.freeDays ?? null,
        windowSize: buildWindow?.dayKeys.length ?? 0,
      });
      const viable = v.freeDays
        ? v.freeDays.filter((d) => (buildWindow?.dayKeys ?? []).includes(d))
        : null;
      return {
        parts,
        outcome: dateOutcome({
          viableDays: viable,
          dateAnchored: buildWindow?.source === 'anchored',
        }),
      };
    },
    [buildWindow],
  );
  const [planEditing, startPlanEdit] = useTransition();
  const { confirm, dialog: removeConfirmDialog } = useConfirm();
  const [planError, setPlanError] = useState<{ tile: string; message: string; retry?: () => void } | null>(null);

  /**
   * Ask before removing. The note on the button rides `title`, which is a HOVER
   * tooltip — and on a phone there is no hover, so a touch user got no visible
   * warning at all before their conversations were archived.
   *
   * The confirm is awaited OUTSIDE `startPlanEdit`: a transition cannot await,
   * and starting one before the couple has answered would flip the row into its
   * pending state while the dialog is still open.
   */
  async function removeTileFromPlan(tile: string, label: string) {
    const ok = await confirm({
      title: removeFromPlanConfirmTitle(label),
      body: REMOVE_FROM_PLAN_CONFIRM_BODY,
      confirmLabel: REMOVE_FROM_PLAN_CONFIRM_OK,
      cancelLabel: REMOVE_FROM_PLAN_CONFIRM_CANCEL,
      // NOT destructive: the terracotta tint means "this deletes something",
      // and this deletes nothing. Reversibility is the message.
    });
    if (!ok) return;
    setPlanError(null);
    startPlanEdit(async () => {
      const res = await excludeTileFromPlan({ eventId, tile });
      if (!res.ok) {
        setPlanError({ tile, message: res.error, retry: () => void removeTileFromPlan(tile, label) });
        return;
      }
      setOpenTile((cur) => (cur === tile ? null : cur));
    });
  }

  function addTileToPlan(tile: string, folder: string, slug: string) {
    setPlanError(null);
    startPlanEdit(async () => {
      const res = await restoreTileToPlan({ eventId, tile });
      if (!res.ok) {
        setPlanError({ tile, message: res.error, retry: () => addTileToPlan(tile, folder, slug) });
        return;
      }
      openPlan(folder, tile, slug);
    });
  }
  const reqDialogRef = useRef<HTMLDivElement>(null);

  function closeReqModal() {
    setReqTarget(null);
    setReqLoading(false);
    setReqFields([]);
    setReqPayload({});
    setReqSpecial('');
    setReqAutoSend(false);
    setReqPhase('idle');
    setReqError(null);
  }

  // Open the saved-request modal for a leaf and lazily load its fields + the
  // couple's saved template (the icon only surfaces when a row exists, so this
  // pre-fills from it). Fail-soft: a load error shows the note box anyway.
  function openReqModal(canonicalService: string, label: string) {
    setReqTarget({ canonicalService, label });
    setReqLoading(true);
    setReqPhase('idle');
    setReqError(null);
    setReqFields([]);
    setReqPayload({});
    setReqSpecial('');
    setReqAutoSend(false);
    void loadCategoryRequirements(eventId, canonicalService)
      .then((res) => {
        if (res.status !== 'ok') {
          setReqError(res.message);
          return;
        }
        setReqFields(res.fields);
        const seeded: Record<string, Set<string>> = {};
        if (res.saved?.payload) {
          for (const [k, values] of Object.entries(res.saved.payload)) {
            seeded[k] = new Set(values.filter((v) => typeof v === 'string'));
          }
        }
        setReqPayload(seeded);
        setReqSpecial(res.saved?.specialRequest ?? '');
        setReqAutoSend(res.saved?.autoSend ?? false);
      })
      .catch(() => setReqError('Could not load your saved request.'))
      .finally(() => setReqLoading(false));
  }

  function toggleReqFacet(fieldKey: string, option: string) {
    setReqPayload((prev) => {
      const next = { ...prev };
      const set = new Set(next[fieldKey] ?? []);
      if (set.has(option)) set.delete(option);
      else set.add(option);
      next[fieldKey] = set;
      return next;
    });
  }

  function submitReqModal() {
    if (!reqTarget || reqSaving || reqPhase === 'submitting' || reqPhase === 'sent') return;
    const payload: Record<string, string[]> = {};
    for (const [key, set] of Object.entries(reqPayload)) {
      const picks = Array.from(set);
      if (picks.length > 0) payload[key] = picks;
    }
    setReqPhase('submitting');
    setReqError(null);
    startReqSave(async () => {
      const res = await saveCategoryRequirements(eventId, reqTarget.canonicalService, {
        payload,
        specialRequest: reqSpecial.trim() || null,
        autoSend: reqAutoSend,
      });
      if (res.status === 'ok') {
        setReqPhase('sent');
        // The icon reflects the new state (added/kept/cleared) on the action's own answer — it revalidates —
        // then the sheet closes shortly after the "Saved" confirmation.
        window.setTimeout(closeReqModal, 700);
        return;
      }
      setReqPhase('error');
      setReqError(res.message);
    });
  }

  // ESC closes the requirements modal + locks body scroll while open.
  useEffect(() => {
    if (!reqTarget) return;
    const handle = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeReqModal();
    };
    window.addEventListener('keydown', handle);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handle);
      document.body.style.overflow = prev;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reqTarget]);

  const reqIsSubmitting = reqSaving || reqPhase === 'submitting';

  // "Your plan" — the couple's onboarding category picks (tiles flagged `planned`
  // by buildShortlistFolders), flattened across folders in display order. Drives
  // the strip atop the bench; tapping a chip opens that folder + category so the
  // plan the reveal promised is one tap from finding a vendor. Empty → no strip.
  const plannedList = folders.flatMap((f) =>
    f.tiles
      .filter((t) => t.planned)
      .map((t) => ({
        folder: f.folder,
        slug: f.slug,
        tile: t.tile,
        label: t.label,
        done: t.vendors.length > 0,
      })),
  );

  // ── Coverage Strip v2 + folder summaries (Explore Replan PR-B) ────────────
  // Everything below is DERIVED from data the bench already holds — the tile's
  // own vendor list, slice A's `coveredByTile`, and the build picks / days-out
  // the page already fetched for the plan model. No new query, no new schema.
  // While the flag is OFF none of it renders and the surface is unchanged.
  const replan = isExploreReplanEnabled();
  // The one-screen page draws each card as the supplier's service card.
  const serviceLook = useMemo<ServiceCardLook>(
    () => ({ face: replan, cards: serviceCardByVendorId }),
    [replan, serviceCardByVendorId],
  );
  const buildPickSet = new Set(buildPickVendorIds);

  // ── THE SUPPLIER SHEET (client; one small request; the page never re-renders)
  const [sheetTarget, setSheetTarget] = useState<SupplierSheetTarget | null>(null);
  const sheetStandIn = useRef(useContext(MoreRowStandInCtx));
  const loadSheet = useCallback<SupplierSheetLoad>(
    (vendorProfileId, tile) =>
      (sheetStandIn.current ?? fetchInlineMoreRow)({ eventId, groupId: '', tile, sheetFor: vendorProfileId }).then(
        (res) => res.sheet ?? null,
      ),
    [eventId],
  );
  const sheetDoor = useMemo<SheetDoor>(
    () => ({
      // 🃏 SERVICE CARD GROWN (owner 2026-11-13: "We have a full screen of a supplier card that expands all the
      // information of that card"). A card with a service opens THAT shipped card — the shop page's `?service=`
      // address raises `ServiceDetailsSheet` with the shop page's own props; nothing is redrawn here. The Find sheet
      // stays for a card with no address (switched off, no slug, a withheld supplier, a self-added one).
      open: (target) => {
        const href = target.nameWithheld ? null : (target.card?.detailsHref ?? null);
        if (href) router.push(href);
        else setSheetTarget(target);
      },
      onPage: (vendorProfileId, exceptTile) => {
        const out: Record<string, string> = {};
        if (!vendorProfileId) return out;
        for (const folder of folders) {
          for (const t of folder.tiles) {
            if (t.tile === exceptTile) continue;
            const there = t.vendors.find((x) => x.marketplaceVendorId === vendorProfileId);
            if (!there) continue;
            out[t.tile] = sheetStateLine({
              booked: isBookedView(there),
              asked: there.lockRequestState === 'requested',
              lockState: there.lockRequestState,
              quoteIn: standings[there.vendorId]?.needsYou === true,
              inBuild: buildPickVendorIds.includes(there.vendorId),
              hasThread: there.threadId != null,
              selfAdded: false,
            });
          }
        }
        return out;
      },
    }),
    [folders, standings, buildPickVendorIds, router],
  );
  const plannedTileSet = new Set<string>(plannedList.map((p) => p.tile));

  // ── Ranking lenses (Explore Replan §15) ───────────────────────────────────
  // The control is bench-wide, so the §15.2 visibility gate is measured over
  // EVERY considered vendor on the bench — not per rail. A lens is offered when
  // the bench as a whole can be re-ordered by it; offering "Nearest" on one
  // category and hiding it on the next would read as a bug.
  //
  // Candidates are the SAME `CompatInputs` the scorer consumes, so the gate and
  // the ranking can never disagree about what data exists.
  const lensCandidates = useMemo(
    () =>
      replan
        ? folders.flatMap((f) => f.tiles.flatMap((t) => t.vendors.map((v) => benchCompatInputs(v))))
        : [],
    [folders, replan],
  );
  // Chips in order, each resolved to enabled / disabled-with-reason. A lens with
  // no honest disabled wording (In demand right now) is ABSENT from this list
  // rather than greyed — see `LENSES.demand` for why that is a requirement.
  //
  // 📍 "Nearest" is offered by the venues the couple HAS (owner 2026-10-30, "Reception + Ceremony"): on whenever a
  // venue has a pin (`nearOptions`) — an empty bench used to grey it with "Add your venue" for a couple who has one.
  const lensChips = useMemo(() => {
    if (!replan) return [];
    return visibleLenses(lensCandidates).map((c) =>
      c.key === 'near' && nearOptions
        ? nearOptions.length > 0
          ? { ...c, disabled: false, reason: null }
          : { ...c, disabled: true, reason: LENSES.near.unavailableReason }
        : c,
    );
  }, [lensCandidates, replan, nearOptions]);
  // 📍 Which venue "Nearest" measures from — the one picked, while it still has a pin; else the first offered.
  const [nearAsked, setNearAsked] = useState<NearFrom>('reception');
  const nearFrom: NearFrom = nearOptions?.some((o) => o.from === nearAsked) ? nearAsked : (nearOptions?.[0]?.from ?? 'reception');
  // A selected lens that is no longer offered (the couple sorted by "Nearest",
  // then their venue anchor went away) resolves to the default AT RENDER rather
  // than by correcting state — no effect, no risk of a set-state loop, and the
  // couple's stored preference survives in case the data comes back.
  const effectiveSort: BenchSort =
    replan && isLensKey(sort) && !lensChips.some((c) => c.key === sort && !c.disabled)
      ? 'fit'
      : sort;
  // NEAREST TO THE RECEPTION FIRST (owner 2026-10-29, Find v4.2: "area must start from the nearest on the reception
  // location") — the order Find starts in whenever the event has a venue to measure from (the 'near' lens is offered
  // only then); else the shipped default. ⇅ counts any other order as a choice the couple made.
  const findDefaultSort: BenchSort = replan && lensChips.some((c) => c.key === 'near' && !c.disabled) ? 'near' : 'fit';

  // The WORDING on the chip that is currently on — quoted verbatim in row 2's
  // "what this is ordered by" line. Read off the chips actually rendered rather
  // than looked up in a table, because the label differs by flag ("Best fit"
  // with the replan flag off, "Best matches" with it on) and a sentence that
  // quotes a different word from the button the couple just pressed replaces
  // one small lie with another.
  const effectiveSortLabel: string = useMemo(() => {
    const chips: { key: BenchSort; label: string }[] = replan
      ? [
          ...lensChips.map((c) => ({ key: c.key as BenchSort, label: c.label })),
          ...BENCH_PLAIN_SORTS.map((p) => ({ key: p.key as BenchSort, label: p.label })),
        ]
      : BENCH_SORTS;
    if (replan && effectiveSort === 'near' && nearOptions?.length) {
      return nearOptions.find((o) => o.from === nearFrom)?.label ?? LENSES.near.label;
    }
    return chips.find((c) => c.key === effectiveSort)?.label ?? (BENCH_SORTS[0]?.label ?? 'Best fit');
  }, [replan, lensChips, effectiveSort, nearOptions, nearFrom]);

  /**
   * 📍 "Nearest to ceremony" (owner 2026-10-30): each card is ORDERED by its distance from the ceremony's pin, and its
   * reason pill says so. A card's own distance line and badges are untouched — only the order and the pill move.
   * Generic over the two card kinds: the couple's own (`ShortlistVendor`) and the marketplace's (`CategoryVendorResult`).
   */
  const sortShapeFor = useCallback(
    <T,>(ceremonyKm: (item: T) => number | null): SortShape<T> => {
      if (!(effectiveSort === 'near' && nearFrom === 'ceremony' && nearOptions?.length)) return {};
      return {
        adjust: (item, base) => ({ ...base, distanceKm: ceremonyKm(item) }),
        words: { distance: { lead: 'Closest to your ceremony', plain: 'Near your ceremony' } },
      };
    },
    [effectiveSort, nearFrom, nearOptions],
  );

  // ── Sort persistence (§13.3) ──────────────────────────────────────────────
  // Was `useState('fit')` and nothing else, so every reload or tab-away snapped
  // the bench back to "Best fit". Stored per EVENT. Read once on mount (not
  // during render — localStorage would desync SSR hydration), and only ever
  // restored to a lens the CURRENT bench can actually offer.
  const sortHydrated = useRef(false);
  const sortPersistArmed = useRef(false);
  useEffect(() => {
    if (!replan || sortHydrated.current) return;
    sortHydrated.current = true;
    const offered = new Set<BenchSort>([
      ...BENCH_PLAIN_SORTS.map((s) => s.key as BenchSort),
      ...lensChips.filter((c) => !c.disabled).map((c) => c.key as BenchSort),
    ]);
    const saved = readPersistedBenchSort(
      eventId,
      typeof window === 'undefined' ? null : window.localStorage,
      (mode) => offered.has(mode),
    );
    if (saved) setSort(saved);
    else if (offered.has('near')) setSort('near');
  }, [replan, eventId, lensChips]);
  useEffect(() => {
    if (!replan) return;
    // Skip the first run: it fires alongside the hydrate effect above and would
    // otherwise write the DEFAULT over the couple's stored choice before it has
    // been read back.
    if (!sortPersistArmed.current) {
      sortPersistArmed.current = true;
      return;
    }
    persistBenchSort(eventId, sort, typeof window === 'undefined' ? null : window.localStorage);
  }, [replan, eventId, sort]);

  /**
   * Move ONE card to a slot, then persist the whole of that category's pin set.
   *
   * 🔑 THE WHOLE SET, NOT A DELTA — `pinsAfterMove` returns it for exactly this
   * reason: the write becomes one idempotent replacement of one category, and a
   * card the couple has just moved off cannot be left behind by a half-applied
   * change.
   *
   * ⚠ AND IT IS SCOPED TO ONE TILE THROUGHOUT. Owner: *"per category."*
   */
  const moveArrangedCard = useCallback(
    (tile: string, displayed: string[], moved: string, toIndex: number) => {
      const before = pinsByTile[tile] ?? [];
      const next = pinsAfterMove({
        displayed,
        pinned: before.map((pin) => pin.vendorId),
        moved,
        toIndex,
      });
      setArrangeError(null);
      setPinsByTile((prev) => ({ ...prev, [tile]: next }));
      setArrangeBusyTile(tile);
      void saveBenchArrangement({ eventId, tile, pins: next })
        .then((res) => {
          if (!res.ok) {
            // Put the rail back where it was and SAY SO. A silent rollback is a
            // rail that moves on its own.
            setPinsByTile((prev) => ({ ...prev, [tile]: before }));
            setArrangeError(res.error);
          }
        })
        .catch(() => {
          setPinsByTile((prev) => ({ ...prev, [tile]: before }));
          setArrangeError('That order could not be saved. Please try again.');
        })
        .finally(() => setArrangeBusyTile(null));
    },
    [eventId, pinsByTile],
  );

  /** Reset — give ONE category's rail back to the lens. One category, because
   *  that is the scope of the arrangement itself. */
  const resetArrangedTile = useCallback(
    (tile: string) => {
      const before = pinsByTile[tile] ?? [];
      setArrangeError(null);
      setPinsByTile((prev) => ({ ...prev, [tile]: [] }));
      setArrangeBusyTile(tile);
      void resetBenchArrangement({ eventId, tile })
        .then((res) => {
          if (!res.ok) {
            setPinsByTile((prev) => ({ ...prev, [tile]: before }));
            setArrangeError(res.error);
          }
        })
        .catch(() => {
          setPinsByTile((prev) => ({ ...prev, [tile]: before }));
          setArrangeError('That order could not be reset. Please try again.');
        })
        .finally(() => setArrangeBusyTile(null));
    },
    [eventId, pinsByTile],
  );

  // Escape leaves rearrange mode. A mode with no visible way out is a trap, and
  // the Done button is only visible while the rail is on screen.
  useEffect(() => {
    if (!arrangeTile) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setArrangeTile(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [arrangeTile]);

  /** Every tile in a folder as a CoverageTile (`order` = taxonomy walk index). */
  const coverageByFolder = new Map<string, CoverageTile[]>();
  {
    let walk = 0;
    for (const f of folders) {
      const rows: CoverageTile[] = [];
      for (const t of f.tiles) {
        rows.push({
          tile: t.tile,
          folder: f.folder,
          slug: f.slug,
          label: t.label,
          vendorCount: t.vendors.length,
          lockedCount: t.vendors.filter((v) => isBookedView(v)).length,
          // PR-H · derived upstream by the one shared core and read here, never
          // re-worked out. Always 0 while the flag is off.
          askedCount: t.vendors.filter((v) => v.lockRequestState === 'requested').length,
          buildCount: t.vendors.filter((v) => buildPickSet.has(v.vendorId)).length,
          covered: Boolean(coveredByTile[t.tile]),
          order: walk++,
        });
      }
      coverageByFolder.set(f.folder, rows);
    }
  }
  // ── Adaptive category set (Explore Replan PR-C · decision #6) ─────────────
  // The bench shows the couple's IN-PLAN tiles; the rest sit in a per-folder
  // "＋ Add to your event" chip pool. The rule itself is pure and unit-tested in
  // lib/explore-in-plan.ts — including the reason `inPlan` and `coverage` are
  // two sets (a wedding has no onboarding plan to seed from, and collapsing its
  // ~53-row bench to whatever is already shortlisted would be an amputation,
  // not an adaptation). Locks pin a tile in plan no matter what; the deep-link
  // target is pinned too so `?open=` always lands on a row.
  const inPlanResolution = resolveBenchRing({
    tiles: folders.flatMap((f) =>
      f.tiles.map((t) => ({
        tile: t.tile,
        planned: t.planned,
        vendorCount: t.vendors.length,
        lockedCount: t.vendors.filter((v) => isBookedView(v)).length,
      })),
    ),
    excludedTiles,
    // 📋 The OPEN category is pinned too: a category opened from the thumb row's search shows while it is open, even
    // with nobody in it yet (owner 2026-11-12 — Find lists only what was added; the rest is reached through search).
    pinnedTile: replan ? (openTile ?? initialOpenTile) : initialOpenTile,
    // The starter ring belongs to the one-screen shape only.
    starterTiles: replan ? starterTiles : undefined,
    // 📋 FIND LISTS ONLY THE CATEGORIES THE COUPLE ADDED (owner 2026-11-12, "Yes, build it" on the organized-Find
    // prototype; the count is *"only the ones listed"*). `lib/explore-in-plan.ts` `listedOnly`.
    listedOnly: replan,
  });
  // Flag OFF → null everywhere below, so every adaptive branch is skipped and
  // the bench renders exactly as it does in production today.
  const inPlanTiles = replan ? inPlanResolution.inPlan : null;

  // The strip shows IN-PLAN categories only (decision #5) — with the flag on
  // that is PR-C's coverage set (which adjusts "Covered X of Y" to the in-plan
  // size, spec §5.2); with it off it stays the onboarding plan the chip strip
  // it replaces already drew, so `openPlan` still reaches every tile.
  const stripSource = inPlanTiles ? inPlanResolution.coverage : plannedTileSet;
  const stripTiles = orderCoverageTiles(
    [...coverageByFolder.values()].flat().filter((t) => stripSource.has(t.tile)),
    daysUntilWedding,
  );
  // "Covered N of M" over the ring — booked or covered (`ringCoveredCount`).
  const ringCovered = ringCoveredCount(stripTiles.map((t) => coverageStateOf(t)));
  // 🧭 Under the calm header the shell draws the count — "6 of 14 covered" and its bar (cover-ring.tsx).
  const coverInHeader = useCoverHeaderOwnsTheCount() && replan;
  usePublishCoverRing(ringCovered, stripTiles.length, coverInHeader);
  /** tile → its CoverageTile, for each row's own state word. */
  const coverageByTile = new Map([...coverageByFolder.values()].flat().map((t) => [t.tile, t] as const));

  /** Where a row head pins: the top bar plus the shell's pinned block (`--stick-h`). */
  function stickLine(): number {
    const el = benchRef.current;
    return el ? parseFloat(getComputedStyle(el).getPropertyValue('--stick-h')) || 0 : 0;
  }
  /**
   * A tap on a row's header (BUTTON_RULE rule 6): scrolled INTO the category —
   * its header pinned, its first card above the line — the first tap goes back
   * to its first card and folds nothing; at its top, the tap folds it. Opening
   * a row lands its first card under the pinned block.
   */
  function tapRowHead(tile: string, isOpen: boolean) {
    const row = replan ? document.getElementById(benchTileAnchorId(tile)) : null;
    if (row && isOpen && row.getBoundingClientRect().top < stickLine() - 2) {
      scrollBenchAnchor(benchTileAnchorId(tile));
      return;
    }
    if (openAll) toggleFolded(tile);
    else setOpenTile(isOpen ? null : tile);
    if (replan && !isOpen) setLanding((cur) => ({ tile, n: (cur?.n ?? 0) + 1 }));
  }
  // Opening a row lands its first card under the pinned block. No guessed
  // delay: one frame after the commit that opened it, and once more when the
  // unfold (and the fold of whichever row closed above it) has finished —
  // `transitionend` is the moment the layout is final. The listener answers
  // ONCE, so folding the row later does not pull the page back to it.
  // 📌 THE PAGE MAKES ROOM FIRST (owner 2026-10-25, *"when i tapped food trucks it should expand and pin foodtrucks on
  // the top"*): a row low in the list cannot be scrolled past the page's end, so the bench gets exactly the padding the
  // page is short of (`lib/pin-room.ts`) before each scroll — measured again once the unfold has finished.
  const [landing, setLanding] = useState<{ tile: string; n: number } | null>(null);
  useLayoutEffect(() => {
    if (!landing) return;
    const id = benchTileAnchorId(landing.tile);
    const row = document.getElementById(id);
    const land = () => {
      if (row && benchRef.current) makeRoomToPin(row, benchRef.current);
      scrollBenchAnchor(id);
    };
    const frame = requestAnimationFrame(land);
    const settle = (e: TransitionEvent) => {
      if (e.propertyName !== 'grid-template-rows') return;
      row?.removeEventListener('transitionend', settle);
      land();
    };
    row?.addEventListener('transitionend', settle);
    // 📌 THE LINE MOVES BECAUSE OF THE LANDING (owner 2026-10-29, "it made the service card not placed properly"): a
    // landing that scrolls up brings the phone's top bar back, `--stick-h` grows, and the head pinned over its own first
    // card. The landing holds its line until the person scrolls (`lib/pin-landing.ts`).
    const release = holdLandingLine(benchRef.current?.closest<HTMLElement>('[data-budget-build-takeover]') ?? null, land, {
      row,
      holder: benchRef.current,
    });
    return () => {
      cancelAnimationFrame(frame);
      row?.removeEventListener('transitionend', settle);
      release();
    };
  }, [landing]);
  // Each open category carries its own head's height (`--cat-head-h`), so a card scrolled to lands under the head.
  useEffect(
    () => measureOpenHeads(benchRef.current, '.cat.open', ':scope > .cat-head-row'),
    [openTile, openAll, folded],
  );
  // Nothing open → no room held: the page is its own length again.
  useEffect(() => {
    if (!openTile && !openAll) dropPinRoom(benchRef.current);
  }, [openTile, openAll]);
  /** A header tap while every category is open folds, or re-opens, just that one. */
  function toggleFolded(tile: string) {
    setFolded((cur) => {
      const next = new Set(cur);
      if (next.has(tile)) next.delete(tile);
      else next.add(tile);
      return next;
    });
  }
  /** ⇕ Expand all / Collapse all — as the prototype: a clean slate each way, from the top. */
  function toggleOpenAll() {
    setFolded(new Set());
    setOpenAll((on) => {
      if (on) {
        setOpenFolder(null);
        setOpenTile(null);
      }
      return !on;
    });
    window.scrollTo({ top: 0 });
  }
  /** The rows on the bench — what "the categories on your event" means here. */
  const benchRows = folders.flatMap((f) =>
    f.tiles.filter((t) => !inPlanTiles || inPlanTiles.has(t.tile)).map((t) => ({ t, group: f.label })),
  );
  /** Every category NOT on the event — what "＋ Add to your event" offers. */
  const poolRows = inPlanTiles
    ? folders.flatMap((f) => f.tiles.filter((t) => !inPlanTiles.has(t.tile)).map((t) => ({ t, f })))
    : [];
  /** The "Add a category" row's second line — the first three of `poolRows`, in its order. */
  const addCategoryLine = addCategoryPreview(poolRows.map(({ t }) => t.label));
  /**
   * GO TO A CATEGORY from the thumb row's empty box (owner 2026-10-29, Find v4.8): the open one folds, the picked one
   * opens and lands pinned (the same landing a head tap makes). False → not on this page.
   */
  function goToCategory(tile: string): boolean {
    // 📋 Any category of the event's taxonomy opens here — one that is not listed yet shows while it is open
    // (owner 2026-11-12: new categories are reached through this search).
    if (!(replan ? folders.some((f) => f.tiles.some((t) => t.tile === tile)) : benchRows.some((r) => r.t.tile === tile))) return false;
    if (openAll) {
      setOpenAll(false);
      setFolded(new Set());
    }
    setOpenTile(tile);
    setLanding((cur) => ({ tile, n: (cur?.n ?? 0) + 1 }));
    return true;
  }
  /** ＋ Add your own: straight into the ONE open category; otherwise ask which first. */
  function addYourOwn(typed = '') {
    // The name typed in the box rides into the walk's first step (the
    // prototype: "type a name in the box first, then ＋").
    typedForAdd.current = typed.trim();
    if (scopeRow) setManual({ category: scopeRow.t.category, label: scopeRow.t.label, name: typedForAdd.current, tile: scopeRow.t.tile });
    else setAddAsk(true);
  }

  function openPlan(folder: string, tile: string, slug: string) {
    setOpenFolder(folder);
    setOpenTile(tile);
    // Scroll the folder into view after it expands (next frame).
    //
    // Target unchanged (the FOLDER anchor): this path expands a folder that was
    // collapsed, and while the 0fr→1fr transition runs the leaf rows have no
    // height yet, so aiming at the leaf here would land on a position that no
    // longer exists 240ms later. The mount path below has no such problem —
    // there the folder is open on the FIRST paint, so nothing animates.
    // Routed through the shared helper only so reduced motion is honoured.
    window.setTimeout(() => {
      scrollBenchAnchor(benchFolderAnchorId(slug));
    }, 60);
  }

  // ── Deep-link landing — THE BENCH OWNS THIS SCROLL (2026-07-29) ────────────
  // Fixes the owner's "still needs your decision doesn't jump to the exact
  // accordion cell". Two defects, one handler:
  //
  //  1. There was no leaf anchor at all — only `#slfold-<slug>` — so the
  //     doorway could not aim at the category even in principle. The leaf row
  //     now renders `#sltile-<tile>` (see `benchTileAnchorId`).
  //  2. The doorway guessed a 220ms `setTimeout` after `router.push`. That push
  //     changes `page.tsx`'s `key={`sl-${sp.open ?? ''}`}`, which REMOUNTS this
  //     component — and a caller cannot observe a remount it does not own. The
  //     miss was silent, because it ended in `?.scrollIntoView()` on a null.
  //
  // So the scroll moves here, where the remount is observable: this effect IS
  // the remount. No millisecond is guessed. `useLayoutEffect` + one frame is
  // exact rather than hopeful, because `openFolder`/`openTile` are seeded in the
  // `useState` initialisers above — `.fold.open` / `.cat.open` are therefore
  // present on the FIRST paint, no expand transition runs, and layout is final
  // by the time the frame callback fires. (The frame is only there to let the
  // browser complete that first paint before we measure it.)
  //
  // Mount-only on purpose: `initialOpenTile` is fixed for a component instance
  // (the page re-keys on it), so a changed deep link arrives as a NEW mount.
  useLayoutEffect(() => {
    // Flag OFF → byte-identical to today, including this doing nothing: the
    // checklist's `?open=` deep link lands the category open but unscrolled,
    // exactly as it ships.
    if (!replan || !deepLinkFolderSlug || !initialOpenTile) return;
    const frame = requestAnimationFrame(() => {
      // Falls back to the folder if the leaf row isn't on the bench (the tile
      // is pinned in-plan by `resolveInPlanTiles`, so this is belt-and-braces).
      if (!scrollBenchAnchor(benchTileAnchorId(initialOpenTile))) {
        scrollBenchAnchor(benchFolderAnchorId(deepLinkFolderSlug));
      }
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Bench search — filter folders to tiles (or their considered vendors) matching
  // the query; while searching, every matching folder + tile shows expanded.
  const q = query.trim().toLowerCase();
  // With a category pinned the box searches THAT category (its cards below);
  // with none it searches everything and the rows with a hit unfold.
  // THE SCOPE (owner 2026-10-07: *"apply this rule to the suppliers as well but just the search and add depending on
  // the category they are in"*; 2026-10-13: *"whatever category is picked, that is where we add manually and
  // search"*): the ONE open category — the moment it opens, not only once its header has pinned. Expand all is no one
  // category, so it searches everything (`thumbScopeTile`, executed in `lib/suppliers-shell.test.ts`).
  const scopeTile = replan ? thumbScopeTile({ openTile, openAll }) : null;
  const scopeRow = scopeTile ? (benchRows.find((r) => r.t.tile === scopeTile) ?? null) : null;
  const searching = q.length > 0 && !scopeRow;
  // A TYPED SERVICE NAME LANDS ON THAT SERVICE (owner 2026-10-29, Find v4: ≥ 3 letters) — in the open category, the
  // ✎ then shows only it ticked; the words are not also a search (they named a service, not a shop).
  const scopeListed = scopeTile ? (listedByTile[scopeTile]?.listed ?? null) : null;
  const typedService = scopeTile && scopeListed && scopeListed.length > 1 ? matchServiceQuery(q, scopeListed.map((l) => l.service)) : null;
  const typedServiceKey = typedService ? `${scopeTile}|${typedService.key}` : '';
  useEffect(() => {
    if (!typedService || !scopeTile || !scopeListed) return;
    setHiddenByTile((cur) => ({ ...cur, [scopeTile]: scopeListed.map((l) => l.service.key).filter((k) => k !== typedService.key) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typedServiceKey]);
  const scopedQ = scopeRow && !typedService ? q : '';
  const visibleFolders = searching
    ? folders
        .map((f) => ({
          ...f,
          tiles: f.tiles.filter(
            (t) =>
              t.label.toLowerCase().includes(q) ||
              t.vendors.some((v) => v.name.toLowerCase().includes(q)),
          ),
        }))
        .filter((f) => f.tiles.length > 0)
    : folders;
  // 🔎 WHEN THE SHORTLIST HAS NO MATCH (walk 13 Nov 2026, `./bench-search-fallback.ts`): a hit is only a hit if its
  // row is DRAWN — a matching category that is not on the event drew nothing, and said nothing either.
  const drawnHit = visibleFolders.some((f) => f.tiles.some((t) => !inPlanTiles || inPlanTiles.has(t.tile)));
  const shortlistMissed = searching && !drawnHit;
  const categoryHits = shortlistMissed ? categoryHitsFor(q, poolRows.map(({ t, f }) => ({ tile: t.tile, label: t.label, f }))) : [];
  const [marketHits, setMarketHits] = useState<{ q: string; results: BenchMarketResult[]; unreadable: boolean } | null>(null);
  useEffect(() => {
    if (!shortlistMissed || q.length < 2) return;
    let cancelled = false;
    void searchMarketplaceForBench(eventId, q)
      .then((res) => {
        if (!cancelled) setMarketHits({ q, ...res });
      })
      .catch(() => {
        if (!cancelled) setMarketHits({ q, results: [], unreadable: true });
      });
    return () => {
      cancelled = true;
    };
  }, [eventId, q, shortlistMissed]);
  const tilesOnEvent = new Set<string>(benchRows.map((r) => r.t.tile));
  const tilesOnPage = new Set<string>(folders.flatMap((f) => f.tiles.map((t) => t.tile)));
  const tileLabelOf = new Map<string, string>(folders.flatMap((f) => f.tiles.map((t) => [t.tile, t.label] as const)));
  const shopHits =
    shortlistMissed && marketHits?.q === q
      ? marketHits.results.flatMap((r) => {
          const tile = shopHitTile(r.tiles, tilesOnEvent, tilesOnPage);
          return tile ? [{ r, tile }] : [];
        })
      : [];
  /** A shop hit: its category row opens, searched by the shop's name — its card and "Ask for a quote" are there. */
  const openShopHit = (tile: string, name: string) => {
    const pool = poolRows.find((p) => p.t.tile === tile);
    if (pool && !tilesOnEvent.has(tile)) {
      if (!planEditing) addTileToPlan(pool.t.tile, pool.f.folder, pool.f.slug);
    } else {
      goToCategory(tile);
    }
    setBoxText(name);
  };
  /** A category hit: the "Add a category" picker's own add — the row opens, the box empties. */
  const openCategoryHit = (tile: string) => {
    const pool = poolRows.find((p) => p.t.tile === tile);
    if (!pool || planEditing) return;
    setBoxText('');
    addTileToPlan(pool.t.tile, pool.f.folder, pool.f.slug);
  };


  // Rebuilt from pairs on this side of the boundary — see the `unread` prop.
  // `measured: false` when the prop is absent, so a page that has not plumbed
  // the read shows NO badges rather than a screenful of zeros.
  const benchUnread = useMemo<BenchUnread>(
    () => ({ countByThread: new Map(unread?.pairs ?? []), measured: unread?.measured === true }),
    [unread],
  );

  // ONE dropdown for every way to order the bench (owner rule 2026-09-28:
  // a choice of several is a dropdown, never a pill row — the seven pills
  // ran off a 375 phone). The two kinds stay visibly apart as two labelled
  // groups: the five RANKING LENSES (one scorer, five weight vectors, every
  // card carrying its reason) and the two PLAIN SORTS, which are a user job
  // ("just show me the cheapest"), not a recommendation. "Lowest price"
  // could not be a lens even if we wanted it to be — `priceFitScore` ties
  // every in-budget vendor at 1.0. A lens the bench cannot offer is listed
  // but not pickable, with its reason beside it.
  const sortMenu = (
    <PickMenu
      label="Sort by"
      value={replan ? effectiveSort : sort}
      dataAttr="data-bench-sort"
      options={
        replan
          ? [
              ...lensChips.map((c) => ({
                key: c.key,
                label: c.label,
                group: 'Ranked for you',
                disabledNote: c.disabled ? (c.reason ?? 'not available here') : undefined,
              })),
              ...BENCH_PLAIN_SORTS.map((s) => ({ key: s.key, label: s.label, group: 'Simple order' })),
            ]
          : BENCH_SORTS.map((s) => ({ key: s.key, label: s.label }))
      }
      onPick={(key) => setSort(key as BenchSort)}
      className={`border border-ink/15 ${SUP_REACH_Y}`}
    />
  );

  return (
    <BenchLocalCtx.Provider value={benchLocal}>
    {toast ? (
      <PeekToast
        key={toast.key}
        tone={toast.tone}
        data="suppliers"
        onGone={() => setToast((t) => (t?.key === toast.key ? null : t))}
        onRetry={toast.retry}
      >
        {toast.text}
      </PeekToast>
    ) : null}
    <SheetDoorCtx.Provider value={replan ? sheetDoor : null}>
    <UnreadCtx.Provider value={benchUnread}>
    <PayDueCtx.Provider value={payHrefByVendorId}>
    <TakenOnCtx.Provider value={takenOnLabel}>
    <InviteStatusCtx.Provider value={inviteStatusByVendorId}>
    <PriceLineCtx.Provider value={selfAddedPriceLines}>
    <ServiceCardCtx.Provider value={serviceLook}>
    <MallEventCtx.Provider value={mallEvent}>
    <div className="slcat" ref={benchRef}>
      <style>{SLCAT_CSS}</style>
      {/* The remove confirm. It must live INSIDE the rendered tree or
          `confirm()` resolves against a dialog that was never mounted —
          the hook's own docblock says so. */}
      {removeConfirmDialog}
      {/* THE ROLL-UP · the first thing on the bench, above the coverage strip
          and every folder, so the couple learns there is something to read
          before they open a single category. Owner: the sticky Picks column
          carries at most this line; the per-supplier detail belongs on the
          bench card, in the wide left column where they spend their time. */}
      <BenchRollUp folders={folders} standings={standings} />
      {/* 📋 A BRAND-NEW EVENT (owner 2026-11-12, the organized-Find prototype): Find lists only the categories with
          someone asked or booked, so before the first one there is nothing to list — said, with the way in. */}
      {replan && !searching && benchRows.length === 0 ? (
        <div className="slempty" data-find-empty="">
          {/* 🧹 R3 (27 Nov): one line — the explaining paragraph is gone. Its action is the thumb row (search · ＋). */}
          <p className="se-t">No suppliers yet.</p>
        </div>
      ) : null}
      {replan && stripTiles.length > 0 && coverInHeader ? null : replan && stripTiles.length > 0 ? (
        /* "Covered N of M" — the ring IS the rows below now (owner 2026-10-07:
           one screen; a category unfolds in place). The Coverage Strip's icon
           tiles drew the same categories a second time, so they are gone; its
           count stays, and it counts a category that is BOOKED as covered, as
           the prototype does (the strip counted only "I'm done"). The heading
           "Cover your event" is the section's own, in the shell. */
        <p className="rowsum" data-ring-count="">
          Covered <Count value={ringCovered} id="sup-ring-covered" /> of{' '}
          <Count value={stripTiles.length} id="sup-ring-total" />
        </p>
      ) : plannedList.length > 0 ? (
        <div className="plan-strip">
          <p className="plan-eyebrow">
            <Sparkles size={11} strokeWidth={2} aria-hidden /> From your plan
          </p>
          <div className="plan-chips">
            {plannedList.map((p) => (
              <button
                key={p.tile}
                type="button"
                className={`plan-chip${p.done ? ' done' : ''}`}
                onClick={() => openPlan(p.folder, p.tile, p.slug)}
              >
                <span className="pc-dot" aria-hidden />
                {p.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {/* PR-G1 · the convergence banner. Between the Coverage Strip and the
          bench, because that is where the narrowing it reports is happening.
          Server-resolved; null on an open window, so the surface stays calm
          until the couple's build actually says something. */}
      {/* 📅 A SETTLED date ('anchored' — "Your date is set: …") draws no banner under the calm header (owner
          2026-10-26): the date is already on the date · place line above, and "free that day" is in the ⓘ. A conflict,
          a narrowing build and "Booking these suppliers sets your date" still show here — they are news, not detail. */}
      {convergence && !(coverInHeader && convergence.tone === 'anchored') ? (
        // 🔔 Inventory #32 — a LIVE notice (info) in the one notice system (owner approved 14 Nov 2026), drawn where it
        // stands (between the Coverage Strip and the bench): a fact about the build that is true right now, no close —
        // it leaves when the build changes.
        <InlineNotice
          kind="live"
          tone={convergence.tone === 'conflict' ? 'warning' : 'info'}
          closable={false}
          noticeKey={`build-date:${convergence.tone}`}
          mark={
            <span className="cv-i" aria-hidden>
              {convergence.tone === 'conflict' ? (
                <CalendarX2 size={15} strokeWidth={1.9} />
              ) : convergence.tone === 'converged' ? (
                <CalendarCheck size={15} strokeWidth={1.9} />
              ) : (
                <CalendarDays size={15} strokeWidth={1.9} />
              )}
            </span>
          }
          title={convergence.headline}
          detail={convergence.detail}
          className={`convrg-n t-${convergence.tone} mb-3.5`}
        />
      ) : null}
      {/* The pre-replan bench keeps its bar above the folders. On the one-screen
          page the SAME dropdown sits in each open category's "More to compare"
          head (the prototype's place for it) — one control, one value. */}
      {replan ? null : (
        <div className="sortbar">
          <span className="sortbar-lbl" aria-hidden>Sort by</span>
          {sortMenu}
        </div>
      )}
      {replan ? null : (
      <div className="bench-search">
        <Search size={16} strokeWidth={1.75} aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search suppliers"
          aria-label="Search your shortlist or add your own"
        />
        {/* ✕ — the ONE shared clear (components/clear-field.tsx, owner 2026-10-31): it was a hand-drawn "×" standing
            beside the browser's own search ✕ — two on one box. */}
        {query ? <ClearButton label="Clear search" className="bs-x" onClear={() => setQuery('')} /> : null}
      </div>
      )}
      {/* SEARCH OR ADD (owner 2026-10-24: *"we will show the result on the page itself. not a new screen. So it
          searches what we already have on the shortlist, what service card has that, or add my own new supplier's
          service card manually that i can give the supplier itself."*). The results stay HERE: a hit opens under its
          own category row below, and nothing in this block leaves the page — the whole-marketplace rows to `/v/…`
          and the "See all results" door to `/explore` are gone. The last row adds what was typed (`bench-add`). */}
      {shortlistMissed ? (
        <div className="bench-empty" data-bench-empty="">
          Nothing in your shortlist matches “{query.trim()}”.{' '}
          {categoryHits.length > 0 || shopHits.length > 0 ? 'On Setnayan:' : 'Add them as your own below.'}
        </div>
      ) : null}
      {/* 🔎 ON SETNAYAN — the categories not on the event, then the marketplace's shops, matching the words. Rows in
          the "Add a category" row's own shape; nothing leaves the page. */}
      {categoryHits.map((h) => (
        <div key={`cat-${h.tile}`} className={`addmore ${FORM_ROW_RULE}`} data-bench-hit-category={h.tile}>
          <button type="button" className="addcat sn-press sn-press-ring" disabled={planEditing} onClick={() => openCategoryHit(h.tile)}>
            <span className="addcat-ic" aria-hidden>
              <Plus size={18} strokeWidth={1.75} />
            </span>
            <span className="addcat-t">
              <span className="addcat-nm">{h.label}</span>
              <span className={FORM_ROW_SUBLINE}>Category · add it to your event and see its suppliers</span>
            </span>
          </button>
        </div>
      ))}
      {shopHits.map(({ r, tile }) => (
        <div key={`shop-${r.vendorProfileId}`} className={`addmore ${FORM_ROW_RULE}`} data-bench-hit-shop={r.vendorProfileId}>
          <button type="button" className="addcat sn-press sn-press-ring" disabled={planEditing} onClick={() => openShopHit(tile, r.name)}>
            <span className="addcat-ic" aria-hidden>
              <Store size={18} strokeWidth={1.75} />
            </span>
            <span className="addcat-t">
              <span className="addcat-nm">{r.name}</span>
              <span className={FORM_ROW_SUBLINE}>
                {[tileLabelOf.get(tile) ?? null, r.city].filter(Boolean).join(' · ')}
              </span>
            </span>
          </button>
        </div>
      ))}
      {shortlistMissed && marketHits?.q === q && marketHits.unreadable ? (
        <div className="bench-empty" data-bench-market-unread="">Couldn’t search Setnayan’s suppliers just now.</div>
      ) : null}
      {visibleFolders.map((folder) => {
        // The one-screen shape has NO folder level: every folder is open and
        // headless, so its categories are simply the next rows of one list.
        const folderOpen = replan || searching || openAll || openFolder === folder.folder;
        // Folder-head summary (Explore Replan PR-B · decision #8). Computed over
        // the FULL folder (not the search-filtered slice) so the numbers stay
        // true while a query narrows the visible rows.
        const fsum = inPlanTiles
          ? folderSummaryOf(coverageByFolder.get(folder.folder) ?? [], inPlanTiles)
          : replan
            ? folderSummaryOf(coverageByFolder.get(folder.folder) ?? [], plannedTileSet)
            : null;
        // PR-C — split the folder's (already search-filtered) tiles into the
        // rows the couple planned and the "＋ Add to your event" chips. Flag OFF
        // → every tile is a row, exactly as today.
        const rowTiles = inPlanTiles
          ? folder.tiles.filter((t) => inPlanTiles.has(t.tile))
          : folder.tiles;
        const poolTiles = inPlanTiles
          ? folder.tiles.filter((t) => !inPlanTiles.has(t.tile))
          : [];
        const FolderIcon = folderIcon(folder.folder);
        // A folder with no category on the event draws nothing at all.
        if (replan && rowTiles.length === 0) return null;
        return (
          <section
            key={folder.folder}
            id={benchFolderAnchorId(folder.slug)}
            className={`fold${folderOpen ? ' open' : ''}${replan ? ' flat' : ''}`}
            // 📌 While searching, a folder that is still drawn holds a hit — the first is pinned (lib/search-pin.ts).
            data-search-result={searching ? '' : undefined}
          >
            {replan ? null : (
            <>
            <div className="fold-head-row" style={{ display: 'flex', alignItems: 'center' }}>
            <button
              type="button"
              className="fold-head"
              aria-expanded={folderOpen}
              style={{ flex: 1, minWidth: 0 }}
              onClick={() => {
                // With every category open, a folder head leaves them so:
                // "Collapse all" is the control that closes them.
                if (openAll) return;
                setOpenFolder(folderOpen ? null : folder.folder);
                setOpenTile(null);
              }}
            >
              {/* Visual parity 2026-07-28 — the prototype gives every folder
                  row a glyph and the live bench had none. Lucide, from the
                  SHARED `WEDDING_FOLDER_ICON` the /explore strip already uses;
                  the prototype's emoji are a prototyping shortcut and do not
                  come across. Decorative only: the label beside it is the
                  accessible name, so the icon is aria-hidden. */}
              <span className="fold-l">
                <span className="fold-ic" aria-hidden>
                  <FolderIcon size={17} strokeWidth={1.7} />
                </span>
                <span className="fold-nm">{folder.label}</span>
              </span>
              <span className="fold-rt">
                {fsum ? (
                  <span className="fsum">
                    {fsum.locked > 0 ? (
                      <span className="s lk">{FOLDER_SUMMARY_LOCKED(fsum.locked)}</span>
                    ) : null}
                    {fsum.toDecide > 0 ? (
                      <span className="s td">{FOLDER_SUMMARY_TO_DECIDE(fsum.toDecide)}</span>
                    ) : null}
                    {fsum.allCovered ? (
                      <span className="s dn">{FOLDER_SUMMARY_ALL_COVERED}</span>
                    ) : null}
                    {fsum.more > 0 ? (
                      <span className="s ad">{FOLDER_SUMMARY_MORE(fsum.more)}</span>
                    ) : null}
                    <UnreadRollupBadge vendors={folder.tiles.flatMap((x) => x.vendors)} />
                  </span>
                ) : (
                  <span className={`fold-meta${folder.pickCount > 0 ? ' has' : ''}`}>
                    {folder.pickCount > 0
                      ? `${formatCount(folder.pickCount)} considering`
                      : countNoun(folder.tiles.length, 'category', 'categories')}
                    <UnreadRollupBadge vendors={folder.tiles.flatMap((x) => x.vendors)} />
                  </span>
                )}
                <ChevronDown className="fold-chev" size={17} strokeWidth={1.75} aria-hidden />
              </span>
            </button>
            {/* The folder ⓘ — a SIBLING of the head button, not nested inside
                it (buttons cannot nest), exactly as `cat-head-row` already does
                one level down. Measured 2026-09-06: all 16 folders had no ⓘ at
                all, so a collapsed "Specialty" or "Dining extras" told a couple
                nothing until they expanded it. Reuses `.cat-info` so the two
                levels look and behave identically. */}
            {/* The ONE ⓘ template (§ 9 kind 7): a centred popup with "Got it"
                on a phone, a note on a computer — never a box in the list. */}
            <Explain title={folder.label} label={folderHintButtonLabel(folder.label)} data="folder-hint" className="cat-info">
              {folder.hint}
            </Explain>
            </div>
            </>
            )}
            <div className="fold-collapse">
              <div className="fold-body">
                {rowTiles.map((t) => {
                  const tileOpen = isCategoryOpen({ tile: t.tile, searching, openTile, openAll, folded });
                  const coveredGroup = coveredByTile[t.tile] ?? null;
                  // Phase 1b PR-4 — the leaf canonical with a saved requirements
                  // row for this tile (if any) drives the "saved request" icon.
                  const savedCanonical = savedRequirementCanonicalByTile[t.tile] ?? null;
                  // Whether this category may be removed from the plan. (Its ⓘ is `t.hint` — always an answer,
                  // resolved from Admin by `buildShortlistFolders`; owner 2026-10-31 "there is not (i)".)
                  // A covered copy names the row it was booked under —
                  // "Seda Vertis North · with Reception" (owner 2026-10-21).
                  const lockedNames = lockedNamesOf(t.vendors);
                  const removable =
                    replan && canRemoveTileFromPlan({ lockedCount: lockedNames.length });
                  const rowError = planError?.tile === t.tile ? planError.message : null;
                  const rowRetry = planError?.tile === t.tile ? planError.retry : undefined;
                  // Slice D — the rail-end card flips from "Find more" to
                  // "＋ Add another {tile}" once this category has a lock AND
                  // its group allows more picks. The group is resolved at TILE
                  // grain here (the category the couple is looking at), not per
                  // card; null → the rule can't apply and "Find more" stands.
                  const tileGroupId = replan
                    ? planGroupForCategory(categoryForTile(t.tile))
                    : null;
                  const addAnother = railEndIsAddAnother({
                    enabled: replan,
                    lockedCount: lockedNames.length,
                    planGroupId: tileGroupId,
                    onePerEventGroups,
                  });
                  // PR-G1 — sort FIRST (the couple's chosen order), then sink
                  // the schedule clashes to the end. Stable: the sink only
                  // moves the losers, it never reshuffles the winners.
                  //
                  // §15 — "the couple's chosen order" is now their chosen LENS.
                  // The two features compose cleanly and in this order only: the
                  // lens decides merit, the sink is a partition applied AFTER it
                  // and never a term inside the score.
                  //
                  // §S8 — PINS BEAT SORT. The couple's own order is applied to
                  // the lens's answer, never instead of it: a card they dragged
                  // holds its slot, everything else keeps the order the lens
                  // gave it, and a supplier who arrives later lands in its
                  // normal computed position among the unpinned rather than
                  // jumping the queue. All of that is decided in
                  // `lib/bench-arrangement.ts`; this file renders.
                  //
                  // The composition order is the shipped one, with one step
                  // inserted: lens → the couple's own hand → sink the clashes.
                  // The sink stays LAST because it is a partition over whatever
                  // order was chosen, not a term inside it.
                  const tilePins = pinsByTile[t.tile] ?? [];
                  // The pinned category's own search: its cards, by name.
                  const railVendors =
                    scopedQ && scopeTile === t.tile
                      ? t.vendors.filter((v) => v.name.toLowerCase().includes(scopedQ))
                      : t.vendors;
                  const scopedNone = scopedQ.length > 0 && scopeTile === t.tile && railVendors.length === 0;
                  // 🔖 Saved first (owner 20 Nov): a supplier saved to this event leads the rail — only when the venue is
                  // in their reach AND they are free on the date (`lib/saved-first.ts`). Then the couple's own pins.
                  const arrangedRail = applyBenchArrangement(
                    savedFirst(
                      sortWithReasons(railVendors, effectiveSort, sortShapeFor<ShortlistVendor>((v) => v.ceremonyDistanceKm ?? null)),
                      ({ v }) => benchSavedGoesFirst(v),
                      // ★ Chosen stays first (6 Sep hoist ruling); saved go next.
                      ({ v }) => isBookedView(v),
                    ),
                    tilePins,
                    (e) => e.v.vendorId,
                  );
                  // PR-G2 · the HARD tier comes out FIRST — a supplier whose own
                  // calendar shows the committed day taken — so the rail reads,
                  // in the spec's §6 order: fits · "Doesn't fit your build" ·
                  // "Not available on your date". Same predicate as the card's
                  // resolver and the Picks column; moved, never dropped.
                  const availability = sinkUnavailable(arrangedRail, ({ v }) =>
                    isUnavailableOnDate(replan, v),
                  );
                  const rail = partitionByBuildFit(
                    availability.available,
                    ({ v }) =>
                      v.buildFit === 'clash'
                        ? { fits: false, clashWith: v.buildClashWith }
                        : null,
                  );
                  // The order the couple is actually looking at — the only order
                  // a drop index can be measured against.
                  const railOrder = rail.fits.map(({ v }) => v.vendorId);
                  const isArranging = arrangeTile === t.tile;
                  const tileBusy = arrangeBusyTile === t.tile;
                  const showsArrangement = hasVisibleArrangement(
                    tilePins,
                    t.vendors.map((v) => v.vendorId),
                  );
                  const CatIcon = tileIcon(t.tile);
                  const rowCoverage = coverageByTile.get(t.tile);
                  // "· N yours" and "N to decide" count a supplier saved here this visit at once (answered in place).
                  const yours = t.vendors.length + savedInPlaceCount(local, t.tile, new Set(t.vendors.map((v) => v.vendorId)));
                  const rowState = replan
                    ? categoryRowState({
                        lockedCount: rowCoverage?.lockedCount ?? 0,
                        covered: rowCoverage?.covered ?? false,
                        vendorCount: yours,
                        quoteInCount: t.vendors.filter((v) => standings[v.vendorId]?.needsYou === true).length,
                      })
                    : null;
                  // A booking settles the category: nothing more to compare.
                  const rowBooked = (rowCoverage?.lockedCount ?? 0) > 0;
                  // 📋 THE OPENED CATEGORY, IN ITS OWN ORDER (owner 2026-11-12, the organized-Find prototype): what the couple
                  // is planning first — Booked, then Asked — each under its own label; the cards are the same cards.
                  const fitCard = ({ v, reason }: (typeof rail.fits)[number]) => (
                                <VendorCard
                                  key={v.vendorId}
                                  v={v}
                                  reason={reason}
                                  eventId={eventId}
                                  tileLabel={t.label}
                                  tile={t.tile}
                                  dates={dateViewFor(v)}
                                  arrange={{
                                    active: isArranging,
                                    busy: tileBusy,
                                    grabbed: grabbedCard === v.vendorId,
                                    onEnter: () => setArrangeTile(t.tile),
                                    canLeft:
                                      keyboardMoveTarget(railOrder, v.vendorId, 'left') !== null,
                                    canRight:
                                      keyboardMoveTarget(railOrder, v.vendorId, 'right') !== null,
                                    onMove: (direction) => {
                                      const to = keyboardMoveTarget(railOrder, v.vendorId, direction);
                                      if (to === null) return;
                                      moveArrangedCard(t.tile, railOrder, v.vendorId, to);
                                    },
                                    onDragStart: () => setGrabbedCard(v.vendorId),
                                    onDragEnd: () => setGrabbedCard(null),
                                    onDropOn: () => {
                                      const from = grabbedCard;
                                      setGrabbedCard(null);
                                      if (!from || from === v.vendorId) return;
                                      const to = railOrder.indexOf(v.vendorId);
                                      if (to < 0) return;
                                      moveArrangedCard(t.tile, railOrder, from, to);
                                    },
                                  }}
                                  standing={standings[v.vendorId] ?? null}
                                  // Slice D — three-action card. The resolver is
                                  // pure + unit-tested; flag OFF returns nothing
                                  // and the card renders exactly as it shipped.
                                  actions={resolveBenchCardActions({
                                    enabled: replan,
                                    vendor: v,
                                    inBuild: buildPickSet.has(v.vendorId),
                                  })}
                                />
                  );
                  // The category's ONE door to its full search — "Search all", "Find who does this", "Search again".
                  const searchHere = () => openSearch(t.tile, t.label);
                  const bookedFits = replan ? rail.fits.filter(({ v }) => isBookedView(v)) : [];
                  const askedFits = replan ? rail.fits.filter(({ v }) => !isBookedView(v)) : rail.fits;
                  const askedCount = askedFits.length + rail.clashes.length + availability.unavailable.length;
                  return (
                    <div
                      key={t.tile}
                      // THE LEAF ANCHOR (2026-07-29). The bench used to render
                      // only `#slfold-*`, so "jump to this category" doorways
                      // could aim no closer than the folder head — the exact
                      // cell had no scroll target at all. Flag OFF → `undefined`
                      // → the attribute is not emitted and the DOM is
                      // byte-identical to today.
                      id={replan ? benchTileAnchorId(t.tile) : undefined}
                      className={`cat${tileOpen ? ' open' : ''}`}
                      data-tile={t.tile}
                      // 🔦 The Suppliers tour rings the first category drawn (the engine takes the first visible match).
                      data-tour="suppliers-category"
                    >
                      {/* The category head is a tap target to expand. The
                          "saved request" icon sits beside it as its OWN button
                          (not nested in the head button — buttons can't nest). */}
                      <div className={replan ? `cat-head-row ${FORM_ROW_RULE}` : 'cat-head-row'} style={{ display: 'flex', alignItems: 'center' }}>
                        <button
                          type="button"
                          className="cat-head"
                          aria-expanded={tileOpen}
                          onClick={() => tapRowHead(t.tile, tileOpen)}
                          style={{ flex: 1, minWidth: 0 }}
                        >
                          {/* Visual parity 2026-07-28 — a glyph per leaf row,
                              same Lucide source (`tileIcon`) the Coverage Strip
                              tiles already draw from, so a category reads the
                              same in both places. `.cat-l` carries the
                              min-width:0 the ellipsis needs; `.cat-nm` keeps
                              its own truncation. Decorative → aria-hidden. */}
                          <span className="cat-l">
                            <span className="cat-ic" aria-hidden>
                              <CatIcon size={15} strokeWidth={1.7} />
                            </span>
                            {/* The name and "· N yours" are ONE run of text that
                                may wrap to a second line (the prototype's row)
                                — never an ellipsis: at 375 px "Coordinator…"
                                and "Lights & Sou…" were clipped beside their
                                own count (measured on the preview). */}
                            <span className="cat-nm">
                              {t.label}
                              {replan && yours > 0 ? (
                                <span className="cat-yours">
                                  {' '}
                                  {/* 🪟 `atOnceOnLoad` (walkthrough 29 Nov, item 13): the count-up started at 0 after hydration,
                                      so Find flashed "· 0 yours" for about a second over the true number the server
                                      drew. The true value at load; a save in place still moves it. */}
                                  · <Count value={yours} id={`sup-yours-${t.tile}`} atOnceOnLoad /> yours
                                </span>
                              ) : null}
                            </span>
                            <UnreadRollupBadge vendors={t.vendors} />
                          </span>
                          <span className="cat-rt">
                            {/* Free first-venue-shortlist carve-out (owner
                                2026-07-09 · Pricing.md § 00): presentational
                                chip, live only while the venue shortlist is
                                empty (the offer's "first" gate). */}
                            {isSaiAssistFreeForCategory(t.category) &&
                            t.vendors.length === 0 ? (
                              /* 🍎 `data-web-only`: the chip advertises Setnayan AI's free first
                                 shortlist — a paid web extra the iPhone app does not offer. */
                              <span className="cat-free" data-web-only="">{FREE_VENUE_ASSIST_CHIP}</span>
                            ) : null}
                            {/* "In your plan" says what the row IS, like Booked ✓ — so in the
                                one-screen shape it is the row's state word ('.cat-st'), never a
                                pill: a pill is a button (owner 2026-10-19 "pill is button if
                                with action"; 2026-10-21 "the rows do not follow our design template"). */}
                            {t.planned && t.vendors.length === 0 ? (
                              replan ? (
                                <span className="cat-st" data-row-state="planned">In your plan</span>
                              ) : (
                                <span className="cat-plan">In your plan</span>
                              )
                            ) : null}
                            {!replan && coveredGroup ? (
                              <span className="cat-plan" style={{ color: 'rgb(var(--color-ok))' }}>
                                ✓ Covered
                              </span>
                            ) : null}
                            {!replan && t.vendors.length > 0 ? (
                              <span className="cat-count">{t.vendors.length}</span>
                            ) : null}
                            {/* The row's ONE state word (the prototype's
                                `catState`): Booked ✓ · Covered ✓ · N quote in ·
                                N to decide — or nothing for an empty category. */}
                            {rowState ? (
                              <span className={`cat-st${rowState.tone === 'ok' ? ' ok' : ' wn'}`} data-row-state={rowState.kind}>
                                {rowState.n != null ? (
                                  <>
                                    {/* 🪟 `atOnceOnLoad`, like "· N yours" above: no "0 to decide" before the true number. */}
                                    <Count value={rowState.n} id={`sup-st-${rowState.kind}-${t.tile}`} atOnceOnLoad />{' '}
                                  </>
                                ) : null}
                                {rowState.words}
                              </span>
                            ) : null}
                            <ChevronDown className="cat-chev" size={16} strokeWidth={1.75} aria-hidden />
                          </span>
                        </button>
                        {/* Per-category ⓘ (PR-C · design §5.1). Its own button
                            beside the head — buttons can't nest — resolving to
                            Admin's own ⓘ text (`t.hint`, see below). No copy in JSX. */}
                        {/* ✎ SERVICES TO SHOW (owner 2026-10-29: "we want an edit icon as well. pop up will show to uncheck
                            services they do not want to see") — on the OPEN row only, so it pins with the head. Offered
                            once the list has read more than one service with cards, or could not read them (the sheet
                            then says so). "✎ 2 of 4" while any is hidden. */}
                        {/* ✎ IS SEEN ONLY ON THE HIGHLIGHTED ROW, AND COMES AND GOES (owner 2026-10-30, final Suppliers design: "this
                            and the pencil icon stays hidden until that is highlighted.. and animate it entering and leaving").
                            Once the list has been read it stays MOUNTED on its row, so closing the row can play it out: the
                            slot grows + fades in from the right as the row opens and folds away as it closes (`.cat-svc-slot`
                            below); closed it is `inert` — no press, no focus, not read. */}
                        {replan && listedByTile[t.tile] && (listedByTile[t.tile]?.listed === null || (listedByTile[t.tile]?.listed?.length ?? 0) > 1) ? (
                          (() => {
                            const listedHere = listedByTile[t.tile]?.listed ?? [];
                            const words = pencilWords(listedHere.map((l) => l.service), hiddenByTile[t.tile] ?? []);
                            return (
                              <span className="cat-svc-slot" data-cat-pen={tileOpen ? 'shown' : 'hidden'} inert={!tileOpen} aria-hidden={tileOpen ? undefined : true}>
                              <ActionButton
                                tone="neutral"
                                quiet
                                iconOnly={!words}
                                icon={Pencil}
                                label={words ?? 'What to show'}
                                name={words ? `What to show — ${words} services showing` : `What to show in ${t.label}`}
                                aria-haspopup="dialog"
                                className={`cat-svc${words ? ' on' : ''}`}
                                data-testid={`find-services-${t.tile}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setServicesSheetTile(t.tile);
                                }}
                              />
                              </span>
                            );
                          })()
                        ) : null}
                        {/* EVERY ROW HAS ITS ⓘ (owner 2026-10-31: "I added a category shoes but there is not (i)").
                            No branch: `t.hint` is never blank — the owner's words from Admin › Categories, else the old
                            line, else "Shoes covers: <its services>" (`categoryInfoText`). */}
                        <Explain title={t.label} label={categoryHintButtonLabel(t.label)} data="category-hint" className="cat-info">
                          {t.hint}
                        </Explain>
                        {/* RW-89 (walk 13 Nov 2026): the saved search request is for FINDING a supplier — a booked row has
                            found one, so it no longer offers "Your request" beside "Booked ✓". */}
                        {savedCanonical && rowState?.kind !== 'booked' ? (
                          <ActionButton
                            tone="neutral"
                            quiet
                            icon={SlidersHorizontal}
                            label="Your request"
                            name={`View or edit your saved request for ${t.label}`}
                            className="cat-req"
                            onClick={(e) => {
                              e.stopPropagation();
                              openReqModal(savedCanonical, t.label);
                            }}
                          />
                        ) : null}
                      </div>
                      {/* The hint box stays readable with the category
                          collapsed — it answers "do I even need this?", which
                          is a question you ask BEFORE opening the rail. */}

                      {/* Collapsed rows NAME what's locked here (decision #8) —
                          "who did we choose for this?" answered without opening
                          the rail. Hidden while the category is open, because
                          the cards themselves say it better ("★ Chosen"). */}
                      {replan && !tileOpen && lockedNames.length > 0 ? (
                        <p
                          className={`cat-locked ${FORM_ROW_SUBLINE}`}
                          aria-label={lockedNamesLabel(lockedNames, t.label)}
                        >
                          <Lock size={10} strokeWidth={2.2} aria-hidden />
                          <span>{lockedNamesLine(lockedNames)}</span>
                        </p>
                      ) : null}
                      <div className="cat-collapse">
                        <div className="cat-body">
                          {/* 💡 B · the category's Inspiration strip, first — above its suppliers (the pre-replan bench). On the
                              one-screen page it is the category's "Ideas", after "Suggested for you" (owner 2026-11-12). */}
                          {/* 🧹 R3 (27 Nov): no heading over nothing — with none of the couple's own here it is not drawn. */}
                          {replan ? (
                            t.vendors.length > 0 ? (
                              <p className="planh" data-find-planning="">
                                What you&rsquo;re planning
                              </p>
                            ) : null
                          ) : (
                            <FindInspirationStrip board={inspiration} tile={t.tile} href={findBoardHref(eventId)} />
                          )}
                          {scopedNone && (rowBooked || Boolean(coveredGroup)) ? (
                            <p className="scope-none" role="status">
                              Nobody called “{query.trim()}” in {t.label} yet — add them as your own.
                            </p>
                          ) : null}
                          {coveredGroup ? (
                            /* "✓ Covered — reopen" (Explore Replan slice A):
                               the couple answered "I'm done" here, or a
                               hard-single slot filled. Reopen deletes the
                               decision row; the rail returns on refresh. */
                            <div
                              className="find-set"
                              style={{ alignItems: 'center', justifyContent: 'space-between' }}
                            >
                              <span className="fr-t" style={{ fontWeight: 600 }}>
                                ✓ Covered — you&apos;re done with {t.label}.
                              </span>
                              <ActionButton
                                tone="neutral"
                                icon={RotateCcw}
                                label="Reopen"
                                onClick={() =>
                                  startReopen(async () => {
                                    await clearCategoryDecision({
                                      eventId,
                                      planGroupId: coveredGroup,
                                    });
                                  })
                                }
                              />
                            </div>
                          ) : t.vendors.length > 0 ? (
                            <>
                            {replan && bookedFits.length > 0 ? (
                              <>
                                <p className="slstripe" data-find-part="booked">
                                  Booked · {formatCount(bookedFits.length)}
                                </p>
                                <div className="rail">{bookedFits.map(fitCard)}</div>
                              </>
                            ) : null}
                            {replan && askedCount > 0 ? (
                              <p className="slstripe" data-find-part="asked">
                                Asked · {formatCount(askedCount)}
                              </p>
                            ) : null}
                            {/* ── THE COUPLE'S OWN ORDER (owner 2026-09-09) ──
                                "Your order" appears on the CATEGORY, not on the
                                Sort by bar above, and that is the ruling rather
                                than a layout choice: an arrangement is per
                                category, so a global chip would claim the whole
                                bench was hand-made when one rail is. Reset
                                reaches exactly as far as the arrangement does —
                                a couple who arranged their caterers three weeks
                                ago must not lose it by tidying florists today. */}
                            {isArranging || showsArrangement ? (
                              <div className="arrnote">
                                {showsArrangement && !isArranging ? (
                                  <span className="arrl">{YOUR_ORDER_LABEL}</span>
                                ) : null}
                                <span className="arrt">
                                  {isArranging
                                    ? replan
                                      ? 'Drag a card, or use ↑ ↓ to move it. Long-press any card to start.'
                                      : 'Drag a card, or use ← → to move it. Long-press any card to start.'
                                    : arrangementNote(effectiveSortLabel)}
                                </span>
                                {showsArrangement ? (
                                  <ActionButton
                                    tone="neutral"
                                    icon={RotateCcw}
                                    label={RESET_ORDER_LABEL}
                                    disabled={tileBusy}
                                    onClick={() => resetArrangedTile(t.tile)}
                                  />
                                ) : null}
                                {isArranging ? (
                                  <ActionButton tone="brand" main icon={Check} label="Done" onClick={() => setArrangeTile(null)} />
                                ) : null}
                                {arrangeError && (isArranging || showsArrangement) ? (
                                  <span className="plan-err">{arrangeError}</span>
                                ) : null}
                              </div>
                            ) : null}
                            <div className="rail">
                              {(replan ? askedFits : rail.fits).map(fitCard)}
                              {/* The rail's two end tiles — the PRE-REPLAN
                                  bench only ("Find more" / "＋ Add another X" to
                                  the shipped `/explore?tile=`, and "Add
                                  manually"). On the one-screen page both jobs
                                  have a permanent home: the marketplace list is
                                  always open under these cards ("More to
                                  compare"), and "＋ Add your own" lives in the
                                  thumb row, aimed at the category in view. */}
                              {replan ? null : (
                              <>
                              <span className="act find">
                                  <Link href={t.exploreHref} prefetch={false}>
                                    {addAnother ? (
                                      <Plus size={20} strokeWidth={1.9} aria-hidden />
                                    ) : (
                                      <Search size={20} strokeWidth={1.75} aria-hidden />
                                    )}
                                    <span className="at">
                                      {addAnother ? cardAddAnother(t.label) : 'Find more'}
                                    </span>
                                  </Link>
                              </span>
                              <span className="act manual">
                                <button
                                  type="button"
                                  onClick={() => setManual({ category: t.category, label: t.label, tile: t.tile })}
                                >
                                  <Pencil size={18} strokeWidth={1.75} aria-hidden />
                                  <span className="at">Add manually</span>
                                </button>
                              </span>
                              </>
                              )}
                              {/* PR-G1 · the SOFT tier's sink. Vendors with no
                                  free day left inside the build's shared-date
                                  window keep their place in the rail — after the
                                  Find/Add cards, behind a labelled divider —
                                  instead of vanishing. Removing the clashing
                                  candidate puts them straight back. */}
                              {rail.clashes.length > 0 ? (
                                <>
                                  <span
                                    className="raildiv"
                                    role="separator"
                                    aria-label={DOESNT_FIT_DIVIDER}
                                  >
                                    <span aria-hidden>{DOESNT_FIT_DIVIDER}</span>
                                  </span>
                                  {rail.clashes.map(({ v, reason }) => (
                                    <VendorCard
                                      key={v.vendorId}
                                      v={v}
                                      reason={reason}
                                      eventId={eventId}
                                      tileLabel={t.label}
                                      tile={t.tile}
                                    dates={dateViewFor(v)}
                                      standing={standings[v.vendorId] ?? null}
                                      actions={resolveBenchCardActions({
                                        enabled: replan,
                                        vendor: v,
                                        inBuild: buildPickSet.has(v.vendorId),
                                      })}
                                    />
                                  ))}
                                </>
                              ) : null}
                              {/* PR-G2 · the HARD tier's sink (owner 2026-09-11:
                                  "they shouldn't even be shown as planned based on
                                  their schedule availability"). After the soft
                                  sink, behind a RED divider: these suppliers are
                                  not a narrower build, they cannot make the day.
                                  Dimmed, viewable, their conversation still one
                                  tap away — and never removed from the couple's
                                  list (decision #3). */}
                              {availability.unavailable.length > 0 ? (
                                <>
                                  <span
                                    className="raildiv hard"
                                    role="separator"
                                    aria-label={NOT_AVAILABLE_DIVIDER}
                                  >
                                    <span aria-hidden>{NOT_AVAILABLE_DIVIDER}</span>
                                  </span>
                                  {availability.unavailable.map(({ v, reason }) => (
                                    <VendorCard
                                      key={v.vendorId}
                                      v={v}
                                      reason={reason}
                                      eventId={eventId}
                                      tileLabel={t.label}
                                      tile={t.tile}
                                      dates={dateViewFor(v)}
                                      standing={standings[v.vendorId] ?? null}
                                      unavailable
                                      actions={resolveBenchCardActions({
                                        enabled: replan,
                                        vendor: v,
                                        inBuild: buildPickSet.has(v.vendorId),
                                      })}
                                    />
                                  ))}
                                </>
                              ) : null}
                            </div>
                            </>
                          ) : replan ? null : (
                            <div className="find-set">
                              {/* Empty-category doorway (pre-replan bench). On
                                  the one-screen page an empty category opens
                                  straight onto "To compare" below. */}
                                <Link href={t.exploreHref} className="fr find" prefetch={false}>
                                  <span className="fr-i">
                                    <Search size={16} strokeWidth={1.75} aria-hidden />
                                  </span>
                                  <span className="fr-t">Find {t.label}</span>
                                </Link>
                              <button
                                type="button"
                                className="fr manual"
                                onClick={() => setManual({ category: t.category, label: t.label, tile: t.tile })}
                              >
                                <span className="fr-i">
                                  <Pencil size={16} strokeWidth={1.75} aria-hidden />
                                </span>
                                <span className="fr-t">Add manually</span>
                              </button>
                            </div>
                          )}
                          {/* ── MORE TO COMPARE (owner 2026-10-07) ──
                              The marketplace for this category, always under
                              the couple's own cards — nothing to open. Mounted
                              only while the row is open (so a category costs a
                              marketplace read only when it is looked at) and
                              only while nothing is booked here: a booking
                              settles the category. */}
                          {/* 🧹 R3 (27 Nov): "Nobody asked yet." is gone — an empty category says ONE line, in its list below. */}
                          {/* 💗 LIKED IDEAS — the couple's liked photos here, each linked to its shop and card (owner 2026-11-12). */}
                          {replan && tileOpen ? (
                            <FindLikedIdeas
                              board={inspiration}
                              tile={t.tile}
                              busyKey={likedBusy}
                              onOpenCard={(p) => openLikedCard(p, t.tile, t.label)}
                              onAsk={(p) => void askLiked(p, t.tile)}
                              onFindWho={searchHere}
                            />
                          ) : null}
                          {/* ✓ A BOOKED CATEGORY IS DONE — Suggested and Ideas fold into one row (owner 2026-11-12). */}
                          {replan && tileOpen && (rowBooked || coveredGroup) ? (
                            <button
                              type="button"
                              className="donerow"
                              data-find-done-search=""
                              onClick={searchHere}
                            >
                              <span>✓ Done · Search again</span>
                              <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
                            </button>
                          ) : null}
                          {replan && tileOpen && !rowBooked && !coveredGroup ? (
                            <MoreToCompare
                              suggest
                              eventId={eventId}
                              tile={t.tile}
                              label={t.label}
                              hasOwn={t.vendors.length > 0}
                              query={scopeTile === t.tile ? scopedQ : ''}
                              benchProfileIds={t.vendors.map((v) => v.marketplaceVendorId)}
                              effectiveSort={effectiveSort}
                              effectiveSortLabel={effectiveSortLabel}
                              buildWindow={buildWindow}
                              teamCalendarMembers={teamCalendarMembers}
                              probeDayKeys={probeDayKeys}
                              hidden={hiddenByTile[t.tile] ?? NO_HIDDEN}
                              filters={filtersByTile[t.tile] ?? FIND_FILTERS_OFF}
                              onLoaded={onListLoaded}
                              onClearFilters={() => setFiltersByTile((cur) => ({ ...cur, [t.tile]: FIND_FILTERS_OFF }))}
                              shape={sortShapeFor<CategoryVendorResult>((r) => r.ceremonyDistanceKm ?? null)}
                              onSeeAll={searchHere}
                            />
                          ) : null}
                          {/* 💡 IDEAS — the category's parts (the shipped strip, four at most) and the whole board. */}
                          {replan && tileOpen && !rowBooked && !coveredGroup ? (
                            <FindInspirationStrip
                              board={inspiration}
                              tile={t.tile}
                              href={findBoardHref(eventId)}
                              head={FIND_INSPIRATION_WORDS.ideasHead}
                              more={FIND_INSPIRATION_WORDS.moreIdeas}
                              max={4}
                            />
                          ) : null}
                          {/* No add of its own here (owner 2026-10-13: ONE add — the thumb row's ＋, which adds in
                              THIS category while it is the open one). */}
                          {/* "Not needed? Remove" (PR-C · decision #6). Quiet,
                              at the foot of an OPEN category, and absent
                              entirely when the category holds a locked vendor —
                              removing one never cancels a booking. The server
                              action re-checks and refuses; that refusal is what
                              `plan-err` renders. */}
                          {replan && !coveredGroup && (removable || rowError) ? (
                            <div className="cat-note">
                              {rowError ? (
                                <span className="plan-err">
                                  {rowError}
                                  {rowRetry ? (
                                    <>
                                      {' '}
                                      <ActionButton tone="neutral" quiet icon={RotateCcw} label="Try again" onClick={rowRetry} />
                                    </>
                                  ) : null}
                                </span>
                              ) : null}
                              {removable ? (
                                <ActionButton
                                  tone="neutral"
                                  quiet
                                  icon={X}
                                  label={removeFromEventLabel(t.label)}
                                  /* The note rides the accessible name and the
                                     title, NOT an sr-only span (a hidden span
                                     inside the button reaches nobody). */
                                  name={`${removeFromPlanButtonLabel(t.label)} — ${REMOVE_FROM_PLAN_NOTE}`}
                                  title={REMOVE_FROM_PLAN_NOTE}
                                  className="rmv"
                                  disabled={planEditing}
                                  onClick={() => void removeTileFromPlan(t.tile, t.label)}
                                />
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        );
      })}
      {/* THE LAST ROW WHILE SEARCHING, ALWAYS: "＋ Add “…” as your own supplier". It is the thumb row's own ＋ door
          (`addYourOwn`) — one category open files it there, none asks which first — and the walk it opens checks the
          marketplace by name at step 1 ("Is this them?") and hands over the link and QR at step 4. No new mechanism. */}
      {searching ? (
        <SearchAddRow className="bench-add" query={query} as="your own supplier" onAdd={addYourOwn} />
      ) : null}
      {/* ＋ ADD A CATEGORY — the list's LAST ROW (owner 2026-10-26, verbatim: "yes. this will apply to the
          inspiration board as well"; prototype `suppliers_add_category_row_2026-10-26`, DECISION_LOG "ADD A CATEGORY
          IS THE LIST'S LAST ROW"). It replaced "Need something else? ＋ Add to your event": ONE row in the category
          rows' own shape, naming the first three categories NOT on the event — and the whole row is the button of the
          SAME one grouped dropdown (owner rule: a set of choices is one dropdown). Picking one clears any removal,
          keeps the category on the event (`restoreTileToPlan`) and opens its row — unchanged. */}
      {replan && !searching && poolRows.length > 0 ? (
        <div className={`addmore ${FORM_ROW_RULE}`} data-add-to-event="">
          <PickMenu
            label={ADD_CATEGORY_TITLE}
            value={null}
            buttonText={addCategoryLine}
            dataAttr="data-add-category"
            stickyGroups
            options={poolRows.map(({ t, f }) => ({ key: t.tile, label: t.label, group: f.label }))}
            onPick={(tile) => {
              const row = poolRows.find((r) => r.t.tile === tile);
              if (row && !planEditing) addTileToPlan(row.t.tile, row.f.folder, row.f.slug);
            }}
            // ＋ THE PAGE'S ONE MAIN BUTTON (walkthrough 5 § 2d, owner 1 Dec 2026 "Build all"): the filled accent, full
            // width. The first three categories it offers stay in its name (`buttonText`) and open in its dropdown.
            className={actionButtonClass('brand', { main: true, extra: 'w-full' })}
            trigger={
              <>
                <Plus aria-hidden strokeWidth={1.9} />
                <span className="lbl">{ADD_CATEGORY_TITLE}</span>
              </>
            }
          />
          {planError && poolRows.some((r) => r.t.tile === planError.tile) ? (
            <p className="plan-err" style={{ textAlign: 'left' }}>
              {planError.message}
              {planError.retry ? (
                <>
                  {' '}
                  <ActionButton tone="neutral" quiet icon={RotateCcw} label="Try again" onClick={planError.retry} />
                </>
              ) : null}
            </p>
          ) : null}
        </div>
      ) : null}
      {/* 💡 "Your inspiration board" — under the list and its Add a category (walkthrough 5 § 2d, owner 1 Dec 2026); it
          opens the whole board (`find-inspiration.tsx`). */}
      {inspiration ? <FindInspirationRow board={inspiration} href={findBoardHref(eventId)} /> : null}
      {/* FIND'S THUMB ROW — expand / collapse all · search · add your own. The
          three controls are the bench's own; the row is only where they live
          now (the search box used to sit above the folders). */}
      {replan ? (
        <FindThumbRow
          allOpen={openAll}
          onToggleAll={toggleOpenAll}
          scope={scopeRow ? scopeRow.t.label : 'all suppliers'}
          onSearch={setQuery}
          preset={thumbPreset}
          onAdd={addYourOwn}
          // ➕ 🔍 → ＋ by itself only where the page KNOWS nothing matched: the whole-shortlist search (`shortlistMissed`).
          // Inside one open category the cards are searched by their own list — there the tap on 🔍 is the switch.
          matches={!shortlistMissed}
          emptyPanel={findPanel}
          onGoToCategory={goToCategory}
          sortMenu={findSortMenu({
            // 📍 "Nearest" is one row per venue with a pin ("Nearest to reception" · "Nearest to ceremony"), in
            // this same Sort list — the venue is picked here, never in a second control (owner 2026-10-30).
            sorts: [
              ...lensChips.flatMap((c) =>
                c.key === 'near' && nearOptions?.length
                  ? nearOptions.map((o) => ({ key: nearKey(o.from), label: o.label }))
                  : [{ key: c.key as string, label: c.label, disabledNote: c.disabled ? (c.reason ?? 'not available here') : undefined }],
              ),
              ...BENCH_PLAIN_SORTS.map((x) => ({ key: x.key as string, label: x.label })),
            ],
            sort: effectiveSort === 'near' && nearOptions?.length ? nearKey(nearFrom) : effectiveSort,
            defaultSort: findDefaultSort === 'near' && nearOptions?.length ? nearKey(nearOptions[0]?.from ?? 'reception') : findDefaultSort,
            onSort: (k) => {
              const from = nearFromKey(k);
              if (from) {
                setNearAsked(from);
                setSort('near');
                return;
              }
              if (k === 'near' && nearOptions?.[0]) setNearAsked(nearOptions[0].from);
              setSort(k as BenchSort);
            },
            scope: scopeRow ? scopeRow.t.label : null,
            filters: (scopeTile && filtersByTile[scopeTile]) || FIND_FILTERS_OFF,
            onFilters: (next) => {
              if (scopeTile) setFiltersByTile((cur) => ({ ...cur, [scopeTile]: next }));
            },
          })}
        />
      ) : null}
      {/* ✎ SERVICES TO SHOW — one sheet, for the category it was opened from (`find-services-sheet.tsx`). */}
      {replan && servicesSheetTile && typeof document !== 'undefined'
        ? createPortal(
            <FindServicesSheet
              open
              category={benchRows.find((r) => r.t.tile === servicesSheetTile)?.t.label ?? ''}
              listed={listedByTile[servicesSheetTile]?.listed ?? []}
              hidden={hiddenByTile[servicesSheetTile] ?? NO_HIDDEN}
              inspiration={inspiration}
              onDone={(next) => {
                const tile = servicesSheetTile;
                setServicesSheetTile(null);
                setHiddenByTile((cur) => ({ ...cur, [tile]: next }));
              }}
              onClose={() => setServicesSheetTile(null)}
            />,
            document.body,
          )
        : null}
      {/* "＋ Add your own" with no category open: which category, first — ONE
          dropdown of ONLY the categories on the event (owner 2026-10-07: *"it
          should only show on the existing categories, not all"*). A new
          category is added under the list first. Drawn into <body>, like every
          sheet here: the page wrapper captures `position: fixed`. */}
      {addAsk && typeof document !== 'undefined'
        ? createPortal(
            <Sheet open onClose={() => setAddAsk(false)} labelledById="add-own-ask" title="Add your own">
              <div className="space-y-3 px-1 pb-4">
                <p id="add-own-ask" className="text-sm text-ink/70">
                  What they do
                </p>
                <PickMenu
                  label="What they do"
                  value={null}
                  buttonText="Pick a category"
                  dataAttr="data-add-own-category"
                  stickyGroups
                  options={benchRows.map(({ t, group }) => ({ key: t.tile, label: t.label, group }))}
                  onPick={(tile) => {
                    const row = benchRows.find((r) => r.t.tile === tile);
                    setAddAsk(false);
                    if (row) setManual({ category: row.t.category, label: row.t.label, name: typedForAdd.current, tile: row.t.tile });
                  }}
                  className="w-full border border-ink/15"
                />
              </div>
            </Sheet>,
            document.body,
          )
        : null}
      {/* THE FIRST ADD IS THE FOUR-STEP WALK (owner-approved 2026-10-10) in the
          one-screen shape; editing a record stays the one form
          (`NewManualVendorModal` in edit mode, opened from the card). The
          pre-replan bench keeps the eight-field sheet, byte for byte. */}
      {manual && replan ? (
        <AddYourOwnWalk
          eventId={eventId}
          category={manual.category}
          tile={manual.tile}
          categoryLabel={manual.label}
          initialName={manual.name ?? ''}
          // ONE dropdown of only the categories on the event — ONE ENTRY PER
          // ROW. Two rows can share a stored category (Food Truck and Mocktail
          // both store `misc`); each keeps its own entry and files the card
          // under itself (`category_key`), never under the other.
          categories={addOwnCategoriesFromRows(benchRows)}
          // The leak line's facts: shops on this event that quoted, from the
          // cards already on the page (no read).
          quotedShops={folders.flatMap((f) =>
            f.tiles.flatMap((t) =>
              t.vendors
                .filter((v) => v.marketplaceVendorId && standings[v.vendorId]?.needsYou === true)
                .map((v) => ({
                  category: t.category,
                  name: v.name,
                  threadHref: v.threadId ? `/dashboard/${eventId}/messages/${v.threadId}` : null,
                })),
            ),
          )}
          onClose={() => setManual(null)}
          // ONE refresh, the moment the record exists — behind the link step,
          // so the card is under its category by the time they press Done.
          // one-render: keep (no-revalidate) — the add-your-own walk files the card in place (`ANSWER_IN_PLACE_FIELD`): `addManualSupplier` revalidates nothing.
          onRecorded={() => router.refresh()}
          onDone={(outcome) => {
            setManual(null);
            // Land on the category the supplier went under, then say what happened.
            const row = outcome.tile
              ? benchRows.find((r) => r.t.tile === outcome.tile)
              : benchRows.find((r) => r.t.category === outcome.category);
            if (row) setOpenTile(row.t.tile);
            // The page's one toast, from the top (§ 9 kind 12). A part that did
            // not happen (they were added, the ask did not send) reads red.
            setToast({ tone: outcome.whole ? 'ok' : 'bad', text: outcome.said, key: Date.now() });
            // An add already refreshed behind the link; an ask has not.
            // one-render: keep (unsure) — the ask’s write path was not traced on 2026-10-20; kept as it was.
            if (outcome.kind === 'asked') router.refresh();
          }}
        />
      ) : manual ? (
        <NewManualVendorModal
          eventId={eventId}
          category={manual.category}
          tile={manual.tile}
          categoryLabel={manual.label}
          coverCatalog={coverCatalogFromFolders(folders)}
          onClose={() => setManual(null)}
          onCreated={() => {
            setManual(null);
          }}
        />
      ) : null}

      {/* In-place category search (2026-07-29) — the SHIPPED overlay, mounted
          the same way `plan-budget-accordion.tsx` mounts it: rendered at the
          component root so its portal + fixed positioning escape the accordion's
          `overflow:hidden` collapse wrappers. It owns its own focus trap,
          scroll-lock and Escape (`useModalA11y`), so nothing extra is needed
          here. Flag-gated by construction: `search` can only be set by the
          replan-only buttons above. */}
      {search ? (
        <CategorySearchOverlay
          eventId={eventId}
          groupId={search.groupId}
          tile={search.tile}
          label={search.label}
          onClose={closeSearch}
        />
      ) : null}

      {/* Per-category saved-request view/edit modal (Phase 1b PR-4) */}
      {reqTarget ? (
        reqLoading ? (
          // Lightweight loading shell while fields + saved template resolve.
          <div
            className="fixed inset-0 z-50 flex items-end justify-center tab:items-center"
            // Transient busy indicator, not a focus-trapping modal: a live
            // region announces the load; it hands off to RequirementsModal
            // (which owns the real dialog a11y) once fields resolve.
            role="status"
            aria-label={`Loading your saved request for ${reqTarget.label}`}
          >
            <OverlayBackdrop onClose={closeReqModal} />
            <div className="relative z-10 flex w-full items-center justify-center rounded-t-3xl border border-ink/10 bg-cream px-5 py-10 tab:w-full tab:max-w-lg tab:rounded-2xl">
              {/* A shimmer in the request's own shape, never a spinner (design template rule 15). */}
              <span aria-hidden className="flex w-full flex-col gap-3">
                <span className="sn-skeleton h-5 w-2/3 rounded-full" />
                <span className="sn-skeleton h-12 w-full rounded-xl" />
                <span className="sn-skeleton h-12 w-full rounded-xl" />
              </span>
            </div>
          </div>
        ) : (
          <RequirementsModal
            title={`${reqTarget.label} request`}
            subtitle="Review or update what you’re looking for."
            requirementsFields={reqFields}
            reqPayload={reqPayload}
            toggleFacet={toggleReqFacet}
            specialRequest={reqSpecial}
            setSpecialRequest={setReqSpecial}
            autoSend={reqAutoSend}
            setAutoSend={setReqAutoSend}
            categoryName={reqTarget.label}
            submitLabel="Save"
            sentLabel="Saved"
            phase={reqPhase}
            isSubmitting={reqIsSubmitting}
            errorMessage={reqError}
            onClose={closeReqModal}
            onSubmit={submitReqModal}
            dialogRef={reqDialogRef}
          />
        )
      ) : null}
      {sheetTarget ? (
        <SupplierSheet eventId={eventId} target={sheetTarget} load={loadSheet} onClose={() => setSheetTarget(null)} />
      ) : null}
    </div>
    </MallEventCtx.Provider>
    </ServiceCardCtx.Provider>
    </PriceLineCtx.Provider>
    </InviteStatusCtx.Provider>
    </TakenOnCtx.Provider>
    </PayDueCtx.Provider>
    </UnreadCtx.Provider>
    </SheetDoorCtx.Provider>
    </BenchLocalCtx.Provider>
  );
}
