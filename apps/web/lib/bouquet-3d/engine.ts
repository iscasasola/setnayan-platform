// @ts-nocheck
/**
 * 💐 THE BOUQUET STUDIO ENGINE — the approved Bouquet Maker prototype (P5: the flowers, the arrangement, the wrap, the
 * hand and the stand), ported into the app. Owner, 22 Dec 2026: *"keep building the next versions of the makers"*;
 * plan specs BOUQUET_MAKER_PLAN_2026-12-22, phase B1 (admin only, not on sale).
 *
 * What makes it look like the prototype, kept as the prototype has it:
 *   · every petal its own sheet on its own nested shell (no two petals cross or flicker), each kind of flower modelled
 *     once and placed many times (instanced), with the prototype's levels of detail: a bloom far from the camera is
 *     drawn coarse, picked only when the view changes (`lodPick`) — so a full bouquet stays light on a phone;
 *   · the bag maker's (B4) stage: the studio light from ONE reflection picture made in code, sky light plus one key, the
 *     quiet stand with its faint reflection (a stencil pass), the satin, the lace and the hand;
 *   · one real shadow from the key light, made only when the bouquet changes, never per frame.
 *
 * What changed from the prototype, and only this: the page's own panel, buttons and sample data are gone. The design
 * comes in through `show(config, view)` (`BouquetConfig`, lib/bouquet-config.ts — the prototype's own `S`, field for
 * field) and the catalogue is that file's (`BQ_*`); `show` hands back what was built (the counts for the recipe). The
 * floor print is the ONE maker branding's picture handed in with `setFloorPrint` (lib/maker-brand.ts: the shop's own
 * logo, or the Setnayan mark), the canvas is the app's, the pixel ratio follows the phone budget, and the loop stops on
 * `dispose`. The prototype's shadow "keep" (a bloom in shade keeps 30% of the key) rewrote three's shared light chunk;
 * here it is the key light's own `shadow.intensity` — the same sum, and no other 3D view in the app is touched.
 * Render on change only: at most 30 fps while something moves, about 4 fps once idle.
 *
 * `// @ts-nocheck`: like `lib/bag-3d/engine.ts`, this is the verified prototype ported working-as-is; typing its
 * geometry would risk changing what was approved. The public surface is typed in `./types.ts`.
 *
 * Loaded only through `bouquet-figure-3d.tsx` (`next/dynamic`, ssr off), so three.js never reaches a page that does
 * not open a bouquet in 3D. It reads and writes nothing.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PHONE_3D } from '@/lib/phone-gpu-budget';
import { BQ_FLOWERS, BQ_FOCAL, BQ_GREENS, BQ_PAL, BQ_SHAPES } from '@/lib/bouquet-config';

/** The phone's pixel-ratio cap (the makers' phone budget). */
const PHONE_DPR = PHONE_3D.dprMax;

