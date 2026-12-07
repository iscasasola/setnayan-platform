/**
 * the-same-person-edits-in-one-window.test.ts — one person, two windows, ONE editable seat plan (7 Dec 2026).
 *
 * ── Why ─────────────────────────────────────────────────────────────────────
 * The editor lock is keyed by PERSON (`acquire_seating_editor_lock` answers `refreshed` — "already yours" — to a second
 * tab of the same account). So the owner's laptop and phone, or two tabs, BOTH went to editing, and neither followed the
 * other (the live refresh listens only on a view-only surface). Two editable copies of one plan, each saving over the
 * other. The audit's words: "both hold the edit lock and neither live-syncs, so the two plans can diverge".
 *
 * ── What holds it ───────────────────────────────────────────────────────────
 *  1. Driven: two (and many) windows through `seating-other-windows.ts` — the newest claim keeps the edit, every other
 *     window steps back, exactly one is left editing whatever the order, and the one left reads the plan once when a
 *     window lets go.
 *  2. Driven: the two ears — presence (another device) and this browser's channel (another tab) — and how they merge.
 *  3. Driven: a co-planner reads the HOLDING window of a person with two (never the one that only looks).
 *  4. Read: the lock hook steps back by writing what was unsaved and NOT releasing the row; it claims on the server's
 *     clock; the editor feeds it presence, says "in another window", lets a touch take it back, and reads once.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as React from 'react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { stripComments } from '@/lib/strip-comments';
import { SEAT_EDITING_ELSEWHERE, seatLockWords } from '@/lib/seat-plan-steps';
import {
  NO_WINDOWS,
  aWindowLetGo,
  anotherWindowIsNewer,
  claimIsNewer,
  mergeWindows,
  newWindowId,
  otherWindowsOnPresence,
  readWindowMessage,
  windowStep,
  windowsAfterMessage,
  type WindowClaim,
} from './seating-other-windows';
import { nextPeers } from './seating-presence-peers';
import { RoomLockLine } from '../lab/_components/room-view-tools';

(globalThis as unknown as { React: unknown }).React = React;

const read = (f: string) => stripComments(readFileSync(join(__dirname, f), 'utf8'));
const HOOK = read('use-seating-lock.ts');
const LIVE = read('use-seating-live-refresh.ts');
const PRESENCE = read('use-seating-presence.ts');
const ED = read('seating-editor.tsx');

/** One window of the plan: what its lock says, and when it claimed the edit. */
type Win = { id: string; status: string; why: string | null; since: string | null };
const others = (all: Win[], me: Win): WindowClaim[] => all.filter((w) => w.id !== me.id).map((w) => ({ id: w.id, since: w.since }));
/** Run every window's step once (as each window's effect would), applying what it says. Returns who stepped back. */
function settle(all: Win[]): string[] {
  const steppedBack: string[] = [];
  for (let round = 0; round < 4; round++) {
    let moved = false;
    for (const w of all) {
      const step = windowStep({ status: w.status, why: w.why, claim: { id: w.id, since: w.since } }, others(all, w));
      if (step === 'step_back') {
        w.status = 'view_only';
        w.why = 'elsewhere';
        steppedBack.push(w.id); // its claim stays out until its unsaved writes answer
        moved = true;
      } else if (step === 'look_only') {
        w.status = 'view_only';
        w.why = 'elsewhere';
        moved = true;
      } else if (step === 'free') {
        w.status = 'idle';
        w.why = null;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return steppedBack;
}
const editing = (all: Win[]) => all.filter((w) => w.status === 'editing').map((w) => w.id);
const T = (s: number) => new Date(Date.UTC(2026, 11, 7, 1, 0, s)).toISOString();

test('1 · laptop then phone: the newer window keeps the edit, the older steps back and the newer reads once', () => {
  const laptop: Win = { id: 'laptop', status: 'editing', why: null, since: T(0) };
  const phone: Win = { id: 'phone', status: 'idle', why: null, since: null };
  const all = [laptop, phone];
  assert.deepEqual(settle(all), [], 'a lone editor stepped back');
  assert.equal(phone.status, 'view_only', 'an idle window does not follow the window that edits');
  assert.equal(phone.why, 'elsewhere');

  // The phone opens the plan (the editor asks for the lock on open) — the server answers `refreshed` at T(5).
  phone.status = 'editing';
  phone.why = null;
  phone.since = T(5);
  assert.deepEqual(settle(all), ['laptop'], 'the older window kept editing beside the newer one');
  assert.deepEqual(editing(all), ['phone'], 'two editable plans');
  assert.equal(laptop.why, 'elsewhere', 'the laptop does not say why it stopped');

  // The laptop's unsaved writes answer → it lets go → the phone reads the plan once.
  const before = [{ id: 'laptop', since: laptop.since }];
  laptop.since = null;
  assert.equal(aWindowLetGo(before, [{ id: 'laptop', since: null }]), true, 'the phone never reads what the laptop wrote on its way out');

  // A touch on the laptop takes it back (T(9)); the phone steps back the same way.
  laptop.status = 'editing';
  laptop.why = null;
  laptop.since = T(9);
  assert.deepEqual(settle(all), ['phone']);
  assert.deepEqual(editing(all), ['laptop']);
  phone.since = null; // the phone's unsaved writes answered

  // Done on the laptop: its claim goes → the phone is free again (idle — a touch takes it), and reads once.
  laptop.status = 'idle';
  const was = [{ id: 'laptop', since: laptop.since }];
  laptop.since = null;
  settle(all);
  assert.equal(phone.status, 'idle', 'the phone still says "in another window" after the laptop tapped Done');
  assert.equal(phone.why, null);
  assert.equal(aWindowLetGo(was, [{ id: 'laptop', since: null }]), true);
  // …and a window that closed is a window that let go.
  assert.equal(aWindowLetGo([{ id: 'phone', since: T(9) }], []), true);
  assert.equal(aWindowLetGo([{ id: 'phone', since: null }], []), false, 'a window that never edited made the plan read again');
});

test('2 · whatever the order, exactly ONE window is left editing — the newest claim', () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  for (let trial = 0; trial < 300; trial++) {
    const n = 2 + Math.floor(rnd() * 4);
    const all: Win[] = Array.from({ length: n }, (_, i) => ({
      id: `w${Math.floor(rnd() * 1e6)}-${i}`,
      status: 'editing',
      why: null,
      // A small range so equal milliseconds happen — the tie must still leave one.
      since: T(Math.floor(rnd() * 3)),
    }));
    settle(all);
    const left = editing(all);
    assert.equal(left.length, 1, `trial ${trial}: ${left.length} windows left editing`);
    const newest = all.reduce((a, b) => (claimIsNewer(b, a) ? b : a));
    assert.equal(left[0], newest.id, `trial ${trial}: the window left editing is not the newest claim`);
  }
  // A tie is decided the same way by both windows: exactly one of them is "newer".
  const a = { id: 'a', since: T(1) };
  const b = { id: 'b', since: T(1) };
  assert.notEqual(claimIsNewer(a, b), claimIsNewer(b, a));
  // A claim the clock cannot read never wins; a window that does not edit never makes another step back.
  assert.equal(claimIsNewer({ id: 'z', since: 'garbage' }, a), false);
  assert.equal(anotherWindowIsNewer(a, [{ id: 'z', since: null }]), false);
  // Asking for the lock is never interrupted; a peer's view-only is not this rule's to change.
  assert.equal(windowStep({ status: 'acquiring', why: null, claim: a }, [b]), null);
  assert.equal(windowStep({ status: 'view_only', why: 'held', claim: a }, []), null);
  assert.equal(windowStep({ status: 'view_only', why: 'denied', claim: a }, [b]), null);
});

test('3 · presence: this person’s own entries are their windows; other people are not', () => {
  const state = {
    me: [
      { name: 'Ice', table: null, window: 'laptop', editSince: T(0) },
      { name: 'Ice', table: null, window: 'phone', editSince: null },
    ],
    ana: [{ name: 'Ana', table: null, window: 'ana-1', editSince: T(3) }],
  };
  const seen = otherWindowsOnPresence(NO_WINDOWS, state, 'me', 'phone');
  assert.deepEqual(seen, [{ id: 'laptop', since: T(0) }], 'the phone does not see the laptop, or sees itself, or sees Ana as a window');
  assert.equal(otherWindowsOnPresence(seen, state, 'me', 'phone'), seen, 'an unchanged sync handed back a new list (a render for nothing)');
  assert.equal(otherWindowsOnPresence(NO_WINDOWS, { ana: state.ana }, 'me', 'phone'), NO_WINDOWS);
  assert.deepEqual(otherWindowsOnPresence(NO_WINDOWS, state, 'me', null), [], 'a window with no id read windows');
  assert.notEqual(otherWindowsOnPresence(seen, { me: [{ name: 'Ice', table: null, window: 'laptop', editSince: T(4) }] }, 'me', 'phone'), seen, 'a new claim was swallowed');

  // A co-planner reads the HOLDING entry of a person with two windows (holder listed second on purpose).
  const peers = nextPeers(new Map(), {
    ice: [
      { name: 'Ice', table: null, lockHolderId: null, lockHeartbeatAt: null },
      { name: 'Ice', table: 't4', lockHolderId: 'ice', lockHolderLabel: 'Ice', lockHeartbeatAt: T(30) },
    ],
  }, 'ana');
  const ice = peers.get('ice');
  assert.equal(ice?.lockHolderId, 'ice', 'the co-planner read the window that only looks — no holder, a false "Take over" in 90 s');
  assert.equal(ice?.lockHeartbeatAt, T(30));
});

test('4 · this browser’s channel: hello / claim / gone, and the two ears merged', () => {
  assert.equal(readWindowMessage(null), null);
  assert.equal(readWindowMessage({ kind: 'claim', id: '' }), null);
  assert.equal(readWindowMessage({ kind: 'claim', id: 'x', since: 4 }), null);
  assert.equal(readWindowMessage({ kind: 'steal', id: 'x' }), null);
  assert.deepEqual(readWindowMessage({ kind: 'claim', id: 'x', since: null }), { kind: 'claim', id: 'x', since: null });
  assert.deepEqual(readWindowMessage({ kind: 'gone', id: 'x', extra: 1 }), { kind: 'gone', id: 'x' });

  let heard = NO_WINDOWS;
  heard = windowsAfterMessage(heard, { kind: 'hello', id: 'tab2' });
  assert.equal(heard, NO_WINDOWS, 'a hello is not a claim');
  heard = windowsAfterMessage(heard, { kind: 'claim', id: 'tab2', since: T(2) });
  assert.deepEqual(heard, [{ id: 'tab2', since: T(2) }]);
  assert.equal(windowsAfterMessage(heard, { kind: 'claim', id: 'tab2', since: T(2) }), heard, 'the same claim twice made a new list');
  heard = windowsAfterMessage(heard, { kind: 'claim', id: 'tab2', since: null });
  assert.deepEqual(heard, [{ id: 'tab2', since: null }]);
  heard = windowsAfterMessage(heard, { kind: 'gone', id: 'tab2' });
  assert.equal(heard, NO_WINDOWS);

  // Merged: a window either ear hears claiming IS claiming (the slower ear never frees the plan early); the later claim wins.
  const merged = mergeWindows([{ id: 'w', since: T(1) }], [{ id: 'w', since: null }, { id: 'v', since: T(2) }]);
  assert.deepEqual([...merged].sort((x, y) => x.id.localeCompare(y.id)), [{ id: 'v', since: T(2) }, { id: 'w', since: T(1) }]);
  assert.deepEqual(mergeWindows([{ id: 'w', since: T(1) }], [{ id: 'w', since: T(6) }]), [{ id: 'w', since: T(6) }]);
  const only = [{ id: 'w', since: T(1) }];
  assert.equal(mergeWindows(only, NO_WINDOWS), only, 'one ear alone was copied (a render for nothing)');

  // Each open is its own window — never a stored id a duplicated tab would copy.
  assert.notEqual(newWindowId(), newWindowId());
  assert.doesNotMatch(read('seating-other-windows.ts'), /sessionStorage\.|localStorage\./);
});

test('5 · the hook steps back by writing what was unsaved — and never releases the row the newer window holds', () => {
  const effect = HOOK.slice(HOOK.indexOf("if (step === 'step_back') {"), HOOK.indexOf("} else if (step === 'look_only') {"));
  assert.ok(effect.length > 0, 'the step-back moved — point this guard at its new home');
  assert.match(effect, /const settle = beforeReleaseRef\.current\?\.\(\) \?\? Promise\.resolve\(\);/, 'stepping back drops the unsaved moves');
  assert.match(effect, /lockIdRef\.current = null;/, 'the stepped-back window would release the newer window’s lock on close');
  assert.match(effect, /setWhy\('elsewhere'\);\s*setStatus\('view_only'\);/, 'the older window stays editable');
  assert.doesNotMatch(effect, /release_seating_editor_lock|giveBack\(/, 'stepping back released the row — the newer window would drop to view-only too');
  assert.match(effect, /\.then\(\(\) => setClaimSince\(\(s\) => \(s === stamp \? null : s\)\)\)/, 'the claim must stay out until the writes answer, and never clear a newer claim');
  assert.match(HOOK, /const step = windowStep\(\{ status, why, claim: \{ id: windowId, since: claimSince \} \}, otherWindows\);/);
  assert.match(HOOK, /const otherWindows = useMemo\(\(\) => mergeWindows\(seenWindows, heardWindows\), \[seenWindows, heardWindows\]\);/, 'only one ear is listened to');

  // The claim is the SERVER's time of the acquire that made this window editable.
  const acquire = HOOK.slice(HOOK.indexOf('const acquire = useCallback('), HOOK.indexOf('const acquireRef = useRef(acquire);'));
  assert.match(acquire, /setStatus\('editing'\);\s*setClaimSince\(env\.last_heartbeat_at \?\? new Date\(\)\.toISOString\(\)\);/, 'the claim is not stamped when the window starts editing');
  // Done lets the claim go only after the row is gone.
  const release = HOOK.slice(HOOK.indexOf('const release = useCallback('), HOOK.indexOf('const [seenWindows, setSeenWindows]'));
  assert.match(release, /void giveBack\(lid\)\s*\.catch\(\(\) => undefined\)\s*\.then\(\(\) => setClaimSince\(\(s\) => \(s === stamp \? null : s\)\)\);/);
  // No "Take over" countdown against one's own other window.
  assert.match(HOOK, /if \(why === 'elsewhere'\) return;/);
  // This browser's other tabs: one channel per person per plan, told every change of claim, told on close.
  assert.match(HOOK, /new BroadcastChannel\(windowChannelName\(eventId, personId\)\)/);
  assert.match(HOOK, /if \(m\.kind === 'hello'\) say\(\{ kind: 'claim', id: windowId, since: claimRef\.current \}\);/, 'a new tab is never told who edits');
  assert.match(HOOK, /postMessage\(\{ kind: 'claim', id: windowId, since: claimSince \} satisfies WindowMessage\)/);
  assert.match(HOOK, /say\(\{ kind: 'gone', id: windowId \}\)/);
  assert.match(HOOK, /if \(aWindowLetGo\(prev, otherWindows\)\) setWindowsLetGo\(\(n\) => n \+ 1\);/);
});

test('6 · the editor wires it: presence carries the claim, a touch takes it back, it says so, it reads once', () => {
  assert.match(ED, /personId: isVenue \? undefined : me\.id,\s*\}\);/, 'this browser’s other tabs are never told');
  assert.match(ED, /window: lock\.window\.id,\s*editSince: lock\.window\.since,\s*\}, !isVenue, lock\.seeWindows\);/, 'another device never hears this window’s claim');
  assert.match(PRESENCE, /const windows = otherWindowsOnPresence\(windowsRef\.current, state, me\.id, lockRef\.current\.window \?\? null\);/);
  assert.match(PRESENCE, /window: lockRef\.current\.window \?\? null,\s*editSince: lockRef\.current\.editSince \?\? null,/, 'the first track carries no claim');
  assert.match(PRESENCE, /\[selectedTableId, me\.name, lock\.lockHolderId, lock\.lockHolderLabel, lock\.lockHeartbeatAt, lock\.window, lock\.editSince\]/, 'a new claim is never re-tracked');

  assert.match(ED, /useSeatingLiveRefresh\(eventId, lockSaysViewOnly\(lock\.status\), lock\.windowsLetGo\);/, 'the window that keeps editing never reads what the other wrote on its way out');
  assert.match(LIVE, /useEffect\(\(\) => \{\s*if \(readAgain === 0\) return;\s*router\.refresh\(\);\s*\}, \[readAgain, router\]\);/);

  assert.match(ED, /const editingElsewhere = !canEdit && lock\.status === 'view_only' && lock\.why === 'elsewhere';/);
  const touch = ED.slice(ED.indexOf('const touchTakes = (): boolean => {'), ED.indexOf('const [showAddTable, setShowAddTable]'));
  assert.match(touch, /\|\| editingElsewhere\)\) \{\s*lock\.acquire\(\);/, 'a touch on the older window does not take the edit back');
  assert.match(ED, /if \(lock\.status === 'idle' \|\| editingElsewhere\) pendingAdd\.current = k;/, 'a pick on the older window is dropped after it takes the edit');
  assert.match(ED, /editingElsewhere\s*\? `\$\{SEAT_EDITING_ELSEWHERE\} \$\{stepsOn \? 'Tap the plan' : 'Tap Edit at the top'\} to edit here instead\.`/);
  assert.match(ED, /useEffect\(\(\) => \{\s*if \(editingElsewhere\) sayEditFirst\(\);[\s\S]{0,120}\}, \[editingElsewhere\]\);/, 'a window that stepped back says nothing (the Maker shows only "Viewing only")');

  // The words.
  assert.equal(seatLockWords('elsewhere', 'Ice'), ' · you’re editing in another window');
  assert.match(SEAT_EDITING_ELSEWHERE, /editing the seat plan in another window/);
  const room = renderToStaticMarkup(createElement(RoomLockLine, { lock: { holding: false, holder: 'Ice', waiting: false, onTakeOver: () => {}, elsewhere: true }, tried: false, onTakeOver: () => {} }));
  assert.match(room, /You’re editing in another window/);
  assert.match(room, />Edit here</);
  assert.doesNotMatch(room, /Ice is editing|Take over/, 'the 3D room calls this person’s own other window someone else');
});
