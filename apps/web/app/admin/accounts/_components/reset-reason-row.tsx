'use client';

import { useState } from 'react';
import { TypedRow } from '@/app/_components/form-row';
import { TWO_STEP_RESET_REASON_MIN as RESET_REASON_MIN } from '@/lib/two-admin-promise';

/** The reason above "Reset two-step sign-in" (plan #8879 § 4.1, Q6): what the admin checked, posted as `reason`. */

export function ResetReasonRow() {
  const [reason, setReason] = useState('');
  return (
    <TypedRow
      name="What you checked"
      value={reason}
      required
      boxed
      empty="Write what you checked"
      placeholder="e.g. the ID on file matches"
      maxLength={500}
      check={(t) => (t.trim().length < RESET_REASON_MIN ? `Write at least ${RESET_REASON_MIN} characters: it goes in the Admin log.` : null)}
      onKeep={(t) => setReason(t)}
      fieldName="reason"
    />
  );
}
