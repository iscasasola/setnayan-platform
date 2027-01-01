/**
 * THE 16 HELP TOPICS THAT WERE IN lib/help.ts BEFORE 2026-11-14 — moved here word for word.
 *
 * ── WHY THIS FILE EXISTS (help split, 2026-11-14) ────────────────────────────
 * The 378 missing answers are written by eight sessions in parallel, one file
 * each (lib/help/supplier-1.ts … user-4.ts and lib/help-admin/admin-1.ts,
 * admin-2.ts — the area map is in each file's header). This file keeps every
 * answer that already existed, unchanged and in the same order, so the split
 * itself moved no word: `npx tsx scripts/help-corpus-digest.ts` prints the same
 * sha256 before and after. lib/help.ts concatenates this file first, then the
 * slots — about-setnayan stays the first topic, so it leads the FAQPage JSON-LD.
 *
 * A guard that reads help prose as text must read EVERY file in lib/help/
 * (`PUBLIC_HELP_SOURCES` in lib/help-sources.test-helper.ts), never lib/help.ts
 * alone — prose that moved out of a scanned file would pass silently.
 */
import { papicPointCurrencyTerms } from '@/lib/papic-tier-copy';
import { slugForwardingLabel } from '@/lib/slug-forwarding-window';
import { mobileAppAnswer, mobileAppAnswerInApp } from '@/lib/where-setnayan-runs';
import { PAPIC_BOOKING_GIFT_LINE } from '@/lib/setnayan-gift';
import { PAPIC_CREDIT_CONTROL_LINE } from '@/lib/papic-guest-allotments';
import { VENUE_NO_SIGNAL_ANSWER } from '@/lib/offline-copies';
import { DAY_OF_ENDS_PLAIN, DAY_OF_STARTS_PLAIN } from '@/lib/day-of-window-words';
import { REFUND_REPORT_WINDOW_DAYS } from '@/lib/rule-constants';
import { papicCaptureCost } from '@/lib/papic-cameras-pure';
import { countNoun } from '@/lib/format-number';
import { PHONE_CLIP_MAX_MS, PHONE_CLIP_MIN_MS } from '@/lib/papic-phone-uploads';
import { AFTER_THE_DAY_ADD_DAYS } from '@/lib/after-the-day-adds';
import { HELP_NOT_IN_THE_APP } from './not-in-the-app';
import type { HelpTopic } from '@/lib/help';

/**
 * The Papic shot currency, DERIVED — `papicPointCurrencyTerms()` interpolates
 * PAPIC_POINTS_PER_PHOTO / PAPIC_POINTS_PER_SNIPPET from the capture path itself
 * (lib/papic-cameras.ts). The clip weight moved 7 → 8 on 2026-07-29; help prose
 * that had typed the number would have gone quietly wrong that day, on the one
 * surface a confused couple reads. `papic-tier-copy` is pure + client-safe, so
 * this import adds nothing to any bundle beyond two strings.
 */
const SHOT_TERMS = papicPointCurrencyTerms();
/** 📲 What one photo a guest adds from their phone costs the couple — asked of the capture route's own price function. */
const UPLOAD_PHOTO_PRICE_WORDS = countNoun(papicCaptureCost('photo', null, 'upload'), 'credit', 'credits');

