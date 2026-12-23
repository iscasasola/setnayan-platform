import type { SupabaseClient } from '@supabase/supabase-js';
import { cleanRoleName, isVendorDuty, type VendorDuty, type VendorRoleNames } from '@/lib/vendor-duties';

export type VendorTeamRole = 'owner' | 'admin' | 'agent' | 'viewer';

export const VENDOR_TEAM_ROLES: ReadonlyArray<VendorTeamRole> = [
  'owner',
  'admin',
  'agent',
  'viewer',
];

/**
 * Roles an admin may ASSIGN. `owner` is retired (multi-admin org model,
 * 2026-07-01) — a store is run by one or more peer admins, so the picker
 * never offers Owner. The `owner` enum value lingers only for legacy data.
 */
export const VENDOR_ASSIGNABLE_ROLES: ReadonlyArray<VendorTeamRole> = [
  'admin',
  'agent',
  'viewer',
];

/**
 * The roles in the supplier's plain words (simpler supplier dashboard, owner-APPROVED 2026-10-14: "team seats →
 * Helpers"; prototype SCREENS.helpers — Admin · runs the shop / Team member · own work / Helper · sees the schedule).
 * The keys stay the database's (`admin` / `agent` / `viewer`); only the words changed.
 */
export const VENDOR_TEAM_ROLE_LABEL: Record<VendorTeamRole, string> = {
  owner: 'Admin', // legacy rows surface as Admin
  admin: 'Admin',
  agent: 'Team member',
  viewer: 'Helper',
};

export const VENDOR_TEAM_ROLE_BLURB: Record<VendorTeamRole, string> = {
  owner: 'Runs the shop with you — team, plan and everything else.',
  admin: 'Runs the shop with you — team, plan and everything else.',
  agent: 'Works the services you give them; sees only their own work.',
  viewer: 'Sees the schedule and bookings; changes nothing.',
};

/** The one dropdown's options — "Admin · runs the shop" … in the order an admin reads them. */
export const VENDOR_TEAM_ROLE_PICK: ReadonlyArray<{ key: VendorTeamRole; label: string }> = [
  { key: 'admin', label: 'Admin · runs the shop' },
  { key: 'agent', label: 'Team member · own work' },
  { key: 'viewer', label: 'Helper · sees the schedule' },
];

/** Admin and the legacy `owner` value both count as the top management role. */
export function isVendorAdminRole(role: VendorTeamRole): boolean {
  return role === 'admin' || role === 'owner';
}

export type VendorTeamMemberRow = {
  vendor_team_member_id: string;
  public_id: string;
  vendor_profile_id: string;
  user_id: string;
  role: VendorTeamRole;
  /** The person's ONE supplier role (owner 19 Nov 2026, lib/vendor-duties.ts). `role` is the rank derived from it. */
  duty: VendorDuty;
  /** Where they work — a branch of this shop, or null = the main location (always null for Shop Manager / Marketing). */
  branch_id: string | null;
  team_label: string | null;
  created_at: string;
  updated_at: string;
  /** Paused (a smaller plan, owner 21 Nov) — on the team, out of the shop until a plan covers them. NULL = active. */
  deactivated_at?: string | null;
  /** Set when a smaller plan paused this seat (it comes back when a plan covers it). */
  paused_by_plan_at?: string | null;
};

export type VendorTeamMemberWithUser = VendorTeamMemberRow & {
  email: string | null;
  display_name: string | null;
};

const SELECT =
  'vendor_team_member_id,public_id,vendor_profile_id,user_id,role,duty,branch_id,team_label,created_at,updated_at,deactivated_at,paused_by_plan_at';

