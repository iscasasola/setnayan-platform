import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { fetchVendorPools, fetchVendorServicesForPicker } from '@/lib/vendor-schedule';
import { fetchVendorServices } from '@/lib/vendor-services';
import { VENDOR_CATEGORY_LABEL } from '@/lib/vendors';
import { DAILY_CAPACITY_MAX } from '@/lib/vendor-tier-caps';
import { isLockHandshakeEnabled } from '@/lib/lock-handshake-flag';
import { manilaTodayIso } from '@/lib/vendor-cashflow';
import { createCalendar, editCalendar, reassignCategoryPool, updatePoolCapacity } from '../../calendar/actions';
import { DaysSettings } from './dates-folds';
import { vendorAutoReplyEnabled } from '@/lib/vendor-autoreply-flag';
import { AutoReplySection } from '../../shop/_components/autoreply-section';
import type { CustomersSegment } from '../segments';
import { logQueryError } from '@/lib/supabase/error-detect';
import { DatesRow } from './dates-row';
import { routes } from '@/lib/routes';
import { canManageVendor, resolveVendorStanding } from '@/lib/vendor-role';
import { bookingWindowOf } from '@/lib/booking-window';

/**
 * 🗂 CLIENTS ⚙ (five tabs, owner 1 Dec 2026 — drawing clients-gear): three rows on top, each the SHIPPED place, linked,
 * never re-coded —
 *   Money           the shipped Money view (Received · To come in · the booking-fee bills), `?seg=money`;
 *   Chat forms      the shipped chat-form maker (the Forms Maker), `/vendor-dashboard/shop?maker=forms`;
 *   Phone calendar  the shop's bookings as one `.ics` feed.
 * LEFT the ⚙: Getting paid (→ Shop › Settings › Getting paid) and Booked QRs (→ Shop › Promote › My QRs).
 */
export const CLIENTS_GEAR_ROWS = [
  { key: 'money', title: 'Money', line: 'Received, to come in, booking fees', href: routes.vendorDashboard.customers({ seg: 'money' }) },
  { key: 'chat-forms', title: 'Chat forms', line: 'Forms you send to clients in the chat', href: `${routes.vendorDashboard.shop.index()}?maker=forms` },
  { key: 'phone-calendar', title: 'Phone calendar', line: 'Your bookings in your phone’s calendar', href: '/vendor-dashboard/customers/calendar.ics' },
] as const;

/**
 * ⚙ CUSTOMERS SETTINGS — the sheet's rows (owner 2026-10-28, DECISION_LOG "SUPPLIER DASHBOARD APPROVED — EVERYTHING IN
 * PLACE, A ⚙ PER PAGE": "Customers ⚙ = getting paid + booking terms + teams/days"; prototype `custSettings()`).
 *
 * Drawn ONLY when the ⚙ is open (`?gear=1`, `customers-settings.tsx`), so a Customers visit never pays these reads.
 * Every row is a SHIPPED editor, mounted — not redrawn:
 *
 *   GETTING PAID     the shop's payment options (`payment-options/surface.tsx`, the same editor Your details › How
 *                    clients pay you mounts), its saves coming back here (`return_to=customers`).
 *   TEAMS AND DAYS   How far away you take bookings (At least · At most, owner 2026-11-19) · Your halls · How many a day (each schedule's counter, its name and services, a new schedule) ·
 *                    Exact time slots · Phone calendar — the rows Dates used to fold (`DaysSettings`), moved.
 *   BOOKED QRs       one row (Supplier Build 2 lane E; prototype v118 `custSettings` "Booked QRs · One-time codes ·
 *                    waiting · used · deleted"): it opens the shipped Booked QRs list (the QR codes page, ledger open).
 *                    Its count is ONE head read of this shop's waiting codes; refused, the row says no number.
 *   AUTO-REPLY       the shipped `AutoReplySection`, mounted UNCHANGED (THE ONE BUILD, 8 Nov 2026 · spec §9 #6): it
 *                    answers a client's first message, so it lives with Clients. Still behind its own switch
 *                    (`vendorAutoReplyEnabled`, zero reads when off). C4 removes the Your-page mount once this lands.
 *
 * ⏳ BOOKING TERMS (owner 2026-10-28: shop defaults — a downpayment as a % OR an exact ₱, the refund window, the
 * wording — that pre-fill every new service card and quote) has NO column to save to: today each card carries its own
 * schedule (`vendor_service_payment_schedules`). A row that saved nothing would be a fake door, so it is not drawn here;
 * it is its own build (a column set + the card and quote makers reading it).
 */

/** A save's answer, said once at the top of the sheet (`gnotice` — the ⚙'s own, so Dates' toast does not repeat it). */
const GEAR_NOTICES: Record<string, { tone: 'ok' | 'note' | 'bad'; text: string }> = {
  capacity_saved: { tone: 'ok', text: 'How many a day — saved.' },
  capacity_clamped: { tone: 'note', text: `Saved at ${DAILY_CAPACITY_MAX} a day — the most a calendar takes.` },
  pool_saved: { tone: 'ok', text: 'Saved — those services share that schedule now.' },
  calendar_created: { tone: 'ok', text: 'Schedule made.' },
  calendar_saved: { tone: 'ok', text: 'Schedule saved.' },
  booking_window_saved: { tone: 'ok', text: 'How far away you take bookings — saved.' },
  bad_booking_window: { tone: 'bad', text: 'Pick At least and At most from the list. Nothing was saved.' },
  bad_name: { tone: 'bad', text: 'It needs a name. Nothing was saved.' },
  bad_capacity: { tone: 'bad', text: 'How many a day must be 1 or more. Nothing was saved.' },
  bad_pool: { tone: 'bad', text: 'Pick which schedule it belongs to. Nothing was saved.' },
  save_failed: { tone: 'bad', text: 'That did not go through. Nothing changed — please try again.' },
};

