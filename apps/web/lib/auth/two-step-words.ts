/**
 * ✍ TWO-STEP SIGN-IN, IN WORDS — every sentence the code step, the enrol sheet and the Profile row say, and the one
 * rule that turns a Supabase answer into one of them (drawing `auth_mfa_biometric_2026-12-08.html` P1–P5, plan § 3.4–§ 4).
 *
 * 🛡 HONEST STATES (Hard rule 4, `app/login/the-code-step-is-honest.test.ts`): a wrong code, a rate limit and a failed
 * read each get their OWN words, and none of them reads as success. Plain module: the browser and the server import it.
 */

import { formatCount } from '@/lib/format-number';

export const TWO_STEP_WORDS = {
  row: {
    title: 'Two-step sign-in',
    codesLeft: (left: number, total: number) => `${formatCount(left)} of ${formatCount(total)} left`,
    off: 'Off · a 6-digit code from an authenticator app',
    on: 'On',
    turnOn: 'Turn on',
    authenticator: 'Authenticator',
    backupCodes: 'Backup codes',
    remove: 'Remove',
    newCodes: 'New codes',
    readFailed: "Couldn't read your two-step sign-in. Try again.",
  },
  enrol: {
    title: 'Add Setnayan to your authenticator',
    sub: "Google Authenticator, 1Password or the iPhone's Passwords app.",
    openApp: 'Open authenticator app',
    keyLabel: 'Or type this key',
    copy: 'Copy',
    keyCopied: 'Key copied.',
    qr: 'On another device? Scan this.',
    codeLabel: 'Enter the 6-digit code',
    codeSub: 'From the app you just added Setnayan to.',
    othersSignOut: 'Your other devices will sign out.',
    turnOn: 'Turn on',
    turningOn: 'Turning on…',
    starting: 'Getting your key…',
    startFailed: "Couldn't start. Try again.",
    done: 'Two-step sign-in is on.',
  },
  codes: {
    title: 'Save your backup codes',
    sub: 'Each works once if you lose your phone. We show them only now.',
    copy: 'Copy',
    copied: 'Backup codes copied.',
    download: 'Download',
    tapAgain: 'Tap Download again to save the file.',
    saved: 'I saved them',
    made: 'New backup codes are ready.',
  },
  confirm: {
    removeTitle: 'Remove two-step sign-in',
    removeSub: 'Enter a code from your authenticator app to remove it.',
    remove: 'Remove',
    removing: 'Removing…',
    removed: 'Two-step sign-in is off.',
    newCodesTitle: 'New backup codes',
    newCodesSub: 'Enter a code from your authenticator app. Your old backup codes stop working.',
    newCodes: 'Make new codes',
    making: 'Making…',
  },
  step: {
    title: 'Enter your code',
    sub: 'From your authenticator app',
    continue: 'Continue',
    checking: 'Checking…',
    useBackup: 'Use a backup code',
    lostPhone: 'Lost your phone?',
  },
  lost: {
    title: 'Lost your phone?',
    sub: 'Two ways back in.',
    subNoCodes: 'Setnayan can help you back in.',
    backupLabel: 'Use a backup code',
    backupPlaceholder: 'xxxx-xxxx-xxxx-xxxx',
    signIn: 'Sign in',
    noCodeLead: 'No backup code?',
    noCodeBody: "Message us from your account email. We check it's you, then reset it. You'll set it up again.",
    message: 'Message Setnayan',
    codesLeft: (n: number) => (n === 1 ? 'You have 1 backup code left.' : `You have ${formatCount(n)} backup codes left.`),
  },
  errors: {
    wrong: "That code didn't work. Codes change every 30 seconds. Try the newest one.",
    wrongBackup: "That backup code didn't work. Check it and try again.",
    limit: 'Too many tries. Wait a minute, then try again.',
    failed: "Couldn't check your code. Try again.",
    readFailed: "Couldn't check your sign-in. Try again.",
    backupOff: "Backup codes can't be used right now. Message Setnayan below.",
  },
} as const;

/** How many wrong codes in a row before the step asks the person to wait (plan § 3.5). */
export const WRONG_TRIES_BEFORE_WAIT = 5;
/** How long the step waits after that, in ms. */
export const WAIT_AFTER_TOO_MANY_MS = 60_000;

export type CodeTrouble = 'wrong' | 'limit' | 'failed';

/**
 * A Supabase MFA answer (an `AuthError`-like value from `challenge` / `verify` / `challengeAndVerify`) → which trouble
 * it is. A wrong or expired code is the person's to fix; a rate limit says wait; anything else is OUR failure, said as
 * such, never as a wrong code and never as success.
 */
export function codeTroubleOf(err: { code?: string | null; status?: number | null; message?: string | null } | null | undefined): CodeTrouble {
  const code = String(err?.code ?? '');
  const status = Number(err?.status ?? 0);
  const message = String(err?.message ?? '').toLowerCase();
  if (status === 429 || code === 'over_request_rate_limit' || code.endsWith('_locked') || /rate limit|too many/.test(message)) return 'limit';
  if (code === 'mfa_verification_failed' || code === 'mfa_challenge_expired' || /invalid totp|invalid code|challenge.*expired/.test(message)) {
    return 'wrong';
  }
  return 'failed';
}

/** The words for a trouble. */
export function codeTroubleWords(trouble: CodeTrouble): string {
  return TWO_STEP_WORDS.errors[trouble];
}

/** Only digits, at most six — what the code boxes keep from a paste or a typed key. */
export function sixDigits(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 6);
}

/** The authenticator key in groups of four, as people type it (`JBSW Y3DP EHPK 3PXP`). */
export function keyInFours(secret: string): string {
  return (secret.replace(/\s/g, '').match(/.{1,4}/g) ?? []).join(' ');
}

/** A backup code as shown: groups of four with `-` (Supabase ignores separators and case when redeeming). */
export function backupCodeShown(code: string): string {
  return (code.replace(/[\s-]/g, '').match(/.{1,4}/g) ?? []).join('-');
}
