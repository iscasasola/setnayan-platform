/**
 * 🚪 A PRESS ON "SIGN OUT" OF AN ACCOUNT (27 Dec 2026). Only our server can end an account's session, so it is asked first:
 *   · a slow line gets its time ("Signing out…"); only no answer at all says that it needs internet, and then nothing was
 *     sent and nothing on the phone was erased — the worker erases as the sign-out goes by (`public/sw.js`);
 *   · with work of the supplier's still waiting on this phone, that is said before it is lost.
 * Pure over what it is handed. 🔒 `lib/the-account-sign-out-asks-first.test.ts`.
 */
export const SIGNING_OUT = 'Signing out…';
export const SIGN_OUT_NEEDS_INTERNET = 'Signing out needs internet';
/** As long as our own question listens at all (`lib/signal-back.ts`): a line this slow is still a living one. */
export const SIGN_OUT_WAITS_MS = 20_000;

export type SignOutPress = 'go' | 'needs' | { waiting: number };

export async function signOutPressed(on: { answers: (ms: number) => Promise<boolean>; waiting: () => Promise<number> }): Promise<SignOutPress> {
  if (!(await on.answers(SIGN_OUT_WAITS_MS))) return 'needs';
  const waiting = await on.waiting().catch(() => 0);
  return waiting > 0 ? { waiting } : 'go';
}

export function changesWaitQuestion(n: number): { title: string; body: string } {
  return {
    title: n === 1 ? '1 change has not been sent yet' : `${n} changes have not been sent yet`,
    body: `${n === 1 ? 'It is' : 'They are'} only on this phone and will be lost if you sign out now. With signal, ${n === 1 ? 'it goes' : 'they go'} by ${n === 1 ? 'itself' : 'themselves'}.`,
  };
}
