'use client';

/**
 * 📰 THE DESK'S BUTTONS (owner 8 Dec 2026). Each posts one intent to the one action and stays on the card: a press that
 * saved says so in a toast and moves on; one that did not says it ON the card, with Try again, and nothing is closed.
 *
 *  · `DeskButton`   — one press (Show it · Leave it up · Escalate · Put it back).
 *  · `TakeDown`     — asks once, with the reason the writer is told (required), and what will happen.
 */
import { useId, useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, Eye, EyeOff, Flag, RotateCw, Undo2, X } from 'lucide-react';

import { ActionButton, type ActionTone } from '@/components/action-button';
import { Sheet } from '@/app/_components/sheet';
import { ChosenRow, FormRows } from '@/app/_components/form-row';
import { useToast } from '@/app/_components/toast/toast-provider';
import { markLeaving } from '@/lib/use-back-closes';
import { TAKEDOWN_REASONS } from '@/lib/article-moderation';
import { NO_ANSWER, type DeskAct, type DeskIntent } from '@/lib/articles-desk-acts';

const ICONS = { show: Eye, check: Check, flag: Flag, undo: Undo2 } as const;

/** Run one press. `after` closes what is open; `next` is the address the desk moves to once it saved. */
export function useDeskPress(act: DeskAct, next: string | null) {
  const router = useRouter();
  const toast = useToast();
  const [busy, start] = useTransition();
  const [problem, setProblem] = useState<string | null>(null);
  const press = (fields: Record<string, string>, after?: () => void) => {
    if (busy) return;
    setProblem(null);
    start(async () => {
      const fd = new FormData();
      for (const [k, v] of Object.entries(fields)) fd.set(k, v);
      let answer;
      try {
        answer = await act(fd);
      } catch {
        setProblem(NO_ANSWER);
        return;
      }
      if (!answer.ok) {
        setProblem(answer.message);
        return;
      }
      toast.success(answer.message);
      if (next) {
        // The sheets are closing because the page moves on: they must not step Back over it.
        markLeaving();
        after?.();
        router.replace(next, { scroll: false });
      } else after?.(); // the action's own revalidatePath redraws this card
    });
  };
  return { busy, problem, press };
}

export function Problem({ words, again }: { words: string; again: () => void }) {
  return (
    <div role="alert" className="flex w-full flex-wrap items-center gap-2 text-sn-base text-ink" data-desk-problem="">
      <span className="min-w-0 flex-1 basis-52">{words}</span>
      <ActionButton tone="warn" icon={RotateCw} label="Try again" onClick={again} />
    </div>
  );
}

export function DeskButton({
  act,
  intent,
  fields,
  label,
  working,
  icon,
  tone,
  main = false,
  quiet = false,
  next,
}: {
  act: DeskAct;
  intent: Exclude<DeskIntent, 'take_down' | 'save_limit' | 'save_article'>;
  fields: Readonly<Record<string, string>>;
  label: string;
  working: string;
  icon: keyof typeof ICONS;
  tone: ActionTone;
  main?: boolean;
  quiet?: boolean;
  /** Where the desk goes once it saved. Absent: the same card, read again. */
  next?: string;
}) {
  const { busy, problem, press } = useDeskPress(act, next ?? null);
  const go = () => press({ ...fields, intent });
  return problem ? (
    <Problem words={problem} again={go} />
  ) : (
    <ActionButton tone={tone} icon={ICONS[icon]} label={label} main={main} quiet={quiet} busy={busy ? working : null} onClick={go} data-desk-act={intent} />
  );
}

export function TakeDown({
  act,
  kind,
  id,
  words,
  initialReason = null,
  repliesStay,
  next,
  label = 'Take it down',
  over = false,
}: {
  act: DeskAct;
  kind: 'article' | 'comment';
  id: string;
  /** What is coming down, quoted, so the question is never asked about the wrong one. */
  words: string;
  /** The reason a report was filed as; null = the admin picks one. */
  initialReason?: string | null;
  /** The line about what stays, and it is true for this one. */
  repliesStay: ReactNode;
  next?: string;
  label?: string;
  over?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string | null>(initialReason);
  const [asked, setAsked] = useState(false);
  const titleId = useId();
  const { busy, problem, press } = useDeskPress(act, next ?? null);
  const go = () => {
    if (!reason) {
      setAsked(true);
      return;
    }
    press({ intent: 'take_down', kind, id, reason }, () => setOpen(false));
  };
  const what = kind === 'article' ? 'article' : 'comment';
  return (
    <>
      <ActionButton tone="neutral" icon={EyeOff} label={label} name={`${label}: ${words.slice(0, 60)}`} onClick={() => setOpen(true)} data-desk-act="take_down" />
      <Sheet open={open} onClose={() => (busy ? undefined : setOpen(false))} labelledById={titleId} over={over}>
        <div className="flex flex-col gap-4 p-5" data-take-down={what}>
          <h2 id={titleId} className="pr-12 text-sn-xl font-semibold text-ink">
            Take this {what} down?
          </h2>
          <p className="line-clamp-3 text-sn-base text-ink/70">“{words}”</p>
          <FormRows data="take-down-reason">
            <ChosenRow
              name="Reason"
              line={asked && !reason ? <span className="font-semibold text-danger-700">Pick a reason. The writer is told it.</span> : null}
              value={reason}
              options={TAKEDOWN_REASONS.map((r) => ({ key: r.key, label: r.label }))}
              onPick={setReason}
              buttonText={reason ? undefined : 'Pick a reason'}
              data="take-down-reason"
            />
          </FormRows>
          <div className="space-y-1.5 text-sn-base text-ink">
            <p className="text-sn-md font-semibold text-ink/70">What happens</p>
            <Happens>It leaves Articles, Google and AI answers.</Happens>
            {repliesStay}
            <p className="flex items-start gap-2">
              <ArrowRight aria-hidden className="mt-0.5 h-4 w-4 flex-none text-ink/60" />
              The writer is told, with the reason.
            </p>
          </div>
          {problem ? <Problem words={problem} again={go} /> : null}
          <div className="grid grid-cols-2 gap-2">
            <ActionButton tone="neutral" icon={X} label="Cancel" onClick={() => setOpen(false)} disabled={busy} className="w-full" />
            <ActionButton tone="danger" main icon={EyeOff} label="Take it down" busy={busy ? 'Taking it down…' : null} onClick={go} className="w-full" data-desk-act="take_down_yes" />
          </div>
          <p className="text-sn-sm text-ink/70">Written to the Admin log with your name.</p>
        </div>
      </Sheet>
    </>
  );
}

export function Happens({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2">
      <Check aria-hidden className="mt-0.5 h-4 w-4 flex-none text-ink/60" />
      <span>{children}</span>
    </p>
  );
}
