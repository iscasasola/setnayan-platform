'use client';

/**
 * 👟 DESIGN A PAIR OF SHOES — the third maker's designer (owner, 20 Dec 2026: *"gown, cake, shoemaker, ring maker, bag
 * maker"*). It follows the Cake Maker's designer step for step (`cake-maker/cake-designer.tsx`): the drawing, the
 * steps beside it on a wide screen, one bar at the bottom. It is a whole tool, so it rises through the ONE full screen
 * (`RiseScreen`, `bare`: it draws its own head; ✕, Esc and the phone's Back all step out the same way).
 *
 * The steps: For (who wears it, the type) · Shape (heel height, toe, strap) · Look (material, colour, embellishment,
 * sole) · Size (PH, US or EU on a small guide chart, and the width) · Notes (anything else, and the design in words).
 * Wearer and type decide what can be picked next (`fitShoeConfig`), so a design is always a real shoe.
 *
 * 🛡 Admin › Studio › Makers opens it WITHOUT `send` (like the Gown Maker's admin preview): the last button is Done and
 * nothing is sent or saved. In a chat with a shop that holds the Shoe Maker (owner, 21 Dec 2026: *"make ring maker and
 * other makers live"*) it opens from `shoe-chat-maker.tsx`. A design that did not go across says so and offers Send
 * again. It is never shown as sent.
 *
 * 🏷 The ONE maker branding (lib/maker-brand.ts, owner 2 Dec: *"including cake and shoe maker"*): the corner mark sits
 * bottom-left of the stage — the shop's logo, or the Setnayan line. The flat drawing has no floor; the 3D view (v2) lays
 * the floor print in front of the pair, as every 3D maker does.
 *
 * 👟 v2 · "See it real" (plan §9.2: on the phone only, with an honest "too slow" message): the stage's 3D button loads
 * the pair in 3D (`shoe-figure-3d.tsx`, next/dynamic, only when tapped), with its views, and See it real makes a finer
 * still of it on this device. No WebGL → the drawing stays and says so; nothing is uploaded or made on a server.
 *
 * 🧵 In a chat, the shop's own library narrows every list (`offer`, lib/shoe-shop.ts): only the wearers, types,
 * materials and embellishments it makes, and its house rules before Send. The server checks the design again on Send.
 *
 * 💰 No price is shown or invented: the shop quotes a pair.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { RiseScreen, useRiseClose } from '@/app/_components/rise/rise-screen';
import { AlertCircle, ArrowLeft, ArrowRight, Box, Camera, Check, PenLine, Plus, RotateCcw, Send, Trash2, X } from 'lucide-react';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { ActionButton } from '@/components/action-button';
import { formatCount } from '@/lib/format-number';
import {
  SHOE_COLOURS,
  SHOE_EMBELLISHMENTS,
  SHOE_HEELS,
  SHOE_LACES,
  SHOE_MATERIALS,
  SHOE_NOTES_MAX,
  SHOE_PAIRS_MAX,
  SHOE_SIZE_CHART,
  SHOE_SIZE_SYSTEMS,
  SHOE_SOLES,
  SHOE_STRAPS,
  SHOE_TOES,
  SHOE_WEARERS,
  SHOE_WIDTHS,
  fitShoeConfig,
  sanitizeShoeConfig,
  shoeFigureSpec,
  shoePairRolesFor,
  shoeTakesLace,
  shoeTypeOf,
  shoeTypesFor,
  startingShoeConfig,
  type ShoeConfig,
} from '@/lib/shoe-config';
import { SHOE_MATCH_GOWN, SHOE_SIZE_GUIDE_LINE, shoeDesignRows, shoeDesignTitle, shoePairCount } from '@/lib/shoe-maker';
import { SHOE_MATCH_KEYS, applyShoeGownMatch, type ShoeGownMatch } from '@/lib/shoe-gown';
import { fitShoeConfigTo, shoeTypesOffered, shoeWearersOffered, type ShoeOffer } from '@/lib/shoe-shop';
import { emptyShoeFeet, sanitizeShoeFeet, shoeFeetFromSize, shoeFeetMeasured, type ShoeFeet } from '@/lib/shoe-fit';
import { ShoeFeetStep, type ShoeKeptFeet } from './shoe-feet-step';
import base from '../cake-maker/cake-designer.module.css';
import { MakerCornerMark } from '@/app/_components/plan3d/kit/maker-brand';
import { ShoeFigure } from './shoe-figure';
import type { ShoeFigureHandle } from './shoe-figure-3d';
import type { ShoeView } from '@/lib/shoe-3d/engine';

/** 👟 v2 · the pair in 3D: loaded only when the person taps 3D, so three.js never rides the designer's first load. */
const ShoeFigure3D = dynamic(() => import('./shoe-figure-3d'), { ssr: false, loading: () => null });
const SHOE_VIEWS: readonly { key: ShoeView; label: string }[] = [
  { key: 'pair', label: 'The pair' },
  { key: 'side', label: 'Side' },
  { key: 'front', label: 'Front' },
  { key: 'back', label: 'Back' },
  { key: 'top', label: 'Top' },
];
type Still = { at: 'making'; p: number } | { at: 'ready'; url: string; w: number; h: number } | { at: 'slow' } | { at: 'failed' };
import css from './shoe-designer.module.css';

