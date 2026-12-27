'use client';

import { PlusCircle } from 'lucide-react';
import { useChatReadOnly } from '@/app/_components/chat/chat-read-only';
import { ActionButton } from '@/components/action-button';

/** Opens the change sheet of `ChangeOrderTrail`, which stands on the same page. */
export const ASK_FOR_A_CHANGE = 'setnayan:ask-for-a-change';

export function AskForAChange() {
  if (useChatReadOnly()) return null;
  return <ActionButton tone="neutral" icon={PlusCircle} label="Ask for a change" onClick={() => window.dispatchEvent(new Event(ASK_FOR_A_CHANGE))} />;
}
