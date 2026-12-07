# Branches: papers first, one at a time, no limit (plan, 8 Dec 2026)

> **The owner's ruling, 8 Dec, verbatim:** *"…when they create an account, they can create branches, but the branches will only be approved if it has the appropriate documents as well. So initially, we need to accept one first, and then that is when we open another branch, and then they cannot open another branch until that branch has been accepted. So if the request is still pending and is not yet approved, then they can delete that request and create a new branch. So we can only offer them to create one branch at a time, but the branches are unlimited."*
>
> Re-measure every line before building. This was read from `origin/main` and prod on 8 Dec.

## Today against the ruling

| The owner's rule | What ships today | What changes |
|---|---|---|
| Branches are unlimited | Pro and Ultra have no limit (22 Nov "FINAL LADDER"). Free, Verified and Plus have none. `branchesIncluded` lives in `lib/vendor-tier-caps.ts`, with its SQL twin in `vendor_tier_limit`. | Nothing on Pro and Ultra. The **owner** decides whether the lower plans get branches (Q1). |
| A branch is approved only with its papers | A plan-included branch is **live the moment it is added** (`createBranch` → `included_in_plan: true`). Its only check is that the shop has a DTI/SEC number (`branchNeedsRegistrationRefusal` + `vendor_branches_carry_shop_registration`). | A new branch starts as **Waiting for review**, with its own papers. It goes live only when an admin accepts them. |
| The main shop is accepted first | Not required. | No branch can be added until the main shop is `verified`. Checked on the server and in the database. |
| One branch at a time | No limit on how many are waiting. | At most **one** waiting branch per shop. Checked on the server, and by a partial unique index in the database. |
| A waiting request can be deleted, then a new one made | `cancelBranch` sets `cancelled_at` on any branch. | A waiting branch shows **Delete request**. Deleting it frees the next one. A live branch keeps today's Cancel. |

**Measured in prod, 8 Dec:** 0 branches exist (live or cancelled), and 3 shops are verified. **Nothing needs to be grandfathered.**

## What exists (RULE 0: extend it, don't rebuild it)

- **Branch data:**
  - `vendor_branches`: label, city, pin, address, `included_in_plan`, `cancelled_at`;
  - `lib/vendor-branches.ts`: `deriveBranchStatus` and `branchIsUsable`.
- **The supplier's screen:** `vendor-dashboard/_components/branch-manager.tsx` (name → pin → city), with its actions in `vendor-dashboard/branches/actions.ts`.
- **Papers:** `vendor_verification_applications`. The one upload place is `vendor-dashboard/shop/_components/paper-upload-place.tsx`, and `lib/paper-intake.ts` works out which paper is which. The permit's address becomes the pin through the shipped `CityPin` card, "Is this your address?". That is the same "located" design the 8 Dec sign-up fix uses.
- **Admin:** the verification review queue, plus `admin/vendors/[vendorProfileId]` (its branch list, `BRANCH_CAP = 100`).

## The build: one PR, with a migration (the owner's GO, pinned to the blob)

1. **Schema.** Allocate the migration with `pnpm migration:new`.
   - Add a branch review state (waiting · accepted · sent back), with submitted, reviewed and reviewer stamps.
   - Add the branch's papers: either a `branch_id` on the papers table, or the shape the schema already favours. Measure first.
   - Add a partial unique index: one waiting branch per shop.
   - Add a guard that refuses a branch while the main shop isn't `verified`.
   - Turn RLS on when the table is created. Keep the Ugat map current.
2. **Status.**
   - `deriveBranchStatus` gains `waiting_review` and `sent_back`.
   - `branchIsUsable` is true only for an accepted branch on a live plan.
   - A branch that is waiting or sent back is never shown to customers.
3. **The supplier's screen** (`branch-manager.tsx`; follow the house design standard):
   - **Add a branch:** the name, then the branch's papers in the one upload place. The address on the permit becomes the pin, through "Is this your address?".
   - **While one is waiting:** "Add a branch" is unavailable, with one line saying why ("Your branch {name} is waiting for review."). The waiting branch shows **Delete request**.
   - **Before the main shop is verified:** one line, plus a link to the shop's own papers.
4. **Admin.** Branch requests come into the existing verification review, with Accept and Send back, exactly as shop papers do. The supplier is told the result through the existing notification and email allowlist.
5. **Proof.**
   - The guard tests: a second request is refused; a branch can't be added before the shop is verified; a waiting branch is invisible to customers; deleting a request frees the next one.
   - Break each guard once to see it go red, then green.
   - Walk it with a test shop on the live site after release.

## ✅ ANSWERED, 8 Dec: "Yes, both" (specs DECISION_LOG `3d7a9e9b`)

- **Q1:** branches stay on Pro and Ultra, with no count limit.
- **Q2:** each branch brings its own Business Permit and BIR 2303. The DTI/SEC registration and the owner's ID come from the verified main shop.

The plan is final. Next: the cloud builder.

## The owner's questions (function and money), as asked

- **Q1 · Which plans get branches?** Today it is Pro and Ultra (22 Nov). Your words were *"when they create an account, they can create branches"*. **Recommendation: keep Pro and Ultra.** Opening branches to the free plans is a pricing change.
- **Q2 · Which papers does a branch need?** **Recommendation: the branch's own Business (Mayor's) Permit and its own BIR 2303.** In the Philippines, each branch registers with its city and with the BIR. The DTI/SEC registration and the owner's ID come from the main shop, which is already verified.

## Order

1. The owner answers Q1 and Q2.
2. A cloud builder writes it, opens the PR with `do-not-auto-merge`, and puts the migration's path and blob in the PR body.
3. The owner gives the GO, pinned to the blob. The controller merges, it ships through `deploy-prod`, and we verify it on the live site.
