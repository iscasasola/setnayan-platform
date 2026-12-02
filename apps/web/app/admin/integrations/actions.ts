'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { GLOBAL_SETTINGS_TAGS } from '@/lib/global-settings-tags';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  getSecretIntegration,
  getOAuthIntegration,
  MAYA_INTEGRATION,
  MAYA_VAULT_INTEGRATION,
} from '@/lib/integrations/registry';
import {
  writeIntegrationSecretColumns,
  clearIntegrationSecretColumns,
  CONSOLE_SAVE_NOTE,
} from '@/lib/integrations/write';
import { resolveMayaConfig } from '@/lib/integration-config';
import { registerMayaWebhooks } from '@/lib/maya-checkout.server';
import { mayaEnvironment } from '@/lib/maya-checkout';
import { siteOrigin } from '@/lib/site-origin';
import { routes } from '@/lib/routes';

// Integration Activation Console — PR1 (email slice) · server actions.
//
// Writes are service-role (createAdminClient) — platform_integration_secrets is
// deny-by-default (no RLS policies), and the API key is AES-256-GCM-encrypted
// before it ever touches the DB. requireAdmin mirrors the team-member-aware gate
// used across /admin (NOT the SQL is_admin() helper, which only checks
// account_type='admin' and would lock out team-member admins).
//
// 2026-07-25: the encrypt + upsert + rotation-stamp body moved to
// lib/integrations/write.ts so the Secrets & Rotation board's inline paste boxes
// share this exact write layer instead of growing a second copy of it. These
// actions keep the console's own concerns: the allowlist lookup, the non-secret
// config columns on platform_settings, and where to redirect afterwards.

async function requireAdmin(): Promise<{ userId: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const { data: me } = await supabase
    .from('users')
    .select('is_internal, is_team_member, account_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!(me?.is_internal || me?.is_team_member || me?.account_type === 'admin')) {
    throw new Error('Forbidden');
  }
  return { userId: user.id };
}

export async function saveResendConfig(formData: FormData): Promise<void> {
  await requireAdmin();
  const admin = createAdminClient();

  // From-address — non-secret config on platform_settings.
  const fromRaw = formData.get('resend_from_address');
  const fromAddress = typeof fromRaw === 'string' ? fromRaw.trim() : '';
  // A8·I-1: a refused write is "save_failed", never "Saved".
  const { error: fromErr } = await admin
    .from('platform_settings')
    .update({ resend_from_address: fromAddress || null })
    .eq('id', 1);
  if (fromErr) redirect('/admin/integrations?error=save_failed');
  revalidateTag(GLOBAL_SETTINGS_TAGS.platformSettings);

  // API key — secret. Encrypt + store ONLY if a new value was entered; a blank
  // field means "keep the existing key" (so the masked display never round-trips
  // the stored secret back through the form).
  const keyRaw = formData.get('resend_api_key');
  if (typeof keyRaw === 'string' && keyRaw.trim()) {
    const res = await writeIntegrationSecretColumns(
      { resend_api_key_enc: keyRaw.trim() },
      CONSOLE_SAVE_NOTE,
    );
    // Before the shared writer, a missing ENCRYPTION_KEY threw here and the
    // owner got a 500. Now it comes back as a status — say so rather than
    // redirecting to "Saved." with nothing stored.
    if (!res.ok) redirect('/admin/integrations?error=secret_write');
  }

  revalidatePath('/admin/integrations');
  redirect('/admin/integrations?saved=1');
}

export async function setAiPaywall(formData: FormData): Promise<void> {
  await requireAdmin();
  const admin = createAdminClient();

  // Tri-state, NON-secret feature flag → world-readable platform_settings (NOT
  // the secrets table). 'env' clears the column (NULL) so the resolver defers to
  // SETNAYAN_AI_PAYWALL_ENABLED; 'on'/'off' override env. resolveSetnayanAi-
  // PaywallEnabled() reads this DB-first and takes effect on the next request.
  const mode = formData.get('mode');
  const value = mode === 'on' ? true : mode === 'off' ? false : null;
  // A8·I-1: a refused write is a failure (shown on the Integrations card), never "Saved".
  const { error: paywallErr } = await admin
    .from('platform_settings')
    .update({ setnayan_ai_paywall_enabled: value })
    .eq('id', 1);
  if (paywallErr) redirect('/admin/integrations?error=save_failed');
  revalidateTag(GLOBAL_SETTINGS_TAGS.platformSettings);

  revalidatePath('/admin/integrations');
  revalidatePath('/admin/switches');
  // The same switch is drawn on Switches (avatar › Switches, 2026-11-14); a flip from there lands back there.
  // Allow-listed — never an open redirect.
  if (formData.get('back') === '/admin/switches') redirect('/admin/switches?saved=paywall');
  redirect('/admin/integrations?saved=1');
}

