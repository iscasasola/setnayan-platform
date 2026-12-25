'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { typeWordsOf } from '@/lib/upload-type-words';
import { unsavedTail } from '@/lib/upload-unsaved-line';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Camera,
  ImagePlus,
  Loader2,
  Trash2,
  Upload,
  UploadCloud,
  X,
} from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { trackFailure } from '@/lib/telemetry/track-error';
import type { UploadOutcome, UploadSend } from '@/lib/upload-send';
import { formatCount } from '@/lib/format-number';
import { uploadTypeOf } from '@/lib/upload-type-names';
import { ownerFormOf } from '@/lib/portaled-fields-join-their-form';
import { FramedImg } from './framed-img';
import { UploadRing } from './upload-ring';
import type { FrameShape, Framing } from '@/lib/photo-frame';
import type { FramePreviews } from './frame-step';
import dynamic from 'next/dynamic';
import { createPortal } from 'react-dom';

/** The Frame step: loaded at the first framed pick, never with the page (it rides in the mark's one lazy door). */
const FrameStep = dynamic(() => import('./upload-mark').then((m) => m.FrameStep), { ssr: false });

/**
 * 🔒 FAIL-CLOSED (controller audit 2026-11-04; the approved mark page's last
 * line: "If marking fails, the upload stops and asks to try again. Nothing goes
 * up unmarked."). Said on the failed tile, which carries Try again.
 */
export const MARK_REFUSED_SAYS = 'We could not add the Setnayan mark, so nothing was uploaded. Try again.';

/**
 * Reusable file-upload widget that targets Cloudflare R2 via the
 * `/api/upload` presigned-URL endpoint.
 *
 * Lifecycle for a single file:
 *   1. User picks a file (drag-drop or file picker).
 *   2. Component validates size + MIME type locally.
 *   3. Component POSTs to /api/upload to get a presigned PUT URL + r2Ref
 *      (the `r2://bucket/key` string we persist) + a 24h display URL.
 *   4. Component PUTs the file body to the presigned URL with progress.
 *   5. On success, emits the r2Ref(s) up to the parent via `onChange`.
 *
 * The widget renders a hidden `<input name=...>` mirroring the current
 * value so a plain `<form action={serverAction}>` reads it via FormData.
 * That keeps existing forms drop-in compatible: replace the URL `<input>`
 * with `<FileUpload name="logo_url" .../>` and the server action keeps
 * reading `formData.get('logo_url')` exactly as before.
 *
 * Mobile + desktop:
 *   - Drag-drop is desktop-only; tap-to-pick covers mobile.
 *   - Camera input is available via the `accept` attribute; on iOS Safari
 *     the file picker will offer Camera as a source automatically.
 */

export type FileUploadBucket =
  | 'media'
  | 'thread-files'
  | 'vendor-contracts'
  | 'samples'
  | 'vendor-verification';

