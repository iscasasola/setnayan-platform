import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { ACCOUNT_NAME_COLUMNS, accountPersonName, type AccountNameRow } from '@/lib/account-person-name';
import {
  EGIFT_CHANGED_TITLE,
  EGIFT_NOTICE_WINDOW_MS,
  egiftChangeWith,
  egiftChangedBody,
  egiftChangedMark,
  egiftChangedParam,
  egiftStampLine,
  readEgiftChanged,
  type EgiftChange,
  type EgiftStamp,
} from '@/lib/egift-changed';
import { emitNotification } from '@/lib/notification-emit';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';

const STAMP_COLUMNS = 'egift_method_id, added_by_user_id, added_at, changed_by_user_id, changed_at';
/** A stamp this young is the save that just landed. */
const JUST_NOW_MS = 60_000;

async function namesOf(admin: SupabaseClient, userIds: readonly string[]): Promise<Map<string, string | null>> {
  if (userIds.length === 0) return new Map();
  const { data, error } = await admin.from('users').select(`user_id, ${ACCOUNT_NAME_COLUMNS}`).in('user_id', [...userIds]);
  if (error) logQueryError('egiftChanged.names', error, {}, 'graceful_degrade');
  return new Map(((data ?? []) as Array<AccountNameRow & { user_id: string }>).map((u) => [u.user_id, accountPersonName(u)]));
}

/**
 * TELL THE EVENT'S HOSTS. Called after the answer to a save that landed (`after`), so it can neither hold nor undo it. The
 * person who did it is not told. In the app only: no email, no phone notice.
 *
 * A change is one the database stamped (`tg_stamp_egift_method`: what guests see of a way to give). The same values saved
 * again are no change, and the order on the page is none either.
 */
export async function tellHostsOfWaysToGive(args: { eventId: string; by: string; methodId: string; removed?: boolean }): Promise<void> {
  try {
    const admin = createAdminClient();
    if (!args.removed && !(await wasJustChanged(admin, args))) return;
    const { data: hosts, error } = await admin.from('event_members').select('user_id').eq('event_id', args.eventId).eq('member_type', 'couple');
    if (error) return logQueryError('tellHostsOfWaysToGive.hosts', error, { event_id: args.eventId }, 'graceful_degrade');
    const readers = [...new Set(((hosts ?? []) as Array<{ user_id: string | null }>).map((h) => h.user_id))].filter((id): id is string => Boolean(id) && id !== args.by);
    if (readers.length === 0) return;
    const name = (await namesOf(admin, [args.by])).get(args.by) ?? null;
    for (const userId of readers) await sayIt(admin, { userId, eventId: args.eventId, by: args.by, name, now: args.removed ? 'removed' : 'changed' });
  } catch (e) {
    console.error('[tellHostsOfWaysToGive] not told:', e);
  }
}

/** Not known reads as changed: the save landed, and a notice too many costs less than one that is missing. */
async function wasJustChanged(admin: SupabaseClient, args: { eventId: string; by: string; methodId: string }): Promise<boolean> {
  const { data, error } = await admin.from('event_egift_method_stamps').select(STAMP_COLUMNS).eq('egift_method_id', args.methodId).maybeSingle();
  if (error) {
    logQueryError('tellHostsOfWaysToGive.stamp', error, { event_id: args.eventId }, 'graceful_degrade');
    return true;
  }
  const s = data as EgiftStamp | null;
  const mine = (by: string | null | undefined, at: string | null | undefined) => by === args.by && Boolean(at) && Date.now() - Date.parse(at!) < JUST_NOW_MS;
  return mine(s?.changed_by_user_id, s?.changed_at) || mine(s?.added_by_user_id, s?.added_at);
}

/** One notice for several saves by one person: the standing one of the last half hour, read or not, takes the newest words. */
async function sayIt(admin: SupabaseClient, n: { userId: string; eventId: string; by: string; name: string | null; now: 'changed' | 'removed' }): Promise<void> {
  const mark = egiftChangedMark(n.eventId, n.by);
  const page = `/dashboard/${n.eventId}/pabuya`;
  const words = (change: EgiftChange) => ({ body: egiftChangedBody(change, n.name), url: `${page}?${egiftChangedParam(mark, change)}` });
  const { data, error } = await admin
    .from('notifications')
    .select('notification_id, related_url')
    .eq('user_id', n.userId)
    .eq('event_id', n.eventId)
    .eq('type', 'security_alert')
    .eq('title', EGIFT_CHANGED_TITLE)
    .gte('created_at', new Date(Date.now() - EGIFT_NOTICE_WINDOW_MS).toISOString())
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) logQueryError('tellHostsOfWaysToGive.standing', error, { event_id: n.eventId }, 'graceful_degrade');
  for (const row of (data ?? []) as Array<{ notification_id: string; related_url: string | null }>) {
    const standing = readEgiftChanged(row.related_url);
    if (standing?.mark !== mark) continue;
    const w = words(egiftChangeWith(standing.change, n.now));
    const { error: kept } = await admin.from('notifications').update({ body: w.body, related_url: w.url, read_at: null }).eq('notification_id', row.notification_id);
    if (!kept) return;
    logQueryError('tellHostsOfWaysToGive.renew', kept, { event_id: n.eventId }, 'graceful_degrade');
    break;
  }
  const w = words(n.now);
  await emitNotification({ userId: n.userId, eventId: n.eventId, type: 'security_alert', title: EGIFT_CHANGED_TITLE, body: w.body, relatedUrl: w.url, inAppOnly: true, silent: true });
}

/**
 * Who added or last changed each way to give, as one line under it. `methodIds` are the ones the reader's own session was
 * given, so a line goes to nobody who can't read the list. A read that failed says nothing.
 */
export async function readEgiftStampLines(methodIds: readonly string[]): Promise<Record<string, string>> {
  if (methodIds.length === 0) return {};
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.from('event_egift_method_stamps').select(STAMP_COLUMNS).in('egift_method_id', [...methodIds]);
    if (error) {
      logQueryError('readEgiftStampLines', error, {}, 'graceful_degrade');
      return {};
    }
    const stamps = (data ?? []) as Array<EgiftStamp & { egift_method_id: string }>;
    const people = [...new Set(stamps.map((s) => (s.changed_at ? s.changed_by_user_id : s.added_by_user_id)))].filter((id): id is string => Boolean(id));
    const names = await namesOf(admin, people);
    return Object.fromEntries(
      stamps.flatMap((s) => {
        const line = egiftStampLine(s, (id) => names.get(id) ?? null);
        return line ? [[s.egift_method_id, line]] : [];
      }),
    );
  } catch (e) {
    console.error('[readEgiftStampLines]', e);
    return {};
  }
}
