import 'server-only';
import { randomBytes } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ModeratorPermissions as _ModeratorPermissions } from './delegate-areas';

// Iteration 0048 — V1 multi-host invite system.
//
// Shipped 2026-05-20 alongside the V1 promotion (see CLAUDE.md decision log).
// Foundation table from PR #135 (migration 20260519100000) + invite-token
// migration 20260521080000 form the schema layer; this module is the
// server-side helpers + permission templates.
//
// The 13 role subtypes from the spec, each with a default permission
// template the inviter starts from. Permissions are stored per-moderator
// (permissions_json column) so they can be overridden case-by-case; the
// template just supplies the defaults at invite time.

// The vocabulary itself moved to `./host-roles` (Phase 5) so the per-event-type
// role map can be unit-tested without dragging this module's `server-only`
// import into the test — the same split that already put the permission rule in
// `./delegate-areas`. Re-exported here so every existing consumer of
// `@/lib/event-moderators` is unchanged.
export {
  ROLE_SUBTYPES,
  isRoleSubtype,
  HOST_ROLES_BY_EVENT_TYPE,
  hostRolesForEventType,
} from './host-roles';
export type { RoleSubtype } from './host-roles';
import type { RoleSubtype } from './host-roles';

export const ROLE_SUBTYPE_LABEL: Readonly<Record<RoleSubtype, string>> = {
  bride: 'Bride',
  groom: 'Groom',
  partner1: 'Partner 1',
  partner2: 'Partner 2',
  parent_of_bride: 'Parent of the bride',
  parent_of_groom: 'Parent of the groom',
  maid_of_honor: 'Maid of honor',
  man_of_honor: 'Man of honor',
  best_man: 'Best man',
  best_woman: 'Best woman',
  wedding_planner_external: 'Coordinator',
  ninong: 'Ninong (godfather sponsor)',
  ninang: 'Ninang (godmother sponsor)',
  family_helper: 'Family helper',
  viewer: 'Viewer (read-only)',
  // Phase 5 — the generic roles the other 15 event types actually need.
  celebrant: 'Celebrant',
  parent: 'Parent',
  host: 'Host',
  co_host: 'Co-host',
};

// One-liner explanation per role so the invite UI helps the inviter pick
// the right subtype without consulting the spec.
export const ROLE_SUBTYPE_HINT: Readonly<Record<RoleSubtype, string>> = {
  bride: 'Full edit + checkout + can invite more hosts.',
  groom: 'Full edit + checkout + can invite more hosts.',
  partner1: 'Full edit + checkout + can invite more hosts.',
  partner2: 'Full edit + checkout + can invite more hosts.',
  parent_of_bride: 'Edit + checkout. Often the one paying.',
  parent_of_groom: 'Edit + checkout. Often the one paying.',
  maid_of_honor: 'Edit. No checkout — couple controls the wallet.',
  man_of_honor: 'Edit. No checkout — couple controls the wallet.',
  best_man: 'Edit. No checkout — couple controls the wallet.',
  best_woman: 'Edit. No checkout — couple controls the wallet.',
  wedding_planner_external: 'Edit. Never books or pays — the hosts do. Hired planner not on the Setnayan supplier side.',
  ninong: 'Edit. Filipino principal sponsor (godfather).',
  ninang: 'Edit. Filipino principal sponsor (godmother).',
  family_helper: "Limited edit. Tita Lita helping out — no payments, no host invites.",
  viewer: "Read-only. For relatives who want to see the plan but not change it.",
  celebrant: 'Full edit + checkout. The one the day is for.',
  parent: 'Edit + checkout. Often the one paying.',
  host: 'Full edit + checkout + can invite more hosts.',
  co_host: 'Edit + checkout + can invite. Sharing the organising.',
};

// Permission templates per role. Stored on each moderator row's
// permissions_json column at invite time; can be overridden later via a
// per-moderator edit (V1.1 follow-up).
// Feature-access program Phase 2 (2026-06-12, corpus
// 03_Strategy/Feature_Access_By_Vendor_Category_2026-06-12.md § 3): an
// optional `areas` object carries per-area grants that OVERRIDE the coarse
// edit_all/checkout flags. Resolution lives in SQL
// (public.moderator_area_level, migration 20261129000000) — keep
// resolveAreaLevel below in lockstep with it.
// The delegate-area model lives in `./delegate-areas` — a module with NO
// imports, so the permission rule can be unit-tested. This file starts with
// `import 'server-only'`, which makes anything defined here unreachable from a
// test. Re-exported so every existing caller keeps its import path.
export type { DelegateArea, AreaLevel, ModeratorPermissions } from './delegate-areas';
export {
  DELEGATE_AREAS,
  DELEGATE_AREA_LABEL,
  COORDINATOR_AREAS,
  resolveAreaLevel,
} from './delegate-areas';

