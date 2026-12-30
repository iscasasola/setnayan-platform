'use client';

import { useState, type ComponentProps } from 'react';
import { X } from 'lucide-react';
import type { GuestLiveGallery } from '@/lib/guest-live-gallery';
import { askToTakeMyPhotoDown, removeMyTag, takeMyPhotoOffTheWall, putMyPhotoBackOnTheWall } from '../actions';
import type { WallTileState } from '@/lib/guest-wall-unpost';
import { SubmitButton } from '@/app/_components/submit-button';
import { GalleryCredit } from '@/app/_components/gallery/gallery-credit';
import { GalleryLightbox } from '@/app/_components/gallery/gallery-lightbox';
import { LightboxSaveButton } from '@/app/_components/gallery/lightbox-save-button';
import { useAsksAgain } from '@/app/_components/gallery/use-asks-again';
import { ownShotSaveUrl } from './own-shot-save-url';
import { freshShotUrl } from './fresh-shot-url';
import { PhotosOfYouLead, PhotosOfYouPolaroids } from './photos-of-you-styles';
import { watchLiveOccasion } from '@/lib/watch-live-occasion';

/**
 * "PHOTOS OF YOU" — the guest's own photographs on the event's public page.
 *
 * One of the four subjects the gallery archetype names (§ 2 route chips:
 * *GUEST "YOUR PHOTOS" ON THE PAHINA LANDING*). It wore the cream page skin
 * until 2026-08-27 and is obsidian now, for the archetype's stated reason:
 * photographs carry the colour, the chrome recedes. The app around it stays
 * light-locked; this is a surface, not a mode.
 *
 * 🚨 SO IT USES `--sn-ob-*` AND NOTHING ELSE. `text-ink` measures 1.27:1 on this
 * panel and `text-mulberry` 3.81:1 — on a light-locked page nothing sets
 * `html.dark`, so theme colours resolve to their LIGHT values here and vanish.
 *
 * ⚠ THE FILE NAMED "your-photos-widget" IS NOT THIS SCREEN. That one is the
 * couple's placeable promise card, which has never rendered a photograph. THIS
 * is where a guest actually looks at theirs, and the register's three-subject
 * list had the wrong file for a fortnight.
 *
 * ── WHAT IS DELIBERATELY UNCHANGED ─────────────────────────────────────────
 * The three states stay three states. A failed read, an empty result and a full
 * grid say different things, because collapsing the first two once told every
 * untagged guest that the page had broken. Only the skin moved.
 *
 * ⚠ It is a CLIENT component solely because the lightbox holds state. The data
 * and every gate still resolve on the server and arrive as props.
 */
