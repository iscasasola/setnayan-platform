/**
 * THE WORDING LOCK, ENFORCED ON EVERY ROW.
 *
 * Owner, 2026-08-10: the story challenges must be "fun to share but still
 * memorable and safe enough to share". That was a ruling about 20 prompts. The
 * pool is now 631, so it can no longer be held by a person reading them.
 *
 * 🔒 "SAFE ENOUGH TO SHARE" IS A CONSTRAINT ON THE WORDING, NOT A DISCLAIMER.
 * The capture route's blocklist stops DARES. It does not stop tactlessness, and
 * an answer that embarrasses somebody in front of both families is unsafe
 * though every word passes. These tests are the half a runtime blocklist cannot
 * do: they read the prompts at build time and refuse the shapes that produce
 * those answers.
 *
 * ⚠ THIS FILE PROVES NOTHING ABOUT TASTE. A prompt can clear every check here
 * and still be a bad question. The banned list is a floor under the wording,
 * not a substitute for reading them.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  CHALLENGE_POOL,
  CHALLENGE_POOL_FLOOR,
  slugifyTitle,
  fitsEventType,
  ID_BLOCKS,
  RETITLED_SLUGS,
} from './papic-challenge-pool';
import { CATEGORY_LABELS, CATEGORY_ORDER } from './papic-challenge-categories';
import { emitChallengeSeedSql } from './papic-challenge-sql';

// ── The owner's number ─────────────────────────────────────────────────────

test('the pool is over five hundred challenges', () => {
  assert.ok(
    CHALLENGE_POOL.length > CHALLENGE_POOL_FLOOR,
    `${CHALLENGE_POOL.length} challenges; the owner asked for over ${CHALLENGE_POOL_FLOOR}`,
  );
});

test('both halves of "photos or videos combined" are real', () => {
  const photos = CHALLENGE_POOL.filter((r) => r.captureKind === 'photo').length;
  const videos = CHALLENGE_POOL.filter((r) => r.captureKind !== 'photo').length;
  // Not a ratio anybody ruled on — a floor against a pool that drifts into one
  // medium. A guest who cannot hold a camera steady still has 300 photo options.
  assert.ok(photos > 200, `only ${photos} photo challenges`);
  assert.ok(videos > 200, `only ${videos} video challenges`);
});

// ── Identity: nothing may collide, nothing may silently renumber ───────────

test('every library id, slug, title and prompt is unique', () => {
  for (const key of ['libraryId', 'slug', 'title', 'prompt'] as const) {
    const seen = new Map<unknown, string>();
    for (const row of CHALLENGE_POOL) {
      const v = row[key];
      assert.ok(
        !seen.has(v),
        `duplicate ${key}: ${String(v)} — ${row.slug} collides with ${seen.get(v)}`,
      );
      seen.set(v, row.slug);
    }
  }
});

test('a slug is derived from its title and stays derived', () => {
  // Catches the case where somebody edits a title and the slug quietly follows
  // it — which is fine for a row nobody has picked and a live-board re-point for
  // a row somebody has. The 60 shipped rows carry explicit slugs from
  // production and are exempt by construction: their ids are below 100.
  //
  // ⚠ THE 2026-12-05 COPY PASS RETITLED ROWS THAT HAD ALREADY SHIPPED. Those
  // keep their OLD slug on purpose (a slug is what boards and picks point at),
  // and each is listed in RETITLED_SLUGS. The list is held in both directions:
  // an unlisted mismatch fails, and so does a listed row that now matches.
  for (const row of CHALLENGE_POOL) {
    if (row.libraryId < ID_BLOCKS.selfie!) continue;
    const derived = slugifyTitle(row.title);
    if (RETITLED_SLUGS.has(row.slug)) {
      assert.notEqual(row.slug, derived, `${row.slug} is listed in RETITLED_SLUGS but matches its title`);
      continue;
    }
    assert.equal(row.slug, derived, `${row.slug} is not the slug of "${row.title}"`);
  }
  const slugs = new Set(CHALLENGE_POOL.map((r) => r.slug));
  for (const s of RETITLED_SLUGS) assert.ok(slugs.has(s), `RETITLED_SLUGS names "${s}", which is not in the pool`);
});

test('priority_rank is unique and inside 1..20 — a rank is a board POSITION', () => {
  // Two rows claiming one position turns a guarantee into a coin flip: the
  // board's ORDER BY would break the tie by library_id and the couple would
  // have no way to know why.
  const ranks = new Map<number, string>();
  for (const row of CHALLENGE_POOL) {
    if (row.priorityRank === null) continue;
    assert.ok(row.priorityRank >= 1 && row.priorityRank <= 20, `${row.slug}: rank out of range`);
    assert.ok(!ranks.has(row.priorityRank), `rank ${row.priorityRank} claimed twice`);
    ranks.set(row.priorityRank, row.slug);
  }
});

test('the new rows all sit above library_id 99, and only the any-event ten are ranked', () => {
  // ⚠ THE SECOND HALF OF THIS ASSERTION WAS "none is ranked", AND IT EXPIRED THE
  // SAME DAY. It was right while the board was 20 and every rank was a wedding
  // row: new rows had to stay unranked or a couple mid-planning would silently
  // get a different board. Then the owner moved the board to 10, and ranks 1-10
  // — all wedding-scoped — meant a birthday got NO ranked row at all and fell
  // back to whatever had the lowest ids: ten selfies in a row.
  //
  // 🔑 RANKS 11-20 COST NO NEW MECHANISM. A wedding takes 1-10 and never reaches
  // them. A birthday filters every wedding row out, so 11-20 become its LOWEST
  // SURVIVING ranks and the existing ORDER BY places them first. One ordering,
  // two audiences.
  for (const row of CHALLENGE_POOL) {
    if (row.libraryId <= 60) continue;
    assert.ok(row.libraryId >= 100, `${row.slug} sits in the shipped id range`);
    if (row.priorityRank !== null) {
      assert.ok(
        row.priorityRank >= 11,
        `${row.slug} holds rank ${row.priorityRank} — ranks 1-10 belong to the wedding ten`,
      );
      assert.equal(row.eventTypes, null, `${row.slug} is ranked for ANY event but is scoped`);
    }
  }
});

test('a wedding and a birthday each get a full, curated ten', () => {
  // 🔒 THE GUARD THAT WOULD HAVE CAUGHT THE EMPTY COLUMN. Halving the board
  // without re-ranking placed zero stories and zero greetings by default, which
  // would have left the couple's story column permanently empty — the failure
  // the re-rank exists to prevent, asserted rather than remembered.
  const forWedding = CHALLENGE_POOL
    .filter((r) => r.priorityRank !== null && fitsEventType(r, 'wedding'))
    .sort((a, b) => a.priorityRank! - b.priorityRank!)
    .slice(0, 10);
  const forBirthday = CHALLENGE_POOL
    .filter((r) => r.priorityRank !== null && fitsEventType(r, 'birthday'))
    .sort((a, b) => a.priorityRank! - b.priorityRank!)
    .slice(0, 10);

  for (const [type, board] of [['wedding', forWedding], ['birthday', forBirthday]] as const) {
    assert.equal(board.length, 10, `${type} has no full ranked ten`);
    const speaking = board.filter(
      (r) => r.category === 'stories' || r.category === 'stories_couple' || r.category === 'greeting',
    ).length;
    assert.ok(
      speaking >= 2,
      `${type}'s default ten has ${speaking} challenges anybody SPEAKS into — the story ` +
        `column is fed by those, and a board without them leaves it empty`,
    );
    const doing = board.length - speaking;
    assert.ok(doing >= 4, `${type}'s default ten is ${doing} doing-challenges; it reads as an interview`);
  }
});

test('the prompt fits the column', () => {
  for (const row of CHALLENGE_POOL) {
    assert.ok(row.prompt.length >= 1 && row.prompt.length <= 280, `${row.slug}: ${row.prompt.length} chars`);
  }
});

// ── A tile and a banner (owner, 2026-12-05) ────────────────────────────────
//
// The board is tiles that show only the TITLE; the PROMPT shows only on the
// live camera banner; the camera locks to the row's own clip length and shows
// it. These are the four guards that direction needs.

/** Each token at the LONGEST thing it can resolve to, per the pool header. */
const TOKEN_WORST_CASE: Record<string, number> = {
  '{host}': 20,
  '{who}': 20,
  '{hosts}': 24,
  '{event}': 15,
};

