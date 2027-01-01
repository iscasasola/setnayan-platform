import Link from 'next/link';
import { ChevronRight, RotateCw, Users } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { CREW_NO_DAY_AHEAD, CREW_NO_DAY_YET, SHOP_NO_DAY_AHEAD } from '@/lib/crew-days';
import type { GivenClientsToday } from '@/lib/given-clients-today.server';
import { nextHref, RowIcon } from './supplier-today-first-screen';

/**
 * 📋 Today for somebody who works their own clients: what waits on them, each row a door to the page it is answered on.
 * The owner's list (bills, reviews, the shop's health) is not here. A read that fell short says so, never "nothing waits".
 */
export function GivenClientsTodayList({ today, crew = false, reads = false }: { today: GivenClientsToday; /** Event Crew: the days they were given, never a client. */ crew?: boolean; /** A Helper: the shop's event days, to read. */ reads?: boolean }) {
  const { rows, clients, complete } = today;
  return (
    <section aria-label={reads ? 'Your shop’s event days' : crew ? 'Your event days' : 'What waits with your clients'} data-given-today={complete ? rows.length : 'short'} className="space-y-3">
      {rows.length > 0 ? (
        <ul className="divide-y divide-[color:var(--m-line)]">
          {rows.map((r) => (
            <li key={r.key}>
              <Link href={nextHref(r.target)} data-given-row={r.key} className="flex min-h-14 items-center gap-3 py-3">
                <RowIcon name={r.icon} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sn-base font-medium text-ink">{r.label}</span>
                  <span className={`block text-sn-sm ${r.waits ? 'text-[color:var(--sn-warning-deep)]' : 'text-[color:var(--m-slate-2)]'}`}>{r.line}</span>
                </span>
                <ChevronRight aria-hidden className="h-4 w-4 flex-none text-[color:var(--m-slate-2)]" strokeWidth={1.9} />
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {!complete ? (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 py-3">
          <p className="text-sn-base text-ink">{reads ? 'Couldn’t load all your shop’s event days.' : crew ? 'Couldn’t load all your event days.' : 'Couldn’t load everything that waits with your clients.'}</p>
          <ActionButton tone="brand" icon={<RotateCw aria-hidden className="h-4 w-4" strokeWidth={1.9} />} label="Try again" href="/vendor-dashboard" />
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 py-3" data-given-today-empty="">
          <p className="text-sn-base text-ink">
            {reads ? SHOP_NO_DAY_AHEAD : crew ? (clients > 0 ? CREW_NO_DAY_AHEAD : CREW_NO_DAY_YET) : clients > 0 ? 'Nothing waits with your clients right now.' : 'No client is with you yet. The shop’s owner or a Shop Manager gives you clients.'}
          </p>
          {clients > 0 && !crew && !reads ? (
            <ActionButton tone="brand" icon={<Users aria-hidden className="h-4 w-4" strokeWidth={1.9} />} label="Open Clients" href="/vendor-dashboard/customers" />
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
