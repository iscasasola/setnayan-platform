import { createClient } from '@/lib/supabase/server';
import { isDataPrivacyControlActive } from '@/lib/data-privacy-controls';
import { isVendorAiLadderEnabled } from '@/lib/vendor-ai-ladder-flag';
import { vendorAiAdvancedActive } from '@/lib/vendor-ai-level';
import { isVendorAiAddonActive } from '@/lib/vendor-addon-pricing';
import { vendorVoiceMatchEnabled } from '@/lib/vendor-voice-match-flag';
import { HOUSE_VOICE, coerceVoiceProfile } from '@/lib/vendor-voice-profile';
import { isStoreShellRequest } from '@/lib/request-platform';

import { VoiceMatchCard } from './voice-match-card';
import { ReadFailedNote } from '../../_components/set-two/read-failed';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * Loader for the Advanced voice-match panel. Flag-DARK — returns null unless
 * NEXT_PUBLIC_VENDOR_AI_VOICE_MATCH is on, so flag-off costs ZERO queries and
 * the page is byte-identical to today.
 *
 * Soft probe (the My Shop pattern): every read degrades to a safe default
 * rather than blanking the page. The voice columns (`mode` / `voice_profile` /
 * `learn_from_past_messages`) and `ai_addon_level` are named ONLY inside their
 * flags, because PostgREST answers a select naming an unmigrated column with
 * 42703 and nulls the whole row.
 */
export async function VoiceMatchSection({ vendorProfileId }: { vendorProfileId: string }) {
  if (!vendorVoiceMatchEnabled()) return null;

  let advancedActive = false;
  let profile = { ...HOUSE_VOICE };
  let mode = 'free';
  let learn = true;
  // Mirror the server action's THIRD gate. `voiceGate()` refuses when the
  // owner's `vendor_ai_autoreply` control is not active; without reading it here
  // the panel rendered fully editable and only failed on Save. Fail-closed: a
  // read error leaves this true, i.e. the locked/honest state.
  let privacyPending = true;
  // A refused read of the plan or of the saved voice is SAID: read as absent, a paying shop would be shown the upgrade
  // pitch, or the house voice as if it were theirs — and a Save would write the house voice over their own.
  let unread = false;

  try {
    const supabase = await createClient();
    privacyPending = !(await isDataPrivacyControlActive('vendor_ai_autoreply'));

    if (isVendorAiLadderEnabled()) {
      const { data, error } = await supabase
        .from('vendor_profiles')
        .select('ai_addon_level,ai_addon_expires_at,tier_state,tier_expires_at')
        .eq('vendor_profile_id', vendorProfileId)
        .maybeSingle();
      if (error) {
        unread = true;
        logQueryError('voiceMatch.plan', error, { vendorProfileId }, 'graceful_degrade');
      }
      const row = (data ?? null) as
        | { ai_addon_level?: string | null; ai_addon_expires_at?: string | null; tier_state?: string | null; tier_expires_at?: string | null }
        | null;
      // Ultra includes the smarter level (2026-11-14 "SIMPLER SUPPLIER PLANS").
      advancedActive = vendorAiAdvancedActive({
        level: row?.ai_addon_level ?? null,
        windowActive: isVendorAiAddonActive(row?.ai_addon_expires_at ?? null),
        plan: row,
      });
    }

    const { data: cfg, error: cfgError } = await supabase
      .from('vendor_bot_config')
      .select('mode,voice_profile,learn_from_past_messages')
      .eq('vendor_profile_id', vendorProfileId)
      .maybeSingle();
    if (cfgError) {
      unread = true;
      logQueryError('voiceMatch.voice', cfgError, { vendorProfileId }, 'graceful_degrade');
    }
    const c = (cfg ?? null) as
      | { mode?: string | null; voice_profile?: unknown; learn_from_past_messages?: boolean | null }
      | null;
    if (c) {
      profile = coerceVoiceProfile(c.voice_profile);
      mode = c.mode === 'smart' ? 'smart' : 'free';
      learn = c.learn_from_past_messages !== false;
    }
  } catch {
    // defaults above — the panel renders in its locked/house state.
  }

  if (unread) {
    return (
      <section id="voice-match" aria-labelledby="voice-match-heading" className="mt-4">
        <h2 id="voice-match-heading" className="sr-only">Voice match</h2>
        <ReadFailedNote mark="voice-match">We couldn&rsquo;t read your Voice match settings right now.</ReadFailedNote>
      </section>
    );
  }

  // 🔒 Store shell (sweep 2026-10-19 row C14): without Vendor AI — Advanced the
  // panel's whole message is "Included with Vendor AI — Advanced… Upgrade to…",
  // a pitch for a digital add-on the app cannot sell (guideline 3.1.1). The
  // app shows the panel only to a shop that already has the feature.
  if (!advancedActive && (await isStoreShellRequest())) return null;

  return (
    <section id="voice-match" aria-labelledby="voice-match-heading" className="mt-4">
      <VoiceMatchCard
        advancedActive={advancedActive}
        privacyPending={privacyPending}
        initialProfile={profile}
        initialMode={mode}
        initialLearnFromPastMessages={learn}
      />
    </section>
  );
}
