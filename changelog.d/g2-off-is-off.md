## 2026-12-26 · fix: a part that is Off is not changed through a function either

- A helper with a part Off, and a coordinator the hosts switched Off, get the same answer from the functions of that part as from its tables. Hosts, a working coordinator, shops and guests are answered as before.
- A supplier's call time in a chat is shown to the seats that may open the Schedule.
- Which guest a supplier scanned follows the guest list for a coordinator the hosts switched Off; a shop keeps its own.
- Migration `20271409478336`. Tests: `a-helpers-changes-follow-their-access`, `a-writing-rule-beside-every-reading-rule`, `a-switched-off-coordinator`.
