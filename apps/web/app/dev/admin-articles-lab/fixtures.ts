/** Made-up rows for the Articles desk lab: made-up shops, made-up people. */
import type { DeskArticle, ReviewItem } from '@/lib/articles-desk';
import type { OpenArticle } from '@/lib/articles-desk.server';

const ago = (now: Date, hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString();

export function labReview(now: Date): ReviewItem[] {
  const base = { unread: false, removed: false, escalated: false, shopUnread: false, accountId: 'lab', readersSee: 'Anonymous', reporter: null };
  const held = { ...base, held: true, reason: 'names_a_supplier', kind: 'comment' as const };
  return [
    { ...held, reportId: 'lab-report-1', targetId: 'c1', words: 'We booked Sample Studio for our prenup and the photos came two months late. Ask for the delivery date in writing.', underTitle: 'How long did your photographer take?', underSlug: 'sample-post', space: 'Weddings', at: ago(now, 26), shop: { id: 's1', name: 'Sample Studio' }, account: 'Sample Account One' },
    { ...held, reportId: 'lab-report-2', targetId: 'c2', words: 'Sample Catering changed our menu a week before.', underTitle: 'What we cut from our budget', underSlug: 'sample-post', space: 'Budget', at: ago(now, 5), shop: null, shopUnread: true, account: 'Sample Account Two' },
    { ...held, reportId: 'lab-report-3', targetId: 'S89C-0000000001', kind: 'article', words: 'Has anyone worked with Sample Events?\n\nWe are choosing a coordinator for June.', underTitle: null, underSlug: 'sample-post', space: 'Suppliers', at: ago(now, 3), shop: { id: 's2', name: 'Sample Events' }, account: 'Sample Account Three' },
    { ...base, held: false, reason: 'spam', kind: 'comment', reportId: 'lab-report-4', targetId: 'c4', words: 'Message me for cheap packages, half off this week only!!', underTitle: 'What we cut from our budget, and what we kept', underSlug: 'sample-post', space: 'Budget', at: ago(now, 2), shop: null, account: 'Sample Account Four' },
    { ...base, held: false, reason: 'hate_harassment', kind: 'comment', reportId: 'lab-report-5', targetId: 'c5', words: null, underTitle: null, underSlug: null, space: null, at: ago(now, 1), shop: null, account: null, readersSee: null },
  ];
}

export function labArticles(now: Date): DeskArticle[] {
  const a = (n: number, more: Partial<DeskArticle>): DeskArticle => ({
    publicId: `S89C-000000000${n}`, slug: `sample-${n}`, title: 'A sample article', by: 'Setnayan', own: true, shop: false, space: 'Suppliers', publishedAt: ago(now, 24 * n), state: 'public', replies: 0, reports: 0, ...more,
  });
  return [
    a(1, { title: 'One service card that answers before you do', publishedAt: ago(now, -72), state: 'to-come' }),
    a(2, { title: 'Quotes, payment plans and dates, in one place' }),
    a(3, { title: 'How long did your photographer take?', by: 'Anonymous', own: false, space: 'Weddings', replies: 14 }),
    a(4, { title: 'What we cut from our budget, and what we kept', by: 'sample.writer', own: false, space: 'Budget', replies: 9, reports: 1 }),
    a(5, { title: 'Has anyone worked with Sample Events?', by: 'Anonymous', own: false, state: 'held', reports: 1 }),
    a(6, { title: 'Three questions to ask before you book', by: 'Sample Studio', own: false, shop: true, space: 'Planning' }),
    a(7, { title: 'Cheap packages this week', by: 'sample.seller', own: false, space: 'Budget', state: 'down' }),
  ];
}

export function labOpenArticle(a: DeskArticle, now: Date): OpenArticle {
  return {
    words: 'We asked ten couples the same question.\n\nMost waited four to six weeks. Two waited three months, and both had no date in the contract.\n\n• Ask for the date in writing\n• Ask what happens if it slips',
    tags: ['photos', 'contracts'],
    spaceKey: 'suppliers',
    updatedAt: ago(now, 30),
    editedAt: a.own && a.state === 'public' ? ago(now, 30) : null,
    helpful: 12,
    account: a.state === 'held' || a.state === 'down' || a.reports ? 'Sample Account Five' : undefined,
    down: { ok: true, data: a.state === 'down' ? { reason: 'Spam', by: 'Sample Admin', at: ago(now, 40) } : null },
    comments: {
      ok: true,
      data: a.replies
        ? {
            total: 3,
            rows: [
              { replyId: 'r1', by: 'Anonymous', words: 'Ours took five weeks. It was in the contract.', at: ago(now, 3), down: false, held: false },
              { replyId: 'r2', by: 'Sample Studio', words: 'We write the date on every quote.', at: ago(now, 8), down: false, held: false },
              { replyId: 'r3', by: 'sample.seller', words: 'Cheaper with me, message now.', at: ago(now, 20), down: true, held: false },
            ],
          }
        : { total: 0, rows: [] },
    },
  };
}
