import type { ComponentProps } from 'react';
import { Lock, ScanLine } from 'lucide-react';
import { AnnounceButton } from '@/app/dashboard/[eventId]/schedule/_components/announce-button';
import { CheckinDeskRows, checkinDeskHref } from '../../../../_components/events-you-run-rows';
import { partsWords, type DeskPart } from '@/lib/checkin-desk';
import { HubDoorRow, HubEyebrow } from '../../../_components/hub-screen';
import type { EventYouRun } from '@/lib/events-you-run';
import type { CoordinatorBroadcastItem } from '@/lib/coordinator-broadcasts';
import { eventHubViewHref } from '@/lib/event-hub-views';
import { widgetOwnHref } from '@/lib/supplier-store';
import type { EventScanService } from '@/lib/supplier-scan.server';
import type { ScanAnswer, ScanNumberRow } from '@/lib/supplier-scan';
import { SupplierClaimScanner } from './supplier-scan/supplier-scanner';

/**
 * 🧭 THE EVENT HUB'S OTHER TWO VIEWS (supplier dashboard v13, owner "Approved." 2026-10-29; prototype `hubScanner` ·
 * `hubAnnounce`) — each a door into a SHIPPED tool, never a second copy of it:
 *   · SCANNER — "Find a guest's seat" (the coordinator's `SeatScanner`, on The Day at `#seat-finder`, under its own
 *     gates) and the hosts' Check-in desk for an event this person runs — and, first, 🎟 THE CLAIM SCANNER for each of
 *     this shop's services booked here whose scanner is ON (set once per service under Shop › Services,
 *     `supplier_scan_settings`; prototype `supplier_scan_2026-10-03_fable.html`). A service with no scanner says so;
 *     a list that could not be read says THAT, never "no scanner".
 *   · ANNOUNCE — the couple's shipped composer (`AnnounceButton` → `sendCoordinatorBroadcast`, its own policies), for
 *     the coordinator the hosts let announce; everybody else is told who announces.
 */
