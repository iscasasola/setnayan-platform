/** What a helper sees on a quote and on the invite page is what they may use; the rest is said in one line. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (f: string) => readFileSync(join(process.cwd(), f), 'utf8');

test('the chapters a supplier works are picked by the hosts and read by everybody else', () => {
  const quote = read('app/proposals/[publicId]/page.tsx');
  assert.match(quote, /const picksWhere = !isVendorSide && proposal\.event_id \? await mayAnswerQuotes\(supabase, proposal\.event_id\) : false;/);
  assert.match(quote, /\) : !picksWhere \? \(\s*<QuoteWhereFact where=\{quoteWhere\.where\} \/>/);
  const row = read('app/dashboard/[eventId]/vendors/_components/booked-row.tsx');
  assert.match(row, /row\.where && viewerBooks \? <BookedWhere /);
  assert.match(row, /row\.where && !viewerBooks \? <QuoteWhereFact /);
  assert.match(read('app/dashboard/[eventId]/vendors/_components/booked-where.tsx'), /if \(!asked \|\| !viewerBooks\) return null;/, 'the sheet that asks for the chapters opens for a reader');
});

test('a quote not shared with somebody on the team is said in a line, and its door is not drawn in the chat', () => {
  const gate = read('app/proposals/[publicId]/gate.tsx');
  assert.match(gate, /isn&rsquo;t shared with you/);
  assert.match(gate, /quote\.status === 'draft'\) return false;/, 'a draft is nobody’s to know about');
  assert.match(gate, /\.eq\('user_id', userId\)\s*\.eq\('member_type', 'coordinator'\)/, 'only somebody with a seat on that event reads it');
  for (const f of ['layout.tsx', 'page.tsx']) assert.match(read(`app/proposals/[publicId]/${f}`), /if \(gate\.refused\) return <ProposalRefused why=\{gate\.refused\} \/>;/, f);
  assert.match(read('app/_components/chat-message-stream.tsx'), /\{moneyHidden \? null : <Link\s*href=\{`\/proposals\/\$\{card\.publicId\}`\}/);
});

test('the control room’s controls are drawn for whoever may run the broadcast, and their actions ask the same', () => {
  const page = read('app/panood/control/[eventId]/page.tsx');
  assert.match(page, /const mayRun = await readMayRunLiveStudio\(eventId, user\.id\);[\s\S]{0,80}const runs = mayRun === 'yes';/);
  assert.match(page, /streamingEnabled=\{streamingOn && runs\}/, 'a second screen takes the pictures from whoever runs the show');
  for (const piece of ['<ProgramBridgeHost', '<DesktopEncoderHost', '<SetupSheet>']) assert.ok(page.includes(`{runs ? ${piece}`), piece);
  assert.match(page, /\{!runs \? \([\s\S]{0,400}\) : \([\s\S]{0,900}<TransportRow/);
  for (const f of ['actions.ts', 'screens-actions.ts']) assert.doesNotMatch(read(`app/panood/control/[eventId]/${f}`), /await isLiveStudioSetupHost/, f);
  const access = read('lib/panood-control-room-access.ts');
  assert.match(access, /mayChangePart\(eventId, 'photos'\)\]\);\s*return opens && changes;/);
  const setup = read('app/dashboard/[eventId]/studio/panood/setup/actions.ts');
  assert.match(setup, /if \(user && \(await mayRunLiveStudio\(eventId, user\.id\)\)\) return null;/);
  for (const fn of ['goLivePanood', 'endPanoodBroadcast']) {
    const body = setup.slice(setup.indexOf(`export async function ${fn}`)).split(/^}/m)[0]!;
    const asked = body.indexOf('const refused = await showIsNotTheirs(eventId);\n  if (refused) return { error: refused };');
    assert.ok(asked > 0, `${fn} does not ask who runs the show`);
    // Nothing is read, claimed or written before the answer.
    for (const later of ['createAdminClient()', 'resolveEventBroadcastToken', 'getEventYoutubeAccessToken', 'getActivePanoodBroadcast', 'completePanoodBroadcast', 'createClient()']) {
      const at = body.indexOf(later);
      assert.ok(at === -1 || at > asked, `${fn}: ${later} comes before the question`);
    }
  }
});

test('what whoever runs the show presses is also kept: the question first, then one write for this event', () => {
  const actions = read('app/panood/control/[eventId]/actions.ts');
  const parts = actions.split(/^export async function /m).slice(1);
  const pressed = parts.filter((a) => a.includes('await requireHostMembership(eventId);'));
  assert.ok(pressed.length >= 20, `${pressed.length} actions ask the question`);
  for (const a of pressed) {
    const name = a.slice(0, a.indexOf('('));
    const asked = a.indexOf('await requireHostMembership(eventId);');
    assert.doesNotMatch(a, /await createClient\(\)/, `${name} writes as the person, whom the table may not know`);
    const service = a.indexOf('createAdminClient()');
    assert.ok(service === -1 || service > asked, `${name} opens the service client before the question`);
    // Every statement on a table names the event the question was about, so an id from another event finds nothing.
    for (const q of a.matchAll(/\.from\('(\w+)'\)([\s\S]*?);/g)) {
      assert.match(q[2]!, /\.eq\('event_id', eventId\)|event_id: eventId/, `${name}: ${q[1]} without its event`);
      // A write names its columns; nothing the browser sent goes through whole.
      const written = q[2]!.match(/\.(?:update|insert|upsert)\(([\s\S]*)/)?.[1];
      if (written) assert.match(written, /^\s*\{/, `${name}: ${q[1]} is written from something it did not spell out`);
      assert.doesNotMatch(written ?? '', /\.\.\.formData|Object\.fromEntries/, `${name}: ${q[1]} takes the form as it came`);
      // A write that found no row says so: it is asked for its rows, or it adds one.
      if (/\.(?:update|delete)\(/.test(q[2]!) && !/_(?:stage|featured): false/.test(q[2]!)) assert.match(q[2]!, /\.select\(/, `${name}: ${q[1]} may change nothing without a word`);
    }
    if (/\bzoneId\b/.test(a) && /_stage: false|featured: false/.test(a) && name !== 'addRoamZone') {
      assert.ok(a.indexOf('isZoneOfEvent(supabase, eventId, zoneId)') < a.indexOf(': false }'), `${name} takes a camera down for one it does not know`);
      assert.ok(a.includes('isZoneOfEvent('), name);
    }
  }
});

test('the invite page opens for who may send invitations; only the hosts may replace its link', () => {
  const page = read('app/dashboard/[eventId]/guests/invite/page.tsx');
  assert.match(page, /if \(!\(await maySendInvitations\(eventId\)\)\) return <InvitationsAreSentBy \/>;/);
  assert.doesNotMatch(page, /redirect\(`\/dashboard/, 'nobody is sent Home without a word');
  const panel = read('app/dashboard/[eventId]/guests/invite/_components/share-link-panel.tsx');
  assert.match(panel, /if \(!membership && !maySend\) \{/);
  assert.match(panel, /\{membership \? \(\s*<div[^>]*>\s*<RegenerateQrButton /);
  const asked = panel.indexOf('if (!membership && !maySend)');
  assert.ok(asked > 0 && asked < panel.indexOf('createAdminClient()'), 'nothing is read before the question');
});

test('whoever may not change Suppliers puts no supplier chat away and asks no shop again', () => {
  const list = read('app/dashboard/[eventId]/messages/page.tsx');
  assert.match(list, /const archiveRead = limitedHelperRefusal\(eventId, 'vendors'\);/);
  assert.match(list, /archive: mayArchive \|\| archivedRow \? <ThreadArchiveToggle [^>]*\/> : null,/, 'a chat put away before still comes back');
  assert.match(read('app/dashboard/[eventId]/messages/_components/chat-inbox.tsx'), /\{r\.archive \? \(\s*<SwipeToDelete/);
  const action = read('lib/chat-actions.ts').split('async function setThreadArchived')[1]!.split(/^}/m)[0]!;
  assert.match(action, /\?\? \(await worksForTheHosts\(supabase, thread\.event_id, user\.id\)\);/, 'the button is drawn for a coordinator and a helper with Suppliers on Edit, so their press must go through');
  const blocks = read('lib/chat-actions.ts').split('export async function blockUser')[1]!.split(/^}/m)[0]!;
  assert.doesNotMatch(blocks, /worksForTheHosts/, 'blocking a shop stays with the two sides of the chat');
  const asked = action.indexOf("if (archived && role !== 'vendor') await refuseLimitedHelper(thread.event_id, 'vendors');");
  assert.ok(asked > 0 && asked < action.indexOf(".from('chat_thread_reads')"), 'the action does not ask first');
  assert.match(read('app/_components/chat-message-stream.tsx'), /const askAgain = viewerRole === 'couple' && !readOnly && mayAskAgain\(quoteFacts\);/);
  assert.match(read('app/proposals/[publicId]/page.tsx'), /askAgain = !isVendorSide && mayAskAgain\(facts\) && \(await limitedHelperRefusal\(proposal\.event_id, 'vendors'\)\) === null;/);
});

test('a quote reads as opened when a host, or the coordinator who works for them, opens it', () => {
  const page = read('app/proposals/[publicId]/page.tsx');
  assert.match(page, /if \(!isVendorSide && proposal\.status === 'sent' && proposal\.event_id && \(await getHostUserId\(proposal\.event_id\)\) !== null\) \{\s*after\(\(\) => markProposalViewed\(/);
  assert.equal(page.split('markProposalViewed(').length, 2, 'one place says it');
});
