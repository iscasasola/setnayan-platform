import { FACE_MODE_ERROR, FACE_MODE_NOTICE } from '@/lib/admin/face-mode-notices';
import { readEventTypeNames, type EventTypeName } from '@/lib/admin/event-type-names.server';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { after } from 'next/server';
import {
  Archive,
  BadgePercent,
  ArchiveRestore,
  Eye,
  Pencil,
  QrCode,
  RotateCw,
  ScanFace,
  Send,
  Trash2,
  Undo2,
  UserCheck,
} from 'lucide-react';
import { Badge } from '@/app/_components/badge';
import { ActionButton } from '@/components/action-button';
import {
  RecordBack,
  RecordEmpty,
  RecordFacts,
  RecordFold,
  RecordFolds,
  RecordHead,
  RecordRow,
  RecordRows,
  RecordSection,
} from '@/app/admin/_components/record-kit';
import { PageMasthead } from '@/app/_components/page-masthead';
import { ConfirmForm } from '@/app/_components/confirm-form';
import { ConsoleTable } from '@/app/admin/_components/console-table';
import { deleteEvent, setEventFaceMode } from '@/app/admin/events/actions';
import { adminFindAndHelp } from '@/app/admin/find-and-help-actions';
import { ViewAsControl } from '@/app/admin/_components/view-as-control';
import { ActSheet } from './_components/act-sheet';
import { GuestSheet } from './_components/guest-sheet';
import { TypedField } from './_components/typed-field';
import { logGuestSheetOpened, readEventHelp } from '@/lib/admin-help/event.server';
import {
  DELETE_REASONS,
  EVENT_DELETE_ERROR,
  EVENT_HELP_ERROR,
  EVENT_HELP_NOTICE,
  GUEST_FIX_REASONS,
  REPLY_WORDS,
  SETTINGS_REASONS,
  deleteConsequence,
  foldOfCode,
  gbWords,
} from '@/lib/admin-help/event';
import { WHO_CAN_VIEW, whoCanViewLabel } from '@/lib/event-visibility';
import { requireAdmin } from '@/lib/admin/require-admin';
import { logAdminDataAccess } from '@/lib/admin-data-access';
import { createAdminClient } from '@/lib/supabase/admin';
import { readEventServiceCounts } from '@/lib/supplier-count.server';
import { breakdownWords, ruleLabels, ruleWords } from '@/lib/supplier-count';
import { logQueryError } from '@/lib/supabase/error-detect';
import { formatCount } from '@/lib/format-number';
import { guestListIsClosed } from '@/lib/guest-list-closed';
import { resolveFaceMode } from '@/lib/papic-face-mode';
import { guestFullName } from '@/lib/guests';
import { BOOKED_EVENT_VENDOR_STATUSES } from '@/lib/vendor-funnel';
import { readAdminEventScans } from '@/lib/supplier-scan.server';
import { SupplierScansAdmin } from './_components/supplier-scans-admin';
import { CopyButton } from '@/app/_components/copy-button';
import { SearchBox } from '@/app/_components/search-box';
import {
  DOOR_AREA,
  DOOR_ERROR,
  DOOR_LEVEL,
  DOOR_NOTICE,
  REISSUE_REASONS,
  cleanDoorFind,
  doorNameFilter,
  doorSearchWords,
  isDoorToastOutcome,
} from '@/lib/admin-guest-door';
import { adminCanRefusal } from '@/lib/admin/can.server';
import {
  EVENT_FEE_CHARGE_INTENT,
  EVENT_FEE_WAIVE_INTENT,
  EVENT_FEE_WAIVER_ERROR,
  EVENT_FEE_WAIVER_NOTICE,
  eventFeeWaiverLine,
} from '@/lib/admin/event-fee-waiver';
import { DoorToast } from './_components/door-toast';
import { LINK_NOT_YOURS, readGuestInvitationLink } from '@/lib/admin-guest-door.server';
import { NOT_TAKING_CHANGES, SCHEDULE_MARK_COLUMNS, marksByShop, markDay, timesMarkOf } from '@/lib/supplier-schedule-marks';
import { adminWhereLine, whereChaptersFrom, type WhereBlockRow, type WhereRequestRow } from '@/lib/supplier-where';

export const metadata = { title: 'Event · Admin' };
export const dynamic = 'force-dynamic';

/**
 * ONE admin page per event — /admin/events/<S89E-… or event uuid>.
 *
 * Built 2026-09-30 because the owner could not open an event from the console
 * at all, and had to run SQL by hand to reopen one couple's finalized guest
 * list. This page shows what the console needs to answer about an event —
 * who hosts it, how many replied, whether the list is closed, whether face
 * tagging runs — and carries the two admin writes that go with it.
 *
 * 🔑 EVERY READ BINDS ITS ERROR AND RENDERS "Couldn't load" — never `0`, never
 * an empty list. A refused read and a genuinely empty event look identical as
 * data, and only one of them is true (same contract as lib/guests.ts and
 * lib/guests-read-is-honest.test.ts). Held by
 * lib/admin-event-page-is-honest.test.ts.
 *
 * 📇 THE EVENT RECORD (owner 14 Nov 2026, "Yes, queue the builds" — the approved 13 Nov drawing
 * `Setnayan-specs/prototypes/admin_pub/people.html`, screen `event`): the head, the facts, the hosts, then one fold
 * each — Guest list (Reopen) · Face tagging · Suppliers (who each counts · schedule · scans).
 *
 * 🧰 FIND AND HELP ANYONE (owner 11 Dec 2026, rulings 19–26; drawing board 4 `record-event.html`): View as host in
 * the head; Check in and Undo at once (the status line is the toast and carries the opposite act); a guest opens as a
 * sheet (`?guest=`), contact shown there only and every opening logged; send the invite again, fix a name, group or
 * reply, restore removed guests; Settings (address · who can see the Event Hub · archive · subdomain order); Photos
 * and jobs (photo space today · Drive copies · recap video); and Danger: Delete event, moved here from the Events list
 * with a reason and the typed name. Every new write posts to `adminFindAndHelp` (`lib/admin-help/event.server.ts`),
 * except Delete, which stays the one `deleteEvent`. The new reads are ONE parallel reader, `readEventHelp`.
 *
 * PRIVACY WALL: face data here is a yes/no per guest, read as `guest_id` only.
 * No descriptor, no selfie asset, no quality score ever leaves the database.
 */

/** Guest rows fetched for the face list; disclosed by the table when full. */
const GUEST_CAP = 1000;

const PUBLIC_ID_RE = /^S89E-[0-9A-Za-z]{10}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const COULD_NOT_LOAD = "Couldn't load";

const NOTICE: Record<string, string> = {
  guest_list_reopened:
    'Guest list reopened. The hosts can add, remove and change replies again; it stays open until a host presses Finalize.',
  ...FACE_MODE_NOTICE,
  ...EVENT_FEE_WAIVER_NOTICE,
  ...DOOR_NOTICE,
  ...EVENT_HELP_NOTICE,
};
const ERROR: Record<string, string> = {
  missing_event: 'No event was named, so nothing changed.',
  reopen_read_failed: "Couldn't read the event before reopening it. Nothing changed.",
  reopen_not_found: 'That event no longer exists. Nothing changed.',
  reopen_failed: 'The database refused the reopen. Nothing changed.',
  reopen_not_applied:
    'The reopen did not land — the row came back still finalized. Reload and check before trying again.',
  ...FACE_MODE_ERROR,
  ...EVENT_FEE_WAIVER_ERROR,
  ...DOOR_ERROR,
  ...EVENT_HELP_ERROR,
  ...EVENT_DELETE_ERROR,
};

/** Door rows shown for one search — a name search, never the whole list with buttons. */
const DOOR_MATCH_CAP = 25;

