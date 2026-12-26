import Link from 'next/link';
import { routes } from '@/lib/routes';
import { redirect } from 'next/navigation';
import { Plus, Receipt } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { getEffectiveVatRatePct } from '@/lib/platform-settings';
import { getCurrentUser } from '@/lib/auth';
import {
  ORDER_STATUS_LABEL,
  ORDER_STATUS_TONE,
  fetchOrdersForEvent,
  formatPhp,
  orderTotalShown,
} from '@/lib/orders';
import { PageMasthead } from '@/app/_components/page-masthead';
import { eventMemberTypeOnce } from '@/lib/event-membership-once';
import { resolveBudgetVisibility } from '@/lib/budget-visibility';
import { HostsKeepThis, ORDERS_KEPT_WHY } from '../_components/hosts-keep-this';
import { BackButton } from '@/app/_components/back-button';
import { isStoreShellRequest } from '@/lib/request-platform';
import { readEventPlanCoverage } from '@/lib/event-services.server';
import { planHeldWithoutOrder } from '@/lib/event-plans';
import { orderStatusConfersOwnership } from '@/lib/entitlements';

export const metadata = { title: 'Orders' };

type Props = {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{
    created?: string;
    cancelled?: string;
    paid_logged?: string;
    self_comp?: string;
  }>;
};

export default async function CoupleOrdersPage({ params, searchParams }: Props) {
  const { eventId } = await params;
  const search = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const supabase = await createClient();
  // Effective rate from platform_settings (0 while Setnayan is non-VAT registered).
  const vatRatePct = await getEffectiveVatRatePct(supabase);

  // One batched read: the orders, and what covers the event's plan. A plan held by a real grant (an admin comp, a founder
  // seat, an internal host) writes no order row, and "No orders yet" over an Event Ultra event read as a lie (L5 · C10).
  // A plan an order covers — its own, a pack's, a basket line — is that order's row, never a second one; a promo lists none.
  const [orders, planCoverage] = await Promise.all([fetchOrdersForEvent(supabase, eventId), readEventPlanCoverage(eventId)]);
  // 🔒 Budget & payments is Off for this seat: only an order they placed themselves is theirs to read.
  if (orders.length === 0 && !(await resolveBudgetVisibility(supabase, eventId, user.id)).mayRead) {
    return <HostsKeepThis title="Orders" kicker="Orders and payments" why={ORDERS_KEPT_WHY} />;
  }
  const heldPlan = planHeldWithoutOrder(planCoverage, orders, orderStatusConfersOwnership);
  /**
   * 🔒 IN THE APP STORE / PLAY STORE SHELL THIS IS A RECORD, NOT A TILL. Every
   * couple order is a Setnayan digital SKU, so "New order" and each order's
   * detail page (a pay-now screen) are web-only — middleware refuses both
   * routes (lib/store-shell.ts). Linking to them from here would be a dead end,
   * so the button goes and the rows stop being links. The ledger itself stays:
   * seeing what you already have is not a purchase.
   */
  const storeShell = await isStoreShellRequest();
  // Only a host orders and pays (owner 21 Nov 2026). The layout asked this same question, so this is its answer.
  // An answer that did not arrive takes nothing away: the button stays, and the order itself still asks.
  const { data: member, error: memberError } = await eventMemberTypeOnce(supabase, eventId, user.id);
  if (memberError) logQueryError('OrdersPage (event_members)', memberError, { event_id: eventId }, 'graceful_degrade');
  const mayOrder = memberError != null || member?.member_type === 'couple';

  const flash =
    search.self_comp === '1'
      ? 'Self-comp order created and marked paid. The grant is audit-logged for the admin team.'
      : search.created === '1'
        ? 'Order created. Pay the amount below and log the payment so the Setnayan team can match it.'
        : search.cancelled === '1'
          ? 'Order cancelled.'
          : null;

  return (
    <section className="sn-col space-y-6">
      {/* ‹ Today — Your services, opened (owner 16 Nov 2026: *"we don't want to lose the back button if needed"* ·
          event dashboard drawing v13, the back rule): Today's Your services opens this page, and it had no way back.
          The label and the address come from the map (`lib/page-home.ts`). */}
      <BackButton route="/dashboard/[eventId]/orders" params={{ eventId }} className="!mb-0" />
      <PageMasthead
        title="Orders"
        actions={
          !mayOrder || storeShell ? undefined : (
            <Link
              href={routes.dashboard.eventServices(eventId)}
              className="button-primary inline-flex items-center gap-2"
            >
              <Plus aria-hidden className="h-4 w-4" strokeWidth={2} />
              New order
            </Link>
          )
        }
      />

      {flash ? (
        <p
          role="status"
          className="rounded-md border border-success-300/60 bg-success-50 px-4 py-3 text-sm text-success-800"
        >
          {flash}
        </p>
      ) : null}

      {heldPlan ? (
        <div className={ORDER_ROW_CLASS} data-order-plan-held={heldPlan.key}>
          <div className="min-w-0 space-y-1">
            <p className="line-clamp-1 text-sm font-semibold text-ink">{heldPlan.name}</p>
            <p className="text-xs uppercase tracking-[0.06em] text-ink/70">Your plan on this event</p>
          </div>
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ORDER_STATUS_TONE.paid}`}>
            Active
          </span>
        </div>
      ) : null}

      {orders.length === 0 && heldPlan ? null : orders.length === 0 ? (
        <div className="sn-row border-dashed p-8 text-center">
          <Receipt aria-hidden className="mx-auto mb-2 h-6 w-6 text-ink/30" strokeWidth={1.5} />
          <p className="text-sm text-ink/70">
            {!mayOrder || storeShell ? (
              'No orders yet.'
            ) : (
              <>
                No orders yet. Use <span className="font-medium text-ink">New order</span> above
                to request a custom quote.
              </>
            )}
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {orders.map((o) => {
            const row = (
              <>
                <div className="min-w-0 space-y-1">
                  <p className="line-clamp-1 text-sm font-semibold text-ink">
                    {o.description}
                  </p>
                  <p className="text-xs uppercase tracking-[0.06em] text-ink/70">
                    {o.public_id} · {o.reference_code}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="text-sm text-ink">
                    {formatPhp(orderTotalShown(o, vatRatePct) ?? 0)}
                    <span className="ml-1 text-xs uppercase tracking-[0.06em] text-ink/70">
                      incl. VAT
                    </span>
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-xs uppercase tracking-[0.06em] ${
                      ORDER_STATUS_TONE[o.status]
                    }`}
                  >
                    {ORDER_STATUS_LABEL[o.status]}
                  </span>
                </div>
              </>
            );
            return (
              <li key={o.order_id}>
                {storeShell ? (
                  <div className={ORDER_ROW_CLASS}>{row}</div>
                ) : (
                  <Link
                    href={`/dashboard/${eventId}/orders/${o.order_id}`}
                    className={`${ORDER_ROW_CLASS} transition-colors hover:border-terracotta/40 hover:bg-terracotta/5`}
                  >
                    {row}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

const ORDER_ROW_CLASS =
  'sn-row group flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between';