const VENUE_KINDS = new Set(['venue', 'religious_venue']);

function categoryLabel(key: string): string {
  return (VENDOR_CATEGORY_LABEL as Record<string, string>)[key] ?? key.replace(/_/g, ' ');
}

export async function CustomersSettingsBody({
  seg,
  search,
  daysTools = null,
}: {
  seg: CustomersSegment;
  search: { m?: string; gnotice?: string; gmsg?: string; gerror?: string };
  /**
   * 🧹 The month's own tools — Not available · Waiting list · QR codes, the SHIPPED `DatesFolds` the Clients page draws
   * from what it already read (owner "Yes, all three", 19 Nov, Q2: they left the foot of the page for here). Drawn under
   * How many a day, inside Teams and days. Null on a ⚙ opened anywhere that has no month.
   */
  daysTools?: ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');
  const vendorProfileId = profile.vendor_profile_id;
  // Whose the days are to set: the schedules and the numbers are the owner's; the days not available and the waiting
  // list's clients also a Shop Manager's. A role not read keeps the controls — the save itself answers (`calendar/actions.ts`).
  const owns = profile.user_id === user.id;
  const standing = owns ? null : await resolveVendorStanding(supabase, user.id).catch(() => null);
  const manages = standing === null || canManageVendor(standing.role);

  const thisMonth = manilaTodayIso().slice(0, 7);
  const month = /^\d{4}-\d{2}$/.test(search.m ?? '') ? (search.m as string) : thisMonth;
  const namedCalendars = process.env.NEXT_PUBLIC_NAMED_CALENDARS_ENABLED !== 'false';
  const [pools, services, pickerServices, windowRead] = await Promise.all([
    fetchVendorPools(supabase, vendorProfileId),
    fetchVendorServices(supabase, vendorProfileId),
    namedCalendars ? fetchVendorServicesForPicker(supabase, vendorProfileId) : Promise.resolve([]),
    // 📅 How far away the shop takes bookings (owner 2026-11-19) — its own row, read through its own session.
    supabase.from('vendor_profiles').select('booking_min_days, booking_max_months').eq('vendor_profile_id', vendorProfileId).maybeSingle(),
  ]);
  // ⚠ A refused read is not "Same day · 3 years" — the row then says it could not load.
  if (windowRead.error) logQueryError('CustomersSettingsBody.bookingWindow', windowRead.error, { vendorProfileId }, 'graceful_degrade');
  const bookingWindow = windowRead.error ? null : bookingWindowOf(windowRead.data as { booking_min_days: number | null; booking_max_months: number | null } | null);
  const venue = pools.some((p) => p.isHall) || services.some((s) => VENUE_KINDS.has(String(s.category ?? '')));
  const notice = search.gnotice ? GEAR_NOTICES[search.gnotice] : undefined;

  return (
    <div data-customers-settings-body="">
      {notice ? (
        <p
          role="status"
          className="mb-2 text-[13px] font-medium"
          style={{ color: notice.tone === 'bad' ? 'rgb(var(--color-danger))' : notice.tone === 'ok' ? 'rgb(var(--color-ok))' : undefined }}
          data-customers-settings-notice={search.gnotice}
        >
          {notice.text}
        </p>
      ) : null}

      <div data-customers-settings-section="clients">
        {CLIENTS_GEAR_ROWS.map((r) => (
          <DatesRow
            key={r.key}
            data={`customers-gear-${r.key}`}
            title={r.title}
            line={r.line}
            href={r.href}
            download={r.key === 'phone-calendar' ? 'setnayan-bookings.ics' : undefined}
          />
        ))}
      </div>

      <p className="home-k2 pt-4" data-customers-settings-section="days">
        Teams and days
      </p>
      {owns ? null : (
        <p className="py-3 text-sn-base text-ink/70" data-customers-settings-whose={manages ? 'owner' : 'managers'}>
          {manages ? 'Only the shop’s owner changes the schedules, how many a day and the waiting list.' : 'The shop’s owner sets the schedules. The owner or a Shop Manager marks the days not available.'}
        </p>
      )}
      {manages ? <DaysSettings
        month={month}
        seg={seg}
        calendars={pools.map((p) => ({
          poolId: p.poolId,
          label: p.label,
          name: p.calendarName ?? p.label,
          capacity: p.capacity,
          isHall: p.isHall === true,
          seated: p.seatedCapacity ?? null,
          standing: p.standingCapacity ?? null,
          line: p.categories.map(categoryLabel).join(', '),
          serviceIds: p.serviceIds,
          categories: p.categories.map((c) => ({ key: c, label: categoryLabel(c) })),
        }))}
        ceiling={DAILY_CAPACITY_MAX}
        namedCalendars={namedCalendars}
        services={pickerServices.map((s) => ({ serviceId: s.serviceId, label: s.label, poolId: s.poolId }))}
        slotsHref="/vendor-dashboard/shop"
        // The Phone calendar is the ⚙'s own top row now (`CLIENTS_GEAR_ROWS`) — one door.
        icsHref={null}
        approveFirst={isLockHandshakeEnabled()}
        venue={venue}
        bookingWindow={bookingWindow}
        actions={{ updatePoolCapacity, createCalendar, editCalendar, reassignCategoryPool }}
      /> : null}
      {manages ? daysTools : null}

      {manages && vendorAutoReplyEnabled() ? (
        <>
          <p className="home-k2 pt-4" data-customers-settings-section="auto-reply">
            Auto-reply
          </p>
          <div id="auto-reply" className="scroll-mt-24">
            <AutoReplySection vendorProfileId={vendorProfileId} />
          </div>
        </>
      ) : null}
    </div>
  );
}
