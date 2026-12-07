## 2026-12-07 · fix(for-suppliers): an owner is sent to their shop, not pitched a new one

Owner, verbatim (8 Dec 2026, on the live page): *"it is asking to open a new shop but this account on the browser already has a shop"*.

- `/for-suppliers` now reads whether the signed-in viewer owns a named shop — the same rule `/open-shop` redirects on, now ONE predicate (`hasNamedShop`, `lib/viewer-has-shop.ts`, read off `vendor_profiles_self`), shared by both pages. The read rides the page's existing `Promise.all`; the viewer is the shell's cached `getCurrentUser`.
- For an owner: every button (hero, Free plan card, close, the following pill) reads **"Go to your shop"** and goes straight to the Shop console; the close reads **"Your shop is open."**; "No card needed." and the close's set-up line are not drawn; the Today row reads "Bring your clients."
- Signed out, no shop, a never-named shop, or a refused or failed read: the page exactly as before ("Open your shop" → `/open-shop`, which already sends an owner on). Never "Go to your shop" on a guess.
- An account that owns more than one shop counts as an owner when any of them is named. `lib/the-active-shop-is-resolved-once.test.ts` lists the read as a named enumeration: it picks the page's words, never which shop.
- `/dev/for-suppliers-lab?viewer=owner` shows the owner's page.
- The words and door live in one pure `frontDoor` (`supplier-front-data.ts`). 🔒 `app/(shell)/for-suppliers/an-owner-is-sent-to-their-shop.test.ts`.

SPEC IMPACT: None. A fix to an already-drawn page; signed-out and shop-less visitors see the approved drawing unchanged.
