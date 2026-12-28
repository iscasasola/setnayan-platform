## 2026-12-28 · fix(bundles): the bundle maker reads its amounts as they are written

The five amount boxes of the bundle maker use the shared box. "2,500.50" is no longer read as 250,050, and an amount that could mean two things says why under its box. Save sends nothing while such an amount stands in a box.

SPEC IMPACT: None