test('a title fits a tile: at most 30 characters', () => {
  for (const row of CHALLENGE_POOL) {
    assert.ok(row.title.length >= 1 && row.title.length <= 30,
      `${row.slug}: title "${row.title}" is ${row.title.length} chars; a tile holds 30`);
  }
});

test('a prompt fits the banner: at most 90 characters with every token at its longest', () => {
  for (const row of CHALLENGE_POOL) {
    const worst = row.prompt.replace(/\{(host|hosts|who|event)\}/g, (t) => 'x'.repeat(TOKEN_WORST_CASE[t]!));
    assert.ok(worst.length <= 90,
      `${row.slug}: prompt is ${worst.length} chars at worst-case token length; the banner holds 90: ${row.prompt}`);
  }
});

test('every clip has a length of 5 or 10 seconds, and a photo has none', () => {
  for (const row of CHALLENGE_POOL) {
    if (row.captureKind === 'clip') {
      assert.ok(row.clipSeconds === 5 || row.clipSeconds === 10, `${row.slug} is a clip with no length`);
    } else {
      assert.equal(row.clipSeconds, null, `${row.slug} is a ${row.captureKind} and carries a clip length`);
    }
  }
});

test('no prompt states a length in seconds — the camera shows it', () => {
  // ⛔ This replaces the retired rule "every clip that asks a guest to speak
  // names the ten seconds" (owner, 2026-12-05). The live camera is locked to
  // the row's clipSeconds and shows it; a sentence that also says a length is
  // a second answer that can disagree (a "ten seconds" prompt on a 5 s clip).
  const STATES_LENGTH =
    /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty)[\s-]+seconds?\b|\b\d+\s?(s|secs?)\b/i;
  for (const row of CHALLENGE_POOL) {
    assert.ok(!STATES_LENGTH.test(row.prompt), `${row.slug} states a length: ${row.prompt}`);
  }
});

