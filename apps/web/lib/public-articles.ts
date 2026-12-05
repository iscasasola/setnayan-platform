// public-articles.ts — pure, no server imports, so the rule can be tested on its own.
/**
 * 📅 THE ONE DEFINITION OF "A PUBLIC ARTICLE, NOW", so no read can
 * forget a clause (every read in articles.server.ts uses it). Published · has an address · not taken down · and its date has arrived. The Journal import
 * schedules posts ahead (status published, a future `published_at`), and lib/blog.ts used to hide those; a
 * read that skipped the date served them early (ship-controller review, PR #7919). The RLS policy
 * `public_can_read_published_article` holds the same rule in the database.
 */
// A shallow constraint on purpose: a self-referencing generic over the PostgREST builder trips TS2589 ("type
// instantiation is excessively deep"). The four clauses themselves are proven by the-journal-is-setnayans-and-dated.test.ts.
type Chain = {
  eq(column: string, value: unknown): Chain;
  is(column: string, value: null): Chain;
  not(column: string, operator: string, value: unknown): Chain;
  lte(column: string, value: string): Chain;
};
export function onlyPublicArticles<Q extends { eq: unknown; is: unknown; not: unknown; lte: unknown }>(
  q: Q,
  now: Date = new Date(),
): Q {
  const chain = q as unknown as Chain;
  return chain
    .eq('status', 'published')
    .is('removed_at', null)
    .not('slug', 'is', null)
    .lte('published_at', now.toISOString()) as unknown as Q;
}

/**
 * 🕶 THE ONE READ OF ANONYMOUS ARTICLES (Stage 1, migration 20271378851984). An anonymous post is NOT readable through
 * the public policies (its user_id would let anyone follow "Anonymous 2" between posts), so the Articles server reads
 * it with the service role, and ONLY through this filter: the four public clauses above, anonymous, and not held for
 * a quick look. The account it returns stays on the server: nothing that leaves lib/articles.server.ts carries a
 * user_id. 🛡 lib/articles-anonymous-read-is-filtered.test.ts holds every service-role article read to this helper.
 */
export function onlyPublicAnonymousArticles<Q extends { eq: unknown; is: unknown; not: unknown; lte: unknown }>(
  q: Q,
  now: Date = new Date(),
): Q {
  const chain = onlyPublicArticles(q, now) as unknown as Chain;
  return chain.eq('is_anonymous', true).is('held_at', null) as unknown as Q;
}
