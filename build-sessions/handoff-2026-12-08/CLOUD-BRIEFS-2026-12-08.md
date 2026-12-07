# The three cloud briefs sent on 8 Dec 2026 (verbatim), so the new account can restart any of them

> Cloud sessions belong to the old account. If a task has no PR on GitHub when you read this, start it again from the brief below.
> ⚠ The open-shop brief was CORRECTED after it was sent: build from `OPEN-SHOP-LOCATED-2026-12-08.md` (beside this file, and on the branch `briefs/open-shop-located-2026-12-08`), which overrides parts of the first brief.

---

## Supplier page: shop owners see "Go to your shop"

**Background:**

Setnayan is a Philippine event-planning platform (Next.js on Vercel, Supabase), and suppliers open shops on it. The owner is walking the supplier sign-up on the live site and caught the supplier landing page pitching "Open your shop" to an account that already has one. Rules that apply here:
- RULE 0: find the existing code before building, extend it, never re-draw it.
- No placeholders and no unneeded text, only what a person needs to act.
- Every page is honest: a failed read never shows a wrong state.
- The controller session (the one starting you) reviews and verifies the PR. You cannot message it, so leave results in the PR as `STATUS:` comments.

**Brief:**

Fix one defect on `/for-suppliers` in `iscasasola/setnayan-platform`. Branch off `main`. This session starts from the repository's default branch.

**The defect (owner, 8 Dec 2026, verbatim, with a screenshot of the live page):** "it is asking to open a new shop but this account on the browser already has a shop". When the signed-in account already has a shop, `/for-suppliers` still shows the new-supplier pitch:
- the hero CTA "Open your shop";
- the following/sticky CTA (`<OpenShopFollow>`);
- the closing heading "Open your shop." and its CTA;
- the "No card needed." line under the hero CTA.

