import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { shopRefusal, someRefused } from '@/lib/shop-refusal';
import { forYourServicePages } from '@/lib/supplier-event-lines';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const files = (dir: string): string[] =>
  readdirSync(join(process.cwd(), dir)).flatMap((n) => {
    const rel = join(dir, n);
    return statSync(join(process.cwd(), rel)).isDirectory() ? files(rel) : /\.tsx?$/.test(n) && !/\.test\./.test(n) ? [rel] : [];
  });

// SABOTAGE: write openAsk={1} on any chat card → RED (a row that arrives with an ask never opens).
test('1 · a chat card opens its field as it arrives', () => {
  for (const f of files('app/_components/chat')) assert.doesNotMatch(read(f), /openAsk=\{1\}/, f);
  for (const f of ['decision-panel', 'meeting-step-card', 'file-to-decision-menu', 'cards/log-payment-card', 'cards/payment-step-card', 'cards/decision-step-card', 'cards/poll-card', 'cards/ask-change-card', 'cards/quote-receipt'])
    assert.match(read(`app/_components/chat/${f}.tsx`), /\bopenNow\b/, f);
});

// SABOTAGE: drop openTool, the menu's key, or the client Chat's opener → RED.
test('2 · a link to the deal opens it: brought into sight, in deal mode, and from the client’s Chat too', () => {
  const opener = read('app/_components/chat/reveal-thread-tool.tsx');
  assert.match(opener, /if \(named\) revealThreadTool\(named\);\s*\}, \[named\]\)/);
  for (const p of ['app/vendor-dashboard/messages/[threadId]/page.tsx', 'app/dashboard/[eventId]/messages/[threadId]/page.tsx']) {
    const src = read(p);
    assert.match(src, /openTool=\{composeMode === 'deal' \? affordancePanelId\('deal'\) : null\}/, p);
    assert.match(src, /key=\{(?:cm|composeMode) \?\? 'none'\}/, `${p}: the menu keeps the mode it first had`);
    assert.match(src, /<MarkReadWhenShown threadId=\{threadId\} \/>[\s\S]{0,140}<ThreadToolHashReveal \/>\s*\{chatBox\}/, p);
  }
});

test('3 · a refusal is said in words: the database’s own sentence, or that it did not save', () => {
  const quiet = console.error;
  console.error = () => {};
  try {
    const say = (message: string) => shopRefusal('test', { message });
    const kept = 'Set a starting price before you publish this card — it is how couples planning a budget find you. You can still save it as a draft.';
    assert.equal(say(kept), kept);
    assert.equal(say('That pay plan belongs to another shop.'), 'That pay plan belongs to another shop.');
    assert.equal(say('service_on_hold: this service is on hold.'), 'This service is on hold.');
    const plain = 'That did not save. Please try again.';
    for (const raw of [
      'new row violates row-level security policy for table "vendor_songs"',
      'duplicate key value violates unique constraint "x_key"',
      'JSON object requested, multiple (or no) rows returned',
      'Could not find the table \'public.x\' in the schema cache',
      'Unknown service kind "x": not a vendor_category key.',
      'TypeError: fetch failed',
      'not_your_booking',
      '',
    ])
      assert.equal(say(raw), plain, raw);
    assert.equal(someRefused('test', { message: 'x' }), 'Some of this did not save. Check it and try again.');
  } finally {
    console.error = quiet;
  }
});

// SABOTAGE: answer an action on the supplier side with error.message → RED.
test('3b · no supplier action answers with a raw error', () => {
  for (const f of files('app/vendor-dashboard').filter((f) => f.endsWith('.ts'))) {
    assert.doesNotMatch(read(f), /(?:error|message): \w*[eE]rr(?:or)?\??\.message(?! \?\? null)|encodeURIComponent\(\w*[eE]rr(?:or)?\.message/, f);
  }
});

// SABOTAGE: say a later write's refusal with shopRefusal → RED.
test('3c · a save that was partly made says so', () => {
  const packages = read('app/vendor-dashboard/packages/actions.ts');
  assert.match(packages, /if \(delErr\) return \{ status: 'error', message: someRefused\(/);
  assert.match(packages, /writeItems\(supabase, packageId, input, someRefused\)/);
  assert.match(packages, /writeItems\(supabase, created\.package_id, input, shopRefusal\)/, 'a new package is taken back whole');
  assert.match(read('app/vendor-dashboard/on-the-day/actions.ts'), /if \(side === swap\.b && \(wErr \|\| !hit\?\.length\)\) return \{ ok: false, error: someRefused\(/);
});

// SABOTAGE: drop savedWords, or answer a write that matched nothing as saved → RED.
test('4 · the business start date says Saved, and only when it was', () => {
  assert.match(read('app/vendor-dashboard/profile/_components/details-screen.tsx'), /action=\{updateBusinessStartDate\} savedWords="Saved"/);
  const form = read('app/vendor-dashboard/_components/not-through-form.tsx');
  assert.equal(form.match(/landed = false;/g)?.length, 2, 'a lost or refused save reads as saved');
  assert.match(form, /if \(landed\) setSaved\(true\)/);
  const src = read('app/vendor-dashboard/actions.ts');
  const body = src.slice(src.indexOf('export async function updateBusinessStartDate('), src.indexOf('export async function', src.indexOf('export async function updateBusinessStartDate(') + 10));
  assert.match(body, /if \(error \|\| !data\?\.length\) \{/);
  assert.doesNotMatch(body, /return;/, 'an early way out that reads as saved');
});

// SABOTAGE: drop the check in forYourServicePages or on the client page → RED.
test('6 · the mood board is offered only where it opens', () => {
  const mood = (stage: 'asking' | 'booked', onTheirList?: boolean) =>
    forYourServicePages({ eventId: 'e1', stage, shopServices: ['stylist_decorator'], eventTiles: null, onTheirList }).some((d) => d.key === 'mood');
  assert.equal(mood('booked'), true);
  assert.equal(mood('asking', true), true);
  assert.equal(mood('asking', false), false);
  assert.equal(mood('asking'), false);
  assert.match(read('app/vendor-dashboard/clients/[eventId]/page.tsx'), /\{isBooked \|\| eventVendorId \? \(\s*<Link\s*href=\{`\/vendor-dashboard\/clients\/\$\{eventId\}\/mood-board`\}/);
  assert.match(read('app/vendor-dashboard/clients/[eventId]/mood-board/page.tsx'), /error\?\.message === 'not_booked'[\s\S]{0,260}Their mood board opens once they book you\./);
});

// SABOTAGE: ask any of the three through ownVendorId, or draw the manager for everyone → RED.
test('7 · the web address is changed by the owner or an admin only, on the server too', () => {
  const src = read('app/vendor-dashboard/website/actions.ts');
  for (const fn of ['addVendorDomain', 'verifyVendorDomain', 'removeVendorDomain']) {
    const at = src.indexOf(`export async function ${fn}(`);
    const body = src.slice(at, src.indexOf('\n}\n', at));
    const asked = body.indexOf('await managedVendorId()');
    assert.ok(asked > 0, fn);
    assert.ok(asked < body.indexOf(".from('custom_domains')"), `${fn} reaches the address first`);
  }
  assert.match(src, /return canManageVendor\(role\) \? owner : \{ error:/);
  assert.match(read('app/vendor-dashboard/website/page.tsx'), /\{!managesAddress \? <p/);
});
