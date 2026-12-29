/**
 * 🗣 THE WORDS OF TWO-STEP SIGN-IN, and which one a result gets (plan #8879 § 3.4–§ 4; drawing frames P2–P5).
 *
 * 🔒 EACH OUTCOME HAS ITS OWN WORDS. A wrong code, too many tries and a read that failed are three different things
 * for the person (try the newest code · wait · try again), so they never share a line, and none of them ever looks
 * like success. 🛡 app/login/the-code-step-is-honest.test.ts holds it.
 *
 * Plain module (no `server-only`, no React): the browser code step, the profile sheets and the tests all read it.
 */
import { formatCount } from '@/lib/format-number';

export type CodeOutcome = 'ok' | 'wrong' | 'rate' | 'failed';

export const TWO_STEP_WORDS = {
  // The code step (P4 / P4e).
  codeTitle: 'Enter your code',
  codeLead: 'From your authenticator app',
  wrong: "That code didn't work. Codes change every 30 seconds. Try the newest one.",
  rate: 'Too many tries. Wait a minute, then try again.',
  failed: "Couldn't check your code. Try again.",
  unread: "Couldn't check your sign-in. Try again.",
  // The gate could not check, and no one is signed in any more (signed out on another device): no loop, one door.
  checkSignedOutTitle: "Couldn't check your sign-in",
  checkSignedOutLead: 'Sign in again to go on.',
  signInAgain: 'Sign in',
  checking: 'Checking…',
  continue: 'Continue',
  useBackup: 'Use a backup code',
  lostPhone: 'Lost your phone?',
  // Lost your phone? (P5)
  lostLead: 'Two ways back in.',
  /** Only when a plan came along with this sign-in (lib/carry-my-plan.server.ts). */
  planWaits: 'Your plan is saved in this account and waits for you there.',
  lostLeadAskOnly: 'We can help you back in.',
  backToCode: 'Back to the code',
  backupLabel: 'Use a backup code',
  backupWrong: "That backup code didn't work. Check it and try again.",
  backupLocked: 'Too many tries. Try again later.',
  backupSignIn: 'Sign in',
  noBackupLead: 'No backup code?',
  askUs: "Message us from your account email. We check it's you, then reset it. You'll set it up again.",
  messageUs: 'Message Setnayan',
  // Set-up asked by a page (requireStrongSession, PR 2 / PR 3).
  setupTitle: 'Turn on two-step sign-in',
  setupLead: 'This page asks for a 6-digit code on top of your usual sign-in. Set it up once; Setnayan then asks for it when you sign in.',
  whichApp: 'You need a free app that shows a 6-digit code. On an iPhone, the Passwords app you already have does it.',
  onlyPhone: "Only one phone? If you lose it, message us from your account email. We check it's you, then reset it. A second device added as your backup lets you in at once.",
  notNow: 'Not now',
  // Before a form that saves money settings: said first, so nothing typed is lost.
  payTitle: 'This needs a code first',
  payLead: 'Clients send money to what you add here, so signing in alone can’t change it.',
  payBack: 'You come straight back here after.',
  setupButton: 'Set it up',
  // Profile › Sign-in & security (P1 / P1b).
  rowTitle: 'Two-step sign-in',
  rowOff: 'Off · a 6-digit code from an authenticator app',
  turnOn: 'Turn on',
  authenticator: 'Authenticator',
  remove: 'Remove',
  backupRow: 'Backup codes',
  newCodes: 'New codes',
  backupCouldntRead: "Couldn't read your backup codes.",
  factorsCouldntRead: "Couldn't read your two-step sign-in. Try again.",
  // Enrol (P2 / P2k).
  enrolTitle: 'Add Setnayan to your authenticator',
  enrolLead: 'In the free app that shows your codes: Google Authenticator, 1Password, or on an iPhone the Passwords app you already have.',
  openApp: 'Open authenticator app',
  typeKey: 'Or type this key',
  copy: 'Copy',
  copied: 'Key copied.',
  scanHere: 'On another device? Scan this.',
  enterCode: 'Enter the 6-digit code',
  enterCodeLead: 'From the app you just added Setnayan to.',
  othersSignOut: 'Your other devices will sign out.',
  enrolFailed: "Couldn't start two-step sign-in. Try again.",
  turnedOn: 'Two-step sign-in is on.',
  // Backup codes (P3).
  backupTitle: 'Save your backup codes',
  backupLead: 'Each works once if you lose your phone. We show them only now.',
  download: 'Download',
  savedThem: 'I saved them',
  codesCopied: 'Backup codes copied.',
  // Our Supabase project gives no backup codes (owner's set-up, 13 Dec 2026): a second device IS the backup.
  backupOff: 'Add a second device as your backup.',
  // ── A second authenticator (controller, 13 Dec 2026) ──
  addAnother: 'Add another authenticator',
  secondDeviceLead: 'Add a second device as your backup.',
  secondDeviceHave: 'Either device gives a code that works.',
  nameTitle: 'Name this device',
  nameLead: 'So you can tell your authenticators apart.',
  nameLabel: 'Device name',
  nameEmpty: 'Write a name',
  nameTaken: 'You already have one with that name. Pick another.',
  nameNext: 'Continue',
  addIt: 'Add it',
  addedAnother: 'Added. A code from either device works.',
  removedOne: 'Removed. Your other device still works.',
  confirmAddLead: 'To add another authenticator, enter the code from one you already have.',
  backupMakeFailed: "Couldn't make backup codes. Try again from Sign-in & security.",
  backupNone: 'None yet',
  makeCodes: 'Make codes',
  newCodesMade: 'New backup codes made. The old ones no longer work.',
  close: 'Close',
  // Remove / New codes: Supabase asks for a code first.
  confirmTitle: 'Enter your code',
  confirmRemoveLead: 'To turn off two-step sign-in, enter the code from your authenticator app.',
  confirmNewCodesLead: 'To make new backup codes, enter the code from your authenticator app.',
  turnedOff: 'Two-step sign-in is off.',
  removeFailed: "Couldn't turn off two-step sign-in. Try again.",
} as const;

