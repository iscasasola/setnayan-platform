'use client';

/**
 * Shared, READ-ONLY 3D renderers for the couple's placed VENUE FIXTURES —
 * everything on the seat-plan canvas that isn't a guest table: the 10
 * VENUE_OBJECT_CATALOG kinds (arch / buffet / bar / cake & gift & registration
 * tables / photo booth / lounge / LED wall / greenery), vendor BOOTHS
 * (event_floor_booths), wayfinding SIGNS (event_floor_signs) and the cocktail /
 * waiting ROOM (event_floor_plan.cocktail_*).
 *
 * One module, three call sites (owner 2026-06-26 "make full use of this so our
 * edit is not just a seat plan"): the couple 3D lab, the homepage 3D-Plan demo,
 * and the public guest venue explorer. Each passes its own `Lab3DPalette`, so a
 * Wave-2 mood-board recolour picks the fixtures up automatically — the same
 * discipline the shared `TableMesh` follows.
 *
 * Tasteful low-poly primitives on purpose (the demo is a homepage overlay; the
 * guest walk runs on phones): boxes / cylinders / cones, no fetched assets
 * (the cocktail floor shares the procedural roughness map only), no troika
 * text (so nothing fetches a font at runtime). Labels are color-coded panels the
 * surfaces' existing HTML-HUD conventions complement — the fixture READS as what
 * it is from its silhouette + accent colour. Footprints come from
 * `venueObjectDims` (metres); every fixture respects its stored `rotationDeg`.
 *
 * Pure presentational — no DB, no state, no editing. Dragging/adding these stays
 * with the 2D editor + the couple lab's own table tooling.
 */

import { useMemo, useState, useEffect } from 'react';
import * as THREE from 'three';
import { floorRoughnessMap } from '@/app/_components/plan3d/scene-lighting';
import {
  pctToWorld,
  boothFacingY,
  rotateLocalRad,
  venueObjectDims,
  BOOTH_FOOTPRINT_M,
  type Lab3DPalette,
  type Lab3DSceneObject,
  type Lab3DBooth,
  type Lab3DSign,
  type Lab3DCocktail,
} from '@/lib/seating-3d';
import { boothRendersBranded } from '@/lib/booth-branding-tier-gate';
import { BoothTemplate } from '@/app/_components/plan3d/kit/booth-template';
import {
  BOOTH_POSTER_FRAME,
  boothPosterLocalOffset,
  boothTemplateFor,
} from '@/app/_components/plan3d/kit/booth-templates';
import { CHASSIS_SPECS } from '@/app/_components/plan3d/kit/booth-chassis';
import type { FigureQuality } from '@/app/_components/plan3d/kit/figure';
import { boothPresenceLabel, SETNAYAN_BOOTH_PROMO_LABEL } from '@/lib/seating';
import { boothStudioEnabled } from '@/lib/booth-studio-flag';
import {
  BOOTH_STUDIO_CANVAS,
  composeBoothStudioLayout,
  sanitizeBoothStudioContent,
  type BoothStudioContentResolved,
} from '@/lib/booth-studio';

type Room = { w: number; d: number };

/** Convert a stored rotation (degrees, clockwise on the 2D canvas) to the scene
 *  Y-rotation the rest of the lab uses (`-deg` in radians — matches TableMesh). */
function ry(deg: number): number {
  return (-deg * Math.PI) / 180;
}

/**
 * One placed venue object, rendered as a small low-poly prop sized to its
 * catalog footprint. A `switch` on kind picks the silhouette; unknown kinds fall
 * back to a plain slab so a future catalog addition still shows up.
 */
export function SceneObjectMesh({
  object,
  room,
  palette,
}: {
  object: Lab3DSceneObject;
  room: Room;
  palette: Lab3DPalette;
}) {
  const pos = useMemo(() => pctToWorld(object.xPct, object.yPct, room), [object.xPct, object.yPct, room]);
  const { w, d } = venueObjectDims(object.kind);

  return (
    <group position={[pos.x, 0, pos.z]} rotation={[0, ry(object.rotationDeg), 0]}>
      {renderKind(object.kind, w, d, palette)}
    </group>
  );
}

