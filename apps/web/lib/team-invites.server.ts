import 'server-only';
/**
 * TEAM INVITES — the server half (migration 20271407231904). The table is closed to every browser session, so these are
 * its only reader and writer. Callers check the manager (`fetchTeamManagerContext`) first; the database checks again.
 */
import { after } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { sendEmail } from '@/lib/email';
import { renderBrandedEmail } from '@/lib/email-template';
import { emitNotification } from '@/lib/notification-emit';
import { formatLongDate } from '@/lib/format-date';
import { manilaDayKey } from '@/lib/manila-clock';
import { fetchVendorRoleNames } from '@/lib/vendor-team';
import { isVendorDuty, roleOptionLabel, type VendorDuty } from '@/lib/vendor-duties';
import { SEND_FAILED, SEND_REFUSALS, TAKE_BACK_FAILED, TAKE_BACK_REFUSALS, inviteAnsweredWords, teamInvitePath, type TeamInviteRow } from '@/lib/team-invites';

/** The day it ends, on Manila's calendar. */
export const inviteEndsOn = (at: string): string => formatLongDate(manilaDayKey(at));

/**
 * Sends one invite. Returns the refusal to say, or null when it is on its way.
 *
 * 🔒 THE SHOP'S ANSWER IS READY BEFORE ANYBODY ASKS WHOSE EMAIL IT IS. The account lookup, the email and the bell notice
 * run in `after()`, once the answer has left, so neither its words nor its timing can tell the shop.
 */
export async function sendTeamInvite(input: {
  shopId: string;
  byUserId: string;
  email: string;
  duty: VendorDuty;
  branchId: string | null;
  teamLabel: string | null;
}): Promise<string | null> {
  const { data, error } = await createAdminClient().rpc('vendor_team_invite_send', {
    p_shop: input.shopId,
    p_user: input.byUserId,
    p_email: input.email,
    p_duty: input.duty,
    p_branch_id: input.branchId,
    p_team_label: input.teamLabel,
  });
  if (error) {
    logQueryError('sendTeamInvite', error, { shop: input.shopId });
    return SEND_FAILED;
  }
  const row = (Array.isArray(data) ? data[0] : data) as { result: string; invite_id: string | null } | null;
  if (row?.result !== 'sent' || !row.invite_id) return SEND_REFUSALS[row?.result ?? ''] ?? SEND_FAILED;
  const inviteId = row.invite_id;
  after(() => tellTheInvited(inviteId));
  return null;
}

/** After the shop has its answer: one email to the address, and a bell notice when that address has an account. */
async function tellTheInvited(inviteId: string): Promise<void> {
  try {
    const invite = await readTeamInvite(inviteId);
    if (invite === 'unread' || !invite || invite.status !== 'waiting') return;
    // Setnayan's own address, never the request's host: this link leaves the site.
    const url = `${process.env.NEXT_PUBLIC_APP_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? 'https://www.setnayan.com'}${teamInvitePath(inviteId)}`;
    const lines = [
      `${invite.shopName} on Setnayan asks you to join their team as ${invite.roleLabel}.`,
      `You join only if you say yes. You can also say no, or leave this email. The invite ends on ${inviteEndsOn(invite.expiresAt)}.`,
    ];
    await sendEmail({
      to: invite.email,
      subject: `${invite.shopName} asks you to join their team`,
      text: `${lines.join('\n\n')}\n\nSee the invite: ${url}`,
      html: renderBrandedEmail({
        heading: `${invite.shopName} asks you to join their team`,
        paragraphs: lines,
        ctaLabel: 'See the invite',
        ctaHref: url,
        footer: 'You’re receiving this because a shop on Setnayan typed this email address.',
      }),
      kind: 'shop_team_invite',
    });

    const { data: account, error } = await createAdminClient().from('users').select('user_id').eq('email', invite.email).maybeSingle();
    if (error) {
      logQueryError('tellTheInvited: account', error, { invite: inviteId }, 'graceful_degrade');
      return;
    }
    if (!account) return;
    await emitNotification({
      userId: account.user_id as string,
      type: 'shop_team_invite',
      title: `${invite.shopName} asks you to join their team`,
      body: `As ${invite.roleLabel}. You join only if you say yes.`,
      relatedUrl: teamInvitePath(inviteId),
    });
  } catch (e) {
    console.error('[team-invite] telling the invited person failed:', e);
  }
}

/**
 * After the invited person's answer is saved: a notice in the app to the shop's owner and to whoever sent the invite, if
 * that seat is still on the team. Never to the person who answered, no email, no phone notice. It can't stop the answer.
 */
