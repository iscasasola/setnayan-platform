/**
 * 📰 TO REVIEW (owner 8 Dec 2026): held comments and reports on articles, oldest first. The same `user_reports` rows as
 * Admin › Work › User reports, so a row settled at one door is settled at the other.
 */
import { MessageSquare } from 'lucide-react';
import { articleHref } from '@/lib/journal-move';
import { takedownReasonFor } from '@/lib/article-moderation';
import { ageShort } from '@/lib/admin/queue-counts';
import { relativeTime } from '@/lib/activity';
import { formatCount } from '@/lib/format-number';
import { BOOKED_WORDS, REPORT_WORDS, deskHref, isLate, markShop, reviewLine, reviewTitle, type BookedFact, type DeskParams, type ReviewItem } from '@/lib/articles-desk';
import type { DeskAct } from '@/lib/articles-desk-acts';
import type { DeskRead } from '@/lib/articles-desk.server';
import { DeskButton, Happens, TakeDown } from './desk-acts';
import { DeskCardPlace } from './desk-card-place';
import { DeskCardHead, DeskColumns, DeskCounts, DeskFacts, DeskFailed, DeskList, DeskNone, DeskRow, OutLink } from './desk-bits';

const quote = (i: ReviewItem) => (i.unread ? 'Couldn’t read the words' : i.words ? `“${i.words}”` : 'Its writer has deleted it');

export function ReviewView({
  read,
  params,
  booked,
  act,
  now,
}: {
  read: DeskRead<{ items: ReviewItem[]; total: number }>;
  params: DeskParams;
  /** Asked for the open held row only. */
  booked: BookedFact | null;
  act: DeskAct;
  now: Date;
}) {
  if (!read.ok) {
    return (
      <>
        <DeskCounts items={null} />
        <DeskFailed broke="Couldn’t load what is waiting." still="Nothing changed. Held comments stay held." retryHref={deskHref(params)} />
      </>
    );
  }
  const { items, total } = read.data;
  const held = items.filter((i) => i.held);
  const shown = params.only ? items.filter((i) => i.held === (params.only === 'held')) : items;
  const list = deskHref(params, { item: null });
  const at = Math.max(0, shown.findIndex((i) => i.reportId === params.item));
  const open = shown[at];
  const only = (k: 'held' | 'reported') => deskHref(params, { item: null, only: params.only === k ? null : k });
  return (
    <>
      <DeskCounts
        items={[
          { n: total, word: 'open' },
          ...(held.length ? [{ n: held.length, word: 'held', href: only('held'), on: params.only === 'held' }] : []),
          ...(items.length > held.length ? [{ n: items.length - held.length, word: 'reported', href: only('reported'), on: params.only === 'reported' }] : []),
        ]}
      />
      {!open ? (
        <DeskNone title="Nothing to review" line="A held comment or a report on an article lands here." />
      ) : (
        <DeskColumns
          list={
            <>
              <DeskList label="Waiting for a look, oldest first">
                {shown.map((i) => (
                  <DeskRow
                    key={i.reportId}
                    href={deskHref(params, { item: i.reportId })}
                    on={i === open}
                    title={quote(i)}
                    line={reviewLine(i)}
                    right={
                      <>
                        <b className="font-semibold tabular-nums">{ageShort(i.at, now.getTime())}</b>
                        {isLate(i.at, now) ? <span className="font-semibold text-[color:rgb(var(--color-warn))]">Over 24 h</span> : null}
                      </>
                    }
                  />
                ))}
              </DeskList>
              {total > items.length ? <p className="py-3 text-sn-md text-ink/70">Showing the oldest {formatCount(items.length)}. The rest come up as these are settled.</p> : null}
            </>
          }
          card={
            <DeskCardPlace chosen={open.reportId === params.item} closeHref={list}>
              <ReviewCard
                key={open.reportId}
                item={open}
                booked={booked}
                act={act}
                now={now}
                next={list}
                head={
                  <DeskCardHead
                    title={reviewTitle(open)}
                    at={at + 1}
                    of={shown.length}
                    prev={at > 0 ? deskHref(params, { item: shown[at - 1]!.reportId }) : null}
                    next={at < shown.length - 1 ? deskHref(params, { item: shown[at + 1]!.reportId }) : null}
                  />
                }
              />
            </DeskCardPlace>
          }
        />
      )}
    </>
  );
}

