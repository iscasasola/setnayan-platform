'use client';

/**
 * 👣 TRACE MY FOOT FROM A PHOTO — the Size step's photo way to a foot's length and width (owner, 22 Dec 2026: *"keep
 * building the next versions of the makers"*; lib/shoe-trace.ts does the reading).
 *
 *   · The client stands one foot on a sheet of A4 paper and takes a photo from above. The phone finds the paper's
 *     corners and the foot, and shows both with handles: anything found wrong is dragged right (or placed from
 *     scratch when nothing was found).
 *   · The photo never leaves the phone. It is read here and let go when this closes; only the two numbers go with the
 *     design, marked "traced", an estimate the shoemaker confirms at the fitting.
 *   · Numbers that cannot be a foot are refused, never sent.
 */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Camera, Check, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import {
  A4_MM,
  TRACE_PX_PER_MM,
  defaultFootPoints,
  defaultPaperCorners,
  findFoot,
  findPaper,
  footFromPoints,
  footIsPlausible,
  greyFromRgba,
  rectify,
  type FootPoints,
  type Grey,
  type Pt,
} from '@/lib/shoe-trace';
import type { ShoeSide } from '@/lib/shoe-fit';
import base from '../cake-maker/cake-designer.module.css';

/** The photo is read at most this many pixels on its long side (fast on a phone; the paper is still 2 px per mm). */
const READ_PX = 1000;

type Stage =
  | { at: 'pick' }
  | { at: 'reading' }
  | { at: 'corners'; grey: Grey; url: string; corners: Pt[]; found: boolean }
  | { at: 'foot'; paperUrl: string; points: FootPoints; found: boolean; back: { grey: Grey; url: string; corners: Pt[] } }
  | { at: 'failed' };

/** One draggable set of points over a picture: handles big enough for a thumb (44 px), drawn in the picture's pixels. */
function Handles<K extends string>({ w, h, url, points, onMove, lines, label }: { w: number; h: number; url: string; points: Record<K, Pt>; onMove: (k: K, p: Pt) => void; lines: [K, K][]; label: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<K | null>(null);
  const [px, setPx] = useState(1);
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const fit = () => setPx(w / Math.max(1, el.getBoundingClientRect().width));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [w]);
  const at = (e: ReactPointerEvent): Pt | null => {
    const el = svg.current;
    const m = el?.getScreenCTM();
    if (!el || !m) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return [Math.max(0, Math.min(w, p.x)), Math.max(0, Math.min(h, p.y))];
  };
  const keys = Object.keys(points) as K[];
  return (
    <svg
      ref={svg}
      viewBox={`0 0 ${w} ${h}`}
      className="block w-full touch-none select-none rounded-lg text-terracotta"
      role="group"
      aria-label={label}
      onPointerMove={(e) => {
        if (drag === null) return;
        const p = at(e);
        if (p) onMove(drag, p);
      }}
      onPointerUp={() => setDrag(null)}
      onPointerCancel={() => setDrag(null)}
    >
      <image href={url} x={0} y={0} width={w} height={h} preserveAspectRatio="none" />
      {lines.map(([a, b]) => (
        <line key={`${a}-${b}`} x1={points[a][0]} y1={points[a][1]} x2={points[b][0]} y2={points[b][1]} stroke="currentColor" strokeWidth={2 * px} />
      ))}
      {keys.map((k) => (
        <g key={k}>
          <circle cx={points[k][0]} cy={points[k][1]} r={6 * px} fill="currentColor" stroke="white" strokeWidth={2 * px} />
          <circle
            cx={points[k][0]}
            cy={points[k][1]}
            r={22 * px}
            fill="transparent"
            style={{ cursor: 'grab' }}
            data-shoe-trace-handle={k}
            onPointerDown={(e) => {
              (e.currentTarget.ownerSVGElement ?? e.currentTarget).setPointerCapture?.(e.pointerId);
              setDrag(k);
            }}
          />
        </g>
      ))}
    </svg>
  );
}

const PAPER_W = A4_MM.w * TRACE_PX_PER_MM;
const PAPER_H = A4_MM.h * TRACE_PX_PER_MM;

