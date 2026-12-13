import { routes } from '@/lib/routes';
// Admin › Maintenance (was "Secrets & Rotation"; owner 13 Dec 2026: "one place for all maintenance") — the registry.
//
// The single source of truth for "every platform secret Setnayan holds", and since 13 Dec 2026 for every other thing
// that runs out or renews (group 'renewals': a membership, a certificate, the domain, a one-time clean-up): where
// its canonical value lives, how old it's allowed to get, how the owner gets a
// fresh one, and what breaks if it's wrong.
//
// This is the ALLOWLIST. Every server action on /admin/secrets resolves the
// posted `secret_id` through getSecretDef() before it touches anything, so a
// crafted form value can never select an arbitrary Vercel env var name or DB
// column — exactly the posture lib/integrations/registry.ts holds for the
// Integration console.
//
// NO SECRET VALUES LIVE HERE. Only public metadata: env var NAMES, provider
// URLs, plain-English instructions. That is deliberate — it's why this module
// carries no `import 'server-only'` (the libs that touch real secret material —
// vercel-env.ts, reencrypt.ts, encryption.ts — all do). Keeping it dependency-
// light also makes it importable by the Node test runner, which is how the
// registry-integrity test locks the invariants below.

export type SecretGroup =
  | 'supabase'
  | 'storage'
  | 'email'
  | 'ai'
  | 'social'
  | 'payments'
  | 'observability'
  | 'internal'
  | 'infra'
  /** Maintenance (owner, 13 Dec 2026): everything else that runs out or renews — a membership, a certificate, the
   *  domain, a one-time clean-up. Same row, same "Mark done" clock, same alarm. */
  | 'renewals';

/** Where the CANONICAL value lives — determines the store badge + the control. */
export type SecretStore = 'vercel' | 'db' | 'github' | 'local' | 'provider';

/**
 * How (if at all) the board lets the owner change it in-app.
 *   • 'vercel-api'        — paste here → written to the Vercel project env via
 *                           the REST API → needs a production redeploy to apply.
 *   • 'db-paste'          — stored encrypted in Setnayan's own database
 *                           (platform_integration_secrets, DB-first, live on the
 *                           next request — no redeploy). Pasted RIGHT HERE since
 *                           2026-07-25: the board's box posts to the SAME write
 *                           layer the Integration console uses
 *                           (lib/integrations/write.ts), so there is one
 *                           encrypt+upsert implementation, not two. The console
 *                           card stays the home of the non-secret CONFIG around
 *                           the key (redirect URIs, Page/IG ids, Verify button),
 *                           reachable from the row's "Advanced settings" link.
 *   • 'instructions-only' — the value lives somewhere we can't write (GitHub
 *                           Actions, a provider dashboard). Read the runbook,
 *                           do it there, then "Mark rotated" here.
 */
export type SecretEditable = 'vercel-api' | 'db-paste' | 'instructions-only';

export interface SecretDef {
  /** Stable slug — the primary key in platform_secret_rotations. Never renamed. */
  id: string;
  label: string;
  group: SecretGroup;
  store: SecretStore;
  /** Env var names involved. Also drives the Vercel `updatedAt` age lookup. */
  envVars: string[];
  editable: SecretEditable;
  /**
   * For db-paste: deep link into the Integration console card. The key itself is
   * pasted on this board; the link is for what the card still owns — non-secret
   * config (redirect URIs, Page/IG ids, the Maya endpoint) and provider test
   * buttons. Rendered as the row's "Advanced settings" link.
   */
  consoleHref?: string;
  /** null = "rotate only on compromise" (manual — no age alarm). */
  policyDays: number | null;
  /** Deep link to the provider page that mints a fresh value. */
  providerUrl: string;
  /** Numbered plain-English instructions. Never empty. */
  steps: string[];
  /** What breaks / what to verify after. */
  impact: string;
  /** Self-generated secrets: the one-liner that mints a value. */
  generateHint?: string;
  /** Multi-input vercel-api rows (e.g. the R2 key PAIR). */
  fields?: { envVar: string; label: string }[];
  /**
   * The full plain-words guide, `docs/maintenance/<guide>.md` (repo root). The page shows it under "How to do this";
   * `lib/maintenance-guide.test.ts` holds that the file exists and has the seven parts. Keep `steps` its short form.
   */
  guide?: string;
  /** A one-time job (policyDays null): the first day it can be done, `YYYY-MM-DD`. Amber from 14 days before until
   *  it is marked done. */
  oneTimeFrom?: string;
  /** Where the job runs by itself, for a "Run it in GitHub Actions" link (no server action: no GitHub token here). */
  runUrl?: string;
}

const VERCEL_ENV_SETTINGS =
  'https://vercel.com/icasa-offroad/setnayan-platform-web/settings/environment-variables';
const GITHUB_ACTIONS_SECRETS =
  'https://github.com/iscasasola/setnayan-platform/settings/secrets/actions';
const SUPABASE_API_KEYS =
  'https://supabase.com/dashboard/project/njrupjnvkjkitfctetvi/settings/api-keys';
const GOOGLE_CREDENTIALS = 'https://console.cloud.google.com/apis/credentials';
const OPENSSL_HINT = 'openssl rand -base64 32';
/** The monthly Apple client-secret job — "Run it in GitHub Actions" (there is no GitHub token on the server). */
export const APPLE_SECRET_WORKFLOW =
  'https://github.com/iscasasola/setnayan-platform/actions/workflows/apple-secret-renew.yml';

