## 2026-12-23 · feat(articles): a writer is told when their article or comment comes down

Owner, 8 Dec 2026, the Articles desk ("Approve all picks": always with a reason; on the bell, no email). The first slice of that desk, on Admin › User reports.

- When Setnayan takes down an article or a comment, its writer gets one notice on their bell: "After a review, your article … was taken down. Reason: Spam." Couples and shops alike. It never says anyone reported it. A second report or press tells nobody again.
- When a post or comment held for a check is shown, its writer is told that too.
- The team picks the reason from a short list; it opens on what the report was filed as.
- On an article report "Dismiss" now reads "Leave it up".
- New notification type `article_moderated` (own migration, value only). In the app only, quiet on the phone.
- Guard: `lib/the-writer-is-told-once.test.ts`.

SPEC IMPACT: None (built as decided 8 Dec 2026). The rest of the desk is not built.
