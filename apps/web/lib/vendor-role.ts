import { cache } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { NavGroup } from '@/app/_components/nav/types';
import type { VendorTeamRole } from '@/lib/vendor-team';
import type { ActiveShop } from '@/lib/active-shop';
import { DAY_ONLY_LOOKS, dutyMay, dutyOfRank, isVendorDuty, type VendorCapability, type VendorDuty } from '@/lib/vendor-duties';

/**
 * Vendor role helpers — the UI side of the multi-user vendor workspace.
 *
 * The DB backbone already exists: `vendor_team_members(role)` (enum
 * owner>admin>agent>viewer) + the `current_vendor_ids(min_role)` RLS helper.
 * This module resolves the current user's role for nav/role-aware rendering
 * and centralizes the Phase-1 policy of WHAT each role may see in the nav.
 *
 * SCOPE (Phase 1 — role-aware nav shell): owner/admin see the full dashboard;
 * agent/viewer see a reduced nav (Home/Overview only). Agents currently
 * resolve to NULL vendor data via the owner-only `fetchOwnVendorProfile`, so
 * no data is exposed — the per-service DATA scoping (agents see only their
 * assigned services + customers) + route guards land in Phase 2, where they
 * become load-bearing.
 */

const ROLE_RANK: Record<VendorTeamRole, number> = {
  owner: 4,
  admin: 3,
  agent: 2,
  viewer: 1,
};

/** owner/admin manage the whole vendor; agent/viewer are scoped members. */
export function canManageVendor(role: VendorTeamRole | null | undefined): boolean {
  return role === 'owner' || role === 'admin';
}

/**
 * Resolve the current user's role IN THE SHOP THEY ARE STANDING IN — the active shop from `resolveActiveShop`
 * (`lib/active-shop.ts`): the shop chosen in the avatar sheet, else the one they own, else their first seat.
 *
 * 🔀 2026-10-22: this used to be the login's HIGHEST role across every seat, so a helper who is admin in one shop
 * and viewer in another saw the admin nav in both, and an owner who switched into a shop they only help in kept
 * the owner nav there. It is now the role on the active shop, via {@link resolveVendorRoleForProfile} (whose legacy
 * founding-admin fallback is scoped to a shop this login OWNS). Returns null if the user has no shop — and when the
 * shop reads are refused, which denies (a reduced nav), never grants.
 *
 * Wrapped in React `cache()` (2026-07-01 perf): the vendor layout AND the page it renders both resolve the role in
 * the SAME request; `cache()` keyed on `(supabase, userId)` collapses the two into one set of reads.
 */
export const resolveVendorRole = cache(async (
  supabase: SupabaseClient,
  userId: string,
): Promise<VendorTeamRole | null> => {
  // Loaded lazily: two client components import this module for its pure nav helpers, and the resolver reads the
  // request's cookies — it must never be pulled into a client bundle.
  let active: ActiveShop | null;
  try {
    const { resolveActiveShop } = await import('@/lib/active-shop');
    active = await resolveActiveShop(supabase, userId);
  } catch {
    return null;
  }
  if (!active) return null;
  // ⚡ The resolver has already PROVEN whether this login owns the active shop (its `vendor_profiles` read is
  // `user_id = <this login>`), so the legacy founding-owner fallback below needs no second read of the same fact —
  // it was a trip in single file after the membership read on every supplier page (2026-10-23, Today 8 → 9 deep).
  return resolveVendorRoleForProfile(supabase, userId, active.vendorProfileId, { ownsIt: active.owned });
});

/**
 * Resolve the user's role ON A SPECIFIC vendor profile — the SCOPED companion to
 * {@link resolveVendorRole}.
 *
 * WHY this exists (money-integrity fix S1): the buy/unlock actions act on ONE
 * `vendorProfileId` (from fetchOwnVendorProfile) but gated on
 * `resolveVendorRole(user.id)`, which returns the user's GLOBAL-HIGHEST role
 * across EVERY vendor they sit on. A user who is only an agent/viewer on the
 * profile being acted on, but an owner/admin on some OTHER vendor, would pass the
 * global check and manage add-ons / unlock discounts on a shop they don't manage.
 * This scopes the role to the exact profile: membership rows for THIS
 * (user, vendor) only; the legacy founding-admin fallback is likewise scoped to a
 * vendor_profiles row this user OWNS. Returns null when the user has no role on
 * this specific profile. Mirrors resolveVendorRole's shape (not React-cache'd —
 * it is keyed by the extra profile arg and called at most once per action).
 */
