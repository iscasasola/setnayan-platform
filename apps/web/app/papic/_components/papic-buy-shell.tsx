'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { Camera, Check, CircleAlert, Clock, Gift, X, Zap } from 'lucide-react';
import { useModalA11y } from '@/lib/use-modal-a11y';
import { loadCloses, saveClose } from '@/lib/notice-memory';
import { startPapicGuestPurchase } from '../buy/actions';
import type { PapicGuestOffer, PapicGuestSheetOrders, PapicGuestBuyFor } from '@/lib/papic-guest-buy';
import type { BuyWait } from '@/lib/papic-buy-urgency';
import { formatPhp, PRICE_UNREAD } from '@/lib/php';
import { OverlayBackdrop } from '@/app/_components/overlay-backdrop';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';

/**
 * "ADD CREDITS" — the guest's doorway, on the capture screen itself.
 *
 * ── THE SHEET (owner-approved Fable drawing, 1 Dec 2026) ──────────────────
 * Owner, on the old sheet: too wordy, not like an app. And the rule under it:
 * *"when they are guests, they can always buy"* · *"but what they buy is only
 * for their own credits."* · *"yes a, expire with the event."* So:
 *   • the guest's OWN balance on top ("Your credits");
 *   • the live packs as three tiles — credits and price, nothing else;
 *   • a "For" dropdown — "Just me" (the default) or "Everyone here" (ruling a);
 *   • ONE main button that says what you get and what you pay;
 *   • the manual check as one line; sign-in folded into the main button;
 *   • five states: choosing · pressed · waiting for the check · done · error.
 * Removed with the owner's OK on the drawing: the intro paragraph, the grey wait
 * box, both section headings, the "% off" text, and the §7b "give the unused
 * back" button (the choice now happens at the till; the server action stays).
 *
 * Two entries, because the two moments are different (owner-locked 2026-07-29):
 *   1. THE STANDING ENTRY — a quiet pill in the corner, always there.
 *   2. THE EXHAUSTION MOMENT — the sheet opens by itself the first time the
 *      camera refuses a shot for want of credits, via the window CustomEvent
 *      `papic:out-of-shots` (a dispatch nobody listens to is a no-op, so the
 *      capture surfaces render byte-identically with the flag off).
 *
 * ── WHAT THIS COMPONENT IS NOT ────────────────────────────────────────────
 * It is not the authority on anything. It paints offers the server resolved and
 * posts a `service_code` + `buy_for` CHOICE; every price, every entitlement and
 * whose credits they become are re-decided server-side in
 * app/papic/buy/actions.ts. Deleting this file would change no rule.
 */

/** The refusals the buy action can bounce back with — one short line each. */
const ERROR_COPY: Record<string, string> = {
  unavailable: 'That pack is not on sale right now.',
  // Owner 2026-08-21: "no. it needs to be in a new event." Say the rule.
  event_over:
    'This event is over. Credits are bought for one event at a time.',
  not_here: "We couldn't tell which camera you're holding. Reopen your QR link.",
  too_fast: 'One moment, then try again.',
  unknown_rung: 'That pack is gone. Pick another one.',
  no_camera: "We couldn't set up your camera. Nothing was charged.",
  not_your_camera: 'You can only add credits to the camera you are holding.',
  not_reloadable: 'This camera shoots from the shared pool. Pick “Everyone here”.',
  already_pending: 'That pack is already waiting for a check.',
  order_failed: 'That didn’t go through. Nothing was charged.',
  // Owner 2026-08-21: buying needs an account (the receipt has to live somewhere).
  needs_account: 'Sign in to buy. Your receipt stays with your account.',
  nothing_to_release: 'There is nothing unused left to give.',
};
const GENERIC_ERROR = 'That didn’t go through. Nothing was charged.';

const credits = (n: number) => n.toLocaleString('en-PH');

