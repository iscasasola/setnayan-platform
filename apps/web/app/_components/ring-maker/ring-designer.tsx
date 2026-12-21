'use client';

/**
 * 💍 DESIGN A RING — the Ring Maker's designer (specs RING_MAKER_PLAN_2026-12-12 §4 · §5 · §6; owner 21 Dec 2026:
 * *"make ring maker and other makers live"*). It follows the Shoe and Cake Makers' designer frame: the 3D beside the
 * steps on a wide screen, one bar at the bottom, one thing per screen, one main button. It rises through the ONE full
 * screen (`RiseScreen`, `bare`).
 *
 * The steps, design first and size last (owner 12 Dec, §11.1): The set · Each piece · Metal & finish · Fit together ·
 * Engraving · Size & hand · Check · Send. Three levels (Basic, Complete, Expert). Only what the jeweller has put in
 * their library shows (`offer`), and the design is kept inside it (`fitRingConfig`).
 *
 * The set's rules (§5) are kept true for every set: one inner size per hand (a different size needs Expert); a band
 * beside a low setting is curved from the setting's own outline, or straight with the gap said; a stone bigger than its
 * setting allows blocks the send. The 3D measures the fit; `ringChecks` says the rest; the server asks the blocks again.
 *
 * 💰 The couple never sees a cost (§3): the jeweller prices the design in the chat. 🛡 Opened by the chat's doors (after
 * the server's gated `open`), and by Admin › Studio › Makers as a preview (Send off, nothing saved).
 */
