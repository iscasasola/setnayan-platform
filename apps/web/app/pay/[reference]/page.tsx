import { feeOnHoldWords } from '@/lib/payment-so-far';
import { payTitle, vendorBookingFeePayPath } from '@/lib/vendor-booking-fees';
import Link from 'next/link';
import { CopyButton } from '@/app/_components/copy-button';
import { InfoTip } from '@/app/_components/info-tip';
import { actionButtonClass } from '@/components/action-button-class';
import { fetchPayableByReference } from '@/lib/payable-by-reference';
import { Celebrate } from '@/app/_components/celebrate';
import { payPath } from '@/lib/pay-path';
import { YES_LANDS_WORDS, payLaterHref } from '@/lib/yes-lands-on-pay';
import { RotateCw } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { fetchPlatformSettings } from '@/lib/platform-settings';
import { qrWords, everyOpenRailCarriesAmount } from '@/lib/qr-amount-truth';
import { mintedQrImage } from '@/lib/qr-image.server';
import { parseStage, PROOF_STAGE } from '@/lib/pay-stages';
import { DO_NOT_SEND_AGAIN, RECEIPT_REFUSED_TO_OTHERS, paymentRefusedWords } from '@/lib/payment-so-far';
import { payAmount } from '@/lib/pay-amount';
import { PayPanel, type ChannelInfo } from './_components/pay-panel';
import { removeSetupExtras } from './actions';
import { SentScreen } from './_components/sent-screen';
import { getMaxPaymentPhp } from '@/lib/max-payment.server';
import { paymentOverCeilingMessage, paymentWithinCeiling } from '@/lib/payment-ceiling';
import { payerAccountsFor } from '@/lib/payment-channels';
import { pickPayerRail } from '@/lib/gcash-allowance';
import { getGcashGate } from '@/lib/gcash-allowance.server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { MayaPayStage } from './_components/maya-pay-stage';
import { MayaChecking } from './_components/maya-checking';
import { mayaReceiptFor, readOpenMayaCheckout } from '@/lib/maya-checkout.server';
import { PayCodeBox } from './_components/pay-code-box';
import { payCodeBoxShown, payCodeErrorFor, payFreeRoute } from '@/lib/pay-code';
import { paymentWasLogged } from '@/lib/payment-logged';
import { PayFreeConfirm } from './_components/pay-free-confirm';
import { isMayaPayment } from '@/lib/maya-checkout';
import { formatManilaDateTime } from '@/lib/auto-verify-audit';
import { mayaPayState } from './maya-return';
import { cookies } from 'next/headers';
import { MAYA_BUSY_COOKIE } from '@/lib/maya-checkout';
import { payNextSteps } from '@/lib/pay-next-steps';
import { gatePayPage } from './gate';
import { payerName, readFeeBillInHand } from '@/lib/shop-fee-pay.server';

/**
 * /pay/[reference] — THE payment page. One page for every purchase.
 *
 * Owner, 2026-08-21: *"we want a payment page that applies to all, with the
 * custom QR designated to the amount they want to pay going directly to the
 * BDO"* and *"each purchase they make will jump to a payment page describing
 * the purchase they want."*
 *
 * Approved prototype: prototypes/one_payment_page_2026-08-21.html.
 * Three steps, ONE column, top to bottom:
 *   1. what you're paying for (+ the reference that matches it to you)
 *   2. pay this exact amount (the QR carries the figure when it CAN — and
 *      every sentence about that comes from `lib/qr-amount-truth.ts`, never
 *      from a line typed here)
 *   3. after you pay (the receipt screenshot, kept on screen — nothing typed, owner 2026-11-17)
 *
 * Everything a buyer needs is HERE, so a buy button's whole job is to mint the
 * order and redirect to this address.
 */

export const metadata = { title: 'Pay' };

type Props = {
  params: Promise<{ reference: string }>;
  searchParams: Promise<{
    sent?: string;
    error?: string;
    recheck?: string;
    setup?: string;
    /** Which of the three stages to paint — see lib/pay-stages.ts. */
    step?: string;
    /** 💳 Back from Maya's hosted page: success | failure | cancel. */
    maya?: string;
    /** 🎟 The code box's answer: the code just applied, or why it was not. */
    code?: string;
    code_error?: string;
    /** 💳 Arrived straight from the supplier's yes (`lib/yes-lands-on-pay.ts`): the way back for "Pay later". */
    yes?: string;
    /** 🧾 A booking fee the other payer has open at Maya: this person paid by bank already and sends the receipt. */
    bank?: string;
  }>;
};

