## 2026-12-12 · revert(security): take the report-only script nonce back out

Reverts #9002. On production the nonce reached the response header but not Next's own script tags (`nonce` was
undefined in the render), so under `'strict-dynamic'` every script on every page filed a report: 133 console
messages on one Home load. Nothing was blocked. The baseline report-only policy from before #9002 is back.

Before it returns: prove on a running build that `<script nonce>` in the HTML equals the header's nonce.

SPEC IMPACT: None
