import { PartClosed } from '@/app/dashboard/[eventId]/_components/part-closed';
import { partIsClosed } from '@/lib/part-closed.server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Check, Globe, Lock, EyeOff, Heart, CalendarClock, Rocket, Radio, Users } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCurrentUser } from '@/lib/auth';
import { SubmitButton } from '@/app/_components/submit-button';
import { Badge } from '@/app/_components/badge';
import {
  updateLandingPageVisibility,
  setShowcaseConsent,
  setLiveMediaAudience,
} from './actions';
import { eventNoun } from '@/lib/event-noun';
import { resolveSiteReachability } from '@/lib/launch-save-the-date';
import type { EventVisibility } from '@/lib/event-visibility';
import { PageMasthead } from '@/app/_components/page-masthead';
import { SafeForm } from '@/app/dashboard/[eventId]/_components/safe-form';

export const metadata = { title: 'Who can view your event page' };

/**
 * /dashboard/[eventId]/website/privacy — landing-page visibility editor.
 *
 * Per CLAUDE.md 2026-05-22 owner directive: hosts need a way to make
 * their wedding landing page private (or restrict who can view it).
 *
 * Three-state picker (Public / Unlisted / Private) — see the migration
 * at `supabase/migrations/20260605050000_events_landing_page_visibility.sql`
 * for the enum + comment. Default is 'public' on every event (V1
 * backwards-compat with the pre-toggle behavior).
 *
 * The actual gate enforcement lives in `apps/web/app/[slug]/page.tsx`:
 * 'public' and 'unlisted' render identically today on the landing page
 * itself; 'private' renders a polite locked screen unless the visitor is
 * authenticated AND tied to the event via event_members, event_moderators,
 * or guests.linked_user_id.
 *
 * Per CLAUDE.md 2026-05-19 row 426 the broader Phase 4 editorial RA 10173
 * guardrails (T+27d reminder email · pseudonymization · private-always
 * field allowlist · right-to-redact · onboarding-time consent checkbox)
 * live in V1.1 iteration 0046 — this PR is the V1 minimum-viable lever.
 */
