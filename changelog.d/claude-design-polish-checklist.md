## 2026-12-13 · design: the polish checklist is part of the template

Owner: 17 polish rules become part of the template, so every page follows them.

- `DESIGN.md` § "Polish checklist": one line per rule, in our tokens and classes. `.claude/rules/design-and-wiring.md` § E 22 and both `REDESIGN-PAGE-PROMPT.md` copies now ask builders to walk it before `STATUS: ready`.
- New ratchets (per-file, `scripts/lib/file-ratchet.mjs`): `lint:focus-ring` (rule 11), `lint:full-height` (rule 15), `lint:raw-hex` (rule 10). In CI's blocking-guards gate. 🔒 `lib/design-polish-guards.test.ts`.
- Shared layer: the one shell, the supplier frame and the inspector use `dvh`/`svh` instead of `vh` (desktop unchanged); `.sn-code` (DM Mono, slashed zero) for codes and IDs; `--m-shadow-tint` / `shadow-m-tint`; `.sn-hang` for hanging quote marks, used by the shop's pinned review.
- Audit: `audits/design-polish-2026-12-13.md`. Lab: `/dev/polish-lab`.

Not changed: no page restyled; the Event Hub, supplier claim and scanner, sign-in and checkout flows are untouched.

SPEC IMPACT: None. The design master is this repo's DESIGN.md (owner ruling 3, 6 Dec 2026).
