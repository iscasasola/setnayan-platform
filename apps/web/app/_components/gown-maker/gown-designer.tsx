'use client';

/**
 * 👗 The bride's gown maker (prototype v210 phone flow): the stage on top, one step at a time below it.
 *
 * - Measurements in the owner's order: Height, Weight, Body shape, Bust, Waist, Hips. Then she is asked "Fine-tune?".
 *   Yes adds Bust position, Underbust, Shoulders, Arm length, Leg length, Elevation and What matters to her, each with
 *   Skip in the bottom row (v202) that puts back what she changed on the step.
 * - Each step opens on its own close-up, measured on her live body (v204), and holds it for the whole step.
 * - Then the design steps (v210 `RECIPE`): Your colours, Silhouette, Fabric, Colour, and on through the parts. A pick
 *   follows the pairing rules and says what else changed. A design step's close-up holds a moment, then eases out.
 * - Undo steps back through her last changes. Units: cm or inches (and kg or lb).
 * - The double-check note is a small card on top of the stage; she can close it.
 *
 * - Carmina (specs PRs #20, #21, #23): the shop's branding on the stage (the corner mark always; the floor print unless
 *   the shop switched it off), the Quality dropdown (kept per device) and the Skin picker (never sent with the order).
 *
 * House pieces only: ActionButton, PickMenu, PillSelector, Slider, SwitchRow, `.sn-frame`. No price is ever here.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Minus, Plus, SkipForward, Undo2, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { PillSelector } from '@/app/_components/pill-selector';
import { Slider } from '@/app/_components/slider';
import { SwitchRow } from '@/app/_components/form-row';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { ColourWell } from '@/app/dashboard/[eventId]/website/editor/_components/colour-well';
import { GownView } from '@/app/_components/plan3d/kit/gown-view';
import type { GownSolved } from '@/app/_components/plan3d/kit/gown-figure-3d';
import type { GownFocusAsk } from '@/app/_components/plan3d/kit/gown-focus';
import { GownStageButtons } from './stage-buttons';
import { useRevealOnOpen } from '@/app/_components/reveal-on-open';
import {
  GOWN_BODY_RANGE, GOWN_BODY_SHAPES, GOWN_BUST_POSITIONS, GOWN_COLOURS, GOWN_COLOUR_FAMILIES, GOWN_MATTERS, GOWN_PALETTE_MAX,
  emptyGownHand, type GownBody, type GownBodyKey, type GownConfig, type GownColourFamily, type GownMatter, type GownHand, type GownQuantities,
} from '@/lib/gown-config';
import { GOWN_HEEL_STOPS, gownBustPosition, gownDoubleCheck, gownLimit, gownScaleToWeight, gownSetNumber, gownShapeAtWeight, gownSnapBustT, gownSnapHeel } from '@/lib/gown/body-rules';
import { gownChoose, type GownChoice } from '@/lib/gown/compat';
import {
  GOWN_CUSTOM_HEX, gownDesignSteps, gownFabricLine, gownFabricOrder, gownHasCustomHex, gownMeasSteps, gownPickOptions, gownSeedCustomHex, gownRemember, gownSayHeight, gownSayLength, gownSayWeight, gownSkipStep, gownSnapStep,
  type GownCustomColourKey, type GownMoment, type GownStepSnap, type GownUnits,
} from '@/lib/gown/flow';
import type { GownPoseName } from '@/lib/gown/motion/poses';
import type { GownMotionKind } from '@/lib/gown/motion/walks';
import type { GownTurnStyle, GownTwirlStyle } from '@/lib/gown/motion/turn';
import type { GownBodyEstimates } from '@/lib/gown/body/estimate';
import { GownSend } from './gown-send';
import { GownClothPick } from './gown-cloth-pick';
import { gownClothStep, gownClothTile, type GownShopClothsRead } from '@/lib/gown/cloths';
import type { GownShopTileState } from '@/lib/gown/fabric/shop-tile';
import { GownCornerMark } from '@/app/_components/plan3d/kit/gown-brand';
import type { GownBrand } from '@/lib/gown/brand';
import { GOWN_QUALITIES, gownQualityStore, keepGownQuality, readGownQuality, type GownQuality } from '@/lib/gown/quality';
import type { GownSkin } from '@/lib/gown/body/carmina';
import type { GownSceneId } from '@/lib/gown/scenes';
import { useToast } from '@/app/_components/toast/toast-provider';
import { formatCount } from '@/lib/format-number';
import css from './gown-designer.module.css';

/** A screen this narrow opens the maker full screen (the layout's own breakpoint). */
const FULL_ON_OPEN = '(max-width: 899px)';
/** A swipe on the sheet's handle this far (px) folds or opens the step; less is a tap. */
const PEEK_SWIPE_PX = 24;

