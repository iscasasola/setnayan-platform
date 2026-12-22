// @ts-nocheck
/**
 * 👜 THE BAG STUDIO ENGINE — the approved Bag Maker prototype (B4: hardware, satin, lace, pearls, roses, the hand, the
 * studio light), ported into the app. Owner, 21 Dec 2026: *"make ring maker and other makers live"*; plan specs
 * BAG_MAKER_PLAN_2026-12-12 §8.
 *
 * What makes it look like the drawing, kept as the prototype has it:
 *   · the bag drawn from the gown maker's own clutch code (mxGrid, mxBlob, mxTube, …) in cm, standing on its base with
 *     its face to +z, for the nine shapes, the three structures, the five closures and the straps;
 *   · the fabric cards' surfaces drawn in code (satin's band shine, mikado, velvet, piña, abaca, banig, capiz, lace);
 *   · the hardware's shine from ONE reflection picture made in code (a studio of soft boxes through PMREM), sky light
 *     plus one key light, no extra lights and no post-processing (the house phone rule);
 *   · the gown's low neutral stand with its faint reflection (a stencil pass, the same scene drawn twice, on change
 *     only), or a plain faceless hand holding the bag;
 *   · lace, beads under the gown's bead cap, fabric roses, embroidered initials or the event monogram, the shop's label.
 *
 * What changed from the prototype, and only this: the page's own panel, buttons and sample data are gone. The design
 * comes in through `show(specs, view)` (`BagFigureSpec`, lib/bag-config.ts — the prototype's own field names), the
 * monogram is the couple's own (`monoText`), the floor print is the ONE maker branding's picture handed in with
 * `setFloorPrint` (lib/maker-brand.ts), the canvas is the app's, and the loop stops on `dispose`. Render on change only:
 * at most 30 fps while something moves, about 4 fps once idle.
 *
 * `// @ts-nocheck`: like `lib/cake-3d/engine.ts`, this is the verified prototype ported working-as-is; typing its
 * geometry helpers would risk changing what the owner approved. The public surface is typed in `./types.ts`.
 *
 * Loaded only through `bag-figure-3d.tsx` (`next/dynamic`, ssr off), so three.js never reaches a page that does not
 * open a bag in 3D. It reads and writes nothing.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PHONE_3D } from '@/lib/phone-gpu-budget';

/** The phone's pixel-ratio cap (the makers' phone budget). */
const PHONE_DPR = PHONE_3D.dprMax;

