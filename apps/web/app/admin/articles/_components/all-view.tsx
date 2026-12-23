/**
 * 📰 ALL ARTICLES (owner 8 Dec 2026): every article and what readers can do with it now. Any of them, and any comment
 * under one, can be taken down with a reason and put back (picks 1 and 2). People's own posts are never edited here.
 */
import { articleHref } from '@/lib/journal-move';
import { formatCount } from '@/lib/format-number';
import { manilaDay, manilaStamp } from '@/lib/manila-clock';
import { countStates, deskHref, pickArticles, type DeskArticle, type DeskParams } from '@/lib/articles-desk';
import type { DeskAct } from '@/lib/articles-desk-acts';
import type { DeskComment, DeskRead, OpenArticle } from '@/lib/articles-desk.server';
import { ActionButton } from '@/components/action-button';
import { SearchBox } from '@/app/_components/search-box';
import { Search } from 'lucide-react';
import { DeskButton, Happens, TakeDown } from './desk-acts';
import { DeskCardPlace } from './desk-card-place';
import { ArticlesShowSort } from './articles-show-sort';
import { DeskCardHead, DeskColumns, DeskCounts, DeskFacts, DeskFailed, DeskList, DeskNone, DeskRow, OutLink, StateBadge } from './desk-bits';

const kind = (a: DeskArticle) => (a.own ? 'Setnayan' : a.shop ? `${a.by} · Supplier` : a.by);
/** "By Setnayan · Suppliers" · "Posted as Anonymous · Weddings · Dec 21, 2026". */
const byline = (a: DeskArticle) =>
  [a.own ? 'By Setnayan' : `Posted as ${kind(a)}`, a.space, a.state === 'to-come' ? null : manilaDay(a.publishedAt)].filter(Boolean).join(' · ');
const line = (a: DeskArticle) =>
  [kind(a), a.space, a.replies > 0 ? `${formatCount(a.replies)} ${a.replies === 1 ? 'reply' : 'replies'}` : a.state === 'to-come' ? null : manilaDay(a.publishedAt), a.reports > 0 ? `${formatCount(a.reports)} reported` : null]
    .filter(Boolean)
    .join(' · ');

