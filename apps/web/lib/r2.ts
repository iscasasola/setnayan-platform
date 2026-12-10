import 'server-only';
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { mediaCacheControl, presignR2GetSync, stableSigningWindow } from '@/lib/r2-stable-sign';
import { confineKey, stagingStorage } from '@/lib/staging-locks';
import { collectR2ListPages } from '@/lib/r2-list-pages';
import { confineR2Client } from '@/lib/staging-r2-confine';

/**
 * Cloudflare R2 client + bucket constants.
 *
 * R2 is S3-compatible. We use the AWS SDK pointed at the account-scoped R2
 * endpoint, with `region: 'auto'`. Credentials come from environment vars set
 * in Vercel (and `.env.local` for local dev).
 *
 * Bucket map matches the five buckets the owner provisioned months ago. Use
 * the `R2_BUCKETS` constant rather than raw strings so a typo at the call site
 * becomes a compile error.
 *
 * ⚠ These buckets are in Cloudflare's **Asia-Pacific (APAC)** region, NOT the
 * Philippines — R2 has no PH region. This comment previously read "the four
 * PH-region buckets", which was wrong twice over (there are five, and none is
 * in PH), and that phrasing propagated into the live public `/privacy` notice
 * as a residency claim we cannot support. Confirmed in the Cloudflare
 * dashboard 2026-08-01. Do not reintroduce a PH-residency claim here.
 *
 * # Graceful Supabase Storage fallback
 *
 * If `R2_ACCESS_KEY_ID` (or `R2_ACCOUNT_ID` / `R2_SECRET_ACCESS_KEY`) is
 * unset, `isR2Configured()` returns `false` and `getR2Client()` returns
 * `null` instead of throwing. The two upload entry points — the server-side
 * `uploadPublicAsset` helper in `lib/storage.ts` and the presigned-PUT route
 * at `app/api/upload/route.ts` — check this predicate and either fall back
 * to the legacy Supabase Storage `platform-assets` bucket (server-side) or
 * surface a clear 503 (presigned-PUT route). This is the "graceful
 * degradation" path noted in the R2 migration spec: an operator pushing the
 * branch to a staging environment without R2 credentials still sees
 * working uploads via Supabase Storage, and a clear log/warning so the
 * gap is visible. Production has the R2 env vars set, so the fallback path
 * is exercised only in dev / preview / staging.
 */

export const R2_BUCKETS = {
  media: 'setnayan-media',
  threadFiles: 'setnayan-thread-files',
  vendorContracts: 'setnayan-vendor-contracts',
  samples: 'setnayan-samples',
  vendorVerification: 'setnayan-vendor-verification',
} as const;

export type R2BucketKey = keyof typeof R2_BUCKETS;
export type R2BucketName = (typeof R2_BUCKETS)[R2BucketKey];

let _client: S3Client | null = null;
let _warnedMissingEnv = false;
let _warnedBadPublicUrl = false;

/**
 * Returns `true` when all three R2 credentials are present. Use this guard
 * before calling `getR2Client` / `requireR2Client` in code paths that have a
 * Supabase Storage fallback.
 */
export function isR2Configured(): boolean {
  // 🔒 STAGING LOCK (d): a staging copy with no valid STAGING_R2_PREFIX has NO R2 at all (lib/staging-locks.ts) —
  // every caller then takes its own "not configured" path, so nothing it does can reach a live object.
  if (stagingStorage(process.env).mode === 'off') return false;
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY,
  );
}

/**
 * 🔒 STAGING LOCK (d) for the two browser-facing builders below (`publicUrlFor`, `r2StableMediaGet`): on a confined
 * staging copy an object lives under the prefix, so its address does too. Everywhere else: the key, unchanged.
 */
function storedKey(key: string): string {
  const storage = stagingStorage(process.env);
  return storage.mode === 'confined' ? confineKey(key, storage.prefix) : key;
}

/**
 * Returns a singleton S3Client configured for Cloudflare R2, or `null` when
 * the R2 credentials are missing. The first time we hit the null path we log
 * a one-shot warning so the operator sees that uploads are falling through
 * to the Supabase Storage path.
 *
 * Callers that have a fallback path should branch on `=== null`. Callers that
 * require R2 should use `requireR2Client()` and surface the failure as a 503
 * (or whatever the call site's error contract is).
 */
