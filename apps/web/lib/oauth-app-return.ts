import { isStoreShellSignals, STORE_SHELL_CLIENT_TYPE_COOKIE } from '@/lib/store-shell';

/**
 * THE WAY BACK INTO THE PHONE APP. Connect opens Google, Instagram or TikTok in the phone's own browser, never in the app's
 * web view, so the answer arrives where the app's sign-in is not. The start marks its single-use state when the phone
 * app asked; an answer carrying the mark outside the app is handed on to the app with `setnayan://`, which every
 * installed version takes back (`lib/app-url-path.ts`). Nothing is read, spent or stored on the way: the app opens the
 * same address, and there `cameBackAs` asks who is here before the code is used.
 *
 * The mark only chooses the page. It proves nothing and is trusted for nothing.
 */
const APP_MARK = '-app';

type Req = { headers: { get(name: string): string | null }; cookies: { get(name: string): { value: string } | undefined } };

export function inThePhoneApp(req: Req): boolean {
  return isStoreShellSignals(req.headers.get('user-agent'), req.cookies.get(STORE_SHELL_CLIENT_TYPE_COOKIE)?.value ?? null);
}

/** The state a start stores and sends: as it is, or marked when the phone app asked. */
export function stateFrom(req: Req, state: string): string {
  return inThePhoneApp(req) ? `${state}${APP_MARK}` : state;
}

/** Only what the callbacks read; everything else Google adds stays behind. */
const CARRIED = ['code', 'state', 'error', 'error_reason'] as const;

/** The app's own link to this same answer, or null when it is not one to hand on. */
export function appReturnLink(req: Req & { nextUrl: URL }): string | null {
  const { pathname, searchParams } = req.nextUrl;
  if (!searchParams.get('state')?.endsWith(APP_MARK) || inThePhoneApp(req)) return null;
  const q = new URLSearchParams();
  for (const k of CARRIED) {
    const v = searchParams.get(k);
    if (v !== null) q.set(k, v);
  }
  return `setnayan:/${pathname}?${q}`;
}

const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The page the phone's browser shows, or null when the callback should carry on here. */
export function backToTheApp(req: Req & { nextUrl: URL }): Response | null {
  const link = appReturnLink(req);
  if (!link) return null;
  // The address (it holds the code) leaves the history as soon as the page draws; nothing is stored, sent on or logged.
  const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="referrer" content="no-referrer" /><meta name="robots" content="noindex" />
<title>Back to the Setnayan app</title>
<script>history.replaceState(null, '', location.pathname);</script>
<style>
  body { margin: 0; min-height: 100dvh; display: grid; place-items: center; background: #f6f3ee; color: #1f1b16; font: 400 17px/1.5 -apple-system, system-ui, sans-serif; }
  main { max-width: 22rem; padding: 24px; text-align: center; }
  h1 { font-size: 22px; line-height: 1.25; margin: 0 0 8px; }
  p { margin: 0 0 20px; }
  a { display: flex; align-items: center; justify-content: center; min-height: 48px; border-radius: 12px; background: #1f1b16; color: #fff; font-weight: 600; text-decoration: none; }
  small { display: block; margin-top: 16px; font-size: 14px; color: #5d554b; }
  @media (prefers-color-scheme: dark) { body { background: #171411; color: #f3eee6; } a { background: #f3eee6; color: #171411; } small { color: #b9afa2; } }
</style></head>
<body><main>
<h1>Go back to the app to finish</h1>
<p>You’re in your browser now. Your Setnayan app takes it from here.</p>
<a href="${escapeAttr(link)}">Open the Setnayan app</a>
<small>If nothing opens, open the app yourself and press Connect again.</small>
</main></body></html>`;
  return new Response(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  });
}
