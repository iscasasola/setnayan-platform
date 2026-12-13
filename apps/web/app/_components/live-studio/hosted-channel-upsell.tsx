import { CheckCircle2, Tv } from 'lucide-react';
import { InfoTip } from '@/app/_components/info-tip';
import { ChoosePlanSheet, type ChoosePlanSheetProps } from '@/app/_components/app-store/choose-plan-sheet';
import { LIVE_STUDIO_HOSTED_CHANNEL_SKU } from '@/lib/live-studio-control';
import { POOL_CHANNEL_SHARED_STRIKE_NOTICE } from '@/lib/live-studio-pool-only';

// 🧭 MOVED (Phase 8, owner Q35, 8 Dec 2026): from the Live Watch page into the control room's channel step, so the
// page that sells Live Watch has ONE button. Same section, same reads, same gates.

/**
 * "Rather have Setnayan run the channel?" — the OPTIONAL upsell (owner ruling
 * 2026-09-02). Deliberately its OWN <ChoosePlanSheet>, not folded into the
 * LIVE_STUDIO plan above: `AddOnStateCta` only renders a plan sheet in the
 * 'add' state (state-cta.tsx) — once an event owns Live Studio the hero CTA
 * becomes a bare "Open controller" link with no sheet at all, which would
 * strand a couple who bought Live Studio FIRST and only decides later that
 * they'd rather not run their own channel. This section is independent of
 * `stateCtx` entirely, so it is reachable before OR after Live Studio itself
 * is bought — matching "STACKS on LIVE_STUDIO, does not replace it".
 *
 * ⚠ HIDDEN ENTIRELY WHEN OFF SALE AND NOT OWNED (LS6, 2026-09-02). The SKU was
 * deactivated when LIVE_STUDIO's reprice broke the "the two SUM to ₱3,000" pairing
 * they were priced under, with no replacement figure given — see the LS6 migration.
 * `formatV2Sku` does not filter on `is_active`, so without this gate the section
 * would keep rendering a working-looking "Add hosted channel" button that the
 * generic retirement guard (checkout/actions.ts) only refuses at submit time — a
 * buy button that renders as if it works and silently does not. An event that
 * ALREADY owns it (none do, as of LS6 — zero orders) keeps seeing its confirmation
 * regardless of `onSale`, same as every other retired-but-still-owned SKU in this
 * codebase (LIVE_WALL, COUPLE_WEBSITE_PRO).
 */
export function HostedChannelUpsell({
  eventId,
  owns,
  onSale,
  priceLabel,
  priceCentavos,
  settings,
}: {
  eventId: string;
  owns: boolean;
  onSale: boolean;
  priceLabel: string;
  priceCentavos: number;
  settings: ChoosePlanSheetProps['settings'];
}) {
  if (!owns && !onSale) return null;
  return (
    // A web purchase: never in the iPhone app (the control room also skips it under `appleIap`).
    <section
      data-web-only=""
      aria-labelledby="hosted-channel-heading"
      className="border-t border-ink/10 space-y-3 py-5 sm:p-6"
    >
      <div className="space-y-1">
        <p className="sn-eye">Optional</p>
        <h2
          id="hosted-channel-heading"
          className="flex items-center gap-2 text-lg font-semibold tracking-tight"
        >
          <Tv aria-hidden className="h-5 w-5 text-terracotta" strokeWidth={1.75} />
          Have Setnayan run the channel
        </h2>
        <InfoTip labelAs="p" label="By default your broadcast goes out on your own YouTube" labelClassName="text-sm text-ink/70" className="max-w-prose" align="start">
          paste your watch
          link, or start your own broadcast, right in the controller. If you don&rsquo;t
          have live-stream access, or would rather not set it up yourself, add this and
          Setnayan supplies and runs the channel for you instead. It only changes which
          channel your broadcast goes to — everything else about Live Watch (cameras,
          cutting, guest-pick) is unaffected either way.
        </InfoTip>
        {/* 🚨 THE ONE THING A BUYER CANNOT WORK OUT FOR THEMSELVES, and the reason it
            sits INSIDE the add-on section rather than in the footnote: the risk this
            option carries is not the buyer's, it is every OTHER couple's. A Setnayan
            channel holds other weddings and their archives; YouTube counts strikes
            against the channel and terminates it at three, removing every video on
            it. Someone choosing to put their day on a shared channel is entitled to
            know their music choice reaches strangers' films.
            One constant, shared with /admin/live-studio-channels, so the buyer and
            the admin who places the event can never be told different stories. */}
        <p className="max-w-prose text-sm text-ink/70">{POOL_CHANNEL_SHARED_STRIKE_NOTICE}</p>
      </div>

      {owns ? (
        <p className="inline-flex items-center gap-2 text-sm text-ink">
          <CheckCircle2 aria-hidden className="h-4 w-4 text-[rgb(var(--color-ok))]" strokeWidth={2} />
          Setnayan is providing your channel for this event.
        </p>
      ) : (
        <ChoosePlanSheet
          eventId={eventId}
          triggerLabel="Add hosted channel"
          priceFromLabel={priceLabel === '—' ? undefined : `${priceLabel} / day`}
          plans={[
            {
              sku_code: LIVE_STUDIO_HOSTED_CHANNEL_SKU,
              name: 'Live Watch — hosted channel',
              scope:
                'Setnayan supplies and operates the YouTube channel your broadcast streams to. Buy alongside Live Watch, any time before or after — this does not include the multi-camera controller itself.',
              price: priceLabel,
              unit: ' / day',
              priceCentavos: String(priceCentavos),
            },
          ]}
          settings={settings}
          introCopy="For couples without live-stream access, or who'd rather not set one up themselves — Setnayan runs the channel so you don't have to."
          footnote="Apply-then-pay flow · we confirm price before payment. Stacks on Live Watch — buy this any time, before or after."
        />
      )}
    </section>
  );
}
