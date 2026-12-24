/**
 * 🚧 A button this admin may not press is drawn disabled, with one short reason (admin phone walk, 24 Dec 2026).
 *
 * The areas are read off the ACTIONS (`requireAdminCan('x','y')`), so an action that gains a gate, or a new form for
 * one that has it, turns this red until the form stands inside a matching `<AreaFence>`. The server check is the rule;
 * the fence only says it early.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import React, { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { AdminPowersProvider, AreaFence, AreaNote } from '@/app/admin/_components/area-fence';
import { shortRefusalFor } from '@/lib/admin/can';

// The test runner compiles JSX to `React.createElement`; Next does not need the global.
(globalThis as { React?: typeof React }).React = React;

const WEB = process.cwd();
const files = (readdirSync(join(WEB, 'app/admin'), { recursive: true }) as string[]).map((f) => `app/admin/${f}`);
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');

/** `action` → `area/level`, from every admin action file whose body asks for one area up front. */
function gates(): Map<string, string> {
  const out = new Map<string, string>();
  for (const f of files.filter((x) => /actions\.ts$/.test(x))) {
    const src = read(f);
    if (!/^'use server'/m.test(src)) continue;
    const parts = src.split(/^export async function /m).slice(1);
    for (const p of parts) {
      const name = /^(\w+)/.exec(p)?.[1];
      const body = p.slice(0, 900);
      const gate = /(?:requireAdminCan|adminCanRefusal)\('(\w+)', '(\w+)'\)/.exec(body);
      if (name && gate) out.set(name, `${gate[1]}/${gate[2]}`);
    }
  }
  return out;
}

/** Asked only for one of the values it posts, so the form stays open and the server answers. */
const ASKED_BY_VALUE = new Set(['setServiceFlag', 'setEventTypeStatus', 'createAdminVendorInvite', 'setEventFaceMode']);

/** Fenced one level up, by the page that draws them: the dialog's opener, and the whole receiving-accounts list. */
const FENCED_BY_THE_PAGE: Record<string, [file: string, line: RegExp]> = {
  'app/admin/fraud/_components/wipe-ban-dialog.tsx': ['app/admin/fraud/page.tsx', /<AreaFence area="fraud" level="escalated">\s*<WipeBanDialog/],
  'app/admin/settings/payment-methods/page.tsx': [
    'app/admin/settings/payment-methods/page.tsx',
    /<AreaFence area="receiving_accounts" level="escalated" note="none">[\s\S]*<AccountCard[\s\S]*data-admin-max-payment[\s\S]*<\/AreaFence>/,
  ],
};

test('every form that posts a gated action stands inside a fence for that same area and level', () => {
  const g = gates();
  assert.ok(g.size >= 40, `only ${g.size} gated actions found`);
  let checked = 0;
  const loose: string[] = [];
  for (const [f, [page, line]] of Object.entries(FENCED_BY_THE_PAGE)) assert.match(read(page), line, f);
  for (const f of files.filter((x) => x.endsWith('.tsx') && !x.includes('.test.') && !(x in FENCED_BY_THE_PAGE))) {
    const src = read(f);
    if (![...g.keys()].some((k) => src.includes(`{${k}}`))) continue;
    const sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const visit = (n: ts.Node, fences: string[]) => {
      let mine = fences;
      if (ts.isJsxElement(n) && n.openingElement.tagName.getText() === 'AreaFence') {
        const t = n.openingElement.getText();
        mine = [...fences, `${/area="(\w+)"/.exec(t)?.[1]}/${/level="(\w+)"/.exec(t)?.[1]}`];
      }
      if (ts.isJsxAttribute(n) && ['action', 'formAction'].includes(n.name.getText())) {
        const name = /^\{(\w+)\}$/.exec(n.initializer?.getText() ?? '')?.[1];
        const el = n.parent.parent.getText();
        const tag = (n.parent.parent as ts.JsxOpeningElement).tagName.getText();
        const need = name && !ASKED_BY_VALUE.has(name) ? g.get(name) : undefined;
        // An editor that is handed its action fences its own form (`PRICE_EDITORS` below).
        if (need && !/^(SignupDiscountCard|BookingFeeForm)$/.test(tag)) {
          checked += 1;
          if (!mine.includes(need)) loose.push(`${f} · ${name} needs ${need}: ${el.slice(0, 60)}`);
        }
      }
      ts.forEachChild(n, (c) => visit(c, mine));
    };
    visit(sf, []);
  }
  assert.ok(checked >= 45, `only ${checked} gated forms looked at`);
  assert.deepEqual(loose, [], 'these look pressable to an admin the server will refuse');
});

test('the price editors fence their own forms', () => {
  const dir = 'app/admin/pricing/_components/';
  for (const e of ['ai-bands-editor', 'booking-fee-form', 'signup-discount-card', 'catalog-editor', 'papic-ladder-editor', 'papic-rest-editor', 'papic-type-sizing-editor', 'pricing-formula-card']) {
    assert.match(read(`${dir}${e}.tsx`), /<AreaFence area="prices_promos" level="escalated"/, e);
  }
});

