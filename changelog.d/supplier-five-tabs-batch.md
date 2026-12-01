## 2026-12-01 · fix(supplier): the five-tab batch — doors follow the sections that moved, baselines regenerated once

Batch merge of #8620 (nav + Service cards) · #8621 (Clients) · #8623 (Today) · #8624 (Shop).

- Six doors still pointed at Shop sections that moved: "Pick which stay on" (Today line, booking ask, lock notice,
  the stay-on action's return) now opens `/vendor-dashboard/services#stay-on`; the two analytics doors open
  `/vendor-dashboard/shop/business`.
- Overlapping guard tests from the four builders resolved to the merged code (Today draws no code; the bar's create
  door left; Shop face is `<ShopFace>`; Settings rows; Shop's Business/Promote routes beside `shop.maker`).
- Generated once for the batch, by their generators only: `screens.generated.json`, `port-control-baseline.json`,
  `template-score.baseline.json` (lowered), `field-template.baseline.txt` (page-parts 1→0 locked).

SPEC IMPACT: None (built to the approved drawing, specs bd61aa71; DECISION_LOG 080ed37c / 256dcf13).
