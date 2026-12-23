import 'server-only';

/**
 * 📸 PHOTO MOMENTS ON THE CAMERA (day template PLAN § 6, approved 8 Dec 2026: "Photo moments moves to the camera as one
 * card"). The Day's Live page stopped drawing the scene (`DAY_SCENES_OFF_LIVE`), so the camera is where a guest reads
 * which moments welcome phones and which ask for them to stay down.
 *
 *   · the hosts' own moments (`events.photo_moments_config`), through the one parser;
 *   · only on the event's day stage, and only when "What guests see" shows the scene there (`sceneOnStage` — the same
 *     answer the Maker and the page give);
 *   · none set, hidden, another stage, or a read that failed → null: no card. The camera never waits on this and never
 *     says "coming soon".
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { eventStageOf } from '@/app/[slug]/_lib/part-door.server';
import { parsePhotoMomentsConfig, type PhotoMomentsConfig } from '@/app/dashboard/[eventId]/website/photo-moments/config';
import { EVENT_CLOCK_COLUMNS } from './event-clock';
import { resolveProfileByEvent, surfaceEnabled } from './event-type-profile';
import { isWebsitePhasesEnabled, type InvitationWidgetRow } from './invitation-widgets';
import { sceneOnStage } from './what-guests-see';

export async function cameraPhotoMoments(admin: SupabaseClient, eventId: string): Promise<PhotoMomentsConfig | null> {
  try {
    const [ev, scene] = await Promise.all([
      admin.from('events').select(`photo_moments_config, website_open_browse, ${EVENT_CLOCK_COLUMNS}`).eq('event_id', eventId).maybeSingle(),
      admin
        .from('invitation_widgets')
        .select('widget_id, event_id, widget_type, display_order, is_visible, is_always_on, tier, config_json, created_at, updated_at, mode, audience')
        .eq('event_id', eventId)
        .eq('widget_type', 'photo_moments')
        .maybeSingle(),
    ]);
    if (ev.error) throw ev.error;
    if (scene.error) throw scene.error;
    const row = ev.data as (Parameters<typeof eventStageOf>[0] & { photo_moments_config: unknown; website_open_browse: boolean | null }) | null;
    if (!row || !scene.data) return null;
    const config = parsePhotoMomentsConfig(row.photo_moments_config);
    if (config.moments.length === 0) return null;

    const profile = await resolveProfileByEvent(eventId);
    const solemn = profile.terminology.register === 'solemn';
    if (eventStageOf(row, solemn) !== 'event') return null;
    const shown = sceneOnStage(
      {
        widgets: [scene.data as InvitationWidgetRow],
        stage: 'event',
        phasesEnabled: isWebsitePhasesEnabled() || surfaceEnabled(profile, 'website'),
        openBrowse: row.website_open_browse === true,
        solemn,
      },
      'photo_moments',
    );
    return shown?.drawn ? config : null;
  } catch (error) {
    console.error('[supabase-error] lib/camera-photo-moments.server.ts · the camera opens without its photo moments', error);
    return null;
  }
}