export function PhotosOfYouGallery({
  gallery,
  eventId,
  isLive,
  isPost,
  keptUntil = null,
  showClaimAccountCta,
  occasion,
  eventWord,
  timeZone,
  sceneStyle = null,
  selfieLine = null,
  qrToken = null,
}: {
  /** The guest's own key: Save goes through their own route (`/papic/me/[token]/photo`), which never ends after an hour.
   *  Null: Save fetches the picture as it is drawn. */
  qrToken?: string | null;
  /** 🧽 The approved design's line under "Photos of you" (owner 2026-09-30):
   *  when the selfie is erased, and that tags stay. Handed in as TEXT by the
   *  server (only for a guest who holds a face-tagging selfie), so this client
   *  file imports no copy module. */
  selfieLine?: string | null;
  /** null means the read FAILED. An empty `photos` array means nobody has
   *  tagged this guest yet — a real answer, and the commonest one early in a
   *  day. The two must never render the same words. */
  gallery: GuestLiveGallery | null;
  eventId: string;
  isLive: boolean;
  isPost: boolean;
  /** The last day the full-size files are certainly kept (`fullSizeKeptUntil`'s label), or null: no date to promise. */
  keptUntil?: string | null;
  showClaimAccountCta: boolean;
  occasion: string;
  eventWord: string;
  /** The VENUE's zone. Absent ⇒ credits drop the time, never guess it. */
  timeZone?: string | null;
  /** 🎨 `grid` (the default) · `lead` · `polaroids` — `photos-of-you-styles.tsx`. */
  sceneStyle?: string | null;
}) {
  const photos = gallery?.photos ?? [];
  const [openedId, setOpenedId] = useState<string | null>(null);
  const opened = photos.find((p) => p.id === openedId) ?? null;
  /*
    The wall answer she just gave, held here until the server component comes
    back with it. `revalidatePath` in the action does refresh this page — but
    not before she has looked at the tile to see whether the thing she pressed
    happened, and a control that takes a round trip to admit it worked is the
    one people press twice.
  */
  const [wallSaid, setWallSaid] = useState<Record<string, WallTileState>>({});
  const wallOf = (id: string, fallback: WallTileState): WallTileState => wallSaid[id] ?? fallback;

  /* 🎨 ONE TILE, BUILT ONCE — photo, the wall badge and the credit — then
     placed by the scene's style (`photos-of-you-styles.tsx`). "Not me" and
     "Take it down" are in the viewer the tile opens (2026-10-24), the same for
     every style. A style moves pictures, never consent. */
  const tileOf = (p: (typeof photos)[number]) => (
    <figure key={p.id} className="sn-gal-tile group aspect-square">
      {/* Tapping the photo opens it here rather than navigating away to a
          raw presigned URL in a new tab. "Click any tile for the lightbox"
          — and the save is an action inside it, so the guest keeps their
          place on the page instead of losing it to a browser tab. */}
      <button
        type="button"
        onClick={() => {
          setOpenedId(p.id);
          tellOpened(eventId, p.sourceTable, p.id);
        }}
        aria-label="Open this photo"
        className="block h-full w-full"
      >
        <TilePicture url={p.url} fresh={freshShotUrl(eventId, p)} />
      </button>
      {/*
        IS IT ON THE SCREEN IN THIS ROOM RIGHT NOW? A one-word answer, on
        the tile, because the wall is a thing happening in front of her —
        and it is the state she needs BEFORE she decides to open anything.

        ⚠ It is a BADGE, not a button, and `pointer-events-none` is
        load-bearing for the same reason it is on the credit: the whole
        tile opens the lightbox, and a control here would swallow the tap
        on exactly the photographs that have one. The wall control itself
        lives in the lightbox, where there is room for a ≥44px labelled
        button and where she can see the photograph full size before
        deciding. A third pill up there does not fit — two 44px pills
        already fill a ~111px tile on a phone.
      */}
      <WallBadge state={wallOf(p.id, p.wall)} />
      {/* WHO GOT THIS SHOT OF YOU — the question a guest actually has, and
          one this page could not answer at all before. Silent when unknown. */}
      <GalleryCredit name={p.capturedBy} capturedAt={p.capturedAt} timeZone={timeZone} stacked />
    </figure>
  );

  return (
    <section aria-label="Memories of you" className="sn-gal p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <p className="sn-gal-kick inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.2em]">
          {isLive ? (
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--sn-ob-gold)]" />
          ) : null}
          Memories of you{isLive ? ' — so far' : ''}
        </p>
        {/* The title beside it already says "so far"; said twice, both broke onto a second line at 360 px. */}
        <p className="sn-gal-soft text-sm">{(gallery?.total ?? 0).toLocaleString()}</p>
      </div>

      {/* The day after: where these photos go. They stood under "These close about a day after the wedding. Save the ones
          you want now", and they close nowhere: the block leaves this page and the same photos stand under Me
          (`photosHere`), in full size until the drop's own date, as smaller copies after it (guest walk, 27 Dec 2026).
          Only over photos that are there: "Save the ones you want now" above
          "No photos of you were tagged" asked for something nobody could do (guest walk, 24 Dec 2026). */}
      {isPost && showClaimAccountCta && photos.length > 0 ? (
        <p className="sn-gal-text mt-3 rounded-lg border-l-2 border-[var(--sn-ob-gold)] bg-[rgb(203_167_102/0.12)] px-3 py-2 text-sm">
          About a day after the {eventWord} these move to Me, under Memories of you.
          {keptUntil ? ` Full size is kept until ${keptUntil}, then the smaller copies stay.` : ' They stay there.'}
        </p>
      ) : null}

      {!gallery ? (
        // The read failed. Say so — and say whose fault it is.
        <p className="sn-gal-soft mt-4 rounded-lg border border-[rgb(251_250_247/0.12)] px-3 py-3 text-sm">
          We couldn&rsquo;t load your photos just now. Nothing is lost — pull down to refresh in a
          moment.
        </p>
      ) : photos.length === 0 ? (
        // Genuinely none yet. The commonest state early in a day, and the one a
        // guest most needs reassurance about.
        <p className="sn-gal-soft mt-4 rounded-lg border border-[rgb(251_250_247/0.12)] px-3 py-3 text-sm">
          {isLive
            ? 'No one has tagged you yet — your photos appear here as they’re taken.'
            : `No photos of you were tagged at this ${watchLiveOccasion(occasion)}.`}
        </p>
      ) : null}

      {/* 3-up (not 4-up) so the photos are big enough for an older guest
          (Guest Legibility Floor). */}
      {sceneStyle === 'lead' && photos.length > 0 ? (
        <PhotosOfYouLead tiles={photos.map((p) => ({ key: p.id, node: tileOf(p), capturedAt: p.capturedAt }))} />
      ) : sceneStyle === 'polaroids' && photos.length > 0 ? (
        <PhotosOfYouPolaroids
          tiles={photos.map((p) => ({ key: p.id, node: tileOf(p), capturedAt: p.capturedAt }))}
          timeZone={timeZone}
        />
      ) : (
        <div className="mt-4 grid grid-cols-3 gap-2">{photos.map((p) => tileOf(p))}</div>
      )}

      {selfieLine ? (
        <p data-selfie-lifetime="" className="sn-gal-soft mt-3 text-xs">
          {selfieLine}
        </p>
      ) : null}

      {photos.length > 0 ? (
        <p className="sn-gal-soft mt-3 text-sm">
          {isLive
            ? `More arrive as the day unfolds — and every photo of you is yours to keep after the ${watchLiveOccasion(occasion)}.`
            : 'Tap any photo to open it full size and save it.'}{' '}
          Open a photo that isn&rsquo;t you and tap{' '}
          <span className="sn-gal-text font-medium">Not me</span>.{' '}
          {photos.some((p) => wallOf(p.id, p.wall) !== 'off') ? (
            <>
              A photo marked <span className="sn-gal-text font-medium">On Memory lane</span> is on the
              screens here now — open it to take it off.
            </>
          ) : null}
        </p>
      ) : null}

      {opened ? (
        <OpenedPhoto
          key={opened.id}
          url={opened.url}
          fresh={freshShotUrl(eventId, opened)}
          capturedByName={opened.capturedBy}
          capturedAt={opened.capturedAt}
          timeZone={timeZone}
          onClose={() => setOpenedId(null)}
          actions={
            <>
              {/* Saved from HERE — never "Open full size" in a new tab, which in the app left a bare picture with
                  no way back (owner 2026-10-24). */}
              <LightboxSaveButton url={qrToken ? ownShotSaveUrl(qrToken, opened) : opened.url} filename={`setnayan-photo-${opened.id}.jpg`} />
              {/*
                TWO DIFFERENT WISHES, TWO CONTROLS — and until 2026-08-28 there was
                one, which could not act on either.

                "Not me"  → that is somebody else, stop filing it under my name.
                            Removes the TAG, never the photograph.

                "Take it down" → that IS me, and I do not want it up. The tag comes
                            off in the same press (that part is theirs), and the
                            photograph goes to a person, because it was taken by
                            somebody else and may hold four other guests.

                📍 THEY LIVE IN THE VIEWER, NOT ON THE TILE (owner 2026-10-24: the two
                pills were the size of a tile and covered most of each photo). The
                Guest Legibility Floor still holds IN FULL — both are labelled,
                ≥44px, legible — they only moved to where there is room for them,
                the same move the wall control made: a guest opens the photo, sees
                it full size, and then decides. A ⋯ on the tile corner was the other
                option; it was not taken because it hides a consent control behind
                an unlabelled icon an older guest may never find.
              */}
              <form data-needs-internet="" action={removeMyTag.bind(null, eventId, opened.sourceTable, opened.id)}>
                <SubmitButton
                  className="sn-gal-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold"
                  pendingLabel="Removing…"
                >
                  <X aria-hidden className="h-4 w-4" strokeWidth={2.5} />
                  Not me
                </SubmitButton>
              </form>
              <TakeItDown key={opened.id} eventId={eventId} sourceTable={opened.sourceTable} sourceId={opened.id} />
              <WallControl
                eventId={eventId}
                sourceTable={opened.sourceTable}
                sourceId={opened.id}
                state={wallOf(opened.id, opened.wall)}
                onChanged={(next) => setWallSaid((m) => ({ ...m, [opened.id]: next }))}
              />
            </>
          }
        />
      ) : null}
    </section>
  );
}

