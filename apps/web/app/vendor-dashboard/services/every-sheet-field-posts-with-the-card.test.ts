/**
 * every-sheet-field-posts-with-the-card.test.ts
 *
 * 🔴 LIVE 2026-09-07 → 2026-10-14: a supplier's service card saved WITHOUT its
 * photo, price, gift, what's included, discounts, crew or book-ahead rules.
 *
 * a1e6887ceb portaled the maker's sheets to <body> (to escape `.sn-page-enter`'s
 * identity transform — a real fault, see a-sheet-must-escape-the-page-transform).
 * The browser builds a form's data from the form's DOM descendants plus the
 * controls that name it with `form="<id>"`; a portaled control is neither. So
 * `new FormData(form)` and the submit saw only what sits on the card face —
 * kind, name, coverage — the card never painted the rest, and Publish (which
 * needs a cover photo and a price) never opened. Measured on the lab with
 * Playwright: the price input was not inside the form and the posted keys were
 * `category · collected_kind_phrase · coverage_id · title`.
 *
 * ⚖ WHAT IS PINNED, AND WHY EACH PART IS SEPARATE:
 *   1. the joining itself WORKS — every control under a portaled root gets
 *      `form=`, including ones mounted later (an upload that lands, a row added),
 *      and a sibling form's controls are left to their own form;
 *   2. RE-POINTED 2026-10-15 (supplier-easy step 3 — the card maker without
 *      sheets): the rebuilt maker ends the fault BY CONSTRUCTION — every card
 *      field lives in an in-page fold, a DOM descendant of the card form, and
 *      NO sheet sits inside the card form. So what is pinned now is that shape:
 *      no <CanvasSheet> inside the card form; a sheet carries only choices or a
 *      sibling <form> of its own — never a loose card field;
 *   3. every field the maker renders sits in the card form or in a sibling
 *      form — no field outside a form;
 *   4. the card form is `noValidate` (a field in a SHUT, inert fold cannot be
 *      shown, so a native refusal is a silent dead press), and FileUpload's
 *      in-flight refusal finds its form by ownership (`ownerFormOf`).
 *   Part 1 still pins the joining helper — any future portaled field must join.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripComments } from '@/lib/strip-comments';
import {
  enterWouldSubmit,
  FORM_CONTROL_SELECTOR,
  FORM_OWNER_ATTR,
  joinPortaledFieldsToForm,
  ownerFormOf,
} from '@/lib/portaled-fields-join-their-form';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = resolve(HERE, '..', '..', '..');
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));

const MAKER = 'app/vendor-dashboard/services/_components/canvas-maker.tsx';
const FILE_UPLOAD = 'app/_components/file-upload.tsx';

// ── 1 · the joining, on a small fake DOM ────────────────────────────────────

const CONTROL_TAGS = FORM_CONTROL_SELECTOR.split(',').map((t) => t.trim().toUpperCase());

class FakeEl {
  tagName: string;
  attrs = new Map<string, string>();
  children: FakeEl[] = [];
  parent: FakeEl | null = null;
  nodeType = 1;
  ownerDocument: { getElementById(id: string): FakeEl | null } | null = null;
  constructor(tag: string, attrs: Record<string, string> = {}) {
    this.tagName = tag.toUpperCase();
    for (const [k, v] of Object.entries(attrs)) this.attrs.set(k, v);
  }
  add(...kids: FakeEl[]): this {
    for (const k of kids) {
      k.parent = this;
      this.children.push(k);
    }
    return this;
  }
  private test(selector: string): boolean {
    if (selector === FORM_CONTROL_SELECTOR) return CONTROL_TAGS.includes(this.tagName);
    if (selector === 'form') return this.tagName === 'FORM';
    const attr = /^\[(.+)\]$/.exec(selector);
    if (attr) return this.attrs.has(attr[1]!);
    throw new Error(`fake DOM: unsupported selector ${selector}`);
  }
  matches(selector: string): boolean {
    return this.test(selector);
  }
  closest(selector: string): FakeEl | null {
    for (let n: FakeEl | null = this; n; n = n.parent) if (n.test(selector)) return n;
    return null;
  }
  querySelectorAll(selector: string): FakeEl[] {
    const out: FakeEl[] = [];
    const walk = (n: FakeEl) => {
      for (const c of n.children) {
        if (c.test(selector)) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
  hasAttribute(n: string) {
    return this.attrs.has(n);
  }
  getAttribute(n: string) {
    return this.attrs.get(n) ?? null;
  }
  setAttribute(n: string, v: string) {
    this.attrs.set(n, v);
  }
}

type Cb = (records: Array<{ addedNodes: FakeEl[] }>) => void;
function withFakeObserver<T>(fn: (fire: Cb, state: { observing: boolean }) => T): T {
  const g = globalThis as unknown as { MutationObserver?: unknown };
  const prev = g.MutationObserver;
  let cb: Cb = () => {
    throw new Error('the joining never watched the sheet for fields mounted later');
  };
  const state = { observing: false };
  g.MutationObserver = class {
    constructor(c: Cb) {
      cb = c;
    }
    observe(_root: unknown, opts: { childList?: boolean; subtree?: boolean }) {
      assert.ok(opts.childList && opts.subtree, 'must watch the WHOLE sheet (childList + subtree)');
      state.observing = true;
    }
    disconnect() {
      state.observing = false;
    }
  };
  try {
    return fn((r) => cb(r), state);
  } finally {
    g.MutationObserver = prev;
  }
}

test('every control under a portaled sheet joins the card form — now and when mounted later', () => {
  withFakeObserver((fire, state) => {
    const price = new FakeEl('input', { name: 'starting_price_php' });
    const basis = new FakeEl('input', { type: 'hidden', name: 'pricing_basis' });
    const note = new FakeEl('textarea', { name: 'inclusion_label' });
    const pick = new FakeEl('select', { name: 'discount_kind' });
    const confirm = new FakeEl('button', { type: 'button' });
    const chosen = new FakeEl('input', { name: 'x', form: 'someone-else' });
    const sibling = new FakeEl('form').add(new FakeEl('input', { name: 'coverage_id' }));
    const root = new FakeEl('div').add(
      new FakeEl('div').add(price, basis),
      note,
      pick,
      confirm,
      chosen,
      sibling,
    );

    const stop = joinPortaledFieldsToForm(root as unknown as Element, 'card');

    for (const el of [price, basis, note, pick, confirm]) {
      assert.equal(el.getAttribute('form'), 'card', `${el.tagName} ${el.getAttribute('name') ?? ''} did not join`);
    }
    assert.equal(chosen.getAttribute('form'), 'someone-else', 'an author-chosen form= was overwritten');
    assert.equal(
      sibling.children[0]!.getAttribute('form'),
      null,
      "a sibling form's field was pulled into the card — it would post to the wrong action",
    );
    assert.equal(root.getAttribute(FORM_OWNER_ATTR), 'card', 'the root does not say which form it belongs to');

    // An upload lands / a vendor adds a row: new nodes mount into the open sheet.
    const landed = new FakeEl('input', { type: 'hidden', name: 'primary_photo_r2_key' });
    const row = new FakeEl('div').add(new FakeEl('input', { name: 'discount_label' }));
    fire([{ addedNodes: [landed, row] }]);
    assert.equal(landed.getAttribute('form'), 'card', 'a field mounted after open did not join');
    assert.equal(row.children[0]!.getAttribute('form'), 'card', 'a field inside a later-added row did not join');

    assert.ok(state.observing);
    stop();
    assert.equal(state.observing, false, 'the watcher outlives the sheet');
  });
});

test('a type-less button in a sheet can never submit the card; an explicit submit still can', () => {
  withFakeObserver((fire) => {
    const bare = new FakeEl('button'); // no type ⇒ a submit button, once joined
    const plain = new FakeEl('button', { type: 'button' });
    const submit = new FakeEl('button', { type: 'submit' });
    const ownForm = new FakeEl('form').add(new FakeEl('button')); // a sibling form's own button
    const root = new FakeEl('div').add(new FakeEl('div').add(bare), plain, submit, ownForm);
    joinPortaledFieldsToForm(root as unknown as Element, 'card');

    assert.equal(bare.getAttribute('form'), 'card');
    assert.equal(
      bare.getAttribute('type'),
      'button',
      'a type-less sheet button joined the card form as a SUBMIT button — one tap publishes the card',
    );
    assert.equal(plain.getAttribute('type'), 'button');
    assert.equal(submit.getAttribute('type'), 'submit', 'an explicit submit button was silenced');
    assert.equal(ownForm.children[0]!.getAttribute('type'), null, "a sibling form's own button was changed");

    // A type-less button mounted later (a row editor, a picker) gets the same treatment.
    const later = new FakeEl('button');
    fire([{ addedNodes: [new FakeEl('div').add(later)] }]);
    assert.equal(later.getAttribute('form'), 'card');
    assert.equal(later.getAttribute('type'), 'button', 'a type-less button mounted later can submit the card');
  });
});

test('ownerFormOf finds the form across the portal, and only that form', () => {
  const card = new FakeEl('form', { id: 'card' });
  const doc = { getElementById: (id: string) => (id === 'card' ? card : null) };
  const inside = new FakeEl('input');
  card.add(inside);
  const root = new FakeEl('div', { [FORM_OWNER_ATTR]: 'card' });
  const portaled = new FakeEl('button');
  root.add(new FakeEl('span').add(portaled));
  portaled.ownerDocument = doc;
  const stray = new FakeEl('input');
  stray.ownerDocument = doc;

  const of = (n: FakeEl) => ownerFormOf(n as unknown as Element) as unknown;
  assert.equal(of(inside), card, 'a field inside the form lost its form');
  assert.equal(of(portaled), card, 'a field in the portaled sheet cannot find its form');
  assert.equal(of(stray), null, 'a field in no form was given one');
  assert.equal(ownerFormOf(null), null);
});

test('Enter in a joined sheet field never submits the card; Enter elsewhere is untouched', () => {
  for (const type of ['text', 'number', 'search', 'url', 'email', 'tel', 'date', undefined]) {
    assert.equal(enterWouldSubmit('Enter', { tagName: 'INPUT', type }), true, `Enter in <input type=${type}> would publish`);
  }
  for (const type of ['checkbox', 'radio', 'button', 'submit', 'file', 'hidden']) {
    assert.equal(enterWouldSubmit('Enter', { tagName: 'INPUT', type }), false, `<input type=${type}> was blocked for nothing`);
  }
  assert.equal(enterWouldSubmit('Enter', { tagName: 'TEXTAREA' }), false, 'a textarea lost its newline');
  assert.equal(enterWouldSubmit('Enter', { tagName: 'BUTTON', type: 'button' }), false, 'a button lost its Enter press');
  assert.equal(enterWouldSubmit('a', { tagName: 'INPUT', type: 'text' }), false, 'typing was blocked');
});

// ── 2 + 3 · the maker's shape: fields in the form, never in a sheet ───────

/** End of a JSX opening tag starting at `start` (`<Tag`), skipping `{…}` props. */
function tagEnd(src: string, start: number): number {
  let depth = 0;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (c === '{') depth++;
    else if (c === '}') depth--;
    else if (c === '>' && depth === 0) return i;
  }
  throw new Error('unterminated tag');
}

