/**
 * 🔑 THE PER-REQUEST SCRIPT NONCE (2026-12-12) — REPORT-ONLY. It blocks nothing.
 *
 * middleware.ts calls `beginCspNonce` first thing (a snapshot of the request as it arrived) and `stampCspNonce` on
 * the finished response. On an HTML document that OUR render draws per request, the stamp:
 *
 *   1. forwards `content-security-policy-report-only` + `x-nonce` to the render. Next 15's app-render takes the nonce
 *      from the request's `content-security-policy`, else `content-security-policy-report-only`
 *      (`getScriptNonceFromHeader`) — so a client-sent `content-security-policy` is dropped, or its nonce would win;
 *   2. sends the same policy as the response's `Content-Security-Policy-Report-Only`. next.config.ts puts the baseline
 *      (`CSP_REPORT_ONLY`) on `/(.*)`; Next writes config headers first and middleware's same-named header replaces
 *      it (router-utils/resolve-routes: `resHeaders[key] = value`), so the document carries ONE report-only policy.
 *      (Were a host ever to send both, both only report.)
 *
 * 🛑 PRERENDERED PAGES KEEP THE BASELINE (`isPrerenderedPath`). One HTML copy serves everybody, so it can never carry
 * this request's nonce: every script on it would file a report, dozens per view, and the cached Event Hub and shop
 * page are the guests' hot path (app/api/csp-report/route.ts tells what ~50 reports a view once cost). For them this
 * file changes nothing at all: not the response, not the headers their render sees. The path judged is the one
 * RENDERED — the rewrite's target when there is one.
 *
 * ⚠ THE REMAINDER: an address no route matches draws the prerendered /_not-found, and middleware cannot know that
 * (routing happens after it). Those 404 pages do get the nonce'd policy and do report. The one 404 middleware makes
 * itself (`SUPPLIER_PAGE_NOT_FOUND_REWRITE`) is excluded.
 *
 * `request.headers` is never written here. Many branches forward no request headers (`NextResponse.rewrite(url)`);
 * for those the override is built from the snapshot, so nothing else middleware mutated starts being forwarded.
 */
import { CSP_NONCE_HEADER, cspReportOnlyWithNonce, newCspNonce } from './csp-policy';
import { isHubViewPath } from './hub-view-key';
import { isShopViewPath } from './shop-view';
import { SUPPLIER_PAGE_NOT_FOUND_REWRITE } from './supplier-console-routes';

export type CspNonceStart = {
  /** Every request header as it ARRIVED, before middleware mutated `request.headers`. */
  original: Headers;
  pathname: string;
  nonce: string;
  policy: string;
};

const REQUEST_CSP = 'content-security-policy';
const REQUEST_CSP_REPORT_ONLY = 'content-security-policy-report-only';

/** A browser asking for a page document: GET/HEAD, wants HTML, not an RSC/prefetch fetch, not /api. */
export function isHtmlDocumentRequest(method: string, pathname: string, headers: Headers): boolean {
  if (method !== 'GET' && method !== 'HEAD') return false;
  if (pathname === '/api' || pathname.startsWith('/api/')) return false;
  if (headers.has('rsc') || headers.has('next-router-prefetch') || headers.has('next-action')) return false;
  return (headers.get('accept') ?? '').includes('text/html');
}

/** `app/help/[slug]` — but not `/help/topics`, a per-request page of its own. */
const HELP_ARTICLE = /^\/help\/(?!topics\/?$)[^/]+\/?$/;

/** Is the page at this RENDERED path one shared, prerendered copy? (Every such page is held by csp-nonce-policy.test.ts.) */
export function isPrerenderedPath(pathname: string): boolean {
  return (
    isHubViewPath(pathname) ||
    isShopViewPath(pathname) ||
    HELP_ARTICLE.test(pathname) ||
    pathname === SUPPLIER_PAGE_NOT_FOUND_REWRITE ||
    pathname.endsWith('.html') // a file in public/
  );
}

/** Snapshot the request and mint its nonce; null for anything that is not an HTML page document. Writes nothing. */
export function beginCspNonce(request: {
  method: string;
  nextUrl: { pathname: string };
  headers: Headers;
}): CspNonceStart | null {
  const { pathname } = request.nextUrl;
  if (!isHtmlDocumentRequest(request.method, pathname, request.headers)) return null;
  const nonce = newCspNonce();
  return { original: new Headers(request.headers), pathname, nonce, policy: cspReportOnlyWithNonce(nonce) };
}

const OVERRIDE = 'x-middleware-override-headers';
const REQUEST_PREFIX = 'x-middleware-request-';

/** Put the nonce'd Report-Only policy on the response and make sure the nonce reaches the render. */
export function stampCspNonce(response: { headers: Headers }, start: CspNonceStart | null): void {
  if (!start) return;
  const h = response.headers;
  const rewrite = h.get('x-middleware-rewrite');
  // A redirect, or a body middleware wrote itself: no page of ours renders.
  if (!rewrite && !h.has('x-middleware-next')) return;
  const rendered = rewrite ? new URL(rewrite, 'http://internal').pathname : start.pathname;
  if (isPrerenderedPath(rendered)) return;

  h.set('Content-Security-Policy-Report-Only', start.policy);

  const existing = h.get(OVERRIDE);
  if (existing === null) for (const [k, v] of start.original) h.set(`${REQUEST_PREFIX}${k}`, v);
  const names = existing === null ? [...start.original.keys()] : existing.split(',').map((n) => n.trim()).filter(Boolean);
  const forwarded: Record<string, string> = {
    [REQUEST_CSP_REPORT_ONLY]: start.policy,
    [CSP_NONCE_HEADER]: start.nonce,
  };
  const kept = names.filter((n) => n !== REQUEST_CSP && !(n in forwarded));
  h.delete(`${REQUEST_PREFIX}${REQUEST_CSP}`);
  for (const [k, v] of Object.entries(forwarded)) h.set(`${REQUEST_PREFIX}${k}`, v);
  h.set(OVERRIDE, [...kept, ...Object.keys(forwarded)].join(','));
}