/** Steps every self-generated (internal) secret shares. */
const SELF_GENERATED_STEPS = [
  'Click "Generate" below — it mints a fresh 32-byte random value in your browser. (Or run `openssl rand -base64 32` yourself.)',
  'Click Save. The new value is written to the Vercel project env for Production + Preview.',
  'Click "Redeploy production" — the running app only picks up env changes on a new deployment.',
  'Nothing external holds this value, so there is nothing else to update.',
];

export const SECRET_REGISTRY: readonly SecretDef[] = [
  // ── supabase ──────────────────────────────────────────────────────────────
  {
    id: 'supabase_service_role',
    label: 'Supabase service-role key',
    group: 'supabase',
    store: 'vercel',
    envVars: ['SUPABASE_SERVICE_ROLE_KEY'],
    editable: 'vercel-api',
    policyDays: 90,
    providerUrl: SUPABASE_API_KEYS,
    steps: [
      'Open the Supabase API-keys page.',
      'Reveal/roll the `service_role` secret key (or generate a new secret API key).',
      'Paste it below and Save.',
      'Click "Redeploy production".',
      'Open /api/health/deep — it must stay ok:true.',
    ],
    impact:
      "This key is the server's master database credential. A wrong value breaks nearly every server feature — always verify /api/health/deep right after redeploy.",
  },
  {
    id: 'supabase_anon',
    label: 'Supabase anon (public) key',
    group: 'supabase',
    store: 'vercel',
    envVars: ['NEXT_PUBLIC_SUPABASE_ANON_KEY'],
    editable: 'vercel-api',
    policyDays: 365,
    providerUrl: SUPABASE_API_KEYS,
    steps: [
      'Open the same Supabase API-keys page and copy the `anon` / publishable key.',
      'This key is PUBLIC by design — it ships to every browser. It only changes when the JWT secret / key family is rolled, not on a routine schedule.',
      'Paste it below and Save, then click "Redeploy production".',
      'Also update `apps/web/.env.local` on the dev machine so local dev keeps working.',
    ],
    impact:
      'Browser clients use this to reach Supabase. Rotating the JWT secret logs every user out.',
  },
  {
    id: 'supabase_db_password',
    label: 'Supabase database password (migrations)',
    group: 'supabase',
    store: 'github',
    envVars: ['SUPABASE_DB_URL', 'SUPABASE_DB_PASSWORD'],
    editable: 'instructions-only',
    policyDays: 180,
    providerUrl:
      'https://supabase.com/dashboard/project/njrupjnvkjkitfctetvi/settings/database',
    steps: [
      'Reset the database password in the Supabase dashboard.',
      `Update the GitHub Actions secrets SUPABASE_DB_PASSWORD and SUPABASE_DB_URL (the URL embeds the password) at ${GITHUB_ACTIONS_SECRETS}.`,
      'Run the supabase-migrations workflow once to confirm it still connects.',
      'Come back here and click "Mark rotated".',
    ],
    impact:
      'Only the GitHub migrations workflow uses this. Until BOTH secrets are updated, migration deploys fail.',
  },
  {
    id: 'supabase_access_token',
    label: 'Supabase personal access token (CI)',
    group: 'supabase',
    store: 'github',
    envVars: ['SUPABASE_ACCESS_TOKEN'],
    editable: 'instructions-only',
    policyDays: 180,
    providerUrl: 'https://supabase.com/dashboard/account/tokens',
    guide: 'supabase-and-vercel-tokens',
    steps: [
      'Generate a new personal access token in the Supabase account settings.',
      `Update the SUPABASE_ACCESS_TOKEN GitHub Actions secret at ${GITHUB_ACTIONS_SECRETS}.`,
      'Run "Apple sign-in secret · renew" by hand in GitHub Actions — it uses this token, so a green run proves it.',
      'Revoke the OLD token in Supabase once the workflow has run green.',
      'Come back here and click "Mark rotated".',
    ],
    impact:
      'Used by the migrations workflow and the monthly Apple sign-in renewal to talk to the Supabase API. Expired: migrations stop deploying and the Apple secret stops renewing.',
  },

  // ── storage ───────────────────────────────────────────────────────────────
  {
    id: 'r2_keys',
    label: 'Cloudflare R2 access key pair',
    group: 'storage',
    store: 'vercel',
    envVars: ['R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY'],
    editable: 'vercel-api',
    fields: [
      { envVar: 'R2_ACCESS_KEY_ID', label: 'New Access Key ID' },
      { envVar: 'R2_SECRET_ACCESS_KEY', label: 'New Secret Access Key' },
    ],
    policyDays: 90,
    providerUrl: 'https://dash.cloudflare.com/?to=/:account/r2/api-tokens',
    steps: [
      'Create a NEW R2 API token (Object Read & Write on the 4 Setnayan buckets). Do not delete the old one yet.',
      'Paste the new Access Key ID and Secret Access Key below, Save, then Redeploy.',
      'Check /api/health/deep — it exercises R2.',
      'Only now, delete the OLD token in Cloudflare.',
    ],
    impact:
      'All media upload/download signing. Create-then-delete (not edit) so there is no gap where neither key works.',
  },
  {
    id: 'cloudflare_turn',
    label: 'Cloudflare TURN key (in-app calls)',
    group: 'storage',
    store: 'vercel',
    envVars: ['CLOUDFLARE_TURN_KEY_ID', 'CLOUDFLARE_TURN_API_TOKEN'],
    editable: 'vercel-api',
    fields: [
      { envVar: 'CLOUDFLARE_TURN_KEY_ID', label: 'New TURN key ID' },
      { envVar: 'CLOUDFLARE_TURN_API_TOKEN', label: 'New TURN API token' },
    ],
    policyDays: 180,
    providerUrl: 'https://dash.cloudflare.com/?to=/:account/calls',
    steps: [
      'Open Cloudflare → Calls and create a new TURN key.',
      'Paste the key ID and API token below, Save, then Redeploy.',
      'Delete the old TURN key in Cloudflare.',
    ],
    impact:
      'Video/voice call relay (feature currently env-dark). Safe to rotate anytime.',
  },

  // ── email ─────────────────────────────────────────────────────────────────
  {
    id: 'resend',
    label: 'Resend API key (all email)',
    group: 'email',
    store: 'db',
    envVars: ['RESEND_API_KEY'],
    editable: 'db-paste',
    consoleHref: routes.admin.integrations(),
    policyDays: 90,
    providerUrl: 'https://resend.com/api-keys',
    steps: [
      'Create a new key in Resend.',
      'Paste it in the box below and Save. It takes effect on the very next request — no redeploy.',
      'Open "Advanced settings" below and click Verify — that sends a real test email, which is the only way to know the key works.',
      'Delete the old key in Resend.',
      'Optional: also refresh the RESEND_API_KEY value in Vercel so the backup copy stays current.',
    ],
    impact:
      'Every transactional email. The DB value wins over the env var.',
  },

  // ── ai ────────────────────────────────────────────────────────────────────
  {
    id: 'openai',
    label: 'OpenAI key (moderation)',
    group: 'ai',
    store: 'db',
    envVars: ['OPENAI_API_KEY'],
    editable: 'db-paste',
    consoleHref: routes.admin.integrations(),
    policyDays: 90,
    providerUrl: 'https://platform.openai.com/api-keys',
    steps: [
      'Create a new secret key in the OpenAI dashboard.',
      'Paste it in the box below and Save — live on the next request, no redeploy.',
      'Delete the old key in OpenAI.',
    ],
    impact: 'Editorial NSFW screening only; fails open when unset.',
  },
  {
    id: 'recraft',
    label: 'Recraft API key (image gen)',
    group: 'ai',
    store: 'vercel',
    envVars: ['RECRAFT_API_KEY'],
    editable: 'vercel-api',
    policyDays: 180,
    providerUrl: 'https://www.recraft.ai/profile/api',
    steps: [
      'Generate a new API key on the Recraft profile page.',
      'Paste it below, Save, then Redeploy.',
      'Revoke the old key in Recraft.',
      'Also update the local copy in ~/.claude/settings.json on the dev machine.',
    ],
    impact:
      'Marketing image generation. Also update the local copy in ~/.claude/settings.json on the dev machine.',
  },

  // ── social ────────────────────────────────────────────────────────────────
  {
    id: 'meta_page_token',
    label: 'Meta Page access token (FB+IG auto-publish)',
    group: 'social',
    store: 'db',
    envVars: ['META_PAGE_ACCESS_TOKEN'],
    editable: 'db-paste',
    consoleHref: routes.admin.integrations(),
    policyDays: 60,
    providerUrl: 'https://business.facebook.com/settings/system-users',
    steps: [
      'Meta Business → System Users → generate a new token with pages_manage_posts + instagram_content_publish.',
      'Paste it in the box below and Save — live on the next request, no redeploy.',
      'Post one test item to confirm publishing still works before you revoke the old token.',
      'Changing the Facebook Page ID or Instagram account ID instead? Those two are not secrets and live under "Advanced settings" below.',
    ],
    impact: '⚠ LIVE auto-publish path — a wrong token stops posting.',
  },
  {
    id: 'ig_app_secret',
    label: 'Instagram app secret (vendor IG connect)',
    group: 'social',
    store: 'vercel',
    envVars: ['IG_APP_SECRET'],
    editable: 'vercel-api',
    policyDays: 180,
    providerUrl: 'https://developers.facebook.com/apps/',
    steps: [
      'Open the Meta app → Settings → Basic → App secret → Reset.',
      'Paste the new secret below, Save, then Redeploy.',
      'Ask one vendor to re-run the Instagram connect flow to confirm.',
    ],
    impact: 'Per-vendor IG portfolio connect flow.',
  },
  {
    id: 'youtube_oauth',
    label: 'YouTube OAuth client secret',
    group: 'social',
    store: 'db',
    envVars: ['YOUTUBE_OAUTH_CLIENT_SECRET'],
    editable: 'db-paste',
    consoleHref: routes.admin.integrations(),
    policyDays: 180,
    providerUrl: GOOGLE_CREDENTIALS,
    steps: [
      'Google Cloud console → Credentials → open the EXISTING YouTube OAuth client.',
      'Reset the client secret on that same client — do NOT create a new client (a new one changes the client ID too).',
      'Paste the new secret in the box below and Save — live on the next request, no redeploy.',
      'The client ID and redirect URI are not secrets; change those under "Advanced settings" below.',
    ],
    impact:
      'Live Watch YouTube pairing. Reset the secret on the SAME OAuth client — a new client would also change the client ID.',
  },
  {
    id: 'gdrive_oauth',
    label: 'Google Drive OAuth client secret',
    group: 'social',
    store: 'db',
    envVars: ['GOOGLE_DRIVE_OAUTH_CLIENT_SECRET'],
    editable: 'db-paste',
    consoleHref: routes.admin.integrations(),
    policyDays: 180,
    providerUrl: GOOGLE_CREDENTIALS,
    steps: [
      'Google Cloud console → Credentials → open the EXISTING Drive OAuth client.',
      'Reset the client secret on that same client (the client ID must stay).',
      'Paste the new secret in the box below and Save — live on the next request, no redeploy.',
      'The client ID and the two redirect URIs (Papic + Photo Delivery) are not secrets; change those under "Advanced settings" below.',
    ],
    impact: 'Papic Drive handover + Photo Delivery.',
  },
  {
    id: 'google_signin_oauth',
    label: 'Google sign-in OAuth client secret',
    group: 'social',
    store: 'vercel',
    envVars: ['GOOGLE_OAUTH_CLIENT_SECRET'],
    editable: 'vercel-api',
    policyDays: 180,
    providerUrl: GOOGLE_CREDENTIALS,
    steps: [
      'Google Cloud console → Credentials → open the EXISTING sign-in OAuth client and Reset its secret (the client ID must stay).',
      '⚠ The OPERATIVE copy lives in Supabase → Authentication → Providers → Google. Paste the new secret THERE first — that is what actually signs users in.',
      'Then paste it below and Save so the Vercel mirror stays in step, and Redeploy.',
      'Test "Continue with Google" on the live site before you close the tab.',
    ],
    impact:
      "'Continue with Google' login. Supabase Auth holds the operative copy (Authentication → Providers); the Vercel env var is a build-time mirror. Reset the secret on the SAME client (client ID must stay).",
  },
  {
    id: 'tiktok_oauth',
    label: 'TikTok client secret (Patiktok)',
    group: 'social',
    store: 'db',
    envVars: ['TIKTOK_CLIENT_SECRET'],
    editable: 'db-paste',
    consoleHref: routes.admin.integrations(),
    policyDays: 180,
    providerUrl: 'https://developers.tiktok.com/',
    steps: [
      'TikTok developer portal → your app → regenerate the client secret.',
      'Paste it in the box below and Save — live on the next request, no redeploy.',
      'The client key and redirect URI are not secrets; change those under "Advanced settings" below.',
    ],
    impact: 'Per-couple Patiktok OAuth connect flow.',
  },
  {
    id: 'tiktok_publish',
    label: 'TikTok auto-publish token',
    group: 'social',
    store: 'db',
    envVars: ['TIKTOK_ACCESS_TOKEN'],
    editable: 'db-paste',
    consoleHref: routes.admin.integrations(),
    policyDays: 180,
    providerUrl: 'https://developers.tiktok.com/',
    steps: [
      'Re-authorize the Setnayan TikTok account to mint a fresh user access token.',
      'Paste it in the box below and Save — live on the next request, no redeploy.',
    ],
    impact:
      'Setnayan-account auto-publish (dormant until the Content-Posting-API audit clears).',
  },

  // ── payments ──────────────────────────────────────────────────────────────
  {
    id: 'maya_keys',
    label: 'Maya checkout key pair',
    group: 'payments',
    store: 'db',
    envVars: ['MAYA_PUBLIC_API_KEY', 'MAYA_SECRET_API_KEY'],
    editable: 'db-paste',
    consoleHref: routes.admin.integrations(),
    policyDays: 180,
    providerUrl: 'https://developers.maya.ph/',
    steps: [
      'Maya developer portal → regenerate the public + secret API key pair.',
      'Paste BOTH in the boxes below and Save — live on the next request, no redeploy.',
      'The two keys are stored separately, so you can come back and replace just one: fill in the box you are changing and leave the other blank.',
      'The checkout endpoint is not a secret; change it under "Advanced settings" below.',
    ],
    impact: 'Dormant until Maya activation.',
  },
  {
    // 💳 Owner 2026-12-01 (DECISION_LOG 723109bc): a maker kept by card is saved through Maya Vault — its own key pair
    // (Maya Manager 1.0 issues it; Business Manager's Checkout keys cannot save a card).
    id: 'maya_vault_keys',
    label: 'Maya Vault key pair (saved cards)',
    group: 'payments',
    store: 'db',
    envVars: ['MAYA_VAULT_PUBLIC_KEY', 'MAYA_VAULT_SECRET_KEY'],
    editable: 'db-paste',
    consoleHref: routes.admin.integrations(),
    policyDays: 180,
    providerUrl: 'https://developers.maya.ph/docs/maya-vault',
    steps: [
      'Maya Manager 1.0 → regenerate the Vault public + secret key pair.',
      'Paste BOTH in the boxes below and Save — live on the next request, no redeploy.',
      'The two keys are stored separately: fill in the box you are changing and leave the other blank.',
    ],
    impact: 'Dormant until the Maya Vault switch is on.',
  },

  // ── observability ─────────────────────────────────────────────────────────
  {
    id: 'sentry_auth',
    label: 'Sentry auth token (build sourcemaps)',
    group: 'observability',
    store: 'vercel',
    envVars: ['SENTRY_AUTH_TOKEN'],
    editable: 'vercel-api',
    policyDays: 180,
    providerUrl: 'https://sentry.io/settings/account/api/auth-tokens/',
    steps: [
      'Create a new Sentry auth token with project:releases scope.',
      'Paste it below, Save, then Redeploy — the next build uploads sourcemaps with it.',
      'Revoke the old token in Sentry.',
    ],
    impact:
      'Only sourcemap upload during builds; the app keeps running either way.',
  },

  // ── internal (self-generated shared secrets) ──────────────────────────────
  {
    id: 'cron_secret',
    label: 'CRON_SECRET (manual job triggers)',
    group: 'internal',
    store: 'vercel',
    envVars: ['CRON_SECRET'],
    editable: 'vercel-api',
    policyDays: 90,
    providerUrl: VERCEL_ENV_SETTINGS,
    generateHint: OPENSSL_HINT,
    steps: [
      ...SELF_GENERATED_STEPS.slice(0, 3),
      'A DB-side twin exists: Supabase Vault secret `cron_secret` (Dashboard → Project Settings → Vault). No pg_cron job consumes it today (the 2307 job was retired 2026-07-25), but keep it in sync — any future DB-scheduled job that calls an app cron route reads it.',
    ],
    impact:
      'Manual curl triggers of the sweep routes + the re-encrypt endpoint on this page. Keep the Supabase Vault twin in sync (see steps).',
  },
  {
    id: 'oauth_refresh_cron_secret',
    label: 'OAUTH_REFRESH_CRON_SECRET',
    group: 'internal',
    store: 'vercel',
    envVars: ['OAUTH_REFRESH_CRON_SECRET'],
    editable: 'vercel-api',
    policyDays: 90,
    providerUrl: VERCEL_ENV_SETTINGS,
    generateHint: OPENSSL_HINT,
    steps: SELF_GENERATED_STEPS,
    impact: 'Guards the OAuth token-refresh cron route. Nothing external holds it.',
  },
  {
    id: 'internal_worker_secret',
    label: 'INTERNAL_WORKER_SECRET',
    group: 'internal',
    store: 'vercel',
    envVars: ['INTERNAL_WORKER_SECRET'],
    editable: 'vercel-api',
    policyDays: 90,
    providerUrl: VERCEL_ENV_SETTINGS,
    generateHint: OPENSSL_HINT,
    steps: [
      ...SELF_GENERATED_STEPS.slice(0, 3),
      'If a pg_cron job or an external scheduler was ever configured with the OLD value, update it there too — otherwise it starts getting 401s.',
    ],
    impact:
      'Patiktok worker stub + telemetry auto-resolve. If a pg_cron job is ever configured with this value, update it there too.',
  },
  {
    id: 'guest_claim_otp_secret',
    label: 'GUEST_CLAIM_OTP_SECRET',
    group: 'internal',
    store: 'vercel',
    envVars: ['GUEST_CLAIM_OTP_SECRET'],
    editable: 'vercel-api',
    policyDays: 90,
    providerUrl: VERCEL_ENV_SETTINGS,
    generateHint: OPENSSL_HINT,
    steps: SELF_GENERATED_STEPS,
    impact:
      'Rotating invalidates OTP codes currently in flight (minutes); guests just request a new code. Note: no runtime code path reads this today — it is declared in turbo.json and set in prod, so it stays inventoried here.',
  },
  {
    id: 'notify_webhook_secret',
    label: 'NOTIFY_WEBHOOK_SECRET (Supabase→app webhook)',
    group: 'internal',
    store: 'vercel',
    envVars: ['NOTIFY_WEBHOOK_SECRET'],
    editable: 'vercel-api',
    policyDays: null,
    providerUrl: VERCEL_ENV_SETTINGS,
    generateHint: OPENSSL_HINT,
    steps: [
      'Generate a fresh random value below.',
      'Save + Redeploy so the app knows the new value.',
      'Set the SAME value as the `x-webhook-secret` header on the Supabase Dashboard webhook config — both sides must match or /api/notify rejects every call.',
    ],
    impact:
      'Currently UNSET — the /api/notify path is fail-closed/dormant. To enable: set the same value here AND as the x-webhook-secret header in the Supabase Dashboard webhook config.',
  },
  {
    id: 'device_hash_salt',
    label: 'DEVICE_HASH_SALT',
    group: 'internal',
    store: 'vercel',
    envVars: ['DEVICE_HASH_SALT'],
    editable: 'vercel-api',
    policyDays: null,
    providerUrl: VERCEL_ENV_SETTINGS,
    generateHint: OPENSSL_HINT,
    steps: [
      'Only rotate this if you believe the salt leaked. There is no schedule.',
      'Generate a fresh value below, Save, Redeploy.',
      'Expect trial-abuse clustering to start from zero — old device fingerprints will never match new ones again.',
    ],
    impact:
      '⚠ Not a credential. Rotating resets device-fingerprint continuity (trial-abuse clustering starts over). Rotate only on compromise.',
  },
  {
    id: 'vapid_keys',
    label: 'Web-push VAPID key pair',
    group: 'internal',
    store: 'vercel',
    envVars: ['VAPID_PRIVATE_KEY', 'NEXT_PUBLIC_VAPID_PUBLIC_KEY'],
    editable: 'instructions-only',
    policyDays: null,
    providerUrl: VERCEL_ENV_SETTINGS,
    generateHint: 'npx web-push generate-vapid-keys',
    steps: [
      'Only rotate on compromise — see the impact note below before you do anything.',
      'Run `npx web-push generate-vapid-keys` to mint a matched public/private pair.',
      'Set BOTH VAPID_PRIVATE_KEY and NEXT_PUBLIC_VAPID_PUBLIC_KEY in Vercel — they must come from the SAME generated pair.',
      'Redeploy (the public key is inlined into the client bundle at build time).',
      'Come back here and click "Mark rotated".',
    ],
    impact:
      '⚠ Rotating invalidates EVERY existing push subscription — users must re-enable notifications. Rotate only on compromise.',
  },
  {
    id: 'encryption_key',
    label: 'ENCRYPTION_KEY (at-rest crypto for stored secrets)',
    group: 'internal',
    store: 'vercel',
    envVars: ['ENCRYPTION_KEY', 'ENCRYPTION_KEY_PREVIOUS'],
    editable: 'instructions-only',
    policyDays: null,
    providerUrl: VERCEL_ENV_SETTINGS,
    generateHint: OPENSSL_HINT,
    steps: [
      'Generate a NEW key: `openssl rand -base64 32`. Keep the CURRENT key in front of you — you need both.',
      'In Vercel, set ENCRYPTION_KEY_PREVIOUS = the CURRENT key, and ENCRYPTION_KEY = the NEW key. Two variables, one save.',
      'Redeploy production. The app now encrypts with the new key and still decrypts anything written under the old one.',
      'Click "Run re-encrypt sweep" on this page. Repeat until it reports failed = 0.',
      'Only then: delete ENCRYPTION_KEY_PREVIOUS in Vercel and redeploy again.',
    ],
    impact:
      'Encrypts the Integration-console secrets + stored OAuth tokens. NEVER rotate it without the dual-key procedure below — a naive swap silently kills email + stored OAuth.',
  },

  // ── infra ─────────────────────────────────────────────────────────────────
  {
    id: 'vercel_api_token',
    label: 'Vercel API token',
    group: 'infra',
    store: 'vercel',
    envVars: ['VERCEL_API_TOKEN'],
    editable: 'vercel-api',
    policyDays: 90,
    providerUrl: 'https://vercel.com/account/settings/tokens',
    guide: 'supabase-and-vercel-tokens',
    steps: [
      'Create the NEW token first — the old one stays valid meanwhile.',
      'Paste it below and Save. (The save itself still authenticates with the OLD token — that is fine and expected.)',
      'Click "Redeploy production".',
      `Update the VERCEL_API_TOKEN copy in GitHub Actions at ${GITHUB_ACTIONS_SECRETS} (the batched production deploy uses it).`,
      'Only now, delete the OLD token in Vercel.',
    ],
    impact:
      "Powers BYO custom domains, this page's own Vercel writes AND the batched production deploy (GitHub copy) — create-then-delete, never delete first.",
  },
  {
    id: 'signing_secrets',
    label: 'App-store signing (Apple + Android)',
    group: 'infra',
    store: 'github',
    envVars: [
      'APPLE_CERTIFICATE',
      'APPLE_PASSWORD',
      'APPLE_SIGNING_IDENTITY',
      'ANDROID_KEYSTORE_BASE64',
      'ANDROID_KEYSTORE_PASSWORD',
    ],
    editable: 'instructions-only',
    policyDays: null,
    providerUrl: GITHUB_ACTIONS_SECRETS,
    steps: [
      'Rotate ONLY if a signing identity is compromised — a new certificate changes the identity users already trust.',
      'Re-issue the certificate / keystore with Apple or Google.',
      'Update every affected GitHub Actions secret, then run the build-desktop / build-android workflow once.',
      'Come back here and click "Mark rotated".',
    ],
    impact:
      'Desktop/app signing identities. Rotate only if compromised — new certificates change the signing identity.',
  },
  {
    // 🍎 The guest's Apple Wallet pass (lib/wallet-pass-config.server.ts reads these,
    // by name, in one place). Set up by the owner 2026-10-13; the certificate
    // EXPIRES 2027-11-12 — renew before then or no new pass can be signed.
    id: 'apple_wallet_pass',
    label: 'Apple Wallet pass certificate (guest tickets)',
    group: 'infra',
    store: 'vercel',
    envVars: [
      'APPLE_PASS_TYPE_ID',
      'APPLE_TEAM_ID',
      'APPLE_PASS_CERT_B64',
      'APPLE_PASS_KEY_B64',
      'APPLE_PASS_KEY_PASSPHRASE',
      'APPLE_WWDR_CERT_B64',
    ],
    editable: 'instructions-only',
    policyDays: 365,
    providerUrl: 'https://developer.apple.com/account/resources/certificates/list',
    steps: [
      'The Pass Type ID certificate for pass.com.setnayan.ticket expires 2027-11-12 — renew a few weeks before.',
      'In Certificates, IDs & Profiles, create a new Pass Type ID Certificate for pass.com.setnayan.ticket from a fresh certificate request, and export it from Keychain as a .p12.',
      'Convert it to the three text values with the helper (controller folder: wallet-apple-to-clipboard.sh cert|key|wwdr) and paste each into its Vercel variable (Production).',
      'Redeploy production, then add a ticket to Wallet on an iPhone to confirm it signs.',
      'Come back here and click "Mark rotated".',
    ],
    impact:
      'Signs every guest Apple Wallet pass. Expired or wrong: "Add to Apple Wallet" stops showing (the page draws it only while a probe signature succeeds) — the PNG ticket and "Save my ticket" are unaffected.',
  },

  // ── renewals (Maintenance, owner 13 Dec 2026) ─────────────────────────────
  // Each carries a full guide in docs/maintenance/<guide>.md; `steps` is its short form.
  {
    // 🍎 Renewed by itself every month: .github/workflows/apple-secret-renew.yml writes this row after each run
    // (scripts/apple-secret-renew.mjs → recordRun). Lives 180 days; 150 leaves a month of runs to fix a failure.
    id: 'apple_client_secret',
    label: 'Sign in with Apple · client secret',
    group: 'renewals',
    store: 'github',
    envVars: ['APPLE_SIGNIN_PRIVATE_KEY'],
    editable: 'instructions-only',
    policyDays: 150,
    providerUrl: APPLE_SECRET_WORKFLOW,
    runUrl: APPLE_SECRET_WORKFLOW,
    guide: 'apple-client-secret',
    steps: [
      'Nothing to do while the monthly job is green: it makes a fresh secret, puts it in Supabase and records the run here.',
      'To renew now: "Run it in GitHub Actions" › Run workflow. Green = done; this row updates by itself.',
      'If the job keeps failing, make one by hand with scripts/apple-client-secret.mjs and paste it into Supabase › Authentication › Sign In / Providers › Apple › Secret Key (for OAuth), then "Mark done".',
      'Key lost or leaked: make a new Sign in with Apple key, then update APPLE_SIGNIN_PRIVATE_KEY, APPLE_KEY_ID and the Vercel copies (the guide has every step).',
    ],
    impact:
      'Web "Continue with Apple". Runs out 180 days after it was made; then web Apple sign-in fails (the iPhone app’s own Apple sheet keeps working).',
  },
  {
    id: 'apple_developer_membership',
    label: 'Apple Developer Program membership',
    group: 'renewals',
    store: 'provider',
    envVars: [],
    editable: 'instructions-only',
    policyDays: 365,
    providerUrl: 'https://developer.apple.com/account',
    guide: 'apple-developer-membership',
    steps: [
      'Apple Developer › Account › Membership details: check the expiry date and that auto-renew is on.',
      'Renew (or switch auto-renew on) before that date, with the card on the Apple account.',
      'Come back here and "Mark done".',
    ],
    impact:
      'Lapsed: the iPhone app leaves the App Store, no new build can be signed, and Sign in with Apple and Wallet passes stop.',
  },
  {
    id: 'ios_distribution_certificate',
    label: 'Apple signing certificates + iOS provisioning profile',
    group: 'renewals',
    store: 'provider',
    // The CI names, as `.github/workflows/build-desktop.yml` reads them (the Mac app's Developer ID signing). The iOS
    // distribution certificate and profile have no CI secret: the iOS app is built and signed in Xcode.
    envVars: ['APPLE_CERTIFICATE', 'APPLE_CERTIFICATE_PASSWORD', 'APPLE_SIGNING_IDENTITY'],
    editable: 'instructions-only',
    policyDays: 365,
    providerUrl: 'https://developer.apple.com/account/resources/certificates/list',
    guide: 'ios-distribution-certificate',
    steps: [
      'Apple Developer › Certificates, Identifiers & Profiles › Certificates: note the expiry of the Apple Distribution and Developer ID Application certificates.',
      'Before one runs out, create its replacement and download the new provisioning profile (Profiles).',
      'For the Mac app, put the new .p12 into the GitHub secrets APPLE_CERTIFICATE / APPLE_CERTIFICATE_PASSWORD and run build-desktop once.',
      'Come back here and "Mark done".',
    ],
    impact:
      'Expired: no new iPhone or Mac build can be signed or uploaded. Apps already installed keep working.',
  },
  {
    id: 'domain_setnayan_com',
    label: 'setnayan.com domain registration',
    group: 'renewals',
    store: 'provider',
    envVars: [],
    editable: 'instructions-only',
    policyDays: 365,
    providerUrl: 'https://dcc.godaddy.com/control/portfolio',
    guide: 'domain',
    steps: [
      'GoDaddy › My Products › Domains › setnayan.com: check the expiry date and that auto-renew is on.',
      'Renew for at least a year (auto-renew on, a working card on file).',
      'Come back here and "Mark done".',
    ],
    impact:
      'Lapsed: setnayan.com, every Event Hub link and every email from Setnayan stop working. GoDaddy also holds the DNS.',
  },
  {
    id: 'vercel_secrets_cleanup_2026_12',
    label: 'Vercel secrets clean-up (after 18 Dec 2026)',
    group: 'renewals',
    store: 'vercel',
    envVars: [],
    editable: 'instructions-only',
    policyDays: null,
    oneTimeFrom: '2026-12-18',
    providerUrl: VERCEL_ENV_SETTINGS,
    guide: 'vercel-cleanup-2026-12',
    steps: [
      'Delete the Preview variables scoped to the preview/final-check branch.',
      'Re-save each Production secret with "Sensitive" switched on.',
      'Delete the stray wt-7273 project if it has no setnayan.com domain.',
      'Come back here and "Mark done". This is a one-time job.',
    ],
    impact: 'Housekeeping: fewer copies of each secret, and none readable back from the Vercel dashboard.',
  },
];

