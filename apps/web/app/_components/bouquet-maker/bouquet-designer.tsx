'use client';

/**
 * 💐 DESIGN A BOUQUET — the bride's designer, opened FROM THE CHAT (specs BOUQUET_MAKER_PLAN_2026-12-22 B2; the approved
 * prototype bouquet-maker-p0 P5). Owner, 22 Dec 2026: *"keep building the next versions of the makers"*. The Bag
 * Maker's way in: the ＋ tile, the florist's invite card, or "Change my design" on her own design card (starts from that
 * design — Send posts a NEW version).
 *
 * The house layout of the Bag Maker: full screen on a phone (✕ goes back), the split view on a computer — the 3D
 * bouquet on the left, the steps on the right — floating as the shared full-screen tool (`RiseScreen`, `bare`). Three
 * levels (Basic · Complete · Expert) show more or fewer choices; every level makes a whole bouquet. The steps are the
 * prototype's: Shape · Size · Flowers · Accents & greens · Wrap · Copies · Check.
 *
 *   · Only what the florist offers shows (its library, read on the server — `bouquetOfferOf`): its shapes, its flowers
 *     in the colours it gets each in, its accents, greens and wraps, pearl pins, "Any colour" if it allows it.
 *   · Her Mood Board colours come first on each flower: the florist's nearest colour to each of hers.
 *   · Send → `bouquetAction({ op: 'send' })` re-reads the florist's library, re-checks every pick and posts ONE card in
 *     this chat. A design that did not go across says so and offers Send again — it is never shown as sent.
 *   · The design in progress is kept on this device until Send (`useMakerDraft`, lib/maker-design-draft.ts).
 *
 * 🔒 NOT ON SALE YET (B2): no shop holds the Bouquet Maker, so no chat opens it. A Setnayan admin opens it from Admin ›
 *    Studio › Makers on a sample florist (`preview`: Send is off, nothing is kept), and `/dev/bouquet-maker-lab` too.
 * 💰 No price here, ever (the makers' rule): the florist prices a design in the chat.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowLeft, ArrowRight, Check, MessageCircle, Plus, RotateCcw, RotateCw, Send, Trash2, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { RiseScreen, useRiseClose } from '@/app/_components/rise/rise-screen';
import {
  BOUQUET_LEVELS,
  BQ_ACCENTS,
  BQ_AMOUNTS,
  BQ_FLOWERS,
  BQ_FOCAL,
  BQ_GREENS,
  BQ_PAL,
  BQ_RIBBONS,
  BQ_ROLES,
  BQ_SETTINGS,
  BQ_SHAPES,
  BQ_TWINES,
  BQ_WRAPS,
  bouquetChecks,
  bouquetCopiesLine,
  bouquetDescribe,
  bouquetRecipe,
  bouquetSizeLine,
  bqColOf,
  newBouquetCopy,
  offeredColours,
  sanitizeBouquetConfig,
  startingBouquetConfig,
  type BouquetBuiltInfo,
  type BouquetConfig,
  type BouquetLevel,
  type BouquetOffer,
  type BqAmount,
  type BqFocal,
  type BqPiece,
  type BqShape,
  type BqSize,
} from '@/lib/bouquet-config';
import { BOUQUET_DESIGN_NOT_SENT, BOUQUET_PRICED_IN_CHAT } from '@/lib/bouquet-maker';
import type { BouquetStudioView } from '@/lib/bouquet-3d/types';
import { MakerDraftLine, useMakerDraft } from '@/app/_components/maker-design-draft';
import { BouquetView } from './bouquet-view';
import { bouquetAction } from './bouquet-call';
import type { BouquetOpenRead } from './bouquet-actions';
import css from '../cake-maker/cake-designer.module.css';
import own from './bouquet-designer.module.css';

export type { BouquetOpenRead };

type Step = 'shape' | 'size' | 'flowers' | 'accents' | 'wrap' | 'copies' | 'check';
const STEP_NAME: Record<Step, string> = { shape: 'Shape', size: 'Size', flowers: 'Flowers', accents: 'Accents & greens', wrap: 'Wrap', copies: 'Copies', check: 'Check' };
type Look = { view: 'stand' | 'hand' | 'copies'; cam: BouquetStudioView['cam']; spin: boolean };
type SendState = { s: 'idle' } | { s: 'sending' } | { s: 'sent' } | { s: 'failed'; message: string };
const CAMS: readonly [NonNullable<BouquetStudioView['cam']>, string][] = [
  ['front', 'Front'],
  ['side', 'Side'],
  ['top', 'From above'],
  ['back', 'Back'],
];

export function BouquetDesigner({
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
  /** "Change my design" on her own card: start from that design (Send posts a new version). Labs: a sample design. */
  start?: BouquetConfig | null;
  /** Labs and the admin preview — the florist's read without a call (or 'failed' to draw the refused read). */
  seed?: BouquetOpenRead | 'failed';
  /** 🛡 Admin › Studio › Makers and the lab: a sample florist. Send is off — nothing is posted or kept. */
  preview?: boolean;
  /** Labs only: start in a hand, or with every copy. */
  startLook?: Look['view'];
}) {
  return (
    <RiseScreen bare="Design a bouquet" kind="zoom" data="bouquet-designer" onClose={onClose}>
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
  start: BouquetConfig | null;
  seed?: BouquetOpenRead | 'failed';
  preview: boolean;
  startLook?: Look['view'];
}) {
  // ✕ and "View the conversation" step out through the screen (its reverse, its Back entry).
  const onClose = useRiseClose() ?? onGone;
  const [read, setRead] = useState<{ s: 'loading' } | { s: 'failed'; message: string } | { s: 'ok'; data: BouquetOpenRead }>(
    seed === 'failed' ? { s: 'failed', message: 'Couldn’t open the Bouquet Maker.' } : seed ? { s: 'ok', data: seed } : { s: 'loading' },
  );
  const load = useCallback(() => {
    setRead({ s: 'loading' });
    bouquetAction({ op: 'open', threadId })
      .then((r) => setRead(r.ok && r.op === 'open' ? { s: 'ok', data: r } : { s: 'failed', message: r.ok ? 'Couldn’t open the Bouquet Maker.' : r.message }))
      .catch(() => setRead({ s: 'failed', message: 'Couldn’t open the Bouquet Maker.' }));
  }, [threadId]);
  useEffect(() => {
    if (!seed) load();
  }, [load, seed]);
  // 📝 The design in progress is kept on this device until Send (lib/maker-design-draft.ts); previews and labs keep nothing.
  const draft = useMakerDraft<BouquetConfig>({ maker: 'bouquet', threadId, start, off: preview || seed != null });
  const restored = read.s === 'ok' ? draft.restore((raw) => bouquetDraftOf(raw, read.data.offer)) : null;

  return (
    <div className={`${css.root} ${own.root}`} data-bouquet-designer="">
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
              <div className={css.body} role="alert" data-bouquet-designer-failed="">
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

/** A kept draft, as the florist's library allows it today (the server's own check), or null. */
function bouquetDraftOf(raw: unknown, offer: BouquetOffer): BouquetConfig | null {
  const checked = sanitizeBouquetConfig(raw, offer);
  return checked.ok ? checked.config : null;
}

/** How close a florist's colour must be to hers to stand for it (RGB distance) — a sage board never offers a pink rose as "hers". */
const MOOD_NEAR = 45;

/** Her Mood Board colour → the florist's nearest colour for this flower (its offered `BQ_PAL` keys), or null if none is near. */
function nearestOf(hex: string, keys: readonly string[]): string | null {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [r, g, b] = rgb(hex);
  let best: string | null = null;
  let bestD = Infinity;
  for (const k of keys) {
    const [R, G, B] = rgb(BQ_PAL[k]![0]);
    const d = (r! - R!) ** 2 + (g! - G!) ** 2 + (b! - B!) ** 2;
    if (d < bestD) {
      bestD = d;
      best = k;
    }
  }
  return bestD <= MOOD_NEAR * MOOD_NEAR ? best : null;
}

/** `sub` replaces "<florist> · from your chat": "Opening…" while it loads, "nothing is sent or saved" in a preview. */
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
        <h2 id="bouquet-designer-h">Design a bouquet</h2>
        {sub ? <small>{sub}</small> : shop ? <small>{shop} · from your chat</small> : null}
      </span>
      {onReset ? (
        <button type="button" className={css.reset} onClick={onReset} data-bouquet-reset="">
          <RotateCcw aria-hidden className="h-4 w-4" />
          Start over
        </button>
      ) : null}
    </header>
  );
}

