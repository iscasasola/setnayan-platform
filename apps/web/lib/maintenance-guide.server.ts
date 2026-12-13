import 'server-only';

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { guidePath, parseGuide, type GuideBlock } from './maintenance-guide';

/**
 * Read one maintenance guide (`docs/maintenance/<slug>.md`) at request time. The files are traced into the
 * Maintenance page's bundle (`next.config.ts` › outputFileTracingIncludes › '/admin/secrets'); `process.cwd()` is
 * `apps/web` in dev and on Vercel. A guide that can't be read answers `{ ok: false }` — the page says so plainly and
 * links to the file — never an empty "How to do this".
 */
export async function readMaintenanceGuide(
  slug: string,
): Promise<{ ok: true; blocks: GuideBlock[] } | { ok: false; file: string }> {
  const file = guidePath(slug);
  try {
    const md = await readFile(path.join(process.cwd(), '..', '..', file), 'utf8');
    return { ok: true, blocks: parseGuide(md) };
  } catch {
    return { ok: false, file };
  }
}
