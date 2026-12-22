'use client';

/**
 * 👟 THE SHOE DESIGN CARD — one card in the client–shop chat for every design a client sends from the Shoe Maker (owner,
 * 21 Dec 2026: *"make ring maker and other makers live"*; specs SHOE_MAKER_PLAN_2026-12-12 S4). The Gown design card's
 * shape (`gown-design-card.tsx`), for shoes.
 *
 * It reads the stored design through `shoeAction({ op: 'design' })` (RLS: only a member of this chat), never the
 * browser's copy:
 *   · the client → "Your shoe design · Sent", their choices, "The shop quotes the price in this chat" · Change my design
 *                  (reopens it to change and send again) · a replaced one says so.
 *   · the shop   → "Shoe design · New", the same rows and their feet · Build sheet (its fit, the warnings and the 1:1
 *                  pages, S5) · Make a quote opens the shipped quote card with the design as its note and the shop's OWN
 *                  library prices as its offer and lines (nothing priced → the shop types its offer) · Reply.
 * No price on either face (plan §1: the client sees only the shoemaker's own quote). A failed read says so with Try
 * again; it is never shown as an empty design.
 */
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AlertCircle, ClipboardList, FileText, Footprints, MessageCircle, RotateCw } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { shoeAction } from '@/app/_components/shoe-maker/shoe-call';
import type { ShoeDesignRead } from '@/app/_components/shoe-maker/shoe-actions';
import { ShoeMakerFromChat } from '@/app/_components/shoe-maker/shoe-plus';
import { sanitizeShoeConfig } from '@/lib/shoe-config';
import { SHOE_CARD_WORDS as W } from '@/lib/shoe-maker';
import { SHOE_SIDES, shoeOrderBlocked, type ShoeFit } from '@/lib/shoe-fit';

const ShoeBuildSheet = lazy(() => import('@/app/_components/shoe-maker/shoe-build-sheet').then((m) => ({ default: m.ShoeBuildSheet })));
import { MakeQuoteCard } from './make-quote-card';
import css from './cake-design-card.module.css';

type ReadState = { at: 'loading' } | { at: 'failed' } | { at: 'ok'; data: ShoeDesignRead };

