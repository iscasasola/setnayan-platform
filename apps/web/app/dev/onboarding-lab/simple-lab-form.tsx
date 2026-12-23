'use client';

/** The Get-together's real form over a pretend save: nothing is created. `save` picks how the save answers. */
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { SimpleForm } from '@/app/onboarding/simple/_components/simple-form';

export function SimpleLabForm({ save, owner, refused, children }: { save: string; owner: string; refused: boolean; children: ReactNode }) {
  return (
    <SimpleForm
      owner={owner}
      refused={refused}
      className="space-y-6"
      action={async () => {
        await new Promise((r) => setTimeout(r, 300));
        if (save === 'broken') throw new Error('The connection dropped (lab).');
        redirect(save === 'refused' ? '/dev/onboarding-lab?type=simple_event&services=1&error=create_failed' : '/dev/onboarding-lab?type=hangout');
      }}
    >
      {children}
    </SimpleForm>
  );
}
