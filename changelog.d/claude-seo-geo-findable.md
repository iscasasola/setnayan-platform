## 2026-12-05 · fix(seo): articles share their own card; AI answer engines get titles in the head

Live crawl of all 485 sitemap URLs (2026-12-05). Help, feature and supplier pages were clean; these were not:

- **Every article shared the homepage's share card.** All 82 `/articles/{slug}` pages (and the `/articles` feed) carried `og:title` "Setnayan · The home of every Filipino celebration", `og:url` the homepage and `og:type` website — a link posted to Facebook or Messenger previewed as the homepage. Each article now names its own og/twitter title, url, `article` type, published/modified time, author and tags, with the brand picture named again (Next.js merges openGraph shallowly).
- **Article descriptions were 176–180 characters** (the 180-character card excerpt), cut off in Google. Now `articleMetaDescription`: the body flattened and cut at a word near 155.
- **Journal articles' JSON-LD** now joins the site's one Organization (`@id …/#organization`, with logo) as publisher, and carries `image`, `description` and `inLanguage`.
- **AI answer engines got metadata streamed into the body.** Next.js 15 sends the blocking `<head>` only to bots on its own list, which has no AI reader on it: on /for-suppliers ClaudeBot, PerplexityBot and ChatGPT-User got `<title>` at byte 55,607, after `</head>` at 13,807. `htmlLimitedBots` now = Next's list (copied whole, test compares it to the installed Next) + the answer engines (`lib/html-limited-bots.ts`).
- `/articles` added to `sitemap-static.xml` — each article was listed, the feed linking them was not.

Guards: `lib/html-limited-bots.test.ts`, `lib/articles-share-their-own-card.test.ts`.

SPEC IMPACT: None.

**Addendum — where Setnayan is based.** The site-wide Organization JSON-LD now says `addressLocality: Quezon City`, `addressRegion: Metro Manila` (was country only). City only, no street, by owner ruling 2026-12-05.

SPEC IMPACT (addendum): DECISION_LOG.md row 2026-12-05 "PUBLIC ADDRESS IS CITY ONLY: QUEZON CITY".

**Addendum — Sign in description covers every event.** `/login` and `/forgot-password` meta descriptions said "One account for couples planning their wedding"; now "One account for hosts planning any event". Owner 2026-12-05, "Yes, change it" (the line shows under "Sign in" in Google's sitelinks). The snippet's pardon in `doors-are-designed.test.ts` is removed, so the guard now covers it.

**Addendum — Our Story speaks to every event.** Google showed /our-story as "Setnayan is a Filipino wedding platform". The page, its meta description, keywords and the manifesto (`OurStory.tsx`) now say "event" (house word — never "celebration", which the copy guards block), the story names a walk-in, the candles and "I do" instead of vows only, and the CTA opens `/start` ("Start your event · free") instead of `/onboarding/wedding`. The Google Drive / YouTube explanations Google's OAuth reviewers read are kept. Owner 2026-12-05, "Yes, rewrite it" → "Yes, ship it".
