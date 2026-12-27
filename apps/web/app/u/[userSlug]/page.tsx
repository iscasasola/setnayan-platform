import { routes } from '@/lib/routes';
import { loadFacesEarly } from '@/app/_fonts/early-faces';
import { shopPath } from '@/lib/shop-address';
import { ProfileHeader, PROFILE_HEADER_CSS } from '../_components/profile-header';
import { ShopLink } from '@/app/_components/shop-link';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Play } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { personPath, publicEventPath } from '@/lib/public-event-url';
import { createAdminClient } from '@/lib/supabase/admin';
import { resolvePublicProfile } from '@/lib/public-profile';
import { resolveRenamedPath } from '@/lib/slug-forwarding';
import { resolveCelebrationIdentity } from '@/lib/celebration-card-identity';
import { resolvePoster } from '@/lib/celebration-poster';
import {
  posterDate,
  posterWords,
  coverChipLabel,
} from '@/lib/celebration-poster-words';
import { pastShelf, splitComingUpAndPast } from '@/lib/coming-up-and-past';
import { manilaTodayISO } from '@/lib/event-board';
import { initialsFor } from '@/lib/conversation-list';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { renderableImageSrc } from '@/lib/event-card-art';
import { siteMediaServeRef } from '@/lib/site-media-ref';
import { formatEventDate } from '@/lib/events';
import { ReportPageButton } from '@/app/_components/report-page-button';
import { ProfileShareButton } from '@/app/_components/profile-share-button';
import { CreatorBadge } from '@/app/_components/creator-badge';
import { CreatorTierChip } from '@/app/_components/creator-tier-chip';
import {
  chapterExcerpt,
  CHAPTER_KIND_LABEL,
  EMBED_PROVIDER_LABEL,
  youtubeThumbFromEmbedUrl,
} from '@/lib/creator-chapters';
import {
  fetchPublishedChaptersResult,
  loadChapterEventDays,
  type PublicChapter,
} from '@/lib/creator-public';
import { chronicleDay, groupChronicleByYear } from '@/lib/creator-chronicle';
import { ScaledTileList } from '@/app/_components/scaled-tile';
import { loadChapterPictures, type ChapterPicture } from '@/lib/chapter-picture';
import { loadWhoWasThere, type WhoWasThere } from '@/lib/who-was-there';
import {
  fetchCreatorInfluence,
  type CreatorInfluenceVendor,
} from '@/lib/creator-offers';
import { formatAudienceCount } from '@/lib/creator-audience';
import { fetchCreatorInquiriesDriven } from '@/lib/inquiry-attribution';
import { ViewBeacon } from '@/app/u/_components/view-beacon';
import { FollowButton } from '@/app/u/_components/follow-button';
import { ConnectionAnswer } from '@/app/u/_components/connection-answer';
import { profileShownName } from '@/lib/person-page-facts';
import { MutualDays } from '@/app/u/_components/mutual-days';
import { ProfileBack } from '@/app/u/_components/profile-back';
import { SectionBar, type SectionTab } from '@/app/u/_components/section-bar';
import { formatCount } from '@/lib/format-number';
import { readProfileViewer, relationLine, viewerKnowsThem, type ProfileViewer } from '@/lib/profile-viewer';
import { pictureFrameStyle, readProfilePhotoFrame } from '@/lib/picture-frame';

// Public account profile · setnayan.com/u/[user-slug].
//
// Doubles as the account's public website (owner 2026-07-04): the same surface
// that lets a signed-out visitor pick among the couple's celebrations IS their
// personal web presence. The signed-in dashboard keeps its own simple picker +
// auto-jump (owner ruling 2026-07-04 "keep auto-jump, hub reachable"); this
// page is the polished public-facing counterpart.
//
// Dispatch (owner ruling 2026-07-01):
//   • exactly 1 ongoing (active + effectively-public) event → redirect straight
//     to /u/[user-slug]/[event-slug] (mirrors the signed-in dashboard's
//     single-active-event auto-jump).
//   • 2+ ongoing events → show the celebrations gallery.
//   • 0 ongoing events → show the account's published stories (past public
//     celebrations); empty-state when there are none.
//
// Creator overlay (CP-3; user-native since 2026-07-16): creator is now a
// USER-NATIVE capability — a profile that has published >=1 Adventure Chapter is
// a creator, no is_creator flag. When the account has published chapters, the
// profile ALSO renders a timeline of them (reverse-chronological cards →
// /u/[slug]/c/[id]) plus the gold creator badge, and never auto-redirects into a
// single event — the chapters are the point of the page.
//
// Only surfaces events the /[slug] target would actually render — mirrors BOTH
// gates that page enforces: (a) effectively-public visibility (so 'unlisted' /
// 'private' / pre-STD-launch events never appear), and (b) the event-type
// 'website' surface (generic / simple event types don't enable a public
// website, so listing/redirecting to them would 404). This is a public,
// indexable-adjacent surface — it aggregates only what the couple published.

export const revalidate = 60;

type Props = { params: Promise<{ userSlug: string }> };

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.setnayan.com'
).replace(/\/$/, '');

// The "who is a public profile / what counts as a public chapter" resolver lives
// in lib/public-profile.ts (resolvePublicProfile, cache()-wrapped) so the page
// body, generateMetadata, the OG route, and the settings share-doorway gate all
// agree on the SAME definition — a name/hero never leaks anywhere one of them
// would have hidden it.

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { userSlug } = await params;
  const resolved = await resolvePublicProfile(userSlug);

  // Neutral, name-free metadata unless the profile is BOTH opted-in AND has at
  // least one public chapter. This keeps the account holder's real name out of
  // the <title> for any enumerable slug (the name/existence oracle) and honors
  // the noindex-unless-published rule.
  const enabled = resolved?.user.public_profile_enabled === true;
  const hasPublic = (resolved?.publicWebsiteEvents.length ?? 0) > 0;
  if (!resolved || !enabled || !hasPublic) {
    return {
      // Name-free on purpose: the neutral title is the privacy control here — it must not confirm the slug belongs
      // to anyone. It is still a PER-PAGE title (W5-B5: the bare "Setnayan" told a tab nothing). The root layout's
      // template adds the brand once: "Profile · Setnayan".
      title: 'Profile',
      robots: { index: false, follow: false },
    };
  }

  const name = profileShownName(resolved.user) || 'Setnayan';
  const canonicalSlug = resolved.user.slug ?? userSlug;
  // Personalized share card (name + most-recent public hero) — item #7c. The OG
  // route re-checks the SAME enabled + ≥1-public-chapter gate before rendering a
  // name-bearing card, and falls back to the brand card otherwise, so this URL is
  // only ever emitted for a genuine public showcase.
  const ogImage = `${SITE_URL}/api/og/u/${canonicalSlug}`;
  return {
    // The document title goes through the root layout's `template: '%s · Setnayan'` — it carries the name alone
    // ("Ice Casasola · Setnayan · Setnayan" read the brand twice, logged-out crawl #20). The share card keeps the brand.
    title: name === 'Setnayan' ? { absolute: 'Setnayan' } : name,
    // Aggregation surface — the individual event pages carry the real SEO. Keep
    // this out of the index to avoid thin-content duplication, but allow follow
    // so the (public) chapter links are crawled.
    robots: { index: false, follow: true },
    openGraph: {
      type: 'profile',
      title: `${name} · Setnayan`,
      siteName: 'Setnayan',
      locale: 'en_PH',
      images: [{ url: ogImage, width: 1200, height: 630, alt: `${name} · Setnayan` }],
    },
    twitter: { card: 'summary_large_image' as const },
  };
}

