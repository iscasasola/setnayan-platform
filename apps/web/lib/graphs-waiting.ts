import type { CardKey } from '@/app/vendor-dashboard/performance/_components/analytics-cards';
import { STORE_GRAPHS } from '@/lib/supplier-store';

/** The two graphs that compare the shop with others: each needs enough similar shops before it has anything to draw. */
export type WaitingGraph = 'bench' | 'price';

/** The picked graphs that are not drawn yet because there are too few similar shops. A refused read is not one of them. */
export function graphsWaiting(view: {
  bench: { show: boolean; unread: boolean; rows: unknown };
  price: { show: boolean; unread: boolean; positioned: unknown; emptyWhy: 'no_own_price' | 'no_data' | null };
}, picked: readonly CardKey[]): WaitingGraph[] {
  const waits: Record<WaitingGraph, boolean> = {
    bench: view.bench.show && !view.bench.unread && !view.bench.rows,
    price: view.price.show && !view.price.unread && !view.price.positioned && view.price.emptyWhy === 'no_data',
  };
  return (['bench', 'price'] as const).filter((k) => picked.includes(k) && waits[k]);
}

/** One plain line, or null when nothing waits. */
export function graphsWaitingLine(waiting: readonly WaitingGraph[]): string | null {
  if (waiting.length === 0) return null;
  const names = waiting.map((k) => `“${STORE_GRAPHS[k].title}”`).join(' and ');
  return `${names} ${waiting.length === 1 ? 'shows' : 'show'} when enough similar shops are on Setnayan.`;
}
