## 2026-12-15 · fix(toast): a flag the page reads stays the page's; a code is not shown as words (QA walk, shared parts)

QA walk of the shared building blocks (sheet, risen screen, confirm, side panel, toasts, the three states, the Gown Maker, the 3D seat plan, the chat cards) bundled with esbuild and driven in Chromium at 390×844 touch and 1280×800 mouse. One bug fixed:

- **Store › Install → the Shop.** The Store lands on the Shop with `?added=tool:<key>` and the Shop marks that row "New" from the address. The app-wide flag-to-toast bridge read the flag as its own: it drew a second toast, "Added tool:scanner" (the key, not words), and then took the flag off the address, so the New mark went out as it drew. A value shaped `kind:key` is now the page's marker: no toast, and it stays in the address.
- **A code is not words.** `?saved=guest_qr_reissued`, `?saved=event_deleted` and a service slug drew "Saved — guest_qr_reissued". A snake_case code now says the plain word ("Saved."). A booking code (`?created=ABC123`) and a name (`?added=Maria Santos`) are shown as before.

Guard: `app/_components/toast/param-toast.test.ts` (two new tests; both fail on main).
