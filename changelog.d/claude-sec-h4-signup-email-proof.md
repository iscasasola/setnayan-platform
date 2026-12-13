## 2026-12-11 · fix(security): a deployed build never marks an unproven email as confirmed

`isEmailVerificationRequired()` (`apps/web/lib/email-verification.ts`) is now always true on a deployed build, meaning production and every Vercel preview (previews share the production database). `NEXT_PUBLIC_REQUIRE_EMAIL_VERIFICATION` only decides it off a deployed build, so local sign-up still needs no inbox. Before this, an unset or mistyped flag meant sign-up auto-confirmed the address (`email_confirm: true`) on both doors in `app/signup/actions.ts` and on `lib/open-shop-account.server.ts`.

Production has required verification since 2026-09-22 (Supabase Auth sends through Resend), so this adds no sign-up step there. It makes that the only possible state.

Also, a verification-required sign-up is no longer routed down the sign-in-now path (`autoConfirmed`), which only ended at a login box that would refuse them. It goes to "check your email". Proof: `apps/web/lib/a-deployed-build-never-confirms-an-unproven-email.test.ts`; `lib/verify-honesty-revenue.test.ts` is updated for the new rule.

SPEC IMPACT: None. Production behaviour is unchanged if the flag is set as documented; previews now match production.
