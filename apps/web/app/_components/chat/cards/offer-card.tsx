'use client';

/**
 * 🏷 THE OFFER CARD (Quote + negotiation · Piece 1 · PR-4, owner 2026-11-12; approved design quote-maker-polish.html —
 * the (+) "Offer · They apply it with one tap" sheet and the "Your offer · <name>" card).
 *
 *   OfferDropCard     the supplier's (+) draft: Which offer? · Good until → "Drop into the chat" (their own insert)
 *   DroppedOfferCard  the card in the stream, both sides: open (couple: Not now · Apply to my quote) · applied ·
 *                     expired · ended — every state from `dropState` (lib/offer-drop.ts), never a flag of its own
 *
 * LAZY: reached only through a `next/dynamic` entry in `thread-parts` (the controller registers it in lazy-cards.tsx
 * when PR-3's (+) lands — see the PR body). Prices nothing itself: the preview is `offerVersion` → `offersForQuote`,
 * and the Apply is priced again on the server.
 */
import { OFFER_WAITS_FOR_THE_DAY, offerNeedsTheDay } from '@/lib/quote-offer-door';
import { useCallback, useEffect, useId, useState } from 'react';
import { Check, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { DateRow } from '@/app/_components/form-row-date';
import { applyDroppedOffer } from '@/app/_actions/offer-card-actions';
import { isRunning } from '@/lib/offers';
import { manilaTodayIsoFor } from '@/lib/quote-valid-until';
import { applyRefusal, coupleSeesDrop, dayWords, dropPicks, dropSavesWords, dropState, goodUntilWords, offerTakesWords, offerVersion, priceWordsFor, reachedLines } from '@/lib/offer-drop';
import { ChatCardShell, ChatStepCard, type ChatCardStep } from '../chat-step-card';
import { CLIENT_IS_NOT_YOURS } from '@/lib/vendor-duties';
import { dropOfferIntoChat, loadDroppedOffer, loadMyOffers, type DropContext, type DroppableOffer, type DroppedOffer } from './offer-calls';
import { CouldNotLoad, EmptyLine, EqualRow, KindCard, KindTag, Loading, Problem, type Read } from './card-bits';
import { heard } from '@/lib/heard';

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// ── The supplier's drop ───────────────────────────────────────────────────────

export function OfferDropCard({
  threadId,
  eventDay = null,
  onClose,
  onDropped,
  seed,
  seedContext,
  seedPick,
  startStep = 0,
}: {
  threadId: string;
  /** The exact day the page already read, or null. A shop cannot read the event row from the browser. */
  eventDay?: string | null;
  onClose: () => void;
  onDropped?: () => void;
  /** The shop's offers already in hand (the dev lab) — skips the first fetch. */
  seed?: DroppableOffer[];
  /** The live quote + couple already in hand (the dev lab). */
  seedContext?: DropContext;
  /** The offer already picked (the dev lab). */
  seedPick?: string;
  startStep?: number;
}) {
  const id = useId();
  const today = manilaTodayIsoFor(Date.now());
  const [read, setRead] = useState<Read<DroppableOffer[]>>(seed ? { at: 'ok', data: seed.filter((o) => isRunning(o.offer, today)) } : { at: 'loading' });
  const [ctx, setCtx] = useState<DropContext | null>(seedContext ?? null);
  const [pick, setPick] = useState<string | null>(seedPick ?? null);
  const [goodUntil, setGoodUntil] = useState<string | null>(null);
  const [step, setStep] = useState(startStep);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [mayDrop, setMayDrop] = useState(true);

  const load = useCallback(async () => {
    setRead({ at: 'loading' });
    const r = await loadMyOffers(threadId);
    if (r.ok) setCtx(r.context);
    if (r.ok) setMayDrop(r.mayDrop);
    setRead(r.ok ? { at: 'ok', data: r.offers.filter((o) => isRunning(o.offer, today)) } : { at: 'failed' });
  }, [threadId, today]);
  useEffect(() => {
    if (!seed) void load();
  }, [load, seed]);

  if (read.at !== 'ok' || read.data.length === 0 || !mayDrop) {
    return (
      <ChatCardShell topic="quote" kicker="You · not sent yet" title="Drop an offer" onClose={onClose}>
        {read.at === 'loading' ? <Loading /> : read.at === 'failed' ? <CouldNotLoad what="your offers" onRetry={() => void load()} /> : !mayDrop ? <EmptyLine line={CLIENT_IS_NOT_YOURS} /> : <EmptyLine line="No running offer yet — make one in Shop › Offers first." />}
      </ChatCardShell>
    );
  }
  // 🔒 Owner 13 Nov: "Grey out the offers that are worse instead. We do not hide them, we just cannot pick them."
  const picks = dropPicks({ offers: read.data.map((o) => o.offer), quote: ctx?.quote ?? null, today, eventDate: ctx?.eventDate ?? eventDay, now: new Date() });
  const pickOf = (offerId: string) => picks.find((p) => p.offerId === offerId) ?? null;
  const chosenRow = read.data.find((o) => o.offer.id === pick) ?? null;
  const chosenPick = chosenRow ? pickOf(chosenRow.offer.id) : null;
  const chosen = chosenRow && chosenPick?.pickable ? chosenRow : null;
  const saves = chosenPick ? dropSavesWords(ctx?.couple ?? '', chosenPick) : null;
  // The drop holds a week by default, never past the offer's own last day.
  const maxDay = chosen?.offer.untilDate ?? null;
  const shown = maxDay && maxDay < addDays(today, 7) ? maxDay : addDays(today, 7);
  const steps: ChatCardStep[] = [
    {
      title: 'Which offer?',
      body: (
        <div className="grid gap-2" data-offer-drop-pick="">
          <PickMenu
            label="Which offer?"
            value={pick}
            options={read.data.map((o) => ({
              key: o.offer.id,
              label: `${o.offer.name.trim() || 'Your offer'} · ${priceWordsFor(o.offer)}`,
              disabledNote: pickOf(o.offer.id)?.pickable ? undefined : pickOf(o.offer.id)?.waitsForTheDay ? 'Counts once the exact day is picked' : 'Saves no more than the current quotation',
            }))}
            onPick={(k) => {
              if (pickOf(k)?.pickable) setPick(k);
            }}
            buttonText={chosen ? undefined : 'Pick one'}
            dataAttr="data-offer-drop-offer"
          />
          {saves ? (
            <div className="grid gap-0.5" data-offer-drop-saves="">
              <p className="text-[14px] font-medium text-success-700">{saves[0]}</p>
              <p className="text-[14px] tabular-nums text-ink">{saves[1]}</p>
            </div>
          ) : null}
          <p className="text-[13px] text-ink/60">They apply it with one tap — it comes off its own card only.</p>
        </div>
      ),
      ok: !!chosen,
    },
    {
      title: 'Good until',
      sub: chosen?.offer.untilDate ? `The offer itself ends ${dayWords(chosen.offer.untilDate)}` : 'The offer itself runs until you switch it off',
      body: (
        <div className="grid gap-2" data-offer-drop-until="">
          <DateRow name="Good until" value={goodUntil} shown={shown} today={today} min={today} max={maxDay} onKeep={(d) => setGoodUntil(d)} />
          <Problem text={problem} />
        </div>
      ),
      ok: !!chosen,
    },
  ];
  return (
    <form
      id={id}
      action={async () => {
        if (!chosen) return;
        setSending(true);
        setProblem(null);
        const r = await heard(dropOfferIntoChat({ threadId, rowId: chosen.rowId, offer: chosen.offer, goodUntil: goodUntil ?? shown }));
        setSending(false);
        if (r.ok) {
          onDropped?.();
          onClose();
        } else setProblem(r.message);
      }}
    >
      <ChatStepCard topic="quote" kicker="You · not sent yet" title="Drop an offer" steps={steps} step={step} onStep={setStep} sendLabel="Drop into the chat" sending={sending} onClose={onClose} submitForm={id} />
    </form>
  );
}

// ── The card in the stream ────────────────────────────────────────────────────

export function DroppedOfferCard({
  messageId,
  viewer,
  kicker,
  eventDay = null,
  seed,
}: {
  messageId: string;
  /** Who is looking: the couple gets Apply; the supplier sees where it stands. */
  viewer: 'couple' | 'supplier';
  /** "You · 14:02" / "Rosa · 14:02" — the stream's own sender line. */
  kicker: string;
  /** The exact day the page already read, or null. A shop cannot read the event row from the browser. */
  eventDay?: string | null;
  /** A read already in hand (the dev lab, a test) — skips the first fetch. */
  seed?: DroppedOffer;
}) {
  const today = manilaTodayIsoFor(Date.now());
  const [read, setRead] = useState<Read<DroppedOffer>>(seed ? { at: 'ok', data: seed } : { at: 'loading' });
  const [later, setLater] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRead({ at: 'loading' });
    const r = await loadDroppedOffer(messageId);
    setRead(r.ok ? { at: 'ok', data: r.drop } : { at: 'failed' });
  }, [messageId]);
  useEffect(() => {
    if (!seed) void load();
  }, [load, seed]);

  if (read.at !== 'ok') {
    return (
      <KindCard kind="offer" topic="quote" kicker={`Offer · ${kicker}`} title="Your offer" tone={viewer === 'supplier' ? 'mine' : 'theirs'}>
        {read.at === 'loading' ? <Loading /> : <CouldNotLoad what="this offer" onRetry={() => void load()} />}
      </KindCard>
    );
  }
  const d = read.data;
  const day = d.eventDate ?? eventDay;
  const st = dropState({ markerPresent: d.markerPresent, offer: d.offer, goodUntil: d.goodUntil, today, appliedIn: d.appliedIn });
  const name = d.offer?.name.trim() || 'Your offer';
  const preview =
    st.k === 'open' && d.offer && d.quote
      ? offerVersion({
          offer: d.offer,
          lines: d.quote.lines,
          totalCentavos: d.quote.totalCentavos,
          quoteCardIds: d.quote.cardIds,
          paymentSchedule: d.quote.schedule,
          paidSeqs: new Set(),
          today,
          eventDate: day,
          now: new Date(),
        })
      : null;
  // 🔒 Owner 13 Nov: the couple sees only an ACTIVE drop that saves MORE than the quote's current offer.
  if (viewer === 'couple' && !coupleSeesDrop(st, preview)) return null;
  // 📅 An offer that depends on the event day: shown to both sides, applied once the hosts have picked the exact one.
  const waitsForTheDay = st.k === 'open' && d.offer != null && !day && offerNeedsTheDay(d.offer);
  const reachedLabels = d.offer && d.quote ? reachedLines(d.quote.lines, d.offer, d.quote.cardIds).map((l) => String(l.label)) : [];

  const apply = async () => {
    const early = applyRefusal({ offer: d.offer, goodUntil: d.goodUntil, today });
    if (early) return setProblem(early);
    setBusy(true);
    setProblem(null);
    const r = await heard(applyDroppedOffer(d.messageId));
    setBusy(false);
    if (r.ok) void load();
    else setProblem(r.message);
  };

  return (
    <KindCard
      kind="offer"
      topic="quote"
      kicker={`Offer · ${kicker}`}
      title={name}
      tone={viewer === 'supplier' ? 'mine' : 'theirs'}
      turn={st.k === 'applied' ? 'done' : st.k === 'expired' || st.k === 'ended' || st.k === 'gone' ? 'old' : viewer === 'couple' && !later ? 'me' : 'wait'}
      settled={
        st.k === 'applied'
          ? `${name} · Applied · it is the named line on v${st.version}`
          : st.k === 'expired'
            ? `${name} · Expired ${dayWords(st.goodUntil)} · ask again`
            : st.k === 'ended'
              ? `${name} · This offer has ended`
              : st.k === 'gone'
                ? `${name} · This offer was removed`
                : undefined
      }
    >
      <div className={`grid gap-2 ${st.k === 'expired' || st.k === 'ended' || st.k === 'gone' ? 'opacity-60' : ''}`} data-offer-card={st.k}>
        {/* The offer kind's signature: what it takes off, as the kind's own pill. */}
        {d.offer ? (
          <p className="flex text-[15px] text-ink">
            <KindTag kind="offer">{priceWordsFor(d.offer)}</KindTag>
          </p>
        ) : null}
        {preview?.ok ? (
          <p className="text-[14px] tabular-nums text-ink/75" data-offer-card-takes="">
            {offerTakesWords(preview.version.fit, reachedLabels)}
          </p>
        ) : null}
        {waitsForTheDay ? <p className="text-sn-base text-ink/70" data-offer-card-waits="">{OFFER_WAITS_FOR_THE_DAY}</p> : null}
        {st.k === 'open' && d.goodUntil ? <p className="text-[13px] text-ink/60">{goodUntilWords(d.goodUntil, today)}</p> : null}

        {st.k === 'applied' ? (
          <p role="status" className="text-[14px] font-medium text-success-700">Applied · it is the named line on v{st.version}</p>
        ) : st.k === 'expired' ? (
          <p role="status" className="text-[14px] text-ink/70">Expired {dayWords(st.goodUntil)} · ask again</p>
        ) : st.k === 'ended' ? (
          <p role="status" className="text-[14px] text-ink/70">This offer has ended</p>
        ) : st.k === 'gone' ? (
          <p role="status" className="text-[14px] text-ink/70">This offer was removed</p>
        ) : viewer === 'supplier' ? (
          <p role="status" className="text-[14px] text-ink/70">Dropped · they can apply it{d.goodUntil ? ` until ${dayWords(d.goodUntil)}` : ''}</p>
        ) : later ? (
          <p role="status" className="text-[14px] text-ink/70">Kept in the chat · apply it any time{d.goodUntil ? ` until ${dayWords(d.goodUntil)}` : ''}</p>
        ) : (
          <>
            {preview && !preview.ok && !waitsForTheDay ? <Problem text={preview.reason} /> : null}
            <EqualRow data="data-offer-card-actions">
              <ActionButton tone="neutral" icon={X} label="Not now" onClick={() => setLater(true)} />
              <ActionButton tone="ok" main icon={Check} label={busy ? 'Applying…' : 'Apply to my quote'} disabled={busy || waitsForTheDay || (preview != null && !preview.ok)} onClick={() => void apply()} />
            </EqualRow>
          </>
        )}
        <Problem text={problem} />
      </div>
    </KindCard>
  );
}