function Designer({
  data,
  threadId,
  start,
  onClose,
  onSent,
  onDraft,
  preview,
  startLook,
}: {
  data: BouquetOpenRead;
  threadId: string;
  start: BouquetConfig | null;
  onClose: () => void;
  onSent?: () => void;
  onDraft?: (c: BouquetConfig) => void;
  preview: boolean;
  startLook?: Look['view'];
}) {
  const o = data.offer;
  const [config, setConfigRaw] = useState<BouquetConfig>(() => start ?? startingBouquetConfig(o));
  const [send, setSend] = useState<SendState>({ s: 'idle' });
  // Any change after a failed send clears the failure (a design in flight keeps its state).
  const setConfig: typeof setConfigRaw = (v) => {
    setConfigRaw(v);
    setSend((x) => (x.s === 'sending' ? x : { s: 'idle' }));
  };
  // 📝 Every change is kept as the draft (the first is the design it opened with).
  useEffect(() => {
    onDraft?.(config);
  }, [config, onDraft]);
  const [step, setStep] = useState<Step>('shape');
  const [look, setLook] = useState<Look>({ view: startLook ?? 'stand', cam: null, spin: false });
  const [info, setInfo] = useState<BouquetBuiltInfo | null>(null);
  // A sheaf is shown with its stems showing — the sheaf's own default, not her choice. Leaving it brings back what she had,
  // unless she chose the stems herself while on the sheaf (the prototype's P1 rule).
  const [fin, setFin] = useState<{ auto: boolean; user: BouquetConfig['finish'] }>({ auto: false, user: config.finish });
  const patch = (over: Partial<BouquetConfig>) => setConfig((c) => ({ ...c, ...over }));
  const lvl = BOUQUET_LEVELS.findIndex((l) => l.id === config.level);
  const atLeast = (l: BouquetLevel) => lvl >= BOUQUET_LEVELS.findIndex((x) => x.id === l);
  const sh = BQ_SHAPES[config.shape];
  const bout = config.shape === 'bout';
  const checks = useMemo(() => bouquetChecks(config, info, o), [config, info, o]);
  const steps: Step[] = ['shape', 'size', 'flowers', 'accents', 'wrap', ...(o.copies.max > 1 ? (['copies'] as const) : []), 'check'];
  const at = steps.indexOf(step);
  const recipe = bouquetRecipe(info);
  // Her Mood Board colours, as the florist's nearest colour for each flower (one swatch per colour it lands on).
  const moodFor = (t: BqFocal) => {
    const keys = offeredColours(o, t);
    const out: { key: string; slot: string }[] = [];
    for (const m of data.mood) {
      const k = nearestOf(m.hex, keys);
      if (k && !out.some((x) => x.key === k)) out.push({ key: k, slot: m.slot });
    }
    return out;
  };

  const doSend = async () => {
    if (preview || checks.blocks.length || send.s === 'sending') return;
    setSend({ s: 'sending' });
    try {
      const r = await bouquetAction({ op: 'send', threadId, config, counts: info?.counts ?? {} });
      if (r.ok) {
        setSend({ s: 'sent' });
        onSent?.();
      } else setSend({ s: 'failed', message: r.message });
    } catch {
      setSend({ s: 'failed', message: BOUQUET_DESIGN_NOT_SENT });
    }
  };

  // The copies view needs copies; without them the stand shows.
  const shownView = look.view === 'copies' && !config.copies.length ? 'stand' : look.view;
  const view: BouquetStudioView = { view: shownView, cam: look.cam, spin: look.spin };
  // Each step sets the view the prototype gives it: Size in a hand, Copies with every copy beside the bride's.
  useEffect(() => {
    setLook((l) => {
      let v = l.view;
      if (step === 'copies' && config.copies.length) v = 'copies';
      else if (l.view === 'copies' && step !== 'check') v = 'stand';
      if (step === 'size') v = 'hand';
      return { view: v, cam: null, spin: false };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the step changes
  }, [step]);

  const setShape = (shape: BqShape) => {
    const was = config.shape;
    if (shape === 'sheaf' && was !== 'sheaf') {
      const auto = config.finish === 'wrapped';
      setFin({ auto, user: config.finish });
      patch({ shape, ...(auto ? { finish: 'exposed' as const } : {}) });
    } else if (was === 'sheaf' && shape !== 'sheaf' && fin.auto) {
      setFin({ auto: false, user: fin.user });
      patch({ shape, finish: fin.user });
    } else patch({ shape });
  };
  const setFlower = (t: BqFocal, over: Partial<BouquetConfig['fl'][BqFocal]>) => setConfig((c) => ({ ...c, fl: { ...c.fl, [t]: { ...c.fl[t], ...over } } }));
  const setCopy = (i: number, over: Partial<BouquetConfig['copies'][number]>) => setConfig((c) => ({ ...c, copies: c.copies.map((x, k) => (k === i ? { ...x, ...over } : x)) }));
  const full = config.copies.length + 1 >= o.copies.max;
  const pieces: readonly [BqPiece, string][] = [
    ['same', sh.g ? 'Bouquet' : 'Same shape'],
    ['posy', 'Posy'],
    ['bout', 'Boutonniere / corsage'],
  ];

  return (
    <>
      <Head
        shop={data.shopName}
        sub={preview ? `${data.shopName} · nothing is sent or saved` : undefined}
        onClose={onClose}
        onReset={() => {
          setConfig({ ...startingBouquetConfig(o), level: config.level });
          setFin({ auto: false, user: 'wrapped' });
          setStep('shape');
          setSend({ s: 'idle' });
        }}
      />
      <div className={css.split}>
        <div className={css.stageCol}>
          <div className={css.stage}>
            <BouquetView
              fill
              config={config}
              view={view}
              shopName={data.shopName}
              brand={{ logoUrl: data.logoUrl, floor: data.floorLogo !== false }}
              title={`Your bouquet — ${sh.n}, size ${config.size.toUpperCase()}`}
              onBuilt={(i) => setInfo((was) => (JSON.stringify(was) === JSON.stringify(i) ? was : i))}
            />
          </div>
          <div className={css.pills} role="group" aria-label="How to see it" data-bouquet-look={shownView}>
            <button type="button" aria-pressed={shownView === 'stand'} className={css.chipBtn} onClick={() => setLook({ view: 'stand', cam: null, spin: false })}>
              On a stand
            </button>
            <button type="button" aria-pressed={shownView === 'hand'} className={css.chipBtn} onClick={() => setLook({ view: 'hand', cam: null, spin: false })}>
              In a hand
            </button>
            {config.copies.length ? (
              <button type="button" aria-pressed={shownView === 'copies'} className={css.chipBtn} onClick={() => setLook({ view: 'copies', cam: null, spin: false })}>
                All {config.copies.length + 1} pieces
              </button>
            ) : null}
            <button type="button" aria-pressed={look.spin} className={css.chipBtn} onClick={() => setLook((l) => ({ ...l, spin: !l.spin }))}>
              Turn
            </button>
          </div>
          <p className={css.cap}>Drag to turn · pinch to come closer</p>
        </div>

        <div className={css.panel}>
          <div className={css.pills} role="radiogroup" aria-label="How much to choose" data-bouquet-level={config.level}>
            {BOUQUET_LEVELS.map((l) => (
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
              <>
                <Sec title="Bouquets" hint="the shapes in this florist’s library">
                  <ShapeCards ids={o.shapes.filter((k) => !BQ_SHAPES[k].g)} on={config.shape} onPick={setShape} />
                </Sec>
                {o.shapes.some((k) => BQ_SHAPES[k].g) ? (
                  <Sec title="Small pieces">
                    <ShapeCards ids={o.shapes.filter((k) => BQ_SHAPES[k].g)} on={config.shape} onPick={setShape} />
                  </Sec>
                ) : null}
                <Sec title="Where is the wedding?">
                  <div className={css.pills} role="radiogroup" aria-label="Where is the wedding?">
                    {(Object.keys(BQ_SETTINGS) as (keyof typeof BQ_SETTINGS)[]).map((k) => (
                      <PillBtn key={k} on={config.setting === k} label={BQ_SETTINGS[k]} onClick={() => patch({ setting: k })} />
                    ))}
                  </div>
                  <p className={css.note}>Your florist uses this to tell you which flowers last the day there.</p>
                </Sec>
              </>
            ) : null}

            {step === 'size' ? (
              <Sec title="How big?" hint="shown in a hand, at its real size">
                <div className={css.pills} role="radiogroup" aria-label="Size">
                  {(
                    [
                      ['s', 'Small'],
                      ['m', 'Medium'],
                      ['l', 'Large'],
                    ] as const
                  ).map(([k, l]) => (
                    <PillBtn key={k} on={config.size === k} label={l} onClick={() => patch({ size: k })} />
                  ))}
                </div>
                <div className={css.tier} data-bouquet-size-line="">
                  <b>{bouquetSizeLine(config, info)}</b>
                  <p className={css.note}>About {recipe.join(' · ') || 'no flowers yet'}. The count follows the size; your florist settles the final count.</p>
                </div>
              </Sec>
            ) : null}

            {step === 'flowers' ? (
              <Sec title="Which flowers?" hint="turn a flower on, then choose its colour">
                {!BQ_FOCAL.some((t) => config.fl[t].on) ? <p className={css.warn}>Choose at least one.</p> : null}
                {BQ_FOCAL.filter((t) => o.flowers.includes(t)).map((t) => {
                  const F = BQ_FLOWERS[t];
                  const s = config.fl[t];
                  return (
                    <div key={t} className={css.tier} data-bouquet-flower={t} data-on={s.on ? '1' : '0'}>
                      <Row name={F.n} sub={F.sub} on={s.on} onClick={() => setFlower(t, { on: !s.on })} />
                      {s.on ? (
                        <>
                          {moodFor(t).length ? (
                            <>
                              <p className={css.note}>From your Mood Board</p>
                              <Swatches
                                label={`${F.n}, from your Mood Board`}
                                items={moodFor(t).map(({ key, slot }) => [key, BQ_PAL[key]![0], `${BQ_PAL[key]![1]} · ${slot}`] as const)}
                                on={s.col}
                                onPick={(col) => setFlower(t, { col })}
                              />
                              <p className={css.note}>All its colours</p>
                            </>
                          ) : null}
                          <Swatches label={`${F.n} colour`} items={offeredColours(o, t).map((k) => [k, BQ_PAL[k]![0], BQ_PAL[k]![1]] as const)} on={s.col} onPick={(col) => setFlower(t, { col })} />
                          {atLeast('expert') && o.anyColour ? <AnyColour label={`${F.n}, any colour`} value={bqColOf(s.col)} onPick={(col) => setFlower(t, { col })} /> : null}
                          {atLeast('complete') && !bout ? <Amounts label={`How many ${F.n.toLowerCase()}`} on={s.amt} onPick={(amt) => setFlower(t, { amt })} /> : null}
                          {t === 'waling' ? <p className={css.note}>The look of the native Vanda sanderiana, made with nursery-grown hybrids.</p> : null}
                        </>
                      ) : null}
                    </div>
                  );
                })}
                <p className={css.note} data-bouquet-recipe="">
                  {recipe.join(' · ') || 'No flowers chosen'}
                </p>
              </Sec>
            ) : null}

            {step === 'accents' ? (
              <>
                <Sec title="Accents">
                  {o.accents.includes('gyp') ? (
                    <div className={css.tier} data-bouquet-accent="gyp">
                      <Row name={BQ_ACCENTS.gyp.n} sub={BQ_ACCENTS.gyp.sub} on={config.gyp.on} onClick={() => patch({ gyp: { ...config.gyp, on: !config.gyp.on } })} />
                      {config.gyp.on ? (
                        <>
                          <Swatches label="Baby’s breath colour" items={BQ_ACCENTS.gyp.pal.map((k) => [k, BQ_PAL[k]![0], BQ_PAL[k]![1]] as const)} on={config.gyp.col} onPick={(col) => patch({ gyp: { ...config.gyp, col } })} />
                          {atLeast('complete') && !bout ? <Amounts label="How much baby’s breath" on={config.gyp.amt} onPick={(amt) => patch({ gyp: { ...config.gyp, amt } })} /> : null}
                        </>
                      ) : null}
                    </div>
                  ) : null}
                  {o.accents.includes('samp') && !bout ? (
                    <div className={css.tier} data-bouquet-accent="samp">
                      <Row name={BQ_ACCENTS.samp.n} sub={BQ_ACCENTS.samp.sub} on={config.samp.on} onClick={() => patch({ samp: { ...config.samp, on: !config.samp.on } })} />
                      {config.samp.on ? (
                        <Swatches label="Sampaguita colour" items={BQ_ACCENTS.samp.pal.map((k) => [k, BQ_PAL[k]![0], BQ_PAL[k]![1]] as const)} on={config.samp.col} onPick={(col) => patch({ samp: { ...config.samp, col } })} />
                      ) : null}
                    </div>
                  ) : null}
                </Sec>
                {o.greens.length ? (
                  <Sec title="Greens">
                    {o.greens.map((g) => {
                      const G = BQ_GREENS[g];
                      const s = config[g];
                      return (
                        <div key={g} className={css.tier} data-bouquet-green={g}>
                          <Row name={G.n} sub={G.sub} on={s.on} onClick={() => patch({ [g]: { ...s, on: !s.on } })} />
                          {s.on ? (
                            <>
                              <Swatches label={`${G.n} colour`} items={G.pal.map(([hex, n], i) => [String(i), hex, n] as const)} on={String(s.col)} onPick={(col) => patch({ [g]: { ...s, col: Number(col) } })} />
                              {atLeast('complete') && !bout ? <Amounts label={`How much ${G.n.toLowerCase()}`} on={s.amt} onPick={(amt) => patch({ [g]: { ...s, amt } })} /> : null}
                            </>
                          ) : null}
                        </div>
                      );
                    })}
                  </Sec>
                ) : null}
              </>
            ) : null}

            {step === 'wrap' ? (
              <>
                <Sec title="Wrap">
                  <div className={css.pills} role="radiogroup" aria-label="Wrap">
                    {o.wraps.map((w) => (
                      <PillBtn key={w} on={config.wrap === w} label={BQ_WRAPS[w]} onClick={() => patch({ wrap: w })} />
                    ))}
                  </div>
                </Sec>
                <Sec title={config.wrap === 'twine' ? 'Twine' : 'Ribbon colour'}>
                  {config.wrap === 'twine' ? (
                    <Swatches label="Twine" items={BQ_TWINES.map(([hex, n]) => [hex, hex, n] as const)} on={config.twine} onPick={(twine) => patch({ twine })} />
                  ) : (
                    <>
                      <Swatches label="Ribbon colour" items={BQ_RIBBONS.map(([hex, n]) => [hex, hex, n] as const)} on={config.ribbon} onPick={(ribbon) => patch({ ribbon })} />
                      {atLeast('expert') && o.anyColour ? <AnyColour label="Ribbon, any colour" value={config.ribbon} onPick={(ribbon) => patch({ ribbon })} /> : null}
                    </>
                  )}
                </Sec>
                {!bout ? (
                  <Sec title="Stems">
                    <div className={css.pills} role="radiogroup" aria-label="Stems">
                      <PillBtn
                        on={config.finish === 'wrapped'}
                        label="Wrapped to the end"
                        onClick={() => {
                          setFin((f) => ({ ...f, auto: false }));
                          patch({ finish: 'wrapped' });
                        }}
                      />
                      <PillBtn
                        on={config.finish === 'exposed'}
                        label="Showing below the tie"
                        onClick={() => {
                          setFin((f) => ({ ...f, auto: false }));
                          patch({ finish: 'exposed' });
                        }}
                      />
                    </div>
                  </Sec>
                ) : null}
                {o.pearls || !bout ? (
                  <Sec title="Finishing">
                    <div className={css.pills}>
                      {o.pearls ? <Toggle on={config.pearls} label={bout ? 'Pearl pin' : 'Pearl pins'} onClick={() => patch({ pearls: !config.pearls })} /> : null}
                      {!bout ? <Toggle on={config.bow} label="A bow" onClick={() => patch({ bow: !config.bow })} /> : null}
                    </div>
                  </Sec>
                ) : null}
              </>
            ) : null}

            {step === 'copies' ? (
              <Sec title="One, or one for each of them?" hint="optional">
                <p className={css.note}>The same flowers for the entourage, each piece with its own name. A bridesmaid’s is a size smaller.</p>
                <p className={css.note} data-bouquet-rules="">
                  This florist’s rules: up to {o.copies.max} pieces in one order{o.copies.nameRequired ? ' · a name on every piece' : ''}.
                </p>
                <div className={css.tier}>
                  <b>The bride’s own</b>
                  <small>
                    {sh.n}, size {config.size.toUpperCase()}
                  </small>
                </div>
                {config.copies.map((c, i) => (
                  <div key={i} className={css.tier} data-bouquet-copy={i}>
                    <div className={own.copyHead}>
                      <label className={css.box}>
                        <input // field-ok: the copy's own name, on the card the florist gets
                          value={c.name}
                          maxLength={40}
                          aria-label={`Name for copy ${i + 1}`}
                          placeholder={o.copies.nameRequired ? 'Name (needed)' : 'Name'}
                          onChange={(e) => setCopy(i, { name: e.target.value.slice(0, 40) })}
                        />
                        <small>{c.role}</small>
                      </label>
                      <button
                        type="button"
                        className={css.iconBtn}
                        aria-label={`Remove copy ${i + 1}`}
                        onClick={() => {
                          const copies = config.copies.filter((_, k) => k !== i);
                          patch({ copies });
                          if (!copies.length) setLook((l) => ({ ...l, view: 'stand' }));
                        }}
                      >
                        <Trash2 aria-hidden className="h-4 w-4" />
                      </button>
                    </div>
                    <div className={css.pills} role="radiogroup" aria-label={`Piece for copy ${i + 1}`}>
                      {pieces.map(([k, l]) => (
                        <PillBtn key={k} on={c.piece === k} label={l} onClick={() => setCopy(i, { piece: k })} />
                      ))}
                    </div>
                    {c.piece !== 'bout' ? (
                      <div className={css.pills} role="radiogroup" aria-label={`Size for copy ${i + 1}`}>
                        {(['s', 'm', 'l'] as const).map((z: BqSize) => (
                          <PillBtn key={z} on={c.size === z} label={z.toUpperCase()} onClick={() => setCopy(i, { size: z })} />
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))}
                <p className={css.note}>Add a piece for</p>
                <div className={css.pills} data-bouquet-add-copy="">
                  {BQ_ROLES.map(([r]) => (
                    <button
                      key={r}
                      type="button"
                      className={css.chipBtn}
                      disabled={full}
                      onClick={() => {
                        if (full) return;
                        patch({ copies: [...config.copies, newBouquetCopy(config, r)] });
                        setLook({ view: 'copies', cam: null, spin: false });
                      }}
                    >
                      <Plus aria-hidden className="inline h-3.5 w-3.5" /> {r}
                    </button>
                  ))}
                </div>
                {full ? <p className={css.note}>This florist takes up to {o.copies.max} pieces in one order.</p> : null}
              </Sec>
            ) : null}

            {step === 'check' ? (
              <>
                <Sec title="Check your bouquet">
                  <div className={css.pills} role="group" aria-label="Look from">
                    {CAMS.map(([k, l]) => (
                      <button key={k} type="button" aria-pressed={look.cam === k} className={css.chipBtn} onClick={() => setLook((x) => ({ ...x, cam: x.cam === k ? null : k, spin: false }))}>
                        {l}
                      </button>
                    ))}
                  </div>
                  <ul className={css.note} data-bouquet-checks={`${checks.blocks.length}/${checks.warns.length}`}>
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
                  <p className={css.note}>{checks.blocks.length ? 'Fix what is marked before you send. The other notes only advise.' : 'Nothing stops this order. The notes marked ⚠ only advise.'}</p>
                </Sec>
                <Sec title="What your florist gets">
                  <div className={css.tier} data-bouquet-card="">
                    <b>
                      {sh.n} · size {config.size.toUpperCase()}
                    </b>
                    <ul className={css.note}>
                      {bouquetDescribe(config, info).map((l) => (
                        <li key={l}>{l}</li>
                      ))}
                      {config.copies.length ? (
                        <li>
                          {config.copies.length + 1} pieces: the bride’s own, {bouquetCopiesLine(config)}
                        </li>
                      ) : null}
                    </ul>
                    {recipe.length ? <p className={css.note}>{recipe.join(' · ')}</p> : null}
                  </div>
                </Sec>
              </>
            ) : null}
          </div>

          <footer className={css.bar}>
            {send.s === 'sent' ? (
              <div className={css.sent} role="status" data-bouquet-sent="">
                <Check aria-hidden className="h-4 w-4 flex-none" />
                <span>Sent to {data.shopName} — your design is in the message.</span>
                <ActionButton tone="neutral" icon={MessageCircle} label="View the conversation" onClick={onClose} />
              </div>
            ) : (
              <>
                <div className={css.tot}>
                  <small>{config.copies.length ? `${config.copies.length + 1} pieces` : 'One bouquet'}</small>
                  <small>{at < steps.length - 1 ? 'Your florist confirms what is in season.' : BOUQUET_PRICED_IN_CHAT}</small>
                </div>
                {at < steps.length - 1 ? (
                  <ActionButton tone="brand" main icon={ArrowRight} label={`Next: ${STEP_NAME[steps[at + 1]!]}`} onClick={() => setStep(steps[at + 1]!)} data-bouquet-next="" />
                ) : preview ? (
                  <ActionButton tone="neutral" icon={Send} label="Preview: sending is off" disabled data-bouquet-preview="" />
                ) : (
                  <ActionButton
                    tone="brand"
                    main
                    icon={Send}
                    label={send.s === 'sending' ? 'Sending…' : send.s === 'failed' ? 'Send again' : `Send to ${data.shopName}`}
                    onClick={doSend}
                    disabled={checks.blocks.length > 0 || send.s === 'sending'}
                    data-bouquet-send=""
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
              <p className={css.warn} role="alert" data-bouquet-not-sent="">
                <AlertCircle aria-hidden className="h-3.5 w-3.5" /> Not delivered: {send.message}
              </p>
            ) : null}
          </footer>
        </div>
      </div>
    </>
  );
}

function ShapeCards({ ids, on, onPick }: { ids: BqShape[]; on: BqShape; onPick: (k: BqShape) => void }) {
  return (
    <div className={css.pills} role="radiogroup" aria-label="Shape" data-bouquet-shapes={ids.length}>
      {ids.map((k) => (
        <button key={k} type="button" role="radio" aria-checked={k === on} className={css.pill} onClick={() => onPick(k)} data-bouquet-shape={k}>
          <svg viewBox="0 0 44 32" width={44} height={32} aria-hidden>
            <path d={BQ_SHAPES[k].ic} fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinejoin="round" />
          </svg>
          <b>{BQ_SHAPES[k].n}</b>
          <small>{BQ_SHAPES[k].sub}</small>
        </button>
      ))}
    </div>
  );
}

/** A flower, accent or green: its name, one line, and In / Add. */
function Row({ name, sub, on, onClick }: { name: string; sub: string; on: boolean; onClick: () => void }) {
  return (
    <div className={own.row}>
      <span className={own.rowT}>
        <b>{name}</b>
        <small>{sub}</small>
      </span>
      <button type="button" role="switch" aria-checked={on} aria-label={`${name}: ${on ? 'in the bouquet' : 'add it'}`} className={css.chipBtn} onClick={onClick}>
        {on ? 'In' : 'Add'}
      </button>
    </div>
  );
}

function Swatches({ label, items, on, onPick }: { label: string; items: readonly (readonly [string, string, string])[]; on: string; onPick: (v: string) => void }) {
  return (
    <div className={css.swl} role="radiogroup" aria-label={label}>
      {items.map(([v, hex, n]) => (
        <button key={v} type="button" role="radio" aria-checked={v.toLowerCase() === on.toLowerCase()} className={css.sw} onClick={() => onPick(v)}>
          <i style={{ background: hex }} />
          <b>{n}</b>
        </button>
      ))}
    </div>
  );
}

function AnyColour({ label, value, onPick }: { label: string; value: string; onPick: (hex: string) => void }) {
  return (
    <label className={own.any}>
      <input type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : BQ_PAL.white![0]} aria-label={label} onChange={(e) => onPick(e.target.value)} />
      <small>Any colour</small>
    </label>
  );
}

function Amounts({ label, on, onPick }: { label: string; on: BqAmount; onPick: (a: BqAmount) => void }) {
  return (
    <div className={css.pills} role="radiogroup" aria-label={label}>
      {BQ_AMOUNTS.map(([a, l]) => (
        <PillBtn key={a} on={on === a} label={l} onClick={() => onPick(a)} />
      ))}
    </div>
  );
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
