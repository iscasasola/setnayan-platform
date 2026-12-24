## 2026-12-24 · fix(admin): the "Book by" deadline says "saved" only when it was

- **Catalogue › a service › "Book by … before":** the save starts the same way as every other save on that page. When no row changed it says so, instead of "Deadline saved." A save that fails says nothing changed and to try again.
- Guard: `every-admin-page-checks-itself.test.ts` already read every admin page. It now reads every admin server action too, so a new one is covered the day it ships.

SPEC IMPACT: None.
