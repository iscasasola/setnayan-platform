'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, Maximize2 } from 'lucide-react';
import { Sheet } from '@/app/_components/sheet';
import { ActionButton } from '@/components/action-button';
import { DAY_OF_PASS_LABEL } from '@/lib/arrival-action';
import { formatCount } from '@/lib/format-number';
import { EASE_SETTLE, MOVE_MS, QUICK_MS, RELEASE_MS } from '@/lib/motion-table';
import { RISE_REDUCED_MS } from '@/lib/rise-motion';
import { motionReduced } from '@/lib/rows-move';
import {
  STUB_ASK_MS,
  STUB_YOUR_STUBS_ID,
  isPassStub,
  sortedStubViews,
  stubBook,
  stubNews,
  stubSeen,
  type ClaimStub,
  type StubSeen,
} from '@/lib/claim-stubs';
import { StubLogo, StubTicket, StubTicketTall } from './claim-stub-ticket';

/**
 * 🎟 "YOUR STUBS" — THE TICKET BOOK (owner 2026-12-08, approved drawing `claim_stub_tickets_2026-12-08_fable.html`,
 * frames B–D and F; owner "Yes, all six", 8 Dec). It grew from the text list of 7 Dec (`qr_ticket_and_event_day_
 * 2026-12-07_fable.html`, frame B). Words, order, torn and count are `lib/claim-stubs.ts`; the ticket is
 * `claim-stub-ticket.tsx`; this keeps the book.
 *
 *   · Ready on top, then what ends soon, what is open, what is done (`sortedStubViews`). Past six stubs the used ones
 *     tuck into one "N used" pile a press opens (owner answer 3, `stubBook`).
 *   · Pressing a stub opens it big, as the tall ticket, in the Hub's one sheet (`Sheet`; owner answer 1). No new route.
 *   · 🎞 THE TEAR (owner answer 2): on the event day the open page asks again (`/api/guest/stubs`, about every ten
 *     seconds, spread so phones drift apart, only while the tab is visible, and at once on coming back to it). A stub
 *     that tore since the page last showed it tears in front of the guest — the supplier's part tugs, the guest's end
 *     turns and drops (Move 320 on Spring), the number prints; a pass is stamped instead. A stub already used when the
 *     page opens is drawn torn, with no motion. Reduced motion: no travel, one 120 ms fade.
 *   · ONE TIMER, and only when something is timed: on the event day it is the ask above (it also turns a timed stub
 *     Open → Ends soon → Closed); on any other day the 60 s clock does that, from the copy the phone has, with no
 *     signal too. A page with no timed stub and no event day starts no timer.
 */