/** Lookup by id; undefined for an unknown id (every action rejects those). */
export function getSecretDef(id: string): SecretDef | undefined {
  return SECRET_REGISTRY.find((s) => s.id === id);
}

/**
 * The input fields a vercel-api row edits. Defaults to a single field bound to
 * the first env var — `fields` is only needed for pairs (R2, TURN).
 */
export function secretFields(def: SecretDef): { envVar: string; label: string }[] {
  if (def.fields && def.fields.length > 0) return def.fields;
  const primary = def.envVars[0];
  // No env var to bind to → no input. The registry test asserts every
  // vercel-api row declares at least one, so this is unreachable in practice.
  if (!primary) return [];
  return [{ envVar: primary, label: 'New value' }];
}

/** Human label for the store badge. */
export const STORE_LABEL: Record<SecretStore, string> = {
  vercel: 'Vercel env',
  db: 'In-app DB',
  github: 'GitHub Actions',
  local: 'Dev machine',
  provider: 'At the provider',
};

/** Display order + human headings for the grouped sections on the board. */
export const GROUP_ORDER: readonly SecretGroup[] = [
  'supabase',
  'storage',
  'email',
  'ai',
  'social',
  'payments',
  'observability',
  'internal',
  'infra',
  'renewals',
];

export const GROUP_LABEL: Record<SecretGroup, string> = {
  supabase: 'Database — Supabase',
  storage: 'Storage & media — Cloudflare',
  email: 'Email',
  ai: 'AI services',
  social: 'Social & Google',
  payments: 'Payments',
  observability: 'Monitoring',
  internal: 'Setnayan-internal secrets',
  infra: 'Infrastructure & release',
  renewals: 'Renewals',
};

