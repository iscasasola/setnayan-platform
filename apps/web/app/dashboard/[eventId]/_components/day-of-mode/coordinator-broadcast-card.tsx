'use client';

import { manilaTime } from '@/lib/manila-clock';
import { useRef, useState, useTransition } from 'react';
import { Mail, Megaphone, Send } from 'lucide-react';
import {
  emailVendorCallTimes,
  sendCoordinatorBroadcast,
} from '../../_actions/day-of-broadcast';
import {
  BROADCAST_MAX_LENGTH,
  type BroadcastCardData,
  type BroadcastSenderRole,
} from '@/lib/coordinator-broadcasts';
import { formatCount } from '@/lib/format-number';
import { ActionButton } from '@/components/action-button';
import { Badge } from '@/app/_components/badge';
import { InfoTip } from '@/app/_components/info-tip';

const LABEL = 'inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-ink/70';

/**
 * Coordinator P3 (Coordinator_Role_Feature_Spec_2026-07-18 §P3) — the day-of
 * broadcast card, wired to `coordinator_broadcasts`.
 *
 * Data arrives as props resolved server-side by the day-of page (the grid's
 * existing read model: server fetch → props into cards). Without the
 * `broadcast` prop — Data Privacy control 'coordinator_day_of_broadcast'
 * inactive, or the read failed — the card renders the pre-P3 "Coming soon"
 * stub. (The env var previously named here is read by no code.)
 */

const SENDER_LABEL: Record<BroadcastSenderRole, string> = {
  couple: 'The couple',
  coordinator: 'Your coordinator',
};

function formatTime(iso: string): string {
  return manilaTime(iso);
}

export function CoordinatorBroadcastCard({
  eventId,
  broadcast,
}: {
  eventId?: string;
  broadcast?: BroadcastCardData;
}) {
  if (!eventId || !broadcast) return <CoordinatorBroadcastStub />;
  return <LiveBroadcastCard eventId={eventId} broadcast={broadcast} />;
}

