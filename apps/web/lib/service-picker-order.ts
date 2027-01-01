import type { PickerBranchView, PickerParentView } from '@/app/_components/service-picker';

/** What the shop signed up for stands first: its group, and in it its category. The rest keeps the tree's own order. */
export function ownTradeFirst(tree: readonly PickerParentView[], own: readonly string[]): PickerParentView[] {
  const mine = (b: PickerBranchView) => b.leaves.some((l) => own.includes(l.canonicalService));
  const first = <T,>(list: readonly T[], is: (x: T) => boolean) => [...list.filter(is), ...list.filter((x) => !is(x))];
  return first(tree, (p) => p.branches.some(mine)).map((p) => ({ ...p, branches: first(p.branches, mine) }));
}
