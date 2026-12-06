// Host batch D: six host screens that fold into the Memories tab (sheets, one view, two risen tools).
import { shell, sheet, rise, rows, row, btn, ib, sel, st, slot, empty, errorState, readFailed, ic } from '../house-lib.mjs';

// Memories itself is approved and not redrawn: behind a sheet or a risen tool it is a short neutral list.
const MEM_PIN = `${sel('All')}<span class="sp"></span>${ib('settings')}`;
const MEM_LIST = `<div class="ph" style="height:150px"></div><div class="ph" style="height:260px"></div>`;
const mem = (overlay) => shell({ fam: 'ev', on: 'Memories', title: 'Memories', pin: MEM_PIN, list: MEM_LIST, overlay });

const two = (a, b) => `<span style="display:flex;flex-direction:column;min-width:0"><span>${a}</span><span class="q" style="font-weight:400">${b}</span></span>`;
const acts = (...b) => `<div style="display:flex;gap:8px;flex-wrap:wrap">${b.join('')}</div>`;

// ───────── 1 · Story Assignments ─────────
const MOMENTS = [
  ['Bridal March', 'The entrance', 'Tita Baby'],
  ['Exchange of Vows', 'The promise', ''],
  ['Veil &amp; Cord', 'The binding', 'Ninang Luz'],
  ['First Kiss', 'The seal', ''],
  ['Leaving the Church', 'The exit', ''],
  ['Cocktail Hour', 'The mingling', ''],
  ['Newlywed Entrance', 'The reception', ''],
  ['First Dance', 'The song', 'Marco Reyes'],
  ['Cake Cutting', 'The sweetness', ''],
  ['Money Dance', 'The celebration', ''],
];
const assignments = () =>
  mem(sheet({
    title: 'Story Assignments',
    body: rows(MOMENTS.map(([t, s, who]) => row({ t, s, e: who ? '' : 'Pick a guest…', eb: who || '', chev: true }))),
  }));
const oneMoment = () =>
  mem(sheet({
    title: 'First Dance',
    auto: true,
    body: `<div class="lab">The song</div>${rows(
      row({ t: 'Marco Reyes', s: slot('n nudges sent', 'kwento_assignments.nudge_count'), e: acts(btn('Nudge'), btn('Remove')) }),
    )}<div class="lab">Add a guest</div><div class="inp"><span class="ph" style="background:none">Pick a guest…</span><span class="sp"></span>${ic('chevron-down', 18)}</div>`,
    footer: btn('Assign', { rank: 'main', cls: 'cta' }),
  }));
const assignmentsFailed = () =>
  mem(sheet({
    title: 'Story Assignments',
    auto: true,
    body: errorState({ broke: 'Couldn’t read your story assignments', kept: 'Nothing was changed. Every assignment you made is still saved.' }),
  }));

// ───────── 2 · Photo Delivery ─────────
const keptNote = `<div class="card pad" style="display:flex;flex-direction:column;gap:6px"><div class="h3">Your photos stay — full resolution has a window</div><div class="q">Every photo is kept in your Memories for life. Full-size originals are kept ${slot('n months', 'retention by plan')}, then the 720p copy stays. Your Drive folder is yours: we only add to it.</div></div>`;
const syncMode = `<div class="lab">Sync mode</div><div class="h3">How should photos reach your Drive?</div>
<div class="opt on">${ic('shield-check')}${two('Review then release', 'Default · you stay in control')}<span class="sp"></span>${ic('check')}</div>
<div class="opt">${ic('radio')}${two('Sync live during the event', 'Real-time · see your archive fill up live')}</div>`;
const driveRows = rows(
  row({ t: 'Drive connected', s: 'carmina@example.com', e: btn('Disconnect', { icon: 'unlink-2' }) }),
  row({ t: 'Folder', s: 'Setnayan · Carmina &amp; Paolo · 2027-03-13' }),
);
const delivery = () =>
  mem(sheet({
    title: 'Photo Delivery',
    body: `${keptNote}${syncMode}${driveRows}<div><div class="h3">Ready when you are</div><div class="q">Setnayan is holding your photos. Release the full archive to your Drive in one pass.</div></div>`,
    footer: btn('Release to Drive', { icon: 'cloud-upload', rank: 'main', cls: 'cta' }),
  }));
