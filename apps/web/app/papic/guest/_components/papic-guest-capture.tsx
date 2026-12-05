'use client';

import { EVENT_PUT_AWAY_CAPTURE_COPY } from '@/lib/event-accepts-captures-rule';
import { DEFAULT_EVENT_POOL_CONFIG } from '@/lib/papic-event-pool';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type MouseEvent as RMouseEvent,
  type PointerEvent as RPointerEvent,
  type ReactNode,
} from 'react';
import {
  BookOpen,
  Camera,
  Check,
  Send,
  CircleAlert,
  ImageIcon,
  ShieldCheck,
  Sparkles,
  X,
  ScanLine,
  Square,
  Trophy,
} from 'lucide-react';
import { papicFrameCrop } from '@/lib/papic-viewfinder-crop';
import { CameraPageLock } from '@/app/papic/_components/camera-page-lock';
import { DayOfFaceEnroll } from '@/app/[slug]/_components/day-of-face-enroll';
import type { FaceTaggingWish } from '@/lib/face-tagging-wish';
import { makeQrDetector } from '@/lib/qr-scan';
import { usePapicCamera } from '@/lib/use-papic-camera';
import type { PapicFaceMode } from '@/lib/papic-face-mode';
import { liveViewFilter, retroStampLabel, type PapicStyle } from '@/lib/papic-photo-styles';
import { GuestCameraTools, GuestFocusSquare, GuestGridLines } from './guest-camera-tools';
import { TagScannerOverlay } from './tag-scanner-overlay';
import { MyShotsSheet, MyShotsWaitingBadge, type MyShot } from './my-shots-sheet';
import { AddFromPhoneSheet } from './add-from-phone-sheet';
import { focusPointFromTap, PAPIC_GRID_STORAGE_KEY, zoomSteps } from '@/lib/papic-camera-steps';
import { InfoTip } from '@/app/_components/info-tip';
import { ChallengeFollowUp, ChallengePill, useGuestChallenges, type ArmedChallenge } from './papic-challenge-panel';
import type { GuestMissionRow } from '@/lib/papic-missions';
import { newClientCaptureId } from '@/lib/papic-client-capture-id';
import { papicUploader, saveShot } from '@/lib/papic-upload/browser';
import type { QueuedShot } from '@/lib/papic-upload/schedule';
import { tagSeatCapture } from '@/app/papic/actions';
import { watchLocation } from '@/lib/location-ask';
import { triggerSyncNow } from '@/lib/offline/sync-daemon';
import { isPapicWindowRefusalCode, papicSeatCaptureWindowRefusalMessage } from '@/lib/papic-seat-capture-refusal-copy';
import { markSavedOnPhone, markShutter, markShutterReady } from '@/lib/papic-upload/shutter-timing';
import { developCanvas } from '@/lib/papic-upload/develop';
import { TRAIL_DARK_BELOW, frameBrightness, personMaskFor, shutterTrail, warmLookSight } from '@/lib/papic-look-sight';
import { papicCaptureCost } from '@/lib/papic-cameras-pure';
import { PapicUploadChip } from '@/app/papic/_components/upload-chip';
import { ArrowLeft as BackIcon, RotateCw as ReloadIcon } from 'lucide-react';
import {
  getPapicQualityTier,
  photoJpegQuality,
  clipVideoBitsPerSecond,
} from '@/lib/papic-adaptive-quality';
import { formatCount } from '@/lib/format-number';
import { formatPapicDayInWords } from '@/lib/papic-window';
import { cameraExitHref, type HubTabKey } from '@/app/[slug]/_lib/hub-tabs';
import { CAMERA_PLAIN_TINT } from '@/lib/camera-dress';
import { SETNAYAN_PHOTO_MARK, type PapicMark } from '@/lib/papic-photo-mark';
import { FocusCorners } from './camera-focus-corners';
import { ActionButton } from '@/components/action-button';
import { Sheet } from '@/app/_components/sheet';
import { PeekToast } from '@/app/_components/toast/peek-toast';
import {
  KWENTO_INVITE_LIFE_MS,
  KWENTO_INVITE_START,
  kwentoCelebrant,
  kwentoInviteDismissed,
  kwentoInviteIgnored,
  kwentoInviteOnShot,
  kwentoInviteOpened,
  kwentoStorySent,
  kwentoWords,
  type KwentoInviteMemory,
} from '@/lib/kwento-invite';
import { Ghost } from '@/components/skeletons';

// NO PER-PHOTO TAG LIMIT (owner 2026-08-06: "no tag limit. we can tag as many").
// This file used to hardcode TAG_CAP = 10 and show a counter — while the DATABASE
// had allowed 20 since 2026-07-23, so guests were cut off at half the real limit
// and told "that's the max". Both numbers are gone: the server no longer refuses
// on count, so the camera never has a tally to display or a ceiling to announce.
const MAX_CLIP_MS = 10000; // 10-SECOND CLIP CAP (owner 2026-07-22 · §0) — mirrored route + RPC.
const HOLD_MS = 260; // tap-vs-hold boundary: a press held this long starts a clip
/** Frames a burst may hold in memory before the shutter waits for the oldest to save. */
const MAX_DEVELOPING = 6;

/** A ~320-px JPEG of a frame — what "My shots" and the thumbnail draw, so a
 *  long session never holds its full-size photos in memory for the sheet. */
async function smallThumb(source: CanvasImageSource, w: number, h: number): Promise<Blob | null> {
  if (!w || !h) return null;
  const scale = Math.min(1, 320 / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * scale));
  c.height = Math.max(1, Math.round(h * scale));
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, c.width, c.height);
  return new Promise<Blob | null>((resolve) => c.toBlob(resolve, 'image/jpeg', 0.7));
}

async function smallThumbOfBlob(blob: Blob): Promise<Blob | null> {
  try {
    const bmp = await createImageBitmap(blob);
    try {
      return await smallThumb(bmp, bmp.width, bmp.height);
    } finally {
      bmp.close();
    }
  } catch {
    return null;
  }
}

/** Friendly, guest-facing copy for a tag failure. The camera never breaks on a
 *  tag miss — these just steer the next scan. */
function tagErrorMessage(error: string): string {
  switch (error) {
    case 'unrecognized':
      return 'That’s not a guest or table QR — point at a place card or table sign.';
    case 'guest_not_found':
      return 'That guest QR isn’t from this event.';
    case 'table_not_found':
      return 'That table sign isn’t from this event.';
    // 'cap_reached' is retired — the server no longer refuses a tag on count.
    // Kept as a case so an older server payload still gets friendly copy rather
    // than falling through to the generic failure.
    case 'cap_reached':
      return 'That tag didn’t go through. Try scanning again.';
    case 'not_your_photo':
      return 'You can only tag your own photos.';
    case 'unavailable':
      return 'Tagging isn’t available right now — your photo still saved.';
    default:
      return 'Couldn’t tag that — try again.';
  }
}

/**
 * Copy for a refusal that is about WHEN, not about the bytes (owner 2026-08-07:
 * guests shoot on the event day unless the host opens the cameras early).
 *
 * 🔑 ONE HELPER, BOTH PATHS. The photo and clip branches each format their own
 * reject message, and a window refusal falling through to the generic "please
 * try again" would tell a guest to keep retrying something that cannot succeed
 * until a date. Returns null when the code is not a window refusal, so the
 * existing generic handling is unchanged.
 */
function guestWindowRejectMessage(
  error: unknown,
  eventDay: unknown,
): string | null {
  // 📸 In words, on the venue's clock (owner 2026-10-13) — "Saturday, 12 December".
  const day = typeof eventDay === 'string' && eventDay ? formatPapicDayInWords(eventDay) : null;
  if (error === 'guest_capture_not_open_yet') {
    return day
      ? `Guest cameras switch on ${day}. Your host can open them earlier.`
      : 'Guest cameras open on the day of the event. Your host can open them earlier.';
  }
  if (error === 'guest_capture_closed') {
    return 'Guest cameras for this event have closed.';
  }
  return null;
}

// Papic · guest capture (client)
//
// Mirrors the seat-capture surface (apps/web/app/papic/seat/[token]/_components/
// papic-seat-capture.tsx) but for the PAPIC_GUEST per-guest camera. Rear camera
// (getUserMedia facingMode: environment) → freeze to a canvas → JPEG → POST the
// bytes as multipart to /api/papic/guest-capture, which validates the guest-
// session cookie, PUTs to R2 server-side, and records the capture through the
// quota-enforcing papic_record_guest_capture RPC. The response carries the
// authoritative `remaining` credit count, so the client never owns the cap —
// it just reflects what the server returns.
//
// PHOTO + CLIP: the gesture shutter (tap = photo, press-and-hold = record) — no
// mode toggle. The idle viewfinder holds NO mic (owner 5 Dec 2026, "still getting
// warm"): a clip opens it for its own length (`openClipSound`), records the
// camera's video track + that sound, and lets it go when it stops. A MediaRecorder
// records with a HARD 10000ms client stop (the 10s clip cap, re-clamped server-side) plus a
// poster frame (first frame to a canvas, JPEG — the NSFW-screen proxy). The
// clip + poster + duration POST to the SAME route with media_type=clip. Guest
// clips the guest opts to share publicly (sharePublicly) AND the couple later
// approves feed the public Alaala memory orb — the cleanest consent chain (the
// guest records AND consents to their own clip).

type Props = {
  /** Carried, never printed: no casual greetings on a guest's screen (owner, DECISION_LOG 2026-09-30). */
  guestName: string;
  eventName: string;
  /** The event this guest camera belongs to — every saved shot is filed under it
   *  and sent only while a camera for it is open. */
  eventId: string;
  /** The server-stamped tag of THIS guest at THIS event (lib/papic-upload/
   *  owner-tag.server.ts). REQUIRED, like `capApplies`: two mounts, and an
   *  optional prop is how one of them quietly forgets it — a queued shot must
   *  never record as another pass on a shared phone. */
  uploadOwner: string | null;
  initialRemaining: number;
  /** 🔌 A4-66: the spent count could not be read — say so until the server's own figure arrives. */
  remainingUnread?: boolean;
  total: number;
  /** Has this guest already accepted the one-time UGC terms of use? */
  termsAccepted: boolean;
  /** True when the guest has no active face enrollment — shows the in-camera
   *  "add your face" fallback prompt so their candid shots auto-find them. */
  needsFaceEnroll?: boolean;
  /** The guest's stored "Want to be tagged in the photos?" answer
   *  (`guests.face_tagging_wanted`, owner 2026-09-29). `null` = never answered:
   *  the face step asks that one question before any selfie. A stored `false`
   *  never reaches here — the parents already turned `needsFaceEnroll` off. */
  faceTaggingWish?: FaceTaggingWish;
  /** True when Kwento is on for the event. It is FREE for every event since
   *  2026-08-21 (owner: "kwento is free"), so this is true everywhere Papic is
   *  set up — the prop stays because the RULE lives in FREE_FOR_ALL_SKUS and
   *  flipping that set is how it reverses. When false the Kwento
   *  "tell the story" prompt is suppressed entirely — POST /api/papic/kwento
   *  403s feature_not_owned for unowned events, so showing the prompt would
   *  only let the guest type a message that silently fails. */
  canKwento?: boolean;
  /**
   * Does SOME per-guest number actually bind on this celebration — either the
   * couple's own ceiling (S2, migration 20271184624871), or (absent one) the
   * platform's flat 150?
   *
   * 🔴 REQUIRED, and it replaces the old `guestUnlimited`. The database lifts
   * the platform ceiling for an active "Unlock all of Papic" **or** for any
   * celebration with a shared pot — the FIRST celebration on an account arms the free 50-shot
   * pot on render, so THAT half is false almost everywhere — but the couple's
   * own ceiling, when set, overrides both: a bought Unlock pass is not
   * permission to walk through a limit the couple put on one guest. `total`
   * and `remaining` below are already whichever number is actually binding.
   *
   * A personal countdown is drawn, and the shutter may be hidden, ONLY when
   * this is true. Resolved server-side by `fetchGuestQuota`.
   */
  capApplies: boolean;
  /** True once the pot crosses its own soft-stop line.
   *
   *  🔒 THE ONLY THING THIS CAMERA IS TOLD ABOUT THE POT (owner-locked, PRIV-1).
   *  A `poolRemaining` prop used to ride alongside and the header printed it as
   *  "N left for everyone". This component has two mounts — /papic/guest and the
   *  inline camera on the public /[slug] page — and the reader of both is a
   *  GUEST, identified by an invite cookie, not an event member. The pot's
   *  balance is the couple's money and is no longer sent to either. The warning
   *  stays: a guest does need to know to wind down. */
  poolLow?: boolean;
  /** True when the shared pot is ALREADY at zero as the camera opens.
   *
   *  📸 Owner 2026-10-13 ("Add all", tester item 2): the guest used to learn
   *  the pot was empty only from a REFUSED shot — that photo was lost. Told at
   *  open, the shutter rests and nothing is thrown away. A boolean, like
   *  `poolLow`: the guest learns the pot's STATE, never its figure (PRIV-1). */
  poolEmpty?: boolean;
  /** Her number is a sponsor's bigger share (two or three of the equal shares),
   *  so the counter says so — otherwise a ninang reading "33 left" beside a
   *  cousin's "11 left" has no idea why. Resolved by `fetchGuestQuota`.
   *  REQUIRED, like `capApplies`: the camera has two mounts, and an optional
   *  prop is how one of them quietly forgets it. */
  sponsorShare: boolean;
  /** The event-wide look (set once by the couple at Papic setup). LOCKED — the
   *  guest can't change it; it's baked into every photo they capture. */
  eventStyle: PapicStyle;
  /** Resolved per-event face-tag mode (One-Pool spec §3.4). mode_b (default) →
   *  the on-device embedder is NEVER called: no face descriptor is computed or
   *  transmitted for this guest's captures. Only mode_a (a consented custom-QR
   *  roster) runs `embedFaces`. Resolved server-side, forced to mode_b for
   *  christening/debut. */
  faceMode: PapicFaceMode;
  /** The guest's own personal QR token (server-resolved from the session —
   *  never client-supplied), so the challenge-completion reward can link into
   *  their Story maker at /papic/me/[token]. Null → no reward CTA. */
  storyToken?: string | null;
  /** True when this camera is mounted INSIDE the guest's Event Hub (`/[slug]`
   *  site-body), false on the standalone `/papic/guest` page.
   *
   *  Owner 2026-09-30, on the hub's terms card: "space is too big also should
   *  only be the small frame". The small-card states (terms · blocked · no
   *  camera) used to wrap themselves in a full-page `<main min-h-screen …>`
   *  on BOTH mounts, so inside the hub the card floated in a screen of empty
   *  cream — and nested a `<main>` inside the hub's own `<main>`, which is
   *  invalid HTML. Embedded, the card renders bare (see `CardFrame`).
   *  REQUIRED, like `capApplies`: two mounts, and an optional prop is how one
   *  of them quietly forgets it. Pinned by
   *  `app/[slug]/_components/the-hub-camera-terms-is-only-the-card.test.ts`. */
  embedded: boolean;
  /**
   * 📸 THE WAY BACK (owner 2026-10-01, DECISION_LOG "THE EVENT HUB IS FULL
   * SCREEN WITH ONE EXIT…"): the Event Hub this camera was opened from, and
   * the tab — the × goes back there (Live when opened directly) carrying how
   * many shots landed, and the hub says "N photos added · See them". Null (no
   * event to return to, or the hub's own inline camera) → no ×, no thumbnail.
   */
  exitTo?: { slug: string; tab: HubTabKey | null } | null;
  /** The guest's OWN latest shot, for the thumbnail beside the shutter (server-read). */
  lastShotUrl?: string | null;
  /** 🖼 The guest's own earlier shots in this event's Memories (server-read,
   *  newest first) — the rest of "My shots" after this visit's (owner
   *  2026-10-24: this phone's shots, as a sheet over the camera). */
  myShots?: ReadonlyArray<{ id: string; url: string }> | null;
  /** 🔌 A4-61: the earlier-shots read FAILED — the sheet says so instead of "Your shots land here". */
  myShotsUnread?: boolean;
  /** 🔌 A4-65: the live soft-stop line (`papic_event_pool_config.soft_stop_pct`); null = unread → last-resort default. */
  softStopPct?: number | null;
  /**
   * 📷 ONE CAMERA, AND ITS PRO DRESS (owner 2026-10-24, final: *"Free: plain
   * camera with a small Setnayan mark on saved photos. Pro: their logo on the
   * shutter, theme colours, and their monogram on saved photos. No frames."*;
   * lib/camera-dress.ts). The three looks of 06 Oct are gone — nothing to pick.
   *   · free (or absent): the plain shutter, white corners, neutral pills;
   *   · `pro`: the event's logo (`logo`) on a white shutter, the corners and
   *     the chosen pills in `tint`, the theme's colour.
   * Pro = the event's Logo & QR part or Full Pro, server-read. Standalone (not
   * `embedded`) the camera fills the phone's screen exactly (`100dvh`).
   */
  dress?: { pro: boolean; tint: string; logo: ReactNode | null } | null;
  /** 🏷 The small mark burned into the COPIES of every shot (never the original;
   *  lib/papic-photo-mark.ts). Absent → the Setnayan mark, the free event's. */
  photoMark?: PapicMark | null;
  /**
   * 📷 THE CHAPTER THIS CAMERA SHOOTS INTO (owner 2026-11-01, "THE PAPIC CARD ON HOME SHOOTS INTO A CHAPTER"): the
   * event's chapter now, resolved on the server ONLY when this guest may shoot into it (`papicCameraChapter`). Named on
   * the camera, and every shot carries its id — the server asks again at the shutter. Null: the whole event.
   */
  chapter?: { blockId: string; label: string } | null;
  /**
   * 📷 A claimed SEAT camera on this ONE camera (owner 2026-11-22: *"we only have one camera interface and that
   * should be it"*). The host's own camera and every camera a host hands out open here, not on a second screen.
   * Shots go through the uploader's 'seat' lane (app/api/papic/seat-capture → `recordSeatCapture`, the seat's own
   * fence and meter), "Tag who's in it" tags through `tagSeatCapture`, and the location is stamped at the shutter
   * when the RA 10173 control is on. The guest-only parts — the photo terms, Kwento, Challenges, the face step and
   * "Add from your phone" — are not drawn for a seat (the seat page passes them off).
   */
  seat?: { token: string; geoEnabled: boolean; isAnon?: boolean } | null;
  /**
   * 🏆 A seat camera's challenges (live fault 1 Dec 2026), read by the seat page through `fetchSeatChallenges`: drawn
   * as the same pill, as prompts for the next shot. Null on a seat = the board could not be read (no pill, no guess).
   */
  seatChallenges?: { missions: GuestMissionRow[]; paused: boolean } | null;
};

