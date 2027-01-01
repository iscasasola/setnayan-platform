'use client';

import { useState } from 'react';
import { FormRows, TypedRow } from '@/app/_components/form-row';

/** ✍️ A coordinator added by hand has no email on the booking, so the hosts type it on the invitation (walk, 1 Jan 2027). */
export function CoordinatorEmailRow() {
  const [email, setEmail] = useState('');
  return (
    <div className="w-full">
      <FormRows width="narrow" data="coordinator-email">
        <TypedRow
          name="Their email"
          value={email}
          required
          maxLength={200}
          inputMode="email"
          autoCapitalize="off"
          fieldName="invitation_email"
          placeholder="name@example.com"
          check={(t) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t.trim()) ? null : 'Enter a valid email address.')}
          onKeep={(t) => setEmail(t.trim())}
          note="They accept signed in with this email"
        />
      </FormRows>
    </div>
  );
}
