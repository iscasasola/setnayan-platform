'use client';

/**
 * CategorySearchOverlay — the in-place full-page sheet that replaces the
 * marketplace JUMP from the Vendors-tab "Find / Add" buttons. Hard-scoped to
 * one plan group's vendors (can't drift to another category), X upper-left,
 * live as-you-type search at the bottom, a bottom-sheet Filter, and an Add
 * that shortlists the vendor and STAYS open so the couple can keep browsing
 * (add-and-stay → "✓ Added").
 *
 * Result order is owner-locked (favorites → boosted → top-10 reviews →
 * nearest); the ranking + hybrid-anonymity name resolution live server-side
 * in _actions/category-search.ts. Add reuses saveVendorToPicks (the same
 * action the marketplace Save button uses).
 *
 * Look mirrors Category_Search_Overlay_Prototype_2026-05-31.html, scoped under
 * `.csov` with the prototype's design vars aliased to the Clean Editorial
 * `--m-*` tokens + next/font families.
 */

import { routes } from '@/lib/routes';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useModalA11y } from '@/lib/use-modal-a11y';
import { useIsStoreShell } from '@/lib/use-store-shell';
import { createPortal } from 'react-dom';
import { SavedPhotoMarker } from './saved-photo-marker';
import { saveVendorToPicks } from '@/app/(shell)/explore/actions';
import { benchCardImage } from '@/lib/bench-card-image';
import { haptic } from '@/lib/haptics';
import { VENDOR_PLACEHOLDER_PHOTO } from '@/lib/vendors';
import { formatPhpRounded } from '@/lib/php';
import {
  searchCategoryVendors,
  type CategorySearchResult,
  type CategoryVendorResult,
} from '../_actions/category-search';
import type { FacetDimension, FacetSelection } from '@/lib/vendor-facets';
import { isSmartSortEnabled } from '@/lib/smart-sort-flag';
import { NEW_TO_SETNAYAN_LABEL } from '@/lib/reviews';
import { formatCount } from '@/lib/format-number';
import { aboutKmLine, SET_YOUR_VENUE_LINE } from '@/lib/mall-card';
import { Check, ChevronDown, Plus, SlidersHorizontal, Sparkles, Wallet, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { Chips } from '@/app/_components/chips';
import { SWITCH_BUTTON, SwitchTrack } from '@/app/_components/switch-track';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { findNoneListedWords } from '@/lib/explore-info-copy';
import { BuyDoor } from '@/app/dashboard/[eventId]/_components/closed-controls';

const CSS = `
/* 2026-10-12 look sweep — every colour is a FLIPPING token (html.dark turns them), no hand-typed hex or white: the page ground
   is --sn-canvas, words are --color-ink, the one accent is --sn-accent, good/bad/attention are --color-ok/-danger/-warn.
   Buttons are ActionButton, switches SwitchTrack, chips Chips, the distance a PickMenu — none is drawn here.
   z-index 90 (was 120): the PickMenu list is drawn on <body> at z-95 and has to open ABOVE this sheet. */
.csov{position:fixed;inset:0;z-index:90;display:flex;flex-direction:column;
  --paper:var(--sn-canvas);--card:rgb(var(--color-cream));--ink:rgb(var(--color-ink));--ink-soft:rgb(var(--color-ink) / .62);
  --line:rgb(var(--color-ink) / .12);--ok:var(--color-ok);--bad:var(--color-danger);--warn:var(--color-warn);
  /* --font-serif is defined NOWHERE (the Tailwind font-serif UTILITY is a
     different thing) and next/font hashes its family names, so the old
     var(--font-serif,'Cormorant Garamond',serif) fell all the way through to
     the phone's default serif on every title in this overlay. The face the
     author drew IS Cormorant — it ships as --font-editorial-display on <html>
     (app/layout.tsx), so point at the variable that actually resolves. */
  --serif:var(--font-editorial-display,ui-serif,Georgia,serif);--sans:var(--font-sans,'Manrope',system-ui,sans-serif);--mono:var(--font-mono,'DM Mono',ui-monospace,monospace);
  background:var(--paper);color:var(--ink);font-family:var(--sans);
  animation:csov-up var(--sn-dur-rise) var(--sn-ease-rise)}
@keyframes csov-up{from{transform:translateY(100%)}to{transform:translateY(0)}}
.csov *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
.csov .head{flex:0 0 auto;padding:12px 18px 12px;border-bottom:1px solid var(--line);background:var(--paper)}
/* The close: a 44-px target (the popup rule). */
.csov .x{width:44px;height:44px;min-height:44px;margin-left:-6px;border-radius:var(--m-r-full);border:0;background:transparent;color:var(--ink);display:flex;align-items:center;justify-content:center;transition:transform var(--sn-m-tap) var(--sn-m-settle),background var(--sn-dur-control) var(--sn-ease)}
.csov .x:active{transform:scale(.92);background:rgb(var(--color-ink) / .06)}
.csov .title{font-size:20px;font-weight:600;line-height:1.15;color:var(--ink)}
.csov .scope{font-size:12px;letter-spacing:.04em;color:var(--ink-soft);margin-top:6px}
.csov .results{flex:1 1 auto;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:4px 16px 18px}
/* A result is READ, not pressed — it sits on the page and ends in a divider; only its Add is framed. */
.csov .r{display:flex;gap:12px;align-items:center;border-bottom:1px solid var(--line);padding:12px 0}
.csov .r .img{flex:0 0 64px;height:64px;border-radius: var(--m-r-md);background:rgb(var(--color-ink) / .06);display:flex;align-items:center;justify-content:center;font-weight:600;font-size:20px;font-weight:600;color:var(--ink-soft);overflow:hidden}
.csov .r .img img{width:100%;height:100%;object-fit:cover}
.csov .r .meta{flex:1 1 auto;min-width:0}
.csov .r .vn{font-size:15px;font-weight:600;line-height:1.12;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.csov .r .sub{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:3px;font-size:12px;letter-spacing:.04em;color:var(--ink-soft)}
.csov .r .stars{color:var(--ink);letter-spacing:0}
.csov .r .badge{display:inline-flex;flex:0 0 auto;align-self:center;min-height:0;align-items:center;gap:3px;border-radius: var(--m-r-full);padding:2px 6px;line-height:1.4;white-space:nowrap;text-transform:uppercase;color:var(--ink);background:rgb(var(--color-ink) / .08)}
.csov .r .badge.vrf{color:rgb(var(--ok));background:rgb(var(--ok) / .12)}
/* Paid-placement disclosure + hybrid-anonymity hint — quiet, ink-soft so
   they read as clarifications, not alarms. */
.csov .r .disclose{display:block;width:100%;margin-top:4px;font-size:12px;letter-spacing:.04em;color:var(--ink-soft)}
.csov .r .badge.mt{font-weight:600}
.csov .r .badge.mt.good{color:rgb(var(--ok));background:rgb(var(--ok) / .12)}
.csov .r .badge.mt.fair{color:var(--ink-soft);background:rgb(var(--color-ink) / .05)}
/* Last-minute (Setnayan AI §4) — opportunity tone, not alarm. */
.csov .r .badge.lm{font-weight:600;color:rgb(var(--warn));background:rgb(var(--warn) / .12);border:1px solid rgb(var(--warn) / .35)}
.csov .r .badge.lm .pct{font-weight:700;margin-left:2px}
.csov .r .badge.near{color:rgb(var(--ok));background:rgb(var(--ok) / .12)}
.csov .r .badge.far{color:rgb(var(--warn));background:rgb(var(--warn) / .12)}
/* First-Look "Replies fast" (Wave 2) — calm, trustworthy green, subtle. */
.csov .r .badge.rf{color:rgb(var(--ok));background:rgb(var(--ok) / .12)}
/* Facet match — the couple's structured picks. Confident green. */
.csov .r .badge.fx{font-weight:600;color:rgb(var(--ok));background:rgb(var(--ok) / .14)}
/* Service-date unavailable — muted, factual (down-ranked, never removed). */
.csov .r .badge.busy{color:rgb(var(--bad));background:rgb(var(--bad) / .1)}
/* Relationship-depth badges */
.csov .r .badge.rel-3{font-weight:600;color:var(--card);background:var(--ink)}
.csov .r .badge.rel-2{font-weight:600;border:1px solid rgb(var(--color-ink) / .25)}
.csov .r .badge.rel-1{font-weight:600;background:rgb(var(--color-ink) / .05);border:1px solid rgb(var(--color-ink) / .18)}
/* MB10 — "You saved N of their photos". The strongest reason on the card to
   tap, so the heaviest badge: the ink, filled. */
.csov .r .badge.saved-photos{font-weight:600;color:var(--card);background:var(--ink)}
/* MB10 — the tally read died. Quiet, once, above the list. */
.csov .tally-warn{font-family:var(--sans);font-size:12px;line-height:1.4;color:var(--ink-soft);border-bottom:1px solid var(--line);padding:12px 0}
.csov .r .sub .faraway{color:rgb(var(--warn))}
.csov .farther-btn{display:flex;justify-content:center;margin:14px 0}
.csov .farther-divider{display:flex;align-items:center;gap:10px;margin:6px 2px 4px;color:var(--ink-soft);font-size:12px;font-weight:600}
.csov .farther-divider::before,.csov .farther-divider::after{content:"";flex:1;height:1px;background:var(--line)}
.csov .empty.sm{font-size:13px;padding:18px 16px}
.csov .r .add{flex:0 0 auto;align-self:center}
.csov .empty{font-size:15px;color:var(--ink-soft);text-align:center;padding:40px 20px}
/* Last-minute unlock CTA — capability framing, calm opportunity tone (NOT an
   alarm / "locked" treatment). Only renders on the §4 edge-#2 empty state. */
.csov .lm-cta{display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center;padding:40px 22px}
.csov .lm-cta .lead{font-weight:600;font-size:18px;line-height:1.2;color:var(--ink)}
.csov .lm-cta .sub{font-family:var(--sans);font-size:13px;line-height:1.45;color:var(--ink-soft);max-width:30ch}
/* Smart-sort "raise your budget?" nudge — a quiet note above the list (read,
   not pressed: on the page, ending in a divider). Calm, advisory tone (never a
   block); only rendered behind NEXT_PUBLIC_SMART_SORT_ENABLED. */
.csov .budget-nudge{display:flex;flex-direction:column;gap:7px;border-bottom:1px solid var(--line);padding:12px 0 14px}
.csov .budget-nudge .lead{font-weight:600;font-size:16px;line-height:1.15;color:var(--ink)}
.csov .budget-nudge .sub{font-family:var(--sans);font-size:12.5px;line-height:1.4;color:var(--ink-soft)}
.csov .budget-nudge .ab{align-self:flex-start}
.csov .loading{font-size:12px;color:var(--ink-soft);text-align:center;padding:30px 20px}
.csov .foot{flex:0 0 auto;display:flex;gap:10px;align-items:center;padding:12px 16px;padding-bottom:calc(12px + env(safe-area-inset-bottom,0px));border-top:1px solid var(--line);background:var(--paper)}
.csov .searchwrap{flex:1 1 auto;display:flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius: var(--m-r-full);background:var(--card);padding:0 14px;min-height:44px}
.csov .searchwrap input{flex:1;border:0;outline:0;background:transparent;font-family:var(--sans);font-size:14px;color:var(--ink);min-width:0}
.csov .searchwrap .si{color:var(--ink-soft);font-size:15px}
.csov .filterwrap{position:relative;flex:0 0 auto;display:flex}
.csov .filterwrap .dot{position:absolute;top:2px;right:2px;width:9px;height:9px;border-radius:50%;background:rgb(var(--sn-accent));box-shadow:0 0 0 2px var(--paper);pointer-events:none}
/* filter bottom-sheet — the dark behind it is the popup rule's \`sn-popup-dark\` (dark AND blurred); a tap on it closes. */
.csov .fscrim{position:absolute;inset:0;z-index:5;animation:csov-fade var(--sn-dur-elem) var(--sn-ease)}
@keyframes csov-fade{from{opacity:0}to{opacity:1}}
.csov .fsheet{position:absolute;left:0;right:0;bottom:0;z-index:6;max-height:88dvh;overflow-y:auto;background:var(--card);border-radius:22px 22px 0 0;padding:18px 18px calc(20px + env(safe-area-inset-bottom,0px));box-shadow:0 -16px 40px -20px rgba(0,0,0,.4);animation:csov-up var(--sn-dur-rise) var(--sn-ease-rise)}
.csov .fsheet h4{font-weight:600;font-size:20px;color:var(--ink);margin-bottom:6px}
.csov .frow{padding:12px 0;border-bottom:1px solid var(--line)}
.csov .flab{font-size:12px;font-weight:600;color:var(--ink-soft);margin-bottom:8px}
.csov .ftoggle{display:flex;align-items:center;justify-content:space-between;gap:12px}
.csov .ftoggle .tn{font-weight:600;font-size:16px;color:var(--ink)}
.csov .fapply{margin-top:16px}
`;

// Smart-sort flag, read once (NEXT_PUBLIC_ → inlined at build). Off by default:
// gates BOTH the server re-rank and this overlay's "raise your budget?" nudge, so
// with the flag off the overlay renders exactly as today.
const SMART_SORT_ON = isSmartSortEnabled();

// One of four — a dropdown (PickMenu), keyed by the distance ('any' = no limit).
const RADIUS_CHIPS: ReadonlyArray<{ key: string; label: string; km: number | null }> = [
  { key: 'any', label: 'Any distance', km: null },
  { key: '10', label: 'Within 10 km', km: 10 },
  { key: '25', label: 'Within 25 km', km: 25 },
  { key: '50', label: 'Within 50 km', km: 50 },
];

export function CategorySearchOverlay({
  eventId,
  groupId,
  tile = null,
  label,
  onClose,
  onAdded,
}: {
  eventId: string;
  /** Plan group to scope to. `''` when the caller is the bench and the row's
   *  tile is finer than every plan group — `tile` then carries the scope. */
  groupId: string;
  /**
   * Bench TILE scope (2026-07-29). Additive and optional: the accordion call
   * site passes only `groupId` and is unchanged. Only 22 of the 69 wedding
   * tiles are the `catalogTile` of a plan group, so without this the other 47
   * bench rows could not open this sheet at all. See `lib/bench-category-search.ts`.
   */
  tile?: string | null;
  label: string;
  onClose: () => void;
  /**
   * Fired once per successful add. The bench uses it to decide whether closing
   * the sheet is worth a `router.refresh()` — the new pick has to appear in
   * that category's rail, and `saveVendorToPicks` revalidates
   * `/dashboard/[eventId]` (the overview page), not this nested route. Optional,
   * so the accordion call site is untouched.
   */
  onAdded?: (vendorProfileId: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  // Portal mount guard — see the createPortal note near the return.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [maxKm, setMaxKm] = useState<number | null>(null);
  const [results, setResults] = useState<CategoryVendorResult[]>([]);
  const [hasCoords, setHasCoords] = useState(false);
  // 🃏 Card 14's distance words need to know WHAT the km were measured from: the venue, or the Region's centre.
  const [fromVenue, setFromVenue] = useState(false);
  /**
   * MB10 — TRUE when `searchCategoryVendors` could not read the saved-photo
   * tally, so every row's count is `null`. Said ONCE, here, instead of a
   * "couldn't check" badge beside twenty shops. A dead read that renders as a
   * clean "you saved none of theirs" is this repo's signature defect; the
   * absence of a badge is not a claim, but a header that never mentions the
   * failure is.
   */
  const [savedTallyFailed, setSavedTallyFailed] = useState(false);
  // §4 edge-#2 empty state (dormant unless an admin seeded last_minute_start):
  // the group is fully in its last-minute zone and Setnayan AI is off, so generic
  // search is empty — swap the bare copy for a capability-framed unlock CTA.
  const [lastMinuteLocked, setLastMinuteLocked] = useState(false);
  /** 🔌 The suppliers could not be read — "Couldn't load suppliers · Try again", never "none here" (audit #22). */
  const [unreadable, setUnreadable] = useState(false);
  /** 2026-11-13 "we only show what fits" — the date hide emptied the list: "Nobody is free on <date>", worded on the
   *  server (`nobodyFreeWords`, lib/supplier-find-empty.ts), never "No … suppliers here yet". */
  const [nobodyFree, setNobodyFree] = useState<string | null>(null);
  // 📱 Setnayan AI is a web-only paid feature (lib/store-shell.ts); inside the
  // app its "Unlock" door is not offered and the plain empty line shows instead.
  const storeShell = useIsStoreShell();
  // Smart-sort "raise your budget?" pressure from the server (flag-gated; false
  // when the flag is off since the server omits the field then).
  const [budgetRaise, setBudgetRaise] = useState(false);
  // The couple never stated a budget — this search ranked on their FEEL BAND
  // turned into a figure. Not flag-gated (nor is the estimate), and it is not
  // decoration: budget-fit is the second-largest dimension of the match %, so a
  // couple ranked against a number they never typed must be shown the number and
  // handed the way to replace it.
  const [budgetEstimate, setBudgetEstimate] = useState<
    NonNullable<CategorySearchResult['budgetEstimate']> | null
  >(null);
  const [loading, setLoading] = useState(true);
  // "Show vendors farther away" expander — the out-of-range vendors, fetched
  // lazily on demand so the default view stays in-range (the radius reach gate).
  const [farther, setFarther] = useState<CategoryVendorResult[]>([]);
  const [fartherShown, setFartherShown] = useState(false);
  const [fartherLoading, setFartherLoading] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [pendingId, setPendingId] = useState<string | null>(null);
  // Vendor IDs whose logo <img> failed to load (e.g. picsum rate-limiting the
  // demo placeholders) → fall back to the initials tile, not a broken-image icon.
  const [failedLogos, setFailedLogos] = useState<Set<string>>(new Set());
  // Facet refinement (lib/vendor-facets). The catalog + saved-pref seed come
  // back with every search; `appliedFacets` is the couple's committed selection
  // (undefined = untouched → the server seeds from saved preferences).
  const [facetCatalog, setFacetCatalog] = useState<FacetDimension[]>([]);
  const [facetDefaults, setFacetDefaults] = useState<FacetSelection>({});
  const [appliedFacets, setAppliedFacets] = useState<FacetSelection | undefined>(
    undefined,
  );
  const [facetHardFilter, setFacetHardFilter] = useState(false);
  // draft filter state (committed on Apply)
  const [draftVerified, setDraftVerified] = useState(false);
  const [draftKm, setDraftKm] = useState<number | null>(null);
  const [draftFacets, setDraftFacets] = useState<FacetSelection>({});
  const [draftHardFilter, setDraftHardFilter] = useState(false);
  const reqSeq = useRef(0);
  const csovRef = useRef<HTMLDivElement>(null);
  const fsheetRef = useRef<HTMLDivElement>(null);

  const run = useCallback(
    async (
      q: string,
      vOnly: boolean,
      km: number | null,
      facets: FacetSelection | undefined,
      hardFilter: boolean,
    ) => {
      const seq = ++reqSeq.current;
      setLoading(true);
      try {
        const res = await searchCategoryVendors({
          eventId,
          groupId,
          tile,
          query: q,
          verifiedOnly: vOnly,
          maxKm: km,
          facets,
          facetHardFilter: hardFilter,
          // H6 — a supplier with no booking left on the couple's date leaves search.
          hideUnbookable: true,
        });
        if (seq !== reqSeq.current) return; // a newer request superseded this
        setResults(res.results);
        setHasCoords(res.hasReceptionCoords);
        setFromVenue(res.distanceFromVenue === true);
        setSavedTallyFailed(res.savedPhotoTallyFailed === true);
        setLastMinuteLocked(res.isLastMinuteLocked === true);
        setUnreadable(res.unreadable === true);
        setNobodyFree(res.nobodyFreeWords ?? null);
        setBudgetRaise(res.budgetPressure === true);
        setBudgetEstimate(res.budgetEstimate ?? null);
        setFacetCatalog(res.facets);
        setFacetDefaults(res.facetDefaults);
        // New search → collapse any expanded "farther away" set.
        setFarther([]);
        setFartherShown(false);
        setAdded((prev) => {
          const next = new Set(prev);
          for (const r of res.results) if (r.alreadyAdded) next.add(r.vendorProfileId);
          return next;
        });
      } finally {
        if (seq === reqSeq.current) setLoading(false);
      }
    },
    [eventId, groupId, tile],
  );

  // Expander: fetch the out-of-range vendors for the current search.
  const showFarther = useCallback(async () => {
    setFartherShown(true);
    setFartherLoading(true);
    try {
      const res = await searchCategoryVendors({
        eventId,
        groupId,
        tile,
        query: query.trim(),
        verifiedOnly,
        maxKm,
        facets: appliedFacets,
        facetHardFilter,
        includeFarther: true,
        hideUnbookable: true,
      });
      setFarther(res.results);
      setAdded((prev) => {
        const next = new Set(prev);
        for (const r of res.results) if (r.alreadyAdded) next.add(r.vendorProfileId);
        return next;
      });
    } finally {
      setFartherLoading(false);
    }
  }, [eventId, groupId, tile, query, verifiedOnly, maxKm, appliedFacets, facetHardFilter]);

  // initial load — no explicit facets (undefined → server seeds from saved prefs)
  useEffect(() => {
    void run('', false, null, undefined, false);
  }, [run]);

  // live search — debounce typing, re-query. Re-runs when the applied facets /
  // hard-filter change too (setAppliedFacets on Apply).
  useEffect(() => {
    const t = setTimeout(
      () => void run(query.trim(), verifiedOnly, maxKm, appliedFacets, facetHardFilter),
      240,
    );
    return () => clearTimeout(t);
  }, [query, verifiedOnly, maxKm, appliedFacets, facetHardFilter, run]);

  // Focus-trap + scroll-lock + Escape, via the shared primitive. The filter
  // sheet nests over the main overlay: useModalA11y's modal stack makes the
  // filter sheet the topmost trap when open, so Escape peels the filter sheet
  // first and the overlay second (the old hand-rolled layered Escape), and the
  // ref-counted scroll-lock stays engaged underneath.
  useModalA11y({ open: mounted, onClose, containerRef: csovRef });
  useModalA11y({
    open: filterOpen,
    onClose: () => setFilterOpen(false),
    containerRef: fsheetRef,
  });

  async function add(vendorProfileId: string) {
    if (added.has(vendorProfileId) || pendingId) return;
    // Fire synchronously in the tap context — iOS only honors the switch-toggle
    // haptic in-gesture, so it must run before the saveVendorToPicks await.
    haptic('select');
    setPendingId(vendorProfileId);
    try {
      const fd = new FormData();
      fd.set('vendor_profile_id', vendorProfileId);
      // The event on screen, and the tile being searched — the same two facts
      // the bench row sends. Without the event the save re-derived a "primary"
      // one and could land the pick in a different celebration; without the
      // tile it recorded the shop, not the card the couple chose.
      fd.set('event_id', eventId);
      if (tile) fd.set('tile', tile);
      const res = await saveVendorToPicks(fd);
      if (res.status === 'ok' || res.status === 'already_saved') {
        setAdded((prev) => new Set(prev).add(vendorProfileId));
        // Add-and-stay: the sheet stays open (that is the point), so the caller
        // is told instead — the bench needs the new pick in that category's rail
        // when the sheet closes.
        onAdded?.(vendorProfileId);
      }
    } finally {
      setPendingId(null);
    }
  }

  function openFilter() {
    setDraftVerified(verifiedOnly);
    setDraftKm(maxKm);
    // Seed the draft facet chips from the committed selection, or the saved-pref
    // seed when the couple hasn't touched them yet.
    setDraftFacets(appliedFacets ?? facetDefaults);
    setDraftHardFilter(facetHardFilter);
    setFilterOpen(true);
  }
  function applyFilter() {
    setVerifiedOnly(draftVerified);
    setMaxKm(draftKm);
    setAppliedFacets(draftFacets);
    setFacetHardFilter(draftHardFilter);
    setFilterOpen(false);
  }
  function toggleFacet(key: string, value: string) {
    setDraftFacets((prev) => {
      const cur = new Set(prev[key] ?? []);
      if (cur.has(value)) cur.delete(value);
      else cur.add(value);
      const next = { ...prev };
      if (cur.size > 0) next[key] = Array.from(cur);
      else delete next[key];
      return next;
    });
  }

  // Count of committed facet dimensions carrying values (undefined → 0).
  const activeFacetCount = appliedFacets
    ? Object.values(appliedFacets).filter((v) => v.length > 0).length
    : 0;
  const filterCount =
    (verifiedOnly ? 1 : 0) +
    (maxKm !== null ? 1 : 0) +
    activeFacetCount +
    (facetHardFilter ? 1 : 0);
  const scope = loading
    ? `Showing only ${label.toLowerCase()} suppliers`
    : `Showing only ${label.toLowerCase()} suppliers · ${results.length} ${
        hasCoords ? 'near you' : 'available'
      }`;

  // Render in a portal at <body> so the overlay is NOT a DOM descendant of the
  // plan-budget-accordion (`.pbacc`). That accordion injects a GLOBAL <style>
  // using generic class names this overlay also reuses (`.v`, `.img`, `.meta`,
  // `.vn`, `.stars`). As a descendant, `.pbacc .v` (min-height:300px; flex:1 1
  // auto) bled into the verified `badge v`, ballooning it into a giant pill.
  // Portaling to <body> removes the descendant relationship, killing every
  // `.pbacc *` bleed at once. (A position:fixed full-screen overlay belongs at
  // <body> anyway.)
  const renderRow = (r: CategoryVendorResult) => {
    const isAdded = added.has(r.vendorProfileId);
    const isPending = pendingId === r.vendorProfileId;
    return (
      <div className={`r${isAdded ? ' added' : ''}`} key={r.vendorProfileId}>
        <div className="img">
          {benchCardImage(r) && !failedLogos.has(r.vendorProfileId) ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={benchCardImage(r)!}
              alt=""
              onError={() =>
                setFailedLogos((s) => {
                  if (s.has(r.vendorProfileId)) return s;
                  const next = new Set(s);
                  next.add(r.vendorProfileId);
                  return next;
                })
              }
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={VENDOR_PLACEHOLDER_PHOTO} alt="" />
          )}
        </div>
        <div className="meta">
          <div className="vn">{r.name}</div>
          <div className="sub">
            {/* 🔑 MB10 · THE FAR END OF THE SUPPLIER GALLERY CHAIN, AND THE
                REASON SUPPLIERS UPLOAD AT ALL. Reads `r.savedGalleryPhotoCount`
                — the per-shop tally measured by `searchCategoryVendors` — NEVER
                a constant and never a count recomputed here. It sits FIRST in
                the badge row on purpose: "you already love their work" outranks
                distance and stars for deciding who to talk to.
                Its guard is `the-saved-photo-marker-reaches-the-render.test.ts`,
                which pins this exact mount because a correct query and a
                correct badge can both pass their own tests while the line
                between them is quietly cut. */}
            <SavedPhotoMarker count={r.savedGalleryPhotoCount} />
            {r.relationshipDepth >= 1 ? (
              <span
                className={`badge ${
                  r.relationshipDepth === 3
                    ? 'rel-3'
                    : r.relationshipDepth === 2
                      ? 'rel-2'
                      : 'rel-1'
                }`}
              >
                {r.relationshipDepth === 3
                  ? 'Your supplier'
                  : r.relationshipDepth === 2
                    ? "You're in conversation"
                    : 'In your shortlist'}
              </span>
            ) : null}
            {hasCoords && r.distanceKm !== null ? (
              r.withinRadius ? (
                <span className="badge near">✓ Serves your area</span>
              ) : (
                <span className="badge far">Outside service area</span>
              )
            ) : null}
            {r.compatScore !== null ? (
              <span
                className={`badge mt${r.compatTier === 'good' ? ' good' : r.compatTier === 'fair' ? ' fair' : ''}`}
              >
                {r.compatScore}% match
              </span>
            ) : null}
            {r.rating !== null && r.reviewCount ? (
              <span className="stars">
                ★ {r.rating.toFixed(1)} ({formatCount(r.reviewCount)})
              </span>
            ) : typeof r.reviewCount === 'number' ? (
              // 0 reviews — "New", never a fake "☆ 0.0 (0)" (owner ruling
              // 2026-09-11). r.reviewCount is a known number for every row
              // here (a real marketplace vendor), so this never fires for an
              // unmeasured shop.
              <span className="stars">{NEW_TO_SETNAYAN_LABEL}</span>
            ) : null}
            {/* 🃏 Card 14's distance line (owner 20 Nov, "straight line, about X km"): "about N km from your venue",
                the words Find's cards say (`lib/mall-card.ts`). Measured from the Region's centre (no venue yet) →
                no number; ask for the venue instead, as the cards do. The reach note stays. */}
            {r.distanceKm !== null && fromVenue ? (
              <span className={r.withinRadius ? undefined : 'faraway'}>
                {aboutKmLine(r.distanceKm)}
                {!r.withinRadius && r.serviceRadiusKm
                  ? ` · beyond their ${r.serviceRadiusKm} km range · travel fee likely`
                  : ''}
              </span>
            ) : r.distanceKm !== null ? (
              <span>{SET_YOUR_VENUE_LINE}</span>
            ) : r.city ? (
              <span>{r.city}</span>
            ) : null}
            {r.verified ? <span className="badge vrf">Verified</span> : null}
            {r.respondsFast ? (
              <span
                className="badge rf"
                title="Replies quickly to inquiries (First-Look supplier)"
              >
                Replies fast
              </span>
            ) : null}
            {r.boosted ? (
              <span
                className="badge bst"
                title="Paid placement — this supplier partners with Setnayan. Not an AI recommendation."
              >
                Featured
              </span>
            ) : null}
            {r.lastMinuteAvailable ? (
              <span className="badge lm" title="Still booking close to your date">
                Last-minute
                {r.lastMinuteSurchargePct ? (
                  <span className="pct">+{r.lastMinuteSurchargePct}%</span>
                ) : null}
              </span>
            ) : null}
            {/* Facet match — surfaced only when the couple has active picks AND
                this vendor's tagged attributes overlap ≥1 of them. */}
            {r.facetSelectedCount > 0 &&
            r.facetMatchCount !== null &&
            r.facetMatchCount > 0 ? (
              <span
                className="badge fx"
                title="Matches the service details you picked"
              >
                ✓ Matches {formatCount(r.facetMatchCount)} of your {formatCount(r.facetSelectedCount)}
              </span>
            ) : null}
            {/* Service-date availability — down-ranked, never removed. */}
            {!r.serviceDateAvailable ? (
              <span
                className="badge busy"
                title="This supplier has a calendar block on your event date"
              >
                Booked your date
              </span>
            ) : null}
          </div>
          {/* Paid-placement disclosure (trust): boosted vendors float above the
              review-ranked tier; spell out that "Featured" = a paid partnership
              so couples don't read it as a Setnayan recommendation. */}
          {r.boosted ? (
            <span className="disclose">Paid partnership with Setnayan</span>
          ) : null}
          {/* Hybrid-anonymity hint: Free/Verified vendors show a placeholder
              name until their first reply — say so, so it doesn't read as fake
              ([[project_setnayan_vendor_hybrid_anonymity]]). */}
          {r.nameAnonymized ? (
            <span className="disclose">Real name shown after they reply</span>
          ) : null}
        </div>
        {isAdded ? (
          // Added is a state, not a press: the ok tone and its tick, no fade (a press does nothing — add() stands down).
          <ActionButton tone="ok" icon={Check} label="Added" name={`${r.name} is added`} className="add" />
        ) : (
          <ActionButton
            tone="brand"
            main
            icon={Plus}
            label="Add"
            name={`Add ${r.name}`}
            waiting={isPending}
            onClick={() => add(r.vendorProfileId)}
            className="add"
          />
        )}
      </div>
    );
  };

  if (!mounted) return null;

  return createPortal(
    <div ref={csovRef} className="csov focus:outline-none" role="dialog" aria-modal="true" aria-label={`Add ${label} to your plan`}>
      <style>{CSS}</style>

      <div className="head">
        <button type="button" className="x" onClick={onClose} aria-label="Close">
          <X aria-hidden size={20} strokeWidth={2} />
        </button>
        <div className="title">{label}</div>
        <div className="scope">{scope}</div>
      </div>

      <div className="results">
        {loading && results.length === 0 ? (
          <div className="loading">Finding {label.toLowerCase()} suppliers…</div>
        ) : results.length === 0 && unreadable ? (
          <div className="empty" role="alert" data-search-unreadable="">
            Couldn&rsquo;t load {label.toLowerCase()} suppliers. This does not mean there are none.{' '}
            <button
              type="button"
              className="min-h-11 font-semibold text-sn-accent underline-offset-2 hover:underline"
              onClick={() => void run(query.trim(), verifiedOnly, maxKm, appliedFacets, facetHardFilter)}
            >
              Try again
            </button>
          </div>
        ) : results.length === 0 && lastMinuteLocked && !storeShell ? (
          // §4 edge-#2: the date is close and generic search is empty, but
          // last-minute vendors could still take it with Setnayan AI on. Calm,
          // capability-framed unlock — never "locked"/"hidden inventory".
          <div className="lm-cta">
            <p className="lead">Suppliers can still take your date</p>
            <p className="sub">
              Your date is close, so {label.toLowerCase()} suppliers who book
              last-minute appear with Setnayan AI on.
            </p>
            <BuyDoor>
              <ActionButton
                tone="brand"
                main
                icon={Sparkles}
                label="Unlock with Setnayan AI"
                href={routes.dashboard.eventServices(eventId, 'ai')}
              />
            </BuyDoor>
          </div>
        ) : results.length === 0 && nobodyFree ? (
          // 2026-11-13 "we only show what fits": the date hide emptied the list — say WHO is missing and WHY.
          <div className="empty" data-find-empty="nobody_free">{nobodyFree}</div>
        ) : results.length === 0 ? (
          // Two different facts, two different sentences (2026-07-29). The
          // shipped copy always said "try a different search, or widen your
          // filters" — advice that is simply wrong on a FIRST open with no
          // query and no filters, which is exactly the state a pre-launch
          // catalogue is in. Telling a couple to widen filters they never set
          // reads as a broken screen; saying the category is still filling up
          // is the same news, told truthfully.
          <div className="empty" data-find-empty={query.trim() || filterCount > 0 ? 'no_filter_match' : 'none_listed'}>
            {query.trim() || filterCount > 0 ? (
              <>
                No {label.toLowerCase()} suppliers match yet. Try a different
                search, or widen your filters.
              </>
            ) : (
              // 🧹 R3 (27 Nov): the one line every Find surface says — never a promise about who joins when.
              findNoneListedWords(label)
            )}
          </div>
        ) : (
          <>
            {/* Smart-sort "raise your budget?" nudge — only when the flag is on
                AND every shown option starts above the couple's category budget.
                Advisory, never a filter. */}
            {/* "We're matching on an estimate" — shown when the couple picked a
                budget FEEL and never typed a figure, so the number ranking these
                results is one we worked out, not one they chose. It takes
                precedence over the raise-your-budget nudge below: telling
                somebody to raise a budget they never set is nonsense. */}
            {savedTallyFailed ? (
              <p className="tally-warn" role="status">
                We couldn&rsquo;t check which of your saved inspiration photos came
                from these suppliers just now — the &ldquo;you saved their
                photos&rdquo; note may be missing below.
              </p>
            ) : null}
            {budgetEstimate ? (
              <div className="budget-nudge">
                <p className="lead">We&rsquo;re matching on an estimate</p>
                <p className="sub">
                  You chose{' '}
                  {budgetEstimate.bandLabel ? (
                    <strong>{budgetEstimate.bandLabel}</strong>
                  ) : (
                    'a budget feel'
                  )}
                  {budgetEstimate.pax != null
                    ? ` for about ${formatCount(budgetEstimate.pax)} guests`
                    : ''}
                  , so we&rsquo;re working from around{' '}
                  {formatPhpRounded(budgetEstimate.eventBudgetPhp)} for the whole
                  event. Put in your own figure and these results follow it.
                </p>
                <ActionButton tone="neutral" icon={Wallet} label="Set your budget" href={`/dashboard/${eventId}/budget`} />
              </div>
            ) : null}
            {SMART_SORT_ON && budgetRaise && !budgetEstimate ? (
              <div className="budget-nudge">
                <p className="lead">
                  These {label.toLowerCase()} suppliers start above your budget
                </p>
                <p className="sub">
                  Every match here begins higher than what you set aside for{' '}
                  {label.toLowerCase()}. Raising this category&rsquo;s budget
                  opens up options that fit.
                </p>
                <ActionButton tone="neutral" icon={Wallet} label="Adjust your budget" href={`/dashboard/${eventId}/budget`} />
              </div>
            ) : null}
            {results.map(renderRow)}
            {/* Show-farther expander — in-range vendors are the default; this
                reveals the out-of-range ones (the radius reach gate stays the
                default view). Only when a reception location is known. */}
            {hasCoords && !fartherShown ? (
              <div className="farther-btn">
                <ActionButton
                  tone="neutral"
                  quiet
                  icon={ChevronDown}
                  label="Show suppliers farther away"
                  onClick={() => void showFarther()}
                />
              </div>
            ) : null}
            {fartherShown ? (
              <div className="farther-wrap">
                <div className="farther-divider">
                  <span>Farther away · outside their service area</span>
                </div>
                {fartherLoading ? (
                  <div className="loading">Finding suppliers farther away…</div>
                ) : farther.length === 0 ? (
                  <div className="empty sm">
                    No suppliers farther away — everyone covering your area is
                    listed above.
                  </div>
                ) : (
                  farther.map(renderRow)
                )}
              </div>
            ) : null}
          </>
        )}
      </div>

      <div className="foot">
        <div className="searchwrap">
          <span className="si" aria-hidden>
            ⌕
          </span>
          <input
            type="search"
            inputMode="search"
            placeholder={`Search ${label.toLowerCase()}…`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={`Search ${label} suppliers`}
          />
        </div>
        <span className="filterwrap">
          <ActionButton
            tone="neutral"
            icon={SlidersHorizontal}
            label="Filter"
            name={filterCount > 0 ? `Filter — ${filterCount} on` : 'Filter'}
            aria-haspopup="dialog"
            onClick={openFilter}
          />
          {filterCount > 0 ? <span className="dot" aria-hidden /> : null}
        </span>
      </div>

      {filterOpen ? (
        <>
          <div className="fscrim sn-popup-dark" aria-hidden onClick={() => setFilterOpen(false)} />
          <div ref={fsheetRef} className="fsheet focus:outline-none" role="dialog" aria-modal="true" aria-label="Filter suppliers">
            <h4>Refine</h4>
            <div className="frow">
              <div className="ftoggle">
                <span className="tn">Verified only</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draftVerified}
                  aria-label="Verified only"
                  className={SWITCH_BUTTON}
                  onClick={() => setDraftVerified((v) => !v)}
                >
                  <SwitchTrack on={draftVerified} />
                </button>
              </div>
            </div>
            {hasCoords ? (
              <div className="frow">
                <div className="flab">Distance from your venue</div>
                <PickMenu
                  label="Distance from your venue"
                  value={RADIUS_CHIPS.find((c) => c.km === draftKm)?.key ?? 'any'}
                  options={RADIUS_CHIPS.map((c) => ({ key: c.key, label: c.label }))}
                  onPick={(key) => setDraftKm(RADIUS_CHIPS.find((c) => c.key === key)?.km ?? null)}
                />
              </div>
            ) : null}
            {/* Facet refinement — structured service attributes (cuisine, edit
                aesthetic, service style, …). Rendered only when the category has
                a facet schema; seeded from the couple's saved preferences. */}
            {facetCatalog.map((dim) => (
              <div className="frow" key={dim.key}>
                <div className="flab">{dim.label}</div>
                <Chips
                  label={dim.label}
                  options={dim.options.map((opt) => ({ key: opt.value, label: opt.label }))}
                  value={draftFacets[dim.key] ?? []}
                  onToggle={(key) => toggleFacet(dim.key, key)}
                />
              </div>
            ))}
            {facetCatalog.length > 0 ? (
              <div className="frow">
                <div className="ftoggle">
                  <span className="tn">Only exact matches</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={draftHardFilter}
                    aria-label="Only exact matches"
                    className={SWITCH_BUTTON}
                    onClick={() => setDraftHardFilter((v) => !v)}
                  >
                    <SwitchTrack on={draftHardFilter} />
                  </button>
                </div>
              </div>
            ) : null}
            <div className="fapply">
              <ActionButton tone="brand" main icon={Check} label="Show results" onClick={applyFilter} className="w-full" />
            </div>
          </div>
        </>
      ) : null}
    </div>,
    document.body,
  );
}
