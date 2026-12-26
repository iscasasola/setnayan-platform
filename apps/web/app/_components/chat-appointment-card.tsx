'use client';

// In-thread appointment card (negotiation Phase 1) — now rendered as a
// structured information card (NegotiationCardShell) rather than a bubble. The
// COUNTERPARTY gets accept / propose-new-time / decline (backed by the existing
// respondAppointment single-winner machine); the proposer sees the status.

import { ScheduleDayDoor } from '@/app/vendor-dashboard/clients/[eventId]/_components/schedule-day-door';
import { manilaDayAndTime } from '@/lib/schedule-days';
import { useState } from 'react';
import { respondAppointment } from './appointments-actions';
import { MEETING_MODE_LABEL, meetingModeOf, type AppointmentKind } from '@/lib/appointments';
import { parseVirtualLocation, virtualSummary } from '@/lib/virtual-meeting';
import { AppointmentJoin } from './appointment-join';
import { ProposeNewTimeForm } from './propose-new-time-form';
import { NegotiationCardShell, type NegRow, type NegStatusTone } from './negotiation-card-shell';
import { NotThroughForm } from '@/app/vendor-dashboard/_components/not-through-form';

export type ChatAppointmentData = {
  appointment_id: string;
  kind: AppointmentKind;
  label: string;
  /** In-person: the place. Virtual: `"jitsi|<link>"` (lib/virtual-meeting.ts). */
  location?: string | null;
  scheduled_at: string | null;
  status: 'proposed' | 'confirmed' | 'done' | 'cancelled';
  initiated_by: 'couple' | 'vendor' | null;
  /** A Virtual meeting's room: when it was first created (set once), or null. */
  room_created_at?: string | null;
};

type Props = {
  data: ChatAppointmentData;
  viewerRole: 'couple' | 'vendor';
  eventId: string;
  vendorProfileId: string;
  returnPath: string;
  eventDate: string | null;
  /** Staff who may not answer for the shop see no button. */
  canAnswer?: boolean;
};

function formatWhen(iso: string | null): string {
  if (!iso) return 'time to be set';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'time to be set';
  return new Intl.DateTimeFormat('en-PH', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Manila',
  }).format(d);
}

const STATUS: Record<ChatAppointmentData['status'], { tone: NegStatusTone; label: string }> = {
  proposed: { tone: 'awaiting', label: 'Awaiting' },
  confirmed: { tone: 'agreed', label: 'Confirmed' },
  done: { tone: 'agreed', label: 'Done' },
  cancelled: { tone: 'declined', label: 'Declined' },
};

export function ChatAppointmentCard({
  data,
  viewerRole,
  eventId,
  vendorProfileId,
  returnPath,
  eventDate,
  canAnswer = true,
}: Props) {
  const [reviseOpen, setReviseOpen] = useState(false);
  const isProposer = data.initiated_by === viewerRole;
  const canAct = canAnswer && data.status === 'proposed' && !isProposer;
  const st = STATUS[data.status];
  const isVirtual = meetingModeOf(data.kind) === 'virtual';
  const live = data.status === 'proposed' || data.status === 'confirmed';

  const rows: NegRow[] = [
    {
      label: 'When',
      // 📅 Owner 18 Nov 2026: on the supplier's side a meeting's date opens this client's Schedule on that day.
      value:
        viewerRole === 'vendor' ? (
          <ScheduleDayDoor eventId={eventId} day={manilaDayAndTime(data.scheduled_at)?.day ?? null}>
            {formatWhen(data.scheduled_at)}
          </ScheduleDayDoor>
        ) : (
          formatWhen(data.scheduled_at)
        ),
    },
    {
      label: 'Format',
      value: isVirtual
        ? virtualSummary(parseVirtualLocation(data.location ?? null))
        : MEETING_MODE_LABEL.in_person,
    },
    {
      label: 'Requested by',
      value: isProposer ? 'You' : viewerRole === 'couple' ? 'The supplier' : 'The couple',
    },
  ];

  const hidden = (
    <>
      <input type="hidden" name="appointment_id" value={data.appointment_id} />
      <input type="hidden" name="event_id" value={eventId} />
      <input type="hidden" name="vendor_profile_id" value={vendorProfileId} />
      <input type="hidden" name="return_path" value={returnPath} />
      <input type="hidden" name="label" value={data.label} />
    </>
  );

  // A Virtual meeting's hand-off — the proposer's own app, never an in-app call.
  const access =
    isVirtual && live ? (
      <AppointmentJoin
        appointmentId={data.appointment_id}
        location={data.location ?? null}
        scheduledAt={data.scheduled_at}
        confirmed={data.status === 'confirmed'}
        isProposer={isProposer}
        roomCreatedAt={data.room_created_at ?? null}
        returnPath={returnPath}
      />
    ) : null;

  const actions = canAct ? (
    <>
      <NotThroughForm action={respondAppointment}>
        {hidden}
        <input type="hidden" name="decision" value="confirm" />
        <button className="inline-flex h-9 items-center rounded-lg bg-mulberry px-3.5 text-sm font-medium text-cream hover:bg-mulberry-600">
          Accept
        </button>
      </NotThroughForm>
      <button
        type="button"
        onClick={() => setReviseOpen((v) => !v)}
        className="inline-flex h-9 items-center rounded-lg border border-ink/20 px-3.5 text-sm font-medium text-ink/75 hover:bg-ink/[0.04]"
      >
        Propose new time
      </button>
      <NotThroughForm action={respondAppointment}>
        {hidden}
        <input type="hidden" name="decision" value="decline" />
        <button className="inline-flex h-9 items-center rounded-lg border border-ink/15 px-3.5 text-sm font-medium text-terracotta hover:bg-terracotta/5">
          Decline
        </button>
      </NotThroughForm>
      {reviseOpen ? (
        <ProposeNewTimeForm
          hidden={hidden}
          eventDate={eventDate}
          fieldClassName="input-field h-9 text-sm"
          submit={
            <button className="inline-flex h-9 items-center self-start rounded-lg bg-mulberry px-3.5 text-sm font-medium text-cream hover:bg-mulberry-600">
              Send new time
            </button>
          }
        />
      ) : null}
    </>
  ) : null;

  return (
    <NegotiationCardShell
      type="schedule"
      title={data.label}
      statusTone={st.tone}
      statusLabel={st.label}
      rows={rows}
      footer={
        access || actions ? (
          <>
            {access}
            {actions}
          </>
        ) : null
      }
    />
  );
}
