import 'server-only';

import { createAdminClient } from './supabase/admin';
import { desiredMarkKind, pendingRemarks, remarkOne, type MarkKind, type OriginalRow } from './supplier-photo-remark.server';
import { shopMarkFromRow } from './supplier-mark-spec.server';
import { REMARKS_PER_PRESS } from './supplier-photo-remark-count';

/**
 * THE ADMIN "Refresh photo marks" JOB (owner 2026-12-04, "build button").
 *
 * The same re-mark `scripts/remark-supplier-photos.ts --apply` does for paired photos — `pendingRemarks` picks the
 * rows whose public copy carries a mark other than the one its shop should wear now (the Seal and plate before the
 * 2026-11-15 row mark, or a Verified change since), `remarkOne` re-stamps each from its PRIVATE clean copy and writes
 * it back AT THE SAME KEY. It runs on the server, which already holds the storage and database keys, so the owner
 * presses one button instead of copying keys into a terminal.
 *
 * Only the re-mark half: photos published before the mark existed (the script's "unmarked" half) are left to the
 * script — none were waiting when this was built (dry run, 4 Dec: 0).
 *
 * A few photos per press (`REMARKS_PER_PRESS`) so one press stays well inside a server function's time; the button
 * says how many remain. IDEMPOTENT: a re-marked row records its new `mark_kind` only after its bytes are written,
 * so a press that dies half-way is finished by the next one.
 *
 * 🔑 SERVICE ROLE, made HERE (never handed in): the shop read names `next_renewal_due_at`, which a browser session may
 * not SELECT (lib/security/shop-contact-is-not-session-readable.test.ts). The public bytes are written through the
 * publish door's own `putPublic` (lib/supplier-photo-publish.server.ts), so this file writes nothing to storage itself.
 */

type ShopRow = {
  vendor_profile_id: string;
  business_name: string | null;
  business_slug: string | null;
  logo_url: string | null;
  verification_state: string | null;
  next_renewal_due_at: string | null;
};

type Pending = { ok: true; rows: OriginalRow[]; slugs: Map<string, string | null> } | { ok: false; error: string };

/** Read every paired photo and its shop; answer the rows still wearing the wrong mark. Reads only. */
async function readPending(): Promise<Pending> {
  const db = createAdminClient();
  const originals = await db.from('supplier_photo_originals').select('id, vendor_profile_id, public_ref, original_ref, frame, mark_kind');
  if (originals.error) return { ok: false, error: `the photo list could not be read (${originals.error.message})` };
  const rows = (originals.data ?? []) as OriginalRow[];
  const shopIds = [...new Set(rows.map((r) => r.vendor_profile_id))];
  if (shopIds.length === 0) return { ok: true, rows: [], slugs: new Map() };
  const shops = await db
    .from('vendor_profiles')
    .select('vendor_profile_id, business_name, business_slug, logo_url, verification_state, next_renewal_due_at')
    .in('vendor_profile_id', shopIds);
  if (shops.error) return { ok: false, error: `the shops could not be read (${shops.error.message})` };
  const desired = new Map<string, MarkKind>();
  const slugs = new Map<string, string | null>();
  for (const s of (shops.data ?? []) as ShopRow[]) {
    desired.set(s.vendor_profile_id, desiredMarkKind(shopMarkFromRow(s).spec));
    slugs.set(s.vendor_profile_id, s.business_slug);
  }
  return { ok: true, rows: pendingRemarks(rows, desired), slugs };
}

export type RemarkCount = { ok: true; pending: number } | { ok: false; error: string };

/** The dry run the admin page shows beside the button: how many photos still wear an old mark. Writes nothing. */
export async function countPendingRemarks(): Promise<RemarkCount> {
  const p = await readPending();
  return p.ok ? { ok: true, pending: p.rows.length } : p;
}

export type RemarkRun =
  | { ok: true; remarked: number; failed: number; remaining: number | null; firstError: string | null }
  | { ok: false; error: string };

/** Re-mark up to `limit` pending photos from their clean copies. The one write; the admin action calls it. */
export async function runPendingRemarks(limit = REMARKS_PER_PRESS): Promise<RemarkRun> {
  const p = await readPending();
  const db = createAdminClient();
  if (!p.ok) return p;
  const [{ r2GetBytes, R2_BUCKETS }, { defaultDeps }, { parseStoredAsset }, { revalidateShopPage }] = await Promise.all([
    import('./r2'),
    import('./supplier-photo-publish.server'),
    import('./uploads'),
    import('./shop-page-cache'),
  ]);
  const painter = defaultDeps();
  const specs = new Map<string, Awaited<ReturnType<typeof painter.specFor>>>();
  const touched = new Set<string>();
  let remarked = 0;
  let failed = 0;
  let firstError: string | null = null;
  for (const row of p.rows.slice(0, limit)) {
    try {
      let shop = specs.get(row.vendor_profile_id);
      if (!shop) {
        shop = await painter.specFor(row.vendor_profile_id);
        specs.set(row.vendor_profile_id, shop);
      }
      const { spec, logoPng } = shop;
      const out = await remarkOne(row, spec, {
        getBytes: async (ref) => {
          const at = parseStoredAsset(ref);
          if (!at || at.kind !== 'r2' || at.bucket !== R2_BUCKETS.vendorVerification) throw new Error(`not a clean-copy ref: ${ref}`);
          return (await r2GetBytes({ bucket: R2_BUCKETS.vendorVerification, key: at.key })).bytes;
        },
        putBytes: async (ref, bytes) => {
          const at = parseStoredAsset(ref);
          if (!at || at.kind !== 'r2' || at.bucket !== R2_BUCKETS.media) throw new Error(`not a media ref: ${ref}`);
          await painter.putPublic(at.key, bytes);
        },
        setMarkKind: async (id, kind) => {
          const { error } = await db
            .from('supplier_photo_originals')
            .update({ mark_kind: kind, marked_at: new Date().toISOString() })
            .eq('id', id);
          if (error) throw new Error(error.message);
        },
        mark: (bytes, s) => painter.mark(bytes, s, logoPng),
      });
      if (out === 'remarked') {
        remarked += 1;
        touched.add(row.vendor_profile_id);
      }
    } catch (err) {
      failed += 1;
      const says = err instanceof Error ? err.message : String(err);
      firstError ??= says;
      console.error(`[photo-mark] admin re-mark failed for ${row.public_ref}`, err);
    }
  }
  for (const id of touched) revalidateShopPage(id, p.slugs.get(id));
  const after = await countPendingRemarks();
  return { ok: true, remarked, failed, remaining: after.ok ? after.pending : null, firstError };
}
