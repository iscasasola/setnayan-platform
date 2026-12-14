/**
 * lib/print-blank-seating-words.ts — ✍ the blank seating sheet's words, alone (owner 14 Dec 2026; drawing
 * build-sessions/2026-12-15-blank-seating-sheet, board-5 "Defaults picked"). Pure and tiny, so Studio › Prints' controls carry
 * the sheet's words without its layout (lib/print-blank-seating.ts pulls the type setter and the seat-plan engine).
 */
export const BLANK_SEATING_NAME = 'Blank seating sheet';
/** The Names toggle: Blank lines is the default, and the pick is never saved (it rides the address). */
export const BLANK_SEATING_NAMES_WORDS = { blank: 'Blank lines', names: 'With names so far' } as const;
