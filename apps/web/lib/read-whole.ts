import { readAllPages } from '@/lib/read-all-pages';

type Refusal = { message: string; code?: string };

/**
 * A list read to its END, in the shape a query answers with (`{ data, error }`), so a caller keeps its own answer to a
 * read that failed. One answer carries at most 1,000 rows and says nothing about the rest; here a list that is not whole
 * is an ERROR, never a shorter list. An ordinary list is one request.
 *
 * Hand over the query itself: `{ count: 'exact' }` on its select, and an order that ends in something unique — without
 * one, two pages may repeat a row and skip another.
 */
export async function readWhole<T>(
  list: () => { range: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: Refusal | null; count: number | null; status?: number }> },
): Promise<{ data: T[] | null; error: Refusal | null; status?: number }> {
  const refused: { error: Refusal | null; status?: number } = { error: null };
  const { rows, complete } = await readAllPages(
    async (from, to) => {
      const { data, error, count, status } = await list().range(from, to);
      Object.assign(refused, { error, status });
      return { rows: data, error: error?.message ?? null, total: count };
    },
    { pageSize: 1000 },
  );
  if (complete) return { data: rows as T[], error: null };
  // The refusal's own status goes with it: `withSchemaRetry` tells a blip from a refusal by it.
  return { data: null, error: refused.error ?? { message: 'the list was not read to its end' }, status: refused.error ? refused.status : undefined };
}