export function mountBagStudio(canvas, opts) { /* typed as MountBagStudio in ./types.ts */
  let SPECS = [];
  const UI = { view: 'stand', open: false, cam: null, spin: false, things: false };
  let gone = false, raf = 0;
  const PI = Math.PI, TAU = PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const f1 = v => String(Math.round(v * 10) / 10);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  /* ═══ catalogue (a sample library; in the app only what the bag shop has put in its library shows) ═══ */
  /* s: the shop's S, M and L, outside width × height × depth in cm · cl: the closures that fit · flap: [edge, how far down the front] */
  const SHAPES = {
    envelope: { n: 'Envelope', sub: 'flat, with a flap', g: 0, s: { s: [22, 12, 3.5], m: [26, 14, 4], l: [30, 16, 5] }, cl: ['snap', 'clasp', 'zipper'], flap: ['point', .62], st: 'half', ic: 'M4 8h36v20H4zM4 8l18 13L40 8' },
    box: { n: 'Box', sub: 'hard case', g: 0, s: { s: [16, 9, 4.5], m: [18, 10.5, 5], l: [20, 12, 5.5] }, cl: ['clasp', 'kisslock'], hard: true, st: 'hard', ic: 'M5 10h34v18H5zM5 14h34M20 8h4v4h-4z' },
    frame: { n: 'Frame purse', sub: 'kiss-lock', g: 0, s: { s: [18, 13, 6], m: [21, 15, 7], l: [24, 17, 8] }, cl: ['kisslock'], st: 'half', ic: 'M9 12c8-5 18-5 26 0l3 12c0 5-32 5-32 0zM9 12c8-4 18-4 26 0M20 6a1.6 1.6 0 1 0 .1 0M24 6a1.6 1.6 0 1 0 .1 0' },
    pouch: { n: 'Pouch', sub: 'drawstring (potli)', g: 0, s: { s: [16, 20, 13], m: [18, 23, 15], l: [21, 26, 17] }, cl: ['drawstring'], st: 'soft', ic: 'M14 5l3 5-7 8c-3 6 2 11 12 11s15-5 12-11l-7-8 3-5c-5 2-11 2-16 0zM16 10h12' },
    wristlet: { n: 'Wristlet', sub: 'flat, with a wrist loop', g: 0, s: { s: [18, 11, 2], m: [21, 13, 2.5], l: [24, 15, 3] }, cl: ['zipper', 'snap'], flap: ['straight', .35], st: 'soft', strap: 'wrist', ic: 'M4 9h30v19H4zM4 12h30M34 12c7 0 7 12 0 10' },
    halfmoon: { n: 'Half-moon', sub: 'curved base', g: 0, s: { s: [20, 11, 4], m: [24, 13, 5], l: [28, 15, 6] }, cl: ['zipper', 'snap', 'kisslock'], flap: ['curve', .5], st: 'half', ic: 'M4 9h36c0 26-36 26-36 0zM4 12h36' },
    tophandle: { n: 'Top-handle', sub: 'small bag', g: 1, s: { s: [17, 13, 7], m: [20, 15, 8], l: [23, 17, 9] }, cl: ['clasp', 'snap', 'kisslock'], flap: ['straight', .5], st: 'hard', ic: 'M7 15h30l2 14H5zM15 15c0-12 14-12 14 0M7 21h30' },
    bucket: { n: 'Bucket', sub: 'small bag', g: 1, s: { s: [14, 16, 12], m: [16, 19, 14], l: [19, 22, 16] }, cl: ['drawstring', 'snap'], st: 'half', strap: 'detach', ic: 'M10 9h24l-3 19c-4 2-14 2-18 0zM10 9c4 3 20 3 24 0M12 13c6 2 14 2 20 0' },
    crossbody: { n: 'Mini crossbody', sub: 'small bag', g: 1, s: { s: [17, 11, 5], m: [19, 13, 6], l: [22, 15, 7] }, cl: ['snap', 'clasp', 'zipper'], flap: ['straight', .6], st: 'half', strap: 'chain', ic: 'M8 12h28v17H8zM8 22h28M8 12C2 2 42 2 36 12' } };
  const LIMIT = { w: [12, 34], h: [8, 28], d: [2.5, 18] };   // what this sample shop allows, outside, in cm
  const WALL = { soft: .2, half: .35, hard: .5 }, SOFTK = { soft: 1, half: .45, hard: 0 };
  const STRUCT = { soft: ['Soft', 'No stiffening: it slumps and pillows a little.'], half: ['Half-structured', 'Light stiffening: it keeps its outline but gives to the hand.'], hard: ['Hard', 'Fully stiffened: crisp edges and flat faces.'] };
  /* fabric cards: the gown's own (satin, duchess, mikado, crepe, velvet, lace, sequin, piña, jusi) and three new Filipino ones
     (abaca, banig, capiz). r roughness · sh sheen · b relief · cm the size of one texture tile · nat the natural colour */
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
  const COLOURS = [['#F3ECDD', 'Ivory'], ['#FAFAF7', 'White'], ['#E9D8B9', 'Champagne'], ['#E8C9C1', 'Blush'], ['#C58F8B', 'Dusty rose'], ['#AEBBA5', 'Sage'], ['#27324F', 'Navy'], ['#7C2D3A', 'Wine'], ['#222021', 'Black']];
  const MOOD = [['#E8C9C1', 'Blush'], ['#AEBBA5', 'Sage'], ['#C9A45C', 'Old gold'], ['#7C2D3A', 'Wine']];   // a sample Mood Board (read the way the cake maker reads it)
  const GOWN = { colour: '#EFE6D6', fabric: 'mikado', lace: 'alencon' };   // a sample gown share link: ONLY colour, fabric card and lace motif are read
  const METALS = { gold: ['Gold', '#e8cb8f'], rose: ['Rose gold', '#e8b6a0'], silver: ['Silver', '#dedfe2'], brass: ['Antique brass', '#b39463'], gun: ['Gunmetal', '#5c5d63'] };
  const CLOSURES = { snap: 'Flap with a magnetic snap', clasp: 'Clasp', kisslock: 'Kiss-lock frame', zipper: 'Zipper', drawstring: 'Drawstring' };
  const STRAPS = { none: 'None', wrist: 'Wrist loop', chain: 'Chain', detach: 'Detachable strap' }, STRAP_LEN = { wrist: [26, 40, 32], chain: [50, 130, 110], detach: [50, 130, 120] };
  const LACES = { none: 'None', alencon: 'Alençon', chantilly: 'Chantilly', guipure: 'Guipure' };
  const BEADS = { none: 'None', beads: 'Beads', pearls: 'Pearls', crystals: 'Crystals', sequins: 'Sequins' }, BEAD_CAP = 600;
  /* Objects for "what fits inside", longest side first, in cm. The card is ISO/IEC 7810 ID-1 (85.6 × 54 mm).
     The others are SAMPLE sizes for this prototype: each gets a cited source at build time (plan §4.2). */
  const THINGS = [['a phone', [15, 7.5, .9]], ['a lipstick', [7.5, 2, 2]], ['cards', [8.6, 5.4, .5]], ['a compact', [7, 7, 1.5]]];
  const ROLES = ['Maid of honour', 'Bridesmaid', 'Mother of the bride', 'Mother of the groom', 'Ninang'];
  const RULES = { max: 8, name: true, colour: true };   // this sample shop's rules for copies

  const hasFlap = D => !!SHAPES[D.shape].flap && (D.closure === 'snap' || D.closure === 'clasp');
  const initialsOf = name => name.trim().split(/\s+/).filter(Boolean).slice(0, 3).map(w => w[0].toUpperCase()).join('');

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
  /* V2: the thumb on a handle lies ALONG it: it reaches past the index finger and rests its pad on the handle's top, so the whole
     thumb shows from the thumb's side (solved against the handle and the curled fingers so it touches neither) */
  let HAND_FAN = [6, 2, -1, -2], HAND_ROLL = .06, HAND_THUMB = { d: [.565, .807, -.174], n: [.789, -.59, -.171], b: [0, 30, 20] };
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
      /* V2: a joint is bone, not a ball. A slimmer core, the two condyles as a short bar ACROSS the finger set toward its back,
         and a small hard point where the bend is sharpest: a bent finger shows an angled, bony knuckle from behind */
      for (let i = 1; i < 3; i++) { const nn = nrm(add(F[i - 1].n, F[i].n)), sJ = nrm(crs(F[i].d, nn)), bend = clamp(1 - dot(F[i - 1].d, F[i].d), 0, 1), rr = rad[i], kk2 = thumb ? 1.8 : 1.2;
        if (thumb) FL.push({ c: cone(W[i], add(W[i], mul(F[i].d, .05)), rr * .93, rr * .93, fy, nn), g, k: kk2, m: 12 });   // a finger's two bones already round the joint; the bar below is its fullness
        const cb = add(add(W[i], mul(nn, rr * (.3 + .1 * bend))), mul(F[i - 1].d, -rr * .12)); if (!thumb) FL.push({ c: cone(add(cb, mul(sJ, -rr * .4)), add(cb, mul(sJ, rr * .4)), rr * .6, rr * .6), g, k: kk2 * .8, m: 8 });
        if (!thumb && bend > .15) FL.push({ c: cone(add(W[i], mul(nn, rr * (.62 + .14 * bend))), add(W[i], mul(nn, rr * (.62 + .14 * bend) + .01)), rr * .34, rr * .34), g, k: .9, m: 6 }); }
      fingers.push({ W, F, rad, thumb }); return W; };
    const kn = [];
    for (let i = 0; i < 4; i++) { const f = HB.f[i], { K, d0, n0 } = fingerBase(i, pose); kn.push(K); digit(K, d0, n0, f.L, pose.f[i], f.r, i, false, pose.lat && pose.lat[i]); }
    /* the back of the hand: the four palm bones fanning from the wrist to the knuckles, flat and broad, with the knuckle heads and the
       tendons that run over them; the palm's fullness underneath (and the pad under the little finger); the wrist and the forearm */
    const rs = [rf * 1.05, rf * 1.1, rf, rf * .9], back = (c, kk) => FL.push({ c, g: 10, k: kk, m: kk / Math.min(1, c.fy) + 2 });
    kn.forEach((K, i) => { const Wp = [lerp(K[0], xc, .42), wy, K[2] - .55 * R]; back(cone([K[0], K[1] - 2, K[2] + .1 * R], Wp, rs[i] * 1.12, rs[i] * .95, .55), 9);
      back(cone([K[0], K[1] - 1.5, K[2] + .18 * R], [K[0], K[1] - 1.4, K[2] + .18 * R], rs[i] * .62, rs[i] * .62), 3.2);
      back(cone([K[0], K[1] - 8, K[2] + .55 * R], [lerp(K[0], xc, .5), wy + 12, K[2] + .25 * R], .16 * R, .22 * R), 2.6); });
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
    const nv = P.length / 3, nail = new Float32Array(nv * 2), cre = new Float32Array(nv), ao = new Float32Array(nv), fade = new Float32Array(nv), e = .3, grad = (x, y, z, d0) => { const gx = sdf(x + e, y, z) - d0, gy = sdf(x, y + e, z) - d0, gz = sdf(x, y, z + e) - d0, l = Math.hypot(gx, gy, gz) || 1; return [gx / l, gy / l, gz / l]; };
    const ss = sstep;
    for (let v = 0; v < nv; v++) { let x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; const d0 = sdf(x, y, z), g = grad(x, y, z, d0); x -= g[0] * d0; y -= g[1] * d0; z -= g[2] * d0;
      let o = 0; for (const s of [2.2, 7]) o += Math.max(0, s - sdf(x + g[0] * s, y + g[1] * s, z + g[2] * s)) / s; ao[v] = clamp(1 - o * .63, .3, 1);   // V2: two probes, not three (the build stays as fast with the bonier joints)
      let nl = 0, fe = 0, cr = 0, bump = 0;
      for (const f of fingers) { if (x < f.lo[0] || x > f.hi[0] || y < f.lo[1] || y > f.hi[1] || z < f.lo[2] || z > f.hi[2]) continue; const { D, u, L, rt, sd, up } = f;
        const w = [x - D[0], y - D[1], z - D[2]], t = dot(w, u) / L, lat = dot(w, sd) / rt, ver = dot(w, up) / rt;
        if (t > .2 && t < 1.4 && Math.abs(lat) < 1.4 && ver > 0) { const tc = (f.thumb ? .36 : .44) + .1 * lat * lat, m = ss(tc - .02, tc + .04, t) * (1 - ss(.74, .84, Math.abs(lat))) * ss(.2, .45, ver); nl = Math.max(nl, m); fe = Math.max(fe, m * ss(.97, 1.04, t + (1 - ver) * .12));
          const fold = Math.exp(-(((t - tc + .01) / .022) ** 2)) * (1 - ss(.72, .86, Math.abs(lat))) * ss(.2, .5, ver) + Math.exp(-(((Math.abs(lat) - .8) / .07) ** 2)) * ss(tc - .02, tc + .05, t) * ss(.15, .4, ver) * (1 - ss(.95, 1.05, t)); bump = Math.max(bump, m * .16) - .14 * fold; cr += 1.1 * fold; }
        /* creases over the two finger joints, on the back of the finger */
        for (let jn = 1; jn <= 2; jn++) { const J = f.W[jn], ax = nrm(sub(f.W[jn + 1], f.W[jn - 1])), nJ = nrm(add(f.F[jn - 1].n, f.F[jn].n)), sJ = nrm(crs(ax, nJ)), wq = [x - J[0], y - J[1], z - J[2]], q = dot(wq, ax), dy = dot(wq, nJ), dx = Math.abs(dot(wq, sJ));
          if (Math.abs(q) < 3.5 && dy > 0 && dx < f.rad[jn] * 1.2) { const s0 = ss(.15, .7, dy / f.rad[jn]) * (1 - ss(.55, .95, dx / f.rad[jn])); for (const off of [-1.7, -.85, 0, .8, 1.6]) cr += s0 * Math.exp(-(((q - off * k) / (.4 * k)) ** 2)) * (off === 0 ? .5 : .26); } } }   // B4: softer joint creases
      x += g[0] * (bump - cr * .035); y += g[1] * (bump - cr * .035); z += g[2] * (bump - cr * .035);
      P[v * 3] = x * .1; P[v * 3 + 1] = y * .1; P[v * 3 + 2] = z * .1; nail[v * 2] = nl; nail[v * 2 + 1] = fe; cre[v] = Math.min(1, cr); fade[v] = ss(wy - arm[1], wy - arm[0], y); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('aNail', new THREE.Float32BufferAttribute(nail, 2)); geo.setAttribute('aCr', new THREE.Float32BufferAttribute(cre, 1)); geo.setAttribute('aAO', new THREE.Float32BufferAttribute(ao, 1)); geo.setAttribute('aFade', new THREE.Float32BufferAttribute(fade, 1));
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
    sh.vertexShader = 'attribute vec2 aNail; attribute float aCr; attribute float aAO; attribute float aFade; varying vec2 vNail; varying float vCr; varying float vAO; varying float vFade; varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvNail = aNail; vCr = aCr; vAO = aAO; vFade = aFade; vWp = (modelMatrix * vec4(position, 1.)).xyz * 10.;');
    sh.fragmentShader = 'uniform vec3 uNail; uniform vec3 uEdge; varying vec2 vNail; varying float vCr; varying float vAO; varying float vFade; varying vec3 vWp;\nfloat hsh(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }\nfloat vno(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(hsh(i), hsh(i + vec3(1,0,0)), f.x), mix(hsh(i + vec3(0,1,0)), hsh(i + vec3(1,1,0)), f.x), f.y), mix(mix(hsh(i + vec3(0,0,1)), hsh(i + vec3(1,0,1)), f.x), mix(hsh(i + vec3(0,1,1)), hsh(i + vec3(1,1,1)), f.x), f.y), f.z); }\n' + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat mott = vno(vWp * .55) * .6 + vno(vWp * 1.7) * .4; diffuseColor.rgb *= .95 + .1 * mott; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.97, .86, .84), smoothstep(.45, .8, mott) * .35); diffuseColor.rgb *= 1. - .3 * vCr; diffuseColor.rgb = mix(diffuseColor.rgb, mix(uNail, uEdge, vNail.y), vNail.x); diffuseColor.a *= vFade; if (diffuseColor.a < .004) discard;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + .08 * (vno(vWp * 3.1) - .5), .2, vNail.x);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ float e = .35; vec3 q = vWp * 2.6; vec3 gq = vec3(vno(q + vec3(e,0,0)) - vno(q - vec3(e,0,0)), vno(q + vec3(0,e,0)) - vno(q - vec3(0,e,0)), vno(q + vec3(0,0,e)) - vno(q - vec3(0,0,e))); normal = normalize(normal - (viewMatrix * vec4(gq, 0.)).xyz * .045 * (1. - vNail.x)); }')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float nv = clamp(dot(normal, normalize(vViewPosition)), 0., 1.); vec3 warm = diffuseColor.rgb * vec3(1., .38, .26); reflectedLight.indirectDiffuse *= vAO; reflectedLight.directDiffuse *= mix(1., vAO, .55); reflectedLight.indirectSpecular *= vAO;\n  reflectedLight.indirectDiffuse += warm * (.16 * vAO + .3 * pow(1. - nv, 2.5)) * (1. - vNail.x * .6); reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, reflectedLight.directDiffuse * vec3(1.04, .95, .92), .5); }'); };
  HAND_MAT.customProgramCacheKey = () => 'skin3';

  /* ═══ cloth geometry (tubes, flap, round bodies): smooth normals, UVs in cm, faces sorted into face / sides-and-base ═══ */
  function clothGeo(p) { const g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.Float32BufferAttribute(p.P, 3)); if (p.cm) g0.setAttribute('uv', new THREE.Float32BufferAttribute(p.G, 2)); g0.setIndex(p.I); g0.computeVertexNormals();
    const n = g0.toNonIndexed(); g0.dispose(); const pos = n.attributes.position.array, nor = n.attributes.normal.array, uv0 = p.cm ? n.attributes.uv.array : null, T = pos.length / 9, bins = [[], []], front = [];
    for (let t = 0; t < T; t++) { const o = t * 9, ax = pos[o + 3] - pos[o], ay = pos[o + 4] - pos[o + 1], az = pos[o + 5] - pos[o + 2], bx = pos[o + 6] - pos[o], by = pos[o + 7] - pos[o + 1], bz = pos[o + 8] - pos[o + 2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const L = Math.hypot(nx, ny, nz); if (L < 1e-9) continue; nx /= L; ny /= L; nz /= L;
      if ((nor[o] * nx + nor[o + 1] * ny + nor[o + 2] * nz) < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const X = Math.abs(nx), Y = Math.abs(ny), Z = Math.abs(nz), side = !p.cm && !(Z >= X && Z >= Y) && (X >= Y || ny < 0) ? 1 : 0; bins[side].push(t); if (nz > .35) front.push({ t, a: L / 2, nz });
      n.userData['k' + t] = Z >= X && Z >= Y ? 0 : X >= Y ? 1 : 2; }
    const order = bins[0].concat(bins[1]), P = new Float32Array(order.length * 9), Nn = new Float32Array(order.length * 9), U = new Float32Array(order.length * 6), remap = new Map();
    order.forEach((t, i) => { remap.set(t, i); for (let k = 0; k < 9; k++) { P[i * 9 + k] = pos[t * 9 + k]; Nn[i * 9 + k] = nor[t * 9 + k]; } const kd = n.userData['k' + t];
      for (let v = 0; v < 3; v++) { const x = pos[t * 9 + v * 3], y = pos[t * 9 + v * 3 + 1], z = pos[t * 9 + v * 3 + 2]; if (uv0) { U[i * 6 + v * 2] = uv0[t * 6 + v * 2]; U[i * 6 + v * 2 + 1] = uv0[t * 6 + v * 2 + 1]; } else { U[i * 6 + v * 2] = kd === 1 ? z : x; U[i * 6 + v * 2 + 1] = kd === 2 ? z : y; } } });
    n.dispose(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    g.addGroup(0, bins[0].length * 3, 0); g.addGroup(bins[0].length * 3, bins[1].length * 3, 1); g.userData.front = front.map(f => ({ i: remap.get(f.t), a: f.a, nz: f.nz })); return g; }
  const plainGeo = p => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.P, 3)); g.setIndex(p.I); g.computeVertexNormals(); return g; };
  /* V2: initials are EMBROIDERED, not printed. Each letter is padded (a raised, domed underlay), covered in close satin
     stitches laid on a steep slant with a fine split-stitch edge, and catches the light thread by thread. The colour and the
     raise are two pictures: `map` carries the thread, `bump` carries the padding and each stitch's ridge. */
  function initialsTex(text, colour, mono) {
    const W = 1024, H = 512, font = `italic 600 ${mono ? 236 : 300}px "Playfair Display", Georgia, "Times New Roman", serif`, ring = g => { g.beginPath(); g.ellipse(W / 2, H / 2, 472, 216, 0, 0, TAU); g.stroke(); g.lineWidth = 4; g.beginPath(); g.ellipse(W / 2, H / 2, 444, 192, 0, 0, TAU); g.stroke(); };
    const glyphs = (g, fill) => { g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font; g.fillStyle = fill; g.fillText(text, W / 2, H / 2 + 8); if (mono) { g.strokeStyle = fill; g.lineWidth = 10; ring(g); } };
    const satin = (g, a, b, pitch) => { let i = 0; for (let x = -320; x < W + 40; x += pitch) { const j = Math.sin(i * 12.9898) * .5; g.strokeStyle = (i++ & 1) ? a : b; g.lineWidth = pitch * .62; g.beginPath(); g.moveTo(x + j, H); g.lineTo(x + j + 260, 0); g.stroke(); } };
    const map = canvasTex(W, H, g => { glyphs(g, colour); g.globalCompositeOperation = 'source-atop'; satin(g, 'rgba(255,255,255,.34)', 'rgba(0,0,0,.16)', 5);
      g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.28)'; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeText(text, W / 2, H / 2 + 8);   // the split-stitch edge that outlines each letter
      g.globalCompositeOperation = 'destination-over'; g.fillStyle = 'rgba(0,0,0,.32)'; g.fillText(text, W / 2 + 5, H / 2 + 15); }, { colorSpace: THREE.SRGBColorSpace, anisotropy: 4 });
    const bump = canvasTex(W, H, g => { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); glyphs(g, '#e6e6e6'); g.globalCompositeOperation = 'source-atop'; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const [lw, c] of [[16, '#8a8a8a'], [9, '#a8a8a8'], [4, '#c8c8c8']]) { g.lineWidth = lw; g.strokeStyle = c; g.strokeText(text, W / 2, H / 2 + 8); }   // the padding: low at each letter's edge, high along its middle (no blur: cheap on a phone)
      satin(g, 'rgba(255,255,255,.45)', 'rgba(0,0,0,.3)', 5); }, { anisotropy: 4 });
    map.userData.bump = bump; return map; }
  /* The shop's label sewn inside: a woven ivory tag with a stitched edge. The shop's own logo is drawn on it once the page
     hands it in (`setLabelLogo`, a picture loaded CORS-safe); with none, or one that fails, the placeholder stays. */
  const paintLabel = (g, w, h, logo) => { g.setLineDash([]); g.clearRect(0, 0, w, h); g.fillStyle = '#fbf8f1'; g.fillRect(0, 0, w, h); g.strokeStyle = '#b89a62'; g.lineWidth = 3; g.setLineDash([8, 6]); g.strokeRect(8, 8, w - 16, h - 16); g.setLineDash([]);
    const lw = logo && (logo.naturalWidth || logo.width), lh = logo && (logo.naturalHeight || logo.height);
    if (lw && lh) { const k = Math.min((w - 44) / lw, (h - 36) / lh), dw = lw * k, dh = lh * k; g.drawImage(logo, (w - dw) / 2, (h - dh) / 2, dw, dh); return; }
    g.fillStyle = '#6e6a62'; g.font = '600 26px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SHOP LOGO', w / 2, h / 2); };
  const labelTex = canvasTex(256, 128, (g, w, h) => paintLabel(g, w, h, null), { colorSpace: THREE.SRGBColorSpace, anisotropy: 4 });
  /* ═══ B1 geometry: sewn panels, not blobs ═══
     A flat bag is built the way it is sewn: a front panel and a back panel (pillowed by the structure), turned over a small
     radius to a seam, and a gusset strip between the seams around the sides and base. The top is a real mouth: open under a
     flap, or pinched shut by a zipper or a kiss-lock frame, and it parts when opened. UVs are in cm on every panel
     (flat on the faces, unrolled over the turned edge, arc length on the gusset), so no weave stretches at a corner. */
  function roundPoly(V, R, per = 8) { const out = [], n = V.length;
    for (let i = 0; i < n; i++) { const c = V[i], p = V[(i + n - 1) % n], q = V[(i + 1) % n], r = R[i] || 0; if (r <= 0) { out.push(c); continue; }
      let d1 = [p[0] - c[0], p[1] - c[1]], d2 = [q[0] - c[0], q[1] - c[1]]; const l1 = Math.hypot(...d1), l2 = Math.hypot(...d2); d1 = [d1[0] / l1, d1[1] / l1]; d2 = [d2[0] / l2, d2[1] / l2];
      const ang = Math.acos(clamp(d1[0] * d2[0] + d1[1] * d2[1], -1, 1)), t = Math.min(r / Math.tan(ang / 2), l1 * .49, l2 * .49), rr = t * Math.tan(ang / 2), bl = Math.hypot(d1[0] + d2[0], d1[1] + d2[1]), cc = [c[0] + (d1[0] + d2[0]) / bl * rr / Math.sin(ang / 2), c[1] + (d1[1] + d2[1]) / bl * rr / Math.sin(ang / 2)];
      const a = [c[0] + d1[0] * t, c[1] + d1[1] * t], b = [c[0] + d2[0] * t, c[1] + d2[1] * t]; let a0 = Math.atan2(a[1] - cc[1], a[0] - cc[0]), a1 = Math.atan2(b[1] - cc[1], b[0] - cc[0]); while (a1 - a0 > PI) a1 -= TAU; while (a1 - a0 < -PI) a1 += TAU;
      for (let k = 0; k <= per; k++) { const an = lerp(a0, a1, k / per); out.push([cc[0] + rr * Math.cos(an), cc[1] + rr * Math.sin(an)]); } }
    return out; }
  function resampleClosed(poly, N) {   // N points, evenly spaced along the outline, starting at the bottom centre, anticlockwise
    const n = poly.length, cum = [0]; for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n], c = poly[(i + 2) % n]; let t = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]); while (t > PI) t -= TAU; while (t < -PI) t += TAU; cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]) + 2.6 * Math.abs(t)); } const L = cum[n];   // more points where it turns, so a corner stays round
    const at = s => { s = ((s % L) + L) % L; let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; } const a = poly[lo], b = poly[(lo + 1) % n], f = (s - cum[lo]) / Math.max(1e-9, cum[lo + 1] - cum[lo]); return [lerp(a[0], b[0], f), lerp(a[1], b[1], f)]; };
    let ymin = 1e9; for (const p of poly) ymin = Math.min(ymin, p[1]); let s0 = 0, best = 1e9; for (let k = 0; k < 4000; k++) { const s = k / 4000 * L, p = at(s); if (p[1] < ymin + .6 && Math.abs(p[0]) < best) { best = Math.abs(p[0]); s0 = s; } }
    const out = []; for (let i = 0; i < N; i++) out.push(at(s0 + i / N * L)); out.s = [0]; for (let i = 1; i <= N; i++) out.s.push(out.s[i - 1] + Math.hypot(out[i % N][0] - out[i - 1][0], out[i % N][1] - out[i - 1][1])); out.L = out.s[N]; return out; }
  const hsh = (x, y, z) => Math.round(x * 300) + ',' + Math.round(y * 300) + ',' + Math.round(z * 300);
  function smoothNormals(P, I) { const acc = new Map(), N = new Float32Array(P.length);
    for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const q of [a, b, c]) { const k = hsh(P[q], P[q + 1], P[q + 2]); let m = acc.get(k); if (!m) acc.set(k, m = [0, 0, 0]); m[0] += nx; m[1] += ny; m[2] += nz; } }
    for (let q = 0; q < P.length; q += 3) { const m = acc.get(hsh(P[q], P[q + 1], P[q + 2])) || [0, 0, 1], l = Math.hypot(m[0], m[1], m[2]) || 1; N[q] = m[0] / l; N[q + 1] = m[1] / l; N[q + 2] = m[2] / l; } return N; }
  /* rows of W points each → one mesh. A row marked brk starts a new panel (no faces to the row before it) and carries out(i), the way out of the bag there. */
  function shellGeo(rows, W, skip) { const nR = rows.length, P = new Float32Array(nR * W * 3), U = new Float32Array(nR * W * 2), Cc = new Float32Array(nR * W * 3), I = [[], []]; let flip = false;
    rows.forEach((r, j) => { for (let i = 0; i < W; i++) { const o = j * W + i, p = r.p[i]; P[o * 3] = p[0]; P[o * 3 + 1] = p[1]; P[o * 3 + 2] = p[2]; U[o * 2] = r.uv[i][0]; U[o * 2 + 1] = r.uv[i][1]; Cc[o * 3] = Cc[o * 3 + 1] = Cc[o * 3 + 2] = r.c[i]; } });
    for (let j = 0; j < nR - 1; j++) { const A = rows[j], B = rows[j + 1]; if (B.brk) continue;
      if (A.out) { const i0 = W >> 3, a = A.p[i0], c = B.p[i0], d = B.p[i0 + 1], ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2], o = A.out(i0); flip = (uy * vz - uz * vy) * o[0] + (uz * vx - ux * vz) * o[1] + (ux * vy - uy * vx) * o[2] < 0; }
      for (let i = 0; i < W - 1; i++) { if (B.gus && skip && skip(i)) continue; const a = j * W + i, b = a + 1, c = a + W, d = c + 1; if (flip) I[B.g].push(a, b, c, b, d, c); else I[B.g].push(a, c, b, b, c, d); } }
    const idx = I[0].concat(I[1]), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(smoothNormals(P, idx), 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('color', new THREE.BufferAttribute(Cc, 3)); g.setIndex(idx);
    g.addGroup(0, I[0].length, 0); g.addGroup(I[0].length, I[1].length, 1); return g; }
  /* a thin layer lying on the cloth (lace, embroidery): the cloth's own front faces, lifted a hair, with their own picture */
  function overlayFrom(src, uvOf, keep, lift = .04) { const pos = src.attributes.position.array, nor = src.attributes.normal.array, idx = src.index ? src.index.array : null, nT = (idx ? idx.length : pos.length / 3) / 3, P = [], N = [], U = [];
    for (let t = 0; t < nT; t++) { const v = [0, 1, 2].map(k => idx ? idx[t * 3 + k] : t * 3 + k); if (nor[v[0] * 3 + 2] + nor[v[1] * 3 + 2] + nor[v[2] * 3 + 2] < .75) continue; if (keep && !v.some(q => keep(pos[q * 3], pos[q * 3 + 1]))) continue;
      for (const q of v) { const x = pos[q * 3], y = pos[q * 3 + 1], z = pos[q * 3 + 2], nx = nor[q * 3], ny = nor[q * 3 + 1], nz = nor[q * 3 + 2]; P.push(x + nx * lift, y + ny * lift, z + nz * lift); N.push(nx, ny, nz); const uv = uvOf(x, y); U.push(uv[0], uv[1]); } }
    if (!P.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return g; }
  const curveLen = ctrl => new THREE.CatmullRomCurve3(ctrl.map(V3), false, 'centripetal').getLength();
  function fitLen(mk, L, lo, hi) { for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (curveLen(mk(m)) < L) lo = m; else hi = m; } return mk((lo + hi) / 2); }   // the path whose drawn length is L (mk grows with its number)

  /* ═══ hardware masters: each piece is modelled once, in cm, and only placed and turned on the bag ═══ */
  const lathe = (pts, seg = 28) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg);
  const stad = (L, r) => { const s = new THREE.Shape(); s.moveTo(-L, -r); s.lineTo(L, -r); s.absarc(L, 0, r, -PI / 2, PI / 2, false); s.lineTo(-L, r); s.absarc(-L, 0, r, PI / 2, PI * 1.5, false); return s; };
  const extr = (shape, depth, bev) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 20 });
  const HW = (() => { const ell = new THREE.Shape(); ell.absellipse(0, 0, 1.2, .82, 0, TAU, false); ell.holes.push(stad(.6, .2)); const tab = stad(.5, .2); { const h = new THREE.Path(); h.absarc(-.48, 0, .09, 0, TAU, true); tab.holes.push(h); }
    const rr = new THREE.Shape(); { const w = 1.15, h = .34, r = .14; rr.moveTo(-w + r, -h); rr.lineTo(w - r, -h); rr.absarc(w - r, -h + r, r, -PI / 2, 0, false); rr.lineTo(w, h - r); rr.absarc(w - r, h - r, r, 0, PI / 2, false); rr.lineTo(-w + r, h); rr.absarc(-w + r, h - r, r, PI / 2, PI, false); rr.lineTo(-w, -h + r); rr.absarc(-w + r, -h + r, r, PI, PI * 1.5, false); }
    return {
      ball: new THREE.SphereGeometry(.47, 24, 16),                                                               // a kiss-lock ball
      stem: lathe([[0, 0], [.26, 0], [.28, .06], [.2, .12], [.15, .3], [.19, .42], [0, .42]], 20),                 // …and its collar
      rivet: lathe([[0, 0], [.3, 0], [.3, .06], [.24, .13], [.12, .17], [0, .18]], 20),                            // hinge pin head
      snapF: lathe([[.17, 0], [.17, .09], [.3, .13], [.5, .13], [.6, .08], [.62, 0]], 28),                         // magnetic snap, the socket
      snapM: lathe([[0, .2], [.14, .2], [.19, .1], [.48, .1], [.6, .06], [.62, 0], [0, 0]].reverse(), 28),         // …and the stud
      plate: extr(ell, .07, .035), bar: extr(stad(.5, .19), .12, .05), post: new THREE.CylinderGeometry(.13, .13, .5, 14).rotateX(PI / 2), base: lathe([[0, 0], [.75, 0], [.78, .05], [.7, .1], [0, .1]], 28).rotateX(PI / 2),   // turn-lock: eyelet plate, bar, post, base
      tooth: new THREE.BoxGeometry(.13, .1, .26),                                                                 // one zipper tooth
      slider: extr(stad(.16, .2), .2, .04), tab: extr(tab, .045, .02), bail: new THREE.TorusGeometry(.15, .04, 6, 16), stop: new THREE.BoxGeometry(.22, .14, .5),
      dring: new THREE.TorusGeometry(.55, .085, 8, 28), grommet: new THREE.TorusGeometry(.36, .1, 8, 22),
      block: extr(rr, .34, .06), button: lathe([[0, 0], [.42, 0], [.44, .1], [.36, .26], [.2, .36], [0, .39]], 24),   // the box clasp: a bar and a push button
      aglet: lathe([[0, 0], [.2, .04], [.26, .5], [.22, 1.1], [.12, 1.3], [0, 1.32]], 16) }; })();
  const mAt = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
  function bakeInto(acc, geo, m) { const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(), nm = m ? new THREE.Matrix3().getNormalMatrix(m) : null;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (m) v.applyMatrix4(m); acc.P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i); if (m) v.applyMatrix3(nm).normalize(); acc.N.push(v.x, v.y, v.z); } if (g !== geo) g.dispose(); }
  const bakedGeo = acc => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(acc.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(acc.N, 3)); return g; };
  const BEAD_GEO = { pearls: new THREE.SphereGeometry(.22, 14, 10), beads: new THREE.SphereGeometry(.12, 8, 6), crystals: lathe([[0, 0], [.25, 0], [.25, .05], [.14, .15], [0, .15]], 8), sequins: lathe([[0, .05], [.1, .045], [.29, 0]], 14) };
  const CHAIN_GEO = new THREE.TorusGeometry(.36, .085, 6, 16).scale(1.45, 1, 1), CHAIN_PITCH = .8;
  const JEWEL = new THREE.SphereGeometry(.36, 20, 10, 0, TAU, 0, PI / 2).scale(1, .6, 1);
  const TASSEL_HEAD = lathe([[0, .9], [.2, .86], [.3, .7], [.33, .45], [.3, .2], [.36, .08], [.38, 0], [0, 0]].reverse(), 18), TASSEL_STRAND = new THREE.CylinderGeometry(.045, .035, 1, 5, 1);
  const STITCH_GEO = new THREE.CylinderGeometry(.036, .036, .24, 5, 1).rotateZ(PI / 2);
  /* B4: a satin rose, built the way a fabric rose sits. The cupped heart: every petal is a patch of its own shell (scaled copies of one bowl
     about one centre, a little larger petal by petal round the spiral), so no two petals can cross or flicker through each other; the
     innermost wrap tight into a closed spiral. Round it, the open petals: each leaves the bag a little further out and a little flatter
     than the one inside it, so they nest too. Every petal's tip and sides roll back over a small radius (the turned-back rim of a satin
     petal). Each vertex carries a baked shade: deep in the rose, under the petals outside it, the satin goes darker. One sheet per petal,
     drawn from both sides, so there is no back face to fight with the front. */
  function roseGeo(R, rot, at, zOf, nc = 13, no = 7) { const P = [], I = [], U = [], C = [], NU = 33, NV = 25, a = 1, b = .86, zc = R * .42, GA = 2.39996;
    const hz = (i, m) => (Math.sin(i * 12.9898 + rot * 78.233 + m * 3.7) * 43758.5453 % 1 + 1) % 1 - .5,   // a fixed scatter per petal, so no two match
      shell = q => R * (.12 + .53 * Math.pow(q, 1.05)), psE = q => lerp(3.05, 1.62, Math.pow(q, .55)), rimZ = q => zc - b * shell(q) * Math.cos(psE(q)), pts = [];
    for (let k = 0; k < nc; k++) { const q = k / (nc - 1), rho = shell(q), ps = Math.max(.22, Math.acos(clamp((zc - .015 * R) / (b * rho), -1, 1))), pe = psE(q);   // the cupped heart
      pts.push({ az0: rot + k * GA, dA: lerp(.85, .5, Math.pow(q, .7)) * PI * (1 + .12 * hz(k, 1)), tipR: lerp(.02, .4, Math.sqrt(q)), t0: lerp(.86, .72, q), curl: lerp(.12, 1.05, Math.pow(q, 1.3)) * (1 + .4 * hz(k, 2)), side: lerp(.1, 1.1, q), wav: R * .01 * q, k, cupK: true, ps,
        zCov: k < nc - 1 ? rimZ(Math.min(1, (k + 1.6) / (nc - 1))) : .3 * R, prof: (s, tf) => { const ps2 = ps + (pe - ps) * tf, sp = Math.sin(ps2), cp = Math.cos(ps2), ml = Math.hypot(a * cp, b * sp);
          return [a * rho * sp, zc - b * rho * cp, a * cp / ml, b * sp / ml, rho * ml * (pe - ps), ps2]; } }); }
    for (let j = 0; j < no; j++) { const q = j / (no - 1), ra = R * lerp(.47, .62, q), th0 = lerp(.62, .2, q) + .025 * hz(j, 3), kap = lerp(.42, .3, q), Lo = R * lerp(.56, .7, q) * (1 + .22 * hz(j, 4));   // the open petals round it
      pts.push({ az0: rot + .7 + j * GA + .3 * hz(j, 5), dA: lerp(.34, .3, q) * PI * (1 + .2 * hz(j, 6)), tipR: .4, t0: lerp(.74, .68, q) + .06 * hz(j, 7), curl: lerp(1.5, 2, q) * (1 + .5 * hz(j, 8)), side: lerp(1.3, 1.7, q), s0: .5, wav: R * .014, k: nc + j, open: true, ra, Lo, cup: R * .05,
        prof: (s, tf) => { const l = Lo * tf, th = th0 + kap * tf; return [ra + Lo / kap * (Math.sin(th) - Math.sin(th0)), .04 * R + Lo / kap * (Math.cos(th0) - Math.cos(th)), Math.cos(th), Math.sin(th), Lo]; } }); }
    for (const pp of pts) { const o = P.length / 3, { az0, dA, tipR, t0, curl, side, wav, k } = pp;
      /* V2: a petal's top is ROUND (its width falls away over the last third, so no corner is left to roll into a shard), the tip
         rolls back less toward the sides, and the side roll eases off toward the tip: the two rolls never stack at a corner */
      const pt = (s, t) => { const tf = t * (1 - tipR * s * s - .04 * Math.exp(-((s / .16) ** 2)) * sstep(.6, 1, t)), wp = (.45 + .55 * sstep(0, .55, t)) * Math.sqrt(1 - .78 * sstep(.5, 1, t) ** 2), az = az0 + s * dA * wp, [r, z, mr, mz, L0, psi] = pp.prof(s, tf),
          ca = Math.cos(az), sa = Math.sin(az), n = [mz * ca, mz * sa, -mr], m = [mr * ca, mr * sa, mz], e = [-sa, ca, 0], L = L0 * (1 - tipR * s * s);
        const u = Math.max(0, t - t0) * L, rr = (1 - t0) * L / Math.max(.05, curl) * (1 + 1.4 * s * s), th = u / rr,   // the tip rolls back over radius rr (wider toward the sides)
          W = Math.max(.01, r * dA * wp), s0 = pp.s0 || .6, w = Math.max(0, Math.abs(s) - s0) * W, sAng = side * sstep(.15, .9, t) * (1 - .6 * sstep(.62, 1, t)), r2 = (1 - s0) * W / Math.max(.05, sAng), th2 = w / r2, sg = Math.sign(s);
        const dm = rr * Math.sin(th) - u, dn = rr * (1 - Math.cos(th)) + r2 * (1 - Math.cos(th2)) + wav * Math.sin(3.1 * s + k * 1.7) * t - (pp.cup || 0) * s * s * sstep(.1, .6, t), de = sg * (r2 * Math.sin(th2) - w);
        const x = r * ca, y = r * sa, X = x + m[0] * dm + n[0] * dn + e[0] * de, Y = y + m[1] * dm + n[1] * dn + e[1] * de, Z = z + m[2] * dm + n[2] * dn;
        const ex = pp.open ? sstep(pp.ra + .05 * R, pp.ra + .4 * R, r) : sstep(pp.zCov - .3 * R, pp.zCov + .04 * R, z) * lerp(.3, 1, sstep(.35, 1.35, psi)), ao = (.4 + .6 * ex) * (.72 + .28 * sstep(0, .2 * R, Z));   // shade: under the petals outside it, at the face
        return [[at[0] + X, at[1] + Y, at[2] + Z + zOf(at[0] + X, at[1] + Y)], [t * L, s * W], ao]; };
      for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const [p, uv, ao] = pt(-1 + 2 * i / (NU - 1), j / (NV - 1)); P.push(...p); U.push(...uv); C.push(ao, ao, ao); }
      for (let j = 0; j < NV - 1; j++) for (let i = 0; i < NU - 1; i++) { const A = o + j * NU + i, B = A + 1, Cc = A + NU, Dd = Cc + 1; I.push(A, B, Cc, B, Dd, Cc); } }
    { const o = P.length / 3; for (let j = 0; j < 6; j++) for (let i = 0; i < 32; i++) { const rr = R * (.03 + .69 * j / 5), az = i / 32 * TAU, x = rr * Math.cos(az), y = rr * Math.sin(az), z = R * (.025 + .01 * (1 - j / 5));   // under it all, a shaded base, so the bag never shows through the heart
        P.push(at[0] + x, at[1] + y, at[2] + z + zOf(at[0] + x, at[1] + y)); U.push(x, y); C.push(.3, .3, .3); }
      for (let j = 0; j < 5; j++) for (let i = 0; i < 32; i++) { const A = o + j * 32 + i, B = o + j * 32 + (i + 1) % 32, Cc = A + 32, Dd = B + 32; I.push(A, B, Cc, B, Dd, Cc); } }
    return { P, I, U, C }; }
  /* B4: a satin leaf tucked under a rose: pointed, folded down its vein, arched, its tip dipping to the bag.
     V2: it has veins (the midrib pressed in, side veins running out and up to the edge, each a shallow groove that holds a
     little shade) and its edge curls gently, a little differently on each leaf, with a fine wave like a cut satin edge. */
  function leafGeo(L, Wd, ang, at, zOf, z0, k = 0) { const P = [], I = [], U = [], C = [], NU = 23, NV = 29, ca = Math.cos(ang), sa = Math.sin(ang), cu = .2 + .12 * Math.sin(k * 2.3 + 1);
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const s = -1 + 2 * i / (NU - 1), t = j / (NV - 1), as = Math.abs(s), hw = Wd * Math.max(.04, Math.pow(Math.sin(PI * Math.pow(t * .985 + .01, .75)), .8)) * (1 - .05 * Math.pow(Math.abs(Math.sin(t * PI * 8 + k)), 3) * sstep(.12, .3, t) * sstep(.75, 1, as)), x = L * t, y = s * hw;
        const vq = t * 5.2 - as * 1.25 + .15 * k, vein = Math.exp(-(((vq - Math.round(vq)) / .07) ** 2)) * sstep(.08, .25, as) * (1 - sstep(.82, .98, as)) * sstep(.08, .2, t) * (1 - sstep(.9, 1, t)), rib = Math.exp(-((s / .07) ** 2)) * (1 - sstep(.85, 1, t));
        const z = z0 + L * (.09 * Math.sin(PI * t * .85) - .025 * t * t) + .28 * hw * as * (1 - .4 * s * s) + L * .012 * Math.sin(5 * t + s) - hw * (.05 * rib + .035 * vein) + cu * hw * sstep(.62, 1, as) ** 2 * (.65 + .35 * Math.sin(t * 9 + k * 1.7)) * sstep(.05, .3, t),
          X = at[0] + x * ca - y * sa, Y = at[1] + x * sa + y * ca, ao = (.62 + .38 * sstep(.15, .55, t)) * (1 - .2 * vein - .22 * rib);
      P.push(X, Y, at[2] + z + zOf(X, Y)); U.push(x, y); C.push(ao * .93, ao * .95, ao * .9); }
    for (let j = 0; j < NV - 1; j++) for (let i = 0; i < NU - 1; i++) { const A = j * NU + i, B = A + 1, Cc = A + NU, Dd = Cc + 1; I.push(A, B, Cc, B, Dd, Cc); }
    return { P, I, U, C }; }
  /* B4: where the fingers touch, the cloth is in their shade: a baked contact shadow (no light, no pass). Each finger bone is a capsule;
     a point darkens by how close it is to the skin, falling off over a few millimetres. */
  function contactShade(geo, toG, caps, k = .58, sig = .45) { const p = geo.attributes.position, c = geo.attributes.color, v = new THREE.Vector3(), ab = new THREE.Vector3(), ap = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(toG); let lit = 1;
      for (const [A, B, ra, rb] of caps) { ab.subVectors(B, A); ap.subVectors(v, A); const t = clamp(ap.dot(ab) / Math.max(1e-6, ab.lengthSq()), 0, 1), x = Math.max(0, ap.addScaledVector(ab, -t).length() - lerp(ra, rb, t)); if (x < sig * 5) lit *= 1 - k * Math.exp(-x / sig); }
      if (lit < .999) c.setXYZ(i, c.getX(i) * lit, c.getY(i) * lit, c.getZ(i) * lit); }
    c.needsUpdate = true; }
  function flowerMesh(parts, xf) { const P = [], I = [], U = [], C = []; for (const p of parts) { const o = P.length / 3; for (let i = 0; i < p.P.length; i += 3) P.push(...xf(p.P[i], p.P[i + 1], p.P[i + 2])); for (const x of p.I) I.push(x + o); U.push(...p.U); C.push(...p.C); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); g.computeTangents(); return g; }   // smooth tangents, so the satin's narrow sheen runs smooth across the facets
  /* B3: the fabric flowers' cloth: satin (its sheen along each petal), with the light that comes through a thin petal: the rims and the
     undersides glow a little warmer instead of going dark */
  function petalMat(hex) { const m = clothMat('satin', hex, THREE.DoubleSide, 1.06, true), base = m.onBeforeCompile; m.map = null; m.bumpMap = null; m.bumpScale = 0; m.roughness = .36; m.userData.band = [.3, 12];   // V2: a broad, soft band: a narrow one drew thin bright crescents along every rolled rim
    m.onBeforeCompile = function (sh, r) { base.call(this, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    { float pv = clamp( dot( normal, normalize( vViewPosition ) ), 0., 1. ); vec3 kd = normalize( ( viewMatrix * vec4( ${KEY_DIR.x.toFixed(3)}, ${KEY_DIR.y.toFixed(3)}, ${KEY_DIR.z.toFixed(3)}, 0. ) ).xyz );
      float through = max( 0., -dot( normal, kd ) ); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3( 1., .93, .9 ) * ( .08 + .14 * pow( 1. - pv, 2. ) + .22 * through ) * vColor.r;
      float occ = vColor.r * vColor.r; reflectedLight.directSpecular *= occ; reflectedLight.indirectSpecular *= occ; reflectedLight.directDiffuse *= mix( .55, 1., vColor.r ); }`); };
    m.customProgramCacheKey = () => 'petal'; return m; }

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

  /* ═══ one bag ═══
     D: the design (shape, size, materials, closure, strap, details, colour, initials) · o.open 0–1 · o.mode 'stand' | 'hand' · o.beads how many beads it may use.
     Returns the group (base at y = 0, face to +z) and what the stage needs to place it. */
  function buildBag(D, o, bin) {
    seed = 11; const sh = SHAPES[D.shape], [w, h, d] = D.dim, A = w / 2, H = h / 2, C = d / 2, k = sh.hard ? 0 : SOFTK[D.structure], kk = Math.sqrt(k), open = o.open, G = new THREE.Group(), keepG = g => { bin.push(g); return g; };
    const round = D.shape === 'pouch' || D.shape === 'bucket', flapKind = D.flapMat || D.mat, gusKind = D.gusMat || D.mat, flap = hasFlap(D) ? sh.flap : null, isBox = D.shape === 'box';
    const slot = round || isBox || flap ? '' : D.closure === 'kisslock' ? 'kiss' : D.closure === 'zipper' ? 'zip' : 'top';   // how the mouth shuts when there is no flap
    const M = { body: keepG(clothMat(D.mat, D.colour, THREE.FrontSide, 1, true)), gus: keepG(clothMat(gusKind, D.colour, THREE.FrontSide, gusKind === D.mat ? 1 : .96, true)), flapOut: keepG(clothMat(flapKind, D.colour, THREE.FrontSide)), trim: keepG(clothMat(flapKind, D.colour, THREE.DoubleSide, .93)),
      lining: keepG(clothMat('satin', D.lining, THREE.BackSide, 1, false, 'lining')), lin2: keepG(clothMat('satin', D.lining, THREE.DoubleSide, .93, false, 'lining')), metal: keepG(metalMat(D.metal)),
      thread: keepG(new THREE.MeshStandardMaterial({ color: shade(D.colour, new THREE.Color(D.colour).getHSL({}).l > .35 ? .8 : 1.5), roughness: .55 })) };
    const groups = { G }, grp = (key, pivot) => { if (!groups[key]) { const g = new THREE.Group(); if (pivot) g.position.set(...pivot); g.userData.pivot = pivot || [0, 0, 0]; G.add(g); groups[key] = g; } return groups[key]; };
    const metalAcc = {}, stitchAcc = {}, trimAcc = {};
    const off = (key, x, y, z) => { const p = (groups[key] || G).userData.pivot || [0, 0, 0]; return [x - p[0], y - p[1], z - p[2]]; };
    const hw = (geo, x, y, z, rx = 0, ry = 0, rz = 0, s = 1, key = 'G') => { const a = metalAcc[key] || (metalAcc[key] = { P: [], N: [] }), p = off(key, x, y, z); bakeInto(a, geo, mAt(p[0], p[1], p[2], rx, ry, rz, s)); };
    const hwPart = (part, key = 'G') => { const a = metalAcc[key] || (metalAcc[key] = { P: [], N: [] }), g = plainGeo(mxXf(part, (x, y, z) => off(key, x, y, z))); bakeInto(a, g); g.dispose(); };
    const trimPart = (part, key = 'G') => { (trimAcc[key] || (trimAcc[key] = [])).push(mxXf(part, (x, y, z) => off(key, x, y, z))); };
    const cloth = (p, mat, parent = G) => { const g = keepG(clothGeo(p)), m = new THREE.Mesh(g, mat); parent.add(m); return m; };
    /* a row of stitches along a line on the cloth: real thread, one stitch at a time, evenly spaced */
    const stitches = (pts, key = 'G', pitch = .36) => { const a = stitchAcc[key] || (stitchAcc[key] = []), P = pts.filter(Boolean).map(p => V3(off(key, p[0], p[1], p[2]))); let acc = pitch / 2; const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), one = new THREE.Vector3(1, 1, 1);
      for (let i = 1; i < P.length; i++) { const seg = P[i].clone().sub(P[i - 1]), L = seg.length(); if (L < 1e-6) continue; const dir = seg.clone().multiplyScalar(1 / L); while (acc <= L) { q.setFromUnitVectors(X, dir); mt.compose(P[i - 1].clone().addScaledVector(dir, acc), q, one); a.push(mt.clone()); acc += pitch; } acc -= L; } };
    const info = { w, h, d, xl: A, top: h, front: 0, grip: null, hand: [], strapDrawn: 0 }; let apex = null, handleTop = null, handleArc = null, handCaps = null;
    let gathY = null; const zw = (x, y) => 1 + k * (.05 * Math.sin(x * .8 + 1.3) * Math.sin(y * 1.1) + .035 * Math.sin(y * .55 + x * .3)) + (gathY == null ? 0 : .035 * sstep(gathY - 2.2, gathY - .1, y) * (Math.cos(x * 3.6 + .4) ** 2 - .45) * sstep(0, 2.5, A - Math.abs(x)) * (.6 + .4 * Math.sin(x * 1.3)));   // B2: and where it is gathered into a frame it falls in soft folds   // a soft bag is never quite even
    let faceP = null, faceN = null, sideX = () => A, olTop = () => h, frontGeo = null, frontPar = G, frontOff = [0, 0, 0], flapS = null, ddAt = null, beadSurf = null, bodyMesh = null;
    const dz = d / w, R0 = w / 2; let prof = null, cordAt = null, vc = .76;

    if (!round) {
      /* ── the outline of the front panel, and where its mouth is ── */
      const N = 144, hard = k === 0, P0 = { envelope: [.82, .34, 1, .7], box: [1, .5, Math.min(1.7, h * .17), Math.min(1.7, h * .17)], frame: [.42, .3], wristlet: [.62, .26, 1.1, .6], halfmoon: [.72, .34], tophandle: [.94, .55, 1.1, .8], crossbody: [.86, .4, Math.min(2.4, h * .2), .7] }[D.shape];
      const rF = P0[1], rt = P0[3] || .6, yHk = D.shape === 'frame' ? h * .7 : h - clamp(h * .22, 2.2, 3.4); let poly; if (slot === 'kiss') gathY = yHk;
      if (D.shape === 'frame') { const ym = h * .36, yh = yHk, xf0 = A * .8, half = []; for (let i = 0; i <= 16; i++) { const y = ym * i / 16; half.push([A * Math.pow(1 - Math.pow(1 - y / ym, 2.4), 1 / 2.4), y]); } for (let i = 1; i <= 10; i++) { const t = i / 10; half.push([lerp(A, xf0, (1 - Math.cos(PI * t)) / 2 * .9 + .1 * t), lerp(ym, yh, t)]); } for (let i = 1; i <= 16; i++) { const a = i / 16 * PI / 2; half.push([xf0 * Math.pow(Math.cos(a), .72), yh + (h - yh) * Math.pow(Math.sin(a), .72)]); }
        poly = half.concat(half.slice(1, -1).reverse().map(p => [-p[0], p[1]])); }
      else if (D.shape === 'halfmoon') { const hc = h - 1, V = [], R = []; for (let i = 0; i <= 40; i++) { const a = PI + i / 40 * PI; V.push([A * Math.cos(a), hc + hc * Math.sin(a)]); R.push(0); } V.push([A, h], [-A, h]); R.push(.7, .7); poly = roundPoly(V, R); }
      else { const At = D.shape === 'tophandle' ? A * .88 : A; poly = roundPoly([[-A, 0], [A, 0], [At, h], [-At, h]], [P0[2], P0[2], rt, rt]); }
      const OL = resampleClosed(poly, N), per = OL.L, ctr = [0, D.shape === 'frame' ? h * .44 : D.shape === 'halfmoon' ? h * .56 : h * .5], W = N + 1;
      const nx = [], ny = [], RN = [], sA = [], eZ = [], rS = [], mouth = []; let minRN = 1e9;
      const yM = slot === 'kiss' ? yHk : h - (D.shape === 'halfmoon' ? .7 : rt) - .15, tl = clamp(h * .38, 2.5, 6), mE = slot === 'zip' ? .4 : slot === 'kiss' ? .15 : 0;
      const e0 = lerp(C - rF, P0[0] * C, kk) - (hard ? clamp(C * .11, .26, .5) : 0),   /* B3: even a hard panel pillows a little: its middle stands proud of the welted edge */
         tpr = y => slot === 'zip' || slot === 'kiss' ? sstep(yM - tl, yM, y) : 0, eOf = y => lerp(e0, mE, tpr(y)), rOf = y => lerp(rF, .05, tpr(y));   // a zipped or framed mouth pinches the bag shut toward the top
      for (let i = 0; i < N; i++) { const a = OL[(i + N - 1) % N], b = OL[(i + 1) % N], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty); nx.push(ty / l); ny.push(-tx / l); const rn = Math.max(1, (OL[i][0] - ctr[0]) * nx[i] + (OL[i][1] - ctr[1]) * ny[i]); RN.push(rn); minRN = Math.min(minRN, rn); sA.push(OL.s[i]);
        eZ.push(eOf(OL[i][1])); rS.push(rOf(OL[i][1])); mouth.push(isBox ? false : slot === 'kiss' ? OL[i][1] > yHk : OL[i][1] > h - .3); }
      let RS = RN.slice(); for (let pass = 0; pass < 4; pass++) { const q = RS.slice(); for (let i = 0; i < N; i++) { let a = 0; for (let j = -9; j <= 9; j++) a += q[(i + j + N) % N]; RS[i] = a / 19; } }   // the pillow rises by a smoothed distance, so it has no crease on the diagonals
      const Dp = Math.min(...RS) * (hard ? 1 : lerp(.6, .94, kk)), pil = dd => 1 - Math.pow(1 - clamp(dd / Dp, 0, 1), hard ? 1.7 : 2.3);   // B3: a hard panel domes gently across its whole face
      const m0 = mouth.indexOf(true), m1 = mouth.lastIndexOf(true), xm = m0 >= 0 ? Math.abs(OL[m0][0]) : A;
      const TH = open * (slot === 'kiss' ? .62 : slot === 'zip' ? .52 : 0), yHg = slot === 'kiss' ? yHk : h - Math.min(4.5, h * .42);
      const mXf = (x, y, z, sg, zs = 1) => { if (!TH) return [x, y, z]; const a = TH * sg * zs * sstep(yHg - 2, yHg + .6, y) * (slot === 'zip' ? Math.pow(Math.max(0, 1 - (x / xm) ** 2), .7) : 1), c = Math.cos(a), s = Math.sin(a), dy = y - yHg; return [x, yHg + dy * c - z * s, dy * s + z * c]; };
      const zRaw = (dd, e, r, ds) => e + (dd < r ? Math.sqrt(Math.max(0, r * r - (r - dd) * (r - dd))) : r) + (C - e - r) * pil(Math.max(0, ds - r));
      const face = (i, dd, sg) => { const j = i % N, o = OL[j], q = clamp(dd / RN[j], 0, 1), x = o[0] + (ctr[0] - o[0]) * q, y = o[1] + (ctr[1] - o[1]) * q; return mXf(x, y, sg * zRaw(dd, eOf(y), rOf(y), dd * RS[j] / RN[j]) * zw(x, y), sg); };
      /* the same surface, asked by place: the front panel under (x, y), for everything that is laid on it */
      const ang = OL.map(p => Math.atan2(p[1] - ctr[1], p[0] - ctr[0])); for (let i = 1; i < N; i++) while (ang[i] < ang[i - 1]) ang[i] += TAU;
      const polar = (x, y) => { let a = Math.atan2(y - ctr[1], x - ctr[0]); while (a < ang[0]) a += TAU; while (a >= ang[0] + TAU) a -= TAU; let lo = 0, hi = N; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ang[m] <= a) lo = m; else hi = m; } const i1 = (lo + 1) % N, a1 = lo + 1 === N ? ang[0] + TAU : ang[i1], f = (a - ang[lo]) / Math.max(1e-9, a1 - ang[lo]);
        const ox = lerp(OL[lo][0], OL[i1][0], f), oy = lerp(OL[lo][1], OL[i1][1], f), rho = Math.hypot(x - ctr[0], y - ctr[1]) / Math.max(1e-6, Math.hypot(ox - ctr[0], oy - ctr[1])); return { rho, dd: (1 - rho) * lerp(RN[lo], RN[i1], f), ds: (1 - rho) * lerp(RS[lo], RS[i1], f), e: eOf(y), r: rOf(y) }; };
      ddAt = (x, y) => polar(x, y).dd;
      const fz0 = (x, y) => { const q = polar(x, y); return q.rho > 1 ? null : zRaw(q.dd, q.e, q.r, q.ds) * zw(x, y); };
      faceP = (x, y, lift = 0) => { const z = fz0(x, y); return z == null ? null : mXf(x, y, z + lift, 1); };
      faceN = (x, y) => { const p = faceP(x, y), a = faceP(x + .08, y) || faceP(x - .08, y), b = faceP(x, y + .08) || faceP(x, y - .08); if (!p || !a || !b) return new THREE.Vector3(0, 0, 1); const n = new THREE.Vector3(a[0] - p[0], a[1] - p[1], a[2] - p[2]).cross(new THREE.Vector3(b[0] - p[0], b[1] - p[1], b[2] - p[2])).normalize(); return n.z < 0 ? n.negate() : n; };
      sideX = y => { let best = 0; for (let i = 0; i < N / 2; i++) { const a = OL[i], b = OL[i + 1]; if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) best = Math.max(best, lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1]))); } return best || A; };
      olTop = x => { let best = -1; for (let i = N / 4 | 0; i < N * 3 / 4; i++) { const a = OL[i], b = OL[i + 1]; if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) best = Math.max(best, lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]))); } return best < 0 ? h : best; };
      info.xl = sideX(h * .82);
      /* ── rows: front panel (centre → seam), gusset (front seam → back seam), back panel (seam → centre) ── */
      const capRows = sg => { const rows = [], G1 = [1, .78, .58, .4, .25, .14, .06, 0], F1 = [67.5, 45, 22.5, 0];
        const row = ddOf => { const p = [], uv = [], c = []; for (let ii = 0; ii < W; ii++) { const i = ii % N, r = rS[i], dd = ddOf(i), pt = face(i, dd, sg), ph = dd < r ? Math.acos(clamp(1 - dd / r, -1, 1)) : PI / 2, ex = r * ((PI / 2 - ph) - Math.cos(ph)), q = clamp(dd / RN[i], 0, 1); p.push(pt); uv.push([sg * (OL[i][0] + (ctr[0] - OL[i][0]) * q + nx[i] * ex), OL[i][1] + (ctr[1] - OL[i][1]) * q + ny[i] * ex]); c.push(1 - (hard ? .1 : .2) * Math.exp(-dd / .45)); } return { p, uv, c, g: 0 }; };
        for (const g1 of G1) rows.push(row(i => rS[i] + (RN[i] - rS[i]) * g1)); for (const f of F1) rows.push(row(i => rS[i] * (1 - Math.cos(f * PI / 180)))); return rows; };
      const ng = isBox ? 6 : 4, gusRows = []; for (let q = 0; q <= ng; q++) { const p = [], uv = [], c = [], zf = 1 - 2 * q / ng; for (let ii = 0; ii < W; ii++) { const i = ii % N, e = eZ[i], z = e * zf * zw(OL[i][0], OL[i][1]); p.push(mXf(OL[i][0], OL[i][1], z, 1, zf)); uv.push([OL.s[ii], e * zf + 40]); c.push(1 - .16 * Math.exp(-(1 - Math.abs(zf)) * e / .4)); } gusRows.push({ p, uv, c, g: 1, gus: true }); }
      const fr = capRows(1), bk = capRows(-1).reverse(), outF = () => [0, 0, 1], outB = () => [0, 0, -1], outG = i => [nx[i % N], ny[i % N], 0], skip = i => mouth[i % N] && mouth[(i + 1) % N];
      fr[0].out = outF; gusRows[0].brk = true; gusRows[0].out = outG; bk[0].brk = true; bk[0].out = outB;
      const bodyMats = [M.body, M.gus], addShell = (rows, parent) => { const g = keepG(shellGeo(rows, W, skip)), m = new THREE.Mesh(g, bodyMats); parent.add(m, new THREE.Mesh(g, M.lining)); return m; };
      const seamIdx = (() => { const a = []; if (m0 < 0) { for (let i = 0; i <= N; i++) a.push(i % N); } else { for (let i = m1; i <= N + m0; i++) a.push(i % N); } return a; })();   // around the sides and base, mouth to mouth
      const boxTh = isBox ? open * .56 : 0;
      if (isBox) {   // a hard case is two shells hinged along the base; each has its own metal rim
        const mid = ng / 2, gF = gusRows.slice(0, mid + 1), gB = gusRows.slice(mid).map((r, i) => i ? r : { ...r, brk: true, out: outG }); gF[0] = gusRows[0];
        const lidF = grp('lidF'), lidB = grp('lidB'); bodyMesh = addShell(fr.concat(gF), lidF); addShell(gB.concat(bk), lidB);
        for (const [key, sg] of [['lidF', 1], ['lidB', -1]]) hwPart(tubeAlong(OL.map((p, i) => [p[0] + nx[i] * .05, p[1] + ny[i] * .05, sg * .15]), .3, .5, { raw: true, closed: true, B: [0, 0, 1], M: 8 }), key);
        lidF.rotation.x = boxTh; lidB.rotation.x = -boxTh; info.lift = e0 * Math.sin(boxTh); frontPar = lidF;
        if (D.closure === 'kisslock') { for (const [key, sx] of [['lidF', -.46], ['lidB', .46]]) { hw(HW.stem, sx, h + .08, 0, 0, 0, 0, 1, key); hw(HW.ball, sx, h + .08 + .78, 0, 0, 0, 0, 1, key); } }
        else { hw(HW.block, 0, h + .2, .06, 0, 0, 0, 1, 'lidF'); hw(HW.button, 0, h + .18, -.32, 0, 0, 0, 1.05, 'lidB');
          /* V2: a minaudière's push clasp carries a stone: a metal bezel on the clasp's face, and a domed pearl cabochon set in it */
          hw(HW.rivet, 0, h + .2, .5, PI / 2, 0, 0, 1.45, 'lidF'); const jw = new THREE.Mesh(JEWEL, keepG(pearlMat())), jp = off('lidF', 0, h + .2, .62); jw.position.set(jp[0], jp[1], jp[2]); jw.rotation.x = PI / 2; groups.lidF.add(jw); }
        for (const sx of [-1, 1]) hw(HW.rivet, sx * A * .45, -.02, 0, PI, 0, 0, 1.2);   // the hinge barrels under the base
      } else { bodyMesh = addShell(fr.concat(gusRows, bk), G);
        /* seams: piping when chosen, else a turned seam; then a row of topstitching 4 mm in, front and back */
        for (const sg of [1, -1]) { const sp = seamIdx.map(i => { const z = sg * eZ[i] * zw(OL[i][0], OL[i][1]); return mXf(OL[i][0] + nx[i] * .04, OL[i][1] + ny[i] * .04, z, sg); }); if (sp.length > 3) { trimPart(tubeAlong(sp, D.piping ? .3 : hard ? .26 : .13, D.piping ? .3 : hard ? .26 : .13, { raw: true, closed: m0 < 0, M: 8 }));   // B3: a structured bag has a soft, rounded welt along its seams
            if (!hard || D.shape !== 'box') stitches(seamIdx.map(i => face(i, rS[i] + .42, sg)).map(p => [p[0], p[1], p[2] + sg * .025])); } } }
      frontGeo = bodyMesh.geometry;
      /* ── the mouth ── */
      const mIdx = []; for (let i = m1; i >= m0 && m0 >= 0; i--) mIdx.push(i);   // left to right along the top
      if (flap || slot === 'top') { const ed = mIdx.map(i => face(i, 0, 1)); trimPart(tubeAlong(ed.map(p => [p[0], p[1] + .02, p[2]]), .24, .24, { raw: true, M: 6 })); if (!flap) trimPart(tubeAlong(mIdx.map(i => face(i, 0, -1)).map(p => [p[0], p[1] + .02, p[2]]), .24, .24, { raw: true, M: 6 })); }
      if (slot === 'zip') {   // a zipper: two tapes, teeth that mesh, a slider with its pull, and a stop at each end
        const top = sg => mIdx.map(i => OL[i]).map(p => mXf(p[0], p[1] + .03, sg * .09, sg)), zipG = [];
        for (const sg of [1, -1]) { const inn = top(sg), out = mIdx.map(i => face(i, 0, sg)), p = mxGrid(inn.length, 2, (u, v, i, j) => j ? out[i] : [inn[i][0], inn[i][1] + .01, inn[i][2]]); p.G = []; for (let j = 0; j < 2; j++) for (let i = 0; i < inn.length; i++) p.G.push(inn[i][0], j * .4); p.cm = true; zipG.push(p); stitches(out.map((q, i) => [lerp(q[0], inn[i][0], .3), lerp(q[1], inn[i][1], .3) + .03, lerp(q[2], inn[i][2], .3)]), 'G', .3); }
        cloth(Object.assign(mxJoin(zipG), { cm: true }), keepG(clothMat('crepe', D.colour, THREE.DoubleSide, .86)));
        const x0 = OL[m1][0] + .35, x1 = OL[m0][0] - .35, nT = Math.round((x1 - x0) / .2), teeth = new THREE.InstancedMesh(HW.tooth, M.metal, nT + 1), mt = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
        for (let t = 0; t <= nT; t++) { const x = lerp(x0, x1, t / nT), sg = t & 1 ? 1 : -1, p = mXf(x, olTop(x) + .06, sg * (open ? .13 : .035), sg), a = TH * sg * Math.pow(Math.max(0, 1 - (x / xm) ** 2), .7); q.setFromEuler(new THREE.Euler(a, 0, 0)); mt.compose(V3(p), q, one); teeth.setMatrixAt(t, mt); } G.add(teeth);
        const sx = open ? x0 + .1 : x1 - .1, sy = olTop(sx); hw(HW.slider, sx, sy + .02, 0, -PI / 2, 0, 0); hw(HW.bail, sx, sy + .3, .02, 0, PI / 2, 0); hw(HW.tab, sx, sy - .42, .5, .12, 0, -PI / 2, 1.25); for (const xx of [x0 - .2, x1 + .2]) hw(HW.stop, xx, olTop(xx) + .05, 0); }
      if (slot === 'kiss') {   // a kiss-lock frame: two rails that follow the top of the bag down to a hinge pin each side, and two balls that pass each other
        const yb = OL[mIdx[(mIdx.length - 1) >> 1]][1];
        for (const [key, sg] of [['frF', 1], ['frB', -1]]) { const g = grp(key, [0, yHg, 0]); g.rotation.x = sg * TH; hwPart(tubeAlong(mIdx.map(i => [OL[i][0] + nx[i] * .1, OL[i][1] + ny[i] * .1, sg * .21]), .42, .62, { raw: true, B: [0, 0, 1], M: 10 }), key);
          hw(HW.stem, -sg * .46, yb + .36, sg * .1, sg * -.12, 0, 0, 1, key); hw(HW.ball, -sg * .46, yb + .36 + .76, sg * .02, 0, 0, 0, 1, key);
          /* V2: the cloth is held in the frame's channel by small domed rivets along each rail, evenly spaced, clear of the clasp */
          const rl = mIdx.map(i => [OL[i][0] + nx[i] * .1, OL[i][1] + ny[i] * .1]), cs = [0]; for (let i = 1; i < rl.length; i++) cs.push(cs[i - 1] + Math.hypot(rl[i][0] - rl[i - 1][0], rl[i][1] - rl[i - 1][1]));
          const tot = cs[cs.length - 1], nR = Math.max(2, Math.round(tot / 2.3)); for (let r = 0; r <= nR; r++) { const at = (r + .5) / (nR + 1) * tot; let i = 1; while (i < cs.length - 1 && cs[i] < at) i++; const f = (at - cs[i - 1]) / Math.max(1e-6, cs[i] - cs[i - 1]), x = lerp(rl[i - 1][0], rl[i][0], f), y = lerp(rl[i - 1][1], rl[i][1], f);
            if (Math.abs(x) > .9) hw(HW.rivet, x, y, sg * .41, sg * PI / 2, 0, 0, .55, key); } }
        for (const sx of [-1, 1]) hw(HW.rivet, sx * (xm + .2), yHg + .05, 0, 0, 0, -sx * PI / 2, 1.25); }
      /* ── the flap: from a hinge along the back of the top, over the mouth, round the turned edge and down the front to its own edge ── */
      if (flap) { const [style, dep] = flap, nu = 33, nT = 4, nC = 3, nF = 12, xf = sideX(h - rt - .1) - .1, eTop = eZ[mIdx[mIdx.length >> 1]], lift = .16;
        const edgeY = x => { const s = Math.min(1, Math.abs(x / xf)); return h - 1.5 - (h * dep - 1.1) * (style === 'point' ? Math.pow(1 - s, 1.15) : style === 'curve' ? Math.pow(Math.sqrt(1 - s * s), .8) : 1 - Math.pow(s, 12)); };
        const hinge = [0, h + lift, -eTop - .08], flapG = grp('flap', hinge), cols = [], sums = [];
        for (let i = 0; i < nu; i++) { const x = (i / (nu - 1) - .5) * 2 * xf, yT = olTop(x), col = [], ye = Math.min(edgeY(x), yT - rF - .7); let zl = eTop + rF;
          for (let j = 0; j < nT; j++) col.push([x, yT + lift, lerp(-eTop - .08, eTop, j / (nT - 1))]);
          for (let j = 1; j <= nC; j++) { const a = PI / 2 * (1 - j / nC); col.push([x, yT - rF + (rF + lift) * Math.sin(a), eTop + (rF + lift) * Math.cos(a)]); }
          for (let j = 1; j <= nF; j++) { const y = lerp(yT - rF, ye, j / nF), z = fz0(x, y); if (z != null) zl = z; col.push([x, y, zl + lift]); }
          cols.push(col); const sm = [0]; for (let q = 1; q < col.length; q++) sm.push(sm[q - 1] + Math.hypot(col[q][1] - col[q - 1][1], col[q][2] - col[q - 1][2])); sums.push(sm); }
        const nv = nT + nC + nF, p = mxGrid(nu, nv, (u, v, i, j) => off('flap', ...cols[i][j])); p.G = []; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) p.G.push(cols[i][0][0], sums[i][j]); p.cm = true;
        const fm = cloth(p, M.flapOut, flapG), flapGeo = fm.geometry; flapG.add(new THREE.Mesh(flapGeo, M.lining));
        const edge = []; for (let j = nT + 1; j < nv; j++) edge.push(cols[0][j]); for (let i = 1; i < nu; i++) edge.push(cols[i][nv - 1]); for (let j = nv - 2; j > nT; j--) edge.push(cols[nu - 1][j]);
        trimPart(tubeAlong(edge, .26, .26, { raw: true, M: 6 }), 'flap');   // the flap's bound edge
        const onFlap = (x, y, lf = 0) => { const z = fz0(x, y); return z == null ? null : [x, y, z + lift + lf]; }, ins = .48, xi = xf - ins, st = [];   // topstitching, 5 mm inside the edge
        for (let q = 0; q <= 10; q++) { const y = lerp(olTop(-xi) - rF - .2, edgeY(-xi) + ins, q / 10); if (y > edgeY(-xi) + ins - .01) st.push(onFlap(-xi, y, .03)); } for (let q = 0; q <= 60; q++) { const x = lerp(-xi, xi, q / 60); st.push(onFlap(x, Math.min(edgeY(x) + ins, olTop(x) - rF - .75), .03)); } for (let q = 0; q <= 10; q++) { const y = lerp(edgeY(xi) + ins, olTop(xi) - rF - .2, q / 10); st.push(onFlap(xi, y, .03)); }
        stitches(st.filter(Boolean), 'flap');
        const tipY = edgeY(0), at = [0, tipY + (D.closure === 'clasp' ? 1.55 : 1.15)], zb = fz0(0, at[1]) ?? C;
        if (D.closure === 'snap') { hw(HW.snapF, at[0], at[1], zb + .0, PI / 2, 0, 0); hw(HW.snapM, at[0], at[1], zb + lift - .03, -PI / 2, 0, 0, 1, 'flap'); }   // hidden until the flap lifts
        else { hw(HW.plate, at[0], at[1], zb + lift, 0, 0, 0, 1, 'flap'); hw(HW.base, at[0], at[1], zb, 0, 0, 0); hw(HW.post, at[0], at[1], zb + .25, 0, 0, 0); hw(HW.bar, at[0], at[1], zb + lift + .12, 0, 0, open ? 0 : PI / 2); }
        if (D.label && open > 0) { const c = cols[(nu - 1) >> 1][nT + nC + 5], lb = new THREE.Mesh(keepG(new THREE.PlaneGeometry(3.4, 1.7)), keepG(new THREE.MeshBasicMaterial({ map: labelTex, toneMapped: false }))); lb.position.set(...off('flap', c[0], c[1], c[2] - .1)); lb.rotation.x = PI; flapG.add(lb); }
        flapG.rotation.x = -open * (D.shape === 'tophandle' ? 1.3 : 2.7);   // the top-handle's flap stops against its handle
        flapS = { geo: flapGeo, G: flapG, hinge, xf, edgeY, cols, sums, nu, nv, lift, at, topY: x => olTop(x) - rF - .35, tipY, style };
        frontGeo = flapGeo; frontPar = flapG; frontOff = hinge; }
      /* closures with no flap and no zip or frame */
      if (slot === 'top' && (D.closure === 'clasp' || D.closure === 'snap')) { const y = h * .86, z = (fz0(0, y) ?? C); if (D.closure === 'clasp') { hw(HW.base, 0, y, z, 0, 0, 0, 1.3); hw(HW.bar, 0, y, z + .12, 0, 0, 0, 1.2); } else hw(HW.snapF, 0, y, z, PI / 2, 0, 0); }
      /* inside: a patch pocket on the back wall, hemmed and stitched, with the shop's label on it */
      if (open > 0) { const pw = Math.min(A * 1.1, 10), y1 = Math.min(h * .62, yHg - .4), y0 = Math.max(1, y1 - Math.min(5, h * .36)), inner = (x, y, l) => { const z = fz0(x, y); return z == null ? null : mXf(x, y, -(z - l), -1); }, key = isBox ? 'lidB' : 'G';
        if (D.pocket) { const pk = mxGrid(9, 4, (u, v) => off(key, ...(inner((u - .5) * pw, lerp(y0, y1, v), .12 + .12 * Math.sin(PI * u)) || [0, 0, 0]))); pk.G = []; for (let j = 0; j < 4; j++) for (let i = 0; i < 9; i++) pk.G.push((i / 8 - .5) * pw, j / 3 * (y1 - y0)); pk.cm = true; cloth(pk, M.lin2, groups[key]);
          const hem = Array.from({ length: 13 }, (_, i) => inner((i / 12 - .5) * pw, y1, .16 + .12 * Math.sin(PI * i / 12))); trimLin(hem, key); stitches(Array.from({ length: 13 }, (_, i) => inner((i / 12 - .5) * pw, y1 - .35, .2 + .12 * Math.sin(PI * i / 12))), key, .3); }
        if (D.label && !flap) { const c = inner(0, (y0 + y1) / 2, .32), lb = new THREE.Mesh(keepG(new THREE.PlaneGeometry(Math.min(3.4, pw * .6), 1.5)), keepG(new THREE.MeshBasicMaterial({ map: labelTex, toneMapped: false }))); lb.position.set(...off(key, ...c)); groups[key].add(lb); } }
      /* the handle of the top-handle bag: a firm, stitched arch in the bag's own cloth, on two rings at the back of the top */
      if (D.shape === 'tophandle') { const rx = w * .27, ry = Math.max(6, h * .55), hz = flap ? -(eZ[mIdx[mIdx.length >> 1]] + .1) : 0, y0 = h + (slot === 'kiss' ? .75 : .45), se = a => { const c = Math.cos(a), s2 = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** (2 / 3) * rx, y0 + Math.abs(s2) ** (2 / 3) * ry]; }, arc = (r2, zz) => Array.from({ length: 41 }, (_, i) => { const a = PI - i / 40 * PI, p = se(a); return [p[0], p[1], zz]; });   // B3: a little squarer than a half circle, as such handles are: the hand has a level top to hold
        handleArc = arc(1, hz); trimPart(tubeAlong(handleArc, 1.3, .8, { raw: true, B: [0, 0, 1] })); handleTop = [0, y0 + ry, hz];
        for (const sz of [-1, 1]) stitches(Array.from({ length: 41 }, (_, i) => { const a = PI - i / 40 * PI, p = se(a), q = se(a - .01), r = se(a + .01), tx = q[0] - r[0], ty = q[1] - r[1], l = Math.hypot(tx, ty) || 1; return [p[0] - ty / l * .385, p[1] + tx / l * .385, hz + sz * .42]; })   /* V2: on the handle's skin, not floating off it */.slice(2, -2));
        for (const sx of [-1, 1]) hw(HW.dring, sx * rx, y0 - .05, hz, 0, PI / 2, 0, 1.05); }
    } else {
      /* ── the soft, round shapes: cloth gathered by a cord ── */
      const yk = 1 - .03 * k;
      if (D.shape === 'pouch') { vc = .76; const neck = lerp(.3, .78, open), gath = 1 - open * .62;   // a potli: a flat round base, a soft full sack that slumps a little, gathers that start at the cord and fade down the belly, and a ruffle above the cord that flares open
        /* V2: the weight settles: the base sits flat and the fullness is low; many fine gathers run from the cord well down the belly,
           crossed by a few soft drape folds; the ruffle is shorter and its cloth flops outward and over at the edge, each lobe its own */
        prof = (v, th) => { const t = clamp((v - vc) / (1 - vc), 0, 1), u = clamp((v - .2) / (vc - .2), 0, 1);
          const base = v < .05 ? .8 * Math.sin(PI / 2 * v / .05) : v < .2 ? lerp(.8, 1.06, Math.sin(PI / 2 * (v - .05) / .15)) : v < vc ? neck + (1.06 - neck) * (1 + Math.cos(PI * Math.pow(u, 1.35))) / 2 : neck + (.5 - .18 * open) * (1 + .22 * Math.sin(3 * th + 1)) * Math.pow(Math.sin(PI / 2 * t), .85) + .1 * t * t * t * (1 + Math.sin(4 * th + 2));
          const flop = Math.sin(1.95 * t) - .1 * t * t * (1 + Math.sin(4 * th + 2)), y = (v < .05 ? .015 * Math.pow(v / .05, 2) : v < vc ? .015 + (vc - .015) * (v - .05) / (vc - .05) : vc + (1 - vc) * flop * (1 + .12 * Math.sin(5 * th + 2) + .06 * Math.sin(9 * th + 1))) * h * yk;
          const ph = 11 * th + .9 * Math.sin(2 * th + 1) + .5 * Math.sin(5 * th + 2) + .7 * Math.sin(3 * th + 5 * v) * (1 - t), valley = Math.pow(1 - Math.abs(Math.sin(ph)), 1.6), irr = 1 + .35 * Math.sin(2 * th + .7) + .22 * Math.sin(3 * th + 4);
          const ph2 = 9 * th + .8 * Math.sin(3 * th + 2) + .4 * Math.sin(7 * th), ruff = Math.pow(1 - Math.abs(Math.sin(ph2)), 1.3);
          const amp = v < vc ? (.3 * Math.pow(sstep(.1, vc, v), 1.5) + .06 * sstep(.25, .5, v)) * irr * gath : lerp(.3 * gath, .26, t);
          const slump = .035 * k * Math.sin(2 * th + 1) * sstep(.08, .3, v) * (1 - sstep(.4, vc, v)) + .03 * Math.sin(th - .4) * sstep(.05, .18, v) * (1 - sstep(.28, .5, v)),
            drape = .035 * Math.sin(3 * th + 2.2 + 2.5 * v) * sstep(.12, .4, v) * (1 - sstep(.5, vc, v)) * (.6 + .4 * Math.sin(5 * th));
          return [R0 * base * (1 - (v < vc ? amp * valley : lerp(amp * valley, amp * ruff, sstep(0, .3, t))) + slump + drape), y]; };
        cordAt = [vc, R0 * neck * (1 - .1 * gath) + .1]; }
      else { const Rb = R0 * .84, draw = D.closure === 'drawstring', cinch = draw ? .22 * (1 - open * .85) : 0; vc = .84;   // a bucket: a round base, a body that opens upward, drawn in near the top when it has a cord
        prof = (v, th) => { const y = v * h * yk, base = v < .05 ? Rb * Math.sin(PI / 2 * v / .05) : lerp(Rb, R0, (v - .05) / .95), pinch = 1 - cinch * Math.exp(-(((v - vc) / .1) ** 2));
          return [base * pinch * (1 + (draw ? -.05 * (1 - open * .7) * sstep(.7, .86, v) * (1 - Math.pow(Math.abs(Math.sin(5 * th)), .7)) : 0) + .03 * k * Math.sin(PI * v) + .015 * k * Math.sin(4 * th + 6 * v)), y]; };
        if (draw) cordAt = [vc, R0 * lerp(.84, 1, vc) * (1 - cinch) + .2]; }
      const surf = (th, v) => { const [r, y] = prof(v, th); return [r * Math.cos(th), y, r * Math.sin(th) * dz]; }, nu = 168, nv = 44, pg = mxGrid(nu, nv, (u, v) => surf(u * TAU, v), true);
      pg.G = []; { const arc = [0]; for (let j = 1; j < nv; j++) { const a = prof((j - 1) / (nv - 1), 0), b = prof(j / (nv - 1), 0); arc.push(arc[j - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) pg.G.push(i / nu * PI * w * .92, arc[j]); } pg.cm = true;
      bodyMesh = cloth(pg, keepG(clothMat(D.mat, D.colour, THREE.FrontSide))); G.add(new THREE.Mesh(bodyMesh.geometry, M.lining)); frontGeo = bodyMesh.geometry; info.xl = R0;
      const ringAt = (v, dr = 0, n = 96) => Array.from({ length: n }, (_, i) => { const th = i / n * TAU, [r, y] = prof(v, th); return [(r + dr) * Math.cos(th), y, (r + dr) * Math.sin(th) * dz]; });
      trimPart(tubeAlong(ringAt(1, 0, 168), .2, .2, { raw: true, closed: true, M: 5 }));   // the hemmed rim
      const surfN = (th, v) => { const p = surf(th, v), a = surf(th + .01, v), b = surf(th, v + .01), n = new THREE.Vector3(a[0] - p[0], a[1] - p[1], a[2] - p[2]).cross(new THREE.Vector3(b[0] - p[0], b[1] - p[1], b[2] - p[2])).normalize(); return n.x * p[0] + n.z * p[2] < 0 ? n.negate() : n; };
      beadSurf = { surf, surfN };
      if (D.shape === 'bucket') { trimPart(tubeAlong(ringAt(.055, .05), .3, .3, { raw: true, closed: true, M: 6 })); stitches(ringAt(.1, .03).concat([ringAt(.1, .03)[0]])); stitches(ringAt(.95, .03).concat([ringAt(.95, .03)[0]]));
        if (D.closure === 'snap') for (const sg of [-1, 1]) { const p = surf(sg * PI / 2, .9); hw(sg > 0 ? HW.snapM : HW.snapF, p[0], p[1], p[2] - sg * .06, -sg * PI / 2, 0, 0); } }
      if (cordAt) { const y = prof(vc, 0)[1], rc = cordAt[1], nG = 10, pouch = D.shape === 'pouch', wv = pouch ? 0 : .32;   // the cord: a two-ply twisted rope; through grommets on the bucket; two ends with tassels
        const cord = (pts, closed) => { const F = frames(pts.map(V3), closed), n = pts.length; for (const ph of [0, PI]) trimPart(tubeAlong(pts.map((p, i) => { const a = ph + i * .75, c = Math.cos(a) * .13, s = Math.sin(a) * .13; return [p[0] + F.B[i].x * c + F.N[i].x * s, p[1] + F.B[i].y * c + F.N[i].y * s, p[2] + F.B[i].z * c + F.N[i].z * s]; }), .27, .27, { raw: true, closed, M: 5 })); };
        const ring = (yo, n = 150) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU - PI / 2, r = rc + wv * Math.sin(nG / 2 * (a + PI / 2)); return [r * Math.cos(a), y + yo, r * Math.sin(a) * dz * 1.02]; });
        cord(ring(0), true); if (pouch) cord(ring(.5), true);
        if (pouch) for (const dv of [-.035, .03]) { const rg = ringAt(vc + dv, .03, 120); stitches(rg.concat([rg[0]])); }   // V2: the casing the cord runs in, stitched above and below it
        if (!pouch) for (let i = 0; i < nG; i++) { const a = i / nG * TAU, p = surf(a, vc); hw(HW.grommet, p[0] * 1.01, p[1], p[2] * 1.01, 0, -a + PI / 2, 0); }
        for (const sx of [-1, 1]) { const zc = rc * dz + .25, zs = (xx, yy) => { const r = prof(clamp(yy / (h * yk), 0, 1), PI / 2 - sx * .25)[0]; return Math.max(zc, r * dz * Math.sqrt(Math.max(.2, 1 - (xx / Math.max(r, 1)) ** 2)) + .45); }, cp = [[sx * .5, y + (pouch ? .25 : 0)], [sx * (pouch ? 1.5 : 1.3), y - (pouch ? 1.1 : 1.4)], [sx * (pouch ? 2.9 : 2), y - (pouch ? h * .11 : 3)], [sx * (pouch ? 3.7 : 2.2), y - (pouch ? h * .17 : 5)]].map((q, i) => [q[0], q[1], Math.max(zs(q[0], q[1]), pouch && i > 1 ? zs(q[0], q[1] - (i - 1) * 1.3) : 0)]), end = cp[3], pts = curvePts(cp, 26, false).map(p => [p.x, p.y, p.z]); cord(pts, false);
          if (pouch) { tasselAt(end, sx); hw(HW.button, end[0], end[1] + .12, end[2], PI, 0, 0, .8); } else hw(HW.aglet, end[0], end[1] + .1, end[2], PI, 0, 0); }
        if (pouch) hw(HW.ball, 0, y + .25, rc * dz + .3, 0, 0, 0, [1.15, 1.5, 1]); } }
    /* V2: a tassel is threads: a wrapped head, then a skirt of fine strands that fall and spread a little, each its own length */
    function tasselAt(end, sx) { const acc = { P: [], N: [] }, n = 22, top = [end[0], end[1] - .35, end[2]];
      bakeInto(acc, TASSEL_HEAD, mAt(top[0], top[1] - .45, top[2]));
      for (let i = 0; i < n; i++) { const a = i / n * TAU + sx, rr = .2 + .05 * Math.sin(i * 7.1), L = 1.9 + .25 * Math.sin(i * 3.7 + sx), tilt = .1 + .05 * Math.sin(i * 5.3);
        bakeInto(acc, TASSEL_STRAND, mAt(top[0] + Math.cos(a) * rr, top[1] - .85 - L / 2, top[2] + Math.sin(a) * rr, Math.sin(a) * tilt, 0, -Math.cos(a) * tilt, [1, L, 1])); }
      G.add(new THREE.Mesh(keepG(bakedGeo(acc)), keepG(new THREE.MeshStandardMaterial({ color: shade(D.colour, .95), roughness: .48, envMapIntensity: .6 })))); }
    function trimLin(pts, key) { const part = mxXf(tubeAlong(pts.filter(Boolean), .16, .16, { raw: true, M: 5 }), (x, y, z) => off(key, x, y, z)); part.cm = true; groups[key].add(new THREE.Mesh(keepG(clothGeo(part)), M.lin2)); }
    const top0 = h, ya = Math.min(h * .8, (slot === 'kiss' ? (D.shape === 'frame' ? h * .7 : h - clamp(h * .22, 2.2, 3.4)) : h) - .9), xs = round ? prof(ya / h, 0)[0] : sideX(ya), xl = info.xl;
    /* ── the strap: a D-ring on a cloth tab each side, then a chain, a soft strap or a wrist loop, always drawn at its true length ── */
    if (D.strap !== 'none') { const L = D.strapLen, aL = [-(xs + .62), ya, 0], aR = [xs + .62, ya, 0], e = xs + 1.1; let path;
      const ring = at => { hw(HW.dring, at[0], at[1], at[2]); trimPart(tubeAlong([[at[0] - Math.sign(at[0]) * 1.05, at[1], 0], [at[0] - Math.sign(at[0]) * .5, at[1], 0]], .7, .2, { raw: true, B: [0, 1, 0], M: 6 })); };
      if (D.strap === 'wrist') { ring(aR); const x0 = aR[0] + 1.2, mk = sc => { const a = sc * .2, b = sc * .15, tear = (s, f) => { const t = s * TAU, u = a * (1 - Math.cos(t)) * .5 * 2, v = b * Math.sin(t) * Math.sin(t / 2); return f(u, v); };
          return [[aR[0] + .5, aR[1], 0], [x0 - .2, ya * .45, .4]].concat(Array.from({ length: 28 }, (_, i) => tear((i + 1) / 29, (u, v) => [x0 + u * .75, .3, .6 + u * .55 + v])), [[x0 - .1, ya * .45, .2], [aR[0] + .5, aR[1], 0]]); };
        if (o.mode === 'hand' && !handleTop) path = null;   // B2: carried, the loop goes round the wrist: drawn once the hand is placed (below)
        else { path = fitLen(mk, L, .5, L * 2); const sc = path.length && Math.max(...path.map(p => p[0])) - x0; info.right = x0 + sc + 2; info.front = Math.max(info.front, sc + 2); } }   // B3: the loop as drawn is the loop chosen
      else { ring(aL); ring(aR); const zF = (round ? R0 * dz : C) + 1.5;
        if (o.mode === 'hand' && !handleTop) {   // carried: a short strap goes up to the hand; a long one is held gathered, its middle hanging in a loop behind the bag
          if (L <= 64) path = fitLen(hg => { apex = [0, ya + hg, 0]; return [aL, [-e * .8, ya + hg * .3, 0], [-e * .32, ya + hg * .8, 0], [-1.6, ya + hg - .15, 0], [1.6, ya + hg - .15, 0], [e * .32, ya + hg * .8, 0], [e * .8, ya + hg * .3, 0], aR]; }, L, 2, L);
          else { const hg = clamp(Math.sqrt(Math.max(9, (L / 4) ** 2 - e * e)), 7, 30), zb = -(round ? R0 * dz : C) - 1.6; apex = [0, ya + hg, 0];
            path = fitLen(dr => [aL, [-e * .8, ya + hg * .3, 0], [-e * .3, ya + hg * .82, 0], [-1.7, ya + hg - .1, -.2], [-1.5, ya + hg - 1.2, zb + .4], [-2.2, ya + hg - dr * .5, zb], [0, ya + hg - dr, zb - .2], [2.2, ya + hg - dr * .5, zb], [1.5, ya + hg - 1.2, zb + .4], [1.7, ya + hg - .1, -.2], [e * .3, ya + hg * .82, 0], [e * .8, ya + hg * .3, 0], aR], L, 2, L); } }
        else if (o.mode === 'hand') path = fitLen(dr => [aL, [-e - .6, ya - dr * .4, .3], [-e * .7, ya - dr * .85, .8], [0, ya - dr, 1], [e * .7, ya - dr * .85, .8], [e + .6, ya - dr * .4, .3], aR], L, 1, L);
        else {   // on the stand: it drops from each ring and lies in front, laid back and forth in as many rows as its length needs
          const Xmax = Math.max(A + 1.5, 8), serp = (X, nr) => { const P = [aL, [-e - .4, ya * .55, .25], [-e - .9, .24, .7]]; for (let q = 0; q < nr; q++) { const zz = zF + q * 1.3, dir = q & 1 ? -1 : 1; P.push([-dir * X, .24, zz], [0, .24, zz], [dir * X, .24, zz]); if (q < nr - 1) P.push([dir * (X + .65), .24, zz + .65]); } P.push([e + .9, .24, .7], [e + .4, ya * .55, .25], aR); return P; };
          if (curveLen(serp(1.2, 1)) > L) { path = fitLen(dr => [aL, [-e - .25, ya - dr * .5, zF * .5], [-e * .6, ya - dr * .93, zF - .6], [0, ya - dr, zF - .5], [e * .6, ya - dr * .93, zF - .6], [e + .25, ya - dr * .5, zF * .5], aR], L, .3, ya - .3); info.front = zF; }
          else { let nr = 1; while (nr < 11 && curveLen(serp(Xmax, nr)) < L) nr += 2; path = fitLen(X => serp(X, nr), L, 1.2, Xmax); info.front = zF + (nr - 1) * 1.3 + 1.2; info.right = Math.max(Xmax, e) + 2.2; } } }
      if (path) drawStrap(path); }
    function drawStrap(path) {
      info.strapDrawn = curveLen(path);
      if (D.strap === 'chain') { const n = Math.max(8, Math.round(info.strapDrawn / CHAIN_PITCH)), pts = curvePts(path, n, false), F = frames(pts, false), im = new THREE.InstancedMesh(CHAIN_GEO, M.metal, pts.length), mt = new THREE.Matrix4();
        pts.forEach((p, i) => { mt.makeBasis(F.T[i], i & 1 ? F.N[i] : F.B[i], i & 1 ? F.B[i].clone().negate() : F.N[i]); mt.setPosition(p); im.setMatrixAt(i, mt); }); G.add(im); info.links = pts.length; }
      else { const pv = curvePts(path, Math.round(info.strapDrawn / .7), false), F = frames(pv, false), arr = v => [v.x, v.y, v.z], up = new THREE.Vector3(0, 1, 0), fw = new THREE.Vector3(0, 0, 1);   // a soft strap: flat to the stand where it lies, flat to the front where it hangs
        const Nn = F.T.map(t => { const n = (Math.abs(t.y) > .75 ? fw : up).clone(); return n.addScaledVector(t, -n.dot(t)).normalize(); }), Bb = F.T.map((t, i) => new THREE.Vector3().crossVectors(t, Nn[i]).normalize()); for (let i = 1; i < Nn.length; i++) if (Bb[i].dot(Bb[i - 1]) < 0) { Bb[i].negate(); }
        trimPart(mxTube(pv.map(arr), Bb.map(arr), Nn.map(arr), .95, .3, false, 8)); } }
    /* ── B3: the hand. A top handle (or a gathered strap) is gripped: each finger wraps round it at its own place on the curve, the thumb
       comes across under them. A wrist loop hangs the bag from the wrist at the loop's true length. A clutch with neither is cradled:
       it sits in the palm, the fingers lie up its front, the thumb up its back. The forearm fades out. ── */
    if (o.mode === 'hand') { const V = (x, y, z) => new THREE.Vector3(x, y, z), bar = handleTop || apex, HB = HAND_BONES; let pose, B, L0, W0, Q = null;
      const toHand = (p, M) => { const q = V(...p).sub(W0); return [q.dot(B[0]) * 10 + L0.x * 10, q.dot(B[1]) * 10 + L0.y * 10, q.dot(B[2]) * 10 + L0.z * 10]; };
      if (bar) { const br = handleTop ? 5.2 : 3.2, cg = [(HB.f[0].K[0] + HB.f[3].K[0]) / 2, 3, -20 + (5.5 - br)];
        const tl = .3, yaw = .16, ey = V(0, -Math.cos(tl), Math.sin(tl)), ex = V(-Math.cos(yaw), 0, Math.sin(yaw)); ex.addScaledVector(ey, -ex.dot(ey)).normalize(); B = [ex, ey, new THREE.Vector3().crossVectors(ex, ey).normalize()];
        const rl = HAND_ROLL; B = [B[0].clone().multiplyScalar(Math.cos(rl)).addScaledVector(B[1], -Math.sin(rl)), B[1].clone().multiplyScalar(Math.cos(rl)).addScaledVector(B[0], Math.sin(rl)), B[2]];   // B4: the hand turns a little with the handle's curve, so the little finger reaches round it too
        L0 = V(...cg).multiplyScalar(.1); W0 = V(...bar);
        /* where the handle crosses each finger's plane (in the hand's own frame): every finger wraps round it there */
        const line = (handleArc || [[bar[0] - 8, bar[1], bar[2]], [bar[0] + 8, bar[1], bar[2]]]).map(p => toHand(p));
        const fan = HAND_FAN, f = [0, 1, 2, 3].map(i => { const { K, d0, n0 } = fingerBase(i, { fan }), s = v3.nrm(v3.crs(d0, n0)); let c = null;
          for (let j = 1; j < line.length && !c; j++) { const a = v3.dot(v3.sub(line[j - 1], K), s), b = v3.dot(v3.sub(line[j], K), s); if ((a <= 0) !== (b <= 0)) c = v3.add(line[j - 1], v3.mul(v3.sub(line[j], line[j - 1]), a / (a - b))); }
          return wrapFinger(i, c || [K[0], cg[1], cg[2]], br, fan); });
        pose = { f, fan, t: HAND_THUMB, arm: [55, 95] }; info.thumbSide = true; }
      else if (D.strap === 'wrist') {   // the bag hangs from the wrist on its loop: the hand relaxed, held out a little, back up
        pose = { f: [[16, 30, 18], [18, 34, 20], [22, 38, 22], [26, 44, 26]], fan: [8, 2, -2, -9], t: { d: [.45, .87, -.2], n: [.75, -.35, .55], b: [4, 10, 14] }, arm: [55, 95] }; }
      else { const zf = round ? R0 * dz : C, xh = D.shape === 'halfmoon' ? -xl * .2 : -xl * .42;
        const L1 = HB.f.map(fb => fb.L[0]), yC = HB.f[1].K[1] + L1[1] * Math.cos(78 * D2R), f = HB.f.map((fb, i) => { const th = Math.acos(clamp((yC - fb.K[1]) / L1[i], -1, 1)) / D2R; return [th - 5, Math.max(0, 101 - th), 12]; });   // B4: each finger arches a little off the cloth and comes back to it at the tip
        const yF = yC - HB.f[1].r * .83, dd = 2 * zf * 10, ty = clamp(yF - dd - 15 + 80, 20, 60) / 95;
        pose = { f, fan: [-3, -1, 1, 4], lat: [[2, 3, 3], [1, 1.5, 1.5], [-1, -2, -2], [-2, -4, -4]], t: { d: [-.05, ty, -Math.sqrt(1 - ty * ty)], n: [0, -Math.sqrt(1 - ty * ty), -ty], b: [2, 8, 10] }, arm: [55, 95] };
        const yb = D.shape === 'halfmoon' ? (h - 1) * (1 - Math.sqrt(Math.max(0, 1 - (xh / A) ** 2))) - .45 : -.05;   // under a half-moon the palm sits just below the curve
        B = [V(1, 0, 0), V(0, 0, 1), V(0, -1, 0)]; L0 = V(HB.f[1].K[0] * .1, yF * .1, -1.62); W0 = V(xh, yb, zf + .03); }
      const geo = handGeo(pose), out = geo.userData.out;
      if (!bar && D.strap === 'wrist') {   // hanging: everything is laid out the way gravity has it, then turned back into the bag's frame
        const ringB = V(xs + .62 + .5, ya, 0), com = V(0, h * .45, 0), gB = com.clone().sub(ringB).normalize(); Q = new THREE.Quaternion().setFromUnitVectors(gB, V(0, -1, 0)); const Qi = Q.clone().invert(), ringW = ringB.clone().applyQuaternion(Q);
        const ey = V(.93, -.14, -.12).normalize(), ez = V(0, 1, 0).addScaledVector(ey, -ey.y).normalize(), ex = new THREE.Vector3().crossVectors(ey, ez); const wr = out.wrist, rx = wr.w / 2 + .22, ry = wr.t / 2 + .22, side = ex, up = ez.clone();
        /* the loop: over the top of the wrist, then straight down to the ring on both sides. Its length, all of it, is the chosen loop. */
        const shape = Dp => { const tR = -Math.asin(Math.min(.999, ry / Dp)), tL = PI - tR, ring = [[0, -Dp]]; for (let i = 0; i <= 40; i++) { const t = tR + (tL - tR) * i / 40; ring.push([rx * Math.cos(t), ry * Math.sin(t)]); } ring.push([0, -Dp]); return ring; };
        const len2 = P2 => P2.reduce((a, p, i) => i ? a + Math.hypot(p[0] - P2[i - 1][0], p[1] - P2[i - 1][1]) : 0, 0); let lo = ry + .3, hi = 60; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (len2(shape(m)) < D.strapLen) lo = m; else hi = m; } const Dp = (lo + hi) / 2;
        const wc = ringW.clone().addScaledVector(up, Dp), wHand = V(...wr.p);   // the wrist's centre, Dp above the ring
        const Bw = [ex, ey, ez]; B = Bw.map(b => b.clone().applyQuaternion(Qi)); L0 = wHand; W0 = wc.clone().applyQuaternion(Qi);
        const sh = shape(Dp), n = sh.length, pts = sh.map(([u, v], i) => { const a = (i / (n - 1) - .5) * .9; return wc.clone().addScaledVector(side, u).addScaledVector(up, v).addScaledVector(ey, i === 0 || i === n - 1 ? (i ? .3 : -.3) : a).applyQuaternion(Qi); });
        const F = frames(pts, false), arr = v => [v.x, v.y, v.z], eyB = ey.clone().applyQuaternion(Qi), Bb = pts.map((p, i) => eyB.clone().addScaledVector(F.T[i], -eyB.dot(F.T[i])).normalize()), Nn = pts.map((p, i) => new THREE.Vector3().crossVectors(Bb[i], F.T[i]).normalize());
        info.strapDrawn = curveLen(pts.map(arr)); trimPart(mxTube(pts.map(arr), Bb.map(arr), Nn.map(arr), .95, .3, false, 8)); }
      const M = new THREE.Matrix4().makeBasis(B[0], B[1], B[2]); M.setPosition(W0.clone().sub(L0.clone().applyMatrix4(M)));
      const hm = new THREE.Mesh(geo, HAND_MAT); hm.matrixAutoUpdate = false; hm.matrix.copy(M); G.add(hm); info.handVerts = geo.attributes.position.count; info.handPose = pose.f;
      handCaps = []; out.W.forEach((Wf, fi) => { const P4 = Wf.map(p => V(...p).applyMatrix4(M)); for (let i = 0; i < 3; i++) handCaps.push([P4[i], P4[i + 1], out.Rd[fi][i], out.Rd[fi][i + 1]]); });
      if (Q) G.quaternion.copy(Q); }
    /* ── details: lace placed on the cloth, initials embroidered, beads sewn in borders and a lattice, fabric flowers ── */
    const text = (D.mono ? (D.monoText || '') : (D.initials || '')).slice(0, D.mono ? 5 : 3), th = clamp(h * .26, 2.2, 3.4), tw = th * 2; let initBox = null, initOnFlap = false;
    if (text) { const tipY = flapS ? flapS.tipY : top0; initOnFlap = !!flapS && D.initPos === 'flap'; const cy0 = th / 2 + Math.max(.9, h * .07), corner = D.initPos === 'corner' && !round && D.shape !== 'halfmoon' && D.shape !== 'frame', cx = corner ? sideX(cy0) * .93 - tw / 2 - .5 : round && D.flowers ? -R0 * .36 : 0, /* V2: on a round bag with roses, the initials move left of them */ cy = round ? h * (D.shape === 'pouch' ? .27 : .4) : initOnFlap ? (flapS.style === 'point' ? top0 * (1 - sh.flap[1] * .4) : (top0 + tipY) / 2 - .3) : corner ? cy0 : Math.max(th / 2 + .6, Math.min(h * .45, tipY - th / 2 - .5));
      const tex = keepG(initialsTex(text, D.thread === 'metal' ? METALS[D.metal][1] : D.thread === 'white' ? '#fbfaf6' : '#' + shade(D.colour, new THREE.Color(D.colour).getHSL({}).l > .5 ? .62 : 1.5).getHexString(), D.mono)), mat = keepG(new THREE.MeshStandardMaterial({ map: tex, bumpMap: keepG(tex.userData.bump), bumpScale: 1.6, transparent: true, alphaTest: .05, roughness: D.thread === 'metal' ? .32 : .5, metalness: D.thread === 'metal' ? .7 : 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
      const g = initOnFlap ? flapS.geo : bodyMesh.geometry, par = initOnFlap ? flapS.G : bodyMesh.parent, of = initOnFlap ? flapS.hinge : [0, 0, 0], inb = (x, y) => Math.abs(x + of[0] - cx) < tw / 2 + 1.5 && Math.abs(y + of[1] - cy) < th / 2 + 1.5, og = overlayFrom(g, (x, y) => [(x + of[0] - cx) / tw + .5, (y + of[1] - cy) / th + .5], inb, .05);
      if (og) { keepG(og); const m = new THREE.Mesh(og, mat); m.renderOrder = 2; par.add(m); } info.initials = text; initBox = [cx, cy, tw / 2 + .5, th / 2 + .4]; }
    if (D.lace !== 'none') { const lm = tex => keepG(new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: .7, color: shade(D.colour, new THREE.Color(D.colour).getHSL({}).l > .6 ? 1.3 : 1.6), transparent: true, alphaTest: .04, roughness: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      let og = null, mat = null, par = bodyMesh.parent;
      if (flapS) { const F = flapS, sMax = Math.max(...F.sums.map(s => s[F.nv - 1])), Wc = 2 * F.xf, edge = F.cols.map((c, i) => [c[0][0] + F.xf, F.sums[i][F.nv - 1]]); mat = lm(placedLace(D.lace, Wc, sMax, edge, null, [D.lace, D.shape, D.dim, 'f', D.closure, D.structure].join('|')));   // on the flap, its scallops along the flap's own edge
        const P = [], Nn = [], U = [], I = [], na = F.geo.attributes; const tmp = new THREE.BufferGeometry(), PP = []; for (let j = 0; j < F.nv; j++) for (let i = 0; i < F.nu; i++) PP.push(...off('flap', ...F.cols[i][j])); tmp.setAttribute('position', new THREE.Float32BufferAttribute(PP, 3)); for (let j = 0; j < F.nv - 1; j++) for (let i = 0; i < F.nu - 1; i++) { const a = j * F.nu + i, b = a + 1, c = a + F.nu, dd = c + 1; I.push(a, b, c, b, dd, c); } tmp.setIndex(I); tmp.computeVertexNormals(); const nn = tmp.attributes.normal.array, sgn = nn[(F.nv - 1) * F.nu * 3 + 2] < 0 ? -1 : 1;
        for (let j = 0; j < F.nv; j++) for (let i = 0; i < F.nu; i++) { const q = (j * F.nu + i) * 3; P.push(PP[q] + sgn * nn[q] * .045, PP[q + 1] + sgn * nn[q + 1] * .045, PP[q + 2] + sgn * nn[q + 2] * .045); Nn.push(sgn * nn[q], sgn * nn[q + 1], sgn * nn[q + 2]); U.push(F.cols[i][j][0] / Wc + .5, 1 - F.sums[i][j] / sMax); }
        og = new THREE.BufferGeometry(); og.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); og.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); og.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); og.setIndex(sgn < 0 ? I.map((v, q) => q % 3 === 1 ? I[q + 1] : q % 3 === 2 ? I[q - 1] : v) : I); tmp.dispose(); par = F.G; }
      else if (!round) { const y0 = h * .15, edge = [[-.5, h - y0], [w + .5, h - y0]], N2 = 72, clip = []; for (let i = 0; i < N2; i++) { const a = i / N2 * TAU, c = [0, h * .5]; let lo = 0, hi = Math.max(w, h); for (let q = 0; q < 14; q++) { const m = (lo + hi) / 2; if (ddAt(c[0] + Math.cos(a) * m, c[1] + Math.sin(a) * m) > .12) lo = m; else hi = m; } clip.push([c[0] + Math.cos(a) * lo + A, h - (c[1] + Math.sin(a) * lo)]); }   // on the front panel: lace from the top, ending in a scalloped edge above the base
        mat = lm(placedLace(D.lace, w, h, edge, D.shape === 'box' || D.shape === 'envelope' || D.shape === 'wristlet' || D.shape === 'crossbody' || D.shape === 'tophandle' ? null : clip, [D.lace, D.shape, D.dim, 'b', D.closure, D.structure].join('|'))); og = overlayFrom(bodyMesh.geometry, (x, y) => [x / w + .5, y / h], null, .045); }
      else { mat = lm(laceTile(D.lace)); og = overlayFrom(bodyMesh.geometry, (x, y) => [x, y], null, .05); }
      if (og) { keepG(og); const m = new THREE.Mesh(og, mat); m.renderOrder = 1; par.add(m); } }
    /* flowers: three satin roses with a few satin leaves tucked under them, low on the side away from the initials (B4: roseGeo).
       V2: on a round bag they sit low on the right, clear of the cradling hand's fingers (up the left of its front) and the cord's ends */
    let flowerZone = null;
    if (D.flowers) { const Rm = clamp(h * .16, 1.5, 2.3), fl = [], onF = !!flapS, bx = onF ? -flapS.xf * .52 : round ? R0 * .5 : -xl * .5, by = onF ? Math.min(flapS.topY(bx) - Rm * 1.9, (flapS.edgeY(bx) + flapS.topY(bx)) / 2) : round ? h * .32 : Math.max(2.6, h * .3);
      const zAt = (x, y) => round ? prof(clamp(y / h, 0, 1), 0)[0] * dz * Math.sqrt(Math.max(.05, 1 - (x / prof(clamp(y / h, 0, 1), 0)[0]) ** 2)) : ((faceP(x, y) || [0, 0, C])[2] + (onF ? flapS.lift : 0));
      const roses = [[0, 0, Rm, .2, [[3.75, 1], [2.75, .82]]], [Rm * 1.6, -Rm * .72, Rm * .7, 1.1, [[-.55, .85]]], [Rm * 1.02, Rm * 1.22, Rm * .6, 2.3, [[1.05, .8]]]];
      for (const [dx, dy, R, rot, leaves] of roses) { const x = bx + dx, y = by + dy, z0 = zAt(x, y), at = [x, y, z0 + .05], zOf = (u, v) => zAt(u, v) - z0;
        for (const [a, s] of leaves) fl.push(leafGeo(R * 1.3 * s, R * .4 * s, a, [x + Math.cos(a) * R * .62, y + Math.sin(a) * R * .62, z0], zOf, .07, a * 3 + rot));
        fl.push(roseGeo(R, rot, at, zOf)); }
      const fm = new THREE.Mesh(keepG(flowerMesh(fl, (x, y, z) => off(onF ? 'flap' : 'G', x, y, z))), keepG(petalMat(D.colour))); (onF ? flapS.G : bodyMesh.parent).add(fm); flowerZone = [bx + Rm * .75, by + Rm * .2, Rm * 2.6]; }
    /* beads: a border that follows the edge, then a diamond lattice inside it. The spacing opens up rather than the pattern being cut short at the bead cap */
    info.beads = 0;
    if (D.beads !== 'none') { const kind = D.beads, pitch = { pearls: .66, beads: .36, crystals: .74, sequins: .5 }[kind], spK = { pearls: 1, beads: .62, crystals: 1.05, sequins: .8 }[kind], liftB = kind === 'sequins' ? .02 : kind === 'crystals' ? .01 : kind === 'pearls' ? .25 : .13, pts = [];
      const clear = (x, y) => !(initBox && initOnFlap === !!flapS && Math.abs(x - initBox[0]) < initBox[2] && Math.abs(y - initBox[1]) < initBox[3]) && !(flowerZone && Math.hypot(x - flowerZone[0], y - flowerZone[1]) < flowerZone[2]) && !(flapS && D.closure === 'clasp' && Math.hypot(x - flapS.at[0], y - flapS.at[1]) < 1.7);
      const walk = (line, pt, alt) => { let acc = 0, q = 0; for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); while (acc <= L) { const x = lerp(a[0], b[0], acc / L), y = lerp(a[1], b[1], acc / L); pt(x, y, alt && (q++ & 1) ? .55 : 1); acc += pitch * (alt ? .8 : 1); } acc -= L; } };
      let lattice, border = [];
      if (round) { const S = beadSurf, front = p => !(p[2] > 0 && !clear(p[0], p[1])), add = (thv, v, s) => { const p = S.surf(thv, v), n = S.surfN(thv, v); if (!front(p)) return; border.push({ p: V3(p).addScaledVector(n, liftB * s), n, s }); };
        for (const v of [.1, vc - .1]) { const r = prof(v, 0)[0], n = Math.round(TAU * r * (1 + dz) / 2 / pitch); for (let i = 0; i < n; i++) add(i / n * TAU, v, kind === 'pearls' && i & 1 ? .55 : 1); }
        lattice = sp => { const out = [], v0 = .17, v1 = vc - .17, rows = Math.max(1, Math.round((v1 - v0) * h / (sp * .866))), n = Math.max(6, Math.round(PI * w * (1 + dz) / 2 / sp)); for (let j = 0; j <= rows; j++) { const v = lerp(v0, v1, rows ? j / rows : 0); for (let i = 0; i < n; i++) { const t = (i + (j & 1 ? .5 : 0)) / n * TAU, p = S.surf(t, v), nn = S.surfN(t, v); if (front(p)) out.push({ p: V3(p).addScaledVector(nn, liftB), n: nn, s: 1 }); } } return out; }; }
      else { const F = flapS, lf = F ? F.lift : 0, add = (list, x, y, s) => { if (!clear(x, y)) return; const p = faceP(x, y, lf + liftB * s); if (!p) return; list.push({ p: V3(p), n: faceN(x, y), s }); }, m = .85;
        if (F) { const xi = F.xf - m, line = []; for (let q = 0; q <= 8; q++) { const y = lerp(F.topY(-xi), F.edgeY(-xi) + m, q / 8); if (y >= F.edgeY(-xi) + m) line.push([-xi, y]); } for (let q = 0; q <= 80; q++) { const x = lerp(-xi, xi, q / 80); line.push([x, Math.min(F.edgeY(x) + m, F.topY(x))]); } for (let q = 0; q <= 8; q++) { const y = lerp(F.edgeY(xi) + m, F.topY(xi), q / 8); line.push([xi, y]); }
          walk(line, (x, y, s) => add(border, x, y, s), kind === 'pearls');
          lattice = sp => { const out = []; for (let j = 0, y = F.tipY + m + sp * .9; y < h - 1.2; j++, y += sp * .866) for (let x = (j & 1 ? sp / 2 : 0); x < F.xf; x += sp) for (const sx of x ? [-1, 1] : [1]) { const xx = sx * x; if (Math.abs(xx) < xi - sp * .55 && y > F.edgeY(xx) + m + sp * .6 && y < F.topY(xx) - .2) add(out, xx, y, 1); } return out; }; }
        else { const N2 = 96, line = []; for (let i = 0; i <= N2; i++) { const a = i / N2 * TAU - PI / 2, c = [0, h * .5]; let lo = 0, hi = Math.max(w, h); for (let q = 0; q < 16; q++) { const mm = (lo + hi) / 2; if (ddAt(c[0] + Math.cos(a) * mm, c[1] + Math.sin(a) * mm) > 1.05) lo = mm; else hi = mm; } line.push([c[0] + Math.cos(a) * lo, c[1] + Math.sin(a) * lo]); }
          const yLim = slot === 'kiss' ? (D.shape === 'frame' ? h * .7 : h - clamp(h * .22, 2.2, 3.4)) - .2 : h; walk(line, (x, y, s) => { if (y < yLim) add(border, x, y, s); }, kind === 'pearls');
          lattice = sp => { const out = []; for (let j = 0, y = 1.05 + sp * .9; y < Math.min(h - 1, yLim); j++, y += sp * .866) for (let x = (j & 1 ? sp / 2 : 0); x < A; x += sp) for (const sx of x ? [-1, 1] : [1]) { const xx = sx * x; if (ddAt(xx, y) > 1.05 + sp * .6) add(out, xx, y, 1); } return out; }; } }
      let sp = lerp(3, .8, Math.pow(D.density, .7)) * spK, lat = lattice(sp); const want = border.length + lat.length; let guard = 0; while (border.length + lat.length > o.beads && guard++ < 40) { sp *= 1.08; lat = lattice(sp); }
      const all = border.concat(lat).slice(0, o.beads), n = all.length; info.beadsWanted = want; info.beads = n;
      if (n) { const mat = keepG(kind === 'pearls' ? pearlMat() : kind === 'crystals' ? new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .03, metalness: 1, flatShading: true, envMapIntensity: 2 }) : kind === 'sequins' ? new THREE.MeshStandardMaterial({ color: shade(D.colour, 1.12), roughness: .22, metalness: .8, envMapIntensity: 1.4, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ color: METALS[D.metal][1], roughness: .25, metalness: .9 }));
        const im = new THREE.InstancedMesh(BEAD_GEO[kind], mat, n), mt = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(), piv = V3(frontPar.userData.pivot || [0, 0, 0]);
        all.forEach((b, i) => { q.setFromUnitVectors(up, b.n); if (kind === 'sequins') q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(.12 * Math.sin(i * 12.9), 0, .12 * Math.cos(i * 7.3)))); sc.setScalar(b.s); mt.compose(b.p.clone().sub(round ? new THREE.Vector3() : piv), q, sc); im.setMatrixAt(i, mt); }); (round ? G : frontPar).add(im); } }
    /* gather what was collected: trims and bindings, metal, thread */
    const trimM = handCaps ? keepG(clothMat(flapKind, D.colour, THREE.DoubleSide, .93, true)) : M.trim;
    for (const key in trimAcc) { const tm = cloth(Object.assign(mxJoin(trimAcc[key]), { cm: true }), trimM, groups[key]); if (handCaps) tm.geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(tm.geometry.attributes.position.count * 3).fill(1), 3)); }
    if (handCaps) { G.updateMatrixWorld(true); const iG = G.matrixWorld.clone().invert(); G.traverse(m => { if (m.isMesh && !m.isInstancedMesh && m.material !== HAND_MAT && m.geometry.attributes.color) contactShade(m.geometry, iG.clone().multiply(m.matrixWorld), handCaps); }); }
    for (const key in metalAcc) groups[key].add(new THREE.Mesh(keepG(bakedGeo(metalAcc[key])), M.metal));
    for (const key in stitchAcc) { const a = stitchAcc[key], im = new THREE.InstancedMesh(STITCH_GEO, M.thread, a.length); a.forEach((m, i) => im.setMatrixAt(i, m)); groups[key].add(im); info.stitches = (info.stitches || 0) + a.length; }
    return { group: G, info }; }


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
  const PHONE_MAT = new THREE.MeshStandardMaterial({ color: '#2a2a2e', roughness: .35, metalness: .3 }), LIP_MAT = new THREE.MeshStandardMaterial({ color: '#d9b36a', roughness: .25, metalness: 1 });
  function designs() { return UI.view === 'copies' ? SPECS : SPECS.slice(0, 1); }
  function build() {
    for (const x of bin) x.dispose?.(); bin = []; root.clear(); mirrorRoot.clear(); maskRoot.clear(); const Ds = designs(), n = Ds.length, mode = UI.view === 'hand' ? 'hand' : 'stand', open = UI.open ? 1 : 0, infos = [], groups = [];
    for (const D of Ds) { const b = buildBag(D, { open, mode, beads: Math.floor(BEAD_CAP / n) }, bin); infos.push(b.info); groups.push(b.group); }
    const i0 = infos[0], [w, , d] = Ds[0].dim, cols = n <= 4 ? n : Math.ceil(n / 2), sx = Math.max(w + 8, 2 * (i0.right || 0) + 3), sz = d + (i0.front || d / 2) + 9;
    groups.forEach((g, i) => { const r = Math.floor(i / cols), c = i % cols, inRow = Math.min(cols, n - r * cols); g.position.set((c - (inRow - 1) / 2) * sx, infos[i].lift || 0, -r * sz); if (mode === 'stand') g.rotation.y = n > 1 ? 0 : -.0; root.add(g);
      if (mode === 'stand') { const fx = { halfmoon: .34, frame: .72, pouch: .8, bucket: .86 }[Ds[0].shape] || .98, fz = infos[i].footD || d;
        const c = new THREE.Mesh(shadowGeo, contactMat); c.scale.set(w * fx * 2, 1, fz * 2 + .6); c.position.set(g.position.x, .02, g.position.z); c.renderOrder = 2;
        const p = new THREE.Mesh(shadowGeo, poolMat); p.scale.set(w * 2.3, 1, d * 2.4 + 9); p.position.set(g.position.x + 1.5, .015, g.position.z + 1.2); p.renderOrder = 1; root.add(p, c); } });
    let left = 0;
    if (mode === 'stand' && UI.things && n === 1) {   // what fits inside, drawn beside the bag at real size
      const x0 = -(i0.xl + 5.5), [pl, pw2, pt] = THINGS[0][1], ph = new THREE.Mesh(new THREE.BoxGeometry(pw2, pl, pt), PHONE_MAT); ph.position.set(x0, pl / 2 + .02, 0); ph.rotation.x = -.06; bin.push(ph.geometry);
      const lp = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, THINGS[1][1][0], 20), LIP_MAT); lp.position.set(x0 - 6, THINGS[1][1][0] / 2, 1.5); bin.push(lp.geometry); root.add(ph, lp); left = -x0 + 6 + 3; }
    floorG.visible = mode === 'stand';
    if (mode === 'stand') { const rows = Math.ceil(n / cols), halfW = Math.max((cols - 1) / 2 * sx + Math.max(i0.xl + 5, (i0.right || 0) + 1), left, 15), front = Math.max(i0.front || 0, d / 2) + 5.5, back = (rows - 1) * sz + d / 2 + 3.5, pd = front + back, pz = (front - back) / 2;
      const shp = rrShape(halfW, pd / 2, Math.min(3, pd * .25)), bodyG = new THREE.ExtrudeGeometry(shp, { depth: 6, bevelEnabled: false, curveSegments: 12 }).rotateX(-PI / 2).translate(0, -6, pz), topG = new THREE.ShapeGeometry(shp, 12).rotateX(-PI / 2).translate(0, .002, pz);
      bin.push(bodyG, topG); const top = new THREE.Mesh(topG, TOP_MAT); top.renderOrder = -2; root.add(new THREE.Mesh(bodyG, [HIDE_MAT, STAND_MAT]), top); maskRoot.add(new THREE.Mesh(topG, MASK_MAT));
      for (const g of groups) mirrorRoot.add(g.clone()); 
      shadow.scale.set(halfW * 3.1, 1, pd * 1.9); shadow.position.set(0, FLOOR + .02, pz); const bs = n > 1 ? 1.5 : 1; BRAND.mesh.scale.setScalar(bs); BRAND.mesh.position.set(0, FLOOR + .04, pz + pd / 2 + 2 + BRAND.Dd * bs / 2); }
    root.updateMatrixWorld(true); built.infos = infos; built.box = new THREE.Box3().setFromObject(root);
    if (mode === 'stand') { built.box.min.y = FLOOR; built.box.max.z = Math.max(built.box.max.z, BRAND.mesh.position.z + BRAND.Dd * BRAND.mesh.scale.x / 2); }
    dirty = true; }
  function frame(anim) { const b = built.box, ct = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3()).length() / 2;
    let az = UI.view === 'copies' ? .3 : UI.view === 'hand' && built.infos && built.infos[0] && built.infos[0].thumbSide ? -.6 : .5,   // B4: a handle held is seen from the thumb's side, so the thumb shows (V2: further round, so all of it does)
      el = UI.view === 'copies' ? .42 : UI.view === 'hand' ? .1 : .24; if (UI.open) el = Math.max(el, .62);
    if (UI.cam === 'front') { az = 0; el = .1; } else if (UI.cam === 'side') { az = PI / 2; el = .1; } else if (UI.cam === 'back') { az = PI - .35; el = .2; }
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), half = camera.fov * PI / 360, lim = Math.min(half, Math.atan(Math.tan(half) * camera.aspect)), dist = r / Math.sin(lim) * .98, to = ct.clone().addScaledVector(dir, dist);
    controls.minDistance = dist * .3; controls.maxDistance = dist * 2;
    if (!anim) { camera.position.copy(to); controls.target.copy(ct); controls.update(); camAnim = null; } else camAnim = { t0: performance.now(), p0: camera.position.clone(), g0: controls.target.clone(), p1: to, g1: ct }; dirty = true; lastAct = performance.now(); }
  function resize() { const box = canvas.parentElement || canvas, w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); if (SPECS.length) frame(false); else dirty = true; }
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
  let shown = false;
  resize();
  raf = requestAnimationFrame(tick);
  document.fonts?.load('italic 600 100px "Playfair Display"').then(() => { if (!gone && SPECS.length) build(); }, () => {});
  return {
    show(specs, view = {}) {
      const was = UI.view + '|' + UI.open + '|' + UI.cam + '|' + SPECS.length + '|' + (SPECS[0] && SPECS[0].shape) + '|' + (SPECS[0] && SPECS[0].dim.join());
      SPECS = specs.slice(); Object.assign(UI, view);
      build();
      const now = UI.view + '|' + UI.open + '|' + UI.cam + '|' + SPECS.length + '|' + (SPECS[0] && SPECS[0].shape) + '|' + (SPECS[0] && SPECS[0].dim.join());
      if (now !== was || !shown) frame(shown && !opts.still && !opts.reduced);
      shown = true;
      lastAct = performance.now();
      if (opts.still) { draw(); dirty = false; }
      opts.onReady?.();
    },
    setFloorPrint(print) { BRAND.paintPrint(print); },
    setLabelLogo(logo) { const c = labelTex.image; try { paintLabel(c.getContext('2d'), c.width, c.height, logo); } catch { paintLabel(c.getContext('2d'), c.width, c.height, null); } labelTex.needsUpdate = true; dirty = true; if (opts.still && SPECS.length) { draw(); dirty = false; } },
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
