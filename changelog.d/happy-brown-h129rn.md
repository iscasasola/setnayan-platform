## 2026-12-05 · feat(articles): Articles like Reddit: honest anonymous comments, threads, Helpful votes, spaces and replies to you

People can post and reply on Articles as **Anonymous** (the default) or under their posting name. Readers see "Anonymous 1", "Anonymous 2": one number per person inside a post, and a fresh count in the next post. The account behind an anonymous row is never handed to a reader's session. The server reads those rows itself and sends out no account.

- **A shop speaks as the shop.** A supplier account has no Anonymous choice, and the database refuses one.
- **An anonymous comment that names a supplier is held** (its name, or its setnayan.com link). Only its writer sees it, with the reason and "Show it now with my posting name". It files one report on Admin › User reports, where "Show it" lifts the hold. It never feeds a supplier's reviews, badges or trust; `anonymous-comments-never-feed-supplier-trust.test.ts` holds that.
- **Admin › User reports** shows the account behind an anonymous held or reported row, for moderation only.
- **Post limit.** Two `platform_settings` columns are the owner's numbers and ship empty. Until they are set, every public post is refused with a plain reason ("Posting is paused for now"). Over the limit, the writer sees "Slow down a little", and their words are kept. Replies follow the owner's comment rule below instead.

Migration `20271379713767_articles_honest_anonymous_comments.sql` (do-not-auto-merge). DB proof: `tests/db/articles-honest-anonymous-comments.db.test.ts`.

### Stage 2 · threads and Helpful votes

- **Replies under replies.** A reply can answer a reply in the same post. The screen draws three levels; a deeper answer sits on the third level. The line beside a reply folds its thread, and its Reply opens the box right under it. The post writer's own replies wear "Writer". A reply Setnayan took down stays as "Taken down by Setnayan" only when answers sit under it, with no words and no name.
- **Helpful votes, up only.** One per person on a post or a reply; pressing again takes it back. The score only orders the feed (**Sort · Hot · New · Top**; old `?sort=newest` links open as New) and a thread (**Sort · Best · New**). It is never shown on a shop page or a badge; the supplier-trust guard now covers the votes table too.
- **The post card** gains Helpful · replies · Share (copies the link) · Report. The reply box stays at the thumb while the thread scrolls, with its send button inside the box. On a phone, "Write a post" sits at the thumb.

Migration `20271380934589_articles_threads_and_helpful_votes.sql` (do-not-auto-merge). DB proof: `tests/db/articles-threads-and-votes.db.test.ts`; ordering rules: `lib/article-thread.test.ts`.

### Stage 3 · spaces and following

- **Eight spaces named by Setnayan** (Weddings, Debuts, Christenings, Planning, Budget, Culture & traditions, Suppliers’ corner, Reunions), stored in `article_spaces` and readable by everyone; nobody creates one from the app.
- **Space ▾** replaces Tag ▾ on the feed (tags still show on each post and still filter). A space has its own head: its line, the house rule and **Follow**. Signed in, the feed has **All · Following**. On a computer the Spaces list sits beside the feed.
- **Write a post asks for the space first** (Required); from inside a space it is already picked. Older posts and Setnayan's own posts have no space and show under All.
- Votes and follows are in the personal-data export and go with an erased account.

Migration `20271381628477_articles_spaces_and_follows.sql` (do-not-auto-merge). DB proof: `tests/db/articles-spaces-and-follows.db.test.ts`.

### Stage 4 · replies to you, and posting-name pages

- **Replies reach the bell.** When a reply shows, the post's writer and the writer of the reply it answers each get one bell row: "ninang.bea replied to your post", the post's title, a link to the reply. Never the replier, never twice for one reply, never for a held reply until it shows. An anonymous replier stays "Anonymous". The database writes the row (`article_reply_tells`), because the reply is written through the replier's own session.
- **Email me too.** One switch on your own Articles page. When it is on, a reply also sends an email, at most once per post a day, through the shipped notify webhook and the one email sender (`sendNoticeEmail`, now shared with `emitNotification`). Off by default. No SMS.
- **A posting name's page** (`/articles/by/{name}`): only what was posted under that name, as Posts and Replies. Anonymous posts and replies never show. No real name, no photo, no events, no totals. Every posting name in a byline opens it.
- **Your own page** (`/articles/by/me`, "Your posts" in the feed head): your Posts and Replies, plus an Anonymous list marked "Only you see this list", and the "Email me too" switch.
- **A shop's page** (`/articles/shop/{shop}`): the shop's posts and replies, the Supplier mark and See the shop. A shop's byline opens it.

