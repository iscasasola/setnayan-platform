# Supplier invite funnel: the 375 px walk (13 Dec 2026)

Taken on a local `next dev` with a **dummy env**: Supabase pointed at an unused localhost port, so nothing reached
production. This sandbox has no Docker, so there was no local Supabase. Every screen was walked in the dev labs, which
mount the real components on sample data (`/dev/add-your-own-lab`, `/dev/open-shop-lab`).

The "3 Issues" pill is Next's dev overlay complaining about the dummy Supabase. It is not part of the page.

## What the walk found, and where it is fixed

| # | Step | Friction found | Fix | Shot |
|---|---|---|---|---|
| 1 | Couple › record card | The head said **"Not joined yet"** whatever happened: no "sent", no "opened". | The writer's own status line (`supplierInviteStatus`, the My list row's sentence). | `before-record-card.png` → `after-record-card-sent-*`, `after-record-card-opened-*` |
| 2 | Couple › record card | **Download** and **Share** wore the same icon, so the couple could not tell which one sends the invite. | Send wears the guest card's `Send` icon (`Send <name> their invite`). Pressing it again is the resend. | same |
| 3 | Couple › record card | Once the supplier joined, the card showed a red **"Could not create the invite link… not ready yet"**. | "<Name> joined from your link. Approve them…" + **Review and approve** (Access requests). | `after-record-card-joined-*` |
| 4 | Couple › Send | A link past its 90 days stayed `pending` until opened, so Send kept sending a link that opened on "expired". | `ensureAutoShareInvite` closes it and makes a fresh link. | (server; `lib/the-supplier-invite-funnel.test.ts` § 1) |
| 5 | Supplier › landing (`/open-shop?claim=`) | What they get for free was hidden behind an ⓘ. Nothing said in plain words that the couple invited them. | "<couple> invited you to join their event on Setnayan." + a shown **Free for you** list. No price or fee words. | `before-claim-door-p1.png` → `after-claim-door-p1-*` |
| 6 | Couple opens their own link (signed in) | They walked every supplier slide, only to be refused at the finish. Their visit also stamped "They opened your link". | "This is the link you made for <name>…" + **Back to your suppliers**. Their visit stamps nothing. | `after-own-link-*`, `after-own-link-joined-*` |
| 7 | Supplier taps a used link again | Dead end: "already claimed" and Message us only. | The supplier who joined goes to their console. Anyone else sees **Sign in** next to Message us. | `after-dead-end-used-*` |
| 8 | Expired or declined link | Dead end: "ask them for a new one". | Same words, plus **Open my free shop** (joins no event). | `after-dead-end-expired-*` |

## Follow-up: the record card's Cancel / Save bar (owner's iPhone, prod, 13 Dec)

The bar rendered mid-sheet over "Supplier name", and "Contact number" scrolled visibly below it. The bar was
`sticky bottom-0` inside the sheet's scrolling body, and that body carries the safe-area padding, so the bar stuck above
the padding and fields showed beneath it. The bar is now the house `Sheet`'s `foot`: a row outside the scroll area,
padded for the safe area. Save still submits the form through `form={formId}`, and its answer shows beside the button.

`tests/e2e/the-record-card-bar-is-pinned.spec.ts` checks this at 375 px, light and dark, at the half and max snaps,
with the body scrolled to the top, middle and end. In each position it checks three things: the bar's bottom is the
sheet's bottom, the scroll area ends above the bar, and over the bar's whole area a tap hits the bar, never a field. It
fails on the old code ("the bar is not at the sheet's bottom") and passes on the fix. Its shots are
`record-card-bar-{half,max}-{top,middle,end}-375-{light,dark}.png`.

## What was checked and is unchanged

- **The share text** (Messenger · Viber · WhatsApp · SMS · copy). It is the owner-approved text, word for word
  (`SUPPLIER_INVITE_LINES`, held by its own test). It already says who sends it, the event and date, and "It's free
  for you". Not changed. The press copies it where there is no share sheet; tested in the lab (`press.js` below).
- **Sign-up steps.** Accept, then Account (Google · Apple · Email), then Check your shop, the first card, Done. These
  are the owner's 19 Nov drawing. Not changed.
- **Security.** The finish still refuses a couple's account before any write (`readClaimAccountVerdict`). The couple's
  Approve still gates the event. The new host check can only close the door (`{ open: false }`), never open one.

## Pressed in the browser (lab)

- Copy link → the line reads "Link copied — paste it to them in Messenger or Viber".
- Send → "Message copied — paste it to Maria…". The clipboard holds the approved message. Download card is offered.
- Review and approve → `/dashboard/<event>/access-requests`.
- Used link: Sign in → `/login?next=/vendor-dashboard&as=vendor`; Message us → `/help?for=shop#contact`.
- Expired link: Open my free shop → `/open-shop`.

## Not verified

- **Against a real database.** No local Supabase here. The server paths are covered by stubbed-client tests
  (`lib/the-supplier-invite-funnel.test.ts`), not by a live claim.
- **Dark mode on these screens.** The lab routes did not switch to dark from `prefers-color-scheme`, so the `-375-dark`
  shots render light. These pieces use the existing tokens and door shell, with no new colours.
- **A real phone's share sheet.** Headless Chromium has none, so only the copy path was pressed.