import dynamic from 'next/dynamic';
import { useMemo, useRef, useState } from 'react';
import { RiseScreen, useRiseClose } from '@/app/_components/rise/rise-screen';
import { AlertCircle, ArrowLeft, ArrowRight, Check, Gem, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { formatCount } from '@/lib/format-number';
import { MakerCornerMark } from '@/app/_components/plan3d/kit/maker-brand';
import { MAKER_BRAND_DEFAULT, type MakerBrand } from '@/lib/maker-brand';
import {
  RING_BAND,
  RING_DRAWN_MM,
  RING_DSIZE_MM,
  RING_ENGRAVE_MAX,
  RING_FINISHES,
  RING_GEMS,
  RING_HEIGHTS,
  RING_LEVELS,
  RING_MAX_PIECES,
  RING_METALS,
  RING_NOTES_MAX,
  RING_PRESETS,
  RING_PRESET_KEYS,
  RING_PROFILES,
  RING_ROWS,
  RING_SETTINGS,
  RING_SHAPES,
  RING_SIZE_MM,
  RING_SIZE_WAYS,
  RING_STONE_MM,
  RING_TIPS,
  RING_TONES,
  f1,
  fingerOrder,
  fitRingConfig,
  fullRingOffer,
  handName,
  newRingBand,
  pieceName,
  ringChecks,
  stackOf,
  startingRingConfig,
  stoneWords,
  wearersOf,
  type RingConfig,
  type RingHand,
  type RingOffer,
  type RingPiece,
  type RingPresetKey,
  sanitizeRingConfig,
} from '@/lib/ring-config';
import { ringDesignOf, ringSizeWords, type RingSizeScale } from '@/lib/ring-maker';
import type { RingHandFits, RingLook } from '@/lib/ring-3d/types';
import type { RingFigureHandle } from './ring-figure-3d';
import base from '../cake-maker/cake-designer.module.css';
import css from './ring-designer.module.css';

const RingFigure3D = dynamic(() => import('./ring-figure-3d'), { ssr: false, loading: () => null });

type Step = 'set' | 'piece' | 'metal' | 'fit' | 'engrave' | 'size' | 'check' | 'send';
const STEPS: readonly Step[] = ['set', 'piece', 'metal', 'fit', 'engrave', 'size', 'check', 'send'];
const STEP_NAME: Record<Step, string> = { set: 'The set', piece: 'Each piece', metal: 'Metal & finish', fit: 'Fit together', engrave: 'Engraving', size: 'Size & hand', check: 'Check', send: 'Send' };
/** The two-tone swatch: half yellow gold, half white gold, read from the catalogue's own colours. */
const TWO_TONE_SWATCH = `linear-gradient(90deg,${RING_METALS.find((m) => m.id === 'yellow')?.hex} 50%,${RING_METALS.find((m) => m.id === 'white')?.hex} 50%)`;

export type RingSendResult = { ok: true } | { ok: false; message: string };
type SendState = { s: 'idle' } | { s: 'sending' } | { s: 'sent' } | { s: 'failed'; message: string };
type SizeMode = 'menu' | 'measured';

export type RingDesignerProps = {
  /** The jeweller the ring is designed with. */
  shopName: string;
  onClose: () => void;
  /** What the jeweller offers (their library). Absent: everything the maker can draw (the admin preview). */
  offer?: RingOffer;
  /** The jeweller's size scale, for the size label beside the mm. */
  sizeScale?: RingSizeScale | null;
  /** With `send`: the last button sends the design to the jeweller. */
  send?: (config: RingConfig) => Promise<RingSendResult>;
  /** Start from this design (Open in Ring Maker) instead of a fresh set. */
  start?: RingConfig | null;
  /** The event's monogram letters, offered for the engraving. */
  monogramText?: string | null;
  /** 🛡 Admin › Studio › Makers: a Setnayan admin opens the maker on a sample shop. Nothing is sent or saved. */
  preview?: boolean;
  brand?: MakerBrand;
};

export function RingDesigner(props: RingDesignerProps) {
  return (
    <RiseScreen bare="Design a ring" kind="zoom" data="ring-designer" onClose={props.onClose}>
      <Designer {...props} />
    </RiseScreen>
  );
}

function Designer({ shopName, onClose, offer: offerProp, sizeScale = null, send, start = null, monogramText = null, preview = false, brand = MAKER_BRAND_DEFAULT }: RingDesignerProps) {
  const close = useRiseClose() ?? onClose;
  const offer = useMemo(() => offerProp ?? fullRingOffer(), [offerProp]);
  const [config, setConfig] = useState<RingConfig>(() => fitRingConfig(start ?? startingRingConfig(), offer));
  const [step, setStep] = useState<Step>('set');
  const [look, setLook] = useState<RingLook>({ view: 'front', cam: null, who: 'a', alone: false, sel: config.pieces[0]!.id, spin: false });
  const [sizeW, setSizeW] = useState<RingHand>('a');
  const [sizeMode, setSizeMode] = useState<SizeMode>('menu');
  const [fits, setFits] = useState<Partial<Record<RingHand, RingHandFits>>>({});
  const [no3d, setNo3d] = useState(false);
  const [state, setState] = useState<SendState>({ s: 'idle' });
  const [problem, setProblem] = useState<string | null>(null);
  const [still, setStill] = useState<{ at: 'making'; p: number } | { at: 'ready'; url: string; w: number; h: number; ms: number } | { at: 'failed' } | null>(null);
  const handle = useRef<RingFigureHandle | null>(null);
  const stillOff = useRef(false);

  const change = (next: (c: RingConfig) => RingConfig) => {
    setConfig((c) => fitRingConfig(next(c), offer));
    setProblem(null);
    if (state.s !== 'sending') setState({ s: 'idle' });
  };
  const sel = config.pieces.find((p) => p.id === look.sel) ?? config.pieces[0]!;
  const patchPiece = (id: string, over: Partial<RingPiece>) => change((c) => ({ ...c, preset: c.preset, pieces: c.pieces.map((p) => (p.id === id ? { ...p, ...over } : p)) }));
  const lvl = (n: number) => RING_LEVELS.findIndex((l) => l.id === config.level) >= n;
  const ws = wearersOf(config);
  const design = useMemo(() => ringDesignOf(config, sizeScale), [config, sizeScale]);
  const checks = useMemo(() => {
    const c = ringChecks(config);
    for (const w of ws) {
      const f = fits[w];
      if (!f) continue;
      const nm = ws.length > 1 ? `${handName(w)}: ` : '';
      for (const x of f.fits) {
        const p = config.pieces.find((q) => q.id === x.pid);
        if (!p) continue;
        const n = `${pieceName(p)}${p.role === 'enhancer' ? (x.side > 0 ? ' (upper side)' : ' (lower side)') : ''}`;
        if (x.mode === 'flush') c.oks.push(`${nm}${n}${x.under ? ' passes under the setting and sits flush.' : ' sits flush.'}`);
        else if (x.mode === 'curve') c.oks.push(`${nm}${n} curves ${f1(x.depth)} mm round the setting and sits flush. The curve is made from the ring’s own outline.`);
        else c.warns.push(`${nm}${n} is straight and cannot pass under the setting: it sits ${f1(x.gap)} mm away. Curve the band or raise the setting to close the gap.`);
      }
      if (f.raisedTo != null) c.warns.push(`${nm}the setting was raised to ${f1(f.raisedTo)} mm so the stone clears the finger.`);
      if (f.engLen > f.circ * 0.8) c.warns.push(`The engraving is long for this ring: ${f1(f.engLen)} mm of ${f1(f.circ)} mm.`);
    }
    return c;
  }, [config, fits, ws]);

  const goStep = (s: Step) => {
    setStep(s);
    setSizeMode('menu');
    setStill(null);
    stillOff.current = true;
    setLook((l) => ({
      ...l,
      spin: false,
      cam: s === 'engrave' ? 'inside' : null,
      view: s === 'engrave' && l.view === 'hand' ? 'front' : l.view,
      alone: s === 'piece' || s === 'check' ? l.alone : false,
    }));
  };
  const view = (v: 'front' | 'side' | 'hand') => setLook((l) => ({ ...l, view: v, cam: null, spin: false, alone: v === 'hand' ? false : l.alone, who: v === 'hand' && ws.includes(sel.w) ? sel.w : l.who }));

  const seeReal = async () => {
    const h = handle.current;
    if (!h) return;
    stillOff.current = false;
    setStill({ at: 'making', p: 0 });
    const r = await h.seeReal((p) => !stillOff.current && setStill({ at: 'making', p }), () => stillOff.current);
    if (stillOff.current) {
      if (r) URL.revokeObjectURL(r.url);
      return;
    }
    setStill(r ? { at: 'ready', ...r } : { at: 'failed' });
  };
  const closeStill = () => {
    stillOff.current = true;
    if (still?.at === 'ready') URL.revokeObjectURL(still.url);
    setStill(null);
  };

  const finish = async () => {
    if (state.s === 'sending') return;
    const checked = sanitizeRingConfig(config, offer);
    if (!checked.ok) return setProblem(checked.reason === 'blocked' ? 'Fix the items marked ✕ in Check, then send.' : 'This design could not be checked. Start it again.');
    if (!send || preview) return;
    setState({ s: 'sending' });
    try {
      const r = await send(checked.config);
      setState(r.ok ? { s: 'sent' } : { s: 'failed', message: r.message });
    } catch {
      setState({ s: 'failed', message: 'Your design didn’t go across. It is kept here. Send it again.' });
    }
  };

  const label = `Your rings in 3D: ${design.title}. Drag to turn them.`;
  const stage = (
    <div className={`${base.stage} ${css.stageBox}`}>
      {no3d ? (
        <p className={css.no3d}>This device can’t draw the 3D. Your design is still described in words in Send.</p>
      ) : (
        <RingFigure3D config={config} look={look} onFits={setFits} onNo3d={() => setNo3d(true)} brand={brand} label={label} onHandle={(h) => (handle.current = h)} />
      )}
      <div className={css.views} role="group" aria-label="View">
        {(['front', 'side', 'hand'] as const).map((v) => (
          <button key={v} type="button" aria-pressed={look.view === v && !look.cam} onClick={() => view(v)}>
            {v === 'front' ? 'Front' : v === 'side' ? 'Side' : 'On the hand'}
          </button>
        ))}
        {look.view === 'hand' && ws.length > 1
          ? ws.map((w) => (
              <button key={w} type="button" aria-pressed={look.who === w} onClick={() => setLook((l) => ({ ...l, who: w }))}>
                {handName(w)}
              </button>
            ))
          : null}
      </div>
      <MakerCornerMark logoUrl={brand.logoUrl} shopName={shopName} maker="ring" />
      {still ? (
        <div className={css.still} role="region" aria-label="See it real" data-ring-still={still.at}>
          {still.at === 'ready' ? (
            // eslint-disable-next-line @next/next/no-img-element -- a picture made on this device (an object URL)
            <img src={still.url} alt={`A finer still of your rings: ${design.title}`} />
          ) : (
            <p role="status">{still.at === 'making' ? `Making the picture… ${Math.round(still.p * 100)}%` : 'The picture could not be made on this device. Your live 3D view is unchanged.'}</p>
          )}
          <div className={css.stillBar}>
            {still.at === 'ready' ? <span>A finer still, {formatCount(still.w)} × {formatCount(still.h)}</span> : null}
            <ActionButton tone="neutral" icon={X} label="Close" onClick={closeStill} />
          </div>
        </div>
      ) : null}
    </div>
  );

  const pieceTabs =
    config.pieces.length > 1 ? (
      <div className={base.pills} role="radiogroup" aria-label="Which piece">
        {config.pieces.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={p.id === sel.id} className={base.chipBtn} onClick={() => setLook((l) => ({ ...l, sel: p.id, who: p.w }))}>
            {pieceName(p)}
          </button>
        ))}
      </div>
    ) : null;

  const size = (w: RingHand) => config.who[w];
  const setWho = (w: RingHand, over: Partial<RingConfig['who']['a']>) => change((c) => ({ ...c, who: { ...c.who, [w]: { ...c.who[w], ...over } } }));
  const sizeHand = ws.includes(sizeW) ? sizeW : ws[0]!;
  const blocked = checks.blocks.length > 0;

  return (
    <div className={`${base.root} ${css.root}`} data-ring-designer="">
      <header className={base.head}>
        <button type="button" className={`${base.iconBtn} ${base.phoneOnly}`} aria-label="Close" onClick={close}>
          <X aria-hidden className="h-5 w-5" />
        </button>
        <button type="button" className={`${base.iconBtn} ${base.wideOnly}`} aria-label="Back" onClick={close}>
          <ArrowLeft aria-hidden className="h-5 w-5" />
        </button>
        <span className={base.headT}>
          <h2 id="ring-designer-h">Design a ring</h2>
          <small>{preview ? `${shopName} · nothing is sent or saved` : shopName}</small>
        </span>
        <button
          type="button"
          className={base.reset}
          data-ring-reset=""
          onClick={() => {
            const fresh = fitRingConfig(startingRingConfig(), offer);
            setConfig(fresh);
            setLook({ view: 'front', cam: null, who: 'a', alone: false, sel: fresh.pieces[0]!.id, spin: false });
            goStep('set');
            setProblem(null);
            setState({ s: 'idle' });
          }}
        >
          <RotateCcw aria-hidden className="h-4 w-4" />
          Start over
        </button>
      </header>

      <div className={base.split}>
        <div className={base.stageCol}>
          {stage}
          <p className={base.cap}>{design.title}</p>
        </div>

        <div className={base.panel}>
          <nav className={base.steps} aria-label="Steps">
            {STEPS.map((s) => (
              <button key={s} type="button" aria-pressed={s === step} className={base.stepBtn} onClick={() => goStep(s)}>
                {STEP_NAME[s]}
              </button>
            ))}
          </nav>

          <div className={base.body}>
            {step === 'set' ? (
              <>
                <Sec title="What are you making?" hint="Change every piece on the next screens">
                  <div className={base.pills} role="radiogroup" aria-label="The set" data-ring-presets="">
                    {RING_PRESET_KEYS.map((k: RingPresetKey) => (
                      <button
                        key={k}
                        type="button"
                        role="radio"
                        aria-checked={config.preset === k}
                        className={base.pill}
                        onClick={() => {
                          const pieces = RING_PRESETS[k].make();
                          change((c) => ({ ...c, preset: k, pieces, engrave: { text: c.engrave.text, pid: null } }));
                          setLook((l) => ({ ...l, sel: pieces[0]!.id, alone: false, who: 'a' }));
                        }}
                      >
                        <b>{RING_PRESETS[k].label}</b>
                        <small>
                          {formatCount(RING_PRESETS[k].count)} {RING_PRESETS[k].count > 1 ? 'pieces' : 'piece'} · {RING_PRESETS[k].line}
                        </small>
                      </button>
                    ))}
                  </div>
                </Sec>
                <Sec title="How much do you want to choose?">
                  <Pills label="Level" list={RING_LEVELS} value={config.level} onPick={(level) => change((c) => ({ ...c, level }))} />
                  <p className={base.note}>Basic keeps it simple. Complete adds the band’s thickness and a piece in its own metal. Expert adds a different size for one piece.</p>
                </Sec>
              </>
            ) : null}

            {step === 'piece' ? (
              <>
                {pieceTabs}
                {sel.role === 'eng' ? (
                  <>
                    <Sec title="Centre stone">
                      <Pills
                        label="Stone shape"
                        list={RING_SHAPES.filter((s) => offer.shapes.includes(s.id))}
                        value={sel.shape}
                        onPick={(shape) => {
                          // Keep the stone's width when the shape changes (the prototype's rule).
                          const from = RING_SHAPES.find((s) => s.id === sel.shape)!;
                          const to = RING_SHAPES.find((s) => s.id === shape)!;
                          const stone = Math.min(RING_STONE_MM.max, Math.max(RING_STONE_MM.min, Math.round(((sel.stone / from.r) * to.r) * 10) / 10));
                          patchPiece(sel.id, { shape, stone });
                        }}
                      />
                      <Range id="ring-stone" label="Size" value={sel.stone} min={RING_STONE_MM.min} max={RING_STONE_MM.max} step={0.1} out={stoneWords(sel)} onChange={(stone) => patchPiece(sel.id, { stone })} />
                      <Pills label="Stone" list={RING_GEMS.filter((g) => offer.gems.includes(g.id))} value={config.gem} onPick={(gem) => change((c) => ({ ...c, gem }))} />
                    </Sec>
                    <Sec title="Setting">
                      <Pills label="Setting" list={RING_SETTINGS.filter((s) => offer.settings.includes(s.id))} value={sel.setting} onPick={(setting) => patchPiece(sel.id, { setting })} />
                      {sel.setting !== 'bezel' ? (
                        <div className={css.row}>
                          <span className={base.sub}>Prongs</span>
                          <Pills label="Prongs" list={[{ id: '4', label: '4' }, { id: '6', label: '6' }]} value={String(sel.prongs)} onPick={(n) => patchPiece(sel.id, { prongs: n === '6' ? 6 : 4 })} />
                        </div>
                      ) : null}
                      <div className={css.row}>
                        <span className={base.sub}>Height</span>
                        <Pills label="Height" list={RING_HEIGHTS} value={sel.height} onPick={(height) => patchPiece(sel.id, { height })} />
                      </div>
                    </Sec>
                  </>
                ) : null}
                <Sec title="Band">
                  <Pills label="Band shape" list={RING_PROFILES.filter((p) => offer.profiles.includes(p.id))} value={sel.profile} onPick={(profile) => patchPiece(sel.id, { profile })} />
                  <Range id="ring-width" label="Width" value={sel.width} min={RING_BAND.width.min} max={RING_BAND.width.max} step={0.1} out={`${f1(sel.width)} mm`} onChange={(width) => patchPiece(sel.id, { width })} />
                  {lvl(1) ? <Range id="ring-thick" label="Thickness" value={sel.thick} min={RING_BAND.thick.min} max={RING_BAND.thick.max} step={0.1} out={`${f1(sel.thick)} mm`} onChange={(thick) => patchPiece(sel.id, { thick })} /> : null}
                </Sec>
                <Sec title="Stones on the band">
                  <Pills label="Stones on the band" list={RING_ROWS.filter((r) => offer.rows.includes(r.id))} value={sel.row} onPick={(row) => patchPiece(sel.id, { row })} />
                </Sec>
                {config.pieces.length > 1 ? (
                  <button type="button" className={base.chipBtn} role="switch" aria-checked={!!look.alone} onClick={() => setLook((l) => ({ ...l, alone: !l.alone, view: l.view === 'hand' ? 'front' : l.view }))}>
                    Show this piece alone
                  </button>
                ) : null}
              </>
            ) : null}

            {step === 'metal' ? (
              <>
                <Sec title="Metal" hint={`The whole set shares one${lvl(1) ? ', unless you change a piece on purpose' : ''}`}>
                  <div className={base.swl} role="radiogroup" aria-label="Metal">
                    {RING_METALS.filter((m) => offer.metals.includes(m.id)).map((m) => (
                      <button key={m.id} type="button" role="radio" aria-checked={config.metal === m.id} className={base.sw} onClick={() => change((c) => ({ ...c, metal: m.id }))}>
                        <i style={{ background: m.id === 'two' ? TWO_TONE_SWATCH : m.hex }} />
                        <b>{m.label}</b>
                      </button>
                    ))}
                  </div>
                </Sec>
                <Sec title="Finish">
                  <Pills label="Finish" list={RING_FINISHES.filter((f) => offer.finishes.includes(f.id))} value={config.finish} onPick={(finish) => change((c) => ({ ...c, finish }))} />
                </Sec>
                {lvl(1) && config.pieces.length > 1 ? (
                  <Sec title="Change one piece on purpose">
                    {config.pieces.map((p) => (
                      <div key={p.id} className={css.row}>
                        <b style={{ flex: '1 1 120px' }}>{pieceName(p)}</b>
                        <PickMenu
                          label={`${pieceName(p)} metal`}
                          value={p.metal ?? ''}
                          options={[{ key: '', label: 'Same metal' }, ...RING_METALS.filter((m) => offer.metals.includes(m.id)).map((m) => ({ key: m.id, label: m.label }))]}
                          onPick={(k) => patchPiece(p.id, { metal: (k || null) as RingPiece['metal'] })}
                        />
                        <PickMenu
                          label={`${pieceName(p)} finish`}
                          value={p.finish ?? ''}
                          options={[{ key: '', label: 'Same finish' }, ...RING_FINISHES.filter((f) => offer.finishes.includes(f.id)).map((f) => ({ key: f.id, label: f.label }))]}
                          onPick={(k) => patchPiece(p.id, { finish: (k || null) as RingPiece['finish'] })}
                        />
                      </div>
                    ))}
                  </Sec>
                ) : null}
              </>
            ) : null}

            {step === 'fit' ? <FitStep config={config} fits={fits} checks={checks} lvl={lvl} change={change} patchPiece={patchPiece} onSel={(id) => setLook((l) => ({ ...l, sel: id }))} /> : null}

            {step === 'engrave' ? (
              offer.engraving ? (
                <>
                  <Sec title="Engraving" hint="Inside the band">
                    <input // field-ok: the words engraved inside the band — a short line beside its letter limit, as the Cake Maker's piped message
                      className={css.num}
                      style={{ width: '100%' }}
                      type="text"
                      maxLength={RING_ENGRAVE_MAX}
                      value={config.engrave.text}
                      aria-label="Engraving text"
                      placeholder={`Type up to ${RING_ENGRAVE_MAX} letters`}
                      onChange={(e) => change((c) => ({ ...c, engrave: { ...c.engrave, text: e.target.value.slice(0, RING_ENGRAVE_MAX) } }))}
                    />
                    {monogramText ? (
                      <div className={css.row}>
                        <button type="button" className={base.chipBtn} onClick={() => change((c) => ({ ...c, engrave: { ...c.engrave, text: monogramText.slice(0, RING_ENGRAVE_MAX) } }))}>
                          Use your monogram: {monogramText}
                        </button>
                      </div>
                    ) : null}
                    <p className={base.note}>A name, a date or your monogram. The view turns to the inside of the ring while you type.</p>
                  </Sec>
                  {config.pieces.length > 1 ? (
                    <Sec title="On which piece">
                      <Pills label="On which piece" list={config.pieces.map((p) => ({ id: p.id, label: pieceName(p) }))} value={config.engrave.pid ?? config.pieces[0]!.id} onPick={(pid) => change((c) => ({ ...c, engrave: { ...c.engrave, pid } }))} />
                    </Sec>
                  ) : null}
                </>
              ) : (
                <p className={base.note}>{shopName} does not engrave. Say it in Send if you would like something inside the band.</p>
              )
            ) : null}

            {step === 'size' ? (
              <>
                {ws.length > 1 ? <Pills label="Whose size" list={ws.map((w) => ({ id: w, label: handName(w) }))} value={sizeHand} onPick={(w) => (setSizeW(w), setSizeMode('menu'), setLook((l) => ({ ...l, who: w })))} /> : null}
                <p className={base.sub} data-ring-size={size(sizeHand).size ?? 'unsure'}>
                  {handName(sizeHand)}: {size(sizeHand).size ? `${ringSizeWords(sizeScale, size(sizeHand).size)} (${f1(size(sizeHand).size! / Math.PI)} mm across)` : 'Not sure yet. The card will say “size to confirm”.'}
                </p>
                {sizeMode === 'menu' ? (
                  <>
                    <Sec title="How do you want to find the size?">
                      <div className={base.pills} role="radiogroup" aria-label="How to find the size">
                        {RING_SIZE_WAYS.filter((x) => x.id === 'measured' || x.id === 'unsure').map((x) => (
                          <button
                            key={x.id}
                            type="button"
                            role="radio"
                            aria-checked={size(sizeHand).how === x.id}
                            className={base.pill}
                            onClick={() => {
                              if (x.id === 'unsure') setWho(sizeHand, { how: 'unsure', size: null });
                              else setSizeMode('measured');
                            }}
                          >
                            <b>{x.label}</b>
                            <small>{x.line}</small>
                          </button>
                        ))}
                      </div>
                      <p className={base.note}>The size number is your jeweller’s own label for these millimetres. Every piece on this hand uses the one size.</p>
                    </Sec>
                    <Sec title={`${handName(sizeHand)}’s hand`}>
                      <Pills label="Hand" list={[{ id: 'slender', label: 'Slender hand' }, { id: 'broad', label: 'Broad hand' }] as const} value={size(sizeHand).build} onPick={(build) => setWho(sizeHand, { build })} />
                      <div className={css.tones} role="group" aria-label="Skin tone">
                        {RING_TONES.map((c, i) => (
                          <button key={c} type="button" className={css.tone} aria-pressed={size(sizeHand).tone === i} aria-label={`Skin tone ${i + 1}`} style={{ background: c }} onClick={() => setWho(sizeHand, { tone: i })} />
                        ))}
                      </div>
                      <div className={css.row}>
                        <button type="button" className={base.chipBtn} onClick={() => (setLook((l) => ({ ...l, who: sizeHand })), view('hand'))}>
                          See it on the hand
                        </button>
                      </div>
                    </Sec>
                  </>
                ) : (
                  <MeasuredSize
                    start={size(sizeHand).size ?? RING_DRAWN_MM[sizeHand]}
                    onUse={(mm) => {
                      setWho(sizeHand, { how: 'measured', size: mm });
                      setSizeMode('menu');
                    }}
                    onBack={() => setSizeMode('menu')}
                  />
                )}
              </>
            ) : null}

            {step === 'check' ? (
              <>
                <div className={css.row} role="group" aria-label="Look">
                  <button type="button" className={base.chipBtn} aria-pressed={look.view === 'hand' && !look.cam} onClick={() => view('hand')}>
                    On the hand
                  </button>
                  <button type="button" className={base.chipBtn} aria-pressed={!!look.spin} onClick={() => setLook((l) => ({ ...l, spin: !l.spin }))}>
                    Turntable
                  </button>
                  <button type="button" className={base.chipBtn} aria-pressed={look.cam === 'close'} onClick={() => setLook((l) => ({ ...l, cam: l.cam === 'close' ? null : 'close', view: l.view === 'hand' ? 'front' : l.view }))}>
                    Close look at the setting
                  </button>
                  {config.pieces.length > 1 ? (
                    <button type="button" className={base.chipBtn} aria-pressed={!!look.alone} onClick={() => setLook((l) => ({ ...l, alone: !l.alone, view: l.view === 'hand' ? 'front' : l.view }))}>
                      One piece alone
                    </button>
                  ) : null}
                  {!no3d ? <ActionButton tone="neutral" icon={Sparkles} label="See it real" onClick={seeReal} disabled={still?.at === 'making'} data-ring-see-real="" /> : null}
                </div>
                {look.alone ? pieceTabs : null}
                <CheckLines checks={checks} />
                {blocked ? <p className={base.note}>Fix the items marked ✕ before sending.</p> : null}
              </>
            ) : null}

            {step === 'send' ? (
              <>
                <Sec title="Your design">
                  <dl className={css.sum} data-ring-summary="">
                    {design.rows.map((r) => (
                      <Row key={r.label} label={r.label} words={r.words} />
                    ))}
                  </dl>
                  <p className={base.note}>{shopName} prices this design in the chat. A new version replaces the old one.</p>
                </Sec>
                <Sec title="Anything else your jeweller should know?" hint="Optional">
                  <label className={base.area}>
                    <textarea // field-ok: the design's own notes, kept with it: a long-text box, not a form field
                      value={config.notes}
                      maxLength={RING_NOTES_MAX}
                      rows={3}
                      aria-label="Anything else your jeweller should know?"
                      onChange={(e) => change((c) => ({ ...c, notes: e.target.value.slice(0, RING_NOTES_MAX) }))}
                    />
                    <small>{formatCount(RING_NOTES_MAX - config.notes.length)} letters left</small>
                  </label>
                </Sec>
                {blocked ? <CheckLines checks={{ blocks: checks.blocks, warns: [], oks: [] }} /> : null}
              </>
            ) : null}
          </div>

          <footer className={base.bar}>
            {state.s === 'sent' ? (
              <div className={base.sent} role="status" data-ring-sent="">
                <Check aria-hidden className="h-4 w-4 flex-none" />
                <span>Sent to {shopName}. Your design is in the message.</span>
                <ActionButton tone="neutral" icon={X} label="Close" onClick={close} />
              </div>
            ) : (
              <>
                <div className={base.tot}>
                  <small>Your set</small>
                  <b data-ring-title="">{design.title}</b>
                  <small>{shopName} prices it in the chat</small>
                </div>
                {step !== 'send' ? (
                  <ActionButton tone="brand" main icon={ArrowRight} label={`Next: ${STEP_NAME[STEPS[STEPS.indexOf(step) + 1]!]}`} onClick={() => goStep(STEPS[STEPS.indexOf(step) + 1]!)} data-ring-next="" />
                ) : !send || preview ? (
                  <ActionButton tone="neutral" icon={Send} label="Preview: sending is off" disabled data-ring-preview="" />
                ) : (
                  <ActionButton
                    tone="brand"
                    main
                    icon={Send}
                    label={state.s === 'sending' ? 'Sending…' : state.s === 'failed' ? 'Send again' : `Send to ${shopName}`}
                    onClick={finish}
                    disabled={state.s === 'sending' || blocked}
                    data-ring-send=""
                  />
                )}
              </>
            )}
            {state.s === 'failed' ? (
              <p className={base.warn} role="alert" data-ring-not-sent="">
                <AlertCircle aria-hidden className="h-3.5 w-3.5" /> Not delivered: {state.message}
              </p>
            ) : null}
            {problem ? (
              <p className={base.warn} role="alert" data-ring-problem="">
                <AlertCircle aria-hidden className="h-3.5 w-3.5" /> {problem}
              </p>
            ) : null}
          </footer>
        </div>
      </div>
    </div>
  );
}

