/**
 * 📰 WHAT A REFUSED POST OR REPLY SAYS (Articles Stage 1, drawing 5 Dec 2026 "Slow down"). The database refuses; this
 * names the refusal in a person's words. One home, so the reply box and Write a post never say it two ways.
 *
 *   articles_slow_down          — a post over the owner's limit (platform_settings.articles_*): one line, no number
 *                                 (Write a post says when the next one can go out: lib/article-posting-limit.ts).
 *   articles_limit_not_set      — the owner has not set the limits yet: posting fails closed, and says so plainly.
 *   article_shop_speaks_as_shop — a shop account tried to post as Anonymous (the screen never offers it).
 *   articles_wait_for_a_reply   — a second comment on one post before anyone answered the first (owner 6 Dec 2026).
 *   articles_edit_window_closed — an edit after the first 5 minutes (owner 6 Dec 2026).
 *
 * Every one of them keeps the words: the composer is never cleared on a refusal.
 */
export type ArticleRefusal = { lead: string; rest: string };

/** Said under a post in place of its comment box while the viewer's last comment waits for an answer. */
export const COMMENT_WAITS: ArticleRefusal = {
  lead: 'You commented here already.',
  rest: 'Once someone answers it, you can comment again. Replies under comments are open.',
};

const REFUSALS: Record<string, ArticleRefusal> = {
  articles_slow_down: {
    lead: 'Slow down a little.',
    // Said only when the real time could not be read (lib/article-posting-limit.ts says the time).
    rest: 'You’ve posted as many times as you can for now. Try again later. Your words are kept.',
  },
  articles_limit_not_set: {
    lead: 'Posting is paused for now.',
    rest: 'Setnayan hasn’t opened posting yet. Your words are kept.',
  },
  articles_wait_for_a_reply: { lead: COMMENT_WAITS.lead, rest: `${COMMENT_WAITS.rest} Your words are kept.` },
  articles_edit_window_closed: {
    lead: 'The 5 minutes to edit have passed.',
    rest: 'Your comment stays as it was posted.',
  },
  article_shop_speaks_as_shop: {
    lead: 'A shop speaks as the shop.',
    rest: 'A supplier account cannot post as Anonymous.',
  },
};

/** The refusal named in a database error message, or null when the message is not one of ours. */
export function articleRefusal(message: string | null | undefined): ArticleRefusal | null {
  if (!message) return null;
  for (const [code, words] of Object.entries(REFUSALS)) if (message.includes(code)) return words;
  return null;
}

/** One line, for a place that shows a single sentence (a form's flash). */
export function articleRefusalLine(message: string | null | undefined): string | null {
  const r = articleRefusal(message);
  return r ? `${r.lead} ${r.rest}` : null;
}