/** The square's picture. Its address ends after an hour; one that fails asks for a fresh one, once. */
function TilePicture({ url, fresh }: { url: string; fresh: string }) {
  const picture = useAsksAgain(url, fresh);
  // Presigned URL — raw <img> (the optimizer would cache expiry).
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...picture} alt="" loading="lazy" className="h-full w-full object-cover" />;
}

/** The viewer, over the same rule. */
function OpenedPhoto({ url, fresh, ...viewer }: { url: string; fresh: string } & Omit<ComponentProps<typeof GalleryLightbox>, 'src' | 'kind' | 'onBroken'>) {
  const { src, onError } = useAsksAgain(url, fresh);
  return <GalleryLightbox {...viewer} kind="photo" src={src} onBroken={onError} />;
}

/** 👁 She opened it: said once, in the background. A failure changes nothing on her screen. */
function tellOpened(eventId: string, sourceTable: 'papic_photos' | 'papic_guest_captures', id: string) {
  void fetch('/api/papic/seen', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventId, sourceTable, id }),
    keepalive: true,
  }).catch(() => {});
}

/**
 * "Take it down" — the door a guest with no account has never had.
 *
 * ⚖ IT ASKS BEFORE IT SENDS, and the box is optional. Somebody objecting to a
 * photograph of themselves should not have to explain themselves to be heard —
 * but the sentence they write is usually the whole reason a person can answer
 * quickly, so it is offered and never demanded.
 *
 * 🔑 THE ANSWER IS SHOWN IN PLACE. A control that files something invisible is
 * the same defect as one that does nothing: the guest presses, nothing visibly
 * happens, and they press again. Pressing twice is handled server-side too —
 * a second ask on the same photo comes back as the one they already have.
 */
