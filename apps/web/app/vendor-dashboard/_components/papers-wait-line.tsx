import { Hourglass } from 'lucide-react';
import type { FirstStepsRail } from '@/lib/vendor-first-steps';

/**
 * 🎫 THE WAIT, SAID ON TODAY. The papers are sent and a person at Setnayan checks them: the shop's place in line, in the
 * words its papers page uses (`queueLine`). Not a task and not pressable, so it is a line and not counted in "N things to
 * do". Nothing waiting draws nothing.
 */
export function PapersWaitLine({ rail }: { rail: FirstStepsRail | null }) {
  const papers = rail?.steps.find((s) => s.key === 'documents');
  if (papers?.state !== 'waiting') return null;
  return (
    <div className="mb-3 flex items-start gap-3 border-b border-ink/10 py-3" data-papers-wait="">
      <Hourglass aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--m-slate-2)]" strokeWidth={1.75} />
      <div className="min-w-0">
        <p className="text-sn-md font-semibold text-ink">Your papers are in</p>
        <p className="mt-0.5 text-sn-sm text-[color:var(--m-slate-2)]">{papers.body}</p>
      </div>
    </div>
  );
}
