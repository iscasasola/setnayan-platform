/**
 * WHY A SHOP CANNOT SEND A NEW QUOTE ON AN EVENT (`vendor_may_requote`), in one set of words for every door: the chat's
 * quote card, the quote's page, the thread and the send itself. True of a booking made on a quote and of one made on a
 * package, so neither names a quote the couple may never have accepted.
 */
export const NO_NEW_QUOTE = {
  deal_locked: 'This booking is already agreed and its price stays. To add or change something, send a change order, not a new quote.',
  lock_requested: 'They asked to book you and are waiting for your answer. Answer that first, then send a quote if one is still needed.',
} as const;

export type NoNewQuote = keyof typeof NO_NEW_QUOTE;

/** The database's answer, or null when a new quote may go out. */
export const noNewQuoteOf = (answer: unknown): NoNewQuote | null =>
  answer === 'deal_locked' || answer === 'lock_requested' ? answer : null;
