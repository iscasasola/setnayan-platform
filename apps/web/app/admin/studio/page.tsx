import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  Globe,
  Video,
  Sparkles,
  Newspaper,
  Images,
  Film,
  Music,
  Palette,
  Share2,
  Trophy,
  BookOpen,
  Tag,
  Gift,
  Clapperboard,
  Shirt,
  Megaphone,
  Hammer,
} from 'lucide-react';
import { WebsiteSurface } from './_surfaces/website-surface';
import { RevealStudioSurface } from './_surfaces/reveal-studio-surface';
import { RecapsSurface } from './_surfaces/recaps-surface';
import { RealStoriesSurface } from './_surfaces/real-stories-surface';
import { StorytellersSurface } from './_surfaces/storytellers-surface';
import { PatiktokSurface } from './_surfaces/patiktok-surface';
import { SongsSurface } from './_surfaces/songs-surface';
import { MoodboardLibrarySurface } from './_surfaces/moodboard-library-surface';
import { SpotlightAwardsSurface } from './_surfaces/spotlight-awards-surface';
import { JournalSpotlightsSurface } from './_surfaces/journal-spotlights-surface';
import { DiscountCodesSurface } from './_surfaces/discount-codes-surface';
import { ReferralsSurface } from './_surfaces/referrals-surface';
import { SocialQueueSurface } from './_surfaces/social-queue-surface';
import { FacebookAdsSurface } from './_surfaces/facebook-ads-surface';
import { GownFabricTypesSurface } from './_surfaces/gown-fabric-types-surface';
import { MakersSurface } from './_surfaces/makers-surface';

import { requireAdmin } from '@/lib/admin/require-admin';
import FrontDoorVideosPage from '../background-videos/page';
import WebsiteMediaPage from '../website-media/page';
import HubMusicPage from '../hub-music/page';
import { mountView, type SearchParamsRecord } from '@/app/admin/_components/merged-view';
/**
 * Studio Studio (slice 1) — the tabbed /admin/studio shell that consolidates
 * the Studio menu (the `media` group in ADMIN_NAV_GROUPS) into one surface.
 * The Studio menu has 13 surfaces — too many for a horizontal pill strip (it
 * would blow past the ≤5-pill rule), so this shell uses a VERTICAL NAV RAIL
 * grouped into two labeled sections (Content · Marketing), mirroring the final
 * IA. On mobile the rail collapses to a single horizontally-scrollable strip.
 *
 * Slices 1–2 wired all 8 Content surfaces inline via ?tab=; slice 3 wires 4 of
 * the 5 Marketing surfaces (Spotlight Awards · Journal Spotlights · Discount
 * codes · Referrals). Only Social queue still links OUT to its still-standalone
 * legacy route (converted in slice 4) so the full IA is visible and nothing is
 * a dead link — exactly the Accounts Studio TAB_STRIP pattern.
 *
 * The shared sidebar matcher is query-aware (#2796), so repointing sidebar
 * hrefs to /admin/studio?tab=<key> lights the right item without double-
 * lighting siblings.
 *
 * force-dynamic: the wired surface bodies do admin-client reads
 * (createAdminClient) so this must never be statically generated.
 */
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Studio · Admin' };

// The WIRED tabs this slice renders inline (grows in later slices).
const TABS = [
  'website',
  'reveal-studio',
  'recaps',
  'real-stories',
  'storytellers',
  'patiktok',
  'songs',
  'moodboard-library',
  'fabric-types',
  'makers',
  'spotlight-awards',
  'journal-spotlights',
  'discount-codes',
  'referrals',
  'social-queue',
  'facebook-ads',
] as const;
type Tab = (typeof TABS)[number];

// First value of a (possibly-array) search param — Next passes ?x=a&x=b as an
// array. Guards every param read below against that shape.
function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

function coerceTab(v: string | undefined): Tab {
  return (TABS as readonly string[]).includes(v ?? '') ? (v as Tab) : 'website';
}

// The full 14-item Studio IA, grouped Content · Marketing (Storytellers joined
// as the 14th sibling — PR-D 2026-07-16). `wired` items render
// inline via ?tab=; the not-yet-wired items link out to their still-standalone
// legacy routes (converted to real tabs in later slices) so the final IA is
// visible and nothing is a dead link. Later slices flip `wired:true` + add a
// render branch, exactly like the Accounts Studio TAB_STRIP.
type RailItem = {
  key: string;
  label: string;
  icon: typeof Globe;
  group: 'Content' | 'Marketing';
  wired: boolean;
  legacyHref: string;
};

