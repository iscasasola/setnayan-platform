/**
 * THE ONE SOURCE OF TRUTH FOR THE REPORT-ONLY CSP (moved out of next.config.ts 2026-12-12).
 *
 * Two places send `Content-Security-Policy-Report-Only` and they must never disagree about anything
 * but `script-src`:
 *   • next.config.ts `headers()` sends `CSP_REPORT_ONLY` on EVERY path (`/(.*)`) — the baseline, and the only
 *     policy on whatever middleware skips, on every non-HTML response, and on the prerendered pages (the
 *     cached Event Hub and shop, help articles), whose shared HTML can never carry a nonce.
 *   • middleware.ts REPLACES that header on per-request HTML documents with `cspReportOnlyWithNonce(nonce)`:
 *     the same directives, with a per-request nonce + 'strict-dynamic' added to `script-src`.
 * Both are built from the array below, so no host list is ever copied. Guarded by
 * `lib/csp-nonce-policy.test.ts`.
 *
 * Pure strings, no imports: middleware (edge) and next.config.ts (node, at build) both load this file.
 */

/**
 * REPORT-ONLY CSP (2026-07-30) — the measurement step deferred by the comment above
 * `securityHeaders` in next.config.ts.
 *
 * The deferral is right that a strict `default-src`/`script-src` "would have to
 * enumerate every external origin we load" — and that list is a GUESS until it is
 * measured. Guessing it wrong takes the site down, which is the same long-tail trap
 * that made a fail-closed allowlist the wrong call for `/api/upload`'s media
 * prefixes. So this header BLOCKS NOTHING; it names the origins we believe we use
 * and reports whatever it actually catches to /api/csp-report.
 *
 * ⚠ `'unsafe-inline'` + `'unsafe-eval'` are DELIBERATELY kept in `script-src`. A
 * strict script-src here would fire on Next's own inline hydration bootstrap on
 * every single page load and drown the signal — the unknown worth measuring is the
 * ORIGIN allowlist, not inline-ness. Removing them is a later step that needs a
 * nonce in middleware, and it should be measured on its own.
 *
 * Enforcement is a SEPARATE, owner-reviewed change once the reports are boring.
 * Never flip this to the enforcing header in the same PR that changes the policy.
 *
 * 2026-12-12: that nonce step now exists, still Report-Only — `cspReportOnlyWithNonce` at the bottom of this
 * file, sent by middleware.ts on per-request HTML documents. THIS baseline keeps both keywords and no nonce; it is what
 * every response middleware does not re-stamp carries.
 */
