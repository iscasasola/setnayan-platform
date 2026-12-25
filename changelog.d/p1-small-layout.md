## 2026-12-24 · fix(layout): four small faults on a 360 px phone

- **Chat pins.** Folded to one row, the pins hid the Waiting line and said nothing. The folded row now counts it: "Due now · 1 waiting for …".
- **Form rows.** On a narrow row a name ("Where", "Catering") ran over its ⓘ. The name keeps its width and the pill gives way. Rows with room are unchanged.
- **Team.** A supplier's service and chapters wrap to two lines before they are cut.
- **Payment rows.** A wrapped payment line no longer ends on a "·" (payment history, the Next line, Budget, the supplier's payment confirm).

Guard: `lib/a-small-phone-reads-every-line.test.ts`. No migration.

SPEC IMPACT: None.