export function getR2Client(): S3Client | null {
  if (_client) return _client;

  if (!isR2Configured()) {
    if (!_warnedMissingEnv) {
      console.warn(
        '[r2] R2 env vars unset (R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY). ' +
          'Uploads will fall back to Supabase Storage where supported. ' +
          'Set the R2 env vars in Vercel to enable Cloudflare R2 uploads.',
      );
      _warnedMissingEnv = true;
    }
    return null;
  }

  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;

  _client = new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: accessKeyId as string,
      secretAccessKey: secretAccessKey as string,
    },
    // Cloudflare R2 compatibility. As of @aws-sdk/client-s3 v3.729 the SDK
    // defaults `requestChecksumCalculation` to `WHEN_SUPPORTED`, which injects
    // an `x-amz-checksum-crc32` (+ `x-amz-sdk-checksum-algorithm`) header into
    // PutObject — including the headers it folds into a PRESIGNED PUT URL. R2
    // doesn't implement that header, so a browser XHR PUT to the presigned URL
    // is rejected ("NotImplemented: Header 'x-amz-checksum-crc32' …"), which
    // the browser surfaces as an opaque network error. That broke every
    // direct-to-R2 browser upload (<FileUpload> → /api/upload): payment-proof
    // screenshots, vendor/contract files, website chrome, and the onboarding
    // background-music uploader. Forcing `WHEN_REQUIRED` restores the
    // pre-3.729 behavior (no checksum unless a command explicitly asks for
    // one), which is what R2 expects.
    // Refs: github.com/aws/aws-sdk-js-v3/issues/6810 ·
    //       community.cloudflare.com/t/758637
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
  // 🔒 STAGING LOCK (d): on a staging copy every command this client sends — PUT, DELETE, COPY, multipart, batch
  // delete, presigned URL — is confined under STAGING_R2_PREFIX before it is signed (lib/staging-r2-confine.ts).
  const storage = stagingStorage(process.env);
  if (storage.mode === 'confined') {
    confineR2Client(_client, storage.prefix, { liveReadBuckets: new Set([R2_BUCKETS.media]) });
  }
  return _client;
}

/**
 * Returns the R2 client or throws if R2 is not configured. Use this in code
 * paths that cannot fall back — e.g., the presigned-PUT endpoint, which has
 * no Supabase-equivalent direct-upload flow.
 */
export function requireR2Client(): S3Client {
  const client = getR2Client();
  if (!client) {
    throw new Error(
      'R2 is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY.',
    );
  }
  return client;
}

/**
 * Returns the public URL for an R2 object.
 *
 * `R2_PUBLIC_URL` is the PUBLIC host bound to the `media` bucket — a custom
 * domain (e.g. `https://media.setnayan.com`) or the bucket's `r2.dev` dev
 * subdomain. A Cloudflare public bucket URL binds to ONE bucket and serves
 * objects at `/{key}` with NO bucket segment in the path, so the media URL is
 * `${R2_PUBLIC_URL}/${key}`.
 *
 * `media` is the only publicly-served bucket — every `<img>`-facing call site
 * (hero scrub frames, vendor/service photos, profile photos, merchant QR)
 * routes there. The other buckets (thread-files, contracts, verification,
 * bir-2307) hold private data and are always read via short-lived presigned
 * GETs (`presignDisplayUrl`), never via this public URL; for those we keep the
 * legacy `${base}/${bucket}/${key}` shape purely so `parseR2Url` can still
 * round-trip a stored value back into a bucket+key on delete.
 *
 * ⚠ The S3 API endpoint (`<account>.r2.cloudflarestorage.com`) is NOT publicly
 * readable — it requires SigV4-signed requests and 400s a plain browser GET.
 * It is only used as a last-resort fallback so dev/preview without
 * `R2_PUBLIC_URL` still produces a parseable (if non-loadable) URL.
 *
 * The returned URL is round-trippable — `deletePublicAsset` (via `parseR2Url`)
 * parses it back into a bucket + key pair.
 */