type FileUploadBaseProps = {
  /** R2 bucket to write to. Maps to one of the five APAC-region R2 buckets. */
  bucket: FileUploadBucket;
  /**
   * Prefix under the bucket — interpolate `{vendorId}` / `{orderId}` etc.
   * before passing. The API route sanitizes leading slashes and `..` segments,
   * so it's safe to pass user-derived IDs.
   */
  pathPrefix: string;
  /** Allow multiple files. Defaults to single. */
  multiple?: boolean;
  /**
   * 📸 A list that grows ONE pick at a time (owner 2026-11-13: a Free couple adds event photos to the story one at a
   * time; Event Plus and up add many at once). Keeps `multiple`'s list and its `maxFiles`, but the picker takes one file
   * and a drop of several keeps the first, saying so.
   */
  pickOneAtATime?: boolean;
  /** Hard upper bound on number of files when `multiple` is true. */
  /** `Infinity` = no count limit (a portfolio since 2026-11-23 — storage is the only limit); no "max N" is said then. */
  maxFiles?: number;
  /**
   * What to say when a pick would go past `maxFiles` — in place of the generic "N-file limit" line. For a limit that
   * is a policy with its own words (the portfolio's free base, owner 2026-10-23).
   */
  limitMessage?: string;
  /** Per-file size cap in megabytes. Defaults to 5 MB. */
  maxSizeMB?: number;
  /**
   * Accepted MIME types — used to filter the file picker and to bail out
   * client-side before the network round-trip.
   */
  acceptedTypes?: string[];
  /**
   * Hidden-input `name` so a parent `<form action={…}>` reads the current
   * value via FormData. For multi-file, multiple inputs are emitted.
   *
   * 🔒 A `name` REQUIRES `unsavedHint` (see `FormBinding` below). The widget
   * cannot know what the parent's button is called — it once told every
   * caller "press Save below", and the open-shop wizard's button is
   * "Continue" (owner, 2026-09-23, on /open-shop step 1: "asking me to
   * press save when there is no save"). The parent names its own button.
   */
  name?: string;
  /** Existing value(s) to display on mount when editing an existing record. */
  currentValue?: string | string[] | null;
  /**
   * Optional map from `r2://…` ref → presigned display URL for rendering
   * thumbnails of pre-existing uploads. The parent server component resolves
   * these via `displayUrlForStoredAsset` before render. Legacy http(s) URLs
   * don't need an entry — the component falls back to using the value itself
   * as the display URL for those.
   */
  initialDisplayUrls?: Record<string, string>;
  /**
   * Called whenever the upload set changes. For single-file mode this is
   * the latest r2Ref (`r2://bucket/key`) or null on clear. For multi mode
   * it's an array of refs in insertion order.
   */
  onChange?: (value: string | string[] | null) => void;
  /**
   * Fires with the raw File the moment it passes local validation, BEFORE the
   * upload starts. Lets a parent derive something from the file's bytes in the
   * browser — e.g. extracting a video poster frame for NSFW screening (the R2
   * object can't be canvas-read cross-origin, but the local File can). Optional;
   * existing callers are unaffected.
   */
  onFilePicked?: (file: File) => void;
  /**
   * ⏳ THE HOST KEEPS THE PHOTOS (the Event Ultra countdown video, owner 7 Dec 2026): each file that LANDS is handed to
   * the host — the raw file as picked (its EXIF intact, so the host can read when it was taken) and its `r2://` ref —
   * and does NOT join this widget's list. The host draws the photos in its own grid (the countdown's drag-to-order
   * grid), so this widget draws only the drop box, the in-flight tiles and any refusal. The host passes the ROOM it has
   * left as `maxFiles`. A marked upload (`mark`) is not handed off. Optional; existing callers are unaffected.
   */
  handOff?: (rawFile: File, r2Ref: string) => void;
  /**
   * 📂 Files the person ALREADY chose through a door outside this widget — a hero's "Upload", Shop's Cover / Logo
   * menus' "Upload photo" (owner 9 Nov: *"Upload is upload on files not go to a page"*). Fed ONCE, on mount, through
   * the same `handleFiles` door a pick here uses (its checks, its room, the watermark, the QR guard, compression).
   * Optional; existing callers are unaffected.
   */
  pickedFiles?: readonly File[] | null;
  /**
   * 🥧 The figure this component already prints for the upload in flight (0–100, from `xhr.upload` progress), handed
   * up as is — null when nothing is in flight. For a parent that draws the same number elsewhere (the Maker's style
   * card pie, owner 2026-10-08). Never a second measurement, never a request. Optional; existing callers are unaffected.
   */
  onProgress?: (pct: number | null) => void;
  /** Filled with "stop what is in flight" (the same stop as the row's own ✕) — for a parent whose own control cancels. */
  cancelRef?: { current: (() => void) | null };
  /**
   * 🚧 Is a file on its way — picked and being prepared (compressed, signed), or in flight? True from the pick until
   * the last one has landed or failed. For a parent that must not let the uploader be CLOSED meanwhile (a pop that
   * unmounts it would drop the file — the Love Story's photo slots, 2026-10-08). The same two windows this component
   * already guards a form's submit with (`busyRef` + `inFlight`); never a request. Optional; existing callers are
   * unaffected.
   */
  onBusy?: (busy: boolean) => void;
  /**
   * Every file of this pick that did not go up, each in its own words, told whole each time one is added ([] when a new
   * pick starts). For a parent that draws this widget again once the good files are in, which would wipe the words.
   */
  onRefused?: (says: string[]) => void;
  /**
   * 🚫 A FILE THAT DID NOT UPLOAD STAYS, SAYING SO (`gallery` only). Given these words ("Couldn't upload this
   * photo."), a refused, broken or stalled upload leaves a tile in the grid that says them, with **Try again** (the
   * same file, sent again) and ✕ — instead of the tile vanishing and one shared line above. Nothing of it joins the
   * value, and `onBusy` goes false. The server's own reason, when it gave one meant for the person (too large, the
   * allowance is full), is still shown. Optional; without it every caller behaves as before.
   */
  failedSays?: string;
  /** How long nothing may move before an upload is declared dead. Default 45 s (`UPLOAD_STALL_MS`). */
  stallMs?: number;
  /**
   * A stand-in for storage, with `sendToStorage`'s own shape (`lib/upload-send.ts`). ONLY the dev lab passes one (it
   * has no storage to send to); production never does, and `lib/a-refused-upload-says-so.test.ts` holds that.
   */
  send?: UploadSend;
  /**
   * A few words drawn along the foot of a finished `gallery` tile, by its stored ref — or null for none. For a file
   * that is not this field's own to change ("From Our engagement": a photo picked from another event). Words, not
   * an icon — they are also what a screen reader says. Optional.
   */
  tileNote?: (r2Ref: string) => string | null;
  /**
   * Optional async validator run AFTER the size/MIME checks and BEFORE the
   * upload starts. Return an error string to reject the file (shown to the
   * user, upload skipped) or null to accept. Fail-open: if the validator
   * itself throws, the upload proceeds — validators gate content rules (e.g.
   * a video duration cap), they must never brick the upload path.
   */
  validateFile?: (file: File) => Promise<string | null>;
  /** Optional label rendered above the dropzone. */
  label?: string;
  /** Optional help text shown under the dropzone. */
  help?: string;
  /** Disables uploads, used when the parent is reset/saving. */
  disabled?: boolean;
  /**
   * Visual variant — `square` is good for logos, `wide` for evidence,
   * `gallery` for a set of pictures the uploader is meant to LOOK at.
   *
   * ⚠ `gallery` REVERSES a decision recorded a few lines below in
   * `isSingleImagePreview`: *"`!multiple` because a gallery needs a scannable
   * list, not N hero images."* That reasoning held while the only multi-file
   * fields were evidence lanes, where the filename is the thing you scan.
   * Owner, 2026-09-08, looking at three uploaded showcase photos rendered as
   * filename rows: *"we want gallery type icon and same to video."* For a
   * vendor's own showcase the PICTURE is the thing being checked — whether the
   * right shot went up, whether the crop works — and a filename cannot answer
   * either question.
   *
   * It is a third variant rather than a second boolean for the same reason
   * `roundPreview` was reused above: two flags describing one picture drift
   * into disagreeing about it.
   */
  variant?: 'square' | 'wide' | 'gallery';
  /**
   * The picture IS the evidence — show the finished single upload at the size
   * of the field it replaces, not as a 48px thumbnail in a filename row.
   *
   * Owner, live on the vendor payment run, 2026-09-20: *"when i upload a photo,
   * i cannot see it. it is too small. let's make it easy to see?"* — about a
   * RECEIPT, on a `wide` field, where the rule below deliberately keeps rows
   * because *"a filename is what you scan"*. That rule is right for the lane it
   * was written for (a dispute's four documents, a contract) and wrong for a
   * payment proof: nobody checks a receipt by its filename, and the reference
   * number on it is what the other side will refuse the payment over.
   *
   * ⚖ AN OPT-IN, NOT A NEW DEFAULT. Twenty-odd `wide` fields in this app are
   * genuine evidence lists; flipping `wide` wholesale would have re-laid-out
   * every one of them to answer a complaint about three. Same shape of promise
   * the owner already has on the Setnayan checkout, which grew its own preview
   * on 2026-08-21 for the identical reason (app/pay/[reference]).
   */
  bigPreview?: boolean;
  /**
   * Show the finished upload as a CIRCLE (owner 2026-08-10: "Profile Logo must
   * be cropped to a round image").
   *
   * Opt-in rather than applied to every `square` field, because `square` is also
   * used for evidence photos and government IDs where a circular crop would hide
   * the corners of a document — the part that carries the seal.
   */
  roundPreview?: boolean;
  /**
   * The words inside an EMPTY round slot (`roundPreview`). Defaults to "Add your logo" — the shop logo's own
   * words, unchanged. A PERSON's photo never passes through here: it draws as `row` (below), which says "Your
   * photo". Before 2026-10-21 every round slot said "logo", including the first-run "How should we call you?"
   * card, about the person's own face.
   */
  slotSays?: string;
  /**
   * 📐 THE PHOTO ROW (owner 2026-10-21: "i noticed some misalignment where they upload their first profile
   * photo"; approved prototype `first_run_you_and_next_steps_2026-10-21.html` §1).
   *
   * MEASURED before: the You card put this widget in a 96 px column, but the round slot is a 160 px circle and
   * the picture 132 — both spilled 64 / 36 px into the Display name beside it, the name box shrank to 167 px and
   * cut its own placeholder, and the circle told a person "Add your logo".
   *
   * With `row`, a round single-file field draws as ONE row: a 72 px circle — the one thing you press, the only
   * frame on the row — beside plain words: `title`, then what is true now —
   *   empty     "<help> · PNG, JPG or WEBP · up to N MB"
   *   chosen    "Not saved yet — <unsavedHint>" · Remove
   *   uploading the circle is the progress ring over the dimmed picture · "Uploading · N% · size" · Cancel
   *   refused   the circle turns terracotta-dashed · "Tap the circle to try another file", the reason under the row
   *   saved     "Saved" · Remove
   * Nothing else is drawn (no formats line under, no filename rows, no help line): the row is the whole widget,
   * and it is never wider than its column — the circle is 72 and the words wrap (`min-w-0`).
   * The class names let the host card speak in its own type (the You card's label / hint / link).
   */
  row?: { title: string; titleClassName?: string; hintClassName?: string; actionClassName?: string };
  /**
   * Apply the SETNAYAN watermark to each uploaded image before sending it
   * to R2. Per owner directive 2026-05-21: all photos posted on the app
   * get auto-watermarked EXCEPT event photos. Vendor marketplace photos
   * MUST be watermarked. Non-image files (PDFs etc.) are passed through
   * untouched even when this is true.
   */
  watermark?: boolean;
  /**
   * THE SEAL AND PLATE (owner-approved 2026-11-04 · supplier_photo_mark, A).
   *   'supplier' — a supplier photo or clip: the shop's mark (Setnayan only, or
   *                Setnayan Verified + shop + address + logo coin), read on the
   *                SERVER for the shop `pathPrefix` names (`vendors/<id>/…`) —
   *                never from props. Photos also leave a PRIVATE clean copy,
   *                paired in supplier_photo_originals for re-marking. A clip is
   *                burned during the 720p encode.
   *   'setnayan' — Setnayan only (the admin's catalogue samples).
   * Takes precedence over `watermark`. FAIL-CLOSED: any failure refuses the
   * upload with Try again; nothing goes up unmarked.
   */
  mark?: 'supplier' | 'setnayan';
  /**
   * THE FRAME STEP (Photo Frame Template, owner-approved 2026-11-04). With a
   * `frame`, every picked photo (and a marked clip) opens `<FrameStep>` before it
   * goes up: drag to move, pinch to zoom inside this shape, live `previews` of
   * where it shows, "Looks good" to keep it. The framing is stored in the
   * object's own name (`lib/photo-frame.ts`), the mark is stamped inside the
   * frame, and tapping the uploaded tile re-opens the step to edit in place.
   * No `frame` = no Frame step (evidence, verification, posters — and the round
   * logo / profile picture, which `PictureFrameControl` frames, owner 7 Nov).
   */
  frame?: FrameShape;
  /** Which places the Frame step previews (required with `frame`). */
  previews?: FramePreviews;
  /**
   * Auto-compress uploaded VIDEOS to a streaming-friendly size in the browser
   * (ffmpeg.wasm) before they go to R2. Phone exports are often ~25 Mbps / >100 MB
   * — too heavy to stream, so the clip stalls on playback. With this on, a video
   * is transcoded to ≤1080p H.264/AAC + faststart first. Best-effort: if the
   * browser can't run it (or anything fails), the original uploads unchanged.
   * Non-video files are untouched. Off by default — existing callers unaffected.
   */
  compressVideo?: boolean;
  /**
   * Auto web-optimize uploaded IMAGES in the browser (canvas downscale +
   * re-encode) before they go to R2 — a JPEG/WebP capped on its longest edge,
   * so only a light, compressed object ever lands on R2. Best-effort: if the
   * browser can't run it (or anything fails), the original uploads unchanged.
   * Non-image files (video/PDF) are untouched. Off by default — existing
   * callers unaffected. Mirrors the client-side `compressVideo` pass.
   */
  compressImage?: boolean;
  /**
   * The longest edge, in pixels, `compressImage` shrinks to — the compressor's own default when unset. The countdown
   * video asks for about 1600: a print is never wider than that on a 1920 screen.
   */
  compressMaxEdge?: number;
  /**
   * Hard duration cap (seconds) enforced by the `compressVideo` ffmpeg pass
   * (`-t` output trim). The BACKSTOP behind a duration `validateFile`: the
   * <video>-metadata probe fails open on codecs the browser can't read, but
   * ffmpeg demuxes the container regardless, so an unprobeable over-length
   * clip still comes out trimmed. Only meaningful with `compressVideo`.
   */
  maxVideoDurationS?: number;
  /**
   * Video encode preset for the `compressVideo` pass (`lib/video-compress.ts`).
   * Omitted/`'quality'` is the original Save-the-Date behaviour (preserve
   * resolution up to 4K, CRF 21) — existing callers unaffected. `'maker'` is
   * the Event Hub Maker's 1080p/CRF 23/faststart theme-loop setting
   * (DECISION_LOG 2026-09-25). Ignored when `compressVideo` is false.
   */
  videoCompressProfile?: 'quality' | 'maker';
  /**
   * `'maker'` profile only: strips the clip's audio entirely (`-an`) — for a
   * clip used as a BACKGROUND. Omitted/`false` keeps a small audio track — a
   * clip placed as CONTENT. Ignored by every other profile.
   */
  videoSilent?: boolean;
  /**
   * QR-in-media integrity guard (owner-locked 2026-07-03): reject a picked
   * image/video that contains a QR code targeting a vendor-funnel URL
   * (/vendor-invite/, /vendor/lock/ — directly or via a shortener resolved
   * server-side). Set on VENDOR-WEBSITE media uploads (portfolio, logo,
   * service showcase). A serializable boolean so server components can enable
   * it; the validator itself is lazy-loaded client code. Composes with
   * `validateFile` (runs after it). Fail-open like every validator here — the
   * authoritative gate for images is the save-time server scan.
   */
  qrGuard?: boolean;
  /**
   * Song guard (2026-10-08): reject a picked audio file that will not play on
   * every phone — an .m4a holding Opus (what the music generator exports) is
   * silent on some iPhones, and nothing but the file's own bytes says so. Set
   * on every upload that becomes an Event Hub's song. A serializable boolean,
   * like `qrGuard`, so a server component can turn it on; the reader is
   * lazy-loaded (`lib/audio-guard-client.ts`) and runs after `validateFile`.
   * The refusal is the widget's own error line, in place. Fail-open.
   */
  audioGuard?: boolean;
  /**
   * A way forward that rides ON a refusal line (batch 7 R3, 2026-10-16): when the error the widget shows
   * contains `when` (the server's own sentence — e.g. the media allowance's ◆ Pro mention), the link sits inside
   * that same alert, so a couple refused below the meter's "full" still reads Unlock Pro where they were refused.
   * 12 px words, pressed at 44+ (`.sn-hit`).
   */
  refusalLink?: { when: string; href: string; label: string } | null;
  /**
   * 🖼 THE PICTURE IS DRAWN ABOVE (owner 7 Nov, prototype v21, the logo step): a round single-file field whose
   * picture a framing circle (`PictureFrameControl`) already shows. Once a picture is in, this widget draws NO
   * second picture and no "Saved" line (the framer says "✓ Saved") — only ONE row of pills:
   *   `[🖼 <replace>]` opens the picker; the new file REPLACES the old one when it lands (the old stays until then)
   *   `[🗑 Remove]`    red words (`tone="danger"`), beside Replace, never alone on a list row
   * Empty, it is the round slot as before; uploading, the in-flight row as before. Needs `roundPreview` +
   * `variant="square"` + single; ignored otherwise. Held by app/open-shop/the-logo-is-framed-by-hand.test.ts.
   */
  pills?: { replace: string };
  /**
   * 🖼 THUMB + PILL (owner 7 Nov, makers prototype § 3 — the service card's cover): a square, single image field
   * drawn as ONE row — a 64 px rounded thumb (dashed while empty, the picture once in) beside one shipped
   * `ActionButton` pill: `[⬆ <add>]` while empty, `[🖼 <replace>]` once a file is in. The next file REPLACES the
   * one there when it lands (the old stays until then). No big drop box, no filename row, no second picture.
   * Uploading: the thumb dims under a spinner and the words say "Uploading · N%" with Cancel. A refusal is the
   * widget's own alert line, as before. Needs `variant="square"`, single, not `roundPreview`; ignored otherwise.
   * ⚠ Sibling of `pills` on open PR #7351 (round logo + framer above) — fold the two together once both merge.
   * Held by app/vendor-dashboard/services/the-cover-is-a-thumb-and-a-pill.test.ts.
   */
  thumb?: { add: string; replace: string };
  /**
   * 🖼 THE GALLERY IS THE WHOLE FIELD (owner 2026-11-13 — the Card Maker's photos; approved drawing
   * `prototypes/card_maker_gallery_upload_2026-11-13/`). `variant="gallery"` + `multiple` only; ignored otherwise.
   * With it the grid is everything the widget draws:
   *   · the finished tiles in the host's `order` (refs not in it yet follow, in upload order), the first wearing
   *     `leadTag` ("Primary");
   *   · a tap on a finished tile calls `onTap(ref)` — the host opens its own sheet; no ✕ and no re-frame on the tile;
   *   · the ADD TILE is the grid's last cell (a rounded square with ImagePlus, named `addLabel`), and it is gone at
   *     `maxFiles` — no drop box, no formats line (that copy belongs in the host's ⓘ);
   *   · `handle.current.remove(ref)` drops a finished photo and hands back its undo (it returns where it stood).
   * The 0–100 pie, the 45 s stall watchdog and the failed tile (`failedSays`) are the shipped ones, unchanged.
   * Held by app/vendor-dashboard/services/the-card-photos-are-one-gallery.test.ts.
   */
  tiles?: {
    order: readonly string[];
    leadTag: string;
    onTap: (r2Ref: string) => void;
    addLabel: string;
    handle?: { current: GalleryTilesHandle | null };
  };
};

/** What a `tiles` host may ask of the grid (`FileUploadBaseProps.tiles`). */
export type GalleryTilesHandle = {
  /** Drop the finished photo with this ref. Returns its undo (puts it back where it stood), or null when it is not here. */
  remove: (r2Ref: string) => (() => void) | null;
};

/**
 * The form binding is ALL-OR-NOTHING. A widget that feeds a form (`name`)
 * must say what happens to a fresh upload, because "Not saved yet — press
 * Save below" was a lie on every page whose button is not called Save.
 *
 *   • `unsavedHint: string` — the tail after "Not saved yet — ", naming the
 *     real control: "press Done below", "it goes in when you open your shop".
 *   • `unsavedHint: null` — the parent saves the upload ITSELF on change (a
 *     transition, an auto-submit on close) and shows its own Saving…/error,
 *     so the widget makes no claim at all about a fresh item.
 *
 * A widget with no `name` feeds no form; there is nothing to save and the
 * hint is refused by the type. `lib/upload-unsaved-line.ts` is the decision;
 * `the-upload-names-its-button.test.ts` walks every mount in the tree.
 */
export type FileUploadFormBinding =
  | { name: string; unsavedHint: string | null }
  | { name?: undefined; unsavedHint?: undefined };

export type FileUploadProps = FileUploadBaseProps & FileUploadFormBinding;

const DEFAULT_TYPES = ['image/png', 'image/jpeg', 'image/webp'];


/**
 * How long an upload may move ZERO bytes before it is declared dead.
 *
 * Not a total-duration cap — see `lib/stall-watchdog.ts`. 45s is long
 * enough to ride out a phone changing cell or a slow TLS handshake, and short
 * enough that nobody sits watching a spinner that will never move.
 */
const UPLOAD_STALL_MS = 45_000;

/**
 * How long to wait for R2 to ANSWER, once every byte has been handed to the
 * network stack.
 *
 * 🔑 THIS IS A SEPARATE CLOCK, AND LEAVING IT OUT WAS A REAL BUG. `upload`
 * progress events stop permanently the moment the body is written, so after
 * that point nothing could ever re-arm the transfer-silence watchdog — and its
 * 45s became a fixed TOTAL-DURATION cap on the server's reply, the very thing
 * `stall-watchdog.ts` says it refuses to be. On a slow uplink with a large file
 * (the save-the-date picker allows 300 MB) the bar reached 100%, the send
 * buffer and R2's commit took longer than 45s, and a healthy, essentially
 * finished upload was aborted with "check your connection" — advice that was
 * wrong twice: the connection was fine, and re-picking re-sends the same bytes.
 *
 * ⚠ The verification that missed it is worth recording: the only real-world
 * check was a 171 KB file completing in ~1s — the one size that CANNOT show
 * this, because its tail is instant.
 *
 * Still bounded, so a genuinely hung response resolves instead of spinning
 * forever: five minutes, not infinity.
 */
