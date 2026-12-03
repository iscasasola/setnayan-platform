'use client';

/**
 * 💇 /dev/seat-plan-3d-lab?view=hair&fig=female|male — every hair style of the seat plan's guests, each head seen from the
 * front, three-quarters and the back (the way the owner's haircut references are laid out). The SHIPPED pieces draw it:
 * `loadCarminaFigs` → `buildCarminaCrowd` with the room's own materials; one renderer, stills only. Dev only; writes nothing.
 * When every still is drawn the page sets `data-hair-lab="done"` (the shot script waits for it).
 */
import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SEAT_HAIRS, SEAT_HAIR_OWN_FRINGE, SEAT_SKIN_UNDERTONES, bangsOf, defaultSeatLook, type SeatLook } from '@/lib/seat-plan-look';
import { CARMINA_COLOUR, applyCarminaEnv, carminaTheme, makeCarminaMaterials } from '@/lib/seat-plan-carmina/materials';
import { hairStripMeshes, lookHairStrips, makeHairStripMaterial } from '@/lib/seat-plan-carmina/hair-cards';
import { buildCarminaCrowd, disposeCarminaCrowd, loadCarminaFigs } from '@/lib/seat-plan-carmina/figs';

const VIEWS = [
  ['Front', 0],
  ['Three-quarter', 0.9],
  ['Back', Math.PI],
] as const;

type Row = { hair: string; bangs: string; shots: string[] };

export function HairLab({ fig }: { fig: 'female' | 'male' }) {
  const [rows, setRows] = useState<Row[] | 'failed' | null>(null);
  useEffect(() => {
    let live = true;
    void loadCarminaFigs()
      .then((figs) => {
        const canvas = document.createElement('canvas');
        const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
        r.setSize(240, 240, false);
        r.outputColorSpace = THREE.SRGBColorSpace;
        r.toneMapping = THREE.ACESFilmicToneMapping;
        const mats = makeCarminaMaterials({ maxAniso: 1, phone: true });
        const t = carminaTheme(false);
        r.setClearColor(new THREE.Color(t.stage), 1);
        r.toneMappingExposure = t.exposure;
        applyCarminaEnv(mats, t.env, t.shadeOpacity);
        const sc = new THREE.Scene(), pm = new THREE.PMREMGenerator(r);
        sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
        const key = new THREE.DirectionalLight(t.key.color, t.key.intensity);
        key.position.set(-4, 9, 6);
        sc.add(new THREE.HemisphereLight(t.hemi.sky, 0x8a7a6a, t.hemi.intensity), key);
        const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 20);
        const fill = new THREE.DirectionalLight(0xffffff, 0.9);
        fill.position.set(0.4, 0.6, 1);
        cam.add(fill);
        sc.add(cam);
        const role = fig === 'female' ? 'guestw' : 'guestm';
        const target = new THREE.Vector3(0, fig === 'female' ? 1.27 : 1.28, 0.06);
        const out: Row[] = [];
        for (const hair of SEAT_HAIRS[fig === 'female' ? 'w' : 'm']) {
          // A darker skin so the hair reads dark, as in the references; a cut with its own fringe wears no bangs pick.
          const bangs = SEAT_HAIR_OWN_FRINGE.includes(hair) ? 'None' : bangsOf(role)[0]![0];
          const look: SeatLook = { ...defaultSeatLook(role), hair, bangs, skin: { u: SEAT_SKIN_UNDERTONES[0]!, d: 2 } };
          const crowd = buildCarminaCrowd([new THREE.Matrix4()], [look], figs, mats);
          sc.add(crowd);
          const shots = VIEWS.map(([, a]) => {
            cam.position.set(target.x + Math.sin(a) * 0.72, target.y + 0.04, target.z + Math.cos(a) * 0.72);
            cam.lookAt(target);
            r.render(sc, cam);
            return canvas.toDataURL('image/png');
          });
          sc.remove(crowd);
          disposeCarminaCrowd(crowd);
          out.push({ hair, bangs, shots });
        }
        r.dispose();
        if (live) setRows(out);
      })
      .catch(() => live && setRows('failed'));
    return () => {
      live = false;
    };
  }, [fig]);
  if (rows === 'failed') return <main className="p-4 text-sn-14">Couldn&rsquo;t load the figures.</main>;
  if (!rows) return <main className="p-4 text-sn-14">Drawing the hair…</main>;
  return (
    <main className="grid grid-cols-2 gap-3 p-3" data-hair-lab="done" data-hair-fig={fig}>
      {rows.map((row) => (
        <figure key={row.hair} className="sn-frame p-2" data-hair={row.hair}>
          <div className="grid grid-cols-3 gap-1">
            {row.shots.map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element -- a dev lab's own canvas stills (data URLs)
              <img key={VIEWS[i]![0]} src={src} alt={`${row.hair}, ${VIEWS[i]![0]}`} width={240} height={240} />
            ))}
          </div>
          <figcaption className="pt-1 text-sn-13 font-bold text-ink">{row.hair}</figcaption>
        </figure>
      ))}
    </main>
  );
}

/**
 * 💇 /dev/seat-plan-3d-lab?view=cards&fig=female|male — every cut as the look sheet's close-up draws it: grown as strips
 * (`lookHairStrips`) over a darker shell, the same pieces and two strip materials the look stage uses; four sides. The
 * first row is Curtain flow as the room draws it (one shell), to compare. Dev only; writes nothing. Sets
 * `data-hair-lab="done"` when every still is drawn.
 */
