import { supplierChatHref } from '@/lib/upcoming-schedule-door';
import { shopPath } from '@/lib/shop-address';
import { papicCardHref } from '@/lib/papic-home-href';
import type { SpecializedToolKey } from '@/lib/specialized-tools';

/**
 * routes.ts — THE single source of truth for every URL in the Setnayan web app.
 *
 * Every <Link href>, router.push, redirect(), fetch() and email/QR URL should resolve
 * through a builder here — never a hardcoded string. Renaming a route = edit the one
 * builder below (+ move the folder); every caller follows automatically.
 *
 * ✅ CHECKED BY `lib/every-route-builder-reaches-a-page.test.ts`: every builder below
 * is called and its path must resolve to a `page`/`route` file under `app/`. A segment
 * a builder writes LITERALLY must match a literal folder — only the builder's own
 * arguments may fill a `[dynamic]` folder — so `/venues` cannot pass by landing in the
 * event page `app/[slug]`. A builder whose folder is deleted fails the build.
 *
 * ⚠ NOBODY IS CHECKING THE REVERSE. Not every route folder has a builder here — well
 * over 200 pages do not (re-measure by walking `app/` against the builders) — so a new
 * page without a builder fails nothing, and hardcoded href strings are not banned.
 * Add a builder when you link to a page; do not read this file as the route list.
 *
 * Paths here are the CURRENT, behavior-preserving URLs — renames land as a separate,
 * reviewed step. Builders take their dynamic segments as ordered string params.
 */
/** `?cal=month` on Clients opens its calendar on the whole month (`routes.vendorDashboard.customersWholeMonth`). */
export const CLIENTS_WHOLE_MONTH_PARAM = 'cal';
export const CLIENTS_WHOLE_MONTH_VALUE = 'month';