export function ClaimStubList({
  stubs,
  nowMs,
  askUrl = null,
  showHref = null,
  eventLine = null,
  className = '',
}: {
  stubs: ClaimStub[];
  /** The server's clock at render. */
  nowMs: number;
  /** 🎞 The event day only: the guest's own stubs route (`passRouteForEvent(GUEST_STUBS_ROUTE, eventId)`). Null: no asking. */
  askUrl?: string | null;
  /** The opened stub's one button, "Show my QR" — the door the Live ticket already has. Null: no button. */
  showHref?: string | null;
  /** The event's own line on the opened stub ("Ana & Miguel"). */
  eventLine?: string | null;
  className?: string;
}) {
  const router = useRouter();
  const [current, setCurrent] = useState(stubs);
  const [now, setNow] = useState(nowMs);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const root = useRef<HTMLElement>(null);
  const headingId = useId();

  const rows = sortedStubViews(current, now);
  const book = stubBook(rows);
  const seen = useRef<StubSeen | null>(null);
  if (seen.current === null) seen.current = stubSeen(rows);
  /** Where each stub stood before the newest copy arrived — for the row that moves (Ready lifts to the top). */
  const tops = useRef<Map<string, number> | null>(null);

  const take = useCallback((next: ClaimStub[]) => {
    tops.current = topsOf(root.current);
    setCurrent(next);
    setNow(Date.now());
  }, []);

  // A new copy from the page (a reload, the lab's scan): take it as news.
  const firstStubs = useRef(stubs);
  useEffect(() => {
    if (stubs === firstStubs.current) return;
    firstStubs.current = stubs;
    take(stubs);
  }, [stubs, take]);

  // 🎞 What changed since the page last showed it plays once; everything else stays still.
  useLayoutEffect(() => {
    const news = stubNews(seen.current ?? new Map(), rows);
    seen.current = stubSeen(rows);
    const before = tops.current;
    tops.current = null;
    if (news.tear.length === 0 && news.lift.length === 0) return;
    playNews(root.current, news.tear, before, (key) => isPassStub(current.find((s) => s.key === key) ?? { mode: null }));
    // `rows` is derived from `current` and `now`; those two are the change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, now]);

  // ⏱ The one timer (see the header).
  const timed = current.some((s) => s.window);
  useEffect(() => {
    if (!askUrl && !timed) return;
    let stopped = false;
    const ask = async () => {
      if (stopped || document.visibilityState !== 'visible') return;
      if (!askUrl) return setNow(Date.now());
      try {
        const res = await fetch(askUrl, { cache: 'no-store', credentials: 'same-origin' });
        if (res.status === 401) stopped = true;
        if (res.ok) {
          const body = (await res.json()) as { stubs?: unknown };
          if (!stopped && Array.isArray(body.stubs)) return take(body.stubs as ClaimStub[]);
        }
      } catch {
        // No signal: keep the copy the phone has — the stub tears on the next answer that works.
      }
      if (!stopped) setNow(Date.now());
    };
    const period = askUrl ? Math.round(STUB_ASK_MS * (0.8 + Math.random() * 0.2)) : 60_000;
    if (!askUrl) setNow(Date.now());
    const id = window.setInterval(() => void ask(), period);
    const onShow = () => {
      if (document.visibilityState === 'visible') void ask();
    };
    if (askUrl) document.addEventListener('visibilitychange', onShow);
    return () => {
      stopped = true;
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onShow);
    };
  }, [askUrl, timed, take]);

  // The opened stub: drawn from the newest copy, so it tears in the sheet too; kept while the sheet closes.
  const openRow = openKey ? (rows.find((r) => r.stub.key === openKey) ?? null) : null;
  const lastOpen = useRef(openRow);
  if (openRow) lastOpen.current = openRow;
  const shown = openRow ?? lastOpen.current;

  // "Show my QR" from the sheet: close it first (its Back entry goes), then go — never two moves racing.
  const pendingShow = useRef<string | null>(null);
  const goShow = (e: MouseEvent) => {
    if (!showHref) return;
    e.preventDefault();
    pendingShow.current = showHref;
    setOpenKey(null);
  };
  useEffect(() => {
    const href = pendingShow.current;
    if (openKey !== null || !href) return;
    pendingShow.current = null;
    let gone = false;
    const go = () => {
      if (gone) return;
      gone = true;
      window.removeEventListener('popstate', go);
      router.push(href);
    };
    window.addEventListener('popstate', go);
    window.setTimeout(go, MOVE_MS);
  }, [openKey, router]);

  const ticket = ({ stub, view }: (typeof rows)[number]) => (
    <StubTicket key={stub.key} stub={stub} view={view} onOpen={() => setOpenKey(stub.key)} />
  );

  return (
    <section ref={root} id={STUB_YOUR_STUBS_ID} aria-label="Your stubs" className={`st-book scroll-mt-6 ${className}`} data-claim-stubs="">
      <h2 className="flex justify-between pb-2 text-sn-xs font-bold uppercase tracking-[0.14em] text-ink/65">
        <span>Your stubs</span>
        <span className="font-semibold normal-case tracking-normal tabular-nums">{formatCount(rows.length)}</span>
      </h2>
      <ul className="st-list">{book.inUse.map(ticket)}</ul>
      {book.pile.length > 0 ? (
        <details className="st-pile" data-stub-pile={book.pile.length} onToggle={(e) => unfold(e.currentTarget)}>
          <summary aria-label={`${formatCount(book.pile.length)} used stubs`}>
            <span className="st-logos" aria-hidden>
              {book.pile.slice(0, 3).map(({ stub }) => (
                <StubLogo key={stub.key} stub={stub} />
              ))}
            </span>
            <b className="text-sn-base text-ink">{formatCount(book.pile.length)} used</b>
            <ChevronDown aria-hidden className="st-pile-ic text-ink/65" />
          </summary>
          <ul className="st-list">{book.pile.map(ticket)}</ul>
        </details>
      ) : null}
      <Sheet
        open={openRow !== null}
        onClose={() => setOpenKey(null)}
        labelledById={headingId}
        rise
        foot={
          showHref ? (
            <div className="px-6 pb-6 pt-2">
              <ActionButton tone="brand" main icon={Maximize2} label={DAY_OF_PASS_LABEL} href={showHref} onClick={goShow} className="w-full" data-stub-show="" />
            </div>
          ) : undefined
        }
      >
        <div className="st-in-sheet px-6 pb-6 pt-2" data-stub-sheet="">
          {shown ? <StubTicketTall stub={shown.stub} view={shown.view} eventLine={eventLine} headingId={headingId} /> : null}
        </div>
      </Sheet>
    </section>
  );
}

/** Where each stub stands now, by its key (for the row that moves). */
function topsOf(root: HTMLElement | null): Map<string, number> | null {
  if (!root) return null;
  const out = new Map<string, number>();
  for (const el of root.querySelectorAll<HTMLElement>('[data-stub-key]')) out.set(el.dataset.stubKey ?? '', el.getBoundingClientRect().top);
  return out;
}

/**
 * 🎞 Play the news (house motion only, transform and opacity). The tear itself is the class change (`st-torn`, a CSS
 * transition: Move 320 on Spring); this adds the tug, the print and the stamp, and moves a row that changed place.
 */
function playNews(root: HTMLElement | null, tear: string[], before: Map<string, number> | null, isPass: (key: string) => boolean): void {
  if (!root || typeof root.animate !== 'function') return;
  const reduced = motionReduced();
  const settle = { easing: EASE_SETTLE };
  for (const key of tear) {
    const el = root.querySelector<HTMLElement>(`[data-stub-key="${CSS.escape(key)}"]`);
    if (!el) continue;
    const end = el.querySelector<HTMLElement>('[data-stub-end]');
    if (reduced) {
      end?.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: RISE_REDUCED_MS, easing: 'linear' });
      continue;
    }
    const pass = isPass(key);
    if (!pass) {
      el.querySelector<HTMLElement>('[data-stub-body]')?.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(0.985)', offset: 0.36 }, { transform: 'scale(1)' }],
        { duration: RELEASE_MS, ...settle },
      );
    }
    el.querySelector<HTMLElement>('[data-stub-number]')?.animate(
      [{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }],
      { duration: QUICK_MS, delay: pass ? 0 : QUICK_MS, fill: 'backwards', ...settle },
    );
    el.querySelector<HTMLElement>('[data-stub-stamp]')?.animate(
      [{ opacity: 0, transform: 'rotate(-8deg) scale(1.5)' }, { opacity: 1, transform: 'rotate(-8deg) scale(1)' }],
      { duration: QUICK_MS, fill: 'backwards', ...settle },
    );
  }
  if (reduced || !before) return;
  for (const el of root.querySelectorAll<HTMLElement>('[data-stub-key]')) {
    const was = before.get(el.dataset.stubKey ?? '');
    if (was == null) continue;
    const dy = was - el.getBoundingClientRect().top;
    if (Math.abs(dy) > 1) el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: MOVE_MS, ...settle });
  }
}

/** The pile opens: the used stubs unfold (Move 320, Settle). Nothing moves under reduced motion. */
function unfold(details: HTMLDetailsElement): void {
  if (!details.open || motionReduced() || typeof details.animate !== 'function') return;
  details.querySelector<HTMLElement>('.st-list')?.animate(
    [{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }],
    { duration: MOVE_MS, easing: EASE_SETTLE },
  );
}