export function ShoeDesignCard({
  threadId,
  messageId,
  eventDate = null,
  stamp = null,
  clientName = null,
  seed,
}: {
  threadId: string;
  messageId: string;
  eventDate?: string | null;
  /** "You · sent from the Shoe Maker · 10:24" under the card. */
  stamp?: string | null;
  /** The client's name as the shop sees it (the build sheet's head). */
  clientName?: string | null;
  /** Labs only: a design to draw without a read (or 'failed' to draw the refused read). */
  seed?: ShoeDesignRead | 'failed';
}) {
  const [read, setRead] = useState<ReadState>(seed === 'failed' ? { at: 'failed' } : seed ? { at: 'ok', data: seed } : { at: 'loading' });
  const [quoting, setQuoting] = useState(false);
  const [reopen, setReopen] = useState(false);
  const [sheet, setSheet] = useState(false);
  const load = useCallback(() => {
    setRead({ at: 'loading' });
    void shoeAction({ op: 'design', threadId, messageId })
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
          <Footprints aria-hidden width={18} height={18} className={css.ic} />
          <b>{W.shopTitle}</b>
        </div>
        <div className={`skeleton ${css.ghost}`} />
      </section>
    );
  }
  if (read.at === 'failed') {
    return (
      <section className={`${css.rcard} ${css.fail}`} aria-label={W.shopTitle} data-shoe-design="failed">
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

  const { viewer, rows, title: designTitle, quoteNote, replaced, config, feet, forShop } = read.data;
  const client = viewer === 'couple';

  if (quoting && !client && quoteNote !== null) {
    // The shop's own library prices as the offer and its lines; a library that did not read leaves the note alone.
    const q = forShop?.quote;
    return <MakeQuoteCard threadId={threadId} eventDate={eventDate} onClose={() => setQuoting(false)} prefill={q ? { picked: [], offerCentavos: q.offerCentavos, note: q.note, lines: q.lines } : { picked: [], offerCentavos: 0, note: quoteNote }} />;
  }
  const feetWords =
    feet.s === 'unread'
      ? 'Their feet couldn’t be read just now.'
      : feet.s === 'none'
        ? 'No feet sent: measure them at the fitting.'
        : SHOE_SIDES.map((s) => `${s.label} ${feet.feet[s.id].lengthCm === null ? '—' : `${feet.feet[s.id].lengthCm} cm`}`).join(' · ') + (feet.feet.source === 'estimated' ? ' (est. from the size)' : feet.feet.source === 'traced' ? ' (est. traced from a photo)' : '');
  const saveFit = (fit: ShoeFit) =>
    setRead((r) => (r.at === 'ok' && r.data.forShop ? { at: 'ok', data: { ...r.data, forShop: { ...r.data.forShop, fit: { s: 'ok', fit, fitAt: new Date().toISOString() } } } } : r));

  const title = client ? W.clientTitle : W.shopTitle;
  const start = sanitizeShoeConfig(config);
  return (
    <section className={`${css.rcard} ${replaced ? css.old : ''}`} aria-label={title} data-shoe-design={viewer} data-shoe-replaced={replaced ? '' : undefined}>
      <div className={css.rh}>
        <Footprints aria-hidden width={18} height={18} className={css.ic} />
        <b>{title}</b>
        <span className={css.chip}>{replaced ? W.replaced : client ? W.sent : W.fresh}</span>
      </div>
      {replaced ? <p className={css.lline}>{client ? W.clientReplaced : W.shopReplaced}</p> : null}
      <p className={css.lline}>{designTitle}</p>
      {rows.map((r) => (
        <div key={r.label} className={css.rr}>
          <span>{r.label}</span>
          <b>{r.words}</b>
        </div>
      ))}
      <div className={css.rr} data-shoe-card-feet={feet.s}>
        <span>{client ? 'Your feet' : 'Feet'}</span>
        <b>{feetWords}</b>
      </div>
      {!client && forShop ? (
        <p className={css.lline} data-shoe-card-ready={shoeOrderBlocked(forShop.warnings) ? 'blocked' : 'ready'}>
          {shoeOrderBlocked(forShop.warnings) ? 'Not ready to build: open the build sheet.' : 'Ready to build.'}
        </p>
      ) : null}
      {!client && forShop?.fit.s === 'unread' ? <p className={css.lline}>Couldn’t read your saved fit just now. Try again to open the build sheet.</p> : null}
      <p className={css.lline}>{client ? W.clientAsk : W.shopAsk}</p>
      {client && start.ok ? (
        <div className={css.ra}>
          <ActionButton tone="neutral" icon={Footprints} label={W.open} onClick={() => setReopen(true)} data-shoe-reopen="" />
        </div>
      ) : null}
      {reopen && start.ok ? <ShoeMakerFromChat threadId={threadId} start={start.config} onClose={() => setReopen(false)} /> : null}
      {!client && !replaced && quoteNote !== null ? (
        <div className={css.ra}>
          <ActionButton tone="brand" main icon={FileText} label="Make a quote" onClick={() => setQuoting(true)} data-shoe-quote="" />
          {/* A saved fit that did not read is never opened as an empty one (a save would overwrite it). */}
          {forShop && start.ok && forShop.fit.s !== 'unread' ? <ActionButton tone="neutral" icon={ClipboardList} label="Build sheet" onClick={() => setSheet(true)} data-shoe-sheet="" /> : null}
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
      {sheet && forShop && start.ok ? (
        <Suspense fallback={null}>
          <ShoeBuildSheet
            threadId={threadId}
            designId={read.data.designId}
            who={clientName ?? 'Client'}
            config={start.config}
            clientFeet={feet.s === 'sent' ? feet.feet : null}
            startFit={forShop.fit.s === 'ok' ? forShop.fit.fit : null}
            onSaved={saveFit}
            onClose={() => setSheet(false)}
          />
        </Suspense>
      ) : null}
      {stamp ? <p className={css.meta}>{stamp}</p> : null}
    </section>
  );
}
