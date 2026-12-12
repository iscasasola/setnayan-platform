/**
 * check-theme-media-live.ts — is every theme picture and loop actually ON the public media bucket?
 *
 * The owner, 11 Dec 2026: *"themes need to work and load fast. no broken images please."* Five stills had never been
 * uploaded and the Maker's Theme cards drew them as broken pictures. The cards now fall back to the theme's own paper
 * (`components/still-over-swatch.tsx`), but a missing file is still a missing look. This HEADs every key the registry
 * names (`INVITE_THEMES[id].media` — the same keys `scripts/upload-theme-loops-to-r2.ts` uploads) and lists any that do
 * not answer 200. Network, so never in CI: the network-free half is `lib/a-theme-picture-never-shows-broken.test.ts`.
 *
 * ── HOW TO RUN (no credentials: the bucket is public) ──────────────────────
 *   cd apps/web
 *   pnpm theme-media:check                       # the public bucket (R2_PUBLIC_URL when set)
 *   pnpm theme-media:check https://<public-host> # another host
 *
 * Exit 0 when every file answers; 1 with the list when any is missing — then run the upload script.
 */
import { HUB_THEMES, themeMediaKey } from '../lib/invite-themes';

/** The media bucket's public r2.dev host — the same one the upload script's "Verify afterwards" line curls. */
const PUBLIC_BUCKET = 'https://pub-37d64fe618584c2981a88610a55dd439.r2.dev';
const base = (process.argv[2] ?? process.env.R2_PUBLIC_URL ?? PUBLIC_BUCKET).replace(/\/+$/, '');

type Row = { theme: string; key: string; status: number | string; bytes: string };

async function head(url: string, tries = 2): Promise<{ status: number | string; bytes: string }> {
  try {
    const r = await fetch(url, { method: 'HEAD', redirect: 'follow' });
    return { status: r.status, bytes: r.headers.get('content-length') ?? '?' };
  } catch (e) {
    if (tries > 1) return head(url, tries - 1);
    return { status: e instanceof Error ? e.message : 'failed', bytes: '?' };
  }
}

async function main(): Promise<void> {
  const jobs: { theme: string; key: string }[] = [];
  for (const t of HUB_THEMES) {
    if (!t.media) continue;
    for (const ref of [t.media.poster, t.media.loop]) {
      if (!ref) continue;
      const key = themeMediaKey(ref);
      if (!key) {
        console.error(`${t.id}: ${ref} is not a public-bucket ref`);
        process.exitCode = 1;
        continue;
      }
      jobs.push({ theme: t.id, key });
    }
  }
  const rows: Row[] = await Promise.all(jobs.map(async (j) => ({ ...j, ...(await head(`${base}/${j.key}`)) })));
  for (const r of rows) console.log(`${String(r.status).padEnd(4)} ${r.bytes.padStart(9)} B  ${r.theme.padEnd(12)} ${r.key}`);
  const missing = rows.filter((r) => r.status !== 200);
  console.log(`\n${rows.length - missing.length}/${rows.length} theme files answer on ${base}`);
  if (missing.length > 0) {
    console.error(`MISSING ${missing.length}:\n  ${missing.map((r) => `${r.theme}: ${r.key} (${r.status})`).join('\n  ')}`);
    console.error('Upload them: npx tsx scripts/upload-theme-loops-to-r2.ts --apply (needs the R2 write keys).');
    process.exitCode = 1;
  }
}

void main();
