import { PartClosed } from '@/app/dashboard/[eventId]/_components/part-closed';
import { toolIsClosed } from '@/lib/part-closed.server';
import { eventEntitlementClient, viewerHostsThisEvent } from '@/lib/event-entitlement-client.server';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/auth';
import { eventOwnsSku, eventSkuActive } from '@/lib/entitlements';
import { buildThankYouVideoPlan } from '@/lib/thank-you-video';
import { readV2Sku } from '@/lib/v2/sku-catalog-v2';
import { resolveServiceSellability } from '@/lib/v2-catalog';
import { fetchPlatformSettings, getEffectiveVatRatePct } from '@/lib/platform-settings';
import { PageMasthead } from '@/app/_components/page-masthead';
import { StudioBuyHero } from '@/app/dashboard/[eventId]/studio/_components/studio-buy-hero';
import { addOnHeroCopy } from '@/lib/add-ons-catalog';
import { formatPhp } from '@/lib/orders';
import { ThankYouMaker, type ThankYouSaveCheckout } from './_components/thank-you-maker';
import { getIapGate } from '@/lib/request-platform';
import { STORE_SHELL_NO_PAY_SETTINGS } from '@/lib/store-shell';
import { thankYouVideoHref } from '@/lib/memories-keepsakes';

const SKU_CODE = 'PAPIC_ADDON_THANK_YOU';
/** Name + promise from the one catalogue record every Studio row reads. */
const HERO = addOnHeroCopy('thank-you');

export const metadata = { title: 'Thank-You Video · Memories' };
export const dynamic = 'force-dynamic';

/**
 * /dashboard/[eventId]/memories/thank-you — the Thank-You Video maker.
 *
 * 🎬 ITS HOME IS MEMORIES (owner 2026-10-27, DECISION_LOG "THE THANK-YOU VIDEO MOVES TO MEMORIES", R3 of
 * `EVENT_MENU_REORG_BUILD_PLAN_2026-10-27.md`): the page moved whole from `/studio/thank-you`, next to the event's
 * gallery — Memories' keepsake row (Thank You) is its door. The old address forwards here in the middleware
 * (`lib/legacy-redirects.ts`, owner 2026-10-28 *"all mapping will be kept"*), held by
 * `lib/r3-thank-you-forwards.test.ts`.
 *
 * ─── WHY THIS PAGE EXISTS ──────────────────────────────────────────────────
 * `PAPIC_ADDON_THANK_YOU` has been on sale at ₱2,499 since 2026-07-10 with **no
 * screen, no maker and no render step anywhere**. A couple could pay and receive
 * nothing at all. Owner ruled "BUILD IT" on 2026-08-10.
 *
 * ─── THE RENDER HAPPENS IN THE BROWSER ─────────────────────────────────────
 * Server assembles the PLAN (which photos, which owned track); the couple's own
 * browser encodes it via `lib/reel-render.ts` — the same engine already shipping
 * on Patiktok, Guest Stories and the creator teaser. Owner-locked 2026-06-18:
 * ₱0 server compute, no server ffmpeg. 🔑 The server render QUEUE is a phantom
 * (every job table empty in prod, no worker anywhere in the repo, and the one
 * that looked like a worker was deleted 2026-08-09 for faking completion) —
 * building against it would have shipped a film that queues forever.
 *
 * ─── UNOWNED: MAKE IT FREE, PAY AT "SAVE TO MY PHONE" (2026-09-30) ────────
 * This used to be a locked panel: "Add it from your Studio" + "Back to
 * Studio". But /studio redirects to Our Services, whose Thank-You Video part
 * opens THIS page again — a loop with no way to buy anywhere in it. Now the
 * couple makes and watches the film for free, and the price is asked at the
 * final action — "Save to my phone" opens the shipped `InlineCheckoutDrawer`
 * in place (owner rules: ◆ Pro never blocks; ask at the final action; no
 * go-edit-elsewhere links). The same shape Patiktok's pay-to-save uses.
 *
 * ⚠ The plan is now built for an unowned visitor too. It runs under the
 * couple's own RLS client with the public consent gates (see below), so it
 * reads nothing an owner would not.
 *
 * ⚠ The film is encoded in the browser, so "pay to save" is a door, not a
 * vault: the preview player hides its download control, and the Save button
 * only exists once the SKU is active. That matches Patiktok's posture.
 *
 * 🆓 FREE FOR EVERY EVENT SINCE 2026-10-26 (owner: *"let us remove thank you from the inapp purchase"* → *"make it
 * free for now"*). `PAPIC_ADDON_THANK_YOU` is in `FREE_FOR_ALL_SKUS`, so `eventSkuActive` answers yes for every event:
 * `checkout` stays null, the page opens on its masthead, and "Save to my phone" downloads straight away — on the web
 * and in the app (its App Store product is retired). The unowned branches below stay for the day a price returns.
 */
