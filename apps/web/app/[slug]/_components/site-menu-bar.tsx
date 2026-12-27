'use client';

import { Suspense, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { Activity, Home, Info, Camera, Images, Radio, User, Lock, CalendarClock, Film, Users, Heart } from 'lucide-react';
import type { NavSlot } from '../_lib/site-nav';
import {
  HUB_TAB_PARAM,
  SCROLL_PAGE,
  activeHubTab,
  cameraHrefWithBack,
  filingTabs,
  hubPagesOf,
  inPageTabs,
  isJumpMarkHref,
} from '../_lib/hub-tabs';
import { LIT_LINE, litJumpMark, markForInPageHref } from '../_lib/jump-marks';
import { EASE_SETTLE, RELEASE_MS } from '@/lib/motion-table';

/**
 * THE EVENT-SITE BOTTOM BAR — icon + label, one shape for everyone.
 *
 * ── WHAT CHANGED, AND WHY ───────────────────────────────────────────────────
 * This was a row of uppercase mono TEXT anchors. The owner designed a proper
 * bottom navigation across five rounds, then saw it live and said plainly:
 * *"bottom nav is not following the design"* and *"the contents of the menu
 * doesn't look clean and correct as what should have been planned"*. He was
 * right — a Camera had been bolted onto the old text bar instead of the
 * designed bar being built.
 *
 * ── THE DESIGN ──────────────────────────────────────────────────────────────
 *  · **Icon + label, always.** Never icons alone — the labelled grid every
 *    GCash user already knows, and the strongest convention in the PH market.
 *  · **Camera in the MIDDLE.** The widest, easiest place for a thumb, because
 *    on the day taking pictures is what people are actually doing.
 *  · **A slot with nothing behind it is not drawn**, and the others widen. A
 *    tab that leads nowhere teaches people the bar is unreliable.
 *  · **Except the camera, which LOCKS rather than vanishing.** An absent camera
 *    says the wedding has none; a dead button says the app is broken; a locked
 *    one with its reason says the truth (owner 2026-08-03 — the host holds the
 *    switch, and the camera is part of what the invitation promises).
 *  · **Watch gets its OWN slot**, never the gallery's: a guest must not lose the
 *    photos the moment a broadcast begins (owner: *"papic button as well"*).
 *  · **A home-indicator strip**, so labels never sit under an iPhone's home bar.
 *
 * Presentational and props-only — zero DB reads. Mounted only when
 * `siteMenuEnabled` (always on for the sample event).
 *
 * ── AND ON A DESKTOP IT STANDS UP (2026-08-17) ──────────────────────────────
 * 🚨 THE BAR WAS `fixed` AT EVERY WIDTH. Measured before this change: no
 * responsive modifier anywhere in it, so on a 1440px screen it striped the full
 * width of the glass with five tabs clustered in a centred 28rem group and a
 * metre of empty rule either side. That was shipped behaviour, not a
 * hypothetical — the guest tree used `sm:` 124 times, `lg:` 23 and `md:` ZERO,
 * and none of them reached this component.
 *
 * At `xl` (1280px) the pinned bar is not drawn at all and the SAME five slots
 * stand up as a rail down the left margin.
 *
 * ⚠ `xl`, NOT the app's usual `lg` phone↔desktop switch — and the reason is
 * ARITHMETIC, not taste. The rail floats in the left margin, which is
 * (viewport − the widest column any room uses) ÷ 2. Against the 64rem stage
 * that the venue page and the editorial use, `lg` leaves only 4rem and the rail
 * would sit ON TOP of them; `xl` leaves 8rem and a 7rem rail clears it. My
 * first cut used `lg` because I measured against the 48rem plate — the column
 * MOST rooms use, which is the wrong end of the range. `rail-fits.test.ts`
 * asserts the sum so the next person is told rather than trusted.
 *
 * 🔒 **SAME FIVE. SAME ORDER. NO SIXTH DESTINATION AT ANY WIDTH.** The five-slot
 * limit is an owner ruling and a wider screen is not a reason to reopen it — a
 * tab that appears only when there happens to be room teaches people the bar is
 * unreliable, which is the exact failure `site-nav.ts`'s rules exist to prevent.
 * The rail renders `slots` verbatim: it cannot add, drop or reorder one, because
 * it never decides anything — the resolver already did.
 *
 * 🔑 THE CAMERA IS NOT RE-CENTRED ON THE RAIL, AND THAT IS DELIBERATE. Putting
 * it in the middle is a THUMB decision — the widest, easiest reach on a phone
 * held one-handed. A vertical rail read by a mouse has no such centre, so the
 * camera drops the centring (what was only ever ergonomics). Its action colour
 * marks only the tab you are on, as on the bar (owner 1 Dec 2026). Copying the middle position
 * across would be mimicking the shape instead of the reason.
 *
 * ⚖ BOTH FORMS ARE ALWAYS IN THE MARKUP and one is `display:none` at any given
 * width — which removes it from the accessibility tree too, so a screen reader
 * meets exactly one navigation, never two identically-labelled ones. This is a
 * CSS switch on purpose: measuring the viewport in JS would flash the wrong
 * form on first paint and can disagree with the CSS after a resize.
 */

/** The camera slot — Papic. Not an in-page anchor: it LEAVES for the capture
 *  surface, and it is the only slot that can be present-but-not-pressable. */
export type SiteMenuCamera = { href: string } | { locked: true; reason: string } | null;

/** The live broadcast, when one is running. Its own slot, never the gallery's. */
export type SiteMenuWatch = { href: string } | null;

/** One icon per slot the resolver can emit. Exhaustive over NavSlotKey, so a
 *  new slot in the rules engine is a TYPE ERROR here rather than a blank tab. */
const ICONS: Record<NavSlot['key'], typeof Home> = {
  // 📱 The Day's first tab (owner 2026-09-30): what's on now, the stream, the wall.
  live: Activity,
  home: Home,
  details: Info,
  schedule: CalendarClock,
  // ❤️ owner 2026-10-14, "(heart) Story?" — the love story's tab wears a heart.
  story: Heart,
  // 📖 After the day (owner 2026-09-25, E1): the replay and films, and the team.
  film: Film,
  suppliers: Users,
  camera: Camera,
  watch: Radio,
  gallery: Images,
  me: User,
};

/** One slot's chrome. `min-w-0` + nowrap + ellipsis because a label that wraps
 *  grows its slot and tilts the whole bar. The label is its OWN block (2026-10-14):
 *  as a bare text node in a centred flex column it could not take an ellipsis, so
 *  "Our Love Story" in a five-tab bar was clipped at BOTH ends ("Dur Love Story").
 *  🔎 LARGE TEXT (27 Dec 2026): the words grow with the reader's setting up to the widest that lets "Memories" stand
 *  whole in a fifth of the phone — `3.75vw`, above the usual size on every phone. */
const SLOT =
  'flex h-full flex-col items-center justify-center gap-1 px-0.5 text-center ' +
  'text-[min(0.75rem,3.75vw)] font-semibold leading-none tracking-tight ' +
  'whitespace-nowrap overflow-hidden text-ellipsis transition-colors';

type SiteMenuBarProps = { slots: readonly NavSlot[]; onePage?: boolean };

/** The short nod of a press with nothing to move (see `press` below): the icon dips and returns; the item carries
 *  `data-here` for the moment, which is also what a reduced-motion reader gets. */
function nodHere(item: HTMLElement) {
  item.setAttribute('data-here', '');
  window.setTimeout(() => item.removeAttribute('data-here'), 600);
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  item.querySelector('svg')?.animate(
    [{ transform: 'scale(1)' }, { transform: 'scale(0.8)' }, { transform: 'scale(1)' }],
    { duration: RELEASE_MS, easing: EASE_SETTLE },
  );
}

/**
 * ⚡ THE ADDRESS IS READ INSIDE ITS OWN SUSPENSE (walk fault B3, 9 Dec 2026). The cached Event Hub
 * (`app/[slug]/cached/[key]`) is rendered statically, where `useSearchParams()` throws Next's
 * BAILOUT_TO_CLIENT_SIDE_RENDERING up to the nearest Suspense. With none here, that was the page body's own boundary:
 * every cached hub that draws this bar sent only its loading skeleton, and the guest's whole page (the offline seal
 * with it) was drawn in the browser. Now only the bar waits for the address. On the cached hub the bar is drawn when
 * the page hydrates; on the live render it is in the HTML as before. The fallback is nothing, not a second bar: React
 * may stream a finished boundary out of line, and a drawn fallback would then put every tab in the HTML twice.
 * 🛡 the-hub-body-never-bails-out.test.ts
 */
export function SiteMenuBar(props: SiteMenuBarProps) {
  return (
    <Suspense fallback={null}>
      <SiteMenuBarFromAddress {...props} />
    </Suspense>
  );
}

function SiteMenuBarFromAddress(props: SiteMenuBarProps) {
  const params = useSearchParams();
  return <SiteMenuBarAt {...props} tabParam={params?.get(HUB_TAB_PARAM) ?? null} />;
}

function SiteMenuBarAt({ slots, onePage = false, tabParam }: SiteMenuBarProps & { tabParam: string | null }) {
  /* 📱 WHICH TAB YOU ARE ON — when each tab is its own page (owner 2026-09-30,
     `hub-tabs.ts`), the bar marks the page showing: `aria-current="page"`, full
     ink. Read from the address, the ONE state the hub shell's page frame keeps
     (`hub/hub-shell.tsx`), so the mark and the page cannot disagree. On a page
     that is one scroll no tab is "the page" and none is marked — as before. */
  /* 📜 THE ONE PAGE (owner 2026-10-15 — the Invitation, Save the Date): its pages are the one page and Me; on the
     one page the lit item is the section scrolled to (`spied`), from ONE IntersectionObserver on the bar's own
     marks — the last one crossed is lit (`litJumpMark`). Me, opened, is lit as its page. */
  const tabKeys = onePage ? hubPagesOf(filingTabs(slots, true), true) : inPageTabs(slots);
  const page = tabKeys.length > 0 ? activeHubTab(tabParam, tabKeys) : null;
  const marks = onePage ? slots.filter((s) => s.state === 'live' && isJumpMarkHref(s.href)) : [];
  const markKey = marks.map((m) => `${m.key}=${m.href}`).join('|');
  const [spied, setSpied] = useState<string | null>(marks[0]?.key ?? null);
  const endRef = useRef<HTMLDivElement>(null);
  /** 👆 A TAPPED MARK STAYS LIT UNTIL THE GUEST MOVES THE PAGE (Batch 9 walk W1). On a page too short to bring a mark
   *  to the line (a Save the Date), the jump cannot scroll far enough for the spy to see it; the tapped item is the
   *  place the guest asked for, so it is lit until their own next touch, wheel or key moves the page. */
  const pinnedRef = useRef<string | null>(null);
  const pinMark = (key: string) => {
    if (!marks.some((m) => m.key === key)) return;
    pinnedRef.current = key;
    setSpied(key);
  };
  useEffect(() => {
    if (!onePage || page !== SCROLL_PAGE) return;
    const pairs = markKey.split('|').filter(Boolean).map((p) => p.split('=') as [string, string]);
    const targets = pairs.map(([key, href]) => ({ key, el: document.getElementById(href.slice(1)) }));
    const seen = targets.filter((t): t is { key: string; el: HTMLElement } => t.el !== null);
    if (seen.length === 0 || typeof IntersectionObserver === 'undefined') return;
    /** Is the page's END on screen? Then the last section can rise no further — the last one on screen is lit
     *  (walked 2026-10-15: a short Story at the foot never reached the line, so a tap on Story left Details lit). */
    let atEnd = false;
    const spy = () =>
      setSpied(pinnedRef.current ?? litJumpMark(seen.map((t) => ({ key: t.key, top: t.el.getBoundingClientRect().top })), window.innerHeight, atEnd) ?? pairs[0]?.[0] ?? null);
    /* The top quarter of the screen (`LIT_LINE`) is where a section "is": a mark crossing into it, or out of it at
       either edge, is the only moment the lit item can change — so ONE observer on the marks, no scroll handler. */
    const io = new IntersectionObserver(spy, { rootMargin: `0px 0px -${Math.round((1 - LIT_LINE) * 100)}% 0px`, threshold: [0, 1] });
    for (const t of seen) io.observe(t.el);
    /* …and one on the page's foot — the bar's own spacer, the last thing in the page's flow. */
    const end = endRef.current;
    const foot = end
      ? new IntersectionObserver((entries) => {
          /* (A page shorter than two screens shows its foot at once: unscrolled, the top section is still Home.) */
          atEnd = entries.some((e) => e.isIntersecting) && window.scrollY > 0;
          spy();
        })
      : null;
    if (end && foot) foot.observe(end);
    /* The guest's own gesture (not the jump's smooth scroll) hands the lit item back to the spy. A tap's touchstart
       comes before its click, so tapping a mark unpins and then pins it. */
    const unpin = () => {
      if (pinnedRef.current === null) return;
      pinnedRef.current = null;
      spy();
    };
    const GESTURES = ['wheel', 'touchstart', 'keydown'] as const;
    for (const g of GESTURES) window.addEventListener(g, unpin, { passive: true });
    /* 👆 ANY LINK TO A MARK PINS IT, NOT ONLY THE BAR'S OWN (live walk 2026-11-01). The cover's "the day, the
       details ↓" is a plain `<a href="#site-details">`; its jump can stop short of the line Home must pass, so the
       spy alone left Home lit over Details until the next scroll. Same pin as a bar tap (`markForInPageHref`), and
       the same release: the guest's next touch, wheel or key. One listener on the document, in the bubble phase,
       after the link's own touchstart has unpinned. */
    const marksByHref = pairs.map(([key, href]) => ({ key, href }));
    const onLinkClick = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest('a[href^="#"]') : null;
      const key = markForInPageHref(link?.getAttribute('href'), marksByHref);
      if (key === null) return;
      pinnedRef.current = key;
      setSpied(key);
    };
    document.addEventListener('click', onLinkClick);
    spy();
    return () => {
      io.disconnect();
      foot?.disconnect();
      for (const g of GESTURES) window.removeEventListener(g, unpin);
      document.removeEventListener('click', onLinkClick);
    };
  }, [onePage, page, markKey]);
  /**
   * 👆 EVERY BAR PRESS ANSWERS, AT THE PRESS (live, Admin › Problems, Dec 2026: "Home / Story / Details button on the
   * event's public page — tapped again and again", "Me button … — tap did nothing").
   *
   *  · A JUMP MARK (`#site-home` · `#site-details` · `#site-story` · `#site-me`) whose section is drawn is moved to HERE,
   *    in the press — not left to the browser's own fragment navigation, which does not move the page again when the
   *    address already ends in that mark (the guest scrolled away by hand, then pressed the same item) and which, in
   *    an app's web view, is a navigation the app must first allow. The address still gets the mark (Back walks it).
   *    A mark on a page that is not showing (Home pressed from Me) is left to the hub shell, which opens that page.
   *  · A PRESS THAT HAS NOTHING TO MOVE — the guest is already where it goes (Home on the welcome line, Me already
   *    open at its top, Story on a page whose end is on screen) — still answers: its icon gives a short nod, so a
   *    press is never met with stillness. Reduced motion: the item is marked for the moment, without the nod.
   *  🔒 every-bar-press-answers.test.ts
   */
  const press = (e: ReactMouseEvent<HTMLAnchorElement>, slot: NavSlot) => {
    pinMark(slot.key);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const item = e.currentTarget;
    const was = { y: window.scrollY, href: window.location.href };
    const target = isJumpMarkHref(slot.href) ? document.getElementById(slot.href.slice(1)) : null;
    if (target && target.getClientRects().length > 0) {
      e.preventDefault();
      target.scrollIntoView({ block: 'start' });
      if (window.location.hash !== slot.href) window.history.pushState(null, '', slot.href);
    }
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (Math.abs(window.scrollY - was.y) < 1 && window.location.href === was.href) nodHere(item);
      }),
    );
  };
  /* 📖 A PAGE OF NO TABS LIGHTS ITS HOME (F-W2-54, the live walk after #7596): after the day the bar's tabs are
     anchors on the one story page, so no tab was lit — and the camera, always in its own colour, read as the tab you
     were on while you read the Recap. The page you are on is the bar's Home ("Recap" after the day). */
  const homeOfThisPage = !onePage && tabKeys.length === 0 && slots.some((s) => s.key === 'home' && s.state === 'live') ? 'home' : null;
  const activeKey = onePage ? (page === SCROLL_PAGE ? spied : page) : (page ?? homeOfThisPage);
  /** 📜 A lit jump mark is "the place you are on this page" (`true`); a lit page is the page (`page`). */
  const currentOf = (key: string): 'page' | 'true' | undefined =>
    key !== activeKey ? undefined : onePage && marks.some((m) => m.key === key) ? 'true' : 'page';
  // 🔴 A LOCKED TAB'S REASON WAS IN A `title=`, WHICH A PHONE CANNOT SHOW.
  //
  // This file's own comment says "a padlock with its reason says the truth" —
  // and the reason lived in a native tooltip, which needs a mouse hovering. On
  // a phone there is no hover, so the entire audience for this bar saw a faint
  // Camera with a small padlock on it and no way whatsoever to find out why.
  // The resolver has always carried `lockedReason` precisely so it can be SAID;
  // the bar just never said it. Tapping now shows it.
  const [openReason, setOpenReason] = useState<string | null>(null);
  // The camera is pulled OUT and re-inserted at the centre. That is a LAYOUT
  // decision — the one kind this component may still make. It never decides
  // whether a slot exists, where it points, or whether it is locked; those come
  // resolved. Owner design: the camera sits in the middle because on the day,
  // taking pictures is what people are actually doing.
  const camera = slots.find((s) => s.key === 'camera') ?? null;
  const rest = slots.filter((s) => s.key !== 'camera');
  const mid = Math.ceil(rest.length / 2);
  const before = rest.slice(0, mid);
  const after = rest.slice(mid);

  /** A locked slot is DRAWN and unpressable, never absent: an absent tab says
   *  the wedding has no such thing, a dead link says the app is broken, and a
   *  padlock with its reason says the truth. */
  const renderSlot = (slot: NavSlot) => {
    const Icon = ICONS[slot.icon ?? slot.key];
    return (
      <li key={slot.key} className="min-w-0 flex-1">
        {slot.state === 'locked' ? (
          <button
            type="button"
            aria-disabled="true"
            aria-label={`${slot.label} — ${slot.lockedReason ?? 'not available yet'}`}
            onClick={() => setOpenReason(slot.lockedReason ?? null)}
            className={`${SLOT} w-full text-ink/70`}
          >
            <span className="relative inline-flex">
              <Icon aria-hidden className="h-5 w-5" strokeWidth={1.75} />
              <Lock
                aria-hidden
                className="absolute -right-1.5 -top-1 h-3 w-3 text-terracotta-700"
                strokeWidth={2.5}
              />
            </span>
            <span className="block max-w-full truncate">{slot.label}</span>
          </button>
        ) : (
          <a
            href={slot.href}
            aria-current={currentOf(slot.key)}
            onClick={(e) => press(e, slot)}
            className={`${SLOT} ${slot.key === activeKey ? 'text-ink' : 'text-ink/65 hover:text-ink'}`}
          >
            <Icon aria-hidden className="h-5 w-5" strokeWidth={slot.key === activeKey ? 2.25 : 1.75} />
            <span className="block max-w-full truncate">{slot.label}</span>
          </a>
        )}
      </li>
    );
  };

  /** The camera keeps a slightly larger glyph and its place in the middle; its CTA colour is only for the tab you
   *  are on (owner 1 Dec 2026). */
  const renderCamera = (slot: NavSlot) => (
    <li key="camera" className="min-w-0 flex-1">
      {slot.state === 'locked' ? (
        <button
          type="button"
          aria-disabled="true"
          aria-label={`${slot.label} — ${slot.lockedReason ?? 'not available yet'}`}
          onClick={() => setOpenReason(slot.lockedReason ?? null)}
          className={`${SLOT} w-full text-ink/70`}
        >
          <span className="relative inline-flex">
            <Camera aria-hidden className="h-[1.375rem] w-[1.375rem]" strokeWidth={1.75} />
            <Lock
              aria-hidden
              className="absolute -right-1.5 -top-1 h-3 w-3 text-terracotta-700"
              strokeWidth={2.5}
            />
          </span>
          <span className="block max-w-full truncate">{slot.label}</span>
        </button>
      ) : (
        /* 📸 It carries the tab it was tapped on, so the camera's × comes back here.
           🟠 ORANGE ONLY WHILE IT IS THE TAB YOU ARE ON (owner 1 Dec 2026, walkthrough 5 · item 1: "Camera is orange on
           every tab, so it looks like the tab you're on"). At rest it is a tab like the others; only the current tab
           is marked. `the-camera-is-lit-only-when-current.test.ts`. */
        <a
          href={cameraHrefWithBack(slot.href, activeKey)}
          data-ni-tab=""
          aria-current={currentOf(slot.key)}
          className={`${SLOT} ${slot.key === activeKey ? 'text-mulberry' : 'text-ink/65 hover:text-ink'}`}
        >
          <Camera aria-hidden className="h-[1.375rem] w-[1.375rem]" strokeWidth={1.75} />
          <span className="block max-w-full truncate">{slot.label}</span>
        </a>
      )}
    </li>
  );

  /** One slot on the RAIL. Same states as the bar — live · locked · current (the
   *  camera's action colour only when it is current) — laid out horizontally (glyph then label) because
   *  a rail is read left-to-right at rest, unlike a stacked tab. */
  const renderRailSlot = (slot: NavSlot) => {
    const Icon = ICONS[slot.icon ?? slot.key];
    const isCamera = slot.key === 'camera';
    // Stacked icon-over-label, the SAME grammar as the bar — because "icon +
    // label, always, never icons alone" is an owner design lock, and a 7rem
    // rail cannot hold them side by side. Same rule, laid out for the space.
    const RAIL_SLOT =
      'flex w-full flex-col items-center justify-center gap-1 rounded-lg px-1 py-2.5 ' +
      'text-center text-xs font-semibold leading-none tracking-tight ' +
      'whitespace-nowrap overflow-hidden text-ellipsis transition-colors';
    return (
      <li key={slot.key}>
        {slot.state === 'locked' ? (
          <button
            type="button"
            aria-disabled="true"
            aria-label={`${slot.label} — ${slot.lockedReason ?? 'not available yet'}`}
            onClick={() => setOpenReason(slot.lockedReason ?? null)}
            className={`${RAIL_SLOT} text-ink/70`}
          >
            <span className="relative inline-flex shrink-0">
              <Icon aria-hidden className="h-5 w-5" strokeWidth={1.75} />
              <Lock
                aria-hidden
                className="absolute -right-1.5 -top-1 h-3 w-3 text-terracotta-700"
                strokeWidth={2.5}
              />
            </span>
            <span className="block max-w-full truncate">{slot.label}</span>
          </button>
        ) : (
          <a
            href={isCamera ? cameraHrefWithBack(slot.href, activeKey) : slot.href}
            data-ni-tab={isCamera ? '' : undefined}
            aria-current={currentOf(slot.key)}
            onClick={isCamera ? undefined : (e) => press(e, slot)}
            className={`${RAIL_SLOT} ${
              slot.key === activeKey
                ? isCamera
                  ? 'bg-ink/5 text-mulberry'
                  : 'bg-ink/5 text-ink'
                : 'text-ink/65 hover:text-ink'
            }`}
          >
            <Icon aria-hidden className="h-5 w-5" strokeWidth={1.75} />
            <span className="block max-w-full truncate">{slot.label}</span>
          </a>
        )}
      </li>
    );
  };

  return (
    <>
    {/* The bar reserves its own space (PR11, 2026-08-05).
        Being `fixed`, it is out of flow and covers the last ~3.5rem of the
        document. Whatever ended up at the foot of the page was therefore
        UNTAPPABLE: for a visitor with no invitation that is "Open my
        invitation" — the single control that gets them in — and for a guest it
        is Sign out. This element sits in normal flow at the end of the page, so
        the document simply grows by the height the bar occupies. Putting it
        here rather than on a page wrapper means the space is reserved wherever
        the bar renders and nowhere it does not — the two can never drift.

        ⚠ `xl:hidden` because ABOVE 1280 THE BAR IS NOT DRAWN — the rail replaces
        it — so reserving its height would leave a dead 3.5rem strip at the foot
        of every desktop page. The spacer and the bar must vanish at the SAME
        breakpoint or the pair drifts, which is the whole reason this element
        lives beside the bar rather than on a page wrapper. `rail-fits.test.ts`
        asserts they agree. */}
    {/* ⚠ KEPT ON ONE LINE ON PURPOSE. `bottom-edge.test.ts` matches this
        attribute order as a single string; splitting it across lines for
        readability broke that guard in CI. The guard is right and the
        formatting was mine, so the formatting gives way. */}
    <div ref={endRef} aria-hidden className="h-[calc(3.5rem+env(safe-area-inset-bottom))] print:hidden xl:hidden" />
    {/* The reason, said out loud. Sits ABOVE the bar so it is never the thing
        the bar is covering, and dismisses on its own tap — no click-away layer
        to fight the tabs underneath it. */}
    {openReason ? (
      <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 flex justify-center pl-[max(1rem,var(--sn-safe-l))] pr-[max(1rem,var(--sn-safe-r))] pb-2">
        <button
          type="button"
          onClick={() => setOpenReason(null)}
          role="status"
          className="max-w-md rounded-xl border border-ink/10 bg-ink px-3.5 py-2 text-left text-sm text-cream shadow-lg"
        >
          {openReason}
        </button>
      </div>
    ) : null}
    {/* ── THE RAIL — `xl` (1280px) and up. Same five slots, resolved elsewhere.

        🔴 THE FIRST VERSION PINNED THIS TO THE WINDOW EDGE (`left-0`) AND THE
        OWNER LOOKED AT IT ON A REAL SCREEN. On a 2000px monitor it sat a
        THOUSAND PIXELS from the column it belongs to — an orphaned pill in a
        field of cream — and on a second event it clipped against the left edge.
        Arithmetic that clears the content is not the same as looking like it
        belongs to it, and only one of those two can be measured in a test.

        ── SO IT IS ANCHORED TO THE COLUMN, NOT THE VIEWPORT ──
        `left: max(0.75rem, calc(50% - 40.5rem))` — read right to left:
          · every room centres its column, so its left edge is `50% - half`
          · the widest column any room uses is the 76rem desktop ceiling →
            half = 38rem (it was the 64rem stage until the owner asked for the
            page to fill more of a large monitor)
          · the rail is 7rem, plus a 1.5rem gap → 38 + 7 + 1.5 = 46.5rem
        So on a wide screen the rail travels WITH the content and keeps a
        constant gap from it, instead of drifting to the edge as the window
        grows. The `max()` is the safety: below ~1296px that sum would go
        NEGATIVE and push the rail off-screen, which is exactly the clipping the
        owner saw — so it stops at a 0.75rem margin instead.
        🔑 A `calc()` that can go negative is a layout bug waiting for a narrow
        screen. Clamp it at the edge you cannot cross.

        ── AND THE BREAKPOINT IS ARITHMETIC TOO, NOT TASTE ──
        The space available is (viewport − widest column) ÷ 2, measured AT THE
        WIDEST COLUMN ANY ROOM USES, not the narrowest:

            at lg  1024px − 64rem stage = 128px ÷ 2 = 4rem   ✗ too tight
            at xl  1280px − 64rem stage = 256px ÷ 2 = 8rem   ✓ fits the 7rem rail

        An earlier cut put an 11rem rail at `lg` and would have sat ON TOP of the
        venue page and the editorial, both of which use the 64rem stage — it was
        measured against the 48rem plate, the column MOST rooms use, which is the
        wrong end of the range. Below `xl` the pinned bar serves, which is right
        for phones and tablets (touch anyway) and honest on a small laptop.
        `rail-fits.test.ts` asserts the anchor, the clamp AND the no-overlap sum,
        so the next person to widen the rail or lower the breakpoint is told
        rather than trusted. */}
    <nav
      aria-label="Site sections"
      className="fixed left-[max(0.75rem,calc(50%-46.5rem),var(--sn-safe-l))] top-1/2 z-30 hidden -translate-y-1/2 xl:block print:hidden"
    >
      <ul className="flex w-[7rem] flex-col gap-0.5 rounded-2xl border border-ink/10 bg-cream/95 p-2 shadow-sm backdrop-blur">
        {slots.map(renderRailSlot)}
      </ul>
    </nav>
    <nav
      aria-label="Site sections"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/10 bg-cream/95 backdrop-blur xl:hidden"
      data-safe-x=""
    >
      <ul className="mx-auto flex h-[3.5rem] max-w-md items-stretch justify-around px-1">
        {before.map(renderSlot)}
        {camera ? renderCamera(camera) : null}
        {after.map(renderSlot)}
      </ul>
      {/* The home-indicator strip — without it the labels sit under the home bar. */}
      <div className="min-h-[0.5rem] bg-cream [height:env(safe-area-inset-bottom)]" />
    </nav>
    </>
  );
}
