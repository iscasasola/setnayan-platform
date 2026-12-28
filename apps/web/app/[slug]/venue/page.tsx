import { RoomFooter } from '../_components/room-footer';
import { RoomSavedMark } from '../_components/room-saved-mark';
import { loadRoomLinks } from '../_lib/room-links.server';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { resolveProfile, surfaceEnabled } from '@/lib/event-type-profile';
import { createAdminClient } from '@/lib/supabase/admin';
import { canViewSlugEvent } from '@/lib/slug-access';
import { withBoothShopFacts, withSerpentineSides, withVenueParts } from './_lib/venue-scene-joins.server';
import { GuestVenueLoader } from './_components/guest-venue-loader';
import { guestAvatarsEnabled } from '@/lib/venue-avatars';
import { sanitizeRolePalette } from '@/lib/mood-board';
import { displayUrlForGuestPhoto, displayUrlForStoredAsset } from '@/lib/uploads';
import { resolveBoothStudioContent } from '@/lib/booth-studio';
import type { VenueScene } from './_components/guest-venue-3d';
import { knownEventDay } from '@/lib/event-date-words';
import { withDayNote } from '../_lib/day-words';
import { venueNotPostedWords } from './_lib/venue-not-posted';
import { EVENT_CLOCK_COLUMNS, theDayIsOverAt } from '@/lib/event-clock';
import { theDayFor } from '@/lib/event-clock.server';
import { withYourTableName } from '@/lib/venue-your-table';
import { readShownTableNames } from '@/lib/table-auto-name.server';
import { wholeSlug } from '@/lib/whole-slug';

const VENUE_PAGE_EVENT_COLUMNS =
  `event_id, event_type, role_palette, slug, landing_page_visibility, ${EVENT_CLOCK_COLUMNS}` as const;

// Guest-facing 3D venue explorer (owner 2026-06-26, Sims-style). Public, no
// session: a guest opens this from their invite (the `?t=` personal token
// surfaces their own seat) or directly. All data + privacy scoping lives in the
// SECURITY DEFINER public_venue_scene() RPC — this page just calls it and hands
// the result to the WebGL scene. force-dynamic: the token + scene are per-request.
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Explore the venue' };