function indicesOf(src: string, needle: RegExp): number[] {
  const out: number[] = [];
  const re = new RegExp(needle.source, needle.flags.includes('g') ? needle.flags : `${needle.flags}g`);
  for (let m = re.exec(src); m; m = re.exec(src)) out.push(m.index);
  return out;
}

/** `name=` on a layout component is not a field (SupplierThumbRow's `name` keys its slot). */
const NOT_A_FIELD = /<(SupplierThumbRow)\b[^<]*$/;
const fieldsIn = (body: string) => indicesOf(body, FIELD).filter((i) => !NOT_A_FIELD.test(body.slice(0, i)));

const src = read(MAKER);
const makerStart = src.indexOf('export function CanvasMaker(');
const makerEnd = src.indexOf('\nfunction ', makerStart);
const maker = src.slice(makerStart, makerEnd);

/** The card <form>: from its opening tag to its own `</form>`. */
// A form is a literal `<form>` or `<NotThroughForm>` (the same form, its action caught — a lost save says so in place).
const FORM_OPEN = /<(?:form|NotThroughForm)\b/;
const formSpans = (body: string) =>
  indicesOf(body, FORM_OPEN).map((a) => [a, body.indexOf(body.startsWith('<NotThroughForm', a) ? '</NotThroughForm>' : '</form>', a)] as const);
