import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HUB_TOOLS_SEED, HUB_TOOL_RECORDS, SEED_NAME_OF_RENAMED, seedFor, suggestedHubTools } from './hub-tools';

/** A category keeps its approved starting set after it was renamed. */
const NO_SET_OF_ITS_OWN = ['Ceremony Essentials', 'Shoes'];
/** The groups above the categories: nobody is booked for one. */
const GROUPS = ['Venues & Simbahan', 'Catering & Cakes', 'Coordinators', 'Gowns, Barong & HMUA', 'Styling, Flowers & Lights', 'Hosts, Music & Program', 'Booths, Food Carts & Bars', 'Invitations & Prints', 'Bridal Cars & Transport', 'Funeral & Memorial'];

test('1 · every new name leads to a seed row that exists, and no seed row is left behind', () => {
  const seeds = new Set(HUB_TOOLS_SEED.map((r) => r.category));
  for (const [now, seed] of Object.entries(SEED_NAME_OF_RENAMED)) {
    assert.ok(seeds.has(seed), `${now} → ${seed}`);
    assert.deepEqual([seedFor(now).matched, seedFor(now).row.category], [true, seed]);
  }
});

test('2 · every category name the renaming wrote finds its set', () => {
  const sql = readFileSync('../../supabase/migrations/20271350082350_taxonomy_ph_t1_category_merges.sql', 'utf8') + readFileSync('../../supabase/migrations/20271349668764_taxonomy_ph_t1.sql', 'utf8');
  const names = [...sql.matchAll(/UPDATE public\.service_categories SET label_en = '((?:[^']|'')+)'/g)].map((m) => m[1]!.replaceAll("''", "'"));
  assert.ok(names.length > 20, `read ${names.length} names`);
  assert.deepEqual([...new Set(names)].filter((n) => !seedFor(n).matched && ![...NO_SET_OF_ITS_OWN, ...GROUPS].includes(n)), []);
});

test('3 · a host and a band start with their own tools, not with a drop-off list', () => {
  const start = (id: string, label: string) => suggestedHubTools({ categories: [{ id, label }], settings: [], switches: [], library: HUB_TOOL_RECORDS });
  const host = start('host_mc', 'Host');
  assert.ok(host.has('entourage') && host.has('run_of_show') && !host.has('delivery_and_drop_off'));
  const band = start('live_band', 'Live Band & Singers');
  assert.ok(band.has('set_list') && band.has('march_cue_sheet') && !band.has('delivery_and_drop_off'));
});
