/**
 * THE BOOKING ASK ON THE SUPPLIER'S CUSTOMER CARD — the supplier's half of
 * pair P2 (`SUPPLIER_CONNECTION_MAP_2026-10-10.md` rows 12–16; owner
 * 2026-10-10: a Suppliers-page piece is not working when only the couple's
 * half exists).
 *
 *   LockRequestAnswer      the ask is open: Agree · Turn it down, IN PLACE —
 *                          the forms post `return_to` = this card, so the
 *                          answer lands back here and is said here
 *   LockAnswerLine         what that answer did (`lib/lock-answer-notice.ts`)
 *   BookingAskOutcomeLine  the ask closed without a booking: you said no · you
 *                          did not answer in 48 hours · they took it back
 *
 * EVERY LINE IS THE COUPLE'S LINE FOR THE SAME ROW, pronoun turned
 * (`lib/booking-ask-words.ts`): "Asked to book · waiting for your yes" here is
 * "Asked to book · waiting for their yes" on the couple's Build and Find.
 *
 * 💸 THE FEE SEAM. Agree posts `vendorAgreeToLock` and nothing else. On
 * `rd/booking-fee-rules` (owner 2026-10-12 #1, "the fee is CREATED at the
 * supplier's YES") that action calls `mintBookingFeeForBooking` itself, so this
 * panel needs no fee logic: what it shows before the press is the shipped
 * forecast (`BookingFeeNotice`), what it posts is the yes.
 *
 * Server-rendered; the two actions are props so the dev lab
 * (`/dev/booking-ask-lab`) draws the same panel without a session.
 */
import Link from 'next/link';
import { CLIENT_IS_NOT_YOURS } from '@/lib/vendor-duties';
import { ArrowRight, Check, X } from 'lucide-react';
import { BookingFeeNotice } from '@/app/_components/booking-fee-notice';
import { BlockerAskRow } from '@/app/_components/chat/blocker-ask-row';
import { PayoutMethodNudge } from '@/app/vendor-dashboard/_components/payout-method-nudge';
import { askLine, type SupplierAskOutcome } from '@/lib/booking-ask-words';
import { feeForATeammate, type FeeDisclosure } from '@/lib/booking-fee-disclosure';
import type { PayoutReadiness } from '@/lib/deposit-pay-step';
import { whoPaysTheFee } from '@/lib/shop-money-people';
import { formatLongTimestamp } from '@/lib/format-date';
import type { LockAnswerNotice } from '@/lib/lock-answer-notice';
import { ActionButton } from '@/components/action-button';
import { HOLD_WORDS } from '@/lib/service-plan-hold';
import { lockRequestFuseLabel } from '@/lib/lock-request-state';
import { formatPhp } from '@/lib/php';
import { AskSubmit } from '@/app/_components/ask-submit';
import { InfoTip } from '@/app/_components/info-tip';
import { DeclineReasonFields } from '@/app/_components/decline-reason-fields';
import type { DayCheckRead } from '@/lib/day-check';
import { BookedDayNotSetLine } from '@/app/_components/booked-day-not-set-line';
import { DayCheckLine } from './day-check-line';
import { WaitlistForm } from './waitlist-form';
import { TopUpCarryOver, type CarryOverTopUp } from './top-up-carry-over';
import { AgreeGiftPicker } from './agree-gift-picker';
import { AskGiftLine, AskPriceLine, AskPriceSeen } from '@/app/_components/ask-facts-lines';
import { BookingValueList, BookingValueRow } from './booking-value-panel';
import type { AgreeGiftBasis } from '@/lib/agree-gifts';
import type { PiecesAsk } from '@/lib/pieces-ask.server';
import { shopInputClass } from '@/app/vendor-dashboard/_components/kit';
import { NotThroughForm } from '@/app/vendor-dashboard/_components/not-through-form';

type FormAction = (formData: FormData) => void | Promise<void>;

const ico = { 'aria-hidden': true, strokeWidth: 1.9 } as const;