function TakeItDown({
  eventId,
  sourceTable,
  sourceId,
}: {
  eventId: string;
  sourceTable: 'papic_photos' | 'papic_guest_captures';
  sourceId: string;
}) {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (sent) {
    return (
      <p className="sn-gal-text basis-full text-sm font-semibold">
        We have your request. You are no longer tagged in it, and someone will
        look at the photo.
      </p>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="sn-gal-btn inline-flex min-h-[44px] items-center rounded-md px-3 py-1.5 text-sm font-semibold"
      >
        Take it down
      </button>
    );
  }

  return (
    <form
      data-needs-internet=""
      action={async (formData: FormData) => {
        setError(null);
        const res = await askToTakeMyPhotoDown(
          eventId,
          sourceTable,
          sourceId,
          formData,
        );
        if (!res.ok) {
          setError(res.message);
          return;
        }
        setSent(true);
      }}
      className="basis-full pt-1 text-left"
    >
      <label className="block text-xs font-semibold text-[var(--sn-ob-text)]">
        Ask us to take this photo down
        <span className="ml-1 font-normal opacity-70">Anything to add?</span>
        <textarea
          name="note"
          rows={2}
          maxLength={2000}
          className="mt-1 w-full rounded-md border border-[rgb(251_250_247/0.25)] bg-[rgb(23_22_15/0.6)] px-2 py-1 text-xs font-normal text-[var(--sn-ob-text)] outline-none focus:border-[rgb(251_250_247/0.6)]"
        />
      </label>
      {error ? (
        <p role="alert" className="mt-1 text-xs font-semibold text-[var(--sn-ob-text)]">
          {error}
        </p>
      ) : null}
      <div className="mt-2 flex justify-end gap-1.5">
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="min-h-[44px] rounded-full px-3 py-1.5 text-sm font-bold text-[var(--sn-ob-text)] opacity-70"
        >
          Cancel
        </button>
        <SubmitButton
          className="min-h-[44px] rounded-full bg-[var(--sn-ob-text)] px-3 py-1.5 text-sm font-bold text-[rgb(23_22_15)]"
          pendingLabel="Sending…"
        >
          Send it
        </SubmitButton>
      </div>
    </form>
  );
}

