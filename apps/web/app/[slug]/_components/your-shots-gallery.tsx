import type { GuestOwnShots } from '@/lib/guest-live-gallery';
import { YourShotTile } from './your-shot-tile';
import { YourShotsMore } from './your-shots-more';
import { YourShotsStrip } from './your-shots-strip';
import { ownShotSaveUrl } from './own-shot-save-url';
import { AddPhonePhotosLink } from '@/app/papic/_components/add-phone-photos-link';

/**
 * 📸 THE GALLERY'S "YOUR SHOTS" — and the door to everyone's, only when shared.
 *
 * Owner 2026-10-01, DECISION_LOG "THE EVENT HUB IS FULL SCREEN WITH ONE EXIT ·
 * CAMERA EXIT → LIVE · GALLERY = YOUR SHOTS + PHOTOS OF YOU (ALL ONLY IF
 * SHARED)": *"the event hub's gallery will show all their photo (their shot and
 * the tagged photos) or all photos if the user activates the option to share
 * the whole gallery."* "Photos of you" (the tagged half) is the shipped
 * `PhotosOfYouGallery` above this; this is the other half — what the guest
 * took — and, ONLY when the couple's shipped "Shared gallery" switch is on
 * (`events.pool_gallery_open`), a way into everyone's photos. There is no
 * second setting for it.
 *
 * SAVING (DECISION_LOG "THE DAY GUEST PAGES — APPROVED, WITH ANSWERS", answer
 * 4): a guest saves only their own shots and photos of them. Each own shot opens
 * full size through the token-scoped, EXIF-stripped route, which now admits the
 * shooter's own capture (`/papic/me/[token]/photo`); everyone's stays view-only
 * on the shared page.
 *
 * Three states, three different words — never one for two: a failed read
 * (`null`) says so; an empty one says where shots come from (only when the
 * camera is on — an event with no camera draws nothing); otherwise the shots.
 * Server markup; the one-row form's "See all" is its own small island (`YourShotsStrip`).
 */
export function YourShotsGallery({
  shots,
  qrToken,
  cameraOn,
  everyoneHref,
  cameraHref = null,
  strip = false,
  addFromPhone = null,
  wallEventId = null,
}: {
  shots: GuestOwnShots | null;
  /** The guest's own key — the Save link's credential. Null: the tiles do not link. */
  qrToken: string | null;
  /** Is there a camera for this guest today? An event with none draws no empty "Your shots". */
  cameraOn: boolean;
  /** The shared gallery, when the couple shares it; null hides the door. */
  everyoneHref: string | null;
  /**
   * 🖼 The Camera, for the empty state's invitation (owner 2026-10-14: a guest
   * with no shots yet sees a line inviting them to take one, never an empty
   * wall). Null: the line alone.
   */
  cameraHref?: string | null;
  /**
   * 📸 ONE ROW WITH "SEE ALL" (owner 1 Dec 2026, walkthrough 5 · item 1) — where the shots sit on the guest's Home,
   * before the day (`YourShotsStrip`). Off: the full grid, as on the day's own gallery page.
   */
  strip?: boolean;
  /**
   * 📲 THE DOOR AFTER THE DAY (owner 20 Dec 2026: "yes give guests 30 days for phone photos") — set only while the ONE
   * gate says the 30 days are running (`afterTheDayAdds`); the caller asks. Null: no door, exactly as before.
   */
  addFromPhone?: { href: string; untilWords: string } | null;
  /** 📺 The event whose Memory lane an own shot can be taken off — on a page that holds this guest's session. */
  wallEventId?: string | null;
}) {
  const phoneDoor = addFromPhone ? <AddPhonePhotosLink href={addFromPhone.href} untilWords={addFromPhone.untilWords} /> : null;
  const everyone = everyoneHref ? (
    <a
      data-everyones-photos=""
      href={everyoneHref}
      className="sn-glass-bare flex min-h-[44px] items-center justify-between rounded-2xl px-4 py-3 text-sm font-medium text-ink"
    >
      <span>Everyone&rsquo;s photos</span>
      <span aria-hidden className="text-ink/70">
        &rarr;
      </span>
    </a>
  ) : null;

  if (shots === null) {
    return (
      <section aria-label="Your shots" data-your-shots="" className="space-y-3">
        <p className="sn-eye text-ink/70">Your shots</p>
        <p className="text-sm text-ink/65">We couldn&rsquo;t load your shots just now. Refresh the page to try again.</p>
        {phoneDoor}
        {everyone}
      </section>
    );
  }
  if (shots.shots.length === 0) {
    if (!cameraOn) return everyone;
    return (
      <section aria-label="Your shots" data-your-shots="" className="space-y-3">
        <p className="sn-eye text-ink/70">Your shots</p>
        {/* After the day the camera is closed: the line names the one way left to fill this, the door below it. */}
        <p className="text-sm text-ink/65">{phoneDoor ? 'Photos you add from your phone land here.' : 'Photos you take with the Camera land here.'}</p>
        {cameraHref ? (
          <a
            data-your-shots-camera=""
            href={cameraHref}
            className="ab ab-brand ab-main inline-flex min-h-11 items-center justify-center"
          >
            <span className="lbl">Take your first photo</span>
          </a>
        ) : null}
        {phoneDoor}
        {everyone}
      </section>
    );
  }
  const tile = (s: GuestOwnShots['shots'][number]) =>
    qrToken ? (
      <YourShotTile
        id={s.id}
        previewUrl={s.url}
        clipUrl={s.clipUrl ?? null}
        saveUrl={ownShotSaveUrl(qrToken, s)}
        wall={wallEventId ? { eventId: wallEventId, sourceTable: s.sourceTable, state: s.wall } : null}
      />
    ) : (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={s.url} alt="" loading="lazy" className="h-full w-full object-cover" />
    );
  // The older ones, a page at a time: only for the guest whose pass is on this phone, because the read answers nobody else.
  const older =
    wallEventId && qrToken && shots.next ? (
      <YourShotsMore eventId={wallEventId} qrToken={qrToken} firstIds={shots.shots.map((s) => s.id)} next={shots.next} />
    ) : null;
  if (strip) {
    return (
      <section aria-label="Your shots" data-your-shots="" className="space-y-3">
        <YourShotsStrip tiles={shots.shots.map((s) => ({ id: s.id, node: tile(s) }))} total={shots.total} older={older} />
        {everyone}
      </section>
    );
  }
  return (
    <section aria-label="Your shots" data-your-shots="" className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="sn-eye text-ink/70">Your shots</p>
        <p className="text-sm text-ink/70">{shots.total.toLocaleString('en-PH')}</p>
      </div>
      <ul className="grid grid-cols-3 gap-1.5">
        {shots.shots.map((s) => (
          <li key={s.id} className="aspect-square overflow-hidden rounded-lg bg-ink/5">
            {tile(s)}
          </li>
        ))}
        {older}
      </ul>
      {phoneDoor}
      {everyone}
    </section>
  );
}
