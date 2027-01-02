import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { firstRunResume, FIRST_RUN_RESUME_PARAM, type FirstRunOwnRow, type FirstRunResume } from '@/lib/first-run-path';
import { inFirstRunWindow } from '@/lib/first-run-steps';
import { HOST_MEMBER_TYPES } from '@/app/[slug]/_lib/host-scope';

/** The signed-in account: its id and when it was made (the auth user carries both). */
export type FirstRunResumeAccount = { id: string; created_at?: string | null };

/**
 * 🧭 RESUME THE GUIDED FIRST LOGIN (drawing `guided_first_login_2026-12-07` § Resume; owner answer 7 "Resume only").
 * The one read behind it, for every sign-in door (`app/login/actions.ts`, `app/auth/callback/route.ts`) and the
 * pages that draw the strip: the account's OWN `first_run_steps` rows (RLS: own rows only), never this browser's.
 *
 * Only for an account that HOSTS no event: past its first event, Home's own tour picks up where it was. A guest
 * membership (an RSVP, a scanned event QR) is not an event of theirs, so only `HOST_MEMBER_TYPES` rows count — a
 * guest who signs up mid-run still resumes (controller review of #8863, 8 Dec).
 * Only inside the first-run window (`inFirstRunWindow`, the same window the step writer keeps): an account that left
 * the run months ago is never sent back into it. Any read that fails answers null — the sign-in keeps its usual
 * landing; an unknown is never read as "unfinished".
 */
export async function readFirstRunResume(
  supabase: SupabaseClient,
  account: FirstRunResumeAccount,
  now: number = Date.now(),
): Promise<FirstRunResume | null> {
  const userId = account.id;
  if (!userId || !inFirstRunWindow(account.created_at ?? null, now)) return null;
  try {
    const [rows, events] = await Promise.all([
      supabase.from('first_run_steps').select('step, detail, event_type').eq('user_id', userId),
      supabase
        .from('event_members')
        .select('event_id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .in('member_type', [...HOST_MEMBER_TYPES]),
    ]);
    if (rows.error || events.error) {
      logQueryError('readFirstRunResume', (rows.error ?? events.error)!, { user_id: userId }, 'graceful_degrade');
      return null;
    }
    if ((events.count ?? 0) > 0) return null;
    return firstRunResume((rows.data ?? []) as FirstRunOwnRow[]);
  } catch (caught) {
    logQueryError('readFirstRunResume (threw)', caught instanceof Error ? caught : new Error(String(caught)), { user_id: userId }, 'graceful_degrade');
    return null;
  }
}

/** Where a sign-in that named nowhere goes for a customer account: the saved step (with the strip), else `landing`.
 *  No strip at step 1: nothing was answered yet, so a first sign-in has nowhere it "left off". */
export async function firstRunResumeLanding(
  supabase: SupabaseClient,
  account: FirstRunResumeAccount,
  landing: string,
): Promise<string> {
  const resume = await readFirstRunResume(supabase, account);
  if (!resume) return landing;
  return resume.step > 1 ? `${resume.href}?${FIRST_RUN_RESUME_PARAM}=1` : resume.href;
}
