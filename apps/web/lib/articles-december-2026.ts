/**
 * 📰 THE DECEMBER 2026 FEATURE ARTICLES — 13 posts on the signature features, supplier ones first.
 *
 * Owner 2026-11-24, verbatim: "supplier posts to december appoved" (Batch 1: the feature drafts and the calendar).
 * Owner's priority the same day: "our first goal is to have posts that promotes to suppliers on facebook" — so the
 * supplier articles come first, then the ones for hosts.
 *
 * REWRITTEN 4 Dec 2026 to the owner's later rulings (DECISION_LOG): the booking-fee article is dropped (27/28 Nov:
 * the fee is explained only on supplier pages and /terms; owner answer, 4 Dec: drop it from this PR); Find is
 * described as it ships (2–3 Dec: Find + My list; the Build tab is gone); no "Hosts pay 0% commission." and an
 * emcee is never "a host" (28 Nov); no free Papic credits (28 Nov); no "stays free" (28 Nov); Setnayan AI comes
 * with Event Pro and Event Ultra and is not sold on its own (28 Nov; `AI_PLAN_SKUS`, `lib/event-plans.ts`).
 * The first post is Tue 8 Dec 2026 (owner answer, 4 Dec); then one post per Tue · Thu · Sat slot, into January.
 *
 * WHERE THEY LIVE — `creator_chapters` rows with `is_journal = TRUE`, exactly like the 91 imported Journal posts
 * (`lib/journal-import-sql.ts`): owned by the platform's internal account, text and links only (no cover, Q7),
 * status `published` with a FUTURE `published_at`. `onlyPublicArticles` (and RLS) hide a post until its day, so
 * each one appears on its own date with no job and no flag. Its hour is 08:00 Manila, the import's own hour.
 *
 * Facebook: these posts reach the page through the Articles → Facebook sweep (`lib/social/articles-sweep.ts`,
 * PR #8268) once each is public — one teaser per article, never a second (the sweep skips any slug that already
 * has a `journal:{slug}` row). This file composes no social post of its own, so nothing double-posts.
 *
 * Rules held by `lib/articles-december-2026.test.ts`: the committed migration is exactly `decemberArticlesSql()`;
 * titles ≤ 60; 400–700 words; every link is setnayan.com and never /signup; tags stored the way the database
 * checks them; no typed peso figure, no "vendor", "website", "down payment", Pabuya, "celebration", "Journal",
 * commission line or forever-free line; the dates are consecutive Tue · Thu · Sat slots from `FIRST_PUBLISH_DAY`,
 * in this order.
 *
 * ⚠ The migration is applied ONCE by the pipeline. After it reaches production, a change to one of these posts is a
 * NEW migration (an UPDATE) — never a rewrite of the applied file — listed in `DECEMBER_EDITS_AFTER_APPLY`
 * (lib/articles-december-2026-edits.ts), the same way the imported posts list theirs. The first such edit: the 5 Dec
 * 2026 restructure (each section answers its question first; migration 20271378568432).
 */
import type { JournalBlock } from '@/lib/journal-move';
import { journalBodyFromBlocks } from '@/lib/journal-move';

export type ScheduledArticle = {
  slug: string;
  title: string;
  /** Who it is written for. Suppliers lead the month (owner, 24 Nov). */
  audience: 'suppliers' | 'hosts';
  /** The calendar day (YYYY-MM-DD); public from 08:00 Manila that day. */
  publishedAt: string;
  tags: readonly string[];
  blocks: readonly JournalBlock[];
};

/** The first post's day (owner answer, 4 Dec 2026): a Tuesday. The rest follow on every Tue · Thu · Sat slot. */
export const FIRST_PUBLISH_DAY = '2026-12-08';

/** The migration file that carries these posts into production. */
export const DECEMBER_ARTICLES_MIGRATION = '20271378359155_the_december_feature_articles.sql';

