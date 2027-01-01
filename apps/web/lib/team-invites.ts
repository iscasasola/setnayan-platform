/**
 * A SHOP ASKS, THE PERSON SAYS YES OR NO — the words and the pure rules of a team invite (migration 20271407231904).
 *
 * Nobody joins a shop's team without their own yes. Until then there is no seat, so a waiting invite sees nothing. The
 * shop's answer never depends on whether the email has a Setnayan account: `SEND_REFUSALS` holds every answer but
 * "sent", and none of them speaks of an account.
 *
 * PURE — no network, no React.
 */
import {
  BRANCH_MANAGER_MAY_GIVE,
  VENDOR_CAPABILITY_WORDS,
  VENDOR_DUTY_MAY,
  isVendorDuty,
  type VendorCapability,
  type VendorDuty,
} from './vendor-duties';

export const teamInvitePath = (inviteId: string): string => `/claim/team/${inviteId}`;

/** What the shop reads after a landed invite — the same line with or without an account. */
export const INVITE_SENT_WORDS = 'Invite sent. They join when they say yes.';
/** What an Account Manager's invite leads to: without a client given to them, their pages are empty. */
export const GIVE_THEM_CLIENTS = 'They see only the clients you give them: add them to a service card, or open a client and pick who handles it.';

/** The same, for the role just given: an Account Manager opens only the clients given to them, so the shop reads how. */
export function inviteSentWords(role: string | undefined): string {
  return role === 'account_manager'
    ? `${INVITE_SENT_WORDS} ${GIVE_THEM_CLIENTS}`
    : INVITE_SENT_WORDS;
}

/** The name somebody without one types beside their yes, so the team and its clients don't read an email. */
export function cleanPersonName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const t = raw.replace(/\s+/g, ' ').trim().slice(0, 128);
  return t.length > 0 ? t : null;
}

/** Every other answer `vendor_team_invite_send` gives. */
export const SEND_REFUSALS: Readonly<Record<string, string>> = {
  not_allowed: 'You can’t give this role here. Ask a Shop Manager.',
  bad_email: 'That email address doesn’t look right. Check it and send again.',
  bad_branch: 'That branch isn’t one of your shop’s. Pick a branch from the list.',
  already_on_team: 'They are already on your team.',
  said_no: 'They said no. You can ask again 30 days after their answer.',
  email_limit: 'You sent this person 3 invites today. Try again tomorrow.',
  shop_limit: 'Your shop sent 20 invites today. Try again tomorrow.',
};
export const SEND_FAILED = 'The invite did not go out. Please try again.';

export const TAKE_BACK_REFUSALS: Readonly<Record<string, string>> = {
  joined: 'They already said yes. Remove them from the team instead.',
  over: 'This invite is already over.',
  not_found: 'This invite is no longer here.',
};
export const TAKE_BACK_FAILED = 'The invite was not taken back. Please try again.';

/** `j•••@gmail.com` — enough for its owner to know it, not enough to write to it. */
export function maskedEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at < 1) return '•••';
  return `${email.slice(0, 1)}•••${email.slice(at)}`;
}

/**
 * What the role opens, in words, from the one matrix every gate reads. Marketing may read the schedule and has no page
 * that shows one, so it isn't named; a Helper reads the chats too.
 */
export function whatTheRoleOpens(duty: VendorDuty): string[] {
  const may = VENDOR_DUTY_MAY[duty];
  const words = (Object.keys(VENDOR_CAPABILITY_WORDS) as VendorCapability[])
    .filter((c) => may.has(c) && !(duty === 'marketing' && c === 'schedule'))
    .map((c) => VENDOR_CAPABILITY_WORDS[c]);
  return duty === 'helper' ? [...words, 'the chats, to read'] : words;
}

/** What the shop reads when the invited person answered. */
export function inviteAnsweredWords(input: { joined: boolean; name: string | null; email: string; role: string }): { title: string; body: string } {
  // Their first name, else the address the shop itself typed.
  const who = input.name?.trim().split(/\s+/)[0] || input.email;
  return input.joined
    ? { title: `${who} joined your shop as ${input.role}.`, body: 'Open Team to see what they can do.' }
    : { title: `${who} said no to joining your shop.`, body: `You asked them to join as ${input.role}.` };
}

export type TeamInviteRow = {
  invite_id: string;
  email: string;
  duty: string;
  branch_id: string | null;
  status: string;
  expires_at: string;
};

export type ShopInvite = { id: string; email: string; duty: VendorDuty; branchId: string | null; state: 'waiting' | 'said_no' | 'no_answer'; until: string };

/** The rows the Team screen draws: waiting, said no, and no answer. A Branch Manager sees those they could have sent. */
export function shopInvites(
  rows: readonly TeamInviteRow[],
  manager: { duty: 'shop_manager' | 'branch_manager'; branchId: string | null },
  now: number,
): ShopInvite[] {
  const out: ShopInvite[] = [];
  for (const r of rows) {
    if (!isVendorDuty(r.duty)) continue;
    if (manager.duty === 'branch_manager' && (!BRANCH_MANAGER_MAY_GIVE.includes(r.duty) || r.branch_id !== manager.branchId)) continue;
    const over = Date.parse(r.expires_at) <= now;
    const state = r.status === 'waiting' ? (over ? 'no_answer' : 'waiting') : r.status === 'declined' ? 'said_no' : r.status === 'ended' ? 'no_answer' : null;
    if (!state) continue;
    // One line per person: a new invite replaces the old "No answer".
    if (state === 'no_answer' && out.some((o) => o.email === r.email)) continue;
    out.push({ id: r.invite_id, email: r.email, duty: r.duty, branchId: r.branch_id, state, until: r.expires_at });
  }
  return out;
}

type ReadsAName = { from(table: 'users'): { select(cols: string): { eq(col: string, v: string): { maybeSingle(): PromiseLike<{ data: unknown; error: unknown }> } } } };

/** An account without a name would stand on the team, and before the clients, as an email address. A failed read asks nothing. */
export async function hasNoName(db: unknown, userId: string): Promise<boolean> {
  const { data, error } = await (db as ReadsAName).from('users').select('display_name').eq('user_id', userId).maybeSingle();
  return !error && !!data && !(data as { display_name: string | null }).display_name?.trim();
}

/** The server's own check of the invited person's yes: the page asks for the name, and a press without it seats nobody. */
export async function yesWaitsForAName(db: unknown, press: { yes: boolean; mine: boolean; userId: string; typedName: string | null }): Promise<boolean> {
  return press.yes && press.mine && !press.typedName && (await hasNoName(db, press.userId));
}