export const CSP_REPORT_ONLY = [
  "default-src 'self'",
  // Origins named in next.config.ts's deferral comment, plus the embeds already trusted by
  // the enforced `frame-src`. Anything MISSING here is precisely what the reports
  // will surface.
  // 🔑 `cdn.jsdelivr.net` is FACE MATCHING, added 2026-09-22 (register LAU-10,
  // whose wording is "the browser protection can be switched on WITHOUT
  // BREAKING FACE MATCHING" — this is the thing it meant).
  //
  // `lib/face-gate.ts` loads MediaPipe from
  // `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm`, and
  // the report-only policy named that host nowhere. Production's
  // `csp_violation_reports` recorded 4 `script-src-elem` violations against it
  // between 2026-08-22 and 2026-09-18 — i.e. the enforcing policy would have
  // broken face matching every time, silently, on somebody's wedding photos.
  //
  // ⚠ BOTH directives are needed, and that is not a copy-paste. MediaPipe
  // loads a LOADER SCRIPT (script-src) and then FETCHES the wasm binary
  // (connect-src). Naming only one leaves the other failing with a different
  // error, which is how a half-fix reads as a mystery.
  //
  // 'unsafe-eval' above already covers the wasm instantiation.
  //
  // ⛔ AND THE VIOLATION REPORTS WERE NOT THE WHOLE ANSWER. face-gate loads TWO
  // hosts — the wasm runtime from jsdelivr AND the model itself from
  // `storage.googleapis.com/mediapipe-models/.../blaze_face_short_range.tflite`.
  // Only jsdelivr ever appeared in `csp_violation_reports`, because the model
  // fetch happens only when face matching actually RUNS, and it rarely does in
  // production yet. A fix driven by the report table alone would have named one
  // host and left the other to fail later, under enforcement, on a real event.
  //
  // 🔑 REPORT-ONLY DATA IS A LOWER BOUND ON WHAT BREAKS. Read the code for the
  // rarely-exercised paths; the table only knows what visitors happened to hit.
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://*.vercel-insights.com https://*.vercel-scripts.com https://challenges.cloudflare.com https://itunes.apple.com https://cdn.jsdelivr.net",
  // ↑ 2026-10-22: `https://*.posthog.com` LEFT both lists with PostHog itself
  // (owner: essential cookies only). Nothing loads from or sends to it now, so
  // a report naming it would mean an analytics SDK came back.
  //
  // ↑ 2026-08-11, both found by `csp-embeds-are-allowed.test.ts` once it was
  // taught to look at SCRIPT hosts, not just `<iframe>` markup we wrote:
  //   • `challenges.cloudflare.com` — Cloudflare Turnstile. `turnstile-field.tsx`
  //     and `turnstile-client.ts` inject its api.js, and the challenge itself is
  //     an IFRAME from the same origin, so it needs BOTH this directive and the
  //     enforced `frame-src` (next.config.ts). Absent from either one, every sign-in,
  //     sign-up, password reset and login-free claim is refused the moment
  //     captcha is switched on — including the owner's.
  //   • `itunes.apple.com` — the Song Bank preview lookup is JSONP
  //     (`lib/itunes-preview.ts` appends a <script src>), so it is a script
  //     origin we have always loaded and never named here. Report-only blocks
  //     nothing, so this was noise in the reports rather than a live break —
  //     but enforcing the old list would have killed song previews outright.
  // NOT added: `connect-src`. Turnstile's own traffic runs INSIDE its iframe,
  // on its own origin. If a parent-context call to it ever appears, that is
  // precisely the report this header exists to raise — do not pre-empt it.
  // `ipc:` / `http://ipc.localhost` — S5 (build-sessions/encoder/S5.md, trap 2):
  // Tauri's custom-protocol IPC on WINDOWS (WebView2) requests
  // `http://ipc.localhost/<command>`; WITHOUT this origin in connect-src, that
  // fetch is a CSP violation and `ipc-protocol.js` permanently latches into its
  // JSON/postMessage fallback for the rest of the session — a self-inflicted
  // version of the exact trap `contract.rs`'s docblock describes. Listing it
  // is NECESSARY for Windows, but NOT SUFFICIENT to reach `InvokeBody::Raw`
  // everywhere: S0 measured that on macOS/WebKit the `ipc://` custom protocol
  // is refused from an `https://` document regardless of this header (mixed
  // content, not CSP) — see `contract.rs`'s own docblock and
  // `ipc-envelope.ts`'s go-live guard, which is why the chosen transport is
  // the base64-JSON envelope on EVERY platform, not just macOS. Guarded by
  // `csp-encoder-ipc.test.ts`.
  // `media.setnayan.com` never resolves — owner ruling 2026-09-05, it is not
  // being set up (S14, build-sessions/encoder/S14.md). Production actually
  // serves the `setnayan-media` bucket from its `r2.dev` dev subdomain
  // (measured live 2026-09-08 against `/download` and the homepage's own
  // rendered asset URLs), which is ADDED alongside the dead host below
  // rather than replacing it. ⚠ CORRECTED 2026-09-22: this said `R2_PUBLIC_URL`
  // was "unset in production today". It IS set (`vercel env ls production` —
  // Secret, added 2026-09-07, one day before the measurement above). It holds
  // the r2.dev host. A future custom domain would still be an ADD, not a swap,
  // because the dev URL is currently the ONLY public path to the bucket —
  // disabling it before a custom domain is Active blacks out 1.11 GB of media.
  // 💳 2026-12-01 (owner, DECISION_LOG 723109bc): Maya Vault tokenises a supplier's card IN THE BROWSER, straight at
  // Maya (its rule: "Card tokenization… MUST be client-side"), so the number never reaches our server. Both of Maya's
  // payment hosts (sandbox and live) — `MAYA_VAULT_BROWSER_HOSTS` in lib/maya-vault.ts, held equal by
  // lib/the-card-goes-straight-to-maya.test.ts.
  "connect-src 'self' https://pg-sandbox.paymaya.com https://pg.paymaya.com https://*.supabase.co wss://*.supabase.co https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://*.r2.cloudflarestorage.com https://media.setnayan.com https://pub-37d64fe618584c2981a88610a55dd439.r2.dev https://*.vercel-insights.com https://cdn.jsdelivr.net https://storage.googleapis.com ipc: http://ipc.localhost",
  // 🔴 ADDED 2026-08-11. This directive was MISSING ENTIRELY, and its absence was
  // a live outage scheduled for whenever someone enforces this draft: with no
  // `frame-src`, frames fall back to `default-src 'self'`, so EVERY embed on the
  // site — YouTube, Vimeo, Instagram, TikTok, the vendor OpenStreetMap panel
  // (fixed only days ago) and the Turnstile challenge (fixed in this same pass) —
  // becomes a silent grey box. The exact failure this whole file is about.
  //
  // It also cost us the signal in the meantime: with everything falling back to
  // 'self', every legitimate YouTube embed reports a violation, so real findings
  // would arrive buried in noise about things we already decided are fine.
  //
  // ⚠ THIS IS A COPY OF THE ENFORCED LIST (next.config.ts), AND A COPY IS A DRIFT WAITING TO
  // HAPPEN — so it is not left to discipline. `csp-embeds-are-allowed.test.ts`
  // fails if the enforced list gains a host this one lacks. The chain is anchored
  // in code at both ends: source iframes/scripts → enforced list → this draft.
  "frame-src 'self' https://www.youtube-nocookie.com https://www.youtube.com https://player.vimeo.com https://www.instagram.com https://www.tiktok.com https://www.openstreetmap.org https://challenges.cloudflare.com",
  // ⚠ `https://tile.openstreetmap.org` added 2026-09-20 with the Add-manually
  // address pin. The map is raster TILES as <img> (BranchPinMap — no Leaflet),
  // so it needs img-src, not the frame-src that next.config.ts's 2026-08-08 note is
  // about. Those are two different maps and two different directives: that one
  // was an <iframe> embed rendering a grey box, this one is tiles.
  //
  // 🔑 IT IS NOT BROKEN TODAY, AND THAT IS EXACTLY WHY IT IS EASY TO MISS. The
  // ENFORCING header (next.config.ts `securityHeaders`) declares only frame-ancestors + frame-src, so images
  // are unrestricted and the tiles load. This list is the REPORT-ONLY policy —
  // the dress rehearsal for enforcement. Leaving a known-good host out of it
  // means every pin drop files a violation report, and the day anyone promotes
  // this policy the map goes blank with nothing in the diff to explain it.
  //
  // ⚠ `https://*.mzstatic.com` + `https://images.unsplash.com` (img-src) and
  // `https://*.itunes.apple.com` (media-src) added 2026-10-13 — the live quality
  // sweep found the report-only policy refusing 62 song covers on every
  // onboarding page (iTunes artwork, `is1-ssl.mzstatic.com` and its is2–is5
  // siblings) and the Maria & Jose sample wall's photographs on /tour/gallery
  // (seeded from `scripts/seed-sample-event-maria-jose-*.sql`). Both are images
  // the product shows on purpose; Apple's artwork may not be re-hosted, so the
  // host is named rather than self-hosted. The 30-second preview the same song
  // row plays is Apple's too (`audio-ssl.itunes.apple.com`) — media-src.
  // Guard: `lib/csp-names-the-third-party-images.test.ts`.
  "img-src 'self' data: blob: https://media.setnayan.com https://pub-37d64fe618584c2981a88610a55dd439.r2.dev https://*.r2.cloudflarestorage.com https://*.supabase.co https://i.ytimg.com https://tile.openstreetmap.org https://*.mzstatic.com https://images.unsplash.com",
  "media-src 'self' data: blob: https://media.setnayan.com https://pub-37d64fe618584c2981a88610a55dd439.r2.dev https://*.r2.cloudflarestorage.com https://*.itunes.apple.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  'report-uri /api/csp-report',
].join('; ');