const UPLOAD_RESPONSE_MS = 300_000;

/**
 * A `gallery` tile's ✕ — a 44 px ROUND target in the tile's corner, carrying a 24 px disc. (A bare 24 px button is
 * stretched into a tall oval by the app's 44 px button floor — controller, 2026-10-08, on the Love Story's slots.)
 */
const TILE_X = 'absolute right-0 top-0 flex h-11 w-11 items-start justify-end rounded-full p-1.5 text-ink/70 hover:text-danger-700';
const TILE_X_DISC = 'flex h-6 w-6 items-center justify-center rounded-full bg-cream/90';
/** The `tiles` add tile's box (`variant="gallery"` + `tiles`): a rounded square, the raised fill, ImagePlus centred. */
const ADD_TILE = 'flex h-full w-full cursor-pointer items-center justify-center rounded-xl border bg-white text-ink/70 transition-colors dark:bg-ink/5'; // no-card-ok: the add tile's own class — a <label> control

type UploadedItem = {
  /** Local-only ID for React keys + cancellation. */
  id: string;
  /** The r2Ref string we'll persist (`r2://bucket/key`). */
  r2Ref: string;
  /** Presigned display URL (24h TTL) used for the preview thumbnail. */
  displayUrl: string;
  /** Original filename for accessible labelling. */
  filename: string;
  /** MIME type so we can render an icon for non-image refs (PDF). */
  contentType: string;
};

type InFlightItem = {
  id: string;
  filename: string;
  contentType: string;
  size: number;
  progress: number; // 0..100
  /** Stops this upload (`UploadRun.cancel`) — null until its run has started. */
  stop: (() => void) | null;
};

/** A file that did not upload, kept as a tile so it can be tried again (`failedSays`). Never part of the value. */
type FailedItem = { id: string; file: File };

function isImage(contentType: string): boolean {
  return contentType.startsWith('image/');
}

function isVideo(contentType: string): boolean {
  return contentType.startsWith('video/');
}

function isAudio(contentType: string): boolean {
  return contentType.startsWith('audio/');
}

function bytesToHuman(bytes: number): string {
  if (bytes < 1024) return `${formatCount(bytes)} B`;
  if (bytes < 1024 * 1024) return `${formatCount(bytes / 1024, 1)} KB`;
  return `${formatCount(bytes / 1024 / 1024, 1)} MB`;
}

/**
 * Best-effort filename inference from an r2Ref string. Used to label the
 * `currentValue` thumbnails on mount when we don't have a separate filename
 * stored. Falls back to "Existing file" if the suffix lookup fails.
 */
export function filenameFromRef(value: string): string {
  if (value.startsWith('r2://')) {
    const rest = value.slice('r2://'.length);
    const slash = rest.indexOf('/');
    if (slash > 0) {
      const key = rest.slice(slash + 1);
      const baseName = key.split('/').pop() ?? '';
      // Object keys are `${prefix}/${uuid}-${origname}`. Strip the UUID
      // prefix when present. (7 Nov 2026: this used to test the FIRST dash's
      // index for 36 — but a UUID's own first dash is at 8, so it never
      // stripped, and every saved file was labelled "<uuid>-<name>".)
      if (
        baseName.charAt(36) === '-' &&
        /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(baseName.slice(0, 36))
      ) {
        // A framed photo is stored under its framing (`framingStem`), which is ours to read, not a name to show.
        return baseName.slice(37).replace(/^fr-\d+-\d+-\d+-\d+x\d+/, 'Photo') || 'Existing file';
      }
      return baseName || 'Existing file';
    }
  }
  try {
    const url = new URL(value);
    return url.pathname.split('/').pop() || 'Existing file';
  } catch {
    return 'Existing file';
  }
}

function contentTypeFromRef(value: string): string {
  const lower = value.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.heic') || lower.endsWith('.heif')) return 'image/heic';
  if (lower.endsWith('.avif')) return 'image/avif';
  // Video refs must NOT fall through to the image default — an <img> can't
  // decode MP4, so a seeded video currentValue would render a broken glyph.
  // video/* routes the Thumbnail to its icon fallback instead.
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.webm')) return 'video/webm';
  // Audio has the SAME defect video had, and it was live: an .mp3 fell through
  // to the JPEG default, isImage() passed, and Thumbnail rendered
  // <img src="…mp3"> — a broken-image glyph next to the onboarding track on
  // /admin/ugat?tab=onboarding. Found 2026-08-05.
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.m4a')) return 'audio/mp4';
  if (lower.endsWith('.aac')) return 'audio/aac';
  if (lower.endsWith('.ogg') || lower.endsWith('.oga')) return 'audio/ogg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  // Default to JPEG — most legacy logos are JPEG/PNG; misclassifying lets
  // the thumbnail still render through the <img> tag.
  return 'image/jpeg';
}

