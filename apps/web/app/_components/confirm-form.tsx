'use client';

import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ConfirmDialog } from './confirm-dialog';
import { NotThroughForm } from '@/app/vendor-dashboard/_components/not-through-form';

type Props = {
  action: (formData: FormData) => void | Promise<void>;
  /**
   * Dialog body. A plain string is the common case; pass a `ReactNode` when the
   * confirmation needs structure — a before/after diff, a post preview, the
   * channels a publish will hit. Rendered into `<ConfirmDialog body>`.
   */
  message: ReactNode;
  /**
   * Optional dialog title. Defaults to "Confirm action". Pass a more specific
   * verb-phrase ("Retire this asset?", "Delete entirely?") so the dialog
   * reads as a polite question per [[feedback_setnayan_no_dev_text_post_launch]].
   */
  title?: string;
  /** Custom confirm-button label. Defaults to "Confirm". */
  confirmLabel?: string;
  /** When true (default), the confirm button uses the destructive tint. */
  destructive?: boolean;
  className?: string;
  /**
   * Optional `id` for the internal `<form>`, enabling the EXTERNAL-TRIGGER
   * pattern: render the ConfirmForm as a SIBLING of another form (children =
   * just its hidden inputs, `className="hidden"`) and put the visible trigger
   * wherever it belongs as `<button type="submit" form={formId}>`. HTML's
   * form-attribute association submits THIS form from anywhere in the page.
   *
   * ⚠ NEVER nest a ConfirmForm inside another `<form>` — nested form tags are
   * invalid HTML: the browser drops the inner start tag and hoists this form's
   * `$ACTION_ID_` hidden input into the OUTER form, so a no-JS / pre-hydration
   * submit of the outer form dispatches THIS action instead of its own
   * (react-server-dom-webpack's decodeAction takes the LAST action id). With a
   * destructive action that means e.g. "Save" silently deleting the record.
   * Use this prop + an external trigger button instead.
   */
  formId?: string;
  /**
   * A form with several submit buttons, only one of which is destructive ("Hide listing" beside "Dismiss"): the button
   * whose `value` is this asks, every other one goes straight through. The confirmed press posts the same button.
   */
  askOnValue?: string;
  /** Runs on the CONFIRMED submit instead of letting the browser post it (`StayConfirmForm` saves it in place). */
  onConfirmedSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  /** Extra attributes for the `<form>` (`data-stay`, `aria-busy`). */
  formProps?: { 'data-stay'?: string; 'aria-busy'?: boolean };
  children: ReactNode;
};

/**
 * Tiny client wrapper that opens an in-app confirm dialog before letting the
 * form submit reach the server action. Cancel = preventDefault, no submit.
 * Use for destructive actions that should never fire on accidental click.
 *
 * Upgraded 2026-05-30 (pre-pilot audit cleanup) from the prior `window.confirm()`
 * implementation. The native OS dialog blocked UI synchronously, didn't match
 * Setnayan brand voice, and was flagged 18× across the audit. The shared
 * `<ConfirmDialog>` honors focus trap + ESC + brand voice + Clean Editorial
 * palette via the HTML5 `<dialog>` primitive.
 *
 * Confirmation flow: the first submit is intercepted + opens the dialog. On
 * confirm we set a `hasConfirmed` ref and call `requestSubmit()` which
 * re-fires submit — this time the handler observes the ref + lets the form
 * pass through to React's server-action pipeline so `useFormStatus()`,
 * pending state, and revalidation all behave as if the user clicked Submit
 * directly.
 */
export function ConfirmForm({
  action,
  message,
  title,
  confirmLabel,
  destructive,
  className,
  formId,
  askOnValue,
  onConfirmedSubmit,
  formProps,
  children,
}: Props) {
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  // A ref (not state) so the second submit fires SYNCHRONOUSLY in the same
  // tick as the requestSubmit() call — a state update wouldn't have flushed
  // yet by the time the onSubmit handler re-runs.
  const hasConfirmedRef = useRef(false);
  /** The button that was pressed: the confirmed submit posts its name and value again. */
  const pressedRef = useRef<HTMLButtonElement | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (hasConfirmedRef.current) {
      // Second submit triggered by requestSubmit() after dialog confirm.
      // Let the form go through React's server-action pipeline as normal.
      hasConfirmedRef.current = false;
      onConfirmedSubmit?.(event);
      return;
    }
    const pressed = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    if (askOnValue !== undefined && pressed?.value !== askOnValue) return;
    pressedRef.current = pressed;
    event.preventDefault();
    setOpen(true);
  }

  function handleConfirm() {
    setOpen(false);
    hasConfirmedRef.current = true;
    // Defer to next tick so React processes the setOpen(false) state update
    // + the dialog close before we re-fire the form submit.
    queueMicrotask(() => {
      const pressed = pressedRef.current;
      formRef.current?.requestSubmit(askOnValue !== undefined && pressed?.isConnected ? pressed : undefined);
    });
  }

  function handleCancel() {
    setOpen(false);
  }

  return (
    <>
      <NotThroughForm ref={formRef} id={formId} action={action} onSubmit={handleSubmit} className={className} {...formProps}>
        {children}
      </NotThroughForm>
      <ConfirmDialog
        open={open}
        title={title ?? 'Confirm action'}
        body={message}
        confirmLabel={confirmLabel ?? 'Confirm'}
        destructive={destructive ?? true}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    </>
  );
}
