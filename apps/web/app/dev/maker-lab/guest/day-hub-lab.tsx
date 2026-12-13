import { Suspense } from 'react';
import { ArrivalActionRow } from '@/app/[slug]/_components/arrival-action';
import { DayDetailsHeading } from '@/app/[slug]/_components/day-details-heading';
import { GuestChecklist } from '@/app/[slug]/_components/guest-checklist';
import { SiteMenuBar } from '@/app/[slug]/_components/site-menu-bar';
import { resolveSiteNav } from '@/app/[slug]/_lib/site-nav';
import { resolveArrivalAction } from '@/lib/arrival-action';
import type { ChecklistItem } from '@/lib/guest-checklist';

/**
 * 🧪 THE DAY'S EVENT HUB, FRAME BY FRAME (DEV-ONLY — `/dev/maker-lab/guest?dayhub=live|details|eve`; production 404s
 * the lab). The approved drawing `qr_ticket_and_event_day_2026-12-07_fable.html` C1–C3, drawn with the REAL pieces
 * (`ArrivalActionRow` and its ticket strip, `DayDetailsHeading`, `GuestChecklist`, the day's `SiteMenuBar` from
 * `resolveSiteNav`) on the lab's house ground, so each can be photographed beside the drawing with no database.
 *
 *   ?dayhub=live      C2 · Live on the day: the ticket strip over "Show my QR" (`&unread=1` the failed seat read,
 *                     `&solo=1` no plus-one, `&table=0` no table yet)
 *   ?dayhub=details   C3 · the day's Details page opens on its title
 *   ?dayhub=eve       C1 · the day before: the checklist, then "Tomorrow, here" (`&ticket=0` a guest with no ticket)
 */
const LAB_ITEMS: ChecklistItem[] = [
  { key: 'wear', title: 'What to wear', sub: 'Filipiniana or barong · Sage and cream' },
  { key: 'arrive', title: 'Arrive by 2:30 PM', sub: 'Fiesta Pavilion, Manila Hotel', link: { label: 'Open in Maps', href: 'https://maps.google.com/?q=Manila+Hotel' } },
  { key: 'table', title: 'Your table', sub: 'Table 7' },
  { key: 'pass', title: 'Save your QR pass', sub: null },
];

/** 🧪 The checklist's tick, stood in: an INLINE server action (no exported "use server" module, so it is no endpoint of
 *  its own and the server-action budget does not count it) that keeps the tick on screen and writes nothing. */
async function labChecklistSave(_formData: FormData): Promise<void> {
  'use server';
}

export function DayHubLab({ frame, sp }: { frame: string; sp: Record<string, string | string[] | undefined> }) {
  const slots = resolveSiteNav({
    viewer: { kind: 'guest' },
    phase: 'day',
    hostAllowsCamera: true,
    anyChapterPublic: false,
    hasStory: true,
    hasDetails: true,
    hasWelcome: true,
    liveBroadcast: false,
    tabbed: true,
    destinations: { camera: '/papic/guest?from=maria-and-jose', join: '/maria-and-jose/invite' },
  });
  const action = resolveArrivalAction({ slug: 'maria-and-jose', rsvpStatus: 'attending', eventDate: '2026-12-12', today: '2026-12-12', hasPass: true });
  return (
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-[480px] flex-col gap-8 bg-cream px-6 pb-32 pt-10 text-ink" data-lab-dayhub={frame}>
      <header className="space-y-1 text-center">
        <p className="text-xs uppercase tracking-[0.28em] text-ink/70">{frame === 'eve' ? 'Tomorrow' : 'Today'}</p>
        <h1 className="font-pahina text-4xl font-light leading-tight text-ink">Maria &amp; Jose</h1>
      </header>
      {frame === 'live' ? (
        <ArrivalActionRow
          action={action}
          strip={{
            name: 'Ana Reyes',
            table: sp.table === '0' || sp.unread === '1' ? null : 'Table 7',
            tableUnreadable: sp.unread === '1',
            extraSeats: sp.solo === '1' ? 0 : 1,
          }}
        />
      ) : null}
      {frame === 'details' ? <DayDetailsHeading /> : null}
      {frame === 'eve' ? (
        <GuestChecklist
          items={LAB_ITEMS}
          initialTicks={['wear']}
          save={labChecklistSave}
          daysLeft={null}
          dateLabel="Saturday, December 12, 2026"
          eve
          hasTicket={sp.ticket !== '0'}
        />
      ) : null}
      {frame === 'eve' ? null : (
        <Suspense fallback={null}>
          <SiteMenuBar slots={slots} />
        </Suspense>
      )}
    </main>
  );
}
