/**
 * SEC-1 — the single sanctioned gate for an R2 ref that came from the CLIENT.
 *
 * Pure, client-safe (NO `server-only`, NO SDK, NO I/O) so it can be unit-tested
 * under the Node test runner (`pnpm test:unit` → `tsx --test`), mirroring the
 * `lib/bucket-routing.ts` house pattern. The presigning half lives in
 * `lib/r2-client-ref.server.ts`.
 *
 * # The hole this closes
 *
 * `presignDisplayUrl` / `displayUrlForStoredAsset` sign **any** `r2://` ref for
 * **any** of the five buckets with no tenancy check whatsoever. That is correct
 * and safe for the ~200 render call sites, because those read the ref out of a
 * DB row the caller was already allowed to SELECT — RLS is the tenancy check.
 *
 * It is NOT safe when the ref arrives as a server-action argument, a JSON body
 * field, or a form field. A handful of call sites did exactly that: they
 * authorised the caller against *some other id* (an eventId, a jobId, a
 * chapterId) and then signed a completely unrelated, caller-chosen key. That is
 * a cross-tenant read oracle — hand it the key of another couple's payment
 * screenshot or another vendor's DTI permit and it hands back a signed URL.
 *
 * # The invariant
 *
 * A client-supplied ref may name ONLY:
 *   1. the bucket this specific flow legitimately writes to, and
 *   2. a key prefix the caller is provably entitled to.
 *
 * Anything else — an unknown bucket, an unrecognised key shape, a legacy
 * `https://` URL, a prefix belonging to someone else — is REFUSED, never
 * signed. Fail closed: when in doubt we return null / throw, we do not sign.
 *
 * # Why the bucket half matters so much
 *
 * `setnayan-media` is the ONLY bucket bound to the public R2 host.
 * ⚠ THAT HOST IS `pub-37d64fe618584c2981a88610a55dd439.r2.dev`, NOT
 * `media.setnayan.com`. This line named the latter for months; measured in
 * the Cloudflare dashboard 2026-09-22, `setnayan-media` has NO custom domain
 * and its Public Development URL is the only public path. `media.setnayan.com`
 * does not resolve, and the owner ruled 2026-09-05 that it is not being set
 * up. The security reasoning below is unaffected — it turns on the bucket
 * being public, not on which hostname serves it — but a reader checking this
 * claim against DNS would have found nothing and doubted the rest.
 * `publicUrlFor()` / `r2PublicUrl()`
 * serve it unsigned to anonymous visitors by design (vendor photos, booth art,
 * hero frames). Presigning a media key therefore discloses nothing the public
 * host does not already disclose to anyone holding the key.
 *
 * The other four buckets are private and hold the actual secrets:
 *   • setnayan-thread-files        — payment screenshots, chat attachments,
 *                                    force-majeure dispute evidence
 *   • setnayan-vendor-contracts    — signed contracts, platform receipts
 *   • setnayan-vendor-verification — DTI / BIR 2303 / Mayor's Permit / IDs
 *   • setnayan-samples             — catalogue art
 *
 * So the default policy bucket is `media`, and reaching a private bucket from
 * client input requires the call site to name it explicitly.
 *
 * # Bonus: this also closes an SSRF
 *
 * `displayUrlForStoredAsset` passes any value NOT starting with `r2://` through
 * **verbatim** as a "legacy URL". `decodeQrFromR2()` then `fetch()`es whatever
 * comes back — so a client-supplied ref of `http://169.254.169.254/…` was a
 * server-side request forgery primitive. Requiring the `r2://` scheme here
 * removes it.
 */
import { type R2BucketName } from '@/lib/r2';

/**
 * Bucket-name literals, restated here because `R2_BUCKETS` is a *value* export
 * from the `server-only` `lib/r2.ts` and importing it would break the Node test
 * runner. The `R2BucketName` annotations are type-only (erased at compile time)
 * and are checked against the union of `R2_BUCKETS`'s literal values — so
 * renaming a bucket in `lib/r2.ts` fails THIS file's typecheck rather than
 * silently drifting.
 */

/** The one bucket served unsigned over the public R2 host. */
export const PUBLIC_R2_BUCKET: R2BucketName = 'setnayan-media';

/** The four buckets that are never publicly readable. */
export const PRIVATE_R2_BUCKETS: ReadonlySet<R2BucketName> = new Set<R2BucketName>([
  'setnayan-thread-files',
  'setnayan-vendor-contracts',
  'setnayan-vendor-verification',
  'setnayan-samples',
]);

/** Every bucket the `r2://` scheme may legally name. */
const KNOWN_BUCKETS: ReadonlySet<string> = new Set<R2BucketName>([
  PUBLIC_R2_BUCKET,
  ...PRIVATE_R2_BUCKETS,
]);

const R2_SCHEME = 'r2://';

/**
 * What a given call site will accept from its client.
 *
 * `prefixes` entries MUST end with `/`. That is the prefix-confusion defense:
 * with a trailing slash, `events/123/` can never match a key under
 * `events/1234/`. A policy prefix without one is a programming error and is
 * rejected at call time rather than silently widening the gate.
 */
export type ClientRefPolicy = {
  /** Defaults to the public media bucket. Name a private bucket explicitly. */
  readonly bucket?: R2BucketName;
  /** Allowed key prefixes, each ending in `/`. At least one required. */
  readonly prefixes: readonly string[];
};

/** Thrown by `requireClientRef` when a ref fails the policy. */
export class R2RefRefused extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = 'R2RefRefused';
  }
}

