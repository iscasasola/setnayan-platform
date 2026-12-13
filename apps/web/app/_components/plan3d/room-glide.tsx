'use client';

/**
 * room-glide.tsx — the 2D ↔ 3D glide, shared by every room that grows out of a 2D picture (owner-approved drawing
 * "Seat Plan 2D ↔ 3D", 4 Dec 2026, at the ×4 pace he picked; timings in `lib/seat-plan-glide.ts`).
 *
 *  · the couple's seat plan (`seating-lab-3d.tsx`) — the room over the 2D plan in Guests › Seats;
 *  · the guest's "Your seat" (`app/[slug]/venue/_components/guest-venue-3d.tsx`, embedded) — the room over their map.
 *
 * `Rise` marks a part of the room as one of four layers (room, tables, chairs, guests) that rise in order on the way
 * into 3D and sink in reverse on the way out. `RoomGlide` drives the camera, the layers, the 3D layer's opacity over
 * the 2D picture, and the backdrop. The page asks with `requestSeatGlide`; a glide back tells it when it has landed.
 * Both rooms never share a page, so they share the one `seatGlide` state.
 */

import { useCallback, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  GLIDE_FLAT,
  GLIDE_IN,
  GLIDE_IN_TOTAL_MS,
  GLIDE_OUT,
  SEAT_GLIDE_EVENT,
  SEAT_GLIDE_LANDED_EVENT,
  glideEase,
  layerTiming,
  outCameraMs,
  seatGlide,
  shortestTurn,
  takeSeatGlide,
  topPoseOnPlan,
  topViewDistance,
  type GlideLayer,
  type GlidePlanBox,
} from '@/lib/seat-plan-glide';

const RISE_GROUPS: [Set<THREE.Group>, Set<THREE.Group>, Set<THREE.Group>, Set<THREE.Group>] = [new Set(), new Set(), new Set(), new Set()];
function applyRise(layer: GlideLayer, g: THREE.Group) {
  const h = seatGlide.heights[layer];
  g.scale.y = h >= 1 ? 1 : Math.max(GLIDE_FLAT, h);
}
/** One layer of the room that rises on the way into 3D and sinks on the way out (`lib/seat-plan-glide.ts`). */
export function Rise({ layer, children }: { layer: GlideLayer; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    const g = ref.current;
    if (!g) return;
    applyRise(layer, g); // a part that mounts mid-glide starts at the height its layer has reached
    const set = RISE_GROUPS[layer];
    set.add(g);
    return () => {
      set.delete(g);
    };
  }, [layer]);
  return <group ref={ref}>{children}</group>;
}

type GlidePose = { az: number; pol: number; dist: number; target: THREE.Vector3 };
function poseOf(position: THREE.Vector3, target: THREE.Vector3): GlidePose {
  const rel = position.clone().sub(target);
  const dist = Math.max(1e-3, rel.length());
  return { az: Math.atan2(rel.x, rel.z), pol: Math.acos(Math.min(1, Math.max(-1, rel.y / dist))), dist, target: target.clone() };
}

/**
 * RoomGlide — drives the seat plan's 2D ↔ 3D switch as one glide through the shared top view (owner-approved drawing,
 * 4 Dec 2026; timings in `lib/seat-plan-glide.ts`). It moves the camera, the four rise layers, the 3D layer's opacity
 * over the 2D plan, and the backdrop (the page's cream at the top view, the room's dark at rest). The editor asks with
 * `requestSeatGlide`; a glide back to 2D tells it when it has landed. A new ask mid-glide starts from where it is.
 */
