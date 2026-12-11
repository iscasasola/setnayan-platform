## 2026-12-12 · feat(security): a per-request script nonce in the report-only CSP — measured, blocks nothing

The report-only CSP's own docblock deferred this: "removing `'unsafe-inline'` needs a nonce in middleware and
should be measured on its own". This is that measurement, and it is still **Report-Only** — no response gains an
enforcing header; the enforced `Content-Security-Policy` stays exactly `frame-ancestors` + `frame-src`.

- **One source of truth.** `CSP_REPORT_ONLY` (every directive, every host, all its history comments) moved from
  `next.config.ts` to `lib/csp-policy.ts`; `next.config.ts` imports it unchanged. `cspReportOnlyWithNonce(nonce)`
  derives the middleware variant from that same list: only `script-src` changes, to
  `'self' 'nonce-…' 'strict-dynamic'` + the old `'unsafe-inline' 'unsafe-eval'` and https hosts as the
  old-browser fallback. `'unsafe-eval'` stays for MediaPipe's wasm (`lib/face-gate.ts`).
- **Middleware (`lib/csp-nonce.ts`).** On HTML documents drawn per request it mints a nonce, forwards the policy to
  the render as `content-security-policy-report-only` (Next 15 parses the nonce from it; a client-sent
  `content-security-policy` is dropped because Next reads that one first) plus `x-nonce`, and sends the same policy
  as the response's `Content-Security-Policy-Report-Only`, replacing next.config.ts's baseline on that response.
- **Prerendered pages keep the baseline, untouched:** the cached Event Hub (`/[slug]/cached/[key]`), the cached shop
  (`/v/[slug]/cached`), `/help/[slug]`, middleware's own supplier 404 and `public/*.html`. One shared copy cannot
  carry a nonce, so every script on every view would file a report. Judged on the path rendered (the rewrite's
  target). Remainder: an address no route matches draws `/_not-found`, which middleware cannot know, so those 404
  pages do report.
- **Our inline scripts.** `OfflineViewerScript` takes a `nonce` from the signed-in layouts, the live event page
  (never on the cached hub, which shares that function) and `RoomSavedMark`. Other inline scripts of ours still
  have none and will report; no page was made dynamic. JSON-LD is data, not script.
- **Guards.** New `lib/csp-nonce-policy.test.ts` (nonce shape via Next's own parser, the full directive set
  byte-identical to the baseline, Report-Only only, request/response plumbing). The CSP guard tests that read
  `next.config.ts` now read `lib/csp-policy.ts` too; no assertion was loosened.

SPEC IMPACT: None
