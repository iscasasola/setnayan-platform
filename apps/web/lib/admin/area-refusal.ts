/**
 * area-refusal.ts — "Payments isn't one of your areas" must reach the person who was refused (24 Dec 2026).
 *
 * `requireAdminCan` THROWS its plain sentence. A production build hides a thrown message from the browser, so a team
 * admin who pressed Approve without the Payments area got "This surface crashed" and a paragraph about builds. Next
 * keeps a `digest` an error already carries and sends it as it is, so the sentence travels there, and
 * app/admin/error.tsx draws it as a refusal. The sentence is written for that person and names nothing else.
 */
const MARK = 'ADMIN_AREA:';

export const areaRefusalDigest = (sentence: string): string => `${MARK}${sentence}`;

/** The refusal sentence, or null when the error is a real fault. */
export function areaRefusalFrom(error: { digest?: string } | null | undefined): string | null {
  const d = error?.digest;
  return typeof d === 'string' && d.startsWith(MARK) ? d.slice(MARK.length) : null;
}
