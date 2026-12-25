import { ADD_PHONE_PHOTOS_LABEL, withAddPhonePhotos } from '@/lib/after-the-day-adds';

/**
 * 📲 "Add photos from your phone" — the way to the after-the-day door, from the places a guest lands once the cameras
 * have closed: their personal-QR page and the Event Hub's "Your shots" (owner 20 Dec 2026: *"yes give guests 30 days
 * for phone photos"*). It opens the closed guest-camera screen, where the door itself is (`AddPhonePhotosDoor`).
 *
 * Drawn only while the ONE gate says the 30 days are running (`afterTheDayAdds`, lib/after-the-day-adds.ts) — the
 * caller asks; this never decides. A plain `<a>`: the address is the token→session bridge, which is never prefetched.
 * The press goes with the link (`withAddPhonePhotos`), so the door opens there without a second one. Server markup.
 */
export function AddPhonePhotosLink({ href, untilWords }: { href: string; untilWords: string }) {
  return (
    <div data-add-phone-photos-link="" className="space-y-1.5">
      <a href={withAddPhonePhotos(href)} className="ab ab-brand ab-main inline-flex min-h-11 w-full items-center justify-center">
        <span className="lbl">{ADD_PHONE_PHOTOS_LABEL}</span>
      </a>
      <p className="text-sm text-ink/70">{untilWords}</p>
    </div>
  );
}
