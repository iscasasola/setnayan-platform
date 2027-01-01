'use client';

/**
 * MyList — SUPPLIERS › MY LIST, the cart (owner 3 Dec 2026, "Approve it"; DECISION_LOG 2026-12-03 "OWNER APPROVED";
 * drawing `prototypes/suppliers_simplest_2026-12-02/` S7 · E1 · E4).
 *
 *   ┌ ★ Your set                                    [Sets] ┐  the set strip — the shell's tally, never a sum of its own
 *   │ 5 of 5 categories · 3 booked                         │
 *   │ ₱… of your ₱… budget   estimate                      │
 *   └──────────────────────────────────────────────────────┘
 *   ┌ Photo & Video 4 ─────────────────────────────────────┐  one frame per category, one row per supplier:
 *   │ Alon Films        Pay the reservation fee      ★  ›  │  its status line, its ★, one press to what is next
 *   └──────────────────────────────────────────────────────┘
 *   Booked 3 · Casa Verde, Hain Catering…                ›   opens the shipped booked rows (chat · Workspace · Pay)
 *   1 not asked yet               [Ask your set for a quote]  the checkout
 *
 * No tick boxes, no Book or Pay buttons, no chat icons (the drawing's "what changed"). Every rule is
 * `lib/my-list.ts`. The ★ is the shipped `event_build_picks` (`setBuildPick` / `removeBuildPick`); a second ★ in a
 * category moves it, with Undo. Ask is the shipped `contactShortlistVendor` (→ `startServiceInquiry`), one chat each,
 * never a duplicate (the thread's own UNIQUE(event, shop)).
 */
import { useEffect, useState, useTransition, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight, Clock, Columns2, List, Lock, Send, Star, Store, UserPlus } from 'lucide-react';
import { useClosedReason, useIsHost } from '@/app/dashboard/[eventId]/_components/closed-controls';
import { ActionButton } from '@/components/action-button';
import { Fold } from '@/app/_components/fold';
import { NO_DAY_HELD } from '@/lib/booking-ask-words';
import { INVITE_STATUS_UNREAD_LINE } from '@/lib/supplier-invite-status';
import { cardUnread, unreadBadgeAria, unreadBadgeLabel, type BenchUnread } from '@/lib/bench-unread';
import { EmptyState } from '@/app/_components/states/empty-state';
import { PeekToast } from '@/app/_components/toast/peek-toast';
import { countNoun, formatCount } from '@/lib/format-number';
import { goToBuildTab } from '@/lib/budget-build';
import { SUPPLIERS_MODE_TAB } from '@/lib/suppliers-shell';
import { ADD_OWN_EVENT, addYourselfWords } from '@/lib/find-grid';
import { categoryCanCompare, type CompareFacts } from '@/lib/category-compare';
import { CategoryCompare } from './category-compare';
import {
  askWords,
  bookedRowWords,
  LIST_STATE_TONE,
  LIST_WORDS,
  notAskedWords,
  type ListRow,
  type MyListView,
  setStripTotalOf,
  type SetBudget,
} from '@/lib/my-list';
import { removeBuildPick, setBuildPick } from '../build-pick-actions';
import { contactShortlistVendor } from '../_actions/contact-shortlist-vendor';
import { loadSelfAddedSupplier, type SelfAddedSupplierPrefill } from '../actions';
import { NewManualVendorModal } from '@/app/dashboard/[eventId]/_components/new-manual-vendor-modal';
import { shopInitials } from '@/lib/shop-initials';

/** The drawing's colour by job: orange = pay now · green = a quote is in · amber = waiting · grey = not asked. */
const TONE_CLASS: Record<(typeof LIST_STATE_TONE)[keyof typeof LIST_STATE_TONE], string> = {
  pay: 'text-cat-asked',
  good: 'text-cat-booked',
  wait: 'text-terracotta-700',
  quiet: 'text-ink/60',
};

/** The claim link's loudness, as the bench drew it: amber waits on them · red needs the couple · green is done. */
const LINK_TONE_CLASS = { warn: 'text-terracotta-700', danger: 'text-cat-asked', ok: 'text-cat-booked' } as const;