/**
 * Does this string LOOK LIKE a storage ref, by the SAME rule the database's
 * RESTRICTIVE `..._refs_are_own_*` policies use (migration
 * `20271219262486_every_cleanup_delete_is_pinned.sql`, § 4)?
 *
 * 🪤 THE BUG THIS REPLACES. Two call sites (verify/actions.ts, shop/
 * inline-docs-actions.ts) used to gate their own ownership check on plain
 * `ref.startsWith('r2://')` — an exact-case, untrimmed-beyond-`.trim()` test.
 * A value spelled `R2://…`, padded with a leading tab/NBSP/BOM the form
 * field's own `.trim()` didn't anticipate stacking with, or simply differently
 * cased, made that test FALSE, which took the `!startsWith(...)` branch of an
 * `||` chain and treated the value as "not a ref, nothing to check" — skipping
 * `parseClientRef` entirely and writing it straight into `doc_uploads`. The
 * database's own policy normalises before judging (see below) and so refused
 * the write anyway, but as a raw `new row violates row-level security policy`
 * error with no app-level translation.
 *
 * This is the same normalisation, so anything the database would recognise as
 * ref-shaped is caught HERE first and can be given a plain refusal instead of
 * surfacing that error: strip every leading character that is not an ASCII
 * letter or digit (a strict superset of what `.trim()` removes — plain
 * whitespace, NBSP, BOM, line separators, and also zero-width/control
 * characters no reader strips), lower-case what remains, and ask whether it
 * begins `r2:`. A value that answers yes here but fails `parseClientRef`'s
 * strict, case-sensitive, exact-prefix check is refused before any database
 * round trip.
 */
export function looksLikeStorageRef(value: string): boolean {
  const stripped = value.replace(/^[^0-9A-Za-z]+/, '');
  return stripped.toLowerCase().startsWith('r2:');
}

/** S3/R2 hard limit on key length. */
const MAX_KEY_LENGTH = 1024;

/**
 * Rejects keys that are structurally hostile regardless of prefix:
 *   • absolute (`/…`) or backslash-bearing — normalisation ambiguity
 *   • any `.` or `..` path segment — prefix escape via traversal
 *   • control characters / NUL — header and log injection
 *   • over the S3 key-length limit
 *
 * NOTE R2, like S3, treats keys as opaque byte strings and does NOT collapse
 * `a/../b` into `b`. So `..` is not traversal *at the storage layer*. We reject
 * it anyway because intermediaries (CDNs, proxies, the SDK's own URL encoder,
 * anything that later feeds the key into a path) may normalise, and a key that
 * needs normalising has no legitimate producer here — every key in this system
 * is minted server-side from `randomUUID()` plus a sanitised prefix.
 */
function keyIsStructurallySafe(key: string): boolean {
  if (key.length === 0 || key.length > MAX_KEY_LENGTH) return false;
  if (key.startsWith('/') || key.includes('\\')) return false;
  for (let i = 0; i < key.length; i += 1) {
    const code = key.charCodeAt(i);
    // C0 controls + DEL: header / log injection, and no legitimate producer.
    if (code <= 0x1f || code === 0x7f) return false;
  }
  for (const segment of key.split('/')) {
    if (segment === '.' || segment === '..') return false;
  }
  return true;
}

function assertPolicy(policy: ClientRefPolicy): void {
  if (policy.prefixes.length === 0) {
    throw new Error('ClientRefPolicy needs at least one prefix.');
  }
  for (const p of policy.prefixes) {
    if (typeof p !== 'string' || p.length === 0 || !p.endsWith('/')) {
      throw new Error(
        `ClientRefPolicy prefix ${JSON.stringify(p)} must be a non-empty string ending in "/" ` +
          '(a bare prefix would let events/123 match events/1234).',
      );
    }
  }
}

/**
 * Validates a client-supplied `r2://bucket/key` against a policy.
 *
 * Returns the parsed `{ bucket, key }` when it passes, or `null` when it does
 * not. Never throws for bad *input* — only for a malformed *policy*, which is a
 * programming error.
 *
 * The `r2://` parse is deliberately reimplemented here rather than delegated to
 * `parseStoredAsset` (lib/uploads.ts): that helper's contract is to be
 * FORGIVING — it downgrades a malformed or unknown-bucket ref to
 * `{ kind: 'legacy_url' }` so one bad DB row can't crash a render. Forgiving is
 * exactly wrong on the untrusted path, so this one is strict and total.
 */
export function parseClientRef(
  value: unknown,
  policy: ClientRefPolicy,
): { bucket: R2BucketName; key: string } | null {
  assertPolicy(policy);
  if (typeof value !== 'string') return null;

  const trimmed = value.trim();
  // A client ref MUST be an r2:// ref. Anything else — notably a bare
  // http(s):// URL — would sail through displayUrlForStoredAsset's legacy
  // passthrough and become an SSRF / open-redirect primitive downstream.
  if (!trimmed.startsWith(R2_SCHEME)) return null;

  const rest = trimmed.slice(R2_SCHEME.length);
  const slash = rest.indexOf('/');
  if (slash <= 0 || slash === rest.length - 1) return null;

  const bucket = rest.slice(0, slash);
  const key = rest.slice(slash + 1);
  if (!KNOWN_BUCKETS.has(bucket)) return null;

  const expectedBucket = policy.bucket ?? PUBLIC_R2_BUCKET;
  if (bucket !== expectedBucket) return null;

  if (!keyIsStructurallySafe(key)) return null;

  // Prefix must match AND leave at least one character of object name behind
  // it, so a bare `events/{id}/` can't be signed as an object.
  const matched = policy.prefixes.some(
    (p) => key.startsWith(p) && key.length > p.length,
  );
  if (!matched) return null;

  return { bucket: bucket as R2BucketName, key };
}

