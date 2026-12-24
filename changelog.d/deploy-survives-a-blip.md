## 2026-12-24 · fix(deploy): one dropped look at the build no longer turns a good deploy red

Measured: run 51581181487 lost one status read while Vercel was building. The run went red, yet production served the commit. The marker did not move, so the next run would have paid for the same build again.

- `scripts/vercel-deploy-sha.mjs` looks again when a status read drops, hangs for 30 seconds, or gets a 429 or 5xx, until the existing 15-minute limit. A refusal (other 4xx) or a failed build is still red at once.
- The request that creates the deployment is never retried.
- `scripts/deploy-prod-pins-sha.test.mjs` covers a drop, a 502, a hang, a 429, no answer at all and a refusal.

SPEC IMPACT: None.
