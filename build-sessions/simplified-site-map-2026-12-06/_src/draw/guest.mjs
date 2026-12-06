// Guest batch: the join, claim and crew links, the two Event Hub pages (everyone, venue), the venue TV pairing and the Papic demo leg.
import { hubShell, sheet, rise, rows, row, btn, ib, sel, slot, empty, errorState, ic } from '../house-lib.mjs';

// ───────── local pieces (helpers only, no new CSS) ─────────
// A door outside the app: the wordmark is the only way out (DoorShell), then one card, then ONE main button.
const WM = `<div class="pbar"><span class="wm" style="padding-left:12px">SETNAYAN</span></div>`;
const door = ({ brand = true, body, cta = '' }) =>
  `<div class="col">${brand ? WM : ''}<div class="center">${body}</div>${cta ? `<div class="cta-bar">${cta}</div>` : ''}</div>`;
const head = (eyebrow, title, sub = '', meta = '') =>
  `<div style="display:flex;flex-direction:column;gap:8px">${eyebrow ? `<div class="lab">${eyebrow}</div>` : ''}<h2 class="h2" style="font-size:22px;line-height:1.2">${title}</h2>${meta ? `<div class="q">${meta}</div>` : ''}${sub ? `<p class="q" style="font-size:15px;line-height:1.45">${sub}</p>` : ''}</div>`;
const main = (word, icon) => btn(word, { rank: 'main', cls: 'web', icon });
const plain = (word, icon) => btn(word, { cls: 'web', icon });
const link = (word) => btn(word, { rank: 'link' });
const note = (word) => `<div class="q" style="display:flex;gap:8px;align-items:flex-start">${ic('circle-alert', 16)}<span>${word}</span></div>`;
const fr = (label, answer) => `<div class="frow"><div class="l">${label}</div>${answer}</div>`;
const ans = (word) => `<span class="ans">${word}</span>`;
const blank = (hint = '') => `<span class="ans" style="min-width:132px">${hint ? `<span class="q">${hint}</span>` : '&nbsp;'}</span>`;
const eye = (icon, word) => `<span style="display:inline-flex;align-items:center;gap:6px">${ic(icon, 14)}${word}</span>`;
const formCard = (...r) => `<div class="card">${r.join('')}</div>`;

const EVENT = 'Ana and Miguel';
const META = `March 13, 2027 · ${slot('venue name', 'lib/join-door-meta.ts → joinDoorMeta')}`;
const GUEST = 'Jomar Reyes';
const MAIL = 'jomar@example.com';

// The Event Hub underneath a sheet or a risen tool: the approved cover, nothing new.
const hubUnder = (overlay) =>
  hubShell({ cover: true, on: 'Home', body: `<div class="card pad"><div class="lab">The entourage</div><div class="h2 hserif" style="font-size:22px">Standing with us</div></div>`, overlay });

const CAST = rows(
  row({ t: 'Maid of Honor &amp; Best Man', s: 'Bea Santos · Marco Cruz' }),
  row({ t: 'Principal Sponsors', s: 'Mr. &amp; Mrs. Ramon Dela Cruz · Mr. &amp; Mrs. Luis Reyes' }),
  row({ t: 'Bride’s Crew &amp; Groom’s Crew', s: 'Liza Ramos · Paulo Garcia · Trina Lim · Ben Torres' }),
);

