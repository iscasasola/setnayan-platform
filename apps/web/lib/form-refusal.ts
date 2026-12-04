/**
 * ✍ A FORM THE SERVER REFUSED BECAUSE A FIELD IS WRONG — not a fault (live, Dec 2026: Admin › Problems filed
 * `ACTION RETURNED ERROR · "Check what moves"` — "Paste both seat IDs (guest IDs)…", the Papic storage form's own
 * validation sentence, shown to the admin who typed it).
 *
 * An action that refuses a form field returns `{ ok: false, error, rule: FORM_INVALID_RULE }`. The person is told
 * why on the form and only they can fix it, so the browser observer (`readActionResult` in
 * `lib/telemetry/fault-normalize.ts`) does not file it. Only for "what you typed is not valid": a read or a write
 * that broke is never marked with it. Pure module: the observer runs in the browser and a 'use server' file can
 * export only async actions.
 */
import { CREDENTIALS_REFUSAL, SIGN_IN_DOOR_MESSAGES } from '@/lib/sign-in-door';

export const FORM_INVALID_RULE = 'form_invalid' as const;

export type FormRefusal = { ok: false; error: string; rule: typeof FORM_INVALID_RULE };

export function formRefusal(error: string): FormRefusal {
  return { ok: false, error, rule: FORM_INVALID_RULE };
}

export function isFormRefusal(rule: unknown): boolean {
  return rule === FORM_INVALID_RULE;
}

/**
 * ✍ A WRONG EMAIL OR PASSWORD IS THE SAME KIND OF REFUSAL (live, Dec 2026: `ACTION RETURNED ERROR ·
 * app/login/actions.ts#signInInPlace` on `/` — "Invalid login credentials", 6 times). The person typed it, the card
 * told them, and only they can fix it. Exactly GoTrue's credentials refusal (`CREDENTIALS_REFUSAL`,
 * `lib/sign-in-door.ts`) and nothing else: when our own door lookup could not run (`couldNotTell`), or auth answered
 * anything else (network, server, rate limit, captcha, a held account), it is NOT a refusal and is still filed.
 * `shown` is the sentence the card shows (`explainFailedSignIn(...).message`).
 */
export function isWrongCredentials(authMessage: string, shown: string): boolean {
  return CREDENTIALS_REFUSAL.test(authMessage) && shown !== SIGN_IN_DOOR_MESSAGES.couldNotTell;
}
