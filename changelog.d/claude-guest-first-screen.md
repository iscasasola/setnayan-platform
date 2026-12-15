## 2026-12-15 · fix(event-hub): the veil's "Tap or swipe up to unveil" paints with the page; three.js leaves the guest page's first download

Guest walk, live `/cale-ice` (iPhone 13 emulation, 15 Dec): the instruction came 4.7–6.7 s after the tap on a fast
connection and 8–11 s on 4G with a 4× slower CPU. Until then the guest saw only the cover's ground: the hold hides the
cover's words by ruling (2026-10-16), and the pill lived only in `RevealOverlay`, which draws nothing until the page's
whole script has run.

- **The pill is in the server HTML now** (`app/[slug]/_components/reveal/veil-hint-early.tsx`, written by `RevealMount`
  right after the hold's script, veil only). It is the overlay's own pill: same words, face, place and wax seal. It is
  hidden by its own class and shown only by the hold's rule (`lib/hub-veil.ts`, `VEIL_HINT_EARLY_ATTR`). So with no
  script, under reduced motion, or once the failsafe lets go, nothing shows. It steps aside when the overlay's pill is
  up (`data-veil-hint` / `data-reveal-up`). A parse-time check hides it where the overlay will stand down: a `#section`
  landing, or an opening already seen this visit on the Event Hub. While it shows, a stray tap lands on it, not on the
  cover's hidden controls.
- **Measured** against live `/cale-ice` with the same markup injected into the document (median, this sandbox, which is
  slower than the walk's machine): fast network 7.6 s → 3.5 s to a visible instruction; 4G + 4× CPU 20–27 s → 7.8–8.7 s.
  The cover's photo still sharpens in when its film has a frame, as before.
- **three.js (382 KB, one chunk) is no longer in the guest page's first download.** It came in through two plain-data
  reads:
  - the skin tones: `lib/seat-plan-look.ts` → `lib/gown/body/carmina.ts`. They now live in `lib/gown/body/skin-tones.ts`,
    re-exported by carmina.
  - the booth chassis sizes: guest seat map → `kit/booth-templates.ts` → `kit/booth-chassis.tsx`. That file also built
    its 3D geometry on load. The sizes now live in `kit/booth-chassis-specs.ts`, re-exported by booth-chassis.
  
  Every maker import is unchanged. This also retires the `booth-templates.ts ← CHASSIS_SPECS` exemption in
  `lib/a-server-file-never-takes-a-value-from-a-client-module.test.ts`.
- **Guards:**
  - `app/[slug]/_components/reveal/veil-hint-early.test.ts`
  - `lib/the-guest-page-ships-no-three.test.ts`: a static-import walk from `app/[slug]/page.tsx` and its layout, with a
    self-test and a population floor. It was red on main with both chains.
  - `the-veil-opens-on-a-tap.test.ts` pins the hold's rule with the new part in it.
- **Not changed:** the stranger's "Open your invitation". It already opens the three ruled choices: Scan QR · Upload QR ·
  Lost QR? Login (DECISION_LOG 2026-11-03 "THE GUEST DOOR IS ONE BUTTON"). The walk had followed the third link.

SPEC IMPACT: None. The look is unchanged; the veil's instruction only arrives sooner.
