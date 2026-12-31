'use client';

// ============================================================================
// Editorial media studio (iteration 0046, Inc 2) — the recommended vendor adds
// up to 3 photos + 3 five-second clips for the couple's editorial. Photos
// upload directly; clips are trimmed to ≤5s and baked into a forward+reverse
// boomerang IN THE BROWSER (same encoder as the couple's Living Hero), so the
// editorial rule "every clip is a boomerang" holds at ingest. No server video
// pipeline.
// ============================================================================

import { thrownWords } from '@/lib/thrown-words';
import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Film, Info, Trash2, Send } from 'lucide-react';
import {
  bakeBoomerang,
  boomerangSupported,
  EncoderUnsupportedError,
  MAX_CLIP_SECONDS,
} from '@/lib/boomerang-encoder';
import { submitVendorEditorialMedia, deleteVendorEditorialMedia } from '../actions';
import { MAX_PER_TYPE, type SubmitMediaItem } from '@/lib/editorial-vendor-media';
import { ActionButton, EqualRow } from '@/components/action-button';
import { InfoTip } from '@/app/_components/info-tip';
import { PartNote, PartSec } from '@/app/vendor-dashboard/_components/set-two/parts';
import { SupplierThumbRow } from '@/app/vendor-dashboard/_components/supplier-thumb-row';
import { Badge, type BadgeTone } from '@/app/_components/badge';
import { formatCount } from '@/lib/format-number';

export type ExistingMedia = {
  mediaId: string;
  type: 'photo' | 'clip';
  stillUrl: string;
  boomerangUrl: string | null;
  caption: string | null;
  moderationState: string;
  hiddenByCouple: boolean;
  /** May the person looking take this one away? Event Crew: only their own. */
  mayRemove: boolean;
  /** The hosts choose what enters their Story: chosen, not chosen, or not looked at yet. */
  chosen: 'in' | 'out' | 'waiting';
};

type Staged = {
  key: string;
  type: 'photo' | 'clip';
  stillRef: string;
  boomerangRef: string | null;
  previewUrl: string;
  caption: string;
};

// POST to /api/upload → presigned PUT → returns the r2://bucket/key ref.
// SEC-1 lane #3: the upload prefix carries the TENANT. It was a flat
// `editorial-vendor`, which meant the server-side policy could only contain the
// ref to the right bucket, never prove it was this vendor's media for this
// event. The pathPrefix is the only place that can fix it — a guard cannot
// invent tenancy the key layout does not carry.
async function presignAndPut(
  body: Blob,
  filename: string,
  pathPrefix: string,
): Promise<string> {
  const res = await fetch('/api/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      bucket: 'media',
      pathPrefix,
      filename,
      contentType: body.type,
      sizeBytes: body.size,
    }),
  });
  if (!res.ok) throw new Error((await res.json())?.error || `Upload failed (${res.status})`);
  const { uploadUrl, r2Ref } = (await res.json()) as { uploadUrl: string; r2Ref: string };
  const put = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': body.type }, body });
  if (!put.ok) throw new Error(`Storage upload failed (${put.status})`);
  return r2Ref;
}

function getVideoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => {
      resolve(Number.isFinite(v.duration) ? v.duration : MAX_CLIP_SECONDS);
      URL.revokeObjectURL(v.src);
    };
    v.onerror = () => {
      URL.revokeObjectURL(v.src);
      resolve(MAX_CLIP_SECONDS);
    };
    v.src = URL.createObjectURL(file);
  });
}

function StatusBadge({ m }: { m: ExistingMedia }) {
  const [label, tone]: readonly [string, BadgeTone] = m.hiddenByCouple
    ? ['Hidden by the hosts', 'quiet']
    : m.moderationState === 'clean'
      ? m.chosen === 'in'
        ? ['Live on their Story', 'ok']
        : m.chosen === 'out'
          ? ['Not chosen', 'quiet']
          : ['Waiting for the hosts', 'wait']
      : m.moderationState === 'unscreened'
        ? ['Checking…', 'wait']
        : ['Removed', 'no'];
  // A pill on the tile's corner (supplier pages set two, page 4): a word, never colour alone.
  return (
    <span className="absolute bottom-1.5 left-1.5 inline-flex rounded-full bg-[rgb(var(--sn-frame-bg))]">
      <Badge tone={tone}>{label}</Badge>
    </span>
  );
}