export default async function AccountProfilePage({ params }: Props) {
  loadFacesEarly('cormorant');
  const { userSlug } = await params;
  const resolved = await resolvePublicProfile(userSlug);
  // Retired-handle forwarding. The handle field on Profile promises the old
  // link keeps working, and every rename writes the ledger row — but NOTHING
  // ANYWHERE READ THOSE ROWS, at any flag setting, so a person who corrected
  // their handle broke every link anyone had already shared. Only on the miss
  // path, so a live profile costs nothing.
  if (!resolved) {
    const movedTo = await resolveRenamedPath(createAdminClient(), userSlug, ['user']);
    if (movedTo) redirect(movedTo);
    notFound();
  }

  const { user, publicWebsiteEvents } = resolved;
  const canonicalSlug = (user.slug as string | null) ?? userSlug;
  // Reached by the account's public handle (`/u/S89U-…`, the address People links a slug-less account by)
  // while a slug exists → the slug is the address. A slug match never re-enters here (it IS the slug).
  if (user.slug && user.slug.toLowerCase() !== userSlug.toLowerCase()) redirect(personPath(user.slug));

  // #7b — per-account public/hidden gate. DORMANT by default: while the account
  // hasn't opted in, the /u shell 404s for strangers so it's neither a public
  // page nor a name/existence oracle. Only the signed-in holder may preview
  // their own hidden shell (this is the ONLY branch that reads auth, so the
  // opted-in public render stays cacheable under `revalidate`).
  const enabled = user.public_profile_enabled === true;
  /*
    👥 WHO IS LOOKING — read only where the answer changes the page (this dormant branch, and the
    single-event redirect below), so the opted-in public render stays cacheable under `revalidate`.

    A switched-off profile used to 404 for EVERYONE but its holder — including the people the viewer's own
    People page lists by name. Owner 2026-10-25, tapping a friend on People: "why don't i see their user
    account page?" · "they should have an account like me." So somebody who already knows them
    (`viewerKnowsThem`: connected, asked to connect, or following either way) gets the account page: the
    initials, the name People already shows them, how the two of them stand, and only what is public on its
    own (public events — each already reachable at its own address). Never the photo (the switch IS the
    consent to publish it, owner 2026-09-23), never chapters (their pages gate on the switch, so a card
    would be a door into a 404), never the audience numbers. A stranger still gets the 404.
  */
  let viewer: ProfileViewer | null = enabled ? null : await readProfileViewer(user.user_id);
  const isOwnerPreview = !enabled && viewer?.isHolder === true;
  const isConnectionView = !enabled && viewerKnowsThem(viewer);
  if (!enabled && !isOwnerPreview && !isConnectionView) notFound();

  /*
    ── THE ACCOUNT'S FACE ─────────────────────────────────────────────────────
    ⚖ Owner 2026-09-23, asked directly whether turning the public profile on
    counts as consent to publish the photo: *"yes, turning it on is the
    consent"*. So it is gated on `enabled` and nothing else — an owner PREVIEW
    of a switched-OFF profile deliberately shows no photo, because the consent
    is the switch and the switch is off.

    THREE THINGS THE STORED VALUE IS NOT:
      • not an <img src> — it is `r2://bucket/key`, and handing that to an <img>
        renders a broken-image glyph. `displayUrlForStoredAsset` is the app's own
        resolver (it fails closed for a non-public bucket, so a private ref
        yields null and the initials show).
      • not trusted — `renderableImageSrc` re-checks the RESULT, the same guard
        the event hero goes through, because this is a public page.
      • not the common case — 16 of 17 accounts have no photo. The initials disc
        is what almost everyone sees; the photo is the enhancement.
  */
  const photoSrc = enabled
    ? renderableImageSrc(await displayUrlForStoredAsset(user.profile_photo_url))
    : null;

  // Creator "Adventure Chapter" (CP-3; user-native): a profile with published
  // chapters IS a timeline of them, not just an event picker. Creator is now
  // user-native — having >=1 published chapter is what makes the account a
  // creator (no is_creator flag). We're already past the enabled/owner-preview
  // gate, so load the timeline here; when it's non-empty we NEVER auto-redirect
  // into a single event — the chapters are the point of the page.
  const chaptersRead = isConnectionView
    ? { items: [] as PublicChapter[], ok: true }
    : await fetchPublishedChaptersResult(user.user_id);
  const chapters: PublicChapter[] = chaptersRead.items;
  const hasChapters = chapters.length > 0;
  // The chronicle is ordered by the day each celebration HAPPENED, so the
  // timeline needs those days. Only read when there is something to place, and
  // only for chapters that name a celebration.
  const [chapterEventDays, chapterPictures, whoWasThere] = hasChapters
    ? await Promise.all([
        loadChapterEventDays(chapters.map((c) => c.event_id)),
        // The photographs. One snapshot per celebration, not per chapter — see
        // lib/chapter-picture.ts for why that distinction is the whole cost.
        loadChapterPictures(chapters),
        // 🔒 The entourage — ACCEPTED roles only. See lib/who-was-there.ts:
        // being on a guest list is not agreeing to be named in public.
        loadWhoWasThere(
          chapters.map((c) => c.event_id).filter((id): id is string => !!id),
        ),
      ])
    : [
        new Map<string, string>(),
        new Map<string, ChapterPicture>(),
        [] as WhoWasThere[],
      ];

  // Creator "influence" — accepted vendor partnerships (aggregate, public). Only
  // relevant for a creator profile; never exposes the offer terms or the graph,
  // just the fact of a partnership + the vendor's public identity.
  const influenceVendors: CreatorInfluenceVendor[] = hasChapters
    ? await fetchCreatorInfluence(user.user_id)
    : [];

  // "Inquiries driven" (Creator Economy PR-C) — the ONE public influence metric
  // (owner paper-lock: raw integer, the word is "inquiries" never "bookings",
  // renders NOTHING at 0). Aggregate-only: the count of distinct events whose
  // chapter-attributed inquiry a vendor unlocked, self-owned-vendor unlocks
  // excluded. No tiers, no bands.
  const inquiriesDriven = hasChapters
    ? await fetchCreatorInquiriesDriven(user.user_id)
    : 0;

  const ongoing = publicWebsiteEvents.filter((e) => !e.archived);

  // 1 ongoing → jump straight in (skip for the owner previewing their own
  // hidden shell so they actually see the profile page they're checking, and
  // for creators whose profile is the chapter timeline).
  //
  // ⚠ AND NEVER ON A FAILED READ. `hasChapters` is false both when somebody
  // has published nothing and when the chapters query was REFUSED — a rejected
  // Supabase query resolves rather than throwing. Redirecting on the second
  // case sends a visitor who pressed this person's name in a byline onto a
  // WEDDING PAGE instead of the person's own, with nothing on screen wrong.
  // A read that failed knows nothing, so it decides nothing.
  //
  // 👥 AND ONLY FOR SOMEBODY WHO DOES NOT KNOW THEM (owner 2026-10-25). The jump is for a stranger
  // following a public link; a person opening a friend from People lands on the friend's PROFILE, with the
  // event as a card on it. The viewer is read here, inside the branch, so every other public render stays
  // cookie-free and cached. The holder keeps the jump, as before.
  if (ongoing.length === 1 && !isOwnerPreview && !hasChapters && chaptersRead.ok) {
    viewer = viewer ?? (await readProfileViewer(user.user_id));
    if (!viewerKnowsThem(viewer)) redirect(publicEventPath(ongoing[0]!.slug, canonicalSlug));
  }

  // ongoing≥2 → the celebrations gallery; ongoing 0 → published stories (past
  // public celebrations, incl. archived); the single-ongoing case only reaches
  // here for the owner preview, where we still list it rather than redirect.
  const listed = ongoing.length >= 2 ? ongoing : publicWebsiteEvents;
  const { comingUp, past: pastEvents } = splitComingUpAndPast(listed, manilaTodayISO());
  const pastShown = pastShelf(pastEvents);

  /*
    🖼 THE POSTER IS THE COUPLE'S OWN HUB HERO. Owner, 2026-09-23: ***"these are
    not the actual posters okay? we will get them from their event hub hero
    widget."*** The hub's hero is `events.landing_page_hero_image_url`, the same
    column `app/[slug]/_lib/loaders.ts` feeds to `HeroBackgroundMedia`.

    🔴 AND IT COULD NEVER HAVE RESOLVED HERE. That column does not hold a URL
    despite its name: `website/hero-photo/actions.ts` REFUSES any value that
    does not start with `r2://`, so what is stored is a bucket ref. The old
    card put the raw column straight into an <img src> and the poster handed it
    to `renderableImageSrc`, which correctly refuses a non-https string — so a
    couple who HAD uploaded a hero got either a broken image or a silent fall
    through to a derived sheet. No prod event carries a hero today, so nothing
    on screen was wrong yet, and nothing would ever have said so.

    🔒 TWO STEPS, THE SAME TWO THE HUB USES, and the first one is security not
    tidiness: this page is PUBLIC and the column is couple-writable, so
    `siteMediaServeRef` refuses a ref naming any bucket but the public one —
    a value pointed at payment proofs or IDs must resolve to nothing rather
    than to a signed link. Then `displayUrlForStoredAsset` presigns the key
    (24h) or passes a legacy absolute URL through verbatim.

    ⏱ Resolved HERE, not in the renderer, because signing is async and the
    renderer is a synchronous `.map` callback. 24h links inside a page revalidated
    every 60s never go stale in cache.
  */
  const heroByEvent = new Map<string, string | null>(
    await Promise.all(
      listed.map(
        async (e) =>
          [
            e.event_id,
            await displayUrlForStoredAsset(siteMediaServeRef(e.landing_page_hero_image_url)),
          ] as const,
      ),
    ),
  );

  /*
    ONE POSTER, RENDERED BY BOTH SECTIONS. Extracted when the Coming-up/Past
    split landed so the two sections cannot drift into two different cards —
    which is the defect the split exists to fix, arriving from the other side.
    Section-level difference is carried by the SECTION and by the sash, never by
    a second copy of this markup.

    THE ARTWORK IS A TRANSLATION of the approved prototype
    (`build-sessions/prototypes/public_profile_icecasa_FABLE3_2026-09-23.html`),
    not a reinterpretation of it. Four sheets, chosen by `resolvePoster`:
    a photograph when the couple uploaded one, a white moon when their accent
    cannot carry a letter, white type straight on the accent when it can, and a
    letterpress playbill when there is no accent at all.

    🔑 EACH POSTER IS ITS OWN CONTAINER (`container-type: inline-size`) and every
    size inside it is in `cqw`, so the composition scales as a printed object
    does. A poster that reflows into a card is not a poster.
  */
  const renderCelebration = (section: 'coming-up' | 'past') => {
    /* Named rather than returned anonymously: an arrow that returns JSX reads
       to eslint as a component definition, and an unnamed one fails
       react/display-name. It is a render callback, not a component. */
    const renderOne = (event: (typeof listed)[number], index: number) => {
      /*
          THE CARD WEARS THE CELEBRATION (owner 2026-09-23: "the event cards
          look non events"). It used to read the hero and the monogram and
          nothing else — and since none of his three events has a hero, every
          card took the monogram branch, where every `monogram_color` is the
          same default. Three celebrations, three identical discs.

          `resolveCelebrationIdentity` reads the look the couple ALREADY chose.
          The owner kept it when the poster design landed — "keep the typeface"
          — so the names on every sheet are set in the celebration's own
          Save-the-Date font rather than in one house serif.
      */
      const identity = resolveCelebrationIdentity(event);

      /*
          ⚠ THE SHEET IS DECIDED FROM WHAT CAN ACTUALLY BE DRAWN — the SIGNED
          url out of `heroByEvent`, never the stored ref. `renderableImageSrc`
          is the last gate (https or root-relative only), and `resolvePoster`
          reads what survives it. Handing it the raw column would answer
          `photograph` for an image this page then declines to render, and the
          celebration would print as a dark sheet with nothing on it — a flag
          in an object is not ink in the pixels. That is not hypothetical here:
          the raw column is an `r2://` ref and this is exactly how it failed.
      */
      const heroSrc = renderableImageSrc(heroByEvent.get(event.event_id) ?? null);
      const poster = resolvePoster({ ...event, landing_page_hero_image_url: heroSrc });
      const words = posterWords(event.display_name, event.monogram_text);
      const when = posterDate(event.event_date, event.event_date_precision);
      /* 🏷 THE COVER SAYS THE EVENT'S NAME, NEVER ITS DATE (owner 13 Nov 2026: "events should only say event name
         no date"). The date is still READ — `sashLabel`'s honesty rule needs it, so an undated celebration is never
         "Up next" — but it is never printed. The chip is the kind ("Wedding"), then the status on a coming-up cover. */
      const chip = coverChipLabel(event.event_type, section, index, Boolean(when.date));

      // The accent reaches the CSS as one custom property; every coloured rule
      // is written against it, so no hex is ever hard-coded for one couple.
      const sheetStyle = poster.accentHex
        ? ({ '--uprof-accent': poster.accentHex } as React.CSSProperties)
        : undefined;

      // The moon and the playbill stack the two names with the ampersand on its
      // own line; the coloured sheet sets "& Claire" as the second line, under
      // a monogram that is already saying the same thing. Both are the
      // prototype's, and both read from ONE `words`.
      const stacked = poster.sheet === 'moon' || poster.sheet === 'letterpress';

      const names = (
        <h3 className={`${identity.fontCls} uprof-names`} data-step={words.step}>
          {words.kind === 'pair' ? (
            stacked ? (
              <>
                <span className="uprof-nm">{words.left}</span>
                <span className="uprof-amp">&amp;</span>
                <span className="uprof-nm">{words.right}</span>
              </>
            ) : (
              <>
                <span className="uprof-nm">{words.left}</span>
                <span className="uprof-nm">
                  <i className="uprof-amp-in">&amp;</i> {words.right}
                </span>
              </>
            )
          ) : (
            words.lines.map((line, i) => (
              <span className="uprof-nm" key={`${line}-${i}`}>
                {line}
              </span>
            ))
          )}
        </h3>
      );


      return (
        <li key={event.event_id}>
          <Link
            href={publicEventPath(event.slug, canonicalSlug)}
            className="uprof-poster"
            style={sheetStyle}
            data-sheet={poster.sheet}
            data-identity={identity.hasOwnIdentity ? 'own' : 'none'}
          >
            {/* THE CHIP IS FIRST IN READING ORDER and is the one mark the house
                adds to a couple's poster — the kind, plus the status on a
                coming-up cover. No date, ever (owner 13 Nov 2026). */}
            {chip ? (
              <span className="uprof-kind" data-cover-chip="">
                {chip}
              </span>
            ) : null}

            {poster.sheet === 'photograph' && heroSrc ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={heroSrc}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="uprof-pimg"
                />
                <span className="uprof-scrim" aria-hidden="true" />
              </>
            ) : null}

            {poster.capiz ? <span className="uprof-capiz" aria-hidden="true" /> : null}
            {poster.sprigs ? (
              <>
                <PosterSprig side="l" />
                <PosterSprig side="r" />
              </>
            ) : null}
            {poster.sheet === 'sheet' ? (
              <span className="uprof-veil" aria-hidden="true" />
            ) : null}

            <span className="uprof-pframe" aria-hidden="true" />

            {poster.sheet === 'moon' ? (
              /* Gold carries neither white nor ink, so the art makes room: a
                 white disc nearly the width of the sheet holds every word.
                 ⛔ The fix is never a different gold — his accent is his. */
              <span className="uprof-moon">
                <span className="uprof-moon-in">
                  {names}
                  <span className="uprof-rule" aria-hidden="true" />
                </span>
              </span>
            ) : poster.sheet === 'letterpress' ? (
              /* No accent, no theme, no photograph. So: house stock, ink and
                 type — a playbill. Plainness as intent, and it must look as
                 finished as the other three rather than like a failed sheet. */
              <span className="uprof-bill">
                <span className="uprof-orn" aria-hidden="true">
                  <i />
                  <b />
                  <i />
                </span>
                {names}
                <span className="uprof-bar" aria-hidden="true" />
                <span className="uprof-orn" aria-hidden="true">
                  <i />
                  <b />
                  <i />
                </span>
              </span>
            ) : (
              <>
                {poster.sheet === 'sheet' && words.kind === 'pair' && words.monogram ? (
                  <span className="uprof-mono" aria-hidden="true">
                    {words.monogram.kind === 'initials' ? (
                      <>
                        {words.monogram.left}
                        <i>&amp;</i>
                        {words.monogram.right}
                      </>
                    ) : (
                      words.monogram.text
                    )}
                  </span>
                ) : null}
                <span className="uprof-txt">
                  {names}
                  <span className="uprof-rule" aria-hidden="true" />
                </span>
              </>
            )}

            {/* The themes became the art, so they are NAMED at the foot the way
                a film poster carries credits — never shown as chips. */}
            {poster.credits.length > 0 ? (
              <span className="uprof-credits">{poster.credits.join(' · ')}</span>
            ) : null}
            {poster.sheet === 'moon' ? (
              <span className="uprof-thread" aria-hidden="true">
                <i />
                <b />
                <i />
              </span>
            ) : null}
          </Link>
        </li>
      );
    };
    return renderOne;
  };

  const mode: 'gallery' | 'stories' | 'empty' =
    ongoing.length >= 2 ? 'gallery' : listed.length > 0 ? 'stories' : 'empty';

  // Name-oracle fix: only surface the holder's real display_name when there is
  // public published content (gallery/stories/chapters) — never on the true
  // empty state, where printing it would confirm "this slug exists and belongs
  // to <name>". A creator with a published chapter timeline counts as content.
  const hasPublicContent = mode !== 'empty' || hasChapters;
  // 👤 F-W3-04/10/29: the display name, else the account's own first + last — never "Someone", never the handle.
  const shownName = profileShownName(user);
  const displayName = shownName || 'Events';
  // A viewer who knows them already reads their name on People — the page says it too. Everyone else keeps
  // the name-free heading on an empty profile (no name oracle).
  const knowsThem = viewerKnowsThem(viewer);
  const relation = relationLine(viewer);
  const heading = hasPublicContent
    ? displayName
    : knowsThem
      ? shownName || 'A Setnayan member'
      : 'A Setnayan profile';
  const firstName = (shownName || '').split(/\s+/)[0] || 'they';

  /*
    🧭 THE SECTIONS, AND THE BAR THAT MOVES BETWEEN THEM (owner 13 Nov 2026, "SIMPLER TO MOVE AROUND" — prototype
    `public_pages_three_2026-11-13`, Person frame): Events · Chapters · Partnered with. A tab exists ONLY for a section
    this render draws — each one is gated on the SAME condition as its section below, so the bar can never point at
    nothing. "Partnered with" stays storyteller-only as shipped: `influenceVendors` is only ever read for a profile
    with chapters.
  */
  const hasEvents = listed.length > 0;
  const hasPartners = influenceVendors.length > 0;
  const sectionTabs: SectionTab[] = [
    ...(hasEvents ? [{ id: 'u-events', label: 'Events' }] : []),
    ...(hasChapters ? [{ id: 'u-chapters', label: 'Chapters' }] : []),
    ...(hasPartners ? [{ id: 'u-partnered', label: 'Partnered with' }] : []),
  ];

  /*
    🔢 "N EVENTS" COUNTS WHAT THE EVENTS SECTION DRAWS — `listed`, which is built only from `publicWebsiteEvents`
    (the public gate in lib/public-profile.ts: effectively-public AND a website-type event). Never a DB total, never a
    private or unlisted event. And NEVER "0 events": the events read swallows an error to [], so a refused read and an
    account with nothing public look the same here — the count prints only when there is something to count.
  */
  const publicEventCount = listed.length;
  const host = SITE_URL.replace(/^https?:\/\//, '').replace(/^www\./, '');

  return (
    <main className="uprof">
      <style>{UPROF_CSS}</style>

      {/* Audience view beacon — counts a genuinely-public profile view out of
          band (keeps this page ISR-cacheable). No-op on the owner-preview of a
          hidden profile (the RPC self-gates to public_profile_enabled). */}
      {enabled && hasPublicContent ? (
        <ViewBeacon kind="profile" id={user.user_id} />
      ) : null}

      <div className="uprof-inner">
        <ProfileBack />
        {isOwnerPreview ? (
          <div className="uprof-preview" role="status">
            Preview · your public profile is <strong>hidden</strong>. Turn it on in{' '}
            <Link href={`${routes.dashboard.profile.index()}#privacy`}>Profile &amp; settings › Privacy › Public profile</Link>{' '}
            to share it.
          </div>
        ) : null}
        {/* 🪪 THE ONE PROFILE HEADER, IN HOME'S SHAPE (owner 13 Nov 2026, "THREE PUBLIC PAGES APPROVED": the person
            page "simulates their Home, but what the public sees"). `layout="home"` is the row Home draws — the
            rounded-square photo with the frame's dot, the name, the address — with no pencils: this is the visitor's
            view. Follow + Share sit right under the counts. */}
        <ProfileHeader
          layout="home"
          photoSrc={photoSrc}
          photoStyle={pictureFrameStyle(readProfilePhotoFrame(user))}
          initials={initialsFor(heading)}
          heading={heading}
          // 🔒 F-W3-04/10/29: the address line is the handle the person CHOSE. With no slug the page is reached by the
          // account's public id (`/u/S89U-…`) — a machine handle, never printed as if it were their address.
          handle={user.slug ? `${host}/u/${canonicalSlug}` : null}
          relation={relation || null}
          badge={hasChapters ? <CreatorBadge size="md" /> : null}
          audience={
            hasPublicContent ? (
              <>
                  {/* "N events" — public events only, and only when there are some (see `publicEventCount`). */}
                  {publicEventCount > 0 ? (
                    <span className="uprof-stat" data-uprof-events-count="">
                      <strong>{formatAudienceCount(publicEventCount)}</strong>{' '}
                      {publicEventCount === 1 ? 'event' : 'events'}
                    </span>
                  ) : null}
                  {/* E6 — "N chapters". Presentation-only: `chapters` is already loaded above for the timeline, so
                      this adds ZERO reads, and it counts EXACTLY what the timeline below renders.

                      HONESTY GATE: `hasChapters` is the only gate, and a FAILED read
                      cannot reach it — fetchPublishedChapters swallows a Supabase
                      error to [], so a broken read renders no badge, no timeline and
                      no stat. There is no path where this prints "0 chapters". */}
                  {hasChapters ? (
                    <span className="uprof-stat">
                      <strong>{formatAudienceCount(chapters.length)}</strong>{' '}
                      {chapters.length === 1 ? 'chapter' : 'chapters'}
                    </span>
                  ) : null}
                  <span className="uprof-stat">
                    <strong>{formatAudienceCount(user.followers_count)}</strong>{' '}
                    {user.followers_count === 1 ? 'follower' : 'followers'}
                  </span>
                  <span className="uprof-stat">
                    <strong>{formatAudienceCount(user.profile_view_count)}</strong>{' '}
                    {user.profile_view_count === 1 ? 'view' : 'views'}
                  </span>
                  {/* PR-C — renders NOTHING at 0 (no fake influence). */}
                  {inquiriesDriven > 0 ? (
                    <span className="uprof-stat">
                      <strong>{formatAudienceCount(inquiriesDriven)}</strong>{' '}
                      {inquiriesDriven === 1 ? 'inquiry driven' : 'inquiries driven'}
                      {/* P3 tier band — a rendering of the SAME number, not a
                          second metric; hides at 0 alongside the line itself. */}
                      <CreatorTierChip
                        inquiriesDriven={inquiriesDriven}
                        className="uprof-tier-chip"
                      />
                    </span>
                  ) : null}
              </>
            ) : null
          }
          actions={
            hasPublicContent ? (
              <>
                {/* Follow — the client island renders only for a signed-in visitor viewing someone else's profile
                    (never self/signed-out). E6: the one-way note rides INSIDE the island (past its own render gate)
                    so it can never appear without the button. */}
                <FollowButton
                  followedUserId={user.user_id}
                  className="uprof-follow"
                  noteClassName="uprof-follow-note"
                />
                {/* Share doorway (#7c) — gated on the profile being a real public showcase: opted in AND has public
                    content. Never on the disabled owner-preview or the empty state. */}
                {enabled ? (
                  <ProfileShareButton
                    url={`${SITE_URL}/u/${canonicalSlug}`}
                    title={`${displayName} · Setnayan`}
                    label="Share"
                    ariaLabel="Share this page"
                    className="uprof-share"
                  />
                ) : null}
              </>
            ) : null
          }
          rule={false}
        />

        {/* 🤝 F-W3-06: they asked you — answer here, the same two answers People › Requests gives. */}
        {viewer?.answerConnectionId ? <ConnectionAnswer connectionId={viewer.answerConnectionId} name={shownName} /> : null}

        <SectionBar tabs={sectionTabs} />

        {/*
            ── EVENTS: COMING UP, THEN PAST (owner 2026-09-23: "split coming up from past"; folded into one section
            13 Nov 2026) ──
            He had noticed that an INVITATION and a MEMORY were drawn identically, so the halves read as different
            things: Coming up leads at full size; Past is quieter and smaller.

            "Is this over" is `isFinishedEvent` via `splitComingUpAndPast` —
            archived, multi-day and dateless already have ONE answer in this
            product. "Today" is Manila's, because a wedding is upcoming until it
            is over where it happens.

            A half renders ONLY when it has cards: a couple with nothing
            behind them must never meet an empty "Past" heading.
        */}
        {hasEvents ? (
          <section id="u-events" className="uprof-sec" aria-labelledby="u-events-h">
            <h2 id="u-events-h" className="uprof-lab">Events</h2>
            {comingUp.length > 0 ? (
              <div className="uprof-section">
                <h3 className="uprof-section-head">Coming up</h3>
                <ul className="uprof-grid">{comingUp.map(renderCelebration('coming-up'))}</ul>
              </div>
            ) : null}
            {pastEvents.length > 0 ? (
              <div className="uprof-section uprof-past">
                <h3 className="uprof-section-head">Past</h3>
                <ul className="uprof-grid">{pastShown.shown.map(renderCelebration('past'))}</ul>
                {/*
                    A PLAIN <details>, SO THE REST IS ONE TAP AND NO JAVASCRIPT.
                    This page is ISR-cached and the rest of it is server-rendered;
                    a client island to reveal six more memories would leave the
                    hidden ones out of the HTML a search engine or a reader-mode
                    sees. The cards are RENDERED either way — `details` only hides them.
                */}
                {pastShown.moreLabel ? (
                  <details className="uprof-more">
                    <summary className="uprof-more-btn">{pastShown.moreLabel}</summary>
                    <ul className="uprof-grid uprof-more-grid">
                      {pastEvents.slice(pastShown.shown.length).map(renderCelebration('past'))}
                    </ul>
                  </details>
                ) : null}
              </div>
            ) : null}
          </section>
        ) : hasChapters ? null : (
          knowsThem ? (
            <div className="uprof-empty" data-uprof-empty="known">
              <p className="uprof-empty-title">Nothing shared publicly yet</p>
              <p className="uprof-empty-sub">
                When {firstName} publishes an event, it shows here.
              </p>
            </div>
          ) : (
            <div className="uprof-empty">
              <p className="uprof-empty-title">Nothing public to show yet</p>
              <p className="uprof-empty-sub">
                When an event is published, it will appear here.
              </p>
            </div>
          )
        )}

        {/* "The days you were both there" — a per-VIEWER client island, for the
            same reason FollowButton is one: this page is ISR-cached, and an
            answer that differs per visitor must never enter that cache. It
            renders nothing for a signed-out visitor, nothing on your own
            profile, and nothing while the feature is off. The holder's name is
            passed ONLY where the page already prints it publicly, so the island
            can never become a name oracle for a hidden/empty profile. */}
        {/* ⚠ NOT `displayName` — that variable falls back to the literal
            "Events" when the account has no name set. Pass the REAL name or
            nothing; the island says "them" when it has nothing. */}
        <MutualDays
          profileUserId={user.user_id}
          profileName={hasPublicContent || knowsThem ? shownName : null}
        />

        {hasChapters ? (
          <section id="u-chapters" className="uprof-sec" aria-labelledby="u-chapters-h">
            <h2 id="u-chapters-h" className="uprof-lab">Chapters</h2>
            <WhoWasThereBand people={whoWasThere} />
            <ChapterTimeline
              chapters={chapters}
              eventDays={chapterEventDays}
              pictures={chapterPictures}
              slug={canonicalSlug}
            />
          </section>
        ) : null}

        {hasPartners ? (
          <CreatorInfluence vendors={influenceVendors} />
        ) : null}

        {/* Report path (#7c) + the house mark. Report is gated exactly as before — a real public showcase only —
            so a report target is never attached to a non-public profile. */}
        <footer className="uprof-foot">
          {enabled && hasPublicContent ? (
            <ReportPageButton
              targetType="user_profile"
              targetId={user.user_id}
              label="Report this page"
              className="uprof-report"
            />
          ) : null}
          <a href="https://www.setnayan.com" className="uprof-foot-link">
            Made with Setnayan
          </a>
        </footer>
      </div>
    </main>
  );
}

