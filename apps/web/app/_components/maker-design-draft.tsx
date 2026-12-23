'use client';

/**
 * 📝 THE MAKERS' DRAFT — one hook and one line, used by all five makers (Cake, Gown, Shoe, Jewellery, Bag).
 *
 * Owner, 22 Dec 2026: "keep building the next versions of the makers" — the walkthrough found that closing a designer
 * before Send lost the design. The storage rules are `lib/maker-design-draft.ts`; this is the React half:
 *
 *   · `useMakerDraft` reads the stored draft once as the maker opens, keeps every change (a short wait, then
 *     localStorage; at once when the maker closes or the page hides), and forgets it on Send (`clear`).
 *   · The first change the designer reports is the design it OPENED with — never kept on its own, so just opening a
 *     maker leaves no draft. Back to that design again = nothing new to keep.
 *   · `restore` runs the maker's own check on the stored draft (the shop's offer may have changed); null = open as usual.
 *   · `MakerDraftLine` says "Picked up where you left off · Start fresh" until the first change. Start fresh forgets the
 *     draft and bumps `round`: the maker keys its designer on it, so it opens again from its own start.
 *   · `off` (previews, labs): nothing is read or kept.
 *   · `keep(value, aside)`: `aside` (where she is in the maker — the Gown Maker's step) is kept with the draft and handed
 *     back to `restore`'s check, but it is not the design: moving around alone never makes a draft (owner, 23 Dec 2026,
 *     the drafts' follow-ups: "reopen on the step where she stopped").
 *
 * 🔒 lib/maker-design-drafts-are-kept-until-sent.test.ts
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw } from 'lucide-react';
import type { MakerKey } from '@/lib/makers';
import { MAKER_DRAFT_WORDS, makerDraftKey, makerDraftStore, readMakerDraftRecord, removeMakerDraft, writeMakerDraft } from '@/lib/maker-design-draft';

/** How long a change waits before it is written (a slider drag writes once, not on every step). */
const KEEP_WAIT_MS = 400;

export type MakerDraft<T> = {
  /** Bumped by Start fresh: key the designer on it. */
  round: number;
  /** The stored draft, through the maker's own check (with what was kept aside); null = none (or it no longer fits the shop's offer). */
  restore: <S>(check: (raw: unknown, aside: unknown) => S | null) => S | null;
  /** Every change of the design, and (optional) where she is in the maker. Stable. */
  keep: (value: T, aside?: unknown) => void;
  /** After Send: the draft is forgotten, and nothing more is kept while this maker is open. */
  clear: () => void;
  startFresh: () => void;
  /** The "Picked up where you left off" line is showing. */
  showLine: boolean;
};

export function useMakerDraft<T>({ maker, threadId, start = null, off = false }: { maker: MakerKey; threadId: string; start?: unknown; off?: boolean }): MakerDraft<T> {
  const key = useMemo(() => (off ? null : makerDraftKey(maker, threadId, start)), [off, maker, threadId, start]);
  const keyRef = useRef(key);
  keyRef.current = key;
  // Read once, as the maker opens (it opens on a press, so the server never draws it with a draft).
  const [stored, setStored] = useState<{ value: unknown; aside: unknown } | null>(() => (key ? readMakerDraftRecord(makerDraftStore(), key) : null));
  const [round, setRound] = useState(0);
  const [touched, setTouched] = useState(false);
  const opened = useRef<{ stored: { value: unknown; aside: unknown }; result: unknown } | null>(null);
  const onDraft = useRef(false);
  const baseline = useRef<string | undefined>(undefined);
  const wrote = useRef(false);
  const done = useRef(false);
  const pending = useRef<{ value: T; aside: unknown } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const p = pending.current;
    pending.current = null;
    if (!p || done.current || !keyRef.current) return;
    if (writeMakerDraft(makerDraftStore(), keyRef.current, p.value, undefined, p.aside)) wrote.current = true;
  }, []);

  const keep = useCallback(
    (value: T, aside?: unknown) => {
      if (!keyRef.current || done.current) return;
      let json: string;
      try {
        json = JSON.stringify(value);
      } catch {
        return;
      }
      if (baseline.current === undefined) {
        baseline.current = json;
        return;
      }
      if (json === baseline.current) {
        // Back to the design it opened with: a restored draft stays as it was (where she is rides along); a fresh one
        // has nothing to pick up — moving around alone never makes a draft.
        if (timer.current) clearTimeout(timer.current);
        timer.current = null;
        pending.current = null;
        if (onDraft.current) writeMakerDraft(makerDraftStore(), keyRef.current, value, undefined, aside);
        else if (wrote.current) removeMakerDraft(makerDraftStore(), keyRef.current);
        return;
      }
      pending.current = { value, aside };
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, KEEP_WAIT_MS);
      // A maker may report from inside its own state update: the line hides just after, never during that render.
      queueMicrotask(() => setTouched(true));
    },
    [flush],
  );

  // Closing the maker, or the page going away, writes the last change at once.
  useEffect(() => {
    const onHide = () => flush();
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      flush();
    };
  }, [flush]);

  const clear = useCallback(() => {
    done.current = true;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    pending.current = null;
    if (keyRef.current) removeMakerDraft(makerDraftStore(), keyRef.current);
  }, []);

  const startFresh = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    pending.current = null;
    if (keyRef.current) removeMakerDraft(makerDraftStore(), keyRef.current);
    baseline.current = undefined;
    wrote.current = false;
    onDraft.current = false;
    opened.current = null;
    setStored(null);
    setTouched(false);
    setRound((r) => r + 1);
  }, []);

  const restore = <S,>(check: (raw: unknown, aside: unknown) => S | null): S | null => {
    if (stored == null) {
      onDraft.current = false;
      return null;
    }
    if (opened.current?.stored !== stored) {
      let result: S | null = null;
      try {
        result = check(stored.value, stored.aside);
      } catch {
        result = null;
      }
      opened.current = { stored, result };
    }
    const result = opened.current.result as S | null;
    onDraft.current = result != null;
    return result;
  };

  return { round, restore, keep, clear, startFresh, showLine: stored != null && !touched };
}