const deliveryIdle = () =>
  mem(sheet({
    title: 'Photo Delivery',
    body: `${syncMode}<div><div class="h3">Keep your own copy in Google Drive</div><div class="q">Your photos already live here in Setnayan. Connect your Google Drive and we’ll also drop every finished photo and clip into one folder you own.</div></div>
<div class="card pad" style="display:flex;gap:10px;align-items:flex-start">${ic('shield-check')}<div class="q">Setnayan can open only the one folder it makes, never your existing files or photos.</div></div>
${rows(row({ t: 'Connect Drive', s: 'Step 1' }), row({ t: 'Suppliers deliver', s: 'Step 2 · finals drop into your folder' }), row({ t: 'Own the archive', s: 'Step 3 · that folder is yours' }))}`,
    footer: `${btn('Connect Google Drive', { icon: 'cloud-upload', rank: 'main', cls: 'cta' })}${btn('Not now — I’ll download them myself', { rank: 'link' })}`,
  }));
const deliveryFailed = () =>
  mem(sheet({
    title: 'Photo Delivery',
    auto: true,
    body: `${driveRows}${errorState({ broke: 'Upload failed', kept: `${slot('n files', 'events_host.photo_delivery_failed_count')} couldn’t make it after several retries. Setnayan still has your photos.`, action: 'Retry upload' })}`,
  }));

// ───────── 3 · Kept alive (a view of Memories) ─────────
const ARC = [
  ['How it begins', 'The opening', ['Save the Date']],
  ['What the day actually was', 'The moment', ['Papic', 'Patiktok']],
  ['Everyone who couldn’t be there', 'The people', ['Live Watch Cast']],
  ['The night, told back to you', 'The stories', ['Photo Notes · with Papic']],
  ['Unmistakably yours', 'The look &amp; the sound', ['Mood Board', 'Logo Maker', 'Music Maker', 'Playlist']],
  ['Your front-page story', 'Kept together', ['Event Hub', 'Photo Delivery', 'Indoor Blueprint']],
];
const arcRow = ([t, s, chips]) =>
  `<div class="row"><div class="t"><b>${t}</b><span>${s}</span><div class="chips" style="margin-top:8px">${chips.map((c) => `<span class="chip">${c}</span>`).join('')}</div></div></div>`;
const storied = (failed) =>
  failed
    ? `<div class="card pad" style="display:flex;flex-direction:column;gap:6px">${readFailed('Couldn’t read your guests’ stories')}<div class="q">This does not mean there is none. Nothing has been lost or removed.</div></div>`
    : `<div class="lab">Most storied moments</div><div style="display:flex;gap:8px">${[1, 2, 3].map(() => `<div class="ph" style="height:96px;flex:1;display:flex;align-items:flex-start;justify-content:flex-end;padding:6px">${slot('n', 'getKwentoDensity')}</div>`).join('')}</div>`;
const voices = `<div class="lab" style="display:flex;align-items:center">Mga Boses · what your guests are saying<span class="sp"></span>${btn('See all', { rank: 'link' })}</div>${rows(
  row({ t: '“Umiyak si Lolo nung first dance.”', s: '— Tita Baby' }),
)}`;
const keptAlive = (failed) =>
  shell({
    fam: 'ev',
    on: 'Memories',
    title: 'Memories',
    pin: `${sel('Kept alive')}<span class="sp"></span>${ib('settings')}`,
    list: `<div class="h2">Your wedding, kept alive.</div>${storied(failed)}<div class="card rows">${ARC.map(arcRow).join('')}</div>${failed ? '' : voices}${rows(
      row({ t: 'Story Assignments', s: 'Ask the right person to tell each story', chev: true }),
    )}`,
    cta: btn('Add to your Memories', { icon: 'plus', rank: 'main', cls: 'cta' }),
  });

