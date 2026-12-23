import type { SupabaseClient } from '@supabase/supabase-js';
import { openChannels } from '@/lib/payment-channels';
import { logQueryError } from '@/lib/supabase/error-detect';
import { GLOBAL_SETTINGS_TAGS, rememberedGlobalRead } from '@/lib/global-settings-cache';

export type PlatformSettingsRow = {
  id: 1;
  business_name: string;
  business_tin: string | null;
  business_address: string | null;
  business_email: string | null;
  bdo_account_name: string | null;
  bdo_account_number: string | null;
  bdo_qr_url: string | null;
  gcash_account_name: string | null;
  gcash_number: string | null;
  gcash_qr_url: string | null;
  /**
   * Decoded QR Ph payloads of the two uploaded merchant QRs (migration
   * 20271027100000). Checkout re-mints these per order so the code carries the
   * exact amount — see lib/emv-qr.ts. NULL means "not decodable"; every reader
   * falls back to the static *_qr_url image, which is what shipped before.
   */
  bdo_qr_payload: string | null;
  gcash_qr_payload: string | null;
  /**
   * Manual-rail kill switches + monthly receiving caps (migration
   * 20271028100000). Setnayan receives on PERSONAL accounts, and a personal
   * GCash wallet FAILS incoming transfers past its monthly limit rather than
   * queuing them — so the owner must be able to close a rail the moment its
   * account is at cap. Read through lib/payment-channels.ts, never directly.
   */
  gcash_enabled: boolean;
  bdo_enabled: boolean;
  gcash_monthly_cap_php: number | null;
  bdo_monthly_cap_php: number | null;
  /**
   * Owner-entered REMAINING headroom + when it was read (migration
   * 20271028200000). Lets the meter account for personal transfers we cannot
   * see. The timestamp also drives the monthly reset — an override from a
   * previous calendar month is ignored. See channelHeadroom().
   */
  gcash_available_php: number | null;
  gcash_available_as_of: string | null;
  bdo_available_php: number | null;
  bdo_available_as_of: string | null;
  /**
   * Setnayan's receiving accounts as an ordered LIST (owner 2026-10-01: "add a
   * mari bank or uno bank"). Raw jsonb — read it ONLY through
   * lib/payment-channels.ts (`receivingAccounts`, `openChannels`, …), which
   * falls back to the fixed BDO/GCash columns above when it is empty.
   * Fetched by its own tolerant probe; `[]` when unread.
   */
  receiving_accounts: unknown;
  default_vat_rate_pct: number;
  /** r2:// ref to the owner-uploaded onboarding background music (owner 2026-06-08). */
  onboarding_bg_music_r2_key: string | null;
  onboarding_bg_music_r2_keys: string[];
  /** Master toggle — onboarding music plays only when TRUE AND a track is set. */
  onboarding_bg_music_enabled: boolean;
  /** Ops digest email toggle — OFF by default. See lib/admin/digest-flush.ts. */
  admin_digest_enabled: boolean;
  /** Admin default brand icon (owner 2026-06-10) — public asset URLs + version. */
  brand_icon_master_url: string | null;
  brand_favicon_ico_url: string | null;
  brand_apple_touch_url: string | null;
  brand_icon_png_512_url: string | null;
  brand_icon_svg_url: string | null;
  brand_icon_version: number;
  /**
   * Max Hamming distance (0..64) at which two vendor-image pHashes count as a
   * repost match in the reverse-image repost-watch (migration 20270330665855).
   * Admin-managed via the "Repost-watch match sensitivity" field on
   * /admin/settings (saveBusinessIdentity in app/admin/settings/actions.ts);
   * default 10.
   */
  repost_watch_hamming_threshold: number;
  /**
   * Owner master switch for the PUBLIC homepage Spotlight strip (migration
   * 20270417213000). FALSE by default — featuring vendors publicly needs owner
   * sign-off, so the strip renders nothing until the owner flips this on AND an
   * admin has flagged award rows is_homepage_featured.
   */
  spotlight_homepage_enabled: boolean;
  /**
   * Owner master switch for the couple REFERRAL program (migration
   * 20270419213000). FALSE by default — the "Refer a couple" surface and the
   * signup/qualify engine stay inert until an admin flips this on. Separate
   * from referral_reward_php (the reward amount): a program can be on with a
   * ₱0 reward, but with the program OFF nothing is recorded or shown.
   */
  referral_program_enabled: boolean;
  updated_at: string;
};

