## 2026-12-01 · feat(ui): one filled main button on four screens (walkthrough 5 § 2a–2d)

The owner approved the walkthrough 5 drawing on 1 Dec ("Build all"). Drawing: specs `prototypes/walkthrough5_two_drawings_2026-12-01.html` § 2 (commit 74da6b8e). House standard K1: each screen has one filled main button, and every other button is quiet. Only section 2 is built here; section 1 (the guest Event Hub) is another builder's.

- **2a · Supplier Shop (`/vendor-dashboard/shop`):**
  - "New service card" is the one main button. It sits on the services head and replaces the round blue ＋. With bundles on, it still offers New bundle · New service.
  - View shop is now a quiet full-width row beside the logo, with its whole name. The pinned row's View shop is quiet too.
  - Toolkit · Share · Promote sit in one quiet row of three under it.
  - The services come straight after the hero, then Analytics, Badges and the Makers. On a computer the side column stays on the left: `supplier-frame.css` pins each to its column.
  - The supplier bar's "+ Create service card" steps aside while the Shop tab is on screen (`data-create-service-card`). It is the same door.
- **2b · Public supplier page (`/[supplier]`):**
  - Inquire stays the only filled button.
  - Get directions (`GetDirections`, template look) is now the same secondary as Check a date · Share.
  - ↑ Top leaves the tab strip, where it covered "Reviews". It floats just above the floating Inquire on a phone, and at the bottom-right corner from 768. It shows only once you scroll away from the top.
- **2c · Memories (`/dashboard/[id]/memories`):**
  - There is one way to add: the Papic block's "Add photos".
  - The grid's "Add photo · N credits each" tile is gone, along with its helper `lib/memories-add-cell.ts`.
  - The thumb row's floating ＋ shows only where the page draws no Papic block (the store app without Apple's shop), so a host always has a way to add.
  - "Add more" is now "Get more credits". It does the same thing: Apple's sheet in the app, and on the web Event services with the photo sizes open.
  - The Memories tour's "Add photos" stop now points at the block's button.
- **2d · Suppliers (`/dashboard/[id]/vendors`):**
  - The "Suppliers" title is drawn at every width (`PageMasthead shown`).
  - Find · Build · Book is now the ink view switch: one light wash, and the chosen view in dark ink, not the accent. Each badge sits after its word.
  - "＋ Add a category" is the one main button.
  - The inspiration board follows it.
  - The Setnayan AI upsell moves under the couple's own list, with "Unlock ›" as a text link.
- **Guards:**
  - New: `lib/one-filled-main-button-per-screen.test.ts`, one test per screen.
  - Re-aimed on purpose: `the-cover-is-the-store-drawing`, `the-shop-is-layout-a-on-a-computer`, `the-shop-tab-is-v113`, `the-keepsakes-are-a-row`, `add-category-row`, `every-press-reaches-44`, `suppliers-opens-fast`, `your-team-phone-first`.
- **Labs:** the Memories lab (`/dev/bar-lab/dashboard/ev-lab/memories`) says "Get more credits" like the page.
- No server action, no migration, no email, no price typed.

SPEC IMPACT: None. It builds the APPROVED drawing (DECISION_LOG 2026-12-01, walkthrough 5).
