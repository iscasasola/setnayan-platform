import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { decryptToken } from '@/lib/encryption';
import {
  SECRET_INTEGRATIONS,
  ALL_SECRET_COLUMNS,
  type SecretIntegrationDef,
  type OAuthResolveSpec,
} from '@/lib/integrations/registry';
import { envFlagEnabled } from '@/lib/env-flag';
import { mayaEnvironment } from '@/lib/maya-checkout';
import { stagingRefusesMoney } from '@/lib/staging-locks';
import { GLOBAL_SETTINGS_TAGS, rememberedGlobalRead } from '@/lib/global-settings-cache';

// Integration Activation Console — PR1 (email slice).
//
// DB-first / env-fallback resolver for the Resend integration, so the owner can
// set the key from /admin/integrations WITHOUT a Vercel redeploy. Reads the
// encrypted key from the deny-by-default platform_integration_secrets singleton
// via the service-role admin client, decrypts it, and falls back to the
// RESEND_* env vars when no DB value exists (byte-identical to the old behavior
// in lib/email.ts).
//
// UNCACHED on purpose: a key the owner just saved must take effect immediately,
// so this does NOT route through unstable_cache. The DB round-trip is cheap and
// email paths are low-frequency.

export type ResendConfig = { apiKey: string | null; fromAddress: string | null };

export async function resolveResendConfig(): Promise<ResendConfig> {
  let apiKey: string | null = null;
  let fromAddress: string | null = null;

  try {
    const admin = createAdminClient();
    const [secretRes, settingsRes] = await Promise.all([
      admin
        .from('platform_integration_secrets')
        .select('resend_api_key_enc')
        .eq('id', 1)
        .maybeSingle(),
      admin
        .from('platform_settings')
        .select('resend_from_address')
        .eq('id', 1)
        .maybeSingle(),
    ]);
    const enc = secretRes.data?.resend_api_key_enc as string | null | undefined;
    if (enc) {
      try {
        apiKey = decryptToken(enc);
      } catch {
        // Bad ciphertext or unset/rotated ENCRYPTION_KEY → fall back to env.
        apiKey = null;
      }
    }
    fromAddress =
      (settingsRes.data?.resend_from_address as string | null | undefined) ?? null;
  } catch {
    // DB unreachable / table absent (pre-migration) → env fallback below.
  }

  apiKey = apiKey || process.env.RESEND_API_KEY || null;
  fromAddress =
    fromAddress ||
    process.env.RESEND_FROM_ADDRESS ||
    process.env.RESEND_FROM_EMAIL ||
    null;

  return { apiKey, fromAddress };
}

/** True when a Resend key is resolvable (DB or env). */
export async function isResendConfigured(): Promise<boolean> {
  const { apiKey } = await resolveResendConfig();
  return Boolean(apiKey);
}

// ── Setnayan-AI paywall flag ────────────────────────────────────────────────
//
// DB-first / env-fallback resolver for the Setnayan-AI paywall, so the owner can
// flip monetization ON/OFF from /admin/integrations WITHOUT a Vercel env change
// + redeploy.
//
// platform_settings.setnayan_ai_paywall_enabled is TRI-STATE:
//   • NULL  → defer to the SETNAYAN_AI_PAYWALL_ENABLED env var (today's source
//             of truth). Byte-identical to the pre-console behavior.
//   • TRUE  → paywall on  (DB overrides env).
//   • FALSE → paywall off (DB overrides env).
//
// This DELIBERATELY supersedes the 2026-06-16 design's "OR-wins" rule: OR-wins
// is not a clean toggle (it can never turn the paywall OFF from the console once
// the env flag is set to true). DB-first gives a real tri-state on/off toggle
// and matches the email slice's resolver. The ₱3,999 flip is currently PARKED
// (env OFF → AI free) pending the holistic pricing pass (DECISION_LOG 2026-06-22);
// when the owner is ready, this console flips it with no redeploy.
//
// UNCACHED on purpose (same reasoning as resolveResendConfig): a flip the owner
// just made must take effect on the next request, so this does NOT route through
// unstable_cache. The leaf predicate in lib/setnayan-ai.ts stays SYNCHRONOUS —
// callers await this once and thread the resolved boolean in.
//
// 🧊 REVISED 2026-10-20 (fewer-reads): REMEMBERED, and the flip is still seen on the next
// request — because the one writer (`setAiPaywall`, app/admin/integrations/actions.ts) clears
// `GLOBAL_SETTINGS_TAGS.platformSettings` in the same action (held by
// `lib/global-settings-cache.test.ts` §4). A refused read throws inside and is never
// remembered; it falls to the env var for this request only, as before.
export async function resolveSetnayanAiPaywallEnabled(): Promise<boolean> {
  try {
    const dbVal = await rememberedGlobalRead('platform_settings-ai-paywall-v1', GLOBAL_SETTINGS_TAGS.platformSettings, async () => {
      const admin = createAdminClient();
      const { data, error } = await admin
        .from('platform_settings')
        .select('setnayan_ai_paywall_enabled')
        .eq('id', 1)
        .maybeSingle();
      if (error) throw error;
      const v = data?.setnayan_ai_paywall_enabled as boolean | null | undefined;
      return typeof v === 'boolean' ? v : null;
    });
    if (typeof dbVal === 'boolean') return dbVal;
  } catch {
    // DB unreachable / column absent (pre-migration) → env fallback below.
  }
  return envFlagEnabled(process.env.SETNAYAN_AI_PAYWALL_ENABLED);
}

