import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { goesFirst, oneRunner, type RunnerClaim, type RunnerRole } from './panood-one-runner';

type Screen = ReturnType<typeof oneRunner> & { id: string; online: boolean; pictures: boolean; roles: RunnerRole[]; frozen: boolean };

/** Several screens on one channel. Messages arrive at once; a screen that is offline neither sends nor hears. */
function venue() {
  let t = 1_000_000;
  const screens: Screen[] = [];
  const open = (id: string, pictures = false): Screen => {
    const me = { id, online: true, pictures, roles: [] as RunnerRole[], frozen: false } as Screen;
    Object.assign(
      me,
      oneRunner({
        id,
        now: () => t,
        hasPictures: () => me.pictures,
        onRole: (r) => me.roles.push(r),
        send: (event, payload) => {
          if (!me.online) return;
          for (const other of screens) if (other !== me && other.online) other.heard(event, structuredClone(payload));
        },
      }),
    );
    screens.push(me);
    me.joined();
    return me;
  };
  const pass = (seconds: number) => {
    for (let i = 0; i < seconds; i += 1) {
      t += 1_000;
      for (const s of screens) if (!s.frozen) s.tick();
    }
  };
  const gone = (s: Screen) => screens.splice(screens.indexOf(s), 1);
  const offline = (s: Screen) => {
    s.online = false;
    s.lost();
  };
  const back = (s: Screen) => {
    s.online = true;
    s.joined();
  };
  const running = () => screens.filter((s) => s.role() === 'runs').map((s) => s.id);
  return { open, pass, gone, offline, back, running };
}

test('one screen alone runs the show after a moment', () => {
  const v = venue();
  const a = v.open('a');
  assert.equal(a.role(), 'asking');
  v.pass(2);
  assert.equal(a.role(), 'runs');
});

test('a second screen stands by, for as long as the first one answers', () => {
  const v = venue();
  v.open('b');
  v.pass(3);
  const second = v.open('a');
  assert.equal(second.role(), 'stands-by');
  v.pass(3_600);
  assert.deepEqual(v.running(), ['b']);
  assert.deepEqual(second.roles, ['stands-by']);
});

test('two that open together: one runs, whichever asked first', () => {
  const v = venue();
  const a = v.open('a');
  const b = v.open('b');
  v.pass(5);
  assert.deepEqual(v.running(), ['a']);
  assert.ok(!b.roles.includes('runs'), 'both answered the phones for a moment');
  assert.equal(a.role(), 'runs');
});

test('"Run it here" moves the show, both ways', () => {
  const v = venue();
  const a = v.open('a', true);
  v.pass(3);
  const b = v.open('b');
  b.take();
  assert.deepEqual(v.running(), ['b']);
  assert.equal(a.role(), 'stands-by');
  v.pass(60);
  a.take();
  assert.deepEqual(v.running(), ['a']);
  v.pass(60);
  assert.deepEqual(v.running(), ['a']);
});

test('the first screen closes: the other one runs the show within two seconds', () => {
  const v = venue();
  const a = v.open('a', true);
  v.pass(3);
  const b = v.open('b');
  a.leave();
  v.gone(a);
  v.pass(2);
  assert.equal(b.role(), 'runs');
});

test('a screen that said goodbye and is still there leaves the show where it went', () => {
  const v = venue();
  const a = v.open('a');
  v.pass(3);
  const b = v.open('b');
  a.leave();
  v.pass(10);
  assert.deepEqual(v.running(), ['b']);
  assert.equal(b.role(), 'runs');
});

test('the first screen goes offline: a short gap changes nothing, a long one gives the show to the other', () => {
  const v = venue();
  const a = v.open('a', true);
  v.pass(3);
  const b = v.open('b');
  v.offline(a);
  v.pass(10);
  assert.equal(b.role(), 'stands-by');
  v.back(a);
  v.pass(30);
  assert.deepEqual(v.running(), ['a']);
  a.pictures = false;
  v.offline(a);
  v.pass(20);
  assert.equal(b.role(), 'runs');
  b.pictures = true;
  v.back(a);
  assert.deepEqual(v.running(), ['b'], 'the screen that comes back leaves the show where it is');
});

