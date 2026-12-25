'use client';

// Unread-notification badge for the top-nav bell (every signed-in layout).
//
// The badge starts from a server-rendered count (so the first paint is
// accurate without a client roundtrip) and then RE-ASKS the count on a slow
// timer while the tab is in view, and at once when the person comes back to
// the tab (`pollBell` → `startCountPoll`, lib/unread-polls.ts · lib/tab-return.ts).
//
// 🔌 NO SOCKET (2026-10-21, live connections only where live). It used to
// subscribe to `notifications` over Supabase Realtime — and because the bell is
// in every signed-in layout, every plain page held a websocket open all day, in
// every tab. A badge is not a conversation: a minute's delay is invisible, and
// coming back to the tab asks at once.
//
// 🔔 THE BELL OPENS A POP-OVER (owner 2026-10-25: "shouldn't it be a pop up to see the notifications and an option
// to view all?" · "Build it" on `prototypes/notifications_popover_2026-10-25`). It used to be a plain link to the
// notifications page. It is now a button: desktop, a card under the bell; phone, the house bottom sheet — both built
// exactly like the account menu's `renderPanel()` (account-switcher.tsx), over `OverlayBackdrop` (a tap on the dark
// closes it) with `useModalA11y`. Inside: "Notifications" + a quiet "Mark all read", the latest 8 rows (the SAME
// `NotificationsList` the page draws), and "View all" to `href` — the one prop that differs between the couple,
// supplier and admin bells. The rows are read when it OPENS (`fetchOwnNotifications`, limit 8), never on page load.
//
// 🎞 STILL, THEN MOVED BY THE TABLE (Phase 5, 8 Dec 2026; specs template-host.html draws the bar still — its one loop is
// the skeleton's sheen): the badge is a number, never an endless pulse or gold ring (the `pulse` prop that put them on
// every host page is gone), and the pop-over opens in Move on Settle (`--sn-m-move`, `--sn-m-settle`), transform and
// opacity only. 🔒 app/_components/the-top-bar-moves-by-the-standard.test.ts
//
// 🔒 A FAILED READ CHANGES NOTHING. `readUnreadNotificationCount` answers `null`
// when it could not read, and the poll never hands `null` on — so a refused or
// dropped read leaves the drawn count standing instead of a false 0.

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
// ⚡ The browser client (`@/lib/supabase/client` → supabase-js + its auth client, ~43KB gzipped) is
// import()ed where it is first used, never statically: this file is in the first load of every signed-in page, and
// a static import was one of the three edges that put the whole client in the Maker's first load
// (`scripts/check-maker-js-budget.mjs`, 2026-11-04). Nothing it draws waits on it.
import type { NotificationRow, NotificationType } from '@/lib/notifications';
import type { EventPlaceFact, NotificationPlaceFacts, PlaceWho } from '@/lib/notification-place';
import { useModalA11y } from '@/lib/use-modal-a11y';
import { OverlayBackdrop } from '@/app/_components/overlay-backdrop';
import dynamic from 'next/dynamic';
// 🔔 ONE NOTICE SYSTEM (owner approved 14 Nov 2026): notices that do not fit a page's top wait here, in a
// "Waiting on this page" group above the notifications. The badge's NUMBER stays the notifications count; waiting
// notices add only a dot.
import { NoticesWaiting, openTray, useNoticesWaiting, useTrayRequest } from '@/app/_components/notices/notices';
import { bellMounted } from '@/app/_components/notices/notice-store';

/*
  The pop-over's rows ride in a chunk of their own, fetched when the bell is first pressed — the bell is in the first
  load of every signed-in page, and nothing in the list is needed to draw it (the same posture as the count poll).
*/
const NotificationsHead = dynamic(
  () => import('@/app/_components/notifications/notifications-list').then((m) => m.NotificationsHead),
  { ssr: false },
);
const NotificationsList = dynamic(
  () => import('@/app/_components/notifications/notifications-list').then((m) => m.NotificationsList),
  { ssr: false },
);