export function EventHubScanner({
  eventId,
  run,
  floorIsYours,
  scan = [],
  scanAnswer = null,
  scanNumbers = null,
  scanLab = null,
  deskDoorParts = [],
  viewer = null,
  maySetUp = true,
  closedLine = null,
}: {
  /** This person doesn't work this day: who scans, said once in place of the scanner. Null = they do. */
  closedLine?: string | null;
  /** May this person turn a scanner on (the shop's own page)? If not, they read who does. */
  maySetUp?: boolean;
  /** The dev lab's camera frames (its frames only). */
  scanLab?: ComponentProps<typeof SupplierClaimScanner>['lab'];
  /** The signed-in account — the claim scanner keeps this account's no-signal scans on the phone (the dev lab: none). */
  viewer?: string | null;
  /** 🛂 The parts the hosts gave this person as the supplier at the Check-in desk's door (owner 16 Nov) — or none. */
  deskDoorParts?: readonly DeskPart[];
  /** The dev lab's "Your numbers" (its frames only). */
  scanNumbers?: ScanNumberRow[] | null;
  eventId: string;
  run: EventYouRun | null;
  floorIsYours: boolean;
  /** 🎟 This person's services booked here with the scanner ON, each with its count — or 'unreadable'. */
  scan?: EventScanService[] | 'unreadable';
  /** The dev lab's result line (its frames only). */
  scanAnswer?: ScanAnswer | null;
}) {
  const claims = closedLine === null && scan !== 'unreadable' && scan.length > 0;
  // The coordinator's desk row already opens the desk; the door supplier's row shows only when they have no such row.
  const door = run == null && deskDoorParts.length > 0;
  const any = floorIsYours || run != null || claims || door;
  return (
    <div data-event-hub-scanner="">
      <HubEyebrow about="A guest's invitation QR, scanned at the door or on the floor. Each scan asks Setnayan for one answer — never the guest list.">
        Scanner
      </HubEyebrow>
      {claims ? <SupplierClaimScanner eventId={eventId} services={scan} viewer={viewer} initialAnswer={scanAnswer} labNumbers={scanNumbers} lab={scanLab} /> : null}
      {closedLine ? (
        <p className="flex items-start gap-3 py-3 text-sm text-[color:var(--m-slate-2)]" data-event-hub-scanner-closed="">
          <Lock aria-hidden className="mt-0.5 h-5 w-5 flex-none" strokeWidth={1.8} />
          <span>{closedLine}</span>
        </p>
      ) : scan === 'unreadable' ? (
        <p role="alert" className="py-3 text-sm text-[color:var(--m-slate-2)]" data-event-hub-scan-unread="">
          <strong className="text-ink">We couldn&rsquo;t load your scanner just now.</strong> Reload to try again.
        </p>
      ) : null}
      {floorIsYours ? (
        <HubDoorRow href={`${eventHubViewHref(eventId, 'day')}#seat-finder`} label="Find a guest’s seat" line="Scan their pass — their table shows" data="seat-finder" />
      ) : null}
      {run ? <CheckinDeskRows events={[run]} /> : null}
      {door ? (
        <HubDoorRow href={checkinDeskHref(eventId)} label="Check-in desk" line={`The hosts gave you ${partsWords(deskDoorParts)}`} data="checkin-door" />
      ) : null}
      {any || closedLine || scan === 'unreadable' ? null : (
        <>
          <div className="flex items-start gap-3 py-3" data-event-hub-no-scanner="">
            <ScanLine aria-hidden className="mt-0.5 h-5 w-5 flex-none text-[color:var(--m-slate-2)]" strokeWidth={1.8} />
            <p className="text-sm text-[color:var(--m-slate-2)]">
              No scanner on your service for this event. A scanner is set once per service.
            </p>
          </div>
          {/* 🍩 The way to fix it, not just its name (day-of stubs walk, 13 Dec 2026): the one Scanner door every other
              place uses (`widgetOwnHref('scanner')`, held by the-scanner-door-opens-the-scanner.test.ts). */}
          {maySetUp ? (
            <HubDoorRow href={widgetOwnHref('scanner')} label="Turn on your scanner" line="Shop › Scanner · pick Once for one per guest" data="scanner-setup" />
          ) : (
            <p className="pb-3 text-sm text-ink" data-scanner-setup-who="">
              The shop&rsquo;s owner or a Shop Manager can turn one on.
            </p>
          )}
        </>
      )}
    </div>
  );
}

export function EventHubAnnounce({
  eventId,
  run,
  enabled,
  recent,
}: {
  eventId: string;
  run: EventYouRun | null;
  /** The broadcast feature's own switch (`isCoordinatorP3Enabled`). */
  enabled: boolean;
  /** The latest announcements, or 'unreadable' / null. */
  recent: CoordinatorBroadcastItem[] | 'unreadable' | null;
}) {
  const may = enabled && run?.canAnnounce === true;
  const closedLine = enabled
    ? 'The hosts and their coordinator announce. Ask them in this event’s chat.'
    : 'Announcements are not switched on yet.';
  return (
    <div data-event-hub-announce={may ? 'open' : 'closed'}>
      <HubEyebrow about="One message to every guest who opened their invitation — it sits at the top of their guests’ page. The hosts and the coordinator they let announce can send.">
        Announce
      </HubEyebrow>
      {may ? (
        <div className="space-y-2 py-2">
          <p className="text-sm text-[color:var(--m-slate-2)]">Goes to every guest and the hosts, on their guests’ page.</p>
          <AnnounceButton eventId={eventId} isEventDay recent={recent === 'unreadable' ? null : recent} />
        </div>
      ) : (
        <p className="py-3 text-sm text-[color:var(--m-slate-2)]">{closedLine}</p>
      )}
    </div>
  );
}