const SELECT =
  'id,business_name,business_tin,business_address,business_email,bdo_account_name,bdo_account_number,bdo_qr_url,gcash_account_name,gcash_number,gcash_qr_url,default_vat_rate_pct,onboarding_bg_music_r2_key,onboarding_bg_music_r2_keys,onboarding_bg_music_enabled,admin_digest_enabled,brand_icon_master_url,brand_favicon_ico_url,brand_apple_touch_url,brand_icon_png_512_url,brand_icon_svg_url,brand_icon_version,repost_watch_hamming_threshold,spotlight_homepage_enabled,referral_program_enabled,updated_at';

const FALLBACK: PlatformSettingsRow = {
  id: 1,
  business_name: 'Setnayan',
  business_tin: null,
  business_address: null,
  business_email: null,
  bdo_account_name: null,
  bdo_account_number: null,
  bdo_qr_url: null,
  gcash_account_name: null,
  gcash_number: null,
  gcash_qr_url: null,
  bdo_qr_payload: null,
  gcash_qr_payload: null,
  // FALLBACK means "we could not read settings" — default both rails OPEN so a
  // transient read failure never silently closes checkout.
  gcash_enabled: true,
  bdo_enabled: true,
  gcash_monthly_cap_php: null,
  bdo_monthly_cap_php: null,
  gcash_available_php: null,
  gcash_available_as_of: null,
  bdo_available_php: null,
  bdo_available_as_of: null,
  receiving_accounts: [],
  // 0, never 12 — an unreachable settings row must not invent a tax. See getEffectiveVatRatePct.
  default_vat_rate_pct: 0,
  onboarding_bg_music_r2_key: null,
  onboarding_bg_music_r2_keys: [],
  onboarding_bg_music_enabled: true,
  admin_digest_enabled: false,
  brand_icon_master_url: null,
  brand_favicon_ico_url: null,
  brand_apple_touch_url: null,
  brand_icon_png_512_url: null,
  brand_icon_svg_url: null,
  brand_icon_version: 0,
  repost_watch_hamming_threshold: 10,
  spotlight_homepage_enabled: false,
  referral_program_enabled: false,
  updated_at: new Date(0).toISOString(),
};

/**
 * Columns fetched as a SEPARATE, tolerant probe rather than inside SELECT.
 *
 * The QR payload columns (migration 20271027100000) arrived after the code
 * that reads them, and PR #3964 put them straight into SELECT — which is the
 * trap of putting a newer column straight into SELECT: on a
 * pre-migration database the whole fetch fails 42703, `error` is truthy, and
 * fetchPlatformSettings returns FALLBACK. That would blank the BUSINESS NAME,
 * VAT rate, brand icons AND the BDO/GCash account details across receipts and
 * checkout — a total payment-details outage caused by an optional nicety.
 *
 * Prod happened to migrate before anyone hit it, but the ordering is not
 * guaranteed: a rollback, a preview environment pointed at an older database,
 * or a cancelled migration job (which is exactly what happened on the #3964
 * deploy) reproduces it. So these live in their own probe that degrades to
 * nulls, and null already means "serve the static QR" everywhere downstream.
 *
 * The channel kill switches + caps (migration 20271028100000) ride the SAME
 * probe for the same reason. Their failure default is deliberately ENABLED:
 * a transient read error must never silently close checkout.
 */
const SOFT_SELECT =
  'bdo_qr_payload,gcash_qr_payload,gcash_enabled,bdo_enabled,gcash_monthly_cap_php,bdo_monthly_cap_php,gcash_available_php,gcash_available_as_of,bdo_available_php,bdo_available_as_of';

type SoftColumns = Pick<
  PlatformSettingsRow,
  | 'bdo_qr_payload'
  | 'gcash_qr_payload'
  | 'gcash_enabled'
  | 'bdo_enabled'
  | 'gcash_monthly_cap_php'
  | 'bdo_monthly_cap_php'
  | 'gcash_available_php'
  | 'gcash_available_as_of'
  | 'bdo_available_php'
  | 'bdo_available_as_of'
>;

