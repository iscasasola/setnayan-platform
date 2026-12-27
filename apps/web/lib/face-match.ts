import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { readInChunks } from '@/lib/read-all-pages';
import { readWhole } from '@/lib/read-whole';
import { planAutoTags, type EnrollmentVec } from '@/lib/face-match-core';
import { accountSeedsForEvent } from '@/lib/account-face-profile';
import { isDataPrivacyControlActive } from '@/lib/data-privacy-controls';
import { resolveFaceTagging } from '@/lib/face-tagging-gate';

// Papic face auto-tagging — server-side MATCHER ("match-on-our-server").
//
// The capturing phone computes a face descriptor per detected face (on-device,
// face-api.js) and sends just those vectors here. We compare them — pure number
// math, no model, no cloud face API — against the event's enrolled guest
// descriptors and write auto_face tags. The face IMAGES never go to any
// recognition service; only the small vectors move, and the guest vectors never
// leave our server. Per-event scoped, consent-gated. Best-effort: a failure here
// never breaks a capture (untagged-still-delivered guarantee covers it).
//
// Dormant until enrollments carry vectors: today guest_face_enrollments.face_vector
// is filled only once the on-device embedder ships + a model is hosted, so with
// no enrolled vectors this is a clean no-op.

type SourceTable = 'papic_photos' | 'papic_guest_captures';
type Admin = ReturnType<typeof createAdminClient>;

/**
 * Auto-tag one capture from the face descriptors detected in it. Fetches the
 * event's consented, non-revoked enrollments that have a stored vector, runs the
 * pure matcher (euclidean bands, dedupe), and writes auto_face photo_tags.
 * There is no per-photo tag limit (owner 2026-08-06); the DB trigger keeps only a 100,000 abuse backstop;
 * ON CONFLICT dedupes against existing QR/manual tags. Never throws.
 */
export async function autoTagCapture(params: {
  eventId: string;
  sourceTable: SourceTable;
  photoId: string;
  /** One descriptor per face detected in the capture (from the on-device embedder). */
  faceVectors: number[][];
}): Promise<{ autoTagged: number }> {
  const { eventId, sourceTable, photoId, faceVectors } = params;
  try {
    if (!eventId || !photoId || !Array.isArray(faceVectors) || faceVectors.length === 0) {
      return { autoTagged: 0 };
    }
    const admin = createAdminClient();

    // FAIL-CLOSED BIOMETRIC GATES (One-Pool spec §3.4). Both must hold before a
    // descriptor is EVER matched or persisted as a tag — the server backstop for
    // the client mode gate (a crafted POST that transmits vectors to a Mode-B /
    // control-off event is dropped here):
    //   (1) the /admin/data-privacy 'face_enrollment' control is ACTIVE — until
    //       now this control had ZERO runtime callers, so it was a paper record;
    //   (2) the event resolves to mode_a (christening/debut are forced mode_b).
    if (!(await isDataPrivacyControlActive('face_enrollment'))) return { autoTagged: 0 };
    // The EFFECTIVE mode — automatic when the event's Papic is active (owner
    // 2026-09-30), the couple's "off" still wins (lib/face-tagging-gate.ts).
    if ((await resolveFaceTagging(admin, eventId)).mode !== 'mode_a') return { autoTagged: 0 };

    // WHO IS SEARCHED FOR — the one read, shared with the end-of-event rescan (`searchedEnrollments`).
    const searched = await searchedEnrollments(admin, eventId);
    if (searched.length === 0) return { autoTagged: 0 };

    // Existing tags on this photo (QR/manual/auto) INCLUDING tombstoned removals:
    // a removed guest is never re-tagged (gravestone rule, 20270131081062).
    // There is no per-photo tag count to fill any more (owner 2026-08-06).
    // 🔒 AN UNREAD TAG LIST IS NOT AN EMPTY ONE (2026-10-31): a failed read used to fall through as "nobody is
    // tagged here yet", so every tombstone on the photo stopped excluding its guest. It now writes nothing.
    const { data: existing, error: existingErr } = await readWhole(() =>
      admin.from('photo_tags').select('guest_id', { count: 'exact' }).eq('source_table', sourceTable).eq('source_id', photoId).order('id'),
    );
    if (existingErr) console.error('[supabase-error] lib/face-match.ts · from:photo_tags.select(existing)', existingErr);
    if (existingErr || !existing) return { autoTagged: 0 };
    const alreadyTaggedGuestIds = (existing as Array<{ guest_id: string }>).map((r) => r.guest_id);

    const plan = planAutoTags({ faceVectors, enrollments: searched, alreadyTaggedGuestIds });
    if (plan.autoTags.length === 0) return { autoTagged: 0 };

    // Write auto_face tags. The (source_table, source_id, guest_id) unique
    // constraint dedupes; no tag cap applies.
    const rows = plan.autoTags.map((t) => ({
      event_id: eventId,
      source_table: sourceTable,
      source_id: photoId,
      guest_id: t.guestId,
      source: 'auto_face',
    }));
    const { error: insErr } = await admin
      .from('photo_tags')
      .upsert(rows, { onConflict: 'source_table,source_id,guest_id', ignoreDuplicates: true });
    if (insErr) console.error('[supabase-error] lib/face-match.ts · from:photo_tags.upsert', insErr);
    if (insErr) return { autoTagged: 0 };

    return { autoTagged: rows.length };
  } catch {
    return { autoTagged: 0 };
  }
}

