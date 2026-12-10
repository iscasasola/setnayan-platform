import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { readHubDraft } from '@/lib/hub-draft-store';
import { resolveMoments } from '@/lib/love-story-moments';
import { loveStoryKept } from '@/lib/first-run-path';
import { FIRST_RUN_TOUR_KEY } from '@/lib/first-run-steps';
import { partnerHasJoined, type FirstRunHomeRead, type FirstRunSeat } from '@/lib/first-run-home';

/**
 * 🧭 THE ONE READ BEHIND THE GUIDED FIRST LOGIN'S HOME ROWS (`lib/first-run-home.ts`). Started with Home's other
 * reads and awaited in their one batch.
 *
 * Only for a WEDDING that this couple made through the guided run — the account's own `event_created` step record
 * names the event (RLS: own rows). Any other event, viewer or type answers null: no rows, nothing read past the first.
 * The Love Story is read as drafted over live (the Love Story page shows the draft it edits), so a moment kept in a
 * draft clears the row too. The partner is the other honoree on the guest list (bride / groom), by the creator's own
 * pick of "Which one is you?" (`event_moderators.role_subtype`); they have JOINED when their co-host seat is live and
 * claimed (`partnerHasJoined`), whatever member type the accept minted. Any refusal → `{ ok: false }`: Home says the setup
 * could not load, never that it is done.
 */
export async function readFirstRunHome(
  supabase: SupabaseClient,
  admin: SupabaseClient,
  i: { eventId: string; userId: string; eventType: string | null; viewerMemberType: string | null },
): Promise<FirstRunHomeRead | null> {
  if (i.eventType !== 'wedding' || i.viewerMemberType !== 'couple') return null;
  try {
    const made = await supabase
      .from('first_run_steps')
      .select('step')
      .eq('user_id', i.userId)
      .eq('event_id', i.eventId)
      .eq('step', 'event_created')
      .limit(1);
    if (made.error) {
      logQueryError('readFirstRunHome.first_run_steps', made.error, { event_id: i.eventId }, 'graceful_degrade');
      return { ok: false };
    }
    if ((made.data ?? []).length === 0) return null;

    const [me, event, couple, seats, mine, honorees, draft] = await Promise.all([
      supabase.from('users').select('tour_seen_keys').eq('user_id', i.userId).maybeSingle(),
      admin.from('events').select('love_story, ceremony_type_locked_at').eq('event_id', i.eventId).maybeSingle(),
      admin.from('event_members').select('user_id').eq('event_id', i.eventId).eq('member_type', 'couple'),
      // The co-host's seat (`partnerHasJoined`): every seat on the event, the waiting ones too — the rule is in lib.
      admin.from('event_moderators').select('user_id, role_subtype, accepted_at, removed_at').eq('event_id', i.eventId),
      admin.from('event_moderators').select('role_subtype').eq('event_id', i.eventId).eq('user_id', i.userId).is('removed_at', null).maybeSingle(),
      admin.from('guests').select('first_name, role').eq('event_id', i.eventId).is('deleted_at', null).in('role', ['bride', 'groom']),
      readHubDraft(supabase, i.eventId).then(
        (d) => ({ ok: true as const, d }),
        () => ({ ok: false as const, d: null }),
      ),
    ]);
    const failed = [me.error, event.error, couple.error, seats.error, mine.error, honorees.error].find(Boolean);
    if (failed || !draft.ok || !event.data) {
      if (failed) logQueryError('readFirstRunHome', failed, { event_id: i.eventId }, 'graceful_degrade');
      return { ok: false };
    }
    const seen = ((me.data as { tour_seen_keys?: unknown } | null)?.tour_seen_keys ?? []) as unknown;
    const runOn = !(Array.isArray(seen) && seen.includes(FIRST_RUN_TOUR_KEY));
    const row = event.data as { love_story?: unknown; ceremony_type_locked_at?: string | null };
    const story = draft.d && 'love_story' in draft.d.events ? draft.d.events.love_story : row.love_story;
    const self = (mine.data as { role_subtype?: string | null } | null)?.role_subtype ?? null;
    const partner = ((honorees.data ?? []) as Array<{ first_name: string | null; role: string | null }>).find(
      (g) => (self === 'bride' || self === 'groom') && g.role !== self && (g.first_name ?? '').trim(),
    );
    return {
      ok: true,
      runOn,
      loveStoryKept: loveStoryKept(resolveMoments(story)),
      ceremonyLocked: Boolean(row.ceremony_type_locked_at),
      partnerJoined: partnerHasJoined({
        viewerUserId: i.userId,
        seats: (seats.data ?? []) as FirstRunSeat[],
        coupleUserIds: ((couple.data ?? []) as Array<{ user_id: string | null }>).map((m) => m.user_id),
      }),
      partnerName: partner?.first_name?.trim() ?? null,
    };
  } catch (caught) {
    logQueryError('readFirstRunHome (threw)', caught instanceof Error ? caught : new Error(String(caught)), { event_id: i.eventId }, 'graceful_degrade');
    return { ok: false };
  }
}
