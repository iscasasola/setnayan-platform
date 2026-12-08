import { DAY_DETAILS_TAB_LABEL } from '../_lib/site-nav';

/**
 * 📋 THE DAY'S DETAILS PAGE OPENS ON WHAT IT IS (owner 2026-12-07, Q6; drawing
 * `qr_ticket_and_event_day_2026-12-07_fable.html` C3). On the day the second tab
 * reads "Details" (`DAY_DETAILS_TAB_LABEL`, site-nav.ts) and holds what does not
 * change — where, what to wear, the menu, what to bring. This is its title, so a
 * guest who taps it knows they are on the right page.
 *
 * ✂ No line under the title (day template, owner 8 Dec 2026, PLAN §6: "Everything from your invitation, in one
 * page." is removed). The title is a landing mark, not content: with nothing else filed on Details the page says so
 * (`DayDetailsEmpty`, walk fault F3), never a heading over a blank page.
 */
/*
 * ⚖ The title is the tab's own word, "Details", and no date line: the drawing's "Event details" title and its
 * "names · date" line are the words and the repeat of the card the owner removed on 2026-10-24 ("isn't this a
 * dupe?" — `the-details-tab-repeats-nothing.test.ts`). The date already has its home on this page.
 */
export const DAY_DETAILS_WORDS = {
  title: DAY_DETAILS_TAB_LABEL,
  empty: 'The hosts haven’t added the day’s details yet.',
} as const;

export function DayDetailsHeading() {
  return (
    <header data-day-details="" className="mx-auto max-w-md space-y-1">
      <h2 className="font-serif text-sn-3xl text-ink">{DAY_DETAILS_WORDS.title}</h2>
    </header>
  );
}

/** 🫙 Details with nothing filed on it on the day: one honest line, not a blank page (walk fault F3). */
export function DayDetailsEmpty({ tabAttrs = {} }: { tabAttrs?: { 'data-hub-tab'?: string; hidden?: boolean } }) {
  return (
    <p {...tabAttrs} data-day-details-empty="" className="mx-auto mt-6 w-full max-w-md px-4 text-sn-lg text-ink/70">
      {DAY_DETAILS_WORDS.empty}
    </p>
  );
}