/**
 * WHO THE MATCHER SEARCHES FOR AT THIS EVENT — every consented, non-revoked enrolment with a vector (plus the
 * account seeds when that flag is on), kept only for guests who said "Yes, tag me". A failed read searches nobody.
 *
 * ONE read for both callers: `autoTagCapture` (per photo) and the end-of-event rescan (`lib/face-rescan.ts`, once
 * per event per run), so the rescan's "is anybody still to be found in this photo?" can never disagree with the
 * matcher it then calls. The GATES (DPO control, mode_a) stay with each caller.
 */
export async function searchedEnrollments(admin: Admin, eventId: string): Promise<EnrollmentVec[]> {
  // This event's consented, non-revoked enrollments that actually have a vector.
  const { data: enr, error } = await readWhole(() =>
    admin
      .from('guest_face_enrollments')
      .select('guest_id, face_vector', { count: 'exact' })
      .eq('event_id', eventId)
      .is('revoked_at', null)
      .not('consent_at', 'is', null)
      .not('face_vector', 'is', null)
      .order('id'),
  );
  if (error) console.error('[supabase-error] lib/face-match.ts · from:guest_face_enrollments.select', error);
  if (error || !enr || enr.length === 0) return [];

  const enrollments: EnrollmentVec[] = enr
    .map((r) => ({ guestId: r.guest_id as string, vector: r.face_vector as number[] }))
    .filter((e) => e.guestId && Array.isArray(e.vector) && e.vector.length > 0);

  // ACCOUNT-LEVEL FACE PROFILE seed (owner-locked 2026-06-26 reversal of
  // per-event scoping). When the flag is ON, also seed recognition with the
  // account-level profiles of users who are THEMSELVES guests at this event
  // (consented, non-revoked). Each account seed is keyed to that user's OWN
  // guest_id, so a match can only ever tag the person whose face it is
  // (guardrail #2). The pure matcher dedupes per guest, so a guest with both
  // an event enrollment AND account seeds collapses to one tag at the closest
  // distance. `accountSeedsForEvent` is a clean no-op when the flag is OFF.
  const accountSeeds = await accountSeedsForEvent(admin, eventId);
  for (const seed of accountSeeds) {
    for (const vector of seed.vectors) {
      if (Array.isArray(vector) && vector.length > 0) {
        enrollments.push({ guestId: seed.guestId, vector });
      }
    }
  }

  if (enrollments.length === 0) return [];

  // ⚖ ONLY A GUEST WHO SAID "YES, TAG ME" IS EVER SEARCHED FOR (owner
  // 2026-09-30, "A LATE SELFIE LOOKS BACK…": *"Only guests with a registered
  // selfie are matched; No / never-answered guests are never searched for."*).
  // An enrollment written before the question existed, or by a path that did
  // not ask it, carries no Yes — it is left out. A failed read matches nobody.
  const candidateIds = Array.from(new Set(enrollments.map((e) => e.guestId)));
  const { rows: wanting, error: wantErr } = await readInChunks<{ guest_id: string }>(candidateIds, (part) =>
    admin.from('guests').select('guest_id').eq('event_id', eventId).in('guest_id', part).eq('face_tagging_wanted', true),
  );
  if (wantErr) console.error('[supabase-error] lib/face-match.ts · from:guests.select(face_tagging_wanted)', wantErr);
  if (wantErr) return [];
  const wants = new Set(wanting.map((g) => g.guest_id));
  return enrollments.filter((e) => wants.has(e.guestId));
}
