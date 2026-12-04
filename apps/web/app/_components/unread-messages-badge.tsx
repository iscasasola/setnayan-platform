'use client';

// Unread-message badge for the Messages icon (MessageSquare) in the couple's
// event bar and the supplier's bar. Shipped icon-only in PR #837; this adds the
// count.
//
// Mirrors UnreadBellBadge: starts from a server-rendered count (accurate first
// paint, no client roundtrip), then RE-ASKS the count on a slow timer while the
// tab is in view, and at once when the person comes back to the tab
// (`pollEnvelope` → `startCountPoll`, lib/unread-polls.ts · lib/tab-return.ts).
//
// 🔌 NO SOCKET (2026-10-21, live connections only where live). It used to
// subscribe to EVERY `chat_messages` INSERT the user could see, over Supabase
// Realtime, from every plain page of two whole trees — a websocket held open
// all day in every tab, to move a badge. The conversation itself stays live:
// an open thread streams its messages (`ChatMessageStream`).
// ⚡ AMENDED 2026-10-29 (owner, "chat arrives instantly"): behind the kill
// switch NEXT_PUBLIC_CHAT_LIVE_ENABLED (default OFF) the envelope may follow
// ONE private broadcast channel per signed-in person — `user:<uid>`, joined
// only while the tab is in view, no postgres_changes — so a reply moves the
// badge in about a second. This file still opens nothing itself.
//
// 🧯 A burst of messages used to fire one count RPC per message (then one per
// burst — `settleBurst`). A timer asks at most once per minute, whatever lands.
//
// 🔒 A FAILED READ CHANGES NOTHING. `readUnreadMessageThreads` answers `null`
// when it could not read (and when the read-marker function is missing), and
// the poll never hands `null` on — the drawn count stands; never a false 0.

import { useEffect, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import Link from 'next/link';
// ⚡ The browser client (`@/lib/supabase/client` → supabase-js + its auth client, ~43KB gzipped) is
// import()ed where it is first used, never statically: this file is in the first load of every signed-in page, and
// a static import was one of the three edges that put the whole client in the Maker's first load
// (`scripts/check-maker-js-budget.mjs`, 2026-11-04). Nothing it draws waits on it.

type Props = {
  userId: string;
  initialUnread: number;
  href: string;
  /** 🔦 A spotlight tour's anchor token (`data-tour`) — the supplier's Today tour lights the envelope. */
  tour?: string;
  /**
   * ✉ Draw the number (default). `false` = the plain door, no number and no poll: the supplier's bar (five tabs, owner
   * 1 Dec 2026 — "the Clients cell keeps the only unread count"), so one count is never shown twice.
   */
  count?: boolean;
};

export function UnreadMessagesBadge({ userId, initialUnread, href, tour, count = true }: Props) {
  const [unread, setUnread] = useState(initialUnread);

  // A fresh server render (a revalidated layout, a router.refresh) wins.
  useEffect(() => {
    setUnread(initialUnread);
  }, [initialUnread]);

  useEffect(() => {
    if (!count) return;
    // The poll is loaded once the envelope is on screen (`lib/unread-polls.ts`) — off the first load of every page.
    let stop: (() => void) | null = null;
    let gone = false;
    // Both chunks are asked for at once; the poll starts when both are in.
    const client = import('@/lib/supabase/client');
    // ⚡ `followEnvelope` (owner 2026-10-29, "chat arrives instantly"): with NEXT_PUBLIC_CHAT_LIVE_ENABLED off it IS
    // `pollEnvelope`; on, it follows the person's one private live channel and polls only while that is not live.
    void import('@/lib/unread-polls').then(({ followEnvelope }) =>
      client.then(({ createClient }) => {
        if (!gone) stop = followEnvelope({ supabase: createClient(), userId, onValue: setUnread });
      }),
    );
    return () => {
      gone = true;
      stop?.();
    };
  }, [userId, count]);

  const shown = count ? unread : 0;
  const label = shown > 0 ? `Messages · ${shown} unread messages` : 'Messages';

  return (
    /* `fd-round`: the shared bar draws it as a 44px circle below 768 (front-door.css). */
    <Link
      data-tour={tour}
      href={href}
      aria-label={label}
      className="fd-round sn-hit-2d relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-ink/15 bg-cream text-ink/70 hover:border-terracotta/40 hover:text-terracotta-700"
    >
      <MessageSquare className="h-4 w-4" strokeWidth={1.75} />
      {shown > 0 ? (
        <span
          aria-hidden
          className="absolute -right-1 -top-1 inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-terracotta-700 px-1 font-mono text-[9px] font-semibold text-cream"
        >
          {shown > 9 ? '9+' : shown}
        </span>
      ) : null}
    </Link>
  );
}
