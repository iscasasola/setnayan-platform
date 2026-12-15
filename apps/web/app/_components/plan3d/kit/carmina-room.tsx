'use client';

/**
 * 🪑 CarminaRoom — seat plan step E: the room's tables, chairs, place settings and every seated guest at the Carmina
 * finish (approved drawing v8, 3 Dec; specs `prototypes/carmina_seat_plan_3d_2026-12-02/index.html`).
 *
 *   · every seated guest is the gown maker's mannequin in their look (or their role's default outfit until they pick),
 *     instanced: one draw per outfit worn and per hair piece, whatever the head count (lib/seat-plan-carmina/figs);
 *   · each table wears a linen cloth that falls in real folds, dented where knees go under it, its shade baked onto the
 *     floor; head and sweetheart tables a pleated skirt and a satin runner (lib/seat-plan-carmina/room);
 *   · every chair is the chiavari (gold or wood) with a linen cushion, every seat a charger, a plate and a glass;
 *   · no real-time shadows; one reflection (the scene's own environment).
 *
 * 👁 IT SHOWS, IT NEVER WRITES (27 Nov R8; held by `room-is-view-only.test.ts` and `carmina-room-never-writes.test.ts`):
 * no action, no lock, no pointer handler. It reads the tables and looks it is given and draws them.
 *
 * SPEED (the phone budget): everything is built once per layout into a handful of InstancedMeshes; nothing runs per
 * frame but one throttled height check (LOD): above `PLACE_LOD_M` the place settings step out (sub-pixel at that range).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { tableChairPlacements } from '@/app/_components/plan3d/instanced-chairs';
import { serpentineBand, tableDims, type Lab3DTable, type ShapeHint } from '@/lib/seating-3d';
import type { SeatLook } from '@/lib/seat-plan-look';
import { applyCarminaEnv, makeCarminaMaterials, type CarminaMaterials } from '@/lib/seat-plan-carmina/materials';
import {
  CARMINA_FROM_KIT_CHAIR,
  PLACE_AT,
  chairBlobGeometry,
  chairFrameGeometry,
  cushionGeometry,
  densifyOutline,
  drapeGeometry,
  placeSettingGeometries,
  rectOutline,
  roundOutline,
  type ClothDent,
} from '@/lib/seat-plan-carmina/room';
import { buildCarminaCrowd, disposeCarminaCrowd, loadCarminaFigs, type CarminaFigs } from '@/lib/seat-plan-carmina/figs';

/** One table as the room places it: its world spot and turn, its shape, and who sits where. */
export type CarminaTable = {
  id: string;
  x: number;
  z: number;
  /** The table group's Y rotation (radians), as the room turns it. */
  yaw: number;
  shape: ShapeHint;
  capacity: number;
  linked: boolean;
  /** 🪑 A serpentine's side(s): 'both' adds one chair inside each piece (the 2D plan's rule). */
  sides?: 'one' | 'both';
  /** 🐍 A joined serpentine's piece: its chairs along the whole curve (`Lab3DTable.unitChairs`). */
  unitChairs?: Lab3DTable['unitChairs'];
  removedSeats: readonly number[];
  /** Seat index → the look of the guest in it (no entry: an empty chair). */
  looks: ReadonlyMap<number, SeatLook>;
};

/** With the camera higher than this (metres: the whole-room view), the place settings step out (LOD). */
export const PLACE_LOD_M = 9;

/** What the room drew, for the speed report (draw calls and triangles of the Carmina pieces alone). */
export type CarminaRoomStats = { guests: number; chairs: number; meshes: number; tris: number };

const pleated = (shape: ShapeHint) => shape === 'family_head' || shape === 'sweetheart';

/** A table's cloth outline (table-local), from the same dimensions the room's tables use (`tableDims`). */
function clothOutline(shape: ShapeHint, capacity: number): Array<[number, number]> {
  if (shape === 'serpentine') return densifyOutline(serpentineBand().outline);
  const d = tableDims(shape, capacity);
  if (d.round) return roundOutline(d.w / 2);
  return rectOutline(d.w, d.d);
}

