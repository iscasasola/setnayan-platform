'use server';

import { createClient } from '@/lib/supabase/server';
import { limitedHelperRefusal } from '@/lib/host-gate';
import { readLogoSheet, sendLogoToChats, type LogoSendResult, type LogoSheetRead } from '@/lib/logo-share.server';

/**
 * 📤 THE "YOUR LOGO" SHEET'S ONE SERVER ACTION (owner 3 Dec 2026) — read the sheet when it opens, or send the logo
 * into the picked supplier chats. Folded into one export on purpose: server actions are capped
 * (`lint-server-action-budget`), and both asks share the same event and the same reader (`lib/logo-share.server.ts`).
 *
 * Reading changes nothing. Sending posts into supplier chats, so it asks the limited-helper gate for the suppliers
 * area (`vendors`) first — a view-only helper sees the sheet and can download, but cannot post.
 */
export async function logoShare(
  eventId: string,
  ask: { kind: 'read' } | { kind: 'send'; threadIds: string[]; note: string },
): Promise<LogoSheetRead | LogoSendResult> {
  if (typeof eventId !== 'string' || !eventId) return { status: 'unreadable' };
  const supabase = await createClient();
  if (ask?.kind === 'send') {
    const refusal = await limitedHelperRefusal(eventId, 'vendors');
    if (refusal) return { status: 'error', message: refusal };
    return sendLogoToChats(supabase, {
      eventId,
      threadIds: Array.isArray(ask.threadIds) ? ask.threadIds.filter((t): t is string => typeof t === 'string') : [],
      note: typeof ask.note === 'string' ? ask.note : '',
    });
  }
  return readLogoSheet(supabase, eventId);
}
