# Articles: #8815 and #8816 hand-over (10 Dec 2026, 00:55 Manila)

## The verdict

**There is no stack.** #8816 and #8815 are two competing builds of Articles Stage 1. They change the same tables, triggers and policies with different column names (`is_anonymous` vs `posted_anonymously`). **They cannot both merge.**

**#8815 is the canonical one.** It holds Stages 1–5 and the owner's 6 Dec comment rule, and it already carries #8816's two missing pieces (commit `ca1a053b5a`):
- the Creators and admin analytics readers leave out anonymous posts;
- Admin › Business edits the post limit.

## Where each PR stands

| PR | Head | State |
|---|---|---|
| #8815 `claude/happy-brown-h129rn` | `473aa25b0466d13f9636317dde9a3b4ae7a1035a` | `main` merged in, plus two review fixes. Pushed 00:55. CI was running on it when this was written. |
| #8816 `claude/admiring-maxwell-4rtzcz` | `d9c714ad756583e8a127711f53bcd3ae166d811b` | **Red, 5 checks:** DB replay 2, 4 and 7 of 10, typecheck + lint, unit 2/3. It conflicts with `main` in `admin-jobs.generated.ts`. I put it on hold: its title now starts `DO NOT AUTO-MERGE · … superseded by #8815`. I did not merge `main` into it, so as not to spend CI on a PR that must not merge. **Recommend closing it** (the controller's call). |

## What I did on #8815 (`473aa25b04`)

**Merged `origin/main`.** Three conflicts:
- `lib/ugat/screens.generated.json`: rebuilt with `pnpm ugat:screens`.
- `supabase/security/exposure-surface.baseline.txt`: rebuilt with `pnpm exposure:baseline`. Against `main`'s baseline it adds 92 lines and removes 9, all from this PR's own migrations.
- `lib/preparation.ts`: kept both sides, the PR's `source_href` link and `main`'s `checklistItemNote`.

**Fix (a), `lib/articles.server.ts`.** The "Writer" tag now needs the reply's `posted_anonymously` to match the post's. Before, the tag unmasked an anonymous writer.

**Fix (b), migration `20271384112618` § 4.** The new trigger `article_rows_written_now` runs on both article tables. For the authenticated and anon roles it pins `created_at` to `now()` on insert and keeps the old value on update. The trigger function is revoked from every role.

**Ran here, all passing:**
- unit tests for Articles, anonymous, checklist and preparation: 197 of 197;
- DB tests `articles-wait-for-a-reply`, `articles-honest-anonymous-comments`, `anon-rpc-surface` and `exposure-freeze`: 33 of 33.

**Not run here:** full typecheck (stopped when the disk filled), the other DB suites (running in the background when this was written), and the full preflight. CI covers them.

⚠ **The disk filled at about 00:52.** 120 MB were left on the 460 GB Data volume. Stopping my own typecheck freed swap. Other sessions should watch disk space.

## Migrations: #8815, in order

Blobs are at `473aa25b04`. Every one is unchanged from `477fc015d` except file 8.

| # | File | Blob | What it does |
|---|---|---|---|
| 1 | `20271379713767_articles_honest_anonymous_comments.sql` | `ee33bf12968fea2cc2d04c6b48fd2fba71d5363e` | **Changes live tables:** `creator_chapters` and `creator_chapter_replies` (+`posted_anonymously`, +`held_at`), `platform_settings` (+post-limit columns, empty), `user_reports` (the reason check is replaced). Replaces the 4 public read policies. Adds the rate, hold and report triggers. |
| 2 | `20271380934589_articles_threads_and_helpful_votes.sql` | `5759b8e9945dd590b36c7c9d3af9d5489789cc61` | Changes live `creator_chapter_replies` (+`parent_reply_id`). **New** `article_helpful_votes` (RLS on). |
| 3 | `20271381628477_articles_spaces_and_follows.sql` | `aa680d8f67499c52eac752e0266c6b000c01ae2f` | **New** `article_spaces` (8 rows seeded) and `article_space_follows` (RLS on). Changes live `creator_chapters` (+space). |
| 4 | `20271382187779_notification_type_article_reply.sql` | `c7fb97af18b4040f36a0e3c80926ba252320ca83` | Adds a value to the `notification_type` enum. |
| 5 | `20271382571649_articles_replies_to_you.sql` | `3fb55c34619129b57cacc738c462f514cca4d433` | **New** `article_reply_email_optins` (RLS on). A bell trigger writes to `notifications`. |
| 6 | `20271382968264_articles_answers_polls_and_right_of_reply.sql` | `f03ce6ae05b07c8d7b049e8e2afa60621fcda054` | **New** `article_answers`, `article_polls` and `article_poll_votes` (RLS on). Changes live replies (+`right_of_reply`). |
| 7 | `20271383194147_articles_already_asked_event_line_proof_marks_short_version_saves.sql` | `c1198f54b79ad18f35cff9acae4d57a8003d77c1` | **Changes live tables:** `users` (+`article_proof_marks`), `creator_chapters` (+4 `event_line_*` columns), `event_checklist_items` (+`source_href` and a CHECK). **New** `article_short_versions` (RLS on). |
| 8 | `20271384112618_articles_wait_for_a_reply_and_five_minute_edits.sql` | **`9b0f23088efff5f93530a2007df9e285bbaf4415`** (was `261029c0…`) | Drops `platform_settings.articles_replies_per_window`, a column file 1 adds. Adds the edit-window trigger and, new, the `created_at` pin (§ 4). |

