## 2026-12-06 · docs(audit): motion coverage audit — is the whole app fully animated?

Read-only plan. A code sweep of every area (public, couple, guest, supplier, coordinator/team, admin) plus a signed-out live pass on setnayan.com at 375 px touch, light, dark and reduced motion, measured against the motion standard and House Design Part K3. The report, screenshots and the re-runnable scanners are in `build-sessions/motion-coverage-audit-2026-12-06/`. No app code changed. Never merged.

SPEC IMPACT: None applied. The report lists two corpus conflicts for the owner: MOTION § 4 row 1 press timing (Tap 120 · Rise 700) against § 0 and House D1 (Tap 100 · Release 280), and House D2 "PickMenu rises as a sheet on a phone" against the shipped dropdown.
