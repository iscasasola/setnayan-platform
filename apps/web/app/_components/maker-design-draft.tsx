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
 *
 * 🔒 lib/maker-design-drafts-are-kept-until-sent.test.ts
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw } from 'lucide-react';
import type { MakerKey } from '@/lib/makers';
import { MAKER_DRAFT_WORDS, makerDraftKey, makerDraftStore, readMakerDraft, removeMakerDraft, writeMakerDraft } from '@/lib/maker-design-draft';

/** How long a change waits before it is written (a slider drag writes once, not on every step). */
const KEEP_WAIT_MS = 400;

export type MakerDraft<T> = {
  /** Bumped by Start fresh: key the designer on it. */
  round: number;
  /** The stored draft, through the maker's own check; null = none (or it no longer fits the shop's offer). */
  restore: <S>(check: (raw: unknown) => S | null) => S | null;
  /** Every change of the design. Stable. */
  keep: (value: T) => void;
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
  const [stored, setStored] = useState<unknown | null>(() => (key ? readMakerDraft(makerDraftStore(), key) : null));
  const [round, setRound] = useState(0);
  const [touched, setTouched] = useState(false);
  const opened = useRef<{ stored: unknown; result: unknown } | null>(null);
  const onDraft = useRef(false);
  const baseline = useRef<string | undefined>(undefined);
  const wrote = useRef(false);
  const done = useRef(false);
  const pending = useRef<{ value: T } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const p = pending.current;
    pending.current = null;
    if (!p || done.current || !keyRef.current) return;
    if (writeMakerDraft(makerDraftStore(), keyRef.current, p.value)) wrote.current = true;
  }, []);

  const keep = useCallback(
    (value: T) => {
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
        // Back to the design it opened with: a restored draft stays as it was; a fresh one has nothing to pick up.
        if (timer.current) clearTimeout(timer.current);
        timer.current = null;
        pending.current = null;
        if (wrote.current) {
          if (onDraft.current) writeMakerDraft(makerDraftStore(), keyRef.current, value);
          else removeMakerDraft(makerDraftStore(), keyRef.current);
        }
        return;
      }
      pending.current = { value };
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

  const restore = <S,>(check: (raw: unknown) => S | null): S | null => {
    if (stored == null) {
      onDraft.current = false;
      return null;
    }
    if (opened.current?.stored !== stored) {
      let result: S | null = null;
      try {
        result = check(stored);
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

/**
 * "Picked up where you left off · Start fresh" — a small line over the maker's stage, until the first change. Drawn on
 * <body> above the maker's own layer (the toasts' layer), so every maker shows it in the same place.
 */
export function MakerDraftLine({ show, onStartFresh }: { show: boolean; onStartFresh: () => void }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.body), []);
  if (!show || !host) return null;
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+64px)] z-[100] flex justify-center pl-[max(0.75rem,var(--sn-safe-l))] pr-[max(0.75rem,var(--sn-safe-r))]" data-design-draft-line="">
      <p role="status" className="pointer-events-auto flex max-w-full items-center gap-1 rounded-full bg-ink px-3 py-1.5 text-sn-sm text-cream shadow-lg">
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