/**
 * 🔑 BEING MADE A HOST CHANGES WHAT AN OPEN PAGE SHOULD SHOW (owner 2026-09-28:
 * "they do not need to resign in. it should auto refresh"). An INVITATION
 * changes the Events page too: its Incoming requests section appears without a
 * reload. When the count goes UP the bell asks whether one of these arrived,
 * and refreshes the server render if so — no reload, nothing typed is lost.
 */
/*
 * 🖼⏱ …and so does a coordinator's Mood Board change (owner 2026-10-30, "THE OWNERS HAVE 24 HOURS TO UNDO"): the notice
 * is written by the database itself (the event_inspiration_assets trigger, 20271299051148), and the Undo it promises
 * lives on Home's Today list (`MoodBoardAsksDoorway`). An owner already on Home sees that line appear at once.
 */
/*
 * 📍 …and so does a host changing a booked supplier's Where (owner 2026-11-01, "SUPPLIERS PICK THEIR CHAPTERS"): the
 * notice is written by the database itself (`set_supplier_where`, 20271300598766), and a supplier already on that
 * client's page sees the chapters they are now on without a reload.
 */
/*
 * 🔗 …and so does a couple's answer to a supplier who joined from their link (audit G3): the Today "Waiting for … to
 * let you in" line goes, and the client appears.
 */
const PAGE_CHANGING_TYPES: readonly NotificationType[] = ['cohost_added', 'event_invitation', 'mood_board_changed', 'supplier_where_changed', 'claim_access_answered'];

type Props = {
  userId: string;
  initialUnread: number;
  /** The pop-over's "View all" — the couple's, the supplier's or the console's notifications page. */
  href: string;
  ariaBaseLabel: string;
  ariaUnreadSuffix: string;
  /** DEV LABS ONLY (`/dev/notifications-lab`, no sign-in): the rows the pop-over draws instead of reading them. */
  labRows?: NotificationRow[];
  /** DEV LABS ONLY: the rows' events, instead of reading them. */
  labEvents?: ReadonlyMap<string, EventPlaceFact>;
  /**
   * 📍 Who is reading — the account menu's picture and shops (`placeWhoFromSwitcher(switcherData)`), so each row can
   * name its PLACE (owner 2026-11-13). Absent → shop rows say "Place didn't load"; your-account rows draw an initial-less
   * circle.
   */
  who?: PlaceWho | null;
};

