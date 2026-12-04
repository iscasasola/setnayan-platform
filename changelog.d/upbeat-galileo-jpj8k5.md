## 2026-12-01 · feat(admin/facebook-ads): ad groups — several ads in one ad set, carousel + video, up to 5 texts

Owner, 1 Dec 2026: five sign-up ads (3 supplier, 2 host) had to be made by hand in Meta Ads Manager, because the
admin tool built one campaign + one ad set PER AD, and at ₱100/day an ad set never leaves Meta's learning phase.

- **New ad group** (Admin → Studio → Facebook ads → *New ad group*, `?view=group`): one audience (Suppliers or
  Hosts), one goal (site visits or reach), up to 6 ads, ONE daily amount for the whole group. Built on Meta as one
  campaign + ONE ad set with a lifetime budget of per-day × days (never a daily budget), every ad inside it, all
  born PAUSED; spending starts only through `mayActivate()` exactly as before.
- **Formats:** photo · carousel (3–5 cards, photo + link + headline each) · video (an uploaded 4:5 and/or 9:16 file;
  Meta fetches it by URL, the group waits as *next up* until Facebook has processed it).
- **Up to 5 texts and 5 headlines per ad**, sent as Meta's text options (`asset_feed_spec`,
  `DEGREES_OF_FREEDOM`) for photo and video; a carousel's texts each become their own ad in the same ad set.
- **No A/B test ad set for groups** — a second ad set restarts learning; Meta already favours the better ads.
- **The cap holds:** one group = one `meta_ads` row = one reservation (per-day × days × (1 + VAT)) through
  `insertAdWithinCap`; over the cap nothing is created. One group takes one "running at once" place.
- **No migration.** A group is a `meta_ads` row whose `creative.ads` holds the ads (`lib/social/meta-ads/group.ts`).
  Uploads go to a new admin-only `ad-media/` folder in the media bucket (public, so Meta can fetch).
- Tests: `lib/social/meta-ads/a-group-is-one-ad-set.test.ts` (15), every Meta call to a recorder, nothing real.

SPEC IMPACT: DECISION_LOG row 2026-12-01 (ad groups in the admin Facebook ads tool).
