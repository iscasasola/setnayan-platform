'use client';

import { personInEventName } from '@/lib/person-in-event-name';
import { EVENT_PUT_AWAY_CAPTURE_COPY } from '@/lib/event-accepts-captures-rule';
import { DEFAULT_EVENT_POOL_CONFIG } from '@/lib/papic-event-pool';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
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
  Lock,
  RefreshCw,
  Settings2,
  Tag,
} from 'lucide-react';
import { papicFrameCrop } from '@/lib/papic-viewfinder-crop';
import { CameraPageLock } from '@/app/papic/_components/camera-page-lock';
import { DayOfFaceEnroll } from '@/app/[slug]/_components/day-of-face-enroll';
import type { FaceTaggingWish } from '@/lib/face-tagging-wish';
import { makeQrDetector } from '@/lib/qr-scan';
import { usePapicCamera } from '@/lib/use-papic-camera';
import type { PapicFaceMode } from '@/lib/papic-face-mode';
import { liveViewFilter, retroStampLabel, type PapicStyle } from '@/lib/papic-photo-styles';
import { createLookRefresher, fetchEventLook, watchLook, type CameraAgain, type CameraCount, type CameraShutFor, type LookRefresher } from '@/lib/papic-live-look';
import type { SmallPlane } from '@/lib/papic-upscale';
import { GuestFocusSquare, GuestGridLines, GuestZoomPills } from './guest-camera-tools';
import { TagScannerOverlay } from './tag-scanner-overlay';
import { useMoreOfMyShots } from '@/app/[slug]/_components/use-more-of-my-shots';
import { MyShotsSheet, ThumbUploadMarks, UploadLine, useThumbUploadState, type MyShot } from './my-shots-sheet';
import { useShotsLeftFromBefore } from './waiting-shots';
import { saveShareChoice } from './share-ask';
import { SWITCH_BUTTON, SwitchTrack } from '@/app/_components/switch-track';
import { ShutterIris, type ShutterIrisHandle } from './shutter-iris';
import { CameraSettingsSheet, type FlashSetting } from './camera-settings-sheet';
import { AddFromPhoneSheet } from './add-from-phone-sheet';
import { ADD_PHONE_PHOTOS_PARAM } from '@/lib/after-the-day-adds';
import { CameraPhotoMoments } from './camera-photo-moments';
import type { PhotoMomentsConfig } from '@/app/dashboard/[eventId]/website/photo-moments/config';
import { focusPointFromTap, PAPIC_GRID_STORAGE_KEY, zoomSteps } from '@/lib/papic-camera-steps';
import { ChallengeBanner, ChallengeBoard, ChallengeWin, ChallengesPill, useGuestChallenges } from './papic-challenge-panel';
import { haptic } from '@/lib/haptics';
import { HOLD_MS as LONG_PRESS_MS, QUICK_MS, MOVE_MS, RISE_MS_STANDARD } from '@/lib/motion-table';
import type { GuestMissionRow } from '@/lib/papic-missions';
import { newClientCaptureId } from '@/lib/papic-client-capture-id';
import { papicUploader, saveShot } from '@/lib/papic-upload/browser';
import { ORIGINAL_EXPIRED, type QueuedShot } from '@/lib/papic-upload/schedule';
import { tagSeatCapture } from '@/app/papic/actions';
import { watchLocation } from '@/lib/location-ask';
import { triggerSyncNow } from '@/lib/offline/sync-daemon';
import { isPapicWindowRefusalCode, papicSeatCaptureWindowRefusalMessage } from '@/lib/papic-seat-capture-refusal-copy';
import { markSavedOnPhone, markShutter, markShutterReady } from '@/lib/papic-upload/shutter-timing';
import { developCanvas, developShotOffThread, developWorkerMasks, warmDevelop } from '@/lib/papic-upload/develop';
import { TRAIL_DARK_BELOW, frameBrightness, personMaskFor, shutterTrail, warmLookSight } from '@/lib/papic-look-sight';
import { papicCaptureCost } from '@/lib/papic-cameras-pure';
import {
  CLIP_TIMESLICE_MS,
  LATE_DATA_MS,
  MIN_CLIP_MS,
  clipOf,
  clipStopWait,
  pickClipMimeType,
  snippetReleaseStops,
} from '@/lib/papic-snippet-take';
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
  type StoryExample,
  type KwentoInviteMemory,
} from '@/lib/kwento-invite';
import { Ghost } from '@/components/skeletons';

// NO PER-PHOTO TAG LIMIT (owner 2026-08-06: "no tag limit. we can tag as many").
// This file used to hardcode TAG_CAP = 10 and show a counter — while the DATABASE
// had allowed 20 since 2026-07-23, so guests were cut off at half the real limit
// and told "that's the max". Both numbers are gone: the server no longer refuses
// on count, so the camera never has a tally to display or a ceiling to announce.
const MAX_CLIP_MS = 10000; // 10-SECOND CLIP CAP (owner 2026-07-22 · §0) — mirrored route + RPC.
const CLIP_HOLD_MS = 260; // tap-vs-hold boundary: a press held this long starts a clip
/** Frames a burst may hold in memory before the shutter waits for the oldest to save. */
const MAX_DEVELOPING = 6;
/** The tag chip and (on a seat camera) the first-open hint stay this long (approved prototype 2026-12-05). */
const TAG_CHIP_MS = 4000;
const HINT_MS = 6000;
/** The line under the thumbnail says "Saved on phone" for a beat after each shot. */
const SAVED_NOTE_MS = 1000;
const PAPIC_HINT_STORAGE_KEY = 'papic:camera-hint-seen';
/** ✕ on the in-camera "add your face" chip is remembered on this phone, per event (owner 13 Dec 2026: it came back every visit). */
export const faceChipDismissedKey = (eventId: string) => `papic:face-chip-dismissed:${eventId}`;
/**
 * 📱 FULL-BLEED (owner 14 Dec 2026): how far the 9:16 box (16:9 sideways) moves from the stage's centre so it is centred
 * on the clear part between the bars (`--pc-top-h`, `--pc-low-h`), clamped so it never leaves the screen: where the box
 * is shorter than the screen, its spare strips go under the bars; where it fills the screen, it does not move.
 */
function frameShift(sideways: boolean): string {
  const boxH = sideways ? 'min(100cqh, 100cqw * 9 / 16)' : 'min(100cqh, 100cqw * 16 / 9)';
  const spare = `(100cqh - ${boxH}) / 2`;
  return `translateY(clamp(calc(-1 * ${spare}), calc((var(--pc-top-h, 0px) - var(--pc-low-h, 0px)) / 2), calc(${spare})))`;
}

/** The clip ring around the shutter: 2π · 41. */
const RING_LEN = 257.6;
/** The 3-second floor's thin arc, inside the clip ring: 2π · 36. */
const FLOOR_LEN = 226.2;
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** mode_a's clean copy for the on-device face pass: the long edge and quality `resizeTo(canvas, 1280, 0.85)` uses. */
const FACE_COPY = { edge: 1280, quality: 0.85 } as const;
/** The small copy's long edge and JPEG quality — `smallThumb` below, and the develop worker's twin of it. */
const SMALL_THUMB = { edge: 320, quality: 0.7 } as const;

/** A ~320-px JPEG of a frame — what "My shots" and the thumbnail draw, so a
 *  long session never holds its full-size photos in memory for the sheet. */
async function smallThumb(source: CanvasImageSource, w: number, h: number): Promise<Blob | null> {
  if (!w || !h) return null;
  const scale = Math.min(1, SMALL_THUMB.edge / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * scale));
  c.height = Math.max(1, Math.round(h * scale));
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, c.width, c.height);
  return new Promise<Blob | null>((resolve) => c.toBlob(resolve, 'image/jpeg', SMALL_THUMB.quality));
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
  /** 💌 Which example the story box shows (`storyExampleFor`): a first dance, a party, or a wake. */
  storyExample?: StoryExample;
  /** 🏢 "the hosts" when the event's name is nobody's (`hostsSaidFor`); null = the name speaks for them. */
  hostsSaid?: string | null;
  /** 🕊 A wake: the used-up camera thanks the guest quietly (`EventWords.solemn`). */
  solemn?: boolean;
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
  /** The event-wide look as the page read it. LOCKED for the guest — they can't change it; it's baked into every
   *  photo they capture. The HOST can change it any time (owner 13 Dec 2026), so the open camera keeps it current
   *  from the next shot on (lib/papic-live-look.ts). */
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
  /** 🔒 The guest's saved answer to "Can the hosts feature your shots?" (owner 5 Dec 2026): true · false · null = never
   *  answered (the camera asks first) · 'unread' = the read failed (shots stay private). Absent (a seat) = not asked. */
  shareChoice?: boolean | null | 'unread';
  /** The guest's OWN latest shot, for the thumbnail beside the shutter (server-read). */
  lastShotUrl?: string | null;
  /** 🖼 The guest's own earlier shots in this event's Memories (server-read,
   *  newest first) — the rest of "My shots" after this visit's (owner
   *  2026-10-24: this phone's shots, as a sheet over the camera). */
  myShots?: ReadonlyArray<{ id: string; url: string; clipUrl?: string | null; sourceTable?: 'papic_photos' | 'papic_guest_captures' }> | null;
  /** 📸 Where their older shots start, when `myShots` is not all of them (the sheet reads the rest a page at a time). */
  myShotsNext?: string | null;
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
   *   · `pro`: the event's logo (`logo`) printed on the shutter's aperture
   *     blades, whole while it is shut (owner 14 Dec 2026: one shutter for every event), the corners and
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
  /** 📸 The hosts' photo moments, on the day only (`cameraPhotoMoments`). Null: none to show, so no door. */
  photoMoments?: PhotoMomentsConfig | null;
  /**
   * 📷 A claimed SEAT camera on this ONE camera (owner 2026-11-22: *"we only have one camera interface and that
   * should be it"*). The host's own camera and every camera a host hands out open here, not on a second screen.
   * Shots go through the uploader's 'seat' lane (app/api/papic/seat-capture → `recordSeatCapture`, the seat's own
   * fence and meter), "Tag who's in it" tags through `tagSeatCapture`, and the location is stamped at the shutter
   * when the RA 10173 control is on. The guest-only parts — the photo terms, Kwento, Challenges, the face step and
   * "Add from your phone" — are not drawn for a seat (the seat page passes them off).
   */
  seat?: { token: string; geoEnabled: boolean; isAnon?: boolean } | null;
  /** 👆 "Add photos from your phone" was pressed on the page before, and this camera is still open: its own "Add from your
   *  phone" opens by itself, as the closed screen's door does (`ADD_PHONE_PHOTOS_PARAM`). */
  addPhonePressed?: boolean;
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