function FitStep({
  config,
  fits,
  checks,
  lvl,
  change,
  patchPiece,
  onSel,
}: {
  config: RingConfig;
  fits: Partial<Record<RingHand, RingHandFits>>;
  checks: ReturnType<typeof ringChecks>;
  lvl: (n: number) => boolean;
  change: (next: (c: RingConfig) => RingConfig) => void;
  patchPiece: (id: string, over: Partial<RingPiece>) => void;
  onSel: (id: string) => void;
}) {
  const st = stackOf(config, 'a');
  const eng = st.find((p) => p.role === 'eng');
  const add = (pos: 'above' | 'below') =>
    change((c) => {
      const p = newRingBand(c, pos);
      onSel(p.id);
      return { ...c, preset: 'custom', pieces: [...c.pieces, p] };
    });
  if (config.pieces.length < 2) {
    return (
      <>
        <p className={base.note}>This is one ring, so there is nothing to fit.</p>
        {eng ? (
          <div className={css.row}>
            <ActionButton tone="neutral" icon={Gem} label="Add a band below" onClick={() => add('below')} />
            <ActionButton tone="neutral" icon={Gem} label="Add a band above" onClick={() => add('above')} />
          </div>
        ) : null}
      </>
    );
  }
  const lines = { blocks: checks.blocks, oks: checks.oks.filter((t) => /size|flush|metal/.test(t)), warns: checks.warns.filter((t) => /straight|different size|Mixed|raised/.test(t)) };
  if (!eng) {
    return (
      <>
        <CheckLines checks={lines} />
        <p className={base.note}>These bands are worn on different hands, so each keeps its own size. They share the metal and the finish.</p>
      </>
    );
  }
  const used = st.filter((p) => p !== eng).flatMap((p) => (p.pos === 'both' ? ['above', 'below'] : [p.pos]));
  const free = (['above', 'below'] as const).filter((x) => !used.includes(x));
  return (
    <>
      <CheckLines checks={lines} />
      <Sec title="Order on the finger" hint="Fingertip first">
        <p>
          <b>{fingerOrder(config, 'a').join(' → ')}</b>
        </p>
      </Sec>
      {st
        .filter((p) => p !== eng)
        .map((p) => {
          const f = fits.a?.fits.find((x) => x.pid === p.id);
          return (
            <Sec key={p.id} title={pieceName(p)}>
              {p.role === 'band' ? (
                <div className={css.row}>
                  <span className={base.sub}>Sits</span>
                  <Pills
                    label={`${pieceName(p)} sits`}
                    list={[{ id: 'above', label: 'Above the ring' }, { id: 'below', label: 'Below the ring' }] as const}
                    value={p.pos as 'above' | 'below'}
                    onPick={(pos) =>
                      change((c) => ({
                        ...c,
                        pieces: c.pieces.map((q) => (q.id === p.id ? { ...q, pos } : q.w === p.w && q.pos === pos && q.role === 'band' ? { ...q, pos: p.pos } : q)),
                      }))
                    }
                  />
                </div>
              ) : (
                <p className={base.note}>An enhancer wraps the ring on both sides.</p>
              )}
              {f?.under ? (
                <p className={base.note}>The setting is high enough for a straight band to pass under it.</p>
              ) : (
                <div className={css.row}>
                  <span className={base.sub}>Shape</span>
                  <Pills label={`${pieceName(p)} shape`} list={[{ id: 'contour', label: 'Curved to fit' }, { id: 'straight', label: 'Straight, with a gap' }] as const} value={p.fit} onPick={(fit) => patchPiece(p.id, { fit })} />
                </div>
              )}
              {f?.mode === 'gap' ? (
                <div className={css.row}>
                  <ActionButton tone="neutral" icon={Check} label="Curve the band" onClick={() => patchPiece(p.id, { fit: 'contour' })} />
                  <ActionButton tone="neutral" icon={Check} label="Raise the setting" onClick={() => patchPiece(eng.id, { height: eng.height === 'low' ? 'medium' : 'high' })} />
                </div>
              ) : null}
              <div className={css.row}>
                <span className={base.sub}>Tip stone</span>
                <Pills label={`${pieceName(p)} tip stone`} list={RING_TIPS} value={p.tip} onPick={(tip) => patchPiece(p.id, { tip })} />
              </div>
              {lvl(2) ? (
                <Range
                  id={`ring-dsize-${p.id}`}
                  label="Different size (Expert)"
                  value={p.dsize}
                  min={RING_DSIZE_MM.min}
                  max={RING_DSIZE_MM.max}
                  step={0.5}
                  out={`${p.dsize > 0 ? '+' : ''}${f1(p.dsize)} mm`}
                  onChange={(dsize) => patchPiece(p.id, { dsize })}
                />
              ) : null}
              <button
                type="button"
                className={base.chipBtn}
                onClick={() =>
                  change((c) => {
                    const pieces = c.pieces.filter((q) => q.id !== p.id);
                    onSel(pieces[0]!.id);
                    return { ...c, preset: 'custom', pieces, engrave: c.engrave.pid === p.id ? { ...c.engrave, pid: null } : c.engrave };
                  })
                }
              >
                Remove this piece
              </button>
            </Sec>
          );
        })}
      {free.length && config.pieces.length < RING_MAX_PIECES ? (
        <div className={css.row}>
          {free.map((x) => (
            <ActionButton key={x} tone="neutral" icon={Gem} label={`Add a band ${x}`} onClick={() => add(x)} />
          ))}
        </div>
      ) : null}
    </>
  );
}

