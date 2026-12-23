/**
 * 📰 WHAT A WRITER IS TOLD WHEN SETNAYAN REVIEWS THEIR ARTICLE OR COMMENT (owner 8 Dec 2026, the Articles desk, "Approve
 * all picks": 1 "always with a reason", 3 "on the bell, with the reason. No email.").
 *
 * The words only: pure, so a unit test reads them. The reason is ONE OF A FIXED LIST, never typed, so nothing about who
 * reported it can reach the writer.
 */
export const TAKEDOWN_REASONS = [
  { key: 'rules', label: 'Against our posting rules' },
  { key: 'spam', label: 'Spam' },
  { key: 'hate', label: 'Hate or harassment' },
  { key: 'sexual', label: 'Nudity or sexual content' },
  { key: 'violence', label: 'Violence' },
  { key: 'private', label: 'Someone’s private details' },
] as const;
export type TakedownReason = (typeof TAKEDOWN_REASONS)[number]['key'];

/** The reason the moderator's list opens on, from what the report was filed as. */
const FROM_REPORT: Readonly<Record<string, TakedownReason>> = {
  spam: 'spam',
  hate_harassment: 'hate',
  nudity_sexual: 'sexual',
  violence: 'violence',
};
export const takedownReasonFor = (reportReason: string | null | undefined): TakedownReason => FROM_REPORT[reportReason ?? ''] ?? 'rules';

/** The posted reason, or null when it is not one of the list. */
export function parseTakedownReason(v: unknown): TakedownReason | null {
  return TAKEDOWN_REASONS.find((r) => r.key === v)?.key ?? null;
}
export const takedownReasonLabel = (r: TakedownReason): string => TAKEDOWN_REASONS.find((x) => x.key === r)!.label;

export type WriterNoticeWhat =
  | { did: 'taken_down'; kind: 'article' | 'comment'; reason: TakedownReason }
  | { did: 'shown'; kind: 'article' | 'comment' }
  /** A take-down reversed (pick 2). They were told it came down, so they are told it is back. */
  | { did: 'put_back'; kind: 'article' | 'comment' };

/** `title` is the article's own title: theirs, or the one their comment sits under. */
export function writerNotice(what: WriterNoticeWhat, title: string | null): { title: string; body: string } {
  const named = title?.trim() ? `“${title.trim().slice(0, 90)}”` : null;
  const it = what.kind === 'article' ? (named ? `your article ${named}` : 'your article') : named ? `your comment on ${named}` : 'your comment';
  const It = it.charAt(0).toUpperCase() + it.slice(1);
  const kind = what.kind === 'article' ? 'article' : 'comment';
  if (what.did === 'put_back') return { title: `Your ${kind} is showing again`, body: `After a second look, ${it} is showing again.` };
  return what.did === 'taken_down'
    ? { title: `Your ${kind} was taken down`, body: `After a review, ${it} was taken down. Reason: ${takedownReasonLabel(what.reason)}.` }
    : { title: `Your ${kind} is showing now`, body: `${It} was held for a quick check. It is showing now.` };
}
