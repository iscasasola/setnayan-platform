import 'server-only';

/**
 * 🏬 A PERSON AT SETNAYAN ACCEPTS A BRANCH, OR SENDS IT BACK (owner 8 Dec 2026: "the branches will only be approved if
 * it has the appropriate documents as well").
 *
 * The ONE writer of a branch's review decision, called by `/admin/verify` (folded into its Approve / Send back
 * actions — `branch_id` on the form). Only a request that is WAITING is decided. Accept needs both of the branch's
 * own papers (Business Permit and BIR 2303) — asked here in words, and held again by the database
 * (`vendor_branches_accept_needs_papers`), so no admin tool can accept a branch without them. The supplier is told
 * through the shared status notice (`vendor_status_change`, on the email and push allowlists).
 */
import { createAdminClient } from '@/lib/supabase/admin';
import { branchPapersComplete, BRANCH_PAPER_SLOTS, BRANCH_PAPER_TITLE, BRANCH_REVIEW_REASON_MAX, mainShopTinLine } from '@/lib/vendor-branch-papers';
import { permitFiled } from '@/lib/paper-intake.server';
import { LAST_YEARS_PERMIT, lastYearsPermitTaken, manilaDayOf } from '@/lib/papers-due';
import { notifyVendorStatusChange } from '@/lib/vendor-status-notify';

export type BranchDecision = 'accept' | 'send_back';

export type BranchDecisionResult = { ok: true; vendorProfileId: string; label: string } | { ok: false; error: string };

export const BRANCH_ACCEPT_NEEDS_PAPERS = `This branch’s ${BRANCH_PAPER_SLOTS.map((k) => BRANCH_PAPER_TITLE[k]).join(' and ')} are not both in.`;

export async function decideBranchRequest(input: {
  actorUserId: string;
  branchId: string;
  decision: BranchDecision;
  reason?: string | null;
}): Promise<BranchDecisionResult> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('vendor_branches')
    .select('branch_id,parent_vendor_profile_id,branch_label,branch_city,review_state,cancelled_at')
    .eq('branch_id', input.branchId)
    .maybeSingle();
  if (error) return { ok: false, error: 'We couldn’t read that branch just now. Please try again.' };
  const branch = data as {
    branch_id: string;
    parent_vendor_profile_id: string;
    branch_label: string;
    branch_city: string | null;
    review_state: string;
    cancelled_at: string | null;
  } | null;
  if (!branch || branch.cancelled_at) return { ok: false, error: 'That branch request is gone.' };
  if (branch.review_state !== 'waiting') return { ok: false, error: 'That branch is not waiting for a review.' };

  const reason = (input.reason ?? '').trim();
  if (input.decision === 'send_back') {
    if (!reason) return { ok: false, error: 'Say what the supplier should fix.' };
    if (reason.length > BRANCH_REVIEW_REASON_MAX) return { ok: false, error: `Keep the reason under ${BRANCH_REVIEW_REASON_MAX} characters.` };
  } else {
    const { data: papers, error: papersErr } = await admin
      .from('vendor_branch_papers')
      .select('doc_uploads')
      .eq('branch_id', branch.branch_id)
      .maybeSingle();
    if (papersErr) return { ok: false, error: 'We couldn’t read this branch’s papers just now. Please try again.' };
    if (!branchPapersComplete((papers as { doc_uploads?: unknown } | null)?.doc_uploads)) {
      return { ok: false, error: BRANCH_ACCEPT_NEEDS_PAPERS };
    }
    if (!branch.branch_city) return { ok: false, error: 'This branch has no address from its permit yet.' };
  }

  const now = new Date().toISOString();
  const { data: moved, error: moveErr } = await admin
    .from('vendor_branches')
    .update(
      input.decision === 'accept'
        ? {
            review_state: 'accepted',
            reviewed_at: now,
            reviewed_by: input.actorUserId,
            review_reason: null,
            branch_subscription_active: true,
          }
        : { review_state: 'sent_back', reviewed_at: now, reviewed_by: input.actorUserId, review_reason: reason },
    )
    .eq('branch_id', branch.branch_id)
    .eq('review_state', 'waiting')
    .select('branch_id');
  if (moveErr) {
    // The database's own gate, raced past the read above: said in words.
    if (moveErr.message?.includes('Business Permit and BIR 2303')) return { ok: false, error: BRANCH_ACCEPT_NEEDS_PAPERS };
    return { ok: false, error: 'The decision couldn’t be saved just now. Please try again.' };
  }
  if (!Array.isArray(moved) || moved.length !== 1) return { ok: false, error: 'That branch is not waiting for a review.' };

  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: input.decision === 'accept' ? 'vendor_branch_accepted' : 'vendor_branch_sent_back',
    target_table: 'vendor_branches',
    target_id: branch.branch_id,
    before_json: { review_state: 'waiting' },
    after_json: { review_state: input.decision === 'accept' ? 'accepted' : 'sent_back' },
    reason: input.decision === 'send_back' ? reason : null,
    actor_user_id: input.actorUserId,
  });
  if (auditErr) console.error('[supabase-error] lib/vendor-branch-review.server.ts · admin_audit_log.insert', auditErr);

  await notifyVendorStatusChange({
    vendorProfileId: branch.parent_vendor_profile_id,
    decision: input.decision === 'accept' ? 'branch_accepted' : 'branch_sent_back',
    reason: input.decision === 'send_back' ? reason : null,
    branchLabel: branch.branch_label,
  });
  return { ok: true, vendorProfileId: branch.parent_vendor_profile_id, label: branch.branch_label };
}

