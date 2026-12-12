## 2026-12-08 · feat(branches): papers first, one branch at a time

Owner, 8 Dec 2026: *"the branches will only be approved if it has the appropriate documents… they cannot open another branch until that branch has been accepted… they can delete that request and create a new branch… one branch at a time, but the branches are unlimited."* Q1 and Q2: "Yes, both".

- **Migration `20271381219862_branch_papers_first_one_at_a_time.sql`:**
  - `vendor_branches` gains a review (`review_state` draft · waiting · sent_back · accepted, with who and when, and a reason of up to 500 characters).
  - The branch's own Business Permit and BIR 2303 live in the new `vendor_branch_papers` table (owner and admin read, service-role writes).
  - Only one branch per shop may be not yet accepted (`vendor_branches_one_request_at_a_time`).
  - No branch opens before the main shop is verified (`vendor_branches_need_verified_shop`).
  - Nobody can send or accept a branch without both papers and its address (`vendor_branches_accept_needs_papers`).
  - A supplier's own session cannot write the review or delete an accepted branch.
- **Status:**
  - A draft, waiting or sent-back branch is its own status, never `active`.
  - The public read, the places pins, the supplier landing, the team's branch scope and the customer inboxes all read accepted branches only.
- **Supplier (Your details › Where you work):**
  - Add asks for the name only.
  - The branch's two papers go in the one upload place (branch mode). The DTI or SEC shows as shared with the main shop.
  - The permit's address sets the pin ("Is this your address?").
  - Send for review is the card's one main button, beside Delete request.
  - While a request is open, Add waits, with one line naming it.
  - Before the shop is verified, one line links to the shop's papers.
- **Admin `/admin/verify`:**
  - Branch requests appear with both papers (opened through the private link) and Accept / Send back.
  - These are folded into the queue's own Approve / Send back actions, so the server-action count is unchanged.
  - The supplier is told by email and push (`vendor_status_change`).
  - The admin supplier page shows each branch's review.
- Retired: the add form's pin map and city lookup (`detectBranchLocation`, `branch-place-cache.ts` and its test). The pin now comes from the permit.
- 🔒 Tests:
  - `tests/db/a-branch-waits-for-its-papers-one-at-a-time.db.test.ts`
  - `lib/vendor-branch-papers.test.ts`
  - `lib/vendor-branches-are-paid.test.ts` (extended)

SPEC IMPACT: Builds corpus DECISION_LOG 2026-12-08 "BRANCHES: PAPERS FIRST, ONE AT A TIME, NO LIMIT". That row still lists Q1/Q2 as OPEN; the owner answered "Yes, both" (Pro and Ultra, no limit; each branch's own Business Permit and BIR 2303). The controller marks the row answered and built when this ships.
