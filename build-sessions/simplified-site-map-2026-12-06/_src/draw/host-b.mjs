// Host batch B: ten host screens that fold into the Guests tab (requests, sponsors, invite, seats tools, the co-host link).
import { shell, sheet, rise, rows, row, btn, ib, sel, st, slot, empty, errorState, ic } from '../house-lib.mjs';

// ───────── shared pieces for this batch ─────────
/** The approved Guests tab's one pinned row: the view selector and the ⚙. */
const pin = (view = 'Guests') => `${sel(view)}<span class="sp"></span>${ib('settings')}`;
/** The Guests list is approved and is NOT redrawn here: a short neutral stand-in behind every sheet. */
const BEHIND = `<div class="lab">Needs you</div>${rows(row({ t: 'Guests tab', s: 'Approved drawing, not redrawn here' }))}`;
/** The Guests tab with something over it. */
const guests = ({ view = 'Guests', list = BEHIND, overlay, cta, toast } = {}) =>
  shell({ fam: 'ev', on: 'Guests', title: 'Guests', pin: pin(view), list, overlay, cta, toast });
const stack = (inner, gap = 10) => `<div style="display:flex;flex-direction:column;gap:${gap}px">${inner}</div>`;
const card = (inner) => `<div class="card pad">${stack(inner)}</div>`;
/** One open row inside a list card: its words on top, its buttons under them. */
const openRow = (words, buttons) =>
  `<div class="row on" style="flex-wrap:wrap"><div class="t" style="flex-basis:100%">${words}</div>${buttons}</div>`;
/** A link landing page: no shell, a wordmark, one centred card. */
const door = (inner) =>
  `<div class="col"><div class="main" style="justify-content:center;padding:0 20px;gap:16px"><div class="lab" style="text-align:center;letter-spacing:.18em">SETNAYAN</div><div class="card pad">${stack(inner, 12)}</div></div></div>`;
const eyebrow = (icon, word) => `<div class="lab rowf">${ic(icon, 14)}<span>${word}</span></div>`;

