/**
 * the-play-button-previews.test.ts — ▶ IN THE TOOLS ROW (owner 2026-10-09, verbatim: *"preview button allow preview the
 * animate on where they are"* · *"long press will preview that whole page (they can scroll, tap around, and an exit
 * preview button should show)"*).
 *
 *   (1) A TAP PLAYS WHERE THEY ARE — EXECUTED on the sequence the canvas builds: in Animate the phase on screen plays
 *       ALONE (Build in, the Action or Build out); a Build in that plays on arrival runs for the page's own seconds
 *       (the Movement picked); an end that follows the scroll is shown on a clock and SAYS so; a phase with nothing
 *       says so; under "reduce motion" nothing plays and that is said. Sabotage: `only` ignored → red.
 *   (2) THE TOOLBAR ASKS FOR THAT PHASE only while Animate's rows are on screen — any other tool plays the part's
 *       whole life, as before. Sabotage: the phase sent from every tool → red.
 *   (3) A HOLD IS THE WHOLE PAGE AS A GUEST — the press starts a timer, a release before it is a tap, the release
 *       after it is NOT a tap; entering lets go of nothing (the part and the tool are kept) and the toolbar, the
 *       frame and the work area's tool step aside; "Exit preview" is the one ActionButton, clear of the safe area
 *       and of the guests' bar; leaving gives the canvas its taps back and returns to the page and the part held.
 *       The hold has a twin: the first tap says it. Sabotage: the release of a hold also playing → red.
 *   (4) IN THE PREVIEW THE CANVAS TAKES NO TAP — the page's own buttons answer; a link that LEAVES the page and a
 *       form being sent are refused and said (EXECUTED for the link rule). Nothing of the editor is drawn.
 *       Sabotage: the canvas still taking the tap first → red; a link to another route followed → red.
 *   (5) NOTHING NEW LOADS FIRST — the preview's pieces are imported by the canvas bridge and the lazy toolbar alone.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from './strip-comments';
import { guestLinkLeaves } from '../app/[slug]/_components/guest-in-canvas';
import { SEQ_MS, SEQ_ON_A_CLOCK, SEQ_STILL, playSequence, sequenceOf } from '../app/[slug]/_components/play-sequence';

const WEB = join(__dirname, '..');
const L = 'app/dashboard/[eventId]/launch/_components';
const read = (f: string) => stripComments(readFileSync(join(WEB, f), 'utf8'));

/* ── a page small enough to execute the sequence on ──────────────────────── */
type Fake = { style: { setProperty(k: string, v: string): void; removeProperty(k: string): void }; set: string[]; offsetWidth: number; classList: { contains(c: string): boolean }; querySelector(): null; scrollIntoView(): void; cs: Record<string, string> };
function node(cs: Record<string, string>, classes: string[] = []): Fake {
  const set: string[] = [];
  return {
    set,
    cs,
    offsetWidth: 1,
    style: { setProperty: (_k, v) => void set.push(v), removeProperty: () => void set.push('(removed)') },
    classList: { contains: (c) => classes.includes(c) },
    querySelector: () => null,
    scrollIntoView: () => {},
  };
}
const g = globalThis as unknown as { getComputedStyle: unknown; window: unknown };
g.getComputedStyle = (n: Fake) => ({ ...n.cs, animationName: n.cs.animationName ?? 'none', getPropertyValue: (k: string) => n.cs[k] ?? '' });
const el = (n: Fake) => n as unknown as HTMLElement;
const scene = (over: Record<string, string> = {}, classes = ['hub-tl-time']) => node({ '--hub-in-kf': 'hub-in-movefade-left', '--hub-out-kf': 'hub-out-settle', '--hub-duration': '1.8s', ...over }, classes);
const part = (over: Record<string, string> = {}) => node({ animationName: 'el-in-mix, el-during-drift, el-out-fade', animationDuration: '0.6s, 7s, 1s', animationTimeline: 'auto, auto, view()', ...over });