export function publicUrlFor(bucket: string, key: string): string {
  const base = process.env.R2_PUBLIC_URL;
  const encodedKey = storedKey(key).split('/').map(encodeURIComponent).join('/');
  if (base) {
    // Guardrail: the S3 API endpoint is NOT publicly readable (SigV4-only), so
    // pointing R2_PUBLIC_URL at it makes every public <img> 400. This is the
    // exact misconfig that blanked the homepage hero scrub. Warn once, loudly.
    if (!_warnedBadPublicUrl && base.includes('.r2.cloudflarestorage.com')) {
      console.warn(
        '[r2] R2_PUBLIC_URL points at the S3 API endpoint ' +
          '(*.r2.cloudflarestorage.com), which is NOT publicly readable — public ' +
          'images (hero frames, vendor/profile photos) will return HTTP 400. Set ' +
          'R2_PUBLIC_URL to a custom domain (e.g. https://media.setnayan.com) or ' +
          "the media bucket's r2.dev subdomain instead.",
      );
      _warnedBadPublicUrl = true;
    }
    const trimmed = base.replace(/\/+$/, '');
    // The public domain is bound to the media bucket → object lives at /{key}.
    if (bucket === R2_BUCKETS.media) {
      return `${trimmed}/${encodedKey}`;
    }
    // Non-public buckets: keep the bucket segment so the legacy round-trip in
    // parseR2Url still resolves. These URLs are never fetched publicly.
    return `${trimmed}/${bucket}/${encodedKey}`;
  }
  const accountId = process.env.R2_ACCOUNT_ID;
  if (!accountId) {
    throw new Error('Missing R2_ACCOUNT_ID for public URL construction.');
  }
  return `https://${accountId}.r2.cloudflarestorage.com/${bucket}/${encodedKey}`;
}

// ---------------------------------------------------------------------------
// Named helpers per the R2 migration spec.
//
// These are thin wrappers around the underlying SDK calls so call sites
// import a stable surface (`r2Upload`, `r2SignedGet`, `r2PublicUrl`) rather
// than the AWS SDK directly. `uploadPublicAsset` and `presignUploadUrl` are
// the higher-level helpers most callers actually use — these are for code
// paths that need raw bucket+key control.
// ---------------------------------------------------------------------------

/**
 * Uploads a body to R2 via a single PUT. Throws if R2 is not configured.
 * Returns the public URL once the upload succeeds.
 *
 * Most callers should use `uploadPublicAsset` from `lib/storage.ts` instead,
 * which validates MIME + size, routes to the correct bucket by path prefix,
 * and falls back to Supabase Storage when R2 isn't configured.
 */
export async function r2Upload(args: {
  bucket: R2BucketName;
  key: string;
  body: Uint8Array | Buffer | string;
  contentType: string;
}): Promise<string> {
  const client = requireR2Client();
  await client.send(
    new PutObjectCommand({
      Bucket: args.bucket,
      Key: args.key,
      Body: args.body,
      ContentType: args.contentType,
      CacheControl: 'public, max-age=3600',
    }),
  );
  return publicUrlFor(args.bucket, args.key);
}

/**
 * Lists objects under `prefix`, following pagination up to `maxKeys`.
 *
 * Read-only. Used by the admin website-media surface to see what is ACTUALLY
 * stored, as opposed to what the database still points at — the two drift apart
 * because several upload paths repoint a row without deleting the object they
 * replaced.
 *
 * `maxKeys` is a hard stop, not a page size: callers pass a ceiling so a
 * mistakenly broad prefix can't pull an unbounded listing into a page render.
 *
 * ⚠ RETURNS `truncated`, AND CALLERS MUST SURFACE IT. Hitting the ceiling means
 * the result is a floor, not a measurement; a caller that renders a total from a
 * truncated listing states a smaller number than the truth with full confidence.
 */
