import 'server-only';
import { ACCOUNT_NAME_COLUMNS, accountPersonName, type AccountNameRow } from '@/lib/account-person-name';
import { createAdminClient } from '@/lib/supabase/admin';
import { withPickedDate } from '@/lib/event-anchor';
import { cache } from 'react';
import { randomBytes } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  isMissingRelationError,
  logQueryError,
} from '@/lib/supabase/error-detect';
import type { EventWithRole } from '@/lib/events';

/** The four values of the shipped `public.member_type` enum. */
type EventMemberType = EventWithRole['member_type'];

// Samahan (Communities) — lib layer for the minimal cut (PR-2 of 4).
// Spec: Samahan_Minimal_Build_Plan_2026-07-15.md §3 (spec corpus). Schema:
// migration 20270808218211_samahan_communities_foundation.sql.
//
// Idioms copied from lib/events.ts: React cache() on the shared fetch,
// graceful-degrade to []/null via isMissingRelationError + logQueryError,
// typed rows, admin client ONLY where RLS is deliberately in the way
// (cross-user display names + public token redemption).

// Kind taxonomy REMOVED (owner 2026-07-17: "there is no specific samahan —
// they just name the group"). A samahan is only a user-chosen name; the app
// never classifies it. Privacy by design: no structured affiliation field
// (the old 'parish' kind read as a religious-affiliation signal, RA 10173
// §3(l)-adjacent). Migration 20270819300000 drops the column.
export type CommunityRole = 'organizer' | 'member';

export type CommunityRow = {
  community_id: string;
  public_id: string;
  name: string;
  description: string | null;
  /** r2:// stored-asset ref for the group photo/logo, or null. */
  photo_url: string | null;
  archived: boolean;
  created_at: string;
};

export type CommunityWithRole = CommunityRow & {
  role: CommunityRole;
  member_count: number;
  /**
   * False when the member COUNT was refused — `member_count` is then 0 and
   * means nothing. Optional so the other builders of this type (the list
   * loaders, which count differently) are unaffected; a surface that STATES
   * the figure should check it.
   */
  member_count_measured?: boolean;
};

/**
 * Roster entry — display-safe fields ONLY (RA 10173 guardrail, plan §9).
 * `member_row_id` (the bigserial id) is the action target so organizer forms
 * never carry another user's auth UUID or email into the DOM.
 */
export type CommunityRosterEntry = {
  member_row_id: number;
  display_name: string;
  role: CommunityRole;
  joined_at: string;
  is_self: boolean;
};

export type CommunityEventRow = {
  event_id: string;
  display_name: string;
  event_type: string;
  event_date: string | null;
  archived: boolean;
  /**
   * The event's public address, needed to decide where an INVITED viewer's row
   * may go. `authenticated` holds a column-level SELECT grant on events.slug
   * (verified against prod 2026-08-13), so naming it here cannot reject the
   * query the way an ungranted column would.
   */
  slug: string | null;
  /**
   * When the event was planned — where its card sits in the group's chat (owner 2026-10-28, "GROUPS AS A CHATROOM":
   * a new event posts as a card). Granted to `authenticated` by the events column allow-list (20271007100000 denies
   * only the QR token and the Drive token). Optional: a row read without it simply posts no card.
   */
  created_at?: string | null;
};

type MembershipJoinRow = {
  role: CommunityRole;
  communities: CommunityRow | CommunityRow[] | null;
};

/**
 * Every (non-archived) community the signed-in user belongs to, with their
 * role and the member count. RLS scopes both reads to the caller's own
 * communities; `.eq('user_id', userId)` is defense-in-depth narrowing.
 * Wrapped in React cache() so the index page and any future layout consumer
 * share one round-trip per request (fetchUserEvents precedent).
 */
