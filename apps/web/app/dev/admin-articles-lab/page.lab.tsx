/**
 * /dev/admin-articles-lab — the Articles desk (owner 8 Dec 2026) on fixtures: no sign-in, no database. DEV-ONLY:
 * production builds 404 it, the same kill-switch as every `/dev/*` lab. The REAL shell pieces, views and buttons; only
 * the reads and the one action are stand-ins, and the action writes nothing.
 *
 *   (plain)              To review, five waiting        ?item=<id>        that card open (a sheet on a phone)
 *   ?view=all            All articles                   ?view=all&show=…&sort=…&q=…&item=…
 *   &state=empty|fail    nothing there · a read refused
 *   ?view=rules          Rules                &limit=off|fail     not set (paused, noted on every view) · unread
 *   &press=fail          every press is refused, so the card says so
 */
import { notFound } from 'next/navigation';
import '@/app/_components/frontdoor/front-door.css';
import { FrontDoorShell } from '@/app/_components/frontdoor/front-door-shell';
import { AdminRailContext } from '@/app/admin/_components/admin-rail-context';
import { AdminBottomNav } from '@/app/admin/_components/admin-bottom-nav';
import { AdminPinnedRow, AdminThumbRow } from '@/app/admin/_components/admin-tab-rows';
import { PageMasthead } from '@/app/_components/page-masthead';
import { AllView } from '@/app/admin/articles/_components/all-view';
import { PausedNote, RulesView } from '@/app/admin/articles/_components/rules-view';
import { ReviewView } from '@/app/admin/articles/_components/review-view';
import { deskParams, pickArticles } from '@/lib/articles-desk';
import type { DeskAnswer } from '@/lib/articles-desk-acts';
import { labArticles, labOpenArticle, labReview } from './fixtures';

const ACCOUNT = { signedIn: true, initials: 'SA', shopName: null, isAdmin: true } as const;

async function saved(fd: FormData): Promise<DeskAnswer> {
  'use server';
  if (process.env.NODE_ENV === 'production') throw new Error('lab: not in production');
  return { ok: true, message: `Lab: ${String(fd.get('intent'))}` };
}
async function refused(): Promise<DeskAnswer> {
  'use server';
  if (process.env.NODE_ENV === 'production') throw new Error('lab: not in production');
  return { ok: false, message: 'That did not save. It is still in this list.' };
}

export default async function AdminArticlesLab({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  const sp = await searchParams;
  const params = { ...deskParams(sp), base: '/dev/admin-articles-lab' };
  const now = new Date();
  const act = sp.press === 'fail' ? refused : saved;
  const at = `/admin/articles?${new URLSearchParams(Object.entries(sp).filter((e): e is [string, string] => Boolean(e[1]))).toString()}`;

  let body;
  const limit = sp.limit === 'fail' ? ({ read: false } as const) : { read: true as const, postsPerWindow: sp.limit === 'off' ? null : 3, windowMinutes: sp.limit === 'off' ? null : 1440 };
  if (params.view === 'rules') body = <RulesView limit={limit} params={params} act={act} />;
  else if (params.view === 'all') {
    const articles = sp.state === 'empty' ? [] : labArticles(now);
    const picked = pickArticles(articles, params);
    const article = picked.find((a) => a.publicId === params.item) ?? picked[0];
    body = (
      <AllView
        read={sp.state === 'fail' ? { ok: false } : { ok: true, data: { articles, more: false } }}
        params={params}
        open={article ? { article, read: { ok: true, data: labOpenArticle(article, now) } } : null}
        spaces={[{ key: 'weddings', name: 'Weddings' }, { key: 'suppliers', name: 'Suppliers' }, { key: 'budget', name: 'Budget' }]}
        act={act}
      />
    );
  } else {
    const items = sp.state === 'empty' ? [] : labReview(now);
    body = (
      <ReviewView read={sp.state === 'fail' ? { ok: false } : { ok: true, data: { items, total: items.length } }} params={params} booked="completed" act={act} now={now} />
    );
  }

  return (
    <div className="app-surface sn-ambient min-h-dvh">
      <FrontDoorShell variant="app" account={ACCOUNT} navLabels={{}} railContext={<AdminRailContext queueCounts={{}} at={at} />} topBarSlot={null} createSlot={null}>
        <div className="sn-vt-page pb-[calc(env(safe-area-inset-bottom)+92px+var(--sn-thumb-room,0px))] lg:pb-0">
          <AdminPinnedRow queueCounts={{}} at={at} />
          <div className="mx-auto w-full max-w-6xl px-4 pb-8 sm:px-6">
            <PageMasthead title="Articles" />
            <PausedNote limit={limit} act={act} />
            {body}
          </div>
        </div>
      </FrontDoorShell>
      <AdminBottomNav queueCounts={{}} at={at} />
      <AdminThumbRow at={at} />
    </div>
  );
}