/** `parseClientRef`, but throws `R2RefRefused` instead of returning null. */
export function requireClientRef(
  value: unknown,
  policy: ClientRefPolicy,
): { bucket: R2BucketName; key: string } {
  const parsed = parseClientRef(value, policy);
  if (!parsed) {
    // Deliberately non-specific: the caller does not learn whether the object
    // exists, which bucket it is in, or why it was refused.
    throw new R2RefRefused('That file reference isn’t valid for this upload.');
  }
  return parsed;
}

// ---------------------------------------------------------------------------
// Policy builders — one per flow, so the expected prefix lives next to the
// tenancy id it is derived from rather than being retyped at each call site.
//
// EVERY id passed to these MUST already be authorised (event membership,
// vendor ownership, guest session). These builders scope a key to an id; they
// do not establish that the caller owns that id.
// ---------------------------------------------------------------------------

/** Save-the-Date builder media: background photo, hero video, video poster. */
export function stdMediaPolicy(eventId: string): ClientRefPolicy {
  return {
    prefixes: [
      `events/${eventId}/std-background/`,
      `events/${eventId}/std-video/`,
      `events/${eventId}/std-video-poster/`,
    ],
  };
}

// ---------------------------------------------------------------------------
// SEC-6 · the Save-the-Date video's THREE roles, each pinned to its OWN prefix.
//
// `stdMediaPolicy` above is the union used by the WRITE action. It is too wide
// for the read/serve path: under it a `videoKey` could name a poster object (or
// a background), which is exactly the "screen object A, serve object B" shape
// this whole fix exists to remove. So the gate uses one policy per role.
//
// The trailing slash is doing real work here: `events/1/std-video/` can never
// match `events/1/std-video-poster/x` (the character after `std-video` is `-`,
// not `/`), so the two roles are disjoint by construction.
// ---------------------------------------------------------------------------

/** The couple's uploaded Save-the-Date video — the SOURCE object they PUT. */
export function stdVideoSourcePolicy(eventId: string): ClientRefPolicy {
  return { prefixes: [`events/${eventId}/std-video/`] };
}

/** The client-extracted poster frame — the object the NSFW screen classifies. */
export function stdVideoPosterPolicy(eventId: string): ClientRefPolicy {
  return { prefixes: [`events/${eventId}/std-video-poster/`] };
}

/**
 * The key segment that marks a SEALED, screened object.
 *
 * Everything under `events/{id}/std-screened/` is written by the service-role
 * screen ONLY, as a server-side copy of bytes that were just classified. It is
 * what the public guest page is served, and it is the reason a post-approval
 * byte swap of the couple's upload cannot reach a guest: the swap lands on the
 * SOURCE object, which nothing public reads any more.
 *
 * That guarantee is only as good as the promise that no client can write here,
 * which is why the segment is RESERVED — `/api/upload` refuses any key
 * containing it, for every bucket and every branch (see
 * `pathPrefixIsAcceptable`). If you add another presigning route, it must call
 * that helper too.
 */
export const R2_SEALED_SEGMENT = 'std-screened';

/** Sealed, screened Save-the-Date objects. Service-role written; never client. */
export function stdSealedPolicy(eventId: string): ClientRefPolicy {
  return { prefixes: [`events/${eventId}/${R2_SEALED_SEGMENT}/`] };
}

/** Every key segment no client-driven upload may ever produce. */
export const R2_RESERVED_KEY_SEGMENTS: ReadonlySet<string> = new Set([R2_SEALED_SEGMENT]);

/**
 * Is this server-sanitised object-key path safe to presign a client PUT for?
 *
 * Two refusals, both structural:
 *
 *  1. **A reserved segment** — `std-screened` holds the sealed copies the guest
 *     page serves. A client that could PUT there would overwrite screened bytes
 *     at a key that already carries an `approved` verdict, which is the entire
 *     bypass in a different costume.
 *
 *  2. **A `:` anywhere in the path** — an object key is not a URL, and no
 *     legitimate producer in this system emits one (every key is
 *     `randomUUID()` + a sanitised filename under a sanitised prefix). A colon
 *     is how a key becomes URL-SHAPED, and a URL-shaped key is what let an
 *     attacker create a real R2 object at `http:/evil.example/v/x.mp4`, get a
 *     genuine fingerprint for it, and have the browser resolve the same string
 *     to a foreign origin. The read path no longer accepts such a ref at all —
 *     this removes the ability to mint the decoy in the first place.
 *
 * Takes the ALREADY-SANITISED path (post `sanitizePathPrefix`), because that is
 * what actually becomes the key.
 */
export function pathPrefixIsAcceptable(sanitisedPath: string): boolean {
  if (typeof sanitisedPath !== 'string' || sanitisedPath.length === 0) return false;
  for (const segment of sanitisedPath.split('/')) {
    if (R2_RESERVED_KEY_SEGMENTS.has(segment)) return false;
    if (segment.includes(':')) return false;
  }
  return true;
}

/** Anything the couple uploads under their own event folder in media. */
export function eventMediaPolicy(eventId: string): ClientRefPolicy {
  return { prefixes: [`events/${eventId}/`] };
}

