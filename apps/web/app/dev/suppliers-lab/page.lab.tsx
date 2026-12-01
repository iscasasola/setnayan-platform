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
 *                       "· with Reception" — on Find's rows and on Build's lines (?tab=build&covers=1)
 *   &insp=1|empty|unread 💡 the inspiration box (reorg R5): row A on top of Find and each opened category's strip B
 *                       (`inspiration-fixtures.ts`) — a full board · none yet · the read refused
 *   ?find=page          🖼 the Find PAGE's list (`vendors/categories`) in the real shell — its photo group headers that
 *                       pin (owner 2026-11-09). Photos = what the migrations write (`seed-photos.ts`, measured by replay)
 *   &nophotos=1         …no category has a photo: every header is the plain text row
 *   &type=wake          …a wake's list ("The service" has no photo in the seed → its text row)
 *   ?tab=build          open on Build — the REAL Build body on fixtures
 *   &build=garden       …with "Garden build" in use · &build=none (nothing yet)
 *                       · &build=unread (the saved builds could not be read)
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
import { labInspiration } from './inspiration-fixtures';
import { nearRows } from '@/lib/find-sort-choices';
import { notFound } from 'next/navigation';
import { InspectorLayout } from '@/app/_components/inspector/inspector-column';
import { DatePlaceLine } from '@/app/dashboard/[eventId]/vendors/_components/date-place-line';
import { buildShortlistFolders, categoryKeyForAdd } from '@/lib/shortlist-taxonomy';
import { LAB_SHOE_SERVICE_LABELS, labShoesTaxonomy } from './info-fixtures';
import { WEDDING_TILES_BY_PARENT } from '@/lib/taxonomy';
import { buildFindList, FIND_GROUP_OF_TILE, pickFindHeaderPhotos, popularTilesFor } from '@/lib/supplier-find';
import { Search } from 'lucide-react';
import { LAB_SEED_CATEGORY_PHOTOS } from './seed-photos';
import { homeTileForRow, LOCKED_VENDOR_STATUSES } from '@/lib/shortlist-taxonomy';
import { FindCategoryList } from '@/app/dashboard/[eventId]/vendors/_components/find-category-list';
import { resolveBenchRing } from '@/lib/explore-in-plan';
import { type LiveTallyBase } from '@/lib/suppliers-shell';
import { SuppliersLabStage } from './lab-stage';
import { LabShell } from '@/app/dev/_components/lab-shell';
import { LabBench } from './lab-bench';
import { MALL_REAL_GUESTS, mallRealFixtures } from './mall-fixtures';
import { labSupplierShare } from '../lab-supplier-share';
import { renderUrlQrSvg } from '@/lib/qr';
import {
  LAB_ADDED_ROW,
  labAddedRowPriced,
  LAB_CARDS,
  LAB_CLAIM_URL,
  LAB_ENRICHMENT,
  LAB_EVENT,
  LAB_FIND_COUNTS,
  LAB_ROWS,
  LAB_STANDINGS,
  labDunkinRow,
  labInviteStatuses,
  labOwnRow,
} from './fixtures';
import { LabSuppliersShell } from './lab-build';
import { BookedBody } from '@/app/dashboard/[eventId]/vendors/_components/booked-body';
import { labServiceCounts } from '@/app/dev/count-fixtures';
import { LabBookedStandIns } from './lab-booked';
import { labBookedBudget, labBookedMoney, labBookedNow, labBookedView, labTeamRows, type LabBookedOptions } from './booked-fixtures';
import { ordersWaitingCount } from '@/lib/suppliers-shell';
import { priceToday } from '@/lib/price-summary';
import { BookedBudgetSection } from '@/app/dashboard/[eventId]/vendors/_components/booked-budget';
import { moneyStageOf } from './money-pair';
import { LabFactSheets } from './lab-fact-sheets';
import type { LabFactOptions } from './fact-sheet-fixtures';
import type { DateFit } from '@/lib/calendar-truth';
import { SuppliersSettingsRows } from '@/app/dashboard/[eventId]/vendors/_components/suppliers-settings-rows';
import type { SuppliersSettingsView } from '@/lib/suppliers-settings';
import { formatPhp } from '@/lib/php';
import { stillNeededOf, type PlanTaskDate } from '@/lib/suppliers-face';
import { planGroupForTile } from '@/lib/shortlist-taxonomy';
import { LAB_BUILD_TILES } from './build-fixtures';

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
    const wake = one('type') === 'wake';
    const eventType = wake ? 'wake' : 'wedding';
    const bookedTiles = one('findfail') === '1' ? null : new Set(['reception', 'photo_video']);
    const list = buildFindList({
      // No database: no Admin › Scope categories — a wedding drops a wake's own services the way its scope does.
      folders: buildShortlistFolders({ vendorRows: [], eventType, faithSet: new Set(), eventId: LAB_EVENT }).map((f) => ({
        ...f,
        tiles: wake ? f.tiles : f.tiles.filter((t) => (FIND_GROUP_OF_TILE as Record<string, string>)[t.tile] !== 'farewell'),
      })),
      eventType,
      solemn: wake,
      booked: bookedTiles,
      counts: LAB_FIND_COUNTS,
    });
    // /public paths are used verbatim by the read's resolver (`displayUrlForCatalogueArt`), so the refs ARE the URLs.
    const refs = pickFindHeaderPhotos(list, one('nophotos') === '1' ? {} : LAB_SEED_CATEGORY_PHOTOS);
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
          <FindCategoryList eventId={LAB_EVENT} list={withPhotos} bookedMeasured={bookedTiles !== null} eventType={eventType} solemn={wake} />
        </div>
      </LabShell>
    );
  }
  const empty = one('empty') === '1';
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
  const claimQrSvg = await renderUrlQrSvg(LAB_CLAIM_URL);
  // The self-added supplier's Share (Find → a card added by hand): the real message and card, on Tita's sample facts.
  const supplierShare = await labSupplierShare(
    {
      shopName: "Tita Baby's Catering",
      contactPerson: 'Maria Santos',
      eventWord: 'wedding',
      eventDate: '2026-12-18',
      datePrecision: 'day',
      service: 'Catering',
      hostsName: 'Ana & Paolo',
      services: ['Catering'],
    },
    LAB_CLAIM_URL,
  );

  const factOptions: LabFactOptions = {
    help: one('help') === 'none' || one('help') === 'unread' || one('help') === 'nomonth' ? (one('help') as 'none' | 'unread' | 'nomonth') : 'ok',
    notSet: one('cal') === 'notset',
    change: one('change') === '1',
    venues: one('venues') === 'none' ? 'none' : 'booked',
  };
  const sheetParam = one('sheet');
  // `&shoes=1|written` — a category the owner added in Admin that no code map knows (info-fixtures.ts).
  const shoes = one('shoes') === '1' || one('shoes') === 'written' ? one('shoes') : null;
  const folders = buildShortlistFolders({
    taxonomy: shoes ? labShoesTaxonomy(shoes === 'written') : undefined,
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
    eventType: 'wedding',
    faithSet: new Set(),
    eventId: LAB_EVENT,
    lockHandshakeEnabled: true,
    plannedTiles: one('planned') === '1' ? new Set(['hmua', 'florist']) : shoes ? new Set(['shoes']) : undefined,
  });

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
  const ring = resolveBenchRing({ tiles: ringTiles, excludedTiles: [], pinnedTile: one('open'), starterTiles: [...popularTilesFor('wedding')], listedOnly: true });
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
  // The bottom search's empty state — the Find page's own list (`FindCategoryList`) on the lab's scope:
  // the bench folders with no rows (as `readFindList` builds them), booked = the fixtures' locked rows.
  // `&findfail=1` — the booked read was refused (no row may say "Booked ✓").
  const findBooked = one('findfail') === '1'
    ? null
    : new Set(
        rows
          .filter((r) => LOCKED_VENDOR_STATUSES.includes(r.status ?? ''))
          .map((r) => homeTileForRow({ category: r.category }))
          .filter((t): t is NonNullable<typeof t> => t != null),
      );
  const findList = buildFindList({
    // No database here, so no Admin › Scope categories: drop a wake's own services the way a wedding's scope does.
    folders: buildShortlistFolders({ vendorRows: [], eventType: 'wedding', faithSet: new Set(), eventId: LAB_EVENT }).map((f) => ({
      ...f,
      tiles: f.tiles.filter((t) => (FIND_GROUP_OF_TILE as Record<string, string>)[t.tile] !== 'farewell'),
    })),
    eventType: 'wedding',
    solemn: false,
    booked: findBooked,
    counts: LAB_FIND_COUNTS,
  });
  const findPanel = (
    <FindCategoryList eventId={LAB_EVENT} list={findList} bookedMeasured={findBooked !== null} eventType="wedding" solemn={false} />
  );
  const bench = (
    <LabBench
      key={`sl-${one('open') ?? ''}`}
      fail={one('fail') === '1'}
      sheetFail={one('sheetfail') === '1'}
      slow={one('slow') === '1'}
      writeFail={one('writefail') === '1'}
      findDates={one('dates')}
      findCards={one('cards')}
      folders={folders}
      eventId={LAB_EVENT}
      // 📍 `&near=both` — the event has a reception AND a ceremony pin, so the ⇅'s Sort offers "Nearest to reception"
      // · "Nearest to ceremony" (owner 2026-10-30); absent → the shipped single "Nearest" row.
      nearOptions={
        one('near') === 'both'
          ? nearRows({ reception: { latitude: 14.1, longitude: 120.94 }, ceremony: { latitude: 14.56, longitude: 121.02 } })
          : undefined
      }
      standings={LAB_STANDINGS}
      initialOpenTile={one('open')}
      starterTiles={[...popularTilesFor('wedding')]}
      serviceCardByVendorId={mallReal ? mallReal.cards : LAB_CARDS}
      mallEvent={mallReal ? { guests: one('guests') === 'none' ? null : MALL_REAL_GUESTS, askVenue: one('venue') === 'none' } : undefined}
      payHrefByVendorId={{ 'v-seda': `/dev/suppliers-lab?open=reception` }}
      inviteStatusByVendorId={one('links') === 'fail' ? null : labInviteStatuses(Date.now())}
      selfAddedPriceLines={basisSample ? { 'v-tita': { basis: basisSample.basis, count: basisSample.count } } : undefined}
      claimQrSvg={claimQrSvg}
      supplierShare={supplierShare}
      unread={{ pairs: [['t-lola', 2]], measured: true }}
      findPanel={findPanel}
      inspiration={labInspiration(one('insp'))}
      convergence={
        one('date') === 'set'
          ? { tone: 'anchored', headline: 'Your date is set: Sat, Dec 12, 2026', detail: 'Every card below shows whether that supplier is free that day.' }
          : one('date') === 'conflict'
            ? {
                tone: 'conflict',
                headline: 'No single date works — swap one',
                detail: 'Kusina Talahib and Tanglaw Frames share no free day in the dates you are considering. Drop one of them from your build and the rest of your suppliers line up again.',
              }
            : null
      }
    />
  );

  /* 🧭 THE FACE (owner 1 Dec 2026, drawing S1): Build's own lines with nobody booked, dated by fixture Planning Stage
     tasks. `&face=0` — the shipped list without it; `&tasks=fail` — the task read refused; `&tasks=none` — no dates. */
  const labTasks: PlanTaskDate[] | null =
    one('tasks') === 'fail'
      ? null
      : one('tasks') === 'none'
        ? []
        : [
            { templateKey: 'book_caterer', dateIso: '2026-03-14' },
            { templateKey: 'order_cake', dateIso: '2026-04-02' },
          ];
  const labLines = LAB_BUILD_TILES.map((t) => ({ tile: t.tile, label: t.label, booked: t.vendors.some((x) => x.status === 'locked') ? t.vendors[0] : null }));
  const labFace =
    one('face') === '0'
      ? null
      : { stillNeeded: stillNeededOf({ lines: labLines, tasks: labTasks, groupOfTile: planGroupForTile }), categoriesTotal: labLines.length };

  const body = (
      <section className="sn-col max-w-none" data-lab-suppliers="">
        <LabSuppliersShell
          // ⚙ Suppliers ⚙ (2026-10-27) — the REAL sheet over a fixture; `&settings=1` opens it.
          settingsSlot={<SuppliersSettingsRows eventId={LAB_EVENT} view={LAB_SUPPLIERS_SETTINGS} buildLine={one('face') === '0' ? null : `This build · ${formatPhp(1_056_000)}`} />}
          settingsOpenAtFirst={one('settings') === '1'}
          start={one('build')}
          answer={one('answer')}
          covers={covers}
          eventId={LAB_EVENT}
          initialTab={one('mode') === 'booked' ? 'budget' : one('tab') === 'build' ? 'build' : one('tab') === 'budget' ? 'budget' : 'shortlist'}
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
          // Batch 5 join: on Find the shell counts Build N/M live from the Find fixtures (b3fix, main); on the Build tab
          // the lab shell's own Build-body view is the count (`lab-build.tsx`), so the live base is not handed over there.
          liveTally={one('tab') === 'build' ? null : liveTally}
          bookedCount={booked}
          // 📦 The orders badge, read the page's way from the fixture rows (`ordersWaitingCount`).
          ordersCount={ordersWaitingCount(labTeamRows(bookedOpts))}
          shortlistSlot={<InspectorLayout paramKey="inspect" hasSelection={false} master={bench} inspector={null} />}
          bookedSlot={
            <LabBookedStandIns payFail={one('payfail') === '1'} paySlow={one('payslow') === '1'} whereFail={one('wherefail') === '1'} money={bookedOpts.money} today={priceToday(labBookedNow(bookedOpts))}>
              <BookedBody
                  eventId={LAB_EVENT}
                  firstOpen={one('bkopen') ?? null}
                  counts={labServiceCounts({ catering: 'v-bituin', cateringShop: 'Bituin Catering' })}
                  face={labFace}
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
      </section>
  );
  /* `&shell=1` — the REAL One Shell (rail + bar, `boundary="tab"`) instead of the stand-ins. */
  if (one('shell') === '1') return <LabShell eventId={LAB_EVENT}>{body}</LabShell>;
  return <SuppliersLabStage>{body}</SuppliersLabStage>;
}