/** The straightened paper as a picture (grey), for the foot's handles. */
function paperPicture(g: Grey): string {
  const c = document.createElement('canvas');
  c.width = g.w;
  c.height = g.h;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(g.w, g.h);
  for (let i = 0; i < g.px.length; i++) {
    const v = g.px[i]!;
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

export function ShoeTrace({ side, sideLabel, onUse, onClose }: { side: ShoeSide; sideLabel: string; onUse: (side: ShoeSide, n: { lengthCm: number; widthCm: number }) => void; onClose: () => void }) {
  const [stage, setStage] = useState<Stage>({ at: 'pick' });
  const file = useRef<HTMLInputElement>(null);
  // the photo's picture is let go when it is replaced or this closes: nothing of it is kept
  const url = stage.at === 'corners' ? stage.url : stage.at === 'foot' ? stage.back.url : null;
  useEffect(() => (url ? () => URL.revokeObjectURL(url) : undefined), [url]);

  const read = async (f: File) => {
    setStage({ at: 'reading' });
    try {
      const bmp = await createImageBitmap(f);
      const k = Math.min(1, READ_PX / Math.max(bmp.width, bmp.height));
      const w = Math.max(1, Math.round(bmp.width * k));
      const h = Math.max(1, Math.round(bmp.height * k));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('no 2d');
      ctx.drawImage(bmp, 0, 0, w, h);
      bmp.close();
      const grey = greyFromRgba(ctx.getImageData(0, 0, w, h).data, w, h);
      const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', 0.85));
      if (!blob) throw new Error('no picture');
      const corners = findPaper(grey);
      setStage({ at: 'corners', grey, url: URL.createObjectURL(blob), corners: corners ?? defaultPaperCorners(w, h), found: !!corners });
    } catch {
      setStage({ at: 'failed' });
    }
  };

  const readFoot = (s: Extract<Stage, { at: 'corners' }>) => {
    try {
      const paper = rectify(s.grey, s.corners);
      const foot = findFoot(paper);
      const points: FootPoints = foot ? { heel: foot.heel, toe: foot.toe, inner: foot.inner, outer: foot.outer } : defaultFootPoints();
      setStage({ at: 'foot', paperUrl: paperPicture(paper), points, found: !!foot, back: { grey: s.grey, url: s.url, corners: s.corners } });
    } catch {
      setStage({ ...s, found: false });
    }
  };

  const n = stage.at === 'foot' ? footFromPoints(stage.points) : null;
  const plausible = n ? footIsPlausible(n) : false;
  return (
    <div className="sn-frame space-y-3 p-3" data-shoe-trace={side}>
      <div className="flex items-center justify-between gap-2">
        <p className={base.sub}>Trace your {sideLabel.toLowerCase()} foot from a photo</p>
        <ActionButton tone="neutral" icon={X} label="Close" onClick={onClose} data-shoe-trace-close="" />
      </div>
      <p className={base.note} data-shoe-trace-private="">
        Your photo stays on this phone. Only the length and width go with your design, marked as an estimate (est.). The shoemaker measures at the fitting.
      </p>
      {stage.at === 'pick' || stage.at === 'failed' ? (
        <>
          <ol className="list-decimal space-y-1 pl-5 text-sn-base text-ink/80" data-shoe-trace-how="">
            <li>Put a sheet of A4 paper on a dark floor.</li>
            <li>Stand on it with your {sideLabel.toLowerCase()} foot, in the socks you will wear, the heel near one short edge.</li>
            <li>Take the photo from straight above, with all four corners of the paper in it.</li>
          </ol>
          {stage.at === 'failed' ? (
            <p className={base.warn} role="alert">
              That photo couldn’t be read. Try another one, or type your numbers.
            </p>
          ) : null}
          <input
            ref={file}
            tabIndex={-1}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            data-shoe-trace-file=""
            onChange={(e) => {
              const f = e.currentTarget.files?.[0];
              e.currentTarget.value = '';
              if (f) void read(f);
            }}
          />
          <ActionButton tone="brand" main icon={Camera} label="Take or pick the photo" onClick={() => file.current?.click()} data-shoe-trace-photo="" />
        </>
      ) : null}
      {stage.at === 'reading' ? <p className={base.note}>Reading your photo…</p> : null}
      {stage.at === 'corners' ? (
        <>
          <p className={base.note} data-shoe-trace-corners={stage.found ? 'found' : 'place'}>
            {stage.found ? 'Found the paper. Drag a corner if it is off.' : 'Couldn’t find the paper. Drag the four points onto its corners.'}
          </p>
          <Handles
            w={stage.grey.w}
            h={stage.grey.h}
            url={stage.url}
            label="The paper's corners"
            points={{ a: stage.corners[0]!, b: stage.corners[1]!, c: stage.corners[2]!, d: stage.corners[3]! }}
            lines={[
              ['a', 'b'],
              ['b', 'c'],
              ['c', 'd'],
              ['d', 'a'],
            ]}
            onMove={(k, p) => setStage((s) => (s.at === 'corners' ? { ...s, corners: s.corners.map((c, i) => (i === 'abcd'.indexOf(k) ? p : c)) } : s))}
          />
          <div className={base.pills}>
            <ActionButton tone="brand" main icon={Check} label="Read my foot" onClick={() => readFoot(stage)} data-shoe-trace-read="" />
            <ActionButton tone="neutral" icon={Camera} label="Another photo" onClick={() => setStage({ at: 'pick' })} />
          </div>
        </>
      ) : null}
      {stage.at === 'foot' && n ? (
        <>
          <p className={base.note} data-shoe-trace-foot={stage.found ? 'found' : 'place'}>
            {stage.found ? 'Found your foot. Drag a point if it is off: heel, longest toe, and the two widest points at the ball.' : 'Couldn’t find your foot. Drag the points to your heel, your longest toe and the two widest points at the ball.'}
          </p>
          <div className="mx-auto max-w-xs">
            <Handles
              w={PAPER_W}
              h={PAPER_H}
              url={stage.paperUrl}
              label="Your foot's points"
              points={stage.points}
              lines={[
                ['heel', 'toe'],
                ['inner', 'outer'],
              ]}
              onMove={(k, p) => setStage((s) => (s.at === 'foot' ? { ...s, points: { ...s.points, [k]: p } } : s))}
            />
          </div>
          <p className="text-sn-base text-ink" data-shoe-trace-numbers="">
            Length <b>{n.lengthCm.toFixed(1)} cm</b> · Width <b>{n.widthCm.toFixed(1)} cm</b> (est.)
          </p>
          {!plausible ? (
            <p className={base.warn} role="alert" data-shoe-trace-implausible="">
              These numbers can’t be a foot. Move the points, or type your numbers.
            </p>
          ) : null}
          <div className={base.pills}>
            <ActionButton tone="brand" main icon={Check} label="Use these numbers" disabled={!plausible} onClick={() => plausible && onUse(side, n)} data-shoe-trace-use="" />
            <ActionButton tone="neutral" icon={Camera} label="Back to the corners" onClick={() => setStage({ at: 'corners', ...stage.back, found: true })} />
          </div>
        </>
      ) : null}
    </div>
  );
}