/** Build the whole room's Carmina pieces into one group (static: the room is view-only). */
function buildRoom(tables: readonly CarminaTable[], chair: 'gold' | 'wood', figs: CarminaFigs | null, mats: CarminaMaterials, shared: ReturnType<typeof sharedGeometries>) {
  const room = new THREE.Group();
  room.name = 'carmina-room';
  const seats: THREE.Matrix4[] = [], looks: Array<SeatLook | null> = [];
  const tg = new THREE.Matrix4(), q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  tables.forEach((t, ti) => {
    tg.compose(new THREE.Vector3(t.x, 0, t.z), q.setFromAxisAngle(UP, t.yaw), one);
    const chairs = tableChairPlacements({ shape: t.shape, capacity: t.capacity, linkGroupId: t.linked ? 'linked' : null, serpentineSides: t.sides ?? 'one', unitChairs: t.unitChairs });
    const dents: ClothDent[] = [];
    chairs.forEach((c, si) => {
      if (t.removedSeats.includes(si)) return;
      const local = new THREE.Matrix4().compose(new THREE.Vector3(c.x, 0, c.z), new THREE.Quaternion().setFromAxisAngle(UP, c.faceY), one).multiply(CARMINA_FROM_KIT_CHAIR);
      seats.push(new THREE.Matrix4().multiplyMatrices(tg, local));
      const look = t.looks.get(si) ?? null;
      looks.push(look);
      if (look) {
        /* the guest faces −(chair back): table-ward is (−sin, −cos) of the kit chair's yaw */
        const gx = -Math.sin(c.faceY), gz = -Math.cos(c.faceY);
        dents.push({ ex: c.x + gx * 0.4, ez: c.z + gz * 0.4, nx: -gx, nz: -gz });
      }
    });
    const outline = clothOutline(t.shape, t.capacity);
    const cloth = drapeGeometry(outline, outline.map(() => 1), pleated(t.shape) ? 'pleat' : 'drape', 17 + ti * 7, dents);
    const cm = new THREE.Mesh(cloth.geo, mats.cloth), sm = new THREE.Mesh(cloth.shade, mats.shade);
    cm.matrixAutoUpdate = sm.matrixAutoUpdate = false;
    cm.matrix.copy(tg);
    sm.matrix.copy(tg);
    cm.userData.own = sm.userData.own = true;
    room.add(cm, sm);
    if (pleated(t.shape)) {
      const d = tableDims(t.shape, t.capacity);
      const rg = new THREE.BoxGeometry(d.w - 0.12, 0.003, 0.32);
      rg.translate(0, 0.7625, 0);
      const runner = new THREE.Mesh(rg, mats.satin);
      runner.matrixAutoUpdate = false;
      runner.matrix.copy(tg);
      runner.userData.own = true;
      room.add(runner);
    }
  });
  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, fill: (m: THREE.Matrix4, i: number) => THREE.Matrix4, name: string) => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, seats.length));
    m.count = seats.length;
    const tmp = new THREE.Matrix4();
    for (let i = 0; i < seats.length; i++) m.setMatrixAt(i, fill(tmp, i));
    m.instanceMatrix.needsUpdate = true;
    m.frustumCulled = false;
    m.name = name;
    room.add(m);
    return m;
  };
  const frames = inst(shared.frame, chair === 'gold' ? mats.gold : mats.wood, (_, i) => seats[i]!, 'chairs');
  inst(shared.cushion, mats.cushion, (_, i) => seats[i]!, 'cushions');
  inst(shared.blob, mats.blob, (_, i) => seats[i]!, 'chair-shade');
  const settings = new THREE.Group();
  settings.name = 'place-settings';
  const setAt = (p: readonly number[]) => new THREE.Matrix4().makeTranslation(p[0]!, p[1]!, p[2]!);
  const place = (geo: THREE.BufferGeometry, mat: THREE.Material, p: readonly number[], name: string) => {
    const m = inst(geo, mat, (o, i) => o.multiplyMatrices(seats[i]!, setAt(p)), name);
    room.remove(m);
    settings.add(m);
  };
  place(shared.place.charger, mats.charger, PLACE_AT.charger, 'chargers');
  place(shared.place.plate, mats.plate, PLACE_AT.plate, 'plates');
  place(shared.place.glass, mats.glass, PLACE_AT.glass, 'glasses');
  room.add(settings);
  /* the mannequin crowd only when its figures are in hand (`figures` on); else the room's own avatars sit here */
  const crowd = figs ? buildCarminaCrowd(seats, looks, figs, mats) : null;
  if (crowd) room.add(crowd);
  return { room, crowd, frames, settings, guests: looks.filter(Boolean).length, chairs: seats.length };
}

