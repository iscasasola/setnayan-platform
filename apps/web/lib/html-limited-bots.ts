/**
 * Which visitors get every page's title, description, canonical and share card INSIDE `<head>`.
 *
 * 🔎 WHY THIS EXISTS (measured live 2026-12-05). Next.js 15 streams a page's metadata: when
 * `generateMetadata` waits on a database read, the `<title>`, `<meta name="description">` and
 * `<link rel="canonical">` arrive in the BODY, tens of kilobytes after `</head>`. A browser and
 * Googlebot run the page's script and move them up; a reader that does not run script does not.
 * Next.js sends the blocking `<head>` only to the bots on its own list — and that list has no AI
 * answer engine on it. On /for-suppliers, ClaudeBot, PerplexityBot and ChatGPT-User got `</head>`
 * at byte 13,807 and the `<title>` at byte 55,607; Bingbot (on the list) got it at byte 4,066.
 * The answer engines robots.ts welcomes were reading our pages with no title in the head.
 *
 * NEXT.JS'S OWN LIST is copied below word for word (next 15.5,
 * `dist/shared/lib/router/utils/html-bots.js`), because setting `htmlLimitedBots` REPLACES it —
 * leave one out and Bing, Facebook or WhatsApp previews lose their head instead.
 * Then the readers we add: every answer engine robots.ts names, plus their user-triggered fetchers.
 *
 * Held by `lib/html-limited-bots.test.ts`.
 */
export const NEXT_DEFAULT_HTML_LIMITED_BOTS =
  '[\\w-]+-Google|Google-[\\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight';

/** AI answer engines and their on-demand fetchers. None of them runs a page's script. */
export const AI_READERS = [
  'ClaudeBot',
  'Claude-User',
  'Claude-SearchBot',
  'ChatGPT-User',
  'OAI-SearchBot',
  'PerplexityBot',
  'Perplexity-User',
  'meta-externalagent',
  'meta-externalfetcher',
  'MistralAI-User',
  'DuckAssistBot',
  'YouBot',
] as const;

export const HTML_LIMITED_BOTS = new RegExp(`${NEXT_DEFAULT_HTML_LIMITED_BOTS}|${AI_READERS.join('|')}`, 'i');
