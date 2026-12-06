# Facebook ad videos: 10 approaches for suppliers, 10 for hosts (PLAN, 6 Dec 2026)

> Owner, verbatim: *"The video session could start making videos about suppliers or host/users. And give multiple approaches since on ads we can have up to 10 videos for each as a/b?"*
> **Owner approved 6 Dec 2026** ("Yes" to the full recommendation, via the controller): waves of 6 in one group per audience, `MAX_GROUP_ADS` stays 6; the 10 host lines as written; S5 and H9 kept with their tags; H4 only if the Event Hub live stage renders from sample data on main, else H11 (Wave 2); `utm_content` later, separately.
> Status: **Wave 1 delivered 6 Dec** (S1, S2, S3, S4, S6, S9 · H1, H2, H3, H6, H9, H10; 25 files; S2 and H10 brought forward by the controller) on specs branch `ads/video-2026-12` › `0053_facebook_ads/video_2026-12/`. **S7 and H7 not made:** neither price table has a ₱0 row. H10 re-cut 6 Dec without the commission line (owner ruling: no commission or "0%" line in any ad). Wave 2 waits for the controller's word. Builder: the video session (the one that made the App Store previews).

## 0 · Verdict first

- **20 approaches below, each a different angle, not a re-cut.** Two angles the brief suggested are **dropped**:
  - A **speed angle** ("plan in 5 minutes") breaks brand rule 6, *no speed claims*.
  - A **real testimonial** breaks brand rule 7. A *fake* testimonial with an invented name is worse: it misleads, Meta can reject it, and Philippine consumer law treats it as deceptive.
  - In their place I use a **labelled persona**: an invented sample shop or sample couple, with "Sample shop" or "Sample event" on screen, living one day in the app. It tells a story without pretending to be a review.
