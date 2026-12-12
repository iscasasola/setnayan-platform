'use client';

import { useState } from 'react';
import { useFormStatus } from 'react-dom';
import { ShieldOff } from 'lucide-react';
import { TypedRow } from '@/app/_components/form-row';
import { ActionButton } from '@/components/action-button';
import { TWO_STEP_RESET_REASON_MIN as RESET_REASON_MIN } from '@/lib/two-admin-promise';

/**
 * The inside of Admin › Accounts › the person ⋯ › Reset two-step sign-in (plan #8879 § 4.1, Q6): what the admin
 * checked, posted as `reason`, and the one button. It sits inside the surface's `ConfirmForm`, which asks first.
 */
export function ResetTwoStepFields() {
  const [reason, setReason] = useState('');
  const { pending } = useFormStatus();
  return (
    <>
      <TypedRow
        name="What you checked"
        value={reason}
        required
        boxed
        empty="Write what you checked"
        maxLength={500}
        check={(t) => (t.trim().length < RESET_REASON_MIN ? `Write at least ${RESET_REASON_MIN} characters: it goes in the Admin log.` : null)}
        onKeep={(t) => setReason(t)}
        fieldName="reason"
      />
      <ActionButton
        type="submit"
        tone="danger"
        quiet
        icon={ShieldOff}
        label="Reset two-step sign-in"
        busy={pending ? 'Resetting…' : null}
        title="Remove their authenticator after a lost phone. Audit-logged; an admin's reset takes two admins."
      />
    </>
  );
}
