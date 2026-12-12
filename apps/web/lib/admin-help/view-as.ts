/**
 * 👁 ADMIN "VIEW AS" — the pure half (owner 11 Dec 2026, specs DECISION_LOG "ADMIN FIND AND HELP ANYONE" rulings
 * 8 · 14 · 26 and "VIEW-AS LASTS 30 MINUTES"; drawing PR #8983 boards person / supplier / event, "View as · start" and
 * "View as · running").
 *
 * Read-only, timed, logged, a reason required, the person told by email (a host view: BOTH hosts told; one event only).
 * The minutes are the owner's number in `platform_settings.admin_view_as_minutes`, read by `fetchAdminViewAsMinutes`
 * — never typed here.
 *
 *   person   → `/admin/users/[userId]/view-as`        a read-only admin page (no sign-in as them, ever)
 *   supplier → `/admin/vendors/[vendorProfileId]/view-as`  the same, for one shop
 *   host     → `/dashboard/[eventId]`                 a LIMITED HELPER seat on that one event (`role_subtype` 'viewer',
 *              every area 'view'): the database's `lh_ro_*` refusals and every action's `refuseLimitedHelper` keep
 *              it read-only; the event layout refuses it once its `invitation_expires_at` (= the session's end) passes.
 *
 * Pure: no imports with side effects, so the sheet, the bar, the pages and the tests can all read it.
 */
import { DELEGATE_AREAS, type DelegateArea, type ModeratorPermissions } from '@/lib/delegate-areas';

export type ViewAsKind = 'person' | 'supplier' | 'host';
export const VIEW_AS_KINDS: readonly ViewAsKind[] = ['person', 'supplier', 'host'] as const;
export function isViewAsKind(v: unknown): v is ViewAsKind {
  return typeof v === 'string' && (VIEW_AS_KINDS as readonly string[]).includes(v);
}

export const VIEW_AS_OPS = { start: 'viewas.start', end: 'viewas.end' } as const;

/** How a session ended (the `ended_how` CHECK of `admin_view_as_sessions`). */
export type ViewAsEndedHow = 'end' | 'timeout' | 'replaced';

// ── the support seat (host) ─────────────────────────────────────────────────

/** The seat's kind: the shipped limited helper — the one kind the database refuses every write from. */
export const SUPPORT_SEAT_ROLE = 'viewer';
/**
 * The name the support seat carries. The event layout recognises a support seat by THIS label (+ role 'viewer'), never
 * by an expiry alone: an ordinary helper invited by link keeps its 7-day `invitation_expires_at` after accepting, and
 * must not be locked out when that date passes.
 */
export const SUPPORT_SEAT_LABEL = 'Setnayan support (view only)';
export const SUPPORT_SEAT_REMOVAL = { end: 'admin_view_as_ended', timeout: 'admin_view_as_timeout', replaced: 'admin_view_as_replaced' } as const;

/** A view-only helper's grant, every area 'view' and nothing else (the shape `setGuestAccess` gives a limited helper). */
export function supportSeatPermissions(): ModeratorPermissions {
  const areas = Object.fromEntries(DELEGATE_AREAS.map((a) => [a, 'view' as const])) as Record<DelegateArea, 'view'>;
  return { edit_all: false, checkout: false, invite_hosts: false, remove_hosts: false, areas };
}

/** True when a permissions blob grants any write at all — a support seat that does is refused, never used. */
export function permissionsGrantAnyEdit(p: ModeratorPermissions | null | undefined): boolean {
  if (!p) return false;
  if (p.edit_all || p.checkout || p.invite_hosts || p.remove_hosts) return true;
  return Object.values(p.areas ?? {}).some((lvl) => lvl === 'edit');
}

export type SeatForGate = {
  role_subtype?: string | null;
  display_label?: string | null;
  invitation_expires_at?: string | null;
  permissions_json?: ModeratorPermissions | null;
};

/** Is this seat an admin's support seat? (The label is the mark; see `SUPPORT_SEAT_LABEL`.) */
export function isSupportSeat(seat: SeatForGate | null | undefined): boolean {
  return Boolean(seat) && seat!.display_label === SUPPORT_SEAT_LABEL;
}

