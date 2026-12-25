/**
 * Every page of the Hub and the Mood Board under /dashboard/<event> asks `partIsClosed` before it draws. A new page in one
 * of these folders fails here until it asks too.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const EVENT = join(__dirname, '..', 'app', 'dashboard', '[eventId]');
const PARTS = { invitations: ['launch', 'invitation', 'event-qr', 'website'], mood_board: ['studio/mood-board'] } as const;

const doors = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? doors(join(dir, e.name)) : e.name === 'page.tsx' || e.name === 'route.ts' ? [join(dir, e.name)] : [],
  );

test('every Hub and Mood Board page refuses a person the hosts keep out', () => {
  for (const [part, dirs] of Object.entries(PARTS)) {
    const files = dirs.flatMap((d) => doors(join(EVENT, d)));
    assert.ok(files.length >= dirs.length, `${part}: the pages moved`);
    for (const f of files) assert.ok(readFileSync(f, 'utf8').includes(`partIsClosed(eventId, '${part}')`), `${f} opens a closed part`);
  }
});
