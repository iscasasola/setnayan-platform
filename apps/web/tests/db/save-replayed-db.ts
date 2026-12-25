/**
 * Build the test database ONCE, for real, and save it for the db test files of this run.
 * `test:db:ci` runs this first; see BUILD ONCE, COPY PER TEST FILE in ./replay-migrations.ts.
 * A migration that cannot apply throws here, so the run is red before any test starts.
 */
import { saveReplayedDb } from './replay-migrations';

const file = process.argv[2];
if (!file) throw new Error('usage: tsx tests/db/save-replayed-db.ts <file>');

const started = Date.now();
saveReplayedDb(file).then(
  () => console.log(`built the test database from every migration in ${Math.round((Date.now() - started) / 1000)} s → ${file}`),
  (error: unknown) => {
    console.error(error);
    process.exit(1);
  },
);
