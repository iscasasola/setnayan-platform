/**
 * 🪟 THE POP-UP LABEL — a small normal-case label inside a pop-up: a group's heading (4+ groups), or a label that names
 * a value ("What they're serving"). Never tracked capitals, never a monospace eyebrow (simpler pop-ups, owner 8 Dec 2026;
 * the controller's look rule 2). A plain module, not `'use client'`, so a SERVER component can read the string itself
 * (a value imported from a client module reaches the server as a reference, never the string). `sheet-groups.tsx`
 * re-exports it for client files.
 *
 * 🔒 app/_components/a-row-in-a-pop-up-explains-once.test.ts
 */
export const SHEET_LABEL = 'text-sn-sm font-semibold text-ink/60';