const SOFT_DEFAULTS: SoftColumns = {
  bdo_qr_payload: null,
  gcash_qr_payload: null,
  gcash_enabled: true,
  bdo_enabled: true,
  gcash_monthly_cap_php: null,
  bdo_monthly_cap_php: null,
  gcash_available_php: null,
  gcash_available_as_of: null,
  bdo_available_php: null,
  bdo_available_as_of: null,
};

/**
 * The settings row, as every receipt, checkout and studio page reads it.
 *
 * 🧊 REMEMBERED ACROSS REQUESTS (2026-10-20, fewer-reads) — `lib/global-settings-cache.ts`,
 * under `GLOBAL_SETTINGS_TAGS.platformSettings`. The row is one singleton, the same for every
 * signed-in reader (policy `platform_settings_read_authenticated` is `USING (true)`), and it was
 * read three requests at a time on every dynamic render that showed a price or a rail. Every
 * app file that writes the table clears the tag in the same action
 * (`lib/global-settings-cache.test.ts` §4), so an admin flipping a rail OFF at its monthly cap
 * is seen on the very next page; an edit made outside the app is seen within
 * `GLOBAL_SETTINGS_SECONDS`.
 *
 * ⛔ A REFUSED OR DEGRADED READ IS NEVER REMEMBERED. The core read refused (→ FALLBACK), the soft
 * probe refused (→ static QR, rails OPEN) or the accounts list refused (→ the two fixed rails):
 * each of those answers is handed to THIS page only, exactly as before, and the next page asks
 * again. Only a read where all three probes answered is kept.
 *
 * 🔒 Every caller sits behind a sign-in (mapped when `anon` lost the table, migration
 * 20271014400000 — "every session-client read sits behind an auth gate"), and the editing
 * surfaces never come here: they read `fetchPlatformSettingsMeasured`, which is never
 * remembered, so a form is always seeded from the row as it is now.
 */
export async function fetchPlatformSettings(
  supabase: SupabaseClient,
): Promise<PlatformSettingsRow> {
  try {
    return await rememberedGlobalRead('platform_settings-row-v1', GLOBAL_SETTINGS_TAGS.platformSettings, async () => {
      const measured = await readPlatformSettings(supabase);
      if (measured.readFailed || measured.accountsReadFailed || measured.softReadFailed) {
        throw new DegradedSettingsRead(measured.settings);
      }
      return measured.settings;
    });
  } catch (error) {
    if (error instanceof DegradedSettingsRead) return error.settings;
    throw error;
  }
}

/** A read that answered only in part — handed to this page, never remembered. */
class DegradedSettingsRead extends Error {
  constructor(readonly settings: PlatformSettingsRow) {
    super('platform_settings answered only in part');
    this.name = 'DegradedSettingsRead';
  }
}

/**
 * fetchPlatformSettings, plus WHETHER THE READ HAPPENED.
 *
 * FALLBACK is the right answer for a receipt or a checkout page — degrade, do
 * not crash. It is the WRONG answer for an admin FORM seeded from it: a refused
 * read fills the BDO / GCash / business-identity inputs with blanks, and one
 * press of Save writes those blanks over the real account details that every
 * order page reads. So the editing surfaces call this instead and, when
 * `readFailed`, say so and disable Save (reads-are-honest, 2026-09-30).
 *
 * `readFailed` is true ONLY for a refused read. A missing row is not a failure:
 * there is nothing real to overwrite, so saving is how the row gets made.
 *
 * `accountsReadFailed` is the same question asked of the receiving-accounts
 * LIST alone. When it is true the list editor must not offer a single write:
 * every list action reads, edits and writes the WHOLE array, so a write made
 * from an unread list would replace the real accounts with the fallback two.
 */
export async function fetchPlatformSettingsMeasured(
  supabase: SupabaseClient,
): Promise<{ settings: PlatformSettingsRow; readFailed: boolean; accountsReadFailed: boolean }> {
  const { settings, readFailed, accountsReadFailed } = await readPlatformSettings(supabase);
  return { settings, readFailed, accountsReadFailed };
}

