'use client';

/**
 * 📌 THE SUPPLIER'S EVENT HUB — its pinned row (supplier dashboard v13, owner "Approved." 2026-10-29; prototype
 * `renderEventHub`: "pinned row: ‹ Exit · 'Event Hub · <event> ▾' LEFT · 💬 (this event's chat) + ⓘ RIGHT · count row
 * Now · Next · Arrived"). The ▾ is the Event Hub's three views as ONE dropdown — On the day · Scanner · Announce — each
 * its own address (`?view=`), so Back works. From 701 the row moves up into the shell's pinned row (the Hub's slot,
 * `[data-pin-lead-hub]`, the same one the Hub ▾ uses); below 701 it leads the page.
 *
 * Draws only: every word and count is handed in by the page, which read them.
 */
import { createPortal } from 'react-dom';
import { tilesAsItRuns } from '@/lib/day-program-tiles';
import { useDayProgram } from './day-program';
import { useRouter } from 'next/navigation';
import { ChevronLeft, MessageSquare } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { Explain } from '@/app/_components/explain';
import { usePinLeadSlot } from '../../../_components/hub-event-menu';
import { EVENT_HUB_VIEWS, EVENT_HUB_VIEW_LABEL, eventHubViewHref, type EventHubView } from '@/lib/event-hub-views';
import setTwo from '@/app/vendor-dashboard/_components/set-two/set-two.module.css';

export function EventHubBar({
  eventId,
  name,
  dayWords,
  view,
  exitHref,
  chatHref,
  about,
}: {
  eventId: string;
  name: string;
  dayWords: string | null;
  view: EventHubView;
  /** Back to the Hub, on this event. */
  exitHref: string;
  /** This event's chat with the hosts, or null when there is no thread. */
  chatHref: string | null;
  /** The ⓘ — the event's details in a sentence (venue · headcount). */
  about: string;
}) {
  const router = useRouter();
  const slot = usePinLeadSlot();
  const face = `Hub · ${name}${dayWords ? ` · ${dayWords}` : ''}`;
  const row = (
    <span className="flex min-w-0 items-center gap-1.5" data-event-hub-bar="">
      <ActionButton tone="neutral" iconOnly icon={ChevronLeft} label="Exit the Hub" href={exitHref} className="flex-none" />
      <span className="min-w-0">
        <PickMenu
          label="The Hub — show"
          value={view}
          buttonText={face}
          options={EVENT_HUB_VIEWS.map((v) => ({ key: v, label: EVENT_HUB_VIEW_LABEL[v] }))}
          compact
          dataAttr="data-event-hub-view"
          onPick={(k) => {
            if (k !== view) router.push(eventHubViewHref(eventId, k as EventHubView), { scroll: false });
          }}
        />
      </span>
      <span className="ml-auto flex flex-none items-center gap-1">
        {chatHref ? (
          <ActionButton tone="info" iconOnly icon={MessageSquare} label="This event’s chat" href={chatHref} />
        ) : null}
        <Explain title={name}>{about}</Explain>
      </span>
    </span>
  );
  return slot ? createPortal(row, slot) : <div className="pb-2">{row}</div>;
}

/**
 * NOW · NEXT · COMING — the count row under the pinned row (prototype `tiles`). Now and Next are the run of show's own
 * (`deriveRunOfShow`, read by the page); Coming is the RSVP headcount — the arrival count is not something a supplier
 * can read yet, so the row says what it does know.
 *
 * 🧾 The November look (supplier pages set two, page 8, 21 Nov 2026): the shared count tiles (`setTwo.tiles`) — a tile
 * that opens the schedule is the tile itself, pressable. When the couple's program could not be read the page hands in
 * the Coming tile alone (the note says the rest), drawn full width.
 */
export function EventHubCounts({ tiles: given }: { tiles: readonly { key: string; value: string; word: string; href?: string; hot?: boolean }[] }) {
  // What runs now and next is the program's own answer at this moment, never the one the page was opened with.
  const tiles = tilesAsItRuns(given, useDayProgram());
  return (
    <div className={`${setTwo.tiles} ${tiles.length === 1 ? setTwo.tilesOne : ''}`} data-event-hub-counts="">
      {tiles.map((t) => {
        const cls = `${setTwo.tile} ${t.hot ? setTwo.tileHot : ''}`;
        const inner = (
          <>
            <b>{t.value}</b>
            <span>{t.word}</span>
          </>
        );
        return t.href ? (
          <a key={t.key} href={t.href} className={`sn-press ${cls}`} data-event-hub-count={t.key}>
            {inner}
          </a>
        ) : (
          <div key={t.key} className={cls} data-event-hub-count={t.key}>
            {inner}
          </div>
        );
      })}
    </div>
  );
}