export type GownDesignerState = { config: GownConfig; body: GownBody };
export type GownDesignerProps = {
  /** Where she starts: a fresh design, the bride's attire pick, or a design she saved. */
  seed: GownDesignerState;
  /** The fabric types this shop works in (the Fabric step lists only these). */
  fabrics: readonly { id: string; label: string }[];
  /** Every change, for the send (A10) to read. */
  onChange?: (s: GownDesignerState) => void;
  /** The last design step's Next. Left out, the last step has no Next (unless `send` is given). */
  onDone?: () => void;
  /** A10: send to the designer from the chat she was invited in. Given, the last design step leads to Review and send. */
  send?: { threadId: string; shopName: string; hand?: GownHand; onSent: () => void; /** Labs only: draw A8 (no account yet) without a session. */ anon?: boolean };
  /** Where she lands (a design she saved opens on the design; the lab opens any part). Measurements first by default. */
  start?: Tab;
  /** 📝 A kept draft reopens on the step where she stopped (with `start`); left out, each part opens on its first step. */
  startPlace?: GownPlace | null;
  /** 📝 Where she is (part, step, fine-tune), kept beside the draft — owner 23 Dec 2026: "reopen on the step where she stopped". */
  onPlace?: (p: GownPlace) => void;
  /** Carmina branding: the shop's logo and its floor switch. Left out = no shop logo, the Setnayan mark on the floor. */
  brand?: GownBrand;
  /** The shop's name, for the corner logo's alt text. */
  shopName?: string;
  /** The shop's own cloths for the Fabric step (the "open" read's `cloths`): a failed read is `unread`, and `onRetry`
   *  reads again. Left out (the admin preview), the step lists the fabric types only. */
  shopCloths?: { read: GownShopClothsRead; onRetry?: () => void };
  /** The way in (drawing gown_maker_way_in 2026-12-03, A5): a one-time note on the stage's note card, first open in a chat. */
  firstNote?: ReactNode;
  /**
   * Opened inside a layer that draws its own head (the chat's Gown Maker, a `RiseScreen`: ✕ · Gown Maker over the shop ·
   * Undo). Full screen then fills that layer's body under its head, and Undo is handed to the head (`onUndo`).
   */
  contained?: boolean;
  /** The head's Undo: told whether there is a change to undo, and how. Given, the step's own Undo is not drawn. */
  onUndo?: (u: { can: boolean; run: () => void }) => void;
  /** The shop's chip at the stage's top-left: its logo, else its initials (drawing A5). */
  shopChip?: { name: string; logoUrl: string | null };
};

export type GownDesignerTab = 'meas' | 'design' | 'send';
type Tab = GownDesignerTab;
/** 📝 Where she is in the maker: the part, the step in Measurements and in Design, and whether fine-tune is on. */
export type GownPlace = { tab: Tab; mi: number; di: number; fine: boolean };

