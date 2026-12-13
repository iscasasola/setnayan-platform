# AGENTS.md: for any coding agent working in this repo

> The rules for every agent (Claude Code, or any other tool that reads `AGENTS.md`) are in [`CLAUDE.md`](CLAUDE.md)
> and [`.claude/rules/design-and-wiring.md`](.claude/rules/design-and-wiring.md). This file is the short entry and the
> commands; it does not repeat the rules. If this file and `CLAUDE.md` disagree, `CLAUDE.md` wins.

## Read first, in this order

1. [`CLAUDE.md`](CLAUDE.md): what Setnayan is, who does what, the one piece for each job, the connection map, the hard rules.
2. [`.claude/rules/design-and-wiring.md`](.claude/rules/design-and-wiring.md): the guardrails every build obeys.
3. [`.claude/skills/think-and-build/SKILL.md`](.claude/skills/think-and-build/SKILL.md): the four steps before any code.
4. [`PRODUCT.md`](PRODUCT.md) · [`DESIGN.md`](DESIGN.md) · [`docs/MAP.md`](docs/MAP.md) · [`SITE.md`](SITE.md) ·
   [`docs/adr/`](docs/adr/) · [`CODEOWNERS`](CODEOWNERS), as the task needs them.
5. The specs corpus (`iscasasola/Setnayan-specs`) for any product decision. It wins over this repo's summaries.

## Commands (from `apps/web` unless said)

| Job | Command |
|---|---|
| Install (repo root) | `pnpm install` |
| Dev server | `pnpm --filter @setnayan/web dev` |
| Unit tests | `pnpm test:unit` (from `apps/web`) |
| One test file | `pnpm exec tsx --test lib/<file>.test.ts` |
| Full preflight before a hand-over | `pnpm preflight` |
| Regenerate `SITE.md` after a page or forward changes | `pnpm site:gen` (check: `pnpm site:check`) |
| New migration | `pnpm migration:new` (repo root); never apply one by hand |

## Never

- Merge, rebase, force-push, or arm auto-merge. The Ship controller merges.
- Regenerate a lint baseline to go green (`screens.generated.json`, `*.baseline.txt`, the exposure surface).
- Write to production. Prod is SELECT-only for sessions; migrations go through the pipeline.
- Type a price, a count or a hex colour into code. Read the catalog; use the token.
- Hand-edit `SITE.md`, `CHANGELOG.md` or `STATUS.md`.

## Hand-over

One `changelog.d/<branch-slug>.md` fragment per PR, with a `SPEC IMPACT:` line. In the PR: what changed, the gates
run and their results, what was not verified, said plainly.
