'use client';

/**
 * 👥 GUEST COUNT CHANGED — under lane B's "Guest count changed · 150 → 170 guests" line (Supplier Build 3 · lane C;
 * prototype v8.3 `guestsCard`).
 *
 * Owner, 9 Nov: only the quote's PER-GUEST lines (`pricing_basis = 'per_pax'`) re-multiply, never below `min_pax`;
 * flat lines never move; a lower total is held at the paid quotation. The supplier answers **Apply ₱X | Keep price**
 * (one row, equal widths). Apply posts a NEW VERSION through the shipped send (the hosts accept it like any other);
 * Keep price posts one line. A quote with no per-guest line is only told ("the price does not move by itself") with
 * Change quote | No change. A LOCKED quote is never recounted: "<supplier>'s price is final".
 */
import { useCallback, useEffect, useState } from 'react';
import { Check, FilePlus2, Minus, PencilLine } from 'lucide-react';
import { supplierChangeOrderHref } from '@/lib/chat-plus';
import { ActionButton } from '@/components/action-button';
import { DateRow } from '@/app/_components/form-row-date';
import { sendCustomProposalFromChat } from '@/app/vendor-dashboard/messages/[threadId]/proposal-actions';
import { formatCentavosPhp } from '@/lib/php';
import { formatCount } from '@/lib/format-number';
import { patchPlus } from '@/lib/chat-plus-store';
import { deltaWords, guestRecount, recountedLines, type PerPaxLine, type Recount } from '@/lib/chat-cards';
import { manilaTodayIsoFor } from '@/lib/quote-valid-until';
import { keepPriceFromChat, loadRecount, type QuoteForCard } from './card-calls';
import { CouldNotLoad, EqualRow, KindCard, KindTag, Loading, Problem, type Read } from './card-bits';
import { heardOrLeft, heard } from '@/lib/heard';

