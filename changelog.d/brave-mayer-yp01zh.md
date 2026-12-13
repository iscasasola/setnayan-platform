## 2026-12-08 · perf(maker): headroom under the Maker's first-load ceiling, the uploader and the sign-in panel load when used

The Maker's first-load JS sat about 0.4 KB under its 509 KB ceiling (`scripts/check-maker-js-budget.mjs`), and build noise had tipped one PR over. The ceiling is unchanged. Two pieces the Maker never draws on its first paint now load when they are used. Measured on a clean build: the Maker went from 508.6 to **483.7 KB** (25.3 KB of headroom), and the shared bundle from 105.2 to 105.3 KB, the runtime's entries for the two new chunks.

- **The shared uploader (`FileUpload`, about 15 KB gz with its own imports)** reached the first load two ways:
  - Details › Hero (`maker-made-once.tsx`): a server file, so Next shipped the uploader eagerly, although the Maker hands that panel the Cover Scene's rows and never draws the form.
  - Love Story's Add a moment (`moment-sheet.tsx`): the uploader draws only inside the open sheet.

  Both now import the new stand-in `app/_components/file-upload-lazy.tsx`, with the same name and props, in its own named chunk. Until its code lands, the stand-in posts the field's current refs as the same hidden inputs the uploader writes. An edited moment saved in that window keeps its photos, because the save reads a missing `media` as no photos. Held by `file-upload-lazy-keeps-the-value.test.ts`.
- **The sign-in panel (about 10 KB gz with the sign-in card, password field, strength meter, Turnstile and forming mark)** rode in through the front-door shell's `useSignInPanel`. It is now one named `sign-in-panel` chunk, loaded when Sign in is pressed. The static import was a measured choice from 2026-08, when the shared bundle had 0.2 KB of room; it has about 97 KB now. `seam-invariants.test.ts` now holds "exactly one named import()" in place of "no import()".
- **fix(auth): a Google press that never answered no longer takes the page.** `google-address-door.tsx` awaited `signInWithGoogle` inside a transition with nothing to catch it. With no signal, React rethrew the failure and replaced the page with the error screen; the Maker was exposed too, because its shell mounts the panel. Now the button comes back, as in the file's desktop and native branches, and a redirect still travels. `lib/a-failed-press-never-replaces-the-maker.test.ts` found it once the Maker's preload reached the panel.
- **The Maker warms both while idle** (`maker-tools.tsx`: `maker:file-upload`, `maker:sign-in`), so the first press never waits.
- `lib/the-maker-first-load-leaves-the-row-behind.test.ts` now also fails if the uploader returns to the Maker's first load.

SPEC IMPACT: None.
