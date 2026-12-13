'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Megaphone } from 'lucide-react';
import { InlineNotice } from '@/app/_components/notices/inline-notice';
import { jittered } from '@/lib/live-day-timing';
import { announcementFromOf, announcementLabel, type AnnouncementFrom } from '@/lib/coordinator-broadcasts';
import { AnnouncementLine, AnnouncementNotice } from './announcement-styles';

/**
 * DayOfAnnouncement — what the coordinator says, where the guests are.
 *
 * ── WHY IT EXISTS ───────────────────────────────────────────────────────────
 * The composer shipped months ago and the privacy control for it is ACTIVE in
 * production, but nothing on the guest site ever read what it wrote. A
 * coordinator could type "phones down, the ceremony is starting" and it would
 * appear only on the couple's own dashboard — i.e. to the two people least
 * able to act on it while walking down an aisle.
 *
 * ── WHY IT LOOKS LIKE THIS ──────────────────────────────────────────────────
 * Loud enough to be seen by someone glancing at a phone in a dim reception,
 * quiet enough not to shout over the couple's own page. It sits at the top of
 * the guest's view.
 *
 * TWO LOOKS, ONE CARD (owner 2026-09-28: *"an announcement shows to guests as
 * soon as it is sent"*). `stage='live'` is the day-of look above — terracotta,
 * "From the coordinator" / "From the hosts" (who sent it, `announcementLabel`). `stage='before'` is the same card in the calm
 * Invitation-stage register — ink-toned, labelled "Announcement" — because a
 * week out the words are "the ceremony moved to 3pm", not "phones down", and
 * they sit over the couple's invitation rather than over a seat card. Same
 * structure, same rules (not dismissible, text only, one message); only the
 * colour and the eyebrow change. The layout decides the stage.
 *
 * It is deliberately NOT dismissible. An announcement is not a notification —
 * "phones down" that a guest can swipe away is worse than none, because the
 * coordinator has no way to know it was dismissed. It disappears on its own
 * once the event is over, or when a newer one replaces it.
 *
 * ── WHAT IT IS NOT ──────────────────────────────────────────────────────────
 * Not a feed and not a conversation. One message, the latest. Anything
 * two-way belongs in the coordinator's own surfaces, not on a wedding page a
 * guest opened to find their table.
 *
 * ── HOW IT ARRIVES NOW: ONE SMALL ASK, NO LIVE CONNECTION (EV1, 2026-10-28) ─
 * Owner, 2026-10-28 (DECISION_LOG "NO EVENT HUB MAY CRASH"): *guests never hold
 * a live connection* — and *"Our priority is not crash any event hub most
 * specially during their event"*. It used to be read by the layout at render
 * (so every guest page rendered per request), kept fresh by a Supabase
 * Realtime channel PER GUEST (Realtime was >10× all other database time in the
 * 2026-10-18 audit) and a 45 s server-action pull. Now the card asks ONE small
 * route, `GET /{slug}/announcement` (route.ts beside the page — guests of this
 * event only, one remembered answer per event):
 *   · the moment the page opens, and the moment a pocketed phone is looked at;
 *   · every ~30 s (± 20 %, so the venue's phones drift apart) while it is
 *     looked at — a hidden tab asks nothing;
 *   · after a failed ask, a little later each time (to 5 minutes), so a venue
 *     whose Wi-Fi is down is not hammered the moment it comes back.
 * Only ever REPLACED with something real: a failed ask never blanks a standing
 * "phones down" off a guest's screen — an empty answer and a broken one are not
 * the same thing, and this one is safety-adjacent.
 */
export const ANNOUNCEMENT_POLL_MS = 30_000;
const ANNOUNCEMENT_BACKOFF_MAX_MS = 5 * 60_000;