export async function r2List(args: {
  bucket: R2BucketName;
  prefix: string;
  maxKeys?: number;
  /**
   * Begin after this key (S3 `StartAfter`). With `lastKey` below, a caller that hit its ceiling resumes where it
   * stopped on its next run — the paging is `collectR2ListPages` (lib/r2-list-pages.ts, tested).
   */
  startAfter?: string | null;
}): Promise<{
  objects: { key: string; size: number; lastModified: Date | null }[];
  truncated: boolean;
  /** The last key kept (null when nothing was listed): the next run's `startAfter` when `truncated`. */
  lastKey: string | null;
}> {
  const client = requireR2Client();
  // Stop at the ceiling — but "we filled the ceiling" is NOT the same as
  // "there is more". A folder holding exactly `maxKeys` objects has been read
  // in full, and reporting it truncated would paint a "there is more you
  // cannot see" warning over a complete listing. Truncated means: we dropped
  // something, or R2 says another page exists.
  return collectR2ListPages(
    async ({ continuationToken, startAfter }) => {
      const page = await client.send(
        new ListObjectsV2Command({
          Bucket: args.bucket,
          Prefix: args.prefix,
          ContinuationToken: continuationToken,
          StartAfter: startAfter,
          MaxKeys: 1000,
        }),
      );
      const objects: { key: string; size: number; lastModified: Date | null }[] = [];
      for (const o of page.Contents ?? []) {
        if (!o.Key) continue;
        objects.push({ key: o.Key, size: o.Size ?? 0, lastModified: o.LastModified ?? null });
      }
      return { objects, nextToken: page.IsTruncated ? page.NextContinuationToken : undefined };
    },
    { ceiling: args.maxKeys ?? 5000, startAfter: args.startAfter ?? null },
  );
}

/**
 * Deletes one object from R2 via a single DELETE. Best-effort by contract —
 * callers MUST wrap it: a failed delete leaves an orphaned object (cleaned later
 * by an R2 lifecycle rule), never lost data, and must not break the calling flow.
 * Throws only if R2 isn't configured.
 */
export async function r2Delete(args: {
  bucket: R2BucketName;
  key: string;
}): Promise<void> {
  const client = requireR2Client();
  await client.send(
    new DeleteObjectCommand({ Bucket: args.bucket, Key: args.key }),
  );
}

/**
 * What R2 knows about a stored object, from a HEAD (metadata-only, no bytes):
 * its real size, content-type, and last-modified time. Used as a CUSTODY proof
 * before an irreversible delete — never trust a DB key column alone for a
 * client-produced derivative (a written key can point at a truncated / 0-byte /
 * missing object).
 */
export type R2HeadResult = {
  /** ContentLength in bytes; NaN if R2 omitted it (treat as un-verifiable). */
  size: number;
  /** Content-Type as stored (e.g. 'video/mp4'), or null if absent. */
  contentType: string | null;
  /** When the object was last written to R2, or null if absent. */
  lastModified: Date | null;
  /**
   * The object's ETag with its surrounding quotes stripped, or null if absent.
   * For a single (non-multipart) PUT — which is every upload `/api/upload`
   * presigns — R2 sets this to the MD5 of the body, so it changes whenever the
   * bytes change. That makes it a CONTENT identity for a key, which is what the
   * Save-the-Date NSFW verdict binds to (lib/std-video-gate.ts): a key alone is
   * not enough, because a host can re-PUT different bytes to the same key with
   * a presigned URL they already hold.
   */
  etag: string | null;
};

/**
 * HEADs one R2 object and returns its size / content-type / last-modified, or
 * `null` when the object is missing OR the read fails for ANY reason. FAIL-SAFE
 * by contract: a caller gating an irreversible delete on this MUST treat `null`
 * (and any un-verifiable field) as "custody NOT proven → do not delete". Throws
 * only if R2 isn't configured (a config error, not an object state).
 */
export async function r2Head(args: {
  bucket: R2BucketName;
  key: string;
  /**
   * Optional hard ceiling: past it the request is aborted and the answer is
   * `null` ("cannot prove custody"), never a hang. Papic's landing passes one
   * so a stalled HEAD cannot outlive its record lease.
   */
  timeoutMs?: number;
}): Promise<R2HeadResult | null> {
  const client = requireR2Client();
  try {
    const res = await client.send(
      new HeadObjectCommand({ Bucket: args.bucket, Key: args.key }),
      args.timeoutMs ? { abortSignal: AbortSignal.timeout(args.timeoutMs) } : undefined,
    );
    return {
      size: typeof res.ContentLength === 'number' ? res.ContentLength : Number.NaN,
      contentType: res.ContentType ?? null,
      lastModified: res.LastModified ?? null,
      etag: typeof res.ETag === 'string' ? res.ETag.replace(/^"|"$/g, '') || null : null,
    };
  } catch {
    // Missing object, 403, network blip — all resolve to "cannot prove custody".
    return null;
  }
}

