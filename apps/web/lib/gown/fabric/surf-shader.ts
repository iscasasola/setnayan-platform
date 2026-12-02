/**
 * 👗 gown/fabric/surf-shader — the cloth's surface up close, in the light (Carmina B1, prototype `_fabrics.html` round 3,
 * `SURF_GLSL`, `surfShader`, extracted verbatim; specs PR #11). It runs after the v207 feel shader on the same material and
 * reads its names (`flType`, `flGl`, `flSee`, `vCz`, `vRest`, `vRestN`). What it adds, per fabric, with the same three lights:
 * the weave's relief and shine from the tile (levels 1 and 2 only: `SN_BLD`), the satins' lustre band balanced so the
 * mean colour stays v213's, taffeta's tinted glints, sequin discs, velvet's nap, the sheers' thread and gap, the lace
 * motifs, and in Studio the even room fill in place of part of the hemisphere fill. No light, no shadow map, no pass.
 * The contact shade, the strap shade and the leg seen through thin cloth (`snAoK`, `snStrap`, `snSeeK`) are on from Gown
 * Maker part 3; their inputs are worked out in surf-effects. The other cloths (veil, illusion tulle, sheer sleeves, the
 * overlay, a sheer cape, accent straps) run this same patch without `o.gown` (stage `adoptGownSurf`).
 */
export type GownShaderSource = { uniforms: Record<string, { value: unknown }>; vertexShader: string; fragmentShader: string };

export const GOWN_SURF_GLSL = `#ifndef SN_BLD
#define SN_BLD 2
#endif
uniform float snLvl; uniform float snS, snPxK, snHemiK, snEnvD, snAoK, snStrapR, snSeeK, snMotifRep, snMotifK; uniform sampler2D snMotif; uniform vec2 snFade; uniform vec4 snStrap[4]; uniform vec3 snLegA[4], snLegB[4]; uniform float snLegR[4]; uniform vec3 snCam; uniform float snLegTop;
#ifdef USE_NORMALMAP
uniform mat3 normalMapTransform;
#endif
vec2 snJit(vec2 uv, vec2 j) {   // Carmina pass: each repeat of the tile is shifted by a random whole number of weave repeats (j: one weave repeat as a share of the tile; 0 = off). The threads run on unbroken; only the slubs, kinks and fibre tips change, so the eye finds no grid
  if (j.x <= 0.0) return uv; vec2 c = floor(uv), h = fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)))) * 43758.5453); return uv + floor(h / j) * j; }
#if __VERSION__ >= 300
#define snTex(t, p, gx, gy) textureGrad(t, p, gx, gy)
#define snTexL(t, p, gx, gy) textureLod(t, p, max(0.0, log2(max(length(gx), length(gy)) * 512.0)))
#else
#define snTex(t, p, gx, gy) texture2D(t, p)
#define snTexL(t, p, gx, gy) texture2D(t, p)
#endif
vec4 snSeq(vec2 q) {   // Carmina round 2 · sequins worked out per disc (no tile, so no tile seam and no repeat): q in mm on the cloth. 5 mm discs, 5.1 mm apart, rows 3.19 mm, every other row half a disc over;
  // the higher row lies on top (sewn at the top, hanging down). Each disc has its own random tilt from its row and column (~9° spread, 22° max) and leans 5° out at its lower edge. Returns slope.xy, shine (-1 disc, +1 mesh or hole), 1
  float PX = 5.1, PY = 3.1875, jb = floor(q.y / PY);
  for (int k = 1; k >= -1; k--) { float j = jb + float(k), par = mod(j, 2.0), i = floor(q.x / PX - 0.5 * par + 0.5); vec2 d = q - vec2((i + 0.5 * par) * PX, (j + 0.5) * PY); float r = length(d);
    if (r < 2.5) { if (r < 0.45) return vec4(0.0, 0.0, 1.0, 1.0); vec3 h = fract(vec3(i, j, i + j) * vec3(0.1031, 0.1030, 0.0973)); h += dot(h, h.yzx + 33.33); vec4 g = fract((h.xxyz + h.yzzx) * h.zyxy);
      vec2 tl = clamp((g.xy + g.zw - 1.0) * 0.38, -0.38, 0.38); return vec4(tan(tl.x), tan(tl.y) - 0.0875, -1.0, 1.0); } }
  return vec4(0.0, 0.0, 1.0, 1.0); }
`;

