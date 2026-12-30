/**
 * 🔀 TWO COPIES ON ONE SCREEN NEVER SHARE A LIVE CHANNEL (the longer sweep, 30 Dec 2026).
 *
 * supabase-js hands back the SAME channel object for a topic it already holds, and `.on('postgres_changes')` on a channel
 * that has subscribed throws. So a component that opens a channel named only after the row it watches takes the whole page
 * to its error screen the moment two of it are drawn — the seating plan did (2D and 3D together), and the supplier's
 * console did ("About this chat" › any row on a computer: the chat and the client page both watch the payments).
 *
 * Every channel that listens to rows is therefore named with its own `${instance}`, or says here why it is only ever one.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

const ONLY_ONE: Record<string, string> = {
  'app/_components/chat-message-stream.tsx': 'one open chat at a time; the host strip listens on this very channel (the-host-strip-reuses-presence.test.ts)',
  'app/admin/connection-logs/connection-logs-client.tsx': 'the admin log page itself, drawn once by its route',
  'app/vendor-dashboard/on-the-day/_components/live-reviews.tsx': 'the on-the-day page itself, drawn once by its route',
};

function sources(dir: string): string[] {
  return readdirSync(join(process.cwd(), dir), { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f))
    .map((f) => `${dir}/${f}`);
}

test('a channel that listens to rows carries its own name, or is only ever drawn once', () => {
  const listeners = ['app', 'lib', 'components']
    .flatMap(sources)
    .map((file) => ({ file, code: stripComments(readFileSync(join(process.cwd(), file), 'utf8')) }))
    .filter(({ code }) => /\.channel\(/.test(code) && /'postgres_changes'/.test(code));
  assert.ok(listeners.length >= 5, `found only ${listeners.length} — the scan has stopped seeing the code`);
  const shared = listeners.filter(({ file, code }) => !(file in ONLY_ONE) && !/\.channel\(`[^`]*\$\{instance\}`/.test(code)).map((l) => l.file);
  assert.deepEqual(shared, [], `two of these on one screen crash the page: ${shared.join(', ')}`);
  const stale = Object.keys(ONLY_ONE).filter((f) => !listeners.some((l) => l.file === f));
  assert.deepEqual(stale, [], `take these off ONLY_ONE, they no longer listen: ${stale.join(', ')}`);
});
