/**
 * 🪑👗 carmina-look-stage — the guest's look preview (approved drawing v8 `preview()`): its own small renderer, the same
 * chiavari chair and figure as the room, seen from the side so the whole outfit shows, shoes too. It draws live while
 * the look sheet is open and snaps still pictures for the outfit tiles. Plain three.js (no React tree), made once per
 * sheet and disposed with it. It shows only: it writes nothing.
 *
 * HAIR, CLOSE: the live view wears the cut grown as strips (`lookHairStrips`, owner 3 Dec: "wire it into the look
 * sheet") over its shell, darker, so a guest who pinches in sees locks, not a cap. A cut is grown once per sheet
 * (~0.1–0.3 s), just after the shell first draws, then kept: switching back to it is instant. The outfit tiles (small)
 * and the room (100 guests) keep the shells.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { SeatLook } from '@/lib/seat-plan-look';
import { CARMINA_COLOUR, applyCarminaEnv, carminaTheme, makeCarminaMaterials, type CarminaMaterials } from '@/lib/seat-plan-carmina/materials';
import { hairStripMeshes, lookHairStrips, makeHairStripMaterial } from '@/lib/seat-plan-carmina/hair-cards';
import { chairFrameGeometry, cushionGeometry } from '@/lib/seat-plan-carmina/room';
import { buildCarminaCrowd, disposeCarminaCrowd, type CarminaFigs } from '@/lib/seat-plan-carmina/figs';

export type CarminaLookStage = {
  set: (look: SeatLook) => void;
  snap: (look: SeatLook, w: number, h: number) => string;
  live: () => void;
  stop: () => void;
  theme: (dark: boolean) => void;
  dispose: () => void;
};

export function createCarminaLookStage(canvas: HTMLCanvasElement, figs: CarminaFigs, opts: { chair?: 'gold' | 'wood'; dark?: boolean } = {}): CarminaLookStage {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  const mats: CarminaMaterials = makeCarminaMaterials({ maxAniso: r.capabilities.getMaxAnisotropy(), phone: true });
  const sc = new THREE.Scene(), pm = new THREE.PMREMGenerator(r);
  sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8a7a6a, 0.5), key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(-4, 9, 6);
  sc.add(hemi, key);
  const cam = new THREE.PerspectiveCamera(35, 1, 0.05, 40);
  /* a soft light from where you look, so the figure reads */
  const fill = new THREE.DirectionalLight(0xffffff, 0.9);
  fill.position.set(0.4, 0.6, 1);
  cam.add(fill);
  sc.add(cam);
  const frameGeo = chairFrameGeometry(), cushionGeo = cushionGeometry();
  sc.add(new THREE.Mesh(frameGeo, opts.chair === 'wood' ? mats.wood : mats.gold), new THREE.Mesh(cushionGeo, mats.cushion));
  const seat = new THREE.Matrix4();
  let crowd: THREE.Group | null = null;
  /* the strips' two passes (the solid body, then the soft tips) */
  const stripMats = [makeHairStripMaterial(CARMINA_COLOUR.hairSheen, 'solid'), makeHairStripMaterial(CARMINA_COLOUR.hairSheen, 'soft')] as const;
  /** Draw a look; with `strips`, its hair as strips when that cut is grown. Returns the cut still to grow, if any. */
  const draw = (look: SeatLook, strips: boolean) => {
    if (crowd) { sc.remove(crowd); disposeCarminaCrowd(crowd); }
    const hair = strips ? lookHairStrips(look, figs) : null;
    const geo = hair?.ready() ? hair.grow() : null;
    crowd = buildCarminaCrowd([seat], [look], figs, mats, hair && geo ? (_look, pieces) => hair.pieces(pieces) : undefined);
    if (hair && geo) for (const m of hairStripMeshes(geo, stripMats, hair.colour, hair.frame)) crowd.add(m);
    sc.add(crowd);
    return hair && !hair.ready() ? hair : null;
  };
  let shown: SeatLook | null = null, growing: ReturnType<typeof setTimeout> | null = null;
  const set = (look: SeatLook) => {
    shown = look;
    if (growing !== null) clearTimeout(growing);
    growing = null;
    const todo = draw(look, true);
    /* the shell draws now; the strips replace it once grown (after this frame, so a pick never waits on them) */
    if (todo) growing = setTimeout(() => { growing = null; todo.grow(); if (shown === look) draw(look, true); }, 50);
  };
  const ctl = new OrbitControls(cam, canvas);
  ctl.enableDamping = true;
  ctl.enablePan = false;
  /* pinch where you look: on the hair, it comes close (the strips are made for it) */
  ctl.zoomToCursor = true;
  ctl.maxPolarAngle = Math.PI / 2.08;
  const size = (w: number, h: number) => { r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  /* the side frame: the whole sit (hips on the cushion, back to the chair, feet down) */
  const frame = (aspect: number, tile = false) => {
    const target = new THREE.Vector3(0, 0.74, 0.14), pos = new THREE.Vector3(1.55, 1.3, 2.2);
    /* a tile is the figure filling a small square (the drawing's outfit tiles); the live view keeps the whole sit */
    if (tile) pos.sub(target).multiplyScalar(0.62).add(target);
    else if (aspect < 1) pos.sub(target).multiplyScalar(1.3).add(target);
    cam.position.copy(pos); ctl.target.copy(target); ctl.minDistance = 0.3; ctl.maxDistance = pos.distanceTo(target) * 2.5; ctl.update();
  };
  const theme = (dark: boolean) => {
    const t = carminaTheme(dark);
    r.setClearColor(new THREE.Color(t.stage), 1);
    r.toneMappingExposure = t.exposure;
    key.color.set(t.key.color); key.intensity = t.key.intensity;
    hemi.color.set(t.hemi.sky); hemi.intensity = t.hemi.intensity;
    applyCarminaEnv(mats, t.env, t.shadeOpacity);
  };
  theme(Boolean(opts.dark));
  let running = false;
  return {
    set,
    snap(look, w, h) { draw(look, false); size(w, h); frame(w / h, true); r.render(sc, cam); return canvas.toDataURL('image/png'); },
    live() {
      size(canvas.clientWidth || 320, canvas.clientHeight || 200);
      frame((canvas.clientWidth || 320) / (canvas.clientHeight || 200));
      if (running) return;
      running = true;
      const tick = () => { if (!running) return; requestAnimationFrame(tick); ctl.update(); r.render(sc, cam); };
      tick();
    },
    stop() { running = false; },
    theme,
    dispose() {
      running = false;
      shown = null;
      if (growing !== null) clearTimeout(growing);
      if (crowd) disposeCarminaCrowd(crowd);
      for (const m of stripMats) m.dispose();
      ctl.dispose(); frameGeo.dispose(); cushionGeo.dispose(); pm.dispose(); r.dispose();
    },
  };
}
