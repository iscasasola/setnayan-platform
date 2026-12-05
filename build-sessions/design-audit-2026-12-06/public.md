# Design + motion audit · PUBLIC website · 6 Dec 2026

> Read-only audit of everything a signed-out visitor sees on LIVE https://www.setnayan.com (served commit `c96a60d`, measured 5–6 Dec 2026). No app code was changed. Standards cited from Setnayan-specs `main`: `HOUSE_DESIGN_STANDARD_2026-11-20.md` (Parts A–K, cited as e.g. "H3", "K1"), `DARK_MODE_STANDARD_2026-11-20.md`, `MOTION_STANDARD_2026-11-18.md`, `BUILD_RULES.md`. Where a line is my own taste it says "opinion".

## Top 10 worst items

| # | P | Where | Problem | Simpler fix |
|---|---|---|---|---|
| 1 | P1 | Site-wide speed | Every marketing page is sent `cache-control: private, no-cache, no-store` and `x-vercel-cache: MISS` (/, /pricing, /features, /about checked twice). 76 of 77 pages load in over 0.7 s (median 1.28 s, median TTFB 440 ms). Only shops (/setnaprod) and help answers HIT the CDN. | Make public pages static/cached (G2 "Public pages are cached / static"); move the signed-in strip to a client island. |
| 2 | P1 | /suppliers + category/city pages | Supplier search shows no suppliers, no search, no filters, only "none has published yet" text, while verified shops are live. | Draw the real service cards with search-as-icon and one PickMenu; EmptyState with a counted exit. |
| 3 | P1 | /pricing | A first-visit 3-step tour covers the hero and prices on load (CLS 0.47, worst on the site); serif font; gold small text. | No auto tour on a selling page; Hanken; ink text; 48 px CTA. |
| 4 | P1 | /pricing/plan | 13-question quiz before a price. | Three questions, then the plan rows. |
| 5 | P1 | /about + /tl/about | 4 filled accent buttons and a 2,725-word wall. | One main button; cut to Part H blocks. |
| 6 | P1 | Features ⓘ popup + Home close | Two filled accent buttons in one scope (K1 is explicit). | Second button neutral. |
| 7 | P1 | /v/[slug] shop page | Floating "Inquire" covers text and the service card's Chat button; 7+ actions before services. | One main verb in the thumb row with clearance; rest in ⋯. |
| 8 | P1 | /tour/vendors, /tour/gallery, /pa3d, /pa3d/try | The demos show nothing: "ranked 0 suppliers", "warming up", a blurred blob. | Ship sample data and a poster still. |
| 9 | P1 | /sample | 404 live while Ugat marks it connected. | Turn on or remove the doors. |
| 10 | P2 | Motion, site-wide | The global press is 130 ms cubic-bezier(.2,.7,.2,1) (a retired value) on every button and link; PickMenus open at Tailwind 300 ms (.4,0,.2,1); menu drawer 200 ms (.16,1,.3,1); /our-story and /alaala run 3 infinite loops on phones. | Press = Tap 100 + Release 280 Spring; Pop = Quick 200; drawer = Move 320 Spring; one desktop-only drift. |

**Pages still in old (pre-standard) design: 30 of 77 audited URLs.** `/about`, `/tl/about`, `/our-story`, `/tl/features`, `/pricing`, `/pricing/plan`, `/help/what-is-setnayan`, `/suppliers`, `/suppliers/wedding/catering`, `/suppliers/wedding/catering/makati`, `/download`, `/creators`, `/alaala`, `/setnayan-ai`, `/panood`, `/palogo`, `/pawebsite`, `/mood-board`, `/marketplace`, `/guest-list`, `/seat-plan`, `/budget`, `/schedule`, `/samahan`, `/waitlist`, `/tour`, `/tour/budget`, `/tour/gallery`, `/tour/seating`, `/tour/vendors`.

Counts: pages P1 13 · P2 37 · P3 27. Pop-ups P1 2 · P2 11 · P3 22.

## Site-wide findings (apply to every public page)