export const fetchUserCommunities = cache(
  async (
    supabase: SupabaseClient,
    userId: string,
  ): Promise<CommunityWithRole[]> => {
    const { data, error } = await supabase
      .from('community_members')
      .select(
        `role,
         communities:community_id (
           community_id, public_id, name, description, archived, created_at
         )`,
      )
      .eq('user_id', userId);

    if (error) {
      // Graceful-degrade-always (fetchUserEvents precedent — an empty list is
      // safer than crashing the launcher/index when the migration hasn't
      // reached this environment yet).
      logQueryError(
        'fetchUserCommunities',
        error,
        { user_id: userId },
        'graceful_degrade',
      );
      return [];
    }

    const rows = (data ?? []) as unknown as MembershipJoinRow[];
    const communities = rows
      .flatMap((row) => {
        const arr = Array.isArray(row.communities)
          ? row.communities
          : row.communities
            ? [row.communities]
            : [];
        return arr.map((c) => ({ ...c, role: row.role, member_count: 0 }));
      })
      .filter((c) => !c.archived)
      .sort((a, b) => a.name.localeCompare(b.name));

    if (communities.length === 0) return [];

    // Member counts — one grouped read over community_members. RLS lets a
    // member count only their own communities, which is exactly this set.
    const ids = communities.map((c) => c.community_id);
    const { data: memberRows, error: countError } = await supabase
      .from('community_members')
      .select('community_id')
      .in('community_id', ids);
    if (countError) {
      logQueryError(
        'fetchUserCommunities (member counts)',
        countError,
        { user_id: userId },
        'graceful_degrade',
      );
      return communities;
    }
    const counts = new Map<string, number>();
    for (const row of (memberRows ?? []) as Array<{ community_id: string }>) {
      counts.set(row.community_id, (counts.get(row.community_id) ?? 0) + 1);
    }
    return communities.map((c) => ({
      ...c,
      member_count: counts.get(c.community_id) ?? 0,
    }));
  },
);

/**
 * One community with the viewer's role + member count. Returns null when the
 * viewer is not a member (RLS hides the row) or on any read error — the space
 * page turns null into notFound(), which doubles as the membership gate.
 */
export async function fetchCommunity(
  supabase: SupabaseClient,
  communityId: string,
  userId: string,
): Promise<CommunityWithRole | null> {
  const read = await fetchCommunityMeasured(supabase, communityId, userId);
  return read.measured ? read.community : null;
}

/**
 * The ONE group read, telling a refusal from an answer (walk 8 Dec 2026, F6). `fetchCommunity` folds both into `null`,
 * which is right where an absence DENIES (create-event's `?samahan=`); the group page needs the difference, or a read
 * that failed is drawn as "this group does not exist" (`notFound()`).
 *   · `{ measured: false }` — a query was refused: say so, with Try again;
 *   · `{ measured: true, community: null }` — it answered: not a member, a bad id, or hidden (a real not-found).
 */
export async function fetchCommunityMeasured(
  supabase: SupabaseClient,
  communityId: string,
  userId: string,
): Promise<{ measured: false } | { measured: true; community: CommunityWithRole | null }> {
  const [{ data: community, error }, { data: selfRow, error: selfError }] =
    await Promise.all([
      supabase
        .from('communities')
        .select(
          'community_id, public_id, name, description, photo_url, archived, created_at',
        )
        .eq('community_id', communityId)
        .maybeSingle(),
      supabase
        .from('community_members')
        .select('role')
        .eq('community_id', communityId)
        .eq('user_id', userId)
        .maybeSingle(),
    ]);

  if (error || selfError) {
    logQueryError(
      'fetchCommunity',
      error ?? selfError,
      { community_id: communityId },
      'graceful_degrade',
    );
    return { measured: false };
  }
  if (!community || !selfRow) return { measured: true, community: null };

  const { count, error: countError } = await supabase
    .from('community_members')
    .select('id', { count: 'exact', head: true })
    .eq('community_id', communityId);
  if (countError) {
    logQueryError('fetchCommunity.memberCount', countError, { community_id: communityId }, 'graceful_degrade');
  }

  const found: CommunityWithRole = {
    ...(community as CommunityRow),
    role: (selfRow as { role: CommunityRole }).role,
    member_count: count ?? 0,
    // ADDITIVE, on purpose. `member_count` is a plain number read by nine
    // surfaces; widening it to `number | null` would ripple through all of them
    // for one headline. This flag rides alongside so the ONE page that states
    // the figure can decline to state it.
    //
    // 🔑 `count ?? 0` cannot tell "no members" from "we could not count" — and
    // the person reading this page is BY DEFINITION a member of it, so "0
    // members" is a number they can personally disprove.
    member_count_measured: !countError,
  };
  return { measured: true, community: found };
}