// ── Registry-driven "simple secret" integrations (PR2) ──────────────────────
//
// Generic save/clear for any integration in SECRET_INTEGRATIONS. The form posts
// `integration_id`; we resolve it against the registry (the column ALLOWLIST) so
// an arbitrary id can never write a non-registered column. The key is encrypted
// before storage and never echoed back (blank field = keep current).

export async function saveIntegrationSecret(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = formData.get('integration_id');
  const def = typeof id === 'string' ? getSecretIntegration(id) : undefined;
  if (!def) throw new Error('Unknown integration');

  const secretRaw = formData.get('secret');
  if (typeof secretRaw === 'string' && secretRaw.trim()) {
    const res = await writeIntegrationSecretColumns(
      { [def.secretColumn]: secretRaw.trim() },
      CONSOLE_SAVE_NOTE,
    );
    if (!res.ok) redirect('/admin/integrations?error=secret_write');
  }

  revalidatePath('/admin/integrations');
  redirect('/admin/integrations?saved=1');
}

export async function clearIntegrationSecret(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = formData.get('integration_id');
  const def = typeof id === 'string' ? getSecretIntegration(id) : undefined;
  if (!def) throw new Error('Unknown integration');

  // A8·I-2: a refused clear says so; a cleared key is named.
  const res = await clearIntegrationSecretColumns([def.secretColumn]);
  if (!res.ok) redirect('/admin/integrations?error=clear_failed');

  revalidatePath('/admin/integrations');
  redirect(`/admin/integrations?cleared=${encodeURIComponent(def.id)}`);
}

// ── Credentialed integration config (PR3b · OAuth clients + PR4a · social) ──
//
// Save a credentialed integration's config from the console: the encrypted
// SECRET (platform_integration_secrets) + non-secret config fields
// (platform_settings). Both the integration id and every config column are
// validated against the CREDENTIAL_INTEGRATIONS allowlist (OAuth clients +
// social-publish credentials), so a form value can never write an unregistered
// column. The secret is only written when a new value is entered (blank = keep
// current); config fields write their value or NULL (blank = clear → resolver
// falls back to env). Per-field `validate` (url / numeric) rejects a malformed
// value before persisting — these flow into live OAuth redirects + Graph URLs.

export async function saveOAuthConfig(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = formData.get('oauth_id');
  const def = typeof id === 'string' ? getOAuthIntegration(id) : undefined;
  if (!def) throw new Error('Unknown integration');
  const admin = createAdminClient();

  // Non-secret config → platform_settings. Columns come ONLY from the registry.
  const patch: Record<string, string | null> = {};
  for (const field of def.configFields) {
    // ⛔ An own-form field is not on this form at all, and `formData.get` would
    // return null for it — which this loop writes as a NULL, erasing it. Skip.
    if (field.ownForm) continue;
    const raw = formData.get(field.column);
    const val = typeof raw === 'string' && raw.trim() ? raw.trim() : null;
    if (val && field.validate === 'url') {
      let ok = false;
      try {
        const u = new URL(val);
        ok = u.protocol === 'https:' || u.protocol === 'http:';
      } catch {
        ok = false;
      }
      if (!ok) redirect('/admin/integrations?error=invalid_config');
    }
    if (val && field.validate === 'numeric' && !/^\d+$/.test(val)) {
      redirect('/admin/integrations?error=invalid_config');
    }
    patch[field.column] = val;
  }
  // A8·I-1: a refused write is "save_failed", never "Saved".
  const { error: patchErr } = await admin.from('platform_settings').update(patch).eq('id', 1);
  if (patchErr) redirect('/admin/integrations?error=save_failed');
  revalidateTag(GLOBAL_SETTINGS_TAGS.platformSettings);

  // Client secret → encrypted, only if a new value was entered.
  const secretRaw = formData.get('client_secret');
  if (typeof secretRaw === 'string' && secretRaw.trim()) {
    const res = await writeIntegrationSecretColumns(
      { [def.secretColumn]: secretRaw.trim() },
      CONSOLE_SAVE_NOTE,
    );
    if (!res.ok) redirect('/admin/integrations?error=secret_write');
  }

  revalidatePath('/admin/integrations');
  redirect('/admin/integrations?saved=1');
}

