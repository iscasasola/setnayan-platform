// lib/papic-upload/native-send.ts — the web half of Papic's background sending (app 1.1, build 12).
//
// Plan: build-sessions/next-app-version-plan-2026-12-08/PLAN.md § 2.3 · § 9.1c (owner OK 8 Dec 2026).
//
// The iPhone app's `SetnayanBackgroundSend` plugin (apps/mobile/ios/App/App/SetnayanBackgroundSendPlugin.swift) takes
// a shot PHASE from the page — the presigned PUTs its `stage` call answered and the one-time landing token — and
// iOS's background `URLSession` sends it, then pings `/api/papic/landed`, even after the person left the app. This
// module is the page's side of that bridge, installed as the transport's `phases` (lib/papic-upload/transport.ts).
//
// 🔒 NO HAND-OFF WITHOUT THE TOKEN: the sender exists only in a build whose user-agent announces
// `SetnayanBackgroundSend/1` (`hasBackgroundSend`, PR 2's one reader) AND whose bridge is the iPhone's. Everywhere else
// `nativePhaseSender` answers null and the replayer sends every byte itself, exactly as before.
//
// 🧱 NEVER ONE BASE64 STRING PER CLIP: a phase's bytes cross the bridge in CHUNK_BYTES slices (`append`), each written
// into the app's own files at its offset. A 12.5 MB clip is ~25 small messages, never one 17 MB string.

import { hasBackgroundSend } from './background-send';
import { fetchTransport, setPapicTransport, type FinishedPhase, type PhaseJob, type PhaseResult, type PhaseSender } from './transport';
import { PHASE_ORDER, isCaptureTier, type CapturePhase } from './tiers';

export const NATIVE_SEND_PLUGIN = 'SetnayanBackgroundSend';
/** One bridge message's bytes. The plugin refuses anything over 1 MiB (`maxChunkBytes`). */
export const CHUNK_BYTES = 512 * 1024;
/** Where iOS pings when a phase's files are in storage (PR 2's cookie-less route). */
export const LANDED_PATH = '/api/papic/landed';

type NativePromise = (plugin: string, method: string, options?: Record<string, unknown>) => Promise<unknown>;
type CapacitorLike = {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  nativePromise?: NativePromise;
};

export interface NativeSendEnv {
  userAgent: string;
  capacitor: CapacitorLike | null | undefined;
  /** The page's origin — the landed URL is built on it, never typed. */
  origin: string;
}

function browserEnv(): NativeSendEnv | null {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return null;
  return {
    userAgent: navigator.userAgent,
    capacitor: (window as unknown as { Capacitor?: CapacitorLike }).Capacitor,
    origin: window.location.origin,
  };
}

/** The phase job's key, the same on both sides of the bridge. */
export function phaseKey(clientCaptureId: string, phase: CapturePhase): string {
  return `${clientCaptureId}:${phase}`;
}

/** base64 of ONE slice (≤ CHUNK_BYTES). Called only by `appendInChunks` on a slice — never on a whole Blob. */
async function sliceToBase64(slice: Blob): Promise<string> {
  const bytes = new Uint8Array(await slice.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

async function appendInChunks(call: NativePromise, key: string, tier: string, body: Blob): Promise<void> {
  let offset = 0;
  while (offset < body.size) {
    const slice = body.slice(offset, offset + CHUNK_BYTES);
    const answer = (await call(NATIVE_SEND_PLUGIN, 'append', {
      key,
      tier,
      offset,
      data: await sliceToBase64(slice),
    })) as { written?: unknown } | null;
    const written = typeof answer?.written === 'number' ? answer.written : NaN;
    if (written !== offset + slice.size) throw new Error('append');
    offset = written;
  }
}

/** The plugin's `wait` / `results` words → a PhaseResult. Null = no such phase (or still being written). */
function readResult(raw: unknown): PhaseResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (o.state === 'sent') return { sent: true, landed: typeof o.landed === 'string' ? o.landed : null };
  if (o.state === 'failed') {
    return {
      sent: false,
      status: typeof o.status === 'number' ? o.status : null,
      tier: isCaptureTier(o.tier) ? o.tier : null,
    };
  }
  return null;
}

/**
 * The background sender for THIS page, or null where there is none (a browser, Android, or an iPhone build without
 * the plugin). `env` is injected by the unit tests; the page passes nothing.
 */
export function nativePhaseSender(env: NativeSendEnv | null = browserEnv()): PhaseSender | null {
  if (!env || !hasBackgroundSend(env.userAgent)) return null;
  const cap = env.capacitor;
  if (!cap?.isNativePlatform?.() || cap.getPlatform?.() !== 'ios' || typeof cap.nativePromise !== 'function') return null;
  const call: NativePromise = cap.nativePromise.bind(cap);
  const landUrl = new URL(LANDED_PATH, env.origin).href;
  let lastBusy: boolean | null = null;

  return {
    async handedOver(clientCaptureId, phase) {
      return readResult(await call(NATIVE_SEND_PLUGIN, 'wait', { key: phaseKey(clientCaptureId, phase) }));
    },

    async send(job: PhaseJob) {
      const key = phaseKey(job.clientCaptureId, job.phase);
      await call(NATIVE_SEND_PLUGIN, 'begin', {
        key,
        clientCaptureId: job.clientCaptureId,
        phase: job.phase,
        landUrl,
        landToken: job.landToken,
        // The original keeps the web's rule (`fullAllowed`): Wi-Fi only, on the plugin's second session.
        wifiOnly: job.phase === 'full',
        uploads: job.pieces.map((p) => ({ tier: p.tier, url: p.url, contentType: p.contentType, size: p.body.size })),
      });
      for (const p of job.pieces) await appendInChunks(call, key, p.tier, p.body);
      await call(NATIVE_SEND_PLUGIN, 'start', { key });
      const result = readResult(await call(NATIVE_SEND_PLUGIN, 'wait', { key }));
      return result ?? { sent: false, status: null, tier: null };
    },

    async finished() {
      const raw = (await call(NATIVE_SEND_PLUGIN, 'results', {})) as { jobs?: unknown } | null;
      const out: FinishedPhase[] = [];
      for (const j of Array.isArray(raw?.jobs) ? raw.jobs : []) {
        const o = j as Record<string, unknown>;
        const result = readResult(o);
        const phase = o.phase as CapturePhase;
        if (!result || typeof o.key !== 'string' || typeof o.clientCaptureId !== 'string' || !PHASE_ORDER.includes(phase)) {
          continue;
        }
        out.push({ key: o.key, clientCaptureId: o.clientCaptureId, phase, result });
      }
      return out;
    },

    async forget(keys) {
      if (keys.length > 0) await call(NATIVE_SEND_PLUGIN, 'forget', { keys: [...keys] });
    },

    busy(on) {
      if (on === lastBusy) return;
      lastBusy = on;
      call(NATIVE_SEND_PLUGIN, 'holdOpen', { busy: on }).catch(() => {
        lastBusy = null;
      });
    },
  };
}

/**
 * Installs the background sender as the uploader's transport — once, at the uploader's start (browser.ts). Answers
 * whether it did. Bytes still leave through `fetchTransport.put` for anything the replayer does not hand over.
 */
export function installNativeBackgroundSend(env: NativeSendEnv | null = browserEnv()): boolean {
  const phases = nativePhaseSender(env);
  if (!phases) return false;
  setPapicTransport({ ...fetchTransport, name: 'ios-background', phases });
  return true;
}