**#8816's one migration:** `20271378851984_articles_speak_anonymously_and_honestly.sql`, blob `4348f58050c103ef9efd407d123d4968a24adf58`. It changes the same live tables. **Never run it alongside #8815.**

## The comment rule

#8815 builds the owner's 6 Dec words exactly:
- one comment, then wait for someone else to answer it;
- replies are unlimited;
- 5 minutes to edit.

But that ruling (specs PR #76) and the drawing approval (specs PR #74) are both **still open PRs** on Setnayan-specs. The corpus `DECISION_LOG.md` on main doesn't hold them yet.

## Findings on #8815 (file:line, defect, scenario)

1. **FIXED in `473aa25b04`.** `lib/articles.server.ts` (the `writer:` field of each reply). The Writer tag ignored anonymity. Someone posts anonymously, then replies under their own name; the named reply wore "Writer" and unmasked them.
2. **OPEN.** Migrations `20271379713767:199` and `20271384112618:129` (`article_rate_guard`). The post limit runs only on an INSERT that is already `published`. Insert a draft, then update its status to `published`, and nothing counts it, even while the limit is unset (it no longer fails closed). `setChapterAudience` (`creator/actions.ts`, near line 490) takes exactly this path. *Fix:* run the guard on an UPDATE that sets `status` to `published`, and count by the time it was published.
3. **FIXED in `473aa25b04`.** Migration `20271384112618:30` and `:159`. A client could set `created_at`:
   - a backdated comment is never the "latest", so the wait rule never applies;
   - a future-dated reply can be edited for ever;
   - a backdated post is never counted.
4. **OPEN.** Migration `20271383194147:166` and `articles.server.ts` (proof marks and the event line). Both are stamped on anonymous rows, and the switch is account-wide. "Booked this supplier · completed" plus the event type lets that supplier narrow down who wrote an anonymous complaint. *Fix:* never stamp either on an anonymous row.
5. **OPEN.** Migration `20271379713767:231` and `20271382968264:123`. The hold checks only the title and body, not polls. An anonymous poll "Is <shop> a scam?" goes up with no hold, no report and no bell to the shop.
6. **OPEN, cost.** `lib/article-short-version.ts:27` and `articles/[slug]/page.tsx:74`. When the model's lines fail the check, nothing is stored, so every page view (signed out too) makes another model call. *Fix:* record the failed try and wait before trying again.
7. **OPEN.** Migration `20271382968264:226` and `20271379713767:97`. A shop name matches as a plain substring. A shop named with a common word gets a bell and a pinned "Reply from …" slot under every comment containing that word, and floods the hold desk. #8816 had word-edge matching.
8. **NOTE (the owner's ruling).** Migration `20271384112618:143`. Replies have no limit at all. Each reply rings up to two bells, with no cap. This is a spam risk to put to the owner.
9. **LOW.** Migration `20271379713767:83`. `article_names_a_supplier` is SECURITY DEFINER, callable by any signed-in account, and returns any `vendor_profiles` id, including shops that aren't live. A probe for hidden shops by name.

**Checked and correct:**
- RLS is on at CREATE for all 7 new tables.
- Votes, poll votes, follows and opt-ins are own-rows only, and inserts require `user_id = auth.uid()`.
- The public read policies exclude anonymous and held rows.
- `held_at`, `removed_at`, `right_of_reply` and the vendor columns can't be forged from the browser.
- Bell and email text say "Anonymous".
- JSON-LD and page data carry no account ids.
- Admin "Show it" is behind `requireAdmin`.

## Fix list for the new account (controller, 10 Dec)

Findings 2 and 4–9 above, in this order. Each fix that touches SQL lands **inside #8815's own migration files, before the owner's migration GO**, so the blobs settle once. Every GO then pins to the final blobs.

1. **Finding 2: draft → published skips the post limit.** In `article_rate_guard`, also fire on an UPDATE that changes `status` to `published`. Count posts by the time they were published, not by `created_at`. Add a DB test that inserts a draft as `authenticated`, publishes it over the limit, and expects `articles_slow_down`; also with the limit unset, expecting `articles_limit_not_set`.
2. **Finding 4: proof marks and the event line on anonymous rows.** Never stamp or show either on a row with `posted_anonymously = true`, in the SQL stamp and in `articles.server.ts`. Add a guard test.
3. **Finding 5: polls aren't held.** Run the supplier-name hold on the poll question and its choices, and file it on the desk like a held comment.
4. **Finding 6: short-version model calls repeat.** Record a failed try, and wait before trying again. Guard against several page views starting calls at once.
5. **Finding 7: substring shop match.** Match shop names on word edges (#8816's `article_named_shop` did it) and order the match deterministically.
6. **Finding 8: replies are unlimited (owner's ruling).** Don't add a limit without the owner. Put the spam risk to him, and suggest capping bells per post per day.
7. **Finding 9: hidden-shop probe.** Make `article_names_a_supplier` return only live shops, or no id at all to callers who aren't privileged.

## Next

1. Ship reviews #8815 at `473aa25b04` once CI is green.
2. The new account works through the fix list above, then Ship reviews again.
3. #8816 is closed by the controller as superseded.
