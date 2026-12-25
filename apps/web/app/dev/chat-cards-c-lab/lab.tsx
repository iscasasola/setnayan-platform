/**
 * /dev/chat-cards-c-lab — Supplier Build 3 · lane C's step-by-step cards on fixture data: no sign-in, no database.
 * DEV-ONLY: production builds 404 this route. Names and amounts are samples — nobody real.
 *
 *   ?m=quote|payment|logpay|form|answer|files|decision|ask|askcard|counter|countercard|plan|plancard|recount|book   the card
 *   ?m=rose     "Quote rose to N pax · +₱X" as both sides' streams draw it (PR-2) · ?m=balance  the Final balance growing
 *   ?m=fell     "Quote fell to N pax · −₱X" as both sides' streams draw it · ?m=drop  the Final balance shrinking (paid stays)
 *   ?m=dealend  🏁 The deal's end (Unichat part H2): terms at Accept · receipt · crew · handover · review, both sides
 *               (&f=1: the hosts' cards unseeded, so each read is refused and draws its "Couldn't load" face)
 *   ?m=make     🧾 Make a quote (cut 7) — the short card a no-quote chat drops (&e=1: a shop with no card on)
 *   &e=1                                                                          its honest EMPTY state
 *   &step=N                                                                       open on step N (filled up to it)
 */
import { notFound } from 'next/navigation';
import { QuoteStepCard } from '@/app/_components/chat/cards/quote-step-card';
import { MakeQuoteCard } from '@/app/_components/chat/cards/make-quote-card';
import { PaymentStepCard } from '@/app/_components/chat/cards/payment-step-card';
import { LogPaymentCard } from '@/app/_components/chat/cards/log-payment-card';
import { FormAnswerCard, FormStepCard } from '@/app/_components/chat/cards/form-step-card';
import { FilesStepCard } from '@/app/_components/chat/cards/files-step-card';
import { DecisionStepCard } from '@/app/_components/chat/cards/decision-step-card';
import { AskChangeDoor, ChangeAskCard } from '@/app/_components/chat/cards/ask-change-card';
import { NegotiateDraft, NegotiationCard } from '@/app/_components/chat/cards/negotiate-cards';
import type { ChangeAskRow, NegotiationQuote } from '@/app/_components/chat/cards/card-calls';
import { GuestRecountCard } from '@/app/_components/chat/cards/guest-recount-card';
import { BookRequestCard } from '@/app/_components/chat/cards/book-request-card';
import type { QuoteForCard } from '@/app/_components/chat/cards/card-calls';
import { planLedger } from '@/lib/chat-cards';
import { formatPhp } from '@/lib/php';
import { StreamLineCard } from '@/app/_components/chat/cards/stream-line-card';
import { followGuestCount } from '@/lib/quote-pax-follow';
import { ReceiptCard } from '@/app/_components/chat/cards/receipt-card';
import { CrewDayCard } from '@/app/_components/chat/cards/crew-day-card';
import { HandoverCard, ReviewAskCard } from '@/app/_components/chat/cards/handover-card';
import { QuoteTermsLine } from '@/app/_components/chat/cards/quote-terms-line';

const THREAD = '00000000-0000-4000-8000-00000000c0de';
const EVENT = '00000000-0000-4000-8000-0000000e0e0e';
const EVENT_DAY = '2027-03-13';
const BACK = '/dev/chat-cards-c-lab';
const C = (php: number) => php * 100; // centavos

const QUOTE: QuoteForCard = {
  proposalId: '00000000-0000-4000-8000-0000000000a1',
  publicId: 'S89P-LAB0000001',
  title: 'Full-day coverage',
  status: 'accepted',
  totalCentavos: C(60_000),
  lines: [
    { key: 'l0', label: 'Full-day coverage', detail: null, amountCentavos: C(45_000) },
    { key: 'l1', label: 'Second shooter', detail: null, amountCentavos: C(9_000) },
    { key: 'l2', label: 'Guest portrait prints', detail: `150 × 40`, amountCentavos: C(6_000) },
  ],
  items: [
    { label: 'Full-day coverage', detail: null, amount_centavos: C(45_000) },
    { label: 'Second shooter', detail: null, amount_centavos: C(9_000) },
    { label: 'Guest portrait prints', detail: `150 × 40`, amount_centavos: C(6_000) },
  ],
  validUntil: null,
  paymentMethodIds: [],
  gift: null,
  serviceCardIds: [],
  plan: {
    manual: [{ label: 'First payment', kind: 'fixed', amountPhp: 30_000, percent: null, due: 'on_lock', offsetDays: 0 }],
    autoBalance: { label: 'Final balance', due: 'before_event', offsetDays: 14 },
  },
  creditCentavos: 0,
  floorCentavos: C(60_000),
  paidSeqs: [0],
  heldCentavos: { 0: C(30_000) },
  locks: { quote: false, plan: false },
  extras: [
    { id: 'x1', label: 'Drone coverage', qty: 1, pricePhp: 5_000, free: false },
    { id: 'x2', label: 'Same-day edit', qty: 1, pricePhp: 9_800, free: false },
  ],
  pax: 150,
  requote: 'ok',
  eventId: 'lab-event',
};

