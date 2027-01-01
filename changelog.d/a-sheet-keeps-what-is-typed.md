## 2026-12-31 · fix(event settings): a box being typed in keeps every letter while the sheet reads its rows again

- When Event settings read its rows again (after a save, or a change by a co-host), a box could fall back to its old letters for a moment. The rows in hand now stay until the new ones are ready.
- The sheet no longer reads again because of its own read.

SPEC IMPACT: None