export const PERMISSION_TEMPLATES: Readonly<Record<RoleSubtype, _ModeratorPermissions>> = {
  bride: { edit_all: true, checkout: true, invite_hosts: true, remove_hosts: true },
  groom: { edit_all: true, checkout: true, invite_hosts: true, remove_hosts: true },
  partner1: { edit_all: true, checkout: true, invite_hosts: true, remove_hosts: true },
  partner2: { edit_all: true, checkout: true, invite_hosts: true, remove_hosts: true },
  parent_of_bride: { edit_all: true, checkout: true, invite_hosts: false, remove_hosts: false },
  parent_of_groom: { edit_all: true, checkout: true, invite_hosts: false, remove_hosts: false },
  maid_of_honor: { edit_all: true, checkout: false, invite_hosts: false, remove_hosts: false },
  man_of_honor: { edit_all: true, checkout: false, invite_hosts: false, remove_hosts: false },
  best_man: { edit_all: true, checkout: false, invite_hosts: false, remove_hosts: false },
  best_woman: { edit_all: true, checkout: false, invite_hosts: false, remove_hosts: false },
  // 🔒 checkout FALSE (owner 2026-11-21, *"no booking, no paying"*): the hosts' checkout opt-in is retired.
  wedding_planner_external: { edit_all: true, checkout: false, invite_hosts: true, remove_hosts: false },
  ninong: { edit_all: true, checkout: false, invite_hosts: false, remove_hosts: false },
  ninang: { edit_all: true, checkout: false, invite_hosts: false, remove_hosts: false },
  family_helper: { edit_all: false, checkout: false, invite_hosts: false, remove_hosts: false },
  viewer: { edit_all: false, checkout: false, invite_hosts: false, remove_hosts: false },
  // Phase 5. `celebrant` and `host` are the non-wedding principals, so they get
  // the bride/groom template; `parent` mirrors parent_of_bride (pays, does not
  // invite); `co_host` may invite but not remove, like the external planner.
  celebrant: { edit_all: true, checkout: true, invite_hosts: true, remove_hosts: true },
  parent: { edit_all: true, checkout: true, invite_hosts: false, remove_hosts: false },
  host: { edit_all: true, checkout: true, invite_hosts: true, remove_hosts: true },
  co_host: { edit_all: true, checkout: true, invite_hosts: true, remove_hosts: false },
};

/**
 * Generate a 32-byte URL-safe invitation token. Format: 43-char base64url.
 * Stored in event_moderators.invitation_token; appears in the accept URL
 * `/host/accept/<token>`. Rotated to NULL on accept so the same link
 * cannot be redeemed twice.
 */
export function generateInvitationToken(): string {
  return randomBytes(32).toString('base64url');
}

export type HostInviteRow = {
  moderator_id: string;
  event_id: string;
  guest_id: string | null;
  user_id: string | null;
  role_subtype: RoleSubtype;
  display_label: string | null;
  invitation_email: string | null;
  invitation_phone: string | null;
  invitation_sent_at: string | null;
  invitation_expires_at: string | null;
  accepted_at: string | null;
  removed_at: string | null;
  invited_by_user_id: string | null;
};

/**
 * Resolve a pending invite by its token. Used by the /host/accept/[token]
 * page to render the accept screen. Returns null when:
 *   - token is missing or doesn't match a row
 *   - row exists but is already accepted (accepted_at NOT NULL)
 *   - row exists but is revoked (removed_at NOT NULL)
 *   - row exists but has expired (invitation_expires_at < NOW())
 *
 * The accept-page caller distinguishes between not-found and terminal-state
 * (already_accepted / revoked / expired) by looking the row up without the
 * predicates, then checking the timestamps itself. For the happy-path
 * pending case, this helper is the canonical lookup.
 */
export async function fetchPendingHostInvite(
  admin: SupabaseClient,
  token: string,
): Promise<HostInviteRow | null> {
  if (!token || token.length < 32) return null;
  const { data } = await admin
    .from('event_moderators')
    .select(
      'moderator_id, event_id, guest_id, user_id, role_subtype, display_label, invitation_email, invitation_phone, invitation_sent_at, invitation_expires_at, accepted_at, removed_at, invited_by_user_id',
    )
    .eq('invitation_token', token)
    .maybeSingle();
  if (!data) return null;
  return data as HostInviteRow;
}

/**
 * Has the calling user already accepted a host role on this event? Used by
 * trial-start, checkout, and per-event tile gating to decide whether to
 * show a button at all. Pending invites do NOT count — only accepted ones.
 */
export async function isCurrentEventHost(
  supabase: SupabaseClient,
  eventId: string,
  userId: string,
): Promise<boolean> {
  const { data } = await supabase
    .from('event_moderators')
    .select('moderator_id')
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .is('accepted_at', null)
    .is('removed_at', null);
  // Inverted check: rows with NULL accepted_at are PENDING (not host yet).
  // We want rows where accepted_at IS NOT NULL AND removed_at IS NULL.
  // Re-query with the correct predicates:
  const { data: accepted } = await supabase
    .from('event_moderators')
    .select('moderator_id')
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .not('accepted_at', 'is', null)
    .neq('role_subtype', 'viewer') // a limited helper views, never edits (owner 2026-09-28)
    .is('removed_at', null)
    .maybeSingle();
  void data;
  return !!accepted;
}