// ── 🔒 REMOVED 2026-08-01 · the Setnayan-AI per-USER subscription flag ───────
//
// `resolveSetnayanAiPerUserEnabled()` read the tri-state
// `platform_settings.setnayan_ai_per_user_enabled` so the owner could flip a
// per-USER fan-out on from /admin/integrations. Owner decision 2026-08-01: "it
// is per event." The flag never went TRUE, the backing table never held a row,
// and both have been dropped — so there is no switch here to find, and per-event
// is not a configuration any more. Do not re-add one.

// ── Per-EVENT Setnayan AI pricing flag (owner 2026-07-02) ────────────────────
//
// ⚠ CORRECTED 2026-09-22 — THIS COMMENT DESCRIBED A MODEL THE CODE DOES NOT
// IMPLEMENT. It said TRUE means "the ₱499-first-28-days then ₱799-per-28-day-cycle
// model is live (the intro/renewal charge + the per-event window are honored)".
// The flag is TRUE in production and no such model exists: the renewal SKU is
// INACTIVE, and nothing anywhere charges those amounts. A stale comment on a
// live money flag is how the same two numbers ended up in rendered copy on the
// Overview (see lib/setnayan-ai-free-assist.ts, fixed in the same change).
//
// WHAT IT ACTUALLY SELECTS — the catalog ROW, never a rule and never a price:
//   • TRUE  → the event is priced from its own TIER's row
//             (AI_TIER_SKU[tier] · lib/setnayan-ai-type-pricing.ts).
//   • FALSE → everything falls back to the flat `SETNAYAN_AI` row.
//   • NULL / unreadable → FALSE, the conservative choice.
// Either way the amount comes from `platform_retail_catalog_v2`, and BOTH the
// displayed price and the charged price go through the one switch
// (`resolveSetnayanAiDisplayPricePhp`) so they cannot disagree.
//
// 🔑 NO AMOUNT IS NAMED HERE ON PURPOSE. A docblock that quotes prices becomes a
// second price list — the exact cure setnayan-ai-type-pricing.ts wrote down after
// its own header carried prices that had not been true for months. Re-measure:
//   select service_code, retail_price_php, billing_period, is_active
//     from platform_retail_catalog_v2 where service_code like 'SETNAYAN_AI%';
//
// DB-first, no env fallback, uncached — same shape as
// resolveSetnayanAiPaywallEnabled. Flip from /admin/integrations.
//
// 🧊 REVISED 2026-10-20 (fewer-reads): remembered under `GLOBAL_SETTINGS_TAGS.platformSettings`,
// which every app writer of the table clears (no app file writes THIS column today — only a
// migration has); a refused read throws inside, is never remembered, and is OFF for this
// request only, as before.
export async function resolveSetnayanAiPerEventPricingEnabled(): Promise<boolean> {
  try {
    const dbVal = await rememberedGlobalRead('platform_settings-ai-per-event-v1', GLOBAL_SETTINGS_TAGS.platformSettings, async () => {
      const admin = createAdminClient();
      const { data, error } = await admin
        .from('platform_settings')
        .select('setnayan_ai_per_event_pricing_enabled')
        .eq('id', 1)
        .maybeSingle();
      if (error) throw error;
      const v = data?.setnayan_ai_per_event_pricing_enabled as boolean | null | undefined;
      return typeof v === 'boolean' ? v : null;
    });
    if (typeof dbVal === 'boolean') return dbVal;
  } catch {
    // DB unreachable / column absent (pre-migration) → default OFF below.
  }
  return false;
}