test('(1) a tap plays where they are — one phase, at the page’s own tempo, and it says what it could not do', () => {
  /* The whole life, as before. */
  assert.deepEqual(sequenceOf(el(scene()), true).steps.map((s) => s.phase), ['in', 'out']);
  assert.deepEqual(sequenceOf(el(part()), false).steps.map((s) => s.phase), ['in', 'act', 'out']);
  /* ONE PHASE. */
  for (const only of ['in', 'act', 'out'] as const) {
    assert.deepEqual(sequenceOf(el(part()), false, only).steps.map((s) => s.phase), [only], `▶ on ${only} played more than ${only}`);
  }
  assert.deepEqual(sequenceOf(el(scene()), true, 'in').steps.map((s) => s.phase), ['in']);
  /* …and a phase with nothing says so — only its own line. */
  const none = sequenceOf(el(scene()), true, 'act');
  assert.deepEqual(none.steps, []);
  assert.deepEqual(none.skipped, ['Action: none']);
  assert.deepEqual(sequenceOf(el(scene({ '--hub-in-kf': 'none' })), true, 'in'), { steps: [], skipped: ['Build in: none'] });
  /* 🎚 ON ARRIVAL: the page's own seconds — the Movement picked. */
  for (const [dur, ms] of [['0.6s', 600], ['1.1s', 1100], ['1.8s', 1800]] as const) {
    const s = sequenceOf(el(scene({ '--hub-duration': dur })), true, 'in');
    assert.equal(s.steps[0]!.ms, ms);
    assert.match(s.steps[0]!.animation, new RegExp(`^hub-in-movefade-left ${ms}ms `));
    assert.deepEqual(s.skipped, [], 'a timed Build in is not a stand-in');
  }
  assert.equal(sequenceOf(el(part()), false, 'in').steps[0]!.ms, 600);
  assert.equal(sequenceOf(el(part({ animationDuration: '1.8s, 7s, 1s' })), false, 'in').steps[0]!.ms, 1800);
  /* WITH THE SCROLL: the same keyframes once on a clock — and it says so. */
  const scrub = sequenceOf(el(scene({}, ['hub-tl-scrub'])), true, 'in');
  assert.equal(scrub.steps[0]!.ms, SEQ_MS.in);
  assert.deepEqual(scrub.skipped, [SEQ_ON_A_CLOCK.in]);
  const partScroll = sequenceOf(el(part({ animationTimeline: 'view(), auto, view()' })), false, 'in');
  assert.equal(partScroll.steps[0]!.ms, SEQ_MS.in);
  assert.deepEqual(partScroll.skipped, [SEQ_ON_A_CLOCK.in]);
  /* A Build out only ever follows the scroll. */
  assert.deepEqual(sequenceOf(el(scene()), true, 'out').skipped, [SEQ_ON_A_CLOCK.out]);
  /* ♿ REDUCE MOTION: nothing is set on the page, and the Maker is told why. */
  const still = scene();
  const said: Array<{ phase: string; skipped: string[] }> = [];
  g.window = { matchMedia: (q: string) => ({ matches: /reduce/.test(q) }), setTimeout: () => 0, clearTimeout: () => {} };
  playSequence(el(still), true, (r) => said.push(r), 'in');
  assert.deepEqual(still.set, [], 'something played under reduce motion');
  assert.deepEqual(said, [{ phase: 'rest', skipped: [SEQ_STILL] }]);
  /* …and without it, the one phase IS set on the page. */
  const moving = scene();
  const told: string[] = [];
  g.window = { matchMedia: () => ({ matches: false }), setTimeout: () => 0, clearTimeout: () => {} };
  playSequence(el(moving), true, (r) => told.push(r.phase), 'in');
  assert.deepEqual(told, ['in']);
  assert.match(moving.set.at(-1) ?? '', /^hub-in-movefade-left 1800ms /);
});

const tools = read(`${L}/stage-tools.tsx`);