// ───────── 4 · Thank-You Video ─────────
const filmFacts = `<div class="card pad"><div class="kv"><span>Photos cleared to share</span><span>${slot('n photos', 'buildThankYouVideoPlan')}</span></div><div class="kv"><span>Length</span><span>${slot('n seconds', 'plan.targetSec')}</span></div><div class="kv"><span>Music</span><span>${slot('track name', 'plan.musicLabel')}</span></div></div>`;
const thankYou = () =>
  mem(rise({
    title: 'Thank-You Video',
    body: `${filmFacts}<div>${st('Your film is ready.', 'ok')}</div><div class="ph" style="height:380px;display:grid;place-items:center">${ic('play', 40)}</div>`,
    footer: `${btn('Save to my phone', { icon: 'share', rank: 'main', cls: 'cta' })}${btn('Make it again', { icon: 'film', cls: 'cta' })}`,
  }));
const thankYouBefore = () =>
  mem(rise({
    title: 'Thank-You Video',
    body: `${filmFacts}<div class="q">The film is made on your phone and saved to it.</div>`,
    footer: btn('Make the film', { icon: 'film', rank: 'main', cls: 'cta' }),
  }));
const thankYouShort = () =>
  mem(rise({
    title: 'Thank-You Video',
    body: empty({ fact: 'Not enough shareable photos yet', line: slot('the reason, in a sentence', 'buildThankYouVideoPlan → plan.reason') }),
  }));

// ───────── 5 · Memory lane ─────────
const laneStat = (word, from, failed) => `<span>${failed ? readFailed() : slot('n', from)} <span class="q">${word}</span></span>`;
const lane = (failed) =>
  mem(rise({
    title: 'Memory lane',
    body: `<div class="card">
<div class="frow"><div class="l">Memory lane mode<small>${failed ? 'Couldn’t read what Memory lane is showing' : 'Showing now: your photos as they happen (set by your event date)'}</small></div>${failed ? readFailed() : sel('Auto')}</div>
<div class="frow" style="border-top:1px solid var(--line);flex-wrap:wrap;gap:6px 14px;font-size:13px">${laneStat('on Memory lane', 'wall_feed', failed)}${laneStat('hidden', 'wall_feed', failed)}${laneStat('screens connected', 'wall_display_sessions', failed)}</div>
</div>
<div class="card rows">
<div class="frow"><div class="l">On guests’ phones<small>Venue screens and your guests’ own phones while the event is on</small></div><span class="sw2 on"></span></div>
<div class="frow"><div class="l">Photos shown</div>${slot('n photos', 'events.wall_photo_count')}</div>
<div class="frow"><div class="l">Layout</div>${sel('Mosaic')}${btn('Save')}</div>
</div>
<div class="card rows">
${row({ t: slot('screen code', 'wall_display_sessions.display_code'), s: 'on a screen', e: ib('x') })}
<div class="frow"><div class="l"><small>Projector: open /wall on any TV or projector browser and enter a screen code.</small></div>${btn('Generate screen code', { icon: 'plus', rank: 'main' })}</div>
</div>
<div class="lab">On Memory lane now — newest first</div>
<div style="display:flex;gap:8px">${[0, 1, 2, 3].map((i) => `<div class="ph" style="height:78px;flex:1;display:flex;align-items:flex-end;justify-content:center;gap:10px;padding:6px${i === 3 ? ';opacity:.45' : ''}">${i === 3 ? ic('rotate-ccw', 16) : ic('eye-off', 16) + ic('x', 16)}</div>`).join('')}</div>
<div class="lab">Guest Stories (Photo Notes)</div>
<div class="card rows">
<div class="frow"><div class="l">Flash to Memory lane<small>Flash stories post by themselves; longer stories go to review first</small></div><span class="sw2 on"></span></div>
<div class="row"><div class="t"><b>Tita Baby</b><span>“Ang ganda ng first dance!”</span><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${btn('Approve', { icon: 'check' })}${btn('Reject')}${btn('Show on Memory lane', { icon: 'monitor-play' })}${btn('Block guest', { rank: 'link' })}</div></div></div>
</div>`,
  }));
