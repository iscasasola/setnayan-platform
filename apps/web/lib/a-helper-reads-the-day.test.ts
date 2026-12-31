/**
 * THE TEAM ROLE DECIDES WHO CHANGES THE DAY'S LISTS. The database holds the rule (tests/db/the-role-works-the-day); here:
 * the one question the pages and the writes ask, and that every page of the day hands its answer to every list it draws.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAY_ONLY_LOOKS, DAY_ROLE_NOT_READ } from './vendor-duties';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const DAY = 'app/vendor-dashboard/on-the-day';
const LIVE = `${DAY}/live/[eventId]`;

type Seat = { role: string; duty: string } | null | 'fails';
/** A session: this person's seat, what the two questions about an event answer, and whether the shop switched them on. */
function session(seat: Seat, given: string[] | 'fails', on: boolean | 'fails' = false) {
  const table = (answer: { data: unknown; error: unknown }) => {
    const q: Record<string, unknown> = { maybeSingle: () => Promise.resolve({ data: null, error: null }) };
    for (const step of ['select', 'eq', 'is', 'order', 'limit']) q[step] = () => q;
    q.then = (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(answer).then(ok, bad);
    return q;
  };
  const down = { data: null, error: { message: 'down' } };
  return {
    from: (name: string) =>
      name === 'vendor_event_access_grants'
        ? table(on === 'fails' ? down : { data: on ? [{ grant_id: 'g' }] : [], error: null })
        : table(seat === 'fails' ? down : { data: seat ? [{ ...seat, branch_id: null }] : [], error: null }),
    rpc: (fn: string, args: { p_event_id?: string }) =>
      Promise.resolve(given === 'fails' ? down : { data: fn === 'clients_given_to_me' ? given : given.includes(args.p_event_id ?? ''), error: null }),
  } as never;
}

test('who changes the day’s lists, who only looks, and a read that failed is neither', async () => {
  const { readDayReach, dayReach, dayChangeRefusal, ROLE_NOT_READ_NOTHING_SAVED } = await import('./vendor-role');
  const ask = async (seat: Seat, given: string[] | 'fails', on: boolean | 'fails' = false) => {
    const s = session(seat, given, on);
    return [await readDayReach(s, 'u', 'shop', 'e1'), await dayReach(s, 'u', 'shop', 'e1'), await dayChangeRefusal(s, 'u', 'shop', 'e1')] as const;
  };
  const crew = { role: 'viewer', duty: 'event_crew' };
  const helper = { role: 'viewer', duty: 'helper' };
  assert.deepEqual(await ask({ role: 'admin', duty: 'shop_manager' }, []), ['change', 'change', null]);
  assert.deepEqual(await ask({ role: 'agent', duty: 'account_manager' }, ['e1']), ['change', 'change', null]);
  assert.deepEqual(await ask({ role: 'agent', duty: 'branch_manager' }, ['e1']), ['change', 'change', null]);
  assert.deepEqual(await ask({ role: 'agent', duty: 'account_manager' }, ['e2']), [null, null, DAY_ONLY_LOOKS]);
  assert.deepEqual(await ask(crew, ['e1']), ['day', 'day', null]);
  assert.deepEqual(await ask(crew, ['e2']), [null, null, DAY_ONLY_LOOKS]);
  assert.deepEqual(await ask(helper, ['e1']), [null, null, DAY_ONLY_LOOKS]);
  assert.deepEqual(await ask({ role: 'viewer', duty: 'marketing' }, ['e1']), [null, null, DAY_ONLY_LOOKS]);
  // Switched on for this event by the shop (Hub, Crew): works that day, whatever the role.
  for (const duty of ['helper', 'marketing']) assert.deepEqual(await ask({ role: 'viewer', duty }, [], true), ['day', 'day', null]);
  assert.deepEqual(await ask(helper, [], 'fails'), ['unread', null, ROLE_NOT_READ_NOTHING_SAVED]);
  for (const [seat, given] of [['fails', ['e1']], [crew, 'fails'], [{ role: 'agent', duty: 'account_manager' }, 'fails']] as [Seat, string[] | 'fails'][])
    assert.deepEqual(await ask(seat, given), ['unread', null, ROLE_NOT_READ_NOTHING_SAVED]);
  assert.doesNotMatch(DAY_ROLE_NOT_READ, /Account Manager/, 'a read that failed never says what the role may do');
});

test('every list on the live page is told, and the page says it once', () => {
  const page = read(`${LIVE}/page.tsx`);
  assert.match(page, /const dayPart = ownShop \? await readDayReach\(/);
  for (const part of ['HubToolPanels', 'IssuesLog', 'ShotList', 'SpecializationSlot'])
    assert.match(page, new RegExp(`<${part}\\b[^]*?look=\\{look\\}[^]*?/>`), part);
  assert.match(page, /lookLine=\{look \? \(dayPart === 'unread' \? DAY_ROLE_NOT_READ : DAY_ONLY_LOOKS\) : null\}/);
  const floor = read(`${LIVE}/_components/floor-command/floor-command.tsx`);
  assert.match(floor, /look && model\.schedule\.state !== 'ready' \? null : model\.schedule\.state === 'ready' \?/, 'what the hosts lent the person stays');
  assert.match(floor, /look \? null : <StageNoteCompose/);
});

test('the set-up page tells its lists too', () => {
  const page = read(`${DAY}/page.tsx`);
  for (const part of ['IssuesLog', 'ShotList', 'ShotListSection', 'NonPhotoConsole', 'VendorStatusUpdates'])
    assert.match(page, new RegExp(`<${part}\\b[^>]*look=\\{`), part);
});

test('a list to look at draws no button, no box and no swipe', () => {
  const look = read(`${LIVE}/_components/hub-tools/look-tool.tsx`);
  assert.doesNotMatch(look, /onClick|<button|<input|ActionButton|SwipeToDelete|TypedRow/);
  const shots = read(`${DAY}/_components/shot-list.tsx`);
  const part = shots.slice(shots.indexOf('function ShotListLook'), shots.indexOf('function ShotListHead'));
  assert.doesNotMatch(part, /onClick|<button|<input|ActionButton|SwipeToDelete|localStorage|DEFAULT_SHOTS|seedShots/);
});

test('every write of the day asks before it writes', () => {
  const actions = read(`${DAY}/actions.ts`);
  for (const fn of ['submitVendorStatusPreset', 'submitDayRequest']) {
    const at = actions.indexOf(`export async function ${fn}`);
    assert.match(actions.slice(at, actions.indexOf('\n}\n', at)), /requireBookedVendor\(eventId, true\)/, fn);
  }
  // Somebody on the event's side too keeps what that seat gives.
  assert.match(actions.slice(actions.indexOf('export async function setDayRequestStatus')), /requireBookedVendor\(eventId, host === null\)/);
  assert.match(actions.slice(actions.indexOf('export async function hubToolEntry')), /await dayChangeRefusal\(supabase, user\.id, vendorProfileId, eventId\)/);
  const shots = read(`${DAY}/shot-list-actions.ts`);
  for (const fn of ['replaceShotList', 'addShot', 'setShotCaptured', 'removeShot']) {
    const at = shots.indexOf(`export async function ${fn}`);
    assert.match(shots.slice(at, shots.indexOf('\n}\n', at)), /requireShotListVendor\(eventId, true\)/, fn);
  }
});

test('no row of the day leads somebody who only looks to a page that turns them away', () => {
  assert.match(read(`${LIVE}/page.tsx`), /!\(look && workOnly\(x\.mod\.id\)\)/);
  assert.match(read(`${LIVE}/page.tsx`), /const workOnly = \(id: string\) => id === 'vendor_papic' \|\| id === 'delivery_handover';/);
  const page = read(`${DAY}/page.tsx`);
  assert.match(page, /\{look \? null : <div>\s*<h2 className="sn-sec">Capture for your website/);
});