/** The three probes, live, with what each one answered. Never remembered itself. */
async function readPlatformSettings(
  supabase: SupabaseClient,
): Promise<{ settings: PlatformSettingsRow; readFailed: boolean; accountsReadFailed: boolean; softReadFailed: boolean }> {
  const { data, error } = await supabase
    .from('platform_settings')
    .select(SELECT)
    .eq('id', 1)
    .maybeSingle();
  if (error) {
    logQueryError('platform-settings: fetchPlatformSettings', error);
    return { settings: FALLBACK, readFailed: true, accountsReadFailed: true, softReadFailed: true };
  }
  if (!data) return { settings: FALLBACK, readFailed: false, accountsReadFailed: false, softReadFailed: false };

  // Soft probe — a failure here costs the amount-in-QR nicety and leaves both
  // rails OPEN. Never let it take the core payment details down with it, and
  // never let it close checkout.
  let soft: SoftColumns = { ...SOFT_DEFAULTS };
  let softReadFailed = false;
  try {
    const { data: softRow, error: softError } = await supabase
      .from('platform_settings')
      .select(SOFT_SELECT)
      .eq('id', 1)
      .maybeSingle();
    if (!softError && softRow) {
      const row = softRow as Partial<SoftColumns>;
      soft = {
        bdo_qr_payload: row.bdo_qr_payload ?? null,
        gcash_qr_payload: row.gcash_qr_payload ?? null,
        // `?? true` not `!== false`: a NULL/absent column means the migration
        // has not landed, which must read as OPEN.
        gcash_enabled: row.gcash_enabled ?? true,
        bdo_enabled: row.bdo_enabled ?? true,
        gcash_monthly_cap_php: row.gcash_monthly_cap_php ?? null,
        bdo_monthly_cap_php: row.bdo_monthly_cap_php ?? null,
        gcash_available_php: row.gcash_available_php ?? null,
        gcash_available_as_of: row.gcash_available_as_of ?? null,
        bdo_available_php: row.bdo_available_php ?? null,
        bdo_available_as_of: row.bdo_available_as_of ?? null,
      };
    } else if (softError) {
      softReadFailed = true;
    }
  } catch {
    /* keep the defaults — static QR, both rails open */
    softReadFailed = true;
  }

  // The receiving-accounts LIST, in a probe of its own for the same reason the
  // soft columns have one: on a database the migration has not reached, a
  // missing column must cost the list — and fall back to the two fixed rails
  // (lib/payment-channels.ts · receivingAccounts) — never the kill switches or
  // the business identity above it.
  let storedAccountList: unknown = [];
  let accountsReadFailed = false;
  try {
    const { data: listRow, error: listError } = await supabase
      .from('platform_settings')
      .select('receiving_accounts')
      .eq('id', 1)
      .maybeSingle();
    if (listError) {
      logQueryError('platform-settings: receiving_accounts', listError, {}, 'graceful_degrade');
      accountsReadFailed = true;
    } else {
      storedAccountList = (listRow as { receiving_accounts?: unknown } | null)?.receiving_accounts ?? [];
    }
  } catch {
    accountsReadFailed = true;
  }

  return {
    settings: {
      ...(data as object),
      ...soft,
      receiving_accounts: storedAccountList,
    } as PlatformSettingsRow,
    readFailed: false,
    accountsReadFailed,
    softReadFailed,
  };
}

/**
 * Is there a rail a person can actually pay through?
 *
 * 🔴 THIS USED TO ANSWER A DIFFERENT QUESTION — "are any account details
 * filled in?" — and three payment pages asked it before printing the owner's
 * GCash number and BDO account. None of them consulted `gcash_enabled` /
 * `bdo_enabled`, so switching a rail OFF at its monthly receiving cap stopped
 * checkout offering it and did not stop these pages handing out the number.
 *
 * 🔑 That is the exact hazard the kill switch was built for (owner 2026-08-01,
 * verbatim: *"i need a button to turn off the gcash once my gcash hits the
 * limit for that month"*). Past a personal GCash wallet's monthly receiving
 * limit, incoming transfers **fail at the bank rather than queue** — so the
 * person pays, nothing arrives, and the first signal is them saying so.
 *
 * Now it delegates to `openChannels`, the one rule checkout already runs.
 * Configured-but-switched-off reads as CLOSED; the fail-open contract is
 * inherited unchanged (a null/undefined flag still reads as enabled, so a
 * transient read never takes payments down).
 */
