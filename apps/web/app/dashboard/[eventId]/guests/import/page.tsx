import { PartClosed } from '@/app/dashboard/[eventId]/_components/part-closed';
import { toolIsClosed } from '@/lib/part-closed.server';
import Link from 'next/link';
import { Share } from 'lucide-react';
import { SaveFileLink } from '@/app/_components/save-file-link';
import { importGuestsCsv } from './actions';
import { GuestImportForm, GuestImportWaits } from './import-form';
import { resolveRoleSetForEvent } from '@/lib/event-type-profile';
import { eventHasSides } from '@/lib/guest-side-question';
import { guestTemplateFor } from '@/lib/guest-import-file';
import { guestImportGate } from '@/lib/guest-import-gate.server';
import { createClient } from '@/lib/supabase/server';
import { actionButtonClass } from '@/components/action-button-class';
import { routes } from '@/lib/routes';

export const metadata = { title: 'Import guests' };

type Props = {
  params: Promise<{ eventId: string }>;
};

export default async function ImportGuestsPage({ params }: Props) {
  const { eventId } = await params;
  if (await toolIsClosed(eventId, 'guest_list')) return <PartClosed part="guest_list" />;

  const supabase = await createClient();
  // One batched read: the gate, the event's type, and whether there is a list to download yet.
  const [notYet, roleSet, listRead] = await Promise.all([
    // 📥 Before December 19 a normal account's import waits — the door says so in place of the upload (the action refuses too).
    guestImportGate(eventId),
    resolveRoleSetForEvent(eventId),
    supabase.from('guests').select('guest_id', { count: 'exact', head: true }).eq('event_id', eventId).is('deleted_at', null),
  ]);
  const action = importGuestsCsv.bind(null, eventId);
  // A wedding gets the blank file with the Side column; every other type the general one.
  const template = guestTemplateFor(eventHasSides(roleSet));
  /* 📥 ONE TEMPLATE: THE HOST'S OWN LIST (owner 14 Dec 2026, "so it should be upload and download excel. so that is
     their template"). The blank file is offered only to an event with nobody on it yet; a list that could not be
     counted is still offered as the host's own (the download says so itself if it cannot read it — never an empty file). */
  const noGuestsYet = !listRead.error && (listRead.count ?? 0) === 0;
  const ownList = routes.dashboard.guests.export(eventId);

  return (
    <div className="mx-auto w-full max-w-2xl tab:max-w-3xl space-y-6">
      <header className="space-y-1">
        <Link
          href={`/dashboard/${eventId}/guests`}
          className="font-mono text-xs uppercase tracking-[0.2em] text-ink/50 hover:text-terracotta-700"
        >
          ‹ Back to guest list
        </Link>
        <h1 data-page-name="" className="text-3xl font-semibold tracking-tight sm:text-4xl">Import guests from a file</h1>
        {notYet ? null : (
          <p className="text-sm text-ink/60">
            Download your list, edit it in Excel, and upload it again. You&rsquo;ll see every change before anything is saved.
          </p>
        )}
      </header>

      {/* A2-P5: import either works (the steps) or is closed (the notice alone) — never steps that lead nowhere. */}
      {notYet ? (
        <GuestImportWaits message={notYet} />
      ) : (
        <>
      <section className="sn-frame space-y-4 p-4" data-import-steps="">
        <div>
          <h2 className="text-base font-semibold text-ink">1 · Download your list</h2>
          <p className="mt-1 text-sm text-ink/70">
            {noGuestsYet
              ? 'Your list is empty, so start from the blank file — one person per row.'
              : 'Everyone on your list, with their table, in a file Excel opens.'}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {/* 📥 Saved, never shown in place — the app's web view renders a file with no way back (owner 2026-10-27). */}
            {noGuestsYet ? (
              <>
                <SaveFileLink href={template.xlsx} filename={template.xlsx.split('/').pop() ?? 'setnayan-guest-list.xlsx'} className={actionButtonClass('brand', { main: true })}>
                  <Share aria-hidden className="h-4 w-4" strokeWidth={1.75} />
                  <span className="lbl">Download the blank file</span>
                </SaveFileLink>
                <a
                  href={template.googleSheets}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-medium text-terracotta-700 hover:underline"
                >
                  Open in Google Sheets
                </a>
                <SaveFileLink
                  href={template.csv}
                  filename={template.csv.split('/').pop() ?? 'setnayan-guest-list.csv'}
                  className="text-sm font-medium text-terracotta-700 hover:underline"
                >
                  CSV
                </SaveFileLink>
              </>
            ) : (
              <SaveFileLink href={ownList} filename="Guest-list.xlsx" className={actionButtonClass('brand', { main: true })}>
                <Share aria-hidden className="h-4 w-4" strokeWidth={1.75} />
                <span className="lbl">Download your list</span>
              </SaveFileLink>
            )}
          </div>
        </div>
        <div>
          <h2 className="text-base font-semibold text-ink">2 · Edit it in Excel — names, contacts, and tables</h2>
          <p className="mt-1 text-sm text-ink/70">
            Pick a table from the Table column&rsquo;s list to seat someone. Clear it to take them off.
          </p>
        </div>
      </section>

        <GuestImportForm action={action} />
        </>
      )}
    </div>
  );
}