function renderKind(kind: string, w: number, d: number, palette: Lab3DPalette) {
  switch (kind) {
    case 'arch':
      // Two posts + a curved lintel (a torus half) — the ceremony arch.
      return (
        <group>
          <mesh position={[-w / 2 + 0.12, 1.1, 0]} castShadow>
            <cylinderGeometry args={[0.09, 0.09, 2.2, 10]} />
            <meshStandardMaterial color={palette.wall} roughness={0.8} />
          </mesh>
          <mesh position={[w / 2 - 0.12, 1.1, 0]} castShadow>
            <cylinderGeometry args={[0.09, 0.09, 2.2, 10]} />
            <meshStandardMaterial color={palette.wall} roughness={0.8} />
          </mesh>
          <mesh position={[0, 2.2, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[w / 2 - 0.12, 0.09, 8, 20, Math.PI]} />
            <meshStandardMaterial color={palette.accent} roughness={0.6} />
          </mesh>
        </group>
      );
    case 'led_wall':
      // A tall thin emissive panel — the LED wall (metal frame grade, Wave 2a).
      return (
        <mesh position={[0, 1.4, 0]} castShadow>
          <boxGeometry args={[w, 2.8, Math.max(0.12, d)]} />
          <meshStandardMaterial color="#10131b" emissive={palette.accent} emissiveIntensity={0.45} roughness={0.3} metalness={0.7} />
        </mesh>
      );
    case 'plant':
      // A pot + a soft foliage sphere — greenery.
      return (
        <group>
          <mesh position={[0, 0.18, 0]} castShadow>
            <cylinderGeometry args={[0.24, 0.3, 0.36, 12]} />
            <meshStandardMaterial color={palette.wall} roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.75, 0]} castShadow>
            <sphereGeometry args={[0.42, 12, 12]} />
            <meshStandardMaterial color="#6f9b6a" roughness={0.9} />
          </mesh>
        </group>
      );
    case 'lounge':
      // A low seat block + a back cushion — a lounge set.
      return (
        <group>
          <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, 0.5, d]} />
            <meshStandardMaterial color={palette.accent} roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.7, -d / 2 + 0.15]} castShadow>
            <boxGeometry args={[w, 0.55, 0.3]} />
            <meshStandardMaterial color={palette.table} roughness={0.8} />
          </mesh>
        </group>
      );
    case 'bar':
    case 'buffet':
      // A counter with a raised back rail — bar / buffet station. The counter
      // top is the room's clearest metal accent (Wave 2a materials pass).
      return (
        <group>
          <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, 1.1, d]} />
            <meshStandardMaterial color={palette.table} roughness={0.6} />
          </mesh>
          <mesh position={[0, 1.16, 0]} castShadow>
            <boxGeometry args={[w, 0.06, d]} />
            <meshStandardMaterial color={palette.accent} roughness={0.3} metalness={0.7} />
          </mesh>
        </group>
      );
    case 'photo_booth':
      // A backdrop panel + a slim frame — the photo booth.
      return (
        <group>
          <mesh position={[0, 1.1, -d / 2 + 0.1]} castShadow>
            <boxGeometry args={[w, 2.2, 0.14]} />
            <meshStandardMaterial color={palette.accent} roughness={0.6} />
          </mesh>
          <mesh position={[0, 1.1, -d / 2 + 0.1]}>
            <boxGeometry args={[w * 0.7, 1.5, 0.16]} />
            <meshStandardMaterial color={palette.table} roughness={0.5} />
          </mesh>
        </group>
      );
    case 'cake_table':
      // A round pedestal table with a stacked "cake" on top.
      return (
        <group>
          <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[w / 2, w / 2, 0.06, 20]} />
            <meshStandardMaterial color={palette.table} roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.22, 0]}>
            <cylinderGeometry args={[0.14, 0.18, 0.42, 10]} />
            <meshStandardMaterial color={palette.wall} roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.62, 0]} castShadow>
            <cylinderGeometry args={[0.34, 0.4, 0.3, 16]} />
            {/* 🎨 The couple's Cake colour (Palette › Cake, 2026-10-19), else the cream it always was. */}
            <meshStandardMaterial color={palette.cake ?? '#f7f2ea'} roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.86, 0]} castShadow>
            <cylinderGeometry args={[0.22, 0.28, 0.24, 16]} />
            <meshStandardMaterial color={palette.accent} roughness={0.5} />
          </mesh>
        </group>
      );
    case 'gift_table':
    case 'registration':
    default:
      // A plain draped table — gift / registration tables + the safe fallback.
      return (
        <group>
          <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, 0.06, d]} />
            <meshStandardMaterial color={palette.table} roughness={0.55} />
          </mesh>
          <mesh position={[0, 0.36, 0]}>
            <boxGeometry args={[w * 0.94, 0.72, d * 0.94]} />
            <meshStandardMaterial color={palette.wall} roughness={0.9} transparent opacity={0.85} />
          </mesh>
        </group>
      );
  }
}

/** A vendor booth — a compact station block with an accent canopy edge. */
// Neutral prop tones for the booth silhouettes. A drum kit / range hood / amp
// reads WRONG if recoloured to the wedding palette, so these stay fixed while
// counters + risers still take palette.table / palette.accent.
const BOOTH_METAL = '#6b6f76';
const BOOTH_CHROME = '#b9bec7';
const BOOTH_WARM = '#d98a3d'; // cooktop heat + performance spotlight glow
const BOOTH_DARK = '#2a2c30'; // amps / speakers

/** A slim mic stand (post + ball head + base) — shared by band + performance. */
function MicStand({ x = 0, z = 0 }: { x?: number; z?: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.62, 0]} castShadow>
        <cylinderGeometry args={[0.02, 0.02, 1.24, 6]} />
        <meshStandardMaterial color={BOOTH_METAL} roughness={0.4} metalness={0.6} />
      </mesh>
      <mesh position={[0, 1.28, 0]} castShadow>
        <sphereGeometry args={[0.05, 8, 8]} />
        <meshStandardMaterial color={BOOTH_DARK} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.14, 0.14, 0.04, 12]} />
        <meshStandardMaterial color={BOOTH_METAL} roughness={0.5} metalness={0.5} />
      </mesh>
    </group>
  );
}

/** Per-type booth silhouette. Band / live-cooking / live-performance /
 *  mobile-bar each get their own read; everything else keeps the generic
 *  station block + canopy lip. Low-poly, no fetched assets. */
