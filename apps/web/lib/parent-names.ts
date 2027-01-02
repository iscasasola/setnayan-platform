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

/** As STORED: trimmed, one line each, empty boxes dropped, nothing added to a name. "Guardians" stands before the first name is typed. */
export function storedParentNames(raw: unknown): ParentNames | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const names = (Array.isArray(r.names) ? r.names : [])
    .filter((n): n is string => typeof n === 'string')
    .map((n) => n.replace(/\s+/g, ' ').trim().slice(0, PARENT_NAME_MAX_LENGTH).trim())
    .filter(Boolean)
    .slice(0, PARENT_NAMES_MAX);
  const as = r.as === 'guardians' ? 'guardians' : 'parents';
  return names.length > 0 || as === 'guardians' ? { as, names } : null;
}

/** As READ: no name = no part. */
export function parentNamesFrom(raw: unknown): ParentNames | null {
  const p = storedParentNames(raw);
  return p && p.names.length > 0 ? p : null;
}

const heldIn = (printDetails: unknown): unknown =>
  printDetails && typeof printDetails === 'object' ? (printDetails as Record<string, unknown>)[PARENT_NAMES_KEY] : null;

/** The same, off the event's `print_details` as stored. */
export const parentNamesOf = (printDetails: unknown): ParentNames | null => parentNamesFrom(heldIn(printDetails));
/** The stored part, for the boxes and every writer that carries it. */
export const storedParentNamesOf = (printDetails: unknown): ParentNames | null => storedParentNames(heldIn(printDetails));

/** The heading follows the count. */
export function parentNamesHeading({ as, names }: ParentNames): string {
  const one = names.length === 1;
  return as === 'guardians' ? (one ? 'Guardian' : 'Guardians') : one ? 'Parent' : 'Parents';
}

/**
 * 👥 The boxes once another host's names came back with a save: each name keeps the box it is in, a new one takes the box
 * whose name it replaced, else an empty box, else the next one. The box being typed in (`typing`) is left alone unless its
 * own name was the one replaced, or there is no other room.
 */
export function parentNameBoxes(boxes: readonly string[], stands: readonly string[], typing: number | null = null): string[] {
  const left = [...stands];
  const out = boxes.map((n) => {
    const at = n ? left.indexOf(n) : -1;
    if (at < 0) return null;
    left.splice(at, 1);
    return n;
  });
  const put = (may: (i: number) => boolean) => {
    for (let i = 0; i < out.length && left.length > 0; i += 1) if (out[i] === null && may(i)) out[i] = left.shift()!;
  };
  put((i) => boxes[i] !== '');
  put((i) => i !== typing);
  while (left.length > 0 && out.length < PARENT_NAMES_MAX) out.push(left.shift()!);
  put(() => true);
  return out.map((n) => n ?? '');
}