/**
 * The event layout's question for a support seat: may it still open the event? Only while it is still a view-only
 * helper, has an end, and that end is in the future. Anything else (time ran out, no end written, a host changed its
 * kind or gave it an Edit area) is treated as NO seat. An ordinary seat always answers true here.
 */
export function supportSeatStillOpen(seat: SeatForGate | null | undefined, now: Date = new Date()): boolean {
  if (!seat || !isSupportSeat(seat)) return true;
  if (seat.role_subtype !== SUPPORT_SEAT_ROLE) return false;
  if (permissionsGrantAnyEdit(seat.permissions_json ?? null)) return false;
  const end = seat.invitation_expires_at ? Date.parse(seat.invitation_expires_at) : NaN;
  return Number.isFinite(end) && end > now.getTime();
}

// ── time ────────────────────────────────────────────────────────────────────

/** The owner's range (the column's CHECK). A number outside it is not used — the caller refuses to start. */
export const VIEW_AS_MINUTES_MIN = 5;
export const VIEW_AS_MINUTES_MAX = 240;
export function cleanViewAsMinutes(raw: unknown): number | null {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() ? Number(raw) : NaN;
  if (!Number.isInteger(n)) return null;
  return n >= VIEW_AS_MINUTES_MIN && n <= VIEW_AS_MINUTES_MAX ? n : null;
}

export function viewAsEndsAt(start: Date, minutes: number): Date {
  return new Date(start.getTime() + minutes * 60_000);
}

export function isSessionLive(row: { ends_at: string; ended_at: string | null }, now: Date = new Date()): boolean {
  if (row.ended_at) return false;
  const end = Date.parse(row.ends_at);
  return Number.isFinite(end) && end > now.getTime();
}

/** "12 minutes left" · "1 minute left" · "Less than a minute left" · "Time is up". */
export function timeLeftWords(endsAtIso: string, now: Date = new Date()): string {
  const ms = Date.parse(endsAtIso) - now.getTime();
  if (!Number.isFinite(ms) || ms <= 0) return 'Time is up';
  const min = Math.floor(ms / 60_000);
  if (min < 1) return 'Less than a minute left';
  return `${min} ${min === 1 ? 'minute' : 'minutes'} left`;
}

/** "ends 3:42 PM" in Manila time — the bar is drawn on the server, so it names the end, not a ticking count. */
export function endsAtWords(endsAtIso: string): string {
  const d = new Date(endsAtIso);
  if (!Number.isFinite(d.getTime())) return 'ends soon';
  const t = d.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' });
  return `ends ${t}`;
}

// ── where things are ────────────────────────────────────────────────────────

export function viewAsRecordPath(kind: ViewAsKind, targetId: string): string {
  if (kind === 'person') return `/admin/users/${targetId}`;
  if (kind === 'supplier') return `/admin/vendors/${targetId}`;
  return `/admin/events/${targetId}`;
}

/** Where a started session lands. Host = the hosts' own event dashboard, through the support seat. */
export function viewAsLandingPath(kind: ViewAsKind, targetId: string): string {
  if (kind === 'person') return `/admin/users/${targetId}/view-as`;
  if (kind === 'supplier') return `/admin/vendors/${targetId}/view-as`;
  return `/dashboard/${targetId}`;
}

/** The anchor on the record where the View as control sits (the notice prints there). */
export const VIEW_AS_ANCHOR = 'view-as';

// ── the confirm sheet's words (drawing: "View as · start") ──────────────────

export const VIEW_AS_REASONS: Readonly<Record<ViewAsKind, readonly string[]>> = {
  person: ['Asked for help', 'Checking a problem they reported', 'Checking an order or a payment'],
  supplier: ['Asked for help', 'Checking a problem they reported', 'Checking a booking or a payment'],
  host: ['Host asked for help', 'Checking a problem they reported', 'Checking a booking or a payment'],
};
export const VIEW_AS_OTHER_REASON = 'Other';

export type ViewAsSheetWords = { title: string; sees: string; ends: string; cannot: string; told: string };

