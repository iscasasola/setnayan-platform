/**
 * GUARD — the uploads switch governs something, and it governs it honestly.
 *
 * Owner 2026-08-26: *"a toggle will set if they will allow people to upload
 * photos manually as well"* and *"uploading can depend on the toggle for photo
 * upload."*
 *
 * ⛔ IT WAS DELIBERATELY NOT BUILT UNTIL THE PICKER EXISTED. A switch with
 * nothing behind it is a gate with no handle — this codebase has found five of
 * those, including a column that sat unread for seven weeks while the feature
 * it controlled was believed to be running. The order was: build the door,
 * then the lock.
 *
 * ⚖ IT DEFAULTS OPEN, and that is a stated choice rather than an accident.
 * Papic's purpose is now the event's media library; a library that refuses the
 * most obvious way to put something in it would be closed against its own
 * point, and an upload costs a credit exactly like a shot — so an open door is
 * not a free one.
 *
 * ✅ AND THE SERVER READS IT NOW TOO — 2026-08-26, the same day. This docblock
 * used to say the screen was enough "because today the only manual-upload path
 * is the couple's own picker", and named the condition for that stopping being
 * true. It was a bet on nothing else ever reaching the write, which is the
 * live-photo-wall shape: the only "off" the product offered closed the venue
 * screens while the feed carried on to a hundred phones. A server action is a
 * public endpoint, so a hidden button is one `fetch` from not being hidden.
 *
 * `lib/papic-uploads-open.ts` is now asked on BOTH server paths — the presign
 * (`/api/upload`, as the orphan-byte leak guard) and the write
 * (`recordSeatCapture`, as the door). It keys on the SEAT — the Uploads camera's
 * `seat_index` — so it is a fact in the database rather than a claim the client
 * makes, and it therefore already covers a surface nobody has written yet.
 * `app/papic/the-meter-is-the-only-door.test.ts` rule 5 pins that, including
 * that the check sits ABOVE the credit spend.
 *
 * 🔑 SO WHAT RULE 8 BELOW STILL DEFENDS IS THE COPY, NOT THE GATE. The OFF text
 * is a claim about the whole gallery — "Nothing can be added from a phone or
 * laptop" — and that stays true only while the paths that could add something
 * are the ones this gate covers.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PAPIC = dirname(dirname(fileURLToPath(import.meta.url)));
/* 🗂 THE SWITCH MOVED WITH THE FILES (owner 2026-10-23, PR-B): the Papic page is the camera only, and + Add photos —
   the uploader this switch governs — is on the event's Memories tab, where the sheet offers the switch while it is
   off. `PAGE` is where the uploader branches now; `PAPIC_PAGE` still reads the save's outcome (the action lands there). */
const PAGE = readFileSync(join(PAPIC, '..', '..', 'memories', 'page.tsx'), 'utf8');
// The Papic page is gone (2026-10-26) — its banners (which say a save's outcome) moved, unchanged, to the card.
const PAPIC_PAGE = readFileSync(join(PAPIC, '_components', 'papic-outcome-banners.tsx'), 'utf8');
const CHOICE = readFileSync(join(PAPIC, '_components/uploads-open-choice.tsx'), 'utf8');
const ACTIONS = readFileSync(join(PAPIC, 'actions.ts'), 'utf8');

test('the switch exists on all three layers — column, action, control', () => {
  assert.match(ACTIONS, /papic_uploads_open/, 'the action no longer writes the column');
  assert.match(ACTIONS, /export async function setPapicUploadsOpen/, 'the action is gone');
  assert.match(CHOICE, /export function UploadsOpenChoice/, 'the control is gone');
  assert.match(PAGE, /<UploadsOpenChoice/, 'the control is not mounted — an unmounted control is not a control');
});