function boothSilhouette(kind: string, w: number, d: number, palette: Lab3DPalette) {
  switch (kind) {
    case 'band':
      return (
        <group>
          {/* Stage riser */}
          <mesh position={[0, 0.1, 0]} castShadow receiveShadow>
            <boxGeometry args={[w + 0.4, 0.2, d + 0.4]} />
            <meshStandardMaterial color={palette.accent} roughness={0.5} metalness={0.1} />
          </mesh>
          {/* Drum kit — body + two cymbals */}
          <mesh position={[0, 0.42, -0.1]} castShadow>
            <cylinderGeometry args={[0.28, 0.28, 0.34, 16]} />
            <meshStandardMaterial color="#efe7d8" roughness={0.4} />
          </mesh>
          <mesh position={[-0.42, 0.7, -0.1]} rotation={[0.2, 0, 0.2]}>
            <cylinderGeometry args={[0.22, 0.22, 0.015, 16]} />
            <meshStandardMaterial color={BOOTH_CHROME} roughness={0.3} metalness={0.8} />
          </mesh>
          <mesh position={[0.42, 0.66, -0.1]} rotation={[0.2, 0, -0.2]}>
            <cylinderGeometry args={[0.18, 0.18, 0.015, 16]} />
            <meshStandardMaterial color={BOOTH_CHROME} roughness={0.3} metalness={0.8} />
          </mesh>
          {/* Amp */}
          <mesh position={[w / 2 - 0.1, 0.42, 0.2]} castShadow>
            <boxGeometry args={[0.42, 0.44, 0.3]} />
            <meshStandardMaterial color={BOOTH_DARK} roughness={0.7} />
          </mesh>
          <MicStand x={-w / 2 + 0.2} z={0.3} />
        </group>
      );
    case 'live_cooking':
      return (
        <group>
          {/* Stainless counter */}
          <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, 0.9, d]} />
            <meshStandardMaterial color={BOOTH_CHROME} roughness={0.35} metalness={0.6} />
          </mesh>
          {/* Warm cooktop heat bar (reads as a live flame/griddle) */}
          <mesh position={[0, 0.92, 0]}>
            <boxGeometry args={[w * 0.7, 0.04, d * 0.6]} />
            <meshStandardMaterial color={BOOTH_WARM} emissive={BOOTH_WARM} emissiveIntensity={0.6} roughness={0.4} />
          </mesh>
          {/* Range hood on two posts */}
          <mesh position={[-w / 2 + 0.08, 1.3, 0]}>
            <cylinderGeometry args={[0.03, 0.03, 0.8, 6]} />
            <meshStandardMaterial color={BOOTH_METAL} roughness={0.4} metalness={0.6} />
          </mesh>
          <mesh position={[w / 2 - 0.08, 1.3, 0]}>
            <cylinderGeometry args={[0.03, 0.03, 0.8, 6]} />
            <meshStandardMaterial color={BOOTH_METAL} roughness={0.4} metalness={0.6} />
          </mesh>
          <mesh position={[0, 1.72, 0]} castShadow>
            <boxGeometry args={[w + 0.1, 0.16, d + 0.1]} />
            <meshStandardMaterial color={BOOTH_METAL} roughness={0.4} metalness={0.6} />
          </mesh>
        </group>
      );
    case 'live_performance': {
      const r = Math.max(w, d) / 2;
      return (
        <group>
          {/* Round riser */}
          <mesh position={[0, 0.08, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[r + 0.2, r + 0.3, 0.16, 24]} />
            <meshStandardMaterial color={palette.accent} roughness={0.5} />
          </mesh>
          <MicStand z={0.1} />
          {/* Small speaker */}
          <mesh position={[w / 2, 0.35, 0.2]} castShadow>
            <boxGeometry args={[0.28, 0.5, 0.26]} />
            <meshStandardMaterial color={BOOTH_DARK} roughness={0.7} />
          </mesh>
          {/* Spotlight glow cone */}
          <mesh position={[0, 1.5, 0]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.5, 1.1, 20, 1, true]} />
            <meshStandardMaterial
              color={BOOTH_WARM}
              emissive={BOOTH_WARM}
              emissiveIntensity={0.25}
              transparent
              opacity={0.14}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      );
    }
    case 'mobile_bar':
      return (
        <group>
          <mesh position={[0, 0.5, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, 1.0, d]} />
            <meshStandardMaterial color={palette.table} roughness={0.5} />
          </mesh>
          <mesh position={[0, 1.06, 0]} castShadow>
            <boxGeometry args={[w + 0.16, 0.06, d + 0.16]} />
            <meshStandardMaterial color={palette.accent} roughness={0.4} metalness={0.2} />
          </mesh>
          {/* Back shelf + a row of bottles */}
          <mesh position={[0, 1.3, -d / 2 + 0.06]}>
            <boxGeometry args={[w * 0.9, 0.04, 0.18]} />
            <meshStandardMaterial color={palette.wall} roughness={0.6} />
          </mesh>
          {[-0.5, -0.2, 0.1, 0.4].map((bx, i) => (
            <mesh key={i} position={[bx, 1.44, -d / 2 + 0.06]}>
              <cylinderGeometry args={[0.04, 0.04, 0.24, 8]} />
              <meshStandardMaterial color={i % 2 ? '#3a5a4a' : '#6a3a3a'} roughness={0.3} />
            </mesh>
          ))}
        </group>
      );
    default:
      // Generic station block + canopy lip (front desk / dessert / gift /
      // souvenir / photo booth / custom / unassigned) — unchanged.
      return (
        <group>
          <mesh position={[0, 0.5, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, 1.0, d]} />
            <meshStandardMaterial color={palette.table} roughness={0.6} />
          </mesh>
          <mesh position={[0, 1.06, 0]} castShadow>
            <boxGeometry args={[w + 0.2, 0.08, d + 0.2]} />
            <meshStandardMaterial color={palette.accent} roughness={0.5} metalness={0.15} />
          </mesh>
        </group>
      );
  }
}

/** The branded backdrop behind a booth whose vendor holds a live 3D Plan Ads
 *  add-on: an accent-framed board carrying the vendor's logo (loaded from the
 *  resolved, cross-origin presigned R2 display URL — hence setCrossOrigin below).
 *  Booths without the entitlement never render this
 *  (gated by boothRendersBranded at the call site). Manual TextureLoader (no Suspense
 *  boundary in these scenes); the plane keeps the logo's real aspect ratio so a
 *  wordmark isn't stretched, and drops silently if the image fails. */
