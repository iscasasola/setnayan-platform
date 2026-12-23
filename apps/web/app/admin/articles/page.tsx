/**
 * 📰 ADMIN › CATALOGUE › ARTICLES: the Articles desk (owner 8 Dec 2026, "Approve all picks"). The view comes from the
 * tab's own picker (`lib/admin/admin-pages.ts`): To review · All articles · Rules. Whoever may open User reports may open this
 * (pick 7), so the gate is the same one.
 */
import { PageMasthead } from '@/app/_components/page-masthead';
import { requireAdmin } from '@/lib/admin/require-admin';
import { deskParams, pickArticles } from '@/lib/articles-desk';
import { readAllArticles, readBooked, readOpenArticle, readSpaceChoices, readToReview } from '@/lib/articles-desk.server';
import { fetchArticlesPostLimit } from '@/lib/platform-settings';
import { createAdminClient } from '@/lib/supabase/admin';
import { deskAct } from './actions';
import { AllView } from './_components/all-view';
import { PausedNote, RulesView } from './_components/rules-view';
import { ReviewView } from './_components/review-view';

export const metadata = { title: 'Articles · Admin' };
export const dynamic = 'force-dynamic';

export default async function AdminArticlesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const params = deskParams(await searchParams);
  const now = new Date();
  const limit = await fetchArticlesPostLimit(createAdminClient());

  let body;
  if (params.view === 'rules') body = <RulesView limit={limit} params={params} act={deskAct} />;
  else if (params.view === 'all') {
    const [read, spaces] = await Promise.all([readAllArticles(now), readSpaceChoices()]);
    const picked = read.ok ? pickArticles(read.data.articles, params) : [];
    const article = picked.find((a) => a.publicId === params.item) ?? picked[0];
    body = <AllView read={read} params={params} open={article ? { article, read: await readOpenArticle(article) } : null} spaces={spaces.ok ? spaces.data : null} act={deskAct} />;
  } else {
    const read = await readToReview();
    const shown = read.ok ? read.data.items.filter((i) => !params.only || i.held === (params.only === 'held')) : [];
    const open = shown.find((i) => i.reportId === params.item) ?? shown[0];
    // Asked of a held row only, and only of the one that is open (owner pick 6).
    const booked = open?.held && open.shop && open.accountId ? await readBooked(open.accountId, open.shop.id) : null;
    body = <ReviewView read={read} params={params} booked={booked} act={deskAct} now={now} />;
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-8 sm:px-6">
      <PageMasthead title="Articles" />
      <PausedNote limit={limit} act={deskAct} />
      {body}
    </div>
  );
}