export function DayOfAnnouncement({
  slug,
  body = null,
  from: fromIn = null,
  stage = 'live',
  sceneStyle = null,
  look = null,
}: {
  /** The event's address — the card asks `/{slug}/announcement`. Absent → it draws `body` and asks nothing (a lab). */
  slug?: string;
  /** Words already in hand (a lab, a test). The layout passes none: it reads no viewer, so it cannot know them. */
  body?: string | null;
  /** Who sent `body` (a lab, a test) — the answer's own `from` replaces it (walk M1). */
  from?: AnnouncementFrom | null;
  /** 'live' = the day-of look (default); 'before' = the calm Invitation-stage look. The layout resolves it. */
  stage?: 'before' | 'live';
  /** 🎨 `banner` (the default) · `notice` · `line` — `announcement-styles.tsx`. Same words, same tones. */
  sceneStyle?: string | null;
  /** 🧱 The block's own look (`AnnouncementLook`), drawn right before the card — only when there is a card. */
  look?: ReactNode;
}) {
  // ONE piece of state — the current announcement: its words and who sent them (walk M1), replaced together.
  const [said, setSaid] = useState<{ text: string | null; from: AnnouncementFrom | null }>({ text: body, from: fromIn });
  const { text, from } = said;

  useEffect(() => {
    if (!slug) return;
    let alive = true;
    let timer: number | null = null;
    let failures = 0;

    const pull = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        // No request cache directive — see lib/live-day-cache.ts `liveEdgeHeaders`.
        const res = await fetch(`/${encodeURIComponent(slug)}/announcement`);
        if (!res.ok) throw new Error(String(res.status));
        const answer = (await res.json()) as { body?: string | null; from?: unknown };
        failures = 0;
        if (alive && typeof answer.body === 'string' && answer.body.trim()) setSaid({ text: answer.body, from: announcementFromOf(answer.from) });
      } catch {
        failures += 1; // Venue Wi-Fi — the next ask, a little later, covers it.
      }
    };

    const schedule = () => {
      const wait = Math.min(ANNOUNCEMENT_POLL_MS * 2 ** failures, ANNOUNCEMENT_BACKOFF_MAX_MS);
      timer = window.setTimeout(() => {
        timer = null;
        void pull().finally(() => {
          if (alive) schedule();
        });
      }, jittered(wait));
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible') void pull();
    };

    void pull();
    schedule();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [slug]);

  if (!text) return null;
  const card =
    sceneStyle === 'notice' ? (
      <AnnouncementNotice body={text} stage={stage} from={from} />
    ) : sceneStyle === 'line' ? (
      <AnnouncementLine body={text} stage={stage} from={from} />
    ) : (
      <AnnouncementCard body={text} stage={stage} from={from} />
    );
  /* On the day it is sticky so it follows the reader down a long page — the guest who needs "phones down" is the one
     already scrolled into their seat card. Before the day it sits at the top, in flow. */
  /* 📱 It is the FIRST row of the page when it shows (mounted by the layout above every page), so it clears the
     iPhone's clock and Dynamic Island itself — padding by the top inset, in flow and pinned alike (owner 2026-10-30,
     "event hub's first row in conflict with the iphone's signals row"). `data-safe-x`: the side insets (globals.css).
     🔒 app/[slug]/_lib/the-hub-clears-the-island.test.ts. */
  return (
    <div data-safe-x="" className={`pt-[env(safe-area-inset-top,0px)] ${stage === 'live' ? 'sticky top-0 z-50' : ''}`}>
      {look}
      {card}
    </div>
  );
}

/**
 * 🔔 Inventory #38 — the default ("banner") look is a LIVE notice in the one notice system (owner approved 14 Nov 2026):
 * the coordinator's own words in full, and it can't be hidden — it affects everyone at the event. The Maker's other two
 * looks (`notice`, `line`) are the Event Hub's own designs and stay in announcement-styles.tsx.
 */
function AnnouncementCard({ body, stage, from }: { body: string; stage: 'before' | 'live'; from: AnnouncementFrom | null }) {
  const live = stage === 'live';
  const said = announcementLabel(stage, from);
  return (
    <aside role="status" aria-live="polite" className="mx-auto mt-4 w-full max-w-3xl px-4">
      <InlineNotice
        kind="live"
        tone={live ? 'warning' : 'info'}
        closable={false}
        noticeKey="coordinator-announcement"
        mark={<Megaphone aria-hidden className="h-4 w-4 shrink-0 text-terracotta-700" strokeWidth={1.75} />}
        title={`${said}: ${body}`}
        // The coordinator's own words, rendered as text. Never markdown, never HTML.
        titleNode={
          <>
            <span className="block font-mono text-xs font-bold uppercase tracking-[0.14em]">{said}</span>
            <span className="mt-1 block whitespace-pre-line text-[15px] leading-snug">{body}</span>
          </>
        }
      />
    </aside>
  );
}