export async function resolveVendorRoleForProfile(
  supabase: SupabaseClient,
  userId: string,
  vendorProfileId: string,
  /** Ownership already proven by the caller's own `vendor_profiles … user_id = userId` read (`resolveActiveShop`). */
  known?: { ownsIt: boolean },
): Promise<VendorTeamRole | null> {
  const { data: memberships } = await supabase
    .from('vendor_team_members')
    .select('role')
    .eq('user_id', userId)
    .eq('vendor_profile_id', vendorProfileId)
    .is('deactivated_at', null); // a paused seat carries no role

  const roles = (memberships ?? [])
    .map((m) => (m as { role: VendorTeamRole }).role)
    .filter((r): r is VendorTeamRole => r in ROLE_RANK);
  if (roles.length > 0) {
    return roles.sort((a, b) => ROLE_RANK[b] - ROLE_RANK[a])[0] ?? 'viewer';
  }

  // Legacy fallback: the founding owner of a vendor_profiles row with no
  // membership row is the founding admin — but ONLY for the profile they OWN.
  if (known) return known.ownsIt ? 'admin' : null;
  const { data: owned } = await supabase
    .from('vendor_profiles')
    .select('vendor_profile_id')
    .eq('vendor_profile_id', vendorProfileId)
    .eq('user_id', userId)
    .maybeSingle();
  return owned ? 'admin' : null;
}

/**
 * 🧑‍🤝‍🧑 THE PERSON'S ROLE AND WHERE THEY WORK, in the shop they are standing in (owner 19 Nov 2026 — six roles,
 * lib/vendor-duties.ts). The same active shop as {@link resolveVendorRole}; the founder with no seat row is the
 * Shop Manager (the same legacy fallback). Null = no shop, or a refused read — which denies, never grants.
 */
export type VendorStanding = { role: VendorTeamRole; duty: VendorDuty; branchId: string | null };

export const resolveVendorStanding = cache(async (
  supabase: SupabaseClient,
  userId: string,
): Promise<VendorStanding | null> => {
  let active: ActiveShop | null;
  try {
    const { resolveActiveShop } = await import('@/lib/active-shop');
    active = await resolveActiveShop(supabase, userId);
  } catch {
    return null;
  }
  if (!active) return null;
  return resolveVendorStandingForProfile(supabase, userId, active.vendorProfileId, { ownsIt: active.owned });
});

/** {@link resolveVendorStanding} for ONE named shop — the action-side companion, like {@link resolveVendorRoleForProfile}. */
export async function resolveVendorStandingForProfile(
  supabase: SupabaseClient,
  userId: string,
  vendorProfileId: string,
  known?: { ownsIt: boolean },
): Promise<VendorStanding | null> {
  const read = await readVendorStanding(supabase, userId, vendorProfileId, known);
  return read === 'unread' ? null : read;
}

/** The same answer, with a read that failed told apart from no seat at all: a page must not say one for the other. */
export async function readVendorStanding(
  supabase: SupabaseClient,
  userId: string,
  vendorProfileId: string,
  known?: { ownsIt: boolean },
): Promise<VendorStanding | null | 'unread'> {
  const { data, error } = await supabase
    .from('vendor_team_members')
    .select('role,duty,branch_id')
    .eq('user_id', userId)
    .eq('vendor_profile_id', vendorProfileId)
    .is('deactivated_at', null);
  if (error) {
    // A refused read denies (null) — and says why in the log, never silently.
    console.error('[supabase-error] lib/vendor-role.ts · resolveVendorStandingForProfile', error.message);
    return 'unread';
  }
  const rows = (data ?? []) as { role: VendorTeamRole; duty: string | null; branch_id: string | null }[];
  const best = rows
    .filter((r) => r.role in ROLE_RANK)
    .sort((a, b) => ROLE_RANK[b.role] - ROLE_RANK[a.role])[0];
  if (best) {
    // No role chosen yet: the rank says it. A role this app doesn't know is the least one, except for the owner.
    const known = isVendorDuty(best.duty) ? best.duty : best.duty && best.role !== 'owner' ? 'helper' : null;
    const duty = known ?? dutyOfRank(best.role);
    return { role: best.role, duty, branchId: best.branch_id ?? null };
  }
  let role: VendorTeamRole | null;
  if (rows.length > 0 || known) role = await resolveVendorRoleForProfile(supabase, userId, vendorProfileId, known);
  else {
    // No seat row: the founding owner of this shop, as in `resolveVendorRoleForProfile`.
    const owned = await supabase.from('vendor_profiles').select('vendor_profile_id').eq('vendor_profile_id', vendorProfileId).eq('user_id', userId).maybeSingle();
    if (owned.error) {
      console.error('[supabase-error] lib/vendor-role.ts · resolveVendorStandingForProfile (owner)', owned.error.message);
      return 'unread';
    }
    role = owned.data ? 'admin' : null;
  }
  return role ? { role, duty: dutyOfRank(role), branchId: null } : null;
}

