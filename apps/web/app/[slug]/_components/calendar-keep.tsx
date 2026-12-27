import { CalendarPlus } from 'lucide-react';
import { SaveFileLink } from '@/app/_components/save-file-link';
import { GUEST_CALENDAR_LABEL, type guestCalendarFile } from '@/lib/guest-calendar';

/** 📅 "Add to calendar", a quiet link beside the ticket. Nothing when there is no file to give (`guestCalendarFile`). */
export function CalendarKeep({ file }: { file: ReturnType<typeof guestCalendarFile> }) {
  if (!file) return null;
  return (
    <div data-guest-calendar="" className="text-center">
      <SaveFileLink
        href={file.href}
        filename={file.filename}
        className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-mulberry underline underline-offset-4"
      >
        <CalendarPlus aria-hidden className="h-4 w-4" />
        {GUEST_CALENDAR_LABEL}
      </SaveFileLink>
    </div>
  );
}