- **Do not run 10 at once on today's budget.** The ad group exists to pool learning (`group.ts` header: about 50 results per ad set per 7 days). Ten ads on a small daily amount means Meta shows one or two and the other eight never get a fair read.
  - **Recommendation: no code change.** Run **one group per audience** with the first **6** (today's `MAX_GROUP_ADS = 6`). After 7 days, swap the 3 weakest for the next 3, and repeat. Every one of the 10 gets tested, and learning stays in one ad set.
  - **Do not use two groups per audience.** That is two ad sets, which splits the budget and restarts learning: the exact thing the group was built to stop.
  - **If the owner wants all 10 live at once:** raise `MAX_GROUP_ADS` to 10. It is one constant, and 10 videos × 2 ratios = 20 Meta ads, exactly `MAX_META_ADS_PER_GROUP`, so nothing else changes. Not done here; it is the owner's call.
- **Which ad won is read in Ads Manager, per ad, not in our own counts.** `tagLink` puts only the group code in `utm_campaign`, so our visit counts see the group, not the single video. Adding `utm_content=<ad key>` would let us see it too. That is a small, separate change, listed under § 5 and not built.

## 1 · Rules every video obeys (checked frame by frame, like the App Store set)

| Rule | Source |
|---|---|
| **Two cuts of every video:** 4:5 at 1080 × 1350 (feed) and 9:16 at 1080 × 1920 (Stories and Reels). `videoRatioOf` accepts a 2% slack only. | `group.ts`, `facebook-ads-group.tsx` |
| **9:16 safe area:** no words or key screen in the top 14%, the bottom 35% or 6% at each side (Reels and Stories draw over them). | Meta placement guide |
| **Sound off first.** Every line is burned-in text; music is a bed only. Lines of 12 words or fewer, Taglish welcome. | `docs/brand.md` Tone |
| **The first 2 s is the hook:** the hook line and a moving real screen are both there by 0.5 s. No logo intro. | this plan |
| **End card, last 1.5 s:** SETNAYAN mark, the one action in words, and `setnayan.com`. One action per video. | this plan |
| **Real screens only.** Film from `main` on the local dev lab pages (`apps/web/app/dev/*-lab`), sample data, with the same Playwright frame-by-frame kit as the App Store previews. Never from a PR branch, never from setnayan.com data, no test accounts. | ORDER.md hard rules |
| **No typed price. Peso amounts blurred.** The two price angles (S7, H7) read `vendor_billing_catalog` / `platform_retail_catalog_v2` **read-only at render time**. If the row is missing or not ₱0, that video is not made. | CLAUDE.md §1, brand rule 1 |
| **"Free"** appears only as the plan's own name ("Free plan") or in an owner-approved caption (posts 1, 21), and only after the catalog read in the row above. Never "free forever" or "always free". | brand rule 3 |
| **Words:** supplier (not vendor), Event Hub (not website), E-Gifts, reservation fee. Never "safe", "trusted", "guaranteed", "first", "only", "#1", "instant". No named competitor or rival app (no Messenger, Canva, Excel or Drive logos: generic icons instead). No "entourage" word or names. Papic credits are per event. **No commission or "0%" line in any ad** (owner, 6 Dec: other sites don't charge hosts either, so it is no edge, and our hosts do pay for event plans). | `docs/brand.md`, ORDER.md |
| **No COMING feature** (MARKETING_RESEARCH_BRIEF § 3): no own address, no new Hub themes, no auto-renewing subscriptions, no yearly seals, no sponsored cards. No retired feature (Patiktok, Pakanta, Pailaw, Pabati). | corpus |
| **Seat plan is 3D from the first frame.** Never open the Papic Challenges board (its fixtures name real venues). | ORDER.md, controller 5 Dec |
| **Old art:** `public/marketing/2026-11-04/*` stills are allowed for B-roll, **except** `problem-09-entourage` and `addon-patiktok`. No new AI people without the owner's OK. | brand, retired list |
| **Lengths:** 8–15 s for most; the two persona stories are 20 s. Meta's guide asks for 15 s or less in Stories and Reels, so S5 and H9 also get a 15 s 9:16 trim. | Meta placement guide |

**Where the links go** (each one already reports a sign-up moment to Meta once PR #8793 merges):

- **Suppliers:** `/open-shop` (shop opened → `SubmitApplication`) or `/for-suppliers`.
- **Hosts:** `/start`, the public start door (event started → `Lead`; account made at save → `CompleteRegistration`). Never `/signup` first.

**Consistency with PR #8808:** every supplier ad's on-screen line and primary text is one of the **21 owner-approved captions**, quoted exactly; the post number is shown in each row. Host ads have no approved caption set, so their lines are new and need the owner's OK with this plan.

## 2 · SUPPLIERS: 10 approaches (group audience preset "Suppliers")

| # | Angle (type) | Hook, first 2 s (on screen) | The one action → link | Screens / footage (lab, sample data) | Length |
|---|---|---|---|---|---|
| S1 | **Demo: how easy it is to start** | "Open your shop in three answers." The three answers fill in live. *(post 7)* | **Open your shop** → `/open-shop` | `open-shop-lab` (shop name · page address · main service), then the finished shop page in `shop-page-lab`. End line: "No card needed." | 12 s |
| S2 | **Pain point: "PM for rates"** | A chat bubble "PM for rates?" is struck out; the service card shows its price for 120 guests (peso amount blurred). *(post 3)* | **See how cards work** → `/for-suppliers` | `service-card-row-lab` / `shop-card-lab` with the guest count changing 80 → 120 → 200 and the card updating itself | 10 s |
| S3 | **Relatable moment: 2 a.m. inquiry** | Phone clock 2:07 AM; "Free pa po ba kayo sa March 6?" *(post 6)* | **Open your shop** → `/open-shop` | `check-a-date-lab` / `date-sheet-lab`: the shop calendar answers while the owner sleeps | 8 s |
| S4 | **Before / after: scattered vs one chat** | Split screen, left: a pile of generic chat bubbles, screenshots and a notebook (no app logos). Right: one Setnayan chat. "The March quote, right where you left it." *(post 15)* | **See the chat** → `/for-suppliers` | `chat-cards-lab`, `offer-card-lab`, `supplier-chat-lab`: quote card → payment plan → date held | 15 s |
| S5 | **Persona story (labelled "Sample shop")** | "Migs shoots weddings in Cebu." Sample shop name on screen, "Sample shop" tag in the corner. | **Open your shop** → `/open-shop` | One day: inquiry (`supplier-chat-lab`) → quote (`offer-card-lab`) → booked (`clients-lab`) → his Papic photo game at the event (`papic-camera-lab`, challenge pill only, board never opened) → review (`review-lab`) | 20 s |
| S6 | **Proof: earned, not bought** | "Badges you earn. Never bought." Badges land on the shop one by one. *(post 9; posts 10, 14 as texts)* | **Get verified** → `/for-suppliers` | `award-lab`, `review-lab`, `verify-desk-lab` (three papers, "A person checks them."), `shop-page-lab` with seals | 10 s |
| ~~S7~~ | ~~**Money: own clients**~~ **Dropped** (6 Dec): no ₱0 row in the price tables, and the owner ruled out any commission line in ads. | — | — | — | — |
| S8 | **Fear removed: your clients stay yours** | "The clients you bring stay yours." *(post 8)* | **Bring your clients** → `/for-suppliers` | `clients-lab` (client list, chats and payments under the shop's own name), `files-lab`; end on "Leave anytime from your Profile." *(post 21)* | 10 s |
| S9 | **Qualified leads only: date and distance** | "A couple picks Sat 19 Dec. You're booked that day…" The card steps aside. *(post 2, post 4 as text)* | **See how Find works** → `/for-suppliers` | `suppliers-lab` / `search-lab` / `find-lock-lab`: a booked card leaves the results; another shows "how far from the venue" | 12 s |
| S10 | **Tools for your trade: the guest moment** | "Your booth, inside the couple's 3D plan." *(post 19)* | **See the tools** → `/for-suppliers` | `seat-plan-3d-lab` (3D from frame 1, the booth placed), `booth-lab`, `papic-camera-lab` (camera + pill only), `supplier-print-lab` QR on a calling card *(post 18)*. No price for special tools. | 15 s |

**Reserve (if one fails the frame check):** S11 "Your Facebook page stays your storefront." *(post 16)* · S12 "Open today, even without permits." *(post 13)* · S13 "A gift you hand your couple." *(post 11; the gift in the supplier's name is live)*.

**Wave 1 (6):** S1, S3, S4, S6, ~~S7~~, S9: the clearest mix of demo, relatable, before/after, proof, money and leads. **Wave 2:** S2, S5, S8, S10.

## 3 · HOSTS: 10 approaches (group audience preset "Hosts")

| # | Angle (type) | Hook, first 2 s (on screen) | The one action → link | Screens / footage (lab, sample data) | Length |
|---|---|---|---|---|---|
| H1 | **Pain point: five apps** | Five generic icons (chat, spreadsheet, folder, design, notebook; no brand logos) collapse into one Event Hub link. "Your whole event. One link." | **Start your event** → `/start` | `problem-11-five-apps.webp` (existing art) → `home-lab` Today → Event Hub | 12 s |
| H2 | **The guest moment: everyone's a camera** | A room of raised phones, one shutter after another. "Every guest's phone is the camera." | **Start your event** → `/start` | `papic-camera-lab` (new camera: aperture shutter, Snippet; board never opened) → `memories-lab` album filling up | 12 s |
| H3 | **Relatable question: "Saan ako uupo?"** | A guest at the door: "Saan ako uupo?" The phone answers. | **Plan your seats** → `/start` | `seat-plan-3d-lab` Guide me, Carla walks to Table 4, **3D from frame 1**; `checkin-desk-lab` QR at the door | 10 s |
| H4 | **Family abroad** | "Si Lola, nasa Dubai. Nanonood siya." | **Start your event** → `/start` | ⚠ **Footage gap:** there is no Live Watch lab today. Film the Event Hub's live stage only if it renders from sample data on main (`/sample`); otherwise **drop H4** and run reserve H11. No "one camera free" line unless the catalog read confirms it. | 12 s |
| H5 | **Built for Filipino customs: the debut** | "18 roses. 18 candles. 18 treasures. All in one program." | **Plan your debut** → `/start` | `schedule-lab` with the debut sample program; `guests-lab` with sample sponsors (no "entourage" word); `hero-debut.webp` B-roll | 12 s |
| H6 | **Before / after: RSVP chasing** | "Sino pa'ng hindi nag-RSVP?" Scrolling a messy chat thread → one guest list with counts. | **Send your invites** → `/start` | `guests-lab` (RSVP counts, sample names), `personal-invite-lab` (guest link, no app or account) | 10 s |
| H7 | **Price: planning costs nothing** | "Planning your event: ₱0." The ₱0 is **read from `platform_retail_catalog_v2` (Free row) at render**, never typed. | **Start planning** → `/start` | `home-lab` Today, `guests-lab`, `budget-lab` (amounts blurred), `schedule-lab`. If the catalog read fails or is not ₱0, H7 is not made. | 10 s |
| H8 | **The keepsake: Memories for life** | "Her debut. Her wedding. Her son's christening. One page." | **Start your event** → `/start` | `memories-lab` / `chapters-lab` (sample family, three events); end line "Every photo kept for life." (allowed; no claim that originals last forever) | 15 s |
| H9 | **Persona story (labelled "Sample event")** | "Ana & Miguel, 120 guests, one link." "Sample event" tag in the corner. | **Start your event** → `/start` | The sample couple from the App Store set, Plan → Live → Keep: `home-lab` → `guests-lab` → `seat-plan-3d-lab` → `papic-camera-lab` → `memories-lab`. New order and new lines, not the store preview re-cut. | 20 s |
| H10 | **Suppliers that fit you** | "Open on your date. Near your venue. Priced for your guest count." Cards filter live. | **Find your suppliers** → `/start` | `suppliers-lab`, `search-lab`, `book-both-lab` / compare; end line **"Open on your date. Near your venue. Priced for your guest count."** (owner, 6 Dec: no commission line) | 12 s |

**Reserve:** H11 "Para kanino ang upuang ito?" (seat cards, `problem-12-para-kanino.webp` + `seat-people-lab`) · H12 E-Gifts: a guest gives by QR from the Event Hub (the Hub's gifts stage, sample data; footage to confirm) · H13 FaceBlock ("Ayaw mong makita sa album? Hindi ka makikita.", `photo-privacy-lab`).

**Wave 1 (6):** H1, H2, H3, H6, H7, H9: pain, the guest moment, a relatable question, before/after, price and one story. **Wave 2:** H5, H8, H10, plus H4 or H11.

## 4 · What gets made, and how it is checked

- **Wave 1 = 12 videos × 2 ratios = 24 files.** Wave 2 = 16 more. Built only after the owner OKs this plan, the host lines (§ 3) and the wave split.
- **Ad text for each:** one primary text and one headline from the same approved caption (suppliers), or the hook line (hosts). Up to 5 of each can be added later in the group form; Meta mixes them.
- **Per file, before hand-over:** `ffprobe` size and ratio (must pass `videoRatioOf`), Vision OCR of every 6th frame against the banned-word list, a contact sheet, and a CHECK.md row per hard rule. This is the same check as the App Store set.
- **Delivered to:** specs corpus branch `ads/video-2026-12` (folder `0053_facebook_ads/video_2026-12/`) and `~/Downloads`. **Nothing is uploaded to Meta by the builder.** The owner (or the admin Studio "Ad group" form) uploads.
- **Machine:** one dev server on its own port (not :3464, which is the owner's film server and is never touched); prune the worktree and `.next` after.

## 5 · Decisions for the owner

1. **Waves of 6 in one group per audience (recommended), or raise `MAX_GROUP_ADS` to 10?** Not two groups either way.
2. **OK the 10 host lines in § 3** (suppliers reuse the approved 21).
3. **Persona stories S5 and H9 with a "Sample shop" / "Sample event" tag:** yes or no? (The alternative is no story ads at all.)
4. **H4 Family abroad:** film it only if the Event Hub's live stage renders from sample data, or drop it now?
5. **Optional, separate change:** add `utm_content=<ad key>` in `buildGroupUnits` so our own counts see which video won, not only Ads Manager.
