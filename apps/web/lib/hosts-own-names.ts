/**
 * 👥 THE HOSTS' OWN NAMES ON THEIR GUEST LIST: the people the day is for, and whoever runs it. They are on the list before
 * anybody was invited (a wedding's sign-up writes the couple), so alone they are no guest list and no guest count.
 */
export const HOSTS_OWN_ROLES = ['bride', 'groom', 'celebrant', 'host'] as const;

/** The same list as a PostgREST `in` value. */
export const HOSTS_OWN_ROLES_FILTER = `(${HOSTS_OWN_ROLES.join(',')})`;

/** Is this row one of the hosts' own names: by its role, or by the member it belongs to? */
export function isHostsOwnName(g: { guest_id: string; role: string | null }, hosts: { has(id: string): boolean }): boolean {
  return (HOSTS_OWN_ROLES as readonly string[]).includes(g.role ?? '') || hosts.has(g.guest_id);
}