/**
 * The page around a small-card state. Standalone (`/papic/guest`) the card IS
 * the page, so it is centred on a full-height cream ground. Embedded in the
 * Event Hub the hub already owns the page — the card renders alone, with no
 * `<main>`, no `min-h-screen` and no page-level centring or background.
 */
function CardFrame({
  embedded,
  pad,
  children,
}: {
  embedded: boolean;
  pad: 'py-10' | 'py-12';
  children: ReactNode;
}) {
  if (embedded) return <>{children}</>;
  return (
    <main className={`flex min-h-screen items-center justify-center bg-cream px-4 ${pad} text-ink`}>
      {children}
    </main>
  );
}

/**
 * 📷 What a SEAT camera says when its shot is kept on the phone (lib/papic-upload/schedule.ts KEPT_REFUSALS, seat
 * lane): the seat's own words for its window (lib/papic-seat-capture-refusal-copy.ts) and its paid order. Null →
 * the camera's general "Not sent yet — this shot stays on your phone."
 */
function seatKeptMessage(code: string, media: 'photo' | 'clip'): string | null {
  if (isPapicWindowRefusalCode(code)) return papicSeatCaptureWindowRefusalMessage(code, media, null);
  if (code === 'event_put_away') return EVENT_PUT_AWAY_CAPTURE_COPY;
  if (code === 'awaiting_payment') return 'This camera is waiting for its payment to be confirmed — your shot stays on your phone and sends once it is.';
  if (code === 'uploads_closed') return 'Adding photos is off for this event right now — your shot stays on your phone.';
  if (code === 'revoked' || code === 'not_your_seat') return 'This camera was handed to someone else — your shot stays on your phone.';
  return null;
}

/**
 * Announce that the guest camera just refused a shot for want of points.
 *
 * A window CustomEvent rather than a callback prop, so this ~1,400-line
 * component does not grow page-level state to move one boolean to a sibling.
 * The guest "Add credits" panel listens when NEXT_PUBLIC_PAPIC_GUEST_BUY is on;
 * when it is off nothing is mounted and this dispatch is a no-op, so the camera
 * renders byte-identically either way. Fire-and-forget: it must never be able
 * to break a capture.
 */
function announceOutOfShots(): void {
  try {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent('papic:out-of-shots'));
  } catch {
    /* a missing CustomEvent constructor must not break the camera */
  }
}

