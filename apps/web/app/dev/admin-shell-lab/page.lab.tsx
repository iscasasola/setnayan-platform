/**
 * /dev/admin-shell-lab — the admin's five-tab shell on fixtures: no sign-in, no database. DEV-ONLY: production builds
 * 404 it, the same kill-switch as every `/dev/*` lab.
 *
 * Owner 13 Nov 2026, "admin has been ok'ed" (`Setnayan-specs/prototypes/admin_pub/`). Draws the REAL pieces the admin
 * layout mounts — the shared shell (`FrontDoorShell`), the five-tab rail (`AdminRailContext`), the pinned row and the
 * thumb row (`admin-tab-rows.tsx`), the bottom bar (`AdminBottomNav`) and the avatar sheet with its admin rows
 * (`AccountSwitcher`) — at any admin address, so a walk can screenshot each tab without a session:
 *
 *   ?at=/admin                         Work (default)
 *   ?at=/admin/payments                Money · To confirm
 *   ?at=/admin/accounts?tab=users      People · People
 *   ?at=/admin/categories              Catalogue · Categories
 *   ?at=/admin/app-performance         Insights · Overview
 *   ?at=/admin/secrets                 an avatar page (no tab lit)
 *   ?counts=fail                       every queue unread → "—", "Couldn't count — not the same as none"
 *   ?counts=empty                      every queue zero → "Nothing waiting", no badge
 *   ?at=/admin&mode=focus              Focus rows (L7 · D2): a list row goes to its page in one tap; a request row opens in place
 *   ?at=/admin/app-performance?tab=funnels&body=first-run
 *                                      Insights › Funnels' "First run (new hosts)" table — the REAL `FunnelTable` on fixture
 *                                      counts (the page reads `admin_first_run_funnel`, lib/admin/first-run.ts); add
 *                                      `&fail=1` for a refused read: "Couldn't read", never a column of zeroes
 *
 * The page body is a placeholder: this slice changes only the shell around each page, never the page — EXCEPT
 * Work › All (`?at=/admin`), which since slice 1b (13 Nov, "we do not want the old page") draws the REAL work list
 * (`QueuesTriageFeed`) on fixture counts, so the one Needs-action list can be walked busy / empty / failed.
 */
import { notFound } from 'next/navigation';
import '@/app/_components/frontdoor/front-door.css';
import { FrontDoorShell } from '@/app/_components/frontdoor/front-door-shell';
import { AdminRailContext } from '@/app/admin/_components/admin-rail-context';
import { AdminBottomNav } from '@/app/admin/_components/admin-bottom-nav';
import { AdminPinnedRow, AdminThumbRow } from '@/app/admin/_components/admin-tab-rows';
import { AccountSwitcher } from '@/app/_components/account-switcher/account-switcher';
import type { SwitcherData } from '@/app/_components/account-switcher/get-switcher-data';
import { ADMIN_SETUP_PAGES, adminShellPlaceFor } from '@/lib/admin/admin-pages';
import { TabLanding } from '@/app/admin/_components/tab-landing';
import type { AdminQueueDigest } from '@/lib/admin/queue-counts';
import type { AdminQueueCounts } from '@/lib/admin/queue-counts';
import { ADMIN_QUEUE_META } from '@/lib/admin/queue-counts';
import { BASE_ROWS } from '@/lib/admin/work-rows';
import { QueuesTriageFeed, type TriageItem } from '@/app/admin/queues/_components/queues-triage-feed';
import { FocusList, FocusRow } from '@/app/admin/_components/focus-row';
import { FunnelTable, type Funnel } from '@/app/admin/app-performance/_surfaces/funnels-surface';
import { firstRunStepLabel, type FirstRunStep } from '@/lib/first-run-steps';

const ACCOUNT = { signedIn: true, initials: 'SA', shopName: null, isAdmin: true } as const;

const SWITCHER: SwitcherData = {
  userId: 'lab-admin',
  displayName: 'Setnayan Admin',
  email: 'admin@example.com',
  isAnonymous: false,
  photoUrl: null,
  photoFrame: null,
  events: [],
  eventsMeasured: true,
  context: { hasVendor: false, vendorName: null, isAdmin: true, canOpenShop: false, shops: [] },
  otherAccounts: [],
  canAddAccount: false,
};