type Step = 'who' | 'shape' | 'look' | 'size' | 'pairs' | 'notes';
const STEP_NAME: Record<Step, string> = { who: 'For', shape: 'Shape', look: 'Look', size: 'Size', pairs: 'Entourage', notes: 'Notes' };

export type ShoeSendResult = { ok: true } | { ok: false; message: string };
type SendState = { s: 'idle' } | { s: 'sending' } | { s: 'sent' } | { s: 'failed'; message: string };

export type ShoeDesignerProps = {
  /** The shop the pair is designed with. */
  shopName: string;
  onClose: () => void;
  /** Without `send`: the last button is Done, and it hands the checked design back. */
  onDone?: (config: ShoeConfig) => void;
  /** With `send`: the last button sends the design to the shop, with the feet (or none) and their yes to keep them. */
  send?: (config: ShoeConfig, extras: { feet: ShoeFeet | null; keep: boolean }) => Promise<ShoeSendResult>;
  /** The feet kept on their record (in a chat). Null: none offered (a preview). */
  keptFeet?: ShoeKeptFeet | null;
  /** Forgets the kept feet. Resolves false when it did not. */
  onForgetFeet?: () => Promise<boolean>;
  /** Start from this design instead of a fresh pair. */
  start?: ShoeConfig | null;
  /** The event's own Mood Board colours, offered before the house list. */
  moodColours?: readonly { hex: string; name: string }[];
  /** 🛡 Admin › Studio › Makers: a Setnayan admin opens the maker on a sample shop. Nothing is sent or saved. */
  preview?: boolean;
  /** The shop's own logo for the corner mark (signed by the server); null = the Setnayan line alone. */
  logoUrl?: string | null;
  /** 📝 Every change of the design, kept as the draft until Send (app/_components/maker-design-draft.tsx). */
  onDraft?: (c: ShoeConfig) => void;
  /** 📝 Start fresh bumps this: the designer opens again from its own start. */
  round?: number;
  /** The shop's "Logo on the floor" switch (`makerFloorLogoOn`): off = no floor print; the corner mark stays. */
  floorLogo?: boolean;
  /** What this shop makes (its library's lists): every list shows only these. Without it, the whole catalog. */
  offer?: ShoeOffer | null;
  /** The shop's own house rules, shown before Send. */
  houseRules?: string;
  /** v2 · Match my gown: her gown's colour, fabric and lace (read on her session, in a chat). Null: no button. */
  gown?: ShoeGownMatch | null;
};