/** The rows' events, by id. null = refused, and those rows say "Place didn't load". */
async function fetchPlaces(rows: readonly NotificationRow[]): Promise<Map<string, EventPlaceFact> | null> {
  const ids = [...new Set(rows.map((r) => r.event_id).filter(Boolean))];
  if (ids.length === 0) return new Map();
  try {
    const res = await fetch(`/api/notifications/places?ids=${ids.join(',')}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const { places } = (await res.json()) as { places: EventPlaceFact[] | null };
    return places && new Map(places.map((e) => [e.event_id, e]));
  } catch {
    return null;
  }
}

export function UnreadBellBadge({
  userId,
  initialUnread,
  href,
  ariaBaseLabel,
  ariaUnreadSuffix,
  labRows,
  labEvents,
  who = null,
}: Props) {
  const [unread, setUnread] = useState(initialUnread);
  const router = useRouter();
  const shown = useRef(initialUnread);
  shown.current = unread;

  // A fresh server render wins: "Mark all read" revalidates the layout, which
  // re-renders this with the new count — what the old realtime UPDATE handler did.
  useEffect(() => {
    setUnread(initialUnread);
  }, [initialUnread]);

  useEffect(() => {
    // The poll is loaded once the bell is on screen (`lib/unread-polls.ts`) — nothing in it is needed for the first
    // paint, and the bell is in the first load of every signed-in page.
    let stop: (() => void) | null = null;
    let gone = false;
    // Both chunks are asked for at once; the poll starts when both are in.
    const client = import('@/lib/supabase/client');
    void import('@/lib/unread-polls').then(({ pollBell }) =>
      client.then(({ createClient }) => {
        if (gone) return;
        stop = pollBell({
          supabase: createClient(),
          userId,
          shown: () => shown.current,
          onValue: setUnread,
          refreshOn: PAGE_CHANGING_TYPES,
          onArrival: () => {
            // one-render: keep (realtime) — a poll saw a notification arrive (made a host / invited / a Mood Board change to undo); nothing was pressed here.
            router.refresh();
          },
        });
      }),
    );
    return () => {
      gone = true;
      stop?.();
    };
  }, [userId, router]);

  // ── the pop-over ──
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  /** undefined = not read yet · null = could not read · rows = the latest eight. */
  const [rows, setRows] = useState<NotificationRow[] | null | undefined>(undefined);
  /** The rows' events (one batch read). null = that read failed → those rows say "Place didn't load". */
  const [events, setEvents] = useState<ReadonlyMap<string, EventPlaceFact> | null>(null);
  const [here, setHere] = useState('/');
  const panelRef = useRef<HTMLDivElement | null>(null);
  const pathname = usePathname();

  useEffect(() => setMounted(true), []);

  // 🔔 This page has a bell: its notices' "N more" opens it.
  useEffect(() => bellMounted(), []);
  const waiting = useNoticesWaiting();
  const trayAsked = useTrayRequest();
  useEffect(() => {
    if (!trayAsked) return;
    setOpen(true);
    openTray(false);
  }, [trayAsked]);

  function close() {
    setOpen(false);
  }

  useModalA11y({ open, onClose: close, containerRef: panelRef });

  // A row that lands somewhere else closes the pop-over when the page changes under it.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setHere(`${window.location.pathname}${window.location.search}`);
    if (labRows) {
      setEvents(labEvents ?? null);
      setRows(labRows);
      return;
    }
    /*
      The latest eight, read in the browser through the page's own `fetchOwnNotifications` (RLS: your own rows) — the
      same client the count poll reads with, and no server action. It throws on a refused read; that is `null` here,
      so a failure is said, never drawn as "You're all caught up".
    */
    void (async () => {
      try {
        const [{ fetchOwnNotifications }, { createClient }] = await Promise.all([
          import('@/lib/notifications'),
          import('@/lib/supabase/client'),
        ]);
        const supabase = createClient();
        const r = await fetchOwnNotifications(supabase, userId, 8);
        // 📍 Their places in ONE batch beside the rows — never a read per row. Drawn together, so a row never
        // flashes "Place didn't load" before its event arrives.
        // Asked of the server (`/api/notifications/places`): an invited row's event is read there.
        const ev = await fetchPlaces(r);
        if (live) {
          setEvents(ev);
          setRows(r);
        }
      } catch {
        if (live) setRows(null);
      }
    })();
    return () => {
      live = false;
    };
  }, [open, labRows, labEvents, userId]);

  function markedRead(id: string) {
    const at = new Date().toISOString();
    setRows((rs) => rs?.map((r) => (r.notification_id === id && !r.read_at ? { ...r, read_at: at } : r)) ?? rs);
    setUnread((u) => Math.max(0, u - 1));
  }

  function markedAllRead() {
    const at = new Date().toISOString();
    setRows((rs) => rs?.map((r) => (r.read_at ? r : { ...r, read_at: at })) ?? rs);
    setUnread(0);
  }

  const label =
    (unread > 0 ? `${ariaBaseLabel} · ${unread} ${ariaUnreadSuffix}` : ariaBaseLabel) +
    (waiting > 0 ? ` · ${waiting} waiting on this page` : '');
  const places: NotificationPlaceFacts = { events, who };
  // The badge's count covers notices older than the eight drawn, so either one keeps "Mark all read" on show.
  const rowsUnread = rows ? Math.max(unread, rows.filter((r) => !r.read_at).length) : 0;

  function renderPanel() {
    return (
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Notifications"
        data-notifications-popover=""
        className={[
          'focus:outline-none',
          // Phone: the house bottom sheet (account-switcher.tsx renderPanel(), the same classes).
          'fixed inset-x-0 bottom-0 z-[52] flex max-h-[90vh] pl-[var(--sn-safe-l)] pr-[var(--sn-safe-r)] flex-col overflow-hidden rounded-t-2xl border-t border-ink/10 sn-sheet pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl',
          // Desktop: the account menu's card, under the bar. The underscores in the calc() are load-bearing — see
          // account-switcher.tsx (without them the panel lands 2,213px down the page).
          'lg:inset-x-auto lg:bottom-auto lg:right-[max(0.75rem,var(--sn-safe-r))] lg:pl-0 lg:pr-0 lg:top-[calc(var(--fd-bar,56px)_+_8px)] lg:w-80 lg:max-h-[min(80vh,34rem)] lg:rounded-2xl lg:border lg:border-ink/10 lg:pb-0', // no-card-ok: the pop-over's own surface, copied from the account menu
        ].join(' ')}
        style={{ animation: 'sn-bell-in var(--sn-m-move) var(--sn-m-settle)' }}
      >
        <style>{`
          .sn-sheet{background:var(--m-paper-2)}
          html.dark .sn-sheet{background:rgb(var(--color-cream))}
          @keyframes sn-bell-in {
            from { transform: translateY(100%); }
            to   { transform: translateY(0); }
          }
          @media (min-width: 1024px) {
            @keyframes sn-bell-in {
              from { transform: translateY(-8px); opacity: 0; }
              to   { transform: translateY(0); opacity: 1; }
            }
          }
        `}</style>

        {/* Drag handle (phone only) */}
        <div aria-hidden className="mx-auto mb-1.5 mt-2 h-1 w-10 shrink-0 rounded-full bg-[var(--m-line)] lg:hidden" />

        <NotificationsHead unreadCount={rowsUnread} returnTo={here} level="popover" onMarkAll={markedAllRead} />

        <div className="min-h-0 flex-1 overflow-y-auto pb-1" aria-busy={rows === undefined || undefined}>
          <NoticesWaiting />
          {rows === undefined ? (
            <div className="mx-3 mt-8 h-[186px] rounded-tile bg-[var(--m-paper)] opacity-60" data-notifications-loading="" />
          ) : rows === null ? (
            <div className="px-5 pb-6 pt-7 text-center" data-notifications-failed="">
              <p className="text-[15px] font-semibold text-ink">These did not load</p>
              <p className="mt-1 text-[13px] text-[var(--m-slate-2)]">View all to try again.</p>
            </div>
          ) : (
            <NotificationsList
              items={rows}
              places={places}
              returnTo={here}
              onRead={markedRead}
              inset="popover"
              emptyState={{ title: 'You\u2019re all caught up', body: 'New notices land here.' }}
            />
          )}
        </div>

        <div className="mt-2 flex-none border-t border-[var(--m-line)]">
          <Link
            href={href}
            onClick={close}
            className="flex min-h-12 items-center justify-center gap-1 text-sm font-semibold text-[var(--m-nav-active)]"
            data-notifications-view-all=""
          >
            View all
            <ChevronRight aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* `fd-round`: the shared bar draws it as a 44px circle below 768 (front-door.css). */}
      <button
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        data-notification-bell=""
        className="fd-round sn-hit-2d relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-ink/15 bg-cream text-ink/70 hover:border-terracotta/40 hover:text-terracotta-700"
      >
        <Bell className="h-4 w-4" strokeWidth={1.75} />
        {unread > 0 ? (
          <span
            aria-hidden
            className="absolute -right-1 -top-1 inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-terracotta-700 px-1 font-mono text-[9px] font-semibold text-cream"
          >
            {unread > 9 ? '9+' : unread}
          </span>
        ) : waiting > 0 ? (
          <span aria-hidden data-notice-dot="" className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-terracotta-700" />
        ) : null}
      </button>

      {open && mounted && typeof document !== 'undefined'
        ? createPortal(
            <>
              <OverlayBackdrop onClose={close} label="Close notifications" className="z-[51]" />
              {renderPanel()}
            </>,
            document.body,
          )
        : null}
    </>
  );
}
