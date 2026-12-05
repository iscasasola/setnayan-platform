## 2026-11-30 · feat(social): seven daily Facebook slots, each source coded to its own slot

The owner's ruling (30 Nov): *"we can alot up to 7 posts everyday … 8am 10am 12am 2pm 4pm 6pm 8pm … there will be our daily post, a slot for recognition, boost, etc."*, then *"build all 7 slots"* and *"make sure all has their appropriate coding"*. This supersedes the three daily slots of 28 Nov.

| Manila | Slot | What goes there | Coded in |
|---|---|---|---|
| 08:00 | `morning` | the daily post (planned library) | library import (unchanged) |
| 10:00 | `suppliers` | supplier spotlight: a new shop | `SOURCE_SLOT.vendor_feature` |
| 12:00 | `noon` | the true fact of the week; on a holiday the planned greeting holds 12:00 | `SOURCE_SLOT.usage_fact`, `USAGE_SLOT` |
| 14:00 | `afternoon` | recognition and every post with no slot of its own (badges, milestones, events done, live updates, Sunday totals, Saturday wedding series) | `AUTO_POST_SLOT` |
| 16:00 | `articles` | an Articles teaser | `articles-sweep.ts` stamps `ARTICLES_SLOT` |
| 18:00 | `boost` | the owner's own post, the one he boosts | admin New post stamps `OWNER_POST_SLOT` |
| 20:00 | `evening` | commentable (planned library) | library import (unchanged) |

- `lib/social/governor.ts`:
  - `DAILY_SLOTS` has seven slots, so the daily cap is 7.
  - `reslotKind` is the one place a post's kind is decided: the row's own slot, else its source's (`SOURCE_SLOT`), else 14:00.
  - `slotVerdict` publishes a row only on a slot of its own kind.
  - A move may land on any of the seven slots, and its refusal line names them.
- The flush's taken-slot read counts the holiday greeting against the 12:00 noon slot (`kindsAtHour`).
- Usage-fact drafts move from the next 14:00 weekday to the next free 12:00, still at least 7 days ahead.
- The admin queue grid shows seven rows a day.
- **Migration `20271370741678_seven_daily_social_slots.sql`** (`do-not-auto-merge`, waits for the owner's GO): widens `social_posts_slot_check` to the four new kinds. The one-post-per-slot index needs no change.
- An empty slot stays empty. Nothing is composed just to fill one.

SPEC IMPACT: Supersedes "FACEBOOK POSTING IS AUTOMATIC, IN THREE DAILY SLOTS" (28 Nov). DECISION_LOG row "SEVEN DAILY FACEBOOK SLOTS, EACH WITH ITS JOB" added in the specs corpus (f047ab82).
