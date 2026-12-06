// Host batch A: 7 host screens that fold into Today, Chat or My Home (drawings only; words copied from apps/web).
import { shell, sheet, rise, rows, row, btn, ib, sel, st, slot, peso, empty, errorState, readFailed, ic } from '../house-lib.mjs';

// ───────── what sits behind ─────────
// Today is approved and is NOT redrawn here: one neutral card with two rows named from the real Today.
const todayList = rows(
  row({ t: 'Next on the schedule', s: slot('next block', 'lib/schedule.ts') }),
  row({ t: 'Needs you today', s: slot('n things', 'Today') }),
);
const overToday = (overlay) => shell({ fam: 'ev', on: 'Today', title: 'Today', list: todayList, overlay });

// My Home (approved 2 Dec) has its own bar: Home · People · Memories · Discover. The shell helper only knows the
// event's five tabs, so this is the same shell classes with My Home's own bar. The sheet covers it.
const overMyHome = (overlay) =>
  `<div class="col"><div class="band"><div class="topbar"><span class="wm">SETNAYAN</span><span class="sp"></span><span class="ib">${ic('bell')}</span><span class="av">CP</span></div><div class="mast"><h1>Yours</h1></div></div><div class="main"><div class="panes"><section class="pane list">${rows(
    row({ t: 'Carmina &amp; Paolo', s: 'You organise this' }),
    row({ t: 'Lira Catering', s: 'Your shop' }),
  )}</section></div></div><nav class="botnav">${[['house', 'Home'], ['users', 'People'], ['sparkles', 'Memories'], ['telescope', 'Discover']]
    .map(([i, l], n) => `<div class="c${n === 0 ? ' on' : ''}">${ic(i)}<span>${l}</span></div>`)
    .join('')}</nav></div>${overlay}`;

// ───────── small pieces ─────────
const lab = (word) => `<div class="lab">${word}</div>`;
const q = (words) => `<div class="q">${words}</div>`;
const kv = (k, v) => `<div class="kv"><span style="flex:none">${k}</span><span>${v}</span></div>`;
// A rise body starts flush under its bar: this gives the first block air.
const air = '<div style="height:4px"></div>';
const notSet = '<span style="opacity:.55">Not set yet</span>';
const frow = (label, answer, small = '') =>
  `<div class="frow"><div class="l">${label}${small ? `<small>${small}</small>` : ''}</div>${answer}</div>`;
const ans = (word) => `<span class="ans">${word}</span>`;
const opt = (word, on = false) => `<div class="opt${on ? ' on' : ''}"><span>${word}</span><span class="sp"></span>${on ? ic('check', 18) : ''}</div>`;

// ───────── Event Details (a helper's read-only record) ─────────
const FOLDS = [
  ['looks', 'How it looks', slot('font · colours · buttons', 'foldSummary · lib/event-details-record.ts')],
  ['works', 'How it works', slot('your answers', 'foldSummary · lib/event-answers.ts')],
  ['event', 'Your event', '12 June 2027 · 3:00 PM · San Agustin Church'],
  ['guests-money', 'Guests &amp; money', `${slot('n listed', 'computeGuestStats · lib/guests.ts')} · ${slot('n booked', 'CONFIRMED_VENDOR_STATUSES')}`],
  ['access', 'Event access', 'Your access'],
];
const record = (openKey, body) =>
  `<div><div class="h3">Carmina Reyes &amp; Paolo Santos</div>${q('Catholic ceremony · 12 June 2027 · Laguna')}</div><div class="card rows">${FOLDS.map(
    ([key, title, summary]) =>
      key === openKey
        ? `<div><div class="fold"><div class="t"><b>${title}</b></div>${ic('chevron-up', 18)}</div><div class="fold-b">${body}</div></div>`
        : `<div class="fold"><div class="t"><b>${title}</b><span>${summary}</span></div>${ic('chevron-down', 18)}</div>`,
  ).join('')}</div>`;
const detailsSheet = (openKey, body) => overToday(sheet({ title: 'Event Details', body: record(openKey, body) }));

