'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { FileUpload } from '@/app/_components/file-upload';
import { InfoTip } from '@/app/_components/info-tip';
import { ReceiptReadFields } from '@/app/_components/payment/receipt-read-fields';
import { SubmitButton } from '@/app/_components/submit-button';
import { submitPaymentProof } from '../actions';
import { payAmount } from '@/lib/pay-amount';
import { PAYMENTS_PAUSED_MESSAGE } from '@/lib/payment-channels';
import { useModalA11y } from '@/lib/use-modal-a11y';
import { OverlayBackdrop } from '@/app/_components/overlay-backdrop';
import {
  ChannelToggle,
  PaymentDetailsBlock,
  type RailIdentity,
} from '@/app/_components/payment/payment-rails';
import {
  PAY_STAGES,
  PROOF_STAGE,
  advanceLabel,
  nextStage,
  prevStage,
  shouldMountProof,
  stageHref,
  type PayStage,
} from '@/lib/pay-stages';

/**
 * /pay/[reference] — THREE STAGES, ONE AT A TIME.
 *
 * ⚖ OWNER RULING, 2026-09-20. All three tiles used to render together: numbered
 * like steps, shown as a ~2,039px scroll, with the proof-upload form open for a
 * payment nobody had made yet.
 *
 *   1 · What you're paying   the item, the figure, the reference, who it is for
 *   2 · Pay                  the code, the account details, the honest line
 *   3 · Send your proof      the receipt screenshot — nothing typed (owner 2026-11-17)
 *
 * ── HOW IT MOVES, AND WHY IT IS BUILT THIS WAY ─────────────────────────────
 *
 * 🔑 THE STAGE IS IN THE URL (`?step=`), following `app/open-shop` rather than
 * inventing a second spelling. Three things fall out of that and none of them
 * needed code: **browser Back works**, each stage is **linkable**, and with
 * JavaScript off or still loading the SERVER renders the right stage — because
 * every advance control is a real `<a href>` that this component only
 * intercepts once it is interactive.
 *
 * ⚠ AND NOTHING IS UNMOUNTED ON THE WAY BACK. `shouldMountProof` keeps the
 * proof form in the document from the moment its stage is first reached, so
 * going back to look at the code again and returning does not empty the picked
 * file and the typed digits — a file input and React state both die on unmount
 * and neither says so. Before that stage is reached it is genuinely ABSENT,
 * which is the other half of the owner's ruling.
 *
 * ⚠ WHY THIS IS ONE COLUMN. The first cut of the prototype put the summary and
 * the QR side by side. On a phone that is not a second column, it is a second
 * SCREEN with nothing pointing at it — the owner reported: *"it just went to
 * the you're paying for… never showed the pay this exact amount and no way to
 * get there."* Do not reintroduce a two-column layout here.
 */

/** A receiving-account id — what the proof form posts as `channel`. */
type Channel = string;

/**
 * One OPEN receiving account, as the server built it (the page asks
 * `openAccounts`, so a switched-off account never arrives here at all).
 */
export type ChannelInfo = RailIdentity & {
  /**
   * The amount-carrying code, ALREADY RENDERED, as an inline PNG — or null
   * when we could not mint or could not draw one.
   *
   * 🔑 IT IS AN IMAGE, NOT A PAYLOAD, AND THAT IS THE FIX. While this was a
   * payload the browser had to render, `minted` was null on the first paint
   * and the static merchant code — scannable, worth ₱0 — held the screen until
   * the `qrcode` chunk arrived. Owner, 2026-09-20: *"the amount is not filled
   * up. it only shows 0."* A rendered image has no such window.
   */
  mintedUrl: string | null;
  /** The uploaded static QR image, used when there is no minted one. */
  staticUrl: string | null;
  number: string | null;
  name: string | null;
};