test('the waiting screen was offline itself: it asks once more before it runs the show', () => {
  const v = venue();
  v.open('a', true);
  v.pass(3);
  const b = v.open('b');
  v.offline(b);
  v.pass(120);
  assert.equal(b.role(), 'stands-by', 'a screen without the channel decides nothing');
  v.back(b);
  v.pass(30);
  assert.deepEqual(v.running(), ['a']);
  assert.ok(!b.roles.includes('runs'));
});

test('a running screen in the background keeps the show: it answers without its own clock', () => {
  const v = venue();
  const a = v.open('a', true);
  v.pass(3);
  const b = v.open('b');
  a.frozen = true; // its timers do not run at all; messages still arrive
  v.pass(600);
  assert.equal(b.role(), 'stands-by');
  a.frozen = false;
  v.pass(5);
  assert.deepEqual(v.running(), ['a']);
});

test('two that run at once settle it the same way on both sides', () => {
  const c = (over: Partial<RunnerClaim>): RunnerClaim => ({ id: 'x', since: 10, took: 0, pictures: false, ...over });
  const order = [c({ took: 9 }), c({ took: 5, pictures: true }), c({ pictures: true, since: 90 }), c({ since: 5 }), c({ id: 'a' }), c({ id: 'b' })];
  order.forEach((a, i) => order.forEach((b, j) => i !== j && assert.equal(goesFirst(a, b), i < j)));
});

test('a screen whose screens’ channel is not open runs the show, as before there was one, and settles it once it opens', () => {
  const roles: RunnerRole[] = [];
  const said: string[] = [];
  const s = oneRunner({ id: 'a', send: (e) => said.push(e), hasPictures: () => false, onRole: (r) => roles.push(r) });
  s.alone();
  assert.deepEqual([s.role(), roles, said], ['runs', ['runs'], []]);
  s.joined();
  s.heard('runner-here', { id: 'b', since: 1, took: 0, pictures: true });
  assert.equal(s.role(), 'stands-by');
});

test('a screen that was on the channel is never "alone" because it dropped', () => {
  const v = venue();
  v.open('a');
  v.pass(3);
  const b = v.open('b');
  v.offline(b);
  b.alone();
  assert.equal(b.role(), 'stands-by');
});

test('no phone hears or says who runs the show: that goes on the control rooms’ own channel', () => {
  const src = readFileSync(new URL('./panood-webrtc.ts', import.meta.url), 'utf8');
  assert.match(src, /return `panood-rtc:\$\{eventId\}:screens`;/);
  const phone = src.slice(src.indexOf('export function publishPanoodCamera'), src.indexOf('export function watchPanoodCameras'));
  assert.ok(phone.length > 1000);
  assert.doesNotMatch(phone, /screensChannelName|runner-/);
  assert.match(src, /screens\s+\.on\('broadcast', \{ event: 'runner-ask' \}/);
  assert.match(src, /if \(!screensOpened\) runner\.alone\(\);/);
  assert.match(src, /if \(!closed && !screensOpened\) runner\.alone\(\);\s+\}, NOBODY_ANSWERS_MS\)/);
});

test('only the screen that runs the show answers a phone, and standing by it holds no camera', () => {
  const src = readFileSync(new URL('./panood-webrtc.ts', import.meta.url), 'utf8');
  assert.match(src, /if \(closed \|\| !runs\(\) \|\| !returns\.mayAnswer\(slot\)\) return;/);
  assert.match(src, /if \(!isSlot\(p\.slot\) \|\| !runs\(\) \|\| !returns\.mayAnswer\(p\.slot\)\) return;/);
  assert.match(src, /role === 'stands-by'\) \{[\s\S]{0,260}pc\.close\(\);\s+pcs\.clear\(\);/);
});

test('a screen that stands by says so, offers "Run it here", and its desktop encoder is silent', () => {
  const at = (p: string) => readFileSync(new URL(`../app/${p}`, import.meta.url), 'utf8');
  const C = 'panood/control/[eventId]';
  assert.match(at(`${C}/_components/run-here.tsx`), /role !== 'stands-by'\) return null;[\s\S]*The show is run on another screen\.[\s\S]*label="Run it here"/);
  assert.match(at(`${C}/page.tsx`), /<RunHere \/>/);
  assert.match(at('dashboard/[eventId]/studio/panood/broadcast/control-room.tsx'), /<RunHereNotice role=\{role\}/);
  assert.match(at(`${C}/_components/desktop-encoder-host.tsx`), /role === 'runs' && isTauri\(\)/);
});