export function RoomGlide({
  room,
  planBox,
  reduced,
  glidingRef,
  rest,
  restTarget,
  layerAttr = 'data-seat-plan-3d',
  roomBox = '[data-seat-room-wall]',
}: {
  room: { w: number; d: number };
  /** Where the 2D plan's room box stands in this 3D world, when it is not the whole room centred (a grown free board,
   *  `freeBoard3D`). Absent = the room itself, centred. */
  planBox?: GlidePlanBox;
  reduced: boolean;
  glidingRef: { current: boolean };
  /** Where the camera rests at the end of the glide in, for a view `aspect` (width / height) wide. It looks at (0, 0.5, 0). */
  rest: (aspect: number) => THREE.Vector3;
  /** What the camera looks at when it rests. Absent = (0, 0.5, 0), the middle of the room. On "Your seat" it is the
   *  room ahead of the guest standing at the door, so the glide lands behind them (owner, 5 Dec 2026: "like the GTA"). */
  restTarget?: () => THREE.Vector3;
  /** The attribute on the 3D layer laid over the 2D picture (its opacity is the cross-fade). */
  layerAttr?: string;
  /** The 2D picture's room box, measured on screen so the top view lands on it. */
  roomBox?: string;
}) {
  const { camera, size, scene, gl, invalidate } = useThree();
  const controls = useThree((st) => st.controls) as unknown as { target: THREE.Vector3; enabled: boolean } | null;
  const run = useRef<{
    dir: 'in' | 'out';
    t0: number;
    from: GlidePose;
    to: GlidePose;
    turn: number;
    heights: number[];
    fadeFrom: number;
    bgFrom: THREE.Color;
    camMs: number;
  } | null>(null);
  const dark = useRef<THREE.Color | null>(null);
  const live = useRef({ rest, restTarget, room, planBox, reduced, size, controls });
  live.current = { rest, restTarget, room, planBox, reduced, size, controls };

  const wrapper = useCallback(() => gl.domElement.closest(`[${layerAttr}]`) as HTMLElement | null, [gl, layerAttr]);
  const cream = useCallback(() => {
    const w = wrapper();
    const c = new THREE.Color(1, 1, 1); // only until the 3D layer's own cream (bg-cream) is read below
    if (w) {
      const [r, gr, b] = (getComputedStyle(w).backgroundColor.match(/\d+(\.\d+)?/g) ?? []).map(Number);
      if (r !== undefined && gr !== undefined && b !== undefined) c.setRGB(r / 255, gr / 255, b / 255, THREE.SRGBColorSpace);
    }
    return c;
  }, [wrapper]);
  const backdrop = useCallback(() => (scene.background instanceof THREE.Color ? scene.background : null), [scene]);
  /* 📐 The top view lands ON the 2D plan's room box, measured on screen (owner walk, 4 Dec: a fitted guess drew the room
     ~25 % bigger than the plan, so the cross-fade jumped). Its width gives the scale, its centre the offset — so the
     2D plan's own zoom and pan are matched too. With no box on screen, the room is fitted to the canvas.
     🧭 On a grown free board the 2D box is only part of the 3D room, off its centre: the scale and the pan are read
     against that box (`planBox`, `topPoseOnPlan`), never the grown room, or the top view lands small and shifted. */
  const topPose = useCallback((): GlidePose => {
    const { room: r, planBox: pb, size: sz } = live.current;
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 42;
    const w = wrapper();
    const box = (w?.parentElement ?? document).querySelector(roomBox);
    if (box) {
      const onPlan = topPoseOnPlan(box.getBoundingClientRect(), gl.domElement.getBoundingClientRect(), pb ?? { w: r.w, d: r.d, centre: { x: 0, z: 0 } }, fov);
      if (onPlan) return { az: 0, pol: 0, dist: onPlan.dist, target: new THREE.Vector3(onPlan.target.x, 0, onPlan.target.z) };
    }
    return { az: 0, pol: 0, dist: topViewDistance(r, sz.width, sz.height, fov), target: new THREE.Vector3(0, 0, 0) };
  }, [camera, gl, wrapper, roomBox]);

  const start = useCallback(
    (ask: { dir: 'in' | 'out'; fresh: boolean }) => {
      const { rest: restAt, restTarget: restAim, reduced: red, controls: ctl } = live.current;
      const w = wrapper();
      const bg = backdrop();
      if (bg && !run.current) dark.current = bg.clone(); // the room's own backdrop (Build or Play), read at rest
      const top = topPose();
      const sz = live.current.size;
      const restPose = poseOf(restAt(sz.width / Math.max(1, sz.height)), restAim ? restAim() : new THREE.Vector3(0, 0.5, 0));
      if (red) {
        // Reduced motion: a cut, both ways.
        run.current = null;
        glidingRef.current = false;
        seatGlide.heights = [1, 1, 1, 1];
        RISE_GROUPS.forEach((set, i) => set.forEach((g) => applyRise(i as GlideLayer, g)));
        if (w) w.style.opacity = '';
        if (ask.dir === 'out') window.dispatchEvent(new CustomEvent(SEAT_GLIDE_LANDED_EVENT));
        return;
      }
      const fresh = ask.dir === 'in' && ask.fresh;
      if (fresh) seatGlide.heights = [GLIDE_FLAT, GLIDE_FLAT, GLIDE_FLAT, GLIDE_FLAT];
      const from = fresh ? top : poseOf(camera.position, ctl?.target ?? new THREE.Vector3(0, 0.5, 0));
      const to = ask.dir === 'in' ? restPose : top;
      const turn = shortestTurn(to.az - from.az);
      const fadeFrom = w ? (w.style.opacity === '' ? 1 : Number(w.style.opacity)) : 1;
      if (ctl) ctl.enabled = false;
      run.current = {
        dir: ask.dir,
        t0: performance.now(),
        from,
        to,
        turn,
        heights: [...seatGlide.heights],
        fadeFrom: Number.isFinite(fadeFrom) ? fadeFrom : 1,
        bgFrom: fresh ? cream() : (bg?.clone() ?? cream()),
        camMs: ask.dir === 'in' ? GLIDE_IN.cameraMs : outCameraMs(Math.abs(from.az) > 0.02),
      };
      glidingRef.current = true;
      invalidate();
    },
    [camera, wrapper, backdrop, cream, topPose, glidingRef, invalidate],
  );

  useLayoutEffect(() => {
    const first = takeSeatGlide();
    if (first) start(first);
    const onAsk = () => {
      const ask = takeSeatGlide();
      if (ask) start(ask);
    };
    window.addEventListener(SEAT_GLIDE_EVENT, onAsk);
    return () => {
      window.removeEventListener(SEAT_GLIDE_EVENT, onAsk);
      glidingRef.current = false;
      seatGlide.heights = [1, 1, 1, 1];
    };
  }, [start, glidingRef]);

  useFrame(() => {
    const g = run.current;
    if (!g) return;
    const t = performance.now() - g.t0;
    // On the way back the 2D plan re-reads and may settle a frame later: keep aiming at where its room box is now.
    if (g.dir === 'out') g.to = topPose();
    const p = glideEase(Math.min(1, t / g.camMs));
    // Camera: one spherical path around a moving target; the turn takes the shortest way round.
    const az = g.from.az + g.turn * p;
    const pol = g.from.pol + (g.to.pol - g.from.pol) * p;
    const dist = g.from.dist + (g.to.dist - g.from.dist) * p;
    const tgt = g.from.target.clone().lerp(g.to.target, p);
    const sp = Math.sin(pol);
    camera.position.set(tgt.x + dist * sp * Math.sin(az), tgt.y + dist * Math.cos(pol), tgt.z + dist * sp * Math.cos(az));
    camera.up.set(-Math.sin(az), 0, -Math.cos(az)); // north stays up, even looking straight down
    camera.lookAt(tgt);
    // Layers.
    for (let i = 0; i < 4; i++) {
      const { delayMs, durMs } = layerTiming(g.dir, i as GlideLayer);
      const k = glideEase((t - delayMs) / durMs);
      const goal = g.dir === 'in' ? 1 : GLIDE_FLAT;
      const h0 = g.heights[i] ?? 1;
      seatGlide.heights[i] = h0 + (goal - h0) * k;
    }
    RISE_GROUPS.forEach((set, i) => set.forEach((grp) => applyRise(i as GlideLayer, grp)));
    // The 3D layer over the 2D plan, and the backdrop.
    const w = wrapper();
    const bg = backdrop();
    if (g.dir === 'in') {
      const f = glideEase(t / GLIDE_IN.fadeMs);
      if (w) w.style.opacity = String(g.fadeFrom + (1 - g.fadeFrom) * f);
      if (bg && dark.current) bg.copy(g.bgFrom).lerp(dark.current, p);
    } else {
      const f = glideEase((t - (g.camMs - GLIDE_OUT.fadeLeadMs)) / GLIDE_OUT.fadeMs);
      if (w) w.style.opacity = String(g.fadeFrom * (1 - f));
      if (bg) bg.copy(g.bgFrom).lerp(cream(), p);
    }
    if (scene.fog && bg) scene.fog.color.copy(bg);
    invalidate();

    if (g.dir === 'in' && t >= GLIDE_IN_TOTAL_MS) {
      run.current = null;
      glidingRef.current = false;
      seatGlide.heights = [1, 1, 1, 1];
      RISE_GROUPS.forEach((set, i) => set.forEach((grp) => applyRise(i as GlideLayer, grp)));
      if (w) w.style.opacity = '';
      if (bg && dark.current) bg.copy(dark.current);
      if (scene.fog && dark.current) scene.fog.color.copy(dark.current);
      camera.up.set(0, 1, 0);
      camera.lookAt(g.to.target);
      const ctl = live.current.controls;
      if (ctl) {
        ctl.target.copy(g.to.target);
        ctl.enabled = true; // drei's OrbitControls picks the new target up on its next frame
      }
    } else if (g.dir === 'out' && t >= g.camMs + GLIDE_OUT.doneAfterMs) {
      run.current = null;
      glidingRef.current = false;
      if (w) w.style.opacity = '0';
      window.dispatchEvent(new CustomEvent(SEAT_GLIDE_LANDED_EVENT));
    }
  });
  return null;
}