export function GuestRecountCard({
  threadId,
  from,
  to,
  viewer,
  supplierName,
  eventDate,
  seed,
}: {
  threadId: string;
  from: number;
  to: number;
  viewer: 'vendor' | 'couple';
  supplierName: string;
  eventDate: string | null;
  seed?: { quote: QuoteForCard | null; perPax: PerPaxLine[] };
}) {
  const [read, setRead] = useState<Read<{ quote: QuoteForCard | null; perPax: PerPaxLine[] }>>(seed ? { at: 'ok', data: seed } : viewer === 'vendor' ? { at: 'loading' } : { at: 'ok', data: { quote: null, perPax: [] } });
  const [done, setDone] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [validUntil, setValidUntil] = useState<string | null>(null);
  const load = useCallback(() => {
    setRead({ at: 'loading' });
    void loadRecount(threadId).then((r) => setRead(r.ok ? { at: 'ok', data: { quote: r.quote, perPax: r.perPax } } : { at: 'failed' }));
  }, [threadId]);
  useEffect(() => {
    if (!seed && viewer === 'vendor') load();
  }, [load, seed, viewer]);

  const head = (
    <p className="text-[15px] text-ink">
      Guests <b className="tabular-nums">{formatCount(from)} → {formatCount(to)}</b>
    </p>
  );
  if (viewer === 'couple') {
    return (
      <KindCard kind="quote" topic="quote" kicker="Guest count" title="Guest count changed">
        <div className="grid gap-2">
          {head}
          <p className="text-[14px] text-ink/60">{supplierName} decides: apply a new total for the per-guest lines, or keep the price.</p>
        </div>
      </KindCard>
    );
  }
  if (read.at !== 'ok') {
    return (
      <KindCard kind="quote" topic="quote" kicker="Guest count" title="Guest count changed">
        {read.at === 'loading' ? <Loading /> : <CouldNotLoad what="your quote" onRetry={load} />}
      </KindCard>
    );
  }
  const q = read.data.quote;
  if (!q) return null; // no quote yet — nothing to re-price; lane B's line already told them
  const r: Recount = guestRecount({ lines: q.lines, perPax: read.data.perPax, from, to, floorCentavos: q.floorCentavos, locked: q.locks.quote, supplierName });
  const today = manilaTodayIsoFor(Date.now());

  const apply = async () => {
    if (r.kind !== 'recount' || !validUntil) return;
    setBusy(true);
    setProblem(null);
    const lines = recountedLines(q.lines, r);
    const fd = new FormData();
    fd.set('thread_id', threadId);
    fd.set(
      'payload',
      JSON.stringify({
        lineItems: lines.map((l) => ({ label: l.label, detail: l.detail, amount_centavos: l.amountCentavos })),
        validUntil,
        title: q.title,
        schedule: q.plan ? { manual: q.plan.manual, autoBalance: q.plan.autoBalance, creditCentavos: q.creditCentavos } : null,
        paymentMethodIds: q.paymentMethodIds,
        includesSetnayanGift: q.gift,
        serviceCardIds: q.serviceCardIds,
      }),
    );
    // The shipped send ends on its own notice; it only returns here when it never arrived.
    setProblem(await heardOrLeft(sendCustomProposalFromChat(fd)));
    setBusy(false);
  };
  const keep = async () => {
    setBusy(true);
    setProblem(null);
    const fd = new FormData();
    fd.set('thread_id', threadId);
    fd.set('total_words', formatCentavosPhp(q.totalCentavos));
    fd.set('guests', String(to));
    const res = await heard(keepPriceFromChat(fd));
    setBusy(false);
    if (res.ok) setDone(`Price kept at ${formatCentavosPhp(q.totalCentavos)}`);
    else setProblem(res.message);
  };

  return (
    <KindCard
      kind="quote"
      topic="quote"
      kicker="Guest count"
      title="Guest count changed"
      turn={done ? 'done' : r.kind === 'locked' ? 'wait' : 'me'}
      settled={done ? `Guests ${formatCount(from)} → ${formatCount(to)} · ${done}` : undefined}
    >
      <div className="grid gap-2" data-recount={r.kind}>
        {head}
        {r.kind === 'locked' ? (
          <p className="text-[14px] text-ink/60">{r.line}</p>
        ) : r.kind === 'inform' ? (
          <>
            <p className="text-[14px] text-ink/65">Your quote has no per-guest price — every line is flat, so the total stays {formatCentavosPhp(r.totalCentavos)}.</p>
            {done ? (
              <p className="text-[14px] font-medium text-success-700">{done}</p>
            ) : (
              <EqualRow>
                <ActionButton tone="neutral" icon={Minus} label="No change" onClick={() => setDone('No change')} />
                <ActionButton tone="brand" main icon={PencilLine} label="Change quote" onClick={() => patchPlus(threadId, { draft: { kind: 'quote', startedAt: Date.now() } })} />
              </EqualRow>
            )}
          </>
        ) : (
          <>
            <ul className="grid gap-1 text-[14px]">
              {r.rows.map((x) => (
                <li key={x.key} className="flex justify-between gap-3">
                  <span className="min-w-0 text-ink/75">
                    <span className="block truncate">{x.label}</span>
                    <span className="block text-[12px] text-ink/50">per guest{x.minPax ? ` · min ${formatCount(x.minPax)}` : ''} · from your quotation</span>
                  </span>
                  <span className="flex-none tabular-nums">
                    {formatCount(x.fromQty)} → {formatCount(x.toQty)} × {formatCentavosPhp(x.rateCentavos)}
                  </span>
                </li>
              ))}
              <li className="flex justify-between gap-3 text-ink/60">
                <span>Flat lines</span>
                <span>do not move</span>
              </li>
              <li className="flex justify-between gap-3 font-semibold">
                <span>Total</span>
                <span className="tabular-nums">
                  {formatCentavosPhp(r.oldTotalCentavos)} → {formatCentavosPhp(r.newTotalCentavos)} ({deltaWords(r.newTotalCentavos, r.oldTotalCentavos)})
                </span>
              </li>
            </ul>
            {r.floored && q.floorCentavos != null ? <p className="text-[13px] text-ink/60">Held at the paid quotation {formatCentavosPhp(q.floorCentavos)} — a lower count never goes under it.</p> : null}
            {done ? (
              <p className="text-[14px] font-medium text-success-700">{done}</p>
            ) : (
              <>
                {q.requote === 'ok' ? <DateRow name="Valid until" value={validUntil} today={today} min={today} max={eventDate} onKeep={(d) => setValidUntil(d)} note="Needed to apply — a new version is a new quotation." /> : null}
                {q.requote === 'ok' ? (
                  <EqualRow>
                    <ActionButton tone="ok" main icon={Check} label={`Apply ${formatCentavosPhp(r.newTotalCentavos)}`} onClick={() => void apply()} waiting={busy || !validUntil || validUntil <= today} />
                    <ActionButton tone="ok" icon={Minus} label="Keep price" onClick={() => void keep()} waiting={busy} />
                  </EqualRow>
                ) : (
                  // The shipped S5 gate refuses a new version on a confirmed booking — say so, keep the one answer left.
                  <>
                    <p className="text-[13px] text-ink/60">Booked — a new total goes through a change order, not a new quote.</p>
                    <EqualRow>
                      <ActionButton tone="ok" icon={Minus} label="Keep price" onClick={() => void keep()} waiting={busy} />
                      {/* 🔒 CHAT-19: the change order it names, one tap away (the shipped Change orders). */}
                      <ActionButton tone="neutral" icon={FilePlus2} label="Change order" href={supplierChangeOrderHref(q.eventId)} />
                    </EqualRow>
                  </>
                )}
              </>
            )}
          </>
        )}
        <Problem text={problem} />
      </div>
    </KindCard>
  );
}

