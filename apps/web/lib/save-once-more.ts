/**
 * A save on a new account's own row, tried once more when it did not land: the write was refused, it threw, or it found
 * no row yet (the row is made by a trigger, and a write that matches nothing reports no error). The second answer is
 * returned as it is, for the caller to log. It never throws.
 */
export type SavedRows = { data: readonly unknown[] | null; error: { message: string; code?: string | null } | null };

const PAUSE_MS = 300;

export async function saveOnceMore(
  save: () => PromiseLike<SavedRows>,
  /** `noRowIsFine`: a write that may rightly match nothing (the row already holds it) is tried again only on an error. */
  { noRowIsFine = false, pause = () => new Promise<void>((resolve) => setTimeout(resolve, PAUSE_MS)) }: {
    noRowIsFine?: boolean;
    pause?: () => Promise<void>;
  } = {},
): Promise<SavedRows> {
  const landed = (r: SavedRows) => !r.error && (noRowIsFine || (r.data?.length ?? 0) > 0);
  const attempt = async (): Promise<SavedRows> => {
    try {
      return await save();
    } catch (err) {
      return { data: null, error: { message: err instanceof Error ? err.message : String(err) } };
    }
  };
  const first = await attempt();
  if (landed(first)) return first;
  await pause();
  const second = await attempt();
  return second.error || landed(second) ? second : { data: [], error: { message: 'no row was saved' } };
}
