# Build brief: Articles like Reddit (for the controller)

**Owner approval, 5 Dec 2026, verbatim:** "approve all". This covers the whole drawing: the five honesty rules, the six earlier calls and all eight modern additions.

**The drawing:** Setnayan-specs PR #74, branch `fable/articles-reddit-2026-12-05`.
- Prototype: `prototypes/articles_reddit_2026-12-05/articles_reddit_2026-12-05_fable.html`.
- Spec: the `README.md` beside it, which wins over this brief on any detail.
- Screens: `shots/`, at 375 light and dark and at 1280.

Owner preview: https://claude.ai/artifact/4vnKwuLSoCX7wmxr84p44b

**Model:** Opus builds. Every build runs the `think-and-build` skill first.

## What it extends (RULE 0: exists · missing · delta)

**Exists, shipped:**
- The public page `apps/web/app/(shell)/articles/`: `(list)`, `[slug]`, `write`, `_components/write-sheet.tsx` and `reply-box.tsx`.
- The store: `creator_chapters` and `creator_chapter_replies`, with one level of replies and no parent column.
- Report and the one moderation desk, Admin › User reports (`app/admin/user-reports/actions.ts`, where hide = `removed_at`).
- Posting names, and a shop posting as the shop (the database stamps `posted_as_vendor_id`).
- `onlyPublicArticles` and RLS, which hide future-dated posts.

**Missing:**
- A choice of anonymous or posting name.
- Nested replies.
- Helpful votes, spaces and follows.
- Holding anonymous comments that name a supplier.
- Rate limiting.
- A bell plus a daily email.
- A page per posting name.
- The eight additions.

**Delta:** extend the shipped page and tables. Never a `v2` page or a second store.

## The rules every stage obeys (owner, 5 Dec: "honest and true")

1. **Anonymous to readers, known to Setnayan.**
   - Signing in is required to post, reply or vote. Reading stays open to everyone.
   - Readers see "Anonymous 1", "Anonymous 2": one number per person inside one post, and a fresh number in the next post.
   - The account behind a post is visible only to admins, and only on a reported or held row.
2. **A shop speaks as the shop.** A supplier account has no Anonymous choice. This is enforced in the database, not only in the UI.
3. **An anonymous comment that names a supplier is held** for a quick look before it shows.
   - "Names a supplier" means it contains a shop's name or its setnayan.com page link. That is how the drawing does it.
   - The writer sees it with the reason, and can choose "Show it now with my posting name".
   - It **never** feeds that supplier's reviews, badges or trust. Add a guard test that proves this.
4. **The rate limit gives an honest "slow down" and keeps the words.**
   - The limits live in `platform_settings`, never typed in code.
   - **The owner sets the values.** Ship the setting with no number in the code. Until the owner sets them, the setting reads as missing and the posting path fails closed with a plain reason.
5. **Helpful votes only sort.** No score on a shop page, a badge or in marketing. No karma, no down votes, and no spaces created by users.
6. **Prices:** any price beside Setnayan AI is read from the catalog through `lib/php.ts`.
7. **Honest states:** loading, "Couldn't load" and empty never look alike. Copy `lib/guests-read-is-honest.test.ts`.
8. **Email only, no SMS.**

## Stages: separate PRs with non-overlapping files

Each stage is one PR (or two at most). Every migration PR carries `do-not-auto-merge` and adds a `UGAT_TYPES` node or a reasoned line in the Ugat baseline. Every new table gets a writer and a reader in the same PR.

| Stage | Scope | New data |
|---|---|---|
| **1. Honest anonymous comments** | The Anonymous / posting-name choice in the reply box and in Write a post. Per-post anonymous numbers. The shop lock. Holding comments that name a supplier, with the writer's view. The rate limit from `platform_settings`. Two new row kinds on Admin › User reports (held, and reported anonymous) showing the account. | An identity column on posts and replies, a held state, and the rate-limit settings |
| **2. Threads and votes** | Replies under replies, three levels on screen, with folding. Sort · Best · New. Helpful votes (up only) on posts and replies. Feed sort · Hot · New · Top. "Taken down by Setnayan" marker. | `parent_reply_id`, plus a helpful-votes table |
| **3. Spaces and following** | Eight spaces named by Setnayan. The Space picker (required first in Write a post). Space heads with a house rule and Follow. Feed All · Following. The desktop Spaces list. Tag ▾ becomes Space ▾. | A spaces table, a space on each post, and a follows table |
| **4. Bell, email and name pages** | Replies-to-you on the bell. One "Email me too" switch, at most one email per post per day. A page per posting name with Posts and Replies; the writer also sees their own Anonymous list. | A notification kind and an email throttle |
| **5. The eight additions** | Proof marks · event line and "Like my event" · "This answered it" · "The short version" by Setnayan AI · Save to my event · a supplier's right of reply · "Already asked?" · polls. Exactly as the README's table decides. | Per the README: a mark choice, an event line, an answer pointer, a stored summary, a saved item, a shop-reply slot, and polls with their votes |

Stage 5 may be split across builders, one or two additions each, provided their files don't overlap. "Already asked?" needs no migration.

**Order:** 1 → 2 → 3 → 4 → 5. Stage 1 alone must ship as a complete, honest page.

## Wiring to check (CLAUDE.md §4)

- **Navigation.** Articles already has a door. Spaces and name pages are reached from the feed and from posts. Use `lib/routes.ts` builders.
- **Save to my event** writes into the host's existing checklist, budget-note or inspiration readers. Use those readers; never a second list.
- **Proof marks** read booked status through `BOOKED_EVENT_VENDOR_STATUSES` and verified status from the plan tier reader. Never re-compute either.
- **"The short version":** reading it is open to everyone. Asking Setnayan AI your own questions stays on Pro/Ultra (`lib/specialized-tools-access.ts`).
- **The Articles → Facebook sweep** (`lib/social/articles-sweep.ts`) keeps posting only Setnayan's own articles (`is_journal`). It must never post a user post or comment.

## Done means proven

- Screenshots at 375 light and dark, and at desktop, side by side with `shots/`.
- Every control walked in a browser.
- `pnpm preflight` green, except the generated baselines.
- Hand-over in the house format.

## Operational, for the owner (not blocking the build)

- **The rate-limit numbers.** Set in `platform_settings` once Stage 1 is live.
- **Who on the team gives held comments their quick look, and how soon.**
