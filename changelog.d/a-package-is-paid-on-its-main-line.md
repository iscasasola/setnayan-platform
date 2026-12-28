## 2026-12-27 · fix(payments): a package is paid on its main line

- A booked package asks for its first payment on the main line only. Its other lines say "Part of <package>. It is paid on <supplier>'s main line." and lead a host there. A payment that was logged on one of them stays in its list.
- The shop's client page, its payment requests and "Log a payment" in the chat open the package's main line.

SPEC IMPACT: None
