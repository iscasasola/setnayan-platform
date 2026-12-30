'use client';

/**
 * 📸 A SHOT'S PHOTOS, ON THIS PHONE (Photobooth / Photoman plan P2; drawings approved by the owner 27 Dec 2026,
 * `prototypes/photobooth_prints_and_shots_2026-12-27`). The scanner's camera is the one camera: a photo is a frame of the
 * same live picture, developed in the Papic look, drawn into the shop's frame and SAVED ON THE PHONE FIRST
 * (`saveShot`, the seat lane), so no signal never loses it. The shot's number rides along; the server tags its guests.
 *
 *   Group session   scan → pose (1 or 3, the frame decides) → review → Send
 *   Roaming         every press of the shutter is a finished photo of the open number
 *
 * Null `ready` = the shop does not hold the tool: the scanner is exactly as it was.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supplierScan } from '@/app/_actions/supplier-scan-actions';
import { newClientCaptureId } from '@/lib/papic-client-capture-id';
import { DEFAULT_PAPIC_STYLE, asPapicStyle, type PapicStyle } from '@/lib/papic-photo-styles';
import { BOOTH_FRAMES, DEFAULT_BOOTH_FRAME, DEFAULT_ROAMING_FRAME, boothFrameOf, frameForPhoto, poseCrop, type BoothFrame, type BoothFrameKey, type Box } from '@/lib/booth-frames/frames';
import type { CablePhoto, CameraCable } from '@/lib/camera-cable';
import { shotCreditsLine, type ShotSetup } from '@/lib/supplier-shot-photos';
import { printablePart, toVideo } from './shot-geometry';
import { useCameraCable } from './use-camera-cable';

export type ShotStage = 'scan' | 'pose' | 'review';
type Size = { w: number; h: number };
/** One pose as the camera saw it, and the part the frame keeps. The look goes on when the print is drawn. */
type Pose = { photo: HTMLCanvasElement; keep: Box; thumb: string };
export type RollPhoto = { number: number; url: string; blob: Blob };

const PRINT_QUALITY = 0.92;
const THUMB_EDGE = 160;

const remember = (key: string, value: string) => {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private window: the choice lasts for this visit.
  }
};
const recall = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

const toBlob = (c: HTMLCanvasElement) => new Promise<Blob | null>((done) => c.toBlob(done, 'image/jpeg', PRINT_QUALITY));

/** This moment of the live picture, at the camera's own size. Null when the camera is not running. */
function grab(video: HTMLVideoElement | null): HTMLCanvasElement | null {
  if (!video?.videoWidth || !video.videoHeight) return null;
  const c = document.createElement('canvas');
  c.width = video.videoWidth;
  c.height = video.videoHeight;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0);
  return c;
}