export const DECEMBER_2026_ARTICLES: readonly ScheduledArticle[] = [
  {
    slug: "quotes-payment-plans-and-dates-in-one-chat",
    title: "Quotes, payment plans and dates, all in one chat",
    audience: 'suppliers',
    publishedAt: '2026-12-08',
    tags: ["suppliers", "chat", "business"],
    blocks: [
      { type: 'p', text: "Scroll up in your Messenger. Somewhere in there is the quote you sent in March. And the revised one in April. The screenshot of the GCash receipt. The voice note that said \"sige po, 150 pax na lang.\"" },
      { type: 'p', text: "Now find which one the couple agreed to." },
      { type: 'p', text: "Every supplier knows that scroll. Setnayan's chat was built so you never have to do it again." },
      { type: 'h2', text: "What can you send in one Setnayan chat?" },
      { type: 'p', text: "Quotes, offers, payment plans, dates and files, all in one chat per couple. Same as messaging, pero ang pinagkaiba: the business lives inside it." },
      { type: 'p', text: "Tap the (+) and you can:" },
      { type: 'ul', items: ["Make a quote. It sits in the chat as a card, with your line items and total.", "Drop an offer. A limited deal, right where the couple is reading.", "Set a payment plan. Reservation fee, then the balance in parts, with dates.", "Send dates and times. For a tasting, an ocular, a fitting, the call time.", "Share photos and files. Mood shots, floor plans, the menu.", "Ask for a decision or run a poll. \"Chicken or fish for the kids' table?\""] },
      { type: 'p', text: "Every version of a quote is kept. You can open them all, so nobody argues about what was agreed." },
      { type: 'h2', text: "Can the couple change your quote?" },
      { type: 'p', text: "No. Only you can edit your quote. The couple can't change your numbers. The quote is the deal." },
      { type: 'p', text: "When they're ready, they book you from the chat. You agree, and it becomes the booking. The payment plan always adds up to the whole amount, so nothing goes missing between \"reservation\" and \"full payment.\"" },
      { type: 'p', text: "After booking, the chat keeps working. Ask for a payment when it's due. Send a form for the final details. Share the handover when the work is delivered." },
      { type: 'h2', text: "Why does this matter to your business?" },
      { type: 'p', text: "Deals that live in one chat don't fall apart in the handover between apps. You see who agreed to what, when, and what's still owed." },
      { type: 'p', text: "Your Facebook page stays your storefront. It's where couples discover your work. Setnayan is where the quote, the booking and the paperwork happen." },
      { type: 'p', text: "Your client list, chats and payments are yours." },
      { type: 'h2', text: "What do couples see?" },
      { type: 'p', text: "Your quote, your plan and their next payment, in one place. Couples feel it too: no more scrolling through threads." },
      { type: 'p', text: "When they share the chat with a coordinator, the coordinator sees the same thing. Walang \"ano nga ulit yung napag-usapan?\"" },
      { type: 'h2', text: "What do you need to start?" },
      { type: 'p', text: "Open your shop. It's free. Chat tools open once your shop is verified: three papers, and a person checks them." },
      { type: 'p', text: "While you wait for verification, set up your service cards and bring your own clients in. When your papers come through, your quotes are ready to go." },
      { type: 'cta', text: "Open your shop and try the chat", href: "/for-suppliers", label: "Open your shop and try the chat" },
    ],
  },
  {
    slug: "one-service-card-that-answers-for-you",
    title: "One service card that answers before you do",
    audience: 'suppliers',
    publishedAt: '2026-12-10',
    tags: ["suppliers", "service cards", "business"],
    blocks: [
      { type: 'p', text: "\"Available pa po ba kayo on the 19th? Magkano for 120 pax? Malayo ba kayo sa Makati?\"" },
      { type: 'p', text: "You answer those three questions every day. Sometimes at 11 at night, between two events. And half the time the date is already taken." },
      { type: 'p', text: "A Setnayan service card answers all three before the couple even messages you." },
      { type: 'h2', text: "Where do couples see your service card?" },
      { type: 'p', text: "In Find, on your shop page, and when they compare suppliers side by side. It's one card, shown everywhere. Change it once and it changes everywhere." },
      { type: 'p', text: "You make a service card once. Your plated dinner. Your bridal hair and make-up. Your same-day edit." },
      { type: 'h2', text: "How does the card know the couple's event?" },
      { type: 'p', text: "It reads what the couple already saved and adapts. Here's the part that feels like magic: when a couple is planning on Setnayan, their date, their venue and their guest count are already there." },
      { type: 'p', text: "So your card reads their event:" },
      { type: 'ul', items: ["Their date. If you're booked on Sat 19 Dec, your card steps aside for that couple. They never message you for a date you can't take.", "Their guest count. They invite 120 guests, so your card shows your price for 120, by itself. No \"PM for rates.\"", "Their venue. Your card shows how far you are from their venue in Makati, Tagaytay or Quezon City."] },
      { type: 'p', text: "The couple who does message you already knows you're free, roughly what you cost, and that you can get there." },
      { type: 'h2', text: "Badges you earn, on every card" },
      { type: 'p', text: "Your card carries the badges you've earned, like completed bookings. They show on the card, so a couple sees your track record before they tap." },
      { type: 'p', text: "Badges are earned on Setnayan. They are never bought. And reviews come only from completed bookings, so a shop can't review itself." },
      { type: 'h2', text: "Do you need a full catalogue on day one?" },
      { type: 'p', text: "No. Start with one card. Open your shop, then make your first service card. It's free." },
      { type: 'p', text: "Most suppliers start with their best-selling package. Add a few photos from real events, set your price per guest or per event, and set how far you travel." },
      { type: 'h2', text: "Can you price per guest or per event?" },
      { type: 'p', text: "Yes. Your card can be set the way you actually sell. Caterers price per guest. Photographers price per event. Stylists often price by package." },
      { type: 'p', text: "Make one card per thing a couple can book: your plated dinner, your buffet, your dessert table. Each one carries your badges and shows in Find once you're Verified." },
      { type: 'h2', text: "What changes for you?" },
      { type: 'p', text: "Fewer \"hm po?\" messages. Fewer chats about dates you can't do. More chats with couples who already fit." },
      { type: 'p', text: "You still talk to every couple yourself. The card just does the first three answers for you." },
      { type: 'cta', text: "See a card adapt to a couple's date, guests and venue", href: "/for-suppliers", label: "See a card adapt to a couple's date, guests and venue" },
    ],
  },
  {
    slug: "badges-you-earn-never-buy",
    title: "Badges you earn, never buy",
    audience: 'suppliers',
    publishedAt: '2026-12-12',
    tags: ["suppliers", "badges", "reviews"],
    blocks: [
      { type: 'p', text: "You've done 200 weddings. Your couples cried at your same-day edit. Their titas still message you for referrals." },
      { type: 'p', text: "And yet a new page with 10,000 bought likes looks bigger than you online." },
      { type: 'p', text: "That never sat right. On Setnayan, you look good by actually being good." },
      { type: 'h2', text: "Which badges can a shop earn?" },
      { type: 'p', text: "Every Setnayan shop can earn these badges. Each one climbs from Bronze up to Black Diamond as you keep doing the work." },
      { type: 'ul', items: ["Completed bookings. For events you actually finished, not inquiries.", "Five-star reviews. From couples whose booking was completed.", "Gifts given. For the Setnayan gifts you hand your couples.", "Trusted by. For clients who come back and book you again.", "Invites. For suppliers you bring onto Setnayan, counted once they finish their own first event."] },
      { type: 'p', text: "No badge can be bought. Not with a plan, not with an ad, not with anything." },
      { type: 'h2', text: "Who can leave you a review?" },
      { type: 'p', text: "Only a couple whose booking with you was completed. A shop can't review itself. A friend who never hired you can't leave five stars." },
      { type: 'p', text: "So when a couple reads your reviews, they're reading people who actually paid you and saw your work on the day." },
      { type: 'p', text: "\"No fake reviews. No paid stars. Ever.\" That line is on our front page, and we hold ourselves to it." },
      { type: 'h2', text: "Where do your badges show?" },
      { type: 'p', text: "Your badges travel with you:" },
      { type: 'ul', items: ["on every service card a couple sees in Find,", "on your shop page,", "on your printed calling cards, standees and tarps from Shop › Promote."] },
      { type: 'p', text: "The couple sees your track record before they even tap." },
      { type: 'h2', text: "How do you get the Verified seal?" },
      { type: 'p', text: "You send three papers, and a person checks them: your DTI or SEC registration, your BIR 2303, and your Mayor's or Business Permit. Before any badge, there's Verified." },
      { type: 'p', text: "Once Verified, couples can find you in Find, and your shop carries the seal." },
      { type: 'h2', text: "Do earned badges help small shops?" },
      { type: 'p', text: "Yes. Earned badges level the field. Big studios have big ad budgets. Family-run caterers and solo photographers don't." },
      { type: 'p', text: "A small shop that finishes every event well, gets real five-star reviews and keeps its repeat clients will show that on every card. Walang shortcut, pero walang pader din." },
      { type: 'h2', text: "How do you start earning badges?" },
      { type: 'p', text: "Open your shop. Get Verified. Bring your current clients in and book them through Setnayan, so their completed events and reviews count toward your badges." },
      { type: 'p', text: "Each completed event adds up. Keep doing the work, and your badges climb with you." },
      { type: 'cta', text: "Open your shop and start earning", href: "/for-suppliers", label: "Open your shop and start earning" },
    ],
  },
  {
    slug: "find-list-and-book-your-supplier-team",
    title: "Find your suppliers, keep a list, book in chat",
    audience: 'hosts',
    publishedAt: '2026-12-15',
    tags: ["planning", "suppliers", "budget"],
    blocks: [
      { type: 'p', text: "Twelve tabs open. Three Facebook pages, two price lists in PDF, one cousin's recommendation in a Viber thread. And still you don't know: are they even free on your date?" },
      { type: 'p', text: "Choosing suppliers feels like a second job. On Setnayan it works like the shopping apps you already know. Find, add to your list, then book." },
      { type: 'h2', text: "How do you find suppliers on Setnayan?" },
      { type: 'p', text: "Open Suppliers in your event and you land on Find. It searches every supplier who can serve your date and your place." },
      { type: 'p', text: "Type a name, or a service. A supplier who is already booked on your date doesn't show." },
      { type: 'p', text: "A category is just a filter. Tap All categories and pick one, or tap a Still need chip for something you haven't booked yet. When you pick a category, your inspiration for it sits on top, so you remember the look you're going for." },
      { type: 'p', text: "Cards for per-guest services show the price for your guest count. Tap a card to see the whole service: photos, inclusions, reviews." },
      { type: 'p', text: "Already have a supplier in mind who isn't on Setnayan yet? Add them yourself from the end of the results." },
      { type: 'h2', text: "How do you save a supplier for later?" },
      { type: 'p', text: "Tap Add to list. The card goes to My list, under its own category." },
      { type: 'p', text: "Add more than you need. Three caterers, two photographers. Narrow down later." },
      { type: 'h2', text: "What does My list show?" },
      { type: 'p', text: "My list groups your picks by category. Each supplier shows where things stand: not asked yet, asked and waiting, quote in, or pay the reservation fee." },
      { type: 'p', text: "Ready to talk? Ask the ones you haven't asked yet for a quote, in one press. Each supplier gets their own chat, never a duplicate." },
      { type: 'h2', text: "How do you compare two suppliers?" },
      { type: 'p', text: "Open Compare when a category has two or more on your list. Torn between two caterers? You see each quote, what's included, how long the quote is good for, whether they're free on your date, their reviews and how they usually reply." },
      { type: 'p', text: "Kita mo agad kung alin ang swak." },
      { type: 'h2', text: "How do you book a supplier?" },
      { type: 'p', text: "Right in the chat. Each supplier answers in one chat on Setnayan, with the quote, the payment plan and the dates inside it." },
      { type: 'p', text: "When you're happy with a quote, book it from the chat. The supplier agrees, and it becomes the booking. You pay suppliers directly, and your booked suppliers stay at the end of My list with their payments." },
      { type: 'h2', text: "What do supplier badges mean?" },
      { type: 'p', text: "Every supplier card carries badges the shop earned: completed bookings, five-star reviews, repeat clients. Reviews come only from completed bookings." },
      { type: 'p', text: "A verified shop has sent its business papers, and a person checked them." },
      { type: 'h2', text: "Tips for a calmer search" },
      { type: 'ul', items: ["Set your date, place and guest count first. Find works best when it knows them.", "Read reviews for the details, not just the stars. Did they arrive on time? Was the food warm?", "Ask for a quote when you're ready to talk money. One chat per supplier keeps it clean.", "Need an emcee? Search for one in Find, like any other supplier."] },
      { type: 'h2', text: "Do Find, My list and Compare cost anything?" },
      { type: 'p', text: "No. Find, My list and Compare are part of free planning on Setnayan. Start your event, set your date, place and guests, and the suppliers who fit are a search away." },
      { type: 'cta', text: "See how Find works", href: "/features/suppliers", label: "See how Find works" },
    ],
  },
  {
    slug: "bring-your-favorite-suppliers-with-you",
    title: "Bring the suppliers you always recommend",
    audience: 'suppliers',
    publishedAt: '2026-12-17',
    tags: ["suppliers", "partners", "referrals"],
    blocks: [
      { type: 'p', text: "Every supplier has a barkada at work. The coordinator who always calls you first. The lights and sounds team that never lets you down. The make-up artist you send every bride to." },
      { type: 'p', text: "You already refer each other. Couples already trust your word." },
      { type: 'p', text: "On Setnayan, that circle becomes part of your shop." },
      { type: 'h2', text: "How do you invite a supplier?" },
      { type: 'p', text: "In Shop › Partnerships, tap Invite a supplier. You get a QR code and a link to share." },
      { type: 'p', text: "When your friend opens it, they see that you invited them. They can make a free shop in a few answers, or link the shop they already have." },
      { type: 'p', text: "Joining makes you partners at once. They show on your shop page as your partner, and you show on theirs." },
      { type: 'h2', text: "Where do your partners show?" },
      { type: 'p', text: "On your shop page. Couples who land on your page see your partners in one section. A couple who books your catering can find the stylist you recommend in one tap." },
      { type: 'p', text: "That's how referrals already work in real life. Now they're visible, and they're connected to real shops with real reviews." },
      { type: 'p', text: "You can also add a shop that's already on Setnayan, without an invite." },
      { type: 'h2', text: "Can you see who joined through you?" },
      { type: 'p', text: "Your Partnerships page shows how many suppliers joined through your link. Simple." },
      { type: 'h2', text: "Does inviting earn you a badge?" },
      { type: 'p', text: "Yes. Invites is one of the badges a shop can earn. Each supplier you bring counts once they finish their own first completed event on Setnayan." },
      { type: 'p', text: "Like every badge, it climbs from Bronze toward Black Diamond as you keep going. And like every badge, it can't be bought." },
      { type: 'h2', text: "Why bring them?" },
      { type: 'p', text: "A couple planning an event needs eight, ten, twelve suppliers. When your partners are on Setnayan too, the couple builds a team you already work well with." },
      { type: 'p', text: "Fewer surprises on the day. Fewer \"sino po yung contact ng lights niyo?\" messages. And the event goes the way you know it can." },
      { type: 'h2', text: "What do your partners get?" },
      { type: 'p', text: "The supplier you invite gets the same free shop you have. Service cards that read a couple's date, guests and venue. One chat for quotes and payment plans. A calendar couples can check." },
      { type: 'p', text: "And they start with a partner on day one: you." },
      { type: 'h2', text: "Start with three" },
      { type: 'p', text: "Think of the three suppliers you refer most. Open Shop › Partnerships, add each one, and send them your invite link today." },
      { type: 'p', text: "Haven't opened your own shop yet? Start there. It's free." },
      { type: 'cta', text: "Open your shop and invite your partners", href: "/for-suppliers", label: "Open your shop and invite your partners" },
    ],
  },
  {
    slug: "a-gift-you-hand-your-couple",
    title: "A gift you hand your couple, in your shop's name",
    audience: 'suppliers',
    publishedAt: '2026-12-19',
    tags: ["suppliers", "gifts", "business"],
    blocks: [
      { type: 'p', text: "The best suppliers remember the small things. The extra tray of lumpia. The bouquet toss photo you edited first because you knew Lola would ask." },
      { type: 'p', text: "Couples remember those moments longer than the package price." },
      { type: 'p', text: "On Setnayan, every booking comes with one more of those moments: a gift you hand your couple, wrapped in your shop's name." },
      { type: 'h2', text: "What does the couple see?" },
      { type: 'p', text: "A gift on their quote with your shop's name on it, waiting in their event like a wrapped box. You pick it when you agree to the booking." },
      { type: 'p', text: "\"A gift from Sampaguita Table.\" \"A gift from Casa Lirio Catering.\" Not from Setnayan. From you." },
      { type: 'h2', text: "What gifts can you give?" },
      { type: 'p', text: "Papic credits or an event plan: something you could not offer alone." },
      { type: 'p', text: "A caterer can't hand a couple a photo album for all their guests. A make-up artist can't hand them an Event Hub with every theme." },
      { type: 'p', text: "With the Setnayan gift, you can. You choose what to give, from small to generous:" },
      { type: 'ul', items: ["Papic credits. Photo credits so their guests can shoot the day on their own phones, straight into one album.", "Event Plus. Their Event Hub with every theme and a cinematic Save the Date, plus Papic credits.", "Event Pro. Everything in Event Plus, with their own photos and video, Setnayan AI, more Papic credits, and no Setnayan mark.", "Event Ultra. For the couples you want to spoil."] },
      { type: 'p', text: "The price of each gift is on the For Suppliers page, read from our live price table." },
      { type: 'h2', text: "How does the gift work with a booking?" },
      { type: 'p', text: "Every booking includes at least one gift. You buy gifts ahead into your shop's stock, and you pick one for each couple when you agree to their booking. Nothing is added to your fee." },
      { type: 'p', text: "Every gift you give also counts toward your Gifts given badge." },
      { type: 'p', text: "For the clients you bring yourself, the gift is also what makes the booking free of any Setnayan fee, once your shop is Verified. Add a gift to your link, share it, and your own clients book you free." },
      { type: 'h2', text: "Why do couples love it?" },
      { type: 'p', text: "Planning an event is mostly spending. Deposits, balances, receipts." },
      { type: 'p', text: "A gift in the middle of all that feels different. It tells the couple, \"We're in this with you.\" And it tells their guests, every time they open the album, who made that possible." },
      { type: 'h2', text: "Why it's good for business" },
      { type: 'p', text: "Every guest who shoots on Papic sees the event they're part of. Every Event Hub you gift carries the couple's day to their whole guest list." },
      { type: 'p', text: "That's a lot of people meeting your shop at the happiest moment of someone's year. Mas maganda pa sa flyer." },
      { type: 'h2', text: "How do you pick your first gift?" },
      { type: 'p', text: "Open your shop, verify your papers, and pick the gift you want to hand your couples. Start small. You can change it anytime." },
      { type: 'cta', text: "See the gifts and their prices", href: "/for-suppliers", label: "See the gifts and their prices" },
    ],
  },
  {
    slug: "your-qr-on-every-table-tarp-and-calling-card",
    title: "Your QR on every tarp, standee and calling card",
    audience: 'suppliers',
    publishedAt: '2026-12-22',
    tags: ["suppliers", "prints", "marketing"],
    blocks: [
      { type: 'p', text: "Bridal fair, Sunday afternoon. A couple stops at your booth, smiles at your sample album, takes your calling card, and walks on." },
      { type: 'p', text: "Will they remember you by Wednesday? Maybe. Will they find the card? Probably not." },
      { type: 'p', text: "A Setnayan QR on that card changes the ending. One scan, and your shop is on their phone, with your dates already checked." },
      { type: 'h2', text: "What can your QR code open?" },
      { type: 'p', text: "Every Setnayan shop gets its own QR codes. You pick what each one opens:" },
      { type: 'ul', items: ["Check a date. The couple taps their date and sees right away if you're free.", "Shortlist. They save you to their event, so you're there when they compare.", "My page. Your full shop: services, photos, reviews, badges.", "Reviews. Only on prints. Hand it to a happy client after the event."] },
      { type: 'p', text: "No need to type a link, spell your page name, or search Facebook for the right account." },
      { type: 'h2', text: "What can you print with your QR?" },
      { type: 'p', text: "Print-ready pieces, made from your shop. Go to Shop › Promote. Your prints are already laid out, using your logo, tagline, services and the badges you've earned." },
      { type: 'ul', items: ["Calling card. Front and back, 8 to a sheet.", "A5 mini standee. For your welcome table or reception desk.", "Door print. \"We are part of Setnayan,\" for your office door or window.", "Booth backdrop. A big QR people can scan from a few steps away.", "Booth or office tarp. Your name, your line, your QR.", "Roll-up banner. Stands beside your table at expos.", "Table-front. Hangs on the table edge at waist height."] },
      { type: 'p', text: "Choose a look that fits your trade. Ink & gold for weddings and venues. Sage linen for garden events and florists. Fiesta for kids' parties. Jet mono for photo and video. There are more." },
      { type: 'h2', text: "Do you need to design anything?" },
      { type: 'p', text: "No. Nothing to design, nothing to retype. You don't upload anything or move anything around. A print changes only its look. The facts come from your shop." },
      { type: 'p', text: "Update a service or earn a new badge, and your next print carries it. Save the file, bring it to your usual printer, done." },
      { type: 'h2', text: "Where do suppliers put them?" },
      { type: 'ul', items: ["At expos and bridal fairs, on the backdrop and the table-front.", "On the dessert table or the photo booth at an event you're working, so guests who love your work can find you.", "In your office window, so walk-ins can check a date after hours.", "Inside every calling card you hand out."] },
      { type: 'p', text: "Every scan lands on your own shop. And clients who come in through your own QR are yours." },
      { type: 'h2', text: "Start with your card" },
      { type: 'p', text: "Open your shop, then go to Shop › Promote. Your calling card is the easiest first print. Bring a stack to your next event." },
      { type: 'cta', text: "Open your shop and get your QR", href: "/for-suppliers", label: "Open your shop and get your QR" },
    ],
  },
  {
    slug: "a-shop-page-that-works-while-you-work",
    title: "A shop page that works while you're at an event",
    audience: 'suppliers',
    publishedAt: '2026-12-24',
    tags: ["suppliers", "shop", "business"],
    blocks: [
      { type: 'p', text: "Saturday, 3 pm. You're mid-setup at a reception in Tagaytay, hands full of flowers. Your phone buzzes four times. \"Available po kayo sa March 6?\" \"Magkano po?\" \"Saan po kayo located?\" \"Hello po??\"" },
      { type: 'p', text: "By the time you answer at midnight, two of them have booked someone else." },
      { type: 'p', text: "Your Setnayan shop page answers those four questions while you work." },
      { type: 'h2', text: "What do couples see on your shop page?" },
      { type: 'p', text: "Your shop gets its own Setnayan address, with your shop's name in it. On it, couples see:" },
      { type: 'ul', items: ["your cover photos and your name,", "how long you've been in business and how long you've been on Setnayan,", "the area you serve,", "your services and pricing, with \"Add to quote\",", "your portfolio and your inspiration photos,", "your reviews, which come only from completed bookings,", "your awards and badges, like the Verified seal."] },
      { type: 'p', text: "Put that one address in your Facebook bio, your Instagram, your calling card." },
      { type: 'h2', text: "Can couples check your date from the page?" },
      { type: 'p', text: "Yes. Your shop page has a real calendar. A couple taps Check a date and sees right away if you're open. That's the question you hear most: \"Free pa po ba kayo?\"" },
      { type: 'p', text: "Your evenings go to couples who can actually book you." },
      { type: 'h2', text: "How do couples reach you from the page?" },
      { type: 'p', text: "When a couple likes what they see, they can inquire, and the message lands in your Setnayan inbox. Or they add you to their event, so you're on their shortlist when they compare." },
      { type: 'p', text: "The page tells them plainly: replies come in your Setnayan inbox." },
      { type: 'h2', text: "Your partners, on your page" },
      { type: 'p', text: "Every good supplier has a circle: the coordinator you trust, the florist you always recommend. Your shop shows them as your partners, so couples can find your whole team in one tap." },
      { type: 'h2', text: "Why not just a link tree?" },
      { type: 'p', text: "A link tree sends couples to five places. Your shop page keeps them in one, and every inquiry, quote and booking that starts there stays with you." },
      { type: 'p', text: "Your Facebook page is still your storefront for attention. Your shop page is where they decide." },
      { type: 'h2', text: "Make it yours" },
      { type: 'p', text: "A few small things make a shop page work harder:" },
      { type: 'ul', items: ["Put your best five photos first. Real events, real light.", "Write your About in your own voice. Who you are, since when, what you love doing.", "Set your area. Couples see how far you are from their venue.", "Add every service you sell, even the small add-ons. Couples like to build their own quote."] },
      { type: 'h2', text: "How do you open a shop?" },
      { type: 'p', text: "Two steps. First, your shop: its name, which becomes your page address, what you do, the city you're based in, your mobile number and the year you went into business. Then your account: sign in with Google or Apple, or use your email, and say your role in the shop. It's free, and no card is needed." },
      { type: 'p', text: "Add your first service card, then share your link with the next couple who asks \"magkano po?\"" },
      { type: 'cta', text: "Open your shop", href: "/open-shop", label: "Open your shop" },
    ],
  },
  {
    slug: "every-guest-phone-becomes-your-camera",
    title: "Every guest's phone becomes your camera",
    audience: 'hosts',
    publishedAt: '2026-12-26',
    tags: ["papic", "photos", "the day"],
    blocks: [
      { type: 'p', text: "Your photographer caught the vows, the first dance and the grand entrance. Beautiful." },
      { type: 'p', text: "But who caught Lolo dancing the cha-cha with your bestfriend? Your pamangkin asleep on two chairs? The titas singing \"Dancing Queen\" at table 6?" },
      { type: 'p', text: "Your guests did. On 150 different phones. And most of those photos never reach you." },
      { type: 'h2', text: "Does Papic replace your photographer?" },
      { type: 'p', text: "No. Papic catches everything around your photographer." },
      { type: 'p', text: "Let your photographers take the grandest moments. Let Papic take the precious ones." },
      { type: 'h2', text: "Do guests need an app or an account?" },
      { type: 'p', text: "No. Guests don't install anything. They don't make an account. Point, shoot, done." },
      { type: 'p', text: "They scan the code on their table sign or place card, and their phone becomes a Papic camera inside the browser. They shoot photos or short Snippets, and every shot lands in one album: yours." },
      { type: 'p', text: "No Google Drive link that half the guests forget. No \"pa-send naman ng pics\" the week after." },
      { type: 'h2', text: "What if the venue has no signal?" },
      { type: 'p', text: "Papic still works. It saves every shot on the phone first and sends it when the signal comes back. Nothing gets lost because the bars dropped." },
      { type: 'p', text: "Venues in the Philippines and signal don't always get along. Garden in Tagaytay, function hall in the basement, resort in Batangas." },
      { type: 'h2', text: "How do guests find the photos they're in?" },
      { type: 'p', text: "After the event, your Event Hub moves to its Post Event stage. A photo is tagged to a guest when whoever is shooting holds that guest's invitation QR in the shot, and the photos they're tagged in wait for them under \"Memories of you.\"" },
      { type: 'p', text: "A guest who doesn't want to be seen at all can turn on FaceBlock: their face is blurred in every photo, everywhere." },
      { type: 'p', text: "You, the host, get every photo." },
      { type: 'h2', text: "How long are the photos kept?" },
      { type: 'p', text: "Every photo lands in your Memories. Full-size originals are kept 3 months after the event, longer on Event Pro and Event Ultra. After that, a 720p copy is kept for life. Your debut, your wedding, your son's christening, one page." },
      { type: 'h2', text: "How do Papic credits work?" },
      { type: 'p', text: "Each photo uses a Papic credit. Credits come in Papic packs, and every paid event plan includes credits too." },
      { type: 'p', text: "Your suppliers can also hand you Papic credits as their gift with your booking." },
      { type: 'p', text: "Prices are on the pricing page, read from our live price table." },
      { type: 'h2', text: "How do you set up Papic?" },
      { type: 'p', text: "Open your event, turn on Papic, and print the codes on your table signs or place cards. Put a code where every guest sits, so every table can join in. On the day, guests do the rest." },
      { type: 'cta', text: "See how Papic works", href: "/features/papic", label: "See how Papic works" },
    ],
  },
  {
    slug: "walk-your-reception-before-the-day",
    title: "Walk your reception in 3D before the day",
    audience: 'hosts',
    publishedAt: '2026-12-29',
    tags: ["planning", "seating", "guests"],
    blocks: [
      { type: 'p', text: "Ilang gabi na kayong nakaupo sa sahig, may papel at ballpen, nililipat-lipat ang pangalan ni Tita Baby. Table 4? Table 7? Basta malayo kay Tito Ramon." },
      { type: 'p', text: "Then one RSVP changes and the whole plan moves again." },
      { type: 'p', text: "The seat plan is where family diplomacy meets arithmetic. Setnayan makes it the easy part." },
      { type: 'h2', text: "Where does the seat plan start?" },
      { type: 'p', text: "From your guest list. Add guests by typing them in, by uploading a file, or by sharing an invite link so families add themselves." },
      { type: 'p', text: "Group them the way you already think: Bride's side, Groom's side, ninongs and ninangs, the barkada, office friends. The list has no guest limit." },
      { type: 'p', text: "As guests reply, your count updates by itself. That same number feeds your seat plan, so you're never seating someone who said no." },
      { type: 'h2', text: "How do you lay out your tables?" },
      { type: 'p', text: "In 2D. Draw your reception the way it really looks. Round tables, long tables, the couple's table, the stage." },
      { type: 'p', text: "Then seat people. Drag a name to a table. Or let Auto Arrange do a first pass and fix only what matters." },
      { type: 'p', text: "Add keep-apart rules for the two titas who shouldn't share a lechon. The plan respects them." },
      { type: 'h2', text: "Can you see the room before the day?" },
      { type: 'p', text: "Yes. Open the 3D walk-through and see the room from a guest's eye. This is the part families love." },
      { type: 'p', text: "Can Lola see the stage from Table 9? Is the ninang table too far from the couple? Is the entrance crowded?" },
      { type: 'p', text: "You'll know before the day, not during it." },
      { type: 'h2', text: "How do guests find their seat?" },
      { type: 'p', text: "On their own. On the day, every guest opens their own Event Hub link and taps Find my seat. They see their table on a 2D map, or walk to it in 3D." },
      { type: 'p', text: "No crowd at the seating chart. No one asking the coordinator where they belong." },
      { type: 'p', text: "If you want, you can show guests their seats early. Or keep it a surprise until the day." },
      { type: 'h2', text: "What can you print from the plan?" },
      { type: 'p', text: "From the same plan you can print table signs, place cards and an entrance chart. Your caterer gets a meal count report by table." },
      { type: 'p', text: "Change a seat, and the next print carries it. Nobody works from an old version." },
      { type: 'h2', text: "What you're spared" },
      { type: 'p', text: "The paper plan you redraw five times. The group chat asking \"san ako uupo?\" The awkward moment when the principal sponsors are seated at the back." },
      { type: 'p', text: "Planning on Setnayan is free, and the guest list, seat plan and 3D walk-through are part of it." },
      { type: 'cta', text: "See how the seat plan works", href: "/features/seat-plan", label: "See how the seat plan works" },
    ],
  },
  {
    slug: "family-abroad-can-watch-from-your-event-hub",
    title: "Family abroad can watch, right from your Event Hub",
    audience: 'hosts',
    publishedAt: '2026-12-31',
    tags: ["live watch", "family abroad", "the day"],
    blocks: [
      { type: 'p', text: "Your Tita in Dubai has a 2 am shift. Your Kuya in Toronto can't get leave. Lola in California watched you grow up through a laptop screen." },
      { type: 'p', text: "They should see you walk down the aisle, or dance your 18 roses, as it happens." },
      { type: 'p', text: "With Setnayan, they watch from the same link every other guest already has." },
      { type: 'h2', text: "How does family abroad watch?" },
      { type: 'p', text: "From the link they already have. Every guest gets one Event Hub link. Family abroad get the same one." },
      { type: 'p', text: "On the day, the Event Hub moves to its The Day stage, and the live video sits right there. No new app to download. No \"anong Zoom link ulit?\"" },
      { type: 'h2', text: "What do you need to stream?" },
      { type: 'p', text: "Your own phone or device. Every Setnayan event comes with one camera: yours. Use it to stream the ceremony to your Event Hub." },
      { type: 'p', text: "Set it on a tripod near the aisle. Ask a cousin to hold it during the program. That's it." },
      { type: 'p', text: "For a lot of families, that one view is everything. Lola sees the vows. Tita sees the first dance." },
      { type: 'h2', text: "What is Live Watch?" },
      { type: 'p', text: "Live Watch is for a bigger broadcast. It streams your event to your Event Hub through a private, unlisted YouTube broadcast." },
      { type: 'p', text: "You run it from one laptop with streaming software, so your videographer or a techie cousin can mix in a proper camera feed. Your guests and family still watch from the same Event Hub link." },
      { type: 'p', text: "Want something closer to a real broadcast? That's Live Watch. It is a paid add-on. Its price is on the pricing page, read from our live price table." },
      { type: 'h2', text: "Watching together, from far away" },
      { type: 'p', text: "Family abroad don't just watch. The Event Hub is their way into the whole day: the schedule, the program, who's in the entourage." },
      { type: 'p', text: "After the event, they see the photos guests shot on Papic and the post-event story, from the same link." },
      { type: 'h2', text: "What should you set up before the day?" },
      { type: 'ul', items: ["Test your camera the night before, at the venue if you can.", "Tell family abroad the time in their time zone.", "Put one person in charge of the stream, so the couple or the debutante never has to think about it.", "If signal at the venue is weak, ask the venue for Wi-Fi or bring a pocket Wi-Fi."] },
      { type: 'h2', text: "Bring everyone in" },
      { type: 'p', text: "Some of the people you love most won't be in the room. With one link, they can still be part of it, from the first song to the last dance." },
      { type: 'cta', text: "See how Live Watch works", href: "/features/live-watch", label: "See how Live Watch works" },
    ],
  },
  {
    slug: "one-theme-for-your-event-hub-and-every-print",
    title: "One theme for your Event Hub and every print",
    audience: 'hosts',
    publishedAt: '2027-01-02',
    tags: ["design", "prints", "event hub"],
    blocks: [
      { type: 'p', text: "You picked dusty rose and gold. Your invitation is dusty rose and gold. Then the seating chart comes out in a different font, the menu card in a different pink, and the welcome sign looks like it came from another event." },
      { type: 'p', text: "Matching everything by hand takes weeks. Or a designer you didn't budget for." },
      { type: 'p', text: "On Setnayan, you choose one theme, and everything wears it." },
      { type: 'h2', text: "One theme, everywhere" },
      { type: 'p', text: "Pick a theme for your event. Your Event Hub wears it, the page every guest opens. Your prints wear it too." },
      { type: 'p', text: "Change the theme, and the next print follows. Nothing to match by hand." },
      { type: 'h2', text: "Which themes can you choose?" },
      { type: 'p', text: "Classic, Modern and Cyber Neon come with every event." },
      { type: 'p', text: "A paid event plan opens the rest: Rustic, Cinderella, Luxe, Vintage, Regency, Great Gatsby, Whimsical and more." },
      { type: 'p', text: "From a garden wedding to a neon 18th birthday, there's a look that fits." },
      { type: 'h2', text: "What can you print?" },
      { type: 'p', text: "Almost everything paper, from the same event, with the same theme:" },
      { type: 'ul', items: ["the invitation, the entourage and the program,", "the menu,", "guest passes, styled as a calling card, a train ticket, a boarding pass or a phone card,", "posters and an event card,", "guest QR sheets, twelve to a page, for Papic,", "the seating pack and an entrance chart,", "a report for your caterer."] },
      { type: 'p', text: "Any single piece is free to print. A paid plan adds \"Download all\" for the whole set at once." },
      { type: 'h2', text: "Do you retype the details on every print?" },
      { type: 'p', text: "No. The facts fill themselves in. Your names, date, venue, entourage and tables come from your event. You don't retype them on every piece." },
      { type: 'p', text: "Move a guest to another table, and the next seating print carries it. Add a ninang to the entourage, and the next entourage card has her." },
      { type: 'p', text: "That also means fewer typos. The spelling of Tita Marivic's name is fixed once, in your guest list, and every print uses it." },
      { type: 'h2', text: "Does your Mood Board carry over?" },
      { type: 'p', text: "Yes. Its palette dresses your Event Hub and your prints, so the colours you chose at the start carry through to the day." },
      { type: 'h2', text: "For every kind of event" },
      { type: 'p', text: "A debut can go Cinderella. A 1st birthday can go Whimsical. A company anniversary can go Modern. A golden wedding anniversary can go Vintage." },
      { type: 'p', text: "The theme carries the mood. Your names, the date and the details stay yours." },
      { type: 'h2', text: "Where do you print?" },
      { type: 'p', text: "Anywhere. Save the files and bring them to your usual printer, or print at home. Ang ganda na, consistent pa." },
      { type: 'cta', text: "See what you can print", href: "/features/prints", label: "See what you can print" },
    ],
  },
  {
    slug: "a-planner-that-watches-your-plan",
    title: "Setnayan AI: a planner that watches your plan",
    audience: 'hosts',
    publishedAt: '2027-01-05',
    tags: ["planning", "setnayan ai", "suppliers"],
    blocks: [
      { type: 'p', text: "Three weeks before the event, at 11 pm, it hits you. Did we pay the second tranche to the caterer? Is the photographer's call time before or after the bride's make-up? Are we already over budget?" },
      { type: 'p', text: "You don't need another app asking you questions. You need someone who reminds you before it's a problem." },
      { type: 'p', text: "That's Setnayan AI." },
      { type: 'h2', text: "What does Setnayan AI do?" },
      { type: 'p', text: "It plans with you. Not a chatbot: Setnayan AI doesn't wait for you to ask. It reads what you already entered for your event: the type, the date, your budget, your guests and the place." },
      { type: 'p', text: "Then it does two things." },
      { type: 'h2', text: "How does it pick your suppliers?" },
      { type: 'p', text: "By fit, never cheapest first. First, it suggests a team of verified suppliers who fit your event." },
      { type: 'p', text: "You still choose. You still talk to each supplier yourself. It just gives you a strong starting team, so you're not scrolling for hours." },
      { type: 'h2', text: "What does it watch for?" },
      { type: 'p', text: "Second, it keeps watching your plan in the background:" },
      { type: 'ul', items: ["It flags a payment before it's due.", "It warns you before you go over budget.", "It warns you when two things clash on the day."] },
      { type: 'p', text: "And it tells you the one thing to do next. Not a list of forty." },
      { type: 'h2', text: "A day in the life" },
      { type: 'p', text: "Monday morning, you open your event. Setnayan AI has one line for you: the photographer's next payment is due Friday." },
      { type: 'p', text: "Wednesday, you add twenty guests. It notices the caterer's quote was for fewer and tells you before the final headcount is due." },
      { type: 'p', text: "Two weeks out, it sees the make-up artist's call time overlaps with the church's. You fix it now, not on the morning itself." },
      { type: 'h2', text: "What do you get without it?" },
      { type: 'p', text: "A match score and all of free planning. Every supplier card in Find shows a match score for your event, free for everyone. Your guest list, seat plan, budget, schedule and Event Hub are part of free planning too." },
      { type: 'p', text: "Setnayan AI adds the watching." },
      { type: 'h2', text: "How do you get Setnayan AI?" },
      { type: 'p', text: "Setnayan AI comes with Event Pro and Event Ultra. Already on one of them? Then Setnayan AI is already part of your event. Prices are on the pricing page, read from our live price table." },
      { type: 'h2', text: "Who is it for?" },
      { type: 'p', text: "Busy hosts who would rather be told than check. Families planning from two cities. A debutante's parents who are also running a business. Anyone who wants a team picked by fit and a quiet voice that says, \"This one's due Friday.\"" },
      { type: 'cta', text: "See what Setnayan AI does", href: "/features/setnayan-ai", label: "See what Setnayan AI does" },
    ],
  },
];