/** What the line must never cover: the maker's own buttons, tabs, chips and fields. */
const LINE_KEEPS_CLEAR = 'button,a[href],input,select,textarea,[role=button],[role=radio],[role=tab],[role=switch],[role=slider],[role=checkbox]';
/** The gap between the line and what it sits under (px). */
const LINE_GAP = 8;

/**
 * 📱 Where the line sits (px from the top of the screen): just under the maker's own head — the ✕ and the title, however
 * many lines the title takes, notch included — then down past any control it would cover (the stage's 3D button, a
 * shop chip). Phone check, 23 Dec 2026 (390 and 360 wide, the drafts' follow-ups): at a fixed 64 px it covered a
 * two-line head (Shoe at 360, Bag) and the Shoe's 3D button. Null = leave it where the class puts it.
 */
export function makerDraftLineTop(line: HTMLElement): number | null {
  const vw = window.innerWidth, vh = window.innerHeight;
  const hit = document.elementsFromPoint(vw / 2, 4).find((e) => !line.contains(e));
  const head = hit?.closest('[data-rise-head],header');
  if (!head) return null;
  let top = Math.round(head.getBoundingClientRect().bottom) + LINE_GAP;
  const own = line.getBoundingClientRect();
  for (let pass = 0; pass < 4; pass++) {
    let below = -1;
    for (let x = own.left; x <= own.right; x += 8)
      for (let y = top; y <= top + own.height; y += 6)
        for (const e of document.elementsFromPoint(x, y)) {
          if (line.contains(e)) continue;
          const c = e.closest(LINE_KEEPS_CLEAR);
          if (c && !line.contains(c)) below = Math.max(below, c.getBoundingClientRect().bottom);
        }
    if (below < 0) break;
    top = Math.round(below) + LINE_GAP;
  }
  // Never pushed into the lower half: there it would sit over the maker's steps.
  return Math.min(top, Math.round(vh / 2));
}

/**
 * "Picked up where you left off · Start fresh" — a small line over the maker's stage, until the first change. Drawn on
 * <body> above the maker's own layer (the toasts' layer), so every maker shows it in the same place: under its head,
 * clear of its controls (`makerDraftLineTop`).
 */
export function MakerDraftLine({ show, onStartFresh }: { show: boolean; onStartFresh: () => void }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.body), []);
  const lineRef = useRef<HTMLParagraphElement>(null);
  const [top, setTop] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (!show || !host) return;
    const place = () => {
      if (lineRef.current) setTop(makerDraftLineTop(lineRef.current));
    };
    place();
    // Again once the maker has risen and drawn its stage, and on every turn of the phone.
    const later = window.setTimeout(place, 700);
    window.addEventListener('resize', place);
    return () => {
      window.clearTimeout(later);
      window.removeEventListener('resize', place);
    };
  }, [show, host]);
  if (!show || !host) return null;
  return createPortal(
    <div
      className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+64px)] z-[100] flex justify-center pl-[max(0.75rem,var(--sn-safe-l))] pr-[max(0.75rem,var(--sn-safe-r))]"
      style={top == null ? undefined : { top }}
      data-design-draft-line=""
    >
      <p ref={lineRef} role="status" className="pointer-events-auto flex max-w-full items-center gap-1 rounded-full bg-ink px-3 py-1.5 text-sn-sm text-cream shadow-lg">
        <span className="truncate">{MAKER_DRAFT_WORDS.restored}</span>
        <span aria-hidden>·</span>
        <button type="button" onClick={onStartFresh} className="inline-flex min-h-[32px] shrink-0 items-center gap-1 font-semibold underline underline-offset-2" data-design-draft-fresh="">
          <RotateCcw aria-hidden className="h-3.5 w-3.5" />
          {MAKER_DRAFT_WORDS.fresh}
        </button>
      </p>
    </div>,
    host,
  );
}
