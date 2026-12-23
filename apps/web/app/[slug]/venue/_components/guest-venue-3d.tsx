'use client';

/**
 * Guest-facing 3D venue explorer (owner 2026-06-26). READ-ONLY — a
 * separate, self-contained scene (no editor coupling) fed by the privacy-scoped
 * `public_venue_scene` RPC: room geometry + ANONYMISED occupancy, plus the
 * guest's own seat/tablemates when they opened their personal link. The guest's
 * avatar auto-walks from the entrance to their seat, then TAP-TO-ROAM lets them
 * walk anywhere — pathfinding around tables / objects via the SAME tested
 * primitives (steerPath / floorObstacles / sceneObjectObstacles) the couple's
 * lab + crowd use. All math is unit-tested in lib; the visual FEEL is the part
 * to confirm on a preview.
 *
 * Kit consolidation (Fable slice 7): this walk renders through the SHARED
 * figure kit (`plan3d/kit` <Figure>/<SeatedFigure>) — the same one-piece blob
 * figure the couple lab and homepage demo use — instead of its old
 * self-contained cylinder+sphere tokens + capsule avatar. Seated occupants are
 * anonymised strangers wearing the couple's guest DRESS-CODE palette, keyed by
 * seat (owner 2026-09-02 — this half of the 2026-06-26 privacy lock is
 * superseded; `guestAttireColor` in lib/seating-3d carries the reasoning). The
 * REST of that lock still holds: no per-guest hair, no role/side/RSVP tinting,
 * no names beyond the RPC contract. The viewer's own figure stays accent-tinted
 * (self semantics). Cinematic Tier A (palette-warm grade
 * + string lights) runs at quality 'low' to match the phone demo walk — Tier A
 * only (no Tier B postprocessing, no dust motes on the public surface). The RPC
 * payload is UNCHANGED — this is pure consolidation onto the shared kit.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Rise, RoomGlide } from '@/app/_components/plan3d/room-glide';
import * as THREE from 'three';
import { usePlan3dRoom, PLAN3D_SHARED_ROOM_ENABLED, type LocalPlayer } from '@/app/_components/plan3d/use-plan3d-room';
import { RemotePlayers, LocalMoveBroadcaster } from '@/app/_components/plan3d/plan3d-remote-players';
import { colorFromId, remoteMovers, type RemoteMap } from '@/lib/plan3d-room';
import { chibiHop, chibiDance, type ChibiDance } from '@/lib/figure-rig';
import { selfFigureAvatar, guestAvatarsEnabled } from '@/lib/venue-avatars';
import type { ChibiSeat } from '@/lib/chibi-sit';
import { resolveGuestAvatar, type GuestAvatar } from '@/lib/guest-avatar';
import { heritageFigureSpec, type HeritageAvatarConfig } from '@/lib/heritage-config';
import { ChibiFigure } from '@/app/_components/plan3d/kit/chibi-figure';
import type { ChibiAvatarConfig } from '@/lib/chibi-config';
import {
  roomSize,
  pctToWorld,
  boothFacingY,
  rotateLocalRad,
  tableDims,
  shapeHintFor,
  seatWorld,
  approachPoint,
  type SeatPose,
  steerPath,
  seatApproachPath,
  floorObstacles,
  danceFloorRect,
  pointInZone,
  clampPointToZone,
  sceneObjectObstacles,
  signObstacles,
  cocktailObstacles,
  boothApproach,
  VENUE_OBJECT_CATALOG,
  resolvePalette,
  guestAttireColor,
  type Lab3DFloor,
  type Lab3DTable,
  type VenueSceneTable,
  relaidVenueSceneTables,
  venueSceneTable,
  type Lab3DPalette,
  type Lab3DSceneObject,
  type Lab3DBooth,
  type Lab3DSign,
  type Lab3DCocktail,
  type VenueObjectKind,
  type Vec2,
  separateAgents,
  pushOutOfDiscs,
  type AgentVel,
  withSerpentineUnitChairs,
} from '@/lib/seating-3d';
import type { RolePalette } from '@/lib/mood-board';
import { resolveDisplayPalette, resolveRoomPalette } from '@/lib/room-palette';
import { usePrefersReducedMotion } from '@/lib/use-responsive';
import { damp, lerpAngle } from '@/lib/figure-rig';
import { VenueFixtures } from '@/app/_components/plan3d/venue-objects';
import { DanceFloorMural } from '@/app/_components/plan3d/dance-floor-mural';
import { VenueParts3D } from '@/app/_components/plan3d/venue-parts-3d';
import { stopShortOfAirwall, venueParts3D, walkInFrom, type VenueParts3D as VenueParts3DWorld } from '@/lib/venue-parts-3d';
import { boothHitVolume, templateBoothObstacles } from '@/app/_components/plan3d/kit/booth-templates';
import {
  Figure,
  SeatedFigure,
  StringLights,
  EmoteBubbles,
  EMOTE_TABLE_Y,
  EMOTE_DANCE_Y,
  InstancedSeatedCrowd,
  InstancedChibiCrowd,
  seatedFigureMatrix,
  RUN_CLOCK_RAD_S,
  SitController,
  SIT_TIMING,
  type EmoteEmitter,
  type FigureSpec,
  type SeatedInstance,
} from '@/app/_components/plan3d/kit';
import { BoothVendorCard } from '@/app/_components/plan3d/booth-vendor-card';
import { preloadGuestPhotos } from '@/app/_components/plan3d/guest-avatar';
import { SceneLighting, RECOMMENDED_TONEMAP, floorRoughnessMap, floorAlbedoMap, floorBumpMap } from '@/app/_components/plan3d/scene-lighting';
import { InstancedChairs, tableChairPlacements } from '@/app/_components/plan3d/instanced-chairs';
import {
  VenueShell,
  VenueDecor,
  archetypeFor,
  archetypeFloorColor,
  archetypeBackground,
  ceilingDecorOccupied,
} from '@/app/_components/plan3d/venue-decor';
import { sanitizeReceptionDesign, sel } from '@/lib/reception-scene';
import { coldSparkFrame, coldSparkObstacles } from '@/app/_components/plan3d/kit/entrance-tunnel';
import { SERPENTINE_TOP_GEO } from '@/app/_components/plan3d/kit/serpentine-top';
import { formatCount } from '@/lib/format-number';
import { youAreAtWords } from '@/lib/venue-your-table';
import { canvasDpr } from '@/lib/phone-gpu-budget';
import { usePhoneGpu, useWebglContextLost, ContextLostNotice } from '@/app/_components/plan3d/phone-gpu-budget';

// A dance target is pulled this far inside the dance-floor edge so the avatar
// lands squarely on the floor (body radius here is 0.2, matching the walk).
const DANCE_EDGE_INSET_M = 0.35;

export type VenueScene = {
  published: boolean;
  floor: {
    venueWidthM: number | null;
    venueLengthM: number | null;
    stage: { xPct: number; yPct: number; wPct: number; hPct: number };
    // kind/depthM are OPTIONAL: the public_venue_scene payload doesn't carry
    // the entrance kind yet, so the guest walk defaults to a 'door' (see the
    // construction below). Present here so a future payload can thread them.
    entrance: { enabled: boolean; xPct: number; yPct: number; kind?: 'door' | 'tunnel'; depthM?: number };
    dance: { enabled: boolean; xPct: number; yPct: number; wPct: number; hPct: number; shape?: 'rect' | 'round'; raiseM?: number | null };
    /** 🏛 Joined server-side (`withVenueParts`); absent on an old cached payload → the room as before. */
    venueParts?: Lab3DFloor['venueParts'];
  };
  /** 🪑 `serpentineSides` is joined in server-side (`withSerpentineSides`); absent on an old cached payload → one side. */
  tables: VenueSceneTable[];
  objects: { kind: string; xPct: number; yPct: number; rotationDeg: number }[];
  /** Vendor booths (v2 payload; absent on an old cached payload → treated as []).
   *  v4 adds `offerings` + a PUBLIC booth-vendor block for the booth card (both
   *  optional so an older cached payload still parses). `logoUrl` is the SERVER-
   *  RESOLVED display URL (the page rewrites the raw stored ref). `slug` is the
   *  vendor's PUBLIC marketplace profile (/v/[slug]) — the page joins it in
   *  (visibility-gated) for the booth card's "Book this vendor" CTA. */
  booths?: {
    id: string;
    kind: string;
    label: string;
    xPct: number;
    yPct: number;
    offerings?: string | null;
    // `posterUrl` = the vendor's own design FOR THIS EVENT (a 2:3 portrait
    // banner beside the booth), distinct from `logoUrl`, the account-level
    // mark on the backdrop board. Optional so an older cached scene payload
    // still parses.
    vendor?: {
      name: string;
      category: string;
      logoUrl: string | null;
      posterUrl?: string | null;
      // Booth Studio structured poster (behind NEXT_PUBLIC_BOOTH_STUDIO_ENABLED),
      // resolved server-side to `{ headline, offer, price, accent?, logoPublicUrl? }`.
      // Typed loosely (the shape lives in lib/booth-studio; BoothMesh sanitizes it).
      // Optional so an older cached scene payload still parses.
      posterContent?: unknown;
      slug?: string | null;
      bookable?: boolean;
      // Paid 3D Booth add-on entitlement (owner 2026-07-22) — the page joins it
      // in via fetchBooths (booth_addon_expires_at → isVendor3dBoothActive). The
      // branded booth (logo + poster) renders only when this is true AND the
      // tier is brandable (boothIsBranded). Absent → generic booth. `tier` rides
      // the RPC payload structurally; boothAddonActive is threaded here.
      boothAddonActive?: boolean;
    } | null;
  }[];
  /** Wayfinding signs (v2 payload). */
  signs?: { id: string; label: string; xPct: number; yPct: number; rotationDeg: number }[];
  /** Cocktail / waiting room (v2 payload) — null/absent when the couple didn't enable one. */
  cocktail?: { xPct: number; yPct: number; wPct: number; hPct: number; label: string | null } | null;
  occupancy: { table: string; seats: number[] }[];
  /** C6 — seated guests who made an avatar (cartoon configs, never photos),
   *  under the couple's `venue_photo_visibility`, exactly like `photos`. Absent
   *  on an older cached payload → every seat stays a mannequin. */
  avatars?: { table: string; seatNumber: number; config: unknown }[];
  /** `avatarConfig` (v12 payload) is the VIEWER'S OWN stored
   *  `guests.avatar_config` — their chibi, resolved through
   *  `selfFigureAvatar`. Absent on any older cached payload, and null for
   *  every guest who never made one, both of which keep the blob figure. */
  you: {
    table: string;
    /** The table's NAME, joined server-side by `withYourTableName` (the RPC sends only the public id in `table`). */
    tableName?: string | null;
    seatNumber: number;
    tablemates: { name: string; seatNumber: number }[];
    avatarConfig?: unknown;
  } | null;
  /**
   * Host's guest-photo visibility choice (venue_photo_visibility): 'none' | 'table'
   * | 'all'. Echoed from the RPC so the client knows the couple's intent even
   * when `photos` is empty. Optional/absent on an old cached payload → 'none'.
   */
  photoVisibility?: 'none' | 'table' | 'all';
  /**
   * Per-seat guest photos, keyed by table public_id + seat number. Present ONLY
   * for a valid token holder and only per the host setting (see the RPC): 'table'
   * → own tablemates only · 'all' → every seated face · 'none'/tokenless → absent.
   * `photoUrl` is the SERVER-RESOLVED display URL (the page rewrites the raw
   * stored ref via `displayUrlForStoredAsset`) — or null when resolution failed.
   */
  photos?: { table: string; seatNumber: number; photoUrl: string | null }[] | null;
  /** The couple's mood-board role palette — drives 3D scene materials. Optional for backwards compat. */
  rolePalette?: RolePalette;
  /** Couple's reception treatments (v4 payload · raw JSONB, sanitized client-side
   *  against RECEPTION_PARTS). Drives the Wave-2b decor. Absent on an old cached
   *  payload → no treatments. */
  receptionDesign?: unknown;
  /** Room archetype (v4 payload · events.venue_setting) — swaps the room shell.
   *  Absent on an old cached payload → 'banquet_hall'. */
  venueSetting?: string;
};

