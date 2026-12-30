import 'server-only';
import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { loginRedirectPath } from '@/lib/auth';
import { SIGNED_OUT_ON_THE_WAY } from '@/lib/human-auth-error';
import { createClient } from '@/lib/supabase/server';

/**
 * THE WAY BACK FROM GOOGLE, INSTAGRAM OR TIKTOK ASKS AGAIN. A connection is started by one signed-in person; the address they
 * come back to stores it with the server's rights. So the return asks who is here before the code is used: signed in,
 * and the person who set out. The caller then asks whether they may still connect that shop or event.
 */
export type CameBack =
  | { ok: true; supabase: SupabaseClient; userId: string }
  | { ok: false; reason: 'signed_out' | 'someone_else' };

export async function cameBackAs(startedBy: string | null | undefined): Promise<CameBack> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, reason: 'signed_out' };
  if (!startedBy || user.id !== startedBy) return { ok: false, reason: 'someone_else' };
  return { ok: true, supabase, userId: user.id };
}

/** The answer's address. Whoever came back signed out reads why on the sign-in card, and lands on the same page after. */
export function wayBackTo(target: URL, reason: string | null): NextResponse {
  if (reason !== 'signed_out') return NextResponse.redirect(target);
  const login = new URL(loginRedirectPath(target.pathname + target.search + target.hash), target);
  login.searchParams.set('error', SIGNED_OUT_ON_THE_WAY);
  return NextResponse.redirect(login);
}

/** Is this person a host of the event — the same question `/api/oauth/drive/start` asks? A refused read is a no. */
export async function hostsThisEvent(supabase: SupabaseClient, userId: string, eventId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    console.error('[supabase-error] lib/oauth-way-back.server.ts · hostsThisEvent', error.message);
    return false;
  }
  return data?.member_type === 'couple';
}
