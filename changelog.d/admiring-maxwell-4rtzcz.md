## 2026-12-05 · feat(articles): honest anonymous comments (Articles like Reddit · Stage 1)

People can now post and reply on Articles as **Anonymous** (the default) or under their posting name: "Posting as Anonymous ▾" above every reply box and in Write a post. Readers see "Anonymous 1", "Anonymous 2": one number per person in a post, and a fresh count in the next post. The post's writer is tagged "Writer" and your own words "You". A shop always speaks as the shop: its box reads "Posting as {shop} · Supplier" with a lock. The database refuses to make a shop's post or reply anonymous, whatever the browser sends.

An Anonymous post or reply that names a supplier (its shop name, or its setnayan.com page link) is held for a quick look. Only its writer sees it, with the reason and "Show it now with my posting name". It arrives on Admin › User reports as a new kind of row ("Anonymous, names a supplier"), with Show it · Take it down · Escalate. Reported anonymous posts and replies now show admins the account behind them, for moderation only. A held or anonymous comment never feeds a supplier's reviews, badges or trust (guard: `articles-never-feed-supplier-trust.test.ts`).

Posting is rate limited by two owner numbers on Admin › Settings ("Articles — posts and replies one account may send" and its window). **They ship empty, and while either is empty posting on Articles is paused**: people see a plain reason, and their words are kept. Over the limit they see "Slow down a little" and keep their words. Setnayan's own articles are never limited.

Anonymous rows are not readable through the public database policies, so nobody can follow an anonymous writer from post to post by their account id. The Articles pages read them on the server through one shared filter and never send the account to the browser. Signing in is still required to post or reply; reading stays open.

Migration `20271378851984_articles_speak_anonymously_and_honestly.sql` (label `do-not-auto-merge`).

SPEC IMPACT: None. This builds the approved drawing (Setnayan-specs PR #74, DECISION_LOG 2026-12-05 "OWNER APPROVED") without changing it. Two operational items are open for the owner: the rate-limit numbers, and who gives held comments their quick look and how soon.