/**
 * The branch requests waiting for a person, oldest sent first, with each one's papers — what `/admin/verify` draws.
 * `null` = the read failed (the section says so, never "none waiting").
 */
export type WaitingBranchRequest = {
  branchId: string;
  vendorProfileId: string;
  label: string;
  city: string | null;
  address: string | null;
  submittedAt: string | null;
  shopName: string | null;
  /** slot → the filed file's key, for the private paper link. */
  paperKeys: Partial<Record<(typeof BRANCH_PAPER_SLOTS)[number], string>>;
  /** The BIR 2303 carries a main shop's TIN: the line that says so, else null. */
  tinLine: string | null;
  /** The permit is last year's, sent in time: the line that says so, else null. */
  permitLine: string | null;
};

export async function readWaitingBranchRequests(): Promise<WaitingBranchRequest[] | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('vendor_branches')
    .select('branch_id,parent_vendor_profile_id,branch_label,branch_city,branch_address,review_submitted_at')
    .eq('review_state', 'waiting')
    .is('cancelled_at', null)
    .order('review_submitted_at', { ascending: true })
    .limit(100);
  if (error) {
    console.error('[supabase-error] lib/vendor-branch-review.server.ts · vendor_branches.select waiting', error);
    return null;
  }
  const rows = (data ?? []) as Array<{
    branch_id: string;
    parent_vendor_profile_id: string;
    branch_label: string;
    branch_city: string | null;
    branch_address: string | null;
    review_submitted_at: string | null;
  }>;
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.branch_id);
  const shopIds = [...new Set(rows.map((r) => r.parent_vendor_profile_id))];
  const [papers, shops] = await Promise.all([
    admin.from('vendor_branch_papers').select('branch_id,doc_uploads').in('branch_id', ids),
    admin.from('vendor_profiles').select('vendor_profile_id,business_name').in('vendor_profile_id', shopIds),
  ]);
  if (papers.error || shops.error) {
    console.error('[supabase-error] lib/vendor-branch-review.server.ts · waiting papers/shops', papers.error ?? shops.error);
    return null;
  }
  const docsOf = new Map(((papers.data ?? []) as Array<{ branch_id: string; doc_uploads: unknown }>).map((p) => [p.branch_id, p.doc_uploads]));
  const nameOf = new Map(
    ((shops.data ?? []) as Array<{ vendor_profile_id: string; business_name: string | null }>).map((s) => [s.vendor_profile_id, s.business_name]),
  );
  const today = manilaDayOf(new Date())!;
  return rows.map((r) => {
    const docs = docsOf.get(r.branch_id);
    const permit = permitFiled(docs, r.review_submitted_at);
    const paperKeys: WaitingBranchRequest['paperKeys'] = {};
    for (const slot of BRANCH_PAPER_SLOTS) {
      const s = docs && typeof docs === 'object' ? (docs as Record<string, { r2_key?: unknown } | undefined>)[slot] : undefined;
      if (s && typeof s.r2_key === 'string' && s.r2_key) paperKeys[slot] = s.r2_key;
    }
    return {
      branchId: r.branch_id,
      vendorProfileId: r.parent_vendor_profile_id,
      label: r.branch_label,
      city: r.branch_city,
      address: r.branch_address,
      submittedAt: r.review_submitted_at,
      shopName: nameOf.get(r.parent_vendor_profile_id) ?? null,
      paperKeys,
      tinLine: mainShopTinLine(docs, 'team'),
      permitLine: lastYearsPermitTaken(permit.endsOn, { sentOn: permit.sentOn ?? today, today }) ? LAST_YEARS_PERMIT.team : null,
    };
  });
}
