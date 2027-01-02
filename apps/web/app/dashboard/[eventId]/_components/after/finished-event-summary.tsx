import Link from 'next/link';
import { ChevronRight, Users, Compass, Sparkles, Newspaper, Images, PencilLine } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import type { AfterSummary } from '@/lib/after-summary';
import { formatCount } from '@/lib/format-number';
import type { HomeMoneyRead } from '@/lib/home-facts';
import type { LifecyclePhase } from '@/lib/lifecycle-stage';
import { TO_PAY_UNREAD } from '@/lib/my-list';
import { formatPhp } from '@/lib/php';

/**
 * finished-event-summary.tsx — what the Overview says once the day is over.
 *
 * Owner, 2026-08-21, on a Movie Night that had already happened: *"why can i
 * still plan and build and create guest list as if it hasn't ended. what we
 * want is to show the summary of the overview, guest, marketplace, suite, and
 * the editorial maker."*
 *
 * ─── THIS IS THE DAY-OF TAKEOVER'S TWIN, ON PURPOSE ──────────────────────
 * The shape is not new. On the day itself the planning stack already RECEDES
 * behind "Planning tools — still here if you need them" while a grid of what
 * matters right now leads the page (`day-of-mode/grid.tsx`, council verdict
 * Phase 6). After the day the same move is right for a different reason, so
 * it is the same move: five summary cards lead, the planning stack is one
 * click away, and nothing is deleted.
 *
 * 🔒 RECEDED, NOT REMOVED. A host still adding the cousin who turned up
 * unannounced, or still settling a supplier's balance, must not find the
 * guest list gone because the app decided the party was over. Every planning
 * route stays live and every rail row stays where it was; two rows JOIN them
 * (Editorial · Galleries — see `customer-nav-config.ts`).
 *
 * ─── A NUMBER WE COULD NOT READ IS NOT ZERO ──────────────────────────────
 * Each figure is `number | null` and `null` means NOT MEASURED. A card whose
 * count is null shows its words and its door and NO figure — printing "0
 * guests" because a read was refused is how a summary quietly lies. See
 * `lib/after-summary.ts`.
 *
 * ⚠ ZERO ITSELF IS HONEST AND IS SHOWN. Prod is pre-launch: this very event
 * has 0 guests and 0 suppliers, and that is the plan, not a defect. The card
 * says so in words a person can act on rather than hiding.
 */

type Props = {
  eventId: string;
  /** "wedding" | "event" — from `eventNoun`, so a Movie Night is never told
   *  its wedding is wrapped. */
  noun: 'wedding' | 'event';
  /** Already formatted for the venue's own clock by the caller. Null when the
   *  event has no date (which cannot reach this component today, but a card
   *  that assumes a date and gets none renders "Invalid Date"). */
  dateLabel: string | null;
  /** The event's public address, when it has one. */
  slug: string | null;
  summary: AfterSummary;
  /** What the event still owes its suppliers, from the one reader (`readEventToPay`): 'hidden' = not for this person, and
   *  nothing is said; null = it could not be read, and that is said. */
  toPay?: HomeMoneyRead;
  /**
   * 🍎 The iPhone app (lib/store-shell.ts). Its "More Services" card is not
   * drawn there: every service it counts is a paid web extra the app does not
   * offer or unlock, and its door (Home `?more=services`) opens nothing in
   * the app — it landed on Home. Held by `app/the-app-names-no-paid-service.test.ts`.
   */
  storeShell?: boolean;
  /**
   * 📌 The pre-day stage the couple PINNED and still holds after the day (`pinHeldAfterTheDay`) — guests are still
   * shown it, not the story. Null/absent: nothing pinned, or Post Event is. Post-wedding walk, 19 Dec 2026.
   */
  guestsStillSee?: Exclude<LifecyclePhase, 'editorial'> | null;
  /** The door beside that notice — the page hands in the shipped "Pick what shows" button (`HubPickButton`), so this
   *  file stays free of its server action and can be drawn by a unit test. */
  pinDoor?: React.ReactNode;
};

/** The pinned stage in the Event Hub's own words ("Pick what shows": Save the Date · Invitation · The Day · Post Event). */
const STILL_SEE_WORDS: Record<Exclude<LifecyclePhase, 'editorial'>, string> = {
  save_the_date: 'your Save the Date',
  rsvp: 'your Invitation',
  event: 'The Day page',
};

/** A figure, or nothing at all when it was never measured. */
function Figure({ value, unit }: { value: number | null; unit: string }) {
  if (value === null) return null;
  return (
    <span className="block text-[15px] font-semibold text-ink">
      {value} {value === 1 ? unit : `${unit}s`}
    </span>
  );
}

