## 2026-12-05 · fix(host-pages): an entitlement read's fallback really catches it; a non-host gets not-found

### Fixed
- Story, Pakanta, the Event Details record and the website editor pages (editor, hero photo, living hero, our photos, widgets) no longer crash for a signed-in person who is not a host of the event: they get the event's not-found answer. Co-hosts and helpers are hosts by the same rule and keep every page.
- Every `f(await eventEntitlementClient(id), …).catch(…)` / `settle(f(await eventEntitlementClient(id), …))` now chains the read (`eventEntitlementClient(id).then((ent) => f(ent, …)).catch(…)`), so a refused or failed entitlement read falls back as written instead of escaping before the fallback exists. The schedule's one-person PDF export answers "part of Pro" (402) instead of a 500 when that read fails.
- New guard `lib/entitlement-fallback-really-catches.test.ts` fails the build if the escaping shape comes back.

SPEC IMPACT: None
