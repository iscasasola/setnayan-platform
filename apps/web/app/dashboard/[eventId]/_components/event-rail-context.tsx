'use client';

/**
 * event-rail-context.tsx — the event's own menu, PUSHED into the shared rail.
 *
 * One Shell slice 1. Owner, 2026-08-13, over three YouTube screenshots in which
 * the left rail never leaves: *"the sidebar should stay. look at here as we
 * navigate around. what you did was jumping back to the old dashboards. so what
 * we want to see the dashboards converted for this desktop view."*
 * `ONE_SHELL_PLAN_2026-08-13.md` § 1 · drawing
 * `prototypes/one_shell_2026-08-13.html` (`EVSECTIONS` + `.rctx` + `.rlab.sub`).
 *
 * ─── IT PUSHES. IT DOES NOT SWAP. ────────────────────────────────────────
 * This mounts into `<FrontDoorShell railContext>`, which sits BELOW the account
 * rows and above nothing. Opening a wedding therefore adds a group; it removes
 * none of the person's own rows. That is the entire difference between one
 * shell and two, and it is the ONE place this session's ask diverges from the
 * approved seam prototype (which draws a wholesale swap) — flagged for the
 * owner's eye, per the plan's OWNER DECISION #4.
 *
 * ─── NOTHING HERE IS A NEW IA ────────────────────────────────────────────
 * The rows, their order, their labels, their routes and their gating all come
 * from `buildCustomerNavGroups` — the rail's projection of the ONE tree in
 * `lib/customer-menu.ts` (`buildEventMenuSections`), which the phone's one
 * bottom bar reads too. Stage D (owner 2026-09-29):
 *
 *   (name row)  → the event's name, PLAIN TEXT — no door (owner 2026-10-23, below)
 *   (the five)  → Home · Guests · Suppliers · Hub · More Services (2026-10-01)
 *
 * 🔒 EVERY ROW IS A PLAIN LEAF — "solid menu with no submenus" (owner-locked
 * 2026-07-15) — WITH ONE EXCEPTION, BY THE OWNER, 2026-09-30: the More
 * Services row (key `studio`) expands and collapses to its five services
 * (*"the sidebar will expand and collapse to show these"*; DECISION_LOG "THE
 * SIDEBAR ROW 'MORE SERVICES' EXPANDS TO THE FIVE"). Tapping it only opens or
 * closes it — no navigation. It is CLOSED by default and opens on a tap or when
 * the current page is one of its five (owner 2026-10-01); the five sit in ONE
 * tinted, inset group (`.fd-msub`) so they read as inside More Services. `NavItem.children` is rendered for THAT ROW ONLY; every other row
 * stays a leaf, and a pillar's parts live inside its page (Guest list · Your
 * Team pick theirs from one dropdown; the Maker has Details).
 * `the-event-menu-is-one-tree.test.ts` holds "exactly one row opens".
 *
 * ─── WHICH ROW IS LIT — DECIDED ABOVE, READ HERE (2026-08-23) ────────────
 * This component no longer resolves anything. The shell draws the Studio group
 * over the very URLs this menu claims, so a resolver per component double-lit
 * exactly as a boolean per row would: two lit rows tell the reader they are in
 * two places at once. The layout hands the same rows to the shell, the shell
 * resolves the union once with the shipped `activeRailKey`, and this reads the
 * answer through `useRailActiveKey`.
 *
 * 🪤 A SECOND MATCHER HERE WOULD DRIFT WITHIN A WEEK — and a second RESOLVER
 * drifted within two days. There is one of each now.
 *
 * ─── THE GUEST COUNT VANISHES ON THE 72px STRIP, AND THAT IS DECIDED ─────
 * Between 1024 and 1279 the shared rail collapses to a 72px icon strip and
 * `.fd-ct` is hidden — so the Guests head-count goes with it, exactly as the
 * events and Alaala counts on the account rows above already do. Naming it
 * here because the plan lists it as a thing to decide rather than discover; the
 * count is information, not work waiting, and the row itself never disappears.
 */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { RailSubRow } from '@/lib/rail-sub-rows';
import { RailSubListLive } from '@/app/_components/frontdoor/rail-sub-list';
import { EVENT_SUB_ICONS } from './event-rail-sub-icons';
import { useRailActiveKey } from '@/app/_components/frontdoor/rail-active-key';
import type { NavSlotLite } from '@/lib/nav-registry-types';
import type { NavItem } from '@/app/_components/nav/types';
import type { MenuLifecyclePhase } from '@/lib/day-of-mode';
import type { EventMenuChild, EventStudioRow } from '@/lib/customer-menu';
import { EventMonogram } from '@/app/_components/event-monogram';
import { FoilGlint } from '@/app/_components/signature/foil-glint';
import { eventSettingsHref } from '@/lib/people-with-access-href';
import { SETTINGS_ENTRY } from '@/lib/menu-settings';
import { customerBarItems } from './customer-nav-config';
import { formatCount } from '@/lib/format-number';