const laneLocked = () =>
  mem(rise({
    title: 'Memory lane',
    body: empty({ fact: 'Memory lane', line: 'Project your guests’ photos at the venue in real time. Memory lane is a Papic add-on.', action: 'See it in Add-ons', icon: 'sparkles' }),
  }));

// ───────── 6 · One code for everyone ─────────
const oneCode = () =>
  mem(sheet({
    title: 'One code for everyone',
    auto: true,
    body: `<div style="display:grid;place-items:center;padding:8px 0"><div class="card" style="padding:12px;display:grid">${ic('qr-code', 132)}</div></div>
<div><div class="h3">Print it, or show it at the door</div><div class="q">Anyone who scans it gets a camera and shoots from your shared credits. Each guest’s own invite QR is their camera too.</div></div>
<div class="q">Anyone holding this code can shoot. Reprint from a fresh code if it ends up somewhere you didn’t intend.</div>`,
    footer: `${btn('Print the poster', { icon: 'printer', rank: 'main', cls: 'cta' })}${btn('Copy link', { icon: 'copy', cls: 'cta' })}`,
  }));
const oneCodeOff = (notice, action) =>
  mem(sheet({
    title: 'One code for everyone',
    auto: true,
    body: `<div style="display:flex;gap:10px;align-items:flex-start">${ic('circle-alert')}<div><div class="h3">Not working yet</div><div class="q">${notice}</div></div></div>
<div class="q">Your guests’ own invite QRs still work — this only affects the one shared code.</div>`,
    footer: action ? btn(action, { rank: 'main', cls: 'cta' }) : '',
  }));

