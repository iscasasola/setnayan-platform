### Fixed
- **The release rehearsal starts again.** Its request counter now listens on 54310: the local Supabase stack took 54320, so every run since late Nov died on `EADDRINUSE` before the guest journey (open the invitation link → reply yes → the host sees them) was walked. If 54310 is ever taken, the step now names who holds it.
- The walk's sign-in step looks for the sign-in sheet's current heading ("Sign in"; it was "Sign in to Setnayan.").

SPEC IMPACT: None
