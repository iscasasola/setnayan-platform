/**
 * 🔑 THE NONCE'D SCRIPT POLICY (2026-12-12) — lib/csp-policy.ts `cspReportOnlyWithNonce`, sent by middleware.ts
 * through lib/csp-nonce.ts. What must stay true:
 *
 *   1. It is REPORT-ONLY. Middleware never sends the enforcing `Content-Security-Policy` header; that one stays the
 *      frame-only header in next.config.ts (held by csp-report.test.ts).
 *   2. It carries the nonce + 'strict-dynamic' in script-src, in a form Next's own parser accepts — otherwise Next
 *      silently renders no nonce and the measurement is noise.
 *   3. EVERY other directive is the baseline's, byte for byte, built from the one list — no copied host lists.
 *   4. The nonce reaches the render of every per-request page, and nothing else that middleware mutated starts
 *      being forwarded where it was not.
 *   5. A PRERENDERED page (the cached Event Hub and shop, help articles) is left exactly as it was: baseline policy,
 *      same request headers. Its shared HTML cannot carry a nonce, so it would report on every script of every view.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NextResponse } from 'next/server';
import { getScriptNonceFromHeader } from 'next/dist/server/app-render/get-script-nonce-from-header';

import { CSP_NONCE_HEADER, CSP_REPORT_ONLY, cspReportOnlyWithNonce, newCspNonce } from './csp-policy';
import { beginCspNonce, isHtmlDocumentRequest, isPrerenderedPath, stampCspNonce } from './csp-nonce';
import { HUB_VIEW_SEGMENT } from './hub-view-key';
import { SHOP_VIEW_SEGMENT } from './shop-view';
import { SUPPLIER_PAGE_NOT_FOUND_REWRITE } from './supplier-console-routes';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');

const directives = (policy: string) => policy.split('; ');
const named = (policy: string, name: string) => directives(policy).find((d) => d.startsWith(`${name} `));

test('the nonce is fresh per call and shaped the way Next parses it', () => {
  const a = newCspNonce();
  const b = newCspNonce();
  assert.notEqual(a, b);
  assert.match(a, /^[A-Za-z0-9+/]+={0,2}$/);
  assert.ok(atob(a).length >= 32, 'base64 of a full random UUID');
  // Next 15 reads the nonce out of the request's CSP header itself; if this returned undefined, Next would render
  // every page with NO nonce and every script would report — a measurement of nothing.
  assert.equal(getScriptNonceFromHeader(cspReportOnlyWithNonce(a)), a);
});

test("script-src gets the nonce + 'strict-dynamic' and keeps every fallback source", () => {
  const nonce = newCspNonce();
  const script = named(cspReportOnlyWithNonce(nonce), 'script-src')!;
  const base = named(CSP_REPORT_ONLY, 'script-src')!;
  assert.ok(script.startsWith(`script-src 'self' 'nonce-${nonce}' 'strict-dynamic' `), script);
  // 'unsafe-inline' + the https hosts are the fallback for browsers without nonce/strict-dynamic support;
  // 'unsafe-eval' stays for MediaPipe's wasm (lib/face-gate.ts).
  for (const source of base.split(' ').slice(1)) {
    assert.ok(script.split(' ').includes(source), `script-src lost ${source}`);
  }
  assert.ok(script.includes("'unsafe-inline'"));
  assert.ok(script.includes("'unsafe-eval'"));
  assert.equal(script.split(' ').length, base.split(' ').length + 2, 'exactly two sources added');
});

test('every other directive is the baseline, byte for byte, from the one list', () => {
  const policy = cspReportOnlyWithNonce(newCspNonce());
  const got = directives(policy).filter((d) => !d.startsWith('script-src '));
  const want = directives(CSP_REPORT_ONLY).filter((d) => !d.startsWith('script-src '));
  assert.deepEqual(got, want);
  // The full set, so a directive dropped from BOTH would still be noticed.
  for (const name of [
    'default-src',
    'script-src',
    'connect-src',
    'frame-src',
    'img-src',
    'media-src',
    'style-src',
    'font-src',
    'worker-src',
    'object-src',
    'base-uri',
    'form-action',
    'report-uri',
  ]) {
    assert.ok(named(policy, name), `the nonce'd policy has no ${name}`);
  }
  assert.equal(named(policy, 'report-uri'), 'report-uri /api/csp-report');
});

test('no host list is copied: next.config.ts and middleware.ts both import the one policy', () => {
  const config = read('next.config.ts');
  assert.match(config, /import \{ CSP_REPORT_ONLY \} from '\.\/lib\/csp-policy'/);
  assert.doesNotMatch(config, /"(script|connect|img|media)-src /, 'a CSP directive list is back in next.config.ts');
  const middleware = read('middleware.ts');
  assert.doesNotMatch(middleware, /script-src|connect-src/, 'middleware must build its policy from lib/csp-policy.ts');
  assert.doesNotMatch(read('lib/csp-nonce.ts'), /"[a-z-]+-src /, 'lib/csp-nonce.ts must not carry its own directives');
});

test('middleware sends it REPORT-ONLY, first thing in and last thing out', () => {
  const middleware = read('middleware.ts');
  const body = middleware.slice(middleware.indexOf('export async function middleware('));
  const end = body.indexOf('\n}\n');
  const fn = body.slice(0, end);
  const firstStatement = fn.split('\n').find((l) => /^\s{2}(const|await|if|request)/.test(l)) ?? '';
  assert.match(firstStatement, /const cspNonce = beginCspNonce\(request\);/, 'the snapshot must be taken before middleware touches the request');
  assert.match(fn, /stampCspNonce\(response, cspNonce\);\n\s*return response;\s*$/);
  // Never the enforcing header — it would block the site on the first un-nonced script.
  assert.doesNotMatch(read('lib/csp-nonce.ts'), /'Content-Security-Policy'/);
  assert.doesNotMatch(middleware, /['"]Content-Security-Policy['"]/i);
});

/* ── The request/response plumbing ─────────────────────────────────────────────────────────────────────────── */

