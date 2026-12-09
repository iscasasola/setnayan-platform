/**
 * Coordinator P3 — day-of broadcast + email call-times, PURE core
 * (Coordinator_Role_Feature_Spec_2026-07-18 §P3).
 *
 * No 'server-only', no DB/email runtime imports — unit-testable under
 * `tsx --test` (same split as save-the-date-emails-core.ts). The server halves
 * live in lib/coordinator-broadcasts-server.ts (reads + authority probe) and
 * app/dashboard/[eventId]/_actions/day-of-broadcast.ts (writes + sends).
 *
 * This module owns:
 *   1. (The activation gate moved to the admin Data Privacy control board —
 *      `coordinator_day_of_broadcast`, read server-side in
 *      coordinator-broadcasts-server.ts; this pure module can't read it.)
 *   2. Broadcast body validation (`validateBroadcastBody`) — mirrors the
 *      table's CHECK (1..500 chars) so bad input fails in-process, not in RLS.
 *   3. Call-time derivation (`deriveVendorCallTimes`) — per-vendor call time
 *      from the master run-of-show: the EARLIEST block each vendor is tagged
 *      responsible on (P2's responsible_vendor_ids lens, never a copy).
 *      Vendors with no tagged rows or no contact email simply drop out.
 *   4. Call-time email shaping (`buildCallTimeEmail`) — plain-text body in
 *      Asia/Manila wall-clock time. EMAIL-ONLY per the no-SMS V1 lock.
 */

import type { RosMetaMap } from '@/lib/schedule-ros';
import { isTimeTba } from '@/lib/schedule-chapters';

// P3 activation moved to the admin Data Privacy control board
// (`coordinator_day_of_broadcast`). This is a PURE core imported into client
// bundles (the day-of-mode cards), so it must NOT read the server-only control
// — isCoordinatorP3Enabled now lives in coordinator-broadcasts-server.ts.

// ───────────────────────────── broadcasts ─────────────────────────────

export const BROADCAST_MAX_LENGTH = 500;

export type BroadcastSenderRole = 'couple' | 'coordinator';

/** Who a guest's announcement card is from: the room's line (couple · coordinator) or a supplier's one-guest notice. */
export type AnnouncementFrom = BroadcastSenderRole | 'supplier';

/** `coordinator_broadcasts.sender_role` as a guest's card reads it — an unknown value is said as nobody in particular. */
export function announcementFromOf(senderRole: unknown): AnnouncementFrom | null {
  return senderRole === 'couple' || senderRole === 'coordinator' || senderRole === 'supplier' ? senderRole : null;
}

/**
 * 📣 WHO SAID IT, ON THE GUEST'S CARD (walk M1, 9 Dec 2026): a line the hosts sent read "From the coordinator". The
 * label names the sender the row records. Before the day every card reads "Announcement" (the calm look), and a
 * sender this card cannot name reads the same.
 * 🔒 app/[slug]/_components/day-of-announcement.test.ts
 */
export function announcementLabel(stage: 'before' | 'live', from: AnnouncementFrom | null): string {
  if (stage !== 'live') return 'Announcement';
  if (from === 'couple') return 'From the hosts';
  if (from === 'coordinator') return 'From the coordinator';
  if (from === 'supplier') return 'For you';
  return 'Announcement';
}

/**
 * WHEN A GUEST SEES THE ANNOUNCEMENT — owner ruling 2026-09-28 (DECISION_LOG
 * "OWNER ANSWERS — ANNOUNCEMENTS, PRINT COLUMNS…", item 1): *"an announcement
 * shows to guests as soon as it is sent"* — before the day at the top of their
 * Invitation/Event Hub, on the day at the top as before. This supersedes the
 * day-of-only window `day-of-announcement.test.ts` used to pin.
 *
 *   'before' — sent ahead of the day: shown, in the calm Invitation-stage look.
 *   'live'   — the day-of window: shown, in the day-of look, sticky.
 *   'after'  — the event has ended: HIDDEN. The conservative reading — "dinner
 *              is moving up 15 minutes" has no meaning the month after, and the
 *              Post Event stage has its own words (the recap). Showing the last
 *              operational line there would be the stale-haunting the old rule
 *              was written against.
 *
 * `ended` is `isFinishedEvent`'s verdict (lib/event-board.ts: the LAST day has
 * passed in the venue's calendar) — one definition of "over" in the product,
 * not a second one invented here. `phase` wins first so the live look holds
 * through the night after a reception, exactly as the day-of board does.
 */
