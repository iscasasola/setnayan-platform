import 'server-only';

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { adminCanRefusal } from '@/lib/admin/can.server';
import { sendEmail } from '@/lib/email';
import { buildConfirmUrl } from '@/lib/auth-confirm-link';
import { siteOrigin } from '@/lib/site-origin';
import { revokeAllSessions } from '@/lib/force-logout';
import { banDurationFor } from '@/lib/account-suspension';
import { emitNotification } from '@/lib/notification-emit';
import { compGiftNoticeBody } from '@/lib/comp-gift-notice';
import { landOn, UUID_RE, type HelpOpResult } from './ops';
import {
  MERGE_ACTION_TYPE,
  PERSON_OP_ANCHOR,
  PERSON_OP_LEVEL,
  cleanNewEmail,
  isPersonOp,
  mergeRefusalWords,
  parseMergeTarget,
  personErrorWords,
  personReason,
  personSavedWords,
  readCustomerCompPayload,
  readMergePayload,
  type MergePayload,
  type PersonOp,
} from './person';
import { rowsAtAddress } from '@/lib/same-address';

/**
 * The person ops of `adminFindAndHelp` (see `./ops.ts`; the pure half is `./person.ts`). Every op re-checks its own
 * admin area and level, reads the record it acts on, writes through the service role, records one `admin_audit_log`
 * row, and answers where to land.
 *
 * Also here: the two EXECUTORS the approvals dispatcher (`app/admin/approvals/actions.ts`, `executeApproved`) runs
 * after a DIFFERENT admin approves — the account merge (`approve_account_merge`) and a large customer comp
 * (`approve_comp_grant` with `kind: 'customer_comp'`). Nothing else may call them (`./person.test.ts` holds it).
 */

type AdminClient = ReturnType<typeof createAdminClient>;

const recordPath = (userId: string) => `/admin/users/${userId}`;

async function audit(
  admin: AdminClient,
  row: {
    action: string;
    area: 'help' | 'gifts_comps';
    targetTable: string;
    targetId: string;
    actor: string;
    reason?: string | null;
    before?: unknown;
    after?: unknown;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  const { error } = await admin.from('admin_audit_log').insert({
    action: row.action,
    area: row.area,
    target_table: row.targetTable,
    target_id: row.targetId,
    actor_user_id: row.actor,
    before_json: (row.before ?? null) as never,
    after_json: (row.after ?? null) as never,
    reason: row.reason ?? null,
    metadata: (row.metadata ?? {}) as never,
  });
  if (error) {
    console.error(
      `[admin-help person] AUDIT WRITE FAILED (${row.action}) for ${row.targetId} — it happened and is unrecorded: ${error.message}`,
    );
  }
}

type Person = {
  user_id: string;
  public_id: string | null;
  email: string | null;
  display_name: string | null;
  is_internal: boolean | null;
  deleted_at: string | null;
  suspended_at: string | null;
};

const PERSON_COLUMNS = 'user_id, public_id, email, display_name, is_internal, deleted_at, suspended_at';

export async function handlePersonOp(op: string, formData: FormData, adminUserId: string): Promise<HelpOpResult> {
  if (!isPersonOp(op)) throw new Error(`Unknown person op: ${op}`);
  const userId = String(formData.get('user_id') ?? '');
  if (!UUID_RE.test(userId)) throw new Error('Invalid account');
  const path = recordPath(userId);
  const anchor = PERSON_OP_ANCHOR[op];
  // The words ride along as `msg`, so the house toast says the sentence, never the code.
  const fail = (code: string) => landOn(path, 'error', code, { msg: personErrorWords(code) }, anchor);

  // 1 · the area and level this act needs.
  const refusal = await adminCanRefusal('help', PERSON_OP_LEVEL[op]);
  if (refusal) return fail(/Couldn’t read/.test(refusal) ? 'areas_unread' : 'not_allowed');

  const reason = personReason(op, formData.get('reason'), formData.get('reason_note'));
  if (!reason) return fail('reason_missing');

  // 2 · the record it acts on. A refused read is refused, never acted on.
  const admin = createAdminClient();
  const { data: person, error: personErr } = await admin
    .from('users')
    .select(PERSON_COLUMNS)
    .eq('user_id', userId)
    .maybeSingle();
  if (personErr || !person) return fail('account_unread');
  const p = person as Person;
  if (p.is_internal) return fail('account_internal');
  if (p.deleted_at) return fail('account_deleted');

  const ctx = { admin, adminUserId, person: p, reason, path, anchor, fail };
  switch (op as PersonOp) {
    case 'person.change_email':
      return changeEmail(ctx, formData);
    case 'person.send_sign_in_link':
      return sendSignInLinkOp(ctx);
    case 'person.reset_two_step':
      return resetTwoStep(ctx);
    case 'person.request_merge':
      return requestMerge(ctx, formData);
  }
}

function saved(ctx: Ctx, code: string): HelpOpResult {
  return landOn(ctx.path, 'saved', code, { msg: personSavedWords(code) }, ctx.anchor);
}

type Ctx = {
  admin: AdminClient;
  adminUserId: string;
  person: Person;
  reason: string;
  path: string;
  anchor: string;
  fail: (code: string) => HelpOpResult;
};

/** The SIGN-IN address (auth.users) — the one that receives links. Null when it could not be read. */
async function signInEmail(admin: AdminClient, userId: string): Promise<{ ok: true; email: string | null } | { ok: false }> {
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error || !data?.user) return { ok: false };
  return { ok: true, email: data.user.email ?? null };
}

