'use client';

/**
 * 📸 THE SHOT'S SCREENS OVER THE SCANNER'S CAMERA (drawings approved by the owner 27 Dec 2026):
 *   PoseStage     the booth's pose: thin corners round what the frame keeps, the poses, the shutter, the look
 *   ProofStage    the real print before it is sent, and a tap on a pose to take it again
 *   RoamingShoot  the photoman's shutter row: the last photo, the shutter, the look
 *   CableStrip · PluggedShot  a camera on the cable: its name and state, and the last photo in its frame
 * The camera's own pieces (`.pc-*`, the aperture shutter), never a second set. The live picture stays the scanner's.
 */
import { Fragment, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Check, ChevronDown, Frame, RotateCcw, RotateCw, TriangleAlert, Usb } from 'lucide-react';
import { ShutterIris, type ShutterIrisHandle } from '@/app/papic/guest/_components/shutter-iris';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { PickSheetContext } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu-place';
import { cssPreviewFilter, papicPickerStyles, papicStyleMeta } from '@/lib/papic-photo-styles';
import { CABLE_SETTINGS, cableWords } from '@/lib/camera-cable';
import { boothFrameLine } from '@/lib/booth-frames/frames';
import { formatCount } from '@/lib/format-number';
import { scanNumberLabel } from '@/lib/supplier-scan';
import { Sk } from '@/components/skeletons';
import { poseGuide, roamingKeep } from './shot-geometry';
import { SavePhoto } from './save-photo';
import { ScanSheet, serviceSheet } from './scan-sheet';
import type { ShotPhotos } from './use-shot-photos';

type Video = RefObject<HTMLVideoElement | null>;

/** The viewfinder's own size, kept as the phone turns. */
function useBox() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const seen = new ResizeObserver(read);
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return { ref, size };
}

function LookPick({ shots }: { shots: ShotPhotos }) {
  return (
    <PickSheetContext.Provider value={serviceSheet}>
      <PickMenu
        label="Look"
        value={shots.style}
        options={papicPickerStyles(shots.style).map((s) => ({ key: s.id, label: s.label }))}
        onPick={shots.setStyle}
        dataAttr="data-shot-look-pick"
        className="pc-lookpick"
        opensUp
        trigger={
          <i>
            {papicStyleMeta(shots.style).label}
            <ChevronDown aria-hidden strokeWidth={2.4} />
          </i>
        }
      />
    </PickSheetContext.Provider>
  );
}

function Shutter({ onShoot, disabled, label }: { onShoot: () => void; disabled?: boolean; label: string }) {
  const iris = useRef<ShutterIrisHandle>(null);
  return (
    <button
      type="button"
      className="pc-shutter border-4 border-cream/80"
      aria-label={label}
      disabled={disabled}
      onPointerDown={() => iris.current?.press()}
      onClick={onShoot}
      data-shot-shutter=""
    >
      <span className="pc-mono" aria-hidden>
        <ShutterIris ref={iris} />
      </span>
    </button>
  );
}

export function PoseStage({ shots, videoRef }: { shots: ShotPhotos; videoRef: Video }) {
  const { ref, size } = useBox();
  const guide = poseGuide(size, shots.frame.poseAspect);
  const many = shots.frame.poses > 1;
  const last = shots.poses.findLast((p) => p !== null) ?? null;
  // 📷 A camera on the cable takes the pose: its own viewfinder frames it, so no corners and no shutter here.
  const plugged = shots.cable.connected;
  return (
    <div ref={ref} className="pc-stage" data-shot-stage="pose">
      {size.w > 0 && !plugged ? (
        <div className="pc-guide" aria-hidden style={{ left: guide.x, top: guide.y, width: guide.w, height: guide.h }}>
          <i />
          <i />
          <i />
          <i />
        </div>
      ) : null}
      <div className="pc-shoot">
        {many ? (
          <ol className="pc-poses" aria-label={`Pose ${formatCount(shots.at + 1)} of ${formatCount(shots.frame.poses)}`}>
            {shots.poses.map((p, i) => (
              <li key={i} data-on={i === shots.at ? '' : undefined}>
                {p && i !== shots.at ? <Check aria-hidden strokeWidth={3} /> : i + 1}
              </li>
            ))}
          </ol>
        ) : null}
        <div className="pc-shrow">
          {last ? (
            <span className="pc-thumb">
              <span className="pc-pic">
                {/* eslint-disable-next-line @next/next/no-img-element -- a photo held on this phone (data URL) */}
                <img src={last} alt="The last pose" style={{ filter: cssPreviewFilter(shots.style) }} />
              </span>
            </span>
          ) : null}
          {plugged ? null : <Shutter label={many ? `Take pose ${formatCount(shots.at + 1)} of ${formatCount(shots.frame.poses)}` : 'Take the photo'} onShoot={() => void shots.pose(videoRef.current, size, guide)} />}
          <LookPick shots={shots} />
        </div>
      </div>
    </div>
  );
}

