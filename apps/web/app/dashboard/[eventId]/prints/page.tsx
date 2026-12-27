import { getCurrentUser } from '@/lib/auth';
import { eventMemberTypeOnce } from '@/lib/event-membership-once';
import { resolveProfileByEvent, surfaceEnabled } from '@/lib/event-type-profile';
import { readEventNeedsFor } from '@/lib/event-needs-read.server';
import { getHostUserId } from '@/lib/host-gate';
import { createClient } from '@/lib/supabase/server';
import LaunchHubPage from '../launch/page';
import { AccessUnread } from '../_components/hosts-only-page';
import { HostsKeepThis, PRINTS_KEPT_WHY } from '../_components/hosts-keep-this';
import { PrintsToSave } from './prints-to-save';
import { PRINTS_PAGE_CARRY, PRINTS_PAGE_LABEL, PRINTS_PAGE_SURFACE, printsPageItem } from '@/lib/prints-page';

export const metadata = { title: PRINTS_PAGE_LABEL };

type Props = {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const one = (v: string | string[] | undefined): string | undefined => (typeof v === 'string' ? v : undefined);

/**
 * /dashboard/[eventId]/prints — 🖨 PRINTS, ITS OWN PAGE (R8 · owner 2026-10-27, verbatim: *"Prints leaves Studio. It keeps
 * its own page (the approved swipe carousel) and Home gets a Prints line that opens it. No new bottom tab."* —
 * DECISION_LOG "PRINTS LEAVES STUDIO …"; build plan `EVENT_MENU_REORG_BUILD_PLAN_2026-10-27.md` step 7b).
 *
 * 🔑 NOTHING HERE IS REDRAWN. It is the Maker's own page (`../launch/page.tsx`) — the same reads, the same draft bar,
 * the same Details page — told to draw Prints alone (`PRINTS_PAGE_SURFACE`, a key no address can carry), so the swipe
 * carousel, ⚙ Print settings, Download ▾, View as ▾, the share icon, every print format and "Changed since you printed"
 * are the shipped ones, byte for byte. The shell names the page "Prints" where Stages | Studio stood (`printsPage`).
 *
 * The address names the piece: `?item=<print>` (else "On every print", where the Studio tile opened), and it carries a
 * save's flash, a picked size and View as on (`PRINTS_PAGE_CARRY`). Opened from Home's Prints line; every old print
 * address of the Maker forwards here (`printsForward`).
 *
 * A coordinator working for the hosts has no Maker, and gets the same prints as files to save (`./prints-to-save.tsx`;
 * owner 2026-10-07, "Coordinator Access is Same as User Host of the event"). Anybody else reads whose page it is.
 */
/** Who is here: a host in the Maker, somebody working for the hosts who saves files, or a seat the prints are not for. */
async function printsViewer(eventId: string): Promise<'maker' | 'save' | 'kept' | 'unread'> {
  const user = await getCurrentUser();
  if (!user) return 'maker';
  const supabase = await createClient();
  const [member, needs, host, profile] = await Promise.all([
    eventMemberTypeOnce(supabase, eventId, user.id),
    readEventNeedsFor(supabase, eventId, 'PrintsPage'),
    getHostUserId(eventId),
    resolveProfileByEvent(eventId),
  ]);
  if (member.error) return 'unread';
  if ((member.data as { member_type?: string } | null)?.member_type === 'couple') return 'maker';
  if (host === null) return 'kept';
  return needs.hubDetails && surfaceEnabled(profile, 'website') ? 'save' : 'maker';
}

export default async function PrintsPage({ params, searchParams }: Props) {
  const { eventId } = await params;
  const viewer = await printsViewer(eventId);
  if (viewer === 'save') return <PrintsToSave eventId={eventId} />;
  if (viewer === 'unread') return <AccessUnread title={PRINTS_PAGE_LABEL} />;
  if (viewer === 'kept') return <HostsKeepThis title={PRINTS_PAGE_LABEL} kicker={PRINTS_PAGE_LABEL} why={PRINTS_KEPT_WHY} />;
  const sp = await searchParams;
  const carried = Object.fromEntries(PRINTS_PAGE_CARRY.map((k) => [k, one(sp[k])]));
  return (
    <LaunchHubPage
      params={params}
      searchParams={Promise.resolve({
        ...carried,
        tool: 'details',
        item: printsPageItem({ item: one(sp.item), menuFlash: Boolean(one(sp.menu_saved) || one(sp.menu_error)) }),
        [PRINTS_PAGE_SURFACE]: true,
      })}
    />
  );
}