export function PapicGuestCapture({
  chapter = null,
  eventName,
  eventId,
  uploadOwner,
  initialRemaining,
  remainingUnread = false,
  total,
  termsAccepted,
  needsFaceEnroll = false,
  faceTaggingWish = null,
  canKwento = false,
  capApplies,
  poolLow: poolLowAtOpen = false,
  poolEmpty: poolEmptyAtOpen = false,
  sponsorShare,
  eventStyle,
  faceMode,
  storyToken = null,
  embedded,
  exitTo = null,
  lastShotUrl = null,
  myShots = null,
  myShotsUnread = false,
  softStopPct = null,
  dress = null,
  photoMark = null,
  seat = null,
  seatChallenges = null,
}: Props) {
  // 📷 Which lane this camera sends on, and the tag its shots carry: a guest's server-signed owner tag, or the
  // seat's claim token (the seat route resolves the seat from it under the claimer's own session).
  const lane: 'guest' | 'seat' = seat ? 'seat' : 'guest';
  const shotOwner: string | null = seat ? seat.token : uploadOwner;
  // 📍 A seat stamps the location at the shutter when the RA 10173 control is on (resolved by the seat page; the
  // record re-gates on write). WATCHED, never asked per shot, so the shutter never waits on a GPS fix — the same
  // rule the old seat screen kept. Inside the iPhone/Android app the watch never starts (no location declared).
  const geoEnabled = seat?.geoEnabled === true;
  const geoFixRef = useRef<{ lat: number; lon: number; accuracyM: number } | null>(null);
  useEffect(() => {
    if (!geoEnabled) return;
    return watchLocation(
      (fix) => {
        geoFixRef.current = fix;
      },
      { enableHighAccuracy: false, maximumAge: 60_000, timeout: 15_000 },
    );
  }, [geoEnabled]);
  const currentGeo = useCallback((): QueuedShot['geo'] | undefined => {
    if (!geoEnabled) return undefined;
    const fix = geoFixRef.current;
    return fix ? { lat: fix.lat, lon: fix.lon, accuracyM: fix.accuracyM } : { unavailable: true };
  }, [geoEnabled]);
  // 📮 Shots the OLD seat screen left in this phone's offline queue still send: wake that queue's drain once.
  useEffect(() => {
    if (seat) void triggerSyncNow();
  }, [seat]);
  const fullScreen = !embedded;
  const pro = dress?.pro === true;
  const tint = pro && dress ? dress.tint : CAMERA_PLAIN_TINT;
  const mark = photoMark ?? SETNAYAN_PHOTO_MARK;
  // 📸 Shots that landed this visit, and the thumbnail of the latest one of
  // THEIRS — the server's on arrival, then each new shot as it saves.
  const [added, setAdded] = useState(0);
  const [thumb, setThumb] = useState<string | null>(lastShotUrl);
  // The event-wide look is LOCKED (couple-set at setup) — baked into every photo.
  const styleRef = useRef<PapicStyle>(eventStyle);
  useEffect(() => {
    styleRef.current = eventStyle;
  }, [eventStyle]);
  // 📸 The person-outline model downloads while the camera opens, so the first shot never waits for it
  // (lib/papic-look-sight.ts). A download only — no frame is read until a photo is taken.
  useEffect(() => {
    warmLookSight();
  }, []);
  // ⚡ ON A mode_a EVENT THE FACE MODELS LOAD WHILE THE CAMERA OPENS (owner 2026-10-30: *"sending photos after taking
  // picture takes so long"*). Each photo's face pass (`prepare.faceVectors`, in the upload queue) runs before the
  // photo counts as prepared, and the FIRST one used to wait for face-api.js and ~12 MB of weights to download — so
  // the first photo sat unsent while they arrived. A download, no face is read; the pass itself is unchanged.
  useEffect(() => {
    if (faceMode !== 'mode_a') return;
    void import('@/lib/face-embed').then((m) => m.warmFaceEmbed()).catch(() => {});
  }, [faceMode]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Clip recorder (Option A).
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef<number>(0);
  const stopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // The id of the newest shot this visit — Kwento + scan-to-tag anchor on it
  // once the uploader records it.
  const latestShotRef = useRef<string | null>(null);
  // Gesture shutter: a hold-timer tells a TAP (photo) from a HOLD (record).
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const didHoldRef = useRef(false);
  // Synchronous mirror of the recorder lifecycle (React `recording` only clears
  // in the async onstop) so a rapid re-press isn't blocked by a stale flag.
  const recordingRef = useRef(false);
  // A clip that has stopped but is still closing — its poster is the camera's
  // last live frame, so the camera must not rest or reopen until it is drawn.
  const clipClosingRef = useRef(false);
  // 🎙 The mic, held ONLY while a clip records (released in its onstop / on unmount), and the take it was opened
  // for — a stop that lands while the mic is still being asked for drops that take instead of recording it.
  const micRef = useRef<MediaStreamTrack | null>(null);
  const takeRef = useRef(0);

  const [busy, setBusy] = useState(false);
  const [remaining, setRemaining] = useState(initialRemaining);
  const [countUnread, setCountUnread] = useState(remainingUnread);
  // The pot's soft-stop STATE (never its figure — PRIV-1): set at open, and raised by a recorded shot's answer (a seat's
  // record step reports `poolLow` when the event's pool crosses its own line, as the old seat screen warned).
  const [poolLow, setPoolLow] = useState(poolLowAtOpen);
  // Clip recording phase + elapsed (for the 5s countdown ring).
  const [recording, setRecording] = useState(false);
  const [recElapsed, setRecElapsed] = useState(0);
  // Public-sharing opt-in (Alaala orb gate · RA 10173). OFF by default and never
  // pre-checked: when ON, each shot this guest captures is sent with
  // share_publicly so the server sets consent_to_public on their own row — one
  // of the two gates the public showcase needs (the couple's approval is the
  // other). A persistent per-session preference, so the guest sets it once.
  const [sharePublicly, setSharePublicly] = useState(false);
  // The share line's <label> also holds the ⓘ button, so it names its checkbox (a tap on the row ticks the box).
  const shareId = useId();
  const [justSaved, setJustSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  // 💌 Kwento (0012) · variant A (owner, 1 Dec 2026, `lib/kwento-invite.ts`): after a photo, a SMALL invite in the
  // controls stack — never over the viewfinder, never a keyboard the guest did not ask for. A tap opens the composer
  // in a half sheet. The invite comes back by the approved rule, not after every shot.
  //   invite        — the small pill ("Tell Ana & Miguel the story?"), leaves by itself after 8 s;
  //   story         — the composer sheet (≤280 chars + the consent tick, RA 10173);
  //   sent / held   — the toast in the invite's slot, with Undo.
  const [kwentoCaptureId, setKwentoCaptureId] = useState<string | null>(null);
  // The phone's own id of that shot, so the sheet can show its thumbnail.
  const [kwentoShotId, setKwentoShotId] = useState<string | null>(null);
  const [kwentoStoryText, setKwentoStoryText] = useState('');
  const [kwentoConsent, setKwentoConsent] = useState(false);
  const [kwentoPhase, setKwentoPhase] = useState<'idle' | 'invite' | 'story' | 'story_sending' | 'sent' | 'held'>(
    'idle',
  );
  const [kwentoError, setKwentoError] = useState<string | null>(null);
  const kwentoPhaseRef = useRef(kwentoPhase);
  kwentoPhaseRef.current = kwentoPhase;
  const kwentoMemoryRef = useRef<KwentoInviteMemory>(KWENTO_INVITE_START);
  // The just-sent message, so the guest can change their mind and delete it.
  // The 24h window + ownership are enforced server-side by the delete RPC.
  const [sentMessageId, setSentMessageId] = useState<string | null>(null);
  const [deletePhase, setDeletePhase] = useState<'idle' | 'deleting' | 'deleted'>('idle');

  // UGC terms gate (Apple 1.2 / Google Play UGC). The guest must accept the
  // objectionable-content terms once before their first capture. If they've
  // already accepted (server-resolved), this is true and the camera shows
  // immediately.
  const [accepted, setAccepted] = useState(termsAccepted);
  const [agreeChecked, setAgreeChecked] = useState(false);
  const [acceptBusy, setAcceptBusy] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);

  // In-camera "add your face" fallback (the straight-to-shooting guest who
  // skipped the RSVP selfie). enrolling swaps the rear capture stream for the
  // front-camera enroll panel; enrolled hides the prompt afterward.
  const [enrolling, setEnrolling] = useState(false);
  const [enrolled, setEnrolled] = useState(false);
  const [promptDismissed, setPromptDismissed] = useState(false);

  // Scan-to-tag (QR fallback) — after a shot, the guest can scan a place-card or
  // table QR to mark who's in it, so it lands in that guest's "Photos of you".
  // Mirrors the seat camera, on the same rear stream.
  const [lastCaptureId, setLastCaptureId] = useState<string | null>(null);
  // The media kind of the last shot (photo tap vs held clip) — so the Papic
  // Challenges panel can name it. A challenge completes with EITHER;
  // papic_guest_captures holds both.
  const [lastCaptureKind, setLastCaptureKind] = useState<'photo' | 'clip' | null>(null);
  // The ARMED Papic Challenge (SELECT → COMMENCE → RETAKE, owner 2026-07-23):
  // lifted from the panel so the capture stage can show what the next shot
  // counts for. The panel owns the mechanic; this is display-only state.
  const [armedChallenge, setArmedChallenge] = useState<ArmedChallenge | null>(null);
  // 🏆 The challenges (one hook): the pill left of Photo ⇄ Snippet, the follow-up line under the shutter.
  // 🏆 A seat shows its event's board as prompts (its page read it); the guest camera fetches its own.
  const challenges = useGuestChallenges({
    lastCaptureId,
    lastCaptureKind,
    onArmedChange: setArmedChallenge,
    seatBoard: seat ? (seatChallenges ?? { missions: [], paused: false }) : null,
  });
  const [tagging, setTagging] = useState(false);
  const [tagCount, setTagCount] = useState(0);
  // Each scan that tagged somebody, in order: the hint line lists them, and the
  // latest is the confirmation chip on the viewfinder ("✓ Ana Reyes tagged").
  const [tagLog, setTagLog] = useState<Array<{ hint: string; chip: string }>>([]);
  const [tagNotice, setTagNotice] = useState<string | null>(null);

  // 📷 THE CAMERA, COMPLETE (owner 2026-10-24, "Okay build it",
  // prototypes/papic_camera_complete_2026-10-24_fable.html):
  //   · Photo ⇄ Snippet — a guest can choose Snippet on purpose; in Snippet a
  //     tap starts and a tap stops (or hold, and let go). Hold-to-record stays
  //     in Photo.
  //   · the rule-of-thirds grid, remembered on the device;
  //   · tap-to-focus, only where the camera reports it can;
  //   · "My shots", a sheet over the camera.
  const [mode, setMode] = useState<'photo' | 'snippet'>('photo');
  const [grid, setGrid] = useState(false);
  const [focusMark, setFocusMark] = useState<{ x: number; y: number; key: number } | null>(null);
  const [shotsOpen, setShotsOpen] = useState(false);
  // This visit's shots, newest first — small copies, kept for the sheet.
  const [sessionShots, setSessionShots] = useState<MyShot[]>([]);
  const snippetDownAtRef = useRef(0);
  const stopOnUpRef = useRef(false);
  const viewfinderRef = useRef<HTMLDivElement>(null);
  // 📐 The 9:16 box the picture is drawn in — exactly the frame the shutter keeps (lib/papic-viewfinder-crop.ts).
  const frameBoxRef = useRef<HTMLDivElement>(null);
  // A phone held sideways delivers a landscape frame: the box turns with it (16:9), as the photo does.
  const [frameSideways, setFrameSideways] = useState(false);
  // 📱 Full screen, the top row and the controls lie OVER the picture; the tools on the picture keep clear of both.
  const topBarRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  const [overlayInsets, setOverlayInsets] = useState({ top: 0, bottom: 0 });
  const tagBusyRef = useRef(false);
  const lastScanRef = useRef<string>('');

  // The live camera + its flip / lens controls (shared hook owns the stream).
  // Hold the camera only behind the UGC gate AND while the front-camera enroll
  // panel isn't using it — the hook re-acquires the rear stream when enroll ends.
  const {
    videoRef,
    streamRef,
    ready,
    camError,
    facing,
    canFlip,
    flip,
    lensOptions,
    lens,
    selectLens,
    crop,
    canFocus,
    focusAt,
    mirrored,
    switching,
    openClipSound,
  } = usePapicCamera({
    enabled: accepted && !blocked && !enrolling,
    // 🎙 No mic while the viewfinder idles — a clip opens it for its own length.
    soundForClipsOnly: true,
    // A camera that comes back never cuts a clip mid-take (a reopen is not a shot) — nor while it closes.
    holdRestart: () => recordingRef.current || clipClosingRef.current,
    // 🌙 The page is hidden: a recording clip stops the way its 10 s cap does, so it is saved; then the camera rests.
    onRest: () => {
      if (recordingRef.current) stopRecording();
    },
  });

  // 📐 The picture's box follows the camera frame's orientation: 9:16, or 16:9 while the phone is held sideways.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const read = () => {
      if (video.videoWidth && video.videoHeight) setFrameSideways(video.videoWidth > video.videoHeight);
    };
    read();
    video.addEventListener('loadedmetadata', read);
    video.addEventListener('resize', read);
    return () => {
      video.removeEventListener('loadedmetadata', read);
      video.removeEventListener('resize', read);
    };
  }, [videoRef, ready]);

  // 📱 Full screen, the tools on the picture (grid, Selfie ⇄ Main, 1×/2×, the corners) sit between the top row and the
  // controls laid over it — measured, so a taller control stack (a challenge line, a Kwento card) moves them up.
  useEffect(() => {
    if (!fullScreen || typeof ResizeObserver === 'undefined') return;
    const top = topBarRef.current;
    const bottom = controlsRef.current;
    if (!top || !bottom) return;
    const measure = () =>
      setOverlayInsets((was) => {
        const next = { top: Math.round(top.getBoundingClientRect().height), bottom: Math.round(bottom.getBoundingClientRect().height) };
        return was.top === next.top && was.bottom === next.bottom ? was : next;
      });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(top);
    ro.observe(bottom);
    return () => ro.disconnect();
  }, [fullScreen]);

  /*
    TWO REFUSALS, TWO SENTENCES.

    `capReached` is the guest's own ceiling — the RPC's `quota_exhausted`, or a
    countdown that has run out on a celebration where the ceiling genuinely
    binds. `poolEmpty` is the CELEBRATION running out, which arrives as a bare
    409 and used to be read as the first one: a guest three photos in was
    congratulated with "That's all 150 photos" for a shot that was thrown away,
    while the buy panel opened to sell shots that also could not be taken.

    🔑 A REFUSAL THAT REUSES ANOTHER REFUSAL'S STATUS CODE INHERITS ITS COPY.

    `exhausted` keeps its name and its job — every shutter/panel guard below
    reads it — but it is now the OR of two named causes rather than a countdown
    from a number nobody chose.
  */
  const [capReached, setCapReached] = useState(false);
  // Which per-guest limit actually bound (S4): the couple's own ceiling, or
  // the platform's flat 150. Server-authoritative (json.reason), never
  // guessed — only capReason === 'guest_spend_ceiling' gets the one extra
  // sentence naming a remedy the flat 150 does not have.
  //
  // 🔒 A CEILING OF 0 IS KNOWN AT OPEN (2026-11-05). The couple's "may not
  // spend" is `ceiling_points = 0` (papic_guest_spend_ceilings), and the
  // platform's own number is a flat 150 — so `capApplies && total <= 0` can only
  // be the couple's own ceiling. Started as 'guest_spend_ceiling' rather than
  // null, the camera says "The host hasn't opened your camera yet" from the first
  // frame, not "That's all 0 photos!" with a thank-you for photos nobody took.
  const cameraNotOpened = capApplies && total <= 0;
  const [capReason, setCapReason] = useState<string | null>(
    cameraNotOpened ? 'guest_spend_ceiling' : null,
  );
  /** The host gave this guest no shots: said ONCE, over the viewfinder — never "all used up". */
  const notOpened = capReason === 'guest_spend_ceiling' && total <= 0;
  // Starts TRUE when the pot was already empty at open (server-read), so the
  // shutter rests before a shot is taken and lost — not after.
  const [poolEmpty, setPoolEmpty] = useState(poolEmptyAtOpen);
  const capExhausted = capReached || (capApplies && remaining <= 0);
  const exhausted = capExhausted || poolEmpty;

  // ── THE LOW STATE (S4, spec § 6b) ───────────────────────────────────────
  // The guest camera had none: it went straight from a number to exhausted.
  // Same soft-stop line the shared pool already warns at
  // (DEFAULT_EVENT_POOL_CONFIG.softStopPct) — there is no separate per-guest
  // threshold to invent, and `total` here is already whichever number binds
  // (the couple's own ceiling, or the platform's flat 150; see fetchGuestQuota).
  const low =
    capApplies &&
    !exhausted &&
    total > 0 &&
    remaining <= Math.floor((total * (100 - (softStopPct ?? DEFAULT_EVENT_POOL_CONFIG.softStopPct))) / 100);

  // ⚠ EVERY SHOT SPENDS LATER. A shot is saved on this phone at the shutter
  // and recorded by the uploader (lib/papic-upload/) when there is signal —
  // seconds later online, hours later after a dead link — and it spends against
  // whichever ceiling binds AT RECORD TIME. This pill is advisory;
  // papic_record_guest_capture is the truth.

  const acceptTerms = useCallback(async () => {
    if (acceptBusy || !agreeChecked) return;
    setAcceptBusy(true);
    setAcceptError(null);
    try {
      const res = await fetch('/api/papic/accept-terms', { method: 'POST' });
      if (!res.ok) throw new Error('accept');
      setAccepted(true);
      // Shots kept for the terms send now (re-review 2026-10-24: terms keep, not drop).
      papicUploader().wake();
      // ── THE FACE STEP POPS ON THE FIRST CLICK (owner 2026-09-21). This is the
      // moment a guest first opens the camera, so it is where "add your face so
      // your photos find you" is asked — ONCE, and never on the page itself.
      // SEPARATE from the terms above and SKIPPABLE (onSkip): biometric consent
      // under RA 10173 must be freely given, so declining it never costs the
      // guest the camera. The small in-camera prompt remains for later.
      if (needsFaceEnroll && !enrolled) setEnrolling(true);
    } catch {
      setAcceptError('Could not save that — check your signal and try again.');
    } finally {
      setAcceptBusy(false);
    }
  }, [acceptBusy, agreeChecked]);

  // Stop any in-flight recording + clear its timers when the component unmounts.
  useEffect(() => {
    return () => {
      if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
      if (tickRef.current) clearInterval(tickRef.current);
      if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
      takeRef.current += 1; // a mic still being asked for is let go when it answers
      const rec = recorderRef.current;
      if (rec && rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          /* already stopped */
        }
      }
      micRef.current?.stop();
      micRef.current = null;
    };
  }, []);

  // The grid is remembered on this device. Storage can be refused (a private
  // window) — the grid then simply starts off.
  useEffect(() => {
    try {
      setGrid(window.localStorage.getItem(PAPIC_GRID_STORAGE_KEY) === '1');
    } catch {
      /* no storage — off */
    }
  }, []);
  const toggleGrid = useCallback(() => {
    setGrid((g) => {
      const next = !g;
      try {
        window.localStorage.setItem(PAPIC_GRID_STORAGE_KEY, next ? '1' : '0');
      } catch {
        /* no storage — this visit only */
      }
      return next;
    });
  }, []);

  // The sheet's small copies live as long as the camera does.
  const sessionUrlsRef = useRef<string[]>([]);
  useEffect(
    () => () => {
      for (const u of sessionUrlsRef.current) URL.revokeObjectURL(u);
    },
    [],
  );
  const keepSessionShot = useCallback((shot: MyShot) => {
    sessionUrlsRef.current.push(shot.url);
    setSessionShots((was) => [shot, ...was]);
    setThumb(shot.url);
  }, []);

  // 🎯 Tap-to-focus — only where the track reports a focus mode; elsewhere a
  // tap on the picture does nothing at all (no square that promises focus).
  const onViewfinderTap = useCallback(
    (e: RMouseEvent<HTMLDivElement>) => {
      if (!canFocus || !ready || switching || tagging || exhausted) return;
      if ((e.target as HTMLElement).closest('button, a, input, label')) return;
      const stage = viewfinderRef.current?.getBoundingClientRect();
      const box = frameBoxRef.current?.getBoundingClientRect();
      const video = videoRef.current;
      if (!stage || !box || !video) return;
      // The tap is read against the 9:16 picture; the square is drawn where the finger was, on the stage.
      const tapX = e.clientX - stage.left;
      const tapY = e.clientY - stage.top;
      const point = focusPointFromTap({
        tapX: e.clientX - box.left,
        tapY: e.clientY - box.top,
        boxW: box.width,
        boxH: box.height,
        videoW: video.videoWidth,
        videoH: video.videoHeight,
        crop: recordingRef.current ? 1 : crop,
        mirrored,
        fit: mode === 'snippet' || recordingRef.current ? 'contain' : 'cover',
      });
      if (!point) return;
      focusAt(point);
      const key = Date.now();
      setFocusMark({ x: tapX, y: tapY, key });
      setTimeout(() => setFocusMark((m) => (m?.key === key ? null : m)), 1200);
    },
    [canFocus, ready, switching, tagging, exhausted, crop, mirrored, mode, focusAt, videoRef],
  );

  const closeShots = useCallback(() => setShotsOpen(false), []);
  // 📲 Add from your phone (guest upload v2, approved 2026-11-13) — opened from My shots' head; the files join THIS
  // camera's queue (same owner tag, same mark), priced at the upload price by the route.
  const [phoneOpen, setPhoneOpen] = useState(false);
  // 🔌 A4-63: never a popup on top of a popup — "Add from your phone" takes the place of My shots.
  const openPhone = useCallback(() => {
    setShotsOpen(false);
    setPhoneOpen(true);
  }, []);
  const closePhone = useCallback(() => setPhoneOpen(false), []);

  // ---- clip recording (Option A) --------------------------------------------

  // What may hold the Kwento invite back on a shot, read when the shot lands (not a dependency of the handler).
  const kwentoBlockRef = useRef({ tagging: false, outOfCredits: false });
  kwentoBlockRef.current = { tagging, outOfCredits: capReached || poolEmpty || (capApplies && remaining <= 0) };

  // After a capture saves (photo OR clip), wire up the Kwento + scan-to-tag
  // affordances anchored on the new capture id. Shared so both paths behave the
  // same. A photo MAY carry the small Kwento invite (the rule in lib/kwento-invite.ts decides); a clip never does.
  const onSavedCapture = useCallback((captureId: string, isPhoto: boolean, shotId: string) => {
    // A story being written stays on its own photo — a new shot never wipes it.
    const writing = kwentoPhaseRef.current === 'story' || kwentoPhaseRef.current === 'story_sending';
    if (canKwento && isPhoto && !writing) {
      const b = kwentoBlockRef.current;
      const asked = kwentoInviteOnShot(kwentoMemoryRef.current, Date.now(), {
        recording: recordingRef.current,
        tagging: b.tagging,
        outOfCredits: b.outOfCredits,
      });
      kwentoMemoryRef.current = asked.memory;
      // An invite still showing for the last photo moves to this one; otherwise the rule decides.
      const showing = kwentoPhaseRef.current === 'invite';
      if (asked.show || showing) {
        setKwentoCaptureId(captureId);
        setKwentoShotId(shotId);
        setKwentoStoryText('');
        setKwentoConsent(false);
        setKwentoError(null);
        setSentMessageId(null);
        setDeletePhase('idle');
        setKwentoPhase('invite');
      }
    }
    setLastCaptureId(captureId);
    setLastCaptureKind(isPhoto ? 'photo' : 'clip');
    setTagging(false);
    setTagCount(0);
    setTagLog([]);
    setTagNotice(null);
    lastScanRef.current = '';
  }, [canKwento]);

  // 🧪 DEVELOP, OFF THE SHUTTER. The look, the JPEG encode and the write to this
  // phone take 100–400 ms on a phone (the look is a pixel pass over 3.7 MP), so
  // they run here, one shot at a time, AFTER the shutter is already free for the
  // next press. A burst never holds more than MAX_DEVELOPING frames in memory:
  // past that, the shutter waits for the oldest to finish (iOS caps canvas memory).
  const developChainRef = useRef<Promise<void>>(Promise.resolve());
  const developingRef = useRef(0);
  const developPhoto = useCallback(
    async (
      canvas: HTMLCanvasElement,
      meta: {
        clientCaptureId: string;
        capturedAtMs: number;
        sharePublicly: boolean;
        style: PapicStyle;
        faceMode: PapicFaceMode;
        /** Retro's drag — the brightest of the live frames after the press, or null (lib/papic-look-sight.ts). */
        trail: Promise<Uint8ClampedArray | null>;
      },
    ) => {
      // FACE-MODE GATE (One-Pool spec §3.4): in mode_b `embedFaces` is NEVER
      // called — no 128-d descriptor is computed and none is transmitted. Only
      // mode_a (a consented custom-QR roster) keeps a CLEAN copy of the frame
      // (before the look, which would wreck face-api's descriptors) for the
      // on-device face pass — which runs in the upload queue, OFF the shutter.
      // ON-DEVICE: only the tiny vectors ever leave the phone, never the face.
      let faceSource: Blob | null = null;
      if (meta.faceMode === 'mode_a') {
        try {
          const { resizeTo } = await import('@/lib/papic-upload/prepare');
          faceSource = await resizeTo(canvas, 1280, 0.85);
        } catch {
          faceSource = null; // best-effort — a face-tag miss never affects the photo
        }
      }
      // Bake the LOCKED event look into the delivered photo (after the clean
      // copy) — in a worker, so the shutter stays pressable while it runs.
      // 📸 What the look decides with (owner 2026-12-05, "PAPIC LOOKS PLAY THEIR TRUE ROLES"): the
      // outline of the people, read from the CLEAN frame (shape only — no face is recognised, nothing is
      // kept), and Retro's trail of live frames. Each is best-effort: null → the look's fallback.
      const [mask, trail] = await Promise.all([
        personMaskFor(canvas).catch(() => null),
        meta.trail.catch(() => null),
      ]);
      // Retro always carries its date stamp (owner 2026-12-05: no switch).
      await developCanvas(canvas, meta.style, {
        inputs: { mask, trail, seed: meta.capturedAtMs & 0xffff },
        stamp: { label: retroStampLabel(eventName), capturedAtMs: meta.capturedAtMs },
      });
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', photoJpegQuality('full')),
      );
      // The small copy for the thumbnail and "My shots" — the look is already on it.
      const small = blob ? await smallThumb(canvas, canvas.width, canvas.height).catch(() => null) : null;
      canvas.width = 0;
      canvas.height = 0;
      if (!blob) {
        setSaveError('Could not grab that frame — try again.');
        return;
      }
      try {
        await saveShot({
          id: meta.clientCaptureId,
          lane,
          eventId,
          media: 'photo',
          capturedAtMs: meta.capturedAtMs,
          // Public-sharing consent for THIS shot (Alaala orb gate) — only true
          // when the guest opted in; the server sets consent_to_public from it.
          sharePublicly: meta.sharePublicly,
          primary: blob,
          faceSource,
          ownerTag: shotOwner,
          mark,
          chapterId: chapter?.blockId ?? null,
          ...(seat ? { geo: currentGeo() } : {}),
        });
      } catch {
        // The phone could not keep it (storage full / private mode). Say so —
        // never a "saved" over a shot that exists nowhere.
        setSaveError("Couldn't save that shot on this phone — free up some space and try again.");
        return;
      }
      markSavedOnPhone(meta.capturedAtMs);
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 900);
      keepSessionShot({ id: meta.clientCaptureId, url: URL.createObjectURL(small ?? blob), media: 'photo' });
    },
    [eventId, eventName, lane, shotOwner, seat, currentGeo, keepSessionShot, mark, chapter?.blockId],
  );

  const capture = useCallback(async () => {
    if (busy || !ready || switching || exhausted || !accepted || blocked) return;
    const video = videoRef.current;
    if (!video) return;

    const w = video.videoWidth;
    const h = video.videoHeight;
    if (!w || !h) return;

    markShutter();
    setSaveError(null);
    if (developingRef.current >= MAX_DEVELOPING) {
      // Backpressure — a long burst waits for the oldest frame to be saved.
      setBusy(true);
      await developChainRef.current;
      setBusy(false);
    }

    // 📸 SAVE FIRST, SEND LATER (owner 2026-10-23: "each phone can shoot
    // continuously while uploading online works on the background"). A FRESH
    // canvas per shot: the frame is grabbed here and the shutter is free; the
    // look, the encode and the write to this phone follow in `developPhoto`,
    // and lib/papic-upload/ sends it, in pieces, when there is signal.
    // 2× on a phone with no 2× of its own is a DIGITAL crop (owner 2026-10-24:
    // "2× shows on every phone") — the centre half of the frame, at its own
    // pixels, exactly what the preview showed.
    // 📐 …and the photo is the ONE frame, 9:16 portrait (owner 2026-10-30: "9:16") — the centre of the camera frame,
    // exactly what the 9:16 viewfinder box shows (lib/papic-viewfinder-crop.ts).
    const { sx, sy, sw, sh } = papicFrameCrop({ width: w, height: h }, crop);
    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh);

    // 🕐 THE SHUTTER — stamped on the frame itself, before the look and the
    // encode, and long before any of the network. Everything after this line
    // can take seconds or, in the queue, hours; none of it is allowed to be the
    // minute this photograph is filed under. Never shown to the guest and never
    // asked of them (owner ruling, 2026-09-07) — the camera simply knows.
    const capturedAtMs = Date.now();
    // 🔁 …and the shutter's own id, minted HERE and carried unchanged by every
    // piece, every retry and every record — so a shot whose "saved" answer was
    // lost on bad signal lands ONCE and is paid for once
    // (lib/papic-client-capture-id.ts).
    const clientCaptureId = newClientCaptureId();
    latestShotRef.current = clientCaptureId;

    developingRef.current += 1;
    // 🎞 Retro's shutter DRAGS in a dark room: the next live frames, while the guest is already free
    // to shoot again. By day there is nothing to trail, so nothing is pumped (no heat for nothing).
    const style = styleRef.current;
    const trail =
      style === 'RETRO' && frameBrightness(canvas) < TRAIL_DARK_BELOW
        ? shutterTrail(video, { sx, sy, sw, sh })
        : Promise.resolve(null);
    const meta = { clientCaptureId, capturedAtMs, sharePublicly, style, faceMode, trail };
    developChainRef.current = developChainRef.current
      .then(() => developPhoto(canvas, meta))
      .catch(() => {})
      .finally(() => {
        developingRef.current -= 1;
      });
    // The countdown moves at the shutter (advisory); the server's figure
    // replaces it as each shot is recorded.
    if (capApplies) setRemaining((r) => Math.max(0, r - papicCaptureCost('photo')));
    markShutterReady();
  }, [
    busy,
    ready,
    switching,
    exhausted,
    accepted,
    blocked,
    sharePublicly,
    capApplies,
    videoRef,
    faceMode,
    developPhoto,
    crop,
  ]);

  // 📮 WHAT THE UPLOADER HEARS BACK. A shot is recorded minutes — or, after a
  // dead hour, hours — after it was taken, so the camera reacts to the
  // uploader's events rather than to a request it made. Two copies of each rule
  // used to live in the photo and clip handlers; there is one now.
  // This camera is open: its event's shots (this guest's) may send from here.
  useEffect(
    () => papicUploader().register({ lane, eventId, ownerTag: shotOwner }),
    [lane, eventId, shotOwner],
  );

  useEffect(() => {
    const uploader = papicUploader();
    return uploader.on((e) => {
      if (e.shot.lane !== lane || e.shot.eventId !== eventId) return;
      if (e.type === 'recorded') {
        const b = e.body as { remaining?: number; captureId?: string | null; poolLow?: boolean };
        setAdded((n) => n + 1);
        if (b.poolLow === true) setPoolLow(true);
        if (typeof b.remaining === 'number') {
          // The server's figure, less what this phone has shot but not yet sent.
          const unsent = uploader
            .snapshot()
            .shots.filter((s) => s.lane === lane && s.eventId === eventId && !s.settled.record && s.id !== e.shot.id)
            .reduce((n, s) => n + papicCaptureCost(s.media, s.durationMs ?? null), 0);
          setRemaining(Math.max(0, b.remaining - unsent));
          setCountUnread(false);
        }
        // Kwento + scan-to-tag anchor on the LATEST shot only.
        if (b.captureId && e.shot.id === latestShotRef.current) {
          onSavedCapture(b.captureId, e.shot.media === 'photo', e.shot.id);
        }
        return;
      }
      if (e.type === 'credits') {
        /*
          TWO REFUSALS, TWO SENTENCES — `quota_exhausted` is THIS guest's own
          ceiling; every other credit refusal is the shared pot. A refusal that
          reuses another refusal's status code inherits its copy. The shot is
          KEPT on the phone either way, and the chip says how many wait.
        */
        if (e.code === 'quota_exhausted') {
          setRemaining(0);
          setCountUnread(false);
          setCapReached(true);
          setCapReason(typeof e.body?.reason === 'string' ? e.body.reason : null);
        } else {
          setPoolEmpty(true);
        }
        setSaveError(null);
        announceOutOfShots();
        return;
      }
      if (e.type === 'kept') {
        // 🔒 The shot is KEPT on this phone (never erased for the window or
        // put-away — review 2026-10-23). 🚨 PUT-AWAY FIRST — it is not "out of shots".
        if (e.code === 'event_put_away') setSaveError(EVENT_PUT_AWAY_CAPTURE_COPY);
        // The terms gate comes back; accepting them sends these same shots.
        else if (e.code === 'terms_required') setAccepted(false);
        else {
          setSaveError(
            (seat ? seatKeptMessage(e.code, e.shot.media) : guestWindowRejectMessage(e.code, e.body?.eventDay)) ??
              'Not sent yet — this shot stays on your phone.',
          );
        }
        return;
      }
      if (e.type === 'refused') {
        // Only the one refusal that ends a shot reaches here.
        if (e.code === 'blocked') setBlocked(true);
        else setSaveError("Couldn't save a shot — the event didn't accept it.");
      }
    });
  }, [lane, seat, eventId, onSavedCapture]);

  // Draw the current frame to the hidden canvas → JPEG poster (the NSFW proxy).
  const grabPoster = useCallback(async (): Promise<Blob | null> => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return null;
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (!w || !h) return null;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, w, h);
    // 🎞 One roll (owner 2026-12-05, choice 6): the clip's poster is developed through the event look, so the
    // gallery thumbnail matches the photos beside it. No date stamp — a poster is not a photograph.
    await developCanvas(canvas, styleRef.current).catch(() => '');
    return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  }, [videoRef]);

  // A finished clip goes to the phone's queue with its poster — the web copy
  // (~0.5 MB, ffmpeg.wasm) is made in the queue's background step, never here,
  // and never blocks the next shot (lib/papic-upload/prepare.ts).
  const saveClip = useCallback(
    async (clip: Blob, durationMs: number, capturedAtMs: number, poster: Blob | null) => {
      setSaveError(null);
      // 🔁 One id for this clip, every piece and every record — see the photo path.
      const clientCaptureId = newClientCaptureId();
      const clamped = Math.min(durationMs, MAX_CLIP_MS);
      try {
        await saveShot({
          id: clientCaptureId,
          lane,
          eventId,
          media: 'clip',
          capturedAtMs,
          durationMs: clamped,
          // Same public-sharing opt-in as photos (Alaala orb gate).
          sharePublicly,
          primary: clip,
          poster,
          ownerTag: shotOwner,
          mark,
          chapterId: chapter?.blockId ?? null,
          ...(seat ? { geo: currentGeo() } : {}),
        });
      } catch {
        setSaveError("Couldn't save that clip on this phone — free up some space and try again.");
        return;
      }
      latestShotRef.current = clientCaptureId;
      if (capApplies) setRemaining((r) => Math.max(0, r - papicCaptureCost('clip', clamped)));
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 900);
      if (poster) {
        const small = await smallThumbOfBlob(poster);
        keepSessionShot({ id: clientCaptureId, url: URL.createObjectURL(small ?? poster), media: 'clip', durationMs: clamped });
      }
    },
    [sharePublicly, eventId, lane, shotOwner, seat, currentGeo, capApplies, keepSessionShot, mark, chapter?.blockId],
  );

  const stopRecording = useCallback(() => {
    // Flip the synchronous flag the instant we ask to stop, so a re-press in the
    // window before onstop fires isn't blocked by a stale flag.
    recordingRef.current = false;
    if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
    if (tickRef.current) clearInterval(tickRef.current);
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        /* already stopped */
      }
    } else {
      // Stopped while the mic was still being asked for: no clip was started — drop the take (its mic is let go
      // when it answers) and clear the REC badge now.
      takeRef.current += 1;
      setRecording(false);
    }
  }, []);

  const startRecording = useCallback(() => {
    if (!ready || switching || exhausted || busy || recordingRef.current || !accepted || blocked) return;
    const stream = streamRef.current;
    if (!stream) return;

    // The press is claimed SYNCHRONOUSLY — the flag, the REC badge — so the matching release always finds a take to
    // stop. The mic is then opened for THIS clip only (the idle viewfinder holds none); a stop that lands before it
    // answers drops the take (`recordingRef` is false by then) and lets the mic go.
    recordingRef.current = true;
    const take = ++takeRef.current;
    setRecElapsed(0);
    setSaveError(null);
    setRecording(true);

    const giveUp = (mic: MediaStreamTrack | null, why: string | null) => {
      mic?.stop();
      if (takeRef.current !== take) return; // a newer take owns the state
      recordingRef.current = false;
      setRecording(false);
      if (why) setSaveError(why);
    };

    void openClipSound().then((mic) => {
      const live = stream.getVideoTracks().some((t) => t.readyState === 'live');
      if (takeRef.current !== take || !recordingRef.current || streamRef.current !== stream || !live) {
        giveUp(mic, null);
        return;
      }

      // Video from the live camera + this clip's own sound (none when the mic was refused — as before).
      const clipStream = mic ? new MediaStream([...stream.getVideoTracks(), mic]) : stream;
      chunksRef.current = [];
      let mimeType = '';
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported) {
        if (MediaRecorder.isTypeSupported('video/mp4')) mimeType = 'video/mp4';
        else if (MediaRecorder.isTypeSupported('video/webm')) mimeType = 'video/webm';
      }
      let rec: MediaRecorder;
      try {
        // Adaptive: cap the clip bitrate on a weak link (undefined = browser default).
        const bitrate = clipVideoBitsPerSecond(getPapicQualityTier());
        const opts: MediaRecorderOptions = {};
        if (mimeType) opts.mimeType = mimeType;
        if (bitrate) opts.videoBitsPerSecond = bitrate;
        rec = new MediaRecorder(clipStream, opts);
      } catch {
        giveUp(mic, 'Recording isn’t supported on this browser — try another phone.');
        return;
      }
      recorderRef.current = rec;
      micRef.current = mic;

      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        // 🎙 The clip is over: the mic goes at once — the viewfinder idles without it.
        if (micRef.current === mic) micRef.current = null;
        mic?.stop();
        recordingRef.current = false;
        clipClosingRef.current = true;
        setRecording(false);
        if (tickRef.current) {
          clearInterval(tickRef.current);
          tickRef.current = null;
        }
        const durationMs = Math.min(Date.now() - startedAtRef.current, MAX_CLIP_MS);
        const type = rec.mimeType || mimeType || 'video/mp4';
        const clip = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        if (clip.size === 0) {
          clipClosingRef.current = false;
          setSaveError('That recording came back empty — try again.');
          return;
        }
        let poster: Blob | null;
        try {
          poster = await grabPoster(); // last live frame ≈ NSFW proxy
        } finally {
          clipClosingRef.current = false;
        }
        // 🕐 The clip's minute is when it OPENED, not when it closed — the same
        // instant `durationMs` is measured from, so the two can never disagree.
        void saveClip(clip, durationMs, startedAtRef.current || Date.now() - durationMs, poster);
      };

      startedAtRef.current = Date.now();
      try {
        rec.start();
      } catch {
        recorderRef.current = null;
        micRef.current = null;
        giveUp(mic, 'Couldn’t start recording — try again.');
        return;
      }

      // HARD 10-second stop — the clip cap (route + RPC clamp too).
      stopTimerRef.current = setTimeout(stopRecording, MAX_CLIP_MS);
      tickRef.current = setInterval(() => {
        setRecElapsed(Math.min(MAX_CLIP_MS, Date.now() - startedAtRef.current));
      }, 100);
    });
  }, [ready, switching, exhausted, busy, accepted, blocked, grabPoster, saveClip, stopRecording, streamRef, openClipSound]);

  // ---- gesture shutter -----------------------------------------------------
  // TAP = photo, HOLD = record (release / 5s cap stops it). One button, no mode
  // toggle. pointerdown arms a hold timer; a release before HOLD_MS is a tap.
  const onShutterDown = useCallback(
    (e: RPointerEvent<HTMLButtonElement>) => {
      if (busy || !ready || switching || exhausted || tagging || !accepted || blocked) return;
      // In Snippet, a press on a running clip is the tap that stops it.
      if (recordingRef.current && mode !== 'snippet') return;
      // Capture the pointer so up/cancel land on this button even if the finger
      // drifts off — robust taps + no stranded recording.
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* unsupported — degrade to plain pointerup */
      }
      if (mode === 'snippet') {
        // SNIPPET: the press starts the clip at once; a tap leaves it running
        // until the next tap, a hold stops it on letting go (onShutterUp).
        if (recordingRef.current) {
          stopOnUpRef.current = true;
          return;
        }
        snippetDownAtRef.current = Date.now();
        if (typeof navigator !== 'undefined') navigator.vibrate?.(40);
        void startRecording();
        return;
      }
      didHoldRef.current = false;
      holdTimerRef.current = setTimeout(() => {
        holdTimerRef.current = null;
        didHoldRef.current = true;
        if (typeof navigator !== 'undefined') navigator.vibrate?.(40);
        void startRecording();
      }, HOLD_MS);
    },
    [busy, ready, switching, exhausted, tagging, accepted, blocked, startRecording, mode],
  );

  const onShutterUp = useCallback(
    (e: RPointerEvent<HTMLButtonElement>) => {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        /* wasn't captured */
      }
      if (mode === 'snippet') {
        if (stopOnUpRef.current) {
          stopOnUpRef.current = false;
          stopRecording();
        } else if (snippetDownAtRef.current && Date.now() - snippetDownAtRef.current >= HOLD_MS) {
          stopRecording(); // a hold — letting go stops it
        }
        snippetDownAtRef.current = 0;
        return;
      }
      if (holdTimerRef.current) {
        clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      if (didHoldRef.current) {
        didHoldRef.current = false;
        stopRecording();
        return;
      }
      void capture();
    },
    [capture, stopRecording, mode],
  );

  // System interruption mid-press — stop a running clip, never fire a photo.
  const onShutterCancel = useCallback(() => {
    if (mode === 'snippet') {
      stopOnUpRef.current = false;
      snippetDownAtRef.current = 0;
      if (recordingRef.current) stopRecording();
      return;
    }
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (didHoldRef.current) {
      didHoldRef.current = false;
      stopRecording();
    }
  }, [stopRecording, mode]);

  // ---- scan-to-tag ---------------------------------------------------------

  const startTagging = useCallback(() => {
    if (!lastCaptureId) return;
    lastScanRef.current = '';
    tagBusyRef.current = false;
    setTagNotice(null);
    setTagLog([]);
    setTagging(true);
  }, [lastCaptureId]);

  const stopTagging = useCallback(() => setTagging(false), []);

  // Act on one decoded QR: POST it to the guest-tag route (which classifies it
  // as a guest or table code, confirms the capture is ours, and writes the tag
  // within this event). The camera keeps running regardless — a miss only
  // steers the next scan.
  const handleScan = useCallback(
    async (raw: string) => {
      if (!lastCaptureId) return;
      let r: Record<string, unknown>;
      if (seat) {
        // 📷 A seat tags through its own action (the seat's claimer, the seat's event) — the same answer, renamed
        // into the guest route's shape so ONE handler draws both.
        try {
          const t = await tagSeatCapture(seat.token, lastCaptureId, raw);
          r = t.ok
            ? {
                ok: true,
                kind: t.kind,
                added: t.added,
                names: t.names,
                tag_count: t.tagCount,
                table_label: t.tableLabel,
                total_at_table: t.totalAtTable,
                truncated: t.truncated,
                already: t.already,
              }
            : { ok: false, error: t.error };
        } catch {
          r = { ok: false, error: 'tag_failed' };
        }
      } else {
        try {
          const res = await fetch(`/api/papic/guest-tag?event=${encodeURIComponent(eventId)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ captureId: lastCaptureId, scanned: raw }),
          });
          r = (await res.json().catch(() => ({ ok: false, error: 'tag_failed' }))) as Record<
            string,
            unknown
          >;
        } catch {
          r = { ok: false, error: 'tag_failed' };
        }
      }

      if (!r.ok) {
        setTagNotice(tagErrorMessage(String(r.error ?? 'tag_failed')));
        // Retry a transient error by clearing the debounce so a held code
        // self-heals; deterministic outcomes stay debounced.
        if (r.error === 'tag_failed') lastScanRef.current = '';
        return;
      }

      if (typeof navigator !== 'undefined') navigator.vibrate?.(60);
      setTagCount(Number(r.tag_count ?? 0));
      const names = Array.isArray(r.names) ? (r.names as string[]) : [];
      const added = Number(r.added ?? 0);
      if (added > 0) {
        // The confirmation: "✓ Ana Reyes tagged" · "✓ Table 4 · 8 added".
        const entry =
          r.kind === 'table'
            ? `${typeof r.table_label === 'string' ? r.table_label : 'Table'} · ${formatCount(added)} added`
            : null;
        const name = names[0] ?? 'Guest';
        setTagLog((prev) => [...prev, entry ? { hint: entry, chip: entry } : { hint: name, chip: `${name} tagged` }]);
      }
      if (r.kind === 'table') {
        const label = typeof r.table_label === 'string' ? r.table_label : 'that table';
        if (added === 0 && Number(r.total_at_table ?? 0) === 0) {
          setTagNotice(`No one’s seated at ${label} yet.`);
        } else if (r.truncated) {
          // `truncated` can no longer be set — the server stopped capping. Kept
          // so an older server payload still reads sensibly.
          setTagNotice(`${label}: added ${added}.`);
        } else if (added === 0) {
          setTagNotice(`Everyone at ${label} is already tagged.`);
        } else {
          setTagNotice(null);
        }
      } else {
        setTagNotice(r.already ? `${names[0] ?? 'They’re'} already tagged.` : null);
      }
    },
    [lastCaptureId, seat, eventId],
  );

  // Decode loop — runs only while the tag sheet is open, on the EXISTING rear
  // stream. Serial + debounced on the raw payload so a held code fires once.
  useEffect(() => {
    if (!tagging) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    void (async () => {
      const detect = await makeQrDetector();
      if (!active) return;
      const loop = async () => {
        if (!active) return;
        const video = videoRef.current;
        if (video && !tagBusyRef.current) {
          const raw = await detect(video).catch(() => null);
          if (active && raw && raw !== lastScanRef.current) {
            lastScanRef.current = raw;
            tagBusyRef.current = true;
            try {
              await handleScan(raw);
            } finally {
              tagBusyRef.current = false;
            }
          }
        }
        if (active) timer = setTimeout(loop, 200);
      };
      void loop();
    })();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [tagging, handleScan, videoRef]);

  // ---- Kwento invite · it leaves by itself ----------------------------------

  // Left alone, the invite leaves after KWENTO_INVITE_LIFE_MS with no countdown shown; three ignored in a row are one
  // dismiss. A new invite (another photo) restarts its life.
  useEffect(() => {
    if (kwentoPhase !== 'invite') return;
    const t = setTimeout(() => {
      kwentoMemoryRef.current = kwentoInviteIgnored(kwentoMemoryRef.current, Date.now());
      setKwentoPhase((p) => (p === 'invite' ? 'idle' : p));
    }, KWENTO_INVITE_LIFE_MS);
    return () => clearTimeout(t);
  }, [kwentoPhase, kwentoCaptureId]);

  const openKwento = useCallback(() => {
    kwentoMemoryRef.current = kwentoInviteOpened(kwentoMemoryRef.current);
    setKwentoPhase('story');
  }, []);

  // ✕ on the invite, or closing the sheet without sending: the invite waits (lib/kwento-invite.ts).
  const dismissKwento = useCallback(() => {
    kwentoMemoryRef.current = kwentoInviteDismissed(kwentoMemoryRef.current, Date.now());
    setKwentoPhase('idle');
    setKwentoError(null);
  }, []);

  const sendStory = async () => {
    if (!kwentoCaptureId || kwentoPhase === 'story_sending') return;
    const text = kwentoStoryText.trim();
    if (text.length < 1 || !kwentoConsent) return;
    setKwentoPhase('story_sending');
    setKwentoError(null);
    try {
      const res = await fetch(`/api/papic/kwento?event=${encodeURIComponent(eventId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          captureId: kwentoCaptureId,
          body: text,
          voiceDepth: 'story',
          consent: true,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        state?: string;
        error?: string;
        messageId?: string;
      };
      if (res.ok && json.ok) {
        kwentoMemoryRef.current = kwentoStorySent(kwentoMemoryRef.current);
        setKwentoPhase(json.state === 'flagged' ? 'held' : 'sent');
        setSentMessageId(json.messageId ?? null);
        setDeletePhase('idle');
        return;
      }
      setKwentoPhase('story');
      setKwentoError(
        json.error === 'keep_it_sweet'
          ? "Let's keep it sweet 💛 — try rephrasing that one."
          : json.error === 'limit_reached'
            ? "You've shared all the photo notes this event allows — salamat!"
            : json.error === 'too_fast'
              ? 'One photo note at a time — give it a few seconds.'
              : "That didn't send — try again.",
      );
    } catch {
      setKwentoPhase('story');
      setKwentoError('No signal — try again in a moment.');
    }
  };

  const deleteKwento = async () => {
    if (!sentMessageId || deletePhase === 'deleting') return;
    setDeletePhase('deleting');
    try {
      const res = await fetch('/api/papic/kwento/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId: sentMessageId }),
      });
      setDeletePhase(res.ok ? 'deleted' : 'idle');
    } catch {
      setDeletePhase('idle');
    }
  };

  if (blocked) {
    return (
      <CardFrame embedded={embedded} pad="py-12">
        <div data-papic-camera-stopped="" className="mx-auto w-full max-w-md rounded-2xl border border-ink/10 bg-surface p-7 text-center text-ink shadow-sm">
          <CircleAlert aria-hidden className="mx-auto h-7 w-7 text-terracotta" strokeWidth={1.75} />
          <h1 className="mt-3 text-xl font-semibold tracking-tight">Camera unavailable</h1>
          <p className="mt-2 text-sm text-ink/65">
            The host has turned off your guest camera for this event. If you
            think this is a mistake, reach out to the host directly.
          </p>
        </div>
      </CardFrame>
    );
  }

  // UGC terms-of-use gate — shown once, before the first capture. Defines what
  // counts as objectionable content and requires explicit acceptance (Apple
  // 1.2 / Google Play UGC EULA requirement).
  if (!accepted) {
    return (
      <CardFrame embedded={embedded} pad="py-10">
        <div className="sn-rise mx-auto w-full max-w-md rounded-2xl border border-ink/10 bg-surface p-7 text-ink shadow-sm">
          <ShieldCheck aria-hidden className="h-7 w-7 text-mulberry" strokeWidth={1.75} />
          <h1 className="mt-3 text-xl font-semibold tracking-tight">
            Before you start shooting
          </h1>
          <p className="mt-2 text-sm text-ink/70">
            Your photos go straight into {eventName}&rsquo;s Memories and may be
            seen by other guests and the host. By using this camera you agree
            to our{' '}
            <a
              href="/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-mulberry underline underline-offset-2"
            >
              Terms of Use
            </a>{' '}
            and to keep your shots free of objectionable content.
          </p>
          <ul className="mt-4 space-y-1.5 text-sm text-ink/65">
            <li>· No nudity, sexual, or explicit content.</li>
            <li>· No violence, hate, or harassment of any guest.</li>
            <li>· Only candid moments from this event.</li>
          </ul>
          <p className="mt-3 text-xs text-ink/55">
            The host can hide any photo, report it to Setnayan, and block your
            camera. Reported content is reviewed by our team.
          </p>

          <label className="mt-5 flex items-start gap-3 rounded-xl border border-ink/10 bg-cream px-4 py-3 text-sm text-ink/80">
            <input
              type="checkbox"
              checked={agreeChecked}
              onChange={(e) => setAgreeChecked(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-mulberry"
            />
            <span>I agree to the Terms of Use and will only share appropriate photos.</span>
          </label>

          {acceptError && (
            <p role="alert" className="mt-3 text-center text-xs text-terracotta">
              {acceptError}
            </p>
          )}

          <ActionButton
            tone="brand"
            main
            icon={Camera}
            label="Agree & open my camera"
            busy={acceptBusy ? 'Opening my camera…' : null}
            disabled={!agreeChecked}
            onClick={acceptTerms}
            className="mt-5 w-full"
          />
        </div>
      </CardFrame>
    );
  }

  if (camError) {
    return (
      <CardFrame embedded={embedded} pad="py-12">
        <div data-papic-camera-stopped="" className="mx-auto w-full max-w-md rounded-2xl border border-ink/10 bg-surface p-7 text-center text-ink shadow-sm">
          <CircleAlert aria-hidden className="mx-auto h-7 w-7 text-terracotta" strokeWidth={1.75} />
          <h1 className="mt-3 text-xl font-semibold tracking-tight">We need your camera</h1>
          <p className="mt-2 text-sm text-ink/65">
            Allow camera access for Setnayan in your browser, then reload this
            page to start shooting.
          </p>
          {/* 📷 HOW, ON THE PHONE IN THE HAND (Walkthrough 5 G1, 1 Dec 2026): the card said "allow it" and stopped. */}
          <ul className="mt-4 space-y-2 text-left text-sm text-ink/70" data-papic-camera-steps="">
            <li>
              <b className="font-semibold text-ink">iPhone:</b> tap <b className="font-semibold">aA</b> in the address bar ›
              Website Settings › Camera › Allow.
            </li>
            {/* 🍎 Hidden inside the iPhone app (App Review: no other platform named there) — the iPhone line is its answer. */}
            <li data-web-only="">
              <b className="font-semibold text-ink">Android:</b> tap the icon left of the address › Permissions › Camera ›
              Allow.
            </li>
          </ul>
          <ActionButton tone="brand" main icon={ReloadIcon} label="Reload & try again" onClick={() => window.location.reload()} className="mt-5 w-full" />
          {/* ↩ NEVER A DEAD END (Walkthrough 5 G1): the guest came from the Event Hub (`?from=…&back=…`) — the way back is
              the camera's own ✕ door, here as a word. */}
          {exitTo ? (
            <ActionButton tone="neutral" icon={BackIcon} label="Back to the event" href={cameraExitHref(exitTo.slug, exitTo.tab, added)} className="mt-2 w-full" />
          ) : null}
        </div>
      </CardFrame>
    );
  }

  // Face enroll panel — the front-camera selfie owns the camera while this is
  // up (the rear capture stream was released by the effect above).
  if (enrolling) {
    return (
      <main className="flex min-h-screen flex-col bg-ink px-4 py-8 text-cream">
        <div className="sn-rise mx-auto mt-6 w-full max-w-md">
          <DayOfFaceEnroll
            context="guest_camera"
            faceMode={faceMode}
            wish={faceTaggingWish}
            onDone={() => {
              setEnrolled(true);
              setEnrolling(false);
            }}
            onSkip={() => setEnrolling(false)}
            /* "No thanks" — back to the camera, and no face prompt again. */
            onDecline={() => {
              setPromptDismissed(true);
              setEnrolling(false);
            }}
          />
        </div>
      </main>
    );
  }

  // Hoisted before JSX so the sheet's `open` and its busy flag read the same phase.
  const isStorySending = kwentoPhase === 'story_sending';
  const kwentoSay = kwentoWords(kwentoCelebrant(eventName));
  const kwentoThumb = kwentoShotId ? (sessionShots.find((s) => s.id === kwentoShotId)?.url ?? null) : null;

  /* 🖼 My shots: this visit's (a shot still on the phone marked "waiting"), then
     the earlier ones already in this event's Memories (the sheet marks waiting). */
  const myShotsList: MyShot[] = [
    ...sessionShots,
    ...(myShots ?? []).map((sh) => ({ id: sh.id, url: sh.url, media: 'photo' as const })),
  ];

  /* 📷 The Pro dress puts the event's logo on a white shutter; free is the plain shutter. */
  const shutterLogo = pro && dress?.logo ? dress.logo : null;

  return (
    <main
      data-camera-dress={pro ? 'pro' : 'free'}
      className={
        fullScreen
          ? 'fixed inset-0 z-30 h-[100dvh] overflow-hidden overscroll-none bg-ink text-cream'
          : 'flex min-h-screen flex-col bg-ink text-cream'
      }
    >
      {/* 📱 THE CAMERA PAGE IS EXACTLY THE SCREEN (owner 2026-10-30: "scroll free full screen camera page that works on
          browser and app"): a fixed stage the browser sizes (toolbar shown or hidden, the app's WKWebView), the
          document held still behind it, the picture edge to edge and every control laid over it. */}
      {fullScreen ? <CameraPageLock /> : null}
      <div
        ref={topBarRef}
        data-camera-top=""
        className={fullScreen ? 'absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-ink/75 via-ink/35 to-transparent' : 'contents'}
      >
      {/* 📱 The camera is full screen: its ✕ row clears the iPhone's clock and Dynamic Island, and the side insets
          (owner 2026-10-30). env() is 0 on a desktop, so the row is where it was. 🔒
          app/[slug]/_lib/the-hub-clears-the-island.test.ts. */}
      <header className={`flex items-center pb-3 pl-[max(1rem,var(--sn-safe-l))] pr-[max(1rem,var(--sn-safe-r))] pt-[max(0.75rem,env(safe-area-inset-top,0px))] ${exitTo ? 'justify-between' : 'justify-end'}`}>
        {/* ✕ ONE EXIT, TOP-LEFT — back to the Event Hub tab this was opened
            from, with the count of shots that landed. */}
        {exitTo ? (
          <a
            data-camera-exit=""
            href={cameraExitHref(exitTo.slug, exitTo.tab, added)}
            aria-label="Close the camera"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-cream/10 text-cream hover:bg-cream/20"
          >
            <X aria-hidden className="h-5 w-5" strokeWidth={2} />
          </a>
        ) : null}
        {/* A PERSONAL COUNTDOWN ONLY WHERE ONE IS REAL.
            It used to be unconditional, so every guest on every celebration was
            shown a number counting down to a ceiling the database does not
            apply. Where the pot is the ceiling there is no personal allowance to
            print — so we print nothing, until the POT itself is running low, and
            then we name the celebration's own number rather than invent a
            per-guest one. "Unlimited" is gone with the same reasoning: a pot is
            finite, and saying otherwise would be a promise we cannot keep.

            🔒 AND IT NO LONGER NAMES THE CELEBRATION'S NUMBER (owner-locked,
            PRIV-1). The pot branch below used to read "N left for everyone" —
            the couple's remaining credits, printed for a guest who is not an
            event member on either of this component's two mounts. The warning
            survives because the guest genuinely needs it; the figure does not,
            because it is the couple's money.

            ⚠ THE PERSONAL COUNTER ABOVE IT IS A DIFFERENT THING AND STAYS. That
            number is the READER'S OWN allowance — her 150, or the ceiling the
            couple set on her — and hiding a guest's own number from that guest
            would be a second bug wearing this one's clothes. */}
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
        {/* 📷 The chapter these shots go into (owner 2026-11-01) — a name, not a control. */}
        {chapter ? (
          <span className="inline-flex min-w-0 max-w-[13rem] items-center gap-1.5 rounded-full bg-cream/10 px-3 py-1 text-xs font-medium text-cream" data-papic-camera-chapter={chapter.blockId}>
            <BookOpen aria-hidden className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
            <span className="truncate">{chapter.label}</span>
          </span>
        ) : null}
        {/* 📡 Save first, send later — the uploader's one line (details in ⓘ). */}
        <PapicUploadChip readyWhenIdle />
        {/* The event's credits ran out: the camera says so over the picture and the
            status chip counts what waits — a personal count beside it would read as
            shots still to take (owner prototype 2026-10-24 hides it). */}
        {capApplies && !poolEmpty ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-cream/10 px-3 py-1 text-xs font-medium text-cream" data-tour="camera-credits">
            <ImageIcon aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
            {countUnread ? 'Credits: couldn’t read' : low ? `Running low — ${formatCount(remaining)} ${remaining === 1 ? 'credit' : 'credits'} left` : `${formatCount(remaining)} ${remaining === 1 ? 'credit' : 'credits'} left`}
            {sponsorShare ? <span className="text-cream/60">· a sponsor’s share</span> : null}
          </span>
        ) : poolEmpty ? null /* run out: the camera says so itself — "running low" would be false */ : poolLow ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-cream/10 px-3 py-1 text-xs font-medium text-cream" data-tour="camera-credits">
            <ImageIcon aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
            Running low for everyone
          </span>
        ) : null}
        </div>
      </header>

      {/* In-camera "add your face" fallback — catches the guest who jumped
          straight to shooting without enrolling on their landing page. Opens the
          front-camera selfie panel; dismissible. QR scan is the fallback either way. */}
      {/* 🛟 A SEAT CLAIMED WITHOUT AN ACCOUNT (carried from the old seat screen, 2026-10-30): one slim line over the
          picture — the shots are the event's either way, but the photographer's own access to them ends with this tab
          unless they save an account. It grows gold with what there is to lose. */}
      {seat?.isAnon ? (
        <a
          data-camera-save-account=""
          href={`/signup?next=${encodeURIComponent(`/papic/seat/${seat.token}`)}`}
          className={
            sessionShots.length > 0
              ? 'mx-4 mb-1 flex min-h-11 items-center gap-2 rounded-full border-2 border-champagne-gold bg-champagne-gold/35 py-1 pl-3 pr-1 text-xs text-cream transition hover:bg-champagne-gold/30'
              : 'mx-4 mb-1 flex min-h-11 items-center gap-2 rounded-full border border-champagne-gold/40 bg-ink/60 py-1 pl-3 pr-1 text-xs text-cream/85 transition hover:bg-champagne-gold/15'
          }
        >
          <ShieldCheck aria-hidden className={sessionShots.length > 0 ? 'h-5 w-5 shrink-0 text-champagne-gold' : 'h-4 w-4 shrink-0 text-champagne-gold'} strokeWidth={1.9} />
          <span className="min-w-0 flex-1 truncate">
            {sessionShots.length > 0 ? (
              <>
                <span className="font-semibold text-cream">
                  {formatCount(sessionShots.length)} {sessionShots.length === 1 ? 'shot' : 'shots'} — only on this phone
                </span>
                <span className="sr-only"> Save them to your account or they go when you close this tab.</span>
              </>
            ) : (
              <>
                <span className="font-medium text-cream">Shooting as a guest</span>
                <span className="sr-only"> Save these to your Setnayan account to find them later.</span>
              </>
            )}
          </span>
          <span className={sessionShots.length > 0 ? 'shrink-0 rounded-full bg-cream px-3 py-1 font-semibold text-ink' : 'shrink-0 rounded-full bg-cream/15 px-2.5 py-1 font-medium text-cream'}>
            Save
          </span>
        </a>
      ) : null}
      {needsFaceEnroll && !enrolled && !promptDismissed ? (
        <div className="mx-3 mb-1 flex items-center gap-2 rounded-xl bg-cream/10 px-3 py-2 text-xs text-cream/90">
          <Sparkles aria-hidden className="h-4 w-4 shrink-0 text-cream" strokeWidth={1.75} />
          <button
            type="button"
            onClick={() => setEnrolling(true)}
            className="flex-1 text-left font-medium underline-offset-2 hover:underline"
          >
            Add your face so your photos find you
          </button>
          <button
            type="button"
            onClick={() => setPromptDismissed(true)}
            aria-label="Dismiss"
            className="shrink-0 rounded-full p-1 text-cream/60 hover:text-cream"
          >
            <X aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
          </button>
        </div>
      ) : null}
      </div>

      <div
        ref={viewfinderRef}
        onClick={onViewfinderTap}
        className={fullScreen ? 'absolute inset-0 overflow-hidden' : 'relative flex-1 overflow-hidden'}
      >
        {/* 📐 THE PICTURE IS THE PHOTO (owner 2026-10-30: "9:16"): one 9:16 box — 16:9 while the phone is held
            sideways — as large as the screen allows, the camera `object-cover` inside it. That is exactly the frame
            the shutter keeps (`papicFrameCrop`), at 1× and at the digital 2×. */}
        <div className="absolute inset-0 flex items-center justify-center [container-type:size]">
        <div
          ref={frameBoxRef}
          data-camera-frame={frameSideways ? '16:9' : '9:16'}
          className="relative overflow-hidden"
          style={{
            aspectRatio: frameSideways ? '16 / 9' : '9 / 16',
            width: frameSideways ? 'min(100cqw, 100cqh * 16 / 9)' : 'min(100cqw, 100cqh * 9 / 16)',
          }}
        >
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          /* 📐 A clip records the camera's WHOLE frame (cropping a recording means re-encoding it on the phone), so
             Snippet (and a hold that is recording) shows the whole frame inside the box — the camera is asked for
             16:9, so on most phones that frame IS 9:16 and nothing changes; a photo keeps the 9:16 box
             (`papicFrameCrop`). On screen is what is kept, both ways (owner 2026-10-30). */
          className={`h-full w-full ${mode === 'snippet' || recording ? 'object-contain' : 'object-cover'}`}
          /* Live preview of the locked event look — presentation-only, so the
             captured pixels (and the clean face embed) are unaffected. The plain
             look draws no filter at all (a filter is a GPU pass on every frame).
             A digital 2× scales the preview about its centre — except while a
             clip records: a clip is the whole frame, so the preview says so. */
          style={{
            transform: [mirrored ? 'scaleX(-1)' : '', crop > 1 && !recording ? `scale(${crop})` : '']
              .filter(Boolean)
              .join(' ') || undefined,
            filter: liveViewFilter(eventStyle),
          }}
        />
        {grid && !tagging && !exhausted ? <GuestGridLines /> : null}
        </div>
        </div>
        {/* The tools on the picture: full screen they keep between the top row and the controls laid over it. */}
        <div
          data-camera-tools=""
          className={fullScreen ? 'pointer-events-none absolute inset-x-0 [&_button]:pointer-events-auto' : 'contents'}
          style={fullScreen ? { top: overlayInsets.top, bottom: overlayInsets.bottom } : undefined}
        >
        {/* 🎯 THE FOCUS CORNERS — white, or the theme's colour on a Pro event. */}
        {/* Inset as the prototype draws them — clear of the grid button and the Selfie · Main pill above. */}
        {!tagging && !exhausted ? <FocusCorners tint={tint} inset="inset-x-8 top-[60px] bottom-16" /> : null}
        {((!ready && !exhausted) || switching) && (
          /* 🌫 The one scrim, its camera depth (`--sn-scrim-solid`, themes audit § 2.5), and the step in words — no
             spinner (Ghost: known words show at once). */
          <div
            role="status"
            aria-label={switching ? 'Switching camera…' : 'Opening the camera…'}
            className="absolute inset-0 flex items-center justify-center bg-[var(--sn-scrim-solid)] backdrop-blur-[var(--sn-scrim-blur)]"
          >
            <Ghost known={switching ? 'Switching camera…' : 'Opening the camera…'} textClassName="text-sm text-cream/70" />
          </div>
        )}
        {/* Flip + lens controls (each gated to what the device exposes; hidden
            while recording / tagging so the stage stays clean). */}
        {ready && !exhausted && !tagging && !recording && (
          <GuestCameraTools
            grid={grid}
            onGrid={toggleGrid}
            canFlip={canFlip}
            selfie={facing === 'user'}
            onFlip={flip}
            steps={zoomSteps(lensOptions, facing)}
            lens={lens}
            onSelectLens={selectLens}
            disabled={switching}
            tint={pro ? tint : null}
          />
        )}
        {/* 🏷 Tag who's in it — the scanner is a framed window over the picture. */}
        {tagging ? <TagScannerOverlay tagCount={tagCount} confirmation={tagLog.at(-1)?.chip ?? null} /> : null}
        {recording && (
          <>
            <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-terracotta/90 px-2.5 py-1 text-xs font-semibold text-cream">
              <span className="h-2 w-2 animate-pulse rounded-full bg-cream" />
              REC
            </span>
            {/* 10-second countdown as a bottom progress bar. */}
            <div className="absolute inset-x-0 bottom-0 h-1.5 bg-cream/20">
              <div
                className="h-full bg-terracotta transition-[width] duration-100 ease-linear"
                style={{ width: `${Math.round((recElapsed / MAX_CLIP_MS) * 100)}%` }}
              />
            </div>
          </>
        )}
        {/* ARMED-CHALLENGE indicator (SELECT → COMMENCE) — shows on the stage
            what the next shot counts for, until the capture completes it. */}
        {armedChallenge && !exhausted ? (
          <span className="absolute inset-x-3 bottom-16 mx-auto inline-flex w-fit max-w-full items-center gap-1.5 rounded-full bg-ink/70 px-3 py-1.5 text-xs font-medium text-cream">
            <Trophy aria-hidden className="h-3.5 w-3.5 shrink-0 text-cream" strokeWidth={2} />
            <span className="truncate">
              Next shot: {armedChallenge.prompt}
            </span>
          </span>
        ) : null}
        {justSaved && (
          <div className="absolute inset-0 flex items-center justify-center bg-cream/15">
            <span className="inline-flex items-center gap-2 rounded-full bg-ink/70 px-4 py-2 text-sm font-medium text-cream">
              <Check aria-hidden className="h-4 w-4" strokeWidth={2.5} /> Saved
            </span>
          </div>
        )}
        {exhausted && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-ink/85 px-6 text-center">
            {poolEmpty ? (
              /* THE CELEBRATION ran out, not this guest. No tick and no thank-you
                 — nothing was finished here, and congratulating somebody for a
                 shot that was thrown away is the exact defect this splits. */
              <>
                <ImageIcon aria-hidden className="h-8 w-8 text-cream" strokeWidth={2} />
                <p className="text-base font-semibold" data-papic-pool-empty="">
                  This event&rsquo;s credits have run out — the hosts can add more.
                </p>
                <p className="text-sm text-cream/70">
                  Everybody here shares one set of credits. Your camera starts again
                  the moment they do.
                </p>
              </>
            ) : notOpened ? (
              /* THE HOST GAVE THIS GUEST NO SHOTS (a ceiling of 0) — nothing was
                 used up and nothing finished, so no tick and no thank-you. */
              <>
                <Camera aria-hidden className="h-8 w-8 text-cream" strokeWidth={2} />
                <p className="text-base font-semibold" data-papic-camera-not-opened="">
                  The host hasn&rsquo;t opened your camera yet
                </p>
                <p className="text-sm text-cream/70">
                  Your camera starts here the moment they do.
                </p>
              </>
            ) : (
              <>
                <Check aria-hidden className="h-8 w-8 text-cream" strokeWidth={2} />
                <p className="text-base font-semibold">That&rsquo;s all {formatCount(total)} photos!</p>
                <p className="text-sm text-cream/70">
                  Thank you for helping capture {eventName}. They’ll treasure these.
                </p>
                {/* THE ONE SENTENCE OF DIFFERENCE (S4, per owner ruling relayed
                    2026-08-30): a ceiling the COUPLE set has a remedy the
                    platform's flat 150 does not. Scoped tight — names that a
                    remedy exists without promising it happens, without
                    implying anything just taken was lost, and without sending
                    her to go ask them mid-celebration. Server-authoritative:
                    only fires when the RPC itself says `guest_spend_ceiling`. */}
                {capReason === 'guest_spend_ceiling' ? (
                  <p className="text-sm text-cream/70">
                    This is the limit the host set for you — they can raise it at
                    any time.
                  </p>
                ) : null}
              </>
            )}
          </div>
        )}
        </div>
        {focusMark ? <GuestFocusSquare key={focusMark.key} x={focusMark.x} y={focusMark.y} /> : null}
      </div>

      {/* 📱 Full screen the controls lie OVER the picture, in the lower third (house rule: tools in the thumb zone),
          on a soft scrim, above the home indicator. Stacked from the bottom, so a line that comes and goes (a
          challenge, a Kwento card, a recording's countdown) never moves the shutter under the guest's thumb. */}
      <div
        ref={controlsRef}
        data-camera-controls=""
        className={
          fullScreen
            ? 'absolute inset-x-0 bottom-0 z-20 flex flex-col gap-3 bg-gradient-to-t from-ink/85 via-ink/55 to-transparent pb-[max(1rem,env(safe-area-inset-bottom,0px))] pl-[max(1rem,var(--sn-safe-l))] pr-[max(1rem,var(--sn-safe-r))] pt-10'
            : 'space-y-3 px-4 pb-8 pt-4'
        }
      >
        {saveError && <p className="order-2 text-center text-xs text-cream/80">{saveError}</p>}

        {/* 📷 PHOTO ⇄ SNIPPET (owner 2026-10-24) — one pill, so a guest can
            choose Snippet on purpose. Hold-to-record still works in Photo. */}
        <div className="order-4 flex items-center justify-between gap-2">
          {/* 🏆 "Challenge · … ▾" — the event's running challenges as one dropdown (owner prototype 2026-10-24). */}
          {!exhausted ? <span className="inline-flex" data-tour="camera-challenge"><ChallengePill c={challenges} /></span> : null}
          <div role="group" aria-label="Photo or snippet" data-tour="camera-mode" className="ml-auto flex shrink-0 gap-0.5 rounded-full bg-cream/10 p-[3px]">
            {(['photo', 'snippet'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                disabled={recording}
                onClick={() => setMode(m)}
                data-camera-mode={m}
                className={`relative h-8 min-h-0 rounded-full px-3 text-[12.5px] font-semibold transition after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-[''] ${
                  mode === m ? 'bg-cream text-ink' : 'text-cream/75'
                }`}
              >
                {m === 'photo' ? 'Photo' : 'Snippet'}
              </button>
            ))}
          </div>
          {/* ⓘ Full screen, how the shutter works lives in the ⓘ (details go in the ⓘ), not in a line under it. */}
          {fullScreen ? (
            <InfoTip
              label=""
              ariaLabel="How the shutter works"
              align="end"
              className="shrink-0 [&_button]:border-cream/50 [&_button]:text-cream/80"
            >
              {mode === 'snippet'
                ? 'Tap to start a snippet; tap again, or let go, to stop (up to 10s).'
                : 'Tap for a photo. Press and hold to record a snippet (up to 10s).'}
            </InfoTip>
          ) : null}
        </div>

        {/* THE gesture shutter: tap = photo, press-and-hold = record. Pointer
            events (not onClick) drive the hold detection; the guards kill iOS
            long-press selection / the context menu so a hold reliably records.
            Run out, it stays drawn and rests (disabled) — owner prototype 2026-10-24. */}
        <div className="relative order-5 flex h-[84px] shrink-0 items-center justify-center">
            {/* 🖼 MY SHOTS, one tap away — a sheet OVER the camera, never a new
                page (owner 2026-10-24, pick 3). The badge counts shots still on
                this phone while they cannot send. */}
            <button
              type="button"
              data-camera-thumb=""
              onClick={() => setShotsOpen(true)}
              data-tour="camera-shots"
              aria-label="My shots"
              aria-haspopup="dialog"
              aria-expanded={shotsOpen}
              className="absolute left-0 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-lg border-2 border-cream/70 bg-cream/10"
            >
              <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-md">
                {thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumb} alt="" className="h-full w-full object-cover" />
                ) : (
                  <ImageIcon aria-hidden className="h-5 w-5 text-cream/70" strokeWidth={1.75} />
                )}
              </span>
              <MyShotsWaitingBadge eventId={eventId} />
            </button>
            <div className="relative h-[4.5rem] w-[4.5rem]">
              {recording && (
                <svg
                  aria-hidden
                  viewBox="0 0 72 72"
                  className="pointer-events-none absolute inset-0 -rotate-90"
                >
                  <circle cx="36" cy="36" r="32" fill="none" stroke="rgb(var(--color-cream) / 0.18)" strokeWidth="4" />
                  <circle
                    cx="36"
                    cy="36"
                    r="32"
                    fill="none"
                    stroke="rgb(var(--color-terracotta))"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 32}
                    strokeDashoffset={2 * Math.PI * 32 * Math.min(recElapsed / MAX_CLIP_MS, 1)}
                    style={{ transition: 'stroke-dashoffset 100ms linear' }}
                  />
                </svg>
              )}
              <button
                type="button"
                onPointerDown={onShutterDown}
                onPointerUp={onShutterUp}
                onPointerCancel={onShutterCancel}
                onContextMenu={(e) => e.preventDefault()}
                disabled={busy || !ready || switching || tagging || exhausted}
                aria-label={
                  recording
                    ? mode === 'snippet'
                      ? 'Recording — tap to stop'
                      : 'Recording — release to stop'
                    : mode === 'snippet'
                      ? 'Tap to start a snippet, tap again to stop'
                      : 'Tap to take a photo, or press and hold to record a snippet'
                }
                /* Working: the shutter stays held (`[aria-busy='true']`, the house pending look) — no spinner. */
                aria-busy={busy || undefined}
                data-shutter={shutterLogo ? 'pro' : 'free'}
                data-tour="camera-shutter"
                className={
                  shutterLogo
                    ? 'flex h-full w-full items-center justify-center rounded-full border-4 border-white p-1 transition active:scale-95 disabled:opacity-40'
                    : `flex h-full w-full items-center justify-center rounded-full border-4 border-cream/80 transition active:scale-95 disabled:opacity-40 ${
                        recording ? 'bg-terracotta/30' : 'bg-cream/10'
                      }`
                }
                style={{
                  touchAction: 'manipulation',
                  WebkitUserSelect: 'none',
                  userSelect: 'none',
                  WebkitTouchCallout: 'none',
                }}
              >
                {shutterLogo ? (
                  <span
                    className={`flex h-full w-full items-center justify-center overflow-hidden rounded-full ${
                      recording ? 'bg-terracotta' : 'bg-white'
                    }`}
                  >
                    {recording ? (
                      <Square aria-hidden className="h-6 w-6 text-cream" strokeWidth={2.5} />
                    ) : (
                      <span data-shutter-logo="" className="flex items-center justify-center">
                        {shutterLogo}
                      </span>
                    )}
                  </span>
                ) : recording ? (
                  <Square aria-hidden className="h-6 w-6 text-cream" strokeWidth={2.5} />
                ) : (
                  <Camera aria-hidden className="h-7 w-7 text-cream" strokeWidth={1.75} />
                )}
              </button>
            </div>

            {/* Keyboard / assistive-tech path — the press gesture is pointer-only. */}
            <div className="sr-only">
              <button type="button" onClick={() => void capture()} disabled={busy || !ready || tagging}>
                Take a photo
              </button>
              <button
                type="button"
                onClick={() => (recording ? stopRecording() : void startRecording())}
                disabled={busy || !ready || tagging}
              >
                {recording ? 'Stop recording' : 'Record a 10-second snippet'}
              </button>
            </div>

            {/* 🏷 TAG WHO'S IN IT — beside the shutter (owner 2026-10-24, pick 2).
                Offered after a shot; opens the scanner over the live picture.
                Tagging is optional — the photo already landed. The slot stays
                reserved so the shutter never moves. */}
            <button
              type="button"
              onClick={tagging ? stopTagging : startTagging}
              aria-label={tagging ? 'Done tagging' : 'Tag who’s in it'}
              aria-pressed={tagging}
              data-camera-tag={tagging ? 'on' : 'off'}
              className={`absolute right-0 top-1/2 flex w-16 -translate-y-1/2 flex-col items-center gap-1 ${
                lastCaptureId && !exhausted ? '' : 'invisible'
              }`}
            >
              <span
                className={`flex h-12 w-12 items-center justify-center rounded-full ${
                  tagging ? 'bg-cream text-ink' : 'bg-cream/10 text-cream'
                }`}
              >
                <ScanLine aria-hidden className="h-5 w-5" strokeWidth={2} />
              </span>
              <small className="text-center text-[10px] font-medium leading-tight text-cream/85">
                {tagging ? 'Done tagging' : 'Tag who’s in it'}
              </small>
            </button>
        </div>
        {/* ONE run-out sentence (walk-b6 guest, fault 2, 2026-10-14): at zero it is said
            over the viewfinder, where the shutter would be — the caption no longer repeats it. */}
        {exhausted && (poolEmpty || notOpened) ? null : (fullScreen && !exhausted && !recording && !tagging) ? null : (
          <p className="order-3 text-center text-xs text-cream/60" data-camera-hint="">
            {exhausted
              ? 'Your camera is all used up — enjoy the event.'
              : recording
                ? `Recording… ${Math.ceil((MAX_CLIP_MS - recElapsed) / 1000)}s left`
                : tagging
                  ? tagNotice ??
                    (tagLog.length > 0
                      ? tagLog.map((t) => t.hint).join(' · ')
                      : 'Hold a guest’s QR or a table sign in the frame — no tap needed.')
                  : mode === 'snippet'
                    ? 'Tap to start · tap again or let go to stop (up to 10s).'
                    : 'Tap for a photo · press and hold to record (up to 10s).'}
          </p>
        )}

        {/* Papic Challenges (Papic Games §5#3) — self-gated: renders nothing
            until NEXT_PUBLIC_PAPIC_GAMES_V1 is on / the event has live missions.
            SELECT → COMMENCE → RETAKE: the guest arms a challenge, the next
            capture completes it (the panel watches lastCaptureId). */}
        {/* 🏆 What a challenge adds under the shutter: the pause, a completion, its share ask, the reward. */}
        <div className={fullScreen ? 'order-1 max-h-[30dvh] space-y-3 overflow-y-auto overscroll-contain empty:hidden' : 'contents'}>
        <ChallengeFollowUp c={challenges} storyHref={storyToken ? `/papic/me/${encodeURIComponent(storyToken)}#story` : null} />
        </div>

        {/* Public-sharing opt-in (Alaala orb gate · RA 10173). Explicit, never
            pre-checked, default OFF. When ON, the shots this guest captures are
            sent with share_publicly so the couple MAY feature them publicly
            (the couple still has to approve each one — both gates required).
            📷 Not on a SEAT camera: a seat's shots are the event's own, and its record step takes no such consent. */}
        {!exhausted && !seat ? (
          /* ONE LINE, THE DETAIL IN THE ⓘ (owner 2026-10-24 prototype): the
             shipped two-line card, compacted. The ⓘ is a button, so pressing it
             never ticks the box; pressing the line does. */
          /* 📱 Full screen it is a compact toggle on the bottom row, left — the right of that row is kept clear for the
             floating "Add credits" button (it sat ON this line, owner's iPhone 2026-10-30). Same box, same default
             (off), same meaning: the guest's consent, never pre-ticked. */
          <label
            data-camera-share=""
            htmlFor={shareId}
            className={
              fullScreen
                ? 'order-6 flex min-h-11 max-w-[calc(100%-10rem)] items-center gap-2 self-start rounded-full border border-cream/25 bg-ink/45 px-3 text-[12.5px] text-cream/90 [&_button]:border-cream/50 [&_button]:text-cream/80'
                : 'flex min-h-11 items-center gap-2.5 rounded-xl border border-cream/15 px-2.5 text-[12.5px] text-cream/90 [&_button]:border-cream/50 [&_button]:text-cream/80'
            }
          >
            <input
              id={shareId}
              type="checkbox"
              checked={sharePublicly}
              onChange={(e) => setSharePublicly(e.target.checked)}
              className="h-[18px] w-[18px] shrink-0 accent-mulberry"
            />
            <InfoTip
              label="Feature my clips"
              ariaLabel="About Let the host feature my clips on their event page"
              labelClassName="min-w-0 truncate"
              className="min-w-0 flex-1 justify-between gap-2"
              align="start"
            >
              Let the host feature my clips on their event page. Optional — off unless you tick it. Your photos always
              reach the host either way; this only lets them share the ones you take publicly on their event page.
            </InfoTip>
          </label>
        ) : null}

        <div className={fullScreen ? 'order-1 max-h-[38dvh] space-y-3 overflow-y-auto overscroll-contain empty:hidden' : 'contents'}>
        {/* 💌 THE KWENTO INVITE (variant A, owner 1 Dec 2026): one small line in the controls stack — the viewfinder
            stays clear and the shutter never moves. A tap opens the composer; ✕ lets it wait (lib/kwento-invite.ts). */}
        {canKwento && kwentoCaptureId && kwentoPhase === 'invite' ? (
          <div data-kwento-invite="" className="sn-m-pop flex items-center gap-2 rounded-full bg-ink/80 py-1 pl-1 pr-1 text-cream">
            <button
              type="button"
              onClick={openKwento}
              className="sn-press flex min-h-[44px] min-w-0 flex-1 items-center gap-2 rounded-full pr-2 text-left"
            >
              {kwentoThumb ? (
                // eslint-disable-next-line @next/next/no-img-element -- a blob: URL of the shot on this phone
                <img src={kwentoThumb} alt="" className="h-9 w-9 flex-none rounded-full object-cover" />
              ) : (
                <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-cream/15">
                  <BookOpen aria-hidden className="h-4 w-4" strokeWidth={2} />
                </span>
              )}
              <span className="min-w-0">
                <span className="block truncate text-sn-14 font-semibold">{kwentoSay.invite}</span>
                <span className="block truncate text-sn-12 text-cream/70">{kwentoSay.inviteSub}</span>
              </span>
            </button>
            <ActionButton tone="neutral" quiet iconOnly icon={X} label="Close" onClick={dismissKwento} className="flex-none" />
          </div>
        ) : null}
        </div>
      </div>

      {/* 💌 THE KWENTO COMPOSER — the shared Sheet, at half; Send is the one main button, inside the box. */}
      {canKwento ? (
        <Sheet
          open={kwentoPhase === 'story' || kwentoPhase === 'story_sending'}
          onClose={dismissKwento}
          labelledById="kwento-sheet-title"
          title={kwentoSay.sheetTitle}
        >
          <div data-kwento-sheet="" className="space-y-3 px-5 pb-5 pt-1">
            <div className="flex items-center gap-3">
              {kwentoThumb ? (
                // eslint-disable-next-line @next/next/no-img-element -- a blob: URL of the shot on this phone
                <img src={kwentoThumb} alt="" className="h-12 w-12 flex-none rounded-lg object-cover" />
              ) : null}
              <div className="min-w-0">
                <h2 id="kwento-sheet-title" className="text-sn-17 font-semibold text-ink">
                  {kwentoSay.sheetTitle}
                </h2>
                <p className="text-sn-13 text-ink/65">{kwentoSay.sheetSub}</p>
              </div>
            </div>
            <div className="relative">
              <textarea
                value={kwentoStoryText}
                onChange={(e) => setKwentoStoryText(e.target.value.slice(0, 280))}
                rows={3}
                aria-label={kwentoSay.sheetTitle}
                placeholder={kwentoSay.placeholder}
                className="input-field w-full resize-none pb-12 pr-14"
              />
              <ActionButton
                tone="brand"
                main
                iconOnly
                icon={Send}
                label="Send"
                busy={isStorySending ? 'Sending…' : null}
                disabled={kwentoStoryText.trim().length === 0 || !kwentoConsent}
                onClick={() => void sendStory()}
                className="absolute bottom-2 right-2"
              />
              <span className="pointer-events-none absolute bottom-3 left-3 text-sn-11 text-ink/45">
                {formatCount(kwentoStoryText.length)}/280
              </span>
            </div>
            <p className="text-sn-13 text-ink/70">{kwentoSay.readFirst}</p>
            <label className="flex min-h-[44px] items-center gap-2 text-sn-13 text-ink/80">
              <input
                type="checkbox"
                checked={kwentoConsent}
                onChange={(e) => setKwentoConsent(e.target.checked)}
                className="h-4 w-4 flex-none accent-mulberry"
              />
              <span>{kwentoSay.consent}</span>
            </label>
            {kwentoError ? (
              <p role="alert" className="text-sn-13 text-danger">
                {kwentoError}
              </p>
            ) : null}
          </div>
        </Sheet>
      ) : null}

      {/* The answer, in the invite's place: the house toast, with Undo while the story can still be taken back. */}
      {canKwento && (kwentoPhase === 'sent' || kwentoPhase === 'held') ? (
        <PeekToast
          key={`${kwentoCaptureId}-${deletePhase}`}
          tone={deletePhase === 'deleted' ? 'note' : 'ok'}
          data="kwento"
          onGone={() => setKwentoPhase((p) => (p === 'sent' || p === 'held' ? 'idle' : p))}
          action={
            sentMessageId && deletePhase === 'idle' ? { label: 'Undo', onPress: () => void deleteKwento() } : undefined
          }
        >
          {deletePhase === 'deleted' ? kwentoSay.undone : kwentoPhase === 'held' ? kwentoSay.held : kwentoSay.sent}
        </PeekToast>
      ) : null}

      <MyShotsSheet
        open={shotsOpen}
        onClose={closeShots}
        shots={myShotsList}
        earlierUnread={myShotsUnread}
        eventId={eventId}
        onAddFromPhone={uploadOwner && !seat ? openPhone : null}
      />
      <AddFromPhoneSheet
        open={phoneOpen}
        onClose={closePhone}
        eventId={eventId}
        uploadOwner={uploadOwner}
        mark={mark}
        creditsLeft={capApplies ? remaining : null}
        poolEmpty={poolEmpty}
        onAdded={keepSessionShot}
      />

      <canvas ref={canvasRef} className="hidden" />
    </main>
  );
}
