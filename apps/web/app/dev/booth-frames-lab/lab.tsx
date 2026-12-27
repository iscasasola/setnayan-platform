'use client';

import { useEffect, useState } from 'react';
import { applyPapicStyle, type PapicStyle } from '@/lib/papic-photo-styles';
import { BOOTH_FRAMES, isBoothFrameKey } from '@/lib/booth-frames/frames';
import { composeBoothPrint, withoutCineBars, type ShotLook } from '@/lib/booth-frames/compose';

/** The approved drawing's sample mark, in the event's own ink; its letters are drawn with a system serif here. */
const MARK =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" fill="none" stroke="rgb(154,123,67)"><circle cx="100" cy="100" r="94" stroke-width="2.4"/><circle cx="100" cy="100" r="87" stroke-width="1"/><path d="M100 48V152" stroke-width="1.6"/><g fill="rgb(154,123,67)" stroke="none" font-family="Georgia" text-anchor="middle"><text x="57" y="122" font-size="60">M</text><text x="138" y="122" font-size="60">J</text></g></svg>';
const LOGO = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480" viewBox="0 0 48 48" fill="none" stroke="rgb(92,83,68)" stroke-width="2.4"><circle cx="24" cy="24" r="21"/><path d="M24 3 33 19M45 24H27M35.5 42 27 26M12.5 42 21 29M3 24h18M12.5 6 21 22"/></svg>',
)}`;

const APPROVED: ShotLook = {
  names: 'Maria & Jose',
  dateLabel: '12 December 2026',
  shopName: 'Lens & Light',
  shopLogoUrl: LOGO,
  shopUrl: 'https://www.setnayan.com/lenslight',
  storyUrl: 'https://www.setnayan.com/maria-jose',
  monogramSvg: MARK,
};
const LOOKS: Record<string, ShotLook> = {
  approved: APPROVED,
  long: {
    ...APPROVED,
    names: 'Maria Consolacion Dela Rosa & Jose Emmanuel Villanueva-Santos',
    dateLabel: '27–29 September 2026',
    shopName: 'Juan Dela Cruz Photography, Films and Photo Booth Rentals',
    shopUrl: 'https://www.setnayan.com/juan-dela-cruz-photography-films',
    storyUrl: 'https://www.setnayan.com/maria-consolacion-and-jose-emmanuel-2026?from=booth&n=0107',
  },
  bare: { ...APPROVED, shopLogoUrl: null, storyUrl: null, monogramSvg: null },
  part: { ...APPROVED, shopLogoUrl: '/booth-frames/not-there.png' },
  cine: APPROVED,
  // A logo on another host that sends no CORS header: left out, and the print can still be read back.
  foreign: { ...APPROVED, shopLogoUrl: 'http://127.0.0.1:3492/logo.jpg' },
};
const PHOTOS: Record<string, string[]> = {
  garden: ['/event-types/reunion.webp'],
  evening: ['/demo/maria-jose/wall-5.webp'],
  capiz: ['/demo/maria-jose/wall-1.webp'],
  black_tie: ['/demo/maria-jose/wall-4.webp', '/demo/maria-jose/wall-1.webp', '/demo/maria-jose/wall-2.webp'],
};
const STYLE: Record<string, PapicStyle> = { garden: 'ORIG', evening: 'ORIG', capiz: 'RETRO', black_tie: 'MONO' };

async function pose(src: string, style: PapicStyle): Promise<HTMLCanvasElement> {
  const im = new Image();
  im.src = src;
  await im.decode();
  const c = document.createElement('canvas');
  c.width = im.naturalWidth;
  c.height = im.naturalHeight;
  c.getContext('2d')!.drawImage(im, 0, 0);
  applyPapicStyle(c, style, { seed: 7 });
  return style === 'CINE' ? withoutCineBars(c) : c;
}

export default function BoothFramesLab({ which, frame, scale }: { which: string; frame: string | null; scale: number }) {
  const [prints, setPrints] = useState<Record<string, string>>({});
  const [ms, setMs] = useState<Record<string, number>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const frames = BOOTH_FRAMES.filter((f) => !isBoothFrameKey(frame) || f.key === frame);
  useEffect(() => {
    let live = true;
    void (async () => {
      for (const f of BOOTH_FRAMES) {
        if (isBoothFrameKey(frame) && f.key !== frame) continue;
        const poses = await Promise.all(PHOTOS[f.key]!.map((s) => pose(s, which === 'cine' ? 'CINE' : STYLE[f.key]!)));
        const from = performance.now();
        const c = await composeBoothPrint({ frame: f.key, poses: which === 'part' ? poses.slice(0, f.poses - 1) : poses, look: LOOKS[which] ?? APPROVED, scale });
        const took = Math.round(performance.now() - from);
        // Reading it back is the proof that nothing tainted it.
        const url = c.toDataURL('image/png');
        if (!live) return;
        setMs((m) => ({ ...m, [f.key]: took }));
        setPrints((p) => ({ ...p, [f.key]: url }));
      }
    })().catch((e: unknown) => live && setFailed(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [which, frame, scale]);
  return (
    <main className="flex flex-wrap items-start gap-4 bg-page p-4 text-ink" data-booth-frames={Object.keys(prints).length}>
      {failed ? <p role="alert">{failed}</p> : null}
      {frames.map((f) => (
        <figure key={f.key} className="space-y-1">
          <figcaption className="text-sm">
            {f.label} · {ms[f.key] ?? '…'} ms
          </figcaption>
          {prints[f.key] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={prints[f.key]} alt={`${f.label} print`} data-print={f.key} style={{ height: 420, width: 'auto' }} />
          ) : (
            <div className="bg-ink/10" style={{ height: 420, width: (420 * f.width) / f.height }} />
          )}
        </figure>
      ))}
    </main>
  );
}