/** The words for a code result. `ok` has none: success is the next screen, never a line. */
export function codeWords(outcome: Exclude<CodeOutcome, 'ok'>): string {
  return outcome === 'wrong' ? TWO_STEP_WORDS.wrong : outcome === 'rate' ? TWO_STEP_WORDS.rate : TWO_STEP_WORDS.failed;
}

/**
 * Supabase's answer to a code → our outcome. Only a real "wrong code" is `wrong`; only a real limit is `rate`;
 * anything else (a network failure, an expired challenge we could not retry, an unknown error) is `failed`.
 */
export function codeOutcome(error: unknown): CodeOutcome {
  if (!error) return 'ok';
  const e = error as { code?: unknown; status?: unknown };
  const code = typeof e.code === 'string' ? e.code : '';
  const status = typeof e.status === 'number' ? e.status : 0;
  if (code === 'mfa_verification_failed' || code === 'mfa_challenge_expired') return 'wrong';
  if (status === 429 || code === 'over_request_rate_limit' || code === 'too_many_requests') return 'rate';
  return 'failed';
}

/** "9 of 10 left" (P1b). */
export function backupsLeftWords(remaining: number, total: number): string {
  return `${formatCount(remaining)} of ${formatCount(total)} left`;
}

/** Six digits, nothing else. */
export function isSixDigits(code: string): boolean {
  return /^\d{6}$/.test(code);
}

/** The authenticator's key in groups of four, as the drawing shows it (`JBSW Y3DP EHPK 3PXP`). */
export function groupKey(secret: string): string {
  return secret.replace(/\s+/g, '').replace(/(.{4})(?=.)/g, '$1 ');
}

/**
 * What the row calls one authenticator: the name the person gave it ("iPhone"), or "Authenticator" for one made
 * before names were asked (its stored name is the old default, `factorName`).
 */
export function factorLabel(name: string | null | undefined, email: string | null | undefined): string {
  const n = (name ?? '').trim();
  if (!n || n === factorName(email) || n.startsWith('Setnayan')) return TWO_STEP_WORDS.authenticator;
  return n;
}

/** The longest device name (the auth server keeps a short friendly name). */
export const DEVICE_NAME_MAX = 40;

/**
 * A first guess at the device's name, from the device this page is open on (`deviceOs` in lib/apple-device.ts).
 * Blank when the guess is already one of the account's names, or on a computer (the code app is usually on a phone).
 */
export function suggestDeviceName(os: string, taken: readonly string[]): string {
  const guess = os === 'iphone' ? 'iPhone' : os === 'ipad' ? 'iPad' : os === 'android' ? 'Android phone' : '';
  return guess && !taken.some((t) => t.trim().toLowerCase() === guess.toLowerCase()) ? guess : '';
}

/** Pure: is this name usable? `null` = yes; otherwise the words to show. */
export function deviceNameProblem(name: string, taken: readonly string[]): string | null {
  const n = name.trim();
  if (!n) return TWO_STEP_WORDS.nameEmpty;
  if (taken.some((t) => t.trim().toLowerCase() === n.toLowerCase())) return TWO_STEP_WORDS.nameTaken;
  return null;
}

/** The factor's name in the person's authenticator: `Setnayan · bea@example.com` (plan § 3.4). */
export function factorName(email: string | null | undefined): string {
  const e = (email ?? '').trim();
  return e ? `Setnayan · ${e}` : 'Setnayan';
}