function sharedGeometries() {
  return { frame: chairFrameGeometry(), cushion: cushionGeometry(), blob: chairBlobGeometry(), place: placeSettingGeometries() };
}

/** Whether the app is in dark mode now: `html.dark`, watched so a theme flip relights the room. */
function useAppDark(): boolean {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const el = document.documentElement;
    const read = () => setDark(el.classList.contains('dark'));
    read();
    const mo = new MutationObserver(read);
    mo.observe(el, { attributes: true, attributeFilter: ['class'] });
    return () => mo.disconnect();
  }, []);
  return dark;
}

/**
 * The Carmina room. Renders nothing until the baked figures arrive (the room's own tables stand in meanwhile, so it
 * never opens blank); a failed fetch reports through `onFailed` and the room keeps its own figures.
 */
export function CarminaRoom({
  tables,
  chair = 'gold',
  dark: darkSaid,
  figures = true,
  onReady,
  onFailed,
  onStats,
}: {
  tables: readonly CarminaTable[];
  chair?: 'gold' | 'wood';
  /** Evening light. Unsaid, it follows the app's own theme (`html.dark`, which the theme provider sets). */
  dark?: boolean;
  /**
   * Draw the seated guests as the mannequin (the baked figures, fetched once). Off (`SEAT_MANNEQUIN_READY` false,
   * owner 2026-12-03): only the tables, chairs and place settings, nothing is fetched, and the room's old avatars stay.
   */
  figures?: boolean;
  onReady?: () => void;
  onFailed?: (e: Error) => void;
  onStats?: (s: CarminaRoomStats) => void;
}) {
  const appDark = useAppDark();
  const dark = darkSaid ?? appDark;
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const [figs, setFigs] = useState<CarminaFigs | null>(null);
  useEffect(() => {
    if (!figures) return;
    let live = true;
    loadCarminaFigs().then(
      (f) => live && setFigs(f),
      (e: Error) => live && onFailed?.(e),
    );
    return () => {
      live = false;
    };
    // onFailed is a report hook; a new identity must not refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [figures]);
  const phone = typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 600);
  const mats = useMemo(() => makeCarminaMaterials({ maxAniso: gl.capabilities.getMaxAnisotropy(), phone }), [gl, phone]);
  const shared = useMemo(sharedGeometries, []);
  useEffect(() => applyCarminaEnv(mats, dark ? 0.42 : 1, dark ? 0.85 : 1), [mats, dark]);

  const built = useMemo(
    () => (!figures ? buildRoom(tables, chair, null, mats, shared) : figs ? buildRoom(tables, chair, figs, mats, shared) : null),
    [figures, figs, tables, chair, mats, shared],
  );
  useEffect(() => {
    if (!built) return;
    let tris = 0, meshes = 0;
    built.room.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      meshes++;
      const g = o.geometry as THREE.BufferGeometry, n = (g.index ? g.index.count : g.attributes.position!.count) / 3;
      tris += n * (o instanceof THREE.InstancedMesh ? o.count : 1);
    });
    onStats?.({ guests: built.guests, chairs: built.chairs, meshes, tris: Math.round(tris) });
    onReady?.();
    return () => {
      if (built.crowd) disposeCarminaCrowd(built.crowd);
      built.room.traverse((o) => {
        if (o instanceof THREE.Mesh && o.userData.own) o.geometry.dispose();
        if (o instanceof THREE.InstancedMesh) o.dispose();
      });
    };
    // report hooks only; the build is the dependency
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [built]);

  /* LOD: the place settings step out past PLACE_LOD_M (checked ~4 times a second, not every frame). */
  const clock = useRef(0);
  useFrame((_, dt) => {
    clock.current += dt;
    if (!built || clock.current < 0.25) return;
    clock.current = 0;
    const near = camera.position.y < PLACE_LOD_M;
    if (built.settings.visible !== near) built.settings.visible = near;
  });

  return built ? <primitive object={built.room} /> : null;
}
