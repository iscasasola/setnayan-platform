/**
 * stale-claims.ts — the names and claims that must never reach a search engine or an AI assistant again
 * (Build 6 Lane K, owner 10 Nov 2026: *"update them all as well"*).
 *
 * ONE list, read twice: by the daily SEO audit (`runSeoHealthChecks`, against the SERVED `/llms.txt`) and by the CI
 * guard (`lib/seo/answer-engines-read-todays-product.test.ts`, against the rendered file and the public pages'
 * structured data). A retired name that slips back into either is caught by both.
 *
 * Each entry says WHY it is wrong — a pattern with no reason gets deleted the first time it is inconvenient.
 * PURE: no I/O.
 */
export type StaleClaim = { pattern: RegExp; why: string };

export const STALE_CLAIMS: readonly StaleClaim[] = [
  // The plan a person sees is "Ultra" (owner 2026-10-23). `enterprise` survives only as an internal key and SKU id.
  { pattern: /\bEnterprise\b/, why: 'the top supplier plan is called Ultra (owner 2026-10-23)' },
  { pattern: /\bCustom plan\b|\bCustom tier\b/i, why: 'the negotiated Custom tier was retired 2026-11-06 — Ultra add-ons replace it' },
  // The old Hub plan name was folded into Event Pro; "Pro Event Hub" is the same retired product in other words.
  // (Written with \s+ so this file never spells the old name — `lib/the-old-hub-plan-name-is-gone.test.ts`.)
  { pattern: /Event\s+Hub\s+Pro\b|Pro\s+Event\s+Hub/i, why: 'the old Hub plan name is retired — the paid event plans are Event Plus, Event Pro and Event Ultra' },
  { pattern: /4-in-1/i, why: 'the "4-in-1 Event Hub" description was removed as untrue in Build 6 Lane J' },
  // The token wallet was retired 2026-05-11 (token-economy-is-retired.test.ts holds the code side).
  { pattern: /token wallet|\btokens?\b/i, why: 'the token wallet is retired (2026-05-11) — prices are PHP-direct' },
  // "Gallery" was renamed Memories; a guest's photos live in Memories.
  { pattern: /\bgallery\b/i, why: 'the guest photo place is called Memories — the old word is retired (owner 2026-10-23)' },
  // Nothing in the app builds proposals — the line was in llms.txt with no code behind it.
  { pattern: /Proposal Builder/i, why: 'no proposal builder exists in the app (grep finds it only in old llms.txt copy)' },
  // No public API in V1 (CLAUDE.md, settled).
  { pattern: /\bread API\b|\bpublic API\b/i, why: 'there is no public API in V1 (a settled decision in CLAUDE.md)' },
  // Setnayan AI is not sold on its own since 2026-11-04 — it comes inside Event Pro and Event Ultra (AI_INCLUDED_PLAN_SKUS).
  { pattern: /Setnayan AI (?:costs|is sold|for ₱)|buy Setnayan AI\b/i, why: 'Setnayan AI is not sold on its own (owner 2026-11-04)' },
  // L9 P4 · P5 · P15 (brand.md claim 3): a price promise in other words.
  {
    pattern: /free for life|always free|stays free|free to\s+stay|no end date|nothing expires/i,
    why: 'a price promise (brand.md claim 3) — say what is free today, never that it stays free',
  },
  // G8b (owner 28 Nov, confirmed 29 Nov): "kept for life" never carries "free" beside it.
  {
    pattern: /for life,? free\b|free,? for life|(?:kept|online),? free\b|720p copy,? free\b/i,
    why: '"kept for life, free" is a banned price promise (brand.md claim 3) — say "kept for life"',
  },
  // L9 P8 (brand.md claims 8 · 9): no iPhone app and no Apple renewal line until Apple approves the app.
  { pattern: /\biPhone app\b|Settings › Apple ID/, why: 'the iPhone app is not approved yet (brand.md claim 8)' },
  // 🎟 …and since the 18 Nov 2026 re-cut, Event Plus no longer carries it for new buyers (Plus works with no suppliers).
  {
    pattern: /Setnayan AI (?:comes|is included) (?:with|inside|in) Event Plus\b|Event Plus (?:adds|includes|carries) Setnayan AI/i,
    why: 'Setnayan AI comes with Event Pro and Event Ultra, not Event Plus (owner 2026-11-18)',
  },
  // 🪦 RETIRED NAMES (L9 P34, 27 Nov 2026) — none may come back to what search engines and AI read.
  { pattern: /\bPatiktok\b/, why: 'Patiktok was retired (owner 2026-11-20, lib/retired-products.ts) — /patiktok redirects' },
  { pattern: /\bPakanta\b|\bMusic Maker\b/, why: 'Music Maker was retired (owner 2026-11-20, lib/retired-products.ts) — its old Pa- name too' },
  { pattern: /\bReal Stories\b/i, why: 'Real Stories was retired with the blog (PR #7847, 2026-11-16) — the stories are Articles' },
  { pattern: /\bPailaw\b|\bPabati\b|\bCamera Bridge\b/i, why: 'a retired product name — not sold and not in the app' },
  // The supplier plans are Free · Plus · Pro · Ultra (CLAUDE.md §1): "Max" and "Solo" are retired plan words.
  { pattern: /\bMax plan\b|\bSolo plan\b|\bSupplier Solo\b/i, why: 'the supplier plans are Free · Plus · Pro · Ultra — Max and Solo are retired names' },
  // An unqualified "No" to the commission question is the error every AI repeats (google-ai-says-2026-11-10.md §5).
  {
    pattern: /take a commission\?\*\*\s*No\b/i,
    why: 'suppliers pay a booking fee — "No" alone is the half-truth AI repeats as "keep 100%"',
  },
];

/** Every stale claim found in `text`, with the matched words — empty when clean. */
export function findStaleClaims(text: string): { match: string; why: string }[] {
  const out: { match: string; why: string }[] = [];
  for (const c of STALE_CLAIMS) {
    const m = text.match(c.pattern);
    if (m) out.push({ match: m[0], why: c.why });
  }
  return out;
}