export async function fetchVendorTeam(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<VendorTeamMemberRow[]> {
  const { data, error } = await supabase
    .from('vendor_team_members')
    .select(SELECT)
    .eq('vendor_profile_id', vendorProfileId)
    .order('created_at', { ascending: true });
  if (error) throw new Error(`fetchVendorTeam failed: ${error.message}`);
  return (data ?? []) as VendorTeamMemberRow[];
}

/**
 * 🏷 THE SHOP'S OWN NAME FOR EACH ROLE (Team › Roles, owner 19 Nov 2026). No row = the fixed name. A refused read
 * THROWS — a caller that drew the fixed names instead would show a shop that renamed every role as if it never had.
 */
export async function fetchVendorRoleNames(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<VendorRoleNames> {
  const { data, error } = await supabase
    .from('vendor_role_names')
    .select('duty,display_name')
    .eq('vendor_profile_id', vendorProfileId);
  if (error) throw new Error(`fetchVendorRoleNames failed: ${error.message}`);
  const names: VendorRoleNames = {};
  for (const row of (data ?? []) as { duty: string; display_name: string }[]) {
    const name = cleanRoleName(row.display_name);
    if (isVendorDuty(row.duty) && name) names[row.duty] = name;
  }
  return names;
}

/**
 * Attach email + display_name to each team row. The membership rows live in
 * `vendor_team_members` (RLS-scoped to the team owner). The user-side
 * email/display_name live in `public.users` (Pattern A — owner-only). To
 * read another user's email we need the admin client; pass it in.
 */
export async function enrichTeamWithUsers(
  adminClient: SupabaseClient,
  members: VendorTeamMemberRow[],
): Promise<VendorTeamMemberWithUser[]> {
  if (members.length === 0) return [];
  const ids = Array.from(new Set(members.map((m) => m.user_id)));
  const { data, error } = await adminClient
    .from('users')
    .select('user_id,email,display_name')
    .in('user_id', ids);
  if (error) throw new Error(`enrichTeamWithUsers failed: ${error.message}`);
  const byId = new Map<string, { email: string | null; display_name: string | null }>();
  for (const u of data ?? []) {
    byId.set(u.user_id, { email: u.email, display_name: u.display_name });
  }
  return members.map((m) => ({
    ...m,
    email: byId.get(m.user_id)?.email ?? null,
    display_name: byId.get(m.user_id)?.display_name ?? null,
  }));
}

// ── Per-service agent assignment (Phase 2a) ───────────────────────────────

export type AssignableService = {
  vendor_service_id: string;
  category: string;
  is_active: boolean;
  /** The card's own name — Who works what names each service by it (owner 2026-11-14, item 9). */
  title?: string | null;
  /** The branch the card is filed under; null = the main location. */
  branch_id?: string | null;
};

/** The vendor's own services — the assignable set for agent scoping. */
export async function fetchAssignableServices(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<AssignableService[]> {
  const { data, error } = await supabase
    .from('vendor_services')
    .select('vendor_service_id,category,is_active,title,branch_id')
    .eq('vendor_profile_id', vendorProfileId)
    .order('category', { ascending: true });
  if (error) throw new Error(`fetchAssignableServices failed: ${error.message}`);
  return (data ?? []) as AssignableService[];
}

/**
 * 🏢 WHOLE BRANCH (owner 2026-11-14, SIMPLER SUPPLIER PLANS item 9) — map of vendor_team_member_id → the locations the
 * person works in full (`vendor_team_members.whole_branch_keys`: a branch id, or 'main'). The person's visible services
 * are still their `vendor_service_agents` rows; a database trigger adds the row for each card filed there later.
 */
export async function fetchWholeBranchKeys(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<Record<string, string[]>> {
  const { data, error } = await supabase
    .from('vendor_team_members')
    .select('vendor_team_member_id,whole_branch_keys')
    .eq('vendor_profile_id', vendorProfileId);
  if (error) throw new Error(`fetchWholeBranchKeys failed: ${error.message}`);
  const map: Record<string, string[]> = {};
  for (const row of (data ?? []) as { vendor_team_member_id: string; whole_branch_keys: string[] | null }[]) {
    if (row.whole_branch_keys && row.whole_branch_keys.length > 0) map[row.vendor_team_member_id] = row.whole_branch_keys;
  }
  return map;
}

/**
 * Map of vendor_team_member_id → assigned vendor_service_ids, scoped to this
 * vendor's own services (so a member's assignments from another vendor never
 * leak in). Used to pre-check the assignment boxes on the Team page.
 */
export async function fetchAgentServiceAssignments(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<Record<string, string[]>> {
  const services = await fetchAssignableServices(supabase, vendorProfileId);
  const serviceIds = services.map((s) => s.vendor_service_id);
  if (serviceIds.length === 0) return {};
  const { data, error } = await supabase
    .from('vendor_service_agents')
    .select('vendor_team_member_id,vendor_service_id')
    .in('vendor_service_id', serviceIds);
  if (error) throw new Error(`fetchAgentServiceAssignments failed: ${error.message}`);
  const map: Record<string, string[]> = {};
  for (const row of data ?? []) {
    const memberId = (row as { vendor_team_member_id: string }).vendor_team_member_id;
    const serviceId = (row as { vendor_service_id: string }).vendor_service_id;
    (map[memberId] ??= []).push(serviceId);
  }
  return map;
}

// ── Multi-admin org governance (2026-07-01) ───────────────────────────────

export type VendorAdminContext = {
  vendorProfileId: string;
  /** vendor_profiles.user_id — the store creator (free seat; seat-cap anchor). */
  founderUserId: string;
  tierState: string | null;
};

/**
 * Resolve the store the caller manages AS AN ADMIN. Team management, the
 * subscription buy, and the demotion-vote flow are all admin-gated, so every
 * one of those surfaces resolves through here. Returns null when the caller is
 * not an admin of THE SHOP THEY ARE STANDING IN (agents/viewers/non-vendors →
 * blocked).
 *
 * 🔀 2026-10-22: the store is the ACTIVE shop (`resolveActiveShop`,
 * `lib/active-shop.ts`), not the caller's oldest admin seat. Before, a person who
 * is admin of shop A and switched into shop B (where they are, say, an agent)
 * would have opened Team and managed A's people from B's pages. A refused shop
 * read denies (null) — this gates management, so an absence must block.
 */
export async function fetchAdminVendorContext(
  supabase: SupabaseClient,
  userId: string,
): Promise<VendorAdminContext | null> {
  const read = await readAdminVendorContext(supabase, userId);
  return read === 'unread' ? null : read;
}

/**
 * The honest twin of `fetchAdminVendorContext` for a SCREEN: `'unread'` when the shop or membership read was refused,
 * so the page can say "Couldn't load your team" instead of a role lock or a silent bounce (final check A5-G5-07).
 * Actions keep `fetchAdminVendorContext`, which fails closed.
 */
export async function readAdminVendorContext(
  supabase: SupabaseClient,
  userId: string,
): Promise<VendorAdminContext | null | 'unread'> {
  let activeShopId: string | null;
  try {
    // Lazy, like `resolveVendorRole`: the resolver reads the request's cookies and must stay out of client bundles.
    const { resolveActiveShopId } = await import('@/lib/active-shop');
    activeShopId = await resolveActiveShopId(supabase, userId);
  } catch {
    return 'unread';
  }
  if (!activeShopId) return null;
  const { data: membership, error: membershipError } = await supabase
    .from('vendor_team_members')
    .select('vendor_profile_id, role, vendor_profiles!inner(user_id, tier_state)')
    .eq('vendor_profile_id', activeShopId)
    .eq('user_id', userId)
    .in('role', ['admin', 'owner'])
    .is('deactivated_at', null)
    .limit(1)
    .maybeSingle();
  if (membershipError) {
    console.error('[supabase-error] lib/vendor-team.ts · readAdminVendorContext', membershipError.message);
    return 'unread';
  }
  if (!membership) return null;
  // Supabase types an embedded FK as an array; normalize to a single row.
  const vpRaw = (membership as {
    vendor_profiles:
      | { user_id: string; tier_state: string | null }
      | { user_id: string; tier_state: string | null }[]
      | null;
  }).vendor_profiles;
  const vp = Array.isArray(vpRaw) ? vpRaw[0] : vpRaw;
  if (!vp) return null;
  return {
    vendorProfileId: (membership as { vendor_profile_id: string }).vendor_profile_id,
    founderUserId: vp.user_id,
    tierState: vp.tier_state ?? null,
  };
}

/**
 * 🧑‍🤝‍🧑 WHO MAY RUN THE TEAM (owner 19 Nov 2026): a Shop Manager (the whole shop — `fetchAdminVendorContext`), or a
 * Branch Manager (their branch, at or below their level). Null for every other role and for a refused read — this gates
 * management, so an absence must block. The database holds the same line (`vendor_team_members_branch_manager_manage`).
 */
export type VendorTeamManagerContext = VendorAdminContext & {
  duty: Extract<VendorDuty, 'shop_manager' | 'branch_manager'>;
  /** The Branch Manager's branch (null = main); always null for a Shop Manager, who covers every branch. */
  branchId: string | null;
};

export async function fetchTeamManagerContext(
  supabase: SupabaseClient,
  userId: string,
): Promise<VendorTeamManagerContext | null> {
  const read = await readTeamManagerContext(supabase, userId);
  return read === 'unread' ? null : read;
}

/**
 * The honest twin of `fetchTeamManagerContext` for Team, Roles and Who gets new inquiries: `'unread'` on a refused
 * read, so a Shop Manager is told "Couldn't load your team · Try again", never shown a role lock or bounced home
 * (final check A5-G5-07). `null` still means "not a manager here". Actions keep the fail-closed reader above.
 */
export async function readTeamManagerContext(
  supabase: SupabaseClient,
  userId: string,
): Promise<VendorTeamManagerContext | null | 'unread'> {
  const admin = await readAdminVendorContext(supabase, userId);
  if (admin === 'unread') return 'unread';
  if (admin) return { ...admin, duty: 'shop_manager', branchId: null };
  let activeShopId: string | null;
  try {
    const { resolveActiveShopId } = await import('@/lib/active-shop');
    activeShopId = await resolveActiveShopId(supabase, userId);
  } catch {
    return 'unread';
  }
  if (!activeShopId) return null;
  const { data: seat, error } = await supabase
    .from('vendor_team_members')
    .select('vendor_profile_id, branch_id, vendor_profiles!inner(user_id, tier_state)')
    .eq('vendor_profile_id', activeShopId)
    .eq('user_id', userId)
    .eq('duty', 'branch_manager')
    .is('deactivated_at', null)
    .limit(1)
    .maybeSingle();
  if (error) {
    // Management is gated on this read: a refusal is 'unread' here and blocks (null) in `fetchTeamManagerContext`.
    console.error('[supabase-error] lib/vendor-team.ts · readTeamManagerContext', error.message);
    return 'unread';
  }
  if (!seat) return null;
  const vpRaw = (seat as {
    vendor_profiles:
      | { user_id: string; tier_state: string | null }
      | { user_id: string; tier_state: string | null }[]
      | null;
  }).vendor_profiles;
  const vp = Array.isArray(vpRaw) ? vpRaw[0] : vpRaw;
  if (!vp) return null;
  return {
    vendorProfileId: (seat as { vendor_profile_id: string }).vendor_profile_id,
    founderUserId: vp.user_id,
    tierState: vp.tier_state ?? null,
    duty: 'branch_manager',
    branchId: (seat as { branch_id: string | null }).branch_id ?? null,
  };
}

export type VendorAdminMotion = {
  motion_id: string;
  vendor_profile_id: string;
  target_user_id: string;
  target_member_id: string;
  kind: 'demote' | 'remove';
  new_role: VendorTeamRole;
  /** NULL once the proposing admin's account is deleted — the motion and
   *  everyone else's votes survive them (migration 20271210831005). */
  proposed_by: string | null;
  status: 'open' | 'executed' | 'rejected' | 'cancelled';
  created_at: string;
  resolved_at: string | null;
};

export type VendorAdminMotionVote = {
  motion_id: string;
  voter_user_id: string;
  approve: boolean;
};

/** Open peer-admin demotion/removal motions for a store + their votes. */
export async function fetchOpenAdminMotions(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<{ motions: VendorAdminMotion[]; votes: VendorAdminMotionVote[] }> {
  const { data: motions } = await supabase
    .from('vendor_admin_motions')
    .select(
      'motion_id,vendor_profile_id,target_user_id,target_member_id,kind,new_role,proposed_by,status,created_at,resolved_at',
    )
    .eq('vendor_profile_id', vendorProfileId)
    .eq('status', 'open')
    .order('created_at', { ascending: true });
  const list = (motions ?? []) as VendorAdminMotion[];
  if (list.length === 0) return { motions: [], votes: [] };
  const { data: votes } = await supabase
    .from('vendor_admin_motion_votes')
    .select('motion_id,voter_user_id,approve')
    .in(
      'motion_id',
      list.map((m) => m.motion_id),
    );
  return { motions: list, votes: (votes ?? []) as VendorAdminMotionVote[] };
}