export async function clearOAuthSecret(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = formData.get('oauth_id');
  const def = typeof id === 'string' ? getOAuthIntegration(id) : undefined;
  if (!def) throw new Error('Unknown integration');

  // A8·I-2: a refused clear says so; a cleared key is named.
  const res = await clearIntegrationSecretColumns([def.secretColumn]);
  if (!res.ok) redirect('/admin/integrations?error=clear_failed');

  revalidatePath('/admin/integrations');
  redirect(`/admin/integrations?cleared=${encodeURIComponent(def.id)}`);
}

export async function clearResendKey(): Promise<void> {
  await requireAdmin();
  // `last_verified_at` clears with it — see COMPANION_NULL_ON_CLEAR.
  const res = await clearIntegrationSecretColumns(['resend_api_key_enc']);
  if (!res.ok) redirect('/admin/integrations?error=clear_failed');
  revalidatePath('/admin/integrations');
  redirect('/admin/integrations?cleared=resend');
}

// ── Maya / PayMaya (PR4c) — bespoke 2-secret integration ────────────────────
//
// Maya needs TWO secrets (public + secret key form one Basic-auth pair) + one
// config (checkout endpoint), so it can't use the single-secret saveOAuthConfig.
// Each key is encrypted + written only when a non-blank value is entered (blank =
// keep current); the endpoint is non-secret config (blank = clear → env fallback).

export async function saveMayaConfig(formData: FormData): Promise<void> {
  const { userId: adminUserId } = await requireAdmin();
  // 💳 "Register webhooks" on the same card (owner 2026-11-21) — an intent, not a new server action.
  if (formData.get('intent') === 'register_webhooks') return registerMayaWebhooksFromCard(adminUserId);
  // 💳 "Payers see Maya" — one tap at the top of this card, its one home (DECISION_LOG v2 drawing row, 21 Nov).
  if (formData.get('intent') === 'payers_see_maya') return savePayersSeeMaya(adminUserId, formData.get('enabled') === '1');
  // 💳 Maya Vault (owner 2026-12-01, 723109bc) — its keys and its switch live on the same card family: intents, not new
  // server actions (the action budget is at its ceiling).
  if (formData.get('intent') === 'vault_switch') return saveMayaVaultSwitch(adminUserId, formData.get('enabled') === '1');
  if (formData.get('intent') === 'vault_keys') return saveMayaVaultKeys(formData);
  if (formData.get('intent') === 'vault_clear') return clearMayaVaultKeys();
  const admin = createAdminClient();

  // Non-secret config → platform_settings. Written UNCONDITIONALLY each save
  // (blank = NULL = env fallback) — same prefill-keep contract as the OAuth /
  // Resend config fields: the card prefills the field with the resolved value, so
  // a normal re-save preserves it; only a deliberately-blanked field clears it.
  const endpointRaw = formData.get('maya_checkout_endpoint');
  const endpoint =
    typeof endpointRaw === 'string' && endpointRaw.trim() ? endpointRaw.trim() : null;
  if (endpoint) {
    let ok = false;
    try {
      const u = new URL(endpoint);
      ok = u.protocol === 'https:' || u.protocol === 'http:';
    } catch {
      ok = false;
    }
    if (!ok) redirect('/admin/integrations?error=invalid_config');
  }
  // A8·I-1: a refused write is "save_failed", never "Saved".
  const { error: endpointErr } = await admin
    .from('platform_settings')
    .update({ [MAYA_INTEGRATION.endpointColumn]: endpoint })
    .eq('id', 1);
  if (endpointErr) redirect('/admin/integrations?error=save_failed');
  revalidateTag(GLOBAL_SETTINGS_TAGS.platformSettings);

  // Secrets → write only the keys that were entered. Both Maya columns map to
  // the same registry id, so the shared writer stamps the rotation clock once.
  const secretPatch: Record<string, string> = {};
  const pubRaw = formData.get('maya_public_api_key');
  if (typeof pubRaw === 'string' && pubRaw.trim()) {
    secretPatch[MAYA_INTEGRATION.publicKeyColumn] = pubRaw.trim();
  }
  const secRaw = formData.get('maya_secret_api_key');
  if (typeof secRaw === 'string' && secRaw.trim()) {
    secretPatch[MAYA_INTEGRATION.secretKeyColumn] = secRaw.trim();
  }
  const res = await writeIntegrationSecretColumns(secretPatch, CONSOLE_SAVE_NOTE);
  if (!res.ok) redirect('/admin/integrations?error=secret_write');

  revalidatePath('/admin/integrations');
  redirect('/admin/integrations?saved=1');
}

