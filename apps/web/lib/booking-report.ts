/**
 * WHAT THE HOSTS SAY IS WRONG WITH A DELIVERY: the sheet's two answers, the words that go with them, and who reads them.
 * Pure; the writes are `lib/booking-report.server.ts`. Nothing treats the two kinds differently: the 30-day count, the
 * team's queue and the shop's own list read whether a report was decided, never which of these it was.
 */
export const REPORT_KINDS = [
  { value: 'no_show', label: 'They didn’t come' },
  { value: 'quality_issue', label: 'Something is missing or not right' },
] as const;
export type ReportKind = (typeof REPORT_KINDS)[number]['value'];
export const reportKindOf = (raw: unknown): ReportKind | null => REPORT_KINDS.find((k) => k.value === raw)?.value ?? null;

/** The longest text a report takes, on the sheet and on the server. */
export const REPORT_WORDS_MAX = 600;

/** Said before anything is sent. */
export const REPORT_IS_READ_BY = 'The shop and Setnayan read this. While it’s open, Setnayan may also read this booking’s chat.';

/** The words kept on the report: what they wrote, or the answer they chose. */
export const reportWords = (kind: ReportKind, typed: string): string => typed || `${REPORT_KINDS.find((k) => k.value === kind)!.label}.`;

/** What the shop reads beside the event's name. */
export const reportSaid = (category: string): string => (category === 'no_show' ? 'They say you didn’t come' : 'They say something is missing or not right');

/** `?report=` / `?confirm=`: what a press on the hosts' side did, when it did not simply save. */
const NEWS: Readonly<Record<string, string>> = {
  'report:pick': 'Choose what happened first.',
  'report:long': `Keep it to ${REPORT_WORDS_MAX} letters or fewer. Your text is still here.`,
  'report:failed': 'That didn’t save. Nothing was reported, and Setnayan doesn’t have it. Try again in a moment.',
  'report:stands': 'Nothing was reported. This booking has already moved on; the page shows where it stands.',
  'report:already': 'This was already reported. Setnayan has it.',
  'confirm:failed': 'That didn’t save. Nothing changed. Try again in a moment.',
  'confirm:stands': 'Nothing changed. This booking has already moved on; the page shows where it stands.',
  'confirm:open': 'Saved. We couldn’t close your report with Setnayan just now, so they may still write to you about it.',
};
export function reportNews(q: { report?: string | null; confirm?: string | null }): string | null {
  return NEWS[`report:${q.report}`] ?? NEWS[`confirm:${q.confirm}`] ?? null;
}
