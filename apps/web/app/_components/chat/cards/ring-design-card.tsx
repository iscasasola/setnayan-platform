'use client';

/**
 * 💍 THE RING DESIGN CARD — one card in the couple–jeweller chat for every design a couple sends from the Ring Maker
 * (RING_MAKER_PLAN_2026-12-12 §3 · R2; copied from `gown-design-card.tsx`).
 *
 * It reads the stored design through `ringAction({ op: 'design' })` (RLS: only a member of this chat), never the
 * browser's copy. The quote is built on the server from the jeweller's own library, so the couple's device never holds
 * a cost (plan §3, as on the Gown Maker):
 *
 *   · the couple   → "Your ring design · Sent", the pieces, "size to confirm" when a size is not set, "The jeweller
 *                    prices this design in the chat" · Open in Ring Maker (reopens it to change and send again).
 *   · the jeweller → "Ring design · New", the same rows · Make a quote opens the shipped quote card PREFILLED from the
 *                    quote (their own prices; anything unpriced is said, never guessed) · Reply.
 *
 * A replaced design says so. A failed read says so with Try again; it is never shown as an empty design.
 *
 * 💎 A Jewellery set (V2 — several pieces sent together) draws as ONE card: every piece under its own name; the
 * jeweller's Make a quote prefills ONE quote with a section per piece, and the build sheet prints every piece.
 */
import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { AlertCircle, FileText, Gem, MessageCircle, Printer, RotateCw } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { ringAction } from '@/app/_components/ring-maker/ring-call';
import type { RingDesignRead, RingSetRead } from '@/app/_components/ring-maker/ring-actions';
import { RingMakerFromChat } from '@/app/_components/ring-maker/ring-plus';
import { RING_CARD_WORDS as W, ringQuotePrefill, type RingQuote } from '@/lib/ring-maker';
import { isJewelConfig } from '@/lib/jewel-config';
import type { JewelQuote } from '@/lib/jewel-maker';
import { jewelSetQuotePrefill, jewelSetTitle, setPartLabel } from '@/lib/jewel-set';
import type { JewelSetSheetPart } from '@/lib/ring-print';
import { MakeQuoteCard } from './make-quote-card';
import css from './cake-design-card.module.css';

// The build sheet (plan §7, R4) — the page engine and pdf-lib load only when it opens.
const RingPages = lazy(() => import('@/app/_components/ring-maker/ring-pages').then((m) => ({ default: m.RingPages })));

type ReadState = { at: 'loading' } | { at: 'failed' } | { at: 'ok'; data: RingDesignRead | RingSetRead };