// ── (9) Change email — the NEW address confirms first; the OLD address is told ─────────────────────────────────────

async function changeEmail(ctx: Ctx, formData: FormData): Promise<HelpOpResult> {
  const { admin, person, fail } = ctx;
  const newEmail = cleanNewEmail(formData.get('new_email'));
  if (!newEmail) return fail('email_invalid');

  const current = await signInEmail(admin, person.user_id);
  if (!current.ok) return fail('account_unread');
  const oldEmail = current.email;
  if (!oldEmail) return fail('no_email');
  if (oldEmail.toLowerCase() === newEmail) return fail('email_same');

  // Another account on that address would make the change fail at confirm time — say so now.
  const { rows: taken, error: takenErr } = await rowsAtAddress(
    admin.from('users').select('user_id, email').neq('user_id', person.user_id),
    'email',
    newEmail,
  );
  if (takenErr) return fail('account_unread');
  if (taken.length > 0) return fail('email_taken');

  // GoTrue records the pending change and hands back the NEW address's token; it sends no mail itself.
  const { data: link, error: linkErr } = await admin.auth.admin.generateLink({
    type: 'email_change_new',
    email: oldEmail,
    newEmail,
  });
  if (linkErr) return fail(/already|registered|exists/i.test(linkErr.message) ? 'email_taken' : 'email_link_failed');
  const tokenHash = link?.properties?.hashed_token;
  if (!tokenHash || !link?.user) return fail('email_link_failed');

  const confirmUrl = buildConfirmUrl({ appUrl: siteOrigin(), tokenHash, type: 'email_change', next: '/' });
  const sent = await sendEmail({
    to: newEmail,
    subject: 'Confirm your new Setnayan email',
    kind: 'admin_email_change',
    text: [
      `Our help team was asked to move your Setnayan account to this email.`,
      ``,
      `Open the link below to confirm it. It works once, on any device:`,
      ``,
      confirmUrl,
      ``,
      `Until you confirm, you still sign in with your old email.`,
      `If you didn't ask for this, ignore this email and nothing changes.`,
      ``,
      `—`,
      `Set na 'yan.`,
    ].join('\n'),
  });
  if (!sent.ok) return fail('email_send_failed');

  // The OLD address is told, with no link in it (ruling 9). Best-effort, after the answer.
  after(async () => {
    const told = await sendEmail({
      to: oldEmail,
      subject: 'Your Setnayan email is being changed',
      kind: 'admin_email_change_notice',
      text: [
        `Our help team was asked to change the email on your Setnayan account.`,
        ``,
        `A confirmation was sent to the new address. Once it is confirmed, you sign in with`,
        `the new email. Your events, orders and receipts do not change.`,
        ``,
        `If you didn't ask for this, reply to this email or write to our help desk.`,
        ``,
        `—`,
        `Set na 'yan.`,
      ].join('\n'),
    });
    if (!told.ok) console.error('[admin-help person] old-address notice did not send', told.reason);
  });

  await audit(admin, {
    action: 'person_email_change_sent',
    area: 'help',
    targetTable: 'users',
    targetId: person.user_id,
    actor: ctx.adminUserId,
    reason: ctx.reason,
    before: { email: oldEmail },
    after: { pending_email: newEmail, confirmed: false },
    metadata: { old_address_told: true },
  });

  revalidatePath(ctx.path);
  return saved(ctx, 'email_confirmation_sent');
}

// ── (10) Send sign-in link — to the person's OWN inbox ─────────────────────────────────────────────────────────────