export type AnnouncementStage = 'before' | 'live' | 'after';

export function announcementStage(
  phase: 'pre' | 'live' | 'post' | 'inactive',
  ended: boolean,
): AnnouncementStage {
  if (phase === 'live') return 'live';
  return ended ? 'after' : 'before';
}

/** The card's render shape — resolved server-side, passed as props (the
 *  day-of grid's existing read model: server fetch → props into cards). */
export type CoordinatorBroadcastItem = {
  broadcastId: string;
  body: string;
  senderRole: BroadcastSenderRole;
  createdAt: string;
};

/** Everything the day-of broadcast card needs, resolved server-side by the
 *  day-of page (the grid's existing read model: server fetch → props into
 *  cards). Absent prop = the card renders its pre-P3 stub. */
export type BroadcastCardData = {
  items: CoordinatorBroadcastItem[];
  /** Non-null = this viewer may compose (couple or schedule-'edit' delegate). */
  senderRole: BroadcastSenderRole | null;
  /** Vendors with a derivable call time (tagged rows + contact email). */
  callTimeCount: number;
  /** Resend configured? False renders the email button disabled with a hint. */
  emailConfigured: boolean;
  /**
   * FALSE when the broadcast-list read was refused — then `items` is `[]`
   * because nothing was read, and the card must not say "No broadcast yet"
   * (S41c, reads-are-honest).
   */
  broadcastsMeasured: boolean;
};

/**
 * Trim + length-check a broadcast body against the table's CHECK constraint.
 * Returns the normalized body, or an error string safe to surface in the UI.
 */
export function validateBroadcastBody(
  raw: unknown,
): { ok: true; body: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') return { ok: false, error: 'Write a message first.' };
  const body = raw.trim();
  if (body.length === 0) return { ok: false, error: 'Write a message first.' };
  if (body.length > BROADCAST_MAX_LENGTH) {
    return {
      ok: false,
      error: `Keep it under ${BROADCAST_MAX_LENGTH} characters — broadcasts are short updates.`,
    };
  }
  return { ok: true, body };
}

// ──────────────────────────── call-times ────────────────────────────

/** Minimal block shape the derivation needs — structural subset of
 *  ScheduleBlockRow, so tests need no full fixture. */
export type CallTimeBlock = {
  block_id: string;
  label: string;
  start_at: string;
  location: string | null;
  /** Migration 20271300482585 — a Time-TBA chapter: `start_at` is only its DAY at 00:00, so it gives no call time. */
  time_tba?: boolean | null;
};

/** Minimal event_vendors shape the derivation needs. */
export type CallTimeVendor = {
  vendor_id: string;
  vendor_name: string;
  contact_email: string | null;
};

export type VendorCallTime = {
  vendorId: string;
  vendorName: string;
  contactEmail: string;
  /** ISO start of the earliest block this vendor is tagged responsible on. */
  callTimeAt: string;
  blockLabel: string;
  location: string | null;
};

/**
 * 📅 THE ONE RULE FOR A SUPPLIER'S CALL TIME: the EARLIEST moment (top-level or part) they are tagged responsible on
 * (P2's `responsible_vendor_ids`). Owner 2026-10-27 — *"call times live in the Schedule"*: the moment is the only
 * source, and every reader (this file's emails, the Booked Team row's "Call time 8:00 AM · Ingress & setup")
 * asks THIS function, so no screen keeps a copy or a second rule. Null = they are on no moment yet. A Time-TBA chapter
 * is skipped — it has no call time (plan §3).
 */
export function earliestTaggedBlock<B extends Pick<CallTimeBlock, 'block_id' | 'start_at' | 'time_tba'>>(
  blocks: readonly B[],
  meta: RosMetaMap,
  eventVendorId: string,
): B | null {
  let earliest: B | null = null;
  for (const block of blocks) {
    // ⏰ "Chapter time TBA = no call time" (plan §3): its stored 00:00 is a placeholder DAY, never a 12:00 AM call.
    if (isTimeTba(block)) continue;
    if (!meta.get(block.block_id)?.responsible_vendor_ids.includes(eventVendorId)) continue;
    if (earliest === null || new Date(block.start_at).getTime() < new Date(earliest.start_at).getTime()) earliest = block;
  }
  return earliest;
}