/** The request header middleware forwards the per-request nonce on (read with `(await headers()).get(CSP_NONCE_HEADER)`). */
export const CSP_NONCE_HEADER = 'x-nonce';

/** A nonce Next's own `getScriptNonceFromHeader` accepts: base64 of a random UUID (128 bits of randomness). */
export function newCspNonce(): string {
  return btoa(crypto.randomUUID());
}

const NONCE_SHAPE = /^[A-Za-z0-9+/_-]+={0,2}$/;

/**
 * `CSP_REPORT_ONLY` with a nonce in `script-src`, for HTML page documents (middleware.ts).
 *
 * ONLY `script-src` changes; every other directive is the baseline's, byte for byte:
 *   `'nonce-…'`       — Next puts this nonce on its own inline/bootstrap scripts when it finds it in the
 *                       request's CSP header (app-render's `getScriptNonceFromHeader`); our dynamic server
 *                       components read it from `x-nonce`.
 *   `'strict-dynamic'`— scripts a nonced script inserts (Turnstile, the iTunes JSONP, MediaPipe's loader,
 *                       next/script `afterInteractive`) inherit its trust, so the host list is not needed by
 *                       CSP3 browsers.
 *   `'unsafe-inline'` + the https hosts — the fallback for browsers without nonce / strict-dynamic support.
 *                       Browsers that DO support nonces ignore `'unsafe-inline'` once a nonce is present
 *                       (that is the point: every un-nonced inline script now files a report), and ignore the
 *                       host list under 'strict-dynamic'.
 *   `'unsafe-eval'`   — kept: MediaPipe's wasm instantiation in lib/face-gate.ts (see the note above).
 *
 * Throws on a malformed nonce rather than emitting a policy Next would silently ignore.
 */
export function cspReportOnlyWithNonce(nonce: string): string {
  if (!NONCE_SHAPE.test(nonce)) throw new Error('cspReportOnlyWithNonce: malformed nonce');
  let replaced = 0;
  const out = CSP_REPORT_ONLY.split('; ').map((directive) => {
    if (!directive.startsWith('script-src ')) return directive;
    replaced += 1;
    const sources = directive.slice('script-src '.length).split(/\s+/);
    const self = sources.filter((s) => s === "'self'");
    const rest = sources.filter((s) => s !== "'self'");
    return ['script-src', ...self, `'nonce-${nonce}'`, "'strict-dynamic'", ...rest].join(' ');
  });
  if (replaced !== 1) throw new Error('cspReportOnlyWithNonce: CSP_REPORT_ONLY must carry exactly one script-src');
  return out.join('; ');
}