const CARD_VIEWS = [
  ['Front', 0],
  ['Three-quarter', 0.75],
  ['Side', Math.PI / 2],
  ['Back', Math.PI],
] as const;

export function HairCardsLab({ fig }: { fig: 'female' | 'male' }) {
  const [rows, setRows] = useState<Array<{ name: string; note: string; shots: string[] }> | 'failed' | null>(null);
  useEffect(() => {
    let live = true;
    void loadCarminaFigs()
      .then((figs) => {
        const canvas = document.createElement('canvas');
        const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
        r.setSize(300, 300, false);
        r.outputColorSpace = THREE.SRGBColorSpace;
        r.toneMapping = THREE.ACESFilmicToneMapping;
        const mats = makeCarminaMaterials({ maxAniso: 1, phone: true });
        const t = carminaTheme(false);
        r.setClearColor(new THREE.Color(t.stage), 1);
        r.toneMappingExposure = t.exposure;
        applyCarminaEnv(mats, t.env, t.shadeOpacity);
        const sc = new THREE.Scene(), pm = new THREE.PMREMGenerator(r);
        sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
        const key = new THREE.DirectionalLight(t.key.color, t.key.intensity);
        key.position.set(-4, 9, 6);
        sc.add(new THREE.HemisphereLight(t.hemi.sky, 0x8a7a6a, t.hemi.intensity), key);
        const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 20);
        const fill = new THREE.DirectionalLight(0xffffff, 0.9);
        fill.position.set(0.4, 0.6, 1);
        cam.add(fill);
        sc.add(cam);
        const stripMats = [makeHairStripMaterial(CARMINA_COLOUR.hairSheen, 'solid'), makeHairStripMaterial(CARMINA_COLOUR.hairSheen, 'soft')] as const;
        const role = fig === 'female' ? 'guestw' : 'guestm';
        const skin = { u: SEAT_SKIN_UNDERTONES[0]!, d: 2 };
        const shoot = (long: boolean) => {
          const target = new THREE.Vector3(0, long ? 1.2 : 1.28, 0.04), dist = long ? 0.95 : 0.66;
          return CARD_VIEWS.map(([, a]) => {
            cam.position.set(target.x + Math.sin(a) * dist, target.y + 0.05, target.z + Math.cos(a) * dist);
            cam.lookAt(target);
            r.render(sc, cam);
            return canvas.toDataURL('image/png');
          });
        };
        const out: Array<{ name: string; note: string; shots: string[] }> = [];
        if (fig === 'male') {
          const shell = buildCarminaCrowd([new THREE.Matrix4()], [{ ...defaultSeatLook('guestm'), hair: 'Curtain flow', bangs: 'None', skin }], figs, mats);
          sc.add(shell);
          out.push({ name: 'Curtain flow · the room (one shell)', note: 'as every table draws it', shots: shoot(false) });
          sc.remove(shell);
          disposeCarminaCrowd(shell);
        }
        const looks: SeatLook[] = SEAT_HAIRS[fig === 'female' ? 'w' : 'm'].map((hair) => ({ ...defaultSeatLook(role), hair, bangs: 'None', skin }));
        looks.push({ ...defaultSeatLook(role), hair: fig === 'female' ? 'Long straight' : 'Short crop', bangs: bangsOf(role)[fig === 'female' ? 2 : 1]![0], skin });
        for (const look of looks) {
          const ls = lookHairStrips(look, figs);
          const t0 = performance.now();
          const geo = ls?.grow() ?? null;
          const ms = performance.now() - t0;
          const grp = buildCarminaCrowd([new THREE.Matrix4()], [look], figs, mats, ls && geo ? (_l, ps) => ls.pieces(ps) : undefined);
          if (ls && geo) for (const m of hairStripMeshes(geo, stripMats, ls.colour, ls.frame)) grp.add(m);
          sc.add(grp);
          const long = /Long|Half-up|Ponytail|Pigtails/.test(look.hair);
          out.push({
            name: `${look.hair}${look.bangs !== 'None' ? ` · ${look.bangs}` : ''}`,
            note: geo ? `${(geo.index!.count / 3).toLocaleString('en-PH')} triangles, grown in ${Math.round(ms)} ms` : 'a shell (stubble)',
            shots: shoot(long),
          });
          sc.remove(grp);
          for (const c of grp.children) if (c instanceof THREE.InstancedMesh) c.dispose();
        }
        for (const m of stripMats) m.dispose();
        r.dispose();
        if (live) setRows(out);
      })
      .catch(() => live && setRows('failed'));
    return () => {
      live = false;
    };
  }, [fig]);
  if (rows === 'failed') return <main className="p-4 text-sn-14">Couldn&rsquo;t load the figures.</main>;
  if (!rows) return <main className="p-4 text-sn-14">Growing the hair…</main>;
  return (
    <main className="grid gap-3 p-3" data-hair-lab="done">
      {rows.map((row) => (
        <figure key={row.name} className="sn-frame p-2">
          <div className="grid grid-cols-4 gap-1">
            {row.shots.map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element -- a dev lab's own canvas stills (data URLs)
              <img key={CARD_VIEWS[i]![0]} src={src} alt={`${row.name}, ${CARD_VIEWS[i]![0]}`} width={300} height={300} />
            ))}
          </div>
          <figcaption className="pt-1 text-sn-13 font-bold text-ink">
            {row.name} <span className="font-normal text-ink-soft">· {row.note}</span>
          </figcaption>
        </figure>
      ))}
    </main>
  );
}
