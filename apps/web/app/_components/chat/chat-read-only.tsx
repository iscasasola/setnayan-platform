'use client';

/**
 * 👀 A READER IN THE CHAT. A helper whose Suppliers is view only reads a supplier's chat and does not write in it: no
 * message box, and nothing inside the conversation that writes (♥ · vote · file under a decision · ask for a change).
 *
 * The rule is the database's (`chat_may_write`); the page asks it once and hands the answer down here, so the cards that
 * sit deep in the stream, its pins and its lazy chunks all read the same one. No provider = the reader writes.
 *
 * The supplier's own page hands the same answer to its cards (payments, changes, handover, meetings, costs), so the
 * two never disagree about who only reads.
 */
import { createContext, useContext, type ReactNode } from 'react';

const ChatReadOnlyContext = createContext(false);

export function ChatReadOnly({ value, children }: { value: boolean; children: ReactNode }) {
  return <ChatReadOnlyContext.Provider value={value}>{children}</ChatReadOnlyContext.Provider>;
}

export const useChatReadOnly = () => useContext(ChatReadOnlyContext);