export function FileUpload({
  bucket,
  pathPrefix,
  multiple = false,
  pickOneAtATime = false,
  maxFiles,
  limitMessage,
  maxSizeMB = 5,
  acceptedTypes = DEFAULT_TYPES,
  name,
  currentValue,
  initialDisplayUrls,
  onChange,
  onFilePicked,
  handOff,
  pickedFiles = null,
  validateFile,
  label,
  help,
  disabled = false,
  variant = 'square',
  bigPreview = false,
  roundPreview = false,
  slotSays = 'Add your logo',
  row,
  watermark = false,
  mark,
  frame,
  previews,
  compressVideo = false,
  compressImage = false,
  compressMaxEdge,
  maxVideoDurationS,
  videoCompressProfile,
  videoSilent = false,
  qrGuard = false,
  audioGuard = false,
  unsavedHint,
  onProgress,
  cancelRef,
  onBusy,
  onRefused,
  failedSays,
  stallMs,
  send,
  tileNote,
  refusalLink,
  pills,
  thumb,
  tiles,
}: FileUploadProps) {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [items, setItems] = useState<UploadedItem[]>([]);
  const [inFlight, setInFlight] = useState<InFlightItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  /** In a sheet the line lands under the fold: a refused file looked like nothing had happened. */
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: 'nearest' });
  }, [error]);
  /** The photo row's dimmed picture while its upload is on the way (`row`) — this device's own copy, never sent. */
  const [rowLocal, setRowLocal] = useState<string | null>(null);
  useEffect(() => () => {
    if (rowLocal) URL.revokeObjectURL(rowLocal);
  }, [rowLocal]);
  /** Files that did not upload, kept as tiles (`failedSays`). */
  const [failed, setFailed] = useState<FailedItem[]>([]);
  /* ── THE FRAME STEP: one at a time, in pick order (a multi-pick queues). ── */
  type FramedPick = { framing: Framing; size: { width: number; height: number } };
  const [framePrompt, setFramePrompt] = useState<{
    src: string;
    isVideo: boolean;
    initial: Framing | null;
    reopened: boolean;
    mark: import('@/lib/watermark').PhotoMarkInput | null;
    resolve: (v: FramedPick | null) => void;
  } | null>(null);
  const frameQueue = useRef<Promise<unknown>>(Promise.resolve());
  /** The picked file behind each uploaded tile, for re-framing in this visit without a round trip. */
  const rawById = useRef(new Map<string, File>());
  const askFraming = (
    file: File,
    isVid: boolean,
    initial: Framing | null,
    reopened: boolean,
    markFor: import('@/lib/watermark').PhotoMarkInput | null,
  ) => {
    const next = frameQueue.current.then(
      () =>
        new Promise<FramedPick | null>((resolve) => {
          if (!isMountedRef.current) return resolve(null);
          const src = URL.createObjectURL(file);
          setFramePrompt({
            src,
            isVideo: isVid,
            initial,
            reopened,
            mark: markFor,
            resolve: (v) => {
              setFramePrompt(null);
              URL.revokeObjectURL(src);
              resolve(v);
            },
          });
        }),
    );
    frameQueue.current = next.catch(() => null);
    return next;
  };
  // In-browser video optimisation (ffmpeg.wasm) runs BEFORE the upload; this
  // surfaces a labelled progress bar while it works. null = not optimising.
  const [optimizing, setOptimizing] = useState<{ label: string; pct: number } | null>(null);
  const isMountedRef = useRef(true);
  // The host's hand-off, read at landing time so an upload started before a re-render still reaches today's host.
  const handOffRef = useRef(handOff);
  handOffRef.current = handOff;
  // TRUE for the whole synchronous+async critical section of a handleFiles
  // batch — validation (validateFile / qrGuard) AND video compression AND
  // presign, i.e. everything BEFORE each file is registered in `inFlight`
  // (uploadOne is fire-and-forget on the XHR, so once it returns the item is
  // in-flight and `atCapacity` is accurate again). New picks during this window
  // are refused WITH feedback: they'd otherwise start a second handleFiles whose
  // closure captured a STALE `items+inFlight` count (0), racing a duplicate
  // upload — in single-file mode the last-finished XHR wins and the loser is an
  // orphaned R2 object. Covering only the validator sub-window (the prior fix)
  // left the far longer compression window open.
  const busyRef = useRef(false);
  /** What was refused since the last fresh pick: ALL of it is said — the second refusal used to replace the first. */
  const refused = useRef<string[]>([]);
  const refusedNamed = useRef<string[]>([]);
  const tellRefused = useRef(onRefused);
  tellRefused.current = onRefused;
  const refuse = (says: string, which?: string) => {
    refused.current = [...refused.current, says];
    setError(refused.current.join(' '));
    // Told to the parent WITH the file's name: "Network error." says nothing of which one, once the tiles are gone.
    refusedNamed.current = [...refusedNamed.current, which && !says.includes(which) ? `${which}: ${says}` : says];
    tellRefused.current?.(refusedNamed.current);
  };
  /** `busyRef`'s window, as state — only so `onBusy` hears it open and close. */
  const [preparing, setPreparing] = useState(false);
  /** The root node, used only to find the enclosing <form>. */
  const rootRef = useRef<HTMLDivElement>(null);
  /** Set when a submit was refused, so the refusal is never silent. */
  const [blockedSubmit, setBlockedSubmit] = useState(false);

  /**
   * ⚠ SAVE MUST NOT OUTRUN THE UPLOAD — this was live data loss.
   *
   * The hidden inputs that carry the value into the parent form are emitted
   * from `items` (finished uploads) only; an upload still in `inFlight` has no
   * input. In SINGLE-FILE mode `atCapacity` also means the dropzone only opens
   * once `items` is empty — so replacing a photo is necessarily
   * remove-then-add, and a submit in the gap posted **nothing**.
   *
   * On /dashboard/profile that reached `nullIfBlank(null)` and wrote NULL, then
   * redirected to `?saved=1`, so the screen said **"Saved."** while the person's
   * photo had just been deleted AND the replacement never landed. Both losses,
   * one click, cheerful confirmation. Reachable by construction, not bad luck.
   *
   * The refusal lives here rather than on each parent's submit button because
   * every consumer of this component has the same gap, and because the parents
   * are server components whose buttons cannot see this state.
   *
   * 🔑 IT REFUSES OUT LOUD. A guard that blocks in silence is indistinguishable
   * from one that passed — the person would press Save, see nothing happen, and
   * press it again.
   */
  useEffect(() => {
    if (inFlight.length === 0) return;
    // ownerFormOf, not closest('form'): inside a portaled sheet (the service-card
    // maker's) closest() finds no form and this guard used to switch itself off.
    const form = ownerFormOf(rootRef.current);
    if (!form) return;
    const refuse = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      setBlockedSubmit(true);
    };
    form.addEventListener('submit', refuse, { capture: true });
    return () => form.removeEventListener('submit', refuse, { capture: true });
  }, [inFlight.length]);

  // Clear the notice once the upload lands, so it never lingers as a false alarm.
  useEffect(() => {
    if (inFlight.length === 0 && blockedSubmit) setBlockedSubmit(false);
  }, [inFlight.length, blockedSubmit]);

  // We need to seed `items` from `currentValue` on mount AND any time
  // `currentValue` changes (e.g. server re-renders with new defaults after
  // the parent form submits). The seed only fills slots not already
  // represented in `items` — uploads added in this session win.
  useEffect(() => {
    if (!currentValue) return;
    const initial = (
      Array.isArray(currentValue) ? currentValue : [currentValue]
    )
      .filter((v): v is string => typeof v === 'string' && v.length > 0)
      .map(
        (v): UploadedItem => ({
          id: `seed-${v}`,
          r2Ref: v,
          // Legacy http(s) values are their own display URL. For r2:// refs
          // we rely on the parent's resolved map; absent a hit, the
          // thumbnail falls back to the file-icon placeholder which still
          // makes the row useful (filename + remove button).
          displayUrl:
            initialDisplayUrls?.[v] ?? (v.startsWith('r2://') ? '' : v),
          filename: filenameFromRef(v),
          contentType: contentTypeFromRef(v),
        }),
      );
    if (initial.length > 0) {
      setItems((prev) => (prev.length === 0 ? initial : prev));
    }
    // currentValue is intentionally not in the dep array beyond the first
    // pass — we don't want a parent re-render to wipe in-session uploads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // 🔑 SET ON MOUNT, not only cleared on unmount. In development React's Strict Mode runs every effect's
    // cleanup once straight after mounting; a flag that is only ever cleared stayed false for the component's
    // whole life, so every `if (isMountedRef.current)` below was skipped — a refused upload left its tile at 0%
    // beside a spinner for ever, and one that landed was never shown (owner, 2026-10-08, on the local copy:
    // "it does not upload").
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      // Abort any in-flight XHRs so a router navigation doesn't leave a
      // half-finished PUT pinging in the background.
      for (const item of inFlight) item.stop?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* 🥧 The parent hears the printed figure of the upload in flight, and holds its stop (see the props). */
  const flyingPct = inFlight.length > 0 ? inFlight[0]!.progress : null;
  const tellProgress = useRef(onProgress);
  tellProgress.current = onProgress;
  useEffect(() => {
    tellProgress.current?.(flyingPct);
  }, [flyingPct]);
  /* 🚧 …and whether anything is on its way at all (see `onBusy`). */
  const onItsWay = preparing || inFlight.length > 0;
  const tellBusy = useRef(onBusy);
  tellBusy.current = onBusy;
  useEffect(() => {
    tellBusy.current?.(onItsWay);
  }, [onItsWay]);
  useEffect(() => {
    if (!cancelRef) return;
    cancelRef.current = () => {
      for (const item of inFlight) cancelInFlight(item.id);
    };
    return () => {
      cancelRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `cancelInFlight` is this render's own
  }, [cancelRef, inFlight]);

  const acceptAttr = useMemo(() => acceptedTypes.join(','), [acceptedTypes]);
  const maxBytes = maxSizeMB * 1024 * 1024;
  const effectiveMaxFiles = multiple ? (maxFiles ?? 10) : 1;
  /** `pills`: the picture is drawn by a framing circle above; this widget is the Replace · Remove row (see the prop). */
  const pillMode = pills != null && roundPreview && variant === 'square' && !multiple;
  /** `thumb`: a square single image drawn as thumb + one pill (see the prop). */
  const thumbMode = thumb != null && variant === 'square' && !multiple && !roundPreview;

  // Memoize the emit so we don't blast the parent with onChange calls on
  // every progress tick — we only emit when `items` (the persisted set)
  // changes.
  const emitChange = useCallback(
    (next: UploadedItem[]) => {
      if (!onChange) return;
      if (multiple) {
        onChange(next.map((i) => i.r2Ref));
      } else {
        onChange(next[0]?.r2Ref ?? null);
      }
    },
    [multiple, onChange],
  );
  /* 📣 THE PARENT IS TOLD AFTER THE SET, NEVER INSIDE IT (Maker walk F2, 2026-10-12). `onChange` was called from
     inside a `setItems` updater — which React runs WHILE RENDERING this component — so a parent that sets its own
     state in `onChange` was updated during this render ("Cannot update a component (StageTools) while rendering
     FileUpload"), and React's development double-run of the updater told it twice (one upload, two RSVP picture
     lines — #6483 had to guard by hand). An updater now only records what to say; this effect says it ONCE, after
     the commit — so two uploads landing together are one change, told whole. */
  const toSay = useRef<UploadedItem[] | null>(null);
  useEffect(() => {
    const next = toSay.current;
    if (!next) return;
    toSay.current = null;
    emitChange(next);
  }, [items, emitChange]);

  const handleFiles = useCallback(
    async (selected: FileList | File[]) => {
      if (disabled) return;
      // Refuse — WITH feedback, not silently — a new batch that arrives while a
      // prior batch is still in its pre-inFlight critical section (validation /
      // compression / presign). Returning silently would drop a legitimate
      // second drop; blocking is what keeps the stale-count duplicate-upload
      // race closed for the whole window, not just validation.
      if (busyRef.current) {
        setError('Still preparing your last file — give it a moment, then add the next.');
        return;
      }
      const picked = Array.from(selected);
      if (picked.length === 0) return;
      setError(null);
      // A fresh pick, with nothing of the last one still on its way: its refusals start clean.
      if (inFlight.length === 0 && refused.current.length > 0) {
        refused.current = [];
        refusedNamed.current = [];
        tellRefused.current?.([]);
      }
      const files = pickOneAtATime ? picked.slice(0, 1) : picked;
      if (pickOneAtATime && picked.length > 1) setError('One at a time — the first one was added. Event Plus adds many at once.');

      // 🖼 `pills` / `thumb`: a single picture is REPLACED by the next one (it lands as `[completed]`), so it takes no slot.
      const currentCount = (pillMode || thumbMode ? 0 : items.length) + inFlight.length;
      const slotsLeft = Math.max(0, effectiveMaxFiles - currentCount);
      if (slotsLeft === 0) {
        setError(
          multiple
            ? (limitMessage ?? `Already at the ${effectiveMaxFiles}-file limit. Remove a file to add a new one.`)
            : 'Already have one file. Remove it to replace.',
        );
        return;
      }
      const toUpload = files.slice(0, slotsLeft);
      if (toUpload.length < files.length) {
        refuse(
          `Only the first ${formatCount(toUpload.length)} file${toUpload.length === 1 ? '' : 's'} will upload — ${limitMessage ?? `limit is ${effectiveMaxFiles}.`}`,
        );
      }

      busyRef.current = true;
      setPreparing(true);
      try {
        for (const file of toUpload) {
          // Client-side validation. The server runs this same set in the
          // presign route — this is for fast feedback.
          //
          // 🔑 COMPRESS FIRST, THEN CHECK (DECISION_LOG 2026-09-25). A raw
          // phone photo/video is routinely LARGER than `maxSizeMB` and shrinks
          // well under it once `compressImage`/`compressVideo` runs — so a
          // file this component is about to compress is never rejected on its
          // RAW size here. `uploadOne` re-checks `maxBytes` AFTER compression,
          // against the bytes that actually reach R2. A file this instance
          // does NOT compress (the flag is off, or the type doesn't match) is
          // still checked here, exactly as before — there is no "after" size
          // to defer to.
          const willCompress =
            (compressImage && isImage(file.type)) ||
            (compressVideo && isVideo(file.type));
          if (!willCompress && file.size > maxBytes) {
            refuse(
              `${file.name} is ${bytesToHuman(file.size)} — max ${formatCount(maxSizeMB)} MB.`,
            );
            continue;
          }
          if (file.type && !acceptedTypes.includes(uploadTypeOf(file.type))) {
            refuse(
              `${file.name} can’t be used here. Choose a ${typeWordsOf(acceptedTypes)} file.`,
            );
            continue;
          }

          // Optional content-rule validator (e.g. a video duration cap). An
          // error string rejects the file; a validator crash fails OPEN so a
          // broken metadata read can never brick the upload path. Surface the
          // existing `optimizing` strip while it awaits.
          if (validateFile || qrGuard || audioGuard || isImage(file.type)) {
            let problem: string | null = null;
            setOptimizing({ label: `Checking ${file.name}…`, pct: 0 });
            try {
              // A file that only calls itself a photo is refused before it is sent: it would draw broken for every guest.
              if (isImage(file.type)) {
                const { validateOpensAsPicture } = await import('@/lib/picture-guard-client');
                problem = await validateOpensAsPicture(file);
              }
              if (!problem && validateFile) problem = await validateFile(file);
              // QR-in-media guard composes AFTER the caller's validator: reject
              // vendor-funnel QR codes embedded in website media. Lazy import so
              // jsQR never loads for the (majority) uploads without the guard.
              if (!problem && qrGuard) {
                const { validateNoVendorQrInFile } = await import(
                  '@/lib/vendor-qr-guard-client'
                );
                problem = await validateNoVendorQrInFile(file);
              }
              // Song guard, same shape: a song that will not play on every
              // phone is refused here, before a byte is uploaded.
              if (!problem && audioGuard) {
                const { validateSongPlaysOnPhones } = await import(
                  '@/lib/audio-guard-client'
                );
                problem = await validateSongPlaysOnPhones(file);
              }
            } catch {
              problem = null;
            } finally {
              setOptimizing(null);
            }
            if (problem) {
              refuse(problem, file.name);
              continue;
            }
          }

          // Hand the raw, validated File to the parent before the upload begins
          // (e.g. for client-side video poster extraction). Best-effort.
          try {
            onFilePicked?.(file);
          } catch {
            /* never block an upload on a parent hook */
          }

          // uploadOne compresses (video) then registers the item in `inFlight`
          // and fires the XHR (fire-and-forget) — so it returns once the item
          // is counted, which is exactly when the busy window can end.
          await uploadOne(file);
        }
      } finally {
        busyRef.current = false;
        if (isMountedRef.current) setPreparing(false);
      }

      // Reset the underlying input so picking the same file twice still
      // triggers a change event.
      if (fileInputRef.current) fileInputRef.current.value = '';
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      acceptedTypes,
      compressImage,
      compressMaxEdge,
      compressVideo,
      disabled,
      effectiveMaxFiles,
      pillMode,
      thumbMode,
      limitMessage,
      inFlight.length,
      items,
      maxBytes,
      maxSizeMB,
      multiple,
      pickOneAtATime,
      validateFile,
      qrGuard,
      audioGuard,
    ],
  );

  // 📂 The files a door outside handed in (`pickedFiles`) — once, on mount, through the one intake above.
  const pickedFed = useRef(false);
  useEffect(() => {
    if (pickedFed.current || !pickedFiles || pickedFiles.length === 0) return;
    pickedFed.current = true;
    void handleFiles([...pickedFiles]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on mount: what was picked before this mounted
  }, []);

  /**
   * Single-file upload pipeline:
   *   1. Ask /api/upload for a presigned URL.
   *   2. PUT the bytes via XHR (XHR rather than fetch for upload.onprogress).
   *   3. On success, move the item from `inFlight` into `items` and emit
   *      `onChange` with the full set.
   *
   * Errors at any step roll back the inFlight entry and surface the message
   * via the `error` state.
   */
  async function uploadOne(rawFile: File, again?: { replaceId: string; initial: Framing | null }) {
    const id = `up-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const initialContentType =
      uploadTypeOf(rawFile.type) || (rawFile.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream');

    // --- Step 0: watermark (if opted in and the file is an image) ---------
    // Done client-side before presign so the signed `content-length` matches
    // the actual PUT body. Non-image files (PDFs etc.) skip this step.
    let file = rawFile;
    // 🔒 FAIL-CLOSED. A mark that cannot be made REFUSES the upload: the file
    // stays as a failed tile with Try again, and nothing reaches R2. (Until
    // 2026-11-04 this fell back to the ORIGINAL — an unmarked supplier photo on
    // a public card, with every artefact of success around it.)
    const refuseUnmarked = (err: unknown) => {
      // A refusal the server worded (`MarkRefused` in ./upload-mark) is said in its own words.
      const says = err instanceof Error && err.name === 'MarkRefused' ? err.message : MARK_REFUSED_SAYS;
      void trackFailure({
        eventType: 'BUTTON_FAIL',
        elementName: 'File mark (upload refused)',
        filePath: 'app/_components/file-upload.tsx',
        error: err,
        payload: { bucket, contentType: initialContentType, mark: mark ?? 'watermark' },
      });
      if (!isMountedRef.current) return;
      setFailed((prev) => [...prev, { id, file: rawFile }]);
      setError(says);
    };
    // THE SEAL AND PLATE (supplier photos and clips; the admin's Setnayan-only samples): the whole pipeline is
    // behind ONE lazy door, `./upload-mark`, loaded only after a pick — never with the page (the Maker imports
    // FileUpload eagerly; its first load must not carry the mark). What to stamp is asked of the SERVER.
    const markIt = Boolean(mark) && (isImage(initialContentType) || isVideo(initialContentType));
    const keepsOriginal = mark === 'supplier' && isImage(initialContentType);
    let markInput: import('@/lib/watermark').PhotoMarkInput | null = null;
    if (mark && markIt) {
      try {
        const door = await import('./upload-mark');
        markInput = await door.markSpec(mark, pathPrefix);
      } catch (err) {
        return refuseUnmarked(err);
      }
    }
    // ── THE FRAME STEP — after the mark is known (the stage shows it), before anything is painted or sent.
    // Backing out uploads nothing and says nothing.
    let framed: FramedPick | null = null;
    const frames = Boolean(frame && previews) && (isImage(initialContentType) || (isVideo(initialContentType) && Boolean(markInput)));
    if (frames) {
      framed = await askFraming(rawFile, isVideo(initialContentType), again?.initial ?? null, Boolean(again), markInput);
      if (!framed) return;
    }
    if (markInput) {
      try {
        const door = await import('./upload-mark');
        file = await door.markFile(rawFile, markInput, {
          contentType: initialContentType,
          framed: framed && frame ? { ...framed, shape: frame } : null,
          maxVideoDurationS,
          onOptimizing: (o) => {
            if (isMountedRef.current) setOptimizing(o);
          },
        });
      } catch (err) {
        return refuseUnmarked(err);
      }
    } else if (!mark && watermark && isImage(initialContentType)) {
      try {
        const { watermarkFile } = await import('@/lib/watermark');
        file = await watermarkFile(rawFile, { position: 'bottom-right', opacity: 0.55 });
      } catch (err) {
        return refuseUnmarked(err);
      }
    }

    // --- Step 0a: compress image (if opted in and the file is an image) ----
    // Canvas downscale + re-encode so only a light, web-optimized object lands
    // on R2. Runs AFTER any watermark (which draws onto the raster) and before
    // presign so the signed content-length matches the PUT body. Best-effort:
    // compressImageForWeb NEVER throws — it returns the original on failure, so
    // the upload always proceeds.
    if (compressImage && isImage(file.type || initialContentType)) {
      try {
        const { compressImageForWeb } = await import('@/lib/image-compress');
        setOptimizing({ label: 'Optimizing image…', pct: 0 });
        file = await compressImageForWeb(file, compressMaxEdge ? { maxEdge: compressMaxEdge } : undefined);
      } catch (err) {
        console.warn('image compression failed; uploading original', err);
      } finally {
        if (isMountedRef.current) setOptimizing(null);
      }
    }

    // --- Step 0b: compress video (if opted in and the file is a video) -----
    // Done client-side before presign so the signed content-length matches the
    // PUT body. Best-effort: compressVideoForWeb NEVER throws — it returns the
    // original file on unsupported/failure, so the upload always proceeds.
    if (!markIt && compressVideo && isVideo(initialContentType)) {
      try {
        const { compressVideoForWeb } = await import('@/lib/video-compress');
        setOptimizing({ label: 'Preparing video…', pct: 0 });
        file = await compressVideoForWeb(file, {
          maxDurationS: maxVideoDurationS,
          profile: videoCompressProfile,
          silent: videoSilent,
          onProgress: (p) => {
            if (!isMountedRef.current) return;
            const label =
              p.phase === 'loading'
                ? 'Loading optimizer…'
                : p.phase === 'optimizing'
                  ? 'Optimizing video…'
                  : 'Preparing video…';
            setOptimizing({ label, pct: Math.round(p.ratio * 100) });
          },
        });
      } catch (err) {
        console.warn('video compression failed; uploading original', err);
        file = rawFile;
      } finally {
        if (isMountedRef.current) setOptimizing(null);
      }
    }

    const contentType = uploadTypeOf(file.type) || initialContentType;
    // The framing rides in the stored object's NAME (`lib/photo-frame.ts`): every display reads the ref already,
    // so none needs a second read to derive its crop.
    if (framed && isImage(contentType)) {
      const { framedFileName } = await import('./upload-mark');
      file = new File([file], framedFileName(file.name, { ...framed.framing, ...framed.size }), { type: file.type });
    }

    // ── COMPRESS FIRST, THEN CHECK — the other half of the reorder above ────
    // `handleFiles` skipped the size gate for anything it knew this instance
    // would compress; THIS is where that deferred check lands, against the
    // bytes that are actually about to be signed and PUT. A file that could
    // not be shrunk enough (a genuinely long/heavy clip, or best-effort
    // compression failing outright) is still refused — just against reality
    // instead of against a raw size the couple never uploads.
    if (file.size > maxBytes) {
      if (isMountedRef.current) {
        refuse(
          file === rawFile
            ? `${rawFile.name} is ${bytesToHuman(file.size)} — max ${formatCount(maxSizeMB)} MB.`
            : `${rawFile.name} is ${bytesToHuman(file.size)} even after compression — max ${formatCount(maxSizeMB)} MB.`,
        );
      }
      return;
    }

    // ── THE PRIVATE CLEAN COPY (supplier photos) — PUT first, so a public copy never exists without its original.
    let originalRef: string | null = null;
    if (keepsOriginal) {
      try {
        const door = await import('./upload-mark');
        originalRef = await door.keepCleanCopy(rawFile, {
          pathPrefix,
          contentType,
          compressImage,
          stallMs: stallMs ?? UPLOAD_STALL_MS,
          responseMs: UPLOAD_RESPONSE_MS,
          // The clean copy stalling is the same silent failure as the public one: recorded the same way.
          onStall: () => {
            void trackFailure({
              eventType: 'UPLOAD_STALLED',
              elementName: 'File upload (private clean copy)',
              filePath: 'app/_components/file-upload.tsx',
              error: `no bytes moved for ${(stallMs ?? UPLOAD_STALL_MS) / 1000}s`,
              payload: { bucket: 'vendor-verification', action: 'upload stalled', page: window.location.pathname },
            });
          },
        });
      } catch (err) {
        return refuseUnmarked(err);
      }
    }

    if (row && isImage(contentType) && typeof URL.createObjectURL === 'function') setRowLocal(URL.createObjectURL(file));
    setInFlight((prev) => [
      ...prev,
      {
        id,
        filename: rawFile.name,
        contentType,
        size: file.size,
        progress: 0,
        stop: null,
      },
    ]);

    // --- Steps 1 + 2: sign it, then PUT it to R2 ---------------------------
    // The run itself lives in `lib/upload-send.ts` (loaded here, at the first
    // upload — never with the page): it ALWAYS ends, and says how. Every
    // ending is handled in ONE place, `ended`, so none can be left as a tile
    // that spins for ever.
    const keepsFailed = Boolean(failedSays) && variant === 'gallery';
    let lib: typeof import('@/lib/upload-send') | null = null;
    const ended = (out: UploadOutcome) => {
      if (!isMountedRef.current) return;
      // Whatever the ending, the tile that was in flight is no longer in flight — except a photo still being paired with
      // its clean copy (below): it is on its way until it has joined the value, so no save can leave without it.
      const landed = () => setInFlight((prev) => prev.filter((i) => i.id !== id));
      const ending = lib ? lib.uploadEnding(out, keepsFailed) : keepsFailed ? 'tile' : 'line';
      if (!(out.ok && ending === 'landed' && originalRef)) landed();
      if (out.ok && ending === 'landed') {
        // ⏳ Handed to the host's own grid — it never joins this widget's list (`handOff`).
        if (handOffRef.current && !originalRef) {
          handOffRef.current(rawFile, out.r2Ref);
          return;
        }
        const completed: UploadedItem = {
          id,
          r2Ref: out.r2Ref,
          displayUrl: out.displayUrl,
          filename: rawFile.name,
          contentType,
        };
        if (framed) rawById.current.set(id, rawFile);
        const keep = () =>
          setItems((prev) => {
            // Re-framed: the new copy takes the old one's place — nothing else on the page moves.
            const at = again ? prev.findIndex((i) => i.id === again.replaceId) : -1;
            const next = at >= 0 ? prev.map((i, n) => (n === at ? completed : i)) : multiple ? [...prev, completed] : [completed];
            toSay.current = next;
            return next;
          });
        if (!originalRef) {
          keep();
          return;
        }
        // Pair the marked copy with its clean copy BEFORE it joins the value:
        // a public photo the shop could never re-mark is refused like an unmarked one.
        const pairing = import('./upload-mark').then((door) => door.pairWithOriginal(out.r2Ref, originalRef));
        void pairing.then(
          () => {
            if (!isMountedRef.current) return;
            landed();
            keep();
          },
          (err: unknown) => {
            if (isMountedRef.current) landed();
            refuseUnmarked(err);
          },
        );
        return;
      }
      // The person stopped it: the tile goes, and there is nothing to say.
      if (ending === 'stopped') return;
      if (!out.ok && out.kind === 'network' && out.step === 'presign') {
        void trackFailure({
          eventType: 'BUTTON_FAIL',
          elementName: 'File upload presign request',
          filePath: 'app/_components/file-upload.tsx',
          error: out.error,
          payload: { bucket, step: 'presign' },
        });
      }
      if (ending === 'tile') {
        // The file stays where its tile was, saying so, with Try again — and nothing of it joins the value.
        setFailed((prev) => [...prev, { id, file: rawFile }]);
        const reason = lib?.uploadRefusalReason(out) ?? null;
        if (reason) setError(reason);
        return;
      }
      refuse(lib?.uploadProblemLine(out, file.name) ?? 'Network error.', rawFile.name);
    };

    let run: ReturnType<UploadSend>;
    try {
      lib = await import('@/lib/upload-send');
      run = (send ?? lib.sendToStorage)(
        { file, bucket, pathPrefix, contentType },
        {
          stallMs: stallMs ?? UPLOAD_STALL_MS,
          responseMs: UPLOAD_RESPONSE_MS,
          onProgress: (pct) => {
            if (!isMountedRef.current) return;
            setInFlight((prev) => prev.map((i) => (i.id === id ? { ...i, progress: pct } : i)));
          },
          // 📋 Problems list: a stalled upload is a failure the person never
          // caused and the server never saw — the watchdog is the only witness.
          onStall: () => {
            void trackFailure({
              eventType: 'UPLOAD_STALLED',
              elementName: 'File upload',
              filePath: 'app/_components/file-upload.tsx',
              error: `no bytes moved for ${(stallMs ?? UPLOAD_STALL_MS) / 1000}s`,
              payload: { bucket, action: 'upload stalled', page: window.location.pathname },
            });
          },
        },
      );
      void run.done.then(ended);
    } catch (error) {
      // The uploader's own code could not be fetched (offline): still an ending.
      return ended({ ok: false, kind: 'network', step: 'presign', says: null, status: null, error });
    }
    const stop = run.cancel;
    setInFlight((prev) => prev.map((i) => (i.id === id ? { ...i, stop } : i)));
    // Back to `handleFiles` once the bytes are on their way (or the run has
    // already ended) — exactly when its busy window may close.
    await run.sent;
  }

  function removeItem(id: string) {
    setItems((prev) => {
      const next = prev.filter((i) => i.id !== id);
      toSay.current = next;
      return next;
    });
  }

  /* 🖼 `tiles`: the host's Delete (its sheet) drops a photo here, and its Undo puts the same photo back where it stood. */
  const tilesHandle = tiles?.handle;
  useEffect(() => {
    if (!tilesHandle) return;
    tilesHandle.current = {
      remove: (r2Ref) => {
        const at = items.findIndex((i) => i.r2Ref === r2Ref);
        const gone = items[at];
        if (!gone) return null;
        removeItem(gone.id);
        // Undo puts the tile back where it stood. Nothing is told: the host's own order already holds it again.
        return () =>
          setItems((prev) => {
            if (prev.some((i) => i.r2Ref === gone.r2Ref)) return prev;
            const next = [...prev];
            next.splice(Math.min(at, next.length), 0, gone);
            return next;
          });
      },
    };
    return () => {
      tilesHandle.current = null;
    };
  }, [tilesHandle, items]);

  /**
   * RE-OPEN TO EDIT IN PLACE (Photo Frame Template · "Tapping the photo on its row opens the same step with
   * the saved framing"). The step re-frames the CLEAN original — the file picked in this visit, else the shop's
   * private clean copy (a marked copy re-framed would carry two marks) — and the new copy replaces the tile
   * where it sits.
   */
  const [reframing, setReframing] = useState<string | null>(null);
  async function reframe(item: UploadedItem) {
    if (!frame || !previews || reframing) return;
    setReframing(item.id);
    try {
      const door = await import('./upload-mark');
      const initial = door.framingFromRef(item.r2Ref);
      let raw = rawById.current.get(item.id) ?? null;
      if (!raw) {
        let url: string | null = null;
        if (mark === 'supplier') url = await door.originalUrl(item.r2Ref);
        else if (!mark) url = item.displayUrl; // unmarked: the stored copy IS the original
        if (!url) {
          setError('The original of this photo is not available. Upload it again to re-frame it.');
          return;
        }
        const blob = await fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(`original ${r.status}`))));
        raw = new File([blob], item.filename.replace(/^.*-fr-[^.]*/, 'photo'), { type: blob.type || item.contentType });
      }
      await uploadOne(raw, { replaceId: item.id, initial });
    } catch (err) {
      setError(err instanceof Error && err.name === 'MarkRefused' ? err.message : 'This photo could not be re-opened just now. Try again.');
    } finally {
      if (isMountedRef.current) setReframing(null);
    }
  }
  /** A tile that re-opens the Frame step: framed photos only (a clip only in the visit it was picked). */
  const canReframe = (item: UploadedItem) =>
    Boolean(frame && previews) &&
    Boolean(item.displayUrl) &&
    (isImage(item.contentType) || (isVideo(item.contentType) && rawById.current.has(item.id)));

  function cancelInFlight(id: string) {
    setInFlight((prev) => {
      prev.find((i) => i.id === id)?.stop?.();
      return prev.filter((i) => i.id !== id);
    });
  }

  /** ✕ on a failed tile: it goes. Nothing of it was ever kept. */
  function dropFailed(id: string) {
    setFailed((prev) => prev.filter((f) => f.id !== id));
  }

  /** Try again: the SAME file, through the same door as a fresh pick (its checks, its room, its busy window). */
  function retryFailed(item: FailedItem) {
    // No room left, or the last pick is still being prepared: `handleFiles` says which — and the tile stays.
    if (!busyRef.current && !atCapacity) dropFailed(item.id);
    void handleFiles([item.file]);
  }

  function onInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    if (e.target.files) void handleFiles(e.target.files);
  }

  function onDrop(e: React.DragEvent<HTMLElement>) {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer?.files) void handleFiles(e.dataTransfer.files);
  }

  function onDragOver(e: React.DragEvent<HTMLElement>) {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  }

  function onDragLeave(e: React.DragEvent<HTMLElement>) {
    e.preventDefault();
    if (e.currentTarget === e.target) setIsDragging(false);
  }

  const dropzoneHeight = variant === 'square' ? 'min-h-[160px]' : 'min-h-[120px]';
  /**
   * The finished picture's box. A `wide` dropzone is 120px tall — fine as a drop
   * target, too short to read a GCash reference number off — so a `bigPreview`
   * field gives the picture 16rem, the same 256px ceiling every OTHER screen
   * shows this receipt at (`PROOF_IMAGE_CLASS`, app/_components/proof-image).
   */
  const previewBoxHeight = bigPreview ? 'min-h-[16rem]' : dropzoneHeight;
  const isGallery = variant === 'gallery';
  /** `tiles`: the grid is the whole field — the host's order, a tap opens its sheet, the add tile is the last cell. */
  const tilesMode = tiles != null && isGallery && multiple;
  const shownItems = tilesMode
    ? [
        ...tiles!.order.map((r) => items.find((i) => i.r2Ref === r)).filter((i): i is UploadedItem => i != null),
        ...items.filter((i) => !tiles!.order.includes(i.r2Ref)),
      ]
    : items;

  /**
   * ── THE EMPTY SLOT IS THE SHAPE OF THE RESULT (owner 2026-08-10) ───────────
   * *"make the logo upload widget not rectangle but circle so they can already
   * imagine before uploading."*
   *
   * `roundPreview` already made the picture round AFTER upload, which meant the
   * one moment a vendor was choosing an image — deciding whether their wordmark
   * fits, whether the edges survive a crop — was the one moment we showed them
   * a rectangle. They found out it was a circle after committing to a file.
   *
   * 🔑 A DROP TARGET IS A PROMISE ABOUT THE OUTPUT. Showing a shape the result
   * will never take is a small lie that costs a re-upload, and it costs it to
   * everyone whose logo is a wide wordmark — which is most of them.
   *
   * Reuses `roundPreview` rather than adding a prop: it already means "this
   * image is displayed as a circle", and a second flag would let the two drift
   * into disagreeing about the same picture.
   */
  const roundDropzone = roundPreview && variant === 'square' && !multiple;
  /** The photo row (`row`): the circle and its words are the whole widget. */
  const rowMode = roundDropzone && row != null;
  const atCapacity = items.length + inFlight.length >= effectiveMaxFiles;

  /**
   * Show the upload AS the field instead of as a filename row: one image, in a
   * square single-file field, that actually resolved a display URL.
   *
   * Every clause is load-bearing. `!multiple` because a gallery needs a
   * scannable list, not N hero images. `square` because that is the logo/avatar
   * shape; `wide` is the evidence lane where filenames are the point.
   * `isImage` because a PDF or an audio file has nothing to show — audio in
   * particular already gets a real player in the row, which this would hide.
   * And `displayUrl` because without it an <img> renders a broken-image glyph,
   * which is worse than the thumbnail row it replaced.
   */
  const first = items[0];
  const isSingleImagePreview =
    !multiple &&
    // `bigPreview` widens exactly this clause and nothing else: a receipt is
    // one image on a `wide` field, and the picture is the point. See the prop.
    (variant === 'square' || (bigPreview && variant === 'wide')) &&
    items.length === 1 &&
    !!first &&
    isImage(first.contentType) &&
    !!first.displayUrl;

  /* ⌨ ONE TAB STOP PER UPLOAD (27 Nov 2026, MASTER-PLAN A2 — "hidden file inputs are Tab stops"): where a visible
     button opens the picker (`thumb`'s pill, `pills`' Replace), the hidden input beside it leaves the Tab order — the
     keyboard reaches the button. Where a <label> is the only way in (the drop box, the row, the add tile), the input
     IS the keyboard's way in and stays. */
  const inputBesideButton = thumbMode || (pillMode && items.length > 0);
  const fileInput = (
    <input
      ref={fileInputRef}
      id={inputId}
      tabIndex={inputBesideButton ? -1 : undefined}
      type="file"
      accept={acceptAttr}
      multiple={multiple && !pickOneAtATime}
      disabled={disabled}
      /* ⚡ The picker is opening: fetch the upload run NOW (`lib/upload-send.ts`), while the person chooses a
         file — so the first upload never waits on it. Not with the page: most pages that show an uploader
         never upload. A failed fetch is not a problem yet; the upload itself asks again and says so. */
      onClick={() => void import('@/lib/upload-send').catch(() => {})}
      onChange={onInputChange}
      className="sr-only"
    />
  );

  /* ➕ THE ADD TILE (`tiles`, the owner's picture 13 Nov): the grid's last cell — a rounded square, a light edge, the
     raised fill, ImagePlus centred. Gone at the limit (`atCapacity`); a delete brings it back. */
  const addTile =
    tilesMode && !atCapacity ? (
      <li className="relative aspect-square">
        <label
          htmlFor={inputId}
          onDrop={onDrop}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          aria-label={tiles!.addLabel}
          data-upload-add=""
          className={`${ADD_TILE} ${disabled ? 'cursor-not-allowed opacity-60' : isDragging ? 'border-terracotta bg-terracotta/5 text-terracotta' : 'border-ink/15 hover:border-terracotta/60'}`} // no-card-ok: the add tile is the picker's <label> (a control), drawn with the owner's light edge
        >
          <ImagePlus aria-hidden className="h-8 w-8" strokeWidth={1.6} />
          {fileInput}
        </label>
      </li>
    ) : null;

  const typeWords = typeWordsOf(acceptedTypes);
  const flying = inFlight[0] ?? null;
  const rowPhase: 'empty' | 'refused' | 'uploading' | 'has' = flying
    ? 'uploading'
    : atCapacity && first
      ? 'has'
      : error
        ? 'refused'
        : 'empty';
  const rowHint = row?.hintClassName ?? 'text-[13px] leading-snug text-ink/60';
  const rowAction = `sn-hit justify-self-start text-left text-[13px] font-medium ${row?.actionClassName ?? 'text-terracotta-700'}`;
  const rowMono = 'inline-flex items-start gap-1 font-mono text-[10px] uppercase leading-snug tracking-[0.15em]';
  const photoRow = rowMode ? (
    <div data-upload-row={rowPhase} className="flex min-h-[72px] items-center gap-3.5">
      {rowPhase === 'empty' || rowPhase === 'refused' ? (
        <label
          htmlFor={inputId}
          onDrop={onDrop}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          aria-label={row!.title}
          className={`relative flex h-[72px] w-[72px] flex-none cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-dashed transition-colors ${
            disabled
              ? 'cursor-not-allowed opacity-60'
              : rowPhase === 'refused'
                ? // The locked action colour (#C24E25), not the theme's accent — it stays terracotta in dark.
                  'border-[#C24E25] bg-[#FBEFE9] text-[#C24E25] dark:bg-[#3A2A24]'
                : isDragging
                  ? 'border-terracotta bg-terracotta/5 text-terracotta'
                  : 'border-ink/30 bg-cream text-ink/50 hover:border-terracotta/60'
          }`}
        >
          {rowPhase === 'refused' ? (
            <AlertCircle aria-hidden className="h-[26px] w-[26px]" strokeWidth={1.6} />
          ) : (
            <Camera aria-hidden className="h-[26px] w-[26px]" strokeWidth={1.6} />
          )}
          {fileInput}
        </label>
      ) : (
        <span
          className="relative flex h-[72px] w-[72px] flex-none items-center justify-center overflow-hidden rounded-full border bg-cream text-ink/45"
          style={{ borderColor: 'var(--m-line)' }}
        >
          {rowPhase === 'uploading' ? (
            <>
              {rowLocal ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={rowLocal} alt="" className="h-full w-full object-cover opacity-35" />
              ) : null}
              {/* The circle IS the progress: the ONE upload ring (MOTION_STANDARD § 4 #25), filled by the upload's own
                  measured figure — no spinner beside a measured figure. */}
              <UploadRing pct={flying!.progress} size={72} stroke={5} className="!absolute inset-0" label={`Uploading ${flying!.filename}`} />
            </>
          ) : first && first.displayUrl && isImage(first.contentType) ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={first.displayUrl} alt={first.filename} className="h-full w-full object-cover" />
          ) : (
            <Camera aria-hidden className="h-[26px] w-[26px]" strokeWidth={1.6} />
          )}
        </span>
      )}
      <div className="grid min-w-0 gap-[3px]">
        {/* Plain words: the circle is the one press on the row (it carries the title as its name). */}
        <span className={row!.titleClassName ?? 'font-mono text-xs uppercase tracking-[0.12em] text-ink/60'}>{row!.title}</span>
        {rowPhase === 'empty' ? (
          <span className={rowHint}>
            {[help, `${typeWords} · up to ${formatCount(maxSizeMB)} MB`].filter(Boolean).join(' · ')}
          </span>
        ) : rowPhase === 'refused' ? (
          <span className={rowHint}>Tap the circle to try another file</span>
        ) : rowPhase === 'uploading' ? (
          <>
            <span className={`${rowMono} text-ink/55`} aria-live="polite">
              Uploading · {flying!.progress}% · {bytesToHuman(flying!.size)}
            </span>
            <button type="button" onClick={() => cancelInFlight(flying!.id)} className={rowAction}>
              Cancel
            </button>
          </>
        ) : (
          <>
            {name && !first!.id.startsWith('seed-') ? (
              unsavedHint === null ? null : (
                <span className={`${rowMono} text-mulberry-600`}>
                  <AlertCircle aria-hidden className="mt-px h-3 w-3 shrink-0" strokeWidth={2} />
                  <span className="min-w-0">Not saved yet — {unsavedTail(unsavedHint)}</span>
                </span>
              )
            ) : (
              <span className={`${rowMono} text-success-700`}>
                <CheckCircle2 aria-hidden className="mt-px h-3 w-3 shrink-0" strokeWidth={2} />
                <span className="min-w-0">Saved</span>
              </span>
            )}
            <button type="button" onClick={() => removeItem(first!.id)} className={rowAction}>
              Remove
            </button>
          </>
        )}
      </div>
    </div>
  ) : null;

  return (
    <div className="space-y-2" ref={rootRef}>
      {label ? (
        <span className="block text-sm font-medium text-ink">{label}</span>
      ) : null}

      {/* Hidden inputs to mirror current value into the parent form's FormData. */}
      {name
        ? (multiple ? items.map((i) => i.r2Ref) : items[0] ? [items[0].r2Ref] : []).map(
            (val, idx) => (
              <input
                key={`hidden-${idx}-${val}`}
                type="hidden"
                name={name}
                value={val}
              />
            ),
          )
        : null}

      {blockedSubmit ? (
        <p role="alert" className="text-sm font-medium text-mulberry-600">
          Still uploading — give it a second, then save.
        </p>
      ) : null}

      {/* With `pills`, the row is the EMPTY slot only: once a picture is in, the framer above draws it (one picture). */}
      {rowMode && !(pillMode && items.length > 0) ? photoRow : null}

      {/* 🖼 THE PICTURE IS DRAWN ABOVE (`pills`): Replace · Remove, and nothing else — no second picture, no "Saved". */}
      {pillMode && items.length > 0 ? (
        <div data-upload-pills="" className="flex flex-wrap items-center justify-center gap-2">
          {fileInput}
          <ActionButton
            tone="neutral"
            icon={ImagePlus}
            label={pills!.replace}
            disabled={disabled || inFlight.length > 0 || preparing}
            onClick={() => fileInputRef.current?.click()}
          />
          <ActionButton
            tone="danger"
            icon={Trash2}
            label="Remove"
            disabled={disabled || inFlight.length > 0 || preparing}
            onClick={() => items[0] && removeItem(items[0].id)}
          />
          {/* A host that saves later still says so (the shop editor's row); one that saves itself passes `null`. */}
          {name && !items[0]!.id.startsWith('seed-') && unsavedHint !== null ? (
            <span className="inline-flex w-full items-center justify-center gap-1 font-mono text-[10px] uppercase tracking-[0.15em] text-mulberry-600">
              <AlertCircle aria-hidden className="h-3 w-3 shrink-0" strokeWidth={2} />
              <span className="min-w-0">Not saved yet — {unsavedTail(unsavedHint)}</span>
            </span>
          ) : null}
        </div>
      ) : null}

      {/* 🖼 THUMB + PILL (`thumb`): the 64 px thumb and ONE pill are the whole widget — no drop box, no filename row. */}
      {thumbMode ? (
        <div data-upload-thumb={flying ? 'uploading' : first ? 'has' : error ? 'refused' : 'empty'} className="flex min-h-16 items-center gap-3">
          {first && !flying && canReframe(first) ? (
            // Framed: the thumb is the photo — tap re-opens the Frame step in place; the pill replaces it.
            <button
              type="button"
              data-reframe=""
              aria-label={`Re-frame ${first.filename}`}
              onClick={() => void reframe(first)}
              disabled={disabled || reframing != null}
              className="relative flex h-16 w-16 flex-none items-center justify-center overflow-hidden rounded-xl border border-ink/15 bg-cream" // no-card-ok: the framed thumb is a <button> (tap re-opens the Frame step)
            >
              <FramedImg src={first.displayUrl} frameRef={first.r2Ref} shape={frame} aspect={1} alt={first.filename} />
              {reframing === first.id ? <Loader2 aria-hidden className="absolute h-5 w-5 animate-spin text-terracotta" strokeWidth={1.75} /> : null}
              <span hidden>{fileInput}</span>
            </button>
          ) : (
            <label
              htmlFor={inputId}
              onDrop={onDrop}
              onDragOver={onDragOver}
              onDragLeave={onDragLeave}
              aria-label={first ? thumb!.replace : thumb!.add}
              className={`relative flex h-16 w-16 flex-none cursor-pointer items-center justify-center overflow-hidden rounded-xl ${
                first && !flying ? 'border border-ink/15' : 'border-2 border-dashed'
              } ${
                disabled
                  ? 'cursor-not-allowed opacity-60'
                  : isDragging
                    ? 'border-terracotta bg-terracotta/5 text-terracotta'
                    : 'border-ink/30 bg-cream text-ink/50 hover:border-terracotta/60'
              }`}
            >
              {first && first.displayUrl && isImage(first.contentType) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={first.displayUrl} alt={first.filename} className={`h-full w-full object-cover ${flying ? 'opacity-35' : ''}`} />
              ) : flying ? null : (
                <ImagePlus aria-hidden className="h-6 w-6" strokeWidth={1.6} />
              )}
              {flying ? <UploadRing pct={flying.progress} size={36} className="!absolute" label={`Uploading ${flying.filename}`} /> : null}
              {fileInput}
            </label>
          )}
          <div className="grid min-w-0 justify-items-start gap-1">
            <ActionButton
              tone="neutral"
              icon={first ? ImagePlus : Upload}
              label={first ? thumb!.replace : thumb!.add}
              disabled={disabled || flying != null || preparing}
              onClick={() => fileInputRef.current?.click()}
            />
            {flying ? (
              <span className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.15em] text-ink/55" aria-live="polite">
                Uploading · {flying.progress}% · {bytesToHuman(flying.size)}
                <button type="button" onClick={() => cancelInFlight(flying.id)} className="sn-hit font-sans text-[12px] normal-case tracking-normal text-terracotta-700">
                  Cancel
                </button>
              </span>
            ) : first && name && !first.id.startsWith('seed-') && unsavedHint !== null ? (
              <span className="inline-flex items-start gap-1 font-mono text-[10px] uppercase leading-snug tracking-[0.15em] text-mulberry-600">
                <AlertCircle aria-hidden className="mt-px h-3 w-3 shrink-0" strokeWidth={2} />
                <span className="min-w-0">Not saved yet — {unsavedTail(unsavedHint)}</span>
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      {!atCapacity && !rowMode && !thumbMode && !tilesMode ? (
        <label
          htmlFor={inputId}
          onDrop={onDrop}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          className={`flex cursor-pointer flex-col items-center justify-center gap-2 border-2 border-dashed bg-cream text-center transition-colors ${
            roundDropzone
              ? // A real circle: fixed square footprint so `rounded-full` cannot
                // become a lozenge on a wide container, and centred because a
                // left-aligned circle reads as a stray bullet rather than a slot.
                // Never wider than its column: 160 at most, square by `aspect-square`, so a narrow column
                // gets a smaller circle — never one that spills over its neighbour (2026-10-21).
                'mx-auto aspect-square w-[160px] max-w-full rounded-full px-3 py-3'
              : `${dropzoneHeight} w-full rounded-xl px-4 py-6`
          } ${
            disabled
              ? 'cursor-not-allowed opacity-60'
              : isDragging
                ? 'border-terracotta bg-terracotta/5'
                : 'border-ink/20 hover:border-terracotta/60 hover:bg-terracotta/[0.03]'
          }`}
        >
          <UploadCloud
            aria-hidden
            className={`h-8 w-8 ${isDragging ? 'text-terracotta' : 'text-ink/45'}`}
            strokeWidth={1.5}
          />
          <span className={`font-medium text-ink/75 ${roundDropzone ? 'text-xs' : 'text-sm'}`}>
            {isDragging
              ? 'Drop to upload'
              : roundDropzone
                ? // Shorter because the corners are gone: the same sentence that
                  // fits a 160px-wide box does not fit a 160px-wide CIRCLE, and
                  // the usable width at the top and bottom of one is far less
                  // than its diameter.
                  slotSays
                : multiple
                  ? 'Drop files or click to choose'
                  : 'Drop a file or click to choose'}
          </span>
          {/* The formats-and-size line moves OUTSIDE a round slot. Five format
              names in a monospaced caps line is wider than a 160px circle at
              any point, so inside one it either wraps into a column or spills
              over the dashed edge — and a slot whose own text does not fit
              reads as broken rather than as a shape. It still ships, just
              beneath, where it has the full width. */}
          {roundDropzone ? null : (
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink/55">
              {acceptedTypes
                .map((t) => t.replace('image/', '').replace('application/', '').toUpperCase())
                .join(' · ')}{' '}
              · up to {formatCount(maxSizeMB)} MB
              {multiple && Number.isFinite(effectiveMaxFiles) ? ` · max ${effectiveMaxFiles}` : ''}
            </span>
          )}
          {fileInput}
        </label>
      ) : null}

      {/* 📏 TWO LINES, BROKEN WHERE THE MEANING BREAKS (2026-10-23). As one run, the
          caps line wrapped wherever the width ran out — at 375 px on /open-shop it read
          "… · HEIF · UP TO" / "10 MB". The formats are one line and the size limit is
          the next, each kept whole (`whitespace-nowrap` on the size), so the break can
          only fall between the two facts. Held by
          app/open-shop/the-logo-step-says-one-thing.test.ts. */}
      {roundDropzone && !atCapacity && !rowMode ? (
        <span
          data-upload-limits=""
          className="block text-center font-mono text-[10px] uppercase tracking-[0.18em] text-ink/55"
        >
          <span className="block">
            {acceptedTypes
              .map((t) => t.replace('image/', '').replace('application/', '').toUpperCase())
              .join(' · ')}
          </span>
          <span className="block whitespace-nowrap">up to {formatCount(maxSizeMB)} MB</span>
        </span>
      ) : null}

      {error ? (
        <p
          role="alert"
          ref={errorRef}
          className="flex items-start gap-1.5 rounded-md border border-terracotta/30 bg-terracotta/10 px-3 py-2 text-xs text-terracotta-700"
        >
          <AlertCircle aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2} />
          <span>
            {error}
            {refusalLink && error.includes(refusalLink.when) ? (
              <>
                {' '}
                <Link href={refusalLink.href} className="sn-hit inline-block text-xs font-medium underline underline-offset-2">
                  {refusalLink.label}
                </Link>
              </>
            ) : null}
          </span>
        </p>
      ) : null}

      {optimizing ? (
        <div className="space-y-1 rounded-xl border border-ink/10 bg-cream p-3" aria-live="polite">
          <p className="flex items-center justify-between text-xs font-medium text-ink/75">
            <span>{optimizing.label}</span>
            <span className="font-mono text-[10px] text-ink/55">{optimizing.pct}%</span>
          </p>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink/10">
            <div
              className="h-full rounded-full bg-mulberry transition-[width] duration-200"
              style={{ width: `${optimizing.pct}%` }}
            />
          </div>
          <p className="text-[10px] text-ink/45">
            Optimizing your video for fast, smooth playback — this happens once and may take a moment.
          </p>
        </div>
      ) : null}

      {/* ── THE PICTURE TAKES THE FIELD'S PLACE (owner 2026-08-09) ───────────
          On a single-image `square` field — a shop logo — the dropzone vanishes
          at capacity and everything the user got back was a 48px thumbnail in a
          filename row. They had just chosen a picture and could not actually SEE
          it, which is the one thing that tells them the right file went up.
          Here the upload fills the field it replaced, at the size the dropzone
          was, with Replace and Remove under it.

          Scoped deliberately: single file, `square`, image only. `wide`
          evidence lists and multi-file galleries keep the compact rows, where a
          filename is what you scan and a big preview per item would bury the
          list. */}
      {items.length > 0 && isSingleImagePreview && !rowMode && !pillMode && !thumbMode ? (
        <div className="space-y-2">
          {items.map((item) => (
            <div key={item.id} className="space-y-2">
              {roundPreview ? (
                // Circular, and `object-cover` so the image FILLS the circle —
                // `object-contain` would letterbox a wide logo inside it and show
                // the vendor a shape they will not get. This is a crop preview,
                // so it has to crop.
                <span className="flex w-full justify-center py-1">
                  <span
                    className="flex aspect-square w-[132px] max-w-full items-center justify-center overflow-hidden rounded-full border bg-cream"
                    style={{ borderColor: 'var(--m-line)' }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.displayUrl}
                      alt={item.filename}
                      className="h-full w-full object-cover"
                    />
                  </span>
                </span>
              ) : canReframe(item) ? (
                // Framed: the square the supplier chose, and a tap re-opens the Frame step in place.
                <button
                  type="button"
                  data-reframe=""
                  aria-label={`Re-frame ${item.filename}`}
                  onClick={() => void reframe(item)}
                  className="block aspect-square w-[160px] max-w-full overflow-hidden rounded-xl border border-ink/15 bg-cream" // no-card-ok: the framed preview is a <button> (tap re-opens the Frame step)
                >
                  <FramedImg src={item.displayUrl} frameRef={item.r2Ref} shape={frame} aspect={1} alt={item.filename} />
                </button>
              ) : (
                <span
                  className={`flex ${previewBoxHeight} w-full items-center justify-center overflow-hidden rounded-xl border border-ink/15 bg-cream p-2`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.displayUrl}
                    alt={item.filename}
                    className="max-h-full max-w-full object-contain"
                  />
                </span>
              )}
              {/* ⚠ "Uploaded" WITH A GREEN TICK WAS A LIE ABOUT STATE, and it cost
                  the owner a real attempt (2026-08-19): he chose a photo, saw a
                  green tick and the word "Uploaded", and left. His account was
                  unchanged — `users.profile_photo_url` still NULL, `updated_at`
                  still five weeks old — because the value only reaches the row
                  when the PARENT FORM is submitted, and on /dashboard/profile
                  that button sits ~3,000px further down a 4,744px page.
                  The file was in R2 and the hidden input was correctly filled.
                  Nothing was broken. The screen simply said "done" about the
                  upload while meaning nothing about the account.

                  A SEEDED item came from the database, so for it "Saved" is
                  true. An item uploaded in THIS session has not been saved yet,
                  and says so. The two are already distinguishable — seeds carry
                  an `id` of `seed-<ref>` — so this needed no new state.

                  Only when there is a `name`: without one this widget is not
                  feeding a form and there is nothing to save. */}
              <div className="flex items-center justify-between gap-3">
                {name && !item.id.startsWith('seed-') ? (
                  unsavedHint === null ? null : (
                    <p className="inline-flex min-w-0 items-center gap-1 font-mono text-[10px] uppercase tracking-[0.15em] text-mulberry-600">
                      <AlertCircle aria-hidden className="h-3 w-3 shrink-0" strokeWidth={2} />
                      <span className="truncate">Not saved yet — {unsavedTail(unsavedHint)}</span>
                    </p>
                  )
                ) : (
                  <p className="inline-flex min-w-0 items-center gap-1 font-mono text-[10px] uppercase tracking-[0.15em] text-success-700">
                    <CheckCircle2 aria-hidden className="h-3 w-3 shrink-0" strokeWidth={2} />
                    <span className="truncate">Saved</span>
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-ink/60 transition-colors hover:bg-ink/5 hover:text-danger-700"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* In-flight rows ALWAYS render, even when the finished upload will take
          the field: the spinner is the only feedback during the upload itself,
          and `isSingleImagePreview` needs a completed item so it is false for
          the whole time a file is uploading. Guarding the whole block on it
          would have blanked the field mid-upload. */}
      {/* ── GALLERY TILES ────────────────────────────────────────────────────
          Owner 2026-09-08: *"we want gallery type icon and same to video."*
          The picture IS the identifier here — a vendor checking their showcase
          is asking "did the right shot go up, does the crop work", and a
          filename row answers neither.

          Deliberately NOT hover-only for the remove control: this field is used
          on phones, where there is no hover, and a delete you cannot reach is
          worse than a visible one. The filename survives as the tile's `title`
          and inside the remove button's `aria-label`, so nothing a screen
          reader had in the row layout is lost.

          A video renders as a real <video> (muted, preload=metadata) rather
          than a play glyph, so the poster frame shows — same reason as the
          picture: the vendor is checking WHICH clip, not that one exists. */}
      {/* `tiles` with nothing in it yet: the grid is the add tile alone. */}
      {tilesMode && items.length === 0 && inFlight.length === 0 && failed.length === 0 ? (
        <ul data-upload-tiles="" className="grid grid-cols-3 gap-2">
          {addTile}
        </ul>
      ) : null}
      {(isGallery && (inFlight.length > 0 || items.length > 0)) || failed.length > 0 ? (
        <ul data-upload-tiles={tilesMode ? '' : undefined} className={`grid grid-cols-3 gap-2 ${tilesMode ? '' : 'sm:grid-cols-4'}`}>
          {tilesMode
            ? shownItems.map((item, idx) => (
              // 🖼 `tiles`: the photo IS the button — a tap opens the host's sheet (Set as primary · Delete · Cancel).
              <li key={item.id} title={item.filename} data-upload-tile={idx === 0 ? 'lead' : ''} className="relative aspect-square">
                <button
                  data-upload-tile-open=""
                  type="button"
                  onClick={() => tiles!.onTap(item.r2Ref)}
                  aria-label={idx === 0 ? [tiles!.leadTag, 'photo — open'].join(' ') : `Photo ${formatCount(idx + 1)} — open`}
                  className="relative block h-full w-full overflow-hidden rounded-xl bg-cream" // no-card-ok: the tile is a <button> (tap opens the photo's sheet)
                >
                  {isImage(item.contentType) && item.displayUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.displayUrl} alt={item.filename} className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-ink/55">
                      <FileText className="h-5 w-5" strokeWidth={1.75} />
                      <span className="w-full truncate text-center text-[10px]">{item.filename}</span>
                    </span>
                  )}
                  {idx === 0 ? (
                    <span
                      data-upload-lead-tag=""
                      className="absolute bottom-1.5 left-1.5 rounded-full bg-ink px-[7px] py-1 font-mono text-[9.5px] font-bold uppercase leading-none tracking-[0.12em] text-cream"
                    >
                      {tiles!.leadTag}
                    </span>
                  ) : null}
                </button>
              </li>
              ))
            : null}
          {items.map((item) => (
            tilesMode ? null : (
            <li
              key={item.id}
              title={item.filename}
              className="relative aspect-square overflow-hidden rounded-xl border border-ink/10 bg-cream"
            >
              {canReframe(item) ? (
                // Tap re-opens the Frame step with this photo's saved framing.
                <button
                  type="button"
                  data-reframe=""
                  aria-label={`Re-frame ${item.filename}`}
                  onClick={() => void reframe(item)}
                  className="block h-full w-full"
                >
                  {isImage(item.contentType) ? (
                    <FramedImg src={item.displayUrl} frameRef={item.r2Ref} shape={frame} aspect={1} alt={item.filename} />
                  ) : (
                    // eslint-disable-next-line jsx-a11y/media-has-caption -- the vendor's own showcase clip, shown as a poster frame
                    <video src={item.displayUrl} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                  )}
                </button>
              ) : isImage(item.contentType) && item.displayUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.displayUrl}
                  alt={item.filename}
                  className="h-full w-full object-cover"
                />
              ) : isVideo(item.contentType) && item.displayUrl ? (
                // eslint-disable-next-line jsx-a11y/media-has-caption -- the vendor's own showcase clip, shown as a poster frame
                <video
                  src={item.displayUrl}
                  muted
                  playsInline
                  preload="metadata"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-ink/55">
                  <FileText className="h-5 w-5" strokeWidth={1.75} />
                  <span className="w-full truncate text-center text-[10px]">
                    {item.filename}
                  </span>
                </span>
              )}
              <span className="sr-only">{item.filename} — uploaded</span>
              {tileNote?.(item.r2Ref) ? (
                <span data-upload-tile-note="" className="absolute inset-x-0 bottom-0 truncate bg-ink/70 px-1.5 py-0.5 text-[10px] font-medium text-cream">
                  {tileNote(item.r2Ref)}
                </span>
              ) : null}
              <span
                aria-hidden
                className="absolute left-1.5 top-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-cream/90 text-success-700"
              >
                <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} />
              </span>
              <button type="button" onClick={() => removeItem(item.id)} className={TILE_X} aria-label={`Remove ${item.filename}`}>
                <span className={TILE_X_DISC}>
                  <X className="h-3.5 w-3.5" strokeWidth={2} />
                </span>
              </button>
            </li>
          )))}
          {inFlight.map((item) => (
            <li
              key={item.id}
              title={item.filename}
              className="relative flex aspect-square items-center justify-center rounded-xl border border-ink/10 bg-cream"
            >
              {/* ⭕ ON ITS WAY: the 0–100 RING with its figure on it (owner 2026-10-08: "show a loading screen 0-100
                  pie to know how long til it uploads"; gallery § 21) — since 19 Nov 2026 the ONE upload ring every
                  upload wears (MOTION_STANDARD § 4 #25, `upload-ring.tsx`). The figure is the upload's own measured
                  one; under "reduce motion" the ring fills in quarter steps and the figure still counts. No spinner
                  beside it. */}
              <UploadRing pct={item.progress} size={44} stroke={5} showPct label={`Uploading ${item.filename}`} />
              <button type="button" onClick={() => cancelInFlight(item.id)} className={TILE_X} aria-label={`Cancel ${item.filename}`}>
                <span className={TILE_X_DISC}>
                  <X className="h-3.5 w-3.5" strokeWidth={2} />
                </span>
              </button>
            </li>
          ))}
          {/* 🚫 DID NOT UPLOAD — said on the tile, in words, with Try again. Never a spinner, never a tick, never
              nothing. Two cells wide so the words are read at a size a person can read. */}
          {failed.map((item) => (
            <li
              key={item.id}
              role="alert"
              data-upload-failed=""
              title={item.file.name}
              className="relative col-span-2 flex min-h-[5.75rem] flex-col items-start justify-center gap-1.5 rounded-xl bg-danger-50 py-2 pl-2.5 pr-11"
            >
              <span className="flex items-start gap-1 text-[12px] font-semibold leading-tight text-danger-700">
                <AlertCircle aria-hidden className="mt-px h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                {failedSays}
              </span>
              <button
                type="button"
                data-upload-retry=""
                onClick={() => retryFailed(item)}
                className="inline-flex min-h-9 items-center rounded-full bg-cream px-3 text-[12.5px] font-semibold text-ink ring-1 ring-inset ring-ink/20"
              >
                Try again
              </button>
              <button type="button" onClick={() => dropFailed(item.id)} className={TILE_X} aria-label={`Remove ${item.file.name}`}>
                <span className={TILE_X_DISC}>
                  <X className="h-3.5 w-3.5" strokeWidth={2} />
                </span>
              </button>
            </li>
          ))}
          {/* ➕ THE ADD TILE (`tiles`, owner's picture 13 Nov): the grid's last cell — a rounded square, a light edge,
              the raised fill, ImagePlus centred. Gone at the limit (`atCapacity`); a delete brings it back. */}
          {addTile}
        </ul>
      ) : null}

      {/* (Not in the photo row — `row` draws its own progress, in the circle.) */}
      {!isGallery && (inFlight.length > 0 || (items.length > 0 && !isSingleImagePreview)) && !rowMode && !thumbMode && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {/* Skipped when the big preview owns the completed item — otherwise a
              replacement upload would show the picture AND its own filename row
              at the same time. */}
          {(isSingleImagePreview ? [] : items).map((item) => (
            <li
              key={item.id}
              className="flex items-center gap-3 rounded-xl border border-ink/10 bg-cream p-3"
            >
              <Thumbnail
                displayUrl={item.displayUrl}
                contentType={item.contentType}
                alt={item.filename}
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="truncate text-sm font-medium text-ink">
                  {item.filename}
                </p>
                <p className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.15em] text-success-700">
                  <CheckCircle2 aria-hidden className="h-3 w-3" strokeWidth={2} />
                  Uploaded
                </p>
              </div>
              <button
                type="button"
                onClick={() => removeItem(item.id)}
                className="rounded-md p-1 text-ink/55 transition-colors hover:bg-ink/5 hover:text-danger-700"
                aria-label={`Remove ${item.filename}`}
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </li>
          ))}
          {inFlight.map((item) => (
            <li
              key={item.id}
              className="flex items-center gap-3 rounded-xl border border-ink/10 bg-cream p-3"
            >
              {/* The ONE upload ring (MOTION_STANDARD § 4 #25) — it replaced this row's spinner and its thin bar
                  (a bar animates width; the ring turns). */}
              <UploadRing pct={item.progress} size={48} stroke={5} label={`Uploading ${item.filename}`} />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="truncate text-sm font-medium text-ink">
                  {item.filename}
                </p>
                <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-ink/55">
                  {item.progress}% · {bytesToHuman(item.size)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => cancelInFlight(item.id)}
                className="rounded-md p-1 text-ink/55 transition-colors hover:bg-ink/5 hover:text-danger-700"
                aria-label={`Cancel ${item.filename}`}
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {help && !rowMode && !(pillMode && items.length > 0) && !thumbMode ? <p className="block text-xs text-ink/55">{help}</p> : null}

      {/* The Frame step, full screen, portaled to <body> so no sheet's transform or overflow can box it in. */}
      {framePrompt && frame && previews && typeof document !== 'undefined'
        ? createPortal(
            <FrameStep
              src={framePrompt.src}
              isVideo={framePrompt.isVideo}
              shape={frame}
              previews={framePrompt.isVideo ? 'service-video' : previews}
              mark={framePrompt.mark}
              initial={framePrompt.initial}
              reopened={framePrompt.reopened}
              onDone={(framing, size) => framePrompt.resolve({ framing, size })}
              onCancel={() => framePrompt.resolve(null)}
            />,
            document.body,
          )
        : null}
    </div>
  );
}

function Thumbnail({
  displayUrl,
  contentType,
  alt,
}: {
  displayUrl: string;
  contentType: string;
  alt: string;
}) {
  if (isImage(contentType) && displayUrl) {
    return (
      <span className="inline-flex h-12 w-12 shrink-0 overflow-hidden rounded-md border border-ink/10 bg-cream">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={displayUrl}
          alt={alt}
          className="h-full w-full object-cover"
        />
      </span>
    );
  }
  // Audio gets a real player, not an icon. The whole point of the admin surface
  // is knowing WHICH track is set — a filename does not tell you that, and
  // there was previously no way to hear it without downloading the file.
  if (isAudio(contentType) && displayUrl) {
    return (
      <span className="inline-flex shrink-0 items-center">
        {/* eslint-disable-next-line jsx-a11y/media-has-caption -- operator preview of an instrumental track */}
        <audio src={displayUrl} controls preload="none" className="h-9 max-w-[15rem]" />
      </span>
    );
  }
  return (
    <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-ink/[0.06] text-ink/55">
      <FileText className="h-5 w-5" strokeWidth={1.75} />
    </span>
  );
}
