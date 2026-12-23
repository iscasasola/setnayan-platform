## 2026-12-23 · chore(licence): AGPL-3.0 → all rights reserved

The owner asked to protect the app from being cloned, chose to keep this repo public for now (CI is free on public repos), and said "Change the licence".

- `LICENSE` is now an all-rights-reserved notice. Versions already published under AGPL-3.0 stay under it, GitHub's own view-and-fork terms still apply, and third-party parts keep their own licences.
- `README.md` and `STATUS.md` say the same thing.
- Checked first: no GPL-family code is shipped in the web app from a direct import. `audio-decode` (a devDependency) pulls in two GPL decoders, but only `scripts/lib/beat-grid.mjs` imports it. Keep it out of app code.
- No app code changed.

SPEC IMPACT: `DECISION_LOG.md`, `API_Integration_Checklist.md` and `Installed_Stack_Inventory.md` said AGPL-3.0; updated in the specs repo.
