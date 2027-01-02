'use client';

import { ActionButton } from '@/components/action-button';
import { useEffect, useRef, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import type { EventTableRow } from '@/lib/seating';
import { DayOfModeBanner } from './banner';
import { WhatsHappeningCard } from './whats-happening-card';
import { YourTableCard } from './your-table-card';
import { LivePhotoWallCard } from './live-photo-wall-card';
import { LiveScheduleCard } from './live-schedule-card';
import { CoordinatorBroadcastCard } from './coordinator-broadcast-card';
import type { BroadcastCardData } from '@/lib/coordinator-broadcasts';
import { GetHelpCard } from './get-help-card';
import { SupplierUpdatesCard, type SupplierUpdateCardLine } from './supplier-updates-card';
import { GuestMessagesCard } from './guest-messages-card';
import type { DayRequestRow } from '@/lib/day-requests';
import type { SameDayVendor } from '@/lib/same-day-vendors';
import { RunOfShowHeader, type RunOfShowDraw } from '@/app/_components/run-of-show-header';
import { deriveRunOfShow, partOn, type RunOfShowBlock } from '@/lib/run-of-show';
import { DoorWhenOpen } from '../closed-controls';

type Block = {
  block_id: string;
  label: string;
  start_at: string;
  end_at: string | null;
  location: string | null;
  /** ⏰ A Time-TBA chapter (migration 20271300482585): listed as "Time TBA", never now, never ranked by time. */
  time_tba?: boolean | null;
};

type Props = {
  eventId: string;
  blocks: Block[];
  /**
   * ▶ THE DAY AS THE SCHEDULE RUNS IT (1 Jan 2027: Home named the part on by the clock while Schedule named the part
   * that was started). The parts with a clock, as `/schedule` hands them to the same header; null while The Day is not
   * open. Once a part is started, the banner, Happening now and Up next say what Schedule says; before that, the clock.
   */
  run?: RunOfShowBlock[] | null;
  headTable: EventTableRow | null;
  nearbyTables: EventTableRow[];
  /** The table read was refused — the Head table card says so instead of hiding. */
  tablesFailed?: boolean;
  /** 🛑 The schedule read was refused — the banner, Happening now and Up next say so, never "everything looks wrapped". */
  blocksFailed?: boolean;
  sameDayVendors?: SameDayVendor[];
  /** LIVE_WALL ownership — resolved server-side (eventSkuActive), same predicate
   *  /wall/[eventId] gates on. When false the card hides. Defaults false so a
   *  caller that forgets it shows nothing rather than a dead advertisement. */
  liveWallActive?: boolean;
  /** Coordinator P3 — resolved server-side when the Data Privacy board control
   *  'coordinator_day_of_broadcast' is active (it is, in prod). Absent = the card
   *  renders its pre-P3 stub. The env var once named here gates nothing. */
  broadcast?: BroadcastCardData;
  /**
   * 📷 Papic on the day (owner 22 Oct 2026, "Fix both") — Home › Your services' own Papic row
   * (`DayPapicRow`), drawn by the page because it is a server row. Beside the Live photo wall card,
   * near the top. Null in the iPhone app, exactly as Your services draws no Papic row there.
   */
  papic?: ReactNode;
  /**
   * 📣 "From your suppliers" (cut 6, 2026-11-14) — what booked suppliers posted with Post an update. `undefined` = the
   * day-of requests control is dark (no card); `null` = the read was refused (the card says so); `[]` = none yet.
   */
  supplierUpdates?: SupplierUpdateCardLine[] | null;
  /**
   * 💬 "Messages from guests" (owner, 9 Dec 2026: "Hosts get the list") — the guest lane, with Seen · Done.
   * `undefined` = the day-of requests control is dark (no card); `null` = the read was refused (the card says so).
   */
  guestMessages?: DayRequestRow[] | null;
};

export function DayOfModeGrid({ run = null, ...rest }: Props) {
  if (!run || run.length === 0) return <DayGrid {...rest} started={null} />;
  // The header's own read, its live channel and its words: one reader for Schedule and Home.
  return (
    <RunOfShowHeader
      eventId={rest.eventId}
      initial={run}
      draw={(d) => (
        <>
          <RestOfThePageFollows drawn={partOn(deriveRunOfShow(run))} live={partOn(d)} />
          <DayGrid {...rest} started={d.empty || d.notStarted ? null : d} />
        </>
      )}
    />
  );
}

/**
 * 🔁 The "on now" figure at the top of Home is drawn by the server. When a part is started on another phone this page's
 * live read hears it, and the page is asked for once more, so the figure and the cards never name two parts. Once per part.
 */
function RestOfThePageFollows({ drawn, live }: { drawn: string; live: string }) {
  const router = useRouter();
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (live === drawn || asked.current === live) return;
    asked.current = live;
    // one-render: keep (realtime) — a part started on another phone, heard by the header's live read; nothing was saved here.
    router.refresh();
  }, [drawn, live, router]);
  return null;
}

