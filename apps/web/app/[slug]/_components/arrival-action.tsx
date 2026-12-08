import Link from 'next/link';
import { Maximize2 } from 'lucide-react';
import type { ArrivalAction } from '@/lib/arrival-action';
import type { stubStrip } from '@/lib/claim-stubs';
import { StubStrip } from './claim-stub-ticket';

/**
 * The one accented control, directly under the mark.
 *
 * Renders nothing when the resolver has nothing specific to say — an anonymous
 * reader keeps the page's existing public call to action instead of meeting a
 * second, weaker one.
 *
 * ☝ EXACTLY ONE CONTROL (owner 2026-10-03, "too many buttons"). The quiet
 * "Change" that stood beside the status opened the same sheet as the status
 * itself, so it went — `each-guest-page-has-one-main-action.test.ts`.
 */
/**
 * 🎫 THE TICKET STRIP (owner 2026-12-07, Q1; drawing `qr_ticket_and_event_day_2026-12-07_fable.html` C2): on the day,
 * Live opens on who you are and where you sit, over the one button that opens your ticket. The full ticket stays on
 * Me (ruled 2026-09-30); the strip draws no second QR (owner 2026-09-21, "they serve the same purpose") — its button
 * goes to the one code, which Me keeps offline.
 */
export type TicketStrip = {
  /** The guest's own name, as the ticket prints it. */
  name: string;
  /** The table's own label ("Table 7", "Ninong's table"; a bare "7" reads "Table 7"), or null when none is set. */
  table: string | null;
  /** The seat read failed: "Couldn't read your table", never a blank that looks like "no table". */
  tableUnreadable: boolean;
  /** The extra seats this guest brings (`plusOneSeats`): "1 + 1". 0 draws nothing. */
  extraSeats: number;
};

/** The strip's second line: table · party. Null when there is nothing true to say. */
export function ticketStripLine(strip: TicketStrip): string | null {
  const parts: string[] = [];
  if (strip.tableUnreadable && !strip.table?.trim()) parts.push('Couldn’t read your table');
  else if (strip.table?.trim()) parts.push(/^\d+$/.test(strip.table.trim()) ? `Table ${strip.table.trim()}` : strip.table.trim());
  if (strip.extraSeats > 0) parts.push(`1 + ${strip.extraSeats}`);
  return parts.length > 0 ? parts.join(' · ') : null;
}

/** 🎫 The stubs' tear-off strip for the guest's ticket (`stubStrip`) and where a press lands (Your stubs). */
export type TicketStubStrip = { strip: NonNullable<ReturnType<typeof stubStrip>>; href: string };

export function ArrivalActionRow({
  action,
  landed = false,
  strip = null,
  stubs = null,
}: {
  action: ArrivalAction | null;
  /** The guest has JUST replied (the page's rsvp flash). The words fade in
   *  place so they see their answer land — ARRIVAL-S7 movement 3. */
  landed?: boolean;
  /** 🎫 The day's ticket strip — given only on the day, to a guest with a pass. */
  strip?: TicketStrip | null;
  /**
   * 🎟 THE STUBS ON THE TICKET (owner 2026-12-08, tickets drawing frame E): with stubs, the name, table and "Show my QR"
   * sit on a ticket and the stubs' strip hangs under its tear line — still one main button, still no second QR. No
   * stubs (null): the ticket looks as it does today.
   */
  stubs?: TicketStubStrip | null;
}) {
  if (!action) return null;

  if (strip && action.kind === 'day-of') {
    const line = ticketStripLine(strip);
    const who = (
      <>
        <div className="flex flex-col text-left">
          <b className="font-pahina text-sn-3xl font-medium leading-tight text-ink">{strip.name}</b>
          {line ? (
            <span data-ticket-strip-line="" className="text-sn-md text-ink/70">
              {line}
            </span>
          ) : null}
        </div>
        <Link
          href={action.href}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-mulberry px-7 text-sm font-semibold tracking-wide text-cream transition-colors hover:bg-mulberry-600"
        >
          <Maximize2 aria-hidden className="h-4 w-4" />
          <span>{action.label}</span>
        </Link>
      </>
    );
    return (
      <div
        data-arrival-action={action.kind}
        data-ticket-strip=""
        data-motion="arrive-action"
        data-pahina-first-screen=""
        className={stubs ? 'st-vt pt-2' : 'flex flex-col gap-3 pt-2'}
      >
        {stubs ? (
          <>
            <div className="st-vt-body">{who}</div>
            <StubStrip strip={stubs.strip} href={stubs.href} />
          </>
        ) : (
          who
        )}
      </div>
    );
  }

  return (
    <div
      data-arrival-action={action.kind}
      data-motion="arrive-action"
      data-pahina-first-screen=""
      className="flex flex-col items-center gap-3 pt-2 text-center"
    >
      <Link
        href={action.href}
        className="inline-flex min-h-[48px] items-center justify-center rounded-lg bg-mulberry px-7 text-sm font-semibold tracking-wide text-cream transition-colors hover:bg-mulberry-600"
      >
        <span data-motion={landed ? 'label-land' : undefined}>{action.label}</span>
      </Link>
      {action.note ? <p className="max-w-prose text-xs text-ink/70">{action.note}</p> : null}
    </div>
  );
}