const BUSY: AdminQueueCounts = {
  payments: 3,
  verify: 2,
  disputes: 1,
  approvals: 0,
  help: 4,
  'booking-fees': 0,
  payouts: 0,
  subscriptions: 1,
  'payment-options': 0,
  'account-deletions': 0,
  'event-deletions': 0,
  'force-majeure': 0,
  reviews: 2,
  'vendor-partnerships': 0,
  'user-reports': 0,
  'integrity-watch': 0,
  completions: 0,
  corrections: 0,
  'chat-flags': 0,
};

export default async function AdminShellLab({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  if (process.env.NODE_ENV === 'production') notFound();
  const sp = await searchParams;
  const at = sp.at ?? '/admin';
  const counts: AdminQueueCounts =
    sp.counts === 'fail'
      ? Object.fromEntries(Object.keys(BUSY).map((k) => [k, null]))
      : sp.counts === 'empty'
        ? Object.fromEntries(Object.keys(BUSY).map((k) => [k, 0]))
        : BUSY;
  const unreadable = sp.counts === 'fail' ? Object.keys(BUSY).length : 0;
  const [path, q] = at.split('?');
  const place = adminShellPlaceFor(path!, new URLSearchParams(q ?? ''));
  // Every queue the console counts is in the fixture (0 unless BUSY says otherwise), so the dashboard never reads "—" for a
  // queue the fixture simply forgot.
  const allCounts: AdminQueueCounts = { ...Object.fromEntries(Object.keys(ADMIN_QUEUE_META).map((k) => [k, sp.counts === 'fail' ? null : 0])), ...counts };
  const digest: AdminQueueDigest = Object.fromEntries(Object.entries(allCounts).map(([k, c]) => [k, { count: c, oldestAt: c ? new Date(Date.now() - 31 * 3_600_000).toISOString() : null }]));
  const avatarRows = ADMIN_SETUP_PAGES.flatMap((p) => (p.href ? [{ key: p.key, href: p.href, label: p.label }] : []));
  const overdue = sp.counts === 'fail' || sp.counts === 'empty' ? 0 : 1;

  return (
    <div className="app-surface sn-ambient min-h-dvh">
      <FrontDoorShell
        variant="app"
        account={ACCOUNT}
        navLabels={{}}
        railContext={<AdminRailContext queueCounts={allCounts} overdue={overdue} unreadable={unreadable} at={at} />}
        topBarSlot={
          <div className="flex min-w-0 items-center gap-3">
            <AccountSwitcher data={SWITCHER} here="admin" adminRows={avatarRows} />
          </div>
        }
        createSlot={null}
      >
        <div className="sn-vt-page pb-[calc(env(safe-area-inset-bottom)+92px+var(--sn-thumb-room,0px))] lg:pb-0">
          <AdminPinnedRow queueCounts={allCounts} at={at} />
          {sp.body === 'first-run' ? (
            <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6" data-lab-first-run="">
              <FunnelTable funnel={labFirstRunFunnel(sp.fail === '1')} />
            </div>
          ) : place?.kind === 'landing' ? (
            <TabLanding tab={place.tab.key as 'work'} digest={digest} />
          ) : sp.mode === 'focus' ? (
            <section aria-label="Needs you" className="mx-auto mt-3 w-full max-w-[760px]" data-lab-focus="">
              <FocusList>
                {LAB_FOCUS_ROWS.map((r) => (
                  <FocusRow
                    key={r.key}
                    itemKey={r.key}
                    mark={r.mark}
                    markStyle={r.markStyle}
                    title={r.title}
                    sub={r.sub}
                    level={null}
                    open={false}
                    goes={r.goes}
                    openHref={r.href}
                    pageHref={r.href}
                  />
                ))}
              </FocusList>
            </section>
          ) : place?.kind === 'tab' && place.view.key === 'queue.all' ? (
            <QueuesTriageFeed
              title="Work"
              items={labWorkItems(counts)}
              totalOpen={Object.entries(counts).reduce(
                (n, [k, c]) => (ADMIN_QUEUE_META[k]?.watchOnly ? n : n + Math.max(0, c ?? 0)),
                0,
              )}
              basePath="/admin"
            />
          ) : (
          <div className="space-y-3 px-4 pt-4 lg:px-6" data-lab-body="">
            <p className="text-[13px] text-ink/60">
              {place?.kind === 'tab'
                ? `${place.tab.label} › ${place.view.label} — the page's own content, unchanged by this slice.`
                : place?.kind === 'setup'
                  ? `Setup › ${place.page.label} › ${place.view.label} — the page's own content, unchanged by this slice.`
                  : place?.kind === 'focus'
                    ? 'Focus — the decide list, unchanged.'
                  : 'No home — the route guard would fail.'}
            </p>
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="h-16 rounded-2xl bg-[var(--m-paper-2)]" aria-hidden />
            ))}
          </div>
          )}
        </div>
      </FrontDoorShell>
      <AdminBottomNav queueCounts={counts} overdue={overdue} unreadable={unreadable} at={at} />
      <AdminThumbRow at={at} />
    </div>
  );
}

