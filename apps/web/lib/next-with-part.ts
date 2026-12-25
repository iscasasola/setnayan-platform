/**
 * Where a sign-in is going, with the PART of the page the link named (`#docs`) put back on.
 *
 * A browser never sends `#…` to the server, so a signed-out visit to `/vendor-dashboard/profile#docs` reaches /login as
 * `next=/vendor-dashboard/profile` — and used to land on the page's top. The browser keeps the `#…` on /login's own
 * address, where this reads it. Only a plain name is taken: a sign-in link's `#access_token=…` or `#error=…` is not a
 * part of any page. The result still goes through `safeNext` on the server like every `next`.
 */
export function nextWithPart(next: string, hash: string): string {
  if (next === '/' || next.includes('#') || !/^#[A-Za-z][\w-]*$/.test(hash)) return next;
  return `${next}${hash}`;
}

/**
 * The address to write once the sign-in has landed on `next`, or null when there is nothing to put back. A server
 * action's redirect moves the page on WITHOUT the `#…` (Next.js leaves it out), so the closing sign-in page writes it.
 */
export function landedPart(next: string, here: { pathname: string; search: string; hash: string }): string | null {
  const [path, part] = next.split('#');
  return part && !here.hash && `${here.pathname}${here.search}` === path ? next : null;
}
