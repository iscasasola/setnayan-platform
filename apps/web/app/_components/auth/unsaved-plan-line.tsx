'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { saveFirstHref } from '@/lib/pending-plan';
import { createClient } from '@/lib/supabase/client';

/**
 * 📝 "YOU HAVE AN UNSAVED PLAN HERE" on every page that signs somebody in (30 Dec 2026). A sign-in replaces the session
 * this browser holds, and a plan made before its account lives on that session alone: it stayed behind without a word.
 * This says so beforehand and names the way that keeps it. Nothing moves and nothing is stopped.
 *
 * Read in the browser, from its own session and with its own rights, so the pop-up over a public page can say it too and
 * no page is made dynamic for it. Anybody else (signed out, an account, a photo helper without a plan) sees nothing.
 */
export function UnsavedPlanLine({ className, onNavigate, from }: { className: string; onNavigate?: () => void; /** The page to come back to. */ from?: string }) {
  const [plan, setPlan] = useState<{ id: string; name: string } | null>(null);
  useEffect(() => {
    let here = true;
    void (async () => {
      const supabase = createClient();
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user;
      if (!user?.is_anonymous || user.email) return;
      const { data: seat, error } = await supabase
        .from('event_members')
        .select('event_id, events!event_members_event_id_fkey!inner(display_name)')
        .eq('user_id', user.id)
        .eq('member_type', 'couple')
        .order('joined_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) console.warn('[unsaved-plan] not read:', error.message);
      const event = seat?.events as unknown as { display_name: string | null } | undefined;
      if (here && seat && event) setPlan({ id: seat.event_id as string, name: event.display_name || 'Your event' });
    })().catch(() => undefined);
    return () => {
      here = false;
    };
  }, []);
  if (!plan) return null;
  return (
    <p role="status" className={className} data-unsaved-plan="">
      You have an unsaved plan here: <strong>{plan.name}</strong>.{' '}
      <Link href={saveFirstHref(plan.id, from)} className="underline" onClick={onNavigate}>
        Save it first
      </Link>
    </p>
  );
}
