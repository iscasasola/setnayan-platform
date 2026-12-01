'use client';

/**
 * 👗 The floor's shade on the gown stage (Carmina vs the v213 prototype; numbers in lib/gown/floor-shade.ts): a soft
 * contact patch at her hem, a floor that fades into the wall, and a soft cast shade laid away from the scene's key light. Two flat pictures, painted once a
 * shape: no light, no shadow map, nothing per frame (phones stay cool).
 */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { gownFloorShadeLay } from '@/lib/gown/floor-shade';
import { GOWN_FLOOR_SHADE, GOWN_SCENES, gownFloorTone, type GownSceneId } from '@/lib/gown/scenes';

const grey = (a: number) => { const v = Math.round(a * 255); return `rgb(${v},${v},${v})`; };
/** An alpha map is read from the grey level, not the canvas alpha (v213 `radTex`). */
function alphaTex(cv: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

function paintRadial(stops: readonly (readonly [number, number])[]): HTMLCanvasElement {
  const n = 128, cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const g = cv.getContext('2d');
  if (!g) return cv;
  const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  for (const [t, a] of stops) r.addColorStop(t, grey(a));
  g.fillStyle = grey(0);
  g.fillRect(0, 0, n, n);
  g.fillStyle = r;
  g.fillRect(0, 0, n, n);
  return cv;
}

/**
 * The cast shade: soft round stamps along its length, widest at her hem, narrowing toward where her head's shade lands,
 * and fainter as it goes (the penumbra widens). `lighten` keeps the darkest stamp at each point, so overlaps never stack.
 */
function paintCast(cv: HTMLCanvasElement, len: number, width: number, hem: number, reach: number) {
  const { w: W, h: H } = GOWN_FLOOR_SHADE.px, g = cv.getContext('2d');
  cv.width = W;
  cv.height = H;
  if (!g) return;
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = grey(0);
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighten';
  const far = Math.min(hem, 0.22), steps = 40;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, s = t * t * (3 - 2 * t), r = hem + (far - hem) * s, at = hem + t * reach, k = 1 - 0.6 * t;
    g.save();
    g.translate((at / len) * W, H / 2);
    g.scale((r / len) * W, (r / width) * H);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    gr.addColorStop(0, grey(k));
    gr.addColorStop(0.55, grey(k * 0.75));
    gr.addColorStop(1, grey(0));
    g.fillStyle = gr;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
}

/** `h` = her height on the stage, `hemReach` = how far her hem reaches from her centre (m). */
export function GownFloorShade({ scene, h, hemReach }: { scene: GownSceneId; h: number; hemReach: number }) {
  const S = GOWN_SCENES[scene];
  const lay = gownFloorShadeLay({ keyP: S.keyP, h, hemReach });
  const contact = useMemo(() => alphaTex(paintRadial(GOWN_FLOOR_SHADE.contact)), []);
  const glow = useMemo(() => alphaTex(paintRadial(GOWN_FLOOR_SHADE.glow)), []);
  const cast = useMemo(() => { const cv = document.createElement('canvas'); return { cv, tex: alphaTex(cv) }; }, []);
  useEffect(() => () => { contact.dispose(); glow.dispose(); cast.tex.dispose(); }, [contact, glow, cast]);
  // Repaint only when the shape changes by a centimetre or so.
  const len = Math.round(lay.cast.len * 100) / 100, width = Math.round(lay.cast.width * 100) / 100, hem = Math.max(0.05, Math.round(hemReach * 100) / 100);
  useEffect(() => {
    paintCast(cast.cv, len, width, hem, len - hem);
    cast.tex.needsUpdate = true;
  }, [cast, len, width, hem]);
  const ink = GOWN_FLOOR_SHADE.ink;
  return (
    <>
      {/* The floor fades into the wall (v213 floorGlow): a lighter shade of the wall, round her. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0004, 0]} scale={[GOWN_FLOOR_SHADE.glowR * 2, GOWN_FLOOR_SHADE.glowR * 2, 1]} renderOrder={-4} data-gown-floor-shade="floor">
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial color={gownFloorTone(scene)} alphaMap={glow} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <group rotation={[0, lay.cast.yaw, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[lay.cast.centre, 0.0008, 0]} scale={[lay.cast.len, lay.cast.width, 1]} renderOrder={-3} data-gown-floor-shade="cast">
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial color={ink} alphaMap={cast.tex} transparent opacity={S.shade} depthWrite={false} toneMapped={false} />
        </mesh>
      </group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0012, 0]} scale={[lay.contact, lay.contact, 1]} renderOrder={-2} data-gown-floor-shade="contact">
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial color={ink} alphaMap={contact} transparent opacity={S.dark ? 0.85 : 1} depthWrite={false} toneMapped={false} />
      </mesh>
    </>
  );
}