/**
 * A wish's photo on the E-Gifts wish list (owner 2026-10-08). PUBLIC on purpose:
 * it is a picture of a thing the couple would love, drawn on the guest's gift
 * page — never a payment detail. Its own folder under the event, so a ref posted
 * for a wish can name nothing else of the event's (not the hero, not a QR).
 */
export function wishPhotoPolicy(eventId: string): ClientRefPolicy {
  return { prefixes: [`events/${eventId}/wish-list/`] };
}

/**
 * A guest's SCREENSHOT of what they sent (E-Gifts › a gift record, owner
 * 2026-10-08: "they also give screenshot of their payment"). PRIVATE, under its
 * own ROOT prefix — the same class as a payment receipt: a picture of the
 * guest's own GCash, Maya or bank confirmation, with their name and account on
 * it. Only the couple may ever be shown it; there is no public URL.
 *
 * Two policies, one folder shape (`gift-shots/<event>/<guest>/…`):
 *   · `giftShotPolicy`      — what ONE guest may name when they record a gift:
 *                             their own folder, and nothing of another guest's;
 *   · `giftShotEventPolicy` — the whole event's folder, for the host's read and
 *                             for the sweep that deletes them with the event.
 * The key is minted by the server from the guest's session (`/api/guest-selfie`,
 * purpose `gift-shot`) — the browser never chooses the path.
 */
export function giftShotPolicy(eventId: string, guestId: string): ClientRefPolicy {
  return { bucket: 'setnayan-thread-files', prefixes: [`gift-shots/${eventId}/${guestId}/`] };
}

/**
 * ⏳ The Event Ultra countdown video's finished MP4 (owner, planning session 7 Dec 2026): PRIVATE, under the event's own
 * folder in the thread-files bucket, read only through the guarded door (a host, or the booked lights-and-sounds
 * supplier it was sent to) and only until the event day ends (lib/countdown-video-file.server.ts).
 */
export function countdownVideoPolicy(eventId: string): ClientRefPolicy {
  return { bucket: 'setnayan-thread-files', prefixes: [`events/${eventId}/countdown-video/`] };
}

export function giftShotEventPolicy(eventId: string): ClientRefPolicy {
  return { bucket: 'setnayan-thread-files', prefixes: [`gift-shots/${eventId}/`] };
}

/** Pabuya / e-gift QR images the couple uploads for their guests. */
/**
 * Where a NEW Pabuya gift QR may be written: the private bucket, under its own
 * ROOT prefix.
 *
 * ⚖ TWO CHANGES, ONE RULING. DECISION_LOG 2026-07-30 moved off-platform vendor
 * payment receipts out of the public bucket and paired that with a
 * `bucketForPrefix` rule "so a future server-side writer that routes by prefix
 * cannot land these in the public bucket by omission. That omission is exactly
 * how they got there." A gift QR is the same class — an image encoding a bank
 * account number — so it gets the same treatment, not half of it.
 *
 * 🔑 THE ROOT PREFIX IS WHAT MAKES THE SECOND HALF POSSIBLE. `bucketForPrefix`
 * matches on `startsWith`, so a key shaped `events/<uuid>/pabuya/…` — where the
 * meaningful segment sits in the MIDDLE, behind an unpredictable id — can never
 * have a rule written for it. `pabuya-qr/<eventId>/` can. Keeping the old shape
 * would have been "moved the bucket" while quietly dropping the defence the
 * ruling actually asked for.
 *
 * ⚠ It also leaves `eventMediaPolicy`'s superset. That policy admits all of
 * `events/<id>/` in the PUBLIC bucket, so while gift QRs lived there a host
 * could post their own QR key into a site-chrome field and have the wedding
 * site serve it to a passer-by, with no recognition gate. Out of that namespace,
 * that is simply not expressible.
 */
export function pabuyaQrPolicy(eventId: string): ClientRefPolicy {
  return {
    bucket: 'setnayan-thread-files',
    prefixes: [`pabuya-qr/${eventId}/`],
  };
}


/**
 * 📸 A couple's photo approved onto a supplier's service card, NON-public copy (owner 2026-10-30, #7089) — the
 * server makes it at Approve as `couple-looks/<share_id>/<attempt>.<ext>` in the private thread-files bucket; the
 * key is written only by SECURITY DEFINER doors and CHECK-pinned to the share's own id. Scoped to ONE share's
 * folder, so a signed URL can never be minted for another share's copy.
 */
export function couplePhotoLookPolicy(shareId: string): ClientRefPolicy {
  return { bucket: 'setnayan-thread-files', prefixes: [`couple-looks/${shareId}/`] };
}

/** Seating walkthrough zone videos. */
export function walkthroughVideoPolicy(eventId: string, zoneId: string): ClientRefPolicy {
  return { prefixes: [`zone-walkthroughs/${eventId}/${zoneId}/`] };
}

/** Patiktok source clips captured for one event. */
export function patiktokClipPolicy(eventId: string): ClientRefPolicy {
  return { prefixes: [`patiktok/clips/${eventId}/`] };
}

/**
 * A guest's own day-of selfie, scoped to their event + guest row. PRIVATE bucket since 2026-12-23: a selfie is face
 * data, so it is shown only through a signed link (`displayUrlForGuestPhoto`, lib/uploads.ts).
 */
export function guestSelfiePolicy(eventId: string, guestId: string): ClientRefPolicy {
  return { bucket: 'setnayan-thread-files', prefixes: [`events/${eventId}/guest-selfies/${guestId}/`] };
}