export function hasMerchantPaymentInfo(s: PlatformSettingsRow): boolean {
  return openChannels(s).length > 0;
}

/**
 * Resolve the onboarding background-music stream URL, or null when none is set
 * / disabled (owner 2026-06-08). Self-contained server fetch (mirrors
 * lib/v2-catalog's admin-client + try/catch pattern) so the onboarding page can
 * `await` it directly: reads platform_settings via the admin client (the
 * onboarding flow is anonymous, so we don't depend on a logged-in session or
 * anon RLS), then presigns the r2:// ref. Returns null on ANY error (missing
 * service-role env in CI, no track, disabled) — the player simply never mounts.
 */
export async function fetchOnboardingBgMusicUrl(): Promise<string | null> {
  try {
    const { createAdminClient } = await import('./supabase/admin');
    const { displayUrlForStoredAsset } = await import('./uploads');
    const admin = createAdminClient();
    const s = await fetchPlatformSettings(admin);
    const key = s.onboarding_bg_music_r2_key;
    if (!s.onboarding_bg_music_enabled || !key || !key.startsWith('r2://')) return null;
    return await displayUrlForStoredAsset(key);
  } catch {
    return null;
  }
}

/**
 * The onboarding background PLAYLIST, in author order.
 *
 * Same contract as `fetchOnboardingBgMusicUrl` above — admin client (the
 * onboarding flow is anonymous), presigned refs, and it swallows every error so
 * the player simply never mounts rather than breaking sign-up.
 *
 * ⚠ FALLS BACK TO THE SINGULAR COLUMN, deliberately. `onboarding_bg_music_r2_keys`
 * arrived via the 2026-10-11 schema-drift reconcile and sat EMPTY with no writer
 * and no reader — prod today still has the real track in
 * `onboarding_bg_music_r2_key` and `[]` in the array. Reading the array alone
 * would silence the music that is playing right now. The fallback is what makes
 * this deployable before anyone re-saves in the admin.
 *
 * One `onboarding_bg_music_enabled` gate governs both, as before.
 */
export async function fetchOnboardingBgMusicUrls(): Promise<string[]> {
  try {
    const { createAdminClient } = await import('./supabase/admin');
    const { displayUrlForStoredAsset } = await import('./uploads');
    const admin = createAdminClient();
    const s = await fetchPlatformSettings(admin);
    if (!s.onboarding_bg_music_enabled) return [];

    const many = (s.onboarding_bg_music_r2_keys ?? []).filter(
      (k): k is string => typeof k === 'string' && k.startsWith('r2://'),
    );
    const refs = many.length > 0
      ? many
      : s.onboarding_bg_music_r2_key?.startsWith('r2://')
        ? [s.onboarding_bg_music_r2_key]
        : [];
    if (refs.length === 0) return [];

    const urls = await Promise.all(refs.map((r) => displayUrlForStoredAsset(r)));
    // A ref that fails to presign is dropped, not rendered as an empty <audio>.
    return urls.filter((u): u is string => typeof u === 'string' && u.length > 0);
  } catch {
    return [];
  }
}

/**
 * Whether the couple referral program is active (owner master toggle). Reads
 * platform_settings via the admin client so the signup + qualify engine (which
 * run in anonymous / service-role contexts) can gate on it. Returns FALSE on
 * any error or when unset — the program stays inert unless an admin turns it on.
 */
export async function isReferralProgramEnabled(): Promise<boolean> {
  try {
    const { createAdminClient } = await import('./supabase/admin');
    const admin = createAdminClient();
    const s = await fetchPlatformSettings(admin);
    return s.referral_program_enabled === true;
  } catch {
    return false;
  }
}

/**
 * The VAT rate Setnayan actually charges, from `platform_settings.default_vat_rate_pct`.
 *
 * ⚠️ This exists because that setting was WRITE-ONLY. The admin settings page has always let the
 * owner set it — and it is set to **0**, correctly, since Setnayan is non-VAT registered (sole
 * prop under ICASA ENTERPRISE, 8% flat; VAT only at the ₱3M combined-gross tripwire). But no
 * pricing code ever read it: `orders.ts` and the checkout imported a hardcoded `12` instead. Every
 * customer SKU was grossed by 12% — a ₱2,500 SKU billed at ₱2,800 — presenting as VAT a tax
 * Setnayan is not registered to collect.
 *
 * FALLS BACK TO 0, never to 12. If the settings row is unreadable, charging nothing extra is both
 * the legally safe answer for a non-VAT taxpayer and the honest one: an unreachable database must
 * never invent a tax on a customer's invoice. When the ₱3M threshold is crossed, the fix is to set
 * the field — not to change code.
 */
