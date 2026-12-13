import { createBrowserClient } from '@supabase/ssr';

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}

/**
 * The ONE exception to the shared singleton above: a browser client made with options the singleton cannot take
 * (it ignores options passed after it was first made). Only `lib/auth/passkey.ts` uses it, with
 * `isSingleton: false` and Supabase's experimental passkey flag (the flag stays in that file; its own guard holds it).
 * That client signs in and lists passkeys over HTTPS and never opens a channel, so it adds no socket
 * (lib/a-socket-only-where-something-is-live.test.ts: one `createBrowserClient` call site, here).
 */
export function createBrowserClientWith(options: NonNullable<Parameters<typeof createBrowserClient>[2]>) {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, options);
}
