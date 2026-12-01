'use client';

/**
 * 👗 The shop's branding on the gown stage (Carmina branding, specs PR #21; rules in lib/gown/brand.ts).
 *
 *   · `GownFloorBrand` (inside the Canvas): one textured plane flat on the floor in front of her hem, the shop's logo
 *     or the Setnayan mark with "Setnayan" under it. One `MeshBasicMaterial`: no light, shadow or pass.
 *   · `GownCornerMark` (HTML over the stage): the shop's logo with "made with Setnayan", always on.
 */
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { GOWN_BRAND_BY, GOWN_BRAND_MARK_URL, GOWN_BRAND_NAME, GOWN_FLOOR_PRINT, gownFloorPictureBox, gownFloorPrintZ, type GownBrand } from '@/lib/gown/brand';
import css from './gown-view.module.css';

export type { GownBrand };

/** Load a picture for the canvas; null when it can't be read (a broken logo leaves the floor clear, never an error). */
function usePicture(src: string | null): HTMLImageElement | null {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    setImg(null);
    if (!src) return;
    let live = true;
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.decoding = 'async';
    im.onload = () => live && im.naturalWidth > 0 && setImg(im);
    im.onerror = () => live && setImg(null);
    im.src = src;
    return () => { live = false; };
  }, [src]);
  return img;
}

/** `reach` = how far her hem (or her body, undressed) reaches in front of her centre, in metres. */
export function GownFloorBrand({ brand, reach }: { brand: GownBrand; reach: number }) {
  const own = usePicture(brand.floor ? brand.logoUrl : null);
  const mark = usePicture(brand.floor && !brand.logoUrl ? GOWN_BRAND_MARK_URL : null);
  const pic = brand.logoUrl ? own : mark;
  const { tex, canvas } = useMemo(() => {
    const cv = document.createElement('canvas');
    cv.width = GOWN_FLOOR_PRINT.px.w;
    cv.height = GOWN_FLOOR_PRINT.px.h;
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return { tex: t, canvas: cv };
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  useEffect(() => {
    const g = canvas.getContext('2d');
    if (!g) return;
    const { w: W, h: H, band, font } = GOWN_FLOOR_PRINT.px;
    g.clearRect(0, 0, W, H);
    if (pic) {
      // A shop logo is drawn at most `logoMaxPx` on its long side (the prototype stores it shrunk).
      const s = Math.min(1, GOWN_FLOOR_PRINT.logoMaxPx / Math.max(pic.naturalWidth, pic.naturalHeight));
      const b = gownFloorPictureBox(pic.naturalWidth * (brand.logoUrl ? s : 1), pic.naturalHeight * (brand.logoUrl ? s : 1), !!brand.logoUrl);
      g.drawImage(pic, b.x, b.y, b.w, b.h);
      g.fillStyle = GOWN_FLOOR_PRINT.ink;
      g.font = `600 ${font}px "Hanken Grotesk", -apple-system, "Segoe UI", sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(GOWN_BRAND_NAME, W / 2, H - band / 2);
    }
    tex.needsUpdate = true;
  }, [pic, canvas, tex, brand.logoUrl]);
  if (!brand.floor || !pic) return null;
  const w = GOWN_FLOOR_PRINT.widthM;
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, gownFloorPrintZ(reach)]} scale={[w, w, 1]} renderOrder={-1} data-gown-floor-brand={brand.logoUrl ? 'shop' : 'setnayan'}>
      <planeGeometry args={[1, GOWN_FLOOR_PRINT.px.h / GOWN_FLOOR_PRINT.px.w]} />
      <meshBasicMaterial map={tex} transparent opacity={GOWN_FLOOR_PRINT.opacity} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/** Always on, bottom-left of the stage; never takes a tap (the stage's own buttons stay pressable). */
export function GownCornerMark({ logoUrl, shopName }: { logoUrl: string | null; shopName?: string }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [logoUrl]);
  const show = logoUrl && !broken;
  return (
    <div className={css.brandMark} data-gown-brand-mark={show ? 'logo' : 'line'} aria-label={`${GOWN_BRAND_BY} ${GOWN_BRAND_NAME}`}>
      {show ? (
        // eslint-disable-next-line @next/next/no-img-element -- a shop's own logo URL, any host; drawn small
        <img src={logoUrl} alt={shopName ? `${shopName} logo` : 'Shop logo'} className={css.brandLogo} onError={() => setBroken(true)} />
      ) : null}
      <span className="whitespace-nowrap text-sn-2xs text-ink/70">
        {GOWN_BRAND_BY} <b className="font-semibold text-ink">{GOWN_BRAND_NAME}</b>
      </span>
    </div>
  );
}
