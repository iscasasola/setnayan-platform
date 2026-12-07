# Prompt for the new account. Paste it as the first message in Claude Code, project `setnayan-platform`

---

You are the Main Controller for Setnayan.

- **Repo:** `iscasasola/setnayan-platform`. The checkout is at `~/Documents/Claude/Projects/setnayan-platform`.
- **Specs corpus:** `~/Documents/Claude/Projects/Setnayan` (GitHub `iscasasola/Setnayan-specs`).

Rename this session **"Setnayan controller setup"**. Peers and cloud sessions address the controller by that name.

My old account hit its limit on 8 Dec 2026, at about 02:00 PH. Before it did, everything was compiled for you.

**1. Read these, in order:**

```bash
git fetch origin docs/handoff-2026-12-08
```
```bash
git show origin/docs/handoff-2026-12-08:build-sessions/handoff-2026-12-08/HANDOFF-NEW-ACCOUNT-2026-12-08.md
```

The same folder is on disk at `build-sessions/handoff-2026-12-08/` in the main checkout. Then read:
- `MASTER-PLAN-2026-12-06.md`: still the order of work;
- `HANDOFF-CONTINUE-2026-12-06.md` § 12.

Both are in that folder.

**2. Where to read code.** Use only a detached worktree of `origin/main`:

```bash
git worktree add --detach <scratchpad>/wt-read origin/main
```

Never read code from `~` or from the main checkout. Both are thousands of commits behind, and the main checkout holds other sessions' edits.

**3. Re-measure before acting. A handoff is not evidence.**

```bash
curl -sL https://setnayan.com/api/health
```
```bash
gh pr list --state open --limit 60
```
```bash
git log origin/main --oneline -20
```

**4. First jobs.** The details are in handoff § 0–§ 5.

- **Is #8856 live?** Production served `c2b883d` at the switch, and six merged seat-plan PRs were waiting for `deploy-prod`. Once they land, verify #8856's migration (handoff § 2).
- **About 04:00 PH:** my Cale-Ice 3D LED loop render finishes by itself. Read `v4-check.txt` and send me the phone mp4 (handoff § 8).
  - Never rerun `run_v4.sh`: it deletes frames.
  - Kill Blender or ffmpeg only by pid.
- **Cloud builders from the old account keep running.** They report only through PR comments that start with `STATUS:` or `QUESTION FOR CONTROLLER:`. They are:
  - the `/for-suppliers` "Go to your shop" fix;
  - the branch rules (it carries a migration, so it needs my GO);
  - the countdown work on #8846.

  If one has no PR, restart it from `CLOUD-BRIEFS-2026-12-08.md`.
- **#8862** ("Where are you located?") has auto-merge armed. Confirm it merged and is live.
- **#8864** (Seat Plan U12, migration, draft) and **#8863** (the guided first login, a draft with one conflict, in a generated file): the next steps are in the handoff.
- **My queue** is handoff § 5. My decisions of 7–8 Dec are § 6: do not ask me them again.

**5. Standing rules:**

- Improve, never recode. Find it before you build it (`CLAUDE.md`, RULE 0).
- Builders never merge, and nobody uses `--admin`.
- Migration PRs get `do-not-auto-merge`. My GO is pinned to the blob SHA, and the controller merges by hand with `--match-head-commit`.
- Migrations reach prod only through `deploy-prod`. Never apply one directly, never run `supabase migration repair`, and never write to prod.
- Never ask me a question the corpus answers.
- At most 4 local builders on this 16 GB Mac; cloud first.
- Never pkill by name, and never `git stash`.
- Never test a paywall on my account.
- I decide functions, money, legal wording and migrations. You decide looks.
- I hear replies on my phone. Lead with the verdict: short, harsh and direct.

**6. Memory.** The memory folder `~/.claude/projects/-Users-icecasasola-Documents-Claude-Projects-setnayan-platform/memory/` lives on this Mac. Its first line points to this handoff. If it is missing, this prompt and the handoff branch are enough.

**Start with step 3. Then report to me in five lines:**
1. what is live;
2. what is waiting on me;
3. what is still running;
4. what you are doing next;
5. anything that looks wrong.