export function BoothSign({ url, w, palette }: { url: string; w: number; palette: Lab3DPalette }) {
  const [logo, setLogo] = useState<{ tex: THREE.Texture; aspect: number } | null>(null);
  useEffect(() => {
    let live = true;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      url,
      (t) => {
        if (!live) {
          t.dispose();
          return;
        }
        t.colorSpace = THREE.SRGBColorSpace;
        const img = t.image as { width?: number; height?: number } | undefined;
        const aspect = img?.width && img?.height ? img.width / img.height : 1;
        setLogo({ tex: t, aspect });
      },
      undefined,
      () => {
        /* a broken/blocked logo just leaves the booth unbranded */
      },
    );
    return () => {
      live = false;
    };
  }, [url]);

  // Fit the logo inside a max box, preserving aspect.
  const maxW = Math.min(w, 1.4);
  const maxH = 0.62;
  const logoW = logo ? Math.min(maxW, maxH * logo.aspect) : maxW;
  const logoH = logo ? logoW / logo.aspect : maxH;

  return (
    <group position={[0, 0, -0.62]}>
      {/* Backdrop board */}
      <mesh position={[0, 1.75, 0]} castShadow>
        <boxGeometry args={[w + 0.3, 0.9, 0.06]} />
        <meshStandardMaterial color={palette.table} roughness={0.6} />
      </mesh>
      {/* Accent top rail */}
      <mesh position={[0, 2.24, 0]}>
        <boxGeometry args={[w + 0.4, 0.08, 0.1]} />
        <meshStandardMaterial color={palette.accent} roughness={0.4} metalness={0.2} />
      </mesh>
      {/* Logo — once resolved; sits just proud of the board, facing the room. */}
      {logo ? (
        <mesh position={[0, 1.75, 0.04]}>
          <planeGeometry args={[logoW, logoH]} />
          <meshBasicMaterial map={logo.tex} transparent toneMapped={false} />
        </mesh>
      ) : null}
    </group>
  );
}

// --- Setnayan promotion default (owner directive 2026-07-16) -----------------
// A booth with NO finalized vendor is an OPEN presence slot, and the 3D room
// fills it with tasteful, kit-gold Setnayan promotional signage (the 3D Booth
// Ads inventory seam). Rendered from a canvas texture — no fetched asset, no
// troika font — the same browser-only pattern as ghost-booth's placard, so this
// module keeps its "no runtime asset fetch" contract.

// Royal Champagne Gold — the kit gold shared with the mood-board / concept PDFs
// (rgb 0.773, 0.627, 0.349). The promo signage's accent + wordmark colour.
const KIT_GOLD = '#c5a059';
const PROMO_BOARD = '#241f1a'; // deep espresso board so the gold wordmark reads.

function promoRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Lazy, cached per word — the promo placard is identical for every open slot; a custom booth's own name has its own.
const promoSignTex = new Map<string, THREE.CanvasTexture>();
function setnayanPromoTexture(word: string = SETNAYAN_BOOTH_PROMO_LABEL): THREE.CanvasTexture {
  const cached = promoSignTex.get(word);
  if (cached) return cached;
  const promo = word === SETNAYAN_BOOTH_PROMO_LABEL;
  const W = 512;
  const H = 160;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  // Thin gold hairline frame (tasteful, not a loud ad).
  ctx.strokeStyle = KIT_GOLD;
  ctx.lineWidth = 3;
  promoRoundRect(ctx, 6, 6, W - 12, H - 12, 12);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // The full brand wordmark (CLAUDE.md: never abbreviate).
  ctx.fillStyle = KIT_GOLD;
  ctx.font = '700 62px "Space Mono", ui-monospace, monospace';
  ctx.letterSpacing = '10px';
  // 🏷 A custom booth's own name (decision 3) can be long: it shrinks to fit inside the frame, never past it.
  const room = W - 56;
  const wide = ctx.measureText(word).width;
  if (wide > room) {
    ctx.font = `700 ${Math.max(24, Math.floor((62 * room) / wide))}px "Space Mono", ui-monospace, monospace`;
    ctx.letterSpacing = '4px';
  }
  ctx.fillText(word, W / 2, promo ? 66 : H / 2);
  // Quiet subline so the empty slot reads as invitational inventory. A custom booth links to no one, so it has none.
  if (promo) {
    ctx.fillStyle = 'rgba(197,160,89,0.62)';
    ctx.font = '400 22px system-ui, -apple-system, sans-serif';
    ctx.letterSpacing = '4px';
    ctx.fillText('YOUR SUPPLIER HERE', W / 2, 118);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  promoSignTex.set(word, tex);
  return tex;
}

/** The Setnayan-promotion backdrop for an OPEN booth slot (no finalized vendor):
 *  a kit-gold-framed board carrying the SETNAYAN wordmark. Mirrors BoothSign's
 *  geometry so a slot reads consistently whether a vendor claims it or not — the
 *  data-driven default the owner directive requires. Purely presentational.
 *  🏷 A CUSTOM BOOTH PRINTS ITS OWN NAME (owner, 9 Dec 2026, decision 3 of drawing #8920): `word` is the booth's
 *  `boothPresenceLabel` — the 2D plan's and the A3 print's one rule — so the 3D board says what they say. */
export function SetnayanBoothSign({ w, word = SETNAYAN_BOOTH_PROMO_LABEL }: { w: number; word?: string }) {
  const tex = useMemo(() => setnayanPromoTexture(word), [word]);
  return (
    <group position={[0, 0, -0.62]}>
      {/* Backdrop board */}
      <mesh position={[0, 1.75, 0]} castShadow>
        <boxGeometry args={[w + 0.3, 0.9, 0.06]} />
        <meshStandardMaterial color={PROMO_BOARD} roughness={0.55} />
      </mesh>
      {/* Kit-gold top rail */}
      <mesh position={[0, 2.24, 0]}>
        <boxGeometry args={[w + 0.4, 0.08, 0.1]} />
        <meshStandardMaterial color={KIT_GOLD} roughness={0.35} metalness={0.35} />
      </mesh>
      {/* Wordmark placard — just proud of the board, facing the room. */}
      <mesh position={[0, 1.75, 0.04]}>
        <planeGeometry args={[Math.min(w + 0.1, 1.5), 0.47]} />
        <meshBasicMaterial map={tex} transparent toneMapped={false} />
      </mesh>
    </group>
  );
}

/** ⭕ A Round booth (venue part 4, 5 Dec 2026): a low round island under the booth, its footprint's long side across. */
function RoundBoothIsland({ booth, room, palette }: { booth: Lab3DBooth; room: Room; palette: Lab3DPalette }) {
  const pos = pctToWorld(booth.xPct, booth.yPct, room);
  const r = Math.max(BOOTH_FOOTPRINT_M.w, BOOTH_FOOTPRINT_M.d) / 2 + 0.2;
  return (
    <mesh position={[pos.x, 0.025, pos.z]} raycast={() => null} receiveShadow data-booth-round="">
      <cylinderGeometry args={[r, r, 0.05, 48]} />
      <meshStandardMaterial color={palette.accent} roughness={0.5} metalness={0.3} />
    </mesh>
  );
}

/** A vendor booth. Booth-template kit (2026-07-08): when the booked vendor's
 *  category (or the booth type) resolves a catalog template — all 57
 *  taxonomy leaves now do — the full chassis + props + staff-mascot build
 *  renders (kit/booth-template.tsx); only booths with no template identity
 *  (unlinked custom pins, no-booth vendor categories) keep the generic
 *  silhouette below as the safe fallback.
 *  Pro / enterprise vendors additionally get the branded logo backdrop,
 *  hung at the template chassis' sign anchor when one is in play.
 *  An OPEN slot (no finalized vendor) instead carries the kit-gold Setnayan
 *  promotion sign — the data-driven 3D Booth Ads default. */
export function BoothMesh({
  booth,
  room,
  palette,
  quality = 'high',
}: {
  booth: Lab3DBooth;
  room: Room;
  palette: Lab3DPalette;
  /** Scene quality — 'low' (phones) bakes the template's staff mascots. */
  quality?: FigureQuality;
}) {
  const pos = useMemo(() => pctToWorld(booth.xPct, booth.yPct, room), [booth.xPct, booth.yPct, room]);
  // Computed facing (front → room centre, back to nearest wall). The template /
  // silhouette group children rotate for free; the branded BoothSign lives
  // OUTSIDE the template group, so its booth-local anchor offset is rotated by
  // the SAME yaw (rotateLocalRad) and the sign is spun to face the room.
  const facingY = useMemo(() => boothFacingY({ xPct: booth.xPct, yPct: booth.yPct }, room), [booth.xPct, booth.yPct, room]);
  const { w, d } = BOOTH_FOOTPRINT_M;
  const branded = boothRendersBranded(booth.vendor) && !!booth.vendor?.logoUrl;
  // The per-event poster rides the SAME branding gate as the logo, but is
  // independent of it: a vendor may upload artwork without an account logo, or
  // vice versa, and each renders on its own.
  const posterUrl = boothRendersBranded(booth.vendor) ? booth.vendor?.posterUrl ?? null : null;
  // Booth Studio (behind NEXT_PUBLIC_BOOTH_STUDIO_ENABLED): the STRUCTURED,
  // palette-harmonized poster. Same branding gate as the raw poster. When
  // present it REPLACES the raw poster (never both — no double banner). With the
  // flag OFF `studioResolved` is ALWAYS null, so the booth is byte-identical to
  // today (DARK). sanitize fails safe → a missing/garbage poster_content yields
  // null and simply falls back to the raw poster (or nothing).
  const rawPosterContent = booth.vendor?.posterContent;
  const studioBase =
    boothStudioEnabled() && boothRendersBranded(booth.vendor)
      ? sanitizeBoothStudioContent(rawPosterContent)
      : null;
  const studioResolved: BoothStudioContentResolved | null = studioBase
    ? {
        ...studioBase,
        logoPublicUrl:
          typeof (rawPosterContent as { logoPublicUrl?: unknown } | null | undefined)?.logoPublicUrl ===
          'string'
            ? (rawPosterContent as { logoPublicUrl?: string }).logoPublicUrl ?? null
            : null,
      }
    : null;
  // Data-driven presence (owner directive 2026-07-16): a finalized vendor brands
  // the slot; an OPEN slot (no finalized vendor) defaults to Setnayan promotion.
  // A booked-but-unbrandable vendor (solo/verified) keeps the generic booth — it
  // is still a real vendor's slot, so it is NOT overwritten with the promo.
  const openSlot = !booth.vendor;
  // 🏷 The open slot's board: SETNAYAN, or a custom booth's own name — the one rule the plan and the print use.
  const signWord = boothPresenceLabel({ event_vendor_id: null, label: booth.label, booth_type: booth.kind }).toUpperCase();
  const template = boothTemplateFor(booth);
  if (template) {
    const spec = CHASSIS_SPECS[template.chassis];
    const anchor = spec.signAnchor;
    const sr = rotateLocalRad({ x: anchor[0], z: anchor[2] }, facingY);
    // Stands beside the booth, rotated with it. Measured off the resolved
    // CHASSIS (BUFFET is 3.4 m wide, not the shared 2.0 m footprint) and off
    // the stand's OWN half-width, via the single helper the avoidance disc in
    // templateBoothObstacles also uses — so artwork and obstacle cannot drift.
    const posterOffset = rotateLocalRad(boothPosterLocalOffset(spec), facingY);
    return (
      <group>
        <BoothTemplate booth={booth} template={template} room={room} palette={palette} quality={quality} />
        {branded ? (
          <group position={[pos.x + sr.x, anchor[1], pos.z + sr.z]} rotation={[0, facingY, 0]}>
            <BoothSign url={booth.vendor!.logoUrl!} w={w} palette={palette} />
          </group>
        ) : openSlot ? (
          <group position={[pos.x + sr.x, anchor[1], pos.z + sr.z]} rotation={[0, facingY, 0]}>
            <SetnayanBoothSign w={w} word={signWord} />
          </group>
        ) : null}
        {studioResolved || posterUrl ? (
          <group
            position={[pos.x + posterOffset.x, 0, pos.z + posterOffset.z]}
            rotation={[0, facingY, 0]}
          >
            {studioResolved ? (
              <BoothStudioPoster content={studioResolved} palette={palette} />
            ) : (
              <BoothPoster url={posterUrl!} palette={palette} />
            )}
          </group>
        ) : null}
      </group>
    );
  }
  // Generic silhouette: same helper, null spec -> the shared footprint.
  const genericPoster = boothPosterLocalOffset(null);
  return (
    <group position={[pos.x, 0, pos.z]} rotation={[0, facingY, 0]}>
      {boothSilhouette(booth.kind, w, d, palette)}
      {branded ? (
        <BoothSign url={booth.vendor!.logoUrl!} w={w} palette={palette} />
      ) : openSlot ? (
        <SetnayanBoothSign w={w} word={signWord} />
      ) : null}
      {studioResolved || posterUrl ? (
        // Booth-LOCAL coords on purpose: this group is already a child of the
        // yaw-rotated group above, so applying rotateLocalRad here (as the
        // template branch must, being a SIBLING) would rotate it twice.
        <group position={[genericPoster.x, 0, genericPoster.z]}>
          {studioResolved ? (
            <BoothStudioPoster content={studioResolved} palette={palette} />
          ) : (
            <BoothPoster url={posterUrl!} palette={palette} />
          )}
        </group>
      ) : null}
    </group>
  );
}

/** The vendor's own design FOR THIS EVENT — a 2:3 portrait panel on a slim
 *  stand, reading like the pull-up banner PH vendors already bring to a booth.
 *  Deliberately a SEPARATE object from BoothSign: the sign is the account-level
 *  logo on the backdrop board, this is bespoke artwork for one wedding, so they
 *  sit side by side exactly as they would in the room.
 *
 *  Same texture path as BoothSign (manual TextureLoader, crossOrigin for the
 *  cross-origin R2 display URL, silent drop on failure) and the same
 *  boothRendersBranded gate at the call site.
 *
 *  Upload enforces 2:3 (lib/booth-poster), but the plane still fits to the
 *  texture's REAL aspect inside a fixed box — a legacy or hand-inserted ref can
 *  then never stretch, it just letterboxes within the frame. */
export function BoothPoster({ url, palette }: { url: string; palette: Lab3DPalette }) {
  const [art, setArt] = useState<{ tex: THREE.Texture; aspect: number } | null>(null);
  useEffect(() => {
    let live = true;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      url,
      (tex) => {
        if (!live) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        const img = tex.image as { width?: number; height?: number } | undefined;
        const aspect = img?.width && img?.height ? img.width / img.height : 2 / 3;
        setArt({ tex, aspect });
      },
      undefined,
      () => {
        /* a broken/blocked poster just leaves the booth with its logo only */
      },
    );
    return () => {
      live = false;
    };
  }, [url]);

  // Fixed frame the artwork fits INTO — keeps every booth's banner the same
  // physical size regardless of what was uploaded.
  const { maxW, maxH, railOverhang } = BOOTH_POSTER_FRAME;
  const artW = art ? Math.min(maxW, maxH * art.aspect) : maxW;
  const artH = art ? artW / art.aspect : maxH;
  const standTop = 0.28 + maxH;

  return (
    <group>
      {/* Foot */}
      <mesh position={[0, 0.03, 0]} castShadow>
        <boxGeometry args={[0.42, 0.06, 0.22]} />
        <meshStandardMaterial color={palette.table} roughness={0.7} />
      </mesh>
      {/* Post */}
      <mesh position={[0, 0.17, 0]}>
        <boxGeometry args={[0.06, 0.28, 0.06]} />
        <meshStandardMaterial color={palette.accent} roughness={0.45} metalness={0.2} />
      </mesh>
      {/* Banner backing */}
      <mesh position={[0, 0.28 + maxH / 2, 0]} castShadow>
        <boxGeometry args={[maxW + 0.06, maxH + 0.06, 0.03]} />
        <meshStandardMaterial color={palette.table} roughness={0.6} />
      </mesh>
      {/* Top rail */}
      <mesh position={[0, standTop + 0.03, 0]}>
        <boxGeometry args={[maxW + railOverhang, 0.05, 0.06]} />
        <meshStandardMaterial color={palette.accent} roughness={0.4} metalness={0.2} />
      </mesh>
      {/* The artwork — just proud of the backing, facing the room. */}
      {art ? (
        <mesh position={[0, 0.28 + maxH / 2, 0.025]}>
          <planeGeometry args={[artW, artH]} />
          <meshBasicMaterial map={art.tex} transparent toneMapped={false} />
        </mesh>
      ) : null}
    </group>
  );
}

