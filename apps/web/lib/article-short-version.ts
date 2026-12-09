/**
 * ✨ "THE SHORT VERSION" BY SETNAYAN AI — the rules, pure (Articles Stage 5b; drawing 5 Dec 2026, screens 25 · 26).
 *
 * Three lines on top of a thread of five shown replies or more; each line names the replies it came from ("From 2
 * replies · show"). Everyone reads it (reading is open). It adds nothing that is not in the replies: a line must name
 * at least one real reply of this thread, and a line carrying a price, a peso sign or a link is refused outright — a
 * price is only ever read from the catalog, never written by the model. The maker is
 * `lib/article-short-version.server.ts`; the store is `article_short_versions` (server-only).
 */

export const SHORT_VERSION_MIN_REPLIES = 5;
/** The thread must grow by this many shown replies before the short version is made again… */
export const SHORT_VERSION_REMAKE_AFTER = 3;
/** …and never sooner than this after the last one (one thread cannot spend the model in a loop). */
export const SHORT_VERSION_REST_MS = 10 * 60 * 1000;
const LINE_MAX = 160;

export type ShortVersionLine = { text: string; replies: string[] };

/** The last TRY at a thread, made or failed (`article_short_versions.tried_at` · `tried_reply_count`). */
export type ShortVersionTry = { tried_at: string; tried_reply_count: number };

/**
 * Is a try due? None yet on a thread of five or more, or the thread has grown since the last TRY and that try has
 * rested. Counted from the last try, not the last success (review of #8815, 10 Dec 2026): a model answer that failed its
 * check is not asked again on every page view — the thread must grow and rest first, exactly as after a success.
 */
export function shortVersionDue(stored: ShortVersionTry | null, shown: number, now: Date): boolean {
  if (shown < SHORT_VERSION_MIN_REPLIES) return false;
  if (!stored) return true;
  const rested = now.getTime() - new Date(stored.tried_at).getTime() >= SHORT_VERSION_REST_MS;
  return rested && shown >= stored.tried_reply_count + SHORT_VERSION_REMAKE_AFTER;
}

/**
 * The newest `tried_at` and the highest `tried_reply_count` a NEW try may replace: the same rule as `shortVersionDue`,
 * written as the two bounds of the one conditional write that claims a try (`lib/article-short-version.server.ts`).
 */
export function shortVersionClaimBounds(shown: number, now: Date): { triedBefore: string; triedCountAtMost: number } {
  return {
    triedBefore: new Date(now.getTime() - SHORT_VERSION_REST_MS).toISOString(),
    triedCountAtMost: shown - SHORT_VERSION_REMAKE_AFTER,
  };
}

/**
 * The model's answer, checked: up to three lines, each short, each naming replies by their number in the list it was
 * given (1-based), mapped back to the real reply ids. Anything else — no lines, a made-up number, a price, a link — is
 * refused, and nothing is stored.
 */
export function checkShortVersion(raw: unknown, replyIds: readonly string[]): ShortVersionLine[] | null {
  const lines = (raw as { lines?: unknown })?.lines;
  if (!Array.isArray(lines)) return null;
  const out: ShortVersionLine[] = [];
  for (const l of lines.slice(0, 3)) {
    const text = typeof (l as { text?: unknown })?.text === 'string' ? (l as { text: string }).text.trim() : '';
    const from = (l as { from?: unknown })?.from;
    if (!text || text.length > LINE_MAX || !Array.isArray(from) || from.length === 0) return null;
    if (/₱|\bphp\b|\bpesos?\b|https?:|www\.|setnayan\.com|\d{1,3}(,\d{3})+|\d+\s*k\b/i.test(text)) return null;
    const ids: string[] = [];
    for (const n of from) {
      const id = Number.isInteger(n) ? replyIds[(n as number) - 1] : undefined;
      if (!id) return null;
      if (!ids.includes(id)) ids.push(id);
    }
    out.push({ text, replies: ids });
  }
  return out.length > 0 ? out : null;
}

/** What the model is told. The replies go in numbered; no names, no ids, no account. */
export function shortVersionPrompt(title: string, replies: readonly string[]): { system: string; user: string } {
  return {
    system:
      'You write "The short version" of a discussion thread on Setnayan, a Filipino events site. Read the replies and ' +
      'write at most three short lines (each under 140 characters) that say what the replies agree on or advise. ' +
      'Use only what the replies say: add no fact, no supplier, no price, no number of pesos and no link that is not ' +
      'in them, and never write a price at all. Match the replies\' language (English or Taglish). For each line, ' +
      'list the numbers of the replies it came from. Answer with JSON only: {"lines":[{"text":"…","from":[1,3]}]}.',
    user: `Post title: ${title}\n\nReplies:\n${replies.map((r, i) => `${i + 1}. ${r.replace(/\s+/g, ' ').slice(0, 600)}`).join('\n')}`,
  };
}
