## 2026-12-08 · plan: two-step sign-in and Face ID sign-in (PLAN ONLY)

- `build-sessions/auth-mfa-biometric-2026-12-08/PLAN.md`: two-step sign-in (Supabase TOTP, GA) for Setnayan admins
  (required) and suppliers (recommended: required to change money settings), and Face ID / fingerprint sign-in
  (Supabase passkeys, experimental) on the web and inside the iPhone app with no new app version. Covers enforcement
  (inside `requireAdmin`, the supplier money actions, restrictive RLS), recovery (backup codes, a Setnayan reset with
  an audit row, two admins for an admin), a five-PR split, guards, one named migration (M1) and eight owner questions, all approved 8 Dec.
- `auth_mfa_biometric_2026-12-08.html`: the drawing, script-free, every frame light and dark (Proposed · Now · Notes);
  `gen/` rebuilds it.
- No app code changed. No migration written.

SPEC IMPACT: Owner approved Q1–Q8 on 8 Dec; one DECISION_LOG row in the specs corpus records them. M2 dropped.
