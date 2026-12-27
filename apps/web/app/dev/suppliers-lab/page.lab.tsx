/**
 * /dev/suppliers-lab — the couple's Suppliers page (Find · Build · Booked) on
 * fixture data, with no sign-in and no database. DEV-ONLY: production builds
 * 404 this route, the same kill-switch as `/dev/guests-lab`
 * (`the-lab-never-ships.test.ts`).
 *
 * Why it exists: the page's faults so far were all LAYOUT and MOTION — a verb
 * row of two heights, a strip of the list showing between the top bar and the
 * pinned date line while the bar slides — and no unit test lays out or scrolls.
 * It draws the REAL shell (`ServicesTakeover`), the REAL Find body
 * (`ShortlistCategories`) and the REAL supplier sheet (press any card) inside a stand-in for the
 * app's top bar that slides away on a phone exactly as the real one does.
 *
 *   ?open=<tile>        open a category on load (catering · cake · reception …)
 *   &fail=1             the marketplace read ("More to compare") fails
 *   &sheetfail=1        the supplier sheet's one request fails (press a card)
 *   &slow=1             …or takes 2.5 s, to read the line it shows meanwhile
 *   &empty=1            a new event: no suppliers yet
 *   &dates=unread|none  Find v4: the calendars could not be read · no date yet (`find-fixtures.ts`)
 *   &cards=fail         Find v4: the cards could not be read (open=catering|massage_chair — every card, per service)
 *   &writefail=1        Save / Remove on a card are refused (they answer in place)
 *   &added=1            "Add your own": the row the walk leaves under Catering
 *   &links=fail         …and the claim-link read fails (the rows must say so)
 *   &planned=1          HMUA and Florist are "in your plan" with nobody yet (the row's state word)
 *   &shoes=1            a "Shoes" category the owner added in Admin, known to no code map — its ⓘ names its services
 *   &shoes=written      the same, with the owner's own ⓘ text (Admin › Categories › Name › ⓘ text)
 *   &covers=1           Seda's row also covers Cake and Catering ("Also covers") — the venue's name
 *                       then shows, locked, under those two rows as well (the owner's 2026-10-21 report),
 *                       "· with Reception" — on Find's rows
 *   &insp=1|empty|unread 💡 the inspiration box (reorg R5): row A on top of Find and each opened category's strip B
 *                       (`inspiration-fixtures.ts`) — a full board · none yet · the read refused
 *   ?find=page          🖼 the Find PAGE's list (`vendors/categories`) in the real shell — its photo group headers that
 *                       pin (owner 2026-11-09). Photos = what the migrations write (`seed-photos.ts`, measured by replay)
 *   &nophotos=1         …no category has a photo: every header is the plain text row
 *   &type=wake          …a wake's list ("The service" has no photo in the seed → its text row)
 *   &type=birthday|gender_reveal|christening|debut|corporate|gala_night|grand_opening
 *                       …that type's list: its own scope and its own "Popular for …" (the real `buildFindList`)
 *   ?type=<type>        the MAIN page as that type: Find's grid, chips and sheet list only what its scope reaches
 *                       (`category-scope.ts`, measured from the migrations); fixture suppliers outside it are dropped
 *   ?tab=budget         open on My list — Sets ▾ is the REAL `SetsControl` on fixtures (`lab-sets.tsx`)
 *   &build=garden       …with "Garden build" open · &build=none (nothing yet)
 *                       · &build=unread (the saved sets could not be read)
 *
 * THE BOOKED BODY (`booked-fixtures.ts` — the real rows on fixture facts):
 *   ?mode=booked        open on Booked
 *   &lines=0            the booked venue has an agreed total but no dated payments
 *   &fail=money         the ledger's supplier read is refused
 *   &fail=team          the team read is refused
 *   &fail=orders        the Setnayan-orders read is refused
 *   &target=0           no budget set
 *   &room=sent|unread   the ceremony venue's room size is stated / could not be read
 *   &datechange=1       an open date change (one supplier deciding, one can move)
 *   &payfail=1          the Pay sheet's one request fails (press Pay)
 *   &payslow=1          …or takes 2.5 s
 *   &money=…            Bituin's reservation in the money loop — due · waiting ·
 *                       received · refused (`money-pair.ts`; the supplier's end
 *                       of the same booking is `/dev/customer-money-lab?s=…`)
 *   &booked=0           nobody asked, nobody booked
 *   &paidbyhand=1       + "The Wedding Planner", added by hand, filed Shortlisted, with
 *                       a recorded payment — booked by the payment (owner 2026-10-20)
 *   &seed=proto|asked   only the prototype's own rows (for a side-by-side)
 *   &chapters=none|fail 📍 Where: no chapter yet · the Schedule read refused (`LAB_CHAPTERS` otherwise)
 *   &covers=1           📍 …and Seda's in-house Cake (Reception only) and Catering (follows Seda) under its Where
 *   &wherefail=1        📍 a tick in a Where dropdown is refused (said in place, the ticks go back)
 *   &favorites=1        ♡ after the day: the host's heart on each booked row with a shop (owner 2026-11-06)
 *   &corrected=1        ✏️ Bituin joined from the couple's link and corrected their name and phone; approved, the row
 *                       says "updated by the supplier", the opened row's ⓘ says what (DECISION_LOG 2026-11-07)
 *   &date=set|conflict  the date banner under "Cover your event": a settled date (the calm header draws NO banner for it
 *                       — owner 2026-10-26; "free that day" is in the ⓘ) · a build with no shared day (still a banner)
 *
 * THE DATE AND PLACE SHEETS (PR5 — `fact-sheet-fixtures.ts`; press the date or the place on the line):
 *   ?sheet=date|help|place   open one on load (help = the date sheet on Help me choose)
 *   &help=none|unread|nomonth  no Saturday fits every priced pick · the calendars fail · no month yet
 *   &cal=notset         Hiraya and Lumina never set a calendar — the card says "Calendar not set", Help me choose "confirm"
 *   &change=1           a date change is asked of Seda (the line says "· change asked")
 *   &venues=none        nobody booked: the place sheet types its own venue (name + pin)
 *   &factfail=read|write  the sheet's one read fails · its writes are refused
 *   (picking Sat, Dec 5 is refused by the draft door: Seda is booked that day — the shipped clash note)
 *
 * Run with `NEXT_PUBLIC_EXPLORE_REPLAN_ENABLED=true` — the one-screen page is
 * behind that flag, and a client bundle reads it at build time.
 */
