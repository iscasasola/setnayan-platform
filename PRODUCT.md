# PRODUCT.md: what Setnayan is, in one page

> A summary that points into the truth; it is not a second copy. **Product decisions live in the specs corpus**
> (`iscasasola/Setnayan-specs`): `North_Star_Home_of_Every_Filipino_Celebration_2026-11-19.md`, `FEATURE_REGISTER.md`,
> `DECISION_LOG.md`. If this file and the corpus disagree, the corpus wins and this file is fixed in the same PR.
> Words follow [`docs/brand.md`](docs/brand.md). Prices, counts and limits are never written here: they are read
> from the catalogs.

## The one line

**Setnayan is the home of every Filipino celebration: plan it · live it · keep it.**
One place where the host, the guests and the suppliers share one event, from the first idea to the memories.

## The three pillars

| Pillar | What it is | Why it matters |
|---|---|---|
| **Plan it** | The host plans the event: guests and RSVP, seats, budget, schedule, suppliers, the Event Hub. | Planning is free. It is the way in. |
| **Live it** | The day itself: the guest's Event Hub link and QR pass, check-in, Papic cameras, the live wall, Live Watch. | The guest moment is the growth engine. |
| **Keep it** | Memories: every photo and story of the day, kept for the family, milestone after milestone. | The lifetime record is the moat. |

We charge for the day, not for planning.

## The people

| Person | Signs in? | Where they work |
|---|---|---|
| **Host** (and co-hosts and helpers) | Not to start. The account is asked for at save. | `/dashboard`, one event at `/dashboard/<event>` |
| **Guest** | Never. One Event Hub link plus a QR pass. | The Event Hub at `/<event>` |
| **Supplier** (Shop Manager · Branch Manager · Account Manager) | Yes | The supplier console at `/vendor-dashboard`; the public shop at `/<shop>` |
| **Coordinator** | Yes | The coordinator's seat on a booked event |
| **Photographer** | Yes | See the corpus `FEATURE_REGISTER.md` |
| **Admin** | Yes | `/admin` |

Every address the site answers is in [`SITE.md`](SITE.md) (generated).

## Plans and money

- **Suppliers:** Free · Plus · Pro · Ultra. Verified is part of Free. The code names and limits are in
  `apps/web/lib/vendor-tier-caps.ts`; prices in `vendor_billing_catalog`.
- **Hosts:** Free · Event Plus · Event Pro · Event Ultra (`apps/web/lib/event-plans.ts`); prices in
  `platform_retail_catalog_v2`.
- **Money is ₱ PHP, read, never typed.** Format it only through `apps/web/lib/php.ts`. A failed read shows
  "Couldn't read", never ₱0.
- Hosts pay their suppliers directly. Only a host books or pays. Apply first, then pay.

## What we never ship

No SMS (email only). No manual video editor. No public API in V1. No "coming" feature advertised before it is live
(the corpus `MARKETING_RESEARCH_BRIEF_2026-11-24.md` § 3 lists them).

## Where to go next

| You want | Read |
|---|---|
| How to build here | [`CLAUDE.md`](CLAUDE.md), then [`AGENTS.md`](AGENTS.md) |
| How it looks | [`DESIGN.md`](DESIGN.md) + [`design/design-tokens.json`](design/design-tokens.json) |
| Where the code lives | [`docs/MAP.md`](docs/MAP.md) |
| Why it is built this way | [`docs/adr/`](docs/adr/) |
| Who owns which files | [`CODEOWNERS`](CODEOWNERS) |