/** Fixture rows for Work › All — the shipped BASE_ROWS, with the lab's counts; payments + disputes are late. */
function labWorkItems(counts: AdminQueueCounts): TriageItem[] {
  const LATE = new Set(['disputes']);
  const SOON = new Set(['payments']);
  const AGE: Record<string, string> = { disputes: 'Oldest 3d · past SLA', payments: 'Oldest 20h · due soon', verify: 'Oldest 6h', help: 'Oldest 2h', subscriptions: 'Oldest 1h', reviews: 'Oldest 5h' };
  const rank = (k: string, c: number | null) => (LATE.has(k) && c ? 0 : SOON.has(k) && c ? 1 : c ? 2 : c === null ? 3 : 4);
  return BASE_ROWS.map((b) => {
    const c = b.key in counts ? (counts[b.key] ?? null) : 0;
    return {
      ...b,
      count: c,
      lane: ADMIN_QUEUE_META[b.key]?.lane,
      dueState: c === null ? 'unknown' : c === 0 ? 'clear' : LATE.has(b.key) ? 'overdue' : SOON.has(b.key) ? 'due-soon' : 'ok',
      ageLabel: c ? AGE[b.key] : undefined,
      watchOnly: ADMIN_QUEUE_META[b.key]?.watchOnly === true,
    } as TriageItem;
  }).sort((a, b) => rank(a.key, a.count) - rank(b.key, b.count));
}

/** L7 · D2: a list worked on its own page (one tap to it) beside a request that opens in place — fixture rows. */
const LAB_FOCUS_ROWS = [
  {
    key: 'problems:queue',
    mark: '!',
    markStyle: { background: 'var(--sn-warning-soft)', color: 'var(--sn-warning-deep)' },
    title: 'Problems · 24 waiting',
    sub: 'Things failing in the app right now. · oldest 3d',
    href: '/admin/app-performance?tab=connection-logs',
    goes: true,
  },
  {
    key: 'payment-options:lab-1',
    mark: '↩',
    markStyle: { background: 'rgb(var(--sn-accent) / 0.12)', color: 'rgb(var(--sn-accent))' },
    title: 'Liwanag Lights & Sound added a payment link',
    sub: 'Payment option · 2 hours ago',
    href: '/dev/admin-shell-lab?at=/admin&mode=focus',
    goes: false,
  },
];

/** Fixture counts for "First run (new hosts)" — eight host sign-ups, shaped like the week the owner measured (5 of 8 left early). */
const LAB_FIRST_RUN: ReadonlyArray<[FirstRunStep, string, number]> = [
  ['signed_up', '', 8],
  ['you_card_seen', '', 8],
  ['you_card_done', '', 4],
  ['you_card_later', '', 2],
  ['terms_sheet_seen', '', 1],
  ['terms_accepted', '', 1],
  ['type_picker_seen', '', 6],
  ['type_picked', 'wedding', 4],
  ['wizard', 'wedding.w_names', 4],
  ['wizard', 'wedding.date', 3],
  ['event_created', '', 3],
  ['event_home_seen', '', 3],
  ['spotlight_step', '1', 3],
  ['spotlight_done', '', 1],
  ['spotlight_skipped', '', 2],
  ['love_story_saved', '', 0],
];

/** The funnel exactly as `FunnelsSurface` hands it to `FunnelTable`; `fail` is the refused read. */
function labFirstRunFunnel(fail: boolean): Funnel {
  return {
    key: 'first_run',
    title: 'First run (new hosts)',
    blurb: 'Host accounts that signed up in this range, and how many reached each first-run screen. Test and internal accounts are left out.',
    steps: fail ? null : LAB_FIRST_RUN.map(([step, detail, count]) => ({ label: firstRunStepLabel(step, detail), count })),
    error: fail ? { message: 'permission denied for function admin_first_run_funnel' } : null,
  };
}