export function AllView({
  read,
  params,
  open,
  act,
}: {
  read: DeskRead<{ articles: DeskArticle[]; more: boolean }>;
  params: DeskParams;
  /** The open article's own read: the one at `?item=`, or the first in the list. */
  open: { article: DeskArticle; read: DeskRead<OpenArticle> } | null;
  act: DeskAct;
}) {
  if (!read.ok) {
    return (
      <>
        <DeskCounts items={null} />
        <DeskFailed broke="Couldn’t load the articles." still="Nothing changed. Every article is as it was." retryHref={deskHref(params)} />
      </>
    );
  }
  const { articles, more } = read.data;
  const counts = countStates(articles);
  const picked = pickArticles(articles, params);
  const drawn = picked.slice(0, params.n);
  const at = open ? picked.findIndex((a) => a.publicId === open.article.publicId) : -1;
  const show = (s: DeskParams['show']) => deskHref(params, { item: null, show: params.show === s ? 'everything' : s, n: 50 });
  return (
    <>
      <div className="flex items-center gap-x-4 pb-2">
        <div className="hidden min-w-0 flex-1 lg:block">
          <SearchBox placeholder="Search articles" defaultValue={params.q} keep={deskHref(params, { item: null, n: 50, q: '' }).split('?')[1] ?? ''} data="articles-desk" />
        </div>
        <DeskCounts
          items={[
            { n: counts.public, word: 'public' },
            ...(counts['to-come'] ? [{ n: counts['to-come'], word: 'to come', href: show('to-come'), on: params.show === 'to-come' }] : []),
            ...(counts.held ? [{ n: counts.held, word: 'held', href: show('held'), on: params.show === 'held' }] : []),
          ]}
        />
        <span className="ml-auto">
          <ArticlesShowSort params={params} found={picked.length} />
        </span>
      </div>
      {articles.length === 0 ? (
        <DeskNone title="No articles yet" line="An article lands here as soon as one is posted." />
      ) : picked.length === 0 ? (
        <DeskNone title={params.q ? `No article matches “${params.q}”` : 'No articles here'} line={params.q ? 'It looks through titles and writers.' : 'Nothing is in this state right now.'}>
          <div className="pt-2">
            <ActionButton tone="neutral" icon={<Search aria-hidden />} label={`Show all ${formatCount(articles.length)} articles`} href={deskHref(params, { item: null, q: '', show: 'everything' })} />
          </div>
        </DeskNone>
      ) : (
        <DeskColumns
          list={
            <>
              <DeskList label="Articles">
                {drawn.map((a) => (
                  <DeskRow
                    key={a.publicId}
                    href={deskHref(params, { item: a.publicId })}
                    on={a.publicId === open?.article.publicId}
                    title={a.title}
                    line={line(a)}
                    right={<StateBadge state={a.state} publishedAt={a.publishedAt} />}
                  />
                ))}
              </DeskList>
              {picked.length > drawn.length ? (
                <div className="py-3">
                  <ActionButton tone="neutral" icon={<Search aria-hidden />} label={`Show ${Math.min(50, picked.length - drawn.length)} more`} href={deskHref(params, { n: params.n + 50 })} />
                </div>
              ) : more ? (
                <p className="py-3 text-sn-md text-ink/70">These are the newest {formatCount(articles.length)}. Older ones are not in this list or its counts.</p>
              ) : null}
            </>
          }
          card={
            open ? (
              <DeskCardPlace chosen={open.article.publicId === params.item} closeHref={deskHref(params, { item: null })}>
                <ArticleCard
                  key={open.article.publicId}
                  article={open.article}
                  read={open.read}
                  act={act}
                  retryHref={deskHref(params, { item: open.article.publicId })}
                  head={
                    <DeskCardHead
                      title="Article"
                      at={at + 1}
                      of={picked.length}
                      prev={at > 0 ? deskHref(params, { item: picked[at - 1]!.publicId }) : null}
                      next={at >= 0 && at < picked.length - 1 ? deskHref(params, { item: picked[at + 1]!.publicId }) : null}
                    />
                  }
                />
              </DeskCardPlace>
            ) : null
          }
        />
      )}
    </>
  );
}

function ArticleCard({ article: a, read, act, retryHref, head }: { article: DeskArticle; read: DeskRead<OpenArticle>; act: DeskAct; retryHref: string; head: React.ReactNode }) {
  const target = { kind: 'article', id: a.publicId };
  return (
    <div className="space-y-4" data-article-card={a.state}>
      {head}
      <div>
        <p className="text-sn-xl font-semibold text-ink [overflow-wrap:anywhere]">{a.title}</p>
        <p className="text-sn-md text-ink/70">
          {byline(a)}
        </p>
      </div>
      {!read.ok ? (
        <DeskFailed broke="Couldn’t read this article." still="Nothing changed. It is as it was." retryHref={retryHref} />
      ) : (
        <>
          <DeskFacts
            rows={[
              { name: 'State', value: a.state === 'down' ? 'Taken down by Setnayan' : <StateBadge state={a.state} publishedAt={null} /> },
              a.own || a.state === 'to-come' ? { name: a.state === 'to-come' ? 'Shows on' : 'Shown since', value: a.publishedAt ? manilaStamp(a.publishedAt) : 'No date' } : null,
              ...(a.state === 'down' ? downFacts(read.data.down) : []),
              { name: 'Replies', value: formatCount(a.replies) },
              { name: 'Helpful', value: read.data.helpful === null ? 'Couldn’t read' : formatCount(read.data.helpful) },
              { name: 'Open reports', value: formatCount(a.reports) },
              read.data.tags.length ? { name: 'Tags', value: read.data.tags.join(' · ') } : null,
              a.own
                ? null
                : { name: 'Account, for moderation only', value: read.data.account === undefined ? 'Shows only on a held or reported post' : (read.data.account ?? 'Couldn’t read') },
            ]}
          />
          <div className="max-h-72 overflow-y-auto whitespace-pre-line border-l-2 border-ink/15 pl-3 text-sn-base text-ink [overflow-wrap:anywhere]" tabIndex={0} role="group" aria-label="The words" data-desk-words="">
            {read.data.words || 'No words.'}
          </div>
          {a.state === 'public' && a.slug ? <OutLink href={articleHref(a.slug)}>Open on Articles</OutLink> : null}
          <div className="flex flex-wrap items-center justify-end gap-2">
            {a.state === 'down' ? (
              <DeskButton act={act} intent="put_back" fields={target} label="Put it back" working="Putting it back…" icon="undo" tone="brand" main />
            ) : (
              <TakeDown act={act} kind="article" id={a.publicId} words={a.title} repliesStay={<Happens>Its comments leave with it. You can put it back.</Happens>} over />
            )}
          </div>
          <Comments read={read.data.comments} act={act} />
        </>
      )}
    </div>
  );
}