/**
 * Integration-console secret column → registry id. Lets the existing
 * /admin/integrations save actions stamp a rotation row without duplicating the
 * registry. Columns mirror lib/integrations/registry.ts exactly.
 */
export const CONSOLE_COLUMN_TO_SECRET_ID: Readonly<Record<string, string>> = {
  resend_api_key_enc: 'resend',
  openai_api_key_enc: 'openai',
  meta_page_access_token_enc: 'meta_page_token',
  youtube_oauth_client_secret_enc: 'youtube_oauth',
  google_drive_oauth_client_secret_enc: 'gdrive_oauth',
  tiktok_client_secret_enc: 'tiktok_oauth',
  tiktok_access_token_enc: 'tiktok_publish',
  maya_public_api_key_enc: 'maya_keys',
  maya_secret_api_key_enc: 'maya_keys',
  maya_vault_public_key_enc: 'maya_vault_keys',
  maya_vault_secret_key_enc: 'maya_vault_keys',
};

/**
 * The console secret column(s) backing a registry id — the inverse of the map
 * above. Lets the board say "currently set" / "not configured yet" for db-paste
 * rows from the console's boolean presence map, WITHOUT ever reading a value.
 */
export function consoleColumnsForSecret(id: string): string[] {
  return Object.entries(CONSOLE_COLUMN_TO_SECRET_ID)
    .filter(([, secretId]) => secretId === id)
    .map(([column]) => column);
}

