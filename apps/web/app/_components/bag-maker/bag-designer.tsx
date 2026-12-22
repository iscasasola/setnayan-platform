'use client';

/**
 * 👜 DESIGN A BAG — the bride's designer, opened FROM THE CHAT (BAG_MAKER_PLAN_2026-12-12 §3–§6; the approved B4
 * prototype bag-maker-b0). The Cake and Gown makers' way: the ＋ tile, the shop's invite card, or "Change my design"
 * on her own design card (starts from that design — Send posts a NEW version).
 *
 * Full screen on a phone (✕ goes back), the split view on a computer: the 3D bag on the left, the steps on the right.
 * It floats as the shared full-screen tool (`RiseScreen`, `bare`: it draws its own head; ✕, Esc and Back step out alike).
 * Three levels (Basic · Complete · Expert) show more or fewer choices; every level makes a whole bag.
 *
 * 💰 No price here, ever (the Gown Maker's rule): the shop prices the design in the chat, from its own list, when it
 * reads the card. The design row the bride can read carries no cost.
 *
 * Send → `bagAction({ op: 'send' })` re-reads the shop's offer, re-checks every pick and posts ONE card in this chat.
 * A design that did not go across says so and offers Send again — it is never shown as sent.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowLeft, Check, MessageCircle, Plus, RotateCcw, RotateCw, Send, Trash2, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { RiseScreen, useRiseClose } from '@/app/_components/rise/rise-screen';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import {
  BAG_BEADS,
  BAG_BEAD_CAP,
  BAG_CLOSURES,
  BAG_COPY_ROLES,
  BAG_FABRICS,
  BAG_FITS_GUIDE_LINE,
  BAG_HOUSE_COLOURS,
  BAG_INITIALS_AT,
  BAG_LACES,
  BAG_LEVELS,
  BAG_METALS,
  BAG_NOTES_MAX,
  BAG_SHAPES,
  BAG_SIZES,
  BAG_STRAPS,
  BAG_STRUCTURES,
  BAG_THREADS,
  bagChecks,
  bagFigureSpec,
  bagFits,
  bagHasFlap,
  bagShapeOf,
  bagStrapLen,
  bagStructureOf,
  cleanInitials,
  dimsWords,
  initialsOf,
  shapeDefaults,
  startingBagConfig,
  type BagColour,
  type BagConfig,
  type BagDims,
  type BagLevel,
  sanitizeBagConfig,
} from '@/lib/bag-config';
import { BAG_DESIGN_NOT_SENT, BAG_PRICED_IN_CHAT } from '@/lib/bag-maker';
import type { BagStudioView } from '@/lib/bag-3d/types';
import { BagView } from '@/app/_components/plan3d/kit/bag-view';
import { bagAction } from './bag-call';
import type { BagOpenRead } from './bag-actions';
import css from '../cake-maker/cake-designer.module.css';
import own from './bag-designer.module.css';
import { MakerDraftLine, useMakerDraft } from '@/app/_components/maker-design-draft';

type Step = 'shape' | 'size' | 'body' | 'closure' | 'details' | 'copies' | 'check';
const STEP_NAME: Record<Step, string> = { shape: 'Shape', size: 'Size', body: 'Body', closure: 'Closure & strap', details: 'Details', copies: 'Copies', check: 'Check' };

type StartLook = { view?: 'stand' | 'hand'; open?: boolean };

type SendState = { s: 'idle' } | { s: 'sending' } | { s: 'sent' } | { s: 'failed'; message: string };

export function BagDesigner({
  threadId,
  onClose,
  onSent,
  start = null,
  seed,
  preview = false,
  startLook,
}: {
  threadId: string;
  onClose: () => void;
  /** After a design is posted — the chat refreshes its messages. */
  onSent?: () => void;
  /** "Change my design" on her own card: start from that design (Send posts a new version). */
  start?: BagConfig | null;
  /** Labs and the admin preview — the shop's read without a call. */
  seed?: BagOpenRead | 'failed';
  /** 🛡 Admin › Studio › Makers: a Setnayan admin opens the maker on a sample shop. Send is off — nothing is posted. */
  preview?: boolean;
  /** Labs only: start in a hand, or open (the same as pressing those chips). */
  startLook?: StartLook;
}) {
  return (
    <RiseScreen bare="Design a bag" kind="zoom" data="bag-designer" onClose={onClose}>
      <Opened threadId={threadId} onClose={onClose} onSent={onSent} start={start} seed={seed} preview={preview} startLook={startLook} />
    </RiseScreen>
  );
}