/**
 * May this person do this, on this shop? The action-side gate for the six roles: a missing seat, an unread role and
 * an unknown role all answer NO (fail closed — the owner rule for every action).
 */
export async function mayOnProfile(
  supabase: SupabaseClient,
  userId: string,
  vendorProfileId: string,
  capability: VendorCapability,
): Promise<boolean> {
  const standing = await resolveVendorStandingForProfile(supabase, userId, vendorProfileId);
  return dutyMay(standing?.duty ?? null, capability);
}

/**
 * May this person see what a client pays — quotes, plans, payments, receipts, contracts, changes and refunds? One answer
 * for every page, message and file (`client_money`). An unread seat or an unknown role answers NO, and a page that hears
 * no leaves the part out: it is neither read nor said to have failed.
 */
export async function seesClientMoney(supabase: SupabaseClient, userId: string, vendorProfileId: string): Promise<boolean> {
  return (await clientMoneyAnswer(supabase, userId, vendorProfileId)) === 'yes';
}

const standingOnce = cache((supabase: SupabaseClient, userId: string, vendorProfileId: string) =>
  readVendorStanding(supabase, userId, vendorProfileId).catch((): 'unread' => 'unread'),
);

/**
 * {@link seesClientMoney}, with "the role could not be read" told apart. The door is shut on both; the words differ: an
 * owner whose role wasn't read must never read "your role doesn't", or a client without any payment (`RoleNotRead`).
 */
export async function clientMoneyAnswer(supabase: SupabaseClient, userId: string, vendorProfileId: string): Promise<'yes' | 'no' | 'unread'> {
  const standing = await standingOnce(supabase, userId, vendorProfileId);
  if (standing === 'unread') return 'unread';
  return dutyMay(standing?.duty ?? null, 'client_money') ? 'yes' : 'no';
}

/**
 * How far this person reads the shop's money when it is added up: `'shop'` = every client (the owner, a Shop Manager),
 * `'given'` = only the clients given to them (Account and Branch Manager), `'no'` = none, `'unread'` = the role could not
 * be read. Ask it BEFORE a read made with the server's rights: those see the whole shop, whoever is asking.
 */
export async function clientMoneyReach(supabase: SupabaseClient, userId: string, vendorProfileId: string): Promise<'shop' | 'given' | 'no' | 'unread'> {
  const standing = await standingOnce(supabase, userId, vendorProfileId);
  if (standing === 'unread') return 'unread';
  if (!standing || !dutyMay(standing.duty, 'client_money')) return 'no';
  return canManageVendor(standing.role) && dutyMay(standing.duty, 'all_clients') ? 'shop' : 'given';
}

/** What an action says back when the role could not be read: nothing was done, and it may be tried again. */
export const ROLE_NOT_READ_TRY_AGAIN = 'We couldn’t check your role just now, so nothing was sent. Please try again.';

/** Today, with the one line saying who opens clients (`AgentHome`). */
export const CLIENTS_CLOSED_HREF = '/vendor-dashboard?clients=closed';

/**
 * Are the shop's clients closed to this person's role — Marketing and Event Crew (no `clients`)? True only when the role
 * was read: an unread seat is not told "your role doesn't open this", and it sees no money either way (`seesClientMoney`).
 */
export async function clientsAreClosed(supabase: SupabaseClient, userId: string, vendorProfileId: string): Promise<boolean> {
  const standing = await standingOnce(supabase, userId, vendorProfileId);
  return standing !== null && standing !== 'unread' && !dutyMay(standing.duty, 'clients');
}

