import { PartClosed } from '@/app/dashboard/[eventId]/_components/part-closed';
import { InvitationsAreSentBy } from '@/app/dashboard/[eventId]/_components/invitations-are-sent-by';
import { maySendInvitations } from '@/lib/host-gate';
import { partIsClosed } from '@/lib/part-closed.server';
import { getCurrentUser } from '@/lib/auth';
import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { Users } from 'lucide-react';
import { EmptyState } from '@/app/_components/states/empty-state';
import { actionButtonClass } from '@/components/action-button-class';
import { routes } from '@/lib/routes';
import { ReadRefusedNotice } from '@/app/dashboard/[eventId]/_components/read-refused-notice';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { readGuestCodes } from '@/lib/guest-codes.server';
import { fetchGuestsByEventMeasured, guestRoleLabel, printedCardName } from '@/lib/guests';
import { loadRoleNames } from '@/lib/role-names.server';
import { renderInvitationQrSvg } from '@/lib/qr';
import { QR_LOOK_COLUMNS, resolveEventQrLook } from '@/lib/qr-look.server';
import { resolveEventOwnerSlug } from '@/lib/public-event-url';
import { nameStyleOfPrintDetails } from '@/lib/name-style';

export const metadata = { title: 'Print sheet' };
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ eventId: string }> };

export default async function PrintSheetPage({ params }: Props) {
  const { eventId } = await params;
  if (await partIsClosed(eventId, 'invitations')) return <PartClosed part="invitations" />;

  const supabase = await createClient();
  // The couple's own words for roles (owner 2026-09-30) — printed on each card.
  const roleNames = await loadRoleNames(supabase, eventId, 'PrintSheetPage.roleNames');
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!(await maySendInvitations(eventId))) return <InvitationsAreSentBy />;

  const { data: event, error: eventReadError } = await supabase
    .from('events')
    // The CANONICAL monogram list + the QR look's two columns (lib/qr-look.server.ts).
    // + `print_details` for the event's Name style (owner 2026-09-30).
    .select(`event_id, display_name, event_date, slug, print_details, ${QR_LOOK_COLUMNS}`)
    .eq('event_id', eventId)
    .maybeSingle();
  // I-07 (final check): a refused read is a failure (the error page says so), not a 404.
  if (eventReadError) throw new Error("Couldn't read this event just now.");
  if (!event) notFound();

  const slug = event.slug ?? eventId;
  const nameStyle = nameStyleOfPrintDetails((event as { print_details?: unknown }).print_details);
  const [guestsRead, codes] = await Promise.all([fetchGuestsByEventMeasured(supabase, eventId), readGuestCodes(supabase, eventId)]);
  // 🔌 A refused guest read is never a page of nobody (reads-are-honest, 2026-11-02 audit #14).
  if (!guestsRead.measured || !codes) {
    return (
      <section className="mx-auto w-full max-w-3xl px-4 py-6">
        <ReadRefusedNotice what="your guest list" />
      </section>
    );
  }
  const guests = guestsRead.rows.map((g) => ({ ...g, qr_token: codes.get(g.guest_id) ?? '' })).filter((g) => g.qr_token);
  // I-07 (final check): zero guests is said, not an empty dashed sheet.
  if (guests.length === 0) {
    return (
      <section className="mx-auto w-full max-w-3xl px-4 py-6">
        <EmptyState
          readPermitted
          Icon={Users}
          title="No guests to print yet."
          blurb="Add guests first — each one gets their own card with a QR here."
          action={
            <Link href={routes.dashboard.guests.index(eventId)} className={actionButtonClass('neutral')}>
              Open your guest list
            </Link>
          }
        />
      </section>
    );
  }
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ?? 'https://setnayan-platform-web.vercel.app';
  const admin = createAdminClient();
  // Every printed code wears the event's look — the Setnayan mark, or the
  // couple's own logo · shape · pattern · ink on Event Pro (lib/qr-look.ts).
  const look = await resolveEventQrLook(admin, event.event_id, event);
  // Canonical URL form for the printed QRs — nested /u/ under the cutover flag,
  // bare root otherwise (resolve self-noops OFF, so no query pre-cutover).
  const ownerSlug = await resolveEventOwnerSlug(admin, event.event_id);

  const qrCards = await Promise.all(
    guests.map(async (g) => ({
      guest: g,
      svg: await renderInvitationQrSvg({ appUrl, slug, qrToken: g.qr_token, look, ownerSlug }),
    })),
  );

  return (
    <>
      <style>{PRINT_STYLES}</style>

      <div className="print-toolbar screen-only">
        <p className="text-sm text-ink/70">
          Press <kbd className="rounded bg-ink/10 px-1.5 py-0.5 font-mono text-[11px]">⌘P</kbd>{' '}
          (Mac) or{' '}
          <kbd className="rounded bg-ink/10 px-1.5 py-0.5 font-mono text-[11px]">Ctrl+P</kbd>{' '}
          (Windows) to print. Set scale to 100% and margins to None for best results.
        </p>
      </div>

      <div className="print-sheet">
        {qrCards.map(({ guest, svg }) => (
          <article key={guest.guest_id} className="print-card">
            <div className="print-qr" dangerouslySetInnerHTML={{ __html: svg }} />
            <div className="print-meta">
              {/* ⚖ THE FORMAL NAME, because this is a PRINTED CARD — the rule
                  the compact/formal split exists for. Measured on a real event:
                  73 of 77 guests carry a title or suffix, and principal
                  sponsors are exactly who is handed one of these. ⚠ NOT the
                  dashboard table on `../invitation/page.tsx` — that is a
                  management row, where the compact name is correct and a title
                  would be noise. */}
              <p className="print-name">{printedCardName(guest, nameStyle)}</p>
              <p className="print-role">{guestRoleLabel(guest.role, roleNames)}</p>
              <p className="print-footer">{event.display_name}</p>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

const PRINT_STYLES = `
  @page { size: A4 portrait; margin: 8mm; }

  .print-toolbar { padding: 12px 16px; background: #FAF7F2; border: 1px solid rgba(26, 26, 26, 0.12); border-radius: 8px; margin-bottom: 16px; }

  .print-sheet {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6mm;
    padding: 6mm;
    max-width: 210mm;
    margin: 0 auto;
    background: #ffffff;
    border: 1px dashed rgba(26, 26, 26, 0.15);
  }
  .print-card {
    border: 1px dashed rgba(26, 26, 26, 0.25);
    border-radius: 4mm;
    padding: 4mm;
    text-align: center;
    page-break-inside: avoid;
    break-inside: avoid;
    color: #1A1A1A;
    background: #ffffff;
  }
  .print-qr { display: inline-block; width: 38mm; height: 38mm; }
  .print-qr svg { width: 100% !important; height: 100% !important; }
  .print-meta { margin-top: 2mm; }
  .print-name { font-size: 11pt; font-weight: 600; margin: 0; }
  .print-role { font-size: 8pt; color: rgba(26, 26, 26, 0.6); margin: 1mm 0 0 0; }
  .print-footer {
    font-size: 7pt; color: rgba(26, 26, 26, 0.4); margin: 2mm 0 0 0;
    font-family: ui-monospace, "SF Mono", Menlo, monospace; letter-spacing: 0.05em; text-transform: uppercase;
  }

  @media print {
    body { background: #ffffff !important; }
    .screen-only { display: none !important; }
    .print-sheet { padding: 0; border: none; max-width: none; }
    /* Hide dashboard chrome on print so the sheet is the only thing on the page. */
    header, nav { display: none !important; }
    main { padding: 0 !important; }
  }
`;