/**
 * The done view shows ONCE per order. That "shown" mark is kept by the one notice memory
 * (`lib/notice-memory.ts`) — never a store of its own (`there-is-one-notice-system.test.ts`).
 */
const doneNoticeKey = (orderId: string) => `papic-buy-done:${orderId}`;

type View = 'choose' | 'waiting' | 'done';

export function PapicBuyShell({
  offers,
  seatToken,
  returnTo,
  error,
  wait,
  ownLeft,
  canKeepForSelf,
  orders,
  signInHref,
}: {
  offers: readonly PapicGuestOffer[];
  /** Present on the seat camera; absent on the guest camera (cookie identity). */
  seatToken?: string | null;
  /** Where a refusal bounces back to. Re-validated server-side — see safeReturnTo. */
  returnTo: string;
  error?: string | null;
  /** The confirmation wait, resolved server-side so the promise and the admin
   *  queue's ordering come off one function (lib/papic-buy-urgency.ts). */
  wait: BuyWait;
  /** The guest's own credits left. null = could not be read ("Couldn't read",
   *  never a 0 that looks like an empty balance). */
  ownLeft: number | null;
  /** May this caller keep credits for themselves? false → "Everyone here" only. */
  canKeepForSelf: boolean;
  /** Orders still being checked, and the one that just landed. */
  orders: PapicGuestSheetOrders;
  /** Signed out → the main button goes here (sign in, then straight back). */
  signInHref: string | null;
}) {
  const [open, setOpen] = useState<boolean>(Boolean(error));
  const [view, setView] = useState<View>('choose');
  const autoOpened = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const justSettled = orders.justSettled;
  // Whether this order's done view was already shown (null = not read yet → it shows; showing twice is harmless).
  const [doneShown, setDoneShown] = useState<boolean | null>(null);
  const settledId = justSettled?.orderId ?? null;
  useEffect(() => {
    if (!settledId) return;
    let live = true;
    loadCloses([doneNoticeKey(settledId)])
      .then((m) => live && setDoneShown(m.has(doneNoticeKey(settledId))))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [settledId]);
  const markSeen = useCallback((orderId: string) => {
    setDoneShown(true);
    void saveClose(doneNoticeKey(orderId), null).catch(() => undefined);
  }, []);

  // Which view the sheet opens on. A refusal always lands on "choose" (it is
  // about a pack). Otherwise a payment that just landed is shown ONCE, then the
  // ones still being checked, then the packs.
  const firstView = useCallback((): View => {
    if (error) return 'choose';
    if (justSettled && doneShown !== true) return 'done';
    if (orders.pending.length > 0) return 'waiting';
    return 'choose';
  }, [error, justSettled, doneShown, orders.pending.length]);

  const openSheet = useCallback(() => {
    setView(firstView());
    setOpen(true);
  }, [firstView]);

  const close = useCallback(() => {
    if (view === 'done' && justSettled) markSeen(justSettled.orderId);
    setOpen(false);
  }, [view, justSettled, markSeen]);
  // Escape-to-close, Tab trapped inside, focus moved in on open and restored
  // to the trigger on close (the camera behind is never reachable).
  useModalA11y({ open, onClose: close, containerRef: dialogRef, back: false });

  useEffect(() => {
    // Back from sign-in (`?papic_buy=open`): open where they left off.
    try {
      if (new URLSearchParams(window.location.search).get('papic_buy') === 'open') openSheet();
    } catch {
      /* no URL to read — stay closed */
    }
    // Only ever auto-open ONCE on exhaustion: a camera that keeps refusing would
    // otherwise re-open this over the viewfinder at every press.
    const onOut = () => {
      if (autoOpened.current) return;
      autoOpened.current = true;
      openSheet();
    };
    window.addEventListener('papic:out-of-shots', onOut);
    return () => window.removeEventListener('papic:out-of-shots', onOut);
  }, [openSheet]);

  if (offers.length === 0) return null;

  const pendingOwn = orders.pending
    .filter((o) => o.kind === 'one_reload')
    .reduce((sum, o) => sum + o.points, 0);

  return (
    <>
      {/* 📱 On the full-screen camera this sits on the camera's bottom row, right — the row the camera keeps clear for it
          (its consent toggle stops 10rem short), so nothing overlaps (owner's iPhone 2026-10-30). 44 px tall. */}
      <button
        type="button"
        data-papic-add-credits=""
        onClick={openSheet}
        className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(1rem,var(--sn-safe-r))] z-40 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-black/60 px-4 py-2 text-xs font-medium text-white backdrop-blur hover:bg-black/75"
      >
        <Camera aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
        Add credits
      </button>

      {open ? (
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label="Add credits"
          className="fixed inset-0 z-50 flex items-end justify-center p-0 focus:outline-none sm:items-center sm:p-4"
        >
          <OverlayBackdrop onClose={close} />
          <div
            data-papic-buy-sheet=""
            className="relative flex max-h-[85dvh] w-full max-w-md flex-col gap-sn-4 overflow-y-auto overscroll-contain rounded-t-lg bg-raised px-sn-4 pb-[max(env(safe-area-inset-bottom),24px)] text-ink shadow-xl [animation:sn-sheet-rise_var(--sn-m-move)_var(--sn-m-spring)_backwards] motion-reduce:animate-none sm:rounded-lg"
          >
            {/* The top block — title, close, balance. In dark it carries the tone glow (K2); light has none. */}
            <div
              className="-mx-sn-4 rounded-t-lg px-sn-4 pt-sn-2"
              style={{ background: 'var(--color-band-glow, none)' }}
            >
              <div aria-hidden className="mx-auto mb-sn-1 h-1 w-9 rounded-full bg-ink/20" />
              <div className="flex min-h-11 items-center justify-between">
                <h2 className="text-sn-3xl font-bold tracking-tight">Add credits</h2>
                <button
                  type="button"
                  onClick={close}
                  aria-label="Close"
                  className="sn-press -mr-1 inline-flex h-11 w-11 items-center justify-center rounded-full bg-ink/[0.06] text-ink/70"
                >
                  <X aria-hidden className="h-5 w-5" strokeWidth={1.75} />
                </button>
              </div>
              <div className="flex flex-col gap-0.5 py-sn-1" data-papic-own-balance="">
                <span className="text-sn-md font-medium text-ink/70">Your credits</span>
                <span className="flex items-center gap-sn-2">
                  {ownLeft === null ? (
                    <span className="text-sn-xl font-semibold">Couldn&rsquo;t read</span>
                  ) : (
                    <span className="text-sn-title tabular-nums">
                      {credits(ownLeft)}
                    </span>
                  )}
                  {view === 'done' && justSettled ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2.5 py-1 text-sn-sm font-semibold text-success">
                      <Check aria-hidden className="h-3 w-3" strokeWidth={2.5} />
                      {justSettled.kind === 'one_reload'
                        ? `${credits(justSettled.points)} added`
                        : `${credits(justSettled.points)} given to everyone`}
                    </span>
                  ) : view === 'waiting' && pendingOwn > 0 ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-warn/10 px-2.5 py-1 text-sn-sm font-semibold text-warn">
                      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-warn" />
                      +{credits(pendingOwn)} checking
                    </span>
                  ) : null}
                </span>
                <span className="text-sn-md text-ink/80">
                  Your camera spends these first. Nobody else can.
                </span>
              </div>
            </div>

            {view === 'choose' ? (
              <ChooseView
                offers={offers}
                seatToken={seatToken}
                returnTo={returnTo}
                error={error ?? null}
                wait={wait}
                canKeepForSelf={canKeepForSelf}
                signInHref={signInHref}
              />
            ) : (
              <div className="flex flex-col gap-sn-4">
                {view === 'waiting' ? (
                  <ul className="rounded-md border border-ink/10" data-papic-buy-waiting="">
                    {orders.pending.map((o) => (
                      <li
                        key={o.orderId}
                        className="flex min-h-14 items-center justify-between gap-sn-3 border-t border-ink/10 px-sn-3 py-sn-2 first:border-t-0"
                      >
                        <span className="flex flex-col">
                          <span className="text-sn-lg font-semibold tabular-nums">
                            {credits(o.points)} credits
                          </span>
                          <span className="text-sn-sm text-ink/70">
                            {o.pricePhp != null ? formatPhp(o.pricePhp) : PRICE_UNREAD}
                            {o.kind === 'pool_topup' ? ' · for everyone' : ' · for you'}
                          </span>
                        </span>
                        <span className="text-sn-sm font-semibold text-warn">Checking</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <button
                  type="button"
                  onClick={close}
                  className="sn-press inline-flex min-h-[52px] w-full items-center justify-center rounded-full bg-sn-accent text-sn-lg font-bold text-sn-on-accent"
                >
                  Back to camera
                </button>
                {view === 'waiting' ? <WaitLine wait={wait} /> : null}
                <button
                  type="button"
                  onClick={() => {
                    if (view === 'done' && justSettled) markSeen(justSettled.orderId);
                    setView('choose');
                  }}
                  className="-mt-sn-2 inline-flex min-h-11 items-center justify-center text-sn-lg font-semibold text-mulberry"
                >
                  Buy more credits
                </button>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}

/** The manual check, as one line (same source as the admin queue's order). */
function WaitLine({ wait }: { wait: BuyWait }) {
  return (
    <p className="-mt-sn-2 flex items-center justify-center gap-1.5 text-center text-sn-sm text-ink/70">
      {wait.sameDay ? (
        <Zap aria-hidden className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
      ) : (
        <Clock aria-hidden className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
      )}
      {wait.copy}
    </p>
  );
}

const FOR_OPTIONS = [
  { key: 'me', label: 'Just me', hint: 'Only your camera spends them.' },
  { key: 'everyone', label: 'Everyone here', hint: 'Every camera at the party can use them.' },
] as const;

function ChooseView({
  offers,
  seatToken,
  returnTo,
  error,
  wait,
  canKeepForSelf,
  signInHref,
}: {
  offers: readonly PapicGuestOffer[];
  seatToken?: string | null;
  returnTo: string;
  error: string | null;
  wait: BuyWait;
  canKeepForSelf: boolean;
  signInHref: string | null;
}) {
  // The middle pack is picked first when there are three — the one most
  // guests mean; otherwise the first.
  const [picked, setPicked] = useState<string>(
    offers[offers.length === 3 ? 1 : 0]?.serviceCode ?? '',
  );
  const [forWhom, setForWhom] = useState<PapicGuestBuyFor>(canKeepForSelf ? 'me' : 'everyone');
  const offer = offers.find((o) => o.serviceCode === picked) ?? offers[0]!;
  const price = formatPhp(offer.pricePhp);

  return (
    <form action={startPapicGuestPurchase} className="flex flex-col gap-sn-4">
      {/* The CHOICE, and only the choice. No price is posted — the server
          resolves it from the catalog (SEC-4) — and `buy_for` is re-decided
          there too (only the exact word "everyone" gives a pack to the room). */}
      <input type="hidden" name="return_to" value={returnTo} />
      <input type="hidden" name="buy_for" value={forWhom} />
      {seatToken ? <input type="hidden" name="seat_token" value={seatToken} /> : null}

      <PackTiles offers={offers} picked={offer.serviceCode} onPick={setPicked} />

      {canKeepForSelf ? (
        <div className="flex min-h-12 items-center justify-between rounded-md border border-ink/10 pl-sn-3 pr-sn-1">
          <span className="text-sn-lg text-ink/80">For</span>
          <PickMenu
            label="Who are these for?"
            value={forWhom}
            options={FOR_OPTIONS}
            onPick={(k) => setForWhom(k === 'everyone' ? 'everyone' : 'me')}
            dataAttr="data-papic-buy-for"
          />
        </div>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="flex items-center gap-sn-2 rounded-sm bg-danger/[0.07] px-sn-3 py-2.5 text-sn-md text-danger"
        >
          <CircleAlert aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          {ERROR_COPY[error] ?? GENERIC_ERROR}
        </p>
      ) : null}

      {signInHref ? (
        <>
          <a
            href={signInHref}
            data-papic-buy-sign-in=""
            className="sn-press inline-flex min-h-[52px] w-full items-center justify-center rounded-full bg-sn-accent text-sn-lg font-bold text-sn-on-accent"
          >
            Sign in &amp; buy · {price}
          </a>
          <p className="-mt-sn-2 text-center text-sn-sm text-ink/70">
            Your receipt stays with your account.
          </p>
        </>
      ) : (
        <>
          <OfferSubmit
            label={
              error
                ? `Try again · ${price}`
                : forWhom === 'everyone'
                  ? `Give ${credits(offer.points)} credits · ${price}`
                  : `Buy ${credits(offer.points)} credits · ${price}`
            }
            gift={forWhom === 'everyone'}
          />
          <WaitLine wait={wait} />
        </>
      )}
    </form>
  );
}

/** Three packs, one row — a single-choice group of real radios (the form posts the picked one). */
function PackTiles({
  offers,
  picked,
  onPick,
}: {
  offers: readonly PapicGuestOffer[];
  picked: string;
  onPick: (code: string) => void;
}) {
  const { pending } = useFormStatus();
  return (
    <fieldset
      disabled={pending}
      className={`grid gap-sn-2 ${offers.length >= 3 ? 'grid-cols-3' : 'grid-cols-2'} ${pending ? 'opacity-50' : ''}`}
    >
      <legend className="sr-only">Credit packs</legend>
      {offers.map((o) => {
        const on = o.serviceCode === picked;
        return (
          <label
            key={o.serviceCode}
            className={`sn-press relative flex min-h-24 cursor-pointer flex-col items-center justify-center rounded-md border px-sn-2 py-sn-3 text-center ${
              on ? 'border-sn-accent bg-sn-accent/[0.08] ring-1 ring-inset ring-sn-accent' : 'border-ink/10 bg-raised'
            }`}
          >
            <input
              type="radio"
              name="service_code"
              value={o.serviceCode}
              checked={on}
              onChange={() => onPick(o.serviceCode)}
              className="sr-only"
            />
            {on ? (
              <span
                aria-hidden
                className="absolute right-1.5 top-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-sn-accent text-sn-on-accent"
              >
                <Check className="h-3 w-3" strokeWidth={2.5} />
              </span>
            ) : null}
            <span className="text-sn-2xl font-bold tabular-nums">{credits(o.points)}</span>
            <span className="text-sn-sm text-ink/70">credits</span>
            <span className={`mt-1.5 text-sn-lg font-semibold tabular-nums ${on ? 'text-mulberry' : ''}`}>
              {formatPhp(o.pricePhp)}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

/** The ONE main button: pressed at once, locked until the payment page opens. */
function OfferSubmit({ label, gift }: { label: string; gift: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className="sn-press inline-flex min-h-[52px] w-full items-center justify-center gap-sn-2 rounded-full bg-sn-accent text-sn-lg font-bold text-sn-on-accent disabled:cursor-wait"
      disabled={pending}
      aria-busy={pending}
      data-pending={pending ? 'true' : undefined}
    >
      {pending ? (
        // The step, said — no spinner under /papic (papic-and-panood-wear-the-house-pieces).
        'Opening payment…'
      ) : (
        <>
          {gift ? <Gift aria-hidden className="h-4 w-4" strokeWidth={1.75} /> : null}
          {label}
        </>
      )}
    </button>
  );
}