export function ProofStage({ shots }: { shots: ShotPhotos }) {
  const { frame } = shots;
  return (
    <div className="pc-stage pc-proof" data-shot-stage="review">
      <div className="pc-print" style={{ aspectRatio: `${frame.width} / ${frame.height}` }}>
        {shots.proofUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- the print drawn on this phone (blob URL)
          <img src={shots.proofUrl} alt={`The finished print, ${frame.label}`} />
        ) : shots.proofFailed ? (
          <div role="alert">
            <p>The print couldn’t be drawn. The photos are still here.</p>
            <button type="button" className="pc-glassbtn" onClick={shots.redraw}>
              <RotateCw aria-hidden strokeWidth={2} />
              Try again
            </button>
          </div>
        ) : (
          <div aria-busy="true">
            <span className="sr-only">Drawing the print…</span>
            <Sk className="block h-full w-full" />
          </div>
        )}
      </div>
      <div className="pc-redo">
        {shots.poses.map((p, i) =>
          p ? (
            <button key={i} type="button" aria-label={frame.poses > 1 ? `Take pose ${i + 1} again` : 'Take it again'} onClick={() => shots.retake(i)} data-shot-retake={i + 1}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a photo held on this phone (data URL) */}
              <img src={p} alt="" style={{ filter: cssPreviewFilter(shots.style) }} />
              <em>
                <RotateCcw aria-hidden strokeWidth={2.4} />
                {frame.poses > 1 ? i + 1 : null}
              </em>
            </button>
          ) : null,
        )}
        <p>{frame.poses > 1 ? 'Tap a pose to take it again' : 'Tap to take it again'}</p>
      </div>
    </div>
  );
}

/** The photoman's row over the picture, above the number and Next group. */
export function RoamingShoot({ shots, videoRef, open }: { shots: ShotPhotos; videoRef: Video; open: { number: number; guests: number } | null }) {
  const [sheet, setSheet] = useState(false);
  const last = shots.roll.at(-1) ?? null;
  const count = shots.roll.length;
  const snap = () => {
    const box = videoRef.current?.parentElement;
    if (!box) return;
    const vf = { w: box.clientWidth, h: box.clientHeight };
    shots.snap(videoRef.current, vf, roamingKeep(vf, shots.frame.poseAspect));
  };
  return (
    <div data-shot-stage="roaming">
      <div className="pc-shrow">
        {last ? (
          <button type="button" className="pc-thumb" aria-label={`${formatCount(count)} ${count === 1 ? 'photo' : 'photos'} in this shot. Open the last one`} aria-haspopup="dialog" onClick={() => setSheet(true)} data-shot-roll={count}>
            <span className="pc-pic">
              {/* eslint-disable-next-line @next/next/no-img-element -- the photo held on this phone (blob URL) */}
              <img src={last.url} alt="" />
            </span>
            <em className="pc-badge">{formatCount(count)}</em>
          </button>
        ) : null}
        <Shutter label="Take a photo" disabled={!open || open.guests === 0} onShoot={snap} />
        <LookPick shots={shots} />
      </div>
      <ScanSheet open={sheet && last !== null} onClose={() => setSheet(false)} title={last ? `${scanNumberLabel(last.number)} · photo ${formatCount(count)}` : ''} data="photo">
        {last ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- the photo held on this phone (blob URL) */}
            <img src={last.url} alt="The last photo, in its frame" className="mx-auto mb-4 max-h-[24vh] rounded-sm" />
            <SavePhoto photo={last.blob} number={last.number} nth={count} />
            <FrameRow shots={shots} next />
          </>
        ) : null}
      </ScanSheet>
    </div>
  );
}

/**
 * 📷 THE CAMERA ON THE CABLE (approved 27 Dec 2026, "With a plugged-in camera"): its name and one line, under the
 * service pill. Nothing is drawn until a camera is plugged in.
 */
export function CableStrip({ shots }: { shots: ShotPhotos }) {
  const words = cableWords(shots.cable.camera);
  if (!shots.ready || !words) return null;
  const Icon = words.tone === 'warn' ? TriangleAlert : Usb;
  return (
    <div className="pc-plug" data-tone={words.tone} role="status" data-shot-cable={shots.cable.camera.state}>
      <Icon aria-hidden strokeWidth={2} />
      <p>
        <b>{words.title}</b>
        <span>{words.line}</span>
      </p>
    </div>
  );
}

