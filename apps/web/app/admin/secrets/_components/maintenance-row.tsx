import { ExternalLink } from 'lucide-react';
import type { SecretDef } from '@/lib/secrets/rotation-registry';
import { STATUS_LABEL, type SecretStatus } from '@/lib/secrets/status';
import type { GuideBlock } from '@/lib/maintenance-guide';
import { actionButtonClass } from '@/components/action-button-class';
import { SubmitButton } from '@/app/_components/submit-button';
import { Fold } from '@/app/_components/fold';
import { MaintenanceGuide } from './maintenance-guide';
import { markRotated } from '../actions';

// One Renewals row on Admin › Maintenance (owner 13 Dec 2026: "keep it as simple as possible"). It shows only its
// name, a status dot, its due date, and "How to do this" — the row's docs/maintenance guide — plus "Mark done" (the
// page's existing markRotated, no new action) and, on the Apple row only, "Run it in GitHub Actions". The secrets
// above keep their own rows (secret-row.tsx) as they were.

/** The dot's colour, by job: red = needs you, amber = coming up, green = fine, grey = no schedule. */
const DOT: Record<SecretStatus, string> = {
  ok: 'bg-success-600',
  'due-soon': 'bg-warn-500',
  overdue: 'bg-danger-600',
  unknown: 'bg-danger-600',
  failed: 'bg-danger-600',
  manual: 'bg-ink/30',
};

export function MaintenanceRow({
  def,
  status,
  due,
  note,
  guide,
}: {
  def: SecretDef;
  status: SecretStatus;
  /** "Due 12 May 2027" · "From 18 Dec 2026" · "Done …" · "No date recorded" (lib/secrets/status.ts › dueLabel). */
  due: string;
  /** The recorded note — shown when the last run failed, so the reason (and its run link) is one tap away. */
  note: string | null;
  guide: { ok: true; blocks: GuideBlock[] } | { ok: false; file: string } | null;
}) {
  return (
    <li data-maintenance-row={def.id} data-status={status}>
      <Fold
        anchor={def.id}
        data={`maintenance-${def.id}`}
        title={def.label}
        summary={due}
        aside={
          <span className="inline-flex items-center gap-sn-1 text-sn-sm text-ink">
            <span aria-hidden className={`inline-block h-2 w-2 shrink-0 rounded-full ${DOT[status]}`} />
            {STATUS_LABEL[status]}
          </span>
        }
      >
        <div className="space-y-3 pb-3">
          {status === 'failed' && note ? (
            <p role="alert" className="text-sn-base text-danger-700">
              {note}
            </p>
          ) : null}

          {def.runUrl ? (
            <a
              href={def.runUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={actionButtonClass('brand', { main: true })}
              data-maintenance-run=""
            >
              <ExternalLink aria-hidden className="h-4 w-4" />
              Run it in GitHub Actions
            </a>
          ) : null}

          <section aria-label="How to do this">
            <h3 className="pb-1 text-sn-15 font-semibold text-ink">How to do this</h3>
            {guide ? <MaintenanceGuide read={guide} /> : null}
          </section>

          <form action={markRotated} className="border-t border-[color:var(--m-line)] pt-3">
            <input type="hidden" name="secret_id" value={def.id} />
            <SubmitButton pendingLabel="Recording…" className={actionButtonClass(def.runUrl ? 'neutral' : 'ok')}>
              Mark done
            </SubmitButton>
          </form>
        </div>
      </Fold>
    </li>
  );
}
