/**
 * front-door.tsx — the server half of the public front door at `/`.
 *
 * Loads the four rails, resolves who is looking, and hands the shell a set of
 * plain serializable props. The FEED is rendered here (a server component) and
 * passed through the client shell as `children`, so the writing that carries
 * this page never enters the JS bundle.
 */
import 'server-only';

import { loadFrontDoorData } from './data';
// ⚡ The front page's own reference to the shell (not the (shell) layout's) — see front-door-shell-for-home.tsx.
import { FrontDoorShell } from './front-door-shell-for-home';
import { FrontDoorAnchor } from './front-door-anchor';
import { FrontDoorFeed } from './front-door-feed';
import { FrontDoorResults } from './front-door-results';
import { DiscoverEventShelves, PeopleToFollowShelf } from './front-door-discover';
import { loadDiscover, searchDiscoverEvents } from '@/lib/discover-events';
import { MiniTour } from '@/app/_components/mini-tour';
import { SignedInCluster } from './signed-in-cluster';
import { hubDrawsTheShell } from '@/lib/hub-shell';
import { DiscoverPinnedRow } from './discover-pin';
import { discoverFollowingOn, discoverUpcomingCount } from '@/lib/discover-pin';
import { resolveCommandItems } from './command-data';
// ⚡ Signed in only — loaded only when drawn (front-door-lazy.tsx).
import { DiscoverThumbRow } from './front-door-lazy';
// The account resolver and the Studio group moved out 2026-08-13 so the
// signed-in surfaces render the SAME rail from the SAME source. Behaviour is
// byte-identical; see `rail-data.ts` for why one copy matters here.
import { resolveRailAccount } from './rail-data';
import { startAhead } from '@/lib/start-ahead';
import { isStoreShellRequest } from '@/lib/request-platform';
import { resolveShellSearchContext, type ShellSearchContext } from './shell-search-context';
import { getCurrentUser } from '@/lib/auth';
import { getSwitcherData } from '@/app/_components/account-switcher/get-switcher-data';
import { ownsAShop } from '@/lib/account-bar';
import { withoutYourShops, yourShopIds } from '@/lib/discover-not-yours';
import { getCreatableEventTypes, getEventTypeVocab, type EventTypeRow } from '@/lib/event-types-db';
import { FrontDoorLanding, frontPageTiles, planCreditsFrom, planPricesFrom, type PlanPrices } from './front-door-landing';
import { experienceQuizEnabled } from '@/lib/experience-quiz';
import type { PlanFacts } from './front-door-landing-data';
import { fetchV2CustomerCatalogRead } from '@/lib/v2-catalog';
import { opensSupplierView } from '@/lib/discover-suppliers';
import { marketplaceFaithOptions } from '@/lib/marketplace-faith-options';
import { DiscoverCategoryButton, DiscoverFiltersButton } from './discover-supplier-controls';
import type { MarketplaceSearchParams } from '@/app/(shell)/explore/_lib/marketplace-view';
import { redirect } from 'next/navigation';
import { discoverViewOf, eventStoriesShelfInput, signedOutRedirect } from '@/lib/discover-six-parts';
import { loadDiscoverArticles, loadDiscoverInspiration, loadDiscoverServiceCards } from './discover-six-parts-data';
import {
  ArticlesShelf,
  EventStoriesShelf,
  EventStoriesView,
  InspirationShelf,
  InspirationView,
  ServiceCardsShelf,
  moodBoardSaveHref,
} from './discover-six-parts';
import { resolveRailStudioEvent } from './rail-data';
import { loadPublishedShowcasesResult } from '@/lib/showcase-db';
import { editorialsToStories } from '@/lib/front-door-editorials';
import { eventTypeShownWords } from '@/lib/event-type-shown-words';

/**
 * 🏠 THE SHOPS ON YOUR HOME (owner 2 Dec 2026, "Discover is everything else"): the account switcher's shops — the list
 * My Home's shop row reads (`getSwitcherData`, cache()d and already asked by the hub layout this render) — and whether
 * you run one. Discover leaves those shops out and stops asking "Are you a supplier?". A refused read leaves nothing
 * out (the shelves stay as they were) rather than blanking them.
 */
