import { PageMasthead } from '@/app/_components/page-masthead';
import { eventWordsFor } from '@/app/[slug]/_lib/event-words';
import { entourageWord } from '@/lib/entourage-word';
import { ReadFailedLine } from '@/app/_components/states/read-failed-line';
import { freePrints } from '@/lib/free-prints';
import { PRINT_PIECES, PRINT_SET_KEYS, isProPrint, printFileName } from '@/lib/print-pieces';
import { printOwnsPro, printThemeFor, readPrintEvent } from '@/lib/print-set.server';
import { PRINTS_PAGE_LABEL } from '@/lib/prints-page';
import { createAdminClient } from '@/lib/supabase/admin';
import { PrintSaveButton } from '../launch/_components/print-save-button';

/**
 * 🖨 The prints as files to save — what a coordinator working for the hosts gets on the Prints page, where the couple gets
 * the Maker drawn on Prints. Every file is asked of the same routes the couple's own Save buttons ask, which put their own
 * questions again; what goes ON a print is changed in the Maker, by the couple.
 */
export async function PrintsToSave({ eventId }: { eventId: string }) {
  const [event, ownsPro] = await Promise.all([readPrintEvent(createAdminClient(), eventId), printOwnsPro(eventId)]);
  if (!event) return <ReadFailedLine what="the prints" mark="prints-to-save" />;
  const solemn = (await eventWordsFor(event.event_type)).solemn;
  // The event's own theme where its file may be saved, else the plain white one every event has.
  const own = printThemeFor(event);
  const theme = isProPrint(own) && !ownsPro ? 'house' : own;
  const e = encodeURIComponent(eventId);
  const rows = [
    ...PRINT_SET_KEYS.map((key) => ({
      key: key as string,
      // 🕯 A wake's Entourage card is "The Pallbearers" (`entourageWord`).
      label: key === 'entourage' ? `The ${entourageWord(solemn).label}` : PRINT_PIECES[key].label,
      about: PRINT_PIECES[key].size,
      saves: [{ label: 'Save PDF', href: `/api/hub-print/${key}?event=${e}&mode=print&theme=${theme}`, file: printFileName(event.slug, key) }],
    })),
    {
      key: 'passes',
      label: PRINT_PIECES.passes.label,
      about: PRINT_PIECES.passes.size,
      saves: [{ label: 'Save PDF', href: `/api/hub-print/passes?event=${e}&mode=print&theme=${theme}`, file: printFileName(event.slug, 'passes') }],
    },
    ...freePrints(eventId, event.slug).map((p) => ({ key: p.key as string, label: p.label, about: p.blurb, saves: p.saves })),
  ];
  return (
    <section className="sn-col space-y-4" data-prints-to-save="">
      <PageMasthead title={PRINTS_PAGE_LABEL} />
      <p className="text-sm text-ink/70">Save any print as a file. The couple choose its look and its words.</p>
      <ul className="divide-y divide-ink/10">
        {rows.map((row) => (
          <li key={row.key} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-3" data-print-row={row.key}>
            <span className="min-w-0 flex-1 basis-52">
              <span className="block text-sn-lg font-medium text-ink">{row.label}</span>
              <span className="block text-sn-md text-ink/65">{row.about}</span>
            </span>
            <span className="flex flex-wrap items-start gap-2">
              {row.saves.map((s) => (
                <PrintSaveButton key={s.href} href={s.href} file={s.file} variant="action" label={s.label} />
              ))}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