/** One table: a top + chairs, occupied seats get the shared kit figure, the
 *  guest's own seat glows. Anonymous occupants wear the couple's guest
 *  dress-code palette keyed by seat (owner 2026-09-02; see `guestAttireColor`),
 *  and stay otherwise anonymised; the viewer's own seat is accent-tinted (self
 *  semantics). When the host enabled photos AND this
 *  viewer is a token holder, a seat with a resolved photo wears the shared
 *  `GuestPhotoAvatar` disc as the figure's head (routed through the ONE figure
 *  kit — same billboard the pre-kit token used). `photoBySeat` maps a seat number
 *  → resolved display URL; `nameBySeat` supplies the initials-fallback name where
 *  we know it (own tablemates) — both keyed by chair index (= seat #). */
function GuestTable({
  table,
  room,
  palette,
  occupied,
  yourSeat,
  photoBySeat,
  avatarBySeat,
  nameBySeat,
}: {
  table: Lab3DTable;
  room: { w: number; d: number };
  palette: Lab3DPalette;
  occupied: Set<number> | undefined;
  yourSeat: number | null;
  photoBySeat: Map<number, string> | undefined;
  /** C6 heritage — this table's seats that carry an avatar config (raw); a
   *  heritage one is drawn here as an individual dressed <SeatedFigure>, the
   *  way photo seats are. Chibi seats go to the room-level chibi crowd. */
  avatarBySeat?: Map<number, unknown>;
  nameBySeat: Map<number, string> | undefined;
}) {
  const dims = useMemo(() => tableDims(table.shape, table.capacity), [table.shape, table.capacity]);
  // Shared placements (seat + facing) — feeds the 2-draw-call InstancedChairs
  // (Wave 2a; same silhouette as the couple lab, replacing the plain cube).
  const chairs = useMemo(
    () => tableChairPlacements(table),
    [table.shape, table.capacity, table.linkGroupId, table.serpentineSides, table.unitChairs],
  );
  const home = useMemo(() => pctToWorld(table.xPct, table.yPct, room), [table.xPct, table.yPct, room]);
  return (
    <group position={[home.x, 0, home.z]} rotation={[0, (-table.rotationDeg * Math.PI) / 180, 0]}>
      {/* Serpentine renders its real curved ribbon (shared SERPENTINE_TOP_GEO,
          floor-to-top) instead of a bounding rectangle. */}
      {table.shape === 'serpentine' ? (
        <mesh geometry={SERPENTINE_TOP_GEO} castShadow receiveShadow>
          <meshStandardMaterial color={palette.table} roughness={0.85} />
        </mesh>
      ) : dims.round ? (
        <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[dims.w / 2, dims.w / 2, 0.08, 28]} />
          <meshStandardMaterial color={palette.table} roughness={0.85} />
        </mesh>
      ) : (
        <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
          <boxGeometry args={[dims.w, 0.08, dims.d]} />
          <meshStandardMaterial color={palette.table} roughness={0.85} />
        </mesh>
      )}
      {/* leg-post — skipped for the serpentine, whose ribbon is floor-to-top */}
      {table.shape !== 'serpentine' ? (
        <mesh position={[0, 0.37, 0]}>
          <cylinderGeometry args={[0.12, 0.16, 0.72, 10]} />
          <meshStandardMaterial color={palette.wall} roughness={0.6} />
        </mesh>
      ) : null}
      <InstancedChairs
        chairs={chairs}
        removedSeats={table.removedSeats}
        occupiedSeats={occupied}
        // The couple's chair colour when they set one (mood board →
        // room_dressing.chairs); otherwise the wall tone this has always used.
        color={palette.chairs ?? palette.wall}
        accent={palette.accent}
        // Registers this table in the chair detach registry so <SitController>
        // can pull THIS chair back for the sit clip. Without it detachChair()
        // no-ops and the guest would sit straight through a chair that never
        // moves — the reason the sit needs it, added with the sit.
        tableId={table.id}
      />
      {chairs.map((c, i) => {
        const ang = c.faceY;
        const taken = occupied?.has(i);
        const mine = yourSeat === i;
        if (!taken && !mine) return null;
        // Host-opt-in selfie (token holder + venue_photo_visibility): a resolved
        // photo becomes the figure's head (the SAME GuestPhotoAvatar disc as
        // before, now via the ONE figure kit). No photo → a neutral untinted
        // mannequin for anonymous strangers; the viewer's own seat is
        // accent-tinted (self semantics). A floor status ring shows only under a
        // photo seat (mirrors the old disc ringColor); the own seat's gold ring
        // is drawn separately below. Still NO per-guest attire/hair variety on
        // THIS path: the dress-code tint added 2026-09-02 is seat-keyed and is
        // applied to the instanced crowd batch below, never derived from the
        // guest behind a photo seat.
        // ── YOUR OWN SEAT DRAWS NO BODY (owner 2026-09-02) ──────────────────
        // Your body is the WALKING avatar, which crosses the room and sits in
        // this chair. Until now this branch also drew a SEATED copy of you the
        // moment the page opened — so a token-holding guest saw TWO of
        // themselves, and the walker finished by standing inside the seated
        // one. The gold ring is the marker; the figure arrives on foot.
        if (mine) {
          return (
            <group key={i} position={[c.x, 0, c.z]} rotation={[0, ang, 0]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
                <ringGeometry args={[0.32, 0.42, 28]} />
                <meshBasicMaterial
                  color={palette.accent}
                  side={THREE.DoubleSide}
                  transparent
                  opacity={0.95}
                />
              </mesh>
            </group>
          );
        }
        const photoUrl = taken ? photoBySeat?.get(i) ?? null : null;
        // C6 heritage — a seated guest whose avatar is the dressed mannequin.
        // Resolved through the ONE resolver; chibi seats are NOT drawn here
        // (the room-level chibi crowd has them; the mannequin crowd skips both).
        const heritageAt = (() => {
          if (!taken || !guestAvatarsEnabled()) return null;
          const ga = resolveGuestAvatar(avatarBySeat?.get(i), `${table.id}:${i}`, true);
          return ga && ga.style !== 'chibi' ? ga.config : null;
        })();
        // Neutral, ringless strangers render through the room-level
        // <InstancedSeatedCrowd> (one batch for the whole walk). Only per-guest
        // photo seats (billboard head) stay individual here.
        if (!photoUrl && !heritageAt) return null;
        const spec: FigureSpec = heritageAt
          ? heritageFigureSpec(`${table.id}:${i}`, heritageAt, palette.table)
          : {
              id: `${table.id}:${i}`,
              outfit: 'neutral',
              outfitColor: null,
              photoUrl,
              statusColor: palette.table,
            };
        return (
          <group key={i} position={[c.x, 0, c.z]} rotation={[0, ang, 0]}>
            {/* chairPlacements' faceY points local +Z OUTWARD (away from the
                table); the rig faces local +Z, so the π flip + the −0.04 nudge
                seat the figure facing the table — the couple lab's exact
                SeatedAvatar convention (FIGURE_NUDGE_M parity). Quality 'low'
                bakes the seated pose (phone crowd budget). */}
            <group position={[0, 0, -0.04]} rotation={[0, Math.PI, 0]}>
              <SeatedFigure spec={spec} quality="low" name={nameBySeat?.get(i) ?? ''} />
            </group>
            {mine ? (
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
                <ringGeometry args={[0.32, 0.42, 28]} />
                <meshBasicMaterial color={palette.accent} side={THREE.DoubleSide} transparent opacity={0.95} />
              </mesh>
            ) : null}
          </group>
        );
      })}
    </group>
  );
}

/* ── Yielding to the other people in the room ──────────────────────────────
 * The walk used to pass THROUGH every peer it rendered: `remoteMovers()` (the
 * producer) had no call site, and plan3d-scene's `REMOTE_MOVERS` consumer is a
 * hard-coded empty array whose own comment reads "empty (today, always)". Both
 * ends shipped; the wire between them did not. The couple's Lab has separated
 * its crowd since 2026-07 — this brings the public walk to the same behaviour
 * with the same constants, so a guest and a lab agent give each other the same
 * berth.
 *
 * ⚠ TWO BOUNDARIES, both load-bearing:
 *   1. Separation runs ONLY while translating. The walker stays MOUNTED but
 *      bodyless while its owner is seated (`bodyHidden`), and `posRef` feeds
 *      the shared-room broadcaster — so shoving a seated figure would slide a
 *      guest off their own chair in every peer's window.
 *   2. It runs ONLY when a peer is actually present. An empty room re-clamps
 *      nothing and allocates nothing: a solo walk moves exactly as it did
 *      before this change, which is the common case on a phone.
 */
/** Personal-space berth between movers — the couple lab crowd's exact value. */
const MOVER_MIN_DIST = 0.5;
/** O(n²) separation on a phone: yield to the 8 nearest, never grow the pass. */
const MAX_ROOM_MOVERS = 8;
/** The walker's own girth, so its EDGE clears a table it was pushed toward. */
const WALKER_BODY_R = 0.24;
/** Degenerate-escape heading for the re-clamp (a point exactly on a disc centre
 *  has no radial to push along) — module-scoped so the frame never allocates. */
const CLAMP_PERP: Vec2 = { x: 1, z: 0 };

/**
 * THE CHIBI BOUNCES — it does not glide.
 *
 * The chibi rig is jointless below the neck, so `pose`/`phase` have nothing to
 * drive and an avatar SLID across the floor while the blob ran. A leg cycle
 * needs joints; a hop does not — it is a whole-body translate and scale, so the
 * merge that removed the walk leaves the bounce fully available.
 *
 * ⚠ IT LANDS RATHER THAN FREEZING. The gait clock stops the instant the walk
 * ends, so reading it raw would park the figure mid-air at whatever height the
 * last frame happened to catch. `amp` eases to 0 on arrival and `chibiHop`
 * returns exact neutral there, so the hop settles onto the floor.
 *
 * Reduced motion gets no bounce at all — the whole point of that setting is not
 * to be moved at, and this is decoration, not information.
 */
