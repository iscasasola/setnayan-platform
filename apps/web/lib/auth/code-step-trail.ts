/**
 * 🔎 THE CODE STEP'S TRAIL (owner's iPhone test, 13 Dec 2026: Google, Apple and Face ID reached "Enter your code",
 * then the page "jumped back to the login page" before he could type; email did not). The cause could not be
 * reproduced without his phone, so the next time it happens it reports itself:
 *  · the code step leaves a mark in this tab's sessionStorage when it is drawn (`markCodeStepShown`);
 *  · it clears the mark when the code is accepted (`clearCodeStepMark`);
 *  · `/login` reads it: a mark younger than `BOUNCE_WINDOW_MS` means the person was sent back from the code step, and
 *    `bounceReport` says what the page could see — whether a session cookie was still there, whether this is the
 *    phone app, and where the page came from. Never a token, an email or a cookie's value.
 *
 * Pure apart from the two storage helpers, which never throw.
 */

export const CODE_STEP_MARK = 'sn-code-step-shown';
export const BOUNCE_WINDOW_MS = 3 * 60 * 1000;

export type CodeStepMark = { at: number; path: string };

export function markCodeStepShown(path: string): void {
  try {
    window.sessionStorage.setItem(CODE_STEP_MARK, JSON.stringify({ at: Date.now(), path } satisfies CodeStepMark));
  } catch {
    /* No storage (a private window): nothing is reported, nothing breaks. */
  }
}

export function clearCodeStepMark(): void {
  try {
    window.sessionStorage.removeItem(CODE_STEP_MARK);
  } catch {
    /* as above */
  }
}

/** Pure: a stored mark → the mark, when it is a real one and recent; else null. */
export function recentMark(raw: string | null, nowMs: number): CodeStepMark | null {
  if (!raw) return null;
  try {
    const m = JSON.parse(raw) as Partial<CodeStepMark>;
    if (typeof m.at !== 'number' || typeof m.path !== 'string') return null;
    return nowMs - m.at >= 0 && nowMs - m.at < BOUNCE_WINDOW_MS ? { at: m.at, path: m.path } : null;
  } catch {
    return null;
  }
}

/** Pure: what the bounce report carries. Booleans and paths only. */
export function bounceReport(input: {
  mark: CodeStepMark;
  nowMs: number;
  cookieNames: readonly string[];
  userAgent: string;
  referrerPath: string | null;
  hasError: boolean;
}): Record<string, unknown> {
  return {
    code_step_path: input.mark.path.split('?')[0],
    seconds_after: Math.round((input.nowMs - input.mark.at) / 1000),
    session_cookie: input.cookieNames.some((n) => /^sb-.*-auth-token(\.\d+)?$/.test(n)),
    in_app: /SetnayanApp/.test(input.userAgent),
    referrer_path: input.referrerPath,
    login_error: input.hasError,
  };
}
