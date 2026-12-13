/**
 * 🫆 FACE ID / FINGERPRINT SIGN-IN (passkeys): the ONE file that touches Supabase's experimental passkey API
 * (plan #8879 § 5, § 5.5; PR 4).
 *
 * Supabase calls passkeys experimental ("the API may change without notice"). So:
 *   · only this file sets `experimental: { passkey: true }` or calls `auth.passkey.*`
 *     (🛡 lib/auth/passkey-experiment-lives-in-one-file.test.ts);
 *   · supabase-js is pinned to an exact version in apps/web/package.json;
 *   · the switch `NEXT_PUBLIC_PASSKEYS_ENABLED` (lib/auth/passkey-flag.ts) is off by default. Off → no Face ID button,
 *     no Quick sign-in row. Password, Google and Apple always stay, so a Supabase change can't lock anyone out (Q7).
 *
 * THE CLIENT. The app's browser client (`lib/supabase/client.ts`) is a singleton made without the experimental flag,
 * and `@supabase/ssr` hands back that same singleton whatever options are passed later. This file makes its OWN
 * client (`isSingleton: false`) with the flag, once, on first use, reading and writing the same session cookies:
 * a passkey sign-in's session is the app's session.
 *
 * THE CEREMONY IS OURS. We use Supabase's two-step calls (`startRegistration` / `verifyRegistration`,
 * `startAuthentication` / `verifyAuthentication`) and ask the browser ourselves (`lib/auth/webauthn-json.ts`), so Face
 * ID or the fingerprint is REQUIRED on our buttons and a new passkey lives on this device (plan § 5.3). The server
 * itself only prefers the check.
 *
 * WHAT A PASSKEY SIGN-IN IS WORTH. Supabase marks it `aal1` with the sign-in method `passkey`. The one reader
 * (`lib/auth/assurance.ts` › `isStrongSession`, and the middleware's `tokenIsStrong`) counts that as the second step
 * (owner, Q4), and so does the database's M1 rule. This file never reads the level itself.
 *
 * Browser only. A server file may import the types; it never calls these.
 */
import { createBrowserClientWith } from '@/lib/supabase/client';
import type { SupabaseClient } from '@supabase/supabase-js';
import { refusedUntilTheCode } from './assurance-token';
import { passkeysOn } from './passkey-flag';
import {
  assertionJSON,
  browserRefusal,
  forThisDevice,
  registrationJSON,
  withFaceCheck,
  type BrowserCredential,
  type CreationOptionsJSON,
  type RequestOptionsJSON,
} from './webauthn-json';

export type PasskeyItem = { id: string; name: string | null; createdAt: string; lastUsedAt: string | null };
export type PasskeySignIn = 'ok' | 'cancelled' | 'failed';
export type PasskeyAdd = 'ok' | 'cancelled' | 'exists' | 'needs-code' | 'failed';
export type PasskeyRemove = 'ok' | 'needs-code' | 'failed';
export type PasskeysRead = { ok: true; items: PasskeyItem[] } | { ok: false };

/** The screens take this, so the dev lab can walk every state with a stand-in; the real one is `supabasePasskeys`. */
export type PasskeyApi = {
  /** The switch is on AND this device has Face ID / a fingerprint the browser can use. Never throws. */
  available: () => Promise<boolean>;
  /** Sign in with a passkey on this device. `ok` = the session cookies now hold the new sign-in. */
  signIn: () => Promise<PasskeySignIn>;
  /** Add a passkey on this device for the signed-in account. */
  add: () => Promise<PasskeyAdd>;
  /** The account's passkeys. A failed read is `{ ok: false }`, never an empty list. */
  list: () => Promise<PasskeysRead>;
  remove: (id: string) => Promise<PasskeyRemove>;
};

let client: SupabaseClient | null = null;
function passkeyClient(): SupabaseClient {
  if (!client) {
    client = createBrowserClientWith({
      isSingleton: false,
      auth: { experimental: { passkey: true } },
    });
  }
  return client;
}

