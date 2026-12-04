'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronRight } from 'lucide-react';
import { ChosenRow } from '@/app/_components/form-row';
import { DateRow } from '@/app/_components/form-row-date';
import { ShowSortSheet, ShowSortTopic } from '@/app/_components/show-sort-sheet';
import { SortFace, sortLabel } from '@/components/sort-face';
import { formatCount } from '@/lib/format-number';
import {
  CLIENTS_GROUP,
  CLIENTS_SHOW,
  CLIENTS_SORT,
  CLIENTS_STATUS,
  DEFAULT_CLIENTS_GROUP,
  DEFAULT_CLIENTS_SORT,
  CLIENTS_MONTH_EVENT,
  CLIENTS_SHOWING_EVENT,
  CLIENTS_SHOW_EVENT,
  ALL_SCHEDULES,
  CLIENTS_SCHEDULE_EVENT,
  CLIENTS_SCHEDULING_EVENT,
  schedulesOffered,
  NO_SEAT,
  clientsChoiceApplied,
  clientsChoiceParams,
  type ClientsChoice,
} from '../clients-show-sort';


const ALL = '*';

/**
 * ⇅ THE CLIENTS LIST'S SHOW & SORT (v113; spec §9 #7) — the Guests sheet's frame (`ShowSortSheet`) with the Clients
 * rows: Show · Service ▾ · Status · Client · Handled by, then Group by and Sort.
 *
 *   · SHOW shows a list the page already drew, in place — no request (the pinned row hears `CLIENTS_SHOW_EVENT`).
 *   · SCHEDULE (2026-11-12) is which schedules the month marks — moved here from above the month, on-screen like Show
 *     (the month hears `CLIENTS_SCHEDULE_EVENT`; its chip's pick comes back on `CLIENTS_SCHEDULING_EVENT`).
 *   · Every other row rides the address (`clients-show-sort.ts`): the page narrows and orders the WHOLE roster before
 *     paging, so a pick never hides an event that sits on page 2. The page stays where it is (`scroll: false`).
 *   · HANDLED BY: owners and admins pick All seats · Me · each seat · Not given to a seat; an agent sees the v113 line
 *     "Your clients only" instead of a choice. A team that could not be read says so — never an empty list of seats.
 *
 * 🔒 customers/the-clients-list-is-v113.test.ts
 */