/**
 * 💳 "Suppliers can keep a maker by card" (`platform_settings.maya_vault_enabled`, migration 20271374141552). On + both
 * Vault keys = the Keep-it sheet offers Card (saved through Maya Vault, renews by itself); off = everyone pays by hand.
 * Stays OFF until Maya issues the production Vault keys and a sandbox walk passes (scope go-live steps 3–5). Audited.
 */
async function saveMayaVaultSwitch(adminUserId: string, enabled: boolean): Promise<never> {
  const admin = createAdminClient();
  const { data: changed, error } = await admin
    .from('platform_settings')
    .update({ maya_vault_enabled: enabled, updated_at: new Date().toISOString() })
    .eq('id', 1)
    .select('id');
  revalidateTag(GLOBAL_SETTINGS_TAGS.platformSettings);
  if (error || (changed ?? []).length === 0) redirect('/admin/integrations?error=save_failed');
  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: enabled ? 'maya_vault_enabled' : 'maya_vault_disabled',
    actor_user_id: adminUserId,
    metadata: { maya_vault_enabled: enabled },
  });
  if (auditErr) console.error('[saveMayaVaultSwitch] audit insert failed (non-fatal):', auditErr);
  revalidatePath('/admin/integrations');
  redirect('/admin/integrations?saved=1');
}

/** The two Vault keys — each written (encrypted) only when a value was entered; blank keeps the current one. */
async function saveMayaVaultKeys(formData: FormData): Promise<never> {
  const patch: Record<string, string> = {};
  const pub = formData.get('maya_vault_public_key');
  if (typeof pub === 'string' && pub.trim()) patch[MAYA_VAULT_INTEGRATION.publicKeyColumn] = pub.trim();
  const sec = formData.get('maya_vault_secret_key');
  if (typeof sec === 'string' && sec.trim()) patch[MAYA_VAULT_INTEGRATION.secretKeyColumn] = sec.trim();
  const res = await writeIntegrationSecretColumns(patch, CONSOLE_SAVE_NOTE);
  if (!res.ok) redirect('/admin/integrations?error=secret_write');
  revalidatePath('/admin/integrations');
  redirect('/admin/integrations?saved=1');
}

async function clearMayaVaultKeys(): Promise<never> {
  const res = await clearIntegrationSecretColumns([MAYA_VAULT_INTEGRATION.publicKeyColumn, MAYA_VAULT_INTEGRATION.secretKeyColumn]);
  if (!res.ok) redirect('/admin/integrations?error=clear_failed');
  revalidatePath('/admin/integrations');
  redirect('/admin/integrations?cleared=maya_vault');
}

/**
 * 💳 "Payers see Maya" (`platform_settings.maya_checkout_enabled`, migration 20271356998019). On + both keys = Maya is
 * the pay page; off = every payer sees only the BDO QR. One tap saves it (no Save button) and it takes effect on the
 * next page load. Not a destination change — the money lands in the owner's own Maya account either way — so it never
 * waits on a second admin. Audited.
 */
async function savePayersSeeMaya(adminUserId: string, enabled: boolean): Promise<never> {
  const admin = createAdminClient();
  const { data: changed, error } = await admin
    .from('platform_settings')
    .update({ maya_checkout_enabled: enabled, updated_at: new Date().toISOString() })
    .eq('id', 1)
    .select('id');
  revalidateTag(GLOBAL_SETTINGS_TAGS.platformSettings);
  // "Saved" only when a row actually changed — a zero-row update is success-shaped (ship review @019beef4a, item 4).
  if (error || (changed ?? []).length === 0) redirect('/admin/integrations?error=save_failed');
  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: enabled ? 'maya_checkout_enabled' : 'maya_checkout_disabled',
    actor_user_id: adminUserId,
    metadata: { maya_checkout_enabled: enabled },
  });
  if (auditErr) console.error('[savePayersSeeMaya] audit insert failed (non-fatal):', auditErr);
  revalidatePath('/admin/integrations');
  redirect('/admin/integrations?saved=1');
}

