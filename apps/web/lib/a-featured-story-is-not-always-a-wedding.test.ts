/**
 * THE STORY SHELF REFUSES NO EVENT TYPE — SO NOTHING ABOUT IT MAY SAY "WEDDING".
 *
 * `EDITORIAL_EXCLUDED_EVENT_TYPES` is deliberately EMPTY on the owner's
 * 2026-08-15 ruling ("all sixteen kinds"), the five `.eq('event_type','wedding')`
 * filters that once scoped the shelf were removed with it, and the publish gate
 * now asks `editorialAllowsEventType`, which admits every kind. Three surfaces
 * had not caught up:
 *
 *  · the OG/share card for a published story said `A wedding in ${city}` — the
 *    Facebook and Pinterest unfurl for EVERY public event page, and the 1080×1920
 *    file the host downloads to post. `data.eventType` sat on the same object,
 *    seven lines from `venueCity` in the loader, unread;
 *  · the credited-supplier email said "…'s wedding, which you worked on" and
 *    "a featured wedding is a great proof point", to a caterer who had worked
 *    a wake;
 *  · the host's own in-app notice was titled "Your wedding is featured".
 *
 * ── WHY THIS GUARD READS SOURCE ─────────────────────────────────────────────
 * All three live behind `server-only` modules or a route that needs a database,
 * so none can be called from a unit test. That makes a source guard the only
 * one available — and a weak one by nature, so every rule here has a FLOOR: it
 * must first FIND the thing it is about, and fails if it cannot. A scan that
 * silently stops matching reports a clean pass, which is the failure this repo
 * keeps paying for.
 *
 * 🔑 COMMENTS ARE STRIPPED BEFORE MATCHING. Each of these files now carries a
 * paragraph naming the wedding string it removed; a raw-source guard finds the
 * word inside the sentence announcing its own removal and reports the defect it
 * just fixed.
 *
 * 🛡 EVERY ASSERTION MUTATION-CHECKED, occurrence count printed before → after.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = resolve(HERE, '..');

/** Strip comments — not cosmetic, see the docblock. */
const code = (src: string): string =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, '');

const read = (rel: string) => code(readFileSync(join(WEB, rel), 'utf8'));

const OG_ROUTE = 'app/api/og/realstory-slug/[slug]/route.ts';
const EMAILS = 'lib/vendor-email-triggers.ts';
const ACTIONS = 'app/admin/real-stories/actions.ts';

/** Plurals included — a sibling guard spelt these singular and went blind. */
const WEDDING_WORD = /\b(weddings?|brides?|grooms?)\b/i;

/* ══════════════════════════════════════════════════════════════════════════
   1 · THE SHARE CARD
   ══════════════════════════════════════════════════════════════════════════ */

