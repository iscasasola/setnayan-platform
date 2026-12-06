// The checker's recommendations on this set's drawings. The owner accepted them on 6 Dec, then said:
// "i only used your recommendation but i never read them." So every one is PROVISIONAL, not a reviewed approval.
// Source: report § 8.6 on origin/audit/consolidation-2026-12-06 @ b905ec377 (rows: visitor 17, guest 11, host 14, supplier 6, admin 3, and the pricing quiz).
// ANSWERS[url] = one entry per question of that screen, in the question's order. null = § 8.6 gives no answer to it.
// A string that starts with "note:" marks a line that was never a question.
export const PICKED = {
  visitor: 'Approve all 17, my answers',
  guest: 'Approve all 11, my answers',
  host: 'Approve 14, my answers',
  supplier: 'Approve 6, my answers',
  admin: 'Approve all 3, my answers',
};
const H = '/dashboard/[eventId]/';
const RENAME = 'Renamed to /supplier/claim/…, with a 301 from the emailed links.';
const PRINT = 'Yes. Both print pages get one Print button.';
const W5 = 'read from the live setting (W5), not assumed.';
export const ANSWERS = {
  // visitor
  '/vendor/claim/[token]': [RENAME],
  '/vendor/claim/[token]/finalize': [RENAME],
  '/creators': ['It stays out. It reads as a rank claim.'],
  '/our-story': ['note:', 'Yes. /about carries the Google Drive and YouTube lines and the Privacy Policy link before /our-story forwards to it.'],
  '/tl/features': ['Yes. Taglish Features moves to the story layout once its rows are written in Taglish.'],
  '/suppliers': ['Yes. One shelf of verified supplier cards per event, above its place links.', 'Yes. The full directory gets the main button "Start planning free".'],
  '/v/[slug]/booth': ['Yes. It shows a soft "not set up" card while its switch is off, never a not-found.', 'Yes, look-around only. No Book or Message spot is invented.'],
  '/pricing': ['No. Pricing names the first level "Free Event" (3 Dec ruling), not "Free".'],
  // '/pricing/plan': both answers are superseded. Owner, 6 Dec, own words: "remove pricing quiz" (see REMOVED).
  // guest
  '/claim/*': ['Yes. A dead "Claim your profile" link keeps "Back home".'],
  '/join/[eventId]': ['Yes. Join event keeps one "Already have a Setnayan account? Sign in".'],
  '/join/[eventId]/connect/confirm': ['Yes. It gets "Open my invitation" (E8, the same as ended guest links).'],
  '/join/crew/*': ['Yes. A crew dead end says "Go to Setnayan".'],
  '/papic/join/[token]': ['Yes. "Shoot from the Setnayan app" stays hidden until a store link is set.', 'Yes. A dead Papic link has no button; the wordmark goes home.'],
  '/[slug]/venue': ['Yes. "Make your avatar" hides for a reader with no personal key.'],
  '/live': ['Yes. The venue TV screen stays dark.'],
  '/papic/demo/*': ['Yes. An expired Papic demo gets "Try it again", which opens the Papic demo on the front page.', 'owner:"all photos taken should be directly saved to your phone." There is no separate save button: every photo goes straight to the phone that took it, as part of the shutter tap. Setnayan keeps nothing.'],
  // host
  [H + 'activity']: ['No. Recent activity shows the category\'s name from the taxonomy, never the raw key in brackets.'],
  [H + 'clearance']: ['Yes. After "Close out the day" the sheet closes onto Today.'],
  [H + 'details']: ['No. A helper does not see the "Plan it myself" switch.', 'Yes. A failed read says "Couldn\'t read" (house wording).'],
  '/dashboard/creator': ['Yes. Your Chapters is a list sheet under My Home ⚙ › Your story.', 'Yes. Its form opens from "Create chapter".'],
  [H + 'access-requests']: ['Yes. Each access request opens its own row sheet.'],
  [H + 'sponsors']: ['No. Sponsors are a filter on the one guest list (25 Nov: "a sponsor is a guest with the sponsor role"), not a third Guests · Seats choice.', 'Yes. "Marked yes" stays.'],
  [H + 'studio/guest-columns']: ['No. Guest columns are not drawn or built while GUEST_COLUMNS_ENABLED and the privacy control are off.', 'Yes. When they are switched on, they fold into Hub.'],
  '/host/accept/[token]': ['Yes. The ended "Accept your invitation" card has one Sign in button.'],
  [H + 'documents']: ['Yes. "Monogram Hero" is renamed Logo (word rule).', 'No. Documents folds into Today, not Suppliers.'],
  [H + 'manpower']: ['Yes. Manpower is a view under Suppliers.', 'The host may type what they pay their own crew there. It is read by the one budget reader (resolveEventMoney) and formatted by lib/php.ts.'],
  [H + 'pabuya']: ['Yes. "E-Gifts" is the one title for every event type.', `Not decided here. Whether PABUYA_PUBLIC_ROUTE_ENABLED is on in production is ${W5}`],
  '/panood/control/[eventId]': ['Yes. The Live Watch "Monogram" overlay is renamed Logo (word rule).', `Not decided here. Whether NEXT_PUBLIC_PANOOD_STREAMING_ENABLED is on in production is ${W5}`],
  [H + 'invitation/print']: [PRINT],
  [H + 'studio/panood/cameras/print']: ['Yes. The camera page is titled "Join cards".', PRINT],
  // supplier
  '/vendor-dashboard/profile': ['Yes. Your details is one list (Name and logo · What you do · Where you work · Contact · About · Deep Search · How clients pay you · Something wrong?) in a sheet over Shop, with no picker.', 'No. Deep Search has one way in: its row opens the Deep Search sheet.'],
  '/vendor-dashboard/website': ['Yes. The page\'s three figures live on the Shop tab only.'],
  '/vendor-dashboard/clients/[eventId]/mood-board': ['Yes. The mood board opens one fold at a time.', 'Yes. "Back to event brief" goes and ✕ is the only way out.'],
  '/vendor-dashboard/services/[serviceId]': ['Yes. There is one Live switch, the one on the Service cards list.'],
  '/open-shop/invite': ['Yes. Share is the main button and Done is neutral.'],
  '/vendor-dashboard/services/new/[category]': ['Yes. Add a service stays one form.', `Not decided here. Whether the old six-step wizard is off for good is ${W5}`],
  // admin
  '/admin/editorial-review/[editorialId]': [
    'Yes. Flags open as folds, one at a time.',
    'Yes. "Save rewrite" is neutral, so "Unlock for couple" is the one main button.',
    'Yes. A failed read gets "Try again".',
    'Yes. The top bar\'s back is the only back.',
  ],
  '/admin/force-majeure/[flagId]': [
    'Yes. "Take ownership" is the head\'s main button.',
    'Yes. The six outcomes are one dropdown with one notes box.',
    'Yes. A change-order amount goes through lib/php.ts.',
    'Yes. The page says "supplier", never the stored "vendor".',
    'Yes. An unreadable flag says "Couldn\'t read this flag" in place; it never throws.',
    'Yes. The title is "Dispute", matching the host\'s page.',
  ],
  '/admin/ugat/map': [
    'Yes. It shows every entity type in the code, grouped.',
    'Yes. On a phone the node card sits under the map.',
    'Yes. Search is an icon until pressed.',
    'Yes. It uses admin monochrome, with ok, warn and danger only for edge states.',
    'It is named "Screens map" (the approved Catalogue drawing).',
  ],
};
/** Answers that differ from the drawn frame. Each frame is marked, and is NOT redrawn yet (controller, 6 Dec: "so every frame that differs from its answer says so"). */
export const REDRAW = {
  [H + 'sponsors']: 'Sponsors become a filter on the one guest list (25 Nov rule), not a third Guests · Seats choice.',
  [H + 'documents']: 'Documents folds into Today, not Suppliers.',
  [H + 'studio/guest-columns']: 'Guest columns are not drawn while the switch and the privacy control are off. When they come on, they belong under Hub.',
  '/pricing': 'Pricing names the first level "Free Event" (3 Dec ruling). The frame says "Free". By the owner\'s ruling of 6 Dec the quiz is removed, so the link "See what Setnayan does for you" goes too.',
  '/live': 'The venue TV screen stays dark. The frame is drawn light.',
  '/papic/demo/*': 'The owner ruled that every photo saves straight to the phone on the shutter tap, with no Save button. This frame still draws "Save", and its expired card still points to the home page (the owner removed the Papic pop-up; the card points to the Papic page). The demo is drawn again, to the rulings, on draw-demos.html.',
  '/join/[eventId]/connect/confirm': '"This event QR is already assigned to someone" gets "Open my invitation". The frame has nothing to press.',
  '/admin/editorial-review/[editorialId]': 'A failed read gets "Try again". The "Couldn’t read" frame has no button.',
  '/admin/force-majeure/[flagId]': 'The page says "supplier" (a change order in the frame reads "Raised by vendor"), and an unreadable flag says "Couldn’t read this flag" in place, which is not drawn.',
  '/admin/ugat/map': 'It is named "Screens map" and shows every entity type in the code, grouped. The frame is titled "Entity map" and draws nine types.',
};

/** Owner, 6 Dec, in their own words (not a recommendation): a page that is removed. Its frames come off the board. */
export const REMOVED = {
  '/pricing/plan': { to: '/pricing', words: 'remove pricing quiz', note: 'The address forwards 301 to /pricing, which alone shows the plans, each with its buy door. This supersedes the three-question quiz and the "drop the old-way block" pick.' },
};
/** Owner rulings of 6 Dec in their own words that a drawing now carries. The drawing itself stays provisional. */
export const OWNER_SAID = {
  '/papic/demo/*': 'Owner, 6 Dec, own words: "i think papic demo is a good test experience. But the papic demo will give you 5 credits to test it out. register face tag, take a photo.", "photos will not be saved." and "all photos taken should be directly saved to your phone." So the Papic demo stays, with 5 demo credits (the code says 3 today), counted in credits. Setnayan keeps nothing, and each photo goes straight to the phone that took it. The demo is drawn to this ruling on draw-demos.html.',
};
