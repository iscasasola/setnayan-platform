'use client';

import { useState } from 'react';
import { Play } from 'lucide-react';
import { GalleryLightbox } from '@/app/_components/gallery/gallery-lightbox';
import { LightboxSaveButton } from '@/app/_components/gallery/lightbox-save-button';
import type { WallTileState } from '@/lib/guest-wall-unpost';
import { useAsksAgain } from '@/app/_components/gallery/use-asks-again';
import { DeleteMyShot } from './delete-my-shot';
import { freshShotUrl } from './fresh-shot-url';
import { WallControl } from './photos-of-you-gallery';

/**
 * ONE OF "YOUR SHOTS", OPENED IN PLACE (owner 2026-10-24, the sweep after the gift QR: *"there is no way to go back"*).
 *
 * The tile was `<a href="/papic/me/<token>/photo?id=…" target="_blank">` — the full-resolution, metadata-stripped
 * photo ROUTE, served inline. In the app shell and the installed PWA that is a bare picture with no Setnayan around it
 * and nothing to press. Now a tap opens the shared viewer (`GalleryLightbox`) over the page, and its Save fetches THAT
 * SAME route — so the guest still gets the full-resolution, EXIF-stripped file (RA 10173), without leaving the Hub.
 *
 * 📺 AND IT COMES OFF MEMORY LANE HERE (owner 2026-09-02: a guest controls "the photos she SHOT and the photos she is
 * TAGGED in — both"). The action always answered for a shot; only the tagged photos drew its button (guest walk,
 * 24 Dec 2026). `wall` null: a page with no guest session draws no button it could not honour.
 *
 * 🗑 AND IT IS DELETED HERE (owner 25 Dec 2026: "let guests delete photos they sent themselves"). Asked first, then gone
 * for everyone, files and all. The same rule as Memory lane: only where the guest's session is known, and the server
 * decides whose it is (`lib/guest-deletes-own-shot.server.ts`).
 */
export function YourShotTile({
  previewUrl,
  saveUrl,
  id,
  clipUrl = null,
  wall = null,
}: {
  previewUrl: string;
  /** 🎬 A video's own web copy — it plays in the same viewer, and Save saves it. Null: a photo. */
  clipUrl?: string | null;
  saveUrl: string;
  id: string;
  wall?: { eventId: string; sourceTable: 'papic_photos' | 'papic_guest_captures'; state: WallTileState } | null;
}) {
  /** Her answer, held until the server's own copy comes round. */
  const [wallSaid, setWallSaid] = useState<WallTileState | null>(null);
  const [open, setOpen] = useState(false);
  const [gone, setGone] = useState(false);
  // The addresses end after an hour; a picture or video that fails asks for a fresh one, once. Only the pass's own page can.
  const shot = wall ? { id, sourceTable: wall.sourceTable } : null;
  const picture = useAsksAgain(previewUrl, shot && wall ? freshShotUrl(wall.eventId, shot) : null);
  const freshClip = shot && wall ? freshShotUrl(wall.eventId, shot, true) : null;
  const video = useAsksAgain(clipUrl ?? '', freshClip);
  // Deleted: the empty square stays until the page's own list comes round, so nothing jumps under a finger.
  if (gone) return <span data-your-shot-deleted="" role="status" className="flex h-full w-full items-center justify-center p-2 text-center text-xs text-ink/70">Deleted</span>;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-your-shot=""
        data-save-src={saveUrl}
        aria-haspopup="dialog"
        aria-label={clipUrl ? 'Play this video' : 'Open this photo'}
        className="relative block h-full w-full p-0"
      >
        {/* Presigned URL — raw <img> (the optimizer would cache the expiry). */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img {...picture} alt="" loading="lazy" className="h-full w-full object-cover" />
        {clipUrl ? (
          <span aria-hidden className="absolute bottom-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-ink/60 text-page">
            <Play className="h-3 w-3" fill="currentColor" strokeWidth={0} />
          </span>
        ) : null}
      </button>
      {open ? (
        <GalleryLightbox
          src={clipUrl ? video.src : picture.src}
          onBroken={clipUrl ? video.onError : picture.onError}
          posterSrc={clipUrl ? picture.src : null}
          kind={clipUrl ? 'clip' : 'photo'}
          label="Your shot"
          onClose={() => setOpen(false)}
          actions={
            <>
              <LightboxSaveButton url={clipUrl ? (freshClip ?? clipUrl) : saveUrl} filename={clipUrl ? `setnayan-video-${id}.mp4` : `setnayan-photo-${id}.jpg`} />
              {wall ? (
                <WallControl
                  eventId={wall.eventId}
                  sourceTable={wall.sourceTable}
                  sourceId={id}
                  state={wallSaid ?? wall.state}
                  onChanged={setWallSaid}
                />
              ) : null}
              {wall ? (
                <DeleteMyShot
                  eventId={wall.eventId}
                  sourceTable={wall.sourceTable}
                  sourceId={id}
                  video={Boolean(clipUrl)}
                  onDeleted={() => {
                    setOpen(false);
                    setGone(true);
                  }}
                />
              ) : null}
            </>
          }
        />
      ) : null}
    </>
  );
}
