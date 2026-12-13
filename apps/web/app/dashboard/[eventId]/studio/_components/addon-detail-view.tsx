import { eventEntitlementClient } from '@/lib/event-entitlement-client.server';
import Link from 'next/link';
import { studioHubHref } from '@/lib/studio-hub';
import { isStoreShellRequest } from '@/lib/request-platform';
import { notFound, redirect } from 'next/navigation';
import { Rocket, Clock3, ArrowRight, AlertCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { formatPhp } from '@/lib/orders';
import { ADD_ONS, addOnHref } from '@/lib/add-ons-catalog';
import { addOnDetail } from '@/lib/add-ons-detail';
import { readV2Sku } from '@/lib/v2/sku-catalog-v2';
import { PRICE_UNREAD } from '@/lib/php';
import { firstPackHolding, singleForServiceCode } from '@/lib/event-services';
import { EVENT_PLAN_NAMES } from '@/lib/event-plans';
import { routes } from '@/lib/routes';
import {
  AppStoreLayout,
  type PlanRow,
  type PreviewItem,
} from '@/app/_components/app-store/layout';
import { InspectorColumn } from '@/app/_components/inspector/inspector-column';

/**
 * True when `addon` resolves to a renderable AddOnDetailView (the same guard the
 * component uses below to `notFound()`). The Studio hub uses this to gate which
 * catalog rows become desktop inspector triggers — a row that would `notFound()`
 * inside the inspector must keep navigating instead, so the page never 500s.
 */
export function isInspectableAddon(addon: string): boolean {
  const entry = ADD_ONS.find((a) => a.key === addon);
  const detail = addOnDetail(addon);
  return Boolean(
    entry && detail && addon !== 'panood' && entry.status !== 'coming_soon',
  );
}

// Shared App Store-style detail renderer for couple-side in-app services.
//
// Mounted once, by the catalog-driven route studio/about/[addon]/page.tsx. That
// route lives under the LITERAL `about` segment (not studio/[addon]/about) on
// purpose: most features own their own literal folder (studio/papic/,
// studio/save-the-date/, …), and a literal segment shadows the [addon] dynamic
// sibling without backtracking — so studio/<key>/about would 404 / fall through
// to the feature's own builder. Routing every detail page under
// studio/about/<key> keeps it clear of every feature folder. See
// appStoreDetailHref() in lib/add-ons-catalog.ts.
//
// One renderer, content per feature in lib/add-ons-detail.ts. Pricing renders
// LIVE from the admin catalog (platform_retail_catalog_v2) by serviceKey — this
// view is never a price source (owner: "admin pricing controls all prices").
// The primary CTA hands off to the feature's own functional surface, which
// already owns the buy / launch flow.

/** Metadata title for an add-on's About page. */
export function addOnAboutTitle(addon: string): string {
  const entry = ADD_ONS.find((a) => a.key === addon);
  return entry ? `${entry.label} · Setnayan` : 'Studio · Setnayan';
}

export async function AddOnDetailView({
  eventId,
  addon,
  variant = 'page',
}: {
  eventId: string;
  addon: string;
  /** 'inspector' wraps the same body in the sticky inspector column (no back
   *  link; ✕ close + "Open full page ↗" own wayfinding). */
  variant?: 'page' | 'inspector';
}) {
  const entry = ADD_ONS.find((a) => a.key === addon);
  const detail = addOnDetail(addon);
  // Panood owns a bespoke detail page; coming-soon features and anything
  // without authored content fall through to the placeholder/redirect route.
  if (!entry || !detail || addon === 'panood' || entry.status === 'coming_soon') {
    notFound();
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: event } = await supabase
    .from('events')
    .select('event_id')
    .eq('event_id', eventId)
    .maybeSingle();
  if (!event) notFound();

  // Live admin-catalog price (display only) + this event's order status for
  // the feature, fetched together. A catalog miss only blanks the price label.
  // The order is read through the one host-facing resolver (owner 2026-10-02: a
  // purchase unlocks the EVENT) — `orders` RLS is purchaser-scoped, so through
  // `supabase` a co-host who did not place the order was offered it again.
  const ent = await eventEntitlementClient(eventId);
  const [skuRead, orderRead] = await Promise.all([
    entry.serviceKey
      ? readV2Sku(entry.serviceKey).catch(() => ({ record: null, readFailed: true }))
      : Promise.resolve({ record: null, readFailed: false }),
    entry.serviceKey
      ? Promise.resolve(
          ent
          .from('orders')
          .select('status')
          .eq('event_id', eventId)
          .eq('service_key', entry.serviceKey)
          .not('status', 'in', '("cancelled","refunded","lapsed")')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()
          .then((r) => ({ row: r.data, readFailed: Boolean(r.error) })),
        ).catch(() => ({ row: null, readFailed: true }))
      : Promise.resolve({ row: null, readFailed: false }),
  ]);
  const sku = skuRead.record;
  const orderRow = orderRead.row;

  const isFree = entry.tier === 'free';
  // Variable/per-unit services (Papic per-camera) never show a single flat SKU
  // price here — their own surface owns the live multi-SKU pricing.
  // S-01 (final check): a failed price read says so; a failed order read never offers "Get" again (a second purchase).
  const priceLabel =
    sku && !entry.variablePricing ? formatPhp(sku.price_php) : skuRead.readFailed && !entry.variablePricing ? PRICE_UNREAD : null;
  const orderUnread = orderRead.readFailed && !isFree;
  const status = orderRow?.status ?? null;
  const isActive = status === 'paid' || status === 'fulfilled';
  const isPending = status === 'submitted' || status === 'awaiting_payment';

  const surfaceHref = addOnHref(addon, eventId);
  // 🍎 Read here (it was read further down): the buy door below differs in the iPhone app.
  const storeShell = await isStoreShellRequest();
  // 🛒 ONE WAY TO BUY (Phase 8, owner question 34, 8 Dec 2026: "the button opens Event services, then the pay page"):
  // an add-on Event services sells as a single opens it there, ready; any other add-on keeps its own page, and the
  // iPhone app keeps its own path (Apple sells there). 🏷 INCLUDED IN (question 38): the ONE plan that holds it.
  const single = singleForServiceCode(entry.serviceKey);
  const buyHref = single && !storeShell ? routes.dashboard.eventServices(eventId, single) : surfaceHref;
  const includedPack = single && !storeShell ? firstPackHolding(single) : null;

  // App Store "GET / OPEN" CTA — hands off to the feature's own surface, which
  // owns the buy/launch flow. Label + tone reflect the resolved state.
  // "Verifying", matching app-store/state-cta.tsx (owner 2026-08-01). This
  // surface resolves its own state rather than sharing that component, so the
  // wording has to be changed in BOTH places or the same order reads
  // "Verifying" on one screen and "Pending review" on the next.
  // Clickable on purpose — it opens the order so the couple can see the
  // reference and payment status. The feature stays locked server-side via
  // eventSkuActive → checkOrderActive ('paid'/'fulfilled' only).
  const cta = orderUnread ? (
    <Link
      href={`/dashboard/${eventId}/orders`}
      className="ab ab-neutral"
      title="We couldn't check whether you already ordered this. Your orders list shows it."
    >
      <AlertCircle aria-hidden className="h-4 w-4" strokeWidth={1.75} />
      Couldn&rsquo;t check your order
    </Link>
  ) : isPending ? (
    <Link
      href={`/dashboard/${eventId}/orders`}
      className="ab ab-warn"
      title="We're checking your payment — this opens as soon as it's confirmed."
    >
      <Clock3 aria-hidden className="h-4 w-4" strokeWidth={1.75} />
      Verifying
    </Link>
  ) : isActive || isFree ? (
    <Link
      href={surfaceHref}
      className="ab ab-brand ab-main"
    >
      <Rocket aria-hidden className="h-4 w-4" strokeWidth={2} />
      Open
    </Link>
  ) : (
    <span className="flex flex-col items-start gap-1.5">
      <Link
        href={buyHref}
        className="ab ab-brand ab-main"
        data-addon-buy={single ? 'event-services' : 'own-page'}
      >
        {priceLabel ? `Get · ${priceLabel}` : 'Get'}
        <ArrowRight aria-hidden className="h-4 w-4" strokeWidth={2} />
      </Link>
      {includedPack ? (
        <span className="text-sn-12 text-ink/70" data-addon-included-in={includedPack}>
          Included in {EVENT_PLAN_NAMES[includedPack]}
        </span>
      ) : null}
    </span>
  );

  const statusPill = isActive
    ? { label: 'Active on this event', tone: 'success' as const }
    : isPending
      ? { label: 'Verifying payment', tone: 'accent' as const }
      : isFree
        ? { label: 'Free', tone: 'muted' as const }
        : entry.freeTrial
          ? { label: entry.freeTrial, tone: 'accent' as const }
          : undefined;

  const preview: PreviewItem[] = detail.preview.map((p) => ({
    context: p.context,
    caption: p.caption,
    aspect: p.aspect,
    body: (
      <span>
        <span aria-hidden className="block text-3xl">
          {p.glyph}
        </span>
        {p.sub ? (
          <span className="mt-2 block text-[12px] text-ink/70">{p.sub}</span>
        ) : null}
      </span>
    ),
  }));

  const plans: PlanRow[] | undefined =
    !isFree && priceLabel
      ? [
          {
            name: entry.label,
            scope: detail.tagline,
            price: priceLabel,
            unit: '',
          },
        ]
      : undefined;

  const isInspector = variant === 'inspector';
  // 🍎 The back link goes to the More menu, which the iPhone app does not have
  // (#6725) — there it only re-opened Home. The app draws no back link here;
  // its own bar is the way out (`lib/the-app-names-no-paid-service.test.ts`). `storeShell` is read above.

  const body = (
    <AppStoreLayout
      back={
        isInspector || storeShell
          ? undefined
          : { href: studioHubHref(eventId), label: 'Back to Studio' }
      }
      hero={{
        Icon: entry.Icon,
        eyebrow: detail.eyebrow,
        title: detail.heroTitle,
        tagline: detail.tagline,
        statusPill,
        cta,
      }}
      preview={preview}
      demo={detail.demo}
      demoSlug={addon}
      highlights={{ title: "What you'll have", items: detail.highlights }}
      description={{
        paragraphs: detail.paragraphs,
        plans,
      }}
    />
  );

  if (!isInspector) return body;

  return (
    <InspectorColumn
      eyebrow={detail.eyebrow}
      title={entry.label}
      fullHref={`/dashboard/${eventId}/studio/about/${addon}`}
      swapKey={addon}
      ariaLabel={`${entry.label} details`}
    >
      {body}
    </InspectorColumn>
  );
}
