/**
 * The email a person typed into the sign-in card, carried across the /login
 * route's full-page redirect on a failed attempt (the form is empty on the far
 * side). sessionStorage only — never the URL (an address is personal data) —
 * read once and removed. Every access is guarded: storage can throw or be empty.
 */
const KEY = 'sn-signin-email';

export function rememberTypedEmail(email: string): void {
  try {
    if (email) sessionStorage.setItem(KEY, email);
  } catch {
    /* private window / blocked storage: the box above still works */
  }
}

export function recallTypedEmail(): string {
  try {
    const v = sessionStorage.getItem(KEY) ?? '';
    sessionStorage.removeItem(KEY);
    return v;
  } catch {
    return '';
  }
}

/**
 * The same carry for `/signup`: a refused sign-up redirects to a fresh page, so the email and the two ticks were gone
 * (walk, 1 Jan 2027). NEVER the password. The Terms tick is kept as the version it was given to, so a tick for older
 * Terms is not a tick for these. Read once and removed, whoever asks: only the page that says why the sign-up was
 * refused puts it back (`KeepTyped`); any other visit just wipes it.
 */
const SIGNUP_KEY = 'sn-signup-typed';

export type TypedSignup = { email: string; termsVersion: string | null; remember: boolean | null };

export function rememberTypedSignup(typed: TypedSignup): void {
  try {
    sessionStorage.setItem(SIGNUP_KEY, JSON.stringify(typed));
  } catch {
    /* blocked storage: the form is empty after a refusal, as before */
  }
}

export function recallTypedSignup(): TypedSignup | null {
  try {
    const raw = sessionStorage.getItem(SIGNUP_KEY);
    sessionStorage.removeItem(SIGNUP_KEY);
    const v = raw ? (JSON.parse(raw) as Partial<TypedSignup> | null) : null;
    if (!v || typeof v.email !== 'string') return null;
    return {
      email: v.email,
      termsVersion: typeof v.termsVersion === 'string' ? v.termsVersion : null,
      remember: typeof v.remember === 'boolean' ? v.remember : null,
    };
  } catch {
    return null;
  }
}