function ReviewCard({ item: i, booked, act, now, next, head }: { item: ReviewItem; booked: BookedFact | null; act: DeskAct; now: Date; next: string; head: React.ReactNode }) {
  const report = { report_id: i.reportId };
  const gone = !i.unread && i.words === null;
  return (
    <div className="space-y-4" data-review-card={i.held ? 'held' : 'reported'}>
      {head}
      <blockquote className="max-h-72 overflow-y-auto whitespace-pre-line border-l-2 border-ink/15 pl-3 text-sn-lg text-ink [overflow-wrap:anywhere]">
        {i.words && !i.unread
          ? markShop(i.words, i.shop?.name ?? null).map((p, k) => (p.mark ? <mark key={k} className="rounded bg-ink/10 px-0.5 font-semibold text-ink">{p.text}</mark> : p.text))
          : quote(i)}
      </blockquote>
      {i.underTitle || i.space ? (
        <p className="flex items-start gap-2 text-sn-md text-ink/70">
          <MessageSquare aria-hidden className="mt-0.5 h-4 w-4 flex-none" />
          <span>
            {i.underTitle ? (
              <>
                Under <b className="font-semibold text-ink">{i.underTitle}</b>
                {i.space ? ' · ' : ''}
              </>
            ) : null}
            {i.space}
          </span>
        </p>
      ) : null}
      <DeskFacts
        rows={
          i.held
            ? [
                { name: 'Why it waits', value: REPORT_WORDS.names_a_supplier },
                { name: 'The shop it names', value: i.shop?.name ?? (i.shopUnread ? 'Couldn’t read' : 'No live shop found') },
                { name: 'Account, for moderation only', value: i.account ?? 'Couldn’t read' },
                i.shop || i.shopUnread ? { name: 'Booked this shop on Setnayan', value: BOOKED_WORDS[booked ?? 'unread'] } : null,
                { name: 'Counts toward the shop’s reviews or badges', value: 'Never' },
              ]
            : [
                { name: 'Reported as', value: REPORT_WORDS[i.reason] ?? 'Other' },
                { name: 'Reported by', value: `${i.reporter ?? 'A reader'} · ${relativeTime(i.at, now)}` },
                gone ? null : { name: 'Readers see', value: i.readersSee ?? 'Couldn’t read' },
                gone || i.readersSee === 'Setnayan' ? null : { name: 'Account, for moderation only', value: i.account ?? 'Couldn’t read' },
                i.escalated ? { name: 'Escalated', value: 'Yes, for the owner or legal' } : null,
              ]
        }
      />
      {i.underSlug && !(i.kind === 'article' && (i.held || i.removed)) ? <OutLink href={articleHref(i.underSlug)}>Open the thread</OutLink> : null}
      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        {i.escalated || gone || i.removed ? null : <DeskButton act={act} intent="escalate" fields={report} label="Escalate" working="Escalating…" icon="flag" tone="neutral" quiet next={next} />}
        {gone || i.unread ? null : (
          <TakeDown
            act={act}
            kind={i.kind}
            id={i.targetId}
            words={i.words ?? ''}
            initialReason={i.held ? null : takedownReasonFor(i.reason)}
            repliesStay={
              i.kind === 'article' ? (
                <Happens>Its comments leave with it. You can put it back.</Happens>
              ) : (
                <>
                  <Happens>If it has answers, the thread keeps a “Taken down by Setnayan” line.</Happens>
                  <Happens>Replies under it stay.</Happens>
                </>
              )
            }
            next={next}
            over
          />
        )}
        {i.removed ? null : i.held && !gone ? (
          <DeskButton act={act} intent="show" fields={report} label="Show it" working="Showing it…" icon="show" tone="brand" main next={next} />
        ) : (
          <DeskButton act={act} intent="leave_up" fields={report} label={gone ? 'Close the report' : 'Leave it up'} working="Saving…" icon="check" tone="brand" main next={next} />
        )}
      </div>
    </div>
  );
}