/** BOOTH STUDIO — the vendor's STRUCTURED, palette-harmonized poster for THIS
 *  event (behind NEXT_PUBLIC_BOOTH_STUDIO_ENABLED). Unlike {@link BoothPoster}
 *  (a raw uploaded raster), this composes the poster AT RUNTIME on a
 *  CanvasTexture from the vendor's structured fields (headline / offer / price)
 *  in the COUPLE'S mood-board palette — the same browser-only canvas pattern as
 *  setnayanPromoTexture, so this module keeps its "no fetched asset for the
 *  poster art" contract and, crucially, no URL for the poster text can ever
 *  expire inside a cached scene payload.
 *
 *  The OPTIONAL logo lockup is the only raster: it is drawn from
 *  `content.logoPublicUrl`, which the server resolver produced from the PUBLIC
 *  R2 host (never presigned — lib/booth-studio publicPosterAssetUrl). If it is
 *  absent or fails to load, the poster falls back to a typographic monogram from
 *  the headline initials, so a booth never renders empty.
 *
 *  Same stand geometry + BOOTH_POSTER_FRAME as BoothPoster, so a Studio poster
 *  and a raw poster occupy the identical footprint (and the same crowd-avoidance
 *  disc). */
export function BoothStudioPoster({
  content,
  palette,
}: {
  content: BoothStudioContentResolved;
  palette: Lab3DPalette;
}) {
  // Key the memo/effect on PRIMITIVE fields, not the `content` object: BoothMesh
  // rebuilds `content` every render, so an object dep would rebuild the canvas
  // texture every frame (churn + flicker). With primitives the layout + texture
  // are stable until the poster actually changes.
  const { headline, offer, price, accent, logoPublicUrl } = content;
  const layout = useMemo(
    () =>
      composeBoothStudioLayout(
        { headline, offer, price, accent },
        { accent: palette.accent, table: palette.table, wall: palette.wall },
      ),
    [headline, offer, price, accent, palette.accent, palette.table, palette.wall],
  );

  // Paint the structured layout onto a canvas (optionally with the public logo)
  // and hand it to THREE as a texture. Re-runs when the layout or logo changes.
  const [tex, setTex] = useState<THREE.CanvasTexture | null>(null);
  useEffect(() => {
    let live = true;
    const canvas = document.createElement('canvas');
    canvas.width = BOOTH_STUDIO_CANVAS.w;
    canvas.height = BOOTH_STUDIO_CANVAS.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const paint = (logo: HTMLImageElement | null) => {
      const { width: W, height: H } = layout;
      // Board.
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = layout.bg;
      ctx.fillRect(0, 0, W, H);
      // Hairline accent frame — tasteful, not a loud ad.
      ctx.strokeStyle = layout.accent;
      ctx.lineWidth = 4;
      promoRoundRect(ctx, 10, 10, W - 20, H - 20, 18);
      ctx.stroke();

      // Logo lockup (public raster) OR a typographic monogram fallback.
      const lb = layout.logoBox;
      if (logo && logo.width > 0 && logo.height > 0) {
        const aspect = logo.width / logo.height;
        let lw = lb.w;
        let lh = lw / aspect;
        if (lh > lb.h) {
          lh = lb.h;
          lw = lh * aspect;
        }
        ctx.drawImage(logo, lb.x - lw / 2, lb.y - lh / 2, lw, lh);
      } else {
        const initials = (headline ?? '')
          .split(' ')
          .map((s) => s[0])
          .filter(Boolean)
          .slice(0, 2)
          .join('')
          .toUpperCase();
        if (initials) {
          ctx.fillStyle = layout.accent;
          ctx.beginPath();
          ctx.arc(lb.x, lb.y, Math.min(lb.w, lb.h) / 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = layout.accentInk;
          ctx.font = '700 64px "Space Mono", ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(initials, lb.x, lb.y + 2);
        }
      }

      // Accent divider under the logo band.
      ctx.fillStyle = layout.accent;
      ctx.fillRect(W * 0.32, H * 0.4, W * 0.36, 4);

      // Text lines.
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const line of layout.lines) {
        if (line.kind === 'price') {
          // Price as an accent chip so the offer reads as a value, not a shout.
          ctx.font = `${line.weight} ${line.size}px system-ui, -apple-system, sans-serif`;
          const tw = ctx.measureText(line.text).width;
          const padX = 26;
          const chipW = tw + padX * 2;
          const chipH = line.size + 22;
          ctx.fillStyle = layout.accent;
          promoRoundRect(ctx, (W - chipW) / 2, line.y - chipH / 2, chipW, chipH, chipH / 2);
          ctx.fill();
          ctx.fillStyle = line.color;
          ctx.fillText(line.text, W / 2, line.y);
        } else {
          ctx.fillStyle = line.color;
          ctx.font = `${line.weight} ${line.size}px system-ui, -apple-system, sans-serif`;
          ctx.fillText(line.text, W / 2, line.y, W * 0.86);
        }
      }

      const t = new THREE.CanvasTexture(canvas);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      t.needsUpdate = true;
      if (live) {
        setTex((prev) => {
          prev?.dispose();
          return t;
        });
      } else {
        t.dispose();
      }
    };

    // Paint text-first (instant), then upgrade with the logo once it loads.
    paint(null);
    if (logoPublicUrl) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (live) paint(img);
      };
      img.onerror = () => {
        /* keep the text-only poster — never leave the booth blank */
      };
      img.src = logoPublicUrl;
    }

    return () => {
      live = false;
    };
  }, [layout, headline, logoPublicUrl]);

  const { maxW, maxH, railOverhang } = BOOTH_POSTER_FRAME;
  const standTop = 0.28 + maxH;

  return (
    <group>
      {/* Foot */}
      <mesh position={[0, 0.03, 0]} castShadow>
        <boxGeometry args={[0.42, 0.06, 0.22]} />
        <meshStandardMaterial color={palette.table} roughness={0.7} />
      </mesh>
      {/* Post */}
      <mesh position={[0, 0.17, 0]}>
        <boxGeometry args={[0.06, 0.28, 0.06]} />
        <meshStandardMaterial color={palette.accent} roughness={0.45} metalness={0.2} />
      </mesh>
      {/* Banner backing */}
      <mesh position={[0, 0.28 + maxH / 2, 0]} castShadow>
        <boxGeometry args={[maxW + 0.06, maxH + 0.06, 0.03]} />
        <meshStandardMaterial color={palette.table} roughness={0.6} />
      </mesh>
      {/* Top rail */}
      <mesh position={[0, standTop + 0.03, 0]}>
        <boxGeometry args={[maxW + railOverhang, 0.05, 0.06]} />
        <meshStandardMaterial color={palette.accent} roughness={0.4} metalness={0.2} />
      </mesh>
      {/* The composed artwork — full-fills the frame (the canvas is 2:3 by
       *  construction, so no letterbox), just proud of the backing. */}
      {tex ? (
        <mesh position={[0, 0.28 + maxH / 2, 0.025]}>
          <planeGeometry args={[maxW, maxH]} />
          <meshBasicMaterial map={tex} transparent toneMapped={false} />
        </mesh>
      ) : null}
    </group>
  );
}

