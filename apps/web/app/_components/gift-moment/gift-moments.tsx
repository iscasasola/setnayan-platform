'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { whenItLoads } from '@/lib/when-it-loads';
import { usePageArrived } from '@/lib/page-arrival';
import { useAnyModalOpen } from '@/lib/use-modal-a11y';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { Notice } from '@/app/_components/notices/notices';
import { NOTICE_ACTION } from '@/app/_components/notices/notice-styles';
import { loadCloses, saveClose } from '@/lib/notice-memory';
import {
  CLAIM_WORDS,
  giftMomentSeenKey,
  giftWaitingNoticeKey,
  momentsToPlay,
  momentsWaiting,
  queueCounter,
} from '@/lib/gift-moment-queue';
import type { GiftMomentView } from '@/lib/gift-moment';
import { stageFor } from './gift-moment-rules';
import { markLeaving } from '@/lib/use-back-closes';

/**
 * 🎁 THE GIFT MOMENTS ON A PAGE — what plays by itself, and what waits (owner 2026-11-14; drawing
 * QSMD9BaefarMRNQAnMFiND §6 "Claiming it later").
 *
 *   · Asks `url` (GET /api/unwrap?event=… on a couple's Home, ?shop=1 on supplier Today) AFTER the page has
 *     drawn — the page's own reads never grow, and a failed read draws nothing (never "no gifts").
 *   · PLAYS BY ITSELF only what THIS ACCOUNT has never seen (each host once — remembered by the one notice memory,
 *     so it follows them to a new phone), oldest first; two shops' gifts play back to back, "1 of 2", never merged.
 *   · WAITS: every unclaimed gift is ONE notice line — "🎁 A gift from <giver> is waiting · Open" — at the page's top
 *     (the `earned` slot on Today, the event pages' top on Home) and in the bell, with NO close word: nothing closes
 *     it but claiming. Open brings the popup back (open, if it was opened before; wrapped, if not).
 *   · The popup itself (`gift-moment.tsx`, through `gift-moment-shown.tsx`, which adds the gift's reward ticket) is
 *     loaded only when one is about to show. This page hands it the badge background (`stageFor`: Verified's navy, a
 *     tier's gold, none for a supplier's gift) and the drop-in (`arrive`: a badge's gift arrives after its award, as
 *     drawn in gift-box_APPROVED — never for one re-opened from its waiting line, which was already open).
 */
const GiftMoment = dynamic(() => whenItLoads(() => import('./gift-moment-shown').then((m) => m.default)), { ssr: false });

const openedKey = (v: Pick<GiftMomentView, 'key'>) => `gift-moment-opened:${v.key}`;

type Showing = { view: GiftMomentView; counter: string | null; startOpen: boolean; fromQueue: boolean };

