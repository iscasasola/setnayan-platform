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
