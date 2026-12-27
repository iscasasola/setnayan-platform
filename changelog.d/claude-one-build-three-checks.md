## 2026-12-26 · perf(ci): the app is built once per pull request, not three times

The owner asked to cut the automated checks and said "Build cut 3".

- `lighthouse` and `playwright e2e (chromium)` were workflows that each ran the same `next build` as `production build`. On 25 Dec 2026 that was 290 repeated builds, about 2,550 job-minutes.
- Both now run on the build job's own build, in `ci.yml`. Each is still reported under its exact required name, as `bundle size check` already was. No test was removed and branch protection does not change.
- One failure does not hide another: after the build, every step runs whatever failed before it.
- On main, a red page-speed, browser or bundle-size check now turns the run red, so `main-checks` sees it. The page-speed check now runs on main too.

SPEC IMPACT: None
