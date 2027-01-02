'use client';

/**
 * Kwento Decorator (slice 1 · owner 2026-07-08 "this is ideally kwento").
 *
 * Instagram-Stories-style photo decoration: the guest picks a photo from their
 * device, layers a FILTER (the 5 shipped Papic looks) + EMOJI STICKERS + TEXT
 * on it, and saves it to the couple's gallery. Fully client-side (₱0) — the
 * composite is baked on-device to a canvas, then handed to the guest camera's
 * own uploader (lib/papic-upload/ — save on the phone first, send straight to
 * storage; the capture route takes no file bytes since 2026-10-23), so a
 * decorated photo is a first-class, moderation-gated capture.
 *
 * Overlays are draggable (body) + resizable & rotatable (corner handle), the
 * standard transform-handle model. Positions/rotation are FRACTIONS / degrees
 * relative to the stage, so the edit stage and the export canvas agree exactly
 * regardless of pixel size.
 */

import { personInEventName } from '@/lib/person-in-event-name';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, Share, ImagePlus, MessageSquareText, Plus, RectangleHorizontal, RotateCw, Smile, Type, Undo2, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { PAPIC_STYLES, cssPreviewFilter, type PapicStyle } from '@/lib/papic-photo-styles';
import { EVENT_PUT_AWAY_CAPTURE_COPY } from '@/lib/event-accepts-captures-rule';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { newClientCaptureId } from '@/lib/papic-client-capture-id';
import { papicUploader, saveShot } from '@/lib/papic-upload/browser';
import { cameraTakesShotsNow } from '@/lib/papic-live-look';
import { saveFileToDevice } from '@/lib/save-to-device';

/** The guest cameras are not open now: said before the work, or after it if they closed meanwhile. */
const CLOSED_WORDS = 'Guest cameras are closed, so photos can’t be added to Memories.';

const STICKERS = [
  '❤️', '😍', '🥰', '😘', '😂', '🥹', '😭', '🔥',
  '🎉', '🥂', '🍾', '🎊', '💍', '💐', '🌸', '🌺',
  '🕊️', '🦋', '✨', '🌟', '💫', '👑', '🫶', '💯',
];
const TEXT_COLORS = ['#ffffff', '#1f1a17', '#e2725b', '#b3446c', '#d4af37'];
/** Plain names for the fixed caption colours — the dropdown lists words, with
 *  a swatch beside each, never a hex code. */
