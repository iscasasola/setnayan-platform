/**
 * 🧾 NOTHING STORED = TODAY'S PAGE, BYTE FOR BYTE — the reply card.
 *
 * The Maker's RSVP stage lets a couple add a line to the reply card, put its lines in their own order and group
 * them (owner's ruling 2026-10-09, `Maker_RSVP_Per_Element_Add_Drag_Group_LOCKED_2026-10-09.md` §3). For that the
 * card is drawn from a LIST of its lines — real guest-page work. The condition it is done under: an event that
 * stored none of it serves the HTML it served before, to the byte.
 *
 * HOW THAT IS HELD. `the-reply-card-is-todays-page.golden.json` is the card AS IT STOOD BEFORE the work —
 * RECORDED from `RsvpWidget` at `origin/main` 64746f064, in a commit that changes NO page file (so the record can be
 * checked against that commit by anyone: the widget's own hash at recording is in the file). Every case is the
 * sha-256 and the length of the whole card's HTML; two are kept in full, so a person can read what "today" is.
 * This test renders the same cases from the widget as it is NOW and must get the same bytes.
 *
 * The cases: every style (the reply card · the question · the ticket) × celebratory / solemn × the Event Hub's sheet
 * / the invitation's Reply door × one scrolling page / one question at a time × a guest / the Maker's sample — and
 * the arms that change what the card holds: each stored answer, a closed guest list, the couple's own words, a
 * question switched off, the key gate's "only what is missing", a flash.
 *
 * TO RECORD AGAIN (only when the card is MEANT to change for everybody — say so in the commit):
 *   RECORD_REPLY_CARD=1 ../../node_modules/.bin/tsx --test "app/[[]slug[]]/_components/the-reply-card-is-todays-page.test.ts"
 *
 * 🪤 Same harness as the neighbouring render tests (`every-scene-style-draws.test.ts`): `globalThis.React` before
 * the DYNAMIC import, `server-only` stubbed so the real server-action import chain loads.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderReplyCard, replyCardCases } from '@/lib/reply-card.fixture';

const GOLDEN = join(__dirname, 'the-reply-card-is-todays-page.golden.json');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

/** The cases kept in full in the record — small enough to read, and the two the work touches most. */
const IN_FULL = ['reply-card · celebratory · the Reply door · one page · a guest', 'reply-card · celebratory · the Reply door · one at a time · the Maker’s sample'];
/** Only the reply's own fieldset of a card — what a person reads in the record. */
const fieldsetOf = (html: string) => /<fieldset data-rsvp-step="true" class="space-y-2">[\s\S]*?<\/fieldset>/.exec(html)?.[0] ?? '';

type Golden = { _about: string; widgetSha256: string; cases: Record<string, { sha256: string; bytes: number }>; inFull: Record<string, string> };

