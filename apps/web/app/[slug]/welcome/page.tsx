import { getCurrentUser } from '@/lib/auth';
import { SITE_URL } from '@/lib/feature-pages/seo';
import { cookies, headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { guestRead } from '@/lib/guest-read';
import { composeFormalName } from '@/lib/formal-name';
import { createClient } from '@/lib/supabase/server';
import { readGuestSession } from '@/lib/guest-session';
import { eventDateWords } from '@/lib/event-date-words';
import { resolveRsvpAsk } from '@/lib/rsvp-ask';
import { EVENT_CLOCK_COLUMNS, theDayIsOverAt } from '@/lib/event-clock';
import { theDayFor } from '@/lib/event-clock.server';
import { guestListIsClosed } from '@/lib/guest-list-closed';
import { guestAccountState } from '@/lib/guest-one-path';
import { readSeatHolder } from '@/lib/guest-one-path.server';
import { RSVP_TERMS_COOKIE, rsvpTermsCarried } from '@/lib/terms-agreement';
import {
  PLUS_ONE_TYPED_COOKIE,
  plusOneFilled,
  plusOneGate,
  plusOneMissing,
  readTypedName,
  type PlusOneRow,
} from '@/lib/plus-one-welcome';
import { buildInvitationUrl, renderInvitationQrSvg } from '@/lib/qr';
import { QR_LOOK_COLUMNS, resolveEventQrLook, type QrLookRow } from '@/lib/qr-look.server';
import { resolveEventOwnerSlug } from '@/lib/public-event-url';
import { ENTOURAGE_COLUMNS } from '@/lib/entourage';
import { DoorShell, DoorNotice } from '@/app/_components/door/door-shell';
import { doorMarkFor, type InviteLookEvent } from '../invite/_lib/load-invite-look';
import { hubDoorSkin } from '../invite/_components/hub-door-skin';
import { abandonPlusOneInvite, confirmPlusOneName } from './actions';
import type { WebFormAction } from '@/lib/native-account-save';
import { eventWordsFor } from '../_lib/event-words';
import { PlusOneDoor } from './_components/plus-one-door';
import { displayPersonName } from '@/lib/person-name-case';
import { accountStandingOnEvent } from '@/lib/link-guest-account';
import { seatDisplayName } from '@/lib/seat-binding';
import { wholeSlug } from '@/lib/whole-slug';

export const metadata = { title: 'Welcome' };
export const dynamic = 'force-dynamic';

const ERROR_COPY: Record<string, string> = {
  missing: 'Please enter both your first and last name.',
  too_long: 'Names can be at most 80 characters.',
  terms: 'Please tick the Terms to save this to your account.',
  save_failed: 'Your details did not save — please try again.',
};

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ error?: string; pass?: string; keep?: string }>;
};

/**
 * 👋 THE PLUS-ONE'S OWN DOOR — prototype `rsvp_plus_ones_2026-09-29.html`,
 * frame F. Owner, verbatim, 2026-09-29: *"plus guests are only minimum
 * questions. they don't need to recommend songs and notes to the couple. They
 * also get their own QR Code. they can also link it to their account."*
 *
 * Reached from THEIR OWN link (`redeem` — once per browser), and by the Event
 * Hub's key gate when a required one of their four is missing
 * (`plusOneGate`). What it shows, in order:
 *
 *   · their name (formal, never "Welcome, Ben") — and "Maria Santos is bringing you as their guest";
 *   · YOUR DETAILS — what the bringer already filled, shown and marked
 *     "from Maria", never asked again (a quiet "Something wrong? Change it"
 *     opens those same boxes in place);
 *   · ONE MORE THING — only what is MISSING of the four (first name, last
 *     name, meal, dietary — meal and dietary only when the couple asks them).
 *     No attendance, no mobile, no song, no note, no selfie;
 *   · the Terms, then ONE "Save to my account" — the shipped `SaveToAccount`,
 *     its method chosen by the device, the answers saving with it;
 *   · "Not now — just show my pass": their own QR, on this same door.
 *
 * Their attendance is never asked or written here — it follows their own
 * reply if they give one (the RSVP tab).
 */
