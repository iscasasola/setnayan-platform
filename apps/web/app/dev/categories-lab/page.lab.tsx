/**
 * /dev/categories-lab — the four-level Categories map (🌳 ③b) with NO sign-in, for the side-by-side with
 * the approved prototype (corpus prototypes/admin_taxonomy_four_levels_2026-10-26/interactive-v4.html).
 * DEV-ONLY: production builds 404 this route (`the-lab-never-ships.test.ts`), the same kill-switch as the
 * other labs.
 *
 * Why it exists: /admin/categories needs an admin session and the service-role key, and a local checkout has
 * neither (`createAdminClient()` falls back to the anon key in `next dev`), so an admin screenshot taken
 * locally is EMPTY, not merely incomplete. This lab draws the REAL `FourLevelMap` and the REAL drawer panels
 * from the same loaders: the category tree, services and cards come from whatever the anon key may read; the
 * parts, which only a signed-in account may read, come from the reader's own seed (expanded the way the
 * backfill did) when the table read is refused. Writes do nothing here (they need an admin).
 *
 *   ?in=c:<category>     stand on a category   · &at=s:<service> select a service (the Finder shift)
 *   ?open=g:|c:|s:|p:|k:  open a drawer         · &q=… / &show=needs|parts|nosvc-cat|nosvc-part|hidden
 *   &cards=fixture        three LAB FIXTURE cards on Function Hall (titled "(lab) …"), for the Cards column
 *   &one=on|off           LAB FIXTURE: draw every category's One per event switch at that value — before migration
 *                         20271296971721 reaches the database the switch is unreadable (the panel says so)
 *   &svc=written|empty    LAB FIXTURE (plan D4): with no database the services read is refused, so add ONE
 *                         "(lab) Fixture service" under the first category — its ⓘ text "(lab fixture) …" when
 *                         `written`, unwritten when `empty` — to draw the service drawer's "ⓘ text" field and the
 *                         ⓘ suppliers see. Open it with &open=s:lab_fixture_service. Never a real definition.
 *   &words=fixture        LAB FIXTURE: Show ▾ › Words waiting with three "(lab)" words and the REAL "Approve all" above
 *                         it (owner 3 Dec 2026). Pressing it posts the real door, which refuses here (no admin).
 */
import { notFound } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { PLAN_GROUPS } from '@/lib/wedding-plan-groups';
import { NAV_ICON_NAMES } from '@/lib/nav-icons';
import { fallbackInspirationParts } from '@/lib/inspiration-parts';
import { canonicalServicesForSlot } from '@/lib/moodboard-gallery';
import { readMapParams, readState, type SearchParamsRecord } from '@/app/admin/categories/_components/back';
import { CategoryPanel, GroupPanel, ServicePanel, type CategoriesPanelData } from '@/app/admin/categories/_components/category-panels';
import { FourLevelMap } from '@/app/admin/categories/_components/four-level-map';
import { cardById, partByKey, type MapCard, type MapData } from '@/app/admin/categories/_components/four-level-model';
import { GROUP_DEFAULT_ICON } from '@/app/admin/categories/_components/group-icons';
import { loadCategories, loadRefinementCards, loadVocab, paperworkTileId } from '@/app/admin/categories/_components/load';
import { loadMapData } from '@/app/admin/categories/_components/load-map';
import { CardPanel, PartPanel } from '@/app/admin/categories/_components/map-panels';
import { ApproveAllWords } from '@/app/admin/categories/_components/drawer-kit';
import { CategoriesList as CategoriesListPane } from '@/app/admin/categories/_components/list-pane';

export const dynamic = 'force-dynamic';

function first(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? '';
}

/** The parts from the reader's seed, expanded through the categories exactly as the ③a backfill did. */
function seedParts(): MapData['parts'] {
  const seed = fallbackInspirationParts();
  return seed.parts
    .filter((p) => p.kind === 'part' && p.homeCategoryId)
    .map((p) => ({ key: p.slotKey, label: p.label, home: p.homeCategoryId!, services: canonicalServicesForSlot(p.slotKey, seed), hidden: p.hidden }));
}

function fixtureCards(d: MapData): MapCard[] {
  if (!d.services.some((s) => s.key === 'function_hall')) return [];
  return [
    { id: 'lab-1', title: '(lab) Grand ballroom, 300 pax', price: 150000, active: true, service: 'function_hall', shopId: 'lab', shopName: 'Lab fixture shop', shopPublic: true, photoUrl: null },
    { id: 'lab-2', title: '(lab) Function hall, half-day', price: 45000, active: false, service: 'function_hall', shopId: 'lab', shopName: 'Lab fixture shop', shopPublic: true, photoUrl: null },
    { id: 'lab-3', title: '(lab) Garden hall, 150 pax', price: 85000, active: true, service: 'function_hall', shopId: 'lab2', shopName: 'Lab fixture shop 2', shopPublic: false, photoUrl: null },
  ];
}

/** LAB FIXTURE: three waiting words, labelled "(lab)" — never a real row. */
const LAB_WORDS = [
  { phrase: '(lab) bulaklak', en: 'Florist', canonical: 'florals', id: 900001 },
  { phrase: '(lab) kanta', en: 'Live Band', canonical: 'live_band', id: 900002 },
  { phrase: '(lab) litrato', en: 'Photography', canonical: 'photography', id: 900003 },
].map((w) => ({
  service: { canonical: w.canonical, en: w.en } as never,
  word: { id: w.id, phrase: w.phrase, live: false, source: 'proposed' },
}));