/**
 * Are the shop's event days closed to this person's role too — Marketing (neither `event_day` nor `clients`)? Event Crew
 * and a Helper keep the Hub. Only when the role was read, like {@link clientsAreClosed}.
 */
export async function shopDaysAreClosed(supabase: SupabaseClient, userId: string, vendorProfileId: string): Promise<boolean> {
  const standing = await standingOnce(supabase, userId, vendorProfileId);
  return standing !== null && standing !== 'unread' && !dutyMay(standing.duty, 'clients') && !dutyMay(standing.duty, 'event_day');
}

/** Is this person Event Crew here? Only when the role was read, like {@link clientsAreClosed}. */
export async function isEventCrewHere(supabase: SupabaseClient, userId: string, vendorProfileId: string): Promise<boolean> {
  const standing = await standingOnce(supabase, userId, vendorProfileId);
  return standing !== null && standing !== 'unread' && standing.duty === 'event_crew';
}

/**
 * Is this chat open to this person ONLY through a shop seat without `client_money`? For a door that a host, a
 * coordinator and a shop's seat all use (a chat's file, a receipt's link): whoever is on the event itself keeps what
 * that seat gives. A read that failed says yes, so the door stays shut.
 */
export async function onlyReadsAsShop(
  supabase: SupabaseClient,
  userId: string,
  vendorProfileId: string,
  eventId: string,
): Promise<boolean> {
  if (await seesClientMoney(supabase, userId, vendorProfileId)) return false;
  const [seat, onEvent] = await Promise.all([
    supabase
      .from('vendor_team_members')
      .select('user_id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('vendor_profile_id', vendorProfileId)
      .is('deactivated_at', null),
    supabase.rpc('current_couple_or_coordinator_event_ids'),
  ]);
  if (seat.error) console.error('[supabase-error] lib/vendor-role.ts · onlyReadsAsShop', seat.error.message);
  if (onEvent.error) console.error('[supabase-error] lib/vendor-role.ts · onlyReadsAsShop (event)', onEvent.error.message);
  if (!seat.error && (seat.count ?? 0) === 0) return false;
  const events = onEvent.error ? [] : ((onEvent.data ?? []) as unknown[]).map(String);
  return !events.includes(eventId);
}

/**
 * May this person CHANGE this client's booking — its contract, its completion, its price? For an action that writes with
 * the server's rights, where no row policy stands behind it. The same line the database draws for a client:
 * a Shop Manager reaches every client; a Branch or Account Manager reaches the clients given to them — the card they
 * hold, the chat they handle or cover, or the event (`client_is_open_to_me`, which skips a paused seat). A Helper sees
 * clients and changes nothing, so the `clients` capability alone is not enough — the seat must rank `agent`. A refused
 * read answers NO.
 */
export async function mayChangeClient(
  supabase: SupabaseClient,
  userId: string,
  vendorProfileId: string,
  eventId: string,
): Promise<boolean> {
  return (await clientChangeAnswer(supabase, userId, vendorProfileId, eventId)) === 'yes';
}

/** The same question with "could not be read" told apart from "no". Only 'yes' opens anything. */
async function clientChangeAnswer(supabase: SupabaseClient, userId: string, vendorProfileId: string, eventId: string): Promise<'yes' | 'no' | 'unread'> {
  const standing = await standingOnce(supabase, userId, vendorProfileId);
  if (standing === 'unread') return 'unread';
  if (!standing) return 'no';
  if (dutyMay(standing.duty, 'all_clients')) return 'yes';
  if (standing.role !== 'agent' || !dutyMay(standing.duty, 'clients')) return 'no';
  return clientOpenAnswer(supabase, vendorProfileId, eventId);
}

/** Said when somebody who only looks at a client reaches an action that changes it or writes to its hosts. */
export const CLIENT_ONLY_READ = 'You can look at this client. The Account Manager who has it, or a Shop Manager, does this.';
/** Said when the role could not be read: nothing was done, and it may work a moment later. */
export const ROLE_NOT_READ_NOTHING_SAVED = 'We couldn’t check your role just now, so nothing was saved. Please try again.';

/** Why this person may not change this client, in words; null when they may. For an action, before it writes anything. */
export async function clientChangeRefusal(supabase: SupabaseClient, userId: string, vendorProfileId: string, eventId: string): Promise<string | null> {
  const answer = await clientChangeAnswer(supabase, userId, vendorProfileId, eventId);
  return answer === 'yes' ? null : answer === 'unread' ? ROLE_NOT_READ_NOTHING_SAVED : CLIENT_ONLY_READ;
}

/** The same for asking the hosts for access: Event Crew given this event ask too — their Hub needs it. */
export async function accessAskRefusal(supabase: SupabaseClient, userId: string, vendorProfileId: string, eventId: string): Promise<string | null> {
  const refusal = await clientChangeRefusal(supabase, userId, vendorProfileId, eventId);
  return refusal === CLIENT_ONLY_READ && (await dayReach(supabase, userId, vendorProfileId, eventId)) ? null : refusal;
}

/** Why this person may not write the shop's forms and questions, in words; null when they may: the shop page's people, and whoever has clients. */
export async function shopFormsRefusal(supabase: SupabaseClient, userId: string, vendorProfileId: string): Promise<string | null> {
  const standing = await standingOnce(supabase, userId, vendorProfileId);
  if (standing === 'unread') return ROLE_NOT_READ_NOTHING_SAVED;
  if (standing && (dutyMay(standing.duty, 'shop_page') || (standing.role === 'agent' && dutyMay(standing.duty, 'clients')))) return null;
  return 'Your role doesn’t change the shop’s forms and questions. A Shop Manager does this.';
}

/**
 * The same for the shop's songs, its segments and My lines, as the database asks it (`shops_i_only_read`): the shop page's
 * people and whoever has clients; lines are also Event Crew's, who write them on the day, and not Marketing's. `tasks` is
 * "Do it tomorrow" on the shop's Today, which is one record for the whole shop.
 */
export async function shopListRefusal(supabase: SupabaseClient, userId: string, vendorProfileId: string, list: 'songs' | 'segments' | 'lines' | 'tasks'): Promise<string | null> {
  const standing = await standingOnce(supabase, userId, vendorProfileId);
  if (standing === 'unread') return ROLE_NOT_READ_NOTHING_SAVED;
  if (standing && standing.role !== 'viewer') return null;
  if (standing && dutyMay(standing.duty, list === 'lines' ? 'event_day' : 'shop_page')) return null;
  return `Your role doesn’t change the shop’s ${list}. A Shop Manager does this.`;
}

/** One client of one shop, asked of the database for the person signed in. */
export async function clientOpenAnswer(supabase: SupabaseClient, vendorProfileId: string, eventId: string): Promise<'yes' | 'no' | 'unread'> {
  const { data, error } = await supabase.rpc('client_is_open_to_me', {
    p_vendor_profile_id: vendorProfileId,
    p_event_id: eventId,
  });
  if (error) {
    console.error('[supabase-error] lib/vendor-role.ts · clientIsOpen', error.message);
    return 'unread';
  }
  return data === true ? 'yes' : 'no';
}

/** Does this seat open the clients and days it was given, and no other: an Account or Branch Manager, Event Crew. */
function worksGivenClients(standing: VendorStanding): boolean {
  return standing.role === 'agent' || standing.duty === 'event_crew';
}

/**
 * IS THIS CLIENT OPEN TO THIS PERSON, IN THIS SHOP — the one question every page, download and action of a client asks
 * before it reads anything of the shop's with the server's rights. `get_vendor_event_brief` answers for the PERSON, over
 * all their shops; what a page then reads is ONE shop's, so the shop they stand in is asked by name.
 * `'not_theirs'` = a teammate's client (`ClientNotOpen` says who can open it); `'unread'` = it could not be told, and is
 * said as that, never as "not your client".
 */
export async function clientOfThisShop(
  supabase: SupabaseClient,
  userId: string,
  vendorProfileId: string,
  eventId: string,
): Promise<'open' | 'not_theirs' | 'unread'> {
  const standing = await standingOnce(supabase, userId, vendorProfileId);
  if (standing === 'unread') return 'unread';
  if (!standing) return 'not_theirs';
  if (!worksGivenClients(standing)) return 'open';
  const open = await clientOpenAnswer(supabase, vendorProfileId, eventId);
  return open === 'yes' ? 'open' : open === 'no' ? 'not_theirs' : 'unread';
}

/**
 * What may this person do on this event's DAY — the Hub and its photos? `change` = whoever may change the client
 * ({@link mayChangeClient}). `day` = Event Crew given this event by this shop, or a teammate of any role the shop
 * switched on for this one event (Hub, Crew): they do the day's work, and take away only what they added themselves.
 * Null = nothing: a Helper, Marketing, a paused seat, somebody else's event, or a read that was refused. The database
 * asks the same (`may_work_the_day`).
 */
export async function dayReach(
  supabase: SupabaseClient,
  userId: string,
  vendorProfileId: string,
  eventId: string,
): Promise<'change' | 'day' | null> {
  const read = await readDayReach(supabase, userId, vendorProfileId, eventId);
  return read === 'unread' ? null : read;
}

/** The same answer, with a read that failed told apart: a page must not say "your role only looks" for it. */
export async function readDayReach(
  supabase: SupabaseClient,
  userId: string,
  vendorProfileId: string,
  eventId: string,
): Promise<'change' | 'day' | null | 'unread'> {
  const standing = await readVendorStanding(supabase, userId, vendorProfileId);
  if (standing === 'unread') return 'unread';
  if (!standing) return null;
  if (dutyMay(standing.duty, 'all_clients')) return 'change';
  if (standing.role === 'agent') {
    const open = await clientOpenAnswer(supabase, vendorProfileId, eventId);
    return open === 'unread' ? 'unread' : open === 'yes' ? 'change' : null;
  }
  if (!dutyMay(standing.duty, 'event_day')) return switchedOnFor(supabase, userId, vendorProfileId, eventId);
  // `client_is_open_to_me` says yes to every active seat that is not an agent, so a crew seat is asked by its events.
  const { data, error } = await supabase.rpc('clients_given_to_me', { p_vendor_profile_id: vendorProfileId });
  if (error) {
    console.error('[supabase-error] lib/vendor-role.ts · readDayReach', error.message);
    return 'unread';
  }
  return Array.isArray(data) && data.includes(eventId) ? 'day' : null;
}

/** Did this shop switch this teammate on for this one event? Their own row, read under their own session. */
async function switchedOnFor(supabase: SupabaseClient, userId: string, vendorProfileId: string, eventId: string): Promise<'day' | null | 'unread'> {
  const { data, error } = await supabase
    .from('vendor_event_access_grants')
    .select('grant_id')
    .eq('vendor_profile_id', vendorProfileId)
    .eq('event_id', eventId)
    .eq('grantee_user_id', userId)
    .is('revoked_at', null)
    .limit(1);
  if (error) {
    console.error('[supabase-error] lib/vendor-role.ts · switchedOnFor', error.message);
    return 'unread';
  }
  return data && data.length > 0 ? 'day' : null;
}

/** Why this person may not change a list of this day, in words; null when they may. Asked by the day's own writes. */
export async function dayChangeRefusal(
  supabase: SupabaseClient,
  userId: string,
  vendorProfileId: string,
  eventId: string,
): Promise<string | null> {
  const reach = await readDayReach(supabase, userId, vendorProfileId, eventId);
  if (reach === 'unread') return ROLE_NOT_READ_NOTHING_SAVED;
  return reach === null ? DAY_ONLY_LOOKS : null;
}

/**
 * 🧭 WHAT EACH ROLE SEES IN THE BAR AND THE RAIL (owner 19 Nov 2026). The Shop Manager sees everything; the rest see
 * the destinations their work lives in. `overview` is Today — every role has a schedule. Keys are the sidebar's
 * spelling; the phone bar maps `profile` → `overview` through {@link canonicalVendorNavKey}.
 */
export const VENDOR_DUTY_NAV_KEYS: Record<VendorDuty, ReadonlySet<string> | 'all'> = {
  shop_manager: 'all',
  branch_manager: new Set(['overview', 'customers']),
  account_manager: new Set(['overview', 'customers']),
  // 🏷 Service cards goes where Shop goes (five tabs, owner 1 Dec 2026 — brief § 5 "Roles").
  marketing: new Set(['overview', 'services', 'shop', 'portfolio']),
  event_crew: new Set(['overview']),
  helper: new Set(['overview', 'customers']),
};

/** May this person see this nav key? With no role read, the shipped rank rule (fail closed for non-managers). */
export function navKeyVisibleTo(
  key: string,
  role: VendorTeamRole | null | undefined,
  duty?: VendorDuty | null,
): boolean {
  const canonical = canonicalVendorNavKey(key);
  if (duty && isVendorDuty(duty)) {
    const keys = VENDOR_DUTY_NAV_KEYS[duty];
    return keys === 'all' ? true : keys.has(canonical);
  }
  if (canManageVendor(role)) return true;
  return VENDOR_SCOPED_NAV_ITEM_KEYS.has(canonical);
}

/**
 * Nav item keys an agent/viewer may see. Owner/admin always see the full nav.
 * Phase 2b opened the agent's operational surfaces (Bookings / Messages) now
 * that per-customer RLS scoping is live. NOTE (2026-07-02): 'services' was
 * removed here when the Services editor was fully folded into My Shop (which is
 * owner/admin-only) — staff have no scoped services surface until My Shop, or a
 * dedicated staff services view, is opened to them.
 */
export const VENDOR_SCOPED_NAV_ITEM_KEYS: ReadonlySet<string> = new Set([
  'overview',
  // 5-page IA (2026-07-12): the booking pipeline + message threads both live
  // inside the My Customers hub now, so staff scope to that one destination
  // (its tabs carry Bookings + Messages; the hub's surfaces re-check role).
  'customers',
]);

/**
 * Bottom-nav tab keys an agent/viewer may see. Reroster 2026-07-01 to the
 * 6-tab proto-shell strip (Overview · Shop · Customers · Performance · Services
 * · On the Day). Agents keep Overview (their landing) + Services (they manage
 * their assigned services); the storefront/money/analytics tabs stay owner/admin
 * only until per-agent data scoping opens them in a later phase.
 */
export const VENDOR_SCOPED_BOTTOM_NAV_KEYS: ReadonlySet<string> = new Set([
  'profile', // the Overview tab (key kept as 'profile' for localStorage continuity)
  // 🔴 'customers' WAS MISSING — CTRL-B2 build 6, fixed 2026-09-22.
  // `VENDOR_SCOPED_NAV_ITEM_KEYS` has granted staff My Customers since the
  // 5-page IA landed on 2026-07-12, and this list was never updated with it.
  // The phone was the STRICTER of the two, so an agent or viewer on a phone had
  // no route to the one operational surface their role exists for — and none to
  // the day they were granted access to. On desktop the same person could see it.
  'customers',
  // 'services' retired 2026-07-02 — folded into owner/admin-only My Shop.
]);

/**
 * 🧑‍🔧 A HELPER'S BAR AND RAIL: Today · Clients, EVERY day (THE ONE BUILD, 8 Nov 2026 — the Hub left the bar, owner 7 Nov
 * *"remove hub"*). Until then a scoped teammate got a Hub tab on a day this shop had an event (owner 2026-10-21, item
 * 6); with no Hub tab for anyone, that door is now Today's next-event card and their client's Hub page — both already
 * scoped by the per-event grant (v92). The room `/vendor-dashboard/on-the-day` and its live console are unchanged and
 * gate the day, the fee and each module on their own. 🔒 supplier-bar-is-today-clients-shop-portfolio.test.ts
 */

/**
 * The ONE key the two scoped lists spell differently: the Overview destination
 * is `overview` in the sidebar and `profile` in the bottom nav, deliberately —
 * the tab key is pinned to `profile` for localStorage continuity. Declared here
 * so the guard can compare the two lists by MEANING rather than by string, and
 * so a future rename has one place to look.
 */
export const VENDOR_NAV_KEY_ALIASES: ReadonlyMap<string, string> = new Map([['profile', 'overview']]);

/** A bottom-nav key, as the sidebar would spell it. */
export function canonicalVendorNavKey(key: string): string {
  return VENDOR_NAV_KEY_ALIASES.get(key) ?? key;
}

/** Filter a vendor NavGroup[] down to what `role` may see; drops empty groups. */
export function filterVendorNavGroups(
  groups: NavGroup[],
  role: VendorTeamRole | null | undefined,
  /** The person's supplier role (six roles, owner 19 Nov 2026). Omitted = the rank rule alone. */
  duty?: VendorDuty | null,
): NavGroup[] {
  if (!duty && canManageVendor(role)) return groups;
  return groups
    .map((g) => ({
      ...g,
      items: g.items.filter((it) => navKeyVisibleTo(it.key, role, duty)),
    }))
    .filter((g) => g.items.length > 0);
}
