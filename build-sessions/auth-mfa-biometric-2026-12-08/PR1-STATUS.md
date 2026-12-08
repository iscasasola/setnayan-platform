# PR 1 status: two-step sign-in, opt-in for every account

- **PR:** https://github.com/iscasasola/setnayan-platform/pull/8889
- **Branch:** `claude/affectionate-hypatia-xd18f0`
- **State:** handed over to the ship controller (`STATUS: handed-over`), auto-merge armed (merge commit). It merges
  only when every required check is green.
- **Waiting on the ship controller:** regenerate `apps/web/lib/ugat/screens.generated.json`
  (`pnpm -C apps/web ugat:screens`). The new page `/login/code` makes it stale, and builders don't regenerate
  baselines. A local fresh scan passes all three map checks, with no new findings.
- **Waiting on the controller (corpus):** paste `HOUSE_TEMPLATES-T38-draft.md` into the specs repo's
  `HOUSE_TEMPLATES.md`. The DECISION_LOG row is already there.
- **Overlap:** #8863 (guided first login) edits the same `return { ok: true, destination }` line in
  `apps/web/app/login/actions.ts` and a nearby hunk in `apps/web/app/auth/callback/route.ts`. Whichever merges
  second resolves a small textual conflict; keep both (resume landing, then the second-step check).
- **Not verified:** against the hosted Supabase project (no keys in the cloud session; walked against a local
  stand-in); whether recovery codes are switched on there (the UI handles "off").
- **Screenshots:** `pr1-shots/` (drawing frame vs 375 light · 375 dark · desktop).