/**
 * The chapter's day, long form.
 *
 * 🪤 `new Date('2026-12-18')` IS MIDNIGHT UTC — the 17th anywhere west of
 * Greenwich — and this function used to do exactly that. It only ever received
 * a publish TIMESTAMP, where the hour absorbed the shift; it now also receives
 * the celebration's DATE, which is a bare calendar day and would have drifted
 * on the phone of every relative reading from abroad. `formatEventDate` builds
 * the date from its parts for precisely this reason (2026-08-04 sweep, 41 call
 * sites), so this delegates rather than repeating the mistake a third time.
 */
function formatChapterDate(iso: string | null): string | null {
  if (!iso) return null;
  return formatEventDate(iso.slice(0, 10), 'en-PH') || null;
}

// CP-3 — the published-chapter TIMELINE (reverse-chronological, a spine of
// dated cards; deliberately NOT a feed). Each card links to the chapter detail
// view at /u/[slug]/c/[public_id]. The embed itself is NOT mounted here — the
// timeline is lightweight cards; the sandboxed ChapterEmbedFrame lives on the
// detail page.
/**
 * WHO WAS THERE — the band the whole field is missing.
 *
 * 🔒 It renders ONLY people who ACCEPTED a named role (lib/who-was-there.ts).
 * An empty list renders nothing at all: a heading over no names would announce
 * an entourage that either does not exist or did not consent, and both are
 * worse than silence.
 *
 * ⚠ NO GUEST COUNT HERE, deliberately. "+ 42 guests" was in the drawing, and a
 * count is harmless — but it can only be measured from `guests`, and a failed
 * read of that table is indistinguishable from a wedding of nine people. A
 * number nobody can trust does not belong next to names that are true.
 */