export function PayPanel({
  rechecked,
  setup,
  proofSent,
  receiptOnly = false,
  resubmitNotice,
  amountPhp,
  reference,
  orderId,
  rails,
  activatesLine,
  summary,
  initialStage,
  carryQuery,
  maya,
  stage2Notice,
}: {
  /**
   * TRUE on the render right after we asked them to check their reference
   * against their own picture. It rides into the form as a hidden field, and
   * the action then accepts whatever the picture says.
   *
   * 🔑 WE ASK ONCE. Somebody who has already sent money must always have a way
   * through — they are the ones a stricter rule would trap, because a person
   * with a genuinely wrong receipt gives up while a person with a real payment
   * and an unlucky read keeps trying.
   */
  rechecked: boolean;
  /** TRUE when this bill is part of the onboarding set-up flow (`?setup=1`). */
  setup: boolean;
  proofSent: boolean;
  /**
   * Somebody else may be paying this bill right now: the page is the receipt form and nothing else. No steps, no code, no
   * account number, whatever the address or the Back button asks for.
   */
  receiptOnly?: boolean;
  /** What the admin asked for, when they sent the payer back for better proof. */
  resubmitNotice: string | null;
  amountPhp: number;
  reference: string;
  orderId: string;
  /** The OPEN receiving accounts, in the admin's order. Empty = every rail closed. */
  rails: readonly ChannelInfo[];
  activatesLine: string;
  /**
   * Stage 1's contents — the order summary — rendered on the SERVER and handed
   * in. It reads the payable, the catalogue and the event; none of that belongs
   * in a client bundle just because the stage machinery is interactive.
   */
  summary: ReactNode;
  /** From `?step=`, so the server paints the stage the address asks for. */
  initialStage: PayStage;
  /** Every other query parameter this page was opened with — see `stageHref`. */
  carryQuery: Record<string, string | undefined>;
  /**
   * 💳 MAYA IS THE PAY STAGE WHEN IT IS ON (owner 2026-11-21, DECISION_LOG "BDO QR is not an option — only the
   * safety route when Maya is off"; v3 drawing `prototypes/pay_maya_2026-11-21/pay_maya_fable.html`). Given, it
   * REPLACES stage 2 — no BDO card, no QR — and there is no proof stage: two dots, not three. Null = the shipped
   * BDO page, untouched (Maya off, no keys, busy, or above the ceiling).
   */
  maya?: ReactNode;
  /** One calm line under "Pay this exact amount" — "Maya is busy — pay by BDO QR. Nothing has been charged." (v3). */
  stage2Notice?: string | null;
}) {
  // The first OPEN account in the admin's order — BDO, the only rail a payer is
  // offered (owner 2026-11-17: "we will make all our transactions enter BDO
  // Account"). `openAccounts` decides that; this only picks the first.
  const [chosen, setChannel] = useState<Channel>(rails[0]?.id ?? '');
  // A rail switched off since this page painted is never the one on screen.
  const info = rails.find((r) => r.id === chosen) ?? rails[0] ?? null;
  const channel: Channel = info?.id ?? '';

  const mayaMode = maya != null;
  // On the Maya path there is no stage 3 to land on — an old `?step=3` address reads as the pay stage.
  const [stage, setStage] = useState<PayStage>(receiptOnly ? PROOF_STAGE : mayaMode && initialStage === PROOF_STAGE ? 2 : initialStage);
  /**
   * Has the proof stage ever been on screen in this visit?
   *
   * ⛔ NOT `stage === PROOF_STAGE`. That is the question about NOW, and using
   * it would unmount the form the instant somebody went back to re-read the
   * code — losing the file they had picked and the digits they had typed, with
   * nothing on screen to say it had happened.
   */
  const [reachedProof, setReachedProof] = useState(receiptOnly || (!mayaMode && initialStage === PROOF_STAGE));
  const proofMounted = shouldMountProof(stage, reachedProof);

  /**
   * 🔑 THE HISTORY ENTRY IS WHAT MAKES BACK WORK, and `popstate` is what makes
   * it work in BOTH directions. `pushState` rather than a router navigation on
   * purpose: a navigation re-renders the tree and would unmount the proof form,
   * which is the one thing this component must not do.
   */
  useEffect(() => {
    if (receiptOnly) return;
    const onPop = () => {
      const url = new URL(window.location.href);
      const raw = url.searchParams.get('step');
      const to: PayStage = raw === '3' && !mayaMode ? 3 : raw === '2' || raw === '3' ? 2 : 1;
      setStage(to);
      if (to === PROOF_STAGE) setReachedProof(true);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [mayaMode, receiptOnly]);

  const go = (to: PayStage) => {
    setStage(to);
    if (to === PROOF_STAGE) setReachedProof(true);
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', stageHref(reference, to, carryQuery));
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  // Every rail closed. `info` is null exactly when no account is open (an empty
  // `rails`), and spelling it as the null check lets TypeScript narrow `info`
  // in the open branches below.
  const railsClosed = info === null;

  return (
    <>
      {!receiptOnly && <StageRail stage={stage} reference={reference} carryQuery={carryQuery} onGo={go} last={mayaMode ? 2 : PROOF_STAGE} />}

      {/* ── STAGE 1 ─────────────────────────────────────────────────────────
          The summary is the server's; the way onward is this component's.
          `hidden` rather than unmounted, because the summary is cheap and a
          person who goes back to check the figure should not wait for it. */}
      {!receiptOnly && (
      <div hidden={stage !== 1}>
        {summary}
        <div className="mt-5">
          <StageLink
            stage={2}
            reference={reference}
            carryQuery={carryQuery}
            onGo={go}
            className="button-primary w-full justify-center"
          >
            {advanceLabel(1)}
          </StageLink>
        </div>
        {/* ⚖ NOBODY IS FORCED THROUGH THREE TAPS FOR A NUMBER. Somebody who
            only wants the account details — because they already know how they
            are paying, or they are on a desktop copying into a banking app —
            gets them here without leaving stage 1. */}
        {/* BDO is not an option while Maya is on (owner 2026-11-21) — its numbers are not printed either. */}
        {!mayaMode && (
        <details className="mt-4 rounded-lg border border-ink/12 bg-ink/[0.02] px-4 py-3">
          <summary className="cursor-pointer text-sm font-medium text-ink">
            Show all the payment details
          </summary>
          <div className="mt-3 space-y-3">
            {railsClosed ? (
              <p role="status" className="text-sm text-ink/75">
                {PAYMENTS_PAUSED_MESSAGE}
              </p>
            ) : (
              <>
                {rails
                  .filter((c) => c.number || c.name)
                  .map((c) => (
                    <p key={c.id} className="text-sm text-ink/70">
                      <span className="block text-xs text-ink/55">{c.label}</span>
                      {c.number && (
                        <span className="text-[15px] font-semibold tabular-nums tracking-wide text-ink">
                          {c.number}
                        </span>
                      )}
                      {c.name && <span className="block text-xs text-ink/55">{c.name}</span>}
                    </p>
                  ))}
                <p className="text-sm text-ink/70">
                  Amount to send:{' '}
                  <span className="font-semibold tabular-nums text-ink">{payAmount(amountPhp)}</span>
                </p>
              </>
            )}
          </div>
        </details>
        )}
      </div>
      )}

      {/* ── STAGE 2 · MAYA (when on) — the server's Maya stage, in place of everything below ── */}
      {mayaMode && <div hidden={stage !== 2}>{maya}</div>}

      {/* ── STAGE 2 ──────────────────────────────────────────────────────── */}
      {!receiptOnly && (
      <div hidden={stage !== 2 || mayaMode}>
        <section id="payCard" className="mt-5 scroll-mt-4 border-t border-ink/10 pt-6">
          <StepHead n={2} title="Pay this exact amount" />
          {stage2Notice ? (
            <p role="status" data-pay-maya-busy="" className="mb-4 text-sm text-ink/75">
              {stage2Notice}
            </p>
          ) : null}
          {/*
            🔑 EVERY RAIL CLOSED. Both personal accounts are at their monthly
            receiving cap and the owner switched them off — a transfer now
            fails at the bank. Show no QR and no number (the fallback tab
            below would otherwise hand out BDO's with BDO switched off).
            The proof stage still exists: somebody who paid before the
            switch still needs to send their picture.
          */}
          {railsClosed ? (
            <p role="status" className="rounded-lg border border-ink/15 bg-ink/[0.03] p-4 text-sm text-ink/75">
              {PAYMENTS_PAUSED_MESSAGE}
            </p>
          ) : (
            <>
              {/* 🔁 THE SAME RAILS THE COUPLE'S CHECKOUT DRAWER SHOWS.
                  Owner, 2026-09-20: *"cant we have 1 type of payment process?
                  and just have this one that pops up on the right corner?"* —
                  so the cards, the code and the account rows are now ONE
                  component (app/_components/payment/payment-rails.tsx) rather
                  than a tab row and a QrTile that only ever agreed by hand.
                  What did NOT move is this page's lifecycle: the order already
                  exists here, which is what makes /pay an address you can come
                  back to. */}
              <ChannelToggle channel={channel} onChange={setChannel} rails={rails} />

              {/* ⛔ THE MANUAL FALLBACK IS INSIDE THIS BLOCK — the account name,
                  the number and the exact amount, each copyable. It is the
                  route for anyone whose wallet refuses the code, which is the
                  one thing a code-first screen must never take away. */}
              <PaymentDetailsBlock
                /* 🔑 `mintedUrl` IS THE SERVER'S IMAGE AND IT STAYS. Handing a
                   payload down for the browser to draw is what put a ₱0 static
                   code on screen until the `qrcode` chunk arrived — owner:
                   "the amount is not filled up. it only shows 0." No payload
                   is passed, so there is nothing for the browser to draw and
                   no window in which the wrong code can show. */
                info={{
                  id: info.id,
                  label: info.label,
                  kind: info.kind,
                  name: info.name,
                  number: info.number,
                  staticUrl: info.staticUrl,
                  mintedUrl: info.mintedUrl,
                }}
                referenceCode={reference}
                amountPhp={amountPhp}
                /* Not "below": on this page the picture is the NEXT STAGE. */
                proofHint="then send us the screenshot on the next step."
              />
            </>
          )}

          <p className="mt-4 text-xs leading-relaxed text-ink/70">
            Paying on the same phone? Tap Share and save the code to your photos.{' '}
            <InfoTip label="" ariaLabel="About paying on the same phone" align="start">
              Your bank app&rsquo;s scanner can open it from your photos.
            </InfoTip>
          </p>

          <div className="mt-5 flex flex-col gap-2">
            <StageLink
              stage={3}
              reference={reference}
              carryQuery={carryQuery}
              onGo={go}
              className="button-primary w-full justify-center"
            >
              {advanceLabel(2)}
            </StageLink>
            <StageLink
              stage={1}
              reference={reference}
              carryQuery={carryQuery}
              onGo={go}
              className="text-center text-sm text-ink/60 underline underline-offset-4"
            >
              Back
            </StageLink>
          </div>
        </section>
      </div>
      )}

      {/* ── STAGE 3 ──────────────────────────────────────────────────────────
          ⛔ ABSENT, NOT HIDDEN, UNTIL ITS STAGE IS REACHED — and never
          unmounted afterwards. See `shouldMountProof`. */}
      {proofMounted && !mayaMode && (
        <div hidden={stage !== PROOF_STAGE}>
          <section id="proofCard" className="mt-5 scroll-mt-4 border-t border-ink/10 pt-6">
            {receiptOnly ? <h1 className="mb-4 text-lg font-semibold text-ink">Send your receipt</h1> : <StepHead n={3} title="Send your proof" />}
            {resubmitNotice && (
              <p className="mb-4 rounded-lg border border-mulberry/40 bg-mulberry/[0.06] p-3 text-sm text-ink">
                {resubmitNotice}
              </p>
            )}
            {proofSent ? (
              <div className="rounded-xl bg-white p-5 text-center">
                <h2 className="text-lg font-semibold text-ink">We&rsquo;re checking your payment</h2>
                <p className="mt-2 text-sm text-ink/65">
                  You&rsquo;ll get an email once it&rsquo;s confirmed &mdash; usually within 24 hours.
                  Nothing else to do.
                </p>
              </div>
            ) : (
              <ProofForm
                orderId={orderId}
                reference={reference}
                amountPhp={amountPhp}
                channel={channel}
                rechecked={rechecked}
                setup={setup}
              />
            )}
            {!receiptOnly && (
            <div className="mt-4">
              <StageLink
                stage={2}
                reference={reference}
                carryQuery={carryQuery}
                onGo={go}
                className="text-sm text-ink/60 underline underline-offset-4"
              >
                Back to the code
              </StageLink>
            </div>
            )}
          </section>
        </div>
      )}

      {/* On the Maya pay stage the Maya stage pins its own Pay button (v3); a second bar would be a second Pay. */}
      {!(mayaMode && stage === 2) && (
      <StickyBar
        amountPhp={amountPhp}
        activatesLine={activatesLine}
        proofSent={proofSent}
        stage={stage}
        reference={reference}
        carryQuery={carryQuery}
        onGo={go}
      />
      )}
    </>
  );
}

/**
 * The control that leaves a stage.
 *
 * 🔑 IT IS AN ANCHOR FIRST AND A BUTTON SECOND. With JavaScript off, still
 * loading, or broken, this navigates to `?step=N` and the server paints that
 * stage — the flow keeps working. Once React is listening, `onClick` takes
 * over so nothing is re-rendered and the proof form is not unmounted.
 */
function StageLink({
  stage,
  reference,
  carryQuery,
  onGo,
  className,
  children,
}: {
  stage: PayStage;
  reference: string;
  carryQuery: Record<string, string | undefined>;
  onGo: (s: PayStage) => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <a
      href={stageHref(reference, stage, carryQuery)}
      className={`inline-flex items-center ${className ?? ''}`}
      onClick={(e) => {
        // Let a modified click open a new tab, exactly as any link would.
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        onGo(stage);
      }}
    >
      {children}
    </a>
  );
}

/** Where they are, and a way back to anywhere they have already been. */
function StageRail({
  stage,
  reference,
  carryQuery,
  onGo,
  last,
}: {
  stage: PayStage;
  reference: string;
  carryQuery: Record<string, string | undefined>;
  onGo: (s: PayStage) => void;
  /** The last stage drawn: 3 on the BDO route, 2 on the Maya path (no proof to send). */
  last: PayStage;
}) {
  return (
    <nav aria-label="Paying, step by step" className="mb-4 flex items-center gap-2">
      {PAY_STAGES.filter(({ n }) => n <= last).map(({ n, title }) => {
        const done = n < stage;
        const here = n === stage;
        const dot = (
          <span
            className={`grid h-6 w-6 flex-none place-items-center rounded-full text-[12px] font-bold ${
              here ? 'bg-ink text-white' : done ? 'bg-ink/15 text-ink' : 'bg-ink/[0.06] text-ink/40'
            }`}
          >
            {n}
          </span>
        );
        return (
          <span key={n} className="flex items-center gap-2">
            {/* ⚠ ONLY A STAGE ALREADY PASSED IS A LINK. A forward jump would
                skip paying and land somebody on the upload for a payment they
                have not made — the thing the owner struck. */}
            {done ? (
              <StageLink stage={n} reference={reference} carryQuery={carryQuery} onGo={onGo}>
                {dot}
              </StageLink>
            ) : (
              dot
            )}
            {here && <span className="sn-eye">{title}</span>}
          </span>
        );
      })}
    </nav>
  );
}

/*
 * ⛔ `jump(id)` LIVED HERE AND IS GONE. It scrolled between the three tiles
 * because all three were on one page; with one stage on screen at a time there
 * is nothing to scroll TO, and leaving it would have been a second way to move
 * that the URL knew nothing about.
 */

function StepHead({ n, title }: { n: number; title: string }) {
  return (
    <div className="mb-4 flex items-center gap-2.5">
      <span className="grid h-6 w-6 place-items-center rounded-full bg-ink text-[12px] font-bold text-white">
        {n}
      </span>
      <span className="sn-eye">{title}</span>
    </div>
  );
}


/* 🔁 ChannelTab AND QrTile ARE GONE — the cards and the code now come from
   app/_components/payment/payment-rails.tsx, which the couple's checkout
   drawer renders too (owner, 2026-09-20: "cant we have 1 type of payment
   process?").

   ⛔ THE ONE THING THAT MUST NOT COME BACK WITH THEM: the renderer in the
   BROWSER. QrTile used to hold `useEffect` + `import('qrcode')`, so `minted`
   was null on every first render and the image fell through to the STATIC
   merchant code — real, scannable, and worth ₱0. It swapped itself for the
   right one some hundreds of milliseconds later; on a phone on mobile data
   that window is not theoretical, and the owner paid through it on
   2026-09-20. This page therefore hands the shared block a `mintedUrl` the
   SERVER drew and NO payload, so there is nothing for a browser to draw and
   no window in which the ₱0 code can show. */

/**
 * Proof — the receipt screenshot, and nothing to type (owner 2026-11-17).
 *
 * Owner, 2026-08-21: *"show the preview of the screenshot so they can read the
 * reference number and type it."* So the picture STAYS on screen above the
 * field and enlarges on tap. The preview is a local object URL from the file
 * they just picked — the uploaded copy lives in the PRIVATE bucket and is only
 * ever readable through a short-lived signed link, so it is never fetched back
 * to render here.
 */
function ProofForm({
  orderId,
  reference,
  amountPhp,
  channel,
  rechecked,
  setup,
}: {
  orderId: string;
  reference: string;
  amountPhp: number;
  channel: Channel;
  rechecked: boolean;
  setup: boolean;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  // The picked picture, handed to the on-phone reader (ReceiptReadFields).
  const [picked, setPicked] = useState<File | null>(null);
  const [big, setBig] = useState(false);
  const urlRef = useRef<string | null>(null);
  const bigRef = useRef<HTMLDivElement>(null);
  useModalA11y({ open: big && !!preview, onClose: () => setBig(false), containerRef: bigRef, back: false });
  const idempotencyKey = useMemo(() => crypto.randomUUID(), []);

  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  return (
    <form action={submitPaymentProof} className="space-y-4">
      <input type="hidden" name="reference" value={reference} />
      {/* No amount is posted: submitPaymentProof stamps the ORDER's own amount
          (see "The amount is a claim, not a control" in ../actions.ts), so a
          posted figure was a field filled in and thrown away (Root map). */}
      <input type="hidden" name="channel" value={channel} />
      <input type="hidden" name="client_idempotency_key" value={idempotencyKey} />
      {/* Their second attempt. See `rechecked` on PayPanel — we ask once. */}
      {rechecked && <input type="hidden" name="rechecked" value="1" />}
      {/* So a recheck can send them back to the SAME screen they were on. */}
      {setup && <input type="hidden" name="setup" value="1" />}

      <p className="text-sm text-ink/65">
        Upload your payment receipt &mdash; nothing to type. We read it and confirm within 24 hours.
      </p>

      {preview && (
        <div className="rounded-xl bg-white p-3 text-center">
          <button type="button" data-press-none="" onClick={() => setBig(true)} aria-label="Enlarge the payment screenshot you just picked" className="block w-full cursor-zoom-in">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={preview}
              alt="The payment screenshot you just picked"
              className="mx-auto max-h-[340px] w-full max-w-[300px] rounded-lg border border-ink/10 object-contain"
            />
          </button>
          <p className="mt-2 text-xs text-ink/60">
            This is the receipt we&rsquo;ll read &mdash; tap to enlarge.
          </p>
        </div>
      )}

      <FileUpload
        // Payment proofs are PRIVATE: bank and wallet screenshots carry account
        // numbers and names. Private bucket, read only through signed GETs.
        bucket="thread-files"
        pathPrefix={`payments/${orderId}`}
        name="screenshot_ref"
        unsavedHint="press I’ve sent the payment below"
        // The picture IS the proof now that nothing is typed — the action refuses a send without it.
        label={preview ? 'Use a different picture' : 'Your payment screenshot'}
        help="PNG, JPEG, WebP or HEIC up to 5 MB."
        maxSizeMB={5}
        acceptedTypes={[
          'image/png',
          'image/jpeg',
          'image/webp',
          'image/gif',
          'image/heic',
          'image/heif',
        ]}
        variant="wide"
        onFilePicked={(file) => {
          if (urlRef.current) URL.revokeObjectURL(urlRef.current);
          const url = URL.createObjectURL(file);
          urlRef.current = url;
          setPreview(url);
          setPicked(file);
        }}
      />

      {/* 🔒 READ ON THIS PHONE (owner 19 Nov 2026: "BDO buyer receipts are read
          on the phone; the outside AI call is removed"): the amount, date, time
          and reference are filled from the picture by the in-app reader, and
          the payer can fix any of them. No outside AI. */}
      <ReceiptReadFields file={picked} expectedPhp={amountPhp} channel={channel} />

      {/* ⛔ THE TYPED REFERENCE FIELD IS GONE (owner 2026-11-17, verbatim:
          *"the don't have to type. we detect after they sent it and log the
          data for the admin to send his counterpart screenshot"*). The action
          reads the reference, the amount, the date and the time off this
          picture ON THIS PHONE (ReceiptReadFields, above) and stores them on
          the payment for the admin to match. Advisory only — nothing read here
          approves money. */}

      <SubmitButton className="button-primary w-full" pendingLabel="Sending…">
        I&rsquo;ve sent the payment
      </SubmitButton>

      {big && preview && (
        <div
          ref={bigRef}
          className="fixed inset-0 z-50 grid place-items-center p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Your payment screenshot, enlarged"
        >
          <OverlayBackdrop onClose={() => setBig(false)} label="Close the enlarged screenshot" />
          {/* A tap on the picture still closes it, as before: it lets the tap through to the backdrop. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={preview}
            alt="Your payment screenshot, enlarged"
            className="pointer-events-none relative max-h-[86vh] max-w-[min(420px,88vw)] rounded-xl bg-white"
          />
        </div>
      )}
    </form>
  );
}

/**
 * The bar that makes the next step reachable without scrolling blind. It names
 * the amount at all times — the one number the payer keeps checking — and its
 * button follows where they are on the page.
 */
function StickyBar({
  amountPhp,
  activatesLine,
  proofSent,
  stage,
  reference,
  carryQuery,
  onGo,
}: {
  amountPhp: number;
  activatesLine: string;
  proofSent: boolean;
  stage: PayStage;
  reference: string;
  carryQuery: Record<string, string | undefined>;
  onGo: (s: PayStage) => void;
}) {
  /**
   * ⛔ THE SCROLL LISTENER IS GONE, AND IT IS NOT A SIMPLIFICATION — it is the
   * same fact stated once instead of twice. The bar used to guess which step a
   * person was on from how far they had scrolled, because every step was on
   * one page. The stage IS the answer now, and a second derivation of it could
   * only ever disagree with the first.
   */
  const last = stage === PROOF_STAGE;
  const label = proofSent ? 'Back to the code' : (advanceLabel(stage) ?? 'Continue');
  const target = proofSent ? prevStage(stage) : nextStage(stage);

  return (
    <div data-glass-row="pay-bar" className="sn-glass-row fixed inset-x-0 bottom-0 z-40 pl-[max(1rem,var(--sn-safe-l))] pr-[max(1rem,var(--sn-safe-r))] py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))]">
      <div className="mx-auto flex max-w-[560px] items-center gap-3">
        <span className="whitespace-nowrap text-[17px] font-bold tabular-nums text-ink">
          <span className="block font-sans text-[11px] font-normal text-ink/55">
            {/* On the receipt step the money is already on its way: the figure is what was sent, not what to send. */}
            {proofSent ? 'Checking' : last ? 'Amount' : 'To pay'}
          </span>
          {payAmount(amountPhp)}
        </span>
        {/* On the last stage the bar carries no action: the only thing left to
            do is the form's own submit, and a second button beside it is a
            second thing to press that does not send the proof. */}
        {last && !proofSent ? (
          <span className="flex-1 text-right text-xs leading-snug text-ink/55">
            Upload your receipt above.
          </span>
        ) : (
          <StageLink
            stage={target}
            reference={reference}
            carryQuery={carryQuery}
            onGo={onGo}
            className="button-primary flex-1 justify-center"
          >
            {label}
          </StageLink>
        )}
      </div>
      <p className="sr-only">{activatesLine}</p>
    </div>
  );
}