/** Dollar-quote a value with a tag the value cannot contain. */
function dollar(value: string, n: number): string {
  let tag = `d${n}`;
  while (value.includes(`$${tag}$`)) tag += 'x';
  return `$${tag}$${value}$${tag}$`;
}

function sqlArray(items: readonly string[]): string {
  if (items.length === 0) return `'{}'::text[]`;
  return `ARRAY[${items.map((t) => `'${t.replace(/'/g, "''")}'`).join(', ')}]::text[]`;
}

/** The committed migration, generated — `lib/articles-december-2026.test.ts` compares the two byte for byte. */
/** A post's title and body exactly as the source renders them. */
export function decemberRowText(a: ScheduledArticle): { title: string; body: string } {
  return { title: a.title, body: journalBodyFromBlocks(a.blocks) };
}

/**
 * `textOf` defaults to the source as it renders today. Once the migration is applied, an edit to a post is a NEW
 * UPDATE migration listed in `DECEMBER_EDITS_AFTER_APPLY` (lib/articles-december-2026-edits.ts), and
 * `lib/articles-december-2026.test.ts` passes the source with every such edit undone, so the applied file still matches.
 */
export function decemberArticlesSql(
  articles: readonly ScheduledArticle[] = DECEMBER_2026_ARTICLES,
  textOf: (a: ScheduledArticle) => { title: string; body: string } = decemberRowText,
): string {
  const rows = articles.map((a, i) => {
    const at = `'${a.publishedAt} 08:00:00+08'::timestamptz`;
    const t = textOf(a);
    return (
      `    (${dollar(a.slug, i * 3)}, ${dollar(t.title, i * 3 + 1)},\n` +
      `     ${dollar(t.body, i * 3 + 2)},\n` +
      `     ${at}, ${sqlArray(a.tags)})`
    );
  });
  const first = articles[0]?.publishedAt ?? '';
  const last = articles[articles.length - 1]?.publishedAt ?? '';

  return `-- ============================================================================
-- 📰 THE DECEMBER 2026 FEATURE ARTICLES — ${articles.length} posts, supplier features first
-- ============================================================================
-- ⛔ GENERATED — do not hand-edit. Source: apps/web/lib/articles-december-2026.ts. Regenerate:
-- (cd apps/web && npx tsx scripts/gen-december-articles.ts --write). lib/articles-december-2026.test.ts fails when
-- this file and the source differ.
--
-- Owner 2026-11-24: "supplier posts to december appoved" (Batch 1) and "our first goal is to have posts that
-- promotes to suppliers on facebook". Rewritten 4 Dec 2026 to the 27/28 Nov and 2–3 Dec rulings; first post
-- Tue 8 Dec (owner answer). Each post is a Journal article (is_journal, the internal account, text and
-- links only), published with a FUTURE date: onlyPublicArticles and RLS keep it hidden until 08:00 Manila on its
-- day (${first} → ${last}). The Articles → Facebook sweep teases each one once.
-- If there is no internal account (a fresh replay), NOTHING is inserted.
-- Re-runnable: ON CONFLICT (slug) DO NOTHING — a second apply, or a slug already taken, changes nothing.
-- ============================================================================

DO $december$
DECLARE
  v_owner UUID;
BEGIN
  SELECT u.user_id INTO v_owner
    FROM public.users u
   WHERE u.is_internal = TRUE
   ORDER BY u.created_at
   LIMIT 1;

  IF v_owner IS NULL THEN
    RAISE NOTICE 'december articles: no internal account — nothing inserted';
    RETURN;
  END IF;

  INSERT INTO public.creator_chapters
    (user_id, kind, is_journal, slug, title, body, status, published_at, tags, created_at, updated_at)
  SELECT v_owner, 'wedding', TRUE, r.slug, r.title, r.body, 'published', r.published_at, r.tags, now(), now()
    FROM (VALUES
${rows.join(',\n')}
    ) AS r(slug, title, body, published_at, tags)
  ON CONFLICT (slug) WHERE slug IS NOT NULL DO NOTHING;
END
$december$;
`;
}
