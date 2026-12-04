## 2026-12-05 · fix(website-pro): a non-host gets not-found on the plans page instead of a crash

### Fixed
- The plans page (`studio/website-pro`) read the event's services through the host-only entitlement client with no host check before it, so a signed-in non-host crashed it. It now answers not-found, like the other host pages (#8756). The other shared helpers (`readEventPlanHeld`, `readEventPlanCoverage`, `releasePro`) already catch the refusal; checkout re-reads services only after its own membership check.

SPEC IMPACT: None
