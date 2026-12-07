# HANDOVER: tonight's fix run (6 Dec 2026), kept current by the controller

> If this account runs out (the owner said: at 98%, document everything and move to a new account), a fresh session
> starts here. Read this file, then `CLAUDE.md`, then report.md § 9 in this folder. Nothing below needs the owner
> again: every decision is recorded with the owner's words.

## Who is who

| Session | Job | State |
|---|---|---|
| `session_015BPJzjVw1xUQEBTBTBng9P` | **Controller** (this one): consolidation audit #8809, runs tonight's builders, never merges by hand | running |
| `session_015BPJzjfeAXjaorLYFogj5n` | **Builder A**: suppliers and payments, PRs A1 → A4, go live by auto-merge | started 17:28 UTC |
| `session_015BPJzh58hcPjFEGoUBZDFR` | **Builder B**: guests, public pages, rulings, admin menu, PRs B1 → B5, go live by auto-merge | started 17:28 UTC |
| `session_015BPJzhuPbMw9PitgaLDqAi` | **#8833 builder**: event dashboard pages open on top. HELD (draft, do-not-auto-merge) | dark-mode and Hub-door fixes, then the 9 views on the same branch |
| `session_015BPJzhfs16QkmVcCvr1J2W` | **Builder D**: supplier console pages open on top (owner: "build the supplier panels too"). HELD: draft, do-not-auto-merge; the controller pushes preview/supplier-console-panels | started 18:23 UTC |
| `session_015BPJzjph8AonRQi61oXzrL` | **Fable**: the prototype on #8813 (never merge) | all 4 parts in (#8813 @ 8b2dbf883: 27 screens, 710 panels, 0 dead controls); now paused, nothing further started |

**Going live works like this.** A ready PR with no `do-not-auto-merge` label gets auto-merge armed by `.github/workflows/auto-merge.yml`. It merges with a merge commit once every required check passes. `deploy-prod.yml` publishes merged `main` at :07 every 2 hours (`workflow_dispatch` publishes at once). A change is live when `curl -sL https://setnayan.com/api/health` shows its commit.

## Owner rulings tonight (6 Dec, in the controller session, own words or chosen options)

1. "I will leave you to handling these bugs … fix them all and go live", with no questions.
2. The budget: first "we have 36% to spend", then "let us do local builds … we can deplete all% tonight. if you hit 98% document everything and we transfer to a new account".
3. **#8833 (event dashboard panels): "Fix, preview, hold".** Fix dark mode and the Hub → Event services door, push `preview/event-dashboard-panels` for the owner, and do NOT go live until the owner walks it. The controller pushes the preview branch.
4. **"To pay" is one number.** Both the event's Today and its Suppliers tab read `resolveEventMoney` stillOwed, so it counts every payment due.
5. **A logged payment waits for the supplier's confirm.** The host sees "Logged · waiting for <supplier> to confirm". After the supplier confirms, both sides see Paid.
6. **Forwards allowed:** `/[slug]/find-my-table` → `/[slug]/find-seat`, and `/waitlist` → `/start` (301, one hop).
7. Earlier: wait for Fable for all drawings; no other model draws ("Wait for Fable").
8. Earlier rulings in report § 8.6: the pricing quiz is removed; the Papic demo has 5 shared credits, photos go straight to the phone, and there is no pop-up.

## The fix list and who has it