/**
 * A HEAD that says WHICH failure happened.
 *
 * 🔑 `r2Head` above answers `null` for a missing object, a 403 AND a network
 * blip alike — correct for its own job (a custody proof before an irreversible
 * delete must fail closed on all three), and useless for the opposite question.
 * The verification desk has to tell a REAL finding — *"the checklist says the
 * permit is filed and there is no file behind it"* — from *"storage did not
 * answer just now"*. Collapsing those two would either invent a mismatch out of
 * an outage or hide a genuinely empty key behind a shrug.
 *
 * `absent` is claimed ONLY on an explicit 404/NotFound/NoSuchKey. Everything
 * else — 403, throttling, a DNS failure, R2 not configured at all — is
 * `unknown`, which every caller must treat as "go and look yourself".
 */
export type R2HeadOutcome =
  | { kind: 'present'; head: R2HeadResult }
  | { kind: 'absent' }
  | { kind: 'unknown'; note: string };

export async function r2HeadOutcome(args: {
  bucket: R2BucketName;
  key: string;
}): Promise<R2HeadOutcome> {
  if (!isR2Configured()) {
    return { kind: 'unknown', note: 'storage is not configured in this environment' };
  }
  let client: S3Client;
  try {
    client = requireR2Client();
  } catch (err) {
    return {
      kind: 'unknown',
      note: err instanceof Error ? err.message : 'the storage client could not be built',
    };
  }
  try {
    const res = await client.send(
      new HeadObjectCommand({ Bucket: args.bucket, Key: args.key }),
    );
    return {
      kind: 'present',
      head: {
        size: typeof res.ContentLength === 'number' ? res.ContentLength : Number.NaN,
        contentType: res.ContentType ?? null,
        lastModified: res.LastModified ?? null,
        etag:
          typeof res.ETag === 'string' ? res.ETag.replace(/^"|"$/g, '') || null : null,
      },
    };
  } catch (err) {
    const e = err as {
      name?: unknown;
      Code?: unknown;
      $metadata?: { httpStatusCode?: number };
      message?: unknown;
    };
    const status = e?.$metadata?.httpStatusCode;
    const name = typeof e?.name === 'string' ? e.name : '';
    const code = typeof e?.Code === 'string' ? e.Code : '';
    if (status === 404 || name === 'NotFound' || name === 'NoSuchKey' || code === 'NoSuchKey') {
      return { kind: 'absent' };
    }
    return {
      kind: 'unknown',
      note:
        typeof e?.message === 'string' && e.message
          ? e.message
          : `storage answered ${status ?? 'nothing'}`,
    };
  }
}

/**
 * Server-side COPY of one object to a new key within the SAME bucket (no byte
 * download — R2 copies internally). Object keys are UUID-pinned (api/upload) so `CopySource` needs no
 * special encoding. Throws if R2 isn't configured or the source is missing —
 * callers MUST treat a throw as "did not relocate" and leave the row untouched.
 *
 * `sourceIfMatch` sets `x-amz-copy-source-if-match`: the copy is REFUSED (412)
 * unless the source still carries that ETag. Pass it whenever the copy is meant
 * to capture bytes you already inspected — without it there is a window between
 * "we checked these bytes" and "we copied them" in which the source can be
 * re-PUT, and the copy would faithfully preserve the swap. Used by the SEC-6
 * Save-the-Date seal (lib/std-video-gate.ts), which additionally HEADs the
 * destination afterwards, so a backend that ignored the condition still fails
 * closed rather than sealing unverified bytes.
 */
export async function r2Copy(args: {
  bucket: R2BucketName;
  fromKey: string;
  toKey: string;
  sourceIfMatch?: string;
}): Promise<void> {
  const client = requireR2Client();
  await client.send(
    new CopyObjectCommand({
      Bucket: args.bucket,
      CopySource: `${args.bucket}/${args.fromKey}`,
      Key: args.toKey,
      CopySourceIfMatch: args.sourceIfMatch,
    }),
  );
}

/**
 * Returns a short-lived presigned GET URL for an R2 object. Default TTL is
 * 24h (matches `presignDisplayUrl` in `lib/uploads.ts`). Throws if R2 is
 * not configured.
 */
