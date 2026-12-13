## 2026-12-13 · docs(sign-in): the owner's setup steps for two-step sign-in and Face ID

- New `build-sessions/owner-signin-setup-2026-12-13.md`: plain, numbered steps for the owner.
  - Check the deploy.
  - Turn on `TWO_STEP_SIGN_IN_ENABLED` in Vercel and redeploy.
  - Set up his own authenticator and save his backup codes on Profile › Sign-in & security.
  - After #8941 is live: the Supabase passkey settings (RP ID `www.setnayan.com`, origin `https://www.setnayan.com`), then `NEXT_PUBLIC_PASSKEYS_ENABLED`.
- It says why the switch is urgent: M1 (#8900) already refuses supplier payment-option changes until two-step sign-in can be set up.
- No code change.

SPEC IMPACT: None.