| # | Fix | Builder · PR | Goes live? |
|---|---|---|---|
| 1 | Shop "not verified" line names the booking fee to hosts: remove it | A1 | yes |
| 2 | Supplier email "open the chat" lands on the client list | A1 | yes |
| 3 | Supplier notifications and stub chains: one hop; retire 10 stub builders | A1 | yes |
| 6 | Stub `loading.tsx` flashes a skeleton before the redirect | A1 | yes |
| 18 | Manpower link still in `lib/vendor-service-tools.ts` | A1 | yes |
| 11, 12 | Payment logged vs confirmed; one "to pay" (rulings 4 and 5) | A2 | yes |
| 19c | Every email and notification link built by `lib/routes.ts`, plus a guard | A3 | yes |
| 19b (supplier) | Full / empty / "Couldn't read" on every supplier loader | A4 | yes |
| 7 | One shared ErrorState for expired links (5 places) | B1 | yes |
| 8 | "Open my invitation" on guest dead ends; find-my-table and /waitlist forwards | B1 | yes |
| 4 | Event Hub editor Plus vs Pro lock agrees (`lib/event-plans.ts`); no forwards | B1 | yes |
| 13 | Pricing quiz removed, `/pricing/plan` → `/pricing` | B2 | yes |
| 14 | Papic demo: 5 credits, the word "credits", no pop-up, saves to phone (NOT the camera rebuild) | B2 | yes |
| 5 | Redirects: no tree dumped on the homepage, non-admin 307 → 301, two-hop chains collapsed | B3 | yes |
| 15 | Admin has one menu (`lib/admin/admin-pages.ts`); retire `admin-nav-groups.tsx` | B3 | yes |
| 16 | One price reader (fold `_feature-price.ts` into `lib/v2-catalog.ts`) | B3 | yes |
| 17 | "Patiktok" left in the Alaala copy | B3 | yes |
| 19a | One redirect list (`lib/legacy-redirects.ts`) and a guard | B4 | yes |
| 19b (guest) | Full / empty / "Couldn't read" on guest and public loaders | B5 | yes |
| 9, 10 | Dark mode on panels; Hub → Event services door | #8833 builder | **held** (preview only) |
| — | 9 event views inside their tabs | #8833 builder, same branch | **held** |

**Not started, and why:**
- **Reading the 48 feature switches in production:** not assigned yet.
- **Admin's 4 new screens, and the visitor and guest prototype:** these wait for Fable (9 Dec).

## Rules every builder was given