export default async function CategoriesLabPage({ searchParams }: { searchParams: Promise<SearchParamsRecord> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  const sp = await searchParams;
  const state = readState(sp);
  const at = readMapParams(sp);
  const admin = createAdminClient();
  const openTile = state.open.startsWith('c:') ? state.open.slice(2) : null;
  const [vocab, cats] = await Promise.all([loadVocab(admin, { readiness: false }), loadCategories(admin, openTile)]);
  let data = await loadMapData(admin, cats);
  const seeded = !data.partsRead;
  if (seeded) data = { ...data, parts: seedParts(), partsRead: true };
  if (first(sp.cards) === 'fixture') {
    const cards = [...data.cards, ...fixtureCards(data)];
    data = { ...data, cards, cardsRead: true, services: data.services.map((s) => ({ ...s, cards: cards.filter((c) => c.service === s.key).length })) };
  }

  const oneFixture = first(sp.one);
  if (oneFixture === 'on' || oneFixture === 'off') {
    for (const c of cats.categories) if (c.onePerEvent === null) c.onePerEvent = oneFixture === 'on';
  }

  const svcFixture = first(sp.svc);
  if ((svcFixture === 'written' || svcFixture === 'empty') && cats.categories[0]) {
    cats.services.push({
      canonical: 'lab_fixture_service',
      en: '(lab) Fixture service',
      tl: null,
      tileId: cats.categories[0].id,
      faith: null,
      ph: false,
      rental: false,
      tradition: false,
      hidden: false,
      dietary: null,
      secondaryTiles: [],
      eventTypes: null,
      schemaVersion: 1,
      sharedGroups: [],
      fields: [],
      words: [],
      askedFor: 0,
      hint: svcFixture === 'written' ? '(lab fixture) The one line the owner writes in Admin › Categories.' : null,
    });
  }

  const panelData: CategoriesPanelData = {
    groups: cats.groups,
    categories: cats.categories,
    services: cats.services,
    deadlines: cats.deadlines,
    planGroups: PLAN_GROUPS.map((g) => ({ id: g.id, label: g.label, catalogTile: g.catalogTile ?? null, catalogFolder: g.catalogFolder })),
    paperworkTileId: paperworkTileId(),
    eventLabels: vocab.eventLabels,
    religions: vocab.religions,
    iconNames: NAV_ICON_NAMES,
    groupDefaultIcon: GROUP_DEFAULT_ICON,
  };

  let panel = null;
  if (state.open.startsWith('g:')) {
    const g = cats.groups.find((x) => x.id === state.open.slice(2));
    if (g) panel = <GroupPanel group={g} data={panelData} state={state} />;
  } else if (openTile) {
    const c = cats.categories.find((x) => x.id === openTile);
    if (c) {
      const { cards, failed } = await loadRefinementCards(admin, c.id);
      panel = <CategoryPanel category={c} cards={cards} cardsFailed={failed} data={panelData} state={state} map={data} />;
    }
  } else if (state.open.startsWith('s:')) {
    const s = cats.services.find((x) => x.canonical === state.open.slice(2));
    if (s) panel = <ServicePanel service={s} data={panelData} state={state} map={data} />;
  } else if (state.open.startsWith('p:')) {
    const p = partByKey(data, state.open.slice(2));
    if (p) panel = <PartPanel part={p} data={data} state={state} />;
  } else if (state.open.startsWith('k:')) {
    const cd = cardById(data, state.open.slice(2));
    if (cd) panel = <CardPanel card={cd} data={data} state={state} />;
  }

  return (
    <main className="mx-auto w-full max-w-[1400px] bg-cream px-4 py-6 sm:px-6 lg:px-8" data-lab="categories">
      <h1 className="mb-1 text-xl font-semibold text-ink">Categories &amp; event types</h1>
      <p className="mb-3 text-xs text-ink/70">
        Dev lab · the real map on {cats.tax.source === 'db' ? 'the live tree (read-only)' : 'the code copy'}
        {seeded ? ' · parts from the seed (signed out, the parts read is refused)' : ''}
        {first(sp.cards) === 'fixture' ? ' · three “(lab)” fixture cards on Function Hall' : ''}
        {first(sp.one) ? ` · One per event drawn ${first(sp.one)} (lab fixture)` : ''}
        {svcFixture ? ` · one “(lab)” fixture service, ⓘ text ${svcFixture}` : ''}
      </p>
      {first(sp.words) === 'fixture' ? (
        <section className="mb-6 max-w-md" data-lab-words="">
          <ApproveAllWords ids={LAB_WORDS.map(({ word }) => word.id)} />
          <CategoriesListPane state={{ ...state, show: 'words' }} groups={[]} unfiled={[]} waiting={LAB_WORDS} requests={[]} eventLabel={{}} failed={false} />
        </section>
      ) : null}
      <FourLevelMap
        data={data}
        start={{ in: at.in, at: at.at, open: state.open }}
        q={state.q}
        show={state.show}
        drawer={panel}
        counts={`${cats.groups.length} groups · ${cats.categories.length} categories · ${cats.failed.includes('services') ? '—' : cats.services.length} services`}
        groupDefaultIcon={GROUP_DEFAULT_ICON}
        basePath="/dev/categories-lab"
      />
    </main>
  );
}
