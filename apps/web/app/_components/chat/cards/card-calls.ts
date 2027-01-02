/**
 * 🪜 THE LANE-C CHAT CARDS — their reads and their few writes (Supplier Build 3 · lane C).
 *
 * CALLED FROM THE BROWSER with the reader's own session — NOT server actions. Every exported "use server" function is
 * a capped Vercel route (`scripts/lint-server-action-budget.mjs`), and nothing here needs the server: the same pattern
 * as lane B's `../blocker-show.ts` → `chat_blocker_shown()`. Each read is the caller's own RLS; each new write is a
 * SECURITY DEFINER function that checks the caller and the chat membership itself.
 *
 * RULE 0: every Send goes to a SHIPPED writer wherever one exists —
 *   Change quote / guest-count Apply → `sendCustomProposalFromChat` (a new version; supersede + card + accept again)
 *   Payment (ask now)                → `vendorAskForPayment` with `inline=1` (the SAME action the client page posts)
 *   Log a payment                    → `logPayment` (budget actions), after the coordinator Agree below
 *   Form (send)                      → `formsAction` op=send · answering → `saveSupplierAnswers`
 *   Decision                         → lane B's `openDecision` → `chat_decision_open()`
 * New here, because nothing shipped does it: Ask for a change (`ask_for_a_change` / `answer_change_ask`, migration
 * 20271332041210) and the Keep price line (a plain chat line, the sender's own RLS insert).
 *
 * A refused read returns `{ ok: false }` and the card says "Couldn't load" — never an empty list dressed as "none yet".
 */
import { MAIN_LINE_FACTS, mainLineOf } from '@/lib/package-part';
import { REGISTERED_AFTER_LINE } from '@/lib/registered-after';
import { mayAnswerQuotes, mayChangeThisClient, mayProposePrice } from '@/lib/quote-answer-right';
import { createClient } from '@/lib/supabase/client';
import type { AskSender } from '@/lib/ask-sender';
import { askKindOf, quoteLinesOf } from '@/lib/chat-deal';
import { logPayment } from '@/app/dashboard/[eventId]/budget/actions';
import { loadCatalogueExtrasForQuote } from '@/app/vendor-dashboard/messages/[threadId]/proposal-actions';
import { isRepeatWords, repeatFlagWords } from '@/lib/sent-once-words';
import { vendorAskForPayment, type PaymentAskOutcome } from '@/app/vendor-dashboard/clients/[eventId]/actions';
import { seedScheduleFromStored } from '@/lib/quote-revision-seed';
import { formLockOf, quoteLocksOf, type ItemLocks } from '@/lib/quote-locks';
import { readQuotePlanMoney } from '@/lib/plan-payments';
import {
  askRefusalWords,
  negotiateRefusalWords,
  logPaymentRefusal,
  needsCoordinatorAgree,
  type AskSubject,
  type CardLine,
  type PerPaxLine,
  type StoredPlanRow,
} from '@/lib/chat-cards';
import type { AutoBalanceMeta, InstallmentDraft } from '@/lib/proposal-payment-schedule';
import { openDecision } from '@/lib/chat-decisions';
import { formsAction } from '@/app/vendor-dashboard/forms/actions';
import type { MakeQuoteCardOption } from '@/lib/make-a-quote';
import { soldByThe } from '@/lib/mall-card';
import { cardCrewAndTravel } from '@/lib/package-line-pricing';
import type { PriceBracket } from '@/lib/price-brackets';
import { noNewQuoteOf, type NoNewQuote } from '@/lib/no-new-quote-words';
import { isAvailabilityStyle, type AvailabilityStyle } from '@/lib/availability-styles';
import type { ProposalLineItem } from '@/lib/vendor-proposals';
import { PLUS_GATE_UNKNOWN, PLUS_NEEDS_VERIFIED } from '@/lib/shop-plus-gate';

type Fail = { ok: false };

/** A refused or failed read, RECORDED (never a bare return): the card then says "Couldn't load", the log says why. */
function warned(where: string, reason: { code?: string; message?: string } | null | undefined): null {
  console.warn(`[chat-cards] ${where}:`, reason?.code || reason?.message || 'no row');
  return null;
}
function refused(where: string, reason: { code?: string; message?: string } | null | undefined): Fail {
  warned(where, reason);
  return { ok: false };
}

// ── Change quote · the live quote, its floor, its locks, the catalogue ───────

export type QuoteForCard = {
  proposalId: string;
  publicId: string;
  title: string;
  status: string;
  totalCentavos: number;
  lines: CardLine[];
  /** The stored `line_items`, as stored — the receipt opens from these so a line keeps its card, basis and offer. */
  items: ProposalLineItem[];
  validUntil: string | null;
  paymentMethodIds: string[];
  gift: boolean | null;
  serviceCardIds: string[] | null;
  plan: { manual: InstallmentDraft[]; autoBalance: AutoBalanceMeta } | null;
  /** The stored crew-meal credit, carried so the server's base stays total + credit. */
  creditCentavos: number;
  /** The paid quotation's total once a payment is confirmed; null = no floor yet. */
  floorCentavos: number | null;
  /** The plan rows confirmed money covers — frozen on every face — and what each row holds. */
  paidSeqs: number[];
  heldCentavos: Record<number, number>;
  locks: ItemLocks;
  extras: { id: string; label: string; qty: number; pricePhp: number; free: boolean }[];
  pax: number | null;
  /**
   * The shipped S5 gate (`vendor_may_requote`): a confirmed booking or an open lock request refuses a new version.
   * ⚠ Owner 8 Nov rules a paid booking CAN be re-quoted (the paid one is the floor) — that conflicts with S5 and is
   * reported, not overridden here: the card says what the server will say before the supplier builds anything.
   */
  requote: 'ok' | 'deal_locked' | 'lock_requested';
  /** The thread's event — where a locked quote's change order lives (`supplierChangeOrderHref`, CHAT-19). */
  eventId: string;
};

