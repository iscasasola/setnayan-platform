## 2026-12-02 · feat(visits): each visit is counted under the ad that brought it

Owner, 2 Dec: *"collect the data for analysis … so when we try to assess our progress, we can study how to approach it."* The five Facebook ads drew ~265 visits on day one and 0 sign-ups, and the visit count could not say which ad sent a visitor or where they stopped: `utm_source` was read off the current URL, so only the landing page was tagged and every later page (/open-shop, /onboarding/…, /signup) looked organic.

- Migration `20271374749851_visits_know_the_ad.sql`: `site_visit_days.ad` (our ad code, CHECK `^[a-z0-9_-]{0,64}$`, in the row key) and an 8-argument `record_site_visit(…, p_ad)`; the 7-argument shape stays and forwards with `ad = ''`. Grants unchanged (service role only).
- `adOfVisit` (`lib/visits/visit-capture.ts`): the landing URL's `utm_campaign`, else the existing 7-day `sn_first_touch` cookie's — so a visitor from an ad is counted under that ad on every page they reach. Nothing new is stored in the browser and no new identifier exists.
- Privacy page § Counting visits: one line saying the totals also note which of our ads a visit came from, by the ad's short code.

Tests: new `lib/visits/visits-know-the-ad.test.ts` (5); `visits-are-private.test.ts` now pins `p_ad`; `site-visits.db.test.ts` asserts per-ad rows, the CHECK refusing a non-ad word, the old shape still counting, and anon/authenticated refused (7/7 on the replay).

SPEC IMPACT: Privacy notice gains one line (ad code on visit totals). No personal data added.