const RAIL: RailItem[] = [
  // ── Content (9) ─────────────────────────────────────────────────────────
  { key: 'website', label: 'Website', icon: Globe, group: 'Content', wired: true, legacyHref: '/admin/website' },
  { key: 'reveal-studio', label: 'Reveal Studio', icon: Sparkles, group: 'Content', wired: true, legacyHref: '/admin/reveal-studio' },
  { key: 'real-stories', label: 'Real Stories', icon: Newspaper, group: 'Content', wired: true, legacyHref: '/admin/real-stories' },
  // Storytellers (PR-D 2026-07-16) — chapter featuring for the /realstories
  // "From Our Storytellers" shelf. Born inside the studio hub (no legacy
  // standalone route ever existed), so legacyHref is its own tab URL.
  { key: 'storytellers', label: 'Storytellers', icon: Clapperboard, group: 'Content', wired: true, legacyHref: '/admin/studio?tab=storytellers' },
  { key: 'recaps', label: 'Recaps', icon: Images, group: 'Content', wired: true, legacyHref: '/admin/recaps' },
  { key: 'patiktok', label: 'Patiktok', icon: Film, group: 'Content', wired: true, legacyHref: '/admin/patiktok' },
  { key: 'songs', label: 'Songs', icon: Music, group: 'Content', wired: true, legacyHref: '/admin/songs' },
  { key: 'moodboard-library', label: 'Moodboard library', icon: Palette, group: 'Content', wired: true, legacyHref: '/admin/moodboard-library' },
  // 👗 The Attire Maker's fabric-type registry (gown maker step B5b; owner Q4: Setnayan admin only). Born inside the
  // studio hub, so its legacyHref is its own tab URL.
  { key: 'fabric-types', label: 'Fabric types', icon: Shirt, group: 'Content', wired: true, legacyHref: '/admin/studio?tab=fabric-types' },
  // 🛡 Owner 30 Nov: a Setnayan admin opens the Cake, Gown and Shoe makers at any time (suppliers still buy them). Born
  // inside the studio hub, so its legacyHref is its own tab URL.
  { key: 'makers', label: 'Makers', icon: Hammer, group: 'Content', wired: true, legacyHref: '/admin/studio?tab=makers' },
  // ── Marketing (5) ───────────────────────────────────────────────────────
  { key: 'social-queue', label: 'Social queue', icon: Share2, group: 'Marketing', wired: true, legacyHref: '/admin/social-queue' },
  // 📣 Setnayan's own Meta ads (owner 2026-11-30). Born inside the studio hub, so legacyHref is its own tab URL.
  { key: 'facebook-ads', label: 'Facebook ads', icon: Megaphone, group: 'Marketing', wired: true, legacyHref: '/admin/studio?tab=facebook-ads' },
  { key: 'journal-spotlights', label: 'Journal Spotlights', icon: BookOpen, group: 'Marketing', wired: true, legacyHref: '/admin/journal-spotlights' },
];

const GROUPS = ['Content', 'Marketing'] as const;

