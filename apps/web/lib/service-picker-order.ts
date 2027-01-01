type Branch = { leaves: readonly { canonicalService: string }[] };

/** What the shop signed up for stands first: its group, and in it its category. The rest keeps the tree's own order. */
export function ownTradeFirst<P extends { branches: readonly Branch[] }>(tree: readonly P[], own: readonly string[]): P[] {
  const mine = (b: Branch) => b.leaves.some((l) => own.includes(l.canonicalService));
  const first = <T,>(list: readonly T[], is: (x: T) => boolean) => [...list.filter(is), ...list.filter((x) => !is(x))];
  return first(tree, (p) => p.branches.some(mine)).map((p) => ({ ...p, branches: first(p.branches, mine) }));
}