| P | Element | Problem (standard quoted) | Simpler fix |
|---|---|---|---|
| P1 | Caching | `private, no-cache, no-store` on marketing pages. G2: "Public pages are cached / static (CDN)"; Law 8 "every load under 0.7 s". | Static + revalidate; signed-in bits client-side. |
| P2 | Search box | A full text box sits under the top bar on every page. BUILD_RULES: "Search is a round icon until tapped." The magnifier is a grey block beside the box rather than inside it. | Round search icon in the top bar; opens the box with the keyboard up. |
| P2 | Two "Sign in" buttons (desktop) | Rail shows a GOLD filled "Sign in" and the top bar a "Sign in" pill on the same screen. Law 3 "one of each"; B3 gold "marks only". | Keep the top-bar pill; rail gets a text link. |
| P2 | Hero CTA + sticky CTA | On selling pages the hero's terracotta button and the sticky bar's terracotta button are both on screen 1 (accent-filled count 2 on 18 pages). K1 "at most ONE main button" per scope. | Sticky bar appears only after the hero button scrolls away (H3 "Sticky CTA … fades with scroll"). |
| P2 | Press motion | `button, a[href], summary { transition: scale 0.13s cubic-bezier(0.2,0.7,0.2,1), filter 0.13s ease }` in `apps/web/app/globals.css`. MOTION #1 retires "scale .96 130ms"; E1 allows only Settle `(.2,.8,.2,1)` and Spring. | Tap 100 Settle in, Release 280 Spring out. |
| P2 | Tailwind default motion | `duration-150/300` with `cubic-bezier(.4,0,.2,1)` on shop buttons, PickMenu lists, chips (17+ pages). Not one of the 2 easings. | Use the motion tokens. |
| P2 | Pop-up backdrop | Menu drawer: no scroll lock. PickMenu lists: no dim/blur/lock at all. Several sheets dim without blur. K3.1–K3.2 "ONE shared backdrop: dim plus a blur … page behind is inert … does not scroll." | One shared backdrop used by Sheet, PickMenu and the drawer. |
| P2 | Display font | Serif / italic serif titles on /pricing, /pricing/plan, sign-in, shop names, 404, /our-story, /start tiles. H2/B5: "the build uses Hanken". | Hanken; the serif stays on the guest Event Hub only (`.sn-editorial`). |
| P3 | Dark mode | Public pages stay light in dark mode (allowed: K2.4 "light only today"), BUT /login, /signup, /open-shop (navy) and help-guide go dark. Mixed. | All public pages light (or all dark with the events glow, §12 #1). |
| PASS | Reduced motion | With `prefers-reduced-motion: reduce`, 0 animations kept running on all 77 pages. | — |
| PASS | Layout | No horizontal scroll at 375 on any page; CLS 0 everywhere except /pricing (0.47). | — |

## Pages (one row per page)

Metrics are from a cold load at 375 px through a cloud proxy, so absolute times run high; compare pages with each other. "Acc" = accent-filled buttons on the page; "<44" = presses smaller than 44 × 44 px (footer excluded). Shots: L = 375 light (scrolled and stitched) · D = 375 dark (first screens) · W = 1280 light.

| Route | P | Problem | Simpler fix | Motion | Old? | Load ms / LCP | Words | Acc | <44 | Shots |
|---|---|---|---|---|---|---|---|---|---|---|
| `/` | P1 | Close stacks two filled accent buttons on one screen ("What are you planning? →" + sticky "Start your event — free"); search is a full box; chips 32 px high | One terracotta button per screen: close keeps the sticky CTA only, shelf head becomes a text link; search becomes the icon | FAIL: site-wide press 130 ms (.2,.7,.2,1) is retired; reveals/hero 700 ms Settle pass; reduced motion honoured | No | 1817 / 1492 | 518 | 2 | 8 | [L](public/home__light.jpg) · [D](public/home__dark.jpg) · [W](public/home__desk.jpg) |
| `/about` | P1 | 2,725-word wall; FOUR filled accent buttons (How it works · See transparent pricing · Start planning · Browse suppliers); bordered icon cards; long FAQ as prose | Cut to hero + 3 short rows + one Start button; FAQ to ⓘ rows or Help; other buttons neutral or links | FAIL (press 130 ms, Tailwind 150 ms (.4,0,.2,1) hovers) | Yes | 1017 / 776 | 2725 | 4 | 19 | [L](public/about__light.jpg) · [D](public/about__dark.jpg) · [W](public/about__desk.jpg) |
| `/tl/about` | P1 | Same as /about in Tagalog: 4 filled accent buttons, prose wall, bordered icon cards | Same fix as /about | FAIL (same as /about) | Yes | 1174 / 892 | 599 | 4 | 7 | [L](public/tl-about__light.jpg) · [D](public/tl-about__dark.jpg) · [W](public/tl-about__desk.jpg) |
| `/our-story` | P2 | Dark full-bleed bands on a light site, serif italic display face, gradient fades, three infinite loops on a phone | Rebuild on Part H blocks (inset photo hero, white page, Hanken); one desktop-only drift at most | FAIL: alaala-glow-pulse 5 s, alaala-gradient-breathe 9 s, alaala-shimmer-rotate 22 s all loop on a phone (E4: one drift per page, desktop only) | Yes | 1283 / 680 | 716 | 1 | 5 | [L](public/our-story__light.jpg) · [D](public/our-story__dark.jpg) · [W](public/our-story__desk.jpg) |
| `/features` | P2 | 4,064 words, ~40 rows each with ⓘ; full-bleed hero (H3 = inset); floating round search button sits over rows; ⓘ popup has two accent buttons | Chapters collapse to 3 (Plan · Live · Keep) with "See all" PickMenu; inset hero; drop floating search (top bar has search) | FAIL: reveals 0.6 s/0.7 s ease and (.22,1,.36,1); PickMenu 300 ms (.4,0,.2,1) | No | 1592 / 1564 | 4064 | 1 | 7 | [L](public/features__light.jpg) · [D](public/features__dark.jpg) · [W](public/features__desk.jpg) |
| `/features/budget` | P2 | Icon in a tinted tile beside the title (Part I r2); app preview is a tiny unreadable picture followed by a large blank gap | Drop the icon tile; show one large real screen (or none); close the gap | FAIL (press 130 ms only) | No | 893 / 752 | 469 | 2 | 4 | [L](public/features-slug__light.jpg) · [D](public/features-slug__dark.jpg) · [W](public/features-slug__desk.jpg) |
| `/features/papic` | P2 | Same template as /features/budget: icon tile, tiny preview, empty gap | Same as /features/[slug] | FAIL (press 130 ms only) | No | 1071 / 876 | 411 | 2 | 4 | [L](public/features-slug2__light.jpg) · [D](public/features-slug2__dark.jpg) · [W](public/features-slug2__desk.jpg) |
| `/tl/features` | P2 | Tagalog hub is a different layout from the English hub (plain list, 38 targets under 44 px) | Render the same hub component as /features with Tagalog strings (Law 5) | FAIL (press 130 ms) | Yes | 1408 / 928 | 1428 | 1 | 38 | [L](public/tl-features__light.jpg) · [D](public/tl-features__dark.jpg) · [W](public/tl-features__desk.jpg) |
| `/tl/features/budget` | P3 | Same as English feature page (icon tile, tiny preview) | Same as /features/[slug] | FAIL (press 130 ms) | No | 1032 / 860 | 513 | 2 | 4 | [L](public/tl-features-slug__light.jpg) · [D](public/tl-features-slug__dark.jpg) · [W](public/tl-features-slug__desk.jpg) |
| `/for-suppliers` | P3 | Closest to Part H. Hero CTA and sticky CTA are both accent on screen 1; calendar demo paints many green cells | Sticky CTA appears only after the hero CTA scrolls away; calendar uses one accent mark | FAIL (press 130 ms; step tabs 700 ms ok) | No | 1397 / 884 | 576 | 2 | 4 | [L](public/for-suppliers__light.jpg) · [D](public/for-suppliers__dark.jpg) · [W](public/for-suppliers__desk.jpg) |
| `/for-coordinators` | P3 | Follows Part H; button words carry a typed "→"; hero + sticky both accent | Hide sticky until hero CTA leaves; drop the arrow glyph from the label | FAIL (press 130 ms; 8 off-standard values) | No | 1082 / 1016 | 441 | 2 | 7 | [L](public/for-coordinators__light.jpg) · [D](public/for-coordinators__dark.jpg) · [W](public/for-coordinators__desk.jpg) |
| `/open-shop` | P2 | Footer shows two equal pale pills ("I have an account" / "Continue") so no main button; goes navy in dark mode while every other public page stays light; hand count "(282)" in a label | Continue = filled main, the other a text link; keep light-only like the rest (K2.4) | FAIL (6 off-standard values) | No | 1355 / 1028 | 70 | 0 | 3 | [L](public/open-shop__light.jpg) · [D](public/open-shop__dark.jpg) · [W](public/open-shop__desk.jpg) |
| `/pricing` | P1 | A 3-step first-visit tour covers hero and prices on load (CLS 0.47); serif display font; small "Included" words in gold; hero CTA is a small pill | No auto tour on a selling page (offer it from an ⓘ); Hanken; ink "Included"; 48 px full-width CTA (H3) | FAIL: sn-spot-tap 0.7 s infinite loop (tour pulse), ⓘ open 200 ms (.2,.7,.2,1) | Yes | 1158 / 920 | 534 | 2 | 25 | [L](public/pricing__light.jpg) · [D](public/pricing__dark.jpg) · [W](public/pricing__desk.jpg) |
| `/pricing/plan` | P1 | A 13-step quiz to see a price; big empty screens; serif title; plan prices and "Sign in to get…" links in small gold | 3 questions max, then the four plan rows; ink prices (B3) | FAIL (8 off-standard values; PickMenu 300 ms) | Yes | 1032 / 700 | 54 | 1 | 6 | [L](public/pricing-plan__light.jpg) · [D](public/pricing-plan__dark.jpg) · [W](public/pricing-plan__desk.jpg) |
| `/articles` | P2 | Tag/Sort are text dropdowns (sort must be SlidersHorizontal); signed-out reader gets an accent "Write a post"; "0" reply count and accent author name on every row; 67 targets under 44 px | Sort = SortFace icon, tag = one PickMenu; Write a post as a quiet link; hide zero counts; author in ink | FAIL: PickMenu list opens with 300 ms (.4,0,.2,1), no backdrop | No | 1383 / 816 | 906 | 1 | 67 | [L](public/articles__light.jpg) · [D](public/articles__dark.jpg) · [W](public/articles__desk.jpg) |
| `/articles/how-to-trim-your-wedding-guest-list` | P3 | Article sits in a bordered card on a grey page; no picture; fine to read | Drop the card frame (plain page, 720 px column) | FAIL (press 130 ms only) | No | 1404 / 1096 | 744 | 0 | 7 | [L](public/article__light.jpg) · [D](public/article__dark.jpg) · [W](public/article__desk.jpg) |
| `/articles/write` → `/login?next=/articles/write` | P3 | Signed-out visitor is bounced to a full sign-in page | Keep (needs an account); fine | n/a (login card) | No | 809 / 884 | 14 | 0 | 1 | [L](public/articles-write__light.jpg) · [D](public/articles-write__dark.jpg) · [W](public/articles-write__desk.jpg) |
| `/help` | P2 | Nearly empty: one topic, an ask box, Message us; desktop mostly blank; gold small link | Merge /help and /help/topics; show the top questions as rows on /help | FAIL (4 off-standard values) | No | 2233 / 1500 | 33 | 0 | 3 | [L](public/help__light.jpg) · [D](public/help__dark.jpg) · [W](public/help__desk.jpg) |
| `/help/what-is-setnayan` | P2 | Different chrome: "SETNAYAN · HELP" header with no menu/search/sign-in and its own footer | Use the public top bar and footer (one top bar) | FAIL (6 off-standard values) | Yes | 762 / 616 | 191 | 0 | 11 | [L](public/help-slug__light.jpg) · [D](public/help-slug__dark.jpg) · [W](public/help-slug__desk.jpg) |
| `/help/topics` | P2 | Index page with ONE topic: a dead step between Help and the answers | Remove the step: /help links straight to the topic | FAIL | No | 823 / 648 | 70 | 0 | 4 | [L](public/help-topics__light.jpg) · [D](public/help-topics__dark.jpg) · [W](public/help-topics__desk.jpg) |
| `/help/topics/about-setnayan` | P3 | ~30 accordions in one bordered card; Yes/No feedback works | Fine; consider search-as-icon over the list | FAIL (accordion 200 ms ok; press 130 ms) | No | 1419 / 776 | 285 | 0 | 4 | [L](public/help-topic__light.jpg) · [D](public/help-topic__dark.jpg) · [W](public/help-topic__desk.jpg) |
| `/help/guides/guests` → `/login?next=%2Fhelp%2Fguides%2Fguests` | P3 | Signed-out bounce to sign in | Fine | n/a | No | 1765 / 1644 | 14 | 0 | 1 | [L](public/help-guide__light.jpg) · [D](public/help-guide__dark.jpg) · [W](public/help-guide__desk.jpg) |
| `/suppliers` | P1 | Supplier search shows NO suppliers, no search, no filters: two paragraphs saying none has published, while verified shops exist (e.g. /setnaprod); desktop blank | Show the real verified service cards (card 14) with the search icon and one PickMenu for event/category/city | PASS (little motion) | Yes | 1233 / 1012 | 85 | 0 | 5 | [L](public/suppliers__light.jpg) · [D](public/suppliers__dark.jpg) · [W](public/suppliers__desk.jpg) |
| `/suppliers/wedding/catering` | P1 | Text-only empty state, no counted exit (F3), no EmptyState component, underlined links only | EmptyState + "Show all N verified suppliers" exit | PASS | Yes | 1411 / 1208 | 77 | 0 | 7 | [L](public/suppliers-cat__light.jpg) · [D](public/suppliers-cat__dark.jpg) · [W](public/suppliers-cat__desk.jpg) |
| `/suppliers/wedding/catering/makati` | P2 | Same empty text as the category page | Same as above | PASS | Yes | 1054 / 908 | 85 | 0 | 8 | [L](public/suppliers-city__light.jpg) · [D](public/suppliers-city__dark.jpg) · [W](public/suppliers-city__desk.jpg) |
| `/explore/compare` → `/login?next=%2F%3Fbrowse%3D1` | P2 | Public route (Ugat "public") bounces signed-out visitors to sign in | Show the empty compare with a sign-in door, or mark the route signed-in | n/a | No | 1724 / 1776 | 14 | 0 | 1 | [L](public/compare__light.jpg) · [D](public/compare__dark.jpg) · [W](public/compare__desk.jpg) |
| `/v/setnaprod` → `/setnaprod` | P1 | Floating "Inquire" pill covers body text and a service card's Chat button; 7+ actions before the services (Inquire · Add to your event · Check a date · Share · Directions · map · All photos) | One main verb (Inquire) pinned in the thumb row with safe padding under it; others in a ⋯ menu | FAIL: Tailwind 150 ms (.4,0,.2,1) on shop buttons; hero 700 ms Settle passes | No | 971 / 432 | 603 | 1 | 3 | [L](public/shop__light.jpg) · [D](public/shop__dark.jpg) · [W](public/shop__desk.jpg) |
| `/v/testw2walkcakes` → `/testw2walkcakes` | P2 | Paused shop: one small grey line "This shop is paused" while the page still sells; TTFB 3.6 s | A clear paused state at the top; hide quote buttons | FAIL (10 off-standard values) | No | 4383 / 3988 | 215 | 0 | 0 | [L](public/shop2__light.jpg) · [D](public/shop2__dark.jpg) · [W](public/shop2__desk.jpg) |
| `/v/setnaprod/dates` → `/setnaprod?dates=1` | P2 | Every day painted green; tiny legend; 4.2 s load, 96 requests | Plain days, accent only on the picked day; one legend line | FAIL (16 off-standard values) | No | 4163 / 2648 | 2155 | 1 | 4 | [L](public/shop-dates__light.jpg) · [D](public/shop-dates__dark.jpg) · [W](public/shop-dates__desk.jpg) |
| `/v/setnaprod/guest-review` → `/setnaprod/guest-review` | P2 | Public visitor lands on "We can't find you on the door list for this event." with no next step | Say who this is for and give a way back to the shop | FAIL | No | 1210 / 848 | 25 | 0 | 1 | [L](public/shop-review__light.jpg) · [D](public/shop-review__dark.jpg) · [W](public/shop-review__desk.jpg) |
| `/v/setnaprod/booth` → `/setnaprod/booth` (HTTP 404) | P2 | 404 for a real verified shop although the page header promises a soft "3D booth isn't set up yet" card | Render the soft card (as the file's own comment says) | n/a | No | 1203 / 1276 | 27 | 1 | 0 | [L](public/shop-booth__light.jpg) · [D](public/shop-booth__dark.jpg) · [W](public/shop-booth__desk.jpg) |
| `/v/setnaprod/cached` (HTTP 404) | P3 | 404 (internal offline copy route) | Fine if internal; mark internal in Ugat | n/a | No | 124 / 268 | 2 | 0 | 0 | [L](public/shop-cached__light.jpg) · [D](public/shop-cached__dark.jpg) · [W](public/shop-cached__desk.jpg) |
| `/i/setnaprod` | P3 | Supplier-blue invite card on a public page with a coloured top rule | Fine; drop the coloured top rule | PASS | No | 1740 / 1276 | 42 | 0 | 3 | [L](public/i-slug__light.jpg) · [D](public/i-slug__dark.jpg) · [W](public/i-slug__desk.jpg) |
| `/download` | P2 | Technical wall (macOS 14, Safari 26, notarization, OBS); icon-in-tint tiles (Part I r2) | Two buttons + one line; details behind ⓘ | FAIL (press 130 ms) | Yes | 1065 / 720 | 451 | 1 | 8 | [L](public/download__light.jpg) · [D](public/download__dark.jpg) · [W](public/download__desk.jpg) |
| `/login` | P2 | Serif italic "Sign in"; the card turns dark in dark mode while the rest of the public site stays light (K2.4) | Hanken title; keep light like the rest (or move all public pages to dark together) | FAIL: hr-ov-fade 220 ms ease, forming-mark 700 ms steps(1) | No | 1400 / 1520 | 14 | 0 | 1 | [L](public/login__light.jpg) · [D](public/login__dark.jpg) · [W](public/login__desk.jpg) |
| `/signup` | P3 | Same view as /signup/you (two routes, one screen); serif italic; goes dark | Hanken; one route | FAIL (5 values) | No | 1159 / 1144 | 23 | 0 | 4 | [L](public/signup__light.jpg) · [D](public/signup__dark.jpg) · [W](public/signup__desk.jpg) |
| `/signup/you` | P3 | Duplicate of /signup | Redirect to /signup | FAIL | No | 922 / 1088 | 23 | 0 | 4 | [L](public/signup-you__light.jpg) · [D](public/signup-you__dark.jpg) · [W](public/signup-you__desk.jpg) |
| `/forgot-password` | P3 | Own chrome (wordmark only); coloured top rule on the card | Fine; drop top rule | FAIL (4 values) | No | 889 / 684 | 32 | 1 | 2 | [L](public/forgot__light.jpg) · [D](public/forgot__dark.jpg) · [W](public/forgot__desk.jpg) |
| `/reset-password` | P3 | Honest "link expired" with one accent + neutral; fine | — | FAIL (4 values) | No | 1358 / 684 | 38 | 1 | 1 | [L](public/reset__light.jpg) · [D](public/reset__dark.jpg) · [W](public/reset__desk.jpg) |
| `/start` | P3 | 19 photo tiles, italic serif labels, long scroll with no way to narrow | Top 6 + "All 19 kinds" PickMenu | FAIL (5 values) | No | 1502 / 868 | 228 | 0 | 4 | [L](public/start__light.jpg) · [D](public/start__dark.jpg) · [W](public/start__desk.jpg) |
| `/creators` | P2 | Full-bleed dark hero, all-caps giant title, GOLD main button (superseded: main buttons are terracotta), dark bands | Rebuild on Part H blocks; terracotta main | FAIL (4 values) | Yes | 1370 / 1200 | 789 | 1 | 4 | [L](public/creators__light.jpg) · [D](public/creators__dark.jpg) · [W](public/creators__desk.jpg) |
| `/alaala` | P2 | Three infinite loops on a phone around a black sphere; numbered bordered cards listing examples (H3 ban) | Static picture; plan rows instead of cards | FAIL: 3 loops (5 s, 9 s, 22 s) on phone | Yes | 1411 / 760 | 578 | 2 | 4 | [L](public/alaala__light.jpg) · [D](public/alaala__dark.jpg) · [W](public/alaala__desk.jpg) |
| `/papic` | P2 | Gold side-stripe note "These are yours to keep" (H3 ban); infinite pulse; 5-pill filter row | Plain note; drop pulse; filters as one PickMenu (opinion: pills are a preview picker) | FAIL: pulse 2 s infinite; Tailwind 150 ms | No | 1516 / 1152 | 1069 | 0 | 7 | [L](public/papic__light.jpg) · [D](public/papic__dark.jpg) · [W](public/papic__desk.jpg) |
| `/setnayan-ai` | P2 | Feature-story template: centred text hero with no photo; numbered steps in bordered cards; strike-through "before" boxes | Part H hero (inset photo) + plan rows | FAIL (press 130 ms) | Yes | 1285 / 776 | 872 | 2 | 4 | [L](public/setnayan-ai__light.jpg) · [D](public/setnayan-ai__dark.jpg) · [W](public/setnayan-ai__desk.jpg) |
| `/panood` | P2 | Feature-story template; demo dialog shows a spinner and has no scroll lock | Part H; Sheen instead of spinner; Sheet | FAIL (6 values; spinner) | Yes | 848 / 672 | 1046 | 2 | 5 | [L](public/panood__light.jpg) · [D](public/panood__dark.jpg) · [W](public/panood__desk.jpg) |
| `/pa3d` | P1 | The 3D sample is a blurred gold blob with "Step inside": reads as broken; Ken Burns 22 s loop runs on phones | Show a real still of the room as the poster; loop desktop only | FAIL: pa3d-kenburns 22 s on phone; opacity 600 ms ease | No | 1156 / 748 | 357 | 1 | 5 | [L](public/pa3d__light.jpg) · [D](public/pa3d__dark.jpg) · [W](public/pa3d__desk.jpg) |
| `/pa3d/try` | P1 | Whole page is the blurred blob + Step inside; tap showed no change here (WebGL unverified headless) | Poster image + clear loading state | FAIL (4 values) | No | 1348 / 896 | 71 | 1 | 6 | [L](public/pa3d-try__light.jpg) · [D](public/pa3d-try__dark.jpg) · [W](public/pa3d-try__desk.jpg) |
| `/palogo` | P2 | Feature-story template (no photo hero, bordered numbered cards) | Part H | FAIL (press 130 ms) | Yes | 994 / 812 | 621 | 2 | 4 | [L](public/palogo__light.jpg) · [D](public/palogo__dark.jpg) · [W](public/palogo__desk.jpg) |
| `/pawebsite` | P2 | Feature-story template; copy says "Most wedding sites…", "A separate site" (word rule: Event Hub, never site) | Part H; fix words | FAIL (press 130 ms) | Yes | 1201 / 1104 | 648 | 2 | 4 | [L](public/pawebsite__light.jpg) · [D](public/pawebsite__dark.jpg) · [W](public/pawebsite__desk.jpg) |
| `/mood-board` | P2 | Feature-story template | Part H | FAIL (press 130 ms) | Yes | 1207 / 656 | 813 | 2 | 4 | [L](public/mood-board__light.jpg) · [D](public/mood-board__dark.jpg) · [W](public/mood-board__desk.jpg) |
| `/marketplace` | P2 | Feature-story template; hero + sticky both accent | Part H | FAIL (press 130 ms) | Yes | 976 / 704 | 836 | 2 | 4 | [L](public/marketplace__light.jpg) · [D](public/marketplace__dark.jpg) · [W](public/marketplace__desk.jpg) |
| `/guest-list` | P2 | Feature-story template | Part H | FAIL (press 130 ms) | Yes | 959 / 772 | 937 | 2 | 4 | [L](public/guest-list__light.jpg) · [D](public/guest-list__dark.jpg) · [W](public/guest-list__desk.jpg) |
| `/seat-plan` | P2 | Feature-story template | Part H | FAIL (press 130 ms) | Yes | 1144 / 968 | 853 | 2 | 4 | [L](public/seat-plan__light.jpg) · [D](public/seat-plan__dark.jpg) · [W](public/seat-plan__desk.jpg) |
| `/budget` | P2 | Feature-story template | Part H | FAIL (press 130 ms) | Yes | 1489 / 916 | 828 | 2 | 4 | [L](public/budget__light.jpg) · [D](public/budget__dark.jpg) · [W](public/budget__desk.jpg) |
| `/schedule` | P2 | Feature-story template | Part H | FAIL (press 130 ms) | Yes | 1325 / 668 | 820 | 2 | 4 | [L](public/schedule__light.jpg) · [D](public/schedule__dark.jpg) · [W](public/schedule__desk.jpg) |
| `/samahan` | P2 | Feature-story template; slowest public page (4.5 s load, 1.3 s TTFB) | Part H; cache | FAIL (press 130 ms) | Yes | 4465 / 2272 | 956 | 2 | 4 | [L](public/samahan__light.jpg) · [D](public/samahan__dark.jpg) · [W](public/samahan__desk.jpg) |
| `/samahan/chat/new` (HTTP 404) | P2 | 404 signed-out on a route Ugat marks public/connected | Send signed-out visitors to sign-in with next= | n/a | No | 822 / 904 | 27 | 1 | 0 | [L](public/samahan-new__light.jpg) · [D](public/samahan-new__dark.jpg) · [W](public/samahan-new__desk.jpg) |
| `/waitlist` | P3 | Orphan (Ugat no-door): "SETNAYAN IS LIVE … No waitlist" | Redirect to /start | PASS | Yes | 1469 / 796 | 142 | 1 | 6 | [L](public/waitlist__light.jpg) · [D](public/waitlist__dark.jpg) · [W](public/waitlist__desk.jpg) |
| `/web-only` | P3 | Honest "Not available in the app" | Fine | PASS | No | 1315 / 784 | 53 | 0 | 4 | [L](public/web-only__light.jpg) · [D](public/web-only__dark.jpg) · [W](public/web-only__desk.jpg) |
| `/sample` (HTTP 404) | P1 | 404 live (loadSampleOrNotFound: sample switched off) while Ugat counts /sample "connected" | Turn the sample on or remove its doors and Ugat node | n/a | No | 1097 / 1168 | 27 | 1 | 0 | [L](public/sample__light.jpg) · [D](public/sample__dark.jpg) · [W](public/sample__desk.jpg) |
| `/tour` | P2 | Separate mini-site: black banner, BLACK main buttons, mono-caps labels, cream bordered numbered cards, own footer | Fold into Part H blocks with the public top bar; terracotta main | FAIL (6 values) | Yes | 1005 / 704 | 184 | 0 | 1 | [L](public/tour__light.jpg) · [D](public/tour__dark.jpg) · [W](public/tour__desk.jpg) |
| `/tour/budget` | P2 | Same tour look; gold large money; LCP 3.1 s | Same as /tour | FAIL (8 values) | Yes | 3073 / 3120 | 1637 | 0 | 2 | [L](public/tour-budget__light.jpg) · [D](public/tour-budget__dark.jpg) · [W](public/tour-budget__desk.jpg) |
| `/tour/gallery` | P1 | "Memory lane is warming up": the sample shows nothing; load 10.2 s | Ship sample photos; cache | FAIL: pulse 2 s infinite | Yes | 10186 / 10208 | 462 | 0 | 4 | [L](public/tour-gallery__light.jpg) · [D](public/tour-gallery__dark.jpg) · [W](public/tour-gallery__desk.jpg) |
| `/tour/seating` | P3 | Type-your-name demo works; tour look | Same as /tour | FAIL (8 values) | Yes | 1798 / 1552 | 214 | 0 | 1 | [L](public/tour-seating__light.jpg) · [D](public/tour-seating__dark.jpg) · [W](public/tour-seating__desk.jpg) |
| `/tour/vendors` | P1 | "Setnayan AI ranked 0 suppliers" and every category "No sample suppliers yet": the AI demo shows nothing | Load the sample suppliers; hide empty categories | FAIL (9 values) | Yes | 1224 / 656 | 346 | 1 | 1 | [L](public/tour-vendors__light.jpg) · [D](public/tour-vendors__dark.jpg) · [W](public/tour-vendors__desk.jpg) |
| `/pakanta` → `/features` | P3 | Retired name, redirects to /features (LCP 4.3 s) | Keep redirect; drop Ugat stub | n/a | No | 4509 / 4256 | 4064 | 1 | 7 | [L](public/pakanta__light.jpg) · [D](public/pakanta__dark.jpg) · [W](public/pakanta__desk.jpg) |
| `/patiktok` → `/features` | P3 | Retired name, redirects to /features | Same | n/a | No | 2372 / 2188 | 4064 | 1 | 7 | [L](public/patiktok__light.jpg) · [D](public/patiktok__dark.jpg) · [W](public/patiktok__desk.jpg) |
| `/privacy` | P3 | 10,084-word legal wall, no jump list, 35 tiny inline links | Add an "On this page" PickMenu | PASS | No | 841 / 1016 | 10084 | 0 | 35 | [L](public/privacy__light.jpg) · [D](public/privacy__dark.jpg) · [W](public/privacy__desk.jpg) |
| `/privacy/google-access` | P3 | Legal prose | Fine | PASS | No | 981 / 832 | 719 | 0 | 8 | [L](public/privacy-google__light.jpg) · [D](public/privacy-google__dark.jpg) · [W](public/privacy-google__desk.jpg) |
| `/terms` | P3 | Legal prose, 17 small links | Jump PickMenu | PASS | No | 1946 / 1116 | 1320 | 0 | 17 | [L](public/terms__light.jpg) · [D](public/terms__dark.jpg) · [W](public/terms__desk.jpg) |
| `/refunds` | P3 | Legal prose | Fine | PASS | No | 1077 / 864 | 441 | 0 | 9 | [L](public/refunds__light.jpg) · [D](public/refunds__dark.jpg) · [W](public/refunds__desk.jpg) |
| `/cookies` | P3 | Legal prose | Fine | PASS | No | 844 / 692 | 931 | 0 | 8 | [L](public/cookies__light.jpg) · [D](public/cookies__dark.jpg) · [W](public/cookies__desk.jpg) |
| `/acceptable-use` | P3 | Legal prose | Fine | PASS | No | 924 / 736 | 491 | 0 | 8 | [L](public/acceptable-use__light.jpg) · [D](public/acceptable-use__dark.jpg) · [W](public/acceptable-use__desk.jpg) |
| `/api/v1` → `/login?next=%2Fdashboard` | P3 | No public API in V1 (locked), yet the route bounces to sign-in | 404 or redirect home | n/a | No | 1707 / 1768 | 14 | 0 | 1 | [L](public/api-v1__light.jpg) · [D](public/api-v1__dark.jpg) · [W](public/api-v1__desk.jpg) |
| `/onboarding/wedding` | P2 | "1 of 10" steps (Free should be very easy); disabled pale Continue; music button with a looping pulse; ⓘ dialog blurs without dim and does not close on outside tap | Fewer steps (pre-fill, skip optional); Sheet for ⓘ | FAIL: 19 off-standard values (most of any page), onbMusicPulse 1.8 s loop | No | 1633 / 1080 | 28 | 1 | 2 | [L](public/onboarding-wedding__light.jpg) · [D](public/onboarding-wedding__dark.jpg) · [W](public/onboarding-wedding__desk.jpg) |
| `/onboarding/birthday` | P2 | "What do you need?" PickMenu opens with no backdrop | Shared PickMenu backdrop | FAIL (12 values) | No | 1659 / 1048 | 73 | 1 | 3 | [L](public/onboarding-type__light.jpg) · [D](public/onboarding-type__dark.jpg) · [W](public/onboarding-type__desk.jpg) |
| `/this-page-does-not-exist-xyz` (HTTP 404) | P3 | Serif italic title; one accent + neutral; fine | Hanken | PASS | No | 1495 / 1568 | 27 | 1 | 0 | [L](public/not-found__light.jpg) · [D](public/not-found__dark.jpg) · [W](public/not-found__desk.jpg) |

## Pop-ups, sheets, menus, dialogs (one row each)

Each control was tapped on a fresh load at 375 px (touch). K3 checks: dim, blur, scroll lock, page behind inert, closes on an outside tap. Site-wide layers (menu, sign-in) are listed once.

| Route | Element | P | Problem | Simpler fix | Motion | Shot |
|---|---|---|---|---|---|---|
| `/` | Site menu (☰) — every public page | P2 | Dims and blurs but the page behind still scrolls (K3.2); active "Discover" row has a coloured left mark; "Sign in" in the drawer is a GOLD filled button | Shared backdrop with scroll lock; active row = grey wash only; Sign in = terracotta (or neutral) | FAIL: drawer 200 ms (.16,1,.3,1), scrim 200 ms (.2,.7,.2,1) — standard: Move 320 Spring open, scrim Quick 200 Settle | [pop](public/home__pop00.jpg) |
| `/` | Sign-in pop-up ("Sign in" pill) — every public page | P3 | Passes K3 (dim, blur, lock, inert, outside tap closes); serif italic title | Hanken title | FAIL: hr-ov-fade 220 ms ease (Quick 200 Settle wanted); sheet rise 320 Settle ok | [pop](public/home__pop01.jpg) |
| `/` | Home ⓘ notes (Papic credits, Live Watch, Memories) + "Every free tool", "See the four plans" details | P3 | Open in place (details), one at a time; fine | — | PASS: open 200–320 ms Settle | [pop](public/home__pop02.jpg) |
| `/` | Home close after "See the four plans" | P1 | Two filled accent buttons on one screen ("What are you planning? →" + sticky "Start your event — free") (K1) | Keep one; the other a text link | — | [pop](public/home__pop06.jpg) |
| `/features` | Features ⓘ row popup (~40 on /features) | P1 | Two filled accent buttons in one popup ("Start planning · free" + "Got it") (K1); PROBLEM/SOLUTION/WHY IT MATTERS mono-caps captions | "Got it" neutral; drop the caption table, one line + preview | PASS K3; press 130 ms FAIL | [pop](public/features__pop03.jpg) |
| `/features` | "Who are you" PickMenu (features hero) | P2 | List opens with no dim/blur/lock (K3.1) | Shared PickMenu backdrop | FAIL: 300 ms cubic-bezier(.4,0,.2,1); Pop wants open Quick 200 | [pop](public/features__pop02.jpg) |
| `/articles` | Articles Tag / Sort PickMenus | P2 | No backdrop (K3.1); sort is a text dropdown, not the Sliders icon (D2) | SortFace icon + shared backdrop | FAIL: 300 ms (.4,0,.2,1) | [pop](public/articles__pop03.jpg) |
| `/pricing/plan` | Plan quiz "Event type" PickMenu | P2 | No backdrop (K3.1) | Shared backdrop | FAIL: 300 ms (.4,0,.2,1) | [pop](public/pricing-plan__pop02.jpg) |
| `/onboarding/birthday` | Onboarding "What do you need?" PickMenu | P2 | No backdrop (K3.1) | Shared backdrop | FAIL: 300 ms (.4,0,.2,1) | [pop](public/onboarding-type__pop02.jpg) |
| `/pricing` | Pricing ⓘ notes (8) | P3 | Open inline as a note; tour on first visit covers them | No auto tour | FAIL: 200 ms (.2,.7,.2,1) | [pop](public/pricing__pop02.jpg) |
| `/help` | Help "Message us" sheet | P2 | Raw native <select> for Topic (D2: PickMenu); otherwise passes K3 | PickMenu | PASS Move 320 | [pop](public/help__pop02.jpg) |
| `/articles/how-to-trim-your-wedding-guest-list` | "Report this page" sheet (also "Report this shop") | P2 | GOLD filled "Submit report" (gold is marks only; main buttons are terracotta) | Terracotta or neutral | PASS (sn-hub-fade 200 ms Settle) | [pop](public/article__pop02.jpg) |
| `/panood` | Live Watch "Try the control room" dialog | P2 | Serif italic title; a spinner ("Setting up a fresh control room…"); page behind still scrolls | Sheet; Sheen skeleton; Hanken | FAIL: spinner; Tailwind 150 ms | [pop](public/panood__pop02.jpg) |
| `/v/setnaprod` | Shop "All 8 photos" gallery | P3 | Full-screen dark gallery with ✕; fine | — | PASS | [pop](public/shop__pop00.jpg) |
| `/v/setnaprod` | Shop "Setnayan Verified" seal screen | P3 | Signature full-screen seal; fine | — | PASS | [pop](public/shop__pop01.jpg) |
| `/v/setnaprod` | Shop Share | P3 | Headless browser cannot copy: honest red toast "Couldn't copy…Try again" appears mid-left, not from the bottom | Toast from the bottom (motion #5) | not verified on a real phone | [pop](public/shop__pop02.jpg) |
| `/v/setnaprod` | Shop "Get directions" sheet | P3 | Passes K3 | — | PASS Move 320 Spring/Settle | [pop](public/shop__pop03.jpg) |
| `/v/setnaprod` | Service card badge card ("Setnayan Verified") | P3 | Centred card with "Got it"; fine | — | PASS | [pop](public/shop__pop05.jpg) |
| `/v/setnaprod` | Service card "Add to quote" | P3 | Inline change; fine | — | PASS | [pop](public/shop__pop06.jpg) |
| `/v/setnaprod` | Service "View details" full-screen sheet | P3 | One accent "Choose this service"; fine. Floating Inquire elsewhere overlaps content | — | PASS | [pop](public/shop__pop07.jpg) |
| `/v/testw2walkcakes` | Paused-shop service card | P3 | Same as shop | — | PASS | [pop](public/shop2__pop03.jpg) |
| `/v/setnaprod/dates` | "Check a date" → day sheet | P2 | Dims without blur; page behind scrolls (K3.1/K3.2); otherwise one accent + neutral | Shared backdrop | FAIL (seat-pass 0 s; Tailwind 150 ms) | [pop](public/shop-dates__pop01.jpg) |
| `/v/setnaprod/guest-review` | "How to get checked in" ⓘ | P3 | Opens inline; the page itself is a dead end | — | PASS | [pop](public/shop-review__pop00.jpg) |
| `/open-shop` | Open shop "Or pick from the full list (282)" | P3 | Expands an inline list (not a layer); typed count in label | Count from data | PASS | [pop](public/open-shop__pop01.jpg) |
| `/login` | Sign-in "Use email" (login, signup, compare, help guide, api-v1, write) | P3 | Opens inside the card; dim without blur; outside tap does nothing (card is the page) | Fine; Hanken title | FAIL: 150 ms ease border transitions | [pop](public/login__pop00.jpg) |
| `/onboarding/wedding` | Onboarding "More about this" ⓘ | P2 | Blur without dim; page scrolls; outside tap does not close (K3) | Sheet / InfoTip | FAIL: 200 ms ease | [pop](public/onboarding-wedding__pop01.jpg) |
| `/onboarding/wedding` | Onboarding "Which one is you?" PickMenu | P2 | Blur without dim; no lock | Shared backdrop | FAIL | [pop](public/onboarding-wedding__pop02.jpg) |
| `/tour/budget` | Tour budget "Adjust" dialog (10) | P3 | Passes K3; main button is BLACK "Done" (K1: main = accent); suggested ₱ amounts shown (source not verified) | Terracotta Done; confirm amounts come from data | PASS (200 ms Settle) | [pop](public/tour-budget__pop00.jpg) |
| `/tour/gallery` | Tour gallery "Their palette" | P3 | Inline; pulse loop | Drop pulse | FAIL: pulse 2 s infinite | [pop](public/tour-gallery__pop00.jpg) |
| `/tour/vendors` | Tour chat sample | P3 | Fine; gold bubble | — | PASS | [pop](public/tour-vendors__pop01.jpg) |
| `/pa3d` | 3D Plan FAQ details | P3 | Open in place; fine | — | FAIL: opacity 600 ms ease / transform 700 ms (.2,.7,.2,1) | [pop](public/pa3d__pop03.jpg) |
| `/for-coordinators` | For coordinators ⓘ / details | P3 | Open in place; fine | — | PASS (sn-w-fade 200 ms Settle) | [pop](public/for-coordinators__pop02.jpg) |
| `/for-suppliers` | For suppliers step tabs / "See all" sheet | P3 | Steps switch in place; "See all" sheet passes K3 | — | PASS (700 ms Settle thumb) | [pop](public/for-suppliers__pop02.jpg) |
| `/help/topics/about-setnayan` | Help topic accordions + Yes/No | P3 | Fine | — | PASS (200 ms Settle) | [pop](public/help-topic__pop02.jpg) |
| `/papic` | Papic filter pills (ORIG/RETRO/…) | P3 | 5-pill row (D2: 3+ choices = dropdown; opinion: preview picker may stay) | — | FAIL: Tailwind 150 ms | [pop](public/papic__pop02.jpg) |

## Pop-up inventory from the code (what each public page can open)

Found by grepping the public-area components (`Sheet`, `Dialog`, `Modal`, `aria-modal`, `role="dialog"`, `PickMenu`, `InfoTip`, `Explain`, `<details`, `useToast`) on `origin/main`. Hand-rolled `aria-modal` outside the shared `Sheet` (CLAUDE.md §3 "No new hand-rolled aria-modal"): `app/(shell)/explore/_components/filter-drawer.tsx`, `app/_components/frontdoor/discover-category-sheet.tsx`, `app/_components/home/HomeOverlays.tsx`, `app/_components/marketing/add-to-event.tsx`, `app/login/_components/sign-in-card-modal.tsx`, `app/papic/_components/papic-buy-shell.tsx`, `app/tour/budget/_components/tour-budget-planner.tsx`, `app/v/[slug]/_components/check-a-date-sheet.tsx`, `app/v/[slug]/_components/service-details-sheet.tsx`, `app/signup/page.tsx`. These are why the backdrop behaves differently per layer.

| File | Layers |
|---|---|

| `app/(shell)/articles/(list)/page.tsx` | 2×PickMenu |
| `app/(shell)/articles/_components/feed-view.tsx` | 3×PickMenu |
| `app/(shell)/explore/_components/filter-drawer.tsx` | 1×RiseScreen, 2×aria-modal, 2×role="dialog" |
| `app/(shell)/explore/_components/save-vendor-button.tsx` | 2×PickMenu |
| `app/(shell)/for-coordinators/_fc-info.tsx` | 2×&lt;details, 1×InfoTip |
| `app/(shell)/for-coordinators/page.tsx` | 1×&lt;details |
| `app/(shell)/pa3d/page.tsx` | 1×&lt;details |
| `app/(shell)/papic/_papic-sections.tsx` | 2×&lt;details |
| `app/(shell)/papic/page.tsx` | 1×&lt;details |
| `app/(shell)/pricing/_pricing-pickers.tsx` | 3×InfoTip, 4×PickMenu |
| `app/(shell)/pricing/page.tsx` | 7×InfoTip |
| `app/(shell)/pricing/plan/_plan-quiz.tsx` | 17×InfoTip, 2×PickMenu |
| `app/_components/frontdoor/discover-add-own.tsx` | 1×&lt;Sheet, 3×PickMenu |
| `app/_components/frontdoor/discover-category-sheet.tsx` | 1×aria-modal, 1×role="dialog" |
| `app/_components/frontdoor/discover-filter-sheet.tsx` | 5×RiseScreen |
| `app/_components/frontdoor/discover-six-parts.tsx` | 4×PickMenu |
| `app/_components/frontdoor/discover-supplier-controls.tsx` | 4×PickMenu |
| `app/_components/frontdoor/empty-shelf.tsx` | 4×InfoTip |
| `app/_components/frontdoor/front-door-discover.tsx` | 7×InfoTip |
| `app/_components/frontdoor/front-door-landing.tsx` | 4×&lt;details, 1×InfoTip |
| `app/_components/home/HomeOverlays.tsx` | 1×aria-modal, 1×role="dialog" |
| `app/_components/marketing/_spotlights.tsx` | 3×&lt;details |
| `app/_components/marketing/add-to-event.tsx` | 2×aria-modal, 2×role="dialog" |
| `app/features/_row-sheet.tsx` | 1×&lt;Explain |
| `app/features/_sections/_Story.tsx` | 2×&lt;Explain |
| `app/features/_story-client.tsx` | 1×&lt;Explain, 4×PickMenu |
| `app/for-suppliers/_components/supplier-front-client.tsx` | 1×&lt;Sheet |
| `app/login/_components/sign-in-card-modal.tsx` | 1×aria-modal, 1×role="dialog" |
| `app/papic/_components/papic-buy-shell.tsx` | 2×PickMenu, 1×aria-modal, 1×role="dialog" |
| `app/papic/_components/upload-chip.tsx` | 5×InfoTip |
| `app/papic/decorate/_components/kwento-decorator.tsx` | 4×PickMenu |
| `app/papic/guest/_components/add-from-phone-sheet.tsx` | 1×&lt;Sheet, 3×InfoTip |
| `app/papic/guest/_components/my-shots-sheet.tsx` | 3×InfoTip, 1×aria-modal, 1×role="dialog" |
| `app/papic/guest/_components/papic-challenge-panel.tsx` | 3×PickMenu |
| `app/papic/guest/_components/papic-guest-capture.tsx` | 1×&lt;Sheet, 5×InfoTip |
| `app/samahan/chat/[threadId]/_components/group-switcher.tsx` | 1×&lt;Sheet |
| `app/signup/page.tsx` | 3×InfoTip, 1×aria-modal |
| `app/signup/you/_components/you-card.tsx` | 2×&lt;details |
| `app/tour/budget/_components/tour-budget-planner.tsx` | 2×PickMenu, 1×aria-modal, 1×role="dialog" |
| `app/v/[slug]/_components/check-a-date-sheet.tsx` | 1×aria-modal, 1×role="dialog" |
| `app/v/[slug]/_components/events-by-kind.tsx` | 1×&lt;Sheet |
| `app/v/[slug]/_components/inquire-sheet.tsx` | 1×&lt;Sheet |
| `app/v/[slug]/_components/not-yet-verified-tag.tsx` | 1×&lt;Sheet |
| `app/v/[slug]/_components/photos-by-service.tsx` | 1×&lt;Sheet |
| `app/v/[slug]/_components/portfolio-photo-tiles.tsx` | 1×&lt;Sheet |
| `app/v/[slug]/_components/service-details-sheet.tsx` | 3×&lt;Explain, 1×aria-modal, 1×role="dialog" |
| `app/v/[slug]/_components/share-button.tsx` | 2×useToast |
| `app/v/[slug]/_components/shop-inspiration-section.tsx` | 3×InfoTip |
| `app/v/[slug]/dates/_components/check-a-date-calendar.tsx` | 1×&lt;Sheet |
| `app/v/[slug]/guest-review/_components/guest-review-form.tsx` | 3×PickMenu |
| `app/v/[slug]/guest-review/_components/guest-review-states.tsx` | 3×InfoTip |

## Not reached, and why

| Route / state | Why |
|---|---|
| Every signed-in state (the strip, saved suppliers, "Add to your event" after sign-in, `/articles/write`, `/help/guides/[key]`, `/explore/compare`, `/samahan/chat/[threadId]`) | `WHAT_IS_LEFT.md` names `testnayan1–5` but says the password is not written down ("Ask the owner"). I did not sign in. Signed-out bounces are audited. |
| `/3d_plan/demo/[token]`, `/panood/demo/[token]` | Tokens are minted by a server action (`app/_actions/plan3d-demo-actions.ts`, the Live Watch demo). Minting one writes to prod, so I did not. The /panood demo dialog was opened up to its "Setting up" state only. |
| `/sample/hub/[guestKey]` | `/sample` returns 404 live (sample switched off), so no guest key is offered. |
| `/u/[userSlug]`, `/u/[userSlug]/c/[chapterId]` | No public creator slug found (`/u/setnaprod` 404). |
| `/v/[slug]/story/[eventSlug]` | No published story link found on the live shops. |
| `/demo-capture/[slug]` | Internal capture route (Ugat "internal"). |
| Real phone checks | Spring `linear()` on iPhone Safari (MOTION §3 rule 9), clipboard Share, and the 3D canvas (`/pa3d/try` showed no change in headless Chromium, so WebGL is unverified). |

## Method

- Inventory: every `area: "public"` screen in `apps/web/lib/ugat/screens.generated.json` on `origin/main` (74), plus the sign-in, sign-up and onboarding screens a visitor reaches (7), and a 404. Dynamic routes used live slugs from the sitemaps (`/articles/how-to-trim-your-wedding-guest-list`, `/features/budget`, `/features/papic`, `/suppliers/wedding/catering[/makati]`, `/v/setnaprod`, `/v/testw2walkcakes`).
- Headless Chromium (Playwright). 375 × 812 touch at DPR 2, light and dark (dark settled 1.5 s), and 1280 × 800 light. Screenshots were taken by scrolling one screen at a time and stitching, because the public reveals are tied to scroll (`animation-timeline: view()`). A plain full-page shot leaves them blank.
- Motion: every running CSS animation and transition was read from computed styles (duration, easing, iterations), compared with the 5 speeds + 1 loop and 2 easings, then re-checked with `prefers-reduced-motion: reduce`.
- Timing: Navigation Timing (TTFB, FCP, load), LCP, CLS, and `x-vercel-cache` / `cache-control` from `curl`.
- Scripts and raw JSON are not committed (scratch only); the screenshots are, all ≤ 150 KB.
