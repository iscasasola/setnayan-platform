'use client';

import { useState, useTransition } from 'react';
import { Check, ChevronDown, Plus, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import type { PoolTile } from '@/lib/papic-pool-gallery';
import { groupIntoChapters, type ChapterContext } from '@/lib/papic-chapters';

/**
 * Shared Pool Gallery grid — the client half of /papic/pool.
 *
 * Tiles come presigned from the server (web-copy derivatives only). Photos get
 * the "I'm in this" toggle (self-link is PHOTOS-ONLY in V1); clips render as
 * playable <video> tiles with no link affordance. Load-more is keyset via the
 * /api/papic/guest-pool cursor. All writes go through the cookie-validated
 * pool-link/unlink routes — no ids beyond the capture's own UUID leave here.
 */

type LinkState = 'idle' | 'busy';

export function PoolGrid({
  initialTiles,
  initialCursor,
  initialUnreadable = false,
  clipLook = 'none',
  chapters,
}: {
  initialTiles: PoolTile[];
  initialCursor: string | null;
  /** The first page's read was REFUSED — not the same as an empty pool (S41b). */
  initialUnreadable?: boolean;
  /**
   * 🎞 One roll (owner 2026-12-05, choice 6): a clip plays under the event look's colour (`cssPreviewFilter`) —
   * colour and contrast only; grain, relight and trails wait for a video pipeline. Photos already carry the look.
   */
  clipLook?: string;
  /**
   * How to chapter the feed — a countdown to the day, or the days of a trip.
   * Resolved on the server from the event itself.
   */
  chapters: ChapterContext;
}) {
  const [tiles, setTiles] = useState<PoolTile[]>(initialTiles);
  const [cursor, setCursor] = useState<string | null>(initialCursor);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isLoadingMore, startLoadMore] = useTransition();

  async function toggleLink(tile: PoolTile) {
    if (busyId) return;
    setBusyId(tile.id);
    setNotice(null);
    try {
      const res = await fetch(
        tile.linked ? '/api/papic/guest-pool-unlink' : '/api/papic/guest-pool-link',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sourceTable: tile.sourceTable, sourceId: tile.id }),
        },
      );
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; error?: string; already?: boolean; removed?: boolean }
        | null;
      if (data?.ok && tile.linked && data.removed === false) {
        // Unlink removed nothing: the live tag isn't the guest's own manual
        // pick (a crew QR / face tag). It stays in their gallery — say so
        // honestly instead of flipping the tile to a lie.
        setNotice('This photo was tagged for you by the crew, so it stays in your Memories.');
      } else if (data?.ok) {
        setTiles((prev) =>
          prev.map((t) => (t.id === tile.id ? { ...t, linked: !tile.linked } : t)),
        );
      } else if (data?.error === 'cap_reached') {
        setNotice('This photo already has the maximum number of people tagged.');
      } else if (data?.error === 'removed_by_host') {
        setNotice('The host removed this tag, so it can’t be re-added.');
      } else if (data?.error === 'pool_closed') {
        setNotice('The host has closed the shared Memories.');
      } else {
        setNotice('That didn’t save — try again in a moment.');
      }
    } catch {
      setNotice('That didn’t save — try again in a moment.');
    } finally {
      setBusyId(null);
    }
  }

  function loadMore() {
    if (!cursor) return;
    startLoadMore(async () => {
      try {
        const res = await fetch(
          `/api/papic/guest-pool?before=${encodeURIComponent(cursor)}`,
          { cache: 'no-store' },
        );
        const data = (await res.json().catch(() => null)) as
          | { ok?: boolean; error?: string; tiles?: PoolTile[]; nextCursor?: string | null }
          | null;
        if (data?.ok && Array.isArray(data.tiles)) {
          setTiles((prev) => {
            const seen = new Set(prev.map((t) => t.id));
            return [...prev, ...data.tiles!.filter((t) => !seen.has(t.id))];
          });
          setCursor(data.nextCursor ?? null);
        } else if (data?.error === 'unavailable') {
          // The shared photos were switched off: a real end, said in words (🔌 A4-80 — never a silent vanish).
          setCursor(null);
          setNotice('The shared photos are closed now.');
        } else if (data?.error === 'no_session') {
          setCursor(null);
          setNotice('Open your invitation link again to see more photos.');
        } else {
          // 🔌 A4-80: a refused read or a broken answer is not the end of the gallery — keep the cursor and the
          // button, and say so (S41b).
          setNotice('We couldn’t load more photos just now. Tap to try again.');
        }
      } catch {
        // Leave the cursor so the guest can retry on venue WiFi — and say why nothing came (A4-80).
        setNotice('We couldn’t load more photos just now. Tap to try again.');
      }
    });
  }

  if (tiles.length === 0 && initialUnreadable) {
    return (
      <p className="mt-8 rounded-xl border border-terracotta/30 bg-terracotta/5 p-6 text-center text-sm text-terracotta-700">
        We couldn&rsquo;t load Memories just now. Nothing is lost — refresh the page
        to try again.
      </p>
    );
  }

  if (tiles.length === 0) {
    return (
      <p className="mt-8 rounded-xl border border-ink/10 bg-surface p-6 text-center text-sm text-ink/60">
        No photos yet — Memories fill up as the crew and guests start
        shooting. Check back soon!
      </p>
    );
  }

  return (
    <div className="mt-6">
      {notice ? (
        <p role="status" className="mb-3 rounded-lg bg-ink/5 px-3 py-2 text-xs text-ink/70">
          {notice}
        </p>
      ) : null}
      {groupIntoChapters(tiles, (t) => t.capturedAt, chapters).map((chapter) => (
        <section key={chapter.key} className="mb-6 last:mb-0">
          {/* One heading per chapter that actually has photos — a couple who shot
              on four days sees four headings, not thirty empty ones. */}
          <h2 className="sn-eye mb-2 text-ink/55">{chapter.label}</h2>
          {/* A4-81 (drawing § 06): on a wide screen the grid uses the width — 6 across. */}
          <ul className="grid grid-cols-3 gap-2 lg:grid-cols-6">
        {chapter.items.map((tile) => {
          const busy = busyId === tile.id;
          const state: LinkState = busy ? 'busy' : 'idle';
          return (
            <li key={tile.id} className="relative aspect-square overflow-hidden rounded-lg bg-ink/5">
              {tile.mediaType === 'clip' && tile.clipUrl ? (
                // Web-copy clip playback; the poster (when present) is the tile.
                <video
                  src={tile.clipUrl}
                  poster={tile.thumbUrl || undefined}
                  controls
                  playsInline
                  preload="metadata"
                  className="h-full w-full object-cover"
                  style={clipLook !== 'none' ? { filter: clipLook } : undefined}
                  data-papic-clip-look=""
                />
              ) : (
                // Presigned URL — raw <img> (the optimizer would cache the expiry).
                // eslint-disable-next-line @next/next/no-img-element
                <img src={tile.thumbUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
              )}
              {tile.mediaType === 'photo' ? (
                <button
                  type="button"
                  onClick={() => toggleLink(tile)}
                  disabled={state === 'busy'}
                  aria-pressed={tile.linked}
                  className={`absolute inset-x-1 bottom-1 inline-flex items-center justify-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium backdrop-blur transition ${
                    tile.linked
                      ? 'bg-mulberry/90 text-cream hover:bg-mulberry'
                      : 'bg-cream/85 text-ink/80 hover:bg-cream'
                  } disabled:opacity-60`}
                >
                  {/* No spinner: the chip says the step it is on (house pending word). */}
                  {state === 'busy' ? (
                    tile.linked ? 'Removing…' : 'Adding…'
                  ) : tile.linked ? (
                    <>
                      <Check aria-hidden className="h-3 w-3" strokeWidth={2.5} />
                      In your Memories
                      <X aria-hidden className="ml-0.5 h-3 w-3 opacity-70" strokeWidth={2} />
                    </>
                  ) : (
                    <>
                      <Plus aria-hidden className="h-3 w-3" strokeWidth={2.5} />
                      I&rsquo;m in this
                    </>
                  )}
                </button>
              ) : null}
            </li>
          );
        })}
          </ul>
        </section>
      ))}
      {cursor ? (
        <ActionButton
          tone="neutral"
          icon={ChevronDown}
          label="Load more"
          busy={isLoadingMore ? 'Loading more…' : null}
          onClick={loadMore}
          className="mt-4 w-full"
        />
      ) : null}
    </div>
  );
}
