## 2026-12-20 · fix(sign-in): the card says why it opened from the supplier view; /login and /open-shop get their one h1

Found by the 20 Dec public-site walk. A signed-out visitor who pressed a supplier-browsing link landed on a bare "Sign in" card with no reason given: the footer's "Suppliers", the 404's "Browse suppliers", /marketplace's "Browse the marketplace" (twice), /suppliers' "Browse every verified supplier", and "Try it" on /features/compare. All of them open `/?browse=1`, which sends a stranger to sign in first (owner 16 Nov). That rule is unchanged.

- **The line:** a card opened from the supplier view now reads "Sign in to browse suppliers." It is the card's one title (the slot the guest's "Sign in to open it." uses), so no second line is added, nothing moves, and it wraps on a phone. Decision by Ship on the owner's 20 Dec word, "you do not ask decisions from me".
- **How it knows:** from `next`, the address the redirect already carries (`signedOutRedirect` → `/login?next=/?browse=1`). `nextOpensSupplierView` in `lib/discover-suppliers.ts` reads it with the same `opensSupplierView` the page uses. No new query parameter. A business door and a guest's event keep their own titles; a search (`?q=`) keeps the plain "Sign in".
- **/login h1:** the card's title is an `<h1>` on the page (`pageHeading`) and stays an `<h2>` in the pop-up over a page. Same class, same look.
- **/open-shop h1:** the layer's head title is an `<h1>` (`pageTitle` on `RiseScreen` / `ShopDoorPanel`, through one shared `RiseTitle`), same look as the bold title. Every other door keeps the bold title. The claim door and the "We sent a link" card already draw an `<h1>` in the body, so they tell the head (`ownHeading`) and the page still has one.
- **Guard:** `app/login/the-sign-in-card-says-why.test.ts`. Two sabotages seen red: the reason not read from `next`, and the page heading forced back to `<h2>`. Two older guards updated for the new title chain and the claim door's head call.
- **Server actions:** no new export. No migration. No email.

SPEC IMPACT: None. Words only, inside the 16 Nov sign-in rule and the 24 Nov one-title card.
