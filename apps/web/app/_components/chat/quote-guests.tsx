'use client';

/**
 * 👥 The guest count a new quote opens at, handed down by the chat's page (which has read it, and knows when only the
 * hosts' own names are on the list) to "Make a quote". `unread` = the read was refused. No provider = not known.
 */
import { createContext, useContext, type ReactNode } from 'react';
import type { QuoteGuestCount } from '@/lib/make-a-quote';

const QuoteGuestsContext = createContext<QuoteGuestCount>(null);

export function QuoteGuests({ value, children }: { value: QuoteGuestCount; children: ReactNode }) {
  return <QuoteGuestsContext.Provider value={value}>{children}</QuoteGuestsContext.Provider>;
}

export const useQuoteGuests = () => useContext(QuoteGuestsContext);
