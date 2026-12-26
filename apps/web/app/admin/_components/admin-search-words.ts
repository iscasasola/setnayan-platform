/**
 * admin-search-words — the hand-picked words ⌘K finds each admin place by, keyed by the ADDRESS of the place.
 *
 * Carried over verbatim (6 Dec 2026, consolidation audit § 2.5 "One admin navigation") from the retired legacy shadow
 * menu: each of its 82 rows' label, one-line description and aliases (`admin-nav-groups.tsx` +
 * `admin-nav-descriptions.ts`, both deleted). ⌘K now reads the live menu (`ADMIN_MERGED_PAGES`,
 * lib/admin/admin-pages.ts); `buildDestinations` hangs these words on the view whose `href`, `match` or `olds` names the
 * same address — so typing "gcash", "taxonomy" or "prices of papic" still lands where it did.
 *
 * Hand-picked on purpose. A generated synonym list would match everything and rank nothing.
 */
/**
 * `name`: the place's old menu name (it may differ from the live menu's — one of the six names they disagreed on).
 * `about`: its old one-line description. `aliases`: the lowercase words people type for it (search words nobody reads,
 * so an old word like "vendor" may stay here and still find the page — `admin-says-supplier.test.ts` allows it here only).
 */
export type AdminSearchWords = { name: string; about: string; aliases: string };