// 🤝 PR-3 negotiation fixture — ₱60,000, the first ₱30,000 paid; read against a fixed "today" so the shots are stable.
const TODAY = '2026-11-12';
const NEGO: NegotiationQuote = {
  proposalId: QUOTE.proposalId,
  title: QUOTE.title,
  status: 'sent',
  totalCentavos: C(60_000),
  lines: QUOTE.lines,
  planRows: [
    { seq: 0, label: 'First payment', amount_centavos: C(30_000) },
    { seq: 1, label: 'Final balance', amount_centavos: C(30_000), is_auto_balance: true },
  ],
  creditCentavos: 0,
  floorCentavos: C(30_000),
  paidSeqs: [0],
  heldCentavos: { 0: C(30_000) },
  locks: { quote: false, plan: false },
};
const COUNTER = (over: Partial<ChangeAskRow>): ChangeAskRow => ({
  askId: 'c1', subject: 'quote', note: 'Our budget tops out here — can we meet at this?', askedAt: `${TODAY}T02:00:00Z`, status: 'open',
  proposalId: QUOTE.proposalId, amountCentavos: C(55_000), scopeLabel: null, goodUntil: '2026-11-18', raisedBy: 'host', ...over,
});

// 🤝 Part C · the counter's face — the drawing's own scene (UNICHAT-LIVE-2026-11-19 `fresh()`): the hosts ask ₱40,000
// against v2's ₱51,000, good until 24 Nov; the supplier's private lowest is ₱42,500. Made-up lab figures, not SKUs.
const FACE_TODAY = '2026-11-20';
const FACE_QUOTE: NegotiationQuote = {
  ...NEGO,
  totalCentavos: C(51_000),
  lines: [
    { key: 'f0', label: 'Lighting package', detail: null, amountCentavos: C(28_000) },
    { key: 'f1', label: 'Sound system', detail: null, amountCentavos: C(12_500) },
    { key: 'f2', label: 'LED wall 3×2 m', detail: null, amountCentavos: C(7_500) },
    { key: 'f3', label: 'Extra moving heads', detail: null, amountCentavos: C(3_000) },
  ],
  planRows: [
    { seq: 0, label: 'On booking', amount_centavos: C(15_000) },
    { seq: 1, label: 'Final balance', amount_centavos: C(36_000), is_auto_balance: true },
  ],
  floorCentavos: null,
  paidSeqs: [],
  heldCentavos: {},
};
const FACE_ASK = (over: Partial<ChangeAskRow>): ChangeAskRow =>
  COUNTER({ note: 'Can you do this? Our budget is tight.', askedAt: `${FACE_TODAY}T02:00:00Z`, amountCentavos: C(40_000), goodUntil: '2026-11-24', ...over });

const FORMS = [
  { formId: 'f1', title: 'Wedding day details', questions: ['Where do you get ready?', 'Who are the VIPs we must not miss?', 'Any family to keep apart in photos?'] },
  { formId: 'f2', title: 'Shot list', questions: ['Must-have shots?', 'Anything you do not want?'] },
];