async function readYourShops(): Promise<{ ids: ReadonlySet<string>; owns: boolean } | null> {
  const user = await getCurrentUser().catch(() => null);
  if (!user) return null;
  const switcher = await getSwitcherData(user.id).catch(() => null);
  if (!switcher) return null;
  return { ids: yourShopIds(switcher.context.shops), owns: ownsAShop(switcher.context) };
}

export async function FrontDoor({ q, params = {} }: { q?: string; params?: MarketplaceSearchParams }) {
  /*
    A SEARCH REPLACES THE FEED (below), so Discover's shelves are read only
    when the feed is what renders — a typed query pays nothing for them.
  */
  const searchQuery = (q ?? '').trim();
  /*
    🔎 THE SUPPLIER VIEW REPLACES THE FEED TOO (2026-11-12 · DECISION_LOG "DISCOVER WITH SUPPLIERS — PROTOTYPE
    APPROVED"; owner: *"find suppliers needs to be also inside discover already. they do not need to have their own
    page"*). A category, a filter or "See all suppliers" puts a supplier parameter on `/` (`lib/discover-suppliers.ts`)
    and the marketplace's ONE pipeline (`MarketplaceView`, shared with `/explore`) draws the suppliers where the
    sections were — the way a search already does. With one open, `q` narrows the suppliers; without one, `q` is
    Discover's own search, as before.

    💸 THE PLAIN `/` RUNS NONE OF IT: `MarketplaceView` is only rendered when a supplier parameter is present. And the
    supplier view reads nothing the sections need — the shelves, the command items and the landing reads are skipped.
  */
  const supplierView = opensSupplierView(params);
  /* 🧭 Discover's own two "See all" views (Event stories · Inspiration) open on `/` too, on keys the supplier view
     never reads (`lib/discover-six-parts.ts`). */
  const view = supplierView ? ({ kind: 'feed' } as const) : discoverViewOf(params as Record<string, string | string[] | undefined>);
  const ownView = view.kind !== 'feed';
  // Loaded only when it is drawn — the plain `/` does not even load the pipeline's module.
  const MarketplaceView = supplierView
    ? (await import('@/app/(shell)/explore/_lib/marketplace-view')).MarketplaceView
    : null;
  /*
    ⚡ THE SECOND ROUND STARTS THE MOMENT THE ACCOUNT IS KNOWN (speed pass 2026-11-18). Discover's signed-in shelves and
    the signed-out front page's reads each need ONE answer from the first round — signed in or not — so they hang off
    the account read alone instead of waiting for the slowest read beside it. Each starts only when the page will draw
    it (the same conditions as below, a signed-out redirect included), so no request is added; each is awaited on the
    line that always awaited it.
  */
  const accountRead = startAhead(resolveRailAccount());
  // 🏠 Your shops, for a signed-in feed only — Discover leaves them out (`readYourShops`).
  const yourShopsRead = startAhead(
    accountRead.then((acct) => (acct.signedIn && !searchQuery && !supplierView ? readYourShops() : null)),
  );
  const shelvesRead = startAhead(
    accountRead.then(async (acct) => {
      const feed = acct.signedIn && !searchQuery && !supplierView;
      const notYours = (await yourShopsRead)?.ids ?? new Set<string>();
      return Promise.all([
        feed && !ownView ? loadDiscoverServiceCards(8, notYours) : null,
        feed && view.kind !== 'stories'
          ? loadDiscoverInspiration(
              view.kind === 'inspiration' ? 48 : 12,
              view.kind === 'inspiration' ? view.part : null,
              notYours,
            )
          : null,
        feed && view.kind !== 'stories' ? resolveRailStudioEvent() : null,
        feed && view.kind === 'stories' ? loadPublishedShowcasesResult(48).catch(() => null) : null,
        feed && view.kind === 'stories' ? getEventTypeVocab() : [],
        // Part 5 · Articles (Build 3, owner 17 Nov) — the same one read the sitemap and llms.txt list.
        feed && !ownView ? loadDiscoverArticles(4) : null,
      ]);
    }),
  );
  const landingRead = startAhead(
    accountRead.then((acct) =>
      !acct.signedIn && !searchQuery && !supplierView && signedOutRedirect(params as Record<string, string | string[] | undefined>) === null
        ? Promise.all([
            getCreatableEventTypes(),
            fetchV2CustomerCatalogRead().catch(() => ({ rows: [], ok: false })),
          ])
        : null,
    ),
  );
  const [account, data, commandItems, discover] = await Promise.all([
    accountRead,
    supplierView ? null : loadFrontDoorData(),
    /*
      💸 NAMED COST, AND ONLY FOR SOMEBODY SIGNED IN. This returns `[]` on the
      first line without a session, so a stranger — which is every visitor to
      `/` in production today — pays one auth check it was already making.
      Signed in it is 4 small reads beyond what this page already loads (the
      organiser events are cache()d and shared with `resolveRailStudioEvent`
      above), the same price the other five trees have paid since 2026-08-14.
    */
    supplierView ? ([] as Awaited<ReturnType<typeof resolveCommandItems>>) : resolveCommandItems(),
    /*
      DISCOVER'S NEW SHELVES (DECISION_LOG 2026-09-29). Each degrades on its
      own and says "couldn't load" rather than "none" — see the module. Signed
      out it is the world layer and People to follow; signed in, the viewer's
      own people come first.
    */
    searchQuery || supplierView || ownView ? null : loadDiscover(),
  ]);

  /*
    🔒 SIGNED OUT, `/` IS THE PROMOTIONAL FRONT DOOR ONLY (owner 16 Nov, rulings 41057aae · 448fd3c1). A search, the
    supplier view or a "See all" view asks the stranger to sign in and returns to this same address afterwards — the
    control they pressed is never dead and never shows the feed. Exact links (a shop, its QR, an event, a story) are
    other routes and stay open.
  */
  if (!account.signedIn) {
    const to = signedOutRedirect(params as Record<string, string | string[] | undefined>);
    if (to) redirect(to);
  }

  /*
    DISCOVER IN SIX PARTS (owner 16 Nov) — parts 3 and 6 read here, signed in only, each failing soft on its own.
    "Save" on an inspiration photo needs to know which event's Mood Board (`resolveRailStudioEvent`, cache()d and
    already read by the rail). Event stories reuse the feed's own published-story read; their "See all" reads it
    once more with the event type.
  */
  // Started the moment the account was known (`shelvesRead`, above) — each part only for a signed-in feed.
  const [serviceCardShelf, inspirationShelf, studio, storyRead, storyOccasions, articleShelf] = await shelvesRead;
  const yourShops = await yourShopsRead;
  // The Suppliers shelf without your own shops (Discover is everything else, owner 2 Dec 2026). Search keeps them.
  const feedData =
    data && yourShops ? { ...data, shops: withoutYourShops(data.shops, (s) => s.vendorProfileId, yourShops.ids) } : data;
  const saveHref = studio ? moodBoardSaveHref(studio) : null;

  /*
    A SEARCH REPLACES THE FEED, IT DOES NOT FILTER IT. Owner 2026-08-20: the
    results belong in this page's own body. A typed query reaches things the
    page never loaded (help pages, guides, shops, your own events), so it
    answers with its own list rather than narrowing New uploads/Trending.

    ⚠ A whitespace-only `?q=` is not a search. The address bar is a real
    interface here: `?q=` arrives from the palette, from the public box, and
    from anybody's paste. (`searchQuery` is trimmed once, at the top, because
    the Discover read there is skipped on the same test.)
  */

  /*
    🔎 SIGNED IN, DISCOVER ANSWERS IN PLACE (owner 2026-10-24, on the old hop to `/dashboard/search`: *"it went to a
    different page?"*). The words stay in this page's `?q=`, the results take the sections' place under the same
    search row, and Clear brings the sections back — the shell's results form (people, your own suppliers, no door
    out to the marketplace), read only when there are words.
  */
  const user = account.signedIn && searchQuery && !supplierView ? await getCurrentUser().catch(() => null) : null;
  /* 🔎 …and its EVENTS (owner 2026-10-25): your people's, then anybody's public event — read beside the rest. */
  const [shellSearch, discoverEvents]: [ShellSearchContext | null, Awaited<ReturnType<typeof searchDiscoverEvents>> | null] = user
    ? await Promise.all([resolveShellSearchContext(searchQuery, user.id, commandItems), searchDiscoverEvents(searchQuery)])
    : [null, null];

  /*
    🏠 SIGNED OUT, `/` IS THE 4 NOV FRONT PAGE (prototypes/front_page_2026-11-04.html; DECISION_LOG 2026-11-04).
    Two more reads, for a stranger only: the event types the strip shows (`event_type_vocab`, the roster /start
    reads, remembered across requests), and the plan prices below. A typed search still replaces every section
    below the hero, as it always has, and pays for neither. The Maria and Jose section draws from fixtures (no read)
    and carries NO button into /sample (owner, CLOUD_BOARD 5 Nov: "just do not add buttons").
  */
  /*
    💰 …and the two plan prices, from `platform_retail_catalog_v2` — the price list Admin edits — never typed:
    Event Pro is `COUPLE_WEBSITE_PRO` (`COUPLE_WEBSITE_PRO`, live today); Event Plus is `EVENT_PLUS`, which the price-sheet
    PR (#7262) puts on sale. A row that is not on sale or not readable draws no figure. Named cost: one catalogue
    read per signed-out view (prices are read live everywhere, never remembered).
  */
  const signedOut = !account.signedIn;
  const landing = signedOut && !searchQuery && !supplierView;
  // ONE catalogue read feeds both the plan prices and (Lane J) the credits each plan grants — never typed.
  // Started the moment the account was known (`landingRead`, above) — only for this same signed-out landing.
  const landingReads = landing ? await landingRead : null;
  const [eventTypes, catalogRead] = landingReads ?? [[], { rows: [], ok: true }];
  const catalog = catalogRead.rows;
  /*
    🛒 THE SHOPS SHELF'S TWO DOORS INTO THE SUPPLIER VIEW (2026-11-12 · the drawing's "All categories ▾" and
    "Filters" under the shelf heading). Drawn only when the shelf shows shops. 💸 No new request: the categories are
    code (loaded on the first press), the faiths are code, and the occasions are the event-type roster that is
    remembered across requests (`getEventTypeVocab` — the same rows the signed-out strip above already reads).
    "Match my event" is not offered here: it needs the viewer's event, which the shelf does not read — the supplier
    view's own Filters offers it.
  */
  const shelfOpen = feedData !== null && !searchQuery && !supplierView && feedData.shops.length > 0;
  const shelfOccasions = shelfOpen ? await getEventTypeVocab() : [];
  const shopTools = shelfOpen ? (
    <div className="mb-3 flex flex-wrap items-center gap-2" data-discover-shelf-tools="">
      <DiscoverCategoryButton label={null} />
      <DiscoverFiltersButton
        count={0}
        drawer={{
          filters: {
            q: '',
            category: null,
            city: '',
            sort: 'most_reviews',
            verifiedOnly: false,
            matchEvent: false,
            eventType: null,
            folder: null,
            venueDefault: 'on',
          },
          sortOptions: [],
          faithOptions: marketplaceFaithOptions(),
          eventTypeOptions: eventTypeShownWords(shelfOccasions).map((t) => ({ value: t.key, label: t.label })),
          matchableEvent: null,
          hostVenueSetting: null,
          hostVenueLabel: null,
          showVenueToggle: false,
          hasActiveFilters: false,
          action: '/',
          clearHref: '/?browse=1',
          sortInside: false,
          offSeason: false,
          carry: [['browse', '1']],
          verifiedToggle: false,
        }}
      />
    </div>
  ) : null;
  const planPrices: PlanPrices = planPricesFrom(catalog);
  // 🧾 Lane J: the credits each plan grants (`included_papic_credits`). 🎁 No free first-event Papic line
  // (owner 16 Nov 2026, DECISION_LOG "Free 50 Papic credits REMOVED").
  const planFacts: PlanFacts = {
    ...planCreditsFrom(catalog),
    freePapic: null,
  };

  /*
    🏠 SIGNED IN, THE BAR IS NOT THIS PAGE'S ANY MORE (owner 18 Nov 2026, *"yes, unify home and discover on fable"*).
    `/` and `/dashboard` sit under ONE layout (`app/(hub)/layout.tsx`), which draws the top bar, the rail and the
    account bar for a signed-in person, so the tap Home ↔ Discover keeps them mounted — it used to mount a new bar
    and rail on every tap (measured on live f8f278f). Here the page draws only its content and the one heading the
    app variant leaves to the page (`ownsHeading`). The same question (`hubDrawsTheShell`) decides both halves.
    Signed out, nothing below changes: the front-door shell is drawn here, as before.
  */
  const hubShell = (await hubDrawsTheShell()) !== null;
  /*
    📌 DISCOVER'S PINNED ROW (approved 28 Oct; walker D2a, 18 Nov) — on the plain feed, signed in: "Discover ▾ · N
    upcoming · Following · ⚙". 💸 No new read: the count is the events the shelves already read (`lib/discover-pin.ts`),
    and Following only narrows what the same reads drew.
  */
  const following = account.signedIn && discoverFollowingOn(params as Record<string, string | string[] | undefined>);
  const pinned =
    hubShell && account.signedIn && discover ? (
      <DiscoverPinnedRow upcoming={discoverUpcomingCount(discover.people, discover.world, following)} following={following} />
    ) : null;
  const content = (
    <>
      {pinned}
      {/* 🔍 Signed in, Discover's search is its thumb row (owner 2026-10-22, "One thumb row") — the top bar has none. */}
      {account.signedIn ? <DiscoverThumbRow key={searchQuery} q={searchQuery} /> : null}
      {/*
        `data-fd-page` is Discover's content. ⚠ SINCE 18 NOV THE SLIDE AND THE DOCK'S ROOM BELOW ARE THE (hub)
        LAYOUT'S <main>, signed in — this element carries neither (two `.sn-vt-page` would be two views with one
        name). What follows is the history of when this element carried them: Discover is an
        account tab: `.sn-vt-page` + `while-sliding` (signed in, where the bar
        is), the same slide as every other tab (owner 2026-10-24; globals.css). Signed in, it also
        reserves the account bar's MEASURED height below 1024, the launcher's own
        rule, so the last row of the feed clears the dock — and the thumb row on it: since 2026-10-25 by the row's own
        measured room (`--sn-thumb-room`, lib/thumb-room.ts) at every width, not a hand-added +4rem that a computer
        never got.
      */}
      <div
        data-fd-page=""
        className={
          hubShell
            ? /* the slide's `.sn-vt-page` and the dock's room are the (hub) layout's <main> now — one of each.
                 ↔ THE GUTTER STAYS: signed in, `.fd-main` used to give Discover 16px below 1024 and 24px above
                 (front-door.css); the hub's app-variant <main> pads nothing, so the page carries the same two values
                 — measured flush to the screen edge at 390 px without it (catch-up 19 Nov). */
              `px-4 lg:px-6${searchQuery || supplierView ? ' fl-gutter' : ''}`
            : searchQuery || supplierView
              ? 'fl-gutter'
              : undefined
        }
      >
      {MarketplaceView ? (
        <MarketplaceView raw={params} surface="discover" />
      ) : !data ? null : searchQuery ? (
        shellSearch ? (
          // 📌 Where a search's results draw — pinned under the chrome (lib/search-pin.ts).
          <div data-discover-results="" data-search-results="">
            <FrontDoorResults
              query={searchQuery}
              data={data}
              commandItems={commandItems}
              place="discover"
              people={shellSearch.people}
              findSuppliers={shellSearch.findSuppliers}
              addOwnEvent={shellSearch.addOwnEvent}
              events={discoverEvents}
            />
          </div>
        ) : (
          <FrontDoorResults
            query={searchQuery}
            data={data}
            commandItems={commandItems}
          />
        )
      ) : signedOut ? (
        /* The 20 Nov front page (prototypes/front_page_home_2026-11-19 v5): see it as a guest, plan it, keep it, plans. */
        <FrontDoorLanding planPrices={planPrices} pricesRead={catalogRead.ok} planFacts={planFacts} />
      ) : (
        <>
          {view.kind === 'stories' ? (
            <EventStoriesView
              stories={
                storyRead && storyRead.ok
                  ? (() => {
                      const real = storyRead.items.filter((e) => !e.isSample);
                      const byHref = new Map(real.map((e) => [e.href, e]));
                      return editorialsToStories(real).map((st) => ({
                        ...st,
                        eventType: byHref.get(st.href)?.eventType ?? null,
                        eventDate: byHref.get(st.href)?.eventDate ?? null,
                      }));
                    })()
                  : null
              }
              occasions={eventTypeShownWords(storyOccasions).map((t) => ({ key: t.key, label: t.label }))}
              occasion={view.occasion}
              order={view.order}
            />
          ) : view.kind === 'inspiration' ? (
            inspirationShelf ? <InspirationView shelf={inspirationShelf} part={view.part} saveHref={saveHref} /> : null
          ) : (
            <FrontDoorFeed
              data={feedData ?? data}
              ownsShop={yourShops?.owns ?? false}
              storeShell={await isStoreShellRequest()}
              shopTools={shopTools}
              beforeShops={
                discover ? (
                  <>
                    <DiscoverEventShelves discover={discover} followingOnly={following} />
                    <PeopleToFollowShelf discover={discover} />
                  </>
                ) : null
              }
              afterShops={
                <>
                  {serviceCardShelf ? <ServiceCardsShelf shelf={serviceCardShelf} /> : null}
                  <EventStoriesShelf stories={eventStoriesShelfInput(data.stories, data.editorialsMeasured)} />
                  {articleShelf ? <ArticlesShelf shelf={articleShelf} /> : null}
                  {inspirationShelf ? <InspirationShelf shelf={inspirationShelf} saveHref={saveHref} /> : null}
                </>
              }
            />
          )}
          {/* First visit only — the shipped MiniTour (owner rule 2026-09-25:
              every feature gets a first-visit tour). It renders nothing for a
              stranger or for anyone who has seen it. */}
          {account.signedIn ? <MiniTour tourKey="discover_upcoming_v1" /> : null}
        </>
      )}
      </div>
    </>
  );

  if (hubShell) {
    return (
      <>
        <h1 className="fd-sr-only">Setnayan — plan your event, keep it together</h1>
        {content}
      </>
    );
  }

  return (
    <FrontDoorShell
      account={account}
      /*
        THE PAGE'S ONE VISIBLE HEADING — SIGNED-OUT ONLY, owner-confirmed this
        session. A stranger needs the five-second "what is this"; a signed-in
        visitor who lands back on `/` already knows, so pitching them again is
        the wrong sentence for that reader. Signed in, `heading` is left
        unset and the shell falls back to its screen-reader-only <h1>, same as
        every other converted app surface — see `front-door-anchor.tsx`'s own
        docblock for the fuller reasoning behind dropping the old always-on
        opening.
      */
      heading={account.signedIn ? undefined : <FrontDoorAnchor tiles={frontPageTiles(eventTypes, experienceQuizEnabled())} kinds={eventTypes.length} />}
      /*
        🧭 NO TOOL LISTS ON `/` (owner 2026-10-01, built 2026-10-23): the rail
        is Discover · Find suppliers · Features · How it works · Sign in signed
        out, and your own rows + Features signed in. /features lists the tools.
      */
      /*
        🔴 THE SAME FALLBACK LEAK THE DOORWAY PAGES HAD — this is the page in
        the owner's second screenshot. `/` handed in no cluster, so a signed-in
        visitor got the shell's stranger-facing "🔔" emoji and a plain initials
        circle, while every page inside the app showed the live bell and the
        account switcher. Owner 2026-08-15: *"why does the top nav differ?"*

        This page is ALREADY dynamic (its own note above: "measured live: MISS,
        private, no-store") and already resolves the account, so the cluster's
        two reads cost nothing new here.
      */
      topBarSlot={account.signedIn ? <SignedInCluster /> : undefined}
      /*
        ⚠ THIS COMMENT USED TO SAY THE SEARCH STAYS THE MARKETPLACE FORM HERE
        "deliberately — this is the public shopfront". That reading made the
        bar depend on WHICH PAGE, and the very next paragraph of this file
        (the Studio rows) and the one above it (the cluster) had both already
        been corrected to depend on WHO IS LOOKING. Holding both rules at once
        is what produced the split the owner photographed on 2026-08-16: `/`
        showed the marketplace box while every other public page showed the
        palette.

        One rule now, both mounts:
          signed out → the marketplace box (the shell's fallback)
          signed in  → the palette over their own things

        Nothing is lost either way: the palette carries the marketplace as an
        escape row (`command-escape.ts`), which is the whole reason it was
        allowed to win the 2026-08-14 ruling. What that ruling settled — that
        one bar means one search — is finally true across every surface rather
        than on five of them.
      */
      search={account.signedIn ? false : undefined}
      /*
        Signed out, the front page runs edge to edge: the hero's photo fills the content column and each
        section keeps its own gutter (front-door-landing.css). Signed in, Discover keeps the measured column.
      */
      bleed={signedOut}
    >
      {content}
    </FrontDoorShell>
  );
}
