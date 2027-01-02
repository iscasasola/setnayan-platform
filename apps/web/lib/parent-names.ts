/**
 * lib/parent-names.ts — THE PARENTS ON A CHRISTENING'S INVITATION (owner 2 Jan 2027, "Yes to all 10").
 *
 * Names a host types, kept with the event's other words (`events.print_details.parent_names`). A name here is only a name:
 * no guest, no host, no access, and it is never counted. Optional; with no name nothing is drawn.
 */
export const PARENT_NAMES_KEY = 'parent_names';
export const PARENT_NAMES_MAX = 4;
export const PARENT_NAME_MAX_LENGTH = 80;

/** One choice for the whole part, never one per name. */
export const PARENT_NAMES_AS = ['parents', 'guardians'] as const;
export type ParentNamesAs = (typeof PARENT_NAMES_AS)[number];
export type ParentNames = { as: ParentNamesAs; names: string[] };

/** Trimmed, one line each, empty boxes dropped. Nothing is added to a name. No name left = null. */
export function parentNamesFrom(raw: unknown): ParentNames | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const names = (Array.isArray(r.names) ? r.names : [])
    .filter((n): n is string => typeof n === 'string')
    .map((n) => n.replace(/\s+/g, ' ').trim().slice(0, PARENT_NAME_MAX_LENGTH).trim())
    .filter(Boolean)
    .slice(0, PARENT_NAMES_MAX);
  return names.length > 0 ? { as: r.as === 'guardians' ? 'guardians' : 'parents', names } : null;
}

/** The same, off the event's `print_details` as stored. */
export const parentNamesOf = (printDetails: unknown): ParentNames | null =>
  printDetails && typeof printDetails === 'object' ? parentNamesFrom((printDetails as Record<string, unknown>)[PARENT_NAMES_KEY]) : null;

/** The heading follows the count. */
export function parentNamesHeading({ as, names }: ParentNames): string {
  const one = names.length === 1;
  return as === 'guardians' ? (one ? 'Guardian' : 'Guardians') : one ? 'Parent' : 'Parents';
}