/** The set strip's figures — the shell's tally (`buildTally`), read, never re-summed here. */
export type SetStrip = {
  filled: number;
  total: number;
  booked: number;
  knownPhp: number;
  unpriced: number;
  /** `events_host.estimated_budget_centavos` in pesos; null = none set; 'unread' = the read failed ("Couldn't read");
   *  'hidden' = this seat has no Budget & payments. */
  budgetPhp: SetBudget;
  /** Somebody is booked and the event's day isn't chosen: nobody holds a day. */
  noDayYet?: boolean;
  /** The total includes a ★ not booked yet (at its quote or "from") → "estimate". */
  estimate: boolean;
};

export function MyList({
  eventId,
  view,
  strip,
  bookedSlot = null,
  topSlot = null,
  endSlot = null,
  setsSlot = null,
  compareFacts = {},
  compareDateLabel = null,
  compareAtFirst = null,
  unread = null,
  nobodyListed = false,
}: {
  eventId: string;
  view: MyListView;
  strip: SetStrip;
  /** The shipped booked rows (`BookedSlot`) — drawn under the Booked row when it is opened. */
  bookedSlot?: ReactNode;
  /** What waits on the couple, above the list (quotes waiting, a supplier's lock proposal) — shipped pieces. */
  topSlot?: ReactNode;
  /** Under the list (the AI shortlist offer). */
  endSlot?: ReactNode;
  /** Sets ▾ (S11 · S12, `SetsControl`) — the page mounts it where the saved sets are read; absent = no button. */
  setsSlot?: ReactNode;
  /** Find measured that no shop is listed for this event at all: adding one's own is then the main way on. */
  nobodyListed?: boolean;
  /** S8 · what Compare in a category reads per supplier (`lib/category-compare.ts`), read by the page. */
  compareFacts?: Readonly<Record<string, CompareFacts>>;
  /** "Jun 12" — Compare's date row; null when there is no committed day. */
  compareDateLabel?: string | null;
  /** `?compare=<category>` — the service card's "Compare with N others" door (S6) lands with that comparison open. */
  compareAtFirst?: string | null;
  /** Unread messages per chat (`benchUnreadFrom` — pairs, rebuilt here). Unmeasured → no count at all, never a 0. */
  unread?: { pairs: readonly (readonly [string, number])[]; measured: boolean } | null;
}) {
  // The bench's own read of it: unmeasured → no badge (`cardUnread` answers null), the words from the shared helpers.
  const benchUnread: BenchUnread = { countByThread: new Map(unread?.pairs ?? []), measured: unread?.measured === true };
  // Somebody who only looks at the suppliers: the stars stay to be read, and nothing is offered that would be refused.
  const closed = useClosedReason('vendors');
  // A first question to a shop goes out in the hosts' name (`startServiceInquiry`): the hosts alone press it.
  const mayAsk = useIsHost();
  const [stars, setStars] = useState<Readonly<Record<string, boolean>>>({});
  const [asking, setAsking] = useState(false);
  const [bookedOpen, setBookedOpen] = useState(false);
  const [bookedSeen, setBookedSeen] = useState(false);
  const [toast, setToast] = useState<{ tone: 'ok' | 'bad'; words: string; undo?: () => void; retry?: () => void } | null>(null);
  const [, startTransition] = useTransition();
  // A supplier the couple added by hand opens THEIR RECORD here (`NewManualVendorModal`, edit), whose head
  // (`RecordLinkBlock` → `SupplierConnectPanel layout="top"`) shares the claim link — the invite door the old bench's
  // card carried (DECISION_LOG 2026-10-30; regression fix 12 Dec 2026: since 3 Dec the row went to the workspace,
  // which has no Share, so a self-added supplier could not be invited again).
  const router = useRouter();
  const [record, setRecord] = useState<{ prefill: SelfAddedSupplierPrefill; label: string } | null>(null);
  const [opening, startOpening] = useTransition();
  const opensRecord = (r: ListRow) => !r.waitsForYou && (r.ownPaid === true || (r.marketplaceVendorId == null && r.state !== 'booked' && r.state !== 'to_pay'));
  const openRecord = (r: ListRow, label: string) => {
    if (opening) return;
    startOpening(async () => {
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`) — the full page is the fallback, as for a record that could not load.
      const res = await loadSelfAddedSupplier(eventId, r.vendorId).catch(() => ({ status: 'unreachable' as const }));
      if (res.status === 'ok') setRecord({ prefill: res.prefill, label });
      // Could not load it here — the full page still holds the record.
      else router.push(r.href);
    });
  };
  // S8: the category open in Compare, by its tile.
  const [comparing, setComparing] = useState<string | null>(() =>
    compareAtFirst && categoryCanCompare(view.groups.find((g) => g.tile === compareAtFirst)?.rows ?? []) ? compareAtFirst : null,
  );
  const total = setStripTotalOf({ knownPhp: strip.knownPhp, unpriced: strip.unpriced, budgetPhp: strip.budgetPhp, hasCandidates: strip.estimate });
  // The clock the reply-time rule is asked with — taken once, when Compare first opens.
  const [nowMs, setNowMs] = useState(0);
  useEffect(() => {
    if (comparing) setNowMs(Date.now());
  }, [comparing]);

  const rowBody = (r: ListRow) => (
    <>
                    {r.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- a stored display URL, the bench's own thumbnails
                      <img src={r.photoUrl} alt="" className="h-11 w-11 shrink-0 rounded-[var(--m-r-8)] object-cover" />
                    ) : (
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[var(--m-r-8)] bg-ink/[0.06] text-sn-sm font-semibold text-ink/60" aria-hidden>
                        {shopInitials(r.name)}
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-sn-base font-semibold text-ink">{r.name}</span>
                        <ListUnread n={cardUnread(benchUnread, r.threadId)} />
                      </span>
                      <span className={`flex items-start gap-1 text-sn-sm ${TONE_CLASS[LIST_STATE_TONE[r.state]]}`}>
                        {r.state === 'to_pay' ? <Lock className="mt-1 h-3 w-3 shrink-0" strokeWidth={2} aria-hidden /> : r.state === 'asked' ? <Clock className="mt-1 h-3 w-3 shrink-0" strokeWidth={2} aria-hidden /> : null}
                        <span className="min-w-0 break-words">{r.line}</span>
                      </span>
                      {r.ownRecord ? (
                        <span className="block truncate text-sn-sm text-ink/60" data-own-record="">
                          {r.ownRecord}
                        </span>
                      ) : null}
                      {r.link ? (
                        <span
                          className={`block truncate text-sn-sm ${r.link === 'unread' ? 'text-ink/70' : LINK_TONE_CLASS[r.link.tone]}`}
                          data-invite-status={r.link === 'unread' ? 'unread' : r.link.key}
                        >
                          {r.link === 'unread' ? INVITE_STATUS_UNREAD_LINE : r.link.line}
                        </span>
                      ) : null}
                      {r.takenOn ? (
                        <span className="block truncate text-sn-sm text-ink/70" data-list-taken="">
                          {r.takenOn}
                        </span>
                      ) : null}
                    </span>
    </>
  );

  const starredNow = (r: ListRow) => stars[r.vendorId] ?? r.starred;

  const pressStar = (row: ListRow, groupRows: readonly ListRow[]) => {
    if (row.starLocked || !row.planGroupId) return;
    const on = !starredNow(row);
    const before = groupRows.find((r) => r.vendorId !== row.vendorId && starredNow(r) && !r.starLocked) ?? null;
    // Answers at once: the ★ moves now, the write follows.
    setStars((s) => ({ ...s, [row.vendorId]: on, ...(on && before ? { [before.vendorId]: false } : {}) }));
    startTransition(async () => {
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`) — the ★ goes back and the toast offers the retry.
      const unheard = () => ({ ok: false as const, error: 'Check your connection and try again.' });
      const res = on
        ? await setBuildPick({ eventId, planGroupId: row.planGroupId as string, vendorId: row.vendorId }).catch(unheard)
        : await removeBuildPick({ eventId, planGroupId: row.planGroupId as string, vendorId: row.vendorId }).catch(unheard);
      if (!res.ok) {
        setStars((s) => ({ ...s, [row.vendorId]: !on, ...(on && before ? { [before.vendorId]: true } : {}) }));
        setToast({ tone: 'bad', words: `Couldn't change your set. ${res.error}`, retry: () => pressStar(row, groupRows) });
        return;
      }
      if (on && before) {
        setToast({
          tone: 'ok',
          words: `${row.name} is in your set instead of ${before.name}`,
          undo: () => pressStar(before, groupRows),
        });
      }
    });
  };

  const ask = () => {
    const targets = view.askTargets;
    if (targets.length === 0) return;
    setAsking(true);
    startTransition(async () => {
      let sent = 0;
      const failed: string[] = [];
      const why = new Set<string>();
      for (const r of targets) {
        try {
          const res = await contactShortlistVendor({ eventId, vendorId: r.vendorId });
          if (res.status === 'ok' || res.status === 'ok_build_not_sent') sent += 1;
          else {
            failed.push(r.name);
            if (res.status === 'error') why.add(res.message);
          }
        } catch {
          failed.push(r.name);
        }
      }
      setAsking(false);
      if (failed.length > 0) {
        setToast({ tone: 'bad', words: [`Couldn't ask ${failed.join(', ')}.`, ...why].join(' '), retry: ask });
      } else {
        setToast({ tone: 'ok', words: `Asked ${formatCount(sent)} for a quote` });
      }
      // `contactShortlistVendor` revalidates this page — its answer carries the rows' new "Asked · waiting".
    });
  };

  if (view.count === 0) {
    return (
      <div data-my-list="empty" className="space-y-3">
        {topSlot}
        <EmptyState
          readPermitted
          Icon={List}
          title={LIST_WORDS.empty}
          blurb={nobodyListed ? LIST_WORDS.emptyNobodyListed : LIST_WORDS.emptyLine}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {nobodyListed && !closed ? null : (
                <ActionButton tone="brand" main icon={Store} label={LIST_WORDS.goFind} onClick={() => goToBuildTab(SUPPLIERS_MODE_TAB.find)} />
              )}
              {closed ? null : (
                <ActionButton
                  tone={nobodyListed ? 'brand' : 'neutral'}
                  main={nobodyListed}
                  icon={UserPlus}
                  label={addYourselfWords('')}
                  data-list-add-yourself=""
                  onClick={() => {
                    goToBuildTab(SUPPLIERS_MODE_TAB.find);
                    window.dispatchEvent(new CustomEvent(ADD_OWN_EVENT));
                  }}
                />
              )}
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div data-my-list="" data-money="" className="space-y-3 pb-4">
      {topSlot}
      <section className="sn-frame px-4 py-3" aria-label="Your set" data-set-strip={view.hasSet ? 'set' : 'none'}>
        <div className="flex items-center gap-2">
          <Star className="h-4 w-4 shrink-0 fill-current text-terracotta" strokeWidth={2} aria-hidden />
          <h2 className="text-sn-base font-semibold text-ink">Your set</h2>
          <span className="flex-1" aria-hidden />
          {setsSlot}
        </div>
        {view.hasSet ? (
          <>
            <p className="mt-1 text-sn-sm text-ink/70">
              {formatCount(strip.filled)} of {countNoun(strip.total, 'category', 'categories')} · {formatCount(strip.booked)} booked
            </p>
            {strip.noDayYet && strip.booked > 0 ? (
              <p className="mt-1 text-sn-sm text-ink/70" data-no-day-held="">
                {NO_DAY_HELD}
              </p>
            ) : null}
            {total.words ? (
              <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sn-base text-ink" data-set-total="">
                {/* `setStripTotalOf`: nothing priced is said, never ₱0; a failed budget read says "Couldn't read". */}
                <span className="tabular-nums">{total.words}</span>
                {total.estimate ? (
                  <span className="rounded-full bg-ink/[0.06] px-2 text-sn-xs text-ink/70" data-set-estimate="">
                    {LIST_WORDS.estimate}
                  </span>
                ) : null}
              </p>
            ) : null}
          </>
        ) : (
          <p className="mt-1 text-sn-sm text-ink/70">{LIST_WORDS.noSet}</p>
        )}
      </section>

      {view.groups.map((g) => (
        <section key={g.tile} className="sn-frame sn-frame-flush" aria-label={g.label} data-list-group={g.tile}>
          <div className="flex items-center gap-2 px-4 pb-1 pt-3">
            <h3 className="flex min-w-0 flex-1 items-baseline gap-2 text-sn-base font-semibold text-ink">
              {g.label} <span className="text-sn-sm font-normal text-ink/60">{formatCount(g.rows.length)}</span>
            </h3>
            {categoryCanCompare(g.rows) ? (
              <ActionButton
                tone="neutral"
                quiet
                icon={Columns2}
                label="Compare"
                name={`Compare your ${g.label} suppliers side by side`}
                data-list-compare={g.tile}
                onClick={() => setComparing(g.tile)}
              />
            ) : null}
          </div>
          <ul>
            {g.rows.map((r) => {
              const on = starredNow(r);
              return (
                <li key={r.vendorId} className="flex items-center gap-2 border-t border-ink/10 pl-4 pr-2" data-list-row={r.state}>
                  {opensRecord(r) ? (
                    <button
                      type="button"
                      className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 text-left disabled:cursor-wait"
                      data-list-own-record=""
                      aria-label={`Open your record of ${r.name} and send them their link`}
                      disabled={opening}
                      onClick={() => openRecord(r, g.label)}
                    >
                      {rowBody(r)}
                    </button>
                  ) : (
                    <Link href={r.href} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2">
                      {rowBody(r)}
                    </Link>
                  )}
                  {r.planGroupId ? (
                    <button
                      type="button"
                      className="sn-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:cursor-default"
                      aria-pressed={on}
                      aria-label={r.starLocked ? `${r.name} is in your set` : on ? `Take ${r.name} out of your set` : `Put ${r.name} in your set`}
                      disabled={r.starLocked || closed != null}
                      title={closed ?? undefined}
                      data-list-star={on ? 'on' : 'off'}
                      onClick={() => pressStar(r, g.rows)}
                    >
                      <Star className={`h-5 w-5 ${on ? 'fill-current text-terracotta' : 'text-ink/50'}`} strokeWidth={1.75} aria-hidden />
                    </button>
                  ) : null}
                  <ChevronRight className="h-4 w-4 shrink-0 text-ink/40" aria-hidden />
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {/* The Booked row (S7): one line, opened in place — the shared Fold — on the shipped booked rows. */}
      {view.booked.length > 0 ? (
        <div className="sn-frame overflow-hidden" data-list-booked="">
          <Fold
            title={LIST_WORDS.booked}
            summary={bookedRowWords(view.booked)}
            data="list-booked"
            open={bookedOpen}
            onOpenChange={(o) => {
              setBookedOpen(o);
              if (o) setBookedSeen(true);
            }}
          >
            {/* Drawn the first time it opens, then kept: the booked rows ask their own questions (which chapters?) and
                must not ask them over the Find. */}
            <div className="px-2 pb-2">{bookedSeen ? bookedSlot : null}</div>
          </Fold>
        </div>
      ) : null}

      {closed ? null : endSlot}

      {view.askTargets.length > 0 && mayAsk ? (
        <div
          className="sn-ambient sticky bottom-[var(--sn-ride-h,var(--sn-bottomdock-h,64px))] z-[5] -mx-4 flex items-center gap-3 px-4 py-2.5 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0"
          data-list-checkout=""
        >
          <span className="min-w-0 flex-1 text-sn-sm text-ink/70">{notAskedWords(view.askTargets.length)}</span>
          <ActionButton
            tone="brand"
            main
            icon={Send}
            label={askWords(view.hasSet, view.askTargets.length)}
            busy={asking ? 'Asking…' : null}
            onClick={ask}
            data-list-ask=""
          />
        </div>
      ) : null}

      {(() => {
        const g = comparing ? view.groups.find((x) => x.tile === comparing) : undefined;
        return g && categoryCanCompare(g.rows) ? (
          <CategoryCompare
            label={g.label}
            rows={g.rows}
            facts={compareFacts}
            dateLabel={compareDateLabel}
            nowMs={nowMs}
            starredNow={starredNow}
            onStar={(r) => pressStar(r, g.rows)}
            onClose={() => setComparing(null)}
          />
        ) : null;
      })()}
      {record ? (
        <NewManualVendorModal
          eventId={eventId}
          category={record.prefill.category}
          categoryLabel={record.label}
          edit={record.prefill}
          onClose={() => setRecord(null)}
          onCreated={() => {
            setRecord(null);
          }}
        />
      ) : null}
      {toast ? (
        <PeekToast
          tone={toast.tone}
          data="my-list"
          onGone={() => setToast(null)}
          onRetry={toast.retry}
          action={toast.undo ? { label: 'Undo', onPress: toast.undo } : undefined}
        >
          {toast.words}
        </PeekToast>
      ) : null}
    </div>
  );
}

/** A row's unread count, beside its name — the shared words (`unreadBadgeLabel` · `unreadBadgeAria`); nothing for 0 or
 *  for a read that was not measured. */
function ListUnread({ n }: { n: number | null }) {
  const label = unreadBadgeLabel(n);
  if (label == null) return null;
  return (
    <span
      className="inline-flex min-w-5 shrink-0 items-center justify-center rounded-full bg-cat-asked px-1.5 text-sn-xs font-semibold text-cream"
      aria-label={unreadBadgeAria(n) ?? undefined}
      data-list-unread=""
    >
      {label}
    </span>
  );
}
