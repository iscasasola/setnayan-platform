'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { manilaToday } from '@/lib/std-views';
import { dependentPeopleEnabled } from '@/lib/dependent-people-flag';
import { claimBirthdateCutoff, NON_PERSON_DEPENDENT_KINDS } from '@/lib/dependent-people';

/**
 * Redeem an alaga hand-over link (owner-locked 2026-07-16 ownership rule).
 * Two purposes, both redeemed as ONE conditional UPDATE through the service
 * role — atomic, so a raced/expired/revoked token simply matches zero rows:
 *  - 'claim' (person, ≥18): a TRUE ownership transfer — owner_user_id moves to
 *    the claimant (full control incl. RA 10173 erasure; the row now lives and
 *    dies with THEIR account) and the guardian is stamped into
 *    handed_over_by_user_id (read-only history — keeps the memories, loses the
 *    pen). The age proof is re-checked IN the UPDATE's WHERE (birth_date ≤
 *    today − 18y, Manila) — the link being minted is not trusted.
 *  - 'rehome' (every non-person kind — pet/business/item/other): owner_user_id moves to the redeemer with no
 *    former-guardian stamp (care transfers whole). Spouse-sharing resets in
 *    both paths (the old household's consent doesn't travel).
 */
export async function claimAlaga(formData: FormData): Promise<void> {
  if (!dependentPeopleEnabled()) redirect('/');
  const token = String(formData.get('token') ?? '').trim();
  if (!token) redirect('/');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/claim/${token}`)}`);

  const admin = createAdminClient();
  const { data: row, error: rowErr } = await admin
    .from('dependents')
    .select('dependent_id, claim_token_purpose, owner_user_id')
    .eq('claim_token', token)
    .maybeSingle();
  // 🔌 A4-03: a failed read is not a dead link — the page says "we couldn't check" and offers the link again.
  if (rowErr) redirect(`/claim/${token}?error=unreadable`);
  if (!row) redirect(`/claim/${token}?error=invalid`);
  if (row.owner_user_id === user.id) redirect(`/claim/${token}?error=own_link`);

  const nowISO = new Date().toISOString();

  if (row.claim_token_purpose === 'claim') {
    const { data: updated, error: updateErr } = await admin
      .from('dependents')
      .update({
        handed_over_at: nowISO,
        claimed_user_id: user.id,
        owner_user_id: user.id,
        handed_over_by_user_id: row.owner_user_id,
        shared_with_spouse: false,
        claim_token: null,
        claim_token_purpose: null,
        claim_token_expires_at: null,
      })
      .eq('claim_token', token)
      .is('handed_over_at', null)
      .eq('dependent_kind', 'person')
      .lte('birth_date', claimBirthdateCutoff(manilaToday()))
      .gt('claim_token_expires_at', nowISO)
      .select('dependent_id');
    // 🔌 A refused write is not a dead link (round 3, 20 Dec 2026): "we couldn't check", and the link again.
    if (updateErr) redirect(`/claim/${token}?error=unreadable`);
    if (!updated?.length) redirect(`/claim/${token}?error=invalid`);
    // Godparent edges follow the profile — while guardian-owned their
    // ON DELETE CASCADE would erase the adult's ninong/ninang record with the
    // GUARDIAN's account. Post-claim they belong to the subject.
    // 🔌 A4-04: the move is CHECKED. A refused write is tried once more; if it still fails the person is told the
    // profile moved and its godparent records did not — never the plain success.
    const moveGodparents = () =>
      admin.from('godparents').update({ owner_user_id: user.id }).eq('dependent_id', row.dependent_id);
    let { error: godparentsErr } = await moveGodparents();
    if (godparentsErr) ({ error: godparentsErr } = await moveGodparents());
    if (godparentsErr) {
      console.error('[supabase-error] app/claim/[token]/actions.ts · godparents.update', godparentsErr);
      redirect(`/claim/${token}?error=godparents_pending`);
    }
  } else if (row.claim_token_purpose === 'rehome') {
    const { data: updated, error: updateErr } = await admin
      .from('dependents')
      .update({
        owner_user_id: user.id,
        shared_with_spouse: false,
        claim_token: null,
        claim_token_purpose: null,
        claim_token_expires_at: null,
      })
      .eq('claim_token', token)
      .is('handed_over_at', null)
      // DERIVED from the vocabulary, never re-typed. This predicate used to spell
      // out ['pet','other']; when the vocabulary grew to include business + item
      // the mint side (createHandoverLink: "not a person ⇒ rehome") kept issuing
      // links that this side would have matched ZERO rows for — a live transfer
      // link that fails as `error=invalid` with nothing in any log.
      .in('dependent_kind', NON_PERSON_DEPENDENT_KINDS)
      .gt('claim_token_expires_at', nowISO)
      .select('dependent_id');
    // 🔌 A refused write is not a dead link (round 3, 20 Dec 2026): "we couldn't check", and the link again.
    if (updateErr) redirect(`/claim/${token}?error=unreadable`);
    if (!updated?.length) redirect(`/claim/${token}?error=invalid`);
  } else {
    redirect(`/claim/${token}?error=invalid`);
  }

  redirect('/dashboard?seg=people&claimed=1');
}