/**
 * Register our webhook URL with Maya for every PAYMENT_* event, with the SECRET
 * key, against the environment the saved endpoint names (sandbox or production —
 * Maya keeps them apart, so production needs its own press). Audited.
 */
async function registerMayaWebhooksFromCard(adminUserId: string): Promise<never> {
  const config = await resolveMayaConfig();
  const callbackUrl = `${siteOrigin()}${routes.api.webhooks.maya()}`;
  const res = await registerMayaWebhooks(config, callbackUrl);
  const { error: auditErr } = await createAdminClient().from('admin_audit_log').insert({
    action: 'maya_webhooks_registered',
    actor_user_id: adminUserId,
    metadata: res.ok
      ? { ok: true, registered: res.registered, kept: res.kept, environment: mayaEnvironment(config.checkoutEndpoint) }
      : { ok: false, reason: res.reason },
  });
  if (auditErr) console.error('[registerMayaWebhooks] audit insert failed (non-fatal):', auditErr);
  revalidatePath('/admin/integrations');
  redirect(`/admin/integrations?maya_webhooks=${res.ok ? 'ok' : res.reason}`);
}

export async function clearMayaSecrets(): Promise<void> {
  await requireAdmin();
  const res = await clearIntegrationSecretColumns([
    MAYA_INTEGRATION.publicKeyColumn,
    MAYA_INTEGRATION.secretKeyColumn,
  ]);
  if (!res.ok) redirect('/admin/integrations?error=clear_failed');
  revalidatePath('/admin/integrations');
  redirect('/admin/integrations?cleared=maya');
}

/**
 * Save ONE own-form config field, and nothing else.
 *
 * 🔑 WHY THIS EXISTS. `saveOAuthConfig` posts every field on the card at once,
 * and each input is pre-filled with the RESOLVED value — the database value if
 * there is one, otherwise the env var. So saving to change one field copies
 * every env-sourced sibling into the database, and the database wins from then
 * on. Identical values, so nothing breaks that day; but a later change to that
 * env var in Vercel would silently not apply.
 *
 * On a LIVE integration — Google Drive, whose client id and both redirect URIs
 * are env-sourced and working — adding a new key should not do that. So an
 * own-form field gets its own form and this writer.
 *
 * 🔒 THE ALLOWLIST IS UNCHANGED AND IS ASKED TWICE: the column must belong to
 * the named integration's `configFields` AND be marked `ownForm`. A
 * hand-crafted POST naming any other column writes nothing.
 */
export async function saveOAuthField(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = formData.get('oauth_id');
  const def = typeof id === 'string' ? getOAuthIntegration(id) : undefined;
  if (!def) throw new Error('Unknown integration');

  const column = formData.get('field_column');
  const field = def.configFields.find((f) => f.column === column && f.ownForm);
  if (!field) throw new Error('Unknown field');

  const raw = formData.get(field.column);
  const val = typeof raw === 'string' && raw.trim() ? raw.trim() : null;
  if (val && field.validate === 'url') {
    let ok = false;
    try {
      const u = new URL(val);
      ok = u.protocol === 'https:' || u.protocol === 'http:';
    } catch {
      ok = false;
    }
    if (!ok) redirect('/admin/integrations?error=invalid_config');
  }
  if (val && field.validate === 'numeric' && !/^\d+$/.test(val)) {
    redirect('/admin/integrations?error=invalid_config');
  }

  const admin = createAdminClient();
  // ⚠ SUPABASE RESOLVES `{ error }` — IT DOES NOT THROW, so an unread error here
  // is a key the owner is told we stored and did not. And `.select()` on top of
  // that: an UPDATE matching ZERO rows returns no error at all, so without it a
  // write against a missing settings row reports success just as loudly.
  const { data: rows, error } = await admin
    .from('platform_settings')
    .update({ [field.column]: val })
    .eq('id', 1)
    .select('id');
  revalidateTag(GLOBAL_SETTINGS_TAGS.platformSettings);
  if (error || !rows || rows.length === 0) {
    redirect('/admin/integrations?error=save_failed');
  }

  revalidatePath('/admin/integrations');
  redirect('/admin/integrations?saved=1');
}