function fmtDate(v: string | null | undefined): string {
  if (!v) return '—';
  const d = new Date(v.length === 10 ? `${v}T00:00:00Z` : v);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

type Props = {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{
    saved?: string;
    error?: string;
    find?: string;
    guest?: string;
    /** Drive copies · Try again: what landed, what failed, what still waits. */
    up?: string;
    down?: string;
    left?: string;
    /** The Door's toast outcome (check in / undo / already). */
    door?: string;
  }>;
};

type FaceRow = {
  guest_id: string;
  name: string;
  excluded: boolean;
};

export default async function AdminEventPage({ params, searchParams }: Props) {
  // 🏷 F-A-15: event types by their admin-managed names.
  const typeName = await readEventTypeNames();
  const { userId: adminUserId } = await requireAdmin();
  const { eventId: rawId } = await params;
  const sp = await searchParams;
  const id = decodeURIComponent(rawId).trim();
  const byPublicId = PUBLIC_ID_RE.test(id);
  if (!byPublicId && !UUID_RE.test(id)) notFound();

  const admin = createAdminClient();

  // ── the event itself ────────────────────────────────────────────────────
  const eventRead = await admin
    .from('events')
    .select(
      'event_id, public_id, display_name, event_type, event_date, archived, slug, landing_page_visibility, papic_face_mode, face_tagging_declined_by_couple, guest_count_locked_at, final_pax, guest_list_edit_deadline',
    )
    .eq(byPublicId ? 'public_id' : 'event_id', id)
    .maybeSingle();
  if (eventRead.error) {
    logQueryError('admin/events/[eventId]:event', eventRead.error);
    return (
      <main className="mx-auto max-w-4xl px-4 py-8">
        <PageMasthead title="Event" />
        <p role="alert" className="rounded-lg bg-mulberry/10 p-4 text-sm text-mulberry">
          {COULD_NOT_LOAD} this event — the database refused the read. This is not the same as the
          event not existing.
        </p>
      </main>
    );
  }
  const ev = eventRead.data;
  if (!ev) notFound();
  const eventId = ev.event_id as string;
  // 🧮 Leaves now, read below — it needs no other answer.
  const serviceCountsRead = readEventServiceCounts(admin, eventId);
  // 👤 The guest sheet opens on `?guest=<id>` — but not on a Door landing, whose status line already names the guest.
  const sheetGuestId =
    sp.guest && UUID_RE.test(sp.guest) && !(sp.saved && sp.saved in DOOR_NOTICE) && !(sp.error && sp.error in DOOR_ERROR)
      ? sp.guest
      : null;
  // 🧰 Every read the help parts of the record need, in parallel, each with its own honest null (readEventHelp).
  const helpRead = readEventHelp(admin, eventId, sheetGuestId);

  // ── hosts ───────────────────────────────────────────────────────────────
  const membersRead = await admin
    .from('event_members')
    .select('user_id')
    .eq('event_id', eventId)
    .eq('member_type', 'couple');
  if (membersRead.error) logQueryError('admin/events/[eventId]:hosts', membersRead.error);
  const hostIds = (membersRead.data ?? []).map((m) => m.user_id as string).filter(Boolean);
  const usersRead = hostIds.length
    ? await admin.from('users').select('user_id, display_name, email').in('user_id', hostIds)
    : { data: [] as Array<{ user_id: string; display_name: string | null; email: string | null }>, error: null };
  if (usersRead.error) logQueryError('admin/events/[eventId]:host users', usersRead.error);
  const hostsError = membersRead.error ?? usersRead.error;
  const hosts = hostsError ? null : (usersRead.data ?? []);

  // ── guest counts (head-only; each one's error decides its own cell) ─────
  const liveGuests = () =>
    admin
      .from('guests')
      .select('guest_id', { count: 'exact', head: true })
      .eq('event_id', eventId)
      .is('deleted_at', null);
  const [totalRead, yesRead, declinedRead] = await Promise.all([
    liveGuests(),
    liveGuests().eq('rsvp_status', 'attending'),
    liveGuests().eq('rsvp_status', 'declined'),
  ]);
  // 🎉 Does this event carry the booking fee (owner 13 Dec 2026)? A refused read says so, never "charged".
  const feeWaiverRead = await admin.from('booking_fee_event_waivers').select('created_at').eq('event_id', eventId).maybeSingle();
  if (feeWaiverRead.error) logQueryError('admin/events/[eventId]:fee waiver', feeWaiverRead.error);
  const feeWaiver = feeWaiverRead.error
    ? null
    : { waived: Boolean(feeWaiverRead.data), since: (feeWaiverRead.data as { created_at?: string } | null)?.created_at ?? null };
  for (const [label, r] of [
    ['total', totalRead],
    ['attending', yesRead],
    ['declined', declinedRead],
  ] as const) {
    if (r.error) logQueryError(`admin/events/[eventId]:guests ${label}`, r.error);
  }
  const countCell = (r: { count: number | null; error: unknown }) =>
    r.error || r.count === null ? COULD_NOT_LOAD : formatCount(r.count);

  // ── 🧮 who each per-head service counts (owner 2026-11-04) — numbers and the rule, so support can answer "why 141?"
  // without opening a guest list. The service role reads it (`get_event_service_counts`); null = refused, said so.
  const serviceCounts = await serviceCountsRead;

  // ── per-guest face list ─────────────────────────────────────────────────
  const guestsRead = await admin
    .from('guests')
    .select(
      'guest_id, display_name, name_prefix, first_name, middle_name, last_name, name_suffix, face_recognition_excluded',
    )
    .eq('event_id', eventId)
    .is('deleted_at', null)
    .order('created_at', { ascending: true })
    .limit(GUEST_CAP);
  if (guestsRead.error) logQueryError('admin/events/[eventId]:face guests', guestsRead.error);
  const faceRows: FaceRow[] | null = guestsRead.error
    ? null
    : (guestsRead.data ?? []).map((g) => ({
        guest_id: g.guest_id as string,
        // Explicitly 'full', not the event's Name style: the admin reads every
        // part of the name to find the right guest; the host's style governs
        // what is PRINTED, not an admin lookup row.
        name: guestFullName(g, 'full') ?? 'Unnamed guest',
        excluded: g.face_recognition_excluded === true,
      }));

  // guest_id ONLY — a yes/no, never a vector, asset or score. `count: 'exact'`
  // so a read the server truncated (PostgREST max-rows) is caught instead of
  // quietly marking the rest "not enrolled".
  const enrolRead = await admin
    .from('guest_face_enrollments') // chat-guard-allow: guest_id only — an enrolled yes/no per guest; reads zero face vectors, assets or scores
    .select('guest_id', { count: 'exact' })
    .eq('event_id', eventId)
    .is('revoked_at', null);
  if (enrolRead.error) logQueryError('admin/events/[eventId]:face enrollments', enrolRead.error);
  const enrolRows = enrolRead.data;
  const enrolledIds: Set<string> | null =
    enrolRead.error || !enrolRows || (enrolRead.count ?? -1) !== enrolRows.length
      ? null
      : new Set(enrolRows.map((r) => r.guest_id as string));

  // ── 🚪 the door: who is checked in (lib/admin-guest-door.ts) ──────────────
  // The summary is a COUNT (head only), so an event past any row cap still says the true number. The per-guest times
  // are read below, only for the guests a search found (an unranged read went dead past 1,000 check-ins).
  const checkinsCountRead = await admin
    .from('guest_checkins')
    .select('guest_id', { count: 'exact', head: true })
    .eq('event_id', eventId);
  if (checkinsCountRead.error) logQueryError('admin/events/[eventId]:checkins count', checkinsCountRead.error);
  const checkedInCount: number | null =
    checkinsCountRead.error || checkinsCountRead.count === null ? null : checkinsCountRead.count;

  // ── booked suppliers and their schedule marks (🔒 CHANGE LOCK, audit D7) ─────
  // Read-only: which booked shop LOCKED their part (a host's change is refused), confirmed their times, or saw a
  // change. Admin words may say "Locked"; the host reads "Not taking changes".
  const supRowsRead = await admin
    .from('event_vendors')
    .select('vendor_id, vendor_name, marketplace_vendor_id, category')
    .eq('event_id', eventId)
    .in('status', [...BOOKED_EVENT_VENDOR_STATUSES])
    .is('archived_at', null)
    .not('marketplace_vendor_id', 'is', null);
  if (supRowsRead.error) logQueryError('admin/events/[eventId]:booked suppliers', supRowsRead.error);
  const supShopIds = [...new Set((supRowsRead.data ?? []).map((r) => r.marketplace_vendor_id as string))];
  const marksRead = await admin.from('event_supplier_schedule_marks').select(SCHEDULE_MARK_COLUMNS).eq('event_id', eventId);
  if (marksRead.error) logQueryError('admin/events/[eventId]:schedule marks', marksRead.error);
  const shopNamesRead = supShopIds.length
    ? await admin.from('vendor_profiles').select('vendor_profile_id, business_name').in('vendor_profile_id', supShopIds)
    : { data: [] as Array<{ vendor_profile_id: string; business_name: string | null }>, error: null };
  if (shopNamesRead.error) logQueryError('admin/events/[eventId]:supplier shop names', shopNamesRead.error);
  const shopName = new Map(
    (shopNamesRead.data ?? []).map((n) => [n.vendor_profile_id as string, ((n.business_name as string | null) ?? '').trim()]),
  );
  const marks = marksRead.error
    ? null
    : marksByShop(
        (marksRead.data ?? []) as Array<{ vendor_profile_id: string; seen_at: string | null; confirmed_at: string | null; locked_at: string | null }>,
      );
  // 🎟 Suppliers' scans (the claim scanner) — every claim at this event, to see and to fix. null = unread.
  const supplierScans = await readAdminEventScans(eventId);
  // 📍 Each supplier's Where (owner 2026-11-04, migration 20271308641275): the chapters they are on, and a Where request
  // still waiting either way. Read-only; a refused read is said on the row, never "no chapter".
  const chaptersRead = await admin
    .from('event_schedule_blocks')
    .select('block_id, parent_block_id, label, start_at, time_tba, responsible_vendor_ids')
    .eq('event_id', eventId)
    .is('parent_block_id', null);
  const whereAsksRead = await admin
    .from('event_schedule_suggestions')
    .select('suggestion_id, kind, status, direction, where_vendor_id, proposed_block_ids')
    .eq('event_id', eventId)
    .eq('kind', 'where')
    .eq('status', 'open');
  if (chaptersRead.error) logQueryError('admin/events/[eventId]:chapters for Where', chaptersRead.error);
  if (whereAsksRead.error) logQueryError('admin/events/[eventId]:Where requests', whereAsksRead.error);
  const whereChapters = chaptersRead.error ? null : whereChaptersFrom((chaptersRead.data ?? []) as WhereBlockRow[]);
  const whereAsks = whereAsksRead.error ? null : ((whereAsksRead.data ?? []) as WhereRequestRow[]);
  const supplierLocks: Array<{ key: string; name: string; state: string; where: string }> | null = supRowsRead.error
    ? null
    : (supRowsRead.data ?? []).map((r) => {
        const shop = r.marketplace_vendor_id as string;
        const mark = marks ? timesMarkOf(marks.get(shop)) : null;
        const state =
          marks === null
            ? COULD_NOT_LOAD
            : !mark
              ? 'Open · nothing pressed yet'
              : mark.word === NOT_TAKING_CHANGES
                ? `Locked since ${markDay(mark.at)} · a host's change is refused`
                : `Open · ${mark.word} ${markDay(mark.at)}`;
        return {
          key: r.vendor_id as string,
          name: shopName.get(shop) || ((r.vendor_name as string | null) ?? '').trim() || 'Supplier',
          state,
          where: adminWhereLine({
            vendorId: r.vendor_id as string,
            category: (r.category as string | null) ?? null,
            chapters: whereChapters,
            openAsks: whereAsks,
          }),
        };
      });

  // RA 10173 who-viewed-whom — one row per host whose details this page shows.
  // Post-response and non-fatal, exactly like the account card.
  after(async () => {
    for (const h of hosts ?? []) {
      await logAdminDataAccess(admin, {
        adminUserId,
        accessedUserId: h.user_id as string,
        surface: 'admin_event_page',
        context: { event_id: eventId },
      });
    }
  });

  // ── derived state ───────────────────────────────────────────────────────
  const lockedAt = (ev.guest_count_locked_at as string | null) ?? null;
  const deadline = (ev.guest_list_edit_deadline as string | null) ?? null;
  const eventDate = (ev.event_date as string | null) ?? null;
  // Closed ONLY by the host's Finalize (owner ruling 2026-09-30) — the stamp.
  const closed = guestListIsClosed({ lockedAt });

  const stored = (ev.papic_face_mode as string | null) ?? 'mode_b';
  const declined = ev.face_tagging_declined_by_couple === true;
  const effective = resolveFaceMode(stored, ev.event_type as string | null, declined);
  const faceLabel =
    stored === 'mode_a'
      ? declined
        ? 'On (couple declined) — not running'
        : 'On'
      : declined
        ? 'Off (couple also declined)'
        : 'Off';

  const name = (ev.display_name as string | null) ?? 'Untitled event';
  const notice = sp.saved ? NOTICE[sp.saved] : undefined;
  const failure = sp.error ? (ERROR[sp.error] ?? 'That did not go through. Nothing changed.') : undefined;

  // 🚪 The door: a name search narrows the guests to act on; the new link is shown only right after a reissue.
  const find = cleanDoorFind(sp.find);
  const findLower = find.toLowerCase();
  // The search runs on the SERVER over every guest of the event — never over the first GUEST_CAP rows the face list
  // reads, which said "no guest matches" for a guest who was on a big list. Every word must be in some part of the name.
  const doorWords = find.length >= 2 ? doorSearchWords(find) : [];
  const doorRead = doorWords.length
    ? await admin
        .from('guests')
        .select('guest_id, display_name, name_prefix, first_name, middle_name, last_name, name_suffix', { count: 'exact' })
        .eq('event_id', eventId)
        .is('deleted_at', null)
        .or(doorNameFilter(doorWords))
        .order('created_at', { ascending: true })
        .limit(DOOR_MATCH_CAP)
    : null;
  if (doorRead?.error) logQueryError('admin/events/[eventId]:door search', doorRead.error);
  // null = no search typed; 'unread' = the search was refused (said so, never "no guest matches").
  const doorMatches: { rows: Array<{ guest_id: string; name: string }>; total: number } | 'unread' | null =
    doorRead === null
      ? null
      : doorRead.error || doorRead.count === null
        ? 'unread'
        : {
            rows: (doorRead.data ?? []).map((g) => ({
              guest_id: g.guest_id as string,
              name: guestFullName(g, 'full') ?? 'Unnamed guest',
            })),
            total: doorRead.count,
          };
  // Check-in times for the guests found — the rows the Door acts on. A refused read hides the buttons (unknown ≠ no).
  const doorIds = doorMatches && doorMatches !== 'unread' ? doorMatches.rows.map((g) => g.guest_id) : [];
  const rowCheckinsRead = doorIds.length
    ? await admin.from('guest_checkins').select('guest_id, checked_in_at').eq('event_id', eventId).in('guest_id', doorIds)
    : { data: [] as Array<{ guest_id: string; checked_in_at: string }>, error: null };
  if (rowCheckinsRead.error) logQueryError('admin/events/[eventId]:checkins of the found guests', rowCheckinsRead.error);
  const checkedInAt: Map<string, string> | null = rowCheckinsRead.error
    ? null
    : new Map((rowCheckinsRead.data ?? []).map((r) => [r.guest_id as string, r.checked_in_at as string]));
  // 🔒 The Door's buttons draw only for an admin who may press them — the action's own check, failing closed.
  const doorRefused = await adminCanRefusal(DOOR_AREA, DOOR_LEVEL).then(
    (refusal) => refusal !== null,
    () => true,
  );
  const reissuedGuestId =
    sp.saved === 'guest_qr_reissued' && sp.guest && UUID_RE.test(sp.guest) ? sp.guest : null;
  const reissuedName = reissuedGuestId ? (faceRows?.find((g) => g.guest_id === reissuedGuestId)?.name ?? 'this guest') : null;
  /* 🔒 The new link shows only to an admin with the Door's own area (help · basic, the same gate as the reissue action)
     AND only right after THEIR OWN reissue (`readGuestInvitationLink` checks guest_qr_rotations). The address alone is
     a hint anyone can type (post-merge review of #8982, 12 Dec 2026). 🔒 lib/admin-door-link-only-after-own-reissue.test.ts */
  const doorLinkAllowed = reissuedGuestId || sheetGuestId ? (await adminCanRefusal(DOOR_AREA, DOOR_LEVEL)) === null : false;
  const linkRead =
    reissuedGuestId && doorLinkAllowed ? await readGuestInvitationLink(eventId, reissuedGuestId, adminUserId) : LINK_NOT_YOURS;
  const newLink = linkRead === LINK_NOT_YOURS ? null : linkRead;
  const showReissuedLink = reissuedGuestId !== null && linkRead !== LINK_NOT_YOURS;
  // The guest sheet's link obeys the same lock: the gate, then THIS admin's own reissue (#9017).
  const sheetLinkRead =
    sheetGuestId && doorLinkAllowed ? await readGuestInvitationLink(eventId, sheetGuestId, adminUserId) : LINK_NOT_YOURS;
  const sheetLink = sheetLinkRead === LINK_NOT_YOURS ? null : sheetLinkRead;
  const help = await helpRead;
  // Ruling 20: the guest sheet shows an email and a mobile — every opening is one audit row, after the response.
  const sheet = sheetGuestId ? help.guest : undefined;
  if (sheetGuestId && sheet && sheet !== 'missing') {
    after(() => logGuestSheetOpened(admin, { adminUserId, eventId, guestId: sheetGuestId }));
  }
  const openFold = foldOfCode(sp.saved ?? sp.error);
  const helpHidden = { event_id: eventId };
  const sheetClose = `/admin/events/${encodeURIComponent(eventId)}${find ? `?find=${encodeURIComponent(find)}` : ''}#door`;
  const doorHref = (guestId: string) =>
    `/admin/events/${encodeURIComponent(eventId)}?${new URLSearchParams({ ...(find ? { find } : {}), guest: guestId }).toString()}#door`;
  const slug = (ev.slug as string | null) ?? null;
  const visibility = (ev.landing_page_visibility as string | null) ?? 'private';
  const deleteWords = deleteConsequence({ paidSuppliers: help.paidSuppliers, setnayanMoney: help.setnayanMoney });
  const driveLine =
    sp.saved === 'help_drive_retried'
      ? ` ${sp.up ?? '0'} landed · ${sp.down ?? '0'} failed · ${sp.left ?? '0'} still waiting.`
      : '';
  const doorSummary =
    checkedInCount === null ? `${COULD_NOT_LOAD} check-ins` : `${formatCount(checkedInCount)} checked in`;
  // ⚡ Check in / undo landed: the Door's toast says it, with Undo (lib/admin-guest-door.ts · DOOR_TOAST).
  const doorToastOutcome = isDoorToastOutcome(sp.door) && sp.guest && UUID_RE.test(sp.guest) ? sp.door : null;
  const doorToastName = doorToastOutcome
    ? ((doorMatches && doorMatches !== 'unread' ? doorMatches.rows.find((g) => g.guest_id === sp.guest)?.name : undefined) ??
      faceRows?.find((g) => g.guest_id === sp.guest)?.name ??
      'The guest')
    : null;
  const fmtTime = (iso: string) =>
    new Date(iso).toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' });

  const yes = countCell(yesRead);
  const guestSummary = `${closed ? 'Finalized' : 'Open'} · ${countCell(totalRead)} guests`;
  const supplierSummary =
    supplierLocks === null ? COULD_NOT_LOAD : `${formatCount(supplierLocks.length)} booked`;

  /** Replace QR keeps its confirm and its tapped reason (it cannot be undone). The reasons join the form by `form=`
   *  because the dialog renders outside it. Tapped, not typed; the first is picked so a reason always goes. */
  // No Help & messages scope: no Replace QR, on the Door row or the guest sheet (the action refuses it too).
  const replaceQrForm = (guestId: string, guestName: string, prefix: string, findBack = '') =>
    doorRefused ? null : (
    <ConfirmForm
      action={setEventFaceMode}
      formId={`${prefix}-${guestId}`}
      title="Replace this guest's QR?"
      confirmLabel="Replace QR"
      message={
        <>
          <p>{guestName}&rsquo;s old code and links stop working at once. Their reply and seat do not change. You send them the new link.</p>
          <fieldset className="mt-3">
            <legend className="text-sm text-ink">Why</legend>
            {REISSUE_REASONS.map((r, i) => (
              <label key={r} className="flex min-h-11 items-center gap-2 text-sm text-ink">
                <input type="radio" form={`${prefix}-${guestId}`} name="reason" value={r} defaultChecked={i === 0} />
                {r}
              </label>
            ))}
          </fieldset>
        </>
      }
    >
      <input type="hidden" name="event_id" value={eventId} />
      <input type="hidden" name="intent" value="guest_reissue_qr" />
      <input type="hidden" name="guest_id" value={guestId} />
      <input type="hidden" name="find" value={findBack} />
      <ActionButton tone="danger" icon={<QrCode aria-hidden strokeWidth={1.9} />} label="Replace QR" type="submit" />
    </ConfirmForm>
  );

  return (
    <main className="mx-auto w-full max-w-[760px] px-4 py-6 sm:px-6">
      <RecordBack href="/admin/accounts?tab=events" label="Events" />
      <PageMasthead titleNode={name} />
      <RecordHead
        small={`Event · ${ev.public_id as string} · ${typeName(ev.event_type as string | null)}`}
        name={name}
        badges={<Badge tone={ev.archived ? 'quiet' : 'ok'}>{ev.archived ? 'Archived' : 'Active'}</Badge>}
      />
      {/* 👁 View as host (ruling 26) — built by the view-as half of this build; mounted here, where the drawing puts it. */}
      <ViewAsControl kind="host" targetId={eventId} name={name} />

      {notice ? (
        <p role="status" className="my-2 rounded-lg bg-success-100 p-3 text-sm text-success-800">
          {notice}
          {driveLine}
        </p>
      ) : null}
      {failure ? (
        <p role="alert" className="my-2 rounded-lg bg-mulberry/10 p-3 text-sm text-mulberry">
          {failure}
        </p>
      ) : null}

      <RecordFacts
        label="The event"
        items={[
          ['Type', typeName(ev.event_type as string | null)],
          ['Date', fmtDate(eventDate)],
          ['ID', ev.public_id as string],
          ['Status', ev.archived ? 'Archived' : 'Active'],
        ]}
      />

      {/* 🎉 The booking fee for this event (owner 13 Dec 2026, lib/admin/event-fee-waiver.ts). */}
      <RecordSection label="Booking fee">
        <p className={feeWaiver === null ? 'text-sm text-mulberry' : 'text-sm text-ink'} role={feeWaiver === null ? 'alert' : undefined}>
          {eventFeeWaiverLine(feeWaiver)}
        </p>
        {feeWaiver !== null ? (
          <ConfirmForm
            action={setEventFaceMode}
            className="mt-3"
            message={
              feeWaiver.waived
                ? `Charge the booking fee again on "${name}"? New bookings on it carry the fee. Fees already waived stay waived.`
                : `Waive the booking fee for every supplier on "${name}"? Any unpaid fee on it becomes ₱0 now, and no new booking on it is charged.`
            }
          >
            <input type="hidden" name="event_id" value={eventId} />
            <input type="hidden" name="intent" value={feeWaiver.waived ? EVENT_FEE_CHARGE_INTENT : EVENT_FEE_WAIVE_INTENT} />
            <input type="hidden" name="from" value="event" />
            <ActionButton
              tone="neutral"
              icon={<BadgePercent aria-hidden strokeWidth={1.9} />}
              label={feeWaiver.waived ? 'Charge the fee again' : 'Waive the fee for this event'}
              type="submit"
            />
          </ConfirmForm>
        ) : null}
      </RecordSection>

      <RecordSection label={`Hosts${hosts === null ? '' : ` (${formatCount(hosts.length)})`}`}>
        {hosts === null ? (
          <p role="alert" className="text-sm text-mulberry">
            {COULD_NOT_LOAD} the hosts — the read was refused, so this is not &ldquo;no hosts&rdquo;.
          </p>
        ) : hosts.length === 0 ? (
          <RecordEmpty>Verified: this event has no host accounts.</RecordEmpty>
        ) : (
          <RecordRows label="Hosts">
            {hosts.map((h) => (
              <RecordRow
                key={h.user_id as string}
                href={`/admin/users/${h.user_id as string}`}
                title={(h.display_name as string | null) || 'No name'}
                line={(h.email as string | null) ?? '—'}
              />
            ))}
          </RecordRows>
        )}
      </RecordSection>

      <RecordFolds>
        <RecordFold title="Guest list" anchor="guests" summary={guestSummary} defaultOpen={openFold === 'guests'}>
          <RecordFacts
            items={[
              ['Guests', countCell(totalRead)],
              ['Replied yes', yes],
              ['Declined', countCell(declinedRead)],
              ['State', closed ? 'Finalized' : 'Open'],
              ['Finalized on', fmtDate(lockedAt)],
              ['Final count', ev.final_pax === null || ev.final_pax === undefined ? '—' : formatCount(ev.final_pax as number)],
              ['Reply-by date', deadline ? fmtDate(deadline) : 'Not set'],
            ]}
          />
        {closed ? (
          <ConfirmForm
            action={setEventFaceMode}
            title="Reopen this guest list?"
            confirmLabel="Reopen"
            destructive={false}
            className="mt-3"
            message={`Reopen the guest list for "${name}"? This clears the finalized stamp and the frozen final count. The hosts can add, remove and change replies again, and the list stays open until a host presses Finalize. Recorded in the admin audit log.`}
          >
            <input type="hidden" name="event_id" value={eventId} />
            <input type="hidden" name="intent" value="reopen_guest_list" />
            <input type="hidden" name="from" value="event" />
            <ActionButton tone="warn" icon={<Undo2 aria-hidden strokeWidth={1.9} />} label="Reopen guest list" type="submit" />
          </ConfirmForm>
        ) : null}

          {/* ↩ Removed guests · Restore (ruling 22) — through the host's own restore (`restore_deleted_guests`). */}
          <RecordSection label="Removed guests">
            {help.removed === null ? (
              <p role="alert" className="text-sm text-mulberry">
                {COULD_NOT_LOAD} the removed guests — the read was refused, so this is not &ldquo;none&rdquo;.
              </p>
            ) : help.removed.total === 0 ? (
              <RecordEmpty>Verified: no guest has been removed from this list.</RecordEmpty>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm text-ink/70">
                  {formatCount(help.removed.total)} can come back
                  {help.removed.total > help.removed.rows.length ? ` · the newest ${formatCount(help.removed.rows.length)} are listed` : ''}
                </span>
                {closed ? (
                  <span className="text-xs text-ink/60">Reopen the guest list first. A finalized list takes nobody back.</span>
                ) : (
                  <ActSheet
                    action={adminFindAndHelp}
                    label="Restore"
                    tone="neutral"
                    icon={<ArchiveRestore aria-hidden strokeWidth={1.9} />}
                    title="Restore removed guests?"
                    hidden={{ ...helpHidden, op: 'event.restore_guests' }}
                    reasons={GUEST_FIX_REASONS}
                    happens={['The guests you tick are back on the list, as they were.', 'A song one of them asked for comes back too, unless someone else asked for it meanwhile.']}
                    notChanged={['Seats they had are not given back. The hosts seat them again.']}
                    told="Both hosts get one email: who came back, and why."
                    submitLabel="Restore"
                    submitTone="ok"
                    submitIcon={<ArchiveRestore aria-hidden strokeWidth={1.9} />}
                  >
                    <fieldset className="flex flex-col">
                      <legend className="pb-1 text-sm text-ink/70">Who comes back</legend>
                      {help.removed.rows.map((r) => (
                        <label key={r.guest_id} className="flex min-h-11 items-center gap-2 text-sm text-ink">
                          <input type="checkbox" name="guest_ids" value={r.guest_id} />
                          <span className="min-w-0 flex-1">{r.name}</span>
                          <span className="text-xs text-ink/60">removed {fmtDate(r.deleted_at)}</span>
                        </label>
                      ))}
                    </fieldset>
                  </ActSheet>
                )}
              </div>
            )}
          </RecordSection>
        </RecordFold>

        <RecordFold title="Door" anchor="door" summary={doorSummary} defaultOpen={Boolean(find || sp.guest || sp.door || (sp.error ?? '').startsWith('door_'))}>
          {doorToastOutcome && doorToastName && sp.guest ? (
            <DoorToast
              key={`${doorToastOutcome}:${sp.guest}`}
              outcome={doorToastOutcome}
              name={doorToastName}
              eventId={eventId}
              guestId={sp.guest}
              find={find}
            />
          ) : null}
          {showReissuedLink ? (
            <div data-admin-door-new-link="" className="mb-3">
              <p className="text-sm text-ink">New invitation link for {reissuedName}</p>
              {newLink ? (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <code className="min-w-0 flex-1 break-all text-xs text-ink/80">{newLink}</code>
                  <CopyButton value={newLink} />
                </div>
              ) : (
                <p role="alert" className="mt-1 text-sm text-mulberry">
                  {COULD_NOT_LOAD} the new link. The QR was replaced; the hosts can share it from their Invitation page.
                </p>
              )}
            </div>
          ) : null}

          <SearchBox placeholder="Search a guest" name="find" defaultValue={find} hash="door" />

          {doorRefused ? (
            <p className="mt-3 text-sm text-ink/60">
              Checking in and replacing a QR need Help &amp; messages. You can search, but not act here.
            </p>
          ) : null}

          {doorIds.length > 0 && checkedInAt === null ? (
            <p role="alert" className="mt-3 text-sm text-mulberry">
              {COULD_NOT_LOAD} the check-ins — the &ldquo;Checked in&rdquo; column is unknown, not &ldquo;no&rdquo;.
            </p>
          ) : null}

          {doorMatches === null ? null : doorMatches === 'unread' ? (
            <p role="alert" className="mt-3 text-sm text-mulberry">
              {COULD_NOT_LOAD} the guests for &ldquo;{find}&rdquo; — the search was refused, so this is not &ldquo;no match&rdquo;.
            </p>
          ) : doorMatches.rows.length === 0 ? (
            <p className="mt-3 text-sm text-ink/60">No guest on this list matches &ldquo;{find}&rdquo;.</p>
          ) : (
            <ul data-admin-door-rows="" className="mt-3 divide-y divide-[color:var(--m-line)]">
              {doorMatches.rows.map((g) => {
                const at = checkedInAt?.get(g.guest_id) ?? null;
                return (
                  <li key={g.guest_id} className="flex flex-wrap items-center gap-2 py-2">
                    <Link href={doorHref(g.guest_id)} scroll={false} className="min-w-0 flex-1 text-sm text-ink sn-press">
                      <span className="font-medium underline-offset-2 hover:underline">{g.name}</span>
                      <span className="block text-xs text-ink/60">
                        {checkedInAt === null ? COULD_NOT_LOAD : at ? `Checked in ${fmtTime(at)}` : 'Not checked in'}
                      </span>
                    </Link>
                    {/* ⚡ One tap, no dialog: both can be undone, and the toast offers Undo (ruling 19). */}
                    {doorRefused || checkedInAt === null ? null : (
                      <form action={setEventFaceMode}>
                        <input type="hidden" name="event_id" value={eventId} />
                        <input type="hidden" name="intent" value={at ? 'guest_undo_check_in' : 'guest_check_in'} />
                        <input type="hidden" name="guest_id" value={g.guest_id} />
                        <input type="hidden" name="find" value={find} />
                        {at ? (
                          <ActionButton tone="neutral" icon={<Undo2 aria-hidden strokeWidth={1.9} />} label="Undo" type="submit" />
                        ) : (
                          <ActionButton tone="ok" main icon={<UserCheck aria-hidden strokeWidth={1.9} />} label="Check in" type="submit" />
                        )}
                      </form>
                    )}
                    {replaceQrForm(g.guest_id, g.name, 'door-qr', find)}
                  </li>
                );
              })}
              {doorMatches.total > doorMatches.rows.length ? (
                <li className="py-2 text-xs text-ink/60">
                  Showing {formatCount(doorMatches.rows.length)} of {formatCount(doorMatches.total)} matches — type more of the name.
                </li>
              ) : null}
            </ul>
          )}
        </RecordFold>

        <RecordFold title="Face tagging" anchor="face" summary={`${faceLabel} · running: ${effective === 'mode_a' ? 'yes' : 'no'}`}>
        <p className="text-sm text-ink">
          <span className="font-medium">{faceLabel}</span>
          <span className="text-ink/60">
            {' '}
            · running on this event: {effective === 'mode_a' ? 'yes' : 'no'}
          </span>
        </p>
        <ConfirmForm
          action={setEventFaceMode}
          className="mt-3"
          message={
            stored === 'mode_a'
              ? `Turn face auto-tagging OFF for "${name}"? New photos stop being matched to faces. Descriptors already stored are not deleted by this.`
              : `Turn face auto-tagging ON for "${name}"? A face descriptor will be stored for each guest who has ticked biometric consent AND affirmed 18+, and who the host has not excluded. Nobody else. DPIA-relevant — you are the DPO making this call.${declined ? ' The couple declined face tagging, so it still will not run until they change that.' : ''}`
          }
        >
          <input type="hidden" name="event_id" value={eventId} />
          <input type="hidden" name="face_mode" value={stored === 'mode_a' ? 'mode_b' : 'mode_a'} />
          <input type="hidden" name="from" value="event" />
          <ActionButton tone={stored === 'mode_a' ? 'danger' : 'neutral'} icon={<ScanFace aria-hidden strokeWidth={1.9} />} label={stored === 'mode_a' ? 'Turn off' : 'Turn on'} type="submit" />
        </ConfirmForm>

        {enrolledIds === null ? (
          <p role="alert" className="mt-4 text-sm text-mulberry">
            {COULD_NOT_LOAD} the face enrolments — the &ldquo;Enrolled&rdquo; column below is unknown, not &ldquo;no&rdquo;.
          </p>
        ) : null}
        <div className="mt-4">
          <ConsoleTable
            rows={faceRows}
            readPermitted
            readError={guestsRead.error}
            reads="the guest list"
            label="Guests and face enrolment"
            cap={GUEST_CAP}
            rowKey={(g) => g.guest_id}
            empty={{
              Icon: ScanFace,
              title: 'No guests yet',
              blurb: 'The read went through and this event has no guests on its list.',
            }}
            columns={[
              { header: 'Guest', cell: (g) => <span className="text-ink">{g.name}</span> },
              {
                header: 'Enrolled',
                cell: (g) =>
                  enrolledIds === null ? COULD_NOT_LOAD : enrolledIds.has(g.guest_id) ? 'Yes' : 'No',
              },
              { header: 'Excluded by host', cell: (g) => (g.excluded ? 'Yes' : 'No') },
            ]}
          />
        </div>
        </RecordFold>

        <RecordFold title="Suppliers" anchor="suppliers" summary={supplierSummary}>
      {/* 🧮 Who each supplier counts (owner 2026-11-04) — each per-head service's count and its rule. */}
      <div data-admin-service-counts="">
        <h3 className="flex min-h-9 items-center pb-1 text-[11.5px] font-bold uppercase tracking-[0.1em] text-[color:var(--m-slate-2)]">Who each supplier counts</h3>
        {serviceCounts === null ? (
          <p role="alert" className="text-sm text-mulberry">
            {COULD_NOT_LOAD} the suppliers&rsquo; counts — the read was refused, so this is not &ldquo;none&rdquo;.
          </p>
        ) : serviceCounts.services.length === 0 ? (
          <p className="text-sm text-ink/60">Verified: no supplier on this event is priced per head.</p>
        ) : (
          <ul className="divide-y divide-ink/10 text-sm">
            {serviceCounts.services.map((s) => (
              <li key={s.id} className="flex items-start justify-between gap-4 py-2" data-admin-service-count={s.id}>
                <span className="min-w-0">
                  <span className="block text-ink">
                    {s.label} · {s.shop ?? '—'}
                    {s.booked ? '' : <span className="text-ink/50"> · quoted, not booked</span>}
                  </span>
                  <span className="block text-xs text-ink/60">
                    {ruleWords(s.rule.mode, ruleLabels(s.rule, serviceCounts.groups, serviceCounts.names))} · {breakdownWords(s)}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <b className="block text-base font-medium tabular-nums text-ink">{formatCount(s.counted)}</b>
                  <span className="text-xs text-ink/60">counted</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 🔒 Suppliers' schedule — the CHANGE LOCK (audit D7), read-only */}
      <div data-admin-supplier-locks="">
        <h3 className="flex min-h-9 items-center pb-1 text-[11.5px] font-bold uppercase tracking-[0.1em] text-[color:var(--m-slate-2)]">Suppliers&rsquo; schedule</h3>
        {supplierLocks === null ? (
          <p role="alert" className="text-sm text-mulberry">
            {COULD_NOT_LOAD} the booked suppliers — the read was refused, so this is not &ldquo;no suppliers&rdquo;.
          </p>
        ) : supplierLocks.length === 0 ? (
          <p className="text-sm text-ink/60">Verified: no booked supplier with a shop on this event.</p>
        ) : (
          <ul className="divide-y divide-ink/10 text-sm">
            {supplierLocks.map((s) => (
              <li key={s.key} className="flex flex-wrap justify-between gap-x-4 py-2">
                <span className="text-ink">{s.name}</span>
                <span className={s.state.startsWith('Locked') ? 'font-medium text-ink' : 'text-ink/60'}>{s.state}</span>
                <span className="basis-full text-xs text-ink/60" data-admin-supplier-where={s.key}>
                  {s.where}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 🎟 Suppliers' scans — the claim scanner's record at this event; Remove takes back one recorded in error. */}
      <div data-admin-supplier-scans="">
        <h3 className="flex min-h-9 items-center pb-1 text-[11.5px] font-bold uppercase tracking-[0.1em] text-[color:var(--m-slate-2)]">Suppliers&rsquo; scans</h3>
        {supplierScans === null ? (
          <p role="alert" className="text-sm text-mulberry">
            {COULD_NOT_LOAD} the suppliers&rsquo; scans — the read failed, so this is not &ldquo;no scans&rdquo;.
          </p>
        ) : supplierScans.length === 0 ? (
          <p className="text-sm text-ink/60">Verified: no supplier has scanned a guest at this event.</p>
        ) : (
          <SupplierScansAdmin eventId={eventId} claims={supplierScans} />
        )}
      </div>

        </RecordFold>

        {/* ⚙ Settings (ruling 23) — each change asks a reason and tells both hosts by one email. */}
        <RecordFold title="Settings" anchor="settings" summary={`/${slug ?? '—'} · ${whoCanViewLabel(visibility)} · ${ev.archived ? 'Archived' : 'Active'}`} defaultOpen={openFold === 'settings'}>
          <RecordRows label="Settings">
            <RecordRow
              title="Address"
              line={slug ? `setnayan.com/${slug}` : 'No address yet'}
              right={
                <ActSheet
                  action={adminFindAndHelp}
                  label="Change"
                  tone="neutral"
                  icon={<Pencil aria-hidden strokeWidth={1.9} />}
                  title="Change this event’s address?"
                  hidden={{ ...helpHidden, op: 'event.change_address' }}
                  reasons={SETTINGS_REASONS}
                  happens={[
                    'The Event Hub moves to the new address at once.',
                    slug ? `setnayan.com/${slug} keeps forwarding to it.` : 'There was no old address to forward.',
                    'If the event has a subdomain, it follows the new address.',
                  ]}
                  notChanged={['Guests’ own invitation links keep working. Nothing is charged.']}
                  told="Both hosts get one email with the new address and why."
                  submitLabel="Change address"
                  submitTone="brand"
                  submitIcon={<Pencil aria-hidden strokeWidth={1.9} />}
                >
                  <TypedField
                    label="New address (3 to 32 small letters, numbers or hyphens)"
                    fieldName="slug"
                    initial={slug ?? ''}
                    maxLength={32}
                    required
                    rule="slug"
                  />
                </ActSheet>
              }
            />
            <RecordRow
              title="Who can see the Event Hub"
              line={whoCanViewLabel(visibility)}
              right={
                <ActSheet
                  action={adminFindAndHelp}
                  label="Change"
                  tone="neutral"
                  icon={<Eye aria-hidden strokeWidth={1.9} />}
                  title="Change who can see the Event Hub?"
                  hidden={{ ...helpHidden, op: 'event.set_visibility' }}
                  reasons={SETTINGS_REASONS}
                  happens={['The Event Hub opens to the people you pick, at once.', 'Choosing Public turns on Ask to join, as it does for the hosts.']}
                  notChanged={['Guests keep their own invitation links and passes.']}
                  told="Both hosts get one email saying who can see it now, and why."
                  submitLabel="Save"
                  submitTone="brand"
                  submitIcon={<Eye aria-hidden strokeWidth={1.9} />}
                >
                  <fieldset className="flex flex-col">
                    <legend className="pb-1 text-sm text-ink/70">Who can see it</legend>
                    {WHO_CAN_VIEW.map((w) => (
                      <label key={w.key} className="flex min-h-11 items-center gap-2 text-sm text-ink">
                        <input type="radio" name="visibility" value={w.key} defaultChecked={w.key === visibility} />
                        <span>
                          {w.label} <span className="text-ink/60">· {w.hint}</span>
                        </span>
                      </label>
                    ))}
                  </fieldset>
                </ActSheet>
              }
            />
            <RecordRow
              title="Archived"
              line={ev.archived ? 'Yes · put away, kept' : 'No'}
              right={
                <ActSheet
                  action={adminFindAndHelp}
                  label={ev.archived ? 'Bring back' : 'Archive'}
                  tone="neutral"
                  icon={ev.archived ? <ArchiveRestore aria-hidden strokeWidth={1.9} /> : <Archive aria-hidden strokeWidth={1.9} />}
                  title={ev.archived ? 'Bring this event back from the archive?' : 'Archive this event?'}
                  hidden={{ ...helpHidden, op: 'event.set_archived', archived: ev.archived ? '0' : '1' }}
                  reasons={SETTINGS_REASONS}
                  happens={ev.archived ? ['The event is back on the hosts’ list of events.'] : ['The event is put away from the hosts’ list of events.']}
                  notChanged={['Nothing is deleted. Guests, photos and money stay as they are.']}
                  told="Both hosts get one email saying so, and why."
                  submitLabel={ev.archived ? 'Bring back' : 'Archive'}
                  submitTone="brand"
                  submitIcon={ev.archived ? <ArchiveRestore aria-hidden strokeWidth={1.9} /> : <Archive aria-hidden strokeWidth={1.9} />}
                />
              }
            />
            <RecordRow
              title="Subdomain order"
              line={
                help.subdomain === null
                  ? `${COULD_NOT_LOAD} the subdomain order`
                  : help.subdomain === 'none'
                    ? 'Verified: no subdomain was ordered'
                    : `${help.subdomain.status} · ${help.subdomain.expires_at ? `ends ${fmtDate(help.subdomain.expires_at)}` : 'no end date'}`
              }
            />
          </RecordRows>
        </RecordFold>

        {/* 📸 Photos and jobs — photo space today (read-only: no cap exists to raise), Drive copies, the recap video. */}
        <RecordFold
          title="Photos and jobs"
          anchor="jobs"
          summary={
            help.drive === null
              ? `${COULD_NOT_LOAD} Drive copies`
              : `${formatCount(help.drive.waiting)} Drive ${help.drive.waiting === 1 ? 'copy' : 'copies'} waiting`
          }
          defaultOpen={openFold === 'jobs'}
        >
          <RecordRows label="Photos and jobs">
            {/* 🔎 Ruling 25 asked to raise a photo-space cap for a day. No such cap exists: Papic stores every photo,
                and the 40 GB web-copy ceiling (`lib/papic-storage-telemetry.ts`) is a measurement nothing enforces. So
                this row shows today's usage, read-only, and says so — it does not invent a cap to raise. */}
            <RecordRow
              title="Photo space today"
              line={
                help.photosToday === null
                  ? `${COULD_NOT_LOAD} today’s photo space`
                  : `${gbWords(help.photosToday.bytes)} added today · ${formatCount(help.photosToday.captures)} photos and clips · no daily cap is set, so there is nothing to raise`
              }
            />
            <RecordRow
              title="Drive copies"
              line={
                help.drive === null
                  ? `${COULD_NOT_LOAD} the Drive copies`
                  : help.drive.waiting === 0
                    ? 'Verified: no copy to the hosts’ Google Drive is waiting'
                    : `${formatCount(help.drive.waiting)} waiting · ${formatCount(help.drive.stranded)} past the automatic retries`
              }
              right={
                help.drive && help.drive.waiting > 0 ? (
                  <form action={adminFindAndHelp}>
                    <input type="hidden" name="op" value="event.drive_retry" />
                    <input type="hidden" name="event_id" value={eventId} />
                    <ActionButton tone="neutral" icon={<RotateCw aria-hidden strokeWidth={1.9} />} label="Try again" type="submit" />
                  </form>
                ) : null
              }
            />
            {/* The recap video is made in the hosts' own browser (lib/thank-you-video.ts: "the rails are the browser").
                No server render exists to run again, so this row is the honest status, read-only. */}
            <RecordRow
              title="Recap video"
              line={
                help.recap === null
                  ? `${COULD_NOT_LOAD} the recap video`
                  : help.recap === 'none'
                    ? 'Verified: none made yet'
                    : `${help.recap.status}${help.recap.failure_reason ? ` · ${help.recap.failure_reason}` : ''}${help.recap.at ? ` · ${fmtDate(help.recap.at)}` : ''} · made on the hosts’ phone, so only they can run it again`
              }
            />
          </RecordRows>
        </RecordFold>

        {/* 🗑 Danger (ruling 24) — Delete event, moved here from the Events list: a reason and the typed name. */}
        <RecordFold title="Danger" anchor="danger" summary="Delete event" danger defaultOpen={openFold === 'danger'}>
          <ul className="flex flex-col gap-1 text-sm text-ink/80" data-admin-delete-consequence="">
            {deleteWords.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
          <div className="mt-3">
            <ActSheet
              action={deleteEvent}
              label="Delete event"
              tone="danger"
              icon={<Trash2 aria-hidden strokeWidth={1.9} />}
              title={`Delete ${name} for good?`}
              hidden={{ event_id: eventId }}
              reasons={DELETE_REASONS}
              happens={deleteWords}
              notChanged={['Nothing comes back. If the hosts might want it again, archive it instead (Settings).']}
              told="Nobody is emailed. The delete is recorded in the admin audit log."
              submitLabel="Delete for good"
              submitTone="danger"
              submitIcon={<Trash2 aria-hidden strokeWidth={1.9} />}
            >
              <TypedField label={`Type the event’s name: ${name}`} fieldName="typed_name" required />
            </ActSheet>
          </div>
        </RecordFold>
      </RecordFolds>

      {sheetGuestId ? (
        <GuestSheet
          name={sheet && sheet !== 'missing' ? sheet.name : 'Guest'}
          closeHref={sheetClose}
        >
          {failure && openFold === 'sheet' ? (
            <p role="alert" className="rounded-lg bg-mulberry/10 p-3 text-sm text-mulberry">
              {failure}
            </p>
          ) : null}
          {notice && openFold === 'sheet' ? (
            <p role="status" className="rounded-lg bg-ink/5 p-3 text-sm text-ink">
              {notice}
            </p>
          ) : null}
          {sheet === null || sheet === undefined ? (
            <p role="alert" className="text-sm text-mulberry">
              {COULD_NOT_LOAD} this guest — the read was refused. Nothing about them is shown.
            </p>
          ) : sheet === 'missing' ? (
            <RecordEmpty>That guest is not on this event&rsquo;s list (or was removed).</RecordEmpty>
          ) : (
            <>
              <p className="text-sm text-ink/60">Guest · {name}</p>
              <RecordFacts
                label="The guest"
                items={[
                  ['Reply', REPLY_WORDS[sheet.rsvp_status as keyof typeof REPLY_WORDS] ?? 'Maybe'],
                  ['Group', sheet.groups === null ? COULD_NOT_LOAD : sheet.groups.length ? sheet.groups.join(', ') : 'None'],
                  ['Email', sheet.email ?? 'Not given'],
                  ['Mobile', sheet.mobile ?? 'Not given'],
                  ['Invite sent', sheet.invite_sent_at ? fmtTime(sheet.invite_sent_at) : 'Not marked yet'],
                  [
                    'Last opened',
                    sheet.last_opened === 'unread'
                      ? COULD_NOT_LOAD
                      : sheet.last_opened
                        ? fmtTime(sheet.last_opened)
                        : 'Not in the last day (only the last day is kept)',
                  ],
                  [
                    'Checked in',
                    checkedInAt === null ? COULD_NOT_LOAD : checkedInAt.get(sheet.guest_id) ? fmtTime(checkedInAt.get(sheet.guest_id) as string) : 'Not yet',
                  ],
                ]}
              />
              <p className="text-xs text-ink/60">Their email and mobile show here only. This opening is recorded in the admin audit log.</p>
              <RecordRows label="What you can do">
                <RecordRow title="Replace QR" right={replaceQrForm(sheet.guest_id, sheet.name, 'sheet-qr')} />
                <RecordRow
                  title="Send the invite again"
                  line={
                    sheetLink
                      ? 'Copy their link, send it where they wrote to you, then mark it sent.'
                      : doorRefused
                        ? 'Sending the invite again needs Help & messages.'
                        : sheetLinkRead === LINK_NOT_YOURS
                          ? 'Replace their QR first. Their new link then shows here for you to copy.'
                        : `${COULD_NOT_LOAD} their link.`
                  }
                  right={
                    sheetLink ? (
                      <>
                        <CopyButton value={sheetLink} label="Copy link" />
                        <ActSheet
                          action={adminFindAndHelp}
                          label="Mark sent"
                          tone="neutral"
                          icon={<Send aria-hidden strokeWidth={1.9} />}
                          title="Mark the invite as sent again?"
                          hidden={{ ...helpHidden, op: 'event.resend_invite', guest_id: sheet.guest_id }}
                          reasons={GUEST_FIX_REASONS}
                          happens={['Their invite shows as sent, now, on the hosts’ list.']}
                          notChanged={['Setnayan sends nothing to the guest. You send the link you copied.', 'Their QR and link stay the same.']}
                          told="Both hosts get one email: whose invite was sent again, and why."
                          submitLabel="Mark sent"
                          submitTone="brand"
                          submitIcon={<Send aria-hidden strokeWidth={1.9} />}
                        />
                      </>
                    ) : null
                  }
                />
                <RecordRow
                  title="Fix the name"
                  right={
                    <ActSheet
                      action={adminFindAndHelp}
                      label="Edit"
                      tone="neutral"
                      icon={<Pencil aria-hidden strokeWidth={1.9} />}
                      title="Fix this guest’s name?"
                      hidden={{ ...helpHidden, op: 'event.fix_guest_name', guest_id: sheet.guest_id }}
                      reasons={GUEST_FIX_REASONS}
                      happens={['The name changes on the list, the seat plan and the prints.']}
                      notChanged={['Their reply, seat, QR and link stay the same.']}
                      told="Both hosts get one email with the new name and why."
                      submitLabel="Save name"
                      submitTone="brand"
                      submitIcon={<Pencil aria-hidden strokeWidth={1.9} />}
                    >
                      <TypedField label="First name" fieldName="first_name" initial={sheet.first_name} maxLength={80} />
                      <TypedField label="Last name" fieldName="last_name" initial={sheet.last_name} maxLength={80} />
                    </ActSheet>
                  }
                />
                <RecordRow
                  title="Fix the group"
                  line={help.groups === null ? `${COULD_NOT_LOAD} this event’s groups` : help.groups.length === 0 ? 'This event has no groups.' : undefined}
                  right={
                    help.groups && help.groups.length > 0 ? (
                      <ActSheet
                        action={adminFindAndHelp}
                        label="Edit"
                        tone="neutral"
                        icon={<Pencil aria-hidden strokeWidth={1.9} />}
                        title="Move this guest to another group?"
                        hidden={{ ...helpHidden, op: 'event.fix_guest_group', guest_id: sheet.guest_id }}
                        reasons={GUEST_FIX_REASONS}
                        happens={['The guest is in the group you pick, and in no other group of this event.']}
                        notChanged={['Their reply, seat, QR and link stay the same.']}
                        told="Both hosts get one email with the new group and why."
                        submitLabel="Save group"
                        submitTone="brand"
                        submitIcon={<Pencil aria-hidden strokeWidth={1.9} />}
                      >
                        <fieldset className="flex flex-col">
                          <legend className="pb-1 text-sm text-ink/70">Group</legend>
                          {help.groups.map((gr, i) => (
                            <label key={gr.group_id} className="flex min-h-11 items-center gap-2 text-sm text-ink">
                              <input
                                type="radio"
                                name="group_id"
                                value={gr.group_id}
                                defaultChecked={sheet.group_ids?.includes(gr.group_id) ?? i === 0}
                              />
                              {gr.label}
                            </label>
                          ))}
                          <label className="flex min-h-11 items-center gap-2 text-sm text-ink">
                            <input type="radio" name="group_id" value="none" defaultChecked={sheet.group_ids?.length === 0} />
                            No group
                          </label>
                        </fieldset>
                      </ActSheet>
                    ) : null
                  }
                />
                <RecordRow
                  title="Fix the reply"
                  line={closed ? 'The guest list is finalized. Reopen it first (Guest list) to change a reply.' : undefined}
                  right={
                    closed ? null : (
                      <ActSheet
                        action={adminFindAndHelp}
                        label="Edit"
                        tone="neutral"
                        icon={<Pencil aria-hidden strokeWidth={1.9} />}
                        title="Fix this guest’s reply?"
                        hidden={{ ...helpHidden, op: 'event.fix_guest_reply', guest_id: sheet.guest_id }}
                        reasons={GUEST_FIX_REASONS}
                        happens={[
                          'The reply changes as if the hosts set it, marked as set by the hosts.',
                          'Can’t come frees their seat and their unnamed plus-one seats, as it does for the hosts.',
                        ]}
                        notChanged={['The couple and the honoree always attend; their reply cannot change.']}
                        told="Both hosts get one email with the new reply and why."
                        submitLabel="Save reply"
                        submitTone="brand"
                        submitIcon={<Pencil aria-hidden strokeWidth={1.9} />}
                      >
                        <fieldset className="flex flex-col">
                          <legend className="pb-1 text-sm text-ink/70">Reply</legend>
                          {(Object.keys(REPLY_WORDS) as Array<keyof typeof REPLY_WORDS>).map((k) => (
                            <label key={k} className="flex min-h-11 items-center gap-2 text-sm text-ink">
                              <input type="radio" name="reply" value={k} defaultChecked={k === sheet.rsvp_status} />
                              {REPLY_WORDS[k]}
                            </label>
                          ))}
                        </fieldset>
                      </ActSheet>
                    )
                  }
                />
              </RecordRows>
              {checkedInAt !== null && !checkedInAt.get(sheet.guest_id) ? (
                <form action={setEventFaceMode} className="flex justify-end">
                  <input type="hidden" name="event_id" value={eventId} />
                  <input type="hidden" name="intent" value="guest_check_in" />
                  <input type="hidden" name="guest_id" value={sheet.guest_id} />
                  <ActionButton tone="ok" main icon={<UserCheck aria-hidden strokeWidth={1.9} />} label="Check in" type="submit" />
                </form>
              ) : null}
            </>
          )}
        </GuestSheet>
      ) : null}
    </main>
  );
}