test('(2) the toolbar asks for the phase on screen only while Animate’s rows are on screen', () => {
  assert.match(tools, /const \[animatePhase\] = useAnimatePhase\(\);/, 'the toolbar does not read Animate’s phase');
  assert.match(tools, /const only = shownToolRef\.current === 'animate' \? \{ only: animatePhase \} : \{\};\s*postToCanvas\(\{ source: 'setnayan-editor', t: 'playSeq', key: def\.canvas, \.\.\.\(def\.el \? \{ el: def\.el \} : \{\}\), \.\.\.only \}\);/);
  assert.match(tools, /shownToolRef\.current = shownTool;/);
  /* The canvas plays what it is asked, and nothing it does not know. */
  const bridge = read('app/[slug]/_components/editor-bridge.tsx');
  assert.match(bridge, /only === 'in' \|\| only === 'act' \|\| only === 'out' \? only : undefined,/);
});

test('(3) 👁 is the whole page as a guest — it lets go of nothing, and Exit returns to the part and the page held', () => {
  /* 🔁 RE-AIMED 20 Nov 2026 (DECISION_LOG "EVENT HUB MAKER — ONE TOOLBAR" (5) and "What this removes" 9): holding ▶ is
     gone — the ONE preview is the top bar's 👁, on a phone too. ▶ is a plain tap that plays (Animate's tab). */
  const shell = read(`${L}/maker-shell.tsx`);
  /* 🔁 RE-AIMED 1 Dec 2026 (simpler event dashboard, drawing H4): on the Hub the phone's 👁 is View — "Preview as a guest"
     (this same event) or "Open the live page"; a shell with no Hub face keeps the bare eye. */
  assert.match(shell, /hubDoors \? \(\s*<span className="contents lg:hidden" data-maker-preview-phone="" data-hub-view-slot="">\s*<HubViewButton livePath=\{hubFace\.livePath\} storeShell=\{storeShell\} \/>/, 'the phone’s 👁 is not View');
  assert.match(shell, /aria-label="Preview as a guest"\s*data-maker-preview-phone=""\s*onClick=\{\(\) => window\.dispatchEvent\(new Event\(MAKER_PREVIEW_EVENT\)\)\}/, 'the bare 👁 does not ask for the preview');
  const view = read(`${L}/hub-face.tsx`);
  assert.match(view, /setOpen\(false\);\s*window\.dispatchEvent\(new Event\(MAKER_PREVIEW_EVENT\)\);/, 'View › Preview as a guest does not ask for the preview');
  assert.match(tools, /const on = \(\) => \{\s*if \(!previewingRef\.current\) enterPreview\(\);\s*\};\s*window\.addEventListener\(MAKER_PREVIEW_EVENT, on\);/, 'the toolbar does not answer the 👁');
  assert.match(tools, /const play = \(\) => \{\s*if \(playing\) return stopPlay\(\);/);
  const bAt = tools.indexOf("aria-label={playing ? 'Stop'");
  const button = tools.slice(bAt, tools.indexOf('className={STAGE_ICON_BUTTON}', bAt));
  assert.ok(bAt > 0 && button.includes('data-stage-play=""'), 'anti-vacuity: ▶ was found');
  assert.ok(button.includes('onClick={play}'));
  assert.doesNotMatch(button, /onPointerDown|holdStart|\sdisabled\b/, '▶ is held again — the preview is the 👁');
  assert.doesNotMatch(tools, /STAGE_HOLD_MS|STAGE_HOLD_HINT|holdHintSaid/, 'the hold is back');
  /* ENTERING lets go of nothing; the canvas is told. */
  const enter = /const enterPreview = useCallback\(\(\) => \{([\s\S]*?)\}, \[\]\);/.exec(tools)?.[1] ?? '';
  assert.match(enter, /before\.current = \{ picked: pickedRef\.current, page: where\.current\.shownPage \?\? null \};/);
  assert.match(enter, /postToCanvas\(\{ source: 'setnayan-editor', t: 'guest', on: true \}\);\s*setPreviewing\(true\);/);
  assert.doesNotMatch(enter, /setPicked|deselect|setTool/, 'the preview lets go of the part or the tool');
  /* The toolbar, the frame and the work area's tool step aside — and nothing picks or lets go while they walk. */
  assert.match(tools, /const away = typing \|\| playing \|\| previewing;/);
  /* (🔁 2026-10-11: a scene held on the page slides the toolbar away too — `held`, beside the three.) */
  assert.match(tools, /if \(playing \|\| typing \|\| previewing \|\| held\) \{\s*onPx\(0\);/);
  assert.match(tools, /const open = \(openTool !== null \|\| revealOpen \|\| cameraOpen\) && !typing && !playing && !previewing;/);
  assert.match(tools, /picked: open && !cameraOpen \? picked : null,/, 'anti-vacuity: the frame follows `open`');
  assert.match(tools, /parts\.length === 0 \|\| typing \|\| playing \|\| previewing\) return;/, 'arriving on a page lets a part go during the preview');
  assert.match(tools, /if \(tab && held && !previewingRef\.current && /, 'turning a page lets the held part go during the preview');
  /* (A tap on the ground puts the toolbar away since 2026-10-30 — the part stays picked; never in the preview.) */
  assert.match(tools, /d\.t === 'tapOutside' && !previewingRef\.current\) closeRef\.current\(\);/);
  assert.match(tools, /if \(!previewing\) askPage\(p\.key\);/);
  assert.match(tools, /\{guestBarHost && \(!away \|\| previewing\)/, 'the guests’ pages cannot be turned in the preview');
  /* EXIT PREVIEW — the ONE ActionButton, clear of the home bar and of the guests' bar. */
  const exitAt = tools.indexOf('data-stage-exit-preview=""');
  /* (✋ 1 Nov 2026: the same button is ▶ tap's held end too — `playRested`, `the-tap-preview-holds.test.ts`.) */
  const exit = tools.slice(tools.lastIndexOf('{(previewing || (playing && playRested)) && shellEl', exitAt), tools.indexOf('shellEl,', exitAt));
  assert.ok(exitAt > 0 && exit.length > 200, 'anti-vacuity: Exit preview was found');
  assert.equal((exit.match(/<ActionButton\b/g) ?? []).length, 1);
  assert.match(exit, /<ActionButton tone="brand" main icon=\{X\} label="Exit preview" onClick=\{previewing \? exitPreview : stopPlay\}/);
  assert.doesNotMatch(exit, /<button\b/);
  assert.match(exit, /rsvpOpen\s*\? \{[^}]*bottom: `calc\(env\(safe-area-inset-bottom\) \+ \$\{STAGE_EXIT_OVER_BAR_PX\}px\)` \}/, 'on the RSVP stage the button sits under the row of screens — a tap on it changes the screen and never leaves the preview');
  /* 🔘 …and on a stage's pages it parks at the right edge, off the cover's foot (the RSVP button and the hint, 2026-10-16). */
  assert.match(exit, /: \{ right: 12, top: STAGE_EXIT_EDGE_TOP, flexDirection: 'column', alignItems: 'flex-end' \}/, 'Exit preview sits on the cover’s foot, over the RSVP button');
  assert.match(tools, /export const STAGE_EXIT_OVER_BAR_PX = 44 \+ STAGE_EXIT_GAP_PX;/, 'the button is not clear of the guests’ 44-px bar');
  /* THE WORK AREA'S TOOL GOES WITH THE TOOLBAR (seen on the review copy: it stayed on the page and covered "Exit
     preview") — hidden whenever the toolbar's root is away, by the root's own `aria-hidden`. */
  assert.match(tools, /aria-hidden=\{away \|\| undefined\}/, 'anti-vacuity: the toolbar’s root says when it is away');
  assert.ok(tools.includes(`'[data-maker-shell]:has([data-stage-tools][aria-hidden="true"]) [data-phone-chrome="panel"]{visibility:hidden;pointer-events:none}'`), 'the work area’s tool stays on the page while the toolbar is away');
  /* ⌨ THE KEYBOARD: the 👁 is a button (Enter and Space press it); the one button takes the focus; Esc comes out. */
  assert.match(tools, /document\.querySelector<HTMLElement>\('\[data-stage-exit-preview\] button'\)\?\.focus\(\{ preventScroll: true \}\)/);
  assert.match(tools, /if \(e\.key === 'Escape'\) exitPreview\(\);/);
  /* 🧨 SEEN ON THE REVIEW COPY: every toast of the toolbar was in the page and INVISIBLE while the toolbar was away —
     it was drawn inside the toolbar, which slides off with a transform and takes a `fixed` child with it. The one
     toast is drawn on the page's body; and the Maker's top bar leaves for the preview as it does for ▶. */
  /* Re-aimed (9d): the property is "on the body", not the browser check 9c wrote before it — that check is a
     render-time branch `the-maker-first-render-is-the-servers.test.ts` forbids, and `why` (set only by a press) needs none. */
  /* (400: the toast may carry ONE action — a cover word's "Select the Cover Scene ›", 2026-10-15.) */
  assert.match(tools, /\{why\s*\? createPortal\(\s*<PeekToast key=\{why\.n\} tone="note" data="tool-why"[\s\S]{0,400}<\/PeekToast>,\s*document\.body,\s*\)/, 'the toolbar’s toast is drawn inside the toolbar');
  assert.equal((tools.match(/<PeekToast\b/g) ?? []).length, 1, 'a second toast of the toolbar’s, not on the body');
  assert.match(tools, /away \? 'pointer-events-none translate-y-\[110%\]' : ''/, 'anti-vacuity: the toolbar leaves by a transform');
  assert.match(tools, /shell\?\.setAttribute\('data-stage-previewing', ''\);[\s\S]{0,700}shell\?\.removeAttribute\('data-stage-previewing'\);/);
  assert.ok(tools.includes(`'[data-maker-shell]:is([data-stage-playing],[data-stage-previewing]) [data-phone-chrome="bar"]{transform:translateY(-110%);transition:transform 240ms ease-out}'`), 'the Maker’s top bar — Apply and all — stays on the guest’s page in the preview');
  /* LEAVING: the canvas gets its taps back, then the page and the part they held. */
  const leave = /const exitPreview = useCallback\(\(\) => \{([\s\S]*?)\}, \[\]\);/.exec(tools)?.[1] ?? '';
  assert.match(leave, /postToCanvas\(\{ source: 'setnayan-editor', t: 'guest', on: false \}\);\s*setPreviewing\(false\);/);
  assert.match(leave, /if \(page\) goToPageRef\.current\(page\.key, page\.option\);/);
  assert.match(leave, /if \(was\.picked\) window\.setTimeout\(\(\) => pickPartRef\.current\(was\.picked as MakerPartKey\)/);
  assert.match(tools, /useEffect\(\(\) => \(\) => postToCanvas\(\{ source: 'setnayan-editor', t: 'guest', on: false \}\), \[\]\);/, 'leaving the toolbar mid-preview leaves the canvas deaf');
});

test('(4) in the preview the canvas takes no tap — and a link that leaves, or a form being sent, is refused and said', () => {
  const bridge = read('app/[slug]/_components/editor-bridge.tsx');
  /* The canvas's own tap handler stands down BEFORE it would stop the page's. */
  const send = bridge.slice(bridge.indexOf('const send = (e: Event) => {'), bridge.indexOf("el.addEventListener('click', send);"));
  assert.ok(send.length > 400, 'anti-vacuity: the canvas’s tap handler was found');
  assert.ok(send.indexOf('if (guest.on) return;') > 0 && send.indexOf('if (guest.on) return;') < send.indexOf('e.preventDefault()'), 'the canvas still takes the tap first');
  assert.match(bridge, /const onStray = \(e: MouseEvent\) => \{\s*if \(guest\.on\) return;/);
  assert.match(bridge, /const onSelection = \(\) => \{\s*if \(guest\.on\) return;/);
  /* 🧨 SEEN ON THE REVIEW COPY (2026-10-09): the Maker's message names no section (`key`), and the canvas only read
     it AFTER the line that drops every keyless message — it never went into its preview and kept taking every tap.
     So: the message has no key, and the canvas answers it BEFORE that line. */
  assert.match(tools, /postToCanvas\(\{ source: 'setnayan-editor', t: 'guest', on: true \}\);/);
  const hears = bridge.indexOf("data.t === 'guest') {");
  const keyless = bridge.indexOf("typeof data.key !== 'string') return;");
  assert.ok(hears > 0 && keyless > 0 && hears < keyless, 'the canvas reads the preview’s message after it has dropped every message without a key');
  assert.match(bridge, /if \(data && data\.source === 'setnayan-editor' && data\.t === 'guest'\) \{\s*guest\.set\(\(data as \{ on\?: unknown \}\)\.on === true\);\s*return;/);
  assert.equal((bridge.match(/data\.t === 'guest'/g) ?? []).length, 1);
  /* Refused, in the capture phase, and SAID. */
  assert.match(bridge, /if \(a && guestLinkLeaves\(a\.href, a\.target, window\.location\.href\)\) refuse\(e, 'link'\);/);
  assert.match(bridge, /const onSubmit = \(e: Event\) => refuse\(e, 'send'\);/);
  assert.match(bridge, /document\.addEventListener\('click', onClick, true\);\s*document\.addEventListener\('submit', onSubmit, true\);/);
  assert.match(bridge, /e\.preventDefault\(\);\s*e\.stopPropagation\(\);\s*window\.parent\?\.postMessage\(\{ source: 'setnayan-site', t: 'guestRefused', what \}, origin\);/);
  assert.match(bridge, /cleanups\.push\(\(\) => set\(false\)\);/, 'a canvas torn down mid-preview keeps its listeners');
  assert.match(tools, /d\.t === 'guestRefused'/);
  assert.match(tools, /STAGE_PREVIEW_REFUSED = \{ link: 'Links are switched off in preview\.', send: 'Nothing is sent from a preview\.' \}/);
  /* EXECUTED — which links leave. The canvas lives at /cale-ice?editor=1&stage=invitation. */
  const here = 'https://setnayan.com/cale-ice?editor=1&stage=invitation';
  const stays = ['#rsvp', 'https://setnayan.com/cale-ice?editor=1&stage=invitation#schedule', '?editor=1&stage=invitation#top'];
  const leaves = ['/cale-ice/everyone', '/dashboard/1/launch', 'https://maps.google.com/?q=x', '/cale-ice', '?editor=1&stage=the-day', 'mailto:a@b.c', 'tel:+639', '//evil.example/cale-ice?editor=1&stage=invitation'];
  for (const h of stays) assert.equal(guestLinkLeaves(h, '', here), false, `${h} is on this page and was refused`);
  for (const h of leaves) assert.equal(guestLinkLeaves(h, '', here), true, `${h} leaves the page and was followed`);
  assert.equal(guestLinkLeaves('#rsvp', '_blank', here), true, 'a new tab is followed');
  assert.equal(guestLinkLeaves('#rsvp', '_top', here), true, 'the top window — the Maker — is navigated');
  assert.equal(guestLinkLeaves('#rsvp', '_self', here), false);
  assert.equal(guestLinkLeaves('http://[', '', here), true, 'an address that cannot be read is followed');
  /* Nothing of the editor is drawn in the preview. */
  const css = read('app/globals.css');
  assert.match(css, /html\[data-maker-guest\] \[data-maker-empty\] \{ display: none !important; \}/);
  assert.match(bridge, /document\.documentElement\.setAttribute\('data-maker-guest', ''\);/);
  assert.match(bridge, /document\.documentElement\.removeAttribute\('data-maker-guest'\);/);
});

test('(5) nothing new loads first — the preview’s pieces are the canvas bridge’s and the lazy toolbar’s', () => {
  const users = (needle: RegExp) => {
    const out: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(join(WEB, dir), { withFileTypes: true })) {
        if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
        const f = `${dir}/${e.name}`;
        if (e.isDirectory()) walk(f);
        else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) && needle.test(readFileSync(join(WEB, f), 'utf8'))) out.push(f);
      }
    };
    for (const d of ['app', 'lib', 'components']) if (existsSync(join(WEB, d))) walk(d);
    return out.sort();
  };
  assert.deepEqual(users(/from '\.\/guest-in-canvas'|guest-in-canvas'/), ['app/[slug]/_components/editor-bridge.tsx']);
  assert.deepEqual(users(/from '\.\/play-sequence'|\/play-sequence'/), ['app/[slug]/_components/editor-bridge.tsx']);
  /* The toolbar itself is mounted lazily (`details-lazy.tsx`), never imported by a first-load file. */
  for (const f of [`${L}/maker-shell.tsx`, `${L}/details-workspace.tsx`, 'lib/hub-draft.ts', 'lib/hub-canvas.ts']) {
    assert.doesNotMatch(readFileSync(join(WEB, f), 'utf8'), /from '[^']*(?:stage-tools|play-sequence|guest-in-canvas)'/, `${f} imports the preview`);
  }
});

test('(6) Exit preview is on top of every layer that covers the work area — on the RSVP stage too', () => {
  /* 🧨 SEEN ON THE REVIEW COPY (owner 2026-10-10: "long press to preview whole page has not return button?"): the RSVP
     stage is a LAYER over the work area (`data-maker-rsvp-layer`, z-30) in the same shell the button is drawn into; the
     button stood at 26 — one above the guests' bar — so at its own centre the topmost thing was the RSVP stage's frame,
     and a tap went to the guest's page. The property: the button's layer is above EVERY layer the shell lays over its
     work area, whatever their numbers become. (Measured in the browser too — `elementFromPoint` at the button's centre
     on all five stages; this guard holds the cause.) Sabotage: the button back at 26 → red. */
  const z = (cls: string) => Number(/(?:^|\s)z-(?:\[(\d+)\]|(\d+))(?:\s|$)/.exec(cls)?.slice(1).find(Boolean) ?? Number.NaN);
  const exitAt = tools.indexOf('data-stage-exit-preview=""');
  const exitCls = /className="([^"]*)"/.exec(tools.slice(exitAt, tools.indexOf('shellEl,', exitAt)))?.[1] ?? '';
  const exitZ = z(exitCls);
  assert.ok(Number.isFinite(exitZ), `anti-vacuity: Exit preview's layer was read (${exitCls})`);
  assert.match(exitCls, /(?:^|\s)absolute(?:\s|$)/, 'the button is no longer laid over the shell');
  assert.match(tools, /\{\(previewing \|\| \(playing && playRested\)\) && shellEl\s*\? createPortal\(/, 'the button is no longer drawn into the shell');
  const shell = read(`${L}/maker-shell.tsx`);
  const layers = [...shell.matchAll(/className="([^"]*)" data-maker-([a-z-]+)-layer=""/g)].map((m) => ({ name: m[2]!, z: z(m[1]!), cls: m[1]! }));
  assert.ok(layers.length >= 2 && layers.some((l) => l.name === 'rsvp'), `anti-vacuity: the shell's layers were found (${layers.map((l) => l.name).join(', ')})`);
  for (const l of layers) {
    assert.match(l.cls, /(?:^|\s)absolute inset-0(?:\s|$)/, `the ${l.name} layer no longer covers the work area — re-read this guard`);
    assert.ok(Number.isFinite(l.z), `the ${l.name} layer's own layer was not read`);
    assert.ok(exitZ > l.z, `Exit preview (z ${exitZ}) is under the ${l.name} layer (z ${l.z}) — a tap on it reaches the page beneath`);
  }
  /* …and the work area the layers sit in makes no stacking context of its own: their numbers are compared with the
     button's in the shell's. */
  assert.match(shell, /<div className="relative min-h-0 flex-1">\s*\{children\}/, 'the work area changed — check the layers still stack in the shell');
  /* The guests' own bar stays under the button. */
  const barZ = z(/'absolute inset-x-0 (z-\[\d+\]) border-t/.exec(tools)?.[1] ?? '');
  assert.ok(Number.isFinite(barZ) && exitZ > barZ, 'Exit preview is under the guests’ bar');
});
