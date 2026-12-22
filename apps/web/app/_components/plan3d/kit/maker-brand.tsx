'use client';

/**
 * 🏷 The ONE maker branding (rules in lib/maker-brand.ts): every maker's 3D preview carries these two, never its own.
 *
 *   · `MakerCornerMark` (HTML over the preview pane): bottom-left, the shop's logo with "made with Setnayan", always on.
 *   · `MakerFloorBrand` (inside an r3f Canvas — the Gown Maker): one textured plane flat on the floor in front of the
 *     piece, the shop's logo or the Setnayan mark with "Setnayan" under it. One `MeshBasicMaterial`: no light, shadow
 *     or pass.
 *   · `useMakerFloorPicture` (for a maker whose engine is plain three.js — the Cake Maker): the same print painted on a
 *     canvas, handed to the engine, which lays it on its own floor with the same plane and material.
 */
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { MAKER_BRAND_BY, MAKER_BRAND_MARK_URL, MAKER_BRAND_NAME, MAKER_FLOOR_PRINT, makerFloorPrintDepth, paintMakerFloorPrint, type MakerBrand } from '@/lib/maker-brand';
import css from './maker-brand.module.css';

export type { MakerBrand };

type Picture = { img: HTMLImageElement | null; failed: boolean };

/**
 * Load a picture for a canvas, CORS-safe (`crossOrigin = 'anonymous'`: a host that does not allow it fails the load
 * instead of tainting the canvas). `failed` once it can't be read, so the caller can keep its placeholder.
 */
function usePicture(src: string | null): Picture {
  const [pic, setPic] = useState<Picture>({ img: null, failed: false });
  useEffect(() => {
    setPic({ img: null, failed: false });
    if (!src) return;
    let live = true;
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.decoding = 'async';
    im.onload = () => live && setPic(im.naturalWidth > 0 ? { img: im, failed: false } : { img: null, failed: true });
    im.onerror = () => live && setPic({ img: null, failed: true });
    im.src = src;
    return () => { live = false; };
  }, [src]);
  return pic;
}

/** The shop's logo, loaded for a canvas (a bag's inside label); null while loading, when there is none, or when it fails. */
export function useMakerShopLogo(logoUrl: string | null): HTMLImageElement | null {
  return usePicture(logoUrl).img;
}

/**
 * The floor print's picture and whose it is: the shop's logo (when it has one and it loads), else the Setnayan mark —
 * a logo that fails to load falls back to the mark, never a bare floor. Null while off or not loaded.
 */
function useFloorPic(brand: MakerBrand): { img: HTMLImageElement | null; own: boolean } {
  const own = usePicture(brand.floor ? brand.logoUrl : null);
  const useMark = brand.floor && (!brand.logoUrl || own.failed);
  const mark = usePicture(useMark ? MAKER_BRAND_MARK_URL : null);
  return useMark ? { img: mark.img, own: false } : { img: own.img, own: true };
}

/**
 * The floor print painted on its own canvas, for a maker whose engine lays it on the floor itself. Returns the canvas
 * once there is a picture on it (a new canvas each time it changes, so the engine can tell), or null: off, or no picture.
 */
export function useMakerFloorPicture(brand: MakerBrand, dark = false): HTMLCanvasElement | null {
  const { img: pic, own } = useFloorPic(brand);
  return useMemo(() => {
    // `pic` is only ever set in an effect, so the server and the first paint both get null here.
    if (!brand.floor || !pic) return null;
    const cv = document.createElement('canvas');
    cv.width = MAKER_FLOOR_PRINT.px.w;
    cv.height = MAKER_FLOOR_PRINT.px.h;
    const g = cv.getContext('2d');
    if (!g) return null;
    paintMakerFloorPrint(g, pic, own, dark);
    return cv;
  }, [brand.floor, own, pic, dark]);
}

/** Inside an r3f Canvas: the print `widthM` wide, its centre `z` metres in front of the piece, on the floor (y = 0). */
export function MakerFloorBrand({ brand, widthM, z, maker }: { brand: MakerBrand; widthM: number; z: number; maker: string }) {
  const { img: pic, own } = useFloorPic(brand);
  const { tex, canvas } = useMemo(() => {
    const cv = document.createElement('canvas');
    cv.width = MAKER_FLOOR_PRINT.px.w;
    cv.height = MAKER_FLOOR_PRINT.px.h;
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return { tex: t, canvas: cv };
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  useEffect(() => {
    const g = canvas.getContext('2d');
    if (!g) return;
    paintMakerFloorPrint(g, pic, own);
    tex.needsUpdate = true;
  }, [pic, canvas, tex, own]);
  if (!brand.floor || !pic) return null;
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, z]} scale={[widthM, widthM, 1]} renderOrder={-1} name={`maker-floor-brand:${maker}:${own ? 'shop' : 'setnayan'}`}>
      <planeGeometry args={[1, makerFloorPrintDepth(1)]} />
      <meshBasicMaterial map={tex} transparent opacity={MAKER_FLOOR_PRINT.opacity} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/** Always on, bottom-left of the preview pane (its parent is `position: relative`); never takes a tap. */
export function MakerCornerMark({ logoUrl, shopName, maker }: { logoUrl: string | null; shopName?: string; maker: string }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [logoUrl]);
  const show = logoUrl && !broken;
  return (
    <div className={css.brandMark} data-maker-brand-mark={show ? 'logo' : 'line'} data-maker={maker} aria-label={`${MAKER_BRAND_BY} ${MAKER_BRAND_NAME}`}>
      {show ? (
        // eslint-disable-next-line @next/next/no-img-element -- a shop's own logo URL, any host; drawn small
        <img src={logoUrl} alt={shopName ? `${shopName} logo` : 'Shop logo'} className={css.brandLogo} onError={() => setBroken(true)} />
      ) : null}
      <span className="whitespace-nowrap text-sn-2xs text-ink/70">
        {MAKER_BRAND_BY} <b className="font-semibold text-ink">{MAKER_BRAND_NAME}</b>
      </span>
    </div>
  );
}