function fakeRequest(path: string, init: Record<string, string>, method = 'GET') {
  return { method, nextUrl: { pathname: path }, headers: new Headers(init) };
}

test('only an HTML page document gets a nonce', () => {
  const html = { accept: 'text/html,application/xhtml+xml' };
  assert.equal(isHtmlDocumentRequest('GET', '/explore', new Headers(html)), true);
  assert.equal(isHtmlDocumentRequest('POST', '/explore', new Headers(html)), false);
  assert.equal(isHtmlDocumentRequest('GET', '/api/x', new Headers(html)), false);
  assert.equal(isHtmlDocumentRequest('GET', '/explore', new Headers({ ...html, rsc: '1' })), false);
  assert.equal(isHtmlDocumentRequest('GET', '/explore', new Headers({ accept: '*/*' })), false);
  assert.equal(beginCspNonce(fakeRequest('/api/csp-report', html)), null);
});

test('a client-sent content-security-policy cannot choose the nonce', () => {
  const req = fakeRequest('/', {
    accept: 'text/html',
    'content-security-policy': "script-src 'nonce-attacker'",
    'x-nonce': 'attacker',
  });
  const start = beginCspNonce(req)!;
  // A plain NextResponse.next() — no request override of its own.
  const res = NextResponse.next();
  stampCspNonce(res, start);
  const list = res.headers.get('x-middleware-override-headers')!.split(',');
  assert.ok(!list.includes('content-security-policy'), 'the client CSP header must be dropped before Next reads it');
  assert.equal(res.headers.get(`x-middleware-request-${CSP_NONCE_HEADER}`), start.nonce);
});

test('a response with no request override forwards the ORIGINAL headers plus only the nonce', () => {
  const req = fakeRequest('/maria-and-jose', { accept: 'text/html', cookie: 'a=original', 'x-door': 'client' });
  const start = beginCspNonce(req)!;
  // What middleware does later to `request.headers` that a bare rewrite never forwarded.
  req.headers.set('cookie', 'a=swapped');
  req.headers.delete('x-door');
  req.headers.set('x-request-path', '/maria-and-jose');

  const res = NextResponse.rewrite(new URL('https://www.setnayan.com/u/x/maria-and-jose'));
  stampCspNonce(res, start);
  const h = res.headers;
  assert.equal(h.get('Content-Security-Policy-Report-Only'), start.policy);
  assert.equal(h.get('Content-Security-Policy'), null, 'never the enforcing header');
  const list = h.get('x-middleware-override-headers')!.split(',');
  assert.deepEqual(
    [...list].sort(),
    ['accept', 'content-security-policy-report-only', 'cookie', 'x-door', CSP_NONCE_HEADER].sort(),
  );
  assert.equal(h.get('x-middleware-request-cookie'), 'a=original', 'the cookie swap must not start being forwarded');
  assert.equal(h.get('x-middleware-request-x-door'), 'client');
  assert.equal(h.get('x-middleware-request-x-request-path'), null);
  assert.equal(h.get('x-middleware-request-content-security-policy-report-only'), start.policy);
});

test('a response that already forwards request headers keeps them and gains the nonce', () => {
  const req = fakeRequest('/dashboard', { accept: 'text/html', cookie: 'a=1' });
  const start = beginCspNonce(req)!;
  req.headers.set('x-request-path', '/dashboard');
  const res = NextResponse.next({ request: { headers: new Headers(req.headers) } });
  stampCspNonce(res, start);
  const list = res.headers.get('x-middleware-override-headers')!.split(',');
  assert.ok(list.includes('x-request-path'), 'the branch’s own forwarded header is kept');
  assert.equal(list.filter((n) => n === CSP_NONCE_HEADER).length, 1, 'no duplicate entries');
  assert.equal(res.headers.get(`x-middleware-request-${CSP_NONCE_HEADER}`), start.nonce);
  assert.equal(res.headers.get('Content-Security-Policy-Report-Only'), start.policy);
});

