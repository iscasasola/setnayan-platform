'use client';

/**
 * 🖥 THE DESKTOP APP'S ONE DETECTOR (src-tauri, `withGlobalTauri`): `window.__TAURI__` exists only inside the Setnayan
 * desktop app, so web and phones never reach a desktop command. Moved here from lib/desktop-oauth.ts (which re-exports
 * both) so a module that only needs to ask "am I in the app?" — a save (lib/desktop-save.ts), or its test — does not
 * import the sign-in flow and its server action. Nothing here imports anything.
 */

export interface TauriCore {
  invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
}
export interface TauriEvent {
  listen: (
    event: string,
    handler: (e: { payload: unknown }) => void,
  ) => Promise<() => void>;
}
export interface TauriGlobal {
  core: TauriCore;
  event: TauriEvent;
}

/**
 * Exported so other desktop-only modules (e.g. lib/desktop-stream-key.ts, S8)
 * can invoke additional Tauri commands through the SAME typed accessor rather
 * than re-declaring the `window.__TAURI__` shape a second time.
 */
export function tauri(): TauriGlobal | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { __TAURI__?: TauriGlobal };
  const t = w.__TAURI__;
  return t && t.core && t.event ? t : null;
}

/** True only inside the Tauri desktop shell (globalTauri injected). */
export function isTauri(): boolean {
  return tauri() !== null;
}
