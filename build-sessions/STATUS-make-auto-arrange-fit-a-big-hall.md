## Controller status — 2026-12-05 15:27 UTC

1. **WHO** — "Make Auto arrange fit a big hall's tables" · cloud · claude-opus-5-5 · seat plan Auto arrange (`solveAutoLayout` in `apps/web/lib/seating.ts`).
2. **DONE** — the fix is committed and pushed to `claude/gifted-babbage-8b6yrh` @ `eccdc07f2`. **No PR yet**, so it is not merged and not LIVE.
   - Live check: `setnayan-platform-web.vercel.app/api/health` gave no answer from this container (HTTP 000). `setnayan.com/api/health` serves `c96a60d`, which does not include this commit.
3. **IN FLIGHT** — branch `claude/gifted-babbage-8b6yrh`. Last commit `eccdc07f2` "fix(seat plan): Auto arrange fills a big hall". Uncommitted work: no (only this status file).
   - What's left: open a PR when told to, then Ship reviews it.
4. **STILL TO DO**
   - Open the PR and hand it over. Done = `STATUS: handed-over` and `gh pr ready`.
   - After PRs #8775, #8779 and #8780 merge, drop the dev lab's keep-only-what-fits workaround (`labLaidOutTables`). Done = the lab shows every table.
5. **NEEDS YOUR DECISION**
   - 🟠 OK to open the PR? This session opens one only when asked.
   - 🟠 Behaviour change: in a sized room, a table's chairs now keep one walkway (the chosen aisle width) from every wall, where before table centres stayed between 8 % and 92 % of the room. Big halls fit more tables. A small room may fit a few fewer, because tables no longer hang over the wall.
6. **BLOCKERS** — none known. CI has not run, because there is no PR.
   - Possible file overlap: the venue-parts PRs (#8775, #8779, #8780) may also touch `lib/seating.ts` and `lib/seating-oracle.test.ts`. I have not checked.
7. **RISKS**
   - Not done: the full `pnpm preflight`, screenshots, and a browser walk.
   - Done and green: the seating unit suites (304 tests), `pnpm typecheck`, and ESLint on the two files I changed.
   - No baseline changed. No migration.
   - The percent row constants in `geometry.ts` are unchanged, so Line up and `computeAutoLayout` work as before.
