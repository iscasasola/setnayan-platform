## 2026-12-24 · fix(admin): on a phone, every admin table row is a card you can read whole

- **The shared admin table** kept its desktop width on a phone, so Disputes, Force majeure, Reviews and the rest showed one or two columns and hid the others off to the right. Below 640 px each row is now a card: every column beside its own name, nothing dropped, nothing to scroll sideways for. From 640 px up nothing changed.
- **Disputes › Resolve** is a full 44 px press on a phone.
- Guard: `a-table-row-is-a-card-on-a-phone.test.ts` renders the table and checks no column is dropped, each one is named, and the row is still a table row to a screen reader.

SPEC IMPACT: None.