/** Where selfies were written before 2026-12-23. For DELETING only — nothing may write a new one here. */
export function legacyGuestSelfiePolicy(eventId: string, guestId: string): ClientRefPolicy {
  return { prefixes: [`events/${eventId}/guest-selfies/${guestId}/`] };
}

/** Every selfie of ONE event — for a surface already allowed to show that event's guests. */
export function guestSelfieEventPolicy(eventId: string): ClientRefPolicy {
  return { bucket: 'setnayan-thread-files', prefixes: [`events/${eventId}/guest-selfies/`] };
}

/**
 * A Papic seat camera's own capture — the raw, its poster frame and its web
 * copy, as recorded by `recordSeatCapture` / `persistSeatClipWebCopy`
 * (app/papic/actions.ts).
 *
 * Every live seat path presigns with `papicSeatToken`, and `/api/upload`'s seat
 * branch then mints the key SERVER-SIDE under `papic/event-<event>/seat-<seat>/`
 * — measured in production 2026-09-10, all 14 captures. Pinning the recorded
 * ref to that folder is what stops a camera's claimer handing the recording
 * action a key from somewhere else: the row is written by the SERVICE ROLE, and
 * the full-resolution sweep later deletes whatever that key names.
 *
 * ⚠ `papic/seat-<seat_index>/` IS ALSO ACCEPTED, and it is NOT a tenancy: the
 * dark-launched Camera Bridge (`lib/camera-bridge/papic-sink.ts`, visible only
 * behind `?bridge=demo` or `NEXT_PUBLIC_CAMERA_BRIDGE_ENABLED`) still presigns
 * through the generic branch with that prefix, so its keys carry the seat's
 * INDEX and no event. Accepting it keeps that path recording; it is safe only
 * because no cleanup job will ever DELETE such a key (lib/cleanup-delete-scope.ts
 * holds Papic deletes to `papic/event-<event>/…`). Moving the bridge onto
 * `papicSeatToken` retires this line.
 */
export function papicSeatCapturePolicy(
  eventId: string,
  seatId: string,
  seatIndex: number | null,
): ClientRefPolicy {
  const prefixes = [`papic/event-${eventId}/seat-${seatId}/`];
  if (typeof seatIndex === 'number' && Number.isInteger(seatIndex) && seatIndex >= 0) {
    prefixes.push(`papic/seat-${seatIndex}/`);
  }
  return { prefixes };
}

/** A vendor's payment QR image. */
/**
 * A supplier's payment QR. PRIVATE, under its own ROOT prefix.
 *
 * ⚖ OWNER RULING 2026-09-17 — the couples' disclosure rule extends to suppliers.
 * Asked rather than inferred: DECISION_LOG 2026-09-15 records that the wallet
 * ruling was issued separately from the bank one because "widening a disclosure
 * rule past what was asked is how the next person inherits a decision nobody
 * made". Done now because `vendor_payment_methods` held ZERO rows — so this is
 * a policy change, not the migration it becomes once suppliers start uploading.
 *
 * 🔑 A NEW ROOT, NOT `vendors/<id>/payment-qr/`. The old shape put the
 * meaningful segment in the MIDDLE, behind an unpredictable id, where
 * `bucketForPrefix` (which matches `startsWith`) can never reach it — and the
 * `vendors/` root cannot carry a rule either, because vendor VERIFICATION
 * documents share it and belong in a different bucket. Its own root is the only
 * shape that lets the defence-in-depth half of the 2026-07-30 ruling exist.
 *
 * The id is still a VENDOR id: `VENDOR_ROOTS` in lib/upload-prefix-tenancy.ts
 * must name this root, or the resolver defaults it to an EVENT id and every
 * upload is refused 403.
 */
export function vendorPaymentQrPolicy(vendorProfileId: string): ClientRefPolicy {
  return {
    bucket: 'setnayan-thread-files',
    prefixes: [`vendor-payment-qr/${vendorProfileId}/`],
  };
}


/**
 * Anything a vendor uploads under their OWN folder in the public media bucket —
 * logo, portfolio, services, showcase, booth posters. Broader than the
 * per-surface policies above, but still hard-pinned to one vendor id.
 */
export function vendorOwnedMediaPolicy(vendorProfileId: string): ClientRefPolicy {
  return { prefixes: [`vendors/${vendorProfileId}/`] };
}

/**
 * 📐 A venue's floor plan (owner 5 Dec 2026, "VENUES READ A FLOOR PLAN INTO SPACES"): uploaded through `/api/upload` to
 * the shop's PRIVATE `supplier-files/<shop>/floor-plans/` (no new bucket, no new root), then read by
 * `lib/floor-plan-read.server.ts`. Pinned to the shop's own folder: a ref naming another shop's plan is refused.
 */
export function floorPlanPolicy(vendorProfileId: string): ClientRefPolicy {
  return {
    bucket: 'setnayan-thread-files',
    prefixes: [`supplier-files/${vendorProfileId}/floor-plans/`],
  };
}

/**
 * A vendor's verification documents. The ONE client-ref flow that legitimately
 * targets a private bucket, so it names it explicitly — and is pinned hard to
 * the vendor's own folder.
 */
export function vendorVerificationDocPolicy(vendorProfileId: string): ClientRefPolicy {
  return {
    bucket: 'setnayan-vendor-verification',
    prefixes: [`vendors/${vendorProfileId}/verification/`],
  };
}