/** 📷 The last photo as guests get it, over the phone's picture. Tap it for the next photo's frame and look. */
export function PluggedShot({ shots }: { shots: ShotPhotos }) {
  const [sheet, setSheet] = useState(false);
  const last = shots.roll.at(-1) ?? null;
  const count = shots.roll.length;
  return (
    <div className="pc-stage pc-lastshot" data-shot-stage="plugged">
      {last ? (
        <button type="button" aria-label={`${formatCount(count)} ${count === 1 ? 'photo' : 'photos'} in this shot. Change the frame or the look`} aria-haspopup="dialog" onClick={() => setSheet(true)} data-shot-roll={count}>
          {/* eslint-disable-next-line @next/next/no-img-element -- the photo held on this phone (blob URL) */}
          <img src={last.url} alt="The last photo, in its frame" />
        </button>
      ) : (
        <button type="button" className="pc-glassbtn" aria-haspopup="dialog" onClick={() => setSheet(true)} data-shot-setup="">
          <Frame aria-hidden strokeWidth={2} />
          Frame and look
        </button>
      )}
      <ScanSheet open={sheet} onClose={() => setSheet(false)} title="Frame and look" line="For the next photos" data="photo">
        <FrameRow shots={shots} />
        <div className="mt-3 flex items-center gap-3 border-t border-[color:var(--m-line)] pt-3">
          <span className="min-w-0 flex-1 text-sm font-medium text-ink">Look</span>
          <PickSheetContext.Provider value={serviceSheet}>
            <PickMenu label="Look" value={shots.style} options={papicPickerStyles(shots.style).map((s) => ({ key: s.id, label: s.label }))} onPick={shots.setStyle} dataAttr="data-shot-look-pick" />
          </PickSheetContext.Provider>
        </div>
      </ScanSheet>
    </div>
  );
}

/** 📷 In the scanner's ⓘ: how to plug a camera in. Only where this phone's app can read one. */
export function CableAbout({ shots }: { shots: ShotPhotos }) {
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);
  if (!shots.ready || !shots.cable.can) return null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(await shots.cable.report());
      setCopied('yes');
    } catch {
      setCopied('no');
    }
  };
  return (
    <section data-shot-cable-about="">
      <h4 className="mb-2 mt-4 text-sn-lg font-bold text-ink">Plug in your camera</h4>
      <p className="text-sn-base leading-relaxed text-ink-soft">
        Use a USB-C cable that carries data, then shoot with the camera. Each photo arrives here in its frame. Your card keeps the originals.
      </p>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sn-base">
        {CABLE_SETTINGS.map((s) => (
          <Fragment key={s.brand}>
            <dt className="font-semibold text-ink">{s.brand}</dt>
            <dd className="text-ink-soft">{s.setting}</dd>
          </Fragment>
        ))}
      </dl>
      <button type="button" className="mt-2 min-h-11 text-sn-base font-semibold text-ink underline underline-offset-4" onClick={() => void copy()} data-shot-cable-report="">
        Copy camera report
      </button>
      {copied ? (
        <p role="status" className="text-sn-sm text-ink-soft">
          {copied === 'yes' ? 'Copied. Paste it in a message to us.' : 'Couldn’t copy it. Try again.'}
        </p>
      ) : null}
    </section>
  );
}

/** "Frame · Strip · 3 poses — Black tie strip ▾": the frame decides the poses, so nobody chooses mid-line. */
export function FrameRow({ shots, next = false }: { shots: ShotPhotos; next?: boolean }) {
  return (
    <div className="mt-4 flex items-center gap-3 border-t border-[color:var(--m-line)] pt-3" data-shot-frame={shots.frame.key}>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-ink">{next ? 'Frame for the next photos' : 'Frame'}</span>
        <span className="block text-sn-sm text-ink-soft">{boothFrameLine(shots.frame)}</span>
      </span>
      <PickSheetContext.Provider value={serviceSheet}>
        <PickMenu label="Frame" value={shots.frame.key} options={shots.frames.map((f) => ({ key: f.key, label: f.label, trail: { text: boothFrameLine(f), tone: 'muted' } }))} onPick={shots.setFrame} dataAttr="data-shot-frame-pick" />
      </PickSheetContext.Provider>
    </div>
  );
}

/** The shop's credits, under the count: plain, then running low, then none (`shotCreditsLine`). */
export function CreditsLine({ photos, className }: { photos: ShotPhotos; className: string }) {
  const { tone, words } = photos.credits;
  return (
    <p className={`flex items-center gap-1.5 ${className}`} data-shot-credits={tone} role={tone === 'plain' ? undefined : 'status'}>
      {tone === 'plain' ? null : <TriangleAlert aria-hidden className="h-4 w-4 shrink-0" strokeWidth={2} />}
      {words}
    </p>
  );
}
