'use client';
/*
  THE PUBLIC PAGES' STYLESHEET — `(shell)` only. Same hand-written rules as globals.css; the generated half is made from
  the code those pages reach (`tailwind.public.config.ts`), so a phone waits for about 64 KB instead of 113 KB.
  The full sheet follows in the background (`scripts/write-sheet-order.mjs`). Order rules: see ./full.
*/
import '../public-pages.css';
import './after-main';

export const MAIN_SHEET = 'public';
