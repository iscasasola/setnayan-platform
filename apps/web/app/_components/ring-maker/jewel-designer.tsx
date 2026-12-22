'use client';

/**
 * 💎 DESIGN JEWELLERY — the Jewellery Maker's other pieces, beside the rings (owner 22 Dec 2026: *"keep building the next
 * versions of the makers"*; RING_MAKER_PLAN_2026-12-12 §11.4: *"Earrings and necklaces come later, under the same
 * tool"*). It is the Ring Maker's own designer frame (`ring-designer.tsx`): the 3D beside the steps, one bar at the
 * bottom, one main button, "See it real", Check and Send — opened from the same doors, behind the same gate.
 *
 * Earrings: studs, drops or hoops, made from the SAME stones, shapes, metals, finishes and settings the jeweller already
 * offers for rings. Only what the jeweller has put in their library shows (`offer`), and the design is kept inside it
 * (`fitJewelConfig`); the server checks it again (`sanitizeJewelConfig`).
 *
 * 💰 The couple never sees a cost: the jeweller prices the design in the chat. The 3D is handed in by the ring designer
 * (`figure`) so the engine keeps its one door (`ring-figure-3d.tsx`, loaded by `ring-designer.tsx` only).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRiseClose } from '@/app/_components/rise/rise-screen';
import { AlertCircle, ArrowLeft, ArrowRight, Check, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { formatCount } from '@/lib/format-number';
import { MakerCornerMark } from '@/app/_components/plan3d/kit/maker-brand';
import { MAKER_BRAND_DEFAULT, type MakerBrand } from '@/lib/maker-brand';
import { RING_METALS, RING_SHAPES, f1 } from '@/lib/ring-config';
import {
  EAR_DROP_MM,
  EAR_HOOP_MM,
  EAR_STONE_MM,
  EAR_WIRE_MM,
  JEWEL_NOTES_MAX,
  NECK_BAILS,
  NECK_LENGTHS,
  NECK_LENGTH_CM,
  NECK_STONE_MM,
  NECK_WIDTH_MM,
  HEAD_HEIGHT_MM,
  HEAD_PEARL_MM,
  HEAD_SPAN_MM,
  HEAD_STONE_MM,
  headLayout,
  headOffer,
  earBacksFor,
  earOffer,
  neckOffer,
  fitJewelConfig,
  jewelChecks,
  jewelRows,
  jewelStoneDims,
  jewelTitle,
  sanitizeJewelConfig,
  startingJewel,
  type EarStyle,
  type EarringConfig,
  type JewelConfig,
  type NecklaceConfig,
  type HeadpieceConfig,
  type JewelOffer,
  type OtherJewelKind,
} from '@/lib/jewel-config';
import type { RingLook, RingStill } from '@/lib/ring-3d/types';
import base from '../cake-maker/cake-designer.module.css';
import css from './ring-designer.module.css';
import { CheckLines, Pills, Range, Row, Sec, SetPicker, type JewelSetSend } from './ring-parts';

type Step = 'style' | 'stone' | 'metal' | 'check' | 'send';
const STEP_NAME: Record<OtherJewelKind, Record<Step, string>> = {
  earrings: { style: 'The earrings', stone: 'The stone', metal: 'Metal & finish', check: 'Check', send: 'Send' },
  necklace: { style: 'The chain', stone: 'The pendant', metal: 'Metal & finish', check: 'Check', send: 'Send' },
  headpiece: { style: 'The headpiece', stone: 'Stones & pearls', metal: 'Metal & finish', check: 'Check', send: 'Send' },
};
/** The parts both pieces share (the stone, its setting, the metal, the finish, the notes). */
type Shared = Partial<Pick<EarringConfig, 'shape' | 'stone' | 'gem' | 'setting' | 'prongs' | 'metal' | 'finish' | 'notes'>>;
const TWO_TONE_SWATCH = `linear-gradient(90deg,${RING_METALS.find((m) => m.id === 'yellow')?.hex} 50%,${RING_METALS.find((m) => m.id === 'white')?.hex} 50%)`;

type SendState = { s: 'idle' } | { s: 'sending' } | { s: 'sent' } | { s: 'failed'; message: string };

/** The 3D's "See it real" door (the same shape `ring-figure-3d.tsx` hands the ring designer). */
type FigureHandle = { seeReal: (onProgress?: (p: number) => void, cancelled?: () => boolean) => Promise<RingStill | null> };

