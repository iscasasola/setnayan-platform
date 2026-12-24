import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { requireAdmin } from '@/lib/admin/require-admin';
import { PageMasthead } from '@/app/_components/page-masthead';
import { TemplateFail, TemplateRow, TemplateRows, TemplateSection } from '@/app/_components/template-rows';
import { readLaunchOffer } from '@/lib/launch-offer.server';
import {
  formatLaunchCap,
  formatLaunchDate,
  isoToManilaLocal,
  launchOfferIsOpen,
  launchProEndsAtNow,
} from '@/lib/launch-offer';
import { FreeFeeWindowForm, LaunchOfferNumbersForm, SpecialToolsDateForm } from './launch-offer-form';
import { AreaFence } from '@/app/admin/_components/area-fence';

export const dynamic = 'force-dynamic';

/**
 * THE LAUNCH OFFER — the one admin page the owner asked for.
 *
 * ⚖ OWNER, 2026-10-08: the first 2,000 platform bookings are fee-free; Pro is
 * free until then and ends at the end of that 4-week cycle; 50 free Papic
 * credits per booked event; *"ONE admin page, admin-editable, never
 * hard-coded."* ⚖ 2026-10-12 #3–#6: the 2,000 counts Setnayan-sourced bookings
 * at fee creation; launch bookings do not use up a supplier's free first booking
 * (one since 2026-10-23, was five); free
 * Pro's end is ONE platform-wide date, shown here; the credits are granted once
 * per launch-waived charge.
 *
 * What it shows, every number read live (migration 20271268832636):
 *   · on / off, and when it started and ended;
 *   · the HONEST count — ledger rows that took a place, not a guess;
 *   · the date free Pro ends (the stamped one once closed; while open, the end
 *     of the cycle running now, which rolls forward);
 *   · the three numbers, editable;
 *   · the free-fee window (`booking_fee_free_from/until`) — it worked in SQL
 *     and had no screen (audit 2026-10-12, C9) — and its required reason
 *     (DECISION_LOG 2026-09-23 #3), kept only in `admin_audit_log.reason`.
 *
 * ⚠ A FAILED READ SAYS SO. It never renders as "off" or "0 used".
 */
export default async function AdminLaunchOfferPage() {
  await requireAdmin();
  const admin = createAdminClient();
  const offer = await readLaunchOffer(admin);
  const { data: win, error: winErr } = await admin
    .from('platform_settings')
    .select('booking_fee_free_from, booking_fee_free_until, special_tools_paid_from')
    .eq('id', 1)
    .maybeSingle();
  if (winErr) logQueryError('admin/launch-offer.window', winErr);
  const w = (win ?? {}) as { booking_fee_free_from?: string | null; booking_fee_free_until?: string | null; special_tools_paid_from?: string | null };
  // The window's reason lives only in the admin-only audit log — the latest window edit's row.
  // A failed read just leaves the box empty: saving an open window still demands a reason.
  const { data: lastWindowEdit, error: reasonErr } = await admin
    .from('admin_audit_log')
    .select('reason')
    .eq('action', 'booking_fee_free_window_edit')
    .eq('target_id', 'launch_offer')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (reasonErr) logQueryError('admin/launch-offer.window-reason', reasonErr);
  const windowOpen = Boolean(w.booking_fee_free_from || w.booking_fee_free_until);
  const storedReason = windowOpen ? ((lastWindowEdit as { reason?: string | null } | null)?.reason ?? '') : '';

  const now = Date.now();
  const open = offer ? launchOfferIsOpen(offer, now) : false;
  const proEnds = offer ? formatLaunchDate(launchProEndsAtNow(offer, now)) : null;
  const state = !offer
    ? null
    : offer.closedAt
      ? `Ended ${formatLaunchDate(offer.closedAt) ?? ''}`.trim()
      : open
        ? 'On — taking bookings'
        : offer.enabled
          ? 'On — not taking bookings yet'
          : 'Off';

  // 📐 ADMIN CLEAN PORT (owner "ok", 19 Nov 2026 — reposition only): the pinned row names the page; the three facts
  // are one frame of rows (no tile, no mono capitals); a failed read is amber, never "off".
  return (
    <div className="mx-auto w-full max-w-[760px] px-4 pb-8 pt-2 sm:px-6">
      <PageMasthead title="Launch offer" />

      {!offer ? (
        <TemplateSection label="The offer" first data="offer">
          <TemplateFail data="offer">
            Could not load the launch offer right now — this is <strong>not</strong> the same as
            it being off. Refresh to try again.
          </TemplateFail>
        </TemplateSection>
      ) : (
        <>
          <TemplateSection label="Status" first data="status">
            <TemplateRows label="Launch offer status">
              <TemplateRow
                data="status"
                title="Status"
                line={offer.startedAt ? `Started ${formatLaunchDate(offer.startedAt)}` : undefined}
                right={<span className="text-[14px] font-semibold text-ink">{state}</span>}
              />
              <TemplateRow
                data="used"
                title="Fee-free bookings used"
                right={
                  <span className="text-[14px] font-semibold tabular-nums text-ink">
                    {formatLaunchCap(offer.used)}
                    {offer.cap ? ` of ${formatLaunchCap(offer.cap)}` : ''}
                  </span>
                }
              />
              <TemplateRow
                data="pro-ends"
                title="Free Pro ends"
                line={
                  offer.closedAt
                    ? 'The end of the cycle running when the offer ended.'
                    : offer.enabled
                      ? 'Moves forward each cycle until the offer ends.'
                      : 'Set when the offer is on.'
                }
                right={<span className="text-[14px] font-semibold text-ink">{proEnds ?? '—'}</span>}
              />
            </TemplateRows>
          </TemplateSection>

          <TemplateSection label="The offer" data="offer">
            <AreaFence area="prices_promos" level="escalated">
              <LaunchOfferNumbersForm
                cap={offer.cap}
                papicCredits={offer.papicCredits}
                cycleDays={offer.cycleDays}
                enabled={offer.enabled}
                closed={Boolean(offer.closedAt)}
              />
            </AreaFence>
          </TemplateSection>
        </>
      )}

      <TemplateSection label="Free-fee window" data="window">
        {winErr ? (
          <TemplateFail data="window">
            Could not load the free-fee window right now — refresh to try again.
          </TemplateFail>
        ) : (
          <AreaFence area="prices_promos" level="escalated">
            <FreeFeeWindowForm
              from={isoToManilaLocal(w.booking_fee_free_from ?? null)}
              until={isoToManilaLocal(w.booking_fee_free_until ?? null)}
              reason={storedReason}
            />
          </AreaFence>
        )}
      </TemplateSection>

      <TemplateSection label="Special tools · Pro and up" data="special-tools">
        {winErr ? (
          <TemplateFail data="special-tools">Could not load the date right now — refresh to try again.</TemplateFail>
        ) : (
          <AreaFence area="prices_promos" level="escalated">
            <SpecialToolsDateForm from={isoToManilaLocal(w.special_tools_paid_from ?? null)} />
          </AreaFence>
        )}
      </TemplateSection>
    </div>
  );
}
