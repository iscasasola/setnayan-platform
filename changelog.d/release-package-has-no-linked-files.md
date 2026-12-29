## 2026-12-30 · fix(release): Vercel accepts the release again, and a pull request fails first next time

Every release after #9648 was refused after a green build: "invalid deployment package … files in symlinked directories". The WebAssembly engine is now imported, which packs its folder as pnpm's link, while `outputFileTracingIncludes` also placed files through that link.

- `next.config.ts` names only the real folder, where the engine reads its files at run time.
- `scripts/check-traced-symlinks.mjs` reads what each server function carries after `next build` and fails the pull request on this mix.
- The release waits 22 minutes for the build, not 15: two good releases on 29 Dec were ready after 16 and 17 minutes and were marked failed.

SPEC IMPACT: None
