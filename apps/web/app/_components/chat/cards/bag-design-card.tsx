'use client';

/**
 * 👜 THE BAG DESIGN CARD — one card in the couple–supplier chat for every design a bride sends from the Bag Maker
 * (BAG_MAKER_PLAN_2026-12-12 §3, the Gown design card's way).
 *
 * It reads the stored design through `bagAction({ op: 'design' })` (RLS: only a member of this chat), never the
 * browser's copy. The rows and the quote are built on the server; the bride's device never holds a cost:
 *
 *   · the bride → "Your bag design · Sent", her choices, "Your bag maker prices this design in the chat" · Open in Bag
 *                 Maker (reopens her design to change and send again) · a replaced one says so.
 *   · the shop  → "Bag design · New", the same rows · Make a quote opens the shipped quote card PREFILLED from the
 *                 shop's own list (parts it has no price for are named in the note, never guessed) · Build sheet (the
 *                 cutting list, metres, hardware, copies and the 1:1 pattern pages, plan §7) · Reply.
 *
 * A failed read says so with Try again; it is never shown as an empty design.
 */
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AlertCircle, ClipboardList, FileText, MessageCircle, RotateCw, ShoppingBag } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { bagAction } from '@/app/_components/bag-maker/bag-call';
import type { BagDesignRead } from '@/app/_components/bag-maker/bag-actions';
import { BagMakerFromChat } from '@/app/_components/bag-maker/bag-plus';
import { BAG_CARD_WORDS as W } from '@/lib/bag-maker';
import { MakeQuoteCard } from './make-quote-card';
import css from './cake-design-card.module.css';

// The build sheet (and the pattern pages behind it) loads only when the shop opens it.
const BagBuildSheet = lazy(() => import('@/app/_components/bag-maker/bag-build-sheet').then((m) => ({ default: m.BagBuildSheet })));

type ReadState = { at: 'loading' } | { at: 'failed' } | { at: 'ok'; data: BagDesignRead };

export function BagDesignCard({
  threadId,
  messageId,
  eventDate = null,
  stamp = null,
  seed,
}: {
  threadId: string;
  messageId: string;
  eventDate?: string | null;
  stamp?: string | null;
  /** Labs only: a design to draw without a read (or 'failed' to draw the refused read). */
  seed?: BagDesignRead | 'failed';
}) {
  const [read, setRead] = useState<ReadState>(seed === 'failed' ? { at: 'failed' } : seed ? { at: 'ok', data: seed } : { at: 'loading' });
  const [quoting, setQuoting] = useState(false);
  const [reopen, setReopen] = useState(false);
  const [sheet, setSheet] = useState(false);
  const load = useCallback(() => {
    setRead({ at: 'loading' });
    void bagAction({ op: 'design', threadId, messageId })
      .then((r) => setRead(r.ok && r.op === 'design' ? { at: 'ok', data: r } : { at: 'failed' }))
      .catch(() => setRead({ at: 'failed' }));
  }, [threadId, messageId]);
  useEffect(() => {
    if (!seed) load();
  }, [load, seed]);

  if (read.at === 'loading') {
    return (
      <section className={css.rcard} aria-busy="true" aria-label={W.shopTitle}>
        <div className={css.rh}>
          <ShoppingBag aria-hidden width={18} height={18} className={css.ic} />
          <b>{W.shopTitle}</b>
        </div>
        <div className={`skeleton ${css.ghost}`} />
      </section>
    );
  }
  if (read.at === 'failed') {
    return (
      <section className={`${css.rcard} ${css.fail}`} aria-label={W.shopTitle} data-bag-design="failed">
        <div className={css.rh}>
          <AlertCircle aria-hidden width={18} height={18} className={css.icFail} />
          <b>{W.unread}</b>
        </div>
        <p className={css.lline}>{W.unreadWhy}</p>
        <div className={css.ra}>
          <ActionButton tone="neutral" icon={RotateCw} label="Try again" onClick={load} />
        </div>
      </section>
    );
  }

  const { viewer, rows, quote, replaced, config, monogramText } = read.data;
  const bride = viewer === 'couple';

  if (quoting && !bride && quote) {
    return <MakeQuoteCard threadId={threadId} eventDate={eventDate} onClose={() => setQuoting(false)} prefill={{ picked: [], ...quote.prefill, notPriced: quote.notPriced }} />;
  }

  const title = bride ? W.brideTitle : W.shopTitle;
  return (
    <section className={`${css.rcard} ${replaced ? css.old : ''}`} aria-label={title} data-bag-design={viewer} data-bag-replaced={replaced ? '' : undefined}>
      <div className={css.rh}>
        <ShoppingBag aria-hidden width={18} height={18} className={css.ic} />
        <b>{title}</b>
        <span className={css.chip}>{replaced ? W.replaced : bride ? W.sent : W.fresh}</span>
      </div>
      {replaced ? <p className={css.lline}>{bride ? W.brideReplaced : W.shopReplaced}</p> : null}
      {rows.map((r) => (
        <div key={r.label} className={css.rr}>
          <span>{r.label}</span>
          <b>{r.words}</b>
        </div>
      ))}
      {!bride && quote && quote.notPriced.length > 0 ? (
        <p className={css.lline} data-bag-not-priced="">Not priced on your list: {quote.notPriced.join(', ')}</p>
      ) : null}
      <p className={css.lline}>{bride ? W.brideAsk : W.shopAsk}</p>
      {bride ? (
        <div className={css.ra}>
          <ActionButton tone="neutral" icon={ShoppingBag} label={W.open} onClick={() => setReopen(true)} data-bag-reopen="" />
        </div>
      ) : null}
      {reopen ? <BagMakerFromChat threadId={threadId} start={config} onClose={() => setReopen(false)} /> : null}
      {!bride ? (
        <div className={css.ra}>
          {!replaced && quote ? <ActionButton tone="brand" main icon={FileText} label="Make a quote" onClick={() => setQuoting(true)} data-bag-quote="" /> : null}
          <ActionButton tone="neutral" icon={ClipboardList} label={W.sheet} onClick={() => setSheet(true)} data-bag-sheet-open="" />
          {replaced ? null : <ActionButton
            tone="neutral"
            icon={MessageCircle}
            label="Reply"
            onClick={() => {
              const box = document.querySelector<HTMLTextAreaElement>('[data-chat-composer-row] textarea');
              box?.scrollIntoView({ block: 'nearest' });
              box?.focus();
            }}
          />}
        </div>
      ) : null}
      {sheet && !bride ? (
        <Suspense fallback={null}>
          <BagBuildSheet config={config} monogramText={monogramText} who="bag-design" onClose={() => setSheet(false)} />
        </Suspense>
      ) : null}
      {stamp ? <p className={css.meta}>{stamp}</p> : null}
    </section>
  );
}
