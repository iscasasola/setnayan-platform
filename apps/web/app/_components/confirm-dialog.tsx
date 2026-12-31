'use client';

import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode, type SVGProps } from 'react';
import { createPortal } from 'react-dom';
import { Check, Trash2, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { useBackCloses } from '@/lib/use-back-closes';

/**
 * Modal confirmation dialog backed by the HTML5 `<dialog>` element so the
 * browser handles focus trap, ESC key, ARIA `role="dialog"` semantics, and
 * inert-background scrolling natively. Replaces 18 native `window.confirm()`
 * + `window.alert()` callsites flagged by the pre-pilot audit 2026-05-30
 * which violated brand voice + blocked UI on the synchronous OS dialog.
 *
 * Two surfaces:
 *
 *   1. `<ConfirmDialog>` — presentational component. Caller owns the `open`
 *      flag + onConfirm / onCancel handlers. Use when the caller already has
 *      a state machine that knows when the dialog should be visible.
 *
 *   2. `useConfirm()` — hook that returns `{ confirm, dialog }` where
 *      `confirm()` returns a `Promise<boolean>` so callsites can write
 *      `if (!(await confirm({ title, body }))) return;` and the dialog
 *      element renders inline via `{dialog}`. Use when the caller wants
 *      window.confirm() ergonomics without the OS modal.
 *
 * Brand voice locks per [[feedback_setnayan_no_dev_text_post_launch]]:
 *   • `title` reads as a polite question or statement (e.g., "Retire this
 *      asset?", "Delete entirely?", "Remove this row?"). Avoid uppercase
 *      "DELETE" / "CONFIRM" labels.
 *   • `body` carries the consequence + reversibility info in 1-2 sentences.
 *   • `destructive` draws the answer in the danger tone (red, with a bin)
 *      so a delete looks different from a save — the approved confirm box
 *      (INTERACTION_RULES § 9, kind 12), its buttons the one ActionButton.
 */

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  body: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  /**
   * ⚖ ONE ROW, EQUAL WIDTHS, THE ANSWER FIRST (owner, 9 Nov — Build 3's "Leave · Not now" / "Join chat · Not now"):
   * the two answers share the row half and half, the answer on the left. Absent → the box is exactly as it was.
   */
  equalRow?: boolean;
  /** The answer's icon, when the default bin / tick would say the wrong thing (a door out, a door back in). */
  confirmIcon?: ComponentType<SVGProps<SVGSVGElement> & { strokeWidth?: number | string }>;
  /**
   * ⏳ THE ANSWER IS WORKING (owner 3 Dec 2026, "Leave this event?": pressed → "Leaving…" and one line under the row
   * saying what is loading). While set, the answer stays pressed with this word (`ActionButton busy`), "Not now" waits,
   * and `busyLine` is said under the row. Absent → the box is exactly as it was.
   */
  busy?: string | null;
  busyLine?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  equalRow = false,
  confirmIcon,
  busy = null,
  busyLine = null,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  /* 🔙 THE PHONE'S BACK ANSWERS "NOT NOW" (QA 15 Dec 2026, PR #9106: Back left the page from under the box). One
     history entry of our own (`useBackCloses`), stacked `over` the sheet the box was asked from, so Back closes the box
     and leaves the sheet up. Every answer leaves THROUGH that entry first: the step back lands, and only then is the
     answer given — an answer that navigates or runs a server action (ConfirmForm, `useConfirm`) must not be overtaken
     by the step back's popstate, which Next treats as a navigation and which would drop it. While the answer is
     working (`busy`), Back does nothing. */
  const answer = useRef<'yes' | 'no'>('no');
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const onConfirmRef = useRef(onConfirm);
  onConfirmRef.current = onConfirm;
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;
  const viaBack = useBackCloses(
    open,
    () => {
      const said = answer.current;
      answer.current = 'no';
      if (said === 'yes') window.setTimeout(() => onConfirmRef.current(), 0);
      else if (!busyRef.current) onCancelRef.current();
    },
    { over: true },
  );
  const confirm = useCallback(() => {
    answer.current = 'yes';
    viaBack();
  }, [viaBack]);
  const cancel = useCallback(() => {
    answer.current = 'no';
    viaBack();
  }, [viaBack]);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open, mounted]);

  // Native `<dialog>` fires a `close` event on ESC. Route it through onCancel
  // so callers always observe dismissal regardless of how the user closed it.
  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    function handleClose() {
      if (open) cancel();
    }
    el.addEventListener('close', handleClose);
    return () => el.removeEventListener('close', handleClose);
  }, [open, cancel]);

  // Portal to document.body so the <dialog> element doesn't become an
  // invalid HTML child of whatever React tree node holds it (e.g., a `<ul>`
  // that only allows `<li>` children, or a `<table>` body). The dialog's
  // top-layer rendering via `showModal()` is unaffected by DOM position,
  // but the element-in-tree IS a violation if mounted as a sibling of a
  // restricted parent's only-allowed child type.
  // THE CONFIRM BOX of the approved templates (INTERACTION_RULES § 9, kind 12
  // "Messages"; gallery § 12, owner 2026-10-08): centred, the rest of the screen
  // DARK AND BLURRED (black, never `ink` — ink turns light in dark mode), a tap
  // on the dark closes it as "keep" (never as the destructive answer), and its
  // two answers are the one action-button source: the safe one grey, the answer
  // filled — red for a delete, the app's accent otherwise. In dark the box is the
  // approved card (`dark:bg-raised`, the template's `--surf`), lifted off the page.
  const node = (
    <dialog
      ref={dialogRef}
      data-confirm-box=""
      className="m-auto w-[min(340px,calc(100vw-48px))] rounded-2xl border-0 bg-cream p-0 text-ink dark:bg-raised shadow-[0_24px_60px_-20px_rgba(0,0,0,.5)] backdrop:bg-black/50 backdrop:backdrop-blur-sm"
      onKeyDown={(e) => {
        // Escape answers the question alone: what asked it (a row being typed in, a menu) keeps standing.
        if (e.key === 'Escape') e.stopPropagation();
      }}
      onClick={(e) => {
        // Backdrop click closes — the dialog element itself has the click
        // target equal to the currentTarget only when the user clicked
        // outside the inner content area (the backdrop).
        if (e.target === e.currentTarget) cancel();
      }}
    >
      <div className="px-5 pb-4 pt-[22px] text-center">
        <h3 className="text-[17px] font-semibold leading-snug text-ink">{title}</h3>
        <div className="mt-2 text-[14.5px] leading-normal text-ink/70">{body}</div>
        {equalRow ? (
          <div className="mt-5 grid grid-cols-2 gap-2" data-confirm-equal-row="">
            <ActionButton
              tone={destructive ? 'danger' : 'brand'}
              main
              icon={confirmIcon ?? (destructive ? Trash2 : Check)}
              label={confirmLabel}
              onClick={confirm}
              busy={busy}
              className="w-full"
            />
            <ActionButton tone="neutral" icon={X} label={cancelLabel} onClick={cancel} disabled={Boolean(busy)} className="w-full" />
          </div>
        ) : (
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <ActionButton tone="neutral" icon={X} label={cancelLabel} onClick={cancel} />
            <ActionButton
              tone={destructive ? 'danger' : 'brand'}
              main
              icon={confirmIcon ?? (destructive ? Trash2 : Check)}
              label={confirmLabel}
              onClick={confirm}
            />
          </div>
        )}
        {busyLine ? (
          <p className="mt-2.5 text-sn-md font-medium text-ink/70" aria-live="polite" data-confirm-busy-line="">
            {busyLine}
          </p>
        ) : null}
      </div>
    </dialog>
  );

  // Only render the portal once MOUNTED. The SSR pass draws nothing, and so must the hydration pass: a
  // `typeof document` check is true in the browser's FIRST render, so the client drew a <dialog> where the server
  // drew nothing — a hydration error on every screen that calls useConfirm (measured in /dev/suppliers-lab,
  // 2026-10-12: React then regenerated the whole tree on the client).
  if (!mounted) return null;
  return createPortal(node, document.body);
}