- CLAUDE.md, the design-and-wiring rules, and docs/brand.md. RULE 0: skip an item that is already fixed and say so.
- No migrations. A fix that needs one is skipped and reported.
- Lanes do not cross:
  - A owns `lib/routes.ts`, `lib/nav-registry-defaults.ts`, `/vendor-dashboard/**`, the vendor email triggers and the money readers;
  - B owns redirects, guest and public pages, the admin menu and price readers;
  - nobody touches `app/dashboard/[eventId]/layout.tsx` or `app/_components/rise/rise-route.tsx` (they are in #8833).
- Full local proof before each push: local Supabase rehearsal stack, a production build, preflight, a browser walk, and screenshots at 375 light and dark plus desktop.
- Builders fix their own red CI. They may regenerate a baseline that only their own change made stale, in a separate commit; there is no ship controller tonight.
- A progress line goes to the controller at each milestone. On a usage warning, a builder pushes, reports the state of each item, and stops.

## Scheduled tasks

- `trig_012P1WCYuLLcVR1sVvB8fYbS`: controller heartbeat at 20:00 UTC 6 Dec. It checks builders, CI and live state, and pushes the #8833 preview.
- `trig_01S1nvLp13k8DdPGWA5xRPEi`: would wake Fable at 22:10 UTC 9 Dec. **PAUSED (disabled) 18:32 UTC 6 Dec. Owner: "all fable tasks pause it first. just the ones non fable needed".** Re-enable only on the owner's word.

## How a new account resumes

1. Read this file, then `gh api "repos/iscasasola/setnayan-platform/pulls?state=all&per_page=30"` to see which A and B PRs exist and merged.
2. For each item above that has no merged PR, start a builder with that item's line from the brief and these rules.
3. Check live with `curl -sL https://setnayan.com/api/health`.
4. Never merge #8809, #8813 or #8833.

## Log (newest last)

- 17:28 UTC: Builders A and B started. #8833 builder told to fix dark mode and the Hub door; owner chose "fix, preview, hold".
- 17:40 UTC: Owner lifted the budget limit. All builders told to do full local proof and send progress lines. A3/A4 and B4/B5 queued. The supplier-panels builder was refused by the permission check and not started.
- 17:49 UTC: #8833 dark-mode fix pushed (b1eae2dd4). The Hub door was not a bug. The controller pushed preview/event-dashboard-panels.
- 18:13 UTC: #8833 option A pushed (a5fc2806b): Budget and Schedule open on Today; Who is here and Sponsors open on Guests; Hosts is left as it is. The preview branch was updated. Prototype part 1 wins over the site.mjs "view" rows.
- 18:11 UTC: A1 is #8834 (auto-merge armed). Its first CI run was red, from its own change; fixed in 5ed0f064c. Item 1 was already fixed on main. /help and /services/requests/new still hop. A2 is ready locally: readEventToPay; paid needs vendor_confirmed_at for suppliers on Setnayan.
- 17:40 UTC: B1 committed locally (8 token pages, two forwards, EVENT_HUB_PLAN).
- 18:23 UTC: Owner: "build the supplier panels too". Builder D started, held.
- 18:40 UTC: **The preview of a5fc2806b FAILED at Vercel deploy: too_many_routes (2051 > 2048).** Main is near the cap. Every builder was told:
  - panels use ONE catch-all intercept per slot (a table plus a static import map), not one folder per page;
  - forwards go only in the middleware list, never in next.config.ts;
  - each hand-over reports the route count before and after;
  - B4 (moving next.config redirects to middleware) frees routes, so it is brought forward.
- 18:32 UTC: Owner paused all Fable tasks; only work that needs no new Fable drawing continues. Fable's wake-up task is disabled. A, B, the #8833 builder and D continue: they build from drawings that already exist.
- 19:25 UTC: Fable finished prototype part 4 (admin) on #8813 @ 8b2dbf883, after the owner told it directly to continue on Opus 5.5. Admin is Focus | Full with Work, Money, People, Catalogue, Insights. 22 yes/no questions are open for the owner (7 new). Screens sent to the owner. Fable is paused.
- 20:26 UTC: **LIVE @ 38db710**: A1 #8834, A2 #8835, B1 #8837, A3 #8838. Checked: /waitlist → /start and /[slug]/find-my-table → find-seat answer 308 on www. The 18:07 and 20:07 scheduled deploys never ran (GitHub skipped the cron), so the controller dispatched deploy-prod at 20:14. **Rule for whoever runs this: if merged fixes are not live and no deploy-prod run is queued, dispatch it** (`gh api -X POST repos/iscasasola/setnayan-platform/actions/workflows/deploy-prod.yml/dispatches -f ref=main`), after checking no migration is pending.
- 20:26 UTC: In flight: B2 #8840 (the controller regenerated its baselines at 8b61236a9; one timing-flaky unit job re-run), A4 #8842 (CI), B3 (local preflight), #8833 and D (proof, held). Next heartbeat 21:15 UTC.
- 21:40 UTC: Builder A FINISHED: A1–A4 all merged (A4 #8842 @ 0b00e0616). Leftover: /help and /services/requests/new still hop.
- 21:43 UTC: #8833 query-panel rework d45eaea21 (47 panels by ?panel=, 5 address intercepts; ~+25 Vercel routes over main). preview/event-dashboard-panels fast-forwarded to it; **Vercel preview READY** (dpl_CrzSk8egxptH4ZjgohB4Pq9fzyeE). Link sent to the owner only. HELD for the owner's walk. Builder D converting #8843 onto the same mechanism; the controller pushes preview/supplier-console-panels when its sha lands (fast-forward only; force push is refused).
- 23:12 UTC: **LIVE @ 8386d5b** (controller dispatched; the 22:07 cron skipped too): B2 #8840, A4 #8842, B3 #8844, B5 #8847 on top of the 20:26 set. Checked: /weddings → /?discover=1, /storytellers → /creators (308), /admin/more → /admin/work?view=all (admin stays 307 by design). Builder A finished; Builder B has only B4 #8848 left (baselines by the controller at 8cbedf48b, CI running).
- 23:12 UTC: Previews for the owner (HELD): event dashboard at 774eef7c4 (shared scroll fix, READY); supplier console at f68a40fda (shared scroll fix, 1907 routes, building). Creating a preview branch on an existing sha did NOT trigger Vercel; a fast-forward to a new commit did. Before either merges, regenerate screens.generated.json for both (#8843's only red guard).
- 00:2x UTC 7 Dec: **LIVE @ 58608c4**: B4 #8848 (one redirect list, routes 1883 → 1839). Checked /waitlist, /pricing/plan, /storytellers forward in one 308. **Every go-live item on the fix list is live.** Builders A and B finished and stopped.
- **What is left:** the two HELD previews, waiting for the owner's walk.
  - event dashboard: #8833 @ 774eef7c4;
  - supplier console: #8843 @ f68a40fda, stacked on #8833.

  On the owner's "ship it":
  1. Regenerate screens.generated.json for both (#8843's only red guard).
  2. Take both PRs out of draft and remove do-not-auto-merge, #8833 first, then #8843 (rebased on main).
  3. Dispatch deploy-prod.

  Leftovers, not started:
  - /help and /services/requests/new still hop;
  - B5's softer story reads and the wall hero counter;
  - move TryAgain to a shared folder;
  - reading the 48 feature switches in production;
  - the first-panel-after-sign-in 24 px scroll offset on Documents.

  The heartbeat is stopped; nothing is in flight.
