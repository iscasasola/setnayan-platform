import { CalendarDays } from 'lucide-react';
import { bookedDayNotSetLine } from '@/lib/booked-day-not-set';

/** "Booked, day not set yet: Ana & Marco" (`lib/booked-day-not-set.ts`): over the month, and above a yes. */
export function BookedDayNotSetLine({ names }: { names: readonly string[] | null | undefined }) {
  const line = bookedDayNotSetLine(names);
  return line ? (
    <p className="mt-3 flex items-start gap-2 text-[13px] text-ink/70" data-booked-day-not-set="">
      <CalendarDays aria-hidden strokeWidth={1.9} className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="min-w-0 [overflow-wrap:anywhere]">{line}</span>
    </p>
  ) : null;
}
