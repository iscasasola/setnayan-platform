/**
 * Send changed setnayan.com pages to IndexNow (lib/indexnow.ts). Run by .github/workflows/indexnow.yml after each
 * production deploy; by hand: `npx tsx scripts/indexnow-submit.ts --hours 48 --dry-run`.
 *
 *   --since <ISO>   send pages whose sitemap lastmod is at or after this moment
 *   --hours <N>     …or within the last N hours (default 48 when --since is absent)
 *   --url <u>       also send this page (repeatable; a path like /our-story is fine)
 *   --dry-run       print what would be sent, send nothing
 *
 * Fails loud (exit 1) when the live key file is missing or wrong — sending with a key the engine cannot fetch is
 * a request it silently ignores, and a green run that changed nothing is the failure this repo keeps paying for.
 */
import {
  INDEXNOW_ENDPOINT,
  INDEXNOW_KEY,
  INDEXNOW_KEY_PATH,
  INDEXNOW_SITE,
  changedSince,
  indexNowBodies,
  ownUrls,
  readSitemapEntries,
} from '../lib/indexnow';

function args(argv: string[]) {
  const urls: string[] = [];
  let since: string | null = null;
  let hours: number | null = null;
  let dryRun = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') dryRun = true;
    else if (a === '--since') since = argv[++i] ?? null;
    else if (a === '--hours') hours = Number(argv[++i]);
    else if (a === '--url') urls.push(...(argv[++i] ?? '').split(/[\s,]+/));
  }
  const from = since && !Number.isNaN(Date.parse(since))
    ? new Date(since)
    : new Date(Date.now() - (hours && hours > 0 ? hours : 48) * 3_600_000);
  return { from, urls, dryRun };
}

async function text(url: string): Promise<string> {
  const res = await fetch(url, { headers: { 'User-Agent': 'setnayan-indexnow/1.0' } });
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
  return res.text();
}

async function main() {
  const { from, urls: named, dryRun } = args(process.argv.slice(2));

  const liveKey = (await text(`${INDEXNOW_SITE}${INDEXNOW_KEY_PATH}`)).trim();
  if (liveKey !== INDEXNOW_KEY) {
    console.error(`::error::${INDEXNOW_SITE}${INDEXNOW_KEY_PATH} does not serve the key (got ${JSON.stringify(liveKey.slice(0, 40))}).`);
    process.exit(1);
  }

  const index = readSitemapEntries(await text(`${INDEXNOW_SITE}/sitemap.xml`));
  const entries = [];
  for (const child of index) {
    try {
      entries.push(...readSitemapEntries(await text(child.loc)));
    } catch (e) {
      // One unreadable child must not hide the others' changes — but it is said, never swallowed.
      console.error(`::warning::skipped ${child.loc}: ${(e as Error).message}`);
    }
  }

  const urls = [...new Set([...changedSince(entries, from), ...ownUrls(named)])];
  console.log(`IndexNow · since ${from.toISOString()} · ${entries.length} sitemap pages read · ${urls.length} to send`);
  for (const u of urls.slice(0, 50)) console.log(`  ${u}`);
  if (urls.length > 50) console.log(`  … and ${urls.length - 50} more`);
  if (urls.length === 0 || dryRun) return;

  for (const body of indexNowBodies(urls)) {
    const res = await fetch(INDEXNOW_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(body),
    });
    // 200 = received · 202 = received, key check pending. Anything else is a refusal worth reading.
    if (res.status !== 200 && res.status !== 202) {
      console.error(`::error::IndexNow refused ${body.urlList.length} pages: HTTP ${res.status} ${await res.text()}`);
      process.exit(1);
    }
    console.log(`IndexNow accepted ${body.urlList.length} pages (HTTP ${res.status}).`);
  }
}

main().catch((e) => {
  console.error(`::error::${(e as Error).message}`);
  process.exit(1);
});