export async function tellTheShopTheirAnswer(invite: TeamInvite, answeredBy: string, joined: boolean): Promise<void> {
  try {
    const admin = createAdminClient();
    const [shop, sent, person] = await Promise.all([
      admin.from('vendor_profiles').select('user_id').eq('vendor_profile_id', invite.shopId).maybeSingle(),
      admin.from('vendor_team_invites').select('invited_by').eq('invite_id', invite.id).maybeSingle(),
      admin.from('users').select('display_name').eq('user_id', answeredBy).maybeSingle(),
    ]);
    for (const r of [shop, sent, person]) if (r.error) logQueryError('tellTheShopTheirAnswer', r.error, { shop: invite.shopId }, 'graceful_degrade');
    const owner = (shop.data as { user_id: string | null } | null)?.user_id ?? null;
    const sender = (sent.data as { invited_by: string | null } | null)?.invited_by ?? null;
    const to = new Set(owner ? [owner] : []);
    if (sender && sender !== owner) {
      const seat = await admin.from('vendor_team_members').select('user_id').eq('vendor_profile_id', invite.shopId).eq('user_id', sender).is('deactivated_at', null).maybeSingle();
      if (seat.error) logQueryError('tellTheShopTheirAnswer: sender', seat.error, { shop: invite.shopId }, 'graceful_degrade');
      else if (seat.data) to.add(sender);
    }
    to.delete(answeredBy);
    const words = inviteAnsweredWords({ joined, name: (person.data as { display_name: string | null } | null)?.display_name ?? null, email: invite.email, role: invite.roleLabel });
    for (const userId of to) await emitNotification({ userId, type: 'shop_team_invite', ...words, relatedUrl: '/vendor-dashboard/team', inAppOnly: true, silent: true });
  } catch (e) {
    console.error('[team-invite] telling the shop failed:', e);
  }
}

/** Takes a waiting invite back. Returns the refusal to say, or null when the link is off. */
export async function takeBackTeamInvite(shopId: string, byUserId: string, inviteId: string): Promise<string | null> {
  const { data, error } = await createAdminClient().rpc('vendor_team_invite_take_back', { p_shop: shopId, p_user: byUserId, p_invite_id: inviteId });
  if (error) {
    logQueryError('takeBackTeamInvite', error, { shop: shopId });
    return TAKE_BACK_FAILED;
  }
  return data === 'taken_back' ? null : (TAKE_BACK_REFUSALS[String(data)] ?? TAKE_BACK_FAILED);
}

export type TeamInvite = {
  id: string;
  shopId: string;
  shopName: string;
  email: string;
  duty: VendorDuty;
  roleLabel: string;
  branchId: string | null;
  branchLabel: string | null;
  teamLabel: string | null;
  status: string;
  expiresAt: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isInviteId = (raw: unknown): raw is string => typeof raw === 'string' && UUID.test(raw);

/** One invite by its link. Null = there is none. `'unread'` = the read was refused, which is not a dead link. */
export async function readTeamInvite(inviteId: string): Promise<TeamInvite | null | 'unread'> {
  if (!isInviteId(inviteId)) return null;
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('vendor_team_invites')
    .select('invite_id, vendor_profile_id, email, duty, branch_id, team_label, status, expires_at, vendor_profiles(business_name), vendor_branches(branch_label)')
    .eq('invite_id', inviteId)
    .maybeSingle();
  if (error) {
    logQueryError('readTeamInvite', error, {});
    return 'unread';
  }
  if (!data || !isVendorDuty(data.duty)) return null;
  const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);
  const shop = one(data.vendor_profiles as unknown as { business_name: string | null } | null);
  const branch = one(data.vendor_branches as unknown as { branch_label: string | null } | null);
  const names = await fetchVendorRoleNames(admin, data.vendor_profile_id as string).catch(() => ({}));
  return {
    id: data.invite_id as string,
    shopId: data.vendor_profile_id as string,
    shopName: shop?.business_name?.trim() || 'A shop',
    email: data.email as string,
    duty: data.duty,
    roleLabel: roleOptionLabel(names, data.duty),
    branchId: (data.branch_id as string | null) ?? null,
    branchLabel: branch?.branch_label?.trim() || null,
    teamLabel: (data.team_label as string | null) ?? null,
    status: data.status as string,
    expiresAt: data.expires_at as string,
  };
}

/** The shop's own list, newest first. `null` = the read was refused; the screen says so and never "none waiting". */
export async function readShopInvites(shopId: string): Promise<TeamInviteRow[] | null> {
  const { data, error } = await createAdminClient()
    .from('vendor_team_invites')
    .select('invite_id, email, duty, branch_id, status, expires_at')
    .eq('vendor_profile_id', shopId)
    .in('status', ['waiting', 'declined', 'ended'])
    .order('created_at', { ascending: false });
  if (error) {
    logQueryError('readShopInvites', error, { shop: shopId }, 'graceful_degrade');
    return null;
  }
  return (data ?? []) as TeamInviteRow[];
}
