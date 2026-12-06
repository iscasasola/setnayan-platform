## 2026-12-05 · feat(articles): Articles like Reddit: honest anonymous comments, threads, Helpful votes, spaces and replies to you

People can post and reply on Articles as **Anonymous** (the default) or under their posting name. Readers see "Anonymous 1", "Anonymous 2": one number per person inside a post, and a fresh count in the next post. The account behind an anonymous row is never handed to a reader's session. The server reads those rows itself and sends out no account.

- **A shop speaks as the shop.** A supplier account has no Anonymous choice, and the database refuses one.
- **An anonymous comment that names a supplier is held** (its name, or its setnayan.com link). Only its writer sees it, with the reason and "Show it now with my posting name". It files one report on Admin › User reports, where "Show it" lifts the hold. It never feeds a supplier's reviews, badges or trust; `anonymous-comments-never-feed-supplier-trust.test.ts` holds that.
- **Admin › User reports** shows the account behind an anonymous held or reported row, for moderation only.
- **Rate limit.** Three new `platform_settings` columns are the owner's numbers and ship empty. Until they are set, every public post and reply is refused with a plain reason ("Posting is paused for now"). Over the limit, the writer sees "Slow down a little", and their words are kept.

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

SPEC IMPACT: None. This builds Stages 1 to 4 of the owner-approved drawing (Setnayan-specs PR #74, `prototypes/articles_reddit_2026-12-05/`) as drawn. The owner's numbers and the reviewer of held comments are asked in the PR, not decided here.
