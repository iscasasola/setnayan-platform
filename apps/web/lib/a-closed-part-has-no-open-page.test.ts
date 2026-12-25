/**
 * Every page of the Hub, the Mood Board and the photo wall under /dashboard/<event> asks `partIsClosed` before it draws. A new page in one
 * of these folders fails here until it asks too.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const EVENT = join(__dirname, '..', 'app', 'dashboard', '[eventId]');
const PARTS = { invitations: ['launch', 'invitation', 'event-qr', 'website'], mood_board: ['studio/mood-board'], photos: ['live'] } as const;

const doors = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? doors(join(dir, e.name)) : e.name === 'page.tsx' || e.name === 'route.ts' ? [join(dir, e.name)] : [],
  );

test('every Hub, Mood Board and photo wall page refuses a person the hosts keep out', () => {
  for (const [part, dirs] of Object.entries(PARTS)) {
    const files = dirs.flatMap((d) => doors(join(EVENT, d)));
    assert.ok(files.length >= dirs.length, `${part}: the pages moved`);
    for (const f of files) assert.ok(readFileSync(f, 'utf8').includes(`partIsClosed(eventId, '${part}')`), `${f} opens a closed part`);
  }
});

test('a page that reads with the server’s rights asks which parts are open first', () => {
  const page = (p: string) => readFileSync(join(EVENT, p, 'page.tsx'), 'utf8');
  const before = (src: string, gate: string, where: string) => {
    const at = src.indexOf(gate);
    assert.ok(at > 0 && at < src.indexOf('= createAdminClient()'), `${where}: the server reads before the part is asked`);
  };
  before(page('sponsors'), "isDelegateWithoutArea(await fetchEventViewer(supabase, eventId, user.id), 'guest_list')", 'sponsors');
  before(page('live'), "partIsClosed(eventId, 'photos')", 'live');
  before(page('alaala'), "partIsClosed(eventId, 'photos')", 'alaala');
});

test('both control-room gates ask the database before they admit a seat', () => {
  const src = readFileSync(join(__dirname, 'panood-control-room-access.ts'), 'utf8');
  for (const name of ['requirePanoodControlRoomMember', 'isLiveStudioSetupHost']) {
    const body = src.slice(src.indexOf(`export async function ${name}`)).split('\n}\n')[0]!;
    assert.match(body, /if \(await controlRoomIsShut\(supabase, eventId\)\) return false;\n[\s\S]*event_moderators/, name);
  }
});