/**
 * "ON THE WALL" / "OFF THE WALL" — the state of this photograph on the screens
 * in the room, said on the tile.
 *
 * 🔑 SAYING NOTHING IS THE COMMON CASE AND IS CORRECT. Most photographs were
 * never projected — the wall is one add-on among many — and on an event with no
 * wall at all this renders on nothing. A badge that appeared everywhere would
 * teach people to stop reading it.
 *
 * `'unknown'` (the wall read failed) deliberately reads as ON. The control it
 * points at is idempotent and safe either way, and the alternative — going
 * quiet — is the failure-looks-like-emptiness defect that has cost this
 * codebase a guest list, an upload and a camera label already.
 */
function WallBadge({ state }: { state: WallTileState }) {
  if (state === 'off') return null;
  const posted = state === 'posted' || state === 'unknown';
  return (
    <span className="pointer-events-none absolute left-1.5 top-1.5 z-10 inline-flex max-w-[calc(100%-0.75rem)] items-center gap-1 rounded-full bg-[rgb(23_22_15/0.72)] px-2 py-1 text-xs font-semibold text-[var(--sn-ob-text)] backdrop-blur-sm">
      {posted ? (
        <span className="h-1.5 w-1.5 flex-none animate-pulse rounded-full bg-[var(--sn-ob-gold)]" />
      ) : null}
      <span className="truncate">{posted ? 'On Memory lane' : 'Off Memory lane'}</span>
    </span>
  );
}

/**
 * THE UN-POST — owner ruling 2026-09-02: *"On the wall, when her photo is
 * posted she can un-post it."*
 *
 * ⚖ IT IS NOT "TAKE IT DOWN", AND THE DIFFERENCE IS THE WHOLE POINT. That one
 * files a request a person reads, because deleting a photograph that may hold
 * four other people is not one guest's call. This one stops a projector in a
 * room she is standing in, it is wall-only, it is reversible, and it happens
 * the moment she presses it — because the only useful latency for a picture on
 * a screen at a party is none.
 *
 * 🔒 She may press it on photographs she SHOT and photographs she is TAGGED in.
 * That scope is decided on the server from her session cookie
 * (lib/guest-wall-unpost.ts); nothing here is trusted with it, and the refusal
 * comes back as a sentence rather than a silence.
 *
 * ⛔ THE HOSTS' OWN MODERATION IS NOT HERS TO UNDO. When they took the
 * photograph off the wall this says so and offers no button — reversing it is
 * theirs, and pretending otherwise would be a control that refuses.
 */
export function WallControl({
  eventId,
  sourceTable,
  sourceId,
  state,
  onChanged,
}: {
  eventId: string;
  sourceTable: 'papic_photos' | 'papic_guest_captures';
  sourceId: string;
  state: WallTileState;
  onChanged: (next: WallTileState) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (state === 'off') return null;

  if (state === 'pulled_by_host') {
    return (
      <p className="sn-gal-soft text-xs">
        The hosts took this one off Memory lane.
      </p>
    );
  }

  const posted = state === 'posted' || state === 'unknown';

  async function press() {
    setBusy(true);
    setError(null);
    const res = posted
      ? await takeMyPhotoOffTheWall(eventId, sourceTable, sourceId)
      : await putMyPhotoBackOnTheWall(eventId, sourceTable, sourceId);
    setBusy(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    onChanged(res.state === 'off_the_wall' ? 'pulled_by_me' : 'posted');
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        data-needs-internet=""
        type="button"
        onClick={press}
        disabled={busy}
        className="sn-gal-btn inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold disabled:opacity-60"
      >
        {busy
          ? posted
            ? 'Taking it off…'
            : 'Putting it back…'
          : posted
            ? 'Take it off Memory lane'
            : 'Put it back on Memory lane'}
      </button>
      {error ? (
        <span role="alert" className="text-xs font-semibold text-[var(--sn-ob-text)]">
          {error}
        </span>
      ) : null}
    </span>
  );
}