export const screens = [
  // ───────── 1 · Access requests ─────────
  {
    url: '/dashboard/[eventId]/access-requests',
    name: 'Access requests',
    frame: () =>
      guests({
        overlay: sheet({
          title: 'Access requests',
          body:
            card(
              `<div><div class="h3">Lira Catering joined from your link</div><div class="q">Catering · Approve to give them what a booked catering sees.</div></div><div class="rowf">${btn('Approve', { rank: 'main' })}${btn('Decline')}</div>`,
            ) +
            rows(
              row({
                t: 'Santos Coordination is asking for access',
                s: `${slot('n things asked', 'event_access_requests.requested_areas')} · ${slot('asked when', 'formatRecordedAt')}`,
                chev: true,
              }),
            ) +
            `<div>${btn('See and change what each person can open', { rank: 'link' })}</div>` +
            `<div class="lab">Already answered</div>` +
            rows(row({ t: 'Reyes Photo · you shared some of it', s: 'Seats: shared · Schedule: declined' })),
        }),
      }),
    states: {
      'one ask open': () =>
        guests({
          overlay: sheet({
            title: 'Santos Coordination is asking for access',
            body:
              `<div class="q">“So I can run the door and the programme on the day.”</div>` +
              rows(
                openRow(
                  `<b>Seats</b><span>can make changes · Look up where a guest is sitting.</span>`,
                  `${btn('Share', { icon: 'check' })}${btn('Decline', { icon: 'x' })}`,
                ),
                openRow(
                  `<b>Schedule</b><span>can make changes · The schedule of the day.</span>`,
                  `${btn('Share', { icon: 'check' })}${btn('Decline', { icon: 'x' })}`,
                ),
                openRow(
                  `<b>Budget</b><span>can see it and propose changes</span>`,
                  `${btn('Share', { icon: 'check' })}${btn('Decline', { icon: 'x' })}`,
                ),
              ),
            footer:
              `<div class="q">${slot('n of n decided', 'RequestCard · verdicts')} · You can take any of this back later.</div>` +
              btn('Send my answer', { icon: 'shield-check', rank: 'main', cls: 'cta' }),
          }),
        }),
      'empty': () =>
        guests({
          overlay: sheet({
            title: 'Access requests',
            body:
              empty({ fact: 'Nothing waiting on you.' }) +
              `<div>${btn('See and change what each person can open', { rank: 'link' })}</div>`,
          }),
        }),
    },
    kept: [
      'A supplier who joined from your link: one Approve or Decline, with the line that says what Approve gives.',
      'A coordinator or supplier ask answered line by line: Share or Decline for each part, then Send my answer (no approve-all).',
      'Each line says what sharing gives: "can make changes" or "can see it and propose changes".',
      'The way to "See and change what each person can open" (People with access).',
      'Already answered: who, the outcome, and the answer line by line.',
      '"Nothing waiting on you." only when both lists were read; a failed read says so (ReadRefusedNotice).',
    ],
    removed: [
      'The inline request card on the page: it is now the row\'s own sheet ("one ask open"). Nothing is dropped.',
      'The longer meaning line under each part is shortened; the full line stays behind the row.',
    ],
    sources: [
      'apps/web/app/dashboard/[eventId]/access-requests/page.tsx',
      'apps/web/app/dashboard/[eventId]/access-requests/_components/request-card.tsx',
      'apps/web/app/dashboard/[eventId]/access-requests/_components/claim-access-card.tsx',
      'apps/web/lib/floor-command.ts',
      'apps/web/lib/delegate-areas.ts',
      'apps/web/lib/claim-access-asks.ts',
    ],
    questions: ['Is it right that a line-by-line ask opens as its own row sheet, not inline in the list?'],
  },

  // ───────── 2 · Requests (the route is /guests/claims) ─────────
  {
    url: '/dashboard/[eventId]/guests/claims',
    name: 'Requests',
    frame: () =>
      guests({
        overlay: sheet({
          title: 'Requests',
          body:
            `<div class="rowf">${slot('n', 'guests · entry_source self_added_unlisted', true)}<div><div>asked to join</div><div class="q">${slot('n', 'suggestRequestMatch · preMatchFor')} look like people already on your list</div></div></div>` +
            rows(
              openRow(
                `<b>Bea Lim</b><span>Joyfully accepts · ${slot('n seats', 'readRequestedSeats')} · ${slot('asked when', 'requestAge')}</span><span>Same as <b style="display:inline">Beatriz Lim</b></span>`,
                `${btn('Accept')}${btn('Decline')}${btn('Link', { rank: 'main' })}`,
              ),
              row({ t: 'Jun Cruz', s: 'Regretfully declines · No one like this on your list', chev: true }),
              row({ t: 'Tita Mila Santos', s: 'Joyfully accepts · No one like this on your list', chev: true }),
            ) +
            `<div class="q">They already hold their own QR and link. Nothing is emailed.</div>`,
        }),
      }),
    states: {
      'empty': () =>
        guests({
          overlay: sheet({
            title: 'Requests',
            body: empty({ fact: 'Nobody is waiting.', line: 'When someone without a key asks to join, they appear here.' }),
          }),
        }),
      'failed read': () =>
        guests({
          overlay: sheet({
            title: 'Requests',
            body: errorState({
              broke: 'We couldn’t load your requests. This does not mean nobody asked.',
              kept: 'Nobody has been added or removed.',
            }),
          }),
        }),
    },
    kept: [
      'The number who asked to join, and how many look like people already on the list (both read, never typed).',
      'Each request: name, their answer, seats asked, masked mobile, email, how long ago.',
      'The suggested match ("Same as …") or "No one like this on your list".',
      'Accept · Decline · Link on each request. Link is the main button when there is a match, Accept when there is none.',
      'Accept opens the quick-add line (name, role, side, group) and "Add to my list"; Link opens "Same as" with the picker.',
      'After a decision: the row says Accepted or Declined, offers Send invite · Copy message, and Undo for a moment.',
      'When the guest list could not be read, Link is not offered and the row says why.',
    ],
    removed: [
      'The "‹ Guest List" back link and the second big "Requests" title: the sheet has its own title and close.',
      'The big serif zero on the empty state: the sentence says it.',
    ],
    sources: [
      'apps/web/app/dashboard/[eventId]/guests/claims/page.tsx',
      'apps/web/app/dashboard/[eventId]/guests/claims/decide-in-place.tsx',
      'apps/web/app/dashboard/[eventId]/guests/claims/keep-quick-add.tsx',
      'apps/web/app/dashboard/[eventId]/guests/claims/link-picker.tsx',
      'apps/web/lib/guest-requests.ts',
      '/home/user/setnayan-specs/prototypes/event_pages_hub_doors_2026-11-17/event_pages_hub_doors_2026-11-17_fable.html',
    ],
    questions: [],
  },

  // ───────── 3 · Souvenir table ─────────
  {
    url: '/dashboard/[eventId]/guests/souvenirs',
    name: 'Souvenir table',
    frame: () =>
      guests({
        overlay: sheet({
          title: 'Souvenir table',
          body:
            `<div class="kv"><span>Souvenirs given</span><span>${slot('n given / n expected', 'guest_souvenir_claims · headcountForBasis(attending)')}</span></div>` +
            btn('Scan a guest QR', { icon: 'camera', rank: 'main', cls: 'cta' }) +
            `<div class="inp">${ic('search', 18)}<span class="ph" style="aspect-ratio:auto;margin:0;background:none">…or find a guest by name</span></div>` +
            `<div class="lab">Suppliers’ scans</div>` +
            rows(
              row({ t: `${slot('#number', 'scanNumberLabel')} · Ana Reyes`, s: `Photo booth · Lira Catering · QR · ${slot('time', 'formatWallClock')}` }),
              row({ t: `${slot('#number', 'scanNumberLabel')} · Jun Cruz`, s: `Ready · not collected yet · Print station · Tag` }),
            ),
        }),
      }),
    states: {
      'guest found': () =>
        guests({
          overlay: sheet({
            title: 'Souvenir table',
            body:
              `<div class="kv"><span>Souvenirs given</span><span>${slot('n given / n expected', 'guest_souvenir_claims · headcountForBasis(attending)')}</span></div>` +
              `<div class="ph" style="height:150px;aspect-ratio:auto;margin:0"><span class="pl">Camera</span></div>` +
              `<div>${btn('Stop scanning', { icon: 'camera-off' })}</div>` +
              rows(row({ lead: `<span class="av">AR</span>`, t: 'Ana Reyes', s: 'Table 4' })),
            footer: btn('Confirm souvenir given', { icon: 'gift', rank: 'main', cls: 'cta' }),
          }),
        }),
      'failed read': () =>
        guests({
          overlay: sheet({
            title: 'Souvenir table',
            body: errorState({
              broke: 'We couldn’t load the guest list for this table.',
              kept: 'Nothing has been lost or removed.',
            }),
          }),
        }),
    },
    kept: [
      'Souvenirs given, against the guests expected at the door (attending only, from the one headcount reader).',
      'Scan a guest QR with the camera; Stop scanning; a camera that is not available says to search by name.',
      'Find a guest by name (their companions\' names match too); a found row shows Given or their table.',
      'The found guest: photo or initials, name, table, then Confirm souvenir given; once given, the time and Undo.',
      'A QR that is not on this event\'s list says so.',
      'Suppliers\' scans, read-only: number, guest, state, service, shop, QR or Tag, time. Empty and failed are different lines.',
      'A helper without the guest list sees "not shared with you", never an empty desk.',
    ],
    removed: [
      'The intro sentence under the title ("Scan a guest\'s QR … the count keeps itself"): the two controls say it.',
      'The "Back to guest list" link: the sheet closes back to Guests.',
    ],
    sources: [
      'apps/web/app/dashboard/[eventId]/guests/souvenirs/page.tsx',
      'apps/web/app/dashboard/[eventId]/guests/souvenirs/_components/souvenir-desk.tsx',
      'apps/web/app/dashboard/[eventId]/guests/souvenirs/_components/supplier-scan-list.tsx',
      '/home/user/setnayan-specs/prototypes/final-check-area-2_2026-11-25/final-check-area-2_2026-11-25.html',
    ],
    questions: ['A day-of desk with a live camera: is a Sheet right, or should it rise full screen like the other door tools?'],
  },

  // ───────── 4 · Sponsors (a view inside Guests) ─────────
  {
    url: '/dashboard/[eventId]/sponsors',
    name: 'Sponsors',
    h: 900,
    frame: () =>
      guests({
        view: 'Sponsors',
        list:
          `<div class="rowf"><div class="q" style="flex:1">${slot('n of n slots filled · n accepted', 'readEventSponsorGuests')}</div>${sel(slot('n pairs', 'PairTargetPicker · Pairs to invite'))}</div>` +
          `<div class="lab">Principal sponsors · Walk 1</div>` +
          rows(
            row({ t: 'Marcel Reyes-Santos', s: 'Groom’s side · Mom’s brother', e: st('Accepted', 'ok'), chev: true }),
            row({ t: 'Corazon Lim', s: 'Bride’s side', e: st('Awaiting reply', 'warn'), chev: true }),
          ) +
          `<div class="lab">Walk 2</div>` +
          rows(
            row({ t: 'Ramon Cruz', s: 'Groom’s side', e: st('Not yet invited'), chev: true }),
            row({ lead: ic('plus', 18), t: 'Add sponsor', s: 'Bride’s side' }),
          ) +
          `<div class="lab">Cord sponsors</div>` +
          rows(
            row({ t: 'Liza Santos', s: 'cord sponsor', e: st('Declined', 'bad'), chev: true }),
            row({ lead: ic('plus', 18), t: 'Add cord sponsor' }),
          ) +
          `<div class="lab">Veil · Coin (arrhae) · Candle sponsors</div>` +
          rows(row({ lead: ic('plus', 18), t: 'Add veil sponsor', s: 'Two each, the same rows as Cord' })),
      }),
    states: {
      'one sponsor open': () =>
        guests({
          view: 'Sponsors',
          overlay: sheet({
            title: 'Corazon Lim',
            body:
              `<div>${st('Awaiting reply', 'warn')}</div>` +
              `<div><div class="kv"><span>Role</span><span>principal sponsor · Bride’s side</span></div><div class="kv"><span>Walk 1</span><span>walks with Marcel Reyes-Santos</span></div><div class="kv"><span>Contact</span><span>corazon@example.com</span></div></div>` +
              rows(
                row({ lead: ic('send', 18), t: 'Invite Corazon Lim', s: 'Copy the message, then mark it sent', chev: true }),
                row({ lead: ic('pencil', 18), t: 'Edit', s: 'Their role and side stay as they are.', chev: true }),
              ),
            footer: `<div class="rowf">${btn('Marked yes', { icon: 'circle-check', rank: 'main' })}${btn('Declined', { icon: 'circle-x' })}</div>`,
          }),
        }),
      'add sponsor': () =>
        guests({
          view: 'Sponsors',
          overlay: sheet({
            title: 'Add sponsor',
            body:
              `<div class="lab">Pair 2 · bride’s side</div>` +
              `<div class="card"><div class="frow"><div class="l">Full name</div><span class="q">Marcel Reyes-Santos</span></div><div class="frow"><div class="l">Relationship (optional)</div></div><div class="frow"><div class="l">Email (optional)</div></div><div class="frow"><div class="l">Phone (optional)</div></div></div>`,
            footer: `<div class="rowf">${btn('Cancel', { icon: 'x' })}${btn('Save sponsor', { rank: 'main' })}</div>`,
          }),
        }),
    },
    kept: [
      'Progress: slots filled, accepted, awaiting response, not yet invited, declined (all read).',
      'Pairs to invite: the picker that sets how many walking pairs.',
      'Principal sponsors by walk: Groom\'s side and Bride\'s side, and "… walks with …" when both are filled.',
      'Cord, Veil, Coin (arrhae) and Candle sponsors, two each, with an Add row for each empty slot.',
      'Each sponsor: name, relationship, contact, and the status Accepted · Declined · Awaiting reply · Not yet invited.',
      'Invite: the editable message, Copy to clipboard, Mark invitation sent. Then Marked yes or Declined.',
      'Edit (name, relationship, email, phone). Remove is the row\'s swipe, with Undo. An accepted sponsor links to their guest row.',
      'Add sponsor: Full name, Relationship, Email, Phone, then Save sponsor.',
      'Accepted sponsors are added to the guest list. A failed read shows "We couldn\'t load your sponsors".',
      'A Muslim-only ceremony has no sponsors page: it lands on Guests.',
    ],
    removed: [
      'The page title "Your principal sponsors" and "Back to …": it is now the Sponsors view of Guests.',
      'The slot meter bars: the progress line says the same thing.',
      'The hint paragraph under each tier and the "Ninong & ninang" heading (kept behind an ⓘ, not on the list).',
      'The per-card buttons: they moved into the sponsor\'s row sheet.',
      'The line "Automated email delivery ships in a future update": a coming feature is not announced.',
      'The footer link "Your guest list": the selector beside the title goes there.',
    ],
    sources: [
      'apps/web/app/dashboard/[eventId]/sponsors/page.tsx',
      'apps/web/app/dashboard/[eventId]/sponsors/_components/sponsor-card.tsx',
      'apps/web/app/dashboard/[eventId]/sponsors/_components/add-sponsor-modal.tsx',
      'apps/web/app/dashboard/[eventId]/sponsors/_components/invitation-template-modal.tsx',
      'apps/web/app/dashboard/[eventId]/sponsors/_components/pair-target-picker.tsx',
      'apps/web/lib/event-sponsors.ts',
    ],
    questions: [
      'Is Sponsors a third choice in the approved Guests · Seats selector (drawn that way here)?',
      'Is "Marked yes" the right main button for a sponsor who was invited?',
    ],
  },

  // ───────── 5 · Invite guests ─────────
  {
    url: '/dashboard/[eventId]/guests/invite',
    name: 'Invite guests',
    h: 900,
    frame: () =>
      guests({
        overlay: sheet({
          title: 'Invite guests',
          body:
            `<div class="rowf" style="align-items:flex-start;gap:14px"><div class="ph" style="width:104px;height:104px;aspect-ratio:auto;margin:0;flex:none"><span class="pl">QR</span></div><div style="flex:1;min-width:0">${stack(
              `<div class="lab">Your invite link</div><div class="q" style="overflow-wrap:anywhere">setnayan.com/carmina-and-paolo/invite</div><div>${btn('Download QR', { icon: 'share' })}</div>`,
              8,
            )}</div></div>` +
            card(
              `<div class="lab">For a group chat</div><div class="q">${slot('the group message', 'buildGroupInviteMessage')}</div><div>${btn('Copy message', { icon: 'copy' })}</div>`,
            ) +
            rows(
              row({ t: 'Send invites one by one', s: 'Each guest gets their own link and QR.', chev: true }),
              row({ t: 'How guests get in', s: 'Only my list · They reply', chev: true }),
              row({ t: `${slot('n requests', 'guests · self_added_unlisted')} waiting for you to confirm`, chev: true }),
              row({ t: 'Theme', s: slot('theme name', 'INVITE_THEMES'), chev: true }),
              row({ t: 'Event QR for your crew', s: 'Pairs your suppliers’ devices. Not for guests.', chev: true }),
              row({ lead: ic('refresh-cw', 18), t: 'Regenerate QR', s: 'The previous link stops working.' }),
            ),
          footer: btn('Copy link', { icon: 'copy', rank: 'main', cls: 'cta' }),
        }),
      }),
    states: {
      'event is private': () =>
        guests({
          overlay: sheet({
            title: 'Invite guests',
            body:
              rows(row({ t: 'Send invites one by one', s: 'Each guest gets their own link and QR.', chev: true })) +
              card(
                `<div>Your event is set to private, so this link opens to “Link not found” for everyone, including your own guests.</div><div class="q">Set it to public or unlisted and the link starts working straight away.</div>`,
              ),
            footer: btn('Open your Event Hub settings', { rank: 'main', cls: 'cta' }),
          }),
        }),
    },
    kept: [
      'The one invite link, its QR in the event\'s look, Copy link and Download QR.',
      'The group-chat message and Copy message.',
      'Send invites one by one (each guest their own link and QR).',
      'How guests get in: shown here, changed in Event Details. A failed read says "We couldn\'t read this just now".',
      'Requests waiting for you to confirm (or "we couldn\'t count them"), opening Requests.',
      'The Theme line with its way to the Event Hub Maker.',
      'Event QR for your crew: its own door, said plainly to be not for guests.',
      'Regenerate QR, with its confirm ("Regenerate your invite QR?") because the old link stops working.',
      'No link is drawn when it would not open: private, no address, or expired each say the real reason.',
    ],
    removed: [
      'The intro paragraph under "Invite your guests" and the "Send it by text, email, or your group chat" line.',
      'The second explanation under Regenerate: the row\'s one line says it and the confirm repeats it.',
      'The "Back to guest list" link: the sheet closes back to Guests.',
    ],
    sources: [
      'apps/web/app/dashboard/[eventId]/guests/invite/page.tsx',
      'apps/web/app/dashboard/[eventId]/guests/invite/_components/share-link-panel.tsx',
      'apps/web/app/dashboard/[eventId]/guests/invite/_components/invite-link.tsx',
      'apps/web/app/dashboard/[eventId]/guests/invite/_components/regenerate-qr-button.tsx',
      'apps/web/lib/shared-join-link.ts',
      'apps/web/lib/who-can-reply.ts',
      '/home/user/setnayan-specs/prototypes/event_pages_hub_doors_2026-11-17/event_pages_hub_doors_2026-11-17_fable.html',
    ],
    questions: ['Is Copy link the main button here (the shipped page gives the dark block to "Send invites one by one")?'],
  },

  // ───────── 6 · Guest columns (the paper) ─────────
  {
    url: '/dashboard/[eventId]/studio/guest-columns',
    name: 'Guest columns',
    frame: () =>
      guests({
        overlay: sheet({
          title: 'Guest columns',
          body:
            `<div class="q">Short columns your guests wrote for your paper. ${slot('n awaiting your review', 'guest_columns · status pending')}</div>` +
            rows(
              openRow(
                `<b>Ana Reyes</b><span>${st('Awaiting review', 'warn')}</span><span style="white-space:normal"><i>How they met, as I remember it</i> · It was raining at the terminal and Paolo had the only umbrella…</span>`,
                `${btn('Approve', { icon: 'check', rank: 'main' })}${btn('Return to guest', { icon: 'x' })}`,
              ),
              row({ t: 'Jun Cruz', s: 'To the two of you', e: st('Published', 'ok'), chev: true }),
              row({ t: 'Tita Mila Santos', s: 'A note from the family', e: st('Returned to guest'), chev: true }),
            ),
        }),
      }),
    states: {
      'empty': () =>
        guests({
          overlay: sheet({
            title: 'Guest columns',
            body: empty({
              fact: 'No one has written yet.',
              line: 'When a guest writes a few words from their invitation page, it arrives here for you to read before anyone else sees it.',
            }),
          }),
        }),
      'failed read': () =>
        guests({
          overlay: sheet({
            title: 'Guest columns',
            body: errorState({
              broke: 'We couldn’t load your guests’ columns.',
              kept: 'Nothing has been lost or removed.',
            }),
          }),
        }),
    },
    kept: [
      'Every column a guest wrote: the writer, the title, the words, and its status.',
      'Statuses: Awaiting review · Published · Returned to guest · Withdrawn by guest. Waiting ones come first.',
      'Approve publishes it. Return to guest sends it back with an optional note ("Return it").',
      'A published column can be taken down and returned ("Take down & return").',
      '"changed after you saw it" and "Held for your review" (a held column stays off the public page).',
      'Your note to the guest shows on a returned column.',
      'A helper without the guest list still reviews; the writers read as "A guest".',
      'Empty has no button: only a guest can write a column.',
    ],
    removed: [
      'The title "Guest columns — the paper" is shortened to "Guest columns".',
      'The "Back to your page" link: the sheet closes back to where it was opened.',
    ],
    sources: [
      'apps/web/app/dashboard/[eventId]/studio/guest-columns/page.tsx',
      'apps/web/app/dashboard/[eventId]/studio/guest-columns/_components/column-queue-controls.tsx',
      'apps/web/lib/guest-columns-gate.ts',
      'apps/web/lib/page-home.ts',
    ],
    questions: [
      'The page is off today (GUEST_COLUMNS_ENABLED and the data-privacy control both default off, so it 404s). Draw it anyway?',
      'The code is a review queue for short pieces guests WRITE, not custom list columns, and its home in code is the Hub Maker. Should it fold into Hub, not Guests?',
    ],
  },

  // ───────── 7 · Co-host invite link ─────────
  {
    url: '/host/accept/[token]',
    name: 'Accept your invitation',
    // A door (a link landing): doors are light only today (house standard K2.4), so no dark frame is drawn.
    fam: 'pub',
    frame: () =>
      door(
        eyebrow('users', 'Accept your invitation') +
          `<div class="h2">Help plan Carmina &amp; Paolo</div>` +
          `<div>Paolo Reyes invited you as <b>Family helper</b>.</div>` +
          `<div class="q">Wedding date: March 13, 2027</div>` +
          btn('Accept invitation', { icon: 'circle-check', rank: 'main', cls: 'cta' }) +
          btn('Decline', { cls: 'cta' }),
      ),
    states: {
      'signed out': () =>
        door(
          eyebrow('sparkles', 'You’re invited') +
            `<div class="h2">Paolo Reyes invited you to help plan Carmina &amp; Paolo</div>` +
            `<div>Role: <b>Family helper</b> · March 13, 2027. Sign in or create a free account to accept.</div>` +
            btn('Create account', { rank: 'main', cls: 'cta' }) +
            btn('Sign in', { cls: 'cta' }) +
            `<div class="lab">Invitation expires ${slot('date', 'event_moderators.invitation_expires_at')}</div>`,
        ),
      'dead link (a 404 today)': () =>
        door(
          eyebrow('shield-alert', 'Invitation') +
            `<div class="h2">This invitation link no longer works.</div>` +
            `<div class="q">It may already have been accepted. If not, ask the person who invited you to send a new link.</div>` +
            btn('Sign in', { rank: 'main', cls: 'cta' }),
        ),
    },
    kept: [
      'Signed in, fresh invite: the event, who invited you, your role, the event date, then Accept invitation or Decline.',
      'Signed out: the same facts, Create account (main) and Sign in, and when the invitation expires.',
      'The event\'s own word for the date line ("Wedding date", "Wake date"): never "wedding" by default.',
      'Terminal cards, each with its own words: Declined · Revoked · Already accepted (Open dashboard) · Expired.',
      'Different account signed in: says both emails and offers Switch account.',
      'Something went wrong, and "We couldn\'t read this invitation just now": both offer Try again and print nothing from the address bar.',
    ],
    removed: [
      'The 404 for a link whose token is gone (already accepted, or mistyped): it becomes a terminal card like the others.',
    ],
    sources: [
      'apps/web/app/host/accept/[token]/page.tsx',
      'apps/web/app/host/accept/[token]/actions.ts',
      'apps/web/app/_components/door/door-shell.tsx',
      'apps/web/lib/event-moderators.ts',
    ],
    questions: [
      'The dead-link card is new (the page 404s today). Are its words and its one button (Sign in) right?',
    ],
  },

  // ───────── 8 · Entrance seating chart (print) ─────────
  {
    url: '/dashboard/[eventId]/seating/chart',
    name: 'Entrance seating chart',
    frame: () =>
      shell({
        fam: 'ev',
        on: 'Guests',
        back: true,
        noNav: true,
        title: 'Entrance seating chart',
        list:
          `<div class="ph" style="height:300px;aspect-ratio:auto;margin:0 auto;width:212px"><span class="pl">The sheet · always light</span></div>` +
          `<div class="card"><div class="frow"><div class="l">Layout</div><div class="chips"><span class="chip">${ic('check', 14)}&nbsp;By table</span><span class="chip">A to Z</span></div></div><div class="frow"><div class="l">Paper size</div>${sel('A2 · 420 × 594 mm')}</div></div>` +
          `<div class="q">${slot('n guests', 'unseatedCount')} have no seat yet — they won’t be on the chart.</div>`,
        cta: btn('Save PDF', { icon: 'share', rank: 'main', cls: 'cta' }),
      }),
    states: {
      'no one seated': () =>
        shell({
          fam: 'ev',
          on: 'Guests',
          back: true,
          noNav: true,
          title: 'Entrance seating chart',
          list:
            `<div class="card"><div class="frow"><div class="l">Layout</div><div class="chips"><span class="chip">${ic('check', 14)}&nbsp;By table</span><span class="chip">A to Z</span></div></div><div class="frow"><div class="l">Paper size</div>${sel('A2 · 420 × 594 mm')}</div></div>` +
            empty({ fact: 'No one is seated yet.', line: 'Seat your guests in the Seat plan first.' }),
          cta: btn('Save PDF', { icon: 'share', cls: 'cta off' }),
        }),
      'failed read': () =>
        shell({
          fam: 'ev',
          on: 'Guests',
          back: true,
          noNav: true,
          title: 'Entrance seating chart',
          list: errorState({ broke: 'We couldn’t load your guest list.', kept: 'Nothing has been lost or removed.' }),
        }),
    },
    kept: [
      'The preview of the sheet, redrawn for each choice, always light.',
      'Layout: By table or A to Z. Paper size: A3, A2, A1 or the 24 × 36 in foam board (A2 by default).',
      'Guests with no seat yet are counted and said: they will not be on the chart.',
      'A sheet too full says so before any press and offers the size that holds everyone ("Use A1"); Save stays off.',
      'Save PDF shares or downloads the file; a failure gives the reason and Try again; success says Saved or Sent to your downloads.',
      'No one seated: Save stays off. A failed guest read never draws an empty chart.',
      'A helper without the guest list or the seat plan sees "not shared with you". An event type with no seat plan has no chart.',
    ],
    removed: [],
    sources: [
      'apps/web/app/dashboard/[eventId]/seating/chart/page.tsx',
      'apps/web/app/dashboard/[eventId]/seating/chart/_components/entrance-chart.tsx',
      'apps/web/lib/print-entrance-chart.ts',
      '/home/user/setnayan-specs/prototypes/final-check-area-2_2026-11-25/final-check-area-2_2026-11-25.html',
    ],
    questions: [],
  },

  // ───────── 9 · Import guests from a file ─────────
  {
    url: '/dashboard/[eventId]/guests/import',
    name: 'Import guests',
    frame: () =>
      guests({
        overlay: rise({
          title: 'Import guests from a file',
          body:
            `<div style="height:4px"></div>` +
            card(
              `<div class="h3">1 · Get the guest list file</div><div class="q">Fill it in with Excel, Numbers or Google Sheets — one person per row.</div><div>${btn('Download for Excel / Numbers', { icon: 'share' })}</div><div class="rowf">${btn('Open in Google Sheets', { rank: 'link' })}${btn('CSV', { rank: 'link' })}</div>`,
            ) +
            card(
              `<div class="h3">2 · Upload it</div><div class="q">Save your list as CSV, then upload it. You’ll see everyone before anything is added.</div><div class="inp">${ic('file-up', 18)}<span class="q">Choose file</span></div>`,
            ),
          footer: btn('Check the file', { rank: 'main', cls: 'cta' }),
        }),
      }),
    states: {
      'the check': () =>
        guests({
          overlay: rise({
            title: 'Import guests from a file',
            body:
              `<div style="height:4px"></div>` +
              `<div><div class="h3">We found ${slot('n guests', 'importGuestsCsv · counts')} · ${slot('n need a look', 'counts.look')}</div><div class="q">${slot('n new · n changed · n already on your list', 'counts')}</div></div>` +
              `<div class="lab">Need a look — not added</div>` +
              rows(row({ t: `Row ${slot('n', 'row.line')} · Ana Reyes`, s: slot('the reason', 'row.reason') })) +
              `<div class="q">Fix these in your file and upload it again — the rest won’t be added twice.</div>` +
              rows(
                row({ t: 'Jun Cruz', e: 'New' }),
                row({ t: 'Bea Lim', e: 'Update: Email' }),
                row({ t: 'Mila Santos', e: 'No change' }),
              ),
            footer:
              btn(`Add ${slot('n guests', 'counts.new')}`, { rank: 'main', cls: 'cta' }) + btn('Choose another file', { cls: 'cta' }),
          }),
        }),
      'closed for now': () =>
        guests({
          overlay: rise({
            title: 'Import guests from a file',
            body:
              `<div style="height:4px"></div>` +
              empty({ fact: 'Importing guests from a file is not open yet.', line: 'Add your guests one at a time for now.' }),
          }),
        }),
    },
    kept: [
      'Step 1: the guest list file, for Excel / Numbers, Google Sheets or as CSV (the wedding file has the Side column).',
      'Step 2: upload the CSV; the server reads it and shows everyone before anything is added.',
      'The check: how many were found, new, changed, already on the list, and how many need a look.',
      '"Need a look — not added": each row with its line number and its reason; one person per row, nobody folded into another.',
      'Every other row says New, Update: (what changed) or No change.',
      'Add n guests (or Save … when some changed) and Choose another file.',
      'A file that cannot be read shows its reason above the upload.',
      'While import is closed the steps are not drawn at all: the notice stands alone.',
    ],
    removed: [
      'The closed notice no longer promises a date (the shipped words name December 19, 2026): a coming feature is not announced.',
      'The export help for each app (Excel: File › Save As › CSV …) stays behind the ⓘ, not on the step.',
      'The "‹ Back to guest list" link: the tool closes back to Guests.',
    ],
    sources: [
      'apps/web/app/dashboard/[eventId]/guests/import/page.tsx',
      'apps/web/app/dashboard/[eventId]/guests/import/import-form.tsx',
      'apps/web/app/dashboard/[eventId]/guests/import/actions.ts',
      'apps/web/lib/event-date-floor.ts',
      '/home/user/setnayan-specs/prototypes/event_pages_guests_doors_2026-11-16/event_pages_guests_doors_2026-11-16_fable.html',
    ],
    questions: ['Are the new closed words right ("Importing guests from a file is not open yet. Add your guests one at a time for now.")?'],
  },

  // ───────── 10 · Walkthrough videos ─────────
  {
    url: '/dashboard/[eventId]/seating/walkthrough',
    name: 'Walkthrough videos',
    frame: () =>
      guests({
        view: 'Seats',
        overlay: rise({
          title: 'Walkthrough videos',
          body:
            `<div style="height:4px"></div>` +
            `<div class="q">${slot('n of n tables', 'event_tables.walkthrough_zone_id')} not in a zone yet.</div>` +
            `<div class="inp">${ic('plus', 18)}<span class="q">New zone — e.g. “Garden side”</span></div>` +
            rows(
              row({ t: 'Garden side', s: `${slot('n tables', 'zone.tableIds')} in this zone`, e: st('Showing to guests', 'ok'), chev: true }),
              row({ t: 'Near the stage', s: `${slot('n tables', 'zone.tableIds')} in this zone`, e: st('Hidden'), chev: true }),
              row({ t: 'Balcony', s: `${slot('n tables', 'zone.tableIds')} in this zone`, e: st('No video yet'), chev: true }),
            ),
          footer: btn('Add zone', { icon: 'plus', rank: 'main', cls: 'cta' }),
        }),
      }),
    states: {
      'one zone open': () =>
        guests({
          view: 'Seats',
          overlay: sheet({
            title: 'Garden side',
            body:
              `<div class="card"><div class="frow"><div class="l">Zone name</div><span class="q">Garden side</span></div><div class="frow"><div class="l">Show to guests<small>Hidden until you turn this on</small></div><span class="sw2 on"></span></div></div>` +
              `<div class="rowf" style="align-items:flex-start;gap:14px"><div class="ph" style="width:84px;height:150px;aspect-ratio:auto;margin:0;flex:none"><span class="pl">Video</span></div><div style="flex:1;min-width:0">${stack(
                `<div class="lab">${slot('n tables', 'zone.tableIds')} in this zone</div><div class="chips"><span class="chip">${ic('check', 14)}&nbsp;Table 1</span><span class="chip">${ic('check', 14)}&nbsp;Table 2</span><span class="chip">Table 3</span></div><div>${btn('Remove video', { rank: 'link' })}</div>`,
                8,
              )}</div></div>`,
            footer: btn('Save tables', { icon: 'check', rank: 'main', cls: 'cta' }),
          }),
        }),
      'empty': () =>
        guests({
          view: 'Seats',
          overlay: rise({
            title: 'Walkthrough videos',
            body:
              `<div style="height:4px"></div>` +
              `<div class="inp">${ic('plus', 18)}<span class="q">New zone — e.g. “Garden side”</span></div>` +
              empty({ fact: 'No zones yet.', line: 'Add one, tag its tables, and record the walk to it.' }),
            footer: btn('Add zone', { icon: 'plus', rank: 'main', cls: 'cta' }),
          }),
        }),
    },
    kept: [
      'Name a new zone and Add zone.',
      'How many tables are not in a zone yet (read).',
      'Each zone: its name (editable, Save name), the tables in it (tick them, Save tables, Reset), and its walk video.',
      'Record or upload the walk to a zone (a phone video, held vertically); it stays hidden until shown to guests.',
      'Showing to guests or Hidden, as one switch; Remove video asks first.',
      'Deleting a zone is the row\'s swipe, with a confirm and Undo; its tables keep their seats.',
      'A partly failed read says some of the page is missing. A save that fails shows its reason.',
      'The host or a helper who may edit the seat plan can open it; nobody needs a coordinator.',
    ],
    removed: [
      'The line "The walk-to-your-table video is the coordinator\'s (or your own helper\'s) handiwork" (kept behind an ⓘ).',
      'The refusal\'s two hops (/seating, then Guests): a person who may not manage it lands on Guests › Seats directly.',
      'The inline zone card: its name, tables and video are now the zone\'s row sheet. Nothing is dropped.',
    ],
    sources: [
      'apps/web/app/dashboard/[eventId]/seating/walkthrough/page.tsx',
      'apps/web/app/dashboard/[eventId]/seating/walkthrough/_components/walkthrough-manager.tsx',
      'apps/web/app/dashboard/[eventId]/seating/walkthrough/actions.ts',
      '/home/user/setnayan-specs/prototypes/final-check-area-2_2026-11-25/final-check-area-2_2026-11-25.html',
    ],
    questions: ['Is a switch right for "Showing to guests" (today it is a button that flips between two labels)?'],
  },
];