/** 🔁 "Check again" on a shut camera, and what the last press heard. The page also asks by itself (`shutFor`). */
function CheckAgain({ state, onPress }: { state: 'busy' | 'still' | 'unheard' | null; onPress: () => void }) {
  return (
    // The picture behind it reads taps (focus, double-tap to flip): a press here is not one of them.
    <div className="mt-2 flex flex-col items-center gap-2" onClick={(e) => e.stopPropagation()}>
      <ActionButton tone="brand" main icon={ReloadIcon} label="Check again" busy={state === 'busy' ? 'Checking…' : null} onClick={onPress} />
      <p className="min-h-5 text-sm text-cream/70" aria-live="polite">
        {state === 'still' ? 'Not yet. We keep checking.' : state === 'unheard' ? 'No answer. Check your signal and try again.' : ''}
      </p>
    </div>
  );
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
  photoMoments = null,
  eventName,
  eventId,
  uploadOwner,
  initialRemaining,
  remainingUnread = false,
  total: totalAtOpen,
  termsAccepted,
  addPhonePressed = false,
  needsFaceEnroll = false,
  faceTaggingWish = null,
  canKwento = false,
  storyExample = 'dance',
  hostsSaid = null,
  solemn = false,
  capApplies: capAppliesAtOpen,
  poolLow: poolLowAtOpen = false,
  poolEmpty: poolEmptyAtOpen = false,
  sponsorShare,
  eventStyle,
  faceMode,
  storyToken = null,
  embedded,
  exitTo = null,
  shareChoice,
  lastShotUrl = null,
  myShots = null,
  myShotsNext = null,
  myShotsUnread = false,
  softStopPct = null,
  dress = null,
  photoMark = null,
  seat = null,
  seatChallenges = null,
}: Props) {
  /** 🎂 Who the shots go to: the person in a title like "Lola Rosa turns 80", else the event's own name. */
  const memoriesOf = personInEventName(eventName) ?? eventName;
  /** …and who features them: nobody in the name of a company party, so "the hosts" (`hostsSaidFor`). */
  const hostsName = hostsSaid ?? memoriesOf;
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
  // The event-wide look is LOCKED for the guest — baked into every photo. 📸 The host can change it any time, mid-event
  // too (owner 13 Dec 2026: "everybody gets that filter"), so an open camera keeps it current from the next shot on:
  // a jittered poll, a read on coming back, and a read at the shutter when stale (lib/papic-live-look.ts). A failed
  // read keeps the last look. The live view follows `liveStyle`; shots develop with the refresher's answer.
  const styleRef = useRef<PapicStyle>(eventStyle);
  const [liveStyle, setLiveStyle] = useState<PapicStyle>(eventStyle);
  const seatToken = seat?.token ?? null;
  // 🔁 While the camera is shut, the same request asks whether it may start again (`cameraAgain` below).
  const shutForRef = useRef<CameraShutFor | null>(null);
  const cameraAgainRef = useRef<((answer: CameraAgain) => void) | null>(null);
  const lookRef = useRef<LookRefresher | null>(null);
  if (!lookRef.current) {
    lookRef.current = createLookRefresher({
      initial: eventStyle,
      read: () => fetchEventLook(seatToken, shutForRef.current, (answer) => cameraAgainRef.current?.(answer)),
      onChange: (next) => {
        styleRef.current = next;
        setLiveStyle(next);
      },
    });
  }
  useEffect(() => {
    lookRef.current?.adopt(eventStyle);
  }, [eventStyle]);
  useEffect(() => {
    const look = lookRef.current;
    if (!look) return;
    return watchLook(look, { doc: document });
  }, []);
  // ⚡ ON A mode_a EVENT THE FACE MODELS LOAD WHILE THE CAMERA OPENS (owner 2026-10-30: *"sending photos after taking
  // picture takes so long"*). Each photo's face pass (`prepare.faceVectors`, in the upload queue) runs before the
  // photo counts as prepared, and the FIRST one used to wait for face-api.js and ~12 MB of weights to download — so
  // the first photo sat unsent while they arrived. A download, no face is read; the pass itself is unchanged.
  // 🧵 The download goes to the FACE WORKER (14 Dec 2026): face-api.js is parsed and its weights loaded there, never on
  // the camera's thread (lib/face-embed.ts `warmFaceEmbedOffThread`).
  useEffect(() => {
    if (faceMode !== 'mode_a') return;
    void import('@/lib/face-embed').then((m) => m.warmFaceEmbedOffThread()).catch(() => {});
  }, [faceMode]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Clip recorder (Option A).
  const recorderRef = useRef<MediaRecorder | null>(null);
  // When the CURRENT take's recorder started (0 = not started yet: the mic is still being asked for). Each take keeps
  // its own pieces and its own start in its own closure — a new take never empties the one still closing.
  const recStartedAtRef = useRef<number>(0);
  const stopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // ⏱ The 3-second floor (owner 14 Dec 2026, lib/papic-snippet-take.ts MIN_CLIP_MS): the timer that ends its arc, and
  // the take a stop was asked for before its recorder had started (that take still records its 3 s, then stops).
  const floorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopAskedRef = useRef(0);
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
  // A count, not a flag: a new take may start while the last one is still closing.
  const clipClosingRef = useRef(0);
  // 🎙 The mic, held ONLY while a clip records (released in its onstop / on unmount), and the take it was opened
  // for — a stop that lands while the mic is still being asked for drops that take instead of recording it.
  const micRef = useRef<MediaStreamTrack | null>(null);
  const takeRef = useRef(0);

  const [busy, setBusy] = useState(false);
  const [remaining, setRemaining] = useState(initialRemaining);
  // What binds this guest: the page's answer at open, or the one a shut camera started again with.
  const [{ total, capApplies }, setLimit] = useState({ total: totalAtOpen, capApplies: capAppliesAtOpen });
  useEffect(() => setLimit({ total: totalAtOpen, capApplies: capAppliesAtOpen }), [totalAtOpen, capAppliesAtOpen]);
  const [countUnread, setCountUnread] = useState(remainingUnread);
  // The pot's soft-stop STATE (never its figure — PRIV-1): set at open, and raised by a recorded shot's answer (a seat's
  // record step reports `poolLow` when the event's pool crosses its own line, as the old seat screen warned).
  const [poolLow, setPoolLow] = useState(poolLowAtOpen);
  // Clip recording phase + elapsed (for the 5s countdown ring).
  const [recording, setRecording] = useState(false);
  const [recElapsed, setRecElapsed] = useState(0);
  // ⏱ The clip's first 3 s, drawn on the shutter (`data-floor`): 'filling' = the thin arc fills (a CSS animation, no
  // per-frame state); 'stopping' = stop was asked for early — the arc keeps filling, the STOP square dims, and the clip
  // ends as the arc completes; 'asked' = stop was asked for before the recorder started (dimmed, no arc yet).
  const [clipFloor, setClipFloor] = useState<'filling' | 'stopping' | 'asked' | null>(null);
  // 🔒 Public-sharing consent (Alaala / event page gate · RA 10173): the guest's SAVED answer, read with the page
  // before the camera mounts. ⚖ Owner 13 Dec 2026 (a real bridal shower: "so many steps before we can access the
  // camera"): it is NO LONGER a question in front of the camera. A first-time guest sets it with the switch on the one
  // terms card (off by default); a guest with no saved answer is PRIVATE and goes straight to the camera; it is changed
  // in the camera's settings. Every shot is sent with share_publicly from it, so the server sets consent_to_public on
  // the guest's own row — one of the two gates the public showcase needs (the couple's pick is the other). A read that
  // failed ('unread') keeps shots private.
  const [share, setShare] = useState<boolean>(shareChoice === true);
  const sharePublicly = share === true;
  // The terms card's "Let … feature my shots" switch — off (private) unless the guest already said yes.
  const [featureOn, setFeatureOn] = useState<boolean>(shareChoice === true);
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
  const [acceptBusy, setAcceptBusy] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);

  // In-camera "add your face" fallback (the straight-to-shooting guest who
  // skipped the RSVP selfie). enrolling swaps the rear capture stream for the
  // front-camera enroll panel; enrolled hides the prompt afterward.
  const [enrolling, setEnrolling] = useState(false);
  const [enrolled, setEnrolled] = useState(false);
  // The chip's ✕ is remembered on this phone for this event (read after mount: storage is the phone's, not the server's).
  const [promptDismissed, setPromptDismissed] = useState(false);
  useEffect(() => {
    try {
      if (window.localStorage.getItem(faceChipDismissedKey(eventId)) === '1') setPromptDismissed(true);
    } catch {
      /* no storage — the chip shows this visit */
    }
  }, [eventId]);
  const dismissFaceChip = useCallback(() => {
    setPromptDismissed(true);
    try {
      window.localStorage.setItem(faceChipDismissedKey(eventId), '1');
    } catch {
      /* no storage — dismissed for this visit */
    }
  }, [eventId]);

  // Scan-to-tag (QR fallback) — after a shot, the guest can scan a place-card or
  // table QR to mark who's in it, so it lands in that guest's "Photos of you".
  // Mirrors the seat camera, on the same rear stream.
  const [lastCaptureId, setLastCaptureId] = useState<string | null>(null);
  // The media kind of the last shot (photo tap vs held clip) — so the Papic
  // Challenges panel can name it. A challenge completes with EITHER;
  // papic_guest_captures holds both.
  const [lastCaptureKind, setLastCaptureKind] = useState<'photo' | 'clip' | null>(null);
  // 🏆 The challenges (one hook, owner-approved board 2026-12-05): the pill in the top bar, the LIVE banner over the
  // picture, the board and the win card. A seat shows its event's board as prompts (its page read it); the guest
  // camera fetches its own. A live challenge LOCKS the camera's mode and clip length — only cancel unlocks.
  const challenges = useGuestChallenges({
    seatBoard: seat ? (seatChallenges ?? { missions: [], paused: false }) : null,
  });
  const challengesRef = useRef(challenges);
  challengesRef.current = challenges;
  const armedChallenge = challenges.armed;
  // 📶 Nothing gets through: a challenge played now counts when its shot is sent (the win card says so).
  const [noSignal, setNoSignal] = useState(false);
  useEffect(() => papicUploader().subscribe((s) => setNoSignal(!s.online)), []);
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
  // 🎬 The mode the shutter obeys, read at the press — set the instant the guest picks it, before the render that
  // repaints the button, so a press that lands in between is already a Snippet press (owner 14 Dec 2026).
  const modeRef = useRef(mode);
  modeRef.current = mode;
  // 🔒 What the live challenge needs — the camera is set to it and held there; the clip records exactly its length.
  const lockedNeed = challenges.armed?.need ?? null;
  const lockedKind = lockedNeed?.kind ?? null;
  const clipLimitMs = lockedNeed?.kind === 'clip' ? lockedNeed.seconds * 1000 : MAX_CLIP_MS;
  const clipLimitRef = useRef(clipLimitMs);
  clipLimitRef.current = clipLimitMs;
  useEffect(() => {
    if (lockedKind && !recordingRef.current) {
      const m = lockedKind === 'clip' ? 'snippet' : 'photo';
      modeRef.current = m;
      setMode(m);
    }
  }, [lockedKind]);
  // A press on the other mode while locked shakes the labels (prototype "nope").
  const [nope, setNope] = useState(0);
  const pickMode = useCallback(
    (m: 'photo' | 'snippet') => {
      if (recordingRef.current) return;
      if (lockedKind) {
        if ((lockedKind === 'clip' ? 'snippet' : 'photo') !== m) setNope(Date.now());
        return;
      }
      modeRef.current = m;
      setMode(m);
    },
    [lockedKind],
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  // ⚡ Flash: only where the rear camera reports a torch (`torchOk`); Auto lights a dark frame.
  const [flash, setFlash] = useState<FlashSetting>('auto');
  const [torchOk, setTorchOk] = useState(false);
  // The first-open line under the shutter (prototype), once per device.
  // Starts OFF: a returning phone must never flash the first-open line for a frame (the effect below turns it on).
  const [hintOn, setHintOn] = useState(false);
  // "Tag who’s in it" rising from the thumbnail for 4 s after a shot is recorded.
  const [tagChip, setTagChip] = useState(false);
  const tagChipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The thumbnail: a tap opens My shots, a long press tags who's in the last shot.
  const thumbTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const thumbLongRef = useRef(false);
  const upload = useThumbUploadState();
  // A shot that won a challenge waits for the win card to close before the tag chip comes.
  const holdTagChipRef = useRef(false);
  // One-shot shutter motion: 'shot' (photo flash ring) · 'popped' (a clip lands) · 'won' (green ripple) · 'released'.
  const [shutterFx, setShutterFx] = useState('');
  // 📷 The aperture, driven by the finger (owner 14 Dec 2026): the press plays its close → hold → open.
  const irisRef = useRef<ShutterIrisHandle>(null);
  const [pressing, setPressing] = useState(false);
  const [flashKey, setFlashKey] = useState(0);
  const [flipKey, setFlipKey] = useState(0);
  const [thumbPop, setThumbPop] = useState(0);
  const fxTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const playFx = useCallback((fx: string, ms: number) => {
    setShutterFx((was) => (was.includes(fx) ? was : `${was} ${fx}`.trim()));
    clearTimeout(fxTimers.current[fx]);
    fxTimers.current[fx] = setTimeout(() => setShutterFx((was) => was.split(' ').filter((x) => x && x !== fx).join(' ')), ms);
  }, []);
  const [grid, setGrid] = useState(false);
  const [focusMark, setFocusMark] = useState<{ x: number; y: number; key: number } | null>(null);
  const [shotsOpen, setShotsOpen] = useState(false);
  // This visit's shots, newest first — small copies, kept for the sheet.
  const [sessionShots, setSessionShots] = useState<MyShot[]>([]);
  // 🗑 What the event calls each shot this page saw it take in (phone id → event id), and the ones deleted since.
  const [sentAs, setSentAs] = useState<Record<string, string>>({});
  const [deletedShots, setDeletedShots] = useState<ReadonlySet<string>>(new Set());
  // 📸 The shots older than the page's own list, read when the guest asks for them.
  const olderShots = useMoreOfMyShots(seat ? null : eventId, { ids: (myShots ?? []).map((sh) => sh.id), next: myShotsNext });
  // Shots a reload found still on the phone.
  const shotsLeft = useShotsLeftFromBefore(lane, eventId, shotOwner);
  const snippetDownAtRef = useRef(0);
  const stopOnUpRef = useRef(false);
  const viewfinderRef = useRef<HTMLDivElement>(null);
  // 📐 The 9:16 box the picture is drawn in — exactly the frame the shutter keeps (lib/papic-viewfinder-crop.ts).
  const frameBoxRef = useRef<HTMLDivElement>(null);
  // A phone HELD sideways turns the box (16:9), as the photo does. How it is held is the screen's orientation, not the
  // frame's shape: a front camera can deliver a landscape frame to an upright phone, and that is still a 9:16 photo.
  const [frameSideways, setFrameSideways] = useState(false);
  const frameSidewaysRef = useRef(false);
  frameSidewaysRef.current = frameSideways;
  // 📱 The top bar and the two rows under the picture (fixed heights: the picture's frame never changes size).
  const topBarRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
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
    holdRestart: () => recordingRef.current || clipClosingRef.current > 0 || recorderRef.current !== null,
    // 🌙 The page is hidden: a recording clip stops the way its 10 s cap does, so it is saved; then the camera rests.
    onRest: () => {
      if (recordingRef.current) stopRecording('rest');
    },
  });
  // 📱 FULL-BLEED (owner 14 Dec 2026): the bars float over the picture, so the tools on it keep to the part between
  // them — the bars' real heights (safe areas included) are measured into the stage's --pc-top-h / --pc-low-h.
  useIsoLayoutEffect(() => {
    const top = topBarRef.current;
    const low = controlsRef.current;
    const stage = top?.parentElement;
    if (!top || !low || !stage) return;
    const measure = () => {
      stage.style.setProperty('--pc-top-h', `${Math.round(top.offsetHeight)}px`);
      stage.style.setProperty('--pc-low-h', `${Math.round(low.offsetHeight)}px`);
    };
    measure();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    ro?.observe(top);
    ro?.observe(low);
    return () => ro?.disconnect();
    // The bars exist only on the camera itself (not the terms card, the face step or a refusal).
  }, [blocked, accepted, camError, enrolling]);

  // ⚡ THE FIRST SHOT IS AS QUICK AS THE REST (owner 13 Dec 2026: "the first photo seems to have the most issues"). Once
  // the viewfinder is live and the page is idle, the cold-start work the first press used to pay runs here: the
  // develop worker starts, the person-outline model (lib/papic-look-sight.ts) loads and runs once on a blank frame,
  // and on a mode_a event the face detector runs once on a blank frame — in the face worker, never on this thread
  // (lib/face-embed.ts `primeFaceEmbed`). No real frame is read before a photo is taken.
  useEffect(() => {
    if (!ready) return;
    // iOS Safari has no requestIdleCallback: there a short timeout stands in.
    const idle = 'requestIdleCallback' in window;
    const run = () => {
      // The develop worker loads the outline reader and reads a blank frame there; the page warms its own copy only
      // where the worker cannot (`developWorkerMasks`).
      warmDevelop();
      void developWorkerMasks().then((inWorker) => {
        if (!inWorker) warmLookSight();
      });
      if (faceMode === 'mode_a') void import('@/lib/face-embed').then((m) => m.primeFaceEmbed()).catch(() => {});
    };
    const h = idle ? window.requestIdleCallback(run, { timeout: 1500 }) : window.setTimeout(run, 600);
    return () => {
      if (idle) window.cancelIdleCallback(h);
      else window.clearTimeout(h);
    };
  }, [ready, faceMode]);

  // ⚡ THE FLASH (owner 2026-12-05, settings: Auto · On · Off) — the rear camera's torch, where the track reports one.
  // iPhone browsers report none, so there the row is not drawn and nothing here runs.
  useEffect(() => {
    const track = streamRef.current?.getVideoTracks?.()[0];
    const caps = (track?.getCapabilities?.() ?? {}) as { torch?: boolean };
    setTorchOk(ready && facing !== 'user' && caps.torch === true);
  }, [ready, facing, streamRef]);
  const setTorch = useCallback(
    async (on: boolean) => {
      const track = streamRef.current?.getVideoTracks?.()[0];
      if (!track || !torchOk) return;
      try {
        await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
      } catch {
        /* a camera that refuses simply stays unlit */
      }
    },
    [streamRef, torchOk],
  );
  /** Is the picture dark? A 16 × 16 read of the live frame, mean luminance under a fifth. */
  const frameIsDark = useCallback((): boolean => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return false;
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 16;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return false;
    ctx.drawImage(video, 0, 0, 16, 16);
    const d = ctx.getImageData(0, 0, 16, 16).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i]! + 0.7152 * d[i + 1]! + 0.0722 * d[i + 2]!;
    return sum / (d.length / 4) / 255 < 0.2;
  }, [videoRef]);
  const flashFor = useCallback(
    (_kind: 'photo' | 'clip') => torchOk && (flash === 'on' || (flash === 'auto' && frameIsDark())),
    [torchOk, flash, frameIsDark],
  );
  /** Light the torch for a photo and give the exposure a beat to meet it. True when it was lit. */
  const lightForShot = useCallback(async (): Promise<boolean> => {
    if (!flashFor('photo')) return false;
    await setTorch(true);
    await new Promise((r) => setTimeout(r, QUICK_MS));
    return true;
  }, [flashFor, setTorch]);

  // 🏷 The tag chip, for 4 s.
  const showTagChip = useCallback(() => {
    setTagChip(true);
    if (tagChipTimer.current) clearTimeout(tagChipTimer.current);
    tagChipTimer.current = setTimeout(() => setTagChip(false), TAG_CHIP_MS);
  }, []);

  // The first-open line under the shutter: once per device, for 6 s — on a SEAT camera only. ⚖ Owner 13 Dec 2026: the
  // guest camera's first frame carries one overlay (the face chip), not three — no spotlight tour, no hint line.
  useEffect(() => {
    if (!seat) return;
    try {
      if (window.localStorage.getItem(PAPIC_HINT_STORAGE_KEY) === '1') return;
      window.localStorage.setItem(PAPIC_HINT_STORAGE_KEY, '1');
    } catch {
      /* no storage — it shows this visit */
    }
    setHintOn(true);
    const t = setTimeout(() => setHintOn(false), HINT_MS);
    return () => clearTimeout(t);
  }, [seat]);

  // 🔄 Flip: the round button right of the shutter, or a double tap on the picture.
  const flipCamera = useCallback(() => {
    if (recordingRef.current || !canFlip || switching) return;
    setFlipKey(Date.now());
    void flip();
  }, [canFlip, switching, flip]);
  const lastTapRef = useRef<{ t: number; x: number; y: number } | null>(null);

  // 📐 The picture's box follows how the phone is held: 9:16, or 16:9 while it is held sideways.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(orientation: landscape)');
    const read = () => setFrameSideways(mq.matches);
    read();
    mq.addEventListener('change', read);
    return () => mq.removeEventListener('change', read);
  }, []);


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

  // ── 🔁 "YOUR CAMERA STARTS AGAIN THE MOMENT THEY DO" (27 Dec 2026) ───────
  // It was only true after a reload. A camera shut for the event's credits or by the host's own limit now asks — in the
  // look request it already sends once a minute with some spread, only while the page is seen, and on coming back
  // (`watchLook`) — plus when the phone is online again and on "Check again". When it may start, the shots that wait
  // on this phone go by themselves, each once (`wake`). The server still judges every one of them.
  const shutFor: CameraShutFor | null = poolEmpty ? 'credits' : capExhausted && capReason === 'guest_spend_ceiling' ? 'host' : null;
  const [checked, setChecked] = useState<'busy' | 'still' | 'unheard' | null>(null);
  const heardRef = useRef<'again' | 'still' | null>(null);
  const startAgain = useCallback(
    (count: CameraCount | undefined) => {
      setPoolEmpty(count?.poolEmpty === true);
      setCapReached(false);
      if (count) {
        setLimit({ total: count.total, capApplies: count.capApplies });
        // The server's figure, less what this phone has shot but not yet sent.
        const unsent = papicUploader()
          .snapshot()
          .shots.filter((s) => s.lane === lane && s.eventId === eventId && !s.settled.record)
          .reduce((n, s) => n + papicCaptureCost(s.media, s.durationMs ?? null), 0);
        setRemaining(Math.max(0, count.remaining - unsent));
        setCountUnread(count.countUnread);
        setPoolLow(count.poolLow);
        setCapReason(count.capApplies && count.total <= 0 ? 'guest_spend_ceiling' : null);
      }
      papicUploader().wake();
    },
    [lane, eventId],
  );
  useEffect(() => {
    shutForRef.current = shutFor;
    if (!shutFor) setChecked(null);
    cameraAgainRef.current = (answer) => {
      heardRef.current = answer.again ? 'again' : 'still';
      setChecked((was) => (was === 'unheard' ? 'still' : was)); // it answers again: the signal is back
      if (answer.again) startAgain(answer.count);
      else if (answer.usedUp) {
        // Their own limit, and it is all used: "That's all …", never "not opened yet". It goes on checking: the host can raise it.
        setLimit({ total: answer.usedUp, capApplies: true });
        setRemaining(0);
      }
    };
    if (!shutFor) return;
    const onOnline = () => void lookRef.current?.refresh();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [shutFor, startAgain]);
  const checkAgain = async () => {
    setChecked('busy');
    heardRef.current = null;
    await lookRef.current?.refresh();
    // A look request that left before the camera shut carries no answer about it: ask once more.
    if (!heardRef.current && navigator.onLine !== false) await lookRef.current?.refresh();
    const heard = heardRef.current as 'again' | 'still' | null;
    setChecked(heard === 'again' ? null : (heard ?? 'unheard'));
  };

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

  // ONE PRESS TO THE CAMERA (owner 13 Dec 2026, "too many buttons to press"): "Agree & open camera" IS the agreement
  // (no tickbox) — it records the terms exactly as before, and saves the share switch beside it (a guest camera only).
  // The face step follows it once (skippable), then the viewfinder; later it starts from the in-camera chip or Me.
  const acceptTerms = useCallback(async () => {
    if (acceptBusy) return;
    setAcceptBusy(true);
    setAcceptError(null);
    try {
      const [res, shared] = await Promise.all([
        fetch('/api/papic/accept-terms', { method: 'POST' }),
        seat ? Promise.resolve(null) : saveShareChoice(featureOn, 'ask'),
      ]);
      if (!res.ok) throw new Error('accept');
      // A "yes, feature them" that did not save is said, never assumed (the shots would stay private without a word).
      // A "no" that did not save changes nothing: no saved answer is private.
      if (shared && !shared.ok && featureOn) {
        setAcceptError('Couldn’t save “feature my shots” — check your signal and try again, or turn it off.');
        return;
      }
      if (shared?.ok) setShare(featureOn);
      setAccepted(true);
      // Shots kept for the terms send now (re-review 2026-10-24: terms keep, not drop).
      papicUploader().wake();
      // ⚖ Owner 13 Dec 2026 ("1 button + register face and we are on the camera right away"): the face step follows
      // this press ONCE, for a guest who still needs it and has not closed it on this phone. It is SEPARATE from the
      // terms and SKIPPABLE (✕ lands on the camera): biometric consent under RA 10173 must be freely given, so
      // declining it never costs the guest the camera. A saved selfie lands straight on the camera too (onDone).
      if (needsFaceEnroll && !enrolled && !promptDismissed) setEnrolling(true);
    } catch {
      setAcceptError('Could not save that — check your signal and try again.');
    } finally {
      setAcceptBusy(false);
    }
  }, [acceptBusy, featureOn, seat, needsFaceEnroll, enrolled, promptDismissed]);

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

  // 🎯 Tap-to-focus — only where a tap can change the focus (`canFocus`: the track reports a single-shot or continuous
  // focus mode — lib/papic-camera-steps.ts `focusPlan`); elsewhere, the iPhone included (WebKit offers a page no focus
  // control), a tap on the picture does nothing at all (no square that promises focus). A double tap still flips.
  const onViewfinderTap = useCallback(
    (e: RMouseEvent<HTMLDivElement>) => {
      if ((e.target as HTMLElement).closest('button, a, input, label')) return;
      // A second tap within a beat, near the first, flips the camera (prototype).
      const now = Date.now();
      const last = lastTapRef.current;
      if (last && now - last.t < 320 && Math.abs(e.clientX - last.x) < 40 && Math.abs(e.clientY - last.y) < 40) {
        lastTapRef.current = null;
        if (!tagging && !exhausted) flipCamera();
        return;
      }
      lastTapRef.current = { t: now, x: e.clientX, y: e.clientY };
      if (!canFocus || !ready || switching || tagging || exhausted) return;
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
        crop: recordingRef.current || mode === 'snippet' ? 1 : crop,
        mirrored,
        fit: mode === 'snippet' || recordingRef.current ? 'contain' : 'cover',
      });
      if (!point) return;
      focusAt(point);
      const key = Date.now();
      setFocusMark({ x: tapX, y: tapY, key });
      setTimeout(() => setFocusMark((m) => (m?.key === key ? null : m)), 1600);
    },
    [canFocus, ready, switching, tagging, exhausted, crop, mirrored, mode, focusAt, videoRef, flipCamera],
  );

  const closeShots = useCallback(() => setShotsOpen(false), []);
  // 📲 Add from your phone (guest upload v2, approved 2026-11-13) — opened from My shots' head; the files join THIS
  // camera's queue (same owner tag, same mark), priced at the upload price by the route.
  const [phoneOpen, setPhoneOpen] = useState(addPhonePressed && Boolean(uploadOwner) && !seat);
  useEffect(() => {
    if (!addPhonePressed) return;
    // Spent: a reload, or coming Back to the camera, does not open it again.
    const url = new URL(window.location.href);
    url.searchParams.delete(ADD_PHONE_PHOTOS_PARAM);
    window.history.replaceState(window.history.state, '', url);
  }, [addPhonePressed]);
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
    // 🏷 "Tag who’s in it" rises from the thumbnail for 4 s — once the event has the shot (a tag needs its id); a shot
    // that won a challenge waits for its win card to close.
    if (!holdTagChipRef.current && !recordingRef.current) {
      setTagChip(true);
      if (tagChipTimer.current) clearTimeout(tagChipTimer.current);
      tagChipTimer.current = setTimeout(() => setTagChip(false), TAG_CHIP_MS);
    }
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
        /** 🏆 The challenge this shot plays, or null — kept with it (QueuedShot.missionId). */
        missionId: string | null;
        capturedAtMs: number;
        sharePublicly: boolean;
        /** The look this shot develops with — the event's latest (a stale copy is re-read, briefly, here). */
        style: Promise<PapicStyle>;
        faceMode: PapicFaceMode;
        /** Retro's drag — the brightest of the live frames after the press, half size, or null (lib/papic-look-sight.ts). */
        trail: Promise<SmallPlane<Uint8ClampedArray> | null>;
      },
    ) => {
      // 🧵 Let the shutter's own task end first (live fault 14 Dec 2026, the owner's iPhone: after the first photo
      // every button stopped answering for a moment) — the develop step starts in a task of its own, so a press
      // that lands meanwhile is answered between the steps instead of after all of them.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      // Bake the LOCKED event look into the delivered photo — in a worker, so the shutter stays pressable while it runs.
      // 📸 What the look decides with (owner 2026-12-05, "PAPIC LOOKS PLAY THEIR TRUE ROLES"): the
      // outline of the people, read from the CLEAN frame (shape only — no face is recognised, nothing is
      // kept), and Retro's trail of live frames. Each is best-effort: null → the look's fallback.
      // 🧵 The outline is read IN THE DEVELOP WORKER where it can be (`developWorkerMasks`, 14 Dec 2026); the page
      // reads it only where the worker cannot.
      const masksInWorker = await developWorkerMasks().catch(() => false);
      const [pageMask, trail, style] = await Promise.all([
        masksInWorker ? null : personMaskFor(canvas).catch(() => null),
        meta.trail.catch(() => null),
        meta.style.catch(() => styleRef.current),
      ]);
      let mask = pageMask;
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      // Retro always carries its date stamp (owner 2026-12-05: no switch).
      const stamp = { label: retroStampLabel(eventName), capturedAtMs: meta.capturedAtMs };
      // FACE-MODE GATE (One-Pool spec §3.4): in mode_b `embedFaces` is NEVER
      // called — no 128-d descriptor is computed and none is transmitted. Only
      // mode_a (a consented custom-QR roster) keeps a CLEAN copy of the frame
      // (before the look, which would wreck face-api's descriptors) for the
      // on-device face pass — which runs in the upload queue, OFF the shutter.
      // ON-DEVICE: only the tiny vectors ever leave the phone, never the face.
      const wantsFaceCopy = meta.faceMode === 'mode_a';
      // 🧵 The whole shot in the develop worker: the outline, the clean copy (mode_a only), the look, the full JPEG
      // and the small copy — the page never reads the frame's pixels back (lib/papic-upload/develop.ts).
      const off = await developShotOffThread(canvas, style, {
        inputs: { mask, trail, seed: meta.capturedAtMs & 0xffff },
        stamp,
        segment: masksInWorker,
        faceCopy: wantsFaceCopy ? FACE_COPY : null,
        jpegQuality: photoJpegQuality('full'),
        thumb: SMALL_THUMB,
      }).catch(() => null);
      let faceSource: Blob | null = off?.faceSource ?? null;
      let blob: Blob | null = off?.blob ?? null;
      let small: Blob | null = off?.small ?? null;
      if (!off) {
        // The page-thread fallback (no OffscreenCanvas in a worker) — exactly what the camera always did.
        if (masksInWorker) mask = await personMaskFor(canvas).catch(() => null);
        if (meta.faceMode === 'mode_a') {
          try {
            const { resizeTo } = await import('@/lib/papic-upload/prepare');
            faceSource = await resizeTo(canvas, 1280, 0.85);
          } catch {
            faceSource = null; // best-effort — a face-tag miss never affects the photo
          }
        }
        await developCanvas(canvas, style, { inputs: { mask, trail, seed: meta.capturedAtMs & 0xffff }, stamp });
        blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/jpeg', photoJpegQuality('full')),
        );
        // The small copy for the thumbnail and "My shots" — the look is already on it.
        small = blob ? await smallThumb(canvas, canvas.width, canvas.height).catch(() => null) : null;
      }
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
          missionId: meta.missionId,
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
    // 🎬 SNIPPET TAKES NO PHOTO (owner 14 Dec 2026): whatever path reaches here — a late release, the keyboard button —
    // in Snippet there is no frame grab, no flash, no aperture and no thumbnail pop.
    if (modeRef.current === 'snippet') return;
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
    // ⚡ The flash, where the camera has one: lit for the frame, then off.
    const lit = await lightForShot();
    const { sx, sy, sw, sh } = papicFrameCrop({ width: w, height: h }, crop, frameSidewaysRef.current);
    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    // 🧵 A plain (GPU-backed) canvas: the page no longer reads this frame's pixels back — the develop worker gets it as
    // an ImageBitmap (`developShotOffThread`) — so the copy from the camera stays on the GPU instead of being pulled
    // into memory at the press (14 Dec 2026).
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh);
    if (lit) void setTorch(false);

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
    // 🏆 The challenge this photo plays, read before the shutter clears it: it is kept with the photo.
    const missionId = challengesRef.current.plays('photo');
    // 📳 One firm tick with every photo, and the shutter's own motion: a flash ring — or the green win ripple when the
    // shot plays the live challenge (the win card follows; the completion posts once this shot is recorded).
    haptic('select');
    const won = challengesRef.current.shot('photo', clientCaptureId);
    holdTagChipRef.current = won;
    playFx(won ? 'won' : 'shot', won ? RISE_MS_STANDARD + MOVE_MS : RISE_MS_STANDARD);
    setFlashKey(Date.now());
    setThumbPop(Date.now());
    setHintOn(false);

    developingRef.current += 1;
    // 🧊 The queue's face pass waits while this press is developed (lib/papic-upload/replayer.ts `shutterBusy`) — it
    // must never run on the page's thread while a shot is being taken (live fault 6 Dec 2026).
    const releaseShutter = papicUploader().shutterBusy();
    // 🎞 Retro's shutter DRAGS in a dark room: the next live frames, while the guest is already free
    // to shoot again. By day there is nothing to trail, so nothing is pumped (no heat for nothing).
    // 📸 The shot's look is asked for HERE (a stale copy starts its re-read now, beside the frame's other work) and
    // waited on in the develop step — never on the shutter. Retro's trail is decided on the look in hand.
    const style = styleRef.current;
    const shotLook = lookRef.current ? lookRef.current.forShot() : Promise.resolve(style);
    const trail =
      style === 'RETRO' && frameBrightness(canvas) < TRAIL_DARK_BELOW
        ? shutterTrail(video, { sx, sy, sw, sh })
        : Promise.resolve(null);
    const meta = { clientCaptureId, missionId, capturedAtMs, sharePublicly, style: shotLook, faceMode, trail };
    developChainRef.current = developChainRef.current
      .then(() => developPhoto(canvas, meta))
      .catch(() => {})
      .finally(() => {
        developingRef.current -= 1;
        releaseShutter();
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
    playFx,
    lightForShot,
    setTorch,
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
        const b = e.body as { remaining?: number; captureId?: string | null; poolLow?: boolean; missionDone?: boolean };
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
        const sentId = b.captureId;
        if (sentId) setSentAs((was) => ({ ...was, [e.shot.id]: sentId }));
        // 🏆 A shot that played a challenge completes it now that the event has it (any shot, not only the latest).
        if (b.captureId) challengesRef.current.recorded(e.shot.id, b.captureId, b.missionDone === true);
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
        // The event said no: say so. A shot lost from this phone (or too old to send) was never refused by the event —
        // the line under the thumbnail reads the uploader's own "Couldn't save N", and My shots says why.
        else if (e.code !== 'lost_on_phone' && e.code !== 'expired' && e.code !== ORIGINAL_EXPIRED) setSaveError("Couldn't save a shot — the event didn't accept it.");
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
          // 🏆 The clip that plays the live challenge carries it (with `shot` below, once the phone holds it).
          missionId: challengesRef.current.plays('clip'),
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
      const won = challengesRef.current.shot('clip', clientCaptureId);
      holdTagChipRef.current = won;
      playFx(won ? 'won' : 'popped', won ? RISE_MS_STANDARD + MOVE_MS : MOVE_MS);
      setThumbPop(Date.now());
      if (capApplies) setRemaining((r) => Math.max(0, r - papicCaptureCost('clip', clamped)));
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 900);
      if (poster) {
        const small = await smallThumbOfBlob(poster);
        keepSessionShot({ id: clientCaptureId, url: URL.createObjectURL(small ?? poster), media: 'clip', durationMs: clamped });
      }
    },
    [sharePublicly, eventId, lane, shotOwner, seat, currentGeo, capApplies, keepSessionShot, mark, chapter?.blockId, playFx],
  );

  const lastBeatRef = useRef(0);
  /** Each live take's hold on the queue's face pass (`shutterBusy`) — let go when its clip is saved or given up. */
  const recBusyRef = useRef(new Set<() => void>());
  useEffect(() => {
    const holds = recBusyRef.current;
    return () => {
      for (const letGo of [...holds]) letGo();
    };
  }, []);
  /** The recorder really stops: ask it for what it holds, then stop it (its onstop saves the clip). */
  const endTake = useCallback(
    (rec: MediaRecorder) => {
      void setTorch(false);
      // The synchronous flag flips the instant the recorder is told to stop, so a re-press in the window before its
      // onstop fires is never blocked by a stale flag.
      recordingRef.current = false;
      if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
      if (tickRef.current) clearInterval(tickRef.current);
      tickRef.current = null;
      if (floorTimerRef.current) clearTimeout(floorTimerRef.current);
      floorTimerRef.current = null;
      setClipFloor(null);
      if (rec.state === 'inactive') return;
      // 📦 What the recorder holds is asked for before it stops (its stop hands over the rest).
      try {
        rec.requestData();
      } catch {
        /* an engine without requestData — its stop hands everything over */
      }
      try {
        rec.stop();
      } catch {
        /* already stopped */
      }
    },
    [setTorch],
  );
  /**
   * Stop the clip. `how` = 'tap' for the guest's own stop (a tap, a hold let go, the keyboard button, the length cap);
   * 'rest' when the page is hidden — a take whose recorder has not started yet is dropped then, not held.
   */
  const stopRecording = useCallback((how: 'tap' | 'rest' = 'tap') => {
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      // ⏱ NO CLIP UNDER 3 SECONDS (owner ruling 14 Dec 2026: "when pressed stop, will continue up to 3 seconds"). A stop
      // asked for sooner is never ignored and never cancels: the REC state is kept, the clip keeps recording, and it
      // stops by itself when the recorder has run MIN_CLIP_MS (lib/papic-snippet-take.ts `clipStopWait`) — the same
      // instant the shutter's floor arc completes. The 10 s cap's timer is replaced by this one.
      const wait = clipStopWait(recStartedAtRef.current, Date.now());
      if (wait > 0) {
        if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
        setClipFloor('stopping');
        stopTimerRef.current = setTimeout(() => {
          stopTimerRef.current = null;
          if (recorderRef.current === rec) endTake(rec);
        }, wait);
        return;
      }
      endTake(rec);
      return;
    }
    // Stopped while the mic is still being asked for: the take is HELD — once its recorder starts it records its 3 s
    // and stops by itself (startRecording reads `stopAskedRef`). A stop is never a cancel.
    if (how === 'tap' && recordingRef.current) {
      stopAskedRef.current = takeRef.current;
      setClipFloor('asked');
      return;
    }
    // The page went to rest before the recorder started: no clip was started — drop the take (its mic is let go when
    // it answers) and clear the REC badge now. Nothing was recorded, so nothing is charged and nothing is said.
    void setTorch(false);
    recordingRef.current = false;
    if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
    stopTimerRef.current = null;
    if (tickRef.current) clearInterval(tickRef.current);
    tickRef.current = null;
    if (floorTimerRef.current) clearTimeout(floorTimerRef.current);
    floorTimerRef.current = null;
    stopAskedRef.current = 0;
    setClipFloor(null);
    takeRef.current += 1;
    setRecording(false);
  }, [endTake, setTorch]);

  const startRecording = useCallback(() => {
    if (!ready || switching || exhausted || busy || recordingRef.current || !accepted || blocked) return;
    const stream = streamRef.current;
    if (!stream) return;

    // The press is claimed SYNCHRONOUSLY — the flag, the REC badge — so the matching release always finds a take to
    // stop. The mic is then opened for THIS clip only (the idle viewfinder holds none); a stop that lands before it
    // answers drops the take (`takeRef` has moved on by then) and lets the mic go.
    recordingRef.current = true;
    const take = ++takeRef.current;
    recStartedAtRef.current = 0;
    stopAskedRef.current = 0;
    if (floorTimerRef.current) clearTimeout(floorTimerRef.current);
    floorTimerRef.current = null;
    setClipFloor(null);
    // 🧊 No face pass while a clip records (see the photo press); let go when THIS take ends, however it ends.
    const hold = papicUploader().shutterBusy();
    const letGo = () => {
      if (!recBusyRef.current.delete(letGo)) return;
      hold();
    };
    recBusyRef.current.add(letGo);
    setRecElapsed(0);
    setSaveError(null);
    setRecording(true);

    const giveUp = (mic: MediaStreamTrack | null, why: string | null) => {
      mic?.stop();
      letGo();
      if (takeRef.current !== take) return; // a newer take owns the state
      recordingRef.current = false;
      stopAskedRef.current = 0;
      setClipFloor(null);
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
      // 📦 THIS take's pieces — never a shared list a newer take could empty before this one's onstop reads it.
      const chunks: Blob[] = [];
      // MP4 where the browser records it (iOS Safari records nothing else), else WebM (lib/papic-snippet-take.ts).
      const mimeType =
        typeof MediaRecorder !== 'undefined' ? pickClipMimeType(MediaRecorder.isTypeSupported?.bind(MediaRecorder)) : '';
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
      let startedAt = 0;

      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = async () => {
        // 🎙 The clip is over: the mic goes at once — the viewfinder idles without it.
        if (micRef.current === mic) micRef.current = null;
        mic?.stop();
        if (recorderRef.current === rec) recorderRef.current = null;
        if (takeRef.current === take) {
          recordingRef.current = false;
          setRecording(false);
          setClipFloor(null);
          if (tickRef.current) {
            clearInterval(tickRef.current);
            tickRef.current = null;
          }
        }
        clipClosingRef.current += 1;
        try {
          const durationMs = Math.min(Date.now() - startedAt, clipLimitRef.current);
          // 📦 A final piece an engine hands over after `stop` is waited for — briefly — before the clip is called empty.
          if (chunks.length === 0) await new Promise((resolve) => setTimeout(resolve, LATE_DATA_MS));
          const clip = clipOf(chunks, rec.mimeType || mimeType || 'video/mp4');
          if (!clip) {
            // Honest: the phone really handed back nothing. The next press records afresh.
            letGo();
            setSaveError('That recording came back empty — try again.');
            return;
          }
          const poster = await grabPoster().catch(() => null); // last live frame ≈ NSFW proxy
          // 🕐 The clip's minute is when it OPENED, not when it closed — the same
          // instant `durationMs` is measured from, so the two can never disagree.
          void saveClip(clip, durationMs, startedAt || Date.now() - durationMs, poster).finally(letGo);
        } finally {
          clipClosingRef.current -= 1;
        }
      };

      startedAt = Date.now();
      try {
        // 📦 The recorder hands its data over every slice, so a stop never finds the whole clip still unsent.
        rec.start(CLIP_TIMESLICE_MS);
      } catch {
        recorderRef.current = null;
        micRef.current = null;
        giveUp(mic, 'Couldn’t start recording — try again.');
        return;
      }
      recStartedAtRef.current = startedAt;

      // ⏱ The 3-second floor starts with the recorder: its arc fills over MIN_CLIP_MS, then goes. A stop asked for
      // while the mic was still answering lands exactly there — the clip records its 3 s, then stops by itself.
      const stopAsked = stopAskedRef.current === take;
      stopAskedRef.current = 0;
      setClipFloor(stopAsked ? 'stopping' : 'filling');
      if (floorTimerRef.current) clearTimeout(floorTimerRef.current);
      floorTimerRef.current = setTimeout(() => {
        floorTimerRef.current = null;
        if (takeRef.current === take) setClipFloor((f) => (f === 'filling' ? null : f));
      }, MIN_CLIP_MS);

      // HARD stop at the clip's length — the live challenge's 5 s or 10 s, else the 10-second cap (route + RPC clamp too).
      const limit = clipLimitRef.current;
      lastBeatRef.current = 0;
      if (flashFor('clip')) void setTorch(true);
      stopTimerRef.current = setTimeout(() => stopRecording(), stopAsked ? Math.min(MIN_CLIP_MS, limit) : limit);
      tickRef.current = setInterval(() => {
        const elapsed = Math.min(limit, Date.now() - startedAt);
        setRecElapsed(elapsed);
        // 📳 3 · 2 · 1 — one buzz with each pulse of the last three seconds. Android only (navigator.vibrate); no iOS path.
        const left = Math.ceil((limit - elapsed) / 1000);
        if (left >= 1 && left <= 3 && left !== lastBeatRef.current) {
          lastBeatRef.current = left;
          haptic('select', { iosSwitch: false });
        }
      }, 100);
    });
  }, [ready, switching, exhausted, busy, accepted, blocked, grabPoster, saveClip, stopRecording, streamRef, openClipSound, flashFor, setTorch]);

  // ---- gesture shutter -----------------------------------------------------
  // PHOTO: tap = photo, HOLD = record (release / the cap stops it); pointerdown arms a hold timer, a release before
  // CLIP_HOLD_MS is a tap. SNIPPET: the press records at once — never a photo, never the aperture — and a tap leaves
  // it running until the next tap; only a real hold (SNIPPET_HOLD_MS) stops it on letting go.
  // 🎬 The press keeps the mode it started in (`pressModeRef`), read from `modeRef` at the press itself — so the
  // release, a cancel, and a mode the guest picked a frame earlier all agree on what this press is.
  const pressModeRef = useRef<'photo' | 'snippet'>('photo');
  const onShutterDown = useCallback(
    (e: RPointerEvent<HTMLButtonElement>) => {
      if (busy || !ready || switching || exhausted || tagging || !accepted || blocked) return;
      const pressMode = modeRef.current;
      pressModeRef.current = pressMode;
      setPressing(true);
      // In Snippet, a press on a running clip is the tap that stops it.
      if (recordingRef.current && pressMode !== 'snippet') return;
      // Capture the pointer so up/cancel land on this button even if the finger
      // drifts off — robust taps + no stranded recording.
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* unsupported — degrade to plain pointerup */
      }
      if (pressMode === 'snippet') {
        // SNIPPET: the press starts the clip at once; a tap leaves it running
        // until the next tap, a hold stops it on letting go (onShutterUp).
        if (recordingRef.current) {
          stopOnUpRef.current = true;
          return;
        }
        stopOnUpRef.current = false;
        snippetDownAtRef.current = Date.now();
        haptic('select'); // inside the press, so iOS's switch tick fires too
        void startRecording();
        return;
      }
      didHoldRef.current = false;
      // 📷 The press starts the aperture at once (owner 14 Dec 2026): close, hold through the shot, spring open — 500 ms,
      // all handed to the compositor now, so the busy half-second after the shot never freezes it (shutter-iris.tsx).
      // PHOTO only: Snippet returned above, so a Snippet press never closes the aperture.
      irisRef.current?.press();
      // 🔒 A live PHOTO challenge holds the camera on photos: a hold is a photo too.
      if (lockedKind === 'photo') return;
      holdTimerRef.current = setTimeout(() => {
        holdTimerRef.current = null;
        didHoldRef.current = true;
        haptic('select', { iosSwitch: false }); // a timer, not a gesture: Android only
        void startRecording();
      }, CLIP_HOLD_MS);
    },
    [busy, ready, switching, exhausted, tagging, accepted, blocked, startRecording, lockedKind],
  );

  const onShutterUp = useCallback(
    (e: RPointerEvent<HTMLButtonElement>) => {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        /* wasn't captured */
      }
      if (pressing) {
        setPressing(false);
        playFx('released', MOVE_MS);
      }
      if (pressModeRef.current === 'snippet') {
        if (stopOnUpRef.current) {
          stopOnUpRef.current = false;
          stopRecording();
        } else if (snippetReleaseStops(snippetDownAtRef.current, Date.now())) {
          stopRecording(); // a real hold — letting go stops it (never under MIN_CLIP_MS, 3 s: the clip records on to it)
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
    [capture, stopRecording, pressing, playFx],
  );

  // System interruption mid-press — never fire a photo. In PHOTO a held clip stops; in SNIPPET the clip a tap started
  // keeps running (iOS takes the finger away for its own prompts — the microphone's "Allow" is one — and that must
  // not drop the take): only a press that was stopping the clip stops it.
  const onShutterCancel = useCallback(() => {
    setPressing(false);
    if (pressModeRef.current === 'snippet') {
      snippetDownAtRef.current = 0;
      if (stopOnUpRef.current) {
        stopOnUpRef.current = false;
        stopRecording();
      }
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
  }, [stopRecording]);

  // ---- scan-to-tag ---------------------------------------------------------

  const startTagging = useCallback(() => {
    if (!lastCaptureId) return;
    lastScanRef.current = '';
    tagBusyRef.current = false;
    setTagNotice(null);
    setTagLog([]);
    setTagChip(false);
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

      haptic('confirm', { iosSwitch: false }); // the server answered: not a gesture, Android only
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

  // UGC terms-of-use gate — shown once, before the first capture (Apple 1.2 / Google Play UGC EULA requirement). ⚖ Owner
  // 13 Dec 2026: ONE short card — one line, the Terms link (the rules live there), one button that IS the agreement, and
  // the "feature my shots" switch, off by default. The separate share question and its card are gone.
  if (!accepted) {
    return (
      <CardFrame embedded={embedded} pad="py-10">
        <div data-camera-terms="" className="sn-rise sn-frame mx-auto w-full max-w-md p-6 text-ink">
          <h1 className="text-sn-lg font-semibold">Your shots go to {memoriesOf}&rsquo;s Memories.</h1>
          <p className="mt-1 text-sn-base text-ink/70">
            Keep it candid and kind.{' '}
            <a
              href="/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-mulberry underline underline-offset-2"
            >
              Terms
            </a>
          </p>

          {acceptError && (
            <p role="alert" className="mt-3 text-center text-sn-sm text-terracotta">
              {acceptError}
            </p>
          )}

          <ActionButton
            tone="brand"
            main
            icon={Camera}
            label="Agree & open camera"
            busy={acceptBusy ? 'Opening the camera…' : null}
            onClick={acceptTerms}
            className="mt-4 w-full"
          />
          {seat ? null : (
            <div className="mt-3 flex items-center justify-between gap-3" data-camera-share-switch="">
              <span id="papic-feature-label" className="text-sn-base text-ink/80">
                Let {hostsName} feature my shots
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={featureOn}
                aria-labelledby="papic-feature-label"
                disabled={acceptBusy}
                className={SWITCH_BUTTON}
                onClick={() => setFeatureOn((v) => !v)}
              >
                <SwitchTrack on={featureOn} />
              </button>
            </div>
          )}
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
              dismissFaceChip();
              setEnrolling(false);
            }}
          />
        </div>
      </main>
    );
  }

  // Hoisted before JSX so the sheet's `open` and its busy flag read the same phase.
  const isStorySending = kwentoPhase === 'story_sending';
  const kwentoSay = kwentoWords(kwentoCelebrant(eventName, hostsSaid), storyExample);
  const kwentoThumb = kwentoShotId ? (sessionShots.find((s) => s.id === kwentoShotId)?.url ?? null) : null;

  /* 🖼 My shots: this visit's (a shot still on the phone marked "waiting"), then
     the earlier ones already in this event's Memories (the sheet marks waiting). */
  const earlierIds = new Set((myShots ?? []).map((sh) => sh.id));
  const drawnIds = new Set(sessionShots.map((sh) => sh.id));
  /* 🗑 Each carries what the event calls it, which is what Delete needs. A seat camera shows no Delete: a seat is not a
     guest's own pass. */
  const sent = (id: string | null | undefined, sourceTable: 'papic_photos' | 'papic_guest_captures' = 'papic_guest_captures') =>
    id && !seat ? { sourceTable, sourceId: id } : null;
  // The page's own list is read again after a delete, and then it names this visit's shots too: each is drawn once.
  const drawnSent = new Set(sessionShots.map((sh) => sentAs[sh.id]).filter(Boolean));
  const left = shotsLeft.map((sh) => ({ ...sh, captureId: sh.captureId ?? sentAs[sh.id] ?? null }));
  const allMyShots: MyShot[] = [
    ...sessionShots.map((sh) => ({ ...sh, sent: sent(sentAs[sh.id]) })),
    // …and the ones still sending when this page was opened, unless the event already listed them.
    ...left.filter((sh) => !drawnIds.has(sh.id) && !(sh.captureId && earlierIds.has(sh.captureId))).map((sh) => ({ ...sh, sent: sent(sh.captureId) })),
    ...[...(myShots ?? []), ...olderShots.more]
      .filter((sh) => !drawnSent.has(sh.id))
      .map((sh) => ({ id: sh.id, url: sh.url, media: sh.clipUrl ? ('clip' as const) : ('photo' as const), playUrl: sh.clipUrl ?? null, sent: sent(sh.id, sh.sourceTable) })),
  ];
  const myShotsList = allMyShots.filter((sh) => !deletedShots.has(sh.sent?.sourceId ?? sh.id));
  const onShotDeleted = (shot: MyShot) => {
    const gone = shot.sent?.sourceId ?? shot.id;
    setDeletedShots((was) => new Set(was).add(gone));
    // The thumbnail beside the shutter is the newest shot: never one that is gone.
    if (myShotsList[0]?.id === shot.id) setThumb(myShotsList[1]?.url ?? null);
  };

  /* 📷 The Pro dress prints the event's logo on the shutter's aperture blades (whole while it is shut); free keeps the
     cream blades. One shutter for every event (owner 14 Dec 2026). */
  const shutterLogo = pro && dress?.logo ? dress.logo : null;
  /* 🏆 What dresses the camera: the live (or sealing) challenge's type colour; the shutter's motion. */
  const live = !exhausted ? challenges.armed : null;
  const sealing = !exhausted ? challenges.sealing : null;
  const recLeftS = Math.max(0, Math.ceil((clipLimitMs - recElapsed) / 1000));
  const ending = recording && recLeftS <= 3;
  /* 🎬 LIFT-OFF's timer tag (owner 14 Dec 2026): the elapsed time while recording, "3 s left" in the last three, then a
     green "Saved" when the clip lands on this phone. A failed save never says Saved: the tag just fades. */
  const tagState = recording ? (ending ? 'ending' : 'rec') : justSaved ? 'saved' : undefined;
  /* ⏱ STOP WAS PRESSED BEFORE 3 s (lib/papic-snippet-take.ts MIN_CLIP_MS): the clip records on to its floor, then stops
     by itself. The tag SAYS so — "Finishing…" in place of the running time — and the shutter reads as working
     (`aria-busy`), so the press is answered in words, not only by the thin arc and the dimmed square (which reduced
     motion does not draw). 🔒 app/papic/guest/an-early-stop-says-it-is-finishing.test.ts */
  const finishing = recording && (clipFloor === 'stopping' || clipFloor === 'asked');
  const tagWords = recording
    ? finishing
      ? 'Finishing…'
      : ending
      ? `${recLeftS} s left`
      : `0:${String(Math.floor(recElapsed / 1000)).padStart(2, '0')}`
    : justSaved
      ? 'Saved'
      : '';
  const lockedLabel = live ? (live.need.kind === 'clip' ? `Snippet · ${live.need.seconds}s` : 'Photo') : null;
  /* The line under My shots' title: how many from this phone, then the credits line the top bar used to carry. */
  const shotsSub: ReactNode = (
    <>
      {formatCount(myShotsList.length)}{olderShots.hasMore ? ' newest' : ''} from this phone
      {capApplies && !poolEmpty ? (
        <span data-tour="camera-credits">
          {' · '}
          {countUnread ? 'Credits: couldn’t read' : low ? `Running low — ${formatCount(remaining)} ${remaining === 1 ? 'credit' : 'credits'} left` : `${formatCount(remaining)} ${remaining === 1 ? 'credit' : 'credits'} left`}
          {sponsorShare ? ' · a sponsor’s share' : ''}
        </span>
      ) : poolEmpty ? null /* run out: the camera says so itself — "running low" would be false */ : poolLow ? (
        <span data-tour="camera-credits"> · Running low for everyone</span>
      ) : null}
    </>
  );
  const storyHref = storyToken ? `/papic/me/${encodeURIComponent(storyToken)}#story` : null;

  return (
    <main
      data-camera-dress={pro ? 'pro' : 'free'}
      data-k={(sealing ?? live)?.type}
      data-mode={mode}
      data-armed={live ? '' : undefined}
      data-sealing={sealing ? '' : undefined}
      data-collapsed={live && challenges.collapsed ? '' : undefined}
      data-paused={challenges.ready && challenges.paused ? '' : undefined}
      data-idle={challenges.ready && !live && !challenges.paused ? '' : undefined}
      data-rec={recording ? '' : undefined}
      data-floor={recording && clipFloor ? clipFloor : undefined}
      data-ending={ending ? '' : undefined}
      data-tagging={tagging ? '' : undefined}
      data-selfie={facing === 'user' ? '' : undefined}
      data-bleed=""
      className={
        fullScreen
          ? 'pc-cam fixed inset-0 z-30 flex h-[100dvh] flex-col overflow-hidden overscroll-none bg-ink text-cream'
          : 'pc-cam relative flex min-h-screen flex-col bg-ink text-cream'
      }
    >
      {/* 📱 THE CAMERA PAGE IS EXACTLY THE SCREEN (owner 2026-10-30): a fixed stage the browser sizes, the document held
          still behind it. 📷 Since 2026-12-05 (approved prototype `papic_challenges_fun_2026-12-05_fable.html`) it is the
          iPhone camera's shape: a top bar (✕ · Challenges · settings), the picture, and two rows under it (PHOTO ·
          SNIPPET, then thumbnail · shutter · flip). The picture's frame never changes size — the LIVE banner floats over
          its top, and every line that comes and goes lives in a fixed slot. 📱 FULL-BLEED (owner 14 Dec 2026): the picture
          is the whole stage, under the top bar and the rows, which float over it on one translucent bar
          (papic-challenges.css `[data-bleed]`). */}
      {fullScreen ? <CameraPageLock /> : null}
      <header className={`flex items-center pc-hdr pb-1 pl-[max(0.5rem,var(--sn-safe-l))] pr-[max(0.5rem,var(--sn-safe-r))] pt-[max(0.5rem,env(safe-area-inset-top,0px))]`} ref={topBarRef} data-camera-top="">
        {/* ✕ ONE EXIT, TOP-LEFT — back to the Event Hub tab this was opened from, with the count of shots that landed. */}
        {exitTo ? (
          <a
            data-camera-exit=""
            href={cameraExitHref(exitTo.slug, exitTo.tab, added)}
            aria-label="Close the camera"
            className="pc-x inline-flex h-11 w-11 items-center justify-center"
          >
            <i>
              <X aria-hidden strokeWidth={2.4} />
            </i>
          </a>
        ) : (
          <span aria-hidden className="h-11 w-11 flex-none" />
        )}
        <div className="pc-hgroup">{!exhausted ? <span className="inline-flex" data-tour="camera-challenge"><ChallengesPill c={challenges} /></span> : null}</div>
        <button
          type="button"
          className="pc-x"
          aria-label="Camera settings"
          aria-haspopup="dialog"
          aria-expanded={settingsOpen}
          data-camera-settings-door=""
          onClick={() => setSettingsOpen(true)}
        >
          <i>
            <Settings2 aria-hidden strokeWidth={2} />
          </i>
        </button>
      </header>

      <div
        ref={viewfinderRef}
        onClick={onViewfinderTap}
        data-flipping={flipKey ? '' : undefined}
        key={flipKey ? `vf-${flipKey}` : undefined}
        className={fullScreen ? 'pc-vf' : 'pc-vf min-h-[60dvh]'}
      >
        {/* 📐 THE PICTURE IS THE PHOTO (owner 2026-10-30: "9:16"): one 9:16 box — 16:9 while the phone is held
            sideways — as large as the SCREEN allows (full-bleed, owner 14 Dec 2026: the full width of a phone, under
            the bars), the camera `object-cover` inside it. That is exactly the frame the shutter keeps
            (`papicFrameCrop`), at 1× and at the digital 2×. */}
        <div className="absolute inset-0 flex items-center justify-center [container-type:size]">
        <div
          ref={frameBoxRef}
          data-camera-frame={frameSideways ? '16:9' : '9:16'}
          className="relative overflow-hidden"
          style={{
            aspectRatio: frameSideways ? '16 / 9' : '9 / 16',
            width: frameSideways ? 'min(100cqw, 100cqh * 16 / 9)' : 'min(100cqw, 100cqh * 9 / 16)',
            // 📱 Full-bleed: the box is centred on the CLEAR part between the bars, as far as the screen allows — so
            // its spare strips hide under the bars, not beside them (`frameShift`).
            transform: frameShift(frameSideways),
          }}
        >
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          /* 📐 A clip records the camera's WHOLE frame, so Snippet (and a hold that is recording) shows the whole frame
             inside the box; a photo keeps the 9:16 box (`papicFrameCrop`). On screen is what is kept, both ways. */
          className={`h-full w-full ${mode === 'snippet' || recording ? 'object-contain' : 'object-cover'}`}
          /* Live preview of the locked event look — presentation-only. A digital 2× scales the preview about its centre,
             except in Snippet and while a clip records (a clip is the whole frame — what Snippet shows is what it keeps, so
             the picture never jumps as the press starts recording). */
          style={{
            transform: [mirrored ? 'scaleX(-1)' : '', crop > 1 && mode !== 'snippet' && !recording ? `scale(${crop})` : '']
              .filter(Boolean)
              .join(' ') || undefined,
            filter: liveViewFilter(liveStyle),
          }}
        />
        {grid && !tagging && !exhausted ? <GuestGridLines /> : null}
        </div>
        </div>
        <span key={flashKey} aria-hidden className="pc-flash" data-on={flashKey ? '' : undefined} />
        {/* The tools on the picture. The frame is fixed, so they are laid out against it. */}
        <div
          data-camera-tools=""
          className="pointer-events-none absolute inset-0 [&_button]:pointer-events-auto [&_a]:pointer-events-auto"
        >
        {/* 🔴 LIFT-OFF (owner 14 Dec 2026): a thin red line frames the picture while it records — thicker, beating once a
            second, in the last three. Every event. Full-bleed: it frames the part of the picture between the bars,
            the part the guest sees clear. */}
        <span aria-hidden className="pc-recframe" />
        {/* 🎯 THE FOCUS CORNERS — white, or the theme's colour on a Pro event; the live challenge's colour while one is live. */}
        {!tagging && !exhausted ? (
          <div className="pc-corners">
            <FocusCorners tint={tint} inset="inset-x-8 top-[60px] bottom-16" />
          </div>
        ) : null}
        {/* The chapter these shots go into, the anonymous seat's save line and the face step — a stack at the top. */}
        <div className="absolute inset-x-3 top-3 z-[6] flex flex-col items-start gap-2">
          {chapter || photoMoments ? (
          <div className="flex w-full items-center gap-2">
          {chapter ? (
            <span className="inline-flex min-w-0 max-w-[13rem] items-center gap-1.5 rounded-full bg-ink/65 px-3 py-1 text-sn-sm font-medium text-cream" data-papic-camera-chapter={chapter.blockId}>
              <BookOpen aria-hidden className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
              <span className="truncate">{chapter.label}</span>
            </span>
          ) : null}
          {/* 📸 The hosts' photo moments. ONE overlay on the first frame (owner 13 Dec 2026: "too many buttons to press"):
              the door waits for the face chip, and gives the picture back to a recording, a tag scan and an open challenge. */}
          {photoMoments ? (
            <CameraPhotoMoments
              config={photoMoments}
              shown={ready && !exhausted && !recording && !tagging && !(live && !challenges.collapsed) && !(needsFaceEnroll && !enrolled && !promptDismissed)}
            />
          ) : null}
          </div>
          ) : null}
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
            onClick={dismissFaceChip}
            aria-label="Dismiss"
            className="-my-2 -mr-2 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full p-1 text-cream/60 hover:text-cream"
          >
            <X aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
          </button>
        </div>
      ) : null}
        </div>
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
        {/* 🔍 Zoom on the bottom edge of the picture; it stays while tagging. While recording the timer tag sits over the
            shutter instead (Lift-off, owner 14 Dec 2026). */}
        {ready && !exhausted && !recording ? (
          <GuestZoomPills steps={zoomSteps(lensOptions, facing)} lens={lens} onSelectLens={selectLens} disabled={switching} />
        ) : null}
        {/* 🏷 Tag who's in it — the scanner is a framed window over the picture; the shot being tagged beside its words. */}
        {tagging ? (
          <TagScannerOverlay tagCount={tagCount} confirmation={tagLog.at(-1)?.chip ?? null} thumb={thumb} notice={tagNotice} />
        ) : null}
        {/* 🏆 The LIVE banner — the Challenges pill grown over the top of the picture; it tucks back after 4 s. */}
        {!exhausted ? <ChallengeBanner c={challenges} /> : null}
        {/* 💌 THE KWENTO INVITE (variant A, owner 1 Dec 2026): one small line above the zoom — the shutter never moves. */}
        <div className="absolute inset-x-3 bottom-14 z-[7] empty:hidden">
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
                <span className="block truncate text-sn-base font-semibold">{kwentoSay.invite}</span>
                <span className="block truncate text-sn-sm text-cream/70">{kwentoSay.inviteSub}</span>
              </span>
            </button>
            <ActionButton tone="neutral" quiet iconOnly icon={X} label="Close" onClick={dismissKwento} className="flex-none !text-cream" />
          </div>
        ) : null}
        </div>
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
                <CheckAgain state={checked} onPress={checkAgain} />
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
                <CheckAgain state={checked} onPress={checkAgain} />
              </>
            ) : (
              <>
                <Check aria-hidden className="h-8 w-8 text-cream" strokeWidth={2} />
                <p className="text-base font-semibold">{solemn ? <>That&rsquo;s all {formatCount(total)} photos.</> : <>That&rsquo;s all {formatCount(total)} photos!</>}</p>
                <p className="text-sm text-cream/70">
                  {solemn ? 'Thank you for your photos. The family will keep them.' : `Thank you for helping capture ${eventName}. They’ll treasure these.`}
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

      {/* 👍 The two rows under the picture, in the thumb zone, above the home indicator: PHOTO · SNIPPET, then
          thumbnail · shutter · flip. Fixed heights, so nothing that comes and goes moves the shutter. */}
      <div
        ref={controlsRef}
        data-camera-controls=""
        className="pc-low pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] pl-[max(1rem,var(--sn-safe-l))] pr-[max(1rem,var(--sn-safe-r))]"
      >
        {/* 📷 PHOTO · SNIPPET — the active label sits over the shutter. A live challenge locks it (only cancel unlocks). */}
        <ModeStrip mode={mode} locked={lockedLabel} nope={nope} onPick={pickMode} disabled={recording || tagging} />

        <div className="pc-shrow">
          {/* 🎬 LIFT-OFF (owner 14 Dec 2026, Fable board `fable-snippet.html` concept 1): the timer tag just above the
              shutter — on a logo event with a small full-colour logo coin (the logo lifts out of the red button into
              it). Every event; on a free one it has no coin. */}
          <span
            className="pc-rec"
            role="timer"
            aria-live="off"
            aria-hidden={tagState ? undefined : true}
            aria-label={tagState === 'saved' ? 'Clip saved' : finishing ? 'Finishing the snippet' : recording ? `Recording, ${recLeftS} seconds left` : undefined}
            data-state={tagState}
          >
            {tagState === 'saved' ? (
              <Check aria-hidden className="pc-rec-ok" strokeWidth={3} />
            ) : shutterLogo ? (
              <span className="pc-rec-coin" aria-hidden>
                {shutterLogo}
              </span>
            ) : (
              <i />
            )}
            {tagWords}
          </span>
          {/* 🏷 After a shot: "Tag who's in it" rises from the thumbnail for 4 s. */}
          <button
            type="button"
            className="pc-tagchip"
            data-on={tagChip && !tagging && !recording && lastCaptureId && !exhausted ? '' : undefined}
            tabIndex={tagChip ? 0 : -1}
            aria-hidden={!tagChip}
            onClick={startTagging}
            data-camera-tag="off"
          >
            <i>
              <Tag aria-hidden strokeWidth={2.2} />
              Tag who&rsquo;s in it
            </i>
          </button>
          {/* 🖼 MY SHOTS, one tap away — a sheet OVER the camera. A long press tags who's in the last shot. The upload
              state lives on it: a ring while sending, ✓ when all saved, a count for what waits. */}
          <button
            type="button"
            data-camera-thumb=""
            onClick={() => (thumbLongRef.current ? (thumbLongRef.current = false) : setShotsOpen(true))}
            onPointerDown={() => {
              thumbLongRef.current = false;
              if (thumbTimer.current) clearTimeout(thumbTimer.current);
              thumbTimer.current = setTimeout(() => {
                if (!lastCaptureId || exhausted) return;
                thumbLongRef.current = true;
                haptic('tick');
                startTagging();
              }, LONG_PRESS_MS);
            }}
            onPointerUp={() => thumbTimer.current && clearTimeout(thumbTimer.current)}
            onPointerLeave={() => thumbTimer.current && clearTimeout(thumbTimer.current)}
            onPointerCancel={() => thumbTimer.current && clearTimeout(thumbTimer.current)}
            onContextMenu={(e) => e.preventDefault()}
            data-tour="camera-shots"
            aria-label={`My shots. ${upload.label}.${lastCaptureId ? ' Press and hold to tag who’s in the last one' : ''}`}
            aria-haspopup="dialog"
            aria-expanded={shotsOpen}
            data-up={upload.kind}
            data-pop={thumbPop ? '' : undefined}
            key={thumbPop ? `thumb-${thumbPop}` : undefined}
            className="pc-thumb"
          >
            <span className="pc-pic">
              {thumb ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={thumb} alt="" />
              ) : (
                <ImageIcon aria-hidden className="h-5 w-5 text-cream/70" strokeWidth={1.75} />
              )}
            </span>
            <ThumbUploadMarks />
          </button>

          {/* THE gesture shutter: tap = photo, press-and-hold = record (Snippet: tap starts, tap or let go stops).
              Pointer events drive the hold; the guards kill iOS long-press selection / the context menu. Tagging, it
              is the round Done. Run out, it stays drawn and rests (disabled). */}
          <button
            type="button"
            onPointerDown={tagging ? undefined : onShutterDown}
            onPointerUp={tagging ? undefined : onShutterUp}
            onPointerCancel={tagging ? undefined : onShutterCancel}
            onClick={tagging ? stopTagging : undefined}
            onContextMenu={(e) => e.preventDefault()}
            disabled={tagging ? false : busy || !ready || switching || exhausted}
            aria-label={
              tagging
                ? 'Done tagging. Back to shooting'
                : recording
                  ? clipFloor === 'stopping' || clipFloor === 'asked'
                    ? 'Finishing the snippet'
                    : mode === 'snippet'
                      ? 'Stop recording'
                      : 'Recording — release to stop'
                  : mode === 'snippet'
                    ? `Tap to record a ${Math.round(clipLimitMs / 1000)} second snippet`
                    : 'Tap to take a photo, or press and hold to record a snippet'
            }
            /* Working: the shutter stays held (`[aria-busy='true']`, the house pending look) — no spinner. */
            aria-busy={busy || finishing || undefined}
            data-shutter={shutterLogo ? 'pro' : 'free'}
            data-tour="camera-shutter"
            data-pressing={pressing ? '' : undefined}
            data-holding={pressing && recording ? '' : undefined}
            data-fx={shutterFx || undefined}
            className="pc-shutter border-4 border-cream/80"
            style={{ touchAction: 'manipulation', WebkitUserSelect: 'none', userSelect: 'none', WebkitTouchCallout: 'none' }}
          >
            <span aria-hidden className="pc-fx pc-fx-breathe" />
            <span aria-hidden className="pc-fx pc-fx-hold" />
            <span aria-hidden className="pc-fx pc-fx-flash" />
            <span aria-hidden className="pc-fx pc-fx-win" />
            <svg aria-hidden className="pc-ring" viewBox="0 0 88 88">
              <circle className="pc-trk" cx="44" cy="44" r="41" fill="none" strokeWidth="5" />
              <circle
                className="pc-val"
                cx="44"
                cy="44"
                r="41"
                fill="none"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={RING_LEN}
                strokeDashoffset={RING_LEN * (1 - Math.min(recElapsed / clipLimitMs, 1))}
              />
              {/* ⏱ The 3-second floor (owner 14 Dec 2026): a thin arc inside the clip ring, filled by a CSS animation over
                  MIN_CLIP_MS from the instant the recorder starts; a stop tapped sooner lands as it completes. */}
              <circle
                className="pc-floor"
                cx="44"
                cy="44"
                r="36"
                fill="none"
                strokeWidth="2"
                strokeDasharray={FLOOR_LEN}
                strokeDashoffset={FLOOR_LEN}
                style={{ animationDuration: `${MIN_CLIP_MS}ms` }}
              />
            </svg>
            {/* 📷 The shutter's face in PHOTO mode: an aperture that closes on every shot (owner 2026-12-05, v11) — one
                shutter for every event; a paid event's logo is printed on its blades (owner 14 Dec 2026). */}
            <span className="pc-mono" aria-hidden>
              <ShutterIris ref={irisRef} logo={shutterLogo} />
            </span>
            {/* 🎬 SNIPPET's red record circle that morphs into the STOP square. On a logo event (Lift-off, owner 14 Dec
                2026) it carries the logo big as a one-colour white silhouette, which lifts out as recording starts (into
                the timer tag's coin) and drops back when the clip is done. Free events: the clip length, as before. */}
            <span className="pc-dot" aria-hidden data-logo={shutterLogo ? '' : undefined}>
              {shutterLogo ? (
                <span className="pc-dot-logo" data-snippet-logo="">
                  {shutterLogo}
                </span>
              ) : (
                `${Math.round(clipLimitMs / 1000)}s`
              )}
            </span>
            <span className="pc-donemark" aria-hidden>
              <Check strokeWidth={3} />
              Done
            </span>
          </button>

          {/* 🔄 Flip — the round button right of the shutter (a double tap on the picture flips too). */}
          <button
            type="button"
            className="pc-flipcam"
            aria-label="Flip the camera"
            onClick={flipCamera}
            disabled={!canFlip || switching || exhausted}
            data-camera-flip=""
          >
            <i>
              <RefreshCw aria-hidden strokeWidth={2} />
            </i>
          </button>

          {/* Keyboard / assistive-tech path — the press gesture is pointer-only. It follows the mode: no photo in Snippet. */}
          <div className="sr-only">
            <button type="button" onClick={() => void capture()} disabled={busy || !ready || tagging || lockedKind === 'clip' || mode === 'snippet'}>
              Take a photo
            </button>
            <button
              type="button"
              onClick={() => (recording ? stopRecording() : void startRecording())}
              disabled={busy || !ready || tagging || lockedKind === 'photo'}
              aria-busy={finishing || undefined}
            >
              {finishing ? 'Finishing the snippet' : recording ? 'Stop recording' : `Record a ${Math.round(clipLimitMs / 1000)}-second snippet`}
            </button>
          </div>
        </div>
        {/* The line under the thumbnail: "Saved on phone", then the upload state; a save that failed says so here. */}
        <UploadLine note={justSaved ? 'Saved on phone' : null} override={saveError ?? (challenges.error && !challenges.boardOpen ? challenges.error : null)} />
        {/* ONE run-out sentence (walk-b6 guest, fault 2, 2026-10-14): at zero it is said over the viewfinder, where the
            shutter would be — the caption no longer repeats it. First open: how the shutter works, for 6 s. */}
        {exhausted && (poolEmpty || notOpened) ? null : (
          <p className="pc-hint" aria-live="polite" style={{ opacity: exhausted || (hintOn && !recording && !live && !tagging) ? 1 : 0 }}>
            {exhausted ? (solemn ? 'Your camera is all used up.' : 'Your camera is all used up — enjoy the event.') : seat ? 'Tap for a photo · hold for a clip · double-tap the view to flip' : '\u00a0'}
          </p>
        )}
      </div>

      {/* 🏆 The board (the house Sheet) and the win card. */}
      <ChallengeBoard c={challenges} />
      <ChallengeWin
        c={challenges}
        storyHref={storyHref}
        noSignal={noSignal}
        onClosed={() => {
          holdTagChipRef.current = false;
          if (lastCaptureId) showTagChip();
        }}
      />
      <CameraSettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        grid={grid}
        onGrid={toggleGrid}
        flash={torchOk ? flash : null}
        onFlash={setFlash}
        feature={seat ? null : { hosts: hostsName, share: sharePublicly, unread: shareChoice === 'unread' && share === false, onSaved: setShare }}
      />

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
                <h2 id="kwento-sheet-title" className="text-sn-xl font-semibold text-ink">
                  {kwentoSay.sheetTitle}
                </h2>
                <p className="text-sn-md text-ink/65">{kwentoSay.sheetSub}</p>
              </div>
            </div>
            <div className="relative">
              <textarea
                value={kwentoStoryText}
                onChange={(e) => setKwentoStoryText(e.target.value.slice(0, 280))}
                rows={3}
                aria-label={kwentoSay.sheetTitle}
                placeholder={kwentoSay.placeholder}
                className="input-field h-auto w-full resize-none pb-12 pr-14 pt-2"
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
              <span className="pointer-events-none absolute bottom-3 left-3 text-sn-xs text-ink/45">
                {formatCount(kwentoStoryText.length)}/280
              </span>
            </div>
            <p className="text-sn-md text-ink/70">{kwentoSay.readFirst}</p>
            <label className="flex min-h-[44px] items-center gap-2 text-sn-md text-ink/80">
              <input
                type="checkbox"
                checked={kwentoConsent}
                onChange={(e) => setKwentoConsent(e.target.checked)}
                className="h-4 w-4 flex-none accent-mulberry"
              />
              <span>{kwentoSay.consent}</span>
            </label>
            {kwentoError ? (
              <p role="alert" className="text-sn-md text-danger">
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
        eventName={eventName}
        sub={shotsSub}
        onAddFromPhone={uploadOwner && !seat ? openPhone : null}
        onDeleted={onShotDeleted}
        older={olderShots.hasMore ? { state: olderShots.state, load: olderShots.load } : null}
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

/** PHOTO · SNIPPET: the active label slides over the shutter. Locked, the other label dims and a press shakes them. */
/** A drag across the mode words longer than this switches the mode (prototype v13). */
const MODE_SWIPE_PX = 24;

function ModeStrip({
  mode,
  locked,
  nope,
  onPick,
  disabled,
}: {
  mode: 'photo' | 'snippet';
  /** The live challenge's words for the locked mode ("Snippet · 5s"), or null. */
  locked: string | null;
  nope: number;
  onPick: (m: 'photo' | 'snippet') => void;
  disabled: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const [x, setX] = useState<number | null>(null);
  // 👆 Tap a word, or swipe the strip (more than 24 px, like the iPhone camera): left = Snippet, right = Photo. A swipe
  // eats the tap it ends on. Locked by a live challenge, a swipe asks the same as a tap (onPick shakes it).
  const swipeFrom = useRef<number | null>(null);
  const swiped = useRef(false);
  // The picked word sits centred under the shutter. Measured against the REAL box, and again whenever the box or the
  // words change size (a phone's own width, turning it, the web font arriving) — never once against a first layout.
  useIsoLayoutEffect(() => {
    const b = box.current;
    const s = strip.current;
    if (!b || !s) return;
    const measure = () => {
      const act = s.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (!act || !b.clientWidth) return;
      setX(Math.round(b.clientWidth / 2 - (act.offsetLeft + act.offsetWidth / 2)));
    };
    measure();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    ro?.observe(b);
    ro?.observe(s);
    window.addEventListener('orientationchange', measure);
    void document.fonts?.ready.then(measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('orientationchange', measure);
    };
  }, [mode, locked]);
  return (
    <div
      ref={box}
      className="pc-modes"
      role="group"
      aria-label="Photo or snippet"
      data-tour="camera-mode"
      data-nope={nope ? '' : undefined}
      key={nope || undefined}
      onPointerDown={(e) => {
        swipeFrom.current = e.clientX;
        swiped.current = false;
      }}
      onPointerUp={(e) => {
        const from = swipeFrom.current;
        swipeFrom.current = null;
        if (from === null || disabled) return;
        const dx = e.clientX - from;
        if (Math.abs(dx) > MODE_SWIPE_PX) {
          swiped.current = true;
          onPick(dx < 0 ? 'snippet' : 'photo');
        }
      }}
      onPointerCancel={() => {
        swipeFrom.current = null;
      }}
    >
      <div ref={strip} className="pc-mstrip" style={x === null ? { opacity: 0 } : { transform: `translateX(${x}px)` }}>
        {(['photo', 'snippet'] as const).map((m) => {
          const on = mode === m;
          return (
            <button
              key={m}
              type="button"
              aria-pressed={on}
              data-camera-mode={m}
              data-locked-out={locked && !on ? '' : undefined}
              disabled={disabled}
              onClick={() => {
                if (swiped.current) {
                  swiped.current = false;
                  return;
                }
                onPick(m);
              }}
              aria-label={locked && on ? `${locked}, set by the challenge. Cancel the challenge to change` : undefined}
            >
              {locked && on ? (
                <>
                  <Lock aria-hidden className="pc-lock" strokeWidth={2.4} />
                  {locked}
                </>
              ) : m === 'photo' ? (
                'Photo'
              ) : (
                'Snippet'
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
