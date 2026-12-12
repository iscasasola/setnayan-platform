### Fixed
- **The release rehearsal starts again.** Its request counter now listens on 54310: the local Supabase stack took 54320, so every run since late Nov died on `EADDRINUSE` before the guest journey (open the invitation link → reply yes → the host sees them) was walked. If 54310 is ever taken, the step now names who holds it.

SPEC IMPACT: None