/**
 * The supplier's answer, on the client card itself (PR-H slice B).
 *
 * 🔑 A SECOND PLACE TO ANSWER, NOT A SECOND ANSWER. Both buttons post to the
 * SAME two server actions the Overview feed's card uses, which post to the same
 * two DEFINER RPCs. Nothing about the state machine lives here — this file
 * decides where the control appears and nothing else. If the decline reason ever
 * changes shape, it changes in one place.
 *
 * ⚠ THE FORM CARRIES ONLY `vendor_id` (+ `return_to`). The actions read `event_id` off the
 * envelope the RPC returns from the row it authorized, never off the form — the
 * confused-deputy rule those actions carry in their own docblock.
 */
export function LockRequestAnswer({
  eventVendorId,
  expiresAt,
  payoutReadiness,
  feeForecast: forecast,
  returnTo,
  mayAnswer,
  whoPays = null,
  agreeLock,
  declineLock,
  dayCheck = null,
  dayNotSet = null,
  waitlistAsk,
  heldService = null,
  askedPackage = null,
  now = new Date(),
  layout = 'panel',
  carryOver = null,
  giftBasis = null,
  askPieces = null,
  askTotalPhp,
  askBookedPhp,
  valueBeside = false,
}: {
  eventVendorId: string;
  expiresAt: string | null;
  /** S19 — asked HERE because agreeing makes the deposit the couple's next step. */
  payoutReadiness: PayoutReadiness;
  /**
   * What agreeing will cost them, named BEFORE the button. `null` when the fee
   * system is dark or this booking carries none — silence, never a "₱0".
   */
  feeForecast: FeeDisclosure | null;
  /** May this person answer for the client (`mayChangeClient`)? If not: the ask, and who answers it — no button. */
  mayAnswer: boolean;
  /** Who pays the shop's fee and adds a way to be paid, when the reader may do neither. Null = they may. */
  whoPays?: string | null;
  /** This card's own path — the answer lands back here (`lockAnswerReturnTo`). */
  returnTo: string;
  agreeLock: FormAction;
  declineLock: FormAction;
  /**
   * THE DAY, BEFORE THE YES (owner 2026-11-04, `lib/day-check.ts`) — `readDayCheck`'s answer. Drawn as one line above
   * Agree; on a FULL day (the yes's own verdict) Agree gives way to "Waiting list". Null = not read (the lab): nothing
   * is drawn and Agree stands as before. A `failed` read says so and keeps Agree — the server still refuses a full day.
   */
  dayCheck?: (DayCheckRead & { halls?: { taken: string[]; free: string[] } | null }) | null;
  /** 📅 The shop's other bookings in the ask's month whose day is not set yet (`readBookedDayNotSetForAsk`), by name. */
  dayNotSet?: readonly string[] | null;
  /** `vendorWaitlistTheAsk` — "Waiting list" on a full day; answers in place (`waitlist-form.tsx`). */
  waitlistAsk?: (prev: { status: string } | null, formData: FormData) => Promise<{ status: string }>;
  /**
   * 🧭 The asked-for service the PLAN holds (owner 2026-11-06, SERVICES LIFE CYCLE), by name — `heldServiceOfAsk`.
   * Set → Agree is not offered (the database would refuse it: `a_held_service_takes_no_booking`); the forward pill
   * "Pick which stay on" takes its place. Null → Agree as always.
   */
  heldService?: string | null;
  /** The package they asked for: its name and what it comes to, under the ask. Null for a single service. */
  askedPackage?: { name: string; totalPhp: number | null } | null;
  /** The render instant (the lab pins it). */
  now?: Date;
  /**
   * 💸 THE CARRY-OVER (owner 2026-11-12, booking-fee top-up rule 4): a top-up from another booking is OVERDUE, so
   * Agree gives way to "Settle ₱X to accept" and its sheet (`top-up-carry-over.tsx`). Null → Agree as always — and a
   * HELD top-up is always null here (`overdueTopUps`). The server refuses the yes too (`top_up_owed`).
   */
  carryOver?: CarryOverTopUp | null;
  /**
   * 🚦 `blocker` — drawn inside the chat's full-screen blocker (Build 3, prototype v8.3): the ordinary yes and no become
   * ONE row of equal widths, **Turn down | Agree and book** (`BlockerAskRow`, the same two actions). A full day and a
   * held service keep their shipped single answer. `panel` (default) is the shipped layout, unchanged.
   */
  layout?: 'panel' | 'blocker';
  /**
   * 🎁 GIFT FOR SERVICES (owner 2026-11-15): the picker above Agree — fee · gift · "You pay if you agree" — whose picks
   * post with the yes (`gift`, one per pack) to `vendorAgreeToLock`. `fetchAgreeGiftBasis`; null when the yes raises no
   * bill (free, promo, badge reward) or a read failed — then Agree looks exactly as before.
   */
  giftBasis?: AgreeGiftBasis | null;
  /**
   * 🪑 Rented by the piece (Availability step 4, ruling 2): the yes says how many pieces (`booked_quantity`), taken all
   * or nothing by `set_booked_quantity`. Null → Agree as always. Set → the panel layout, so the field is beside Agree.
   */
  askPieces?: PiecesAsk | null;
  /** The price the yes agrees to (`feeBaseTotalPhp`). Null = none or unread, and it says so; left out → no line. */
  askTotalPhp?: number | null;
  /** The booked price the panel was drawn with, posted with the yes (`AskPriceSeen`). */
  askBookedPhp?: number | null;
  /**
   * 🧾 WHAT BOOKING HERE GETS YOU (owner 2026-12-09, plan #8939 § 8 item 6): the row under the fee and the gift opens the
   * panel in the shared Sheet. `valueBeside` (the customer card): from `lg` up the panel is drawn open in a right column
   * beside the ask instead (drawing "A on a computer"). Off (the chat): the row and its sheet at every width.
   */
  valueBeside?: boolean;
}) {
  // The deadline is the one the DATABASE stamped and the sweep enforces —
  // never a window recomputed here.
  const left = lockRequestFuseLabel(expiresAt, now);
  const fuse =
    left === null
      ? 'They are waiting on your answer.'
      : left === 'closing now'
        ? 'Closing now — once it does, the request is gone and they will look elsewhere.'
        : `${left} — after that the request closes and they will look elsewhere.`;
  // Full = the RPC's own `slot_full || daily_full` for THIS ask (never recounted here). A failed read is not full.
  const dayFull = dayCheck?.kind === 'ok' && dayCheck.check.full;
  // A free booking (the shipped forecast's free arms) reads "Open now" on the panel; a billed one "When the fee is paid".
  // Somebody who agrees but doesn't pay reads that the shop pays it.
  const feeForecast = forecast && whoPays ? feeForATeammate(forecast) : forecast;
  const valueFree = feeForecast?.tone === 'good';
  const valueHeadingId = `booking-value-${eventVendorId}`;
  return (
    <section
      className={`mt-3 border-y py-3.5 ${valueBeside ? 'lg:grid lg:grid-cols-2 lg:gap-sn-5' : ''}`}
      style={{ borderColor: 'var(--sn-line)' }}
      data-booking-ask="requested"
    >
    <div className="min-w-0">
      <p className="text-sm font-semibold text-ink">{askLine('requested', 'supplier')}</p>
      {askedPackage ? (
        <p className="mt-0.5 text-sm font-semibold text-ink" data-asked-package="">
          {askedPackage.name}
          {askedPackage.totalPhp === null ? null : ` · Total ${formatPhp(askedPackage.totalPhp)}`}
        </p>
      ) : null}
      <p className="mt-0.5 text-sm text-ink/70">{fuse}</p>
      {/* A package's total is on its own line above. */}
      {askedPackage && askedPackage.totalPhp !== null ? null : <AskPriceLine totalPhp={askTotalPhp} />}
      {/* Saying WHY the page is thin is part of the answer: the venue address
          and the run-of-show arrive with the yes. */}
      <div className="mt-2 text-[13px] text-ink/70">
        <InfoTip label="What you can see before you agree" align="start">
          You are seeing the area, the date and the headcount. The exact venue and the day-of run-of-show open the
          moment you agree.
        </InfoTip>
      </div>
      <PayoutMethodNudge readiness={payoutReadiness} context="lock" ask={whoPays} />
      {/* ⚠ ABOVE THE BUTTON, NOT BELOW IT. A fee named after the press is a
          receipt, not a disclosure. */}
      <BookingFeeNotice disclosure={feeForecast} />
      {feeForecast && whoPays ? (
        <p className="mt-1 text-sn-md text-ink/70" data-booking-ask-who-pays="">
          {whoPaysTheFee(whoPays)}
        </p>
      ) : null}
      {/* The day under the ask — ABOVE the button, like the fee: a full day is known before the tap, never after. */}
      <DayCheckLine read={dayCheck} />
      <BookedDayNotSetLine names={dayNotSet} />
      {/* 🧾 What the booking opens, named where the supplier decides (drawing A, the fourth row). */}
      <BookingValueRow free={valueFree} beside={valueBeside} />
      {!mayAnswer ? (
        <p className="mt-3 text-sm text-ink" data-booking-ask-who="">
          {CLIENT_IS_NOT_YOURS}
        </p>
      ) : layout === 'blocker' && !askPieces && !heldService && !(dayFull && waitlistAsk) && !carryOver ? (
        <>
          {/* 🎁 This row has no picker, so the gift its yes gives is named here. */}
          <AskGiftLine basis={giftBasis} />
          <BlockerAskRow eventVendorId={eventVendorId} returnTo={returnTo} agreeLock={agreeLock} declineLock={declineLock} bookedPhp={askBookedPhp} />
        </>
      ) : (
        <>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {heldService ? (
          // On plan hold: a yes can only be refused again — the one door is the pick (My Shop › Which services stay on).
          <ActionButton
            tone="brand"
            main
            icon={<ArrowRight {...ico} />}
            label={HOLD_WORDS.pickPill}
            href="/vendor-dashboard/services#stay-on"
            className="!h-11 !min-h-11"
            data-testid="held-ask-pick"
          />
        ) : (
          <>
        {carryOver ? (
          // 💸 An overdue top-up elsewhere: the one door is to settle it (the yes would be refused — `top_up_owed`).
          <TopUpCarryOver owed={carryOver} thisBookingFee={feeForecast?.headline ?? null} />
        ) : (
          <>
        {dayFull && waitlistAsk ? (
          // A FULL day (the verdict the yes itself would refuse with): Agree is not offered — "Waiting list" is.
          <WaitlistForm eventVendorId={eventVendorId} returnTo={returnTo} action={waitlistAsk} />
        ) : (
          <NotThroughForm action={agreeLock}>
            <input type="hidden" name="vendor_id" value={eventVendorId} />
            <AskPriceSeen bookedPhp={askBookedPhp} />
            <input type="hidden" name="return_to" value={returnTo} />
            {giftBasis ? <AgreeGiftPicker basis={giftBasis} /> : null}
            <div className={askPieces ? 'flex flex-wrap items-end gap-2' : 'contents'}>
            {askPieces ? (
              <label className="flex flex-col text-[13px] text-ink/70" data-booking-ask-pieces="">
                How many {askPieces.cardName} they need
                <input
                  type="number"
                  name="booked_quantity"
                  required={askPieces.asked === null}
                  defaultValue={askPieces.asked ?? undefined}
                  min={1}
                  max={askPieces.have ?? undefined}
                  step={1}
                  inputMode="numeric"
                  className={`${shopInputClass} mt-1 h-11 w-32`}
                  aria-describedby={askPieces.have !== null ? 'booking-ask-pieces-have' : undefined}
                />
                {askPieces.have !== null ? (
                  <small id="booking-ask-pieces-have" className="mt-0.5 text-[12px] text-ink/60">
                    You have {askPieces.have.toLocaleString('en-US')}
                  </small>
                ) : null}
              </label>
            ) : null}
            <AskSubmit tone="brand" main icon={<Check {...ico} />} label="Agree to this booking" pendingLabel="Agreeing…" />
            </div>
          </NotThroughForm>
        )}
          </>
        )}
          </>
        )}
      </div>
      {/* A no is a real answer, but not one mis-tap away from a yes. */}
      <details className="mt-3" data-booking-ask-no="">
        <summary className="flex min-h-11 cursor-pointer items-center text-sm text-ink/70">Can&rsquo;t take this booking?</summary>
        <NotThroughForm action={declineLock} className="mt-1 flex flex-wrap items-center gap-2">
          <input type="hidden" name="vendor_id" value={eventVendorId} />
          <input type="hidden" name="return_to" value={returnTo} />
          {/* Why ▾ + an optional line, joined into the one \`reason\` field the action reads (no Undo — the couple
              is told at once). */}
          <DeclineReasonFields />
          <AskSubmit tone="neutral" icon={<X {...ico} />} label="Turn it down" pendingLabel="Sending…" />
        </NotThroughForm>
      </details>
        </>
      )}
    </div>
      {valueBeside ? (
        <aside className="hidden lg:block" data-booking-value-beside="">
          <BookingValueList free={valueFree} headingId={valueHeadingId} />
        </aside>
      ) : null}
    </section>
  );
}