// ── The wording lock ───────────────────────────────────────────────────────

/**
 * Never point a camera-answer at these. Each one reliably produces the shape of
 * answer the owner ruled out: something that is fun to record and unkind to
 * play back in front of two families.
 */
const BANNED = [
  'wildest',
  'most embarrassing',
  'embarrassing',
  'secret',
  'never told',
  'worst dressed',
  'rate the',
  'rank the',
  'drunk',
  'your ex',
  'their ex',
  'how much did',
  'who is better',
  'who is funnier',
  'wears the trousers',
];

/**
 * STRICTER STILL, AND ONLY FOR THE CONFESSION BOX. These come from the shipped
 * `papic-story-challenges.db.test.ts`, which has held the story set since
 * 2026-08-10 — this file must never be the LOOSER of the two guards on the same
 * rows, or adding a story here would quietly pass a bar the older test then
 * fails in CI. They are scoped to the story categories on purpose: "Worst
 * Angle" is a fine photo challenge and a terrible question.
 */
const BANNED_IN_STORIES = [
  /\bembarrass/i, /\bwildest\b/i, /\bsecret/i, /\bnever told\b/i, /\bworst\b/i,
  /\bregret/i, /\bex[- ]/i, /\bcheat/i, /\bdirt\b/i, /\bconfess/i,
];

