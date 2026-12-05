'use client';

/**
 * 🏛 THE SIX VENUE PARTS, DRAWN IN THE 3D ROOM (owner 5 Dec 2026, drawing `seat_plan_venue_parts_2026-12-05`).
 * "The 3D view draws what 2D saves": every place and size comes from `lib/venue-parts-3d.ts` (pure), never worked
 * out here. A door is a frame on its wall (Main in the accent, Service in the wall colour), a tunnel two side walls
 * and a roof of beams, a standing table a bar-height round top on one leg (no chairs), and the truss an overhead
 * frame high over the tables. Colours are the room's own palette (`Lab3DPalette`). Raycast is off on every piece,
 * so a floor tap (roam) or a table drag passes through.
 */
import { useMemo } from 'react';
import type { Lab3DFloor, Lab3DPalette } from '@/lib/seating-3d';
import {
  STANDING_TABLE_HEIGHT_M,
  TRUSS_HEIGHT_M,
  TUNNEL_HEIGHT_M,
  venueParts3D,
} from '@/lib/venue-parts-3d';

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
        <group key={s.id} position={[s.at.x, 0, s.at.z]}>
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