/**
 * The community's events — for a member. The person's own session must first
 * be able to read the COMMUNITY (its policy admits members only); then the few
 * columns a group's event row draws are read on the server.
 */
export async function fetchCommunityEvents(
  supabase: SupabaseClient,
  communityId: string,
): Promise<CommunityEventRow[]> {
  return (await readCommunityEvents(supabase, communityId)) ?? [];
}

/** A2-C14: the same read, said honestly — `null` = refused (the page says so), `[]` = answered with none. */
export async function readCommunityEvents(
  supabase: SupabaseClient,
  communityId: string,
): Promise<CommunityEventRow[] | null> {
  const member = await supabase.from('communities').select('community_id').eq('community_id', communityId).maybeSingle();
  if (!member.error && !member.data) return [];
  const { data, error } = member.error ? { data: null, error: member.error } : await createAdminClient()
    .from('events')
    .select('event_id, display_name, event_type, event_date, date_candidates, archived, slug, created_at')
    .eq('community_id', communityId)
    .order('event_date', { ascending: true, nullsFirst: false });
  if (error) {
    if (!isMissingRelationError(error)) {
      logQueryError(
        'fetchCommunityEvents',
        error,
        { community_id: communityId },
        'graceful_degrade',
      );
      return null;
    }
    return [];
  }
  // 📅 F-W3-30 (walk 13 Nov): an event made before the one-pick write was fixed holds its day as its only candidate —
  // read it as the date (`withPickedDate`, the reader half of the 2026-10-08 rule), never "TBD".
  return ((data ?? []) as Array<CommunityEventRow & { date_candidates?: string[] | null }>)
    .filter((e) => !e.archived)
    .map((e) => withPickedDate(e));
}

/**
 * The viewer's event memberships, BY member_type — which decides where each
 * Events-tab row may send them.
 *
 * 🔑 RLS IS A FLOOR, NOT A SCOPE. This read is scoped by `.eq('user_id', …)`,
 * so every row it returns really is the viewer's — but "is a member" was never
 * the question the caller needed answered. It used to return a bare Set of
 * event_ids with NO member_type filter, so an INVITED membership rendered the
 * row as a link into `/dashboard/[eventId]` — a shell that admits
 * member_type='couple' only (plus an accepted event_moderators row). The row
 * grew a hover arrow meaning "you can open this" and then 404'd them, while the
 * row for an event they are NOT on said the honest thing.
 *
 * Returning the member_type lets the caller ask lib/event-board.eventBoardHref
 * where this person may actually go, instead of re-deriving that answer here.
 *
 * ⚠ MODERATORS ARE NOT IN THIS MAP. An accepted `event_moderators` row also
 * opens the dashboard, and prod holds 3 of them, but they carry no
 * `event_members` row — so they were already absent from the old Set and are
 * absent from this one. That is a pre-existing wrong-but-safe state (they read
 * "ask an organizer" instead of getting a link), NOT a regression introduced
 * here, and it is named rather than quietly fixed: widening this read to a
 * second table is a different change with its own blast radius.
 *
 * ⚠ NOT A ZERO-CLAIM READ. An error degrades to an EMPTY map, which is
 * indistinguishable from "this viewer is on none of these events". Callers must
 * therefore never print a count of the viewer's memberships from this value.
 */
