import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENDED_STATES, RELEASED_ANSWERS } from './booked-by-payment';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '../../../supabase/migrations');
const FN = 'FUNCTION public.event_vendor_booked_by_payment_catch_up()';

/** The newest text of the function that books a joined supplier by a logged payment. */
function newest(): string {
  const file = readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort().filter((f) => readFileSync(join(DIR, f), 'utf8').includes(`CREATE OR REPLACE ${FN}`)).at(-1);
  assert.ok(file, 'the function is in no migration');
  const sql = readFileSync(join(DIR, file), 'utf8');
  const from = sql.lastIndexOf(`CREATE OR REPLACE ${FN}`);
  return sql.slice(from, sql.indexOf('$$;', from)).replace(/--.*$/gm, '');
}
const words = (sql: string, table: string, column: string) => {
  const list = new RegExp(`FROM public\\.${table} (\\w)\\s+WHERE \\1\\.event_vendor_id = ev\\.vendor_id\\s+AND \\1\\.${column} IN \\(([^)]*)\\)`).exec(sql)?.[2];
  assert.ok(list, `the function does not read what ended a booking from ${table}`);
  return list.split(',').map((w) => w.trim().replaceAll("'", '')).sort();
};

test('the app and the database say with the same words that a booking ended', () => {
  const sql = newest();
  assert.deepEqual(words(sql, 'booking_end_asks', 'state'), [...ENDED_STATES].sort());
  assert.deepEqual(words(sql, 'event_date_change_answers', 'answer'), [...RELEASED_ANSWERS].sort());
});
