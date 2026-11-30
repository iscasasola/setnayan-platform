## 2026-11-30 · feat(social): real usage facts become one Claude-drafted Facebook post a week

The owner's ask (30 Nov): the app keeps collecting true usage facts and Claude drafts posts from them in the library's voice. A fact may come back in a later week with a new angle ("post can repeat but executed differently, so we will always have something to share"). Drafts are "Scheduled 7 days ahead", so the owner reads them on the queue page and pulls any he dislikes. Stage 1 plan: https://claude.ai/artifact/S1dKLo4pp6m2ExtPahpLfe.

- **Migration `20271369549022_social_usage_facts_for_drafted_posts.sql`** (`do-not-auto-merge`, waits for the owner's GO):
  - `social_usage_real_facts()`: the ONE reader of every fact a post may state. It leaves out test, sample and internal data by the rules of `social_milestone_real_counts()`. Aggregates only. service_role only.
  - `social_usage_fact_snapshots (day, fact_key, value)`: the daily history behind "in the last 30 days". Admin-only RLS.
  - `social_posts.source_type` gains `usage_fact`.
  - `social_publish_settings.usage_fact_autopost_enabled`: **default OFF**.
- **`lib/social/usage-facts.ts`** (pure):
  - Counts are shown only as milestone-ladder round totals (10, 25, 50…). A median waits for 50 cases. Event kinds are named, never counted.
  - Rotation picks the fact told longest ago, with a new angle on a repeat.
  - Prompt: the facts exactly as shown, four library posts, and the earlier posts about the fact.
  - **The fact check is code:**
    - Every number must be a given fact.
    - No money, "free", percentages, banned words or claims (docs/brand.md), or pain-point openers.
    - Links go only to known pages.
    - No near-copy of an earlier post about the same fact.
- **`lib/social/usage-facts.server.ts`**, run by the flush after the live composer:
  - It writes the snapshot once a day.
  - When the switch is on and `ANTHROPIC_API_KEY` is set, it drafts once an ISO week with `claude-opus-5-5`, with one retry told why.
  - It queues the post `scheduled` on a free 14:00 Monday–Friday at least 7 days out. Weekends stay free for the Sunday totals and the Saturday wedding series.
  - Nothing new posts: `flush.ts` dispatches the row like any other.
- Guards:
  - `lib/social/usage-facts.test.ts`: the prod numbers of 30 Nov round as planned, invented numbers and banned words are refused, rotation, the weekday slot, and every linked page exists.
  - `tests/db/social-usage-facts-real-data-only.db.test.ts`: sample and internal usage is left out, the totals equal the milestone count, plus grants, RLS and the default-OFF switch.
- Not in this PR: a "Usage fact" label on the admin queue chip (the row shows its raw type, as `library` and `live_update` already do), and a one-tap "Did this help?" for `feature_reviews`, which needs a drawing first.

SPEC IMPACT: Adds a fourth Facebook auto-post source, usage-fact posts at 14:00 on weekdays, off until the owner switches it on. DECISION_LOG row "REAL USAGE FACTS BECOME CLAUDE-DRAFTED POSTS" added in the specs corpus.
