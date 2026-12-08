## 2026-12-08 · fix(deploy): production deploys exactly the commit whose migrations were pushed

Measured: deploy-prod ran `supabase db push` on c5782cd. #8888 (f4ec586, new table `papic_pending_records`, migration 20271382259175) then merged, and the Vercel deploy hook built main's **tip**. Production served f4ec586 with that migration not applied (0 ledger rows, `to_regclass` null) while f4ec586's own run sat queued. A deploy hook carries no commit, so the fail-closed `db push` only covered the sha it checked out.

- `deploy-prod.yml` no longer fires the deploy hook. The new `scripts/vercel-deploy-sha.mjs` creates the production deployment through the Vercel API with `gitSource.sha = github.sha`, the commit `db push` just migrated. It waits for READY, checks Vercel built that commit, and checks `/api/health` serves it. Any doubt is a red run, and the `deployed-prod` marker does not move.
- ⛔ **Never backward.** The hook always built the tip, so re-running an old run used to be harmless. Pinned, a "Re-run jobs" on an old run or a dispatch of an old ref would deploy old code over a newer database. Before it creates anything, the script reads the full sha production serves (Vercel's deployment for `setnayan.com`, cross-checked with `/api/health`). It then refuses unless GitHub's compare says `github.sha` is `identical` to or `ahead` of it, and is on `main`. `behind`, `diverged`, an unreadable sha or a failed compare all give a red run with nothing deployed (`deployDirection`).
- Uses the repo's existing `VERCEL_API_TOKEN`, `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` secrets. There is no Vercel project setting change. The job timeout goes to 35 min because the deploy now waits for the build.
- 🔒 `scripts/deploy-prod-pins-sha.test.mjs` (run in the `migration timestamp guard` step) fails when:
  - any workflow fires a deploy hook or `vercel --prod`;
  - the deploy is not given `github.sha`, or is reachable after a failed `db push`;
  - the checkout moves between `db push` and the deploy;
  - Vercel's git builds of `main` are turned back on;
  - the script accepts a branch name, a short sha, another built commit or another served commit;
  - the script deploys a sha that is behind or diverged from production, off main, or compared against an unreadable production sha.

SPEC IMPACT: None.
