import { DAY_DETAILS_TAB_LABEL } from '../_lib/site-nav';

/**
 * 📋 THE DAY'S DETAILS PAGE OPENS ON WHAT IT IS (owner 2026-12-07, Q6; drawing
 * `qr_ticket_and_event_day_2026-12-07_fable.html` C3). On the day the second tab
 * reads "Details" (`DAY_DETAILS_TAB_LABEL`, site-nav.ts) and holds everything the
 * invitation said — where, what to wear, what to bring. This is its title, so a
 * guest who taps it knows they are on the right page.
 */
/*
 * ⚖ The title is the tab's own word, "Details", and no date line: the drawing's "Event details" title and its
 * "names · date" line are the words and the repeat of the card the owner removed on 2026-10-24 ("isn't this a
 * dupe?" — `the-details-tab-repeats-nothing.test.ts`). The date already has its home on this page.
 */
export const DAY_DETAILS_WORDS = {
  title: DAY_DETAILS_TAB_LABEL,
  line: 'Everything from your invitation, in one page.',
} as const;

export function DayDetailsHeading() {
  return (
    <header data-day-details="" className="mx-auto max-w-md space-y-1">
      <h2 className="font-serif text-2xl text-ink">{DAY_DETAILS_WORDS.title}</h2>
      <p className="text-sm text-ink/70">{DAY_DETAILS_WORDS.line}</p>
    </header>
  );
}
