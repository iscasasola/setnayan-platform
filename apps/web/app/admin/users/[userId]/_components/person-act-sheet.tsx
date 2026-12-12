'use client';

import { useId, useState } from 'react';
import { AtSign, Merge, Send, ShieldOff, Trash2, X, type LucideIcon } from 'lucide-react';

import { ActionButton, EqualRow } from '@/components/action-button';
import { Sheet } from '@/app/_components/sheet';
import { OTHER_REASON, cleanNewEmail, parseMergeTarget } from '@/lib/admin-help/person';

/**
 * 🧾 THE ONE CONFIRM SHEET for the person record's help acts (owner 11 Dec 2026, ADMIN FIND AND HELP ANYONE; drawing
 * PR #8983, board 2 `record-person.html` — "Change email", "Delete · the existing act on the one confirm sheet").
 * A reason (tapped), what happens, what does not, who is told; a typed word only for the act that cannot be undone
 * (Delete account → ERASE). The main button wakes only when the sheet is complete; the server checks every part
 * again (`lib/admin-help/person.server.ts`, `deleteUser`).
 *
 * Icons travel as keys, not components: this is a client piece drawn by a server page.
 */

const ICONS = { 'at-sign': AtSign, send: Send, 'shield-off': ShieldOff, merge: Merge, trash: Trash2 } satisfies Record<
  string,
  LucideIcon
>;
export type PersonActIcon = keyof typeof ICONS;

export function PersonActSheet(props: {
  action: (formData: FormData) => void | Promise<void>;
  /** The posted `op` (adminFindAndHelp); none for the shipped Delete action. */
  op?: string;
  userId: string;
  trigger: { label: string; icon: PersonActIcon; danger?: boolean };
  title: string;
  /** Who the sheet is about, under the title (the drawing's "Maria Santos"). */
  subject?: string;
  reasons?: readonly string[];
  /** One input: a new email, or the other account (email or S89U ID). */
  field?: { kind: 'email' | 'account'; label: string; name: string };
  typedWord?: string;
  happens: readonly string[];
  doesNot: readonly string[];
  told?: string;
  submit: { label: string; icon: PersonActIcon; danger?: boolean };
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [value, setValue] = useState('');
  const [typed, setTyped] = useState('');
  const titleId = useId();
  const noteId = useId();
  const fieldId = useId();
  const typedId = useId();

  const reasonOk = !props.reasons || (reason !== null && (reason !== OTHER_REASON || note.trim().length >= 3));
  const fieldOk =
    !props.field ||
    (props.field.kind === 'email' ? cleanNewEmail(value) !== null : parseMergeTarget(value) !== null);
  const typedOk = !props.typedWord || typed.trim() === props.typedWord;
  const ready = reasonOk && fieldOk && typedOk;

  const close = () => setOpen(false);
  const TriggerIcon = ICONS[props.trigger.icon];
  const SubmitIcon = ICONS[props.submit.icon];

  return (
    <>
      <ActionButton
        tone={props.trigger.danger ? 'danger' : 'neutral'}
        icon={TriggerIcon}
        label={props.trigger.label}
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      />
      <Sheet open={open} onClose={close} labelledById={titleId} rise>
        <form action={props.action} className="px-4 pb-5 pt-1">
          {props.op ? <input type="hidden" name="op" value={props.op} /> : null}
          <input type="hidden" name="user_id" value={props.userId} />
          <div className="flex items-center gap-2">
            <h2 id={titleId} className="flex-1 text-sn-19 font-extrabold text-ink">
              {props.title}
            </h2>
            <ActionButton tone="neutral" icon={X} label="Close" iconOnly type="button" onClick={close} />
          </div>
          {props.subject ? <p className="text-sn-15 text-ink">{props.subject}</p> : null}

          {props.field ? (
            <div className="mt-3">
              <label htmlFor={fieldId} className="mb-1 block text-sn-13 text-[color:var(--m-slate-2)]">
                {props.field.label}
              </label>
              <input
                id={fieldId}
                name={props.field.name}
                type={props.field.kind === 'email' ? 'email' : 'text'}
                inputMode={props.field.kind === 'email' ? 'email' : 'text'}
                autoComplete="off"
                maxLength={254}
                required
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="input-field w-full"
              />
            </div>
          ) : null}

          {props.reasons ? (
            <fieldset className="mt-3">
              <legend className="mb-1 text-sn-13 text-[color:var(--m-slate-2)]">Reason</legend>
              <div className="flex flex-wrap gap-1.5">
                {props.reasons.map((r) => (
                  <label
                    key={r}
                    className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-ink/[0.05] px-3 text-sn-13 has-[:checked]:bg-ink has-[:checked]:text-cream"
                  >
                    <input
                      type="radio"
                      name="reason"
                      value={r}
                      required
                      className="sr-only"
                      onChange={() => setReason(r)}
                    />
                    {r}
                  </label>
                ))}
              </div>
              {reason === OTHER_REASON ? (
                <div className="mt-2">
                  <label htmlFor={noteId} className="mb-1 block text-sn-13 text-[color:var(--m-slate-2)]">
                    Say why
                  </label>
                  <input
                    id={noteId}
                    name="reason_note"
                    type="text"
                    maxLength={300}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="input-field w-full"
                  />
                </div>
              ) : null}
            </fieldset>
          ) : null}

          <dl className="mt-3 [&>div+div]:border-t [&>div+div]:border-[color:var(--m-line)]">
            <div className="py-2">
              <dt className="text-sn-15 font-semibold text-ink">What happens</dt>
              {props.happens.map((h) => (
                <dd key={h} className="text-sn-13 text-[color:var(--m-slate-2)]">
                  {h}
                </dd>
              ))}
            </div>
            <div className="py-2">
              <dt className="text-sn-15 font-semibold text-ink">What does not</dt>
              {props.doesNot.map((h) => (
                <dd key={h} className="text-sn-13 text-[color:var(--m-slate-2)]">
                  {h}
                </dd>
              ))}
            </div>
            {props.told ? (
              <div className="py-2">
                <dt className="text-sn-15 font-semibold text-ink">Who is told</dt>
                <dd className="text-sn-13 text-[color:var(--m-slate-2)]">{props.told}</dd>
              </div>
            ) : null}
          </dl>

          {props.typedWord ? (
            <div className="mt-3">
              <label htmlFor={typedId} className="mb-1 block text-sn-13 text-[color:var(--m-slate-2)]">
                Type {props.typedWord} to confirm
              </label>
              <input
                id={typedId}
                name="typed"
                type="text"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                className="input-field w-full"
              />
            </div>
          ) : null}

          <EqualRow className="mt-4">
            <ActionButton tone="neutral" icon={X} label="Cancel" type="button" onClick={close} />
            <ActionButton
              tone={props.submit.danger ? 'danger' : 'brand'}
              main
              icon={SubmitIcon}
              label={props.submit.label}
              type="submit"
              disabled={!ready}
            />
          </EqualRow>
          <p className="mt-2 text-sn-12 text-[color:var(--m-slate-2)]">Recorded in the admin log.</p>
        </form>
      </Sheet>
    </>
  );
}