export default async function PayPage({ params, searchParams }: Props) {
  const { reference } = await params;
  const search = await searchParams;
  // Sign-in, "not yours / not real" and the store shell's refusal were decided by ./layout.tsx before streaming (same
  // request, same answer — see ./gate.ts).
  const gate = await gatePayPage(reference);
  const { supabase, user } = gate;
  let payable = gate.payable;

  // 💳 MAYA, ONLY ONCE THE ORDER IS PROVEN THEIRS (ship review 21 Nov, item 3). Back from Maya — or any visit while
  // this order has a Maya payment still open, whatever the switch says now (item 1) — the payment is re-verified
  // with Maya's API (the webhook may be late). Confirmed → it was approved just now, so the order is read again and
  // this very render paints Paid. Hints only — see ./maya-return.ts.
  const maya = await mayaPayState({
    reference: payable.reference,
    orderId: payable.orderId,
    param: search.maya,
    busyFor: (await cookies()).get(MAYA_BUSY_COOKIE)?.value ?? null,
    viewerId: user.id,
  });
  if (maya.settledNow) {
    payable = (await fetchPayableByReference(supabase, decodeURIComponent(reference), user.id)) ?? payable;
  }

  // 🔒 The store shell's refusal (digital SKUs → /web-only) was decided by ./gate.ts, before streaming.

  // 🔒 COULDN'T CHECK IS NOT "PAY" (plan-purchase audit, 2026-11-16): a plan order whose plan row could not be read
  // may already be confirmed, so it gets no QR — the honest sentence and a way to try again, on the closed tile. Returned BEFORE any code is minted.
  // 🔒 lib/a-confirmed-plan-is-not-payable-again.test.ts
  if (payable.status === 'unchecked' || payable.onHold === 'unread') {
    return (
      <main className="mx-auto max-w-[560px] px-4 pb-16 pt-6">
        <section className="text-center" role="alert" data-pay-unchecked="">
          <p className="sn-eye">Couldn&rsquo;t check</p>
          <h1 className="mt-2 text-xl font-semibold text-ink">{payTitle(payable, false)}</h1>
          <p className="mt-3 text-sm text-ink/65">We couldn&rsquo;t check this payment just now, so please don&rsquo;t send anything yet.</p>
          <div className="mt-4 flex justify-center">
            <ActionButton tone="brand" main icon={<RotateCw aria-hidden strokeWidth={1.9} />} label="Try again" href={payPath(payable.reference)} />
          </div>
        </section>
      </main>
    );
  }

  const settings = await fetchPlatformSettings(supabase);
  /**
   * ⚖ THE MOST ONE PAYMENT TO SETNAYAN MAY BE (owner 2026-11-17): a bill above
   * `platform_settings.max_payment_php` shows NO code and no account — the
   * payer is told why and that nothing was charged. Exactly the ceiling is
   * allowed. `submitPaymentProof` refuses the same bill on the server.
   */
  const maxPaymentPhp = await getMaxPaymentPhp(supabase);
  const overCeiling = !paymentWithinCeiling(payable.amountPhp, maxPaymentPhp);

  // Have they already told us — and is that claim still standing?
  //
  // 🚨 THE FORM MUST COME BACK WHEN WE ASK FOR A BETTER PICTURE. The first cut
  // hid it the moment ANY payment row existed. But an admin pressing "ask for a
  // better picture" sets the payment to 'resubmit_requested' and deliberately
  // leaves the ORDER alone — so the shop got an email asking for a clearer
  // screenshot and arrived at a page with no way to send one. 'rejected' is the
  // same shape. Only a live claim ('pending' / 'matched') closes the form.
  //
  // ⚠ A read that ERRORS is not "nothing logged" — an unreadable answer must
  // leave the form OPEN, never silently remove the only way to send proof.
  //
  // 🚨 AND A PLACEHOLDER IS NOT A CLAIM. Eight buy paths INSERT an empty
  // `payments` row at checkout time — no screenshot, no reference, status
  // 'pending' by column default — purely to reserve the row. Asking "does a
  // payment row exist?" turns every one of those into "we're checking your
  // payment… nothing else to do", thanking the buyer for money they have not
  // sent and taking away the form they were about to use. The honest question
  // is whether THEY have told us something: a picture, or a number.
  const { data: paymentRows, error: paymentsError } = await supabase
    .from('payments')
    .select('payment_id,status,admin_resubmit_notice,admin_notes,screenshot_url,reference_number,created_at,channel')
    .eq('order_id', payable.orderId)
    .order('created_at', { ascending: false })
    .limit(1);
  if (paymentsError) logQueryError('pay/[reference]: latest payment', paymentsError, { order_id: payable.orderId });
  // 🧾 A BOOKING FEE AND A SHOP'S OWN BILL ARE PAID BY THE OWNER OR A SHOP MANAGER, ONCE. The rows above are the reader's own; what the other one
  // sent is read here (the bill is proven the reader's by the gate): who, when and how it went, never their note or picture.
  const fee = payable.isBookingFee || payable.isShopBill ? await readFeeBillInHand(payable.orderId, user.id) : null;
  const other = fee?.other ?? null;
  // An open Maya page is a warning, not a wall: whoever has paid by bank already sends the receipt past it.
  const pastMaya = other?.hand.kind === 'maya' && (search.bank === '1' || Boolean(search.recheck));
  const newest = fee ? (fee.payments.find(paymentWasLogged) ?? null) : null;
  const theirs = newest && newest.user_id !== user.id ? { status: newest.status, screenshot_url: newest.screenshot_url, reference_number: newest.reference_number, created_at: newest.created_at } : null;
  const latestPayment = theirs ?? (paymentsError ? null : (paymentRows?.[0] ?? null));
  const latestRow = latestPayment as {
    status?: string;
    screenshot_url?: string | null;
    reference_number?: string | null;
    admin_resubmit_notice?: string | null;
    admin_notes?: string | null;
    created_at?: string;
  } | null;
  const latestStatus = latestRow?.status ?? null;
  /** Only the receipt is missing: the page opens where it is uploaded, and asks for no money (no Maya, no first step). */
  // On hold: nothing is asked for, but money that left the bank before that still sends its receipt.
  const heldReceipt = Boolean(payable.onHold) && (search.bank === '1' || Boolean(search.recheck));
  const receiptOnly = pastMaya || heldReceipt || latestStatus === 'resubmit_requested';
  const needsBetterProof = latestStatus === 'resubmit_requested' || latestStatus === 'rejected';
  const carriesProof = Boolean(
    latestRow?.screenshot_url?.trim() || latestRow?.reference_number?.trim(),
  );
  const proofSent = carriesProof && !needsBetterProof;
  /**
   * We are waiting on OUR team, not on this person. The `sent=1` arm is the
   * redirect straight after the form posts, before the proof row is readable.
   */
  const waiting = (Boolean(other) && !pastMaya) || proofSent || (search.sent === '1' && !needsBetterProof);

  /**
   * ── THE LAST STEP OF SETTING UP, RATHER THAN A BILL SOMEBODY CAME BACK TO ──
   *
   * ⚖ Owner, 2026-08-28: *"i will go here? it should be settled first. […] Then
   * the onboarding end. No option to pay later. then need to go back to uncheck
   * their papic and setnayan AI purchase."*
   *
   * 🔑 THE PAGE IS THE SAME; ITS FRAMING AND ITS EXITS ARE NOT. In setup mode
   * the "back" link is removed — it points at the dashboard, which on this
   * screen reads as exactly the "pay later" door the owner struck — and it is
   * replaced by the two doors he named: settle it, or remove the items.
   *
   * ⚖ AND REMOVING IS NOT LOSING THE CELEBRATION. The event is already created
   * and its free shots are already live by the time anybody reaches this page;
   * what a removal cancels is the BILL. Anything else would make a payment
   * screen the thing that decides whether somebody's birthday exists.
   */
  const setup = search.setup === '1';
  // Not confirmed: said at the top, whatever route is on, with the reason; the page then asks for the payment as before.
  const refused = theirs?.status === 'rejected' ? RECEIPT_REFUSED_TO_OTHERS : latestStatus === 'rejected' && latestRow ? paymentRefusedWords([{ status: 'rejected', reference_number: latestRow.reference_number ?? null, screenshot_url: latestRow.screenshot_url ?? null, admin_notes: latestRow.admin_notes, created_at: latestRow.created_at ?? '' }]) : null;
  const resubmitNotice =
    pastMaya
      ? other!.words
      : heldReceipt && latestStatus !== 'resubmit_requested'
      ? feeOnHoldWords(payable.amountPhp)
      : receiptOnly
      ? [
          theirs ? RECEIPT_REFUSED_TO_OTHERS : latestRow?.admin_resubmit_notice?.trim() || 'We could not read the last picture you sent. Please send a clearer one.',
          DO_NOT_SEND_AGAIN,
        ].join(' ')
      : null;

  /**
   * 🔑 ONE VERDICT PER RAIL, AND EVERY SENTENCE ON THIS PAGE READS OFF IT.
   * Step 1 below and the caption under the code used to be written by hand in
   * two files, and on 2026-09-20 they contradicted each other on the owner's
   * own screen — step 1 said the amount was in the code while the caption six
   * lines down said to type it. `resolveQrAmount` is now the only thing that
   * knows, and `qrWords` is the only thing that phrases it.
   */
  //
  // 🔑 PAINTED HERE, NOT IN THE BROWSER. Every open rail is rendered up front
  // because the payer switches cards client-side and a card that has to fetch
  // its own code re-opens the window this page just closed. A few inline PNGs
  // is ~5 KB each — cheaper than one wrong scan.
  //
  // The rails are Setnayan's receiving-accounts LIST, narrowed by the ONE rule
  // (switch AND something to pay to — `openAccounts`), in the admin's order.
  // Over the ceiling ⇒ no rail at all, so no code is even drawn.
  // ⚖ ONE QR (owner 2026-11-18): under the GCash line with room left in this
  // month's GCash allowance ⇒ GCash; anything else, or anything unreadable ⇒ BDO.
  // `submitPaymentProof` asks `pickPayerRail` the same question.
  const railPick = pickPayerRail(
    payable.amountPhp,
    await getGcashGate({ excludeOrderId: payable.orderId }),
  );
  const open = overCeiling ? [] : payerAccountsFor(settings, railPick);
  const images = await Promise.all(
    open.map((a) => mintedQrImage(a.qrPayload, payable.amountPhp)),
  );
  const rails: ChannelInfo[] = open.map((a, i) => ({
    id: a.id,
    label: a.label,
    kind: a.kind,
    mintedUrl: images[i]?.dataUrl ?? null,
    staticUrl: a.qrUrl,
    number: a.number,
    name: a.accountName,
  }));

  /**
   * Step 1 names EVERY rail in one breath, so it may only promise a pre-filled
   * amount when every OPEN code carries one — see `everyOpenRailCarriesAmount`.
   * The caption beside each code then narrows it to the rail they are on.
   */
  const words = qrWords(
    everyOpenRailCarriesAmount({
      amountPhp: payable.amountPhp,
      // ⚠ THE RAIL'S ANSWER IS THE IMAGE WE ACTUALLY PAINTED, not the stored
      // payload. A payload that mints but fails to RENDER puts the static
      // code on screen, and the sentence must follow the pixels.
      rails: open.map((a, i) => ({ open: true, payload: images[i] ? a.qrPayload : null })),
    }),
    payAmount(payable.amountPhp),
    { reference: payable.reference },
  );

  // A booking fee switches nothing on: only what is true is said, and `order_paid` tells the payer (approve-payment).
  const activates = payable.isBookingFee
    ? 'We tell you as soon as our team confirms the payment.'
    : payable.isVendorPlan
    ? 'Your plan switches on as soon as our team confirms the payment.'
    : 'It switches on as soon as our team confirms the payment.';

  /**
   * STAGE 1's CONTENTS, built here on the server and handed to the client
   * stage machinery as a prop. It reads the payable, the catalogue rows and
   * the event name; none of that belongs in a client bundle just because the
   * thing that SHOWS it is interactive.
   *
   * ⚠ In the waiting state there are no stages at all — the page is the wait
   * (owner 2026-08-28) — so this is rendered directly instead.
   */
  // 💳 Step 1 follows the route stage 2 will take (lib/pay-next-steps.ts): `mayaRoute` is the page's own `mayaOpen`
  // (or the Maya "checking" page, which only a Maya payer reaches) — the BDO words only when Maya is closed.
  /*
   * 🎟 "Have a code?" (EVERY PAYMENT WALL TAKES A CODE, owner 2026-11-22) — only on an unpaid bill nobody has started
   * paying, and never beside a Maya checkout already open at this price (an unread answer hides it too).
   */
  const codeBox = payCodeBoxShown({
    awaitingPayment: payable.status === 'awaiting_payment',
    // A bill's own empty placeholder row is not a payment — only something SENT closes the box (`paymentWasLogged`).
    sentOrWaiting: waiting || (latestRow ? paymentWasLogged(latestRow) : false) || Boolean(paymentsError),
    mayaCheckout: waiting ? 'none' : await readOpenMayaCheckout(payable.orderId),
    codeApplied: Boolean(payable.code),
    quoted: Boolean(payable.quoted),
  });
  const codeBlock =
    !waiting && !payable.paysForShop && (codeBox || payable.code) ? (
      <PayCodeBox reference={payable.reference} applied={payable.code ?? null} error={codeBox ? payCodeErrorFor(search.code_error) : null} />
    ) : null;

  // 🎟 ₱0 — a code covered the whole price: the pay stage is "Send for confirmation" alone (no Maya, no BDO upload).
  const freeRoute = !waiting && payFreeRoute({ awaitingPayment: payable.status === 'awaiting_payment', amountPhp: payable.amountPhp, codeApplied: Boolean(payable.code) });

  const summaryFor = (mayaRoute: boolean) => {
    const next = payNextSteps({
      maya: mayaRoute,
      isVendorPlan: payable.isVendorPlan,
      isBookingFee: payable.isBookingFee,
      bdo: { scanStep: words.scanStep, note: words.note, activates },
    });
    return (
    /* ── ONCE THE PROOF IS IN, THE INSTRUCTIONS ARE OVER ──────────────
    Owner, 2026-08-28: *"After I paid, it should say we are currently
    verifying your purchase. kindly wait within 24 hours. (1) and (2) must
    not show anymore."*

    He is right, and it is not only tidiness. A page that still says "scan
    the code" and "pay this exact amount" under a notice saying we are
    checking your payment is telling somebody who has ALREADY PAID to pay —
    and the worst outcome of that sentence is that they pay twice.

    🔑 THE WAIT IS THE WHOLE PAGE NOW, NOT A CARD AT THE BOTTOM OF IT. What
    stays is what they may still need while waiting: what they bought, what
    it cost, and the reference — because that is the number they will quote
    if they have to ask us about it. What goes is every instruction to act.

    ⚖ AND IT COMES BACK BY ITSELF. `proofSent` is false again the moment the
    proof is refused (`needsBetterProof`), so a person asked for a clearer
    picture gets the code, the amount and the form returned to them. Nothing
    here is a one-way door.
    */
    <section className="rounded-card bg-[color:var(--m-paper-2)] p-6" data-pay-summary="">
    <div className="mb-4 flex items-center gap-2.5">
      {!waiting && (
        <span className="grid h-6 w-6 place-items-center rounded-full bg-ink text-[12px] font-bold text-white">
          1
        </span>
      )}
      <span className="text-xs font-bold uppercase tracking-[0.1em] text-[color:var(--m-slate-2)]">
        {waiting ? 'What you bought' : 'You’re paying for'}
      </span>
    </div>

    <h1 className="text-2xl font-semibold leading-tight text-ink">{payTitle(payable, waiting)}</h1>
    {payable.who && <p className="mt-1 text-sm text-ink/70">{payable.who}</p>}

    <p className="mt-4 text-[40px] font-bold leading-none tracking-tight tabular-nums text-ink">
      {payAmount(payable.amountPhp)}
    </p>

    {payable.rows.length > 0 && (
      <div className="mt-5 border-t border-ink/10 pt-3 text-sm">
        {payable.rows.map((r) => (
          <div key={r.label} className="flex justify-between gap-4 py-1.5">
            <span className="text-ink/70">{r.label}</span>
            <span className="text-ink">{r.value}</span>
          </div>
        ))}
      </div>
    )}

    {/* A sign-up bill whose lines could not be read. Drawing nothing here
        would tell the payer their bill covers nothing — the 2026-10-13 fault,
        where every view was refused and the list silently vanished. */}
    {payable.rowsUnreadable && (
      <p
        role="status"
        className="mt-5 border-t border-ink/10 pt-3 text-sm text-ink/70"
      >
        We couldn&rsquo;t load the list of what this covers just now.{' '}
        <InfoTip label="" ariaLabel="What this means" align="start">
          The total above is still what you owe — refresh the page to see the list.
        </InfoTip>
      </p>
    )}

    <div className="mt-5 flex items-center gap-3 rounded-lg border border-ink/12 bg-ink/[0.03] px-4 py-3">
      <div>
        {/* ⚠ `block`, NOT the default. `.sn-eye` is `display: inline-flex`
            (globals.css), so this label stays INLINE and the <code> beside it
            butts straight against it — the owner's screenshot read
            "YOUR REFERENCESNCNJ1E3Y8", the reference fused to its own label on
            the one screen where a payer has to copy it correctly. Everywhere
            else `sn-eye` is followed by a block element, which is why this is
            the only place it showed. */}
        <p className="sn-eye mb-0.5 block !text-xs !text-[color:var(--m-slate-2)]">Your reference</p>
        <code className="block font-mono text-[17px] font-semibold tracking-wide text-ink">
          {payable.reference}
        </code>
      </div>
      <div className="ml-auto">
        <CopyButton value={payable.reference} label="Copy" />
      </div>
    </div>
    {next.note ? <p className="mt-2 text-xs text-ink/70">{next.note}</p> : null}

    {codeBlock}

    {!waiting && (
      <div className="mt-5 border-t border-ink/10 pt-4">
        <p className="text-xs font-bold uppercase tracking-[0.1em] text-[color:var(--m-slate-2)] mb-2">What happens next</p>
        <Step n={1}>{next.steps[0]}</Step>
        <Step n={2}>{next.steps[1]}</Step>
        <Step n={3}>{next.steps[2]}</Step>
      </div>
    )}
  </section>
    );
  };
  const summary = summaryFor(false);


  const mayaReceipt = payable.status === 'settled' ? await mayaReceiptFor(payable.orderId) : null;
  if (payable.status !== 'awaiting_payment') {
    return (
      <main className="mx-auto max-w-[560px] px-4 pb-16 pt-6">
        <section className="p-6 text-center">
          {/* 🎉 Payment received: the ONE Celebrate burst (MOTION_STANDARD § 4 #23) — once on this device for this
              order; afterwards the gold ✓ simply stands. A cancelled order gets none. */}
          {payable.status === 'settled' ? (
            <div className="mb-3 flex justify-center">
              <Celebrate moment="payment" onceKey={reference} scope="ever" label="Payment received" />
            </div>
          ) : null}
          <p className="text-xs font-bold uppercase tracking-[0.1em] text-[color:var(--m-slate-2)]">{payable.status === 'settled' ? 'Paid' : 'Closed'}</p>
          <h1 className="mt-2 text-xl font-semibold text-ink">{payTitle(payable, false)}</h1>
          <p className="mt-3 text-sm text-ink/70">
            {payable.status === 'settled'
              ? "This one is settled — there's nothing left to send. Thank you."
              : 'This order was cancelled, so please don’t send anything for it.'}
          </p>
          {/* 💳 Paid through Maya: the receipt rows under the shipped line (v3 drawing); the order_paid notice is
              on the email allowlist (lib/notification-emit.ts), so "a copy is in your email" is true. */}
          {mayaReceipt ? (
            <dl data-pay-maya-receipt="" className="mt-6 border-t border-ink/10 pt-4 text-left text-sm [&>div+div]:border-t [&>div+div]:border-ink/10">
              <p className="mb-2 font-semibold text-ink">Receipt</p>
              {(
                [
                  ['Amount', payAmount(mayaReceipt.amountPhp)],
                  ['Paid with', mayaReceipt.paidWith && (!fee || mayaReceipt.paidBy === user.id) ? `${mayaReceipt.paidWith} · through Maya` : 'Through Maya'],
                  ['Reference', payable.reference],
                  ['Paid on', formatManilaDateTime(mayaReceipt.paidAt)],
                  ['Confirmed by', 'Maya · automatically'],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="flex items-baseline justify-between gap-3 py-2">
                  <dt className="text-ink/60">{k}</dt>
                  <dd className="text-right tabular-nums text-ink">{v}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {mayaReceipt ? <p className="mt-3 text-left text-xs text-ink/60">A copy is in your email.</p> : null}
          {payable.back && (
            <Link
              href={payable.back.href}
              className="mt-4 inline-flex items-center gap-1.5 text-sm text-link underline"
            >
              {payable.back.label}
            </Link>
          )}
        </section>
      </main>
    );
  }

  /**
   * ⚖ THE SENT SCREEN (owner 2026-11-17): straight after the receipt posts
   * (`?sent=1`), the whole screen says it was sent and counts down to Home;
   * a tap anywhere returns to where they came from (Gifts for a gift order).
   * A later visit to the same address (no `?sent=1`) gets the waiting page
   * below, which is still a way back — the screen is a moment, not a trap.
   */
  const justSent = search.sent === '1' && !needsBetterProof && !other;

  /**
   * 💳 MAYA (owner 2026-11-21: "Maya is the main way to pay"; "BDO QR is not an option — only the safety route when
   * Maya is off"). `checking` = back from Maya and not confirmed yet. `mayaOpen` = Maya IS the pay stage: switch on,
   * both keys, within the ceiling, not busy. Otherwise the shipped BDO page, untouched.
   */
  const byMaya = isMayaPayment((latestRow as { channel?: string | null } | null)?.channel);

  // 💳 BACK FROM MAYA, NOT CONFIRMED YET: what they bought and "Checking your payment…" — and NOTHING to pay with.
  // Never a live QR beside a started payment (ship review 21 Nov, item 5). Its own early return, like "Couldn't
  // check" above, so the shipped render below stays exactly as it is.
  if (maya.phase === 'checking' && !waiting && !pastMaya) {
    return (
      <main className="mx-auto max-w-[560px] px-4 pb-16 pt-6" data-pay-maya-checking-page="">
        {summaryFor(true)}
        <MayaChecking />
        {/* A2-F5: never a dead end — the way back, beside the waiting card. */}
        <p className="mt-4 text-center">
          <Link href={payable.back?.href ?? payable.home} className="text-sm text-link underline">
            {payable.back?.label ?? 'Back to Setnayan'}
          </Link>
        </p>
      </main>
    );
  }
  // The booking ended and Setnayan checks that it is off: nothing to pay now, so nothing to pay with.
  if (payable.onHold && !waiting && !receiptOnly) {
    return (
      <main className="mx-auto max-w-[560px] px-4 pb-16 pt-6 text-center" data-pay-on-hold="">
        <h1 className="text-xl font-semibold text-ink">Booking fee on hold</h1>
        <p className="mt-3 text-sn-base text-ink/80">{feeOnHoldWords(payable.amountPhp)}</p>
        {search.error && search.error !== feeOnHoldWords(payable.amountPhp) ? <p role="alert" className="mt-3 text-sn-base text-danger-700">{search.error}</p> : null}
        <p className="mt-3 text-sn-base text-ink/80" data-pay-hold-receipt="">
          Already paid by bank?{' '}
          <Link href={`${payPath(payable.reference)}?bank=1`} className="text-link underline">
            Send your receipt
          </Link>
        </p>
        <p className="mt-4">
          <Link href={vendorBookingFeePayPath(payable.orderId)} className="text-sn-base text-link underline">Open the bill</Link>
        </p>
      </main>
    );
  }
  // 🎟 ₱0 — A CODE COVERED THE WHOLE PRICE (controller 2026-11-22): the pay stage is "nothing to pay" and ONE button,
  // "Send for confirmation". Its own early return, like "Checking…" above — so no Maya, no QR and no receipt form
  // can be drawn beside it, and the shipped render below stays exactly as it is.
  if (freeRoute && payable.paysForShop) {
    return (
      <main className="mx-auto max-w-[560px] px-4 pb-16 pt-6" data-pay-free-owner="">
        <section className="text-center">
          <h1 className="text-xl font-semibold text-ink">{payTitle(payable, false)}</h1>
          <p className="mt-3 text-sm text-ink/70">There is nothing to pay on this one. {payable.isShopBill ? 'Whoever started it' : 'The shop’s owner'} sends it for confirmation.</p>
          <p className="mt-4">
            <Link href={payable.back?.href ?? payable.home} className="text-sm text-link underline">
              {payable.back?.label ?? 'Back to Setnayan'}
            </Link>
          </p>
        </section>
      </main>
    );
  }
  if (freeRoute && payable.code) {
    return (
      <main className="mx-auto max-w-[560px] px-4 pb-16 pt-6" data-pay-free-page="">
        <PayFreeConfirm reference={payable.reference} title={payTitle(payable, false)} who={payable.who ?? null} code={payable.code} error={payCodeErrorFor(search.code_error)} />
      </main>
    );
  }
  const mayaOpen = !waiting && !overCeiling && !receiptOnly && (await maya.railOpenFor(payable.amountPhp));
  // 💳 THE YES LANDS HERE (owner 9 Dec 2026, DECISION_LOG cb0e43d2 decision 5; drawing C): a booking fee reached straight
  // from the supplier's yes says one line on top and offers "Pay later" back to where the yes was pressed. Only a booking
  // fee still awaiting payment; the way back is re-validated (`payLaterHref` → `lockAnswerReturnTo`), never trusted.
  const payLater = payable.isBookingFee && payable.status === 'awaiting_payment' ? payLaterHref(search.yes, payable.reference) : null;
  const meta = (user.user_metadata ?? {}) as { full_name?: unknown; name?: unknown };
  // The bill stays with whoever it is billed to, whoever pays it.
  const billedToName = payable.paysForShop
    ? await payerName(payable.ownerUserId)
    : typeof meta.full_name === 'string' && meta.full_name.trim()
      ? meta.full_name.trim()
      : typeof meta.name === 'string' && meta.name.trim()
        ? meta.name.trim()
        : null;

  return (
    // On a computer the Maya pay stage splits the way hosted checkouts do (v3); every other stage keeps one column.
    <main className={`mx-auto max-w-[560px] px-4 pb-32 pt-6 ${mayaOpen ? 'md:max-w-3xl' : ''}`}>
      {justSent && (
        <SentScreen
          homeHref={payable.home}
          backHref={payable.back?.href ?? payable.home}
          backLabel={payable.back?.label ?? 'Back to Setnayan'}
        />
      )}
      {setup ? (
        <p className="mb-4 rounded-[var(--m-r-lg)] bg-terracotta/[0.07] px-4 py-3 text-sm leading-relaxed text-ink">
          <span className="font-semibold">Last step.</span>{' '}
          {waiting ? (
            'Your event is set up and live. We just need to confirm this payment.'
          ) : (
            <>
              Your event is already set up and live.{' '}
              <InfoTip label="" ariaLabel="What settling switches on" align="end">
                Settle this and the extras you picked switch on too.
              </InfoTip>
            </>
          )}
        </p>
      ) : payLater && !waiting ? (
        <p role="status" data-pay-yes-landed="" className="mb-4 text-sm leading-relaxed text-ink">
          <span className="font-semibold">{YES_LANDS_WORDS.took}</span> {YES_LANDS_WORDS.stands}
        </p>
      ) : (
        payable.back && (
          <Link
            href={payable.back.href}
            className="mb-4 inline-flex items-center gap-1.5 text-sm text-link underline"
          >
            {payable.back.label}
          </Link>
        )
      )}
      {waiting && summary}
      {waiting && (
        <section className="mt-5 rounded-card bg-[color:var(--m-paper-2)] p-6 text-center">
          <h2 className="text-lg font-semibold text-ink">
            {/* 💳 A Maya payment that did not match waits here for a person (v3: "We're checking this by hand"). */}
            {other ? <>Already in hand</> : byMaya ? <>We&rsquo;re checking this by hand</> : <>We&rsquo;re verifying your purchase</>}
          </h2>
          {other ? <p className="mx-auto mt-2 max-w-sm text-sm text-ink" data-pay-other-has-it={other.hand.kind}>{other.words}</p> : null}
          {other?.hand.kind === 'maya' ? (
            <p className="mt-3 text-sm text-ink/70" data-pay-past-maya="">
              Already paid by bank?{' '}
              <Link href={`${payPath(payable.reference)}?bank=1`} className="text-link underline">
                Send your receipt
              </Link>
            </p>
          ) : null}
          {/* Who sent it hears from us; to the other one there is nothing to wait for and nothing to promise. */}
          {other ? null : (
            <>
              <p className="mx-auto mt-2 max-w-sm text-sm text-ink/70">
                Please allow up to 24 hours.{' '}
                <InfoTip label="" ariaLabel="What happens next" align="center">
                  You&rsquo;ll get an email the moment it&rsquo;s confirmed — there&rsquo;s nothing else for you to do.
                </InfoTip>
              </p>
              {byMaya ? (
                <p className="mt-3 text-sm text-ink/70">Your money is safe — nothing is lost while we check.</p>
              ) : null}
              <p className="mt-4 text-xs text-ink/70">
                {activates}
              </p>
            </>
          )}
        </section>
      )}

      {search.error && (
        <p role="alert" className="mt-4 text-sm font-medium text-danger-700">{search.error}</p>
      )}
      {refused && !waiting ? (
        <p role="status" data-payment-refused="" className="mt-4 whitespace-pre-wrap rounded-card bg-[var(--sn-warning-soft)] p-4 text-sm text-[color:var(--sn-warning-deep)]">
          {refused}
        </p>
      ) : null}
      {maya.line && !waiting && !mayaOpen && maya.phase !== 'busy' && (
        <p role="status" data-pay-maya-line="" className="mt-4 text-sm text-ink/75">{maya.line}</p>
      )}

      {/*
        THE ONE ASK. The reference they typed was not on the picture they sent,
        so we hand it back once — owner 2026-08-28: *"if the reference code did
        not match, please type again or upload a cleaner photo."*

        ⚠ IT IS NOT AN ERROR AND IS NOT PAINTED AS ONE. Nothing has failed and
        nothing has been refused; the person may well be right and our reader
        wrong. It wears the notice tone, it says what to do, and the sentence
        that keeps it honest — "if you are sure, just send it again" — is part of
        the message the action redirects with, so it cannot be dropped by styling
        this block differently.
      */}
      {search.recheck && (
        <p className="mt-4 rounded-card bg-[var(--sn-warning-soft)] p-4 text-sm text-[color:var(--sn-warning-deep)]">
          {search.recheck}
        </p>
      )}

      {/*
        ── THE TWO DOORS, AND THERE IS NO THIRD ───────────────────────────────
        Owner: *"No option to pay later. then need to go back to uncheck their
        papic and setnayan AI purchase."* So: settle it (the panel below), or
        remove the extras. What is deliberately absent is the third door that
        used to be here as a "back to your dashboard" link — on this screen that
        reads as "skip this", which is the one thing he struck.

        ⚖ The removal is worded as a CHOICE, not a warning, and it names the cost
        of it: they can add these later, at the price without the set-up
        discount. Hiding that would make the cheaper offer feel like a trap.
      */}
      {setup && !waiting && (
        <form action={removeSetupExtras} className="mt-5 text-center">
          <input type="hidden" name="order_id" value={payable.orderId} />
          <input type="hidden" name="reference" value={payable.reference} />
          {payable.eventId && <input type="hidden" name="event_id" value={payable.eventId} />}
          <button
            type="submit"
            className="text-sm text-ink/70 underline underline-offset-4 hover:text-ink"
          >
            I don&rsquo;t want these after all — remove them
          </button>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-ink/70">
            Your event stays live.{' '}
            <InfoTip label="" ariaLabel="Adding them later" align="center">
              You can add these any time from your studio — at the normal price, without the set-up discount.
            </InfoTip>
          </p>
        </form>
      )}

      {/*
        ── THE WAITING PAGE MUST NOT BE A DEAD END ───────────────────────

        Owner, 2026-09-20, looking at his own verifying screen: *"after paying,
        there is no way to return to that event overview."*

        🔑 HE WAS AT THE BOTTOM OF THE PAGE AND THE ONLY EXIT WAS AT THE TOP.
        `payable.back` has always rendered — as a small underlined link above the
        first tile, which is scrolled off by the time somebody has read what they
        bought, the reference, and the verifying notice. /pay carries no site
        chrome either (SiteChrome self-gates to the marketing routes), so from
        there the browser's back button is the whole of the navigation.

        ⚖ THE SET-UP FLOW ALREADY HAD THIS AND THE ORDINARY ONE DID NOT. `setup
        && waiting` got a "Finish setting up" button here, so the person who paid
        during onboarding was handed back to their celebration and the person who
        paid from inside it was left staring at a card. Same state, same need —
        so the exit is unconditional in `waiting`, and the ordinary arm is built
        from the SAME `payable.back` the top link uses, never a second spelling
        of where this buyer came from.
      */}
      {waiting &&
        (setup && payable.eventId ? (
          <div className="mt-5 text-center">
            <Link href={`/dashboard/${payable.eventId}`} className={actionButtonClass('brand', { main: true, extra: '!h-11' })}>
              Finish setting up
            </Link>
            <p className="mt-2 text-xs text-ink/70">
              Nothing else to do here — we&rsquo;ll email you the moment it&rsquo;s confirmed.
            </p>
          </div>
        ) : payable.back ? (
          <div className="mt-5 text-center">
            <Link href={payable.back.href} className={actionButtonClass('brand', { main: true, extra: '!h-11' })}>
              {payable.back.label}
            </Link>
            {other ? null : (
              <p className="mt-2 text-xs text-ink/70">
                Nothing else to do here — we&rsquo;ll email you the moment it&rsquo;s confirmed.
              </p>
            )}
          </div>
        ) : null)}

      {!waiting && overCeiling && summary}
      {!waiting && overCeiling && (
        <p role="status" data-pay-over-ceiling="" className="mt-5 px-1 text-sm font-medium text-ink">
          {paymentOverCeilingMessage(maxPaymentPhp)}
        </p>
      )}

      {/*
        💳 MAYA IN TWO TAPS (owner 2026-11-22: *"why does it take 3 pay to enter maya. we want it quick and simple"*;
        DECISION_LOG "MAYA IN TWO TAPS"). With Maya open the page OPENS on the approved v3 pay page — the amount, Order
        summary, "Have a code?", Pay with, the pinned Pay ₱X — so it is buy → Pay ₱X → Maya's page. No step 1, no
        Continue, no 1/2 stepper. Step 1 (and its BDO next steps) stays for the BDO route and the fallback only.
      */}
      {!waiting && !overCeiling && mayaOpen && (
        <MayaPayStage
          reference={payable.reference}
          amountPhp={payable.amountPhp}
          title={payTitle(payable, false)}
          who={payable.who ?? null}
          billedToName={billedToName}
          billedToEmail={payable.paysForShop ? null : (user.email ?? null)}
          line={maya.line}
          code={codeBlock}
        />
      )}

      {!waiting && !overCeiling && !mayaOpen && (
      <PayPanel
        /*
          Their second attempt carries `rechecked`, which tells the action to
          accept whatever the picture says. We ask once and then get out of the
          way — a person who has already sent money must always have a way
          through.
        */
        rechecked={Boolean(search.recheck)}
        /*
          Carried so the recheck redirect can put it back. Without it, asking a
          buyer to check their reference would silently drop them OUT of the
          set-up flow — the "remove these extras" door disappears and the
          discount framing with it. Two changes that each behave correctly alone.
        */
        setup={setup}
        proofSent={false}
        receiptOnly={pastMaya || payable.onHold === true}
        resubmitNotice={resubmitNotice}
        amountPhp={payable.amountPhp}
        reference={payable.reference}
        orderId={payable.orderId}
        rails={rails}
        activatesLine={activates}
        summary={summaryFor(false)}
        initialStage={parseStage(search.step ?? (receiptOnly || search.recheck || search.error ? String(PROOF_STAGE) : undefined))}
        /*
          ⚠ EVERY OTHER PARAMETER RIDES ALONG. `?setup=1` is what tells this
          page it is the last step of setting a celebration up — a Continue
          link that dropped it would silently remove the "remove these extras"
          door and the set-up discount framing, and `?recheck=` is the only
          copy telling somebody what to fix.
        */
        stage2Notice={maya.phase === 'busy' ? maya.line : null}
        carryQuery={{
          setup: search.setup,
          sent: search.sent,
          error: search.error,
          recheck: search.recheck,
          yes: search.yes,
          bank: pastMaya ? '1' : undefined,
        }}
      />
      )}

      {/* 💳 "Pay later" (drawing C): the quiet way out of the yes's pay page — a text link, under the one main button. */}
      {payLater && !waiting && (
        <p className="mt-4 text-center" data-pay-later="">
          <Link href={payLater} className="text-sm text-link underline">
            {YES_LANDS_WORDS.payLater}
          </Link>
        </p>
      )}
    </main>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 py-1.5 text-sm text-ink/80">
      <span className="mt-0.5 grid h-[22px] w-[22px] flex-none place-items-center rounded-full border border-ink/15 text-[11px] font-bold text-ink">
        {n}
      </span>
      <span>{children}</span>
    </div>
  );
}