test('the reply card serves the bytes it served before the lines became a list', async () => {
  const cases = replyCardCases();
  assert.equal(new Set(cases.map(([n]) => n)).size, cases.length, 'two cases share a name');
  const now: Golden['cases'] = {};
  const html: Record<string, string> = {};
  for (const [name, props] of cases) {
    const out = await renderReplyCard(props);
    html[name] = out;
    now[name] = { sha256: sha(out), bytes: Buffer.byteLength(out) };
  }
  if (process.env.RECORD_REPLY_CARD === '1') {
    const widget = readFileSync(join(__dirname, 'rsvp-widget.tsx'), 'utf8');
    const record: Golden = {
      _about:
        'RECORDED AGAIN 2026-12-27 (guest walk: the meal choice draws its arrow — the select sits in one relative box with a chevron after it; only the cases that ask the meal move; meant for every guest). ' +
        'Before that RECORDED AGAIN 2026-12-25 (guest walk: on a closed list the button says “Save my details”, not “Send my reply” — the 6 closed-list cases move by 2 bytes, no other case moved). ' +
        'RECORDED AGAIN 2026-12-24 (owner: “remove the Terms tick for guests who decline” — the Terms line sits in one plain <div>, 11 bytes, which a small client part empties once the guest says no; every case that draws the line moves by exactly those bytes; meant for every guest). Before that RECORDED AGAIN 2026-12-24 (five seats at 360 px, seen on screen: one word a line under each, so two lines still cut “not named yet” to “not na…”; one class on one span of rsvp-seats.tsx, `line-clamp-2` → `line-clamp-3`; meant for every guest). Before that RECORDED AGAIN 2026-12-24 (guest walk at 360 px: the words under a seat take two lines — four seats cut “not named yet” to “not na…”; one class on one span of rsvp-seats.tsx, `truncate` → `line-clamp-2 break-words`; meant for every guest). Before that RECORDED AGAIN 2026-11-27 (lane L2, MASTER-PLAN B8 — the owner’s “the terms links wrap with a gap”: the Terms line’s two links ride one unbreakable group, each a 44 px box handing its extra height back to a 20 px line, so a wrapped line no longer stands 44 px tall and “Privacy Notice” can never stack under “Terms”; meant for every guest). Before that RECORDED AGAIN 2026-10-25 (rd/plus-ones-are-rows: the owner’s “Each plus shouldn’t come from a drop down…”, “one at a time”, “Tick only shows when there is name written. and that is required. If you are not yet sure, delete name” and “Yes, build the +1 screens as shown.” — each +1 is its own screen (its own step, “+N · Not sure yet? Leave the name empty.”), the “Filling in for” picker gone; a named +1 gets the required “They’re coming” tick (the house tick, shared with the Terms line, whose box now fills with the page’s paper instead of white); meant for every guest). Before that RECORDED AGAIN 2026-10-25 (rd/rsvp-seats-first: the owner’s approved RSVP seats-first prototype, “all as recommended” — after “Joyfully accepts” the card says the seats first (“We reserved N seats for you”, tiles You · +1 · +2, one line + ⓘ), then the You step (the name read-only with “Wrong name? Tell the couple”, then “What should we call you?” and Mobile — the contact boxes moved up from the end), then the +1 names (its line now names the seats, the count line and the summary line gone), then the tagging question, then the rest; a No keeps its contact step after the note, posted as `declined_contact_*`; meant for every guest). Before that RECORDED AGAIN 2026-10-24 (rd/held-pass-reply-identity: the card’s default question reads “Will you join us?” — the Event Hub Reply card’s own words, “event” never “celebration” — in place of “Will you celebrate with us?”; a couple’s own question is unchanged; meant for every guest whose couple typed none). Before that RECORDED AGAIN 2026-10-21 (rd/every-hub-button-works: the guest-to-host line under the card is a 44 px press, `min-h-[40px]` → `min-h-[44px]` in guest-to-host-cta.tsx — the Hub button walk; only the three “a host pitch” cases move, same byte length; meant for every guest). Before that RECORDED AGAIN 2026-10-13 (rd/hub-leftovers item 2 again, batch-4 walk: the terms line is a wrapping flex row whose links are 44px boxes of their own — no two press zones overlap when “Privacy Notice” wraps; meant for every guest). Before that RECORDED AGAIN 2026-10-13 (rd/hub-leftovers item 2: the terms line’s two links are positioned above the sentence text and “Privacy Notice” does not break — meant for every guest). Before that RECORDED AGAIN 2026-10-13 (rd/hub-leftovers item 1: every later step’s question — tagging, plus-ones, meal, dietary, song, note, contact — wears step 1’s 32 px question line, one-at-a-time cards only; meant for every guest). Before that RECORDED AGAIN 2026-10-13 (release batch 3 joining main: #6488 guest-leftovers-2 — the Terms line one shared piece and faint ink /45–/60 → /70, meant for every guest — together with main’s rd/reply-steps-one-look below; both sides had re-recorded, the join is recorded once). Before that 2026-10-13 (rd/reply-steps-one-look: the tagging question’s answers wear the card’s own answer — the style’s one class, the Look › Buttons hook and, on the reply card, the couple’s Yes / No look — meant for every guest asked it; only the three “the tagging question asked” cases move). Before that 2026-10-12 (rd/release-leftovers: the terms line’s two links pressable at 44px, its “Required” readable at 4.5:1 — meant for every guest). First recorded 2026-10-10 from RsvpWidget AS IT STOOD at origin/main 64746f064, BEFORE the reply card’s lines were drawn from a list (the RSVP stage’s ＋, drag and Group). Each case is the sha-256 and the byte length of the whole card’s HTML (react-dom/server renderToStaticMarkup); `inFull` keeps the reply’s own fieldset of two cases so a person can read it. `widgetSha256` is rsvp-widget.tsx at recording — compare with `git show 64746f064:"apps/web/app/[slug]/_components/rsvp-widget.tsx" | shasum -a 256`. Held by the-reply-card-is-todays-page.test.ts. Record again ONLY when the card is meant to change for every guest.',
      widgetSha256: sha(widget),
      cases: now,
      inFull: Object.fromEntries(IN_FULL.map((n) => [n, fieldsetOf(html[n]!)])),
    };
    writeFileSync(GOLDEN, `${JSON.stringify(record, null, 1)}\n`);
    console.log(`# recorded ${cases.length} cases`);
    return;
  }
  const golden = JSON.parse(readFileSync(GOLDEN, 'utf8')) as Golden;
  assert.deepEqual(Object.keys(now), Object.keys(golden.cases), 'the cases are not the record’s cases');
  const off: string[] = [];
  for (const [name] of cases) {
    if (now[name]!.sha256 === golden.cases[name]!.sha256) continue;
    off.push(`${name} (${golden.cases[name]!.bytes} → ${now[name]!.bytes} bytes)`);
  }
  if (off.length > 0) {
    const dir = join(tmpdir(), 'reply-card-now');
    mkdirSync(dir, { recursive: true });
    for (const name of off) writeFileSync(join(dir, `${sha(name).slice(0, 12)}.html`), html[name.replace(/ \(\d+ → \d+ bytes\)$/, '')] ?? '');
    assert.fail(`the reply card no longer serves what it served (${off.length} of ${cases.length} cases; what it serves now is in ${dir}):\n  ${off.join('\n  ')}`);
  }
  for (const name of IN_FULL) assert.equal(fieldsetOf(html[name]!), golden.inFull[name], `${name}: the fieldset kept in full`);
  /* The record is of a card that HAS the two answers — a record of an empty string would hold nothing. */
  for (const name of IN_FULL) {
    assert.match(golden.inFull[name]!, /name="rsvp_status" value="attending"/);
    assert.match(golden.inFull[name]!, /name="rsvp_status" value="declined"/);
    assert.match(golden.inFull[name]!, /<legend class="mb-3"><span data-rsvp-line="eyebrow"/);
  }
});