export function RingDesignCard({
  threadId,
  messageId,
  eventDate = null,
  stamp = null,
  who = 'Client',
  seed,
}: {
  threadId: string;
  messageId: string;
  eventDate?: string | null;
  /** "You · sent from the Ring Maker · 10:24" under the card. */
  stamp?: string | null;
  /** The jeweller's sheet names the order by the chat's own name for the client. */
  who?: string;
  /** Labs only: a design to draw without a read (or 'failed' to draw the refused read). */
  seed?: RingDesignRead | RingSetRead | 'failed';
}) {
  const [read, setRead] = useState<ReadState>(seed === 'failed' ? { at: 'failed' } : seed ? { at: 'ok', data: seed } : { at: 'loading' });
  const [quoting, setQuoting] = useState(false);
  const [reopen, setReopen] = useState(false);
  const [sheet, setSheet] = useState(false);
  const load = useCallback(() => {
    setRead({ at: 'loading' });
    void ringAction({ op: 'design', threadId, messageId })
      .then((r) => setRead(r.ok && (r.op === 'design' || r.op === 'set') ? { at: 'ok', data: r } : { at: 'failed' }))
      .catch(() => setRead({ at: 'failed' }));
  }, [threadId, messageId]);
  useEffect(() => {
    if (!seed) load();
  }, [load, seed]);

  if (read.at === 'loading') {
    return (
      <section className={css.rcard} aria-busy="true" aria-label={W.shopTitle}>
        <div className={css.rh}>
          <Gem aria-hidden width={18} height={18} className={css.ic} />
          <b>{W.shopTitle}</b>
        </div>
        <div className={`skeleton ${css.ghost}`} />
      </section>
    );
  }
  if (read.at === 'failed') {
    return (
      <section className={`${css.rcard} ${css.fail}`} aria-label={W.shopTitle} data-ring-design="failed">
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

  if (read.data.op === 'set') return <SetCard threadId={threadId} eventDate={eventDate} stamp={stamp} who={who} data={read.data} />;
  const { viewer, design, quote, cards, replaced, config } = read.data;
  const couple = viewer === 'couple';
  // 💎 V2: a ring set, or another piece (earrings). The same card; its words name the piece, its sheet draws it.
  const jewel = isJewelConfig(config);
  const jewelQuote = jewel && quote && 'sheet' in quote ? (quote as JewelQuote) : null;
  const ringQuote = !jewel && quote && 'pieces' in quote ? (quote as RingQuote) : null;
  const words = jewel ? { shopTitle: 'Jewellery design', coupleTitle: 'Your jewellery design', open: 'Open in Jewellery Maker' } : { shopTitle: W.shopTitle, coupleTitle: W.coupleTitle, open: W.open };

  if (quoting && !couple && quote) {
    return <MakeQuoteCard threadId={threadId} eventDate={eventDate} onClose={() => setQuoting(false)} prefill={ringQuotePrefill(quote, cards)} />;
  }

  const title = couple ? words.coupleTitle : words.shopTitle;
  return (
    <section className={`${css.rcard} ${replaced ? css.old : ''}`} aria-label={title} data-ring-design={viewer} data-ring-replaced={replaced ? '' : undefined}>
      <div className={css.rh}>
        <Gem aria-hidden width={18} height={18} className={css.ic} />
        <b>{title}</b>
        <span className={css.chip}>{replaced ? W.replaced : couple ? W.sent : W.fresh}</span>
      </div>
      {replaced ? <p className={css.lline}>{couple ? W.coupleReplaced : W.shopReplaced}</p> : null}
      <p className={css.lline}>{design.title}</p>
      {design.rows.map((r, i) => (
        <div key={`${r.label}-${i}`} className={css.rr}>
          <span>{r.label}</span>
          <b>{r.words}</b>
        </div>
      ))}
      {design.sizeToConfirm ? <p className={css.lline} data-ring-size-to-confirm="">{W.sizeToConfirm}</p> : null}
      {!couple && quote && quote.notPriced.length > 0 ? (
        <p className={css.lline} data-ring-not-priced="">Not priced in your library: {quote.notPriced.join(', ')}</p>
      ) : null}
      <p className={css.lline}>{couple ? W.coupleAsk : W.shopAsk}</p>
      {couple ? (
        <div className={css.ra}>
          <ActionButton tone="neutral" icon={Gem} label={words.open} onClick={() => setReopen(true)} data-ring-reopen="" />
        </div>
      ) : null}
      {reopen ? <RingMakerFromChat threadId={threadId} start={config} onClose={() => setReopen(false)} /> : null}
      {!couple && !replaced && quote ? (
        <div className={css.ra}>
          <ActionButton tone="brand" main icon={FileText} label="Make a quote" onClick={() => setQuoting(true)} data-ring-quote="" />
          <ActionButton tone="neutral" icon={Printer} label={W.sheet} onClick={() => setSheet(true)} data-ring-sheet="" />
          <ActionButton
            tone="neutral"
            icon={MessageCircle}
            label="Reply"
            onClick={() => {
              const box = document.querySelector<HTMLTextAreaElement>('[data-chat-composer-row] textarea');
              box?.scrollIntoView({ block: 'nearest' });
              box?.focus();
            }}
          />
        </div>
      ) : null}
      {sheet && quote ? (
        <Suspense fallback={null}>
          {jewelQuote ? (
            <RingPages what={{ kind: 'jewel', sheet: { title: design.title, who, sheet: jewelQuote.sheet, metalDates: jewelQuote.metalDates, houseRules: jewelQuote.houseRules } }} onClose={() => setSheet(false)} />
          ) : ringQuote && !isJewelConfig(config) ? (
            <RingPages
              what={{ kind: 'sheet', sheet: { title: design.title, who, quote: { pieces: ringQuote.pieces, order: ringQuote.order, engraving: ringQuote.engraving, resize: ringQuote.resize, houseRules: ringQuote.houseRules, metalDates: ringQuote.metalDates }, hands: config.pieces.map((p) => p.w) } }}
              onClose={() => setSheet(false)}
            />
          ) : null}
        </Suspense>
      ) : null}
      {stamp ? <p className={css.meta}>{stamp}</p> : null}
    </section>
  );
}

/** 💎 One Jewellery set: every piece under its own name, one quote, one build sheet (the same card's words and doors). */
function SetCard({ threadId, eventDate, stamp, who, data }: { threadId: string; eventDate: string | null; stamp: string | null; who: string; data: RingSetRead }) {
  const [quoting, setQuoting] = useState(false);
  const [reopen, setReopen] = useState(false);
  const [sheet, setSheet] = useState(false);
  const { viewer, parts, quote, partQuotes, cards, replaced } = data;
  const couple = viewer === 'couple';
  if (quoting && !couple && quote) {
    return <MakeQuoteCard threadId={threadId} eventDate={eventDate} onClose={() => setQuoting(false)} prefill={jewelSetQuotePrefill(quote, cards, parts.map((p) => p.kind))} />;
  }
  const title = couple ? 'Your jewellery set' : 'Jewellery set';
  const sheetParts: JewelSetSheetPart[] = [];
  if (partQuotes) {
    parts.forEach((p, i) => {
      const q = partQuotes[i];
      const label = setPartLabel(p.kind);
      if (q && 'sheet' in q) sheetParts.push({ kind: 'jewel', label, sheet: { title: p.design.title, who, sheet: q.sheet, metalDates: q.metalDates, houseRules: q.houseRules } });
      else if (q && 'pieces' in q && !isJewelConfig(p.config))
        sheetParts.push({ kind: 'sheet', label, sheet: { title: p.design.title, who, quote: { pieces: q.pieces, order: q.order, engraving: q.engraving, resize: q.resize, houseRules: q.houseRules, metalDates: q.metalDates }, hands: p.config.pieces.map((x) => x.w) } });
    });
  }
  return (
    <section className={`${css.rcard} ${replaced ? css.old : ''}`} aria-label={title} data-ring-design={viewer} data-ring-set={parts.length} data-ring-replaced={replaced ? '' : undefined}>
      <div className={css.rh}>
        <Gem aria-hidden width={18} height={18} className={css.ic} />
        <b>{title}</b>
        <span className={css.chip}>{replaced ? W.replaced : couple ? W.sent : W.fresh}</span>
      </div>
      {replaced ? <p className={css.lline}>{couple ? 'You sent a newer set below. This one is kept for the record.' : 'They sent a newer set below. Quote from that one.'}</p> : null}
      <p className={css.lline}>{jewelSetTitle(parts.map((p) => p.kind))}</p>
      {parts.map((p) => (
        <div key={p.kind} data-ring-set-part={p.kind}>
          <p className={css.lline}>
            <b>{setPartLabel(p.kind)}</b> · {p.design.title}
          </p>
          {p.design.rows.map((r, i) => (
            <div key={`${r.label}-${i}`} className={css.rr}>
              <span>{r.label}</span>
              <b>{r.words}</b>
            </div>
          ))}
        </div>
      ))}
      {parts.some((p) => p.design.sizeToConfirm) ? <p className={css.lline} data-ring-size-to-confirm="">{W.sizeToConfirm}</p> : null}
      {!couple && quote && quote.notPriced.length > 0 ? (
        <p className={css.lline} data-ring-not-priced="">Not priced in your library: {quote.notPriced.join(', ')}</p>
      ) : null}
      <p className={css.lline}>{couple ? W.coupleAsk : 'Quote the set from their design: one quote, a section per piece. The build sheet has every piece.'}</p>
      {couple ? (
        <div className={css.ra}>
          <ActionButton tone="neutral" icon={Gem} label="Open in Jewellery Maker" onClick={() => setReopen(true)} data-ring-reopen="" />
        </div>
      ) : null}
      {reopen ? <RingMakerFromChat threadId={threadId} start={parts.map((p) => p.config)} onClose={() => setReopen(false)} /> : null}
      {!couple && !replaced && quote ? (
        <div className={css.ra}>
          <ActionButton tone="brand" main icon={FileText} label="Make a quote" onClick={() => setQuoting(true)} data-ring-quote="" />
          {sheetParts.length === parts.length ? <ActionButton tone="neutral" icon={Printer} label={W.sheet} onClick={() => setSheet(true)} data-ring-sheet="" /> : null}
          <ActionButton
            tone="neutral"
            icon={MessageCircle}
            label="Reply"
            onClick={() => {
              const box = document.querySelector<HTMLTextAreaElement>('[data-chat-composer-row] textarea');
              box?.scrollIntoView({ block: 'nearest' });
              box?.focus();
            }}
          />
        </div>
      ) : null}
      {sheet && sheetParts.length === parts.length ? (
        <Suspense fallback={null}>
          <RingPages what={{ kind: 'set', who, parts: sheetParts }} onClose={() => setSheet(false)} />
        </Suspense>
      ) : null}
      {stamp ? <p className={css.meta}>{stamp}</p> : null}
    </section>
  );
}