export function mountBouquetStudio(canvas, opts) { /* typed as MountBouquetStudio in ./types.ts */
  const PI = Math.PI, TAU = PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const f1 = v => String(Math.round(v * 10) / 10);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  /* ═══ catalogue (a sample library; in the app only what the florist has put in their library shows) ═══ */
  const FAB = {
    duchess: { n: 'Duchess satin', why: 'Heavy satin with a soft, deep lustre.', r: .4, sh: .35, sr: .35, b: .1, cm: 2, env: .9, an: .4, band: [.42, 14] },
    satin: { n: 'Satin', why: 'Smooth and glossy.', r: .26, sh: .3, sr: .3, b: .06, cm: 2, env: 1.1, an: .6, band: [.55, 46] },
    mikado: { n: 'Mikado', why: 'Firm silk blend with a broad, quiet sheen.', r: .52, sh: .4, sr: .5, b: .4, cm: 2.5, env: .65, an: .2, band: [.24, 6] },
    crepe: { n: 'Crepe', why: 'Matte and smooth.', r: .88, sh: .1, sr: .8, b: .7, cm: 2.5, env: .25 },
    velvet: { n: 'Velvet', why: 'Deep pile: rich colour, glowing at the edges.', r: 1, sh: 1, sr: .45, b: .5, cm: 2.5, env: .1, dark: .72 },
    lace: { n: 'Lace', why: 'Lace all over: the pattern is the fabric.', r: .8, sh: .2, sr: .7, b: 1.6, cm: 10, env: .3 },
    sequin: { n: 'Sequin', why: 'Covered in tiny sequins.', r: .26, m: .6, b: 1.4, cm: 2.8, env: 1.3 },
    pina: { n: 'Piña', why: 'Pineapple fibre: fine and crisp, with a soft natural sheen.', r: .6, sh: .35, sr: .5, b: .9, cm: 3, env: .45 },
    jusi: { n: 'Jusi', why: 'Silk blend: a little softer than piña.', r: .62, sh: .3, sr: .55, b: .7, cm: 3, env: .4 },
    abaca: { n: 'Abaca', why: 'New card. Open abaca weave, dry and stiff.', r: .92, b: 2.2, cm: 3.2, env: .2, nat: '#d8c193', fresh: true },
    banig: { n: 'Banig weave', why: 'New card. Flat strips woven over and under, like a mat.', r: .7, b: 3, cm: 3.2, env: .35, nat: '#d9bd7c', fresh: true },
    capiz: { n: 'Capiz', why: 'New card. Thin shell panes with a pearl lustre, for a hard body.', r: .16, b: .8, cm: 5, env: 1.2, nat: '#f4efe6', fresh: true } };
  const METALS = { gold: ['Gold', '#e8cb8f'], rose: ['Rose gold', '#e8b6a0'], silver: ['Silver', '#dedfe2'], brass: ['Antique brass', '#b39463'], gun: ['Gunmetal', '#5c5d63'] };
  /* the flowers, greens and shapes: the app's one catalogue (lib/bouquet-config.ts), the prototype's own objects */
  const PAL = BQ_PAL, FOCAL = BQ_FOCAL, FLOWERS = BQ_FLOWERS, GREENS = BQ_GREENS, SHAPES = BQ_SHAPES;

  /* ═══ the design: handed in by show() (`BouquetConfig`, the prototype's `S` field for field) ═══ */
  let S = null; const UI = { view: 'stand', cam: null, spin: false };
  const colOf = k => (PAL[k] ? PAL[k][0] : k);

  /* ═══ geometry helpers, from the gown maker (v212 Matching pieces), as the bag maker has them ═══ */
  /* ═══ geometry helpers, from the gown maker (v212 Matching pieces) ═══ */
  function mxGrid(nu, nv, f, wrapU) {   // a parametric surface: f(u, v) → [x, y, z]; nu × nv vertices, u wraps if asked (no seam in the shading)
    const P = [], I = [], G = [], cu = wrapU ? nu : nu - 1; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const u = wrapU ? i / nu : i / (nu - 1), v = j / (nv - 1); P.push(...f(u, v, i, j)); G.push(u, v); }
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < cu; i++) { const a = j * nu + i, b = j * nu + (i + 1) % nu, c = a + nu, d = b + nu; I.push(a, c, b, b, c, d); }
    return { P, I, G }; }
  const mxSp = (w, m) => Math.sign(w) * Math.pow(Math.abs(w), m);
  function mxBlob(A, H, C, e, shape, res) {   // a rounded box (superellipsoid), centred, in cm; shape(x, y, z) may bend it (a purse's taper, a pillowed front)
    return mxGrid(res ? res[0] : 32, res ? res[1] : 18, (u, v) => { const th = u * TAU, ph = (v - 0.5) * Math.PI, cp = Math.cos(ph), sp = Math.sin(ph); let x = A * mxSp(cp, e) * mxSp(Math.cos(th), e), y = H * mxSp(sp, e), z = C * mxSp(cp, e) * mxSp(Math.sin(th), e); return shape ? shape(x, y, z) : [x, y, z]; }, true); }
  function mxJoin(parts) { const P = [], I = [], G = []; for (const p of parts) { const o = P.length / 3; for (const x of p.P) P.push(x); for (const i of p.I) I.push(i + o); for (const g of (p.G || new Array(p.P.length / 3 * 2).fill(-1))) G.push(g); } return { P, I, G }; }
  function mxXf(p, f) { const P = p.P.slice(); for (let i = 0; i < P.length; i += 3) { const r = f(P[i], P[i + 1], P[i + 2]); P[i] = r[0]; P[i + 1] = r[1]; P[i + 2] = r[2]; } return { P, I: p.I, G: p.G, cm: p.cm }; }
  function mxTube(path, B2, N2, W, Th, closed, M2 = 10, E = [.45, .7]) {   // a band along a path: its width runs along B2[k], its thickness along N2[k]; a soft-cornered section. G is in cm here (round the section, along the path)
    const P = [], I = [], G = [], n = path.length; let L = 0; const s = [0]; for (let k = 1; k < n; k++) { L += Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1], path[k][2] - path[k - 1][2]); s.push(L); }
    for (let k = 0; k < n; k++) { const p = path[k], b = B2[k], nn = N2[k], w = Array.isArray(W) ? W[k] : W, t = Array.isArray(Th) ? Th[k] : Th;
      for (let i = 0; i < M2; i++) { const a = i / M2 * TAU, cx = mxSp(Math.cos(a), E[0]) * w / 2, cy = mxSp(Math.sin(a), E[1]) * t / 2; P.push(p[0] + b[0] * cx + nn[0] * cy, p[1] + b[1] * cx + nn[1] * cy, p[2] + b[2] * cx + nn[2] * cy); G.push(i / M2 * (w + t) * 1.7, s[k]); } }
    const segs = closed ? n : n - 1; for (let k = 0; k < segs; k++) { const a = k * M2, b = ((k + 1) % n) * M2; for (let i = 0; i < M2; i++) { const j = (i + 1) % M2; I.push(a + i, a + j, b + i, a + j, b + j, b + i); } }
    if (!closed) for (const k of [0, n - 1]) { const c = P.length / 3; P.push(...path[k]); G.push(0, s[k]); for (let i = 0; i < M2; i++) { const a = k * M2 + i, b = k * M2 + (i + 1) % M2; if (k) I.push(c, a, b); else I.push(c, b, a); } }
    return { P, I, G, cm: true }; }
  const V3 = p => new THREE.Vector3(p[0], p[1], p[2]);
  function curvePts(ctrl, n, closed) { const c = new THREE.CatmullRomCurve3(ctrl.map(V3), !!closed, 'centripetal'), pts = c.getSpacedPoints(n); if (closed) pts.pop(); return pts; }
  function frames(pts, closed) {   // a frame carried along a path without twisting: the tangent, and two directions across it
    const n = pts.length, T = [], B = [], N = []; for (let k = 0; k < n; k++) { const a = pts[closed ? (k + n - 1) % n : Math.max(0, k - 1)], b = pts[closed ? (k + 1) % n : Math.min(n - 1, k + 1)]; T.push(b.clone().sub(a).normalize()); }
    let b0 = new THREE.Vector3(1, 0, 0); if (Math.abs(T[0].x) > .9) b0.set(0, 0, 1);
    for (let k = 0; k < n; k++) { b0 = b0.clone().addScaledVector(T[k], -b0.dot(T[k])).normalize(); B.push(b0); N.push(new THREE.Vector3().crossVectors(T[k], b0).normalize()); }
    return { T, B, N }; }
  function tubeAlong(ctrl, W, Th, o = {}) { const pts = o.raw ? ctrl.map(V3) : curvePts(ctrl, o.n || 24, o.closed), F = frames(pts, o.closed), arr = v => [v.x, v.y, v.z];
    return mxTube(pts.map(arr), (o.B ? pts.map(() => o.B) : F.B.map(arr)), (o.B ? F.T.map(t => arr(new THREE.Vector3().crossVectors(t, V3(o.B)).normalize())) : F.N.map(arr)), W, Th, !!o.closed, o.M || 8, o.E); }
  const rotZ = (p, a, at) => { const c = Math.cos(a), s = Math.sin(a); return mxXf(p, (x, y, z) => [at[0] + x * c - y * s, at[1] + x * s + y * c, at[2] + z]); };

  /* ═══ the 3D stage ═══ */
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: true, preserveDrawingBuffer: !!opts.still, powerPreference: opts.phone ? 'low-power' : 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.phone ? PHONE_DPR : 2)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12; renderer.setClearColor(0x000000, 0);   // B2: the backdrop is the stage's own soft gradient, behind a clear canvas
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 3000); camera.position.set(30, 30, 90);
  const controls = new OrbitControls(camera, renderer.domElement); controls.enablePan = false; controls.minPolarAngle = .15; controls.maxPolarAngle = PI * .56; controls.autoRotateSpeed = 3;
  /* The house phone rule: no extra lights, no post-processing. Sky light + one key (the earlier makers' own rig);
     the hardware's shine comes from ONE reflection picture, made here in code and baked once (as the ring plan). */
  /* the rig: sky light + one key, as before. The mirror world (the stand's reflection) and the stencil pass get the same rig, turned upside down for the mirror */
  const scene = new THREE.Scene(), mirrorScene = new THREE.Scene(), maskScene = new THREE.Scene();
  const rig = (scn, sy) => { scn.add(new THREE.HemisphereLight(sy > 0 ? 0xfff8f0 : 0xb3a99c, sy > 0 ? 0xb3a99c : 0xfff8f0, .68)); const key = new THREE.DirectionalLight(0xfff3e4, 1.9); key.position.set(-50, 90 * sy, 70); scn.add(key); };
  rig(scene, 1); rig(maskScene, 1); rig(mirrorScene, -1);
  const canvasTex = (w, h, paint, o = {}) => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); Object.assign(t, o); return t; };
  /* B2: the reflection picture is a photo studio drawn in code. Dim warm walls, a pale floor (the stand), and soft boxes with feathered
     edges: a big key box up front-left where the key light is, a broad overhead, a front fill and two tall strip boxes at the sides.
     On satin they lie as long clean bands; on the frame and the pearls they show as soft windows; the dark walls between give metal its edge. */
  { const eq = canvasTex(1024, 512, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#d9d4cc'); gr.addColorStop(.2, '#8d877e'); gr.addColorStop(.38, '#4a4540'); gr.addColorStop(.49, '#3b3733'); gr.addColorStop(.52, '#8e877c'); gr.addColorStop(.62, '#c9c2b6'); gr.addColorStop(1, '#ddd7cd'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      const box = (cx, cy, bw, bh, a, f = .28) => { g.save(); g.shadowColor = `rgba(255,255,255,${a})`; g.shadowBlur = Math.round(Math.min(bw, bh) * f * 2); g.shadowOffsetX = 4 * w; g.fillStyle = '#fff'; for (const dx of [-w, 0, w]) g.fillRect(cx - bw / 2 + dx - 4 * w, cy - bh / 2, bw, bh); g.restore(); };   // the box drawn only as its blurred shadow: a feathered edge on every browser
      box(512, 18, 1100, 60, .75, .5);                 // overhead
      box(.849 * w, .25 * h, 170, 120, 1, .14);         // key box, where the key light is
      box(.70 * w, .33 * h, 130, 70, .7, .2);           // front fill, over the camera
      box(.47 * w, .34 * h, 34, 150, .95, .18);         // strip, right
      box(.985 * w, .34 * h, 30, 140, .85, .18);        // strip, left-back
      box(.20 * w, .3 * h, 90, 90, .35, .3);            // a soft bounce behind
      g.fillStyle = 'rgba(255,236,206,.25)'; g.fillRect(0, .55 * h, w, .45 * h);   // warm card on the floor
    }, { mapping: THREE.EquirectangularReflectionMapping, colorSpace: THREE.SRGBColorSpace });
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = maskScene.environment = pm.fromEquirectangular(eq).texture;
    const fl = canvasTex(1024, 512, (g, w, h) => { g.translate(0, h); g.scale(1, -1); g.drawImage(eq.image, 0, 0); }, { mapping: THREE.EquirectangularReflectionMapping, colorSpace: THREE.SRGBColorSpace });   // the studio upside down, for the mirror world
    mirrorScene.environment = pm.fromEquirectangular(fl).texture; eq.dispose(); fl.dispose(); pm.dispose(); }

  /* ═══ the fabric cards' surfaces: one small tile per card, drawn in code, true to how that cloth is made ═══ */
  function laceArt(g, s, kind, net) {   // one lace repeat: the motif drawn the way that lace is made (corded sprays on net, fine scrolls, or bold flowers joined by bars)
    const wrap = f => { for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) { g.save(); g.translate(dx, dy); f(); g.restore(); } };
    g.lineCap = 'round'; g.lineJoin = 'round';
    if (net && kind !== 'guipure') { g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1; const st = s / 32; g.beginPath(); for (let i = -32; i < 64; i++) { g.moveTo(i * st, 0); g.lineTo(i * st + s, s); g.moveTo(i * st, 0); g.lineTo(i * st - s, s); } g.stroke(); }
    const petal = (x, y, a, L, Wd, fill) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L * .3, -Wd, L * .8, -Wd * .8, L, 0); g.bezierCurveTo(L * .8, Wd * .8, L * .3, Wd, 0, 0); g.fillStyle = fill; g.fill(); g.stroke(); g.restore(); };
    const flower = (x, y, r, n, a0, fill) => { for (let i = 0; i < n; i++) petal(x, y, a0 + i / n * TAU, r, r * .42, fill); g.beginPath(); g.arc(x, y, r * .2, 0, TAU); g.fillStyle = '#fff'; g.fill(); };
    const spray = (x, y, a, L) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L * .3, -L * .25, L * .6, L * .2, L, 0); g.stroke(); for (let i = 1; i < 5; i++) { const t = i / 5; petal(L * t, (i % 2 ? -1 : 1) * L * .04, (i % 2 ? -1 : 1) * .9, L * .22, L * .08, 'rgba(255,255,255,.8)'); } g.restore(); };
    g.strokeStyle = '#fff';
    if (kind === 'alencon') { g.lineWidth = s / 110; wrap(() => { flower(s * .27, s * .3, s * .15, 6, .3, 'rgba(255,255,255,.72)'); flower(s * .76, s * .78, s * .12, 5, 1, 'rgba(255,255,255,.72)'); spray(s * .42, s * .42, .7, s * .3); spray(s * .2, s * .46, 2.2, s * .26); spray(s * .88, s * .66, -1.9, s * .28); spray(s * .62, s * .9, 2.9, s * .24); flower(s * .68, s * .22, s * .06, 5, 0, 'rgba(255,255,255,.8)'); flower(s * .14, s * .84, s * .06, 5, .5, 'rgba(255,255,255,.8)'); }); }
    else if (kind === 'chantilly') { g.lineWidth = s / 190; wrap(() => { for (const [x, y, a] of [[.2, .2, 0], [.7, .45, 2], [.3, .75, 4], [.85, .9, 1]]) { g.beginPath(); for (let t = 0; t < 1; t += .02) { const r = s * .16 * t, an = a + t * 9; g.lineTo(s * x + r * Math.cos(an), s * y + r * Math.sin(an)); } g.stroke(); flower(s * x, s * y, s * .045, 5, a, 'rgba(255,255,255,.55)'); spray(s * x, s * y, a + 1, s * .2); spray(s * x, s * y, a + 3.6, s * .17); } });
      g.lineWidth = s / 130; g.beginPath(); for (let i = 0; i < 8; i++) g.arc((i + .5) * s / 8, s, s / 16, PI, 0); g.stroke(); }
    else { g.lineWidth = s / 60; wrap(() => { for (const [x, y] of [[.25, .25], [.75, .75]]) flower(s * x, s * y, s * .2, 8, .2, 'rgba(255,255,255,.9)'); for (const [x, y] of [[.75, .25], [.25, .75]]) flower(s * x, s * y, s * .1, 6, 0, 'rgba(255,255,255,.9)'); g.beginPath(); for (const [a, b, c, d] of [[.25, .25, .75, .25], [.75, .25, .75, .75], [.75, .75, .25, .75], [.25, .75, .25, .25], [.25, .25, -.25, -.25], [.75, .75, 1.25, 1.25]]) { g.moveTo(s * a, s * b); g.lineTo(s * c, s * d); } g.stroke(); }); } }
  const PAINT = {
    /* satin: a 5-shaft satin weave. Long weft floats lie side by side; each is tied down once, the ties stepping two threads over row by row */
    satin(g, s) { g.fillStyle = '#eeeeee'; g.fillRect(0, 0, s, s); const pt = 4, fl = 5 * 8; for (let r = 0, y = 0; y < s; y += pt, r++) { const v = 236 + Math.floor(rnd() * 9); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, s, pt - 1); g.fillStyle = 'rgba(0,0,0,.09)'; g.fillRect(0, y + pt - 1, s, 1);
        g.fillStyle = 'rgba(0,0,0,.16)'; for (let x = (r * 2 % 5) * 8; x < s; x += fl) g.fillRect(x, y, 3, pt - 1); } },
    /* duchess: the same weave, heavier (8-shaft, thicker threads), with the warp just showing as a faint rib */
    duchess(g, s) { g.fillStyle = '#ececec'; g.fillRect(0, 0, s, s); const pt = 6, fl = 8 * 8; for (let r = 0, y = 0; y < s + pt; y += pt, r++) { const v = 236 + Math.floor(rnd() * 6); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, s, pt - 1); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, y + pt - 1, s, 1); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(0, y + 1, s, 1);
        g.fillStyle = 'rgba(0,0,0,.2)'; for (let x = (r * 3 % 8) * 8; x < s; x += fl) g.fillRect(x, y, 4, pt - 1); } for (let x = 0; x < s; x += 8) { g.fillStyle = 'rgba(0,0,0,.03)'; g.fillRect(x, 0, 1, s); } },
    /* mikado: a firm twill (the diagonal line), with slubs in about a third of the weft */
    mikado(g, s) { g.fillStyle = '#e9e9e9'; g.fillRect(0, 0, s, s); const pt = 4; g.lineWidth = 1.6; for (let d = -s; d < s; d += pt * 2) { g.strokeStyle = 'rgba(0,0,0,.13)'; g.beginPath(); g.moveTo(d, 0); g.lineTo(d + s, s); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.moveTo(d + pt, 0); g.lineTo(d + pt + s, s); g.stroke(); }
      for (let y = 0; y < s; y += pt) { g.fillStyle = `rgba(0,0,0,${.03 + rnd() * .05})`; g.fillRect(0, y + pt - 1, s, 1); if (rnd() < .34) { const x = rnd() * s, L = 40 + rnd() * 150, t = 2 + rnd() * 2; for (const dx of [0, -s]) { g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x + dx, y, L, t); g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x + dx, y + t, L, 1); } } } },
    crepe(g, s) { g.fillStyle = '#ececec'; g.fillRect(0, 0, s, s); for (let i = 0; i < 9000; i++) { g.fillStyle = rnd() < .5 ? 'rgba(255,255,255,.35)' : 'rgba(0,0,0,.09)'; const r = .8 + rnd() * 1.6; g.beginPath(); g.arc(rnd() * s, rnd() * s, r, 0, TAU); g.fill(); } },
    velvet(g, s) { g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, s, s); for (let i = 0; i < 16000; i++) { g.fillStyle = rnd() < .5 ? 'rgba(255,255,255,.3)' : 'rgba(0,0,0,.12)'; g.fillRect(rnd() * s, rnd() * s, 1, 1 + rnd() * 2); } },
    lace(g, s) { g.fillStyle = '#a9a9a9'; g.fillRect(0, 0, s, s); laceArt(g, s, 'alencon', true); },
    sequin(g, s) { g.fillStyle = '#8c8c8c'; g.fillRect(0, 0, s, s); const n = 8, r = s / n * .62; for (let j = n; j >= -1; j--) for (let i = -1; i <= n; i++) { const x = (i + (j & 1 ? .5 : 0)) * s / n, y = j * s / n, v = 150 + Math.floor(((Math.abs(i * 7 + j * 13) % 9) / 8) * 105);
        g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = `rgb(${v},${v},${v})`; g.fill(); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1.2; g.stroke(); g.beginPath(); g.arc(x, y, r * .7, 3.6, 5.2); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2; g.stroke(); g.beginPath(); g.arc(x, y, r * .12, 0, TAU); g.fillStyle = 'rgba(0,0,0,.5)'; g.fill(); } },
    pina(g, s, soft) { g.fillStyle = '#e3e3e3'; g.fillRect(0, 0, s, s); for (const hz of [0, 1]) for (let p = 0; p < s; p += 2 + Math.floor(rnd() * 3)) { const wd = .6 + rnd() * (soft ? 1 : 1.6); g.fillStyle = rnd() < .6 ? `rgba(255,255,255,${.3 + rnd() * .5})` : `rgba(0,0,0,${.05 + rnd() * .12})`; if (hz) g.fillRect(0, p, s, wd); else g.fillRect(p, 0, wd, s); }
      for (let i = 0; i < (soft ? 30 : 12); i++) { const y = rnd() * s, x = rnd() * s; g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(x, y, 14 + rnd() * 50, 2); } },
    jusi(g, s) { PAINT.pina(g, s, true); },
    /* B2, the lining: the same satin with a small woven print (a tonal lattice of tiny four-petal sprigs), the way a bag lining is woven */
    lining(g, s) { PAINT.satin(g, s); const n = 4, c = s / n; g.lineWidth = 2; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + (j & 1 ? .5 : 0)) * c, y = (j + .5) * c;
        for (const dx of [0, -s]) { g.fillStyle = 'rgba(255,255,255,.34)'; for (let q = 0; q < 4; q++) { g.beginPath(); g.ellipse(x + dx + Math.cos(q * PI / 2) * c * .11, y + Math.sin(q * PI / 2) * c * .11, c * .1, c * .045, q * PI / 2, 0, TAU); g.fill(); } g.fillStyle = 'rgba(0,0,0,.1)'; g.beginPath(); g.arc(x + dx, y, c * .035, 0, TAU); g.fill(); }
        g.strokeStyle = 'rgba(0,0,0,.05)'; g.beginPath(); g.moveTo(i * c, j * c); g.lineTo((i + 1) * c, (j + 1) * c); g.moveTo((i + 1) * c, j * c); g.lineTo(i * c, (j + 1) * c); g.stroke(); } },
    abaca(g, s) { g.fillStyle = '#9c9c9c'; g.fillRect(0, 0, s, s); const n = 16, c = s / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const over = (i + j) & 1, v = 205 + Math.floor(rnd() * 50), x = i * c, y = j * c; g.fillStyle = `rgb(${v},${v},${v})`; if (over) g.fillRect(x - c * .25, y + c * .22, c * 1.5, c * .56); else g.fillRect(x + c * .22, y - c * .25, c * .56, c * 1.5);
        g.fillStyle = 'rgba(0,0,0,.22)'; if (over) { g.fillRect(x - c * .25, y + c * .7, c * 1.5, c * .08); } else g.fillRect(x + c * .7, y - c * .25, c * .08, c * 1.5); }
      for (let i = 0; i < 500; i++) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(rnd() * s, rnd() * s, 1, 6 + rnd() * 14); } },
    banig(g, s) { g.fillStyle = '#6f6f6f'; g.fillRect(0, 0, s, s); const n = 8, c = s / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const over = ((i + j) >> 1) & 1, dyed = (over ? j : i) % 4 === 0, v = (dyed ? 150 : 228) + Math.floor(rnd() * 22), x = i * c, y = j * c; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x + 1, y + 1, c - 2, c - 2);
        const gr = over ? g.createLinearGradient(x, 0, x + c, 0) : g.createLinearGradient(0, y, 0, y + c); gr.addColorStop(0, 'rgba(0,0,0,.3)'); gr.addColorStop(.18, 'rgba(0,0,0,0)'); gr.addColorStop(.82, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.3)'); g.fillStyle = gr; g.fillRect(x + 1, y + 1, c - 2, c - 2);
        g.strokeStyle = 'rgba(0,0,0,.1)'; g.lineWidth = 1; g.beginPath(); for (let k = 1; k < 4; k++) { if (over) { g.moveTo(x, y + c * k / 4); g.lineTo(x + c, y + c * k / 4); } else { g.moveTo(x + c * k / 4, y); g.lineTo(x + c * k / 4, y + c); } } g.stroke(); } },
    capiz(g, s) { g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, s, s); for (let i = 0; i < 90; i++) { const x = rnd() * s, y = rnd() * s, r = 20 + rnd() * 60, gr = g.createRadialGradient(x, y, 0, x, y, r), c = ['255,236,240', '232,246,236', '236,238,255', '255,250,232', '205,205,205'][i % 5]; gr.addColorStop(0, `rgba(${c},.5)`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) { g.save(); g.translate(dx, dy); g.fillRect(x - r, y - r, 2 * r, 2 * r); g.restore(); } }
      g.strokeStyle = 'rgba(80,70,55,.85)'; g.lineWidth = s / 46; g.beginPath(); for (const p of [0, s / 2, s]) { g.moveTo(p, 0); g.lineTo(p, s); g.moveTo(0, p); g.lineTo(s, p); } g.stroke(); } };
  const tiles = {};
  function tile(kind) { if (tiles[kind]) return tiles[kind]; seed = 99; const F = FAB[kind] || FAB.satin, o = { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 }, paint = (g, w) => PAINT[PAINT[kind] ? kind : 'satin'](g, w);
    const map = canvasTex(512, 512, paint, { ...o, colorSpace: THREE.SRGBColorSpace }), bump = new THREE.CanvasTexture(map.image); Object.assign(bump, o); map.repeat.set(1 / F.cm, 1 / F.cm); bump.repeat.set(1 / F.cm, 1 / F.cm); return tiles[kind] = { map, bump }; }
  const laceTiles = {};
  function laceTile(kind) { if (laceTiles[kind]) return laceTiles[kind]; const t = canvasTex(512, 512, (g, w) => laceArt(g, w, kind, true), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4, colorSpace: THREE.SRGBColorSpace }); t.repeat.set(1 / 9, 1 / 9); return laceTiles[kind] = t; }
  const shade = (hex, k) => { const c = new THREE.Color(hex); return k > 1 ? c.lerp(new THREE.Color('#ffffff'), k - 1) : c.multiplyScalar(k); };
  function clothMat(kind, hex, side = THREE.DoubleSide, k = 1, vc = false, tk = kind) { const F = FAB[kind], t = tile(tk), col = shade(hex, (F.dark || 1) * k), lum = col.r * .2126 + col.g * .7152 + col.b * .0722; col.multiplyScalar(lerp(1, .95, sstep(.45, .85, lum)));   // a pale cloth keeps some headroom, so its sheen can show above it
    const m = new THREE.MeshPhysicalMaterial({ color: col, map: t.map, bumpMap: t.bump, bumpScale: F.b, roughness: F.r, metalness: F.m || 0, sheen: F.sh || 0, sheenRoughness: F.sr || .5, sheenColor: shade(hex, 1.35), envMapIntensity: F.env, side, vertexColors: vc });
    m.userData.band = F.an ? F.band : null; if (F.an) m.anisotropy = F.an; m.onBeforeCompile = satinBand; m.customProgramCacheKey = () => F.an ? 'satin' : 'cloth'; return m; }
  /* Satin's sheen band (as the gown's fabric build does it): the floats lie along the weave, so the light gathers in one soft band across them.
     The band is a multiplier with a broad, dim lobe round it, so the middle brightens, the flanks darken and the colour's mean holds: it shows in ivory too.
     It uses the one key light's direction; no light is added. */
  const SAT_L = { value: new THREE.Vector3(0, 1, 0) }, KEY_DIR = new THREE.Vector3(-50, 90, 70).normalize();
  function satinBand(sh) { const b = this.userData.band || [0, 8]; sh.uniforms.satL = SAT_L; sh.uniforms.satK = { value: b[0] }; sh.uniforms.satN = { value: b[1] }; sh.uniforms.satC = { value: Math.min(.86, Math.sqrt(PI / b[1]) / .72) };
    sh.fragmentShader = 'uniform vec3 satL;\nuniform float satK, satN, satC;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `#ifdef USE_ANISOTROPY
    { vec3 sV = normalize( vViewPosition ), sH = normalize( sV + satL ); float sd = dot( normalize( material.anisotropyT ), sH ), sb = max( 0., 1. - sd * sd );
      float core = pow( sb, satN ), facing = smoothstep( -.15, .45, dot( normal, satL ) ) * smoothstep( 0., .35, dot( normal, sV ) );
      outgoingLight *= 1. + satK * facing * ( core - satC );
      outgoingLight += satK * .16 * core * core * facing * mix( vec3( 1. ), diffuseColor.rgb, .6 ); }
  #endif
    { float lv = dot( outgoingLight, vec3( .2126, .7152, .0722 ) ) / max( .05, dot( diffuseColor.rgb, vec3( .2126, .7152, .0722 ) ) );   // B2: cloth in shade goes warm, as it does in a photo (the light bounces off the cloth itself)
      outgoingLight *= mix( vec3( 1.02, .975, .92 ), vec3( 1. ), smoothstep( .2, 1., lv ) ); }
  #include <opaque_fragment>`); }
  /* one frame. On the stand, first the stand's top is drawn into the stencil, then the bag's mirror image (the mirror world, lit from below,
     seen only where the stand's top is), then the scene itself, whose glossy top lies over the mirror image as a faint reflection.
     No render target and no post-processing: the same scene drawn twice, on change only. */
  function draw() { const gl = renderer.getContext(), mir = floorG.visible && mirrorRoot.children.length > 0;
    renderer.autoClear = false; renderer.clear(true, true, true);
    if (mir) { SAT_L.value.set(KEY_DIR.x, -KEY_DIR.y, KEY_DIR.z).transformDirection(camera.matrixWorldInverse); renderer.render(maskScene, camera);
      const st = renderer.state.buffers.stencil; st.setTest(true); st.setFunc(gl.EQUAL, 1, 0xff); st.setOp(gl.KEEP, gl.KEEP, gl.KEEP); st.setLocked(true); renderer.render(mirrorScene, camera); st.setLocked(false); st.setTest(false); }
    SAT_L.value.copy(KEY_DIR).transformDirection(camera.matrixWorldInverse); renderer.render(scene, camera); }
  /* B2: metal with a little micro-roughness (a smooth noise in the roughness, fixed to the part, so it does not swim as you turn it), and pearls with lustre and orient */
  const NOISE_GLSL = `varying vec3 vObjP; float hn3( vec3 p ) { p = fract( p * .3183099 + .1 ); p *= 17.; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
    float vn3( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3. - 2. * f ); return mix( mix( mix( hn3( i ), hn3( i + vec3( 1, 0, 0 ) ), f.x ), mix( hn3( i + vec3( 0, 1, 0 ) ), hn3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( hn3( i + vec3( 0, 0, 1 ) ), hn3( i + vec3( 1, 0, 1 ) ), f.x ), mix( hn3( i + vec3( 0, 1, 1 ) ), hn3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }\n`;
  function microRough(amt) { return sh => { sh.vertexShader = 'varying vec3 vObjP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjP = position;');
    sh.fragmentShader = NOISE_GLSL + sh.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
    roughnessFactor = clamp( roughnessFactor + ( vn3( vObjP * 26. ) - .5 ) * ${amt.toFixed(3)} + ( vn3( vObjP * 9. ) - .5 ) * ${(amt * .35).toFixed(3)}, .05, 1. );`); }; }
  function metalMat(key) { const m = new THREE.MeshPhysicalMaterial({ color: METALS[key][1], metalness: 1, roughness: key === 'brass' ? .32 : .2, envMapIntensity: 1.35, side: THREE.DoubleSide, clearcoat: key === 'brass' || key === 'gun' ? 0 : .35, clearcoatRoughness: .08 }); m.onBeforeCompile = microRough(.08); m.customProgramCacheKey = () => 'metal'; return m; }
  const pearlMat = () => new THREE.MeshPhysicalMaterial({ color: '#efe7da', roughness: .3, metalness: 0, clearcoat: 1, clearcoatRoughness: .12, sheen: .55, sheenColor: new THREE.Color('#ffd9cf'), sheenRoughness: .45, iridescence: .55, iridescenceIOR: 1.45, iridescenceThicknessRange: [220, 420], envMapIntensity: 1.1 });
  const STAND_MAT = new THREE.MeshStandardMaterial({ color: 0xe6e1d9, roughness: 0.9, metalness: 0 });
  /* the stand's top: a fine, slightly glossy lacquer (it carries the faint reflection); the same surface drawn opaque into the stencil under it */
  const TOP_OPT = { color: 0xf3efe9, roughness: .55, metalness: 0, envMapIntensity: .22 }, TOP_MAT = new THREE.MeshStandardMaterial({ ...TOP_OPT, transparent: true, opacity: .8 }),
    MASK_MAT = new THREE.MeshStandardMaterial({ ...TOP_OPT, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp }), HIDE_MAT = new THREE.MeshBasicMaterial({ visible: false });
  const rrShape = (hw, hd, r) => { const s = new THREE.Shape(); s.moveTo(-hw + r, -hd); s.lineTo(hw - r, -hd); s.absarc(hw - r, -hd + r, r, -PI / 2, 0, false); s.lineTo(hw, hd - r); s.absarc(hw - r, hd - r, r, 0, PI / 2, false); s.lineTo(-hw + r, hd); s.absarc(-hw + r, hd - r, r, PI / 2, PI, false); s.lineTo(-hw, -hd + r); s.absarc(-hw + r, -hd + r, r, PI, PI * 1.5, false); return s; };   // the gown's quiet, matte stand: the bag is what you look at
  /* B3: the hand, from the ring maker: plain and faceless, ONE smooth surface. Every bone is a rounded, tapering capsule (three per
     finger, the palm bones, the thumb, the wrist and forearm) and the skin is the surface wrapped round all of them: the fingers join
     the hand through a soft web, with no seam anywhere. Knuckles, the long tendons on the back of the hand, the creases over each
     joint, the nails with their cuticle fold, and how hidden each point is all come from the same bones. Here each finger is posed by
     its own three joint angles (so it can curl round a handle), and the forearm fades out instead of ending in a stump.
     Built in mm; handed out in cm. Local frame: x across the knuckles (thumb side +x), y from the wrist toward the fingers, z out of
     the back of the hand. Kept per pose. */
  const D2R = PI / 180, HAND_CACHE = new Map(), HAND_R = 8.4;
  let HAND_FAN = [6, 2, -1, -2], HAND_ROLL = .06, HAND_THUMB = { d: [.36, .93, -.02], n: [.75, -.3, .6], b: [6, 10, 12] };
  const v3 = { add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    crs: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nrm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; } };
  /* the bones of the hand at rest (mm): knuckle, radius, the three bone lengths and how far each finger fans out (degrees, + toward the thumb) */
  const HAND_BONES = (() => { const R = HAND_R, sp = R * 2.5, rf = R * .985;
    return { R, sp, rf, wy: -100, xc: .5 * sp,
      f: [{ K: [2 * sp, -22, .1 * R * -1], r: rf * 1.03, L: [44, 26, 23], fan: 6 }, { K: [sp, -19, .02 * R], r: rf * 1.04, L: [48, 30, 24], fan: 2 },
          { K: [0, -22, 0], r: rf, L: [45, 27, 23], fan: 0 }, { K: [-sp * .98, -28, -.15 * R], r: rf * .88, L: [38, 21, 21], fan: -7 }],
      thumb: { K: [1.3 * sp, -80, -1.75 * R], r: rf * 1.35, L: [36, 32, 27] } }; })();
  /* where a finger's bones lie for given joint angles: W = the four joint points, F = each bone's direction and back */
  function fingerChain(K, d0, n0, Ls, bends, rad, lat) { const { add, mul, nrm, sub, dot, crs } = v3; let d = nrm(d0), n = nrm(sub(n0, mul(d, dot(n0, d)))); const W = [K], F = [];
    for (let i = 0; i < 3; i++) { const th = bends[i] * D2R, c = Math.cos(th), s = Math.sin(th), d2 = nrm(sub(mul(d, c), mul(n, s))), n2 = nrm(add(mul(n, c), mul(d, s))); d = d2; n = n2;
      if (lat && lat[i]) { const a = lat[i] * D2R; d = nrm(add(mul(d, Math.cos(a)), mul(crs(n, d), Math.sin(a)))); }   // B4: a relaxed finger also leans a little toward its neighbours, joint by joint
      F.push({ d, n }); W.push(add(W[i], mul(d, Ls[i] - (i === 2 ? rad[3] * .92 : 0)))); }
    return { W, F }; }
  const fingerRad = (r, thumb) => thumb ? [r * 1.06, r * 1.04, r * .95, r * .8] : [r * 1.03, r * .93, r * .82, r * .69];   // B4: slimmer toward the tip (a fingertip tapers; it is not a ball)
  /* a finger's resting direction and back, fanned out (and turned a little about its own length, as fingers are) */
  function fingerBase(i, pose) { const f = HAND_BONES.f[i], a = ((pose.fan && pose.fan[i]) ?? f.fan) * D2R; return { K: f.K, d0: [Math.sin(a), Math.cos(a), 0], n0: [0, 0, 1] }; }
  /* the three angles that wrap a finger round a bar: c is the bar's centre (mm, hand frame), br its half-thickness */
  function wrapFinger(i, c, br, fan) { const f = HAND_BONES.f[i], { K, d0, n0 } = fingerBase(i, { fan }), rad = fingerRad(f.r), s = v3.nrm(v3.crs(d0, n0)), q = v3.sub(c, K), a = v3.dot(q, d0), b = v3.dot(q, n0);
    const Ls = [f.L[0], f.L[1], f.L[2] - rad[3] * .92]; let best = null;
    for (let t0 = -10; t0 <= 96; t0 += 2) for (let t1 = 0; t1 <= 112; t1 += 3) for (let t2 = Math.max(0, t1 * .45 - 12); t2 <= Math.min(85, t1 * .9 + 8); t2 += 3) {
      let x = 0, y = 0, ph = 0, cost = (t2 - t1 * .68) ** 2 * .0004; for (let k = 0; k < 3; k++) { ph += [t0, t1, t2][k] * D2R; const dx = Math.cos(ph), dy = -Math.sin(ph), L = Ls[k], px = a - x, py = b - y, u = clamp(px * dx + py * dy, 0, L), ex = px - dx * u, ey = py - dy * u, dd = Math.hypot(ex, ey), tgt = br + (rad[k] + rad[k + 1]) / 2 * .9 + .9;
        cost += (k === 0 ? .35 : 1) * (dd - tgt) ** 2 + (dd < tgt - .4 ? 40 * (tgt - .4 - dd) ** 2 : 0); x += dx * L; y += dy * L; }
      if (!best || cost < best[0]) best = [cost, t0, t1, t2]; }
    return best.slice(1); }
  function handGeo(pose) { const key = JSON.stringify(pose, (k, v) => typeof v === 'number' ? Math.round(v * 10) / 10 : v); if (HAND_CACHE.has(key)) { const g = HAND_CACHE.get(key); HAND_CACHE.delete(key); HAND_CACHE.set(key, g); return g; }
    const HB = HAND_BONES, R = HB.R, k = 1, sp = HB.sp, rf = HB.rf, xc = HB.xc, wy = HB.wy, { add, sub, mul, dot, crs, nrm } = v3, fingers = [], FL = [];
    /* a rounded cone between two points; fy flattens it along fn (a finger is wider than it is deep) */
    const cone = (a, b, ra, rb, fy = 1, fn = [0, 0, 1]) => { const C = mul(add(a, b), .5), f1 = 1 / fy - 1, sc = p => { const q = sub(p, C); return add(p, mul(fn, dot(q, fn) * f1)); }, A = sc(a), B = sc(b), ba = sub(B, A), l2 = Math.max(1e-6, dot(ba, ba)), rr = ra - rb, m = Math.max(ra, rb) + 1;
      return { A, ba, l2, rr, a2: l2 - rr * rr, il2: 1 / l2, ra, rb, C, f1, fy, fn, lo: [0, 1, 2].map(i => Math.min(a[i], b[i]) - m), hi: [0, 1, 2].map(i => Math.max(a[i], b[i]) + m) }; };
    const dCone = (c, x, y, z) => { const s = ((x - c.C[0]) * c.fn[0] + (y - c.C[1]) * c.fn[1] + (z - c.C[2]) * c.fn[2]) * c.f1; x += c.fn[0] * s; y += c.fn[1] * s; z += c.fn[2] * s;
      const px = x - c.A[0], py = y - c.A[1], pz = z - c.A[2], yy = px * c.ba[0] + py * c.ba[1] + pz * c.ba[2], zz = yy - c.l2, qx = px * c.l2 - c.ba[0] * yy, qy = py * c.l2 - c.ba[1] * yy, qz = pz * c.l2 - c.ba[2] * yy, x2 = qx * qx + qy * qy + qz * qz, y2 = yy * yy * c.l2, z2 = zz * zz * c.l2, kk = Math.sign(c.rr) * c.rr * c.rr * x2;
      let d; if (Math.sign(zz) * c.a2 * z2 > kk) d = Math.sqrt(x2 + z2) * c.il2 - c.rb; else if (Math.sign(yy) * c.a2 * y2 < kk) d = Math.sqrt(x2 + y2) * c.il2 - c.ra; else d = (Math.sqrt(x2 * c.a2 * c.il2) + yy * c.rr) * c.il2 - c.ra; return d * Math.min(1, c.fy); };
    const smin = (a, b, s) => { const h = Math.max(s - Math.abs(a - b), 0) / s; return Math.min(a, b) - h * h * s * .25; };
    /* a finger (or the thumb): three bones bending toward the palm by the given angles, each joint a little fuller than the bone */
    const digit = (K, d0, n0, Ls, bends, r, g, thumb, lat) => { const rad = fingerRad(r, thumb), { W, F } = fingerChain(K, d0, n0, Ls, bends, rad, lat), fy = thumb ? .9 : .87;
      for (let i = 0; i < 3; i++) FL.push({ c: cone(W[i], W[i + 1], rad[i] * (i ? .97 : 1), rad[i + 1] * (i < 2 ? .95 : 1), fy, F[i].n), g, k: thumb ? 1.8 : 1.2, m: thumb ? 12 : 9.5 });
      for (let i = 1; i < 3; i++) { const nn = nrm(add(F[i - 1].n, F[i].n)); FL.push({ c: cone(W[i], add(W[i], mul(F[i].d, .05)), rad[i] * .93, rad[i] * .93, fy, nn), g, k: thumb ? 1.8 : 1.2, m: thumb ? 12 : 9.5 }); }
      fingers.push({ W, F, rad, thumb }); return W; };
    const kn = [];
    for (let i = 0; i < 4; i++) { const f = HB.f[i], { K, d0, n0 } = fingerBase(i, pose); kn.push(K); digit(K, d0, n0, f.L, pose.f[i], f.r, i, false, pose.lat && pose.lat[i]); }
    /* the back of the hand: the four palm bones fanning from the wrist to the knuckles, flat and broad, with the knuckle heads and the
       tendons that run over them; the palm's fullness underneath (and the pad under the little finger); the wrist and the forearm */
    const rs = [rf * 1.05, rf * 1.1, rf, rf * .9], back = (c, kk) => FL.push({ c, g: 10, k: kk, m: kk / Math.min(1, c.fy) + 2 });
    kn.forEach((K, i) => { const Wp = [lerp(K[0], xc, .42), wy, K[2] - .55 * R]; back(cone([K[0], K[1] - 2, K[2] + .1 * R], Wp, rs[i] * 1.12, rs[i] * .95, .55), 9);
      back(cone([K[0], K[1] - 1.5, K[2] + .18 * R], [K[0], K[1] - 1.4, K[2] + .18 * R], rs[i] * .62, rs[i] * .62), 3.2);
      back(cone([K[0], K[1] - 8, K[2] + .4 * R], [lerp(K[0], xc, .5), wy + 12, K[2] + .12 * R], .14 * R, .2 * R), 4.2); });
    back(cone([xc + .3 * sp, -30, -1.05 * R], [xc, wy + 8, -1.25 * R], 1.55 * sp * .5 + R * .6, 1.3 * sp * .5 + R * .5, .45), 8);
    back(cone([-sp * .7, -40, -1.2 * R], [-sp * .25, wy + 14, -1.3 * R], R * 1.25, R * 1.45, .7), 7);
    const arm = pose.arm || [70, 120];
    back(cone([xc, wy + 4, -.95 * R], [xc - .2 * R, wy - arm[1] - 10, -1.3 * R], R * 2.55, R * 3.1, .68), 10);
    /* the thumb, from its base by the wrist */
    const T = pose.t; digit(HB.thumb.K, T.d, T.n, HB.thumb.L, T.b, HB.thumb.r, 20, true);
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of FL) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p.c.lo[a]); hi[a] = Math.max(hi[a], p.c.hi[a]); } for (let a = 0; a < 3; a++) { lo[a] -= 4; hi[a] += 4; } lo[1] = Math.max(lo[1], wy - arm[1] - 4);   // room for the soft blends, which bulge past the bones
    const inB = (c, x, y, z, m) => x > c.lo[0] - m && x < c.hi[0] + m && y > c.lo[1] - m && y < c.hi[1] + m && z > c.lo[2] - m && z < c.hi[2] + m;
    /* each block of the grid keeps only the bones near it, so a point asks a handful, not thirty */
    const BS = 4 * R * .13, subs = new Map(), fa = new Float64Array(4), subAt = (x, y, z) => { const bi = Math.floor(x / BS), bj = Math.floor(y / BS), bk = Math.floor(z / BS), kk = (bi + 512) * 1048576 + (bj + 512) * 1024 + (bk + 512); let L = subs.get(kk);
      if (!L) { const cx = (bi + .5) * BS, cy = (bj + .5) * BS, cz = (bk + .5) * BS, hd = BS * .87; L = FL.filter(p => inB(p.c, cx, cy, cz, p.m + hd)); subs.set(kk, L); } return L; };
    /* fingers join the hand softly but never each other or the thumb (a curled finger stays its own finger) */
    const sdf = (x, y, z) => { let bd = 1e3, td = 1e3; fa.fill(1e3);
      for (const p of subAt(x, y, z)) { if (!inB(p.c, x, y, z, p.m)) continue; const v = dCone(p.c, x, y, z); if (p.g < 4) fa[p.g] = smin(fa[p.g], v, p.k); else if (p.g === 10) bd = smin(bd, v, p.k); else td = smin(td, v, p.k); }
      const fm = Math.min(fa[0], fa[1], fa[2], fa[3]); return Math.min(smin(bd, fm, 6.5), smin(bd, td, 9)); };
    /* the surface: sampled on a fine grid (only near the skin: far cells are skipped in blocks), joined as one mesh */
    const h = pose.res || 1.15, nx = Math.ceil((hi[0] - lo[0]) / h) + 3, ny = Math.ceil((hi[1] - lo[1]) / h) + 3, nz = Math.ceil((hi[2] - lo[2]) / h) + 3, ox = lo[0] - h, oy = lo[1] - h, oz = lo[2] - h, V = new Float32Array(nx * ny * nz), id = (i, j, l) => (l * ny + j) * nx + i, B = 4;
    for (let l0 = 0; l0 < nz; l0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) { const dc = sdf(ox + (i0 + B / 2) * h, oy + (j0 + B / 2) * h, oz + (l0 + B / 2) * h), far = Math.abs(dc) > B * h * .9 + .4;
      for (let l = l0; l < Math.min(nz, l0 + B + 1); l++) for (let j = j0; j < Math.min(ny, j0 + B + 1); j++) for (let i = i0; i < Math.min(nx, i0 + B + 1); i++) { const edge = i === 0 || j === 0 || l === 0 || i === nx - 1 || j === ny - 1 || l === nz - 1; V[id(i, j, l)] = edge ? 1 : far ? dc : sdf(ox + i * h, oy + j * h, oz + l * h); } }
    const cell = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1), cid = (i, j, l) => (l * (ny - 1) + j) * (nx - 1) + i, P = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], cv = new Float32Array(8);
    for (let l = 0; l < nz - 1; l++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { let mask = 0; for (let c = 0; c < 8; c++) { cv[c] = V[id(i + (c & 1), j + (c >> 1 & 1), l + (c >> 2))]; if (cv[c] < 0) mask |= 1 << c; } if (mask === 0 || mask === 255) continue;
      let sx = 0, sy = 0, sz = 0, n = 0; for (const [a, b] of E) { if ((cv[a] < 0) === (cv[b] < 0)) continue; const t = cv[a] / (cv[a] - cv[b]); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
      cell[cid(i, j, l)] = P.length / 3; P.push(ox + (i + sx / n) * h, oy + (j + sy / n) * h, oz + (l + sz / n) * h); }
    const idx = [], quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
    for (let l = 1; l < nz - 1; l++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const v0 = V[id(i, j, l)] < 0;
      if (i < nx - 2 && v0 !== (V[id(i + 1, j, l)] < 0)) quad(cell[cid(i, j - 1, l - 1)], cell[cid(i, j, l - 1)], cell[cid(i, j, l)], cell[cid(i, j - 1, l)], !v0);
      if (j < ny - 2 && v0 !== (V[id(i, j + 1, l)] < 0)) quad(cell[cid(i - 1, j, l - 1)], cell[cid(i - 1, j, l)], cell[cid(i, j, l)], cell[cid(i, j, l - 1)], !v0);
      if (l < nz - 2 && v0 !== (V[id(i, j, l + 1)] < 0)) quad(cell[cid(i - 1, j - 1, l)], cell[cid(i, j - 1, l)], cell[cid(i, j, l)], cell[cid(i - 1, j, l)], !v0); }
    /* settle each point onto the surface, then read the nails, the joint creases and how hidden each point is */
    for (const f of fingers) { const D = f.W[2], Tp = f.W[3], u = nrm(sub(Tp, D)), up = f.F[2].n, m = f.rad[0] * 1.6 + 4; Object.assign(f, { D, u, L: Math.hypot(...sub(Tp, D)), rt: f.rad[3] * 1.05, sd: nrm(crs(u, up)), up,
      lo: [0, 1, 2].map(a => Math.min(f.W[1][a], D[a], Tp[a]) - m), hi: [0, 1, 2].map(a => Math.max(f.W[1][a], D[a], Tp[a]) + m) }); }
    const nv = P.length / 3, nail = new Float32Array(nv * 2), cre = new Float32Array(nv), warm = new Float32Array(nv), skn = new Float32Array(nv * 3), kyA = kn.reduce((a, K) => a + K[1], 0) / kn.length, kx0 = Math.min(...kn.map(K => K[0])), kx1 = Math.max(...kn.map(K => K[0])), ao = new Float32Array(nv), fade = new Float32Array(nv), e = .3, grad = (x, y, z, d0) => { const gx = sdf(x + e, y, z) - d0, gy = sdf(x, y + e, z) - d0, gz = sdf(x, y, z + e) - d0, l = Math.hypot(gx, gy, gz) || 1; return [gx / l, gy / l, gz / l]; };
    const ss = sstep;
    for (let v = 0; v < nv; v++) { let x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; const d0 = sdf(x, y, z), g = grad(x, y, z, d0); x -= g[0] * d0; y -= g[1] * d0; z -= g[2] * d0;
      let o = 0; for (const s of [1.5, 4, 8]) o += Math.max(0, s - sdf(x + g[0] * s, y + g[1] * s, z + g[2] * s)) / s; ao[v] = clamp(1 - o * .42, .3, 1);
      let nl = 0, fe = 0, cr = 0, bump = 0;
      for (const f of fingers) { if (x < f.lo[0] || x > f.hi[0] || y < f.lo[1] || y > f.hi[1] || z < f.lo[2] || z > f.hi[2]) continue; const { D, u, L, rt, sd, up } = f;
        const w = [x - D[0], y - D[1], z - D[2]], t = dot(w, u) / L, lat = dot(w, sd) / rt, ver = dot(w, up) / rt;
        if (t > .2 && t < 1.4 && Math.abs(lat) < 1.4 && ver > 0) { const tc = (f.thumb ? .36 : .44) + .1 * lat * lat, m = ss(tc - .02, tc + .04, t) * (1 - ss(.74, .84, Math.abs(lat))) * ss(.2, .45, ver); nl = Math.max(nl, m); fe = Math.max(fe, m * ss(.97, 1.04, t + (1 - ver) * .12));
          const fold = Math.exp(-(((t - tc + .01) / .022) ** 2)) * (1 - ss(.72, .86, Math.abs(lat))) * ss(.2, .5, ver) + Math.exp(-(((Math.abs(lat) - .8) / .07) ** 2)) * ss(tc - .02, tc + .05, t) * ss(.15, .4, ver) * (1 - ss(.95, 1.05, t)); bump = Math.max(bump, m * .16) - .14 * fold; cr += 1.1 * fold; }
        /* creases over the two finger joints, on the back of the finger */
        for (let jn = 1; jn <= 2; jn++) { const J = f.W[jn], ax = nrm(sub(f.W[jn + 1], f.W[jn - 1])), nJ = nrm(add(f.F[jn - 1].n, f.F[jn].n)), sJ = nrm(crs(ax, nJ)), wq = [x - J[0], y - J[1], z - J[2]], q = dot(wq, ax), dy = dot(wq, nJ), dx = Math.abs(dot(wq, sJ));
          if (Math.abs(q) < 3.5 && dy > 0 && dx < f.rad[jn] * 1.2) { const s0 = ss(.15, .7, dy / f.rad[jn]) * (1 - ss(.55, .95, dx / f.rad[jn])); for (const off of [-1.7, -.85, 0, .8, 1.6]) cr += s0 * Math.exp(-(((q - off * k) / (.4 * k)) ** 2)) * (off === 0 ? .5 : .26); } } }   // B4: softer joint creases
      { let wm = 0; for (const f of fingers) { if (x < f.lo[0] - 12 || x > f.hi[0] + 12 || y < f.lo[1] - 12 || y > f.hi[1] + 12 || z < f.lo[2] - 12 || z > f.hi[2] + 12) continue; for (let jn = 0; jn < 4; jn++) { const J = f.W[jn], rr = f.rad[jn] * (jn === 3 ? 1.5 : jn === 0 ? 1.25 : 1.05), d2 = ((x - J[0]) ** 2 + (y - J[1]) ** 2 + (z - J[2]) ** 2) / (rr * rr); wm = Math.max(wm, Math.exp(-d2) * (jn === 3 ? .85 : jn === 0 ? .75 : 1)); } } warm[v] = Math.min(1, wm + .5 * nl); }
      { let bq = 0, bm = 0; for (const f of fingers) { if (x < f.lo[0] - 14 || x > f.hi[0] + 14 || y < f.lo[1] - 14 || y > f.hi[1] + 14 || z < f.lo[2] - 14 || z > f.hi[2] + 14) continue; for (let jn = 0; jn <= 2; jn++) { const J = f.W[jn], ax = nrm(sub(f.W[jn + 1], f.W[Math.max(0, jn - 1)])), nJ = jn ? nrm(add(f.F[jn - 1].n, f.F[jn].n)) : f.F[0].n, sJ = nrm(crs(ax, nJ)), wq = [x - J[0], y - J[1], z - J[2]], q = dot(wq, ax), dy = dot(wq, nJ), dx = Math.abs(dot(wq, sJ)), rj = f.rad[jn];
          const m = ss(-.1, .55, dy / rj) * (1 - ss(.6, 1.05, dx / rj)) * Math.exp(-((q / (rj * (jn ? 1.05 : 1.3))) ** 2)) * (jn ? 1 : .6); if (m > bm) { bm = m; bq = q; } } }
        skn[v * 3] = bq; skn[v * 3 + 1] = bm; skn[v * 3 + 2] = ss(.15, .55, g[2]) * ss(wy - 8, wy + 10, y) * (1 - ss(kyA - 9, kyA - 1, y)) * ss(kx0 - .55 * R, kx0 - .2 * R, x) * (1 - ss(kx1 + .2 * R, kx1 + .55 * R, x)); }
      x += g[0] * (bump - cr * .035); y += g[1] * (bump - cr * .035); z += g[2] * (bump - cr * .035);
      P[v * 3] = x * .1; P[v * 3 + 1] = y * .1; P[v * 3 + 2] = z * .1; nail[v * 2] = nl; nail[v * 2 + 1] = fe; cre[v] = Math.min(1, cr); fade[v] = ss(wy - arm[1], wy - arm[0], y); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('aNail', new THREE.Float32BufferAttribute(nail, 2)); geo.setAttribute('aCr', new THREE.Float32BufferAttribute(cre, 1)); geo.setAttribute('aAO', new THREE.Float32BufferAttribute(ao, 1)); geo.setAttribute('aFade', new THREE.Float32BufferAttribute(fade, 1)); geo.setAttribute('aWarm', new THREE.Float32BufferAttribute(warm, 1)); geo.setAttribute('aSk', new THREE.Float32BufferAttribute(skn, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    /* what counts for framing: the hand and the part of the arm that still shows */
    const bb = new THREE.Box3(), pv = new THREE.Vector3(); for (let v = 0; v < nv; v++) if (fade[v] > .5) bb.expandByPoint(pv.set(P[v * 3], P[v * 3 + 1], P[v * 3 + 2])); geo.boundingBox = bb;
    const cm = p => p.map(c => c * .1); geo.userData.out = { tips: fingers.map(f => cm(f.W[3])), W: fingers.map(f => f.W.map(cm)), Rd: fingers.map(f => f.rad.map(r => r * .1)), wrist: { p: cm([xc - .05 * R, wy - 14, -1.05 * R]), d: [0, 1, 0], n: [0, 0, 1], w: R * 2.6 * 2 * .1, t: R * 2.55 * 2 * .66 * .1 } };
    HAND_CACHE.set(key, geo); while (HAND_CACHE.size > 10) { const [k0, g0] = HAND_CACHE.entries().next().value; HAND_CACHE.delete(k0); g0.dispose(); }
    return geo; }
  /* skin: a soft, warm material (the ring maker's). Light that enters the skin comes back out a little redder and softens the shading
     (the warmth at the edges and in the shadows); the nails are smoother and paler, the joint creases a touch darker, the folds between
     the fingers shaded by how hidden they are, and the forearm fades out. Shader work inside the material, no extra pass. */
  const SKIN_TONE = new THREE.Color('#ebc4a6'), NAIL_COL = SKIN_TONE.clone().lerp(new THREE.Color('#f2c4bd'), .45).multiplyScalar(1.04), NAIL_EDGE = SKIN_TONE.clone().lerp(new THREE.Color('#f7f1ea'), .75);
  const HAND_MAT = new THREE.MeshStandardMaterial({ color: SKIN_TONE, roughness: .58, metalness: 0, envMapIntensity: .35, transparent: true });
  HAND_MAT.onBeforeCompile = sh => { sh.uniforms.uNail = { value: NAIL_COL }; sh.uniforms.uEdge = { value: NAIL_EDGE };
    sh.vertexShader = 'attribute vec2 aNail; attribute float aCr; attribute float aAO; attribute float aFade; attribute float aWarm; attribute vec3 aSk; varying vec2 vNail; varying float vCr; varying float vAO; varying float vFade; varying float vWarm; varying vec3 vWp; varying vec3 vSk; varying vec3 vOp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWarm = aWarm; vSk = aSk; vOp = position * 10.; vNail = aNail; vCr = aCr; vAO = aAO; vFade = aFade; vWp = (modelMatrix * vec4(position, 1.)).xyz * 10.;');
    sh.fragmentShader = 'uniform vec3 uNail; uniform vec3 uEdge; varying vec2 vNail; varying float vCr; varying float vAO; varying float vFade; varying float vWarm; varying vec3 vWp; varying vec3 vSk; varying vec3 vOp;\nfloat hsh(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }\nfloat vno(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(hsh(i), hsh(i + vec3(1,0,0)), f.x), mix(hsh(i + vec3(0,1,0)), hsh(i + vec3(1,1,0)), f.x), f.y), mix(mix(hsh(i + vec3(0,0,1)), hsh(i + vec3(1,0,1)), f.x), mix(hsh(i + vec3(0,1,1)), hsh(i + vec3(1,1,1)), f.x), f.y), f.z); }\nvec3 skinDetail(float px){ float skin = 1. - vNail.x; vec3 w = vOp + 1.2 * vec3(vno(vOp * .7), vno(vOp * .7 + 5.), vno(vOp * .7 + 9.));\n  float l1 = abs(fract(dot(w, vec3(.62, .55, .18)) * 1.6) - .5), l2 = abs(fract(dot(w, vec3(-.55, .62, .2)) * 1.45) - .5), m = vno(vOp * 1.3);\n  float hatch = (smoothstep(.12, 0., l1) * (.4 + .6 * m) + smoothstep(.12, 0., l2) * (1. - .6 * m)) * .5 + .4 * smoothstep(.6, .92, vno(vOp * 4.1));\n  float fine = hatch * (1. - smoothstep(.1, .28, px)) * skin * (.4 + .6 * max(vSk.z, vSk.y));\n  float ph = vSk.x + .9 * (vno(vOp * .45) - .5); float cr = pow(.5 + .5 * cos(ph * 6.2832 / 1.5), 6.) * vSk.y * smoothstep(5., 1., abs(vSk.x)) * skin * (1. - smoothstep(.3, .75, px));\n  vec3 vp = vOp * vec3(.065, .015, .065); float vr = 1. - abs(2. * vno(vp + .7 * vec3(vno(vp * 2.3), 0., vno(vp * 2.3 + 3.))) - 1.); float vein = pow(clamp(vr, 0., 1.), 12.) * vSk.z * skin * (1. - smoothstep(.7, 1.6, px));\n  return vec3(fine, cr, vein); }\n' + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat mott = vno(vWp * .55) * .6 + vno(vWp * 1.7) * .4; diffuseColor.rgb *= .95 + .1 * mott; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.97, .86, .84), smoothstep(.45, .8, mott) * .35); diffuseColor.rgb *= 1. - .3 * vCr; vec3 skD = skinDetail(length(fwidth(vOp))); diffuseColor.rgb *= 1. - .05 * skD.x - .16 * skD.y; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.86, .89, .99), .3 * skD.z); { float big = vno(vWp * .045 + 3.1); diffuseColor.rgb *= mix(vec3(1.02, .98, .95), vec3(.98, 1., 1.03), big); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.02, .84, .8), clamp(vWarm * (1. - vNail.x), 0., 1.) * .42); } diffuseColor.rgb = mix(diffuseColor.rgb, mix(uNail, uEdge, vNail.y), vNail.x); diffuseColor.a *= vFade; if (diffuseColor.a < .004) discard;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + .08 * (vno(vWp * 3.1) - .5) - .06 * vWarm, .13, vNail.x * (1. - .6 * vNail.y));')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ float e = .35; vec3 q = vWp * 2.6; vec3 gq = vec3(vno(q + vec3(e,0,0)) - vno(q - vec3(e,0,0)), vno(q + vec3(0,e,0)) - vno(q - vec3(0,e,0)), vno(q + vec3(0,0,e)) - vno(q - vec3(0,0,e))); normal = normalize(normal - (viewMatrix * vec4(gq, 0.)).xyz * .045 * (1. - vNail.x)); }\n{ float H = -.0024 * skD.x - .0045 * skD.y + .0055 * skD.z; vec3 sp = -vViewPosition, sx = dFdx(sp), sy = dFdy(sp), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); vec3 gr = sign(det) * (dFdx(H) * r1 + dFdy(H) * r2); normal = normalize(abs(det) * normal - gr); }')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float nv = clamp(dot(normal, normalize(vViewPosition)), 0., 1.); vec3 warm = diffuseColor.rgb * vec3(1., .38, .26); reflectedLight.indirectDiffuse *= vAO; reflectedLight.directDiffuse *= mix(1., vAO, .55); reflectedLight.indirectSpecular *= vAO;\n  reflectedLight.indirectDiffuse += warm * (.2 * vAO + .36 * pow(1. - nv, 2.2) + .1 * vWarm) * (1. - vNail.x * .6); reflectedLight.directDiffuse += warm * .14 * (1. - vNail.x) * length(reflectedLight.directDiffuse) * (1. - nv); reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, reflectedLight.directDiffuse * vec3(1.04, .95, .92), .5); }'); };
  HAND_MAT.customProgramCacheKey = () => 'skin5';
  const curveLen = ctrl => new THREE.CatmullRomCurve3(ctrl.map(V3), false, 'centripetal').getLength();
  function contactShade(geo, toG, caps, k = .58, sig = .45) { const p = geo.attributes.position, c = geo.attributes.color, v = new THREE.Vector3(), ab = new THREE.Vector3(), ap = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(toG); let lit = 1;
      for (const [A, B, ra, rb] of caps) { ab.subVectors(B, A); ap.subVectors(v, A); const t = clamp(ap.dot(ab) / Math.max(1e-6, ab.lengthSq()), 0, 1), x = Math.max(0, ap.addScaledVector(ab, -t).length() - lerp(ra, rb, t)); if (x < sig * 5) lit *= 1 - k * Math.exp(-x / sig); }
      if (lit < .999) c.setXYZ(i, c.getX(i) * lit, c.getY(i) * lit, c.getZ(i) * lit); }
    c.needsUpdate = true; }
  /* ═══ lace, placed: a net ground, motifs set out by hand (mirrored about the centre), and a scalloped, corded edge ═══
     Wc × Hc: the piece in cm. edge: its lower edge as points [x, y] in cm (y down), left to right. clip: the panel's outline, if it has one. */
  const laceCache = new Map();
  function placedLace(kind, Wc, Hc, edge, clip, key) { const hit = laceCache.get(key); if (hit) return hit;
    const s = Math.min(42, 1024 / Wc), tex = canvasTex(Math.round(Wc * s), Math.round(Hc * s), (g, W, H) => { g.lineCap = 'round'; g.lineJoin = 'round'; g.scale(s, s);
      const ws = kind === 'chantilly' ? 1.5 : kind === 'guipure' ? 2.5 : 2, lw = kind === 'chantilly' ? .028 : kind === 'guipure' ? .075 : .05, fillA = kind === 'chantilly' ? .5 : kind === 'guipure' ? .95 : .78;
      const E = []; let Le = 0; for (let i = 0; i < edge.length; i++) { if (i) Le += Math.hypot(edge[i][0] - edge[i - 1][0], edge[i][1] - edge[i - 1][1]); E.push(Le); }
      const eAt = d => { d = clamp(d, 0, Le); let i = 1; while (i < edge.length - 1 && E[i] < d) i++; const a = edge[i - 1], b = edge[i], f = (d - E[i - 1]) / Math.max(1e-6, E[i] - E[i - 1]), tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1; return { x: lerp(a[0], b[0], f), y: lerp(a[1], b[1], f), nx: -ty / l, ny: tx / l }; };
      const eY = x => { for (let i = 1; i < edge.length; i++) if (x <= edge[i][0]) { const a = edge[i - 1], b = edge[i]; return lerp(a[1], b[1], (x - a[0]) / Math.max(1e-6, b[0] - a[0])); } return edge[edge.length - 1][1]; };
      const nS = Math.max(3, Math.round(Le / ws) | 1), rs = Le / nS / 2;   // an odd count, so a scallop sits on the centre
      if (clip) { g.beginPath(); clip.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.clip(); }
      g.save(); g.beginPath(); g.moveTo(edge[0][0] - 1, -1); g.lineTo(edge[edge.length - 1][0] + 1, -1); for (let k = 60; k >= 0; k--) { const e = eAt(k / 60 * Le); g.lineTo(e.x - e.nx * rs * 1.02, e.y - e.ny * rs * 1.02); } g.closePath(); g.clip();
      if (kind !== 'guipure') { const st = kind === 'chantilly' ? .13 : .16, hh = st * .866; g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = Math.max(1.15 / s, .02); g.beginPath();   // B2: the net ground, a hexagonal tulle, fine but plainly there between the motifs
        for (let j = 0, y = 0; y < Hc + hh; j++, y += hh) for (let x = (j & 1 ? -st * .75 : 0); x < Wc + st; x += st * 1.5) { const r = st / 2; for (let q = 0; q < 3; q++) { const a0 = q * PI / 3, a1 = a0 + PI / 3; g.moveTo(x + r * Math.cos(a0), y + r * Math.sin(a0)); g.lineTo(x + r * Math.cos(a1), y + r * Math.sin(a1)); } g.moveTo(x - r, y); g.lineTo(x - r * .5, y - hh / 2 * 0 + r * .866); } g.stroke(); }
      g.restore();
      g.shadowColor = 'rgba(0,0,0,.42)'; g.shadowBlur = .07 * s; g.shadowOffsetY = .035 * s; g.strokeStyle = '#fff'; g.lineWidth = lw;
      const petal = (x, y, a, L, Wd) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L * .3, -Wd, L * .8, -Wd * .8, L, 0); g.bezierCurveTo(L * .8, Wd * .8, L * .3, Wd, 0, 0); g.fillStyle = `rgba(255,255,255,${fillA})`; g.fill(); g.stroke(); g.restore(); };
      const flower = (x, y, r, n, a0) => { for (let i = 0; i < n; i++) petal(x, y, a0 + i / n * TAU, r, r * .44); if (r > .5) for (let i = 0; i < n; i++) petal(x, y, a0 + (i + .5) / n * TAU, r * .55, r * .26); g.beginPath(); g.arc(x, y, r * .17, 0, TAU); g.fillStyle = '#fff'; g.fill(); };
      const spray = (x, y, a, L, lf = 5) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L * .3, -L * .22, L * .6, L * .18, L, 0); g.stroke(); for (let i = 1; i <= lf; i++) { const t = i / (lf + 1), sd = i % 2 ? -1 : 1; petal(L * t, sd * L * .03, sd * .85, L * .24, L * .085); } g.restore(); };
      const scroll = (x, y, a, R) => { g.beginPath(); for (let t = 0; t <= 1.001; t += .03) { const r = R * t, an = a + t * 8.5; g.lineTo(x + r * Math.cos(an), y + r * Math.sin(an)); } g.stroke(); };
      const motif = (x, y, R, m) => {   // one placed motif; m = -1 mirrors it
        if (kind === 'alencon') { flower(x, y, R, 6, .3 * m); for (const a of [-2.5, -.65, .75, 2.3]) spray(x + Math.cos(a) * R * .85 * m, y + Math.sin(a) * R * .85, m > 0 ? a : PI - a, R * 1.25); flower(x + m * R * 1.75, y - R * .5, R * .36, 5, 0); flower(x - m * R * 1.5, y + R * .75, R * .3, 5, .4); }
        else if (kind === 'chantilly') { for (const [dx, dy, a] of [[0, 0, 0], [1.2, -.5, 2], [-1.1, .5, 4]]) { scroll(x + m * dx * R, y + dy * R, m > 0 ? a : PI - a, R * .8); flower(x + m * dx * R, y + dy * R, R * .3, 5, a); } for (const a of [-2.2, -.4, 1, 2.6]) spray(x, y, m > 0 ? a : PI - a, R * 1.7, 6); }
        else { flower(x, y, R * 1.05, 8, .2); for (const a of [0, 1, 2, 3, 4, 5]) { const an = a / 6 * TAU + .5, fx = x + Math.cos(an) * R * 2.05, fy = y + Math.sin(an) * R * 2.05; if (fy > .5 && fy < eY(clamp(fx, .01, Wc - .01)) - rs * 1.9) { g.beginPath(); g.moveTo(x + Math.cos(an) * R, y + Math.sin(an) * R); g.lineTo(fx, fy); g.stroke(); flower(fx, fy, R * .5, 6, an); } } } };
      const cx = Wc / 2, hC = eY(cx) - rs * 2, R0 = clamp(hC * .27, .7, kind === 'guipure' ? 1.5 : 2.1); motif(cx, hC * .52 + .25, R0, 1);
      for (const f of [.27, .43]) { const x = Wc * f, hL = eY(cx - x) - rs * 2; if (hL > 2.4) { const R = clamp(hL * .25, .55, R0 * (f < .3 ? .8 : .62)); motif(cx - x, hL * .52 + .2, R, -1); motif(cx + x, hL * .52 + .2, R, 1); } }
      for (let k = 0; k < nS; k++) { const e = eAt((k + .5) / nS * Le), cxk = e.x - e.nx * rs * 1.04, cyk = e.y - e.ny * rs * 1.04, a0 = Math.atan2(e.ny, e.nx);   // the scallops: a corded arc with picots, a small flower in each
        g.beginPath(); g.arc(cxk, cyk, rs, 0, TAU); g.fillStyle = `rgba(255,255,255,${kind === 'guipure' ? .3 : .4})`; g.fill(); g.lineWidth = lw * 1.5; g.beginPath(); g.arc(cxk, cyk, rs, a0 - PI / 2, a0 + PI / 2); g.stroke(); g.lineWidth = lw;
        g.beginPath(); g.arc(cxk, cyk, rs * .62, a0 - PI / 2, a0 + PI / 2); g.stroke(); flower(cxk + e.nx * rs * .12, cyk + e.ny * rs * .12, rs * .4, 5, a0);
        for (let q = -2; q <= 2; q++) { const an = a0 + q * .5; g.beginPath(); g.arc(cxk + Math.cos(an) * (rs + .055), cyk + Math.sin(an) * (rs + .055), .06, 0, TAU); g.stroke(); } }
    }, { colorSpace: THREE.SRGBColorSpace, anisotropy: 4 });
    laceCache.set(key, tex); if (laceCache.size > 10) { const k0 = laceCache.keys().next().value; laceCache.get(k0).dispose(); laceCache.delete(k0); } return tex; }


  /* ═══ the flowers ═══
     One petal = one sheet (s across it, -1…1; t along it, 0 at the base … 1 at the tip), drawn from both sides. Its middle line follows a
     profile in the flower's own radial plane (prof), it is as wide as its share of the circle (dA), its tip and sides roll back over a
     small radius. This is the bag maker's satin rose (B4), made general so every flower here is built the same way. */
  const GA = 2.39996;
  const newOut = () => ({ P: [], I: [], U: [], C: [], T: [] });
  const hash3 = (x, y, z) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); };
  function vnoise(x, y, z) { const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
    const c = (a, b, d) => hash3(xi + a, yi + b, zi + d);
    return lerp(lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v), lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v), w); }
  /* one smooth warp of space for the whole flower (its gradient kept well under 1, so it can never fold): every petal bends with its
     neighbours, so nested petals stay nested and no two can cross. This is what makes a peony crinkle without any petal piercing another. */
  function warpOut(out, amp, sc, sd = 0) { const P = out.P; for (let i = 0; i < P.length; i += 3) { const x = P[i] * sc + sd, y = P[i + 1] * sc + sd * 1.7, z = P[i + 2] * sc;
    P[i] += amp * (2 * vnoise(x, y, z) - 1); P[i + 1] += amp * (2 * vnoise(x + 17.3, y + 5.1, z + 9.7) - 1); P[i + 2] += amp * .6 * (2 * vnoise(x + 31.7, y + 23.9, z + 4.3) - 1); } }
  /* P2: every vertex also carries where it lies on its petal: t (base 0 … tip 1), s (across, -1 … 1), the petal's own seed, and (filled
     here) how high it stands in the whole flower (0 at the base … 1 at the top). The petal shader paints its colour, veins and glow from these. */
  function outGeo(out) { const g = new THREE.BufferGeometry(), n = out.P.length / 3, T = out.T || []; while (T.length < n * 3) T.push(.5, 0, .5);
    let z0 = 1e9, z1 = -1e9; for (let i = 0; i < n; i++) { z0 = Math.min(z0, out.P[i * 3 + 2]); z1 = Math.max(z1, out.P[i * 3 + 2]); }
    const A = new Float32Array(n * 4); for (let i = 0; i < n; i++) { A[i * 4] = T[i * 3]; A[i * 4 + 1] = T[i * 3 + 1]; A[i * 4 + 2] = T[i * 3 + 2]; A[i * 4 + 3] = (out.P[i * 3 + 2] - z0) / Math.max(1e-6, z1 - z0); }
    g.setAttribute('aPet', new THREE.BufferAttribute(A, 4)); g.setAttribute('position', new THREE.Float32BufferAttribute(out.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(out.U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(out.C, 3)); g.setIndex(out.I); g.computeVertexNormals(); return g; }
  function petalSheet(pp, out, NU, NV, tint = [1, .97, .9]) { const { P, I, U, C, T } = out, pseed = hash3(pp.k * 1.37, pp.az0 * 3.1, NU), o = P.length / 3, { az0, dA, tipR, t0, curl, side, wav, k } = pp, wpF = pp.wp || (t => .45 + .55 * sstep(0, .55, t) - .14 * sstep(.62, 1, t)), notch = pp.notch ?? .04, s0 = pp.s0 || .6;
    /* P5: tw > 0 spaces the rows closer toward the tip (t = u + tw u (1 - u)), where a big outer petal rolls back over a small radius and
       its outline turns fastest, and wider near the hidden base: the same number of points, a smoother rolled rim */
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const u0 = -1 + 2 * i / (NU - 1), sk = pp.sks ?? .3, s = (1 - sk) * u0 + sk * Math.sin(u0 * PI / 2), uj = j / (NV - 1), t = uj + (pp.tw || 0) * uj * (1 - uj);   // P4: columns closer together toward the two sides, where the outline turns fastest round the tip
      const tf = t * (1 - tipR * s * s - notch * Math.exp(-((s / .3) ** 2)) * sstep(.6, 1, t) - (pp.jag ? pp.jag * vnoise(s * (pp.jagF || 4.3) + k * 3.7, k * 1.3, .5) * sstep(.5, 1, t) : 0)), wp = wpF(t), az = az0 + s * dA * wp, [r, z, mr, mz, L0, psi] = pp.prof(s, tf),
        ca = Math.cos(az), sa = Math.sin(az), n = [mz * ca, mz * sa, -mr], m = [mr * ca, mr * sa, mz], e = [-sa, ca, 0], L = L0 * (1 - tipR * s * s);
      const u = Math.max(0, t - t0) * L, rr = (1 - t0) * L / Math.max(.05, curl), th = u / rr, W = Math.max(.01, r * dA * wp), w = Math.max(0, Math.abs(s) - s0) * W, sAng = side * sstep(.15, .9, t), r2 = (1 - s0) * W / Math.max(.05, sAng), th2 = w / r2, sg = Math.sign(s);
      const dm = rr * Math.sin(th) - u, dn = rr * (1 - Math.cos(th)) + r2 * (1 - Math.cos(th2)) + wav * Math.sin(3.1 * s + k * 1.7) * t + (pp.ruf || 0) * (Math.sin((pp.rufF || 8.5) * s + k * 2.3) + (pp.rufH ?? .5) * Math.sin((pp.rufF || 8.5) * 1.76 * s - k * 1.1)) * t * t - (pp.cup || 0) * s * s * sstep(.1, .6, t), de = sg * (r2 * Math.sin(th2) - w);
      const X = r * ca + m[0] * dm + n[0] * dn + e[0] * de, Y = r * sa + m[1] * dm + n[1] * dn + e[1] * de, Z = z + m[2] * dm + n[2] * dn;
      const ao = .3 + .7 * (pp.ao ? pp.ao(r, z, psi, Z, t, s) : 1), tb = sstep(0, .5, t);
      P.push(X, Y, Z); U.push(t * L, s * W); T.push(t, s, pseed); C.push(ao * lerp(tint[0], 1, tb), ao * lerp(tint[1], 1, tb), ao * lerp(tint[2], 1, tb)); }
    for (let j = 0; j < NV - 1; j++) for (let i = 0; i < NU - 1; i++) { const A = o + j * NU + i, B = A + 1, Cc = A + NU, Dd = Cc + 1; I.push(A, B, Cc, B, Dd, Cc); }
    if (pp.rim && !LOD_NOW) rimOut(out, o, NU, NV, pp.rim, pp.rimK ?? .9); }   // P3: the coarse model (small on the screen) has no rim: it cannot show
  /* P1: a petal has a body. Along its free edge (the two sides and the tip; the base is hidden in the flower) a narrow band stands
     across the sheet, as thick as the petal, so seen edge-on a petal shows a lit rim instead of vanishing into a paper-thin line.
     The band's colour is the edge's own, a touch deeper. Cheap: two triangles per edge step. */
  function rimOut(out, o, NU, NV, h, kc) { const { P, I, U, C, T } = out, at = (i, j) => o + clamp(j, 0, NV - 1) * NU + clamp(i, 0, NU - 1), path = [];
    for (let j = 1; j < NV; j++) path.push([0, j]); for (let i = 1; i < NU; i++) path.push([i, NV - 1]); for (let j = NV - 2; j >= 1; j--) path.push([NU - 1, j]);
    const g = q => [P[q * 3], P[q * 3 + 1], P[q * 3 + 2]], o2 = P.length / 3;
    for (const [i, j] of path) { const a = g(at(i + 1, j)), b = g(at(i - 1, j)), c = g(at(i, j + 1)), d = g(at(i, j - 1)), du = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dv = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
      let n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]]; const l = Math.hypot(...n) || 1; n = n.map(x => x / l * h / 2);
      const q = at(i, j), p = g(q); for (const sg of [1, -1]) { P.push(p[0] + sg * n[0], p[1] + sg * n[1], p[2] + sg * n[2]); U.push(U[q * 2], U[q * 2 + 1]); T.push(T[q * 3], T[q * 3 + 1], T[q * 3 + 2]); C.push(C[q * 3] * kc, C[q * 3 + 1] * kc, C[q * 3 + 2] * kc); } }
    for (let k = 0; k < path.length - 1; k++) { const A = o2 + 2 * k, B = A + 1, Cc = A + 2, Dd = A + 3; I.push(A, B, Cc, B, Dd, Cc); } }
  /* P1: how open each point of a flower is: how far it lies below the flower's top surface there, and inside its outline. Deep in
     the ball it is in shade; on the surface and round the outside it is lit. Measured on the finished flower, so it is true for any build. */
  function openAO(out, from, R, k = .22, lo = .32) { const P = out.P, C = out.C, nb = 24, top = new Array(nb).fill(-1e9), side = new Array(nb).fill(0), n = P.length / 3; let z0 = 1e9, z1 = -1e9;
    for (let v = from; v < n; v++) { z0 = Math.min(z0, P[v * 3 + 2]); z1 = Math.max(z1, P[v * 3 + 2]); }
    const rb = r => clamp(Math.floor(r / (1.3 * R) * nb), 0, nb - 1), zb = z => clamp(Math.floor((z - z0) / (z1 - z0 + 1e-6) * nb), 0, nb - 1);
    for (let v = from; v < n; v++) { const r = Math.hypot(P[v * 3], P[v * 3 + 1]), z = P[v * 3 + 2]; top[rb(r)] = Math.max(top[rb(r)], z); side[zb(z)] = Math.max(side[zb(z)], r); }
    for (let i = nb - 2; i >= 0; i--) top[i] = Math.max(top[i], top[i + 1] - .15 * R); for (let i = 1; i < nb; i++) top[i] = Math.max(top[i], top[i - 1] - .15 * R);   // a top seen from a little to the side
    for (let v = from; v < n; v++) { const r = Math.hypot(P[v * 3], P[v * 3 + 1]), z = P[v * 3 + 2], dTop = Math.max(0, top[rb(r)] - z), dSide = Math.max(0, side[zb(z)] - r), a = lo + (1 - lo) * Math.max(Math.exp(-dTop / (k * R)), Math.exp(-dSide / (k * R)));
      C[v * 3] *= a; C[v * 3 + 1] *= a; C[v * 3 + 2] *= a; } }
  /* a turned part round the flower's axis (z): f(t, a) → [r, z]; col(t) → [r, g, b]. No seam: the ring wraps. */
  function latheOut(out, nT, seg, f, col) { const { P, I, U, C, T } = out, o = P.length / 3;
    for (let j = 0; j <= nT; j++) for (let i = 0; i < seg; i++) { const t = j / nT, a = i / seg * TAU, [r, z] = f(t, a); P.push(r * Math.cos(a), r * Math.sin(a), z); U.push(i / seg, t); T.push(t, 0, .5); C.push(...col(t)); }
    for (let j = 0; j < nT; j++) for (let i = 0; i < seg; i++) { const A = o + j * seg + i, B = o + j * seg + (i + 1) % seg, Cc = A + seg, Dd = B + seg; I.push(A, B, Cc, B, Dd, Cc); } }
  const GREEN_AO = t => { const v = .62 + .38 * t; return [v * .96, v, v * .9]; };
  /* the green under a bloom: the receptacle, from the stem to the petals' base, and (if asked) sepals that turn down and back */
  function calyxOut(out, rt, o = {}) { const rs = o.rs ?? .28, L = o.len ?? 1.3;
    latheOut(out, 10, 18, (t, a) => t < 1 ? [lerp(rs, rt, Math.pow(Math.sin(t * PI / 2), 1.3)) * (1 + .04 * Math.sin(5 * a)), lerp(-L, -.03, t)] : [0, -.02], GREEN_AO);
    for (let k = 0; k < (o.sep || 0); k++) { const th0 = -.8, kap = -1.1, Ls = o.sepL;
      petalSheet({ az0: k / o.sep * TAU + .4, dA: .16, tipR: .92, t0: .7, curl: .6, side: .3, wav: 0, k, notch: 0, wp: t => .25 + .75 * Math.pow(1 - t, .7),
        prof: (s, tf) => { const th = th0 + kap * tf; return [rt * .9 + Ls / kap * (Math.sin(th) - Math.sin(th0)), -.12 + Ls / kap * (Math.cos(th0) - Math.cos(th)), Math.cos(th), Math.sin(th), Ls]; },
        ao: (r, z, psi, Z, t) => .55 + .45 * t }, out, 9, 9, [.9, 1, .85]); } }
  /* cupped flowers (rose, peony, ranunculus): the bag maker's satin rose. Its heart is a run of petals each on a scaled copy of one bowl,
     a little larger petal by petal round the spiral (so they nest and never cross); round it, open petals, each a little further out
     and flatter than the one inside it. Here every number of it can be set, so the same build gives a rose, a peony or a ranunculus. */
  function cupOut(out, R, rot, o = {}) { const nc = o.nc ?? 13, no = o.no ?? 7, NU = o.NU ?? 19, NV = o.NV ?? 15, a = 1, b = .86, zc = R * .42, d = (k, v) => o[k] ?? v;
    const hz = (i, m) => (Math.sin(i * 12.9898 + rot * 78.233 + m * 3.7) * 43758.5453 % 1 + 1) % 1 - .5,
      shell = q => R * (d('sh0', .12) + d('sh1', .53) * Math.pow(q, 1.05)), psE = q => lerp(d('pe0', 3.05), d('pe1', 1.62), Math.pow(q, d('peP', .55))), zcq = q => zc + R * d('zq', 0) * Math.pow(1 - q, 1.2), rimZ = q => zcq(q) - b * shell(q) * Math.cos(psE(q));
    for (let k = 0; k < nc; k++) { const q = k / (nc - 1), rho = shell(q), ps = Math.max(.22, Math.acos(clamp((zcq(q) - .015 * R) / (b * rho), -1, 1))), pe = psE(q), zk = zcq(q), zCov = k < nc - 1 ? rimZ(Math.min(1, (k + 1.6) / (nc - 1))) : .3 * R;
      petalSheet({ az0: rot + k * GA + d('azJ', 0) * hz(k, 11), dA: lerp(d('dA0', .85), d('dA1', .5), Math.pow(q, .7)) * PI * (1 + .12 * hz(k, 1)), tipR: Math.max(d('tip0', 0), lerp(.02, .4, Math.sqrt(q)) * d('tK', 1)), t0: lerp(.86, .72, q), curl: lerp(.2, 1.3, q) * (1 + .5 * hz(k, 2)) * d('cK', 1), side: lerp(.1, 1.1, q) * d('sK', 1), wav: R * .01 * q * d('wK', 1), ruf: R * d('ruf', 0) * (o.rufIn ? lerp(.8, .7, q) * (shell(q) / R + .25) / .78 : .4 + .6 * q) * (1 + .6 * hz(k, 9)), rufH: d('rufH', .5), cup: R * d('hcup', 0) * q, k, notch: d('notch', .04), rim: o.rim,
        prof: (s, tf) => { const ps2 = ps + (pe - ps) * tf, sp = Math.sin(ps2), cp = Math.cos(ps2), ml = Math.hypot(a * cp, b * sp); return [a * rho * sp, zk - b * rho * cp, a * cp / ml, b * sp / ml, rho * ml * (pe - ps), ps2]; },
        ao: (r, z, psi, Z) => { const ex = sstep(zCov - .3 * R, zCov + .04 * R, z) * lerp(.3, 1, sstep(.35, 1.35, psi)); return (.4 + .6 * ex) * (.72 + .28 * sstep(0, .2 * R, Z)); } }, out, o.NUc ?? NU, o.NVc ?? NV, o.tint); }
    for (let j = 0; j < no; j++) { const q = no > 1 ? j / (no - 1) : 0, ra = R * lerp(d('ra0', .47), d('ra1', .62), q), th0 = lerp(d('th0', .62), d('th1', .2), q) + .025 * hz(j, 3), kap = lerp(d('kap0', .42), d('kap1', .3), q), Lo = R * lerp(d('lo0', .56), d('lo1', .7), q) * (1 + .22 * hz(j, 4));
      petalSheet({ az0: rot + .7 + j * GA + .3 * hz(j, 5), dA: lerp(.34, .3, q) * PI * (1 + .2 * hz(j, 6)) * d('odA', 1), tipR: d('otip', .4), t0: lerp(.74, .68, q) + .06 * hz(j, 7), curl: lerp(1.5, 2, q) * (1 + .5 * hz(j, 8)) * d('ocK', 1), side: lerp(1.3, 1.7, q) * d('osK', 1), s0: .5, wav: R * .014 * d('owK', 1), ruf: R * d('oruf', 0), k: nc + j, cup: R * .05 * d('cup', 1), notch: d('notch', .04), rim: o.rim, tw: d('otw', 0),
        prof: (s, tf) => { const th = th0 + kap * tf; return [ra + Lo / kap * (Math.sin(th) - Math.sin(th0)), .04 * R + Lo / kap * (Math.cos(th0) - Math.cos(th)), Math.cos(th), Math.sin(th), Lo]; },
        ao: (r, z, psi, Z) => (.4 + .6 * sstep(ra + .05 * R, ra + .4 * R, r)) * (.72 + .28 * sstep(0, .2 * R, Z)) }, out, NU, NV + d('NVo', 0), o.tint); }
    if (o.warp) warpOut(out, o.warp[0], o.warp[1], rot * 3.1); if (o.warp2) warpOut(out, o.warp2[0], o.warp2[1], rot * 1.7 + 4.4); return out; }
  /* P1: a ball of petals (peony, ranunculus). Every petal lies on its own shell, an egg round the axis; the shells nest one inside the
     next, and the inner ones sit higher (each centre drops by less than the shell grows, so a shell never leaves the one outside it). So
     the middle of the flower domes up into a ball, and petals that crowd each other never cross. Each petal runs up its shell from the
     base to its rim angle: the inner ones stand up and close over the middle, the outer (guard) petals curve in over the ball and hug it.
     Round tips that differ petal to petal (tipR, jag), a rim with body (rim), and the shade of how deep each point lies (openAO). */
  function ballOut(out, R, rot, o) { const n = o.n, b = .86, from = out.P.length / 3, hz = (i, m) => (Math.sin(i * 12.9898 + rot * 78.233 + m * 3.7) * 43758.5453 % 1 + 1) % 1 - .5;
    for (let k = 0; k < n; k++) { const q = k / (n - 1), guard = k >= n - (o.nG || 0), rho = R * lerp(o.rho0, o.rho1, Math.pow(q, o.rhoP || 1)), zc = R * lerp(o.zc0, o.zc1, q),
        ps = Math.max(.22, Math.acos(clamp((zc - .02 * R) / (b * rho), -1, 1))), pe = Math.max(ps + .3, o.pe(q, guard) + .1 * hz(k, 1));
      petalSheet({ az0: rot + k * GA + .15 * hz(k, 2), dA: o.dA(q, guard) * PI * (1 + .15 * hz(k, 3)), tipR: (guard ? o.gTip : o.tip) * (1 + .4 * hz(k, 4)), t0: guard ? .8 : .86, curl: guard ? o.gCurl : o.curl * (1 + .6 * hz(k, 5)), side: guard ? .15 : o.side, wp: guard ? (t => .5 + .5 * sstep(0, .5, t)) : undefined, s0: .55, wav: R * (o.wav || 0) * (.5 + q), ruf: R * (o.ruf || 0) * (guard ? .5 : .4 + .6 * q), cup: R * (o.cup || 0) * (guard ? .6 : 1) * (1 + .5 * hz(k, 7)), k, notch: o.notch * (1 + hz(k, 6)), jag: guard ? o.jag * .4 : o.jag, rim: guard || o.rimIn === undefined ? o.rim : o.rimIn, rimK: .92,
        prof: (s, tf) => { const p = ps + (pe - ps) * tf, sp = Math.sin(p), cp = Math.cos(p), ml = Math.hypot(cp, b * sp); return [rho * sp, zc - b * rho * cp, cp / ml, b * sp / ml, rho * ml * (pe - ps), p]; } }, out, o.NU, o.NV, o.tint); }
    if (o.warp) for (const [amp, sc, sd] of o.warp) warpOut(out, amp, sc, rot * 3.1 + sd);
    openAO(out, from, R, o.aoK || .22, o.aoLo || .32); return out; }
  /* P2: the peony made soft: smooth petal edges (no torn look), ruffles that run across each petal instead of a crumple of space, finer
     sheets, and guard petals that open out round the ball and overlap so no slit shows between them */
  const PEONY = lod => ({ n: lod ? 34 : 54, nG: 7, NU: lod ? 11 : 17, NV: lod ? 8 : 12, rho0: .1, rho1: .84, rhoP: .85, zc0: .62, zc1: .34,
    pe: (q, g) => g ? lerp(2.05, 1.85, (q - .86) / .14) : lerp(2.95, 2.4, Math.pow(q, .9)), dA: (q, g) => g ? .7 : lerp(.56, .4, q),
    tip: .2, gTip: .3, curl: .22, gCurl: .45, side: .12, notch: 0, jag: .02, wav: .01, ruf: .05, cup: .07, rim: 0, rimIn: 0, tint: [.95, .9, .86],
    warp: [[.09, .5, 0], [.035, 1.6, 7.7]], aoK: .24, aoLo: .4 });
  /* P3: the peony rebuilt on the rose's nested bowl (cupOut) instead of a ball of scales: many broad heart petals that wrap a good part of
     the way round (so what shows is layer on layer of soft rounded edges, not a spiral of points), each one cupped, its rim ruffled in a
     few long waves and crumpled by two smooth warps of space; the inner ones stand up and close over the middle into a dense dome; round
     them broad guard petals that open out and overlap. Its rims barely roll back: a rose's rolled rim is what a peony does not have. */
  const PEONY3 = lod => ({ nc: lod ? 26 : 44, no: 7, NU: lod ? 11 : 15, NV: lod ? 9 : 12, sh0: .07, sh1: .56, pe0: 3.0, pe1: 2.05, peP: .7, dA0: .44, dA1: .5, azJ: .9, rufIn: 1, rufH: .12, tip0: .42,
    cK: .32, sK: .4, wK: 2.5, tK: 1.6, ruf: .028, hcup: .05, notch: .02, rim: .03, zq: .28, ra0: .55, ra1: .64, th0: 1.02, th1: .72, kap0: .5, kap1: .4, lo0: .44, lo1: .52,
    odA: 1.25, otip: .3, ocK: .45, osK: .6, oruf: .03, owK: 2, cup: 1.4, tint: [.95, .9, .86], warp: [.17, .55], warp2: [.055, 1.5] });
  /* P4: the peony as a bomb peony (Sarah Bernhardt): it must not read as a rose. Outside, a few broad, round, cupped guard petals that
     open out and hold the ball; inside, a dense dome of many small petaloids standing up every which way (placed at random, not on a
     spiral), each one short, its edge frilled in many small waves and torn a little, the whole dome crumpled by a fine warp. No petal
     rolls back and none comes to a point: every tip is round. */
  function peonyOut(out, R, rot, lod) { const b = .86, from = out.P.length / 3, hz = (i, m) => hash3(i * 1.71 + rot * 3.3, m * 7.13, rot) - .5;
    /* the guard petals, a broad ring of five or six and a second, smaller ring inside them */
    const nG = 6, NUg = lod ? 11 : 23, NVg = lod ? 8 : 15;   // P5: one more row on the guard petals, spaced toward the tip (tw)
    for (let j = 0; j < nG + 3; j++) { const inner = j >= nG, q = inner ? (j - nG) / 2 : j / (nG - 1), ra = R * (inner ? .3 : .36), th0 = inner ? .42 + .05 * hz(j, 1) : .62 + .08 * hz(j, 1), kap = inner ? .55 : .85 + .15 * hz(j, 2), Lo = R * (inner ? .72 : .8) * (1 + .1 * hz(j, 3));
      petalSheet({ az0: rot + (inner ? (j - nG + .5) / 3 * TAU + .4 : j / nG * TAU) + .25 * hz(j, 4), dA: (inner ? .3 : .36) * PI * (1 + .12 * hz(j, 5)), tipR: .55, t0: .93, curl: .12, side: .18, s0: .6, wav: R * .025, ruf: R * .012, rufH: .3, cup: R * (inner ? .16 : .22), k: 200 + j, notch: .05 + .05 * hz(j, 6), jag: .03, rim: .03, tw: lod ? 0 : .5,
        wp: t => .3 + .7 * Math.pow(sstep(0, .7, t), .7),
        prof: (s, tf) => { const th = th0 + kap * tf; return [ra + Lo / kap * (Math.sin(th) - Math.sin(th0)), -.04 * R + Lo / kap * (Math.cos(th0) - Math.cos(th)), Math.cos(th), Math.sin(th), Lo]; },
        ao: (r, z, psi, Z, t) => .55 + .45 * sstep(.2, 1, t) }, out, NUg, NVg, [.95, .9, .86]); }
    /* the petaloids: each on its own egg-shaped shell (the shells nest, inner ones higher, so they crowd but never cross), standing up
       from the middle; short and narrow; an outer petaloid ends lower on its shell than an inner one, so the edges show at every height */
    const n = lod ? 42 : 72, NU = lod ? 9 : 15, NV = lod ? 6 : 8;
    for (let k = 0; k < n; k++) { const q = k / (n - 1), rho = R * lerp(.08, .6, Math.pow(q, .75)), zc = R * lerp(.7, .4, q),
        ps = Math.max(.22, Math.acos(clamp((zc - .02 * R) / (b * rho), -1, 1))), pe = Math.max(ps + .35, lerp(3.05, 2.35, Math.pow(q, .8)) + .32 * hz(k, 1));
      /* P5: up close the centre showed thin, sharp slivers: the narrowest petaloids are now a little broader with fully round ends (a
         shallower notch, a softer ragged edge), and the inner ones (where the slivers showed) have a body along the free edge like the guard
         petals, so one seen edge-on is a soft lit rim, not a knife-edge (full model only; one row fewer pays for it) */
      petalSheet({ az0: rot + hash3(k * .37, rot, 9.1) * TAU, dA: lerp(.5, .22, q) * PI * (1 + .25 * hz(k, 3)), tipR: .72 + .14 * hz(k, 4), t0: .9, curl: .1 + .1 * hz(k, 5), side: .15, s0: .55, wav: R * .02, ruf: R * (.045 + .018 * hz(k, 6)) * (.6 + .6 * q), rufF: 4.5, rufH: .25, cup: R * .06 * (1 + hz(k, 7)), k, notch: .025 * (1 + hz(k, 8)), jag: .018, jagF: 4, rim: q < .6 ? .028 : 0, rimK: .92,
        prof: (s, tf) => { const p = ps + (pe - ps) * tf, sp = Math.sin(p), cp = Math.cos(p), ml = Math.hypot(cp, b * sp); return [rho * sp, zc - b * rho * cp, cp / ml, b * sp / ml, rho * ml * (pe - ps), p]; } }, out, NU, NV, [.95, .9, .86]); }
    warpOut(out, .05 * R, .7 / R * 4.7, rot * 3.1); warpOut(out, .03 * R, 1.6 / R * 4.7, rot * 1.3 + 2.2);
    openAO(out, from, R, .2, .34); return out; }
  const RANUNC = lod => ({ n: lod ? 44 : 78, nG: 0, NU: lod ? 9 : 13, NV: lod ? 6 : 9, rho0: .2, rho1: .92, rhoP: .85, zc0: .5, zc1: .3,
    pe: q => lerp(2.55, 1.86, Math.pow(q, .75)), dA: q => lerp(.3, .26, q), tip: .5, gTip: .5, curl: .12, gCurl: .1, side: .15, notch: 0, jag: .04, rim: .02, tint: [.96, .99, .86],
    warp: [[.04, 1.3, 0], [.012, 5, 2.2]], aoK: .3, aoLo: .45 });
  /* a tulip: six petals on an egg-shaped cup, three outside and three in. Each petal has its own slightly smaller copy of the egg
     (the outer three by a step each, the inner three well inside), so where they overlap one always lies over the other. */
  function tulipOut(out, R, rot) { const Ar = R * .8, Bz = R * 1.22, ph0 = .34, zc = Bz * Math.cos(ph0), arc = ph1 => { let L = 0; for (let i = 0; i < 40; i++) { const p = lerp(ph0, ph1, (i + .5) / 40); L += Math.hypot(Ar * Math.cos(p), Bz * Math.sin(p)) * (ph1 - ph0) / 40; } return L; };
    for (let k = 0; k < 6; k++) { const inner = k & 1, idx = k >> 1, sc = inner ? .9 - .025 * idx : 1 - .025 * idx, ph1 = inner ? 3.12 : 3.05, L = arc(ph1);
      petalSheet({ az0: rot + k * PI / 3 + (inner ? .06 : 0), dA: PI / 3 * (inner ? 1.55 : 1.42), tipR: inner ? .05 : .2, t0: .88, curl: .12, side: .05, s0: .8, wav: 0, k, notch: 0, rim: .055, rimK: .93, wp: t => (.55 + .45 * Math.sin(Math.min(1, t * 1.25) * PI / 2)) * (inner ? 1 : 1 - .28 * sstep(.72, 1, t)),
        prof: (s, tf) => { const p = lerp(ph0, ph1, tf), tr = Ar * Math.cos(p), tz = Bz * Math.sin(p), l = Math.hypot(tr, tz), fl = inner ? 0 : R * (.015 + .012 * idx) * Math.pow(sstep(.45, 1, tf), 1.4); return [(Ar * Math.sin(p) * (1 - .1 * sstep(0, .35, 1 - tf) * (1 - tf))) * sc + fl, (zc - Bz * Math.cos(p)) * sc, tr / l, tz / l, L * sc]; },
        ao: (r, z, psi, Z, t) => (inner ? .55 : .8) + (inner ? .35 : .2) * sstep(.2, .95, t) }, out, LOD_NOW ? 10 : 17, LOD_NOW ? 8 : 15, [.92, .96, .78]); }
    warpOut(out, .03, .9, rot); return out; }
  /* P3: a calla lily: one spathe, a single sheet wrapped round the spadix. Low down its two margins overlap (the outer one a little further
     out, so they never cross) into a tight tube; above that they part, so the mouth opens down the front in a V and the margin climbs from
     the front to the pointed tip at the back. All along the open mouth the margin rolls back outward over a small radius (the turned lip
     that makes a calla read as a trumpet, not a shield); where the margins still overlap it lies flat, so the two never meet. The tip at
     the back bends back over. Spacing round the spathe is finer at the margins, where the roll is. */
  function callaOut(out, R) { const NU = LOD_NOW ? 23 : 35, NV = LOD_NOW ? 17 : 31, H = R * 3.2, tO = .36;
    const halfW = t => PI * (t < tO ? 1.07 - .1 * sstep(.2, tO, t) : .97 * Math.pow(Math.max(0, 1 - Math.pow((t - tO) / (1 - tO), 2.2)), .62)),
      ease = (a, b, t) => sstep(a, b, t) + 3 * (Math.max(0, t - .82) ** 2 - .0324 * sstep(.82, 1, t)),   // P5: as before up to the last fifth, but still moving at the very tip (no straight-up end): the same flower, without the lip
      rad = t => R * (.2 + .16 * sstep(0, .45, t) + .82 * Math.pow(ease(.3, 1, t), 1.35)),
      base = (s, t) => { const ph = s * halfW(t) + PI / 2, ov = 1 + .06 * (s + 1) / 2 * (1 - sstep(tO, tO + .2, t)), r = rad(t) * ov * (1 + .1 * sstep(.3, 1, t) * (1 - Math.cos(s * PI)) * .5) + R * .3 * Math.pow(ease(.4, 1, t), 2),
        z = H * t * (1 - .1 * sstep(.4, 1, t) * s * s) - R * .14 * Math.pow(ease(.45, 1, t), 2.2); return [r * Math.cos(ph), r * Math.sin(ph), z, ph]; };
    /* P5: the rows close up toward the tip (the spathe narrows to its point over the last few percent, which one row used to bridge in a
       single step, so seen from the side the tip had a little lip); and the point itself turns back smoothly, without the hook */
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const x = -1 + 2 * i / (NU - 1), s = Math.sin(x * PI / 2), uj = j / (NV - 1), t = uj + .42 * uj * (1 - uj) * sstep(.2, .6, uj), sg = Math.sign(s) || 1;
      const hw = halfW(t), arc = rad(t) * hw, wb = Math.min(R * .3, arc * .36 * (1 - .5 * sstep(.6, .95, t))), ue = (1 - Math.abs(s)) * arc, roll = sstep(tO + .02, tO + .2, t) * (1 - sstep(.55, .84, t));   // P4: the margins unroll well before the tip, so the two never meet in a crease there
      let [X, Y, Z, ph] = base(s, t);
      if (ue < wb && roll > 0 && arc > 1e-3) { const s0 = sg * (1 - wb / arc), B = base(s0, t), et = [-Math.sin(B[3]) * sg, Math.cos(B[3]) * sg, 0], no = [Math.cos(B[3]), Math.sin(B[3]), -.3], d = wb - ue;
        let a = 0, b = 0; for (let k = 0; k < 10; k++) { const u = (k + .5) / 10 * d, th = roll * 2.3 * Math.pow(u / wb, 1.7); a += Math.cos(th) * d / 10; b += Math.sin(th) * d / 10; }   // the roll tightens toward the margin: no kink where it starts
        X = B[0] + et[0] * a + no[0] * b; Y = B[1] + et[1] * a + no[1] * b; Z = B[2] + no[2] * b; }
      const ao = (.5 + .5 * sstep(0, .7, t)) * (.85 + .15 * sstep(0, .3, wb - ue)), tb = sstep(.05, .35, t);
      out.P.push(X, Y, Z); out.U.push(t * H, s * R * 2); out.T.push(t, s, .37); out.C.push(ao * lerp(.86, 1, tb), ao * lerp(.95, 1, tb), ao * lerp(.7, 1, tb)); }
    for (let j = 0; j < NV - 1; j++) for (let i = 0; i < NU - 1; i++) { const A = j * NU + i, B = A + 1, Cc = A + NU, Dd = Cc + 1; out.I.push(A, B, Cc, B, Dd, Cc); }
    if (!LOD_NOW) rimOut(out, 0, NU, NV, .04, .93); warpOut(out, .03, .8, 2); return out; }
  /* orchids: flat flowers, every part laid on the same gentle bowl at its own height (sepals under petals under the lip), so parts can
     overlap without crossing. Each part samples its own cell of a painted picture (veins, the waling-waling's chequered markings). */
  function orchidPart(out, ang, r0, L, W, zOff, cell, shape, lift) { const NU = LOD_NOW ? 9 : 15, NV = LOD_NOW ? 9 : 15, ca = Math.cos(ang), sa = Math.sin(ang), o = out.P.length / 3;
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const s = -1 + 2 * i / (NU - 1), t = j / (NV - 1), w = W * shape(t), al = r0 + t * L, x = al * ca - s * w * sa, y = al * sa + s * w * ca, rho = Math.hypot(x, y);
      const z = zOff + .032 * rho * rho - .0025 * rho * rho * rho + (lift ? lift(s, t, w) : 0), ao = .7 + .3 * sstep(0, .45, t);
      out.P.push(x, y, z); out.U.push((cell[0] + (s * .48 + .5)) * .5, (cell[1] + t * .98 + .01) * .5); out.T.push(t, s, hash3(ang, r0, L)); out.C.push(ao, ao, ao); }
    for (let j = 0; j < NV - 1; j++) for (let i = 0; i < NU - 1; i++) { const A = o + j * NU + i, B = A + 1, Cc = A + NU, Dd = Cc + 1; out.I.push(A, B, Cc, B, Dd, Cc); }  if (!LOD_NOW) rimOut(out, o, NU, NV, .04, .9); }
  const oval = (p, q = .1) => t => Math.pow(Math.max(0, Math.sin(PI * Math.min(1, t * (1 - q) + q))), p);
  function orchidOut(out, R, kind) { const D2 = PI / 180;
    if (kind === 'waling') {   // Vanda: flat and round, the lateral sepals the largest, the lip small
      orchidPart(out, -90 * D2 - .62, .1 * R, .92 * R, .34 * R, 0, [1, 0], oval(.55, .12)); orchidPart(out, -90 * D2 + .62, .1 * R, .92 * R, .34 * R, .012, [1, 0], oval(.55, .12));
      orchidPart(out, 90 * D2, .1 * R, .86 * R, .3 * R, .03, [0, 0], oval(.6, .15));
      orchidPart(out, 28 * D2, .12 * R, .84 * R, .3 * R, .12, [0, 0], oval(.6, .15)); orchidPart(out, 152 * D2, .12 * R, .84 * R, .3 * R, .13, [0, 0], oval(.6, .15));
      orchidPart(out, -90 * D2, .08 * R, .36 * R, .13 * R, .3, [0, 1], t => (.3 + .7 * sstep(0, .3, t)) * oval(.5, .3)(t), (s, t, w) => .5 * s * s * w * sstep(0, .5, t)); }
    else {   // Phalaenopsis: narrow sepals, two broad round petals over them, a three-lobed lip with its two little tendrils
      orchidPart(out, -90 * D2 - .55, .1 * R, .8 * R, .2 * R, 0, [1, 0], oval(.7)); orchidPart(out, -90 * D2 + .55, .1 * R, .8 * R, .2 * R, .012, [1, 0], oval(.7));
      orchidPart(out, 90 * D2, .1 * R, .82 * R, .2 * R, .03, [1, 0], oval(.7));
      const wavy = (s, t, w) => .1 * w * s * s * sstep(0, .6, t) + .06 * w * Math.sin(t * 9 + s * 2) * Math.pow(Math.abs(s), 3) * sstep(.3, 1, t) - .12 * w * sstep(.75, 1, t) * (1 - s * s);
      orchidPart(out, 12 * D2, .1 * R, .9 * R, .48 * R, .12, [0, 0], oval(.5, .05), wavy); orchidPart(out, 168 * D2, .1 * R, .9 * R, .48 * R, .13, [0, 0], oval(.5, .05), wavy);
      orchidPart(out, -90 * D2, .08 * R, .6 * R, .25 * R, .3, [0, 1], t => (.25 + .75 * sstep(0, .3, t)) * (.35 + .65 * Math.pow(Math.sin(PI * Math.min(1, t * .8 + .15)), .6) * (1 - .5 * sstep(.75, 1, t))), (s, t, w) => .7 * s * s * w * sstep(.05, .45, t) * (1 - sstep(.6, .9, t))); }
    { const d0 = out.U.length; latheOut(out, 2, 16, (t, a) => [.17 * R * t, -.01 + .02 * (1 - t)], t => [.75, .75, .75]); for (let i = d0; i < out.U.length; i += 2) { out.U[i] = .25; out.U[i + 1] = .04; } }   // P2: the heart behind the column, so no hole shows round it
    const c0 = out.U.length; latheOut(out, 8, 12, (t, a) => [(.085 * R) * Math.pow(Math.sin(PI * Math.min(1, t * .9 + .1)), .6) * (1 + .25 * Math.sin(a) * Math.sin(a)), .24 + t * .16 * R], t => [.9 + .08 * t, .9 + .08 * t, .86 + .08 * t]);   // the column
    for (let i = c0; i < out.U.length; i += 2) { out.U[i] = .75; out.U[i + 1] = .75; }   // P1: the column takes the plain cell of the picture
    warpOut(out, .03, 1, 5); return out; }
  /* the orchid's picture: a 2 × 2 atlas (upper petals and sepals · lateral sepals · lip · spare), painted for the chosen colour */
  const ORCH_TEX = new Map();
  /* P2: the waling-waling's markings are a net, not a grid: blotches of red-brown, each its own shape, parted by fine pale lines, that
     run together toward the base and thin out toward the tip. Drawn per pixel over a cell of the picture (a Voronoi net on jittered seeds). */
  function tessCell(g0, ci, cj, col, amt, nx = 11, ny = 15, sd = 3) { const x0 = ci * 256, y0 = 256 - cj * 256, cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(g0.canvas, x0, y0, 256, 256, 0, 0, 256, 256);
    const im = g.getImageData(0, 0, 256, 256), D = im.data, sx = [], sy = [], sr = [];
    let s2 = sd * 7919 + 1; const r = () => (s2 = (s2 * 16807) % 2147483647) / 2147483647;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { sx.push((i + .15 + .7 * r()) / nx); sy.push((j + .15 + .7 * r()) / ny); sr.push(r()); }
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const u = x / 256, t = 1 - y / 256, gi = Math.floor(u * nx), gj = Math.floor(t * ny); let d1 = 9, d2 = 9, k1 = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const ii = gi + a, jj = gj + b; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue; const k = jj * nx + ii, dx = (sx[k] - u) * nx, dy = (sy[k] - t) * ny * .8, d = Math.sqrt(dx * dx + dy * dy);
        if (d < d1) { d2 = d1; d1 = d; k1 = k; } else if (d < d2) d2 = d; }
      const e = clamp((d2 - d1) / .1, 0, 1), m = amt(u, t) * e * e * (3 - 2 * e) * (.65 + .5 * sr[k1]) * (1 - .35 * clamp(d1 / .7, 0, 1)), q = (y * 256 + x) * 4;
      D[q] = lerp(D[q], col[0], m); D[q + 1] = lerp(D[q + 1], col[1], m); D[q + 2] = lerp(D[q + 2], col[2], m); }
    g.putImageData(im, 0, 0); g0.save(); g0.setTransform(1, 0, 0, 1, 0, 0); g0.drawImage(cv, x0, y0); g0.restore(); }
  function orchidTex(kind, hex) { const key = kind + hex; if (ORCH_TEX.has(key)) return ORCH_TEX.get(key);
    const t = canvasTex(512, 512, (g) => { const cellDo = (ci, cj, f) => { g.save(); g.beginPath(); g.rect(ci * 256, 256 - cj * 256, 256, 256); g.clip(); g.translate(ci * 256, 512 - cj * 256); g.scale(256, -256); f(); g.restore(); };
      const base = new THREE.Color(hex), css = c => '#' + c.getHexString(), lighter = (k) => css(base.clone().lerp(new THREE.Color('#ffffff'), k)), darker = k => css(base.clone().multiplyScalar(k));
      let s2 = 31; const r = () => (s2 = (s2 * 16807) % 2147483647) / 2147483647;
      const veins = (col, a, n, w) => { g.strokeStyle = col; g.globalAlpha = a; g.lineWidth = w; for (let k = -n; k <= n; k++) { g.beginPath(); g.moveTo(.5, 0); g.quadraticCurveTo(.5 + k * .02, .5, .5 + k * .045, 1); g.stroke(); } g.globalAlpha = 1; };
      if (kind === 'waling') { const pinkHi = css(base.clone().lerp(new THREE.Color('#ffffff'), .45)), pinkLo = darker(.62), tess = (fill, line, y0, y1, a) => { g.fillStyle = fill; g.fillRect(0, 0, 1, 1); g.globalAlpha = a; g.strokeStyle = line; g.lineWidth = .012;
          for (let y = y0; y < y1; y += .055) for (let x = 0; x < 1; x += .06) { g.beginPath(); g.rect(x + (r() - .5) * .01, y + (r() - .5) * .01, .045 + r() * .01, .04 + r() * .01); g.fillStyle = line; g.globalAlpha = a * (.25 + .35 * r()) * (1 - (y - y0) / (y1 - y0)); g.fill(); } g.globalAlpha = 1; };
        cellDo(0, 0, () => { const gr = g.createLinearGradient(0, 0, 0, 1); gr.addColorStop(0, pinkHi); gr.addColorStop(.5, css(base.clone().lerp(new THREE.Color('#ffffff'), .25))); gr.addColorStop(1, css(base)); g.fillStyle = gr; g.fillRect(0, 0, 1, 1); const gm = g.createLinearGradient(0, 0, 1, 0); gm.addColorStop(0, 'rgba(255,255,255,.35)'); gm.addColorStop(.2, 'rgba(255,255,255,0)'); gm.addColorStop(.8, 'rgba(255,255,255,0)'); gm.addColorStop(1, 'rgba(255,255,255,.35)'); g.fillStyle = gm; g.fillRect(0, 0, 1, 1); veins(darker(.6), .1, 7, .005); });
        cellDo(1, 0, () => { const gr = g.createLinearGradient(0, 0, 0, 1); gr.addColorStop(0, css(base.clone().lerp(new THREE.Color('#f4e2c8'), .5))); gr.addColorStop(.35, '#dcb77a'); gr.addColorStop(1, '#cfa461'); g.fillStyle = gr; g.fillRect(0, 0, 1, 1); veins('#7a2f22', .12, 8, .005); });
        cellDo(0, 1, () => { g.fillStyle = '#5c1f2c'; g.fillRect(0, 0, 1, 1); veins('#c56b84', .5, 5, .012); g.fillStyle = '#e8c070'; g.beginPath(); g.ellipse(.5, .18, .16, .12, 0, 0, TAU); g.fill(); });
        const deep = hex.toUpperCase() === '#CF5F93' ? 1.15 : 1;
        tessCell(g, 0, 0, [160, 62, 66], (u, t) => .32 * deep * (1 - sstep(.1, .5, t)) * (1 - .7 * sstep(.3, .48, Math.abs(u - .5))), 12, 16, 5);
        tessCell(g, 1, 0, [128, 48, 36], (u, t) => .8 * (.35 + .65 * sstep(.05, .3, t)) * (1 - .45 * sstep(.7, 1, t)), 13, 17, 9); }
      else { const white = base.getHSL({}).l > .85, lipC = white ? '#e7c24f' : css(base.clone().multiplyScalar(.62).lerp(new THREE.Color('#9b1f5a'), .35));
        cellDo(0, 0, () => { const gr = g.createRadialGradient(.5, 0, 0, .5, 0, 1.1); gr.addColorStop(0, white ? '#f4efe2' : darker(.86)); gr.addColorStop(1, lighter(.12)); g.fillStyle = gr; g.fillRect(0, 0, 1, 1); veins(darker(.75), .035, 7, .006); const gl = g.createRadialGradient(.5, .55, 0, .5, .55, .6); gl.addColorStop(0, 'rgba(255,255,255,.16)'); gl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.fillRect(0, 0, 1, 1); });
        cellDo(1, 0, () => { const gr = g.createLinearGradient(0, 0, 0, 1); gr.addColorStop(0, white ? '#eeeadc' : darker(.88)); gr.addColorStop(1, lighter(.08)); g.fillStyle = gr; g.fillRect(0, 0, 1, 1); veins(darker(.75), .035, 5, .006); });
        cellDo(0, 1, () => { g.fillStyle = white ? '#f8f5ee' : lipC; g.fillRect(0, 0, 1, 1);   // P2: the lip: a yellow callus at its throat, red lines fanning over the side lobes, a few red dots
          const cg = g.createRadialGradient(.5, .2, 0, .5, .2, .2); cg.addColorStop(0, white ? '#f2b62e' : '#f4c64e'); cg.addColorStop(.55, white ? '#eaa22a' : '#e09a3a'); cg.addColorStop(1, 'rgba(240,180,60,0)'); g.fillStyle = cg; g.beginPath(); g.ellipse(.5, .2, .2, .16, 0, 0, TAU); g.fill();
          g.strokeStyle = white ? 'rgba(196,40,58,.7)' : 'rgba(70,8,36,.55)'; g.lineWidth = .007; for (let k = -6; k <= 6; k++) { if (Math.abs(k) < 2) continue; g.beginPath(); g.moveTo(.5 + k * .01, .08); g.quadraticCurveTo(.5 + k * .04, .22, .5 + k * .075, .42); g.stroke(); }
          g.fillStyle = white ? 'rgba(200,50,60,.7)' : 'rgba(80,10,40,.6)'; for (let i = 0; i < 26; i++) { g.beginPath(); g.arc(.32 + r() * .36, .22 + r() * .2, .005 + r() * .007, 0, TAU); g.fill(); } }); }
      cellDo(1, 1, () => { g.fillStyle = '#f2efe6'; g.fillRect(0, 0, 1, 1); });
    }, { colorSpace: THREE.SRGBColorSpace, anisotropy: 4 }); ORCH_TEX.set(key, t); return t; }
  /* sampaguita (Jasminum sambac): a small double flower, two whorls of oval petals, the inner whorl standing higher; and a bud */
  function sampOut(out, lo) {   // P3: a double sampaguita: three whorls of broad, round-tipped, waxy petals that overlap, each cupped, the inner ones standing up round the heart
    for (const [w, n, th0, kap, L, r0, k0] of [[0, 8, .42, -.3, .62, .1, 1.18], [1, 7, .95, -.32, .46, .06, 1.22], [2, 5, 1.32, -.18, .3, .02, 1.3]])
      for (let k = 0; k < n; k++) petalSheet({ az0: k / n * TAU + w * .41 + .2 * Math.sin(k * 2.3 + w), dA: PI / n * k0, tipR: .22, t0: .78, curl: .25, side: .12, wav: .006, k: k + w * 9, notch: 0, cup: .05, s0: .7,
        wp: t => { const r = r0 + L * t * Math.cos(th0 + kap * t * .5), hw = L * (w === 2 ? .42 : .34) * Math.sqrt(Math.max(.42, 1 - ((t - .4) / .66) ** 2)); return clamp(hw / Math.max(.03, r * PI / n * k0), .05, 4); },
        prof: (s, tf) => { const th = th0 + kap * tf; return [r0 + L / kap * (Math.sin(th) - Math.sin(th0)), .02 + .035 * w + L / kap * (Math.cos(th0) - Math.cos(th)), Math.cos(th), Math.sin(th), L]; },
        ao: (r, z, psi, Z, t) => .66 + .34 * t }, out, lo ? 6 : 11, lo ? 5 : 10, [.9, .95, .8]);   // P5: and a coarse one (800 triangles, not 3,700) for a garland seen whole
    latheOut(out, 4, 10, (t, a) => [.13 * (1 - t), -.35 + t * .37], t => [.75, .85, .6]); return out; }
  function budOut(out) { latheOut(out, 14, 12, (t, a) => [.24 * Math.pow(Math.sin(PI * Math.min(1, t * .93 + .07)), .75) * (1 - .35 * sstep(.6, 1, t)) * (1 + .06 * Math.cos(5 * a + t * 5)), t * 1.15 - .1],
    t => { const g = sstep(0, .2, t); return [lerp(.68, 1, g), lerp(.82, 1, g), lerp(.55, .96, g)]; }); return out; }
  /* leaves: a round eucalyptus coin, and a pointed ruscus leaf folded down its vein. Both along +x from the base, face +z, 1 cm long */
  function leafOut(out, kind, lo) { const NU = kind === 'euc' ? (lo ? 6 : 9) : lo ? 5 : 9, NV = kind === 'euc' ? (lo ? 7 : 11) : lo ? 7 : 11, o = out.P.length / 3;
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const s = -1 + 2 * i / (NU - 1), t = j / (NV - 1);
      const hw = kind === 'euc' ? .5 * Math.sqrt(Math.max(.002, 1 - (2 * t - 1) ** 2)) : .2 * Math.pow(Math.max(.01, Math.sin(PI * Math.pow(t, .72))), .85), y = s * hw,
        z = kind === 'euc' ? .1 * (s * s) * hw * 2 + .03 * Math.sin(PI * t) : .09 * Math.abs(s) * hw * 2 + .06 * Math.sin(PI * t) - .03 * t * t, ao = .7 + .3 * sstep(0, .4, t);
      out.P.push(t, y, z); out.U.push(t, s * hw); out.T.push(t, s, .5); out.C.push(ao, ao, ao); }
    for (let j = 0; j < NV - 1; j++) for (let i = 0; i < NU - 1; i++) { const A = o + j * NU + i, B = A + 1, Cc = A + NU, Dd = Cc + 1; out.I.push(A, B, Cc, B, Dd, Cc); } return out; }
  /* P3: one baby's breath floret, a tiny double flower: three little whorls of round petals, the outer ones open, the inner ones standing
     up and closing over the middle, so up close it reads as a frilly flower (not a bead) and from afar as a white puff. 12 petals of 8
     triangles, drawn from both sides; paler on top, shaded underneath. */
  /* P5: and a coarse floret for clouds seen small (most of a full bouquet view) and for the froth tucked deep in the gaps: the same two
     whorls, five open petals and three standing ones, each a single strip (28 triangles, not 72); at a few pixels the two cannot be told
     apart, and the clouds can be twice as full for less */
  function gypGeo(lo) { const out = newOut();
    for (const [n, th0, kap, L, r0, sd] of lo ? [[5, .45, 1.1, .17, .03, 0], [3, 1.15, .7, .14, .015, .6]] : [[5, .45, 1.1, .17, .03, 0], [4, 1.15, .7, .13, .015, .6]])
      for (let k = 0; k < n; k++) petalSheet({ az0: k / n * TAU + sd, dA: PI / n * 1.35, tipR: .25, t0: .9, curl: .1, side: .05, wav: .006, ruf: .012, k: k + n * 3, notch: 0, wp: t => .75 + .25 * Math.sin(Math.min(1, t * 1.3) * PI / 2),
        prof: (s, tf) => { const th = th0 + kap * tf; return [r0 + L / kap * (Math.sin(th) - Math.sin(th0)), L / kap * (Math.cos(th0) - Math.cos(th)) - .04, Math.cos(th), Math.sin(th), L]; },
        ao: (r, z, psi, Z, t) => .62 + .38 * t }, out, lo ? (n === 5 ? 3 : 2) : 3, lo ? 2 : 3, [.95, .97, .9]);   // P4: three columns a petal (a floret is 2-3 mm across: the fourth never showed)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out.P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(out.C, 3)); g.setIndex(out.I); g.rotateX(-PI / 2); g.computeVertexNormals(); return g; }
  /* P5: the speck: a floret as five little triangular petals round an open middle (5 triangles), for froth deep in a gap seen from a
     normal distance, where a floret is three or four pixels across; a little larger than the floret, as a tiny bright thing spreads
     on the eye (and a speck of one pixel would flicker away) */
  function gypPuffGeo() { const P = [], C = [], I = [];
    for (let k = 0; k < 5; k++) { const a = k / 5 * TAU, o = P.length / 3; for (const [da, rr, z, c] of [[-.5, .06, .0, .74], [0, .26, .07, 1], [.5, .06, .0, .74]]) { P.push(rr * Math.cos(a + da), rr * Math.sin(a + da), z); C.push(c, c, c * .96); } I.push(o, o + 1, o + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.rotateX(-PI / 2); g.computeVertexNormals(); return g; }
  function mergeVerts(g) { const p = g.attributes.position, map = new Map(), P = [], idx = []; for (let i = 0; i < p.count; i++) { const k = Math.round(p.getX(i) * 1e4) + ',' + Math.round(p.getY(i) * 1e4) + ',' + Math.round(p.getZ(i) * 1e4); let j = map.get(k); if (j === undefined) { j = P.length / 3; map.set(k, j); P.push(p.getX(i), p.getY(i), p.getZ(i)); } idx.push(j); }
    const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ng.setIndex(idx); return ng; }

  /* ═══ each flower, modelled once (a few turned variants), with how wide it sits and how tall it stands ═══ */
  const TPL = {};
  /* P2: a hidden bowl of petal under a cupped flower's petals, a little inside one of its shells: wherever two petals part, what shows
     through is more petal deep in shade, never the green cup under the flower or the room behind it */
  function coreBowl(out, rho, zc, z0, z1) { latheOut(out, 6, 20, (t, a) => { const z = lerp(z0, z1, t), c = clamp((zc - z) / (.86 * rho), -1, 1); return [rho * Math.sqrt(1 - c * c) * .95, z]; }, t => { const g = .3 + .15 * t; return [g, g, g]; }); }
  let LOD_NOW = 0;
  const SIZE_R = { rose: 3.0, peony: 4.7, ranunculus: 2.5, tulip: 2.2, calla: 2.0, orchid: 3.7, waling: 3.5 };
  function template(type, v, lod = 0) { const key = type + v + (lod ? 'L' : ''); if (TPL[key]) return TPL[key]; const R = SIZE_R[type], parts = [], petal = newOut(), green = newOut(); let extra = null; LOD_NOW = lod;
    if (type === 'rose') { const Rb = v === 3 ? R * .72 : R; coreBowl(petal, Rb * (.12 + .53 * Math.pow(.86, 1.05)), .42 * Rb, -.06 * Rb, .32 * Rb); if (v !== 3) latheOut(petal, 3, 20, (t, a) => [lerp(.3, .78, t) * R, lerp(-.07, .08, t) * R], t => [.3, .3, .3]); const op = [[1.85, .62, .42, 9], [1.68, .56, .34, 10], [2.02, .7, .5, 8], [2.5, 1, .82, 3]][v];   // P2: each variant opens its own amount; v3 is a bud
      cupOut(petal, R * (v === 3 ? .72 : 1), .2 + v * 1.13, { NU: lod ? 11 : 21, NV: lod ? 8 : 13, NVo: lod ? 0 : 1, otw: lod ? 0 : .5, NUc: lod ? 11 : 29, NVc: lod ? 8 : 12, rim: .04, no: op[3], odA: 1.22, pe1: op[0], th0: op[1], th1: op[2], kap0: .9, kap1: .62, lo0: v === 3 ? .5 : .6, lo1: v === 3 ? .55 : .72, warp: [.05, .9] }); calyxOut(green, .4 * Rb, { sep: 5, sepL: (v === 3 ? .32 : .21) * Rb }); }
    else if (type === 'peony') { coreBowl(petal, R * .5, R * .5, -.02 * R, .5 * R); peonyOut(petal, R, .4 + v * 1.7, lod); calyxOut(green, .42 * R, { sep: 0, rs: .32 }); }
    else if (type === 'ranunculus') { const o = RANUNC(lod); coreBowl(petal, R * lerp(o.rho0, o.rho1, Math.pow(.72, o.rhoP)), R * lerp(o.zc0, o.zc1, .72), 0, R * lerp(o.zc0, o.zc1, .72) * .9); ballOut(petal, R, .9 + v * 2.1, o); calyxOut(green, .3 * R, { sep: 0 });
      /* the green eye: a small button in the middle, showing through the innermost petals */
      const ez = R * o.zc0, er = R * .075; latheOut(green, 6, 14, (t, a) => { const th = t * PI * .62; return [er * Math.sin(th) * (1 + .08 * Math.sin(6 * a)), ez + er * .6 * Math.cos(th) - er * .35]; }, t => [.5 + .15 * (1 - t), .62, .45]); }
    else if (type === 'tulip') { tulipOut(petal, R, v * .5); calyxOut(green, .27 * R, { len: 1, rs: .3 }); extra = newOut();
      /* P2: inside the cup, what a tulip has: a pale three-lobed pistil and six stamens round it, so its open mouth is never empty */
      latheOut(extra, lod ? 4 : 8, lod ? 6 : 12, (t, a) => [R * (.07 + .05 * sstep(.75, 1, t) * (1 + .5 * Math.cos(3 * a))) * (t > .97 ? .4 : 1), R * lerp(.05, .78, t)], t => [.95, 1, .82]);
      for (let k = 0; k < (lod ? 0 : 6); k++) { const a = k / 6 * TAU + .5, ca = Math.cos(a), sa = Math.sin(a), o0 = extra.P.length / 3;
        latheOut(extra, 5, 5, (t, b) => [R * (t < .62 ? .018 : .045 * Math.sin(PI * Math.min(1, (t - .62) / .38 * .95 + .05))), R * lerp(.08, .72, t)], t => t < .62 ? [.92, .95, .8] : [.5, .37, .17]);
        for (let i = o0; i < extra.P.length / 3; i++) { const x = extra.P[i * 3], y = extra.P[i * 3 + 1], z = extra.P[i * 3 + 2], rr = R * .17 * sstep(.05 * R, .5 * R, z); extra.P[i * 3] = x + ca * rr; extra.P[i * 3 + 1] = y + sa * rr; } } }
    else if (type === 'calla') { callaOut(petal, R); latheOut(green, 10, 16, (t, a) => [lerp(.38, .4, t) * (t > .97 ? .5 : 1), lerp(-1.6, .5, t)], GREEN_AO); extra = newOut(); latheOut(extra, 12, 12, (t, a) => [.17 * R * Math.pow(Math.sin(PI * Math.min(1, t * .55 + .45)), .5), .6 + t * 1.55 * R], t => [.8 + .2 * t, .8 + .2 * t, .8 + .2 * t]); }
    else { orchidOut(petal, R, type); latheOut(green, 6, 10, (t, a) => [.16 * (1 - .4 * t), lerp(-1.2, -.03, t)], GREEN_AO); }
    const geos = { petal: outGeo(petal), green: outGeo(green) }; if (extra) geos.spadix = outGeo(extra);
    const pp = geos.petal.attributes.position, rs = []; let h = 0; for (let i = 0; i < pp.count; i++) { rs.push(Math.hypot(pp.getX(i), pp.getY(i))); h = Math.max(h, pp.getZ(i)); } rs.sort((x, y) => x - y); let rf = rs[Math.floor(rs.length * .97)]; const rmax = rs[rs.length - 1];
    /* P5: the finer rims (rose, peony) and the cleaner calla tip move a few points outward and so nudge the measured width by 1 to 2 %;
       the bouquet is laid out with the sizes it had, so an arrangement stays as it was (the blooms themselves are the same size) */
    const keep = !lod && LAYOUT_SIZE[type + v]; if (keep) { rf = keep[0]; h = keep[1]; }
    return TPL[key] = { geos, rf, rmax, h, R, verts: pp.count }; }
  const LAYOUT_SIZE = { rose0: [3.230751452539343, 1.8750051259994507], rose1: [3.2120297899859107, 1.7831661701202393], rose2: [3.1717939165955173, 2.0389349460601807], rose3: [1.7949530988497866, 2.0468053817749023],
    peony0: [3.358853924505147, 4.2052531242370605], peony1: [3.3594622697387764, 4.221013069152832], calla0: [3.185546666862127, 6.134180545806885] };
  const VARIANTS = { rose: 3, peony: 2, ranunculus: 2, tulip: 2, calla: 1, orchid: 1, waling: 1 };
  const LEAF = {}, leafGeo = (k, lo) => LEAF[k + (lo ? 'L' : '')] || (LEAF[k + (lo ? 'L' : '')] = outGeo(leafOut(newOut(), k, lo)));
  let SAMP_LO = null, SAMP_GEO = null, BUD_GEO = null, GYP_GEO = null, GYP_LO = null, GYP_PUFF = null;
  const sampGeo = lo => lo ? SAMP_LO || (SAMP_LO = outGeo(sampOut(newOut(), true))) : SAMP_GEO || (SAMP_GEO = outGeo(sampOut(newOut()))), budGeo = () => BUD_GEO || (BUD_GEO = outGeo(budOut(newOut()))), gypG = () => GYP_GEO || (GYP_GEO = gypGeo()), gypGL = () => GYP_LO || (GYP_LO = gypGeo(true)), gypGP = () => GYP_PUFF || (GYP_PUFF = gypPuffGeo());

  /* ═══ materials ═══
     Petals: soft and a little velvety (sheen), with the light that comes through a thin petal: lit from behind, it glows warm instead of
     going dark. The baked shade in each vertex (deep in the flower, under the petal outside it) also takes away the shine there. */
  const VEIN = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); let s2 = 5; const r = () => (s2 = (s2 * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 70; i++) { const y = r() * h, a = .05 + r() * .12; g.strokeStyle = r() < .5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`; g.lineWidth = .8 + r() * 1.6; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * .03 + i) * 2); g.stroke(); } },
    { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }); VEIN.repeat.set(.5, 1.6);
  /* P2: the petal shader. A real petal is a thin, living sheet: deeper in colour at its base and paler (or, in the darkest flowers,
     deeper) at its edge; fine veins fan out from the base; its colour is never quite even; and it lets light through, most at its thin
     rim, coming out deeper in its own colour. All of it is painted from where each point lies on its petal (aPet), so it costs a few
     lines per pixel, no pictures and no extra passes. The veins are drawn anti-aliased and fade out when they get finer than a pixel. */
  const PET_HEAD = `varying vec4 vPet; uniform vec3 uBase, uEdge, uThruC; uniform vec4 uVein, uMisc, uTr; float pVeinL = 0.;
  float pHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
  float pNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); return mix( mix( pHash( i ), pHash( i + vec2( 1., 0. ) ), f.x ), mix( pHash( i + vec2( 0., 1. ) ), pHash( i + vec2( 1. ) ), f.x ), f.y ); }`;
  const PET_COLOR = `{ float t = vPet.x, s = vPet.y, sd = vPet.z, zn = vPet.w;
    vec3 gr = t < .42 ? mix( uBase, vec3( 1. ), smoothstep( 0., .42, t ) ) : mix( vec3( 1. ), uEdge, smoothstep( .42, 1., t ) );
    float vc = s * uVein.y * ( .75 + .25 * t ) + ( 1. - uVein.z ) * ( .3 * pNoise( vec2( sd * 40., t * 2.2 ) ) + .08 * sin( t * 7. + s * 2. + sd * 20. ) ), fw = fwidth( vc ), d = abs( fract( vc + .5 ) - .5 ), vw = uVein.w * ( .5 + pNoise( vec2( floor( vc ) * 3.7 + sd * 11., t * 4. ) ) );
    pVeinL = ( 1. - smoothstep( vw, vw + 1.5 * fw + .03, d ) ) * ( 1. - smoothstep( .18, .45, fw ) ) * ( 1. - .55 * smoothstep( .3, 1., t ) );
    if ( uVein.z > .5 ) pVeinL = pow( .5 + .5 * cos( 6.2832 * vc ), 3. ) * ( 1. - smoothstep( .12, .3, fw ) ) * ( 1. - .75 * smoothstep( .15, .8, t ) );   // P3: rose, peony, ranunculus: soft striations, strongest near the base, never a drawn line
    float m = pNoise( vec2( s * 2.2 + sd * 31., t * 2.6 + sd * 7. ) ) - .5;
    diffuseColor.rgb *= gr * ( 1. - uVein.x * pVeinL ) * ( 1. + uMisc.x * m ) * mix( 1. - uMisc.y, 1., smoothstep( .0, .6, zn ) ); }`;
  const PET_LIGHT = `{ float pv = clamp( dot( normal, normalize( vViewPosition ) ), 0., 1. ); vec3 kd = normalize( ( viewMatrix * vec4( ${KEY_DIR.x.toFixed(3)}, ${KEY_DIR.y.toFixed(3)}, ${KEY_DIR.z.toFixed(3)}, 0. ) ).xyz );
    float through = max( 0., -dot( normal, kd ) ), thin = smoothstep( .5, 1., max( abs( vPet.y ), vPet.x ) ), ao = vColor.g;
    vec3 tc = pow( max( diffuseColor.rgb, vec3( 1e-4 ) ), vec3( 1.3 ) ) * uThruC;
    reflectedLight.indirectDiffuse += tc * ( uTr.x + uTr.y * pow( 1. - pv, 2. ) * ( 1. + uMisc.z * thin ) + uTr.z * through * ( 1. + 2. * uMisc.z * thin ) * ( 1. - .3 * pVeinL * step( .001, uVein.x ) ) ) * ao;
    float occ = ao * ao; reflectedLight.directSpecular *= occ; reflectedLight.indirectSpecular *= occ; reflectedLight.directDiffuse *= mix( .5, 1., ao ); }`;
  function petalShader(m, U) { m.userData.U = U; m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aPet; varying vec4 vPet;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPet = aPet;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + PET_HEAD).replace('#include <color_fragment>', '#include <color_fragment>\n' + PET_COLOR).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + PET_LIGHT); }; }
  /* how each kind of flower is coloured along its petal. base/edge: the colour wanted there; returned as a multiplier of the petal's own */
  const _hsl = {};
  function petalLook(type, hex) { const c = new THREE.Color(hex), hsl = c.getHSL(_hsl), white = hsl.l > .84 && (hsl.s < .6 || hsl.l > .9), dark = hsl.l < .32, cream = !white && hsl.l > .78;
    const tgt = (dh, ds, dl) => new THREE.Color().setHSL((hsl.h + dh + 1) % 1, clamp(hsl.s + ds, 0, 1), clamp(hsl.l + dl, 0, 1)), mul = t => new THREE.Vector3(clamp(t.r / Math.max(c.r, .02), .25, 1.6), clamp(t.g / Math.max(c.g, .02), .25, 1.6), clamp(t.b / Math.max(c.b, .02), .25, 1.6)), v = (x, y, z) => new THREE.Vector3(x, y, z);
    const L = { base: v(1, 1, 1), edge: v(1, 1, 1), vein: [.04, 16, 0, .07], misc: [.07, .14, .8], tr: [.12, .12, .3], thru: v(1.05, .97, .9) };
    const green = k => v(1 - .1 * k, 1 - .02 * k, 1 - .3 * k);
    if (type === 'rose') { L.base = white || cream ? green(.9) : mul(tgt(-.01, .18, -.09)); L.edge = dark ? mul(tgt(0, .05, -.06)) : white ? v(1, 1, 1) : mul(tgt(.005, -.08, .07)); L.vein = [.07, 13, .85, .028]; }
    else if (type === 'peony') { L.base = white || cream ? green(.6) : mul(tgt(-.015, .2, -.08)); L.edge = white ? v(1.02, 1.01, 1.03) : mul(tgt(.01, -.12, .1)); L.vein = [.06, 15, .85, .028]; L.misc = [.08, .16, 1]; L.tr = [.14, .14, .36]; }
    else if (type === 'ranunculus') { L.base = white || cream ? green(1) : mul(tgt(-.02, .15, -.08)); L.edge = white || cream ? v(1, 1, 1) : mul(tgt(.01, -.05, .06)); L.vein = [.07, 11, .85, .03]; L.misc = [.06, .2, 1.1]; L.tr = [.14, .15, .38]; }
    else if (type === 'tulip') { L.base = white || cream ? green(1.6) : mul(tgt(.04, .05, -.1)); L.edge = white ? v(1, 1, 1) : mul(tgt(0, -.05, .05)); L.vein = [.05, 26, 0, .05]; L.misc = [.05, .12, .6]; }
    else if (type === 'calla') { L.base = white || cream ? green(2.2) : mul(tgt(-.02, .05, -.18)); L.edge = dark ? mul(tgt(0, 0, -.04)) : v(1, 1, 1); L.vein = [.035, 34, 0, .05]; L.misc = [.04, .1, .5]; }
    else if (type === 'samp') { L.base = green(1); L.vein = [.04, 7, 0, .07]; L.misc = [.04, .1, .8]; }
    else if (type === 'orchid' || type === 'waling') { L.vein = [.06, 18, 0, .05]; L.misc = [.04, .05, .9]; L.tr = [.2, .15, .34]; }
    if (dark) L.tr = [L.tr[0] * .6, L.tr[1] * .8, L.tr[2] * 1.2];
    L.vein[0] *= white || cream ? .5 : hsl.l > .7 ? .7 : 1;
    if (white || cream) { L.tr = [L.tr[0] + .1, L.tr[1], L.tr[2]]; L.misc[1] *= .7; }
    return L; }
  const MATS = new Map();
  function petalMatR(hex, o = {}) { const type = o.type || 'rose', key = 'p' + hex + type + (o.map ? o.map.uuid : ''); if (MATS.has(key)) return MATS.get(key);
    const col = new THREE.Color(hex), lum = col.r * .2126 + col.g * .7152 + col.b * .0722, h0 = col.getHSL({}); col.multiplyScalar(lerp(1, .985, sstep(.5, .9, lum)));
    if (h0.l > .66 && h0.s > .12 && !o.map) { const h1 = col.getHSL({}); col.setHSL(h1.h, Math.min(1, h1.s * 1.12 + .1), h1.l - .02); }   // P2: film (ACES) bleaches pale colours; a pastel is given back the colour it loses
    const m = new THREE.MeshPhysicalMaterial({ color: o.map ? new THREE.Color('#ffffff') : col, map: o.map || null, roughness: o.r ?? .66, metalness: 0, sheen: o.sheen ?? .7, sheenRoughness: o.sr ?? .42, sheenColor: shade(hex, 1.12), envMapIntensity: o.env ?? .3, side: THREE.DoubleSide, vertexColors: true, clearcoat: o.cc || 0, clearcoatRoughness: .4 });
    const L = petalLook(type, hex), tr = o.tr || L.tr; petalShader(m, { uBase: { value: L.base }, uEdge: { value: L.edge }, uThruC: { value: L.thru }, uVein: { value: new THREE.Vector4(...L.vein) }, uMisc: { value: new THREE.Vector4(...L.misc, 0) }, uTr: { value: new THREE.Vector4(...tr, 0) } });
    m.customProgramCacheKey = () => 'petal2' + (o.map ? 'm' : '') + (o.cc ? 'c' : ''); MATS.set(key, m); return m; }
  /* each kind's petal: roses and peonies velvety (a soft sheen, no gloss); orchids waxy (a smooth clear coat over the colour); tulips
     satiny; callas smooth and waxy; ranunculus thin as tissue, so more light comes through */
  function matFor(type, hex) { if (type === 'orchid' || type === 'waling') return petalMatR(hex, { type, map: orchidTex(type, hex), r: .48, sheen: .2, cc: .35, env: .55 });
    if (type === 'tulip') return petalMatR(hex, { type, r: .44, sheen: .35, env: .6, cc: .1 }); if (type === 'calla') return petalMatR(hex, { type, r: .4, sheen: .3, env: .6, cc: .18 });
    if (type === 'ranunculus') return petalMatR(hex, { type, r: .6, sheen: .55 }); if (type === 'peony') return petalMatR(hex, { type, r: .7, sheen: .8, sr: .38 });
    return petalMatR(hex, { type: 'rose', r: .7, sheen: .85, sr: .36, env: .28 }); }
  /* P2: leaves get the petal shader too: a midrib and fine side veins, colour that is never even, light through them (green-gold).
     Eucalyptus has a powdery bloom: matte, a pale silvery sheen and a paler rim. Ruscus is glossy and dark. */
  function leafMat(hex, kind) { const key = 'l' + hex + kind; if (MATS.has(key)) return MATS.get(key); const v = (x, y, z) => new THREE.Vector3(x, y, z), euc = kind === 'euc', rus = kind === 'rus';
    const m = new THREE.MeshPhysicalMaterial({ color: hex, roughness: rus ? .36 : euc ? .78 : .6, sheen: euc ? 1 : .2, sheenColor: new THREE.Color(euc ? '#e6eef0' : '#9fb88a'), sheenRoughness: euc ? .5 : .6, clearcoat: rus ? .4 : 0, clearcoatRoughness: .32,
      envMapIntensity: rus ? .8 : .45, side: THREE.DoubleSide, vertexColors: true });
    petalShader(m, { uBase: { value: euc ? v(.92, .95, .95) : v(.92, .95, .85) }, uEdge: { value: euc ? v(1.1, 1.1, 1.1) : v(1.04, 1.04, 1) }, uThruC: { value: v(.8, 1.05, .55) }, uVein: { value: new THREE.Vector4(euc ? .12 : rus ? .1 : .08, 1, 0, euc ? .05 : .035) },
      uMisc: { value: new THREE.Vector4(euc ? .1 : .08, .12, .3, 0) }, uTr: { value: new THREE.Vector4(.04, .05, .2, 0) } });
    m.customProgramCacheKey = () => 'petal2'; MATS.set(key, m); return m; }
  const STEM_MAT = new THREE.MeshStandardMaterial({ color: '#6c8a46', roughness: .55, metalness: 0, vertexColors: true, envMapIntensity: .5 });
  const CORE_MAT = new THREE.MeshStandardMaterial({ color: '#4d6639', roughness: .9, metalness: 0, vertexColors: true, envMapIntensity: .2 });
  const HEART_MAT = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .6, metalness: 0, vertexColors: true });
  const SPADIX_MAT = new THREE.MeshStandardMaterial({ color: '#e8c24a', roughness: .85, metalness: 0, vertexColors: true, bumpMap: VEIN, bumpScale: .6 });
  const GYP_MAT = new THREE.MeshStandardMaterial({ color: '#f6f4ee', roughness: .85, metalness: 0, envMapIntensity: .4, vertexColors: true, side: THREE.DoubleSide });
  const GYP_STEM = new THREE.MeshStandardMaterial({ color: '#7d8f62', roughness: .7, metalness: 0 });
  const THREAD_MAT = new THREE.MeshStandardMaterial({ color: '#e9e6da', roughness: .7 });
  /* twine: jute, a twisted cord; its fibres drawn on the slant along the cord */
  const TWINE_TEX = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, w, h); for (let i = -h; i < w + h; i += 8) { g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 3; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h * .9, h); g.stroke(); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(i + 4, 0); g.lineTo(i + 4 + h * .9, h); g.stroke(); }
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * .25})`; g.fillRect(Math.random() * w, Math.random() * h, 1, 4); } }, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
  TWINE_TEX.repeat.set(1.2, 2.4);
  function twineMat(hex) { const key = 'tw' + hex; if (MATS.has(key)) return MATS.get(key); const m = new THREE.MeshStandardMaterial({ color: hex, map: TWINE_TEX, bumpMap: TWINE_TEX, bumpScale: 1.2, roughness: .95, metalness: 0, vertexColors: true }); MATS.set(key, m); return m; }


  /* ═══ one bouquet ═══
     Bouquet space: the binding point (where a florist ties the stems) at the origin, the flowers above (+y), the handle below, the front
     toward +z. A layout says where each bloom sits and which way it faces; every bloom's stem then runs down to its own place in the
     bundle (packed so no two stems cross below the binding), and the wrap is laid over the bundle. */
  const RNG = s => { s = (Math.floor(s) % 2147483646) + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const unitRand = r => { const u = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - u * u); return V(s * Math.cos(a), u, s * Math.sin(a)); };
  function layout(D) { const sh = SHAPES[D.shape], Dm = sh.D[D.size], Lh = sh.Lh[D.size], r = RNG(11 + 31 * Object.keys(SHAPES).indexOf(D.shape) + 7 * 'sml'.indexOf(D.size));
    const focal = FOCAL.filter(t => D.fl[t].on), heads = [], sprigs = [], gyps = [], garland = [], cores = [], scaleK = D.shape === 'posy' ? .86 : 1;
    const greens = ['euc', 'rus'].filter(k => D[k].on), gwt = k => D[k].amt || 1;
    const head = (type, p, d, sc, up, j = 0, vf) => { const v = vf ?? Math.floor(r() * VARIANTS[type]), T = template(type, v); heads.push({ type, v, p: p.clone(), d: d.clone().normalize(), sc, rf: T.rf * sc * (type === 'orchid' || type === 'waling' ? .62 : 1), h: T.h * sc, up, tw: r() * TAU, tint: r(), j }); };
    const fits = (p, rf, k) => heads.every(o => p.distanceTo(o.p) >= (rf + o.rf) * k);
    /* inside a bloom (roughly: a squat cup over its base, as wide as the bloom), with some room to spare */
    const inHeadOf = (hs, q, pad = 0) => hs.some(o => { const v = q.clone().sub(o.p), a = v.dot(o.d); if (a < -.8 || a > o.h * 1.05 + pad) return false; const rr = v.addScaledVector(o.d, -a).length();
      return rr < o.rf * (.6 + .4 * sstep(-.3, .35 * o.h, a)) * (1 - .45 * sstep(.55 * o.h, 1.1 * o.h, a)) + pad; }), inHead = (q, pad = 0) => inHeadOf(heads, q, pad);
    const pick = (types, wt) => { let s = types.reduce((a, t) => a + wt(t), 0) * r(); for (const t of types) { s -= wt(t); if (s <= 0) return t; } return types[types.length - 1]; };
    /* the flowers on a dome (round, posy, hand-tied, a cascade's top): sites spread evenly over a cap, the largest blooms placed first,
       each to its share of the area; then every gap that a bloom still fits in is filled */
    let dome = null;
    const fillSites = (sites, k, area, pref) => { const wsum = focal.reduce((a, t) => a + D.fl[t].amt, 0), order = focal.slice().sort((a, b) => template(b, 0).rf - template(a, 0).rf), sc = t => scaleK * (D.shape === 'garden' ? 1.04 : 1);
      for (const t of order) { const T = template(t, 0), want = Math.max(1, Math.round(area * .74 * (D.fl[t].amt / wsum) / (PI * (T.rf * sc(t)) ** 2))); let n = 0;
        for (const s of pref ? sites.slice().sort((a, b) => pref(t, a) - pref(t, b)) : sites) { if (n >= want) break; const f = sc(t) * (.92 + .14 * r()); if (fits(s.p, T.rf * f, k)) { head(t, s.p, s.d, f, s.up, s.j); n++; } } }
      if (focal.length) for (const s of sites) { const tries = focal.slice().sort(() => r() - .5).sort((a, b) => D.fl[b].amt - D.fl[a].amt + (r() - .5) * 2); for (const t of tries) { const f = sc(t) * (.9 + .12 * r()); if (fits(s.p, template(t, 0).rf * f, k)) { head(t, s.p, s.d, f, s.up, s.j); break; } } } };
    const domeAt = (Rs, alpha, squash, yc, jit, k, n = 900) => { const C = V(0, yc, 0), sites = [];
      for (let i = 0; i < n; i++) { const y = 1 - (i + .5) / n * (1 - Math.cos(alpha)), rr = Math.sqrt(Math.max(0, 1 - y * y)), a = i * GA, u = V(rr * Math.cos(a), y, rr * Math.sin(a)), nrm = V(u.x, u.y / squash, u.z).normalize(), j = jit * (r() * 2 - 1) * (.4 + .6 * rr);
        const p = V(u.x * Rs, u.y * Rs * squash + yc, u.z * Rs).addScaledVector(nrm, j); sites.push({ p, d: nrm.clone().lerp(unitRand(r), D.shape === 'garden' ? .12 : .05).normalize(), u, j }); }
      sites.sort(() => r() - .5); const area = TAU * Rs * Rs * (1 - Math.cos(alpha)) * (.55 + .45 * squash), from = heads.length; fillSites(sites, k * .8, area * 1.3);
      /* then let them settle: each pair closer than their two widths pushes apart over the dome, until none overlap; any that still
         crowd a neighbour are taken out. So the dome is full and even, and no two blooms share space. */
      const hs = heads.slice(from), back = h => { const q = h.p.clone().sub(V(0, yc, 0)); q.y /= squash; let u = q.normalize(); if (Math.acos(clamp(u.y, -1, 1)) > alpha) { const hz = Math.hypot(u.x, u.z) || 1; u = V(u.x / hz * Math.sin(alpha), Math.cos(alpha), u.z / hz * Math.sin(alpha)); }
        const Rj = Rs + h.j; h.p.set(u.x * Rj, u.y * Rj * squash + yc, u.z * Rj); const nd = V(u.x, u.y / squash, u.z).normalize(); h.d = h.d.clone().lerp(nd, .5).normalize().lerp(nd, .5).normalize(); };
      for (let it = 0; it < 140; it++) { let moved = 0; for (let i = 0; i < hs.length; i++) for (let j2 = i + 1; j2 < hs.length; j2++) { const a = hs[i], b = hs[j2], dv = a.p.clone().sub(b.p), dd = dv.length(), want = (a.rf + b.rf) * k; if (dd < want && dd > 1e-6) { const push = dv.multiplyScalar((want - dd) / dd * .5); a.p.add(push); b.p.sub(push); moved++; } }
        hs.forEach(back); if (!moved) break; }
      for (let i = hs.length - 1; i >= 0; i--) if (hs.some((b, j2) => j2 !== i && hs[i].p.distanceTo(b.p) < (hs[i].rf + b.rf) * k * .96)) { heads.splice(heads.indexOf(hs[i]), 1); hs.splice(i, 1); }
      fillSites(sites.slice().sort(() => r() - .5), k, 0);   /* and any hole the settling left is filled again */
      dome = { C, Rs, alpha, squash, yc, sites }; cores.push({ kind: 'dome', C, R: Rs + (D.shape === 'garden' ? -.9 : .3), alpha: alpha + .04, squash });
      return dome; };
    /* P1: what would be buried is brought forward. A calla is cut long, so it stands higher than the dome and leans out; an orchid is
       flat, so it is lifted to lie over the blooms round it instead of sinking between them. */
    const standOut = (from, out) => { for (let i = from; i < heads.length; i++) { const h = heads[i];
        if (h.type === 'calla') { const rad = V(h.p.x, 0, h.p.z), rl = rad.length(); if (rl > .5) h.d.addScaledVector(rad.divideScalar(rl), .4).normalize(); h.p.addScaledVector(out ? h.d : V(0, 1, 0).lerp(h.d, .6).normalize(), 2.4 + 1.6 * r()); }
        else if (h.type === 'orchid' || h.type === 'waling') h.p.addScaledVector(h.d, 1.5 * h.sc); } };
    /* P2: buds and small blooms in every gap a full bloom no longer fits, a little lower than the blooms round them (as a florist tucks
       them in), so no hole shows the green under the bouquet; the rose bud is its own model, tight and unopened */
    const budFill = (sites, k) => { if (!focal.length) return; const bt = D.fl.rose.on ? 'rose' : focal.slice().sort((a, b) => template(a, 0).rf - template(b, 0).rf)[0], bud = bt === 'rose';
      for (const s of sites) { const f = (bud ? 1 : .72) * (.85 + .2 * r()), rfB = template(bt, bud ? 3 : 0).rf * f; if (fits(s.p, rfB, k) && !gyps.some(g => g.c.distanceTo(s.p) < rfB + 1.2)) head(bt, s.p.clone().addScaledVector(s.d, -.5), s.d.clone().lerp(unitRand(r), .1), f, s.up, s.j, bud ? 3 : undefined); } };
    const collar = (n, len, drop, rin) => { const d0 = dome, rimR = d0.Rs * Math.sin(d0.alpha), rimY = d0.yc + d0.Rs * Math.cos(d0.alpha) * d0.squash;
      for (let i = 0; i < n; i++) { const a = (i + r() * .5) / n * TAU, base = V(Math.cos(a) * rimR * rin, rimY - 1.4, Math.sin(a) * rimR * rin), dir = V(Math.cos(a), -drop - .25 * r(), Math.sin(a)).normalize();
        sprigs.push({ kind: pick(greens, gwt), base, dir, len: len * (.8 + .4 * r()), seed: r() }); } };
    const gapSprigs = (n, len) => { let m = 0; for (const s of dome.sites) { if (m >= n) break; const q = s.p.clone().addScaledVector(s.d, 1); if (heads.some(o => q.distanceTo(o.p) < o.rf + 1.4)) continue; if (sprigs.some(o => o.tip && o.tip.distanceTo(q) < 4)) continue;
        const base = s.p.clone().addScaledVector(s.d, -1.5); sprigs.push({ kind: pick(greens, gwt), base, dir: s.d.clone().add(V(0, .35, 0)).normalize(), len: len * (.8 + .4 * r()), seed: r(), tip: q }); m++; } };
    /* P3: baby's breath goes in the gaps first; in a dense bouquet, where no gap is left, the rest of the clouds ride higher, on longer
       stems over the seams between blooms (as a florist adds them last, pushed in between the heads), so the amount asked for still shows */
    /* P4: and where even that leaves too few (a dense mixed bouquet), the last clouds sit right on the seams, over the outer petals of
       the blooms either side (pad < 0: a cloud may lie over a bloom's rim, never over its heart), and their florets may tuck in among
       those rim petals, as a florist pushes baby's breath into the seams last; so the clouds show in the gaps and round the edge. The widest gaps are filled first, and those on top (what is seen) before those round the side. */
    const overHeart = q => heads.some(o => { const v = q.clone().sub(o.p), a = v.dot(o.d); return a > -.5 && v.addScaledVector(o.d, -a).length() < o.rf * .72; }), gypIn = (sites, n, lift) => { let m = 0; const clear = s => { const q = s.p.clone().addScaledVector(s.d, lift); let c = 1e9; for (const o of heads) c = Math.min(c, q.distanceTo(o.p) - o.rf); return c; }, byGap = sites.map(s => [Math.min(clear(s), 2.5) + 2.2 * (s.u ? s.u.y : 0) + .6 * r(), s]).sort((a, b) => b[0] - a[0]).map(x => x[1]); for (const [lf, pad, seam] of [[lift, .7, 0], [lift - .6, .25, 0], [lift + 1.3, .15, 0], [lift + .4, -1.1, 1]]) for (const s of seam ? sites.slice().sort(() => r() - .5) : byGap) { if (m >= (seam ? Math.round(n * 1.4) : n)) break; const q = s.p.clone().addScaledVector(s.d, lf); if (inHead(q, pad) || (seam && overHeart(q)) || gyps.some(g => g.c.distanceTo(q) < (seam ? 2.3 : 2.6))) continue; gyps.push({ c: q, d: s.d.clone(), n: (seam ? 22 : 24) + Math.floor(r() * 12), seam }); m++; } };
    const R = Dm / 2, gamt = [0, 5, 10, 18], gk = D.gyp.on ? gamt[D.gyp.amt] : 0, gAmt = greens.reduce((a, k) => a + gwt(k), 0);
    if (D.shape === 'round' || D.shape === 'posy' || D.shape === 'garden' || D.shape === 'cascade') {
      const P = { round: [R - 2.6, 1.6, 1, .86, 0], posy: [R - 2.1, 1.38, .9, .86, 0], garden: [R - 3.2, 1.5, .74, 1.0, 2.0], cascade: [R - 2.4, 1.5, .95, .87, 0] }[D.shape], Rs = P[0];
      domeAt(Rs, P[1], P[2], 3.2 + Rs * .12 * P[2], P[4], P[3]); standOut(0, true);
      if (D.shape === 'cascade') {   // the trail: a tapering fall of blooms from the front of the dome, facing out
        const Lt = sh.tail[D.size], t0 = V(0, dome.yc - .2 * Rs, .92 * Rs), sites = [], wAt = u => lerp(Rs * .78, 2.4, Math.pow(u, .75)), pAt = (u, v) => { const w = wAt(u); return V(v * w, t0.y - u * Lt, t0.z + 1.8 * Math.sin(u * PI * .8) - u * 2.5 + (1 - v * v) * w * .3); };
        for (let i = 0; i < 700; i++) { const u = Math.pow(r(), .9), v = r() * 2 - 1, p = pAt(u, v); sites.push({ p, d: V(v * .55, -.12 - .25 * u, 1).normalize(), up: V(0, 1, 0), u, v, jr: r() }); }
        sites.sort((a, b) => a.p.y - b.p.y > 0 ? -1 : 1); const shuffled = sites.sort(() => r() - .5), h0 = heads.length;
        /* orchids take the lower tail, where a cascade's orchids trail; callas stay up near the dome */
        fillSites(shuffled, .97, Lt * Rs * .9, (t, s) => t === 'orchid' || t === 'waling' ? -s.u - .3 * s.jr : t === 'calla' ? s.u + .3 * s.jr : 0);
        if (D.fl.orchid.on || D.fl.waling.on) { const ot = D.fl.orchid.on ? 'orchid' : 'waling', T = template(ot, 0);   // and a spray of them trails on past the end
          for (let i = 0; i < 3; i++) { const u = 1 + (i + .6) * T.rf * 1.5 / Lt, v = (i & 1 ? .35 : -.35), p = pAt(Math.min(u, 1.35), v).add(V(0, -(u - Math.min(u, 1.35)) * Lt, 0)); if (fits(p, T.rf * .9, .9)) head(ot, p, V(v * .4, -.35, 1), .9 - .06 * i, V(0, 1, 0)); } }
        standOut(h0, true);
        cores.push({ kind: 'tail', pAt, wAt, Lt, t0 }); dome.tail = { Lt, pAt, wAt, sites: shuffled };
        if (greens.length) for (let i = 0; i < 4 + 2 * gAmt; i++) { const side = i & 1 ? 1 : -1, u = .1 + .8 * r(), p = pAt(u, side * .9); sprigs.push({ kind: greens.includes('rus') && r() < .7 ? 'rus' : pick(greens, gwt), base: p.clone().add(V(0, 0, -1.5)), dir: V(side * .5, -1, .25).normalize(), len: 9 + 8 * r(), seed: r() }); }
        if (gk) gypIn(shuffled, Math.round(gk * .6), .9); const nb1 = heads.length; budFill(shuffled, .9); standOut(nb1, true); }
      if (greens.length) { const n = Math.round((D.shape === 'posy' ? 6 : 9) * (.6 + .25 * gAmt) * Dm / 27); collar(n, D.shape === 'posy' ? 6.5 : D.shape === 'garden' ? 13 : 10, D.shape === 'garden' ? .15 : .35, .62); if (D.shape === 'garden') gapSprigs(6 + 4 * gAmt, 12); }
      if (gk) gypIn(dome.sites, Math.round(gk * Dm * Dm / 729), D.shape === 'garden' ? 1.6 : 1.1);
      { const nb0 = heads.length; budFill(dome.sites.slice().sort(() => r() - .5), P[3] * .92); standOut(nb0, true); }
      if (D.samp.on) garlandDome(D, dome, heads, garland, inHead, r, Lh); }
    else if (D.shape === 'sheaf') {   // long stems, the blooms staggered in a long teardrop facing out, the stems tied and running on past the tie
      const Hh = Dm * .42, Wd = Dm * .14, sites = [], pAt = (u, v) => { const w = Wd * Math.pow(Math.sin(PI * Math.min(1, u * .88 + .12)), .7) * (1 - .45 * u); return V(v * w, 7 + u * Hh, 2.6 * (1 - v * v) * (1 - .3 * u)); };
      for (let i = 0; i < 800; i++) { const u = r(), v = r() * 2 - 1; sites.push({ p: pAt(u, v), d: V(v * .4, .3 + .35 * u, 1).normalize(), up: V(0, 1, 0) }); }
      fillSites(sites, 1, Hh * Wd * 1.5); cores.push({ kind: 'sheaf', pAt, Hh });
      for (const h of heads) if (h.type === 'calla') { h.p.y += 3.5 + 3 * r(); h.p.z -= .6; }   // P1: callas are cut long and stand out past the roses
      if (greens.length) for (let i = 0; i < 4 + 3 * gAmt; i++) { const x = (r() - .5) * Wd * 1.2; sprigs.push({ kind: greens.includes('rus') && r() < .65 ? 'rus' : pick(greens, gwt), base: V(x * .4, 3 + r() * 6, -1.2 - r()), dir: V(x * .025, 1, -.15 + .1 * r()).normalize(), len: Hh * (.75 + .45 * r()), seed: r() }); }
      if (gk) gypIn(sites.sort(() => r() - .5), Math.round(gk * .9), 1);
      dome = { sheaf: true, Hh, Wd }; if (D.samp.on) garlandSheaf(D, heads, garland, inHead, r); }
    else {   // a boutonniere or corsage: one bloom, a sprig of green behind it, a little baby's breath
      const t = focal[0] || null, bsc = { rose: .62, peony: .46, ranunculus: .72, tulip: .62, calla: .62, orchid: .55, waling: .55 }[t] * (Dm / 9.5);
      if (t) head(t, V(0, 4.2 * Dm / 9.5, .7), V(0, .5, 1).normalize(), bsc, V(0, 1, 0));
      if (greens.includes('rus')) sprigs.push({ kind: 'rus', base: V(-.2, .2, -.5), dir: V(-.2, 1, -.25).normalize(), len: 8.5 * Dm / 9.5, seed: .3, small: .62 });
      if (greens.includes('euc')) sprigs.push({ kind: 'euc', base: V(.3, .1, -.3), dir: V(.45, 1, -.1).normalize(), len: 6 * Dm / 9.5, seed: .7, small: .55 });
      if (D.gyp.on) gyps.push({ c: V(1.9, 3.2, -.2), d: V(.5, .6, .4).normalize(), n: 14 * D.gyp.amt, small: true });
      dome = { bout: true }; }
    return { heads, sprigs, gyps, garland, cores, dome, Lh, Dm, inHead, inHeadOf, overHeart }; }
  /* the sampaguita garland: a strand round the collar, under the last ring of blooms and outside the stems, and a loop draped at the front */
  function garlandDome(D, dome, heads, garland, inHead, r, Lh) { const rimR = dome.Rs * Math.sin(dome.alpha), rimY = dome.yc + dome.Rs * Math.cos(dome.alpha) * dome.squash;
    const stemR = y => { let m = 0; for (const o of heads) { const b = o.p.clone().addScaledVector(o.d, -1.5); if (b.y <= y) continue; const f = clamp(y / b.y, 0, 1); m = Math.max(m, Math.hypot(b.x, b.z) * f); } return m; };
    for (let y = rimY - 1; y > -1; y -= .4) { const rg = Math.max(stemR(y) + 1, 1.5), ok = Array.from({ length: 48 }, (_, i) => V(Math.cos(i / 48 * TAU) * rg, y, Math.sin(i / 48 * TAU) * rg)).every(q => !inHead(q, .55));
      if (ok) { const ring = Array.from({ length: 64 }, (_, i) => [Math.cos(i / 64 * TAU) * rg, y, Math.sin(i / 64 * TAU) * rg]); garland.push({ pts: ring, closed: true });
        if (D.shape !== 'cascade') { const dr = Math.min(9, Lh * .45), a0 = PI / 2 - .55, a1 = PI / 2 + .55, drape = []; for (let i = 0; i <= 24; i++) { const t = i / 24, a = lerp(a0, a1, t), sag = Math.sin(t * PI), rr = rg + .2 + sag * 2.4; drape.push([Math.cos(a) * rr, y - .2 - sag * dr, Math.sin(a) * rr]); } garland.push({ pts: drape, closed: false, drape: true }); }
        else if (dome.tail) for (const side of [-1, 1]) { const pts = []; for (let i = 0; i <= 30; i++) { const u = i / 30 * .85, w = dome.tail.wAt(u), p = dome.tail.pAt(u, side); pts.push([side * (w + 3.2), p.y - 1, p.z - 2.2]); } garland.push({ pts, closed: false }); }
        return; } } }
  function garlandSheaf(D, heads, garland, inHead, r) { const pts = []; for (let i = 0; i <= 20; i++) { const t = i / 20; pts.push([lerp(-4.5, 4.5, t), 2.2 - Math.sin(t * PI) * 1.2, 3.6 + Math.sin(t * PI) * 1.2]); } garland.push({ pts, closed: false }); }

  /* ═══ build: blooms (instanced), stems, greens, baby's breath, the garland, the wrap, the bow, pins ═══ */
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), Z_AX = V(0, 0, 1), Y_AX = V(0, 1, 0);
  function headQuat(o) { const q = new THREE.Quaternion().setFromUnitVectors(Z_AX, o.d); let tw = o.tw;
    if (o.up) { const lu = Y_AX.clone().applyQuaternion(q), want = o.up.clone().addScaledVector(o.d, -o.up.dot(o.d)); if (want.lengthSq() > 1e-4) { want.normalize(); tw = Math.atan2(new THREE.Vector3().crossVectors(lu, want).dot(o.d), lu.dot(want)) + (o.tint - .5) * .5; } }
    return q.multiply(new THREE.Quaternion().setFromAxisAngle(Z_AX, tw)); }
  function tubeOut(acc, pts, rad, M, col) { if (pts.length < 2) return; const F = frames(pts, false), arr = v => [v.x, v.y, v.z], o = acc.P.length / 3, radA = Array.isArray(rad) ? rad.map(x => 2 * x) : 2 * rad;
    const t = mxTube(pts.map(arr), F.B.map(arr), F.N.map(arr), radA, radA, false, M, [1, 1]); for (const x of t.P) acc.P.push(x); for (const i of t.I) acc.I.push(i + o); for (let k = 0; k < t.P.length / 3; k++) acc.C.push(...col); }
  const accGeo = (acc, uv) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(acc.P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(acc.C, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(acc.G, 2)); g.setIndex(acc.I); g.computeVertexNormals(); return g; };
  /* a flat ribbon along a path: its face turned to nf(k) (a unit vector), V-cut at the end if asked */
  function ribbonOut(acc, pts, W, Th, nf, vcut, isWidth, cup = 0) { const n = pts.length, T = pts.map((p, k) => pts[Math.min(n - 1, k + 1)].clone().sub(pts[Math.max(0, k - 1)]).normalize()), F = pts.map((p, k) => { const v = nf(k).clone(); return v.addScaledVector(T[k], -v.dot(T[k])).normalize(); });
    let N, B; if (isWidth) { B = F; N = B.map((v, k) => new THREE.Vector3().crossVectors(v, T[k]).normalize()); } else { N = F; B = N.map((v, k) => new THREE.Vector3().crossVectors(T[k], v).normalize()); }
    const arr = v => [v.x, v.y, v.z], M2 = 10, t = mxTube(pts.map(arr), B.map(arr), N.map(arr), W, Th, false, M2, [.18, .6]);
    /* P3: a ribbon is never dead flat: across its width it bows a little (more in some places than others), so the light rolls over it */
    if (cup) for (let k = 0; k < n; k++) { const amp = cup * W * (.55 + .45 * Math.sin(k * .33 + W)); for (let i = 0; i < M2; i++) { const j = (k * M2 + i) * 3, cx = (t.P[j] - pts[k].x) * B[k].x + (t.P[j + 1] - pts[k].y) * B[k].y + (t.P[j + 2] - pts[k].z) * B[k].z, o2 = amp * ((2 * cx / W) ** 2 - .33);
      t.P[j] += N[k].x * o2; t.P[j + 1] += N[k].y * o2; t.P[j + 2] += N[k].z * o2; } }
    if (vcut) { const k = n - 1; for (let i = 0; i < M2; i++) { const j = (k * M2 + i) * 3, v = V(t.P[j], t.P[j + 1], t.P[j + 2]), cx = v.clone().sub(pts[k]).dot(B[k]), sh = (W / 2 - Math.abs(cx)) * .85; t.P[j] -= T[k].x * sh; t.P[j + 1] -= T[k].y * sh; t.P[j + 2] -= T[k].z * sh; }
      const c = t.P.length - 3; t.P[c] -= T[k].x * W * .42; t.P[c + 1] -= T[k].y * W * .42; t.P[c + 2] -= T[k].z * W * .42; }
    const o = acc.P.length / 3; for (const x of t.P) acc.P.push(x); for (const i of t.I) acc.I.push(i + o); for (const g of t.G) acc.G.push(g); for (let k = 0; k < t.P.length / 3; k++) acc.C.push(1, 1, 1); }
  const newAcc = () => ({ P: [], I: [], C: [], G: [] });
  function buildBouquet(D, mode, bin) { const L = layout(D), G = new THREE.Group(), keep = g => { bin.push(g); return g; }, info = { counts: {}, heads: L.heads.length }, r = RNG(5 + L.heads.length), { heads, Lh } = L;
    /* the blooms: one instanced mesh per kind, variant and part */
    const byKey = new Map(); for (const o of heads) { const k = o.type + '|' + o.v; if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(o); info.counts[o.type] = (info.counts[o.type] || 0) + 1; }
    /* P1: each kind is built twice, in full and with fewer, coarser petals; every bloom is drawn in one or the other (lodPick, below,
       each time the view changes): in full where it faces you and is big on the screen, coarse where it is small, far or turned away. */
    const lodSets = [];
    for (const [k, list] of byKey) { const [type, v] = k.split('|'), hex = colOf(D.fl[type].col), pm = matFor(type, hex), set = { list, hi: [], lo: [] };
      for (const lod of [0, 1]) { const T = template(type, +v, lod);
        for (const [part, geo] of Object.entries(T.geos)) { const mat = part === 'petal' ? pm : part === 'spadix' ? (type === 'tulip' ? HEART_MAT : SPADIX_MAT) : leafMat('#5f7f3c', 'calyx'), im = new THREE.InstancedMesh(geo, mat, list.length);
          list.forEach((o, i) => { tmpM.compose(o.p, headQuat(o), tmpS.setScalar(o.sc)); im.setMatrixAt(i, tmpM); if (part === 'petal') { const k2 = .94 + .06 * o.tint; im.setColorAt(i, new THREE.Color(k2, k2 * (1 - .03 * o.tint), k2 * (1 - .05 * o.tint))); } });
          im.frustumCulled = false; im.userData.lod = lod ? 'lo' : 'hi'; im.mAll = im.instanceMatrix.array.slice(); im.cAll = im.instanceColor ? im.instanceColor.array.slice() : null; (lod ? set.lo : set.hi).push(im); G.add(im); } }
      lodSets.push(set); }
    G.userData.lodN = lodSets.length; G.lodSets = lodSets;
    info.verts = [...byKey].reduce((a, [k, l]) => a + template(k.split('|')[0], +k.split('|')[1]).verts * l.length, 0);
    /* the deep shade between the blooms: a dark green shell just under them, so a gap reads as foliage and shadow, never as a hole */
    for (const c of L.cores) { const acc = newAcc(), push = (p, k) => { acc.P.push(p.x, p.y, p.z); const v = (.4 + .45 * vnoise(p.x * .7, p.y * .7, p.z * .7) + .4 * vnoise(p.x * 2.3 + 9, p.y * 2.3, p.z * 2.3)) * k; acc.C.push(v, v * 1.05, v * .9); }, NU = 48, NV = 16;
      if (c.kind === 'dome') { const NX = 5; for (let j = 0; j < NV + NX; j++) for (let i = 0; i < NU; i++) { const ex = Math.max(0, j - NV + 1) / NX, th = Math.min(j, NV - 1) / (NV - 1) * c.alpha + ex * .5, a = i / NU * TAU, u = V(Math.sin(th) * Math.cos(a), Math.cos(th), Math.sin(th) * Math.sin(a)), rr = c.R * (1 - .45 * ex * ex); push(V(u.x * rr, u.y * rr * c.squash + c.C.y - ex * 1.2, u.z * rr), 1 - .25 * ex); }
        for (let j = 0; j < NV + NX - 1; j++) for (let i = 0; i < NU; i++) { const A = j * NU + i, B = j * NU + (i + 1) % NU, Cc = A + NU, Dd = B + NU; acc.I.push(A, Cc, B, B, Cc, Dd); } }
      else { const nu = 20, nv = 12; for (let j = 0; j <= nu; j++) for (let i = 0; i <= nv; i++) { const u = j / nu, v = -1 + 2 * i / nv; let p;
          if (c.kind === 'tail') { const w = c.wAt(u), q = c.pAt(u, v * .92); p = q.add(V(0, 0, -1.1 - (1 - v * v) * 1.2)); } else { const q = c.pAt(u * .96, v * .9); p = q.add(V(0, 0, -1)); } push(p, .9); }
        for (let j = 0; j < nu; j++) for (let i = 0; i < nv; i++) { const A = j * (nv + 1) + i, B = A + 1, Cc = A + nv + 1, Dd = Cc + 1; acc.I.push(A, B, Cc, B, Dd, Cc); } }
      const m = new THREE.Mesh(keep(accGeo(acc)), CORE_MAT); m.material.side = THREE.DoubleSide; G.add(m); }
    /* greens: each sprig a stem with its leaves set along it (instanced), leaves that would sit inside a bloom left off */
    const leafM = { euc: [], rus: [] }, stems = [], twig = newAcc();
    for (const s of L.sprigs) { const n = 22, pts = [], lean = s.small ? 0 : s.dir.y > .6 ? .12 : .16, sa = s.seed * 47.3, bend = s.small ? V(0, 0, 0) : V(Math.cos(sa), 0, Math.sin(sa)).multiplyScalar(.14 * (s.seed - .5) * 2);   // P2: every sprig arches (a stem never grows ruler-straight)
      for (let i = 0; i <= n; i++) { const l = i / n * s.len; pts.push(s.base.clone().addScaledVector(s.dir, l).add(V(0, -lean * l * l / s.len, 0)).addScaledVector(bend, l * l / s.len)); }
      const T = (k) => pts[Math.min(n, k + 1)].clone().sub(pts[Math.max(0, k - 1)]).normalize(), face = V(s.dir.x, 0, s.dir.z).lengthSq() > .01 ? V(0, 1, 0) : V(0, 0, 1), sm = s.small || 1;
      let kLast = 3; stems.push({ from: s.base, r: s.kind === 'euc' ? .17 : .14 });
      const step = s.kind === 'euc' ? 2.1 * sm : 1.5 * sm; let side = 1, nodeI = 0;
      for (let l = 1.8; l < s.len - .3; l += step, nodeI++) { const k = Math.round(l / s.len * n), p = pts[k], t = T(k), q = l / s.len;
        for (const sg of s.kind === 'euc' ? [-1, 1] : [side]) { const nrm0 = face.clone().addScaledVector(t, -face.dot(t)).normalize(), rot = s.kind === 'euc' ? (nodeI & 1 ? .9 : 0) : 0, nrm = nrm0.clone().applyAxisAngle(t, rot), sideV = new THREE.Vector3().crossVectors(t, nrm).normalize().multiplyScalar(sg);
          const ax = s.kind === 'euc' ? sideV.clone().addScaledVector(t, .25).normalize() : sideV.clone().multiplyScalar(.62).addScaledVector(t, .78).normalize(), size = (s.kind === 'euc' ? lerp(3.4, 1.7, q) : lerp(3.6, 2.2, q)) * sm * (.9 + .2 * r()), mid = p.clone().addScaledVector(ax, size * .5);
          if (L.inHead(mid, .45) || L.inHead(p.clone().addScaledVector(ax, size * .25), .4) || L.inHead(p.clone().addScaledVector(ax, size * .75), .45) || L.inHead(p.clone().addScaledVector(ax, size), .35)) continue;
          const nz = new THREE.Vector3().crossVectors(ax, nrm).cross(ax).normalize().negate(), yv = new THREE.Vector3().crossVectors(nz, ax).normalize();
          kLast = Math.max(kLast, k + 1); leafM[s.kind].push(new THREE.Matrix4().makeBasis(ax.clone().multiplyScalar(size), yv.multiplyScalar(size), nz.multiplyScalar(size)).setPosition(p)); }
        side = -side; }
      tubeOut(twig, pts.slice(0, Math.min(n, kLast) + 1), s.kind === 'euc' ? .1 : .075, 5, [.55, .6, .45]); }   // P2: a sprig ends at its last leaf (no bare stalk where leaves were left off)
    /* filler: florist's foliage laid over the shell wherever no bloom covers it, in two layers (a flat bed, and leaves that stand up into
       the gaps), on the dome, down a cascade's tail and behind a sheaf, so what shows between the blooms is green leaves, never the dark
       base. Each leaf is checked along its length and kept clear of every bloom. */
    const fill = [], fillE = [], euc = D.euc.on, fsite = [];
    for (const c of L.cores) { if (c.kind === 'dome') for (const st of L.dome.sites) { const u = st.u, nrm = V(u.x, u.y / c.squash, u.z).normalize(); fsite.push([V(u.x * c.R, u.y * c.R * c.squash + c.C.y, u.z * c.R).addScaledVector(nrm, .12), nrm]); }
      else if (c.kind === "tail") for (let i = 0; i < 900; i++) { const u = r(), v = r() * 2 - 1, q = c.pAt(u, v * .95).add(V(0, 0, -1.1 - (1 - v * v) * 1.2)), nrm = V(v * .6, -.1, 1).normalize(); fsite.push([q.addScaledVector(nrm, .15), nrm]); }
      else if (c.kind === 'sheaf') for (let i = 0; i < 320; i++) { const u = r(), v = r() * 2 - 1, q = c.pAt(u * .96, v * .95).add(V(0, 0, -1)), nrm = V(v * .5, .2, 1).normalize(); fsite.push([q.addScaledVector(nrm, .12), nrm]); } }
    const clearOf = (p, ax, size, pad) => !(L.inHead(p.clone().addScaledVector(ax, size * .35), pad) || L.inHead(p.clone().addScaledVector(ax, size * .7), pad) || L.inHead(p.clone().addScaledVector(ax, size), pad * .8));
    const placed = [], cap = Math.min(1100, 300 + L.heads.length * 8);
    for (let pass = 0; pass < 2; pass++) for (const [p0, nrm] of fsite) { if (fill.length + fillE.length > cap) break; const sp = pass ? 1.6 : 1.15, p = p0.clone().addScaledVector(nrm, pass * .25);
      if (placed.some(q => q.distanceTo(p) < sp) || L.inHead(p, .1)) continue; const a0 = r() * TAU, tg = new THREE.Vector3().crossVectors(nrm, Math.abs(nrm.y) > .9 ? V(1, 0, 0) : V(0, 1, 0)).normalize().applyAxisAngle(nrm, a0),
        ax = tg.clone().addScaledVector(nrm, pass ? .9 : .35).normalize(), isE = euc && r() < .3, size = (isE ? 1.6 : 2.1) + .9 * r();
      if (!clearOf(p, ax, size, .15)) continue; placed.push(p);
      const nz = new THREE.Vector3().crossVectors(ax, nrm).cross(ax).normalize().negate(), yv = new THREE.Vector3().crossVectors(nz, ax).normalize(), m = new THREE.Matrix4().makeBasis(ax.clone().multiplyScalar(size), yv.multiplyScalar(size * (isE ? 1 : 1.15)), nz.multiplyScalar(size)).setPosition(p); (isE ? fillE : fill).push(m); }
    if (fill.length) { const im = new THREE.InstancedMesh(leafGeo('rus', 1), leafMat('#557042', 'rus'), fill.length); fill.forEach((m, i) => { im.setMatrixAt(i, m); const g = .85 + .3 * hash3(i, 3, 7); im.setColorAt(i, new THREE.Color(g * (.95 + .1 * hash3(i, 1, 1)), g, g * .95)); }); im.computeBoundingSphere(); im.userData.fill = true; G.add(im); info.fill = fill.length; }
    if (fillE.length) { const im = new THREE.InstancedMesh(leafGeo('euc', 1), leafMat(GREENS.euc.pal[D.euc.col][0], 'euc'), fillE.length); fillE.forEach((m, i) => im.setMatrixAt(i, m)); im.computeBoundingSphere(); im.userData.fill = true; G.add(im); info.fill = (info.fill || 0) + fillE.length; }
    for (const k of ['euc', 'rus']) if (leafM[k].length) { const im = new THREE.InstancedMesh(leafGeo(k), leafMat(GREENS[k].pal[D[k].col][0], k), leafM[k].length); leafM[k].forEach((m, i) => im.setMatrixAt(i, m)); im.computeBoundingSphere(); G.add(im); info.leaves = (info.leaves || 0) + leafM[k].length; }
    /* baby's breath: each cloud a little branching spray, its tiny flowers kept clear of the blooms */
    const gm = [], gl = []; const gst = newAcc();
    for (const g of L.gyps) { const root = g.c.clone().addScaledVector(g.d, g.small ? -1 : -1.6); stems.push({ from: root, r: .15 }); const sp = g.small ? .9 : 1.5;
      /* P4: the florets come in little bunches (a gypsophila spray branches, and each branch ends in a tuft of five or six), one stem to
         each bunch and short pedicels from there, so a cloud reads as froth on fine stems, not as a burst of single stalks */
      const nb = Math.max(2, Math.round(g.n / 6)), tufts = []; for (let b = 0; b < nb; b++) { const tc = g.c.clone().add(unitRand(r).multiplyScalar(sp * .85 * Math.cbrt(r()))).addScaledVector(g.d, .4 * r()), mid = root.clone().lerp(tc, .6).add(unitRand(r).multiplyScalar(.25)); tufts.push(tc); if (!L.inHead(tc, g.seam ? -.7 : .25)) tubeOut(gst, [root, mid, tc], .028, 4, [1, 1, 1]); }
      for (let i = 0; i < g.n; i++) { const tc = tufts[i % nb], fp = tc.clone().add(unitRand(r).multiplyScalar(.42 * Math.cbrt(r()))); if (L.inHead(fp, g.seam ? -.7 : .25) || L.inHead(tc, g.seam ? -.7 : .25) || (g.seam && L.overHeart(fp))) continue; const k2 = .8 + .4 * r(); gm.push(tmpM.compose(fp, tmpQ.setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)), tmpS.setScalar(k2)).clone());
        tubeOut(gst, [tc, tc.clone().lerp(fp, .5).addScaledVector(g.d, .05), fp], .014, 3, [1, 1, 1]); gl.push({ p: fp, d: g.d, rf: .2 * k2 }); } }
    /* P5: froth. Wherever the dark shell still shows between the blooms (a dense mixed bouquet leaves deep, narrow gaps no cloud fits in),
       baby's breath is tucked in over the filler leaves, low tufts of florets on short stems close enough to run together, so a gap reads
       as light, airy white froth with green under it, never as a dark hole. The more baby's breath asked for, the more of the gaps get it.
       Froth is drawn as specks (5 triangles a floret) unless seen close, and then with the coarse floret; neither casts a shadow. */
    const fm = [], fl = [];
    if (D.gyp.on && !L.dome.bout) { const keepF = [0, .5, .8, 1][D.gyp.amt], tufts = [];
      for (const [p0, nrm] of fsite) { if (tufts.length > 520) break; const q = p0.clone().addScaledVector(nrm, .5);
        if (tufts.some(t => t.distanceToSquared(q) < .5)) continue; const near = L.heads.filter(o => o.p.distanceTo(q) < o.rf + o.h + 2); if (L.inHeadOf(near, q, -.15)) continue; tufts.push(q); if (r() > keepF) continue;
        const base = p0.clone().addScaledVector(nrm, -.2), nf = 11 + Math.floor(r() * 7); let top = null;
        for (let i = 0; i < nf; i++) { const fp = q.clone().add(unitRand(r).multiplyScalar(.62 * Math.cbrt(r()))).addScaledVector(nrm, .6 * r() - .1); if (L.inHeadOf(near, fp, -.05)) continue; const k2 = .85 + .4 * r();
          fm.push(tmpM.compose(fp, tmpQ.setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)), tmpS.setScalar(k2)).clone()); fl.push({ p: fp, d: nrm, rf: .2 * k2 }); top = top || fp; }
        if (top && r() < .4) tubeOut(gst, [base, base.clone().lerp(top, .55).add(unitRand(r).multiplyScalar(.08)), top], .02, 3, [1, 1, 1]); } }
    const gcol = new THREE.Color(D.gyp.col === 'blush' ? '#f6d9d3' : '#ffffff');
    for (const [M, list, geos, px] of [[gm, gl, [gypG, gypGL], 6], [fm, fl, [gypGL, gypGP], 4.5]]) { if (!M.length) continue; const set = { list, hi: [], lo: [], px, noFace: true };
      for (const lod of [0, 1]) { const im = new THREE.InstancedMesh(geos[lod](), GYP_MAT, M.length); im.userData.fine = true; im.userData.lod = lod ? 'lo' : 'hi'; im.userData.noCast = !!lod || M === fm; M.forEach((m, i) => { im.setMatrixAt(i, m); im.setColorAt(i, gcol); }); im.frustumCulled = false;
        im.mAll = im.instanceMatrix.array.slice(); im.cAll = im.instanceColor.array.slice(); (lod ? set.lo : set.hi).push(im); G.add(im); }
      lodSets.push(set); } info.gyp = gm.length + fm.length;
    if (gst.P.length) { const m = new THREE.Mesh(keep(accGeo(gst)), GYP_STEM); m.userData.fine = true; G.add(m); }
    /* the garland: buds and open flowers strung alternately on a thread, every 1.2 cm */
    if (L.garland.length) { const fl = [], flL = [], bd = [], th = newAcc(); for (const s of L.garland) { const c = new THREE.CatmullRomCurve3(s.pts.map(V3), s.closed, 'centripetal'), len = c.getLength(), n = Math.floor(len / 1.15);
        tubeOut(th, c.getSpacedPoints(Math.max(8, Math.round(len * 2))), .04, 4, [1, 1, 1]);
        for (let i = 0; i < n; i++) { const u = (i + .5) / n, p = c.getPointAt(u), t = c.getTangentAt(u), out = V(p.x, 0, p.z).normalize().add(V(0, .35, 0)).normalize(), side = new THREE.Vector3().crossVectors(t, out).normalize();
          if (L.inHead(p, .4)) continue;
          if (i % 3 === 1) { const ax = t.clone().multiplyScalar(i & 1 ? 1 : -1).addScaledVector(out, .35).normalize(), y2 = new THREE.Vector3().crossVectors(out, ax).normalize(), z2 = new THREE.Vector3().crossVectors(ax, y2); bd.push(new THREE.Matrix4().makeBasis(y2, z2, ax).setPosition(p).multiply(new THREE.Matrix4().makeScale(1, 1, .95 + .1 * r()))); }
          else { const z2 = out.clone().addScaledVector(t, (r() - .5) * .4).normalize(), x2 = side.clone().applyAxisAngle(z2, r() * 6), y2 = new THREE.Vector3().crossVectors(z2, x2); fl.push(new THREE.Matrix4().makeBasis(x2, y2, z2).setPosition(p.clone().addScaledVector(out, .05)).multiply(new THREE.Matrix4().makeScale(.95, .95, .95))); flL.push({ p: p.clone(), d: z2.clone(), rf: .62 }); } } }
      const sm = petalMatR(colOf(D.samp.col), { type: 'samp', r: .55, sheen: .6 });
      if (bd.length) { const im = new THREE.InstancedMesh(budGeo(), sm, bd.length); bd.forEach((m, i) => im.setMatrixAt(i, m)); im.computeBoundingSphere(); G.add(im); }
      /* P5: each open flower of the garland in full only where it is big on the screen (up close), coarse elsewhere, like the blooms */
      if (fl.length) { const set = { list: flL, hi: [], lo: [] }; for (const lod of [0, 1]) { const im = new THREE.InstancedMesh(sampGeo(lod), sm, fl.length); fl.forEach((m, i) => im.setMatrixAt(i, m)); im.frustumCulled = false; im.userData.lod = lod ? 'lo' : 'hi';
          im.mAll = im.instanceMatrix.array.slice(); im.cAll = null; (lod ? set.lo : set.hi).push(im); G.add(im); } lodSets.push(set); }
      { const m = new THREE.Mesh(keep(accGeo(th)), THREAD_MAT); m.userData.fine = true; G.add(m); } info.samp = fl.length + bd.length; }
    /* the stems: packed in the bundle so no two cross below the binding; each runs from its bloom down to its own place in it */
    for (const o of heads) stems.unshift({ from: o.p.clone().addScaledVector(o.d, -1.05 * o.sc), d: o.d, r: FLOWERS[o.type].st * clamp(o.sc * 1.1, .6, 1), head: o });
    const n = stems.length, slots = []; let c = .3; const ord = stems.map((s, i) => i).sort((a, b) => stems[b].r - stems[a].r);
    for (let it = 0; it < 60; it++, c *= 1.05) { slots.length = 0; ord.forEach((si, i) => { const rr = c * Math.sqrt(i + .5), a = i * GA; slots[si] = [rr * Math.cos(a), rr * Math.sin(a)]; });
      let ok = true; for (let i = 0; i < n && ok; i++) for (let j = i + 1; j < n; j++) if (Math.hypot(slots[i][0] - slots[j][0], slots[i][1] - slots[j][1]) < stems[i].r + stems[j].r + .02) { ok = false; break; } if (ok) break; }
    const sheaf = D.shape === 'sheaf', bout = D.shape === 'bout', slotAt = (i, y) => { const f = y >= 0 ? .95 : lerp(1, 1.07, -y / Lh), tw = y >= 0 ? 0 : (sheaf ? .05 : .32) * (-y / Lh), [x, z] = slots[i]; return V((x * Math.cos(tw) - z * Math.sin(tw)) * f, y, (x * Math.sin(tw) + z * Math.cos(tw)) * f); };
    const stemAcc = newAcc(); let rb = 0;
    stems.forEach((s, i) => { const top = s.from, d = s.d || top.clone().normalize(), pts = [top, top.clone().addScaledVector(d, -Math.min(3, top.length() * .3)), slotAt(i, 0).lerp(top, .25).setY(Math.max(1.6, top.y * .25)), slotAt(i, .6), slotAt(i, -.5), slotAt(i, -Lh * .5), slotAt(i, -Lh - .9 * hash3(i, 5, 1))];   // P2: stems cut to slightly different lengths, as a florist's hand-cut stems are
      const cv = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), sp0 = cv.getSpacedPoints(Math.max(12, Math.round(cv.getLength() * .85))), g = .9 + .2 * hash3(i, 1, 2), yW = D.finish === 'wrapped' || bout ? -Lh + 2.6 : -Lh * .5;
      /* P3: where the stems are bound inside the wrap they run almost straight and no one sees them: there a point every few cm is enough */
      const sp = sp0.filter((q, j) => j < 2 || j > sp0.length - 3 || q.y > .8 || q.y < yW || j % 4 === 0); tubeOut(stemAcc, sp, s.r, 6, [g * .98, g, g * .92]);
      rb = Math.max(rb, Math.hypot(slots[i][0], slots[i][1]) * 1.07 + s.r); });
    G.add(new THREE.Mesh(keep(accGeo(stemAcc)), STEM_MAT)); if (twig.P.length) G.add(new THREE.Mesh(keep(accGeo(twig)), STEM_MAT));
    info.stems = n; info.rb = rb; info.Lh = Lh; info.L = L;
    return { G, info, L, rb }; }
  /* ═══ the wrap: ribbon wound down the handle, each turn's lower edge lying over the next (a shingle, so the turns never touch),
     lace laid over satin, or twine wound in close turns; a bow at the front with V-cut tails; pearl-headed pins ═══ */
  /* P3: the ribbon is double-faced satin, not dress satin: glossier, its weave too fine to see at arm's length (the bump only just there),
     and its sheen band brighter and narrower, so where it wraps the handle a bright stripe runs down the turns and the flanks fall away */
  function ribbonMat(hex) { const m = clothMat('satin', hex, THREE.DoubleSide, 1, true); m.map = null; m.roughness = .2; m.bumpScale = .018; m.envMapIntensity = 1.45; m.sheen = .2; m.anisotropy = .85; m.userData.band = [.85, 34]; return m; }
  /* P3: a pearl has lustre: a bright, sharp highlight with a soft glow round it, the rim a little greyer than the face, and a faint rose and
     green play of colour (the nacre's orient). A clear coat over a smooth, slightly translucent-looking body, iridescence for the orient */
  const bqPearlMat = () => new THREE.MeshPhysicalMaterial({ color: '#ece3d6', roughness: .26, metalness: 0, clearcoat: 1, clearcoatRoughness: .04, sheen: .8, sheenColor: new THREE.Color('#f2c6c2'), sheenRoughness: .3,
    iridescence: 1, iridescenceIOR: 1.5, iridescenceThicknessRange: [330, 640], envMapIntensity: 1.7, specularIntensity: .8 });   // P5: a little more orient (rose to green across the face)
  function buildWrap(D, B, mode, bin, hand) { const G = B.G, keep = g => { bin.push(g); return g; }, Lh = B.info.Lh, rb = B.rb + .05, sheaf = D.shape === 'sheaf', bout = D.shape === 'bout', wrapped = D.finish === 'wrapped' || bout;
    const yT = bout ? -.1 : .5, yB = wrapped ? -Lh + (bout ? .9 : 1.2) : -Math.min(6.5, Lh * .45), twine = D.wrap === 'twine', hexR = twine ? D.twine : D.ribbon, info = { yT, yB };
    const ribbonM = keep(ribbonMat(D.wrap === 'lace' ? D.ribbon : hexR)), meshes = [];
    const W = bout ? 1.2 : 2.4, p = W * .7, dl = .1, th = .045; let rOut = rb;
    if (!twine) { const acc = newAcc(), pts = [], Bv = [], Nv = []; const turns = (yT - yB - W) / p, nP = Math.max(8, Math.round(turns * 56)), rw = rb + dl / 2 + th;
      for (let k = 0; k <= nP; k++) { const a = k / nP * turns * TAU - PI / 2, er = V(Math.cos(a), 0, Math.sin(a)), yc = yT - W / 2 - p * a / TAU - p / 4, T = V(-Math.sin(a) * rw, -p / TAU, Math.cos(a) * rw).normalize(), b0 = V(0, 1, 0).addScaledVector(T, -T.y).normalize(), b = b0.clone().multiplyScalar(W).addScaledVector(er, -dl).normalize(), N = new THREE.Vector3().crossVectors(T, b).normalize();
        if (N.dot(er) < 0) N.negate(); pts.push([er.x * rw, yc + p / 4, er.z * rw]); Bv.push([b.x, b.y, b.z]); Nv.push([N.x, N.y, N.z]); }
      const t = mxTube(pts, Bv, Nv, W, th, false, 8, [.2, .6]); acc.P = t.P; acc.I = t.I; acc.G = t.G; acc.C = new Array(t.P.length).fill(1); rOut = rw + dl / 2 + th;
      for (const y of [yT - W * .38, yB + W * .38]) { const ring = []; for (let k = 0; k <= 64; k++) { const a = k / 64 * TAU; ring.push(V(Math.cos(a) * (rOut + .02), y, Math.sin(a) * (rOut + .02))); } ring.pop(); const t2 = mxTube(ring.map(v => [v.x, v.y, v.z]), ring.map(() => [0, 1, 0]), ring.map(v => { const q = v.clone().setY(0).normalize(); return [q.x, q.y, q.z]; }), W * .75, th, true, 8, [.2, .6]); const o = acc.P.length / 3; for (const x of t2.P) acc.P.push(x); for (const i of t2.I) acc.I.push(i + o); for (const g of t2.G) acc.G.push(g); for (let k = 0; k < t2.P.length; k++) acc.C.push(1); }
      rOut += th + .02; const m = new THREE.Mesh(keep(accGeo(acc, true)), ribbonM); G.add(m); meshes.push(m); }
    else { const rc = bout ? .07 : .12, acc = newAcc(), turns = (yT - yB) / (2.06 * rc), nP = Math.round(turns * 22), pts = []; for (let k = 0; k <= nP; k++) { const a = k / nP * turns * TAU, y = yT - rc - a / TAU * 2.06 * rc; pts.push(V(Math.cos(a) * (rb + rc), y, Math.sin(a) * (rb + rc))); }
      tubeOut(acc, pts, rc, 6, [1, 1, 1]); const F = frames(pts, false); let s = 0; acc.G = []; pts.forEach((pt, k) => { if (k) s += pt.distanceTo(pts[k - 1]); for (let i = 0; i < 6; i++) acc.G.push(i / 6 * .8, s * .9); }); for (let k = 0; k < 2; k++) for (let i = 0; i < 1; i++) acc.G.push(0, 0);
      const m = new THREE.Mesh(keep(accGeo(acc, true)), twineMat(hexR)); G.add(m); meshes.push(m); rOut = rb + 2 * rc; }
    /* lace over the satin: a sleeve with the lace's scalloped edge at the bottom, its main motif on the front */
    if (D.wrap === 'lace') { const rL = rOut + .06, y0 = yB + (wrapped ? 1.4 : .9), H = yT - .3 - y0, Wc = TAU * rL, nu = 72, nv = 10, P = [], U = [], I = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = i / nu * TAU - PI / 2 + PI, y = y0 + j / nv * H; P.push(Math.cos(a) * rL, y, Math.sin(a) * rL); U.push(1 - i / nu, j / nv); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const A = j * (nu + 1) + i, Bq = A + 1, Cc = A + nu + 1, Dd = Cc + 1; I.push(A, Cc, Bq, Bq, Cc, Dd); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
      const tex = placedLace('alencon', Wc, H, [[-.5, H - .15], [Wc + .5, H - .15]], null, ['bq', Wc.toFixed(1), H.toFixed(1)].join('|')), lc = new THREE.Color(D.ribbon).getHSL({}).l > .8 ? '#ffffff' : '#f4eee2';
      const lm = keep(new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: .7, color: lc, transparent: true, alphaTest: .04, roughness: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      const m = new THREE.Mesh(keep(g), lm); m.renderOrder = 1; G.add(m); rOut = rL + .04; }
    info.rOut = rOut;
    /* the bow, at the front of the top of the wrap: a knot, two loops, two tails cut in a V. Over a hand, the tails fall over its back. */
    const tailPts = [];
    if (D.bow && !bout) { const acc = newAcc(), K = V(0, yT - 1.4, rOut + .5), Wb = twine ? .26 : 1.9, Tb = twine ? .26 : .06, loopA = twine ? 1.8 : 2.5, loopB = twine ? .9 : 1.15, Lt = Math.min(sheaf ? 16 : 9, Lh * .62);
      const knot = mxXf(mxBlob(twine ? .45 : .75, twine ? .4 : .62, .42, .35, null, [20, 12]), (x, y, z) => [x + K.x, y + K.y, z + K.z + .02]); { const o = acc.P.length / 3; for (const x of knot.P) acc.P.push(x); for (const i of knot.I) acc.I.push(i + o); for (const g of knot.G) acc.G.push(g * 2); for (let k = 0; k < knot.P.length / 3; k++) acc.C.push(1, 1, 1); }
      for (const sg of [-1, 1]) { const pts = []; for (let i = 0; i <= 40; i++) { const u = i / 40 * TAU; pts.push(V(K.x + sg * loopA * (1 - Math.cos(u)), K.y + loopB * Math.sin(u) + .28 * (1 - Math.cos(u)), K.z + .55 + .15 * (1 - Math.cos(u)))); }
        if (twine) tubeOut(acc, pts, Tb / 2, 6, [1, 1, 1]), acc.G.push(...new Array(acc.P.length / 3 * 2 - acc.G.length).fill(0)); else ribbonOut(acc, pts, Wb, Tb, k => V(.22 * Math.sin(k * .16 + sg), 0, 1), false, true, .07); }
      const front = y => { let z = K.z + .1; if (hand) for (const [hy, hz] of hand.prof) if (Math.abs(hy - y) < 1.6) z = Math.max(z, hz + .55); return z; };
      for (const sg of [-1, 1]) { const ctrl = [V(sg * .25, K.y, K.z + .05), V(sg * .8, K.y - 1.2, front(K.y - 1.2)), V(sg * 1.5, K.y - Lt * .5, front(K.y - Lt * .5)), V(sg * 2.1, K.y - Lt, front(K.y - Lt))], c = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal'), pts = c.getSpacedPoints(30);
        if (twine) { tubeOut(acc, pts, Tb / 2, 6, [1, 1, 1]); acc.G.push(...new Array(acc.P.length / 3 * 2 - acc.G.length).fill(0)); } else ribbonOut(acc, pts, Wb * .95, Tb, k => V(.38 * Math.sin(k * .2 + 1.3 * sg) * sstep(2, 12, k), 0, 1), true, false, .06); tailPts.push(...pts); }
      const m = new THREE.Mesh(keep(accGeo(acc, true)), twine ? twineMat(hexR) : ribbonM); G.add(m); meshes.push(m); info.bow = true; }
    /* P4: the heads are 7.4 mm pearls (a real pearl-head pin is 6 to 8 mm), seated on the ribbon. Pearl-headed pins, set in the wrap in a staggered column either side of the front (or one long pin through a boutonniere) */
    /* P5: and a row down the front, turning gently round the handle as it goes down (as a florist pins along the ribbon's spiral), every
       1.7 cm, kept clear of the bow, its tails and the hand; each pearl a shade rosier or greener than the next, as real ones differ */
    if (D.pearls) { const pm = keep(bqPearlMat()), pins = [], shaft = [];
      if (bout) { const a = V(-1.2, yT - .6, rOut + .2), b = V(1.6, yB - .2, -rOut); pins.push(a); shaft.push([a, b]); }
      else for (let y = yT - 1.2, k = 0; y > yB + .7; y -= 2.1, k++) { if (D.bow && y > yT - 3.4) continue; const a = PI / 2 + (k & 1 ? 1 : -1) * 1.05, p = V(Math.cos(a) * (rOut + .27), y, Math.sin(a) * (rOut + .27)); if (hand && hand.caps.some(([A, Bc, ra, rbb]) => { const ab = Bc.clone().sub(A), t = clamp(p.clone().sub(A).dot(ab) / ab.lengthSq(), 0, 1); return p.distanceTo(A.clone().addScaledVector(ab, t)) < lerp(ra, rbb, t) + .6; })) continue; pins.push(p); }
      if (!bout) { const hit = p => (hand && hand.caps.some(([A, Bc, ra, rbb]) => { const ab = Bc.clone().sub(A), t = clamp(p.clone().sub(A).dot(ab) / ab.lengthSq(), 0, 1); return p.distanceTo(A.clone().addScaledVector(ab, t)) < lerp(ra, rbb, t) + .6; })) || tailPts.some(q => q.distanceTo(p) < 1.05) || pins.some(q => q.distanceTo(p) < 1.1);
        const y0 = yT - (D.bow ? 3.3 : .9), y1 = yB + .7; for (let y = y0; y > y1; y -= 1.7) { const u = (y0 - y) / Math.max(1, y0 - y1), a = PI / 2 - .45 + 1.1 * u, p = V(Math.cos(a) * (rOut + .27), y, Math.sin(a) * (rOut + .27)); if (!hit(p)) pins.push(p); } }
      if (pins.length) { const im = new THREE.InstancedMesh(new THREE.SphereGeometry(bout ? .34 : .37, 32, 20), pm, pins.length); pins.forEach((p, i) => { im.setMatrixAt(i, tmpM.makeTranslation(p.x, p.y, p.z)); const h = hash3(i, 2.7, 5.1); im.setColorAt(i, new THREE.Color(1, 1 - .035 * h, 1 - .02 * h).lerp(new THREE.Color(.975, 1, .965), h < .35 ? .8 : 0)); }); G.add(im); bin.push(im.geometry); }
      if (shaft.length) { const acc = newAcc(); tubeOut(acc, shaft[0], .035, 6, [1, 1, 1]); G.add(new THREE.Mesh(keep(accGeo(acc)), keep(metalMat('silver')))); }
      info.pins = pins.length; }
    return { info, meshes, rOut }; }

  /* P1: level of detail. Every bloom of a bouquet is drawn either in full or coarse. In full only where it is big enough on the screen
     to show the difference and is not turned away; the rest coarse. Re-sorted only when the view has changed (a cheap pass over the
     blooms' matrices), so turning the bouquet keeps the near, front blooms full. */
  const LOD_PX = 40, _lv = new THREE.Vector3(), _ld = new THREE.Vector3(), _lc = new THREE.Vector3(), _lm = new THREE.Matrix4();
  function lodPick(G, cam, hPx) { if (!G.lodSets) return false; G.updateWorldMatrix(true, false); let changed = false; const mw = G.matrixWorld, k = hPx / 2 / Math.tan(cam.fov * PI / 360); cam.getWorldPosition(_lc);
    for (const set of G.lodSets) { const px = set.px || LOD_PX, sel = set.list.map(o => { _lv.copy(o.p).applyMatrix4(mw); const dist = _lv.distanceTo(_lc); if (set.noFace) return o.rf / dist * k > px;
        _ld.copy(o.d).transformDirection(mw); const facing = _ld.dot(_lc.clone().sub(_lv)) / dist;
        return facing > -.2 && o.rf / dist * k * (.6 + .4 * Math.max(0, facing)) > px; });
      const sig = sel.map(x => x ? 1 : 0).join(''); if (sig !== set.sig) { set.sig = sig; changed = true; }
      for (const [ims, want] of [[set.hi, true], [set.lo, false]]) for (const im of ims) { let n = 0; const A = im.instanceMatrix.array, C = im.instanceColor && im.instanceColor.array;
        sel.forEach((s, i) => { if (s !== want) return; A.set(im.mAll.subarray(i * 16, i * 16 + 16), n * 16); if (C) C.set(im.cAll.subarray(i * 3, i * 3 + 3), n * 3); n++; });
        im.count = n; im.instanceMatrix.needsUpdate = true; if (C) im.instanceColor.needsUpdate = true; im.visible = n > 0; } }
    return changed; }
  /* the reflection in the stand is faint and seen upside down: it shows every bloom coarse, and leaves out the finest things */
  function mirrorLite(P) { const drop = []; P.traverse(o => { if (o.userData.lod === 'hi' || o.userData.fine || o.userData.fill) drop.push(o); else if (o.userData.lod === 'lo') o.visible = true; }); for (const o of drop) o.removeFromParent(); return P; }


  /* ═══ the hand (the bag maker's, B4): it grips the handle the way a bride holds a bouquet, thumb up, the back of the hand to the front.
     Each finger wraps the handle where it crosses that finger's plane; the thumb wraps round it from the other side. ═══ */
  function wrapChain(K, d0, n0, L, rad, c, br) { const q = v3.sub(c, K), a = v3.dot(q, d0), b = v3.dot(q, n0), Ls = [L[0], L[1], L[2] - rad[3] * .92]; let best = null;
    for (let t0 = -10; t0 <= 96; t0 += 2) for (let t1 = 0; t1 <= 112; t1 += 3) for (let t2 = Math.max(0, t1 * .45 - 12); t2 <= Math.min(85, t1 * .9 + 8); t2 += 3) {
      let x = 0, y = 0, ph = 0, cost = (t2 - t1 * .68) ** 2 * .0004; for (let k = 0; k < 3; k++) { ph += [t0, t1, t2][k] * D2R; const dx = Math.cos(ph), dy = -Math.sin(ph), Lk = Ls[k], px = a - x, py = b - y, u = clamp(px * dx + py * dy, 0, Lk), ex = px - dx * u, ey = py - dy * u, dd = Math.hypot(ex, ey), tgt = br + (rad[k] + rad[k + 1]) / 2 * .9 + .9;
        cost += (k === 0 ? .35 : 1) * (dd - tgt) ** 2 + (dd < tgt - .4 ? 40 * (tgt - .4 - dd) ** 2 : 0); x += dx * Lk; y += dy * Lk; }
      if (!best || cost < best[0]) best = [cost, t0, t1, t2]; }
    return best.slice(1); }
  let HAND_GRIP = { y: -24, z: -17, yaw: .32, thumb: [.32, .6, -.73] };
  function placeHand(G, gy, br) { const HB = HAND_BONES, ex = V(0, 1, 0), ez = V(Math.sin(HAND_GRIP.yaw), 0, Math.cos(HAND_GRIP.yaw)), ey = new THREE.Vector3().crossVectors(ez, ex), B = [ex, ey, ez];
    const brm = br * 10, cg = [(HB.f[0].K[0] + HB.f[3].K[0]) / 2, HAND_GRIP.y, HAND_GRIP.z - brm], L0 = V(...cg).multiplyScalar(.1), W0 = V(0, gy, 0);
    const toHand = p => { const q = V(...p).sub(W0); return [q.dot(B[0]) * 10 + cg[0], q.dot(B[1]) * 10 + cg[1], q.dot(B[2]) * 10 + cg[2]]; };
    const line = [[0, gy + 12, 0], [0, gy - 12, 0]].map(toHand), fan = [3, 1, -1, -2];
    const cross = (K, s) => { const a = v3.dot(v3.sub(line[0], K), s), b = v3.dot(v3.sub(line[1], K), s); return (a <= 0) !== (b <= 0) ? v3.add(line[0], v3.mul(v3.sub(line[1], line[0]), a / (a - b))) : null; };
    const f = [0, 1, 2, 3].map(i => { const { K, d0, n0 } = fingerBase(i, { fan }), s = v3.nrm(v3.crs(d0, n0)); return wrapFinger(i, cross(K, s) || [K[0], cg[1], cg[2]], brm, fan); });
    const T = HB.thumb, d0 = v3.nrm(HAND_GRIP.thumb), n0 = v3.nrm(v3.crs([1, 0, 0], d0)), s = v3.nrm(v3.crs(d0, n0)), tb = wrapChain(T.K, d0, n0, T.L, fingerRad(T.r, true), cross(T.K, s) || [T.K[0], cg[1], cg[2]], brm);
    const pose = { f, fan, t: { d: d0, n: n0, b: tb }, arm: [95, 160] }, geo = handGeo(pose), out = geo.userData.out, M = new THREE.Matrix4().makeBasis(B[0], B[1], B[2]); M.setPosition(W0.clone().sub(L0.clone().applyMatrix4(M)));
    const hm = new THREE.Mesh(geo, HAND_MAT); hm.matrixAutoUpdate = false; hm.matrix.copy(M); G.add(hm); hm.receiveShadow = true;
    /* P3: where the hand meets the wrap. The bouquet's own shadow falls on the hand (it receives the key light's shadow), and every point of
       skin close to the wrap is shaded by how close it lies to it: the fingers pressed round the handle darken where they touch it, as they do
       in a photograph. The shade is written into the hand's own hidden-ness (aAO) from a kept copy, so a cached hand never darkens twice. */
    { const ao = geo.attributes.aAO, ps = geo.attributes.position; if (!geo.userData.ao0) geo.userData.ao0 = ao.array.slice(); const a0 = geo.userData.ao0, q = new THREE.Vector3();
      for (let i = 0; i < ps.count; i++) { q.fromBufferAttribute(ps, i).applyMatrix4(M); const d = Math.max(0, Math.hypot(q.x, q.z) - br); ao.array[i] = a0[i] * (1 - .5 * Math.exp(-d / .28) * sstep(-1, 1.5, q.y - gy + 9) * (1 - sstep(4, 7, q.y - gy))); }
      ao.needsUpdate = true; }
    const caps = []; out.W.forEach((Wf, fi) => { const P4 = Wf.map(p => V(...p).applyMatrix4(M)); for (let i = 0; i < 3; i++) caps.push([P4[i], P4[i + 1], out.Rd[fi][i], out.Rd[fi][i + 1]]); });
    const pos = geo.attributes.position, fd = geo.attributes.aFade, v = new THREE.Vector3(), bins = new Map(); for (let i = 0; i < pos.count; i++) { if (fd.getX(i) < .5) continue; v.fromBufferAttribute(pos, i).applyMatrix4(M); if (Math.abs(v.x) > 3.6) continue; const k = Math.round(v.y * 2) / 2; bins.set(k, Math.max(bins.get(k) ?? -1e9, v.z)); }
    return { caps, prof: [...bins], mesh: hm, out }; }
  /* P1: a pageant sheaf is cradled, not gripped: it lies along the forearm, the stems' ends resting in the open palm, the fingers
     curled loosely under them. The forearm runs beneath the stems toward the blooms and turns away from them a little, so it carries
     the bundle without passing through it. */
  const CRADLE_POSE = { f: [[16, 30, 16], [18, 34, 18], [22, 38, 20], [26, 44, 22]], fan: [8, 2, -3, -9], t: { d: [.62, .74, -.25], n: [.7, -.45, .55], b: [8, 12, 12] }, arm: [175, 250] };
  function cradleSheaf(G, Lh, rb) { const geo = handGeo(CRADLE_POSE), pos = geo.attributes.position, fd = geo.attributes.aFade, xc = HAND_BONES.xc * .1, yc = -5.4; let zP = 0;
    for (let i = 0; i < pos.count; i++) { if (fd.getX(i) < .5) continue; const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); if (Math.abs(x - xc) < 1.6 && y > -15 && y < yc + 1) zP = Math.min(zP, z + Math.max(0, -11 - y) * .12); }   // the palm, and the forearm as it turns away
    const ey = V(-.15, -1, .1).normalize(), ez0 = V(1, 0, -.3), ez = ez0.addScaledVector(ey, -ez0.dot(ey)).normalize(), ex = new THREE.Vector3().crossVectors(ey, ez), M = new THREE.Matrix4().makeBasis(ex, ey, ez);
    const H = V(xc, yc, zP - rb - .05).applyMatrix4(M); M.setPosition(V(0, -Lh + 4.2, 0).sub(H));
    const hm = new THREE.Mesh(geo, HAND_MAT); hm.matrixAutoUpdate = false; hm.matrix.copy(M); G.add(hm); return hm; }
  /* a corsage is worn: on the back of the wrist, on a band round it (pearls, if pins are chosen; else the ribbon) */
  const WRIST_POSE = { f: [[14, 26, 16], [16, 30, 18], [19, 34, 20], [23, 40, 24]], fan: [8, 2, -2, -9], t: { d: [.45, .87, -.2], n: [.75, -.35, .55], b: [4, 10, 14] }, arm: [70, 130] };
  function wristCorsage(P, Bq, D, bin) { const geo = handGeo(WRIST_POSE), wr = geo.userData.out.wrist, hm = new THREE.Mesh(geo, HAND_MAT); P.add(hm);
    const d = V(...wr.d).normalize(), n = V(...wr.n).normalize(), x = new THREE.Vector3().crossVectors(d, n), at = V(...wr.p).addScaledVector(n, wr.t / 2 + .45).addScaledVector(d, -1.2);
    Bq.G.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, d, n)); Bq.G.position.copy(at); P.add(Bq.G);
    const rx = wr.w / 2 + .18, ry = wr.t / 2 + .18, c = V(...wr.p).addScaledVector(d, -.8), ring = []; for (let i = 0; i < 72; i++) { const a = i / 72 * TAU; ring.push(c.clone().addScaledVector(x, Math.cos(a) * rx).addScaledVector(n, Math.sin(a) * ry)); }
    if (D.pearls) { const im = new THREE.InstancedMesh(new THREE.SphereGeometry(.3, 16, 12), bqPearlMat(), 0), pts = []; let L = 0; for (let i = 0; i < 72; i++) L += ring[i].distanceTo(ring[(i + 1) % 72]); const nP = Math.floor(L / .62), crv = new THREE.CatmullRomCurve3(ring, true);
      const im2 = new THREE.InstancedMesh(im.geometry, im.material, nP); for (let i = 0; i < nP; i++) { const p = crv.getPointAt(i / nP), out = p.clone().sub(c); out.addScaledVector(d, -out.dot(d)).normalize(); p.addScaledVector(out, .12); im2.setMatrixAt(i, tmpM.makeTranslation(p.x, p.y, p.z)); } P.add(im2); bin.push(im.geometry); }
    else { const acc = newAcc(); ribbonOut(acc, ring.concat([ring[0]]), 1.3, .05, k => ring[k % 72].clone().sub(c).addScaledVector(d, -ring[k % 72].clone().sub(c).dot(d)).normalize(), false); const m = new THREE.Mesh(accGeo(acc, true), clothMat('satin', D.wrap === 'twine' ? D.twine : D.ribbon, THREE.DoubleSide, 1, true)); bin.push(m.geometry, m.material); P.add(m); }
    P.quaternion.setFromEuler(new THREE.Euler(-1.05, PI / 2 + .25, 0, 'YXZ')); return { hand: hm }; }

  /* ═══ the stage: the bag maker's quiet stand with its faint reflection, a gold bouquet holder for the upright bouquets, the floor print ═══ */
  /* ═══ the stage: the gown's low neutral stand (or a plain hand), a soft contact shadow (a flat picture, no light), the floor print ═══ */
  const root = new THREE.Group(), floorG = new THREE.Group(), mirrorRoot = new THREE.Group(), maskRoot = new THREE.Group(); scene.add(root, floorG); mirrorRoot.scale.y = -1; mirrorScene.add(mirrorRoot); maskScene.add(maskRoot);
  const shadowTex = canvasTex(128, 128, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(60,50,40,.3)'); gr.addColorStop(.55, 'rgba(60,50,40,.12)'); gr.addColorStop(1, 'rgba(60,50,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, toneMapped: false }), shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2);
  /* B2: the bag's own shadow on the stand, in two layers, as a soft box gives it: a tight dark line where it touches, and a broad soft pool round it.
     Each is the footprint (a rounded oblong) drawn only as its blurred shadow; the picture spans twice the footprint, so the blur has room. */
  const footTex = (blur, a) => canvasTex(256, 256, (g, w) => { g.shadowColor = `rgba(52,42,34,${a})`; g.shadowBlur = blur; g.shadowOffsetX = 4 * w; g.fillStyle = '#000'; const r = 26; g.beginPath(); g.roundRect(w / 4 - 4 * w, w / 4, w / 2, w / 2, r); g.fill(); });
  const contactMat = new THREE.MeshBasicMaterial({ map: footTex(7, .78), transparent: true, depthWrite: false, toneMapped: false }), poolMat = new THREE.MeshBasicMaterial({ map: footTex(44, .5), transparent: true, depthWrite: false, toneMapped: false });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  let dirty = true, lastAct = performance.now(), lastT = 0, nFrames = 0, camAnim = null;
  /* 🏷 The ONE maker branding's floor print (the same picture, type, ink and opacity as the gown, cake, shoe and ring makers):
     the shop's logo (the Setnayan mark when it has none) with "Setnayan" under it, on the floor in front of the stand. */
  const BRAND = (() => { const P = { w: 1024, h: 640, band: 112, font: 58, opacity: .82, ink: 'rgba(60,52,44,0.72)' }, W = 16, Dd = W * P.h / P.w, cvs = document.createElement('canvas'); cvs.width = P.w; cvs.height = P.h; const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W, Dd), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: P.opacity, depthWrite: false, toneMapped: false })); mesh.visible = false; mesh.renderOrder = -1;
    const qFront = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0))), qSide = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0)));
    const paintPrint = (src) => { const g = cvs.getContext('2d'); g.clearRect(0, 0, P.w, P.h); if (!src) { mesh.visible = false; dirty = true; return; } g.drawImage(src, 0, 0, P.w, P.h); tex.needsUpdate = true; mesh.visible = !opts.still; dirty = true; };
    return { mesh, Dd, qFront, qSide, paintPrint }; })();

  BRAND.mesh.rotation.x = -PI / 2; floorG.add(shadow, BRAND.mesh);
  const FLOOR = -6; let bin = [], built = { infos: [], box: new THREE.Box3() };
  /* P2: one real shadow. The key light casts it, so every bloom shades the ones beside and below it, the greens fall into shade between
     them and the bouquet shades the hand that holds it: that is what makes the depth read. The light stays put while the camera turns, so
     the shadow picture is made only when the bouquet changes (or a bloom swaps its level of detail), never per frame: on a phone it costs
     one extra pass now and then, not one per frame. */
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  const KEY = scene.children.find(o => o.isDirectionalLight); KEY.castShadow = true; KEY.shadow.mapSize.set(2048, 2048); KEY.shadow.bias = -.0006; KEY.shadow.normalBias = .14; KEY.shadow.radius = 2.5; scene.add(KEY.target);
  function fitShadow(box) { const c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2 + 1, sc = KEY.shadow.camera; KEY.target.position.copy(c); KEY.position.copy(c).addScaledVector(KEY_DIR, r * 2 + 10);
    sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 1; sc.far = r * 4 + 20; sc.updateProjectionMatrix(); KEY.updateMatrixWorld(); KEY.target.updateMatrixWorld(); renderer.shadowMap.needsUpdate = true; }
  /* a softbox's shadow is never black: light bounces in from the room and glows through the petals above, so a bloom in shade keeps a
     share of the key (SHADOW_KEEP) instead of losing all of it */
  const SHADOW_KEEP = .3; KEY.shadow.intensity = 1 - SHADOW_KEEP;
  const castAll = P => P.traverse(o => { if (!o.isMesh) return; const m = Array.isArray(o.material) ? o.material[0] : o.material; if (m.transparent || m.isMeshBasicMaterial) return; o.receiveShadow = true; o.castShadow = !o.userData.noCast; });
  const HOLDER_MAT = metalMat('gold');
  const SHADOW_CATCH = new THREE.ShadowMaterial({ color: 0x4a3a2c, opacity: .09, depthWrite: false });
  function holder(rOut, yRing) { const g = new THREE.Group(), R = rOut + .42, keepG = x => { bin.push(x); return x; };
    const base = new THREE.Mesh(keepG(new THREE.LatheGeometry([[0, 0], [4.4, 0], [4.6, .12], [4.5, .45], [3.9, .62], [0, .66]].map(p => new THREE.Vector2(...p)), 48)), HOLDER_MAT);
    const rod = new THREE.Mesh(keepG(new THREE.CylinderGeometry(.2, .24, yRing - .5, 16).translate(0, (yRing - .5) / 2 + .5, -R)), HOLDER_MAT);
    const ring = new THREE.Mesh(keepG(new THREE.TorusGeometry(R, .17, 12, 64).rotateX(PI / 2).translate(0, yRing, 0)), HOLDER_MAT);
    const foot = new THREE.Mesh(keepG(new THREE.SphereGeometry(.3, 12, 8).translate(0, .62, -R)), HOLDER_MAT); g.add(base, rod, ring, foot); return g; }
  const wrapR = (D, rb) => rb + .05 + (D.wrap === 'twine' ? (D.shape === 'bout' ? .14 : .24) : .17) + (D.wrap === 'lace' ? .1 : 0);
  function designs() { const base = { ...S }; if (UI.view !== 'copies') return [base]; return [base].concat(S.copies.map(c => ({ ...S, shape: c.piece === 'same' ? S.shape : c.piece, size: c.size, copies: [] }))); }
  function build() {
    for (const x of bin) x.dispose?.(); bin = []; root.clear(); mirrorRoot.clear(); maskRoot.clear();
    const Ds = designs(), n = Ds.length, mode = UI.view === 'hand' ? 'hand' : 'stand', infos = [], items = []; lodGs = []; lodKey = '';
    for (const D of Ds) { const t0 = performance.now(), Bq = buildBouquet(D, mode, bin), P = new THREE.Group(), lying = D.shape === 'sheaf' || D.shape === 'bout', Lh = Bq.info.Lh; let hand = null, W;
      if (mode === 'hand' && D.shape === 'bout') { W = buildWrap(D, Bq, mode, bin, null); wristCorsage(P, Bq, D, bin); }
      else if (mode === 'hand' && D.shape === 'sheaf') { W = buildWrap(D, Bq, mode, bin, null); cradleSheaf(Bq.G, Lh, Bq.rb * 1.08 + .1); P.add(Bq.G); P.rotation.set(0, 0, -.95); }
      else if (mode === 'hand') { const yB = D.finish === 'wrapped' ? -Lh + 1.2 : -Math.min(6.5, Lh * .45), gy = D.shape === 'sheaf' ? -3.6 : D.finish === 'wrapped' ? -Lh * .56 : Math.min(-4.2, (yB + .5) / 2 - 1.2);
        hand = placeHand(Bq.G, gy, wrapR(D, Bq.rb + .05) + .04); W = buildWrap(D, Bq, mode, bin, hand);
        Bq.G.updateMatrixWorld(true); const iG = Bq.G.matrixWorld.clone().invert(); for (const m of W.meshes) contactShade(m.geometry, iG.clone().multiply(m.matrixWorld), hand.caps);
        P.add(Bq.G); if (D.shape === 'sheaf') P.rotation.set(0, 0, -.95); else P.rotation.set(.1, 0, .06); }
      else { W = buildWrap(D, Bq, mode, bin, null); P.add(Bq.G);
        if (lying) { P.quaternion.setFromEuler(new THREE.Euler(-PI / 2 + (D.shape === 'bout' ? .0 : .05), 0, 0)).premultiply(new THREE.Quaternion().setFromAxisAngle(Y_AX, PI / 2 - .35)); P.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(P); P.position.y = -bb.min.y + .03; }
        else { Bq.G.position.y = Lh + 2.4; Bq.G.updateMatrixWorld(true); const lo = new THREE.Box3().setFromObject(Bq.G).min.y, up = Math.max(0, 1.2 - lo); Bq.G.position.y += up; P.add(holder(W.rOut, 2.4 + 3 + up)); } }
      lodGs.push(Bq.G); Bq.info.rOut = W.rOut; Bq.info.wrap = W.info; Bq.info.ms = performance.now() - t0; infos.push(Bq.info); items.push({ P, D, lying }); }
    /* side by side (copies), each on its own spot of the stand */
    let x = 0; const boxes = items.map(it => { it.P.updateMatrixWorld(true); return new THREE.Box3().setFromObject(it.P); });
    items.forEach((it, i) => { const b = boxes[i], w = b.max.x - b.min.x; if (i) x += 3; it.P.position.x += x - b.min.x; x += w; root.add(it.P); });
    root.children.forEach(c => c.position.x -= x / 2);
    root.updateMatrixWorld(true); { const sb = new THREE.Box3(); for (const it of items) { castAll(it.P); sb.union(new THREE.Box3().setFromObject(it.P)); } fitShadow(sb); }
    floorG.visible = mode === 'stand';
    if (mode === 'stand') { root.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(root), halfW = Math.max(Math.abs(bb.min.x), bb.max.x) + 4, front = Math.max(bb.max.z, 4.6) + 4.5, back = Math.max(-bb.min.z, 4.6) + 3.5, pd = front + back, pz = (front - back) / 2;
      const shp = rrShape(halfW, pd / 2, Math.min(3, pd * .25)), bodyG = new THREE.ExtrudeGeometry(shp, { depth: 6, bevelEnabled: false, curveSegments: 12 }).rotateX(-PI / 2).translate(0, -6, pz), topG = new THREE.ShapeGeometry(shp, 12).rotateX(-PI / 2).translate(0, .002, pz);
      bin.push(bodyG, topG); const top = new THREE.Mesh(topG, TOP_MAT); top.renderOrder = -2; root.add(new THREE.Mesh(bodyG, [HIDE_MAT, STAND_MAT]), top);
      /* P3: the bouquet's real shadow on the stand: the key light's shadow, caught on the stand's top (only the shade is drawn, over the top
         and its reflection), so the holder's foot sits in its own shadow and the bouquet's head throws a soft one beside it */
      const catcher = new THREE.Mesh(topG, SHADOW_CATCH); catcher.position.y = .012; catcher.receiveShadow = true; catcher.renderOrder = 3; root.add(catcher); maskRoot.add(new THREE.Mesh(topG, MASK_MAT));
      for (const it of items) { mirrorRoot.add(mirrorLite(it.P.clone())); const b = new THREE.Box3().setFromObject(it.P), cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, fw = it.lying ? b.max.x - b.min.x : 9.4, fd = it.lying ? b.max.z - b.min.z : 9.4;
        const c = new THREE.Mesh(shadowGeo, contactMat); c.scale.set(fw * (it.lying ? .9 : 1.05), 1, fd * (it.lying ? .9 : 1.05)); c.position.set(it.lying ? cx : it.P.position.x, .02, it.lying ? cz : 0); c.renderOrder = 2;
        const p = new THREE.Mesh(shadowGeo, poolMat); p.scale.set(fw * 1.7 + 6, 1, fd * 1.7 + 6); p.position.set(c.position.x + 1.2, .015, c.position.z + 1); p.renderOrder = 1; root.add(p, c); }
      shadow.scale.set(halfW * 3.1, 1, pd * 1.9); shadow.position.set(0, FLOOR + .02, pz); const bs = n > 1 ? 1.5 : 1; BRAND.mesh.scale.setScalar(bs); BRAND.mesh.position.set(0, FLOOR + .04, pz + pd / 2 + 2 + BRAND.Dd * bs / 2); }
    root.updateMatrixWorld(true); built.infos = infos; built.box = new THREE.Box3().setFromObject(root);
    if (mode === 'stand') { built.box.min.y = FLOOR; built.box.max.z = Math.max(built.box.max.z, BRAND.mesh.position.z + BRAND.Dd * BRAND.mesh.scale.x / 2); }
    dirty = true; }
  /* P1: before the bouquet is drawn, each bloom is set full or coarse for this view (only when the view has changed) */
  let lodGs = [], lodKey = '';
  scene.onBeforeRender = (r, sc, cam) => { const e = cam.matrixWorld.elements, key = e.map(x => x.toFixed(2)).join() + r.domElement.height; if (key === lodKey) return; lodKey = key; for (const G of lodGs) if (lodPick(G, cam, r.domElement.height)) renderer.shadowMap.needsUpdate = true; };
  function frame(anim) { const b = built.box, ct = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3()).length() / 2;
    const held = UI.view === 'hand' && S.shape !== 'sheaf' && S.shape !== 'bout';   // P1: a held bouquet is seen a little lower and from the hand's side, so the hand shows
    let az = UI.view === 'copies' ? .25 : held ? .62 : UI.view === 'hand' ? .22 : .42, el = UI.view === 'copies' ? .34 : held ? .05 : UI.view === 'hand' ? .16 : .2;
    if (UI.cam === 'front') { az = 0; el = .08; } else if (UI.cam === 'side') { az = PI / 2; el = .1; } else if (UI.cam === 'top') { az = .2; el = 1.25; } else if (UI.cam === 'back') { az = PI - .3; el = .2; }
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), half = camera.fov * PI / 360, lim = Math.min(half, Math.atan(Math.tan(half) * camera.aspect)), dist = r / Math.sin(lim) * (UI.view === 'hand' ? .86 : .9), to = ct.clone().addScaledVector(dir, dist);
    controls.minDistance = dist * .25; controls.maxDistance = dist * 2;
    if (!anim) { camera.position.copy(to); controls.target.copy(ct); controls.update(); camAnim = null; } else camAnim = { t0: performance.now(), p0: camera.position.clone(), g0: controls.target.clone(), p1: to, g1: ct }; dirty = true; lastAct = performance.now(); }
  function resize() { const box = canvas.parentElement || canvas, w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); if (S) frame(false); else dirty = true; }
  const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize); ro?.observe(canvas.parentElement || canvas);
  const onVis = () => { dirty = true; }, onAct = () => { lastAct = performance.now(); }, ACT_EVENTS = ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart'];
  controls.addEventListener('change', () => { dirty = true; }); document.addEventListener('visibilitychange', onVis); for (const e of ACT_EVENTS) canvas.addEventListener(e, onAct, { passive: true });
  /* render only on change: at most 30 fps while something moves, about 4 fps once idle */
  function tick(now) { if (gone) return; raf = requestAnimationFrame(tick); const idle = now - lastAct > 15000, busy = camAnim || UI.spin; if (now - lastT < (idle && !busy ? 250 : 33)) return; lastT = now;
    if (camAnim) { const t = clamp((now - camAnim.t0) / 420, 0, 1), e = t * t * (3 - 2 * t); camera.position.lerpVectors(camAnim.p0, camAnim.p1, e); controls.target.lerpVectors(camAnim.g0, camAnim.g1, e); controls.update(); if (t >= 1) camAnim = null; dirty = true; }
    if (UI.spin) { controls.autoRotate = true; controls.update(); dirty = true; } else controls.autoRotate = false;
    if (!dirty) return; draw(); dirty = false; nFrames++; }
  const onLost = (e) => { e.preventDefault(); opts.onLost?.(); };
  canvas.addEventListener('webglcontextlost', onLost);
  let shown = false, gone = false, raf = 0;
  resize();
  raf = requestAnimationFrame(tick);
  const infoOf = () => { const i = built.infos[0]; return i ? { counts: { ...i.counts }, rOut: i.rOut, Lh: i.Lh, L: i.L } : { counts: {} }; };
  const shapeKey = () => UI.view + '|' + UI.cam + '|' + (S && S.shape) + '|' + (S && S.size) + '|' + (UI.view === 'copies' && S ? S.copies.map(c => c.piece + c.size).join() : '');
  return {
    show(design, view = {}) {
      const was = shapeKey();
      S = design; Object.assign(UI, view);
      build();
      const now = shapeKey();
      if (now !== was || !shown) frame(shown && !opts.still && !opts.reduced);
      shown = true;
      lastAct = performance.now();
      if (opts.still) { draw(); dirty = false; }
      opts.onReady?.();
      return infoOf();
    },
    setFloorPrint(print) { BRAND.paintPrint(print); },
    capture() { draw(); dirty = false; return renderer.domElement.toDataURL('image/webp', 0.86); },
    resize,
    dispose() {
      gone = true; cancelAnimationFrame(raf); ro?.disconnect();
      document.removeEventListener('visibilitychange', onVis); for (const e of ACT_EVENTS) canvas.removeEventListener(e, onAct);
      canvas.removeEventListener('webglcontextlost', onLost);
      for (const x of bin) x.dispose?.(); bin = []; controls.dispose(); renderer.dispose();
    },
  };
}
