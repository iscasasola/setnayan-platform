'use client';

/**
 * 🏛 THE SIX VENUE PARTS, DRAWN IN THE 3D ROOM (owner 5 Dec 2026, drawing `seat_plan_venue_parts_2026-12-05`).
 * "The 3D view draws what 2D saves": every place and size comes from `lib/venue-parts-3d.ts` (pure), never worked
 * out here. A door is a frame on its wall (Main in the accent, Service in the wall colour), a tunnel two side walls
 * and a roof of beams, and the truss an overhead frame high over the tables. Each free-standing piece is itself
 * (owner 6 Dec 2026): a standing table a bar-height round top on one leg, a coffee table a low 1.2 × 0.6 m top on four
 * legs, a loose chair the room's own chair (`instanced-chairs`' seat and back) — none with chairs round it, none a
 * seat. Colours are the room's own palette (`Lab3DPalette`). Raycast is off on every piece, so a floor tap (roam) or
 * a table drag passes through.
 *
 * 🏛 The hall's sections (drawing part 1, "Drawn in 2D, 3D, the guest's map and the A3 print"): an OPEN divider is the
 * 2D plan's dashed line laid on the floor; a CLOSED one a low airwall panel across the hall's whole depth, which a
 * walking guest cannot pass (`venuePartObstacles3D`); each section's name hangs over its section near the back wall,
 * turned to whoever looks (as 2D sets it over the back wall).
 */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Billboard } from '@react-three/drei';
import type { Lab3DFloor, Lab3DPalette } from '@/lib/seating-3d';
import {
  AIRWALL_HEIGHT_M,
  AIRWALL_THICKNESS_M,
  COFFEE_TABLE_HEIGHT_M,
  SECTION_SIGN_HEIGHT_M,
  STANDING_TABLE_HEIGHT_M,
  TRUSS_HEIGHT_M,
  TUNNEL_HEIGHT_M,
  dividerDashes3D,
  venueParts3D,
  type Divider3D,
  type Section3D,
  type Standing3D,
} from '@/lib/venue-parts-3d';
import { CHAIR_BACK_GEO, CHAIR_BACK_LOCAL, CHAIR_SEAT_GEO, CHAIR_SEAT_Y } from '@/app/_components/plan3d/instanced-chairs';

const noRay = () => null;
const BEAM = 0.12;
const DOOR_H = 2.2;

