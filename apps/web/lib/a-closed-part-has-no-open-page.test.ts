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

/** The tools of a part: closed to a helper whose part is Off. A supplier and a coordinator work with them, so never `partIsClosed`. */
const TOOLS = {
  invitations: ['monogram', 'studio/save-the-date', 'studio/save-the-date/stamp'],
  schedule: ['studio/playlist'],
  photos: ['memories/thank-you', 'memories/countdown', 'studio/photo-delivery', 'studio/panood/setup', 'studio/panood/setup/venue-check', 'galleries'],
  guest_list: ['guests/new', 'guests/import'],
} as const;

test('every tool of a part asks for the helper’s Off, and a supplier keeps it', () => {
  for (const [part, dirs] of Object.entries(TOOLS))
    for (const d of dirs) {
      const src = readFileSync(join(EVENT, d, 'page.tsx'), 'utf8');
      assert.ok(src.includes(`if (await toolIsClosed(eventId, '${part}')) return <PartClosed part="${part}" />;`), `${d} opens a closed part`);
      assert.ok(!src.includes('partIsClosed('), `${d} would close to a supplier who works with it`);
    }
});

test('the papers and the seat walkthrough say they are closed', () => {
  for (const [page, part] of [['paperwork', 'papers'], ['seating/walkthrough', 'seat_plan']] as const)
    assert.ok(readFileSync(join(EVENT, page, 'page.tsx'), 'utf8').includes(`if (await partIsClosed(eventId, '${part}')) return <PartClosed part="${part}" />;`), page);
});

test('Home says the to-do list is closed, never that nothing is left', () => {
  const list = readFileSync(join(EVENT, '_components/home-todo-list.tsx'), 'utf8');
  assert.ok(list.includes("{closed ? 'The hosts’ to-do list isn’t open to you.' :"));
  assert.match(readFileSync(join(EVENT, 'page.tsx'), 'utf8'), /eventPlanHeld,\s+planClosed,\s+\] = await Promise\.all\(\[[\s\S]*?partIsClosed\(eventId, 'papers'\),\s+\]\);/);
});

test('a page that reads with the server’s rights asks which parts are open first', () => {
  const page = (p: string) => readFileSync(join(EVENT, p, 'page.tsx'), 'utf8');
  const before = (src: string, gate: string, where: string) => {
    const at = src.indexOf(gate);
    assert.ok(at > 0 && at < src.indexOf('= createAdminClient()'), `${where}: the server reads before the part is asked`);
  };
  before(page('sponsors'), "isDelegateWithoutArea(await fetchEventViewer(supabase, eventId, user.id), 'guest_list')", 'sponsors');
  const photos = "if ((await partIsClosed(eventId, 'photos')) || !(await photosAreOpen(eventId))) return <PartClosed part=\"photos\" />;";
  before(page('live'), photos, 'live');
  before(page('alaala'), photos, 'alaala');
});

test('Memory lane asks who the photos are shared with, as Memories and Story do', () => {
  const src = readFileSync(join(__dirname, 'part-closed.server.ts'), 'utf8');
  assert.match(src, /return opensThePart\(createClient, eventId, await standingOnEvent\(createAdminClient\(\), user\.id, eventId\), 'photos'\);/);
  const story = readFileSync(join(EVENT, 'story/_lib/host-authority.ts'), 'utf8');
  assert.match(story, /opensThePart\(createClient, eventId, standing, part\)/, 'Story asks another way now: ask the same one here');
});

test('both control-room gates ask the database before they admit a seat', () => {
  const src = readFileSync(join(__dirname, 'panood-control-room-access.ts'), 'utf8');
  const body = (name: string) => src.slice(src.indexOf(`export async function ${name}`)).split('\n}\n')[0]!;
  assert.match(body('requirePanoodControlRoomMember'), /if \(await controlRoomIsShut\(supabase, eventId\)\) return false;\n[\s\S]*event_moderators/);
  // Only a plain "yes" opens: a check that did not answer is told apart, never let in.
  assert.match(body('isLiveStudioSetupHost'), /return \(await readLiveStudioSeat\(eventId, userId\)\) === 'yes';/);
  assert.match(body('readLiveStudioSeat'), /if \(shut !== 'no'\) return shut === 'yes' \? 'no' : 'unread';\n[\s\S]*event_moderators/);
});
