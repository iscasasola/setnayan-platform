/**
 * NOBODY JOINS A SHOP'S TEAM WITHOUT THEIR OWN YES — the app's half (the database's is
 * `tests/db/nobody-joins-a-team-without-a-yes.db.test.ts`).
 *
 *   · the shop's action seats nobody, and asks nobody whether the email has an account;
 *   · the lookup, the email and the notice wait until the shop has its answer;
 *   · the page says who, which shop, which role and what it opens, and only the invited account gets the two buttons.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { VENDOR_CAPABILITY_WORDS, VENDOR_DUTIES, dutyMay, type VendorCapability } from '@/lib/vendor-duties';
import { inPlaceAnswer, supplierScreen } from '@/lib/save-in-place';
import { INVITE_SENT_WORDS, inviteAnsweredWords, SEND_FAILED, SEND_REFUSALS, maskedEmail, shopInvites, whatTheRoleOpens, type TeamInviteRow } from '@/lib/team-invites';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => stripComments(readFileSync(join(HERE, rel), 'utf8'));
const ACTIONS = read('actions.ts');
const SERVER = read('../../../lib/team-invites.server.ts');
const PAGE = read('../../claim/team/[inviteId]/page.tsx');
const VIEW = read('_components/helpers-view.tsx');

function fn(src: string, name: string): string {
  const at = src.indexOf(`async function ${name}(`);
  assert.ok(at >= 0, `${name} not found`);
  const next = src.slice(at + 10).search(/\n(export )?(async )?function |\nexport /);
  return src.slice(at, next < 0 ? undefined : at + 10 + next);
}

test('the shop’s action writes no seat and looks up no account', () => {
  assert.doesNotMatch(ACTIONS, /from\('vendor_team_members'\)\s*\.(insert|upsert)\(/, 'the Team actions seat somebody');
  const invite = fn(ACTIONS, 'inviteVendorTeamMember');
  assert.doesNotMatch(invite, /from\('users'\)|createAdminClient/);
  assert.match(invite, /sendTeamInvite\(/);
});

test('the account lookup, the email and the notice run after the answer has left', () => {
  const send = fn(SERVER, 'sendTeamInvite');
  assert.match(send, /after\(\(\) => tellTheInvited\(inviteId\)\);\s*return null;/);
  assert.doesNotMatch(send, /from\('users'\)|sendEmail\(|emitNotification\(|await tellTheInvited/);
  assert.match(fn(SERVER, 'tellTheInvited'), /from\('users'\)/);
});

test('no answer to the shop speaks of an account, and the sent line promises only an invite', () => {
  for (const words of [INVITE_SENT_WORDS, SEND_FAILED, ...Object.values(SEND_REFUSALS)]) assert.doesNotMatch(words, /account|sign up|signed up|exist/i);
  assert.equal(INVITE_SENT_WORDS, 'Invite sent. They join when they say yes.');
  assert.match(VIEW, /\{inviteSentWords\(search\.invited\)\}/);
  assert.doesNotMatch(VIEW, /They are on your team/);
});

test('the shop’s list: waiting, said no, no answer; a Branch Manager sees only what they could have sent', () => {
  const now = Date.parse('2026-12-26T00:00:00Z');
  const row = (o: Partial<TeamInviteRow>): TeamInviteRow => ({ invite_id: 'i', email: 'a@b.co', duty: 'helper', branch_id: null, status: 'waiting', expires_at: '2027-01-02T00:00:00Z', ...o });
  const rows = [
    row({ invite_id: '1' }),
    row({ invite_id: '2', email: 'b@b.co', status: 'declined' }),
    row({ invite_id: '3', email: 'c@b.co', expires_at: '2026-12-25T00:00:00Z' }),
    row({ invite_id: '4', email: 'a@b.co', status: 'ended' }),
    row({ invite_id: '5', email: 'd@b.co', duty: 'marketing' }),
    row({ invite_id: '6', email: 'e@b.co', branch_id: 'x' }),
    row({ invite_id: '7', email: 'f@b.co', status: 'taken_back' }),
  ];
  const all = shopInvites(rows, { duty: 'shop_manager', branchId: null }, now);
  assert.deepEqual(all.map((i) => `${i.id}:${i.state}`), ['1:waiting', '2:said_no', '3:no_answer', '5:waiting', '6:waiting']);
  assert.deepEqual(shopInvites(rows, { duty: 'branch_manager', branchId: 'x' }, now).map((i) => i.id), ['6']);
});

test('the masked email, and what each role opens, from the one matrix', () => {
  assert.equal(maskedEmail('nena.villar@gmail.com'), 'n•••@gmail.com');
  assert.equal(maskedEmail('nonsense'), '•••');
  for (const duty of VENDOR_DUTIES) {
    const words = whatTheRoleOpens(duty);
    assert.ok(words.length > 0);
    // Marketing has no page that shows a schedule, so the invite doesn't name one.
    for (const c of Object.keys(VENDOR_CAPABILITY_WORDS) as VendorCapability[]) assert.equal(words.includes(VENDOR_CAPABILITY_WORDS[c]), dutyMay(duty, c) && !(duty === 'marketing' && c === 'schedule'), `${duty} · ${c}`);
    assert.equal(words.includes('the chats, to read'), duty === 'helper');
  }
});

test('the shop hears the answer in the app: the owner and who sent it, after it is saved, never the person themself', () => {
  assert.equal(inviteAnsweredWords({ joined: true, name: 'Sample Person', email: 'a@b.co', role: 'Helper' }).title, 'Sample joined your shop as Helper.');
  assert.equal(inviteAnsweredWords({ joined: false, name: ' ', email: 'a@b.co', role: 'Helper' }).title, 'a@b.co said no to joining your shop.');
  const answer = fn(ACTIONS, 'answerTeamInvite');
  assert.ok(answer.indexOf("rpc('vendor_team_invite_answer'") < answer.indexOf('after(() => tellTheShopTheirAnswer('), 'told before it was saved');
  assert.match(answer, /answer === 'joined' \|\| answer === 'declined'\) after\(/);
  const tell = fn(SERVER, 'tellTheShopTheirAnswer');
  assert.match(tell, /to\.delete\(answeredBy\);/);
  assert.match(tell, /inAppOnly: true, silent: true/);
  assert.match(tell, /is\('deactivated_at', null\)/, 'a sender who left the team is told');
  assert.doesNotMatch(tell, /sendEmail\(/);
});

test('the page names the four facts, and draws the buttons for the invited account alone', () => {
  for (const fact of ['maskedEmail(invite.email)', "['Shop', invite.shopName]", "['Role', invite.roleLabel]", 'whatTheRoleOpens(invite.duty)']) assert.ok(PAGE.includes(fact), fact);
  assert.doesNotMatch(PAGE.replace('maskedEmail(invite.email)', ''), /\{invite\.email\}/, 'the full address is on the page');
  assert.equal((PAGE.match(/action=\{inviteVendorTeamMember\}/g) ?? []).length, 1);
  assert.match(PAGE, /\{mine \? \(\s*<>[\s\S]*?action=\{inviteVendorTeamMember\}[\s\S]*?\) : user \? \(/);
  assert.match(PAGE, /const mine = !!invite && !!user && user\.email\?\.toLowerCase\(\) === invite\.email;/);
});

test('a yes counts the seats again, with the same rule as the invite', () => {
  assert.match(fn(ACTIONS, 'inviteVendorTeamMember'), /inviteSeatRefusal\(supabase, ctx, duty\)/);
  assert.match(fn(ACTIONS, 'answerTeamInvite'), /inviteSeatRefusal\(/);
  assert.match(fn(ACTIONS, 'answerTeamInvite'), /p_members_seen: membersSeen/);
});

test('an answer is never a "Saved" on the invite page: every one goes to its own page, a refusal too', () => {
  const REGISTRY = read('../../_actions/stay-registry/supTeam.ts');
  // The door stays in place on the shop's Team screen only.
  const within = REGISTRY.match(/within: (\[[^\]]*\])/)?.[1];
  assert.ok(within, 'the door names the screens it stays on');
  assert.doesNotMatch(within, /claim/);
  for (const said of ['joined', 'declined', 'over', 'changed', 'full', 'unconfirmed', 'name', 'failed'])
    assert.equal(inPlaceAnswer(`/claim/team/0?said=${said}`, { within: [supplierScreen('team')] }), 'navigate', said);
});

test('the whole address of an invited person is on the Team screen, on a phone too', () => {
  const row = VIEW.slice(VIEW.indexOf('data={`team-invite-'), VIEW.indexOf('Take this invite back?'));
  assert.match(row, /title=\{<span className="[^"]*whitespace-normal[^"]*">\{i\.email\}<\/span>\}/);
  // "Waiting" and "Take back" stand under it: beside it they left the address a third of the screen.
  assert.match(row, /badge=\{i\.state === 'waiting' \? null/);
  assert.doesNotMatch(row, /\bend=\{/);
});
