/**
 * THE PAPIC CAMERA KEEPS COOL — how the live stream is opened, and when it rests.
 * The framework-free half of `usePapicCamera` (lib/use-papic-camera.ts).
 *
 * ── The defect (owner 4 Dec 2026: "The phone is overheating when camera is open")
 * Guests leave the Papic camera open all night. The hook asked for a QHD stream
 * with no frame-rate limit (many phones then run the sensor at 60 fps), and it
 * kept that stream live while the tab was hidden or the screen was locked. Both
 * keep the camera, the encoder and the GPU busy for nothing.
 *
 * ── What this does (the owner's "Safe fixes", 4 Dec 2026)
 *   1. The live view asks for at most PAPIC_LIVE_VIEW_FPS. The 2560×1440 ideal
 *      is kept (owner 2026-07-14: sharp stills), so a photo is unchanged. A
 *      camera that refuses `max` (OverconstrainedError) is asked once more with
 *      the `ideal` alone, so the cap can never cost a guest their camera.
 *   2. The camera RESTS while the page is hidden (`visibilitychange` → hidden,
 *      or `pagehide`): a clip still recording is stopped first, the way its 10 s
 *      cap stops it (so it is saved, never lost), then the page's tracks are
 *      stopped once the take has finished. When the page is visible again the
 *      camera wakes through the page's own open path. Nothing new is drawn: the
 *      page shows its shipped "starting the camera" state on the way back.
 *
 * Rules it keeps:
 *   · ONE stream at a time (the iOS rule in use-papic-camera.ts). Rest stops
 *     the live stream; wake asks for one; neither ever opens a second.
 *   · NEVER MID-TAKE. While `isHeld()` is true (a clip recording or closing)
 *     the rest waits and runs when it clears — if the page is still hidden.
 *   · The upload queue (lib/papic-upload/*) owns no camera, so it keeps
 *     sending while the camera rests.
 *
 * Kept free of React and the DOM globals so it runs under `node:test` with a
 * fake document / window / MediaDevices (see `papic-camera-stream.test.ts`).
 */

export type PapicFacing = 'environment' | 'user';

/** The live view's frame-rate ceiling — a viewfinder needs no more. */
export const PAPIC_LIVE_VIEW_FPS = 30;

/** The still size (owner 2026-07-14): QHD `ideal`, never `exact`. */
export const PAPIC_HI_RES = { width: { ideal: 2560 }, height: { ideal: 1440 } } as const;

/** While a take holds the rest, how often to look whether it has finished. */
export const PAPIC_REST_HOLD_POLL_MS = 200;

/**
 * The page's one way to ask for a camera — the hook passes its own
 * `navigator.mediaDevices.getUserMedia` call, so the camera stays named in the
 * page that watches it (lib/every-camera-comes-back.test.ts).
 */
export type AskForCamera = (constraints: MediaStreamConstraints) => Promise<MediaStream>;

/** The video constraints for one open. `capped` adds the `max` frame rate. */
export function papicVideoConstraints({
  facing,
  deviceId,
  capped,
}: {
  facing: PapicFacing;
  deviceId: string | null;
  capped: boolean;
}): MediaTrackConstraints {
  const frameRate = capped
    ? { ideal: PAPIC_LIVE_VIEW_FPS, max: PAPIC_LIVE_VIEW_FPS }
    : { ideal: PAPIC_LIVE_VIEW_FPS };
  return deviceId
    ? { deviceId: { exact: deviceId }, ...PAPIC_HI_RES, frameRate }
    : { facingMode: { ideal: facing }, ...PAPIC_HI_RES, frameRate };
}

/** The camera could not meet a constraint (the `max` frame rate, here). */
export function isOverconstrained(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: unknown }).name;
  return name === 'OverconstrainedError';
}

/**
 * Open the Papic stream at ≤30 fps where the camera takes the cap; a refused
 * cap is tried once more with the `ideal` alone.
 *
 * `audio` (default true): open the mic WITH the camera, falling back to video
 * only when the mic is denied. The guest camera passes `false` (owner 5 Dec
 * 2026, "still getting warm"): an idle viewfinder holds no microphone, and the
 * mic opens only for the length of a clip (`openClipSound` in
 * lib/use-papic-camera.ts).
 */