/** Can this browser do a passkey with Face ID / a fingerprint at all? (Not: does it hold one for Setnayan.) */
async function deviceCanCheck(): Promise<boolean> {
  try {
    if (typeof window === 'undefined' || typeof window.PublicKeyCredential === 'undefined') return false;
    const pkc = window.PublicKeyCredential as typeof PublicKeyCredential;
    if (typeof pkc.isUserVerifyingPlatformAuthenticatorAvailable !== 'function') return false;
    return await pkc.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/**
 * 🔎 WHAT THE LAST PASSKEY STEP REFUSED WITH (owner's iPhone test, 13 Dec 2026: "faceid login did not work", no words).
 * A short code a person can read back to us ("auth: passkey_not_found", "browser: NotAllowedError"), shown in a small
 * Details line under the plain words. Never a token or a key: only the auth server's error code / the browser's error
 * name. `null` after a success.
 */
let lastDetail: string | null = null;
export function lastPasskeyDetail(): string | null {
  return lastDetail;
}
function noteAuth(error: unknown): void {
  const e = error as { code?: unknown; status?: unknown; name?: unknown } | null;
  const code = typeof e?.code === 'string' ? e.code : typeof e?.name === 'string' ? e.name : 'unknown';
  lastDetail = `auth: ${code}${typeof e?.status === 'number' ? ` (${e.status})` : ''}`;
}
function noteBrowser(error: unknown): void {
  const name = typeof error === 'object' && error !== null ? (error as { name?: unknown }).name : undefined;
  lastDetail = `browser: ${typeof name === 'string' ? name : 'unknown'}`;
}

export const supabasePasskeys: PasskeyApi = {
  async available() {
    return passkeysOn() && (await deviceCanCheck());
  },

  async signIn() {
    try {
      lastDetail = null;
      const auth = passkeyClient().auth;
      const start = await auth.passkey.startAuthentication();
      if (start.error || !start.data) {
        noteAuth(start.error ?? { code: 'no_options' });
        return 'failed';
      }
      let credential: Credential | null;
      try {
        credential = await navigator.credentials.get({
          publicKey: withFaceCheck(start.data.options as unknown as RequestOptionsJSON),
        });
      } catch (e) {
        noteBrowser(e);
        const r = browserRefusal(e);
        return r === 'cancelled' ? 'cancelled' : 'failed';
      }
      const json = credential ? assertionJSON(credential as unknown as BrowserCredential) : null;
      if (!json) {
        lastDetail = 'browser: no_credential';
        return 'failed';
      }
      const done = await auth.passkey.verifyAuthentication({
        challengeId: start.data.challenge_id,
        credential: json as never,
      });
      if (done.error || !done.data?.session) {
        noteAuth(done.error ?? { code: 'no_session' });
        return 'failed';
      }
      return 'ok';
    } catch (e) {
      noteBrowser(e);
      return 'failed';
    }
  },

  async add() {
    try {
      lastDetail = null;
      const auth = passkeyClient().auth;
      const start = await auth.passkey.startRegistration();
      if (start.error || !start.data) {
        noteAuth(start.error ?? { code: 'no_options' });
        return refusedUntilTheCode(start.error) ? 'needs-code' : 'failed';
      }
      let credential: Credential | null;
      try {
        credential = await navigator.credentials.create({
          publicKey: forThisDevice(start.data.options as unknown as CreationOptionsJSON),
        });
      } catch (e) {
        noteBrowser(e);
        return browserRefusal(e);
      }
      const json = credential ? registrationJSON(credential as unknown as BrowserCredential) : null;
      if (!json) {
        lastDetail = 'browser: no_credential';
        return 'failed';
      }
      const done = await auth.passkey.verifyRegistration({ challengeId: start.data.challenge_id, credential: json as never });
      if (done.error) {
        noteAuth(done.error);
        return refusedUntilTheCode(done.error) ? 'needs-code' : 'failed';
      }
      return 'ok';
    } catch (e) {
      noteBrowser(e);
      return 'failed';
    }
  },

  async list() {
    try {
      const { data, error } = await passkeyClient().auth.passkey.list();
      if (error || !Array.isArray(data)) return { ok: false };
      return {
        ok: true,
        items: data.map((p) => ({
          id: p.id,
          name: p.friendly_name?.trim() || null,
          createdAt: p.created_at,
          lastUsedAt: p.last_used_at ?? null,
        })),
      };
    } catch {
      return { ok: false };
    }
  },

  async remove(id) {
    try {
      const { error } = await passkeyClient().auth.passkey.delete({ passkeyId: id });
      if (error) return refusedUntilTheCode(error) ? 'needs-code' : 'failed';
      return 'ok';
    } catch {
      return 'failed';
    }
  },
};