function Opened({
  threadId,
  onClose: onGone,
  onSent,
  start,
  seed,
  preview,
  startLook,
}: {
  threadId: string;
  onClose: () => void;
  onSent?: () => void;
  start: BagConfig | null;
  seed?: BagOpenRead | 'failed';
  preview: boolean;
  startLook?: StartLook;
}) {
  // ✕ and "View the conversation" step out through the screen (its reverse, its Back entry).
  const onClose = useRiseClose() ?? onGone;
  const [read, setRead] = useState<{ s: 'loading' } | { s: 'failed'; message: string } | { s: 'ok'; data: BagOpenRead }>(
    seed === 'failed' ? { s: 'failed', message: 'Couldn’t open the Bag Maker.' } : seed ? { s: 'ok', data: seed } : { s: 'loading' },
  );
  const load = useCallback(() => {
    setRead({ s: 'loading' });
    bagAction({ op: 'open', threadId })
      .then((r) => setRead(r.ok && r.op === 'open' ? { s: 'ok', data: r } : { s: 'failed', message: r.ok ? 'Couldn’t open the Bag Maker.' : r.message }))
      .catch(() => setRead({ s: 'failed', message: 'Couldn’t open the Bag Maker.' }));
  }, [threadId]);
  useEffect(() => {
    if (!seed) load();
  }, [load, seed]);
  // 📝 The design in progress is kept on this device until Send (lib/maker-design-draft.ts); previews and labs keep nothing.
  const draft = useMakerDraft<BagConfig>({ maker: 'bag', threadId, start, off: preview || seed != null });
  const restored = read.s === 'ok' ? draft.restore((raw) => bagDraftOf(raw, read.data)) : null;

  return (
    <div className={`${css.root} ${own.root}`} data-bag-designer="">
      <div className="contents">
        {read.s === 'ok' ? (
          <>
            <Designer
              key={draft.round}
              data={read.data}
              threadId={threadId}
              start={restored ?? start}
              onClose={onClose}
              onSent={() => {
                draft.clear();
                onSent?.();
              }}
              onDraft={draft.keep}
              preview={preview}
              startLook={startLook}
            />
            <MakerDraftLine show={draft.showLine && restored != null} onStartFresh={draft.startFresh} />
          </>
        ) : (
          <>
            <Head shop={null} sub={read.s === 'failed' ? undefined : 'Opening…'} onClose={onClose} />
            {read.s === 'loading' ? (
              <div className={css.body} aria-busy="true">
                <div className={`skeleton ${css.ghost}`} />
              </div>
            ) : (
              <div className={css.body} role="alert" data-bag-designer-failed="">
                <p className={css.failT}>
                  <AlertCircle aria-hidden className="h-4 w-4" /> {read.message}
                </p>
                <p className={css.note}>Nothing was sent.</p>
                <ActionButton tone="neutral" icon={RotateCw} label="Try again" onClick={load} />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** A kept draft, as the shop's offer allows it today (the server's own check), or null. */
function bagDraftOf(raw: unknown, data: BagOpenRead): BagConfig | null {
  const checked = sanitizeBagConfig(raw, data.offer);
  return checked.ok ? checked.config : null;
}

/** `sub` replaces "<shop> · from your chat": "Opening…" while it loads, "nothing is sent or saved" in a preview. */
function Head({ shop, sub, onClose, onReset }: { shop: string | null; sub?: string; onClose: () => void; onReset?: () => void }) {
  return (
    <header className={css.head}>
      <button type="button" className={`${css.iconBtn} ${css.phoneOnly}`} aria-label="Close" onClick={onClose}>
        <X aria-hidden className="h-5 w-5" />
      </button>
      <button type="button" className={`${css.iconBtn} ${css.wideOnly}`} aria-label="Back to the chat" onClick={onClose}>
        <ArrowLeft aria-hidden className="h-5 w-5" />
      </button>
      <span className={css.headT}>
        <h2 id="bag-designer-h">Design a bag</h2>
        {sub ? <small>{sub}</small> : shop ? <small>{shop} · from your chat</small> : null}
      </span>
      {onReset ? (
        <button type="button" className={css.reset} onClick={onReset} data-bag-reset="">
          <RotateCcw aria-hidden className="h-4 w-4" />
          Start over
        </button>
      ) : null}
    </header>
  );
}

const sameHex = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function Designer({ data, threadId, start, onClose, onSent, onDraft, preview, startLook }: { data: BagOpenRead; threadId: string; start: BagConfig | null; onClose: () => void; onSent?: () => void; onDraft?: (c: BagConfig) => void; preview: boolean; startLook?: StartLook }) {
  const o = data.offer;
  const fresh = useCallback(() => startingBagConfig(o), [o]);
  const [config, setConfig] = useState<BagConfig>(() => start ?? fresh());
  const [step, setStep] = useState<Step>('shape');
  const [send, setSend] = useState<SendState>({ s: 'idle' });
  // 📝 Every change is kept as the draft (the first is the design it opened with).
  useEffect(() => {
    onDraft?.(config);
  }, [config, onDraft]);
  const [look, setLook] = useState<{ view: 'stand' | 'hand' | 'copies'; open: boolean; spin: boolean }>({ view: startLook?.view ?? 'stand', open: startLook?.open ?? false, spin: false });
  const patch = (over: Partial<BagConfig>) => {
    setConfig((c) => ({ ...c, ...over }));
    if (send.s !== 'sending') setSend({ s: 'idle' });
  };
  const lvl = BAG_LEVELS.findIndex((l) => l.id === config.level);
  const atLeast = (l: BagLevel) => lvl >= BAG_LEVELS.findIndex((x) => x.id === l);
  const sh = bagShapeOf(config.shape);
  const hasFlap = bagHasFlap(config);
  const structure = bagStructureOf(config);
  const checks = useMemo(() => bagChecks(config, o), [config, o]);
  const steps: Step[] = ['shape', 'size', 'body', 'closure', 'details', ...(o.copies.max > 1 ? (['copies'] as const) : []), 'check'];

  const specs = useMemo(() => {
    const own = bagFigureSpec(config, data.monogramText);
    return look.view === 'copies' ? [own, ...config.copies.map((c) => bagFigureSpec(config, data.monogramText, c))] : [own];
  }, [config, data.monogramText, look.view]);
  const view: BagStudioView = { view: look.view === 'copies' && !config.copies.length ? 'stand' : look.view, open: look.open, spin: look.spin, things: step === 'size' };

  const colours: (BagColour & { from: string })[] = useMemo(() => {
    const out: (BagColour & { from: string })[] = [];
    const add = (c: BagColour, from: string) => {
      if (!out.some((x) => sameHex(x.hex, c.hex))) out.push({ hex: c.hex, name: c.name, from });
    };
    data.mood.forEach((m) => add(m, 'Mood Board'));
    data.shopColours.forEach((c) => add(c, data.shopName));
    BAG_HOUSE_COLOURS.forEach((c) => add(c, ''));
    return out;
  }, [data]);

  const doSend = async () => {
    if (preview || checks.blocks.length || send.s === 'sending') return;
    setSend({ s: 'sending' });
    try {
      const r = await bagAction({ op: 'send', threadId, config });
      if (r.ok) {
        setSend({ s: 'sent' });
        onSent?.();
      } else setSend({ s: 'failed', message: r.message });
    } catch {
      setSend({ s: 'failed', message: BAG_DESIGN_NOT_SENT });
    }
  };

  const setShape = (shape: BagConfig['shape']) => patch(shapeDefaults(o, shape, config));
  const setDim = (i: 0 | 1 | 2, v: number) => {
    if (!Number.isFinite(v)) return;
    const dims = [...config.dims] as BagDims;
    dims[i] = Math.round(v * 2) / 2;
    patch({ dims, size: null });
  };
  const fits = bagFits(config);
  const strapLen = bagStrapLen(config.strap);
  const lim = o.limits;

  return (
    <>
      <Head
        shop={data.shopName}
        sub={preview ? `${data.shopName} · nothing is sent or saved` : undefined}
        onClose={onClose}
        onReset={() => {
          setConfig({ ...fresh(), level: config.level });
          setStep('shape');
          setSend({ s: 'idle' });
        }}
      />
      <div className={css.split}>
        <div className={css.stageCol}>
          <div className={css.stage}>
            <BagView fill specs={specs} view={view} shopName={data.shopName} brand={{ logoUrl: data.logoUrl, floor: data.floorLogo !== false }} title={`Your bag — ${sh.label}, ${dimsWords(config.dims)} cm`} />
          </div>
          <div className={css.pills} role="group" aria-label="How to see it" data-bag-look="">
            <button type="button" aria-pressed={look.view === 'stand'} className={css.chipBtn} onClick={() => setLook((l) => ({ ...l, view: 'stand' }))}>
              On a stand
            </button>
            <button type="button" aria-pressed={look.view === 'hand'} className={css.chipBtn} onClick={() => setLook((l) => ({ ...l, view: 'hand' }))}>
              In a hand
            </button>
            {config.copies.length ? (
              <button type="button" aria-pressed={look.view === 'copies'} className={css.chipBtn} onClick={() => setLook((l) => ({ ...l, view: 'copies' }))}>
                All {config.copies.length + 1} bags
              </button>
            ) : null}
            <button type="button" aria-pressed={look.open} className={css.chipBtn} onClick={() => setLook((l) => ({ ...l, open: !l.open }))}>
              {look.open ? 'Close it' : 'Open it'}
            </button>
            <button type="button" aria-pressed={look.spin} className={css.chipBtn} onClick={() => setLook((l) => ({ ...l, spin: !l.spin }))}>
              Turn
            </button>
          </div>
          <p className={css.cap}>Drag to turn · pinch to come closer</p>
        </div>

        <div className={css.panel}>
          <div className={css.pills} role="radiogroup" aria-label="How much to choose" data-bag-level={config.level}>
            {BAG_LEVELS.map((l) => (
              <PillBtn key={l.id} on={l.id === config.level} label={l.label} onClick={() => patch({ level: l.id })} />
            ))}
          </div>
          <nav className={css.steps} aria-label="Steps">
            {steps.map((s) => (
              <button key={s} type="button" aria-pressed={s === step} className={css.stepBtn} onClick={() => setStep(s)}>
                {STEP_NAME[s]}
              </button>
            ))}
          </nav>

          <div className={css.body}>
            {step === 'shape' ? (
              <Sec title="Shape">
                <div className={css.pills} role="radiogroup" aria-label="Shape" data-bag-shapes={o.shapes.length}>
                  {BAG_SHAPES.filter((s) => o.shapes.includes(s.id)).map((s) => (
                    <button key={s.id} type="button" role="radio" aria-checked={s.id === config.shape} className={css.pill} onClick={() => setShape(s.id)}>
                      <svg viewBox="-2 0 48 34" width={44} height={32} aria-hidden>
                        <path d={s.icon} fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinejoin="round" />
                      </svg>
                      <b>{s.label}</b>
                      <small>{s.sub}</small>
                    </button>
                  ))}
                </div>
              </Sec>
            ) : null}

            {step === 'size' ? (
              <>
                <Sec title="Size" hint="outside, in cm">
                  <div className={css.pills} role="radiogroup" aria-label="Size">
                    {BAG_SIZES.map((s) => (
                      <PillBtn key={s.id} on={config.size === s.id} label={s.label} small={dimsWords(sh.sizes[s.id])} onClick={() => patch({ size: s.id, dims: [...sh.sizes[s.id]] as BagDims })} />
                    ))}
                  </div>
                </Sec>
                {atLeast('expert') ? (
                  <Sec title="Made to size" hint={`this shop makes ${lim.w.join('–')} × ${lim.h.join('–')} × ${lim.d.join('–')} cm`}>
                    <div className={css.fromTo}>
                      {(['Width', 'Height', 'Depth'] as const).map((w, i) => {
                        const l = [lim.w, lim.h, lim.d][i]!;
                        return (
                          <label key={w} className={css.box}>
                            <input // field-ok: one measurement of the bag, in cm, beside its own range
                              type="number"
                              inputMode="decimal"
                              step={0.5}
                              min={l[0]}
                              max={l[1]}
                              value={config.dims[i]}
                              aria-label={`${w} in cm`}
                              onChange={(e) => setDim(i as 0 | 1 | 2, Number(e.target.value))}
                            />
                            <small>{w} · cm</small>
                          </label>
                        );
                      })}
                    </div>
                  </Sec>
                ) : null}
                <Sec title="What fits inside">
                  <p className={css.note} data-bag-fits="">
                    {fits.yes.length ? `Fits ${fits.yes.join(', ')}.` : 'Too small for the usual things.'}
                    {fits.no.length ? ` Not ${fits.no.join(', ')}.` : ''}
                  </p>
                  <p className={css.note}>{BAG_FITS_GUIDE_LINE}</p>
                </Sec>
              </>
            ) : null}

            {step === 'body' ? (
              <>
                <Sec title="Material">
                  {data.gown ? (
                    <button
                      type="button"
                      className={css.chipBtn}
                      aria-pressed={config.matched}
                      data-bag-match-gown=""
                      onClick={() => {
                        const g = data.gown!;
                        patch({
                          colour: g.colour,
                          fabric: g.fabric && o.fabrics.includes(g.fabric) ? g.fabric : config.fabric,
                          lace: o.lace && g.lace ? g.lace : config.lace,
                          matched: true,
                        });
                      }}
                    >
                      Match my gown · {g(data.gown)}
                    </button>
                  ) : null}
                  <div className={css.pills} role="radiogroup" aria-label="Material">
                    {BAG_FABRICS.filter((f) => o.fabrics.includes(f.id)).map((f) => (
                      <PillBtn key={f.id} on={f.id === config.fabric} label={f.label} small={f.why} onClick={() => patch({ fabric: f.id, matched: false, ...(f.natural ? { colour: { hex: f.natural, name: 'Natural' } } : {}) })} />
                    ))}
                  </div>
                </Sec>
                <Sec title="Colour">
                  <div className={css.swl} data-bag-colours={colours.length}>
                    {colours.map((c) => (
                      <button key={c.hex} type="button" role="radio" aria-checked={sameHex(c.hex, config.colour.hex)} className={css.sw} onClick={() => patch({ colour: { hex: c.hex, name: c.name }, matched: false })}>
                        <i style={{ background: c.hex }} />
                        <b>{c.name}</b>
                        {c.from ? <small>{c.from}</small> : null}
                      </button>
                    ))}
                  </div>
                </Sec>
                {atLeast('complete') && !sh.hard ? (
                  <Sec title="How it holds its shape">
                    <div className={css.pills} role="radiogroup" aria-label="Structure">
                      {BAG_STRUCTURES.map((s) => (
                        <PillBtn key={s.id} on={s.id === structure} label={s.label} small={s.why} onClick={() => patch({ structure: s.id })} />
                      ))}
                    </div>
                  </Sec>
                ) : null}
                {atLeast('complete') ? (
                  <Sec title="Lining">
                    <div className={css.swl}>
                      {colours.slice(0, 12).map((c) => (
                        <button key={c.hex} type="button" role="radio" aria-checked={sameHex(c.hex, config.lining.hex)} className={css.sw} onClick={() => patch({ lining: { hex: c.hex, name: c.name } })}>
                          <i style={{ background: c.hex }} />
                          <b>{c.name}</b>
                        </button>
                      ))}
                    </div>
                    <div className={css.pills}>
                      <Toggle on={config.pocket} label="Inside pocket" onClick={() => patch({ pocket: !config.pocket })} />
                      <Toggle on={config.piping} label="Piping on the seam" onClick={() => patch({ piping: !config.piping })} />
                    </div>
                  </Sec>
                ) : null}
                {atLeast('expert') ? (
                  <Sec title="Two materials" hint="Optional">
                    {hasFlap ? (
                      <PickMenu
                        label="Flap"
                        value={config.flapFabric ?? ''}
                        options={[{ key: '', label: 'Same as the body' }, ...BAG_FABRICS.filter((f) => o.fabrics.includes(f.id)).map((f) => ({ key: f.id, label: f.label }))]}
                        onPick={(k) => patch({ flapFabric: (k || null) as BagConfig['flapFabric'] })}
                      />
                    ) : null}
                    <PickMenu
                      label="Sides and base"
                      value={config.sideFabric ?? ''}
                      options={[{ key: '', label: 'Same as the body' }, ...BAG_FABRICS.filter((f) => o.fabrics.includes(f.id)).map((f) => ({ key: f.id, label: f.label }))]}
                      onPick={(k) => patch({ sideFabric: (k || null) as BagConfig['sideFabric'] })}
                    />
                  </Sec>
                ) : null}
              </>
            ) : null}

            {step === 'closure' ? (
              <>
                <Sec title="Closure">
                  <div className={css.pills} role="radiogroup" aria-label="Closure">
                    {BAG_CLOSURES.filter((c) => o.closures.includes(c.id) && sh.closures.includes(c.id)).map((c) => (
                      <PillBtn key={c.id} on={c.id === config.closure} label={c.label} onClick={() => patch({ closure: c.id, initialsAt: config.initialsAt === 'flap' && !bagHasFlap({ shape: config.shape, closure: c.id }) ? 'corner' : config.initialsAt })} />
                    ))}
                  </div>
                </Sec>
                <Sec title="Hardware">
                  <div className={css.swl}>
                    {BAG_METALS.filter((m) => o.metals.includes(m.id)).map((m) => (
                      <button key={m.id} type="button" role="radio" aria-checked={m.id === config.metal} className={css.sw} onClick={() => patch({ metal: m.id })}>
                        <i style={{ background: m.hex }} />
                        <b>{m.label}</b>
                      </button>
                    ))}
                  </div>
                </Sec>
                <Sec title="Strap">
                  <div className={css.pills} role="radiogroup" aria-label="Strap">
                    {BAG_STRAPS.filter((s) => s.id === 'none' || o.straps.includes(s.id)).map((s) => (
                      <PillBtn key={s.id} on={s.id === config.strap} label={s.label} onClick={() => patch({ strap: s.id, strapCm: s.len?.[2] ?? 0 })} />
                    ))}
                  </div>
                  {strapLen && atLeast('complete') ? (
                    <label className={css.box}>
                      <input // field-ok: the strap's length, a slider beside its number
                        type="range"
                        min={strapLen[0]}
                        max={strapLen[1]}
                        step={1}
                        value={config.strapCm}
                        aria-label="Strap length in cm"
                        onChange={(e) => patch({ strapCm: Number(e.target.value) })}
                      />
                      <small>
                        {config.strapCm} cm{config.strap === 'wrist' ? ' round' : ''}
                      </small>
                    </label>
                  ) : null}
                </Sec>
              </>
            ) : null}

            {step === 'details' ? (
              <>
                {o.lace ? (
                  <Sec title="Lace">
                    <div className={css.pills} role="radiogroup" aria-label="Lace">
                      {BAG_LACES.map((l) => (
                        <PillBtn key={l.id} on={l.id === config.lace} label={l.label} onClick={() => patch({ lace: l.id, matched: false })} />
                      ))}
                    </div>
                  </Sec>
                ) : null}
                {o.beads.length ? (
                  <Sec title="Beading">
                    <div className={css.pills} role="radiogroup" aria-label="Beading">
                      {BAG_BEADS.filter((b) => b.id === 'none' || o.beads.includes(b.id)).map((b) => (
                        <PillBtn key={b.id} on={b.id === config.beads} label={b.label} onClick={() => patch({ beads: b.id })} />
                      ))}
                    </div>
                    {config.beads !== 'none' && atLeast('complete') ? (
                      <label className={css.box}>
                        <input // field-ok: how thick the beading is, a slider beside its share
                          type="range"
                          min={5}
                          max={100}
                          step={5}
                          value={Math.round(config.density * 100)}
                          aria-label="How much beading"
                          onChange={(e) => patch({ density: Number(e.target.value) / 100 })}
                        />
                        <small>
                          {Math.round(config.density * 100)}% · at most {BAG_BEAD_CAP} on one bag
                        </small>
                      </label>
                    ) : null}
                  </Sec>
                ) : null}
                {o.flowers ? (
                  <Sec title="Fabric flowers">
                    <Toggle on={config.flowers} label="Add fabric flowers" onClick={() => patch({ flowers: !config.flowers })} />
                  </Sec>
                ) : null}
                {o.initials || o.monogram ? (
                  <Sec title="Initials" hint="Optional">
                    {o.monogram && data.monogramText ? (
                      <Toggle on={config.monogram} label={`Use your event monogram · ${data.monogramText}`} onClick={() => patch({ monogram: !config.monogram })} />
                    ) : null}
                    {o.initials && !config.monogram ? (
                      <label className={css.box}>
                        <input // field-ok: up to three letters, stitched on the bag
                          value={config.initials}
                          maxLength={3}
                          aria-label="Initials"
                          onChange={(e) => patch({ initials: cleanInitials(e.target.value) })}
                        />
                        <small>Up to 3 letters</small>
                      </label>
                    ) : null}
                    {config.monogram || config.initials ? (
                      <>
                        <div className={css.pills} role="radiogroup" aria-label="Where">
                          {BAG_INITIALS_AT.filter((x) => x.id !== 'flap' || hasFlap).map((x) => (
                            <PillBtn key={x.id} on={x.id === config.initialsAt} label={x.label} onClick={() => patch({ initialsAt: x.id })} />
                          ))}
                        </div>
                        <div className={css.pills} role="radiogroup" aria-label="Thread">
                          {BAG_THREADS.map((x) => (
                            <PillBtn key={x.id} on={x.id === config.thread} label={x.label} small="thread" onClick={() => patch({ thread: x.id })} />
                          ))}
                        </div>
                      </>
                    ) : null}
                  </Sec>
                ) : null}
                {o.label ? (
                  <Sec title="Inside">
                    <Toggle on={config.label} label={`${data.shopName}’s label inside`} onClick={() => patch({ label: !config.label })} />
                  </Sec>
                ) : null}
                <Sec title="Anything else your bag maker should know?" hint="Optional">
                  <label className={css.area}>
                    <textarea // field-ok: the design's own notes, sent with it — a long-text box, not a form field
                      value={config.notes}
                      maxLength={BAG_NOTES_MAX}
                      rows={3}
                      aria-label="Anything else your bag maker should know?"
                      onChange={(e) => patch({ notes: e.target.value.slice(0, BAG_NOTES_MAX) })}
                    />
                    <small>Sent with your design · {BAG_NOTES_MAX - config.notes.length} letters</small>
                  </label>
                </Sec>
              </>
            ) : null}

            {step === 'copies' ? (
              <Sec title="Bags for your entourage" hint={`the same bag, up to ${o.copies.max} in all`}>
                <p className={css.note}>Each copy is your design with its own name{o.copies.colourPerCopy ? ', initials and colour' : ' and initials'}.</p>
                {config.copies.map((c, i) => (
                  <div key={i} className={css.tier} data-bag-copy={i}>
                    <PickMenu
                      label="For"
                      value={c.role}
                      options={BAG_COPY_ROLES.map((r) => ({ key: r, label: r }))}
                      onPick={(role) => patch({ copies: config.copies.map((x, k) => (k === i ? { ...x, role } : x)) })}
                    />
                    <label className={css.box}>
                      <input // field-ok: the copy's own name, stitched or tagged on her bag
                        value={c.name}
                        maxLength={40}
                        aria-label={`Name on copy ${i + 1}`}
                        placeholder={o.copies.nameRequired ? 'Name (needed)' : 'Name'}
                        onChange={(e) => {
                          const name = e.target.value.slice(0, 40);
                          patch({ copies: config.copies.map((x, k) => (k === i ? { ...x, name, initials: x.initials && x.initials !== initialsOf(x.name) ? x.initials : initialsOf(name) } : x)) });
                        }}
                      />
                      <small>{c.initials || 'no initials'}</small>
                    </label>
                    {o.copies.colourPerCopy ? (
                      <PickMenu
                        label="Colour"
                        value={c.colour?.hex ?? ''}
                        options={[{ key: '', label: 'Same as hers' }, ...colours.map((x) => ({ key: x.hex, label: x.name }))]}
                        onPick={(k) => patch({ copies: config.copies.map((x, n) => (n === i ? { ...x, colour: colours.find((y) => y.hex === k) ? { hex: k, name: colours.find((y) => y.hex === k)!.name } : null } : x)) })}
                      />
                    ) : null}
                    <button type="button" className={css.iconBtn} aria-label={`Remove copy ${i + 1}`} onClick={() => patch({ copies: config.copies.filter((_, k) => k !== i) })}>
                      <Trash2 aria-hidden className="h-4 w-4" />
                    </button>
                  </div>
                ))}
                {config.copies.length + 1 < o.copies.max ? (
                  <ActionButton
                    tone="neutral"
                    icon={Plus}
                    label="Add a copy"
                    onClick={() => patch({ copies: [...config.copies, { role: config.copies.length ? 'Bridesmaid' : 'Maid of honour', name: '', initials: '', colour: null }] })}
                    data-bag-add-copy=""
                  />
                ) : null}
              </Sec>
            ) : null}

            {step === 'check' ? (
              <Sec title="Check your bag">
                <ul className={css.note} data-bag-checks={`${checks.blocks.length}/${checks.warns.length}`}>
                  {checks.blocks.map((t) => (
                    <li key={t} className={css.warn}>
                      <AlertCircle aria-hidden className="h-3.5 w-3.5" /> {t}
                    </li>
                  ))}
                  {checks.warns.map((t) => (
                    <li key={t}>⚠ {t}</li>
                  ))}
                  {checks.oks.map((t) => (
                    <li key={t}>
                      <Check aria-hidden className="inline h-3.5 w-3.5" /> {t}
                    </li>
                  ))}
                </ul>
              </Sec>
            ) : null}
          </div>

          <footer className={css.bar}>
            {send.s === 'sent' ? (
              <div className={css.sent} role="status" data-bag-sent="">
                <Check aria-hidden className="h-4 w-4 flex-none" />
                <span>Sent to {data.shopName} — your design is in the message.</span>
                <ActionButton tone="neutral" icon={MessageCircle} label="View the conversation" onClick={onClose} />
              </div>
            ) : (
              <>
                <div className={css.tot}>
                  <small>{config.copies.length ? `${config.copies.length + 1} bags` : 'One bag'}</small>
                  <small>{BAG_PRICED_IN_CHAT}</small>
                </div>
                {preview ? (
                  <ActionButton tone="neutral" icon={Send} label="Preview: sending is off" disabled data-bag-preview="" />
                ) : (
                  <ActionButton
                    tone="brand"
                    main
                    icon={Send}
                    label={send.s === 'sending' ? 'Sending…' : send.s === 'failed' ? 'Send again' : `Send to ${data.shopName}`}
                    onClick={doSend}
                    disabled={checks.blocks.length > 0 || send.s === 'sending'}
                    data-bag-send=""
                  />
                )}
              </>
            )}
            {checks.blocks.length && send.s !== 'sent' ? (
              <p className={css.warn} role="status">
                <AlertCircle aria-hidden className="h-3.5 w-3.5" /> {checks.blocks[0]}
              </p>
            ) : null}
            {send.s === 'failed' ? (
              <p className={css.warn} role="alert" data-bag-not-sent="">
                <AlertCircle aria-hidden className="h-3.5 w-3.5" /> Not delivered: {send.message}
              </p>
            ) : null}
          </footer>
        </div>
      </div>
    </>
  );
}

/** "Ivory · Duchess satin · Alençon lace" — what Match my gown takes from her gown. */
function g(m: NonNullable<BagOpenRead['gown']>): string {
  return [m.colour.name, m.fabricName, m.laceName ? `${m.laceName} lace` : null].filter(Boolean).join(' · ');
}

function Sec({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className={css.sec}>
      <h3 className={css.lab}>
        {title} {hint ? <span className={css.hint}>{hint}</span> : null}
      </h3>
      {children}
    </section>
  );
}

function PillBtn({ on, label, small, onClick }: { on: boolean; label: string; small?: string; onClick: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={on} className={css.pill} onClick={onClick}>
      <b>{label}</b>
      {small ? <small>{small}</small> : null}
    </button>
  );
}

function Toggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} className={css.pill} onClick={onClick}>
      <b>{label}</b>
      <small>{on ? 'On' : 'Off'}</small>
    </button>
  );
}