export default async function PrivacyEditorPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ saved?: string; showcase?: string }>;
}) {
  const { eventId } = await params;
  if (await partIsClosed(eventId, 'invitations')) return <PartClosed part="invitations" />;
  const search = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const supabase = await createClient();

  const { data: event, error: eventReadError } = await supabase
    .from('events')
    .select(
      'event_id, event_type, display_name, slug, landing_page_visibility, scheduled_launch_at, std_launched_at, live_media_public, same_date_count_opt_out',
    )
    .eq('event_id', eventId)
    .maybeSingle();

  // E-16 (final check): a refused read used to bounce the couple to Home as if the page did not exist. It is a
  // failure: the error page says so and offers Try again.
  if (eventReadError) throw new Error("Couldn't read this event just now.");
  if (!event) redirect(`/dashboard/${eventId}`);

  const currentVisibility = (event.landing_page_visibility ?? 'public') as
    | 'public'
    | 'unlisted'
    | 'invited_accounts'
    | 'private';
  const saved = search.saved === '1';
  /* A refusal from `setShowcaseConsent`. Rendered below — a guard that refuses
     in silence is indistinguishable from one that passed. */
  const showcaseRefusal =
    search.showcase === 'blocked'
      ? 'This kind of day can’t be featured in Stories.'
      : search.showcase === 'error'
        ? 'We couldn’t read this event just now. Please try again.'
        : null;

  /**
   * What stands between saying yes and actually appearing in Stories.
   * `null` when nothing does. The gallery requires BOTH a public page and an
   * address (`loadPublishedShowcases`: `landing_page_visibility = 'public'`
   * plus a non-null slug) on top of this page's consent flag.
   */
  const showcaseBlocker: string | null =
    currentVisibility !== 'public'
      ? currentVisibility === 'unlisted'
        ? 'your page is Unlisted'
        : currentVisibility === 'invited_accounts'
          ? 'your page is for guests with a Setnayan account only'
          : 'your page is Private'
      : !event.slug
        ? 'your page has no address yet'
        : null;

  // Launch status (read-only mirror — the controls live in the Save-the-Date
  // studio, owner 2026-06-28). Live when public/launched; otherwise scheduled or
  // private. Formatted in Manila time to match the studio scheduler.
  // 🔴 THIS USED TO SAY `Boolean(std_launched_at) || visibility === 'public'`,
  // which made "launched" and "private" both true at once. A couple who
  // launched their Save-the-Date and later set the picker below to Private saw
  // "Your page is live — anyone with your link can view your page" sitting
  // directly above a radio button reading Private. The banner and the control
  // contradicted each other on one screen, and the banner was the wrong one:
  // guests opening the link were getting the locked screen.
  //
  // The question a couple is asking is "can my guests open this?", so it is now
  // answered by the predicate the guest page itself renders from.
  const reach = resolveSiteReachability(event);
  const liveMediaOpen = Boolean(event.live_media_public);
  // ⚖ DPO ruling 2026-10-23: a couple may leave the same-date count.
  const countedForOthers = event.same_date_count_opt_out !== true;
  const launched = reach.reachable;
  const scheduledAt =
    typeof event.scheduled_launch_at === 'string' ? event.scheduled_launch_at : null;
  const scheduledLabel = scheduledAt
    ? new Intl.DateTimeFormat('en-PH', {
        timeZone: 'Asia/Manila',
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(scheduledAt))
    : null;

  // Stories showcase consent (user-level). Read via the admin client so
  // the toggle reflects the true state regardless of users-table RLS; defaults
  // to off on any error.
  let showcaseOptedIn = false;
  // E-16 (final check): a refused or thrown read used to draw "Off — your wedding stays private" with an offer to
  // switch on a consent that was never read. Now it says it could not read, and offers no switch.
  let showcaseReadFailed = false;
  try {
    const admin = createAdminClient();
    const { data: me, error: meError } = await admin
      .from('users')
      .select('public_summary_consent_at')
      .eq('user_id', user.id)
      .maybeSingle();
    if (meError) {
      logQueryError(
        'WebsitePrivacyPage.membership',
        meError,
        { event_id: eventId },
        'graceful_degrade',
      );
    }
    if (meError) showcaseReadFailed = true;
    showcaseOptedIn = Boolean(me?.public_summary_consent_at);
  } catch {
    showcaseOptedIn = false;
    showcaseReadFailed = true;
  }

  return (
    <section className="space-y-8">
      {/* Header strip — back link + title */}
      <PageMasthead
        titleNode={<>Set who can see your {eventNoun(event.event_type)} page</>}
      />

      {/* Saved confirmation — polite + non-dismissible (gone on next nav) */}
      {showcaseRefusal ? (
        <div
          role="status"
          className="flex items-start gap-3 text-sm font-semibold text-warn-800"
        >
          <Lock aria-hidden className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
          <p>{showcaseRefusal}</p>
        </div>
      ) : null}

      {saved ? (
        <div
          role="status"
          className="flex items-start gap-3 text-sm font-semibold text-success-800"
        >
          <Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
          <p>Saved. Your {eventNoun(event.event_type)} page now follows this setting.</p>
        </div>
      ) : null}

      {/* Launch status — read-only mirror of the Save-the-Date studio control
          (owner 2026-06-28). Tells the host whether their page is live, scheduled,
          or private, and links to where they actually launch / schedule it. */}
      {/* 📐 DESIGN TEMPLATE (14 Nov 2026, rules 1 · 2 · 3 · 5 · 13 · 14): the launch state is the one warm surface at the
          top; every section below is grey capitals over plain content divided by hairlines (no tiles, no serif
          headings); each status is the shared soft Badge; one main button (Save changes), every other press the
          shared outlined pill. The consent and disclosure paragraphs stay ON the page on purpose (RA 10173: what a
          person agrees to is read before they agree, never hidden behind an ⓘ). */}
      <div className="flex flex-col gap-3 rounded-card bg-[var(--m-paper-2)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          {launched ? (
            <Globe aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-success-700" strokeWidth={1.75} />
          ) : reach.launchedButHidden ? (
            // Same precedence as the copy below — a page that is launched AND
            // scheduled AND private must not show a calendar next to the words
            // "Launched — but hidden".
            <Lock aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-ink/75" strokeWidth={1.75} />
          ) : scheduledLabel ? (
            <CalendarClock aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-mulberry" strokeWidth={1.75} />
          ) : (
            <Lock aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-ink/75" strokeWidth={1.75} />
          )}
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-ink">
              {launched
                ? 'Your page is live'
                : reach.launchedButHidden
                  ? 'Launched — but hidden'
                  : scheduledLabel
                    ? 'Launch scheduled'
                    : 'Your page is private'}
            </p>
            <p className="text-sm text-ink/75">
              {launched
                ? 'Your Save-the-Date is launched — anyone with your link can view your page.'
                : reach.launchedButHidden
                  ? 'You launched your Save-the-Date, but the setting below is on Private — guests who open your link see a locked screen. Choose Public or Unlisted to let them in.'
                  : scheduledLabel
                    ? `Goes live ${scheduledLabel} (Manila time). Until then, only you and invited guests can see it.`
                    : 'Launch your Save-the-Date to make your page public — now, or at a time you choose.'}
            </p>
          </div>
        </div>
        <Link
          href={`/dashboard/${eventId}/website/editor`}
          className="ab ab-brand shrink-0 self-start sm:self-center"
        >
          <Rocket aria-hidden className="h-4 w-4" strokeWidth={1.75} />
          {launched
            ? 'Manage launch'
            : reach.launchedButHidden
              ? 'Manage launch'
              : scheduledLabel
                ? 'Change schedule'
                : 'Launch or schedule'}
        </Link>
      </div>

      {/* The picker — three radio cards in a single form */}
      <SafeForm action={updateLandingPageVisibility} className="space-y-4">
        <input type="hidden" name="event_id" value={eventId} />

        <fieldset className="divide-y divide-ink/10">
          <legend className="sr-only">Landing-page visibility</legend>

          <VisibilityCard
            value="public"
            currentValue={currentVisibility}
            icon={<Globe aria-hidden className="h-5 w-5 text-terracotta" strokeWidth={1.75} />}
            title="Public"
            blurb={`Anyone can open your ${eventNoun(event.event_type)}'s page and read it, and it may be shown on Setnayan's public pages. Getting inside is different: your Event Hub and a camera for the day open only with a guest's own key \u2014 the personal link or QR you send them. Choosing Public here turns on \u201cAccept\u201d under \u201cHow guests get in\u201d in your RSVP settings (launching a Save-the-Date does not), so someone without a key can ask to join; they wait in Requests until you Accept, Decline or Link them. You can turn requests off there at any time. Search engines may index the page after your ${eventNoun(event.event_type)} day.`}
          />

          <VisibilityCard
            value="unlisted"
            currentValue={currentVisibility}
            icon={<EyeOff aria-hidden className="h-5 w-5 text-terracotta" strokeWidth={1.75} />}
            title="Unlisted"
            blurb="Anyone you share the link with can open your page and read it. It won't be indexed by search engines or shown on Setnayan's public pages. The link shows the page only — your Event Hub and a camera still need a guest's own key. With “Accept” chosen under “How guests get in” in your RSVP settings, someone without a key can ask to join, and they wait in Requests until you Accept, Decline or Link them."
          />

          {/* Owner 2026-08-15 — the fourth audience, between "link only" and
              "private": narrower than a link, wider than yourself.
              🔑 THE BLURB STATES THE HONEST CONSEQUENCE. Recognising a guest
              needs their email written on the list AND that person signed up,
              so on a list of names this admits nobody and reads exactly like
              Private. Saying so here is what stops it being reported as broken;
              a setting that silently shows the page to no one looks like a
              fault, not a choice. */}
          <VisibilityCard
            value="invited_accounts"
            currentValue={currentVisibility}
            icon={<Users aria-hidden className="h-5 w-5 text-terracotta" strokeWidth={1.75} />}
            title="Only guests with a Setnayan account"
            blurb="People on your guest list who are signed in to Setnayan can view it. Anyone else — including someone you send the link to — sees the locked screen. Guests are recognised by the email on their guest-list entry, so a guest with no email saved, or who hasn't signed up, won't be let in yet. This locks the page, not the join link — with “Accept” chosen under “How guests get in” in your RSVP settings, someone you share the link with can still ask to join, and they wait in Requests until you Accept, Decline or Link them. Nobody gets inside on the link alone. Your guests' own QR codes carry each guest's name, seat and your limits for them. Choose Private when you want the join link closed."
          />

          <VisibilityCard
            value="private"
            currentValue={currentVisibility}
            icon={<Lock aria-hidden className="h-5 w-5 text-terracotta" strokeWidth={1.75} />}
            title="Private"
            blurb="Only your guests (in your guest list) and your event moderators can view. Anyone else opening the URL sees a polite locked screen. This is also the only setting that closes your join link, so nobody new can ask to join."
          />
        </fieldset>

        <div className="flex flex-wrap gap-3 pt-2">
          <SubmitButton className="ab ab-brand ab-main" pendingLabel="Saving…">
            Save changes
          </SubmitButton>
          <Link
            href={`/dashboard/${eventId}/launch`}
            className="ab ab-neutral"
          >
            Back
          </Link>
        </div>
      </SafeForm>

      {/* Footnote — light context so the host knows what changes immediately */}
      <footer className="border-t border-ink/10 pt-3 text-sm text-ink/75">
        Changes apply right away. Anyone with your URL who already opened the page
        may see the previous view for up to a minute while their browser refreshes.
      </footer>

      {/* ── Live media audience ───────────────────────────────────────────
          🔴 THE COLUMN BEHIND THIS HAD NO CONTROL. `live_media_public` shipped
          as "the couple's opt-in for anonymous live media" and nothing anywhere
          wrote it — all five events in production sit at the default, FALSE.
          The guest site reads `guest OR live_media_public`, so a visitor with no
          invitation never saw the broadcast or the live photo wall on ANY event.
          That visitor is the relative overseas who opened the link someone
          forwarded — the person a wedding livestream is for. */}
      <div className="space-y-3 border-t border-ink/10 pt-5">
        <div className="space-y-2">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-ink/70">
            <Radio aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
            Watching from far away
          </p>
          <h2 className="text-lg font-bold tracking-tight text-ink">
            Who can watch on the day
          </h2>
          <p className="max-w-prose text-sm text-ink/75">
            Your invited guests can always watch your livestream and see Memory
            lane. This decides whether someone <em>without</em> an invitation can
            too &mdash; a relative abroad who was sent your link, or a friend
            watching from home. Turn it on when you&rsquo;re ready to go live, and
            off again afterwards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Badge tone={liveMediaOpen ? 'ok' : 'quiet'}>
            {liveMediaOpen
              ? 'Open — anyone with your link can watch'
              : 'Closed — only your invited guests can watch'}
          </Badge>
          <SafeForm action={setLiveMediaAudience}>
            <input type="hidden" name="event_id" value={eventId} />
            <input type="hidden" name="open" value={liveMediaOpen ? '0' : '1'} />
            <SubmitButton className="ab ab-neutral" pendingLabel="Saving…">
              {liveMediaOpen ? 'Close it to guests only' : 'Let anyone with the link watch'}
            </SubmitButton>
          </SafeForm>
        </div>

        <p className="text-[13px] text-ink/75">
          This only affects the livestream and Memory lane. It doesn&rsquo;t
          change who can open your page, and it never shares anything before the
          day itself.
        </p>
      </div>

      {/* Same-date count — DPO ruling 2026-10-23: a couple may leave it.
          Same control as "Who can watch on the day": a pill that says the
          current answer, and one button that flips it. */}
      <div className="space-y-3 border-t border-ink/10 pt-5">
        <div className="space-y-2">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-ink/70">
            <Users aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
            Same-date count
          </p>
          <h2 className="text-lg font-bold tracking-tight text-ink">
            Count us for other couples
          </h2>
          <p className="max-w-prose text-sm text-ink/75">
            When another couple looks at a supplier for the same date, they can
            see how many couples asked that supplier about it &mdash; only a
            number, only when it is three or more, never who. Turn this off and
            your questions are left out of that number.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Badge tone={countedForOthers ? 'quiet' : 'ok'}>
            {countedForOthers ? 'On — you are counted, never named' : 'Off — you are left out of the count'}
          </Badge>
          {/* Rides setLiveMediaAudience with setting=same_date_count — one
              route for both switches (server-action budget). */}
          <SafeForm action={setLiveMediaAudience}>
            <input type="hidden" name="setting" value="same_date_count" />
            <input type="hidden" name="event_id" value={eventId} />
            <input type="hidden" name="opt_out" value={countedForOthers ? '1' : '0'} />
            <SubmitButton className="ab ab-neutral" pendingLabel="Saving…">
              {countedForOthers ? 'Leave us out of the count' : 'Count us again'}
            </SubmitButton>
          </SafeForm>
        </div>

        <p className="text-[13px] text-ink/75">
          This doesn&rsquo;t change what you see, and suppliers never see this
          number.
        </p>
      </div>

      {/* Stories showcase consent — RA 10173 opt-in / one-click opt-out (0046) */}
      <div className="space-y-3 border-t border-ink/10 pt-5">
        <div className="space-y-2">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-ink/70">
            <Heart aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
            Stories
          </p>
          <h2 className="text-lg font-bold tracking-tight text-ink">
            Feature your {eventNoun(event.event_type)} on Setnayan
          </h2>
          <p className="max-w-prose text-sm text-ink/75">
            With your okay, Setnayan can feature your {eventNoun(event.event_type)} on{' '}
            {/* 🗞✂ 2026-11-16 — the public Stories hub is retired (it forwards to Discover); shared stories show on
                Discover's "New uploads" shelf, so that is where this points. */}
            <Link href="/" className="sn-hit text-terracotta hover:underline">
              Discover
            </Link>{' '}
            — your story, your photos, and the team behind your day — starting
            30&nbsp;days after your {eventNoun(event.event_type)}. It&rsquo;s completely optional, and you can
            turn it off anytime.
          </p>
        </div>

        {/*
          🔴 "ON — ELIGIBLE TO BE FEATURED" WAS A CLAIM THIS PAGE COULD NOT
          KEEP, AND IT CONTRADICTED A CHOICE MADE HIGHER UP THE SAME SCREEN.
          Saying yes here records the person's CONSENT; the gallery also
          requires the page itself to be Public and to have an address. Somebody
          who set Private above and switched this on got a green tick and
          waited — which is exactly how a real published story sat invisible
          while its owner asked why it never appeared.
          🔑 CONSENT IS NOT ELIGIBILITY. The badge now says which of the two is
          missing, in the words of the control that fixes it.
        */}
        {showcaseReadFailed ? (
          <p role="status" className="text-sm text-ink/75">
            Couldn&rsquo;t read whether featuring is on. Refresh the page in a moment.
          </p>
        ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone={showcaseOptedIn ? (showcaseBlocker ? 'wait' : 'ok') : 'quiet'}>
            {showcaseOptedIn
              ? showcaseBlocker
                ? `On — but ${showcaseBlocker}, so it won’t appear`
                : 'On — eligible to be featured'
              : `Off — your ${eventNoun(event.event_type)} stays private`}
          </Badge>
          <SafeForm action={setShowcaseConsent}>
            <input type="hidden" name="event_id" value={eventId} />
            <input type="hidden" name="opt_in" value={showcaseOptedIn ? '0' : '1'} />
            <SubmitButton className="ab ab-neutral" pendingLabel="Saving…">
              {showcaseOptedIn ? 'Turn off featuring' : `Feature our ${eventNoun(event.event_type)}`}
            </SubmitButton>
          </SafeForm>
        </div>
        )}

        <p className="text-[13px] text-ink/75">
          Your {eventNoun(event.event_type)} only ever appears after the day itself (a 30-day grace
          window), and only while this is turned on. Details follow Setnayan&rsquo;s
          privacy rules (RA&nbsp;10173).
        </p>
      </div>
    </section>
  );
}