type ConfirmOptions = {
  title: string;
  body: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  confirmIcon?: ConfirmDialogProps['confirmIcon'];
};

type ConfirmState = ConfirmOptions & {
  open: boolean;
  resolve?: (ok: boolean) => void;
};

const CLOSED: ConfirmState = { open: false, title: '', body: '' };

/**
 * React hook returning `{ confirm, dialog }`.
 *
 *   const { confirm, dialog } = useConfirm();
 *
 *   async function handleDelete() {
 *     if (!(await confirm({
 *       title: 'Delete entirely?',
 *       body: 'This removes the row and its history.',
 *       destructive: true,
 *       confirmLabel: 'Delete',
 *     }))) return;
 *     await deleteIt();
 *   }
 *
 *   return (
 *     <>
 *       {dialog}
 *       <button onClick={handleDelete}>Delete</button>
 *     </>
 *   );
 *
 * The dialog must be rendered somewhere in the tree (typically just before
 * the trigger button) for the modal to appear when `confirm()` is called.
 */
export function useConfirm() {
  const [state, setState] = useState<ConfirmState>(CLOSED);

  const confirm = useCallback((opts: ConfirmOptions): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      setState({ ...opts, open: true, resolve });
    });
  }, []);

  const onConfirm = useCallback(() => {
    state.resolve?.(true);
    setState(CLOSED);
  }, [state]);

  const onCancel = useCallback(() => {
    state.resolve?.(false);
    setState(CLOSED);
  }, [state]);

  const dialog = (
    <ConfirmDialog
      open={state.open}
      title={state.title}
      body={state.body}
      confirmLabel={state.confirmLabel}
      cancelLabel={state.cancelLabel}
      destructive={state.destructive}
      confirmIcon={state.confirmIcon}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );

  return { confirm, dialog };
}
