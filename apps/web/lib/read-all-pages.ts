/**
 * read-all-pages.ts — read EVERY row of a PostgREST query, and say whether it
 * got to the end.
 *
 * Moved here unchanged from `lib/verification-docs.ts` (which re-exports it, so
 * its callers and tests are untouched) when the supplier lists needed the same
 * proof: PostgREST caps what one request returns (Supabase's documented default
 * is 1000 rows, and the setting is project configuration no session can read),
 * and a capped read comes back LARGE, NON-EMPTY and `error: null` — a supplier
 * with 1,200 conversations would simply have been shown 1,000, with nothing on
 * screen to say so.
 *
 * 🔑 COMPLETENESS IS PROVED AGAINST THE SERVER'S EXACT COUNT, never inferred
 * from a short page — the full reasoning is the docblock above the re-export in
 * `lib/verification-docs.ts`. Pass `{ count: 'exact' }` on the query and hand
 * the count back as `total`; without it the read reports `complete: false`.
 */
export async function readAllPages(
  fetchPage: (
    from: number,
    to: number,
  ) => Promise<{ rows: unknown[] | null; error: string | null; total?: number | null }>,
  opts?: { pageSize?: number; maxPages?: number },
): Promise<{ rows: unknown[]; error: string | null; complete: boolean }> {
  const pageSize = Math.max(1, opts?.pageSize ?? 500);
  const maxPages = Math.max(1, opts?.maxPages ?? 200);
  const rows: unknown[] = [];
  let total: number | null = null;

  for (let page = 0; page < maxPages; page += 1) {
    // The next window starts at what has ACTUALLY been collected, never at
    // `page * pageSize`. That is what makes a server cap below `pageSize`
    // harmless instead of silent.
    const from = rows.length;
    const { rows: got, error, total: reported } = await fetchPage(from, from + pageSize - 1);
    if (error) return { rows, error, complete: false };
    if (typeof reported === 'number') total = reported;
    const batch = got ?? [];
    rows.push(...batch);
    // No count, no proof: every further page would be asked for nothing. One request, and it is said.
    if (total === null) return { rows, error: null, complete: false };
    if (rows.length >= total) return { rows, error: null, complete: true };
    // No progress and the count not reached: a cap of zero, or the table moved
    // under us. Either way this is not the end, and saying so is the point.
    if (batch.length === 0) return { rows, error: null, complete: false };
  }

  return { rows, error: null, complete: false };
}

/** Every page of a list, or of the part of it that belongs to these events. `null` = the whole list, as before. */
type PagedRead = { rows: unknown[]; error: string | null; complete: boolean };
export async function readAllPagesOfEvents(
  events: ReadonlySet<string> | null | undefined,
  read: (part: string[] | null) => Promise<PagedRead>,
): Promise<PagedRead> {
  if (!events) return read(null);
  const ids = [...events];
  const rows: unknown[] = [];
  for (let i = 0; i < ids.length; i += IN_LIST_CHUNK) {
    const got = await read(ids.slice(i, i + IN_LIST_CHUNK));
    rows.push(...got.rows);
    if (!got.complete) return { rows, error: got.error, complete: false };
  }
  return { rows, error: null, complete: true };
}

/**
 * How many ids go into one `in.(…)` list. The filter is a URL query string, and
 * measured against production on 2026-09-20 an `in.()` of 700 random UUIDs is
 * refused `400 Bad Request` by the gateway while 600 passes — so a supplier with
 * several hundred customers did not get a slow enrichment read, it got an ERROR
 * and every name/date on the list went blank. 100 ids ≈ 3.7 KB, far inside it.
 * Same number as `kinship-read-core.ts`'s ID_CHUNK, which met the same wall.
 */
export const IN_LIST_CHUNK = 100;

/**
 * Run one `.in(column, ids)` read per chunk of ids and merge the rows. The first
 * chunk that fails fails the whole read (a partial enrichment would silently
 * blank some rows and not others), and the error comes back for the caller to
 * log — nothing here swallows it.
 */
export async function readInChunks<Row>(
  ids: readonly string[],
  readChunk: (
    part: string[],
  ) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
  size: number = IN_LIST_CHUNK,
): Promise<{ rows: Row[]; error: { message: string } | null }> {
  const unique = [...new Set(ids.filter(Boolean))];
  const rows: Row[] = [];
  const step = Math.max(1, Math.floor(size));
  for (let i = 0; i < unique.length; i += step) {
    const { data, error } = await readChunk(unique.slice(i, i + step));
    if (error) return { rows, error };
    rows.push(...((data ?? []) as Row[]));
  }
  return { rows, error: null };
}

/** One page's answer, as PostgREST gives it with `{ count: 'exact' }`. */
type KeyedPage = { data: unknown[] | null; error: { message: string } | null; count?: number | null };

/**
 * Read EVERY row of a list that may CHANGE while it is read, page by page behind a unique key.
 *
 * `readAllPages` counts places: when a row before its place goes, the next page starts one too late and skips a row the
 * server still has. Here every page asks for the rows AFTER the last key it was given, so a row that stays is never
 * skipped. Order the query by `key`, filter `.gt(key, after)` when `after` is given, and pass `{ count: 'exact' }`: the
 * count is then what is left, and the page that carries all of it is the last one. An ordinary list is one request.
 *
 * `complete: false` = the end was not reached. The caller says so or stops; it never uses `rows` as the whole list.
 */
export async function readAllByKey<Row>(
  key: string & keyof Row,
  fetchPage: (after: string | null, size: number) => PromiseLike<KeyedPage>,
  opts?: { pageSize?: number; maxPages?: number },
): Promise<{ rows: Row[]; error: { message: string } | null; complete: boolean }> {
  const size = Math.max(1, opts?.pageSize ?? 1000);
  const maxPages = Math.max(1, opts?.maxPages ?? 200);
  const rows: Row[] = [];
  let after: string | null = null;
  for (let page = 0; page < maxPages; page += 1) {
    const { data, error, count } = await fetchPage(after, size);
    if (error) return { rows, error, complete: false };
    const batch = (data ?? []) as Row[];
    for (const r of batch) rows.push(r);
    if (typeof count !== 'number') return { rows, error: null, complete: false };
    if (batch.length >= count) return { rows, error: null, complete: true };
    const last = batch.at(-1)?.[key];
    if (typeof last !== 'string' || last === after) return { rows, error: null, complete: false };
    after = last;
  }
  return { rows, error: null, complete: false };
}

/** `readAllByKey` for a list of ids that may be too long for one address: one part of the ids at a time. */
export async function readAllByKeyFor<Row>(
  ids: readonly string[],
  key: string & keyof Row,
  fetchPage: (part: string[], after: string | null, size: number) => PromiseLike<KeyedPage>,
): Promise<{ rows: Row[]; error: { message: string } | null; complete: boolean }> {
  const unique = [...new Set(ids.filter(Boolean))];
  const rows: Row[] = [];
  for (let i = 0; i < unique.length; i += IN_LIST_CHUNK) {
    const part = unique.slice(i, i + IN_LIST_CHUNK);
    const read = await readAllByKey<Row>(key, (after, size) => fetchPage(part, after, size));
    for (const r of read.rows) rows.push(r);
    if (!read.complete) return { rows, error: read.error, complete: false };
  }
  return { rows, error: null, complete: true };
}