export async function openPapicStream(
  ask: AskForCamera,
  { facing, deviceId, audio = true }: { facing: PapicFacing; deviceId: string | null; audio?: boolean },
): Promise<MediaStream> {
  const open = async (audio: boolean) => {
    try {
      return await ask({ video: papicVideoConstraints({ facing, deviceId, capped: true }), audio });
    } catch (err) {
      if (!isOverconstrained(err)) throw err;
      return ask({ video: papicVideoConstraints({ facing, deviceId, capped: false }), audio });
    }
  };
  if (!audio) return open(false);
  try {
    return await open(true);
  } catch {
    return open(false);
  }
}

/** The mic for ONE clip — sound only, never a second camera. */
export const PAPIC_CLIP_SOUND: MediaStreamConstraints = { audio: true, video: false };

/**
 * Open the mic for one clip. Resolves the audio track, or `null` with the
 * reason logged when the mic is refused or missing — the clip then records
 * without sound (as a denied mic always did), and never loses the camera.
 */
export async function openClipSoundTrack(ask: AskForCamera): Promise<MediaStreamTrack | null> {
  try {
    const sound = await ask(PAPIC_CLIP_SOUND);
    const track = sound.getAudioTracks()[0] ?? null;
    if (!track) console.warn('[papic] clip sound: the mic answered with no audio track');
    return track;
  } catch (err) {
    const name = err && typeof err === 'object' ? (err as { name?: unknown }).name : undefined;
    console.warn(`[papic] clip sound refused (${typeof name === 'string' ? name : 'unknown'}) — recording without sound`);
    return null;
  }
}

type Listener = () => void;
interface EventTargetLike {
  addEventListener(type: string, listener: Listener): void;
  removeEventListener(type: string, listener: Listener): void;
}

export interface RestEnv {
  doc: EventTargetLike & { readonly visibilityState: string };
  win: EventTargetLike;
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
}

export type RestWhileHiddenOptions = {
  /** True while a take would be cut (a clip recording, or closing its poster). */
  isHeld: () => boolean;
  /** The page leaves: stop a recording clip the way its 10 s cap does. */
  stopTake: () => void;
  /** Stop the live stream's tracks (the page's rest). */
  rest: () => void;
  /** Open the camera again through the page's own path. Only after a rest. */
  wake: () => void;
  env?: RestEnv;
};

function browserEnv(): RestEnv | null {
  if (typeof document === 'undefined' || typeof window === 'undefined') return null;
  return {
    doc: document,
    win: window,
    setTimeout: (fn, ms) => window.setTimeout(fn, ms),
    clearTimeout: (h) => window.clearTimeout(h as number),
  };
}

/**
 * Rest the camera while the page is hidden; wake it when the page comes back.
 * Call while the page's camera is enabled; call the returned function when it
 * stops being enabled (or the page unmounts). Disposing never wakes.
 */
export function restWhileHidden(opts: RestWhileHiddenOptions): () => void {
  const env = opts.env ?? browserEnv();
  if (!env) return () => {};
  const { doc, win } = env;

  let done = false;
  let away = false; // the page is hidden (or being put away)
  let resting = false; // rest() ran and wake() has not
  let holdTimer: unknown = null;

  const clearHold = () => {
    if (holdTimer != null) env.clearTimeout(holdTimer);
    holdTimer = null;
  };

  const tryRest = () => {
    holdTimer = null;
    if (done || !away || resting) return;
    if (opts.isHeld()) {
      holdTimer = env.setTimeout(tryRest, PAPIC_REST_HOLD_POLL_MS);
      return;
    }
    resting = true;
    opts.rest();
  };

  const goAway = () => {
    if (done) return;
    const already = away;
    away = true;
    if (already) return;
    opts.stopTake();
    tryRest();
  };

  const comeBack = () => {
    if (done) return;
    away = false;
    clearHold();
    if (!resting) return;
    resting = false;
    opts.wake();
  };

  const onVisibility = () => {
    if (doc.visibilityState === 'hidden') goAway();
    else comeBack();
  };
  const onPageHide = () => goAway();
  const onPageShow = () => {
    if (doc.visibilityState !== 'hidden') comeBack();
  };

  doc.addEventListener('visibilitychange', onVisibility);
  win.addEventListener('pagehide', onPageHide);
  win.addEventListener('pageshow', onPageShow);
  // Opened while already hidden (a background tab): rest at once.
  if (doc.visibilityState === 'hidden') goAway();

  return () => {
    done = true;
    clearHold();
    doc.removeEventListener('visibilitychange', onVisibility);
    win.removeEventListener('pagehide', onPageHide);
    win.removeEventListener('pageshow', onPageShow);
  };
}