export type JewelFigureProps = { config: JewelConfig; look: RingLook; onNo3d: () => void; label: string; onHandle: (h: FigureHandle | null) => void };

export function JewelBody({
  kind,
  shopName,
  onClose,
  offer,
  send,
  start,
  preview = false,
  brand = MAKER_BRAND_DEFAULT,
  title,
  kinds,
  set = null,
  onDraft,
  figure,
}: {
  kind: OtherJewelKind;
  shopName: string;
  onClose: () => void;
  offer: JewelOffer;
  send?: (config: JewelConfig) => Promise<{ ok: true } | { ok: false; message: string }>;
  start: JewelConfig | null;
  preview?: boolean;
  brand?: MakerBrand;
  title: string;
  kinds: React.ReactNode;
  /** 💎 Send together as a set (V2): the other pieces designed here. Null: this piece is sent on its own. */
  set?: JewelSetSend | null;
  onDraft: (c: JewelConfig) => void;
  figure: (p: JewelFigureProps) => React.ReactNode;
}) {
  const close = useRiseClose() ?? onClose;
  const [config, setConfig] = useState<JewelConfig>(() => fitJewelConfig(start ?? startingJewel(kind), offer));
  // 💎 A piece looked at counts as designed: it can go in a set from another piece's Send.
  useEffect(() => {
    onDraft(config);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, as the piece opens
  const [step, setStep] = useState<Step>('style');
  const [look, setLook] = useState<RingLook>({ view: 'front', cam: null, spin: false });
  const [no3d, setNo3d] = useState(false);
  const [state, setState] = useState<SendState>({ s: 'idle' });
  const [problem, setProblem] = useState<string | null>(null);
  const [still, setStill] = useState<{ at: 'making'; p: number } | { at: 'ready'; url: string; w: number; h: number; ms: number } | { at: 'failed' } | null>(null);
  const handle = useRef<FigureHandle | null>(null);
  const stillOff = useRef(false);
  const ear = useMemo(() => earOffer(offer), [offer]);
  const neck = useMemo(() => neckOffer(offer), [offer]);
  const head = useMemo(() => headOffer(offer), [offer]);
  const parts = config.kind === 'necklace' ? neck : ear;
  const metalParts = config.kind === 'headpiece' ? head : parts;
  const stoneMm = config.kind === 'necklace' ? NECK_STONE_MM : EAR_STONE_MM;
  const words = STEP_NAME[kind];

  const change = (next: (c: JewelConfig) => JewelConfig) => {
    setConfig((c) => {
      const n = fitJewelConfig(next(c), offer);
      onDraft(n);
      return n;
    });
    setProblem(null);
    if (state.s !== 'sending') setState({ s: 'idle' });
  };
  const patch = (over: Shared) => change((c) => ({ ...c, ...over }));
  const patchEar = (over: Partial<EarringConfig>) => change((c) => (c.kind === 'earrings' ? { ...c, ...over } : c));
  const patchNeck = (over: Partial<NecklaceConfig>) => change((c) => (c.kind === 'necklace' ? { ...c, ...over } : c));
  const patchHead = (over: Partial<HeadpieceConfig>) => change((c) => (c.kind === 'headpiece' ? { ...c, ...over } : c));
  const noStone = config.kind === 'headpiece' ? false : config.kind === 'necklace' ? !config.pendant : config.style === 'hoop';
  const steps: Step[] = noStone ? ['style', 'metal', 'check', 'send'] : ['style', 'stone', 'metal', 'check', 'send'];
  const at = steps.includes(step) ? step : 'style';
  const checks = useMemo(() => jewelChecks(config), [config]);
  const rows = useMemo(() => jewelRows(config), [config]);
  const name = jewelTitle(config);
  const blocked = checks.blocks.length > 0;

  const goStep = (s: Step) => {
    setStep(s);
    setStill(null);
    stillOff.current = true;
    setLook((l) => ({ ...l, spin: false, cam: null }));
  };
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
    const checked = sanitizeJewelConfig(config, offer);
    if (!checked.ok) return setProblem(checked.reason === 'blocked' ? 'Fix the items marked ✕ in Check, then send.' : 'This design could not be checked. Start it again.');
    if (!send || preview) return;
    setState({ s: 'sending' });
    try {
      const r = set && set.picked.length ? await set.send(checked.config) : await send(checked.config);
      setState(r.ok ? { s: 'sent' } : { s: 'failed', message: r.message });
    } catch {
      setState({ s: 'failed', message: 'Your design didn’t go across. It is kept here. Send it again.' });
    }
  };

  const pickStyle = (style: EarStyle) => {
    const backs = ear.backs.map((b) => b.id).filter((b) => earBacksFor(style).includes(b));
    change((c) => (c.kind !== 'earrings' ? c : { ...c, style, back: backs.includes(c.back) ? c.back : (backs[0] ?? c.back), row: style === 'hoop' && c.row === 'none' && ear.rows.some((r) => r.id === 'pave') ? 'pave' : c.row }));
  };

  const noun = kind === 'earrings' ? 'earrings' : kind;
  const label = `Your ${noun} in 3D: ${name}. Drag to turn ${kind === 'earrings' ? 'them' : 'it'}.`;
  const stage = (
    <div className={`${base.stage} ${css.stageBox}`}>
      {no3d ? (
        <p className={css.no3d}>This device can’t draw the 3D. Your design is still described in words in Send.</p>
      ) : (
        figure({ config, look, onNo3d: () => setNo3d(true), label, onHandle: (h) => (handle.current = h) })
      )}
      <div className={css.views} role="group" aria-label="View">
        {(['front', 'side'] as const).map((v) => (
          <button key={v} type="button" aria-pressed={look.view === v && !look.cam} onClick={() => setLook((l) => ({ ...l, view: v, cam: null, spin: false }))}>
            {v === 'front' ? 'Front' : 'Side'}
          </button>
        ))}
      </div>
      <MakerCornerMark logoUrl={brand.logoUrl} shopName={shopName} maker="ring" />
      {still ? (
        <div className={css.still} role="region" aria-label="See it real" data-ring-still={still.at}>
          {still.at === 'ready' ? (
            // eslint-disable-next-line @next/next/no-img-element -- a picture made on this device (an object URL)
            <img src={still.url} alt={`A finer still of your ${noun}: ${name}`} />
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

  const d = config.kind === 'headpiece' ? null : jewelStoneDims(config.shape, config.stone);
  const lay = config.kind === 'headpiece' ? headLayout(config) : null;
  const next = steps[steps.indexOf(at) + 1];

  return (
    <div className={`${base.root} ${css.root}`} data-ring-designer="" data-jewel-designer={kind}>
      <header className={base.head}>
        <button type="button" className={`${base.iconBtn} ${base.phoneOnly}`} aria-label="Close" onClick={close}>
          <X aria-hidden className="h-5 w-5" />
        </button>
        <button type="button" className={`${base.iconBtn} ${base.wideOnly}`} aria-label="Back" onClick={close}>
          <ArrowLeft aria-hidden className="h-5 w-5" />
        </button>
        <span className={base.headT}>
          <h2 id="ring-designer-h">{title}</h2>
          <small>{preview ? `${shopName} · nothing is sent or saved` : shopName}</small>
        </span>
        <button
          type="button"
          className={base.reset}
          data-ring-reset=""
          onClick={() => {
            const fresh = fitJewelConfig(startingJewel(kind), offer);
            setConfig(fresh);
            onDraft(fresh);
            setLook({ view: 'front', cam: null, spin: false });
            goStep('style');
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
          <p className={base.cap}>{name}</p>
        </div>

        <div className={base.panel}>
          {kinds}
          <nav className={base.steps} aria-label="Steps">
            {steps.map((s) => (
              <button key={s} type="button" aria-pressed={s === at} className={base.stepBtn} onClick={() => goStep(s)}>
                {words[s]}
              </button>
            ))}
          </nav>

          <div className={base.body}>
            {at === 'style' && config.kind === 'necklace' ? (
              <>
                <Sec title="The chain">
                  <div className={base.pills} role="radiogroup" aria-label="Chain" data-neck-chains="">
                    {neck.chains.map((x) => (
                      <button key={x.id} type="button" role="radio" aria-checked={config.chain === x.id} className={base.pill} onClick={() => patchNeck({ chain: x.id })}>
                        <b>{x.label}</b>
                        <small>{x.line}</small>
                      </button>
                    ))}
                  </div>
                  <Range id="neck-width" label="Width" value={config.width} min={NECK_WIDTH_MM.min} max={NECK_WIDTH_MM.max} step={0.1} out={`${f1(config.width)} mm`} onChange={(width) => patchNeck({ width })} />
                </Sec>
                <Sec title="The length" hint="With the clasp closed">
                  <div className={base.pills} role="radiogroup" aria-label="Length" data-neck-lengths="">
                    {NECK_LENGTHS.map((x) => (
                      <button key={x.id} type="button" role="radio" aria-checked={config.length === x.id} className={base.pill} onClick={() => patchNeck({ length: x.id })}>
                        <b>{x.label}</b>
                        <small>{x.line}</small>
                      </button>
                    ))}
                  </div>
                  <Range id="neck-length" label="Or any length" value={config.length} min={NECK_LENGTH_CM.min} max={NECK_LENGTH_CM.max} step={1} out={`${config.length} cm`} onChange={(length) => patchNeck({ length })} />
                </Sec>
                <Sec title="The clasp">
                  <Pills label="Clasp" list={neck.clasps} value={config.clasp} onPick={(clasp) => patchNeck({ clasp })} />
                </Sec>
                {neck.pendants ? (
                  <Sec title="A pendant" hint="One stone in its setting, on the chain">
                    <button type="button" className={base.chipBtn} role="switch" aria-checked={config.pendant} onClick={() => patchNeck({ pendant: !config.pendant })} data-neck-pendant="">
                      A pendant on the chain
                    </button>
                  </Sec>
                ) : null}
              </>
            ) : null}

            {at === 'style' && config.kind === 'earrings' ? (
              <>
                <Sec title="Which earrings?" hint="Always a matching pair">
                  <div className={base.pills} role="radiogroup" aria-label="Earring style" data-ear-styles="">
                    {ear.styles.map((x) => (
                      <button key={x.id} type="button" role="radio" aria-checked={config.style === x.id} className={base.pill} onClick={() => pickStyle(x.id)}>
                        <b>{x.label}</b>
                        <small>{x.line}</small>
                      </button>
                    ))}
                  </div>
                </Sec>
                {config.style === 'drop' ? (
                  <Sec title="The drop">
                    <Range id="ear-drop" label="From the ear to the bottom" value={config.drop} min={EAR_DROP_MM.min} max={EAR_DROP_MM.max} step={0.5} out={`${f1(config.drop)} mm`} onChange={(drop) => patchEar({ drop })} />
                    <button type="button" className={base.chipBtn} role="switch" aria-checked={config.top} onClick={() => patchEar({ top: !config.top })}>
                      A small stone at the ear
                    </button>
                  </Sec>
                ) : null}
                {config.style === 'hoop' ? (
                  <Sec title="The hoop">
                    <Range id="ear-hoop" label="Across" value={config.hoop} min={EAR_HOOP_MM.min} max={EAR_HOOP_MM.max} step={1} out={`${f1(config.hoop)} mm`} onChange={(hoop) => patchEar({ hoop })} />
                    <Range id="ear-wire" label="Thickness" value={config.wire} min={EAR_WIRE_MM.min} max={EAR_WIRE_MM.max} step={0.1} out={`${f1(config.wire)} mm`} onChange={(wire) => patchEar({ wire })} />
                    <Pills label="Stones on the front" list={ear.rows} value={config.row} onPick={(row) => patchEar({ row })} />
                    {config.row !== 'none' ? <Pills label="Stone" list={ear.gems} value={config.gem} onPick={(gem) => patch({ gem })} /> : null}
                  </Sec>
                ) : null}
                <Sec title="The back">
                  <Pills label="Back" list={ear.backs.filter((b) => earBacksFor(config.style).includes(b.id))} value={config.back} onPick={(back) => patchEar({ back })} />
                </Sec>
              </>
            ) : null}

            {at === 'style' && config.kind === 'headpiece' ? (
              <>
                {head.wearers.length > 1 ? (
                  <Sec title="Who is it for?">
                    <div className={base.pills} role="radiogroup" aria-label="Who is it for?" data-head-wearers="">
                      {head.wearers.map((x) => (
                        <button
                          key={x.id}
                          type="button"
                          role="radio"
                          aria-checked={config.wearer === x.id}
                          className={base.pill}
                          onClick={() => patchHead({ wearer: x.id, span: Math.min(HEAD_SPAN_MM[x.id].max, Math.max(HEAD_SPAN_MM[x.id].min, x.id === 'child' ? Math.round(config.span * 0.8) : Math.round(config.span / 0.8))) })}
                        >
                          <b>{x.label}</b>
                          <small>{x.line}</small>
                        </button>
                      ))}
                    </div>
                  </Sec>
                ) : null}
                <Sec title="The headpiece">
                  <div className={base.pills} role="radiogroup" aria-label="Headpiece" data-head-bases="">
                    {head.bases.map((x) => (
                      <button key={x.id} type="button" role="radio" aria-checked={config.base === x.id} className={base.pill} onClick={() => patchHead({ base: x.id, span: x.id === 'comb' ? Math.min(config.span, 90) : config.span })}>
                        <b>{x.label}</b>
                        <small>{x.line}</small>
                      </button>
                    ))}
                  </div>
                  <Range id="head-span" label="Across the front" value={config.span} min={HEAD_SPAN_MM[config.wearer].min} max={HEAD_SPAN_MM[config.wearer].max} step={1} out={`${f1(config.span)} mm`} onChange={(span) => patchHead({ span })} />
                  {config.base !== 'band' ? (
                    <Range id="head-height" label="At the highest" value={config.height} min={HEAD_HEIGHT_MM.min} max={HEAD_HEIGHT_MM.max} step={1} out={`${f1(config.height)} mm`} onChange={(height) => patchHead({ height })} />
                  ) : null}
                </Sec>
                <Sec title="The motif" hint="Worked in the metal">
                  <div className={base.pills} role="radiogroup" aria-label="Motif" data-head-motifs="">
                    {head.motifs.map((x) => (
                      <button key={x.id} type="button" role="radio" aria-checked={config.motif === x.id} className={base.pill} onClick={() => patchHead({ motif: x.id })}>
                        <b>{x.label}</b>
                        <small>{x.line}</small>
                      </button>
                    ))}
                  </div>
                </Sec>
              </>
            ) : null}

            {at === 'stone' && config.kind === 'headpiece' && lay ? (
              <>
                <Sec title="Stones & pearls">
                  <Pills label="Accents" list={head.accents} value={config.accent} onPick={(accent) => patchHead({ accent })} />
                  {config.accent === 'stones' || config.accent === 'both' ? (
                    <>
                      <Pills label="Stone" list={head.gems} value={config.gem} onPick={(gem) => patchHead({ gem })} />
                      <Range id="head-stone" label="Stone size" value={config.stone} min={HEAD_STONE_MM.min} max={HEAD_STONE_MM.max} step={0.1} out={`${f1(config.stone)} mm · about ${formatCount(lay.stones.length)}`} onChange={(stone) => patchHead({ stone })} />
                    </>
                  ) : null}
                  {config.accent === 'pearls' || config.accent === 'both' ? (
                    <Range id="head-pearl" label="Pearl size" value={config.pearl} min={HEAD_PEARL_MM.min} max={HEAD_PEARL_MM.max} step={0.5} out={`${f1(config.pearl)} mm · about ${formatCount(lay.pearls.length)}`} onChange={(pearl) => patchHead({ pearl })} />
                  ) : null}
                </Sec>
              </>
            ) : null}

            {at === 'stone' && config.kind !== 'headpiece' && d ? (
              <>
                <Sec title={config.kind === 'necklace' ? 'The pendant’s stone' : 'The stone'}>
                  <Pills
                    label="Stone shape"
                    list={parts.shapes}
                    value={config.shape}
                    onPick={(shape) => {
                      // Keep the stone's width when the shape changes (the ring's rule).
                      const from = RING_SHAPES.find((s) => s.id === config.shape)!;
                      const to = RING_SHAPES.find((s) => s.id === shape)!;
                      patch({ shape, stone: Math.min(stoneMm.max, Math.max(stoneMm.min, Math.round((config.stone / from.r) * to.r * 10) / 10)) });
                    }}
                  />
                  <Range id="ear-stone" label="Size" value={config.stone} min={stoneMm.min} max={stoneMm.max} step={0.1} out={`${f1(d.L)} × ${f1(d.W)} mm · ${d.ct.toFixed(2)} ct est.${config.kind === 'earrings' ? ' each' : ''}`} onChange={(stone) => patch({ stone })} />
                  <Pills label="Stone" list={parts.gems} value={config.gem} onPick={(gem) => patch({ gem })} />
                </Sec>
                <Sec title="Setting">
                  <Pills label="Setting" list={parts.settings} value={config.setting} onPick={(setting) => patch({ setting })} />
                  {config.setting !== 'bezel' ? (
                    <div className={css.row}>
                      <span className={base.sub}>Prongs</span>
                      <Pills label="Prongs" list={[{ id: '4', label: '4' }, { id: '6', label: '6' }]} value={String(config.prongs)} onPick={(n) => patch({ prongs: n === '6' ? 6 : 4 })} />
                    </div>
                  ) : null}
                </Sec>
                {config.kind === 'necklace' ? (
                  <Sec title="The bail" hint="What holds the pendant on the chain">
                    <div className={base.pills} role="radiogroup" aria-label="Bail">
                      {NECK_BAILS.map((x) => (
                        <button key={x.id} type="button" role="radio" aria-checked={config.bail === x.id} className={base.pill} onClick={() => patchNeck({ bail: x.id })}>
                          <b>{x.label}</b>
                          <small>{x.line}</small>
                        </button>
                      ))}
                    </div>
                  </Sec>
                ) : null}
              </>
            ) : null}

            {at === 'metal' ? (
              <>
                <Sec title="Metal">
                  <div className={base.swl} role="radiogroup" aria-label="Metal">
                    {metalParts.metals.map((m) => (
                      <button key={m.id} type="button" role="radio" aria-checked={config.metal === m.id} className={base.sw} onClick={() => patch({ metal: m.id })}>
                        <i style={{ background: m.id === 'two' ? TWO_TONE_SWATCH : m.hex }} />
                        <b>{m.label}</b>
                      </button>
                    ))}
                  </div>
                </Sec>
                <Sec title="Finish">
                  <Pills label="Finish" list={metalParts.finishes} value={config.finish} onPick={(finish) => patch({ finish })} />
                </Sec>
              </>
            ) : null}

            {at === 'check' ? (
              <>
                <div className={css.row} role="group" aria-label="Look">
                  <button type="button" className={base.chipBtn} aria-pressed={!!look.spin} onClick={() => setLook((l) => ({ ...l, spin: !l.spin }))}>
                    Turntable
                  </button>
                  <button type="button" className={base.chipBtn} aria-pressed={look.cam === 'close'} onClick={() => setLook((l) => ({ ...l, cam: l.cam === 'close' ? null : 'close' }))}>
                    Close look
                  </button>
                  {!no3d ? <ActionButton tone="neutral" icon={Sparkles} label="See it real" onClick={seeReal} disabled={still?.at === 'making'} data-ring-see-real="" /> : null}
                </div>
                <CheckLines checks={checks} />
                {blocked ? <p className={base.note}>Fix the items marked ✕ before sending.</p> : null}
              </>
            ) : null}

            {at === 'send' ? (
              <>
                <Sec title="Your design">
                  <dl className={css.sum} data-ring-summary="">
                    {rows.map((r) => (
                      <Row key={r.label} label={r.label} words={r.words} />
                    ))}
                  </dl>
                  <p className={base.note}>{shopName} prices this design in the chat. A new version replaces the old one.</p>
                </Sec>
                <Sec title="Anything else your jeweller should know?" hint="Optional">
                  <label className={base.area}>
                    <textarea // field-ok: the design's own notes, kept with it: a long-text box, not a form field
                      value={config.notes}
                      maxLength={JEWEL_NOTES_MAX}
                      rows={3}
                      aria-label="Anything else your jeweller should know?"
                      onChange={(e) => patch({ notes: e.target.value.slice(0, JEWEL_NOTES_MAX) })}
                    />
                    <small>{formatCount(JEWEL_NOTES_MAX - config.notes.length)} letters left</small>
                  </label>
                </Sec>
                {set ? <SetPicker set={set} /> : null}
                {blocked ? <CheckLines checks={{ blocks: checks.blocks, warns: [], oks: [] }} /> : null}
              </>
            ) : null}
          </div>

          <footer className={base.bar}>
            {state.s === 'sent' ? (
              <div className={base.sent} role="status" data-ring-sent="">
                <Check aria-hidden className="h-4 w-4 flex-none" />
                <span>Sent to {shopName}. Your {set && set.picked.length ? 'set' : 'design'} is in the message.</span>
                <ActionButton tone="neutral" icon={X} label="Close" onClick={close} />
              </div>
            ) : (
              <>
                <div className={`${base.tot} ${css.tot}`}>
                  <small>Your {noun}</small>
                  <b data-ring-title="">{name}</b>
                  <small>{shopName} prices it in the chat</small>
                </div>
                {next ? (
                  <ActionButton tone="brand" main icon={ArrowRight} label={`Next: ${words[next]}`} onClick={() => goStep(next)} data-ring-next="" />
                ) : !send || preview ? (
                  <ActionButton tone="neutral" icon={Send} label="Preview: sending is off" disabled data-ring-preview="" />
                ) : (
                  <ActionButton
                    tone="brand"
                    main
                    icon={Send}
                    label={state.s === 'sending' ? 'Sending…' : state.s === 'failed' ? 'Send again' : set && set.picked.length ? `Send the set to ${shopName}` : `Send to ${shopName}`}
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