// 📐 DESIGN TEMPLATE (14 Nov 2026, rules 2 · 13 · 14): a part is one plain hairline row — icon, bold name and figure, one
// grey line under it, a terracotta › — and the whole row opens. No tile per part. The row's door words stay, for a
// screen reader, as the link's name.
function Card({
  href,
  Icon,
  title,
  children,
  cta,
  tour,
  newTab = false,
}: {
  /** Opens beside the dashboard, never over it (the public page). */
  newTab?: boolean;
  href: string;
  Icon: typeof Users;
  title: string;
  children: React.ReactNode;
  cta: string;
  /** 🔦 A spotlight tour's `data-tour` token (`lib/tours.ts`). */
  tour?: string;
}) {
  return (
    <li>
      <Link
        href={href}
        className="sn-press flex min-h-14 items-center gap-3 py-2.5 text-left"
        data-tour={tour}
        {...(newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      >
        <Icon aria-hidden className="h-4 w-4 flex-none text-terracotta" strokeWidth={1.75} />
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold uppercase tracking-[0.06em] text-ink/70">{title}</span>
          {children}
        </span>
        <span className="sr-only">{cta}</span>
        <ChevronRight aria-hidden className="h-4 w-4 flex-none text-terracotta" strokeWidth={2} />
      </Link>
    </li>
  );
}

export function FinishedEventSummary({ eventId, noun, dateLabel, slug, summary, toPay = 'hidden', storeShell = false, guestsStillSee = null, pinDoor = null }: Props) {
  const base = `/dashboard/${eventId}`;

  const editorialLine =
    summary.editorial === 'published'
      ? 'Your story is published on your page.'
      : summary.editorial === 'draft'
        ? 'You have a draft going. Finish it and publish.'
        : 'Not written yet. Words, photos, and a front page — this is the last thing left to do.';

  return (
    <section aria-label={`Your ${noun}, looking back`} className="space-y-3">
      {/* ONE LINE (page-header lock, owner 2026-07-19). The date carries the
          fact that it has happened; no eyebrow, no sub-heading. */}
      <h2 className="text-[17px] font-semibold text-ink">
        {dateLabel ? `That's a wrap — ${dateLabel}` : "That's a wrap"}
      </h2>

      {/* 📌 THE PAGE IS STILL HELD ON A PRE-DAY STAGE (post-wedding walk, 19 Dec 2026). The pin is the couple's and it
          stands; this only SAYS it, beside the shipped door that changes it. Without it the day-after page read "You
          are invited" to every guest and nothing here told the couple why. */}
      {guestsStillSee ? (
        <div role="status" data-after-pin={guestsStillSee} className="sn-tile space-y-2">
          <p className="text-sm text-ink">
            <span className="font-semibold">Guests still see {STILL_SEE_WORDS[guestsStillSee]}.</span>{' '}
            You picked it before the day, so your page has not moved on. Pick Post Event, or Automatic, to show what comes after.
          </p>
          {pinDoor}
        </div>
      ) : null}

      {/* THE EDITORIAL MAKER — the owner asked how to reach it, and until now
          the answer on a laptop was "through the Suite, through the website
          card, through a chip". It is the one thing here that is WORK still
          waiting, so it is the one part that wears a frame (template rule 2: only the next step is framed), on the
          warm surface, with the one main button. */}
      <div className="space-y-2 rounded-card bg-[var(--m-paper-2)] p-4" data-tour="post-story">
        <span className="flex items-center gap-2">
          <Newspaper aria-hidden className="h-4 w-4 flex-none text-terracotta" strokeWidth={1.75} />
          <span className="text-[13px] font-semibold uppercase tracking-[0.06em] text-ink/70">Editorial maker</span>
        </span>
        <span className="block text-xl font-bold tracking-tight text-ink">
          {summary.editorial === 'published'
            ? 'Your story is live'
            : summary.editorial === 'draft'
              ? 'Finish your story'
              : 'Write your story'}
        </span>
        <span className="block text-sm text-ink/75">{editorialLine}</span>
        <ActionButton
          tone="brand"
          main
          href={`${base}/story`}
          icon={<Newspaper aria-hidden strokeWidth={1.9} />}
          label="Open the editorial maker"
          className="w-full"
        />
      </div>

      <ul className="divide-y divide-ink/10">
        {/* 🚪 THIS ROW OPENED THE PAGE IT IS ON (post-wedding walk, 19 Dec 2026): `href={base}` is this very Overview, so
            "Open your page" went nowhere, and it repeated Memories' photo count. It opens the page guests see now, in
            a new tab (the Home rule: a View never takes the dashboard away); an event with no address has no row. */}
        {slug ? (
          <Card href={`/${slug}`} newTab Icon={Sparkles} title="Your page" cta="Open your page">
            <span className="mt-0.5 block text-[13px] text-ink/75">
              {`Your ${noun} lives at /${slug} — it keeps working, and the story goes on it.`}
            </span>
          </Card>
        ) : null}

        {/* ✏️ THE PAGE CAN STILL BE CHANGED AFTER THE DAY (owner 20 Dec 2026, verbatim: "we need to be able to edit").
            Until now the After page opened the public page and nothing that edits it: the Maker and "Pick what shows"
            were behind the "Planning tools" fold, and the pick's door was drawn only while a pre-day pin was held.
            Both doors are the shipped ones — the Maker's own address and `HubPickButton` (handed in as `pinDoor`). The
            pick is not drawn twice: while the notice above holds it, this row keeps the Maker's door alone. */}
        {slug ? (
          <li data-after-edit="" className="flex flex-wrap items-center gap-2 py-3">
            <ActionButton
              tone="neutral"
              href={`${base}/launch`}
              icon={<PencilLine aria-hidden strokeWidth={1.9} />}
              label="Edit your page"
            />
            {guestsStillSee ? null : pinDoor}
          </li>
        ) : null}

        <Card href={`${base}/guests`} Icon={Users} title="Guests" cta="Open the guest list">
          <Figure value={summary.guests} unit="guest" />
          <span className="mt-0.5 block text-[13px] text-ink/75">
            {summary.guests === 0
              ? 'Nobody was added to this one.'
              : summary.checkedIn !== null && summary.checkedIn > 0
                ? `${summary.checkedIn} checked in on the day.`
                : summary.guestsAttending !== null
                  ? `${formatCount(summary.guestsAttending)} said they were coming.`
                  : 'Who you invited, and who came.'}
          </span>
        </Card>

        <Card
          // With suppliers, land on "Your team" (the shipped ?tab=build deep
          // link) — the names who worked the day, each with its review chip.
          // With none, the plain bench is the honest destination.
          href={summary.suppliers === 0 ? `${base}/vendors` : `${base}/vendors?tab=build`}
          Icon={Compass}
          title="Suppliers"
          cta={summary.suppliers === 0 ? 'Open the marketplace' : 'Open your suppliers'}
        >
          <Figure value={summary.suppliers} unit="supplier" />
          {toPay === null ? (
            <span className="block text-sn-md text-ink/75" data-after-to-pay="unread">{TO_PAY_UNREAD}</span>
          ) : toPay !== 'hidden' && toPay.owing > 0 ? (
            <span className="block text-sn-md font-medium text-ink" data-after-to-pay="">{formatPhp(toPay.owing)} still to pay</span>
          ) : null}
          {/* ⚠ NO "N STILL NEED A REVIEW" NUMBER, ON PURPOSE.
              The first cut subtracted reviews-written from suppliers-on-the-list
              and called the remainder "still waiting on a word from you" — two
              inventions in one line. The list included every name the couple had
              only shortlisted, and a review is not even OPEN until the supplier
              marks the job done or a month has passed (`reviewState`, the gate
              the review page and RLS both enforce). A prompt to do something the
              product would then refuse is worse than no prompt.

              One place decides whose window is open, and this card points at it.

              ⚠ CORRECTED 2026-08-23. This paragraph used to state that the
              supplier list "already shows Leave a review beside exactly the ones
              whose window is open". It did not. That chip lived only on
              `plan-budget-accordion.tsx`, which renders solely when
              BUDGET_BUILD_ENABLED=false — the kill switch, never thrown in
              production. So this card sent the couple to a list of plain rows
              with nothing to press. The chip now ships on "Your team"
              (`build-locked.tsx`), which is the surface that actually renders,
              and this link lands on it. A sentence is not a mechanism. */}
          <span className="mt-0.5 block text-[13px] text-ink/75">
            {summary.suppliers === 0
              ? 'You booked nobody through Setnayan for this one.'
              : /* 🗓 NOT "leave each of them a review" (post-wedding walk, 19 Dec 2026): the day after, no review is
                   open — it opens when the supplier marks the job done and the couple confirms (`reviewState`). The
                   old words sent the couple to a list with nothing to press. */
                'Everyone who worked your day. A review opens once each one marks the job done.'}
          </span>
        </Card>

        {storeShell ? null : (
          /* More left the bar (owner 22 Oct 2026, "Yes remove more"): the services are listed on this page,
             under the summary (`YourServices`, id="your-services") — the card scrolls there. */
          <Card href={`${base}#your-services`} Icon={Sparkles} title="Your services" cta="See your services">
            <Figure value={summary.services} unit="service" />
            <span className="mt-0.5 block text-[13px] text-ink/75">
              What you had switched on for this one.
            </span>
          </Card>
        )}

        <Card href={`${base}/galleries`} Icon={Images} title="Memories" cta="Open the photos" tour="post-photos">
          <Figure value={summary.photos} unit="photo" />
          <span className="mt-0.5 block text-[13px] text-ink/75">
            {summary.photos === 0
              ? 'No photos came in.'
              : 'Everything your cameras and your guests shot.'}
          </span>
        </Card>

      </ul>
    </section>
  );
}