export function EditorialMediaStudio({
  eventId,
  vendorProfileId,
  existing,
  existingUnread = false,
  closed = false,
}: {
  eventId: string;
  /** SEC-1 lane #3 — the tenant segment of the upload prefix. */
  vendorProfileId: string;
  existing: ExistingMedia[];
  /** C-5: the shop's own submissions were NOT read — the room left is unknown, so nothing new is offered. */
  existingUnread?: boolean;
  /** The days for adding have passed: what is in, with its Remove, and nothing to add. */
  closed?: boolean;
}) {
  // Must match `editorialVendorMediaPolicy(vendorProfileId, eventId)` exactly —
  // the server refuses anything outside it, so a drift here is a broken upload,
  // not a silent one.
  const uploadPrefix = `editorial-vendor/${vendorProfileId}/${eventId}`;
  const [staged, setStaged] = useState<Staged[]>([]);
  const [busy, setBusy] = useState<null | string>(null);
  const [error, setError] = useState<string | null>(null);
  // The answer to a press on the pinned row is drawn in the page above it: bring it into view.
  const errorLine = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) errorLine.current?.scrollIntoView({ block: 'center' });
  }, [error]);
  const [saving, setSaving] = useState(false);
  const photoInput = useRef<HTMLInputElement | null>(null);
  const clipInput = useRef<HTMLInputElement | null>(null);

  const existingPhotos = existing.filter((m) => m.type === 'photo').length;
  const existingClips = existing.filter((m) => m.type === 'clip').length;
  const stagedPhotos = staged.filter((s) => s.type === 'photo').length;
  const stagedClips = staged.filter((s) => s.type === 'clip').length;
  // C-5: an unread list is not an empty one — room is unknown, so none is offered (never the full allowance).
  const photoRoom = existingUnread ? 0 : MAX_PER_TYPE - existingPhotos - stagedPhotos;
  const clipRoom = existingUnread ? 0 : MAX_PER_TYPE - existingClips - stagedClips;

  const supported = typeof window !== 'undefined' ? boomerangSupported() : true;

  const onPickPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, photoRoom);
    e.target.value = '';
    if (!files.length) return;
    setError(null);
    for (const f of files) {
      setBusy(`Uploading ${f.name}…`);
      try {
        const stillRef = await presignAndPut(f, 'photo.jpg', uploadPrefix);
        setStaged((s) => [
          ...s,
          { key: `${Date.now()}-${Math.random()}`, type: 'photo', stillRef, boomerangRef: null, previewUrl: URL.createObjectURL(f), caption: '' },
        ]);
      } catch (err) {
        setError(thrownWords(err, 'That didn’t upload. Try again.'));
      }
    }
    setBusy(null);
  };

  const onPickClip = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setError(null);
    if (!supported) {
      setError('This browser can’t make a boomerang — try Chrome or Safari on a recent device.');
      return;
    }
    setBusy('Making your boomerang…');
    try {
      const dur = await getVideoDuration(f);
      const windowLen = Math.min(MAX_CLIP_SECONDS, dur || MAX_CLIP_SECONDS);
      const baked = await bakeBoomerang({
        file: f,
        startSec: 0,
        durationSec: windowLen,
        freezeSec: windowLen / 2,
        onProgress: () => {},
      });
      const boomerangRef = await presignAndPut(baked.boomerang, 'clip.mp4', uploadPrefix);
      const stillRef = await presignAndPut(baked.still, 'clip.jpg', uploadPrefix);
      setStaged((s) => [
        ...s,
        { key: `${Date.now()}-${Math.random()}`, type: 'clip', stillRef, boomerangRef, previewUrl: URL.createObjectURL(baked.boomerang), caption: '' },
      ]);
    } catch (err) {
      setError(
        err instanceof EncoderUnsupportedError
          ? 'This device can’t encode a boomerang — add it as a photo instead.'
          : err instanceof Error
            ? err.message
            : 'Could not process that clip.',
      );
    }
    setBusy(null);
  };

  const removeStaged = (key: string) =>
    setStaged((s) => {
      const item = s.find((x) => x.key === key);
      if (item) URL.revokeObjectURL(item.previewUrl); // free the blob URL we created
      return s.filter((x) => x.key !== key);
    });
  const setCaption = (key: string, v: string) =>
    setStaged((s) => s.map((x) => (x.key === key ? { ...x, caption: v } : x)));

  // Revoke any STILL-staged preview blob URLs on unmount (the visitor navigated
  // away without submitting — onSubmit and removeStaged already revoke on their
  // own paths). A ref keeps the cleanup current without re-subscribing each render.
  const stagedRef = useRef(staged);
  stagedRef.current = staged;
  useEffect(
    () => () => {
      stagedRef.current.forEach((s) => URL.revokeObjectURL(s.previewUrl));
    },
    [],
  );

  const onSubmit = async () => {
    if (!staged.length) return;
    setSaving(true);
    setError(null);
    try {
      const items: SubmitMediaItem[] = staged.map((s) => ({
        type: s.type,
        stillRef: s.stillRef,
        boomerangRef: s.boomerangRef,
        caption: s.caption.trim() || null,
      }));
      const r = await submitVendorEditorialMedia(eventId, items);
      if (!r.ok) throw new Error(r.error);
      staged.forEach((s) => URL.revokeObjectURL(s.previewUrl));
      setStaged([]);
    } catch (err) {
      setError(thrownWords(err, 'Could not save. Try again.'));
    }
    setSaving(false);
  };

  // C-7 (supplier audit 2026-11-17): a THROWN call left "Removing…" spinning with every button disabled, and an
  // `{ ok: false }` was dropped silently. try/finally always frees the buttons; a refusal is said.
  const onDeleteExisting = async (mediaId: string) => {
    setBusy('Removing…');
    setError(null);
    try {
      const r = await deleteVendorEditorialMedia(eventId, mediaId);
      if (r && r.ok === false) setError(r.error || 'Could not remove that one. Try again.');
    } catch (err) {
      setError(thrownWords(err, 'Could not remove that one. Try again.'));
    } finally {
      setBusy(null);
    }
  };

  const roomWords = `${formatCount(photoRoom)} photo${photoRoom === 1 ? '' : 's'} and ${formatCount(clipRoom)} clip${clipRoom === 1 ? '' : 's'} left`;
  const tile = 'relative aspect-[4/5] overflow-hidden rounded-[var(--m-r-md)] bg-[color:var(--m-paper-2)]';
  const trash = 'absolute right-1.5 top-1.5 [&_.ab]:!min-h-8 [&_.ab]:!min-w-8 [&_.ab]:!bg-black/45 [&_.ab]:!text-white [&_.ab]:!border-0';

  return (
    <div data-editorial-studio="">
      {/* Existing submissions — already on their Story */}
      {existingUnread ? (
        <PartNote tone="warn" icon={Info} role="status">
          <span data-editorial-existing-unread="">Couldn&rsquo;t load what you already added. Refresh in a moment to try again.</span>
        </PartNote>
      ) : null}
      {existing.length > 0 ? (
        <>
          <PartSec>What you added</PartSec>
          <div className="grid grid-cols-2 gap-1.5 px-3 pt-2 tab:grid-cols-5 tab:px-0">
            {existing.map((m) => (
              <figure key={m.mediaId} className="m-0 min-w-0">
                <div className={tile}>
                  {m.type === 'clip' && m.boomerangUrl ? (
                    // eslint-disable-next-line jsx-a11y/media-has-caption
                    <video src={m.boomerangUrl} poster={m.stillUrl} autoPlay muted loop playsInline className="h-full w-full object-cover" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.stillUrl} alt={m.caption || 'A photo you added'} className="h-full w-full object-cover" />
                  )}
                  <StatusBadge m={m} />
                  {m.mayRemove ? (
                    <span className={trash}>
                      <ActionButton
                        tone="danger"
                        icon={Trash2}
                        label="Remove"
                        iconOnly
                        onClick={() => onDeleteExisting(m.mediaId)}
                        disabled={!!busy}
                      />
                    </span>
                  ) : null}
                </div>
                {m.caption ? <figcaption className="truncate px-0.5 pt-1.5 text-[13px] text-[color:var(--m-slate-2)]">{m.caption}</figcaption> : null}
              </figure>
            ))}
          </div>
        </>
      ) : null}

      {/* Add new */}
      {closed ? null : (
      <PartSec
        end={roomWords}
      >
        <InfoTip label="Add to their Story">
          Everything is checked automatically, then the hosts choose what goes on their Story.
        </InfoTip>
      </PartSec>
      )}
      <input ref={photoInput} type="file" accept="image/*" multiple hidden onChange={onPickPhotos} />
      <input ref={clipInput} type="file" accept="video/*" hidden onChange={onPickClip} />

      {staged.length > 0 ? (
        <div className="grid grid-cols-2 gap-1.5 px-3 pt-2 tab:grid-cols-5 tab:px-0">
          {staged.map((s) => (
            <div key={s.key} className="min-w-0">
              <div className={tile}>
                {s.type === 'clip' ? (
                  // eslint-disable-next-line jsx-a11y/media-has-caption
                  <video src={s.previewUrl} autoPlay muted loop playsInline className="h-full w-full object-cover" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.previewUrl} alt="Preview of a photo staged for their Story" className="h-full w-full object-cover" />
                )}
                <span className={trash}>
                  <ActionButton tone="danger" icon={Trash2} label="Remove" iconOnly onClick={() => removeStaged(s.key)} />
                </span>
              </div>
              <input
                value={s.caption}
                onChange={(e) => setCaption(s.key, e.target.value)}
                maxLength={140}
                placeholder="Caption (optional)"
                aria-label="Caption (optional)"
                className="mt-1.5 min-h-11 w-full rounded-full bg-[color:var(--m-paper-2)] px-3 text-[13px] text-ink outline-none placeholder:text-[color:var(--m-slate-2)] focus:ring-2 focus:ring-sn-accent"
              />
            </div>
          ))}
        </div>
      ) : null}

      {busy ? (
        <p className="inline-flex items-center gap-2 px-4 pt-3 text-[13px] text-[color:var(--m-slate-2)] tab:px-1">
          {busy}
        </p>
      ) : null}
      {error ? (
        <div ref={errorLine}>
          <PartNote tone="danger" icon={Info} role="alert">
            {error}
          </PartNote>
        </div>
      ) : null}

      {/* Add photos · Add a clip at equal width, then Submit — the thumb row (the shell's pinned bar from 701) */}
      {closed ? null : (
      <SupplierThumbRow name="editorial-media" label="From your camera actions">
        <EqualRow className="w-full">
          <ActionButton
            tone="neutral"
            icon={ImagePlus}
            label="Add photos"
            disabled={photoRoom <= 0 || !!busy}
            onClick={() => photoInput.current?.click()}
          />
          <ActionButton
            tone="neutral"
            icon={Film}
            label={`Add a clip (≤${MAX_CLIP_SECONDS}s)`}
            disabled={clipRoom <= 0 || !!busy}
            onClick={() => clipInput.current?.click()}
          />
        </EqualRow>
        {staged.length > 0 ? (
          <ActionButton
            tone="brand"
            main
            icon={Send}
            label={saving ? 'Submitting…' : `Submit ${staged.length} to their Story`}
            disabled={saving || !!busy}
            onClick={onSubmit}
            className="w-full tab:w-auto"
          />
        ) : null}
      </SupplierThumbRow>
      )}
    </div>
  );
}