/** A kept place, read back (anything else = null: the maker opens on the part's first step). */
export function gownPlaceOf(raw: unknown): GownPlace | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Partial<GownPlace>;
  const step = (n: unknown) => (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < 100 ? n : null);
  const mi = step(p.mi), di = step(p.di);
  if ((p.tab !== 'meas' && p.tab !== 'design' && p.tab !== 'send') || mi == null || di == null) return null;
  return { tab: p.tab, mi, di, fine: p.fine === true };
}
const GIRTHS = ['bust', 'waist', 'hips', 'underbust', 'shoulders'] as const;

export function GownDesigner({ seed, fabrics, onChange, onDone, send, start = 'meas', startPlace = null, onPlace, brand = { logoUrl: null, floor: true }, shopName, shopCloths, firstNote, contained = false, onUndo, shopChip }: GownDesignerProps) {
  const toast = useToast();
  // Carmina quality: Auto until this device's kept choice is read (after mount, so the server and first paint agree).
  const [quality, setQuality] = useState<GownQuality>('auto');
  useEffect(() => setQuality(readGownQuality(gownQualityStore())), []);
  const pickQuality = (q: GownQuality) => {
    setQuality(q);
    keepGownQuality(gownQualityStore(), q);
    toast.info(GOWN_QUALITIES.find((x) => x.id === q)!.done);
  };
  // Carmina skin: hers for this visit only; it lives beside the design, never in it (never sent with the order).
  const [skin, setSkin] = useState<GownSkin>(null);
  const [config, setConfig] = useState(seed.config);
  // The shop's cloth: what the stage says about its pattern, and her "Try again" count.
  const [tileState, setTileState] = useState<GownShopTileState>('none');
  const [tileTry, setTileTry] = useState(0);
  const [body, setBody] = useState(seed.body);
  // 📝 A kept draft reopens where she stopped (Review and send only where there is a send).
  const [tab, setTab] = useState<Tab>(() => (startPlace ? (startPlace.tab === 'send' && !send ? 'design' : startPlace.tab) : start));
  const [fineOn, setFineOn] = useState(startPlace?.fine ?? false);
  const [mi, setMi] = useState(startPlace?.mi ?? 0);
  const [di, setDi] = useState(startPlace?.di ?? 0);
  const [units, setUnits] = useState<GownUnits>({ len: 'cm', mass: 'kg' });
  const [undo, setUndo] = useState<GownMoment[]>([]);
  const [hipWant, setHipWant] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [solved, setSolved] = useState<GownSolved | null>(null);
  const [measured, setMeasured] = useState<{ quantities: GownQuantities; estimates: GownBodyEstimates } | null>(null);
  const [shut, setShut] = useState('');
  const [firstShut, setFirstShut] = useState(false);
  const [focus, setFocus] = useState<GownFocusAsk | null>(null);
  const [pose, setPose] = useState<GownPoseName>('down'); // Carmina: she opens arms relaxed, hands closed; the fitting stance is one tap away in Pose.
  const [motion, setMotion] = useState<GownMotionKind | 'stop'>('stop');
  const [twirl, setTwirl] = useState<{ n: number; style: GownTwirlStyle }>({ n: 0, style: 'classic' });
  const [autoTurn, setAutoTurn] = useState<{ speed: number; style: GownTurnStyle }>({ speed: 0, style: 'spin' });
  const [scene, setScene] = useState<GownSceneId>('studio');
  // Owner, 1 Dec: the prototype's full-screen stage. A phone opens in it (the steps dock under the stage); a wide screen
  // opens with the page, and the same button switches either way.
  const [full, setFull] = useState(false);
  // On a phone the stage's buttons are round icons; a wide screen has the room for their words (the prototype's row).
  const [narrow, setNarrow] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia(FULL_ON_OPEN), on = () => setNarrow(mq.matches);
    setFull(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  // Full screen on a phone: the step opens folded to a peek (its name and Next), so the stage keeps the screen; a tap or
  // a swipe up on the handle opens the whole step, a swipe down folds it again.
  const [peek, setPeek] = useState(true);
  const swipe = useRef<{ y: number; moved: boolean }>({ y: 0, moved: false });
  // The house reveal-on-open (owner 2026-11-04): opening the step by hand brings its head into view.
  const panelRef = useRef<HTMLElement>(null);
  const intendOpen = useRevealOnOpen(!peek, () => ({ head: panelRef.current }));
  const openPeek = (open: boolean) => { if (open) intendOpen(); setPeek(!open); };
  const toggleFull = (on: boolean) => { setFull(on); if (on) setPeek(true); };
  const snap = useRef<{ i: number; s: GownStepSnap } | null>(null);
  const focusN = useRef(0);

  const msSteps = useMemo(() => gownMeasSteps(fineOn), [fineOn]);
  const dsSteps = useMemo(() => gownDesignSteps(config), [config]);
  const ms = msSteps[Math.min(mi, msSteps.length - 1)]!;
  const ds = dsSteps[Math.min(di, dsSteps.length - 1)]!;
  const steps = tab === 'meas' ? msSteps : dsSteps, at = tab === 'meas' ? Math.min(mi, msSteps.length - 1) : Math.min(di, dsSteps.length - 1);

  useEffect(() => { onChange?.({ config, body }); }, [config, body, onChange]);
  const placeMi = Math.min(mi, msSteps.length - 1), placeDi = Math.min(di, dsSteps.length - 1);
  useEffect(() => { onPlace?.({ tab, mi: placeMi, di: placeDi, fine: fineOn }); }, [tab, placeMi, placeDi, fineOn, onPlace]);
  // Each step opens on its own close-up: a measurement step holds it for the whole step (v204).
  const stepKey = tab === 'meas' ? `m:${ms.id}` : `d:${ds.id}`;
  useEffect(() => {
    focusN.current++;
    setFocus({ key: tab === 'meas' ? ms.focus : ds.focus, n: focusN.current, stay: tab === 'meas' });
    setNote('');
    // A fine step remembers what she arrived with, for Skip.
    if (tab === 'meas' && ms.fine) { if (!snap.current || snap.current.i !== mi) snap.current = { i: mi, s: gownSnapStep(body, config.heel) }; } else snap.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new step, not each change on it
  }, [stepKey]);

  const remember = () => setUndo((u) => gownRemember(u, { config, body, heel: config.heel }));
  const doUndoRef = useRef<() => void>(() => {});
  useEffect(() => {
    onUndo?.({ can: undo.length > 0, run: () => doUndoRef.current() });
  }, [onUndo, undo.length]);
  const doUndo = () => {
    const last = undo[undo.length - 1];
    if (!last) return;
    setUndo(undo.slice(0, -1));
    setConfig(last.config);
    setBody(last.body);
  };
  useEffect(() => {
    doUndoRef.current = doUndo;
  });

  // ─── her numbers ───
  const setNum = (k: GownBodyKey, v: number) => {
    remember();
    const r = gownSetNumber(body.vals, body.given, k, v, hipWant);
    setBody({ ...body, vals: r.vals, given: r.given });
    setHipWant(r.hipWant);
    setNote(r.note);
  };
  const setWeight = (kg: number) => {
    remember();
    setBody({ ...body, vals: gownScaleToWeight(body.vals, body.given, kg), given: body.given.includes('weight') ? body.given : [...body.given, 'weight'] });
  };
  const setShape = (shape: GownBody['shape']) => {
    remember();
    setBody({ ...body, shape, vals: { ...body.vals, ...gownShapeAtWeight(body.vals, shape, solved?.kg || body.vals.weight) } });
  };
  const say = (k: GownBodyKey, v: number) => (k === 'height' ? gownSayHeight(v, units) : k === 'weight' ? gownSayWeight(v, units) : k === 'arm' || k === 'leg' ? `${Math.round(v * 100)} %` : gownSayLength(v, units));
  const range = (k: GownBodyKey): [number, number] => (GIRTHS as readonly string[]).includes(k) || k === 'weight' ? gownLimit(body.vals, k) : [GOWN_BODY_RANGE[k][0], GOWN_BODY_RANGE[k][1]];
  const stepOf = (k: GownBodyKey) => (k === 'height' || k === 'weight' ? 1 : k === 'arm' || k === 'leg' ? 0.01 : 0.5);
  const numberRow = (k: GownBodyKey, label: string) => {
    const [lo, hi] = range(k), v = body.vals[k], st = stepOf(k), set = k === 'weight' ? setWeight : (x: number) => setNum(k, x);
    return (
      <div className={css.row} data-gown-number={k}>
        <ActionButton tone="neutral" icon={Minus} label={`Less ${label.toLowerCase()}`} iconOnly onClick={() => set(Math.max(lo, v - st))} disabled={v <= lo} />
        <Slider label={label} value={v} min={lo} max={hi} step={st} onChange={set} valueText={say(k, v)} />
        <ActionButton tone="neutral" icon={Plus} label={`More ${label.toLowerCase()}`} iconOnly onClick={() => set(Math.min(hi, v + st))} disabled={v >= hi} />
        <output className={css.value}>{say(k, v)}</output>
      </div>
    );
  };

  // ─── the design ───
  const choose = (c: GownChoice, also?: Partial<GownConfig>) => {
    remember();
    const r0 = gownChoose(config, c), r = also ? { ...r0, config: { ...r0.config, ...also } } : r0;
    // A colour of her own starts from the colour she sees now, so the design never asks for a colour it lacks.
    setConfig(gownHasCustomHex(String(c.key)) ? gownSeedCustomHex(r.config, c.key as GownCustomColourKey) : r.config);
    setNote(r.notes.join(' '));
  };

  // The shop's own cloths of the chosen type, and the tile the stage asks for (none for a plain cloth or no size on record).
  const clothStep = gownClothStep(shopCloths?.read, config.fabric, config.fabricRef);
  const clothTile = useMemo(() => gownClothTile(clothStep.view === 'pick' ? clothStep.picked : null, tileTry),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the picked cloth is named by its id, tile and size
    [clothStep.view === 'pick' ? clothStep.picked?.id : null, clothStep.view === 'pick' ? clothStep.picked?.tileUrl : null, clothStep.view === 'pick' ? clothStep.picked?.tileCm : null, tileTry]);

  const measBody = () => {
    switch (ms.id) {
      case 'height': case 'weight': case 'bust': case 'waist': case 'hips': case 'underbust': case 'shoulders': case 'arm': case 'leg':
        return numberRow(ms.id, ms.label);
      case 'shape':
        return (
          <>
            <PickMenu label="Body shape" value={body.shape} options={GOWN_BODY_SHAPES.map((s) => ({ key: s.id, label: s.label }))} onPick={(v) => setShape(v as GownBody['shape'])} dataAttr="data-gown-pick-shape" className="w-full !min-h-11" />
            <SwitchRow name="Athletic build" about={{ words: 'Muscle weighs more than the tape shows.' }} on={body.athletic} onChange={(on) => { remember(); setBody({ ...body, athletic: on }); }} data="gown-athletic" />
          </>
        );
      case 'fineAsk':
        return (
          <div className="grid gap-3">
            <p className="text-sn-base">Fine-tune her proportions? Bust position, underbust, shoulders, arms, legs and shoes.</p>
            <div className={css.row}>
              <ActionButton tone="brand" main icon={ChevronRight} label="Yes, fine-tune" onClick={() => { setFineOn(true); setMi(gownMeasSteps(true).findIndex((s) => s.fine)); }} />
              <ActionButton tone="neutral" quiet icon={SkipForward} label="No, go to the design" onClick={() => setTab('design')} />
            </div>
          </div>
        );
      case 'bustPos':
        return (
          <>
            <Slider label="Bust position" value={body.bustT} min={-1} max={1} step={0.02} from="centre" onChange={(t) => { remember(); const s = gownSnapBustT(t); setBody({ ...body, bustT: s, bustPos: gownBustPosition(s) }); }} valueText={GOWN_BUST_POSITIONS.find((p) => p.id === body.bustPos)!.label} />
            <output className={css.value}>{GOWN_BUST_POSITIONS.find((p) => p.id === body.bustPos)!.label}</output>
          </>
        );
      case 'heel':
        return (
          <div className={css.row}>
            <Slider label="Elevation" value={config.heel} min={GOWN_HEEL_STOPS[0]} max={GOWN_HEEL_STOPS[GOWN_HEEL_STOPS.length - 1]!} step={0.5} onChange={(cm) => { remember(); setConfig({ ...config, heel: gownSnapHeel(cm) }); }} valueText={gownSayLength(config.heel, units)} />
            <output className={css.value}>{config.heel ? gownSayLength(config.heel, units) : 'Flat'}</output>
          </div>
        );
      case 'whatMatters':
        return (
          <PillSelector label="What matters to her" slide={false} value={body.matters} options={GOWN_MATTERS.map((m) => ({ key: m.id, label: m.label }))}
            onPick={(k: GownMatter) => { remember(); setBody({ ...body, matters: body.matters.includes(k) ? body.matters.filter((x) => x !== k) : [...body.matters, k] }); }} data="gown-matters" />
        );
    }
  };

  const designBody = () => {
    if (ds.id === 'palette') {
      return (
        <PillSelector label="Your colours" slide={false} value={config.palette} options={GOWN_COLOUR_FAMILIES.map((f) => ({ key: f.id, label: f.label }))}
          onPick={(k: GownColourFamily) => { const on = config.palette.includes(k); if (!on && config.palette.length >= GOWN_PALETTE_MAX) { setNote(`Up to ${GOWN_PALETTE_MAX} colour families.`); return; } remember(); setConfig({ ...config, palette: on ? config.palette.filter((x) => x !== k) : [...config.palette, k] }); }} data="gown-palette" />
      );
    }
    if (ds.id === 'fabric') {
      return (
        <>
          <PickMenu label="Fabric" value={config.fabric} options={gownFabricOrder(fabrics).map((f) => ({ key: f.id, label: f.label }))} onPick={(v) => { choose({ key: 'fabric', value: v }, v === config.fabric ? undefined : { fabricRef: null }); focusN.current++; setFocus({ key: 'weave', n: focusN.current, stay: true }); }} dataAttr="data-gown-pick-fabric" className="w-full !min-h-11" />
          <GownClothPick step={clothStep} shopName={shopName ?? send?.shopName ?? 'the shop'} typeName={fabrics.find((f) => f.id === config.fabric)?.label ?? 'Fabric'} tile={tileState}
            onPick={(id) => { remember(); setConfig({ ...config, fabricRef: id }); setTileTry(0); focusN.current++; setFocus({ key: 'weave', n: focusN.current, stay: true }); }}
            onRetryRead={shopCloths?.onRetry} onRetryTile={() => setTileTry((n) => n + 1)} />
          <p className="text-sn-md text-ink/75" data-gown-fabric-line>{gownFabricLine(config.fabric, config.lining !== 'none')}</p>
        </>
      );
    }
    return ds.picks.filter((p) => !p.when || p.when(config)).map((p) => {
      const k = String(p.key), own = gownHasCustomHex(k) && config[p.key] === 'custom' ? GOWN_CUSTOM_HEX[k as GownCustomColourKey] : null;
      return (
        <div key={k} className="grid gap-2">
          <PickMenu label={p.label} value={String(config[p.key] ?? '')} options={gownPickOptions(p, config).map((o) => ({ key: o.id, label: o.label }))}
            onPick={(v) => choose({ key: p.key, value: v } as GownChoice)} dataAttr={`data-gown-pick-${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}`} className="w-full !min-h-11" />
          {own ? (
            // Her own colour: the house colour well opens the one colour picker.
            <ColourWell title={p.label} value={config[own] ?? null} shown={config[own] ?? GOWN_COLOURS[0].hex} what="" palette={[]} unsetLabel="Pick a colour"
              onPick={(hex) => { remember(); setConfig({ ...config, [own]: hex.toUpperCase() }); }} data={`gown-${k}`} />
          ) : null}
        </div>
      );
    });
  };

  // ─── the bottom row ───
  const last = at >= steps.length - 1;
  const back = () => { if (tab === 'send') { setTab('design'); return; } if (at > 0) { if (tab === 'meas') setMi(at - 1); else setDi(at - 1); } else if (tab === 'design') { setTab('meas'); setMi(msSteps.length - 1); } };
  const next = () => {
    if (tab === 'meas') { if (ms.id === 'fineAsk' || last) { setTab('design'); setDi(0); } else setMi(at + 1); return; }
    if (last) { if (send) setTab('send'); else onDone?.(); } else setDi(at + 1);
  };
  const skip = () => {
    if (snap.current) { const r = gownSkipStep(body, snap.current.s, ms.id); setBody(r.body); setConfig({ ...config, heel: r.heel }); }
    next();
  };
  const check = gownDoubleCheck(body.vals, body.given, solved ? { reached: solved.got, bodyKg: solved.kg } : {});
  const nextWord = tab === 'meas' ? (last || ms.id === 'fineAsk' ? 'Design' : msSteps[at + 1]!.label) : last ? (send ? 'Review and send' : 'Done') : dsSteps[at + 1]!.label;

  return (
    <div className={css.maker} data-gown-designer data-full={full ? '' : undefined} data-contained={contained ? '' : undefined}>
      <div className={css.stage}>
        <div className={css.canvas} data-chip={shopChip ? '' : undefined}>
          <GownView fill vals={body.vals} fine={{ athletic: body.athletic, bustT: body.bustT, given: body.given }} design={tab !== 'meas' ? config : null} shape={tab !== 'meas' ? config.shape : undefined}
            onSolved={setSolved} onQuantities={send ? (quantities, estimates) => setMeasured({ quantities, estimates }) : undefined} pose={pose} motion={motion} twirl={twirl} autoTurn={autoTurn} focus={focus}
            quality={quality} skin={skin} brand={brand} scene={scene} fabricTile={tab !== 'meas' ? clothTile : null} onTile={setTileState} />
          {firstNote && !firstShut ? (
            <div className={`sn-frame ${css.check}`} role="status" data-gown-first-note>
              <div className="text-sn-md">{firstNote}</div>
              <ActionButton tone="neutral" quiet iconOnly icon={X} label="Close the note" onClick={() => setFirstShut(true)} />
            </div>
          ) : check && check !== shut ? (
            <div className={`sn-frame ${css.check}`} role="status" data-gown-check>
              <p className="text-sn-md">{check}</p>
              <ActionButton tone="neutral" quiet iconOnly icon={X} label="Close the note" onClick={() => setShut(check)} />
            </div>
          ) : null}
          {shopChip ? <ShopChip {...shopChip} /> : null}
          <GownCornerMark logoUrl={brand.logoUrl} shopName={shopName ?? send?.shopName} />
        </div>
        {/* One row under the stage, in the lower third: the buttons never cover her (it scrolls sideways on a phone). */}
        <div className={css.stageButtons}>
          <GownStageButtons pose={pose} motion={motion} onPose={setPose} onMotion={setMotion} twirlStyle={twirl.style} onTwirlStyle={(style) => setTwirl((t) => ({ ...t, style }))}
            onTwirl={() => setTwirl((t) => ({ ...t, n: t.n + 1 }))} autoTurn={autoTurn} onAutoTurn={setAutoTurn}
            quality={quality} onQuality={pickQuality} skin={skin} onSkin={setSkin} scene={scene} onScene={setScene} full={full} onFull={toggleFull} round={narrow} />
        </div>
      </div>
      <section ref={panelRef} className={`sn-frame ${css.panel}`} aria-labelledby="gown-step-name" data-peek={full && narrow && peek ? '' : undefined}>
        {full && narrow ? (
          <div className={css.handle}
            onPointerDown={(e) => { swipe.current = { y: e.clientY, moved: false }; }}
            onPointerUp={(e) => { const dy = e.clientY - swipe.current.y; if (Math.abs(dy) >= PEEK_SWIPE_PX) { swipe.current.moved = true; openPeek(dy < 0); } }}>
            <ActionButton tone="neutral" quiet iconOnly icon={peek ? ChevronUp : ChevronDown} label={peek ? 'Show the whole step' : 'Fold the step down'}
              aria-expanded={!peek} data-gown-peek={peek ? 'peek' : 'open'}
              onClick={() => { if (swipe.current.moved) { swipe.current.moved = false; return; } openPeek(peek); }} />
          </div>
        ) : null}
        <div className={css.row}>
          <PillSelector label="Part of the maker" value={tab} options={[{ key: 'meas', label: 'Measurements' }, { key: 'design', label: 'Design' }]} onPick={(k: Tab) => setTab(k)} data="gown-tab" />
          {onUndo ? null : <ActionButton tone="neutral" quiet icon={Undo2} label="Undo" onClick={doUndo} disabled={!undo.length} />}
        </div>
        {tab === 'send' ? null : <p className="text-sn-sm text-ink/70" data-gown-count>{`${tab === 'meas' ? 'Measurements' : 'Design'} · ${formatCount(at + 1)} of ${formatCount(steps.length)}`}</p>}
        <h2 id="gown-step-name" className={`text-sn-2xl ${css.stepName}`}>{tab === 'meas' ? ms.label : tab === 'send' ? 'Review and send' : ds.label}</h2>
        {tab === 'send' && send ? (
          <GownSend threadId={send.threadId} shopName={send.shopName} config={config} body={body} hand={send.hand ?? emptyGownHand()} fabrics={fabrics} units={units} measured={measured} onSent={send.onSent} anon={send.anon} />
        ) : (
          <div className="grid gap-3" data-gown-step={tab === 'meas' ? ms.id : ds.id}>{tab === 'meas' ? measBody() : designBody()}</div>
        )}
        {note ? <p className="text-sn-md text-ink/75" role="status">{note}</p> : null}
        {tab === 'meas' ? (
          <PillSelector label="Units" grow={false} value={units.len} options={[{ key: 'cm', label: 'cm · kg' }, { key: 'in', label: 'in · lb' }]} onPick={(k: 'cm' | 'in') => setUnits(k === 'cm' ? { len: 'cm', mass: 'kg' } : { len: 'in', mass: 'lb' })} data="gown-units" />
        ) : null}
        <nav className={css.nav} aria-label="Steps">
          <ActionButton tone="neutral" iconOnly icon={ChevronLeft} label="Back" onClick={back} disabled={tab === 'meas' && at === 0} />
          {tab === 'meas' && ms.fine ? <ActionButton tone="neutral" quiet icon={SkipForward} label="Skip" onClick={skip} data-gown-skip="" /> : null}
          {tab === 'send' || (ms.id === 'fineAsk' && tab === 'meas') || (tab === 'design' && last && !onDone && !send) ? null : (
            <ActionButton tone="brand" main icon={ChevronRight} label={`Next: ${nextWord}`} onClick={next} data-gown-next="" />
          )}
        </nav>
      </section>
    </div>
  );
}

/** The shop on the stage (drawing A5): its logo when it has one that loads, else its initials. */
function ShopChip({ name, logoUrl }: { name: string; logoUrl: string | null }) {
  const [broken, setBroken] = useState(false);
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '·';
  return (
    <span className={css.shopChip} data-gown-shop-chip={logoUrl && !broken ? 'logo' : 'initials'} title={name}>
      {logoUrl && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element -- the shop's own logo, 36 px
        <img src={logoUrl} alt={`${name} logo`} onError={() => setBroken(true)} />
      ) : (
        <span aria-label={name}>{initials}</span>
      )}
    </span>
  );
}