export default async function ThankYouVideoPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${thankYouVideoHref(eventId)}`);
  // 🚪 A non-host gets the layout's own answer, never a crash (`viewerHostsThisEvent`, lib/event-entitlement-client.server.ts).
  if (!(await viewerHostsThisEvent(eventId))) notFound();
  if (await toolIsClosed(eventId, 'photos')) return <PartClosed part="photos" />;

  const supabase = await createClient();

  // ⚠ The ENTITLEMENT gate is here, not in the plan builder. Folding a paywall
  // into a data assembler puts the money decision somewhere nobody looks for it.
  // The EVENT holds it, not the person who paid (owner 2026-10-02) — the one
  // host-facing resolver, for both this read and the pending-order read below.
  const ent = await eventEntitlementClient(eventId);
  const owned = await eventSkuActive(ent, eventId, SKU_CODE);

  // Unowned: what "Save to my phone" needs to open the checkout in place.
  // `eventOwnsSku` counts a submitted order, so owned-but-not-active = a
  // payment being confirmed (never a second buy). Prices come from the
  // catalogue only (formatV2Sku → platform_retail_catalog_v2), never typed.
  let checkout: ThankYouSaveCheckout | null = null;
  /* 🍎 THE iPHONE APP, WHERE APPLE SELLS (`getIapGate().iap`; owner 2026-10-23, "five more Apple products"): the page
     opens there (lib/store-shell.ts `IAP_OPENED_ROUTE`); "Save to my phone" is Apple's sheet and no web price is drawn
     — not in the hero, not on the button. With `iap` false nothing below changes. */
  const appleIap = (await getIapGate()).iap;
  if (!owned && appleIap) {
    // No price, no VAT, no bank or GCash details are read or shipped to the app (review of #6844).
    const [pendingOrder, sellability] = await Promise.all([
      eventOwnsSku(ent, eventId, SKU_CODE).catch(() => false),
      resolveServiceSellability(SKU_CODE),
    ]);
    checkout = {
      pending: pendingOrder,
      priceUnread: false,
      priceCentavos: null,
      pricePhp: null,
      vatRatePct: 0,
      settings: STORE_SHELL_NO_PAY_SETTINGS,
      apple: sellability === 'sellable',
    };
  } else if (!owned) {
    const [pendingOrder, sellability, skuRead, settings, vatRatePct] = await Promise.all([
      eventOwnsSku(ent, eventId, SKU_CODE).catch(() => false),
      resolveServiceSellability(SKU_CODE),
      readV2Sku(SKU_CODE).catch(() => ({ record: null, readFailed: true })),
      fetchPlatformSettings(supabase),
      getEffectiveVatRatePct(supabase),
    ]);
    const sku = skuRead.record;
    checkout = {
      pending: pendingOrder,
      // M-03 (final check): a failed price read is said, never drawn as "isn't on sale".
      priceUnread: sellability === 'sellable' && skuRead.readFailed,
      priceCentavos:
        sellability === 'sellable' && sku?.price_centavos != null ? String(sku.price_centavos) : null,
      pricePhp: sellability === 'sellable' ? (sku?.price_php ?? null) : null,
      vatRatePct,
      settings,
    };
  }

  // Runs under the couple's OWN RLS-bound client, and `fetchTeaserFrames` inside
  // applies the public consent gates — so this cannot surface an unconsented
  // guest's photo even though the caller owns the event.
  const plan = await buildThankYouVideoPlan(supabase, eventId);

  return (
    <div className="sn-col space-y-6 py-8">
      {/* Unowned, this page now asks for money (at "Save to my phone"), so it
          opens with the product's name, promise and price — the buy hero.
          Owned, it is a page the couple lives in: the shared masthead, which
          carries the back chevron. One h1 either way (opposite arms). */}
      {checkout && !checkout.pending ? (
        <StudioBuyHero
          productName={HERO.label}
          promise={HERO.blurb}
          price={checkout.pricePhp != null ? formatPhp(checkout.pricePhp) : undefined}
          priceNote={
            checkout.pricePhp != null ? 'Make it free — pay only to save it to your phone' : undefined
          }
        />
      ) : (
        <PageMasthead title="Thank-You Video" />
      )}

      <ThankYouMaker plan={plan} eventId={eventId} checkout={checkout} />
    </div>
  );
}
