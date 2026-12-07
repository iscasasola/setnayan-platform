import { publicEventPath } from '@/lib/public-event-url';
import { eventEntitlementClient } from '@/lib/event-entitlement-client.server';
import { redirect } from 'next/navigation';
import { makerProUsable } from '@/lib/paid-mark';
import { CheckCircle2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { getCurrentUser } from '@/lib/auth';
import { updateOurStory, loveStoryMomentAction } from './actions';
import { StoryFields, type LoveStoryBlob } from './_components/story-fields';
import { LoveStoryBook, type LoveStoryBookProps } from './_components/love-story-book';
import { InMakerLiveBook } from './_components/in-maker-return-to';
import { HubDraftField } from '../_components/hub-draft-field';
import { PickFromOurEvents, type OtherEvent } from './_components/pick-from-our-events';
import { SubmitButton } from '@/app/_components/submit-button';
import { MiniTour } from '@/app/_components/mini-tour';
import { eventHubPartActive, eventOwnsCoupleWebsitePro } from '@/lib/couple-website-pro';
import { asViewed } from '@/lib/view-as-free.server';
import { readV2Sku } from '@/lib/v2/sku-catalog-v2';
import { PRICE_UNREAD } from '@/lib/php';
import { formatPhp } from '@/lib/php';
import { getIapGate } from '@/lib/request-platform';
import { formatEventDate } from '@/lib/events';
import { TimelineReadProblem } from '@/app/_components/timeline-read-problem';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { siteMediaServeRef } from '@/lib/site-media-ref';
import { HUB_MOTION_PRESET_LABEL } from '@/lib/hub-canvas';
import { INVITE_THEMES } from '@/lib/invite-themes';
import { resolveHubTheme } from '@/app/[slug]/_lib/hub-look';
import { loveStoryPartners, resolveMoments } from '@/lib/love-story-moments';
import { loveStoryKept } from '@/lib/first-run-path';
import { readOurEventsOffer } from './_components/our-events-offer';
import { photosFromOtherEvents } from './_components/our-events-rule';
import { readHubDraft } from '@/lib/hub-draft-store';
import { overlayHubDraftEvent } from '@/lib/hub-draft';
import { themeColours } from '@/lib/theme-colours';
import { detailsIsTheDoor } from '@/lib/maker-details-door.server';
import { detailsDoorHref } from '@/lib/maker-details-items';
import { eventWordsForEvent } from '@/app/[slug]/_lib/event-words';
import { SafeForm } from '@/app/dashboard/[eventId]/_components/safe-form';
import { actionButtonClass } from '@/components/action-button-class';

export const metadata = { title: 'Our Love Story' };

/**
 * /dashboard/[eventId]/website/our-story — OUR LOVE STORY, the scrapbook
 * (Event Hub Maker Phase 7 · owner 2026-09-25 · prototype
 * `our_love_story_scrapbook_2026-09-25.html`).
 *
 * 🔑 THE SAME PAGE, EXTENDED — NOT A NEW ONE. This address has been the
 * couple's love-story editor since 2026-07-23 and every door to it (the
 * Event Hub Maker bar's "Love Story" item, the editor's Story row, the
 * Controller) already points here; the plan's route budget is +0 pages.
 * What changed is what it shows: the moments, sorted into chapters, each one a
 * scene on the Invitation. The old form stays below for the words the
 * invitation's prose paragraph weaves (`composeOurStory`) — `updateOurStory`
 * and every legacy key keep working.
 *
 * Open to every event type (build plan D5 default — "a birthday's Before us is
 * still a story"); the legacy wedding form shows only for weddings.
 *
 * ⏭ P1 shell: the bar's "Love Story" tool opens this page. P2 (2026-09-25):
 * every save here goes into the couple's DRAFT, and the page shows the draft
 * laid over the live story — guests see it after Apply in the Event Hub Maker. P4: the upload pipeline + meter. P5: each
 * moment's scene renders through the template renderer (`loveStoryScenes` is
 * the seam).
 */
export default async function OurStoryEditorPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{
    saved?: string;
    drafted?: string;
    error?: string;
    pro?: string;
    slotted?: string;
    /** `1` = drawn as Love Story's PAGE inside the Event Hub Maker (its body). */
    maker?: string;
    /** `1` = …and that Maker is the new one, whose Studio draws the moments as rows (handed in by the launch page). */
    studio?: string;
    /** 🧭 `1` = the guided first login's Love Story stops (Home's pinned row while the run is on): this page, not the
        Maker's door — the run's tips cannot ring inside the Maker (drawing § Steps 8–9). */
    run?: string;
  }>;
}) {
  const { eventId } = await params;
  const search = await searchParams;
  const inMaker = search.maker === '1';
  const inRun = !inMaker && search.run === '1';
  /* 🧭 Studio › Love Story never draws the "Pick from our events" block below — its photo slots ask for the pair's
     other events only when that is opened (`intent=offer`). So this page does not read them for it. */
  const inStudio = inMaker && search.studio === '1';
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const supabase = await createClient();
  const [
    { data: membership, error: membershipError },
    { data: event, error: eventError },
    { data: widget, error: widgetError },
  ] = await Promise.all([
    supabase
      .from('event_members')
      .select('member_type')
      .eq('event_id', eventId)
      .eq('user_id', user.id)
      .maybeSingle(),
    supabase
      .from('events')
      .select(
        'event_id, display_name, slug, event_type, event_date, timezone, love_story, invite_theme, monogram_text, monogram_color, role_palette',
      )
      .eq('event_id', eventId)
      .maybeSingle(),
    supabase
      .from('invitation_widgets')
      .select('mode')
      .eq('event_id', eventId)
      .eq('widget_type', 'our_love_story')
      .maybeSingle(),
  ]);
  if (membershipError) {
    logQueryError('OurStoryPage.membership', membershipError, { event_id: eventId }, 'graceful_degrade');
  }
  if (eventError) {
    logQueryError('OurStoryPage.event', eventError, { event_id: eventId }, 'graceful_degrade');
  }
  // Only a MEASURED hidden section is reported as hidden; a refused read says nothing.
  if (widgetError) {
    logQueryError('OurStoryPage.widget', widgetError, { event_id: eventId }, 'graceful_degrade');
  }

  /* 🛑 A REFUSED READ OF THE STORY IS SAID, NEVER ACTED ON. Inside the Maker (Studio › Love Story) a read that
     ERRORED — the event's, or who is asking — says so where the moments would be, with Try again. Before this it
     fell into the two redirects below and threw the couple out of the Maker as if the event were not theirs. A read
     that ANSWERED (no such event, not the couple) still redirects exactly as before. */
  if (inMaker && (eventError || membershipError)) {
    return (
      <TimelineReadProblem title="We could not load your Love Story">
        Your moments are safe. This is a problem on our side or your connection.
      </TimelineReadProblem>
    );
  }
  /* 🧭 …and in the guided first login's stops the same: what broke, what survived, Try again — and the run's card says
     the step did not load (`data-spot-failed`, drawing § Failed) instead of ringing empty space. */
  if (inRun && (eventError || membershipError)) {
    return (
      <div data-spot-failed="">
        <TimelineReadProblem title="We could not load your Love Story">
          Your event and your answers are saved.
        </TimelineReadProblem>
      </div>
    );
  }
  if (!event) redirect(`/dashboard/${eventId}`);
  // Couple-only, like the website hub (moderators are read-only on events —
  // the form would silently no-op for them).
  if (membership?.member_type !== 'couple') {
    redirect(`/dashboard/${eventId}/launch`);
  }

  /* 📦 LOVE STORY MOVED INTO THE MAKER'S DETAILS, WHOLE (Details part 2b —
     Story & plans › Love Story: this scrapbook is its picture, the Story row's
     words its editor). Where Details draws it — the couple of an event with an
     Event Hub whose type has two named people (`detailsItemApplies`, the rule
     the guest page draws the story by) — this address lands there, carrying a
     save's flash. Anywhere else this page stays as it was. */
  if (!inMaker && !inRun && (await eventWordsForEvent(eventId)).twoPeople && (await detailsIsTheDoor(supabase, eventId, user.id))) {
    redirect(
      detailsDoorHref(eventId, 'love-story', {
        saved: search.saved,
        drafted: search.drafted,
        error: search.error,
        pro: search.pro,
        slotted: search.slotted,
      }),
    );
  }

  /* 💾 THE SCRAPBOOK SHOWS THE DRAFT IT EDITS. Every form below posts
     `draft=1`, so the moments shown are the draft's when it holds the story —
     otherwise a drafted moment would vanish from the page that just saved it.
     A draft that cannot be read shows the live story and says so; a save then
     fails closed in the action (it re-reads the draft and refuses on error). */
  let draftReadFailed = false;
  let drafted: { value: unknown } | null = null;
  // 🎨 The Mood Board as drafted over live — the scrapbook's colours (below).
  let board: unknown = (event as { role_palette?: unknown }).role_palette ?? null;
  try {
    const d = await readHubDraft(supabase, eventId);
    if (d && 'love_story' in d.events) drafted = { value: d.events.love_story };
    board = overlayHubDraftEvent({ role_palette: board }, d).role_palette;
  } catch (e) {
    draftReadFailed = true;
    logQueryError('OurStoryPage.draft', { message: e instanceof Error ? e.message : String(e) }, { event_id: eventId }, 'graceful_degrade');
  }
  const storyRaw: unknown = drafted ? drafted.value : event.love_story;
  const story: LoveStoryBlob =
    storyRaw && typeof storyRaw === 'object' && !Array.isArray(storyRaw)
      ? (storyRaw as LoveStoryBlob)
      : {};
  const moments = resolveMoments(story);

  // The EVENT holds Pro, not the person who paid (owner 2026-10-02).
  const ent = await eventEntitlementClient(eventId);
  /* E-13 (owner ruling, final check Add 45): a failed plan read says "We couldn't check your plan, try again" — no
     upsell and no paid limit is drawn from it. */
  let planReadFailed = false;
  const [proActive, proOwned, proRead, iapGate, look, otherEvents] = await Promise.all([
    // 👁 As the viewer is shown it — the Maker's Love Story is this page.
    asViewed(eventHubPartActive(ent, eventId, 'photos').catch(() => {
      planReadFailed = true;
      return false;
    })),
    asViewed(eventOwnsCoupleWebsitePro(ent, eventId).catch(() => {
      planReadFailed = true;
      return false;
    })),
    readV2Sku('COUPLE_WEBSITE_PRO').catch(() => ({ record: null, readFailed: true })),
    getIapGate(),
    resolveHubTheme(event).catch(() => null),
    inStudio ? Promise.resolve<OtherEvent[] | null>(null) : readOurEventsOffer(user.id, eventId),
  ]);
  const proSku = proRead.record;
  const theme = INVITE_THEMES[look?.theme ?? 'house'];
  const storeShell = iapGate.storeShell;
  /* 🍎 The store shell FOR PRO TRYING only (the Maker editor's `proShell`, owner 2026-10-18): where Apple sells Pro at
     Apply, more stories and photos are TRIED here as on the web, and Apply asks for Pro through Apple's sheet.
     Every price, link and tour keeps `storeShell` (no ₱, no "Go Event Pro" link in the app). */
  const proShell = storeShell && !iapGate.iap;

  // Every photo the page draws, signed in ONE pass.
  const refs = [...new Set(moments.flatMap((m) => m.media ?? []))];
  const signed = await Promise.all(refs.map((r) => displayUrlForStoredAsset(siteMediaServeRef(r)).catch(() => null)));
  const mediaUrls: Record<string, string> = {};
  refs.forEach((r, i) => {
    const url = signed[i];
    if (url) mediaUrls[r] = url;
  });

  /* 🔗 A PHOTO PICKED FROM ANOTHER EVENT is known by its own ref (`photosFromOtherEvents`): it may be removed from
     a moment here, and the row says where it came from. The event's NAME comes from the offer when this render has
     it; in the Studio (which does not read the offer) from ONE read of just those events' names — made only when
     the story holds such a photo. A name that cannot be read is left empty, and the row says "another of your
     events" — never a guess. */
  const borrowed = photosFromOtherEvents(refs, eventId);
  const eventNames = new Map((otherEvents ?? []).map((e) => [e.eventId.toLowerCase(), e.name]));
  if (inStudio && borrowed.size > 0) {
    const { data: named, error: namedError } = await supabase
      .from('events')
      .select('event_id, display_name')
      .in('event_id', [...new Set(borrowed.values())]);
    if (namedError) logQueryError('OurStoryPage.photoFrom', namedError, { event_id: eventId }, 'graceful_degrade');
    for (const e of (named ?? []) as { event_id: string; display_name: string | null }[]) {
      if (e.display_name) eventNames.set(e.event_id.toLowerCase(), e.display_name);
    }
  }
  const photoFrom: Record<string, string> = {};
  for (const [ref, from] of borrowed) photoFrom[ref] = eventNames.get(from) ?? '';

  /* 🗣 The ONE reading of the partners — "Added by" and the two voices' slots (a = the first), shared with the
     guest page (`loveStoryPartners`, owner 2026-10-17). */
  const partners = loveStoryPartners(event.display_name, event.event_type);
  const years = moments.map((m) => m.date?.y).filter((y): y is number => typeof y === 'number');

  const base = `/dashboard/${eventId}`;
  const action = loveStoryMomentAction.bind(null, eventId);
  const updateAction = updateOurStory.bind(null, eventId);
  // E-13 (final check): a failed catalogue read says so where the price goes, never a price that silently vanished.
  const proPrice = !storeShell && proSku?.price_php != null
    ? formatPhp(proSku.price_php)
    : !storeShell && proRead.readFailed ? PRICE_UNREAD : null;
  /* 💎 Every save here drafts, so on the web more stories and photos are TRIED
     without Pro (◆ PRO) and Apply asks (owner 2026-09-28); the app-store shell
     keeps the free cap in the UI. */
  const proUsable = makerProUsable({ owns: proActive, storeShell: proShell });
  const refused = search.pro === 'photos' ? 'photos' : search.pro === 'stories' ? 'stories' : null;
  /* 🎨 The scrapbook wears the page's colours — the Mood Board over the theme
     (`themeColours`, owner 2026-10-05 "THE MOOD BOARD PALETTE IS THE PRIORITY"). */
  const p = themeColours(theme.id, board).colours;
  const pickSlot = inStudio ? null : (
    <PickFromOurEvents
      events={otherEvents}
      moments={moments}
      ownsPro={proUsable}
      storeShell={storeShell}
      proHref={`${base}/studio/website-pro`}
      proPrice={proPrice}
      planUnread={planReadFailed}
      action={action}
    />
  );
  /* The scrapbook's props — the server-drawn book's and, in the Maker, the
     instant one's (`InMakerLiveBook`, which also takes the story itself). */
  const since = years.length ? Math.min(...years) : null;
  const bookProps: Omit<LoveStoryBookProps, 'moments' | 'since'> = {
    inMaker,
    eventId,
    names: event.display_name ?? '',
    partners,
    eyebrow: event.event_date ? formatEventDate(event.event_date) : 'Our Event Hub',
    daysToTheDay: daysToTheDay(event.event_date, event.timezone),
    themeName: theme.name,
    motionLabel: HUB_MOTION_PRESET_LABEL[theme.motion],
    makerHref: `${base}/launch`,
    guestHref: event.slug ? `${publicEventPath(event.slug)}?phase=rsvp` : null,
    ownsPro: proUsable,
    // E-13: an unread plan is not "trying Pro" — no limit or ◆ is drawn from a failed read.
    tryingPro: proUsable && !proActive && !planReadFailed,
    storeShell,
    appleIap: iapGate.iap,
    proHref: proOwned && !proActive ? `${base}/launch` : `${base}/studio/website-pro`,
    proPrice,
    planUnread: planReadFailed,
    refused,
    sectionHidden: !widgetError && widget?.mode === 'hidden',
    mediaUrls,
    photoFrom,
    action,
    pickSlot,
  };

  return (
    <section
      className="space-y-6"
      style={
        {
          '--ls-canvas': p.canvas,
          '--ls-surface': p.surface,
          '--ls-ink': p.ink,
          '--ls-muted': p.muted,
          '--ls-heading': p.heading,
          '--ls-accent': p.accent,
          '--ls-accent-ink': p.accentInk,
          '--ls-rule': `color-mix(in srgb, ${p.ink} 16%, transparent)`,
        } as React.CSSProperties
      }
    >
      {/* Inside the Maker the Maker's own tour is the one that runs. */}
      {inMaker ? null : <MiniTour tourKey="customer_love_story_v1" storeShell={storeShell} />}
      {search.saved === '1' || search.error ? (
        <div className="space-y-3">
          {search.saved === '1' ? (
            <div
              role="status"
              className="inline-flex items-center gap-2 rounded-md border border-success-300/60 bg-success-50 px-3 py-2 text-sm text-success-800"
            >
              <CheckCircle2 aria-hidden className="h-4 w-4" strokeWidth={1.75} />
              {search.drafted === '1'
                ? search.slotted
                  ? `Slotted into ${search.slotted.slice(0, 80)} — in your draft. Guests see it after you press Apply in the Event Hub Maker.`
                  : 'Saved to your draft. Guests see it after you press Apply in the Event Hub Maker.'
                : search.slotted
                  ? `Slotted into ${search.slotted.slice(0, 80)} — live on your Event Hub.`
                  : 'Saved — your story is live on your Event Hub.'}
            </div>
          ) : null}
          {search.error ? (
            <div role="alert" className="rounded-md border border-danger-300/60 bg-danger-50 px-3 py-2 text-sm text-danger-800">
              {search.error}
            </div>
          ) : null}
        </div>
      ) : null}

      {drafted || draftReadFailed ? (
        <p role="status" data-love-story-draft="" className="text-sm text-ink/70">
          {draftReadFailed
            ? 'We could not read your draft, so this shows what guests see now.'
            : 'You are editing your draft — guests still see your live story.'}{' '}
          {inMaker ? (
            draftReadFailed ? null : 'Press Apply when it is ready.'
          ) : (
            <a href={`${base}/launch`} className="font-semibold text-ink underline underline-offset-4">
              {draftReadFailed ? 'Open the Event Hub Maker' : 'Apply it in the Event Hub Maker'}
            </a>
          )}
        </p>
      ) : null}
      {/* ⚡ In the Maker the scrapbook is drawn from the Maker's own copy of the
          story and every change is on it at the tap, saved behind it
          (`love-story-live.tsx`, loaded with Details — never the Maker's first load). */}
      {inMaker ? (
        <InMakerLiveBook book={{ ...bookProps, story }}>
          <LoveStoryBook {...bookProps} moments={moments} since={since} />
        </InMakerLiveBook>
      ) : (
        /* 🧭 THE KEPT MARKER (`story-kept`): drawn once a moment WITH WORDS is kept — the guided first login's last stop
           ends on it ("You're set 🎉"), never on the press; a year alone is not enough (`loveStoryKept`). It carries the
           Event Hub's address for the finale's "See your Event Hub". */
        <div
          data-tour={loveStoryKept(moments) ? 'story-kept' : undefined}
          data-spot-href={event.slug ? publicEventPath(event.slug) : undefined}
        >
          <LoveStoryBook {...bookProps} moments={moments} since={since} run={inRun} />
        </div>
      )}

      {/* In the Maker these words sit BESIDE the page (the editor's Story row). */}
      {event.event_type === 'wedding' && !inMaker ? (
        <details className="mx-auto max-w-2xl border-t border-ink/10 pt-6">
          <summary className="cursor-pointer text-sm font-medium text-ink/70">
            The words your invitation weaves into its story paragraph
          </summary>
          <SafeForm action={updateAction} className="mt-6 space-y-8">
            <HubDraftField />
            <StoryFields story={story} />
            <SubmitButton pendingLabel="Saving…" className={actionButtonClass('brand', { main: true })}>
              Save our story
            </SubmitButton>
          </SafeForm>
        </details>
      ) : null}
    </section>
  );
}

/** Whole days from the venue's today to the event date; null when unknown. */
function daysToTheDay(eventDate: string | null, timezone: string | null): number | null {
  if (!eventDate || !/^\d{4}-\d{2}-\d{2}/.test(eventDate)) return null;
  let today: string;
  try {
    today = new Intl.DateTimeFormat('en-CA', { timeZone: timezone || 'Asia/Manila' }).format(new Date());
  } catch {
    today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
  }
  const a = Date.parse(`${today}T00:00:00Z`);
  const b = Date.parse(`${eventDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 86_400_000);
}
