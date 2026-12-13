import { envFlagEnabled } from '@/lib/env-flag';

/**
 * 🚦 IS FACE ID SIGN-IN ON AT ALL? `NEXT_PUBLIC_PASSKEYS_ENABLED`, default OFF (plan #8879 § 5.5, owner Q7: ship it
 * behind a switch while Supabase calls passkeys experimental).
 *
 * OFF means nothing of Face ID sign-in exists for anyone: no button on the sign-in card, no "Use Face ID instead" on
 * the code step, no Quick sign-in row on Profile, and the passkey code is never even downloaded. Password, Google and
 * Apple are never behind it.
 *
 * It is a `NEXT_PUBLIC_` switch because the sign-in card is a browser component; the value is fixed at build time,
 * so turning it on is a redeploy. Before it goes on, the owner or controller sets Supabase › Auth › Passkeys once:
 * display name `Setnayan`, RP ID `www.setnayan.com`, origin `https://www.setnayan.com` (plan § 5.2).
 */
export function passkeysOn(raw: string | undefined = process.env.NEXT_PUBLIC_PASSKEYS_ENABLED): boolean {
  return envFlagEnabled(raw);
}