import { labEventType, labTypeProfile } from '../home-lab/lab-event-type';
import { labScopedTaxonomy, labTileReaches } from './category-scope';
import { eventWordsFromProfile } from '@/app/[slug]/_lib/event-words';
import { notFound } from 'next/navigation';
import { DatePlaceLine } from '@/app/dashboard/[eventId]/vendors/_components/date-place-line';
import { buildShortlistFolders, categoryKeyForAdd } from '@/lib/shortlist-taxonomy';
import { LAB_SHOE_SERVICE_LABELS, labShoesTaxonomy } from './info-fixtures';
import { WEDDING_TILES_BY_PARENT } from '@/lib/taxonomy';
import { findCategoryModelOf, fitsLineOf } from '@/lib/find-categories';
import { buildFindList, pickFindHeaderPhotos, popularTilesFor } from '@/lib/supplier-find';
import { findHeaderPhotosFor } from '@/lib/wedding-scene-photos';
import { Search } from 'lucide-react';
import { LAB_SEED_CATEGORY_PHOTOS } from './seed-photos';
import { FindCategoryList } from '@/app/dashboard/[eventId]/vendors/_components/find-category-list';
import { resolveBenchRing } from '@/lib/explore-in-plan';
import { type LiveTallyBase } from '@/lib/suppliers-shell';
import { SuppliersLabStage } from './lab-stage';
import { LabShell } from '@/app/dev/_components/lab-shell';
import { mallRealFixtures } from './mall-fixtures';
import {
  LAB_ADDED_ROW,
  labAddedRowPriced,
  LAB_CARDS,
  LAB_ENRICHMENT,
  LAB_EVENT,
  LAB_FIND_COUNTS,
  LAB_ROWS,
  LAB_STANDINGS,
  labDunkinRow,
  labOwnRow,
} from './fixtures';
import { ServicesTakeover } from '@/app/dashboard/[eventId]/vendors/_components/services-takeover';
import { LabSets } from './lab-sets';
import VendorsLoading from '@/app/dashboard/[eventId]/vendors/loading';
import { FindGrid } from '@/app/dashboard/[eventId]/vendors/_components/find-grid';
import { MyList } from '@/app/dashboard/[eventId]/vendors/_components/my-list';
import { findGridItems, type FindGridRead } from '@/lib/find-grid';
import { buildMyList, listWaitsWords } from '@/lib/my-list';
import type { CompareFacts } from '@/lib/category-compare';
import { BookedBody } from '@/app/dashboard/[eventId]/vendors/_components/booked-body';
import { labServiceCounts } from '@/app/dev/count-fixtures';
import { LabBookedStandIns } from './lab-booked';
import { labBookedBudget, labBookedMoney, labBookedNow, labBookedView, type LabBookedOptions } from './booked-fixtures';
import { priceToday } from '@/lib/price-summary';
import { BookedBudgetSection } from '@/app/dashboard/[eventId]/vendors/_components/booked-budget';
import { moneyStageOf } from './money-pair';
import { LabFactSheets } from './lab-fact-sheets';
import type { LabFactOptions } from './fact-sheet-fixtures';
import type { DateFit } from '@/lib/calendar-truth';
import { SuppliersSettingsRows } from '@/app/dashboard/[eventId]/vendors/_components/suppliers-settings-rows';
import type { SuppliersSettingsView } from '@/lib/suppliers-settings';
import { formatPhp } from '@/lib/php';