export function ShoeDesigner(props: ShoeDesignerProps) {
  // Done hands the design back AFTER the screen has stepped out, the same way ✕ does.
  const done = useRef<ShoeConfig | null>(null);
  return (
    <RiseScreen
      bare="Design a pair of shoes"
      kind="zoom"
      data="shoe-designer"
      onClose={() => {
        const config = done.current;
        if (config && props.onDone) props.onDone(config);
        else props.onClose();
      }}
    >
      <Designer key={props.round ?? 0} {...props} onFinished={(config) => (done.current = config)} />
    </RiseScreen>
  );
}

function Designer({ shopName, onClose, send, start = null, moodColours = [], preview = false, logoUrl = null, floorLogo = true, onDraft, offer = null, houseRules = '', keptFeet = null, onForgetFeet, gown = null, onFinished }: ShoeDesignerProps & { onFinished: (config: ShoeConfig) => void }) {
  const close = useRiseClose() ?? onClose;
  const figureId = useId().replace(/[^a-zA-Z0-9]/g, '');
  // The shop's library snaps every pick to what it makes; without one, the type's own rules alone.
  const fit = (c: ShoeConfig) => (offer ? fitShoeConfigTo(c, offer) : fitShoeConfig(c));
  const [config, setConfig] = useState<ShoeConfig>(() => fit(start ?? startingShoeConfig()));
  // 📝 Every change is kept as the draft (the first is the design it opened with).
  useEffect(() => {
    onDraft?.(config);
  }, [config, onDraft]);
  const [step, setStep] = useState<Step>('who');
  const [state, setState] = useState<SendState>({ s: 'idle' });
  const [problem, setProblem] = useState<string | null>(null);
  const [feet, setFeet] = useState<ShoeFeet>(emptyShoeFeet);
  const [keep, setKeep] = useState(false);
  const [kept, setKept] = useState<ShoeKeptFeet | null>(keptFeet);
  // 👟 v2 · "See it real": the drawing by default; 3D only when asked; a finer still on top of the 3D.
  const [look3d, setLook3d] = useState(false);
  const [view, setView] = useState<ShoeView>('pair');
  const [no3d, setNo3d] = useState(false);
  const [still, setStill] = useState<Still | null>(null);
  const handle = useRef<ShoeFigureHandle | null>(null);
  const stillOff = useRef(false);
  const stillUrl = useRef<string | null>(null);
  useEffect(
    () => () => {
      stillOff.current = true;
      if (stillUrl.current) URL.revokeObjectURL(stillUrl.current);
    },
    [],
  );
  const closeStill = () => {
    stillOff.current = true;
    if (stillUrl.current) URL.revokeObjectURL(stillUrl.current);
    stillUrl.current = null;
    setStill(null);
  };
  const seeReal = async () => {
    const h = handle.current;
    if (!h || still?.at === 'making') return;
    stillOff.current = false;
    setStill({ at: 'making', p: 0 });
    const r = await h.seeReal((p) => !stillOff.current && setStill({ at: 'making', p }), () => stillOff.current);
    if (stillOff.current) {
      if (r?.ok) URL.revokeObjectURL(r.still.url);
      return;
    }
    if (r?.ok) stillUrl.current = r.still.url;
    setStill(r === null ? null : r.ok ? { at: 'ready', url: r.still.url, w: r.still.w, h: r.still.h } : { at: r.why === 'slow' ? 'slow' : 'failed' });
  };

  const patch = (over: Partial<ShoeConfig>) => {
    // 🧵 A pair matched to her gown stops being "matched" once she changes what was matched.
    if (!('matched' in over) && SHOE_MATCH_KEYS.some((k) => k in over)) over = { ...over, matched: null };
    setConfig((c) => fit({ ...c, ...over }));
    setProblem(null);
    if (state.s !== 'sending') setState({ s: 'idle' });
  };

  // 👯 Entourage pairs (v2): a step only when the shop makes more than one pair on a design (the catalog's cap without a shop).
  const pairsMax = offer ? offer.pairsMax : SHOE_PAIRS_MAX + 1;
  const STEPS: readonly Step[] = pairsMax > 1 ? ['who', 'shape', 'look', 'size', 'pairs', 'notes'] : ['who', 'shape', 'look', 'size', 'notes'];
  const type = shoeTypeOf(config.type);
  const spec = useMemo(() => shoeFigureSpec(config), [config]);
  const rows = useMemo(() => shoeDesignRows(config), [config]);
  const chart = SHOE_SIZE_CHART[type.line];
  const houseColours = SHOE_COLOURS.filter((c) => !moodColours.some((m) => m.hex.toLowerCase() === c.hex.toLowerCase()));
  const isColour = (hex: string) => config.colour.hex.toLowerCase() === hex.toLowerCase();

  const finish = async () => {
    if (state.s === 'sending') return;
    const checked = sanitizeShoeConfig(config);
    if (!checked.ok) return setProblem(checked.problem);
    if (!send) {
      onFinished(checked.config);
      return close();
    }
    if (preview) return;
    // The feet: measured ones as typed (traced ones stay marked traced, an estimate); nothing measured and a size picked
    // → the size with estimates; conditions alone still go. Checked here for the sentence, and again on the server.
    const measured = shoeFeetMeasured(feet);
    const out = measured ? { ...feet, source: feet.source === 'traced' ? ('traced' as const) : ('measured' as const) } : (shoeFeetFromSize(checked.config, feet.conditions) ?? (feet.conditions.length ? feet : null));
    if (out) {
      const f = sanitizeShoeFeet(out);
      if (!f.ok) return setProblem(f.problem);
    }
    setState({ s: 'sending' });
    try {
      const r = await send(checked.config, { feet: out, keep: keep && measured && out?.source === 'measured' });
      setState(r.ok ? { s: 'sent' } : { s: 'failed', message: r.message });
    } catch {
      setState({ s: 'failed', message: 'Your design didn’t go across. It is kept here. Send it again.' });
    }
  };

  return (
    <div className={`${base.root} ${css.root}`} data-shoe-designer="">
        <header className={base.head}>
          <button type="button" className={`${base.iconBtn} ${base.phoneOnly}`} aria-label="Close" onClick={close}>
            <X aria-hidden className="h-5 w-5" />
          </button>
          <button type="button" className={`${base.iconBtn} ${base.wideOnly}`} aria-label="Back" onClick={close}>
            <ArrowLeft aria-hidden className="h-5 w-5" />
          </button>
          <span className={base.headT}>
            <h2 id="shoe-designer-h">Design a pair of shoes</h2>
            <small>{preview ? `${shopName} · nothing is sent or saved` : shopName}</small>
          </span>
          <button
            type="button"
            className={base.reset}
            data-shoe-reset=""
            onClick={() => {
              setConfig(fit(startingShoeConfig(config.wearer)));
              setStep('who');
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
            <div className={`${base.stage} ${css.stageBox}`}>
              {look3d && !no3d ? (
                <ShoeFigure3D
                  config={config}
                  view={view}
                  brand={{ logoUrl, floor: floorLogo }}
                  label={`Your shoes in 3D: ${shoeDesignTitle(config)}`}
                  onNo3d={() => setNo3d(true)}
                  onHandle={(h) => (handle.current = h)}
                />
              ) : (
                <ShoeFigure spec={spec} title={`Your shoes: ${shoeDesignTitle(config)}`} idBase={`shoe${figureId}`} />
              )}
              <MakerCornerMark logoUrl={logoUrl} shopName={shopName} maker="shoe" />
              <div className={css.stageBar} data-shoe-stage-bar="">
                {look3d && !no3d ? (
                  <>
                    <PickMenu label="View" value={view} options={SHOE_VIEWS} onPick={(k) => setView(k as ShoeView)} />
                    <button type="button" className={css.chip3d} onClick={seeReal} disabled={still?.at === 'making'} data-shoe-see-real="">
                      <Camera aria-hidden className="h-4 w-4" /> See it real
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  className={css.chip3d}
                  aria-pressed={look3d}
                  data-shoe-3d=""
                  onClick={() => {
                    closeStill();
                    setLook3d((v) => !v);
                  }}
                >
                  {look3d ? <PenLine aria-hidden className="h-4 w-4" /> : <Box aria-hidden className="h-4 w-4" />}
                  {look3d ? 'Drawing' : '3D'}
                </button>
              </div>
              {look3d && no3d ? (
                <p className={css.no3d} role="status" data-shoe-no-3d="">
                  This device can’t draw the 3D. The drawing and the words show your design.
                </p>
              ) : null}
              {still ? (
                <div className={css.still} role="region" aria-label="See it real" data-shoe-still={still.at}>
                  {still.at === 'ready' ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a picture made in this browser (a blob: URL), never uploaded
                    <img src={still.url} alt={`A finer picture of your shoes: ${shoeDesignTitle(config)}`} />
                  ) : (
                    <p role="status">
                      {still.at === 'making'
                        ? `Making the picture… ${Math.round(still.p * 100)}%`
                        : still.at === 'slow'
                          ? 'This phone is too slow to finish the picture. Your live 3D view is unchanged.'
                          : 'The picture could not be made on this device. Your live 3D view is unchanged.'}
                    </p>
                  )}
                  <div className={css.stillBar}>
                    {still.at === 'ready' ? <span>A guide picture of your design, made on this device.</span> : null}
                    <button type="button" className={css.chip3d} onClick={closeStill} data-shoe-still-close="">
                      <X aria-hidden className="h-4 w-4" /> Close
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
            <p className={base.cap}>{shoeDesignTitle(config)}</p>
          </div>

          <div className={base.panel}>
            <nav className={base.steps} aria-label="Steps">
              {STEPS.map((s) => (
                <button key={s} type="button" aria-pressed={s === step} className={base.stepBtn} onClick={() => setStep(s)}>
                  {STEP_NAME[s]}
                </button>
              ))}
            </nav>

            <div className={base.body}>
              {step === 'who' ? (
                <>
                  <Sec title="Who are the shoes for?">
                    <Pills label="Who are the shoes for?" list={offer ? SHOE_WEARERS.filter((w) => shoeWearersOffered(offer).includes(w.id)) : SHOE_WEARERS} value={config.wearer} onPick={(wearer) => patch({ wearer })} />
                  </Sec>
                  <Sec title="Type">
                    <Pills label="Type" list={offer ? shoeTypesOffered(config.wearer, offer) : shoeTypesFor(config.wearer)} value={config.type} small={config.wearer === 'entourage' ? (t) => (t.line === 'men' ? 'men' : 'women') : undefined} onPick={(t) => patch({ type: t })} />
                  </Sec>
                </>
              ) : null}

              {step === 'shape' ? (
                <>
                  {type.heels.length > 1 ? (
                    <Sec title="Heel height">
                      <Pills label="Heel height" list={SHOE_HEELS.filter((h) => type.heels.includes(h.id))} value={config.heel} small={(h) => h.inches} onPick={(heel) => patch({ heel })} />
                    </Sec>
                  ) : null}
                  {type.toes.length > 1 ? (
                    <Sec title="Toe shape">
                      <Pills label="Toe shape" list={SHOE_TOES.filter((t) => type.toes.includes(t.id))} value={config.toe} onPick={(toe) => patch({ toe })} />
                    </Sec>
                  ) : null}
                  {type.straps.length > 1 ? (
                    <Sec title="Strap">
                      <Pills label="Strap" list={SHOE_STRAPS.filter((t) => type.straps.includes(t.id))} value={config.strap} onPick={(strap) => patch({ strap })} />
                    </Sec>
                  ) : null}
                  {type.heels.length + type.toes.length + type.straps.length === 3 ? (
                    <p className={base.note} data-shoe-one-shape="">
                      {type.label} comes in one shape. Pick its look next.
                    </p>
                  ) : null}
                </>
              ) : null}

              {step === 'look' ? (
                <>
                  {gown && config.wearer === 'bride' ? (
                    <Sec title="Your gown">
                      <button
                        type="button"
                        className={base.chipBtn}
                        aria-pressed={config.matched !== null}
                        data-shoe-match-gown=""
                        onClick={() => {
                          setConfig((c) => fit(applyShoeGownMatch(c, gown, offer)));
                          setProblem(null);
                          if (state.s !== 'sending') setState({ s: 'idle' });
                        }}
                      >
                        {SHOE_MATCH_GOWN} · {gown.words}
                      </button>
                      <p className={base.note}>Takes your gown’s colour, fabric and lace. Nothing else is read from it.</p>
                    </Sec>
                  ) : null}
                  <Sec title="Material">
                    <Pills label="Material" list={offer ? SHOE_MATERIALS.filter((m) => offer.materials.includes(m.id)) : SHOE_MATERIALS} value={config.material} onPick={(material) => patch({ material })} />
                  </Sec>
                  <Sec title="Colour">
                    <div className={base.swl} role="radiogroup" aria-label="Colour" data-shoe-colours="">
                      {moodColours.length ? <p className={base.sub}>From your Mood Board</p> : null}
                      {moodColours.map((c) => (
                        <button key={`m-${c.hex}`} type="button" role="radio" aria-checked={isColour(c.hex)} className={base.sw} onClick={() => patch({ colour: { hex: c.hex, name: c.name } })}>
                          <i style={{ background: c.hex }} />
                          <b>{c.name}</b>
                        </button>
                      ))}
                      {moodColours.length ? <p className={base.sub}>More colours</p> : null}
                      {houseColours.map((c) => (
                        <button key={c.hex} type="button" role="radio" aria-checked={isColour(c.hex)} className={base.sw} onClick={() => patch({ colour: { hex: c.hex, name: c.name } })}>
                          <i style={{ background: c.hex }} />
                          <b>{c.name}</b>
                        </button>
                      ))}
                    </div>
                    <p className={base.note}>Need another shade? Say it in Notes and {shopName} matches it.</p>
                  </Sec>
                  <Sec title="Embellishment">
                    <Pills label="Embellishment" list={offer ? SHOE_EMBELLISHMENTS.filter((e) => offer.embellishments.includes(e.id)) : SHOE_EMBELLISHMENTS} value={config.embellishment} onPick={(embellishment) => patch({ embellishment })} />
                  </Sec>
                  {shoeTakesLace(config) ? (
                    <Sec title="Lace">
                      <Pills label="Lace" list={SHOE_LACES} value={config.lace} onPick={(lace) => patch({ lace })} />
                    </Sec>
                  ) : null}
                  <Sec title="Sole colour">
                    <Pills label="Sole colour" list={SHOE_SOLES} value={config.sole} onPick={(sole) => patch({ sole })} />
                  </Sec>
                </>
              ) : null}

              {step === 'size' ? (
                <>
                  <Sec title="Size" hint="Optional">
                    <div className={base.pills} role="radiogroup" aria-label="Read the size in">
                      {SHOE_SIZE_SYSTEMS.map((s) => (
                        <button key={s.id} type="button" role="radio" aria-checked={config.sizeSystem === s.id} className={base.chipBtn} onClick={() => patch({ sizeSystem: s.id })}>
                          {s.label}
                        </button>
                      ))}
                    </div>
                    <div className={css.chartWrap} data-shoe-size-chart={type.line}>
                      <div className={css.chartHead} aria-hidden>
                        {SHOE_SIZE_SYSTEMS.map((s) => (
                          <span key={s.id} aria-current={config.sizeSystem === s.id}>
                            {s.label}
                          </span>
                        ))}
                        <span>Foot, cm</span>
                      </div>
                      <div role="radiogroup" aria-label="Size">
                        {chart.map((r) => (
                          <button
                            key={r.ref}
                            type="button"
                            role="radio"
                            aria-checked={config.size === r.ref}
                            aria-label={`PH ${r.ph}, US ${r.us}, EU ${r.eu}, foot ${r.cm} centimetres`}
                            className={css.rowBtn}
                            onClick={() => patch({ size: config.size === r.ref ? null : r.ref })}
                          >
                            <span>{r.ph}</span>
                            <span>{r.us}</span>
                            <span>{r.eu}</span>
                            <span>{r.cm}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                    <p className={base.note}>
                      {SHOE_SIZE_GUIDE_LINE} {config.size ? 'Tap your size again to clear it.' : 'Not sure? Leave it. The shoemaker measures.'}
                    </p>
                  </Sec>
                  <Sec title="Width">
                    <Pills label="Width" list={SHOE_WIDTHS} value={config.width} onPick={(width) => patch({ width })} />
                  </Sec>
                  {send || preview ? (
                    <Sec title="Your feet" hint="Optional">
                      <ShoeFeetStep
                        feet={feet}
                        onFeet={(f) => {
                          setFeet(f);
                          setProblem(null);
                        }}
                        keep={keep}
                        onKeep={setKeep}
                        kept={kept}
                        onForget={
                          onForgetFeet
                            ? async () => {
                                const ok = await onForgetFeet();
                                if (ok) setKept({ s: 'none' });
                                return ok;
                              }
                            : undefined
                        }
                        sizePicked={config.size !== null}
                      />
                    </Sec>
                  ) : null}
                </>
              ) : null}

              {step === 'pairs' && pairsMax > 1 ? (
                <Sec title="Pairs for your entourage" hint={`the same design, up to ${pairsMax} pairs in all`}>
                  <p className={base.note}>Each pair is your design with its own name and size. The shoemaker measures each person at the fitting.</p>
                  {config.pairs.map((p, i) => {
                    const setPair = (over: Partial<typeof p>) => patch({ pairs: config.pairs.map((x, k) => (k === i ? { ...x, ...over } : x)) });
                    return (
                      <div key={i} className={base.tier} data-shoe-pair={i}>
                        <PickMenu label="For" value={p.role} options={shoePairRolesFor(type.line).map((r) => ({ key: r.id, label: r.label }))} onPick={(role) => setPair({ role: role as typeof p.role })} />
                        <label className={base.box}>
                          <input // field-ok: the pair's own name, so the shoemaker knows whose pair it is
                            value={p.name}
                            maxLength={40}
                            aria-label={`Name for pair ${i + 2}`}
                            placeholder="Name (needed)"
                            onChange={(e) => setPair({ name: e.target.value.slice(0, 40) })}
                          />
                        </label>
                        <PickMenu
                          label="Size"
                          value={p.size ?? ''}
                          options={[{ key: '', label: 'Not sure: the shoemaker measures' }, ...chart.map((r) => ({ key: r.ref, label: `${config.sizeSystem.toUpperCase()} ${r[config.sizeSystem]} · ${r.cm} cm` }))]}
                          onPick={(k) => setPair({ size: k || null })}
                        />
                        <PickMenu label="Width" value={p.width} options={SHOE_WIDTHS.map((w) => ({ key: w.id, label: w.label }))} onPick={(k) => setPair({ width: k as typeof p.width })} />
                        <button type="button" className={base.iconBtn} aria-label={`Remove pair ${i + 2}`} onClick={() => patch({ pairs: config.pairs.filter((_, k) => k !== i) })}>
                          <Trash2 aria-hidden className="h-4 w-4" />
                        </button>
                      </div>
                    );
                  })}
                  {shoePairCount(config) < pairsMax ? (
                    <ActionButton
                      tone="neutral"
                      icon={Plus}
                      label="Add a pair"
                      onClick={() => patch({ pairs: [...config.pairs, { role: shoePairRolesFor(type.line)[type.line !== 'kids' && config.pairs.length ? 1 : 0]!.id, name: '', size: null, width: 'standard' }] })}
                      data-shoe-add-pair=""
                    />
                  ) : null}
                  <p className={base.note}>{SHOE_SIZE_GUIDE_LINE}</p>
                </Sec>
              ) : null}

              {step === 'notes' ? (
                <>
                  <Sec title="Anything else the shoemaker should know?" hint="Optional">
                    <label className={base.area}>
                      <textarea // field-ok: the design's own notes, kept with it: a long-text box, not a form field
                        value={config.notes}
                        maxLength={SHOE_NOTES_MAX}
                        rows={4}
                        aria-label="Anything else the shoemaker should know?"
                        onChange={(e) => patch({ notes: e.target.value.slice(0, SHOE_NOTES_MAX) })}
                      />
                      <small>{formatCount(SHOE_NOTES_MAX - config.notes.length)} letters left</small>
                    </label>
                  </Sec>
                  <Sec title="Your design">
                    <dl className={css.sum} data-shoe-summary="">
                      {rows.map((r) => (
                        <Row key={r.label} label={r.label} words={r.words} />
                      ))}
                    </dl>
                    <p className={base.note}>{shopName} quotes the price.</p>
                  </Sec>
                  {houseRules ? (
                    <Sec title={`${shopName}’s house rules`}>
                      <p className={base.note} data-shoe-house-rules="">
                        {houseRules}
                      </p>
                    </Sec>
                  ) : null}
                </>
              ) : null}
            </div>

            <footer className={base.bar}>
              {state.s === 'sent' ? (
                <div className={base.sent} role="status" data-shoe-sent="">
                  <Check aria-hidden className="h-4 w-4 flex-none" />
                  <span>Sent to {shopName}. Your design is in the message.</span>
                  <ActionButton tone="neutral" icon={X} label="Close" onClick={close} />
                </div>
              ) : (
                <>
                  <div className={base.tot}>
                    <small>{config.pairs.length ? `${shoePairCount(config)} pairs` : 'Your pair'}</small>
                    <b data-shoe-title="">{type.label}</b>
                    <small>{shopName} quotes the price</small>
                  </div>
                  {step !== 'notes' ? (
                    <ActionButton tone="brand" main icon={ArrowRight} label="Next" onClick={() => setStep(STEPS[STEPS.indexOf(step) + 1]!)} data-shoe-next="" />
                  ) : !send ? (
                    <ActionButton tone="brand" main icon={Check} label="Done" onClick={finish} data-shoe-done="" />
                  ) : preview ? (
                    <ActionButton tone="neutral" icon={Send} label="Preview: sending is off" disabled data-shoe-preview="" />
                  ) : (
                    <ActionButton tone="brand" main icon={Send} label={state.s === 'sending' ? 'Sending…' : state.s === 'failed' ? 'Send again' : `Send to ${shopName}`} onClick={finish} disabled={state.s === 'sending'} data-shoe-send="" />
                  )}
                </>
              )}
              {state.s === 'failed' ? (
                <p className={base.warn} role="alert" data-shoe-not-sent="">
                  <AlertCircle aria-hidden className="h-3.5 w-3.5" /> Not delivered: {state.message}
                </p>
              ) : null}
              {problem ? (
                <p className={base.warn} role="alert" data-shoe-problem="">
                  <AlertCircle aria-hidden className="h-3.5 w-3.5" /> {problem}
                </p>
              ) : null}
            </footer>
          </div>
      </div>
    </div>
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

function Pills<T extends string, X extends { id: T; label: string }>({ label, list, value, small, onPick }: { label: string; list: readonly X[]; value: T; small?: (x: X) => string; onPick: (id: T) => void }) {
  return (
    <div className={base.pills} role="radiogroup" aria-label={label}>
      {list.map((x) => (
        <button key={x.id} type="button" role="radio" aria-checked={x.id === value} className={base.pill} onClick={() => onPick(x.id)}>
          <b>{x.label}</b>
          {small ? <small>{small(x)}</small> : null}
        </button>
      ))}
    </div>
  );
}