const TEXT_COLOR_NAMES: Record<string, string> = {
  '#ffffff': 'White',
  '#1f1a17': 'Black',
  '#e2725b': 'Coral',
  '#b3446c': 'Berry',
  '#d4af37': 'Gold',
};
/** A tiny filled swatch for a `PickMenu` option's picture. */
function swatchThumb(color: string): string {
  return `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="27" height="36"><rect width="27" height="36" fill="${color}"/></svg>`,
  )}`;
}
const MAX_EXPORT_PX = 1440; // cap the long edge → sane JPEG size
const MIN_SIZE = 0.04;
const MAX_SIZE = 0.6;

type Overlay = {
  id: string;
  kind: 'sticker' | 'text';
  content: string;
  x: number; // 0..1 of stage width (center)
  y: number; // 0..1 of stage height (center)
  size: number; // fraction of stage width
  rotation: number; // degrees
  color: string;
  pill?: boolean; // text only — solid rounded backing for legibility
};

type Drag =
  | { id: string; mode: 'move'; dx: number; dy: number }
  | {
      id: string;
      mode: 'transform';
      cx: number;
      cy: number;
      startDist: number;
      startAngle: number;
      startSize: number;
      startRot: number;
    };

let seq = 0;
const nextId = () => `o${++seq}`;

export function KwentoDecorator({
  eventId,
  uploadOwner,
  eventName,
  canKwento,
  themeColors = [],
  myPhotosHref,
}: {
  /** The guest session's event — the uploader files the shot under it. */
  eventId: string;
  /** This guest's owner tag (lib/papic-upload/owner-tag.server.ts). */
  uploadOwner: string | null;
  eventName: string;
  canKwento: boolean;
  /** The couple's mood-board colours, merged into the text swatches. */
  themeColors?: string[];
  /** The guest's own photos page (/papic/me/[token]) — the way back. */
  myPhotosHref: string;
}) {
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [style, setStyle] = useState<PapicStyle>('ORIG');
  const [overlays, setOverlays] = useState<Overlay[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [textDraft, setTextDraft] = useState('');
  const [textColor, setTextColor] = useState<string>('#ffffff');
  const [textPill, setTextPill] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  // The one refusal the guest can fix themselves, on another page — so the
  // message carries the door to it rather than naming a page and stopping.
  const [termsRequired, setTermsRequired] = useState(false);
  const [done, setDone] = useState(false);
  /** The guest cameras are closed: nothing more can be sent from here. */
  const [shut, setShut] = useState(false);
  /** The decorated photo was not taken: it is theirs to keep on the phone. */
  const [offerPhone, setOfferPhone] = useState(false);
  const pickRef = useRef(0);
  const [history, setHistory] = useState<Overlay[][]>([]); // undo stack (add/delete)

  // Slice 2 — the Kwento CAPTION on the decorated photo (words + decoration).
  const [savedCaptureId, setSavedCaptureId] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [captionConsent, setCaptionConsent] = useState(false);
  const [captionSaving, setCaptionSaving] = useState(false);
  const [captionDone, setCaptionDone] = useState(false);
  const [captionStatus, setCaptionStatus] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgElRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<Drag | null>(null);
  // The decorated photo waiting on the uploader (its shutter id).
  const pendingIdRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    };
  }, [photoUrl]);

  const onPickPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhotoUrl(URL.createObjectURL(file));
    setOverlays([]);
    setActiveId(null);
    setDone(false);
    setStatus(null);
    setOfferPhone(false);
    // Asked before they start: a page left open since the day must not let anyone work on a photo it cannot send.
    const pick = ++pickRef.current;
    void cameraTakesShotsNow().then((takes) => {
      if (takes !== false || pick !== pickRef.current) return;
      setShut(true);
      setPhotoUrl(null);
    });
  };

  // Undo stack — snapshots the overlays before each add/delete (drags are easy
  // to redo by hand; this covers the "oops, wrong sticker / deleted it" case).
  const pushHistory = () => setHistory((h) => [...h.slice(-29), overlays]);
  const undo = () => {
    if (history.length === 0) return;
    setOverlays(history[history.length - 1]!);
    setHistory((h) => h.slice(0, -1));
    setActiveId(null);
  };

  const addSticker = (emoji: string) => {
    pushHistory();
    const id = nextId();
    setOverlays((o) => [
      ...o,
      { id, kind: 'sticker', content: emoji, x: 0.5, y: 0.5, size: 0.18, rotation: 0, color: '#000' },
    ]);
    setActiveId(id);
  };

  const addText = () => {
    const t = textDraft.trim();
    if (!t) return;
    pushHistory();
    const id = nextId();
    setOverlays((o) => [
      ...o,
      { id, kind: 'text', content: t, x: 0.5, y: 0.5, size: 0.09, rotation: 0, color: textColor, pill: textPill },
    ]);
    setActiveId(id);
    setTextDraft('');
  };

  const removeActive = () => {
    pushHistory();
    setOverlays((o) => o.filter((x) => x.id !== activeId));
  };

  /** ⌨ The corner knob's keyboard path (a pointer drags it): ↑/↓ grow and shrink, ←/→ turn, by one step a press. */
  const onHandleKey = (e: React.KeyboardEvent, id: string) => {
    const step: Record<string, { size?: number; rotation?: number }> = {
      ArrowUp: { size: 1.1 },
      ArrowDown: { size: 1 / 1.1 },
      ArrowLeft: { rotation: -15 },
      ArrowRight: { rotation: 15 },
    };
    const s = step[e.key];
    if (!s) return;
    e.preventDefault();
    e.stopPropagation();
    pushHistory();
    setOverlays((o) =>
      o.map((ov) =>
        ov.id === id
          ? {
              ...ov,
              size: s.size ? Math.min(MAX_SIZE, Math.max(MIN_SIZE, ov.size * s.size)) : ov.size,
              rotation: ov.rotation + (s.rotation ?? 0),
            }
          : ov,
      ),
    );
  };

  // BODY drag → move (fraction-based). stopPropagation so tapping an overlay
  // doesn't bubble to the stage's deselect handler.
  const onBodyDown = (e: React.PointerEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    const stage = stageRef.current?.getBoundingClientRect();
    const ov = overlays.find((o) => o.id === id);
    if (!stage || !ov) return;
    setActiveId(id);
    dragRef.current = {
      id,
      mode: 'move',
      dx: (e.clientX - stage.left) / stage.width - ov.x,
      dy: (e.clientY - stage.top) / stage.height - ov.y,
    };
    (e.target as Element).setPointerCapture?.(e.pointerId);
  };

  // CORNER handle → resize + rotate around the overlay's center.
  const onHandleDown = (e: React.PointerEvent, ov: Overlay) => {
    e.preventDefault();
    e.stopPropagation();
    const stage = stageRef.current?.getBoundingClientRect();
    if (!stage) return;
    setActiveId(ov.id);
    const cx = stage.left + ov.x * stage.width;
    const cy = stage.top + ov.y * stage.height;
    dragRef.current = {
      id: ov.id,
      mode: 'transform',
      cx,
      cy,
      startDist: Math.hypot(e.clientX - cx, e.clientY - cy) || 1,
      startAngle: Math.atan2(e.clientY - cy, e.clientX - cx),
      startSize: ov.size,
      startRot: ov.rotation,
    };
    (e.target as Element).setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    const stage = stageRef.current?.getBoundingClientRect();
    if (!d || !stage) return;
    if (d.mode === 'move') {
      const x = Math.min(1, Math.max(0, (e.clientX - stage.left) / stage.width - d.dx));
      const y = Math.min(1, Math.max(0, (e.clientY - stage.top) / stage.height - d.dy));
      setOverlays((o) => o.map((ov) => (ov.id === d.id ? { ...ov, x, y } : ov)));
    } else {
      const dist = Math.hypot(e.clientX - d.cx, e.clientY - d.cy);
      const angle = Math.atan2(e.clientY - d.cy, e.clientX - d.cx);
      const size = Math.min(MAX_SIZE, Math.max(MIN_SIZE, (d.startSize * dist) / d.startDist));
      const rotation = d.startRot + ((angle - d.startAngle) * 180) / Math.PI;
      setOverlays((o) => o.map((ov) => (ov.id === d.id ? { ...ov, size, rotation } : ov)));
    }
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  /** The photo with its filter, stickers and words, as one JPEG. */
  const compose = useCallback(async (): Promise<Blob> => {
    const img = imgElRef.current;
    if (!img || !img.naturalWidth) throw new Error('no_photo');
    const scale = Math.min(1, MAX_EXPORT_PX / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * scale);
    const h = Math.round(img.naturalHeight * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no_ctx');

    ctx.filter = cssPreviewFilter(style);
    ctx.drawImage(img, 0, 0, w, h);
    ctx.filter = 'none';

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const ov of overlays) {
      const px = ov.x * w;
      const py = ov.y * h;
      const fontPx = ov.size * w;
      ctx.save();
      ctx.translate(px, py);
      if (ov.rotation) ctx.rotate((ov.rotation * Math.PI) / 180);
      if (ov.kind === 'text') {
        ctx.font = `700 ${fontPx}px ui-sans-serif, system-ui, sans-serif`;
        if (ov.pill) {
          const tw = ctx.measureText(ov.content).width;
          const rw = tw + fontPx * 0.72;
          const rh = fontPx + fontPx * 0.4;
          ctx.fillStyle = 'rgba(31,26,23,0.55)';
          ctx.beginPath();
          if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(-rw / 2, -rh / 2, rw, rh, rh * 0.5);
          } else {
            ctx.rect(-rw / 2, -rh / 2, rw, rh);
          }
          ctx.fill();
          ctx.fillStyle = ov.color;
          ctx.fillText(ov.content, 0, 0);
        } else {
          ctx.fillStyle = ov.color;
          ctx.strokeStyle = 'rgba(0,0,0,0.35)';
          ctx.lineWidth = Math.max(1, fontPx * 0.06);
          ctx.strokeText(ov.content, 0, 0);
          ctx.fillText(ov.content, 0, 0);
        }
      } else {
        ctx.font = `${fontPx}px sans-serif`;
        ctx.fillText(ov.content, 0, 0);
      }
      ctx.restore();
    }

    const blob: Blob | null = await new Promise((res) =>
      canvas.toBlob((b) => res(b), 'image/jpeg', 0.9),
    );
    if (!blob) throw new Error('export_failed');
    return blob;
  }, [overlays, style]);

  const save = useCallback(async () => {
    if (!imgElRef.current?.naturalWidth) return;
    setSaving(true);
    setStatus(null);
    setTermsRequired(false);
    setOfferPhone(false);
    try {
      // Asked again before it is sent. Closed: nothing is queued, and the guest keeps their work.
      if ((await cameraTakesShotsNow()) === false) {
        setShut(true);
        setOfferPhone(true);
        setStatus(`${CLOSED_WORDS} You can keep this one on your phone.`);
        return;
      }
      const blob = await compose();
      // Saved on this phone FIRST, then sent by the page's one uploader; the
      // answer arrives as an uploader event (below), keyed by this shot's id.
      const id = newClientCaptureId();
      pendingIdRef.current = id;
      await saveShot({ id, lane: 'guest', eventId, media: 'photo', capturedAtMs: Date.now(), primary: blob, ownerTag: uploadOwner });
      setStatus('Saved on your phone — sending…');
    } catch {
      setStatus('Couldn’t save — please try again.');
    } finally {
      setSaving(false);
    }
  }, [compose, eventId, uploadOwner]);

  const keepOnPhone = useCallback(async () => {
    setSaving(true);
    try {
      const blob = await compose();
      const r = await saveFileToDevice(new File([blob], 'decorated-photo.jpg', { type: 'image/jpeg' }));
      if (r === 'dismissed') return;
      setStatus(r === 'expired' ? 'Your photo is ready. Tap once more to save it.' : r === 'failed' ? 'Couldn’t save it to your phone. Please try again.' : 'Saved to your phone.');
    } catch {
      setStatus('Couldn’t save it to your phone. Please try again.');
    } finally {
      setSaving(false);
    }
  }, [compose]);

  useEffect(
    () => papicUploader().register({ lane: 'guest', eventId, ownerTag: uploadOwner }),
    [eventId, uploadOwner],
  );

  // The uploader's answer for the decorated photo just saved.
  useEffect(() => {
    return papicUploader().on((e) => {
      if (e.shot.id !== pendingIdRef.current) return;
      if (e.type === 'recorded') {
        // Recorded = the thumbnail landed; the caption can anchor on it now.
        setSavedCaptureId(typeof e.body.captureId === 'string' ? e.body.captureId : null);
        setStatus('Saved on your phone — sending…');
      } else if (e.type === 'settled' && e.phase === 'display') {
        // Only once the DISPLAY copy is on the row is it in the hosts' Memories
        // (after the safety screen) — not at the thumbnail (review 2026-10-23).
        setDone(true);
        setStatus('Saved to the hosts’ Memories ✨');
      } else if (e.type === 'credits') {
        setOfferPhone(true);
        setStatus('This event’s photos have run out — this one waits on your phone until the hosts add more.');
      } else if (e.type === 'kept') {
        // Nothing about their photo is wrong — and it stays on the phone.
        if (e.code !== 'terms_required') setOfferPhone(true);
        if (e.code === 'terms_required') {
          setStatus('Please accept the photo terms on the camera page first — this photo waits on your phone.');
          setTermsRequired(true);
        } else {
          if (e.code === 'guest_capture_closed') setShut(true);
          setStatus(e.code === 'guest_capture_closed' ? `${CLOSED_WORDS} You can keep this one on your phone.` : e.code === 'event_put_away' ? EVENT_PUT_AWAY_CAPTURE_COPY : 'Not sent yet — this photo stays on your phone.');
        }
      } else if (e.type === 'refused') {
        setOfferPhone(true);
        setStatus('The event didn’t take that photo. You can keep it on your phone.');
      }
    });
  }, []);

  // Slice 2 — anchor a Kwento caption on the just-saved decorated photo. Uses
  // the shipped /api/papic/kwento contract (story voice, ≤280, explicit consent).
  const saveCaption = useCallback(async () => {
    const text = caption.trim();
    if (!savedCaptureId || text.length < 1) return;
    setCaptionSaving(true);
    setCaptionStatus(null);
    try {
      const resp = await fetch('/api/papic/kwento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          captureId: savedCaptureId,
          body: text,
          consent: captionConsent,
          voiceDepth: 'story',
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (resp.ok && data.ok) {
        setCaptionDone(true);
        setCaptionStatus('Your caption was added ✨');
      } else if (data.error === 'consent_required') {
        setCaptionStatus('Please tick the box to share your caption.');
      } else if (data.error === 'keep_it_sweet') {
        setCaptionStatus('Let’s keep it kind — try rephrasing.');
      } else if (data.error === 'limit_reached') {
        setCaptionStatus('You’ve reached the caption limit for this event.');
      } else {
        setCaptionStatus('Couldn’t add the caption — please try again.');
      }
    } catch {
      setCaptionStatus('Couldn’t add the caption — please try again.');
    } finally {
      setCaptionSaving(false);
    }
  }, [caption, savedCaptureId, captionConsent]);

  return (
    <main className="min-h-screen bg-cream px-4 py-8 text-ink">
      <div className="mx-auto w-full max-w-md">
        {/* ⤴ A4-55: risen over My photos (`app/papic/@rise/(.)decorate`), the head carries the title and ✕ is the way back,
            so this link and the heading step aside there (`data-rise-hide`); a hard load keeps both. */}
        <Link
          href={myPhotosHref}
          data-rise-hide=""
          className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-ink/70 hover:text-ink"
        >
          <ArrowLeft aria-hidden className="h-4 w-4" strokeWidth={1.75} />
          Back to my photos
        </Link>
        <h1 data-rise-hide="" className="text-xl font-semibold tracking-tight">Decorate a photo</h1>
        <p className="mt-1 text-sm text-ink/60">
          Add stickers, text, and a filter, then save it to {personInEventName(eventName) ?? eventName}&rsquo;s Memories.
        </p>

        {!photoUrl && shut ? (
          <p role="status" data-decorate-closed="" className="mt-6 text-base text-ink/80">
            {CLOSED_WORDS}
          </p>
        ) : !photoUrl ? (
          <label className="mt-6 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-ink/20 bg-surface px-6 py-16 text-center hover:border-terracotta/50">
            <ImagePlus aria-hidden className="h-8 w-8 text-terracotta" strokeWidth={1.75} />
            <span className="text-sm font-medium text-ink/80">Choose a photo</span>
            <input type="file" accept="image/*" className="hidden" onChange={onPickPhoto} />
          </label>
        ) : (
          <>
            <style>{`@keyframes kdpop{0%{transform:scale(1)}42%{transform:scale(1.22)}100%{transform:scale(1)}}`}</style>
            <div
              ref={stageRef}
              className="relative mt-5 touch-none select-none overflow-hidden rounded-2xl bg-ink/5 shadow-sm"
              style={{ containerType: 'inline-size' }}
              onPointerDown={() => setActiveId(null)}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- local object URL, not remote */}
              <img
                ref={imgElRef}
                src={photoUrl}
                alt=""
                className="block max-h-[60vh] w-full object-contain"
                style={{ filter: cssPreviewFilter(style) }}
                draggable={false}
              />
              {overlays.map((ov) => {
                const isActive = ov.id === activeId;
                return (
                  <div
                    key={ov.id}
                    onPointerDown={(e) => onBodyDown(e, ov.id)}
                    className="absolute cursor-move leading-none"
                    style={{
                      left: `${ov.x * 100}%`,
                      top: `${ov.y * 100}%`,
                      transform: `translate(-50%, -50%) rotate(${ov.rotation}deg)`,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {/* Selection is a shape-tracing GLOW + a POP — no square outline.
                        cqw sizes the glyph off the stage width (matches the export). */}
                    <span
                      style={{
                        display: 'inline-block',
                        fontSize: `${ov.size * 100}cqw`,
                        color: ov.color,
                        fontWeight: ov.kind === 'text' ? 700 : 400,
                        textShadow:
                          ov.kind === 'text' && !ov.pill ? '0 1px 2px rgba(0,0,0,0.35)' : undefined,
                        background:
                          ov.kind === 'text' && ov.pill ? 'rgba(31,26,23,0.55)' : undefined,
                        padding: ov.kind === 'text' && ov.pill ? '0.2em 0.36em' : undefined,
                        borderRadius: ov.kind === 'text' && ov.pill ? '999px' : undefined,
                        filter: isActive
                          ? 'drop-shadow(0 0 5px rgba(216,90,48,0.95)) drop-shadow(0 0 12px rgba(216,90,48,0.55))'
                          : undefined,
                        animation: isActive ? 'kdpop 0.3s ease' : undefined,
                      }}
                    >
                      {ov.content}
                    </span>
                    {isActive ? (
                      <>
                        {/* ⌨ Real buttons (buttons audit 27 Nov): a pointer drags the knob; a keyboard turns and
                            sizes it with the arrows, and Enter or Space on ✕ deletes. Each presses at 46 (`sn-hit-2d`)
                            without changing its drawing. */}
                        <button
                          type="button"
                          onPointerDown={(e) => onHandleDown(e, ov)}
                          onKeyDown={(e) => onHandleKey(e, ov.id)}
                          aria-label="Resize and rotate"
                          title="Drag, or use the arrow keys, to resize and rotate"
                          className="sn-hit-2d absolute -bottom-3 -right-3 flex h-6 min-h-0 w-6 cursor-nwse-resize items-center justify-center rounded-full bg-terracotta-700 p-0 text-cream shadow"
                        >
                          <RotateCw aria-hidden className="h-3.5 w-3.5" strokeWidth={2.25} />
                        </button>
                        <button
                          type="button"
                          onPointerDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            removeActive();
                          }}
                          aria-label="Delete"
                          className="sn-hit-2d absolute -left-3 -top-3 flex h-5 min-h-0 w-5 cursor-pointer items-center justify-center rounded-full bg-ink p-0 text-cream shadow"
                        >
                          <X aria-hidden className="h-3 w-3" strokeWidth={2.5} />
                        </button>
                      </>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {/* Filter — the 5 shipped Papic looks, as ONE dropdown (owner rule
                2026-09-28: a choice of several is a dropdown, never a pill row). */}
            <div className="mt-4 flex items-center gap-2">
              <span className="text-xs font-medium uppercase tracking-wide text-ink/50">Filter</span>
              <PickMenu
                label="Photo filter"
                value={style}
                dataAttr="data-decorate-filter"
                options={PAPIC_STYLES.map((s) => ({ key: s.id, label: s.label }))}
                onPick={(key) => setStyle(key as PapicStyle)}
                className="border border-ink/15"
              />
            </div>

            {/* Sticker palette. */}
            <div className="mt-3">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-ink/50">
                  <Smile aria-hidden className="h-3.5 w-3.5" strokeWidth={2} /> Stickers
                </p>
                <ActionButton tone="neutral" quiet icon={Undo2} label="Undo" onClick={undo} disabled={history.length === 0} />
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {STICKERS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => addSticker(emoji)}
                    className="rounded-md px-2 py-1 text-xl hover:bg-ink/5"
                    aria-label={`Add ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            {/* Text tool. The colour swatches used to sit on this same row, and
                with five fixed colours plus the event's own they ran past a 375
                phone. They are one dropdown on the row beneath now. */}
            <div className="mt-3 flex items-center gap-2">
              <Type aria-hidden className="h-4 w-4 flex-none text-ink/50" strokeWidth={2} />
              <input
                value={textDraft}
                onChange={(e) => setTextDraft(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addText()}
                maxLength={60}
                placeholder="Add a caption…"
                className="min-w-0 flex-1 rounded-md border border-ink/15 bg-surface px-2.5 py-1.5 text-sm"
              />
              <ActionButton tone="neutral" icon={Plus} label="Add" onClick={addText} className="flex-none" />
            </div>
            <div className="mt-2 flex items-center gap-2 pl-6">
              <span
                aria-hidden
                className="h-5 w-5 flex-none rounded-full border border-ink/20"
                style={{ backgroundColor: textColor }}
              />
              <PickMenu
                label="Caption colour"
                value={textColor}
                dataAttr="data-decorate-colour"
                options={Array.from(new Set([...TEXT_COLORS, ...themeColors])).map((c, i) => ({
                  key: c,
                  label: TEXT_COLOR_NAMES[c] ?? `Event colour ${i - TEXT_COLORS.length + 1}`,
                  thumb: swatchThumb(c),
                }))}
                onPick={(c) => setTextColor(c)}
                className="border border-ink/15"
              />
              <ActionButton
                tone="neutral"
                icon={RectangleHorizontal}
                label="Pill"
                onClick={() => setTextPill((v) => !v)}
                aria-pressed={textPill}
                filled={textPill}
                title="Solid background behind the text"
                className="flex-none"
              />
            </div>

            {/* Interaction hint — delete now lives on the overlay's × handle. */}
            <p className="mt-3 text-center text-xs text-ink/45">
              Drag to move · corner knob to resize &amp; rotate · × to delete
            </p>

            {/* No spinner: while it works the button says the step (`busy`, the house pending word). */}
            {shut ? null : (
            <ActionButton
              tone="brand"
              main
              icon={Check}
              label={done ? 'Saved' : 'Save to Memories'}
              busy={saving ? 'Saving…' : null}
              disabled={done}
              onClick={save}
              className="mt-5 w-full"
            />
            )}
            {status ? (
              <p className={`mt-2 text-center text-sm ${done ? 'text-success-600' : 'text-ink/70'}`}>
                {status}
              </p>
            ) : null}
            {offerPhone && !done ? (
              <ActionButton
                tone={shut ? 'brand' : 'neutral'}
                main
                icon={Share}
                label="Save to my phone"
                busy={saving ? 'Saving…' : null}
                onClick={() => void keepOnPhone()}
                className="mt-3 w-full"
              />
            ) : null}
            {termsRequired && !done ? (
              <Link
                href="/papic/guest"
                className="mt-2 flex min-h-11 w-full items-center justify-center rounded-md border border-ink/15 px-4 py-2.5 text-sm font-medium text-ink hover:border-ink/30"
              >
                Open the camera page
              </Link>
            ) : null}

            {/* Slice 2 — the Kwento caption on the saved decorated photo. Only
                after a successful save, and only if the event has Kwento on. */}
            {done && canKwento && savedCaptureId && !captionDone ? (
              <div className="mt-5 rounded-xl border border-ink/10 bg-surface p-4">
                <p className="text-sm font-medium text-ink">Add a caption</p>
                <p className="mt-0.5 text-xs text-ink/55">
                  Tell the host the story behind this photo.
                </p>
                <textarea
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  maxLength={280}
                  rows={3}
                  placeholder="What was happening here?"
                  className="mt-2 w-full rounded-md border border-ink/15 bg-cream px-2.5 py-2 text-sm"
                />
                <label className="mt-2 flex items-start gap-2 text-xs text-ink/65">
                  <input
                    type="checkbox"
                    checked={captionConsent}
                    onChange={(e) => setCaptionConsent(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>I&rsquo;m okay with the host sharing my caption with this photo.</span>
                </label>
                <ActionButton
                  tone="brand"
                  main
                  icon={MessageSquareText}
                  label="Add caption"
                  busy={captionSaving ? 'Adding…' : null}
                  disabled={caption.trim().length < 1}
                  onClick={saveCaption}
                  className="mt-3 w-full"
                />
                {captionStatus ? (
                  <p className="mt-2 text-center text-sm text-ink/70">{captionStatus}</p>
                ) : null}
              </div>
            ) : null}
            {captionDone ? (
              <p className="mt-3 text-center text-sm text-success-600">{captionStatus}</p>
            ) : null}
          </>
        )}
      </div>
    </main>
  );
}