function ChibiBounce({
  phaseRef,
  moving,
  dancing = false,
  id = 'guest-self',
  children,
}: {
  phaseRef: React.MutableRefObject<number>;
  moving: boolean;
  /** On the dance floor and at rest — the SAME condition that puts the rig
   *  figure into `pose="dance"`. The chibi has no limbs to swing, so it
   *  dances with what it has (lib/figure-rig chibiDance): bounce, lean, turn,
   *  and a head bob on the one group the rig mounts separately for this. */
  dancing?: boolean;
  id?: string;
  children: React.ReactNode;
}) {
  const g = useRef<THREE.Group>(null);
  const amp = useRef(0);
  const danceAmp = useRef(0);
  const headRef = useRef<THREE.Group | null>(null);
  const dance = useRef<ChibiDance>({ lift: 0, scaleY: 1, scaleXZ: 1, sway: 0, turn: 0, headTilt: 0, headNod: 0 });
  const reduced = usePrefersReducedMotion();
  useFrame((state, delta) => {
    const grp = g.current;
    if (!grp) return;
    if (reduced) {
      grp.position.y = 0;
      grp.scale.set(1, 1, 1);
      grp.rotation.set(0, 0, 0);
      return;
    }
    // The chibi's head group, found once: chibi-figure.tsx flags it on the
    // figure's own root (`userData.headGroup = <group>`), one level down.
    if (!headRef.current) {
      grp.traverse((o) => {
        const hg = (o.userData as { headGroup?: unknown }).headGroup;
        if (!headRef.current && hg instanceof THREE.Group) headRef.current = hg;
      });
    }
    const hopTarget = moving ? 1 : 0;
    amp.current += (hopTarget - amp.current) * damp(0.06, delta);
    const danceTarget = dancing && !moving ? 1 : 0;
    danceAmp.current += (danceTarget - danceAmp.current) * damp(0.08, delta);
    const hop = chibiHop(phaseRef.current, amp.current);
    const d = chibiDance(id, state.clock.elapsedTime, danceAmp.current, dance.current);
    grp.position.y = hop.lift + d.lift;
    grp.scale.set(hop.scaleXZ * d.scaleXZ, hop.scaleY * d.scaleY, hop.scaleXZ * d.scaleXZ);
    grp.rotation.set(0, d.turn, d.sway);
    const head = headRef.current;
    if (head) head.rotation.set(d.headNod, 0, d.headTilt);
  });
  return <group ref={g}>{children}</group>;
}

/** The guest's own avatar: auto-walks to `target`, re-paths whenever it changes. */
/**
 * 🎥 THE CHASE VIEW (owner, 5 Dec 2026: *"it needs to be in the perspective like the GTA … so they see on the correct
 * perspective where to go from the entrance"* · *"the camera must move with the avatar"*). On "Your seat" the glide
 * lands BEHIND the guest standing at the door, a little above their shoulder, looking into the room; from then on,
 * whenever their figure walks, the camera goes with it. Standing still or seated, they may drag to look around.
 */
// `doorUp` / `craneM`: at the door the view starts ABOVE the entrance arch (≈ 3.3 m with its flowers — `EntranceArch`)
// and comes down to the shoulder over the first metres, so the landing never sits inside the arch's balloons.
const CHASE = { back: 3.4, up: 2.4, doorUp: 3.8, craneM: 3.5, ahead: 3.2, lookY: 0.9, wallGap: 0.4, followS: 0.01, turnS: 0.05, stepM: 0.3, stillS: 0.5 } as const;

function chaseDirFrom(from: Vec2, to: Vec2 | null): Vec2 {
  if (!to) return { x: 0, z: -1 };
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const l = Math.hypot(dx, dz);
  return l > 1e-3 ? { x: dx / l, z: dz / l } : { x: 0, z: -1 };
}

/** The camera behind `at`, facing `dir` — held inside the room's walls, so it never looks through one. */
function chaseEye(at: Vec2, dir: Vec2, room: { w: number; d: number }, door: Vec2): THREE.Vector3 {
  const hx = room.w / 2 - CHASE.wallGap;
  const hz = room.d / 2 - CHASE.wallGap;
  const x = Math.max(-hx, Math.min(hx, at.x - dir.x * CHASE.back));
  const z = Math.max(-hz, Math.min(hz, at.z - dir.z * CHASE.back));
  const near = Math.max(0, 1 - Math.hypot(at.x - door.x, at.z - door.z) / CHASE.craneM);
  return new THREE.Vector3(x, CHASE.up + (CHASE.doorUp - CHASE.up) * near, z);
}

function chaseAim(at: Vec2, dir: Vec2): THREE.Vector3 {
  return new THREE.Vector3(at.x + dir.x * CHASE.ahead, CHASE.lookY, at.z + dir.z * CHASE.ahead);
}

function ChaseCam({
  posRef,
  door,
  firstDir,
  room,
  glidingRef,
}: {
  posRef: React.MutableRefObject<Vec2 | null>;
  door: Vec2;
  firstDir: Vec2;
  room: { w: number; d: number };
  glidingRef: React.MutableRefObject<boolean>;
}) {
  const { camera } = useThree();
  const controls = useThree((st) => st.controls) as unknown as { target: THREE.Vector3; enabled: boolean } | null;
  const dir = useRef<Vec2>(firstDir);
  const prev = useRef<Vec2 | null>(null);
  const aim = useRef<THREE.Vector3 | null>(null);
  /** Seconds the figure has stood still — past `CHASE.stillS` the view is the guest's to drag (look-around). */
  const still = useRef(0);
  const chasing = useRef(true);
  useFrame((_, delta) => {
    if (glidingRef.current) return;
    const p = posRef.current;
    if (!p) return;
    const last = prev.current;
    prev.current = { x: p.x, z: p.z };
    let moved = 0;
    if (last) {
      const dx = p.x - last.x;
      const dz = p.z - last.z;
      moved = Math.hypot(dx, dz);
      // A real step turns the view with them; a jump (the walker's first frame back at the door) is not a step.
      if (moved > 1e-4 && moved < 1) {
        const k = damp(CHASE.turnS, delta);
        const nx = dir.current.x + (dx / moved - dir.current.x) * k;
        const nz = dir.current.z + (dz / moved - dir.current.z) * k;
        const l = Math.hypot(nx, nz) || 1;
        dir.current = { x: nx / l, z: nz / l };
      } else if (moved >= 1) moved = 0;
    }
    // 🚶 WALKING → THE CAMERA GOES WITH THEM (owner, 5 Dec 2026: "the camera must move with the avatar"). Every walk —
    // the door-to-chair walk, a tap on the floor, "Back to my seat" — and no touch stops it. Standing still or seated,
    // the view is theirs to drag; the next step takes it back.
    still.current = moved > CHASE.stepM * Math.max(delta, 1e-3) ? 0 : still.current + delta;
    const walking = still.current < CHASE.stillS;
    if (!walking) {
      if (chasing.current) {
        chasing.current = false;
        if (controls) {
          if (aim.current) controls.target.copy(aim.current);
          controls.enabled = true;
        }
      }
      return;
    }
    if (!chasing.current) {
      chasing.current = true;
      // Pick the chase up from where the guest left the view (its own heading), not a snap.
      aim.current = controls ? controls.target.clone() : aim.current;
    }
    if (controls) controls.enabled = false;
    const k = damp(CHASE.followS, delta);
    camera.position.lerp(chaseEye(p, dir.current, room, door), k);
    const want = chaseAim(p, dir.current);
    aim.current = aim.current ? aim.current.lerp(want, k) : want;
    camera.up.set(0, 1, 0);
    camera.lookAt(aim.current);
    if (controls) controls.target.copy(aim.current);
  });
  return null;
}