/** Patch one material's shader (prototype `surfShader`): `P` and `NR` name the varyings holding the cloth's rest position and normal (model units). */
export function gownSurfShader(sh: GownShaderSource, P: string, NR: string, o: { gown?: boolean; fill?: boolean }, U: Record<string, { value: unknown }>): void {   // P / NR: the varyings holding the cloth's rest position and rest normal (model units) · o.gown: the gown's own shader (contact shade, leg shadow, light character) · o.fill: the fill swap (cloth with the room reflection)
  const ao = !!o.gown; Object.assign(sh.uniforms, U); let f = sh.fragmentShader;
  if (ao) { sh.vertexShader = 'attribute float snAO;\nvarying float vSnAo;\nvarying vec3 vSnP;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vSnAo = snAO; vSnP = transformed;`); f = 'varying float vSnAo;\nvarying vec3 vSnP;\n' + f; }   // part 3: the camera in the cloth's own units is a uniform (snCam, set once a frame), not a matrix inverse per vertex
  f = GOWN_SURF_GLSL + f;
  f = f.replace('#include <roughnessmap_fragment>', `#undef USE_ROUGHNESSMAP
  #include <roughnessmap_fragment>
  vec2 snDH = vec2(0.0); float snMot = 0.0, snDisc = 0.0, snLaceK = 0.0, snOccV = 1.0, snGrain = 1.0, snFadeV = 0.0, snCov = 1.0, snMu = 1.0;
  #ifdef USE_NORMALMAP
  { vec3 pm = ${P} * snS;
  #if SN_BLD > 0
  vec3 px = dFdx(pm), py = dFdy(pm);   // sequins (normalScale.y < 0) hand over to the far sparks sooner: the discs show while each is ~10 px or more
    float mmPx = max(length(px), length(py)) * 1000.0 * snPxK * (normalScale.y < 0.0 ? 4.0 : 1.0), fade = 1.0 - smoothstep(snFade.x, snFade.y, mmPx);   // full on up close, gone at full-body distance
  #endif
    if (normalMapTransform[2][1] < -0.5 && snMotifRep > 0.0) { vec3 mw = pow(abs(normalize(${NR})), vec3(4.0)); mw /= (mw.x + mw.y + mw.z + 1e-5); mw = snLvl < 1.5 ? step(max(mw.x, max(mw.y, mw.z)), mw) : max(mw - 0.06, 0.0); mw /= (mw.x + mw.y + mw.z + 1e-5); snLaceK = 1.0;   // lace: where the motifs lie (seen at every distance: from afar the pattern IS the lace)
      if (mw.x > 0.0) snMot += mw.x * texture2D(snMotif, pm.zy * snMotifRep).b; if (mw.y > 0.0) snMot += mw.y * texture2D(snMotif, pm.xz * snMotifRep).b; if (mw.z > 0.0) snMot += mw.z * texture2D(snMotif, pm.xy * snMotifRep).b; }
  #if SN_BLD > 0
    if (fade > 0.002 && snLvl > 0.5) { const bool lite = SN_BLD == 1; vec3 nw = pow(abs(normalize(${NR})), vec3(4.0)); nw /= (nw.x + nw.y + nw.z + 1e-5); nw = lite ? step(max(nw.x, max(nw.y, nw.z)), nw) : max(nw - 0.06, 0.0); nw /= (nw.x + nw.y + nw.z + 1e-5);   /* Carmina round 2 · the lighter level (half-body) reads one projection with a plain mip look-up */ /* Carmina pass (speed): a projection under 6 % is dropped, so most pixels read one tile, not three */ vec2 rp = vec2(normalMapTransform[0][0], normalMapTransform[1][1]);   // tiles per metre: across (x, z) and down (y), so warp runs down the cloth
      vec2 gq = rp * (lite ? 1.6 : 2.1), jt = vec2(normalMapTransform[2][0], normalMapTransform[2][1]); vec4 ta = vec4(0.5, 0.5, 0.5, 1.0), tb = ta, td = ta; bool sq = normalScale.y < 0.0;
      if (sq) { vec4 qa = vec4(0.0, 0.0, 1.0, 1.0), qb = qa, qd = qa; 
        #if SN_BLD == 1
        if (nw.x > 0.0) qa = snSeq(pm.zy * 1000.0); else if (nw.y > 0.0) qb = snSeq(pm.xz * 1000.0); else qd = snSeq(pm.xy * 1000.0);
        #else
        if (nw.x > 0.0) qa = snSeq(pm.zy * 1000.0); if (nw.y > 0.0) qb = snSeq(pm.xz * 1000.0); if (nw.z > 0.0) qd = snSeq(pm.xy * 1000.0);
        #endif
          // sequins: exact slopes, per disc
        ta = vec4(qa.xy * 0.5 + 0.5, qa.z * 0.5 + 0.5, 1.0); tb = vec4(qb.xy * 0.5 + 0.5, qb.z * 0.5 + 0.5, 1.0); td = vec4(qd.xy * 0.5 + 0.5, qd.z * 0.5 + 0.5, 1.0); }
      #if SN_BLD == 1
      else { if (nw.x > 0.0) ta = snTexL(normalMap, snJit(pm.zy * rp, jt), px.zy * gq, py.zy * gq); else if (nw.y > 0.0) tb = snTexL(normalMap, snJit(pm.xz * rp, jt), px.xz * gq, py.xz * gq); else td = snTexL(normalMap, snJit(pm.xy * rp, jt), px.xy * gq, py.xy * gq); }
      #else
      else { if (nw.x > 0.0) ta = snTex(normalMap, snJit(pm.zy * rp, jt), px.zy * gq, py.zy * gq); if (nw.y > 0.0) tb = snTex(normalMap, snJit(pm.xz * rp, jt), px.xz * gq, py.xz * gq); if (nw.z > 0.0) td = snTex(normalMap, snJit(pm.xy * rp, jt), px.xy * gq, py.xy * gq); }   // filtered a little wider than a pixel: threads finer than ~1.6 px blend instead of beating into moiré
      #endif
      vec2 sa = ta.rg * 2.0 - 1.0, sb = tb.rg * 2.0 - 1.0, sd = td.rg * 2.0 - 1.0;   // the surface's slope along each projection's own two directions
      float lb = smoothstep(0.5, 0.85, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)));   // Carmina round 2 · light colours (ivory, white, champagne): the tone curve flattens their shading, so their relief is lifted to read the same as on a mid-tone
      float k = (sq ? 1.0 : abs(normalScale.x) * (1.0 + 1.4 * lb)) * fade;   // height change across one pixel (metres) = slope × how far the pixel steps along that direction
      snDH = k * vec2(nw.x * dot(sa, px.zy) + nw.y * dot(sb, px.xz) + nw.z * dot(sd, px.xy), nw.x * dot(sa, py.zy) + nw.y * dot(sb, py.xz) + nw.z * dot(sd, py.xy));
      float rv = (nw.x * ta.b + nw.y * tb.b + nw.z * td.b) * 2.0 - 1.0, ra = abs(normalScale.y) * fade;
      if (normalScale.y < 0.0) { snDisc = (1.0 - smoothstep(0.2, 0.6, rv)) * fade; roughnessFactor = mix(roughnessFactor, mix(0.1, 0.85, smoothstep(0.2, 0.6, rv)), fade); snGrain = 1.0; }   // sequins up close: each disc a smooth mirror (it flashes only when it faces the light), the mesh rough; from afar the tilts average into the card's own roughness
      else { roughnessFactor *= 1.0 + ra * rv; snGrain = 1.0 - 1.2 * ra * rv; }   // where the floats lie smoother the shine is a touch stronger
      snFadeV = fade; snCov = nw.x * ta.a + nw.y * tb.a + nw.z * td.a; if (snLaceK > 0.5) snCov = mix(snCov, 1.0, smoothstep(0.3, 0.85, snMot));   /* lace: dense motif thread covers the net's holes (they are not shaded inside a motif) */   // thread (1) or gap (0) here (the sheers) · the cavity shade (the opaque cloths)
      ${ao ? `if (!sq) { float mA = textureLod(normalMap, vec2(0.5), 16.0).a, mk = snLaceK > 0.5 ? smoothstep(0.3, 0.85, snMot) : 0.0;   /* Carmina round 3 · the tile's own average (its last mip): the shade is measured from it, so a crown lightens as much as a groove darkens and the cloth keeps v213's colour on average */
        if (flSee < 0.5) diffuseColor.rgb = pow(max(diffuseColor.rgb, vec3(1e-4)), vec3(1.0 + (mA - snCov) * fade * (1.0 + 2.5 * lb)));   /* opaque: the groove between yarns in its own shade; a power, not a grey mix, so ivory deepens to cream, never to grey */
        else { float e = (mA - snCov) * 0.6 * fade * (1.0 - mk); diffuseColor.rgb = pow(max(diffuseColor.rgb, vec3(1e-4)), vec3(1.0 + e * (1.0 + 1.5 * lb))); } }   /* sheer: thread a touch lighter, gap a touch deeper, the same amount each way (round 2 lifted an ivory thread 3× harder than it darkened the gap: the cloth went white) · inside a lace motif: the gown's own colour */` : ''}
      #if SN_BLD == 2
      if (!lite && jt.y < -0.5 && snMotifRep > 0.0) { vec2 mg = vec2(snMotifRep) * 1.2; vec4 ma = vec4(0.5), mb = ma, md = ma; if (nw.x > 0.0) ma = snTex(snMotif, pm.zy * snMotifRep, px.zy * mg, py.zy * mg); if (nw.y > 0.0) mb = snTex(snMotif, pm.xz * snMotifRep, px.xz * mg, py.xz * mg); if (nw.z > 0.0) md = snTex(snMotif, pm.xy * snMotifRep, px.xy * mg, py.xy * mg);
        vec2 qa = ma.rg * 2.0 - 1.0, qb = mb.rg * 2.0 - 1.0, qd = md.rg * 2.0 - 1.0; float km = snMotifK * fade;   // the cord and the dense thread of each motif stand up off the net
        snDH += km * vec2(nw.x * dot(qa, px.zy) + nw.y * dot(qb, px.xz) + nw.z * dot(qd, px.xy), nw.x * dot(qa, py.zy) + nw.y * dot(qb, py.xz) + nw.z * dot(qd, py.xy)); }
      #endif
      #if __VERSION__ >= 300
      snMu = textureLod(normalMap, vec2(0.5), 12.0).a;   // the weave's cover factor: the tile's own average (its last mipmap)
      #endif
    }
  #endif
  }
  #endif`);
  f = f.replace('#include <normal_fragment_maps>', `#undef USE_NORMALMAP_TANGENTSPACE
  #include <normal_fragment_maps>
  #if SN_BLD > 0
  if (snDH.x != 0.0 || snDH.y != 0.0) { vec3 sSx = dFdx(-vViewPosition), sSy = dFdy(-vViewPosition), sR1 = cross(sSy, normal), sR2 = cross(normal, sSx); float sDet = dot(sSx, sR1) * faceDirection;
    normal = normalize(abs(sDet) * normal - sign(sDet) * (snDH.x * sR1 + snDH.y * sR2)); }
  #endif`);
  if (o.fill) f = f.replace('#include <lights_fragment_maps>', `irradiance *= snHemiK;   // the hemisphere fill, lowered: the soft room light below takes its place
  #include <lights_fragment_maps>
  #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
  iblIrradiance *= snEnvD / max(envMapIntensity, 1e-4);   // the room's fill: the same for every fabric (only its reflection follows the card)
  #endif`);
  if (ao) f = f.replace('#include <color_fragment>', `#include <color_fragment>
  if (snSeeK > 0.0 && vCz > -50.0) { vec3 od = vSnP - snCam; float t0 = length(od); od /= max(t0, 1e-5); float sh = 0.0;   // thin, unlined cloth: her leg behind it shows as a faint shadow (one layer, no cut-out)
    if (vSnP.y < snLegTop || od.y < 0.0)   // part 3 (speed): above her legs, an eye ray that rises behind the cloth can never reach them
    for (int i = 0; i < 4; i++) { vec3 a = snLegA[i], u = snLegB[i] - a, w = snCam - a; float A = dot(u, u), Bv = dot(u, od), E = dot(od, w), D = dot(u, w), den = A - Bv * Bv;
      float sg = den > 1e-8 ? clamp((D - E * Bv) / den, 0.0, 1.0) : 0.0, t = max(t0 + 0.002, sg * Bv - E); sg = clamp((D + t * Bv) / max(A, 1e-8), 0.0, 1.0);
      vec3 q = w + t * od - sg * u; sh = max(sh, 1.0 - smoothstep(0.65, 1.15, length(q) / snLegR[i])); }
    diffuseColor.rgb *= 1.0 - snSeeK * sh; }`);
  f = f.replace('#include <aomap_fragment>', `#include <aomap_fragment>
  { float snOcc = 0.0;
    ${ao ? 'if (vCz > -50.0) snOcc += snAoK * vSnAo;   // the gown\'s own cloth (sleeves and trims carry no rest shape of their own)' : ''}
    if (snStrap[0].w > 0.0) for (int i = 0; i < 4; i++) if (snStrap[i].w > 0.0) { vec3 d = ${P} - snStrap[i].xyz; snOcc += snStrap[i].w * exp(-dot(d, d) / (snStrapR * snStrapR)); }   // the soft shade where a strap meets the bodice
    snOcc = 1.0 - clamp(snOcc, 0.0, 0.6); snOccV = snOcc; reflectedLight.indirectDiffuse *= snOcc; reflectedLight.indirectSpecular *= mix(1.0, snOcc, 0.6); { float svR = smoothstep(0.0, 0.14, abs(dot(normal, normalize(vViewPosition)))); reflectedLight.indirectSpecular *= svR; reflectedLight.directSpecular *= svR; }   /* Carmina round 3: the last few degrees before a fold's silhouette reflect nothing; there the room's grazing reflection drew a one-pixel white hairline along every fold edge (taffeta rose) */
    #ifdef USE_SHEEN
    sheenSpecularIndirect *= snOcc;
    #endif
  }`);
  f = f.split('outgoingLight += mix(vec3(1.0), dc, 0.4) * sp * flGl').join('outgoingLight += mix(vec3(1.0), dc, 0.4) * sp * snGrain * flGl');
  f = f.split('* dsk;').join('* dsk * (1.0 - snFadeV);').split('float fadeK = 1.0;').join('float fadeK = 1.0 - snFadeV;');   // sequins up close: the discs themselves flash (their tile), the far sparks step aside   // satin: its long highlight along the grain breaks into the floats' faint streaks
  const j = f.lastIndexOf('#include <opaque_fragment>'); f = f.slice(0, j) + `if (snFadeV > 0.0 && diffuseColor.a > 0.001 && diffuseColor.a < 0.999 && snMu < 0.999) { float a = diffuseColor.a, k = min(a / max(snMu, 1e-3), (1.0 - a) / max(1.0 - snMu, 1e-3));   // open weave up close: thread opaque, gap clear; averaged over the weave it is exactly today's opacity
    diffuseColor.a = mix(a, clamp(a + (snCov - snMu) * k, 0.0, 1.0), snFadeV); }
  if (snLaceK > 0.5) { diffuseColor.a = mix(diffuseColor.a, max(diffuseColor.a, 0.96), smoothstep(0.3, 0.85, snMot));   /* only dense thread is solid: a motif's half-tone ground stays net */ { float lbL = smoothstep(0.5, 0.85, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))); outgoingLight *= mix(0.84 + 0.1 * lbL, 1.08 - 0.1 * lbL, smoothstep(0.3, 0.85, snMot)); } }   /* a light colour's motif is not lifted (ivory lace stays ivory, never white) */   // the net between the motifs reads a shade deeper (the lining shows through it)   // lace: a motif is dense, flat thread (solid on the net); the net between keeps its holes
  ` + (ao ? `{ vec3 V = normalize(vViewPosition), Nn = normal; float nv = clamp(dot(Nn, V), 0.0, 1.0), rimF = pow(1.0 - nv, 3.0), sp2 = 0.0, lus = 0.0, lusB = 0.0, glB = 0.0; vec3 dcc = diffuseColor.rgb;   // the light's character per fabric (the same three lights, nothing added)
    #if NUM_DIR_LIGHTS > 0
    if (flType < 3.5 || snDisc > 0.0) {   // Carmina round 2 (speed): only the fabrics that use the lights here pay for the loop
    vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), Ta = cross(upV, Nn); float tl = length(Ta); Ta /= max(tl, 1e-3);
    for (int i = 0; i < NUM_DIR_LIGHTS; i++) { vec3 Ld = directionalLights[i].direction, Hh = normalize(Ld + V); float nl = clamp(dot(Nn, Ld), 0.0, 1.0), nh = clamp(dot(Nn, Hh), 0.0, 1.0), lc = min(1.5, length(directionalLights[i].color)), th = dot(Ta, Hh), gS = smoothstep(0.6, 0.85, flGl);
      if (flType < 1.5) { sp2 += pow(max(0.0, 1.0 - th * th), mix(50.0, 240.0, gS)) * smoothstep(0.0, 0.3, nl) * lc * mix(0.0, 0.2, gS) * smoothstep(0.2, 0.5, tl); float bS = max(0.0, 1.0 - th * th) * smoothstep(0.0, 0.35, nl) * min(lc, 1.0) * smoothstep(0.2, 0.5, tl); lus = max(lus, pow(bS, 5.0)); lusB = max(lusB, bS); }   /* satin: a narrow white core down each fold · duchess (less gloss): no white core; Carmina round 3: its lustre is the broad band below */   // satin: a narrow bright core down each fold · duchess (less gloss): broader, softer, deeper
      else if (flType < 2.5) { lus = max(lus, pow(nh, 6.0) * nl * min(lc, 1.0)); lusB = max(lusB, nh * nl * min(lc, 1.0)); }   /* mikado: a broad, dull sheen (Carmina round 3: in its own colour, below; added as white it washed a mid-tone out) */   // mikado: a broad, dull sheen
      else if (flType < 3.5) { sp2 += pow(nh, 90.0) * nl * lc * 0.3 * (1.0 - smoothstep(0.08, 0.3, length(fwidth(Nn)))); glB = max(glB, pow(nh, 8.0) * nl * min(lc, 1.0)); }   /* Carmina round 3: not on a crease (the normal turns within a pixel there, so the glint drew a bright hairline along the fold) */   // taffeta: crisp glints where the broken folds turn to the light
      if (snDisc > 0.0) sp2 += snDisc * pow(nh, 900.0) * nl * lc * 6.0; }   // sequins up close (Carmina pass): a disc whose own tilt faces this light flashes whole and hard; its neighbours, tilted away, stay quiet
    }
    #endif
    if (flType < 2.5) { float gSo = smoothstep(0.6, 0.85, flGl), lbS = smoothstep(0.5, 0.85, dot(dcc, vec3(0.3, 0.59, 0.11))), kL = flType > 1.5 ? 0.22 + 0.06 * lbS : mix(0.35, 0.15, gSo) + 0.25 * lbS;   // Carmina round 3 · the satins' lustre: a broad band across each fold, in the cloth's own colour
      outgoingLight *= 1.0 + kL * (clamp(lus, 0.0, 1.0) - (flType > 1.5 ? 0.286 : 0.305) * 2.5 * clamp(lusB, 0.0, 1.0)); }   /* balanced locally against a broad lobe of the same light (the lobes' areas: 0.305 satin, 0.286 mikado), so it is as much deeper beside the band as brighter in it, at any distance */   /* duchess: wide, soft and deep (strong band, no white core) · satin: its white core plus a light band; on ivory the cloth away from the band sits a shade deeper, so the band reads (white cannot get whiter) · brighter in the band, deeper beside it: the average stays */
    if (snDisc > 0.0) { float fl = pow(clamp(dot(Nn, V), 0.0, 1.0), 1400.0); sp2 += snDisc * fl * 2.5; outgoingLight *= mix(1.0, mix(0.86, 0.97, smoothstep(0.45, 0.85, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)))), snDisc * (1.0 - fl));
      { float lo = dot(outgoingLight, vec3(0.3, 0.59, 0.11)), ld = max(dot(dcc, vec3(0.3, 0.59, 0.11)), 1e-3); outgoingLight = mix(outgoingLight, lo * dcc / ld, 0.6 * snDisc * (1.0 - fl)); } }   // Carmina round 2 · a quiet disc mirrors the room through its own coloured film: ivory sequins read ivory, not grey (the same brightness, the cloth's own hue)   // and the few that face the eye catch the room; the rest sit a shade deeper, so the flashes read
    { float lbC = smoothstep(0.5, 0.85, dot(dcc, vec3(0.3, 0.59, 0.11))); outgoingLight *= 1.0 - (flType < 1.5 ? 0.26 * smoothstep(0.6, 0.85, flGl) * clamp(lus, 0.0, 1.0) : (flType > 2.5 && flType < 3.5 ? 0.35 * clamp(glB, 0.0, 1.0) : 0.0)) * (1.0 - lbC); }   /* Carmina round 3 · the white highlights below add about 15–20% light on average (satin core, taffeta glints): the cloth around them (a broad lobe of the same light) gives the same back, so its mean colour stays v213's at any distance (a mid-tone only: on ivory the highlight clips and adds nothing) */
    outgoingLight += mix(vec3(1.0), dcc, flType > 2.5 && flType < 3.5 ? 0.7 : (flType < 1.5 ? 0.55 : 0.4)) * sp2 * snGrain;   /* Carmina round 3: taffeta's glints carry the cloth's colour (a white glint washed rose out), satin's core a little more too */
    if (flType > 3.5 && flType < 4.5) outgoingLight += dcc * rimF * 0.06;   // crepe and the matte cloths: only a faint glow at grazing angles
    else if (flType > 5.5 && flType < 6.5) outgoingLight += mix(vec3(1.0), dcc, 0.5) * pow(1.0 - nv, 3.0) * 0.17;   // organza, piña, jusi: glassy edges
    else if (flType > 4.5 && flType < 5.5) outgoingLight += mix(dcc, vec3(1.0), 0.35) * pow(1.0 - nv, 3.0) * 0.14;   // Carmina round 2 · chiffon, georgette: the edge glow (seen edge-on, the light crosses many threads and scatters back)
    else if (flType > 7.5) { vec3 upN = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), dT = upN - Nn * dot(upN, Nn); float nap = dot(V, dT / max(length(dT), 1e-3));   // velvet's nap: the pile is brushed down the cloth; seen down the pile (from above) it is paler and shinier, seen against it (from below) deeper and richer
      outgoingLight *= 1.0 + 0.16 * clamp(nap * 1.6, -1.0, 1.0); float vg = pow(1.0 - nv, 2.2); outgoingLight *= mix(0.9, 1.0, pow(1.0 - nv, 1.3)); outgoingLight += mix(dcc, vec3(1.0), 0.15) * vg * 0.22 * snOccV; } }   // velvet (Carmina pass): a soft face, the pile glowing toward the silhouette (fibres seen side-on catch the light), shaded in the folds
  ` : '') + f.slice(j);
  sh.fragmentShader = f; }
