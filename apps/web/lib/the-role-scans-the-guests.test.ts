import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const LIVE = 'app/vendor-dashboard/on-the-day/live/[eventId]';

test('somebody who doesn’t work the day reads who scans, and no scanner opens for them', () => {
  const page = read(`${LIVE}/page.tsx`);
  assert.match(page, /scanServices = view === 'scanner' && !look \?/);
  assert.match(page, /closedLine=\{look \? \(dayPart === 'unread' \? SCAN_ROLE_NOT_READ : SCANS_ARE_FOR\) : null\}/);
  const views = read(`${LIVE}/_components/event-hub-views.tsx`);
  assert.match(views, /const claims = closedLine === null && /);
  assert.match(views, /any \|\| closedLine \|\| scan === 'unreadable' \? null/);
  const duties = read('lib/vendor-duties.ts');
  assert.match(duties, /SCANS_ARE_FOR =\s*'Event Crew on this event, its Account Manager or a Shop Manager scans guests\. The owner or a Shop Manager can switch this event on for you, under Hub, Crew\.'/);
});

test('a scan refused while the camera is open says it in full, on every way in', () => {
  const why = read('lib/scan-refusal.server.ts');
  assert.match(why, /bookedButNotTheirs\(who\)\.catch\(\(\) => false\)\) \? SCANS_ARE_FOR : say\(code\)/);
  for (const p of ['app/_actions/supplier-scan-actions.ts', 'lib/supplier-shot-photos.server.ts'])
    assert.doesNotMatch(read(p), /RefusalWords\(`\$\{/, `${p} answers a refusal without asking why`);
  assert.match(read(`${LIVE}/_components/supplier-scan/supplier-scanner.tsx`), /reply\.result\.error === SCANS_ARE_FOR\) toast\.error\(SCANS_ARE_FOR\);/);
});

test('the booth’s poster and words ask the day’s question on the page, in the action and in the refusal', () => {
  const actions = read('app/vendor-dashboard/clients/[eventId]/cocktail/actions.ts');
  assert.equal(actions.match(/await callerDayRefusal\(supabase, eventId\)/g)?.length, 2);
  assert.match(actions, /case 'not_your_day':\s*return DAY_ONLY_LOOKS;/);
  const page = read('app/vendor-dashboard/clients/[eventId]/page.tsx');
  assert.match(page, /<OverviewTab[^]*?worksTheDay=\{worksTheDay\}[^]*?\/>/, 'the page never tells the client page who works the day');
  assert.match(page, /isBooked && worksTheDay \? \(\s*<BoothPosterCard/);
  assert.match(page, /isBooked && worksTheDay && boothStudioEnabled\(\)/);
});