function cut(from: HTMLCanvasElement, box: Box, maxEdge = Infinity): HTMLCanvasElement {
  const k = Math.min(1, maxEdge / Math.max(box.w, box.h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(box.w * k));
  c.height = Math.max(1, Math.round(box.h * k));
  c.getContext('2d')?.drawImage(from, box.x, box.y, box.w, box.h, 0, 0, c.width, c.height);
  return c;
}

/** A camera's photo, upright (the app already turned it). */
async function pictureOf(blob: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(blob);
  const c = document.createElement('canvas');
  c.width = bitmap.width;
  c.height = bitmap.height;
  c.getContext('2d')?.drawImage(bitmap, 0, 0);
  bitmap.close();
  return c;
}

/** The look on a copy (the pose itself stays clean), then the part the frame keeps. */
async function developed(pose: Pick<Pose, 'photo' | 'keep'>, style: PapicStyle): Promise<HTMLCanvasElement> {
  const { w, h } = { w: pose.photo.width, h: pose.photo.height };
  const copy = cut(pose.photo, { x: 0, y: 0, w, h });
  const [{ developCanvas }, { personMaskFor }] = await Promise.all([import('@/lib/papic-upload/develop'), import('@/lib/papic-look-sight')]);
  const mask = style === 'ORIG' ? null : await personMaskFor(copy).catch(() => null);
  // No Retro date stamp: the frame prints the date itself, and a crop would cut the stamp in half.
  await developCanvas(copy, style, { inputs: { mask } });
  return cut(copy, printablePart(pose.keep, { w, h }, style === 'CINE'));
}

export function useShotPhotos({
  eventId,
  coverageId,
  roaming,
  wanted,
  open,
  cameraOpen = false,
  lab = null,
}: {
  eventId: string;
  coverageId: number;
  roaming: boolean;
  /** A session service (Group session · Roaming): only those have photos. */
  wanted: boolean;
  open: { number: number; guests: number } | null;
  /** The scanner's camera is up: a camera on the cable is listened to only then. */
  cameraOpen?: boolean;
  /** The dev lab's setup — no server behind it, nothing is saved. */
  lab?: ShotSetup | null;
}) {
  const [setup, setSetup] = useState<ShotSetup | null>(lab);
  const [failed, setFailed] = useState(false);
  const [asked, setAsked] = useState(0);
  const [frameKey, setFrameKey] = useState<BoothFrameKey>(roaming ? DEFAULT_ROAMING_FRAME : DEFAULT_BOOTH_FRAME);
  const [style, setStyleState] = useState<PapicStyle>(DEFAULT_PAPIC_STYLE);
  const [stage, setStage] = useState<ShotStage>('scan');
  const [poses, setPoses] = useState<(Pose | null)[]>([]);
  const [at, setAt] = useState(0);
  const [proof, setProof] = useState<{ canvas: HTMLCanvasElement; url: string; blob: Blob } | null>(null);
  const [proofFailed, setProofFailed] = useState(false);
  const [roll, setRoll] = useState<RollPhoto[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [making, setMaking] = useState(0);
  /** Photos the server took since the balance was read: each spent one credit. */
  const [spent, setSpent] = useState(0);
  const frameStore = `sn-shot-frame:${coverageId}`;
  const styleStore = `sn-shot-look:${coverageId}`;
  const frame: BoothFrame = boothFrameOf(frameKey, roaming ? DEFAULT_ROAMING_FRAME : DEFAULT_BOOTH_FRAME);

  useEffect(() => {
    setFrameKey(boothFrameOf(recall(frameStore), roaming ? DEFAULT_ROAMING_FRAME : DEFAULT_BOOTH_FRAME).key);
    setStyleState(asPapicStyle(recall(styleStore)));
  }, [frameStore, styleStore, roaming]);

  useEffect(() => {
    if (lab) return;
    setSetup(null);
    setFailed(false);
    if (!wanted) return;
    let live = true;
    void (async () => {
      try {
        const reply = await supplierScan({ op: 'shot_setup', eventId, coverageId });
        if (!live) return;
        if (reply.op === 'shot_setup' && reply.result.ok) {
          setSpent(0);
          setSetup(reply.result.setup);
        }
        else setFailed(true);
      } catch {
        if (live) setFailed(true);
      }
    })();
    return () => {
      live = false;
    };
  }, [eventId, coverageId, wanted, asked, lab]);

  const ready = wanted && setup?.access === 'open' ? setup : null;
  const ownerTag = ready?.ownerTag ?? null;

  // This phone's photos for this event may send from here, and say so when one has to wait.
  useEffect(() => {
    if (!ready || lab) return;
    let off: (() => void)[] = [];
    let live = true;
    void import('@/lib/papic-upload/browser').then(({ papicUploader }) => {
      if (!live) return;
      const up = papicUploader();
      off = [
        up.register({ lane: 'seat', eventId, ownerTag }),
        up.on((e) => {
          if (e.shot.lane !== 'seat' || e.shot.eventId !== eventId) return;
          if (e.type === 'kept' || e.type === 'credits') setNote(keptWords(e.code));
          else if (e.type === 'recorded') {
            setNote(null);
            setSpent((n) => n + 1);
          }
          else if (e.type === 'refused') setNote('One photo couldn’t be saved. Take it again.');
        }),
      ];
    });
    return () => {
      live = false;
      off.forEach((f) => f());
    };
  }, [ready, lab, eventId, ownerTag]);

  // Everything a photo needs is fetched when the camera opens, never at the shutter: a room that loses its signal after
  // that still develops, frames and keeps every photo.
  useEffect(() => {
    if (!ready) return;
    void Promise.all([import('@/lib/papic-upload/develop'), import('@/lib/papic-look-sight'), import('@/lib/papic-upload/browser')]).catch(() => undefined);
    void import('@/lib/booth-frames/compose').then((m) => m.warmBoothFrame(frameKey, ready.look)).catch(() => undefined);
  }, [ready, frameKey]);

  // A new number starts clean; what was taken for the last one is already saved.
  const number = open?.number ?? null;
  const sentFor = useRef<number | null>(null);
  useEffect(() => {
    setStage('scan');
    setPoses([]);
    setAt(0);
    setProof(null);
    setProofFailed(false);
    sentFor.current = null;
  }, [number, coverageId]);

  const urls = useRef<string[]>([]);
  const keepUrl = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    urls.current.push(url);
    return url;
  };
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const compose = useCallback(
    async (shots: Pick<Pose, 'photo' | 'keep'>[], key: BoothFrameKey) => {
      const { composeBoothPrint } = await import('@/lib/booth-frames/compose');
      const looks: HTMLCanvasElement[] = [];
      // One at a time: three full photos at once is more memory than an older phone gives a page.
      for (const p of shots) looks.push(await developed(p, style));
      return composeBoothPrint({ frame: key, poses: looks, look: ready!.look });
    },
    [style, ready],
  );

  // The print, drawn when the last pose is in (and again when a pose is taken again).
  useEffect(() => {
    if (stage !== 'review' || !ready || poses.length !== frame.poses || poses.some((p) => !p)) return;
    let live = true;
    setProof(null);
    setProofFailed(false);
    void (async () => {
      try {
        const canvas = await compose(poses as Pose[], frame.key);
        const blob = await toBlob(canvas);
        if (!blob) throw new Error('no print');
        if (live) setProof({ canvas, url: keepUrl(blob), blob });
      } catch (e) {
        console.error('[booth] the print could not be drawn', e);
        if (live) setProofFailed(true);
      }
    })();
    return () => {
      live = false;
    };
  }, [stage, poses, frame, compose, ready]);

  const save = async (blob: Blob, forNumber: number, capturedAtMs: number, forCoverage = coverageId) => {
    if (lab) return;
    const { saveShot } = await import('@/lib/papic-upload/browser');
    await saveShot({
      id: newClientCaptureId(),
      lane: 'seat',
      eventId,
      media: 'photo',
      capturedAtMs,
      deviceModel: navigator.userAgent.slice(0, 120),
      primary: blob,
      ownerTag,
      scan: { coverageId: forCoverage, number: forNumber },
    });
  };

  // The pose that lands now goes here: read at the moment, so three quick shots from a camera fill three places.
  const posesNow = useRef(poses);
  posesNow.current = poses;
  const atNow = useRef(at);
  atNow.current = at;
  const stageNow = useRef(stage);
  stageNow.current = stage;
  const place = (photo: HTMLCanvasElement, keep: Box, i: number) => {
    const thumb = cut(photo, keep, THUMB_EDGE).toDataURL('image/jpeg', 0.8);
    const next = Array.from({ length: frame.poses }, (_, n) => (n === i ? { photo, keep, thumb } : (posesNow.current[n] ?? null)));
    posesNow.current = next;
    setPoses(next);
    const empty = next.findIndex((p) => !p);
    if (empty >= 0) {
      atNow.current = empty;
      setAt(empty);
    }
    stageNow.current = empty < 0 ? 'review' : 'pose';
    setStage(stageNow.current);
  };

  // 📷 A camera on the cable. A photo belongs to the number that was open when the camera saved it, even if its bytes
  // land after Next group; with no number open it waits here for the next one.
  const openNow = useRef(open);
  openNow.current = open;
  type Belongs = { number: number | null; coverageId: number };
  const belongs = useRef(new Map<string, Belongs>());
  const early = useRef<{ cable: CameraCable; photo: CablePhoto }[]>([]);

  const land = async (cable: CameraCable, p: CablePhoto, to: { number: number; coverageId: number }) => {
    try {
      const photo = await pictureOf(await cable.read(p.id));
      const whole = { w: photo.width, h: photo.height };
      if (!roaming) {
        if (openNow.current?.number !== to.number) {
          cable.drop(p.id);
          return;
        }
        if (openNow.current.guests === 0) {
          setNote('Scan everyone first, then take the photo again.');
          cable.drop(p.id);
          return;
        }
        const i = stageNow.current === 'pose' ? atNow.current : Array.from({ length: frame.poses }, (_, n) => posesNow.current[n]).findIndex((x) => !x);
        if (i < 0) setNote('That photo isn’t in this print. Tap a pose to take it again.');
        else {
          setNote(null);
          place(photo, poseCrop(whole.w, whole.h, frame.poseAspect), i);
        }
        cable.drop(p.id);
        return;
      }
      const fits = frameForPhoto(frame, whole.w, whole.h);
      const blob = await toBlob(await compose([{ photo, keep: poseCrop(whole.w, whole.h, fits.poseAspect) }], fits.key));
      if (!blob) throw new Error('no print');
      await save(blob, to.number, p.takenAtMs, to.coverageId);
      cable.drop(p.id);
      setRoll((r) => [...r, { number: to.number, url: keepUrl(blob), blob }]);
    } catch (e) {
      console.error('[camera cable] the photo could not be kept', e);
      setNote('A photo from the camera wasn’t sent. It’s still on the camera’s card.');
    } finally {
      setMaking((n) => n - 1);
    }
  };
  const landNow = useRef(land);
  landNow.current = land;
  // One at a time: a burst is many full photos, more than an older phone gives a page at once.
  const taken = useRef(new Set<string>());
  const line = useRef<Promise<void>>(Promise.resolve());
  const queue = (cable: CameraCable, p: CablePhoto, to: { number: number; coverageId: number }) => {
    taken.current.add(p.id);
    setMaking((n) => n + 1);
    line.current = line.current.then(() => landNow.current(cable, p, to)).finally(() => taken.current.delete(p.id));
  };

  const hear = (cable: CameraCable, p: CablePhoto) => {
    // The app says an untaken photo again when the scanner reopens: one already waiting or landing here is not a new one.
    if (taken.current.has(p.id) || early.current.some((w) => w.photo.id === p.id)) return;
    const had = belongs.current.get(p.id);
    if (p.stage === 'coming') {
      if (had) return;
      belongs.current.set(p.id, { number: openNow.current?.number ?? null, coverageId });
      setMaking((n) => n + 1);
      return;
    }
    if (had) setMaking((n) => n - 1);
    if (p.stage === 'failed') {
      belongs.current.delete(p.id);
      setNote('A photo didn’t come over. It’s still on the camera’s card.');
      return;
    }
    // Said again after a reload: it goes to the number on screen now.
    const to = had ?? { number: openNow.current?.number ?? null, coverageId };
    belongs.current.delete(p.id);
    if (to.number !== null) queue(cable, p, { number: to.number, coverageId: to.coverageId });
    else {
      early.current.push({ cable, photo: p });
      setNote('A photo is waiting for the next number.');
    }
  };
  // While a photo is on its way the camera stays held, even if the screen has closed.
  const cable = useCameraCable({ on: ready !== null && (cameraOpen || making > 0), hear });
  useEffect(() => {
    if (number === null || early.current.length === 0) return;
    const waiting = early.current;
    early.current = [];
    setNote(null);
    for (const w of waiting) queue(w.cable, w.photo, { number, coverageId });
    // `queue` reads the latest screen itself; only a new number opens the gate.
  }, [number, coverageId]);
  // A camera brings both shapes: the other frame's art is fetched when it connects, not at the photo.
  useEffect(() => {
    if (!ready || !cable.connected) return;
    void import('@/lib/booth-frames/compose')
      .then((m) => Promise.all((['garden', 'evening'] as const).map((k) => m.warmBoothFrame(k, ready.look))))
      .catch(() => undefined);
  }, [ready, cable.connected]);

  return {
    ready,
    /** 📷 The camera on the cable: its state, and whether the shutter is the camera's. */
    cable,
    /** The setup could not be read: the scanner still works, and Try again asks once more. */
    failed: wanted && failed,
    retry: () => setAsked((n) => n + 1),
    note,
    /** "962 credits left" — the shop's one balance, as this phone's photos land. */
    credits: shotCreditsLine(ready?.credits == null ? null : ready.credits - spent, ready?.creditsLowAt ?? null),
    frame,
    frames: BOOTH_FRAMES,
    setFrame: (key: string) => {
      const next = boothFrameOf(key).key;
      if (next === frameKey) return;
      setFrameKey(next);
      remember(frameStore, next);
      setPoses([]);
      setAt(0);
    },
    style,
    setStyle: (key: string) => {
      const next = asPapicStyle(key);
      setStyleState(next);
      remember(styleStore, next);
    },
    stage,
    at,
    poses: useMemo(() => Array.from({ length: frame.poses }, (_, i) => poses[i]?.thumb ?? null), [poses, frame.poses]),
    proofUrl: proof?.url ?? null,
    /** The finished print itself, for Save photo. */
    proofPhoto: proof?.blob ?? null,
    proofFailed,
    redraw: () => setPoses((p) => [...p]),
    /** Take the photos: carry on where this shot was left. */
    begin: () => {
      const next = Array.from({ length: frame.poses }, (_, i) => poses[i]).findIndex((p) => !p);
      setAt(next < 0 ? 0 : next);
      setStage(next < 0 ? 'review' : 'pose');
    },
    retake: (i: number) => {
      sentFor.current = null;
      setAt(i);
      setStage('pose');
    },
    back: () => setStage('scan'),
    /** The booth's shutter: one pose, then the next empty one, then the print. */
    pose: (video: HTMLVideoElement | null, vf: Size, guide: Box) => {
      const photo = grab(video);
      if (!photo) return false;
      const keep = toVideo(guide, vf, { w: photo.width, h: photo.height });
      place(photo, keep, at);
      return true;
    },
    /** Send: on this phone first (once per number), then the uploader takes it from there. Throws when it can't be kept. */
    send: async () => {
      if (!proof || !open) throw new Error('no print');
      if (sentFor.current === open.number) return;
      const blob = await toBlob(proof.canvas);
      if (!blob) throw new Error('no print');
      await save(blob, open.number, Date.now());
      sentFor.current = open.number;
    },
    roll: roll.filter((p) => p.number === number),
    /** Photos still being drawn: Next group and Finish wait, so none is left behind. */
    making: making > 0,
    /** Roaming's shutter: a finished photo of the open number. */
    snap: (video: HTMLVideoElement | null, vf: Size, keepOnScreen: Box) => {
      if (!open || !ready) return false;
      const photo = grab(video);
      if (!photo) return false;
      const forNumber = open.number;
      const takenAt = Date.now();
      const keep = toVideo(keepOnScreen, vf, { w: photo.width, h: photo.height });
      setMaking((n) => n + 1);
      void (async () => {
        try {
          const blob = await toBlob(await compose([{ photo, keep }], frame.key));
          if (!blob) throw new Error('no print');
          await save(blob, forNumber, takenAt);
          setRoll((r) => [...r, { number: forNumber, url: keepUrl(blob), blob }]);
        } catch (e) {
          console.error('[photoman] the photo could not be kept', e);
          setNote('That photo wasn’t saved. Take it again.');
        } finally {
          setMaking((n) => n - 1);
        }
      })();
      return true;
    },
  };
}

export type ShotPhotos = ReturnType<typeof useShotPhotos>;

/** A photo this phone is holding, and why. */
export function keptWords(code: string | null | undefined): string {
  if (code === 'shop_credits_out') return 'Photos are saved on this phone. Add a Papic pack to send them.';
  return 'Photos are saved on this phone. They send when they can.';
}