test('🚨 the switch actually GOVERNS the picker', () => {
  // The failure being guarded is a switch that saves a value nobody reads.
  assert.match(PAGE, /const uploadsOpen =/, 'the page no longer reads the column');
  // Since 2026-10-23 the uploader's one door is Memories' + Add photos: OFF, its sheet offers the switch; ON, the
  // shipped uploader (which claims the uploads camera on the first pick — 2026-10-26, one press). The branch is on the
  // switch's own value.
  // 🔁 UPDATED ON PURPOSE 2026-12-02 (Memories speed pass): ON streams the same shipped uploader in
  // (`HostAddToLibrary` → `<AddToLibrary`), so the grid never waits for the camera. Same branch, NOT WEAKENED.
  assert.match(
    PAGE,
    /addPhotos = !uploadsOpen \? \(\s*<UploadsOpenChoice[\s\S]{0,200}?\) : \(\s*<Suspense\b[\s\S]{0,120}?<HostAddToLibrary\b/,
    'the + Add photos door no longer branches on the switch — turning it off would save a value and change nothing a person can see',
  );
  assert.match(PAGE, /async function HostAddToLibrary\([\s\S]*?return <AddToLibrary\b/, 'the streamed door no longer draws the shipped uploader');
});

test('⚠ an absent column means OPEN, never closed', () => {
  // The column lands in 20271170068924. On a pre-migration database the read
  // must not close the library's most obvious door on everybody.
  // ⚠ MATCHED ON THE ASSIGNMENT, NOT ON ONE SPELLING OF THE CAST. The first
  // version pinned the exact expression `papic_uploads_open as boolean | null)
  // ?? true`, and went red the moment the read moved onto its own round trip —
  // a correct change failing a guard that was describing characters instead of
  // behaviour. What must hold is that the fallback in THIS assignment is open.
  const assignment = PAGE.match(/const uploadsOpen\s*=[\s\S]{0,300}?;/)?.[0] ?? '';
  assert.ok(assignment, 'the uploadsOpen assignment is gone from the page');
  assert.match(
    assignment,
    /\?\?\s*true/,
    'a missing column no longer falls back to open — every couple on a pre-migration database loses uploading with no explanation',
  );
});

test('🚨 the control posts the value it WANTS, never a flip of what it read', () => {
  // A toggle that flips "whatever it last saw" lands on the opposite of what
  // somebody pressed when the page is stale or they double-tap — and this one
  // decides whether a wedding's gallery can be added to.
  assert.match(CHOICE, /name="open" value=\{open \? '0' : '1'\}/, 'the control no longer posts an explicit target value');
  assert.match(
    ACTIONS,
    /const open = String\(formData\.get\('open'\) \?\? ''\) === '1';/,
    'the action derives the new value from something other than the posted intent',
  );
  assert.ok(!/papic_uploads_open: !/.test(ACTIONS), 'the action negates the current value — that is the flip this rule exists to prevent');
});

test('the copy says what it costs, and what OFF actually means', () => {
  // F-W2-31 (walk 14 Nov): the cost is ASKED (`uploadPhotoCostWords` → `papicCaptureCost`), never a typed "a credit".
  assert.match(CHOICE, /uploadPhotoCostWords\(\)/, '"allow uploads" reads like a free door unless the cost is on the same screen');
  assert.match(CHOICE, /Only what your cameras capture/, 'the off state no longer says what it does — a switch whose off position is unexplained gets left on');
});

test('🚨 saving it is confirmed, never silent', () => {
  // Nine settings on this page once saved into the void.
  assert.match(ACTIONS, /uploads_open_set=/, 'the action no longer reports its outcome');
  assert.match(PAPIC_PAGE, /uploadsOpenSet \?/, 'the outcome is emitted and read by nothing — the exact defect the banners guard was written after');
});

/**
 * 🪤 RULE 7 EXISTS BECAUSE RULES 1–6 PASSED WHILE THE SWITCH GOVERNED NOTHING.
 *
 * The first cut read `ev.papic_uploads_open` off the page's main event select —
 * which never named the column. It was always `undefined`, `?? true` reported
 * OPEN, and the picker rendered for a couple who had switched it off. Every
 * other rule here was satisfied: the column existed, the control was mounted,
 * the branch was wired, the save was confirmed. **I guarded the branch and not
 * the source**, which is the same mistake as guarding a component's shape
 * instead of censusing the thing.
 *
 * ⚠ It must be its OWN round trip, not an extra name on the main select. The
 * column lands in a migration; naming an unknown column makes PostgREST refuse
 * the WHOLE query, and this page calls `notFound()` when that read comes back
 * empty — so the "safe" one-line version turns a missing migration into a
 * celebration that does not exist. `papic_style` above it is the precedent.
 */
test('7 · the value the picker branches on is actually SELECTED from the database', () => {
  const src = PAGE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');

  // ⚠ `,?` IS LOAD-BEARING. Without it this missed every multi-line select —
  // which in this file is written `.select(\n  '…',\n)` with a trailing comma —
  // so folding the column into the main event read counted as ZERO selects and
  // the rule passed on the arrangement it exists to forbid. Measured, not
  // assumed: the sabotage went 1 → 1 and stayed green.
  // A select is a quoted list, or a template around the clock's own list (`${EVENT_CLOCK_COLUMNS}`): both kinds count.
  const selects = src.match(/\.select\(\s*(?:'[^']*\bpapic_uploads_open\b[^']*'|`[^`]*\bpapic_uploads_open\b[^`]*`)\s*,?\s*\)/g) ?? [];
  assert.equal(
    selects.length,
    1,
    `papic_uploads_open is named in ${selects.length} select(s) on the Papic ` +
      `studio page — expected exactly 1. Zero means the switch governs nothing ` +
      `and reports OPEN forever; more than one is a second copy of the read.`,
  );

  // 🔌 FOLDED INTO THE ONE EVENT READ (2026-10-13, owner: least requests per
  // screen). It used to be its own round trip so a database that predated the
  // column could not take the main read down. That database no longer exists:
  // the migration has been in the replay and in production for two months. So
  // what must hold now is that the migration is still in the tree — delete it
  // and the main event read (and the page) would fail, and this goes red first.
  assert.ok(
    existsSync(join(dirname(dirname(fileURLToPath(import.meta.url))), '..', '..', '..', '..', '..', '..', '..', 'supabase', 'migrations', '20271170068924_papic_uploads_open.sql')),
    'the papic_uploads_open migration is gone, but the main event read names the column',
  );

  // The branch must consume THAT read, not something shaped like it.
  assert.match(
    src,
    /const uploadsOpen\s*=[\s\S]{0,200}uploadsRow/,
    'the picker branches on a value that does not come from the select above — ' +
      'which is exactly how this shipped governing nothing the first time',
  );
});

/**
 * 🔒 RULE 8 — THE TRIPWIRE THAT MAKES THE BASELINE LINE HONEST.
 *
 * `handles-have-gates.db.test.ts` flags a switch written and read by one surface
 * and asks the question a scanner cannot: does the copy beside it promise
 * something it does not do? The OFF text reads *"Nothing can be added from a
 * phone or laptop"*, which is a claim about the WHOLE gallery.
 *
 * ✅ THE GATE HALF IS SETTLED — the server reads the column on both the presign
 * and the write, keyed on the Uploads camera's seat rather than on which screen
 * called. So a new surface pointed at that seat is already covered.
 *
 * ⛔ THE COPY HALF IS NOT, AND THAT IS WHAT THIS RULE IS FOR. A path that
 * records captures on a DIFFERENT seat — a guest picker, a supplier upload, a
 * new camera surface — is outside the gate by design (the switch must never stop
 * a paparazzo photographing a wedding), and at that moment the OFF sentence
 * becomes a promise the product does not keep. So this fails the moment a FOURTH
 * thing records a capture, and whoever trips it owes one answer: does the new
 * path add photos BY HAND, and if so does it go through the same gate?
 *
 * 📎 THE BASELINE LINE THIS USED TO POINT AT IS GONE, and its removal was not a
 * choice — `handles-have-gates.db.test.ts` demanded it. That baseline records
 * switches written and read by ONE surface; the moment the server started
 * reading this column the line stopped being true, and the guard failed until it
 * was deleted. **A first attempt rewrote it to describe the new arrangement and
 * that was also refused, correctly**: the file is a list of screen-local
 * switches, not a place to explain one that has stopped being screen-local.
 *
 * ⚠ Counted at the CALL, not by importing the module: the point is how many
 * places can put a row in, and an import that is never called is not a path.
 */
test('8 · exactly three things record a capture — a fourth must answer for the OFF copy', () => {
  const WEB = join(import.meta.dirname, '..', '..', '..', '..', '..', '..');
  const known = [
    'app/dashboard/[eventId]/studio/papic/_components/add-to-library.tsx',
    'app/papic/seat/[token]/_components/camera-bridge-panel.tsx',
    // 📷 ONE CAMERA (owner 2026-11-22): the seat camera's lane on the one camera — every seat shot records here.
    // The route is thin now: its record lives in the seat lane, which the route and
    // the background-send landing (`/api/papic/landed`) both call — one path, not two.
    'lib/papic-upload/seat-lane.server.ts',
    // ⏳ THE COUNTDOWN VIDEO (8 Dec 2026): adds photos BY HAND — and through the SAME gate. It records on the host's own
    // camera (the seat Add photos uses), through the same `/api/upload` seat presign and the same `recordSeatCapture`,
    // both of which ask `papicManualUploadsClosed` on that seat before anything is written; switched off, it is refused
    // with `uploads_closed` and says so (`readable`, shared with Add photos). The OFF copy stays true.
    'app/dashboard/[eventId]/memories/countdown/_components/countdown-upload.tsx',
  ];

  const found = execFileSync(
    'grep',
    ['-rlE', 'recordSeatCapture\\(', 'app', 'lib', '--include=*.ts', '--include=*.tsx'],
    { cwd: WEB, encoding: 'utf8' },
  )
    .split('\n')
    .filter(Boolean)
    .filter((f) => !f.includes('.test.'))
    // app/papic/actions.ts DECLARES it; it does not call it.
    .filter((f) => f !== 'app/papic/actions.ts')
    // The offline drain and the camera-bridge sink take a `record` CALLBACK that
    // the two seat components above hand them — they are the same path, plumbed.
    .filter((f) => !f.startsWith('lib/offline/') && !f.startsWith('lib/camera-bridge/'))
    .sort();

  assert.deepEqual(
    found,
    known.slice().sort(),
    `the set of capture recorders changed:\n  expected ${known.join('\n           ')}\n  found    ${found.join('\n           ')}\n\n` +
      `If a NEW one adds photos BY HAND it must go through the SAME gate — ` +
      `papicManualUploadsClosed, keyed on the seat, called before the write and ` +
      `before the presign. Hiding a button is not closing a door. Until it does, ` +
      `the OFF copy ("Nothing can be added from a phone or laptop") is a promise ` +
      `the product does not keep.`,
  );
});