export function VenueParts3D({
  floor,
  room,
  palette,
}: {
  floor: Pick<Lab3DFloor, 'venueParts'>;
  room: { w: number; d: number };
  palette: Lab3DPalette;
}) {
  const p = useMemo(() => venueParts3D(floor.venueParts, room), [floor.venueParts, room]);
  const metal = { roughness: 0.35, metalness: 0.7 } as const;

  return (
    <group>
      {p.doors.map((d) => {
        const c = d.kind === 'main' ? palette.accent : palette.wall;
        return (
          <group key={d.id} position={[d.at.x, 0, d.at.z]} rotation={[0, d.rotY, 0]}>
            <mesh position={[-d.widthM / 2, DOOR_H / 2, 0]} raycast={noRay} castShadow>
              <boxGeometry args={[0.1, DOOR_H, 0.14]} />
              <meshStandardMaterial color={c} {...metal} />
            </mesh>
            <mesh position={[d.widthM / 2, DOOR_H / 2, 0]} raycast={noRay} castShadow>
              <boxGeometry args={[0.1, DOOR_H, 0.14]} />
              <meshStandardMaterial color={c} {...metal} />
            </mesh>
            <mesh position={[0, DOOR_H, 0]} raycast={noRay} castShadow>
              <boxGeometry args={[d.widthM + 0.1, 0.1, 0.14]} />
              <meshStandardMaterial color={c} {...metal} />
            </mesh>
          </group>
        );
      })}

      {p.tunnels.map((t) => {
        const len = t.along === 'x' ? t.w : t.d;
        const wid = t.along === 'x' ? t.d : t.w;
        const rotY = t.along === 'x' ? Math.PI / 2 : 0;
        const ribs = Math.max(2, Math.round(len / 1.5));
        const c = palette.tunnel ?? palette.accent;
        return (
          <group key={t.id} position={[t.centre.x, 0, t.centre.z]} rotation={[0, rotY, 0]}>
            {[-wid / 2, wid / 2].map((x) => (
              <mesh key={x} position={[x, TUNNEL_HEIGHT_M / 2, 0]} raycast={noRay}>
                <boxGeometry args={[0.06, TUNNEL_HEIGHT_M, len]} />
                <meshStandardMaterial color={c} transparent opacity={0.55} roughness={0.8} />
              </mesh>
            ))}
            {Array.from({ length: ribs + 1 }, (_, i) => -len / 2 + (i / ribs) * len).map((z) => (
              <mesh key={z} position={[0, TUNNEL_HEIGHT_M, z]} raycast={noRay}>
                <boxGeometry args={[wid + 0.06, 0.06, 0.06]} />
                <meshStandardMaterial color={c} {...metal} />
              </mesh>
            ))}
          </group>
        );
      })}

      {p.standing.map((s) => (
        <FloorPiece key={s.id} piece={s} palette={palette} />
      ))}

      {p.dividers.map((dv) => (
        <HallDivider key={dv.id} divider={dv} palette={palette} />
      ))}

      {p.sections.map((sc) => (
        <SectionName key={`${sc.name}:${sc.at.x}`} section={sc} />
      ))}

      {p.trusses.map((t) => (
        <group key={t.id} position={[t.centre.x, TRUSS_HEIGHT_M, t.centre.z]}>
          {/* Two chords on each side: a truss frame, open in the middle. */}
          {[0, -0.35].map((dy) => (
            <group key={dy} position={[0, dy, 0]}>
              {[-t.d / 2, t.d / 2].map((z) => (
                <mesh key={`z${z}`} position={[0, 0, z]} raycast={noRay}>
                  <boxGeometry args={[t.w, BEAM / 2, BEAM / 2]} />
                  <meshStandardMaterial color={palette.ceiling ?? palette.accent} {...metal} />
                </mesh>
              ))}
              {[-t.w / 2, t.w / 2].map((x) => (
                <mesh key={`x${x}`} position={[x, 0, 0]} raycast={noRay}>
                  <boxGeometry args={[BEAM / 2, BEAM / 2, t.d]} />
                  <meshStandardMaterial color={palette.ceiling ?? palette.accent} {...metal} />
                </mesh>
              ))}
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}

/** 🛋 One free-standing piece, drawn as what it is (its size is `venueParts3D`'s, from the engine's `floorPieceOf`). */
function FloorPiece({ piece: s, palette }: { piece: Standing3D; palette: Lab3DPalette }) {
  const metal = { roughness: 0.35, metalness: 0.7 } as const;
  if (s.kind === 'chair') {
    // The room's own chair — the instanced seat and back every table wears — centred in its 0.5 m square, turned half
    // round so its back stands where 2D draws it: on its top edge (`border-t-4` in venue-parts-layer.tsx), toward the
    // stage (-z). A chair cannot be turned yet, so the two views must agree on this one way.
    return (
      <group position={[s.at.x, 0, s.at.z]} rotation={[0, Math.PI, 0]}>
        <mesh geometry={CHAIR_SEAT_GEO} position={[0, CHAIR_SEAT_Y, 0]} raycast={noRay} castShadow receiveShadow>
          <meshStandardMaterial color={palette.wall} roughness={0.6} />
        </mesh>
        <mesh geometry={CHAIR_BACK_GEO} position={[CHAIR_BACK_LOCAL.x, CHAIR_BACK_LOCAL.y, CHAIR_BACK_LOCAL.z]} raycast={noRay} castShadow>
          <meshStandardMaterial color={palette.wall} roughness={0.6} />
        </mesh>
      </group>
    );
  }
  if (!s.round) {
    // A coffee table: a low top on four short legs, the long way across as the engine stores it.
    const leg = 0.04;
    const lx = s.w / 2 - 0.08;
    const lz = s.d / 2 - 0.08;
    return (
      <group position={[s.at.x, 0, s.at.z]}>
        <mesh position={[0, COFFEE_TABLE_HEIGHT_M, 0]} raycast={noRay} castShadow receiveShadow>
          <boxGeometry args={[s.w, 0.04, s.d]} />
          <meshStandardMaterial color={palette.table} roughness={0.6} />
        </mesh>
        {(
          [
            [-lx, -lz],
            [lx, -lz],
            [-lx, lz],
            [lx, lz],
          ] as const
        ).map(([x, z]) => (
          <mesh key={`${x}:${z}`} position={[x, COFFEE_TABLE_HEIGHT_M / 2, z]} raycast={noRay} castShadow>
            <boxGeometry args={[leg, COFFEE_TABLE_HEIGHT_M, leg]} />
            <meshStandardMaterial color={palette.accent} {...metal} />
          </mesh>
        ))}
      </group>
    );
  }
  // A standing (cocktail) table: a bar-height round top on one leg and a round foot.
  return (
    <group position={[s.at.x, 0, s.at.z]}>
      <mesh position={[0, STANDING_TABLE_HEIGHT_M, 0]} raycast={noRay} castShadow receiveShadow>
        <cylinderGeometry args={[s.r, s.r, 0.04, 32]} />
        <meshStandardMaterial color={palette.table} roughness={0.6} />
      </mesh>
      <mesh position={[0, STANDING_TABLE_HEIGHT_M / 2, 0]} raycast={noRay} castShadow>
        <cylinderGeometry args={[0.04, 0.04, STANDING_TABLE_HEIGHT_M, 12]} />
        <meshStandardMaterial color={palette.accent} {...metal} />
      </mesh>
      <mesh position={[0, 0.01, 0]} raycast={noRay}>
        <cylinderGeometry args={[s.r * 0.55, s.r * 0.55, 0.02, 24]} />
        <meshStandardMaterial color={palette.accent} {...metal} />
      </mesh>
    </group>
  );
}

/** 🏛 One hall divider: open → the dashed floor line; closed → a low airwall panel with a slim rail along its top. */
function HallDivider({ divider: dv, palette }: { divider: Divider3D; palette: Lab3DPalette }) {
  const len = Math.abs(dv.z1 - dv.z0);
  if (!dv.open) {
    return (
      <group position={[dv.x, 0, (dv.z0 + dv.z1) / 2]}>
        <mesh position={[0, AIRWALL_HEIGHT_M / 2, 0]} raycast={noRay} castShadow receiveShadow>
          <boxGeometry args={[AIRWALL_THICKNESS_M, AIRWALL_HEIGHT_M, len]} />
          <meshStandardMaterial color={palette.walls ?? palette.wall} roughness={0.8} />
        </mesh>
        <mesh position={[0, AIRWALL_HEIGHT_M, 0]} raycast={noRay}>
          <boxGeometry args={[AIRWALL_THICKNESS_M + 0.04, 0.05, len]} />
          <meshStandardMaterial color={palette.accent} roughness={0.35} metalness={0.7} />
        </mesh>
      </group>
    );
  }
  return (
    <group position={[dv.x, 0.015, 0]}>
      {dividerDashes3D(dv).map((d) => (
        <mesh key={d.z} position={[0, 0, d.z]} raycast={noRay}>
          <boxGeometry args={[0.07, 0.01, d.len]} />
          <meshStandardMaterial color={palette.accent} transparent opacity={0.85} roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}

const SIGN_TEXT_H_M = 0.42;

/** 🏛 A section's name, as 2D sets it (`uppercase tracking-wide`, ink on the paper), hung over its section. */
function SectionName({ section }: { section: Section3D }) {
  const label = useMemo(() => sectionNameTexture(section.name), [section.name]);
  useEffect(() => () => label?.tex.dispose(), [label]);
  if (!label) return null;
  // Never wider than its own section (a narrow section shrinks its name, keeping its shape).
  const w = Math.min(SIGN_TEXT_H_M * label.aspect, Math.max(0.6, section.widthM - 0.4));
  const h = w / label.aspect;
  return (
    <Billboard position={[section.at.x, SECTION_SIGN_HEIGHT_M, section.at.z]}>
      <mesh raycast={noRay}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={label.tex} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </Billboard>
  );
}

/**
 * The name drawn once on a canvas: ink on a soft paper pill. Only ever called inside the R3F `<Canvas>`, which mounts
 * its children in the browser alone (as `venue-objects.tsx`' promo texture is), so `document` is always there; null
 * only where the browser hands back no 2D context.
 */
function sectionNameTexture(name: string): { tex: THREE.CanvasTexture; aspect: number } | null {
  const text = name.toUpperCase();
  const H = 96;
  const font = '600 52px system-ui, -apple-system, sans-serif';
  const measure = document.createElement('canvas').getContext('2d');
  if (!measure) return null;
  measure.font = font;
  measure.letterSpacing = '6px';
  const W = Math.ceil(measure.measureText(text).width) + 72;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = 'rgba(251, 250, 247, 0.82)';
  ctx.beginPath();
  ctx.roundRect(2, 2, W - 4, H - 4, (H - 4) / 2);
  ctx.fill();
  ctx.font = font;
  ctx.letterSpacing = '6px';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(30, 34, 41, 0.82)';
  ctx.fillText(text, W / 2, H / 2 + 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return { tex, aspect: W / H };
}
