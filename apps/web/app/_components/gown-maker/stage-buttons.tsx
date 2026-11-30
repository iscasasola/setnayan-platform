'use client';

/**
 * 👗 The preview's own buttons (prototype v206 `holdTap`, the Pose, Twirl and Turn buttons on the stage). Each one taps
 * for its quick action and, held, opens its list:
 *
 * - Pose: a tap steps to the next pose (or, while she walks, stops her); held: every pose and movement.
 * - Twirl: a tap twirls in the chosen style; held: the style.
 * - Turn: a tap starts or stops the auto-turn; held: its speed and style.
 *
 * - Quality (Carmina, specs PR #23): a dropdown right after the motion buttons. A tap opens the three choices (never
 *   steps through them); picking one applies it at once and is kept on this device.
 * - Skin (Carmina mannequin, specs PR #20): "Mannequin (neutral)" first, then an undertone and a depth (40 tones). Never
 *   sent with the order.
 *
 * - Light (Carmina full-screen stage, owner 1 Dec): the six lighting scenes, as the prototype's Lighting button.
 * - Full screen (owner 1 Dec): the stage fills the screen and the steps dock under it; the same button brings the page back.
 *   The maker shows them as round icons (each a 44 px press, named for a screen reader) in one row in the lower third.
 *
 * House pieces only: `ActionButton`, `Sheet`, `PickMenu`. The stage does the moving; this only says what she asked for.
 */
import { useId, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, Maximize2, Minimize2, MonitorCog, Palette, PersonStanding, Rotate3d, RotateCw, Sun } from 'lucide-react';
import { ActionButton, actionButtonClass } from '@/components/action-button';
import { Sheet } from '@/app/_components/sheet';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { GOWN_HOLD_MS, GOWN_STANCES, type GownPoseName } from '@/lib/gown/motion/poses';
import { GOWN_MOVES, type GownMotionKind } from '@/lib/gown/motion/walks';
import { GOWN_TURN_SPEEDS, GOWN_TURN_STYLES, GOWN_TWIRL_STYLES, type GownTurnStyle, type GownTwirlStyle } from '@/lib/gown/motion/turn';
import { GOWN_QUALITIES, type GownQuality } from '@/lib/gown/quality';
import { GOWN_SCENES, GOWN_SCENE_IDS, type GownSceneId } from '@/lib/gown/scenes';
import { GOWN_SKIN_DEPTHS, GOWN_SKIN_HELP, GOWN_SKIN_HEX, GOWN_SKIN_NEUTRAL_NAME, GOWN_SKIN_START_DEPTH, GOWN_SKIN_UNDERTONES, gownSkinName, type GownSkin, type GownSkinUndertone } from '@/lib/gown/body/carmina';

export type GownStageButtonsProps = {
  pose: GownPoseName;
  motion: GownMotionKind | 'stop';
  onPose: (pose: GownPoseName) => void;
  onMotion: (motion: GownMotionKind | 'stop') => void;
  twirlStyle: GownTwirlStyle;
  onTwirlStyle: (style: GownTwirlStyle) => void;
  onTwirl: () => void;
  autoTurn: { speed: number; style: GownTurnStyle };
  onAutoTurn: (t: { speed: number; style: GownTurnStyle }) => void;
  /** Carmina quality: left out, no Quality button. */
  quality?: GownQuality;
  onQuality?: (q: GownQuality) => void;
  /** Carmina skin: left out, no Skin button. */
  skin?: GownSkin;
  onSkin?: (s: GownSkin) => void;
  /** Carmina light: left out, no Light button. */
  scene?: GownSceneId;
  onScene?: (s: GownSceneId) => void;
  /** Full screen: left out, no Full screen button. */
  full?: boolean;
  onFull?: (on: boolean) => void;
  /** Round icon buttons (the full-screen stage), each still named for a screen reader. */
  round?: boolean;
};

type Open = 'pose' | 'twirl' | 'turn' | 'skin' | null;
const NEUTRAL = 'neutral';