/** A wayfinding sign — a slim post + an arrow panel rotated to its heading.
 *  `rotationDeg` = 0 points up on the canvas (−z in world). */
export function SignMesh({ sign, room, palette }: { sign: Lab3DSign; room: Room; palette: Lab3DPalette }) {
  const pos = useMemo(() => pctToWorld(sign.xPct, sign.yPct, room), [sign.xPct, sign.yPct, room]);
  return (
    <group position={[pos.x, 0, pos.z]} rotation={[0, ry(sign.rotationDeg), 0]}>
      {/* Post */}
      <mesh position={[0, 0.6, 0]} castShadow>
        <cylinderGeometry args={[0.04, 0.05, 1.2, 8]} />
        <meshStandardMaterial color={palette.wall} roughness={0.8} />
      </mesh>
      {/* Label panel */}
      <mesh position={[0, 1.35, 0]} castShadow>
        <boxGeometry args={[0.7, 0.32, 0.05]} />
        <meshStandardMaterial color={palette.table} roughness={0.5} />
      </mesh>
      {/* Direction arrow (a flat cone) on the panel front, pointing along the heading (−z). */}
      <mesh position={[0, 1.35, -0.06]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.12, 0.26, 3]} />
        <meshStandardMaterial color={palette.accent} roughness={0.4} />
      </mesh>
    </group>
  );
}

