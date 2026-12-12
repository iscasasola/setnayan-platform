'use client';

import { useId, useState, type ReactElement, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Sheet } from '@/app/_components/sheet';
import { ActionButton } from '@/components/action-button';
import type { ActionTone } from '@/components/action-button-class';

/**
 * 🧰 THE ONE CONFIRM SHEET of the event record's help acts (house look: reason · what happens · what does not · who is
 * told). A button opens it; the sheet holds ONE form that posts to the action it is given (`adminFindAndHelp`, or
 * `deleteEvent` for the Danger fold). The reason is TAPPED from the act's own list — the first is picked, so a
 * reason always goes — and "Other" takes a short note. The server checks the reason again (`eventActReason`).
 *
 * The fields the act needs (a new address, a reply, the typed event name) come in as `children`, drawn by the page.
 */
export function ActSheet({
  action,
  label,
  tone,
  icon,
  title,
  hidden,
  reasons,
  happens,
  notChanged,
  told,
  submitLabel,
  submitTone,
  submitIcon,
  children,
}: {
  action: (formData: FormData) => void | Promise<void>;
  /** The button that opens the sheet. */
  label: string;
  tone: ActionTone;
  icon: ReactElement;
  /** The sheet's question ("Change this event's address?"). */
  title: string;
  /** Hidden fields: `op`, `event_id`, `guest_id`, … */
  hidden: Record<string, string>;
  /** Tapped reasons; empty = the act asks for none. */
  reasons: readonly string[];
  happens: readonly string[];
  notChanged: readonly string[];
  /** Who is told, in one line ("Both hosts get one email."). */
  told: string;
  submitLabel: string;
  submitTone: ActionTone;
  submitIcon: ReactElement;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const headingId = useId();
  const noteId = useId();
  return (
    <>
      <ActionButton tone={tone} icon={icon} label={label} type="button" onClick={() => setOpen(true)} />
      <Sheet open={open} onClose={() => setOpen(false)} labelledById={headingId} rise>
        <form action={action} className="flex flex-col gap-4 p-4">
          <h2 id={headingId} className="text-sn-xl font-semibold text-ink">
            {title}
          </h2>
          {Object.entries(hidden).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          {children}
          {reasons.length > 0 ? (
            <fieldset className="flex flex-col">
              <legend className="pb-1 text-sn-md text-ink/70">Why</legend>
              {reasons.map((r, i) => (
                <label key={r} className="flex min-h-11 items-center gap-2 text-sn-base text-ink">
                  <input type="radio" name="reason" value={r} defaultChecked={i === 0} />
                  {r}
                </label>
              ))}
              <label htmlFor={noteId} className="pt-1 text-sn-md text-ink/70">
                Note, if you picked Other
              </label>
              <input id={noteId} name="reason_note" className="input-field mt-1" maxLength={200} autoComplete="off" />
            </fieldset>
          ) : null}
          <dl className="flex flex-col gap-2 text-sn-md">
            {happens.length > 0 ? (
              <div>
                <dt className="font-semibold text-ink">What happens</dt>
                {happens.map((w) => (
                  <dd key={w} className="text-ink/80">
                    {w}
                  </dd>
                ))}
              </div>
            ) : null}
            {notChanged.length > 0 ? (
              <div>
                <dt className="font-semibold text-ink">What does not change</dt>
                {notChanged.map((w) => (
                  <dd key={w} className="text-ink/80">
                    {w}
                  </dd>
                ))}
              </div>
            ) : null}
            <div>
              <dt className="font-semibold text-ink">Who is told</dt>
              <dd className="text-ink/80">{told}</dd>
            </div>
          </dl>
          <div className="flex flex-wrap justify-end gap-2">
            <ActionButton tone="neutral" quiet icon={X} label="Cancel" type="button" onClick={() => setOpen(false)} />
            {/* A danger act is a danger-toned word, never filled (house look). */}
            <ActionButton tone={submitTone} main={submitTone !== 'danger'} icon={submitIcon} label={submitLabel} type="submit" />
          </div>
          <p className="text-sn-sm text-ink/60">Recorded in the admin audit log.</p>
        </form>
      </Sheet>
    </>
  );
}