// ───────── Playlist ─────────
const MOMENTS = [
  ['Guest arrival', 'No picks yet.', ''],
  ['Processional', 'Canon in D · Pachelbel', 'Classical'],
  ['Ceremony', 'No picks yet.', ''],
  ['Recessional', 'No picks yet.', ''],
  ['Grand entrance', 'No picks yet.', 'Pop'],
  ['Cocktail hour', 'No picks yet.', 'Jazz'],
  ['First dance', 'At Last · Etta James', ''],
  ['Parents dance', 'No picks yet.', ''],
  ['Dinner', 'No picks yet.', 'Jazz'],
  ['Open floor', 'No picks yet.', 'Showband'],
  ['Don’t play these', 'Macarena · Los del Río', ''],
];
const playlistOver = (overlay) => shell({ fam: 'ev', on: '', title: 'Chat', list: '', overlay });

// ───────── Pick your date ─────────
const dateRise = (o) => overToday(rise({ title: 'Pick your date', ...o }));

export const screens = [
  // 1 ─────────────────────────────────────────────────────────────────────────
  {
    url: '/dashboard/[eventId]/activity',
    name: 'Recent activity',
    frame: () =>
      overToday(
        sheet({
          title: 'Recent activity',
          body:
            lab('Today') +
            rows(
              row({ t: 'Ana Reyes added · confirmed attending', s: '2h ago', chev: true }),
              row({ t: 'Supplier added · Lira Catering (catering)', s: '5h ago', chev: true }),
            ) +
            lab('Yesterday') +
            rows(
              row({ t: `Order placed · Event Pro · ${peso('orders.requested_total_php · lib/php.ts')}`, s: '1d ago', chev: true }),
              row({ t: 'Schedule added · Ceremony', s: '1d ago', chev: true }),
              row({ t: 'Miguel Santos added · awaiting RSVP', s: '1d ago', chev: true }),
            ),
        }),
      ),
    states: {
      empty: () =>
        overToday(
          sheet({
            title: 'Recent activity',
            body: empty({
              fact: 'Nothing has happened yet.',
              line: 'Every guest you add, supplier you book and order you place lands here, newest first.',
              action: 'Add your first guest',
            }),
          }),
        ),
      'failed read': () =>
        overToday(
          sheet({
            title: 'Recent activity',
            body: `<div class="card pad">${readFailed('Couldn’t read your activity')}${q('This does not mean there is none. Nothing has been lost or removed. Reload in a moment.')}</div>`,
          }),
        ),
    },
    kept: [
      'One feed, newest first, grouped by day: Today · Yesterday · n days ago · a long date',
      'Four kinds of line, as the feed writes them: guest added (with the RSVP word) · Supplier added · Order placed · Schedule added',
      'Each row shows how long ago and opens its own place: the guest, Suppliers, Purchases or Schedule',
      'Empty: "Nothing has happened yet." with the one button "Add your first guest"',
      'A refused read says so. When only some sources fail, the notice names them above the rows that did load ("Some of this page is missing")',
    ],
    removed: ['The Back link in the title row: the sheet’s close button does that job'],
    sources: [
      'apps/web/app/dashboard/[eventId]/activity/page.tsx',
      'apps/web/lib/activity.ts',
      'apps/web/app/dashboard/[eventId]/_components/read-refused-notice.tsx',
      'apps/web/lib/i18n/dashboard.en.json',
    ],
    questions: ['The feed prints the supplier’s raw category in brackets, e.g. "(catering)". Keep that as it is?'],
  },

  // 2 ─────────────────────────────────────────────────────────────────────────
  {
    url: '/dashboard/[eventId]/clearance',
    name: 'Close out the day',
    frame: () =>
      overToday(
        sheet({
          title: 'Close out the day',
          body:
            rows(
              row({ t: 'Stop the livestream', s: 'End any live broadcast still running.', chev: true }),
              row({ t: 'Freeze Memory lane', s: 'Lock Memory lane so it becomes the recap.', chev: true }),
              row({ t: 'Close check-in', s: 'Last arrivals are in. Close the desk.', chev: true }),
            ) + q('It can’t be undone from here, so wrap up the live services first.'),
          footer: btn('Close out the day', { rank: 'main', cls: 'cta' }),
        }),
      ),
    states: {
      'before the day': () =>
        overToday(
          sheet({
            title: 'Close out the day',
            body:
              rows(
                row({ t: 'Stop the livestream', s: 'End any live broadcast still running.', chev: true }),
                row({ t: 'Freeze Memory lane', s: 'Lock Memory lane so it becomes the recap.', chev: true }),
                row({ t: 'Close check-in', s: 'Last arrivals are in. Close the desk.', chev: true }),
              ) + q('Close out opens on the day itself. Until then there is nothing to wrap up.'),
          }),
        ),
      'closed out': () =>
        overToday(
          sheet({
            title: 'The day is closed out',
            auto: true,
            body: q('Your wedding is wrapped. Your dashboard now leads with the summary: guests, suppliers, your services, your photos, and the editorial maker where you write the story.'),
            footer: btn('Go to your dashboard', { rank: 'main', cls: 'cta', after: 'arrow-right' }),
          }),
        ),
    },
    kept: [
      'Three wind-down rows, each a door: Stop the livestream (the live controller) · Freeze Memory lane · Close check-in',
      'One button, "Close out the day", only once the day has opened; before that the sheet says "Close out opens on the day itself"',
      'It asks first: "Close out the day?" with "Your dashboard moves to the summary of the day. This can’t be undone from here."',
      'A failed save stays here and says "Couldn’t close out the day — nothing was changed. Try again."',
      'After it: "The day is closed out" and one way on. The noun follows the event type (wedding / event)',
      'Only the couple or the coordinator can open it',
    ],
    removed: ['The three coloured icon circles on the rows'],
    sources: [
      'apps/web/app/dashboard/[eventId]/clearance/page.tsx',
      'apps/web/app/dashboard/[eventId]/clearance/actions.ts',
    ],
    questions: ['Once the day is closed out, should the sheet simply close onto Today instead of showing "Go to your dashboard"?'],
  },

  // 3 ─────────────────────────────────────────────────────────────────────────
  {
    url: '/dashboard/[eventId]/paperwork',
    name: 'Your wedding paperwork',
    frame: () =>
      overToday(
        sheet({
          title: 'Your wedding paperwork',
          body:
            `<div class="card pad"><div class="h2">${slot('n of n received', 'summarize · lib/paperwork.ts', true)}</div>${q('Anchored to 12 June 2027')}<div style="margin-top:8px">${kv('In progress', slot('n', 'summarize'))}${kv('Overdue', slot('n', 'summarize'))}${kv('License status', '—')}</div></div>` +
            rows(
              row({ t: 'Your Catholic wedding', s: 'What to expect', chev: true }),
            ) +
            rows(
              row({ t: 'PSA Birth Certificate (you)', s: `Complete by ${slot('date', 'completeByDate · lib/paperwork.ts')}`, e: st('Received', 'ok'), chev: true }),
              row({ t: 'CENOMAR (you)', s: `Complete by ${slot('date', 'completeByDate')}`, e: st('In processing', 'warn'), chev: true }),
              row({ t: 'Marriage License', s: `Complete by ${slot('date', 'completeByDate')}`, e: st('Requested', 'warn'), chev: true }),
              row({ t: 'Pre-Cana Seminar', s: `Complete by ${slot('date', 'completeByDate')}`, e: st('Not started'), chev: true }),
            ) +
            btn('See all documents', { rank: 'link', after: 'arrow-right' }),
        }),
      ),
    states: {
      'one document': () =>
        overToday(
          sheet({
            title: 'Marriage License',
            body:
              `<div>${btn('Your wedding paperwork', { icon: 'chevron-left', rank: 'link' })}</div>` +
              `<div class="card pad">${kv('Complete by', slot('date', 'completeByDate · lib/paperwork.ts'))}${kv('Processing time', '10-day posting period + ID review at the LGU')}${kv('Status', st('Requested', 'warn'))}</div>` +
              `<div>${lab('Where to go')}${q('Visit the Civil Registry of the LGU where you or your partner has lived for at least 6 months.')}</div>` +
              `<div class="card rows">${frow('Tracking reference', ans('<span style="opacity:.55">PSA order # or batch number</span>'))}${frow('Scan', btn('Upload scan', { icon: 'upload' }), 'PDF or photo, up to 20 MB')}${frow('Notes (private)', ans('—'))}</div>`,
            footer: btn('Mark as received', { icon: 'circle-check', rank: 'main', cls: 'cta' }),
          }),
        ),
      empty: () =>
        overToday(
          sheet({
            title: 'Your wedding paperwork',
            body:
              q('Anchored to 12 June 2027') +
              rows(row({ t: 'Your Catholic wedding', s: 'What to expect', chev: true })) +
              empty({
                fact: 'Start your checklist',
                line: 'We’ll set up the document rows that apply to a Catholic ceremony.',
                action: 'Build my checklist',
                icon: 'scroll-text',
              }),
          }),
        ),
    },
    kept: [
      'The checklist is the document set for the couple’s rite (Catholic, Civil, INC, Muslim and the rest): one row per document with its "Complete by" date and status',
      'Statuses as shipped: Not started · Requested · In processing · Received · Expired',
      'The count line: received of total, In progress, Overdue, License status ("Expiring soon" or "—")',
      'A document opens to: Complete by · Processing time · Status · Where to go · Tracking reference · Upload scan · Notes (private)',
      'The one step button follows the status: Mark as requested → Mark as received → Reset status',
      'PSA and CENOMAR rows keep "Open PSA portal"; the CFO row keeps "Open CFO site"; a marriage license near its end shows the expiry warning',
      '"What to expect · Your {rite} wedding": the traditions guide (officiant, ceremony, food, custom, paperwork) and "confirm with" note. A Chinese rite adds the tea-ceremony and date-specialist links',
      'No date yet: "Set a wedding date to unlock deadline math." with "Set wedding date". No rite yet: "Choose ceremony type"',
      'First visit: "Start your checklist" with "Build my checklist"',
      '"Also tracking": documents kept from an earlier rite',
      'A refused read says "We couldn’t load your paperwork." and never offers to build the checklist again',
      'Not a wedding: "This event has no government paperwork to track. Contracts and receipts are in Documents."',
      '"See all documents" opens Documents',
    ],
    removed: [
      'Four coloured number tiles: one count line and three quiet rows (as the 25 Nov final-check drawing, section 5)',
      'Cards tinted by status: the status word alone carries the state',
      '"Back to event home": the sheet’s close button',
      'Save · Save scan · Save note as three loose buttons: each form row keeps its own save inside its box',
    ],
    sources: [
      'apps/web/app/dashboard/[eventId]/paperwork/page.tsx',
      'apps/web/lib/paperwork.ts',
      'apps/web/lib/wedding-traditions.ts',
      '/home/user/setnayan-specs/prototypes/final-check-area-2_2026-11-25/final-check-area-2_2026-11-25.html (section 5)',
    ],
    questions: [
      'A document row opens inside the same sheet, not as a second sheet on top. OK?',
      'The traditions guide is one row that opens, instead of sitting open above the documents. OK?',
    ],
  },

  // 4 ─────────────────────────────────────────────────────────────────────────
  {
    url: '/dashboard/[eventId]/details',
    name: 'Event Details',
    h: 980,
    frame: () =>
      detailsSheet(
        'event',
        lab('The basics') +
          `<div>${kv('Names', 'Carmina Reyes &amp; Paolo Santos')}${kv('Kind of wedding', 'Catholic ceremony')}${kv('Area', 'Laguna')}</div>` +
          lab('Key dates') +
          `<div>${kv('The wedding', '12 June 2027')}${kv('Ceremony', '3:00 PM')}${kv('Guests arrive', '2:30 PM')}${kv('Reception', '6:00 PM')}</div>` +
          lab('Venues') +
          `<div>${kv('Ceremony', `<span style="display:inline-flex;align-items:center;gap:6px">${ic('lock', 14)}San Agustin Church</span>`)}${kv('Reception', notSet)}</div>`,
      ),
    states: {
      'your access': () =>
        detailsSheet(
          'access',
          q('Who can open this event, and what each person can change.') +
            lab('Helpers') +
            `<div><div class="h3">You</div>${q('Your access')}</div>` +
            `<div>${kv('Guests', 'Edit')}${kv('Seats', 'View')}${kv('Schedule', 'View')}${kv('Suppliers', 'Off')}${kv('Hub', 'View')}${kv('Mood Board', 'View')}${kv('Budget', 'Off')}${kv('Payments', 'Off')}${kv('Memories', 'View')}</div>`,
        ),
      'hidden and failed': () =>
        detailsSheet(
          'guests-money',
          lab('Guests') +
            `<div>${kv('Your estimate', `About ${slot('n', 'events.estimated_pax')}`)}${kv('On your list', 'Hidden by the couple')}</div>` +
            lab('Budget') +
            `<div>${kv('Budget', 'Hidden by the couple')}</div>` +
            lab('Your suppliers') +
            `<div>${kv('Suppliers', readFailed())}</div>` +
            lab('Services') +
            `<div>${kv('Event Pro', 'Not added')}${kv('Setnayan AI', 'Not added')}${kv('Plan it myself', '<span class="sw2" style="display:inline-block;vertical-align:middle"></span>')}${kv('Papic', 'Not added')}</div>` +
            lab('Purchases') +
            `<div>${kv('Purchases', 'Hidden by the couple')}</div>`,
        ),
    },
    kept: [
      'Who sees it: a helper or coordinator. The couple is sent to Today’s ⚙ Event settings instead, so this is the read-only record',
      'The record’s name line: the names, then kind · date · area',
      'Five folds, one open at a time, each with a one-line summary: How it looks · How it works · Your event · Guests & money · Event access',
      'How it looks: Font · Colours · Buttons · Cover photo · Logo / monogram · Music',
      'How it works: the camera, gifts, logo and photo answers, and the Event Hub address',
      'Your event: The basics · Key dates · Venues · Love Story & message · What everyone wears',
      'Guests & money: Guests · Budget · Your suppliers · Services (with Plan it myself) · Purchases, each with its one quiet "Open …" link',
      'Event access for a helper: their own row, "Your access", each area as a word (Edit · View · Off)',
      'Three states never drawn alike: "Not set yet" · a failed read · "Hidden by the couple"',
      'A fact a booking holds carries the lock; tapping it says "Fixed by your booking" with "Contact support"',
      'Money rows read the Budget page’s own four numbers (Target · Agreed · Paid · Still owed) when the helper may see money',
    ],
    removed: [
      'Nothing dropped. The couple-only parts (Undo · Apply, "Finish your Event Hub", the row editors, People with access controls, Put this away) are not on a helper’s page and live in ⚙ Event settings',
    ],
    sources: [
      'apps/web/app/dashboard/[eventId]/details/page.tsx',
      'apps/web/app/dashboard/[eventId]/details/_components/record-fold.tsx',
      'apps/web/app/dashboard/[eventId]/details/_components/people-with-access.tsx',
      'apps/web/lib/event-details-record.ts',
      'apps/web/lib/event-details-sheet.ts',
      'apps/web/lib/delegate-areas.ts',
      'apps/web/lib/people-with-access.ts',
      'apps/web/lib/event-put-away.ts',
    ],
    questions: [
      'The shipped page draws the "Plan it myself" switch for a helper too, on a record that is otherwise read-only. Should a helper see it?',
      'A failed row says "Couldn’t read" here (house wording); the page says "Could not load this right now — refresh to try again." Use the house wording?',
    ],
  },

  // 5 ─────────────────────────────────────────────────────────────────────────
  {
    url: '/dashboard/creator',
    name: 'Your Chapters',
    frame: () =>
      overMyHome(
        sheet({
          title: 'Your Chapters',
          body:
            lab(`Partnerships · Discount offers (${slot('n to review', 'fetchCreatorInbox · lib/creator-offers.ts')})`) +
            rows(row({ t: 'Lira Catering', s: 'Your rate: a discount on your next booking', e: st('Pending', 'warn'), chev: true })) +
            lab(`Your chapters (${slot('n', 'creator_chapters')}) · 2026`) +
            rows(
              row({ t: 'Our garden wedding', s: 'Chapter 1 · Wedding', e: st('Everyone', 'ok'), chev: true }),
              row({ t: 'A week in Siargao', s: 'Chapter 2 · Travel', e: st('Only me'), chev: true }),
            ) +
            q('Text and links. No photos or videos.'),
          footer: btn('Create chapter', { icon: 'plus', rank: 'main', cls: 'cta' }),
        }),
      ),
    states: {
      'new chapter': () =>
        overMyHome(
          sheet({
            title: 'New chapter',
            body:
              `<div class="card rows">${frow('Title', ans('—'))}${frow('Type', ans(`Wedding ${ic('chevron-down', 16)}`))}</div>` +
              `<div>${lab('Your story')}<div class="inp" style="min-height:104px;align-items:flex-start;padding-top:14px;margin-top:6px"><span style="opacity:.55">Tell it the way you’d tell a friend.</span></div></div>` +
              `<div class="card rows">${frow('When did this happen?', ans('—'))}${row({ t: 'Which event is this about?', s: 'Optional · Not about one of my events', chev: true })}</div>` +
              q('Text and links. No photos or videos. Public posts can appear on Google and in AI answers.'),
            footer: btn('Create chapter', { icon: 'plus', rank: 'main', cls: 'cta' }),
          }),
        ),
      'one chapter': () =>
        overMyHome(
          sheet({
            title: 'Our garden wedding',
            body:
              q(`Chapter 1 · Wedding · ${slot('public id', 'creator_chapters.public_id')}`) +
              `<div>${lab('Who can read this?')}<div style="display:flex;flex-direction:column;gap:8px;margin-top:6px">${opt('Only me')}${opt('The people of this event')}${opt('Everyone', true)}</div></div>` +
              q('Anyone with your address can read it, and Setnayan may feature it on Stories. Public posts can appear on Google and in AI answers.') +
              rows(
                row({ t: 'Edit chapter', chev: true }),
                row({ t: 'Live on your public page', s: '/u/carmina', chev: true }),
              ),
            footer: btn('Delete', { icon: 'trash-2', cls: 'dngr' }),
          }),
        ),
    },
    kept: [
      'The page is "Your Chapters": the person’s own stories. It is not a profile form',
      'New chapter: Title · Type (Wedding · Travel · Food · Lifestyle) · Your story · When did this happen? · Which event is this about? (only events that are over), then "Create chapter"',
      'Your chapters, numbered by the day each is about and grouped by year; "Not placed yet" for one with no day',
      'Each chapter: its kind, who reads it, its public id, "Edit chapter" (the same fields, "Save changes") and Delete',
      '"Who can read this?" is one choice of three: Only me · The people of this event · Everyone, with the note for the choice said before it is pressed',
      'A published chapter links its live page, /u/{address}; choosing Everyone needs a web address from Profile first',
      'Partnerships: a supplier’s discount offer with "Your rate" and "Your viewers", Accept or Decline, "Credit in chapter (optional)", and "Past offers" with "Link chapter"',
      'An older chapter that already has a video or a teaser keeps it',
      'Empty: "No chapters yet. Create one above, write your story, then publish." A refused read drops the count, never says zero',
    ],
    removed: [
      'The new-chapter form sitting open above the list: "Create chapter" opens it',
      'Accept and Decline on the list itself: the offer row opens them',
    ],
    sources: [
      'apps/web/app/dashboard/(account)/creator/page.tsx',
      'apps/web/lib/creator-chapters.ts',
      'apps/web/lib/creator-offers.ts',
      'apps/web/app/dashboard/(account)/creator/offer-actions.ts',
    ],
    questions: [
      'This address is "Your Chapters" (a list of stories and a new-chapter form), not a creator profile form. Is a list sheet under My Home ⚙ › Your story right?',
      'The form opens from "Create chapter" instead of sitting open above the list. OK?',
    ],
  },

  // 6 ─────────────────────────────────────────────────────────────────────────
  {
    url: '/dashboard/[eventId]/studio/playlist',
    name: 'Your wedding playlist',
    h: 960,
    frame: () =>
      playlistOver(
        rise({
          title: `Your wedding playlist<small>${slot('n songs', 'countPositivePicks · lib/playlist.ts')} picked · ${slot('n', 'banned_songs')} on the don’t-play list</small>`,
          body:
            air +
            q('Synced with <b>Harana Band</b>. They’ll always see your latest picks.') +
            rows(
              row({ t: 'What your band is playing', s: 'Harana Band · Set 1 · First dance', chev: true }),
              row({ t: 'Songs you’ve already chosen', s: `${slot('n songs', 'buildUnsortedTray · lib/song-desk.ts')} not in a moment yet`, chev: true }),
            ) +
            rows(MOMENTS.map(([t, s, feel]) => row({ t, s, e: feel, chev: true }))),
        }),
      ),
    states: {
      'one moment': () =>
        playlistOver(
          rise({
            title: 'First dance',
            back: true,
            body:
              air +
              `<div>${lab('Feel')}<div class="chips" style="margin-top:6px">${['Acoustic', 'Classical', 'Jazz', 'OPM', 'Pop', 'Showband'].map((v) => `<span class="chip">${v}</span>`).join('')}</div></div>` +
              q('Optional. Name a feel and your band fills the gaps you don’t.') +
              rows(row({ t: 'At Last', s: 'Etta James · Play the radio edit', e: ib('pencil') })) +
              `<div class="card rows">${frow('Song', ans('—'))}${frow('Artist', ans('<span style="opacity:.55">Etta James</span>'), 'Optional')}${frow('Note for the DJ', ans('—'), 'Optional')}</div>`,
            footer: btn('Add a song', { icon: 'plus', rank: 'main', cls: 'cta' }),
          }),
        ),
      'failed read': () =>
        playlistOver(
          rise({
            title: 'Your wedding playlist',
            body: air + `<div class="card pad">${readFailed('Couldn’t read your picks')}${q('Nothing is lost. Refresh before you add songs, so nothing is added twice.')}</div>`,
          }),
        ),
    },
    kept: [
      'Eleven moments in order: Guest arrival · Processional · Ceremony · Recessional · Grand entrance · Cocktail hour · First dance · Parents dance · Dinner · Open floor · Don’t play these',
      'Each moment: its picks (song, artist, a note for the DJ), "Add a song", edit, and swipe to remove with Undo',
      'Feel per moment, one of six or none: Acoustic · Classical · Jazz · OPM · Pop · Showband. Tap the chosen one again to clear it. "Don’t play these" has no feel and asks "Why no-play?"',
      '"Songs you’ve already chosen": picks from the start that have no moment yet, each with "Place in…"; it goes away once all are placed',
      '"What your band is playing": the act’s own set lists, read-only, with the songs you asked for that are not in their set yet',
      'The sync line: "Synced with {act}" once a DJ or band is booked; before that "Build the lineup whenever you’re ready."',
      'The count line: songs picked across the timeline and how many are on the don’t-play list',
      'A failed picks read draws no moments and no tray, so nothing is added twice; a failed set-list read says so on its own',
      'Its door today is the playlist tool card in Chat',
    ],
    removed: [
      'Eleven open cards with their long hints: one list, and the hint sits inside the moment',
      'The tinted "Songs you’ve already chosen" box and the green sync box: plain rows and one quiet line',
      '"Back to {event}": the close button',
    ],
    sources: [
      'apps/web/app/dashboard/[eventId]/studio/playlist/page.tsx',
      'apps/web/app/dashboard/[eventId]/studio/playlist/_components/playlist-slot-section.tsx',
      'apps/web/app/dashboard/[eventId]/studio/playlist/_components/playlist-pick-row.tsx',
      'apps/web/app/dashboard/[eventId]/studio/playlist/_components/unsorted-tray.tsx',
      'apps/web/app/dashboard/[eventId]/studio/playlist/_components/host-setlist-panel.tsx',
      'apps/web/lib/playlist.ts',
      'apps/web/app/_components/chat/cards/tool-share-card.tsx',
      '/home/user/setnayan-specs/prototypes/event_pages_memories_doors_2026-11-16/event_pages_memories_doors_2026-11-16_fable.html (Playlist)',
    ],
    questions: [
      'A moment opens inside the same full screen (with a back arrow), not as a sheet on top of it. OK?',
      'The only way in today is the tool card in Chat. Should Chat’s top bar also carry a Playlist door?',
    ],
  },

  // 7 ─────────────────────────────────────────────────────────────────────────
  {
    url: '/dashboard/[eventId]/date-selection',
    name: 'Pick your date',
    frame: () =>
      dateRise({
        body:
          air +
          `<div><div class="h2">Carmina &amp; Paolo — here are your best dates</div>${q('Only pros shown. These all work.')}</div>` +
          `<div>${lab('Pin a must-have supplier')}<div class="chips" style="margin-top:6px"><span class="chip">${ic('star', 14)}&nbsp;Lira Catering</span><span class="chip">${ic('star', 14)}&nbsp;Harana Band</span></div></div>` +
          `<div class="card pad"><div class="lab">Our pick · Most suppliers free</div><div class="h2">Jun 12, 2027</div>${q('Saturday')}<div style="margin-top:8px">${kv('Your suppliers', slot('n of n available', 'candidate shortlist'))}${kv('Why this date', 'Wet season · lush greenery · covered venues advised')}${kv('Your budget', `${peso('events_host.estimated_budget_centavos')} budget`)}${kv('Services available', slot('n of n categories', 'marketplace coverage'))}${kv('Time to prepare', slot('n months away', 'prepStatus'))}</div><div style="margin-top:12px">${btn('Lock in Jun 12, 2027', { rank: 'main', cls: 'cta', after: 'arrow-right' })}</div></div>` +
          rows(
            row({ t: 'Jun 19, 2027', s: 'Saturday · Most time to plan', chev: true }),
            row({ t: 'Jul 3, 2027', s: 'Saturday · Most meaningful', chev: true }),
          ) +
          `<div>${btn('Pick a different date', { rank: 'link' })} ${btn('Get a meaningful suggestion', { rank: 'link' })}</div>`,
      }),
    states: {
      'no dates yet': () =>
        dateRise({
          body:
            `<div class="step" style="padding:8px 4px 0"><h2>Congratulations. Let’s start with your date.</h2>${rows(
              row({ t: 'I have a date in mind', s: 'Pick from the calendar', chev: true }),
              row({ t: 'Help me pick a meaningful one', s: 'Four questions, then five date suggestions', chev: true }),
              row({ t: 'I’m not ready yet', s: 'Explore the rest of your event first', chev: true }),
            )}${q('You can come back to this any time from Today.')}</div>`,
        }),
      'guided · step 2': () =>
        dateRise({
          back: true,
          body:
            `<div class="step" style="padding:8px 4px 0"><div class="prog"><i style="width:50%"></i></div><div class="of">Step 2 of 4</div><h2>Indoor, outdoor, or both?</h2>${q('Outdoor weddings carry weather considerations we’ll gently account for.')}${opt('Indoor')}${opt('Outdoor', true)}${opt('Mix of both')}${opt('Not decided yet')}</div>`,
          footer: btn('Continue', { rank: 'main', cls: 'cta', after: 'arrow-right' }),
        }),
    },
    kept: [
      'Three ways in: "I have a date in mind" · "Help me pick a meaningful one" · "I’m not ready yet" (marks the date undecided and goes back to Today)',
      'Calendar path: "What date are you thinking of?", one date field, "Why this date works" for the day picked, then "Lock this date and start planning"; a past day is refused',
      'Guided path, four questions: tradition · indoor or outdoor · dates close to your heart (add, kind, remove) · siblings marrying (sukob), then suggestions with reasons and "Lock this date"',
      'Dates from the start: up to three, ranked, with "Our pick", the winner words (Most suppliers free · Most services · Most meaningful · Most time to plan) and "Lock in {date}" on each',
      'Each date’s facts: Your suppliers · Meaningful · Why this date · Guest travel · Your budget · Services available · Time to prepare',
      '"Pin a must-have supplier" re-ranks the dates; notes say when locked suppliers narrowed the dates or clash with all of them',
      'A date with a booked supplier is not picked again: "Your date is set", the date, and "Contact support to change it"',
      'A refused supplier read says so; failed coverage says "Coverage unavailable", never a made-up count',
      'A Chinese rite adds the offer "Consult a date specialist" with "Find a date / feng-shui specialist"',
      'Only the couple can open it',
    ],
    removed: [
      'The round icon badges on the three choices and on every fact row (as the 25 Nov final-check drawing, section 2)',
      'Three full cards side by side: the pick is open, the other dates are rows that open the same facts',
      '"Back to {event}" and "Pick another path": the close and back arrows',
    ],
    sources: [
      'apps/web/app/dashboard/[eventId]/date-selection/page.tsx',
      'apps/web/app/dashboard/[eventId]/date-selection/_components/date-picker.tsx',
      'apps/web/app/dashboard/[eventId]/date-selection/_components/four-question-flow.tsx',
      'apps/web/app/dashboard/[eventId]/date-selection/_components/candidate-date-picker.tsx',
      'apps/web/app/dashboard/[eventId]/date-selection/_components/chinese-specialist-nudge.tsx',
      'apps/web/app/dashboard/[eventId]/date-selection/actions.ts',
      '/home/user/setnayan-specs/prototypes/final-check-area-2_2026-11-25/final-check-area-2_2026-11-25.html (section 2)',
    ],
    questions: [
      'Should "Pick your date" and "Find your date" become one screen? Both rank the same candidate dates.',
      'The guided path says "Step 1 of 4" on its questions, then "Step 5 of 5" on the suggestions. Count five steps throughout?',
      'Only the open "Our pick" shows its facts; the other dates open on tap. OK?',
    ],
  },
];