function MeasuredSize({ start, onUse, onBack }: { start: number; onUse: (mm: number) => void; onBack: () => void }) {
  const [mm, setMm] = useState(start);
  const clamp = (v: number) => Math.round(Math.min(RING_SIZE_MM.max, Math.max(RING_SIZE_MM.min, v)) * 10) / 10;
  return (
    <Sec title="Your jeweller measured it">
      <div className={css.row}>
        <label className={base.sub} htmlFor="ring-circ">
          Round the inside (mm)
        </label>
        <input id="ring-circ" className={css.num} type="number" inputMode="decimal" min={RING_SIZE_MM.min} max={RING_SIZE_MM.max} step={0.1} value={f1(mm)} onChange={(e) => setMm(Number(e.target.value) || start)} />
      </div>
      <div className={css.row}>
        <label className={base.sub} htmlFor="ring-dia">
          or across the inside (mm)
        </label>
        <input
          id="ring-dia"
          className={css.num}
          type="number"
          inputMode="decimal"
          min={f1(RING_SIZE_MM.min / Math.PI)}
          max={f1(RING_SIZE_MM.max / Math.PI)}
          step={0.1}
          value={f1(mm / Math.PI)}
          onChange={(e) => setMm((Number(e.target.value) || start / Math.PI) * Math.PI)}
        />
      </div>
      <div className={css.row}>
        <ActionButton tone="brand" main icon={Check} label="Use this size" onClick={() => onUse(clamp(mm))} data-ring-size-use="" />
        <ActionButton tone="neutral" icon={ArrowLeft} label="Back" onClick={onBack} />
      </div>
    </Sec>
  );
}