export function GiftMoments({ url }: { url: string }) {
  const router = useRouter();
  const [views, setViews] = useState<GiftMomentView[] | null>(null);
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const [queue, setQueue] = useState<GiftMomentView[]>([]);
  const [queueIndex, setQueueIndex] = useState(0);
  const [queueTotal, setQueueTotal] = useState(0);
  const [showing, setShowing] = useState<Showing | null>(null);
  // A moment that plays by itself waits for the page to have ARRIVED (lib/page-arrival.ts) — never over its entrance.
  const arrived = usePageArrived();
  // …and for the person to be done with whatever they have open: a gift never drops over a sheet they are using.
  const busy = useAnyModalOpen();

  // 1 · the gifts, after the page has drawn.
  useEffect(() => {
    let live = true;
    fetch(url, { credentials: 'same-origin', headers: { accept: 'application/json' } })
      .then((r) => (r.ok ? (r.json() as Promise<{ moments?: GiftMomentView[] }>) : null))
      .then((j) => {
        if (live && j && Array.isArray(j.moments)) setViews(j.moments);
      })
      // A failed read is not "no gifts": nothing is drawn, the next visit asks again.
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [url]);

  // 2 · what this account has already seen / opened (the one notice memory) → the ones that play by themselves.
  //     Worked out ONCE per read: marking one seen while it plays must not reshuffle the queue under it.
  useEffect(() => {
    if (!views || views.length === 0) return;
    let live = true;
    const keys = views.flatMap((v) => [giftMomentSeenKey(v), openedKey(v)]);
    loadCloses(keys)
      .then((found) => {
        if (!live) return;
        setOpened(new Set(views.filter((v) => found.has(openedKey(v))).map((v) => v.key)));
        const play = momentsToPlay(views, (v) => found.has(giftMomentSeenKey(v)));
        setQueue(play);
        setQueueTotal(play.length);
        setQueueIndex(0);
      })
      // Unread memory: play nothing by itself (a moment is never forced twice); the waiting lines still draw.
      .catch(() => undefined);
    return () => {
      live = false;
    };
    // Once per read of the gifts — a claim updating one view must not replay the queue.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [views === null, url]);

  const markSeen = useCallback((v: GiftMomentView) => {
    void saveClose(giftMomentSeenKey(v), null);
  }, []);

  // Show the next in the queue when nothing is up.
  useEffect(() => {
    if (!arrived || busy || showing || queueIndex >= queue.length) return;
    const v = queue[queueIndex]!;
    setShowing({ view: v, counter: queueCounter(queueIndex, queueTotal), startOpen: opened.has(v.key), fromQueue: true });
  }, [arrived, busy, showing, queue, queueIndex, queueTotal, opened]);

  const later = useCallback(() => {
    setShowing((cur) => {
      if (cur?.fromQueue) setQueueIndex((i) => i + 1);
      return null;
    });
  }, []);

  const openFromLine = useCallback(
    (v: GiftMomentView) => {
      // Open from the line stops the self-playing queue: one thing at a time.
      setQueue([]);
      setShowing({ view: v, counter: null, startOpen: opened.has(v.key), fromQueue: false });
    },
    [opened],
  );

  const waiting = useMemo(() => (views ? momentsWaiting(views) : []), [views]);

  return (
    <>
      {waiting.map((v) => (
        <Notice
          key={v.key}
          kind="live"
          tone="info"
          closable={false}
          bell
          noticeKey={giftWaitingNoticeKey(v)}
          mark={
            <span aria-hidden className="inline-flex h-5 w-5 shrink-0 items-center justify-center text-[15px]">
              🎁
            </span>
          }
          title={v.waitingLine}
          actions={
            <button type="button" className={NOTICE_ACTION} onClick={() => openFromLine(v)} data-gift-waiting-open={v.key}>
              {CLAIM_WORDS.open}
            </button>
          }
        />
      ))}
      {showing ? (
        <GiftMoment
          key={showing.view.key}
          view={showing.view}
          counter={showing.counter}
          startOpen={showing.startOpen}
          stage={stageFor(showing.view)}
          arrive={showing.view.source === 'badge_reward' && !showing.startOpen}
          // Seen = DRAWN, not queued: its code is still loading when it is queued, and a person who left the page in
          // that moment never saw it — yet it was remembered as seen and never opened by itself again.
          onShown={() => markSeen(showing.view)}
          onOpened={() => {
            const v = showing.view;
            setOpened((prev) => new Set([...prev, v.key]));
            void saveClose(openedKey(v), null);
          }}
          onClaimed={(choiceId) => {
            const v = showing.view;
            const at = new Date().toISOString();
            // The waiting line goes at once; the page catches up on its next read.
            setViews((prev) => (prev ? prev.map((x) => (x.key === v.key ? { ...x, claimedAt: x.claimedAt ?? at } : x)) : prev));
            // A badge or seal reward is claimed by itself when it shows (owner 15 Nov): the moment plays on, and a tap
            // closes it as usual — nothing navigates, and the next gift still follows.
            if (choiceId === 'auto') return;
            setQueue([]);
            setShowing(null);
            // Leaving for the redeem page: the moment drops its Back entry instead of stepping back over the push.
            markLeaving();
            router.push(v.redeemHref);
          }}
          onLater={later}
        />
      ) : null}
    </>
  );
}