export function ClientsShowSort({
  choice,
  initialShow,
  services,
  clients,
  seats,
  agent,
  hasBranches = false,
  shown,
  keep,
  schedules = [],
  today,
}: {
  /** PH civil today — the From date sheet's ring and its first month. */
  today: string;
  /** The month's Schedule choices (`scheduleScopeOptions`) — the same list its chip opens. Fewer than 3 → no row. */
  schedules?: readonly { key: string; label: string }[];
  choice: ClientsChoice;
  initialShow: string | null;
  /** The shop's services, by id (Service ▾). */
  services: readonly { key: string; label: string }[];
  /** Every event on the roster (Client). */
  clients: readonly { key: string; label: string }[];
  /** The team's seats; null = the team could not be read. */
  seats: readonly { key: string; label: string }[] | null;
  agent: boolean;
  /** The shop has two or more locations — Group by offers Branch (#8013 (f)). */
  hasBranches?: boolean;
  /** How many events the list holds now — "Show N clients". */
  shown: number;
  /** Every other param of the address, kept (`?q=` …). */
  keep: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [show, setShow] = useState<string>(initialShow ?? 'all');
  useEffect(() => {
    const on = (e: Event) => setShow((e as CustomEvent<string | null>).detail ?? 'all');
    window.addEventListener(CLIENTS_SHOWING_EVENT, on);
    return () => window.removeEventListener(CLIENTS_SHOWING_EVENT, on);
  }, []);
  // 📅 Schedule: on-screen, like Show — the month owns the marks; the sheet says (and picks) which schedules it draws.
  const [schedule, setSchedule] = useState<string>(ALL_SCHEDULES);
  useEffect(() => {
    const on = (e: Event) => setSchedule((e as CustomEvent<string>).detail || ALL_SCHEDULES);
    window.addEventListener(CLIENTS_SCHEDULING_EVENT, on);
    return () => window.removeEventListener(CLIENTS_SCHEDULING_EVENT, on);
  }, []);
  const pickSchedule = (k: string) => {
    setSchedule(k);
    window.dispatchEvent(new CustomEvent(CLIENTS_SCHEDULE_EVENT, { detail: k }));
  };
  const offerSchedules = schedulesOffered(schedules);

  const go = (next: ClientsChoice) => {
    const params = new URLSearchParams(keep);
    for (const k of ['svc', 'st', 'client', 'who', 'group', 'sort', 'from', 'page']) params.delete(k);
    for (const [k, v] of clientsChoiceParams(next)) params.set(k, v);
    const qs = params.toString();
    router.push(`/vendor-dashboard/customers${qs ? `?${qs}` : ''}#customers`, { scroll: false });
  };
  const pickShow = (k: string) => {
    setShow(k);
    window.dispatchEvent(new CustomEvent(CLIENTS_SHOW_EVENT, { detail: k === 'all' ? null : k }));
  };
  const applied =
    clientsChoiceApplied(choice, agent) + (show !== 'all' ? 1 : 0) + (offerSchedules && schedule !== ALL_SCHEDULES ? 1 : 0);
  const on = applied > 0;

  return (
    <>
      <button
        type="button"
        aria-label={sortLabel(on)}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink"
        data-thumb-sort=""
        data-tour="customers-sort"
      >
        <SortFace on={on} />
      </button>
      {open ? (
        <ShowSortSheet
          onClose={() => setOpen(false)}
          titleId="clients-filter-sheet-title"
          applied={applied}
          rows="clients-filter"
          rootClassName="fixed inset-0 z-sn-pop"
          panelData={{ 'data-filter-sheet': 'clients' }}
          onClearAll={() => {
            pickShow('all');
            if (offerSchedules) pickSchedule(ALL_SCHEDULES);
            go({ svc: null, st: null, client: null, who: null, group: DEFAULT_CLIENTS_GROUP, sort: DEFAULT_CLIENTS_SORT, from: null });
          }}
          showLabel={`Show ${formatCount(shown)} ${shown === 1 ? 'client' : 'clients'}`}
        >
          <ShowSortTopic name="Who you see" first />
          <ChosenRow data="clients-show" name="Show" line="Which list is on screen" value={show} options={CLIENTS_SHOW} onPick={pickShow} dataAttr="data-clients-show" />
          {/* 📅 FROM DATE (five tabs, 1 Dec): the one date sheet; the list then shows from that day onward (`?from=`). */}
          <DateRow
            name="From date"
            value={choice.from}
            empty="Today"
            today={today}
            onKeep={(day) => {
              go({ ...choice, from: day });
              return { ok: true };
            }}
            sheet={{}}
            data="clients-from"
            pillAttrs={{ 'data-clients-from': choice.from ?? '' }}
          />
          {/* 📅 SEE THE MONTH: the SAME month sheet as the thumb row's calendar button (`clients-month-sheet.tsx`). */}
          <button
            type="button"
            className="sn-press flex min-h-12 w-full items-center gap-2 border-t border-ink/10 text-left"
            onClick={() => {
              setOpen(false);
              window.dispatchEvent(new Event(CLIENTS_MONTH_EVENT));
            }}
            data-clients-see-month=""
          >
            <span className="flex-1 text-sn-15 font-semibold text-ink">See the month</span>
            <ChevronRight aria-hidden className="h-4 w-4 text-ink/60" strokeWidth={2} />
          </button>
          {offerSchedules ? (
            <ChosenRow
              data="clients-schedule"
              name="Schedule"
              line="Which marks the month draws"
              value={schedule}
              options={schedules}
              onPick={pickSchedule}
              dataAttr="data-clients-schedule"
            />
          ) : null}
          {services.length > 1 ? (
            <ChosenRow
              data="clients-service"
              name="Service"
              line="Service shows booked clients only"
              value={choice.svc ?? ALL}
              options={[{ key: ALL, label: 'All services' }, ...services]}
              onPick={(k) => go({ ...choice, svc: k === ALL ? null : k })}
              dataAttr="data-clients-service"
            />
          ) : null}
          <ChosenRow
            data="clients-status"
            name="Status"
            line="Where each event stands"
            value={choice.st ?? ALL}
            options={[{ key: ALL, label: 'Every status' }, ...CLIENTS_STATUS]}
            onPick={(k) => go({ ...choice, st: k === ALL ? null : (k as ClientsChoice['st']) })}
            dataAttr="data-clients-status"
          />
          <ChosenRow
            data="clients-client"
            name="Client"
            line="One event only"
            value={choice.client ?? ALL}
            options={[{ key: ALL, label: 'All events' }, ...clients]}
            onPick={(k) => go({ ...choice, client: k === ALL ? null : k })}
            dataAttr="data-clients-client"
          />
          {agent ? (
            <p className="border-t border-ink/10 py-3 text-[15px]" data-clients-seat="agent">
              <span className="font-semibold text-ink">Your clients only</span>
              <span className="block text-[13px] text-ink/70">You see the clients the shop gave you. The owner sees every seat.</span>
            </p>
          ) : seats === null ? (
            <p role="status" className="border-t border-ink/10 py-3 text-[13px] text-ink/70" data-clients-seat="unread">
              Handled by: your team couldn’t load, so every seat is shown.
            </p>
          ) : seats.length > 0 ? (
            <ChosenRow
              data="clients-seat"
              name="Handled by"
              line="Whose clients"
              value={choice.who ?? ALL}
              options={[{ key: ALL, label: 'All seats' }, { key: 'me', label: 'Me' }, ...seats, { key: NO_SEAT, label: 'Not given to a seat' }]}
              onPick={(k) => go({ ...choice, who: k === ALL ? null : k })}
              dataAttr="data-clients-seat"
            />
          ) : null}
          <ShowSortTopic name="How it is laid out" />
          <ChosenRow
            data="clients-group"
            name="Group by"
            line="The headings of the list"
            value={choice.group}
            options={CLIENTS_GROUP.filter((g) => (g.key !== 'seat' || (!agent && seats !== null && seats.length > 0)) && (g.key !== 'branch' || hasBranches))}
            onPick={(k) => go({ ...choice, group: k as ClientsChoice['group'] })}
            dataAttr="data-clients-group"
          />
          <ChosenRow
            data="clients-sort"
            name="Sort"
            line="The order inside each heading"
            value={choice.sort}
            options={CLIENTS_SORT}
            onPick={(k) => go({ ...choice, sort: k as ClientsChoice['sort'] })}
            dataAttr="data-clients-sort"
          />
        </ShowSortSheet>
      ) : null}
    </>
  );
}