const inside = (powers: { isOwner: boolean; scopes: { area: string; level: string }[] | null } | null) => {
  const fence = h(AreaFence, {
    area: 'payments',
    level: 'escalated',
    children: h('button', null, 'Mark paid'),
  });
  return renderToStaticMarkup(powers ? h(AdminPowersProvider, { powers, children: fence }) : fence);
};

test('off with a reason without the area; untouched with it, for the owner, and where nothing was handed down', () => {
  const open = '<button>Mark paid</button>';
  assert.equal(inside(null), open);
  assert.equal(inside({ isOwner: true, scopes: null }), open);
  assert.equal(inside({ isOwner: false, scopes: [{ area: 'payments', level: 'escalated' }] }), open);
  const none = inside({ isOwner: false, scopes: [] });
  assert.match(none, /^<fieldset disabled=""[^>]*><button>Mark paid<\/button><\/fieldset><p[^>]*>Payments isn’t one of your areas\. Ask the owner\.<\/p>$/);
  assert.match(inside({ isOwner: false, scopes: [{ area: 'payments', level: 'basic' }] }), /Needs Escalated in Payments\. You have Basic\./);
  assert.match(inside({ isOwner: false, scopes: null }), /Couldn’t read your admin areas/);
});

test('a fence inside a shut fence says nothing twice, and the note can stand alone', () => {
  const powers = { isOwner: false, scopes: [] };
  const html = renderToStaticMarkup(
    h(AdminPowersProvider, {
      powers,
      children: h(AreaFence, {
        area: 'deletions',
        level: 'escalated',
        children: h(AreaFence, { area: 'fraud', level: 'escalated', children: h('button', null, 'Ban') }),
      }),
    }),
  );
  assert.equal(html.match(/<p /g)?.length, 1);
  assert.match(
    renderToStaticMarkup(h(AdminPowersProvider, { powers, children: h(AreaNote, { area: 'prices_promos', level: 'escalated' }) })),
    /Prices &amp; promos isn’t one of your areas/,
  );
  assert.equal(shortRefusalFor({ isOwner: false, scopes: [] }, 'help', 'basic'), 'Help & messages isn’t one of your areas. Ask the owner.');
});

test('the layout hands down the caller’s own areas, and only those', () => {
  const layout = read('app/admin/layout.tsx');
  assert.match(layout, /getAdminPowersFor\(user\.id\)/);
  assert.match(layout, /<AdminPowersProvider powers=\{\{ isOwner: powers\.isOwner, scopes: powers\.scopes \}\}>/);
  assert.ok(layout.indexOf('await requireAdmin()') < layout.indexOf('getAdminPowersFor(user.id)'), 'read after the admin gate');
});

/**
 * 24 Dec 2026, the walk after: the choices that ask only for ONE value (a status of Hidden or Retired, the mark that
 * hides a trade) and the doors that post by name (the prepared card, the Categories drawer) looked live too.
 */
test('in Categories, what hides or retires for everyone is off where only that choice needs the area', () => {
  const C = 'app/admin/categories/_components/';
  const actions = read('app/admin/categories/actions.ts');
  const bodyOf = (n: string) => actions.split(`export async function ${n}(`)[1]?.split(/^export async function /m)[0] ?? '';
  const card = read(`${C}prepared-job-card.tsx`);
  const need = /PREPARED_JOB_NEEDS_ESCALATED[^=]*= \{([\s\S]*?)\n\};/.exec(card)?.[1] ?? '';
  const jobs = [...(/PREPARED_JOB_ACTIONS[^=]*= \{([\s\S]*?)\n\};/.exec(card)?.[1] ?? '').matchAll(/^ {2}(\w+),$/gm)].map((m) => m[1]!);
  assert.ok(jobs.length >= 15, `only ${jobs.length} prepared jobs read`);
  for (const j of jobs) {
    // A few live in another module; the gate they carry is read where they live.
    const gated = /requireCatalogueEscalated\(formData\)/.test(bodyOf(j));
    assert.equal(new RegExp(`^ {2}${j}:`, 'm').test(need), gated, `${j}: the card's list and the action disagree`);
  }
  assert.match(bodyOf('setEventTypeStatus'), /askedWord === 'retired' \|\| askedWord === 'hidden'/);
  assert.match(read(`${C}event-type-panel.tsx`), /needs=\{\{ area: 'catalogue', level: 'escalated', keys: \['hidden', 'retired'\] \}\}/);
  assert.match(read(`${C}category-panels.tsx`), /<AreaFence area="catalogue" level="escalated">\s*<InPlaceSwitch\s*label="Hidden from couples"/);
  assert.match(read(`${C}category-panels.tsx`), /m\.flag === 'marketplace_hidden' \? \(\s*<AreaFence key=\{m\.flag\} area="catalogue" level="escalated">/);
  const fill = read(`${C}what-suppliers-fill-in.tsx`);
  for (const k of ['field-retire', 'field-option-retire']) {
    assert.match(fill, new RegExp(`<AreaFence area="catalogue" level="escalated" note="none">\\s*<FormInPlace kind="${k}"`), k);
  }
});