export const ADMIN_SEARCH_WORDS: ReadonlyMap<string, AdminSearchWords> = new Map([
  ['/admin', { name: 'Today', about: 'The admin pulse — the at-a-glance snapshot of what needs you across every queue.', aliases: 'overview hq pulse dashboard front page what needs me' }],
  ['/admin/work', { name: 'All work', about: 'Every act-now queue in one ranked worklist, most-urgent first. Your daily command center.', aliases: '' }],
  ['/admin/disputes', { name: 'Disputes', about: 'Open customer and supplier disputes.', aliases: 'complaint refund argument conflict problem' }],
  ['/admin/pax-changes', { name: 'Pax changes', about: 'Trail of guest-count cost changes — applied automatically; HQ only observes.', aliases: '' }],
  ['/admin/force-majeure', { name: 'Force majeure', about: 'Event-impacting flags to triage.', aliases: '' }],
  ['/admin/completions', { name: 'Completions', about: 'Booking completions awaiting the final handshake.', aliases: '' }],
  ['/admin/reviews', { name: 'Reviews', about: 'Review appeals awaiting a decision.', aliases: '' }],
  ['/admin/account-deletions', { name: 'Account deletions', about: 'Self-serve account-deletion requests to review.', aliases: 'erasure delete privacy gdpr ra10173 right to be forgotten' }],
  ['/admin/event-deletions', { name: 'Event removals', about: 'A couple has asked us to remove an event money is holding.', aliases: 'remove event delete refund void paid order request couple' }],
  ['/admin/user-reports', { name: 'User reports', about: 'Reported photos, articles, comments and pages, and held comments, waiting for a look.', aliases: 'report flag complaint abuse takedown' }],
  ['/admin/chat-flags', { name: 'Chat contact flags', about: '', aliases: '' }],
  ['/admin/repost-watch', { name: 'Repost watch', about: 'Cross-supplier image matches flagged for review — detect only, never auto-takedown.', aliases: '' }],
  ['/admin/corrections', { name: 'Profile corrections', about: 'Verified-shop correction requests to apply or decline.', aliases: '' }],
  ['/admin/data-privacy', { name: 'Data Privacy & NPC Filing', about: '', aliases: 'npc privacy dpo consent ra10173 filing' }],
  ['/admin/integrity-watch', { name: 'Integrity watch', about: 'Review-fraud, ghost-listing and paid-access screener — detect and review only.', aliases: 'paid access' }],
  ['/admin/fraud', { name: 'Fraud queue', about: 'Scored suppliers from the fake-results hunt — investigate, then dismiss, un-suspend, or confirm a wipe + ban.', aliases: 'scam suspicious fake abuse' }],
  ['/admin/approvals', { name: 'Approvals', about: 'A colleague is waiting on your second sign-off.', aliases: 'pending sign off second admin two admin' }],
  ['/admin/pakanta', { name: 'Music Maker queue', about: 'Each couple\'s custom-song brief for the music team to write.', aliases: '' }],
  ['/admin/editorial-review', { name: 'Editorial review', about: 'Wedding editorials awaiting an editorial pass before publish.', aliases: '' }],
  ['/admin/help', { name: 'Messages', about: 'Shops’ Message Setnayan and help tickets, as one chat.', aliases: 'support tickets questions help inbox message setnayan chat' }],
  ['/admin/verify', { name: 'Verify', about: 'Suppliers awaiting the verification badge.', aliases: 'pending id identity dti sec documents badge legit' }],
  ['/admin/verification-docs', { name: 'ID documents', about: '', aliases: '' }],
  ['/admin/accounts?tab=vendors', { name: 'Suppliers', about: 'Supplier profiles directory. Edit business details, override visibility, and review tier state.', aliases: 'suppliers vendors shops businesses' }],
  ['/admin/vendor-partnerships', { name: 'Partnerships', about: 'Supplier-to-supplier partnership claims awaiting two-admin verification.', aliases: '' }],
  ['/admin/accounts?tab=users', { name: 'Users', about: 'All accounts across customer, supplier, and admin roles. Issue comp grants, reset passwords, suspend.', aliases: 'accounts people customers couples' }],
  ['/admin/founder-seats', { name: 'Founder seats', about: 'Up to 10 owner-granted founder accounts — all features comped, founder badge.', aliases: '' }],
  ['/admin/gifts', { name: 'Gifts', about: 'Every live comp on one page — supplier tier comps, supplier cohort deals, couple free windows, and user or event comp grants. Search a supplier or user and gift a tier or a service, open a deal for all verified suppliers or for suppliers who register and get verified in a window, or free a service for any event or for events dated in a range.', aliases: 'comp complimentary free gift grant waive promo giveaway tier credits deal cohort window verified suppliers vendors event date range couple' }],
  ['/admin/accounts?tab=events', { name: 'Events', about: 'All weddings on the platform with host roster, date, and venue. Drill into individual event state.', aliases: 'weddings bookings' }],
  ['/admin/accounts?tab=venues', { name: 'Venues', about: 'Venue directory. Add a new venue, edit existing, or open a venue page for review.', aliases: 'places locations' }],
  ['/admin/studio?tab=website', { name: 'Website', about: 'Marketing site widget visibility and content toggles. Manage the public homepage and footer.', aliases: '' }],
  ['/admin/background-videos', { name: 'Background videos', about: 'Upload and manage the homepage hero + pillar loop videos — the live pipeline behind the public landing page.', aliases: '' }],
  ['/admin/website-media', { name: 'Website media', about: 'Everything stored for the site’s own pictures and videos, and which files nothing points at any more. Download a copy, then free the space. Guest photos and documents are not shown here.', aliases: '' }],
  ['/admin/hub-music', { name: 'Event Hub music', about: 'Upload the instrumental tracks couples can pick as their Event Hub music. Add one file or many, set each track’s mood, listen, and publish.', aliases: '' }],
  ['/admin/studio?tab=reveal-studio', { name: 'Reveal Studio', about: 'The Save-the-Date cinematic reveal openings — design and manage.', aliases: '' }],
  ['/admin/studio?tab=real-stories', { name: 'Real Stories', about: 'Feature and order which consented wedding editorials surface on the public /realstories page, and pick the hero.', aliases: '' }],
  ['/admin/studio?tab=recaps', { name: 'Recaps', about: 'Every couple-published living recap, with the RA 10173 takedown lever.', aliases: '' }],
  ['/admin/studio?tab=patiktok', { name: 'Patiktok', about: 'The Patiktok template library and render-job monitor.', aliases: '' }],
  ['/admin/studio?tab=songs', { name: 'Songs', about: 'The owned music-track library that scores rendered videos. Manage tracks and categories.', aliases: '' }],
  ['/admin/studio?tab=moodboard-library', { name: 'Moodboard library', about: 'Curated location and figure imagery for the 3-pillar mood board. Manage palettes and tags.', aliases: '' }],
  ['/admin/articles', { name: 'Articles', about: 'The Articles desk: held comments, reports on articles, and every article. Take one down with a reason or put it back.', aliases: 'moderation comments held reported take down journal blog posts' }],
  ['/admin/articles?view=rules', { name: 'Articles · Rules', about: 'How many posts one account may publish on Articles, and the comment and hold rules.', aliases: 'post limit posting paused spam' }],
  ['/admin/studio?tab=social-queue', { name: 'Social queue', about: 'Ready-to-post couple creations and supplier features, plus take-downs.', aliases: '' }],
  ['/admin/studio?tab=spotlight-awards', { name: 'Spotlight Awards', about: 'The supplier Spotlight Awards program — nominate and feature.', aliases: '' }],
  ['/admin/studio?tab=journal-spotlights', { name: 'Journal Spotlights', about: 'Journal Spotlight features — curate and order.', aliases: '' }],
  ['/admin/categories', { name: 'Categories & event types', about: 'Supplier categories, event types and religions — one list each, one panel per row.', aliases: 'taxonomy categories services vocabulary tags event types religions faiths traditions what to expect wedding types search words aliases trade requests setup set up ugat' }],
  ['/admin/ugat?tab=onboarding', { name: 'Onboarding', about: 'New-account onboarding settings grouped by type — background music and future per-flow knobs.', aliases: 'setup set up ugat root map' }],
  ['/admin/ugat?tab=brain', { name: 'Setnayan AI brain', about: 'Curated knowledge feeding the Setnayan AI chat. Browse chunks by topic.', aliases: 'setup set up ugat root map' }],
  ['/admin/ugat?tab=menus', { name: 'Menus & icons', about: 'The single source for the name and icon of every menu across all account types.', aliases: 'labels icons rename nav navigation setup set up ugat' }],
  ['/admin/ugat/map', { name: 'Entity map', about: 'The live entity map — every platform entity type, its live count, and the audited connections between them.', aliases: 'ugat setup set up root map entity connection' }],
  ['/admin/search-memory', { name: 'Search memory', about: 'Every phrasing the search box has answered with the assistant. Correct one that points somewhere wrong, or delete it.', aliases: 'learned taught teach correct phrases what has the search box learned ai memory setup set up ugat' }],
  ['/admin/accounts?tab=demo-vendors', { name: 'Demo suppliers', about: 'Demo / placeholder supplier records used for pilot showcase. Manage seeded entries here.', aliases: '' }],
  ['/admin/switches', { name: 'Demo mode', about: 'Pilot demo-mode toggle. Surfaces seeded showcase data and hides retired SKU surfaces.', aliases: '' }],
  ['/admin/business', { name: 'Settings', about: 'Platform identity, business details, and Sentry smoke-test. Edit gated to internal admins.', aliases: '' }],
  ['/admin/colours', { name: 'Colours', about: 'The app’s colours by job — page, header band, frames, money, decision, private chat, toggle and icon tiles — with a live preview. Every screen except the guest Event Hub. Unreadable words or two look-alike buttons will not save.', aliases: 'colour color colors theme palette brand look button band frame background mood accent toggle' }],
  ['/admin/business#compliance', { name: 'Compliance', about: 'The RA 10173 / NPC registration facts — PIC identity, DPO designation, breach plan, and sub-processors. Sensitive IDs stay in the database.', aliases: 'npc bir legal privacy dpo' }],
  ['/admin/email-delivery', { name: 'Notifications', about: 'Cross-actor signal reader — customer→supplier and admin signals in one inbox.', aliases: '' }],
  ['/admin/integrations', { name: 'Integrations', about: 'Turn external services on — email, AI, social publishing, payments — without a redeploy.', aliases: 'connect services resend openai gcash maya switches' }],
  ['/admin/secrets', { name: 'Maintenance', about: 'Everything that runs out or renews: every API key and password, the Apple sign-in secret, the Apple membership and certificates, the domain — each with its due date and how to do it.', aliases: 'secrets keys api credentials rotate env renewals renew expiry domain apple certificate maintenance' }],
  ['/admin/budget-planner', { name: 'Budget Planner', about: 'The couple budget-planner reference table and defaults.', aliases: '' }],
  ['/admin/papic-storage', { name: 'Papic storage', about: '', aliases: '' }],
  ['/dashboard/profile', { name: 'My account', about: 'Your personal account — display name, change password, and sign out other devices.', aliases: '' }],
  ['/admin/app-performance', { name: 'Numbers', about: 'Your platform at a glance — growth, health, and where to focus next.', aliases: 'app performance stats metrics speed health uptime' }],
  ['/admin/app-performance?tab=visits', { name: 'Visits', about: 'Site traffic — visitors and page views per day, top pages, where visitors came from, phone or computer, countries. Counted in our own database, no cookies.', aliases: 'traffic visitors page views analytics referrers sources pageviews' }],
  ['/admin/app-performance?tab=growth', { name: 'Growth', about: 'The growth dashboard — sign-ups, activation, and retention.', aliases: '' }],
  ['/admin/app-performance?tab=intelligence', { name: 'Intelligence', about: 'Market intelligence — demand signals and category trends.', aliases: '' }],
  ['/admin/demand', { name: 'Demand Radar', about: 'Demand Radar — all-markets demand: month heat, top regions, hot looks, and event types. The admin view of the supplier Market Intel feature (Pro-and-up).', aliases: '' }],
  ['/admin/app-performance?tab=seo', { name: 'SEO & GEO', about: 'SEO & GEO — nightly llms.txt-vs-catalog drift audit, route/token coverage, and Search Console trend.', aliases: 'search google ranking llms' }],
  ['/admin/app-performance?tab=funnels', { name: 'Funnels', about: 'Conversion funnels — where couples and suppliers drop off.', aliases: '' }],
  ['/admin/app-performance?tab=operations', { name: 'Operations & Hiring', about: 'Operations and hiring metrics — throughput and capacity.', aliases: '' }],
  ['/admin/app-performance?tab=connection-logs', { name: 'Problems', about: 'Every action that failed, tap that did nothing and dead end — grouped, most-hit first.', aliases: 'connection logs faults errors bugs broken failures issues crashes dead taps' }],
  ['/admin/app-performance?tab=offline', { name: 'Offline daemon', about: 'The offline reconciliation daemon status and history.', aliases: '' }],
  ['/admin/payments', { name: 'Payments', about: 'Order payments awaiting reconciliation.', aliases: 'pending unpaid reconcile proof screenshot gcash bdo receipt money record received arrived' }],
  ['/admin/booking-fees', { name: 'Fees owed', about: '', aliases: '' }],
  ['/admin/launch-offer', { name: 'Launch offer', about: '', aliases: '' }],
  ['/admin/payouts', { name: 'Payouts', about: 'Closed trail from before Setnayan stopped handling supplier money — nothing new arrives here.', aliases: 'release transfer send money supplier vendor owed' }],
  ['/admin/subscriptions', { name: 'Subscriptions', about: 'Pro / Ultra upgrades awaiting confirmation.', aliases: 'pro plan upgrade billing recurring' }],
  ['/admin/payment-options', { name: 'Payment options', about: 'Supplier payment destinations awaiting a fraud screen.', aliases: '' }],
  ['/admin/receipts', { name: 'Receipts', about: 'Issued receipts and BIR-facing records.', aliases: 'invoice or bir official receipt' }],
  ['/admin/settings/payment-methods', { name: 'Payment methods', about: 'The receiving accounts (bank or e-wallet) shown on payment instructions.', aliases: 'bank e-wallet ewallet receiving account accounts gcash bdo maribank uno qr' }],
  ['/admin/pricing?tab=pricing', { name: 'Pricing', about: 'The admin-managed retail catalog — every SKU price lives here, never in code.', aliases: 'price prices papic cost sku catalog catalogue amount' }],
  ['/admin/pricing?tab=price-bands', { name: 'Price bands', about: 'Price bands used across the catalog.', aliases: 'market range benchmark' }],
  ['/admin/studio?tab=discount-codes', { name: 'Discount codes', about: 'Promo and discount codes — create, cap, and expire.', aliases: '' }],
  ['/admin/studio?tab=referrals', { name: 'Referrals', about: 'The referral program — invites, rewards, and payouts.', aliases: '' }],
  ['/admin/vendor-recommendations', { name: 'Supplier recommendations', about: 'The supplier-leaf → recommendable-SKU map and its two-way curation review queue.', aliases: '' }],
]);

/** Places ⌘K still opens that are not admin pages (the admin's own account). Found, never lost, when the menu moved. */
export const ADMIN_SEARCH_EXTRAS: readonly { label: string; href: string; group: string }[] = [
  { label: 'My account', href: '/dashboard/profile', group: 'You' },
];