/**
 * SEC-1 lane #1 — which ROOT SEGMENT may be written to which PRIVATE bucket.
 *
 * `/api/upload`'s generic branch lets any authenticated caller name the bucket
 * AND the pathPrefix. Keys are minted server-side (`randomUUID()`), so nothing
 * can be overwritten — the exposure is WRITE POLLUTION: putting arbitrary bytes
 * into a private bucket under a prefix belonging to a different flow. That
 * matters because humans and jobs read those prefixes: an admin reviews
 * `vendors/…/verification/` to approve a business, and dispute evidence is read
 * out of `thread-files`. Junk landing there is not a disclosure, it is an
 * integrity and review-queue problem.
 *
 * ⚠ SCOPED TO THE FOUR PRIVATE BUCKETS ON PURPOSE. `setnayan-media` is public by
 * design (`R2_PUBLIC_URL` serves it unsigned) and carries the overwhelming
 * majority of call sites with a genuinely long tail of prefixes — `events/`,
 * `vendors/`, `editorial/`, `hero-videos/`, `hero-frames/`, `living-heroes/`,
 * `editorial-vendor/`, `locked-qr-proof/`, `papic/`, `profile-photo/`,
 * `onboarding/`, `zone-walkthroughs/`, `taxonomy/`… A fail-closed allowlist over
 * THAT set would be a production risk out of proportion to the benefit, because
 * one missed prefix silently breaks a real upload. Media pollution is a cost and
 * abuse-rate concern, tracked separately; the private buckets are the security
 * boundary, and their call sites are few enough to enumerate exhaustively (they
 * were, by grepping every `bucket="…"` / `bucket: '…'` occurrence).
 *
 * ⚠ THIS IS CONTAINMENT, NOT TENANCY. It proves the prefix FAMILY belongs to the
 * bucket; it does NOT prove the caller owns the id inside it — `paperwork/{other
 * event}/…` still satisfies this map. Per-flow tenancy binding is the remaining
 * half of lane #1 and needs each call site to authorise its own id (the
 * `paperworkScanPolicy` treatment, applied at ~40 sites). What this closes is
 * the cross-BUCKET jump, which is the part no call site can defend against.
 */
const PRIVATE_BUCKET_ROOTS: ReadonlyMap<R2BucketName, ReadonlySet<string>> = new Map([
  // Payment screenshots · dispute evidence · chat attachments.
  // ⚠ `payment-proof` was MISSING until 2026-08-07 while
  // vendor-itemization-card.tsx minted exactly that prefix, so every receipt a
  // couple attached to a vendor payment was refused with a 400 at
  // app/api/upload/route.ts. Add a root here when a new uploader is written,
  // or the upload is rejected and only the widget shows it.
  // `pabuya-qr` added 2026-09-17 — the couple's gift QR moved out of the public
  // bucket. Its own ROOT rather than `events/…` so bucketForPrefix can carry a
  // defence-in-depth rule for it (see pabuyaQrPolicy).
  // `chat` added 2026-10-28 (CHAT FILES) — a video up to 50 MB cannot ride the
  // send action, so the phone presigns `chat/<thread>/<own uid>` here; the route
  // checks thread membership AND that the folder is the caller's own.
  // `supplier-files` added 2026-11-12 (Piece 3b, a supplier's files for one event) — the shop's PRIVATE stored copies
  // under `supplier-files/<shop>/<event>/`; its own root (never `vendors`, which must not reach this bucket) so the
  // vendor tenancy binds the id to the caller's own shop, and the database refuses a stored copy outside that folder
  // (guard_supplier_media_own_folder).
  ['setnayan-thread-files', new Set(['events', 'payments', 'payment-screenshots', 'payment-proof', 'pabuya-qr', 'vendor-payment-qr', 'chat', 'supplier-files'])],
  // Scanned legal paperwork (shares the bucket with contracts + receipts).
  ['setnayan-vendor-contracts', new Set(['paperwork'])],
  // DTI / BIR 2303 / Mayor's Permit / IDs, per vendor.
  // `vendor-originals` added 2026-11-04 — the PRIVATE clean copy of every marked
  // supplier photo (supplier_photo_originals), so a shop can be re-marked when it
  // gains or loses Verified. Never shown; vendor-scoped like the verification docs.
  ['setnayan-vendor-verification', new Set(['vendors', 'vendor-originals'])],
  // Admin-authored catalogue art.
  ['setnayan-samples', new Set(['refinements', 'taxonomy'])],
]);

/**
 * Fail-closed for the private buckets, permissive for public media.
 *
 * `sanitisedPrefix` must already have been through `sanitizePathPrefix` +
 * `pathPrefixIsAcceptable`; this only judges the ROOT segment against the bucket.
 */
export function privateBucketRootIsAllowed(
  bucket: R2BucketName,
  sanitisedPrefix: string,
): boolean {
  const allowed = PRIVATE_BUCKET_ROOTS.get(bucket);
  if (!allowed) return true; // public media — not this function's business
  const root = sanitisedPrefix.split('/')[0] ?? '';
  return allowed.has(root);
}

/**
 * A shop's uploaded contract: the private contracts bucket, and only that shop's folder (`<shop>/<stamp>/<file>`,
 * `vendor-dashboard/contracts/actions.ts`). The shop id MUST come from the contract row the reader was allowed to read.
 */
export function vendorContractFilePolicy(vendorProfileId: string): ClientRefPolicy {
  return {
    bucket: 'setnayan-vendor-contracts',
    prefixes: [`${vendorProfileId}/`],
  };
}

