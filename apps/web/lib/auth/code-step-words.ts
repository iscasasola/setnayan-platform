import { routes } from '@/lib/routes';
import { formatCount } from '@/lib/format-number';

/**
 * 🔐 THE WORDS OF TWO-STEP SIGN-IN (drawing `auth_mfa_biometric_2026-12-08.html` P1–P5, plan § 3.4–§ 4).
 *
 * One home for every sentence the code step, the enrol sheet and the backup codes say, so the sign-in card and
 * `/login/code` can never word one refusal two ways. Honest states (Hard rule 4): a wrong code, too many tries, a
 * read that failed and a server that could not be reached each have their OWN words — none of them reads as success,
 * and none is a silent shake. Held by `app/login/the-code-step-is-honest.test.ts`.
 *
 * Words: "two-step sign-in", never 2FA or MFA; "backup codes"; "authenticator app". No SMS anywhere (locked).
 */
export const TWO_STEP_WORDS = {
  rowTitle: 'Two-step sign-in',
  rowOff: 'Off · a 6-digit code from an authenticator app',
  rowUnread: "Couldn't read your two-step sign-in. Reload to try again.",
  turnOn: 'Turn on',
  enrolTitle: 'Add Setnayan to your authenticator',
  enrolLine: "Google Authenticator, 1Password or the iPhone's Passwords app.",
  openApp: 'Open authenticator app',
  keyLabel: 'Or type this key',
  copy: 'Copy',
  copied: 'Copied',
  copyBlocked: "Couldn't copy on this device. Press and hold to copy.",
  qrLine: 'On another device? Scan this.',
  codeLabel: 'Enter the 6-digit code',
  codeLine: 'From the app you just added Setnayan to.',
  othersSignOut: 'Your other devices will sign out.',
  enrolFailed: "Couldn't start two-step sign-in. Try again.",
  turnedOn: 'Two-step sign-in is on.',
  authenticator: 'Authenticator',
  remove: 'Remove',
  removeTitle: 'Remove two-step sign-in?',
  removeLine: 'Enter a code from your authenticator to turn it off. Your backup codes stop working too.',
  removed: 'Two-step sign-in is off.',
  backupTitle: 'Save your backup codes',
  backupLine: 'Each works once if you lose your phone. We show them only now.',
  backupRow: 'Backup codes',
  backupNone: 'None yet',
  backupUnread: "Couldn't read your backup codes",
  backupLeft: (remaining: number, total: number) => `${formatCount(remaining)} of ${formatCount(total)} left`,
  newCodes: 'New codes',
  newCodesTitle: 'Make new backup codes?',
  newCodesLine: 'Your old backup codes stop working. Enter a code from your authenticator first.',
  download: 'Download',
  saveFailed: "Couldn't save the file. Copy the codes instead.",
  saved: 'I saved them',
  backupOff: 'Backup codes are not on yet. If you lose your phone, message Setnayan and we reset it.',
  confirm: 'Confirm',
} as const;

export const CODE_STEP_WORDS = {
  title: 'Enter your code',
  sub: 'From your authenticator app',
  continue: 'Continue',
  useBackup: 'Use a backup code',
  lostPhone: 'Lost your phone?',
  lostTitle: 'Lost your phone?',
  lostLine: 'Two ways back in.',
  backupLabel: 'Use a backup code',
  backupPlaceholder: 'xxxx-xxxx-xxxx-xxxx',
  signIn: 'Sign in',
  noBackupLead: 'No backup code?',
  noBackupLine: "Message us from your account email. We check it's you, then reset it. You'll set it up again.",
  messageSetnayan: 'Message Setnayan',
  backToCode: 'Back to the code',
  tryAgain: 'Try again',
  setupTitle: 'Set up two-step sign-in',
  setupLine: 'This page needs a code from an authenticator app at each new sign-in.',
  setupButton: 'Set it up',
  backupsLeft: (n: number) => (n === 1 ? 'You have 1 backup code left.' : `You have ${formatCount(n)} backup codes left.`),
} as const;

/** Every way a code can be refused, each with its own sentence. */
export type CodeRefusal = 'wrong' | 'too_many' | 'unread' | 'failed' | 'backup_wrong' | 'backup_off' | 'signed_out';

export const CODE_REFUSAL_WORDS: Record<CodeRefusal, string> = {
  wrong: "That code didn't work. Codes change every 30 seconds. Try the newest one.",
  too_many: 'Too many tries. Wait a minute, then try again.',
  unread: "Couldn't check your sign-in. Try again.",
  failed: "Couldn't reach Setnayan. Check your connection, then try again.",
  backup_wrong: "That backup code didn't work. Check it, or use another one.",
  backup_off: 'Backup codes are not on yet. Message Setnayan below.',
  signed_out: 'Your sign-in ended. Sign in again.',
};

/** Wrong codes in a row before the step stops and asks for a minute (Supabase also rate-limits verify). */
export const WRONG_TRIES_BEFORE_WAIT = 5;
export const WAIT_AFTER_TOO_MANY_MS = 60_000;

/**
 * A refusal from `mfa.verify` / `mfa.challengeAndVerify`, in our words. Reads the status and Supabase's error code;
 * an error with neither (the network) is `failed`, never `wrong` — a person must not retype a right code because the
 * connection dropped.
 */
export function codeRefusal(err: { status?: number; code?: string; message?: string } | null | undefined): CodeRefusal {
  if (!err) return 'failed';
  const code = err.code ?? '';
  if (err.status === 429 || code === 'over_request_rate_limit' || code === 'mfa_recovery_codes_locked') return 'too_many';
  if (code === 'mfa_verification_failed' || code === 'mfa_challenge_expired' || /invalid (totp )?code/i.test(err.message ?? '')) {
    return 'wrong';
  }
  if (err.status === 401 || code === 'session_not_found' || code === 'bad_jwt') return 'signed_out';
  return 'failed';
}

/** A backup-code refusal (`lib/auth/recovery-codes.ts` reasons), in the same words. */
export function backupRefusal(reason: string): CodeRefusal {
  if (reason === 'wrong') return 'backup_wrong';
  if (reason === 'off') return 'backup_off';
  if (reason === 'locked' || reason === 'busy') return 'too_many';
  if (reason === 'signed_out') return 'signed_out';
  return 'failed';
}

/** "Message Setnayan": the shipped Talk to Setnayan form, topic and subject filled, the person still sends. */
export function lostPhoneHelpHref(): string {
  return `${routes.help.index()}?topic=other&subject=${encodeURIComponent('Reset my two-step sign-in')}#contact`;
}
