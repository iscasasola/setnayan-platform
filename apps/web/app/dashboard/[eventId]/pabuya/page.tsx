import Link from 'next/link';
import { ChevronRight, Gift } from 'lucide-react';
import { PageMasthead } from '@/app/_components/page-masthead';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { readEgiftMethods, isPabuyaPublicRouteEnabled } from '@/lib/egift';
import { ReadRefusedNotice } from '@/app/dashboard/[eventId]/_components/read-refused-notice';
import { readEgiftStampLines } from '@/lib/egift-changed.server';
import { egiftMethodsRefusal } from './egift-methods-gate.server';
import { PabuyaManager } from './_components/pabuya-manager';
import { eventWordsForEvent } from '@/app/[slug]/_lib/event-words';
import { PabuyaMessageEditor } from './_components/pabuya-message-editor';
import { pabuyaTemplatesFor } from '@/lib/pabuya-templates-for';
import { getCurrentUser } from '@/lib/auth';
import { eventMemberTypeOnce } from '@/lib/event-membership-once';
import { giftsSentHref } from '@/lib/gift-notice.server';
import { GIFTS_SENT_TITLE } from '@/lib/wish-list-studio';

export const metadata = { title: 'Pabuya · E-Gifts' };

type Props = { params: Promise<{ eventId: string }> };

/**
 * /dashboard/[eventId]/pabuya — the couple manages their own e-gift ("digital
 * money dance") destinations.
 *
 * The couple connects THEIR OWN GCash / Maya / bank / PayPal handles + QR
 * images; guests scan/send DIRECTLY to those accounts. Setnayan only hosts the
 * display — it never holds or touches the money (the trust note makes this
 * explicit on both this surface and the public guest page).
 *
 * Access is already gated to couples / accepted moderators by the event layout
 * (dashboard/[eventId]/layout.tsx → notFound for anyone else); every write here
 * is additionally RLS-scoped (event_egift_methods_host_all).
 */