function GuestAvatar({
  entrance,
  target,
  seat,
  isSeatTarget,
  dance = false,
  room,
  seatObstacles,
  roamObstacles,
  walls,
  onArrive,
  palette,
  posRef,
  remotesRef,
  waveUntil = 0,
  avatar = null,
  look = null,
  bodyHidden = false,
  holdRef,
}: {
  entrance: Vec2;
  target: Vec2;
  /** The guest's own table + seat, so the seat walk can route around it. */
  seat: { table: Lab3DTable; seatNumber: number } | null;
  /** True when `target` is the guest's seat (walk-to-seat), false for a roam tap. */
  isSeatTarget: boolean;
  /** True when `target` is ON the dance floor — on arrival the figure dances
   *  (looping) instead of standing. `roamObstacles` is then the dance-skipped
   *  set (the parent swaps it) so the walk can steer onto the floor. */
  dance?: boolean;
  room: { w: number; d: number };
  /** Full obstacle set (destination table INCLUDED) for the seat walk. */
  seatObstacles: { c: Vec2; r: number }[];
  /** Obstacle set with the guest's own table skipped, for free-roam taps (and,
   *  for a dance target, the dance-floor disc skipped too — parent-swapped). */
  roamObstacles: { c: Vec2; r: number }[];
  /** 🏛 The room's venue parts in world metres: a walk the guest steers themselves stops short of a closed airwall
   *  (`stopShortOfAirwall`) — its steering cannot route round a wall the hall's whole depth. */
  walls: VenueParts3DWorld;
  /** Fired once when a walk-to-seat reaches the chair — hides the beacon. */
  /** Seat walks only: fired once when the figure reaches the approach point,
   *  with the heading it stopped on and its frozen gait phase — both feed the
   *  sit clip's arrival blend. */
  onArrive?: (arriveHeading: number, arrivePhase: number) => void;
  palette: Lab3DPalette;
  /** Shared-room (slice 8): the scene writes this each frame so a broadcaster can
   *  read the viewer's live floor position without touching this walk loop. */
  posRef?: React.MutableRefObject<Vec2 | null>;
  /** Live shared-room peers, as a REF so a peer moving never re-renders this
   *  walk loop. Absent/empty → the separation pass is skipped entirely. */
  remotesRef?: React.MutableRefObject<RemoteMap>;
  /** Local-clock ms until the viewer's OWN figure should wave (optimistic "say
   *  hi"). 0 = not waving. */
  waveUntil?: number;
  /** The viewer's own chibi, or null to keep the shipped blob figure. Resolved
   *  by `selfFigureAvatar`, which returns null for the flag-off path and for
   *  every guest with no stored config — i.e. everyone, today. */
  avatar?: ChibiAvatarConfig | null;
  /** Heritage: the viewer's look rides the SAME blob path on a dressed spec. */
  look?: HeritageAvatarConfig | null;
  /** True while <SitController> owns the body. The walker stays MOUNTED and
   *  keeps tracking its position (so standing up again resumes from the seat
   *  instead of teleporting to the entrance) but draws nothing — there must
   *  only ever be one of you in the room. */
  bodyHidden?: boolean;
  /** 🚶 Embedded: true while the room is still growing out of the map — the walk waits at the door, so the guest SEES
   *  their figure cross the room once the camera has landed (owner, 4 Dec 2026: "the 3d version will show their avatar
   *  walking to their table"). */
  holdRef?: React.MutableRefObject<boolean>;
}) {
  const ref = useRef<THREE.Group>(null);
  const path = useRef<Vec2[]>([]);
  const idx = useRef(0);
  const pos = useRef<Vec2>({ x: entrance.x, z: entrance.z });
  const arrivedRef = useRef(false);
  // Predictive-separation history: last committed position + the velocity it
  // realised. Mutated per frame, never rendered.
  const prevPosRef = useRef<Vec2 | null>(null);
  const velRef = useRef<AgentVel | undefined>(undefined);
  // Read here, not passed down: this is the component that actually MOVES, and
  // the walk is the only thing on this surface a reduced-motion viewer needs
  // spared. See the short-circuit in useFrame below.
  const reduced = usePrefersReducedMotion();
  // Gait phase clock for the kit figure — advances at the RUN cadence (this
  // avatar translates at 2.2 m/s, a jog; the run cycle's quicker steps are
  // what keep the feet from sliding — ChameleonMovement port 2026-07-09)
  // while translating and FREEZES on arrival, so the limbs stop swinging
  // exactly when the figure stops. The rig carries its own pelvis bob, so the
  // GROUP no longer hops.
  const phaseRef = useRef(0);
  // Run → stand blend on arrival (the kit eases presets over ~⅓ s); a frozen
  // mid-stride reads as a glitch otherwise. Reset when a new destination starts.
  const [atRest, setAtRest] = useState(false);
  const restedRef = useRef(false);
  // Shared-room "say hi": the viewer's own figure pauses to wave while waveUntil
  // is in the future (optimistic — the wave is broadcast to peers separately).
  const [waving, setWaving] = useState(false);
  const wavingRef = useRef(false);
  // 🏛 True when the walk stopped short of a closed airwall: the guest stands there, never dances at the wall.
  const [walledOff, setWalledOff] = useState(false);

  // The viewer's own figure — accent-tinted mannequin (self semantics; the
  // pre-kit avatar was the accent capsule), never a photo. Neutral stays
  // reserved for the anonymous seated crowd. statusColor is EMPTY (the kit's
  // "no ring" sentinel): the pre-kit capsule avatar had no floor status ring,
  // and the moving avatar drawing one would slide an accent disc across the
  // floor tracking the viewer. "You" is marked by the accent pointLight glow
  // (kept below) + the separate gold seat ring GuestTable draws — not a ring
  // on the walking figure.
  const selfSpec = useMemo<FigureSpec>(
    () =>
      look
        ? heritageFigureSpec('guest-self', look, '')
        : { id: 'guest-self', outfit: 'neutral', outfitColor: palette.accent, statusColor: '' },
    [palette.accent, look],
  );

  useEffect(() => {
    const start = pos.current;
    // Walking to my seat: route AROUND my own table and step in from outside.
    // Free-roam tap: steer straight to the tapped point (own table skipped so I
    // can stand right by my chair).
    if (isSeatTarget && seat) {
      const p = seatApproachPath(start, seat.table, seat.seatNumber, room, seatObstacles, 0.2);
      // STOP BESIDE THE CHAIR, NOT ON IT. seatApproachPath's last waypoint is
      // the chair itself (its own test pins "path ends exactly on the chair"),
      // which is right for a walk that ends standing and wrong for one that
      // ends SITTING — the walker used to finish inside the seat. The last
      // 0.55 m belongs to <SitController>, which steps into the gap it leaves
      // while pulling the chair back. Same retarget the demo scene does.
      const sp = seatWorld(seat.table, seat.seatNumber, room);
      if (p.length > 0) p[p.length - 1] = approachPoint(sp, SIT_TIMING.APPROACH_M);
      path.current = p;
    } else {
      // 🏛 Never past a closed airwall: the walk ends on the guest's own side of it.
      const end = stopShortOfAirwall(walls, start, target);
      path.current = steerPath(start, end, roamObstacles, 0.2);
      setWalledOff(end !== target);
    }
    idx.current = 0;
    arrivedRef.current = false; // a new destination → not there yet
    restedRef.current = false;
    setAtRest(false);
  }, [target, isSeatTarget, seat, room, seatObstacles, roamObstacles, walls, dance]);

  useFrame((_, delta) => {
    const g = ref.current;
    if (!g) return;
    const p = path.current;
    if (idx.current < p.length - 1) {
      if (holdRef?.current) return; // still gliding in: wait at the door
      // REDUCED MOTION — complete without animating, the contract every other
      // surface already keeps (the demo teleports, the lab skips the walk, the
      // kit holds STAND_BASE). This surface was the exception: the hook only
      // stopped the beacon pulse, so a viewer who asked for reduced motion
      // still got a FROZEN mannequin gliding 2.2 m/s across the room on load —
      // motion without the gait that explains it, which is the worse half.
      // Jump to the destination; the arrival branch below fires next frame and
      // the walk's completion callbacks run exactly as they always do.
      if (reduced) {
        const end = p[p.length - 1]!;
        g.position.x = end.x;
        g.position.z = end.z;
        idx.current = p.length - 1;
        return;
      }
      const next = p[idx.current + 1]!;
      const dx = next.x - g.position.x;
      const dz = next.z - g.position.z;
      const dist = Math.hypot(dx, dz);
      const step = 2.2 * delta;
      if (dist <= step) {
        g.position.x = next.x;
        g.position.z = next.z;
        idx.current += 1;
      } else {
        g.position.x += (dx / dist) * step;
        g.position.z += (dz / dist) * step;
        // Shortest-arc smoothing, NOT a snap. `rotation.y = atan2(...)` turned
        // the figure in a single frame, so a tap behind them flipped the body
        // 180° instantly. Same idiom the demo Walker and the remote-player
        // renderer use; damp() keeps it identical at 30fps and 120fps.
        g.rotation.y = lerpAngle(g.rotation.y, Math.atan2(dx, dz), damp(0.015, delta));
      }
      // Advance the gait while translating; the rig's own pelvis bob keeps the
      // group grounded (no whole-body hop).
      phaseRef.current += delta * RUN_CLOCK_RAD_S;
      // ── Weave around the people who are actually here ──────────────────
      // Predictive: the walker enters carrying last frame's REALISED velocity,
      // so an approaching peer is sidestepped early instead of shoved on
      // contact. `delta` rides along so the push is a per-second rate (same
      // sidestep at 30 Hz and 120 Hz), not a per-frame impulse.
      const room3d = remotesRef?.current;
      if (room3d && room3d.size > 0) {
        const self = { x: g.position.x, z: g.position.z };
        const movers = remoteMovers(room3d, self, Date.now(), MAX_ROOM_MOVERS);
        if (movers.length > 0) {
          const v = velRef.current;
          const steered = separateAgents(
            [v ? { ...self, vel: v } : self, ...movers],
            MOVER_MIN_DIST,
            delta,
          )[0]!;
          // LOAD-BEARING, and it runs LAST: a sidestep can push the figure into
          // a table the pre-routed path had already cleared, so the frame ends
          // by re-clamping out of the SAME obstacle set the path was built from.
          // Without this, dodging a peer is how you walk through a table.
          const clamped = pushOutOfDiscs(
            steered,
            isSeatTarget ? seatObstacles : roamObstacles,
            CLAMP_PERP,
            WALKER_BODY_R,
          );
          g.position.x = clamped.x;
          g.position.z = clamped.z;
        }
      }
    } else {
      // Reached the path end — freeze the gait, ease run → stand, and (seat
      // walks only) retire the destination beacon.
      if (!restedRef.current) {
        restedRef.current = true;
        setAtRest(true);
      }
      if (isSeatTarget && !arrivedRef.current) {
        arrivedRef.current = true;
        // Hand the body to the sit clip: its heading starts the shortest-arc
        // turn, and its frozen gait phase lets the controller paint the first
        // seated frame in the pose the walker stopped in (same pose + same
        // phase ⇒ identical joints, no one-frame snap to neutral).
        onArrive?.(g.rotation.y, phaseRef.current);
      }
    }
    pos.current = { x: g.position.x, z: g.position.z };
    // Realised velocity for the NEXT frame's predictive pass — delta-divided
    // (m/s) so a 30 Hz and a 120 Hz frame project identically. undefined = no
    // history yet, which separateAgents treats as reactive-only.
    const dt = Math.max(delta, 1e-4);
    velRef.current = prevPosRef.current
      ? {
          x: (pos.current.x - prevPosRef.current.x) / dt,
          z: (pos.current.z - prevPosRef.current.z) / dt,
        }
      : undefined;
    prevPosRef.current = pos.current;
    // Share the live position for the shared-room broadcaster (no-op when absent).
    if (posRef) posRef.current = pos.current;
    // Track the optimistic self-wave as React state (changes rarely, not per frame).
    const w = waveUntil > Date.now();
    if (w !== wavingRef.current) {
      wavingRef.current = w;
      setWaving(w);
    }
  });

  return (
    <group ref={ref} position={[entrance.x, 0, entrance.z]}>
      {/* The shared articulated kit figure — the ONE human implementation, now
          on the public walk too. `phase` takes the gait CLOCK ref (read inside
          the figure's own useFrame, no per-frame React re-render); the pose
          eases run → stand on arrival ('run', not 'walk' — this avatar jogs at
          2.2 m/s and the scurry cycle matches; ChameleonMovement port
          2026-07-09). Always quality 'high': this is the single viewer figure
          that owns the camera, not the 'low'-tier crowd. */}
      {/* THE PAYOFF: when this guest made an avatar, the figure walking their
          room is THEM — the same <ChibiFigure> the maker previewed, so what
          they built is what they get.

          ⚠ NO GAIT ON THE CHIBI PATH. The chibi rig is jointless below the
          neck (lib/chibi-geometry.ts merges legs, shoes and outfit into single
          buffers), so `pose` / `phase` have nothing to drive: an avatar figure
          GLIDES where the blob runs. That is a real regression in motion, and
          it is why NEXT_PUBLIC_FIGURE_CHIBI must NOT be flipped on until the
          rig spec's § 11 pose PR lands. It is deliberately not faked here.

          Every guest without an avatar keeps the blob below, byte-identical —
          pinned by lib/venue-avatars.test.ts. */}
      {bodyHidden ? null : (
        <>
          {avatar ? (
            <ChibiBounce phaseRef={phaseRef} moving={!atRest} dancing={atRest && dance && !walledOff && !waving} id={selfSpec.id}>
              <ChibiFigure id={selfSpec.id} config={avatar} castShadow />
            </ChibiBounce>
          ) : (
            <Figure
              spec={selfSpec}
              pose={waving ? 'stand' : atRest ? (dance && !walledOff ? 'dance' : 'stand') : 'run'}
              idleClip={waving ? 'wave' : undefined}
              phase={phaseRef}
              quality="high"
            />
          )}
          {/* Keep the soft accent glow that has always marked "you". */}
          <pointLight position={[0, 1.2, 0]} intensity={0.5} distance={3.5} color={palette.accent} />
        </>
      )}
    </group>
  );
}

/**
 * A pulsing gold floor ring on the target chair, shown while the guest's avatar
 * walks to it so they can SEE their seat before it arrives. Sized as an outer
 * halo around the static "your seat" ring so the two read as one growing mark.
 */