function CheckLines({ checks }: { checks: { blocks: string[]; warns: string[]; oks: string[] } }) {
  const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);
  return (
    <ul className={css.lines} data-ring-checks="">
      {checks.blocks.map((t) => (
        <li key={`b${t}`} className={css.bad} data-ring-check="block">
          <X aria-hidden className="h-4 w-4" />
          <span>{cap(t)}</span>
        </li>
      ))}
      {checks.warns.map((t) => (
        <li key={`w${t}`} className={css.warnLine} data-ring-check="warn">
          <AlertCircle aria-hidden className="h-4 w-4" />
          <span>{cap(t)}</span>
        </li>
      ))}
      {checks.oks.map((t) => (
        <li key={`o${t}`} className={css.ok} data-ring-check="ok">
          <Check aria-hidden className="h-4 w-4" />
          <span>{cap(t)}</span>
        </li>
      ))}
    </ul>
  );
}

function Sec({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className={base.sec}>
      <h3 className={base.lab}>
        {title} {hint ? <span className={base.hint}>{hint}</span> : null}
      </h3>
      {children}
    </section>
  );
}

function Row({ label, words }: { label: string; words: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{words}</dd>
    </>
  );
}

function Range({ id, label, value, min, max, step, out, onChange }: { id: string; label: string; value: number; min: number; max: number; step: number; out: string; onChange: (v: number) => void }) {
  return (
    <div className={css.range}>
      <label htmlFor={id}>{label}</label>
      <output htmlFor={id}>{out}</output>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

function Pills<T extends string, X extends { id: T; label: string }>({ label, list, value, onPick }: { label: string; list: readonly X[]; value: T; onPick: (id: T) => void }) {
  return (
    <div className={base.pills} role="radiogroup" aria-label={label}>
      {list.map((x) => (
        <button key={x.id} type="button" role="radio" aria-checked={x.id === value} className={base.pill} onClick={() => onPick(x.id)}>
          <b>{x.label}</b>
        </button>
      ))}
    </div>
  );
}
