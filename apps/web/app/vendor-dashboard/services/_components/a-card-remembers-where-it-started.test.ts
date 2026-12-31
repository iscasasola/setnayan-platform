/**
 * a-card-remembers-where-it-started.test.ts — open a card, change its price, the maker redraws, save: the save must still
 * know where the page started. Pressed in the lab (31 Dec 2026), a page just opened was told to reload: the hidden box
 * was written once and emptied by the maker's next redraw, and no test drew it twice.
 *
 * Real React and the real `CardStart`, in a form that redraws as the maker does. There is no browser here, so the few
 * parts of a document React touches are below; a hidden box keeps its value IN its attribute, as every browser does.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React, { createElement as h, useRef, useState } from 'react';
import { cardStart, mergeCard, type CardState } from '@/lib/card-merge';

type Listener = { type: string; fn: (e: object) => void; capture: boolean };
class Node_ {
  childNodes: Node_[] = [];
  parentNode: Node_ | null = null;
  heard: Listener[] = [];
  nodeValue: string | null = null;
  constructor(public nodeType: number, public nodeName: string, public ownerDocument: Doc | null) {}
  get firstChild(): Node_ | null { return this.childNodes[0] ?? null; }
  get lastChild(): Node_ | null { return this.childNodes.at(-1) ?? null; }
  get nextSibling(): Node_ | null { const s = this.parentNode?.childNodes ?? []; return s[s.indexOf(this) + 1] ?? null; }
  set textContent(t: string) { this.childNodes = t ? [new Node_(3, '#text', this.ownerDocument)] : []; }
  removeChild(c: Node_) { this.childNodes.splice(this.childNodes.indexOf(c), 1); c.parentNode = null; return c; }
  insertBefore(c: Node_, before: Node_ | null) { c.parentNode?.removeChild(c); const i = before ? this.childNodes.indexOf(before) : this.childNodes.length; this.childNodes.splice(i, 0, c); c.parentNode = this; return c; }
  appendChild(c: Node_) { return this.insertBefore(c, null); }
  contains(n: Node_ | null): boolean { return !!n && (n === this || this.contains(n.parentNode)); }
  addEventListener(type: string, fn: (e: object) => void, o?: boolean | { capture?: boolean }) { this.heard.push({ type, fn, capture: typeof o === 'object' ? !!o.capture : !!o }); }
  removeEventListener(type: string, fn: (e: object) => void) { this.heard = this.heard.filter((l) => l.type !== type || l.fn !== fn); }
}
class El extends Node_ {
  attrs = new Map<string, string>();
  style = {};
  namespaceURI = 'http://www.w3.org/1999/xhtml';
  constructor(tag: string, doc: Doc) { super(1, tag.toUpperCase(), doc); }
  get tagName() { return this.nodeName; }
  setAttribute(k: string, v: string) { this.attrs.set(k, String(v)); }
  getAttribute(k: string) { return this.attrs.get(k) ?? null; }
  hasAttribute(k: string) { return this.attrs.has(k); }
  removeAttribute(k: string) { this.attrs.delete(k); }
  get elements(): Input[] { return this.childNodes.flatMap((c) => (c instanceof Input ? [c] : c instanceof El ? c.elements : [])); }
}
class Input extends El {
  typed: string | null = null;
  get type() { return this.attrs.get('type') ?? 'text'; }
  set type(t: string) { this.attrs.set('type', t); }
  get name() { return this.attrs.get('name') ?? ''; }
  set name(n: string) { this.attrs.set('name', n); }
  get defaultValue() { return this.attrs.get('value') ?? ''; }
  set defaultValue(v: string) { this.attrs.set('value', String(v)); }
  get value() { return this.type === 'hidden' ? this.defaultValue : (this.typed ?? this.defaultValue); }
  set value(v: string) { if (this.type === 'hidden') this.attrs.set('value', String(v)); else this.typed = String(v); }
}
class Doc extends Node_ {
  defaultView: unknown = null;
  activeElement = null;
  documentElement: El;
  body: El;
  constructor() { super(9, '#document', null); this.documentElement = new El('html', this); this.body = new El('body', this); }
  createElement(tag: string) { return tag === 'input' ? new Input(tag, this) : new El(tag, this); }
  createElementNS(_: string, tag: string) { return this.createElement(tag); }
  createTextNode(t: string) { const n = new Node_(3, '#text', this); n.nodeValue = t; return n; }
}

const CARD = {
  title: 'Wedding package', category: 'catering', pricing_basis: 'fixed', starting_price_php: 30000, is_active: true,
  showcase_photo_r2_keys: [], includes_setnayan_gift: false, gift_pack_code: null,
};
const OPENED = JSON.stringify({ card: CARD, inclusions: [], discounts: [], brackets: [], links: [], addons: [], schedule: [], seen: 'x', updated_at: 'then' });
const now = (price: number) => ({ ...(JSON.parse(OPENED) as CardState), card: { ...CARD, starting_price_php: price } }) as CardState;

test('open a card, change its price, the maker redraws, save: the save knows where the page started', async (t) => {
  const doc = new Doc();
  const RealFormData = globalThis.FormData;
  class FormDataOf extends RealFormData {
    constructor(form?: El) {
      super();
      for (const el of form?.elements ?? []) if (el.name) this.append(el.name, el.value);
    }
  }
  const win = { document: doc, addEventListener() {}, removeEventListener() {}, HTMLIFrameElement: class {}, event: undefined };
  doc.defaultView = win;
  const put: Record<string, unknown> = { React, window: win, document: doc, FormData: FormDataOf, HTMLIFrameElement: win.HTMLIFrameElement, IS_REACT_ACT_ENVIRONMENT: true };
  const before = Object.fromEntries(Object.keys(put).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  for (const [k, v] of Object.entries(put)) Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  t.after(() => {
    for (const [k, d] of Object.entries(before)) if (d) Object.defineProperty(globalThis, k, d); else delete (globalThis as Record<string, unknown>)[k];
  });

  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { CardStart } = await import('./card-start');
  let setPrice: (p: string) => void = () => {};
  let redraw: () => void = () => {};
  let form: El | null = null;
  /** The maker, as far as this goes: one form, its price held by the page, redrawn whenever anything on it changes. */
  function Maker() {
    const ref = useRef<HTMLFormElement>(null);
    const [price, put] = useState('30000');
    const [, again] = useState(0);
    setPrice = put;
    redraw = () => again((n) => n + 1);
    return h('form', { ref: (el: HTMLFormElement | null) => { ref.current = el; form = el as unknown as El; } },
      h('input', { type: 'hidden', name: 'pricing_basis', value: 'fixed', readOnly: true }),
      h('input', { type: 'hidden', name: 'starting_price_php', value: price, readOnly: true }),
      h('input', { type: 'text', name: 'title', defaultValue: CARD.title }),
      h(CardStart, { opened: OPENED, formRef: ref }));
  }
  const root = createRoot(doc.body as unknown as HTMLElement);
  const touch = () => act(async () => doc.heard.filter((l) => l.type === 'pointerdown' && l.capture).forEach((l) => l.fn({})));
  const posted = () => new FormDataOf(form!) as unknown as FormData;
  const save = (stands: number) => {
    const fd = posted();
    const start = cardStart(fd);
    assert.ok(start, 'the page no longer says where it started: a card just opened is told to reload');
    return mergeCard(start, fd, now(stands)).form.get('starting_price_php');
  };

  await act(async () => root.render(h(Maker)));
  await act(async () => redraw());
  assert.equal(save(35000), '35000', 'nothing touched here: the new price stands');

  await touch();
  await act(async () => setPrice('32000'));
  await act(async () => redraw());
  await touch();
  assert.equal(save(30000), '32000', 'the price changed here is saved');
  assert.equal(cardStart(posted())!.base.starting_price_php![0], '30000', 'counted from the price the page opened with');
  // Refused, then one more change on the same screen: still counted from the same start.
  await act(async () => setPrice('33000'));
  assert.equal(save(30000), '33000');
  await act(async () => root.unmount());
});