export default async function VenuePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const { slug } = await params;
  const { t } = await searchParams;
  const token = (t ?? '').trim() || null;

  const admin = createAdminClient();
  const [{ data, error }, paletteRow] = await Promise.all([
    admin.rpc('public_venue_scene', { p_slug: wholeSlug(slug), p_token: token }),
    // `.ilike` like the main page and the other guest sub-routes — `.eq` made
    // `/Cale-Ice/venue` a dead end while `/Cale-Ice` opened fine.
    admin
      .from('events')
      // `event_date` joins the row that was ALREADY being read — the room strip
      // needs it to know whether the live hub's window is open. One more column
      // on an existing query, not a second round trip.
      // 🕯 + the clock's own columns (`EVENT_CLOCK_COLUMNS`: `event_date`, the LAST day, the venue's coordinates): the
      // "no room plan" plate asks whether The Day has closed, and a several-day event closes after its last day.
      .select(VENUE_PAGE_EVENT_COLUMNS)
      .ilike('slug', wholeSlug(slug))
      .maybeSingle(),
  ]);
  // THE ONE CHECK THIS PAGE NEVER MADE: DOES THE EVENT EXIST?
  //
  // `public_venue_scene` returns `{"published": false}` — no error — when NO
  // EVENT MATCHES THE SLUG. So a mistyped address, or an old link, fell into
  // the same plate as a real event whose plan is not up yet, and a stranger was
  // told that a specific couple had not posted their seating plan for a couple
  // who does not exist. The "back to the wedding" button under it then
  // dead-ended on a 404. This is the only guest sub-route with no existence
  // check — seat, find-seat, find-my-table, hub, recap, pabuya and print all
  // call notFound().
  //
  // The row that answers it was already being read for the palette.
  if (paletteRow.error) {
    // Same rule as the rest of the guest site: a failed read is NOT a missing
    // event. Saying "no such wedding" because a query stumbled is the lie.
    throw new Error(`venue: could not read the event for "${slug}": ${paletteRow.error.message}`);
  }
  if (!paletteRow.data) notFound();

  // 🪑 THE 3D WALK IS A SEAT ROOM (owner 2026-08-28, "only its own rooms").
  //
  // Prod's `public_venue_scene` ALREADY refuses an event whose profile lacks
  // 'seating' — verified by reading the live function body, not a migration —
  // but it refuses by answering `{published: false}`, which this page draws as
  // the "plan not posted yet" plate. For a kind that will NEVER have a floor
  // plan that plate is a promise it can never keep, and the approved grid's own
  // rule is ABSENT, NEVER GREYED (§ D rule 2). So the refusal is made explicit
  // here, ahead of the plate.
  //
  // 🔑 This is deliberately NOT a second copy of the RPC's rule — it reads the
  // SAME surface from the SAME profile. If it ever disagrees with the RPC, the
  // RPC still wins and the guest sees the plate; this only ever makes the
  // refusal cleaner, never more permissive.
  //
  // ⚠ NO `?? 'wedding'` HERE. Defaulting an unknown type to a wedding is the
  // disease `s13-is-finished.test.ts` bills for, and it would be wrong twice
  // over: it would hand a wedding's rooms to an event whose type we could not
  // read. An empty string matches no profile row and degrades to
  // GENERIC_PROFILE, which ENABLES seating — so an unreadable event keeps its
  // room. FAIL OPEN: only a stored row that says "no seating" closes this door.
  const venueEventType =
    (paletteRow.data as { event_type?: string | null }).event_type ?? '';
  if (!surfaceEnabled(await resolveProfile(venueEventType), 'seating')) {
    notFound();
  }

  // 🚨 THE GATE THIS PAGE'S OWN COMMENTS CLAIMED AND NOBODY HAD WRITTEN.
  //
  // The header says "All data + privacy scoping lives in the SECURITY DEFINER
  // public_venue_scene() RPC", and the note further down says this page
  // "refuses a stranger on a private event". Read out of production by the
  // object, that routine's only conditions are the address, whether the event
  // type allows seating, and whether the plan is PUBLISHED. The event's
  // visibility appears NOWHERE in it, and appeared nowhere here either.
  //
  // So a couple who set their celebration to private — and whom our own lock
  // screen promises that only their guests and hosts can see it — published a
  // seating plan and served the room, the tables, the booths and which seats
  // are taken to anyone holding the address. Guest NAMES and photos still
  // required a valid personal token, so this was the layout and the occupancy,
  // not the guest list. Measured 2026-08-20: nothing was exposed, because the
  // only two events with a published plan are both public. It was a trap
  // waiting for the first private event to publish one.
  //
  // 🔑 A SENTENCE IS NOT A MECHANISM — and this file carried two of them,
  // one of which pointed confidently at a different layer.
  //
  // The gate is the SHIPPED one: `canViewSlugEvent`, the same call the
  // money-gift page and find-seat already make, redirecting to the event's own
  // page exactly as find-seat does — so a guest who has not yet redeemed lands
  // where the lock screen tells them how to get in, rather than on a dead end.
  if (
    !(await canViewSlugEvent(
      (paletteRow.data as { event_id: string }).event_id,
      (paletteRow.data as { landing_page_visibility?: string | null }).landing_page_visibility,
    ))
  ) {
    redirect(`/${slug}`);
  }

  const rolePalette = sanitizeRolePalette(paletteRow.data?.role_palette ?? null);
  let scene = data ? ({ ...(data as object), rolePalette } as VenueScene) : null;
  // Event UUID (top-scope) — the shared-room channel scope for the 3D walk, and
  // the booth-slug join below.
  const eventId = (paletteRow.data as { event_id?: string } | null)?.event_id ?? null;

  // The other rooms this event has. EARNED: this page refuses a stranger on a
  // private event above, the same gate the money-gift page applies — which is
  // now TRUE. It said so for months while no such check existed anywhere in
  // this file or in the routine it delegates to.
  const eventRow = paletteRow.data as {
    event_id: string;
    slug: string | null;
    event_type: string | null;
    event_date: string | null;
    event_date_precision: string | null;
  };
  // The guest's own table by its NAME (the RPC sends only the public id), read beside the room links so
  // the page makes no extra round trip. The live-refresh route makes the same join.
  const [roomLinks, named] = await Promise.all([
    loadRoomLinks({
      event: eventRow,
      current: 'venue',
      guestToken: token,
      pabuyaViewerAllowed: true,
    }),
    scene ? withYourTableName(admin, scene, readShownTableNames) : Promise.resolve(scene),
  ]);
  scene = named;

  // The RPC returns guest photos as RAW stored refs (r2:// or bare URL) — the
  // client can't resolve an r2:// ref, so we do it HERE. Mirrors the 3D-demo
  // resolver (`plan3d-demo-actions.ts`): dedupe the distinct refs, resolve them
  // all in parallel via `displayUrlForGuestPhoto`, drop any that fail, then
  // rewrite each seat's `photoUrl` to its display URL. The RPC already privacy-
  // gates which photos appear (token-only, host setting) — this step is purely
  // ref → URL. `photos` is null/absent for 'none' and the tokenless view.
  if (scene?.photos && scene.photos.length > 0) {
    const distinctRefs = [...new Set(scene.photos.map((p) => p.photoUrl).filter((r): r is string => !!r))];
    const resolved: Record<string, string> = Object.fromEntries(
      (
        await Promise.all(distinctRefs.map(async (ref) => [ref, await displayUrlForGuestPhoto(ref, eventId)] as const))
      ).filter((e): e is [string, string] => e[1] !== null),
    );
    scene = {
      ...scene,
      photos: scene.photos.map((p) => ({ ...p, photoUrl: p.photoUrl ? resolved[p.photoUrl] ?? null : null })),
    };
  }

  // Booth VENDOR logos ride as RAW stored refs too (v4 RPC) — resolve them the
  // same way, so the booth vendor card shows the business logo, not an r2:// ref.
  // Public business info (no token gate); this is purely ref → display URL.
  if (scene?.booths && scene.booths.length > 0) {
    // Logos AND per-event posters are both raw refs on the same vendor block,
    // so resolve them in ONE batch — a booth commonly carries both.
    const logoRefs = [
      ...new Set(
        scene.booths
          .flatMap((b) => [b.vendor?.logoUrl, b.vendor?.posterUrl])
          .filter((r): r is string => !!r),
      ),
    ];
    if (logoRefs.length > 0) {
      const resolvedLogos: Record<string, string> = Object.fromEntries(
        (
          await Promise.all(logoRefs.map(async (ref) => [ref, await displayUrlForStoredAsset(ref)] as const))
        ).filter((e): e is [string, string] => e[1] !== null),
      );
      // Booth Studio: resolve the STRUCTURED poster content and attach the
      // vendor logo as a PUBLIC (never presigned) URL — read from the RAW logo
      // ref BEFORE it is overwritten with the presigned display URL. Harmless
      // when the render flag is off (nothing reads it).
      const publicBase = process.env.R2_PUBLIC_URL;
      scene = {
        ...scene,
        booths: scene.booths.map((b) => {
          const v = b.vendor;
          if (!v) return b;
          const studio = resolveBoothStudioContent(
            (v as { posterContent?: unknown }).posterContent,
            v.logoUrl,
            publicBase,
          );
          if (!v.logoUrl && !v.posterUrl && !studio) return b;
          return {
            ...b,
            vendor: {
              ...v,
              logoUrl: v.logoUrl ? resolvedLogos[v.logoUrl] ?? null : null,
              posterUrl: v.posterUrl ? resolvedLogos[v.posterUrl] ?? null : null,
              ...(studio ? { posterContent: studio } : {}),
            },
          };
        }),
      };
    }

    // Booth vendors' marketplace profile slugs (the booth card's free
    // "Book this vendor" CTA — owner-locked surface D) AND the paid 3D Booth
    // add-on entitlement (owner 2026-07-22 — gates whether the booth brands).
    // The RPC payload predates both fields, so join them here via fetchBooths,
    // which nulls the slug unless the profile is publicly visible, carries
    // `bookable` (verified-only), and resolves `boothAddonActive`
    // (isVendor3dBoothActive(booth_addon_expires_at)) — THE gate the client's
    // boothIsBranded render check requires on top of the Pro/Enterprise tier.
    // Public business info only; fail-soft (a missing event row → no CTA, and
    // boothAddonActive defaults false → the generic unbranded booth).
    // A7-01: the one booth join, shared with the live-refresh route.
    scene = await withBoothShopFacts(admin, scene, eventId);
  }
  // 🪑 A serpentine's side(s) — the RPC predates `serpentine_sides`; the same join the live-refresh route makes.
  if (scene) scene = await withSerpentineSides(admin, scene, eventId);
  // 🏛 The venue parts the couple placed (doors, tunnel, standing tables, truss) — the same join the refresh route makes.
  if (scene) scene = await withVenueParts(admin, scene, eventId);

  // Three unrelated causes used to share one plate. The event-does-not-exist
  // case is gone (notFound() above); these are the remaining two, and they need
  // different words because they ask different things of the reader: one says
  // come back later, the other says try again now.
  if (error || !scene) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0b0d12] p-6 text-center">
        <div className="max-w-sm">
          <p className="text-lg font-medium text-white">The 3D venue didn&rsquo;t load</p>
          <p className="mt-2 text-sm text-white/60">
            Your link is fine — something on our end is having trouble. Give it a
            moment and try again.
          </p>
          {/* A7-02: Try again keeps the guest's personal token — ONE template (the link scanner reads the door); an empty
              `t` is read as no token by this page (`(t ?? '').trim() || null`). */}
          <Link href={`/${slug}/venue?t=${encodeURIComponent(token ?? '')}`} className="mt-5 inline-flex min-h-[44px] items-center rounded-xl bg-white/10 px-4 py-2 text-sm text-white hover:bg-white/20">
            Try again
          </Link>
        </div>
      </main>
    );
  }

  if (!scene.published) {
    const notPosted = venueNotPostedWords(eventRow.event_date, eventRow.event_date_precision, new Date(), theDayIsOverAt(theDayFor(eventRow)));
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0b0d12] p-6 text-center">
        <div className="max-w-sm">
          <p className="text-lg font-medium text-white">{notPosted.title}</p>
          <p className="mt-2 text-sm text-white/60">
            {notPosted.line ?? withDayNote('Come back on the day to walk the room and find your seat.', knownEventDay(eventRow.event_date, eventRow.event_date_precision))}
          </p>
          <Link href={`/${slug}`} className="mt-5 inline-flex min-h-[44px] items-center rounded-xl bg-white/10 px-4 py-2 text-sm text-white hover:bg-white/20">
            ← Back to the invitation
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#0b0d12] p-3 sm:p-5">
      {/* 📶 The 3D walk is one of the guest's kept rooms (8 Dec 2026): the hub's own saved mark, for its own viewer. */}
      <RoomSavedMark slug={slug} />
      <div className="mx-auto max-w-5xl">
        <div className="mb-3 flex items-center justify-between px-1">
          <h1 className="text-lg font-medium text-white">Explore the venue</h1>
          <div className="flex items-center gap-3">
            {/* THE MAKER'S ONLY DOOR. Without it the avatar maker is a route
                nobody can find, which is the same as not shipping it — and
                this is the one screen where the reason for it is visible.
                Flag-gated to match the route itself, which 404s when
                NEXT_PUBLIC_FIGURE_CHIBI is unset, so this never offers a link
                to a dead end. (This comment used to add "production today" —
                false since 2026-08-31: the flag is "true" in Production, so the
                link renders and the maker is live.) */}
            {guestAvatarsEnabled() ? (
              <Link
                href={`/${slug}/avatar`}
                className="text-sm text-white/60 hover:text-white"
              >
                Make your avatar
              </Link>
            ) : null}
            <Link href={`/${slug}`} className="text-sm text-white/60 hover:text-white">
              ← Back
            </Link>
          </div>
        </div>
        <GuestVenueLoader scene={scene} eventId={eventId} slug={slug} token={token} />
      </div>
      <RoomFooter links={roomLinks} tone="dark" />
    </main>
  );
}