export function EventRailContext({
  eventId,
  eventName,
  eventMonogram,
  eventMonogramPlays,
  eventDate,
  navSlots,
  hideKeys,
  websiteEnabled,
  guestCount,
  phase,
  seatingEnabled,
  studioRows,
  storeShell,
  subRows = {},
}: {
  eventId: string;
  /** Already resolved server-side, and never blank — see the layout's
   *  `plaqueName`, which falls back to the event type for an unnamed draft. */
  eventName: string;
  /**
   * The event's OWN mark, above its name. Owner 2026-09-23, pointing at the
   * `.fd-rctx` name row: *"on top of this, show the logo/monogram of the
   * event"*.
   *
   * 🔑 THE SHAPE `EventMonogram` ALREADY TAKES, passed whole rather than
   * re-derived here. It resolves an uploaded / bespoke SVG, then the couple's
   * designed lockup, then the lettered badge — three cases this component has
   * no business re-deciding, and a fourth answer to "what is this event's
   * mark" is exactly the drift this rail was built to stop.
   *
   * ⚠ `monogram_custom_svg` MUST ARRIVE ALREADY GATED. `EventMonogram` reads
   * that one column, and both SVG columns are host-writable through PostgREST
   * — the layout passes `resolveEventMonogramSvg(event)`, the read-time gate
   * (SEC-3, `lib/monogram-svg-safe.ts`), never the raw column.
   *
   * Optional: omitted ⇒ the name renders alone, exactly as it did before.
   */
  eventMonogram?: {
    display_name: string | null;
    monogram_text: string | null;
    monogram_color: string | null;
    monogram_frame_key?: string | null;
    monogram_font_key?: string | null;
    monogram_style?: string | null;
    monogram_custom_svg?: string | null;
    /** The logo moves and the animation is on (`logoPlaysFor`) — it plays. */
    plays?: boolean;
  } | null;
  /** Whether the mark plays, when `eventMonogram` is an object shared with the switcher
   *  (one copy of the SVG on the page) and so cannot carry it. Wins over `eventMonogram.plays`. */
  eventMonogramPlays?: boolean;
  /** 🕯 The event's day (`events.event_date`) — the Foil glint plays on its morning. Absent = no day picked. */
  eventDate?: string | null;
  navSlots?: Record<string, NavSlotLite>;
  hideKeys?: string[];
  websiteEnabled?: boolean;
  monogramEnabled?: boolean;
  slug?: string | null;
  guestCount?: number | null;
  /** Event lifecycle phase, resolved server-side in layout.tsx. The five rows
   *  are the same in every phase; the builder receives it for its own use —
   *  see `buildCustomerNavGroups`. Omitted ⇒ 'plan'. */
  phase?: MenuLifecyclePhase;
  /** Gates the Seat plan row. Undefined ⇒ shown. */
  seatingEnabled?: boolean;
  /** The event's Studio products as PLAIN DATA (key · href · name) — see
   *  `EventRailInputs.studioRows`. Claimed by the row that holds each one. */
  studioRows?: ReadonlyArray<EventStudioRow>;
  /** The App Store / Play Store shell — the one tree drops every row whose
   *  door `lib/store-shell.ts` refuses (`storeShellRefusesMenuRow`). This is
   *  the ☰ drawer on a phone, so it must not offer "Not available in the app". */
  storeShell?: boolean;
  /** The lit tab's one level more (`eventRailSubRows`, `lib/rail-sub-rows-event.ts`) as PLAIN DATA, built by the layout
   *  on the server: building it here put the whole route table (`lib/routes.ts`) in the Maker's first load, over its
   *  ceiling (`scripts/check-maker-js-budget.mjs`, 2 Dec 2026). Omitted ⇒ no sub-rows. */
  subRows?: Readonly<Record<string, readonly RailSubRow[]>>;
  /** The five under More Services — plain data built in layout.tsx
   *  (`ourServicesMenuChildren`). See `EventMenuCtx.services`. */
  services?: ReadonlyArray<EventMenuChild>;
}) {
  /*
    🧭 THE RAIL IS THE BAR (2 Dec 2026, owner: *"when I went to tablet mode or desktop view, the sidebars did not update
    like how we updated the bottom navigation bars"*). The rows are the phone bar's own items (`customerBarItems`): the
    same tabs in the same order, the same words and icons (the BAR's registry slot, `customer.bottom-nav.<key>`), the
    same Guests count. Until today this drew `buildCustomerNavGroups` through `applyRegistry` (the `customer.sidebar.*`
    slots): one tree, but two slots per tab, so an admin rename changed half the menu. The More Services row and its
    opening five are gone with it — the tree has not built that row since 22 Oct 2026 ("Yes remove more").

    WHICH ROW IS LIT IS NOT DECIDED HERE (2026-08-23): the layout hands the bar's "lights on" lists to the shell
    (`eventRailMatchRows`), the shell resolves once, and this reads the winner. `null` = no row lit, never a guess.
    🔒 lib/every-rail-is-its-bar.test.ts
  */
  const items = customerBarItems(eventId, { phase, hideKeys, seatingEnabled, websiteEnabled, studioRows, storeShell, navSlots, guestCount });
  const activeKey = useRailActiveKey();
  // 🧭 The open tab's one level more (owner-approved sidebar rule, 2 Dec 2026) — each a page that tab already lights.
  const pathname = usePathname() ?? '';

  return (
    <>
      <div className="fd-rdiv" />
      {/* The place you are in, then ITS OWN section headings underneath —
          `.rctx` in the binding drawing. Not a link: the way OUT of an event is
          the "Back to events" row directly above this group — since 2026-09-21
          the rail FOCUSES on the event (owner) and that row is the only one
          above it. */}
      {/*
        THE EVENT'S MARK, ABOVE ITS NAME (owner 2026-09-23). Its own element,
        NOT a child of `.fd-rctx` — and that is the whole design decision here.
        `.fd-rctx` is prose, so the stylesheet hides it at the 72px icon strip
        (1024–1279px) along with every other word in the rail. A mark is not
        prose: it is the one thing still saying WHICH event you are standing in
        once the names are gone, so it keeps its own element, survives that
        width and centres there.

        The badge is already `aria-hidden`. The event's name is this group's
        accessible label and sits directly under it, so a screen reader hearing
        the initials first would only hear the same thing twice.
      */}
      {/*
        ⚙ THE MARK IS A DOOR — TO HOME'S ⚙ EVENT SETTINGS (owner 2026-10-30, on the iPhone app: *"tapping monogram not
        working"* → *"no. that shoud be inside home settings"* → *"move them all in the event settings"*). Until today it
        was a bare picture (a `div`, deliberately plain since 23 Oct) while every word around it — and this menu's own
        tree, `personalization` → Event Details — told him it opened the event's details. Now it opens the sheet the
        event's details and its People with access live in: Home with `?settings=1` (`eventSettingsHref`), a real link,
        44 px at least (`.fd-rctx-door`). The name under it stays plain text; the mark is the one door.
      */}
      {eventMonogram ? (
        <div className="fd-rctx-mark">
          <Link href={eventSettingsHref(eventId)} className="fd-rctx-door" aria-label={SETTINGS_ENTRY.home.sheet} data-rail-event-settings="">
            {/* 🕯 Foil glint (motion standard § 9 ②) — one line of light, when the event is created and on its morning. */}
            <FoilGlint eventId={eventId} eventDate={eventDate ?? null} shape="square">
              <EventMonogram event={eventMonogram} size="sm" shape="square" plays={eventMonogramPlays ?? eventMonogram.plays} place="event-rail" />
            </FoilGlint>
          </Link>
        </div>
      ) : null}
      {/*
        THE EVENT'S NAME IS PLAIN TEXT — ONE DOOR TO EVENT DETAILS (owner
        2026-10-23, comparing the Home cover's "ⓘ Event Details" button with
        this row's "⚙ Event settings" line: *"same? If yes, only keep the
        Event Details button and remove the event settings"*). Both opened
        /details, so the rail's copy went and the Home cover's button is the
        one door. The name says which event you are in; it opens nothing, and
        the way OUT is the Events row above. Because no row is drawn for the
        `event` group, /details lights nothing here — never a removed row.
        `one-door-to-event-details.test.ts` holds both halves.
      */}
      <div className="fd-rctx">{eventName}</div>

      {items.map((item) => {
        const on = activeKey === item.key;
        return (
          <div key={item.key}>
          <Link
            href={item.href}
            className="fd-row fd-mrow"
            /* `data-on` is the style hook; `aria-current` is the half a screen reader gets. Both from the one resolver. */
            data-on={on ? 'true' : 'false'}
            aria-current={on ? 'page' : undefined}
            data-event-tab={item.key}
          >
            {rowInner(item.icon, item.label)}
            {item.badge && item.badge.count > 0 ? (
              <>
                <span className="fd-ct fd-mono">{formatCount(item.badge.count)}</span>
                {item.badge.label ? <span className="fd-sr-only">{item.badge.label}</span> : null}
              </>
            ) : null}
          </Link>
          {on ? <RailSubListLive rows={subRows[item.key] ?? []} pathname={pathname} label={item.label} icons={EVENT_SUB_ICONS} /> : null}
          </div>
        );
      })}
    </>
  );
}

/** One rail row's icon, word and 72px-strip caption. */
function rowInner(Icon: NavItem['icon'], label: string) {
  return (
    <>
      <span className="fd-gi" aria-hidden="true">
        <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden />
      </span>
      <span className="fd-label-text">{label}</span>
      <span className="fd-icon-caption">{label}</span>
    </>
  );
}
