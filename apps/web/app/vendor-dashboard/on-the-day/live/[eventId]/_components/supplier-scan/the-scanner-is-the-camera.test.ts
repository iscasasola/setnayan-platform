/**
 * 📷 GUARD — THE SUPPLIER'S CLAIM SCANNER OPENS AS THE CAMERA, AND KEEPS EVERY FUNCTION IT HAD.
 *
 * Owner 7 Dec 2026: "you have our camera page. we want the scanner to perform and show its controls and make it similar
 * to the camera page." Drawing `supplier_scan_camera_2026-12-07_fable.html` (specs PR #79), approved 8 Dec "Approve, no
 * extras" (DECISION_LOG 622e1aae). Its table "Where each shipped function lives now" is held row by row below, on the
 * camera as it renders, so a later change cannot quietly drop one:
 *
 *   1  the look: a fixed full-screen stage with the page held still, in the Papic camera's own pieces (one scan window,
 *      `ScanWindow`, shared with the guest camera — never a second copy), Done the one way out (and Back)
 *   2  service pill → the shipped service list · the ⓘ → one sheet with both of today's notes, word for word
 *   3  the answer chip in three tones (the ✓ is its icon) · the caption's line · the grey chip while checking ·
 *      the count bottom right · the tag reader's failure line
 *   4  no signal: the queue line above Done · Needs a look in Your numbers with a count on its button
 *   5  no camera: the shipped line in the viewfinder with Try again · Read a tag still there
 *   6  Read a tag · Stop tags · "NFC on" · a phone that can't read tags · the NFC line
 *   7  Group session (✕, the shot under the picture) and Roaming (Finish, the number over it, no Prints)
 *   8  a short phone (320 × 568): the window shrinks with the viewfinder, the caption follows it
 *   9  no extras: no typed code, no buzz, no beep
 *
 * SABOTAGE, each seen red before this shipped (PR body):
 *   a  the camera root without `fixed inset-0`                    → "the scanner is not a full-screen stage"
 *   b  the no-camera block without Try again                       → "no Try again with no camera"
 *
 * SECOND REVIEW OF PR #8869 (8 Dec), each seen red once and then restored:
 *   c  the camera's count-failed block removed (`readFailedNote` null)  → test 12 "a failed count read looks like an empty camera"
 *   d  the scanner's `forget()` effect removed                        → test 13 "switching service with the camera open is silent"
 *   e  NumbersList back on rows of its own (`useState(...'loading')`) → test 14 "the page’s list keeps its own rows"
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { NFC_DEVICE_TABLE, nfcLine, scanAnswerWords, type ScanWords } from '@/lib/supplier-scan';
import { NO_CAMERA_ACCESS } from '@/lib/use-live-qr-scan';
import type { SupplierScanNote } from '@/lib/offline/supplier-scan-queue';

(globalThis as unknown as { React: unknown }).React = React;
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only' || request.endsWith('.css')) return {};
    return load.call(this, request, ...rest);
  };
}

const WEB = join(__dirname, '..', '..', '..', '..', '..', '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const DIR = 'app/vendor-dashboard/on-the-day/live/[eventId]/_components/supplier-scan';
const CAMERA = read(`${DIR}/supplier-scan-camera.tsx`);
const SCANNER = read(`${DIR}/supplier-scanner.tsx`);
const CSS = readFileSync(join(WEB, 'app/papic/guest/_components/papic-challenges.css'), 'utf8');

const NOTES: SupplierScanNote[] = [
  { itemId: 'n1', viewer: 'v', eventId: 'e', coverageId: 2, service: 'Souvenir / Giveaways', scannedAt: '2026-12-18T19:42:00+08:00', kind: 'already', detail: 'already claimed · #0017' },
  { itemId: 'n2', viewer: 'v', eventId: 'e', coverageId: 2, service: 'Souvenir / Giveaways', scannedAt: '2026-12-18T19:44:00+08:00', kind: 'refused', detail: 'not a guest of this event' },
];
const ONE = [{ coverageId: 2, label: 'Souvenir / Giveaways' }];
const TWO = [{ coverageId: 1, label: 'Photo booth' }, ...ONE];

async function camera(over: Record<string, unknown> = {}) {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { SupplierScanCamera } = await import('./supplier-scan-camera');
  return renderToStaticMarkup(
    React.createElement(SupplierScanCamera, {
      look: 'one',
      label: 'Souvenir / Giveaways',
      mode: 'once',
      services: ONE,
      coverageId: 2,
      onPick: () => undefined,
      videoRef: { current: null },
      cameraError: null,
      onRetry: () => undefined,
      words: null,
      checking: false,
      tally: 'Claimed 96 of 118',
      onCountRetry: () => undefined,
      countRetrying: false,
      place: 'reads',
      listening: false,
      onTag: () => undefined,
      nfcFailure: null,
      queue: null,
      notes: [],
      onNoteOk: () => undefined,
      numbers: () => null,
      session: null,
      onDone: () => undefined,
      ...over,
    } as never),
  );
}
const words = (a: Parameters<typeof scanAnswerWords>[0]): ScanWords => scanAnswerWords(a);

test('1 · Start scanning opens the camera full screen, in the Papic camera’s own pieces; Done (or Back) is the way out', async () => {
  const html = await camera();
  // The full screen is the ONE full screen (`RiseScreen`, head-less: the camera draws its own top) — never a pop-up of
  // the camera's own (`lint:one-pop-up`); the stage inside it fills it.
  const screen = /<div\b[^>]*data-rise-screen="supplier-scan"[^>]*>/.exec(html)?.[0] ?? '';
  for (const cls of ['fixed', 'inset-0', 'z-sn-pop', 'h-[100dvh]']) assert.ok(screen.includes(cls), `the scanner is not a full screen (no ${cls})`);
  assert.doesNotMatch(html, /data-rise-head=""/, 'a ✕ bar is drawn over the camera’s own top');
  const root = /<section\b[^>]*data-supplier-scan-camera="one"[^>]*>/.exec(html)?.[0] ?? '';
  for (const cls of ['pc-cam', 'pc-sup', 'flex-1', 'overflow-hidden', 'overscroll-none']) {
    assert.ok(root.includes(cls), `the scanner is not a full-screen stage (no ${cls})`);
  }
  assert.ok(html.indexOf(screen) < html.indexOf(root), 'the camera stage is not inside the full screen');
  assert.match(CAMERA, /<CameraPageLock \/>/, 'the page behind the scanner can scroll');
  assert.match(CAMERA, /<RiseScreen bare=\{`Scanner · \$\{props\.label\}`\} kind="zoom" data="supplier-scan" onClose=\{props\.onDone\}>/, 'the camera does not float as the one full screen');
  assert.match(CAMERA, /const close = useRiseClose\(\) \?\? onDone;/, 'Done, ✕ and Finish skip the screen’s close (and the phone’s Back entry)');
  // The camera's pieces, as they are: top bar · picture with the scan window · the rows under it.
  for (const piece of ['pc-hdr', 'pc-vf', 'pc-scan', 'pc-swin', 'pc-scap', 'pc-scnt', 'pc-low', 'pc-shrow', 'pc-thumb', 'pc-shutter', 'pc-donemark', 'pc-flipcam', 'pc-hint']) {
    assert.match(html, new RegExp(`class="${piece}[" ]`), `the scanner lost the camera’s ${piece}`);
  }
  assert.match(html, /<video\b[^>]*playsInline=""|<video\b[^>]*playsinline=""/i, 'no live video in the viewfinder');
  // ONE scan window for both cameras.
  assert.match(CAMERA, /import \{ ScanWindow \} from '@\/app\/papic\/guest\/_components\/tag-scanner-overlay'/);
  assert.doesNotMatch(CAMERA, /className="pc-swin"/, 'the scanner draws a second scan window');
  assert.match(read('app/papic/guest/_components/tag-scanner-overlay.tsx'), /<ScanWindow data-tag-scanner=""/, 'the guest camera no longer uses the one scan window');
  // Done: the round shutter at the thumb, and no ✕ on the one-guest camera.
  assert.match(html, /<button type="button" class="pc-shutter" data-supplier-scan-done="">[\s\S]*?Done<\/span><\/button>/, 'no round Done at the thumb');
  assert.match(CAMERA, /className="pc-shutter" onClick=\{close\}/, 'Done does not close the camera');
  assert.doesNotMatch(html, /Close the camera/, 'the one-guest camera grew a ✕ (Done is the one way out)');
  // The page opens it, and Done closes the camera AND the reader.
  assert.match(SCANNER, /label="Start scanning"[\s\S]{0,200}setCamOpen\(true\);\s*void start\(\);/, 'Start scanning does not open the camera');
  assert.match(SCANNER, /const done = \(\) => \{\s*stop\(\);\s*nfc\.stop\(\);\s*setCamOpen\(false\);/, 'Done no longer closes the camera and the reader');
  assert.match(SCANNER, /\{camOpen \? \(\s*<SupplierScanCamera/, 'the scanner no longer mounts the camera');
  assert.doesNotMatch(SCANNER, /aspect-\[3\/4\]/, 'the 3:4 video box inside the page is back');
});

test('2 · the service pill opens the shipped service list; one service is not a button; the ⓘ is one sheet with both notes', async () => {
  const one = await camera();
  assert.match(one, /<span class="pc-chal" data-one="" data-supplier-scan-service="">[\s\S]*?<b>Souvenir \/ Giveaways<\/b> · Once/, 'the pill does not name the service and its mode');
  assert.doesNotMatch(one, /aria-haspopup="listbox"/, 'one service is drawn as a button');
  const two = await camera({ services: TWO });
  assert.match(two, /<button[^>]*aria-label="Which service you are scanning for: Souvenir \/ Giveaways"[^>]*aria-haspopup="listbox"[^>]*data-supplier-scan-service=""[^>]*class="pc-chal"/, 'two services: the pill does not open the service list');
  assert.match(CAMERA, /<PickSheetContext\.Provider value=\{serviceSheet\}>/, 'the service list no longer opens as the house sheet');
  assert.match(one, /aria-label="About the scanner"[^>]*aria-haspopup="dialog"/, 'no ⓘ at the top right');
  // Today's two ⓘ notes, word for word, from the one source each.
  assert.match(CAMERA, /<ScannerAboutWords \/>[\s\S]*QR and NFC[\s\S]*\{nfcLine\(place\)\}[\s\S]*\{NFC_DEVICE_TABLE\}/, 'the About sheet lost a note');
  assert.match(SCANNER, /<Explain title="Scanner" label="About the scanner">\s*<ScannerAboutWords \/>/, 'the page’s ⓘ no longer says the same words');
  assert.ok(NFC_DEVICE_TABLE.length > 40);
});

test('3 · every answer is the chip (three tones, the ✓ as its icon) and its second line the caption; checking is the grey chip', async () => {
  const claimed = await camera({ words: words({ outcome: 'claimed', number: 89, claimed: 97, total: 118 }) });
  assert.match(claimed, /<p role="status" class="pc-sconf" data-tone="ok" data-supplier-scan-answer="ok"><svg[^>]*>[\s\S]*?<\/svg><span>#0089 · Claimed 97 of 118<\/span><\/p>/, 'a good scan is not the ok chip (or it still says “✓ ” in words)');
  assert.match(claimed, /data-hit=""/, 'a good scan does not pulse the window');
  assert.match(claimed, /<p class="pc-scap">Point at the QR on a guest’s invitation or pass<\/p>/, 'no caption under the window');
  const already = await camera({ words: words({ outcome: 'already', number: 17 }) });
  assert.match(already, /data-tone="warn"[^>]*>[\s\S]*?Already claimed · #0017/, 'a refused scan is not the warn chip');
  assert.match(already, /class="pc-swin"[^>]*data-tone="warn"/, 'a refused scan does not turn the corners');
  assert.doesNotMatch(already, /data-hit=""/, 'a refused scan pulses the window');
  const notGuest = await camera({ words: words({ outcome: 'not_guest' }) });
  assert.match(notGuest, /<p class="pc-scap">Nothing was recorded\.<\/p>/, 'the second line does not take the caption’s place');
  const unreadable = await camera({ words: words({ outcome: 'unreadable' }) });
  assert.match(unreadable, /data-tone="quiet"[\s\S]*?That code isn’t a guest’s invitation/, 'no quiet tone');
  const checking = await camera({ checking: true });
  assert.match(checking, /<p class="pc-sconf" data-ghost="" aria-busy="true"[^>]*><span class="sr-only">Checking…<\/span><i><\/i><\/p>/, 'checking is not the chip’s own grey shape');
  assert.match(CAMERA, /createLoadGate\(/, 'the grey chip skips the load rules (wait 150 · stay 400)');
  // The count bottom right, and the tag reader's failure in the caption.
  assert.match(claimed, /<span class="pc-scnt" data-supplier-scan-count="">Claimed 96 of 118<\/span>/, 'no count bottom right');
  const failed = await camera({ nfcFailure: 'This phone did not allow the site to use NFC.' });
  assert.match(failed, /<p class="pc-scap" role="alert">This phone did not allow the site to use NFC\.<\/p>/, 'the tag reader’s failure is not said');
  assert.match(SCANNER, /nfcFailure=\{nfc\.failure \? nfcReadFailureCopy\(nfc\.failure\) : null\}/);
});

test('4 · no signal: the queue line sits above Done; what came back sits on top of Your numbers, with a count on its button', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { QueueLine, NeedsALook } = await import('./scan-lines');
  const q = renderToStaticMarkup(React.createElement(QueueLine, { state: { kind: 'offline', waiting: 3 }, cam: true }));
  assert.match(q, /<p role="status" data-supplier-scan-queue="offline" data-tone="warn" class="pc-qline">[\s\S]*No signal · 3 scans saved on this phone/);
  const sent = renderToStaticMarkup(React.createElement(QueueLine, { state: { kind: 'sent', sent: 3 }, cam: true }));
  assert.match(sent, /data-tone="ok"[\s\S]*Back online · 3 sent/);
  const html = await camera({ queue: React.createElement('i', { 'data-q': '' }), notes: NOTES });
  assert.match(html, /<div class="pc-qrow"><i data-q=""><\/i><\/div>/, 'the queue line is not the row above Done');
  assert.match(html, /aria-label="Your numbers · 2 need a look"[\s\S]*?<em class="pc-badge">2<\/em>/, 'Your numbers has no count of what needs a look');
  const look = renderToStaticMarkup(React.createElement(NeedsALook, { notes: NOTES, onOk: () => undefined, sheet: true }));
  assert.match(look, /data-supplier-scan-notes=""/);
  assert.equal((look.match(/>OK</g) ?? []).length, 2, 'each row lost its OK');
  assert.match(CAMERA, /<NeedsALook sheet notes=\{notes\} onOk=\{onNoteOk\} \/>\s*\{sheet === 'numbers' \? numbers\(\) : null\}/, 'Needs a look is not on top of Your numbers');
  // Your numbers is the ONE list (Ready on a number included), on the page and in the camera.
  assert.match(SCANNER, /numbers=\{\(\) => <NumbersList /);
  assert.match(read(`${DIR}/your-numbers.tsx`), /\{shown \? <NumbersList /);
  // The offline queue path is untouched (the-supplier-scanner-keeps-scans-offline.test.ts holds the rest).
  assert.match(SCANNER, /queueSupplierScan\(/);
  assert.match(SCANNER, /<QueueLine state=\{queue\} cam \/>/);
});

test('5 · no camera: the shipped line in the viewfinder, Try again asks again, Read a tag stays', async () => {
  const html = await camera({ cameraError: NO_CAMERA_ACCESS });
  assert.match(html, new RegExp(`<p role="alert">${NO_CAMERA_ACCESS}</p>`), 'the no-camera line is not said in the viewfinder');
  assert.match(html, /data-supplier-scan-retry="">[\s\S]*?Try again<\/button>/, 'no Try again with no camera');
  assert.match(SCANNER, /onRetry=\{\(\) => void start\(\)\}/, 'Try again does not ask for the camera again');
  assert.match(html, /aria-label="Read a tag"/, 'Read a tag went with the camera');
  assert.doesNotMatch(html, /<video/, 'a dead video sits behind the no-camera line');
});

test('6 · Read a tag fills while it listens, “NFC on” shows bottom left; a phone that cannot read tags is told why', async () => {
  const on = await camera({ listening: true });
  assert.match(on, /class="pc-flipcam" aria-pressed="true" aria-label="Stop tags"/, 'Read a tag does not show it is listening');
  assert.match(on, /<span class="pc-scnt" data-left="">NFC on<\/span>/, 'no “NFC on”');
  assert.match(on, new RegExp(`data-supplier-scan-nfc-line="reads">${nfcLine('reads')}<`));
  const iphone = await camera({ place: 'iphone-browser' });
  assert.doesNotMatch(iphone, /Read a tag|Stop tags/, 'a phone that cannot read tags shows Read a tag');
  assert.match(iphone, /data-supplier-scan-nfc-line="iphone-browser">iPhone browsers can’t read NFC tags/);
});

test('7 · Group session keeps its ✕ and the shot under the picture; Roaming its Finish and the number over it', async () => {
  const group = await camera({ look: 'group', label: 'Photo booth', mode: 'group_session', session: React.createElement('div', { 'data-shot': '' }) });
  assert.match(group, /aria-label="Close the camera"/, 'Group session lost its ✕');
  assert.match(group, /<\/div><\/div><div data-shot=""><\/div>/, 'the shot is not under the picture');
  assert.doesNotMatch(group, /data-supplier-scan-done/, 'Group session grew a second Done');
  const roam = await camera({ look: 'roaming', label: 'Photo & video', mode: 'roaming', session: React.createElement('div', { 'data-shot': '' }) });
  assert.match(roam, /class="pc-tx" data-supplier-scan-close="">Finish<\/button>/, 'Roaming lost its Finish');
  assert.doesNotMatch(roam, /data-supplier-scan-count/, 'Roaming draws the count twice');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { ShotPanel } = await import('./shot-panel');
  const panel = (look: string) =>
    renderToStaticMarkup(React.createElement(ShotPanel, { look, roaming: look === 'roaming', tally: 'Shots 64 · Ready 8 · Claimed 57', eventId: 'e', coverageId: 1, open: { number: 231, guests: 2 }, onOpened: () => undefined, onClosed: () => undefined } as never));
  assert.match(panel('group'), /data-shot-look="group"[\s\S]*#0231[\s\S]*Prints[\s\S]*Done/, 'the Group station lost its shot, Prints or Done');
  const r = panel('roaming');
  assert.match(r, /class="pc-over"[^>]*data-shot-look="roaming"[\s\S]*#0231[\s\S]*Shots 64 · Ready 8 · Claimed 57[\s\S]*Next group/, 'the Roaming camera lost its number, count or button');
  assert.doesNotMatch(r, /Prints/, 'Roaming shows Prints (the 7 Dec camera has none)');
  assert.match(SCANNER, /session=\{look === 'one' \|\| \(look === 'group' && shots\.ready && shots\.stage === 'pose'\) \? null : shot\(look\)\}/);
});

test('8 · a short phone: the window shrinks with the viewfinder and the caption follows it', () => {
  assert.match(CSS, /\.pc-sup \.pc-vf \{ container-type: size; \}/, 'the viewfinder is not measured');
  assert.match(CSS, /\.pc-sup \.pc-scan \{ --sw: clamp\(72px, 100cqh - 190px, 220px\); --lift: 0px; \}/, 'the window no longer shrinks on a short phone');
  assert.match(CSS, /\.pc-sup \.pc-swin \{ top: calc\(50% - 20px - var\(--lift\)\); width: var\(--sw\); height: var\(--sw\);/);
  assert.match(CSS, /\.pc-sup \.pc-scap \{[^}]*top: calc\(50% - 20px - var\(--lift\) \+ var\(--sw\) \/ 2 \+ 12px\)/, 'the caption does not follow the window');
  // Roaming's number and Done lie over the bottom of the picture (320 × 568: they covered the caption) — the window lifts.
  assert.match(CSS, /\.pc-sup\[data-supplier-scan-camera='roaming'\] \.pc-scan \{ --sw: clamp\(72px, 100cqh - 350px, 220px\); --lift: 80px; \}/, 'Roaming’s overlay covers the caption on a short phone');
  assert.match(CSS, /\.pc-sup \.pc-sconf \{[^}]*font-size: 15px; font-weight: 700;/, 'the chip is no longer one step larger than the camera’s');
});

test('9 · no extras: no typed code, no buzz, no beep', () => {
  for (const src of [CAMERA, SCANNER]) {
    assert.doesNotMatch(src, /<input\b|type="text"|inputMode/, 'a typed-code box crept in (not approved)');
    assert.doesNotMatch(src, /navigator\.vibrate|haptic\(|AudioContext|new Audio\(/, 'a buzz or a beep crept in (not approved)');
  }
});

test('10 · a re-render with the same answer is not a second claim: one words object per answer, so the ✓ pulses once', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { useScanWords } = await import('./scan-lines');
  const claimed: Parameters<typeof scanAnswerWords>[0] = { outcome: 'claimed', number: 89, claimed: 97, total: 118 };
  // A real React re-render of the same component (a render-phase update re-runs it with its hooks kept) — what the queue
  // sending, going online or a refresh does to the scanner while a ✓ chip is showing.
  const rendered = (answers: Array<typeof claimed | null>) => {
    const seen: Array<ScanWords | null> = [];
    function Scanner() {
      const [pass, setPass] = React.useState(0);
      seen.push(useScanWords(answers[pass] ?? null));
      if (pass < answers.length - 1) setPass(pass + 1);
      return null;
    }
    renderToStaticMarkup(React.createElement(Scanner));
    return seen;
  };
  const same = rendered([claimed, claimed]);
  assert.equal(same.length, 2, 'the harness did not re-render');
  assert.ok(same[0], 'no words for a claim');
  assert.equal(same[1], same[0], 'the same answer gave a NEW words object — the camera replays its ✓ pulse: a phantom second claim');
  // A new scan IS a new answer: it must still pulse.
  const next = rendered([claimed, { ...claimed, number: 90, claimed: 98 }]);
  assert.notEqual(next[1], next[0], 'a new scan did not give new words');
  // The camera pulses on a new words object; the scanner hands it the one per answer.
  assert.match(CAMERA, /if \(words && words !== seen\.current && words\.tone === 'ok'\) pulses\.current \+= 1;/);
  assert.match(SCANNER, /const words = useScanWords\(answer\);/, 'the scanner builds its words afresh each render again');
  assert.doesNotMatch(SCANNER, /scanAnswerWords\(/, 'the scanner builds its words afresh each render again');
});

test('11 · the full-screen camera is a modal dialog: focus moves onto it, Tab stays in it, Escape closes it as Done does', async () => {
  const html = await camera();
  // The ONE full screen is the dialog — named for a screen reader — and the camera's stage is inside it.
  assert.match(html, /<div\b[^>]*role="dialog"[^>]*aria-modal="true"[^>]*aria-label="Scanner · Souvenir \/ Giveaways"[^>]*data-rise-screen="supplier-scan"[\s\S]*<section\b[^>]*data-supplier-scan-camera="one"/, 'the full-screen camera is not announced as a modal dialog');
  // Focus in, Tab trap, Escape, focus back and Back are the screen's own (`useModalA11y`, `useBackCloses` in RiseScreen) —
  // never a hand-built copy in the camera.
  assert.doesNotMatch(CAMERA, /role="dialog"|aria-modal|useModalA11y|useBackCloses|createPortal/, 'the camera hand-builds its own pop-up again');
  assert.doesNotMatch(CAMERA, /addEventListener\('keydown'/, 'a hand-rolled key handler crept in');
});

test('12 · a failed count read is said in the camera, with Try again — never an empty camera; a shot says why New shot is not there', async () => {
  const { TALLY_UNREAD_ONE, TALLY_UNREAD_SESSION } = await import('./supplier-scan-camera');
  // One guest: the warn line and Try again, in the row above Done — and no count drawn as if it were one.
  const one = await camera({ tally: null });
  assert.match(one, /<div class="pc-qrow"><div role="alert" class="pc-cfail" data-supplier-scan-count-failed="one">/, 'a failed count read looks like an empty camera (one guest)');
  assert.ok(one.includes(TALLY_UNREAD_ONE), 'the camera does not say the count couldn’t load');
  assert.match(one, /data-supplier-scan-count-retry="">[\s\S]*?Try again<\/button>/, 'no Try again for the count in the camera');
  assert.doesNotMatch(one, /data-supplier-scan-count=""/, 'a failed count is drawn as a count');
  const fine = await camera();
  assert.doesNotMatch(fine, /data-supplier-scan-count-failed/, 'a count that loaded is said to have failed');
  // Group session and Roaming: no count → no shot (`shot()` is null) → the camera says why, where New shot would be.
  for (const look of ['group', 'roaming'] as const) {
    const html = await camera({ look, mode: look === 'group' ? 'group_session' : 'roaming', tally: null, session: null });
    assert.match(html, new RegExp(`role="alert" class="${look === 'roaming' ? 'pc-over' : 'pc-panel bg-page text-ink'}" data-supplier-scan-count-failed="${look}"`), `${look}: only ✕/Finish with no word on why there is no New shot`);
    assert.ok(html.includes(TALLY_UNREAD_SESSION), `${look}: the camera does not say why New shot is missing`);
    assert.match(html, /data-supplier-scan-count-retry=""/, `${look}: no Try again`);
    const ok = await camera({ look, mode: look === 'group' ? 'group_session' : 'roaming', session: React.createElement('div', { 'data-shot': '' }) });
    assert.doesNotMatch(ok, /data-supplier-scan-count-failed/, `${look}: the shot is replaced while the count loaded`);
  }
  // Try again is the page's own read once more (a kept, marked refresh) — the same button on the page and in the camera.
  assert.match(SCANNER, /onCountRetry=\{retryCount\}/, 'the camera’s Try again does nothing');
  assert.match(SCANNER, /startCountRetry\(\(\) => \{\s*router\.refresh\(\);/, 'Try again does not read the count again');
  assert.match(SCANNER, /data-supplier-scan-count-failed="page"[\s\S]{0,400}onClick=\{retryCount\}/, 'the page has no Try again for the count');
});

test('13 · switching service with the camera open reads the guest still in frame again, for the new service, at once', () => {
  // The hook's own `forget()` (its frame check is held in use-live-qr-scan.test.ts 6–7), run after each switch is drawn.
  assert.match(SCANNER, /const \{[^}]*\bforget\b[^}]*\} = useLiveQrScan\(/, 'the scanner does not take the hook’s forget()');
  assert.match(SCANNER, /useEffect\(\(\) => \{\s*forget\(\);\s*\}, \[service\.coverageId, forget\]\);/, 'switching service with the camera open is silent (the last code is still held)');
  // The camera stays open on a switch (the generation fix is untouched: no stop() with the camera up).
  assert.match(SCANNER, /if \(!camOpen\) stop\(\);/, 'a switch in the camera closes the camera');
});

test('14 · Your numbers is held once: a Ready in the camera’s sheet shows on the page’s list when the camera closes', async () => {
  // Both lists draw the scanner's one store — the page's list is not a second read with rows of its own.
  assert.match(SCANNER, /const numbers = useScanNumbers\(eventId, service\.coverageId, labNumbers\);/);
  assert.match(SCANNER, /<YourNumbers [^>]*numbers=\{numbers\}/, 'the page’s list does not draw the shared rows');
  assert.match(SCANNER, /numbers=\{\(\) => <NumbersList [^>]*numbers=\{numbers\}/, 'the camera’s list does not draw the shared rows');
  const NUMBERS = read(`${DIR}/your-numbers.tsx`);
  assert.match(NUMBERS, /update\(\(rs\) => rs\.map\(/, 'a Ready no longer moves the shared rows');
  // Rendered: the list draws what the store holds — a row the camera marked Ready reads "Ready · waiting" on the page.
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { NumbersList } = await import('./your-numbers');
  const row = { number: 42, guests: 1, ordered: 0, ready: 1, received: 0, firstAt: '2026-12-18T19:41:00+08:00', readyAt: '2026-12-18T19:50:00+08:00', receivedAt: null, prints: null, open: false };
  const html = renderToStaticMarkup(
    React.createElement(NumbersList, { eventId: 'e', coverageId: 2, onReady: () => undefined, numbers: { rows: [row], load: async () => undefined, update: () => undefined, lab: false } } as never),
  );
  assert.match(html, /data-your-number-row="42" data-state="ready"[\s\S]*?Ready · waiting/, 'the page’s list keeps its own rows — a Ready in the camera does not reach it');
  // A failed read stays a failure, never "No numbers yet".
  const failed = renderToStaticMarkup(React.createElement(NumbersList, { eventId: 'e', coverageId: 2, onReady: () => undefined, numbers: { rows: null, load: async () => undefined, update: () => undefined, lab: false } } as never));
  assert.match(failed, /role="alert"[\s\S]*couldn’t load your numbers/);
  assert.doesNotMatch(failed, /No numbers yet/);
});

test('13 · Roaming: Next group closes this shot and opens the next in one press; Finish closes the last one', async () => {
  const { nextGroup } = await import('./next-group');
  type Reply = { op: string; result: unknown } | Error;
  const run = async (...replies: Reply[]) => {
    const asked: string[] = [];
    const ask = async (req: { op: string }) => {
      asked.push(req.op);
      const r = replies.shift();
      if (!r || r instanceof Error) throw r ?? new Error('asked once too often');
      return r;
    };
    return { ...(await nextGroup(ask as never, 'e', 1)), asked };
  };
  const done = { op: 'session_done', result: { ok: true, outcome: 'done', number: 231, guests: 2, prints: 2 } };
  const open = { op: 'session_open', result: { ok: true, number: 232, guests: 0 } };

  assert.deepEqual(await run(done, open), { closed: 'done', opened: { number: 232, guests: 0 }, line: '✓ #0231 · 2 guests', asked: ['session_done', 'session_open'] });
  // The shot did not close → no next number is asked for, and nothing is said to be saved.
  const refused = await run({ op: 'session_done', result: { ok: false, error: 'Something stopped the scan. Try again.' } });
  assert.deepEqual(refused, { closed: null, opened: null, line: 'Something stopped the scan. Try again.', asked: ['session_done'] });
  const dead = await run(new Error('no signal'));
  assert.equal(dead.closed, null);
  assert.match(dead.line ?? '', /still open/);
  // It closed, the next did not open → the saved shot is said, and New shot is the way on.
  const half = await run(done, { op: 'session_open', result: { ok: false, error: 'x' } });
  assert.equal(half.closed, 'done');
  assert.match(half.line ?? '', /#0231 · 2 guests\. The next number didn’t open\. Tap New shot/);
  const cut = await run(done, new Error('no signal'));
  assert.equal(cut.closed, 'done');
  assert.match(cut.line ?? '', /last shot is saved/);

  const { renderToStaticMarkup } = await import('react-dom/server');
  const { ShotPanel } = await import('./shot-panel');
  const panel = (over: Record<string, unknown>) =>
    renderToStaticMarkup(React.createElement(ShotPanel, { look: 'roaming', roaming: true, eventId: 'e', coverageId: 1, open: { number: 231, guests: 2 }, onOpened: () => undefined, onClosed: () => undefined, ...over } as never));
  const button = (html: string) => /<button\b[^>]*>(?:(?!<\/button>).)*(?:Next group|New shot|Done)(?:(?!<\/button>).)*<\/button>/s.exec(html)?.[0] ?? '';
  assert.match(button(panel({})), /Next group/);
  assert.doesNotMatch(button(panel({})), /\bdisabled=""/, 'Next group is dead with guests in the shot');
  assert.match(button(panel({ open: { number: 232, guests: 0 } })), /\bdisabled=""[\s\S]*Next group/, 'Next group is live with nobody scanned');
  assert.match(button(panel({ checking: true })), /\bdisabled=""/, 'Next group can be pressed while a scan is on its way');
  assert.match(button(panel({ open: null })), /New shot/, 'no way on when no number is open');
  assert.equal(panel({ look: 'page', open: null }), '', 'the Roaming page has a second button beside Start scanning');
  assert.doesNotMatch(panel({ look: 'page' }), /Prints/, 'Roaming shows Prints on the page');

  // Finish closes the shot; Back and Escape (the screen's own close) only close the camera.
  assert.match(SCANNER, /onFinish=\{finishRoaming\}\s*finishWaits=\{busy \|\| finishing \|\| shotWorking \|\| shots\.making\}\s*onDone=\{done\}/);
  assert.match(SCANNER, /toast\.error\('The last shot is still open/, 'a Finish that did not close the shot says nothing');
  assert.match(CAMERA, /await onFinish\?\.\(\);[\s\S]{0,120}if \(up\.current\) close\(\);/, 'the camera leaves before the last shot is closed — the page can show it still open');
  assert.match(await camera({ look: 'roaming', mode: 'roaming', finishWaits: true, session: null }), /class="pc-tx" disabled=""/, 'Finish can be pressed while a shot is still closing');
});