export async function fetchViewerEventMemberships(
  supabase: SupabaseClient,
  userId: string,
): Promise<Map<string, EventMemberType>> {
  const { data, error } = await supabase
    .from('event_members')
    .select('event_id, member_type')
    .eq('user_id', userId);
  if (error) {
    logQueryError(
      'fetchViewerEventMemberships',
      error,
      { user_id: userId },
      'graceful_degrade',
    );
    return new Map();
  }
  const byEvent = new Map<string, EventMemberType>();
  for (const r of (data ?? []) as Array<{
    event_id: string;
    member_type: EventMemberType;
  }>) {
    // A person can hold more than one membership row on one event. 'couple'
    // wins, because it is the door that opens onto more — the same precedent
    // mergeBoardMemberships sets on the events board.
    if (r.member_type === 'couple' || !byEvent.has(r.event_id)) {
      byEvent.set(r.event_id, r.member_type);
    }
  }
  return byEvent;
}

/**
 * The roster with cross-user display names. `users` RLS is Pattern A
 * (owner-only) — a member can't SELECT another member's users row — so the
 * NAME read goes through the admin client (resolvePrimaryHostEvent precedent:
 * "pass the admin client … RLS would otherwise hide the rows").
 *
 * Security posture:
 *   1. The caller's membership is verified with the USER-scoped client FIRST
 *      (the roster read below returns rows only for the caller's own
 *      communities anyway — belt and suspenders).
 *   2. The admin read selects ONLY (user_id → display_name). Never email.
 *   3. The returned entries carry NO auth UUIDs — actions target the
 *      bigserial member_row_id.
 */
export async function fetchCommunityRoster(
  supabase: SupabaseClient,
  admin: SupabaseClient,
  communityId: string,
  viewerId: string,
): Promise<CommunityRosterEntry[]> {
  return (await readCommunityRoster(supabase, admin, communityId, viewerId)) ?? [];
}

/** A2-C14: the roster, said honestly — `null` = refused, never an empty roster with no "(you)" and no Leave. */
export async function readCommunityRoster(
  supabase: SupabaseClient,
  admin: SupabaseClient,
  communityId: string,
  viewerId: string,
): Promise<CommunityRosterEntry[] | null> {
  const { data: memberRows, error } = await supabase
    .from('community_members')
    .select('id, user_id, role, joined_at')
    .eq('community_id', communityId)
    .order('joined_at', { ascending: true });
  if (error) {
    logQueryError(
      'fetchCommunityRoster',
      error,
      { community_id: communityId },
      'graceful_degrade',
    );
    return null;
  }
  const rows = (memberRows ?? []) as Array<{
    id: number;
    user_id: string;
    role: CommunityRole;
    joined_at: string;
  }>;
  // Membership gate: RLS already returns 0 rows for a non-member; requiring
  // the viewer's own row in the result makes the gate explicit.
  if (!rows.some((r) => r.user_id === viewerId)) return [];

  const names = new Map<string, string>();
  const { data: nameRows } = await admin
    .from('users')
    .select(`user_id, ${ACCOUNT_NAME_COLUMNS}`)
    .in('user_id', [...new Set(rows.map((r) => r.user_id))]);
  for (const r of (nameRows ?? []) as Array<{ user_id: string } & AccountNameRow>) {
    const label = accountPersonName(r);
    if (label) names.set(r.user_id, label);
  }

  return rows.map((r) => ({
    member_row_id: r.id,
    display_name: names.get(r.user_id) ?? 'Member',
    role: r.role,
    joined_at: r.joined_at,
    is_self: r.user_id === viewerId,
  }));
}

/**
 * The community's standing invite token — organizer-only by RLS, so this read
 * uses the USER-scoped client and simply returns null for non-organizers.
 */
export async function fetchInviteToken(
  supabase: SupabaseClient,
  communityId: string,
): Promise<string | null> {
  const read = await readInviteToken(supabase, communityId);
  return read.measured ? read.token : null;
}

/**
 * A2-C14: the token, said honestly. `measured: false` = refused — the organizer is told it could not be read, never
 * "No active link — rotate", because rotating would kill a link that still works.
 */
