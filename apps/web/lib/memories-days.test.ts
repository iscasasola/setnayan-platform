/**
 * 📅 THE ONE ALBUM, BY DAY (owner 13 Dec 2026). Held: earliest day first (preparations before the event day), the
 * program's name on a day, nothing dropped, Manila day boundaries.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { ALBUM_NO_DATE, albumDayLabel, albumDays, manilaDayKey, programDayLabels } from './memories-days';

const NOW = Date.parse('2026-12-13T20:00:00+08:00');
type P = { id: string; takenAt: string | null };

test('days run earliest first; inside a day, earliest first; a shower and a wedding are ONE album', () => {
  const photos: P[] = [
    { id: 'wedding-late', takenAt: '2026-12-18T21:00:00+08:00' },
    { id: 'shower', takenAt: '2026-12-13T19:30:00+08:00' },
    { id: 'wedding-early', takenAt: '2026-12-18T10:00:00+08:00' },
    { id: 'old', takenAt: '2025-11-02T08:00:00+08:00' },
  ];
  const programByDay = programDayLabels([
    { label: 'Bridal shower', startAt: '2026-12-13T18:00:00+00:00', parentId: null },
    { label: 'Games', startAt: '2026-12-13T19:00:00+00:00', parentId: 'x' },
    { label: 'Ceremony', startAt: '2026-12-18T15:00:00+00:00', parentId: null },
    { label: 'Prep', startAt: '2026-12-18T08:00:00+00:00', parentId: null, skipped: true },
  ]);
  const days = albumDays(photos, (p) => p.takenAt, { programByDay, nowMs: NOW });
  assert.deepEqual(days.map((d) => d.label), ['2 Nov 2025', '13 Dec · Bridal shower', '18 Dec · Ceremony']);
  assert.deepEqual(days[2]!.items.map((p) => p.id), ['wedding-early', 'wedding-late']);
});

test('a photo with no readable date is never dropped — it waits in one last section', () => {
  const days = albumDays<P>([{ id: 'a', takenAt: null }, { id: 'b', takenAt: 'not a date' }, { id: 'c', takenAt: '2026-12-18T10:00:00+08:00' }], (p) => p.takenAt, { nowMs: NOW });
  assert.equal(days.length, 2);
  assert.equal(days[1]!.label, ALBUM_NO_DATE);
  assert.deepEqual(days[1]!.items.map((p) => p.id), ['a', 'b']);
  assert.equal(days.flatMap((d) => d.items).length, 3);
});

test('🪤 the day is MANILA: 07:00 on the 18th in Manila is the 17th in UTC, and still the 18th here', () => {
  assert.equal(manilaDayKey('2026-12-17T23:00:00Z'), '2026-12-18');
  assert.equal(manilaDayKey('2026-12-18T15:59:59Z'), '2026-12-18');
  assert.equal(manilaDayKey('2026-12-18T16:00:00Z'), '2026-12-19');
});

test('a day with no program item says its date alone', () => {
  assert.equal(albumDayLabel('2026-12-16', { '2026-12-13': 'Bridal shower' }, NOW), '16 Dec');
});

test('wiring: the Memories gallery groups through the one reader, and the server hands it the program', () => {
  const gallery = readFileSync(join(process.cwd(), 'app/_components/memories/event-memories-gallery.tsx'), 'utf8');
  assert.match(gallery, /albumDays\(/);
  assert.match(gallery, /data-memories-day=/);
  const server = readFileSync(join(process.cwd(), 'lib/event-memories.server.ts'), 'utf8');
  assert.match(server, /programByDay: programDayLabels\(/);
  const page = readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/memories/page.tsx'), 'utf8');
  assert.match(page, /programByDay=\{read\.programByDay\}/);
});