function downFacts(down: OpenArticle['down']) {
  if (!down.ok) return [{ name: 'Reason', value: 'Couldn’t read' }];
  if (!down.data) return [{ name: 'Reason', value: 'Not recorded' }];
  return [
    { name: 'Reason', value: down.data.reason },
    { name: 'Taken down', value: `${manilaStamp(down.data.at)} · ${down.data.by}` },
  ];
}

/** Any comment can come down, reported or not (pick 1), so they are read here, newest first. */
function Comments({ read, act }: { read: OpenArticle['comments']; act: DeskAct }) {
  return (
    <section className="border-t border-ink/10 pt-3" data-desk-comments="">
      <h3 className="pb-1 text-sn-md font-semibold text-ink/70">Comments</h3>
      {!read.ok ? (
        <p role="alert" className="text-sn-base text-ink">Couldn’t read the comments. That is not the same as none.</p>
      ) : read.data.rows.length === 0 ? (
        <p className="text-sn-base text-ink/70">No comments.</p>
      ) : (
        <>
          <ul className="divide-y divide-ink/10">
            {read.data.rows.map((c) => (
              <CommentRow key={c.replyId} c={c} act={act} />
            ))}
          </ul>
          {read.data.total > read.data.rows.length ? <p className="pt-2 text-sn-md text-ink/70">The newest {formatCount(read.data.rows.length)} of {formatCount(read.data.total)}.</p> : null}
        </>
      )}
    </section>
  );
}

function CommentRow({ c, act }: { c: DeskComment; act: DeskAct }) {
  return (
    <li className="space-y-2 py-3" data-desk-comment={c.down ? 'down' : 'up'}>
      <p className="text-sn-md text-ink/70">
        {[c.by, manilaStamp(c.at), c.down ? 'Taken down' : c.held ? 'Held' : null].filter(Boolean).join(' · ')}
      </p>
      <p className="whitespace-pre-line text-sn-base text-ink [overflow-wrap:anywhere]">{c.words}</p>
      {c.down ? (
        <DeskButton act={act} intent="put_back" fields={{ kind: 'comment', id: c.replyId }} label="Put it back" working="Putting it back…" icon="undo" tone="neutral" />
      ) : (
        <TakeDown
          act={act}
          kind="comment"
          id={c.replyId}
          words={c.words}
          repliesStay={
            <>
              <Happens>If it has answers, the thread keeps a “Taken down by Setnayan” line.</Happens>
              <Happens>Replies under it stay.</Happens>
            </>
          }
          over
        />
      )}
    </li>
  );
}
