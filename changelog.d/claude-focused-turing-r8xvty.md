## 2026-12-08 · docs: the core files (consolidation Phase 3, PR A)

Consolidation plan § 3, Phase 3 (owner, 8 Dec 2026). Docs and one generator only; no page, look or data change.

- **`DESIGN.md` is the design master** (owner ruling 3, DECISION_LOG 6 Dec 2026), with its values in the new
  **`design/design-tokens.json`** (W3C DTCG, light and dark paired, generated from `app/globals.css` value for value).
  The five Part I rules stay word for word. Of the 11 standards disagreements logged on 6 Dec, the 5 a written ruling
  already decides are settled in DESIGN.md (#1 press, #2 PickMenu sheet + backdrop, #5 card radius 12, #6 no sample rows,
  #8 no icon disc or accent edge); the other 6 are listed as **controller to decide**, each with the default in use.
- **New:** `PRODUCT.md` (a pointer summary of the corpus), `AGENTS.md` (read order, commands, the Never list),
  `docs/MAP.md` (every folder's job, and where each kind of change goes), `CODEOWNERS` (the owner on the money,
  database, deploy, address and rules paths; review is requested, not required), `docs/adr/` (5 records).
- **`SITE.md` is generated:** `apps/web/scripts/gen-site-md.ts` writes every address from the page files plus the
  redirect list, the admin merged forwards and `next.config.ts`. `pnpm --filter @setnayan/web site:gen` writes it;
  `site:check` and `lib/site-md-is-fresh.test.ts` fail when it is stale. Never hand-edited.
- `CLAUDE.md` gains one pointer block that imports `PRODUCT.md`, `DESIGN.md`, `docs/MAP.md` and `AGENTS.md`.
- `.gitignore` allows `design/` and `CODEOWNERS` at the root (the root is an allowlist).

SPEC IMPACT: The corpus `HOUSE_DESIGN_STANDARD_2026-11-20.md` should point to this repo's `DESIGN.md` as the design
master (ruling 3), and its stale rows (MOTION § 4 rows 1, 16, 19 and § 5 row 35; HOUSE F3) need re-typing to match the
settled points. Corpus access from this session was read-only, so the corpus edit is the controller's.
