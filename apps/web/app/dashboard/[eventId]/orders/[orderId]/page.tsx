import { manilaDayKey } from '@/lib/manila-clock';
import { getCurrentUser } from '@/lib/auth';
import { plainRefusal } from '@/app/dashboard/[eventId]/guests/_components/plain-refusal';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, ExternalLink, Trash2, Send } from 'lucide-react';
import { SubmitButton } from '@/app/_components/submit-button';
import { FileUpload } from '@/app/_components/file-upload';
import { CopyButton } from '@/app/_components/copy-button';
import { createClient } from '@/lib/supabase/server';
import { payPath } from '@/lib/pay-path';
import { canLogPaymentAgainstOrder } from '@/lib/order-promotion-rule';
import { paymentSoFar, paymentSoFarWords, REST_WORDS } from '@/lib/payment-so-far';
import { displayUrlForPrivateStoredAsset } from '@/lib/uploads';
import { paymentProofPolicy } from '@/lib/r2-client-ref';
import {
  ORDER_STATUS_LABEL,
  ORDER_STATUS_TONE,
  PAYMENT_STATUS_LABEL,
  PAYMENT_STATUS_TONE,
  computeOrderTotals,
  fetchOrderById,
  fetchPaymentsForOrder,
  formatPhp,
} from '@/lib/orders';
import {
  fetchReceiptByOrderId,
  formatReceiptNumber,
} from '@/lib/receipts';
import {
  fetchPlatformSettings,
  hasMerchantPaymentInfo,
} from '@/lib/platform-settings';
import { openAccounts } from '@/lib/payment-channels';
import { PaymentChannelName } from '@/app/_components/payment/payment-channel-name';
import { everyOpenRailCarriesAmount, qrWords } from '@/lib/qr-amount-truth';
import { payAmount } from '@/lib/pay-amount';
import { cancelOrder } from '../actions';
import { resolveBudgetVisibility } from '@/lib/budget-visibility';
import { HostsKeepThis, ORDERS_KEPT_WHY } from '../../_components/hosts-keep-this';

export const metadata = { title: 'Order detail' };

type Props = {
  params: Promise<{ eventId: string; orderId: string }>;
  searchParams: Promise<{
    created?: string;
    paid_logged?: string;
    error?: string;
    cancel?: string;
  }>;
};