function railHref(item: RailItem): string {
  return item.wired ? `/admin/studio?tab=${item.key}` : item.legacyHref;
}

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function AdminStudioPage({ searchParams }: Props) {
  await requireAdmin(); // ⇒ a Setnayan admin from here on (the Makers tab's `setnayanAdmin: true` rests on this line)
  const search = await searchParams;
  const tab = coerceTab(first(search.tab));

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 lg:flex-row lg:gap-8 lg:px-8">
      {/* Vertical nav rail — two labeled groups (Content · Marketing). On lg+
          it's a fixed ~15rem left column; below lg it collapses to a single
          horizontally-scrollable strip so it never eats the screen. */}
      <nav
        aria-label="Studio sections"
        className="shrink-0 lg:w-60"
      >
        {/* Desktop: stacked groups. Mobile: one horizontal scroll strip. */}
        <div className="flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:gap-4 lg:overflow-visible lg:pb-0">
          {GROUPS.map((group) => (
            <div key={group} className="flex shrink-0 items-center gap-1 lg:flex-col lg:items-stretch lg:gap-1">
              <p className="hidden px-3 pb-1 lg:block text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70">
                {group}
              </p>
              {RAIL.filter((i) => i.group === group).map((item) => {
                const active = item.wired && item.key === tab;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.key}
                    href={railHref(item)}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors lg:whitespace-normal ${
                      active
                        ? 'bg-terracotta/10 text-terracotta-700'
                        : 'text-ink/65 hover:bg-ink/5 hover:text-ink'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </div>
      </nav>

      {/* Active surface body. */}
      <div className="min-w-0 flex-1">
        {tab === 'reveal-studio' ? (
          <RevealStudioSurface />
        ) : tab === 'recaps' ? (
          <RecapsSurface ok={first(search.ok) ?? null} error={first(search.error) ?? null} />
        ) : tab === 'real-stories' ? (
          <RealStoriesSurface ok={first(search.ok)} error={first(search.error)} />
        ) : tab === 'storytellers' ? (
          <StorytellersSurface ok={first(search.ok)} error={first(search.error)} />
        ) : tab === 'patiktok' ? (
          <PatiktokSurface />
        ) : tab === 'songs' ? (
          <SongsSurface
            q={first(search.q)}
            merged={first(search.merged)}
            deleted={first(search.deleted)}
            curated={first(search.curated)}
            error={first(search.error)}
          />
        ) : tab === 'moodboard-library' ? (
          <MoodboardLibrarySurface />
        ) : tab === 'fabric-types' ? (
          <GownFabricTypesSurface />
        ) : tab === 'makers' ? (
          <MakersSurface viewer={{ setnayanAdmin: true }} />
        ) : tab === 'spotlight-awards' ? (
          <SpotlightAwardsSurface ok={first(search.ok)} error={first(search.error)} />
        ) : tab === 'journal-spotlights' ? (
          <JournalSpotlightsSurface ok={first(search.ok)} error={first(search.error)} />
        ) : tab === 'discount-codes' ? (
          <DiscountCodesSurface
            filter={first(search.filter)}
            created={first(search.created)}
            updated={first(search.updated)}
            disabled={first(search.disabled)}
            enabled={first(search.enabled)}
          />
        ) : tab === 'referrals' ? (
          <ReferralsSurface />
        ) : tab === 'social-queue' ? (
          <SocialQueueSurface
            posted={first(search.posted)}
            vendor_posted={first(search.vendor_posted)}
            taken_down={first(search.taken_down)}
            settings_saved={first(search.settings_saved)}
            pulled={first(search.pulled)}
            posted_now={first(search.posted_now)}
            retried={first(search.retried)}
            body_saved={first(search.body_saved)}
            announcement_created={first(search.announcement_created)}
            evergreen_saved={first(search.evergreen_saved)}
            moved={first(search.moved)}
            photo_added={first(search.photo_added)}
            left_on_fb={first(search.left_on_fb)}
            at={first(search.at)}
            error={first(search.error)}
          />
        ) : tab === 'facebook-ads' ? (
          <FacebookAdsSurface
            view={first(search.view)}
            ok={first(search.ok)}
            error={first(search.error)}
            detail={first(search.detail)}
            remaining={first(search.remaining)}
            over={first(search.over)}
            post={first(search.post)}
          />
        ) : (
          <WebsiteSurface page={first(search.page)} />
        )}
      </div>
    </div>
  );
}

/**
 * ➕ ADMIN REORG v7 (owner 17 Nov 2026) — Catalogue › Studio · What ▾ — Templates & media + Stories & social as one page (call 13).
 * Each extra view MOUNTS its old page's body unchanged (`merged-view.ts`); the old address forwards here with
 * `?tab=` preselected (`lib/admin/admin-pages.ts`). Every other `?tab=` is this page's own, as before.
 */
const MERGED_VIEWS = {
  'background-videos': FrontDoorVideosPage,
  'website-media': WebsiteMediaPage,
  'hub-music': HubMusicPage,
} as const;

export default async function AdminMergedHost(props: { searchParams?: Promise<SearchParamsRecord> }) {
  const sp: SearchParamsRecord = (await props.searchParams) ?? {};
  const raw = sp.tab;
  const key = Array.isArray(raw) ? raw[0] : raw;
  // Discount codes and Referrals moved to Money › Offers & gifts (owner call 12), and the Spotlight Awards fold into its
  // Badges & seals (#7827, dd7d05f1): their old tab forwards, query kept.
  if (key === 'discount-codes' || key === 'referrals' || key === 'spotlight-awards') {
    const q = new URLSearchParams();
    for (const [k, val] of Object.entries(sp)) if (k !== 'tab') for (const x of [val].flat()) if (x !== undefined) q.append(k, x);
    q.set('view', key === 'spotlight-awards' ? 'badges' : key);
    redirect(`/admin/offers?${q.toString()}`);
  }
  if (key && key in MERGED_VIEWS) return mountView(MERGED_VIEWS[key as keyof typeof MERGED_VIEWS], sp);
  return mountView(AdminStudioPage, sp);
}
