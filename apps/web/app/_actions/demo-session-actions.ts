'use server';

import { after } from 'next/server';
import {
  claimDemoCamSlot,
  createDemoSession,
  demoSessionIsLive,
  incrementDemoShot,
  markDemoSessionJoined,
  purgeExpiredDemoSessions,
  resolveDemoToken,
  type DemoKind,
  type DemoRole,
  type DemoShotResult,
} from '@/lib/demo-sessions';
import { renderUrlQrSvg } from '@/lib/qr';
import { mintTurnIceServers } from '@/lib/turn';

/**
 * Server actions behind the live demos (Papic's two codes on /papic and /papic/try — `PapicScan`; the pop-up
 * retired 6 Dec 2026 — plus the Live Watch and 3D Plan overlays). Kept in `app/_actions/` (not `app/papic/actions.ts`)
 * because this is homepage-owned plumbing, not part of the real Papic
 * product surface — a demo session is never a real event, seat, or guest.
 */

export type DemoQrPair = {
  sessionId: string;
  demoKind: DemoKind;
  expiresAt: string;
  /** Inline SVG markup, pre-rendered server-side — same renderer + palette as every other Setnayan QR. */
  qrSvgA: string;
  qrSvgB: string;
};

/** Mints a fresh session + renders both QR codes. Called every time the demo overlay opens — tokens are NEVER reused. */
export async function startDemoSession(demoKind: DemoKind, appUrl: string): Promise<DemoQrPair> {
  const session = await createDemoSession(demoKind);
  const joinPath = demoKind === 'papic' ? '/papic/demo' : `/${demoKind}/demo`;
  const [qrSvgA, qrSvgB] = await Promise.all([
    renderUrlQrSvg(`${appUrl}${joinPath}/${session.tokenA}`, 220),
    renderUrlQrSvg(`${appUrl}${joinPath}/${session.tokenB}`, 220),
  ]);

  // Piggyback cleanup of long-expired rows on real traffic instead of a
  // polling cron (project convention) — fires after the response is sent.
  after(() => purgeExpiredDemoSessions());

  return { sessionId: session.id, demoKind: session.demoKind, expiresAt: session.expiresAt, qrSvgA, qrSvgB };
}

export type JoinDemoResult =
  | { ok: true; sessionId: string; demoKind: DemoKind; role: DemoRole }
  | { ok: false; reason: 'expired_or_invalid' };

/*
  ─── `joinDemoSession` DELETED (2026-09-03) ──────────────────────────────

  The demo token pages resolve a scan during their OWN render rather than paying
  a client round-trip for it: `app/papic/demo/[token]/page.tsx` — and its panood
  and 3d_plan twins — call `resolveDemoToken` + `markDemoSessionJoined` from
  `lib/demo-sessions` directly. This wrapper did exactly that and nothing more,
  with zero callers.

  `startDemoSession` and `recordDemoShot` stay: those ARE client-invoked, from
  the homepage overlay and the join flow respectively.
*/

/**
 * Record one shot against the session's 3-per-session cap (PR-2). Token-gated
 * exactly like joining — only a phone holding a live QR token can count a
 * shot. The frame itself never reaches the server (peer-to-peer relay only).
 */
export async function recordDemoShot(token: string): Promise<DemoShotResult> {
  const clean = token?.trim();
  const result = clean ? await incrementDemoShot(clean) : ({ ok: false, reason: 'expired_or_invalid' } as const);
  after(() => purgeExpiredDemoSessions());
  return result;
}

export type ClaimCamResult =
  | { ok: true; sessionId: string; slot: DemoRole }
  | { ok: false; reason: 'expired_or_invalid' | 'full' };

/**
 * Live Studio demo: both phones scan the SAME QR, so the camera slot is
 * assigned by claim order, not by which token was scanned (owner spec,
 * DECISION_LOG 2026-07-03). Called from the phone page right before it starts
 * publishing — after the visitor granted the camera, so a scan that never
 * gets that far doesn't burn a slot.
 */
export async function claimPanoodDemoCamera(token: string): Promise<ClaimCamResult> {
  const clean = token?.trim();
  const resolved = clean ? await resolveDemoToken(clean) : null;
  after(() => purgeExpiredDemoSessions());
  if (!resolved || resolved.demoKind !== 'panood') return { ok: false, reason: 'expired_or_invalid' };
  const slot = await claimDemoCamSlot(resolved.sessionId);
  if (!slot) return { ok: false, reason: 'full' };
  return { ok: true, sessionId: resolved.sessionId, slot };
}

export type DemoIceServersResult = { iceServers: RTCIceServer[] };

/**
 * ICE servers for the Live Studio demo's peer-to-peer transport: public STUN
 * always, PLUS a short-lived Cloudflare TURN relay when configured. STUN alone
 * can't traverse symmetric NAT / CGNAT (PH mobile data, client-isolated venue
 * Wi-Fi), which is why the demo synced for some phones and not others — a
 * hard-NAT pair has no relay to meet at. Both the phone (publisher) and the
 * control room (viewer) call this and feed the result into the RTCPeerConnection.
 *
 * Gated to a LIVE demo session so this isn't an open TURN-credential faucet.
 * If the session is stale, TURN is unconfigured, or Cloudflare errors, it
 * returns STUN-only — the transport still connects on the majority of networks,
 * so the demo degrades to its old behavior instead of breaking.
 */
export async function getDemoIceServers(sessionId: string): Promise<DemoIceServersResult> {
  const stun: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];
  const clean = sessionId?.trim();
  const live = clean ? await demoSessionIsLive(clean) : false;
  const turn = live ? await mintTurnIceServers() : [];
  return { iceServers: [...stun, ...turn] };
}