test('redirects and middleware-written bodies are left with the baseline policy', () => {
  const start = beginCspNonce(fakeRequest('/old', { accept: 'text/html' }))!;
  const redirect = NextResponse.redirect(new URL('https://www.setnayan.com/new'), 308);
  stampCspNonce(redirect, start);
  assert.equal(redirect.headers.get('Content-Security-Policy-Report-Only'), null);
  assert.equal(redirect.headers.get('x-middleware-override-headers'), null);

  const notFound = new NextResponse('Not found', { status: 404 });
  stampCspNonce(notFound, start);
  assert.equal(notFound.headers.get('Content-Security-Policy-Report-Only'), null);

  const passThrough = NextResponse.next();
  stampCspNonce(passThrough, null);
  assert.equal(passThrough.headers.get('Content-Security-Policy-Report-Only'), null, 'non-HTML: nothing stamped');
});

test('the baseline still covers every path from next.config.ts — middleware only replaces it on HTML documents', () => {
  assert.match(
    read('next.config.ts'),
    /source: '\/\(\.\*\)',\s*\n\s*headers: \[\{ key: 'Content-Security-Policy-Report-Only', value: CSP_REPORT_ONLY \}\]/,
  );
});

/* ── Prerendered pages are left exactly as they were ───────────────────────────────────────────────────────── */

const ORIGIN = 'https://www.setnayan.com';
const snapshot = (res: NextResponse) => [...res.headers].sort();

const PRERENDERED: Array<{ what: string; asked: string; respond: (h: Headers) => NextResponse }> = [
  {
    what: 'the cached Event Hub (rewrite)',
    asked: '/maria-and-jose',
    respond: () => NextResponse.rewrite(new URL(`/maria-and-jose/${HUB_VIEW_SEGMENT}/some-key`, ORIGIN)),
  },
  {
    what: 'the cached shop page (rewrite)',
    asked: '/some-shop',
    respond: () => NextResponse.rewrite(new URL(`/v/some-shop/${SHOP_VIEW_SEGMENT}`, ORIGIN)),
  },
  {
    what: 'a help article (no rewrite, headers forwarded by the session check)',
    asked: '/help/how-are-vendors-verified',
    respond: (headers) => NextResponse.next({ request: { headers } }),
  },
  {
    what: "middleware's own 404",
    asked: '/vendor-dashboard/nope',
    respond: () => NextResponse.rewrite(new URL(SUPPLIER_PAGE_NOT_FOUND_REWRITE, ORIGIN)),
  },
];

for (const { what, asked, respond } of PRERENDERED) {
  test(`${what}: baseline policy, and the render sees the same request headers as before`, () => {
    const init = { accept: 'text/html', cookie: 'a=1', 'content-security-policy': 'x' };
    const req = fakeRequest(asked, init);
    const start = beginCspNonce(req)!;
    assert.deepEqual([...req.headers], [...new Headers(init)], 'beginCspNonce must write nothing on the request');
    const res = respond(new Headers(req.headers));
    const before = snapshot(res);
    stampCspNonce(res, start);
    assert.deepEqual(snapshot(res), before, 'not one response or forwarded request header may change');
    assert.equal(res.headers.get('Content-Security-Policy-Report-Only'), null, "next.config.ts's baseline stands");
  });
}

test('normal pages get the nonce, whatever address was asked for', () => {
  for (const [asked, res] of [
    ['/explore', NextResponse.next()],
    ['/help', NextResponse.next()],
    ['/help/topics', NextResponse.next()],
    ['/maria-and-jose', NextResponse.next()], // the LIVE hub render
    ['/help/an-article', NextResponse.rewrite(new URL('/explore', ORIGIN))], // the RENDERED path decides
  ] as const) {
    const start = beginCspNonce(fakeRequest(asked, { accept: 'text/html' }))!;
    stampCspNonce(res, start);
    assert.equal(res.headers.get('Content-Security-Policy-Report-Only'), start.policy, asked);
    assert.equal(res.headers.get(`x-middleware-request-${CSP_NONCE_HEADER}`), start.nonce, asked);
  }
});

test('every prerendered page route in app/ is one this file excludes', () => {
  const pages = (readdirSync(join(WEB, 'app'), { recursive: true }) as string[]).filter((f) => /(^|\/)page\.tsx$/.test(f));
  assert.ok(pages.length > 300, `saw only ${pages.length} pages`);
  const shared = pages.filter((f) => /export (async )?function generateStaticParams|export const dynamic = 'force-static'/.test(read(join('app', f))));
  assert.ok(shared.length >= 3, 'the scan no longer sees the cached hub, the cached shop and the help articles');
  for (const f of shared) {
    const url = '/' + f.replace(/\/?page\.tsx$/, '').replace(/\([^)]*\)\//g, '').replace(/\[[^\]]+\]/g, 'x1');
    assert.ok(isPrerenderedPath(url), `${f} is prerendered: add ${url} to isPrerenderedPath, or every view floods /api/csp-report`);
  }
});

test('the cached Event Hub never reads the nonce: the page it shares asks `hubViewer` first', () => {
  const page = read('app/[slug]/page.tsx');
  const reads = page.split('\n').filter((l) => l.includes('.get(CSP_NONCE_HEADER)'));
  assert.deepEqual(reads.map((l) => l.trim()), ['const cspNonce = hubViewer ? null : (await headers()).get(CSP_NONCE_HEADER);']);
});
