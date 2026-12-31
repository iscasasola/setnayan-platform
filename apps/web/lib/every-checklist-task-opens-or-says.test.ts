/**
 * every-checklist-task-opens-or-says.test.ts — EVERY TASK OPENS ITS PLACE, OR SAYS WHAT TO DO.
 *
 * Owner, 9 Dec 2026: *"The checklist tasks to do must jump to their task inside the events dashboard or have a note on
 * what to do for that task."*
 *
 * What this file pins, for every task key any event can be seeded with (the wedding template, every per-type
 * template, the typeless fallback, and the suggestions drawn from what the host told us):
 *   1. It has a door (`CHECKLIST_TASK_DOORS`) or a note (`CHECKLIST_TASK_NOTES`) — exactly one.
 *   2. A door opens a page that exists (a `page.tsx` under `app/dashboard/[eventId]/`), never a forwarding one.
 *   3. A door's section is real: a supplier category Find can open, a Paperwork card, a sponsor tier, a Budget list, a
 *      Schedule view, a Guests view or filter, an Event details field.
 *   4. A note is one short plain line: no price, no "vendor".
 *   5. The row draws the note under the task (no extra screen), and the desktop pane carries it.
 * Neither map keeps a key no template seeds (a stale row would hide a renamed task).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CHECKLIST_TEMPLATE,
  CHECKLIST_TASK_DOORS,
  CHECKLIST_TASK_NOTES,
  checklistItemHref,
  checklistItemNote,
} from './checklist';
import { EVENT_TYPE_CHECKLIST_DEFS, GENERIC_EVENT_CHECKLIST_DEF } from './checklist-event-type-defs';
import { ADMIN_ONLY_TILES, MERGED_TILES, WEDDING_TILE_ORDER } from './taxonomy';
import { DOCUMENT_META } from './paperwork';
import { SECONDARY_TIERS } from './event-sponsors';
import { GUESTS_VIEWS } from './guests-views';
import { isEventSettingsRow } from './people-with-access-href';
import { taskItemsFrom } from './preparation';
import { planningStepsOf } from './planning-step';
import type { ChecklistItemRow } from './checklist';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..');
const EVENT_APP = join(WEB, 'app/dashboard/[eventId]');
const read = (p: string) => readFileSync(p, 'utf8');

/** Every key a seeder can write — the templates, plus the suggestion keys read from their one source. */
function allTaskKeys(): string[] {
  const keys = new Set<string>();
  for (const t of CHECKLIST_TEMPLATE) keys.add(t.key);
  for (const def of [...Object.values(EVENT_TYPE_CHECKLIST_DEFS), GENERIC_EVENT_CHECKLIST_DEF]) {
    for (const t of def.template) keys.add(t.key);
  }
  const specialty = read(join(HERE, 'onboarding/specialty-recommendations.ts'));
  for (const m of specialty.matchAll(/\bkey:\s*'([a-z0-9_]+)'/g)) keys.add(m[1]!);
  return [...keys].sort();
}

const KEYS = allTaskKeys();
const E = 'evt';

test('the key list is read (every template and the suggestions are seen)', () => {
  assert.ok(KEYS.includes('book_caterer'), 'the wedding template');
  assert.ok(KEYS.includes('debut_court'), 'a per-type template');
  assert.ok(KEYS.includes('fun_funeral_home'), 'the wake template');
  assert.ok(KEYS.includes('reveal_book_supplier'), 'the suggestions');
  assert.ok(KEYS.length > 150, `only ${KEYS.length} keys read`);
});

test('every task has a door or a note — exactly one', () => {
  const neither = KEYS.filter((k) => !CHECKLIST_TASK_DOORS[k] && !CHECKLIST_TASK_NOTES[k]);
  const both = KEYS.filter((k) => CHECKLIST_TASK_DOORS[k] && CHECKLIST_TASK_NOTES[k]);
  assert.deepEqual(neither, [], `tasks with neither a door nor a note: ${neither.join(', ')}`);
  assert.deepEqual(both, [], `tasks with both (the note would never show): ${both.join(', ')}`);
  for (const k of KEYS) {
    assert.ok(checklistItemHref(E, k) !== null || checklistItemNote(k) !== null, k);
  }
});

