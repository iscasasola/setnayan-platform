## 2026-12-28 · perf(styles): public pages load a stylesheet of their own

- The public pages, `app/(shell)`, waited for one stylesheet holding the whole app (about 113 KB compressed). They now load one generated from the code they reach (about 64 KB). Every other area loads the full sheet, unchanged and in the same order.
- Each area's outermost layout names its main sheet as its first import (`app/_base-styles/full` or `/public`); the root layout loads none. 25 route folders gained a layout that only does this.
- The full sheet follows in the background on public pages, in its proper place, so moving into the app never changes which rule wins (`lib/sheet-order.ts`, `scripts/write-sheet-order.mjs`). The build stops if the two sheets cannot be told apart.
- `app/globals.css` stays the only place to write shared rules.

SPEC IMPACT: None
