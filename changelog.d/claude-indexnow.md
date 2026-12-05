## 2026-12-05 · feat(seo): IndexNow — Bing hears about a changed page right after the deploy

Bing Webmaster's top recommendation for setnayan.com. Google does not read IndexNow (Search Console's "Request
indexing" is its equivalent).

- `apps/web/lib/indexnow.ts` — the key (public by design), sitemap reader, "changed since" picker, POST bodies.
- `/indexnow-key.txt` — the key file Bing fetches to prove the sender runs the site (a static route; no Vercel route cost).
- `apps/web/scripts/indexnow-submit.ts` + `.github/workflows/indexnow.yml` — after every successful `deploy-prod`,
  waits until production serves the deployed commit, then sends every sitemap page whose `<lastmod>` moved since the
  last successful send. Hand-dated marketing pages are sent by hand: Actions → indexnow → Run workflow → `urls`.
  Fails loud if the live key file is missing or wrong. No secret needed.
- **Fix found on the way:** the articles sitemap dated each page by its last edit, so a Journal article written
  ahead and made public on its date (the 4 Dec one) showed as 28 Nov — weeks old to every crawler, and invisible to a
  "changed since" send. `lastmod` is now the later of `updated_at` and `published_at`.

🔒 `apps/web/lib/indexnow.test.ts`

SPEC IMPACT: None (no product behaviour; search-engine plumbing only).