/**
 * 👥💸 THE QUOTE ROSE BY ITSELF — under the line "Quote rose to N pax · +₱X" that `quote_follow_guest_count` posts
 * (migration 20271339826198; Piece 1 · PR-2; DECISION_LOG 2026-11-12 "Three quote rulings" (1) and "QUOTE MONEY — THREE
 * ANSWERS" (3)). Owner: a pax-driven rise does NOT need the couple to re-accept — paid payments stay, the Final balance
 * grows, the couple is TOLD, not asked. So this card has no button on either side. Words only from the line itself.
 */
export function QuoteRoseCard({ pax, deltaWords, viewer, supplierName }: { pax: number; deltaWords: string; viewer: 'vendor' | 'couple'; supplierName: string }) {
  return (
    <KindCard kind="quote" topic="quote" kicker="Guest list" title="Quote rose">
      <div className="grid gap-2" data-quote-rose="">
        <p className="text-[15px] text-ink">
          Now <b className="tabular-nums">{formatCount(pax)} pax</b> · <KindTag kind="quote">+{deltaWords}</KindTag>
        </p>
        <p className="text-[14px] text-ink/65">
          {viewer === 'vendor'
            ? 'Their guest list grew past your quote, so the per-guest lines followed it. The rise is added to the Final balance — paid payments stay as they are.'
            : `${supplierName}’s quote follows your guest list. The rise is added to the Final balance — what you have paid stays as it is. Nothing to accept.`}
        </p>
      </div>
    </KindCard>
  );
}

/**
 * 📉 THE QUOTE FELL BACK BY ITSELF — under the line "Quote fell to N pax · −₱X" (migration 20271340566104; DECISION_LOG
 * 2026-11-12 "WHEN A GUEST IS REMOVED, THE PRICE FALLS BACK — UNLESS THE SUPPLIER LOCKED IT"). The mirror of
 * `QuoteRoseCard`: told, not asked — no button on either side; paid payments stay, the drop comes off the Final balance.
 */
export function QuoteFellCard({ pax, deltaWords, viewer, supplierName }: { pax: number; deltaWords: string; viewer: 'vendor' | 'couple'; supplierName: string }) {
  return (
    <KindCard kind="quote" topic="quote" kicker="Guest list" title="Quote fell">
      <div className="grid gap-2" data-quote-fell="">
        <p className="text-[15px] text-ink">
          Now <b className="tabular-nums">{formatCount(pax)} pax</b> · <KindTag kind="quote">−{deltaWords}</KindTag>
        </p>
        <p className="text-[14px] text-ink/65">
          {viewer === 'vendor'
            ? 'Their guest list shrank, so the per-guest lines followed it. The drop comes off the Final balance — paid payments stay as they are.'
            : `${supplierName}’s quote follows your guest list. The drop comes off the Final balance — what you have paid stays as it is. Nothing to accept.`}
        </p>
      </div>
    </KindCard>
  );
}