/**
 * Derive each vendor's call time from the master run-of-show: the earliest
 * block (top-level or part) the vendor is tagged responsible on via P2's
 * `responsible_vendor_ids` lens. Deliberately conservative —
 *
 *   • vendors with NO tagged rows are excluded (no invented call times;
 *     tagging in the P2 responsible-party editor is the opt-in), and
 *   • vendors without a contact_email are excluded (nowhere to send).
 *
 * Result is sorted by call time, then vendor name — the order the emails go
 * out and the order any preview lists them.
 */
export function deriveVendorCallTimes(
  blocks: readonly CallTimeBlock[],
  meta: RosMetaMap,
  vendors: readonly CallTimeVendor[],
): VendorCallTime[] {
  const out: VendorCallTime[] = [];
  for (const vendor of vendors) {
    const email = vendor.contact_email?.trim();
    if (!email) continue;
    const earliest = earliestTaggedBlock(blocks, meta, vendor.vendor_id);
    if (!earliest) continue;
    out.push({
      vendorId: vendor.vendor_id,
      vendorName: vendor.vendor_name,
      contactEmail: email,
      callTimeAt: earliest.start_at,
      blockLabel: earliest.label,
      location: earliest.location,
    });
  }
  out.sort((a, b) => {
    const dt = new Date(a.callTimeAt).getTime() - new Date(b.callTimeAt).getTime();
    if (dt !== 0) return dt;
    return a.vendorName.localeCompare(b.vendorName);
  });
  return out;
}

/**
 * "Saturday, June 6 at 2:30 PM" — the time AS IT IS WRITTEN ON THE SCHEDULE.
 *
 * ── WHY THERE IS NO TIMEZONE CONVERSION HERE ────────────────────────────────
 * `callTimeAt` comes from `event_schedule_blocks.start_at`, which holds the
 * VENUE'S WALL CLOCK inside a UTC column — a 2 PM ceremony is stored as
 * `14:00Z`. It is not an instant, so converting it into a zone is not a
 * translation, it is a shift.
 *
 * This function used to force it through `timeZone: 'Asia/Manila'`, which added
 * eight hours to a value that was already Manila time. A 2 PM ceremony emailed
 * as **10:00 PM**, and a 9:45 PM send-off emailed as **5:45 AM the following
 * morning** — the wrong day as well as the wrong hour. The couple's own
 * schedule screen still read 2 PM, so nobody inside the app could see that the
 * email had gone out wrong. And an email cannot be corrected after sending.
 *
 * So: read the components exactly as stored and render them. The result is
 * timezone-independent by construction, which is also what makes it testable.
 */
export function formatCallTimePh(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso);
  if (!m) return '';
  const [, y, mo, d, hh, mi] = m;
  // Built as a UTC instant purely so Intl can name the weekday and month for
  // us; every field read back is forced to UTC, so the digits that come out are
  // exactly the digits that went in.
  const at = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(hh), Number(mi)));
  const day = at.toLocaleDateString('en-PH', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
  const time = at.toLocaleTimeString('en-PH', {
    timeZone: 'UTC',
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${day} at ${time}`;
}

export type CallTimeEmailContent = {
  to: string;
  subject: string;
  text: string;
};

/**
 * Shape one vendor's call-time email. Plain text only — the recipient is the
 * vendor's free-text contact_email (often not a Setnayan account), so there is
 * no meaningful in-app CTA to deep-link; plain text is the precedented shape
 * (sendVendorInviteEmail). Pure — the server action pairs it with sendEmail().
 */
export function buildCallTimeEmail(args: {
  callTime: VendorCallTime;
  eventDisplayName: string;
}): CallTimeEmailContent {
  const { callTime, eventDisplayName } = args;
  const when = formatCallTimePh(callTime.callTimeAt);
  const whereLine = callTime.location ? ` (${callTime.location})` : '';
  return {
    to: callTime.contactEmail,
    subject: `Call time for ${eventDisplayName}: ${when}`,
    text: [
      `Hi ${callTime.vendorName},`,
      ``,
      `Here's your call time for ${eventDisplayName}:`,
      ``,
      `${when}`,
      `Your part of the day: ${callTime.blockLabel}${whereLine}`,
      ``,
      `This was sent by the event's planning team via Setnayan. If anything changes on the day, they'll reach out again.`,
      ``,
      `—`,
      `Set na 'yan.`,
    ].join('\n'),
  };
}