async function sendSignInLinkOp(ctx: Ctx): Promise<HelpOpResult> {
  const { admin, person, fail } = ctx;
  const current = await signInEmail(admin, person.user_id);
  if (!current.ok) return fail('account_unread');
  const email = current.email;
  if (!email) return fail('no_email');

  const { data: link, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  const tokenHash = link?.properties?.hashed_token;
  if (error || !tokenHash) return fail('link_failed');

  const url = buildConfirmUrl({ appUrl: siteOrigin(), tokenHash, type: 'magiclink', next: '/' });
  const sent = await sendEmail({
    to: email,
    subject: 'Your Setnayan sign-in link',
    kind: 'admin_sign_in_link',
    text: [
      `Our help team sent you this link to sign in to Setnayan.`,
      ``,
      `It works once, on any device:`,
      ``,
      url,
      ``,
      `If you didn't ask for help signing in, you can ignore this email.`,
      ``,
      `—`,
      `Set na 'yan.`,
    ].join('\n'),
  });
  if (!sent.ok) return fail('link_send_failed');

  await audit(admin, {
    action: 'person_sign_in_link_sent',
    area: 'help',
    targetTable: 'users',
    targetId: person.user_id,
    actor: ctx.adminUserId,
    reason: ctx.reason,
    after: { sent_to_own_inbox: true },
  });

  revalidatePath(ctx.path);
  return saved(ctx, 'sign_in_link_sent');
}

// ── (11) Reset two-step sign-in ────────────────────────────────────────────────────────────────────────────────────

async function resetTwoStep(ctx: Ctx): Promise<HelpOpResult> {
  const { admin, person, fail } = ctx;
  const { data: listed, error } = await admin.auth.admin.mfa.listFactors({ userId: person.user_id });
  if (error || !listed) return fail('two_step_unread');
  const factors = listed.factors ?? [];
  // Nothing set: say so honestly, write nothing.
  if (factors.length === 0) return saved(ctx, 'two_step_none');

  const removed: string[] = [];
  const kept: string[] = [];
  for (const f of factors) {
    const { error: delErr } = await admin.auth.admin.mfa.deleteFactor({ id: f.id, userId: person.user_id });
    (delErr ? kept : removed).push(f.factor_type);
  }

  await audit(admin, {
    action: kept.length ? 'person_two_step_reset_partial' : 'person_two_step_reset',
    area: 'help',
    targetTable: 'users',
    targetId: person.user_id,
    actor: ctx.adminUserId,
    reason: ctx.reason,
    before: { factors: factors.map((f) => f.factor_type) },
    after: { removed, not_removed: kept },
  });

  if (removed.length > 0) {
    const current = await signInEmail(admin, person.user_id);
    const to = current.ok ? current.email : null;
    if (to) {
      after(async () => {
        const told = await sendEmail({
          to,
          subject: 'Your Setnayan two-step sign-in was reset',
          kind: 'admin_two_step_reset',
          text: [
            `Our help team removed the two-step sign-in on your Setnayan account, as asked.`,
            ``,
            `Sign in with your email and password, then set two-step sign-in up again from your profile.`,
            ``,
            `If you didn't ask for this, write to our help desk.`,
            ``,
            `—`,
            `Set na 'yan.`,
          ].join('\n'),
        });
        if (!told.ok) console.error('[admin-help person] two-step notice did not send', told.reason);
      });
    }
  }

  revalidatePath(ctx.path);
  if (kept.length > 0) return fail('two_step_partial');
  return saved(ctx, 'two_step_reset');
}

// ── (11) Merge a duplicate account — FILED here, run only after a second admin approves ────────────────────────────

async function requestMerge(ctx: Ctx, formData: FormData): Promise<HelpOpResult> {
  const { admin, person: keeper, fail } = ctx;
  const target = parseMergeTarget(formData.get('other_account'));
  if (!target) return fail('merge_target_invalid');

  const q = admin.from('users').select(PERSON_COLUMNS);
  const read = async () => {
    if (target.by === 'email') return rowsAtAddress(q, 'email', target.value);
    const { data, error } = await q.eq('public_id', target.value).limit(2);
    return { rows: data ?? [], error };
  };
  const { rows: found, error } = await read();
  if (error) return fail('account_unread');
  const rows = found as Person[];
  if (rows.length !== 1) return fail('merge_target_missing');
  const dup = rows[0] as Person;
  if (dup.user_id === keeper.user_id) return fail('merge_same');
  if (dup.is_internal || dup.deleted_at) return fail('merge_target_locked');
  if (keeper.suspended_at) return fail('merge_keeper_on_hold');
  if (!keeper.public_id) return fail('merge_file_failed');

  // One request per duplicate at a time.
  const { data: waiting, error: waitErr } = await admin
    .from('admin_approval_requests')
    .select('approval_id')
    .eq('action_type', MERGE_ACTION_TYPE)
    .eq('status', 'pending')
    .gt('expires_at', new Date().toISOString())
    .eq('target_user_id', dup.user_id)
    .limit(1);
  if (waitErr) return fail('merge_file_failed');
  if ((waiting ?? []).length > 0) return fail('merge_already_waiting');

  const payload: MergePayload = {
    keeper_user_id: keeper.user_id,
    keeper_public_id: keeper.public_id,
    duplicate_public_id: dup.public_id,
    reason: ctx.reason,
  };
  const dupLabel = dup.public_id ?? dup.email ?? dup.user_id;
  const rationale =
    `Merge ${dupLabel} into ${keeper.display_name ?? keeper.email ?? 'the kept account'} (${keeper.public_id}). ` +
    `Host and co-host seats move to the kept account; the duplicate is put on hold. ` +
    `Orders, payments and receipts stay with the person who paid. Reason: ${ctx.reason}`;
  const { data: filed, error: fileErr } = await admin
    .from('admin_approval_requests')
    .insert({
      action_type: 'approve_account_merge',
      target_user_id: dup.user_id,
      rationale: rationale.slice(0, 2000),
      initiated_by: ctx.adminUserId,
      payload,
    })
    .select('approval_id, public_id')
    .maybeSingle();
  if (fileErr || !filed) return fail('merge_file_failed');

  await audit(admin, {
    action: 'person_merge_requested',
    area: 'help',
    targetTable: 'admin_approval_requests',
    targetId: dup.user_id,
    actor: ctx.adminUserId,
    reason: ctx.reason,
    after: { approval_id: filed.approval_id, keeper_user_id: keeper.user_id, status: 'pending' },
    metadata: { approval_public_id: filed.public_id ?? null },
  });

  revalidatePath(ctx.path);
  revalidatePath(recordPath(dup.user_id));
  revalidatePath('/admin/approvals');
  return saved(ctx, 'merge_requested');
}

// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
// EXECUTORS — called ONLY by the approvals dispatcher, after a DIFFERENT admin approved (the atomic claim in
// `approveRequest` and the table's four-eyes CHECK enforce that; these functions do not re-decide it). A throw rolls
// the request back to pending, so each one is safe to run again.
// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════

/** `approve_account_merge`: run the merge, then block the duplicate's sign-in the way Suspend does. */
export async function executeAccountMerge(
  admin: AdminClient,
  input: {
    duplicateUserId: string;
    payload: unknown;
    initiatedByAdminId: string;
    confirmingAdminId: string;
    approvalId: string | null;
  },
): Promise<void> {
  const p = readMergePayload(input.payload);
  if (!p) throw new Error('Merge request carries no account to keep');
  if (p.keeper_user_id === input.duplicateUserId) throw new Error('Both sides are the same account.');

  const { data: result, error } = await admin.rpc('admin_merge_duplicate_account', {
    p_duplicate: input.duplicateUserId,
    p_keeper: p.keeper_user_id,
  });
  if (error) throw new Error(mergeRefusalWords(error.message));

  // The database half is done (and re-runnable). The sign-in block is GoTrue's; a failure throws so the request goes
  // back to pending and approving it again finishes the job.
  const { error: banErr } = await admin.auth.admin.updateUserById(input.duplicateUserId, {
    ban_duration: banDurationFor(null, new Date()),
  });
  const revoked = await revokeAllSessions(input.duplicateUserId);

  await audit(admin, {
    action: 'person_accounts_merged',
    area: 'help',
    targetTable: 'users',
    targetId: input.duplicateUserId,
    actor: input.confirmingAdminId,
    reason: p.reason,
    after: result ?? null,
    metadata: {
      keeper_user_id: p.keeper_user_id,
      keeper_public_id: p.keeper_public_id,
      initiated_by: input.initiatedByAdminId,
      approval_id: input.approvalId,
      sign_in_blocked: !banErr,
      sessions_revoked: revoked.ok ? revoked.sessionsRevoked : null,
    },
  });

  revalidatePath(recordPath(input.duplicateUserId));
  revalidatePath(recordPath(p.keeper_user_id));
  revalidatePath('/admin/accounts');

  if (banErr) {
    throw new Error(
      `The seats moved and the duplicate is on hold, but its sign-in was not blocked (${banErr.message}). Approve again to finish.`,
    );
  }

  // The duplicate's own inbox is told. No link, and not the other account's address.
  const { data: dupAuth } = await admin.auth.admin.getUserById(input.duplicateUserId);
  const to = dupAuth?.user?.email ?? null;
  if (to) {
    after(async () => {
      const told = await sendEmail({
        to,
        subject: 'Your Setnayan accounts were joined',
        kind: 'admin_account_merge',
        text: [
          `Our help team joined this Setnayan account with your other account, as asked.`,
          ``,
          `Your events now live in the other account, so sign in with that account's email.`,
          `Orders, payments and receipts stay where they were.`,
          ``,
          `If you didn't ask for this, write to our help desk.`,
          ``,
          `—`,
          `Set na 'yan.`,
        ].join('\n'),
      });
      if (!told.ok) console.error('[admin-help person] merge notice did not send', told.reason);
    });
  }
}

/**
 * `approve_comp_grant` with `kind: 'customer_comp'` (ruling 13): a customer comp worth more than the § 9.1 limit,
 * filed by `issueCompGrant`, is granted HERE and only here — `granted_by` the admin who asked, `approved_by` the one
 * who approved.
 */
export async function executeCustomerCompGrant(
  admin: AdminClient,
  input: { payload: unknown; initiatedByAdminId: string; confirmingAdminId: string; approvalId: string | null },
): Promise<void> {
  const c = readCustomerCompPayload(input.payload);
  if (!c) throw new Error('Comp request carries no usable grant');

  const { data: target, error: targetErr } = await admin
    .from('users')
    .select('user_id, is_internal, deleted_at, email')
    .eq('user_id', c.user_id)
    .maybeSingle();
  if (targetErr) throw new Error(`Couldn’t read the person, so nothing was granted: ${targetErr.message}`);
  if (!target) throw new Error('The person no longer exists.');
  if (target.is_internal) throw new Error('Internal accounts (§ 10a) already carry a permanent grant.');
  if (target.deleted_at) throw new Error('The person’s account was erased.');
  if (c.expiry && new Date(c.expiry).getTime() < Date.now()) {
    throw new Error('The comp’s end date has passed while it waited. Reject it and give it again.');
  }

  let eventDisplayName: string | null = null;
  if (c.event_id) {
    const { data: hostRow, error: hostErr } = await admin
      .from('event_members')
      .select('event_id, events(display_name)')
      .eq('event_id', c.event_id)
      .eq('user_id', c.user_id)
      .eq('member_type', 'couple')
      .maybeSingle();
    if (hostErr) throw new Error(`Event host check failed: ${hostErr.message}`);
    if (!hostRow) throw new Error('They no longer host that event.');
    eventDisplayName =
      (hostRow as unknown as { events: { display_name: string } | null }).events?.display_name ?? null;
  }

  const { data: inserted, error: insertErr } = await admin
    .from('comp_grants')
    .insert({
      user_id: c.user_id,
      event_id: c.event_id,
      source: 'external_promo',
      scope: c.scope,
      scoped_skus: c.scoped_skus,
      expiry: c.expiry,
      retail_value_centavos: c.retail_value_centavos,
      rationale: c.rationale,
      granted_by: input.initiatedByAdminId,
      approved_by: input.confirmingAdminId,
    })
    .select('grant_id, public_id')
    .single();
  if (insertErr || !inserted) throw new Error(`Comp grant insert failed: ${insertErr?.message ?? 'no row'}`);

  await audit(admin, {
    action: 'issue_comp_grant',
    area: 'gifts_comps',
    targetTable: 'comp_grants',
    targetId: inserted.grant_id as string,
    actor: input.confirmingAdminId,
    reason: c.rationale,
    after: { grant_public_id: inserted.public_id, approved_by: input.confirmingAdminId },
    metadata: {
      target_user_id: c.user_id,
      event_id: c.event_id,
      scope: c.scope,
      scoped_skus_count: c.scoped_skus?.length ?? 0,
      retail_value_centavos: c.retail_value_centavos,
      expiry: c.expiry,
      granted_by: input.initiatedByAdminId,
      approval_id: input.approvalId,
      two_admin_approved: true,
    },
  });

  await emitNotification({
    userId: c.user_id,
    type: 'gift',
    title: 'A gift from the Setnayan team',
    body: compGiftNoticeBody({
      allServices: c.scope === 'all_services',
      serviceCount: c.scoped_skus?.length ?? 0,
      eventDisplayName,
      expiryIso: c.expiry,
    }),
    relatedUrl: c.event_id ? `/dashboard/${c.event_id}` : '/dashboard',
  });

  revalidatePath('/admin/users');
  revalidatePath('/admin/gifts');
  revalidatePath(recordPath(c.user_id));
}