export default async function PabuyaDashboardPage({ params }: Props) {
  const { eventId } = await params;
  const supabase = await createClient();

  // Event chrome (name + publish state). The layout already resolved the
  // membership gate; this read is RLS-safe for the couple.
  const { data: eventRow, error: eventRowError } = await supabase
    .from('events')
    .select('display_name, slug, landing_page_visibility, pabuya_message')
    .eq('event_id', eventId)
    .maybeSingle();
  if (eventRowError) {
    logQueryError(
      'PabuyaPage.event',
      eventRowError,
      { event_id: eventId },
      'graceful_degrade',
    );
  }
  const event = (eventRow ?? null) as {
    display_name: string | null;
    slug: string | null;
    landing_page_visibility: string | null;
    pabuya_message: string | null;
  } | null;

  /**
   * Did we actually READ the event, or are we about to render around a hole?
   *
   * ── WHY THIS BOOLEAN EXISTS (2026-09-16) ──────────────────────────────────
   * This read is `graceful_degrade`, so a refusal leaves `event` null and the
   * page renders anyway — and the manager then did
   * `const isPrivate = (visibility ?? 'private') === 'private'`, turning "I
   * could not read this" into the sentence "Your event page is private —
   * launch it to make this live for guests." Measured against production on
   * 2026-09-16: the owner's own event is `public`, and it was being told the
   * opposite.
   *
   * 🔑 FAIL-CLOSED IS RIGHT FOR A GATE AND WRONG FOR A SENTENCE. The same
   * `?? 'private'` literal appears on the public guest pages, where defaulting
   * to private on a failed read HIDES the page and is correct. Here the value
   * does not gate anything — it only tells the couple what their setting is,
   * and a guess presented as a reading is a false statement. Three of the four
   * sites in the tree are safe for exactly this reason (two are gates; the
   * website editor redirects before it can render). This one was neither.
   *
   * ⚠ NOT `!!eventRowError` ALONE. A refusal and a zero-row answer both leave
   * us with nothing to say; the layout already proved the event exists, so
   * either way the honest report is "not read", not "private".
   */
  const eventWasRead = event !== null;

  // The couple's full set (enabled + hidden). Each row carries a resolved
  // presigned QR URL for the preview + the edit thumbnail.
  /* I-01 (final check): `readEgiftMethods` carries whether the list was READ. A refused read used to draw as
     "No e-gift methods yet" with an add form — for the couple's money accounts. It now says it could not read. */
  const { methods, read: methodsRead } = await readEgiftMethods(supabase, eventId);

  // Seed <FileUpload> thumbnails for existing QR images: r2Ref → display URL.
  const qrDisplayUrls: Record<string, string> = {};
  for (const m of methods) {
    if (m.qr_r2_key && m.qrDisplayUrl) qrDisplayUrls[m.qr_r2_key] = m.qrDisplayUrl;
  }

  // The event's own words, so the LIVE PREVIEW below reads byte-identically to
  // what a guest gets on the public gift page. Parity is the preview's whole job.
  const [words, readOnlyWhy, isHost, stampLines] = await Promise.all([
    eventWordsForEvent(eventId),
    egiftMethodsRefusal(eventId),
    getCurrentUser()
      .then((u) => (u ? eventMemberTypeOnce(supabase, eventId, u.id) : null))
      .then((r) => (r?.data as { member_type?: string } | null)?.member_type === 'couple'),
    readEgiftStampLines(methods.map((m) => m.egift_method_id)),
  ]);

  return (
    <div className="mx-auto w-full max-w-5xl">
      {/* 🕊 The money dance is a WEDDING's gift; a wake's is sympathy; every
          other type uses the product's one name (audit 2026-09-30). */}
      <PageMasthead
        title={
          words.solemn
            ? 'Gifts of sympathy'
            : words.eventWord === 'wedding'
              ? 'The digital money dance'
              : 'E-Gifts'
        }
      />

      {/* 🎁 Where the gifts are: this page sets up the ways to give, and the list of who said they sent one is in the
          Maker (guest walk, 25 Dec 2026: nothing here said so). The hosts' list: the Maker opens it to nobody else. */}
      {isHost ? (
        <Link
          href={giftsSentHref(eventId)}
          data-gifts-sent-door=""
          className="mb-6 flex min-h-11 items-center justify-between gap-3 border-y border-ink/10 py-3 text-ink"
        >
          <span>
            <span className="block font-medium">{GIFTS_SENT_TITLE}</span>
            <span className="block text-sm text-ink/70">Who says they sent one, how much, and their words.</span>
          </span>
          <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-ink/60" strokeWidth={1.75} />
        </Link>
      ) : null}

      {/* The couple's own sentence, above their payment details — owner
          2026-09-15. Mounted ABOVE the manager because that is where it sits
          on the public page; a preview that reorders the page is not one. */}
      {/* The hosts' alone: the database takes these words from nobody else. Another seat reads them. */}
      {isHost ? (
        <PabuyaMessageEditor
          eventId={eventId}
          initialMessage={event?.pabuya_message ?? null}
          templates={pabuyaTemplatesFor(words)}
        />
      ) : event?.pabuya_message ? (
        <p className="mb-6 whitespace-pre-line text-ink/80" data-pabuya-words-read="">
          {event.pabuya_message}
        </p>
      ) : null}

      {!methodsRead ? (
        <ReadRefusedNotice what="your E-Gift methods" />
      ) : (
      <PabuyaManager
        eventId={eventId}
        readOnlyWhy={readOnlyWhy}
        coupleName={event?.display_name ?? null}
        organizerPossessive={words.theOrganizerPossessive}
        theOrganizer={words.theOrganizer}
        slug={event?.slug ?? null}
        visibility={event?.landing_page_visibility ?? null}
        eventWasRead={eventWasRead}
        publicRouteEnabled={isPabuyaPublicRouteEnabled()}
        initialMethods={methods.map((m) => ({
          egift_method_id: m.egift_method_id,
          method_kind: m.method_kind,
          label: m.label,
          account_name: m.account_name,
          handle: m.handle,
          qr_r2_key: m.qr_r2_key,
          note: m.note,
          is_enabled: m.is_enabled,
          qrDisplayUrl: m.qrDisplayUrl,
          stampLine: stampLines[m.egift_method_id] ?? null,
        }))}
        qrDisplayUrls={qrDisplayUrls}
      />
      )}
    </div>
  );
}