### Stage 5a · "This answered it", a supplier's right of reply, and polls

- **This answered it.** The post's writer marks one reply. It moves to the top of the thread with a check; pressing it again ("Not the answer") takes it back, and marking another reply moves the mark. One per post, only the writer, only a shown reply of that post (the database decides).
- **A supplier's right of reply.** When a shown comment names a shop (its name or its setnayan.com link), the shop hears it on the bell ("ninang.bea named your shop in a reply · You may reply once, as your shop") and sees **Reply as {shop}** under that comment. Its first reply there is pinned first under the comment in a tinted box, "Reply from …", and can be reported like any reply. Once per comment; the mark is stamped by the database and cannot be typed.
- **Polls.** Write a post has **Add a poll**: 2 to 4 choices and an optional question. One vote per signed-in person, for a choice the poll has, while it is open. Results are percent only and show after you vote, once it is closed, or to its writer. A poll cannot be edited after the first vote; **Close the poll** (with a confirm) is for good. A poll that will not save takes its post back with it, so the writer keeps their words and tries again.
- The Stage 1 reply-shape test now holds the threaded rule (one parent column, `parent_reply_id`) instead of "one level".

Migration `20271382968264_articles_answers_polls_and_right_of_reply.sql` (do-not-auto-merge). DB proof: `tests/db/articles-answers-polls-right-of-reply.db.test.ts`; code rules: `lib/articles-answers-and-polls.test.ts`.

### Stage 5b · "Already asked?", the event line and Like my event, proof marks, Save to my event, and the short version

- **"Already asked?"** While a title is typed in Write a post, up to three open posts with the same words show under it. Each one opens in a new tab, so the draft stays. It only suggests and never blocks Post.
- **Add my event.** It is off by default. Switched on, it shows the writer's own event as parts, for example "Wedding · about 150 guests · CALABARZON · March". Each part except the type can be left out. The database fills the values from the writer's own event; nothing is typed. A shop or a Setnayan post gets no line, and the line never changes after posting.
- **Like my event.** Signed-in hosts get a third feed view with posts from events of the same type: "Read from your own event, shown to nobody."
- **Proof marks.** A switch in "Who readers see", off by default, shows "Hosted a wedding on Setnayan" beside the byline. On a comment that names a supplier the writer booked and completed, it shows "Booked this supplier · completed". These are words only, read from real data by the server.
- **Save to my event.** For a signed-in host, the post has Save and each reply has a bookmark. Save opens a sheet: pick the event (if there are several), then **Checklist · A thing to do**. You land on "Saved to Checklist" with Open Checklist. The task links back to the post or the reply ("From Articles" on Planning). It is written by the plan's one writer (`planningRowAction`, `op=save-task`), so a limited helper can't save into the plan.
- Poll votes are in the personal-data export and go with an erased account.
- **The short version.** A thread with five or more shown replies gets up to three lines by Setnayan AI, marked as AI-written, with Report. Each line says which replies it came from, and **show** takes you to them.
  - It is made after the page answers, never while a reader waits.
  - Each line is checked before it is stored, and refused if it has a price, a peso amount, a link or a figure.
  - It is made again only after three more replies.
  - A line whose reply was taken down since is not shown.

Migration `20271383194147_articles_already_asked_event_line_proof_marks_short_version_saves.sql` (do-not-auto-merge). DB proof: `tests/db/articles-already-asked-event-line-proof-saves.db.test.ts`. Code rules: `lib/articles-already-asked-event-line-proof-saves.test.ts`, `lib/article-event-line.test.ts`, `lib/article-short-version.test.ts`.

### The owner's comment rule (6 Dec)

Owner, verbatim: "you cannot comment again until someone else' comments under your comment. replies can be unlimited. you can edit your comment on the first 5 minutes."

- **One comment, then wait.** On one post, a person's next comment waits until someone else answers their latest one. The page says so in place of the comment box: "You commented here already. Once someone answers it, you can comment again. Replies under comments are open." The database refuses the same thing (`articles_wait_for_a_reply`), and both ask one function, `article_may_comment`.
- **Replies are unlimited.** The per-window reply count is retired; its `platform_settings` column is dropped.
- **5 minutes to edit.** The writer sees Edit on their own comment or reply for its first 5 minutes. The same box opens with their words; Save or Cancel. After 5 minutes the database refuses (`articles_edit_window_closed`). Showing it with the posting name stays open. An Anonymous edit that names a supplier is held like a new comment.

