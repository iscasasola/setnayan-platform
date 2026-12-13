import { eventRowOnce } from '@/lib/event-row-once';
import { getCurrentUser } from '@/lib/auth';
import { papicCrewPosterHref, papicCardHref } from '@/lib/papic-home-href';
import Link from 'next/link';
import { logQueryError } from '@/lib/supabase/error-detect';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { ArrowLeft, Camera, ChevronRight, CircleAlert, Printer } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { renderUrlQrSvg } from '@/lib/qr';
import { sharedJoinLinkState, sharedJoinUrl } from '@/lib/shared-join-link';
import { resolveEventOwnerSlug } from '@/lib/public-event-url';
import { createAdminClient } from '@/lib/supabase/admin';
import { QrCard } from '@/app/_components/qr-card';
import { routes } from '@/lib/routes';
import { PageMasthead } from '@/app/_components/page-masthead';

// Papic · One code for everyone (couple-side).
//
// ⛔ THE PER-SEAT CARDS ARE GONE (owner 2026-10-23, of "Free camera 1 / 2 / 3 / Free camera / Free camera
// 51" — each with its own link, QR and Reset link: "why do i have these?"). They were a camera per seat,
// and the 2026-09-16 ruling retired that model: *"we do not have papic seat. we only have papic with credits
// and shared amongst everybody."* ("Free camera 51" was not even a crew camera — it was seat 150, the
// couple's OWN uploads camera, mislabelled by the `>= 100` branch.)
//
// What stays is the one thing a couple hands out: the event's shared join code. Anyone who scans it lands
// on the Event Hub with a camera that shoots from the shared credits. Each guest's own invite QR is their
// camera too. The seats themselves are untouched in the database — a seat is the camera CLAIM a phone
// holds, never an allowance — and `papic_event_point_grants.seat_id` (the free camera grant the owner said
// "should stay" on 2026-09-22) is server machinery nobody hands out, so nothing here shows it.
//
// Gated: signed-in couple on the event. Force-dynamic — per-request auth + the live join link.

export const metadata = { title: 'One code for everyone' };
export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ eventId: string }>;
  /** `seat_set` / `seat_error` were the per-seat cards' confirmations — accepted and ignored now. */
  searchParams: Promise<{ seat_set?: string; seat_error?: string }>;
};

