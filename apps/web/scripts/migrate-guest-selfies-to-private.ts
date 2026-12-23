/**
 * migrate-guest-selfies-to-private.ts   (ONE-OFF · run by the OWNER)
 *
 * Moves the guest selfies stored before 2026-12-23 to the private bucket and repoints the rows that name them. The
 * order, the failure handling and the reasons are in `lib/guest-selfie-private-move.ts`; this file holds only the
 * credentials, the storage calls and the printout. Same shape as `migrate-pabuya-qr-to-private.ts`.
 *
 * ⚠ BEFORE APPLYING: https://setnayan.com/api/health must report a commit that includes PR #9232. An older build cannot
 * show a selfie from the private bucket, so moving first would blank guests' pictures until the deploy.
 *
 * From apps/web:
 *   DRY RUN (default, reads only, prints counts only):
 *     ENV_FILE=/path/to/prod.env pnpm exec tsx scripts/migrate-guest-selfies-to-private.ts
 *   APPLY to a few first, then to the rest:
 *     MIGRATE_APPLY=1 ENV_FILE=… pnpm exec tsx scripts/migrate-guest-selfies-to-private.ts --limit=3
 *     MIGRATE_APPLY=1 ENV_FILE=… pnpm exec tsx scripts/migrate-guest-selfies-to-private.ts
 *
 * Safe to stop and to run again at any point. Needs R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY,
 * NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  S3Client,
} from '@aws-sdk/client-s3';
import { createClient } from '@supabase/supabase-js';
import { bindCleanupExecutor } from '@/lib/cleanup-delete-scope';
import {
  SELFIE_PRIVATE_BUCKET,
  SELFIE_PUBLIC_BUCKET,
  runSelfieMove,
  selfieRowPorts,
  type SelfieHead,
  type SelfieMovePorts,
} from '@/lib/guest-selfie-private-move';
import { collectR2ListPages } from '@/lib/r2-list-pages';
import { isStagingCopy } from '@/lib/staging-locks';

/** Minimal env-file loader — same as the two earlier moves. */
function loadEnvFile(envPath: string): void {
  if (!fs.existsSync(envPath)) return;
  for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const stripped = line.startsWith('export ') ? line.slice(7) : line;
    const eq = stripped.indexOf('=');
    if (eq <= 0) continue;
    const key = stripped.slice(0, eq).trim();
    let val = stripped.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`Missing (or empty) ${name}. Point ENV_FILE at an env file with real values.`);
    process.exit(1);
  }
  return v;
}

function readLimit(): number | undefined {
  const arg = process.argv.slice(2).find((a) => a.startsWith('--limit'));
  if (!arg) return undefined;
  const n = Number(arg.split('=')[1]);
  if (!Number.isInteger(n) || n < 1) {
    console.error('--limit must be a whole number, like --limit=3');
    process.exit(1);
  }
  return n;
}

async function main() {
  loadEnvFile(process.env.ENV_FILE ?? path.resolve(process.cwd(), '.env.local'));
  // A staging copy keeps its objects under a prefix that only lib/r2.ts applies; this client would miss it.
  if (isStagingCopy(process.env)) {
    console.error('STAGING is set. This move does not run on a staging copy.');
    process.exit(1);
  }
  const apply = process.env.MIGRATE_APPLY === '1';
  const limit = readLimit();

  const s3 = new S3Client({
    region: 'auto',
    endpoint: `https://${requireEnv('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: requireEnv('R2_ACCESS_KEY_ID'),
      secretAccessKey: requireEnv('R2_SECRET_ACCESS_KEY'),
    },
    // Match lib/r2.ts — R2 rejects the SDK's default checksum headers.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
  const db = createClient(requireEnv('NEXT_PUBLIC_SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false },
  });
  const { executeCleanupDelete } = bindCleanupExecutor(async ({ bucket, key }) => {
    await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  });

  const ports: SelfieMovePorts = {
    ...selfieRowPorts(db),
    remove: executeCleanupDelete,
    async listKeys(bucket) {
      const { objects } = await collectR2ListPages(
        async ({ continuationToken, startAfter }) => {
          const page = await s3.send(
            new ListObjectsV2Command({
              Bucket: bucket,
              Prefix: 'events/',
              ContinuationToken: continuationToken,
              StartAfter: startAfter,
            }),
          );
          return {
            // `events/` holds many other features; keep only this one's folder.
            objects: (page.Contents ?? [])
              .filter((o) => /^events\/[^/]+\/guest-selfies\//.test(o.Key ?? ''))
              .map((o) => ({ key: o.Key as string, size: o.Size ?? 0, lastModified: o.LastModified ?? null })),
            nextToken: page.IsTruncated ? page.NextContinuationToken : undefined,
          };
        },
        { ceiling: Number.MAX_SAFE_INTEGER },
      );
      return objects.map((o) => o.key);
    },
    async head(bucket, key): Promise<SelfieHead> {
      try {
        const r = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
        return { kind: 'present', size: r.ContentLength ?? Number.NaN, etag: r.ETag?.replace(/^"|"$/g, '') || null };
      } catch (err) {
        const e = err as { name?: string; $metadata?: { httpStatusCode?: number } };
        // Only a real 404 is "not there"; a refusal or an outage is "could not tell".
        const gone = e.name === 'NotFound' || e.name === 'NoSuchKey' || e.$metadata?.httpStatusCode === 404;
        return gone ? { kind: 'absent' } : { kind: 'unknown' };
      }
    },
    async copy(key, etag) {
      await s3.send(
        new CopyObjectCommand({
          Bucket: SELFIE_PRIVATE_BUCKET,
          Key: key,
          CopySource: `${SELFIE_PUBLIC_BUCKET}/${key}`,
          CopySourceIfMatch: etag ?? undefined,
        }),
      );
    },
  };

  console.log(`\nGuest selfies → private bucket · ${apply ? 'APPLY' : 'DRY RUN (nothing is written)'}`);
  const r = await runSelfieMove(ports, { apply, limit });

  console.log(`\n  public selfie files at the start    ${r.publicFiles}`);
  console.log(`  rows naming a public file           ${r.rowsOnPublic}`);
  for (const [outcome, n] of Object.entries(r.outcomes).sort()) console.log(`  ${outcome.padEnd(34)}  ${n}`);
  console.log(`  rows with an unreadable ref         ${r.unreadableRows}`);
  console.log(`  public files with an odd name       ${r.unexpectedNames}`);
  console.log(`  private files no row names          ${r.privateUnreferenced}`);
  console.log(`  not reached this run                ${r.notReached}`);
  if (r.stoppedEarly) console.log('\nStopped: several files in a row failed. Nothing is lost; run it again later.');
  if (!apply) console.log('\nNothing was written. Files no row names are only counted, never deleted.');
  const failed = Object.keys(r.outcomes).some((o) => o.startsWith('failed_'));
  if (failed || r.stoppedEarly) process.exitCode = 1;
}

main().catch((err) => {
  // The error's kind only: a storage message can carry a key.
  console.error('\nFAILED before finishing:', err instanceof Error ? err.name : 'unknown error');
  process.exit(1);
});