/**
 * A couple's scanned legal paperwork — PSA / CENOMAR / marriage licence.
 *
 * ⚠ TARGETS A PRIVATE BUCKET, so it names it explicitly. The uploader writes to
 * `paperwork/{eventId}/{documentType}/…` in `setnayan-vendor-contracts`
 * (`paperwork/page.tsx` → `<FileUpload bucket="vendor-contracts">`), which shares
 * a bucket with signed contracts and platform receipts. Scoping to the EVENT
 * segment is what stops one host naming another event's paperwork — or any
 * contract key — and having it signed back to them.
 *
 * Deliberately scoped to the event and NOT to the document type: the host may
 * legitimately re-file a scan under a corrected type, and the tenancy that
 * matters is the event.
 */
export function paperworkScanPolicy(eventId: string): ClientRefPolicy {
  return {
    bucket: 'setnayan-vendor-contracts',
    prefixes: [`paperwork/${eventId}/`],
  };
}

/**
 * A host's own off-platform payment receipt on the budget ledger.
 *
 * ⚠ CORRECTED 2026-08-07. This used to omit `bucket` — which defaults to the
 * PUBLIC media bucket — and list `budget/<id>/` + `payments/<id>/`, two prefixes
 * NO uploader has ever produced. The one uploader
 * (`_components/vendor-itemization-card.tsx`) writes
 * `payment-proof/events/<id>/` into the PRIVATE thread-files bucket, so the
 * policy could never match, and a non-matching ref is dropped to NULL by design.
 * The receipt was discarded on every single attempt.
 *
 * A bank-transfer screenshot is a private document, so the private bucket is
 * also the correct home; the reader signs a short-lived GET.
 *
 * ⛔ Do NOT "fix" a future variant by moving the prefix to `payments/<eventId>`:
 * `lib/upload-prefix-tenancy.ts` treats `payments` as an ORDER root, so an event
 * id underneath it is checked against the orders table and 403s.
 */
export function budgetPaymentProofPolicy(eventId: string): ClientRefPolicy {
  return {
    bucket: 'setnayan-thread-files',
    prefixes: [`payment-proof/events/${eventId}/`],
  };
}

/**
 * The folder a couple's DEPOSIT receipt is filed under — the screenshot they
 * attach when they lock with a downpayment, or record a deposit afterwards
 * (`event_vendors.deposit_proof_url`, written by `vendors/actions.ts` through
 * `lib/deposit-proof.server.ts`).
 *
 * 🔒 WHY IT LIVES HERE (N5, 2026-09-11). Those receipts used to be written
 * under `deposit-proof/<eventId>/` — a prefix `bucketForPrefix` routes to the
 * PUBLIC media bucket — and stored as a permanent public URL: a bank or GCash
 * screenshot, readable by anyone the link reached. Under `payment-proof/` the
 * PREFIX alone routes it to the private thread-files bucket, beside the host's
 * other receipts, and it is read back only through `depositProofPolicy` below.
 *
 * No trailing slash: this is the upload `pathPrefix`; the policy adds it.
 */
export function depositProofFolder(eventId: string): string {
  return `payment-proof/events/${eventId}/deposit`;
}

/**
 * READ side of a deposit receipt: the private thread-files bucket, and only
 * this event's deposit folder. The event id MUST come from the booking row the
 * caller was allowed to read (the couple's own, the supplier's own client, or
 * the admin's queue) — never from the stored value.
 */
export function depositProofPolicy(eventId: string): ClientRefPolicy {
  return {
    bucket: 'setnayan-thread-files',
    prefixes: [`${depositProofFolder(eventId)}/`],
  };
}

/**
 * A buyer's payment-proof screenshot on their OWN order.
 *
 * ⚠ Unlike `budgetPaymentProofPolicy` above, this one IS a confidentiality
 * boundary: the uploader (`orders/[orderId]/page.tsx`,
 * `booking-fees/[orderId]/page.tsx`) writes to the PRIVATE thread-files bucket,
 * and the stored ref is later presigned and rendered **to an admin** on the
 * reconciliation screen. `displayUrlForStoredAsset` signs whatever bucket the
 * ref names, so an unchecked ref here is a read oracle over every private
 * bucket, with an admin's eyeballs as the output device.
 *
 * `orderId` is safe to key on: both call sites load the order with
 * `.eq('user_id', user.id)` before this runs, so the caller has already been
 * proven to own it.
 */
export function orderPaymentProofPolicy(orderId: string): ClientRefPolicy {
  return {
    bucket: 'setnayan-thread-files',
    prefixes: [`payments/${orderId}/`],
  };
}

/**
 * The same screenshot, but posted from the inline checkout drawer BEFORE the
 * order row exists — so it cannot be keyed on `order_id`. The drawer uploads
 * under the event; accept the buyer's own user id too, since that is the other
 * server-known key the historical uploader used.
 */
export function inlineCheckoutProofPolicy(
  eventId: string | null,
  userId: string,
): ClientRefPolicy {
  // The AI subscription is the one eventless SKU, so `eventId` is legitimately
  // null there. Emit only the prefixes that are real — a `${null}` interpolated
  // into a prefix would be a degenerate rule that silently matches nothing.
  const prefixes = [`payment-screenshots/inline-checkout/${userId}/`];
  if (eventId) prefixes.unshift(`payment-screenshots/inline-checkout/${eventId}/`);
  return { bucket: 'setnayan-thread-files', prefixes };
}

