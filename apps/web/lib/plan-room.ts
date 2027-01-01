/**
 * 🚪 HOW MANY KINDS OF BUSINESS THE PLAN STILL HAS ROOM FOR — read when the maker opens, so a shop is told when the
 * service is picked and not after the whole card is typed.
 *
 * The SAVE stays the rule (`commitVendorService` counts again). `taken` is counted the way the save counts it: the
 * families of the shop's cards and of its coverages. A room that could not be read is `null` and says nothing.
 */
export type PlanRoom = {
  /** How many kinds of business the plan covers. */
  covers: number;
  /** The ones already in use. */
  taken: string[];
  /** service → its kinds of business. A service that is not listed counts for none and is never held back. */
  kindsOf: Record<string, string[]>;
} | null;

/** "Your plan covers 1 kind of business." */
export function planCoversLine(covers: number): string {
  return `Your plan covers ${covers} ${covers === 1 ? 'kind' : 'kinds'} of business.`;
}

/** Does this service need a bigger plan? `alsoPicked` = services picked before it on the same screen. */
export function needsBiggerPlan(room: PlanRoom | undefined, service: string, alsoPicked: readonly string[] = []): boolean {
  if (!room) return false;
  const mine = room.kindsOf[service] ?? [];
  const taken = new Set([...room.taken, ...alsoPicked.flatMap((s) => room.kindsOf[s] ?? [])]);
  // The save's own two halves: a service whose kinds are all in use is never refused, even over the number.
  if (mine.every((k) => taken.has(k))) return false;
  mine.forEach((k) => taken.add(k));
  return taken.size > room.covers;
}

export function needsBiggerPlanLine(covers: number, label: string): string {
  return `${planCoversLine(covers)} ${label} needs a bigger plan.`;
}