/**
 * Single radio card — visually selected when value === currentValue. Hidden
 * native radio for keyboard / a11y; the label is the click target.
 */
function VisibilityCard({
  value,
  currentValue,
  icon,
  title,
  blurb,
}: {
  value: EventVisibility;
  currentValue: EventVisibility;
  icon: React.ReactNode;
  title: string;
  blurb: string;
}) {
  const selected = value === currentValue;
  return (
    <label
      /* E-15 (final check): the mark follows the radio the person TAPPED (`:checked`), not the saved value, so a
         new pick shows before Save. "Current" below still names the saved one. */
      className="group flex min-h-14 cursor-pointer items-start gap-4 border-l-2 border-transparent py-4 pl-3 transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-terracotta has-[:checked]:border-mulberry"
    >
      <input
        type="radio"
        name="visibility"
        value={value}
        defaultChecked={selected}
        className="sr-only"
      />
      <span className="mt-0.5 shrink-0">{icon}</span>
      <span className="min-w-0 flex-1 space-y-1.5">
        <span className="flex items-center gap-2">
          <span className="text-base font-semibold text-ink">{title}</span>
          {selected ? (
            <Badge tone="ok">
              <Check aria-hidden className="mr-1 h-3 w-3" strokeWidth={2} />
              Current
            </Badge>
          ) : null}
        </span>
        <span className="block text-sm text-ink/75">{blurb}</span>
      </span>
    </label>
  );
}
