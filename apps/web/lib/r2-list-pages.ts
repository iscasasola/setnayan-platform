/**
 * lib/r2-list-pages.ts — the page loop behind `r2List` (lib/r2.ts), pure so a test drives it with fake pages.
 *
 * R2 answers a listing 1,000 keys at a time, in key order. This follows the continuation token until the caller's
 * ceiling, and says where it stopped:
 *
 *   · `startAfter` — begin after this key (S3 `StartAfter`, sent on the first page only; later pages ride the token).
 *     A key, unlike a continuation token, never expires, so a sweep can keep it between runs and resume there;
 *   · `lastKey` — the last key KEPT (null when nothing was listed). A caller that hit the ceiling passes it back as the
 *     next `startAfter`: anything dropped past the ceiling is listed again, never skipped;
 *   · `truncated` — something was dropped, or R2 says another page exists. Filling the ceiling exactly with nothing
 *     after it is NOT truncated (a folder of exactly `ceiling` objects was read in full).
 */

export type R2ListedObject = { key: string; size: number; lastModified: Date | null };

export type R2ListPage = {
  objects: R2ListedObject[];
  /** The token for the next page, or undefined when this was the last page. */
  nextToken: string | undefined;
};

export type R2ListResult = {
  objects: R2ListedObject[];
  truncated: boolean;
  lastKey: string | null;
};

export async function collectR2ListPages(
  fetchPage: (q: { continuationToken: string | undefined; startAfter: string | undefined }) => Promise<R2ListPage>,
  opts: { ceiling: number; startAfter?: string | null },
): Promise<R2ListResult> {
  const ceiling = Math.max(1, Math.floor(opts.ceiling));
  const startAfter = opts.startAfter ? opts.startAfter : undefined;
  const objects: R2ListedObject[] = [];
  let token: string | undefined;
  let first = true;

  do {
    const page = await fetchPage({ continuationToken: token, startAfter: first ? startAfter : undefined });
    first = false;
    objects.push(...page.objects);
    token = page.nextToken;

    if (objects.length >= ceiling) {
      const dropped = objects.length > ceiling;
      objects.length = Math.min(objects.length, ceiling);
      return { objects, truncated: dropped || Boolean(token), lastKey: objects.at(-1)?.key ?? null };
    }
  } while (token);

  return { objects, truncated: false, lastKey: objects.at(-1)?.key ?? null };
}