export const routes = {
  index: () => `/`,
  about: () => `/about`,
  admin: {
    index: () => `/admin`,
    accountDeletions: () => `/admin/account-deletions`,
    addons: {
      // The Add-ons TAB was removed 2026-07-21; only the legacy-catalog report
      // export survives (its button now lives on the Pricing tab).
      pricingReport: () => `/admin/addons/pricing-report`,
    },
    approvals: () => `/admin/approvals`,
    /** Catalogue › Articles, the Articles desk (owner 8 Dec 2026). */
    articles: () => `/admin/articles`,
    brain: () => `/admin/ugat?tab=brain`,
    budgetPlanner: () => `/admin/budget-planner`,
    connectionLogs: () => `/admin/app-performance?tab=connection-logs`,
    demoVendors: {
      index: () => `/admin/demo-vendors`,
      inquiries: {
        index: () => `/admin/demo-vendors/inquiries`,
        detail: (threadId: string) => `/admin/demo-vendors/inquiries/${threadId}`,
      },
    },
    directory: () => `/admin/directory`,
    discountCodes: {
      index: () => `/admin/discount-codes`,
      edit: (id: string) => `/admin/discount-codes/${id}/edit`,
      new: () => `/admin/discount-codes/new`,
    },
    disputes: () => `/admin/disputes`,
    // eventTypes helper REMOVED 2026-07-03 — /admin/event-types folded into the
    // Taxonomy Studio's Vocabularies → Event types rail; the standalone page
    // redirects to /admin/taxonomy?view=vocab-event. Helper was unused.
    events: () => `/admin/events`,
    /** One event's admin record (find-and-help, owner 11 Dec 2026). Takes the public id or the event uuid. */
    eventRecord: (eventRef: string) => `/admin/events/${encodeURIComponent(eventRef)}`,
    forceMajeure: {
      index: () => `/admin/force-majeure`,
      detail: (flagId: string) => `/admin/force-majeure/${flagId}`,
    },
    funnels: () => `/admin/app-performance?tab=funnels`,
    growth: {
      index: () => `/admin/app-performance?tab=growth`,
      export: () => `/admin/growth/export`,
    },
    help: () => `/admin/help`,
    integrations: () => `/admin/integrations`,
    /** Admin › Maintenance — secrets and renewals (owner 13 Dec 2026). The page still answers at /admin/secrets. */
    maintenance: () => `/admin/secrets`,
    corrections: () => `/admin/corrections`,
    chatFlags: () => `/admin/chat-flags`,
    insights: () => `/admin/insights`,
    intelligence: () => `/admin/app-performance?tab=intelligence`,
    money: () => `/admin/money`,
    moodboardLibrary: () => `/admin/moodboard-library`,
    notifications: () => `/admin/email-delivery`,
    offline: () => `/admin/app-performance?tab=offline`,
    onboarding: () => `/admin/ugat?tab=onboarding`,
    operationsHiring: () => `/admin/app-performance?tab=operations`,
    pakanta: () => `/admin/pakanta`,
    paxChanges: () => `/admin/pax-changes`,
    paymentOptions: () => `/admin/payment-options`,
    payments: () => `/admin/payments`,
    payouts: () => `/admin/payouts`,
    pricing: () => `/admin/pricing`,
    queues: () => `/admin/queues`,
    realStories: () => `/admin/real-stories`,
    recaps: () => `/admin/recaps`,
    receipts: () => `/admin/receipts`,
    // 'refinements' route helper REMOVED 2026-07-03 — /admin/refinements retired
    // to a redirect(/admin/taxonomy); no callers. The redirect page uses a string
    // literal, not this helper.
    reviews: () => `/admin/reviews`,
    settings: {
      index: () => `/admin/settings`,
      demoMode: () => `/admin/switches#demo-mode`,
      paymentMethods: () => `/admin/settings/payment-methods`,
    },
    socialQueue: () => `/admin/social-queue`,
    songs: () => `/admin/songs`,
    subscriptions: () => `/admin/subscriptions`,
    taxonomy: () => `/admin/categories`,
    // Ugat entity map — the live console, standalone under the Ugat Studio
    // (remounted from /admin/ugat when the studio took the hub path 2026-07-10).
    ugatMap: () => `/admin/ugat/map`,
    priceBands: () => `/admin/pricing?tab=price-bands`,
    userReports: () => `/admin/user-reports`,
    users: () => `/admin/users`,
    vendors: {
      index: () => `/admin/vendors`,
      edit: (vendorProfileId: string) => `/admin/vendors/${vendorProfileId}/edit`,
      plan: (vendorProfileId: string) => `/admin/vendors/${vendorProfileId}/plan`,
      /** The shop's admin record (find-and-help, owner 11 Dec 2026). */
      record: (vendorProfileId: string) => `/admin/vendors/${encodeURIComponent(vendorProfileId)}`,
    },
    venues: {
      index: () => `/admin/venues`,
      detail: (id: string) => `/admin/venues/${id}`,
      new: () => `/admin/venues/new`,
    },
    verify: () => `/admin/verify`,
    website: () => `/admin/website`,
    weddingTraditions: () => `/admin/categories?list=religions`,
    // weddingTypes REMOVED 2026-07-03 — /admin/wedding-types retired to a
    // redirect(/admin/taxonomy?view=vocab-faith); the faith launch gate now lives
    // in the Taxonomy Studio Vocabularies rail.
    work: () => `/admin/work`,
  },
  api: {
    admin: {
      cron: {
        disputeCounter: () => `/api/admin/cron/dispute-counter`,
      },
      demo: {
        cleanup: () => `/api/admin/demo/cleanup`,
        cleanupBatch: () => `/api/admin/demo/cleanup-batch`,
        regenerate: () => `/api/admin/demo/regenerate`,
        seed: () => `/api/admin/demo/seed`,
      },
      demoMode: {
        toggle: () => `/api/admin/demo-mode/toggle`,
      },
      sentrySmokeTest: () => `/api/admin/sentry-smoke-test`,
      smokeTest: () => `/api/admin/smoke-test`,
    },
    budget: {
      ics: (eventId: string) => `/api/budget/${eventId}/ics`,
    },
    crew: {
      registerDevice: () => `/api/crew/register-device`,
    },
    cron: {
      oauthRefresh: () => `/api/cron/oauth-refresh`,
      photoDeliveryTick: () => `/api/cron/photo-delivery-tick`,
    },
    download: {
      mac: () => `/api/download/mac`,
    },
    guestSelfie: () => `/api/guest-selfie`,
    health: {
      index: () => `/api/health`,
      deep: () => `/api/health/deep`,
    },
    oauth: {
      drive: {
        callback: () => `/api/oauth/drive/callback`,
        disconnect: () => `/api/oauth/drive/disconnect`,
        start: () => `/api/oauth/drive/start`,
      },
      photoDelivery: {
        callback: () => `/api/oauth/photo-delivery/callback`,
        start: () => `/api/oauth/photo-delivery/start`,
      },
      youtube: {
        callback: () => `/api/oauth/youtube/callback`,
        disconnect: () => `/api/oauth/youtube/disconnect`,
        start: () => `/api/oauth/youtube/start`,
      },
    },
    og: {
      manifesto: () => `/api/og/manifesto`,
      realstorySlug: {
        detail: (slug: string) => `/api/og/realstory-slug/${slug}`,
      },
      recap: {
        detail: (slug: string) => `/api/og/recap/${slug}`,
      },
    },
    papic: {
      acceptTerms: () => `/api/papic/accept-terms`,
      guestCapture: () => `/api/papic/guest-capture`,
      kwento: {
        index: () => `/api/papic/kwento`,
        delete: () => `/api/papic/kwento/delete`,
      },
    },
    photoDelivery: {
      disconnect: () => `/api/photo-delivery/disconnect`,
      status: () => `/api/photo-delivery/status`,
    },
    profile: {
      export: () => `/api/profile/export`,
    },
    seatLookup: {
      detail: (slug: string) => `/api/seat-lookup/${slug}`,
    },
    slugs: {
      check: () => `/api/slugs/check`,
    },
    social: {
      card: {
        detail: (postId: string) => `/api/social/card/${postId}`,
      },
    },
    telemetry: {
      autoResolve: () => `/api/telemetry/auto-resolve`,
      clientFault: () => `/api/telemetry/client-fault`,
    },
    tiktok: {
      auth: {
        callback: () => `/api/tiktok/auth/callback`,
        start: () => `/api/tiktok/auth/start`,
      },
    },
    upload: () => `/api/upload`,
    v1: {
      admin: {
        siteWidgets: {
          detail: (widgetId: string) => `/api/v1/admin/site-widgets/${widgetId}`,
          reorder: () => `/api/v1/admin/site-widgets/reorder`,
        },
      },
      events: {
        index: () => `/api/v1/events`,
        detail: (eventId: string) => `/api/v1/events/${eventId}`,
        guests: (eventId: string) => `/api/v1/events/${eventId}/guests`,
      },
      health: () => `/api/v1/health`,
      me: () => `/api/v1/me`,
      reviews: () => `/api/v1/reviews`,
      vendors: {
        index: () => `/api/v1/vendors`,
        detail: (publicId: string) => `/api/v1/vendors/${publicId}`,
      },
    },
    vendor: {
      /** ☁️ One press of "Copy this event to Google Drive" (POST, signed-in supplier). */
      driveCopy: () => `/api/vendor/drive-copy`,
    },
    wall: {
      claim: () => `/api/wall/claim`,
      feed: (eventId: string) => `/api/wall/${eventId}/feed`,
    },
    // 💳 Where Maya sends a supplier back after its 3DS page for a saved card (owner 2026-12-01, 723109bc).
    mayaVault: {
      return: () => `/api/maya-vault/return`,
    },
    webhooks: {
      persona: () => `/api/webhooks/persona`,
      veriff: () => `/api/webhooks/veriff`,
      maya: () => `/api/webhooks/maya`,
    },
    website: {
      qr: {
        detail: (slug: string) => `/api/website/qr/${slug}`,
        guest: {
          detail: (guestId: string) => `/api/website/qr/guest/${guestId}`,
        },
      },
    },
  },
  auth: {
    callback: () => `/auth/callback`,
    signOut: () => `/auth/sign-out`,
  },
  dashboard: {
    index: () => `/dashboard`,
    activity: (eventId: string) => `/dashboard/${eventId}/activity`,
    /**
     * 🛒 EVENT SERVICES — the one place to buy for an event (owner 2026-11-23). It lives at the plans page's address
     * (`studio/website-pro`, which every plan door already used). `add` opens the singles with that one ready:
     * photos (Papic "Add more"), live (the Live Watch page), ai (Setnayan AI), hub (an Event Hub lock).
     */
    eventServices: (eventId: string, add?: 'photos' | 'live' | 'ai' | 'hub') =>
      `/dashboard/${eventId}/studio/website-pro${add ? `?add=${add}` : ''}`,
    addOns: {
      // `index` (/studio) removed 2026-10-02 with the full-page More Services
      // (owner, tracker d1) — zero callers; the services open through
      // `studioHubHref` (lib/studio-hub.ts), and the old path forwards.
      // `animatedMonogram` + `detail` helpers removed 2026-07-11 (dead — zero
      // callers; the Studio hub routes add-ons via add-ons-catalog.ts's
      // addOnHref/appStoreDetailHref, not these). See changelog studio-hygiene.
      // `bundle` helper removed 2026-07-15 (dead — zero callers; the /studio/bundle
      // route + Essentials/Complete bundles were retired). See changelog dead-route-cleanup.
      indoorBlueprint: (eventId: string) => `/dashboard/${eventId}/studio/indoor-blueprint`,
      // Live Studio — the UNIFIED controller (owner 2026-07-25). Registry entries
      // for the live route folders, which were missing. ⚠ Do NOT link straight to
      // `control` from a doorway: while NEXT_PUBLIC_LIVE_STUDIO_ROAM_ENABLED is off
      // this surface notFound()s. Doorways call
      // lib/live-studio-control.ts → liveStudioControllerHref(), which picks
      // between this and `panood.broadcast` on the flag.
      liveStudioControl: {
        index: (eventId: string) => `/dashboard/${eventId}/studio/live-studio-control`,
        // ⭐ WAVE 8 (§ 4g): the controller is CHROME-LESS and therefore lives
        // outside /dashboard — an App Router page cannot opt out of an ancestor
        // layout, and `[eventId]/layout.tsx` mounts the masthead + bottom nav.
        // Same escape `/panood/program/[eventId]` already uses.
        control: (eventId: string) => `/panood/control/${eventId}`,
      },
      moodBoard: {
        index: (eventId: string) => `/dashboard/${eventId}/studio/mood-board`,
        conceptPdf: (eventId: string) => `/dashboard/${eventId}/studio/mood-board/concept-pdf`,
      },
      pakanta: (eventId: string) => `/dashboard/${eventId}/studio/pakanta`,
      panood: {
        // `/studio/panood` is now a REDIRECT, not a page (#4170 retired the Cast
        // App Store detail). It stays a registry entry because the YouTube OAuth
        // callback + disconnect routes still send a host back here BY NAME.
        index: (eventId: string) => `/dashboard/${eventId}/studio/panood`,
        // The LEGACY Cast control room. Still the real route while the unified
        // Live Studio flag is off; when the flag is on it redirects to
        // addOns.liveStudioControl.control. Link to a control room via
        // liveStudioControllerHref(), never this builder.
        broadcast: (eventId: string) => `/dashboard/${eventId}/studio/panood/broadcast`,
        // ⛔ `reviews` REMOVED 2026-08-06. #4170 deleted
        // studio/panood/reviews/{page,loading}.tsx along with the Cast detail page
        // that was its only doorway; the builder outlived the route it addressed
        // and had no callers, so it could only ever have handed somebody a 404.
        setup: (eventId: string) => `/dashboard/${eventId}/studio/panood/setup`,
      },
      papic: {
        /** The Papic page is gone (2026-10-26) — its card on Home › Today. */
        index: (eventId: string) => papicCardHref(eventId),
        crew: (eventId: string) => `/dashboard/${eventId}/studio/papic/crew`,
        magazine: (eventId: string) => `/dashboard/${eventId}/studio/papic/magazine`,
        moderation: (eventId: string) => `/dashboard/${eventId}/studio/papic/moderation`,
        recap: (eventId: string) => `/dashboard/${eventId}/studio/papic/recap`,
      },
      patiktok: {
        index: (eventId: string) => `/dashboard/${eventId}/studio/patiktok`,
        booth: (eventId: string) => `/dashboard/${eventId}/studio/patiktok/booth`,
        detail: (eventId: string, templateId: string) => `/dashboard/${eventId}/studio/patiktok/${templateId}`,
      },
      photoDelivery: (eventId: string) => `/dashboard/${eventId}/studio/photo-delivery`,
      playlist: (eventId: string) => `/dashboard/${eventId}/studio/playlist`,
      saveTheDate: (eventId: string) => `/dashboard/${eventId}/studio/save-the-date`,
      // `setnayanAi` removed (final check R2, 25 Nov): the buy page is retired; doors use `eventServices`.
    },
    budget: (eventId: string) => `/dashboard/${eventId}/budget`,
    /** The Hub (the Maker) — the hosts' "Hub" tab. */
    launch: (eventId: string) => `/dashboard/${eventId}/launch`,
    contracts: {
      index: (eventId: string) => `/dashboard/${eventId}/contracts`,
      detail: (eventId: string, contractId: string) => `/dashboard/${eventId}/contracts/${contractId}`,
    },
    createEvent: () => `/dashboard/create-event`,
    dateSelection: (eventId: string) => `/dashboard/${eventId}/date-selection`,
    detail: (eventId: string) => `/dashboard/${eventId}`,
    details: (eventId: string) => `/dashboard/${eventId}/details`,
    disputes: (eventId: string) => `/dashboard/${eventId}/disputes`,
    documents: (eventId: string) => `/dashboard/${eventId}/documents`,
    eventQr: (eventId: string) => `/dashboard/${eventId}/event-qr`,
    findDate: (eventId: string) => `/dashboard/${eventId}/find-date`,
    guests: {
      index: (eventId: string) => `/dashboard/${eventId}/guests`,
      checkin: (eventId: string) => `/dashboard/${eventId}/guests/checkin`,
      claims: (eventId: string) => `/dashboard/${eventId}/guests/claims`,
      detail: (eventId: string, guestId: string) => `/dashboard/${eventId}/guests/${guestId}`,
      /** The host's list as a file Excel opens — the import's one template (owner 14 Dec 2026). A file, never a page. */
      'export': (eventId: string) => `/dashboard/${eventId}/guests/export`,
      'import': (eventId: string) => `/dashboard/${eventId}/guests/import`,
      /** Invite your guests: the one shared join link and its reset (Phase 8 · Host 1). */
      invite: (eventId: string) => `/dashboard/${eventId}/guests/invite`,
      new: (eventId: string) => `/dashboard/${eventId}/guests/new`,
    },
    hosts: (eventId: string) => `/dashboard/${eventId}/hosts`,
    invitation: {
      index: (eventId: string) => `/dashboard/${eventId}/invitation`,
      print: (eventId: string) => `/dashboard/${eventId}/invitation/print`,
    },
    live: (eventId: string) => `/dashboard/${eventId}/live`,
    manpower: (eventId: string) => `/dashboard/${eventId}/manpower`,
    messages: {
      index: (eventId: string) => `/dashboard/${eventId}/messages`,
      detail: (eventId: string, threadId: string) => `/dashboard/${eventId}/messages/${threadId}`,
    },
    /** The event's Memories — its photos and videos (the album is Memories; the Papic page is gone). */
    memories: (eventId: string) => `/dashboard/${eventId}/memories`,
    monogram: (eventId: string) => `/dashboard/${eventId}/monogram`,
    /**
     * The Story maker. `step` opens one of its steps by the hash it already reads (`STORY_STEPS` in
     * `story/_components/story-rail.tsx`): `'publish'` is the publish step, where the clear desk and the consent tick live.
     */
    story: (eventId: string, step?: 'publish') => `/dashboard/${eventId}/story${step ? `#${step}` : ''}`,
    notifications: () => `/dashboard/notifications`,
    /** The account's creator page (`app/dashboard/(account)/creator`): offers from suppliers land here. */
    creator: () => `/dashboard/creator`,
    orders: {
      index: (eventId: string) => `/dashboard/${eventId}/orders`,
      detail: (eventId: string, orderId: string) => `/dashboard/${eventId}/orders/${orderId}`,
    },
    paperwork: (eventId: string) => `/dashboard/${eventId}/paperwork`,
    /** Where the host answers a coordinator's ask for access (2026-07-27). */
    accessRequests: (eventId: string) => `/dashboard/${eventId}/access-requests`,
    profile: {
      index: () => `/dashboard/profile`,
    },
    schedule: (eventId: string) => `/dashboard/${eventId}/schedule`,
    seating: {
      index: (eventId: string) => `/dashboard/${eventId}/seating`,
      caterer: (eventId: string) => `/dashboard/${eventId}/seating/caterer`,
      /** The entrance seating chart — By table · A to Z on one sheet (owner 2026-10-13). */
      chart: (eventId: string) => `/dashboard/${eventId}/seating/chart`,
      export: (eventId: string) => `/dashboard/${eventId}/seating/export`,
      print: (eventId: string) => `/dashboard/${eventId}/seating/print`,
      walkthrough: (eventId: string) => `/dashboard/${eventId}/seating/walkthrough`,
    },
    sponsors: (eventId: string) => `/dashboard/${eventId}/sponsors`,
    vendors: {
      index: (eventId: string) => `/dashboard/${eventId}/vendors`,
      /** Find with ONE category open — where its thumb-row ＋ adds a supplier of your own (owner 2026-10-13). */
      findCategory: (eventId: string, tile: string) =>
        `/dashboard/${eventId}/vendors?tab=shortlist&open=${encodeURIComponent(tile)}`,
      /** My list with one category's Compare open (S8) — the service card's "Compare with N others" door (S6). */
      compareInList: (eventId: string, tile: string) => `/dashboard/${eventId}/vendors?tab=budget&compare=${encodeURIComponent(tile)}`,
      /** My list — the suppliers this event is booking, each one's chat and page a press away (`?tab=budget`). */
      myList: (eventId: string) => `/dashboard/${eventId}/vendors?tab=budget`,
      categories: (eventId: string) => `/dashboard/${eventId}/vendors/categories`,
      packages: {
        detail: (eventId: string, bookingId: string) => `/dashboard/${eventId}/vendors/packages/${bookingId}`,
      },
      review: (eventId: string, vendorId: string) => `/dashboard/${eventId}/vendors/${vendorId}/review`,
      workspace: (eventId: string, vendorId: string) => `/dashboard/${eventId}/vendors/${vendorId}/workspace`,
    },
    website: {
      heroPhoto: (eventId: string) => `/dashboard/${eventId}/website/hero-photo`,
      ourPhotos: (eventId: string) => `/dashboard/${eventId}/website/our-photos`,
      photoMoments: (eventId: string) => `/dashboard/${eventId}/website/photo-moments`,
      privacy: (eventId: string) => `/dashboard/${eventId}/website/privacy`,
      siteChrome: (eventId: string) => `/dashboard/${eventId}/website/site-chrome`,
      widgets: (eventId: string) => `/dashboard/${eventId}/website/widgets`,
    },
  },
  download: () => `/download`,
  explore: {
    compare: () => `/explore/compare`,
  },
  faviconIco: () => `/favicon.ico`,
  features: () => `/features`,
  forVendors: () => `/for-suppliers`,
  forgotPassword: () => `/forgot-password`,
  /** The public Live Watch page — where "Try the control room with two phones" opens a fresh demo (A1-032). */
  liveWatch: () => `/panood`,
  guest: {
    /** 🪪 The guest's avatar maker (`guestAvatarsEnabled`). */
    avatar: (slug: string) => `/${slug}/avatar`,
    /** 👥 "Everyone who will be there" — guests and hosts only (`app/[slug]/everyone`). */
    everyone: (slug: string) => `/${slug}/everyone`,
    findSeat: (slug: string) => `/${slug}/find-seat`,
    home: (slug: string) => `/${slug}`,
    livePulse: (slug: string) => `/${slug}/live-pulse`,
    liveWall: (slug: string) => `/${slug}/live-wall`,
    recap: (slug: string) => `/${slug}/recap`,
    redeem: (slug: string) => `/${slug}/redeem`,
    signOut: (slug: string) => `/${slug}/sign-out`,
    welcome: (slug: string) => `/${slug}/welcome`,
  },
  health: () => `/health`,
  help: {
    index: () => `/help`,
    detail: (slug: string) => `/help/${slug}`,
    /** Every topic of this help (the Guide & Help drawing's "All 14"). */
    topics: () => `/help/topics`,
    /** One topic: its guides on top, its answers open in place. */
    topic: (key: string) => `/help/topics/${key}`,
    /** One guide: numbered steps, a real app picture, Take me there at the thumb. */
    guide: (key: string) => `/help/guides/${key}`,
  },
  host: {
    accept: {
      detail: (token: string) => `/host/accept/${token}`,
    },
  },
  /* 2026-09-01 — /how-it-works folded into /features as a section. The key is
     kept so existing callers keep resolving, and now points at the merged page
     rather than at a 308. Deep-link the section with `#how-it-works`. */
  howItWorks: () => `/features`,
  join: {
    detail: (eventId: string) => `/join/${eventId}`,
    success: (eventId: string) => `/join/${eventId}/success`,
  },
  login: () => `/login`,
  /**
   * 🔐 The sign-in code step (two-step sign-in, plan #8879 § 3.5): after a password sign-in on an account that has an
   * authenticator, the six digits are asked here. `next` keeps where the sign-in was going; `setup` says the account
   * has no authenticator yet and a page asked for a strong session (`requireStrongSession`).
   */
  /** The sign-in code step. `setup`: the account has no authenticator yet. `check`: the two-step gate could not check
   *  this sign-in (lib/auth/two-step-gate.ts), so the step opens on "Couldn't check" + Try again, never forwarding. */
  loginCode: (next = '/', setup = false, check = false) => {
    const q = [setup ? 'setup=1' : '', check ? 'check=1' : '', next !== '/' ? `next=${encodeURIComponent(next)}` : '']
      .filter(Boolean)
      .join('&');
    return q ? `/login/code?${q}` : `/login/code`;
  },
  /** Profile › Sign-in & security, where two-step sign-in is turned on; `next` = the page that asked, gone back to after. */
  twoStepSetup: (next = '/') => `/dashboard/profile?tab=security${next !== '/' ? `&next=${encodeURIComponent(next)}` : ''}`,
  onboarding: {
    wedding: () => `/onboarding/wedding`,
  },
  ourStory: () => `/our-story`,
  /**
   * 🚪 THE PUBLIC START DOOR: "What kind of event are you planning?" — every type goes to its own onboarding, and the
   * account is asked for at save. Every host "Start planning" button opens this (final check A1-031, A1-050, A1-112),
   * never `/signup` first and never the wedding flow for a debut.
   */
  start: () => `/start`,
  papic: {
    claim: {
      detail: (token: string) => `/papic/claim/${token}`,
    },
    guest: () => `/papic/guest`,
    seat: {
      detail: (token: string) => `/papic/seat/${token}`,
    },
  },
  /** The public 3D Plan demo, and its share-link twin where fresh demo codes are made. */
  pa3d: {
    index: () => `/pa3d`,
    try: () => `/pa3d/try`,
  },
  pricing: () => `/pricing`,
  privacy: () => `/privacy`,
  proposals: {
    detail: (publicId: string) => `/proposals/${publicId}`,
  },
  receipts: {
    detail: (receiptId: string) => `/receipts/${receiptId}`,
    /** A Setnayan purchase's slip (it forwards to the receipt once one is issued) — Budget's "receipt" door. */
    order: (orderId: string) => `/receipts/order/${orderId}`,
    /** The receipt of a payment to a supplier on Setnayan — Budget's "Receipt ›" in a supplier's pane. */
    payment: (paymentId: string) => `/receipts/payment/${paymentId}`,
  },
  resetPassword: () => `/reset-password`,
  signup: () => `/signup`,
  /** The public supplier search (hosts browse suppliers here). `/vendors` redirects to the supplier SALES page, never this. */
  suppliers: () => `/suppliers`,
  siteEditor: {
    // Unified Website Editor (2026-07-25) — the legacy /site-editor is retired to
    // a redirect; point callers straight at the one editor.
    detail: (eventId: string) => `/dashboard/${eventId}/website/editor`,
  },
  sitemapHelpXml: () => `/sitemap-help.xml`,
  sitemapStaticXml: () => `/sitemap-static.xml`,
  sitemapVendorsXml: () => `/sitemap-vendors.xml`,
  sitemapWeddingsXml: () => `/sitemap-weddings.xml`,
  sitemapXml: () => `/sitemap.xml`,
  terms: () => `/terms`,
  tl: {
    about: () => `/tl/about`,
    features: () => `/tl/features`,
    howItWorks: () => `/tl/features`,
  },
  v: {
    detail: (slug: string) => `${shopPath(slug)}`,
  },
  vendor: {
    claim: {
      detail: (token: string) => `/vendor/claim/${token}`,
      finalize: (token: string) => `/vendor/claim/${token}/finalize`,
    },
  },
  vendorDashboard: {
    index: () => `/vendor-dashboard`,
    attributes: () => `/vendor-dashboard/attributes`,
    clients: {
      calendarIcs: (eventId: string) => `/vendor-dashboard/clients/${eventId}/calendar.ics`,
      /** 💬 One booking's chat, opened on its Chat page (what the stub-free email "open the chat" link lands on). */
      chat: (eventId: string) => `/vendor-dashboard/clients/${eventId}?tab=chat`,
      cocktail: (eventId: string) => `/vendor-dashboard/clients/${eventId}/cocktail`,
      editorialMedia: (eventId: string) => `/vendor-dashboard/clients/${eventId}/editorial-media`,
      moodBoard: (eventId: string) => `/vendor-dashboard/clients/${eventId}/mood-board`,
      detail: (eventId: string) => `/vendor-dashboard/clients/${eventId}`,
      productionSheet: (eventId: string) => `/vendor-dashboard/clients/${eventId}/production-sheet`,
      seatPlan: (eventId: string) => `/vendor-dashboard/clients/${eventId}/seat-plan`,
    },
    // 👥 Clients (the customers hub). Its views and sheets are query words — `{ seg: 'dates' }`, `{ gear: '1' }`,
    // `{ door: 'asking' }` — in the order given, so no caller types `?gear=1` by hand (A6-38).
    customers: (q?: Readonly<Record<string, string>>) => {
      const qs = q ? new URLSearchParams(q).toString() : '';
      return `/vendor-dashboard/customers${qs ? `?${qs}` : ''}`;
    },
    // 📅 "All dates" (checker S7, owner ruling 29 Nov 2026): the Clients calendar opened on the WHOLE MONTH, scrolled to it
    // (`#calendar`). Every other way in rests on the week strip (DECISION_LOG "SUPPLIER CLIENTS, CLEANER", 19 Nov).
    /** 🔗 Customers' landings, written out so no door hops through a retired stub (`/clients`, `/bookings`, `/earnings`, `/proposals`). */
    customersList: () => `/vendor-dashboard/customers?tab=clients`,
    customersBookings: () => `/vendor-dashboard/customers?tab=bookings&seg=money#bookings`,
    customersPayday: () => `/vendor-dashboard/customers?seg=money#payday`,
    customersQuotes: () => `/vendor-dashboard/customers?tab=proposals#customer-tools`,
    customersWholeMonth: () => `/vendor-dashboard/customers?${CLIENTS_WHOLE_MONTH_PARAM}=${CLIENTS_WHOLE_MONTH_VALUE}#calendar`,
    contracts: {
      detail: (contractId: string) => `/vendor-dashboard/contracts/${contractId}`,
      new: () => `/vendor-dashboard/contracts/new`,
    },
    // 🔎 Deep Search: the shop's included searches and their results (owner 2026-11-22, "Deep Search 1 a month").
    deepSearch: () => `/vendor-dashboard/deep-search`,
    collections: () => `/vendor-dashboard/collections`,
    creators: () => `/vendor-dashboard/creators`,
    partnerships: () => `/vendor-dashboard/partnerships`,
    messages: {
      index: () => `/vendor-dashboard/messages`,
      // Every way into a conversation lands on the picked client's Chat (lib/upcoming-schedule-door.ts).
      detail: (threadId: string, eventId?: string | null) => supplierChatHref(eventId, threadId),
    },
    moodboardLibrary: () => `/vendor-dashboard/moodboard-library`,
    notifications: () => `/vendor-dashboard/notifications`,
    onTheDay: () => `/vendor-dashboard/on-the-day`,
    profile: () => `/vendor-dashboard/profile`,
    repertoire: () => `/vendor-dashboard/repertoire`,
    recommendations: () => `/vendor-dashboard/recommendations`,
    trackRecord: () => `/vendor-dashboard/track-record`,
    // 🏪 S10 (27 Nov walk): `/vendor-dashboard/reviews` is a middleware forward, not a page — the builder names where
    // the old address lands, so no door pays the hop.
    reviews: () => `/vendor-dashboard/website#reviews`,
    /** 🏷 The Service cards tab (five tabs, owner 1 Dec 2026): the shop's cards + Add, a page of its own again. */
    services: () => `/vendor-dashboard/services`,
    /** One service card's editor (`app/vendor-dashboard/services/[serviceId]`). */
    serviceCard: (serviceId: string) => `/vendor-dashboard/services/${encodeURIComponent(serviceId)}`,
    /** 📊 The Shop's Business screen (`ONE_ANALYTICS_HREF`), where `/performance` forwards. */
    performance: () => `/vendor-dashboard/shop/business`,
    shop: {
      index: () => `/vendor-dashboard/shop`,
      // 🏅 Every badge, its seven steps and what is left (owner 23 Nov 2026).
      badges: () => `/vendor-dashboard/shop/badges`,
      /** 🛠 A maker that opens over Shop on arrival (`shop-makers.tsx` reads `?maker=`): Card forms · Offers · Templates ·
       *  any widget whose own panel opens over Shop (`WIDGETS_OPEN_OVER_SHOP`: Toolkit › <widget> › Open). */
      maker: (maker: 'forms' | 'offers' | 'templates' | SpecializedToolKey) => `/vendor-dashboard/shop?maker=${maker}`,
      // 📊 Analytics + Track record, the Shop's Business tile (five tabs, owner 1 Dec 2026).
      business: () => `/vendor-dashboard/shop/business`,
      // 📣 My QRs · prints · gifts, the Shop's Promote tile.
      promote: () => `/vendor-dashboard/shop/promote`,
      // 🛍 The Store — Tools · Graphs · Badges (owner 23 Nov 2026). A shelf opens filtered; an item opens its detail.
      // The Toolkit. A shelf is one of `STORE_SHELVES` (lib/supplier-store.ts, spelt here since that file reads this one);
      // an item is a widget (`tools`), a graph, a QR design (`qr`) or a template (`payment_plans` · `availability`).
      store: {
        index: () => `/vendor-dashboard/shop/store`,
        shelf: (shelf: 'tools' | 'yours' | 'chat' | 'present' | 'hub' | 'shop_page' | 'payment_plans' | 'availability' | 'qr' | 'graphs' | 'badges') => `/vendor-dashboard/shop/store/${shelf}`,
        item: (shelf: 'tools' | 'graphs' | 'qr' | 'badges' | 'payment_plans' | 'availability', key: string) => `/vendor-dashboard/shop/store/${shelf}/${encodeURIComponent(key)}`,
      },
    },
    subscription: () => `/vendor-dashboard/subscription`,
    team: () => `/vendor-dashboard/team`,
    /** 🪪 Getting Verified: Your details › Your documents, where `/verify` forwards. */
    verify: () => `/vendor-dashboard/profile#docs`,
    /** 🏬 Your details › Where you work — the branches (owner 8 Dec 2026: a branch request lands here). */
    branches: () => `/vendor-dashboard/profile#where`,
    website: () => `/vendor-dashboard/website`,
  },
  wall: {
    detail: (eventId: string) => `/wall/${eventId}`,
  },
} as const;

export type Routes = typeof routes;