test('a story asks for nothing the older, stricter guard would refuse', () => {
  for (const row of CHALLENGE_POOL) {
    if (row.category !== 'stories' && row.category !== 'stories_couple') continue;
    for (const bad of BANNED_IN_STORIES) {
      assert.ok(!bad.test(row.prompt), `${row.slug} invites an unsafe answer (${bad}): ${row.prompt}`);
    }
    // A story is answered to camera. (It used to have to SAY "ten seconds"
    // too; retired 2026-12-05 — the locked camera shows the length.)
    assert.equal(row.captureKind, 'clip', `${row.slug} must be answered to camera`);
    assert.ok(row.clipSeconds !== null, `${row.slug} must carry a clip length`);
  }
});

test('no prompt asks for the answer nobody wants played back', () => {
  for (const row of CHALLENGE_POOL) {
    const lower = row.prompt.toLowerCase();
    for (const word of BANNED) {
      assert.ok(!lower.includes(word), `"${word}" in ${row.slug}: ${row.prompt}`);
    }
  }
});

// ── The tokens ─────────────────────────────────────────────────────────────

test('only the four known tokens appear', () => {
  for (const row of CHALLENGE_POOL) {
    for (const m of row.prompt.matchAll(/\{[a-z_]+\}/g)) {
      assert.ok(
        ['{who}', '{host}', '{hosts}', '{event}'].includes(m[0]),
        `unknown token ${m[0]} in ${row.slug} — nothing resolves it, so a guest reads it raw`,
      );
    }
  }
});

test('{who} only ever appears on a wedding-scoped row', () => {
  // {who} resolves from `guests.side`, whose values are bride · groom · both.
  // At a birthday it falls through to "the couple" and names two people who do
  // not exist.
  for (const row of CHALLENGE_POOL) {
    if (!row.prompt.includes('{who}')) continue;
    assert.deepEqual(row.eventTypes, ['wedding'], `${row.slug} carries {who} outside a wedding`);
  }
});

test('{host} is never the subject of a verb', () => {
  // 🔑 'the couple' takes a plural verb and 'the celebrant' a singular one, so
  // "{host} is dancing" is wrong for half the event types no matter which way it
  // is written. Only ever an OBJECT: "A photo with {host}" is right for all.
  for (const row of CHALLENGE_POOL) {
    assert.ok(
      !/\{hosts?\}\s+(is|are|has|have|was|were|does|do)\b/i.test(row.prompt),
      `${row.slug} makes {host} a subject: ${row.prompt}`,
    );
  }
});

test('no row mixes {who} with {host}', () => {
  for (const row of CHALLENGE_POOL) {
    assert.ok(
      !(row.prompt.includes('{who}') && /\{hosts?\}/.test(row.prompt)),
      `${row.slug} asks about a side AND the host in one sentence`,
    );
  }
});

// ── Scope ──────────────────────────────────────────────────────────────────

test('every event type Setnayan runs can fill a board', () => {
  // 20 slots. A type with fewer than 20 fitting challenges would produce a
  // short board and no error anywhere.
  const TYPES = [
    'wedding', 'birthday', 'debut', 'christening', 'gender_reveal', 'celebration',
    'travel', 'corporate', 'tournament', 'anniversary', 'graduation', 'reunion',
    'date', 'hangout', 'gala_night', 'simple_event',
  ];
  for (const type of TYPES) {
    const fits = CHALLENGE_POOL.filter((r) => fitsEventType(r, type)).length;
    assert.ok(fits >= 20, `only ${fits} challenges fit a ${type}; a board needs 20`);
  }
});

test('a wedding-only row is genuinely wedding-only', () => {
  const weddingOnly = CHALLENGE_POOL.filter(
    (r) => r.eventTypes?.length === 1 && r.eventTypes[0] === 'wedding',
  );
  assert.ok(weddingOnly.length > 50, 'the shipped sixty should all be wedding-scoped');
  for (const row of weddingOnly) {
    assert.equal(fitsEventType(row, 'birthday'), false, `${row.slug} leaks into a birthday`);
  }
});