export default async function PapicCrewPage({ params }: Props) {
  const { eventId } = await params;

  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const { data: membership, error: membershipError } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .maybeSingle();
  // ⚠ the viewer's membership. Absence DENIES rather than renders.
  if (membershipError) {
    logQueryError('PapicCrewPage.membership', membershipError, { eventId }, 'graceful_degrade');
  }
  if (!membership || membership.member_type !== 'couple') {
    redirect(`/dashboard/${eventId}`);
  }

  const backLink = papicCardHref(eventId);

  const { data: eventRow, error: eventRowError } = await eventRowOnce(supabase, eventId, 'slug, landing_page_visibility, scheduled_launch_at, std_launched_at', () =>
      supabase
    .from('events')
    .select('slug, landing_page_visibility, scheduled_launch_at, std_launched_at')
    .eq('event_id', eventId)
    .maybeSingle());
  // ⚠ the event record. Degrades rather than claiming.
  if (eventRowError) {
    logQueryError('PapicCrewPage.eventRow', eventRowError, { eventId }, 'graceful_degrade');
  }
  const eventSlug = (eventRow as { slug?: string | null } | null)?.slug ?? null;

  // ⚠ CAN THE POSTER QR ACTUALLY BE SCANNED? Until 2026-08-10 this page printed
  // it from the slug alone, so a PRIVATE event handed the host a QR that opens
  // to "Link not found" — the invite door refuses private events by design
  // (2026-08-06) and nothing here knew. See lib/shared-join-link.ts.
  const { data: joinTokenRow, error: joinTokenRowError } = await supabase
    .from('event_join_tokens')
    .select('token, revoked_at, expires_at')
    .eq('event_id', eventId)
    .maybeSingle();
  // ⚠ the join link for the crew. Refused, the page offers no way in and looks as
  // ⚠ though sharing was never set up.
  if (joinTokenRowError) {
    logQueryError('PapicCrewPage.joinTokenRow', joinTokenRowError, { eventId }, 'graceful_degrade');
  }
  const joinTokenValid =
    !!joinTokenRow?.token &&
    !joinTokenRow.revoked_at &&
    (!joinTokenRow.expires_at || new Date(joinTokenRow.expires_at) > new Date());
  const posterLink = sharedJoinLinkState({
    event: (eventRow ?? {}) as Parameters<typeof sharedJoinLinkState>[0]['event'],
    tokenValid: joinTokenValid,
  });

  const h = await headers();
  const host = h.get('host') ?? 'www.setnayan.com';
  const proto = h.get('x-forwarded-proto') ?? 'https';
  const appUrl = `${proto}://${host}`;

  // ── THE POSTER QR — the EVENT SITE's own join link ─────────────────────────
  //
  // ⚠ REWRITTEN 2026-08-02. The first version of this minted a bespoke
  // `papic_pool_token` and pointed at a standalone /papic/pool/[token] camera.
  // That was a SECOND DOOR built beside one that already existed: `/{slug}/invite`
  // is the shared join link the couple already hands out, already rotatable and
  // revocable, already feeding the guest list's self-join reconcile queue. Both
  // the bespoke route and its column are gone (zero were ever minted).
  //
  // Pointing the poster at the event site is also the BETTER experience, not
  // just the cheaper one. A scanner lands on the guest site and gets all three
  // things: a camera, their own QR so others can tag them, and a gallery of
  // photos of them. The standalone camera gave only the first — so a poster
  // scanner could shoot but could never receive.
  //
  // Requires a slug (the site's address). No slug ⇒ no poster, rather than a QR
  // pointing nowhere.
  // 🔗 The ONE builder (`sharedJoinUrl`, Phase 8 · Host 1): the same address Invite your guests hands out, nested under
  // the host's username where the address move applies — this page used to build its own and drop the username.
  const ownerSlug = eventSlug ? await resolveEventOwnerSlug(createAdminClient(), eventId).catch(() => null) : null;
  const posterUrl = posterLink.usable && eventSlug ? sharedJoinUrl(appUrl, eventSlug, ownerSlug) : null;
  const poolJoinUrl = posterUrl;
  const poolQrSvg = poolJoinUrl ? await renderUrlQrSvg(poolJoinUrl, 200) : null;

  return (
    <section className="space-y-8 pb-12">
      <Link
        href={backLink}
        className="inline-flex items-center gap-1.5 rounded-md bg-ink/5 px-3 py-1.5 text-xs font-medium text-ink/70 hover:bg-ink/10 hover:text-ink"
      >
        <ArrowLeft aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
        Back to Papic
      </Link>

      <PageMasthead
        titleNode={
          <>
            <Camera aria-hidden strokeWidth={1.75} />
            One code for everyone
          </>
        }
      />

      {poolJoinUrl && poolQrSvg ? (
        /* 📇 THE ONE QR CARD (Phase 8 · Host 1, owner question 45): Share · Copy link · Download, and the code opens big
           for a scanner — the plate the supplier card already had. Then the poster, and the reset's honest home. */
        <div className="sn-frame space-y-4" data-papic-crew-card="">
          <QrCard
            svg={poolQrSvg}
            url={poolJoinUrl}
            title="Print it, or show it at the door"
            line="Anyone who scans it gets a camera and shoots from your shared credits. No app, no sign-up."
            filename="setnayan-one-code.svg"
            data="papic-one-code"
          />
          <div className="divide-y divide-ink/10 border-t border-ink/10">
            <Link href={papicCrewPosterHref(eventId)} target="_blank" rel="noopener" className="flex min-h-14 items-center justify-between gap-3 py-2" data-papic-crew-poster="">
              <span className="flex items-center gap-3">
                <Printer aria-hidden className="h-5 w-5 text-ink/60" strokeWidth={1.75} />
                <span className="text-sn-lg font-semibold text-ink">Print the poster</span>
              </span>
              <ChevronRight aria-hidden className="h-5 w-5 text-ink/50" strokeWidth={2} />
            </Link>
            {/* 🔁 RESET THIS CODE (owner question 49): it IS the invite link, so its reset lives on Invite your guests — and
                resetting it there stops this poster too. The row says so, and opens it. */}
            <Link href={routes.dashboard.guests.invite(eventId)} className="flex min-h-14 items-center justify-between gap-3 py-2" data-papic-crew-reset="">
              <span className="min-w-0">
                <span className="block text-sn-lg font-semibold text-ink">Reset this code</span>
                <span className="block text-sn-sm text-ink/70">It is your invite link. Reset it in Invite your guests; a printed poster stops working.</span>
              </span>
              <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-ink/50" strokeWidth={2} />
            </Link>
          </div>
        </div>
      ) : (
        /* ⚠ SAY WHY, DO NOT JUST VANISH. A private event's invite door refuses scanners by design, so a QR
           printed anyway opens to "Link not found"; the refusal is deliberate, only silence would be the
           defect. Every state that is not usable carries its notice (`lib/shared-join-link.ts`). */
        <div className="rounded-2xl border-2 border-dashed border-ink/20 bg-ink/[0.02] p-5 sm:p-6">
          <div className="flex flex-wrap items-start gap-4">
            <CircleAlert aria-hidden className="mt-0.5 h-6 w-6 shrink-0 text-terracotta" strokeWidth={1.75} />
            <div className="min-w-0 flex-1 space-y-2">
              <h2 className="text-lg font-semibold tracking-tight text-ink">Not working yet</h2>
              <p className="max-w-prose text-sm text-ink/70">
                {posterLink.notice ?? 'We couldn’t check your shared code just now. Reload the page to try again.'}
              </p>
              {posterLink.state === 'private' ? (
                <Link
                  href={`/dashboard/${eventId}/launch`}
                  className="ab ab-brand ab-main mt-1"
                >
                  Open your Event Hub settings
                </Link>
              ) : null}
              <p className="pt-1 text-xs text-ink/70">
                Your guests&rsquo; own invite QRs still work — this only affects the one shared code.
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
