# Draft for the specs corpus: `HOUSE_TEMPLATES.md` § D, row T38 (plan § SPEC IMPACT: "lands with PR 1")

The builder of PR 1 could not write to `iscasasola/Setnayan-specs` (its push rights cover only its own platform
branch), so the row is drafted here for the controller to paste. The DECISION_LOG row it cites (2026-12-08,
"TWO-STEP SIGN-IN + FACE ID SIGN-IN — OWNER APPROVED ALL 8 RECOMMENDATIONS") is already in the corpus.

---

### T38 · The code step (two-step sign-in)
- **Rule.** A second step lives in the SAME sign-in card, never a new page look: the card's head ("Enter your
  code", forming mark), six code boxes (one `one-time-code` input painted as six boxes, sends at the sixth digit),
  one brand Continue, then two text links: "Use a backup code" (only when the account has backup codes) and
  "Lost your phone?". Those two swap the card's content in place to the backup-code pane (input · Sign in ·
  "No backup code?" line · neutral "Message Setnayan" → the Talk to Setnayan form, prefilled) with "Back to the
  code". Every refusal has its own words in a `role="alert"` banner (wrong · too many tries · couldn't check ·
  couldn't reach Setnayan · backup wrong · backup codes off · sign-in ended); none reads as success. Words:
  "two-step sign-in", "authenticator app", "backup codes"; never 2FA, MFA or SMS. The Profile row (Sign-in &
  security) is one `sn-tile`: Off + "Turn on", or On · since {day} with Authenticator (Remove) and Backup codes
  ("9 of 10 left", New codes); a failed read says so and offers Reload, never "Off".
- **Why in-card, not a Sheet (walked 8 Dec).** The drawing's P5 shows a Sheet. The sign-in overlay sits at
  z 200 and the shared `Sheet` portals to `<body>` at z 50, so a Sheet opened from the card drew UNDER it:
  pressable, invisible. The pane keeps the drawing's content and the card's own "content swaps in place" motion.
- **Ruling.** 2026-12-08 `TWO-STEP SIGN-IN + FACE ID SIGN-IN — OWNER APPROVED ALL 8 RECOMMENDATIONS`; drawing
  `build-sessions/auth-mfa-biometric-2026-12-08/auth_mfa_biometric_2026-12-08.html` (platform PR #8879) P1–P5.
- **Shipped.** `apps/web/app/login/_components/code-step.tsx` (in `sign-in-card.tsx` and `/login/code`);
  `apps/web/app/_components/auth/code-boxes.tsx`; Profile
  `apps/web/app/dashboard/(account)/profile/_components/two-step-{row,enrol-sheet,backup-codes}.tsx`; words
  `apps/web/lib/auth/code-step-words.ts`; the one reader `apps/web/lib/auth/assurance.ts`.
- **Guard.** `apps/web/app/login/the-code-step-is-honest.test.ts` · `apps/web/lib/auth/the-level-has-one-reader.test.ts`.
- **Applies.** ON (offered to every signed-in account; required of no one until PRs 2–3).

Summary table line: `| T38 | The code step (two-step sign-in) | yes | yes |`