const cardOpen = indicesOf(maker, FORM_OPEN).find((i) =>
  /id=\{CARD_FORM_ID\}/.test(maker.slice(i, tagEnd(maker, i))),
);
const cardClose = cardOpen === undefined ? -1 : maker.indexOf('</NotThroughForm>', cardOpen);

// A field is any element with a name=, or a shipped editor that renders named fields.
const FIELD = new RegExp(
  String.raw`\sname=[{"]|<(FileUpload|ShowcaseMediaFields|PricingBasisEditor|PriceBracketsEditor|DiscountsEditor|IncludedFlags|InclusionsEditor|CustomizationStep|AddonsEditor|PaymentScheduleEditor)\b`,
);

test('the guard reads a real maker', () => {
  assert.ok(src.length > 50_000, `${MAKER} is ${src.length} chars — a guard on an empty file passes everything`);
  assert.ok(makerStart > -1 && makerEnd > makerStart, 'CanvasMaker is gone or renamed');
});

test('the card form has the id the thumb row names, and does not refuse in silence over a shut fold', () => {
  assert.ok(cardOpen !== undefined, 'the card <form> no longer carries id={CARD_FORM_ID}');
  const open = maker.slice(cardOpen, tagEnd(maker, cardOpen));
  assert.match(open, /action=\{commitVendorService\}/, 'the id moved off the form that saves the card');
  assert.match(src, /export const CARD_FORM_ID = '[a-z-]+';/, 'CARD_FORM_ID is not a plain constant');
  assert.match(open, /\bnoValidate\b/, 'the card form lost noValidate');
});