export default async function WelcomePage({ params, searchParams }: Props) {
  const { slug } = await params;
  const search = await searchParams;

  const session = await readGuestSession();
  if (!session) redirect(`/${slug}`);

  const admin = createAdminClient();
  // 🔌 A failed read throws (the guest boundary) — never "This link can't be
  // found." for an event that is there (lib/guest-read.ts).
  const event = await guestRead('welcome (event)', () =>
    admin
      .from('events')
      .select(
        // + the clock's own columns: after the day this door asks no meal and promises no door (round 3, 20 Dec 2026).
        `event_id, display_name, slug, event_type, event_date_precision, rsvp_ask_config, guest_count_locked_at, guest_list_edit_deadline, ${EVENT_CLOCK_COLUMNS}, ${QR_LOOK_COLUMNS}`,
      )
      .ilike('slug', wholeSlug(slug))
      .maybeSingle(),
  );
  if (!event) notFound();

  if (event.event_id !== session.event_id) redirect(`/${slug}`);
  const home = (event.slug as string | null) ?? slug;

  // A plus-one giving their name was told it would appear in "the couple's"
  // guest list, whatever kind of event they had been invited to.
  const words = await eventWordsFor(event.event_type as string);

  // 🔌 A plus-one whose row could not be READ is not "no such guest": that
  // answer sends them back to the event's page, which sends an unnamed
  // plus-one straight back here. A failed read throws (the guest boundary).
  const guest = await guestRead('welcome (guest)', () =>
    admin
      .from('guests')
      // The shared guest-name columns (the five parts among them), not a hand-picked few.
      .select(
        `${ENTOURAGE_COLUMNS}, email, qr_token, plus_one_of_guest_id, plus_one_name_confirmed_at, meal_preference, dietary_restrictions`,
      )
      .eq('guest_id', session.guest_id)
      .eq('event_id', event.event_id)
      .is('deleted_at', null)
      .maybeSingle(),
  );
  if (!guest) redirect(`/${home}`);

  // Only a plus-one has this door; everyone else has the reply.
  if (!guest.plus_one_of_guest_id) redirect(`/${home}`);

  const { data: primary } = await admin
    .from('guests')
    .select('first_name, last_name, display_name')
    .eq('guest_id', guest.plus_one_of_guest_id)
    .maybeSingle();

  // 🪪 Shown cased (owner 2026-10-21, guest_page_fixes_2_4 fix 3) — "from Maria", never "from maria". Display only.
  const primaryName =
    displayPersonName(
      primary?.display_name?.trim() || [primary?.first_name, primary?.last_name].filter(Boolean).join(' '),
    ) || 'the inviting guest';
  // 🔌 A4-25: an unread inviter stays the whole plain phrase — never its first word ("from the …").
  const primaryFirst = primary
    ? displayPersonName((primary.first_name as string | null)?.trim()) || primaryName.split(/\s+/)[0] || primaryName
    : primaryName;

  /* 🕯 AFTER THE DAY (guest walk round 3, 20 Dec 2026): replies have closed (lead's ruling, 20 Dec), so the meal and
     the dietary note are not asked — a plus-one opening their link a week later was held at this door until they
     chose a meal for a dinner already served. Their NAME is still asked: it is what their photos are tagged with. */
  const dayOver = theDayIsOverAt(theDayFor(event));
  const askedNow = resolveRsvpAsk(event.rsvp_ask_config);
  const ask = dayOver ? { ...askedNow, meal: false, dietary: false } : askedNow;
  const row: PlusOneRow = {
    first_name: (guest.first_name as string | null) ?? null,
    last_name: (guest.last_name as string | null) ?? null,
    name_prefix: (guest.name_prefix as string | null) ?? null,
    middle_name: (guest.middle_name as string | null) ?? null,
    name_suffix: (guest.name_suffix as string | null) ?? null,
    plus_one_name_confirmed_at: (guest.plus_one_name_confirmed_at as string | null) ?? null,
    meal_preference: (guest.meal_preference as string | null) ?? null,
    dietary_restrictions: (guest.dietary_restrictions as string | null) ?? null,
  };
  const missing = plusOneMissing(row, ask);
  const filled = plusOneFilled(row, ask);
  const locked = guestListIsClosed({
    lockedAt: event.guest_count_locked_at as string | null,
  });
  const inside = plusOneGate(row, ask, locked) === 'inside';

  // ── THE ONE ACCOUNT BUTTON — the same decision the Event Hub's card makes.
  const supabase = await createClient();
  const user = await getCurrentUser();
  const account = guestAccountState({
    viewerUserId: user?.id ?? null,
    viewerEmail: user?.email ?? null,
    seatHolderUserId: await readSeatHolder(event.event_id as string, guest.guest_id as string),
    // The plus-one's name as the bringer gave it (first + last) — this door never prints a Shown as.
    seatName: seatDisplayName({
      first_name: guest.first_name as string | null,
      last_name: guest.last_name as string | null,
    }),
    // 🔒 A host looking at a plus-one's door is never offered the seat (lib/seat-binding.ts `'manager'`).
    viewerManagesEvent: user ? (await accountStandingOnEvent(admin, event.event_id as string, user.id)).manages : false,
  });
  const showPass = search.pass === '1';
  // Kept in their account and nothing required missing — nothing to welcome.
  if (account.kind === 'linked' && inside && !showPass) redirect(`/${home}`);

  const termsCarried = rsvpTermsCarried((await cookies()).get(RSVP_TERMS_COOKIE)?.value);
  const userAgent = (await headers()).get('user-agent');

  // ── "JUST SHOW MY PASS" — their own QR, the same renderer and url as every
  // other guest pass, wearing the event's look.
  let passSvg: string | null = null;
  // Their OWN link — "Open in your browser" hands it over inside Messenger,
  // where no provider can sign in and nothing is emailed (owner 2026-09-29).
  const linkParams = guest.qr_token
    ? {
        appUrl: SITE_URL,
        slug: home,
        qrToken: guest.qr_token as string,
        ownerSlug: await resolveEventOwnerSlug(admin, event.event_id as string),
      }
    : null;
  const personalLink = linkParams ? buildInvitationUrl(linkParams) : null;
  if (showPass && linkParams) {
    const params = linkParams;
    passSvg = await renderInvitationQrSvg({
      ...params,
      look: await resolveEventQrLook(admin, event.event_id as string, event as unknown as QrLookRow),
    });
  }

  const errorKey = search.error ?? null;
  // 🔌 A4-27: only a known key draws a message — never the query's own text on the couple's page.
  const errorMessage = errorKey ? (ERROR_COPY[errorKey] ?? null) : null;
  // 🔁 A4-26: after a save that did not go through, the boxes hold what was typed (lib/plus-one-welcome.ts).
  const typedName = errorKey === 'save_failed' ? readTypedName((await cookies()).get(PLUS_ONE_TYPED_COOKIE)?.value) : null;

  // Typed as a plain form action for the door's own forms: it hands back
  // `{ native, next }` ONLY to the phone app's Save form, which reads it at run
  // time (lib/native-account-save.ts) — a web form never asks for it.
  const confirmAction = confirmPlusOneName.bind(null, home) as WebFormAction;
  const abandonAction = abandonPlusOneInvite.bind(null, home);

  // 🎩 No "Welcome, <first name>" (owner, DECISION_LOG 2026-09-30 — no casual
  // greetings). Once their name is in, the heading is their FORMAL name.
  const formalName = missing.name ? null : displayPersonName(composeFormalName(row)) || null;

  return (
    /* 🎨 The plus-one's first page is a page of the reply — it wears the
       event's theme like the RSVP (owner 2026-10-05): the layout already wears
       the look and its ground; the RSVP's skin keeps the frame from painting
       cream over it, and the crest is the couple's mark. */
    <DoorShell
      brand="foot"
      skin={hubDoorSkin(doorMarkFor(event as unknown as InviteLookEvent))}
      eyebrow={dayOver ? null : 'You’re invited'}
      title={formalName ?? `You are the +1 of ${primaryName}`}
      sub={<>{dayOver ? `${primaryName} brought you as their guest.` : `${primaryName} is bringing you as their guest.`}</>}
      /* 📅 No date yet → the name alone, never "Marco & Marga · " with nothing after the dot. */
      meta={[event.display_name, eventDateWords(event.event_date as string | null, event.event_date_precision as string | null)].filter(Boolean).join(' · ')}
    >
      {errorMessage ? <DoorNotice kind="alert">{errorMessage}</DoorNotice> : null}
      <PlusOneDoor
        home={home}
        eventId={event.event_id as string}
        primaryFirst={primaryFirst}
        theOrganizerPossessive={words.theOrganizerPossessive}
        row={row}
        typedName={typedName}
        missing={missing}
        filled={filled}
        inside={inside}
        dayOver={dayOver}
        account={account}
        personalLink={personalLink}
        userAgent={userAgent}
        termsCarried={termsCarried}
        passSvg={passSvg}
        showPass={showPass}
        confirmAction={confirmAction}
        abandonAction={abandonAction}
      />
    </DoorShell>
  );
}
