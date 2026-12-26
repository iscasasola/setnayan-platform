import { PartClosed } from '@/app/dashboard/[eventId]/_components/part-closed';
import { partIsClosed } from '@/lib/part-closed.server';
import { BackButton } from '@/app/_components/back-button';
import { ReadRefusedNotice } from '@/app/dashboard/[eventId]/_components/read-refused-notice';
import { redirect } from 'next/navigation';
import { Video } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { getCurrentUser } from '@/lib/auth';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { canManageWalkthrough } from './actions';
import { WalkthroughManager, type ZoneVM, type TableVM } from './_components/walkthrough-manager';
import { PageMasthead } from '@/app/_components/page-masthead';
import { shownTableRows } from '@/lib/table-auto-name.server';

export const metadata = { title: 'Walkthrough videos · Seating' };

// Reads R2-backed clip refs (presigns previews) — never statically cached.
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ eventId: string }> };

type ZoneRow = {
  zone_id: string;
  label: string;
  sort_order: number;
  video_r2_key: string | null;
  video_mime_type: string | null;
  published_at: string | null;
};

type TableRow = {
  table_id: string;
  table_label: string;
  link_group_label: string | null;
  walkthrough_zone_id: string | null;
};

export default async function WalkthroughPage({ params }: Props) {
  const { eventId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (await partIsClosed(eventId, 'seat_plan')) return <PartClosed part="seat_plan" />;

  // Couple OR a seat_plan='edit' delegate (a no-coordinator couple's DIY helper
  // is exactly this) — wayfinding is never gated on having a coordinator.
  if (!(await canManageWalkthrough(eventId))) redirect(`/dashboard/${eventId}/seating`);

  const supabase = await createClient();
  const [{ data: zonesRaw, error: zonesRawError }, { data: tablesRaw, error: tablesRawError }, shownNames] = await Promise.all([
    supabase
      .from('event_walkthrough_zones')
      .select('zone_id, label, sort_order, video_r2_key, video_mime_type, published_at')
      .eq('event_id', eventId)
      .order('sort_order', { ascending: true }),
    supabase
      .from('event_tables')
      .select('table_id, table_label, link_group_label, walkthrough_zone_id')
      .eq('event_id', eventId)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
    // 🪑 The name each table SHOWS (the ONE reader, `tableDisplayNames` — lib/table-auto-name.ts).
    shownTableRows(supabase, eventId),
  ]);
  if (zonesRawError) {
    logQueryError('SeatingWalkthroughPage.zonesRaw', zonesRawError, { event_id: eventId }, 'graceful_degrade');
  }
  if (tablesRawError) {
    logQueryError('SeatingWalkthroughPage.tablesRaw', tablesRawError, { event_id: eventId }, 'graceful_degrade');
  }

  if (shownNames.error) {
    logQueryError('SeatingWalkthroughPage.shownNames', shownNames.error, { event_id: eventId }, 'graceful_degrade');
  }
  const walkthroughPartlyRefused = Boolean(zonesRawError) || Boolean(tablesRawError) || Boolean(shownNames.error);
  const shownById = new Map((shownNames.data ?? []).map((r) => [r.table_id, r.table_label]));

  const tableRows = (tablesRaw ?? []) as TableRow[];
  const tables: TableVM[] = tableRows.map((t) => ({
    tableId: t.table_id,
    label: (shownById.get(t.table_id) || t.link_group_label?.trim() || t.table_label || 'Table').trim(),
  }));

  const zoneRows = (zonesRaw ?? []) as ZoneRow[];
  // Presign each zone's clip for the in-manager preview (parallel).
  const previewUrls = await Promise.all(
    zoneRows.map((z) => displayUrlForStoredAsset(z.video_r2_key).catch(() => null)),
  );
  const zones: ZoneVM[] = zoneRows.map((z, i) => ({
    zoneId: z.zone_id,
    label: z.label,
    hasVideo: Boolean(z.video_r2_key),
    videoUrl: previewUrls[i] ?? null,
    published: Boolean(z.published_at),
    tableIds: tableRows.filter((t) => t.walkthrough_zone_id === z.zone_id).map((t) => t.table_id),
  }));

  return (
    <section className="mx-auto w-full max-w-3xl space-y-5 px-1 py-2">
      {/* 🗂 R4: back to Guests › Seats — from the map (`lib/page-home.ts`). */}
      <BackButton route="/dashboard/[eventId]/seating/walkthrough" params={{ eventId }} />

      {walkthroughPartlyRefused ? (
        <ReadRefusedNotice partial what="your zones or your tables" />
      ) : null}

      <PageMasthead
        titleNode={
          <span>
            <Video className="h-7 w-7 text-terracotta" strokeWidth={1.75} /> Walkthrough videos
          </span>
        }
      />

      <WalkthroughManager eventId={eventId} zones={zones} tables={tables} />
    </section>
  );
}