test('the story share card derives its descriptor from the event type', () => {
  const src = read(OG_ROUTE);

  // FLOOR — find the descriptor before judging it.
  const hasDescriptor = /const descriptor\s*=/.test(src);
  assert.ok(
    hasDescriptor,
    `no \`descriptor\` assignment found in ${OG_ROUTE}. This rule is about that ` +
      'one string; if it has moved, follow it — do not delete the rule.',
  );

  assert.ok(
    /eventWordsFor\(\s*data\.eventType\s*\)/.test(src),
    'the descriptor must be built from the event\'s OWN word. `data.eventType` ' +
      'is on the same object as `venueCity` and was ignored, so a published ' +
      'wake unfurled as "A wedding in Cebu".',
  );

  const bad = [...src.matchAll(/`A wedding in |A wedding in \$\{/g)];
  assert.equal(
    bad.length,
    0,
    'a hardcoded "A wedding in …" descriptor is back on the share card.',
  );
});

test('the share card article is a call, not a letter typed in front of the noun', () => {
  const src = read(OG_ROUTE);

  // 🪤 THE FIRST VERSION OF THIS RULE WAS DECORATION, and the mutation run said
  // so: it asked whether the FILE contained `articleFor(` anywhere. Deleting
  // the import left the call site standing and it stayed GREEN — and the
  // reverse, replacing the call site with a typed "A" while the import sat
  // unused, would have passed just as happily. A file-level count cannot say
  // which EXPRESSION still uses a thing.
  const start = src.indexOf('const descriptor');
  assert.ok(start > 0, `no \`descriptor\` assignment found in ${OG_ROUTE}.`);
  const stmt = src.slice(start, src.indexOf(';', start));
  assert.ok(
    stmt.length > 40,
    `the descriptor statement sliced to ${stmt.length} chars — a rule that ` +
      'scans almost nothing passes forever.',
  );

  assert.ok(
    /articleFor\(/.test(stmt),
    'the noun is resolved at runtime now, so its article must be resolved in ' +
      'the SAME expression — otherwise the card reads "A anniversary in Cebu". ' +
      'This repo has already shipped "a event" and "a anniversary" from exactly ' +
      `this shape. Descriptor is currently:\n${stmt}`,
  );
});

/* ══════════════════════════════════════════════════════════════════════════
   2 · THE CREDITED-SUPPLIER EMAIL
   ══════════════════════════════════════════════════════════════════════════ */

/** The body of `sendVendorFeaturedInStoryEmail`, sliced from its own source. */
function featuredEmailBody(): string {
  const src = read(EMAILS);
  const start = src.indexOf('export async function sendVendorFeaturedInStoryEmail');
  assert.ok(start > 0, `sendVendorFeaturedInStoryEmail not found in ${EMAILS}`);
  // To the next top-level export — the function's own extent.
  const rest = src.slice(start + 10);
  const end = rest.indexOf('\nexport ');
  return end > 0 ? rest.slice(0, end) : rest;
}

test('the featured-supplier email takes the event word and speaks it', () => {
  const body = featuredEmailBody();

  // FLOOR — the slice must actually contain the email, not an empty string.
  assert.ok(
    body.includes('sendEmail(') && body.length > 300,
    `the sliced function body looks wrong (${body.length} chars). A rule that ` +
      'scans an empty string passes forever.',
  );

  assert.ok(
    /eventWord\s*:\s*string/.test(body),
    'the function must RECEIVE the event word. It had no type in scope at all — ' +
      'only a vendor id, a URL and a display label — which is why it guessed.',
  );

  const offenders = body
    .split('\n')
    .map((l, i) => ({ l: l.trim(), i: i + 1 }))
    .filter(({ l }) => WEDDING_WORD.test(l));
  assert.deepEqual(
    offenders.map((o) => `${o.i}: ${o.l.slice(0, 90)}`),
    [],
    'the credited-supplier email says "wedding" again. The shelf it links to ' +
      'refuses no event type, and this email carried the last two occurrences ' +
      'of "Real Wedding Stories" left in the product.',
  );
});

test('the shelf is called Stories in this email, as it is everywhere else', () => {
  const body = featuredEmailBody();
  assert.ok(
    !/Real Wedding Stor/i.test(body),
    'the page title, its OG cards, the couple opt-in panel and the host\'s own ' +
      'notification all say "Stories". This email must not be the one place ' +
      'still saying "Real Wedding Stories".',
  );
  assert.ok(
    /Setnayan's Stories|Setnayan Story/.test(body),
    'FLOOR: the email should still name the shelf. If it no longer does, this ' +
      'rule is checking nothing.',
  );
});

/* ══════════════════════════════════════════════════════════════════════════
   3 · THE HOST'S OWN NOTICE
   ══════════════════════════════════════════════════════════════════════════ */

test("the host's featured notice is titled with their own event word", () => {
  const src = read(ACTIONS);

  const titles = [...src.matchAll(/title:\s*[`'"]([^`'"]*featured on Stories[^`'"]*)[`'"]/g)];
  assert.ok(
    titles.length > 0,
    'FLOOR: no "featured on Stories" notification title found in ' +
      `${ACTIONS}. Follow it rather than deleting this rule.`,
  );
  for (const [, title] of titles) {
    assert.ok(
      !WEDDING_WORD.test(title!),
      `the host's notice is titled "${title}" for every kind of event, on a ` +
        'shelf that refuses none of them.',
    );
    assert.ok(
      title!.includes('${eventWord}'),
      `"${title}" does not interpolate the event's own word.`,
    );
  }
});

test('the feature action resolves the event word once, from a read it already made', () => {
  const src = read(ACTIONS);
  assert.ok(
    /eventWordsFor\(/.test(src),
    'the action must resolve the event word — both messages it sends named a ' +
      'wedding.',
  );
  assert.ok(
    /select\('slug, showcase_featured_at, event_type'\)/.test(src),
    'the type should come from the read that was ALREADY happening rather than ' +
      'a second query. If that select has changed shape, follow it.',
  );
});
