/**
 * IndexNow: tell Bing (and Yandex, Seznam, Naver — every engine that shares the protocol) the moment a page
 * changes, instead of waiting for the next crawl. Bing Webmaster's top recommendation for setnayan.com
 * (2026-12-05). Google does not use IndexNow; Search Console's "Request indexing" is its equivalent.
 *
 * Two halves:
 *   · the KEY, served at /indexnow-key.txt (app/indexnow-key.txt/route.ts). It is public by design: an
 *     engine fetches it to prove the sender controls the site. Not a secret — never put it in env.
 *   · the SENDER, scripts/indexnow-submit.ts, run by .github/workflows/indexnow.yml after every production
 *     deploy. It reads the live sitemaps and sends every page whose <lastmod> moved since the last send.
 *
 * Pure — no imports — so the sender runs with a bare `npx tsx` in CI, no install.
 */

export const INDEXNOW_KEY = '311b3e3dbbf661174f17ba0c784a00be'; // gitleaks:allow — public by design: Bing fetches it from /indexnow-key.txt
export const INDEXNOW_KEY_PATH = '/indexnow-key.txt';
export const INDEXNOW_SITE = 'https://www.setnayan.com';
export const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
/** The protocol's cap on one POST. */
export const INDEXNOW_MAX_URLS = 10_000;

export type SitemapEntry = { loc: string; lastmod: string | null };

const unescapeXml = (s: string) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

/** Every <url> or <sitemap> block in a sitemap or a sitemap index, with its lastmod when it has one. */
export function readSitemapEntries(xml: string): SitemapEntry[] {
  const out: SitemapEntry[] = [];
  for (const block of xml.match(/<(url|sitemap)>[\s\S]*?<\/\1>/g) ?? []) {
    const loc = block.match(/<loc>\s*([^<]+?)\s*<\/loc>/)?.[1];
    if (!loc) continue;
    const lastmod = block.match(/<lastmod>\s*([^<]+?)\s*<\/lastmod>/)?.[1] ?? null;
    out.push({ loc: unescapeXml(loc), lastmod });
  }
  return out;
}

/**
 * The pages to send: on our own host, with a lastmod at or after `since`. A page with no lastmod is left out —
 * sending every undated page on every deploy is the "submit everything" pattern IndexNow asks senders not to use.
 */
export function changedSince(entries: readonly SitemapEntry[], since: Date, site = INDEXNOW_SITE): string[] {
  const host = new URL(site).host;
  const picked = new Set<string>();
  for (const e of entries) {
    if (!e.lastmod) continue;
    const t = Date.parse(e.lastmod);
    if (Number.isNaN(t) || t < since.getTime()) continue;
    let u: URL;
    try {
      u = new URL(e.loc);
    } catch {
      continue;
    }
    if (u.host !== host) continue;
    picked.add(u.toString());
  }
  return [...picked];
}

/** Hand-named pages (a code change to a marketing page moves no lastmod): kept only if they are ours. */
export function ownUrls(urls: readonly string[], site = INDEXNOW_SITE): string[] {
  const host = new URL(site).host;
  const out = new Set<string>();
  for (const raw of urls) {
    const s = raw.trim();
    if (!s) continue;
    try {
      const u = new URL(s.startsWith('/') ? `${site}${s}` : s);
      if (u.host === host) out.add(u.toString());
    } catch {
      /* not a URL — skipped */
    }
  }
  return [...out];
}

export function indexNowBodies(urls: readonly string[], site = INDEXNOW_SITE) {
  const bodies = [];
  for (let i = 0; i < urls.length; i += INDEXNOW_MAX_URLS) {
    bodies.push({
      host: new URL(site).host,
      key: INDEXNOW_KEY,
      keyLocation: `${site}${INDEXNOW_KEY_PATH}`,
      urlList: urls.slice(i, i + INDEXNOW_MAX_URLS),
    });
  }
  return bodies;
}