test('neither map keeps a key no template seeds', () => {
  const known = new Set(KEYS);
  const stale = [...Object.keys(CHECKLIST_TASK_DOORS), ...Object.keys(CHECKLIST_TASK_NOTES)].filter((k) => !known.has(k));
  assert.deepEqual(stale, []);
});

/** `/dashboard/evt/<rest>` → the page file it must reach. `[row]`-style segments match a dynamic folder. */
function pageFileFor(path: string): string | null {
  const rest = path.replace(`/dashboard/${E}`, '').replace(/^\//, '');
  let dir = EVENT_APP;
  for (const seg of rest ? rest.split('/') : []) {
    const exact = join(dir, seg);
    if (existsSync(exact)) {
      dir = exact;
      continue;
    }
    const dyn = ['[row]', '[id]', '[vendorId]'].map((d) => join(dir, d)).find((d) => existsSync(d));
    if (!dyn) return null;
    dir = dyn;
  }
  const page = join(dir, 'page.tsx');
  return existsSync(page) ? page : null;
}

const VALID_TILES = new Set<string>(WEDDING_TILE_ORDER.filter((t) => !ADMIN_ONLY_TILES.has(t) && !(t in MERGED_TILES)));
const PAPER_DOCS = new Set(Object.keys(DOCUMENT_META));
const SPONSOR_TIERS = new Set<string>(['principal', ...SECONDARY_TIERS]);

test('every door opens a page that exists, at a section that exists', () => {
  for (const key of Object.keys(CHECKLIST_TASK_DOORS)) {
    const href = checklistItemHref(E, key)!;
    assert.ok(href.startsWith(`/dashboard/${E}`), `${key}: ${href} leaves the event`);
    const url = new URL(href, 'https://setnayan.com');
    const page = pageFileFor(url.pathname);
    assert.ok(page, `${key}: ${url.pathname} has no page.tsx`);
    // A page that only forwards is not the place (bare /seating forwards to Guests' seat view).
    assert.doesNotMatch(read(page!), /^\s*if \(!inMaker\) redirect\(/m, `${key}: ${url.pathname} only forwards`);

    const q = url.searchParams;
    const hash = url.hash.replace(/^#/, '');
    if (url.pathname.endsWith('/vendors') && q.get('open')) {
      assert.ok(VALID_TILES.has(q.get('open')!), `${key}: Find cannot open the category "${q.get('open')}"`);
    }
    if (url.pathname.endsWith('/vendors') && q.get('tab')) {
      assert.ok(['shortlist', 'budget'].includes(q.get('tab')!), `${key}: tab ${q.get('tab')}`);
    }
    if (url.pathname.endsWith('/paperwork') && hash) {
      assert.ok(hash.startsWith('doc-') && PAPER_DOCS.has(hash.slice(4)), `${key}: no Paperwork card #${hash}`);
    }
    if (url.pathname.endsWith('/sponsors')) {
      assert.ok(hash.startsWith('tier-') && SPONSOR_TIERS.has(hash.slice(5)), `${key}: no sponsor tier #${hash}`);
    }
    if (url.pathname.endsWith('/budget') && hash) {
      assert.match(read(join(EVENT_APP, 'budget/_components/budget-screen.tsx')), new RegExp(`id="${hash}"`), `${key}: #${hash}`);
    }
    if (url.pathname.endsWith('/schedule')) {
      // Bare /schedule opens Planning Stage — this very checklist. A task must open the day itself.
      assert.equal(q.get('view'), 'event-day', `${key}: ${href} would open the checklist again`);
    }
    if (url.pathname.endsWith('/guests')) {
      if (q.get('gview')) assert.ok((GUESTS_VIEWS as readonly string[]).includes(q.get('gview')!), `${key}: gview`);
      if (q.get('gshow')) assert.ok(['attending', 'declined', 'none', 'toinvite', 'maybe'].includes(q.get('gshow')!), `${key}: gshow`);
    }
    // The record sends a couple on to Home's Event Settings, landed on no row: a task opens the sheet's row itself.
    assert.ok(!url.pathname.includes('/details/field/'), `${key}: ${href} bounces a couple to Event Settings`);
    if (url.pathname === `/dashboard/${E}` && q.get('settings')) {
      assert.ok(isEventSettingsRow(q.get('row')), `${key}: Event Settings has no row "${q.get('row')}"`);
    }
  }
});

test('the Paperwork cards wear the anchor the doors use', () => {
  assert.match(read(join(EVENT_APP, 'paperwork/page.tsx')), /<li key=\{docType\} id=\{paperworkDocAnchor\(docType\)\}/);
  // The Documents page opens the same card: it named an id no card has, and landed at the top (walk, 31 Dec 2026).
  assert.match(read(join(EVENT_APP, 'documents/page.tsx')), /paperwork#\$\{paperworkDocAnchor\(row\.document_type\)\}/);
  // And each card brings itself up: the browser's own jump misses a card that is drawn after it (walk, 31 Dec 2026).
  const cards = read(join(EVENT_APP, 'paperwork/page.tsx'));
  assert.equal(cards.match(/<LandsAtHash id=\{paperworkDocAnchor\(/g)?.length, cards.match(/ id=\{paperworkDocAnchor\([^>]*className="scroll-mt-24"/g)?.length);
  assert.match(cards, /<LandsAtHash id=\{paperworkDocAnchor\(docType\)\}/);
});

test('every note is one short plain line', () => {
  for (const [key, note] of Object.entries(CHECKLIST_TASK_NOTES)) {
    assert.ok(note.trim().length > 0, key);
    assert.ok(note.length <= 110, `${key}: ${note.length} characters — keep it to one line on a phone`);
    assert.doesNotMatch(note, /₱|\bPHP\b|\bfree\b|\bvendor/i, `${key}: no price, no promise, say supplier`);
    assert.match(note, /[.?]$/, `${key}: a sentence`);
  }
});

const ROW = (template_key: string | null): ChecklistItemRow => ({
  item_id: `i-${template_key ?? 'own'}`,
  public_id: 'p',
  event_id: E,
  template_key,
  title: 't',
  category: 'logistics',
  due_offset_days: 10,
  status: 'pending',
  sort_order: 1,
  completed_at: null,
  created_at: '2026-01-01T00:00:00Z',
});

test('the Planning Stage row carries the door or the note; the pane carries the note', () => {
  const items = taskItemsFrom([ROW('write_vows'), ROW('book_caterer'), ROW(null)], {
    eventId: E,
    event: { event_type: 'wedding', event_date: '2027-06-01' },
    now: new Date('2026-12-09T00:00:00Z'),
  });
  const [vows, caterer, own] = items;
  assert.equal(vows!.href, undefined);
  assert.equal(vows!.note, CHECKLIST_TASK_NOTES.write_vows);
  assert.match(caterer!.href ?? '', /open=catering/);
  assert.equal(caterer!.note, undefined);
  assert.equal(own!.href, undefined, 'a host-added task is the host’s own words');
  assert.equal(own!.note, undefined);
  const steps = planningStepsOf(items);
  assert.equal(steps[0]!.note, CHECKLIST_TASK_NOTES.write_vows);
  assert.equal(steps[1]!.note, null);
});

test('the row draws the note under the title, in full, with no extra screen', () => {
  const agenda = read(join(EVENT_APP, 'schedule/_components/preparation-agenda.tsx'));
  assert.match(agenda, /\{item\.note && !item\.href \? \(\s*<p className="text-xs text-ink\/70" data-plan-task-note="">\{item\.note\}<\/p>/);
  const pane = read(join(EVENT_APP, 'schedule/_components/planning-step-pane.tsx'));
  assert.match(pane, /\{step\.note \? \(\s*<FormRow name="What to do" data="step-note">/);
});
