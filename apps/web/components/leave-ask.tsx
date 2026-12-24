'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Pencil, Trash2, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { Sheet } from '@/app/_components/sheet';
import { goOnceLayerCloses } from '@/lib/use-back-closes';

/**
 * ✕ LEAVING A MAKER WITH CHANGES NOT SAVED: the ONE piece (owner, 10 Dec 2026: "on seats and event hub maker. they
 * should have the same concept"; "done and the back has the question"; "maybe an X button instead of back button? Done
 * will not leave the screen?"). Used by the seat plan now; the Event Hub maker takes it unchanged.
 *
 *   · `useLeaveAsk({ dirty, onSave, onDiscard })` — `ask(go)` goes at once when nothing is unsaved, else holds `go` and
 *     opens the question. With `links`, a press on a link to another page of the app asks first too (same-page links,
 *     a new tab and a download go at once).
 *   · `<LeaveClose>` — the X beside Done: the way out of the maker. Done saves and STAYS; X leaves.
 *   · `<LeaveAskSheet>` — "Save your 3 changes?" · Save · Discard · Keep editing. Those words, never "Cancel"
 *     (owner, 10 Dec 2026). Save runs `onSave(go)`: the maker saves, then goes on with `go` (or stays, saying why, when the
 *     save fails). Discard runs `onDiscard(go)`: the maker drops its changes, then goes.
 *
 * `ctx` is the maker's own note about where it is going (the seat plan: whether it stays mounted), handed back to it.
 * 🔒 lib/leave-ask-is-one-piece.test.ts · seating/_components/a-seat-change-writes-nothing-before-done.test.ts
 */
export type LeaveAsk<C> = {
  /** Go now (nothing unsaved: returns false), or ask first (returns true). */
  ask: (go: () => void, ctx?: C) => boolean;
  /** The question is open. */
  open: boolean;
  save: () => void;
  discard: () => void;
  keep: () => void;
};

export function useLeaveAsk<C = undefined>(opts: {
  dirty: boolean;
  onSave: (go: () => void, ctx: C | undefined) => void;
  onDiscard: (go: () => void, ctx: C | undefined) => void;
  /** Ask before a link to another page of the app is followed. */
  links?: boolean;
}): LeaveAsk<C> {
  const router = useRouter();
  const [held, setHeld] = useState<{ go: () => void; ctx: C | undefined } | null>(null);
  const latest = useRef(opts);
  latest.current = opts;
  const ask = useCallback((go: () => void, ctx?: C) => {
    if (!latest.current.dirty) return false;
    setHeld({ go, ctx });
    return true;
  }, []);
  const links = opts.links === true;
  useEffect(() => {
    if (!links) return;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      const to = url.pathname + url.search + url.hash;
      if (ask(() => router.push(to))) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [links, ask, router]);
  return {
    ask,
    open: held !== null,
    save: () => {
      const h = held;
      setHeld(null);
      if (h) latest.current.onSave(() => goOnceLayerCloses(h.go), h.ctx);
    },
    discard: () => {
      const h = held;
      setHeld(null);
      if (h) latest.current.onDiscard(() => goOnceLayerCloses(h.go), h.ctx);
    },
    keep: () => setHeld(null),
  };
}

/** The X beside Done: the maker's way out. With changes not saved it asks first (the caller's `onClick` asks). */
export function LeaveClose({ onClick, label = 'Close' }: { onClick: () => void; label?: string }) {
  return <ActionButton tone="neutral" quiet iconOnly icon={X} label={label} onClick={onClick} data-leave-close="" />;
}

/** The question: "Save your N changes?" · Save · Discard · Keep editing. */
export function LeaveAskSheet<C>({ leave, title, line, saving = false }: { leave: LeaveAsk<C>; title: string; line: string; saving?: boolean }) {
  if (!leave.open) return null;
  return (
    <Sheet open onClose={leave.keep} labelledById="leave-ask-title" rise>
      <div className="flex min-w-0 flex-col gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4" data-leave-ask="">
        <h2 id="leave-ask-title" className="pr-10 text-sn-xl font-semibold leading-snug text-ink">
          {title}
        </h2>
        <p className="text-sn-base text-ink/70">{line}</p>
        <div className="flex flex-col gap-2 pt-1">
          <div className="flex justify-end gap-2">
            <ActionButton tone="danger" icon={Trash2} label="Discard" onClick={leave.discard} data-leave-discard="" />
            <ActionButton tone="brand" main icon={Check} label="Save" waiting={saving} onClick={leave.save} data-leave-save="" />
          </div>
          <ActionButton tone="neutral" quiet icon={Pencil} label="Keep editing" onClick={leave.keep} className="w-full" data-leave-keep="" />
        </div>
      </div>
    </Sheet>
  );
}
