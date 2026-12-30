'use client';

import { createContext, useContext, type ReactNode } from 'react';

const AskFirst = createContext<string | null>(null);

/** Set once by the shop's shell: who sees the shop's money, for a teammate who doesn't. Null = the reader may look himself. */
export function MoneyCheck({ who, children }: { who: string | null; children: ReactNode }) {
  return <AskFirst.Provider value={who}>{children}</AskFirst.Provider>;
}

/** Whom a teammate asks about the shop's money; null for somebody who sees it himself, and outside the shop's pages. */
export const useMoneyCheckWith = () => useContext(AskFirst);

/** Above a "did it arrive?" answer: whom to ask before saying yes. Says nothing to somebody who can look himself. */
export function CheckFirst({ className = 'mt-2 text-sm text-ink/70' }: { className?: string }) {
  const who = useContext(AskFirst);
  return who ? (
    <p className={className} data-money-check="">
      Check with {who} first. You can&rsquo;t see the shop&rsquo;s bank from here.
    </p>
  ) : null;
}