// ── Registry-driven "simple secret" integrations (PR2) ──────────────────────
//
// Generic DB-first / env-fallback resolver for any integration in
// SECRET_INTEGRATIONS (lib/integrations/registry.ts) — one encrypted API key, no
// extra config. Mirrors resolveResendConfig exactly: decrypt the registry's
// secretColumn from the deny-by-default platform_integration_secrets singleton,
// fall back to the registry's env var when unset/unreadable. UNCACHED so a key
// the owner just saved takes effect on the next request. Byte-identical to the
// pre-console behavior when the DB column is empty.
export async function resolveIntegrationSecret(
  def: SecretIntegrationDef,
): Promise<string | null> {
  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from('platform_integration_secrets')
      .select(def.secretColumn)
      .eq('id', 1)
      .maybeSingle();
    const enc = (data as Record<string, unknown> | null)?.[def.secretColumn] as
      | string
      | null
      | undefined;
    if (enc) {
      try {
        return decryptToken(enc);
      } catch {
        // Bad ciphertext or unset/rotated ENCRYPTION_KEY → fall back to env.
      }
    }
  } catch {
    // DB unreachable / column absent (pre-migration) → env fallback below.
  }
  return process.env[def.envFallback] || null;
}

/** OpenAI moderation key (DB-first, env-fallback to OPENAI_API_KEY). */
export async function resolveOpenAiKey(): Promise<string | null> {
  const def = SECRET_INTEGRATIONS.find((i) => i.id === 'openai');
  if (!def) return process.env.OPENAI_API_KEY || null;
  return resolveIntegrationSecret(def);
}

/**
 * Presence map { [secretColumn]: hasStoredKey } for every registry integration.
 * The encrypted values are read here but reduced to BOOLEANS before returning —
 * the ciphertext never leaves this function, so the admin console can show
 * per-integration status without holding any secret in its render tree
 * (defense-in-depth against a future edit leaking the row to a client prop/log).
 * UNCACHED; all-false on any error (DB unreachable / table absent).
 */
export async function getSecretPresenceMap(): Promise<Record<string, boolean>> {
  return (await getSecretPresenceMapMeasured()).map;
}

/**
 * Same map, plus whether the read actually happened.
 *
 * 🚨 ALL-FALSE WAS BOTH "NOTHING SET" AND "COULDN'T LOOK" (admin audit
 * 2026-09-30, row 35). Supabase resolves `{ error }` rather than throwing, so
 * the old catch never even fired: a refused read left every secret "unset",
 * and the Integrations / Secrets screens then invited the owner to re-enter —
 * or clear — keys that were there all along. `readFailed` lets a screen say
 * "couldn't load" and keep its Save buttons off.
 */
export async function getSecretPresenceMapMeasured(): Promise<{
  map: Record<string, boolean>;
  readFailed: boolean;
}> {
  const map: Record<string, boolean> = {};
  for (const col of ALL_SECRET_COLUMNS) map[col] = false;
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from('platform_integration_secrets')
      .select('*')
      .eq('id', 1)
      .maybeSingle();
    if (error) {
      logQueryError('getSecretPresenceMapMeasured', error, {}, 'graceful_degrade');
      return { map, readFailed: true };
    }
    const row = data as Record<string, unknown> | null;
    if (row) {
      for (const col of ALL_SECRET_COLUMNS) map[col] = Boolean(row[col]);
    }
  } catch {
    return { map, readFailed: true };
  }
  return { map, readFailed: false };
}

