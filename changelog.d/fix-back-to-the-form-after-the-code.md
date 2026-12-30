## 2026-12-30 · fix(supplier): turning on two-step sign-in brings you back to the form

- After the 6-digit code is accepted, the page that asked for it opens again by itself. The sheet's own step back used to cancel that move.
- With no page to go back to, the row on Sign-in & security reads "On" at once.
- The mark that opens "Add a payment option" on arrival is taken out of the address, and the Shop tab does not keep it.
- The words about the code hold for people who sign in with Google and have no password.

SPEC IMPACT: None.