export default async function OrderDetailPage({ params, searchParams }: Props) {
  const { eventId, orderId } = await params;
  const search = await searchParams;
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const order = await fetchOrderById(supabase, orderId);
  if (!order || order.event_id !== eventId) {
    if (!(await resolveBudgetVisibility(supabase, eventId, user.id)).mayRead) {
      return <HostsKeepThis title="Orders" kicker="Orders and payments" why={ORDERS_KEPT_WHY} />;
    }
    notFound();
  }
  const [payments, receipt, settings] = await Promise.all([
    fetchPaymentsForOrder(supabase, orderId),
    fetchReceiptByOrderId(supabase, orderId),
    fetchPlatformSettings(supabase),
  ]);
  const totals = computeOrderTotals(order, payments);
  // What was sent or received already: the page says so, and stops asking for the same money.
  // Not on a closed order: a refund leaves its payment matched.
  const soFar = canLogPaymentAgainstOrder(order.status) ? paymentSoFar(payments, totals.gross) : null;
  const covered = soFar !== null && soFar.leftPhp === 0;

  // Whose name will the buyer actually see on the transfer screen? Take it from
  // whichever rail is configured (BDO first, matching the order they render in),
  // and compare it to the business name with punctuation and case ignored, so
  // "Setnayan" vs "SETNAYAN Events" is judged on words rather than characters.
  // Only a genuine mismatch is explained — see the notice below.
  const merchantAccountName =
    settings.bdo_account_name?.trim() || settings.gcash_account_name?.trim() || null;
  const normalizeName = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const accountNameDiffersFromBusiness =
    !!merchantAccountName &&
    !!settings.business_name?.trim() &&
    !normalizeName(merchantAccountName).includes(normalizeName(settings.business_name));

  // Pre-resolve screenshot display URLs for every payment row. Legacy http(s)
  // values pass through; r2:// refs get a 24h presigned GET. We do this on
  // the server so the existing "Screenshot" link below the payment row works
  // for both old and new uploads without exposing R2 internals to the client.
  const paymentScreenshotMap: Record<string, string> = {};
  await Promise.all(
    payments.map(async (p) => {
      if (!p.screenshot_url) return;
      // 🔒 Scoped to this order's own proof folders (the generic signer is
      // public-bucket-only). The order was loaded on the session and matched to
      // this event above, so its ids are proven, not taken from the stored ref.
      const url = await displayUrlForPrivateStoredAsset(
        p.screenshot_url,
        paymentProofPolicy({ orderId: order.order_id, eventId: order.event_id ?? null, userId: order.user_id ?? null }),
      );
      if (url) paymentScreenshotMap[p.payment_id] = url;
    }),
  );

  const flash =
    search.created === '1'
      ? 'Order created. Pay the amount below and log the payment so we can match it.'
      : search.paid_logged === '1'
        ? 'Payment logged. The Setnayan team will reconcile within one business day.'
        : null;

  // Day 3 of the voucher + inline-checkout sprint (CLAUDE.md 2026-05-29 Day 3
  // row · sprint brief at VOUCHER_SPRINT_BRIEF.md): when the Setnayan team
  // picks "Request resubmit" instead of Approve/Reject, the most recent
  // payment lands at status='resubmit_requested' + carries admin_resubmit_notice.
  // We surface that notice in an amber banner at the top of the page so the
  // couple sees it the moment they open the order, then re-open the upload
  // form below (which is already gated by `canLogPayment` and stays open
  // because the order status doesn't change · only the payment status does).
  //
  // Payments are ordered DESC by created_at in fetchPaymentsForOrder (see
  // lib/orders.ts:124) so payments[0] is the most recent. We only surface
  // the banner if that most-recent payment is the one waiting for a fix.
  const latestPayment = payments[0] ?? null;
  const resubmitRequested =
    latestPayment?.status === 'resubmit_requested'
      ? {
          notice: latestPayment.admin_resubmit_notice ?? null,
          reviewedAt: latestPayment.reviewed_at ?? null,
        }
      : null;

  // "We have your payment and we're checking it" — the state the couple lands
  // in after tapping the Verifying chip (owner 2026-08-01).
  //
  // Gated on a PENDING payment row, not merely on the order status: an order
  // sitting at 'submitted' with nothing uploaded yet is a different situation
  // (they still owe us proof) and telling that couple we're verifying would be
  // a lie that stops them finishing. `resubmitRequested` takes precedence and
  // renders its own banner, so this stays quiet while we're asking for a fix.
  const awaitingVerification =
    !resubmitRequested &&
    latestPayment?.status === 'pending' &&
    (order.status === 'submitted' || order.status === 'awaiting_payment');

  const canCancel = order.status === 'submitted' || order.status === 'awaiting_payment';
  // canLogPayment already returns true for status='submitted' so the upload
  // form stays open when admin requests a resubmit (order status doesn't
  // change — only the payment row's status does). This is the "re-open the
  // upload form" requirement in the Day 3 brief: no new logic needed because
  // the existing gate already covers the case.
  const canLogPayment =
    order.status === 'awaiting_payment' || order.status === 'submitted' || order.status === 'paid';

  return (
    <section className="space-y-6">
      <Link
        href={`/dashboard/${eventId}/orders`}
        className="inline-flex items-center gap-1.5 rounded-md bg-ink/5 px-3 py-1.5 text-xs font-medium text-ink/70 hover:bg-ink/10 hover:text-ink"
      >
        <ArrowLeft aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
        Back to orders
      </Link>

      {flash ? (
        <p
          role="status"
          className="rounded-md border border-success-300/60 bg-success-50 px-4 py-3 text-sm text-success-800"
        >
          {flash}
        </p>
      ) : null}
      {search.error ? (
        <p
          role="alert"
          className="rounded-md border border-terracotta/30 bg-terracotta/10 px-4 py-3 text-sm text-terracotta-700"
        >
          {/* Only a plain sentence from the address is shown; database words read as the plain fallback. */}
          {plainRefusal(decodeURIComponent(search.error), 'Couldn’t do that — nothing was changed. Try again.')}
        </p>
      ) : null}
      {/* A2-F4: a refused "Cancel order" says why, instead of the same page reloading unchanged. */}
      {search.cancel === 'refused' ? (
        <p
          role="alert"
          className="rounded-md border border-terracotta/30 bg-terracotta/10 px-4 py-3 text-sm text-terracotta-700"
          data-order-cancel-refused=""
        >
          This order can’t be cancelled any more. Nothing was changed.
        </p>
      ) : null}

      {/*
        Resubmit banner (Day 3 voucher sprint, 2026-05-29). Surfaces verbatim
        the admin's note about what needs fixing on the next upload — wrong
        amount, blurry screenshot, missing reference code, etc. The upload
        form below stays open automatically because the order's status
        doesn't change when admin picks "Request resubmit" — only the
        payment row's status flips. Brand-voice copy per
        feedback_setnayan_no_dev_text_post_launch: warm, actionable, no
        engineering jargon.
      */}
      {resubmitRequested ? (
        <div
          role="alert"
          className="border-l-[3px] border-l-[rgb(var(--color-warn))] py-2 pl-3 space-y-2 text-warn-800"
        >
          <p className="text-xs uppercase tracking-[0.06em] text-warn-900/70">
            Please upload your payment again
          </p>
          <p className="text-sm">
            We reviewed your earlier upload and need a fresh one before we can match the payment.
            Here&rsquo;s what the Setnayan team flagged:
          </p>
          {resubmitRequested.notice ? (
            <p className="whitespace-pre-wrap rounded-md bg-raised/70 p-3 text-sm text-warn-900">
              {resubmitRequested.notice}
            </p>
          ) : null}
          <p className="text-xs text-warn-900/85">
            <Link href={payPath(order.reference_code)} className="underline">
              Send a clearer screenshot
            </Link>{' '}
            &mdash; you don&rsquo;t need to create a new order.
          </p>
          {resubmitRequested.reviewedAt ? (
            <p className="text-xs uppercase tracking-[0.06em] text-warn-900/60">
              Requested {manilaDayKey(resubmitRequested.reviewedAt)}
            </p>
          ) : null}
        </div>
      ) : null}

      {awaitingVerification ? (
        <div
          role="status"
          className="border-l-[3px] border-l-[rgb(var(--color-warn))] py-2 pl-3 space-y-2 text-warn-800"
        >
          <p className="text-xs uppercase tracking-[0.06em] text-warn-900/70">
            Verifying your payment
          </p>
          <p className="text-sm">
            We&rsquo;ve got your payment details and we&rsquo;re checking them against our
            bank and GCash records.{soFar && !covered ? null : ' Nothing more is needed from you.'}
          </p>
          <p className="text-sm">
            Your service unlocks the moment it&rsquo;s confirmed &mdash; usually within a
            day. We&rsquo;ll email you as soon as it does.
          </p>
          {latestPayment?.reference_number ? (
            <p className="text-xs text-warn-900/85">
              We&rsquo;re looking for reference{' '}
              <span className="font-semibold">
                {latestPayment.reference_number}
              </span>
              .
            </p>
          ) : null}
        </div>
      ) : null}

      <header className="py-2 sn-reveal space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="sn-eye">Order <span className="normal-case">{order.public_id}</span></p>
            <h1 className="sn-sec text-xl">
              Reference{' '}
              <span className="text-terracotta-700">{order.reference_code}</span>
            </h1>
          </div>
          <span
            className={`rounded-full px-2 py-0.5 font-mono text-xs uppercase tracking-[0.06em] ${
              ORDER_STATUS_TONE[order.status]
            }`}
          >
            {ORDER_STATUS_LABEL[order.status]}
          </span>
        </div>
        <p className="whitespace-pre-wrap text-sm text-ink/75">{order.description}</p>

        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Pre-VAT base" value={formatPhp(totals.base)} />
          <Stat
            label={`+ VAT (${totals.vatRatePct}%)`}
            value={formatPhp(totals.vat)}
            tone="muted"
          />
          <Stat label="Total to pay" value={formatPhp(totals.gross)} tone="good" />
          <Stat
            label="Remaining"
            value={formatPhp(totals.remaining)}
            tone={totals.remaining > 0 ? 'warn' : 'good'}
          />
        </dl>
        <p className="text-xs text-ink/70">
          {order.confirmed_total_php != null ? 'Confirmed' : 'Requested'} base ={' '}
          <span className="font-mono">{formatPhp(totals.base)}</span>. PH VAT (
          {totals.vatRatePct}%) is added on top &mdash; what you actually pay is{' '}
          <span className="font-semibold">{formatPhp(totals.gross)}</span>.
          {totals.matched > 0
            ? ` So far we've matched ${formatPhp(totals.matched)} of that.`
            : ''}
        </p>

        {order.admin_notes ? (
          <p className="rounded-md bg-ink/[0.04] p-3 text-sm text-ink/75">
            <span className="text-xs uppercase tracking-[0.06em] text-ink/70">
              Note from Setnayan
            </span>
            <br />
            {order.admin_notes}
          </p>
        ) : null}

        {canCancel ? (
          <form action={cancelOrder}>
            <input type="hidden" name="event_id" value={eventId} />
            <input type="hidden" name="order_id" value={orderId} />
            <SubmitButton
              className="inline-flex items-center gap-1.5 rounded-md bg-ink/5 px-3 py-1.5 text-xs font-medium text-ink/70 hover:bg-ink/10 hover:text-danger-700 disabled:opacity-60"
              pendingLabel="Cancelling…"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
              Cancel order
            </SubmitButton>
          </form>
        ) : null}
      </header>

      {receipt ? (
        <section className="py-2 space-y-2">
          <p className="text-xs uppercase tracking-[0.06em] text-success-900">
            Transaction receipt issued
          </p>
          <p className="text-base font-semibold text-success-900">
            {formatReceiptNumber(receipt.or_serial, receipt.issued_at)}
          </p>
          <p className="text-sm text-success-900/85">
            App-issued transaction receipt &mdash; generated when payment was matched.
            Not a BIR Official Receipt; the BIR OR (where applicable) is issued by
            Setnayan separately. Open the transaction receipt below to print or save
            as PDF for your records.
          </p>
          <Link
            href={`/receipts/${receipt.receipt_id}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-md bg-success-700 px-4 py-2 text-sm font-medium text-cream hover:bg-success-800"
          >
            <ExternalLink aria-hidden className="h-4 w-4" strokeWidth={1.75} />
            Open receipt
          </Link>
        </section>
      ) : null}

      {/* ── SENDING THE MONEY LIVES ON THE ONE PAYMENT PAGE ───────────────────
          Owner 2026-08-21: one payment page for every purchase, with the amount
          already inside the QR. What used to sit here could not do that — the
          merchant QRs it rendered were the STATIC uploaded images carrying no
          amount, and the form beside them asked the couple to TYPE the amount,
          type a free-text channel ("BDO, GCash, Cash, etc.") and type the FULL
          reference number. /pay asks for the last six and fills the rest in.

          This page keeps everything that is a RECORD rather than a till: what
          they were charged, the admin's note when we ask for a better picture,
          the receipt, cancelling, and the payment log below. */}
      {/* The payment page is closed while a payment is checked, and cannot take the rest of a part we received, so neither
          has a button. Sent in full is said by "Verifying your payment" above when that shows. */}
      {soFar && (soFar.sentPhp > 0 ? !(covered && awaitingVerification) : !covered) ? (
        <section className="py-2 space-y-3" data-paid-so-far={covered ? 'covers' : soFar.sentPhp > 0 ? 'sent' : 'received'}>
          <p role="status" className="text-sm font-semibold text-ink">
            {paymentSoFarWords(soFar)}
          </p>
          {soFar.sentPhp === 0 ? (
            <>
              <dl className="space-y-2 text-sm">
                {[
                  { label: 'Amount to send', shown: formatPhp(soFar.leftPhp), value: soFar.leftPhp.toFixed(2) },
                  { label: 'Reference code', shown: order.reference_code, value: order.reference_code },
                ].map((row) => (
                  <div key={row.label} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <dt className="text-ink/70">{row.label}</dt>
                      <dd className="font-semibold tabular-nums text-ink">{row.shown}</dd>
                    </div>
                    <CopyButton value={row.value} label="Copy" />
                  </div>
                ))}
              </dl>
              <p className="text-sm text-ink/70">{REST_WORDS}</p>
            </>
          ) : null}
        </section>
      ) : null}
      {totals.remaining > 0 && !soFar && order.status !== 'cancelled' ? (
        <section className="py-2 space-y-3">
          <h2 className="sn-eye">Paying for this</h2>
          {/* 🔑 NOT A SENTENCE TYPED HERE. What the code on /pay actually
              carries is decided by `resolveQrAmount` against the SAME stored
              payloads that page renders from; this line is read off that
              answer. Written by hand, it said "already has the amount in it"
              on a day the payment page was showing a static code — see
              lib/qr-amount-truth.ts. */}
          <p className="text-sm text-ink/70">
            {formatPhp(totals.remaining)} still to send.{' '}
            {qrWords(
              everyOpenRailCarriesAmount({
                amountPhp: totals.remaining,
                // Every OPEN receiving account, as /pay will render them.
                rails: openAccounts(settings).map((a) => ({ open: true, payload: a.qrPayload })),
              }),
              payAmount(totals.remaining),
            ).pointer}
          </p>
          <Link
            href={payPath(order.reference_code)}
            className="button-primary inline-flex items-center gap-2"
          >
            <Send aria-hidden className="h-4 w-4" strokeWidth={1.75} />
            Send your payment
          </Link>
        </section>
      ) : null}

      <section className="py-2 space-y-3">
        <h2 className="sn-eye">Payment log</h2>
        {payments.length === 0 ? (
          <p className="sn-row border-dashed p-4 text-center text-xs text-ink/70">
            Nothing logged yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {payments.map((p) => (
              <li
                key={p.payment_id}
                className="flex flex-col gap-1 rounded-md bg-ink/[0.03] p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm">
                    <span className="font-semibold">{formatPhp(p.amount_php)}</span>
                    <span className="ml-2 text-ink/65">
                      · <PaymentChannelName settings={settings} channel={p.channel} />
                      {p.reference_number ? ` · ref ${p.reference_number}` : ''}
                    </span>
                  </p>
                  <p className="text-xs uppercase tracking-[0.06em] text-ink/70">
                    Paid {p.paid_at}
                    {p.reviewed_at ? ` · reviewed ${manilaDayKey(p.reviewed_at)}` : ''}
                  </p>
                  {p.admin_notes ? (
                    <p className="text-xs text-ink/65">{p.admin_notes}</p>
                  ) : null}
                  {p.screenshot_url && paymentScreenshotMap[p.payment_id] ? (
                    <a
                      href={paymentScreenshotMap[p.payment_id]}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-terracotta hover:underline"
                    >
                      Screenshot
                      <ExternalLink aria-hidden className="h-3 w-3" strokeWidth={1.75} />
                    </a>
                  ) : null}
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-xs uppercase tracking-[0.06em] ${
                    PAYMENT_STATUS_TONE[p.status]
                  }`}
                >
                  {PAYMENT_STATUS_LABEL[p.status]}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}

function Stat({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: string;
  tone?: 'default' | 'warn' | 'good' | 'muted';
}) {
  return (
    <div className="rounded-md bg-ink/[0.03] p-2">
      <dt className="text-xs uppercase tracking-[0.06em] text-ink/70">
        {label}
      </dt>
      <dd
        className={`mt-0.5 text-sm font-semibold ${
          tone === 'warn'
            ? 'text-terracotta-700'
            : tone === 'good'
              ? 'text-success-700'
              : tone === 'muted'
                ? 'text-ink/70'
                : 'text-ink'
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