export default async function LaneCLab({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  const sp = await searchParams;
  const m = typeof sp.m === 'string' ? sp.m : 'quote';
  const empty = sp.e === '1';
  const step = Math.max(0, (Number(sp.step ?? 1) || 1) - 1);
  const ledger = planLedger({ manual: QUOTE.plan!.manual, autoBalance: QUOTE.plan!.autoBalance, agreedCentavos: QUOTE.totalCentavos, paidSeqs: new Set([0]) });

  const card = (() => {
    switch (m) {
      case 'quote':
        return (
          <QuoteStepCard
            threadId={THREAD}
            eventDate={EVENT_DAY}
            seed={
              empty
                ? { quote: null }
                : { quote: sp.requote === 'deal_locked' ? { ...QUOTE, requote: 'deal_locked' } : QUOTE, target: step >= 3 ? C(62_000) : undefined }
            }
          />
        );
      case 'make':
        return (
          <MakeQuoteCard
            threadId={THREAD}
            eventDate={EVENT_DAY}
            seed={
              empty
                ? { cards: [] }
                : {
                    cards: [
                      { id: 'c1', name: 'Garden centrepieces', fromCentavos: C(15_000) },
                      { id: 'c2', name: 'Bridal bouquet', fromCentavos: C(4_500) },
                      { id: 'c3', name: 'Ceremony arch', fromCentavos: C(12_000) },
                    ],
                    picked: ['c1'],
                  }
            }
          />
        );
      case 'payment':
        return <PaymentStepCard threadId={THREAD} eventId={EVENT} eventDate={EVENT_DAY} returnPath={BACK} seed={empty ? { ledger: null } : { ledger, step, pick: step > 0 ? '1' : undefined, amountPhp: step > 0 ? '30000' : undefined }} />;
      case 'logpay':
        return (
          <LogPaymentCard
            threadId={THREAD}
            seed={
              empty
                ? { target: { eventId: EVENT, vendorId: null } }
                : { target: { eventId: EVENT, vendorId: 'v1', toCoordinator: true, supplierName: 'Araw Events' }, step, draft: { amountPhp: step > 0 ? 10_000 : null, method: step > 1 ? 'GCash' : null, reference: step > 2 ? '4471 0098' : '', paidOn: step > 3 ? '2026-11-08' : null } }
            }
          />
        );
      case 'form':
        return <FormStepCard threadId={THREAD} eventId={EVENT} returnPath={BACK} seed={empty ? { forms: [] } : { forms: FORMS, step, pick: step > 0 ? 'f1' : undefined }} />;
      case 'answer':
        return (
          <FormAnswerCard
            threadId={THREAD}
            title="Wedding day details"
            returnPath={BACK}
            seed={{
              eventId: EVENT,
              vendorProfileId: 'shop',
              formId: 'f1',
              title: 'Wedding day details',
              locked: false,
              questions: FORMS[0]!.questions.map((p, i) => ({ id: `q${i}`, prompt: p, answer: empty ? null : i === 0 ? 'At the Manila Hotel, room 1204' : null })),
            }}
          />
        );
      case 'files':
        return <FilesStepCard side={empty ? 'couple' : 'vendor'} seed={{ src: 'phone', step }} />;
      case 'decision':
        return <DecisionStepCard threadId={THREAD} />;
      case 'ask':
        return (
          <div className="grid gap-1 py-2">
            <p className="text-[15px] font-semibold">Full-day coverage · v2</p>
            {/* Ruling 6076 — the lines ARE the ask's door (tap a line or the payment plan). */}
            <AskChangeDoor
              threadId={THREAD}
              supplierName="Lumina Studio"
              proposalId={QUOTE.proposalId}
              lines={QUOTE.lines.map((l) => ({ label: l.label, detail: l.detail, amount_centavos: l.amountCentavos }))}
              locks={empty ? { quote: true, plan: true } : {}}
              returnPath={BACK}
            />
          </div>
        );
      case 'askcard':
        return (
          <div className="grid gap-3">
            <ChangeAskCard threadId={THREAD} subject="quote" askedAt={new Date().toISOString()} viewer="vendor" returnPath={BACK} seed={{ askId: 'a1', subject: 'quote', note: 'Can we add a drone shot at sunset?', askedAt: new Date().toISOString(), status: empty ? 'declined' : 'open', proposalId: null }} />
            <ChangeAskCard threadId={THREAD} subject="plan" askedAt={new Date().toISOString()} viewer="couple" returnPath={BACK} seed={{ askId: 'a2', subject: 'plan', note: 'Could the second payment move to February?', askedAt: new Date().toISOString(), status: 'open', proposalId: null }} />
          </div>
        );
      case 'counter':
        return <NegotiateDraft threadId={THREAD} kind="counter" viewer="couple" supplierName="Lumina Studio" returnPath={BACK} seed={{ quote: empty ? { ...NEGO, locks: { quote: true, plan: false } } : NEGO, today: TODAY, amount: '55000' }} />;
      case 'plan':
        return <NegotiateDraft threadId={THREAD} kind="plan" viewer={empty ? 'vendor' : 'couple'} supplierName="Lumina Studio" returnPath={BACK} seed={{ quote: empty ? { ...NEGO, locks: { quote: false, plan: true } } : sp.paid === '1' ? NEGO : { ...NEGO, paidSeqs: [], heldCentavos: {}, floorCentavos: null }, today: TODAY }} />;
      case 'countercard':
        return (
          <div className="grid gap-3">
            <NegotiationCard threadId={THREAD} kind="counter" askedAt={`${TODAY}T02:00:00Z`} viewer="vendor" seed={{ ask: COUNTER({}), quote: NEGO, today: TODAY }} />
            <NegotiationCard threadId={THREAD} kind="counter" askedAt={`${TODAY}T02:00:00Z`} viewer="couple" seed={{ ask: COUNTER({ status: 'accepted' }), quote: NEGO, today: TODAY }} />
            <NegotiationCard threadId={THREAD} kind="counter" askedAt={`${TODAY}T02:00:00Z`} viewer="vendor" seed={{ ask: COUNTER({ goodUntil: '2026-11-10', askedAt: '2026-11-04T02:00:00Z' }), quote: NEGO, today: TODAY }} />
          </div>
        );
      case 'counterface':
        // ?v=host — the hosts' own counter, waiting · ?s=accepted|declined — settled · default: the supplier answers it.
        return (
          <div className="grid gap-3" data-lab-counter-face="">
            <NegotiationCard
              threadId={THREAD}
              kind="counter"
              askedAt={`${FACE_TODAY}T02:00:00Z`}
              viewer={sp.v === 'host' ? 'couple' : 'vendor'}
              seed={{
                ask: FACE_ASK(sp.s === 'accepted' || sp.s === 'declined' ? { status: sp.s } : {}),
                quote: FACE_QUOTE,
                today: FACE_TODAY,
                lowestCentavos: sp.v === 'host' ? undefined : C(42_500),
              }}
            />
          </div>
        );
      case 'plancard':
        return (
          <NegotiationCard
            threadId={THREAD}
            kind="plan"
            askedAt={`${TODAY}T02:00:00Z`}
            viewer="couple"
            seed={{
              ask: COUNTER({
                amountCentavos: null, subject: 'plan', raisedBy: 'supplier', note: 'Three payments, if that helps?',
                proposedPlan: [
                  { seq: 0, label: 'First payment', amount_centavos: C(30_000) },
                  { seq: 1, label: 'Second payment', amount_centavos: C(15_000) },
                  { seq: 2, label: 'Final balance', amount_centavos: C(15_000), is_auto_balance: true },
                ],
              }),
              quote: NEGO,
              today: TODAY,
            }}
          />
        );
      case 'recount':
        return <GuestRecountCard threadId={THREAD} from={150} to={170} viewer="vendor" supplierName="Lumina Studio" eventDate={EVENT_DAY} seed={empty ? { quote: { ...QUOTE, locks: { quote: true, plan: false } }, perPax: [] } : { quote: QUOTE, perPax: [{ key: 'l2', label: 'Guest portrait prints', rateCentavos: C(40), minPax: 100 }] }} />;
      case 'rose':
      case 'balance': {
        // 👥💸 PR-2: the same fixture quote with ONE per-head line carrying its own rate (₱40 × 150 prints), followed
        // to 170 guests by the pure mirror of `quote_follow_guest_count` — the lab shows the database's own words.
        const base = { lines: [{ label: 'Full-day coverage', amount_centavos: C(54_000), basis: 'flat' }, { label: 'Guest portrait prints', amount_centavos: C(6_000), basis: 'per_pax', rate_centavos: C(40) }], totalCentavos: QUOTE.totalCentavos, schedule: null, minPax: 100, billedPax: 150, booked: false };
        const r = followGuestCount(base, 170);
        if (!r.rose) return null;
        if (m === 'rose') {
          return (
            <div className="grid gap-4">
              {(['couple', 'vendor'] as const).map((v) => (
                <div key={v} className="grid gap-1">
                  <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink/50">{v === 'couple' ? 'The couple’s chat' : 'The supplier’s chat'}</p>
                  <StreamLineCard body={r.line} createdAt={new Date().toISOString()} at="Today 10:42" threadId={THREAD} viewer={v} supplierName={v === 'couple' ? 'Lumina Studio' : 'you'} eventDate={EVENT_DAY} returnPath={BACK} />
                </div>
              ))}
            </div>
          );
        }
        const after = planLedger({ manual: QUOTE.plan!.manual, autoBalance: QUOTE.plan!.autoBalance, agreedCentavos: r.totalCentavos, paidSeqs: new Set([0]) });
        return (
          <div className="grid gap-4">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink/50">Before · 150 pax</p>
            <PaymentStepCard threadId={THREAD} eventId={EVENT} eventDate={EVENT_DAY} returnPath={BACK} seed={{ ledger, step: 0 }} />
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink/50">After · {r.line}</p>
            <PaymentStepCard threadId={THREAD} eventId={EVENT} eventDate={EVENT_DAY} returnPath={BACK} seed={{ ledger: after, step: 0 }} />
          </div>
        );
      }
      case 'fell':
      case 'drop': {
        // 📉 The fall-back (migration 20271340566104): the same fixture quote, risen 150 → 170 guests, then 10 guests
        // leave — the UNLOCKED quote falls back to 160 by the pure mirror of `quote_follow_guest_count`.
        const base = { lines: [{ label: 'Full-day coverage', amount_centavos: C(54_000), basis: 'flat' }, { label: 'Guest portrait prints', amount_centavos: C(6_000), basis: 'per_pax', rate_centavos: C(40) }], totalCentavos: QUOTE.totalCentavos, schedule: null, minPax: 100, billedPax: 150, booked: false };
        const up = followGuestCount(base, 170);
        if (!up.rose) return null;
        const risen = { ...base, lines: up.lines, totalCentavos: up.totalCentavos, billedPax: up.billedPax, sentBilledPax: 150 };
        const r = followGuestCount(risen, 160, [0], C(30_000));
        if (!r.fell) return null;
        if (m === 'fell') {
          return (
            <div className="grid gap-4">
              {(['couple', 'vendor'] as const).map((v) => (
                <div key={v} className="grid gap-1">
                  <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink/50">{v === 'couple' ? 'The couple’s chat' : 'The supplier’s chat'}</p>
                  <StreamLineCard body={r.line} createdAt={new Date().toISOString()} at="Today 10:42" threadId={THREAD} viewer={v} supplierName={v === 'couple' ? 'Lumina Studio' : 'you'} eventDate={EVENT_DAY} returnPath={BACK} />
                </div>
              ))}
            </div>
          );
        }
        const before = planLedger({ manual: QUOTE.plan!.manual, autoBalance: QUOTE.plan!.autoBalance, agreedCentavos: up.totalCentavos, paidSeqs: new Set([0]) });
        const after = planLedger({ manual: QUOTE.plan!.manual, autoBalance: QUOTE.plan!.autoBalance, agreedCentavos: r.totalCentavos, paidSeqs: new Set([0]) });
        return (
          <div className="grid gap-4">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink/50">Now · 170 pax</p>
            <PaymentStepCard threadId={THREAD} eventId={EVENT} eventDate={EVENT_DAY} returnPath={BACK} seed={{ ledger: before, step: 0 }} />
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink/50">After · {r.line}</p>
            <PaymentStepCard threadId={THREAD} eventId={EVENT} eventDate={EVENT_DAY} returnPath={BACK} seed={{ ledger: after, step: 0 }} />
          </div>
        );
      }
      case 'dealend': {
        // 🏁 The deal's end (Unichat part H2): terms at Accept · receipt · crew for the day · handover · review.
        // Seeded — no request is made. &e=1 draws each card's honest "nothing found / nothing yet" face.
        const at = '2026-11-20T04:00:00Z';
        const receipt = empty
          ? null
          : { paymentId: 'p1', amountCentavos: C(15_300), whatFor: 'First payment' as const, method: 'GCash', reference: '7781 2204', paidOn: '2026-11-20', confirmedAt: at, paidCentavos: C(15_300), agreedCentavos: C(51_000), leftCentavos: C(35_700) };
        const crew = empty
          ? { members: [], firstArrival: null }
          : {
              firstArrival: '2026-12-18T12:00:00Z',
              members: [
                { name: 'Jun Reyes', roles: ['Lights tech', 'Rigger'], arriveAt: '2026-12-18T12:00:00Z' },
                { name: 'Paolo Cruz', roles: ['Sound engineer'], arriveAt: '2026-12-18T13:00:00Z' },
                { name: 'Ben Tan', roles: ['Rigger'], arriveAt: null },
              ],
            };
        if (sp.f === '1') {
          // &f=1 — the hosts' cards with NO seed: each read really goes out, and the lab's dummy database refuses it,
          // so every card draws its honest "Couldn't load" face (never an empty card, never ₱0).
          return (
            <div className="grid gap-1" data-dealend-lab="failed">
              <div className="rounded-[var(--sn-frame-radius)] bg-frame p-3 shadow-sn-hair">
                <p className="text-[15px] font-bold text-ink">{formatPhp(51_000)} · v2</p>
                <QuoteTermsLine proposalId={QUOTE.proposalId} supplierName="Lumina Studio" />
              </div>
              <ReceiptCard threadId={THREAD} createdAt={at} amountWords={formatPhp(15_300)} first viewer="couple" supplierName="Lumina Studio" />
              <CrewDayCard threadId={THREAD} viewer="couple" supplierName="Lumina Studio" />
              <HandoverCard threadId={THREAD} createdAt={at} kind="gallery_link" viewer="couple" supplierName="Lumina Studio" />
              <ReviewAskCard threadId={THREAD} viewer="couple" supplierName="Lumina Studio" />
            </div>
          );
        }
        const handover = (status: 'delivered' | 'acknowledged') =>
          empty
            ? { handover: null, eventId: EVENT }
            : { eventId: EVENT, handover: { handover_id: 'h1', event_vendor_id: 'v1', kind: 'gallery_link' as const, label: 'Lighting photos · 24', payload: 'https://example.com/album', status, created_at: at, couple_acknowledged_at: status === 'acknowledged' ? at : null } };
        return (
          <div className="grid gap-4">
            {(['couple', 'vendor'] as const).map((v) => {
              const name = v === 'couple' ? 'Lumina Studio' : 'you';
              return (
                <div key={v} className="grid gap-1">
                  <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink/50">{v === 'couple' ? 'The hosts’ chat' : 'The supplier’s chat'}</p>
                  {v === 'couple' ? (
                    <div className="rounded-[var(--sn-frame-radius)] bg-frame p-3 shadow-sn-hair">
                      <p className="text-[15px] font-bold text-ink">{formatPhp(51_000)} · v2</p>
                      <QuoteTermsLine proposalId={QUOTE.proposalId} supplierName="Lumina Studio" seed={{ terms: empty ? '' : 'First payment non-refundable · 50% back if cancelled 30+ days before', status: 'sent' }} />
                    </div>
                  ) : null}
                  <ReceiptCard threadId={THREAD} createdAt={at} amountWords={formatPhp(15_300)} first viewer={v} supplierName={name} seed={{ receipt }} />
                  <CrewDayCard threadId={THREAD} viewer={v} supplierName={name} seed={crew} />
                  <HandoverCard threadId={THREAD} createdAt={at} kind="gallery_link" viewer={v} supplierName={name} seed={handover('delivered')} />
                  <HandoverCard threadId={THREAD} createdAt={at} kind="gallery_link" viewer={v} supplierName={name} seed={handover('acknowledged')} />
                  <ReviewAskCard threadId={THREAD} viewer={v} supplierName={name} seed={{ review: null, writeHref: v === 'couple' ? BACK : null }} />
                  <ReviewAskCard threadId={THREAD} viewer={v} supplierName={name} seed={{ review: { rating: 4, body: empty ? null : 'On time, and the room looked lovely.' }, writeHref: null }} />
                </div>
              );
            })}
          </div>
        );
      }
      case 'book':
        return (
          <div className="grid gap-3">
            {(empty ? (['expired'] as const) : (['asked', 'booked', 'not_available'] as const)).map((s) => (
              <BookRequestCard key={s} state={s} reason={s === 'not_available' ? 'Booked that day' : null} supplierName="Lumina Studio" at="Today 10:42" />
            ))}
          </div>
        );
      default:
        return null;
    }
  })();

  return (
    <main className="min-h-dvh bg-cream px-4 py-6" data-lab-chat-cards-c={m}>
      <div className="mx-auto max-w-md">{card}</div>
    </main>
  );
}
