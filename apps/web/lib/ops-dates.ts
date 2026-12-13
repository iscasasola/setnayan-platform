/**
 * 📅 DATES THE SITE DEPENDS ON THAT NO SYSTEM WILL WARN US ABOUT (owner, 13 Dec 2026).
 *
 * The Sign in with Apple client secret pasted into Supabase (Authentication › Sign In / Providers › Apple › Secret
 * Key) is a JWT Apple lets live at most 6 months, and Supabase never shows when it runs out. When it does, WEB
 * "Continue with Apple" fails (the iPhone app's own sheet does not use it). It ran out once already: the secret made
 * from the key of 2026-06-14 expired, and web Apple sign-in broke on 13 Dec 2026.
 *
 * `lib/ops-dates.test.ts` turns CI red from 14 days before each date, with the renewal steps in its message, so the
 * date cannot pass unnoticed. After renewing, set the new date here (the script prints it).
 */
export type OpsDate = {
  /** What runs out. */
  what: string;
  /** The last good day, `YYYY-MM-DD` (UTC). */
  expires: string;
  /** Where the steps to renew it are. */
  renew: string;
  /**
   * A workflow that renews it by itself (`.github/workflows/…`). Then the date is the LAST MANUAL one, kept for the
   * record; the CI check holds that the workflow exists and is scheduled instead of counting down to the date.
   */
  renewedBy?: string;
};

export const OPS_DATES: readonly OpsDate[] = [
  {
    what: 'Sign in with Apple client secret (Supabase › Auth › Providers › Apple › Secret Key). Made 13 Dec 2026 from key 327N5SP3F7, Team P95JPDWWB3, Services ID com.setnayan.web',
    expires: '2027-06-11',
    renew:
      'docs/ops/apple-sign-in-secret.md (renewed monthly by the workflow). By hand: build-sessions/owner-signin-setup-2026-12-13.md, Part E: run `node scripts/apple-client-secret.mjs --p8 <AuthKey .p8> --team-id P95JPDWWB3 --key-id 327N5SP3F7 --client-id com.setnayan.web`, paste the output into Supabase, then set the new date here',
    renewedBy: '.github/workflows/apple-secret-renew.yml',
  },
];

/** The warning window before a date: CI turns red inside it. */
export const OPS_WARN_DAYS = 14;

/** Pure: the dates inside the warning window (or past) on `today`. */
export function opsDatesDue(today: Date, dates: readonly OpsDate[] = OPS_DATES, warnDays = OPS_WARN_DAYS): OpsDate[] {
  const day = 86_400_000;
  return dates.filter((d) => !d.renewedBy && Date.parse(`${d.expires}T00:00:00Z`) - today.getTime() <= warnDays * day);
}