Migration `20271384112618_articles_wait_for_a_reply_and_five_minute_edits.sql` (do-not-auto-merge). DB proof: `tests/db/articles-wait-for-a-reply.db.test.ts`. Code rules: `lib/articles-wait-for-a-reply.test.ts`.

### Fixes from CI (6 Dec)

- Every Articles row policy now asks `(SELECT auth.uid())` once per statement, not once per row (18 policies).
- The event-line trigger function can no longer be called by name by any role.
- `article_spaces.active` is gone: nothing could flip it. The eight spaces are fixed; a change is a migration.
- The staging-apply check compares `platform_settings` as migrated (the replay's test allowance for posts is not a migration's).
- The FK-behaviour map lists the four new per-person article tables (all CASCADE on account delete).

### Admin › User reports, drawn in a browser (6 Dec)

The page was drawn against a stand-in database with a held reply, a held Anonymous article and a reported reply. Three things were wrong and are fixed:

- **Unreadable buttons in dark mode.** The take-down, block, escalate and dismiss buttons were hand-styled white boxes. They are now the shipped `SubmitButton` wearing the house button class, as the drawing has them: "Show it" is the one main verb, a take-down is the grey secondary, Escalate and Dismiss are quiet, and Block uploader stays danger. "Show it" got the same pending lock ("Showing…").
- **The reporter's words** are a plain quoted line, like the other quotes on the row, not a white box.
- **A held article** now reads "held, not shown yet", not "no longer published". The empty view uses `EmptyState`.
- **The moderator's Show it, proven in the database.** `tests/db/articles-honest-anonymous-comments.db.test.ts` test 7 runs, as the service role, the exact writes `resolveReport` makes. The hold lifts, the comment stays Anonymous, the report is actioned, and a shown post takes replies.

### Carried over from PR #8816 (7 Dec)

#8816 built Stage 1 separately. Two of its pieces were missing here and now come along, on this PR's columns:

- **A supplier no longer sees a person's anonymous posts counted as theirs.** The *Creators* list on the supplier side (`fetchEligibleCreators`) and the admin's creator numbers (`fetchInfluencerAnalyticsForAdmin`) leave out anonymous and held posts. Before, someone whose only posts were anonymous showed up as a creator.
- **Admin › Settings sets the post limit.** Two fields: "posts one account may publish in the window" and "the window, in minutes". Both are blank until the owner fills them; while either is blank, posting stays paused and the help line says so. A refused read locks only these two fields.
- The feed's "Write a post" door is written as an address again, so the Ugat map sees the way into `/articles/write`.
- The front-door rail guard (`the-rail-lists-no-tools.test.ts`) loads the signed-in tabs before it reads the rail. They are a lazy piece; in a busy test shard the first three signed-in renders streamed them after the rail and the read came up short (24 links, floor 25). It now reads every row a person sees, 32 of them.

### Review fixes (10 Dec)

Six findings from the controller's review, each fixed inside this PR's own migrations (none is applied anywhere yet):

- **Anonymous stays anonymous to suppliers.** An Anonymous post never carries the event line, and no Anonymous post or reply wears a proof mark. "Booked this supplier · completed" plus the event type let that supplier narrow down who wrote an anonymous complaint. The database stamps neither, and the article page drops both on an Anonymous row as a second lock.
- **A draft turned public counts toward the post limit.** The limit ran only on a post inserted as published, so writing a draft and then choosing "Everyone" posted without limit, even while the limit was unset. It now runs when a post goes out either way, counts by the time it went out, and still refuses while the limit is unset. The database stamps that time itself, so a typed past date cannot hide a post from the count.
- **A shop is named on word edges, and only a live shop.** A shop called by a common word was "named" by every comment holding that word inside another word. Hidden and unapproved shops are never matched. The browser may ask only yes or no about a name, never for a shop id, and two matching shops always give the same answer (the older one).
- **Polls are held like the post's words.** An Anonymous post whose poll question or choices name a supplier is held and files the one report on the desk, the same as a title or body that names one.
- **The short version asks the model once per try.** Each try is recorded before the model is asked, with one conditional write, so a failed answer is not asked again on every page view. Readers arriving together start one call, not one each.
- Replies stay unlimited (the owner's 6 Dec ruling). The bell-spam risk is put to the owner in the PR, not decided here.

SPEC IMPACT: The owner's comment rule replaces the reply half of decision 4 of the approved drawing; recorded as a DECISION_LOG row (Setnayan-specs PR #76). Everything else builds Stages 1 to 5 of the owner-approved drawing (Setnayan-specs PR #74, `prototypes/articles_reddit_2026-12-05/`) as drawn. The post-limit numbers and the reviewer of held comments are asked in the PR, not decided here.
