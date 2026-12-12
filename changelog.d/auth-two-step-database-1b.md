## 2026-12-09 · feat(sign-in): changing a supplier's payment options needs two-step sign-in, in the database (M1 of #8879)

The owner chose **B** on 9 Dec: two-step sign-in is required for supplier payment settings only (plan § 7 M1, Q1). This replaces the earlier draft of this PR, which locked every table.

- **Migration M1** `20271382929087_mfa_strong_session_guards_supplier_money` adds three RESTRICTIVE policies on `public.vendor_payment_methods`, one per write command, all `TO authenticated`:
  - `vendor_payment_methods_insert_needs_two_step` (`WITH CHECK`);
  - `vendor_payment_methods_update_needs_two_step` (`USING` + `WITH CHECK`);
  - `vendor_payment_methods_delete_needs_two_step` (`USING`).
- **The check:** each policy carries the same inline predicate. A write needs `aal = 'aal2'`, or an `amr` holding `passkey` (Face ID counts, Q4).
  - There is no helper function, so the RLS canon stays at 8 patterns + 4 helpers.
  - A person with no authenticator is refused too (Q1: "set up two-step first").
- **Untouched:**
  - SELECT, because the two permissive `FOR ALL` owner and team-admin policies stay as they are;
  - the moderation trigger and the column grants;
  - the service role (auto-approve and the admin desk);
  - `vendor_payouts` and every other table.
- 🔒 `tests/db/supplier-payment-options-need-two-step.db.test.ts` covers, for insert, update and delete:
  - `aal1` is refused, and a token with no `aal` claim is refused;
  - `aal2` and a passkey sign-in are allowed;
  - SELECT at `aal1` and the service role are unchanged;
  - the policy shape;
  - nothing else in the database carries a two-step policy or helper;
  - a neutralisation case.
- `tests/db/payment-method-moderation-not-self-approvable.db.test.ts`:
  - its vendor now signs in with the code (`aal2`), so it keeps testing moderation and not the new lock;
  - its "owner policies are FOR ALL" check now looks at permissive policies only.

**Must land with PR 3, not before:** the four payment-options actions write through the supplier's own session. With M1 live and no `requireStrongSessionAction` in front of them:
- an insert shows a raw RLS error;
- an update or delete matches no row and still says it worked.

SPEC IMPACT: None. This is M1 exactly as written in PLAN.md § 7 (@ 3e34aa1c18); the owner's B is already recorded there.
