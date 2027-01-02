/**
 * lib/parent-names-merge.ts — TWO HOSTS TYPE THE PARENTS' NAMES AT ONCE (owner 18 Oct 2026, two hosts never overwrite each
 * other). The stored list has no empty boxes, so a place in it is not a box: each screen's change is read against the list
 * that screen started from (a name changed, taken off, or added), and then laid on what stands now.
 *
 * Names in different boxes both stay, also when both filled the first empty one. The same name changed by both: the later
 * save wins, and what it replaced is named (`was`) — never silent. The same when there is no room left.
 */
import { PARENT_NAMES_MAX, storedParentNames, type ParentNames } from './parent-names';

type Edits = { now: Array<string | null>; added: string[] };

/** What became of each name of `base` (null = taken off), and what is new. */
function editsOf(base: readonly string[], next: readonly string[]): Edits {
  const free = [...next];
  const kept = base.map((n) => {
    const at = free.indexOf(n);
    if (at < 0) return false;
    free.splice(at, 1);
    return true;
  });
  return { now: base.map((n, i) => (kept[i] ? n : (free.shift() ?? null))), added: free };
}

export function mergeParentNames(rawBase: unknown, rawMine: unknown, rawTheirs: unknown): { value: ParentNames | null; clashed: boolean; was: string[] } {
  const read = (v: unknown) => storedParentNames(v) ?? { as: 'parents' as const, names: [] };
  const [base, mine, theirs] = [read(rawBase), read(rawMine), read(rawTheirs)];
  const a = editsOf(base.names, mine.names);
  const b = editsOf(base.names, theirs.names);
  const was: string[] = [];
  let clashed = false;
  const names = base.names.flatMap((n, i) => {
    const [m, t] = [a.now[i]!, b.now[i]!];
    if (m === n || m === t) return t === null ? [] : [t];
    if (t !== n) {
      clashed = true;
      if (t !== null) was.push(t);
    }
    return m === null ? [] : [m];
  });
  const added = a.added.filter((n) => !b.added.includes(n));
  let theirsAdded = b.added;
  const room = Math.max(0, PARENT_NAMES_MAX - names.length - added.length);
  if (theirsAdded.length > room) {
    clashed = true;
    was.push(...theirsAdded.slice(room));
    theirsAdded = theirsAdded.slice(0, room);
  }
  const out = [...names, ...theirsAdded, ...added];
  // The same names in another order are no change from elsewhere: this screen's order stands.
  const same = JSON.stringify([...out].sort()) === JSON.stringify([...mine.names].sort());
  return { value: storedParentNames({ as: mine.as === base.as ? theirs.as : mine.as, names: same ? mine.names : out }), clashed, was };
}

/** The calm line, with the names this save replaced. */
export function noteWithWhatWas(note: string, was: readonly string[] | undefined): string {
  return was?.length ? `${note} ${was.map((n) => `“${n}”`).join(', ')} ${was.length === 1 ? 'was' : 'were'} there before.` : note;
}
