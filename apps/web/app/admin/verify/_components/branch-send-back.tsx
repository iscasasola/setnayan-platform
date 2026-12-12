'use client';

import { useState } from 'react';
import { Undo2 } from 'lucide-react';

import { FormRows, TypedRow, nudgeFormRows } from '@/app/_components/form-row';
import { ActionButton } from '@/components/action-button';
import { BRANCH_REVIEW_REASON_MAX } from '@/lib/vendor-branch-papers';
import { rejectApplication } from '../actions';

/**
 * 🏬 Send a branch request back: the reason (the ONE field template, `TypedRow`, posting `reason`) and the button. A
 * missing reason shakes into view and nothing is sent; `decideBranchRequest` checks it again.
 */
export function BranchSendBack({ branchId }: { branchId: string }) {
  const [reason, setReason] = useState('');
  return (
    <form
      action={rejectApplication}
      className="mt-2 space-y-2"
      onSubmit={(event) => {
        if (nudgeFormRows(event.currentTarget) > 0) event.preventDefault();
      }}
    >
      <input type="hidden" name="branch_id" value={branchId} />
      <FormRows width="wide">
        <TypedRow
          name="What should they fix?"
          value={reason}
          required
          long
          boxed
          empty="Write the reason"
          placeholder="The supplier reads this word for word."
          maxLength={BRANCH_REVIEW_REASON_MAX}
          fieldName="reason"
          onKeep={(t) => setReason(t)}
          data={`branch-reason-${branchId}`}
        />
      </FormRows>
      <ActionButton tone="danger" type="submit" icon={<Undo2 aria-hidden strokeWidth={1.9} />} label="Send back" />
    </form>
  );
}
