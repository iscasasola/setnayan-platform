import { supplierThreadPageHref } from '@/lib/upcoming-schedule-door';
import Link from 'next/link';
import { CHAT_SENT_AS_FIELD } from '@/lib/chat-sent-as';
import { CheckCircle2, CircleDashed, MessageSquareReply, XCircle } from 'lucide-react';
import { threadDayIsOpen, threadDayWords, type ThreadDayAnswer } from '@/lib/thread-day-answer';
import { dayTitle, daySheetHref } from '@/lib/vendor-dates';
import { SupplierSubmit } from '@/app/vendor-dashboard/_components/supplier-submit';
import { AnswerAskButton } from './thread-tools-sheet';
import { NotThroughForm } from '@/app/vendor-dashboard/_components/not-through-form';

/**
 * THE ANSWER LINE AT THE TOP OF THE CONVERSATION (simpler supplier dashboard step 4; prototype `SCREENS.thread`:
 * the couple's initials · "Sat 12 Dec · Free"). Their date is a door to that day on Dates; the word is the day read off
 * the supplier's OWN schedules (`lib/thread-day-answer.ts`), with its icon and colour (house rule: status = icon +
 * colour + 1–2 words). While their booking ask is open, the one tap that answers it sits on the same line.
 *
 * Server-safe; the thread page and the dev lab (`/dev/supplier-chat-lab`) draw the same line.
 */
export function ThreadAnswerLine({
  initials,
  eventDay,
  todayIso,
  answer,
  askOpen,
  compact = false,
  showDate = true,
}: {
  initials: string;
  /** The couple's date (`YYYY-MM-DD`), or null. */
  eventDay: string | null;
  todayIso: string;
  /** Null = the read could not answer → the date alone, never a guessed "Free". */
  answer: ThreadDayAnswer | null;
  askOpen: boolean;
  /**
   * 📅 IN THE HEAD, UNDER THE TITLE (DECISION_LOG 2026-11-16 CHAT-09): the same date door and the same word, as one
   * short line — no initials, no row of its own, no ask button (the page keeps "They asked to book" in the band while
   * an ask is open). `showDate={false}` when the head's own line already says the date (the full-screen head).
   */
  compact?: boolean;
  showDate?: boolean;
}) {
  const words = answer ? threadDayWords(answer) : null;
  const Icon = words?.tone === 'ok' ? CheckCircle2 : words?.tone === 'danger' ? XCircle : CircleDashed;
  const tone = words?.tone === 'ok' ? 'text-success-700' : words?.tone === 'danger' ? 'text-danger-700' : 'text-ink/60';
  if (compact) {
    const day = showDate && eventDay ? eventDay : null;
    if (!day && !words) return null;
    return (
      <span data-thread-day-answer={answer?.kind ?? 'unknown'} className="inline-flex min-w-0 items-center gap-x-1.5">
        {day ? (
          // The door keeps a 44 px press without growing the head: an invisible halo around the words.
          <Link href={daySheetHref(day)} className="relative underline-offset-2 after:absolute after:-inset-y-3 after:inset-x-0 after:content-[''] hover:underline">
            {dayTitle(todayIso, day)}
          </Link>
        ) : null}
        {words ? (
          <>
            {day ? <span aria-hidden className="text-ink/40">·</span> : null}
            <b className={`inline-flex items-center gap-1 font-semibold ${tone}`}>
              <Icon aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
              {words.word}
            </b>
          </>
        ) : null}
      </span>
    );
  }
  return (
    <div data-thread-day-answer={answer?.kind ?? 'unknown'} className="flex min-h-14 items-center gap-3 border-b border-[color:var(--m-line)] px-3 py-2 sm:px-4">
      <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sn-accent/10 text-[13px] font-semibold text-ink">
        {initials}
      </span>
      <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 text-[15px] text-ink">
        {eventDay ? (
          <Link href={daySheetHref(eventDay)} className="inline-flex min-h-11 items-center font-medium underline-offset-2 hover:underline">
            {dayTitle(todayIso, eventDay)}
          </Link>
        ) : null}
        {words ? (
          <>
            {eventDay ? <span aria-hidden className="text-[color:var(--m-slate-2)]">·</span> : null}
            {/* Status = icon + colour + one or two words, in the state tokens (rule 14 · never a raw palette colour). */}
            <b
              className={`inline-flex items-center gap-1 font-semibold ${
                words.tone === 'ok' || words.tone === 'danger' ? '' : 'text-[color:var(--m-slate-2)]'
              }`}
              style={
                words.tone === 'ok' ? { color: 'rgb(var(--color-ok))' } : words.tone === 'danger' ? { color: 'rgb(var(--color-danger))' } : undefined
              }
            >
              <Icon aria-hidden className="h-4 w-4" strokeWidth={2} />
              {words.word}
            </b>
          </>
        ) : null}
      </p>
      {askOpen ? <AnswerAskButton /> : null}
    </div>
  );
}

/** 🤝 While their booking ask is open, its one tap keeps a slim row of its own (the answer line moved into the head —
 *  CHAT-09). */
export function ThreadAskRow() {
  return (
    <div className="flex justify-end border-b border-ink/10 px-3 py-1.5 sm:px-4" data-answer-ask-row="">
      <AnswerAskButton />
    </div>
  );
}

/**
 * QUICK REPLIES (prototype "Yes po, that day is free · Let me check and reply today · Sending our price now"). Each is
 * the shipped send (`sendChatMessage`) as a plain form — it works without JavaScript and lands back in the thread.
 * "Yes po, that day is free" is offered ONLY on a day the answer line calls open: a canned yes over a full day is a
 * promise the lock will refuse.
 */
export function quickRepliesFor(answer: ThreadDayAnswer | null): string[] {
  return [...(threadDayIsOpen(answer) ? ['Yes po, that day is free'] : []), 'Let me check and reply today', 'Sending our price now'];
}

export function QuickReplies({
  threadId,
  replies,
  sendAction: send,
}: {
  threadId: string;
  replies: readonly string[];
  /** The shipped send. With `return_to` set, a refusal redirects back with its reason — the returned refusal is never read here. */
  sendAction: (formData: FormData) => void | Promise<void | { ok: false; reason: string }>;
}) {
  // A form action is typed `Promise<void>`; React drops what it returns, and with `return_to` set a refusal redirects
  // with its reason anyway — so the refusal the send can return is never read here. Kept a bare name for the port guard.
  const sendAction = send as (formData: FormData) => Promise<void>;
  return (
    <div className="flex gap-2 overflow-x-auto pb-0.5" data-quick-replies="">
      {replies.map((q) => (
        <NotThroughForm key={q} action={sendAction} className="shrink-0">
          <input type="hidden" name="thread_id" value={threadId} />
          {/* 🏪 The supplier's quick reply speaks for the shop (owner, 11 Nov — lib/chat-sent-as.ts). */}
          <input type="hidden" name={CHAT_SENT_AS_FIELD} value="vendor" />
          <input type="hidden" name="body" value={q} />
          <input type="hidden" name="return_to" value={supplierThreadPageHref(threadId)} />
          {/* Rule 3 · the button piece (grey = plain), never a hand-made pill. */}
          <SupplierSubmit
            tone="neutral"
            icon={<MessageSquareReply aria-hidden strokeWidth={1.9} />}
            label={q}
            pendingLabel="Sending…"
            className="!min-h-11 whitespace-nowrap"
          />
        </NotThroughForm>
      ))}
    </div>
  );
}