/**
 * Field label for each stored-secret column — what the owner sees above the
 * paste box on a db-paste row. Public metadata only: a column NAME and a human
 * label, never a value.
 */
export const CONSOLE_COLUMN_LABEL: Readonly<Record<string, string>> = {
  resend_api_key_enc: 'New Resend API key',
  openai_api_key_enc: 'New OpenAI secret key',
  meta_page_access_token_enc: 'New Page access token',
  youtube_oauth_client_secret_enc: 'New OAuth client secret',
  google_drive_oauth_client_secret_enc: 'New OAuth client secret',
  tiktok_client_secret_enc: 'New client secret',
  tiktok_access_token_enc: 'New account access token',
  maya_public_api_key_enc: 'New public API key',
  maya_secret_api_key_enc: 'New secret API key',
  maya_vault_public_key_enc: 'New Vault public key',
  maya_vault_secret_key_enc: 'New Vault secret key',
};

/**
 * The input fields a db-paste row edits — the DB counterpart to secretFields().
 *
 * The columns come from the registry map above, never from the form: the row
 * renders `value__<column>` inputs and updateDbSecret reads back only the
 * columns this function returns, so a crafted field name can't reach a column
 * Setnayan doesn't own. Multi-key rows (Maya's public + secret pair) get one box
 * each, in map order.
 */
export function dbPasteFields(def: SecretDef): { column: string; label: string }[] {
  return consoleColumnsForSecret(def.id).map((column) => ({
    column,
    label: CONSOLE_COLUMN_LABEL[column] ?? 'New value',
  }));
}