function DayGrid({
  eventId,
  blocks,
  started,
  headTable,
  nearbyTables,
  tablesFailed = false,
  blocksFailed = false,
  sameDayVendors = [],
  liveWallActive = false,
  broadcast,
  papic = null,
  supplierUpdates,
  guestMessages,
}: Omit<Props, 'run'> & { started: RunOfShowDraw | null }) {
  return (
    // 📐 DESIGN TEMPLATE (14 Nov 2026, rules 2 · 3 · 12): no frame around the day and no card per part — one column
    // (it never fans into 2–3 columns on a computer), each part divided by one hairline; Happening now is the one warm
    // surface at the top. The close-out door is the shared pill, not a dashed box.
    <section aria-label="Day-of event mode" className="space-y-4">
      <DayOfModeBanner eventId={eventId} blocks={blocks} failed={blocksFailed} started={started} />

      {/* ─── THE WRAP-UP DOOR, MOVED UP (2026-08-21) ────────────────────────
          It used to be the LAST element in this section, under seven cards —
          well below the fold on a phone and easy to miss on a laptop. It is
          the only door in the entire app to "close out the day", and the owner
          went looking for a way to say his event was over and did not find one:
          *"why can i still plan and build and create guest list as if it hasn't
          ended"*.

          🔑 STILL ONE DOOR, JUST A VISIBLE ONE. A second copy at the bottom
          would be two entrances to one switch inside one block — clutter, and
          the kind of duplication that drifts.

          ⚠ It matters LESS than it did, and deliberately so: the phase now
          flips to After on its own at 06:00 the morning after. This is the
          "we finished early" switch, not the only way out. */}
      <DoorWhenOpen area={null}>
        <ActionButton
          tone="brand"
          href={`/dashboard/${eventId}/clearance`}
          icon={ArrowRight}
          label="When the day winds down, close it out"
          className="w-full"
        />
      </DoorWhenOpen>

      <div className="flex flex-col divide-y divide-ink/10 [&>*]:py-4 [&>*:first-child]:pt-0">
        <WhatsHappeningCard blocks={blocks} failed={blocksFailed} started={started} />
        {guestMessages !== undefined ? <GuestMessagesCard eventId={eventId} rows={guestMessages} /> : null}
        {supplierUpdates !== undefined ? <SupplierUpdatesCard lines={supplierUpdates} /> : null}
        <YourTableCard
          eventId={eventId}
          headTable={headTable}
          nearbyTables={nearbyTables}
          tablesFailed={tablesFailed}
        />
        {papic ? <div data-day-papic-slot="">{papic}</div> : null}
        {liveWallActive ? <LivePhotoWallCard eventId={eventId} /> : null}
        <LiveScheduleCard eventId={eventId} blocks={blocks} failed={blocksFailed} started={started} />
        <CoordinatorBroadcastCard eventId={eventId} broadcast={broadcast} />
        <GetHelpCard sameDayVendors={sameDayVendors} />
      </div>

    </section>
  );
}