/** A press held for `GOWN_HOLD_MS` opens the list; a shorter one is a tap. A hold is never also a tap. */
function HoldTap({ onTap, onHold, children }: { onTap: () => void; onHold: () => void; children: (tap: () => void) => ReactNode }) {
  const timer = useRef(0), held = useRef(false);
  const clear = () => window.clearTimeout(timer.current);
  return (
    <span
      onPointerDown={() => { held.current = false; clear(); timer.current = window.setTimeout(() => { held.current = true; onHold(); }, GOWN_HOLD_MS); }}
      onPointerUp={clear}
      onPointerCancel={clear}
      onPointerLeave={clear}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children(() => { if (held.current) { held.current = false; return; } onTap(); })}
    </span>
  );
}

export function GownStageButtons(p: GownStageButtonsProps) {
  const [open, setOpen] = useState<Open>(null);
  const titleId = useId();
  const moving = p.motion !== 'stop';
  const nextPose = () => {
    if (moving) { p.onMotion('stop'); return; }
    const i = GOWN_STANCES.findIndex((x) => x.id === p.pose);
    p.onPose(GOWN_STANCES[(i + 1) % GOWN_STANCES.length]!.id);
  };
  const toggleTurn = () => p.onAutoTurn({ speed: p.autoTurn.speed > 0 ? 0 : GOWN_TURN_SPEEDS[1].id, style: p.autoTurn.style });
  const title = open === 'pose' ? 'Pose and motion' : open === 'twirl' ? 'Twirl styles' : open === 'skin' ? 'Skin' : 'Turn';
  const skin = p.skin ?? null, skinU = skin ? skin.u : 'Neutral';
  const r = !!p.round, caret = !r;
  const pickClass = actionButtonClass('neutral', { iconOnly: r });
  const pickFace = (Icon: typeof Sun, word: string) => <><Icon aria-hidden="true" strokeWidth={1.9} />{r ? null : <><span className="lbl">{word}</span><ChevronDown aria-hidden className="-mr-0.5 h-4 w-4 shrink-0" strokeWidth={2} /></>}</>;
  return (
    <div className="flex flex-wrap gap-2" data-gown-stage-buttons>
      <HoldTap onTap={nextPose} onHold={() => setOpen('pose')}>
        {(tap) => <ActionButton tone="neutral" icon={PersonStanding} label={moving ? 'Still' : 'Pose'} onClick={tap} iconOnly={r} caret={caret} aria-haspopup="dialog" aria-expanded={open === 'pose'} data-gown-pose={p.pose} />}
      </HoldTap>
      <HoldTap onTap={p.onTwirl} onHold={() => setOpen('twirl')}>
        {(tap) => <ActionButton tone="neutral" icon={RotateCw} label="Twirl" onClick={tap} iconOnly={r} caret={caret} aria-haspopup="dialog" aria-expanded={open === 'twirl'} />}
      </HoldTap>
      <HoldTap onTap={toggleTurn} onHold={() => setOpen('turn')}>
        {(tap) => <ActionButton tone="neutral" icon={Rotate3d} label="Turn" onClick={tap} iconOnly={r} caret={caret} aria-pressed={p.autoTurn.speed > 0} aria-haspopup="dialog" aria-expanded={open === 'turn'} />}
      </HoldTap>
      {p.quality && p.onQuality ? (
        // A dropdown dressed as its neighbours (icon + word + ▾): a tap opens the three choices, never steps through them.
        <PickMenu label="Quality" buttonText={GOWN_QUALITIES.find((q) => q.id === p.quality)!.label} value={p.quality} opensUp
          options={GOWN_QUALITIES.map((q) => ({ key: q.id, label: q.label, hint: q.help }))}
          onPick={(v) => p.onQuality!(v as GownQuality)} dataAttr="data-gown-pick-quality" className={pickClass}
          trigger={pickFace(MonitorCog, 'Quality')} />
      ) : null}
      {p.onSkin ? (
        <ActionButton tone="neutral" icon={Palette} label="Skin" onClick={() => setOpen('skin')} iconOnly={r} caret={caret} aria-haspopup="dialog" aria-expanded={open === 'skin'} data-gown-skin={skin ? `${skin.u}-${skin.d}` : NEUTRAL} />
      ) : null}
      {p.scene && p.onScene ? (
        <PickMenu label="Light" buttonText={GOWN_SCENES[p.scene].label} value={p.scene} opensUp
          options={GOWN_SCENE_IDS.map((id) => ({ key: id, label: GOWN_SCENES[id].label }))}
          onPick={(v) => p.onScene!(v as GownSceneId)} dataAttr="data-gown-pick-light" className={pickClass}
          trigger={pickFace(Sun, 'Light')} />
      ) : null}
      {p.onFull ? (
        <ActionButton tone="neutral" icon={p.full ? Minimize2 : Maximize2} label={p.full ? 'Leave full screen' : 'Full screen'} onClick={() => p.onFull!(!p.full)} iconOnly={r} aria-pressed={!!p.full} data-gown-full={p.full ? 'on' : 'off'} />
      ) : null}
      <Sheet open={open !== null} onClose={() => setOpen(null)} labelledById={titleId} rise>
        <div className="grid gap-3 p-4">
          <h3 id={titleId} className="text-sn-17">{title}</h3>
          {open === 'pose' ? (
            <>
              <PickMenu label="Stance" value={p.pose} options={GOWN_STANCES.map((x) => ({ key: x.id, label: x.label }))} onPick={(v) => { p.onMotion('stop'); p.onPose(v as GownPoseName); setOpen(null); }} dataAttr="data-gown-pick-stance" className="w-full !min-h-11" />
              <PickMenu label="Movement" value={p.motion} options={GOWN_MOVES.map((x) => ({ key: x.id, label: x.label }))} onPick={(v) => { p.onMotion(v as GownMotionKind | 'stop'); setOpen(null); }} dataAttr="data-gown-pick-move" className="w-full !min-h-11" />
            </>
          ) : open === 'twirl' ? (
            <PickMenu label="Twirl style" value={p.twirlStyle} options={GOWN_TWIRL_STYLES.map((x) => ({ key: x.id, label: x.label }))} onPick={(v) => { p.onTwirlStyle(v as GownTwirlStyle); setOpen(null); p.onTwirl(); }} dataAttr="data-gown-pick-twirl" className="w-full !min-h-11" />
          ) : open === 'skin' && p.onSkin ? (
            <>
              <PickMenu label="Undertone" value={skin ? skin.u : NEUTRAL}
                options={[{ key: NEUTRAL, label: GOWN_SKIN_NEUTRAL_NAME }, ...GOWN_SKIN_UNDERTONES.map((u) => ({ key: u, label: u }))]}
                onPick={(v) => p.onSkin!(v === NEUTRAL ? null : { u: v as GownSkinUndertone, d: skin ? skin.d : GOWN_SKIN_START_DEPTH })}
                dataAttr="data-gown-pick-undertone" className="w-full !min-h-11" />
              <PickMenu label="Depth" value={skin ? String(skin.d) : null} buttonText={skin ? undefined : 'Pick a depth'}
                options={GOWN_SKIN_DEPTHS.map((d, i) => ({ key: String(i), label: `${d} · ${skinU}`, icon: <span aria-hidden className="inline-block size-5 shrink-0 rounded-full ring-1 ring-ink/15" style={{ background: GOWN_SKIN_HEX[skinU][i] }} /> }))}
                onPick={(v) => p.onSkin!({ u: skinU, d: Number(v) })} dataAttr="data-gown-pick-depth" className="w-full !min-h-11" />
              <p className="text-sn-13" aria-live="polite" data-gown-skin-name>{gownSkinName(skin)}</p>
              <p className="text-sn-12 text-ink/70">{GOWN_SKIN_HELP}</p>
            </>
          ) : open === 'turn' ? (
            <>
              <PickMenu label="Turn speed" value={String(p.autoTurn.speed)} options={GOWN_TURN_SPEEDS.map((x) => ({ key: String(x.id), label: x.label }))} onPick={(v) => p.onAutoTurn({ speed: Number(v), style: p.autoTurn.style })} dataAttr="data-gown-pick-turn" className="w-full !min-h-11" />
              <PickMenu label="Turn style" value={p.autoTurn.style} options={GOWN_TURN_STYLES.map((x) => ({ key: x.id, label: x.label }))} onPick={(v) => p.onAutoTurn({ speed: p.autoTurn.speed || GOWN_TURN_SPEEDS[1].id, style: v as GownTurnStyle })} dataAttr="data-gown-pick-turn-style" className="w-full !min-h-11" />
            </>
          ) : null}
        </div>
      </Sheet>
    </div>
  );
}