export async function r2SignedGet(args: {
  bucket: R2BucketName;
  key: string;
  expiresIn?: number;
  /**
   * Overrides the `Cache-Control` header R2 returns on the GET response (the S3
   * `response-cache-control` param, signed into the URL). Lets a long-lived,
   * immutable asset (e.g. homepage hero frames) be browser-cached across visits
   * even on the presigned path — without touching how the object was uploaded.
   */
  responseCacheControl?: string;
  /**
   * Overrides the `Content-Disposition` header R2 returns (the S3
   * `response-content-disposition` param, signed into the URL).
   *
   * WITHOUT THIS, A "DOWNLOAD" LINK DOES NOT DOWNLOAD. R2 stores these objects
   * with their real media type, so a presigned GET for an `.mp4` or `.jpg`
   * renders INLINE in the tab and the file never reaches the disk. Pass
   * `attachment; filename="…"` (see `contentDispositionAttachment`) anywhere the
   * point is to save a copy — /admin/website-media leans on it as the step that
   * makes deleting safe.
   */
  responseContentDisposition?: string;
}): Promise<string> {
  const client = requireR2Client();
  return await getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: args.bucket,
      Key: args.key,
      ResponseCacheControl: args.responseCacheControl,
      ResponseContentDisposition: args.responseContentDisposition,
    }),
    { expiresIn: args.expiresIn ?? 60 * 60 * 24 },
  );
}


/**
 * 📸 A media-bucket GET that keeps ONE address through a signing window, and tells the browser to keep the file
 * (`lib/r2-stable-sign.ts` — owner 2026-10-20, *"we want all pages to load at its fastest."*).
 *
 * The same key signs to the same URL until the window rolls (12 h for the 24 h default), so a guest's second visit
 * and every page in between reuse the browser's copy instead of downloading the photo again; `Cache-Control` rides
 * in the signed `response-cache-control` parameter — immutable for an upload-named key, an hour otherwise. The URL
 * lives at least `ttlSeconds` from now, exactly as before.
 *
 * 🔒 THE MEDIA BUCKET ONLY — hard-wired, not a parameter. Private buckets keep the SDK signer and their fresh,
 * short links (`presignDisplayUrl`). Synchronous (a local HMAC), so the theme ground can sign on its sync path.
 * Throws if R2 is not configured, like every signer here.
 */
export function r2StableMediaGet(key: string, ttlSeconds = 60 * 60 * 24, nowMs = Date.now()): string {
  requireR2Client();
  const { signingDate, expiresIn } = stableSigningWindow(ttlSeconds, nowMs);
  return presignR2GetSync({
    accountId: process.env.R2_ACCOUNT_ID as string,
    accessKeyId: process.env.R2_ACCESS_KEY_ID as string,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY as string,
    bucket: R2_BUCKETS.media,
    key: storedKey(key),
    signingDate,
    expiresIn,
    responseCacheControl: mediaCacheControl(key),
  });
}

/**
 * Read an object's BYTES on the server, without ever minting a URL for it.
 *
 * 🔑 WHY THIS EXISTS ALONGSIDE `r2SignedGet`. A presigned GET is a link anyone
 * holding it can open for as long as it lives, which is right for an `<img src>`
 * in a page an admin is already looking at, and wrong for a private document we
 * only need to read once inside a server action. Payment screenshots carry
 * account numbers and names; handing one a 24-hour public URL so that our own
 * process can fetch it back creates an exposure that never had to exist.
 *
 * Throws if R2 is not configured, exactly like the other writers here.
 */
export async function r2GetBytes(args: {
  bucket: R2BucketName;
  key: string;
}): Promise<{ bytes: Uint8Array; contentType: string | null }> {
  const client = requireR2Client();
  const out = await client.send(
    new GetObjectCommand({ Bucket: args.bucket, Key: args.key }),
  );
  const body = out.Body;
  if (!body) throw new Error(`R2 object has no body: ${args.bucket}/${args.key}`);
  // `transformToByteArray` is on the SDK's stream mixin in every runtime we
  // ship to (Node on Vercel, Node locally). Typed loosely because the union the
  // SDK declares includes Blob and ReadableStream shapes that never occur here.
  const bytes = await (body as { transformToByteArray: () => Promise<Uint8Array> })
    .transformToByteArray();
  return { bytes, contentType: out.ContentType ?? null };
}

/**
 * Returns the direct public URL for an R2 object. Alias for `publicUrlFor`
 * scoped to typed bucket names so the call site can't pass an arbitrary
 * string.
 */
export function r2PublicUrl(bucket: R2BucketName, key: string): string {
  return publicUrlFor(bucket, key);
}