test('every scoped row names a real event type', () => {
  const KNOWN = new Set([
    'wedding', 'birthday', 'debut', 'christening', 'gender_reveal', 'celebration',
    'travel', 'corporate', 'tournament', 'anniversary', 'graduation', 'reunion',
    'date', 'hangout', 'gala_night', 'simple_event',
  ]);
  for (const row of CHALLENGE_POOL) {
    for (const t of row.eventTypes ?? []) {
      // A typo here does not error — it produces a row that fits NO event and is
      // therefore invisible forever. Same shape as a library row with no rank.
      assert.ok(KNOWN.has(t), `${row.slug} is scoped to "${t}", which is not an event type`);
    }
  }
});

// ── Categories ─────────────────────────────────────────────────────────────

test('every category is used, labelled and ordered', () => {
  const used = new Set(CHALLENGE_POOL.map((r) => r.category));
  for (const cat of CATEGORY_ORDER) {
    assert.ok(used.has(cat), `${cat} is offered as a filter chip and has no challenges`);
    assert.ok(CATEGORY_LABELS[cat], `${cat} has no label`);
  }
  for (const cat of used) {
    assert.ok(CATEGORY_ORDER.includes(cat), `${cat} has challenges and no filter chip`);
  }
});

test('the seven shapes the owner named each have real depth', () => {
  // Owner, 2026-08-21: a confession box · an on-the-spot anywhere challenge ·
  // one with the host · one with other people · a selfie · a flex of what they
  // wore or brought · a special message. A category with four rows in it is a
  // chip that opens onto an almost-empty page.
  const MIN = 30;
  for (const cat of ['stories', 'anywhere', 'couple_family', 'meet_room', 'selfie', 'fashion_candids', 'greeting'] as const) {
    const n = CHALLENGE_POOL.filter((r) => r.category === cat).length;
    assert.ok(n >= MIN, `${cat} has only ${n} challenges; the owner asked for this one by name`);
  }
});

// ── The migration and this file cannot drift ───────────────────────────────

test('the pool module is the only place challenges are authored', () => {
  // ⚠ THIS USED TO RE-GENERATE THE SEED MIGRATION AND COMPARE IT, AND THAT
  // PREMISE EXPIRED WITHIN A DAY.
  //
  // The seed migration is a SNAPSHOT of the pool at one moment, and it is
  // APPLIED IN PRODUCTION — so it can never be edited again. The moment a later
  // migration changed anything (the re-rank for a board of ten did, hours after
  // it shipped), the pool legitimately stopped matching that one file and the
  // guard failed for being right about the wrong question.
  //
  // 🔑 THE INVARIANT THAT ACTUALLY MATTERS IS THE END STATE: after every
  // migration replays, does the database hold exactly what this module declares?
  // `tests/db/five-hundred-challenges.db.test.ts` asserts precisely that, field
  // by field including `priority_rank`, against a real replayed database. It is
  // strictly stronger — it covers rows written by ANY migration, not one — and
  // it still catches the case this was built for: editing the pool and shipping
  // no migration at all.
  //
  // What survives here is the cheap half: the generator must still be able to
  // render the pool, so a row that cannot be expressed as SQL fails in
  // milliseconds rather than in the replay.
  const { sql, count } = emitChallengeSeedSql();
  assert.equal(count, CHALLENGE_POOL.length);
  assert.ok(sql.includes('INSERT INTO public.papic_challenge_library'));
  assert.ok(
    sql.includes('ON CONFLICT (library_id) DO UPDATE'),
    'the seed must be an UPSERT — sixty of these rows are already in production',
  );
  for (const row of CHALLENGE_POOL) {
    // A quote in a prompt that is not doubled would end the literal early and
    // turn the rest of the sentence into SQL.
    assert.ok(sql.includes(row.prompt.replace(/'/g, "''")), `${row.slug} is not in the generated SQL`);
  }
});
