/**
 * 🧭 ONE OF THREE EQUAL TILES — the Event Hub's day row, My seat · Directions · E-Gifts (the day template,
 * owner-approved 8 Dec 2026, PR #8894 PLAN §2): an icon over a word (three abreast leave ~109 px each at 375 px — a
 * word beside its icon was cut), 56 px tall, quiet (neutral) so Show my QR stays
 * the one main button. The row's other two tiles wear this same class (`day-quick-row.tsx`).
 *
 * A plain module, not the client Directions file: a server component that took this string from a 'use client'
 * module got a client-reference proxy instead of the class (#8907 review 2; `a-server-file-never-takes-a-value-
 * from-a-client-module.test.ts`).
 */
export const DAY_ROW_TILE =
  'flex min-h-14 min-w-0 flex-1 basis-0 flex-col items-center justify-center gap-1 rounded-2xl bg-ink/5 px-1 py-2 text-center text-sn-md font-semibold leading-tight text-ink transition-transform duration-sn-micro active:scale-[.97]';
