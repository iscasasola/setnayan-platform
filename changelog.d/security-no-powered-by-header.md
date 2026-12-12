## 2026-12-12 · fix(security): stop sending the X-Powered-By header

`poweredByHeader: false` in `apps/web/next.config.ts`. Every response named the framework
(`X-Powered-By: Next.js`), which the 11 Dec ZAP passive scan flagged (security register row Z2).
No behaviour change for users.

SPEC IMPACT: None
