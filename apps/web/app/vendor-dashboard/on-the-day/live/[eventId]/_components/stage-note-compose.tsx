import { Megaphone } from 'lucide-react';

import { SubmitButton } from '@/app/_components/submit-button';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchEmceeRecipients } from '@/lib/stage-notes-recipients';
import { STAGE_NOTE_MAX, cannotGetNotes } from '@/lib/stage-notes';
import { withNoteReach } from '@/lib/stage-note-notice.server';
import { StageNoteSaid } from './stage-note-said';
import { sendStageNote } from './stage-notes-actions';
import { NotThroughForm } from '@/app/vendor-dashboard/_components/not-through-form';

/**
 * "Tell the host" — on the coordinator's floor console.
 *
 * Renders nothing when the event has no host booked. An always-present send box
 * addressed to nobody is a promise the product cannot keep, and on a live floor
 * a control that silently does nothing is worse than an absent one.
 *
 * One recipient per form. If a wedding somehow has two hosts, each gets their
 * own box rather than a picker — on a dark floor mid-service, a dropdown you
 * can mis-set is a way to send the wrong person an instruction.
 */
export async function StageNoteCompose({ eventId }: { eventId: string }) {
  const supabase = await createClient();
  const admin = createAdminClient();
  // The bookings admit this session only when the host shared Suppliers with it, and answer nothing, with no error, when
  // not. The note itself asks for the booked coordinator and no share (`event_stage_notes_event_insert`), so the same
  // question decides here: the booked coordinator's box is read by the server, anyone else's with their own session.
  const { data: coordinated, error } = await supabase.rpc('current_coordinator_booked_event_ids');
  if (error) console.error('[supabase-error] stage-note-compose.tsx · rpc:current_coordinator_booked_event_ids', error);
  const theirs = Array.isArray(coordinated) && (coordinated as unknown[]).includes(eventId);
  // The service-category half is read with the service-role client: `vendor_services` is only readable under RLS for
  // PUBLISHED shops, which would drop a booked supplier from the answer. See fetchEmceeRecipients.
  const booked = await fetchEmceeRecipients(theirs ? admin : supabase, eventId, admin);
  if (booked.length === 0) return null;
  const hosts = await withNoteReach(eventId, booked);

  return (
    <section className="space-y-3">
      <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[color:var(--m-slate-2)]">
        <Megaphone aria-hidden className="h-3.5 w-3.5 shrink-0 text-gild" strokeWidth={1.75} />
        Tell the host
      </h4>
      <p className="text-sm text-[color:var(--m-slate-2)]">
        They get a notice, and it stands on top of their event day page. They see it and nothing else of yours.
      </p>
      <StageNoteSaid only={['sent', 'sent_quiet', 'error']} />

      {hosts.map((h) => !h.open ? (
        <p key={h.vendorProfileId} className="text-sm text-[color:var(--m-slate-2)]" data-no-notes-yet="">{cannotGetNotes(h.name)}</p>
      ) : (
        <NotThroughForm key={h.vendorProfileId} action={sendStageNote} className="space-y-2">
          <input type="hidden" name="event_id" value={eventId} />
          <input
            type="hidden"
            name="recipient_vendor_profile_id"
            value={h.vendorProfileId}
          />
          <label className="sr-only" htmlFor={`note-${h.vendorProfileId}`}>
            Note to {h.name}
          </label>
          <textarea
            id={`note-${h.vendorProfileId}`}
            name="body"
            rows={2}
            maxLength={STAGE_NOTE_MAX}
            className="w-full rounded-lg border border-[color:var(--m-line)] bg-[color:var(--m-paper)] px-3 py-2 text-sm text-ink"
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-[color:var(--m-slate-2)]">To {h.name}</span>
            <SubmitButton
              pendingLabel="Sending…"
              className="ab ab-brand inline-flex min-h-11 items-center justify-center"
            >
              Send
            </SubmitButton>
          </div>
        </NotThroughForm>
      ))}
    </section>
  );
}
