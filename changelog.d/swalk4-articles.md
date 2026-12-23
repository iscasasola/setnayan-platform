## 2026-12-23 · fix(articles): a shop's first real posts go smoothly

Shops can post on Articles for the first time (3 posts a day, owner 23 Dec 2026, *"yes to all"*). The supplier walk traced the
whole path and fixed what a first post would have met:

- **"Your posts" was empty for every shop.** `/articles/by/me` left out anything posted as a shop, so a shop that had just
  posted read "No posts under this name yet". It now lists the shop's posts and replies, and speaks to a shop.
- **The daily limit says when.** It used to say "You're posting quickly. Wait a moment". It now says "You've posted 3 times
  in the last 24 hours. You can post again tomorrow at 3:40 PM.", on Manila's clock and from the numbers on Admin ›
  Business: on Write a post before anyone types, and if a Post is refused (`lib/article-posting-limit.ts`).
- **Edit and Delete on your own post** (`own-post.tsx`), for its writer alone, through the shipped actions. Before, a typo
  could only be fixed on "Your Chapters", which no Articles or supplier screen opens. Editing does not use up a post.
- **A refusal shows by the Post button.** It was under the form, below the screen on a phone.
- Write a post shows a shop an example in a shop's words, and the long box shows its example too (it said "Add").

Guard: `lib/articles-first-posts-go-smoothly.test.ts`. Lab: `/dev/articles-lab?screen=own-post · write-wait · me-shop`.

SPEC IMPACT: None. The limit's numbers and the database rule are unchanged.
