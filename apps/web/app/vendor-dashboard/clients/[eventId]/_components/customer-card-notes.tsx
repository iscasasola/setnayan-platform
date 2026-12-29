import { Check, Clock3, Lock, RotateCcw, Trash2 } from 'lucide-react';
import { AskSubmit } from '@/app/_components/ask-submit';
import { SubmitButton } from '@/app/_components/submit-button';
import { createClientNote, toggleClientNoteDone, deleteClientNote } from '../actions';
import { StayForm } from '@/app/_components/stay-form';
import { manilaTodayISO } from '@/lib/event-board';
import { MANILA_TZ } from '@/lib/manila-clock';

/**
 * Private, team-shared CRM notes on the Customer Card's Activity tab.
 *
 * Backed by vendor_client_notes (vendor-org-only RLS — off-limits to couples
 * and to Setnayan HQ admins). Plain <form> + server actions so the whole card
 * stays a server component. Every note carries a lock affordance ("Only your
 * team sees this"); an optional remind date drives a follow-up chip.
 */

export type ClientNote = {
  note_id: string;
  body: string;
  remind_at: string | null;
  done_at: string | null;
  author_user_id: string;
  author_label: string | null;
  /** Theirs, or the reader is the shop's owner or a Shop Manager: only then is there a Done or a Delete. */
  may_change?: boolean;
  created_at: string;
};

function fmtNoteDate(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: MANILA_TZ,
  });
}

function fmtRemind(iso: string): string {
  // remind_at is a bare DATE — render without TZ drift.
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function ClientNotes({
  eventId,
  notes,
  failed = false,
  clientNoun = 'client',
}: {
  eventId: string;
  notes: ClientNote[];
  /** A note write was refused (`?note=error`) — said, never silent. */
  failed?: boolean;
  /** 🔤 The event kind's word (`readClientNoun`: "celebrant" on a debut). Unknown → "client", never "couple". */
  clientNoun?: string;
}) {
  const today = manilaTodayISO(); // Manila's day — a reminder for today is due from midnight here, not from 8am
  return (
    <div className="space-y-3">
      {failed ? (
        <p role="alert" className="text-sm text-terracotta-700" data-note-failed="">
          Couldn’t save that — try again.
        </p>
      ) : null}
      {notes.map((n) => {
        const overdue = !n.done_at && n.remind_at != null && n.remind_at <= today;
        return (
          <div
            key={n.note_id}
            // 📐 Design template rules 2 · 11: a note is a hairline row; a due follow-up wears the gold edge, an overdue
            // one the red edge — the edge is the only colour on the row.
            className={`border-b border-ink/10 py-3 ${
              n.done_at ? '' : overdue ? 'border-l-4 border-l-danger-600 pl-3' : n.remind_at ? 'border-l-4 border-l-gold pl-3' : ''
            }`}
          >
            <div className="flex items-center gap-1.5 text-[13px] font-semibold text-ink/70">
              <Lock aria-hidden className="h-3 w-3" strokeWidth={2} />
              {n.remind_at && !n.done_at ? (
                <span className={overdue ? 'text-warn-900' : 'text-ink/70'}>
                  Follow-up · {fmtRemind(n.remind_at)}
                </span>
              ) : (
                <span>Only your team sees this</span>
              )}
            </div>
            <p
              className={`mt-1.5 whitespace-pre-wrap text-sm ${
                n.done_at ? 'text-ink/70 line-through' : 'text-ink'
              }`}
            >
              {n.body}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink/70">
              <span>
                {n.author_label ?? 'Your team'} · {fmtNoteDate(n.created_at)}
              </span>
              {n.may_change === false ? null : (
              <>
              <StayForm door="supClients.toggleClientNoteDone" action={toggleClientNoteDone}>
                <input type="hidden" name="event_id" value={eventId} />
                <input type="hidden" name="note_id" value={n.note_id} />
                <input type="hidden" name="done" value={n.done_at ? '0' : '1'} />
                <SubmitButton
                  pendingLabel="Saving…"
                  className="inline-flex min-h-11 items-center gap-1 font-medium text-ink/70 hover:text-ink"
                >
                  {n.done_at ? (
                    <>
                      <RotateCcw aria-hidden className="h-3 w-3" /> Reopen
                    </>
                  ) : (
                    <>
                      <Check aria-hidden className="h-3 w-3" /> Mark done
                    </>
                  )}
                </SubmitButton>
              </StayForm>
              <StayForm door="supClients.deleteClientNote" action={deleteClientNote}>
                <input type="hidden" name="event_id" value={eventId} />
                <input type="hidden" name="note_id" value={n.note_id} />
                <SubmitButton
                  pendingLabel="Removing…"
                  className="inline-flex min-h-11 items-center gap-1 font-medium text-ink/70 hover:text-danger-700"
                >
                  <Trash2 aria-hidden className="h-3 w-3" /> Delete
                </SubmitButton>
              </StayForm>
              </>
              )}
            </div>
          </div>
        );
      })}

      {/* Composer — textarea + optional remind date, plain form + server action. */}
      <StayForm
        door="supClients.createClientNote"
        action={createClientNote}
        className="pt-3"
      >
        <input type="hidden" name="event_id" value={eventId} />
        <div className="mb-2 flex items-center gap-1.5 text-xs text-ink/70">
          <Lock aria-hidden className="h-3 w-3 text-terracotta" strokeWidth={2} /> Private note —
          only your team sees this.
        </div>
        <textarea
          name="body"
          required
          maxLength={2000}
          rows={2}
          placeholder={`Add a note about this ${clientNoun}…`}
          className="w-full resize-y rounded-lg border border-ink/15 bg-raised px-3 py-2 text-sm text-ink focus:border-terracotta focus:outline-none focus:ring-1 focus:ring-terracotta"
        />
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs text-ink/70">
            <Clock3 aria-hidden className="h-3.5 w-3.5 text-ink/70" /> Remind me
            <input
              type="date"
              name="remind_at"
              className="h-11 rounded-lg border border-ink/15 bg-raised px-3 text-[13px] text-ink focus:border-terracotta focus:outline-none"
            />
          </label>
          <AskSubmit tone="brand" icon={<Check aria-hidden className="h-4 w-4" />} label="Save note" pendingLabel="Saving…" className="ml-auto" />
        </div>
      </StayForm>
    </div>
  );
}