export async function getEffectiveVatRatePct(supabase: SupabaseClient): Promise<number> {
  try {
    const settings = await fetchPlatformSettings(supabase);
    const rate = Number(settings?.default_vat_rate_pct);
    return Number.isFinite(rate) && rate >= 0 ? rate : 0;
  } catch {
    return 0;
  }
}

// ---------------------------------------------------------------------------
// 🚗 Drive speed (migration 20271308471868, event chapters slice 5, owner 2026-11-04 "Admin-set speed").
// The average speed that turns km between two same-day events' venues into a crew's drive (`lib/crew-elsewhere.ts`).
// NULL = not set: no drive is estimated, only overlapping times are flagged — there is NO default in code (rule 9).
// A separate soft probe for the same reason as the VALIDATE pair above. `read: false` = it could not be read, which
// is NOT "not set": the admin field is then shown locked, so a save can never clear a value it never saw.
// ---------------------------------------------------------------------------

export type DriveSpeed = { read: true; kmh: number | null } | { read: false };

export async function fetchDriveSpeed(supabase: SupabaseClient): Promise<DriveSpeed> {
  try {
    const { data, error } = await supabase.from('platform_settings').select('drive_speed_kmh').eq('id', 1).maybeSingle();
    if (error) {
      logQueryError('platform-settings: fetchDriveSpeed', error);
      return { read: false };
    }
    const raw = (data as { drive_speed_kmh?: number | string | null } | null)?.drive_speed_kmh ?? null;
    const kmh = raw === null ? null : Number(raw);
    return { read: true, kmh: kmh !== null && Number.isFinite(kmh) && kmh > 0 ? kmh : null };
  } catch (e) {
    logQueryError('platform-settings: fetchDriveSpeed (threw)', e);
    return { read: false };
  }
}

// ---------------------------------------------------------------------------
// 🌱 TODAY v2's GROW LINES (migration 20271350875090, owner 2026-11-18 pick 1) — "few inquiries in 28 days" and "few
// bookings this month". NULL = not set = that grow stage is OFF on every supplier's Today: no default in code (rule 9).
// `read: false` = it could not be read, which is NOT "not set": the admin fields are then locked, as drive speed is.
// ---------------------------------------------------------------------------

// ⚙ Today v3 part 5 (migration 20271355746081): the same row also holds Today's three other owner numbers — the days of
// silence before a shared photo counts as accepted, and the two "Soon" windows. Same rule: NULL = not set = off.
export type GrowLines =
  | {
      read: true;
      fewInquiries: number | null;
      fewBookings: number | null;
      silenceDays: number | null;
      soonAskHours: number | null;
      soonEventDays: number | null;
      /** 👤 Supplier roles d–h (e): own past clients a card needs before its split is cut from them. NULL = not set. */
      splitOwnEnough?: number | null;
      /**
       * 🛡 Fake proof fixes (C), owner 2026-11-23 (b89e2420): distinct guests who must RSVP or capture Papic before a
       * review from an event the couple did NOT find on Setnayan counts. NULL = not set — that route never counts.
       */
      proofRealGuestsMin?: number | null;
      /**
       * 🤝 Owner 21 Nov 2026 ("TRUSTED SHOPS RANK HIGHER IN SEARCH" (5)): each search step needs this many times the
       * trusted shops of the step below (2 = steps at 1 · 2 · 4 · 8). NULL = not set — trust lifts nobody.
       */
      trustSearchStep?: number | null;
    }
  | { read: false };

