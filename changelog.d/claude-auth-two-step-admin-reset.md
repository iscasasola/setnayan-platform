## 2026-12-12 · feat(admin): reset someone's two-step sign-in after a lost phone; an admin's reset takes two admins (PR 2b of #8879)

Plan `build-sessions/auth-mfa-biometric-2026-12-08/PLAN.md` § 4.1 (Q6). Owner GO 12 Dec 2026 for this PR and its migration, relayed by the controller.

- **Admin › Accounts › the person ⋯ › Reset two-step sign-in** (a new danger row, behind the same `ConfirmForm` as its neighbours). The admin types what they checked (Q6: the message came from the account email; for a supplier, the name matches the ID on file).
  - **The person is not an admin:** done at once. Every authenticator is removed (Supabase removes the backup codes with them), then they are signed out on every device (`revokeAllSessions`). One `mfa_reset` row goes to the Admin log with the reason, and they get an email: "Your two-step sign-in was reset … If this wasn't you, reply to this email."
  - **The person is an admin:** a `reset_admin_two_step` request opens in Approvals. Nothing is removed until a second admin approves it (or the owner, typed + 24 h). The same four-eyes claim as every two-admin act. The person being reset cannot approve it.
  - Never your own account. A missing reason is refused. "Has no two-step sign-in" and "Couldn't read / couldn't remove" each say so; none reads as done.
- **One executor:** `lib/auth/two-step-reset.server.ts` (`resetTwoStepFor`, `emailTwoStepReset`), used by the ⋯ row and the approvals dispatcher.
- **Where the two-admin rule lives:** `lib/two-admin-promise.ts`, beside the § 9.1 table (`RESET_ADMIN_TWO_STEP_ACTION`, `twoStepResetNeedsTwoAdmins`). Not a row of `TWO_ADMIN_PROMISES`: that list is the Vendor Agreement's § 9.1 transcribed and held word for word against the help copy, and the contract does not name this act (controller ruling, 12 Dec).
- **Migration** `20271385637423_admin_approval_reset_admin_two_step`: rebuilds `admin_approval_requests_action_type_check` with one more value, `reset_admin_two_step`. No table, column, grant or policy change; nothing widens access.
- New type wired everywhere the queue needs it: the `ApprovalActionType` union and label (`lib/admin-approvals.ts`), its area (`team`, `lib/admin/areas.ts`), and a dispatcher arm (`app/admin/approvals/actions.ts`).
- `lib/admin/areas-and-can.test.ts` now reads the action list from the LATEST migration that rebuilds the CHECK, not a fixed file.
- 🔒 `lib/auth/two-step-reset-takes-two-admins.test.ts` (with neutralisation cases).

**Not in this PR:** removing Face ID passkeys on reset. The passkey API lives only in `lib/auth/passkey.ts` behind its switch (PR 4, #8941), which adds that step. The ⋯ row shows no "On · Authenticator added …" status line: reading every listed person's factors would be one auth call per row.

SPEC IMPACT: None. This is PLAN.md § 4.1 as approved (Q6); the only departure is the two-admin rule's home, ruled by the controller on 12 Dec.