function LiveBroadcastCard({
  eventId,
  broadcast,
}: {
  eventId: string;
  broadcast: BroadcastCardData;
}) {
  const [isPending, startTransition] = useTransition();
  // 📣 M5 (walk #8925, 9 Dec): "Sending…" stayed up ~5 s after the row was saved. The send's own answer comes back as
  // soon as the insert lands; what took the time was the dashboard page Next re-draws in the same response (any
  // revalidate in an action re-renders the current page), and a transition's `isPending` holds until that page
  // commits. So the send keeps its own `sending` state, cleared by the action's answer, not by the re-draw.
  const [sending, setSending] = useState(false);
  const [sentNote, setSentNote] = useState<string | null>(null);
  const [composeError, setComposeError] = useState<string | null>(null);
  const [emailStatus, setEmailStatus] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const canSend = broadcast.senderRole !== null;

  const handleSend = async () => {
    if (sending) return;
    const body = textareaRef.current?.value ?? '';
    setComposeError(null);
    setSentNote(null);
    setSending(true);
    const formData = new FormData();
    formData.set('event_id', eventId);
    formData.set('body', body);
    try {
      const result = await sendCoordinatorBroadcast(formData);
      if (result.ok) {
        if (textareaRef.current) textareaRef.current.value = '';
        setSentNote('Sent. Guests see it the next time their page checks.');
      } else {
        setComposeError(result.error);
      }
    } catch {
      setComposeError('Could not send the broadcast. Try again.');
    } finally {
      setSending(false);
    }
  };

  const handleEmailCallTimes = () => {
    setEmailStatus(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.set('event_id', eventId);
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
      const result = await emailVendorCallTimes(formData).catch(() => ({ ok: false as const, reason: 'unreachable' as const }));
      if (result.ok) {
        setEmailStatus(
          result.failed > 0
            ? `Sent ${formatCount(result.sent)} of ${formatCount(result.total)} call-time emails (${result.failed} failed).`
            : `Sent ${result.sent} call-time email${result.sent === 1 ? '' : 's'}.`,
        );
      } else if (result.reason === 'not_configured') {
        setEmailStatus('Email sending is not configured yet.');
      } else if (result.reason === 'nothing_to_send') {
        setEmailStatus('No call times to send — tag suppliers on schedule rows first.');
      } else {
        setEmailStatus('Could not send call-time emails. Try again.');
      }
    });
  };

  // 📐 DESIGN TEMPLATE (14 Nov 2026, rules 2 · 3 · 6 · 7 · 13 · 14 · 15): no box and no boxes inside it — grey capitals,
  // one hairline row per broadcast (who · when in plain grey words), an empty or refused read is one line; the two
  // presses are the shared pills (44 px floor, a grey "waiting" instead of a dimmed button); the hints are 13 px.
  return (
    <section aria-labelledby="day-of-broadcast" className="space-y-2">
      <h2 id="day-of-broadcast" className={LABEL}>
        <Megaphone aria-hidden className="h-3.5 w-3.5 text-terracotta" strokeWidth={2} />
        Coordinator broadcast
      </h2>

      {!broadcast.broadcastsMeasured ? (
        <p role="status" className="py-2 text-sm text-warn-800">
          We couldn&rsquo;t load recent broadcasts right now. Refresh in a
          moment.
        </p>
      ) : broadcast.items.length === 0 ? (
        <p className="py-2 text-sm text-ink/75">
          No broadcast yet — updates from the planning team will appear here.
        </p>
      ) : (
        <ul className="divide-y divide-ink/10">
          {broadcast.items.map((item) => (
            <li key={item.broadcastId} className="min-h-14 py-2.5">
              <p className="text-sn-lg text-ink">{item.body}</p>
              <p className="mt-0.5 text-sn-md text-ink/75">
                {SENDER_LABEL[item.senderRole]} · {formatTime(item.createdAt)}
              </p>
            </li>
          ))}
        </ul>
      )}

      {canSend ? (
        <div className="space-y-2">
          <textarea
            ref={textareaRef}
            maxLength={BROADCAST_MAX_LENGTH}
            rows={2}
            placeholder="Send an update to everyone — “Dinner is moving up 15 minutes.”"
            className="input-field w-full text-sm"
          />
          {composeError ? (
            <p role="alert" className="text-sn-md text-danger-700">{composeError}</p>
          ) : null}
          <ActionButton
            tone="brand"
            icon={Send}
            label={sending ? 'Sending…' : 'Broadcast'}
            onClick={handleSend}
            waiting={sending}
          />
          {sentNote ? (
            <p role="status" data-broadcast-sent className="text-sn-md text-ink">{sentNote}</p>
          ) : null}

          <div className="border-t border-ink/10 pt-2">
            <ActionButton
              tone="neutral"
              icon={Mail}
              label={`Email call-times to suppliers${broadcast.callTimeCount > 0 ? ` (${broadcast.callTimeCount})` : ''}`}
              onClick={handleEmailCallTimes}
              waiting={isPending}
              disabled={!broadcast.emailConfigured || broadcast.callTimeCount === 0}
            />
            {broadcast.callTimeCount === 0 ? (
              <p className="mt-1 text-sn-md text-ink/75">
                Tag suppliers as responsible on schedule rows to derive their call
                times.
              </p>
            ) : !broadcast.emailConfigured ? (
              <p className="mt-1 text-sn-md text-ink/75">
                Email sending is not configured yet — call times stay in-app.
              </p>
            ) : null}
            {emailStatus ? (
              <p role="status" className="mt-1 text-sn-md text-ink">{emailStatus}</p>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}

/**
 * Pre-P3 stub — renders whenever the feature flag is off (or the page passed no
 * data). A thrown read no longer lands here: the page hands the live card an
 * unmeasured read instead, so a failure is never drawn as "Coming soon".
 *
 * ⛔ It carried a "Receive broadcasts on this device" checkbox held in local
 * state only — ticking it saved nothing and reached nothing (audit 2026-11-17).
 * A switch that does nothing is gone until there is something for it to switch.
 */
function CoordinatorBroadcastStub() {

  return (
    <section data-coming-soon aria-labelledby="day-of-broadcast" className="space-y-2">
      <header className="flex min-h-11 items-center justify-between gap-2">
        <h2 id="day-of-broadcast" className={LABEL}>
          <Megaphone aria-hidden className="h-3.5 w-3.5 text-terracotta" strokeWidth={2} />
          {/* 🗣 Plain words (couple walk, 22 Dec 2026): the ⓘ read "Composer ships with iteration 0019 (force-majeure
              comms) and 0023 (admin escalation)" — a build note — and the line promised updates "on the day" while
              nothing here can send one. It says what is true: not on yet. 🔒 lib/the-couple-walk-says-plain-words.test.ts */}
          <InfoTip label="Coordinator broadcast" labelAs="span" align="start">
            Short updates from your coordinator to everyone running the day, in one place. It isn’t on for your event yet.
          </InfoTip>
        </h2>
        <Badge tone="quiet">Coming soon</Badge>
      </header>

      <p className="py-2 text-sm text-ink/75">
        Not on yet — updates from your coordinator can’t be sent here for now.
      </p>

    </section>
  );
}