/**
 * READ side of a payment-proof screenshot (`payments.screenshot_url`): every
 * folder an uploader of THIS order's proof may have used — the order's own
 * `payments/<orderId>/` (pay panel, booking-fee page, Papic guest buy) and the
 * inline checkout drawer's `payment-screenshots/inline-checkout/<event|user>/`
 * (written before the order row exists). Composed from the two WRITE policies
 * above so the reader can never accept a folder no writer uses — nor miss one
 * a writer does.
 *
 * Every id MUST come from the order row the caller has already been allowed to
 * read (the buyer's own order, a vendor's own fee order, or the admin queue) —
 * never from the stored value itself.
 */
export function paymentProofPolicy(args: {
  orderId: string;
  eventId: string | null;
  userId: string | null;
}): ClientRefPolicy {
  const prefixes = [...orderPaymentProofPolicy(args.orderId).prefixes];
  if (args.userId) prefixes.push(...inlineCheckoutProofPolicy(args.eventId, args.userId).prefixes);
  else if (args.eventId) prefixes.push(`payment-screenshots/inline-checkout/${args.eventId}/`);
  return { bucket: 'setnayan-thread-files', prefixes };
}

/**
 * Force-majeure / dispute evidence a couple attaches on their own event.
 *
 * The one uploader (`disputes/page.tsx`, `<FileUpload bucket="thread-files">`)
 * writes `events/<eventId>/disputes/…` in the PRIVATE thread-files bucket.
 * Scoped to the event's `disputes/` folder, not merely to `events/<eventId>/`,
 * so a dispute can never be used to have the server sign another thread-files
 * object that happens to live under the same event.
 */
export function disputeEvidencePolicy(eventId: string): ClientRefPolicy {
  return { bucket: 'setnayan-thread-files', prefixes: [`events/${eventId}/disputes/`] };
}

/**
 * Admin-authored catalogue art in the PRIVATE `setnayan-samples` bucket — the
 * category tile photos (`taxonomy/<tile>/`) and the onboarding refinement
 * photos (`refinements/<leaf>/`) the taxonomy studio uploads. Shown to couples
 * on Explore and in onboarding, so it is signed on the way out — but only from
 * the two roots the studio writes (the same two `privateBucketRootIsAllowed`
 * admits for this bucket).
 */
export function catalogueArtPolicy(): ClientRefPolicy {
  return { bucket: 'setnayan-samples', prefixes: ['taxonomy/', 'refinements/'] };
}

/**
 * A vendor's proof-of-downpayment / remembrance photo on a locked-QR invite.
 *
 * ⚠ The uploader writes to a FLAT, untenanted `locked-qr-proof/` prefix
 * (`locked-qr-generator.tsx`), so this contains the ref to the public media bucket
 * under that prefix — it cannot prove the object belongs to this vendor.
 * Containment, not ownership, exactly like `editorialVendorMediaPolicy`. Tightening
 * it needs the uploader to move to `locked-qr-proof/{vendorProfileId}/`.
 */
export function lockedQrProofPolicy(): ClientRefPolicy {
  return { prefixes: ['locked-qr-proof/'] };
}

/**
 * Vendor-submitted editorial media for a couple's site.
 *
 * ✅ NOW TENANTED (SEC-1 lane #3, 2026-07-30). This used to read: *"the uploader
 * writes to a FLAT, untenanted `editorial-vendor/` prefix, so this policy can only
 * CONTAIN the ref — it cannot prove the object belongs to this vendor. Containment,
 * not ownership."* That was the last SEC-1 item a guard alone could not fix, because
 * the weakness was in the KEY LAYOUT rather than in the check.
 *
 * `editorial-media-studio.tsx` now uploads to
 * `editorial-vendor/{vendorProfileId}/{eventId}/`, so this proves **ownership**: a
 * vendor cannot name another vendor's editorial media — nor their own media from a
 * DIFFERENT couple's event — and have it accepted onto this event's editorial page.
 * That second half matters as much as the first: these refs are presigned onto the
 * couple's PUBLIC editorial site.
 *
 * Migration-free by luck of timing: `editorial_vendor_media` had **0 rows** in prod
 * when this landed, so there were no flat-prefix objects to move. Had there been,
 * this needed a backfill first — a reader of an old flat key would now be refused.
 */
export function editorialVendorMediaPolicy(
  vendorProfileId: string,
  eventId: string,
): ClientRefPolicy {
  return { prefixes: [`editorial-vendor/${vendorProfileId}/${eventId}/`] };
}

/**
 * A file shared in a conversation — the ONLY thing `/api/chat/attachment` will
 * sign.
 *
 * 🚪 THE DOOR THIS SHUT (2026-09-10). The route used to read the stored value
 * through `displayUrlForStoredAsset`, whose contract is to pass any non-`r2://`
 * value through verbatim — so a row carrying `https://wa.me/…`, `viber://…` or
 * `m.me/…` rendered as a file card on setnayan.com and 302-redirected the
 * reader to WhatsApp or Viber: a way out of the app AND an open redirect.
 *
 * Scoped to the THREAD, not the sender: every party to a conversation may open
 * every file in it. The per-sender folder (`chat/<thread>/<uid>/`) is enforced
 * where it matters — on WRITE, by the database (migration 20271221089848), so
 * a row can only name its own sender's file.
 */
export function chatAttachmentPolicy(threadId: string): ClientRefPolicy {
  return { bucket: 'setnayan-thread-files', prefixes: [`chat/${threadId}/`] };
}