const LAB_SUPPLIERS_SETTINGS: SuppliersSettingsView = {
  costs: { mode: 'realtime', deadline: '2026-11-20' },
  payments: [
    { id: 'p1', when: 'Nov 3', words: `Kusina Talahib · First payment ${formatPhp(25000)}` },
    { id: 'p2', when: 'Nov 18', words: `Tanglaw Frames · Second payment ${formatPhp(18000)}` },
  ],
  photos: [
    { vendorRowId: 'v-lumina', name: 'Tanglaw Frames', hidden: false },
    { vendorRowId: 'v-seda', name: 'Seda Films', hidden: true },
  ],
  photosRead: true,
};

export default async function SuppliersLabPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.NODE_ENV === 'production') notFound();
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : null);
  // 🖼 `?find=page` — the Find page's list, its photo group headers pinning, in the real One Shell.
  if (one('find') === 'page') {
    // 🎂 `&type=birthday|gender_reveal|christening|debut|wake|corporate|gala_night|grand_opening` — the list for an
    // event of that type (`home-lab/lab-event-type.ts`): its own scope (`buildShortlistFolders`), its own "Popular for …"
    // (`buildFindList`) and its profile's register. Absent: a wedding, as before.
    const typed = labEventType(one('type') ?? undefined);
    const eventType = typed ?? 'wedding';
    const solemn = typed ? eventWordsFromProfile(labTypeProfile(typed)).solemn : false;
    const bookedTiles = one('findfail') === '1' ? null : new Set(['reception', 'photo_video']);
    const list = buildFindList({
      // No database: the scope the migrations write stands in for Admin › Event type › Scope categories (`category-scope.ts`).
      folders: buildShortlistFolders({ vendorRows: [], eventType, faithSet: new Set(), taxonomy: labScopedTaxonomy(), eventId: LAB_EVENT }),
      eventType,
      solemn,
      booked: bookedTiles,
      counts: LAB_FIND_COUNTS,
    });
    // /public paths are used verbatim by the read's resolver (`displayUrlForCatalogueArt`), so the refs ARE the URLs.
    const refs = pickFindHeaderPhotos(list, one('nophotos') === '1' ? {} : findHeaderPhotosFor(eventType, LAB_SEED_CATEGORY_PHOTOS));
    const withPhotos = { ...list, popularPhotoUrl: refs.popular, groups: list.groups.map((g) => ({ ...g, photoUrl: refs.groups[g.id] ?? null })) };
    return (
      <LabShell eventId={LAB_EVENT}>
        {/* The Find page's own wrapper and head (`vendors/categories/page.tsx`), copied for the lab. */}
        <div className="mx-auto w-full max-w-2xl pb-24 pt-5 sm:px-4" data-lab-find-page="">
          <header className="mb-4 mt-3">
            <h2 className="font-serif text-3xl text-ink">Find a supplier</h2>
            <p className="mt-1 text-[15px] text-ink/65">Only what your event needs.</p>
          </header>
          <label className="flex items-center gap-2 rounded-md border border-ink/15 bg-paper px-3 py-2">
            <Search className="h-4 w-4 shrink-0 text-ink/45" aria-hidden />
            <input
              // field-ok: a lab copy of the Find page's own search box (`vendors/categories/page.tsx`), drawn for the shot only
              name="q"
              placeholder="Search suppliers or a service"
              className="min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-ink/40"
            />
          </label>
          <FindCategoryList eventId={LAB_EVENT} list={withPhotos} bookedMeasured={bookedTiles !== null} eventType={eventType} solemn={solemn} />
        </div>
      </LabShell>
    );
  }
  const empty = one('empty') === '1';
  /* 🎂 `&type=…` on the main page too (owner 2026-12-27, "Fix the lab") — Find's grid, chips and category sheet list what
     that type's scope reaches (`category-scope.ts`), its own "Popular for …", and its register. The fixture suppliers are
     a wedding's, so a category outside the type's scope is dropped with them. Absent: a wedding, as before. */
  const mainTyped = labEventType(one('type') ?? undefined);
  const mainType = mainTyped ?? 'wedding';
  const mainSolemn = mainTyped ? eventWordsFromProfile(labTypeProfile(mainTyped)).solemn : false;
  const dunkin =
    one('dunkin') === 'before' || one('dunkin') === 'after' || one('dunkin') === 'moved'
      ? (one('dunkin') as 'before' | 'after' | 'moved')
      : null;
  // `&own=` — the supplier the walk's Add just posted (lab stand-in), kept the way the real insert keeps it.
  const ownParts = (one('own') ?? '').split('~');
  const drawnTiles = new Set<string>(Object.values(WEDDING_TILES_BY_PARENT).flat() as string[]);
  const own =
    ownParts.length === 3 && ownParts[0]
      ? labOwnRow(ownParts[0], categoryKeyForAdd(ownParts[0], ownParts[1], (t) => drawnTiles.has(t)), ownParts[2] ?? '')
      : null;
  const covers = one('covers') === '1';
  // 🧾 `&basis=fixed|per_pax|per_hour` — Tita's card as the couple recorded it (price basis v2's samples): ₱80,000 one
  // price · ₱162,000 for 120 guests agreed · ₱30,000 for 5 hours agreed. Brings Tita in (as `&added=1`).
  const labBasis = one('basis');
  const basisSample =
    labBasis === 'per_pax'
      ? { basis: 'per_pax' as const, total: 162_000, count: 120 }
      : labBasis === 'per_hour'
        ? { basis: 'per_hour' as const, total: 30_000, count: 5 }
        : labBasis === 'fixed'
          ? { basis: 'fixed' as const, total: 80_000, count: null }
          : null;
  const titaRow = basisSample ? labAddedRowPriced(basisSample.total) : LAB_ADDED_ROW;
  // 🃏 `&mall=real` — card 14 on the real production cards (`mall-fixtures.ts`); `&venue=none` · `&perguest=1`.
  const mallReal = one('mall') === 'real' ? mallRealFixtures({ venue: one('venue') !== 'none', perGuest: one('perguest') === '1', savedFirst: one('savedfirst') === '1', noPin: one('nopin') === '1' }) : null;
  const rows = mallReal
    ? mallReal.rows
    : empty
    ? []
    : [
        ...(one('added') === '1' || basisSample ? [...LAB_ROWS, titaRow] : LAB_ROWS).map((r) =>
          covers && r.vendor_id === 'v-seda' ? { ...r, covers_plan_groups: ['cake', 'catering'] } : r,
        ),
        ...(dunkin ? [labDunkinRow(dunkin)] : []),
        ...(own ? [own] : []),
      ];

  const factOptions: LabFactOptions = {
    help: one('help') === 'none' || one('help') === 'unread' || one('help') === 'nomonth' ? (one('help') as 'none' | 'unread' | 'nomonth') : 'ok',
    notSet: one('cal') === 'notset',
    change: one('change') === '1',
    venues: one('venues') === 'none' ? 'none' : 'booked',
  };
  const sheetParam = one('sheet');
  // `&shoes=1|written` — a category the owner added in Admin that no code map knows (info-fixtures.ts).
  const shoes = one('shoes') === '1' || one('shoes') === 'written' ? one('shoes') : null;
  const scopedFolders = buildShortlistFolders({
    taxonomy: shoes ? labShoesTaxonomy(shoes === 'written') : labScopedTaxonomy(),
    serviceLabels: shoes ? LAB_SHOE_SERVICE_LABELS : undefined,
    vendorRows: rows,
    enrichmentByVendorId: mallReal ? mallReal.enrichment : LAB_ENRICHMENT,
    // P5 calendar truth on the bench card: Bituin booked that day, Hiraya free — or "Calendar not set" (&cal=notset).
    dateFitByVendorId: mallReal ? mallReal.dateFit : new Map<string, DateFit>([
      ['v-bituin', 'booked'],
      ['v-hiraya', factOptions.notSet ? 'not_set' : 'free'],
      ['v-lola', 'free'],
      ['v-lumina', factOptions.notSet ? 'not_set' : 'free'],
    ]),
    eventType: mainType,
    faithSet: new Set(),
    eventId: LAB_EVENT,
    lockHandshakeEnabled: true,
    plannedTiles: one('planned') === '1' ? new Set(['hmua', 'florist']) : shoes ? new Set(['shoes']) : undefined,
  });
  // A category holding a fixture supplier is kept by the real scope (a pick is never dropped); a typed lab drops it.
  const folders = mainTyped
    ? scopedFolders.map((f) => ({ ...f, tiles: f.tiles.filter((t) => labTileReaches(t.tile, mainType)) })).filter((f) => f.tiles.length > 0)
    : scopedFolders;

  // The Booked body — its own fixtures, through the real derivations.
  const bookedFail = one('fail');
  const bookedOpts: LabBookedOptions = {
    lines: one('lines') !== '0',
    fail: bookedFail === 'money' || bookedFail === 'team' || bookedFail === 'orders' ? bookedFail : null,
    target: one('target') !== '0',
    room: one('room') === 'sent' ? 'sent' : one('room') === 'unread' ? 'unread' : 'not_sent',
    dateChange: one('datechange') === '1',
    paidByHand: one('paidbyhand') === '1',
    booked: one('booked') !== '0',
    seed: one('seed') === 'proto' || one('seed') === 'asked' ? (one('seed') as 'proto' | 'asked') : null,
    money: moneyStageOf(one('money')),
    today: one('today') ?? null,
    callTimesFail: one('calltimes') === 'fail',
    crewCall: one('crewcall') === '1' || one('crewcall') === 'fail' ? (one('crewcall') as '1' | 'fail') : null,
    ask: one('ask') === '1',
    favorites: one('favorites') === '1',
    chapters: one('chapters') === 'none' || one('chapters') === 'fail' ? (one('chapters') as 'none' | 'fail') : null,
    covers: one('covers') === '1',
    corrected: one('corrected') === '1',
  };
  const bookedMoney = labBookedMoney(bookedOpts);
  /* 🧹 Booked is just the team (owner 2026-11-02, "BOOKED IS JUST THE TEAM"): no Team · Budget · Schedule parts — the
     Budget and the Schedule are Home's own pages (`/dev/budget-lab`, `/dev/schedule-lab` on fixtures). `&bkopen=<id>`
     opens one Team row on load. */
  const bookedLabView = labBookedView(bookedOpts, bookedMoney);
  const booked = bookedLabView.booked.length;
  /* The shell's Build N/M and cart peek, counted the page's way from the fixtures — and handed over so a press counts
     again in place (`liveBuildTally`, batch-3 walk 2026-10-13). One plan group per category the fixtures use. */
  const vendors = folders.flatMap((f) => f.tiles.flatMap((t) => t.vendors));
  const groups = new Map<string, typeof vendors>();
  for (const v of vendors) if (v.planGroupId) groups.set(v.planGroupId, [...(groups.get(v.planGroupId) ?? []), v]);
  const ringTiles = folders.flatMap((f) => f.tiles.map((t) => ({ tile: t.tile, planned: t.planned, vendorCount: t.vendors.length, lockedCount: t.vendors.filter((v) => v.status === 'locked').length })));
  const ring = resolveBenchRing({ tiles: ringTiles, excludedTiles: [], pinnedTile: one('open'), starterTiles: [...popularTilesFor(mainType)], listedOnly: true });
  const liveTally: LiveTallyBase = {
    children: [...groups].map(([groupId, vs]) => ({
      groupId,
      picks: vs.map((v) => ({ vendor_id: v.vendorId, raw_status: v.status === 'locked' ? 'contracted' : 'considering', rolled_cost_php: v.totalCostPhp })),
      buildPickVendorIds: [],
    })),
    lockedCentavos: vendors.filter((v) => v.status === 'locked').reduce((n, v) => n + (v.totalCostPhp ?? 0) * 100, 0),
    ring: { tiles: folders.flatMap((f) => f.tiles.map((t) => ({ tile: t.tile, lockedCount: t.vendors.filter((v) => v.status === 'locked').length, vendorIds: t.vendors.map((v) => v.vendorId) }))), inPlan: [...ring.inPlan] },
    drawnIn: [],
  };
  /* 🛍 FIND · 🛒 MY LIST (owner 3 Dec 2026, drawing `suppliers_simplest_2026-12-02`) — the REAL grid and the REAL list on
     fixtures, through the real rules (`findGridItems`, `buildMyList`). `&find=fail` — the read refused (E3);
     `&find=empty` — nobody free (S2's none line); `&list=empty` — nothing added yet (E1); `&set=1` — two ★. */
  const findScope = folders.flatMap((f) => f.tiles.map((t) => ({ tile: t.tile, label: t.label })));
  // 🗂 S1 · S13 · S14 · S15 — the REAL category rules on the lab's own scope. `&cats=fail` — the read refused. The search
  // words are a lab fixture standing in for Admin › Categories › search words ("bulaklak" → Florist).
  const labCategories = one('cats') === 'fail'
    ? null
    : findCategoryModelOf({
        list: buildFindList({
          folders,
          eventType: mainType,
          solemn: mainSolemn,
          booked: new Set(folders.flatMap((f) => f.tiles.filter((t) => t.vendors.some((v) => v.status === 'locked')).map((t) => t.tile as string))),
          counts: LAB_FIND_COUNTS,
        }),
        usual: [...popularTilesFor(mainType)],
        wordsByTile: new Map([
          ['florist', ['bulaklak', 'flowers']],
          ['catering', ['lechon', 'food']],
          ['hmua', ['make-up', 'mua']],
          ['live_band', ['kanta', 'band']],
        ]),
        bookedMeasured: true,
        fits: fitsLineOf({ eventType: mainType, ceremonyType: mainTyped ? null : 'catholic', typeLabel: mainTyped ? eventWordsFromProfile(labTypeProfile(mainTyped)).eventWord : null }),
      });
  const findTile = (() => {
    const want = one('c') ?? one('open');
    return want && findScope.some((t) => t.tile === want) ? want : null;
  })();
  const listedIds = new Set(vendors.map((v) => v.vendorId));
  const findShops = vendors
    .filter((v) => LAB_CARDS[v.vendorId])
    .map((v) => ({
      vendorProfileId: v.vendorId,
      name: v.name,
      nameAnonymized: false,
      city: 'Quezon City',
      logoUrl: null,
      rating: 4.8,
      reviewCount: 24,
      slug: v.vendorId,
      tiles: [],
      verified: true,
    }));
  const tileOfVendor = new Map(vendors.map((v) => [v.vendorId, folders.flatMap((f) => f.tiles).find((t) => t.vendors.includes(v))?.tile ?? '']));
  const findItems = findGridItems({
    shops: findShops,
    cards: findShops.map((sh) => ({
      serviceId: `svc-${sh.vendorProfileId}`,
      profileId: sh.vendorProfileId,
      service: tileOfVendor.get(sh.vendorProfileId) ?? '',
      fromPhp: null,
      card: { ...LAB_CARDS[sh.vendorProfileId]!, detailsHref: `/dev/suppliers-lab?service=${sh.vendorProfileId}` },
    })),
    tileOfService: new Map(findScope.map((t) => [t.tile, t])),
    inList: one('list') === 'empty' ? new Set() : listedIds,
  }).filter((i) => !findTile || i.tile === findTile);
  const findRead: FindGridRead | null =
    one('find') === 'fail'
      ? null
      : { items: one('find') === 'empty' ? [] : findItems, availability: 'checked', days: ['2026-12-12'], more: false };
  const listView = buildMyList({
    eventId: LAB_EVENT,
    folders: one('list') === 'empty' ? folders.map((f) => ({ ...f, tiles: f.tiles.map((t) => ({ ...t, vendors: [] })) })) : folders,
    standings: LAB_STANDINGS,
    payHrefByVendorId: { 'v-seda': '/dev/suppliers-lab?mode=booked' },
    starredVendorIds: new Set(one('set') === '1' ? ['v-hiraya', 'v-lumina'] : []),
    // The self-added cake shops' claim links (sample words from the shipped reader's set).
    inviteStatusByVendorId: {
      'v-tinapay': { key: 'opened', line: 'They opened your link · not joined yet', tone: 'warn' },
      'v-asukal': { key: 'expired', line: 'Your link ran out with no answer', tone: 'danger' },
    },
  });
  // ⫿ S8 · Compare in a category over fixtures — `&compare=fail` is a refused quote/reply read ("Couldn't read").
  const compareFail = one('compare') === 'fail';
  const labCompareFacts: Record<string, CompareFacts> = Object.fromEntries(
    listView.groups.flatMap((g) =>
      g.rows.map((r, i) => [
        r.vendorId,
        {
          validUntil: compareFail ? 'unread' : r.quotePhp != null ? `2026-12-${String(10 + i * 4).padStart(2, '0')}` : null,
          included: compareFail ? 'unread' : [i % 2 ? '2 shooters · 8 hours' : '2 shooters · 10 hours', 'A printed album'],
          fromPhp: 60_000 + i * 15_000,
          rating: r.marketplaceVendorId ? 4.9 - i * 0.2 : null,
          reviewCount: r.marketplaceVendorId ? 38 - i * 13 : 0,
          replies: compareFail ? 'unread' : { avgResponseMinutes: 90 + i * 400, repliedThreadCount: 12, lastActiveAt: '2026-12-02T08:00:00Z' },
          dateFit: i === 2 ? 'booked' : 'free',
        } satisfies CompareFacts,
      ]),
    ),
  );
  const listFilled = new Set(listView.groups.filter((g) => g.rows.some((r) => r.starred)).map((g) => g.tile)).size + (booked > 0 ? 1 : 0);

  const body = (
      <section className="sn-col max-w-none" data-lab-suppliers="">
        <ServicesTakeover
          // ⚙ Suppliers ⚙ (2026-10-27) — the REAL sheet over a fixture; `&settings=1` opens it.
          settingsSlot={<SuppliersSettingsRows eventId={LAB_EVENT} view={LAB_SUPPLIERS_SETTINGS} />}
          settingsOpenAtFirst={one('settings') === '1'}
          eventId={LAB_EVENT}
          initialTab={one('mode') === 'booked' || one('tab') === 'budget' || one('tab') === 'build' || one('tab') === 'compare' ? 'budget' : 'shortlist'}
          tally={{ filled: listFilled, total: listView.groups.length + (booked > 0 ? 1 : 0), knownPhp: 0, unpriced: 0 }}
          factsSlot={
            (
            <LabFactSheets
              options={factOptions}
              open={sheetParam === 'date' || sheetParam === 'help' || sheetParam === 'place' ? sheetParam : null}
              readFail={one('factfail') === 'read'}
              writeFail={one('factfail') === 'write'}
            >
              <DatePlaceLine
                eventId={LAB_EVENT}
                facts={{
                  date: { text: 'Sat, Dec 12, 2026', open: false },
                  place:
                    factOptions.venues === 'booked'
                      ? { text: 'Tala Grove Pavilion, Quezon City', open: false }
                      : { text: 'Quezon City', open: true },
                }}
                changeAsked={factOptions.change}
                priced={['v-seda', 'v-bituin', 'v-lumina']}
              />
            </LabFactSheets>
            )
          }
          // Batch 5 join: the shell counts Build N/M live from the Find fixtures (b3fix, main).
          liveTally={liveTally}
          findSlot={
            <FindGrid
              eventId={LAB_EVENT}
              read={findRead}
              scope={findScope}
              categories={labCategories}
              tile={findTile}
              query={one('q') ?? ''}
              guests={150}
              inspiration={null}
              addOwn={{ categories: [], quotedShops: [] }}
            />
          }
          listCount={listView.count}
          waitsLine={listWaitsWords(listView, { paid: 0, owing: 45000 })}
          listSlot={
            <MyList
              eventId={LAB_EVENT}
              view={listView}
              compareFacts={labCompareFacts}
              compareDateLabel="Dec 12"
              strip={{
                filled: listFilled,
                total: listView.groups.length + (booked > 0 ? 1 : 0),
                booked,
                knownPhp: one('set') === '1' ? 1_056_000 : 0,
                unpriced: 0,
                budgetPhp: 1_500_000,
                estimate: true,
              }}
              setsSlot={<LabSets eventId={LAB_EVENT} start={one('build')} />}
              bookedSlot={
            <LabBookedStandIns payFail={one('payfail') === '1'} paySlow={one('payslow') === '1'} whereFail={one('wherefail') === '1'} money={bookedOpts.money} today={priceToday(labBookedNow(bookedOpts))}>
              <BookedBody
                  eventId={LAB_EVENT}
                  firstOpen={one('bkopen') ?? null}
                  counts={labServiceCounts({ catering: 'v-bituin', cateringShop: 'Bituin Catering' })}
                  face={null}
                  state={
                    bookedOpts.fail === 'team'
                      ? { kind: 'unreadable', retryHref: '/dev/suppliers-lab?mode=booked' }
                      : { kind: 'view', view: bookedLabView }
                  }
                >
                  {one('budgetblock') === '1' ? (
                    <BookedBudgetSection eventId={LAB_EVENT} budget={labBookedBudget(bookedOpts, bookedMoney)} />
                  ) : null}
                </BookedBody>
            </LabBookedStandIns>
              }
            />
          }
        />
      </section>
  );
  /* `&shell=1` — the REAL One Shell (rail + bar, `boundary="tab"`) instead of the stand-ins. */
  // `&loading=1` — E2, the real loading screen (`vendors/loading.tsx`), in the shell.
  if (one('loading') === '1') return <LabShell eventId={LAB_EVENT}><VendorsLoading /></LabShell>;
  if (one('shell') === '1') return <LabShell eventId={LAB_EVENT}>{body}</LabShell>;
  return <SuppliersLabStage>{body}</SuppliersLabStage>;
}
