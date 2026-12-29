import { isHonoreeRole } from '@/lib/role-groups';
import type { GuestRole } from '@/lib/guests';

/** One event, with the first names on its list and its members. */
export type GivenCountRow = {
  event_id: string;
  estimated_pax: number | null;
  final_pax: number | null;
  guest_count_locked_at: string | null;
  guests: { guest_id: string; role: string | null }[] | null;
  event_members: { guest_id: string | null; member_type: string | null }[] | null;
};

/** Did nobody give a guest count? No number, no closed list, and only the hosts' own names (the people the day is for, and co-hosts). */
export function nobodyGaveACount(e: GivenCountRow): boolean {
  if (e.estimated_pax != null || e.final_pax != null || e.guest_count_locked_at != null) return false;
  const hosts = new Set((e.event_members ?? []).filter((m) => m.member_type === 'couple' && m.guest_id).map((m) => m.guest_id));
  return (e.guests ?? []).every((g) => isHonoreeRole(g.role as GuestRole) || hosts.has(g.guest_id));
}
