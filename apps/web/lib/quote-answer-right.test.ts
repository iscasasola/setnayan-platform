/** Who is offered Accept, Decline and a counter on the hosts' side (`lib/quote-answer-right.ts`). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mayAnswerQuotes, QUOTE_IS_THE_HOSTS_NOTICE } from './quote-answer-right';
import { quoteCardState } from './quote-card-state';

const read = (p: string) => readFileSync(p, 'utf8');
const answering = (data: unknown, error: { message: string } | null = null) => ({ rpc: async () => ({ data, error }) });

test('the database answers; an unanswered question never takes Accept from a host', async () => {
  assert.equal(await mayAnswerQuotes(answering(true), 'e', 's'), true);
  assert.equal(await mayAnswerQuotes(answering(false), 'e', 's'), false);
  const said = console.error;
  console.error = () => {};
  try {
    assert.equal(await mayAnswerQuotes(answering(null, { message: 'offline' }), 'e', 's'), true);
  } finally {
    console.error = said;
  }
});

test('a reader who may not answer is offered no accept and no counter, and still opens the quote', () => {
  const live = { status: 'viewed', isLatest: true, viewer: 'couple', version: 2 } as const;
  const yes = quoteCardState(live);
  assert.deepEqual([yes.offerAcceptUpdate, yes.offerCounter, yes.primary.kind], [true, true, 'review_accept']);
  const no = quoteCardState({ ...live, mayAnswer: false });
  assert.deepEqual([no.offerAcceptUpdate, no.offerCounter, no.primary.kind], [false, false, 'view']);
  // The shop's own side does not ask.
  assert.equal(quoteCardState({ ...live, viewer: 'vendor', mayAnswer: false }).offerRevise, true);
});

test('the page, the chat and the action ask the same question', () => {
  const page = read('app/proposals/[publicId]/page.tsx');
  assert.match(page, /pending && mayAnswer \? \(/, 'Accept and Decline are drawn without asking');
  assert.match(page, /data-quote-hosts-answer/, 'a reader who may not answer is told nothing');
  assert.match(read('app/dashboard/[eventId]/messages/[threadId]/page.tsx'), /mayAnswerQuotes=\{chatPins\.mayAnswerQuotes\}/);
  const action = read('app/vendor-dashboard/proposals/actions.ts');
  const ask = action.indexOf('await mayAnswerQuotes(');
  assert.ok(ask > -1 && ask < action.indexOf("rpc('respond_vendor_proposal'"), 'the action answers before it asks');
  assert.match(read('app/_actions/stay-registry/svProposals.ts'), /QUOTE_IS_THE_HOSTS_NOTICE\) return QUOTE_IS_THE_HOSTS/, 'the refusal is not said where the press was');
  assert.equal(QUOTE_IS_THE_HOSTS_NOTICE, 'quote_hosts_answer');
});
