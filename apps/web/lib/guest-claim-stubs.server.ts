import 'server-only';
import { cache } from 'react';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { resolveCoverageLabels } from '@/lib/vendor-coverages';
import { readGuestScanNumbers } from '@/lib/supplier-scan.server';
import { fetchPublicScheduleBlocks, type ScheduleBlockRow } from '@/lib/schedule';
import { isCoordinatorPrepReleaseEnabled } from '@/lib/coordinator-prep-release';
import { plannedInstant } from '@/lib/run-of-show';
import { formatWallClock } from '@/lib/schedule-datetime-local';
import { checkedInClock } from '@/lib/find-your-seat';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { readLogoFrame } from '@/lib/open-shop-logo';
import { buildClaimStubs, type ClaimStub, type StubWindow } from '@/lib/claim-stubs';

/**
 * 🎟 ONE GUEST'S CLAIM STUBS AT ONE EVENT — for THEIR Event Hub only (owner 2026-12-07; the stub's shape and words are
 * `lib/claim-stubs.ts`). The caller has already resolved the guest from their pass; this never takes an id from the
 * browser. Runs on the service-role client, like `readGuestScanNumbers` beside it.
 *
 * One batched read:
 *   · the event's booked services with the scanner on — `event_claim_stub_services` (20271381536499), which asks the
 *     scanner's own booked-service rule (`supplier_scan_service_booked`) — the "To claim" stubs;
 *   · this guest's own numbers — `readGuestScanNumbers`, the ONE reader of a guest's claims;
 *   · the supplier's moment for a timed service (owner Q3): the booking's tasks in the couple's schedule
 *     (`event_schedule_tasks.vendor_id`), and the moments' times ONLY through the guests' one schedule fence
 *     (`fetchPublicScheduleBlocks` → `onlyWhatGuestsMaySee`). A task's words are never read; a moment guests may not
 *     see gives no time. No moment, no time shown.
 *
 * null = a read failed. The stubs then say "Couldn't read your stubs" — never an empty list, which would read as
 * "nothing to claim" (the honest-read rule, `lib/guests-read-is-honest.test.ts`).
 *
 * 🎫 THE SHOP'S LOGO rides on the same list (`logo_url` + its saved crop, tickets drawing 2026-12-08), turned into a
 * display URL beside it. A logo that cannot be read is null — the service's icon stands in — and never fails the
 * stubs.
 *
 * ✍ THE SUPPLIER'S ONE LINE (owner 2026-12-08) rides on the same list too (`stub_line`); `buildClaimStubs` trims it and
 * an empty one is null. No second query.
 *
 * ♻ ONE READ PER SCREEN: `cache()`d per request, so the ticket's strip and the list under it (Live, and Me) share one
 * read. The guest's phone asks again on the event day through `/api/guest/stubs` (`claim-stub-list.tsx`), which calls
 * this same reader.
 */
export const readGuestClaimStubs = cache(readGuestClaimStubsOnce);

async function readGuestClaimStubsOnce(eventId: string, guestId: string, venueTz: string): Promise<ClaimStub[] | null> {
  try {
    const admin = createAdminClient();
    const [services, numbers, blocks, tasks, labels] = await Promise.all([
      admin.rpc('event_claim_stub_services', { p_event_id: eventId }),
      readGuestScanNumbers(eventId, guestId),
      isCoordinatorPrepReleaseEnabled().then((staged) => fetchPublicScheduleBlocks(admin, eventId, staged)),
      admin.from('event_schedule_tasks').select('block_id, vendor_id').eq('event_id', eventId).not('vendor_id', 'is', null),
      resolveCoverageLabels(),
    ]);
    if (services.error || tasks.error || numbers === null) {
      logQueryError('readGuestClaimStubs', services.error ?? tasks.error ?? 'readGuestScanNumbers', { eventId });
      return null;
    }
    type ServiceRow = {
      coverage_id: number | string;
      canonical_service: string;
      mode: string;
      vendor_profile_id: string;
      shop_name: string | null;
      event_vendor_id: string | null;
      logo_url: string | null;
      logo_focal_x: number | null;
      logo_focal_y: number | null;
      logo_zoom: number | null;
      stub_line: string | null;
    };
    const rows = (services.data ?? []) as ServiceRow[];
    const logos = await Promise.all(rows.map((s) => logoOf(s.logo_url)));
    const windows = windowsByBooking(blocks, (tasks.data ?? []) as { block_id: string; vendor_id: string }[], venueTz);
    const clock = (iso: string) => checkedInClock(iso, venueTz) ?? '';
    return buildClaimStubs({
      services: rows.map((s, i) => ({
        key: String(s.coverage_id),
        service: labels.leafLabel(s.canonical_service),
        stubLine: s.stub_line,
        tile: labels.tileId(s.canonical_service),
        shop: s.shop_name,
        logo: logos[i] ?? null,
        logoFrame: logos[i] ? readLogoFrame(s) : null,
        mode: s.mode,
        window: s.event_vendor_id ? (windows.get(s.event_vendor_id) ?? null) : null,
      })),
      numbers,
      clock,
    });
  } catch (err) {
    logQueryError('readGuestClaimStubs', err, { eventId });
    return null;
  }
}

/** A stored logo → its display URL; null when there is none, or it cannot be read (the icon then stands in). */
async function logoOf(ref: string | null): Promise<string | null> {
  if (!ref) return null;
  try {
    return await displayUrlForStoredAsset(ref);
  } catch {
    return null;
  }
}

/**
 * The supplier's open window per booking: from the earliest start to the latest end of the guest-visible moments the
 * booking has a task on. A moment with no end gives no window.
 */
function windowsByBooking(
  blocks: ScheduleBlockRow[],
  tasks: { block_id: string; vendor_id: string }[],
  venueTz: string,
): Map<string, StubWindow> {
  const visible = new Map(blocks.map((b) => [b.block_id, b]));
  const spans = new Map<string, { start: ScheduleBlockRow; end: ScheduleBlockRow }>();
  for (const t of tasks) {
    const b = visible.get(t.block_id);
    if (!b?.end_at) continue;
    const span = spans.get(t.vendor_id);
    if (!span) spans.set(t.vendor_id, { start: b, end: b });
    else {
      if (b.start_at < span.start.start_at) span.start = b;
      if (b.end_at > (span.end.end_at ?? '')) span.end = b;
    }
  }
  const out = new Map<string, StubWindow>();
  for (const [booking, { start, end }] of spans) {
    const endMs = plannedInstant(end.end_at!, venueTz);
    if (endMs == null) continue;
    out.set(booking, {
      startMs: plannedInstant(start.start_at, venueTz),
      endMs,
      start: formatWallClock(start.start_at).toLowerCase() || null,
      end: formatWallClock(end.end_at).toLowerCase(),
    });
  }
  return out;
}