export const screens = [
  {
    url: '/dashboard/[eventId]/alaala/assignments',
    name: 'Story Assignments',
    h: 860,
    frame: () => assignments(),
    states: { 'a moment open': () => oneMoment(), 'failed read': () => assignmentsFailed() },
    kept: [
      'The ten story moments in their fixed order, each with its name and eyebrow (KWENTO_MOMENTS).',
      'Who holds each moment; a moment can hold more than one guest.',
      'Pick a guest… (attending guests not already on that moment) and Assign.',
      'Nudge and Remove on each assigned guest; the nudges-sent count; "No nudges left" at the limit; "Nudged" after a send.',
      '"No guests to assign" when the picker has nobody left.',
      'Failed read says so and says nothing was changed.',
      'A helper without the guest list still gets "not shared with you".',
    ],
    removed: [
      'The "← Memories" link: the sheet closes back to Memories.',
      'The picker and buttons under every moment on one long page: they open in the moment’s own row sheet.',
    ],
    sources: [
      'apps/web/app/dashboard/[eventId]/alaala/assignments/page.tsx',
      'apps/web/app/dashboard/[eventId]/alaala/assignments/_components/assignment-controls.tsx',
      'apps/web/lib/kwento-moments.ts',
      'setnayan-specs/prototypes/event_pages_memories_doors_2026-11-16/event_pages_memories_doors_2026-11-16_fable.html :: Story Assignments',
    ],
    questions: ['A moment opens as its own row sheet for Assign, Nudge and Remove (instead of all ten pickers on one page). OK?'],
  },
  {
    url: '/dashboard/[eventId]/studio/photo-delivery',
    name: 'Photo Delivery',
    h: 900,
    frame: () => delivery(),
    states: { 'Drive not connected': () => deliveryIdle(), 'upload failed': () => deliveryFailed() },
    kept: [
      'The two Sync mode cards (owner kept them): Review then release · Sync live during the event; one press saves.',
      'The note that every photo stays in Memories and full resolution has a window.',
      'Drive connected: folder, account, Disconnect, "Use a different account" when it is not the sign-in.',
      'Review mode: "Ready when you are" and Release to Drive. Live sync: no release step.',
      'Not connected: Connect Google Drive, "Not now — I’ll download them myself", the three steps, "Drive setup pending" while Google review is open.',
      'Not drawn but kept: upload progress, "Delivery complete" with Open in Drive and Re-deliver new photos, the Reconnect Drive banner, the saved and refused lines.',
      'Upload failed says how many files failed and offers Retry upload.',
    ],
    removed: [
      '"Back to Memories" link: the sheet closes back to Memories.',
      'The three bullets inside each Sync mode card: the title and its one tagline stay.',
      'The label "Safe by design" and "R2" in the copy: plain words only.',
    ],
    sources: [
      'apps/web/app/dashboard/[eventId]/studio/photo-delivery/page.tsx',
      'apps/web/app/dashboard/[eventId]/studio/photo-delivery/_components/photo-delivery-panel.tsx',
      'apps/web/app/_components/drive-connect-card.tsx',
      'setnayan-specs/prototypes/event_pages_memories_doors_2026-11-16/event_pages_memories_doors_2026-11-16_fable.html :: Photos to Drive',
    ],
    questions: [
      'The shipped page types "3 months" for how long full-size originals are kept; the brand rule says 3, 6 or 12 months by plan. Should this line read the plan’s months (drawn as a slot)?',
      'The sheet is titled "Photo Delivery" (the page’s tab title), not the long masthead "Send your finalized photos to Google Drive". OK?',
    ],
  },
  {
    url: '/dashboard/[eventId]/alaala',
    name: 'Your wedding, kept alive.',
    h: 1400,
    frame: () => keptAlive(false),
    states: { 'failed read': () => keptAlive(true) },
    kept: [
      'The title "Your wedding, kept alive."',
      '"Most storied moments": photos with their story count, only when stories exist.',
      'The six stages of the day in order, each with its doors into the real feature (the chips).',
      '"Mga Boses · what your guests are saying": up to three approved stories with the guest’s name ("A guest" when names are not shared), and "See all" into photo moderation.',
      'The Story Assignments door.',
      '"Add to your Memories" into the services list.',
      'A failed stories read says so; it never looks like "no stories yet".',
    ],
    removed: [
      'The long line under each stage, and the paragraph under Story Assignments (it typed a count of moments).',
      'The closing line "Every piece you add becomes part of your Memories": the button says it.',
      '"Manage assignments →" as a second filled button: it is the Story Assignments row.',
      'The chip "Monogram Maker" reads "Logo Maker" (word rule); "free with Papic" reads "with Papic" (no price word typed).',
    ],
    sources: [
      'apps/web/app/dashboard/[eventId]/alaala/page.tsx',
      'apps/web/lib/add-ons-catalog.ts',
      'apps/web/app/dashboard/[eventId]/_components/read-refused-notice.tsx',
      'setnayan-specs/prototypes/event_pages_memories_doors_2026-11-16/event_pages_memories_doors_2026-11-16_fable.html :: Kept alive',
    ],
    questions: [
      'This page reads only guest stories; the rest is a fixed list of doors. Keep it as a "Kept alive" choice in the Memories selector (drawn), rather than retire it?',
      'The catalogue label is still "Monogram Maker". Rename it to "Logo Maker" in the catalogue?',
    ],
  },
  {
    url: '/dashboard/[eventId]/memories/thank-you',
    name: 'Thank-You Video',
    frame: () => thankYou(),
    states: { 'before the film': () => thankYouBefore(), 'not enough photos': () => thankYouShort() },
    kept: [
      'What the film uses: the photos cleared to share, its length, its music (or "with no music yet").',
      'Make the film; it is made on this phone, with "Making your film…" progress and "keep this screen open".',
      '"Your film is ready.", the player, Save to my phone, Make it again.',
      '"Not enough shareable photos yet" with the reason.',
      'A failed make or a failed save says so and says nothing was saved.',
      'Only a host opens it.',
    ],
    removed: [
      'The summary sentence is three short rows (photos, length, music).',
      'Two filled buttons when the film is ready: Save to my phone is the main one, Make it again is neutral.',
    ],
    sources: [
      'apps/web/app/dashboard/[eventId]/memories/thank-you/page.tsx',
      'apps/web/app/dashboard/[eventId]/memories/thank-you/_components/thank-you-maker.tsx',
      'apps/web/lib/add-ons-catalog.ts',
      'setnayan-specs/prototypes/event_pages_memories_doors_2026-11-16/event_pages_memories_doors_2026-11-16_fable.html :: Thank-You Video',
    ],
    questions: ['The film is free for every event today, so the pay-at-save step (price read from the catalogue) is kept in code but not drawn. OK to leave it undrawn?'],
  },
  {
    url: '/dashboard/[eventId]/live',
    name: 'Memory lane',
    h: 1020,
    frame: () => lane(false),
    states: { 'failed read': () => lane(true), 'not added yet': () => laneLocked() },
    kept: [
      'Memory lane mode: Auto · Teaser · Live · Recap, with "Showing now" and who set it.',
      'The three counts: on Memory lane · hidden · screens connected. A refused count is never zero.',
      'Where it shows: the on-guests’-phones switch.',
      'Display: Photos shown, Layout (Mosaic · Grid · Hero · Polaroid), Save.',
      'Generate screen code; each code with "on a screen" or "unclaimed" and its revoke; the projector address.',
      'The newest tiles: hide from Memory lane, hide from Memory lane and Memories, show again. Empty: "No photos on Memory lane yet".',
      'The FaceBlock note with its blur-ready count, when guests asked for FaceBlock (kept, not drawn).',
      'Guest Stories: the Flash to Memory lane switch and the queue: Approve · Reject · Show on / Take off Memory lane · Block guest; held stories are marked.',
      'Couple or coordinator only. Not added yet: the door to Add-ons.',
    ],
    removed: [
      'The typed limits in the helper text (seconds and character counts): said in plain words.',
      'Filled Approve and Save buttons: Generate screen code is the one main button.',
    ],
    sources: [
      'apps/web/app/dashboard/[eventId]/live/page.tsx',
      'apps/web/app/dashboard/[eventId]/live/_components/mode-control.tsx',
      'apps/web/app/dashboard/[eventId]/live/_components/flash-auto-wall-toggle.tsx',
      'apps/web/app/dashboard/[eventId]/studio/papic/_components/live-wall-controls.tsx',
      'apps/web/app/dashboard/[eventId]/studio/papic/moderation/_components/kwento-queue.tsx',
      'apps/web/app/dashboard/[eventId]/studio/papic/moderation/_components/kwento-queue-controls.tsx',
      'setnayan-specs/prototypes/event_pages_memories_doors_2026-11-16/event_pages_memories_doors_2026-11-16_fable.html :: Memory lane',
    ],
    questions: ['Is "Generate screen code" the one main button of this tool (Approve and Save drawn neutral)?'],
  },
  {
    url: '/dashboard/[eventId]/studio/papic/crew',
    name: 'One code for everyone',
    frame: () => oneCode(),
    states: {
      'private event': () => oneCodeOff('Your event is set to private, so this link opens to “Link not found” for everyone — including your own guests. Set it to public or unlisted when you are ready for people to join.', 'Open your Event Hub settings'),
      'failed read': () => oneCodeOff('We couldn’t check your shared code just now. Reload the page to try again.', ''),
    },
    kept: [
      'The one shared QR for the event’s join link.',
      '"Print it, or show it at the door", Copy link, Print the poster.',
      'Copy link shows the link itself when the phone blocks copying.',
      'The warning that anyone holding the code can shoot.',
      '"Not working yet" with the true reason (private, no address, launch not due, link expired) and the door to Event Hub settings for a private event.',
      'Couple only.',
    ],
    removed: ['"Back to Papic" link: the sheet closes back to Memories.'],
    sources: [
      'apps/web/app/dashboard/[eventId]/studio/papic/crew/page.tsx',
      'apps/web/app/dashboard/[eventId]/studio/papic/crew/_components/copy-button.tsx',
      'apps/web/lib/shared-join-link.ts',
      'apps/web/app/dashboard/[eventId]/studio/papic/_components/one-code.tsx',
      'setnayan-specs/prototypes/event_pages_memories_doors_2026-11-16/event_pages_memories_doors_2026-11-16_fable.html :: Shared code (One code for everyone)',
    ],
    questions: ['The same QR, Copy link and Print poster already sit under "How guests get in" in Event Details. Keep this sheet as a second door from Memories?'],
  },
];