function WhoWasThereBand({ people }: { people: WhoWasThere[] }) {
  if (people.length === 0) return null;
  return (
    <section className="uprof-who" aria-label="Who was there">
      <p className="uprof-who-h">Who was there</p>
      <ul className="uprof-who-l">
        {people.map((p) => (
          <li key={`${p.role}-${p.name}`} className="uprof-who-i">
            <span className="uprof-who-n">{p.name}</span>
            <span className="uprof-who-r">{p.role}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ChapterTimeline({
  chapters,
  eventDays,
  pictures,
  slug,
}: {
  chapters: PublicChapter[];
  /** event_id → the day it happened, for the chapters that name a celebration. */
  eventDays: Map<string, string>;
  /** chapter_id → its public-safe photograph. Absent = no picture, which is a
   *  smaller chapter rather than a broken one. */
  pictures: Map<string, ChapterPicture>;
  slug: string;
}) {
  // THE CHRONICLE — the year is the season, the chapter is the episode, and the
  // number restarts inside each year (owner 2026-08-20). The day comes from the
  // author's own answer, then the celebration it is attached to, then — last
  // resort — the publish date.
  //
  // Derived from PARSED DAYS, never from array position: the query orders
  // published_at DESC and Postgres DESC is NULLS FIRST, so `chapters[0]` can be
  // an undated row. Undated rows get no number and can never be "latest".
  const days = chapters.map((c) =>
    chronicleDay({
      happenedOn: c.happened_on,
      eventDate: c.event_id ? eventDays.get(c.event_id) ?? null : null,
      publishedAt: c.published_at,
    }),
  );
  const blocks = groupChronicleByYear(chapters, (_c, i) => days[i] ?? null);
  // The poster + "Latest" belong to the newest DATED chapter in the whole
  // timeline, which is the first entry of the first block that has a year.
  const newestIndex = blocks.find((b) => b.year !== null)?.entries[0]?.index ?? -1;
  const datedCount = days.filter((d) => d !== null).length;
  const showLatest = datedCount > 1;

  return (
    <section className="uprof-tl" aria-label="Chapters">
      {blocks.map((block) => {
        // 🔑 THE SIZE IS DERIVED, NEVER CHOSEN — and it now lives in the shared
        // tile (app/_components/scaled-tile.tsx) so every other surface can use
        // the same rule. This page was where it was born and was the only place
        // that could reach it.
        return (
          <div key={block.year ?? 'unplaced'} className="uprof-yr">
            {/* THE YEAR IS THE SEASON, and it is written as its own name.
                ⛔ NEVER as the words "Your year" — that is a DIFFERENT page one
                click away in the same menu, which looks FORWARD at what is
                coming; this looks back at what happened. Same words on two
                things is the failure the Event Hub vocabulary lock exists to
                prevent. */}
            {block.year ? (
              <p className="uprof-yr-mark">
                <span className="uprof-yr-n">{block.year}</span>
                <span aria-hidden className="uprof-yr-rule" />
                <span className="uprof-yr-c">
                  {block.entries.length === 1 ? '1 chapter' : `${block.entries.length} chapters`}
                </span>
              </p>
            ) : null}
            <ScaledTileList
              className="uprof-list"
              items={block.entries.map(({ item: c, index: i, number: n }) => {
                // The day the chapter is ABOUT — the celebration's when it has one.
                const date = formatChapterDate(days[i] ?? c.published_at);
                const pic = pictures.get(c.chapter_id) ?? null;
                return {
                  id: c.chapter_id,
                  href: `/u/${slug}/c/${c.public_id}`,
                  title: c.title,
                  kicker: [
                    n !== null ? `Chapter ${n}` : null,
                    CHAPTER_KIND_LABEL[c.kind],
                    date,
                    i === newestIndex && showLatest ? 'Latest' : null,
                  ]
                    .filter(Boolean)
                    .join(' · '),
                  // ONE SENTENCE, never an essay — the slot is built for
                  // somebody with two sentences and four hundred photographs.
                  excerpt: chapterExcerpt(c.body, 190),
                  imageUrl: pic?.url ?? null,
                  imageNote: pic && pic.count > 1 ? `${formatCount(pic.count)} photos` : null,
                  hasVideo: !!c.embed_url,
                  meta: date,
                  cue: c.embed_url ? 'Watch the chapter' : 'Read the chapter',
                };
              })}
            />
          </div>
        );
      })}
    </section>
  );
}

// Creator "influence" — partnered vendors (accepted discount collabs), an
// aggregate social-proof strip. Public + terms-free: it shows WHO the creator
// has partnered with (name/logo → the vendor's public page), never
// the discount terms or the offer graph. Bookings-driven ROI is P2/P3.
function CreatorInfluence({ vendors }: { vendors: CreatorInfluenceVendor[] }) {
  return (
    <section id="u-partnered" className="uprof-sec uprof-inf" aria-labelledby="u-partnered-h">
      <h2 id="u-partnered-h" className="uprof-lab">Partnered with</h2>
      <ul className="uprof-inf-list">
        {vendors.map((v) => (
          <li key={v.slug}>
            <ShopLink href={`${shopPath(v.slug)}`} className="uprof-inf-card">
              {v.logoUrl ? (
                <span className="uprof-inf-logo">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={v.logoUrl} alt="" loading="lazy" decoding="async" />
                </span>
              ) : (
                <span className="uprof-inf-logo uprof-inf-logo--blank" aria-hidden>
                  {v.name.charAt(0)}
                </span>
              )}
              <span className="uprof-inf-name">{v.name}</span>
            </ShopLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * A botanical sprig — the ornament the `botanical` STD theme earns on a
 * coloured sheet. Drawn twice per poster, the right one mirrored.
 *
 * ⚠ NO `<defs>` AND NO `<use>`, DELIBERATELY. The prototype defined the leaf
 * once and referenced it by id — and had to call the second copy `leaf2`
 * because two sprigs on one sheet already collided. A page renders up to
 * fourteen posters, so every id would repeat across the document and every
 * `<use href="#leaf">` would resolve to whichever one came first. The leaves
 * are identical, so the collision happens to look right, which is exactly what
 * makes it the kind of thing nobody finds. Five repeated paths cost nothing
 * and cannot collide.
 */
function PosterSprig({ side }: { side: 'l' | 'r' }) {
  const leaf = 'M0 0 C 5 -9, 16 -13, 26 -9 C 19 -1, 9 3, 0 0 Z';
  return (
    <svg
      className={`uprof-sprig uprof-sprig-${side}`}
      viewBox="0 0 150 130"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <g
        fill="rgba(255,255,255,.16)"
        stroke="#fff"
        strokeOpacity=".8"
        strokeWidth="1.2"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d="M10 120 Q 50 90 130 20" fill="none" />
        <path d={leaf} transform="translate(32.5 102.5) rotate(-100)" />
        <path d={leaf} transform="translate(54.1 84.9) rotate(20)" />
        <path d={leaf} transform="translate(78.9 64.1) rotate(-100)" />
        <path d={leaf} transform="translate(106.9 40.1) rotate(20)" />
        <path d={leaf} transform="translate(130 20) rotate(-40)" />
      </g>
    </svg>
  );
}

/*
  ⚠ THIS STRING MUST NEVER CONTAIN THE TEXT "<style" OR "</style" — NOT EVEN IN A CSS COMMENT.
  React's server renderer rewrites either one inside <style> children to a CSS escape (`<\73 tyle`), so the
  HTML no longer equals the string the client hydrates with: React error #418 (text) on EVERY load of every
  /u/<slug> page. That is exactly what this comment's old wording ("a second <style> block") did, measured
  on live /u/icecasa 2026-11-18 (6 of 6 loads). 🔒 lib/a-style-tag-never-names-a-style-tag.test.ts
*/
const UPROF_CSS = `
  /* "Days you were both there" — rendered by the MutualDays client island.
     The island is a separate file, so these classes are its only styling; keep
     them here with the rest of the page's CSS rather than shipping a second
     style block. */
  .uprof-md { margin-top: clamp(2.5rem, 6vw, 3.75rem); }
  .uprof-md-head {
    font-size: clamp(1.2rem, 3.5vw, 1.6rem);
    text-align: center;
    margin: 0 0 clamp(1.25rem, 3vw, 1.75rem);
    color: var(--m-ink);
  }
  .uprof-md-invite {
    max-width: 34rem;
    margin: 0 auto;
    text-align: center;
    font-size: 0.95rem;
    line-height: 1.65;
    color: color-mix(in srgb, var(--m-ink) 62%, transparent);
  }
  .uprof-md-list { list-style: none; margin: 0; padding: 0; }
  .uprof-md-item + .uprof-md-item { margin-top: 0.9rem; }
  .uprof-md-card {
    display: flex;
    align-items: center;
    gap: 0.9rem;
    padding: 0.95rem 1.1rem;
    border: 1px solid color-mix(in srgb, var(--m-ink) 12%, transparent);
    /* The same radius token as .uprof-empty, its actual neighbour in this
       column. ⚠ This comment used to point at .uprof-card, the event
       card — which the poster artwork replaced, and a poster rounds at 4px
       like a printed sheet. The token is still right; the reason given for it
       had stopped being true. */
    border-radius: var(--m-r-lg, 22px);
    background: color-mix(in srgb, #FFFFFF 60%, transparent);
    text-decoration: none;
    transition: background-color 200ms, border-color 200ms;
  }
  .uprof-md-card:hover {
    background: #FFFFFF;
    border-color: color-mix(in srgb, var(--m-ink) 22%, transparent);
  }
  .uprof-md-body { display: flex; flex-direction: column; gap: 0.2rem; min-width: 0; flex: 1; }
  .uprof-md-title { font-size: 1.02rem; color: var(--m-ink); }
  .uprof-md-meta {
    font-size: 0.82rem;
    color: color-mix(in srgb, var(--m-ink) 55%, transparent);
  }
  .uprof-md-chev {
    font-size: 1.35rem;
    line-height: 1;
    color: color-mix(in srgb, var(--m-ink) 35%, transparent);
  }

  .uprof-inf-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  /* The prototype's .partner pill: a 52-px soft pill, the shop's logo in a 40-px circle. Name and logo only —
     never the offer's terms. */
  .uprof-inf-card {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-height: 52px;
    padding: 6px 16px 6px 6px;
    border-radius: var(--m-r-full, 999px);
    background: var(--m-paper-2);
    text-decoration: none;
    color: var(--m-ink);
    transition: background-color .15s;
  }
  .uprof-inf-card:hover { background: var(--m-ivory); }
  .uprof-inf-logo {
    flex: 0 0 auto;
    width: 40px;
    height: 40px;
    border-radius: var(--m-r-full, 999px);
    overflow: hidden;
    background: var(--accent-soft, #EDEAE0);
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .uprof-inf-logo img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .uprof-inf-logo--blank {
    font-family: var(--font-mono-marketing), ui-monospace, monospace;
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--m-orange-2);
    text-transform: uppercase;
  }
  .uprof-inf-name {
    font-size: 0.92rem;
    font-weight: 600;
    color: var(--m-ink);
  }

  .uprof {
    min-height: 100dvh;
    background: var(--m-paper);
    color: var(--m-ink);
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: clamp(1rem, 4vw, 2.5rem) 16px clamp(2rem, 5vw, 3rem);
  }
  .uprof-inner { width: 100%; max-width: 760px; animation: uprof-in 240ms ease-out both; }
  /* Calm motion: ONE short fade as the page arrives (the prototype's .calm .fade), nothing on scroll. */
  @keyframes uprof-in { from { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .uprof-inner { animation: none; } }
  .uprof-back { display: flex; justify-content: flex-start; margin-bottom: 8px; }

  .uprof-preview {
    margin: 0 0 1.5rem;
    padding: 0.7rem 1rem;
    border: 1px solid var(--m-line);
    border-radius: var(--m-r-md, 14px);
    background: var(--m-ivory);
    color: var(--m-slate);
    font-size: 0.85rem;
    text-align: center;
  }

${PROFILE_HEADER_CSS}

  /* 🤝 F-W3-06 — Accept · Decline under the header, for a viewer a request waits on. */
  .uprof-answer {
    margin: 0 0 1.25rem;
    padding: 0.85rem 1rem;
    border: 1px solid var(--m-line);
    border-radius: var(--m-r-md, 14px);
    background: var(--m-ivory);
  }
  .uprof-answer-line { margin: 0 0 0.6rem; font-size: 0.95rem; color: var(--m-ink); }
  .uprof-answer-acts { display: flex; flex-wrap: wrap; gap: 8px; }
  .uprof-answer-error { margin: 0.5rem 0 0; font-size: 0.85rem; color: var(--m-mulberry-deep); }

  /* ── 🪪 THE PERSON PAGE IN HOME'S SHAPE (owner 13 Nov 2026, "THREE PUBLIC PAGES APPROVED"; prototype
     public_pages_three_2026-11-13, Person frame). The shared header draws layout="home"; these rules are the
     visitor's version of it: the name may wrap (Home's is one ellipsised line beside pencils), the counts are a
     plain row (not Home's section doors), and Follow + Share are the two buttons under them. */
  .uprof .uprof-head[data-layout='home'] { padding: 18px 0 16px; display: grid; gap: 12px; }
  .uprof .uprof-head[data-layout='home'] .uprof-hrow { gap: 16px; }
  .uprof .uprof-head[data-layout='home'] .uprof-name {
    font-size: 1.5rem;
    letter-spacing: -.015em;
    white-space: normal;
    overflow-wrap: anywhere;
  }
  @media (min-width: 900px) { .uprof .uprof-head[data-layout='home'] .uprof-name { font-size: 1.9rem; } }
  .uprof .uprof-head[data-layout='home'] .uprof-handle { white-space: normal; overflow-wrap: anywhere; margin-top: 4px; }
  .uprof .uprof-head[data-layout='home'] .uprof-relation,
  .uprof .uprof-head[data-layout='home'] .uprof-badge-row,
  .uprof .uprof-head[data-layout='home'] .uprof-audience { margin: 0; justify-content: flex-start; }
  .uprof .uprof-head[data-layout='home'] .uprof-audience { gap: 4px 14px; }
  .uprof .uprof-head[data-layout='home'] .uprof-relation { justify-self: start; }
  .uprof .uprof-stat { font-size: 0.92rem; }
  .uprof .uprof-head[data-layout='home'] .uprof-actions { margin: 0; flex-wrap: wrap; }
  .uprof .uprof-follow,
  .uprof .uprof-share {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 46px;
    margin: 0;
    padding: 0 18px;
    border-radius: var(--m-r-full, 999px);
    font-size: 0.95rem;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
    transition: transform .18s cubic-bezier(.2,.8,.2,1), background-color .15s, color .15s;
  }
  .uprof .uprof-follow {
    order: 1;
    border: 1px solid var(--m-ink);
    background: var(--m-ink);
    color: var(--m-paper, #fff);
  }
  .uprof .uprof-follow[data-following='1'] {
    background: var(--m-paper, #fff);
    color: var(--m-ink);
    border-color: var(--m-line);
  }
  .uprof .uprof-share {
    order: 2;
    border: 1px solid var(--m-line);
    background: var(--m-paper, #fff);
    color: var(--m-ink);
  }
  .uprof .uprof-follow:active,
  .uprof .uprof-share:active { transform: scale(.98); }
  .uprof .uprof-follow:hover { transform: none; }
  /* The one-way note: its own line under both buttons, left-aligned like the rest of the header. */
  .uprof .uprof-follow-note { order: 3; text-align: left; margin: 2px 0 0; font-size: 0.86rem; }
  @media (prefers-reduced-motion: reduce) {
    .uprof .uprof-follow, .uprof .uprof-share { transition: none; }
    .uprof .uprof-follow:active, .uprof .uprof-share:active { transform: none; }
  }

  /* ── 🧭 THE SECTION BAR — sticky under the header, one tap to each section, the current one underlined, ↑ Top at
     its right edge. /u is not a NAV_ROUTE, so nothing else is pinned above it. */
  .uprof-bar-nav {
    position: sticky;
    top: 0;
    z-index: 20;
    display: flex;
    align-items: center;
    gap: 4px;
    margin: 0 -16px;
    padding: 0 12px;
    border-bottom: 1px solid var(--m-line);
    overflow-x: auto;
    scrollbar-width: none;
    background: color-mix(in srgb, var(--m-paper, #fff) 94%, transparent);
    -webkit-backdrop-filter: blur(10px);
    backdrop-filter: blur(10px);
  }
  .uprof-bar-nav::-webkit-scrollbar { display: none; }
  .uprof-bar-nav a {
    display: inline-flex;
    align-items: center;
    min-height: 46px;
    padding: 0 14px;
    font-weight: 600;
    font-size: 0.92rem;
    color: var(--m-slate-2);
    text-decoration: none;
    border-bottom: 2px solid transparent;
    white-space: nowrap;
  }
  .uprof-bar-nav a[aria-current] { color: var(--m-ink); border-bottom-color: rgb(var(--color-terracotta)); }
  .uprof-totop {
    position: sticky;
    right: 0;
    margin-left: auto;
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 46px;
    padding: 0 12px 0 18px;
    border: 0;
    background: linear-gradient(to right, transparent, var(--m-paper, #fff) 14px);
    font: 700 .64rem var(--font-mono-marketing), ui-monospace, monospace;
    letter-spacing: .12em;
    text-transform: uppercase;
    color: var(--m-slate-2);
    white-space: nowrap;
    cursor: pointer;
  }

  /* ── THE SECTIONS — one rule between each, the label in small mono capitals behind a short accent line. */
  .uprof-sec {
    padding: 30px 0;
    border-top: 1px solid var(--m-line);
    display: grid;
    gap: 14px;
    scroll-margin-top: 56px;
  }
  .uprof-bar-nav + .uprof-sec { border-top: 0; }
  @media (min-width: 900px) { .uprof-sec { padding: 38px 0; } }
  .uprof-lab {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 0;
    font: 700 .7rem var(--font-mono-marketing), ui-monospace, monospace;
    letter-spacing: .18em;
    text-transform: uppercase;
    color: var(--m-slate-2);
  }
  .uprof-lab::before { content: ""; flex: none; width: 34px; height: 2px; background: rgb(var(--color-terracotta)); }
  /* ── COMING UP vs PAST ──────────────────────────────────────────────────
     His complaint was that an invitation and a memory were drawn identically,
     so the DIFFERENCE lives here, at section level, rather than in a second
     copy of the card. Coming up keeps full weight and leads. Past is smaller,
     quieter and set back — still legible, never greyed into unreadability:
     the title keeps its ink colour and only the surrounding weight changes,
     because a memory should be calm, not hard to read. */
  .uprof-more { margin-top: 0.9rem; }
  .uprof-more-btn {
    display: inline-flex;
    align-items: center;
    cursor: pointer;
    list-style: none;
    font-size: 0.82rem;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--m-slate-2);
    padding: 0.55rem 1rem;
    border: 1px solid var(--m-line);
    border-radius: var(--m-r-full, 999px);
  }
  .uprof-more-btn::-webkit-details-marker { display: none; }
  .uprof-more-btn:hover { color: var(--m-ink); border-color: var(--m-orange); }
  .uprof-more[open] .uprof-more-btn { margin-bottom: 1.1rem; }
  .uprof-more-grid { margin-top: 0; }

  .uprof-section { margin: 0; }
  .uprof-section + .uprof-section { margin-top: 1.25rem; }
  .uprof-section-head {
    font-size: 0.9rem;
    font-weight: 400;
    color: var(--m-slate-2);
    margin: 0 0 0.75rem;
  }
  .uprof-past .uprof-section-head { color: var(--m-slate-3, #8A857B); }

  /* ──────────────────────────────────────────────────────────────────────
     THE WALL. Translated from the approved prototype, FABLE3 2026-09-23.

     Every size inside a poster is in cqw against the poster's own width, so
     the whole composition scales as a printed object. It is NOT responsive
     typography: nothing here reads the viewport, only the sheet.
     ────────────────────────────────────────────────────────────────────── */
  .uprof-grid {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: 1fr;
    gap: 1.4rem;
  }
  @media (min-width: 600px) { .uprof-grid { grid-template-columns: repeat(2, 1fr); gap: 1.3rem; } }
  @media (min-width: 1000px) { .uprof-grid { grid-template-columns: repeat(3, 1fr); gap: 1.4rem; } }

  /* Past is quieter and smaller — the SECTION carries the difference, which is
     the whole point of the split. Note this is a fixed treatment: the posters
     do not shrink further as the shelf grows, because a memory that shrinks to
     fit more memories is a list of rows again.

     ⚠ A FLOOR, NOT A COLUMN COUNT, AND THE DIFFERENCE IS THE WHOLE RULE. This
     was four fixed columns for one render, and at that width the composition
     came apart: the type floors are absolute (max(16px, 5.2cqw) and friends,
     the prototype's own), so below roughly 210cqw the date stops scaling with
     the sheet and starts overflowing it. "20 August 2026" wrapped out of the
     frame on a Movie Night memory. auto-fill with a minimum means the shelf
     drops a column instead of breaking a poster. */
  @media (min-width: 600px) {
    .uprof-past .uprof-grid { grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); }
  }

  .uprof-poster {
    position: relative;
    display: block;
    text-decoration: none;
    color: inherit;
    aspect-ratio: 3 / 4;
    overflow: hidden;
    border-radius: var(--m-r-xs, 4px);
    container-type: inline-size;
    box-shadow: 0 1px 0 rgba(44,42,41,.05), 0 20px 44px -26px rgba(44,42,41,.55);
    transition: transform .18s ease, box-shadow .18s ease;

    /* ⚠ THE DEFAULT THEME'S FACE IS A GROTESQUE ON THIS PAGE, AND THAT IS NOT
       WHAT THE COUPLE PICKED. STD_THEMES maps the default theme to
       font-display because on the couple's OWN site — inside .sn-editorial
       — that variable is Cormorant, the editorial serif they chose their
       Save-the-Date in. The 2026-07-12 reskin repointed --font-display at
       Hanken Grotesk at :root, so the SAME class outside that scope renders
       their wedding name in a sans. The prototype's whole composition is set
       in a serif, and Maria & Jose would have printed in a UI face.

       So the poster remaps the one variable for ITSELF, the same way
       .sn-editorial does for the guest tree — no root change, no new class
       on the page, and nothing leaks past this element. Every other themed
       face (font-playfair · font-caslon · font-vidaloka · font-script)
       already points at its own loaded font and is untouched.

       ⛔ Do NOT "fix" this by hard-coding a family in the name rules — that
       flattens all five themes back to one face, which is the defect
       resolveCelebrationIdentity exists to prevent. */
    --font-display: var(--font-editorial-display, var(--font-hanken));
  }
  .uprof-poster:hover {
    transform: translateY(-4px);
    box-shadow: 0 30px 54px -26px rgba(44,42,41,.6);
  }
  .uprof-poster:focus-visible { outline: 3px solid var(--sn-gold-500, #A9834B); outline-offset: 4px; }
  @media (prefers-reduced-motion: reduce) {
    .uprof-poster, .uprof-poster:hover { transition: none; transform: none; }
  }
  .uprof-poster h3 { margin: 0; font-weight: inherit; }
  .uprof-pframe { position: absolute; inset: 14px; pointer-events: none; }
  .uprof-pframe::after { content: ""; position: absolute; inset: 4px; }

  /* The kind chip: the event's kind (and, coming up, its status) in a dark pill at the top-left — the
     prototype's .cover .kind. Real text, first in reading order; never a date. */
  .uprof-kind {
    position: absolute; left: 12px; top: 12px; z-index: 4; pointer-events: none;
    max-width: calc(100% - 24px);
    padding: 5px 9px;
    border-radius: var(--m-r-full, 999px);
    background: rgba(23,22,15,.62);
    color: #FBFAF7;
    font: 700 .6rem/1.2 var(--font-mono-marketing), ui-monospace, monospace;
    letter-spacing: .12em;
    text-transform: uppercase;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }

  /* ⛔ NO font-family IN THE NAME RULES. The event's own Save-the-Date
     typeface arrives as a utility class on this element (owner: "keep the
     typeface"), and a font-family here would out-specify it and flatten every
     event back to one face — which is the exact defect the typeface was
     added to fix. The date line below is deliberately house serif. */
  .uprof-names { line-height: 1; letter-spacing: -.005em; display: block; }
  .uprof-nm { display: block; }
  .uprof-amp { display: block; font-style: italic; }
  .uprof-amp-in { font-style: italic; }
  .uprof-rule { display: block; height: 1px; margin-left: auto; margin-right: auto; }

  /* ── the moon: an accent that cannot carry a letter ─────────────────────
     Measured, not chosen: white on his gold is 3.90 and ink on it is 3.66, so
     the sheet carries NEITHER. The art gives the words their own white ground
     rather than nudging his colour until it passes. */
  .uprof-poster[data-sheet="moon"] {
    background:
      linear-gradient(160deg, rgba(255,255,255,.16) 0%, rgba(255,255,255,0) 46%, rgba(0,0,0,.14) 100%),
      var(--uprof-accent, #9b7e00);
  }
  .uprof-poster[data-sheet="moon"] .uprof-pframe { border: 1px solid rgba(255,255,255,.6); }
  .uprof-poster[data-sheet="moon"] .uprof-pframe::after { border: 1px solid rgba(255,255,255,.26); }
  .uprof-moon {
    position: absolute; left: 50%; top: 12cqw; transform: translateX(-50%);
    width: 78cqw; aspect-ratio: 1; border-radius: 50%;
    background: var(--m-paper);
    color: var(--m-ink);
    display: grid; place-items: center; text-align: center; padding: 8cqw;
    box-shadow: 0 0 0 6px rgba(255,255,255,.24), 0 26px 44px -22px rgba(0,0,0,.5);
  }
  .uprof-moon::before {
    content: ""; position: absolute; inset: 8px; border-radius: 50%;
    border: 1px solid var(--sn-gold-300, #CBA766); pointer-events: none;
  }
  .uprof-moon-in { display: block; }
  .uprof-moon .uprof-names { font-size: 13.5cqw; }
  .uprof-moon .uprof-names[data-step="md"] { font-size: 10.5cqw; }
  .uprof-moon .uprof-names[data-step="sm"] { font-size: 8cqw; }
  .uprof-moon .uprof-amp { font-size: 8cqw; color: var(--sn-gold-800, #5C4726); margin: 1.2cqw 0; }
  .uprof-moon .uprof-rule {
    width: 34%; background: var(--sn-gold-300, #CBA766);
    margin-top: 4.5cqw; margin-bottom: 3cqw;
  }
  .uprof-thread {
    position: absolute; left: 0; right: 0; top: 111cqw;
    display: flex; justify-content: center; align-items: center; gap: 8px;
  }
  .uprof-thread i { width: 6px; height: 6px; background: #fff; transform: rotate(45deg); }
  .uprof-thread b { width: 22cqw; height: 1px; background: rgba(255,255,255,.85); }

  /* ── the coloured sheet: an accent that CAN carry white ─────────────────
     White on his wine is 7.67, so the type sits straight on the ground. */
  .uprof-poster[data-sheet="sheet"] {
    background:
      radial-gradient(120% 70% at 50% 22%, rgba(255,255,255,.10), rgba(255,255,255,0) 60%),
      linear-gradient(180deg, rgba(0,0,0,0) 42%, rgba(0,0,0,.24) 100%),
      var(--uprof-accent, #9a244f);
    color: #fff;
  }
  .uprof-poster[data-sheet="sheet"] .uprof-pframe { border: 1px solid rgba(255,255,255,.3); }
  .uprof-poster[data-sheet="sheet"] .uprof-pframe::after { border: 1px solid rgba(255,255,255,.12); }
  .uprof-capiz {
    position: absolute; inset: 0; opacity: .9;
    background-image:
      radial-gradient(circle at 50% 50%, rgba(255,255,255,.14), rgba(255,255,255,0) 66%),
      linear-gradient(rgba(255,255,255,.18) 1px, transparent 1px),
      linear-gradient(90deg, rgba(255,255,255,.18) 1px, transparent 1px);
    background-size: 11cqw 11cqw;
    -webkit-mask-image: linear-gradient(180deg, #000 0 44%, rgba(0,0,0,0) 70%);
    mask-image: linear-gradient(180deg, #000 0 44%, rgba(0,0,0,0) 70%);
  }
  .uprof-sprig { position: absolute; width: 44cqw; height: 38cqw; }
  .uprof-sprig-l { left: -3cqw; top: 26cqw; }
  .uprof-sprig-r { right: -3cqw; top: 26cqw; transform: scaleX(-1); }
  /* The veil fades the accent back INTO itself behind the monogram. The
     transparent end is the same colour at zero alpha, never the CSS-wide
     "transparent" keyword, which some engines interpolate through transparent-black and leave
     a grey halo around the mark. */
  .uprof-veil {
    position: absolute; left: 50%; top: 44cqw; transform: translate(-50%, -50%);
    width: 78cqw; aspect-ratio: 1; border-radius: 50%;
    background: radial-gradient(circle at 50% 50%,
      var(--uprof-accent, #9a244f) 0 36%,
      color-mix(in srgb, var(--uprof-accent, #9a244f), transparent 100%) 70%);
  }
  .uprof-mono {
    position: absolute; left: 0; right: 0; top: 44cqw; transform: translateY(-50%);
    text-align: center; color: #fff;
    font-size: 34cqw; line-height: 1; letter-spacing: .02em;
  }
  .uprof-mono i { font-style: italic; font-size: .6em; position: relative; top: -.06em; margin: 0 .03em; }
  .uprof-txt { position: absolute; left: 8cqw; right: 8cqw; bottom: 14cqw; text-align: center; }
  .uprof-txt .uprof-names { font-size: 10.5cqw; line-height: 1.06; }
  .uprof-txt .uprof-names[data-step="md"] { font-size: 8.5cqw; }
  .uprof-txt .uprof-names[data-step="sm"] { font-size: 7cqw; }
  .uprof-txt .uprof-amp-in { color: var(--sn-gold-100, #F3ECDF); }
  .uprof-txt .uprof-rule {
    width: 28%; background: rgba(255,255,255,.75);
    margin-top: 3.6cqw; margin-bottom: 3cqw;
  }
  .uprof-credits {
    position: absolute; left: 0; right: 0; bottom: 4.4cqw; text-align: center;
    font-size: max(10.5px, 2.7cqw); letter-spacing: .32em;
    text-transform: uppercase; color: #fff;
  }

  /* ── the photograph: the couple's own hero ──────────────────────────────
     Owner ruled 2026-09-23, asked in plain terms: a real photo is DARKENED
     behind the words, never covered by the white moon. The moon is a
     colour-legibility device and a photograph has no single colour to measure;
     a scrim works on any picture, which is why it is the one used here. */
  .uprof-poster[data-sheet="photograph"] { background: var(--m-ink); color: #fff; }
  .uprof-pimg {
    position: absolute; inset: 0; width: 100%; height: 100%;
    object-fit: cover; display: block;
  }
  .uprof-scrim {
    position: absolute; inset: 0;
    background: linear-gradient(180deg,
      rgba(0,0,0,.34) 0%, rgba(0,0,0,.12) 34%, rgba(0,0,0,.62) 78%, rgba(0,0,0,.78) 100%);
  }
  .uprof-poster[data-sheet="photograph"] .uprof-pframe { border: 1px solid rgba(255,255,255,.34); }
  .uprof-poster[data-sheet="photograph"] .uprof-pframe::after { border: 1px solid rgba(255,255,255,.14); }
  .uprof-poster[data-sheet="photograph"] .uprof-txt { text-shadow: 0 1px 14px rgba(0,0,0,.5); }

  /* ── the letterpress playbill: no accent at all ─────────────────────────
     Plainness as intent, not a failure to find a colour. Six prod weddings
     land here, so this is the commonest sheet and it has to look as finished
     as the other three. */
  .uprof-poster[data-sheet="letterpress"] {
    background:
      repeating-linear-gradient(45deg, rgba(44,42,41,.035) 0 1px, transparent 1px 7px),
      var(--m-paper-2);
    color: var(--m-ink);
    outline: 1px solid var(--m-line);
    outline-offset: -1px;
  }
  .uprof-poster[data-sheet="letterpress"] .uprof-pframe { border: 3px solid var(--m-ink); }
  .uprof-poster[data-sheet="letterpress"] .uprof-pframe::after { border: 1px solid var(--m-ink); }
  .uprof-bill {
    position: absolute; inset: 18px;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    text-align: center; padding: 5cqw;
  }
  .uprof-orn { display: flex; align-items: center; gap: 2cqw; }
  .uprof-orn i { width: 6px; height: 6px; background: var(--m-ink); transform: rotate(45deg); }
  .uprof-orn b { width: 14cqw; height: 1px; background: var(--m-ink); }
  .uprof-bill .uprof-names {
    font-weight: 700; line-height: .92; letter-spacing: .02em; text-transform: uppercase;
    margin: 5cqw 0 4.5cqw;
    text-shadow: 0 1px 0 rgba(255,255,255,.75);
    font-size: 19cqw;
  }
  /* The step is the title's own length, measured in the words module — a
     six-word name set at 19cqw runs off the sheet. */
  .uprof-bill .uprof-names[data-step="lg"] { font-size: 14cqw; }
  .uprof-bill .uprof-names[data-step="md"] { font-size: 10cqw; }
  .uprof-bill .uprof-names[data-step="sm"] { font-size: 7.5cqw; }
  .uprof-bill .uprof-amp { font-size: .55em; font-weight: 400; margin: .12em 0; }
  .uprof-bar {
    width: 100%; height: 7px;
    border-top: 3px solid var(--m-ink);
    border-bottom: 1px solid var(--m-ink);
  }

  .uprof-empty {
    text-align: center;
    border: 1px dashed var(--m-line);
    border-radius: var(--m-r-lg, 22px);
    padding: 2.75rem 1.5rem;
    background: #fff;
  }
  .uprof-empty-title { margin: 0; font-size: 1.05rem; font-weight: 600; color: var(--m-ink); }
  .uprof-empty-sub { margin: 0.5rem 0 0; font-size: 0.9rem; color: var(--m-slate-2); }

  /* ── WHO WAS THERE ────────────────────────────────────────────────────
     The warm band, and the one thing measured nowhere else in the category:
     every competitor's couple page names exactly two people. Clay ground so the
     page is not one long stretch of cream — the research bride read the
     all-cream draft as a memorial page. */
  .uprof-who {
    background: #A8421C; color: #FCEFE3;
    margin: clamp(1.6rem, 5vw, 2.4rem) 0 0;
    padding: 1.05rem clamp(1rem, 4vw, 1.6rem) 1.15rem;
    border-radius: var(--m-r-md);
  }
  .uprof-who-h {
    margin: 0 0 0.75rem; font-size: 0.66rem; font-weight: 600;
    letter-spacing: 0.2em; text-transform: uppercase; opacity: 0.92;
  }
  .uprof-who-l {
    list-style: none; margin: 0; padding: 0;
    display: flex; flex-wrap: wrap; gap: 0.5rem 1.6rem;
  }
  .uprof-who-i { min-width: 0; }
  .uprof-who-n {
    display: block; font-family: var(--font-editorial-display), Georgia, serif;
    font-size: 1.02rem; line-height: 1.2;
  }
  .uprof-who-r {
    display: block; font-size: 0.62rem; letter-spacing: 0.14em;
    text-transform: uppercase; opacity: 0.7; margin-top: 0.1rem;
  }

  /* ── THE CHRONICLE, AT THREE SIZES ────────────────────────────────────
     Scale carries meaning: the chapter with a photograph AND writing takes the
     width, the one with either takes a strip, the one with neither takes a
     line. Derived in lib/chapter-weight.ts, never art-directed — the two
     publications measured with the least per-item authoring both abandoned
     variation entirely rather than decide it by hand.
     Measured against the field: Zola ships 1,618 designs and two layouts;
     Appy Couple's "Stories" is six identical polaroids. Nobody varies. */
  .uprof-yr { max-width: 660px; margin: 0; }
  .uprof-yr-mark {
    display: flex; align-items: center; gap: 12px;
    margin: clamp(1.9rem, 5vw, 2.6rem) 0 1.05rem;
  }
  .uprof-yr-n {
    font-family: var(--font-sans, system-ui), sans-serif;
    font-size: 0.82rem; font-weight: 700; letter-spacing: 0.17em;
    text-transform: uppercase; color: #C24E25;
  }
  .uprof-yr-rule { height: 2px; border-radius: var(--m-r-xs); flex: 1; background: var(--m-line); }
  .uprof-yr-c {
    font-size: 0.68rem; letter-spacing: 0.12em; text-transform: uppercase;
    color: var(--m-slate-2);
  }
  .uprof-list { list-style: none; margin: 0; padding: 0; }


  /* THE LEAD */

  /* MEDIUM */

  /* A LINE */

  /* ⛔ THE OLD SPINE IS RETIRED. It gave every chapter the same dot, the same
     card and the same width — the listing shape the owner rejected. Its rules
     are deleted rather than left to rot, so nothing can quietly fall back to
     them. */

  /* CP-3 chapter timeline — a spine of dated cards (not a feed). */
  .uprof-tl { margin: 0; }
  /* THE YEAR — the season heading. It sits ON the spine, so a reader scrolling
     back through a life passes a year the way they pass a chapter break in a
     book. Deliberately quiet: it is furniture, not a title. */
  /* E5 — padding + gap moved to the card body so the latest chapter's
     poster can run full-bleed to the card's rounded edge. EVERY card now wraps
     its text in the body span (poster or not), so the two must never be edited
     apart. overflow:hidden is what clips the poster to the radius. */
  /* Scrim pill. Cream on rgba(44,42,41,.75) composited over the WORST case (a
     pure-white thumbnail) measures 6.20:1 — clears AA with room. */


  /* The prototype's .foot: one quiet column — Report this page, then the house mark. */
  .uprof-foot {
    margin-top: 0;
    padding: 26px 0 8px;
    border-top: 1px solid var(--m-line);
    display: grid;
    gap: 6px;
    justify-items: center;
    text-align: center;
  }
  .uprof-foot-link {
    font-family: var(--font-mono-marketing), ui-monospace, monospace;
    font-size: 0.66rem;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--m-slate-2);
    text-decoration: none;
    border-bottom: 1px solid transparent;
    transition: color .15s, border-color .15s;
  }
  .uprof-foot-link:hover { color: var(--m-ink); border-color: var(--m-orange); }
`;
