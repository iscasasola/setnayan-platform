'use client';

/**
 * "Name this device": the first view of the enrol sheet (controller, 13 Dec 2026). Each of an account's
 * authenticators has its own name ("iPhone", "iPad"), so the row can list them apart and Remove the right one.
 * The name is the authenticator's friendly name at the auth server.
 */
import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { TypedRow } from '@/app/_components/form-row';
import { ActionButton } from '@/components/action-button';
import { DEVICE_NAME_MAX, deviceNameProblem, TWO_STEP_WORDS as W } from '@/lib/auth/two-step-words';

export function TwoStepName({
  titleId,
  suggested,
  taken,
  refusal,
  onNext,
}: {
  titleId: string;
  /** A first guess from this device (blank on a computer, or when the guess is already taken). */
  suggested: string;
  /** The names the account already uses. */
  taken: readonly string[];
  /** The auth server's own answer from the last try ("already one with that name"), if any. */
  refusal: string | null;
  onNext: (name: string) => void;
}) {
  const [name, setName] = useState(suggested);
  const problem = deviceNameProblem(name, taken);
  return (
    <div className="space-y-sn-4 p-sn-4" data-two-step-name="">
      <div>
        <h2 id={titleId} className="text-sn-xl font-semibold text-ink">
          {W.nameTitle}
        </h2>
        <p className="mt-sn-1 text-sn-md text-ink/70">{W.nameLead}</p>
      </div>
      <TypedRow
        name={W.nameLabel}
        value={name}
        required
        boxed
        empty={W.nameEmpty}
        maxLength={DEVICE_NAME_MAX}
        check={(t) => deviceNameProblem(t, taken)}
        onType={(t) => setName(t)}
        onKeep={(t) => setName(t)}
      />
      {refusal ? (
        <p role="alert" className="text-sn-md text-danger-700">
          {refusal}
        </p>
      ) : null}
      <ActionButton
        type="button"
        tone="brand"
        main
        icon={ArrowRight}
        label={W.nameNext}
        waiting={problem !== null}
        className="w-full"
        onClick={() => {
          if (problem === null) onNext(name.trim());
        }}
      />
    </div>
  );
}
