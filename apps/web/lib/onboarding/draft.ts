/**
 * draft.ts — the onboarding draft kept in this browser, so a refresh loses nothing. One mechanism for
 * /onboarding/[type] and the Get-together's form (/onboarding/simple): one JSON object per event type, kept 30 days.
 *
 * Every call survives a browser that refuses storage (private mode, blocked, full): reading says "no draft", writing
 * and forgetting do nothing, and the form works as it would without one.
 */

export const DRAFT_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export const onboardingDraftKey = (eventType: string): string => `setnayan_onboarding_generic_${eventType}_draft_v1`;

/** The saved draft, or null when there is none, it is too old, or it cannot be read. */
export function readOnboardingDraft<T extends { v: 1; startedAt: number }>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const d = JSON.parse(raw) as T | null;
    if (d && d.v === 1 && Date.now() - d.startedAt < DRAFT_TTL_MS) return d;
    localStorage.removeItem(key);
  } catch {
    /* corrupt draft, or no storage — start fresh */
  }
  return null;
}

export function writeOnboardingDraft(key: string, draft: { v: 1; startedAt: number }): void {
  try {
    localStorage.setItem(key, JSON.stringify(draft));
  } catch {
    /* quota / private mode — non-fatal */
  }
}

export function forgetOnboardingDraft(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}
