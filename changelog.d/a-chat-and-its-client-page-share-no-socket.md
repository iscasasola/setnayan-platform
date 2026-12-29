## 2026-12-30 · fix(supplier): "About this chat" no longer crashes the console on a computer

- On a computer, a supplier's chat stands beside the client page. Both open the live payments connection under one name, and the second one threw: the console fell to its error screen on every row of "About this chat". Each copy now has its own name, as the seating plan does. The day's run-of-show header gets the same.
- A guard fails any new live connection that two copies would share.

SPEC IMPACT: None
