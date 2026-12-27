/**
 * apps/web/lib/panood-camera-returns.ts
 *
 * WHICH CAMERA A SCREEN ASKS BACK, AND WHEN — the pure half of the viewer in
 * `lib/panood-webrtc.ts` (no browser API here, so `tsx --test` can drive it with its own clock).
 *
 * A phone announces itself until its first connection and then stops; the screen said hello once, when it opened.
 * So a connection that ended in a longer network gap was ended for good: neither side asked again. Now the screen
 * asks, by these rules:
 *   · only for a camera it HAD (its picture was connected here);
 *   · the newest screen to hold a camera is the only one that asks for it (`cam-held`);
 *   · while one screen asks, another that never had the camera leaves the answer to it;
 *   · it stops when the phone says goodbye, when the camera is no longer on the list, and when the page closes;
 *   · every 3 s for the first minute, then every 10 s, for as long as the page is open;
 *   · a screen that starts to run the show asks for every camera on the list for two minutes, had or not;
 *   · never while a new connection is still being set up: a new question would start that one over.
 */

export const ASK_EVERY_MS = 3_000;
export const ASK_SLOWLY_EVERY_MS = 10_000;
export const ASK_SLOWLY_AFTER_MS = 60_000;
/** How long a screen that starts to run the show asks for cameras it never had. */
export const EXPECT_FOR_MS = 120_000;
/** Longer than the slow pace, so a screen that still asks keeps its claim between two questions. */
export const CLAIM_LASTS_MS = 15_000;
/** How long a new connection may take before the screen asks once more. */
export const SETTING_UP_MS = 12_000;

/** Does a page that is being hidden leave for good? Only one that was in front and is not kept. In doubt: no. */
export function pageLeavesOnPurpose({ kept, inFront }: { kept: boolean; inFront: boolean }): boolean {
  return inFront && !kept;
}

/** The public name of a page that holds `key`: what its offers carry. The key itself is only said at the goodbye. */
export async function pageNameFor(key: string): Promise<string> {
  const sum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return [...new Uint8Array(sum)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Is this goodbye from the page the camera's connection belongs to? The channel lets in only the event's own team and
 * its camera phones, but it does not know which phone holds which camera. The page proves it: only it has the key its
 * offer was named after. Any other goodbye ends nothing.
 */
export async function goodbyeIsFrom(page: unknown, key: unknown): Promise<boolean> {
  return typeof page === 'string' && typeof key === 'string' && (await pageNameFor(key)) === page;
}

export type CameraReturns = {
  /** This screen has the picture. */
  connected: (slot: string) => void;
  /** The connection ended. True when this screen had the camera and now asks for it. */
  lost: (slot: string) => boolean;
  /** The phone left on purpose, or another screen holds it: nothing to ask back. */
  letGo: (slot: string) => void;
  /** Another screen asks this camera back. */
  otherAsks: (slot: string) => void;
  /** This screen runs the show from now on: ask for these too, for a while. The first general hello was just said. */
  expect: (slots: readonly string[]) => void;
  /** Another screen runs the show: forget them all. */
  forget: () => void;
  /** Did this screen have this camera last? */
  had: (slot: string) => boolean;
  /** May this screen answer that camera now? */
  mayAnswer: (slot: string) => boolean;
  /** The cameras the event has now. Only these are asked back; without a list, every one is. */
  list: (slots: readonly string[]) => void;
  /** The cameras to ask for now. `settingUpSince` is when a connection still being made was started, or null. */
  due: (settingUpSince: (slot: string) => number | null) => string[];
  /** Is there anything left to ask for? */
  asking: () => boolean;
};

export function cameraReturns(now: () => number = Date.now): CameraReturns {
  const held = new Set<string>();
  const missing = new Map<string, { since: number; askedAt: number | null; until?: number }>();
  const claimed = new Map<string, number>();
  let listed: Set<string> | null = null;

  const letGo = (slot: string) => {
    held.delete(slot);
    missing.delete(slot);
    claimed.delete(slot);
  };

  return {
    connected: (slot) => {
      held.add(slot);
      missing.delete(slot);
      claimed.delete(slot);
    },
    lost: (slot) => {
      if (!held.has(slot)) return false;
      if (!missing.has(slot) || missing.get(slot)?.until) missing.set(slot, { since: now(), askedAt: null });
      return true;
    },
    letGo,
    expect: (slots) => {
      const t = now();
      claimed.clear(); // whoever asked for them until now stands by
      for (const slot of slots) if (!held.has(slot) && !missing.has(slot)) missing.set(slot, { since: t, askedAt: t, until: t + EXPECT_FOR_MS });
    },
    forget: () => {
      held.clear();
      missing.clear();
      claimed.clear();
    },
    otherAsks: (slot) => {
      if (!held.has(slot)) claimed.set(slot, now() + CLAIM_LASTS_MS);
    },
    had: (slot) => held.has(slot),
    mayAnswer: (slot) => held.has(slot) || (claimed.get(slot) ?? 0) <= now(),
    list: (slots) => {
      listed = new Set(slots);
    },
    due: (settingUpSince) => {
      const t = now();
      const ask: string[] = [];
      for (const [slot, m] of missing) {
        if (m.until && t > m.until) {
          missing.delete(slot);
          continue;
        }
        if (listed && !listed.has(slot)) continue; // taken off the list, which may also be read again
        const started = settingUpSince(slot);
        if (started !== null && t - started < SETTING_UP_MS) continue;
        const every = t - m.since < ASK_SLOWLY_AFTER_MS ? ASK_EVERY_MS : ASK_SLOWLY_EVERY_MS;
        if (m.askedAt !== null && t - m.askedAt < every) continue;
        m.askedAt = t;
        ask.push(slot);
      }
      return ask;
    },
    asking: () => missing.size > 0,
  };
}