**What exists (find before you build, and extend it; don't redraw it):**
- `apps/web/app/(shell)/for-suppliers/page.tsx` renders `SupplierFrontPage` from `apps/web/app/for-suppliers/_components/supplier-front-page.tsx`.
  - There: `const CTA = 'Open your shop'`; `href={OPEN_SHOP}` (an absolute `https://www.setnayan.com/open-shop`); `HERO_CTA_ID`, `CLOSE_CTA_ID`, and `<OpenShopFollow href={OPEN_SHOP} label={CTA} watch={[HERO_CTA_ID, CLOSE_CTA_ID]} />`.
- The `(shell)` layout owns `force-dynamic` (`one-shell-mount.test.ts` forbids a page re-declaring it), so this page may read the viewer.
- `apps/web/app/open-shop/page.tsx` already handles a signed-in owner whose shop has a name:
  - it reads `vendor_profiles_self` (never the table);
  - it runs `if (row?.business_name?.trim()) redirect(planOfferPath(plan) ?? landing)`, with `const landing = shopConsolePath(next)`.
  - So the button already lands an owner in their shop. Only what the page SAYS is wrong.
- Reuse that same read (`vendor_profiles_self`, `business_name` set) and `shopConsolePath`. Do not invent a second way of deciding "has a shop".

**Build:**
1. If the viewer is signed in and has a shop:
   - every CTA on the page reads "Go to your shop" and links straight to their shop console (`shopConsolePath`);
   - the closing heading reads "Your shop is open.";
   - the "No card needed." line is not shown.
2. A signed-out visitor, or a signed-in account with no shop, sees exactly what ships today. Change no pixel for them.
3. If the shop read is refused or fails, show today's "Open your shop". That is safe, because `/open-shop` routes an owner correctly. Never show "Go to your shop" on a guess.
4. Speed: at most one extra read, and put it in the page's existing parallel reads. Don't add it as a serial round trip after them.
5. Add a guard test beside the page:
   - an owner never sees the text "Open your shop", and the CTA href is the console path;
   - a no-shop viewer gets today's CTA.
   - Break it on purpose once and confirm it goes red.

**Repo rules:**
- Add a `changelog.d/<branch-slug>.md` fragment with a dated `## YYYY-MM-DD · fix(for-suppliers): …` block and a `SPEC IMPACT:` line. Do not edit `CHANGELOG.md` or `STATUS.md`.
- If the Ugat screens check complains, run `pnpm ugat:screens`.
- No migration.
- Run unit tests from `apps/web`.
- Open the PR, then `gh pr merge <PR#> --auto --merge`. Never `--admin`.

**You cannot message the controller.** Post your results and any blocker as a PR comment that starts with `STATUS:`. For a question, start the comment with `QUESTION FOR CONTROLLER:`. Done means: the PR is open with every check green and auto-merge armed, and the `STATUS:` comment lists what changed and the guard's red-then-green proof.

---

## Open your shop: "Where are you based?" finds real places

**Background:**

Setnayan is a Philippine event-planning platform (Next.js on Vercel, Supabase); suppliers open shops at `/open-shop`. The owner is walking the supplier sign-up on the live site and found the "Where are you based?" field takes any free text. They want it to find real places worldwide, or let the supplier drop an exact pin.
- RULE 0: reuse what exists (the city pin, the Nominatim geocoder, the existing `hq_*` columns) and extend it. Never re-draw a working screen.
- Honest states: a failed read never looks like an empty result.
- The controller session reviews and verifies the PR. You cannot message it, so report in the PR as `STATUS:` comments.

**Brief:**

Improve one field in step 1 of `/open-shop` in `iscasasola/setnayan-platform`. Branch off `main`. This session starts from the repository's default branch.

**Owner, 8 Dec 2026, verbatim, with a screenshot of the field holding "quezon":** "this must identify cities around the world. states, region. or exact pin of their address."

**What it does today (measured):**
- `apps/web/app/open-shop/_components/open-shop-wizard.tsx`, in the `data-open-shop-city` block, shows "Where are you based?" as a free-text `TypedRow` with `placeholder="City or town"` and `autoComplete="address-level2"`.
- It posts `location_city` exactly as typed, through a hidden input. Nothing checks it: "quezon", "QC" and "Q.C." save as three different places.
- The owner ruled exactly that out on 2026-08-10: *"city should be the exact map location. which will provide their city."* and *"for the address. we want them to just type their address so it will show on the pin."*
- The only suggestions anyone sees are their own browser's autofill.

**Reuse this. It all exists; do not rebuild it:**
- `apps/web/app/open-shop/city-actions.ts`:
  - `detectShopCity` turns a pin into a city with a reverse geocode;
  - `locateShopAddress` turns an address into a pin;
  - both work signed out, behind the per-IP budget `open_shop_geocode` (40 per 10 min).
- `apps/web/app/open-shop/_components/city-pin.tsx` is the Leaflet pin map. Typing an address moves the pin, and the pin fills the city. Today it is used only after the shop opens.
- `apps/web/lib/geo.ts` has `geocodeNominatim`, `geocodeAddressWithCity` and `reverseGeocodeNominatim`, all pinned to `countrycodes=ph`, with the required User-Agent.
- `vendor_profiles` already has `location_city`, `hq_address`, `hq_latitude`, `hq_longitude`, `hq_region` and `hq_country`. **No migration.**

**Build:**
1. **Search:** "Where are you based?" becomes a place search that finds real places anywhere in the world: a city or town, a province or state, a region, or a country.
   - Each match says what it is and where, e.g. "Quezon City · Metro Manila, Philippines" or "California · United States".
   - The person picks a match.
   - The picked place's canonical name goes into `location_city`, and its region, country and point go into the existing `hq_*` columns. "quezon", "QC" and "Q.C." all end up as "Quezon City".
2. **"Use a pin"** sits beside the search and opens the existing pin map. Dropping the pin fills the place from the reverse geocode, anywhere in the world.
3. **Order:** Philippine matches come first when a query matches several countries, because most suppliers are here. Nothing is limited to the Philippines.
4. **Honest states:**
   - A miss (the lookup worked and nothing matched) says so and offers the pin.
   - If the lookup itself fails or is rate-limited, the person may keep what they typed, so a third-party outage never blocks a supplier from opening a shop.
   - Never a silent empty list, and never a guessed place.
5. **Nominatim usage policy:**
   - No per-keystroke autocomplete. Search after a pause (the existing address box waits 700 ms) or on Enter.
   - Server-side, under the existing per-IP budget, with the existing User-Agent.
   - No new outbound host and no paid service. If you conclude one is needed, stop and ask: money and the privacy page are the owner's call.
6. **Scope of the lift:** remove the `countrycodes=ph` restriction only for these open-shop lookups, for example as a parameter. Other callers keep their behaviour.
7. **Same flow, same look:**
   - Keep the 2-step flow and the approved look. This is the same field, improved.
   - `the-approved-redesign.test.ts`, `two-steps.test.ts` and `four-steps.test.ts` stay green. Change a pin in them only where the field's markup has to change, and say why in the PR.
8. **Guard test:**
   - a typed string nobody picked is not posted as the city while the lookup is working;
   - a picked place posts its canonical name and region/country;
   - a refused lookup renders the honest message.
   - Break it on purpose once and confirm it goes red.

**Conflict note:** open PR #8793 also edits `apps/web/app/open-shop/actions.ts`. If you must touch that file, keep the change minimal.

**Repo rules:**
- Add a `changelog.d/<branch-slug>.md` fragment with a dated `## YYYY-MM-DD · fix(open-shop): …` block and a `SPEC IMPACT:` line. Do not edit `CHANGELOG.md` or `STATUS.md`.
- If the Ugat screens check complains, run `pnpm ugat:screens`.
- Run unit tests from `apps/web`.
- Open the PR, then `gh pr merge <PR#> --auto --merge`. Never `--admin`.

**You cannot message the controller.** Post results and blockers as a PR comment starting `STATUS:`. Questions go in a comment starting `QUESTION FOR CONTROLLER:`. Done means:
- the PR is open, every check is green, and auto-merge is armed;
- a `STATUS:` comment lists what changed, the guard's red-then-green proof, and 3 example searches with their results: "quezon", "cebu", "california".

---

## Branches: papers first, one at a time, no limit

**Background:**

Setnayan (iscasasola/setnayan-platform) is a Philippine event-planning platform: Next.js on Vercel, Supabase Postgres with RLS. Suppliers open shops; shops on the Pro and Ultra plans may add branches (other locations of the same registered business), which customers can book. On 8 Dec 2026 the owner ruled that branches need their own papers and an admin's approval, one waiting at a time, with no count limit. He then confirmed two defaults: branches stay on Pro and Ultra, and each branch needs its own Business Permit and BIR 2303. Logged in the specs DECISION_LOG (`98710c0d`, `3d7a9e9b`). The controller session reviews the PR, asks the owner for the migration GO pinned to the blob, merges, and releases through deploy-prod. Standing rules: find and extend existing code rather than rewriting it (RULE 0); honest reads (a failed read never looks like an empty or a wrong state); simplest screens; no placeholders.

**Brief:**

Build the owner's branch rules in `iscasasola/setnayan-platform` as ONE PR with ONE migration. Branch off `main`. This session starts from the repository's default branch.

## The ruling (owner, 8 Dec 2026, verbatim)
"…when they create an account, they can create branches, but the branches will only be approved if it has the appropriate documents as well. So initially, we need to accept one first, and then that is when we open another branch, and then they cannot open another branch until that branch has been accepted. So if the request is still pending and is not yet approved, then they can delete that request and create a new branch. So we can only offer them to create one branch at a time, but the branches are unlimited."

The owner's answers, 8 Dec ("Yes, both"):
- **Q1:** branches stay on Pro and Ultra with no count limit, as today (22 Nov "FINAL LADDER"). Free, Verified and Plus have none.
- **Q2:** a branch needs **its own Business (Mayor's) Permit and its own BIR 2303**. The DTI/SEC registration and the owner's ID come from the main shop, which must already be verified.

## The rules to build
1. A branch is live (seen by customers, usable anywhere) only after an admin **accepts its two papers**.
2. No branch can be added until the main shop's `verification_state` is `verified`.
3. At most **one** branch per shop that isn't accepted yet: waiting for review, or sent back.
4. A branch that isn't accepted yet can be deleted with **Delete request**, which frees the next one. An accepted branch keeps today's Cancel.
5. No count limit on Pro and Ultra (unchanged).

## What exists (RULE 0: find it, extend it, never redraw it)
- `apps/web/lib/vendor-branches.ts`: `BranchStatus`, `deriveBranchStatus`, `branchIsUsable`.
  - Today, a plan-included branch (`included_in_plan = true`) is `active` **the moment it is added**.
- `apps/web/app/vendor-dashboard/branches/actions.ts`:
  - `createBranch` (refuses with `branchNeedsRegistrationRefusal` when the shop has no DTI/SEC number; the DB twin is `vendor_branches_carry_shop_registration`);
  - `cancelBranch`, `renewBranch`, `detectBranchLocation`.
- `apps/web/app/vendor-dashboard/_components/branch-manager.tsx`: the supplier's screen (name → pin → city).
- `apps/web/lib/vendor-tier-caps.ts`: `planHasBranches`, `includedBranchesLeft` and `canBuyExtraBranches`. The last is always false (the paid branch is retired); leave that path inert, and don't touch money.
- **Papers:**
  - the table `vendor_verification_applications`;
  - the one upload place, `apps/web/app/vendor-dashboard/shop/_components/paper-upload-place.tsx`;
  - `lib/paper-intake.ts`, which tells which paper is which.
  - The permit's address becomes the pin through the shipped `CityPin` card ("Is this your address?").
  - Reuse all of this for a branch, with only the two slots `mayors_permit` and `bir_2303`.
- **Admin:** `apps/web/app/admin/verify/page.tsx` and `actions.ts` (the review queue), and the branch list in `apps/web/app/admin/vendors/[vendorProfileId]/page.tsx`.
- **Measured in prod, 8 Dec:** 0 rows in `vendor_branches`, so nothing is grandfathered. 3 shops are verified.

## Build
1. **Migration** (allocate it with `pnpm migration:new`):
   - a branch review state (waiting · accepted · sent back) with submitted, reviewed and reviewer stamps;
   - the branch's papers. Measure the schema first: a `branch_id` on the papers table, or the shape that table already favours;
   - a partial unique index: one not-yet-accepted, not-cancelled branch per shop;
   - a guard that refuses a branch while the parent shop isn't `verified`.
   - RLS follows the canonical patterns in the specs corpus `02_Specifications/RLS_Policy_Pattern.md`; no invented patterns. Keep the Ugat map current (the two db-tests in CLAUDE.md rule 4).
2. **Status:**
   - `deriveBranchStatus` gains the waiting and sent-back states;
   - `branchIsUsable` is true only for an accepted branch;
   - a branch that isn't accepted is never shown to customers (public shop page, marketplace, booking pickers).
3. **The supplier's screen** (extend `branch-manager.tsx`; load the `house-design-standard` skill; one main button per card; no placeholder or explainer text):
   - Add a branch: the name, then its two papers in the one upload place. The permit's address gives the pin through "Is this your address?". Then send it for review.
   - While one isn't accepted: "Add a branch" is unavailable, with one line saying which branch is waiting. That branch shows its state and **Delete request**.
   - Before the main shop is verified: one line, with a link to the shop's own papers.
4. **Admin:** branch requests appear in the existing `/admin/verify` review, with Accept and Send back, just like shop papers.
   - The supplier is told the result through the existing notification path, AND the kind must be on the email allowlist. Having the notification without the allowlist is the same as having neither (CLAUDE.md).
   - The admin branch tools follow the same rule: no branch is accepted without its two papers.
5. **Delete request** removes the request and its papers the way the shop's own papers are removed. Follow the existing retention rule; don't invent one.

## Proof (the five checks, by you)
- nothing lost (every existing branch route, action and anchor still works);
- nothing hard-coded;
- connections kept (Ugat map, screens);
- the supplier screen and the admin review at 375 px, light and dark;
- parity with the shipped branch manager and upload place.

Plus guard tests, each broken once on purpose to show red, then green:
- a second not-yet-accepted branch is refused (server and DB);
- a branch before the shop is verified is refused;
- a waiting or sent-back branch is invisible to customers;
- Delete request frees the next one.

Run unit tests from `apps/web`.

## Hard rules
- **The migration is NEVER applied to production by you:** no `db push`, no MCP `apply_migration`, no SQL writes on prod. It goes live only through `deploy-prod` after the owner's GO, pinned to the file's blob SHA.
- Open the PR with the label `do-not-auto-merge` and do NOT arm auto-merge. Put the migration's path and its blob (`git rev-parse HEAD:<path>`) in the PR body.
- Add a changelog fragment, `changelog.d/<branch-slug>.md`, with a `SPEC IMPACT:` line. Don't edit `CHANGELOG.md` or `STATUS.md`.
- Never `--admin`, never merge, never a "0% commission" or "no commission" line.
- **You cannot message the controller.** Post your results and blockers as a PR comment that starts with `STATUS:`; a question starts with `QUESTION FOR CONTROLLER:`.

Done means: the PR is open with every check green, the label is on, and the path and blob are in the body. The `STATUS:` comment lists what changed, the red-then-green proof and screenshots.