function SeatDestinationMarker({ position, color }: { position: Vec2; color: string }) {
  const ring = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const s = 1 + Math.sin(clock.elapsedTime * 2.0) * 0.18;
    if (ring.current) ring.current.scale.set(s, s, 1);
  });
  return (
    <group position={[position.x, 0, position.z]}>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <ringGeometry args={[0.54, 0.74, 40]} />
        <meshBasicMaterial color={color} transparent opacity={1} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/** A stable per-session player id (no PII). crypto.randomUUID in browsers; a
 *  cheap fallback otherwise. */
function makeSelfId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `g-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

export default function GuestVenue3D({
  scene,
  eventId,
  selfName,
  embedded = false,
  paused = false,
  onLook,
  walkFrom = 0,
}: {
  scene: VenueScene;
  /** Event UUID → the shared-room channel scope (slice 8). Absent → single-player. */
  eventId?: string | null;
  /** The viewer's display name for the presence roster (falls back to "Guest"). */
  selfName?: string | null;
  /**
   * 🧊 Drawn IN the guest's "Your seat" map (owner-approved drawing "Your seat, 2D and 3D", 4 Dec 2026): the room fills
   * the map's box, grows out of the map and folds back into it (`RoomGlide`), and leaves the page's own words to say
   * where they sit (no caption over the room). `/venue` passes nothing and is unchanged.
   */
  embedded?: boolean;
  /** Embedded and folded away: the room stops drawing (no battery spent on a hidden canvas). */
  paused?: boolean;
  /** Embedded: the guest started turning the room — the page offers the way back to their seat. */
  onLook?: () => void;
  /** 🚶 Embedded: bumped on every fresh way into 3D — the guest's figure starts again at the entrance and walks to their
   *  table (owner, 4 Dec 2026: "the 3d version will show their avatar walking to their table"). */
  walkFrom?: number;
}) {
  const reduced = usePrefersReducedMotion();
  const glidingRef = useRef(false);
  // 📱 The phone's 3D budget (`phone-gpu-budget.tsx`, owner 2026-10-29): a capped pixel ratio on a phone, and an honest
  // line instead of a dead canvas when the browser takes WebGL away.
  const phoneGpu = usePhoneGpu();
  const webgl = useWebglContextLost();
  // Shared room (slice 8): a stable per-session identity + the realtime hook. The
  // hook is inert unless NEXT_PUBLIC_PLAN3D_SHARED_ROOM is on AND there's an
  // eventId, so the single-player walk is byte-identical by default.
  const selfIdRef = useRef<string>('');
  if (!selfIdRef.current) selfIdRef.current = makeSelfId();
  // The viewer's OWN chibi (null for everyone who never made one — the room is
  // unchanged for them; lib/venue-avatars.test.ts pins it). Hoisted above `me`
  // because presence now carries it (C6b): every peer draws this person as
  // their avatar while they cross the room, not only once they sit.
  const selfAvatar = useMemo<GuestAvatar | null>(
    () => resolveGuestAvatar(scene.you?.avatarConfig, 'guest-self', guestAvatarsEnabled()),
    [scene.you],
  );
  const me = useMemo<LocalPlayer | null>(
    () =>
      PLAN3D_SHARED_ROOM_ENABLED && eventId
        ? { id: selfIdRef.current, name: selfName?.trim() || 'Guest', color: colorFromId(selfIdRef.current), avatar: selfAvatar?.config ?? null }
        : null,
    [eventId, selfName, selfAvatar],
  );
  const sharedRoom = usePlan3dRoom(eventId ?? null, me);
  const walkerPosRef = useRef<Vec2 | null>(null);
  // Latest-value mirror of the live peer map. Written during render (idempotent,
  // no subscription) so the walk loop reads the CURRENT peers without a peer's
  // every move re-rendering the scene.
  const remotesRef = useRef<RemoteMap>(sharedRoom.remotes);
  remotesRef.current = sharedRoom.remotes;

  const floor: Lab3DFloor = useMemo(
    () => ({
      venueWidthM: scene.floor.venueWidthM,
      venueLengthM: scene.floor.venueLengthM,
      stage: scene.floor.stage,
      entrance: {
        ...scene.floor.entrance,
        // v7 public_venue_scene carries entrance kind/depth; keep a fallback for
        // older / cached payloads so the walk still renders a plain door.
        kind: scene.floor.entrance.kind ?? 'door',
        depthM: scene.floor.entrance.depthM ?? 3,
      },
      dance: scene.floor.dance,
      published: true,
      venueParts: scene.floor.venueParts ?? null,
    }),
    [scene],
  );
  const room = useMemo(() => roomSize(floor), [floor]);
  // MB15: the RESOLVED board — majors AND palette style. The guest walk and
  // the couple's own lab must never disagree about the colour of the room the
  // guest is standing in, so both go through `resolveRoomPalette`.
  const palette = useMemo(
    () => (scene.rolePalette ? resolveRoomPalette(scene.rolePalette) : resolvePalette([])),
    [scene.rolePalette],
  );
  // MB15: the dress-code palette a stranger's seat colour is drawn from, with
  // every untouched role filled in from the derived board — the same colours
  // section 02 shows the couple. A board that never hand-edited `guest` used to
  // reach `guestAttireColor` with nothing and dress the whole room white.
  const attirePalette = useMemo(
    () => (scene.rolePalette ? resolveDisplayPalette(scene.rolePalette) : null),
    [scene.rolePalette],
  );
  // Wave 2b: the couple's reception treatments + venue archetype reach the guest
  // walk (v4 payload). `receptionDesign` is sanitized against RECEPTION_PARTS; the
  // archetype swaps the room shell + floor tone + sky background.
  const receptionDesign = useMemo(() => sanitizeReceptionDesign(scene.receptionDesign), [scene.receptionDesign]);
  const archetype = useMemo(() => archetypeFor(scene.venueSetting), [scene.venueSetting]);
  const archFloorColor = useMemo(() => archetypeFloorColor(archetype, palette), [archetype, palette]);
  const bgColor = useMemo(() => archetypeBackground(archetype), [archetype]);
  // 🐍 A joined serpentine stands welded as the host's plan lays it (`relaidVenueSceneTables`: a set saved apart after the
  // room changed size is laid again, as Guests › 3D room and the print do), its chairs along the whole curve, where the 2D
  // plan draws them (`withSerpentineUnitChairs`).
  const tables: Lab3DTable[] = useMemo(
    () => withSerpentineUnitChairs(relaidVenueSceneTables(scene.tables, floor).map(venueSceneTable), room),
    [scene, floor, room],
  );
  // Placed venue fixtures (v2 payload). Scene-object kinds are guarded against
  // the canonical catalog so a stray kind never breaks the union; unknown kinds
  // drop out of both the render and the obstacle set.
  const knownKinds = useMemo(() => new Set<string>(VENUE_OBJECT_CATALOG.map((o) => o.kind)), []);
  const sceneObjects = useMemo<Lab3DSceneObject[]>(
    () =>
      scene.objects
        .filter((o) => knownKinds.has(o.kind))
        .map((o, i) => ({
          id: `obj-${i}`,
          kind: o.kind as VenueObjectKind,
          label: null,
          xPct: o.xPct,
          yPct: o.yPct,
          rotationDeg: o.rotationDeg,
        })),
    [scene.objects, knownKinds],
  );
  const booths = useMemo<Lab3DBooth[]>(
    () =>
      (scene.booths ?? []).map((b) => ({
        id: b.id,
        kind: b.kind,
        label: b.label,
        xPct: b.xPct,
        yPct: b.yPct,
        offerings: b.offerings ?? null,
        vendor: b.vendor ?? null,
      })),
    [scene.booths],
  );
  const signs = useMemo<Lab3DSign[]>(
    () => (scene.signs ?? []).map((s) => ({ id: s.id, label: s.label, xPct: s.xPct, yPct: s.yPct, rotationDeg: s.rotationDeg })),
    [scene.signs],
  );
  const cocktail = useMemo<Lab3DCocktail>(() => scene.cocktail ?? null, [scene.cocktail]);
  // Fixture avoidance discs — merged into BOTH walk sets so the auto-walk and
  // every roam tap round the buffet / booth / cocktail room just like a table.
  const entrance = useMemo<Vec2>(
    () => (floor.entrance.enabled ? pctToWorld(floor.entrance.xPct, floor.entrance.yPct, room) : pctToWorld(50, 96, room)),
    [floor, room],
  );
  const coldSpark = sel(receptionDesign, 'tunnel', 'style') === 'cold_spark';
  const fixtureObstacles = useMemo(
    () => [
      ...sceneObjectObstacles(sceneObjects, room),
      // Template-aware (booth kit 2026-07-08): a templated booth registers
      // its chassis' authored footprint discs; the rest keep the classic disc.
      ...templateBoothObstacles(booths, room),
      ...signObstacles(signs, room),
      ...cocktailObstacles(cocktail, room),
      // Cold-spark entrance tunnel (tunnel catalog 2026-07-08): its 8 machine
      // boxes register like booth chassis discs (r 0.3; centre channel clear).
      ...(coldSpark ? coldSparkObstacles(entrance, room) : []),
    ],
    [sceneObjects, booths, signs, cocktail, room, coldSpark, entrance],
  );

  const occByTable = useMemo(() => new Map(scene.occupancy.map((o) => [o.table, new Set(o.seats)])), [scene]);

  // Resolved guest photos, indexed table → (seat number → display URL). Only
  // populated for a token holder + a host setting that returns photos ('table' /
  // 'all'); null/failed refs are skipped so a seat with a broken photo falls back
  // to its plain token. Seat numbers ARE the chair indices (same key occupancy
  // uses), so GuestTable can look each chair up directly.
  const photoByTable = useMemo(() => {
    const m = new Map<string, Map<number, string>>();
    for (const p of scene.photos ?? []) {
      if (!p.photoUrl) continue;
      let seats = m.get(p.table);
      if (!seats) {
        seats = new Map<number, string>();
        m.set(p.table, seats);
      }
      seats.set(p.seatNumber, p.photoUrl);
    }
    return m;
  }, [scene.photos]);
  // Names we can pair to a photo's initials fallback: only the token holder's own
  // tablemates carry names ('all' widens faces, never names), so this map is scoped
  // to the guest's own table by seat number. Purely a fallback aid — the initials
  // only surface if a photo texture fails to load.
  const nameByTable = useMemo(() => {
    const m = new Map<string, Map<number, string>>();
    if (scene.you) {
      const seats = new Map<number, string>();
      for (const tm of scene.you.tablemates) seats.set(tm.seatNumber, tm.name);
      m.set(scene.you.table, seats);
    }
    return m;
  }, [scene.you]);
  // The viewer's OWN chibi, or null to keep the shipped blob figure. Null for
  // the whole flag-off path and for every guest who never made one — which is
  // everyone in production today, and is exactly what keeps this room
  // unchanged for them (lib/venue-avatars.test.ts pins it).

  // Warm the texture cache once so the first frame paints faces, not tokens.
  useEffect(() => {
    preloadGuestPhotos((scene.photos ?? []).map((p) => p.photoUrl));
  }, [scene.photos]);

  // The anonymous seated crowd — every occupied seat that ISN'T the viewer's own
  // (accent + gold ring) and ISN'T a photo seat (billboard head) — collapsed to
  // ONE <InstancedSeatedCrowd> for the whole room (~22 draws + zero per-figure
  // useFrame, vs. 14×N meshes + N no-op subscribers). Strangers are still
  // ringless (statusColor was always '' here), so no ring batch is drawn — but
  // since 2026-09-02 they are no longer untinted: each wears a colour from the
  // couple's guest dress-code palette, chosen by SEAT (see `guestAttireColor`,
  // which carries the owner decision and why it leaves the privacy lock's
  // purpose intact). No guest palette → null → the old white mannequin. Each
  // world matrix reproduces the exact table→seat→nudge nesting the individual
  // <SeatedFigure> used (proven in figure-sit-bake.test.ts).
  // C6 — which seats have an avatar config. Same shape as photoByTable. Each
  // config is re-validated by the ONE fallback rule (selfFigureAvatar), so junk
  // from an older payload declines to the mannequin, never to a hash-rolled
  // default — the server never invents an avatar, and neither does the room.
  const avatarByTable = useMemo(() => {
    const m = new Map<string, Map<number, unknown>>();
    for (const a of scene.avatars ?? []) {
      if (a.config == null) continue;
      let seats = m.get(a.table);
      if (!seats) {
        seats = new Map<number, unknown>();
        m.set(a.table, seats);
      }
      seats.set(a.seatNumber, a.config);
    }
    return m;
  }, [scene.avatars]);

  // THE SPLIT: a seat whose guest made an avatar is drawn by the chibi crowd;
  // every other occupied seat stays a neutral mannequin. Both are one batch set
  // for the whole room; the chibi half is empty until somebody opts in, and the
  // whole thing collapses to the mannequin crowd while the chibi flag is off.
  const chibiSeats = useMemo<ChibiSeat[]>(() => {
    if (!guestAvatarsEnabled()) return [];
    const out: ChibiSeat[] = [];
    for (const t of tables) {
      const seatsWithAvatar = avatarByTable.get(t.id);
      if (!seatsWithAvatar || seatsWithAvatar.size === 0) continue;
      const occupied = occByTable.get(t.id);
      if (!occupied || occupied.size === 0) continue;
      const chairs = tableChairPlacements(t);
      const home = pctToWorld(t.xPct, t.yPct, room);
      const tableFaceY = (-t.rotationDeg * Math.PI) / 180;
      const yourSeat = scene.you?.table === t.id ? scene.you.seatNumber : null;
      const photoBySeat = photoByTable.get(t.id);
      for (let i = 0; i < chairs.length; i++) {
        if (!occupied.has(i) || yourSeat === i || photoBySeat?.get(i)) continue;
        const ga = resolveGuestAvatar(seatsWithAvatar.get(i), `${t.id}:${i}`, true);
        if (!ga || ga.style !== 'chibi') continue; // heritage seats are individual <SeatedFigure>s
        const c = chairs[i]!;
        out.push({
          matrix: seatedFigureMatrix({ homeX: home.x, homeZ: home.z, tableFaceY, seatX: c.x, seatZ: c.z, seatFaceY: c.faceY }),
          config: ga.config,
        });
      }
    }
    return out;
  }, [tables, occByTable, avatarByTable, photoByTable, room, scene.you]);
  // The seats the mannequin loop must skip — keyed exactly as above.
  const chibiSeatKeys = useMemo(() => {
    const s = new Set<string>();
    if (!guestAvatarsEnabled()) return s;
    for (const t of tables) {
      const seatsWithAvatar = avatarByTable.get(t.id);
      if (!seatsWithAvatar) continue;
      for (const [i, stored] of seatsWithAvatar) {
        // ANY resolved style leaves the mannequin crowd: chibi → the chibi
        // crowd, heritage → an individual dressed <SeatedFigure> at the table.
        if (resolveGuestAvatar(stored, `${t.id}:${i}`, true)) s.add(`${t.id}:${i}`);
      }
    }
    return s;
  }, [tables, avatarByTable]);

  const crowdSeats = useMemo<SeatedInstance[]>(() => {
    const out: SeatedInstance[] = [];
    for (const t of tables) {
      const occupied = occByTable.get(t.id);
      if (!occupied || occupied.size === 0) continue;
      const chairs = tableChairPlacements(t);
      const home = pctToWorld(t.xPct, t.yPct, room);
      const tableFaceY = (-t.rotationDeg * Math.PI) / 180;
      const yourSeat = scene.you?.table === t.id ? scene.you.seatNumber : null;
      const photoBySeat = photoByTable.get(t.id);
      for (let i = 0; i < chairs.length; i++) {
        if (!occupied.has(i) || yourSeat === i || photoBySeat?.get(i)) continue;
        if (chibiSeatKeys.has(`${t.id}:${i}`)) continue; // drawn by the chibi crowd
        const c = chairs[i]!;
        out.push({
          matrix: seatedFigureMatrix({
            homeX: home.x,
            homeZ: home.z,
            tableFaceY,
            seatX: c.x,
            seatZ: c.z,
            seatFaceY: c.faceY,
          }),
          // Seat-keyed, NEVER guest-keyed — the whole reason this is allowed.
          color: guestAttireColor(attirePalette, `${t.id}:${i}`),
        });
      }
    }
    return out;
  }, [tables, occByTable, photoByTable, room, scene.you, attirePalette, chibiSeatKeys]);

  // Two obstacle sets, both including the stage + dance floor (via floorObstacles;
  // venue-object discs slot in once the object render lands):
  //  · seatObstacles = EVERY table, so the walk-to-seat routes around the guest's
  //    own table and steps in from outside (no more cutting across the tabletop).
  //  · roamObstacles skips the guest's own table so a free-roam tap can land them
  //    right at their chair.
  const seatObstacles = useMemo(
    () => [...floorObstacles(floor, tables, room, []), ...fixtureObstacles],
    [floor, tables, room, fixtureObstacles],
  );
  const roamObstacles = useMemo(
    () => [...floorObstacles(floor, tables, room, [scene.you?.table]), ...fixtureObstacles],
    [floor, tables, room, scene.you, fixtureObstacles],
  );
  // Tap-to-dance: the dance floor as a world rect (the mural's rect) for the
  // tap hit-test, and a roam obstacle set with the dance-floor disc DROPPED so a
  // dance-destined tap can steer onto the floor (ordinary roam keeps it, so the
  // avatar still rounds the floor otherwise). Own table stays skipped as in the
  // plain roam set.
  const danceRect = useMemo(() => danceFloorRect(floor, room), [floor, room]);
  const danceObstacles = useMemo(
    () => [...floorObstacles(floor, tables, room, [scene.you?.table], { skipDanceFloor: true }), ...fixtureObstacles],
    [floor, tables, room, scene.you, fixtureObstacles],
  );
  // Emote bubbles (Fable §3.6) — AMBIENT ONLY on this anonymized surface:
  // music notes over the dance floor + chat dots over tables that have people
  // (table-level occupancy is already public via the tinted chairs, so a chat
  // bubble leaks nothing new). NEVER per-guest status here — the RA 10173
  // posture: the public walk shows a room, not anyone's RSVP.
  const emoteEmitters = useMemo<EmoteEmitter[]>(() => {
    const out: EmoteEmitter[] = [];
    if (floor.dance.enabled) {
      const d = pctToWorld(floor.dance.xPct, floor.dance.yPct, room);
      const danceW = Math.max(1.5, (floor.dance.wPct / 100) * room.w);
      out.push({ id: 'ambient-music-a', x: d.x - danceW * 0.22, y: EMOTE_DANCE_Y, z: d.z, glyphs: ['music'] });
      out.push({ id: 'ambient-music-b', x: d.x + danceW * 0.22, y: EMOTE_DANCE_Y, z: d.z, glyphs: ['music'] });
    }
    for (const t of tables) {
      if (!occByTable.get(t.id)?.size) continue; // empty table, no chatter
      const c = pctToWorld(t.xPct, t.yPct, room);
      out.push({ id: `ambient-chat-${t.id}`, x: c.x, y: EMOTE_TABLE_Y, z: c.z, glyphs: ['chat'] });
    }
    return out;
  }, [floor, room, tables, occByTable]);

  const youTable = useMemo<Lab3DTable | null>(
    () => (scene.you ? tables.find((x) => x.id === scene.you!.table) ?? null : null),
    [scene.you, tables],
  );
  const seatTarget = useMemo<Vec2 | null>(
    () => (scene.you && youTable ? seatWorld(youTable, scene.you.seatNumber, room) : null),
    [scene.you, youTable, room],
  );
  // Stable seat descriptor so the avatar's pathing effect only re-runs when the
  // guest's actual table/seat changes (not on every unrelated parent re-render).
  const youSeat = useMemo(
    () => (youTable && scene.you ? { table: youTable, seatNumber: scene.you.seatNumber } : null),
    [youTable, scene.you],
  );

  // The avatar's live target: their seat on open, then wherever they tap.
  const [target, setTarget] = useState<Vec2 | null>(seatTarget);
  // Whether the avatar has reached its seat — hides the destination beacon once
  // it's standing there. Reset whenever the seat walk (re)starts.
  const [seatReached, setSeatReached] = useState(false);
  // The live sit clip. Set when the seat walk lands at the approach point; the
  // controller then owns the body (pull the chair back → turn → sit → tuck).
  // Null whenever the guest is walking, roaming or dancing.
  const [sit, setSit] = useState<{
    seat: SeatPose;
    arriveHeading: number;
    arrivePhase: number;
  } | null>(null);
  // Whether the current target is ON the dance floor — the avatar dances on
  // arrival. Every non-dance destination (seat, booth, elsewhere) clears it, so
  // walking away stops the dance. State-scoped to the current target.
  const [danceTarget, setDanceTarget] = useState(false);
  useEffect(() => {
    setTarget(seatTarget);
    setSeatReached(false);
    setDanceTarget(false);
  }, [seatTarget]);
  // 🚶 A fresh way into 3D from the seat page: back to the door, and the walk to their table again.
  useEffect(() => {
    if (!walkFrom) return;
    setTarget(seatTarget);
    setSeatReached(false);
    setDanceTarget(false);
    setSit(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new way in restarts the walk
  }, [walkFrom]);
  // ANY new destination ends the sit and gives the body back to the walker —
  // a roam tap, a booth, the dance floor. Without this the guest would stand
  // up in two places at once, which is the defect this whole change removes.
  useEffect(() => {
    setSit(null);
  }, [target]);
  const isSeatTarget = target === seatTarget;
  // 🏛 The door the guest walks in through: the room's entrance — or, with a closed airwall between it and their seat,
  // a door on their own side of the wall (`walkInFrom`), so the walk never goes through a wall the room draws.
  const parts3D = useMemo(() => venueParts3D(floor.venueParts, room), [floor.venueParts, room]);
  const walkDoor = useMemo(
    () => (seatTarget ? walkInFrom(parts3D, entrance, seatTarget) : entrance),
    [seatTarget, parts3D, entrance],
  );
  // 🎥 On "Your seat" the view follows the guest from the door (`ChaseCam`). Facing their seat from the start.
  const chase = useMemo(
    () => (embedded && !reduced && seatTarget ? { dir: chaseDirFrom(walkDoor, seatTarget) } : null),
    [embedded, reduced, seatTarget, walkDoor],
  );

  // The booth whose vendor card is open (tap a booth → card). Null = closed.
  const [openBooth, setOpenBooth] = useState<Lab3DBooth | null>(null);

  // "Walk to this booth" (from the card): steer to a point just in front of the
  // booth, facing it — a plain roam target, so the avatar rounds obstacles the
  // same way a floor tap does.
  const walkToBooth = (booth: Lab3DBooth) => {
    setOpenBooth(null);
    setDanceTarget(false); // walking to a booth ends any dancing
    setTarget(boothApproach(booth, room).point);
  };

  // Tap-vs-drag discrimination: OrbitControls owns the drag (that IS this
  // surface's drag-to-look), so a floor/booth/seat CLICK only counts when the
  // pointer barely moved between down and up. R3F's e.delta is that movement
  // in CSS px.
  const TAP_MAX_PX = 8;

  const stage = pctToWorld(floor.stage.xPct, floor.stage.yPct, room);
  const stageW = Math.max(1.5, (floor.stage.wPct / 100) * room.w);
  const stageD = Math.max(1, (floor.stage.hPct / 100) * room.d);

  return (
    <div className={`relative w-full overflow-hidden ${embedded ? 'h-full' : 'h-[82vh] rounded-2xl'}`} style={{ background: bgColor }}>
      {webgl.lost ? <ContextLostNotice onRetry={webgl.retry} /> : null}
      {!webgl.lost ? (
      <Canvas
        key={webgl.attempt}
        shadows
        dpr={canvasDpr(phoneGpu, 1.5)}
        onCreated={webgl.onCreated}
        frameloop={paused ? 'never' : 'always'}
        camera={{ position: [0, room.d * 1.05 + 6, room.d * 0.95 + 6], fov: 42 }}
        gl={{ ...RECOMMENDED_TONEMAP }}
      >
        <color attach="background" args={[bgColor]} />
        <fog attach="fog" args={[bgColor, room.d * 1.4, room.d * 3.2]} />
        {/* Shared rig (Wave 2a) at 'low' — guests explore on phones, so the
            1024 shadow map + 128 env map budget. Cinematic Tier A (Fable §3.5):
            the palette-warm golden-hour grade, exactly what the phone demo walk
            (plan3d-guest-view.tsx) already runs. Tier A only — NO Tier B
            postprocessing, NO dust motes on the public walk ('low' = Tier A). */}
        <SceneLighting palette={palette} quality="low" room={room} grade="play" />

        {/* Tier A string lights — warm emissive strands, one static InstancedMesh
            ('low' halves the strand count inside the component), so they ride the
            phone walk at no per-frame cost. Skipped when the couple's OWN ceiling
            decor occupies the hang band (fairy lights / chandeliers / lanterns /
            hanging florals) — the same ceilingDecorOccupied gate the demo uses. */}
        {!ceilingDecorOccupied(receptionDesign, archetype) ? (
          <StringLights room={room} palette={palette} quality="low" />
        ) : null}

        {/* 🧊 Embedded on "Your seat", these layers rise out of the map in order (room, tables, guests); on /venue they stand at full height. */}
        <Rise layer={0}>
        {/* Wave 2b: archetype room shell (garden / chapel / barn / …), reduced
            decor set at 'low' quality for phones. */}
        <VenueShell archetype={archetype} room={room} palette={palette} quality="low" />

        {/* Floor — tap anywhere to walk there (Sims roam). Click, not
            pointer-down: an orbit DRAG that starts on the floor must not also
            send the avatar walking — only a short press with barely any
            movement (e.delta ≤ threshold) counts as "walk here". */}
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0, 0]}
          receiveShadow
          onClick={(e: ThreeEvent<MouseEvent>) => {
            if (e.delta > TAP_MAX_PX) return; // that was a look-drag, not a tap
            const hit: Vec2 = { x: e.point.x, z: e.point.z };
            // Tap ON the dance floor → walk onto it (dance-skipped obstacles let
            // the walk steer on) and dance on arrival; clamp inside the edge so
            // the figure lands squarely on the floor. Any other tap clears the
            // dance flag, so walking elsewhere stops the dance.
            if (danceRect && pointInZone(hit, danceRect)) {
              setDanceTarget(true);
              setTarget(clampPointToZone(hit, danceRect, DANCE_EDGE_INSET_M));
              return;
            }
            setDanceTarget(false);
            const x = Math.max(-room.w / 2, Math.min(room.w / 2, hit.x));
            const z = Math.max(-room.d / 2, Math.min(room.d / 2, hit.z));
            setTarget({ x, z });
          }}
        >
          <planeGeometry args={[room.w, room.d]} />
          <meshStandardMaterial
            color={archFloorColor}
            roughness={0.95}
            roughnessMap={floorRoughnessMap()}
            map={floorAlbedoMap()}
            bumpMap={floorBumpMap()}
            bumpScale={0.02}
          />
        </mesh>

        {/* Stage — unified stage material (Fable slice 7): the couple lab
            (seating-lab-3d) and the homepage demo (plan3d-scene) both render the
            stage in `palette.accent` at roughness 0.5 / metalness 0.1; this walk
            used to diverge on `palette.table`. Canonical = the lab/demo accent
            slab, so the same stage reads across all three surfaces. */}
        <mesh position={[stage.x, 0.15, stage.z]} castShadow receiveShadow>
          <boxGeometry args={[stageW, 0.3, stageD]} />
          {/* 🎨 The couple's Stage colour (Palette › Stage, 2026-10-19), else the accent it always wore. */}
          <meshStandardMaterial color={palette.stage ?? palette.accent} roughness={0.5} metalness={0.1} />
        </mesh>

        {/* Entrance structure — mirrors the couple's 3D lab (seating-lab-3d) so
            the guest walks through the same entrance they designed. A 'door'
            renders a shallow frame slab; a 'tunnel' (UI: Walk-through) renders two
            side walls + a lintel running INWARD from the wall by the couple's
            depth (clamped by coldSparkFrame so it never crosses the far wall),
            open inward. Gated on entrance.enabled — a disabled entrance draws
            nothing (unlike the lab, which always sits at an enabled entrance).
            🏛 A floor with saved venue parts draws every door and tunnel from
            them INSTEAD (drawing 5 Dec 2026: the tunnel "replaces the Entrance's
            Walk-through"), as the lab does — never both, or the guest walks
            through two tunnels at one door. The entrance is their first Main
            door, so the walk still starts there. */}
        {floor.venueParts ? (
          <VenueParts3D floor={floor} room={room} palette={palette} />
        ) : floor.entrance.enabled &&
          (floor.entrance.kind === 'tunnel'
            ? (() => {
                const frame = coldSparkFrame(entrance, room);
                const len = Math.max(1, Math.min(floor.entrance.depthM ?? 3, frame.len));
                const yaw = Math.atan2(frame.dir.x, frame.dir.z);
                const HALF_W = 0.7; // interior clear half-width (door mouth is 1.4)
                const WALL_T = 0.12;
                const H = 2.2;
                return (
                  <group position={[entrance.x, 0, entrance.z]} rotation={[0, yaw, 0]}>
                    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
                      <ringGeometry args={[0.55, 0.78, 32]} />
                      <meshBasicMaterial color={palette.accent} transparent opacity={0.85} side={THREE.DoubleSide} />
                    </mesh>
                    {[-1, 1].map((side) => (
                      <mesh key={side} position={[HALF_W * side, H / 2, len / 2]} castShadow>
                        <boxGeometry args={[WALL_T, H, len]} />
                        <meshStandardMaterial color={palette.accent} roughness={0.6} transparent opacity={0.35} />
                      </mesh>
                    ))}
                    <mesh position={[0, H, len / 2]}>
                      <boxGeometry args={[HALF_W * 2 + WALL_T, WALL_T, len]} />
                      <meshStandardMaterial color={palette.accent} roughness={0.6} transparent opacity={0.35} />
                    </mesh>
                  </group>
                );
              })()
            : (
                <group position={[entrance.x, 0, entrance.z]}>
                  <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
                    <ringGeometry args={[0.55, 0.78, 32]} />
                    <meshBasicMaterial color={palette.accent} transparent opacity={0.85} side={THREE.DoubleSide} />
                  </mesh>
                  <mesh position={[0, 1.1, 0]}>
                    <boxGeometry args={[1.4, 2.2, 0.12]} />
                    <meshStandardMaterial color={palette.accent} roughness={0.6} transparent opacity={0.35} />
                  </mesh>
                </group>
              ))}

        {/* Dance floor — the mood-board mural (Fable §3.7). This walk had NO
            dance mesh: `floor.dance` fed floorObstacles only, so guests dodged
            an invisible rectangle. Palette-only here (the anonymised public
            payload carries no monogram source); raycast is off inside the
            component so tap-to-roam passes through to the floor beneath. */}
        <DanceFloorMural floor={floor} room={room} rolePalette={scene.rolePalette ?? null} platformColor={palette.stage ?? palette.wall} />
        </Rise>

        <Rise layer={1}>
        {tables.map((t) => {
          const table = (
            <GuestTable
              table={t}
              room={room}
              palette={palette}
              occupied={occByTable.get(t.id)}
              yourSeat={scene.you?.table === t.id ? scene.you.seatNumber : null}
              photoBySeat={photoByTable.get(t.id)}
              avatarBySeat={avatarByTable.get(t.id)}
              nameBySeat={nameByTable.get(t.id)}
            />
          );
          // The viewer's OWN table is a big tap target to walk back to their
          // seat (owner: "return by clicking their table") — same intent as the
          // pulsing seat halo below, but the whole table is easier to hit.
          const isOwnTable = Boolean(seatTarget && scene.you?.table === t.id);
          return isOwnTable ? (
            <group
              key={t.id}
              onClick={(e: ThreeEvent<MouseEvent>) => {
                if (e.delta > TAP_MAX_PX) return;
                e.stopPropagation();
                setDanceTarget(false); // sitting down ends any dancing
                setTarget(seatTarget);
                setSeatReached(false);
              }}
              onPointerOver={(e) => {
                e.stopPropagation();
                document.body.style.cursor = 'pointer';
              }}
              onPointerOut={() => {
                document.body.style.cursor = '';
              }}
            >
              {table}
            </group>
          ) : (
            <group key={t.id}>{table}</group>
          );
        })}
        </Rise>

        <Rise layer={3}>
        {/* The anonymous seated crowd, one instanced batch for the whole room
            (in the same world space as the tables above). Photo seats + the
            viewer's own seat stay individual inside each GuestTable. */}
        <InstancedSeatedCrowd seats={crowdSeats} quality="low" />
        {/* C6 — the seats whose guests made an avatar, as their chibis. */}
        <InstancedChibiCrowd seats={chibiSeats} />
        </Rise>

        <Rise layer={0}>
        {/* Placed venue fixtures — objects · booths · signs · cocktail room.
            quality 'low' (this surface is the phone walk) bakes every booth
            template's staff mascots to their held clip pose — a 10-booth
            catalog-complete room otherwise animates ~16+ figures per frame. */}
        <VenueFixtures
          room={room}
          palette={palette}
          objects={sceneObjects}
          booths={booths}
          signs={signs}
          cocktail={cocktail}
          quality="low"
        />

        {/* Ambient emote bubbles (Fable §3.6): music near the dance floor,
            chatter at occupied tables — pooled sprites, ≤6, never per-guest. */}
        {emoteEmitters.length > 0 ? <EmoteBubbles emitters={emoteEmitters} /> : null}

        {/* Wave 2b: the couple's reception treatments (reduced set on phones). */}
        <VenueDecor
          design={receptionDesign}
          floor={floor}
          tables={tables}
          room={room}
          palette={palette}
          quality="low"
          archetype={archetype}
        />
        </Rise>

        {/* Invisible per-booth tap targets over the (shared) BoothMesh visuals —
            tapping opens the vendor card. Kept separate from VenueFixtures so
            the shared fixture renderer stays a pure visual. */}
        {booths.map((b) => {
          const p = pctToWorld(b.xPct, b.yPct, room);
          // Sized to the resolved chassis (truck cab / riser deck / backdrop
          // panel extend past the old fixed 2.3×1.3×1.3 box); generic booths
          // keep the historical box.
          const hit = boothHitVolume(b);
          // Rotate the tap box by the booth's computed facing so the non-square
          // / front-shifted volume tracks the rotated chassis (no dead taps).
          const facingY = boothFacingY(b, room);
          const hc = rotateLocalRad({ x: hit.center[0], z: hit.center[2] }, facingY);
          return (
            <mesh
              key={`hit-${b.id}`}
              position={[p.x + hc.x, hit.center[1], p.z + hc.z]}
              rotation={[0, facingY, 0]}
              onClick={(e: ThreeEvent<MouseEvent>) => {
                if (e.delta > TAP_MAX_PX) return;
                e.stopPropagation();
                setOpenBooth(b);
              }}
              onPointerOver={(e) => {
                e.stopPropagation();
                document.body.style.cursor = 'pointer';
              }}
              onPointerOut={() => {
                document.body.style.cursor = '';
              }}
            >
              <boxGeometry args={[hit.size[0], hit.size[1], hit.size[2]]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          );
        })}

        <Rise layer={3}>
        {/* The guest's own seat is TAPPABLE in roam: a soft pulsing halo as the
            affordance (plus a hover cursor on desktop); tapping walks the avatar
            back via the same around-the-table seat approach. */}
        {seatTarget ? (
          <OwnSeatTapTarget
            position={seatTarget}
            color={palette.accent}
            onTap={() => {
              setDanceTarget(false); // sitting down ends any dancing
              setTarget(seatTarget);
              setSeatReached(false);
            }}
            tapMaxPx={TAP_MAX_PX}
          />
        ) : null}

        {/* Destination beacon: where the avatar is walking, shown until it sits. */}
        {seatTarget && isSeatTarget && !seatReached ? (
          <SeatDestinationMarker position={seatTarget} color={palette.accent} />
        ) : null}

        {target ? (
          <GuestAvatar
            key={walkFrom}
            holdRef={embedded ? glidingRef : undefined}
            entrance={walkDoor}
            target={target}
            seat={youSeat}
            isSeatTarget={isSeatTarget}
            dance={danceTarget}
            room={room}
            seatObstacles={seatObstacles}
            // A dance target steers with the dance-floor disc dropped so the
            // walk can reach the floor; every other roam tap keeps it (rounds it).
            roamObstacles={danceTarget ? danceObstacles : roamObstacles}
            walls={parts3D}
            onArrive={(arriveHeading, arrivePhase) => {
              setSeatReached(true);
              // Hand the body to the sit clip. The walker STAYS MOUNTED (just
              // bodyless) so its tracked position survives — unmounting it
              // would reset `pos` to the entrance and teleport the guest
              // across the room the moment they tapped to stand up again.
              if (youSeat) {
                setSit({
                  seat: seatWorld(youSeat.table, youSeat.seatNumber, room),
                  arriveHeading,
                  arrivePhase,
                });
              }
            }}
            bodyHidden={sit !== null}
            palette={palette}
            posRef={walkerPosRef}
            remotesRef={remotesRef}
            waveUntil={sharedRoom.selfGreetUntil}
            avatar={selfAvatar?.style === 'chibi' ? selfAvatar.config : null}
            look={selfAvatar && selfAvatar.style !== 'chibi' ? selfAvatar.config : null}
          />
        ) : null}

        {/* THE SIT. The walk delivered the figure to the approach point 0.55 m
            behind the chair and went bodyless; the controller now owns the
            body + that one detached chair for pull-back → turn+sit → tuck, and
            holds the flush seated pose until the guest walks off. Under
            reduced motion it snaps straight to seated (never detaching a
            chair) and still fires onSeated, so the flow always completes. */}
        {sit && youSeat && isSeatTarget ? (
          <SitController
            key={`${youSeat.table.id}:${youSeat.seatNumber}`}
            seat={sit.seat}
            tableId={youSeat.table.id}
            seatIndex={youSeat.seatNumber}
            arriveHeading={sit.arriveHeading}
            // 'run', not 'walk': this avatar jogs at 2.2 m/s and the walker
            // renders the run cycle — the arrival blend must start from the
            // pose it actually stopped in or the limbs snap for one frame.
            arrivePose="run"
            arrivePhase={sit.arrivePhase}
            chairColor={palette.wall}
          >
            {(pose, phase) =>
              selfAvatar ? (
                <ChibiFigure id="guest-self" config={selfAvatar} castShadow />
              ) : (
                <Figure
                  spec={{
                    id: 'guest-self',
                    outfit: 'neutral',
                    outfitColor: palette.accent,
                    statusColor: '',
                  }}
                  pose={pose}
                  phase={phase}
                  quality="high"
                />
              )
            }
          </SitController>
        ) : null}
        </Rise>

        {/* Shared room (slice 8): broadcast my walk + render other online guests'
            characters. Both no-op / render nothing when the flag is off or I'm
            alone, so the single-player walk is unchanged. */}
        {sharedRoom.enabled ? (
          <>
            <LocalMoveBroadcaster posRef={walkerPosRef} sendMove={sharedRoom.sendMove} />
            <RemotePlayers remotes={sharedRoom.remotes} selfPos={walkerPosRef.current ?? undefined} quality="low" />
          </>
        ) : null}

        {embedded ? (
          <RoomGlide
            room={room}
            reduced={reduced}
            glidingRef={glidingRef}
            rest={() =>
              chase ? chaseEye(walkDoor, chase.dir, room, walkDoor) : new THREE.Vector3(0, room.d * 1.05 + 6, room.d * 0.95 + 6)
            }
            restTarget={chase ? () => chaseAim(walkDoor, chase.dir) : undefined}
            layerAttr="data-your-seat-3d"
            roomBox="[data-your-seat-room]"
          />
        ) : null}
        {chase ? (
          <ChaseCam key={walkFrom} posRef={walkerPosRef} door={walkDoor} firstDir={chase.dir} room={room} glidingRef={glidingRef} />
        ) : null}
        <OrbitControls
          makeDefault
          onStart={embedded ? onLook : undefined}
          enableDamping
          dampingFactor={0.08}
          minDistance={embedded ? 2 : 6}
          maxDistance={room.d * 3}
          maxPolarAngle={Math.PI / 2 - 0.04}
          target={[0, 0.5, 0]}
        />
      </Canvas>
      ) : null}

      {/* Shared-room presence + "say hi" (slice 8) — only while others are online.
          Greeting waves at the whole room; the wave plays on the sender's figure. */}
      {sharedRoom.enabled && sharedRoom.onlineCount > 1 ? (
        <div className="absolute right-4 top-4 flex flex-col items-end gap-2">
          <span className="rounded-full border border-white/15 bg-black/65 px-3 py-1 text-xs font-medium text-white backdrop-blur-md">
            {formatCount(sharedRoom.onlineCount)} here now
          </span>
          <button
            type="button"
            onClick={() => sharedRoom.greet(null)}
            className="pointer-events-auto rounded-full border border-white/20 bg-black/65 px-4 py-2 text-sm font-medium text-white backdrop-blur-md transition hover:bg-black/75 active:scale-95"
          >
            👋 Say hi
          </button>
        </div>
      ) : null}

      {/* HUD — on /venue only; embedded, the page above already says where they sit. */}
      {embedded ? null : (
      /* 🌑 DARK GLASS, as the couple's own room tools wear: on white glass the words vanished as soon as a guest zoomed
         in and the pale floor filled the screen (guest walk, 24 Dec 2026). */
      <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center px-4">
        <div className="rounded-2xl border border-white/15 bg-black/65 px-4 py-2.5 text-center text-sm text-white backdrop-blur-md">
          {scene.you ? (
            <>
              <p className="font-medium">You&rsquo;re at {youAreAtWords(scene.you)}</p>
              {scene.you.tablemates.length > 1 ? (
                <p className="mt-0.5 text-xs text-white/75">
                  With {scene.you.tablemates.map((m) => m.name).slice(0, 6).join(' · ')}
                  {scene.you.tablemates.length > 6 ? ' …' : ''}
                </p>
              ) : null}
              <p className="mt-1 text-xs text-white/75">
                Tap the floor to walk · tap your gold seat to sit · tap a booth to see who&rsquo;s there · drag to look
              </p>
            </>
          ) : (
            <p className="text-[12px] text-white/75">Open your personal invite link to find your seat · tap the floor to explore</p>
          )}
        </div>
      </div>
      )}

      {/* Booth vendor card (bottom sheet / side drawer) — shared overlay chrome. */}
      <BoothVendorCard booth={openBooth} onClose={() => setOpenBooth(null)} onWalkTo={walkToBooth} />
    </div>
  );
}

/**
 * The guest's own-seat tap affordance: an invisible tap disc over the chair plus
 * a soft pulsing halo ring (outside the static "your seat" ring GuestTable draws)
 * so the seat reads as tappable. Desktop gets a pointer cursor on hover.
 */
function OwnSeatTapTarget({
  position,
  color,
  onTap,
  tapMaxPx,
}: {
  position: Vec2;
  color: string;
  onTap: () => void;
  tapMaxPx: number;
}) {
  const halo = useRef<THREE.Mesh>(null);
  const reducedMotion = usePrefersReducedMotion();
  useFrame(({ clock }) => {
    if (reducedMotion || !halo.current) return;
    const pulse = 1 + Math.sin(clock.elapsedTime * 2.2) * 0.12;
    halo.current.scale.set(pulse, pulse, 1);
    (halo.current.material as THREE.MeshBasicMaterial).opacity = 0.28 + Math.sin(clock.elapsedTime * 2.2) * 0.12;
  });
  return (
    <group
      position={[position.x, 0, position.z]}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (e.delta > tapMaxPx) return;
        e.stopPropagation();
        onTap();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = '';
      }}
    >
      {/* Invisible hit disc — a generous target over the chair + avatar area. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <circleGeometry args={[0.6, 24]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {/* Soft pulsing halo just outside GuestTable's static ring. */}
      <mesh ref={halo} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
        <ringGeometry args={[0.46, 0.56, 28]} />
        <meshBasicMaterial color={color} transparent opacity={0.35} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}
