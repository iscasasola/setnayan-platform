'use client';

import { useState } from 'react';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';

const MAIN = 'main';

/**
 * 📍 THE CARD'S BRANCH — the house dropdown (`PickMenu`) in place of a raw <select>, posting the SAME `branch_id` field
 * through a hidden input (the `DeclineReasonFields` pattern): '' = Main (no branch). The value the card already holds
 * stays on the list even when its branch is no longer paid for (marked "not active"), so saving an unrelated field never
 * moves the card in silence; the server refuses that branch for any card not already on it.
 */
export function BranchPick({
  id,
  branches,
  defaultValue,
  inactiveOption = null,
}: {
  id: string;
  branches: readonly { branch_id: string; branch_label: string }[];
  defaultValue: string;
  inactiveOption?: { branch_id: string; branch_label: string } | null;
}) {
  const [value, setValue] = useState(defaultValue || MAIN);
  const options = [
    { key: MAIN, label: 'Main (no branch)' },
    ...branches.map((b) => ({ key: b.branch_id, label: b.branch_label })),
    ...(inactiveOption ? [{ key: inactiveOption.branch_id, label: `${inactiveOption.branch_label} (not active)` }] : []),
  ];
  return (
    <>
      <input type="hidden" id={id} name="branch_id" value={value === MAIN ? '' : value} />
      <PickMenu label="Branch" value={value} options={options} onPick={setValue} dataAttr="data-card-branch" className="min-h-11 w-full" />
    </>
  );
}