/**
 * The cocktail / waiting room — a second floor plane with low translucent walls
 * and a faint accent trim, sitting on the same canvas as the reception (it's
 * placed OUTSIDE the reception walls by the 2D editor, so it never overlaps).
 */
export function CocktailRoom({ cocktail, room, palette }: { cocktail: NonNullable<Lab3DCocktail>; room: Room; palette: Lab3DPalette }) {
  const c = useMemo(() => pctToWorld(cocktail.xPct, cocktail.yPct, room), [cocktail.xPct, cocktail.yPct, room]);
  const w = Math.max(0.5, (cocktail.wPct / 100) * room.w);
  const d = Math.max(0.5, (cocktail.hPct / 100) * room.d);
  const wallH = 0.9;
  const walls: { p: readonly [number, number, number]; s: readonly [number, number, number] }[] = [
    { p: [0, wallH / 2, -d / 2], s: [w, wallH, 0.1] },
    { p: [0, wallH / 2, d / 2], s: [w, wallH, 0.1] },
    { p: [-w / 2, wallH / 2, 0], s: [0.1, wallH, d] },
    { p: [w / 2, wallH / 2, 0], s: [0.1, wallH, d] },
  ];
  return (
    <group position={[c.x, 0, c.z]}>
      {/* Floor plane — a hair above the ground so it never z-fights the reception floor. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color={palette.floor} roughness={0.95} roughnessMap={floorRoughnessMap()} />
      </mesh>
      {/* Accent trim ring on the floor edge. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[Math.min(w, d) / 2 - 0.1, Math.min(w, d) / 2, 40]} />
        <meshBasicMaterial color={palette.accent} transparent opacity={0.4} side={THREE.DoubleSide} />
      </mesh>
      {walls.map((wall, i) => (
        <mesh key={i} position={wall.p as [number, number, number]}>
          <boxGeometry args={wall.s as [number, number, number]} />
          <meshStandardMaterial color={palette.wall} roughness={0.95} transparent opacity={0.4} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * One-call render of every placed fixture for a scene. Drop it inside a Canvas
 * alongside the tables. Each list defaults to empty so a surface can pass only
 * what it has.
 */
export function VenueFixtures({
  room,
  palette,
  objects = [],
  booths = [],
  signs = [],
  cocktail = null,
  quality = 'high',
}: {
  room: Room;
  palette: Lab3DPalette;
  objects?: Lab3DSceneObject[];
  booths?: Lab3DBooth[];
  signs?: Lab3DSign[];
  cocktail?: Lab3DCocktail;
  /** Scene quality — threaded to the booth templates' staff mascots
   *  ('low' = baked held-clip pose, the phone budget knob). */
  quality?: FigureQuality;
}) {
  return (
    <group>
      {objects.map((o) => (
        <SceneObjectMesh key={o.id} object={o} room={room} palette={palette} />
      ))}
      {booths.map((b) => (
        <group key={b.id}>
          <BoothMesh booth={b} room={room} palette={palette} quality={quality} />
          {b.shape === 'round' ? <RoundBoothIsland booth={b} room={room} palette={palette} /> : null}
        </group>
      ))}
      {signs.map((s) => (
        <SignMesh key={s.id} sign={s} room={room} palette={palette} />
      ))}
      {cocktail ? <CocktailRoom cocktail={cocktail} room={room} palette={palette} /> : null}
    </group>
  );
}