export function viewAsSheetWords(kind: ViewAsKind, name: string, minutes: number | null): ViewAsSheetWords {
  const ends = minutes === null ? '' : `It ends by itself after ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`;
  if (kind === 'supplier') {
    return {
      title: `View as ${name}?`,
      sees: 'You see the supplier console as the owner sees it.',
      ends,
      cannot: 'You cannot reply, quote, edit or pay.',
      told: 'The owner is told by email, now.',
    };
  }
  if (kind === 'host') {
    return {
      title: 'View this event as its host?',
      sees: 'You see the hosts’ pages for this event only.',
      ends,
      cannot: 'You cannot change, send or pay anything.',
      told: 'Both hosts are told by email, now.',
    };
  }
  return {
    title: `View as ${name}?`,
    sees: 'You see what they see.',
    ends,
    cannot: 'You cannot change, send or pay anything.',
    told: `${name} is told by email, now.`,
  };
}

/** "Viewing as Maria Santos" · "Viewing as host · Carmina & Paolo". */
export function viewAsBarWho(kind: ViewAsKind, name: string): string {
  return kind === 'host' ? `Viewing as host · ${name}` : `Viewing as ${name}`;
}

// ── who is told ─────────────────────────────────────────────────────────────

export type ViewAsAudience = 'the_person' | 'the_shop_owner' | 'every_host';
export function viewAsAudience(kind: ViewAsKind): ViewAsAudience {
  return kind === 'person' ? 'the_person' : kind === 'supplier' ? 'the_shop_owner' : 'every_host';
}

/** The email. No link in it (nothing to press that could be faked); the reason is said as the admin wrote it. */
export function viewAsEmail(input: {
  kind: ViewAsKind;
  /** The person's name, the shop's name, or the event's name. */
  subjectName: string;
  reason: string;
  minutes: number;
}): { subject: string; text: string } {
  const { kind, subjectName, reason, minutes } = input;
  const what =
    kind === 'person'
      ? 'your Setnayan account'
      : kind === 'supplier'
        ? `the supplier console of ${subjectName}`
        : `the host pages of ${subjectName}`;
  return {
    subject:
      kind === 'host' ? `Setnayan support is viewing ${subjectName}` : kind === 'supplier' ? `Setnayan support is viewing ${subjectName}` : 'Setnayan support is viewing your account',
    text: [
      `A member of the Setnayan support team is viewing ${what} now.`,
      `Why: ${reason}`,
      `They can only look. They cannot change, send or pay anything.`,
      `It ends by itself within ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`,
      '',
      'If you did not ask for help, reply to this email and tell us.',
      '— Setnayan',
    ].join('\n'),
  };
}

// ── what the record page prints (never a raw code) ──────────────────────────

export const VIEW_AS_NOTICE: Readonly<Record<string, string>> = {
  viewas_ended: 'Viewing ended.',
  viewas_timed_out: 'The viewing time ran out.',
};

export const VIEW_AS_ERROR: Readonly<Record<string, string>> = {
  viewas_refused: 'Your admin access does not include Help & messages.',
  viewas_bad_request: 'That request was not complete. Try again from the record.',
  viewas_no_reason: 'Say why you are viewing (3 to 300 characters).',
  viewas_minutes_unread: 'Couldn’t read the time limit from settings, so viewing did not start. Try again.',
  viewas_target_missing: 'That record could not be found.',
  viewas_target_unread: 'Couldn’t read that record, so viewing did not start. Try again.',
  viewas_no_owner: 'This shop has no owner account to tell, so viewing did not start.',
  viewas_already_on_event: 'You already have a place on this event, so you cannot view it as its host from this account.',
  viewas_seat_failed: 'Couldn’t open the view-only seat, so viewing did not start. Try again.',
  viewas_failed: 'Couldn’t start viewing. Try again.',
  viewas_end_failed: 'Couldn’t end viewing. Try again.',
  viewas_none_live: 'There was no viewing to end.',
};

export function viewAsNoticeWords(code: string | null | undefined): string | null {
  return code ? (VIEW_AS_NOTICE[code] ?? null) : null;
}
export function viewAsErrorWords(code: string | null | undefined): string | null {
  return code ? (VIEW_AS_ERROR[code] ?? null) : null;
}
