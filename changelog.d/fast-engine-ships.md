## 2026-12-30 · fix(deploy): Vercel accepts the build again, and CI catches a build it would refuse

- The WebAssembly engine's files are listed at their real path only. Listed through a symlink as well, Vercel refused the whole deployment (production kept serving the version before it).
- `scripts/check-traced-symlinks.mjs` runs after CI's build and fails on that shape. Guard: `lib/a-build-vercel-can-deploy.test.ts`.

SPEC IMPACT: None.
