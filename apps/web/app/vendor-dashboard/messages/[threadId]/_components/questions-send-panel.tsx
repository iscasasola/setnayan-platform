import { manilaDayKey } from '@/lib/manila-clock';
import Link from 'next/link';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { askedQuestions, type VendorQuestion } from '@/lib/emcee-questions';
import { formatCount } from '@/lib/format-number';
import { dayMonth } from '@/lib/format-date';
import { readCoupleAnswers } from '@/app/vendor-dashboard/clients/[eventId]/_components/couple-answers';
import { SendQuestionsButton } from './send-questions-button';
import { TemplateEmpty, TemplateFail } from '@/app/_components/template-rows';

/**
 * ❓ QUESTIONS FOR THE COUPLE — the chat ＋ panel (owner 2026-11-04, verbatim "Yes, every supplier"; prototype
 * `Supplier Four-Tab Dashboard` › ＋ › "Their event · for your service" › Questions for the couple).
 *
 * The supplier's own set (written once, at `/vendor-dashboard/activities#questions`), and the one press that sends
 * it into THIS event. Mounted once in the thread page's tool tray (`toolNodes['questions-for-couple']`), revealed by
 * the ＋ row. Three honest states: a refused read says so; no questions yet says where to write them; otherwise the
 * set, where it stands (not sent · sent on … · N of M answered), and Send.
 */
export async function QuestionsSendPanel({
  supabase,
  threadId,
  eventId,
  vendorProfileId,
  coupleName,
  quietWhenEmpty = false,
}: {
  supabase: SupabaseClient;
  threadId: string;
  eventId: string;
  vendorProfileId: string;
  coupleName: string;
  /**
   * The picked client's Forms page mounts this UNDER `QuestionsSection`, which already says there are no questions —
   * so the empty line is drawn once there, not three times (owner, 17 Nov). The chat keeps its line (default).
   */
  quietWhenEmpty?: boolean;
}) {
  const [questionsRes, askRes, answers] = await Promise.all([
    supabase
      .from('vendor_questions')
      .select('question_id, vendor_profile_id, prompt, hint, is_asked, display_order')
      .eq('vendor_profile_id', vendorProfileId)
      .is('form_id', null),
    supabase
      .from('event_question_requests')
      .select('sent_at')
      .eq('event_id', eventId)
      .eq('vendor_profile_id', vendorProfileId)
      .maybeSingle(),
    readCoupleAnswers(supabase, eventId, vendorProfileId),
  ]);
  const error = questionsRes.error ?? askRes.error;
  if (error) {
    logQueryError('QuestionsSendPanel.read', error, { event_id: eventId }, 'graceful_degrade');
    return (
      // Rule 6 · a refused read says so, in amber — never the "no questions yet" line.
      <TemplateFail data="questions-read">
        <strong>We couldn&rsquo;t load your questions.</strong> Nothing was sent or lost — reload in a moment.
      </TemplateFail>
    );
  }
  return (
    <QuestionsSendBody
      threadId={threadId}
      coupleName={coupleName}
      asked={askedQuestions((questionsRes.data ?? []) as VendorQuestion[])}
      sentAt={(askRes.data as { sent_at: string } | null)?.sent_at ?? null}
      answered={answers.unread ? null : answers.questionnaire.answered}
      quietWhenEmpty={quietWhenEmpty}
    />
  );
}

/** The drawing, from plain props — also what `/dev/questions-lab` renders. */
export function QuestionsSendBody({
  threadId,
  coupleName,
  asked,
  sentAt,
  answered,
  quietWhenEmpty = false,
}: {
  threadId: string;
  coupleName: string;
  asked: readonly Pick<VendorQuestion, 'question_id' | 'prompt'>[];
  sentAt: string | null;
  /** null = the answers could not be read; never drawn as "0 answered". */
  answered: number | null;
  quietWhenEmpty?: boolean;
}) {
  if (asked.length === 0) {
    if (quietWhenEmpty) return null;
    return (
      <TemplateEmpty data="questions">
        You have no questions yet.{' '}
        <Link href="/vendor-dashboard/activities#questions" className="font-semibold text-sn-accent underline-offset-4 hover:underline">
          Write your questions
        </Link>{' '}
        once — then send them to every client from here.
      </TemplateEmpty>
    );
  }
  const status = sentAt
    ? `Sent ${dayMonth(manilaDayKey(sentAt))}${answered === null ? '' : ` · ${formatCount(answered)} of ${formatCount(asked.length)} answered`}`
    : 'Not sent yet';
  return (
    <div className="space-y-3">
      <p className="text-[13px] text-[color:var(--m-slate-2)]">
        {formatCount(asked.length)} question{asked.length === 1 ? '' : 's'} · {status}
      </p>
      <ol className="divide-y divide-[color:var(--m-line)]">
        {asked.map((q, i) => (
          <li key={q.question_id} className="flex gap-2 py-2 text-[14px] leading-snug text-ink">
            <span className="w-5 shrink-0 text-[color:var(--m-slate-2)]">{i + 1}.</span>
            <span className="min-w-0 flex-1">{q.prompt}</span>
          </li>
        ))}
      </ol>
      <SendQuestionsButton threadId={threadId} coupleName={coupleName} alreadySent={Boolean(sentAt)} />
    </div>
  );
}