test('no sheet sits inside the card form — a sheet portals to <body>, so its fields would post nothing', () => {
  const sheets = indicesOf(maker, /<CanvasSheet\b/);
  const inForm = sheets.filter((i) => i > cardOpen! && i < cardClose);
  console.log(`  sheets inside the card form: ${inForm.length} · outside: ${sheets.length - inForm.length}`);
  assert.ok(sheets.length >= 3, `only ${sheets.length} sheets found — the scan is mis-reading the maker`);
  assert.deepEqual(
    inForm.map((i) => /\bid="([^"]+)"/.exec(maker.slice(i, tagEnd(maker, i)))?.[1] ?? '?'),
    [],
    'a sheet sits inside the card form — every field in it posts NOTHING (live 2026-09-07 → 10-14)',
  );
  for (const i of sheets) {
    const close = maker.indexOf('</CanvasSheet>', i);
    const body = maker.slice(i, close);
    const id = /\bid="([^"]+)"/.exec(body)?.[1] ?? '?';
    const forms = formSpans(body);
    const loose = fieldsIn(body).filter((f) => !forms.some(([a, b]) => f > a && f < b));
    assert.deepEqual(
      loose.map((f) => body.slice(f, f + 60).replace(/\s+/g, ' ')),
      [],
      `sheet ${id} carries a field outside any form of its own — it would post nothing`,
    );
  }
});

test('every field the maker renders sits in a form that saves it', () => {
  const fields = fieldsIn(maker).sort((a, b) => a - b);
  const forms = formSpans(maker);
  const homeless = fields.filter((i) => !forms.some(([a, b]) => i > a && i < b));
  const inCard = fields.filter((i) => i > cardOpen! && i < cardClose);
  console.log(`  fields in the maker: ${fields.length} · in the card form: ${inCard.length} · outside any form: ${homeless.length}`);
  assert.ok(inCard.length >= 15, `only ${inCard.length} fields found in the card form — the scan is mis-reading the maker`);
  assert.deepEqual(
    homeless.map((i) => maker.slice(i, i + 60).replace(/\s+/g, ' ')),
    [],
    'a field outside every form posts nothing',
  );
});

test("FileUpload's in-flight refusal finds its form by ownership", () => {
  const fu = read(FILE_UPLOAD);
  assert.match(fu, /const form = ownerFormOf\(rootRef\.current\);/, 'FileUpload finds its form by DOM nesting again');
});