// ── OAuth client config (PR3) ───────────────────────────────────────────────
//
// DB-first / env-fallback resolver for an OAuth integration's client config:
// the encrypted client SECRET from platform_integration_secrets + the non-secret
// client ID/KEY + REDIRECT URI from platform_settings, each falling back to its
// env var. Returns resolved strings ('' when neither DB nor env has a value);
// the provider's get*OAuthConfig() helper applies its own missing-check on top,
// so the public { ready } shape is byte-identical when the DB is empty.
//
// UNCACHED so a value saved from the console takes effect on the next request.
// Column names are NOT user-controlled (they come from the static OAUTH_SPECS
// registry), so the dynamic .select()/access is safe. Both selects pass a
// `string`-typed argument (not a template-literal type) to avoid the PostgREST
// select-string parser error on the untyped admin client.
export interface OAuthClientResolved {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export async function resolveOAuthClientConfig(
  spec: OAuthResolveSpec,
): Promise<OAuthClientResolved> {
  let clientSecret = '';
  let clientId = '';
  let redirectUri = '';
  try {
    const admin = createAdminClient();
    const secretCol: string = spec.secretColumn;
    const settingsCols: string = `${spec.clientIdColumn}, ${spec.redirectUriColumn}`;
    const [secretRes, settingsRes] = await Promise.all([
      admin
        .from('platform_integration_secrets')
        .select(secretCol)
        .eq('id', 1)
        .maybeSingle(),
      admin.from('platform_settings').select(settingsCols).eq('id', 1).maybeSingle(),
    ]);
    const enc = (secretRes.data as Record<string, unknown> | null)?.[
      spec.secretColumn
    ] as string | null | undefined;
    if (enc) {
      try {
        clientSecret = decryptToken(enc);
      } catch {
        // bad ciphertext / rotated key → env fallback below
      }
    }
    const s = settingsRes.data as Record<string, unknown> | null;
    clientId = ((s?.[spec.clientIdColumn] as string | null) ?? '').trim();
    redirectUri = ((s?.[spec.redirectUriColumn] as string | null) ?? '').trim();
  } catch {
    // DB unreachable / columns absent (pre-migration) → env fallback below.
  }
  return {
    clientId: clientId || process.env[spec.clientIdEnv] || '',
    clientSecret: clientSecret || process.env[spec.secretEnv] || '',
    redirectUri: redirectUri || process.env[spec.redirectUriEnv] || '',
  };
}

// ── Meta (Facebook + Instagram) publishing config (PR4a) ────────────────────
//
// DB-first / env-fallback resolver for the Meta credential. ONE Page access
// token (encrypted) authorizes BOTH Facebook + Instagram; pageId + igUserId are
// non-secret config. UNCACHED. ⚠ This feeds the LIVE auto-publish path — when the
// DB columns are empty it returns the META_* env values, byte-identical to the
// pre-console behavior, so live posting is unaffected.
export interface MetaConfig {
  pageId: string;
  accessToken: string;
  igUserId: string;
}

export async function resolveMetaConfig(): Promise<MetaConfig> {
  let accessToken = '';
  let pageId = '';
  let igUserId = '';
  try {
    const admin = createAdminClient();
    const [secretRes, settingsRes] = await Promise.all([
      admin
        .from('platform_integration_secrets')
        .select('meta_page_access_token_enc')
        .eq('id', 1)
        .maybeSingle(),
      admin
        .from('platform_settings')
        .select('meta_page_id, ig_user_id')
        .eq('id', 1)
        .maybeSingle(),
    ]);
    const enc = (secretRes.data as Record<string, unknown> | null)
      ?.meta_page_access_token_enc as string | null | undefined;
    if (enc) {
      try {
        accessToken = decryptToken(enc);
      } catch {
        // bad ciphertext / rotated key → env fallback below
      }
    }
    const s = settingsRes.data as Record<string, unknown> | null;
    pageId = ((s?.meta_page_id as string | null) ?? '').trim();
    igUserId = ((s?.ig_user_id as string | null) ?? '').trim();
  } catch {
    // DB unreachable / columns absent (pre-migration) → env fallback below.
  }
  return {
    accessToken: accessToken || process.env.META_PAGE_ACCESS_TOKEN || '',
    pageId: pageId || process.env.META_PAGE_ID || '',
    igUserId: igUserId || process.env.IG_USER_ID || '',
  };
}

// ── Instagram app ("Instagram API with Instagram Login") OAuth client ────────
//
// SEPARATE from resolveMetaConfig() above (which is the LIVE auto-publish Page
// access token). This is the INSTAGRAM app's own App ID + App Secret used for
// the per-VENDOR Instagram OAuth authorization-code exchange — each vendor
// connects their OWN Business/Creator IG account (via "Instagram API with
// Instagram Login" — NO Facebook Page required) and syncs their posts into
// their public portfolio.
//
// Env-driven + OPTIONAL. When IG_APP_ID / IG_APP_SECRET are unset the whole
// IG-connect feature is INERT: getMetaAppOAuthConfig() reports { ready: false },
// the /connect route returns a friendly 503, and the vendor UI shows a
// "coming soon" state. These are currently UNSET in prod.
//
// The redirect URI is fixed to the request origin + the callback path unless
// META_IG_OAUTH_REDIRECT_URI overrides it (needed when the request origin isn't
// the canonical host registered in the Instagram-Login product's Valid OAuth
// Redirect URIs).
export type MetaAppOAuthConfig =
  | { ready: true; appId: string; appSecret: string; redirectUri: string }
  | { ready: false; missing: ReadonlyArray<string> };

/** Env-only App-ID/Secret read for the per-vendor Instagram OAuth flow. */
export function resolveMetaAppOAuth(): {
  appId: string;
  appSecret: string;
  redirectUriOverride: string;
} {
  return {
    appId: (process.env.IG_APP_ID || '').trim(),
    appSecret: process.env.IG_APP_SECRET || '',
    redirectUriOverride: (process.env.META_IG_OAUTH_REDIRECT_URI || '').trim(),
  };
}

// ── TikTok social-publish access token (PR4b) ───────────────────────────────
//
// DB-first / env-fallback resolver for the master-account TikTok access token
// (path B auto-publish). Single secret, no config. UNCACHED. Byte-identical to
// the env read when the DB column is empty. Distinct from the OAuth client
// secret (resolveOAuthClientConfig with OAUTH_SPECS.tiktok).
export async function resolveTikTokAccessToken(): Promise<string | null> {
  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from('platform_integration_secrets')
      .select('tiktok_access_token_enc')
      .eq('id', 1)
      .maybeSingle();
    const enc = (data as Record<string, unknown> | null)?.tiktok_access_token_enc as
      | string
      | null
      | undefined;
    if (enc) {
      try {
        return decryptToken(enc);
      } catch {
        // bad ciphertext / rotated key → env fallback below
      }
    }
  } catch {
    // DB unreachable / column absent → env fallback below.
  }
  return process.env.TIKTOK_ACCESS_TOKEN || null;
}