export async function readInviteToken(
  supabase: SupabaseClient,
  communityId: string,
): Promise<{ measured: true; token: string | null } | { measured: false }> {
  const { data, error } = await supabase
    .from('community_invite_tokens')
    .select('token, revoked_at')
    .eq('community_id', communityId)
    .maybeSingle();
  if (error) {
    console.error('[supabase-error] communities: community_invite_tokens', error);
    return { measured: false };
  }
  if (!data) return { measured: true, token: null };
  const row = data as { token: string; revoked_at: string | null };
  return { measured: true, token: row.revoked_at ? null : row.token };
}

/**
 * 32-byte URL-safe standing invite token (43-char base64url) — same recipe as
 * generateInvitationToken in lib/event-moderators.ts. Unlike host invites the
 * token is NOT cleared on accept (it's a standing group link); rotation is
 * the kill switch.
 */
export function generateCommunityInviteToken(): string {
  return randomBytes(32).toString('base64url');
}

export type PendingCommunityInvite = {
  community_id: string;
  name: string;
  /** 🔌 A4-13: null when the count could not be read — never drawn as "0 members". */
  member_count: number | null;
};

export type CommunityInviteResolution =
  | { status: 'ok'; invite: PendingCommunityInvite }
  /** 🔌 A4-12: `unreadable` — a read failed; never "This invite link doesn't work". */
  | { status: 'not_found' | 'revoked' | 'expired' | 'archived' | 'unreadable' };

/**
 * Resolve a public invite token (admin client — the token IS the secret;
 * fetchPendingHostInvite precedent). Pre-join the page may show name + member
 * COUNT only — never member names (plan §9 no-roster-scraping rule).
 */
export async function fetchPendingCommunityInvite(
  admin: SupabaseClient,
  token: string,
): Promise<CommunityInviteResolution> {
  if (!token || token.length < 32) return { status: 'not_found' };

  const { data, error } = await admin
    .from('community_invite_tokens')
    .select('community_id, revoked_at, expires_at')
    .eq('token', token)
    .maybeSingle();
  if (error) return { status: 'unreadable' };
  if (!data) return { status: 'not_found' };
  const row = data as {
    community_id: string;
    revoked_at: string | null;
    expires_at: string | null;
  };
  if (row.revoked_at) return { status: 'revoked' };
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
    return { status: 'expired' };
  }

  const [{ data: community, error: communityError }, { count, error: countError }] = await Promise.all([
    admin
      .from('communities')
      .select('community_id, name, archived')
      .eq('community_id', row.community_id)
      .maybeSingle(),
    admin
      .from('community_members')
      .select('id', { count: 'exact', head: true })
      .eq('community_id', row.community_id),
  ]);
  if (communityError) return { status: 'unreadable' };
  if (!community) return { status: 'not_found' };
  const c = community as {
    community_id: string;
    name: string;
    archived: boolean;
  };
  if (c.archived) return { status: 'archived' };

  return {
    status: 'ok',
    invite: {
      community_id: c.community_id,
      name: c.name,
      member_count: countError ? null : (count ?? 0),
    },
  };
}

export type SamahanSecondDegreeEntry = {
  display_name: string;
  /** Names of the samahan(s) the viewer shares with this person. */
  via: string[];
  /** A representative community_members bigserial id — the SAFE action handle
   *  (fetchCommunityRoster rule: actions target member_row_id, never a UUID). */
  member_row_id: number;
  /** True when the viewer already has a (pending or confirmed) connection —
   *  the section then renders no Connect affordance. */
  known: boolean;
};

/**
 * The viewer's SECOND-DEGREE people — co-members of their samahans (owner
 * degree model 2026-07-17: connections + alaga + samahan GROUPS are first
 * degree; the people INSIDE those samahans are second degree). Security
 * posture mirrors fetchCommunityRoster:
 *   1. membership rows via the USER client — community_roster_member_read RLS
 *      already scopes to the caller's own communities;
 *   2. names via the admin client, (user_id → display_name) ONLY, never email;
 *   3. returned entries carry NO auth UUIDs.
 */
