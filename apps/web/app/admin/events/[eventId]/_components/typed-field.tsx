'use client';

import { useState } from 'react';

import { FormRows, TypedRow } from '@/app/_components/form-row';

/**
 * One typed field of the event record's confirm sheets, on the house Field template (`TypedRow`, posting under
 * `fieldName` — a hidden input carries the kept words, exactly as the raw box did). The same shape as the supplier
 * record's `Typed` (`app/admin/vendors/[vendorProfileId]/_components/shop-action-sheets.tsx`). A client piece, so the
 * server page can draw it inside an `ActSheet`; the server checks every value again.
 */
export function TypedField({
  label,
  fieldName,
  initial = '',
  long = false,
  maxLength = 300,
  required = false,
  placeholder,
  rule,
}: {
  label: string;
  fieldName: string;
  initial?: string;
  long?: boolean;
  maxLength?: number;
  required?: boolean;
  placeholder?: string;
  /** A rule the words must meet before they are kept (a function cannot cross from the server page, so it is named). */
  rule?: 'slug';
}) {
  const [value, setValue] = useState(initial);
  return (
    <FormRows width="wide">
      <TypedRow
        name={label}
        value={value}
        boxed
        long={long}
        maxLength={maxLength}
        required={required}
        check={rule === 'slug' ? slugProblem : null}
        empty="Add"
        placeholder={placeholder}
        fieldName={fieldName}
        onKeep={(t) => {
          setValue(t);
        }}
        data={`help-${fieldName}`}
      />
    </FormRows>
  );
}

/** The event address rule the server applies too (`[a-z0-9-]{3,32}`). */
function slugProblem(text: string): string | null {
  return /^[a-z0-9-]{3,32}$/.test(text) ? null : '3 to 32 lowercase letters, numbers or dashes';
}