export const screens = [
  // 1 ───────── /claim/[token]
  {
    url: '/claim/*',
    name: 'Claim your profile',
    fam: 'pub',
    frame: () =>
      door({
        body: head('Loved ones', 'Claim your profile, Mateo', 'A guardian has kept your profile — your dates and milestones — inside their Setnayan account while you grew up. You’re of age now: claiming it makes it yours. They’ll keep the memories, read-only.'),
        cta: main('Sign in to continue') + plain('Create your account'),
      }),
    states: {
      'signed in': () =>
        door({
          body: head('Loved ones', 'Claim your profile, Mateo', 'A guardian has kept your profile — your dates and milestones — inside their Setnayan account while you grew up. You’re of age now: claiming it makes it yours. They’ll keep the memories, read-only.'),
          cta: main('Claim my profile'),
        }),
      'failed read': () =>
        door({
          body: `<div class="lab">Loved ones</div>${errorState({ broke: 'We couldn’t check this link just now.', kept: 'Your link is probably fine. Give it a moment and try again.' })}`,
        }),
    },
    kept: [
      'Signed out: "Sign in to continue" (main) and "Create your account"; both come back to this link.',
      'Signed in: one button, "Claim my profile". A care hand-over link reads "Take over Mateo’s care" with the same one button.',
      'A read that failed says so with "Try again" (the shared ErrorState), never "this link is dead".',
      'Dead link: "This link isn’t active." + "Back home". Your own link: "This is your own link." + "Back to People". Godparent records left behind: "Your profile is yours — one part didn’t finish." + "Go to your people".',
    ],
    removed: [],
    sources: ['apps/web/app/claim/[token]/page.tsx', 'apps/web/app/claim/[token]/layout.tsx', 'apps/web/app/_components/door/door-shell.tsx'],
    questions: ['This is an account link, not a guest invitation. Does its dead link keep "Back home" (no "Open my invitation")?'],
  },

  // 2 ───────── /join/[eventId]
  {
    url: '/join/[eventId]',
    name: 'Join event',
    fam: 'pub',
    h: 800,
    frame: () =>
      door({
        body: `${head('You’re invited', EVENT, '', META)}
<div style="display:flex;flex-direction:column;gap:6px"><div class="h3">Find your invitation</div><p class="q">Type your name the way the couple would have it on their guest list.</p></div>
${formCard(fr('Prefix', sel('—')), fr('First name', blank()), fr('Middle name', blank()), fr('Last name', blank()), fr('Suffix', blank('Jr., II…')))}
<div class="q">Already have a Setnayan account? ${link('Sign in')}</div>`,
        cta: main('Continue'),
      }),
    states: {
      'we found you': () =>
        door({
          body: `${head('You’re invited', EVENT, '', META)}
<div style="display:flex;flex-direction:column;gap:6px"><div class="h2">We found you!</div><p class="q" style="font-size:15px">To make sure it’s you, type the last 4 digits of the mobile number the couple has for you.</p></div>
${formCard(fr('Last 4 digits', blank('••••')))}
<div style="display:flex;flex-direction:column;align-items:flex-start;gap:4px">${link('I don’t know that number')}${link('Not you? Start over')}</div>`,
          cta: main('Open my invitation'),
        }),
      'not on the list': () =>
        door({
          body: `<div style="display:flex;flex-direction:column;gap:6px"><div class="lab">You’re invited · ${EVENT}</div><div class="h2">You’re not on the guest list for this event yet</div><p class="q">Ask to join. If the couple has you down under another name or on a family member’s invite, they will link you.</p></div>
${formCard(
  fr('Your name', ans(GUEST)),
  fr('Will you be there?', sel('Joyfully accepts')),
  fr('How many of you?', sel('Just me')),
  fr('Meal preference', sel('No preference')),
  fr('Dietary notes', blank('halal · nut allergy · …')),
  fr('A note to the couple', blank()),
  fr('Mobile', blank('+63 …')),
  fr('I agree to the Terms and the Privacy Notice', '<span class="sw2"></span>'),
)}`,
          cta: main('Send request'),
        }),
    },
    kept: [
      'The name comes first, alone: Prefix · First · Middle · Last · Suffix. The guest list is never shown and nothing is suggested.',
      'Found on the list: the last 4 digits of the mobile on file, then "Open my invitation"; "I don’t know that number" and "Not you? Start over" stay as links.',
      'Not on the list: the ask-to-join request. Only the questions the couple switched on are asked (how many, meal, dietary, note, mobile). No email box. Terms tick, then "Send request".',
      'After sending: "Request sent. The couple will check their list. Open this invitation again once they confirm you — nothing is emailed." with "Back to the details".',
      'Signed in and already on the list by email: one button, "Open my invitation". A refusal (replies not open yet, too many tries) shows as one line above the form.',
      'A list-only event goes straight to its Event Hub. A bad address says "This invite link isn’t valid." + "Back home".',
    ],
    removed: ['"Will you be there?" was two pill radios; here it is one picker with the same two answers (Joyfully accepts · Regretfully declines).'],
    sources: [
      'apps/web/app/join/[eventId]/page.tsx',
      'apps/web/app/join/[eventId]/_components/join-flow.tsx',
      'apps/web/app/join/[eventId]/_components/join-shell.tsx',
      'apps/web/app/join/[eventId]/_components/request-form.tsx',
      'apps/web/app/_components/formal-name-inputs.tsx',
      'apps/web/lib/guest-requests.ts',
    ],
    questions: ['The page keeps one "Already have a Setnayan account? Sign in" link for hosts and members. Keep it on a guest door?'],
  },

  // 3 ───────── /join/[eventId]/connect/confirm
  {
    url: '/join/[eventId]/connect/confirm',
    name: 'Save this invitation?',
    fam: 'pub',
    frame: () =>
      door({
        body: `${head('Your invitation', `This invitation is for ${GUEST}.`, `Save it to ${MAIL}?`)}
${formCard(
  `<div class="frow"><div class="l">Reuse the face on my account for this event<small>No selfie needed on the day</small></div><span class="sw2"></span></div>`,
  fr('Also connect with Ana and Miguel', '<span class="sw2 on"></span>'),
)}`,
        cta: main('Yes, save it') + plain('Not me'),
      }),
    states: {
      'save failed': () =>
        door({
          body: `${head('Your invitation', `This invitation is for ${GUEST}.`, `Save it to ${MAIL}?`)}${note('We could not save it just now. Please try again.')}`,
          cta: main('Yes, save it') + plain('Not me'),
        }),
      'already assigned': () =>
        door({ body: head('', 'This event QR is already assigned to someone.', 'If this is your invitation, ask the hosts to check it.') }),
    },
    kept: [
      'The seat’s name and the account’s email, then "Yes, save it" (main) or "Not me". Nothing is bound until Yes.',
      '"Reuse the face on my account" shows only when the account has a face and the event runs face tagging; turned on, it adds "The face on your account is used for this event only. Photo helpers see your tags, not your face data."',
      '"Also connect with the hosts" shows only when there are hosts to ask; it starts ticked.',
      'A couple’s own seat, or a host on a guest’s seat: "This invitation is not yours to keep", the reason, and only "Not me".',
      'Seat already in another account: the two sentences and nothing to press (owner, 1 Oct).',
    ],
    removed: [],
    sources: [
      'apps/web/app/join/[eventId]/connect/confirm/page.tsx',
      'apps/web/app/join/[eventId]/connect/confirm/held-elsewhere-door.tsx',
      'apps/web/app/[slug]/_components/connect-hosts-tick.tsx',
      'apps/web/lib/seat-binding.ts',
    ],
    questions: ['"This event QR is already assigned to someone." has nothing to press by the 1 Oct ruling. Does E8 add "Open my invitation" here?'],
  },

  // 4 ───────── /join/[eventId]/set-password
  {
    url: '/join/[eventId]/set-password',
    name: 'Set a password',
    fam: 'pub',
    frame: () =>
      door({
        body: `${head('Almost there', 'Set a password', `You’re signed in as <b>${MAIL}</b>. Set a password so you can log back in any time — or skip and keep using email sign-in links.`)}
<div style="display:flex;flex-direction:column;gap:8px"><div class="lab">New password</div><div class="inp"><span class="q" style="flex:1">At least 8 characters</span>${ic('eye', 18)}</div>
<div class="q">8 or more characters · Not your name or email · Not a known leaked password</div></div>`,
        cta: main('Set password') + plain('Skip for now'),
      }),
    states: {
      'too short': () =>
        door({
          body: `${head('Almost there', 'Set a password', `You’re signed in as <b>${MAIL}</b>. Set a password so you can log back in any time — or skip and keep using email sign-in links.`)}
${note('Use at least 8 characters.')}
<div style="display:flex;flex-direction:column;gap:8px"><div class="lab">New password</div><div class="inp bad"><span style="flex:1">••••••</span>${ic('eye', 18)}</div></div>`,
          cta: main('Set password') + plain('Skip for now'),
        }),
    },
    kept: [
      'One field, "New password", with show/hide and the three rules (length, not your name or email, not a leaked password).',
      '"Set password" (main) and "Skip for now": skipping is a real answer, email sign-in links keep working.',
      'Three refusals, each one plain line: too short, found in a known data breach, could not save.',
      'Signed out: goes to sign in and comes back here.',
    ],
    removed: [],
    sources: ['apps/web/app/join/[eventId]/set-password/page.tsx', 'apps/web/app/join/[eventId]/set-password/actions.ts', 'apps/web/app/_components/password-field.tsx'],
    questions: [],
  },

  // 5 ───────── /join/[eventId]/success
  {
    url: '/join/[eventId]/success',
    name: 'You’re in',
    fam: 'pub',
    frame: () =>
      door({
        body: `${head('You’re in', EVENT, '', META)}
<div class="card pad" style="display:flex;flex-direction:column;gap:6px"><div class="lab">You joined as</div><div class="h2">Guest</div><div class="q">Event ${slot('event ID', 'events.public_id')}</div></div>
<p class="q" style="font-size:15px">Your invitation is ready — your QR and everything shared with guests are waiting on it.</p>`,
        cta: main('Open your invitation'),
      }),
    states: {
      'no Event Hub yet': () =>
        door({
          body: `${head('You’re in', EVENT, '', META)}
<div class="card pad" style="display:flex;flex-direction:column;gap:6px"><div class="lab">You joined as</div><div class="h2">Guest</div><div class="q">Event ${slot('event ID', 'events.public_id')}</div></div>
<p class="q" style="font-size:15px">You’ll find this event in your dashboard until its page is published.</p>`,
          cta: main('Go to your dashboard'),
        }),
    },
    kept: [
      'The event’s name is the title; "You’re in" is the small line above it, with the date and venue under it.',
      'The role the person joined as, in the couple’s own words for roles, and the event ID.',
      'One button: "Open your invitation". Before the Event Hub is published it is "Go to your dashboard".',
      'Signed out goes to sign in; not a member goes back to the join door.',
    ],
    removed: [],
    sources: ['apps/web/app/join/[eventId]/success/page.tsx', 'apps/web/lib/join-door-meta.ts'],
    questions: [],
  },

  // 6 ───────── /join/crew/[token]
  {
    url: '/join/crew/*',
    name: 'Join the crew',
    fam: 'pub',
    frame: () =>
      door({
        brand: false,
        body: `${ic('qr-code', 32)}${head('', 'Join the crew', `The shop will see your name and tap Allow. <span style="display:inline-flex;vertical-align:-3px">${ic('info', 16)}</span>`)}
<div style="display:flex;flex-direction:column;gap:8px"><div class="lab">What the shop calls you</div><div class="inp"><span class="q">Kuya Ben</span></div></div>`,
        cta: main('Ask to join', 'send'),
      }),
    states: {
      'allowed: the crew’s Event Hub': () =>
        door({
          brand: false,
          body: `<div class="q">Event Hub · Lira Catering crew</div>
<div class="card pad" style="display:flex;flex-direction:column;gap:6px"><div class="lab">Kuya Ben · Member · run of show</div><div class="h2">Carmina &amp; Paolo</div><div class="q">${slot('day', 'hubDayWords')} · ${slot('venue name', 'events.venue_name')}</div></div>
<div class="q">Your pass ends ${slot('end time', 'current_vendor_crew_pass.ends_at')}. The shop can take this phone off the crew any time.</div>
<p class="q">Finding guests’ seats is for the coordinator’s crew. Lira Catering tells you where you’re needed on the day — this page holds your pass and the run of show.</p>
<div class="lab">Run of show</div>
${rows(
  row({ t: 'Ceremony', s: 'Garden', e: slot('time', 'event_schedule_blocks.start_at') }),
  row({ t: 'Cocktails', s: 'Terrace', e: slot('time', 'event_schedule_blocks.start_at') }),
  row({ t: 'Dinner', s: 'Main hall', e: slot('time', 'event_schedule_blocks.start_at') }),
)}`,
        }),
      'failed read': () =>
        door({ brand: false, body: errorState({ broke: 'Couldn’t reach Setnayan', kept: 'Nothing was lost. Check the signal and open this page again.' }) }),
    },
    kept: [
      'First scan asks one thing, a call name ("What the shop calls you"), then "Ask to join". The ⓘ says what happens after Allow. Where joining without an account is off: "Sign in to join the crew" + "Sign in".',
      'Waiting: "Waiting for the Allow. The shop sees your name now. This page opens the Hub the moment they tap Allow." It re-asks on its own; nothing to press.',
      'Allowed: this one event only: the pass line, its end time and, for a Member, the run of show (skipped parts stay, struck).',
      'A coordinator shop’s crew also gets the Scanner ("Scan a guest’s card") and, for a Member, "Change the schedule" as a request. Other shops get the sentence instead of a scanner that never opens.',
      'One sentence each for: not open yet, removed, event over, dead QR, on the shop’s own team, too many waiting; each with "Go to Setnayan".',
      'A failed read is the shared ErrorState with "Try again".',
    ],
    removed: [],
    sources: [
      'apps/web/app/join/crew/[token]/page.tsx',
      'apps/web/app/join/crew/[token]/_components/crew-screens.tsx',
      'apps/web/app/join/crew/[token]/_components/crew-name-form.tsx',
      'apps/web/lib/crew-pass.ts',
      'apps/web/app/vendor-dashboard/on-the-day/_components/hub-screen.tsx',
    ],
    questions: ['The crew’s dead ends say "Go to Setnayan" (crew are not guests, they hold no invitation). Keep that word?'],
  },

  // 7 ───────── /papic/join/[token]
  {
    url: '/papic/join/[token]',
    name: 'Opening your camera',
    fam: 'pub',
    frame: () =>
      door({
        body: head(eye('camera', 'Papic'), 'Opening your camera…', 'One tap turns your phone into a candid camera for the day. Every shot lands straight in the host’s Memories — no app to install.'),
        cta: main('Continue'),
      }),
    states: {
      'link not active': () =>
        door({
          body: head(eye('circle-alert', 'Papic'), 'This link isn’t active.', 'This Papic link doesn’t open a camera right now. Ask whoever sent it to re-share your link and try again.'),
        }),
      'failed read': () =>
        door({
          body: `<div class="lab">Papic</div>${errorState({ broke: 'We couldn’t check your link just now.', kept: 'Your link is probably fine. Give it a moment and try again.' })}`,
        }),
    },
    kept: [
      'A pass-through: it forwards on its own to the right camera (a crew seat link or the guest’s own QR). "Continue" is the same door, for a phone that does not forward.',
      'With the Setnayan app installed the phone opens the app instead and never sees this page.',
      'A dead or replaced link says so and names nobody. A link that could not be checked says "Try again", never "dead".',
    ],
    removed: [],
    sources: ['apps/web/app/papic/join/[token]/page.tsx', 'apps/web/app/papic/join/[token]/_components/app-install-banner.tsx', 'apps/web/app/papic/join/[token]/_components/join-forwarder.tsx'],
    questions: [
      'The "Shoot from the Setnayan app" notice shows only once a store link is set, so it is not drawn. Is that right for now?',
      'A dead Papic link knows no event, so it cannot open an invitation. Leave it with no button (the wordmark goes home)?',
    ],
  },

  // 8 ───────── /[slug]/everyone
  {
    url: '/[slug]/everyone',
    name: 'Everyone who will be there',
    fam: 'hub',
    frame: () =>
      hubUnder(
        sheet({
          title: 'Everyone who will be there',
          body: `<p class="q">The people standing with ${EVENT}, and — for invited guests — everyone else coming.</p>
<div class="lab">The entourage</div>${CAST}
<div class="lab">Also coming</div>${rows(row({ t: 'Carla Mendoza' }), row({ t: GUEST }), row({ t: 'Nina Villanueva' }))}`,
        }),
      ),
    states: {
      'no invitation open': () =>
        hubUnder(
          sheet({
            title: 'Everyone who will be there',
            body: `<div class="lab">The entourage</div>${CAST}
<div class="lab">Also coming</div><p class="q">The rest of the guest list is for invited guests. Open your own invitation link, or scan your QR, and it will appear here.</p>`,
            footer: btn('Open my invitation', { rank: 'main', cls: 'cta' }),
          }),
        ),
      'empty': () =>
        hubUnder(
          sheet({
            title: 'Everyone who will be there',
            body: `<div class="lab">The entourage</div>${empty({ fact: 'The entourage hasn’t been shared yet.', line: 'Check back closer to the day.' })}
<div class="lab">Also coming</div><p class="q">No one else has said yes yet.</p>`,
          }),
        ),
    },
    kept: [
      'The whole entourage, in the couple’s own order and words for roles, the same as the invitation prints.',
      '"Also coming": only guests who said yes, and only for a reader the event recognises (a guest with their link or QR, or a host).',
      'Anyone else reads the entourage only, with one sentence saying why and one button, "Open my invitation" (E8).',
      'Empty states say the fact: "The entourage hasn’t been shared yet." and "No one else has said yes yet."',
      'A private Event Hub still turns a stranger back to its own page. The address stays for old links.',
    ],
    removed: ['"Back to the invitation" link at the foot: the sheet’s close does that.', 'The "Everyone" eyebrow above the title: the sheet title says it.'],
    sources: ['apps/web/app/[slug]/everyone/page.tsx', 'apps/web/app/[slug]/_components/entourage-section.tsx', 'apps/web/lib/entourage.ts'],
    questions: [],
  },

  // 9 ───────── /[slug]/venue
  {
    url: '/[slug]/venue',
    name: 'Explore the venue',
    fam: 'hub',
    frame: () =>
      hubUnder(
        rise({
          title: 'Explore the venue',
          action: link('Make your avatar'),
          body: `<div class="ph photo" style="height:330px"><span class="pl">The 3D room</span></div>
<div style="display:flex;align-items:center;gap:8px">${slot('n here now', 'shared room presence')}<span style="flex:1"></span>${btn('Say hi', { icon: 'hand' })}</div>
<div class="card pad" style="display:flex;flex-direction:column;gap:6px"><div class="h3">You’re at ${slot('your table', 'lib/venue-your-table.ts → youAreAtWords')}</div><div class="q">With Bea · Marco · Liza</div><div class="q">Tap the floor to walk · tap your gold seat to sit · tap a booth to see who’s there · drag to look</div></div>
<div class="lab">Other parts of this event</div><div class="chips"><span class="chip">The invitation</span><span class="chip">Find your seat</span><span class="chip">E-Gifts</span><span class="chip">Happening now</span></div>`,
        }),
      ),
    states: {
      'opens on the day': () =>
        hubUnder(
          rise({
            title: 'Explore the venue',
            body: `<div class="center"><h2 class="h2" style="font-size:22px">The 3D room opens on the day</h2><p class="q" style="font-size:15px">Come back on the day to walk the room and find your seat.</p></div>`,
            footer: btn('Open my invitation', { rank: 'main', cls: 'cta' }),
          }),
        ),
      'failed read': () =>
        hubUnder(
          rise({
            title: 'Explore the venue',
            body: `<div class="center">${errorState({ broke: 'The 3D venue didn’t load', kept: 'Your link is fine. Give it a moment and try again.' })}</div>`,
          }),
        ),
    },
    kept: [
      'The room in 3D: tap the floor to walk, tap your own seat to sit, tap a booth to see the supplier there, drag to look.',
      'With a personal link: "You’re at" your table and who you sit with. Without one: "Open your personal invite link to find your seat · tap the floor to explore".',
      'While others are in the room: how many are here now and "Say hi".',
      '"Make your avatar" (shown only where the avatar maker is switched on) and the links to the other parts of the event.',
      'If the hosts take the plan down while you are inside: "Your hosts have taken the room down for now — what you see is the last version."',
      'Loading is a Ghost of the room in place of the words "Loading the 3D room…". Not posted yet and failed to load are two different screens.',
    ],
    removed: ['The dark page: the room now sits on the couple’s own theme.', '"← Back" link: the risen tool’s close does that.', '"← Back to the invitation" on the not-posted screen becomes "Open my invitation" (E8).'],
    sources: [
      'apps/web/app/[slug]/venue/page.tsx',
      'apps/web/app/[slug]/venue/_components/guest-venue-loader.tsx',
      'apps/web/app/[slug]/venue/_components/guest-venue-3d.tsx',
      'apps/web/app/[slug]/_lib/room-links.ts',
    ],
    questions: ['Today "Make your avatar" shows to everyone when the maker is on. Hide it for a reader with no personal key?'],
  },

  // 10 ───────── /live
  {
    url: '/live',
    name: 'Connect a screen',
    fam: 'pub',
    frame: () =>
      door({
        brand: false,
        body: `${head('Setnayan · Live Watch', 'Connect this screen', 'Type the code shown under <b>Venue screens</b> in the host’s Live Studio controller.')}
<div class="inp" style="justify-content:center;min-height:64px"><span class="q" style="font:600 26px var(--f-mono);letter-spacing:.3em">ABC123</span></div>`,
        cta: main('Connect'),
      }),
    states: {
      'code did not work': () =>
        door({
          brand: false,
          body: `${head('Setnayan · Live Watch', 'Connect this screen', 'Type the code shown under <b>Venue screens</b> in the host’s Live Studio controller.')}
<div class="inp bad" style="justify-content:center;min-height:64px"><span style="font:600 26px var(--f-mono);letter-spacing:.3em">QX7R2M</span></div>
${note('That code didn’t work. Check it on the controller — codes are used once and last a day.')}`,
          cta: main('Connect'),
        }),
      'failed read': () =>
        door({
          brand: false,
          body: `${head('Setnayan · Live Watch', 'Connect this screen', 'Type the code shown under <b>Venue screens</b> in the host’s Live Studio controller.')}
<div class="inp" style="justify-content:center;min-height:64px"><span style="font:600 26px var(--f-mono);letter-spacing:.3em">QX7R2M</span></div>
${note('We couldn’t reach Setnayan just now. Try again in a moment.')}`,
          cta: main('Connect'),
        }),
    },
    kept: [
      'One field and one button, made for a TV remote: no account, no menu. A code in the address is filled in.',
      'Pressing Connect shows "Connecting…" at once and locks the field until the page answers.',
      'One line of answer under the field: wrong or used code, empty press, too many tries, could not reach Setnayan, or the event has not unlocked Live Watch.',
      'A screen that is already paired skips this and shows its picture. A screen that was disconnected adds "This screen was disconnected from the controller. Ask for a new code to connect it again."',
    ],
    removed: [],
    sources: ['apps/web/app/live/page.tsx', 'apps/web/app/live/_components/connect-fields.tsx', 'apps/web/app/live/_lib/connect-words.ts', 'apps/web/app/live/actions.ts', 'apps/web/app/live/screen/page.tsx'],
    questions: ['The shipped screen is dark, for a TV in a dim room. This drawing is light like the other public pages. Should /live stay dark?'],
  },

  // 11 ───────── /papic/demo/[token]
  {
    url: '/papic/demo/*',
    name: 'Papic live demo',
    fam: 'pub',
    frame: () =>
      door({
        brand: false,
        body: `${ic('shield-check', 28)}${head('', 'Turn your phone into a camera', 'This is a live demo of Setnayan Papic — no sign-up, no real event. We’ll ask for your camera to show live face-matching between your phone and your friend’s. Nothing here is recorded: photos and face matching stay inside this demo session and are never saved anywhere — closing the tab forgets everything.')}`,
        cta: main('Allow camera &amp; continue', 'camera'),
      }),
    states: {
      'shoot': () =>
        door({
          brand: false,
          body: `<div style="display:flex;align-items:center;gap:8px"><div class="h2" style="flex:1">Shoot the moment</div>${slot('5 demo credits', 'DEMO_SHOT_CAP in lib/demo-sessions.ts: 5 by the owner’s ruling of 6 Dec, 3 in the code today')}</div>
<p class="q">Point it at your friend — the tag happens on its own.</p>
<div class="ph photo" style="height:300px"><span class="pl">Camera</span></div>
${rows(row({ t: 'You · Your friend', s: 'The look picked on the big screen', e: btn('Save', { icon: 'share', rank: 'link' }) }))}`,
          cta: main('Take the shot', 'camera'),
        }),
      'expired': () =>
        door({
          body: head(eye('circle-alert', 'Papic demo'), 'This demo link expired.', 'Demo codes are fresh every time — open a new one from the Papic tile on the Setnayan homepage.'),
          cta: main('Try it again'),
        }),
    },
    kept: [
      'Step 1, consent: what the demo does and that nothing is saved, then "Allow camera & continue".',
      'Step 2, "Look at the camera": the face is registered for this demo only, with "Register my face". Camera blocked: "Camera access needed" + "Try again".',
      'Step 3, "Shoot the moment": the demo credits left (5 to start, by the owner’s ruling; read from the server, one credit a photo), "Take the shot", then each photo with who is in it. Used up: "Demo roll used up" and one line about a real event.',
      'Nothing is kept by Setnayan: the photos pass from phone to screen and are never stored. The count is always in credits, never in shots.',
      '"Save" (to the phone) is left as drawn and is an open question for the owner.',
      'The look is picked on the big screen; saves come out in that look.',
    ],
    removed: [],
    sources: ['apps/web/app/papic/demo/[token]/page.tsx', 'apps/web/app/papic/demo/[token]/_components/demo-join-flow.tsx', 'apps/web/lib/demo-sessions.ts'],
    questions: ['The expired card has no button today. This adds "Try it again", opening the Papic demo on the front page. OK?', 'The phone still has a save-to-phone button ("Save"). If "photos will not be saved" means the visitor cannot keep the photo either, does that button go? Yes or no.'],
  },
];
