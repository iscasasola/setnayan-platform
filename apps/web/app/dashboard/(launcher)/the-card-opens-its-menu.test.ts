/**
 * 📋 THE ROW OPENS THE DASHBOARD; ITS ⋯ OPENS THE MENU (simpler My Home, owner-approved 2 Dec 2026, DECISION_LOG
 * "MY HOME SIMPLER DRAWING APPROVED"; drawing `prototypes/my_home_simpler_2026-12-02/` frame 2 and Q3).
 *
 * RE-AIMED, NOT DELETED: this guard held the 25 Nov ruling (final-check brief Add 40) that "the card is the menu's
 * button" with six rows led by Open Dashboard. The 2 Dec drawing retires that ruling (its map card: "Rulings this
 * retires … 25 Nov Add 40: the card opens its menu"), so the same file now holds what replaced it:
 *   1 · the rows and their order: Open your Event Hub · Open Chat · Open your Memories · Publish Story · Put away;
 *       "Open Dashboard" is GONE from the menu (the row's tap is the dashboard); Delete Event sits only on a put-away
 *       row's menu, last, under a divider, in the danger colour;
 *   2 · Open your Event Hub opens the hub ITSELF (`/{slug}`), as a whole page in the app's own view — never the Maker,
 *       never `openEventHub` — with no Public/Unlisted gate; no address yet draws the row disabled with why;
 *   3 · who sees what: helper without Photos gets no Memories, no Story, no Put away, no Delete; Publish Story waits for
 *       the app's story gate and says when it opens;
 *   4 · Put away is the shipped action (`setEventArchived`), and Delete is the shipped flow inside the same menu;
 *   5 · no new server action; the row's tap is a link to the dashboard; the phone is the house Sheet, the computer an
 *       anchored menu over the one scrim; focus goes back to the ⋯.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { routes } from '@/lib/routes';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (...p: string[]) => stripComments(readFileSync(join(HERE, ...p), 'utf8'));
const MENU = read('_components', 'event-card-menu.tsx');
const PAGE = read('..', '..', '(hub)', 'dashboard', 'page.tsx');
const ROWS = MENU.slice(MENU.indexOf('function CardMenuRows'));
const FRAME = MENU.slice(MENU.indexOf('function CardMenuFrame'), MENU.indexOf('function CardMenuRows'));

test('1 · Hub · Chat · Memories · Publish Story · Put away, in that order; Open Dashboard left; Delete only when put away', () => {
  const order = ['hub', 'chat', 'memories', 'story', 'putaway', 'delete'].map((m) => {
    const at = ROWS.search(new RegExp(`mark: '${m}'|data-ecm-row="${m}"`));
    assert.ok(at > 0, `the ${m} row is missing`);
    return at;
  });
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'the rows are out of the drawing’s order');
  for (const label of ['Open your Event Hub', 'Open Chat', 'Open your Memories', 'Publish Story', 'Put away', 'Delete Event']) {
    assert.ok(ROWS.includes(`'${label}'`) || ROWS.includes(`>${label}<`), `the row “${label}” lost its words`);
  }
  assert.doesNotMatch(ROWS, /Open Dashboard|mark: 'dashboard'/, 'Open Dashboard is back in the menu — the row’s tap is the dashboard (Q3)');
  assert.doesNotMatch(ROWS, /main: true/, 'no row is filled any more: the menu has no main door');
  assert.match(ROWS, /'Moves to Show & sort › Put away\.'/, 'Put away must say where the event goes');
  assert.match(ROWS, /menu\.canDelete && archived \? \(/, 'Delete must be offered only on a put-away row');
  const del = ROWS.indexOf('data-ecm-row="delete"');
  assert.ok(ROWS.lastIndexOf('className={ecm.divider}', del) > ROWS.indexOf('data-ecm-row="putaway"'), 'Delete must sit under a divider');
  assert.match(ROWS, /className=\{`\$\{ecm\.row\} \$\{ecm\.danger\}`\}[\s\S]{0,120}data-ecm-row="delete"/, 'Delete must wear the danger colour');
});

test('2 · Open your Event Hub is the hub itself, in the app’s view, for every organiser and helper', () => {
  assert.doesNotMatch(ROWS, /openEventHub|target="_blank"|\/launch|maker/i, 'the hub row must not leave the app’s view or open the Maker');
  assert.match(ROWS, /href: menu\.hubHref,[\s\S]{0,200}'Set up your Event Hub first\.'/, 'no address must say why');
  // Walkthrough 27 Nov (iPhone app): the in-app switch to /[slug] half-finished and never drew the hub. It loads whole.
  assert.match(ROWS, /mark: 'hub',[\s\S]{0,600}fullLoad: true/, 'the hub row loads the hub as a whole page');
  assert.match(ROWS, /props\.fullLoad[\s\S]{0,400}<a key=\{props\.mark\} href=\{props\.href\}/, 'a fullLoad row is a plain <a>, not next/link');
  assert.match(ROWS, /props\.href && !props\.locked \? \(\s*<Link/, 'an open row must be an in-app link');
  assert.match(PAGE, /hubHref: e\.slug \? publicEventPath\(e\.slug\) : null/, 'the hub row must not be gated on Public/Unlisted');
});

test('3 · who sees what: helper without Photos gets no Memories; Story waits for the story gate; Put away and Delete are the organiser’s', () => {
  const fn = PAGE.slice(PAGE.indexOf('const cardMenu = '), PAGE.indexOf('const toCard = '));
  assert.match(fn, /memoriesKeptFromViewer\(/, 'Memories must follow the Memories page’s own rule');
  assert.match(fn, /permissionsWithinWindow\(/, 'a helper’s grant ends with their access window');
  assert.match(fn, /story: organiser\s*\?/, 'only an organiser publishes the Story');
  assert.match(fn, /storyGate\(\{/, 'Publish Story must wait for the app’s story gate');
  assert.match(fn, /canPutAway: organiser/, 'only an organiser may put an event away (setEventArchived gates on the couple seat)');
  assert.match(fn, /canDelete: organiser/, 'only an organiser may delete');
  assert.match(ROWS, /menu\.memoriesHref\s*\?/, 'the Memories row must be absent without the grant');
  assert.match(ROWS, /menu\.story\s*\?/, 'the Story row must be absent for a helper');
  assert.match(ROWS, /menu\.canPutAway \? \(/, 'Put away must be the organiser’s alone');
  assert.match(ROWS, /'Opens the day after your event\.'/);
  assert.match(ROWS, /locked: !menu\.story\.open/, 'a closed Story must be drawn waiting, not as a door');
  assert.equal(routes.dashboard.story('E', 'publish'), '/dashboard/E/story#publish', 'the Story row must land on the publish step');
  assert.equal(routes.dashboard.memories('E'), '/dashboard/E/memories');
  assert.equal(routes.dashboard.messages.index('E'), '/dashboard/E/messages');
});

test('4 · Put away is the shipped action; Delete is the shipped flow inside the same menu', () => {
  assert.match(MENU, /await setEventArchived\(fd\)/, 'Put away must go through the shipped setEventArchived');
  assert.match(MENU, /onPutAway=\{putAway\}/, 'the row menu must run the same putAway as the board’s menu');
  assert.match(ROWS, /onClick=\{onPutAway\}[\s\S]{0,80}data-ecm-row="putaway"/, 'the Put away row must press the shipped action');
  assert.match(MENU, /<RemoveDialog[^>]*>\s*\{deleteBody\}/, 'the dialog must draw the one delete body');
  assert.match(MENU, /deleteBody=\{deleteBody\}/, 'the card menu must draw the same delete body');
  assert.match(FRAME, /<div data-ecm-delete="">\{deleteBody\}<\/div>/, 'the card menu must draw it in place of the rows');
  assert.match(MENU, /trigger !== 'card' \? \(\s*<RemoveDialog/, 'the card menu must not open a second layer for delete');
  assert.match(MENU, /await deleteOwnEvent\(fd\)/, 'Delete must still go through deleteOwnEvent');
  assert.match(FRAME, /onDelete=\{onDelete\}/);
});

test('5 · the row’s tap is the dashboard; the ⋯ is the menu: house Sheet on a phone, one scrim on a computer', () => {
  assert.doesNotMatch(MENU, /^'use server'/m);
  assert.match(FRAME, /<Link href=\{card\.dashboardHref\} className=\{ecm\.hit\}/, 'the row’s tap must open the dashboard (Q3)');
  assert.doesNotMatch(FRAME, /role="button"[\s\S]{0,200}aria-label=\{`\$\{eventName\}: open its menu`\}/, 'the card opens its menu again — that ruling is retired');
  assert.match(FRAME, /aria-label=\{`Options for \$\{eventName\}`\}[\s\S]{0,80}onClick=\{onOpen\}/, 'the ⋯ must open the menu');
  assert.match(FRAME, /<Sheet open=\{open\}/, 'the phone must use the house Sheet');
  assert.match(FRAME, /<OverlayBackdrop onClose=\{onClose\}/, 'the computer menu must sit over the one scrim');
  assert.match(FRAME, /e\.key === 'Escape'/, 'Esc must close the computer menu');
  assert.match(FRAME, /moreRef\.current\?\.focus\(\)/, 'focus must return to the ⋯ on close');
});