export async function fetchSamahanSecondDegree(
  supabase: SupabaseClient,
  admin: SupabaseClient,
  userId: string,
  /** User ids the viewer is already connected to (pending or confirmed) —
   *  computed by the caller when the connections flag is on; entries matching
   *  are marked `known` so the UI skips the Connect affordance. */
  knownUserIds: ReadonlySet<string> = new Set(),
): Promise<SamahanSecondDegreeEntry[]> {
  const communities = await fetchUserCommunities(supabase, userId);
  const active = communities.filter((c) => !c.archived);
  if (active.length === 0) return [];
  const nameById = new Map(active.map((c) => [c.community_id, c.name]));

  const { data, error } = await supabase
    .from('community_members')
    .select('id, community_id, user_id')
    .in('community_id', active.map((c) => c.community_id));
  if (error) {
    logQueryError('fetchSamahanSecondDegree', error, { user_id: userId }, 'graceful_degrade');
    return [];
  }

  const viaByUser = new Map<string, Set<string>>();
  const rowIdByUser = new Map<string, number>();
  for (const r of (data ?? []) as Array<{ id: number; community_id: string; user_id: string }>) {
    if (r.user_id === userId) continue;
    const via = viaByUser.get(r.user_id) ?? new Set<string>();
    const label = nameById.get(r.community_id);
    if (label) via.add(label);
    viaByUser.set(r.user_id, via);
    if (!rowIdByUser.has(r.user_id)) rowIdByUser.set(r.user_id, r.id);
  }
  if (viaByUser.size === 0) return [];

  const names = new Map<string, string>();
  const { data: nameRows } = await admin
    .from('users')
    .select(`user_id, ${ACCOUNT_NAME_COLUMNS}`)
    .in('user_id', [...viaByUser.keys()]);
  for (const r of (nameRows ?? []) as Array<{ user_id: string } & AccountNameRow>) {
    const label = accountPersonName(r);
    if (label) names.set(r.user_id, label);
  }

  return [...viaByUser.entries()]
    .map(([uid, via]) => ({
      display_name: names.get(uid) ?? 'Member',
      via: [...via].sort((a, b) => a.localeCompare(b)),
      member_row_id: rowIdByUser.get(uid) ?? 0,
      known: knownUserIds.has(uid),
    }))
    .sort((a, b) => a.display_name.localeCompare(b.display_name));
}

export type SamahanMessage = {
  message_id: string;
  author_name: string;
  is_self: boolean;
  body: string;
  created_at: string;
};

/**
 * Usapan messages for one samahan, oldest first (a chat reads downward).
 * Reads through the CALLER'S client so RLS scopes it to members; the admin
 * client resolves display names ONLY — the same split fetchCommunityRoster
 * uses, and for the same RA 10173 reason (never email, never an auth uuid).
 *
 * NULL = the read was REFUSED (2026-10-28, the chatroom): the chat is now the
 * whole group page, and a refused read returned as `[]` would draw "No one has
 * said anything yet" over a busy group — a failure that looks like emptiness.
 */
export async function fetchSamahanMessages(
  supabase: SupabaseClient,
  admin: SupabaseClient,
  communityId: string,
  viewerId: string,
): Promise<SamahanMessage[] | null> {
  const { data, error } = await supabase
    .from('samahan_messages')
    .select('message_id, user_id, body, created_at')
    .eq('community_id', communityId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) console.error('[supabase-error] lib/communities.ts · from:samahan_messages.select', error);
  if (error || !data) return null;
  const rows = (data as Array<{
    message_id: string;
    user_id: string;
    body: string;
    created_at: string;
  }>).slice().reverse();
  if (rows.length === 0) return [];

  const names = new Map<string, string>();
  const { data: nameRows } = await admin
    .from('users')
    .select(`user_id, ${ACCOUNT_NAME_COLUMNS}`)
    .in('user_id', [...new Set(rows.map((r) => r.user_id))]);
  for (const r of (nameRows ?? []) as Array<{ user_id: string } & AccountNameRow>) {
    const label = accountPersonName(r);
    if (label) names.set(r.user_id, label);
  }
  return rows.map((r) => ({
    message_id: r.message_id,
    author_name: names.get(r.user_id) ?? 'Member',
    is_self: r.user_id === viewerId,
    body: r.body,
    created_at: r.created_at,
  }));
}