// GEO Phase G3 (2026-05-28) — "About Setnayan" topic lands at the top
// of HELP_TOPICS so its 18 brand/discovery Q&A pairs lead the FAQPage
// JSON-LD shipped by apps/web/app/help/page.tsx. AI answer engines
// (ChatGPT-User · OAI-SearchBot · PerplexityBot · ClaudeBot — allowlisted
// via robots.txt per CLAUDE.md 2026-05-14 SEO playbook lock) extract
// FAQPage Question + Answer pairs verbatim when responding to "what is
// X" / "how much does X cost" / "does X support Filipino weddings"
// queries. Each answer is under ~300 chars so it surfaces cleanly as a
// SERP snippet and as a structured chunk in AI chat responses.
//
// PRICING DISCIPLINE (2026-07-05): article bodies MUST NOT hardcode any
// peso figure, tier boundary, or per-cycle rate — prices are admin-managed
// (platform_retail_catalog_v2 + the vendor billing catalog) and drift, so a
// number baked into this SEO-indexed evergreen corpus goes stale silently
// and can be acted on by users at /help/[slug]. Point at setnayan.com/pricing
// (couple SKUs) or the vendor billing hub (vendor tiers) instead of quoting a
// figure. Same rule for frozen live dates/counts (launch dates, market-size
// counts). A unit test (lib/help-no-hardcoded-prices.test.ts) guards this —
// keep it green.
export const TOPICS_EXISTING: HelpTopic[] = [
  {
    key: 'about-setnayan',
    label: 'About Setnayan',
    roles: ['couple', 'vendor', 'guest'],
    articles: [
      {
        slug: 'what-is-setnayan',
        title: 'What is Setnayan?',
        body: "Setnayan (SET-na-yan, from Tagalog \"I-set na 'yan\": \"let's get that set\") is a Philippines-first platform for life's events: one free account to plan each one, run the day and keep it for life. It runs weddings, debuts, christenings, birthdays, graduations, anniversaries, reunions, corporate events, wakes and more. Planning is free with no guest limit, you book verified Filipino suppliers and pay them directly, and everything you make gathers into your Memories.",
      },
      {
        slug: 'how-much-does-setnayan-cost',
        title: 'How much does Setnayan cost?',
        appBody: 'Planning in the Setnayan app is free: schedule, budget, guest list, seat plan, mood board, RSVP with a QR code for every guest, and marketplace browse with a match preview. Hosts pay their suppliers directly and Setnayan never sits between them at checkout.',
        body: 'Planning is free: schedule, budget, guest list, seat plan, mood board, and marketplace browse with a match preview. For an event there are three optional paid plans, Event Plus, Event Pro and Event Ultra — Setnayan AI comes inside Event Pro and Event Ultra — and each other service is priced on its own; current rates are on setnayan.com/pricing. They pay suppliers directly. Suppliers: Free, Plus, Pro and Ultra plans, and getting Verified is free; no plan limits how many bookings a supplier takes — see setnayan.com/for-suppliers.',
      },
      {
        slug: 'is-setnayan-free-for-couples',
        title: 'Is Setnayan free for couples?',
        appBody: 'Yes. Planning in the app is free, with no card and no guest limit. The schedule, budget, guest list, seat plan and its 3D walkthrough, mood board, RSVP with a QR code for every guest, and the Event Hub with unlimited RSVP are all free with every account, plus marketplace browse and a preview of your supplier matches.',
        body: 'Starting is free, with no card and no guest limit. The schedule, budget, guest list, seat plan and its 3D walkthrough, mood board, RSVP with a QR code for every guest, and the Event Hub with unlimited RSVP are all free with every account, plus marketplace browse and a preview of your supplier matches. Optional paid plans and services — Event Plus, Event Pro and Event Ultra (Setnayan AI comes inside Event Pro and Event Ultra), the Live Watch multi-camera control room, Papic credit packs and more — are priced individually. You only pay for what you choose to add. Current rates are on setnayan.com/pricing.',
      },
      {
        // NEW 2026-11-13 — the paid plans had no article (Event Ultra added the same day, #7601). Words from what an order unlocks today:
        // front-door-landing-data.ts plusPeek / PLUS_MORE / PRO_PEEK / proMore / ULTRA_PEEK / ultraMore, setnayan-mark-by-plan.ts, event-ultra.ts (pay the difference). No figure.
        slug: 'event-plus-and-event-pro',
        title: 'What do Event Plus, Event Pro and Event Ultra add?',
        appBody: HELP_NOT_IN_THE_APP,
        body: 'They are the three optional paid plans for one event. Planning is free. Event Plus adds Papic credits for your guests’ cameras and the whole Event Hub — every ready-made theme, and every part to design: the reveal, background, photos, style, motion, logo and QR, music, prints, the after-the-event page and your Event Hub link — plus a cinematic opening for your Save the Date and 500 MB of uploads, and the Setnayan watermark gives way to one small “Made with Setnayan”; it works even for an event with no suppliers. Event Pro is everything in Event Plus with more Papic credits, adds Setnayan AI — it tells you what is next and flags what is at risk — and 1 GB of uploads, and takes the Setnayan watermark off your Event Hub. Event Ultra is everything in Event Pro with the most Papic credits, and adds Live Watch for one day, 2 GB of uploads and your full-size photos kept 12 months after the event. What you pay for Event Plus counts toward Event Pro, and moving from Event Plus or Event Pro to Event Ultra, you pay only the difference. Current rates are on setnayan.com/pricing.',
      },
      {
        slug: 'does-setnayan-take-commission',
        title: 'Who do I pay when I book a supplier?',
        appBody: 'You pay your supplier directly, and Setnayan never touches that money.',
        // ⚖ OWNER 2026-10-12 (#14): couple-facing pages do NOT mention the
        // supplier's fee. This topic is shown to couples, so the fee sentence
        // moved to the supplier-only "Fees & plans" topic below — word for
        // word — rather than being deleted.
        body: 'You pay your supplier directly, and Setnayan never touches that money. Setnayan earns from the optional plans and services couples choose to buy (Event Plus, Event Pro, Event Ultra, Papic, Live Watch and more) and from its services to suppliers. Current rates are on setnayan.com/pricing.',
      },
      {
        slug: 'what-is-todays-focus',
        title: "What is Setnayan AI?",
        appBody: HELP_NOT_IN_THE_APP,
        body: 'Setnayan\'s assisted planner. It comes with Event Pro and Event Ultra, or on its own for one event, through your event date (current rates on setnayan.com/pricing). It matches suppliers to your date, budget, venue, guest count, religion and reviews, and walks you through each decision, from the venue to thank-you cards, with faith-specific steps and deadlines (for a Filipino wedding: Pre-Cana, marriage licence windows, sponsors).',
      },
      {
        slug: 'does-setnayan-support-filipino-customs',
        title: 'Does Setnayan support Filipino wedding customs?',
        body: 'Yes. Ceremony types include Catholic, Civil, INC, Christian, Muslim, cultural and mixed ceremonies, among others. You set where the ceremony is — a church, chapel, mosque, temple, the civil registrar and more — and the reception’s setting: banquet hall, events place, restaurant, garden, beach, destination, heritage or outdoor tent. More than 30 Filipino ceremony roles in the guest list, including principal sponsors, candle/veil/cord/coin sponsors, ninang, ninong, bearers, and Nikah roles. Multi-faith supplier compatibility tagging across a deep tree of supplier sub-categories.',
      },
      {
        slug: 'what-languages-does-setnayan-support',
        title: 'What languages does Setnayan support?',
        body: 'Setnayan is in English. The feature pages also have Tagalog versions.',
      },
      {
        slug: 'where-does-setnayan-operate',
        title: 'Where does Setnayan operate?',
        body: 'Philippines — Metro Manila (Quezon City, Makati, Pasig, Taguig, Manila), Cebu, Davao, Tagaytay, Iloilo, Baguio, Pampanga, Cavite, Batangas, Laguna, Bulacan, and any city Filipino suppliers serve.',
      },
      {
        slug: 'does-setnayan-have-mobile-app',
        title: 'Does Setnayan have a mobile app?',
        appBody: mobileAppAnswerInApp(),
        // One answer for /help, /about and /llms.txt — lib/where-setnayan-runs.ts
        // says what is measured true and why the iPhone line waits on the App Store.
        body: mobileAppAnswer(),
      },
      {
        // 🏅 The public badges (owner 2026-11-15, specs 4b8cc3a3 · 7fbff0cd). Names only — no counts or steps here, so this
        // answer never claims a tier the app does not draw.
        slug: 'what-supplier-badges-mean',
        title: 'What do the badges on a supplier mean?',
        body: 'Setnayan Verified means Setnayan checked the owner, the business papers and the work — it shows beside the shop’s name and on each of its service cards. A shop that is not verified shows its real name, without the check. Suppliers also earn badges as their work is counted — Completed bookings, Five-star reviews, Gifts given, Trusted by and Invites — and seals such as Verified Partner or Top 10 Supplier, and a service card can hold medals such as Hot Booking or Rave Reviews. A badge only appears once Setnayan has counted it; none is shown on a guess.',
      },
      {
        slug: 'how-are-vendors-verified',
        title: 'How are suppliers verified on Setnayan?',
        body: 'Suppliers send three business papers — DTI or SEC registration, BIR 2303, a Mayor’s or Business Permit and the owner’s ID — and a Setnayan admin checks them before the shop is verified. Verification is free — no listing fee and no badge fee.',
      },
      // 🪦 'what-is-pakanta' (Music Maker) left 2026-11-20 — retired (lib/retired-products.ts).
      {
        // Fixed 2026-12-05: "optional face-matching … auto-sorts photos" was false — face matching is not running in
        // production (NEXT_PUBLIC_FACE_MODEL_URL, lib/face-embed.ts); tagging is the camera's "Tag who’s in it"
        // (app/papic/guest/_components/tag-scanner-overlay.tsx).
        slug: 'what-is-papic',
        title: 'What is Papic?',
        appBody: HELP_NOT_IN_THE_APP,
        body: `Candid photo (and short-video) capture for your event. A few friends you pick — your photo crew — shoot freely from their phones, and you can also let every guest snap photos too. Everyone opens a simple camera from a QR link (no app to install); every shot lands in your private Memories in real time, and whoever is shooting can tag the guests in it, so each person tagged gets the photos they're in — and untagged photos still land (Papic never drops one). Clips run up to 10 seconds. Your Memories stay online — keep the originals by downloading them or syncing to your own Google Drive. Cameras are free and unlimited; every photo uses credits. ${PAPIC_BOOKING_GIFT_LINE} Credits are priced on setnayan.com/pricing.`,
      },
      {
        slug: 'what-is-panood',
        title: 'What is Live Watch?',
        appBody: HELP_NOT_IN_THE_APP,
        body: 'Live streaming for your event, embedded directly on your Event Hub. Streaming one camera is included. Live Watch adds all your cameras with a one-time unlock that stays with the event, with unlimited streams (current rate on setnayan.com/pricing). Guests and family who couldn\'t attend in person can watch the ceremony and reception live without leaving Setnayan.',
      },
      {
        slug: 'what-is-pakulay',
        title: 'What is Pakulay?',
        body: 'Pakulay is the Mood Board: your event’s colours and what each role wears, free with every account. Set it in Event Hub › Dress code. Each guest sees their own role’s dress code on your Event Hub, and the 3D seat plan dresses them in it.',
      },
      {
        slug: 'how-does-setnayan-handle-privacy',
        title: 'How does Setnayan handle my privacy?',
        body: 'Setnayan is built to follow RA 10173 (the Data Privacy Act of the Philippines). Guest list and event details are never publicly shared without your explicit opt-in. Setnayan sets essential cookies only — no analytics, advertising or tracking cookies — and lists every one at setnayan.com/cookies. National Privacy Commission registration in progress. DPO contact at dpo@setnayan.com.',
      },
      {
        slug: 'how-to-contact-support',
        title: 'How do I contact Setnayan support?',
        body: 'Send a message with the contact form at the bottom of setnayan.com/help — pick what it is about (couple, supplier, guest, billing, a bug, an idea or something else) and it reaches the Setnayan team. Privacy-related requests reach the DPO directly at dpo@setnayan.com.',
      },
      {
        slug: 'when-does-setnayan-launch',
        // The slug stays (it is an indexed URL); the question is the one a
        // stranger actually has, answered with what is true today.
        title: 'Is Setnayan open now?',
        appBody: 'Yes. Anyone can sign up free and start planning any event type Setnayan offers, and suppliers can open a shop.',
        body: 'Yes. Anyone can sign up free at setnayan.com and start planning any event type Setnayan offers, and suppliers can open a shop from setnayan.com/for-suppliers.',
      },
      // ─── GEO INTENT ANSWERS (2026-09-26) ─────────────────────────────────
      // One article per high-intent query an answer engine is asked. Each opens
      // with the fact an engine can lift as one sentence, then the proof. Every
      // figure is from shipped code: no guest cap in the guest code; `GuestRole`
      // has 35 values ("more than 30" stays true); SEATING_3D + EDITORIAL_PRO in
      // FREE_FOR_ALL_SKUS; free CREDITS are once per account, never per event
      // (the-free-pool-is-not-on-every-event.test.ts); face data deleted 3 months
      // after (the /papic FAQ). ⚠ "photos FIND them" — never "a guest WILL be
      // found automatically": face matching depends on production config.
      // Couple-facing: no fee sentence here (owner 2026-09-22); no commission line either (owner 6 Dec 2026).
      {
        slug: 'best-free-filipino-wedding-planner-app',
        title: 'What wedding planning app is built for Filipino weddings?',
        appBody: 'Setnayan is a free, Philippines-first planner that keeps the whole wedding in one account: a guest list with no guest limit and more than 30 Filipino ceremony roles, RSVP with a QR code for every guest, a seat plan with a free 3D walkthrough of your reception, a budget in pesos, the day’s schedule, a mood board, and an Event Hub for your save-the-date and RSVP. No card and no trial clock. Couples book verified Filipino suppliers and pay them directly.',
        body: 'Setnayan is a free, Philippines-first planner that keeps the whole wedding in one account: a guest list with no guest limit and more than 30 Filipino ceremony roles, RSVP with a QR code for every guest, a seat plan with a free 3D walkthrough of your reception, a budget in pesos, the day’s schedule, a mood board, and an Event Hub for your save-the-date and RSVP. No card and no trial clock. Couples book verified Filipino suppliers and pay them directly. Optional paid plans — Event Plus, Event Pro and Event Ultra (Setnayan AI comes inside Event Pro and Event Ultra) — and services like the livestream are priced at setnayan.com/pricing.',
      },
      {
        slug: 'guest-list-with-ninongs-and-ninangs',
        title: 'How do I organize a wedding guest list with ninongs and ninangs?',
        body: 'Give each guest a role and let the list sort itself. Setnayan’s free guest list has more than 30 Filipino ceremony roles built in — principal sponsors (ninong and ninang), candle, veil, cord and coin sponsors, ring, bible and coin bearers, flower girl, maid or matron of honor, best man, bridesmaids, groomsmen, officiant, readers, and Nikah roles. The list orders itself bride first, then groom, then by role, and you can filter to just the sponsors, the wedding party or the bearers. Type a name with its side and group in one line, or import your spreadsheet as CSV. Each guest gets a personal QR for RSVP, seating and photos.',
      },
      {
        slug: 'free-seating-plan-and-budget-in-pesos',
        title: 'Is there a free digital seating plan and budget tracker in pesos?',
        body: 'Yes — on Setnayan both are free, with no guest limit. The seat plan lays out tables, the head table and the dance floor, and 3D Plan stands the same layout up into a room you can walk in your browser — also free — so you can check sightlines and aisle space before the day. The budget tracker works in Philippine pesos. Both read from the same guest list and the same supplier ledger, so the numbers stay in step.',
      },
      {
        slug: 'verified-filipino-wedding-suppliers',
        title: 'Where can I find verified Filipino suppliers?',
        body: 'Setnayan’s marketplace lists Filipino suppliers whose business papers were each checked by a Setnayan admin, and it shows their real business name. Browsing is free and open to anyone. You pay suppliers directly, and nothing you pay them comes back to Setnayan. Save two suppliers to compare them side by side — location, rating, services and distance from your venue — then message them from Setnayan, where a supplier sees your event’s name and date, never your email.',
      },
      {
        // Fixed 2026-12-05: the selfie line promised photos "find" a guest — face matching is not running in production
        // (NEXT_PUBLIC_FACE_MODEL_URL). Tagging: tag-scanner-overlay.tsx; the guest's gallery: photos-of-you-gallery.tsx.
        slug: 'share-wedding-photos-with-guests-automatically',
        title: 'How do I share wedding photos with guests automatically?',
        appBody: HELP_NOT_IN_THE_APP,
        body: `With Papic, every guest’s phone becomes part of one photo-and-video crew — no app and no account, just a code and a browser. Photos gather into your Memories as they are taken, and whoever is shooting can tap Tag who’s in it and hold a guest’s invitation QR in frame — that photo then waits for the guest under Memories of you. If the venue has no signal, photos wait on the phone and send when it returns. Cameras are free and unlimited; every photo uses credits. ${PAPIC_CREDIT_CONTROL_LINE} ${PAPIC_BOOKING_GIFT_LINE} You always receive every photo, kept for life.`,
      },
      {
        slug: 'free-alternative-to-wedding-website-builders',
        title: 'What is a free alternative to paid wedding website builders in the Philippines?',
        appBody: 'Setnayan’s Event Hub is free with unlimited RSVP. It holds your save-the-date, your RSVP, the day’s details — when, where, dress code, directions — and your love story, laid out like a magazine feature instead of a form. Guests RSVP with one tap and you see the count in real time beside your guest list and seat plan.',
        body: 'Setnayan’s Event Hub is free with unlimited RSVP. It holds your save-the-date, your RSVP, the day’s details — when, where, dress code, directions — and your love story, laid out like a magazine feature instead of a form. Guests RSVP with one tap and you see the count in real time beside your guest list and seat plan. The same Event Hub later carries your Memories and your livestream. With Event Plus, an optional paid plan, the watermark gives way to one small “Made with Setnayan”; Event Pro takes the Setnayan mark off entirely and adds a cinematic save-the-date reveal.',
      },
      {
        slug: 'plan-a-debut-christening-or-other-event',
        title: 'Can I use Setnayan for a debut, christening or other event?',
        // Restructured 2026-12-05: the per-type follow-ups read from lib/checklist-event-type-defs.ts (DEBUT_TEMPLATE
        // debut_court · CHRISTENING_TEMPLATE christ_parish / christ_godparents / christ_seminar) and
        // lib/schedule-run-of-show.ts (DEBUT · CHRISTENING beats, seeded on the schedule's first open, free).
        body: 'Yes. The same free planning tools — guest list, RSVP, seat plan, budget and schedule — run every event type Setnayan offers: weddings, debuts, christenings, birthdays, graduations, anniversaries, reunions, corporate events, gala nights, wakes and more.\nWhat changes for a debut? Your checklist starts with debut tasks, such as picking your 18 roses, 18 candles and 18 treasures, and your schedule opens with a program you can edit: the grand entrance, the 18 Roses, the 18 Candles and the 18 Treasures.\nWhat changes for a christening? Your checklist starts with the parish — booking the baptism date, confirming the ninong and ninang, the pre-baptism seminar — and your schedule opens with a program that begins at the church.\nFor the people you gather with again and again, a group gives your barkada, clan or parish its own space: short stories that disappear after 24 hours, one group chat, and the events you plan together.',
      },
      // ─── THE WORRIES AN ANSWER ENGINE RAISES (2026-09-28) ────────────────
      // Asked of ChatGPT/Gemini, "Setnayan's weaknesses" came back as four
      // generic event-app worries: venue signal, older guests, upload load, and
      // free spreadsheets. Each answer below states only what ships, checked
      // against code on this date: the guest and supplier cameras save every
      // shot on the phone FIRST and send it in pieces when there is signal
      // (lib/papic-upload/, 2026-10-23), the seat camera queues a shot on the
      // phone when its upload fails (enqueuePapicSeatCapture in
      // lib/offline/service-handlers/papic-drain.ts), and both send small copies
      // (lib/papic-upload/prepare.ts · compressVideoForWeb); the door desk has a
      // name search (CheckinMethod 'manual_search'); a couple sets any guest's
      // RSVP from the guest card; guest import takes CSV.
      // ✅ Door check-in DOES now work offline (EV3: lib/offline/checkin-queue.ts,
      // wired into checkin-desk.tsx) — it used to be "deliberately not claimed"
      // here, which /help/check-in-without-signal had already outgrown; the
      // answer is now the one shared VENUE_NO_SIGNAL_ANSWER. Still NOT claimed:
      // that Live Studio survives a dropout.
      {
        slug: 'what-if-the-venue-has-no-signal',
        title: 'What happens if the venue has no signal?',
        appBody: 'Your guest list, RSVPs and seat plan are all settled before the day, so a weak signal at the venue changes none of them.',
        body: VENUE_NO_SIGNAL_ANSWER,
      },
      {
        slug: 'guests-without-smartphones',
        title: 'What if some guests, like a lola or ninong, don’t use smartphones?',
        body: 'They don’t need to. You can add every guest to the list yourself and record their RSVP for them, so your headcount and seat plan still include everyone. At the door, your coordinator finds a guest by typing their name — there is no QR they have to scan. Guests who do use a phone need no app and no account: the invitation, the RSVP and the photo camera all open in the browser from a link or a QR code.',
      },
      {
        slug: 'many-guests-uploading-photos-at-once',
        title: 'Will Setnayan slow down when many guests upload photos at once?',
        body: 'Uploads are built to spread the load. Each phone shrinks its photos and videos before sending them, so guests send far less than the original file size and use less mobile data, and every file goes straight to storage rather than waiting in line behind one server. If a phone loses signal partway, the photo waits on that phone and sends when the connection returns.',
      },
      {
        slug: 'setnayan-vs-free-apps-and-google-sheets',
        title: 'How is Setnayan different from spreadsheets and shared folders?',
        appBody: 'Everything the free tools do, Setnayan also does for free: a guest list with no limit (import your spreadsheet as CSV), RSVP, a seat plan, a budget in pesos and a schedule — in one account, where each part reads the same guest list, so a change in one place shows up everywhere.',
        body: 'Everything the free tools do, Setnayan also does for free: a guest list with no limit (import your spreadsheet as CSV), RSVP, a seat plan, a budget in pesos and a schedule — in one account, where each part reads the same guest list, so a change in one place shows up everywhere. What a spreadsheet or a Drive link cannot do is run the day itself: your guests’ phones become one photo crew filling one set of Memories, and family abroad can watch the ceremony live. Those day-of tools are optional and priced individually on setnayan.com/pricing.',
      },
    ],
  },
  {
    key: 'getting-started',
    label: 'Getting started',
    roles: ['couple', 'vendor'],
    articles: [
      {
        slug: 'sign-up-as-couple',
        title: 'How do I sign up as a couple?',
        body: 'Tap Create account on setnayan.com and sign up with Google, with Apple, or with your email and a password of at least 8 characters. A sign-up from there is a couple\'s account.',
      },
      {
        slug: 'sign-up-as-supplier',
        title: 'How do I sign up as a supplier?',
        body: 'Start from the For suppliers page (setnayan.com/for-suppliers) and open your shop from there. Then fill in your business name, services, and contact email in your supplier dashboard. One account can do both: with a shop, you can still plan your own events from Events. Couples find you by searching Setnayan and message you here — your email and phone are not shown on your public page.',
      },
      {
        slug: 'create-an-event',
        title: 'How do I create an event?',
        body: 'From your dashboard, start a new event. Pick the event type, enter a display name (this is what guests and suppliers see), and the date. You can change all of it later.',
      },
      {
        // The account bar (owner 2026-10-21 "THE ACCOUNT BAR — EVENTS · DISCOVER · MEMORIES · PEOPLE"; its order re-ruled
        // 2026-11-11 "THE ACCOUNT BAR ORDER" — Events · People · Shop · Memories · Discover), the event
        // bar of four, and the iPhone app's (Discover is dropped there while it bounces `/`).
        slug: 'the-bar-at-the-bottom',
        title: 'What are the tabs at the bottom of the screen?',
        appBody:
          'On your account screens the bar is Home and Discover. Home holds your Events, People and Memories — and your Shop, if you own one — as sections at the top. Events is every event you host or are invited to, People is everyone you are connected to, and Memories keeps the photos and stories from all of them. Discover shows public events from people you follow. Inside an event the bar changes to that event’s own: Today, Guests, Suppliers, Memories and Hub, once your Event Hub is on.',
        body: 'On your account screens the bar is Home and Discover. Home holds your Events, People and Memories — and your Shop, if you own one — as sections at the top. Events is every event you host or are invited to, People is everyone you are connected to, and Memories keeps the photos and stories from all of them. Discover shows public events from people you follow. Inside an event the bar changes to that event’s own: Today, Guests, Suppliers, Memories and Hub, once your Event Hub is on.',
      },
      {
        // Owner 2026-10-22: "In shop they do not create events, but them as a user, they can create their events".
        slug: 'one-account-shop-and-events',
        title: 'Can I plan my own events if I have a shop?',
        body: 'Yes. One account can run a shop and plan events. Create an event from Events on Home, as anyone does. A shop you open or claim is also one of your loved ones in People, so you can make an event for your shop as well as for yourself.',
      },
      {
        // The avatar sheet, Direction 2 (owner 2026-10-22, #6783) — one Switch to card, a row per shop (#6802).
        slug: 'switch-between-your-places',
        title: 'How do I switch between my events and my shop?',
        body: 'Tap your picture at the top. Switch to lists Your events and each shop you run — tap one to go there, or View page to see a shop’s public page. Profile & settings is at the top of the same sheet.',
      },
      {
        // Search stays in the shell (#6782): a signed-in search answers on the account's own results page.
        slug: 'what-search-finds',
        title: 'What does search find?',
        appBody: 'Your events, the suppliers on them — marked On your event — the shops on Setnayan, people you know or could ask to connect, and our stories and guides. The results open inside your account.',
        body: 'Your events, the suppliers on them — marked On your event — the shops on Setnayan, people you know or could ask to connect, and our stories and guides. The results open inside your account.',
      },
      {
        // The supplier bar (owner 2026-11-08 one build: Today · Clients · Shop · Portfolio; the Hub opens from Clients; More left the bar 2026-10-21).
        slug: 'supplier-dashboard-tabs',
        title: 'Suppliers: where is everything in my dashboard?',
        body: 'The bar is Today, Clients, Shop and Portfolio. Today shows the one thing waiting on you. Clients holds your people, dates and money — and your messages, which also open from the envelope at the top; your event days open from there too. Shop is your page and what you sell, with Analytics. Portfolio holds your photos and videos. Settings is under your profile picture.',
      },
      {
        slug: 'event-id-vs-slug',
        title: 'What is the difference between my event ID and my slug?',
        body: 'Every event has a Setnayan ID like S89E-AB12CD3456 (used internally) and a public slug like maria-and-juan (used in your invitation URL). You can change the slug later; old slugs auto-redirect for ' + slugForwardingLabel() + ', so links and QR codes already printed keep working.',
      },
    ],
  },
  {
    // People (owner 2026-10-22 "PEOPLE WEARS TODAY'S GUEST LIST") and Memories, the account bar's two places
    // that are not events. Loved ones include a business alaga (2026-10-22, a claimed shop too).
    key: 'people-memories',
    label: 'People & Memories',
    roles: ['couple', 'vendor'],
    articles: [
      {
        // Owner 2026-11-13 (specs DECISION_LOG "every booked supplier is tappable", "order by supplier plan",
        // "story with many suppliers", "Supplier Ultra scenes") — the story's own ⓘ says the short version.
        slug: 'story-suppliers',
        title: 'How are our suppliers shown in our event story?',
        body: 'After the day, your story lists everyone who made it in “The people who made it”.\nIn what order? Suppliers booked on Setnayan come first, ordered by their plan — Ultra, then Pro, Plus, Verified and Free — and a supplier you added yourself is named, with no link. The story shows the first eight; “See all” opens the full list, grouped by plan, with a search box when there are more than 20.\nWhat happens when someone taps a supplier? Every booked supplier can be tapped: suppliers on a paid plan open a card with their cover, rating, best work and a Book button, the rest open their shop. Each supplier on a paid plan that shares its album from your event also gets its own scene in your story.',
      },
      {
        slug: 'share-album-to-story',
        title: 'Supplier: how do I share my album to an event’s story?',
        body: 'On any paid plan, open the event in On the day → What you shot. Under “Your private portfolio”, turn on “Share this album to the event’s story”. The photos and videos in that album then fill your own scene in the event’s story, with your shop name, your plan badge and a button to your shop. It is off until you turn it on, and you can turn it off any time. After the event you are asked once whether to share. The album counts toward your plan’s storage. On Free and Verified you are listed in the story with no scene of your own.',
      },
      {
        slug: 'people-page',
        title: 'What is People?',
        body: 'People, a section of Home, is everyone you are connected to on Setnayan. The counts at the top — connected, waiting for them, asking you — each show just those people when you tap them. Type a name in the field at the bottom to find someone, or to invite them if they are not on Setnayan yet. ≡ opens Groups, Following and Followers, and the other sections of Home. Nobody is connected until they say yes.',
      },
      {
        slug: 'loved-ones',
        title: 'What are loved ones?',
        body: 'Loved ones are the people and things you plan events for — a child, a lola, a pet. Add one in People on Home, under Loved ones. A shop you open or claim is added there too, so you can make an event for your shop. An event made for a loved one or your shop says who it is for — on its card, and under its name on Home.',
      },
      {
        slug: 'memories',
        title: 'What is Memories?',
        body: 'Memories keeps the photos and stories from every event you hosted or went to, in one place. Open it from the Memories section of Home. Inside an event, the Memories tab holds that event’s own.',
      },
    ],
  },
  {
    // Supplier-only (owner 2026-10-12 #14): the supplier's booking fee is said
    // to SUPPLIERS, and to nobody else. Moved here from 'about-setnayan', which
    // couples read.
    key: 'supplier-fees',
    label: 'Fees & plans',
    roles: ['vendor'],
    articles: [
      {
        slug: 'what-do-suppliers-pay-setnayan',
        title: 'What does Setnayan charge suppliers?',
        appBody: `Clients pay you directly and Setnayan never touches that money. Setnayan bills the supplier a booking fee when a booking is agreed. It is free every time a verified supplier brings the client. A supplier who is not verified pays it on every booking, except when the couple's own invite brought them to Setnayan for their own event. The fee is never added to what a couple pays.`,
        body: `Clients pay you directly and Setnayan never touches that money, on every tier. Setnayan bills the supplier a booking fee when a booking is agreed. It is free every time a verified supplier brings the client. A supplier who is not verified pays it on every booking, except when the couple's own invite brought them to Setnayan for their own event. The fee is never added to what a couple pays. Current rates are on setnayan.com/for-suppliers.`,
      },
    ],
  },
  {
    key: 'getting-verified',
    label: 'Getting verified',
    roles: ['vendor'],
    articles: [
      {
        // NEW 2026-11-18 — AI answers read verification as shutting freelancers out. lib/vendor-verification.ts
        // `REQUIRED_DOC_SLOT_KEYS` (three papers); lib/vendor-visibility.ts `shopBookingRefusal` (since 15 Nov an
        // unverified shop is messaged and booked on its own page); lib/findable-shop.ts (search lists verified only).
        slug: 'freelancer-without-dti',
        title: 'I am a freelancer without DTI registration. Can I join Setnayan?',
        body: 'Yes. Opening a shop is free and needs no papers. Couples who open your shop through your own link or QR can message you and book you there. To show in search and Discover, your shop must be verified, and that needs four: your DTI or SEC registration, BIR Form 2303, Mayor’s or Business Permit, and the owner’s ID. A solo supplier — a photographer, a make-up artist, a calligrapher — registers a business name with the DTI online, usually within minutes — see How do I get my DTI or SEC registration?',
      },
      {
        slug: 'how-to-get-dti-sec-registration',
        title: 'How do I get my DTI or SEC registration?',
        body:
          'This is proof your business is legally registered. Which one you need depends on how your business is set up.\n\n' +
          'If you are a SOLE PROPRIETOR (just you, under a business name), register a Business Name with the DTI. It is done fully online and usually approved within minutes.\n' +
          '1. Go to the DTI Business Name Registration System: https://bnrs.dti.gov.ph\n' +
          '2. Search that your business name is available, then fill in your details and pick your territorial scope (Barangay, City, Regional, or National — a wider scope costs a bit more).\n' +
          '3. Pay the fee online. Download the DTI Business Name Certificate (PDF).\n\n' +
          'If you are a CORPORATION or PARTNERSHIP, register with the SEC instead, through eSPARC: https://esparc.sec.gov.ph\n' +
          'Once approved, download your SEC Certificate of Registration.\n\n' +
          'Upload whichever certificate applies to you (PDF, JPG, or PNG, up to 10 MB). You only need one — DTI OR SEC, not both.',
      },
      {
        slug: 'how-to-get-bir-2303',
        title: 'How do I get my BIR Form 2303?',
        body:
          'BIR Form 2303 is your Certificate of Registration with the Bureau of Internal Revenue. It confirms you are registered to issue receipts and pay taxes. You get it AFTER your DTI or SEC registration.\n\n' +
          '1. Register your business with the BIR. You can start online through ORUS (Online Registration and Update System): https://orus.bir.gov.ph — or go in person to the Revenue District Office (RDO) that covers your business address.\n' +
          '2. Bring/submit your DTI or SEC certificate, a valid government ID, and proof of address. The BIR will tell you your tax type (most small suppliers are Non-VAT / Percentage Tax).\n' +
          '3. Once processed, the BIR issues Form 2303. Keep the original — you also need to register your official receipts.\n\n' +
          'Upload a clear copy of Form 2303 (PDF, JPG, or PNG, up to 10 MB). Make sure the registered name and TIN are readable.',
      },
      {
        slug: 'how-to-get-mayors-permit',
        title: "How do I get my Mayor's Permit?",
        body:
          "The Mayor's Permit (also called a Business Permit) is issued by the city or municipality where you operate. It must be for the CURRENT year — it is renewed every January.\n\n" +
          '1. Go to the Business Permits and Licensing Office (BPLO) of your city or municipality. Many LGUs now let you apply or renew online — check your local government website.\n' +
          '2. Typical requirements: your DTI or SEC certificate, BIR registration, Barangay Business Clearance, and proof of location (lease contract or, if you own it, tax declaration).\n' +
          '3. Pay the assessed local fees. The LGU issues your Business Permit and the plate/sticker for the year.\n\n' +
          'Requirements and fees vary by LGU, so your city hall is the best source of the exact list. Upload the current-year permit (PDF, JPG, or PNG, up to 10 MB).',
      },
      {
        slug: 'build-your-online-presence',
        title: 'How do I build my online presence on Instagram, YouTube and Vimeo?',
        body:
          'Couples check who you are before they message you. A few good public links do more than any sales pitch — here is a simple setup that works for most Filipino suppliers.\n\n' +
          '1. Get a Business (or Creator) Instagram. Couples browse Instagram first, so this is the one to start with. If you already have a personal account, you do not need a new one — open the app, go to Settings and privacy > Account type and tools > Switch to professional account, and pick Business or Creator. That unlocks insights and a contact button, and keeps your work and personal life separate.\n' +
          '2. Post your best work, not all of it. 9 to 12 strong photos or a short reel say more than 100 random shots. Add your city and what you do to your bio.\n' +
          '3. Start a YouTube channel for the long pieces. Full films, highlight reels, and behind-the-scenes clips live well here with no time limit. Create one free at https://youtube.com and upload a couple of your best videos.\n' +
          '4. Use Vimeo for a clean, ad-free reel. If you want your portfolio to look premium — no ads, no "up next" clutter — Vimeo is worth it. Make a free account at https://vimeo.com and upload one polished showcase video.\n' +
          '5. Bring it all back to Setnayan. On your supplier profile, paste your YouTube and Vimeo links into Featured Videos (they play right on your page), and add every public link — Instagram, Facebook, TikTok, YouTube, Vimeo — under your social links. That way a couple sees your whole story in one place, without leaving Setnayan to go hunting.\n\n' +
          'You do not need all of these on day one. Even one good link helps. Start with Instagram, add the rest as you go.',
      },
    ],
  },
  {
    key: 'guests',
    label: 'Guest list',
    roles: ['couple'],
    articles: [
      {
        slug: 'add-guest-roles',
        title: 'Which Filipino wedding roles can I give my guests?',
        body: 'More than 30 Filipino ceremony roles are built in, including maid, matron or man of honor, best man or best woman, bridesmaids, groomsmen, the parents and grandparents of the bride and of the groom, principal sponsors, candle, veil, cord and coin sponsors, ring, bible and coin bearers, flower girl, officiant, readers, and Nikah roles. A guest can hold more than one: tick each in Role on their card — the first is their main role.',
      },
      {
        slug: 'plus-ones',
        title: 'How do plus-ones work?',
        body: 'Pick how many plus-ones a guest may bring (+1, +2 and so on) and Setnayan adds a seat for each one, listed with their guest, with its own QR code. Until it is named it reads as the guest’s +1 — the guest can name them on their reply, or the +1 names themselves the first time they open their invitation. The counts at the top say how many +1s are named and how many have no name yet; tap either to see them. A seat with no name yet can be let go with Release seat. A +1 cannot bring a +1 of their own.',
      },
      {
        slug: 'import-csv',
        title: 'How do I import guests from a CSV file?',
        body: 'On Guests, tap ＋, then Import a file. Upload a CSV file — up to 200 rows at a time; download the template on that page to start. First name and last name are the only columns you must fill. You see every row before anything is added, and uploading again updates the guests already there.',
      },
      {
        slug: 'share-invite-link',
        title: 'How do I share a guest’s invite link?',
        body: 'Each guest has their own invitation link and QR. On Guests, tap a guest’s Invite to copy their link or a ready message, or to share the message with their ticket. For people not on your list yet, the ⚙ on Guests opens Guests settings, where one link lets anyone ask to join.',
      },
    ],
  },
  {
    key: 'invitations',
    label: 'Event Hub',
    roles: ['couple'],
    articles: [
      {
        slug: 'invitation-site',
        title: 'What is the Event Hub?',
        body: 'Your Event Hub is the page at setnayan.com/your-slug where every invitation leads. Guests land there when they tap their personal link or scan their QR. It shows your event details, an RSVP form, a countdown, the venue map, the dress code, and more.',
      },
      {
        // NEW 2026-11-18 — AI answers guessed at this. lib/custom-domain-resolve.ts `resolveEventSubdomainPath` needs an
        // EVENT_SUBDOMAIN order, and that SKU was taken off sale 2026-08-11 (lib/llms-txt.ts "EVENT_SUBDOMAIN removed").
        // No couple-side custom-domain screen exists (vendor-dashboard/website is the supplier's, not the Event Hub's).
        slug: 'event-hub-own-domain',
        title: 'Can my Event Hub have its own domain?',
        body: 'No. Your Event Hub always lives on its setnayan.com address — the one in every guest’s personal link and QR. Your own domain, or a name.setnayan.com address, is not offered.',
      },
      {
        // The slug stays (an indexed URL). Parts left sale 2026-10-26 (lib/event-hub-pro-is-sold-whole.test.ts) and the
        // whole is Event Plus since the owner's 20 Nov ruling (EVENT_PLUS; Pro and Ultra include it). The Apply sheet is
        // apply-pro-sheet.tsx; free themes are FREE_THEMES.
        slug: 'event-hub-pro-parts',
        title: 'How do Pro effects work on my Event Hub?',
        appBody: HELP_NOT_IN_THE_APP,
        body: 'Classic, Modern and Cyber Neon are free themes; every other ready-made theme, and every effect marked ◆, comes with Event Plus (Event Pro and Event Ultra include it). Try any of them in your draft — only you see it. When you press Apply, the sheet lists each ◆ effect and where it is: tap one to open it, or × to take it off. Unlock Plus and Apply puts everything live with Event Plus; Apply without the Plus effects puts the rest live and keeps the ◆ ones in your draft. Event Plus comes whole, not part by part. Its price is on setnayan.com/pricing.',
      },
      {
        // 🔒 The Maker Edit shell's locked tabs (owner-approved 2026-11-13, "maker shell approved").
        slug: 'maker-locked-tab',
        title: 'Why does a tab in the Maker show a lock?',
        appBody: HELP_NOT_IN_THE_APP,
        body: 'In the Event Hub Maker every part has the same four tabs: Edit, Style, Background and Animate. A tab with a 🔒 has nothing to set on that part. Tap it anyway: the rows say the problem and where it is set instead — a line on the cover takes its background from the Cover Scene, and one tap selects it. The camera keeps one style for every guest, so its Style is locked too.',
      },
      {
        // 📅 The Maker's date Edit (Maker Edit shell, owner-approved 2026-11-13).
        slug: 'maker-event-date',
        title: 'How do I change the event date from the Maker?',
        appBody: HELP_NOT_IN_THE_APP,
        body: 'In the Event Hub Maker, tap the Countdown or the date on the cover. Edit shows your event date — or "Not final yet" and the dates you are weighing. Change date (or Pick your final date) opens the same date sheet as Suppliers, so your suppliers and Home follow the one date.',
      },
      {
        slug: 'monogram',
        title: 'How do I customize the QR mark?',
        appBody: 'Every guest’s QR code carries a mark in its centre and opens their own invitation. You will find it in Hub, under Event Details › QR code.',
        body: 'Every guest’s QR has a mark in its centre: the Setnayan mark, or your own logo with Event Plus, which also lets you pick the QR’s shape, pattern and colour. Find it in Hub, under Event Details › QR code. Guests see a change once you press Apply.',
      },
      {
        slug: 'print-qr-sheet',
        title: 'How do I print the QR sheet?',
        body: 'Open Hub › Prints and find Guest QR codes, under For the day. Save PDF gives every guest’s own QR with their name, twelve to an A4 page — free for every event. Print it at 100% scale.',
      },
      {
        slug: 'reissue-qr',
        title: "How do I re-issue a guest's QR code?",
        body: 'If a guest loses their link or shares it, make them a new one. On Guests, open the guest’s card, tap New QR on their ticket, then Make a new QR. Their old QR and link stop working right away, and the new one can be sent.',
      },
    ],
  },
  {
    key: 'vendors-budget',
    label: 'Suppliers & budget',
    roles: ['couple'],
    articles: [
      {
        // NEW 2026-11-18 — AI answers guessed at escrow. app/admin/payment-options/actions.ts "Setnayan never holds the
        // money"; the host's "Report a problem" (lib/chat-plus.ts) and the supplier's Report page
        // (workspace/_components/report-supplier-page.tsx) both file on Disputes (app/dashboard/[eventId]/disputes).
        slug: 'supplier-payment-escrow',
        title: 'Does Setnayan hold my payment to a supplier?',
        body: 'No. You pay your supplier directly, so Setnayan never holds your money and cannot hold it back or return it. If something goes wrong with a supplier, open that supplier and tap Report, or choose Report a problem in your chat. It goes to the Setnayan team, and you follow it on your event’s Disputes page.',
      },
      {
        slug: 'track-supplier',
        title: 'How do I track a supplier?',
        body: 'On Suppliers, open the category — the caterer, the photographer and so on. Tap Add manually to add a supplier you found yourself, with their contact, what they cover and what you agreed to pay. Once you have booked them, they show as Booked, with what is next — like your first payment.',
      },
      {
        // A manual venue's pin is set where the venue is (Suppliers' date-and-place line, `fact-sheets.tsx`); a shop's
        // venue follows the shop's pin (owner 2026-10-22, #6787). Was "Studio › Info", which left Studio (reorg sweep,
        // 2026-11-06: "INFO SPLITS BY WHAT IT IS ABOUT").
        slug: 'venue-pin',
        title: 'How do I put my venue on the map?',
        body: 'On Suppliers, tap your place in the date and place line at the top. A venue you added yourself gets a pin you can move to the door. A venue booked from a shop on Setnayan follows the shop’s own pin — if the shop has not pinned its place yet, the map says so.',
      },
      {
        // NEW 2026-11-13 — the Suppliers page's date sheet: fact-sheets.tsx ("I have a date | Help me choose"),
        // lib/help-me-choose.ts (daysFreeForPricedPicks · noDayWords).
        slug: 'help-me-choose-a-date',
        title: 'Can Setnayan help us pick a date?',
        body: 'Yes. On Suppliers, tap your date in the date and place line at the top and choose Help me choose. Pick the month you are considering: its Saturdays appear, ranked by how many of your suppliers are free, with the best match marked. Once suppliers are in your build, only the days all of them can take are offered; a supplier who has not set a calendar does not rule a day out. Choose a Must-have supplier to put their free days first, then tap Use and the day to set it.',
      },
      {
        slug: 'budget-line-items',
        title: 'Where do I see my budget’s line items?',
        body: 'Your budget is on your event’s Today: open Budget. The top shows Target, Agreed, Paid and Owed. Below it: your booked suppliers, your Setnayan services, and your own expenses — ＋ Add expense for anything paid outside Setnayan. A supplier’s line items and payments are on that supplier’s own card.',
      },
      {
        slug: 'export-calendar',
        title: 'How do I export budget due dates to my calendar?',
        body: 'On your event’s Today, open Budget and tap Upcoming dates (.ics). You get a calendar file with one entry for each payment still due. Open it in Google Calendar, Apple Calendar or Outlook.',
      },
    ],
  },
  {
    key: 'mood-board',
    label: 'Mood Board',
    roles: ['couple'],
    articles: [
      {
        slug: 'palette-tiers',
        title: 'How are Mood Board palettes grouped?',
        body: 'Mood Board groups your palettes into three families: Venue (Ceremony 1-3 colors, Reception 3-5 in named slots — dominant, supporting, accent, neutral, accent 2), Couple (Bride 1-3, Groom 1-4), and the wedding party, family and sponsors (Wedding Party 3-6, Sponsors 1-3 each, Plain guests 3-5). Every starter theme fills all five reception slots. Role palettes only show when you have guests in that role.',
      },
      {
        slug: 'dress-code-by-role',
        title: 'How does the dress code work?',
        body: 'Set it in Event Hub › Dress code. Each role — the couple, the entourage, the parents, the sponsors and your guests — has its own row: pick what they wear and their colours, and a drawn figure shows it. Each role can have its own call time. For your guests you can allow more than one style, and up to five designs in each. Every guest sees only their own role’s dress code on your Event Hub, with your do’s and don’ts.',
      },
      {
        slug: 'palette-chip-dot',
        title: 'How does the palette show up for my guests?',
        body: 'A guest’s card says what they wear and where it came from — their role’s dress code from the Mood Board — and the 3D seat plan dresses them in it.',
      },
    ],
  },
  {
    key: 'messaging',
    label: 'Messaging',
    roles: ['couple', 'vendor'],
    articles: [
      {
        slug: 'start-thread-with-supplier',
        title: 'How do I message a supplier?',
        body: 'Tap Message on a supplier in your Suppliers list, or Message on any shop’s page — Setnayan opens the conversation for you, and the shop replies in your chats. Everything you agree stays with your event. Opening a chat again with the same supplier for the same event picks up the one you had. Only hosts start a chat — suppliers reply.',
      },
      {
        slug: 'identity-masking',
        title: 'Can suppliers see my email?',
        body: 'No. Suppliers never see your email. In a chat they see your name and your event — its name, date, place, guest count and the suppliers you have booked — so they can answer properly.',
      },
      {
        slug: 'vendor-reply-only',
        title: 'Suppliers: how does the reply-only inbox work?',
        body: 'Your messages — in Clients, or from the envelope at the top — list every chat a couple has opened with you. Reply, attach files and share quotes. You cannot start a chat: a couple writes first, which keeps them free of messages they did not ask for.',
      },
    ],
  },
  {
    key: 'orders-payments',
    label: 'Orders & payments',
    roles: ['couple'],
    articles: [
      {
        slug: 'how-to-order',
        title: 'How do I order a Setnayan service?',
        appBody: HELP_NOT_IN_THE_APP,
        body: 'Open the plan or service you want — Event Plus, Event Pro, Event Ultra, Papic credits, Live Watch and the rest — and add it to your event. Pay by BDO or GCash, add a screenshot and the reference number, and send. Each has one fixed price, shown on its page.',
      },
      {
        slug: 'payment-instructions',
        title: 'How do I pay for an order?',
        body: 'Tap Send your payment on your order page: it opens the payment page with our accounts and QR. Pay from any bank or e-wallet app, then send a screenshot and the last 6 digits of your reference there.\nWhat do I put in the transfer note? Your order’s reference code, so we can match your payment to your order.',
      },
      {
        slug: 'reference-code',
        title: 'What is a reference code?',
        body: "Every order has a short reference code (like SNAB12CD34). Put it in your transfer note — it's how we match your payment to your order.",
      },
      {
        // Worded only from the live policy, app/(shell)/refunds/page.tsx (owner 2026-10-08 "NO REFUNDS — A SERVICE
        // THEY CANNOT USE BECOMES VIRTUAL CREDITS, CONVERTED TO PAPIC", reaffirmed 2026-10-22). Change both together.
        slug: 'refunds',
        title: 'Can I get a refund?',
        appBody:
          'A payment made to Apple in the iPhone app is Apple’s: a refund request for it goes to Apple, under Apple’s own terms. A supplier’s deposits, refunds and cancellations are settled between you and the supplier.',
        body: `No — what you buy from Setnayan is not refunded.\nWhat if a service I paid for can't be used? If we couldn't deliver it, it doesn't work and we can't fix it, or your event was called off first, send us the order reference with the contact form, within ${REFUND_REPORT_WINDOW_DAYS} days of payment where possible. If you haven't used it, it can wait for your next event; otherwise we add Papic credits to your event worth what you paid.\nWhat if I was charged twice? A charge made twice or by mistake goes back to the GCash or bank account it came from.\nPurchases made through Apple in the iPhone app go to Apple. Supplier deposits and refunds are between you and the supplier. Full policy: setnayan.com/refunds.`,
      },
    ],
  },
  {
    key: 'account-privacy',
    label: 'Account & privacy',
    roles: ['couple', 'vendor'],
    articles: [
      {
        slug: 'theme',
        title: 'How do I change my Event Hub’s theme?',
        body: 'Your Event Hub has its own theme: choose it in Hub › Look › Theme. Guests see a new theme once you press Apply. Your own screens can be light or dark: tap your picture at the top and choose Appearance.',
      },
      {
        slug: 'cookies',
        title: 'Does Setnayan use cookies?',
        body: 'Only the essential ones — to keep you signed in and remember your choices, like light or dark. Setnayan uses no analytics, advertising or tracking cookies, so nothing asks you about cookies. Every cookie is listed, with what it does and how long it stays, at setnayan.com/cookies.',
      },
      {
        slug: 'data-export',
        title: 'How do I export my data?',
        body: 'On Profile, open Privacy › Your data › Download my data and tap Download .json. You get a file with your profile, your events, your supplier profile (if any), your messages, and your own orders and payments. The file lists anything it leaves out.',
      },
      {
        slug: 'delete-account',
        title: 'How do I delete my account?',
        body: 'On Profile, under Account, open Delete my account and type DELETE to confirm. That files a deletion request: our team reviews it within 24 hours — checking first for active events, bookings or an outstanding balance — and you can cancel it until it is approved. Once approved, deletion is permanent. This follows the right to erasure under RA 10173.',
      },
    ],
  },
  // ─── Guest-role topics ──────────────────────────────────────────────
  {
    key: 'guest-getting-started',
    label: 'Got an invite?',
    roles: ['guest'],
    articles: [
      {
        slug: 'scan-qr-code',
        title: 'How do I open my Setnayan invite?',
        body: "Scan the QR code on your invitation card with your phone's camera. It opens your own personal invitation page. Bookmark it — that's your one place for everything about the event (schedule, venue, RSVP, your seat).",
      },
      {
        slug: 'rsvp-from-link',
        title: 'How do I RSVP to an invitation on Setnayan?',
        // Restructured 2026-12-05 (answer first, then the follow-ups a guest asks). The old line said a reply could
        // change "until the couple’s reply-by date" — the reply-by date closes nothing; the couple sets when replies
        // close (lib/reply-window.ts replyWindowWords, flagged stale in user-4.ts). Account: save-to-account.tsx;
        // plus-ones: add-name-in-place.tsx; ticket: guest-ticket.tsx "Save my ticket".
        body: 'Open your invitation, tap Reply on the Will you join us? card, pick your answer and send. You need no app and no account — your link or QR is your key.\nAfter a yes, the reply may ask for your plus-ones, your meal and your mobile, depending on what the couple asks. Each plus-one you name gets their own link and QR as soon as you save.\nCan I change my reply? Yes — tap Change my reply at the foot of your invitation. The couple decides when replies close; once they have, the page says so, so message the couple if your plans change after that.\nWhat happens after I reply? Your answer reaches the couple’s guest list as you send it. Tap Save my ticket to keep the QR you show at the door.',
      },
      {
        // NEW 2026-11-13 — the guest's own ticket: app/[slug]/_components/guest-ticket.tsx, apple-wallet-button.tsx.
        slug: 'your-ticket',
        title: 'Where is my ticket?',
        body: 'Open your invitation and tap Save my ticket. It carries your own QR code — show this at the door. On an iPhone you can also tap Add to Apple Wallet to keep it there.',
      },
      {
        // Fixed 2026-12-05: the option reads "Kids" (rsvp-widget.tsx meal_preference options); meal and dietary are
        // asked separately (askMeal · askDietary).
        slug: 'meal-preference',
        title: 'How do I tell the couple my meal preference or dietary needs?',
        body: 'In your reply, if the couple asks: pick your Meal preference — No preference, Beef, Chicken, Fish, Vegetarian, Vegan or Kids — and write anything else, like halal or allergies, in Dietary notes. The couple sees both on their guest list.',
      },
      {
        slug: 'lost-invite-link',
        title: 'What if I lost my invite link?',
        body: 'Message the couple. They can send your link again from their guest list, or make you a new QR — the old link then stops working.',
      },
    ],
  },
  {
    key: 'guest-day-of',
    label: 'The Day',
    roles: ['guest'],
    articles: [
      {
        slug: 'what-to-wear',
        title: 'What should I wear?',
        body: 'Open your invitation and find Dress code. It shows what you wear for your own role, in the couple’s colours, with their do’s and don’ts. If the couple allows more than one outfit, wear any one of them in any of the colours shown.',
      },
      {
        // Fixed 2026-12-05: the block reads "Your table" (your-seat-block.tsx); the waiting line is SEATS_WAITING_TITLE.
        slug: 'find-your-table',
        title: 'Where do I find my seat?',
        body: 'On the day, your invitation shows Your table — your table and a map of the room. Before then it says Your seat shows on the day, unless the couple shows seats early.',
      },
      {
        slug: 'live-schedule',
        title: "How do I see what's happening right now?",
        body: `On the day, your invitation shows Happening now — what is on, and what is up next — so you never have to ask. Available from ${DAY_OF_STARTS_PLAIN} until ${DAY_OF_ENDS_PLAIN}.`,
      },
      {
        // Fixed 2026-12-05: there is no "Capture the day" — the day's bar has Camera (guest-hub-bar.tsx); "Add from your
        // phone" is on the camera when the couple allows it, and those photos can wait for the couple's check (After I check,
        // the photos-from-guests-phones answer).
        slug: 'photo-wall',
        title: 'How do I share photos with the couple?',
        appBody: HELP_NOT_IN_THE_APP,
        body: 'On the day, tap Camera on your invitation and be a candid camera for the couple — your shots go to their Memories.\nCan I add photos already on my phone? Yes — you can share photos from your camera roll if the couple allows it: tap your shots beside the shutter, then Add from your phone. Some couples check those before they show.',
      },
    ],
  },
  // ─── Papic (candid capture) — couple + guest + crew ──────────────────
  {
    key: 'papic',
    label: 'Papic — candid photos',
    roles: ['couple', 'guest'],
    articles: [
      {
        // Was a second `what-is-papic` (2026-10-25): /help/what-is-papic always opened the About answer, so this one
        // had no page of its own. Its slug now says what it answers; nothing linked to it under the old one.
        slug: 'how-papic-works',
        title: 'How does Papic work at my event?',
        appBody: HELP_NOT_IN_THE_APP,
        // Restructured 2026-12-05. "each guest can find the photos they're in" dropped: face matching is not running in
        // production (user-4.ts header, NEXT_PUBLIC_FACE_MODEL_URL). Signal: the what-if-the-venue-has-no-signal
        // answer's own proof (lib/papic-upload/). The day: STAGE_BAR camera slot (the-guest-path-rough-edges.test.ts 5).
        body: `Papic turns your guests’ phones into one candid camera crew: a guest scans your event QR and shoots, and every shot lands in your private Memories. There is nothing to install and no account — it runs in the browser.\nWhat does it cost? Cameras are free and unlimited; every photo uses credits from one pot for the whole event, with no limit on how many phones join. ${PAPIC_CREDIT_CONTROL_LINE} ${PAPIC_BOOKING_GIFT_LINE} Prices are on setnayan.com/pricing.\nWhen do guests see the camera? On the day of your event, on each guest’s invitation page.\nWhat if the venue has no signal? Each photo waits on the phone that took it and sends by itself once the signal returns, so a dropped connection loses nothing.`,
      },
      {
        slug: 'turn-on-papic',
        title: 'How do I turn on Papic and hand out cameras?',
        appBody: HELP_NOT_IN_THE_APP,
        body: `Papic is the Papic card in your event’s Memories. It switches on when your event’s date is set.\n1. For guests: share your event QR. Any phone that scans it shoots from your shared credits.\n2. For one person: hand them a camera’s own link or QR from the same card. It shoots from the same credits.\nCameras are free and unlimited; every photo uses credits. ${PAPIC_BOOKING_GIFT_LINE} Add credits any time with Add more on the card — prices are on setnayan.com/pricing.`,
      },
      {
        slug: 'how-papic-tagging-works',
        title: 'How do my photos get matched to the right guests?',
        appBody: HELP_NOT_IN_THE_APP,
        // Fixed 2026-12-05: "Two ways, both automatic … face matching" was false — face matching is not running in production
        // (NEXT_PUBLIC_FACE_MODEL_URL, lib/face-embed.ts). Tagging: papic-guest-capture.tsx "Tag who’s in it",
        // tag-scanner-overlay.tsx "Point at a guest’s invite QR or a table sign"; the guest's side: photos-of-you-gallery.tsx.
        body: "By a tag. After a shot, whoever is shooting — your crew or a guest — taps Tag who's in it and holds a guest's invitation QR or a table sign in frame. That photo then appears in the guest's Memories of you.\nWhat about photos nobody tags? Every photo reaches your Memories, tagged or not.",
      },
      {
        slug: 'find-download-papic-photos',
        title: 'Where do I find and download all my Papic photos?',
        appBody: HELP_NOT_IN_THE_APP,
        body: "Open Memories in your event. Every candid from your crew and guests is there — search by who took it, a challenge or a place on your Event Hub. Save any photo to your phone with one tap, or use Download all to pull all your Memories as zip files.",
      },
      {
        slug: 'papic-guest-camera',
        title: 'Guest: how do I take candid photos for the couple?',
        appBody: HELP_NOT_IN_THE_APP,
        // Fixed 2026-12-05: the event's own count is no longer shown to a guest (PRIV-1 in papic-guest-capture.tsx) — a guest
        // sees their own credits only under a per-guest cap (capApplies), else "Running low for everyone" (poolLow). The
        // button is Camera (guest-hub-bar.tsx).
        body: "If the couple turned on guest cameras, open your invitation link and tap Camera. Point and shoot — every photo lands in the couple's Memories. No sign-in, no app.\nHow many photos can I take? If the couple set a limit for each guest, your camera shows how many credits you have left. Otherwise it shows no count, and tells you when the couple's credits are running low for everyone.\nAfter a shot you can also tell the couple the story behind it.",
      },
      {
        // 📲 Guest upload v2 (owner 2026-11-13; rulings 2026-11-14, #7607). The price is ASKED of the function the
        // capture route charges with — `papicCaptureCost(…, 'upload')` — never typed.
        slug: 'add-photos-from-your-phone',
        title: 'Guest: can I add photos I took on my own phone?',
        appBody: HELP_NOT_IN_THE_APP,
        body: `Yes, if the couple allows it. Open your camera, tap your shots beside the shutter, then Add from your phone.\nWhat about after the day? For ${AFTER_THE_DAY_ADD_DAYS} days after the event you can still add the photos you took on the day: tap Camera on your invitation — the cameras have closed, and Add photos from your phone is right there.\nWhich photos can I add? Pick freely: the date each photo was taken is read on your phone, and only photos and videos from the event day go in — screenshots and photos sent over chat carry no date, so they can't go. Tap a photo to leave it out.\nHow long can a video be? A video goes up at ${PHONE_CLIP_MIN_MS / 1000} to ${PHONE_CLIP_MAX_MS / 1000} seconds: trim a longer one on your phone, and only the part you keep is sent.\nDoes it use the couple's credits? Each photo uses ${UPLOAD_PHOTO_PRICE_WORDS} of the couple's credits. If their credits have run out, the sheet says Out of Credits and nothing is sent.\nWhy can't I see my photo yet? Some couples check guests' photos before they show — yours then appear once they keep them.`,
      },
      {
        slug: 'photos-from-guests-phones',
        title: "How do guests' phone photos reach my Memories — and can I check them first?",
        appBody: HELP_NOT_IN_THE_APP,
        body: `Guests can add photos and short videos they took on your event day from their own phones. Each photo uses ${UPLOAD_PHOTO_PRICE_WORDS} from your Papic credits, the same as a camera shot or a photo you add yourself.\nCan I check them first? Yes. Choose when they show in Memories → Papic → Photos from guests' phones: Right away, or After I check. With After I check, each one waits out of sight; you check them on your Recap before you publish it — Keep or Leave out. A photo you leave out, or never check, stays out of your Recap and Memories, and its credits are not refunded. Turning off Adding photos by hand stops guests adding from their phones too.`,
      },
      {
        slug: 'add-your-face',
        title: 'Guest: how do I make sure I get my photos?',
        appBody: HELP_NOT_IN_THE_APP,
        // Fixed 2026-12-05: the selfie was said to make photos "find their way to you" — face matching is not running in
        // production (NEXT_PUBLIC_FACE_MODEL_URL). A photo reaches a guest by a tag: "Tag who’s in it" + the invite QR
        // (tag-scanner-overlay.tsx); the guest's gallery is photos-of-you-gallery.tsx "Memories of you".
        body: "Your photos reach you when someone tags you: after a shot, whoever is shooting taps Tag who's in it and holds your invitation QR in frame. Those photos collect under Memories of you on your invitation.\nSo keep your QR handy on the day — it is on your ticket. When you reply, the couple may also ask Want to be tagged in the photos? — your answer is up to you.",
      },
      {
        slug: 'photos-of-you',
        title: "Guest: where do I find the photos I'm in?",
        appBody: HELP_NOT_IN_THE_APP,
        // Fixed 2026-12-05: the day opens at DAY_OF_STARTS_PLAIN, not "about an hour before"; a selfie places no one
        // (face matching is not running) — a photo is yours once someone tags you (photos-of-you-gallery.tsx
        // "No one has tagged you yet").
        body: `From ${DAY_OF_STARTS_PLAIN}, open your invitation and look for Memories of you — so far. The photos you're in collect there through the day, and they're yours to keep afterward.\nWhy is it empty? A photo shows there once someone tags you in it by scanning your invitation QR with Tag who's in it.`,
      },
      {
        // Fixed 2026-12-05: a handed-out camera shows no count (app/papic/seat/[token]/page.tsx capApplies={false}, PRIV-1);
        // a credit refusal turns it to its "credits ran out" state.
        slug: 'papic-crew-how-to-shoot',
        title: 'Crew: I was asked to shoot — how does it work?',
        appBody: HELP_NOT_IN_THE_APP,
        body: "The couple sent you a camera link. Open it on your phone and tap to claim it — your phone is now a candid camera for their event. Shoot photos and clips of up to 10 seconds; everything uploads to their Memories automatically. Your camera shows no count; if the couple's credits run out, it tells you. To mark who's in a shot, tap 'Tag who's in it' and hold a guest's place-card QR or a table sign in frame — no typing. If you don't tag, the photo still reaches the couple.",
      },
      {
        // ⚠ THIS ARTICLE ANSWERED A QUESTION THAT NO LONGER EXISTS. It was
        // 'Papic Pool or Papic One — which one do I want?' and there is one
        // product now, so the choice it walked people through is gone. Rewritten
        // rather than deleted, because the underlying worry is real and people
        // still have it: how do I make sure the person I trust doesn't run out?
        // The old slug 301s to this one in next.config.ts — a bookmarked help
        // link should land on the answer, not a 404.
        slug: 'papic-giving-a-camera-its-own-shots',
        title: 'How do I make sure one person never runs out of shots?',
        appBody: HELP_NOT_IN_THE_APP,
        // Rewritten again 2026-10-25: setting credits aside for one camera was
        // retired (owner 2026-09-16 "no dedicated shots individually", built in
        // #5905). The worry stays real, so the answer is what ships now.
        body: "Keep your shared credits topped up. Every camera — yours, your crew's and your guests' — shoots from one pot, so nobody can hold shots back for one person. Give the people you count on, like your maid of honor or the cousin who frames every photo, a camera of their own from the Papic card in Memories, and watch the shared balance there. You can also cap how many credits each guest may spend, naming the few who should have more. When it runs low, add credits to the pot from the Papic card in Memories with Add more; top-ups stack on what your event already holds. Cameras are free and you can make as many as you like.",
      },
      {
        slug: 'how-papic-shots-work',
        title: 'How do shots work, and how do I add more?',
        appBody: HELP_NOT_IN_THE_APP,
        body: `Everything Papic captures is counted in shots. ${SHOT_TERMS[0]}, and ${SHOT_TERMS[1]} — a clip costs more because it is a lot more to keep. They come out of one purse, so there's no separate photo and video allowance to juggle: shoot more clips and you'll get fewer photos out of the same balance, which is why we don't promise you an exact number of each. Cameras are unlimited. ${PAPIC_BOOKING_GIFT_LINE} When it runs low, tap Add more on the Papic card in Memories: it adds to the shared pool for the whole event. What you add stacks on whatever your event already holds — it never replaces it — and current prices are on setnayan.com/pricing.`,
      },
      {
        // NEW 2026-11-18 — AI answers said guests are "cut off mid-party". app/papic/_components/upload-chip.tsx case
        // 'credits' ("these shots are kept on this phone. They send as soon as the hosts add more."); the gallery sheet
        // app/papic/guest/_components/add-from-phone-sheet.tsx "Out of Credits" … "Nothing was sent." (ruling 1, 14 Nov).
        slug: 'papic-credits-run-out',
        title: 'What happens if our Papic credits run out during the event?',
        // The app names no paid service (lib/the-app-names-no-paid-service.test.ts) — like its Papic siblings, web only.
        appBody: HELP_NOT_IN_THE_APP,
        body: 'Nothing is lost. Guests can keep shooting with the Papic camera: their shots are kept on their phone and send by themselves as soon as you add more. Photos a guest adds from those already on their phone are not added while the credits are out — they see Out of Credits, and nothing is sent. To add more, tap Add more on the Papic card in Memories.',
      },
    ],
  },
  {
    key: 'live-studio',
    label: 'Live Watch — streaming your day',
    roles: ['couple'],
    articles: [
      {
        slug: 'is-my-youtube-ready-to-live-stream',
        title: 'Is my YouTube channel ready to live stream? (check this first)',
        appBody: HELP_NOT_IN_THE_APP,
        body:
          'Live Watch sends your event to YOUR OWN YouTube channel, so that channel has to be switched on for live streaming before the day. The first time you turn it on, YouTube takes about 24 hours to activate it. Nobody can speed that up — not us, not YouTube support — so do this now, even if your event is a year away. It costs nothing and it never expires.\n\n' +
          'HOW TO CHECK, in under a minute:\n' +
          '1. Sign in to YouTube on the account whose channel you want to stream on. If you have more than one channel, make sure you are on the right one — check the profile picture in the top corner.\n' +
          '2. Go to https://www.youtube.com/features\n' +
          '3. Find "Live streaming" in the list. If it says ENABLED, you are ready and there is nothing more to do.\n\n' +
          'IF IT IS NOT ENABLED YET:\n' +
          '1. On that same page, click to enable it. YouTube will ask you to verify your channel with a phone number — you get a code by text or voice call and type it in. This is free.\n' +
          '2. After verifying, live streaming usually switches on within about 24 hours. Check the same page again the next day.\n' +
          '3. You also need to have had no live-streaming restrictions on the channel in the last 90 days, and to be at least 16 years old.\n\n' +
          'ABOUT THE "50 SUBSCRIBERS" RULE YOU MAY HAVE READ ABOUT: it is real, but it only applies to going live from the YouTube phone app. Live Watch streams from a computer, which has no subscriber requirement at all. A brand-new channel with zero subscribers can stream your event.',
      },
      {
        slug: 'create-your-youtube-live-link',
        title: 'How do I create the YouTube link for my live stream?',
        appBody: HELP_NOT_IN_THE_APP,
        body:
          'You make the broadcast on YouTube, and Setnayan sends the pictures to it. Do this in the last week before your event — not months ahead, because a broadcast left sitting for a long time can go stale.\n\n' +
          '1. Go to https://studio.youtube.com and click CREATE (the camera icon, top right), then GO LIVE.\n' +
          '2. Choose STREAMING SOFTWARE — not "Built-in webcam". This is the option that gives you the connection details Setnayan needs.\n' +
          '3. Give it a title (for example, your names), and set PRIVACY to UNLISTED. Unlisted means only people with the link can watch — it never appears in YouTube search or on your channel page.\n' +
          '4. Set "Made for kids" to NO, or live chat and some other features get switched off.\n' +
          '5. In the stream settings, choose ULTRA LOW LATENCY so people watching are only a few seconds behind the room, and switch ADS off so nothing interrupts.\n' +
          '6. You now see two things you need to keep apart:\n' +
          '   - The STREAM URL and STREAM KEY. These go into your streaming software. The stream key is a password for your channel — never share it, never paste it into Setnayan or anywhere else.\n' +
          '   - The WATCH LINK, from the Share button. It looks like youtube.com/watch?v=... This is the one you paste into Setnayan.\n' +
          '7. On your event’s Today, open the Live stream card and tap Open controller, then paste the watch link into the "How guests watch" box. Your Event Hub will show a Watch Live player during the day.\n\n' +
          'The short version: the stream key goes to your streaming software, and the watch link goes to Setnayan. Getting those two the wrong way round is the one mistake worth being careful about.',
      },
      {
        slug: 'live-stream-dry-run',
        title: 'How do I make sure it will all work on the day?',
        appBody: HELP_NOT_IN_THE_APP,
        body:
          'Do a dry run, well before the day. It is the only way to be certain, because it tests everything at once: that your channel is really switched on for live streaming, that your streaming software can reach YouTube, and that Setnayan can show the result.\n\n' +
          '1. Make a test broadcast on YouTube, exactly as you would for the real thing, and set it to Unlisted.\n' +
          '2. Start your streaming software and send pictures to it.\n' +
          '3. Paste the watch link into Setnayan and open your Event Hub on your phone. If you can see yourself, everything in the chain works.\n' +
          '4. When you are done, end the broadcast and delete the test video if you would rather not keep it.\n\n' +
          'A dry run also proves the 24-hour activation has finished, which is the single thing most likely to go wrong on the day. Do it once, any time — a year ahead is fine — and you never have to wonder again.',
      },
      {
        slug: 'who-owns-the-live-stream-recording',
        title: 'What happens to the recording afterwards?',
        appBody: HELP_NOT_IN_THE_APP,
        body:
          'The broadcast is on your own YouTube channel, so the recording is yours. YouTube keeps it automatically as an unlisted video on your channel after the stream ends, and you download it from YouTube Studio whenever you like — go to your Content list, find the video, and use the download option in its menu.\n\n' +
          'Because it lives on your channel and not ours, nobody else can take it down, and it is not affected by anything that happens to another couple. Keep the watch link saved in Setnayan and your Event Hub can keep showing it afterwards.',
      },
    ],
  },
];