// ── Maya / PayMaya checkout credentials (PR4c) ──────────────────────────────
//
// DB-first / env-fallback resolver for Maya's Basic-auth credential pair + the
// checkout base URL. BOTH keys are secrets (the "public" key is a server-only
// merchant credential). UNCACHED; byte-identical to the env reads when the DB
// columns are empty. The build-time gate NEXT_PUBLIC_MAYA_STATUS is RETIRED
// (owner 2026-11-21): the rail is the DB switch `maya_checkout_enabled` plus
// these keys — see lib/maya-checkout.ts `mayaRailState`.
const MAYA_CHECKOUT_ENDPOINT_DEFAULT =
  'https://pg-sandbox.paymaya.com/checkout/v1/checkouts';

export interface MayaConfig {
  publicKey: string;
  secretKey: string;
  checkoutEndpoint: string;
}

export async function resolveMayaConfig(): Promise<MayaConfig> {
  let publicKey = '';
  let secretKey = '';
  let checkoutEndpoint = '';
  try {
    const admin = createAdminClient();
    const [secretRes, settingsRes] = await Promise.all([
      admin
        .from('platform_integration_secrets')
        .select('maya_public_api_key_enc, maya_secret_api_key_enc')
        .eq('id', 1)
        .maybeSingle(),
      admin
        .from('platform_settings')
        .select('maya_checkout_endpoint')
        .eq('id', 1)
        .maybeSingle(),
    ]);
    const sec = secretRes.data as Record<string, unknown> | null;
    const pubEnc = sec?.maya_public_api_key_enc as string | null | undefined;
    const secEnc = sec?.maya_secret_api_key_enc as string | null | undefined;
    if (pubEnc) {
      try {
        publicKey = decryptToken(pubEnc);
      } catch {
        /* bad ciphertext → env fallback */
      }
    }
    if (secEnc) {
      try {
        secretKey = decryptToken(secEnc);
      } catch {
        /* bad ciphertext → env fallback */
      }
    }
    const set = settingsRes.data as Record<string, unknown> | null;
    checkoutEndpoint = ((set?.maya_checkout_endpoint as string | null) ?? '').trim();
  } catch {
    // DB unreachable / columns absent → env fallback below.
  }
  const resolved: MayaConfig = {
    publicKey: publicKey || process.env.MAYA_PUBLIC_API_KEY || '',
    secretKey: secretKey || process.env.MAYA_SECRET_API_KEY || '',
    checkoutEndpoint:
      checkoutEndpoint ||
      process.env.MAYA_CHECKOUT_ENDPOINT ||
      MAYA_CHECKOUT_ENDPOINT_DEFAULT,
  };
  // 🔒 STAGING LOCK (b) — a staging copy (STAGING=1) takes test money only. An endpoint that is not Maya's sandbox
  // (`mayaEnvironment`, the one sandbox-or-real rule) is real money, so its keys are refused here, at the one place
  // they are read: the rail then reads as having no keys (closed), and no call is ever made with a live key.
  if (stagingRefusesMoney(mayaEnvironment(resolved.checkoutEndpoint), process.env)) {
    console.error('[maya] staging copy: a live Maya endpoint is configured — keys refused, the rail is closed');
    return { publicKey: '', secretKey: '', checkoutEndpoint: resolved.checkoutEndpoint };
  }
  return resolved;
}