/** What the supplier's answer did — said where they pressed. */
export function LockAnswerLine({ notice }: { notice: LockAnswerNotice }) {
  return (
    <p
      role={notice.tone === 'refused' ? 'alert' : 'status'}
      data-lock-answer={notice.tone}
      // A status line, not a card (2026-10-11 look: frames only on what you press).
      // 🌙 No `dark:` override: the danger ramp is already mirrored under html.dark (globals.css, 100 ↔ 900), so
      // `text-danger-900` reads #F4D7C9 on the dark page. The old `dark:text-danger-100` inverted it TWICE — back to
      // the deep #5F3021, dark red on near-black.
      className={`mt-3 border-l-2 py-1 pl-3 text-sm ${
        notice.tone === 'refused' ? 'border-danger-500 text-danger-900' : 'border-mulberry text-ink'
      }`}
    >
      {notice.text}
      {notice.door && notice.doorEverywhere ? (
        <>
          {' '}
          <Link href={notice.door.href} className="font-semibold underline underline-offset-2" data-lock-answer-door="">
            {notice.door.label}
          </Link>
        </>
      ) : null}
    </p>
  );
}

/** The ask closed without a booking — the couple's line for the same row. */
export function BookingAskOutcomeLine({ outcome }: { outcome: SupplierAskOutcome }) {
  // A timestamp → the Manila day it happened on (never its UTC date).
  const when = outcome.at ? formatLongTimestamp(outcome.at) || null : null;
  return (
    <section className="mt-3 border-y py-3" style={{ borderColor: 'var(--sn-line)' }} data-booking-ask={outcome.state}>
      <p className="text-sm font-semibold text-ink">
        {outcome.line}
        {when ? <span className="font-normal text-ink/70"> · {when}</span> : null}
      </p>
      {outcome.words ? <p className="mt-0.5 text-sm text-ink/70">Your words: &ldquo;{outcome.words}&rdquo;</p> : null}
      <p className="mt-0.5 text-sm text-ink/70">
        {outcome.state === 'declined'
          ? 'The hosts were told. If they ask again, it shows here to answer.'
          : outcome.state === 'expired'
            ? 'The ask closed on its own. If they ask again, it shows here to answer.'
            : 'Nothing to answer. If they ask again, it shows here.'}
      </p>
    </section>
  );
}
