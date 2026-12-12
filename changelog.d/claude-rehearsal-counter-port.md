### Fixed
- **The release rehearsal starts again.** Its request counter now listens on 24310, below the machine's borrowed-port range: on 54320 it died at random on `EADDRINUSE` (any outgoing local connection may borrow a port there), so recent runs stopped before the guest journey (open the invitation link → reply yes → the host sees them) was walked. If 24310 is ever taken, the step now names who holds it.
- The walk follows today's screens: the sign-in sheet's heading is "Sign in" (was "Sign in to Setnayan."), and the Home's "coming" number is marked `home-coming` (was `home-guests-coming`), and its door to the Event Hub reads "Hub" in the bottom bar.

SPEC IMPACT: None