export async function fetchGrowLines(supabase: SupabaseClient): Promise<GrowLines> {
  try {
    const { data, error } = await supabase
      .from('platform_settings')
      .select('grow_few_inquiries_28d, grow_few_bookings_month, story_photo_silence_days, today_soon_ask_hours, today_soon_event_days, inquiry_split_own_enough, proof_real_guests_min, trust_search_step')
      .eq('id', 1)
      .maybeSingle();
    if (error) {
      logQueryError('platform-settings: fetchGrowLines', error);
      return { read: false };
    }
    const row = (data ?? {}) as Record<string, number | string | null | undefined>;
    const n = (v: number | string | null | undefined) => (v === null || v === undefined || !Number.isFinite(Number(v)) || Number(v) <= 0 ? null : Math.trunc(Number(v)));
    return {
      read: true,
      fewInquiries: n(row.grow_few_inquiries_28d),
      fewBookings: n(row.grow_few_bookings_month),
      silenceDays: n(row.story_photo_silence_days),
      soonAskHours: n(row.today_soon_ask_hours),
      soonEventDays: n(row.today_soon_event_days),
      splitOwnEnough: n(row.inquiry_split_own_enough),
      proofRealGuestsMin: n(row.proof_real_guests_min),
      trustSearchStep: n(row.trust_search_step),
    };
  } catch (e) {
    logQueryError('platform-settings: fetchGrowLines (threw)', e);
    return { read: false };
  }
}

// ---------------------------------------------------------------------------
// 🕶 ARTICLES' POST LIMIT (migration 20271379713767, re-stated by 20271384112618; owner 5 Dec 2026: the owner sets the
// numbers). How many public posts one account may publish inside a window of minutes. NULL = not set = every post is
// REFUSED (`articles_limit_not_set`): the database fails closed and no default lives in code. The owner's default,
// 3 posts per 1440 minutes ("yes to all", 23 Dec 2026), lives in migration 20271391366874. Replies have no window
// limit (owner's comment rule, 6 Dec). `read: false` = it could not be read, which is NOT "not set": the admin fields
// are then locked, as drive speed is. Edited on Admin › Business with the owner's other numbers. Carried over from
// PR #8816, on #8815's columns.
// ---------------------------------------------------------------------------

export type ArticlesPostLimit = { read: true; postsPerWindow: number | null; windowMinutes: number | null } | { read: false };

export async function fetchArticlesPostLimit(supabase: SupabaseClient): Promise<ArticlesPostLimit> {
  try {
    const { data, error } = await supabase
      .from('platform_settings')
      .select('articles_posts_per_window, articles_limit_window_minutes')
      .eq('id', 1)
      .maybeSingle();
    if (error) {
      logQueryError('platform-settings: fetchArticlesPostLimit', error);
      return { read: false };
    }
    const row = (data ?? {}) as Record<string, number | string | null | undefined>;
    const n = (v: number | string | null | undefined) => (v === null || v === undefined || !Number.isFinite(Number(v)) || Number(v) <= 0 ? null : Math.trunc(Number(v)));
    return { read: true, postsPerWindow: n(row.articles_posts_per_window), windowMinutes: n(row.articles_limit_window_minutes) };
  } catch (e) {
    logQueryError('platform-settings: fetchArticlesPostLimit (threw)', e);
    return { read: false };
  }
}

// ---------------------------------------------------------------------------
// 👁 ADMIN "VIEW AS" MINUTES (migration 20271386004415, owner 11 Dec 2026: *"view as 30 minutes"*). How long an admin
// View-as session runs before it ends by itself. `read: false` = it could not be read — and then NO session starts
// (lib/admin-help/view-as.server.ts refuses): a time limit is never guessed. The column is NOT NULL with a 5..240 CHECK;
// anything outside that answers `read: false` too.
// ---------------------------------------------------------------------------

export type AdminViewAsMinutes = { read: true; minutes: number } | { read: false };

export async function fetchAdminViewAsMinutes(supabase: SupabaseClient): Promise<AdminViewAsMinutes> {
  try {
    const { data, error } = await supabase.from('platform_settings').select('admin_view_as_minutes').eq('id', 1).maybeSingle();
    if (error) {
      logQueryError('platform-settings: fetchAdminViewAsMinutes', error);
      return { read: false };
    }
    const raw = Number((data as { admin_view_as_minutes?: number | string | null } | null)?.admin_view_as_minutes ?? NaN);
    if (!Number.isInteger(raw) || raw < 5 || raw > 240) return { read: false };
    return { read: true, minutes: raw };
  } catch (e) {
    logQueryError('platform-settings: fetchAdminViewAsMinutes (threw)', e);
    return { read: false };
  }
}