const QUOTE_COLS =
  'proposal_id, public_id, title, total_centavos, status, sent_at, valid_until, line_items, payment_method_ids, payment_schedule, includes_setnayan_gift, service_card_ids, changes_locked, plan_locked';

async function liveQuote(supabase: ReturnType<typeof createClient>, eventId: string, shop: string) {
  return supabase
    .from('vendor_proposals')
    .select(QUOTE_COLS)
    .eq('event_id', eventId)
    .eq('vendor_profile_id', shop)
    .in('status', ['sent', 'viewed', 'accepted'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
}

/**
 * 🔒 Are this thread's amounts withheld from the reader? `chat_money_hidden` — the one answer every masked amount in the
 * chat asks (a coordinator without Budget & payments). The floor comes back empty for them, so this is asked BESIDE it:
 * "withheld" is never read as "no floor".
 */
const readMoneyHidden = (supabase: ReturnType<typeof createClient>, eventId: string, shop: string) =>
  supabase.rpc('chat_money_hidden', { p_event_id: eventId, p_vendor_profile_id: shop });

/** The supplier's live quote in this chat, shaped for the step-by-step Change quote card. */
export type QuoteRead =
  | { ok: true; quote: QuoteForCard; refused?: undefined }
  /** No live quote. `refused` = the booking takes no new one either (a package keeps its own price and has no quote). */
  | { ok: true; quote: null; refused: { why: NoNewQuote; eventId: string } | null }
  | Fail;

export async function loadQuoteForCard(threadId: string): Promise<QuoteRead> {
  const supabase = createClient();
  // The thread names the shop; RLS shows it only to someone in this chat.
  const { data: thread, error: tErr } = await supabase
    .from('chat_threads')
    .select('thread_id, event_id, vendor_profile_id, pax_current')
    .eq('thread_id', threadId)
    .maybeSingle();
  if (tErr || !thread) return refused('quote · thread', tErr);
  const t = thread as { event_id: string; vendor_profile_id: string; pax_current: number | null };
  const [{ data: q, error: qErr }, floorRes, extras, gate, hidden] = await Promise.all([
    liveQuote(supabase, t.event_id, t.vendor_profile_id),
    supabase.rpc('paid_quote_floor_centavos', { p_event_id: t.event_id, p_vendor_profile_id: t.vendor_profile_id }),
    loadCatalogueExtrasForQuote().catch(() => []),
    supabase.rpc('vendor_may_requote', { p_event_id: t.event_id, p_vendor_profile_id: t.vendor_profile_id }),
    readMoneyHidden(supabase, t.event_id, t.vendor_profile_id),
  ]);
  // A refused floor read must not pass as "no floor": the card would let a lower price through to the server.
  if (qErr || floorRes.error || gate.error) return refused('quote · read', qErr ?? floorRes.error ?? gate.error);
  // Only the shop changes a quote and its own amounts are never withheld: anything but a plain "no" here is not a quote to price.
  if (hidden.error || hidden.data !== false) return refused('quote · amounts', hidden.error);
  // No live quote in this chat: an honest empty, never a refusal.
  const why = noNewQuoteOf(gate.data);
  if (!q) return { ok: true, quote: null, refused: why ? { why, eventId: t.event_id } : null };
  const row = q as Record<string, unknown>;
  const paid = await readQuotePlanMoney(supabase, t.event_id, t.vendor_profile_id, row.payment_schedule);
  if (!paid) return { ok: false };
  const seed = seedScheduleFromStored(row.payment_schedule);
  const pax = typeof t.pax_current === 'number' && t.pax_current > 0 ? t.pax_current : null;
  return {
    ok: true,
    quote: {
    proposalId: String(row.proposal_id),
    publicId: String(row.public_id),
    title: String(row.title ?? 'Quote'),
    status: String(row.status),
    totalCentavos: Math.round(Number(row.total_centavos) || 0),
    lines: quoteLinesOf(row.line_items),
    items: Array.isArray(row.line_items) ? (row.line_items as ProposalLineItem[]) : [],
    validUntil: (row.valid_until as string | null) ?? null,
    paymentMethodIds: Array.isArray(row.payment_method_ids) ? (row.payment_method_ids as string[]) : [],
    gift: typeof row.includes_setnayan_gift === 'boolean' ? row.includes_setnayan_gift : null,
    serviceCardIds: Array.isArray(row.service_card_ids) ? (row.service_card_ids as string[]) : null,
    plan: seed ? { manual: seed.manual, autoBalance: seed.autoBalance ?? { label: 'Final balance', due: 'before_event', offsetDays: 14 } } : null,
    creditCentavos: Math.max(0, Math.round(Number((row.payment_schedule as { credit_centavos?: unknown } | null)?.credit_centavos) || 0)),
    floorCentavos: floorRes.data == null ? null : Math.round(Number(floorRes.data)),
    ...paid,
    locks: quoteLocksOf(row as { changes_locked?: boolean; plan_locked?: boolean }),
    extras: (extras ?? []).map((x) => {
      const perPax = x.line.basis === 'per_pax';
      return {
        id: x.id,
        label: x.label,
        qty: perPax ? Math.max(pax ?? 0, x.line.minPax || 0) || 1 : 1,
        pricePhp: perPax ? x.line.ratePhp : x.line.free ? 0 : x.line.basis === 'per_hour' ? x.line.basePhp : x.line.flatPhp,
        // A free catalogue extra stays FREE on the quote — never a ₱0 line that reads "Amount not set".
        free: !perPax && Boolean(x.line.free),
      };
    }),
    pax,
    requote: why ?? 'ok',
    eventId: t.event_id,
    },
  };
}

// ── 🧾 Make a quote (cut 7, 2026-11-14) · the shop's own active cards, for the short card ──────────────────────────

/** The shop's active service cards, by its own session (RLS: a shop reads its own cards). For the chat's Make a quote. */
export async function loadCardsForMakeQuote(threadId: string): Promise<{ ok: true; cards: MakeQuoteCardOption[] } | Fail> {
  const supabase = createClient();
  const { data: thread, error: tErr } = await supabase.from('chat_threads').select('vendor_profile_id').eq('thread_id', threadId).maybeSingle();
  if (tErr || !thread) return refused('make quote · thread', tErr);
  const { data, error } = await supabase
    .from('vendor_services')
    .select('vendor_service_id, title, category, starting_price_php, pricing_basis, per_pax_price_php, min_pax, crew_size, crew_meal_required, crew_meal_included, transport_included, transport_flat_fee_php, brackets:vendor_service_price_brackets(min_pax, max_pax, price_php)')
    .eq('vendor_profile_id', (thread as { vendor_profile_id: string }).vendor_profile_id)
    .eq('is_active', true)
    .order('created_at', { ascending: true });
  if (error) return refused('make quote · cards', error);
  return {
    ok: true,
    cards: ((data ?? []) as ({ vendor_service_id: string; title: string | null; category: string | null; starting_price_php: number | null; pricing_basis: string | null; per_pax_price_php: number | null; min_pax: number | null; brackets: PriceBracket[] | null } & Parameters<typeof cardCrewAndTravel>[0])[]).map((r) => ({
      id: r.vendor_service_id,
      name: r.title?.trim() || 'Service card',
      // Only a card sold at one price has prices by guest count (the full quotation's rule).
      brackets: r.pricing_basis === 'per_pax' || r.pricing_basis === 'per_hour' ? [] : (r.brackets ?? []),
      // Sold by the head: the rate, never one head's price as the whole offer. No rate set → its starting price, as before.
      ...(r.pricing_basis === 'per_pax' && Number(r.per_pax_price_php) > 0
        ? { each: { pricePhp: Number(r.per_pax_price_php), min: Math.max(0, Number(r.min_pax) || 0), of: soldByThe(r.category) } }
        : {}),
      ways: cardCrewAndTravel(r),
      fromCentavos: r.starting_price_php == null ? null : Math.round(Number(r.starting_price_php) * 100),
    })),
  };
}

// ── 🗓 How each line books · the card's own availability style (Unichat part C, 20 Nov 2026) ─────────────────────

/**
 * The availability style of each of the shop's service cards, by card id — the tag a quote line wears (its `card_id`).
 * Read with the reader's own session (a shop reads its own cards; anyone signed in reads a public shop's). A card with
 * no style is NOT in the map: "Not set" is never dressed as one of the seven (`lib/availability-styles.ts`).
 * A refused read is `{ ok: false }` — the lines then wear no tag at all.
 */
export async function loadCardAvailability(threadId: string): Promise<{ ok: true; byCard: Record<string, AvailabilityStyle> } | Fail> {
  const supabase = createClient();
  const { data: thread, error: tErr } = await supabase.from('chat_threads').select('vendor_profile_id').eq('thread_id', threadId).maybeSingle();
  if (tErr || !thread) return refused('availability · thread', tErr);
  const { data, error } = await supabase
    .from('vendor_services')
    .select('vendor_service_id, availability_style')
    .eq('vendor_profile_id', (thread as { vendor_profile_id: string }).vendor_profile_id);
  if (error) return refused('availability · cards', error);
  const byCard: Record<string, AvailabilityStyle> = {};
  for (const r of (data ?? []) as { vendor_service_id: string; availability_style: string | null }[]) {
    if (isAvailabilityStyle(r.availability_style)) byCard[r.vendor_service_id] = r.availability_style;
  }
  return { ok: true, byCard };
}

// ── Guest-count recount · only the quote's per-guest lines ───────────────────

export type RecountRead = { ok: true; quote: QuoteForCard | null; perPax: PerPaxLine[] };

/** The live quote and the per-guest service cards it was built from (`pricing_basis = 'per_pax'`), matched by name. */
export async function loadRecount(threadId: string): Promise<RecountRead | Fail> {
  const read = await loadQuoteForCard(threadId);
  if (!read.ok) return { ok: false };
  const quote = read.quote;
  if (!quote || !quote.serviceCardIds || quote.serviceCardIds.length === 0) return { ok: true, quote, perPax: [] };
  const supabase = createClient();
  const { data, error } = await supabase
    .from('vendor_services')
    .select('vendor_service_id, title, pricing_basis, per_pax_price_php, min_pax')
    .in('vendor_service_id', quote.serviceCardIds);
  if (error) return refused('recount · services', error);
  const cards = (data ?? []) as { vendor_service_id: string; title: string | null; pricing_basis: string | null; per_pax_price_php: number | null; min_pax: number | null }[];
  const perPax: PerPaxLine[] = [];
  for (const c of cards) {
    if (c.pricing_basis !== 'per_pax' || !c.per_pax_price_php || !c.title) continue;
    const line = quote.lines.find((l) => l.label.trim().toLowerCase() === c.title!.trim().toLowerCase());
    if (!line) continue;
    perPax.push({ key: line.key, label: line.label, rateCentavos: Math.round(c.per_pax_price_php * 100), minPax: Math.max(0, c.min_pax ?? 0) });
  }
  return { ok: true, quote, perPax };
}

// ── Ask for a change ─────────────────────────────────────────────────────────

export type AskResult = { ok: true } | { ok: false; message: string };

/** A host or coordinator asks; the database refuses a locked item and the shop's own team. */
export async function askForAChangeFromChat(formData: FormData): Promise<AskResult> {
  const threadId = String(formData.get('thread_id') ?? '');
  const subject = String(formData.get('subject') ?? '') as AskSubject;
  const note = String(formData.get('note') ?? '').trim();
  const proposalId = String(formData.get('proposal_id') ?? '') || null;
  const formId = String(formData.get('form_id') ?? '') || null;
  if (!threadId || !['quote', 'plan', 'form'].includes(subject) || !note) return { ok: false, message: askRefusalWords('BAD_ASK') };
  const supabase = createClient();
  const { error } = await supabase.rpc('ask_for_a_change', {
    p_thread_id: threadId,
    p_subject: subject,
    p_note: note.slice(0, 1000),
    p_proposal_id: proposalId,
    p_form_id: formId,
  });
  if (error) return { ok: false, message: askRefusalWords(error.message) };
  return { ok: true };
}

export type ChangeAskRow = {
  askId: string;
  subject: AskSubject;
  note: string;
  askedAt: string;
  status: 'open' | 'revised' | 'declined' | 'accepted' | 'countered' | 'closed';
  proposalId: string | null;
  /** 🤝 A counter's price (the whole quote, or `scopeLabel`'s line); null = not a counter. */
  amountCentavos?: number | null;
  scopeLabel?: string | null;
  /** A plan proposal's rows; null = not a plan proposal. */
  proposedPlan?: StoredPlanRow[] | null;
  goodUntil?: string | null;
  raisedBy?: 'host' | 'supplier';
  /** The version an accept wrote. */
  answerProposalId?: string | null;
  /** What the ask is — read even when its money is hidden from this reader. */
  kind?: 'words' | 'counter' | 'plan';
  /** A coordinator without Budget & payments: the amount and plan rows are withheld ("₱ — hosts only"). */
  moneyHidden?: boolean;
  /** Who on the hosts' side sent it (`lib/ask-sender.ts`) — said to that side only. */
  sender?: AskSender;
};

type AskDbRow = {
  ask_id: string;
  subject: AskSubject;
  note: string;
  asked_at: string;
  status: ChangeAskRow['status'];
  proposal_id: string | null;
  amount_centavos: number | string | null;
  scope_label: string | null;
  proposed_plan: { installments?: StoredPlanRow[] } | null;
  good_until: string | null;
  raised_by: 'host' | 'supplier' | null;
  answer_proposal_id: string | null;
  kind?: 'words' | 'counter' | 'plan' | null;
  money_hidden?: boolean | null;
  sender_is_you?: boolean | null;
  sender_name?: string | null;
  sender_seat?: AskSender['seat'];
};

function askOf(r: AskDbRow): ChangeAskRow {
  return {
    askId: r.ask_id,
    subject: r.subject,
    note: r.note,
    askedAt: r.asked_at,
    status: r.status,
    proposalId: r.proposal_id,
    amountCentavos: r.amount_centavos == null ? null : Math.round(Number(r.amount_centavos)),
    scopeLabel: r.scope_label,
    proposedPlan: Array.isArray(r.proposed_plan?.installments) ? r.proposed_plan!.installments! : null,
    goodUntil: r.good_until,
    raisedBy: r.raised_by ?? 'host',
    answerProposalId: r.answer_proposal_id,
    kind: askKindOf(r),
    moneyHidden: r.money_hidden === true,
    sender: { isYou: r.sender_is_you ?? undefined, name: r.sender_name, seat: r.sender_seat },
  };
}

/** This chat's asks, newest first — the card finds its own by the moment it was asked. */
export async function loadChangeAsks(threadId: string): Promise<{ ok: true; asks: ChangeAskRow[] } | Fail> {
  const supabase = createClient();
  // 💰 Through the masking reader: the counter's price and a plan's rows are closed per column to browser roles, and a
  // coordinator without Budget & payments reads them as null with money_hidden (migration 20271340018194).
  const { data, error } = await supabase.rpc('change_asks_read', { p_thread_id: threadId });
  if (error) return refused('change asks', error);
  return { ok: true, asks: ((data ?? []) as AskDbRow[]).map(askOf) };
}

/** The shop's side of this chat: may this person answer for this client? Not read = drawn as before; the press is still asked. */
export async function loadMayChangeClient(threadId: string): Promise<boolean> {
  const supabase = createClient();
  const { data } = await supabase.from('chat_threads').select('event_id, vendor_profile_id').eq('thread_id', threadId).maybeSingle();
  const t = data as { event_id: string | null; vendor_profile_id: string } | null;
  return t?.event_id ? mayChangeThisClient(supabase, t.event_id, t.vendor_profile_id) : true;
}

/**
 * The other side answers: Revise (a new version follows from the Quote card) · Decline · Accept (a counter or a plan —
 * the database writes exactly ONE new version, accepted, in the same call: `change_ask_write_version`).
 */
export async function answerChangeAskFromChat(formData: FormData): Promise<AskResult> {
  const askId = String(formData.get('ask_id') ?? '');
  const answer = String(formData.get('answer') ?? '');
  if (!askId || !['revised', 'declined', 'accepted'].includes(answer)) return { ok: false, message: "Couldn't send that. Try again." };
  const supabase = createClient();
  const { error } = await supabase.rpc('answer_change_ask', {
    p_ask_id: askId,
    p_answer: answer,
    p_note: String(formData.get('note') ?? '').slice(0, 500) || null,
  });
  if (error) return { ok: false, message: negotiateRefusalWords(error.message) };
  return { ok: true };
}

// ── 🤝 Negotiate · the live quote both sides read, a counter, a plan (Piece 1 · PR-3) ────────────────────────────

/** The live quote as BOTH sides read it for a counter or a plan (the hosts cannot call the supplier's requote gate). */
export type NegotiationQuote = {
  proposalId: string;
  title: string;
  status: string;
  totalCentavos: number;
  lines: CardLine[];
  planRows: StoredPlanRow[];
  creditCentavos: number;
  floorCentavos: number | null;
  paidSeqs: number[];
  heldCentavos: Record<number, number>;
  locks: ItemLocks;
};

/** `moneyHidden` = the amounts are the hosts' to see: no quote comes back, and "none yet" would be untrue. */
/** `mayAnswer` · `mayPropose` = the hosts' side: accept or decline · send a counter or a plan (`lib/quote-answer-right.ts`). The shop's side reads neither. */
export type NegotiationRead = { ok: true; quote: NegotiationQuote | null; moneyHidden: boolean; mayAnswer: boolean; mayPropose: boolean };

export async function loadNegotiation(threadId: string): Promise<NegotiationRead | Fail> {
  const supabase = createClient();
  const { data: thread, error: tErr } = await supabase.from('chat_threads').select('event_id, vendor_profile_id').eq('thread_id', threadId).maybeSingle();
  if (tErr || !thread) return refused('negotiate · thread', tErr);
  const t = thread as { event_id: string; vendor_profile_id: string };
  const [{ data: q, error: qErr }, floorRes, mayAnswer, mayPropose, hidden] = await Promise.all([
    liveQuote(supabase, t.event_id, t.vendor_profile_id),
    supabase.rpc('paid_quote_floor_centavos', { p_event_id: t.event_id, p_vendor_profile_id: t.vendor_profile_id }),
    mayAnswerQuotes(supabase, t.event_id),
    mayProposePrice(supabase, t.event_id, t.vendor_profile_id),
    readMoneyHidden(supabase, t.event_id, t.vendor_profile_id),
  ]);
  // A refused floor read must not pass as "no floor" — the card would offer a counter the server refuses.
  if (qErr || floorRes.error || hidden.error) return refused('negotiate · quote', qErr ?? floorRes.error ?? hidden.error);
  if (hidden.data === true) return { ok: true, quote: null, moneyHidden: true, mayAnswer, mayPropose };
  if (!q) return { ok: true, quote: null, moneyHidden: false, mayAnswer, mayPropose };
  const row = q as Record<string, unknown>;
  const paid = await readQuotePlanMoney(supabase, t.event_id, t.vendor_profile_id, row.payment_schedule);
  if (!paid) return { ok: false };
  const sched = (row.payment_schedule ?? {}) as { installments?: StoredPlanRow[]; credit_centavos?: unknown };
  return {
    ok: true,
    moneyHidden: false,
    mayAnswer,
    mayPropose,
    quote: {
      proposalId: String(row.proposal_id),
      title: String(row.title ?? 'Quote'),
      status: String(row.status),
      totalCentavos: Math.round(Number(row.total_centavos) || 0),
      lines: quoteLinesOf(row.line_items),
      planRows: Array.isArray(sched.installments) ? sched.installments.map((r) => ({ ...r, seq: Number(r.seq), amount_centavos: Math.round(Number(r.amount_centavos) || 0) })) : [],
      creditCentavos: Math.max(0, Math.round(Number(sched.credit_centavos) || 0)),
      floorCentavos: floorRes.data == null ? null : Math.round(Number(floorRes.data)),
      ...paid,
      locks: quoteLocksOf(row as { changes_locked?: boolean; plan_locked?: boolean }),
    },
  };
}

/** Counter with a price — the whole quote, or one line; a Good until; optionally countering an open one. */
export async function counterFromChat(input: {
  threadId: string;
  proposalId: string;
  amountCentavos: number;
  scopeLabel: string | null;
  goodUntil: string | null;
  note: string;
  counters?: string | null;
}): Promise<AskResult> {
  if (!input.threadId || !input.proposalId || !(input.amountCentavos > 0)) return { ok: false, message: 'Type a price above ₱0.' };
  const { error } = await createClient().rpc('ask_for_a_change', {
    p_thread_id: input.threadId,
    p_subject: 'quote',
    p_note: input.note.slice(0, 1000),
    p_proposal_id: input.proposalId,
    p_amount_centavos: Math.round(input.amountCentavos),
    p_scope_label: input.scopeLabel,
    p_good_until: input.goodUntil,
    p_counters: input.counters ?? null,
  });
  if (error) return { ok: false, message: negotiateRefusalWords(error.message) };
  return { ok: true };
}

/** Propose a payment plan — either side; the rows were resolved by `planProposalOptions` and are re-checked by the server. */
export async function proposePlanFromChat(input: {
  threadId: string;
  proposalId: string;
  rows: readonly StoredPlanRow[];
  goodUntil: string | null;
  note: string;
}): Promise<AskResult> {
  if (!input.threadId || !input.proposalId || input.rows.length === 0) return { ok: false, message: 'Pick a plan first.' };
  const { error } = await createClient().rpc('ask_for_a_change', {
    p_thread_id: input.threadId,
    p_subject: 'plan',
    p_note: input.note.slice(0, 1000),
    p_proposal_id: input.proposalId,
    p_proposed_plan: { installments: input.rows },
    p_good_until: input.goodUntil,
  });
  if (error) return { ok: false, message: negotiateRefusalWords(error.message) };
  return { ok: true };
}

// ── Log a payment · the coordinator's Agree is REQUIRED ──────────────────────

/** The booking a host logs against, and whether it is a coordinator/planner (Agree required). */
export async function loadLogPaymentTarget(threadId: string): Promise<
  { ok: true; eventId: string; vendorId: string; toCoordinator: boolean; supplierName: string } | { ok: true; eventId: string; vendorId: null } | Fail
> {
  const supabase = createClient();
  const { data: thread, error: tErr } = await supabase
    .from('chat_threads')
    .select('event_id, vendor_profile_id')
    .eq('thread_id', threadId)
    .maybeSingle();
  if (tErr || !thread) return refused('log payment · thread', tErr);
  const t = thread as { event_id: string; vendor_profile_id: string };
  const { data, error } = await supabase
    .from('event_vendors')
    .select(`vendor_id, category, vendor_name, ${MAIN_LINE_FACTS}`)
    .eq('event_id', t.event_id)
    .eq('marketplace_vendor_id', t.vendor_profile_id)
    .order('package_role', { ascending: true, nullsFirst: true })
    .limit(50);
  const row = mainLineOf(data);
  // Not on the event's supplier list yet: an honest "nothing to log against", not a refusal.
  if (!error && !row) return { ok: true, eventId: t.event_id, vendorId: null };
  if (error || !row) return refused('log payment · booking', error);
  const r = row as { vendor_id: string; category: string | null; vendor_name: string | null };
  return { ok: true, eventId: t.event_id, vendorId: r.vendor_id, toCoordinator: needsCoordinatorAgree(r.category), supplierName: r.vendor_name ?? 'your supplier' };
}

/**
 * The host's Log a payment from the chat. The ONLY rule added to the shipped `logPayment`: a payment proof to a
 * coordinator/planner is refused without the Agree (owner, 8 Nov: "No, Agree is required"). The category is read
 * from the booking, never trusted from the form.
 * ⚠ The Agree is held HERE, in the browser: the shipped `logPayment` (the Budget page and the workspace post it too)
 * has never asked for one, so a hand-built POST straight to it skips the Agree, exactly as those pages always have.
 */
export async function logPaymentFromChat(formData: FormData): Promise<AskResult> {
  const eventId = String(formData.get('event_id') ?? '');
  const vendorId = String(formData.get('vendor_id') ?? '');
  if (!eventId || !vendorId) return { ok: false, message: "Couldn't send that. Try again." };
  const supabase = createClient();
  const { data: booking, error } = await supabase
    .from('event_vendors')
    .select('category')
    .eq('vendor_id', vendorId)
    .eq('event_id', eventId)
    .maybeSingle();
  if (error || !booking) return { ok: false, message: "Couldn't send that. Try again." };
  const refusal = logPaymentRefusal({
    toCoordinator: needsCoordinatorAgree((booking as { category: string | null }).category),
    agree: formData.get('agree') === '1',
  });
  if (refusal) return { ok: false, message: refusal };
  try {
    // A limited helper's refusal or a lapsed sign-in is the action's own redirect; the router follows it.
    await logPayment(formData);
  } catch (e) {
    const said = (e as Error).message;
    console.error('[chat-cards] logPayment refused:', said);
    return { ok: false, message: isRepeatWords(said) ? said : "Couldn't log that payment. Check the amount and try again." };
  }
  return { ok: true };
}

// ── Plain lines: Keep price · a Decision opened or closed ───────────────────

async function postOwnLine(threadId: string, body: string): Promise<AskResult> {
  const supabase = createClient();
  const { data: thread, error: tErr } = await supabase
    .from('chat_threads')
    .select('thread_id, event_id, vendor_profile_id')
    .eq('thread_id', threadId)
    .maybeSingle();
  if (tErr || !thread) return { ok: false, message: "Couldn't send that. Try again." };
  const t = thread as { thread_id: string; event_id: string; vendor_profile_id: string };
  // sender_user_id / sender_role are the database's to derive (migration 20271132839561).
  const { error } = await supabase.from('chat_messages').insert({ thread_id: t.thread_id, event_id: t.event_id, vendor_profile_id: t.vendor_profile_id, body: body.slice(0, 2000) });
  if (error) return { ok: false, message: "Couldn't send that. Try again." };
  return { ok: true };
}

export async function keepPriceFromChat(formData: FormData): Promise<AskResult> {
  const threadId = String(formData.get('thread_id') ?? '');
  const total = String(formData.get('total_words') ?? '').slice(0, 40);
  const guests = Math.round(Number(formData.get('guests')) || 0);
  if (!threadId || !total || guests <= 0) return { ok: false, message: "Couldn't send that. Try again." };
  return postOwnLine(threadId, `Kept the price at ${total} for ${guests.toLocaleString('en-PH')} guests`);
}

/**
 * Open a decision topic — through lane B's ONE door (`openDecision` → `chat_decision_open()`, which writes the topic and
 * posts its "Decision opened · …" line). Closing is the pin's own `DecisionPanel`, never this card.
 */
export async function openDecisionFromChat(formData: FormData): Promise<AskResult> {
  const threadId = String(formData.get('thread_id') ?? '');
  const topic = String(formData.get('topic') ?? '');
  if (!threadId) return { ok: false, message: 'Name the topic first.' };
  const r = await openDecision(createClient(), threadId, topic);
  if (r.ok) return { ok: true };
  return { ok: false, message: r.reason === 'empty' ? 'Name the topic first.' : r.reason === 'not_allowed' ? 'You are not in this chat.' : r.reason === 'unverified' ? PLUS_NEEDS_VERIFIED : "Couldn't open it. Try again." };
}

// ── Form · the shop's library ────────────────────────────────────────────────

/**
 * The shop's forms for the Send-a-form card: each live form and its asked questions (`readShopForms`' read) — ONLY the
 * forms this client may be sent (owner 18 Nov 2026: the forms on the cards they asked about + the chat forms), asked of
 * `formsAction` op `client` in the same wave. A refused narrowing is a refused read, never the whole library.
 */
export async function loadShopFormsForCard(
  threadId: string,
): Promise<{ ok: true; forms: { formId: string; title: string; questions: string[] }[] } | Fail> {
  const supabase = createClient();
  const { data: thread, error: tErr } = await supabase.from('chat_threads').select('vendor_profile_id, event_id').eq('thread_id', threadId).maybeSingle();
  if (tErr || !thread) return refused('forms · thread', tErr);
  const shop = (thread as { vendor_profile_id: string }).vendor_profile_id;
  const eventId = (thread as { event_id: string | null }).event_id;
  const clientFd = new FormData();
  clientFd.set('op', 'client');
  clientFd.set('event_id', eventId ?? '');
  const [formsRes, itemsRes, clientRes] = await Promise.all([
    supabase.from('vendor_forms').select('form_id, title').eq('vendor_profile_id', shop).is('retired_at', null).order('updated_at', { ascending: false }),
    supabase
      .from('vendor_questions')
      .select('form_id, item_kind, prompt, display_order')
      .eq('vendor_profile_id', shop)
      .not('form_id', 'is', null)
      .eq('is_asked', true)
      .order('display_order', { ascending: true }),
    formsAction({ status: 'idle' }, clientFd).catch(() => null),
  ]);
  if (formsRes.error || itemsRes.error) return refused('forms · library', formsRes.error ?? itemsRes.error);
  if (!clientRes || clientRes.status !== 'client') return refused('forms · this client', null);
  const theirs = new Set(clientRes.formIds);
  const items = (itemsRes.data ?? []) as { form_id: string; item_kind: string; prompt: string }[];
  return {
    ok: true,
    forms: ((formsRes.data ?? []) as { form_id: string; title: string }[]).filter((f) => theirs.has(f.form_id)).map((f) => ({
      formId: f.form_id,
      title: f.title,
      questions: items.filter((it) => it.form_id === f.form_id && it.item_kind === 'question').map((it) => it.prompt),
    })),
  };
}

export type FormToAnswer = {
  eventId: string;
  vendorProfileId: string;
  formId: string;
  title: string;
  locked: boolean;
  questions: { id: string; prompt: string; answer: string | null }[];
};

/**
 * The form a supplier's "I sent you a form — “<title>”" line names, for the host's one-at-a-time face. The line carries
 * no id (the shipped send writes words only), so the form is found among THIS chat's sends by its title; null = not
 * found (retired since, or renamed) — the line then stays a plain line.
 */
export async function loadSentFormForAnswer(threadId: string, title: string): Promise<{ ok: true; form: FormToAnswer | null } | Fail> {
  const supabase = createClient();
  const { data: thread, error: tErr } = await supabase.from('chat_threads').select('event_id, vendor_profile_id').eq('thread_id', threadId).maybeSingle();
  if (tErr || !thread) return refused('form · thread', tErr);
  const t = thread as { event_id: string; vendor_profile_id: string };
  const { data: sends, error: sErr } = await supabase
    .from('event_form_sends')
    .select('form_id, locked, vendor_forms ( title )')
    .eq('event_id', t.event_id)
    .eq('vendor_profile_id', t.vendor_profile_id);
  if (sErr) return refused('form · sends', sErr);
  const hit = ((sends ?? []) as unknown as { form_id: string; locked: boolean | null; vendor_forms: { title: string | null } | null }[]).find(
    (r) => (r.vendor_forms?.title ?? '').trim() === title.trim(),
  );
  if (!hit) return { ok: true, form: null };
  const qs = await loadFormForAnswer({ eventId: t.event_id, formId: hit.form_id });
  if (!qs.ok) return { ok: false };
  return { ok: true, form: { eventId: t.event_id, vendorProfileId: t.vendor_profile_id, formId: hit.form_id, title, locked: formLockOf(hit), questions: qs.questions } };
}

/** A sent form's questions and this event's answers. */
async function loadFormForAnswer(input: { eventId: string; formId: string }): Promise<
  { ok: true; questions: { id: string; prompt: string; answer: string | null }[] } | Fail
> {
  const supabase = createClient();
  const [{ data: items, error: iErr }, { data: answers, error: aErr }] = await Promise.all([
    supabase.from('vendor_questions').select('question_id, prompt, item_kind, is_asked, display_order').eq('form_id', input.formId).order('display_order'),
    supabase.from('event_question_answers').select('question_id, answer').eq('event_id', input.eventId),
  ]);
  if (iErr || aErr) return refused('form · questions', iErr ?? aErr);
  const byQ = new Map(((answers ?? []) as { question_id: string; answer: unknown }[]).map((a) => [a.question_id, a.answer == null ? null : typeof a.answer === 'string' ? a.answer : JSON.stringify(a.answer)]));
  return {
    ok: true,
    questions: ((items ?? []) as { question_id: string; prompt: string; item_kind: string; is_asked: boolean }[])
      .filter((q) => q.item_kind === 'question' && q.is_asked)
      .map((q) => ({ id: q.question_id, prompt: q.prompt, answer: byQ.get(q.question_id) ?? null })),
  };
}

// ── Payment · ask for one now (the SAME ask the client page posts, without leaving the chat) ──

const ASK_PAYMENT_WORDS: Record<string, string> = {
  amount: 'Type an amount above ₱0.',
  pastdate: 'That day has already passed. Pick today or a later day.',
  notbooked: 'Opens once they book you.',
  nottracked: REGISTERED_AFTER_LINE,
  signin: 'Please sign in again.',
  shop: "Couldn't find your shop.",
  unverified: PLUS_NEEDS_VERIFIED,
  unknown: PLUS_GATE_UNKNOWN,
  event: "Couldn't send that. Try again.",
  error: "Couldn't send that. Try again.",
};

export async function askForPaymentFromChat(formData: FormData): Promise<AskResult> {
  formData.set('inline', '1');
  // `inline=1`: the action returns its outcome instead of redirecting (see its comment for the declared `void`).
  const res = (await vendorAskForPayment(formData)) as unknown as PaymentAskOutcome | undefined;
  if (!res) return { ok: false, message: ASK_PAYMENT_WORDS.error! };
  if (res.ok) {
    return { ok: true };
  }
  return { ok: false, message: ASK_PAYMENT_WORDS[res.code] ?? repeatFlagWords(res.code) ?? ASK_PAYMENT_WORDS.error! };
}

// ── 🗓 The schedule card (SCHEDULES HAND-IN-HAND part (b), 2026-11-12) ────────────────────────────────────────────

/**
 * The supplier's Seen on this conversation's event (`event_supplier_schedule_marks.seen_at`) — both sides may read it
 * (the supplier their own row, the hosts their event's). `seenAt: null` = never pressed; a refused read is `{ ok: false }`.
 */
export async function loadScheduleSeen(threadId: string): Promise<{ ok: true; eventId: string; seenAt: string | null } | Fail> {
  const supabase = createClient();
  const t = await supabase.from('chat_threads').select('event_id, vendor_profile_id').eq('thread_id', threadId).maybeSingle();
  const thread = t.data as { event_id: string | null; vendor_profile_id: string | null } | null;
  if (t.error || !thread?.event_id || !thread.vendor_profile_id) return refused('loadScheduleSeen.thread', t.error);
  const m = await supabase
    .from('event_supplier_schedule_marks')
    .select('seen_at')
    .eq('event_id', thread.event_id)
    .eq('vendor_profile_id', thread.vendor_profile_id)
    .maybeSingle();
  if (m.error) return refused('loadScheduleSeen.marks', m.error);
  return { ok: true, eventId: thread.event_id, seenAt: (m.data as { seen_at: string | null } | null)?.seen_at ?? null };
}

/** Seen — the shipped door (`supplier_mark_schedule` 'seen', the same mark the supplier's Schedule view presses). */
export async function markScheduleSeenFromChat(eventId: string): Promise<AskResult> {
  const { error } = await createClient().rpc('supplier_mark_schedule', { p_event_id: eventId, p_mark: 'seen' });
  if (error) {
    warned('markScheduleSeen', error);
    return { ok: false, message: "That didn't send — try again." };
  }
  return { ok: true };
}
