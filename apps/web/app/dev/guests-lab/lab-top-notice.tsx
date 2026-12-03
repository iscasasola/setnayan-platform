'use client';

import { useMemo } from 'react';
import { Notice } from '@/app/_components/notices/notices';
import { BellRing } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { REPLY_ASK_COPY } from '@/lib/reply-push-ask';

/**
 * 🔔 `&notice=1` — the reply ask ("Get a notice on this phone when guests reply?" · Yes · Not now) in the one notice
 * system, on any browser, so the floating question card can be seen on every view: List, Seats › List · 2D · 3D, Map.
 * The real one (`ReplyPushAsk`) waits for a reply, a delay and Web Push.
 * Lab only — a Yes here does nothing.
 */
export function LabTopNotice() {
  const actions = useMemo(
    // The same filled Yes as `ReplyPushAsk`.
    () => <ActionButton tone="brand" main icon={BellRing} label={REPLY_ASK_COPY.yes} onClick={() => undefined} />,
    [],
  );
  return <Notice kind="todo" ask noticeKey="lab:guests-top-notice" title={REPLY_ASK_COPY.title} detail={REPLY_ASK_COPY.info} actions={actions} />;
}