// ── Maya Vault (saved cards) credentials ─────────────────────────────────────
//
// 💳 Owner 2026-12-01 (DECISION_LOG 723109bc): a maker kept by card is saved and charged through Maya Vault — its own
// key pair (Maya Manager 1.0), on the SAME host as Checkout, so the endpoint is Checkout's (`resolveMayaConfig`).
// DB-first / env-fallback like every key, and the same staging lock. Shaped as a `MayaConfig` so the shipped payment
// reads (`fetchMayaPayment`, the settle path) take it unchanged. The PUBLIC key is the one Maya means for the browser
// (it tokenises the card there); the SECRET key never leaves the server.
export async function resolveMayaVaultConfig(): Promise<MayaConfig> {
  const checkout = await resolveMayaConfig();
  let publicKey = '';
  let secretKey = '';
  try {
    const { data } = await createAdminClient()
      .from('platform_integration_secrets')
      .select('maya_vault_public_key_enc, maya_vault_secret_key_enc')
      .eq('id', 1)
      .maybeSingle();
    const sec = data as Record<string, unknown> | null;
    const pubEnc = sec?.maya_vault_public_key_enc as string | null | undefined;
    const secEnc = sec?.maya_vault_secret_key_enc as string | null | undefined;
    if (pubEnc) {
      try {
        publicKey = decryptToken(pubEnc);
      } catch {
        /* bad ciphertext → env fallback */
      }
    }
    if (secEnc) {
      try {
        secretKey = decryptToken(secEnc);
      } catch {
        /* bad ciphertext → env fallback */
      }
    }
  } catch {
    // DB unreachable / columns absent → env fallback below.
  }
  const resolved: MayaConfig = {
    publicKey: publicKey || process.env.MAYA_VAULT_PUBLIC_KEY || '',
    secretKey: secretKey || process.env.MAYA_VAULT_SECRET_KEY || '',
    checkoutEndpoint: checkout.checkoutEndpoint,
  };
  if (stagingRefusesMoney(mayaEnvironment(resolved.checkoutEndpoint), process.env)) {
    return { publicKey: '', secretKey: '', checkoutEndpoint: resolved.checkoutEndpoint };
  }
  return resolved;
}
